/**
 * Recycle bin for archived DeepSeek Harness sessions.
 *
 * Archive is DSH's non-destructive hiding mechanism. This Host half exposes a
 * small authenticated RPC channel backed by the live Workspace registry and
 * Session persistence: list archived items, restore one, or permanently remove
 * one after checking that it is archived and no longer owned by a live Agent.
 * DSH 0.4.0-rc.1+ uses `workspaceRegistry.deleteSession()` so DSH cascades
 * subagent/side-session storage removal and announces `workspace/session-deleted`.
 * Earlier DSH 0.4 prereleases use the backend's own deletion reservation with
 * registry rollback, and DSH 0.3 JSONL (which has no deletion API) uses the
 * API; that backend uses the guarded staging fallback retained from 1.0.x.
 */
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { installArtifactTracking } from './tracking.js';

export const name = 'dsh-recycle-bin';
export const inject = ['workspaceRegistry', 'sessionPersistence', 'sessionQuery', 'connection'];

/** Logical Connection channel; physical transport and authentication belong to DSH. */
export const CHANNEL = '/dsh-recycle-bin';
export const DEFAULT_LIST_CONCURRENCY = 12;

/** Failure with a stable code the Client can localize. */
export class RecycleBinError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'RecycleBinError';
    this.code = code;
    this.details = details;
  }
}

/** Encode a session id like the legacy JSONL layout helper (kept for diagnostics and demos). */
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

