# 回收站（DSH 插件）

为 DeepSeek Harness 的左侧栏添加「回收站」入口，用来管理已经归档的项目（DSH 中归档的对象是会话）。

## 功能

- 列出已归档且仍存在的项目，显示标题、所属工作区、工作区路径和创建时间。
- 支持按标题、工作区、路径或会话 ID 搜索。
- **还原**：立即取消归档，项目回到原工作区与原来的位置。
- **永久删除**：弹出确认对话框说明后果；确认后先释放该归档会话闲置的驻留 Agent，再删除会话自己的日志目录，并从工作区的归档集合和会话归属中移除。不会删除工作区目录、项目文件夹、本地文件或共享附件。
- 保持宿主主题（浅色/深色）和简体中文/英文界面；支持窄屏布局、键盘焦点、Esc 取消、错误提示与成功通知。

## 使用

1. 在左侧栏点击 **回收站**（图标为垃圾桶）。
2. 在列表中找到项目：
   - 点击 **还原** 将项目送回工作区。
   - 点击 **永久删除**，阅读确认对话框后再次点击 **永久删除**。此操作不可恢复。
3. 点击 **返回会话** 可回到普通对话界面。

## 删除范围（重要）

- 本插件处理的是 DSH 的**已归档会话**（界面里显示为项目/对话）。永久删除移除的是该会话在 DSH 会话存储中的专属目录，例如 `sessions/<项目路径编码>/<会话ID>/`，以及工作区注册表中的这一条会话引用。
- **不会删除**工作区目录、项目源码、文档、Git 仓库或其中任何本地文件；也**不会删除**同一工作区下的其他会话、其他工作区的数据或共享附件。工作区目录本身和工作区注册记录都会保留。
- 因此，如果你期望的是“归档项目后把磁盘上的项目文件夹一起删掉”，当前插件有意不这样做；那需要单独设计、逐项授权并在 DSH 之外处理。当前实现只清理 DSH 自己的归档会话记录。

## 安全边界与已知限制

- 只有位于归档集合中的项目才能被永久删除；接口会拒绝任何未归档会话、活动任务和无效 ID。
- 永久删除仅移除**会话记录**（消息、工具调用、标题等）与工作区引用。它不删除工作区目录中的文件，也不清理可能被其他会话共用的附件。DSH 的全文检索索引与投影缓存是其自行维护的派生数据，会在后续读取时自行对账。
- 如果归档项目仍在运行，或还有属于它的活动工作（回合、子代理、后台任务、排程），列表会显示原因并禁用删除；请先结束运行。对于已归档但仍在当前进程中闲置的 Agent，插件会在删除前通过其按会话标记的生命周期 effect 执行与 `AgentHandle.dispose()` 相同的清理（取消、结算、关闭会话写入器、注销 Agent 与会话），确认已释放后才调用 DSH 0.4 的 `sessionPersistence.reserveDeletion(sessionId)`。如果当前 DSH 版本的这一内部布局不可用，插件会保守地拒绝删除并提示重启，而不是猜测或强删。还原不受这些限制。
- 永久删除要求当前会话存储后端声明 `capabilities().delete === true` 并实现 `reserveDeletion()`。DSH 0.4 的 JSONL 后端满足这一条件；不支持删除的后端（例如内置 SQLite 后端）会将归档项显示为不支持删除，而不会冒险直接改文件。
- 插件只注册一个带身份验证的 DSH Connection RPC 通道 `/dsh-recycle-bin`（`list`、`restore`、`delete`）以及一个左侧栏入口和主面板，不修改模型提示词、工具列表或预设。
- 删除前会校验目标必须已归档、无运行中或活动工作；随后取得 DSH 持久化后端的删除预留（持有写锁和跨进程锁），移除工作区的归档与会话归属引用，再调用预留的 `delete()` 由 DSH 后端移出并清理该会话的专属存储。若注册表写入或后端删除失败，会恢复工作区成员与归档顺序并释放预留。插件不再自行拼接、移动或递归删除会话目录；工作区目录、项目文件和其他会话不会进入插件的删除路径。隔离测试会对比删除前后的完整临时目录树，确认除目标会话目录外每个文件和目录逐字节不变。

## 兼容性

