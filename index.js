/**
 * Recycle bin for archived DeepSeek Harness sessions.
 *
 * Archive is DSH's non-destructive hiding mechanism. This Host half exposes a
 * small authenticated RPC channel backed by the live Workspace registry and
 * Session persistence: list archived items, restore one, or permanently remove
 * one after checking that it is archived and no longer owned by a live Agent.
 */
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const name = 'dsh-recycle-bin';
export const inject = ['workspaceRegistry', 'sessionPersistence', 'sessionQuery', 'connection'];

/** Logical Connection channel; physical transport and authentication belong to DSH. */
export const CHANNEL = '/dsh-recycle-bin';

/** Failure with a stable code the Client can localize. */
export class RecycleBinError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'RecycleBinError';
    this.code = code;
    this.details = details;
  }
}

/** Encode a session id exactly like dsh-session-persistence-jsonl's format helper. */
export function encodeSegment(raw) {
  if (raw.length === 0) throw new RecycleBinError('invalid-request', 'Session id must not be empty.');
  if (raw === '.') return '~002E';
  if (raw === '..') return '~002E~002E';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    const ch = String.fromCharCode(code);
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch;
    else out += '~' + code.toString(16).toUpperCase().padStart(4, '0');
  }
  return out;
}

function isSessionId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 512;
}

function requireSessionId(payload) {
  const id = payload && typeof payload === 'object' ? payload.sessionId : undefined;
  if (!isSessionId(id)) throw new RecycleBinError('invalid-request', 'Expected a non-empty string sessionId.');
  return id;
}

function ok(value) {
  return { ok: true, value };
}

function fail(code, message, details = {}) {
  return { ok: false, error: { code, message, details } };
}

