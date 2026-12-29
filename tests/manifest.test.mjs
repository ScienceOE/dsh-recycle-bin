import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFile(path.join(root, relative), 'utf8');

test('package metadata is ready for a public MITNC-1.1 release', async () => {
  const manifest = JSON.parse(await read('package.json'));
  assert.equal(manifest.name, '@jingwei12/dsh-recycle-bin');
  assert.equal(manifest.version, '1.4.0');
  assert.equal(manifest.license, 'SEE LICENSE IN LICENSE');
  assert.equal(manifest.private, undefined);
  assert.equal(manifest.publishConfig?.access, 'public');
  assert.equal(manifest.engines?.dsh, '^0.3.0-rc.4 || ^0.4.0-alpha.1');
  assert.equal(manifest.repository?.url, 'git+https://github.com/ScienceOE/dsh-recycle-bin.git');
  assert.equal(manifest.exports?.['./package.json'], './package.json');
  assert.deepEqual(manifest.dsh?.client?.inject, [
    '@deepseek-ai/dsh-client-connection',
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-layout',
    '@deepseek-ai/dsh-client-ui-renderer',
    '@deepseek-ai/dsh-client-ui-sidebar',
  ]);
  assert.ok(manifest.files.includes('tracking.js'));
  assert.ok(manifest.files.includes('docs/README.zh-CN.md'));

  const license = await read('LICENSE');
  assert.match(license, /^MIT \+ No Capture License \(MITNC-1\.1\)\n/);
  assert.match(license, /^SPDX-License-Identifier: LicenseRef-MITNC-1\.1\n/m);
  assert.match(license, /Copyright \(c\) 2026 ScienceOE/);
  assert.match(license, /permission is hereby granted, free of charge/);
  assert.match(license, /THE WORK IS PROVIDED "AS IS"/);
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

test('README documentation contracts stay accurate, well-formed, and link only to existing or packaged targets', async () => {
  const manifest = JSON.parse(await read('package.json'));
  const docs = {
    'README.md': (await read('README.md')).replaceAll('\r\n', '\n'),
    'docs/README.zh-CN.md': (await read('docs/README.zh-CN.md')).replaceAll('\r\n', '\n'),
  };

  const escapeRegExp = part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isPackaged = (relative) => manifest.files.some((pattern) => {
    // npm always includes the package manifest, root README, and named LICENSE.
    if (['package.json', 'README.md', 'LICENSE'].includes(relative)) return true;
    if (!pattern.includes('*')) return pattern === relative;
    const wildcard = new RegExp(`^${pattern.split('*').map(escapeRegExp).join('[^/]+')}$`);
    return wildcard.test(relative);
  });
  const linkTargets = text => [...text.matchAll(/!?\[(?:[^\[\]]|\[[^\]]*\])*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map(match => match[1]);
  const slugOf = heading => heading.trim().toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
  const anchorsOf = text => new Set(text.match(/^#{1,6} (.+)$/gm).map(line => slugOf(line.replace(/^#{1,6} /, ''))));
  const docsByRepoPath = new Map(Object.entries(docs));

  for (const [repoPath, text] of Object.entries(docs)) {
    const baseDir = path.posix.dirname(repoPath);
    for (const rawTarget of linkTargets(text)) {
      const repositoryLink = rawTarget.match(/^https:\/\/github\.com\/ScienceOE\/dsh-recycle-bin\/(?:blob|tree)\/main\/(.+)$/);
      if (repositoryLink) {
        const target = decodeURIComponent(repositoryLink[1]);
        assert.ok(existsSync(path.join(root, target)), `${repoPath}: GitHub link target ${target} must exist on main`);
        continue;
      }
      if (/^(https?:|mailto:)/.test(rawTarget)) continue;
      const [rawPath, rawAnchor] = rawTarget.split('#');
      const targetPath = rawPath
        ? path.posix.normalize(path.posix.join(baseDir, rawPath))
        : repoPath;
      assert.ok(existsSync(path.join(root, targetPath)), `${repoPath}: relative link target ${rawTarget} must exist`);
      assert.ok(isPackaged(targetPath), `${repoPath}: relative link target ${targetPath} must be included in the npm package or be an absolute GitHub URL`);
      if (rawAnchor) {
        const anchor = decodeURIComponent(rawAnchor);
        const targetText = docsByRepoPath.get(targetPath);
        assert.ok(targetText, `${repoPath}: internal anchor #${anchor} should target a checked README page`);
        assert.ok(anchorsOf(targetText).has(anchor), `${repoPath}: anchor #${anchor} must match a heading slug in ${targetPath}`);
      }
    }
  }

  const fencePattern = /^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm;
  for (const [repoPath, text] of Object.entries(docs)) {
    const fences = [...text.matchAll(fencePattern)];
    assert.equal((text.match(/^```/gm) || []).length, fences.length * 2, `${repoPath}: every code fence must be closed`);
    assert.deepEqual(fences.map(fence => fence[1]), ['json', 'powershell', 'powershell'], `${repoPath}: expected JSON and PowerShell examples`);
    assert.deepEqual(JSON.parse(fences[0][2]), { action: 'install_bundle', target: '@jingwei12/dsh-recycle-bin' });
    for (const command of ['npm test', 'npm run check', 'npm run test:integration', 'npm pack --dry-run']) {
      assert.ok(fences[1][2].includes(command), `${repoPath}: development block must include ${command}`);
    }
    for (const version of ['@deepseek-ai/dsh@0.3.0-rc.5', '@deepseek-ai/dsh@0.4.0-alpha.3', '@deepseek-ai/dsh@0.4.0-rc.1']) {
      assert.ok(fences[2][2].includes(`npm install --no-save --package-lock=false ${version}`), `${repoPath}: integration setup must include ${version}`);
      assert.ok(fences[2][2].includes('npm run test:integration'), `${repoPath}: integration setup must run the suite`);
    }

    const tableLines = text.split('\n').filter(line => line.startsWith('|'));
    assert.equal(tableLines.length, 9, `${repoPath}: compatibility table should have a header, separator, and seven rows`);
    const cells = line => line.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(cell => cell.trim());
    const rows = tableLines.map(cells);
    assert.ok(rows.every(row => row.length === 3), `${repoPath}: compatibility table rows must all have three columns`);
    assert.ok(rows[1].every(cell => /^:?-{3,}:?$/.test(cell)), `${repoPath}: compatibility table needs a valid Markdown separator row`);
    assert.deepEqual(rows.slice(2).map(row => row[0].replace(/[^0-9.x]/g, '')).slice(0, 2), [manifest.version, manifest.version]);
  }

  const required = {
    'README.md': [
      `\`${manifest.version}\``, '^0.3.0-rc.4 || ^0.4.0-alpha.1', '0.3.0-rc.4', '0.4.0-alpha.1',
      'Compatible DSH releases:', '0.3.0-rc.5', '0.4.0-alpha.2', '0.4.0-alpha.3', '0.4.0-rc.1',
      '36 real-DSH service assertions and 34 stock-Web UI assertions on each version',
      '36 real-DSH service assertions and 33 stock-Web UI assertions on each',
      '34 stock-Web UI assertions passed',
      '33 stock-Web UI assertions passed on each',
      'workspaceRegistry.deleteSession', 'workspace/session-deleted',
      'reserveDeletion()', "persistence.open(sessionId, 'write')", "ctx.get('sessions').refresh()", '50,000',
      '46 tests', 'deterministic digest', 'no time-based TTL', 'Tracked-artifact cleanup', 'recursive `fs.rm`',
      'filesystem identity fields', 'incomplete rollback', 'best-effort', 'did not observe at all', 'do not reliably produce a gap record',
      'Whenever the freshly computed plan still contains files or directories to remove', 'no artifact confirmation is required',
      'are trademarks of their respective owners',
    ],
    'docs/README.zh-CN.md': [
      `\`${manifest.version}\``, '^0.3.0-rc.4 || ^0.4.0-alpha.1', '0.3.0-rc.4', '0.4.0-alpha.1',
      '兼容的 DSH 版本：', '0.3.0-rc.5', '0.4.0-alpha.2', '0.4.0-alpha.3', '0.4.0-rc.1', '两代上分别通过', '34 项 stock Web 界面断言',
      '36 项真实 DSH 服务断言与 33 项 stock Web 界面断言', '33 项断言',
      '34 项 stock Web 界面断言通过',
      'workspaceRegistry.deleteSession', 'workspace/session-deleted',
      'reserveDeletion()', "persistence.open(sessionId, 'write')", "ctx.get('sessions').refresh()", '50,000',
      '46 项', '确定性摘要', '没有 TTL', '已追踪成果的清理', '递归 `fs.rm`', '文件系统身份字段', '回滚不完整', '尽力而为',
      '只要刷新后的计划仍包含待删文件或目录', '则不再需要生成物确认',
      '完全未观察到的时段', '不能可靠地产生缺口记录',
    ],
  };
  for (const [repoPath, phrases] of Object.entries(required)) {
    for (const phrase of phrases) assert.ok(docs[repoPath].includes(phrase), `${repoPath}: missing documented contract: ${phrase}`);
  }
});
