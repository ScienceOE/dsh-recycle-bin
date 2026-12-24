# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `1.1.x` | ✅ |
| `<= 1.0.x` | ❌ (DSH 0.3 only) |

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** form in the Security tab of `https://github.com/ScienceOE/dsh-recycle-bin`. Do not open a public issue containing exploit steps, personal data, credentials, or real DSH session contents.

Include the plugin version, DSH version and operating system, affected storage backend, minimal reproduction using synthetic data, and the expected impact. Reports are handled on a best-effort basis; please allow time for a fix and coordinated disclosure.

## Security model

- This plugin can permanently delete **archived DSH session storage** and workspace references. It does not delete project directories, user files, other sessions, or shared attachments.
- Deletion is restricted to archived sessions without active work. The Host RPC channel is authenticated and registered through DSH's Connection service; the Client does not call filesystem APIs directly.
- Deletion is delegated to DSH's capability-gated `sessionPersistence.reserveDeletion()` API. On unsupported backends the operation is refused.
- The plugin currently uses two private DSH integration points for operations without a public alternative: workspace registry state/operation chain and the AgentLoop per-session lifecycle effect used to release an idle resident Agent. Both are capability-checked and fail closed. A DSH update can make deletion unavailable; restore remains available. Report suspected bypasses privately.
- Version 1.1.x retains a startup sweep for staging directories left by 1.0.0. It is not part of the current deletion path.

Never include real `~/.dsh` data, workspace paths, session identifiers, or access tokens in a report or screenshot.
