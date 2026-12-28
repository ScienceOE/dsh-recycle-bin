/**
 * Mounted only by the isolated DSH integration runner. It exercises this
 * package's real Host service against real DSH workspace-registry and JSONL
 * session-persistence backends, all inside a temporary DSH_HOME. The same
 * scenario runs on DSH 0.4's native deletion reservation and on DSH 0.3's
 * guarded staging fallback.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const name = 'dsh-rb-integration-driver';
export const inject = ['workspaceRegistry', 'sessionPersistence', 'sessionQuery'];

export async function apply(ctx) {
  const reportPath = process.env.DSH_RB_REPORT;
  const fixture = process.env.DSH_RB_FIXTURE;
  const report = {
    ok: false,
    runtimeVersion: process.env.DSH_RB_DSH_VERSION ?? null,
    capabilities: null,
    deletionProtocol: null,
    checks: [],
  };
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
    const registryDeletion = typeof registry.deleteSession === 'function';
    const nativeDeletion = typeof persistence.capabilities === 'function'
      && typeof persistence.reserveDeletion === 'function';
    report.deletionProtocol = registryDeletion ? 'registry' : (nativeDeletion ? 'reservation' : 'staged-jsonl');
    if (nativeDeletion) {
      report.capabilities = persistence.capabilities();
      check(report.capabilities.delete === true, 'real JSONL backend advertises delete capability', report.capabilities);
    } else {
      report.capabilities = null;
      check(
        typeof persistence.reserveDeletion !== 'function',
        'real DSH 0.3 JSONL backend uses guarded staged deletion (no native delete capability)',
      );
    }

    const plugin = await import(pathToFileURL(process.env.DSH_RB_PLUGIN_PATH).href);
    const tracking = await import(pathToFileURL(path.join(path.dirname(process.env.DSH_RB_PLUGIN_PATH), 'tracking.js')).href);
    const tracker = new tracking.GeneratedArtifactTracker({ stateDir: path.join(fixture, 'tracker-state') });
    const service = plugin.createRecycleBinService(ctx, { tracker });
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

    // Real tracker observation: pre-existing source.txt is excluded; a new
    // HTML file and an asset in a new folder are attributable to this session.
    await tracker.observeBeforeTool({ agentId: ids.target, ownerId: ids.target, cwd: alpha });
    const generatedPage = path.join(alpha, 'integration-generated.html');
    const generatedAssets = path.join(alpha, 'integration-assets');
    const generatedAsset = path.join(generatedAssets, 'page.css');
    await fs.writeFile(generatedPage, '<h1>integration generated page</h1>');
    await fs.mkdir(generatedAssets);
    await fs.writeFile(generatedAsset, 'body { color: black; }');
    await tracker.finishTurn({ agentId: ids.target, turn: 1 });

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
    check(targetItem.workspacePath === alphaCanonical, 'workspace path resolves from the real registry', { actual: targetItem.workspacePath, expected: alphaCanonical });
    check(otherItem.workspacePath === betaCanonical, 'second workspace path resolves independently', { actual: otherItem.workspacePath, expected: betaCanonical });
    check(targetItem.canDelete === true && targetItem.blockReason === null, 'real archived session is deletable', targetItem);
    check(targetItem.artifactTracking?.tracked === true && targetItem.artifactTracking.recordedFiles === 2, 'real archived item reports tracked generated files', targetItem.artifactTracking);
    const artifactPreview = await service.inspect(ids.target);
    check(artifactPreview.tracked === true && artifactPreview.files.length === 2, 'artifact preview lists newly created files only', artifactPreview);
    check(artifactPreview.directories.length === 1 && artifactPreview.directories[0] === generatedAssets, 'artifact preview includes the new directory', artifactPreview.directories);

    const restored = await service.restore(ids.other);
    check(restored.restored === true, 'restore succeeds against real registry', restored);
    check(!registry.archivedSessionIds.includes(ids.other), 'restore removes id from real archive set', [...registry.archivedSessionIds]);
    check(workspaceBeta.sessionIds.includes(ids.other), 'restore keeps workspace membership', workspaceBeta.sessionIds);
    await registry.archiveSession(ids.other);
    check(registry.archivedSessionIds.includes(ids.other), 'other session can be re-archived', [...registry.archivedSessionIds]);

    let unconfirmed = null;
    try {
      await service.remove(ids.target);
    } catch (error) {
      unconfirmed = error;
    }
    check(unconfirmed?.code === 'confirmation-required' && unconfirmed.details?.artifacts?.token === artifactPreview.token, 'real deletion requires the exact artifact preview token', { code: unconfirmed?.code, details: unconfirmed?.details });
    check((await fs.stat(generatedPage)).isFile() && (await fs.stat(targetDirectory)).isDirectory(), 'unconfirmed deletion touches neither generated files nor session', { generatedPage, targetDirectory });
    const removed = await service.remove(ids.target, { confirmationToken: artifactPreview.token });
    check(
      removed.deleted === true && removed.cleanupPending === false,
      registryDeletion
        ? 'remove completes through public workspaceRegistry.deleteSession'
        : (nativeDeletion
          ? 'remove completes through the real deletion reservation'
          : 'remove completes through verified JSONL staging on DSH 0.3'),
      removed,
    );
    check(removed.cleanup?.tracked === true && removed.cleanup.deletedFiles.length === 2 && removed.cleanup.deletedDirectories.length === 1, 'linked cleanup removes only the confirmed generated artifacts', removed.cleanup);
    check(
      await fs.stat(generatedPage).then(() => false, () => true),
      'tracked generated page was deleted',
      generatedPage,
    );
    check(await fs.stat(generatedAssets).then(() => false, () => true), 'created directory was removed after becoming empty', generatedAssets);
    check(await fs.stat(generatedAsset).then(() => false, () => true), 'tracked generated asset was deleted', generatedAsset);
    check((await fs.stat(projectFile)).isFile() && (await fs.stat(path.dirname(projectFile))).isDirectory(), 'pre-existing project file and its folder remain');
    check(
      await fs.stat(targetDirectory).then(() => false, () => true),
      nativeDeletion ? 'backend removed target session directory' : 'guarded staging removed target session directory',
      targetDirectory,
    );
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
    if (nativeDeletion) {
      check(registry.environments.mainDirectory(workspaceAlpha.defaultEnvironmentId) === alphaCanonical, 'real workspace environment remains resolvable', workspaceAlpha.defaultEnvironmentId);
    } else {
      check(workspaceAlpha.path === alphaCanonical, 'real DSH 0.3 workspace path remains resolvable', workspaceAlpha.path);
    }
    check((await fs.readFile(projectFile, 'utf8')) === sourceText, 'workspace project file is byte-identical', projectFile);
    check((await tracker.summary(ids.target)).tracked === false, 'artifact manifest is removed after complete cleanup');
    const finalList = await service.listArchived();
    check(finalList.items.length === 1 && finalList.items[0].id === ids.other, 'list after deletion contains only unrelated archived session', finalList.items.map(item => item.id));
    report.ok = true;
  } catch (error) {
    report.error = error instanceof Error ? error.stack : String(error);
  }
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
  setTimeout(() => process.exit(report.ok ? 0 : 1), 250);
}
