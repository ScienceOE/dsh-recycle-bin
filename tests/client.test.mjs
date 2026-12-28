import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientSource = readFileSync(path.join(root, 'client.js'), 'utf8');

const TARGET = 'session-67b73ccb-a4f0-4dd3-a368-83078fb5fe69';
const SIBLING = 'session-still-present';
const ITEMS = [
  {
    id: TARGET, title: 'Target cold conversation', workspaceTitle: 'Demo', workspacePath: 'C:\\Demo',
    canDelete: true, blockReason: null, artifactTracking: { tracked: true, recordedFiles: 0, completedTurns: 1, hasGaps: false },
  },
  {
    id: SIBLING, title: 'Sibling conversation', workspaceTitle: 'Demo', workspacePath: 'C:\\Demo',
    canDelete: true, blockReason: null, artifactTracking: { tracked: true, recordedFiles: 0, completedTurns: 1, hasGaps: false },
  },
];
const PREVIEW = {
  tracked: true, token: null, files: [], directories: [], kept: [], gaps: [], completedTurns: 1,
};

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function settle() {
  await new Promise(resolve => setImmediate(resolve));
}

/**
 * Minimal synchronous React hook runtime for the stock-style client bundle.
 * It renders host nodes and functional components, runs effects, commits state
 * updates, and lets tests invoke actual button handlers without a browser.
 */
function createTestRuntime() {
  const Fragment = Symbol('Fragment');
  const instances = new Map();
  let active = null;
  let rootElement = null;
  let committedTree = null;
  let pendingEffects = [];
  let busy = false;
  let needsRerender = false;
  let unmounted = false;

  const depsChanged = (previous, next) => !previous || !next
    || previous.length !== next.length
    || previous.some((value, index) => !Object.is(value, next[index]));

  function cell(create) {
    const instance = active;
    const index = instance.index++;
    if (!(index in instance.hooks)) instance.hooks[index] = create();
    return instance.hooks[index];
  }

  function scheduleRender() {
    if (unmounted) return;
    if (busy) { needsRerender = true; return; }
    renderNow();
  }

  function useState(initial) {
    const state = cell(() => ({ value: typeof initial === 'function' ? initial() : initial }));
    if (!state.set) {
      state.set = (update) => {
        const next = typeof update === 'function' ? update(state.value) : update;
        if (Object.is(next, state.value)) return;
        state.value = next;
        scheduleRender();
      };
    }
    return [state.value, state.set];
  }

  function useRef(initial) {
    return cell(() => ({ current: initial }));
  }

  function useMemo(compute, deps) {
    const memo = cell(() => ({ deps: undefined, value: undefined, initialized: false }));
    if (!memo.initialized || depsChanged(memo.deps, deps)) {
      memo.value = compute();
      memo.deps = deps;
      memo.initialized = true;
    }
    return memo.value;
  }

  function useCallback(callback, deps) {
    return useMemo(() => callback, deps);
  }

  function useEffect(create, deps) {
    const effect = cell(() => ({ deps: undefined, initialized: false, cleanup: undefined }));
    if (!effect.initialized || !deps || depsChanged(effect.deps, deps)) {
      effect.deps = deps;
      effect.initialized = true;
      pendingEffects.push({ effect, create });
    }
  }

  function cleanupInstance(instance) {
    for (const hook of instance.hooks) {
      if (typeof hook?.cleanup === 'function') {
        const cleanup = hook.cleanup;
        hook.cleanup = undefined;
        cleanup();
      }
    }
  }

  function renderNode(node, nodePath, seen) {
    if (node === null || node === undefined || typeof node === 'boolean') return null;
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map((child, index) => renderNode(child, `${nodePath}.${index}`, seen));
    if (node.type === Fragment) return renderNode(node.props?.children, `${nodePath}.fragment`, seen);
    if (typeof node.type === 'function') {
      let instance = instances.get(nodePath);
      if (!instance || instance.type !== node.type) {
        if (instance) cleanupInstance(instance);
        instance = { type: node.type, hooks: [], index: 0 };
        instances.set(nodePath, instance);
      }
      seen.add(nodePath);
      instance.index = 0;
      const previous = active;
      active = instance;
      let output;
      try {
        output = node.type(node.props || {});
      } finally {
        active = previous;
      }
      return renderNode(output, `${nodePath}.rendered`, seen);
    }
    return {
      kind: 'host', type: node.type, props: node.props || {},
      children: renderNode(node.props?.children, `${nodePath}.children`, seen),
    };
  }

  function renderNow() {
    if (unmounted) return;
    if (busy) { needsRerender = true; return; }
    busy = true;
    try {
      do {
        needsRerender = false;
        pendingEffects = [];
        const seen = new Set();
        const nextTree = renderNode(rootElement, 'root', seen);
        for (const [instancePath, instance] of [...instances]) {
          if (seen.has(instancePath)) continue;
          cleanupInstance(instance);
          instances.delete(instancePath);
        }
        committedTree = nextTree;
        const effects = pendingEffects;
        pendingEffects = [];
        for (const { effect, create } of effects) {
          if (typeof effect.cleanup === 'function') {
            const cleanup = effect.cleanup;
            effect.cleanup = undefined;
            cleanup();
          }
          const result = create();
          effect.cleanup = typeof result === 'function' ? result : undefined;
        }
      } while (needsRerender && !unmounted);
    } finally {
      busy = false;
    }
  }

  const React = {
    Fragment,
    createElement(type, props, ...children) {
      const next = props ? { ...props } : {};
      if (children.length === 1) next.children = children[0];
      else if (children.length > 1) next.children = children;
      return { type, props: next };
    },
    useState,
    useRef,
    useMemo,
    useCallback,
    useEffect,
  };

  return {
    React,
    mount(element) {
      rootElement = element;
      renderNow();
      return {
        tree: () => committedTree,
        unmount() {
          if (unmounted) return;
          unmounted = true;
          for (const instance of instances.values()) cleanupInstance(instance);
          instances.clear();
          committedTree = null;
        },
      };
    },
  };
}

