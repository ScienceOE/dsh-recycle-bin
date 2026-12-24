# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `1.2.x` | ✅ |
| `1.1.x` | ✅ (records only; no generated-file cleanup) |
| `<= 1.0.x` | ❌ (DSH 0.3 only) |

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** form in the Security tab of `https://github.com/ScienceOE/dsh-recycle-bin`. Do not open a public issue containing exploit steps, personal data, credentials, or real DSH session contents.

Include the plugin version, DSH version and operating system, affected storage backend, minimal reproduction using synthetic data, and the expected impact. Reports are handled on a best-effort basis; please allow time for a fix and coordinated disclosure.

## Security model

- This plugin can permanently delete **archived DSH session storage**, workspace references, and **recorded local files newly created by the Agent in observed working directories when they are still byte-identical to the tracked content**. It does not roll back pre-existing files, delete generated files changed later, remove project directories recursively, or delete DSH shared attachments, caches, child-subagent session records, or external side effects.
- Deletion is restricted to archived sessions without active work. The Host RPC channel is authenticated and registered through DSH's Connection service; the Client does not call filesystem APIs directly.
- Generated-file cleanup requires an `inspect` preview token bound to the candidate paths and SHA-256 hashes. Missing or stale confirmation is refused before the session backend is reserved. Files are rechecked immediately before `unlink`; directories are only removed with non-recursive `rmdir` when empty. A failed removal remains pending for verified retry. `tools/pre-execute`, `agent/turn-stopping`, and `agent/disposed` listeners only read workspace metadata and write the plugin's own manifest.
- Tracking starts when the updated Host observes a live turn. It cannot attribute files from untracked historical sessions, files outside observed working directories, or artifacts hidden by an incomplete scan. The preview surfaces untracked states and scan gaps. If a session backend or registry deletion fails, workspace files are not modified. If file cleanup fails after the session was deleted, the manifest and partial-result flags are kept until retry or operator review.
- Deletion is delegated to DSH's capability-gated `sessionPersistence.reserveDeletion()` API. On unsupported backends the operation is refused.
- The plugin currently uses two private DSH integration points for operations without a public alternative: workspace registry state/operation chain and the AgentLoop per-session lifecycle effect used to release an idle resident Agent. Both are capability-checked and fail closed. A DSH update can make deletion unavailable; restore remains available. Report suspected bypasses privately.
- Version 1.1.x retains a startup sweep for staging directories left by 1.0.0. It is not part of the current deletion path.

Never include real `~/.dsh` data, workspace paths, session identifiers, or access tokens in a report or screenshot.
