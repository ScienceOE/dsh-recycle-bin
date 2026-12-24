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
  assert.equal(manifest.version, '1.3.0');
  assert.equal(manifest.license, 'MIT');
  assert.equal(manifest.private, undefined);
  assert.equal(manifest.publishConfig?.access, 'public');
  assert.equal(manifest.engines?.dsh, '^0.3.0-rc.4 || ^0.4.0-alpha.1');
  assert.equal(manifest.repository?.url, 'git+https://github.com/ScienceOE/dsh-recycle-bin.git');
  assert.ok(manifest.files.includes('tracking.js'));

  const license = await read('LICENSE');
  assert.match(license, /^MIT License|^Copyright \(c\) 2026 ScienceOE/);
  assert.match(license, /Permission is hereby granted, free of charge/);
  assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/);
  assert.doesNotMatch(license, /All rights reserved|private and proprietary/i);
});

test('bundle patch and Client module use the published package name', async () => {
  const manifest = JSON.parse(await read('package.json'));
  const patch = await read(manifest.dsh.bundle.patch);
  const client = await read('client.js');
  assert.match(patch, new RegExp(`name:\\s*['"]${manifest.name.replace('/', '\\/')}['"]`));
  assert.match(client, new RegExp(`id:\\s*['"]${manifest.name.replace('/', '\\/')}['"]`));
  assert.doesNotMatch(patch, /@local\//);
  assert.doesNotMatch(client, /@local\//);
});
