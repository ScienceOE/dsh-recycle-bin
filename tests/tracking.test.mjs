import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GeneratedArtifactTracker, hashFile, installArtifactTracking } from '../tracking.js';

async function fixture(t, options = {}) {
  // GitHub's Windows runner hands Node an 8.3 temp alias (RUNNER~1); the
  // tracker records canonical real paths, so expectations use that same form.
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-rb-tracking-')));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const workspace = path.join(root, 'workspace');
  const stateDir = path.join(root, 'state');
  await fs.mkdir(workspace, { recursive: true });
  const tracker = new GeneratedArtifactTracker({ stateDir, ...options });
  return { root, workspace, stateDir, tracker };
}

function begin(tracker, workspace, agentId = 'agent-a', ownerId = 'session-a') {
  return tracker.observeBeforeTool({ agentId, ownerId, cwd: workspace });
}

test('tracks newly created files and directories, never the pre-existing baseline', async (t) => {
  const { workspace, tracker } = await fixture(t);
  await fs.writeFile(path.join(workspace, 'index.html'), 'existing page');
  await begin(tracker, workspace);
  await fs.writeFile(path.join(workspace, 'report.html'), '<h1>new report</h1>');
  await fs.mkdir(path.join(workspace, 'assets'));
  await fs.writeFile(path.join(workspace, 'assets', 'app.js'), 'console.log("new")');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 1 });

  const plan = await tracker.plan('session-a');
  assert.equal(plan.tracked, true);
  assert.deepEqual(plan.files.map(file => path.relative(workspace, file.path)).sort(), [path.join('assets', 'app.js'), 'report.html'].sort());
  assert.deepEqual(plan.directories.map(directory => path.relative(workspace, directory)), ['assets']);
  assert.deepEqual(plan.kept, []);
  assert.ok(plan.token);
  assert.deepEqual(await tracker.summary('session-a'), {
    tracked: true, recordedFiles: 2, recordedDirectories: 1, completedTurns: 1, hasGaps: false,
  });

  const report = await tracker.cleanup('session-a', plan);
  assert.equal(report.cleanupPending, false);
  assert.equal(report.deletedFiles.length, 2);
  assert.deepEqual(report.deletedDirectories, [path.join(workspace, 'assets')]);
  assert.equal(await fs.readFile(path.join(workspace, 'index.html'), 'utf8'), 'existing page');
  await assert.rejects(fs.stat(path.join(workspace, 'report.html')), { code: 'ENOENT' });
  await assert.rejects(fs.stat(path.join(workspace, 'assets')), { code: 'ENOENT' });
  assert.equal((await tracker.plan('session-a')).tracked, false);
});

test('refreshes the hash when the same Agent edits its generated file in a later turn', async (t) => {
  const { workspace, tracker } = await fixture(t);
  const page = path.join(workspace, 'report.html');
  await begin(tracker, workspace);
  await fs.writeFile(page, 'version one');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 1 });
  const first = await tracker.plan('session-a');

  await begin(tracker, workspace);
  await fs.writeFile(page, 'version two from the agent');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 2 });
  const second = await tracker.plan('session-a');
  assert.notEqual(second.token, first.token);
  assert.deepEqual(second.files.map(file => file.path), [page]);
  assert.equal(second.files[0].hash, await hashFile(page));

  // Even a stale preview can only remove exactly the bytes it recorded.
  const stale = await tracker.cleanup('session-a', first);
  assert.deepEqual(stale.deletedFiles, []);
  assert.deepEqual(stale.keptFiles, [{ path: page, reason: 'modified' }]);
  assert.equal(await fs.readFile(page, 'utf8'), 'version two from the agent');
});

test('keeps a generated file after an edit outside Agent turns and keeps unrelated files in a generated directory', async (t) => {
  const { workspace, tracker } = await fixture(t);
  const page = path.join(workspace, 'report.html');
  const agentFile = path.join(workspace, 'notes.txt');
  await begin(tracker, workspace);
  await fs.writeFile(page, 'agent draft');
  await fs.mkdir(path.join(workspace, 'build'));
  await fs.writeFile(path.join(workspace, 'build', 'result.txt'), 'agent output');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 1 });

  await fs.writeFile(page, 'edited by the user');
  await fs.writeFile(path.join(workspace, 'build', 'keep.txt'), 'user file in the new directory');
  await begin(tracker, workspace);
  await fs.writeFile(agentFile, 'another agent output');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 2 });
  const plan = await tracker.plan('session-a');
  assert.deepEqual(plan.files.map(file => path.basename(file.path)).sort(), ['notes.txt', 'result.txt']);
  assert.deepEqual(plan.kept, [{ path: page, reason: 'modified-outside-turn' }]);

  const report = await tracker.cleanup('session-a', plan);
  assert.deepEqual(report.keptFiles, []);
  assert.equal(report.cleanupPending, false);
  assert.equal(await fs.readFile(page, 'utf8'), 'edited by the user');
  assert.equal(await fs.readFile(path.join(workspace, 'build', 'keep.txt'), 'utf8'), 'user file in the new directory');
  await assert.rejects(fs.stat(path.join(workspace, 'build', 'result.txt')), { code: 'ENOENT' });
  await assert.rejects(fs.stat(agentFile), { code: 'ENOENT' });
  assert.equal((await tracker.plan('session-a')).tracked, false);
});