面向运行中的 DeepSeek Harness `0.4.0-alpha.1` 迁移并验证（`engines.dsh: ^0.4.0-alpha.1`）。本版本使用 0.4 的工作区 `environments` 与会话存储删除预留接口，不再支持 0.3.x。

## 可视化验证（1.0.0 历史记录）

以下三张验证图位于 `screenshots/`，原始截图与完整记录位于 `verification/`（说明见 `verification/README.md`）。它们记录 1.0.0 时期的手动 staging 流程，保留作为合成数据上的文件隔离证据，未针对 1.1.0 重制；当前删除路径已改用 DSH 0.4 后端自己的预留、重命名与残留清理。

- `screenshots/verification-07-relationship-map.png`：归档 SessionId → `sessionPersistence` 快照的 `location.path` → 会话专属目录的关系图，以及插件确认相关性的 6 道校验。
- `screenshots/verification-08-sessions-before-after.png`：同一合成项目目录删除前后的 Windows Explorer 截图。目标 `session-demo-target` 消失，兄弟会话 `session-demo-sibling` 保留；实际 Host 服务返回 `deleted: true`。
- `screenshots/verification-09-project-files-and-hashes.png`：删除后项目源码、文档、生成报告仍在；前后 SHA-256 完全一致；工作区注册表只移除目标会话的引用。

验证使用隔离的合成测试数据（`verification/demo`），不会触碰真实 `~/.dsh` 中的用户归档或用户项目。
验证截图左侧的个人导航快捷方式已遮白，文件列表、地址栏与哈希表保持原样；真实 DSH 界面的三张截图（含真实项目名/路径）仅在本地保留，不纳入版本库。

## 开发与测试

```powershell
node --test tests/*.test.mjs
```

测试使用临时目录和 DSH 0.4 形态的假注册表/持久化对象，覆盖 `environments` 目录解析、列出、还原、删除预留、能力检查、错误分支、成员/归档顺序回滚及旧版 staging 清理，不会动真实用户数据。

---

# Recycle bin (DSH plugin)

Adds a **Recycle bin** entry to the left sidebar for managing archived DeepSeek Harness projects (DSH archives sessions).

- Lists archived items that still exist, with title, workspace, path, and creation time.
- Search across titles, workspaces, paths, and session IDs.
- **Restore** immediately unarchives an item and returns it to its recorded workspace position.
- **Delete forever** asks for confirmation, then removes that session's own log directory and its Workspace archive/accounting references. Workspace folders, project files, local files, and shared attachments are never deleted.
- Follows DSH light/dark theme tokens, ships Simplified Chinese and English dictionaries, and supports narrow layouts, keyboard focus, Escape to cancel, errors, and success notices.

Permanent deletion is intentionally restricted to archived items with no running turn and no active work (subagents, jobs, or schedules); such items show why deletion is disabled until the work ends. It requires a backend reporting `capabilities().delete === true` and implementing `reserveDeletion()`. An archived but idle Agent that is still resident in this process is released immediately before deletion through the AgentLoop lifecycle effect labeled for that session, using the same teardown as `AgentHandle.dispose()`. The plugin then takes DSH's own deletion reservation, removes archive/workspace accounting on the registry's operation chain, and asks the reservation to delete the session under its write lock. If the registry write or backend deletion fails, membership and archive order are rolled back and the reservation is released. If a required capability or internal layout is unavailable, the plugin refuses instead of guessing. Restore remains available. The plugin uses the authenticated DSH Connection RPC channel `/dsh-recycle-bin` and adds no prompt or tool changes.

**Scope:** DSH archives conversations (called projects in the UI), and this plugin deletes only the chosen archived conversation's own directory under DSH session storage plus its archive/workspace session references. It never deletes a workspace folder, project sources, documents, or any local project files, and it does not touch sibling sessions in the same workspace, other workspaces, or shared attachments. Deleting an actual project folder on disk is intentionally out of scope.

**Compatibility:** Migrated and verified against DeepSeek Harness `0.4.0-alpha.1` (`engines.dsh: ^0.4.0-alpha.1`). It uses DSH 0.4 workspace environments and the session-persistence deletion reservation; 0.3.x is no longer supported by this release.
