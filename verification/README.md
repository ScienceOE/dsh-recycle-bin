# Verification assets

Current release evidence lives in [`docs/verification.md`](../docs/verification.md) and [`docs/screenshots/`](../docs/screenshots/):

- real-DSH 0.4 integration report (`latest-real-dsh-report.json`)
- synthetic UI screenshots of the running plugin
- current delete-safety verification board and its HTML source

## Reproduce

```sh
npm run check
npm run test:integration
```

The integration runner needs a DSH 0.4 CLI on `PATH`, through `DSH_BIN`, or installed locally with `npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-alpha.1`. It creates and removes its own temporary `DSH_HOME`; never point it at a real DSH home.

## Legacy filesystem demo

`isolation-demo.mjs` is a pure synthetic filesystem demonstration for the current Host service with DSH 0.4-shaped in-memory adapters. It uses only `verification/demo/`, which is ignored by Git. Run:

```sh
node verification/isolation-demo.mjs run
```

The obsolete 1.0.0 manual-staging screenshots and Explorer captures were removed from the public tree. Real user screenshots remain ignored by `.gitignore` and must never be committed.