test('persists the manifest across tracker instances and detects changes made after archiving', async (t) => {
  const { workspace, stateDir, tracker } = await fixture(t);
  const page = path.join(workspace, 'page.html');
  await begin(tracker, workspace);
  await fs.writeFile(page, '<p>first</p>');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 1 });
  const beforeRestart = await tracker.plan('session-a');

  const restarted = new GeneratedArtifactTracker({ stateDir });
  const afterRestart = await restarted.plan('session-a');
  assert.equal(afterRestart.token, beforeRestart.token);
  await fs.writeFile(page, '<p>changed while archived</p>');
  const changed = await restarted.plan('session-a');
  assert.notEqual(changed.token, beforeRestart.token);
  assert.deepEqual(changed.files, []);
  assert.deepEqual(changed.kept, [{ path: page, reason: 'modified' }]);

  const stale = await restarted.cleanup('session-a', afterRestart);
  assert.deepEqual(stale.deletedFiles, []);
  assert.deepEqual(stale.keptFiles, [{ path: page, reason: 'modified' }]);
  assert.equal(await fs.readFile(page, 'utf8'), '<p>changed while archived</p>');
  assert.equal((await restarted.plan('session-a')).tracked, false);
});

test('attributes files from subagents to the root owner but keeps independent agents separate', async (t) => {
  const { workspace, tracker } = await fixture(t);
  await tracker.observeBeforeTool({ agentId: 'lead', ownerId: 'root', cwd: workspace });
  await fs.writeFile(path.join(workspace, 'root.txt'), 'lead');
  await tracker.observeBeforeTool({ agentId: 'child', ownerId: 'root', cwd: workspace });
  await fs.mkdir(path.join(workspace, 'child-dir'));
  await fs.writeFile(path.join(workspace, 'child-dir', 'child.txt'), 'subagent');
  await tracker.finishTurn({ agentId: 'child', turn: 1 });
  await tracker.finishTurn({ agentId: 'lead', turn: 1 });

  const rootPlan = await tracker.plan('root');
  assert.deepEqual(rootPlan.files.map(file => path.basename(file.path)).sort(), ['child.txt', 'root.txt']);
  assert.equal((await tracker.plan('another-root')).tracked, false);
  const report = await tracker.cleanup('root', rootPlan);
  assert.equal(report.cleanupPending, false);
  await assert.rejects(fs.stat(path.join(workspace, 'root.txt')), { code: 'ENOENT' });
  await assert.rejects(fs.stat(path.join(workspace, 'child-dir')), { code: 'ENOENT' });
});

test('VCS metadata is never tracked, working-directory scope excludes siblings, and oversized scans fail closed with a gap', async (t) => {
  const { root, workspace, tracker } = await fixture(t, { maxScanEntries: 4 });
  await begin(tracker, workspace);
  await fs.mkdir(path.join(workspace, '.git', 'objects'), { recursive: true });
  await fs.writeFile(path.join(workspace, '.git', 'objects', 'blob'), 'repository internals');
  await fs.writeFile(path.join(workspace, 'inside.txt'), 'inside');
  await fs.writeFile(path.join(root, 'outside.html'), 'outside the workspace scope');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 1 });
  let plan = await tracker.plan('session-a');
  assert.deepEqual(plan.files.map(file => path.basename(file.path)), ['inside.txt']);
  assert.equal(await fs.readFile(path.join(root, 'outside.html'), 'utf8'), 'outside the workspace scope');
  assert.equal((await tracker.cleanup('session-a', plan)).cleanupPending, false);
  assert.equal((await fs.stat(path.join(workspace, '.git', 'objects', 'blob'))).isFile(), true);

  const crowded = await fixture(t, { maxScanEntries: 2 });
  await fs.writeFile(path.join(crowded.workspace, 'existing.txt'), 'baseline');
  await begin(crowded.tracker, crowded.workspace);
  await fs.writeFile(path.join(crowded.workspace, 'one.txt'), 'one');
  await fs.writeFile(path.join(crowded.workspace, 'two.txt'), 'two');
  await crowded.tracker.finishTurn({ agentId: 'agent-a', turn: 1 });
  plan = await crowded.tracker.plan('session-a');
  assert.deepEqual(plan.files, []);
  assert.ok(plan.gaps.some(gap => gap.reason === 'scan-limit'));
  assert.equal((await crowded.tracker.summary('session-a')).hasGaps, true);
  assert.equal(await fs.readFile(path.join(crowded.workspace, 'one.txt'), 'utf8'), 'one');
});

