/**
 * Isolated, visual filesystem demonstration for the recycle-bin plugin.
 *
 * It never reads or writes the real DSH home. All data lives under the sibling
 * `demo/` directory. The `delete` phase calls the plugin's real Host service
 * (createRecycleBinService().remove) with in-memory adapters shaped like DSH
 * 0.4: workspace directories come from environments, and the persistence
 * adapter exposes the capability-gated deletion reservation that owns the
 * synthetic session files.
 *
 * Usage:
 *   node isolation-demo.mjs setup   # create the before-state fixture
 *   node isolation-demo.mjs delete  # actually delete through the plugin routine
 *   node isolation-demo.mjs run     # setup + delete without screenshots in between
 */
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRecycleBinService, encodeSegment, stagingRootFor } from '../index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const demoRoot = path.join(here, 'demo');
const sessionsRoot = path.join(demoRoot, 'dsh-home', 'sessions');
const alphaWorkspace = path.join(demoRoot, 'project-files', 'Project-Alpha');
const betaWorkspace = path.join(demoRoot, 'project-files', 'Project-Beta');
const targetId = 'session-demo-target';
const siblingId = 'session-demo-sibling';
const otherId = 'session-demo-other';
const targetDir = path.join(sessionsRoot, '--Project-Alpha--', encodeSegment(targetId));
const siblingDir = path.join(sessionsRoot, '--Project-Alpha--', encodeSegment(siblingId));
const otherDir = path.join(sessionsRoot, '--Project-Beta--', encodeSegment(otherId));

class DemoWorkspace {
  constructor({ id, title, directory, sessionIds }) {
    this.id = id;
    this.title = title;
    this.defaultEnvironmentId = `env-${id}`;
    this.directory = directory;
    this.record = { sessionIds: [...sessionIds] };
  }
  get sessionIds() { return [...this.record.sessionIds]; }
  async detachSession(sessionId) {
    this.record.sessionIds = this.record.sessionIds.filter(id => id !== sessionId);
  }
  async attachSession(sessionId) {
    if (!this.record.sessionIds.includes(sessionId)) this.record.sessionIds.unshift(sessionId);
  }
  async insertSessionBefore(sessionId, beforeSessionId) {
    const current = [...this.record.sessionIds];
    if (!current.includes(sessionId)) throw new Error(`session '${sessionId}' is not in workspace '${this.id}'`);
    if (beforeSessionId !== undefined && !current.includes(beforeSessionId)) throw new Error(`anchor '${beforeSessionId}' is missing`);
    const without = current.filter(id => id !== sessionId);
    const at = beforeSessionId === undefined ? without.length : without.indexOf(beforeSessionId);
    without.splice(at, 0, sessionId);
    this.record.sessionIds = without;
  }
}

