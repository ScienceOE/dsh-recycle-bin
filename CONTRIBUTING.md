# Contributing

Contributions, reproducible bug reports, and documentation improvements are welcome.

## Development setup

- Node.js `^24.22.3 || >=26.13.1`.
- DSH `0.4.0-alpha.1` is the tested host version.
- No runtime dependencies need to be installed for the unit tests.

Run the fast checks first:

```sh
npm run check
```

Run the real-service integration test when a DSH CLI is available on `PATH` or through `DSH_BIN`:

```sh
npm run test:integration
```

If DSH is not installed, install the pinned CLI locally without changing the package manifest:

```sh
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-alpha.1
npm run test:integration
```

The integration test creates its own temporary `DSH_HOME`, seeds synthetic sessions, workspaces, and newly generated HTML/CSS artifacts, calls the actual Host service and tracker against the real workspace registry and JSONL persistence backend, then deletes the entire temporary directory. Never point tests at your real `~/.dsh`.

## Pull requests

- Keep changes focused and explain the user-visible effect.
- Add or update tests for behavior changes. Deletion-related changes must cover failure rollback, isolation of sibling sessions/project files, preview confirmation, content revalidation, and pending retry for generated-file cleanup.
- Run `npm run check` and, for Host, storage, workspace, or lifecycle changes, `npm run test:integration`.
- If you change DSH API usage, update the compatibility table, `engines.dsh`, and `CHANGELOG.md`.
- Do not commit real screenshots, `.dsh` profiles, credentials, access tokens, or logs from a real DSH home.
- Use synthetic fixtures only. Confirm screenshots have no personal paths, names, or session contents.

## Commit messages

Conventional Commit-style subjects such as `fix:`, `feat:`, `docs:`, `test:`, and `ci:` are preferred. Keep the subject focused on the change.

## Release checklist

1. Confirm `npm run check`, `npm run test:integration`, and `npm pack --dry-run` pass.
2. Confirm CI is green on Ubuntu and Windows.
3. Confirm `LICENSE`, `README.md`, `CHANGELOG.md`, and `SECURITY.md` are included in the tarball.
4. Publish with npm provenance from a trusted environment (for example, a protected GitHub Actions release workflow): `npm publish --provenance --access public`.
5. Tag the exact released commit and publish GitHub release notes from `CHANGELOG.md`.
6. Install the published package into a clean DSH profile and exercise list, restore, and deletion with synthetic data.

Security reports must not be filed as public issues; follow [SECURITY.md](SECURITY.md). By contributing, you agree that your contributions are licensed under the MIT License in this repository.
