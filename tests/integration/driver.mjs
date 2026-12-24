/**
 * Mounted only by the isolated DSH integration runner. It exercises this
 * package's real Host service against a real DSH 0.4 workspace registry and
 * JSONL session-persistence backend, all inside a temporary DSH_HOME.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const name = 'dsh-rb-integration-driver';
export const inject = ['workspaceRegistry', 'sessionPersistence', 'sessionQuery'];

export async function apply(ctx) {
  const reportPath = process.env.DSH_RB_REPORT;
  const fixture = process.env.DSH_RB_FIXTURE;
  const report = { ok: false, capabilities: null, checks: [] };
  const check = (condition, label, details) => {
    if (!condition) throw new Error(`FAILED ${label}: ${JSON.stringify(details)}`);
    report.checks.push(label);
  };

  try {
    const alpha = path.join(fixture, 'project-alpha');
    const beta = path.join(fixture, 'project-beta');
    await fs.mkdir(alpha, { recursive: true });
    await fs.mkdir(beta, { recursive: true });
    const projectFile = path.join(alpha, 'source.txt');
    const sourceText = 'synthetic project source — must survive\n';
    await fs.writeFile(projectFile, sourceText);
    const alphaCanonical = await fs.realpath(alpha);
    const betaCanonical = await fs.realpath(beta);

    const registry = ctx.workspaceRegistry;
    const persistence = ctx.sessionPersistence;
    report.capabilities = persistence.capabilities();
    check(report.capabilities.delete === true, 'real JSONL backend advertises delete capability', report.capabilities);

    const plugin = await import(pathToFileURL(process.env.DSH_RB_PLUGIN_PATH).href);
    const service = plugin.createRecycleBinService(ctx);
    const ids = {
      target: 'session-integration-target',
      sibling: 'session-integration-sibling',
      other: 'session-integration-other',
    };

    const createStoredSession = async (id, cwd) => {
      const handle = await persistence.create({
        version: 4, id, createdAt: Date.now(), cwd, isSeeded: false,
      });
      try {
        await handle.flush();
      } finally {
        await handle.close();
      }
    };
    await createStoredSession(ids.target, alpha);
    await createStoredSession(ids.sibling, alpha);
    await createStoredSession(ids.other, beta);

    const workspaceAlpha = await registry.create(alpha, 'Integration Alpha');
    const workspaceBeta = await registry.create(beta, 'Integration Beta');
    await workspaceAlpha.attachSession(ids.target);
    await workspaceAlpha.attachSession(ids.sibling);
    await workspaceBeta.attachSession(ids.other);
    await registry.archiveSession(ids.target);
    await registry.archiveSession(ids.other);

    const snapshots = await persistence.list();
    const locationOf = id => snapshots.find(snapshot => snapshot.header.id === id)?.location?.path;
    const targetLocation = locationOf(ids.target);
    const siblingLocation = locationOf(ids.sibling);
    const otherLocation = locationOf(ids.other);
    check(Boolean(targetLocation && siblingLocation && otherLocation), 'real JSONL sessions are materialized', snapshots.map(snapshot => snapshot.header.id));
    const targetDirectory = path.dirname(targetLocation);
    check((await fs.stat(targetDirectory)).isDirectory(), 'target session directory exists before deletion', targetDirectory);

    const initialList = await service.listArchived();
    const targetItem = initialList.items.find(item => item.id === ids.target);
    const otherItem = initialList.items.find(item => item.id === ids.other);
    check(Boolean(targetItem && otherItem), 'list returns real archived sessions', initialList.items.map(item => item.id));
    check(targetItem.workspacePath === alphaCanonical, 'workspace path comes from real environments', { actual: targetItem.workspacePath, expected: alphaCanonical });
    check(otherItem.workspacePath === betaCanonical, 'second workspace path resolves independently', { actual: otherItem.workspacePath, expected: betaCanonical });
    check(targetItem.canDelete === true && targetItem.blockReason === null, 'real archived session is deletable', targetItem);

    const restored = await service.restore(ids.other);
    check(restored.restored === true, 'restore succeeds against real registry', restored);
    check(!registry.archivedSessionIds.includes(ids.other), 'restore removes id from real archive set', [...registry.archivedSessionIds]);
    check(workspaceBeta.sessionIds.includes(ids.other), 'restore keeps workspace membership', workspaceBeta.sessionIds);
    await registry.archiveSession(ids.other);
    check(registry.archivedSessionIds.includes(ids.other), 'other session can be re-archived', [...registry.archivedSessionIds]);

    const removed = await service.remove(ids.target);
    check(
      JSON.stringify(removed) === JSON.stringify({ deleted: true, sessionId: ids.target, cleanupPending: false }),
      'remove completes through the real deletion reservation',
      removed,
    );
    check(await fs.stat(targetDirectory).then(() => false, () => true), 'backend removed target session directory', targetDirectory);
    check((await fs.stat(siblingLocation)).isFile(), 'sibling session log survives', siblingLocation);
    check((await fs.stat(otherLocation)).isFile(), 'other workspace session log survives', otherLocation);
    const snapshotsAfter = await persistence.list();
    check(!snapshotsAfter.some(snapshot => snapshot.header.id === ids.target), 'target is absent from real persistence listing', snapshotsAfter.map(snapshot => snapshot.header.id));
    check(snapshotsAfter.some(snapshot => snapshot.header.id === ids.sibling), 'sibling remains in real persistence listing', snapshotsAfter.map(snapshot => snapshot.header.id));
    check(snapshotsAfter.some(snapshot => snapshot.header.id === ids.other), 'other session remains in real persistence listing', snapshotsAfter.map(snapshot => snapshot.header.id));
    check(!registry.archivedSessionIds.includes(ids.target), 'target removed from real archive set', [...registry.archivedSessionIds]);
    check(registry.archivedSessionIds.includes(ids.other), 'unrelated archived session is untouched', [...registry.archivedSessionIds]);
    check(JSON.stringify(workspaceAlpha.sessionIds) === JSON.stringify([ids.sibling]), 'real workspace membership removes only target', workspaceAlpha.sessionIds);
    check(JSON.stringify(workspaceBeta.sessionIds) === JSON.stringify([ids.other]), 'other workspace membership is unchanged', workspaceBeta.sessionIds);
    check(registry.environments.mainDirectory(workspaceAlpha.defaultEnvironmentId) === alphaCanonical, 'real workspace environment remains resolvable', workspaceAlpha.defaultEnvironmentId);
    check((await fs.readFile(projectFile, 'utf8')) === sourceText, 'workspace project file is byte-identical', projectFile);
    const finalList = await service.listArchived();
    check(finalList.items.length === 1 && finalList.items[0].id === ids.other, 'list after deletion contains only unrelated archived session', finalList.items.map(item => item.id));
    report.ok = true;
  } catch (error) {
    report.error = error instanceof Error ? error.stack : String(error);
  }
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
  setTimeout(() => process.exit(report.ok ? 0 : 1), 250);
}