function makeAdapters() {
  const workspaces = [
    new DemoWorkspace({ id: 'ws-alpha', title: 'Project Alpha', directory: alphaWorkspace, sessionIds: [targetId, siblingId] }),
    new DemoWorkspace({ id: 'ws-beta', title: 'Project Beta', directory: betaWorkspace, sessionIds: [otherId] }),
  ];
  const state = {
    initialized: true,
    workspaceIds: workspaces.map(workspace => workspace.id),
    archivedSessionIds: [targetId, siblingId, otherId],
    pinnedSessionIds: [],
  };
  const registry = {
    environments: {
      mainDirectory(id) {
        const workspace = workspaces.find(candidate => candidate.defaultEnvironmentId === id);
        if (!workspace) throw new Error(`unknown environment '${id}'`);
        return workspace.directory;
      },
    },
    list: () => workspaces,
    get archivedSessionIds() { return state.archivedSessionIds; },
    requireState: () => state,
    async setState(next) { Object.assign(state, next); },
    async enqueueOperation(operation) { return operation(); },
  };
  const snapshots = [
    {
      header: { id: targetId, version: 4, createdAt: 1798000000000, cwd: alphaWorkspace, isSeeded: false },
      location: { kind: 'jsonl', path: path.join(targetDir, 'session.v4.jsonl.zstd') },
      sizeBytes: 27,
    },
    {
      header: { id: siblingId, version: 4, createdAt: 1798000001000, cwd: alphaWorkspace, isSeeded: false },
      location: { kind: 'jsonl', path: path.join(siblingDir, 'session.v4.jsonl.zstd') },
      sizeBytes: 28,
    },
    {
      header: { id: otherId, version: 4, createdAt: 1798000002000, cwd: betaWorkspace, isSeeded: false },
      location: { kind: 'jsonl', path: path.join(otherDir, 'session.v4.jsonl.zstd') },
      sizeBytes: 26,
    },
  ];
  const ctx = {
    workspaceRegistry: registry,
    sessionPersistence: {
      async list() { return snapshots; },
      capabilities() { return { delete: true }; },
      async reserveDeletion(id) {
        let state = 'held';
        return {
          async delete() {
            if (state !== 'held') throw new Error(`reservation for '${id}' is already ${state}`);
            const index = snapshots.findIndex(snapshot => snapshot.header.id === id);
            if (index !== -1) {
              const snapshot = snapshots[index];
              // Simulate the JSONL backend's locked deletion of only this session directory.
              await fs.rm(path.dirname(snapshot.location.path), { recursive: true, force: true });
              snapshots.splice(index, 1);
            }
            state = 'deleted';
          },
          async release() {
            if (state === 'held') state = 'released';
          },
        };
      },
    },
    sessionQuery: { async readTitleSnapshots(ids) { return ids.map(id => ({ sessionId: id, status: 'fulfilled', value: { title: { title: `Demo ${id}` } } })); } },
    get(name) { return name === 'agents' ? { get: () => undefined } : undefined; },
    async waterfall() { return []; },
    logger: { warn() {}, error() {} },
  };
  return { ctx, workspaces, state };
}

function registrySnapshot(workspaces, state) {
  return {
    archivedSessionIds: [...state.archivedSessionIds],
    workspaceIds: [...state.workspaceIds],
    workspaces: Object.fromEntries(workspaces.map(workspace => [workspace.id, {
      title: workspace.title,
      path: workspace.directory,
      sessionIds: workspace.sessionIds,
    }])),
  };
}

async function sha256(file) {
  return createHash('sha256').update(await fs.readFile(file)).digest('hex');
}

async function manifest(root) {
  const result = {};
  // Verification reports are written beside the fixture and are not part of the measured tree.
  const reportFiles = new Set(['before.manifest.json', 'after.manifest.json', 'diff.json', 'workspace.after.json', 'verification-summary.txt']);
  async function walk(dir, prefix) {
    for (const entry of (await fs.readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (!prefix && reportFiles.has(entry.name)) continue;
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        result[relative] = { type: 'dir' };
        await walk(absolute, relative);
      } else {
        const stat = await fs.stat(absolute);
        result[relative] = { type: 'file', size: stat.size, sha256: await sha256(absolute) };
      }
    }
  }
  await walk(root, '');
  return result;
}

function diff(before, after) {
  const removed = Object.keys(before).filter(key => !(key in after)).sort();
  const added = Object.keys(after).filter(key => !(key in before)).sort();
  const modified = Object.keys(before).filter(key => key in after && JSON.stringify(before[key]) !== JSON.stringify(after[key])).sort();
  return { removed, added, modified };
}

async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value, null, 2) + '\n');
}

