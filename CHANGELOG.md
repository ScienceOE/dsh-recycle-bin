# Changelog

All notable changes to this project are documented here. The project follows
[Semantic Versioning](https://semver.org/) and [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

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
