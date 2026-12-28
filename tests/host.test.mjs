import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  RecycleBinError, createRecycleBinService, createRpcHandler, encodeSegment, stagingRootFor, sweepStaging,
} from '../index.js';
import { GeneratedArtifactTracker } from '../tracking.js';

class FakeWorkspace {
  constructor(fields) {
    this.id = fields.id;
    this.title = fields.title;
    this.defaultEnvironmentId = `env-${fields.id}`;
    this.directory = fields.directory;
    this.record = { sessionIds: [...fields.sessionIds] };
  }
  get sessionIds() { return [...this.record.sessionIds]; }
  async detachSession(id) {
    this.record.sessionIds = this.record.sessionIds.filter(value => value !== id);
  }
  async attachSession(id) {
    if (!this.record.sessionIds.includes(id)) this.record.sessionIds.unshift(id);
  }
  async insertSessionBefore(id, beforeId) {
    const current = [...this.record.sessionIds];
    if (!current.includes(id)) throw new Error(`session '${id}' is not in workspace '${this.id}'`);
    if (beforeId !== undefined && !current.includes(beforeId)) throw new Error(`anchor '${beforeId}' is not in workspace '${this.id}'`);
    const without = current.filter(value => value !== id);
    const at = beforeId === undefined ? without.length : without.indexOf(beforeId);
    without.splice(at, 0, id);
    this.record.sessionIds = without;
  }
}

function makeRegistry({ archived, workspaces, failState = false }) {
  let state = {
    initialized: true,
    workspaceIds: workspaces.map(workspace => workspace.id),
    archivedSessionIds: [...archived],
    pinnedSessionIds: [],
  };
  const environments = new Map(workspaces.map(workspace => [workspace.defaultEnvironmentId, workspace.directory]));
  return {
    get state() { return state; },
    environments: {
      mainDirectory(id) {
        if (!environments.has(id)) throw new Error(`unknown environment '${id}'`);
        return environments.get(id);
      },
    },
    list: () => workspaces,
    get archivedSessionIds() { return state.archivedSessionIds; },
    get pinnedSessionIds() { return state.pinnedSessionIds; },
    requireState: () => state,
    async setState(next) {
      if (failState) throw new Error('simulated registry write failure');
      state = { ...next };
    },
    async enqueueOperation(operation) { return operation(); },
    async unarchiveSession(id) {
      if (!state.archivedSessionIds.includes(id)) return;
      await this.setState({ ...state, archivedSessionIds: state.archivedSessionIds.filter(value => value !== id) });
    },
  };
}

function makePersistence(snapshots, { deleteSupported = true, reserveError = null, deleteError = null } = {}) {
  const state = {
    deleteSupported,
    reserveError,
    deleteError,
    reservations: new Map(),
    reserveCalls: [],
    releaseCalls: [],
    deleteCalls: [],
    activeWriters: new Set(),
  };
  const persistence = {
    async list() { return snapshots; },
    capabilities() { return { delete: state.deleteSupported }; },
    async reserveDeletion(id) {
      state.reserveCalls.push(id);
      if (state.reserveError) throw state.reserveError;
      if (!state.deleteSupported) {
        const error = new Error(`session '${id}' deletion is unsupported by this backend`);
        error.code = 'SESSION_DELETE_UNSUPPORTED';
        throw error;
      }
      if (state.activeWriters.has(id) || state.reservations.has(id)) {
        const error = new Error(`session '${id}' is already owned by an active write handle`);
        error.name = 'SessionAlreadyOwnedError';
        throw error;
      }
      const reservation = {
        state: 'held',
        async delete() {
          if (reservation.state !== 'held') throw new Error(`reservation for '${id}' is already ${reservation.state}`);
          state.deleteCalls.push(id);
          if (state.deleteError) throw state.deleteError;
          const index = snapshots.findIndex(snapshot => snapshot.header.id === id);
          if (index !== -1) {
            const snapshot = snapshots[index];
            if (snapshot.location?.kind === 'jsonl') {
              await fs.rm(path.dirname(snapshot.location.path), { recursive: true, force: true });
            }
            snapshots.splice(index, 1);
          }
          reservation.state = 'deleted';
          state.reservations.delete(id);
        },
        async release() {
          state.releaseCalls.push(id);
          if (reservation.state === 'held') {
            reservation.state = 'released';
            state.reservations.delete(id);
          }
        },
      };
      reservation[Symbol.asyncDispose] = () => reservation.release();
      state.reservations.set(id, reservation);
      return reservation;
    },
  };
  return { persistence, state };
}

/** DSH 0.3.0-rc.4 JSONL surface: no capabilities() and no reserveDeletion(). */
function makeLegacyPersistence(snapshots) {
  const state = { legacy: true, activeWriters: new Set(), openCalls: [], closeCalls: [] };
  return {
    persistence: {
      async list() { return snapshots; },
      async open(id, access) {
        state.openCalls.push({ id, access });
        if (state.activeWriters.has(id)) {
          const error = new Error(`session '${id}' is already owned by an active write handle`);
          error.name = 'SessionAlreadyOwnedError';
          throw error;
        }
        state.activeWriters.add(id);
        let closed = false;
        return {
          id,
          access,
          async close() {
            if (closed) return;
            closed = true;
            state.closeCalls.push(id);
            state.activeWriters.delete(id);
          },
        };
      },
    },
    state,
  };
}

function makeFixture({
  archived, titles = {}, agents = {}, failState = false, deleteSupported = true, reserveError = null, deleteError = null,
  legacy = false,
} = {}) {
  // Canonicalize the existing temp ancestor: Windows CI exposes it as an 8.3
  // alias (RUNNER~1), while the tracker records canonical real paths.
  const root = path.join(realpathSync.native(os.tmpdir()), `dsh-recycle-bin-test-${process.pid}-${Math.random().toString(36).slice(2)}`);
  const sessions = path.join(root, 'sessions');
  const workspaceRoot = path.join(root, 'work');
  const workspace = new FakeWorkspace({
    id: 'ws-1', title: 'Project Alpha', directory: workspaceRoot, sessionIds: [...archived],
  });
  const secondWorkspace = new FakeWorkspace({ id: 'ws-2', title: 'Project Beta', directory: path.join(root, 'other'), sessionIds: ['keep-me'] });
  const registry = makeRegistry({ archived, workspaces: [workspace, secondWorkspace], failState });
  if (legacy) {
    // DSH 0.3 exposes the canonical workspace path as Workspace.path and has
    // no environments service; the 0.4 path remains intentionally absent.
    for (const item of [workspace, secondWorkspace]) {
      Object.defineProperty(item, 'path', { get() { return this.directory; }, enumerable: true });
    }
    delete registry.environments;
  }
  const snapshots = [];
  const { persistence, state: persistenceState } = legacy
    ? makeLegacyPersistence(snapshots)
    : makePersistence(snapshots, { deleteSupported, reserveError, deleteError });
  const logger = { warnings: [], errors: [], warn(message) { this.warnings.push(String(message)); }, error(message) { this.errors.push(String(message)); } };
  const agentsLookup = {
    get(id) { return agents[id]; },
  };
  const ctx = {
    workspaceRegistry: registry,
    sessionPersistence: persistence,
    sessionQuery: {
      async readTitleSnapshots(ids) {
        return ids.map(id => titles[id] === undefined
          ? { sessionId: id, status: 'fulfilled', value: { session: { id }, title: undefined } }
          : { sessionId: id, status: 'fulfilled', value: { session: { id }, title: { title: titles[id], updatedAt: 1 } } });
      },
    },
    get(name) { return name === 'agents' ? agentsLookup : undefined; },
    async waterfall() { return []; },
    logger,
  };
  return {
    root, sessions, workspaceRoot, workspace, secondWorkspace, registry, snapshots, ctx, logger, persistence, persistenceState,
  };
}