async function setup() {
  // Only our own synthetic demo directory is replaced.
  if (path.dirname(demoRoot) !== here || path.basename(demoRoot) !== 'demo') {
    throw new Error('Refusing to reset an unexpected demo path.');
  }
  await fs.rm(demoRoot, { recursive: true, force: true });
  await fs.mkdir(alphaWorkspace, { recursive: true });
  await fs.mkdir(betaWorkspace, { recursive: true });
  for (const directory of [targetDir, siblingDir, otherDir]) await fs.mkdir(directory, { recursive: true });

  await fs.writeFile(path.join(targetDir, 'session.v4.jsonl.zstd'), 'DEMO target session log\n');
  await fs.writeFile(path.join(targetDir, 'checkpoint.bin'), Buffer.from('target-session-owned-checkpoint\n'));
  await fs.writeFile(path.join(siblingDir, 'session.v4.jsonl.zstd'), 'DEMO sibling session log\n');
  await fs.writeFile(path.join(siblingDir, 'checkpoint.bin'), Buffer.from('sibling-session-checkpoint\n'));
  await fs.writeFile(path.join(otherDir, 'session.v4.jsonl.zstd'), 'DEMO other session log\n');

  await fs.mkdir(path.join(alphaWorkspace, 'src'), { recursive: true });
  await fs.mkdir(path.join(alphaWorkspace, 'generated'), { recursive: true });
  await fs.writeFile(path.join(alphaWorkspace, 'src', 'main.js'), 'export const answer = 42;\n');
  await fs.writeFile(path.join(alphaWorkspace, 'generated', 'report.md'), '# Project Alpha generated report\n\nMust survive session deletion.\n');
  await fs.writeFile(path.join(alphaWorkspace, 'README.project.md'), '# Project Alpha\n\nThis is a synthetic project file for the isolation demo.\n');
  await fs.writeFile(path.join(betaWorkspace, 'design-notes.md'), '# Project Beta\n\nAnother workspace; must remain untouched.\n');
  await fs.writeFile(path.join(demoRoot, 'DEMO-README.txt'), [
    'Synthetic isolation demo — not real DSH user data.',
    '',
    'The delete phase calls the actual Host service from ../index.js:',
    '  createRecycleBinService(ctx).remove("session-demo-target")',
    'The registry and persistence objects are in-memory demo adapters over these folders.',
    '',
  ].join('\n'));

  const { workspaces, state } = makeAdapters();
  await writeJson(path.join(demoRoot, 'dsh-home', 'storages', 'workspace.before.json'), registrySnapshot(workspaces, state));
  const before = await manifest(demoRoot);
  await writeJson(path.join(demoRoot, 'before.manifest.json'), before);
  await fs.rm(path.join(demoRoot, 'after.manifest.json'), { force: true });
  await fs.rm(path.join(demoRoot, 'diff.json'), { force: true });
  await fs.rm(path.join(demoRoot, 'workspace.after.json'), { force: true });
  await fs.rm(path.join(demoRoot, 'verification-summary.txt'), { force: true });
  console.log('SETUP COMPLETE (before deletion)');
  console.log(`demoRoot = ${demoRoot}`);
  console.log(`archivedSessionIds = ${JSON.stringify(state.archivedSessionIds)}`);
  console.log(`Project Alpha files = ${Object.keys(before).filter(key => key.startsWith('project-files/Project-Alpha/')).length}`);
  console.log(`target session dir exists = ${await fs.stat(targetDir).then(() => true, () => false)}`);
  console.log(`sibling session dir exists = ${await fs.stat(siblingDir).then(() => true, () => false)}`);
}

