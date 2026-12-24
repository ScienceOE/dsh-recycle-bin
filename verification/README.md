# Verification assets

Current release evidence lives in [`docs/verification.md`](../docs/verification.md) and [`docs/screenshots/`](../docs/screenshots/):

- real-DSH `0.3.0-rc.4` integration report (`real-dsh-0.3.0-rc.4-report.json`, 36 assertions, guarded staging with write ownership)
- real-DSH `0.4.0-alpha.1` integration report (`real-dsh-0.4.0-alpha.1-report.json`, 36 assertions, backend deletion reservation)
- synthetic stock-Web screenshots from 1.2.0 on DSH 0.4.0-alpha.1; 1.3.0's DSH 0.3.0-rc.4 end-to-end UI measurements are recorded in the verification document
- current delete-safety verification board and its HTML source

## Reproduce

```powershell
npm run check
npm run test:integration
```

The integration runner selects a local devDependency first, otherwise `dsh` on `PATH`, or `DSH_BIN`. `DSH_BIN` may point to an executable, a launcher, or a JavaScript entry such as `lib/bin.js`. Install each DSH version separately for the two suites:

```powershell
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.3.0-rc.4
$env:DSH_RB_REPORT_COPY = "$PWD\verification\real-dsh-0.3.0-rc.4-report.json"
npm run test:integration
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-alpha.1
$env:DSH_RB_REPORT_COPY = "$PWD\verification\real-dsh-0.4.0-alpha.1-report.json"
npm run test:integration
```

Each run creates and removes its own temporary `DSH_HOME`; never point tests at a real DSH home. At the time of 1.3.0, upstream had no non-prerelease stable DSH published: npm `latest` was 0.3.0-rc.4 and `alpha` was 0.4.0-alpha.1. CI runs both versions on Ubuntu and Windows.

## Legacy filesystem demo

`isolation-demo.mjs` is a pure synthetic filesystem demonstration using DSH 0.4-shaped in-memory adapters. It uses only `verification/demo/`, which is ignored by Git. Run:

```sh
node verification/isolation-demo.mjs run
```

The obsolete 1.0.0 manual-staging screenshots and Explorer captures were removed from the public tree. Real user screenshots remain ignored by `.gitignore` and must never be committed.
