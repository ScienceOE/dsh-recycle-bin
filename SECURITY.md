# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `1.3.x` | ✅ (DSH 0.3.0-rc.4 and 0.4.0-alpha.1) |
| `1.2.x` | ✅ |
| `1.1.x` | ✅ (records only; no generated-file cleanup) |
| `<= 1.0.x` | ❌ (DSH 0.3 only, records only) |

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** form in the Security tab of `https://github.com/ScienceOE/dsh-recycle-bin`. Do not open a public issue containing exploit steps, personal data, credentials, or real DSH session contents.

Include the plugin version, DSH version and operating system, affected storage backend, minimal reproduction using synthetic data, and the expected impact. Reports are handled on a best-effort basis; please allow time for a fix and coordinated disclosure.

## Security model

- This plugin can permanently delete **archived DSH session storage**, workspace references, and **recorded local files newly created by the Agent in observed working directories when they are still byte-identical to the tracked content**. It does not roll back pre-existing files, delete generated files changed later, remove project directories recursively, or delete DSH shared attachments, caches, child-subagent session records, or external side effects.
- Deletion is restricted to archived sessions without active work. The Host RPC channel is authenticated and registered through DSH's Connection service; the Client does not call filesystem APIs directly.
- Starting in `1.3.1`, only after the authenticated deletion RPC returns success, the Client optionally asks DSH's public sessions service to refresh its authoritative list (`ctx.get('sessions').refresh()`). This adds no storage access or deletion step. A missing API is skipped and refresh failures are contained without changing the committed deletion result.
- Whenever the freshly computed cleanup plan contains candidate files or directories, generated-file cleanup requires an `inspect` preview token bound to those paths and SHA-256 hashes; missing or mismatched confirmation is refused before the session backend is reserved. If every candidate has disappeared or become retained so that no cleanup candidates remain, no artifact confirmation is needed and only the conversation is deleted. Files are rechecked immediately before `unlink`; directories are only removed with non-recursive `rmdir` when empty. A failed removal remains pending for verified retry. `tools/pre-execute`, `agent/turn-stopping`, and `agent/disposed` listeners only read workspace metadata and write the plugin's own manifest.
- Tracking starts when the updated Host observes a live turn. It cannot attribute files from untracked historical sessions, files outside observed working directories, or artifacts hidden by an incomplete scan. The preview surfaces untracked states and scan gaps. If a session backend or registry deletion fails, workspace files are not modified. If file cleanup fails after the session was deleted, the manifest and partial-result flags are kept until retry or operator review.
- On DSH 0.4, deletion is delegated to DSH's capability-gated `sessionPersistence.reserveDeletion()` API. On unsupported backends the operation is refused.
- On DSH 0.3.0-rc.4 the JSONL backend has no native deletion API. After archive/activity checks, confirmation-token verification, and releasing an idle resident Agent, the plugin accepts only a JSONL snapshot whose exact encoded-session folder name matches and is a non-symlink directory. It first acquires DSH's own cross-process write ownership through `persistence.open(sessionId, 'write')`; if another writer already owns the session, deletion is refused as `session-live` without touching storage. While holding that ownership, it renames the single folder into plugin-owned hidden staging on the same volume and updates archive/membership/pin references through the registry operation chain. A registry update failure restores the folder and references before ownership is released; no generated file is deleted in that failure path. After a successful update the plugin releases ownership and removes the staged folder. If that removal fails, the hidden residue is reported and retried at startup from plugin-named staging directories under `DSH_HOME` and current persistence roots.
- The plugin currently uses two private DSH integration points for operations without a public alternative: workspace registry state/operation chain and the AgentLoop per-session lifecycle effect used to release an idle resident Agent. Both are capability-checked and fail closed. A DSH update can make deletion unavailable; restore remains available. Report suspected bypasses privately.
- Version 1.3.x uses the staging sweep as the retry path for its DSH 0.3 deletion protocol; under DSH 0.4 it only removes pre-1.1.0 leftovers. It matches dedicated hidden `-dsh-recycle-bin-staging` directories and never touches workspace content.

Never include real `~/.dsh` data, workspace paths, session identifiers, or access tokens in a report or screenshot.