async function deleteThroughPlugin() {
  const before = JSON.parse(await fs.readFile(path.join(demoRoot, 'before.manifest.json'), 'utf8'));
  const { ctx, workspaces, state } = makeAdapters();
  const service = createRecycleBinService(ctx);
  const result = await service.remove(targetId);
  const after = await manifest(demoRoot);
  const beforeRegistry = JSON.parse(await fs.readFile(path.join(demoRoot, 'dsh-home', 'storages', 'workspace.before.json'), 'utf8'));
  const afterRegistry = registrySnapshot(workspaces, state);
  const registryDiff = {
    archivedSessionIds: {
      before: beforeRegistry.archivedSessionIds,
      after: afterRegistry.archivedSessionIds,
    },
    alphaSessionIds: {
      before: beforeRegistry.workspaces['ws-alpha'].sessionIds,
      after: afterRegistry.workspaces['ws-alpha'].sessionIds,
    },
    betaSessionIds: {
      before: beforeRegistry.workspaces['ws-beta'].sessionIds,
      after: afterRegistry.workspaces['ws-beta'].sessionIds,
    },
    workspaceIds: {
      before: beforeRegistry.workspaceIds,
      after: afterRegistry.workspaceIds,
    },
    betaRecordUnchanged: JSON.stringify(beforeRegistry.workspaces['ws-beta']) === JSON.stringify(afterRegistry.workspaces['ws-beta']),
    alphaTitleAndPathUnchanged: beforeRegistry.workspaces['ws-alpha'].title === afterRegistry.workspaces['ws-alpha'].title
      && beforeRegistry.workspaces['ws-alpha'].path === afterRegistry.workspaces['ws-alpha'].path,
  };
  await writeJson(path.join(demoRoot, 'after.manifest.json'), after);
  await writeJson(path.join(demoRoot, 'workspace.after.json'), afterRegistry);
  const treeDiff = diff(before, after);
  const targetExists = await fs.stat(targetDir).then(() => true, () => false);
  const siblingExists = await fs.stat(siblingDir).then(() => true, () => false);
  const otherExists = await fs.stat(otherDir).then(() => true, () => false);
  const alphaFile = path.join(alphaWorkspace, 'src', 'main.js');
  const reportFile = path.join(alphaWorkspace, 'generated', 'report.md');
  const betaFile = path.join(betaWorkspace, 'design-notes.md');
  const outsideFile = path.join(demoRoot, 'DEMO-README.txt');
  const expectedRemoved = [
    `dsh-home/sessions/--Project-Alpha--/${encodeSegment(targetId)}`,
    `dsh-home/sessions/--Project-Alpha--/${encodeSegment(targetId)}/checkpoint.bin`,
    `dsh-home/sessions/--Project-Alpha--/${encodeSegment(targetId)}/session.v4.jsonl.zstd`,
  ].sort();
  const treeOkay = JSON.stringify(treeDiff.removed) === JSON.stringify(expectedRemoved)
    && treeDiff.added.length === 0 && treeDiff.modified.length === 0;
  const registryOkay = JSON.stringify(afterRegistry.archivedSessionIds) === JSON.stringify([siblingId, otherId])
    && JSON.stringify(afterRegistry.workspaces['ws-alpha'].sessionIds) === JSON.stringify([siblingId])
    && JSON.stringify(afterRegistry.workspaces['ws-beta'].sessionIds) === JSON.stringify([otherId])
    && JSON.stringify(afterRegistry.workspaceIds) === JSON.stringify(beforeRegistry.workspaceIds)
    && registryDiff.betaRecordUnchanged && registryDiff.alphaTitleAndPathUnchanged;
  const survivorsOkay = siblingExists && otherExists && !targetExists
    && (await fs.stat(alphaFile)).isFile() && (await fs.stat(reportFile)).isFile() && (await fs.stat(betaFile)).isFile() && (await fs.stat(outsideFile)).isFile()
    && after[`project-files/Project-Alpha/src/main.js`].sha256 === before[`project-files/Project-Alpha/src/main.js`].sha256
    && after[`project-files/Project-Alpha/generated/report.md`].sha256 === before[`project-files/Project-Alpha/generated/report.md`].sha256
    && after[`project-files/Project-Beta/design-notes.md`].sha256 === before[`project-files/Project-Beta/design-notes.md`].sha256;
  const stagingExists = await fs.stat(stagingRootFor(sessionsRoot)).then(() => true, () => false);

  const summary = { ...result, targetExists, siblingExists, otherExists, stagingExists, treeDiff, registryDiff, treeOkay, registryOkay, survivorsOkay };
  await writeJson(path.join(demoRoot, 'diff.json'), summary);

  const hashLines = [
    ['project-files/Project-Alpha/README.project.md', before['project-files/Project-Alpha/README.project.md']?.sha256, after['project-files/Project-Alpha/README.project.md']?.sha256],
    ['project-files/Project-Alpha/src/main.js', before['project-files/Project-Alpha/src/main.js']?.sha256, after['project-files/Project-Alpha/src/main.js']?.sha256],
    ['project-files/Project-Alpha/generated/report.md', before['project-files/Project-Alpha/generated/report.md']?.sha256, after['project-files/Project-Alpha/generated/report.md']?.sha256],
    ['project-files/Project-Beta/design-notes.md', before['project-files/Project-Beta/design-notes.md']?.sha256, after['project-files/Project-Beta/design-notes.md']?.sha256],
    ['dsh-home/sessions/--Project-Alpha--/session-demo-sibling/session.v4.jsonl.zstd', before['dsh-home/sessions/--Project-Alpha--/session-demo-sibling/session.v4.jsonl.zstd']?.sha256, after['dsh-home/sessions/--Project-Alpha--/session-demo-sibling/session.v4.jsonl.zstd']?.sha256],
    ['dsh-home/sessions/--Project-Beta--/session-demo-other/session.v4.jsonl.zstd', before['dsh-home/sessions/--Project-Beta--/session-demo-other/session.v4.jsonl.zstd']?.sha256, after['dsh-home/sessions/--Project-Beta--/session-demo-other/session.v4.jsonl.zstd']?.sha256],
  ].map(([label, a, b]) => `${label}\n  before ${a}\n  after  ${b}\n  ${a === b ? 'UNCHANGED' : 'CHANGED'}`);

  const lines = [
    '回收站插件 — 隔离文件系统删除演示（合成测试数据）',
    '============================================================',
    '',
    '所有路径都位于 dsh-recycle-bin/verification/demo；未接触真实 ~/.dsh 或真实用户项目。',
    '本演示调用的是真实 Host 插件代码：createRecycleBinService(ctx).remove("session-demo-target")。',
    '注册表与会话持久化为 DSH 0.4 形态的演示适配器；删除预留的 delete() 只移除该目标会话目录。',
    '',
    `demoRoot: ${demoRoot}`,
    '',
    `pluginResult: ${JSON.stringify(result)}`,
    '',
    '--- 文件系统观察 ---',
    `目标会话目录 session-demo-target 还存在吗？ ${targetExists ? '是' : '否（已从磁盘移除）'}`,
    `同项目兄弟会话 session-demo-sibling 还存在吗？ ${siblingExists ? '是' : '否'}`,
    `其他工作区会话 session-demo-other 还存在吗？ ${otherExists ? '是' : '否'}`,
    `旧版插件 staging 目录还存在吗？ ${stagingExists ? '是' : '否'}`,
    '',
    '--- 前后整棵目录树差异 ---',
    `removed (${treeDiff.removed.length}):`,
    ...treeDiff.removed.map(item => `  - ${item}`),
    `added (${treeDiff.added.length}): ${JSON.stringify(treeDiff.added)}`,
    `modified (${treeDiff.modified.length}): ${JSON.stringify(treeDiff.modified)}`,
    '',
    '--- 其他文件 SHA-256（删除前后相同）---',
    ...hashLines,
    '',
    '--- 工作区注册表差异 ---',
    `archivedSessionIds before: ${JSON.stringify(registryDiff.archivedSessionIds.before)}`,
    `archivedSessionIds after:  ${JSON.stringify(registryDiff.archivedSessionIds.after)}`,
    `ws-alpha.sessionIds before: ${JSON.stringify(registryDiff.alphaSessionIds.before)}`,
    `ws-alpha.sessionIds after:  ${JSON.stringify(registryDiff.alphaSessionIds.after)}`,
    `ws-beta.sessionIds before:  ${JSON.stringify(registryDiff.betaSessionIds.before)}`,
    `ws-beta.sessionIds after:   ${JSON.stringify(registryDiff.betaSessionIds.after)}`,
    `workspaceIds before: ${JSON.stringify(registryDiff.workspaceIds.before)}`,
    `workspaceIds after:  ${JSON.stringify(registryDiff.workspaceIds.after)}`,
    `ws-beta record unchanged: ${registryDiff.betaRecordUnchanged}`,
    `ws-alpha title/path unchanged: ${registryDiff.alphaTitleAndPathUnchanged}`,
    '',
    '--- 断言 ---',
    `整棵演示目录树隔离: ${treeOkay ? 'PASS' : 'FAIL'}`,
    `注册表只移除目标会话: ${registryOkay ? 'PASS' : 'FAIL'}`,
    `目标已删且其他文件全部存活: ${survivorsOkay ? 'PASS' : 'FAIL'}`,
    '',
  ];
  await fs.writeFile(path.join(demoRoot, 'verification-summary.txt'), lines.join('\n'));
  console.log(lines.join('\n'));
  if (!(treeOkay && registryOkay && survivorsOkay && targetExists === false)) {
    process.exitCode = 1;
  }
}

const mode = process.argv[2] ?? 'run';
if (mode === 'setup') await setup();
else if (mode === 'delete') await deleteThroughPlugin();
else if (mode === 'run') { await setup(); await deleteThroughPlugin(); }
else throw new Error(`Unknown mode '${mode}'. Use setup, delete, or run.`);