function loadClientPlugin(React, warnings) {
  let definition;
  const window = { __ModuleLoader__: { load(value) { definition = value; } } };
  vm.runInNewContext(clientSource, {
    window,
    console: { warn: (...args) => warnings.push(args) },
    setTimeout,
    clearTimeout,
  }, { filename: 'client.js' });
  assert.ok(definition, 'client bundle must register with the module loader');
  assert.equal(definition.id, '@jingwei12/dsh-recycle-bin');
  return definition.factory((name) => {
    if (name === 'react') return React;
    throw new Error(`Unexpected client module request: ${name}`);
  });
}

function collect(node, predicate, output = []) {
  if (Array.isArray(node)) {
    for (const child of node) collect(child, predicate, output);
  } else if (node && typeof node === 'object') {
    if (predicate(node)) output.push(node);
    if (node.kind === 'host') collect(node.children, predicate, output);
  }
  return output;
}

function textOf(node) {
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (typeof node === 'string') return node;
  if (node && typeof node === 'object') return textOf(node.children);
  return '';
}

function hostButton(tree, predicate) {
  return collect(tree, node => node.kind === 'host' && node.type === 'button' && predicate(node))[0];
}

function rows(tree) {
  return collect(tree, node => node.kind === 'host' && node.type === 'li' && /(?:^|\\s)dsh-rb-row(?:\\s|$)/.test(node.props.className || ''));
}

function toast(tree) {
  return collect(tree, node => node.kind === 'host'
    && typeof node.props.className === 'string'
    && node.props.className.includes('dsh-rb-toast'))[0];
}

function warningText(warnings) {
  return warnings.map(args => args.map(value => value instanceof Error ? value.message : String(value)).join(' ')).join('\\n');
}

function defaultRpc(overrides = {}) {
  return async (endpoint, payload) => {
    if (endpoint === 'list') return { ok: true, value: { items: ITEMS } };
    if (endpoint === 'inspect') return { ok: true, value: PREVIEW };
    if (endpoint === 'delete') {
      if (overrides.delete) return overrides.delete(payload);
      return { ok: true, value: { sessionId: payload.sessionId, cleanup: { tracked: true, deletedFiles: [], deletedDirectories: [], keptFiles: [], failedFiles: [], failedDirectories: [] } } };
    }
    throw new Error(`Unexpected RPC endpoint: ${endpoint}`);
  };
}