test('a failed generated-file removal is reported as pending and retried by a later tracker instance', async (t) => {
  const { workspace, stateDir, tracker } = await fixture(t, {
    unlinkImpl: async () => {
      const error = new Error('simulated sharing violation');
      error.code = 'EBUSY';
      throw error;
    },
  });
  const page = path.join(workspace, 'locked.html');
  await begin(tracker, workspace);
  await fs.writeFile(page, 'agent generated while writable');
  await tracker.finishTurn({ agentId: 'agent-a', turn: 1 });
  const plan = await tracker.plan('session-a');
  const first = await tracker.cleanup('session-a', plan);
  assert.equal(first.cleanupPending, true);
  assert.equal(first.failedFiles.length, 1);
  assert.equal(first.deletedFiles.length, 0);
  assert.equal((await tracker.summary('session-a')).tracked, true, 'the incomplete manifest stays for retry');
  assert.equal(await fs.readFile(page, 'utf8'), 'agent generated while writable');

  const restarted = new GeneratedArtifactTracker({ stateDir });
  const swept = await restarted.sweepPending();
  assert.deepEqual(swept, { retried: 1, remaining: 0 });
  await assert.rejects(fs.stat(page), { code: 'ENOENT' });
  assert.equal((await restarted.summary('session-a')).tracked, false);
});

test('Host listeners capture a subagent baseline before its tool and attribute the new file to the root conversation', async (t) => {
  const { workspace, stateDir } = await fixture(t);
  await fs.writeFile(path.join(workspace, 'existing.html'), 'pre-existing');
  const handlers = new Map();
  let disposeTracker;
  const rootAgent = { id: 'root-session' };
  const childAgent = { id: 'child-agent', session: { id: 'child-session' }, status: 'running' };
  const ctx = {
    logger: { warn() {} },
    on(event, handler) {
      handlers.set(event, handler);
      return () => {};
    },
    effect(factory) {
      disposeTracker = factory();
      return () => {};
    },
    get(name) {
      if (name === 'workingDirectory') return { get: session => session === childAgent.session ? workspace : undefined };
      if (name === 'subagents') return { rootOf: agent => agent === childAgent ? rootAgent : agent };
      return undefined;
    },
  };
  const tracker = installArtifactTracking(ctx, { stateDir });
  t.after(() => disposeTracker?.());
  assert.deepEqual(
    [...handlers.keys()].sort(),
    ['agent/disposed', 'agent/turn-stopping', 'tools/pre-execute', 'workspace/session-deleted'],
  );

  let nextCalled = false;
  const decision = await handlers.get('tools/pre-execute')({ agent: childAgent, host: undefined }, async () => {
    nextCalled = true;
    return { kind: 'allow' };
  });
  assert.equal(nextCalled, true);
  assert.deepEqual(decision, { kind: 'allow' });
  const generated = path.join(workspace, 'report.html');
  await fs.writeFile(generated, 'created by the child agent during the observed turn');
  await handlers.get('agent/turn-stopping')({ agent: childAgent, turn: 1 });

  const plan = await tracker.plan('root-session');
  assert.equal(plan.tracked, true);
  assert.deepEqual(plan.files.map(file => file.path), [generated]);
  assert.equal((await tracker.plan('child-session')).tracked, false, 'child output is not a separate root manifest');
  assert.equal((await tracker.summary('root-session')).recordedFiles, 1);

  // External permanent deletion removes orphaned manifest metadata without touching workspace files,
  // while an active recycle-bin cleanup mark or pending retry manifest is protected.
  const releaseMark = tracker.markCleaning('root-session');
  await handlers.get('workspace/session-deleted')({ sessionIds: ['root-session'] });
  await tracker.settle();
  assert.equal((await tracker.summary('root-session')).tracked, true, 'in-flight recycle-bin cleanup keeps its manifest');
  releaseMark();

  await handlers.get('workspace/session-deleted')({ sessionIds: ['root-session'] });
  await tracker.settle();
  assert.equal((await tracker.summary('root-session')).tracked, false, 'external deletion prunes orphan manifest');
  assert.equal(await fs.readFile(generated, 'utf8'), 'created by the child agent during the observed turn');
});
