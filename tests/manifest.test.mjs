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
  assert.equal(manifest.version, '1.3.3');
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

  // The English root is the primary guide, not a summary: it must keep the
  // same complete outline and Markdown structure as the Chinese counterpart.
  assert.deepEqual(rootReadme.match(/^#{1,3} .+$/gm), [
    '# Recycle bin (DSH plugin)',
    '## Features',
    '## Install',
    '### Install from npm',
    '### Install from source or an offline package',
    '## Usage',
    '### An example',
    '## Cleanup scope (important)',
    '### What gets cleaned',
    '### What is not cleaned or undone',
    '### When tracking starts',
    '## Safety boundaries and known limitations',
    '## Compatibility',
    '## Verification and screenshots',
    '## Development and testing',
    '## License',
  ]);
  assert.deepEqual(chineseReadme.match(/^#{1,3} .+$/gm), [
    '# 回收站（DSH 插件）',
    '## 功能',
    '## 安装',
    '### 从 npm 安装',
    '### 从源码或离线包安装',
    '## 使用',
    '### 一个例子',
    '## 删除范围（重要）',
    '### 会清理什么',
    '### 不会清理或撤销什么',
    '### 追踪从何时开始',
    '## 安全边界与已知限制',
    '## 兼容性',
    '## 验证与截图',
    '## 开发与测试',
    '## 许可证',
  ]);
  const structure = (text) => {
    const lines = text.split('\n');
    return {
      headings: lines.filter(line => /^#{2,3} /.test(line)).length,
      fencedCodeMarkers: lines.filter(line => line.startsWith('```')).length,
      images: lines.filter(line => line.startsWith('![')).length,
      tableRows: lines.filter(line => line.startsWith('|')).length,
      blockquotes: lines.filter(line => line.startsWith('> ')).length,
      topLevelBullets: lines.filter(line => line.startsWith('- ')).length,
      nestedBullets: lines.filter(line => line.startsWith('  - ')).length,
      topLevelOrderedItems: lines.filter(line => /^\d+\. /.test(line)).length,
      markdownLinks: (text.match(/\]\(/g) || []).length,
    };
  };
  assert.deepEqual(structure(rootReadme), structure(chineseReadme), 'English and Chinese guides must keep the same complete structure');
  assert.ok(rootReadme.trim().split(/\s+/).length > 3000, 'English README must remain a full guide rather than a condensed summary');
});