async function mountRecycleBin({ rpc = defaultRpc(), sessions, contextGet } = {}) {
  const warnings = [];
  const { React, mount } = createTestRuntime();
  const plugin = loadClientPlugin(React, warnings);
  const registrations = {};
  const calls = [];
  let getCalls = 0;
  const registeredDicts = {};
  const ctx = {
    connection: {
      rpc: {
        async call(channel, endpoint, payload) {
          calls.push({ channel, endpoint, payload });
          return rpc(endpoint, payload);
        },
      },
    },
    layout: { selectPanel() {} },
    locale: {
      register(_ns, dicts) {
        if (dicts && typeof dicts === 'object') Object.assign(registeredDicts, dicts);
        return () => {};
      },
      bind() { return key => key; },
    },
    slots: {
      inject(name, callback) { return callback(); },
      register(options, component) { registrations[options.name] = component; return () => {}; },
    },
    effect(create) { return create(); },
  };
  if (contextGet !== 'absent') {
    ctx.get = (name) => {
      getCalls += 1;
      if (contextGet) return contextGet(name);
      return name === 'sessions' ? sessions : undefined;
    };
  }
  plugin.apply(ctx);
  assert.deepEqual(plugin.inject.includes('sessions'), false, 'sessions must stay an optional runtime capability for DSH 0.3');
  const handle = mount(React.createElement(registrations.main, { t: key => key }));
  await settle();
  return {
    warnings,
    calls,
    dicts: registeredDicts,
    getCalls: () => getCalls,
    tree: handle.tree,
    unmount: handle.unmount,
  };
}

async function openDeleteDialog(app, title = 'Target cold conversation') {
  const row = rows(app.tree()).find(node => textOf(node).includes(title));
  assert.ok(row, 'the target row should render');
  const remove = hostButton(row, node => (node.props.className || '').includes('dsh-rb-btn-danger'));
  assert.ok(remove, 'the row should have a permanent-delete button');
  await remove.props.onClick();
  await settle();
  const confirm = hostButton(app.tree(), node => (node.props.className || '').includes('dsh-rb-btn-dangerSolid'));
  assert.ok(confirm, 'the confirmation dialog should offer permanent deletion');
  return confirm;
}

function count(calls, endpoint) {
  return calls.filter(call => call.endpoint === endpoint).length;
}

test('a committed permanent delete refreshes the public sessions list once, after the RPC succeeds', async () => {
  const deleteReply = deferred();
  let refreshCalls = 0;
  let refreshThis = null;
  const sessions = {
    refresh() {
      refreshCalls += 1;
      refreshThis = this;
      return Promise.resolve();
    },
  };
  const app = await mountRecycleBin({ sessions, rpc: defaultRpc({ delete: () => deleteReply.promise }) });
  try {
    assert.equal(refreshCalls, 0, 'loading the recycle bin must not refresh sessions');
    const confirm = await openDeleteDialog(app);
    assert.equal(refreshCalls, 0, 'opening or confirming the dialog is not deletion');

    const committed = confirm.props.onClick();
    await settle();
    assert.equal(count(app.calls, 'delete'), 1);
    assert.equal(refreshCalls, 0, 'a pending delete RPC has not committed anything yet');

    deleteReply.resolve({ ok: true, value: { sessionId: TARGET } });
    await committed;
    await settle();

    assert.equal(refreshCalls, 1, 'successful deletion refreshes the Host-authoritative session list exactly once');
    assert.equal(refreshThis, sessions, 'refresh is invoked as a method on the public service');
    assert.ok(app.getCalls() > 0, 'the optional service is resolved through ctx.get');
    assert.equal(count(app.calls, 'delete'), 1, 'the refresh must not submit a second delete');
    assert.deepEqual(rows(app.tree()).map(textOf).map(text => text.includes('Sibling conversation')), [true]);
    assert.ok(toast(app.tree())?.props.className.includes('dsh-rb-toastSuccess'), 'the existing success notice is kept');
    assert.equal(hostButton(app.tree(), node => (node.props.className || '').includes('dsh-rb-btn-dangerSolid')), undefined);
  } finally {
    app.unmount();
  }
});

