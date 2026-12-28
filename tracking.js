/**
 * Durable, conservative tracking of files that an Agent newly creates in its
 * local workspace. DSH's session store owns conversation deletion; this module
 * owns only the plugin's before/after workspace observations and cleanup plan.
 *
 * Observation starts before an Agent's first tool call in a turn. Paths already
 * present then are baseline files and are never candidates. New regular files
 * and directories seen when the turn stops belong to the root conversation.
 * A later change outside the Agent's observed turns permanently disqualifies
 * a file from automatic cleanup. Only real regular files with the recorded
 * SHA-256 are ever unlinked; directories are removed only when empty.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const TRACKING_VERSION = 1;
export const DEFAULT_MAX_SCAN_ENTRIES = 50_000;
const VCS_DIRECTORIES = new Set(['.git', '.hg', '.svn']);
const UNLINK_ATTEMPTS = 3;
const UNLINK_DELAY_MS = 80;

function digestText(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function defaultTrackerStateDir(env = process.env) {
  const configured = typeof env.DSH_HOME === 'string' ? env.DSH_HOME.trim() : '';
  return path.join(path.resolve(configured || path.join(os.homedir(), '.dsh')), 'state', 'dsh-recycle-bin');
}

function isWithin(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative.length > 0 && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function fingerprint(stat) {
  return {
    size: Number(stat.size),
    mtimeMs: stat.mtimeMs,
    ctimeMs: stat.ctimeMs,
    ino: Number(stat.ino),
    dev: Number(stat.dev),
  };
}

function sameFingerprint(left, right) {
  return Boolean(left && right)
    && left.size === right.size && left.mtimeMs === right.mtimeMs
    && left.ctimeMs === right.ctimeMs && left.ino === right.ino && left.dev === right.dev;
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function hashFile(filePath) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest('hex');
}

class ScanLimitError extends Error {
  constructor(limit) {
    super(`workspace contains more than ${limit} entries`);
    this.name = 'ScanLimitError';
  }
}

function newManifest(ownerId, now) {
  return {
    version: TRACKING_VERSION,
    sessionId: ownerId,
    createdAt: now,
    updatedAt: now,
    observed: false,
    completedTurns: 0,
    files: {},
    directories: {},
    gaps: [],
    roots: [],
  };
}

function validManifest(value, ownerId) {
  return value && typeof value === 'object'
    && value.version === TRACKING_VERSION && value.sessionId === ownerId
    && value.files && typeof value.files === 'object' && !Array.isArray(value.files)
    && value.directories && typeof value.directories === 'object' && !Array.isArray(value.directories);
}

/**
 * Owns plugin-generated tracking manifests below DSH_HOME/state and all
 * filesystem operations that interpret them. Mutations are serialized.
 */
export class GeneratedArtifactTracker {
  constructor({
    stateDir = defaultTrackerStateDir(),
    maxScanEntries = DEFAULT_MAX_SCAN_ENTRIES,
    now = () => Date.now(),
    logger = null,
    unlinkImpl = filePath => fs.unlink(filePath),
    rmdirImpl = directory => fs.rmdir(directory),
  } = {}) {
    this.stateDir = path.resolve(stateDir);
    this.sessionsDir = path.join(this.stateDir, 'sessions');
    this.maxScanEntries = maxScanEntries;
    this.now = now;
    this.logger = logger;
    this.unlinkImpl = unlinkImpl;
    this.rmdirImpl = rmdirImpl;
    this.manifests = new Map();
    this.turns = new Map();
    this.cleaningOwners = new Set();
    this.tail = Promise.resolve();
  }

  enqueue(task) {
    const run = this.tail.then(task, task);
    this.tail = run.then(() => undefined, () => undefined);
    return run;
  }

  async settle() {
    await this.tail;
  }

  async dispose() {
    await this.settle();
    this.turns.clear();
    this.cleaningOwners.clear();
  }

  markCleaning(ownerId) {
    this.cleaningOwners.add(ownerId);
    return () => {
      this.cleaningOwners.delete(ownerId);
    };
  }