async function mapBounded(items, concurrency, mapper) {
  const limit = Math.max(1, Math.trunc(concurrency) || DEFAULT_LIST_CONCURRENCY);
  const results = new Array(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await mapper(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

/** Guarded staging location for DSH 0.3 JSONL deletion and pre-1.1.0 leftovers. */
export function stagingRootFor(root) {
  return path.join(path.dirname(root), `.${path.basename(root)}-dsh-recycle-bin-staging`);
}

/**
 * Select the storage deletion protocol from runtime capabilities, not from a
 * version string. DSH 0.4.0-rc.1+ exposes `workspaceRegistry.deleteSession()`,
 * earlier DSH 0.4 prereleases expose `sessionPersistence.reserveDeletion()`,
 * and DSH 0.3's JSONL backend uses guarded staged deletion.
 */
function deletionMode(registry, persistence) {
  if (typeof registry?.deleteSession === 'function') {
    if (typeof persistence?.capabilities === 'function') {
      try {
        return persistence.capabilities()?.delete === true ? 'registry' : null;
      } catch {
        return null;
      }
    }
    return 'registry';
  }
  if (typeof persistence?.reserveDeletion === 'function') {
    try {
      return persistence.capabilities?.()?.delete === true && registryInternalsAvailable(registry)
        ? 'reservation'
        : null;
    } catch {
      return null;
    }
  }
  // A backend that declares capabilities but has no deletion API is unsupported.
  if (typeof persistence?.capabilities === 'function') return null;
  return typeof persistence?.open === 'function' && registryInternalsAvailable(registry)
    ? 'staged-jsonl'
    : null;
}

function isJsonlSnapshot(snapshot) {
  return Boolean(snapshot?.location
    && snapshot.location.kind === 'jsonl'
    && typeof snapshot.location.path === 'string');
}

/**
 * Convert a legacy persistence snapshot location into a verified session-owned
 * folder. Only the folder named after the exact encoded SessionId is eligible.
 */
function locateSessionDirectory(snapshot, sessionId) {
  if (!isJsonlSnapshot(snapshot)) {
    throw new RecycleBinError('unsupported-storage', 'Permanent deletion on this DSH version requires the JSONL session store.');
  }
  const logPath = path.resolve(snapshot.location.path);
  const sessionDir = path.dirname(logPath);
  const projectDir = path.dirname(sessionDir);
  const root = path.dirname(projectDir);
  if (path.basename(sessionDir) !== encodeSegment(sessionId) || path.dirname(root) === root) {
    throw new RecycleBinError('unsafe-storage', 'The session storage location failed its ownership check.');
  }
  return { sessionDir, root };
}

function registryInternalsAvailable(registry) {
  return typeof registry?.enqueueOperation === 'function'
    && typeof registry?.setState === 'function'
    && typeof registry?.requireState === 'function';
}

/** Read a Workspace's directory on DSH 0.3 (path) and DSH 0.4+ (environments). */
function workspaceDirectory(registry, workspace, logger) {
  if (!workspace) return null;
  if (typeof workspace.path === 'string') return workspace.path;
  try {
    if (typeof registry?.environments?.mainDirectory === 'function' && workspace.defaultEnvironmentId !== undefined) {
      return registry.environments.mainDirectory(workspace.defaultEnvironmentId);
    }
  } catch (error) {
    logger?.warn?.(`[dsh-recycle-bin] could not resolve the directory for workspace '${workspace.id}': ${String(error)}`);
  }
  return null;
}

function sameIds(left, right) {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

function mapRegistryDeleteError(error) {
  if (error instanceof RecycleBinError) return error;
  const name = error?.name;
  const code = error?.code;
  if (name === 'WorkspaceUnknownSessionError') {
    return new RecycleBinError('not-found', 'The archived session log no longer exists.');
  }
  if (name === 'WorkspaceSessionDeleteUnsupportedError' || code === 'SESSION_DELETE_UNSUPPORTED') {
    return new RecycleBinError('unsupported-storage', 'This session storage backend does not support permanent deletion.');
  }
  if (
    name === 'SessionAlreadyOwnedError'
    || code === 'SESSION_ALREADY_OWNED'
    || name === 'WorkspaceSessionReleaseTimeoutError'
  ) {
    return new RecycleBinError(
      'session-live',
      'The archived session is still in use by DSH; close it or restart DSH before deleting it.',
    );
  }
  if (name === 'WorkspaceSessionDeleteOriginError') {
    return new RecycleBinError(
      'delete-failed',
      'Subagent sessions with an existing parent session are deleted together with their parent session.',
    );
  }
  if (name === 'WorkspaceSessionDeleteFailedError') {
    const remainingSessionIds = Array.isArray(error.remainingSessionIds) ? [...error.remainingSessionIds] : undefined;
    return new RecycleBinError(
      'delete-failed',
      `Could not delete the archived session: ${String(error)}`,
      remainingSessionIds ? { remainingSessionIds } : {},
    );
  }
  return new RecycleBinError('delete-failed', `Could not delete the archived session: ${String(error)}`);
}

async function acquireDeletionReservation(persistence, sessionId) {
  try {
    return await persistence.reserveDeletion(sessionId);
  } catch (error) {
    if (error?.name === 'SessionAlreadyOwnedError' || error?.code === 'SESSION_ALREADY_OWNED') {
      throw new RecycleBinError(
        'session-live',
        'The archived session is still in use by DSH; close it or restart DSH before deleting it.',
      );
    }
    throw new RecycleBinError('delete-failed', `Could not reserve the session for deletion: ${String(error)}`);
  }
}

/**
 * Find the AgentLoop lifecycle effect that owns one live Agent.
 *
 * DSH 0.3.0-rc.4 and 0.4.0-alpha.1 expose AgentHandle.dispose() only to the caller of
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
 * Remove archive/Workspace references and then run the version-specific
 * deletion step. This runs on the registry's operation chain so it cannot
 * interleave with archive/unarchive mutations. DSH still has no public
 * "delete session from Workspace" operation, so the registry state owner is
 * used. If the update or `deleteBackend` fails, both the membership and archive
 * arrays are restored before the error is reported.
 */
async function deleteSessionThroughRegistry(registry, sessionId, logger, deleteBackend) {
  return registry.enqueueOperation(async () => {
    if (!registry.archivedSessionIds.includes(sessionId)) {
      throw new RecycleBinError('not-archived', 'Only an archived session can be permanently deleted.');
    }
    const previousState = registry.requireState();
    const memberships = [];
    for (const workspace of registry.list()) {
      const ids = [...workspace.sessionIds];
      const index = ids.indexOf(sessionId);
      if (index !== -1) memberships.push({ workspace, before: ids[index + 1] });
    }

    let changed = false;
    try {
      // Detach accounting first: the item stays archived (hidden) until its final
      // accounting slot is gone, so the sidebar never flashes a deleted session.
      for (const { workspace } of memberships) {
        changed = true;
        await workspace.detachSession(sessionId);
      }
      const state = registry.requireState();
      await registry.setState({
        ...state,
        archivedSessionIds: state.archivedSessionIds.filter(id => id !== sessionId),
        pinnedSessionIds: state.pinnedSessionIds.filter(id => id !== sessionId),
      });
      await deleteBackend();
    } catch (error) {
      if (!changed) throw error;
      const rollbackErrors = [];
      for (const { workspace, before } of memberships) {
        try {
          await workspace.attachSession(sessionId);
          await workspace.insertSessionBefore(sessionId, before);
        } catch (rollbackError) {
          rollbackErrors.push(String(rollbackError));
        }
      }
      try {
        const current = registry.requireState();
        if (!sameIds(current.archivedSessionIds, previousState.archivedSessionIds)
          || !sameIds(current.pinnedSessionIds, previousState.pinnedSessionIds)) {
          await registry.setState({
            ...current,
            archivedSessionIds: [...previousState.archivedSessionIds],
            pinnedSessionIds: [...previousState.pinnedSessionIds],
          });
        }
      } catch (rollbackError) {
        rollbackErrors.push(String(rollbackError));
      }
      const rolledBack = rollbackErrors.length === 0;
      if (!rolledBack) {
        logger?.error?.(`[dsh-recycle-bin] rollback failed for '${sessionId}': ${rollbackErrors.join('; ')}`);
      }
      throw new RecycleBinError(
        'delete-failed',
        rolledBack
          ? `The session could not be deleted; its workspace state was restored: ${String(error)}`
          : `The session could not be deleted and workspace state could not be fully restored: ${String(error)}`,
        rolledBack ? { rolledBack: true } : { rolledBack: false, rollbackErrors },
      );
    }
  });
}

/**
 * Best-effort cleanup for staging folders. DSH 0.4 uses its own backend
 * deletion, so here they are leftovers from 1.0.x; DSH 0.3 still stages here
 * when its JSONL backend lacks a native deletion API. Candidate folders come
 * from current persistence roots plus DSH_HOME, so a sole-session cleanup can
 * still be retried after that session has left the registry.
 */
export async function sweepStaging(ctx, logger = ctx?.logger, options = {}) {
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
  const stagingRoots = new Set([...roots].map(root => stagingRootFor(root)));
  const searchParents = new Set([...roots].map(root => path.dirname(root)));
  if (typeof options.dshHome === 'string' && options.dshHome.length > 0) {
    searchParents.add(path.resolve(options.dshHome));
  }
  for (const parent of searchParents) {
    let entries;
    try {
      entries = await fs.readdir(parent, { withFileTypes: true });
    } catch (error) {
      if (error?.code !== 'ENOENT') logger?.warn?.(`[dsh-recycle-bin] cannot inspect DSH home '${parent}': ${String(error)}`);
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.') && entry.name.endsWith('-dsh-recycle-bin-staging')) {
        stagingRoots.add(path.join(parent, entry.name));
      }
    }
  }
  for (const stagingRoot of stagingRoots) {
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
export function createRecycleBinService(ctx, options = {}) {
  const registry = ctx.workspaceRegistry;
  const persistence = ctx.sessionPersistence;
  const logger = ctx.logger;
  const tracker = options.tracker ?? null;
  const listConcurrency = options.listConcurrency ?? DEFAULT_LIST_CONCURRENCY;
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
    const mode = deletionMode(registry, persistence);
    const deletionSupported = mode !== null;
    const items = await mapBounded(existingIds, listConcurrency, async (sessionId) => {
      abortSignal.throwIfAborted();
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
        // An idle, activity-free resident Agent can be released through its
        // lifecycle effect immediately before deletion.
        else if (agent && !findAgentLifecycleEffect(ctx, sessionId)) blockReason = 'live';
        else if (!deletionSupported || (mode === 'staged-jsonl' && !isJsonlSnapshot(snapshot))) blockReason = 'unsupported';
      }
      const item = {
        id: sessionId,
        title: titles.get(sessionId) ?? null,
        workspaceTitle: workspace?.title ?? null,
        workspacePath: workspaceDirectory(registry, workspace, logger),
        createdAt: snapshot.header.createdAt ?? null,
        sizeBytes: typeof snapshot.sizeBytes === 'number' ? snapshot.sizeBytes : null,
        eventCount: typeof snapshot.eventCount === 'number' ? snapshot.eventCount : null,
        live: Boolean(agent),
        running,
        canDelete: blockReason === null,
        blockReason,
      };
      if (tracker) item.artifactTracking = await tracker.summary(sessionId);
      return item;
    });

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

  function inspect(sessionId) {
    return serialize(async () => {
      if (!registry.archivedSessionIds.includes(sessionId)) {
        throw new RecycleBinError('not-archived', 'Only an archived session can be permanently deleted.');
      }
      const snapshots = await persistence.list();
      if (!snapshots.some(snapshot => snapshot.header.id === sessionId)) {
        throw new RecycleBinError('not-found', 'The archived session log no longer exists.');
      }
      if (!tracker) {
        return {
          sessionId, tracked: false, token: null, files: [], directories: [], kept: [], gaps: [], completedTurns: 0,
        };
      }
      const plan = await tracker.plan(sessionId);
      return {
        sessionId,
        tracked: plan.tracked,
        token: plan.token,
        files: plan.files.map(file => ({ path: file.path, bytes: file.bytes })),
        directories: plan.directories,
        kept: plan.kept,
        gaps: plan.gaps,
        completedTurns: plan.completedTurns,
      };
    });
  }

  function remove(sessionId, removeOptions = {}) {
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
      const mode = deletionMode(registry, persistence);
      if (!mode) {
        throw new RecycleBinError(
          'unsupported-storage',
          'This session storage backend does not support permanent deletion.',
        );
      }
      if (mode !== 'registry' && !registryInternalsAvailable(registry)) {
        throw new RecycleBinError(
          'unsupported-storage',
          'This DSH version does not expose the Workspace registry internals required for safe permanent deletion.',
        );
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

      // The user must have seen the exact generated-file plan before any
      // workspace file can be deleted. The token is bound to paths and hashes.
      await tracker?.settle();
      let artifactPlan = null;
      if (tracker) {
        artifactPlan = await tracker.plan(sessionId);
        const needsArtifactConfirmation = artifactPlan.files.length > 0 || artifactPlan.directories.length > 0;
        if (needsArtifactConfirmation && removeOptions?.confirmationToken !== artifactPlan.token) {
          throw new RecycleBinError(
            'confirmation-required',
            'The generated-file cleanup preview must be reviewed before permanent deletion.',
            {
              artifacts: {
                tracked: artifactPlan.tracked,
                token: artifactPlan.token,
                files: artifactPlan.files.map(file => ({ path: file.path, bytes: file.bytes })),
                directories: artifactPlan.directories,
                kept: artifactPlan.kept,
                gaps: artifactPlan.gaps,
                completedTurns: artifactPlan.completedTurns,
              },
            },
          );
        }
      }

      let storageCleanupPending = false;
      let deletedSessionIds = [sessionId];
      const releaseCleaningMark = tracker && typeof tracker.markCleaning === 'function'
        ? tracker.markCleaning(sessionId)
        : null;
      try {
        if (mode === 'registry') {
          try {
            const removedIds = await registry.deleteSession(sessionId);
            if (Array.isArray(removedIds) && removedIds.length > 0) deletedSessionIds = [...removedIds];
          } catch (error) {
            throw mapRegistryDeleteError(error);
          }
        } else if (mode === 'reservation') {
          // Reserve first: this takes DSH's write claim and, for a stored log,
          // its cross-process write lock. Nothing changes if another writer owns it.
          const reservation = await acquireDeletionReservation(persistence, sessionId);
          try {
            let snapshots;
            try {
              snapshots = await persistence.list();
            } catch (error) {
              throw new RecycleBinError('delete-failed', `Could not read session storage before deletion: ${String(error)}`);
            }
            if (!snapshots.some(candidate => candidate.header.id === sessionId)) {
              throw new RecycleBinError('not-found', 'The archived session log no longer exists.');
            }
            await deleteSessionThroughRegistry(registry, sessionId, logger, () => reservation.delete());
          } finally {
            try {
              await reservation.release();
            } catch (error) {
              logger?.warn?.(`[dsh-recycle-bin] could not release the deletion reservation for '${sessionId}': ${String(error)}`);
            }
          }
        } else {
          // DSH 0.3.0-rc.4's JSONL backend has no delete API. Detach only the
          // verified session-owned folder under protected staging; the registry
          // update then makes the deletion durable. Restore it on any failure.
          let snapshots;
          try {
            snapshots = await persistence.list();
          } catch (error) {
            throw new RecycleBinError('delete-failed', `Could not read session storage before deletion: ${String(error)}`);
          }
          const snapshot = snapshots.find(candidate => candidate.header.id === sessionId);
          if (!snapshot) throw new RecycleBinError('not-found', 'The archived session log no longer exists.');
          const location = locateSessionDirectory(snapshot, sessionId);
          let stat;
          try {
            stat = await fs.lstat(location.sessionDir);
          } catch (error) {
            if (error?.code === 'ENOENT') stat = null;
            else throw new RecycleBinError('delete-failed', `Could not inspect session storage: ${String(error)}`);
          }
          if (stat && (!stat.isDirectory() || stat.isSymbolicLink())) {
            throw new RecycleBinError('unsafe-storage', 'The session storage path is not a session-owned directory.');
          }

          const stagingRoot = stagingRootFor(location.root);
          let stagingPath = null;
          let writeHandle = null;
          try {
            if (stat) {
              // Hold DSH 0.3's own cross-process write ownership for the rename
              // and registry update. This is the legacy equivalent of the
              // deletion reservation and blocks concurrent DSH writers.
              try {
                writeHandle = await persistence.open(sessionId, 'write');
              } catch (error) {
                if (error?.name === 'SessionAlreadyOwnedError' || error?.code === 'SESSION_ALREADY_OWNED') {
                  throw new RecycleBinError(
                    'session-live',
                    'The archived session is still in use by DSH; close it or restart DSH before deleting it.',
                  );
                }
                if (error?.name === 'SessionPersistenceNotFoundError') {
                  throw new RecycleBinError('not-found', 'The archived session log no longer exists.');
                }
                throw new RecycleBinError('delete-failed', `Could not claim write ownership of the session log: ${String(error)}`);
              }
              try {
                await fs.mkdir(stagingRoot, { recursive: true });
                stagingPath = path.join(stagingRoot, `${encodeSegment(sessionId)}-${randomUUID()}`);
                await fs.rename(location.sessionDir, stagingPath);
              } catch (error) {
                throw new RecycleBinError('delete-failed', `Could not move the session log to protected staging: ${String(error)}`);
              }
            }

            try {
              await deleteSessionThroughRegistry(registry, sessionId, logger, async () => {});
            } catch (error) {
              let rolledBack = !stagingPath;
              if (stagingPath) {
                try {
                  await fs.rename(stagingPath, location.sessionDir);
                  rolledBack = true;
                  stagingPath = null;
                  await fs.rmdir(stagingRoot).catch(() => {});
                } catch (rollbackError) {
                  logger?.error?.(`[dsh-recycle-bin] rollback failed for '${sessionId}': ${String(rollbackError)}`);
                }
              }
              if (error instanceof RecycleBinError && rolledBack) throw error;
              throw new RecycleBinError(
                'delete-failed',
                rolledBack
                  ? `Could not update the workspace registry; the session log was left intact: ${String(error)}`
                  : `The registry update failed and the session log could not be restored: ${String(error)}`,
                { rolledBack },
              );
            }

            // Ownership can be released once the durable registry update made
            // the session inaccessible through DSH. Close before removing the
            // staged files so Windows does not reject deletion of open files.
            if (writeHandle) {
              try {
                await writeHandle.close();
                writeHandle = null;
              } catch (error) {
                logger?.warn?.(`[dsh-recycle-bin] could not release the session write handle for '${sessionId}': ${String(error)}`);
              }
            }

            if (stagingPath) {
              try {
                await fs.rm(stagingPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
                stagingPath = null;
                try {
                  await fs.rmdir(stagingRoot);
                } catch {
                  // Another confirmed deletion is using the shared staging folder.
                }
              } catch (error) {
                storageCleanupPending = true;
                logger?.warn?.(`[dsh-recycle-bin] session '${sessionId}' left the registry, but staging cleanup is pending: ${String(error)}`);
              }
            }
          } finally {
            if (writeHandle) {
              try {
                await writeHandle.close();
              } catch (error) {
                logger?.warn?.(`[dsh-recycle-bin] could not release the session write handle for '${sessionId}': ${String(error)}`);
              }
            }
          }
        }
      } catch (error) {
        releaseCleaningMark?.();
        if (error instanceof RecycleBinError) throw error;
        throw new RecycleBinError('delete-failed', `Could not delete the archived session: ${String(error)}`);
      }
      if (!tracker) {
        releaseCleaningMark?.();
        return {
          deleted: true,
          sessionId,
          cleanupPending: false,
          ...(storageCleanupPending ? { storageCleanupPending: true } : {}),
        };
      }
      let cleanup;
      try {
        cleanup = await tracker.cleanup(sessionId, artifactPlan);
      } catch (error) {
        logger?.warn?.(`[dsh-recycle-bin] generated-file cleanup failed for '${sessionId}': ${String(error)}`);
        cleanup = {
          tracked: artifactPlan.tracked,
          deletedFiles: [],
          deletedDirectories: [],
          keptFiles: [],
          failedFiles: [],
          failedDirectories: [],
          cleanupPending: true,
          error: error instanceof Error ? error.message : String(error),
        };
      } finally {
        releaseCleaningMark?.();
      }
      if (typeof tracker.forgetExternalDeletions === 'function') {
        const descendantIds = deletedSessionIds.filter(id => id !== sessionId);
        if (descendantIds.length > 0) {
          await tracker.forgetExternalDeletions(descendantIds).catch(() => {});
        }
      }
      return {
        deleted: true,
        sessionId,
        cleanupPending: cleanup.cleanupPending === true,
        cleanup,
        ...(storageCleanupPending ? { storageCleanupPending: true } : {}),
      };
    });
  }

  return { listArchived, restore, inspect, remove };
}

/** Dispatch one Connection RPC endpoint with stable success/failure envelopes. */
export function createRpcHandler(ctx, options = {}) {
  const service = createRecycleBinService(ctx, options);
  return async (endpoint, payload, signal) => {
    try {
      switch (endpoint) {
        case 'list':
          return ok(await service.listArchived(signal));
        case 'restore':
          return ok(await service.restore(requireSessionId(payload)));
        case 'inspect':
          return ok(await service.inspect(requireSessionId(payload)));
        case 'delete':
          return ok(await service.remove(requireSessionId(payload), {
            confirmationToken: payload && typeof payload.confirmationToken === 'string' ? payload.confirmationToken : null,
          }));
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
  const tracker = installArtifactTracking(ctx);
  const handler = createRpcHandler(ctx, { tracker });
  ctx.effect(() => ctx.connection.rpc.handle(CHANNEL, handler), 'dsh-recycle-bin: rpc channel');
  // DSH 0.4's backend cleans its own residue. On DSH 0.3 this also retries a
  // failed staging cleanup, including a sole-session root with no snapshots left.
  void sweepStaging(ctx, ctx.logger, { dshHome: path.dirname(path.dirname(tracker.stateDir)) })
    .catch(error => ctx.logger?.warn?.(`[dsh-recycle-bin] startup sweep failed: ${String(error)}`));
}