test('a rejected list refresh is non-fatal and never turns a committed deletion into an error', async () => {
  const failure = new Error('authoritative list unavailable');
  let refreshCalls = 0;
  const sessions = {
    refresh() {
      refreshCalls += 1;
      return Promise.reject(failure);
    },
  };
  const app = await mountRecycleBin({ sessions });
  try {
    const confirm = await openDeleteDialog(app);
    await confirm.props.onClick();
    await settle();
    await settle();

    assert.equal(refreshCalls, 1);
    assert.equal(count(app.calls, 'delete'), 1, 'a refresh failure must not retry deletion');
    assert.match(warningText(app.warnings), /session list refresh failed.*authoritative list unavailable/);
    assert.ok(rows(app.tree()).every(node => !textOf(node).includes('Target cold conversation')), 'the deleted item stays removed from the plugin panel');
    const notice = toast(app.tree());
    assert.ok(notice?.props.className.includes('dsh-rb-toastSuccess'), 'the committed deletion still reports success');
    assert.doesNotMatch(notice.props.className, /toastError/);
  } finally {
    app.unmount();
  }
});

test('a synchronously throwing refresh is contained and the deletion still reports success', async () => {
  let refreshCalls = 0;
  const sessions = {
    refresh() {
      refreshCalls += 1;
      throw new Error('sessions service disposed');
    },
  };
  const app = await mountRecycleBin({ sessions });
  try {
    const confirm = await openDeleteDialog(app);
    await confirm.props.onClick();
    await settle();

    assert.equal(refreshCalls, 1);
    assert.equal(count(app.calls, 'delete'), 1);
    assert.match(warningText(app.warnings), /session list refresh unavailable.*sessions service disposed/);
    assert.ok(rows(app.tree()).every(node => !textOf(node).includes('Target cold conversation')));
    assert.ok(toast(app.tree())?.props.className.includes('dsh-rb-toastSuccess'));
  } finally {
    app.unmount();
  }
});

test('DSH 0.3-style contexts without a sessions service or refresh API skip synchronisation safely', async () => {
  const variants = [
    { label: 'no ctx.get', contextGet: 'absent', sessions: undefined },
    { label: 'no sessions service', sessions: undefined },
    { label: 'service without refresh', sessions: {} },
    { label: 'non-callable refresh', sessions: { refresh: true } },
  ];
  for (const variant of variants) {
    const app = await mountRecycleBin({ sessions: variant.sessions, contextGet: variant.contextGet });
    try {
      const confirm = await openDeleteDialog(app);
      await confirm.props.onClick();
      await settle();
      assert.equal(count(app.calls, 'delete'), 1, variant.label);
      assert.equal(app.warnings.length, 0, `${variant.label}: a missing optional capability is not a warning`);
      assert.ok(rows(app.tree()).every(node => !textOf(node).includes('Target cold conversation')), variant.label);
      assert.ok(toast(app.tree())?.props.className.includes('dsh-rb-toastSuccess'), variant.label);
    } finally {
      app.unmount();
    }
  }
});

test('a failed permanent-delete RPC does not refresh the session list or remove the row', async () => {
  let refreshCalls = 0;
  const sessions = { refresh() { refreshCalls += 1; return Promise.resolve(); } };
  const app = await mountRecycleBin({
    sessions,
    rpc: defaultRpc({ delete: () => ({ ok: false, error: { code: 'delete-failed', message: 'disk busy' } }) }),
  });
  try {
    const confirm = await openDeleteDialog(app);
    await confirm.props.onClick();
    await settle();

    assert.equal(count(app.calls, 'delete'), 1);
    assert.equal(refreshCalls, 0, 'only a Host-confirmed deletion may synchronise the list');
    assert.ok(rows(app.tree()).some(node => textOf(node).includes('Target cold conversation')), 'the target remains visible in the recovery panel');
    assert.ok(hostButton(app.tree(), node => (node.props.className || '').includes('dsh-rb-btn-dangerSolid')), 'the dialog remains open for recovery');
    assert.equal(toast(app.tree()), undefined);
  } finally {
    app.unmount();
  }
});

