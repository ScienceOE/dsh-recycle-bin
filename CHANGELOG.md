# Changelog

All notable changes to this project are documented here. The project follows
[Semantic Versioning](https://semver.org/) and [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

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
