# Recycle bin (DSH plugin)

**English** | [简体中文](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/docs/README.zh-CN.md)

[![CI](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml/badge.svg)](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A community plugin for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH) that adds a **Recycle bin** entry to the left sidebar for archived projects (DSH archives sessions).

Starting with `1.2.0`, permanently deleting a conversation also removes the **unmodified local workspace files newly created by the Agent in that conversation**.

Starting with `1.3.0`, one release supports both DSH `0.3.0-rc.4` (npm `latest` channel) and `0.4.0-alpha.1` (`alpha` channel) with the full new-file tracking, confirmation-token and cleanup behavior.

`1.3.1` is a Client synchronisation patch. After a permanent deletion is committed, the plugin asks DSH's public sessions service to refresh the sidebar list, so a cold archived conversation no longer lingers under “Ungrouped” in the already-open window. Deletion scope, confirmation and on-disk protocols are unchanged.

`1.3.2` is a documentation and packaging-only release: this English README is the primary entry shown on GitHub and npm, and the complete Simplified Chinese guide is maintained on its own page. Runtime behavior is unchanged from `1.3.1`.

![Recycle bin panel with synthetic archived projects in an isolated DSH instance](docs/screenshots/recycle-bin-panel.png)

> Screenshot from an isolated DSH `0.4.0-alpha.1` instance with synthetic data. It contains no real user sessions or paths.

## Features

- Lists archived items with title, owning workspace, main directory, creation time, and the number of recorded new files.
- Search across titles, workspaces, paths, and session IDs.
- **Restore** immediately unarchives an item and returns it to its recorded workspace position without touching session storage or recorded artifacts.
- **Delete forever** first reads a cleanup preview listing the Agent-created files that will be permanently deleted with the conversation. After confirmation it releases an idle resident Agent. DSH 0.4 removes the session through the persistence backend's locked deletion reservation. DSH 0.3's JSONL backend has no deletion API, so the plugin moves only the verified, session-owned JSONL folder into protected staging and removes it after the workspace registry update succeeds. Only after session deletion succeeds does it unlink previewed regular files whose SHA-256 still matches and remove recorded new directories only when empty.
- **Refresh the sidebar after commit (1.3.1+):** once the Host RPC reports a successful permanent deletion, the plugin calls DSH 0.4's public `ctx.get('sessions').refresh()` so the open window establishes the authoritative list without reload or restart. DSH 0.3 and environments without this optional API skip it safely. A refresh failure is logged and never reported as a failed deletion.
- **Conservative retention:** files present before the conversation started (even if the Agent edited them), generated files changed outside Agent turns, symbolic links, `.git/.hg/.svn` data, and files outside the observed working directories are preserved.

## Install

Requires **DSH `0.3.0-rc.4` or `0.4.0-alpha.1`** (`engines.dsh: ^0.3.0-rc.4 || ^0.4.0-alpha.1`); both are tested. At the time of the `1.3.2` release, upstream had not published a non-prerelease `@deepseek-ai/dsh`: npm `latest` points to `0.3.0-rc.4` and `alpha` points to `0.4.0-alpha.1`. Earlier DSH `0.2.x` releases are not supported. The SemVer range admits later stable releases on the same version lines, but those do not yet exist and must be retested when published.

Install `@jingwei12/dsh-recycle-bin` from DSH's plugin manager (or `install_bundle` with that package spec). For source installs, point the plugin manager at the absolute package directory or at an extracted `npm pack` tarball and enable row `dsh-recycle-bin`.

Upgrading does not retroactively discover files created by old conversations. Back up data you need to keep and read the cleanup scope before relying on this feature.

## Cleanup scope and safety

**Removed or cleaned:** the conversation's DSH session storage and workspace archive/membership/pin references; recorded local files newly created by the Agent in its observed working directories, but only when they are still regular files with the recorded bytes; recorded new directories that are empty afterwards; and the conversation's tracking manifest after complete cleanup.

**Preserved or outside this feature:** pre-existing files (including files edited by the Agent); generated files edited by you or another program outside Agent turns; files outside the observed working directories, on other hosts, or in temporary/system locations; symlinks; DSH attachment objects, caches and search indexes; independent child-subagent session records; and external effects such as Git commits/pushes, npm releases, deployments, messages, or installed global software. A content hash is not a secure erase guarantee and does not cover filesystem logs or backups.

