import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFile(path.join(root, relative), 'utf8');

test('package metadata is ready for a public MIT release', async () => {
  const manifest = JSON.parse(await read('package.json'));
  assert.equal(manifest.name, '@jingwei12/dsh-recycle-bin');
  assert.equal(manifest.version, '1.3.2');
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.private, undefined);
  assert.equal(manifest.publishConfig?.access, 'public');
  assert.equal(manifest.engines?.dsh, '^0.3.0-rc.4 || ^0.4.0-alpha.1');
  assert.equal(manifest.repository?.url, 'git+https://github.com/ScienceOE/dsh-recycle-bin.git');
  assert.ok(manifest.files.includes('tracking.js'));
  assert.ok(manifest.files.includes('docs/README.zh-CN.md'));

  const license = await read('LICENSE');
  assert.match(license, /^MIT License|^Copyright \(c\) 2026 ScienceOE/);
  assert.match(license, /Permission is hereby granted, free of charge/);
  assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/);
  assert.doesNotMatch(license, /All rights reserved|private and proprietary/i);
});

test('bundle patch, Client module, and README language split use the published package layout', async () => {
  const manifest = JSON.parse(await read('package.json'));
  const patch = await read(manifest.dsh.bundle.patch);
  const client = await read('client.js');
  // Checkout line endings may be LF or CRLF depending on the platform.
  const rootReadme = (await read('README.md')).replaceAll('\r\n', '\n');
  const chineseReadme = (await read('docs/README.zh-CN.md')).replaceAll('\r\n', '\n');
  assert.match(patch, new RegExp(`name:\\s*['"]${manifest.name.replace('/', '\\/')}['"]`));
  assert.match(client, new RegExp(`id:\\s*['"]${manifest.name.replace('/', '\\/')}['"]`));
  assert.doesNotMatch(patch, /@local\//);
  assert.doesNotMatch(client, /@local\//);
  assert.match(rootReadme, /^# Recycle bin \(DSH plugin\)\n/);
  assert.match(rootReadme, /\[简体中文\]\(https:\/\/github\.com\/ScienceOE\/dsh-recycle-bin\/blob\/main\/docs\/README\.zh-CN\.md\)/);
  const withoutLanguageLink = rootReadme.replace(/\[简体中文\]\([^)]*\)/g, '');
  assert.doesNotMatch(withoutLanguageLink, /[\u3400-\u9fff]/, 'the GitHub/npm root README should be English apart from its language selector');
  assert.match(chineseReadme, /^# 回收站（DSH 插件）\n/);
  assert.match(chineseReadme, /\[English\]\(https:\/\/github\.com\/ScienceOE\/dsh-recycle-bin\/blob\/main\/README\.md\)/);
  assert.match(chineseReadme, /[\u3400-\u9fff]/, 'the dedicated Chinese page must keep the full Chinese guide');
});
