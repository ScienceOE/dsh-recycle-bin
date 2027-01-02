# Recycle bin (DSH plugin)

**English** | [简体中文](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/docs/README.zh-CN.md)

[![CI](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml/badge.svg)](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml)
[![License: MITNC-1.1](https://img.shields.io/badge/License-MITNC--1.1-red.svg)](LICENSE)

A community plugin for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH) that adds a **Recycle bin** entry to the left sidebar for managing archived projects (in DSH, the archived object is a conversation).

**Compatible DSH releases: DSH `0.4.1-alpha.2` (`alpha`), verified through plugin `1.4.1`; the same runtime also passed on `0.4.0-rc.1` (`next`), `0.4.0-alpha.3`, and `0.3.0-rc.5`. One package supports both generations; see [Compatibility](#compatibility).**

Starting with `1.2.0`, permanently deleting a conversation also removes the **unmodified local workspace files newly created by the Agent in that conversation**.

Starting with `1.3.0`, one release supports both the DSH 0.3 and 0.4 generations, with complete new-file tracking, confirmation-token checks, and safe cleanup behavior.

`1.3.1` is a Client synchronization patch: after a permanent deletion succeeds, the plugin refreshes the sidebar list through DSH's public sessions service, fixing the stale row left under “Ungrouped” in an already-open window after deleting an archived cold conversation. The deletion scope, confirmation flow, and on-disk deletion protocols are unchanged.

`1.3.2` is a documentation and packaging patch: the root README on GitHub and npm became the English primary entry, the complete Simplified Chinese guide moved to its own page, and both pages gained language links at the top. Plugin runtime behavior is unchanged from `1.3.1`.

`1.3.3` is a documentation-only patch: the English README is now a complete guide mirroring the Chinese page section by section, with the same operating steps, examples, compatibility table, and verification detail rather than a condensed overview. Plugin runtime behavior remains unchanged from `1.3.1`.

`1.3.4` is a documentation accuracy patch. After a source-level audit, both language pages correct earlier overstatements about tracking-gap detection, preview-token lifetime, manifest fields, rollback guarantees, and which cleanup paths may remove directories recursively. Verification-record and screenshot links use absolute GitHub URLs, and other relative links point only to files included in the npm tarball; the documentation contract tests are stricter. Plugin runtime behavior remains unchanged from `1.3.1`.

`1.3.5` is a compatibility and documentation patch: after DSH published `0.3.0-rc.5` (`latest`) and `0.4.0-alpha.2` (`alpha`), the unchanged runtime passed **36 real-DSH service assertions and 34 stock-Web UI assertions on each version**. CI now pins those releases, and the compatibility notice appears at the very top of both language guides. The `engines.dsh` range and runtime files remain unchanged from `1.3.1`.

`1.3.6` is another compatibility and documentation patch: DSH then promoted `0.4.0-alpha.3` on `alpha` and published `0.4.0-rc.1` on `next`. The unchanged runtime passed **36 real-DSH service assertions and 33 stock-Web UI assertions on each**, while `latest` remains `0.3.0-rc.5`, already verified. The CI matrix now pins all three current releases. No runtime file or `engines.dsh` range changed.

`1.4.0` adopts DSH `0.4.0-rc.1+`'s public `workspaceRegistry.deleteSession(sessionId)` API when available (cascading subagent and side-conversation storage cleanup, announcing `workspace/session-deleted`, and removing private registry coupling while keeping the `reserveDeletion()` and DSH 0.3 staging fallbacks), prunes orphaned tracking manifests on external `workspace/session-deleted` events, bounds concurrent `listArchived` activity checks, fixes the untracked-session delete dialog so its warning never contradicts record-only deletion, and exports `./package.json` alongside aligned `dsh.client.inject` entries.

`1.4.1` is a compatibility and documentation patch: on DSH `0.4.1-alpha.2` (Windows x64, `desktop` profile) the unchanged runtime loads as active Host and Client entries, the sidebar entry opens the Recycle bin panel and renders its empty state, and all **46** unit/Client/manifest tests pass. The `engines.dsh` range and runtime files are unchanged from `1.4.0`.

![Recycle bin panel: synthetic archived data in an isolated DSH instance](docs/screenshots/recycle-bin-panel.png)

> The interface screenshot uses synthetic data from an isolated DSH `0.4.0-alpha.1` instance and contains no real user conversations or paths.

## Features

- Lists archived projects that still exist, showing the title, owning workspace, main directory path, creation time, and the number of recorded newly created files.
- Supports search by title, workspace, path, or session ID.
- **Restore**: immediately unarchives the project and returns it to its original workspace and original position, without touching conversation logs or recorded artifacts.
- **Delete forever**: first reads a cleanup preview of newly created files, listing the Agent-created files that will be permanently deleted with the conversation; after confirmation, it first releases an idle resident Agent. DSH `0.4.0-rc.1+` delegates storage and registry removal to the public `workspaceRegistry.deleteSession(sessionId)` API (which also cascades subagent and side-conversation storage); earlier DSH 0.4 prereleases use the persistence backend's locked `reserveDeletion()`; DSH 0.3's JSONL backend uses protective staging after ownership verification. Only after the conversation has been successfully deleted does the plugin clean the regular files recorded in the manifest whose current hashes still match, and the Agent-created directories that become empty as a result.
- **Synchronize the sidebar after deletion**: starting with `1.3.1`, once the Host confirms a permanent deletion, the plugin immediately uses DSH 0.4's public `ctx.get('sessions').refresh()` to make the current window re-fetch the authoritative conversation list, so the deleted cold conversation no longer remains under “Ungrouped”. DSH 0.3 or environments without this capability skip it safely; a refresh failure never misreports a completed deletion as a failure.
- **Conservative retention**: files present before the conversation started (even if edited by the Agent), artifacts changed by you or another program outside Agent turns, symbolic links, `.git/.hg/.svn` data, and files outside the observed working directories are never cleaned automatically.
- Follows the host's light and dark themes, ships in Simplified Chinese and English, and adapts to narrow windows with visible keyboard focus, Esc cancellation, error alerts, and success notifications.

## Install

**Requires DSH `0.3.0-rc.4` or `0.4.0-alpha.1` (`engines.dsh: ^0.3.0-rc.4 || ^0.4.0-alpha.1`).** This release was verified against the current channels: `0.3.0-rc.5` (`latest`), `0.4.0-alpha.3` (`alpha`), and `0.4.0-rc.1` (`next`). The earlier `0.3.0-rc.4`, `0.4.0-alpha.1`, and `0.4.0-alpha.2` were verified with the identical runtime. As of the `1.3.6` release, upstream had not published a stable version without the `alpha`/`rc` suffix. Earlier DSH `0.2.x` releases are not supported.

### Install from npm

The package is [`@jingwei12/dsh-recycle-bin`](https://www.npmjs.com/package/@jingwei12/dsh-recycle-bin). In DSH's plugin management page, choose Add plugin and enter the package name, or call the plugin management tool:

```json
{ "action": "install_bundle", "target": "@jingwei12/dsh-recycle-bin" }
```

### Install from source or an offline package

1. Clone this repository (or run `npm pack` to create a tarball and extract it).
2. In DSH's plugin management page, choose Add local plugin directory; or call `install_bundle` with `target` pointing to the absolute path of the package directory.
3. Confirm that the plugin row `dsh-recycle-bin` is enabled; restart DSH if the page has not refreshed yet.

Before upgrading, read the [Cleanup scope](#cleanup-scope-important) and known limitations below, and back up `~/.dsh` and any workspace data you need to keep. **Upgrading itself does not retroactively discover which files older conversations created.**

## Usage

1. Click **Recycle bin** (trash-can icon) in the left sidebar.
2. Find the archived project in the list:
   - Click **Restore** to return the project to its workspace.
   - Click **Delete forever**, wait for the newly created file preview to load, review the absolute paths to be deleted, the number of retained files, and any gap warnings, then confirm. This action cannot be undone.
3. Click **Back to conversation** to return to the normal chat view.

### An example

You ask the Agent in a conversation to create `report.html`, `assets/page.css`, and a referenced image. The plugin records these files as new artifacts during the conversation. Archiving the conversation does not delete them, and neither does restoring it. On permanent deletion, the confirmation dialog lists these three files and their absolute paths; after you confirm, DSH deletes the conversation records, the plugin deletes the three unmodified files, and then removes the `assets` directory that has become empty as a result.

If `index.html` already existed and the Agent only modified it, it does not appear in the deletion list. If you later edit `report.html` or replace the image, that file is preserved as well.

## Cleanup scope (important)

### What gets cleaned

1. **Conversation records**: the plugin manages archived DSH conversations. Permanent deletion removes the conversation's dedicated storage (for example, `sessions/<encoded-project-path>/<session-ID>/` in the JSONL backend) and the workspace archive, membership, and pin references. DSH 0.4 lets the persistence backend delete the storage; DSH 0.3 uses the verified staging fallback described below and moves and deletes only that conversation's own storage directory.
2. **Local files newly created by the Agent**: starting with `1.2.0`, before the first local tool call of each turn the plugin records a baseline of the current working directory, then compares newly added paths when the turn stops. New regular files and directories are attributed to the root conversation that started that subagent tree; the confirmation dialog shows **the complete candidate list for the current on-disk state**, including absolute paths. After confirmation, it deletes only candidate files that are still regular files, are not symbolic links, and whose SHA-256 matches the records; it removes only tracked directories that have thereby become empty. HTML pages, source code, stylesheets, images, exported documents, and similar items newly created by the Agent are all handled by this rule.
3. **Conversation-specific tracking records**: after complete cleanup, the plugin removes that conversation's manifest. If deleting a file or removing a tracked directory fails, the manifest is marked for retry and is verified and cleaned again at the next plugin startup.

### What is not cleaned or undone

- **Pre-existing files**: files already present in the conversation baseline are never subject to automatic cleanup, even if the Agent edited them. The plugin does not roll back old files or restore Git history.
- **Artifacts modified later by you or another program**: tracked files changed outside Agent turns are permanently preserved, even when the conversation is deleted, and the plugin does not overwrite them; the preview shows the number retained. If you edit the same artifact while the Agent is still executing, during the same turn, that race cannot be reliably distinguished; review the list before confirming.
- **Outside the workspace scope**: only newly created files and directories under the conversation's current working directory—or under another working directory it switches into—are tracked. Files written by a shell, an external MCP, or another plugin in other directories, temporary directories, system directories, or on another machine are outside the guarantee; the conversation's working directory itself and pre-existing directories are never deleted.
- **DSH's own shared assets**: uploaded or returned image and file attachments remain under `DSH_HOME/attachments/v1` (content-addressed, and possibly shared by a fork or a continued conversation); DSH maintains its projection cache, request image cache, and search indexes itself, and the plugin does not directly delete those caches or indexes.
- **Subagent conversation storage**: files newly created by subagents are attributed to the root conversation and cleaned together with it. On DSH `0.4.0-rc.1+`, `workspaceRegistry.deleteSession()` cascade-deletes subagent and side-conversation storage automatically (while preserving ordinary forks and rewinds); on DSH `0.3.x` and earlier `0.4-alpha` builds without that public API, subagent conversation records are not cascade-deleted.
- **External side effects**: Git commits or pushes, npm releases, website deployments, emails or messages, installed global software, environment variables, credentials, and similar effects cannot be undone by reverting a conversation, and the plugin does not attempt to undo them. Deleting a conversation does not undo all of its external effects.

### When tracking starts

The newly created file list depends on turns that this plugin `1.2.0+` actually observed in the Host, and historical attribution cannot be reconstructed reliably. Conversations that already existed before upgrading, or files newly created by the Agent before the plugin was installed or enabled, have no baseline; the preview explicitly shows that there is no tracking record, in which case only the conversation records are deleted. Within turns the plugin actually observed, it records a tracking gap when a baseline or turn-end scan exceeds `50,000` directory entries or when the working directory cannot be read or scanned; the preview then shows a warning. Periods the plugin did not observe at all—including a turn in which it did not participate—do not reliably produce a gap record and are not reconstructed after the fact. **A list with gaps must not be treated as complete**; even without a displayed gap, previously unobserved history or periods without the plugin may contain newly created files unknown to it. After upgrading, verify once in a new conversation before relying on linked cleanup.

## Safety boundaries and known limitations

- Only conversations in the archive set can be permanently deleted; unarchived conversations, invalid IDs, and conversations that are running or still have active work are rejected. When there is a running turn, subagent, background job, or schedule, the list shows the reason and disables deletion.
- The storage removed by permanent deletion includes messages, tool calls, titles, and more. DSH 0.4 cleans it through the persistence backend; DSH 0.3 has no native deletion API, so the plugin cleans it after strict verification. Pre-existing workspace files and shared attachments are not part of the deleted conversation storage. DSH's full-text search index and projection cache are derived data that DSH maintains itself and that the plugin does not directly rewrite; permanent deletion may leave small orphan projection-cache records behind, and they do not make a deleted conversation available as openable history again.
- **When an already-open window updates**: starting with `1.3.1`, one public conversation-list refresh is triggered only after the permanent-delete RPC reports success, even if the recycle-bin panel unmounted while waiting; a failed deletion does not trigger a refresh. A synchronous throw or Promise rejection from the refresh only logs a warning and does not change the successful deletion result or retry deletion. If the refresh itself fails, the current window may still show stale rows, which the next reconnect, interface reload, or DSH restart clears. The plugin neither listens for private removal events nor forges them. DSH `0.4.0-alpha.1`'s `session_projcache` has no public eviction interface; this patch only corrects the list display and does not clean that cache. Periodic reclamation of orphan caches requires a lifecycle mechanism from upstream DSH.
- For an archived but still resident idle Agent in the current process, the plugin uses its per-conversation lifecycle effect to perform the same cleanup as `AgentHandle.dispose()` (cancel, settle, close the session writer, and unregister the Agent and conversation), confirms that it is released, and only then requests deletion. If the current DSH version's internal layout is unavailable, the plugin conservatively refuses deletion and asks you to restart instead of guessing or force-deleting. Restore is not subject to these restrictions.
- The deletion protocol is selected by runtime capability. DSH 0.4 requires the backend to declare `capabilities().delete === true` and implement `reserveDeletion()`; a backend that does not satisfy this is shown as not supporting deletion, and the plugin does not directly change files. DSH `0.3.0-rc.4`'s JSONL backend has neither `capabilities()` nor `reserveDeletion()`. The plugin only proceeds when the snapshot is JSONL, the conversation directory name exactly equals the encoded SessionId, the directory is not a symbolic link, the conversation is archived and idle, and the resident Agent has been released; it then obtains DSH's own cross-process write ownership through `persistence.open(sessionId, 'write')`. While holding that ownership, it renames the single conversation directory into the plugin's reserved hidden staging directory and removes the archive, membership, and pin references inside the workspace registry's operation chain. If the registry update fails, the plugin attempts to restore the directory and references, then releases write ownership; it reports whether restoration succeeded. If restoration fails, the error is logged and the result reports an incomplete rollback, so restoration is best-effort rather than an unconditional guarantee. Release failures for the write handle are logged as warnings. On success, the plugin closes write ownership before deleting the staging directory. If staging deletion fails, the conversation has already been removed from the registry, the residual directory is cleaned again at the next startup across the plugin-specific staging directories under `DSH_HOME`, and the interface explicitly reports the conversation-storage residue.
- The confirmation token is a deterministic digest of the current preview plan and has no time-based TTL. It binds the previewed paths, the SHA-256 of every candidate file, and the recorded directory list. Whenever the freshly computed plan still contains files or directories to remove, a missing or mismatched token is refused with a request to re-review. If every candidate has disappeared or become retained so that no cleanup candidates remain, no artifact confirmation is required: the old token is not compared, and only the conversation is deleted. Immediately before actual deletion, the type and hash of every remaining candidate are checked again. **Tracked-artifact cleanup** uses only `unlink` on confirmed regular files and `rmdir` to remove empty tracked directories only; it never recursively deletes a non-empty directory. The separate DSH 0.3 conversation-storage fallback uses recursive `fs.rm` only on its verified staged conversation directory, and the startup sweep recursively removes only entries inside plugin-owned staging directories. Version-control directories such as `.git/` never enter the baseline list.
- Tracking manifests are stored under `DSH_HOME/state/dsh-recycle-bin/sessions/` and hold tracking metadata such as paths, sizes, timestamps, content hashes, filesystem identity fields (device, inode, ctime, and so on), observed root directories, turn attribution, retention reasons, completed-turn count, and retained, pending-retry, or gap status. They do not store file contents. The manifest for a successfully deleted conversation is cleared; restoring a conversation does not clear it. Uninstalling the plugin does not automatically delete existing manifests; you can clean that directory manually if desired.
- A content hash only proves that the file still matches the content last written by the Agent, not that old data blocks are absent from lower filesystem layers or backups; it is not a secure-erase tool. Symbolic links are skipped; read-only or permission-protected files that cannot be deleted are not force-removed or made writable. A failed deletion leaves a pending-retry state and is reported.
- The shared prerequisites of the deletion flow are: reject a conversation that is running or has active work → release an idle resident Agent → verify the current artifact preview and, whenever it still lists candidate files or directories, its confirmation token. After that, execution follows the capabilities of each version:
  - **DSH 0.4 (`0.4.0-rc.1+` and earlier `0.4-alpha` fallback)**: when `workspaceRegistry.deleteSession(sessionId)` is available (`0.4.0-rc.1+`), call it directly so DSH stops the deletion set, takes write reservations across the root and any subagent/side descendants, deletes their stored logs, updates workspace/archive/pin state, and emits `workspace/session-deleted`; on earlier `0.4-alpha` builds without `deleteSession`, acquire a persistence-backend `reserveDeletion()` reservation → attempt to remove archive, membership, and pin references inside the registry operation chain → call `delete()` → release the reservation, with best-effort rollback on failure. Only after conversation deletion succeeds does the plugin verify hashes and delete confirmed newly created files and empty directories. **Generated files are still untouched on failure, because artifact cleanup never starts before conversation deletion succeeds.**
  - **DSH 0.3**: verify the JSONL conversation directory's ownership, obtain and hold DSH's write ownership → rename the verified conversation directory into protective staging → attempt to remove archive, conversation-membership, and pin references inside the registry operation chain → attempt to release write ownership and delete that conversation directory from staging → only after deletion succeeded, verify hashes and delete the confirmed newly created files and empty directories. If the registry update fails, the plugin first attempts to restore workspace membership and archive order, tries to move the conversation directory back, and then releases write ownership. If restoring the registry state or moving the directory back fails, the error is reported as an incomplete rollback (`rolledBack: false` or rollback details where available). **In these failure paths the plugin does not begin generated-artifact cleanup.**
- If a conversation was successfully deleted but cleaning any tracked artifact—a newly created file or tracked directory—fails, the manifest is retained for retry and the uncleaned count and failed items are reported explicitly. The plugin never treats a workspace directory as conversation storage to delete; DSH 0.3's fallback path only moves and removes the verified single conversation-storage directory from its own staging area. Tracked-artifact cleanup still uses only `unlink` on confirmed regular files and `rmdir` on empty newly created directories, and never recursively deletes a workspace.
- The plugin registers an authenticated DSH Connection RPC channel `/dsh-recycle-bin` (`list`, `restore`, `inspect`, `delete`), one left-sidebar entry, and one main panel. It listens to `tools/pre-execute` to obtain baselines, `agent/turn-stopping` / `agent/disposed` to record newly created files, and `workspace/session-deleted` to prune orphaned tracking manifests when conversations are deleted outside the recycle bin; it does not modify model messages, the tool list, or presets.
- On DSH 0.4, version `1.3.x` still sweeps plugin staging directories left behind by older versions or unexpected conditions; on DSH 0.3, that sweep is also the retry path after a failed staging deletion. The sweep checks only known conversation-storage roots and the plugin-specific hidden directories named `.…-dsh-recycle-bin-staging` under `DSH_HOME`, and never touches a workspace or other data.

## Compatibility

| Plugin version | DSH version | Status |
| --- | --- | --- |
| `1.4.1` | `0.4.1-alpha.2` (`alpha`) | ✅ Verified: active Host and Client entries, the sidebar entry opens the Recycle bin panel and renders its empty state in the live desktop window, 46 unit/Client/manifest tests pass, and the Host/Client contracts used by the plugin still exist; the same runtime passed the public `workspaceRegistry.deleteSession()` path, 36 real-DSH service integration assertions, and 33 stock-Web UI assertions on `0.4.0-rc.1` |
| `1.4.1` | `0.4.0-alpha.3` | ✅ Compatible (`deleteSession()` / `reserveDeletion()` capability detection); `1.3.6` passed 36 real-DSH service integration and 33 stock-Web UI assertions, and CI re-runs the service suite |
| `1.4.1` | `0.3.0-rc.5` | ✅ Compatible (guarded JSONL staging fallback preserved); 36 real-DSH service integration and 34 stock-Web UI assertions passed on `1.3.5`–`1.3.6`, and CI re-runs the service suite |
| `1.4.x` / `1.3.x` declared range | `^0.3.0-rc.4 \|\| ^0.4.0-alpha.1` | Tested through `0.4.1-alpha.2`; earlier `0.3.0-rc.4`, `0.3.0-rc.5`, `0.4.0-alpha.1`, `0.4.0-alpha.2`, `0.4.0-alpha.3`, `0.4.0-rc.1`, and `0.4.1-alpha.1` also passed (see `CHANGELOG.md`). Other prereleases in the range and future stable releases were not individually tested; DSH prerelease APIs may still change |
| `1.2.x` | `0.4.0-alpha.1` | Older version; real desktop Host activation, tracking tests, and real-DSH service integration verified |
| `1.1.x` | `0.4.0-alpha.1` | Older version; deletes conversation records only and does not clean artifacts |
| `1.0.x` | `0.3.0-rc.4` | Older version; does not support current DSH 0.4 |

**About “stable releases”:** as of the `1.4.1` release, there is no version of `@deepseek-ai/dsh` in the upstream npm registry without a prerelease suffix; `latest` and `next` point to `0.4.0-rc.2`, and `alpha` points to `0.4.1-alpha.2`. This documentation verifies the channel releases named above and cannot claim to have tested a stable release that does not yet exist. The declared SemVer range covers later stable releases on the same version lines, but compatibility tests must be rerun once they are actually published.

Version `1.4.0` resolves workspace directories through `workspace.path` on DSH 0.3 and `workspaceRegistry.environments.mainDirectory()` on DSH 0.4; storage deletion prefers `workspaceRegistry.deleteSession()` on DSH `0.4.0-rc.1+`, falls back to `sessionPersistence.reserveDeletion()` on earlier 0.4 prereleases, and uses the verified staging fallback on DSH 0.3. Sidebar synchronization uses DSH 0.4's public client service `sessions.refresh()` as an optional capability. On DSH `0.4.0-rc.1+`, registry updates no longer depend on private workspace-registry internals; releasing an already-resident idle Agent before deletion still checks AgentLoop's per-conversation lifecycle effect and fails conservatively if unavailable. File tracking uses `tools/pre-execute`, `agent/turn-stopping`, `agent/disposed`, `workspace/session-deleted`, and working-directory queries. After an upgrade, verify first in an isolated workspace; if deletion is unavailable after an upgrade, use **Restore** first and do not manually delete DSH storage files.

## Verification and screenshots

Verification records for the runtime behavior are in [`docs/verification.md`](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/docs/verification.md), and synthetic interface screenshots are in [`docs/screenshots/`](https://github.com/ScienceOE/dsh-recycle-bin/tree/main/docs/screenshots). Verification covers:

- Unit tests, Client behavior tests, and fault injection (`1.4.0`: **46 tests** in total, up from 43 tests in `1.3.6`): Host and tracking suites cover conversation isolation, permission and capability checks, public `workspaceRegistry.deleteSession()` cascade deletion and error mapping, bounded `listArchived` concurrency, external `workspace/session-deleted` orphan-manifest pruning, `reserveDeletion()` rollback, attribution of newly created files and empty directories, updates by the same Agent across turns, preservation after later user edits, manifests across instance restarts, confirmation tokens invalidated by preview changes, retries after deletion failures, scan-limit gaps, Host-listener attribution, and the DSH 0.3 staging fallback's token confirmation, write-ownership contention rejection, registry-failure recovery, and path-ownership rejection. Seven Client tests cover refreshing only after the delete RPC commits, retaining the successful deletion when a refresh rejects or throws synchronously, safe skipping on 0.3 with no service or no `refresh`, no refresh after a failed deletion, still refreshing the sidebar when the panel unmounts while waiting for deletion, and non-contradictory dialog copy across untracked, tracked-empty, directory-only, and file-bearing previews. Manifest and documentation-contract tests verify package exports, bilingual completeness and structure, code fences and JSON, table shapes, local and packaged link targets, and heading anchors.
- Real-service integration tests: separate isolated Web Hosts are started on real DSH `0.3.0-rc.5`, `0.4.0-alpha.3`, and `0.4.0-rc.1` with temporary `DSH_HOME` directories, mounting the real `workspaceRegistry` and JSONL `sessionPersistence`; the plugin's actual `createRecycleBinService()` and persistent tracker create synthetic HTML/CSS, archive, preview, verify an incorrect token, and confirm deletion. **All 36 assertions pass on each version**, and each run asserts that only the target conversation storage and tracked newly created artifacts disappear while the original source files and sibling conversations remain. The same suites previously passed on `0.3.0-rc.4`, `0.4.0-alpha.1`, and `0.4.0-alpha.2` with the identical runtime. **The tests never read or write the real `~/.dsh`.**
- Real interface and Host: the npm-packed `1.3.1` artifact was installed into fresh isolated DSH `0.4.0-alpha.1` and `0.3.0-rc.4` profiles; baseline `1.3.0` reproduced the stale “Ungrouped” row on 0.4, while `1.3.1` needed no reload or restart, left no ghost row, and preserved the workspace and sibling. The 0.4 run passed 14 UI assertions and the 0.3 run passed 13; `1.3.0` also verified linked cleanup on `0.3.0-rc.4` (cancel preserved four new files and both tracked directories; confirm removed the files and then the emptied directories, preserving modified and pre-existing files). For `1.3.5`, the unchanged runtime was exercised through the stock Web UI on DSH `0.3.0-rc.5` and `0.4.0-alpha.2`: **34 assertions passed on each**, covering linked cleanup of tracked HTML/CSS/SVG, removal of the emptied new directory, byte-identical preservation of a pre-existing page, record-only deletion of an untracked session, no stale “Ungrouped” row, no reload or navigation, a live Host, and no page errors or console errors or warnings. For `1.3.6`, the same runtime passed the stock-Web regression on DSH `0.4.0-alpha.3` and `0.4.0-rc.1`: **33 stock-Web UI assertions passed on each** with the same coverage. Reports: [cold-delete baseline](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/verification/cold-delete-refresh-report.json), [DSH 0.3.0-rc.5 UI](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/verification/dsh-0.3.0-rc.5-ui-report.json), [DSH 0.4.0-alpha.2 UI](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/verification/dsh-0.4.0-alpha.2-ui-report.json), [DSH 0.4.0-alpha.3 UI](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/verification/dsh-0.4.0-alpha.3-ui-report.json), and [DSH 0.4.0-rc.1 UI](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/verification/dsh-0.4.0-rc.1-ui-report.json); synthetic fixture details are in [`docs/verification.md`](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/docs/verification.md), and CI now tests all three current pinned releases on Ubuntu and Windows.

## Development and testing

Requires Node.js `^24.22.3 || >=26.13.1` (all tested DSH versions have the same requirement).

```powershell
npm test                         # unit, Client behavior, and package manifest tests
npm run check                    # syntax checks + all tests
npm run test:integration         # real DSH integration; uses dsh on PATH, or DSH_BIN as an executable or lib/bin.js entry point
npm pack --dry-run               # inspect the npm package contents (runs check first)
```

If the required DSH CLI is not installed locally, you can install the three pinned current releases in sequence in the repository directory and run the integration tests for each (`--no-save --package-lock=false` does not write to the package manifest or lockfile):

```powershell
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.3.0-rc.5
npm run test:integration
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-alpha.3
npm run test:integration
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-rc.1
npm run test:integration
```

You can also leave your local installation untouched and point `DSH_BIN` directly at another DSH's `lib/bin.js` or executable. CI uses the three-release matrix of `0.3.0-rc.5`, `0.4.0-alpha.3`, and `0.4.0-rc.1`; `0.3.0-rc.4`, `0.4.0-alpha.1`, and `0.4.0-alpha.2` passed the same suites on the identical runtime, while other versions in the declared range were not individually tested.

The old pure-mock filesystem demonstration can still be reproduced with `node verification/isolation-demo.mjs run`; it only operates on the synthetic fixture under `verification/demo/`, which is ignored by `.gitignore`.

Contributions are welcome; please read [CONTRIBUTING.md](CONTRIBUTING.md) first. Report security issues privately as described in [SECURITY.md](SECURITY.md), and do not include real conversation contents or exploit details in a public issue.

See [CHANGELOG.md](CHANGELOG.md) for version changes.

## License

[MITNC-1.1](LICENSE) © 2026 ScienceOE. DeepSeek Harness and DeepSeek are trademarks of their respective owners; this is an independent community plugin, not an official DeepSeek product.