  /**
   * Drop tracking manifests for sessions deleted outside the recycle bin so
   * state files do not accumulate forever. Sessions currently undergoing a
   * confirmed recycle-bin deletion or retaining a pending-retry manifest are
   * untouched so confirmed artifact cleanup and startup retries still run.
   */
  forgetExternalDeletions(sessionIds) {
    return this.enqueue(async () => {
      if (!Array.isArray(sessionIds) || sessionIds.length === 0) return;
      for (const sessionId of sessionIds) {
        if (typeof sessionId !== 'string' || sessionId.length === 0) continue;
        if (this.cleaningOwners.has(sessionId) || this.turns.has(sessionId)) continue;
        const manifest = await this.loadManifest(sessionId);
        if (!manifest || manifest.pending === true) continue;
        await this.removeManifest(sessionId);
      }
    });
  }

  manifestPath(ownerId) {
    return path.join(this.sessionsDir, `${digestText(String(ownerId))}.json`);
  }

  async loadManifest(ownerId) {
    if (this.manifests.has(ownerId)) return this.manifests.get(ownerId);
    let parsed;
    try {
      parsed = JSON.parse(await fs.readFile(this.manifestPath(ownerId), 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      this.logger?.warn?.(`[dsh-recycle-bin] could not read artifact manifest for '${ownerId}': ${String(error)}`);
      return null;
    }
    if (!validManifest(parsed, ownerId)) {
      this.logger?.warn?.(`[dsh-recycle-bin] ignored an incompatible artifact manifest for '${ownerId}'.`);
      return null;
    }
    this.manifests.set(ownerId, parsed);
    return parsed;
  }

  async saveManifest(manifest) {
    manifest.updatedAt = this.now();
    await fs.mkdir(this.sessionsDir, { recursive: true, mode: 0o700 });
    const target = this.manifestPath(manifest.sessionId);
    const temporary = `${target}.${process.pid}.${randomBytes(5).toString('hex')}.tmp`;
    try {
      await fs.writeFile(temporary, JSON.stringify(manifest), { encoding: 'utf8', mode: 0o600 });
      await fs.rename(temporary, target);
    } catch (error) {
      await fs.unlink(temporary).catch(() => {});
      throw error;
    }
    this.manifests.set(manifest.sessionId, manifest);
  }

  async removeManifest(ownerId) {
    this.manifests.delete(ownerId);
    try {
      await fs.unlink(this.manifestPath(ownerId));
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }

  addGap(manifest, root, reason) {
    const existing = manifest.gaps.find(gap => gap.root === root && gap.reason === reason);
    if (existing) existing.at = this.now();
    else manifest.gaps.push({ root, reason, at: this.now() });
  }

  /** Enumerate paths without following symbolic links or entering VCS metadata. */
  async scanRoot(root) {
    const canonical = await fs.realpath(root);
    const files = new Set();
    const directories = new Set();
    let entries = 0;
    const walk = async (directory) => {
      const children = await fs.readdir(directory, { withFileTypes: true });
      children.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
      for (const child of children) {
        entries += 1;
        if (entries > this.maxScanEntries) throw new ScanLimitError(this.maxScanEntries);
        const full = path.join(directory, child.name);
        if (child.isSymbolicLink()) continue;
        if (child.isDirectory()) {
          if (VCS_DIRECTORIES.has(child.name)) continue;
          directories.add(full);
          await walk(full);
        } else if (child.isFile()) {
          files.add(full);
        }
      }
    };
    await walk(canonical);
    return { root: canonical, files, directories };
  }

  /**
   * A previously tracked generated file that changed before the first tool of
   * a new turn was not changed by that turn. Keep it forever; it now contains
   * work the plugin cannot attribute exclusively to the Agent.
   */
  async refreshExclusive(manifest) {
    let changed = false;
    for (const record of Object.values(manifest.files)) {
      if (record.exclusive !== true) continue;
      let stat;
      try {
        stat = await fs.lstat(record.path);
      } catch (error) {
        if (error?.code === 'ENOENT') continue;
        record.exclusive = false;
        record.retentionReason = 'unreadable';
        changed = true;
        continue;
      }
      if (!stat.isFile() || stat.isSymbolicLink()) {
        record.exclusive = false;
        record.retentionReason = 'changed-type';
        changed = true;
        continue;
      }
      const nextFingerprint = fingerprint(stat);
      if (sameFingerprint(nextFingerprint, record.fingerprint)) continue;
      let currentHash;
      try {
        currentHash = await hashFile(record.path);
      } catch {
        record.exclusive = false;
        record.retentionReason = 'unreadable';
        changed = true;
        continue;
      }
      changed = true;
      if (currentHash !== record.hash) {
        record.exclusive = false;
        record.retentionReason = 'modified-outside-turn';
        record.lastChangedAt = this.now();
      } else {
        record.fingerprint = nextFingerprint;
      }
    }
    return changed;
  }

  /**
   * Called before every local tool call. A baseline is captured once per
   * Agent's turn (and whenever that Agent enters another working directory).
   */
  observeBeforeTool({ agentId, ownerId, cwd }) {
    return this.enqueue(async () => {
      if (typeof agentId !== 'string' || typeof ownerId !== 'string' || typeof cwd !== 'string') return;
      let turn = this.turns.get(agentId);
      if (!turn) {
        turn = { agentId, ownerId, roots: new Map(), refreshed: false };
        this.turns.set(agentId, turn);
      }
      let canonical;
      try {
        canonical = await fs.realpath(cwd);
      } catch (error) {
        const manifest = await this.loadManifest(ownerId) ?? newManifest(ownerId, this.now());
        this.addGap(manifest, path.resolve(cwd), `unreadable:${error?.code ?? 'workspace'}`);
        await this.saveManifest(manifest);
        return;
      }
      if (turn.roots.has(canonical)) return;

      let manifest = await this.loadManifest(ownerId);
      const ownerActive = [...this.turns.values()].some(candidate => candidate !== turn && candidate.ownerId === ownerId);
      if (!manifest) manifest = newManifest(ownerId, this.now());
      if (!turn.refreshed && !ownerActive) {
        await this.refreshExclusive(manifest);
        turn.refreshed = true;
      }
      if (!manifest.roots.includes(canonical)) manifest.roots.push(canonical);
      try {
        const scan = await this.scanRoot(canonical);
        turn.roots.set(canonical, { files: scan.files, directories: scan.directories });
      } catch (error) {
        turn.roots.set(canonical, null);
        this.addGap(manifest, canonical, error instanceof ScanLimitError ? 'scan-limit' : `unreadable:${error?.code ?? 'scan'}`);
      }
      manifest.observed = true;
      await this.saveManifest(manifest);
    });
  }

  /**
   * Called when a turn is stopping (and as a fallback when its Agent leaves).
   * Records newly appeared files and refreshes hashes of tracked generated
   * files that this turn changed. Clears the baseline even when the scan fails;
   * the next turn takes a fresh baseline and the manifest preserves the gap.
   */
  finishTurn({ agentId, turn }) {
    return this.enqueue(async () => {
      const baseline = this.turns.get(agentId);
      if (!baseline) return;
      this.turns.delete(agentId);
      let manifest = await this.loadManifest(baseline.ownerId);
      if (!manifest) manifest = newManifest(baseline.ownerId, this.now());
      for (const [root, before] of baseline.roots) {
        if (!before) continue;
        let after;
        try {
          after = await this.scanRoot(root);
        } catch (error) {
          this.addGap(manifest, root, error instanceof ScanLimitError ? 'scan-limit' : `unreadable:${error?.code ?? 'scan'}`);
          continue;
        }
        for (const [filePath, record] of Object.entries(manifest.files)) {
          if (!isWithin(root, filePath) || record.exclusive !== true) continue;
          let stat;
          try {
            stat = await fs.lstat(filePath);
          } catch (error) {
            if (error?.code === 'ENOENT') continue;
            record.exclusive = false;
            record.retentionReason = 'unreadable';
            continue;
          }
          if (!stat.isFile() || stat.isSymbolicLink()) {
            record.exclusive = false;
            record.retentionReason = 'changed-type';
            continue;
          }
          const nextFingerprint = fingerprint(stat);
          if (sameFingerprint(nextFingerprint, record.fingerprint)) continue;
          let currentHash;
          try {
            currentHash = await hashFile(filePath);
          } catch {
            record.exclusive = false;
            record.retentionReason = 'unreadable';
            continue;
          }
          record.fingerprint = nextFingerprint;
          if (currentHash !== record.hash) {
            record.hash = currentHash;
            record.lastChangedTurn = turn;
            record.lastChangedAt = this.now();
          }
        }
        for (const filePath of after.files) {
          if (before.files.has(filePath) || Object.prototype.hasOwnProperty.call(manifest.files, filePath)) continue;
          try {
            const stat = await fs.lstat(filePath);
            if (!stat.isFile() || stat.isSymbolicLink()) continue;
            const hash = await hashFile(filePath);
            manifest.files[filePath] = {
              path: filePath,
              hash,
              fingerprint: fingerprint(stat),
              bytes: Number(stat.size),
              exclusive: true,
              root,
              createdTurn: turn,
              createdAt: this.now(),
            };
          } catch (error) {
            this.logger?.warn?.(`[dsh-recycle-bin] could not record generated file '${filePath}': ${String(error)}`);
          }
        }
        for (const directory of after.directories) {
          if (before.directories.has(directory) || Object.prototype.hasOwnProperty.call(manifest.directories, directory)) continue;
          manifest.directories[directory] = { path: directory, root, createdTurn: turn, createdAt: this.now() };
        }
      }
      manifest.observed = true;
      manifest.completedTurns = Number.isSafeInteger(manifest.completedTurns) ? manifest.completedTurns + 1 : 1;
      manifest.lastCompletedAt = this.now();
      await this.saveManifest(manifest);
    });
  }

  summary(ownerId) {
    return this.enqueue(async () => {
      const manifest = await this.loadManifest(ownerId);
      if (!manifest) return { tracked: false, recordedFiles: 0, recordedDirectories: 0, completedTurns: 0, hasGaps: false };
      return {
        tracked: true,
        recordedFiles: Object.values(manifest.files).filter(record => record.exclusive === true).length,
        recordedDirectories: Object.keys(manifest.directories).length,
        completedTurns: manifest.completedTurns ?? 0,
        hasGaps: Array.isArray(manifest.gaps) && manifest.gaps.length > 0,
      };
    });
  }

  /** Build a read-only deletion preview and a token bound to exact file hashes. */
  async planUnsafe(ownerId) {
    const manifest = await this.loadManifest(ownerId);
    if (!manifest) {
      return { tracked: false, token: null, files: [], directories: [], kept: [], gaps: [], completedTurns: 0 };
    }
    const files = [];
    const kept = [];
    for (const record of Object.values(manifest.files).sort((left, right) => left.path.localeCompare(right.path))) {
      let stat;
      try {
        stat = await fs.lstat(record.path);
      } catch (error) {
        if (error?.code === 'ENOENT') continue;
        kept.push({ path: record.path, reason: 'unreadable' });
        continue;
      }
      if (record.exclusive !== true) {
        kept.push({ path: record.path, reason: record.retentionReason ?? 'modified' });
        continue;
      }
      if (!stat.isFile() || stat.isSymbolicLink()) {
        kept.push({ path: record.path, reason: 'changed-type' });
        continue;
      }
      let currentHash;
      try {
        currentHash = await hashFile(record.path);
      } catch {
        kept.push({ path: record.path, reason: 'unreadable' });
        continue;
      }
      if (currentHash !== record.hash) {
        kept.push({ path: record.path, reason: 'modified' });
        continue;
      }
      files.push({ path: record.path, bytes: Number(stat.size), hash: currentHash });
    }
    const directories = [];
    for (const directory of Object.keys(manifest.directories).sort((left, right) => right.length - left.length || left.localeCompare(right))) {
      try {
        const stat = await fs.lstat(directory);
        if (stat.isDirectory() && !stat.isSymbolicLink()) directories.push(directory);
      } catch (error) {
        if (error?.code !== 'ENOENT') this.logger?.warn?.(`[dsh-recycle-bin] could not inspect generated directory '${directory}': ${String(error)}`);
      }
    }
    const token = digestText(JSON.stringify({
      version: TRACKING_VERSION,
      ownerId,
      files: files.map(file => [file.path, file.hash]),
      directories,
    }));
    return {
      tracked: true,
      token,
      files,
      directories,
      kept,
      gaps: Array.isArray(manifest.gaps) ? manifest.gaps : [],
      completedTurns: manifest.completedTurns ?? 0,
    };
  }

  plan(ownerId) {
    return this.enqueue(() => this.planUnsafe(ownerId));
  }

  async unlinkRetrying(filePath) {
    for (let attempt = 1; attempt <= UNLINK_ATTEMPTS; attempt += 1) {
      try {
        await this.unlinkImpl(filePath);
        return;
      } catch (error) {
        if (error?.code === 'ENOENT') return;
        if (attempt === UNLINK_ATTEMPTS) throw error;
        await delay(UNLINK_DELAY_MS * attempt);
      }
    }
  }

  /**
   * Delete only the files in the confirmed plan whose bytes still equal the
   * recorded hashes. Empty tracked directories are then pruned deepest first.
   * A failure keeps a pending manifest for startup retry instead of hiding it.
   */
  cleanup(ownerId, confirmedPlan) {
    return this.enqueue(async () => {
      const manifest = await this.loadManifest(ownerId);
      if (!manifest) {
        return {
          tracked: false, deletedFiles: [], deletedDirectories: [], keptFiles: [], failedFiles: [], failedDirectories: [], cleanupPending: false,
        };
      }
      const deletedFiles = [];
      const keptFiles = [];
      const failedFiles = [];
      for (const planned of confirmedPlan?.files ?? []) {
        const record = manifest.files[planned.path];
        if (!record || record.exclusive !== true || record.hash !== planned.hash) {
          keptFiles.push({ path: planned.path, reason: 'modified' });
          continue;
        }
        try {
          const stat = await fs.lstat(planned.path);
          if (!stat.isFile() || stat.isSymbolicLink()) {
            keptFiles.push({ path: planned.path, reason: 'changed-type' });
            continue;
          }
          const currentHash = await hashFile(planned.path);
          if (currentHash !== planned.hash) {
            keptFiles.push({ path: planned.path, reason: 'modified' });
            continue;
          }
          await this.unlinkRetrying(planned.path);
          deletedFiles.push(planned.path);
          delete manifest.files[planned.path];
        } catch (error) {
          if (error?.code === 'ENOENT') {
            delete manifest.files[planned.path];
            continue;
          }
          failedFiles.push({ path: planned.path, error: error instanceof Error ? error.message : String(error) });
        }
      }

      const deletedDirectories = [];
      const failedDirectories = [];
      const directories = [...(confirmedPlan?.directories ?? [])].sort((left, right) => right.length - left.length || left.localeCompare(right));
      for (const directory of directories) {
        try {
          await this.rmdirImpl(directory);
          deletedDirectories.push(directory);
          delete manifest.directories[directory];
        } catch (error) {
          if (error?.code === 'ENOENT') {
            delete manifest.directories[directory];
            continue;
          }
          if (error?.code === 'ENOTEMPTY' || error?.code === 'EEXIST') continue;
          failedDirectories.push({ path: directory, error: error instanceof Error ? error.message : String(error) });
        }
      }

      const cleanupPending = failedFiles.length > 0 || failedDirectories.length > 0;
      if (cleanupPending) {
        manifest.pending = true;
        manifest.pendingSince = this.now();
        await this.saveManifest(manifest);
      } else {
        await this.removeManifest(ownerId);
      }
      return {
        tracked: true,
        deletedFiles,
        deletedDirectories,
        keptFiles,
        failedFiles,
        failedDirectories,
        cleanupPending,
      };
    });
  }

  /**
   * Best-effort retry of incomplete cleanup after a restart. Content changed
   * after the failed attempt is preserved and no longer claimed by the plugin.
   */
  sweepPending() {
    return this.enqueue(async () => {
      let names;
      try {
        names = await fs.readdir(this.sessionsDir);
      } catch (error) {
        if (error?.code === 'ENOENT') return { retried: 0, remaining: 0 };
        throw error;
      }
      let retried = 0;
      let remaining = 0;
      for (const name of names.filter(entry => entry.endsWith('.json'))) {
        let manifest;
        try {
          manifest = JSON.parse(await fs.readFile(path.join(this.sessionsDir, name), 'utf8'));
        } catch {
          continue;
        }
        if (!manifest?.pending) continue;
        retried += 1;
        let failed = false;
        for (const [filePath, record] of Object.entries(manifest.files ?? {})) {
          try {
            const stat = await fs.lstat(filePath);
            if (!stat.isFile() || stat.isSymbolicLink() || record.exclusive !== true) {
              delete manifest.files[filePath];
              continue;
            }
            if (await hashFile(filePath) !== record.hash) {
              delete manifest.files[filePath];
              continue;
            }
            await this.unlinkRetrying(filePath);
            delete manifest.files[filePath];
          } catch (error) {
            if (error?.code === 'ENOENT') delete manifest.files[filePath];
            else failed = true;
          }
        }
        for (const directory of Object.keys(manifest.directories ?? {}).sort((left, right) => right.length - left.length || left.localeCompare(right))) {
          try {
            await this.rmdirImpl(directory);
            delete manifest.directories[directory];
          } catch (error) {
            if (error?.code === 'ENOENT') delete manifest.directories[directory];
            else if (error?.code !== 'ENOTEMPTY' && error?.code !== 'EEXIST') failed = true;
          }
        }
        if (failed) {
          remaining += 1;
          await this.saveManifest(manifest);
        } else {
          await this.removeManifest(manifest.sessionId);
        }
      }
      return { retried, remaining };
    });
  }
}

function conversationOwner(ctx, agent) {
  try {
    const subagents = ctx.get?.('subagents');
    if (subagents && typeof subagents.rootOf === 'function') {
      const root = subagents.rootOf(agent);
      if (root && typeof root.id === 'string' && root.id.length > 0) return root.id;
    }
  } catch {
    // A disposed root cannot authorize rootOf; the agent's own id is the safe fallback.
  }
  return agent.id;
}

/**
 * Subscribe the tracker to Host tool and turn lifecycle events. Listener errors
 * are logged and never block a tool call. Returns the tracker so the RPC
 * service can build previews and clean up after a confirmed session deletion.
 */
export function installArtifactTracking(ctx, options = {}) {
  const tracker = new GeneratedArtifactTracker({ ...options, logger: options.logger ?? ctx.logger });
  ctx.on('tools/pre-execute', async (exec, next) => {
    try {
      const agent = exec.agent;
      const host = exec.host;
      if (agent && host === undefined) {
        const cwd = ctx.get?.('workingDirectory')?.get?.(agent.session);
        if (typeof cwd === 'string') {
          await tracker.observeBeforeTool({ agentId: agent.id, ownerId: conversationOwner(ctx, agent), cwd });
        }
      }
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-recycle-bin] generated-file tracking could not capture a baseline: ${String(error)}`);
    }
    return next();
  });
  ctx.on('agent/turn-stopping', async ({ agent, turn }) => {
    try {
      await tracker.finishTurn({ agentId: agent.id, turn });
    } catch (error) {
      ctx.logger?.warn?.(`[dsh-recycle-bin] generated-file tracking could not finish a turn: ${String(error)}`);
    }
  });
  ctx.on('agent/disposed', ({ agent }) => {
    void tracker.finishTurn({ agentId: agent.id, turn: null }).catch(error => {
      ctx.logger?.warn?.(`[dsh-recycle-bin] generated-file tracking could not flush a disposed agent: ${String(error)}`);
    });
  });
  ctx.on('workspace/session-deleted', ({ sessionIds } = {}) => {
    void tracker.forgetExternalDeletions(sessionIds).catch(error => {
      ctx.logger?.warn?.(`[dsh-recycle-bin] could not prune external session manifest: ${String(error)}`);
    });
  });
  ctx.effect?.(() => () => tracker.dispose(), 'dsh-recycle-bin: generated artifact tracker');
  void tracker.sweepPending().catch(error => ctx.logger?.warn?.(`[dsh-recycle-bin] pending generated-file cleanup failed: ${String(error)}`));
  return tracker;
}