The plugin records a baseline before the first local tool call of each Agent turn and compares new paths when that turn stops. Files from local subagents are attributed to the Agent tree's root conversation. Sessions that predate the active `1.2.0+` tracker have no reliable manifest and are shown as untracked. Scans stop at 50,000 entries per directory tree and report a tracking gap; a preview with gaps is not guaranteed complete. The preview shows absolute candidate paths, retained-file counts, and gaps. Its confirmation token binds those paths and hashes; a changed candidate set requires re-review, and each file is verified again immediately before unlink. Only `unlink` on confirmed regular files and `rmdir` on empty tracked directories is used; no recursive workspace deletion is performed. See the [Simplified Chinese guide](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/docs/README.zh-CN.md) for the complete Chinese contract and additional implementation details.

Tracking manifests live under `DSH_HOME/state/dsh-recycle-bin/sessions/` and store paths, hashes, metadata, and status flags, not file contents. Successful cleanup removes the manifest. Restoring a conversation keeps it; uninstalling the plugin does not remove existing manifests.

The plugin reads workspace directories through `workspace.path` on DSH 0.3 and `workspaceRegistry.environments.mainDirectory()` on DSH 0.4. On DSH 0.4 deletion uses `sessionPersistence.reserveDeletion()`. On DSH 0.3.0-rc.4 the JSONL backend has neither `capabilities()` nor a deletion API; after the archived, idle, released session's JSONL snapshot, exact encoded-session folder name, non-symlink directory type, and registry internals pass their checks, the plugin takes DSH's own cross-process write ownership through `persistence.open(sessionId, 'write')`. While holding it, the plugin renames that single session folder into plugin-owned hidden staging and updates archive/membership/pin references on the registry operation chain. A registry failure restores the folder and membership/archive order, releases ownership, and touches no generated files. After a successful registry update the plugin releases write ownership and removes the staged folder; failed staging removal is retried at startup by scanning `DSH_HOME` for the plugin's dedicated staging directories. Generated-file cleanup still uses only `unlink` on confirmed regular files and non-recursive `rmdir` on empty tracked directories.

**Sidebar state and projection-cache residue (1.3.1):** the sidebar refresh runs once only after the permanent-delete RPC returns `ok`, even if the recycle-bin panel unmounted while waiting. It is never sent after a failed RPC, and the plugin neither listens to private removal events nor edits another plugin's memory. A synchronously throwing or rejecting refresh is contained; it cannot turn a committed deletion into an error or submit a second deletion. If the optional capability is unavailable or the refresh request itself fails, the window may still show the stale row until its next reconnect, reload or restart. DSH 0.4's `session_projcache` is a separate DSH-managed store with no public eviction API in `0.4.0-alpha.1`; permanent deletion can leave small orphan projection-cache JSON files behind. They do not make the deleted conversation openable or recreate sidebar rows once the authoritative list is refreshed. This patch does not delete that cache directly; orphan eviction remains an upstream DSH lifecycle issue.

The plugin retains two explicitly capability-checked private integration points for operations DSH does not expose publicly: the workspace registry operation chain and the AgentLoop per-session lifecycle effect. If session deletion fails, **workspace files are not touched**. If the session is deleted but generated-file cleanup fails, the manifest stays pending and startup retries the cleanup. See [SECURITY.md](SECURITY.md) for private vulnerability reporting and [CHANGELOG.md](CHANGELOG.md) for version changes.

## Development

Requires Node.js `^24.22.3 || >=26.13.1` (both tested DSH versions have the same requirement).

```powershell
npm test                    # unit, client behavior, and package manifest tests
npm run check               # syntax checks + all tests
npm run test:integration    # real DSH services; uses dsh on PATH or DSH_BIN
npm pack --dry-run          # inspect the npm package contents (runs check first)
```

The suite has **42 tests**, including six Client refresh behavior tests and a package layout check. Real-service integration runs the same 36 assertions against DSH `0.3.0-rc.4` and `0.4.0-alpha.1`; see [CONTRIBUTING.md](CONTRIBUTING.md) for both-version setup. CI runs both versions on Ubuntu and Windows. Detailed evidence, screenshots, and upstream limits are recorded in [docs/verification.md](docs/verification.md), and release history is in [CHANGELOG.md](CHANGELOG.md).

Contributions are welcome; please read [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately as described in [SECURITY.md](SECURITY.md), without real session content or exploit details in a public issue.

## Documentation

- [English README](README.md) (this page, the default on GitHub and npm)
- [Chinese (Simplified) guide](https://github.com/ScienceOE/dsh-recycle-bin/blob/main/docs/README.zh-CN.md) — complete Chinese installation, scope, safety, compatibility, and development guide
- [Verification record and screenshots](docs/verification.md)
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## License

[MIT](LICENSE) © 2026 ScienceOE. DeepSeek Harness and DeepSeek are names of their respective owners; this is an independent community plugin, not an official DeepSeek product.
