/**
 * Real-DSH integration test.
 *
 * Runs against the DSH CLI on PATH, DSH_BIN (an executable or JS entry point),
 * or installed as a local devDependency. It creates a temporary DSH_HOME,
 * mounts a one-off driver plugin through the loader's --patch overlay,
 * exercises the real Host services, and deletes every temporary file afterwards.
 */
import { spawn, spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const tempRoot = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-rb-integration-')));
const home = path.join(tempRoot, 'home');
const fixture = path.join(tempRoot, 'fixture');
const reportPath = path.join(tempRoot, 'result.json');
const driverDir = path.join(tempRoot, 'driver');
const patchPath = path.join(driverDir, 'driver.patch.yml');

const localCli = path.join(repoRoot, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
let command;
let prefixArgs;
let useCommandShell = false;
const configuredBin = process.env.DSH_BIN;
if (configuredBin && /\.[cm]?js$/i.test(configuredBin)) {
  command = process.execPath;
  prefixArgs = [path.resolve(configuredBin)];
} else if (configuredBin) {
  // A .cmd/.bat launcher must run through cmd.exe on Windows.
  useCommandShell = process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(configuredBin);
  command = useCommandShell ? (process.env.ComSpec || 'cmd.exe') : configuredBin;
  prefixArgs = [];
} else {
  try {
    await fs.access(localCli);
    command = process.execPath;
    prefixArgs = [localCli];
  } catch {
    command = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'dsh';
    prefixArgs = [];
    useCommandShell = process.platform === 'win32';
  }
}

function invocation(args) {
  if (!useCommandShell) return { command, args: [...prefixArgs, ...args] };
  const quote = value => `"${String(value).replaceAll('"', '""')}"`;
  const launcher = configuredBin ? quote(configuredBin) : 'dsh';
  const commandLine = `${launcher} ${args.map(value => /[\s"]/.test(value) ? quote(value) : value).join(' ')}`;
  return { command, args: ['/d', '/s', '/c', commandLine] };
}

const versionInvocation = invocation(['--version']);
const versionProbe = spawnSync(versionInvocation.command, versionInvocation.args, {
  cwd: repoRoot, env: { ...process.env }, encoding: 'utf8', timeout: 30_000, windowsHide: true,
});
if (versionProbe.error || versionProbe.status !== 0) {
  throw new Error(`Could not read DSH version: ${versionProbe.error?.message ?? tail(versionProbe.stderr || versionProbe.stdout)}`);
}
const dshVersion = String(versionProbe.stdout).trim();
if (!dshVersion) throw new Error('Could not read DSH version: empty --version output.');

const env = { ...process.env, DSH_HOME: home };
for (const inherited of ['DSH_PROFILE', 'DSH_PROFILE_DIR', 'DSH_SESSION_ID', 'DSH_WEB_URL']) delete env[inherited];

function redact(text) {
  return String(text)
    .replace(/https?:\/\/[^\s]+/g, '[url redacted]')
    .replace(/([?&](?:token|key|secret)=)[^\s&]+/gi, '$1<redacted>');
}

function tail(text, count = 24) {
  return redact(text).split(/\r?\n/).filter(Boolean).slice(-count).join('\n');
}

try {
  await fs.mkdir(fixture, { recursive: true });
  await fs.mkdir(driverDir, { recursive: true });
  await fs.copyFile(path.join(here, 'driver.mjs'), path.join(driverDir, 'driver.mjs'));
  await fs.writeFile(patchPath, '- insert:\n    - id: dsh-rb-integration-driver\n      name: ./driver.mjs\n');
  Object.assign(env, {
    DSH_RB_PLUGIN_PATH: path.join(repoRoot, 'index.js'),
    DSH_RB_FIXTURE: fixture,
    DSH_RB_REPORT: reportPath,
    DSH_RB_DSH_VERSION: dshVersion,
  });

  // The help command creates the stock web profile in the temporary DSH_HOME
  // without starting a server or contacting a model provider.
  const initInvocation = invocation(['web', '--help']);
  const init = spawnSync(initInvocation.command, initInvocation.args, {
    cwd: repoRoot, env, encoding: 'utf8', timeout: 30_000, windowsHide: true,
  });
  if (init.error || init.status !== 0) {
    throw new Error(`Could not initialize temporary DSH profile: ${init.error?.message ?? tail(init.stderr)}`);
  }

  const result = await new Promise((resolve, reject) => {
    const hostInvocation = invocation(['--profile', 'web', '--patch', patchPath, '--no-open', '--port', '0']);
    const child = spawn(hostInvocation.command, hostInvocation.args, {
      cwd: repoRoot, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`Timed out waiting for DSH integration driver.\n${tail(stderr || stdout)}`));
    }, 90_000);
    child.on('error', error => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timeout);
      resolve({ code, signal, stdout, stderr });
    });
  });

  let report;
  try {
    report = JSON.parse(await fs.readFile(reportPath, 'utf8'));
  } catch (error) {
    throw new Error(`Integration driver produced no report (exit ${result.code}, signal ${result.signal}).\n${tail(result.stderr || result.stdout)}\n${error.message}`);
  }
  if (!report.ok || result.code !== 0) {
    throw new Error(`Integration assertions failed (exit ${result.code}).\n${report.error ?? JSON.stringify(report)}\n${tail(result.stderr || result.stdout)}`);
  }
  if (process.env.DSH_RB_REPORT_COPY) {
    const destination = path.resolve(process.env.DSH_RB_REPORT_COPY);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(reportPath, destination);
  }
  console.log(`DSH real-service integration passed: ${report.checks.length} assertions against @deepseek-ai/dsh ${report.runtimeVersion ?? dshVersion}.`);
  for (const check of report.checks) console.log(`  ✓ ${check}`);
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 }).catch(error => {
    console.warn(`Could not remove temporary integration directory: ${error.message}`);
  });
}
