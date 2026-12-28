window.__ModuleLoader__.load({
  id: '@jingwei12/dsh-recycle-bin',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback, useMemo } = React;

    const NS = 'dshRecycleBin';
    const PANEL_ID = 'dsh-recycle-bin';
    const CHANNEL = '/dsh-recycle-bin';

    const zh = {
      panel: '回收站',
      pageTitle: '回收站',
      subtitle: '已归档的项目会保留在这里。还原会把项目送回工作区；永久删除会移除会话记录，并清理其中由 Agent 新建且未被修改的本地文件。',
      backToConversation: '返回会话',
      refresh: '刷新列表',
      working: '正在处理…',
      searchPlaceholder: '搜索项目、工作区或路径',
      searchLabel: '搜索已归档项目',
      clearSearch: '清除搜索',
      sortHint: '按最近归档排序',
      totalCount: '共 {count} 项',
      searchResults: '找到 {count} 项',
      loading: '正在读取已归档项目…',
      emptyTitle: '回收站是空的',
      emptyDescription: '在侧边栏归档项目后，它会出现在这里，直到你还原或永久删除它。',
      emptyAction: '返回会话',
      noResultsTitle: '没有匹配的项目',
      noResultsDescription: '换一个关键词，或清除搜索查看全部已归档项目。',
      noResultsAction: '清除搜索',
      restore: '还原',
      restoring: '正在还原…',
      deleteForever: '永久删除',
      createdAt: '创建于 {date}',
      trackedFiles: '已记录 {count} 个新建文件',
      trackedZero: '已追踪新建文件',
      trackedGap: '新建文件追踪存在缺口',
      untitled: '未命名项目',
      noWorkspace: '未归属工作区',
      statusRunning: '运行中 · 暂不可删除',
      statusLive: '仍被当前 DSH 进程占用 · 重启 DSH 后可删除',
      statusUnsupported: '当前存储方式不支持永久删除',
      loadErrorTitle: '无法读取回收站',
      retry: '重试',
      dismiss: '关闭通知',
      confirmTitle: '永久删除会话及新建文件？',
      confirmLead: '你即将永久删除：',
      confirmBody: '会话记录将从 DeepSeek Harness 中移除，且无法恢复。下列由 Agent 新建的本地文件也会被永久删除：',
      confirmDirsOnly: '会话记录将从 DeepSeek Harness 中移除，且无法恢复。已没有需要删除的新建文件；由 Agent 新建且已清空的目录会被移除。',
      confirmNoArtifacts: '该会话受新建文件追踪，目前没有需要清理的新建文件；本次只删除会话记录。',
      confirmRecordsOnly: '会话记录将从 DeepSeek Harness 中移除，且无法恢复。本次只删除会话记录。',
      confirmUntracked: '此会话没有新建文件追踪记录，可能创建于本功能启用前。本次只删除会话记录，无法确认或清理它此前新建的文件。',
      confirmKept: '{count} 个曾由 Agent 新建的文件后来被修改，将保留。',
      confirmGaps: '追踪期间有扫描未完成，可能存在未被记录的新建文件。',
      confirmScanIncomplete: '新建文件追踪未完成首次扫描，不能保证清单完整。',
      artifactBoxLabel: '将永久删除的新建文件',
      artifactDirectories: '另有 {count} 个新建目录会在清空后移除',
      confirmNote: '只删除追踪记录中、仍保持 Agent 写入内容的本地新建文件及空目录。原有文件（包括被 Agent 修改的旧文件）、你后来改过的生成物、共享附件及 Git 推送、npm 发布等外部副作用不会清理。',
      confirmCancel: '取消',
      confirmDelete: '永久删除',
      confirmBusy: '正在永久删除…',
      confirmDeleteArtifacts: '删除会话和文件',
      confirmBusyArtifacts: '正在删除会话和文件…',
      toastRestored: '已还原「{title}」，它已回到工作区。',
      toastDeleted: '已永久删除「{title}」的会话记录。',
      toastDeletedClean: '已永久删除「{title}」：{files} 个新建文件、{dirs} 个新建空目录已清理。',
      toastDeletedKept: '已永久删除「{title}」并清理 {files} 个新建文件；另有 {kept} 个已修改的生成物被保留。',
      toastDeletedPending: '「{title}」的会话已删除，但有 {count} 项新建成果未能清理，插件会在下次启动时重试。',
      toastStoragePending: '「{title}」的会话已从 DSH 移除，但清理会话日志的暂存残留未完成，插件会在下次启动时重试。',
      toastRestoreFailed: '无法还原「{title}」：{reason}',
      toastDeleteFailed: '无法永久删除「{title}」：{reason}',
      toastPreviewFailed: '无法读取「{title}」的新建文件清单：{reason}',
      toastRefreshFailed: '刷新失败：{reason}',
      'errors.notArchived': '该项目已不在回收站中，可能已被还原或删除。',
      'errors.notFound': '找不到该项目的会话记录，可能已经被移除。',
      'errors.sessionRunning': '该项目正在运行，请先结束运行后再删除。',
      'errors.sessionLive': '当前 DSH 进程仍加载着这个项目，请重启 DeepSeek Harness 后再永久删除。',
      'errors.unsupportedStorage': '当前会话存储方式不支持由回收站永久删除。',
      'errors.unsafeStorage': '无法确认会话存储位置，已取消删除以保护数据。',
      'errors.deleteFailed': '删除未完成，项目仍保留在回收站中。',
      'errors.confirmationRequired': '新建文件清单已变化，请重新核对并确认。',
      'errors.artifactPlanChanged': '待清理文件在确认期间发生了变化，操作已停止，请重新打开确认框。',
      'errors.restoreFailed': '还原失败，请稍后重试。',
      'errors.invalidRequest': '请求无效。',
      'errors.cancelled': '操作已取消。',
      'errors.network': '无法连接到 DeepSeek Harness，请确认应用仍在运行。',
      'errors.generic': '操作失败，请稍后重试。',
    };

    const en = {
      panel: 'Recycle bin',
      pageTitle: 'Recycle bin',
      subtitle: 'Archived projects stay here. Restore returns one to its workspace; Delete forever removes the conversation and the unmodified local files the Agent created in it.',
      backToConversation: 'Back to conversation',
      refresh: 'Refresh list',
      working: 'Working…',
      searchPlaceholder: 'Search projects, workspaces, or paths',
      searchLabel: 'Search archived projects',
      clearSearch: 'Clear search',
      sortHint: 'Newest archived first',
      totalCount: '{count} items',
      searchResults: '{count} matches',
      loading: 'Reading archived projects…',
      emptyTitle: 'Your recycle bin is empty',
      emptyDescription: 'Archive a project from the sidebar and it will appear here until you restore or permanently delete it.',
      emptyAction: 'Back to conversation',
      noResultsTitle: 'No matching projects',
      noResultsDescription: 'Try another search, or clear it to see every archived project.',
      noResultsAction: 'Clear search',
      restore: 'Restore',
      restoring: 'Restoring…',
      deleteForever: 'Delete forever',
      createdAt: 'Created {date}',
      trackedFiles: '{count} new files recorded',
      trackedZero: 'New files tracked',
      trackedGap: 'New-file tracking has gaps',
      untitled: 'Untitled project',
      noWorkspace: 'No workspace',
      statusRunning: 'Running · cannot delete yet',
      statusLive: 'Still loaded by this DSH process · restart DSH to delete',
      statusUnsupported: 'This storage type does not support permanent deletion',
      loadErrorTitle: 'Could not load the recycle bin',
      retry: 'Retry',
      dismiss: 'Dismiss notification',
      confirmTitle: 'Permanently delete this conversation and its new files?',
      confirmLead: 'You are about to permanently delete:',
      confirmBody: 'The conversation records will be removed from DeepSeek Harness. This cannot be undone. The local files the Agent newly created and listed below will also be permanently deleted:',
      confirmDirsOnly: 'The conversation records will be removed from DeepSeek Harness. This cannot be undone. There are no new files left to delete; the Agent-created directories that are now empty will also be removed.',
      confirmNoArtifacts: 'New-file tracking observed this conversation, and it currently has no recorded new files to clean. Only its conversation records will be deleted.',
      confirmRecordsOnly: 'The conversation records will be removed from DeepSeek Harness. This cannot be undone. Only its conversation records will be deleted.',
      confirmUntracked: 'This conversation has no new-file tracking record and may predate this feature. Only its records will be deleted; files it created earlier cannot be verified or cleaned automatically.',
      confirmKept: '{count} file(s) the Agent created were changed later and will be preserved.',
      confirmGaps: 'Some tracking scans did not complete, so newly created files may be missing from this list.',
      confirmScanIncomplete: 'New-file tracking never completed its first scan, so this list cannot be guaranteed complete.',
      artifactBoxLabel: 'New files to be permanently deleted',
      artifactDirectories: '{count} new director(y/ies) will also be removed if empty',
      confirmNote: 'Only recorded local new files that still contain the Agent’s bytes, and empty new directories, are deleted. Pre-existing files (including old files edited by the Agent), generated files you changed later, shared attachments, and external effects such as Git pushes or npm releases are not cleaned or undone.',
      confirmCancel: 'Cancel',
      confirmDelete: 'Delete forever',
      confirmBusy: 'Deleting forever…',
      confirmDeleteArtifacts: 'Delete conversation and files',
      confirmBusyArtifacts: 'Deleting conversation and files…',
      toastRestored: 'Restored “{title}” to its workspace.',
      toastDeleted: 'Permanently deleted the records for “{title}”.',
      toastDeletedClean: 'Permanently deleted “{title}” and cleaned {files} new file(s) and {dirs} new empty director(y/ies).',
      toastDeletedKept: 'Permanently deleted “{title}” and cleaned {files} new file(s); {kept} modified generated file(s) were preserved.',
      toastDeletedPending: 'Deleted the conversation for “{title}”, but {count} new item(s) could not be cleaned yet. The plugin will retry at the next startup.',
      toastStoragePending: 'Removed “{title}” from DSH, but its staged session-log residue could not be cleaned yet. The plugin will retry at the next startup.',
      toastRestoreFailed: 'Could not restore “{title}”: {reason}',
      toastDeleteFailed: 'Could not permanently delete “{title}”: {reason}',
      toastPreviewFailed: 'Could not read the new-file list for “{title}”: {reason}',
      toastRefreshFailed: 'Refresh failed: {reason}',
      'errors.notArchived': 'This project is no longer in the recycle bin. It may already have been restored or deleted.',
      'errors.notFound': 'The conversation records for this project could not be found. They may already have been removed.',
      'errors.sessionRunning': 'This project is still running. Stop it before deleting it.',
      'errors.sessionLive': 'This DSH process still has the project loaded. Restart DeepSeek Harness, then permanently delete it here.',
      'errors.unsupportedStorage': 'The current session storage type does not support permanent deletion from the recycle bin.',
      'errors.unsafeStorage': 'The session storage location could not be verified, so deletion was cancelled to protect your data.',
      'errors.deleteFailed': 'Deletion did not finish and the project remains in the recycle bin.',
      'errors.confirmationRequired': 'The new-file list changed. Review the updated list before deleting.',
      'errors.artifactPlanChanged': 'Files in the pending cleanup changed during confirmation. The operation stopped; reopen the dialog to review them.',
      'errors.restoreFailed': 'Restore failed. Please try again.',
      'errors.invalidRequest': 'The request was invalid.',
      'errors.cancelled': 'The operation was cancelled.',
      'errors.network': 'Could not reach DeepSeek Harness. Make sure the app is still running.',
      'errors.generic': 'The operation failed. Please try again.',
    };

    const ERROR_KEYS = {
      'not-archived': 'errors.notArchived',
      'not-found': 'errors.notFound',
      'session-running': 'errors.sessionRunning',
      'session-live': 'errors.sessionLive',
      'unsupported-storage': 'errors.unsupportedStorage',
      'unsafe-storage': 'errors.unsafeStorage',
      'delete-failed': 'errors.deleteFailed',
      'confirmation-required': 'errors.confirmationRequired',
      'artifact-plan-changed': 'errors.artifactPlanChanged',
      'restore-failed': 'errors.restoreFailed',
      'invalid-request': 'errors.invalidRequest',
      cancelled: 'errors.cancelled',
      transport: 'errors.network',
      internal: 'errors.generic',
    };

    function fmt(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) => (
        Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
      ));
    }

    function describeError(error, t) {
      if (!error) return t('errors.generic');
      const key = ERROR_KEYS[error.code];
      if (key) return t(key);
      if (typeof error.message === 'string' && error.message.trim().length > 0) return error.message;
      return t('errors.generic');
    }

    async function callRpc(connection, endpoint, payload) {
      if (!connection || !connection.rpc || typeof connection.rpc.call !== 'function') {
        return { ok: false, error: { code: 'transport', message: 'Connection RPC is unavailable.' } };
      }
      try {
        return await connection.rpc.call(CHANNEL, endpoint, payload || {});
      } catch (error) {
        return { ok: false, error: { code: 'transport', message: error instanceof Error ? error.message : String(error) } };
      }
    }

    // A permanent delete committed by the Host must survive any failure to
    // synchronize this window. DSH 0.4 deletes cold sessions in persistence
    // without emitting session/disposed, so ask its public sessions service
    // for a fresh Host-authoritative list after the RPC reports success.
    // DSH 0.3 has no such service; absence of the API is not an error.
    function refreshSessionList(ctx) {
      try {
        const sessions = typeof ctx.get === 'function' ? ctx.get('sessions') : undefined;
        if (!sessions || typeof sessions.refresh !== 'function') return;
        void Promise.resolve(sessions.refresh()).catch((error) => {
          console.warn('[dsh-recycle-bin] session list refresh failed', error);
        });
      } catch (error) {
        console.warn('[dsh-recycle-bin] session list refresh unavailable', error);
      }
    }

    function displayTitle(item, t) {
      return typeof item.title === 'string' && item.title.length > 0 ? item.title : t('untitled');
    }

    function workspaceLabel(item, t) {
      return typeof item.workspaceTitle === 'string' && item.workspaceTitle.length > 0 ? item.workspaceTitle : t('noWorkspace');
    }

    function formatCreated(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return null;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      try {
        return new Intl.DateTimeFormat(undefined, {
          year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        }).format(date);
      } catch {
        return date.toLocaleString();
      }
    }

    function blockReasonText(reason, t) {
      if (reason === 'running') return t('statusRunning');
      if (reason === 'unsupported') return t('statusUnsupported');
      return t('statusLive');
    }

    function blockReasonHint(reason, t) {
      if (reason === 'running') return t('errors.sessionRunning');
      if (reason === 'unsupported') return t('errors.unsupportedStorage');
      return t('errors.sessionLive');
    }

    // ---- Original line icons; the sidebar glyph shares its silhouette with icon.svg. ----

    const BIN_PATHS = [
      'M4.5 7.5h15',
      'M9.2 7.5V5.5c0-.7.5-1.2 1.2-1.2h3.2c.7 0 1.2.5 1.2 1.2v2',
      'M6.3 7.5l1.1 11.2a2 2 0 0 0 2 1.8h5.2a2 2 0 0 0 2-1.8l1.1-11.2',
      'M10 11v5.7',
      'M14 11v5.7',
    ];

    function svgProps(size, extra) {
      return Object.assign({
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false', style: { display: 'block', flex: 'none' },
      }, extra || {});
    }

    function RecycleBinGlyph({ size = 16 }) {
      return h('svg', svgProps(size), BIN_PATHS.map((d, index) => h('path', { key: index, d })));
    }

    function RestoreIcon({ size = 15 }) {
      return h('svg', svgProps(size),
        h('path', { d: 'M4.2 10.2a8.2 8.2 0 1 1 1.2 7.2' }),
        h('path', { d: 'M4 4.5v5.7h5.7' }),
      );
    }

    function TrashIcon({ size = 15 }) {
      return h('svg', svgProps(size),
        h('path', { d: 'M4 7h16' }),
        h('path', { d: 'M9 7V4.8c0-.7.6-1.3 1.3-1.3h3.4c.7 0 1.3.6 1.3 1.3V7' }),
        h('path', { d: 'M6.2 7l.9 11.2a2 2 0 0 0 2 1.8h5.8a2 2 0 0 0 2-1.8L17.8 7' }),
        h('path', { d: 'M10 11v5.5M14 11v5.5' }),
      );
    }

    function FolderIcon({ size = 14 }) {
      return h('svg', svgProps(size),
        h('path', { d: 'M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z' }),
      );
    }

    function ArrowLeftIcon({ size = 15 }) {
      return h('svg', svgProps(size),
        h('path', { d: 'M19 12H5' }),
        h('path', { d: 'M11 6l-6 6 6 6' }),
      );
    }

    function RefreshIcon({ size = 16 }) {
      return h('svg', svgProps(size),
        h('path', { d: 'M20 11a8 8 0 0 0-14.4-4.4L4 8.3' }),
        h('path', { d: 'M4 3.8v4.5h4.5' }),
        h('path', { d: 'M4 13a8 8 0 0 0 14.4 4.4L20 15.7' }),
        h('path', { d: 'M20 20.2v-4.5h-4.5' }),
      );
    }

    function SearchIcon({ size = 15 }) {
      return h('svg', svgProps(size),
        h('circle', { cx: 11, cy: 11, r: 6.5 }),
        h('path', { d: 'M16 16l4.5 4.5' }),
      );
    }

    function CloseIcon({ size = 14 }) {
      return h('svg', svgProps(size),
        h('path', { d: 'M6 6l12 12M18 6L6 18' }),
      );
    }

    function CheckCircleIcon({ size = 16 }) {
      return h('svg', svgProps(size),
        h('circle', { cx: 12, cy: 12, r: 9 }),
        h('path', { d: 'M8 12.3l2.8 2.8 5.3-5.5' }),
      );
    }

    function AlertCircleIcon({ size = 16 }) {
      return h('svg', svgProps(size),
        h('circle', { cx: 12, cy: 12, r: 9 }),
        h('path', { d: 'M12 7.5v5.2' }),
        h('path', { d: 'M12 16.3h.01', strokeWidth: 2.3 }),
      );
    }

    function EmptyArt({ kind = 'empty' }) {
      return h('svg', { width: 160, height: 112, viewBox: '0 0 160 112', 'aria-hidden': true, focusable: 'false', style: { display: 'block' } },
        h('circle', { cx: 80, cy: 56, r: 52, fill: 'none', className: 'dsh-rb-artRing', strokeWidth: 1, strokeDasharray: '3 7' }),
        h('circle', { cx: 80, cy: 56, r: 40, className: 'dsh-rb-artDisc' }),
        h('g', { transform: 'translate(53 31) scale(2.25)', fill: 'none', className: 'dsh-rb-artBin', strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round' },
          BIN_PATHS.map((d, index) => h('path', { key: index, d })),
        ),
        h('circle', { cx: 114, cy: 31, r: 5, className: 'dsh-rb-artAccent' }),
        h('circle', { cx: 40, cy: 73, r: 3.4, className: 'dsh-rb-artSoft' }),
        kind === 'search'
          ? h('g', { fill: 'none', stroke: 'var(--dsw-alias-brand-primary)', strokeWidth: 2.3, strokeLinecap: 'round', opacity: 0.85 },
            h('circle', { cx: 112, cy: 72, r: 9 }),
            h('path', { d: 'M118.5 78.5l6 6' }),
          )
          : h('path', { d: 'M122 62l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8z', className: 'dsh-rb-artSpark' }),
      );
    }

    // ---- Styles: only DSH theme variables for color; the sole literal scrim is ::backdrop. ----

    const CSS_TEXT = `
.dsh-rb-page {
  display: flex; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-size: 14px; line-height: 1.5; text-align: left;
}
.dsh-rb-scroll { flex: 1; min-height: 0; overflow: auto; scrollbar-gutter: stable; }
.dsh-rb-content {
  box-sizing: border-box; display: flex; flex-direction: column; min-height: 100%;
  max-width: calc(960px + 2 * clamp(24px, 4vw, 48px)); margin: 0 auto;
  padding: 0 clamp(24px, 4vw, 48px) 48px;
}
.dsh-rb-header {
  display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between;
  gap: 16px; padding-top: 28px; margin-bottom: 20px;
}
[data-platform='darwin'] .dsh-rb-header { padding-top: calc(28px + var(--dsh-frame-top-clearance, 0px)); }
.dsh-rb-heading { flex: 1 1 320px; min-width: 0; }
.dsh-rb-titleRow { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.dsh-rb-titleIcon {
  display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px;
  border-radius: 8px; color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent);
}
.dsh-rb-title { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; letter-spacing: -0.01em; }
.dsh-rb-count {
  display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px;
  box-sizing: border-box; padding: 0 7px; border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums;
}
.dsh-rb-subtitle { margin: 6px 0 0; max-width: 640px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-rb-headerActions { display: flex; flex: none; align-items: center; gap: 8px; }

.dsh-rb-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-sizing: border-box;
  height: 32px; padding: 0 12px; border-radius: var(--dsw-radius-md, 8px);
  border: 0.5px solid transparent; background: transparent; color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap;
  cursor: pointer; transition: background-color .15s, border-color .15s, color .15s, opacity .15s, filter .15s;
}
.dsh-rb-btn:disabled { opacity: .42; cursor: not-allowed; }
.dsh-rb-btn:focus-visible, .dsh-rb-iconBtn:focus-visible, .dsh-rb-searchClear:focus-visible, .dsh-rb-toastClose:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px;
}
.dsh-rb-btn-outline {
  border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
}
.dsh-rb-btn-primary {
  border-color: transparent; background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-foreground);
}
.dsh-rb-btn-danger {
  border-color: var(--dsw-alias-border-l2);
  background: transparent; color: var(--dsw-alias-label-primary);
}
.dsh-rb-btn-danger svg { color: var(--dsw-alias-state-error-primary); }
.dsh-rb-btn-dangerSolid {
  border-color: transparent; background: var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-label-primary-foreground);
}
@media (hover: hover) {
  .dsh-rb-btn-outline:not(:disabled):hover { background: var(--dsw-alias-bg-layer-2); }
  .dsh-rb-btn-primary:not(:disabled):hover { filter: brightness(1.06); }
  .dsh-rb-btn-danger:not(:disabled):hover {
    background: var(--dsw-alias-bg-layer-2);
    border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 48%, var(--dsw-alias-border-l2));
  }
  .dsh-rb-btn-dangerSolid:not(:disabled):hover { filter: brightness(.94); }
}
.dsh-rb-iconBtn {
  display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 0;
  border-radius: var(--dsw-radius-md, 8px); border: 0.5px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary);
  cursor: pointer; transition: background-color .15s, color .15s, opacity .15s;
}
.dsh-rb-iconBtn:disabled { opacity: .45; cursor: not-allowed; }
@media (hover: hover) {
  .dsh-rb-iconBtn:not(:disabled):hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
}
.dsh-rb-spin { animation: dsh-rb-rotate .9s linear infinite; }

.dsh-rb-progress {
  position: relative; height: 2px; margin-bottom: 12px; border-radius: 2px; overflow: hidden;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
.dsh-rb-progress::after {
  content: ''; position: absolute; top: 0; bottom: 0; left: -35%; width: 35%; border-radius: inherit;
  background: var(--dsw-alias-brand-primary); animation: dsh-rb-slide 1.15s ease-in-out infinite;
}

.dsh-rb-toast {
  display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; margin-bottom: 12px;
  border-radius: var(--dsw-radius-md, 8px); border: 0.5px solid transparent; font-size: 13px; line-height: 20px;
}
.dsh-rb-toastSuccess {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 9%, var(--dsw-alias-bg-layer-1));
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 28%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dsh-rb-toastError {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1));
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 28%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dsh-rb-toastIcon { flex: none; margin-top: 2px; }
.dsh-rb-toastSuccess .dsh-rb-toastIcon { color: var(--dsw-alias-state-success-primary); }
.dsh-rb-toastError .dsh-rb-toastIcon { color: var(--dsw-alias-state-error-primary); }
.dsh-rb-toastText { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.dsh-rb-toastClose {
  flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px;
  margin: -2px -4px 0 0; padding: 0; border: 0; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary); cursor: pointer;
}
@media (hover: hover) { .dsh-rb-toastClose:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); } }

.dsh-rb-toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.dsh-rb-search { position: relative; display: flex; flex: 1; min-width: 0; align-items: center; }
.dsh-rb-searchIcon { position: absolute; left: 11px; display: inline-flex; color: var(--dsw-alias-label-secondary); pointer-events: none; }
.dsh-rb-searchInput {
  box-sizing: border-box; width: 100%; height: 36px; padding: 0 38px 0 34px;
  border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 13px; line-height: 20px; outline: none; transition: border-color .15s;
  appearance: none;
}
.dsh-rb-searchInput::-webkit-search-cancel-button,
.dsh-rb-searchInput::-webkit-search-decoration { -webkit-appearance: none; appearance: none; display: none; }
.dsh-rb-searchInput::placeholder { color: var(--dsw-alias-label-secondary); }
.dsh-rb-searchInput:focus { border-color: var(--dsw-alias-brand-primary); }
.dsh-rb-searchClear {
  position: absolute; right: 6px; display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: transparent;
  color: var(--dsw-alias-label-secondary); cursor: pointer;
}
@media (hover: hover) { .dsh-rb-searchClear:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); } }
.dsh-rb-stat { flex: none; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; white-space: nowrap; font-variant-numeric: tabular-nums; }

/* Reset the UA list indent; the 16px bleed aligns row icons with the title icon and search edge. */
.dsh-rb-list {
  margin: 0 -16px; padding: 0; list-style: none;
  overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-rb-row {
  display: flex; align-items: flex-start; gap: 14px; padding: 16px;
  border-top: 0.5px solid var(--dsw-alias-border-l1); transition: background-color .15s;
}
.dsh-rb-row:first-child { border-top: 0; }
@media (hover: hover) { .dsh-rb-row:hover { background: var(--dsw-alias-bg-layer-2); } }
.dsh-rb-rowIcon {
  flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px;
  border-radius: 10px; color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 9%, transparent);
}
.dsh-rb-rowBody { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; padding-top: 1px; }
.dsh-rb-rowTitle {
  margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 22px; font-weight: 500;
}
.dsh-rb-rowMeta {
  display: flex; flex-wrap: wrap; align-items: center; gap: 3px 8px;
  color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px;
}
.dsh-rb-metaItem { display: inline-flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; }
.dsh-rb-metaText { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-rb-sep { opacity: .55; }
.dsh-rb-path {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px;
}
.dsh-rb-status { display: flex; align-items: flex-start; gap: 6px; margin-top: 1px; font-size: 12px; line-height: 18px; }
.dsh-rb-statusDot { flex: none; width: 6px; height: 6px; margin-top: 6px; border-radius: 50%; background: currentColor; }
.dsh-rb-statusWarn { color: var(--dsw-alias-label-primary); }
.dsh-rb-statusWarn .dsh-rb-statusDot { background: var(--dsw-alias-state-warn-primary); }
.dsh-rb-statusIdle { color: var(--dsw-alias-label-secondary); }
.dsh-rb-statusError { color: var(--dsw-alias-label-primary); }
.dsh-rb-statusError .dsh-rb-statusDot { background: var(--dsw-alias-state-error-primary); }
.dsh-rb-rowActions { flex: none; display: flex; align-items: center; gap: 8px; }

.dsh-rb-empty {
  display: flex; flex-direction: column; align-items: center; padding: 52px 24px 58px;
  border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1);
  text-align: center;
}
.dsh-rb-emptyTitle { margin: 14px 0 0; font-size: 15px; line-height: 22px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dsh-rb-emptyDesc { margin: 4px 0 0; max-width: 390px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-rb-empty .dsh-rb-btn { margin-top: 16px; }
.dsh-rb-emptyError .dsh-rb-emptyTitle { color: var(--dsw-alias-label-primary); }

.dsh-rb-loadingHint { margin: 0 0 10px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-rb-skeleton {
  margin: 0 -16px;
  overflow: hidden; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1);
}
.dsh-rb-skRow { display: flex; align-items: center; gap: 14px; padding: 18px 16px; border-top: 0.5px solid var(--dsw-alias-border-l1); }
.dsh-rb-skRow:first-child { border-top: 0; }
.dsh-rb-skIcon { flex: none; width: 40px; height: 40px; border-radius: 10px; background: var(--dsw-alias-bg-layer-2); animation: dsh-rb-pulse 1.5s ease-in-out infinite; }
.dsh-rb-skLines { flex: 1; display: flex; flex-direction: column; gap: 8px; }
.dsh-rb-skLine { height: 11px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); animation: dsh-rb-pulse 1.5s ease-in-out infinite; }
.dsh-rb-skLineShort { width: 42%; }
.dsh-rb-skLineMedium { width: 68%; }
.dsh-rb-skActions { flex: none; width: 120px; height: 30px; border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-2); animation: dsh-rb-pulse 1.5s ease-in-out infinite; }

.dsh-rb-artDisc { fill: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-2)); }
.dsh-rb-artRing { stroke: var(--dsw-alias-border-l2); opacity: .68; }
.dsh-rb-artBin { stroke: var(--dsw-alias-brand-primary); }
.dsh-rb-artAccent { fill: var(--dsw-alias-state-warn-primary); opacity: .9; }
.dsh-rb-artSoft { fill: var(--dsw-alias-state-success-primary); opacity: .55; }
.dsh-rb-artSpark { fill: var(--dsw-alias-brand-primary); opacity: .22; }

.dsh-rb-dialog {
  box-sizing: border-box; width: min(520px, calc(100vw - 32px)); max-width: none; max-height: calc(100vh - 32px);
  margin: auto; padding: 0; overflow: auto; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 16px;
  background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary);
  box-shadow: 0 20px 60px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent);
}
.dsh-rb-dialog::backdrop { background: rgba(0, 0, 0, .46); }
.dsh-rb-dialogInner { display: flex; flex-direction: column; gap: 12px; padding: 24px; }
.dsh-rb-dialogIcon {
  display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px;
  border-radius: 999px; color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent);
}
.dsh-rb-dialogTitle { margin: 2px 0 0; font-size: 17px; line-height: 24px; font-weight: 600; }
.dsh-rb-dialogLead { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-rb-confirmItem {
  display: flex; align-items: center; gap: 10px; min-width: 0; padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-2);
}
.dsh-rb-confirmItemIcon { flex: none; display: inline-flex; color: var(--dsw-alias-brand-primary); }
.dsh-rb-confirmItemBody { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.dsh-rb-confirmItemTitle { overflow-wrap: anywhere; font-size: 13px; line-height: 20px; font-weight: 500; }
.dsh-rb-confirmItemMeta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dsh-rb-artifactBox {
  display: flex; flex-direction: column; min-height: 0; overflow: hidden;
  border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-2);
}
.dsh-rb-artifactHead {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px;
}
.dsh-rb-artifactCount { flex: none; font-variant-numeric: tabular-nums; }
.dsh-rb-artifactList { max-height: 164px; margin: 0; padding: 4px 0; overflow: auto; list-style: none; }
.dsh-rb-artifactList li {
  padding: 4px 10px; overflow-wrap: anywhere; color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace; font-size: 11.5px; line-height: 17px;
}
.dsh-rb-artifactKept { margin: 0; padding: 8px 10px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dsh-rb-artifactKept { border-top: 0.5px solid var(--dsw-alias-border-l1); }
.dsh-rb-warning {
  margin: 0; padding: 10px 12px; border-radius: 10px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
  color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px;
}
.dsh-rb-confirmNote { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.dsh-rb-dialogError {
  display: flex; align-items: flex-start; gap: 7px; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px;
}
.dsh-rb-dialogError svg { margin-top: 2px; color: var(--dsw-alias-state-error-primary); }
.dsh-rb-dialogActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 6px; }

@keyframes dsh-rb-rotate { to { transform: rotate(360deg); } }
@keyframes dsh-rb-slide { from { left: -35%; } to { left: 100%; } }
@keyframes dsh-rb-pulse { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .dsh-rb-spin, .dsh-rb-progress::after, .dsh-rb-skIcon, .dsh-rb-skLine, .dsh-rb-skActions { animation: none; }
  .dsh-rb-progress::after { left: 0; width: 55%; }
}
@media (max-width: 720px) {
  .dsh-rb-row { flex-wrap: wrap; gap: 12px; }
  .dsh-rb-rowBody { flex-basis: calc(100% - 56px); }
  .dsh-rb-rowActions { box-sizing: border-box; width: 100%; padding-left: 54px; justify-content: flex-start; }
  .dsh-rb-skActions { display: none; }
}
@media (max-width: 520px) {
  .dsh-rb-content { padding-inline: 20px; }
  .dsh-rb-headerActions { width: 100%; }
  .dsh-rb-toolbar { flex-wrap: wrap; gap: 8px; }
  .dsh-rb-stat { width: 100%; padding-left: 2px; }
  .dsh-rb-dialogInner { padding: 20px; }
}
`;

    // ---- Components ----

    function RowStatus({ reason, t }) {
      if (!reason) return null;
      const cls = reason === 'unsupported'
        ? 'dsh-rb-status dsh-rb-statusError'
        : reason === 'running'
          ? 'dsh-rb-status dsh-rb-statusWarn'
          : 'dsh-rb-status dsh-rb-statusIdle';
      return h('div', { className: cls, role: 'status' },
        h('span', { className: 'dsh-rb-statusDot', 'aria-hidden': true }),
        h('span', null, blockReasonText(reason, t)),
      );
    }

    function RecycleBinRow({ item, t, busy, blocked, onRestore, onRequestDelete }) {
      const title = displayTitle(item, t);
      const created = formatCreated(item.createdAt);
      const createdText = created ? fmt(t('createdAt'), { date: created }) : null;
      const tracking = item.artifactTracking;
      const trackedText = tracking && tracking.tracked && (tracking.recordedFiles > 0 || tracking.completedTurns > 0)
        ? (tracking.recordedFiles > 0 ? fmt(t('trackedFiles'), { count: tracking.recordedFiles }) : t('trackedZero'))
        : null;
      const restoring = busy && busy.id === item.id && busy.action === 'restore';
      const disabled = Boolean(busy) || blocked;
      return h('li', { className: 'dsh-rb-row' },
        h('span', { className: 'dsh-rb-rowIcon', 'aria-hidden': true }, h(RecycleBinGlyph, { size: 22 })),
        h('div', { className: 'dsh-rb-rowBody' },
          h('div', { className: 'dsh-rb-rowTitle', title }, title),
          h('div', { className: 'dsh-rb-rowMeta' },
            h('span', { className: 'dsh-rb-metaItem' },
              h(FolderIcon, { size: 13 }),
              h('span', { className: 'dsh-rb-metaText' }, workspaceLabel(item, t)),
            ),
            createdText ? h('span', { className: 'dsh-rb-sep', 'aria-hidden': true }, '·') : null,
            createdText ? h('span', null, createdText) : null,
            trackedText ? h('span', { className: 'dsh-rb-sep', 'aria-hidden': true }, '·') : null,
            trackedText ? h('span', null, trackedText) : null,
            tracking && tracking.hasGaps ? h('span', {
              className: 'dsh-rb-metaItem', style: { color: 'var(--dsw-alias-state-warn-primary)' },
            }, t('trackedGap')) : null,
          ),
          item.workspacePath ? h('div', { className: 'dsh-rb-path', title: item.workspacePath }, item.workspacePath) : null,
          h(RowStatus, { reason: item.blockReason, t }),
        ),
        h('div', { className: 'dsh-rb-rowActions' },
          h('button', {
            type: 'button', className: 'dsh-rb-btn dsh-rb-btn-primary',
            disabled, 'aria-busy': restoring ? true : undefined,
            'data-dsh-rb-action': 'restore', 'data-dsh-rb-session': item.id,
            onClick: () => onRestore(item),
          }, restoring ? null : h(RestoreIcon, { size: 15 }), restoring ? t('restoring') : t('restore')),
          h('button', {
            type: 'button', className: 'dsh-rb-btn dsh-rb-btn-danger',
            disabled: disabled || !item.canDelete,
            title: item.canDelete ? undefined : blockReasonHint(item.blockReason, t),
            onClick: () => onRequestDelete(item),
          }, h(TrashIcon, { size: 15 }), t('deleteForever')),
        ),
      );
    }

    function EmptyState({ kind, t, onAction, actionLabel }) {
      return h('div', { className: 'dsh-rb-empty' },
        h(EmptyArt, { kind }),
        h('h2', { className: 'dsh-rb-emptyTitle' }, kind === 'search' ? t('noResultsTitle') : t('emptyTitle')),
        h('p', { className: 'dsh-rb-emptyDesc' }, kind === 'search' ? t('noResultsDescription') : t('emptyDescription')),
        h('button', {
          type: 'button', className: 'dsh-rb-btn dsh-rb-btn-outline',
          'data-dsh-rb-action': kind === 'search' ? 'clear-search' : 'empty-back',
          onClick: onAction,
        }, actionLabel),
      );
    }

    function LoadingState({ t }) {
      return h(React.Fragment, null,
        h('p', { className: 'dsh-rb-loadingHint', role: 'status' }, t('loading')),
        h('div', { className: 'dsh-rb-skeleton', 'aria-hidden': true },
          [0, 1, 2].map(index => h('div', { key: index, className: 'dsh-rb-skRow' },
            h('div', { className: 'dsh-rb-skIcon' }),
            h('div', { className: 'dsh-rb-skLines' },
              h('div', { className: 'dsh-rb-skLine dsh-rb-skLineMedium', style: { animationDelay: `${index * 120}ms` } }),
              h('div', { className: 'dsh-rb-skLine dsh-rb-skLineShort', style: { animationDelay: `${index * 120}ms` } }),
            ),
            h('div', { className: 'dsh-rb-skActions' }),
          )),
        ),
      );
    }

    function ErrorState({ t, message, onRetry }) {
      return h('div', { className: 'dsh-rb-empty dsh-rb-emptyError', role: 'alert' },
        h(EmptyArt, { kind: 'search' }),
        h('h2', { className: 'dsh-rb-emptyTitle' }, t('loadErrorTitle')),
        h('p', { className: 'dsh-rb-emptyDesc' }, message),
        h('button', { type: 'button', className: 'dsh-rb-btn dsh-rb-btn-outline', onClick: onRetry }, h(RefreshIcon, { size: 15 }), t('retry')),
      );
    }

    function Toast({ toast, t, onDismiss }) {
      if (!toast) return null;
      const success = toast.kind === 'success';
      const text = success ? toast.text : (typeof toast.text === 'string' ? toast.text : describeError(toast.error, t));
      return h('div', { className: `dsh-rb-toast ${success ? 'dsh-rb-toastSuccess' : 'dsh-rb-toastError'}`, role: success ? 'status' : 'alert' },
        h('span', { className: 'dsh-rb-toastIcon', 'aria-hidden': true }, success ? h(CheckCircleIcon, { size: 16 }) : h(AlertCircleIcon, { size: 16 })),
        h('span', { className: 'dsh-rb-toastText' }, text),
        h('button', { type: 'button', className: 'dsh-rb-toastClose', onClick: onDismiss, title: t('dismiss'), 'aria-label': t('dismiss') }, h(CloseIcon, { size: 14 })),
      );
    }

    function ConfirmDialog({ item, t, deleting, errorText, onCancel, onConfirm }) {
      const dialogRef = useRef(null);
      useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return undefined;
        if (typeof dialog.showModal === 'function') {
          if (!dialog.open) dialog.showModal();
        } else if (!dialog.hasAttribute('open')) {
          dialog.setAttribute('open', '');
        }
        return () => {
          if (dialog.open && typeof dialog.close === 'function') dialog.close();
        };
      }, []);
      const title = displayTitle(item, t);
      const preview = item.preview || null;
      const files = preview && Array.isArray(preview.files) ? preview.files : [];
      const kept = preview && Array.isArray(preview.kept) ? preview.kept : [];
      const gaps = preview && Array.isArray(preview.gaps) ? preview.gaps : [];
      const directories = preview && Array.isArray(preview.directories) ? preview.directories : [];
      const tracked = Boolean(preview && preview.tracked);
      const hasArtifacts = files.length > 0 || directories.length > 0;
      const confirmLabel = hasArtifacts ? t('confirmDeleteArtifacts') : t('confirmDelete');
      const busyLabel = hasArtifacts ? t('confirmBusyArtifacts') : t('confirmBusy');
      return h('dialog', {
        ref: dialogRef,
        className: 'dsh-rb-dialog',
        'aria-labelledby': 'dsh-rb-dialog-title',
        'aria-describedby': 'dsh-rb-dialog-body',
        onCancel: (event) => { event.preventDefault(); if (!deleting) onCancel(); },
        onClick: (event) => { if (event.target === event.currentTarget && !deleting) onCancel(); },
      },
        h('div', { className: 'dsh-rb-dialogInner' },
          h('span', { className: 'dsh-rb-dialogIcon', 'aria-hidden': true }, h(TrashIcon, { size: 20 })),
          h('h2', { id: 'dsh-rb-dialog-title', className: 'dsh-rb-dialogTitle' }, t('confirmTitle')),
          h('p', { className: 'dsh-rb-dialogLead' }, t('confirmLead')),
          h('div', { className: 'dsh-rb-confirmItem' },
            h('span', { className: 'dsh-rb-confirmItemIcon', 'aria-hidden': true }, h(RecycleBinGlyph, { size: 18 })),
            h('div', { className: 'dsh-rb-confirmItemBody' },
              h('div', { className: 'dsh-rb-confirmItemTitle', title }, title),
              h('div', { className: 'dsh-rb-confirmItemMeta' }, workspaceLabel(item, t)),
            ),
          ),
          h('p', { id: 'dsh-rb-dialog-body', className: 'dsh-rb-warning' },
            !tracked
              ? t('confirmRecordsOnly')
              : (files.length === 0 && directories.length === 0
                ? t('confirmNoArtifacts')
                : (files.length === 0 ? t('confirmDirsOnly') : t('confirmBody')))),
          preview && !tracked ? h('p', { className: 'dsh-rb-confirmNote' }, t('confirmUntracked')) : null,
          tracked && files.length > 0 ? h('div', { className: 'dsh-rb-artifactBox' },
            h('div', { className: 'dsh-rb-artifactHead' },
              h('span', null, t('artifactBoxLabel')),
              h('span', { className: 'dsh-rb-artifactCount' }, fmt(t('totalCount'), { count: files.length })),
            ),
            h('ul', { className: 'dsh-rb-artifactList', 'aria-label': t('artifactBoxLabel') },
              files.map(file => h('li', { key: file.path }, file.path)),
            ),
            directories.length > 0 ? h('p', { className: 'dsh-rb-artifactKept' }, fmt(t('artifactDirectories'), { count: directories.length })) : null,
            kept.length > 0 ? h('p', { className: 'dsh-rb-artifactKept' }, fmt(t('confirmKept'), { count: kept.length })) : null,
          ) : null,
          tracked && files.length === 0 && directories.length > 0 ? h('p', { className: 'dsh-rb-confirmNote' }, fmt(t('artifactDirectories'), { count: directories.length })) : null,
          tracked && kept.length > 0 && files.length === 0 ? h('p', { className: 'dsh-rb-confirmNote' }, fmt(t('confirmKept'), { count: kept.length })) : null,
          tracked && gaps.length > 0 ? h('p', { className: 'dsh-rb-confirmNote' }, preview.completedTurns > 0 ? t('confirmGaps') : t('confirmScanIncomplete')) : null,
          h('p', { className: 'dsh-rb-confirmNote' }, t('confirmNote')),
          errorText ? h('div', { className: 'dsh-rb-dialogError', role: 'alert' }, h(AlertCircleIcon, { size: 16 }), h('span', null, errorText)) : null,
          h('div', { className: 'dsh-rb-dialogActions' },
            h('button', { type: 'button', className: 'dsh-rb-btn dsh-rb-btn-outline', disabled: deleting, onClick: onCancel }, t('confirmCancel')),
            h('button', { type: 'button', className: 'dsh-rb-btn dsh-rb-btn-dangerSolid', disabled: deleting, 'aria-busy': deleting ? true : undefined, onClick: onConfirm }, deleting ? busyLabel : confirmLabel),
          ),
        ),
      );
    }

    function createRecycleBinPage(ctx) {
      return function RecycleBinPage(props) {
        const t = typeof props.t === 'function' ? props.t : ctx.locale.bind(NS);
        const connection = ctx.connection;
        const layout = ctx.layout;

        const [phase, setPhase] = useState('loading');
        const [items, setItems] = useState([]);
        const [fatal, setFatal] = useState(null);
        const [refreshing, setRefreshing] = useState(false);
        const [query, setQuery] = useState('');
        const [busy, setBusy] = useState(null);
        const [pendingDelete, setPendingDelete] = useState(null);
        const [deleting, setDeleting] = useState(false);
        const [deleteError, setDeleteError] = useState(null);
        const [toast, setToast] = useState(null);

        const aliveRef = useRef(true);
        const sequenceRef = useRef(0);
        const rootRef = useRef(null);
        // After a successful row removal, move keyboard focus deliberately:
        // next logical row's Restore button, or the nearest recovery action.
        const focusRequestRef = useRef(null);
        const tRef = useRef(t);
        tRef.current = t;

        const load = useCallback(async (mode) => {
          const sequence = ++sequenceRef.current;
          if (mode === 'initial') setPhase('loading');
          else if (mode === 'refresh') setRefreshing(true);
          const result = await callRpc(connection, 'list', {});
          if (!aliveRef.current || sequence !== sequenceRef.current) return;
          if (result.ok && result.value && Array.isArray(result.value.items)) {
            setItems(result.value.items);
            setPhase('ready');
            setFatal(null);
          } else {
            const error = result.ok ? { code: 'internal', message: 'Malformed list response.' } : result.error;
            if (mode === 'initial') { setFatal(error || { code: 'internal' }); setPhase('error'); }
            else if (mode === 'refresh') setToast({ kind: 'error', text: fmt(tRef.current('toastRefreshFailed'), { reason: describeError(error, tRef.current) }) });
          }
          setRefreshing(false);
        }, [connection]);

        useEffect(() => {
          aliveRef.current = true;
          void load('initial');
          return () => { aliveRef.current = false; sequenceRef.current++; };
        }, [load]);

        useEffect(() => {
          if (!toast || toast.kind !== 'success') return undefined;
          const timer = setTimeout(() => setToast(null), 4800);
          return () => clearTimeout(timer);
        }, [toast]);

        const refresh = useCallback(() => {
          if (busy || deleting || refreshing || phase === 'loading') return;
          void load(phase === 'error' ? 'initial' : 'refresh');
        }, [busy, deleting, refreshing, phase, load]);

        const handleRestore = async (item) => {
          if (busy || deleting) return;
          setBusy({ id: item.id, action: 'restore' });
          setToast(null);
          const result = await callRpc(connection, 'restore', { sessionId: item.id });
          if (!aliveRef.current) return;
          setBusy(null);
          const title = displayTitle(item, t);
          if (result.ok) {
            const index = filtered.findIndex(candidate => candidate.id === item.id);
            const remaining = filtered.filter(candidate => candidate.id !== item.id);
            focusRequestRef.current = { sessionId: remaining[Math.min(Math.max(index, 0), remaining.length - 1)]?.id ?? null };
            setItems(current => current.filter(candidate => candidate.id !== item.id));
            setToast({ kind: 'success', text: fmt(t('toastRestored'), { title }) });
          } else {
            setToast({ kind: 'error', text: fmt(t('toastRestoreFailed'), { title, reason: describeError(result.error, t) }) });
            void load('quiet');
          }
        };

        const requestDelete = async (item) => {
          if (busy || deleting || !item.canDelete) return;
          setDeleteError(null);
          setToast(null);
          setBusy({ id: item.id, action: 'inspect' });
          const result = await callRpc(connection, 'inspect', { sessionId: item.id });
          if (!aliveRef.current) return;
          setBusy(null);
          if (result.ok && result.value) {
            setPendingDelete({ ...item, preview: result.value });
          } else {
            setToast({
              kind: 'error',
              text: fmt(t('toastPreviewFailed'), {
                title: displayTitle(item, t),
                reason: describeError(result.error, t),
              }),
            });
            void load('quiet');
          }
        };

        const cancelDelete = () => {
          if (deleting) return;
          setPendingDelete(null);
          setDeleteError(null);
        };

        const confirmDelete = async () => {
          if (!pendingDelete || deleting) return;
          const item = pendingDelete;
          setDeleting(true);
          setDeleteError(null);
          const result = await callRpc(connection, 'delete', {
            sessionId: item.id,
            confirmationToken: item.preview && item.preview.token ? item.preview.token : null,
          });
          // The deletion is already committed on the Host. Refresh even if this
          // panel unmounted while awaiting the RPC, so the sidebar does not keep
          // a stale "Ungrouped" row for a cold session.
          if (result.ok) refreshSessionList(ctx);
          if (!aliveRef.current) return;
          setDeleting(false);
          if (result.ok) {
            const index = filtered.findIndex(candidate => candidate.id === item.id);
            const remaining = filtered.filter(candidate => candidate.id !== item.id);
            focusRequestRef.current = { sessionId: remaining[Math.min(Math.max(index, 0), remaining.length - 1)]?.id ?? null };
            setPendingDelete(null);
            setItems(current => current.filter(candidate => candidate.id !== item.id));
            const title = displayTitle(item, t);
            const cleanup = result.value && result.value.cleanup;
            const removedFiles = cleanup && Array.isArray(cleanup.deletedFiles) ? cleanup.deletedFiles.length : 0;
            const removedDirs = cleanup && Array.isArray(cleanup.deletedDirectories) ? cleanup.deletedDirectories.length : 0;
            const previewKeptCount = item.preview && Array.isArray(item.preview.kept) ? item.preview.kept.length : 0;
            const keptFiles = previewKeptCount + (cleanup && Array.isArray(cleanup.keptFiles) ? cleanup.keptFiles.length : 0);
            const failedItems = (cleanup && Array.isArray(cleanup.failedFiles) ? cleanup.failedFiles.length : 0)
              + (cleanup && Array.isArray(cleanup.failedDirectories) ? cleanup.failedDirectories.length : 0);
            if (result.value && result.value.cleanupPending) {
              setToast({
                kind: 'error',
                text: fmt(t('toastDeletedPending'), { title, count: failedItems || 1 }),
              });
            } else if (result.value && result.value.storageCleanupPending) {
              setToast({ kind: 'error', text: fmt(t('toastStoragePending'), { title }) });
            } else if (cleanup && cleanup.tracked) {
              setToast({
                kind: 'success',
                text: keptFiles > 0
                  ? fmt(t('toastDeletedKept'), { title, files: removedFiles, kept: keptFiles })
                  : fmt(t('toastDeletedClean'), { title, files: removedFiles, dirs: removedDirs }),
              });
            } else {
              setToast({ kind: 'success', text: fmt(t('toastDeleted'), { title }) });
            }
          } else {
            const error = result.error || { code: 'internal' };
            if (error.code === 'confirmation-required' && error.details && error.details.artifacts) {
              setPendingDelete(current => current && current.id === item.id
                ? { ...current, preview: error.details.artifacts }
                : current);
              setDeleteError({ code: 'confirmation-required' });
            } else {
              setDeleteError(error);
            }
            void load('quiet');
          }
        };

        const filtered = useMemo(() => {
          const needle = query.trim().toLowerCase();
          if (!needle) return items;
          return items.filter((item) => {
            const haystack = [item.title, item.workspaceTitle, item.workspacePath, item.id]
              .filter(value => typeof value === 'string').join('\n').toLowerCase();
            return haystack.includes(needle);
          });
        }, [items, query]);

        useEffect(() => {
          const request = focusRequestRef.current;
          if (!request) return;
          focusRequestRef.current = null;
          const root = rootRef.current;
          if (!root) return;
          let target = null;
          if (request.sessionId) {
            for (const button of root.querySelectorAll('[data-dsh-rb-action="restore"]')) {
              if (button.dataset.dshRbSession === request.sessionId) { target = button; break; }
            }
          }
          if (!target) {
            for (const selector of [
              '[data-dsh-rb-action="restore"]',
              '[data-dsh-rb-action="clear-search"]',
              '[data-dsh-rb-action="empty-back"]',
              '[data-dsh-rb-action="header-back"]',
            ]) {
              target = root.querySelector(selector);
              if (target) break;
            }
          }
          if (target && typeof target.focus === 'function') target.focus();
        }, [items, phase, query]);

        const goBack = () => { if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null); };
        const isWorking = phase === 'loading' || refreshing || busy !== null || deleting;
        const count = items.length;
        const showToolbar = phase === 'ready' && count > 0;
        const normalizedQuery = query.trim();

        let body;
        if (phase === 'loading') {
          body = h(LoadingState, { t });
        } else if (phase === 'error') {
          body = h(ErrorState, { t, message: describeError(fatal, t), onRetry: () => void load('initial') });
        } else if (count === 0) {
          body = h(EmptyState, { kind: 'empty', t, onAction: goBack, actionLabel: t('emptyAction') });
        } else {
          body = h(React.Fragment, null,
            h('div', { className: 'dsh-rb-toolbar' },
              h('div', { className: 'dsh-rb-search' },
                h('span', { className: 'dsh-rb-searchIcon', 'aria-hidden': true }, h(SearchIcon, { size: 15 })),
                h('input', {
                  type: 'search', className: 'dsh-rb-searchInput', value: query,
                  placeholder: t('searchPlaceholder'), 'aria-label': t('searchLabel'),
                  autoComplete: 'off', spellCheck: false,
                  onChange: event => setQuery(event.target.value),
                  onKeyDown: (event) => { if (event.key === 'Escape' && query.length > 0) { event.stopPropagation(); setQuery(''); } },
                }),
                query.length > 0 ? h('button', {
                  type: 'button', className: 'dsh-rb-searchClear', title: t('clearSearch'), 'aria-label': t('clearSearch'),
                  'data-dsh-rb-action': 'clear-search',
                  onClick: () => setQuery(''),
                }, h(CloseIcon, { size: 13 })) : null,
              ),
              h('span', { className: 'dsh-rb-stat', 'aria-live': 'polite' },
                normalizedQuery
                  ? fmt(t('searchResults'), { count: filtered.length })
                  : `${t('sortHint')} · ${fmt(t('totalCount'), { count })}`,
              ),
            ),
            filtered.length === 0
              ? h(EmptyState, { kind: 'search', t, onAction: () => setQuery(''), actionLabel: t('noResultsAction') })
              : h('ul', { className: 'dsh-rb-list', 'aria-label': t('pageTitle') },
                filtered.map(item => h(RecycleBinRow, {
                  key: item.id, item, t, busy, blocked: busy !== null || deleting,
                  onRestore: handleRestore, onRequestDelete: requestDelete,
                }))),
          );
        }

        return h(React.Fragment, null,
          h('style', null, CSS_TEXT),
          h('div', { className: 'dsh-rb-page', ref: rootRef },
            h('div', { className: 'dsh-rb-scroll' },
              h('div', { className: 'dsh-rb-content' },
                h('header', { className: 'dsh-rb-header' },
                  h('div', { className: 'dsh-rb-heading' },
                    h('div', { className: 'dsh-rb-titleRow' },
                      h('span', { className: 'dsh-rb-titleIcon', 'aria-hidden': true }, h(RecycleBinGlyph, { size: 18 })),
                      h('h1', { className: 'dsh-rb-title' }, t('pageTitle')),
                      phase === 'ready' ? h('span', { className: 'dsh-rb-count', title: fmt(t('totalCount'), { count }) }, count) : null,
                    ),
                    h('p', { className: 'dsh-rb-subtitle' }, t('subtitle')),
                  ),
                  h('div', { className: 'dsh-rb-headerActions' },
                    h('button', { type: 'button', className: 'dsh-rb-btn dsh-rb-btn-outline', 'data-dsh-rb-action': 'header-back', onClick: goBack }, h(ArrowLeftIcon, { size: 15 }), t('backToConversation')),
                    h('button', {
                      type: 'button', className: 'dsh-rb-iconBtn', onClick: refresh, title: t('refresh'), 'aria-label': t('refresh'),
                      disabled: phase === 'loading' || refreshing || busy !== null || deleting,
                    }, h('span', { className: refreshing ? 'dsh-rb-spin' : undefined, style: { display: 'inline-flex' } }, h(RefreshIcon, { size: 16 }))),
                  ),
                ),
                isWorking ? h('div', { className: 'dsh-rb-progress', role: 'progressbar', 'aria-label': t('working') }) : null,
                h(Toast, { toast, t, onDismiss: () => setToast(null) }),
                body,
              ),
            ),
            pendingDelete ? h(ConfirmDialog, {
              item: pendingDelete, t, deleting,
              errorText: deleteError ? describeError(deleteError, t) : null,
              onCancel: cancelDelete, onConfirm: confirmDelete,
            }) : null,
          ),
        );
      };
    }

    return {
      inject: ['slots', 'locale', 'layout', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-recycle-bin: dictionaries');
        const t = ctx.locale.bind(NS);
        const RecycleBinPage = createRecycleBinPage(ctx);

        function SidebarIcon({ size = 16 }) {
          return h(RecycleBinGlyph, { size });
        }

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, RecycleBinPage));

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          label: () => t('panel'),
          locale: NS,
        }, SidebarIcon));
      },
    };
  },
});