function errorResult(error, signal, logger) {
  if (error instanceof RecycleBinError) return fail(error.code, error.message, error.details);
  if (signal?.aborted) return fail('cancelled', 'The operation was cancelled.');
  logger?.warn?.(`[dsh-recycle-bin] ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  return fail('internal', error instanceof Error ? error.message : String(error));
}

/** Serialize destructive/registry mutations from this plugin instance. */
function createSerialQueue() {
  let tail = Promise.resolve();
  return (task) => {
    const run = tail.then(task, task);
    tail = run.then(() => undefined, () => undefined);
    return run;
  };
}

/**
 * Convert a persistence snapshot location into a verified session-owned folder.
 * Only the folder named after the exact encoded SessionId is eligible.
 */
function locateSessionDirectory(snapshot, sessionId) {
  const location = snapshot?.location;
  if (!location || location.kind !== 'jsonl' || typeof location.path !== 'string') {
    throw new RecycleBinError('unsupported-storage', 'Permanent deletion currently requires the JSONL session store.');
  }
  const logPath = path.resolve(location.path);
  const sessionDir = path.dirname(logPath);
  const projectDir = path.dirname(sessionDir);
  const root = path.dirname(projectDir);
  if (path.basename(sessionDir) !== encodeSegment(sessionId) || path.dirname(root) === root) {
    throw new RecycleBinError('unsafe-storage', 'The session storage location failed its ownership check.');
  }
  return { sessionDir, root };
}

/** Staging lives beside, never inside, the persistence root so DSH never lists it. */
export function stagingRootFor(root) {
  return path.join(path.dirname(root), `.${path.basename(root)}-dsh-recycle-bin-staging`);
}

function registryInternalsAvailable(registry) {
  return typeof registry?.enqueueOperation === 'function'
    && typeof registry?.setState === 'function'
    && typeof registry?.requireState === 'function';
}

/**
 * Find the AgentLoop lifecycle effect that owns one live Agent.
 *
 * DSH 0.3.0-rc.4 exposes AgentHandle.dispose() only to the caller of
 * ctx.agents.resume()/create(); SessionController keeps the Agent and drops
 * the handle. AgentLoop labels its per-Agent generator effect
 * `agentLoop.scope(<sessionId>)`, and invoking that exact effect runs the
 * same teardown as AgentHandle.dispose(): cancel, settle, dispose the Agent
 * scope, close the session writer, and detach Agent/Session. We only call it
 * for an archived, idle, activity-free Agent and verify its removal before
 * touching the session files. If this private layout is absent, deletion
 * refuses with `session-live` instead of guessing.
 */
export function findAgentLifecycleEffect(ctx, sessionId) {
  try {
    const loop = ctx.get?.('agentLoop');
    // `loop.ctx` is re-traced to the caller by Cordis's Service proxy. The
    // plain `runtime` holder is the AgentLoop's own plugin context.
    const fiber = loop?.runtime?.ctx?.fiber ?? loop?.ctx?.fiber;
    const disposables = fiber?._disposables ?? fiber?.disposables;
    if (!disposables) return null;
    const label = `agentLoop.scope(${sessionId})`;
    for (const disposer of Array.from(disposables)) {
      if (typeof disposer !== 'function') continue;
      for (const symbol of Object.getOwnPropertySymbols(disposer)) {
        const meta = disposer[symbol];
        if (meta && meta.label === label) return disposer;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Remove a deleted Session from archive state and Workspace accounting.
 * Runs on the registry's own operation chain so it cannot interleave with
 * archive/unarchive/delete-workspace mutations. The Workspace never exposes a
 * delete-session operation, so this uses its current in-process state owner;
 * availability is checked before anything is moved on disk.
 */
async function removeSessionFromRegistry(registry, sessionId) {
  const run = async () => {
    if (!registry.archivedSessionIds.includes(sessionId)) return;
    // Detach accounting first: the item stays archived (hidden) until its final
    // accounting slot is gone, so the sidebar never flashes a deleted session.
    for (const workspace of registry.list()) {
      if (workspace.sessionIds.includes(sessionId)) await workspace.detachSession(sessionId);
    }
    const state = registry.requireState();
    const next = {
      ...state,
      archivedSessionIds: state.archivedSessionIds.filter(id => id !== sessionId),
      pinnedSessionIds: state.pinnedSessionIds.filter(id => id !== sessionId),
    };
    await registry.setState(next);
  };
  if (typeof registry.enqueueOperation === 'function') await registry.enqueueOperation(run);
  else await run();
}

/** Best-effort cleanup for staging folders left by an interrupted deletion. */
export async function sweepStaging(ctx, logger = ctx?.logger) {
  let snapshots;
  try {
    snapshots = await ctx.sessionPersistence.list();
  } catch (error) {
    logger?.warn?.(`[dsh-recycle-bin] staging sweep skipped: ${String(error)}`);
    return;
  }
  const roots = new Set();
  for (const snapshot of snapshots) {
    const location = snapshot.location;
    if (!location || location.kind !== 'jsonl' || typeof location.path !== 'string') continue;
    const root = path.dirname(path.dirname(path.dirname(path.resolve(location.path))));
    if (path.dirname(root) !== root) roots.add(root);
  }
  for (const root of roots) {
    const stagingRoot = stagingRootFor(root);
    let entries;
    try {
      entries = await fs.readdir(stagingRoot, { withFileTypes: true });
    } catch (error) {
      if (error?.code === 'ENOENT') continue;
      logger?.warn?.(`[dsh-recycle-bin] cannot inspect staging folder '${stagingRoot}': ${String(error)}`);
      continue;
    }
    for (const entry of entries) {
      try {
        await fs.rm(path.join(stagingRoot, entry.name), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      } catch (error) {
        logger?.warn?.(`[dsh-recycle-bin] staging cleanup failed for '${entry.name}': ${String(error)}`);
      }
    }
    try {
      await fs.rmdir(stagingRoot);
    } catch {
      // Not empty (a concurrent deletion or a still-locked leftover) or already gone.
    }
  }
}

/**
 * Build the recycle-bin operations over the current Host services.
 * @param ctx - Host plugin context with workspaceRegistry, sessionPersistence, sessionQuery.
 */
export function createRecycleBinService(ctx) {
  const registry = ctx.workspaceRegistry;
  const persistence = ctx.sessionPersistence;
  const logger = ctx.logger;
  const serialize = createSerialQueue();

  async function listArchived(signal) {
    const abortSignal = signal ?? new AbortController().signal;
    const snapshots = await persistence.list({ signal: abortSignal });
    abortSignal.throwIfAborted();
    const persisted = new Map(snapshots.map(snapshot => [snapshot.header.id, snapshot]));
    // The archive set appends on archive; show the most recently archived first.
    const archivedIds = [...registry.archivedSessionIds].reverse();
    const existingIds = archivedIds.filter(id => persisted.has(id));

    const workspaceBySession = new Map();
    for (const workspace of registry.list()) {
      for (const sessionId of workspace.sessionIds) {
        if (!workspaceBySession.has(sessionId)) workspaceBySession.set(sessionId, workspace);
      }
    }

    const titles = new Map();
    if (existingIds.length > 0 && typeof ctx.sessionQuery?.readTitleSnapshots === 'function') {
      try {
        const observations = await ctx.sessionQuery.readTitleSnapshots(existingIds, abortSignal);
        for (const observation of observations) {
          if (observation?.status === 'fulfilled' && typeof observation.value?.title?.title === 'string') {
            const title = observation.value.title.title.trim();
            if (title.length > 0) titles.set(observation.sessionId, title);
          }
        }
      } catch (error) {
        if (abortSignal.aborted) throw error;
        logger?.warn?.(`[dsh-recycle-bin] title lookup failed; listing fallback titles: ${String(error)}`);
      }
    }

    const agents = ctx.get?.('agents');
    const items = await Promise.all(existingIds.map(async (sessionId) => {
      const snapshot = persisted.get(sessionId);
      const workspace = workspaceBySession.get(sessionId);
      const agent = agents?.get?.(sessionId);
      const running = agent?.status === 'running';
      let blockReason = null;
      if (agent?.status === 'running') {
        blockReason = 'running';
      } else {
        // Active work can outlive the Agent's own idle status (jobs, subagents,
        // schedules) or exist without a live Agent, so list the same protection
        // as delete.
        let hasActiveWork = false;
        try {
          const activity = await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]));
          hasActiveWork = Array.isArray(activity) && activity.length > 0;
        } catch (error) {
          logger?.warn?.(`[dsh-recycle-bin] activity check failed for listing '${sessionId}': ${String(error)}`);
        }
        if (hasActiveWork) blockReason = 'running';
        else if (agent) {
          // An idle, activity-free resident Agent can be released through its
          // lifecycle effect immediately before deletion.
          blockReason = findAgentLifecycleEffect(ctx, sessionId) ? null : 'live';
        } else if (!snapshot.location || snapshot.location.kind !== 'jsonl') {
          blockReason = 'unsupported';
        }
      }
      return {
        id: sessionId,
        title: titles.get(sessionId) ?? null,
        workspaceTitle: workspace?.title ?? null,
        workspacePath: workspace?.path ?? null,
        createdAt: snapshot.header.createdAt ?? null,
        sizeBytes: typeof snapshot.sizeBytes === 'number' ? snapshot.sizeBytes : null,
        eventCount: typeof snapshot.eventCount === 'number' ? snapshot.eventCount : null,
        live: Boolean(agent),
        running,
        canDelete: blockReason === null,
        blockReason,
      };
    }));

    return { items, total: items.length, refreshedAt: Date.now() };
  }

  function restore(sessionId) {
    return serialize(async () => {
      if (!registry.archivedSessionIds.includes(sessionId)) {
        return { restored: false, alreadyRestored: true, sessionId };
      }
      try {
        await registry.unarchiveSession(sessionId);
      } catch (error) {
        throw new RecycleBinError('restore-failed', `Could not restore '${sessionId}': ${String(error)}`);
      }
      return { restored: true, sessionId };
    });
  }

  function remove(sessionId) {
    return serialize(async () => {
      if (!registry.archivedSessionIds.includes(sessionId)) {
        throw new RecycleBinError('not-archived', 'Only an archived session can be permanently deleted.');
      }
      const agent = ctx.get?.('agents')?.get?.(sessionId);
      if (agent?.status === 'running') {
        throw new RecycleBinError('session-running', 'The archived session is still running.');
      }
      // Refuse while any turn, subagent, job, or schedule still belongs to it.
      // Check even without a live Agent: a background job or schedule may hold
      // the session identity after the Agent itself became idle or detached.
      let activity;
      try {
        activity = await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]));
      } catch (error) {
        throw new RecycleBinError('delete-failed', `Could not verify whether the archived session is idle: ${String(error)}`);
      }
      if (Array.isArray(activity) && activity.length > 0) {
        throw new RecycleBinError('session-running', 'The archived session still has active work.');
      }
      if (agent) {
        const release = findAgentLifecycleEffect(ctx, sessionId);
        if (!release) {
          throw new RecycleBinError(
            'session-live',
            'The archived session is still loaded by this DSH process; restart DSH before deleting it.',
          );
        }
        try {
          await release();
        } catch (error) {
          throw new RecycleBinError('delete-failed', `Could not release the resident Agent: ${String(error)}`);
        }
        if (ctx.get?.('agents')?.get?.(sessionId) || ctx.get?.('sessions')?.get?.(sessionId)) {
          throw new RecycleBinError('session-live', 'The archived session is still loaded after releasing its Agent.');
        }
      }
      if (!registryInternalsAvailable(registry)) {
        throw new RecycleBinError('unsupported-storage', 'This DSH version does not expose the Workspace registry internals required for safe permanent deletion.');
      }

      const snapshots = await persistence.list();
      const snapshot = snapshots.find(candidate => candidate.header.id === sessionId);
      if (!snapshot) throw new RecycleBinError('not-found', 'The archived session log no longer exists.');
      const location = locateSessionDirectory(snapshot, sessionId);
      let stat;
      try {
        stat = await fs.lstat(location.sessionDir);
      } catch (error) {
        if (error?.code === 'ENOENT') stat = null;
        else throw new RecycleBinError('delete-failed', `Cannot inspect session storage: ${String(error)}`);
      }
      if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) {
        throw new RecycleBinError('unsafe-storage', 'The session storage path is not a session-owned directory.');
      }

      const stagingRoot = stagingRootFor(location.root);
      let stagingPath = null;
      if (stat) {
        try {
          await fs.mkdir(stagingRoot, { recursive: true });
          stagingPath = path.join(stagingRoot, `${encodeSegment(sessionId)}-${randomUUID()}`);
          await fs.rename(location.sessionDir, stagingPath);
        } catch (error) {
          throw new RecycleBinError('delete-failed', `Could not move the session log to protected staging: ${String(error)}`);
        }
      }

      // The confirmed item is now hidden in staging. Finish the durable registry
      // update; on failure restore the log folder before reporting the failure.
      try {
        await removeSessionFromRegistry(registry, sessionId);
      } catch (error) {
        let rolledBack = !stagingPath;
        if (stagingPath) {
          try {
            await fs.rename(stagingPath, location.sessionDir);
            rolledBack = true;
          } catch (rollbackError) {
            logger?.error?.(`[dsh-recycle-bin] rollback failed for '${sessionId}': ${String(rollbackError)}`);
          }
        }
        throw new RecycleBinError(
          'delete-failed',
          rolledBack
            ? `Could not update the workspace registry; the session log was left intact: ${String(error)}`
            : `The registry update failed and the session log could not be restored: ${String(error)}`,
          { rolledBack },
        );
      }

      let cleanupPending = false;
      if (stagingPath) {
        try {
          await fs.rm(stagingPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
          try {
            await fs.rmdir(stagingRoot);
          } catch {
            // Another confirmed deletion is using the shared staging folder.
          }
        } catch (error) {
          cleanupPending = true;
          logger?.warn?.(`[dsh-recycle-bin] session '${sessionId}' left the registry, but staging cleanup is pending: ${String(error)}`);
        }
      }
      return { deleted: true, sessionId, cleanupPending };
    });
  }

  return { listArchived, restore, remove };
}

/** Dispatch one Connection RPC endpoint with stable success/failure envelopes. */
export function createRpcHandler(ctx) {
  const service = createRecycleBinService(ctx);
  return async (endpoint, payload, signal) => {
    try {
      switch (endpoint) {
        case 'list':
          return ok(await service.listArchived(signal));
        case 'restore':
          return ok(await service.restore(requireSessionId(payload)));
        case 'delete':
          return ok(await service.remove(requireSessionId(payload)));
        default:
          return fail('invalid-request', `Unknown recycle-bin endpoint '${endpoint}'.`);
      }
    } catch (error) {
      return errorResult(error, signal, ctx.logger);
    }
  };
}

/** Host plugin entry: register the authenticated RPC channel and sweep leftovers. */
export function apply(ctx) {
  const handler = createRpcHandler(ctx);
  ctx.effect(() => ctx.connection.rpc.handle(CHANNEL, handler), 'dsh-recycle-bin: rpc channel');
  // Staging folders can only exist after a previously confirmed deletion. Sweep
  // them without delaying activation or failing the plugin if one is still locked.
  void sweepStaging(ctx).catch(error => ctx.logger?.warn?.(`[dsh-recycle-bin] startup sweep failed: ${String(error)}`));
}