test('a delete that commits while the plugin page is unmounting still refreshes the sidebar list', async () => {
  const deleteReply = deferred();
  let refreshCalls = 0;
  const sessions = { refresh() { refreshCalls += 1; return Promise.resolve(); } };
  const app = await mountRecycleBin({ sessions, rpc: defaultRpc({ delete: () => deleteReply.promise }) });
  const confirm = await openDeleteDialog(app);
  const committing = confirm.props.onClick();
  await settle();
  assert.equal(refreshCalls, 0);

  app.unmount();
  deleteReply.resolve({ ok: true, value: { sessionId: TARGET } });
  await committing;
  await settle();

  assert.equal(count(app.calls, 'delete'), 1);
  assert.equal(refreshCalls, 1, 'sidebar synchronisation belongs to the committed Host mutation, not to a mounted panel');
  assert.equal(app.warnings.length, 0);
});

test('confirmation dialog renders distinct, non-contradictory copy for untracked, tracked-empty, directory-only, and file-bearing previews', async () => {
  const scenarios = [
    {
      label: 'untracked conversation',
      preview: { tracked: false, token: null, files: [], directories: [], kept: [], gaps: [], completedTurns: 0 },
      expectedWarningKey: 'confirmRecordsOnly',
      expectedUntrackedNote: true,
      expectedButtonKey: 'confirmDelete',
    },
    {
      label: 'tracked conversation with zero artifacts',
      preview: { tracked: true, token: 'tok-0', files: [], directories: [], kept: [], gaps: [], completedTurns: 1 },
      expectedWarningKey: 'confirmNoArtifacts',
      expectedUntrackedNote: false,
      expectedButtonKey: 'confirmDelete',
    },
    {
      label: 'tracked conversation with directories only',
      preview: { tracked: true, token: 'tok-dirs', files: [], directories: ['C:\\Demo\\empty-dir'], kept: [], gaps: [], completedTurns: 1 },
      expectedWarningKey: 'confirmDirsOnly',
      expectedUntrackedNote: false,
      expectedButtonKey: 'confirmDeleteArtifacts',
    },
    {
      label: 'tracked conversation with candidate files',
      preview: { tracked: true, token: 'tok-files', files: [{ path: 'C:\\Demo\\report.html', bytes: 42 }], directories: [], kept: [], gaps: [], completedTurns: 1 },
      expectedWarningKey: 'confirmBody',
      expectedUntrackedNote: false,
      expectedButtonKey: 'confirmDeleteArtifacts',
    },
  ];

  for (const scenario of scenarios) {
    const app = await mountRecycleBin({
      rpc: async (endpoint) => {
        if (endpoint === 'list') return { ok: true, value: { items: ITEMS } };
        if (endpoint === 'inspect') return { ok: true, value: scenario.preview };
        throw new Error(`Unexpected endpoint: ${endpoint}`);
      },
    });
    try {
      assert.equal(typeof app.dicts.zh?.confirmRecordsOnly, 'string');
      assert.equal(typeof app.dicts.en?.confirmRecordsOnly, 'string');
      assert.doesNotMatch(app.dicts.zh.confirmRecordsOnly, /下列由 Agent 新建的本地文件/);
      assert.doesNotMatch(app.dicts.en.confirmRecordsOnly, /listed below/i);

      const confirm = await openDeleteDialog(app);
      const warning = collect(app.tree(), node => node.kind === 'host' && node.props.id === 'dsh-rb-dialog-body')[0];
      assert.ok(warning, `${scenario.label}: warning paragraph must render`);
      assert.equal(textOf(warning), scenario.expectedWarningKey, `${scenario.label}: primary warning key`);
      assert.notEqual(
        scenario.preview.tracked === false && textOf(warning) === 'confirmBody',
        true,
        `${scenario.label}: untracked preview must never claim files listed below will be deleted`,
      );
      const dialogText = textOf(collect(app.tree(), node => node.kind === 'host' && node.type === 'dialog')[0]);
      assert.equal(dialogText.includes('confirmUntracked'), scenario.expectedUntrackedNote, `${scenario.label}: untracked note visibility`);
      assert.equal(textOf(confirm), scenario.expectedButtonKey, `${scenario.label}: confirm button label`);
    } finally {
      app.unmount();
    }
  }
});
