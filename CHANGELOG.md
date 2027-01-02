# Changelog

All notable changes to this project are documented here. The project follows
[Semantic Versioning](https://semver.org/) and [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.4.1] - 2027-01-02

### Compatibility verification

- Verified against DSH `0.4.1-alpha.2` (Windows x64, `desktop` profile): no runtime changes were needed. The existing `engines.dsh` range (`^0.3.0-rc.4 || ^0.4.0-alpha.1`) already accepts `0.4.1-alpha.2`. In the live desktop window the sidebar entry opened the Recycle bin panel and rendered its empty state; `npm test` passed 46/46.
- Confirmed on `0.4.1-alpha.2` that the Host contracts used by the plugin still exist: `tools/pre-execute`, `agent/turn-stopping`, `agent/disposed`, `workspace/session-deleted`, `workspace/session-activity`, `sessionQuery.readTitleSnapshots()`, `sessionPersistence.list()`, `agents.resume()`, and `workspaceRegistry.environments.mainDirectory()`; the Client contracts `connection.rpc.call()`, `sessions.refresh()`, and the `main` / `sidebar.panellist` slots are also still present. The plugin does not write `fiber.inject`, the Cordis change listed for this build.
- Restored the committed `verification/` reports and `docs/screenshots/` images that were missing from the working tree, so the README link contract test passes again.
- Verified against DSH `0.4.1-alpha.1` (Windows x64, `desktop` profile): no runtime changes were needed. The existing `engines.dsh` range (`^0.3.0-rc.4 || ^0.4.0-alpha.1`) already accepts `0.4.1-alpha.1`.
- Confirmed the Host contracts used by the plugin still exist with matching signatures: `workspaceRegistry.deleteSession()`, `unarchiveSession()`, `archivedSessionIds`, `environments.mainDirectory()`, `connection.rpc.handle()`, `sessionPersistence.list()`, `sessionQuery.readTitleSnapshots()`, `agents.get()`, `subagents.rootOf()`, and the `tools/pre-execute`, `agent/turn-stopping`, `agent/disposed`, `workspace/session-deleted` events.
- Confirmed the Client contracts still exist: `connection.rpc.call()`, `layout.selectPanel()`, `sessions.refresh()` (still declared by the Session Controller client service), and the `main` / `sidebar.panellist` slots.

## [1.4.0] - 2026-12-28

### Added

- Adopted DSH `0.4.0-rc.1+`'s public `workspaceRegistry.deleteSession(sessionId)` API when present (`deletionMode === 'registry'`). Permanent deletion on DSH `0.4.0-rc.1+` no longer requires private workspace-registry internals (`enqueueOperation`, `requireState`, `setState`), automatically cascade-deletes subagent and side-conversation storage while preserving ordinary forks and rewinds, and announces `workspace/session-deleted`. Earlier DSH `0.4-alpha` builds continue to use `sessionPersistence.reserveDeletion()`, and DSH `0.3.x` continues to use the guarded JSONL staging fallback.
- Subscribed `GeneratedArtifactTracker` to `workspace/session-deleted` so tracking manifests for conversations deleted outside the recycle bin (and cascaded child sessions) are pruned automatically without touching workspace files, while an in-flight recycle-bin cleanup mark (`markCleaning`) and pending-retry manifests stay protected.
- Bounded concurrent `workspace/session-activity` waterfall checks in `listArchived` (`DEFAULT_LIST_CONCURRENCY = 12`) to prevent burst I/O on large archive sets.

### Fixed

- Fixed contradictory confirmation-dialog copy when permanently deleting an untracked conversation (`tracked === false`): the warning box now renders `confirmRecordsOnly` instead of falling through to `confirmBody` (“The local files the Agent newly created and listed below will also be permanently deleted:”) above `confirmUntracked`.
- Added `./package.json` to `package.json#exports` for manifest fallback compatibility and aligned `dsh.client.inject` with all runtime Client services (`@deepseek-ai/dsh-client-locale` and `@deepseek-ai/dsh-client-ui-renderer` alongside connection, layout, and sidebar).

### Tests

- Expanded `npm run check` from 43 to **46** tests: added a Client test covering all four confirmation-dialog preview states (`untracked`, `tracked-empty`, `directory-only`, `file-bearing`), two Host tests for public `workspaceRegistry.deleteSession` cascade deletion, mid-flight event safety, error mapping, and bounded listing concurrency, plus `workspace/session-deleted` listener assertions in `tests/tracking.test.mjs` and manifest export/client-inject assertions in `tests/manifest.test.mjs`.

## [1.3.6] - 2026-12-27

### Compatibility verification

- DSH subsequently promoted `0.4.0-alpha.3` to `alpha` and published `0.4.0-rc.1` to `next`; `latest` remains `0.3.0-rc.5`. The unchanged plugin runtime was tested against both new channel releases: **36 real-DSH service integration assertions and 33 stock-Web UI assertions passed on each**, in addition to the earlier verification of `0.3.0-rc.5`, `0.4.0-alpha.2`, `0.4.0-alpha.1`, and `0.3.0-rc.4`.
- The stock-Web regression on `0.4.0-alpha.3` and `0.4.0-rc.1` again confirmed tracked HTML/CSS/SVG cleanup and emptied-directory removal, byte-identical preservation of a pre-existing page, record-only deletion of an untracked session, no stale “Ungrouped” row, no page reload or navigation, a live Host, and no browser page errors or console errors or warnings.
- Updated both READMEs to list all three current releases (`latest`, `alpha`, `next`) at the top and in the compatibility/installation/verification/development sections. CI now pins `0.3.0-rc.5`, `0.4.0-alpha.3`, and `0.4.0-rc.1` across Ubuntu and Windows. `engines.dsh` and runtime files remain unchanged from `1.3.1` through `1.3.6`.
- Saved sanitized verification reports for the two new channel releases under `verification/`. This is a documentation, CI, and package-metadata patch; it contains no runtime changes. The previous `1.3.5` publication was separately verified against its npm tarball and registry README before this release.

## [1.3.5] - 2026-12-26

### Compatibility verification

- Verified the unchanged runtime against the newly published DSH `0.3.0-rc.5` (new `latest`) and `0.4.0-alpha.2` (new `alpha`). Each passed **36 real-DSH service integration assertions** and **34 stock-Web UI assertions** in isolated profiles: tracked HTML/CSS/SVG cleanup, emptied-directory removal, byte-identical preservation of a pre-existing page, record-only deletion of an untracked session, no stale “Ungrouped” row, no reload or navigation, a live Host, and no browser errors or warnings.
- Updated the CI matrix to pin `0.3.0-rc.5` and `0.4.0-alpha.2`. The declared `engines.dsh` range remains `^0.3.0-rc.4 || ^0.4.0-alpha.1`; runtime files and locale/bundle configuration are unchanged from `1.3.1` through `1.3.5`.
- Moved the current tested-DSH notice to the very top of both README files, updated install, compatibility, verification, and development guidance, and saved sanitized stock-Web reports under `verification/`. Earlier `0.3.0-rc.4` and `0.4.0-alpha.1` evidence is retained as historical validation of the identical runtime.

## [1.3.4] - 2026-12-24

### Documentation accuracy

- Audited both language guides against the implementation and corrected earlier statements that were stronger than the code. Tracking gaps are recorded only within turns the plugin actually observed, when a baseline or turn-end scan exceeds the configured entry limit or a directory cannot be read or scanned; completely unobserved periods do not reliably create a gap and are not reconstructed.
- Clarified that confirmation tokens are deterministic digests of a preview plan with no time-based TTL. Whenever the freshly computed plan still contains files or directories to remove, a missing or mismatched token requires re-review. If every previewed candidate has disappeared or become retained so none remain, artifact confirmation is no longer required, the old token is not compared, and only the conversation is deleted.
- Described manifest metadata accurately: paths, sizes, timestamps, content hashes, filesystem identity fields, observed roots, turn attribution, retention reasons, completed turns, and retained, pending-retry, or gap status are stored; file contents are not.
- Replaced unconditional rollback wording with the actual best-effort behavior. DSH 0.4 membership/archive restoration and DSH 0.3 directory/reference restoration can partially fail and are reported as incomplete rollback; reservation/write-handle release failures are logged. In these failure paths tracked-artifact cleanup never starts, so generated files remain untouched.
- Distinguished tracked-artifact cleanup (`unlink` on confirmed regular files and `rmdir` on empty tracked directories) from DSH 0.3's separate verified staging cleanup, which uses recursive `fs.rm` only on the plugin's own staged conversation directory or sweep entries.
- Corrected the DSH 0.3 UI regression wording: cancelling kept four files awaiting deletion and two tracked new directories; the directories were removed only after becoming empty. The tracked-directory retry behavior on file or directory removal failures is also stated explicitly.
- Verification-record and screenshot links in both READMEs now use absolute GitHub URLs, so the npm-rendered README does not depend on `verification/` or a browsable directory being shipped in the tarball. Other relative documentation links point only to files included in the package. English phrasing was polished and spelling made consistently American (`synchronization`, `behavior`, `artifacts`).
- Updated the verification-board summary and its rendered screenshot to say that registry rollback is attempted and reported, that tracked-artifact cleanup never starts on those failure paths, and that a mismatched preview token is refused while the refreshed plan still has cleanup candidates, rather than expiring on a timer.

### Documentation tests and packaging

- Added a third test to `tests/manifest.test.mjs`, for **43 tests** total. The documentation-contract test checks relative link targets exist and are included in the npm package, repository `blob`/`tree` links resolve locally, heading anchors match GitHub-style slugs, every code fence is closed, the JSON block parses, PowerShell commands include both DSH versions, table rows have three columns with a valid separator, and key technical facts remain present in both languages.
- Package version is `1.3.4`. The GitHub-only `1.3.3` release was never published to npm because this accuracy audit completed first; runtime files (`index.js`, `client.js`, `tracking.js`, locale, bundle configuration) are unchanged from verified `1.3.1`.

## [1.3.3] - 2026-12-24

### Documentation

- Replaced the condensed English root README with a complete English counterpart to the Chinese guide. Both now follow the same section hierarchy and cover the same material: features, npm and offline installation, usage and a worked example, exactly what is and is not cleaned, when tracking starts, safety boundaries and known limitations, the full compatibility table and upstream prerelease caveat, verification and screenshots, development and testing, contribution guidance, and licensing.
- Preserved the same Markdown treatment alongside the prose: the overview screenshot and caption, JSON and PowerShell examples, compatibility table, nested deletion-flow steps, and the per-version lists of cleaned, preserved, and unsupported items. This is now a documentation-only `1.3.3` patch; runtime code remains identical to verified `1.3.1`.
- Updated version notes on both language pages and in the verification index for `1.3.3`.

### Tests

- Extended the existing package-layout test to guard the English primary guide as a full counterpart: the exact English heading outline is asserted, the English and Chinese pages must have equal counts of headings, fenced-code markers, images, table rows, blockquotes, top-level and nested bullets, ordered list items, and Markdown links, and the English guide must remain longer than 3,000 words. The suite still has 42 tests.

## [1.3.2] - 2026-12-24

### Documentation and packaging

- Made the root `README.md` an English-only primary entry for GitHub and npm. Moved the complete Simplified Chinese guide to its own page at `docs/README.zh-CN.md`, with language links at the top of both pages and corrected relative links for screenshots, verification records, contribution docs, and licenses.
- Included `docs/README.zh-CN.md` in the npm package and extended the existing package-layout test to guard the English-first root, the linked Chinese page, and the new packaged file. The suite remains at 42 tests.
- Updated documentation cross-references and the Chinese guide's version notes for `1.3.2`.

### Compatibility

- Documentation and packaging only: plugin runtime files (`index.js`, `client.js`, `tracking.js`, locale, and bundle configuration) and the verified `1.3.1` behavior are unchanged.

## [1.3.1] - 2026-12-24

### Fixed

- Permanent deletion of an archived cold session now refreshes DSH's Host-authoritative session list in the already-open window. On DSH `0.4.0-alpha.1`, deleting a cold session through the persistence reservation removes its logs without emitting `session/disposed`; the former client only removed its own recycle-bin row, so the sidebar could keep the stale summary under “Ungrouped” until reload or restart. The success path now calls the public optional `ctx.get('sessions').refresh()` once after the delete RPC returns `ok`, even if the recycle-bin panel unmounted while waiting.
- Refresh failures are non-fatal by design. A missing sessions service or `refresh` function (as on DSH `0.3.0-rc.4`) is skipped silently; a synchronous throw or rejected refresh Promise is logged and never changes the successful deletion result, retries deletion, or shows a deletion error. Failed delete RPCs do not trigger the refresh.

### Tests and compatibility

- Added six Client behavior tests in `tests/client.test.mjs`, driving the actual `client.js` module-loader bundle with a minimal React hook runtime: refresh exactly once only after RPC commit; rejected refresh remains non-fatal; synchronous throw remains non-fatal; 0.3-style missing API variants skip safely; failed delete does not refresh; unmount during a pending committed delete still refreshes. `npm run check` now passes **42** tests.
- Real-service integration was rerun: **36/36** assertions against DSH `0.4.0-alpha.1` and **36/36** against DSH `0.3.0-rc.4`.
- Isolated stock Web UI acceptance with synthetic data, installing the packed candidate through the real plugin manager: on DSH 0.4 the pristine `1.3.0` reproduced the “Ungrouped” stale row after a successful delete, while `1.3.1` removed it without reload or Host restart; on DSH 0.3 permanent deletion still succeeded with no browser errors or warnings. See `verification/cold-delete-refresh-report.json` and `docs/verification.md`.

### Known limit

- DSH `0.4.0-alpha.1` exposes no public eviction API for its separate `session_projcache` store. This patch fixes the stale sidebar presentation and deliberately does not delete or rewrite that DSH-managed cache. Small orphan projection cache records may remain until upstream provides lifecycle handling; they do not make the deleted conversation openable or recreate rows after the authoritative list is refreshed.

## [1.3.0] - 2026-12-24

### Added

- Restored compatibility with DSH `0.3.0-rc.4` (the npm `latest` channel) while keeping DSH `0.4.0-alpha.1` support. Both versions retain new-file tracking, preview-token confirmation, byte-identical rechecks, and linked cleanup of only unmodified Agent-created files and emptied new directories.
- Runtime-selected session deletion protocol. DSH 0.4 keeps the persistence backend's `reserveDeletion()` path. DSH 0.3.0-rc.4's JSONL backend has no native deletion API, so the guarded staging fallback verifies the archived session's exact JSONL folder, holds DSH's own cross-process write ownership through `persistence.open(sessionId, 'write')`, renames only that folder under plugin-owned hidden staging, removes registry references on the operation chain, and restores the folder and references if that update fails. Generated files are still untouched until session deletion succeeds.
- DSH 0.3 staging cleanup retry from `DSH_HOME` even after the last stored session has left persistence; a separate storage-residue notification distinguishes a failed staging removal from failed generated-file cleanup.
- Six additional Host tests cover the DSH 0.3 path: byte-level isolation, generated-file confirmation and cleanup, registry-failure restoration, refusal of unsupported or mislocated snapshots, refusal when another DSH writer owns the session, and startup discovery of staging residue under `DSH_HOME` when no snapshots remain. A listener-wiring test covers baseline capture and root attribution. Real integration now runs the same 36 assertions against both DSH versions; CI runs both on Ubuntu and Windows.

### Changed

- `engines.dsh` is now `^0.3.0-rc.4 || ^0.4.0-alpha.1`; package version is `1.3.0`.
- Workspace directories resolve through `Workspace.path` on DSH 0.3 and `workspaceRegistry.environments.mainDirectory()` on DSH 0.4.
- `DSH_BIN` for the integration runner may now point to a JavaScript entry point (such as `lib/bin.js`) as well as a launcher. The runner reports the actual DSH version and the integration driver records its deletion protocol.
- Documentation states the upstream channel status accurately: no non-prerelease DSH was published when `1.3.0` shipped; `latest` is `0.3.0-rc.4` and `alpha` is `0.4.0-alpha.1`. Both are tested, and later stable releases on those SemVer lines remain to be retested when published.

## [1.2.0] - 2026-12-24

### Added

- New-file tracking for Agent conversations. The Host records a workspace baseline before each turn's first local tool call, attributes newly created regular files and directories to the root conversation (including outputs from its local subagents), and persists path/hash metadata under `DSH_HOME/state/dsh-recycle-bin`.
- Permanent deletion previews candidate files by absolute path, retained-file counts, and tracking gaps. A SHA-256 token binds the reviewed set; unconfirmed or stale previews cannot delete generated files. Candidate type and content are checked again immediately before removal.
- Linked cleanup runs only after DSH successfully deletes the conversation: unchanged new files are unlinked, tracked new directories are removed only when empty, and failed removals remain pending for a verified retry at plugin startup. Backend or registry deletion failures leave every workspace file untouched.
- English and Chinese UI for tracked-file counts, expanded delete confirmation, changed-generated-file retention, partial cleanup warnings, and cleanup results.
- Unit/fault-injection coverage for baseline isolation, per-turn hash refresh, edits outside turns, cross-instance manifests, subagent attribution, VCS/scope exclusions, scan-limit gaps, stale confirmations, and retry of failed removals. Real DSH 0.4 integration now creates synthetic HTML/CSS artifacts, verifies the preview token, and checks linked cleanup against real persistence and registry services.

### Changed

- Package version is `1.2.0`; `tracking.js` is included in the npm tarball and syntax-checked before tests.
- Restore remains non-destructive. Archive never deletes generated files. Cleanup does not roll back modified pre-existing files, DSH shared attachments/caches, child-subagent session storage, or external side effects; see README for the complete scope and coverage limits.

## [1.1.1] - 2026-12-24

### Fixed

- Align the npm package scope with the publishing account: the package is now `@jingwei12/dsh-recycle-bin`. Runtime behavior and the DSH 0.4 compatibility are unchanged.

## [1.1.0] - 2026-12-24

### Added

- Public repository metadata and MIT license (the npm publication scope was finalized in 1.1.1).
- Reproducible real-DSH integration test using an isolated temporary `DSH_HOME`, actual DSH 0.4 workspace registry, and actual JSONL session persistence.
- GitHub Actions CI on Ubuntu and Windows: unit tests, real-DSH integration test against pinned `@deepseek-ai/dsh@0.4.0-alpha.1`, and `npm pack --dry-run`.
- Installation, compatibility, security, contribution, and release-verification documentation.

### Changed

- Raised `engines.dsh` from `^0.3.0-rc.4` to `^0.4.0-alpha.1`; DSH 0.3.x is no longer supported.
- Workspace paths are resolved through `workspaceRegistry.environments.mainDirectory(defaultEnvironmentId)` because DSH 0.4 removed `Workspace.path`.
- Permanent deletion now uses `sessionPersistence.capabilities()` and `reserveDeletion()`. The backend owns the write lock, removal, and residue cleanup.
- Registry membership, archive order, and pinned state are restored if deletion fails; backend reservation failures are reported without touching storage.
- Updated synthetic verification assets to the DSH 0.4 flow and replaced user-specific historical graphical evidence with generated, sanitized verification boards.

### Removed

- Direct filesystem staging, ownership checks, recursive removal, and temporary UUID directory names from the deletion path.
- Obsolete 1.0.0 manual-staging screenshots and report sources from the public repository.

## [1.0.0] - 2026-12-23

### Added

- Initial private release for DSH `0.3.0-rc.4`.
- Archive listing, search, restore, confirmation dialog, and permanent deletion for JSONL session storage.
- Chinese and English UI plus isolated filesystem verification fixtures.