async function seedSession(fixture, id, { cwd, createdAt = 1_700_000_000_000, file = 'session.v4.jsonl.zstd' } = {}) {
  const projectDir = path.join(fixture.sessions, `--${encodeSegment(cwd ?? fixture.workspaceRoot)}--`);
  const sessionDir = path.join(projectDir, encodeSegment(id));
  await fs.mkdir(sessionDir, { recursive: true });
  const logPath = path.join(sessionDir, file);
  await fs.writeFile(logPath, `fake log for ${id}`);
  const snapshot = {
    header: { id, version: 4, createdAt, cwd: cwd ?? fixture.workspaceRoot, isSeeded: false },
    formatStatus: 'current',
    revision: 'rev-1',
    eventCount: 3,
    sizeBytes: 64,
    location: { kind: 'jsonl', path: logPath },
  };
  fixture.snapshots.push(snapshot);
  return { projectDir, sessionDir, logPath, snapshot };
}

/** Record every directory and file byte under one test tree for exact before/after comparison. */
async function snapshotTree(root) {
  const entries = {};
  async function walk(dir, prefix) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const relative = prefix ? path.join(prefix, entry.name) : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        entries[relative] = 'dir';
        await walk(full, relative);
      } else {
        entries[relative] = (await fs.readFile(full)).toString('base64');
      }
    }
  }
  await walk(root, '');
  return entries;
}

test('encodeSegment keeps ids stable and escapes unsafe code units', () => {
  assert.equal(encodeSegment('session-abc_123'), 'session-abc_123');
  assert.equal(encodeSegment('a/b'), 'a~002Fb');
  assert.equal(encodeSegment('..'), '~002E~002E');
});

