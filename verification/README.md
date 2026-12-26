# Verification assets

Current runtime evidence (introduced and verified in `1.3.1`, and unchanged through the documentation and compatibility releases `1.3.2`–`1.3.6`) lives in [`docs/verification.md`](../docs/verification.md) and [`docs/screenshots/`](../docs/screenshots/):

- **new in `1.3.6`**: real-DSH `0.4.0-alpha.3` and `0.4.0-rc.1` integration reports (`real-dsh-0.4.0-alpha.3-report.json`, `real-dsh-0.4.0-rc.1-report.json`; 36 assertions each) and sanitized stock-Web UI reports (`dsh-0.4.0-alpha.3-ui-report.json`, `dsh-0.4.0-rc.1-ui-report.json`; 33 assertions each); `0.3.0-rc.5` remains `latest` and passed the earlier 36/34 checks
- **new in `1.3.5`**: real-DSH `0.3.0-rc.5` and `0.4.0-alpha.2` integration reports (`real-dsh-0.3.0-rc.5-report.json`, `real-dsh-0.4.0-alpha.2-report.json`; 36 assertions each) and sanitized stock-Web UI reports (`dsh-0.3.0-rc.5-ui-report.json`, `dsh-0.4.0-alpha.2-ui-report.json`; 34 assertions each)
- **earlier history**: the following `1.3.1` and `1.3.0` evidence remains for `0.3.0-rc.4` and `0.4.0-alpha.1`; the runtime code is identical
- cold-deletion sidebar refresh report (`cold-delete-refresh-report.json`): isolated real-DSH `0.4.0-alpha.1` baseline `1.3.0` vs packed `1.3.1`, plus the `0.3.0-rc.4` UI deletion regression; all sessions/workspaces are synthetic and temporary homes are used
- the two matching stock-Web screenshots (`cold-delete-sidebar-before-1.3.0.png`, `cold-delete-sidebar-after-1.3.1.png`) and the refreshed delete-safety board
- `npm run check`: **43** passing tests, including six Client refresh behavior tests in `tests/client.test.mjs` and the bilingual documentation-contract test in `tests/manifest.test.mjs`
- real-DSH `0.3.0-rc.4` integration report (`real-dsh-0.3.0-rc.4-report.json`, 36 assertions, guarded staging with write ownership)
- real-DSH `0.4.0-alpha.1` integration report (`real-dsh-0.4.0-alpha.1-report.json`, 36 assertions, backend deletion reservation)
- synthetic stock-Web screenshots from 1.2.0 and the 1.3.0 tracked-file cleanup measurements retained as historical evidence
- current delete-safety verification board and its HTML source under `verification/report-src/`

## Reproduce

```powershell
npm run check
npm run test:integration
```

The integration runner selects a local devDependency first, otherwise `dsh` on `PATH`, or `DSH_BIN`. `DSH_BIN` may point to an executable, a launcher, or a JavaScript entry such as `lib/bin.js`. Install each DSH version separately for the two suites:

```powershell
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.3.0-rc.5
$env:DSH_RB_REPORT_COPY = "$PWD\verification\real-dsh-0.3.0-rc.5-report.json"
npm run test:integration
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-alpha.3
$env:DSH_RB_REPORT_COPY = "$PWD\verification\real-dsh-0.4.0-alpha.3-report.json"
npm run test:integration
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-rc.1
$env:DSH_RB_REPORT_COPY = "$PWD\verification\real-dsh-0.4.0-rc.1-report.json"
npm run test:integration
```

Each run creates and removes its own temporary `DSH_HOME`; never point tests at a real DSH home. At the time of 1.3.6, upstream still had no non-prerelease stable DSH published: npm `latest` was 0.3.0-rc.5, `alpha` was 0.4.0-alpha.3, and `next` was 0.4.0-rc.1. CI runs all three pinned releases on Ubuntu and Windows. Earlier evidence on 0.4.0-alpha.2, 0.4.0-alpha.1, and 0.3.0-rc.4 is retained. The UI acceptance used separate fresh temporary homes and headless Chrome driven by `playwright-core`; its harness is not a dependency of the published package.

## Legacy filesystem demo

`isolation-demo.mjs` is a pure synthetic filesystem demonstration using DSH 0.4-shaped in-memory adapters. It uses only `verification/demo/`, which is ignored by Git. Run:

```sh
node verification/isolation-demo.mjs run
```

The obsolete 1.0.0 manual-staging screenshots and Explorer captures were removed from the public tree. Real user screenshots remain ignored by `.gitignore` and must never be committed.
