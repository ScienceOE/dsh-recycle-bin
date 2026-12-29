# Contributing

Contributions, reproducible bug reports, and documentation improvements are welcome.

## Development setup

- Node.js `^24.22.3 || >=26.13.1`.
- Tested DSH hosts are `0.3.0-rc.4` (npm `latest`) and `0.4.0-alpha.1` (`alpha`). At the time of the `1.3.1` release, upstream had no non-prerelease stable version.
- No runtime dependencies need to be installed for the unit tests.

Run the fast checks first:

```sh
npm run check
```

Run the real-service integration test when a DSH CLI is available on `PATH`, as a local devDependency, or through `DSH_BIN` (an executable, `.cmd` launcher, or JavaScript entry such as `lib/bin.js`):

```sh
npm run test:integration
```

If DSH is not installed, install each pinned CLI locally without changing the package manifest and run the suite for both:

```sh
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.3.0-rc.4
npm run test:integration
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-alpha.1
npm run test:integration
```

The same 36 assertions run against whichever DSH the runner selects. The integration test creates its own temporary `DSH_HOME`, seeds synthetic sessions, workspaces, and newly generated HTML/CSS artifacts, calls the actual Host service and tracker against the real workspace registry and JSONL persistence backend, then deletes the entire temporary directory. Never point tests at your real `~/.dsh`.

## Pull requests

- Keep changes focused and explain the user-visible effect.
- Add or update tests for behavior changes. Deletion-related changes must cover failure rollback, isolation of sibling sessions/project files, preview confirmation, content revalidation, and pending retry for generated-file cleanup.
- Run `npm run check` and, for Host, storage, workspace, or lifecycle changes, `npm run test:integration` against both supported DSH versions. Client changes should extend `tests/client.test.mjs`; it executes the real browser bundle with no browser or React installation needed. Use `DSH_BIN` to select a specific checkout or installed entry; CI runs a four-job Ubuntu/Windows × DSH 0.3/0.4 matrix.
- If you change DSH API usage, update the compatibility table, `engines.dsh`, and `CHANGELOG.md`.
- Do not commit real screenshots, `.dsh` profiles, credentials, access tokens, or logs from a real DSH home.
- Use synthetic fixtures only. Confirm screenshots have no personal paths, names, or session contents.

## Commit messages

Conventional Commit-style subjects such as `fix:`, `feat:`, `docs:`, `test:`, and `ci:` are preferred. Keep the subject focused on the change.

## Release checklist

1. Confirm `npm run check`, `npm run test:integration` against both DSH versions, and `npm pack --dry-run` pass.
2. Confirm CI is green on Ubuntu and Windows for both the DSH 0.3.0-rc.4 and 0.4.0-alpha.1 matrix entries.
3. Confirm `LICENSE`, `README.md`, `docs/README.zh-CN.md`, `CHANGELOG.md`, and `SECURITY.md` are included in the tarball.
4. Publish with npm provenance from a trusted environment (for example, a protected GitHub Actions release workflow): `npm publish --provenance --access public`.
5. Tag the exact released commit and publish GitHub release notes from `CHANGELOG.md`.
6. Install the published package into a clean DSH profile and exercise list, restore, and deletion with synthetic data.

Security reports must not be filed as public issues; follow [SECURITY.md](SECURITY.md). By contributing, you agree that your contributions are licensed under the MITNC-1.1 License in this repository.