test('listArchived reads the workspace main directory from DSH 0.4 environments and shows live state', async () => {
  const fixture = makeFixture({
    archived: ['session-old', 'session-live', 'session-running', 'session-missing', 'session-new'],
    titles: { 'session-old': '旧项目', 'session-new': '新项目' },
    agents: { 'session-live': { status: 'idle' }, 'session-running': { status: 'running' } },
  });
  try {
    await seedSession(fixture, 'session-old');
    await seedSession(fixture, 'session-new');
    await seedSession(fixture, 'session-live');
    await seedSession(fixture, 'session-running');
    const service = createRecycleBinService(fixture.ctx);
    const result = await service.listArchived(new AbortController().signal);
    assert.deepEqual(result.items.map(item => item.id), ['session-new', 'session-running', 'session-live', 'session-old']);
    assert.equal(result.total, 4);
    const byId = Object.fromEntries(result.items.map(item => [item.id, item]));
    assert.equal(byId['session-old'].title, '旧项目');
    assert.equal(byId['session-new'].title, '新项目');
    assert.equal(byId['session-new'].workspaceTitle, 'Project Alpha');
    assert.equal(byId['session-new'].workspacePath, fixture.workspaceRoot);
    assert.equal('path' in fixture.workspace, false, 'the removed Workspace.path field is not required');
    assert.equal(byId['session-new'].canDelete, true);
    assert.equal(byId['session-new'].blockReason, null);
    assert.equal(byId['session-running'].blockReason, 'running');
    assert.equal(byId['session-running'].canDelete, false);
    assert.equal(byId['session-live'].blockReason, 'live');
    assert.equal(byId['session-live'].canDelete, false);
    assert.equal(byId['session-old'].title, '旧项目');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete releases an idle resident archived Agent through its lifecycle effect, then deletes its data', async () => {
  const fixture = makeFixture({ archived: ['session-live'] });
  try {
    const target = await seedSession(fixture, 'session-live');
    const agents = new Map([['session-live', { status: 'idle' }]]);
    const sessions = new Map([['session-live', {}]]);
    const effect = () => {
      agents.delete('session-live');
      sessions.delete('session-live');
      fixture.persistenceState.activeWriters.delete('session-live');
    };
    effect[Symbol.for('cordis.effect')] = { label: 'agentLoop.scope(session-live)', children: [] };
    const unrelated = () => {};
    unrelated[Symbol.for('cordis.effect')] = { label: 'agentLoop.scope(session-other)', children: [] };
    fixture.persistenceState.activeWriters.add('session-live');
    fixture.ctx.get = (name) => {
      if (name === 'agents') return { get: id => agents.get(id) };
      if (name === 'sessions') return { get: id => sessions.get(id) };
      if (name === 'agentLoop') return { runtime: { ctx: { fiber: { _disposables: [unrelated, effect] } } } };
      return undefined;
    };

    const service = createRecycleBinService(fixture.ctx);
    const before = await service.listArchived();
    assert.equal(before.items[0].live, true);
    assert.equal(before.items[0].canDelete, true, 'an idle resident Agent with a lifecycle effect is deletable');
    assert.equal(before.items[0].blockReason, null);

    const result = await service.remove('session-live');
    assert.equal(result.deleted, true);
    assert.equal(agents.has('session-live'), false);
    assert.deepEqual(fixture.persistenceState.reserveCalls, ['session-live']);
    assert.deepEqual(fixture.persistenceState.deleteCalls, ['session-live']);
    await assert.rejects(fs.stat(target.sessionDir), error => error.code === 'ENOENT');
    assert.deepEqual(fixture.registry.archivedSessionIds, []);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete refuses a live archived session when DSH provides no lifecycle effect and active work exists', async () => {
  const fixture = makeFixture({ archived: ['session-live', 'session-busy'] });
  try {
    const a = await seedSession(fixture, 'session-live');
    const b = await seedSession(fixture, 'session-busy');
    const agents = new Map([
      ['session-live', { status: 'idle' }],
      ['session-busy', { status: 'idle' }],
    ]);
    fixture.ctx.get = (name) => {
      if (name === 'agents') return { get: id => agents.get(id) };
      if (name === 'agentLoop') return { runtime: { ctx: { fiber: { _disposables: [] } } } };
      return undefined;
    };
    fixture.ctx.waterfall = async (_event, request) => (
      request.sessionId === 'session-busy' ? [{ kind: 'job' }] : []
    );
    const service = createRecycleBinService(fixture.ctx);
    const listed = await service.listArchived();
    assert.deepEqual(listed.items.map(item => [item.id, item.blockReason]), [
      ['session-busy', 'running'],
      ['session-live', 'live'],
    ]);
    await assert.rejects(service.remove('session-live'), error => error.code === 'session-live');
    await assert.rejects(service.remove('session-busy'), error => error.code === 'session-running');
    assert.equal(await fs.readFile(a.logPath, 'utf8'), 'fake log for session-live');
    assert.equal(await fs.readFile(b.logPath, 'utf8'), 'fake log for session-busy');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete protects active background work even when no live Agent is present', async () => {
  const fixture = makeFixture({ archived: ['session-job'] });
  try {
    const target = await seedSession(fixture, 'session-job');
    fixture.ctx.waterfall = async () => [{ kind: 'job' }];
    const service = createRecycleBinService(fixture.ctx);
    const listed = await service.listArchived();
    assert.equal(listed.items[0].blockReason, 'running');
    assert.equal(listed.items[0].canDelete, false);
    await assert.rejects(service.remove('session-job'), error => error.code === 'session-running');
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-job');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-job']);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('restore unarchives only archived sessions and is idempotent otherwise', async () => {
  const fixture = makeFixture({ archived: ['session-a', 'session-b'] });
  try {
    const service = createRecycleBinService(fixture.ctx);
    const restored = await service.restore('session-a');
    assert.deepEqual(restored, { restored: true, sessionId: 'session-a' });
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-b']);
    assert.ok(fixture.workspace.sessionIds.includes('session-a'), 'accounting slot is untouched by restore');

    const again = await service.restore('session-a');
    assert.deepEqual(again, { restored: false, alreadyRestored: true, sessionId: 'session-a' });
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-b']);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete rejects anything not archived without touching its files', async () => {
  const fixture = makeFixture({ archived: [] });
  try {
    fixture.workspace.record.sessionIds = ['session-visible'];
    const { sessionDir, logPath } = await seedSession(fixture, 'session-visible');
    const service = createRecycleBinService(fixture.ctx);
    await assert.rejects(service.remove('session-visible'), error => error instanceof RecycleBinError && error.code === 'not-archived');
    assert.equal(await fs.readFile(logPath, 'utf8'), 'fake log for session-visible');
    assert.equal((await fs.stat(sessionDir)).isDirectory(), true);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete refuses running and resident live archived sessions', async () => {
  const fixture = makeFixture({
    archived: ['session-running', 'session-live'],
    agents: { 'session-running': { status: 'running' }, 'session-live': { status: 'idle' } },
  });
  try {
    const a = await seedSession(fixture, 'session-running');
    const b = await seedSession(fixture, 'session-live');
    const service = createRecycleBinService(fixture.ctx);
    await assert.rejects(service.remove('session-running'), error => error.code === 'session-running');
    await assert.rejects(service.remove('session-live'), error => error.code === 'session-live');
    assert.equal(await fs.readFile(a.logPath, 'utf8'), 'fake log for session-running');
    assert.equal(await fs.readFile(b.logPath, 'utf8'), 'fake log for session-live');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-running', 'session-live']);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete removes only the selected archived session folder and workspace references', async () => {
  const fixture = makeFixture({ archived: ['session-keep', 'session-delete'] });
  try {
    fixture.workspace.record.sessionIds = ['session-keep', 'session-delete'];
    const keep = await seedSession(fixture, 'session-keep');
    const target = await seedSession(fixture, 'session-delete');
    const stagingRoot = stagingRootFor(fixture.sessions);
    const service = createRecycleBinService(fixture.ctx);
    const result = await service.remove('session-delete');
    assert.deepEqual(result, { deleted: true, sessionId: 'session-delete', cleanupPending: false });
    await assert.rejects(fs.stat(target.sessionDir), error => error.code === 'ENOENT');
    assert.equal(await fs.readFile(keep.logPath, 'utf8'), 'fake log for session-keep');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-keep']);
    assert.deepEqual(fixture.workspace.sessionIds, ['session-keep']);
    assert.deepEqual(fixture.secondWorkspace.sessionIds, ['keep-me']);
    assert.deepEqual(await fs.readdir(stagingRoot).catch(() => []), [], 'staging is empty after success');
    // The project folder itself is not a session-owned artifact and remains.
    assert.equal((await fs.stat(target.projectDir)).isDirectory(), true);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('permanent deletion is byte-for-byte isolated: workspace files and every sibling session survive', async () => {
  const fixture = makeFixture({ archived: ['session-delete', 'session-sibling', 'session-other'] });
  try {
    fixture.workspace.record.sessionIds = ['session-delete', 'session-sibling'];
    fixture.secondWorkspace.record.sessionIds = ['session-other', 'keep-me'];
    const target = await seedSession(fixture, 'session-delete');
    const sibling = await seedSession(fixture, 'session-sibling');
    const other = await seedSession(fixture, 'session-other', { cwd: fixture.secondWorkspace.directory });

    // Session-owned extra artifacts (not only the main log) belong to the target.
    await fs.mkdir(path.join(target.sessionDir, 'nested'), { recursive: true });
    await fs.writeFile(path.join(target.sessionDir, 'nested', 'checkpoint.bin'), Buffer.from([0, 1, 2, 255]));

    // Real-looking project files live outside the session store and must never move.
    await fs.mkdir(path.join(fixture.workspaceRoot, 'src'), { recursive: true });
    await fs.writeFile(path.join(fixture.workspaceRoot, 'README.project.md'), 'Project Alpha source of truth');
    await fs.writeFile(path.join(fixture.workspaceRoot, 'src', 'main.js'), 'export const answer = 42;\\n');
    await fs.mkdir(fixture.secondWorkspace.directory, { recursive: true });
    await fs.writeFile(path.join(fixture.secondWorkspace.directory, 'keep.txt'), 'Project Beta data');
    await fs.writeFile(path.join(fixture.root, 'outside-workspace.txt'), 'unrelated file outside both workspaces');

    const before = await snapshotTree(fixture.root);
    const targetPrefix = path.relative(fixture.root, target.sessionDir) + path.sep;
    const service = createRecycleBinService(fixture.ctx);
    const result = await service.remove('session-delete');
    assert.deepEqual(result, { deleted: true, sessionId: 'session-delete', cleanupPending: false });
    assert.deepEqual(fixture.persistenceState.reserveCalls, ['session-delete']);
    assert.deepEqual(fixture.persistenceState.deleteCalls, ['session-delete']);
    assert.equal(fixture.persistenceState.reservations.size, 0, 'the backend deletion reservation is released');

    // Compare the complete fixture tree: only the chosen session-owned subtree may vanish.
    const after = await snapshotTree(fixture.root);
    const expected = {};
    for (const [relative, value] of Object.entries(before)) {
      if (relative === path.relative(fixture.root, target.sessionDir) || relative.startsWith(targetPrefix)) continue;
      expected[relative] = value;
    }
    assert.deepEqual(after, expected, 'every file and directory other than the selected session folder must be byte-identical');

    // Explicit assertions for the important survivors (also keep failures readable).
    assert.equal(await fs.readFile(path.join(fixture.workspaceRoot, 'README.project.md'), 'utf8'), 'Project Alpha source of truth');
    assert.equal(await fs.readFile(path.join(fixture.workspaceRoot, 'src', 'main.js'), 'utf8'), 'export const answer = 42;\\n');
    assert.equal(await fs.readFile(path.join(fixture.secondWorkspace.directory, 'keep.txt'), 'utf8'), 'Project Beta data');
    assert.equal(await fs.readFile(sibling.logPath, 'utf8'), 'fake log for session-sibling');
    assert.equal(await fs.readFile(other.logPath, 'utf8'), 'fake log for session-other');
    await assert.rejects(fs.stat(target.sessionDir), error => error.code === 'ENOENT');
    assert.equal((await fs.stat(target.projectDir)).isDirectory(), true, 'the containing project log folder remains');
    assert.equal((await fs.stat(fixture.workspaceRoot)).isDirectory(), true, 'the user workspace folder remains');
    assert.equal((await fs.stat(fixture.secondWorkspace.directory)).isDirectory(), true, 'the unrelated workspace remains');

    // Registry cleanup filters exactly one SessionId and leaves every other identity/order intact.
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-sibling', 'session-other']);
    assert.deepEqual(fixture.registry.state.archivedSessionIds, ['session-sibling', 'session-other']);
    assert.deepEqual(fixture.registry.state.workspaceIds, ['ws-1', 'ws-2']);
    assert.deepEqual(fixture.workspace.sessionIds, ['session-sibling']);
    assert.deepEqual(fixture.secondWorkspace.sessionIds, ['session-other', 'keep-me']);
    await assert.rejects(fs.stat(stagingRootFor(fixture.sessions)), error => error.code === 'ENOENT');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('confirmed deletion removes only tracked new files after the session backend succeeds', async () => {
  const fixture = makeFixture({ archived: ['session-clean'] });
  try {
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    const existing = path.join(fixture.workspaceRoot, 'index.html');
    await fs.writeFile(existing, 'existing page — must survive');
    const target = await seedSession(fixture, 'session-clean');
    const tracker = new GeneratedArtifactTracker({ stateDir: path.join(fixture.root, 'state') });
    await tracker.observeBeforeTool({ agentId: 'session-clean', ownerId: 'session-clean', cwd: fixture.workspaceRoot });
    const page = path.join(fixture.workspaceRoot, 'generated-report.html');
    const gallery = path.join(fixture.workspaceRoot, 'generated-gallery');
    const image = path.join(gallery, 'chart.svg');
    await fs.writeFile(page, '<h1>new generated report</h1>');
    await fs.mkdir(gallery);
    await fs.writeFile(image, '<svg/>');
    await tracker.finishTurn({ agentId: 'session-clean', turn: 1 });
    const service = createRecycleBinService(fixture.ctx, { tracker });

    const listed = await service.listArchived();
    assert.deepEqual(listed.items[0].artifactTracking, {
      tracked: true, recordedFiles: 2, recordedDirectories: 1, completedTurns: 1, hasGaps: false,
    });
    const preview = await service.inspect('session-clean');
    assert.equal(preview.tracked, true);
    assert.deepEqual(preview.files.map(file => file.path).sort(), [page, image].sort());
    assert.deepEqual(preview.directories, [gallery]);
    assert.deepEqual(preview.kept, []);
    assert.match(preview.token, /^[a-f0-9]{64}$/);

    await assert.rejects(
      service.remove('session-clean'),
      error => error instanceof RecycleBinError && error.code === 'confirmation-required' && error.details.artifacts.token === preview.token,
    );
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-clean');
    assert.equal(await fs.readFile(page, 'utf8'), '<h1>new generated report</h1>');
    assert.deepEqual(fixture.persistenceState.reserveCalls, [], 'no backend reservation before artifact confirmation');

    const result = await service.remove('session-clean', { confirmationToken: preview.token });
    assert.equal(result.deleted, true);
    assert.equal(result.cleanupPending, false);
    assert.equal(result.cleanup.tracked, true);
    assert.deepEqual(result.cleanup.deletedFiles.sort(), [page, image].sort());
    assert.deepEqual(result.cleanup.deletedDirectories, [gallery]);
    assert.deepEqual(result.cleanup.keptFiles, []);
    await assert.rejects(fs.stat(page), error => error.code === 'ENOENT');
    await assert.rejects(fs.stat(gallery), error => error.code === 'ENOENT');
    assert.equal(await fs.readFile(existing, 'utf8'), 'existing page — must survive');
    await assert.rejects(fs.stat(target.sessionDir), error => error.code === 'ENOENT');
    assert.equal((await tracker.summary('session-clean')).tracked, false);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('a file changed after preview is preserved and is never deleted by a stale confirmation', async () => {
  const fixture = makeFixture({ archived: ['session-changed'] });
  try {
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    const target = await seedSession(fixture, 'session-changed');
    const tracker = new GeneratedArtifactTracker({ stateDir: path.join(fixture.root, 'state') });
    await tracker.observeBeforeTool({ agentId: 'session-changed', ownerId: 'session-changed', cwd: fixture.workspaceRoot });
    const page = path.join(fixture.workspaceRoot, 'report.html');
    const secondPage = path.join(fixture.workspaceRoot, 'still-tracked.html');
    await fs.writeFile(page, 'agent version');
    await fs.writeFile(secondPage, 'another agent output');
    await tracker.finishTurn({ agentId: 'session-changed', turn: 1 });
    const service = createRecycleBinService(fixture.ctx, { tracker });
    const first = await service.inspect('session-changed');
    await fs.writeFile(page, 'user edited this after preview');

    const second = await service.inspect('session-changed');
    assert.notEqual(second.token, first.token);
    assert.deepEqual(second.files.map(file => file.path), [secondPage]);
    assert.deepEqual(second.kept, [{ path: page, reason: 'modified' }]);
    await assert.rejects(
      service.remove('session-changed', { confirmationToken: first.token }),
      error => error instanceof RecycleBinError && error.code === 'confirmation-required' && error.details.artifacts.token === second.token,
    );
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-changed');
    assert.equal(await fs.readFile(secondPage, 'utf8'), 'another agent output');
    const result = await service.remove('session-changed', { confirmationToken: second.token });
    assert.equal(result.deleted, true);
    assert.equal(result.cleanupPending, false);
    assert.deepEqual(result.cleanup.deletedFiles, [secondPage]);
    assert.deepEqual(result.cleanup.keptFiles, []);
    assert.equal(await fs.readFile(page, 'utf8'), 'user edited this after preview');
    await assert.rejects(fs.stat(target.sessionDir), error => error.code === 'ENOENT');
    await assert.rejects(fs.stat(secondPage), error => error.code === 'ENOENT');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('a failed session deletion never removes generated files or the tracking manifest', async () => {
  const fixture = makeFixture({ archived: ['session-fail-clean'] });
  try {
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    const target = await seedSession(fixture, 'session-fail-clean');
    fixture.persistenceState.deleteError = new Error('simulated backend deletion failure');
    const tracker = new GeneratedArtifactTracker({ stateDir: path.join(fixture.root, 'state') });
    await tracker.observeBeforeTool({ agentId: 'session-fail-clean', ownerId: 'session-fail-clean', cwd: fixture.workspaceRoot });
    const page = path.join(fixture.workspaceRoot, 'report.html');
    await fs.writeFile(page, 'agent output, must remain on failed deletion');
    await tracker.finishTurn({ agentId: 'session-fail-clean', turn: 1 });
    const service = createRecycleBinService(fixture.ctx, { tracker });
    const preview = await service.inspect('session-fail-clean');
    await assert.rejects(
      service.remove('session-fail-clean', { confirmationToken: preview.token }),
      error => error instanceof RecycleBinError && error.code === 'delete-failed',
    );
    assert.equal(await fs.readFile(page, 'utf8'), 'agent output, must remain on failed deletion');
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-fail-clean');
    assert.equal((await tracker.summary('session-fail-clean')).recordedFiles, 1);
    assert.equal((await service.inspect('session-fail-clean')).token, preview.token);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete refuses backends without the DSH deletion capability and never reserves or touches storage', async () => {
  const fixture = makeFixture({ archived: ['session-other'], deleteSupported: false });
  try {
    const target = await seedSession(fixture, 'session-other');
    const service = createRecycleBinService(fixture.ctx);
    const listed = await service.listArchived();
    assert.equal(listed.items[0].blockReason, 'unsupported');
    assert.equal(listed.items[0].canDelete, false);
    await assert.rejects(
      service.remove('session-other'),
      error => error instanceof RecycleBinError && error.code === 'unsupported-storage',
    );
    assert.deepEqual(fixture.persistenceState.reserveCalls, []);
    assert.deepEqual(fixture.persistenceState.deleteCalls, []);
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-other');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-other']);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete reports a backend session still owned by another writer as session-live without deleting it', async () => {
  const fixture = makeFixture({ archived: ['session-owned'] });
  try {
    const target = await seedSession(fixture, 'session-owned');
    fixture.persistenceState.activeWriters.add('session-owned');
    const service = createRecycleBinService(fixture.ctx);
    await assert.rejects(
      service.remove('session-owned'),
      error => error instanceof RecycleBinError && error.code === 'session-live',
    );
    assert.deepEqual(fixture.persistenceState.reserveCalls, ['session-owned']);
    assert.deepEqual(fixture.persistenceState.deleteCalls, []);
    assert.deepEqual(fixture.persistenceState.releaseCalls, []);
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-owned');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-owned']);
    assert.deepEqual(fixture.workspace.sessionIds, ['session-owned']);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete rolls membership and archive state back and releases the reservation when backend deletion fails', async () => {
  const fixture = makeFixture({ archived: ['session-keep', 'session-fail', 'session-tail'] });
  try {
    const keep = await seedSession(fixture, 'session-keep');
    const target = await seedSession(fixture, 'session-fail');
    const tail = await seedSession(fixture, 'session-tail');
    fixture.registry.state.pinnedSessionIds = ['some-other-pin'];
    fixture.persistenceState.deleteError = new Error('simulated backend rename failure');
    const service = createRecycleBinService(fixture.ctx);
    await assert.rejects(service.remove('session-fail'), error => (
      error instanceof RecycleBinError
      && error.code === 'delete-failed'
      && error.details.rolledBack === true
    ));
    assert.deepEqual(fixture.workspace.sessionIds, ['session-keep', 'session-fail', 'session-tail'], 'original membership position is restored');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-keep', 'session-fail', 'session-tail'], 'original archive order is restored');
    assert.deepEqual(fixture.registry.state.pinnedSessionIds, ['some-other-pin']);
    assert.deepEqual(fixture.persistenceState.reserveCalls, ['session-fail']);
    assert.deepEqual(fixture.persistenceState.deleteCalls, ['session-fail']);
    assert.deepEqual(fixture.persistenceState.releaseCalls, ['session-fail']);
    assert.equal(fixture.persistenceState.reservations.size, 0);
    assert.equal(await fs.readFile(keep.logPath, 'utf8'), 'fake log for session-keep');
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-fail');
    assert.equal(await fs.readFile(tail.logPath, 'utf8'), 'fake log for session-tail');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('delete rolls workspace membership back and never deletes storage when the registry write fails', async () => {
  const fixture = makeFixture({ archived: ['session-fail'], failState: true });
  try {
    const target = await seedSession(fixture, 'session-fail');
    const service = createRecycleBinService(fixture.ctx);
    await assert.rejects(service.remove('session-fail'), error => (
      error instanceof RecycleBinError && error.code === 'delete-failed' && error.details.rolledBack === true
    ));
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-fail');
    assert.equal((await fs.stat(target.sessionDir)).isDirectory(), true);
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-fail']);
    assert.deepEqual(fixture.registry.state.archivedSessionIds, ['session-fail']);
    assert.deepEqual(fixture.workspace.sessionIds, ['session-fail'], 'workspace membership is restored');
    assert.deepEqual(fixture.persistenceState.reserveCalls, ['session-fail']);
    assert.deepEqual(fixture.persistenceState.deleteCalls, []);
    assert.deepEqual(fixture.persistenceState.releaseCalls, ['session-fail']);
    assert.equal(fixture.persistenceState.reservations.size, 0);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('RPC handler returns stable envelopes for unknown endpoints and invalid requests', async () => {
  const fixture = makeFixture({ archived: [] });
  try {
    const handler = createRpcHandler(fixture.ctx);
    const unknown = await handler('explode', {}, undefined);
    assert.equal(unknown.ok, false);
    assert.equal(unknown.error.code, 'invalid-request');
    assert.deepEqual(unknown.error.details, {});
    const invalid = await handler('delete', { sessionId: 42 }, undefined);
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error.code, 'invalid-request');
    const listed = await handler('list', {}, undefined);
    assert.equal(listed.ok, true);
    assert.deepEqual(listed.value.items, []);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('RPC handler maps cancellation and unsupported storage safely', async () => {
  const fixture = makeFixture({ archived: ['session-other'] });
  try {
    const target = await seedSession(fixture, 'session-other');
    fixture.persistenceState.deleteSupported = false;
    const handler = createRpcHandler(fixture.ctx);
    const listed = await handler('list', {}, undefined);
    assert.equal(listed.ok, true);
    assert.equal(listed.value.items[0].blockReason, 'unsupported');
    assert.equal(listed.value.items[0].canDelete, false);
    const deleted = await handler('delete', { sessionId: 'session-other' }, undefined);
    assert.equal(deleted.ok, false);
    assert.equal(deleted.error.code, 'unsupported-storage');
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-other');
    assert.deepEqual(fixture.persistenceState.reserveCalls, []);

    const aborted = new AbortController();
    aborted.abort();
    const cancelled = await handler('list', {}, aborted.signal);
    assert.equal(cancelled.ok, false);
    assert.equal(cancelled.error.code, 'cancelled');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('DSH 0.3 fallback reads Workspace.path and deletes only the verified JSONL session through guarded staging', async () => {
  const fixture = makeFixture({ archived: ['session-keep', 'session-delete'], legacy: true });
  try {
    fixture.workspace.record.sessionIds = ['session-keep', 'session-delete'];
    const keep = await seedSession(fixture, 'session-keep');
    const target = await seedSession(fixture, 'session-delete');
    await fs.mkdir(path.join(target.sessionDir, 'nested'), { recursive: true });
    await fs.writeFile(path.join(target.sessionDir, 'nested', 'checkpoint.bin'), Buffer.from([0, 1, 2, 255]));
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    const source = path.join(fixture.workspaceRoot, 'source.txt');
    await fs.writeFile(source, 'original workspace file');
    const stagingRoot = stagingRootFor(fixture.sessions);
    const before = await snapshotTree(fixture.root);
    const service = createRecycleBinService(fixture.ctx);

    const listed = await service.listArchived();
    assert.equal(listed.items.find(item => item.id === 'session-delete').workspacePath, fixture.workspaceRoot);
    assert.equal(listed.items.find(item => item.id === 'session-delete').canDelete, true);
    assert.equal(listed.items.find(item => item.id === 'session-delete').blockReason, null);

    const result = await service.remove('session-delete');
    assert.deepEqual(result, { deleted: true, sessionId: 'session-delete', cleanupPending: false });
    assert.deepEqual(fixture.persistenceState.openCalls, [{ id: 'session-delete', access: 'write' }]);
    assert.deepEqual(fixture.persistenceState.closeCalls, ['session-delete']);
    assert.equal(fixture.persistenceState.activeWriters.size, 0);
    await assert.rejects(fs.stat(target.sessionDir), error => error.code === 'ENOENT');
    assert.equal(await fs.readFile(keep.logPath, 'utf8'), 'fake log for session-keep');
    assert.equal(await fs.readFile(source, 'utf8'), 'original workspace file');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-keep']);
    assert.deepEqual(fixture.workspace.sessionIds, ['session-keep']);
    assert.deepEqual(fixture.secondWorkspace.sessionIds, ['keep-me']);
    await assert.rejects(fs.stat(stagingRoot), error => error.code === 'ENOENT');
    assert.equal((await fs.stat(target.projectDir)).isDirectory(), true, 'the shared project log folder remains');

    // Only the chosen session's own subtree disappears; all other bytes remain.
    const after = await snapshotTree(fixture.root);
    const expected = {};
    const targetPrefix = path.relative(fixture.root, target.sessionDir) + path.sep;
    for (const [relative, value] of Object.entries(before)) {
      if (relative === path.relative(fixture.root, target.sessionDir) || relative.startsWith(targetPrefix)) continue;
      expected[relative] = value;
    }
    assert.deepEqual(after, expected);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('DSH 0.3 fallback requires the artifact preview token and cleans new files only after session deletion', async () => {
  const fixture = makeFixture({ archived: ['session-legacy-clean'], legacy: true });
  try {
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    const existing = path.join(fixture.workspaceRoot, 'index.html');
    await fs.writeFile(existing, 'pre-existing page — must survive');
    const target = await seedSession(fixture, 'session-legacy-clean');
    const tracker = new GeneratedArtifactTracker({ stateDir: path.join(fixture.root, 'state') });
    await tracker.observeBeforeTool({ agentId: 'session-legacy-clean', ownerId: 'session-legacy-clean', cwd: fixture.workspaceRoot });
    const page = path.join(fixture.workspaceRoot, 'generated.html');
    const assets = path.join(fixture.workspaceRoot, 'generated-assets');
    const css = path.join(assets, 'page.css');
    await fs.writeFile(page, '<h1>generated on the 0.3 fallback path</h1>');
    await fs.mkdir(assets);
    await fs.writeFile(css, 'body { color: #123; }');
    await tracker.finishTurn({ agentId: 'session-legacy-clean', turn: 1 });
    const service = createRecycleBinService(fixture.ctx, { tracker });
    const preview = await service.inspect('session-legacy-clean');
    assert.equal(preview.tracked, true);
    assert.deepEqual(preview.files.map(file => file.path).sort(), [page, css].sort());
    assert.deepEqual(preview.directories, [assets]);
    const stagingRoot = stagingRootFor(fixture.sessions);

    await assert.rejects(
      service.remove('session-legacy-clean'),
      error => error instanceof RecycleBinError
        && error.code === 'confirmation-required'
        && error.details.artifacts.token === preview.token,
    );
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-legacy-clean');
    assert.equal(await fs.readFile(page, 'utf8'), '<h1>generated on the 0.3 fallback path</h1>');
    await assert.rejects(fs.stat(stagingRoot), error => error.code === 'ENOENT');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-legacy-clean']);

    const result = await service.remove('session-legacy-clean', { confirmationToken: preview.token });
    assert.equal(result.deleted, true);
    assert.equal(result.cleanupPending, false);
    assert.equal(result.storageCleanupPending, undefined);
    assert.deepEqual(fixture.persistenceState.openCalls, [{ id: 'session-legacy-clean', access: 'write' }]);
    assert.deepEqual(fixture.persistenceState.closeCalls, ['session-legacy-clean']);
    assert.equal(fixture.persistenceState.activeWriters.size, 0);
    assert.equal(result.cleanup.tracked, true);
    assert.deepEqual(result.cleanup.deletedFiles.sort(), [page, css].sort());
    assert.deepEqual(result.cleanup.deletedDirectories, [assets]);
    assert.equal(await fs.readFile(existing, 'utf8'), 'pre-existing page — must survive');
    await assert.rejects(fs.stat(page), error => error.code === 'ENOENT');
    await assert.rejects(fs.stat(assets), error => error.code === 'ENOENT');
    await assert.rejects(fs.stat(target.sessionDir), error => error.code === 'ENOENT');
    assert.deepEqual(fixture.registry.archivedSessionIds, []);
    assert.deepEqual(fixture.workspace.sessionIds, []);
    assert.equal((await tracker.summary('session-legacy-clean')).tracked, false);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('DSH 0.3 fallback restores the staged session and keeps generated files when the registry update fails', async () => {
  const fixture = makeFixture({ archived: ['session-legacy-fail'], legacy: true, failState: true });
  try {
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    const target = await seedSession(fixture, 'session-legacy-fail');
    const tracker = new GeneratedArtifactTracker({ stateDir: path.join(fixture.root, 'state') });
    await tracker.observeBeforeTool({ agentId: 'session-legacy-fail', ownerId: 'session-legacy-fail', cwd: fixture.workspaceRoot });
    const page = path.join(fixture.workspaceRoot, 'must-stay.html');
    await fs.writeFile(page, 'agent output survives failed session deletion');
    await tracker.finishTurn({ agentId: 'session-legacy-fail', turn: 1 });
    const service = createRecycleBinService(fixture.ctx, { tracker });
    const preview = await service.inspect('session-legacy-fail');
    await assert.rejects(
      service.remove('session-legacy-fail', { confirmationToken: preview.token }),
      error => error instanceof RecycleBinError
        && error.code === 'delete-failed'
        && error.details.rolledBack === true,
    );
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-legacy-fail');
    assert.equal((await fs.stat(target.sessionDir)).isDirectory(), true);
    assert.equal(await fs.readFile(page, 'utf8'), 'agent output survives failed session deletion');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-legacy-fail']);
    assert.deepEqual(fixture.registry.state.archivedSessionIds, ['session-legacy-fail']);
    assert.deepEqual(fixture.workspace.sessionIds, ['session-legacy-fail']);
    assert.equal((await tracker.summary('session-legacy-fail')).recordedFiles, 1);
    assert.equal((await service.inspect('session-legacy-fail')).token, preview.token);
    assert.deepEqual(fixture.persistenceState.closeCalls, ['session-legacy-fail']);
    assert.equal(fixture.persistenceState.activeWriters.size, 0);
    await assert.rejects(fs.stat(stagingRootFor(fixture.sessions)), error => error.code === 'ENOENT');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('DSH 0.3 fallback refuses unsupported or mislocated snapshots without moving or deleting storage', async () => {
  const fixture = makeFixture({ archived: ['session-legacy-other'], legacy: true });
  try {
    const target = await seedSession(fixture, 'session-legacy-other');
    const originalLocation = { ...target.snapshot.location };
    target.snapshot.location = { kind: 'sqlite' };
    const service = createRecycleBinService(fixture.ctx);
    const listed = await service.listArchived();
    assert.equal(listed.items[0].canDelete, false);
    assert.equal(listed.items[0].blockReason, 'unsupported');
    await assert.rejects(
      service.remove('session-legacy-other'),
      error => error instanceof RecycleBinError && error.code === 'unsupported-storage',
    );
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-legacy-other');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-legacy-other']);
    await assert.rejects(fs.stat(stagingRootFor(fixture.sessions)), error => error.code === 'ENOENT');

    target.snapshot.location = { kind: 'jsonl', path: path.join(fixture.root, 'outside', 'not-the-session-id', 'fake.log') };
    await fs.mkdir(path.dirname(target.snapshot.location.path), { recursive: true });
    await fs.writeFile(target.snapshot.location.path, 'unrelated data');
    await assert.rejects(
      service.remove('session-legacy-other'),
      error => error instanceof RecycleBinError && error.code === 'unsafe-storage',
    );
    assert.equal(await fs.readFile(target.snapshot.location.path, 'utf8'), 'unrelated data');
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-legacy-other');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-legacy-other']);
    await assert.rejects(fs.stat(stagingRootFor(fixture.sessions)), error => error.code === 'ENOENT');
    target.snapshot.location = originalLocation;
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('DSH 0.3 fallback refuses a session already owned by another writer without moving or deleting anything', async () => {
  const fixture = makeFixture({ archived: ['session-legacy-owned'], legacy: true });
  try {
    const target = await seedSession(fixture, 'session-legacy-owned');
    fixture.persistenceState.activeWriters.add('session-legacy-owned');
    const service = createRecycleBinService(fixture.ctx);
    await assert.rejects(
      service.remove('session-legacy-owned'),
      error => error instanceof RecycleBinError && error.code === 'session-live',
    );
    assert.deepEqual(fixture.persistenceState.openCalls, [{ id: 'session-legacy-owned', access: 'write' }]);
    assert.deepEqual(fixture.persistenceState.closeCalls, [], 'the plugin must not release another writer’s ownership');
    assert.equal(fixture.persistenceState.activeWriters.has('session-legacy-owned'), true);
    assert.equal(await fs.readFile(target.logPath, 'utf8'), 'fake log for session-legacy-owned');
    assert.deepEqual(fixture.registry.archivedSessionIds, ['session-legacy-owned']);
    assert.deepEqual(fixture.workspace.sessionIds, ['session-legacy-owned']);
    await assert.rejects(fs.stat(stagingRootFor(fixture.sessions)), error => error.code === 'ENOENT');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('sweepStaging removes only leftovers in the plugin staging folder', async () => {
  const fixture = makeFixture({ archived: ['session-keep'] });
  try {
    const keep = await seedSession(fixture, 'session-keep');
    const stagingRoot = stagingRootFor(fixture.sessions);
    const leftover = path.join(stagingRoot, 'session-old-deadbeef');
    await fs.mkdir(leftover, { recursive: true });
    await fs.writeFile(path.join(leftover, 'session.v4.jsonl.zstd'), 'orphan');
    const siblingStagingLookalike = path.join(fixture.root, 'not-plugin-staging');
    const workspaceFile = path.join(fixture.workspaceRoot, 'project-keep.txt');
    await fs.mkdir(siblingStagingLookalike, { recursive: true });
    await fs.writeFile(path.join(siblingStagingLookalike, 'precious.txt'), 'keep');
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    await fs.writeFile(workspaceFile, 'workspace content');
    await sweepStaging(fixture.ctx);
    await assert.rejects(fs.stat(leftover), error => error.code === 'ENOENT');
    assert.equal(await fs.readFile(keep.logPath, 'utf8'), 'fake log for session-keep');
    assert.equal(await fs.readFile(path.join(siblingStagingLookalike, 'precious.txt'), 'utf8'), 'keep');
    assert.equal(await fs.readFile(workspaceFile, 'utf8'), 'workspace content');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('sweepStaging finds DSH 0.3 leftovers under DSH_HOME even after the last session is gone', async () => {
  const fixture = makeFixture({ archived: [], legacy: true });
  try {
    const stagingRoot = stagingRootFor(fixture.sessions);
    const leftover = path.join(stagingRoot, 'session-last-00000000-0000-4000-8000-000000000000');
    await fs.mkdir(leftover, { recursive: true });
    await fs.writeFile(path.join(leftover, 'session.v4.jsonl.zstd'), 'orphaned session data');
    const unrelated = path.join(fixture.root, '.keep-other-data');
    await fs.mkdir(unrelated, { recursive: true });
    await fs.writeFile(path.join(unrelated, 'important.txt'), 'must not be touched');

    await sweepStaging(fixture.ctx, fixture.logger, { dshHome: fixture.root });
    await assert.rejects(fs.stat(leftover), error => error.code === 'ENOENT');
    await assert.rejects(fs.stat(stagingRoot), error => error.code === 'ENOENT');
    assert.equal(await fs.readFile(path.join(unrelated, 'important.txt'), 'utf8'), 'must not be touched');
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('DSH 0.4.0-rc.1+ public workspaceRegistry.deleteSession succeeds without private registry internals, cascades child sessions, and protects in-flight tracker cleanup', async () => {
  const fixture = makeFixture({ archived: ['session-root'] });
  try {
    await fs.mkdir(fixture.workspaceRoot, { recursive: true });
    const rootSession = await seedSession(fixture, 'session-root');
    const childSession = await seedSession(fixture, 'session-child');
    const deleteCalls = [];
    let emittedDeleted = null;
    const tracker = new GeneratedArtifactTracker({ stateDir: path.join(fixture.root, 'state') });
    await tracker.observeBeforeTool({ agentId: 'session-root', ownerId: 'session-root', cwd: fixture.workspaceRoot });
    const generated = path.join(fixture.workspaceRoot, 'cascade-report.html');
    await fs.writeFile(generated, '<h1>generated before cascade delete</h1>');
    await tracker.finishTurn({ agentId: 'session-root', turn: 1 });
    // Seed a stale orphan manifest for the child session to ensure cascade cleanup drops it too.
    await tracker.observeBeforeTool({ agentId: 'session-child', ownerId: 'session-child', cwd: fixture.workspaceRoot });
    await tracker.finishTurn({ agentId: 'session-child', turn: 1 });

    // Remove private internals completely to prove public deleteSession needs none of them.
    delete fixture.registry.enqueueOperation;
    delete fixture.registry.setState;
    delete fixture.registry.requireState;
    fixture.registry.deleteSession = async (id) => {
      deleteCalls.push(id);
      await fs.rm(childSession.sessionDir, { recursive: true, force: true });
      await fs.rm(rootSession.sessionDir, { recursive: true, force: true });
      fixture.snapshots.splice(0, fixture.snapshots.length);
      fixture.workspace.record.sessionIds = [];
      fixture.registry.state.archivedSessionIds = [];
      emittedDeleted = ['session-root', 'session-child'];
      // Simulate DSH broadcasting workspace/session-deleted while remove() is still mid-flight!
      await tracker.forgetExternalDeletions(emittedDeleted);
      return emittedDeleted;
    };

    const service = createRecycleBinService(fixture.ctx, { tracker });
    const listed = await service.listArchived();
    assert.equal(listed.items[0].canDelete, true, 'public deleteSession makes deletion supported without private internals');
    const preview = await service.inspect('session-root');
    await assert.rejects(
      service.remove('session-root'),
      error => error instanceof RecycleBinError && error.code === 'confirmation-required',
    );
    assert.deepEqual(deleteCalls, [], 'unconfirmed deletion never calls workspaceRegistry.deleteSession');

    const removed = await service.remove('session-root', { confirmationToken: preview.token });
    assert.equal(removed.deleted, true);
    assert.equal(removed.cleanupPending, false);
    assert.deepEqual(deleteCalls, ['session-root']);
    assert.deepEqual(emittedDeleted, ['session-root', 'session-child']);
    assert.deepEqual(removed.cleanup.deletedFiles, [generated], 'in-flight cleaning mark preserved manifest until artifact unlink completed');
    await assert.rejects(fs.stat(generated), { code: 'ENOENT' });
    await assert.rejects(fs.stat(rootSession.sessionDir), { code: 'ENOENT' });
    await assert.rejects(fs.stat(childSession.sessionDir), { code: 'ENOENT' });
    assert.equal((await tracker.summary('session-root')).tracked, false);
    assert.equal((await tracker.summary('session-child')).tracked, false);
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});

test('DSH 0.4.0-rc.1+ public workspaceRegistry.deleteSession errors map to stable RecycleBinError codes and bound listArchived concurrency', async () => {
  const ids = Array.from({ length: 7 }, (_, index) => `session-${index}`);
  const fixture = makeFixture({ archived: ids });
  try {
    for (const id of ids) await seedSession(fixture, id);
    delete fixture.registry.enqueueOperation;
    delete fixture.registry.setState;
    delete fixture.registry.requireState;

    let activeWaterfall = 0;
    let peakWaterfall = 0;
    fixture.ctx.waterfall = async () => {
      activeWaterfall += 1;
      peakWaterfall = Math.max(peakWaterfall, activeWaterfall);
      await new Promise(resolve => setTimeout(resolve, 5));
      activeWaterfall -= 1;
      return [];
    };

    const cases = [
      ['WorkspaceUnknownSessionError', 'not-found'],
      ['WorkspaceSessionDeleteUnsupportedError', 'unsupported-storage'],
      ['WorkspaceSessionReleaseTimeoutError', 'session-live'],
      ['SessionAlreadyOwnedError', 'session-live'],
      ['WorkspaceSessionDeleteFailedError', 'delete-failed'],
    ];
    for (const [errorName, expectedCode] of cases) {
      fixture.registry.deleteSession = async () => {
        const err = new Error(`simulated ${errorName}`);
        err.name = errorName;
        if (errorName === 'WorkspaceSessionDeleteFailedError') err.remainingSessionIds = ['session-0'];
        throw err;
      };
      const service = createRecycleBinService(fixture.ctx, { listConcurrency: 2 });
      const listed = await service.listArchived();
      assert.equal(listed.total, ids.length);
      assert.ok(peakWaterfall <= 2, `listConcurrency=2 must bound concurrent activity checks (saw ${peakWaterfall})`);
      await assert.rejects(
        service.remove('session-0'),
        error => error instanceof RecycleBinError && error.code === expectedCode,
      );
    }
  } finally {
    await fs.rm(fixture.root, { recursive: true, force: true });
  }
});
