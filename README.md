# 回收站（DSH 插件）

[![CI](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml/badge.svg)](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

为 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）的左侧栏添加「回收站」入口，用来管理已经归档的项目（DSH 中归档的对象是会话）。

![回收站面板：隔离 DSH 实例中的合成归档数据](docs/screenshots/recycle-bin-panel.png)

> 截图来自隔离的 DSH `0.4.0-alpha.1` 实例和 `@scienceoe/dsh-recycle-bin@1.1.0`，使用合成归档数据，不包含任何真实用户会话或路径。

## 功能

- 列出已归档且仍存在的项目，显示标题、所属工作区、主目录路径和创建时间。
- 支持按标题、工作区、路径或会话 ID 搜索。
- **还原**：立即取消归档，项目回到原工作区与原来的位置；不触碰会话日志。
- **永久删除**：弹出确认对话框说明后果；确认后先释放该归档会话闲置的驻留 Agent，再把删除交给 DSH 后端的带锁删除预留，并从工作区的归档集合和会话归属中移除。不会删除工作区目录、项目文件夹、本地文件或共享附件。
- 跟随宿主浅色/深色主题，内置简体中文与英文，支持窄屏布局、键盘焦点、Esc 取消、错误提示与成功通知。

## 安装

**环境要求：DSH `0.4.0-alpha.1`（`engines.dsh: ^0.4.0-alpha.1`）。** 当前版本不再支持 DSH 0.3.x。

### 从 npm 安装

包名为 [`@scienceoe/dsh-recycle-bin`](https://www.npmjs.com/package/@scienceoe/dsh-recycle-bin)。发布到 npm 后，可在 DSH 的插件管理页面选择添加插件并输入该包名，或调用插件管理工具：

```json
{ "action": "install_bundle", "target": "@scienceoe/dsh-recycle-bin" }
```

### 从源码或离线包安装

1. 克隆本仓库（或运行 `npm pack` 生成 tarball 并解压）。
2. 在 DSH 的插件管理页面选择添加本地插件目录，或调用 `install_bundle`，`target` 指向该包目录的绝对路径。
3. 确认插件行 `dsh-recycle-bin` 处于启用状态；如页面尚未刷新，重启 DSH。

升级 DSH 前请先查看下方[兼容性](#兼容性)和发布说明，并备份 `~/.dsh` 中需要保留的数据。

## 使用

1. 在左侧栏点击 **回收站**（垃圾桶图标）。
2. 在列表中找到归档项目：
   - 点击 **还原** 将项目送回工作区。
   - 点击 **永久删除**，阅读确认对话框后再次确认。此操作不可恢复。
3. 点击 **返回会话** 回到普通对话界面。

## 删除范围（重要）

- 本插件处理的是 DSH 的**已归档会话**（界面里显示为项目/对话）。永久删除只移除该会话在 DSH 会话存储中的专属存储（例如 JSONL 后端的 `sessions/<项目路径编码>/<会话ID>/`）以及工作区注册表中的归档/归属引用。
- **不会删除**工作区目录、项目源码、文档、Git 仓库或其中任何本地文件；也**不会删除**同一工作区下的其他会话、其他工作区的数据或共享附件。工作区目录本身和工作区注册记录都会保留。
- 因此，如果你期望的是“归档项目后把磁盘上的项目文件夹一起删掉”，当前插件有意不这样做；那需要单独设计、逐项授权并在 DSH 之外处理。当前实现只清理 DSH 自己的归档会话记录。

## 安全边界与已知限制

- 只有位于归档集合中的会话才能被永久删除；未归档会话、无效 ID、运行中或仍有活动工作的会话都会被拒绝。存在运行中的回合、子代理、后台任务或排程时，列表会显示原因并禁用删除。
- 永久删除仅移除**会话记录**（消息、工具调用、标题等）与工作区引用。它不删除工作区目录中的文件，也不清理可能被其他会话共用的附件。DSH 的全文检索索引与投影缓存属于其自行维护的派生数据，会在后续读取时自行对账。
- 对于已归档但仍被当前进程驻留的闲置 Agent，插件通过其按会话标记的生命周期 effect 执行与 `AgentHandle.dispose()` 相同的清理（取消、结算、关闭会话写入器、注销 Agent 与会话），确认释放后再请求删除。如果当前 DSH 版本的内部布局不可用，插件会保守地拒绝删除并提示重启，而不是猜测或强删。还原不受这些限制。
- 永久删除要求会话存储后端声明 `capabilities().delete === true` 并实现 `reserveDeletion()`。DSH 0.4 的 JSONL 后端满足条件；不支持删除的后端（例如内置 SQLite 后端）会显示为不支持删除，而不会直接改文件。
- 删除流程：取得 DSH 持久化后端的删除预留（持有写锁和跨进程锁）→ 在工作区注册表操作链内移除归档与会话归属引用 → 调用预留的 `delete()` 由 DSH 后端移出并清理该会话的专属存储。若注册表写入或后端删除失败，会恢复工作区成员与归档顺序并释放预留。插件不自行拼接、移动或递归删除会话目录。
- 插件只注册一个带身份验证的 DSH Connection RPC 通道 `/dsh-recycle-bin`（`list`、`restore`、`delete`）以及一个左侧栏入口和主面板，不修改模型提示词、工具列表或预设。
- 版本 `1.1.x` 仍保留用于清理 1.0.0 遗留 staging 目录的启动时兼容逻辑；它只操作插件旧版本创建的兄弟目录，不参与日常删除。后续主版本将移除。

## 兼容性

| 插件版本 | DSH 版本 | 状态 |
| --- | --- | --- |
| `1.1.x` | `0.4.0-alpha.1` | ✅ 已验证：真实桌面端加载、单元测试、隔离实例的真实 DSH 服务集成测试 |
| `1.1.x` 声明的范围 | `^0.4.0-alpha.1` | 仅 `0.4.0-alpha.1` 经过实测；DSH 预发布 API 可能继续变化 |
| `1.0.x` | `0.3.0-rc.4` | 旧版本，不支持当前 DSH 0.4 |

`1.1.0` 使用 DSH 0.4 的 `workspaceRegistry.environments.mainDirectory()` 和 `sessionPersistence.reserveDeletion()` 正式删除预留。插件仍有两处依赖 DSH 内部结构以完成 DSH 尚未公开提供的操作：工作区注册表的操作链/状态写入，以及 AgentLoop 的按会话生命周期 effect；它们都有运行时能力检查并保守失败。若升级后删除不可用，请先使用「还原」，不要手工删除 DSH 存储文件。

## 验证与截图

当前版本的合成数据验证材料位于 [`docs/verification.md`](docs/verification.md) 和 [`docs/screenshots/`](docs/screenshots/)。验证覆盖：

- 单元测试（模拟 DSH 0.4 契约）：列出、还原、空闲驻留 Agent 释放、能力检查、写锁占用、注册表失败回滚、后端删除失败回滚、文件隔离及旧版 staging 清理。
- 真实服务集成测试：在临时 `DSH_HOME` 启动隔离的 DSH `0.4.0-alpha.1` Web 主机，挂载真实的 `workspaceRegistry` 与 JSONL `sessionPersistence`，通过本插件实际 `createRecycleBinService()` 执行归档、列出、还原、再归档和永久删除，并断言只删除目标会话存储。**不会读取或写入真实 `~/.dsh`。**
- 桌面界面验证：插件在真实 DSH Desktop `0.4.0-alpha.1` 中加载并渲染回收站；CI 另覆盖 Ubuntu 与 Windows。

## 开发与测试

要求 Node.js `^24.22.3 || >=26.13.1`（与 DSH 0.4 一致）。

```powershell
npm test                         # 单元测试 + 包清单测试
npm run check                    # 语法检查 + 单元测试
npm run test:integration         # 真实 DSH 0.4 集成测试（需要 dsh 在 PATH 或 DSH_BIN 指向可执行文件）
npm pack --dry-run               # 检查将发布的 npm 包内容（会先运行 check）
```

若本机没有安装 DSH CLI，可在仓库目录安装固定版本用于集成测试（不会写入包清单或锁文件）：

```powershell
npm install --no-save --package-lock=false @deepseek-ai/dsh@0.4.0-alpha.1
npm run test:integration
```

旧的纯模拟文件系统演示仍可通过 `node verification/isolation-demo.mjs run` 复现；它只在被 `.gitignore` 忽略的 `verification/demo/` 中操作合成 fixture。

欢迎贡献，请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要在公开 Issue 中附带真实会话内容或可利用细节。

版本变更见 [CHANGELOG.md](CHANGELOG.md)。

## 许可证

[MIT](LICENSE) © 2026 ScienceOE。DeepSeek Harness 及 DeepSeek 名称归其各自权利人所有；本插件是独立社区项目，不是 DeepSeek 官方产品。

---

# Recycle bin (DSH plugin)

[![CI](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml/badge.svg)](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A community plugin for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH) that adds a **Recycle bin** entry to the left sidebar for archived projects (DSH archives sessions).

> The screenshot above shows the plugin running in an isolated DSH `0.4.0-alpha.1` instance with synthetic archived data. It contains no real user sessions or paths.

## Features

- Lists archived items that still exist, with title, owning workspace, main directory path, and creation time.
- Search across titles, workspaces, paths, and session IDs.
- **Restore** immediately unarchives an item and returns it to its recorded workspace position without touching session storage.
- **Delete forever** asks for confirmation, releases an idle resident Agent, then delegates deletion to DSH's locked session-persistence reservation before removing archive/workspace accounting. Workspace folders, project files, local files, and shared attachments are never deleted.
- Follows DSH light/dark theme tokens, ships Simplified Chinese and English dictionaries, and supports narrow layouts, keyboard focus, Escape to cancel, errors, and success notices.

## Install

Requires **DSH `0.4.0-alpha.1`** (`engines.dsh: ^0.4.0-alpha.1`); DSH 0.3.x is not supported by 1.1.x.

After the package is published to npm, add `@scienceoe/dsh-recycle-bin` from DSH's plugin manager (or `install_bundle` with that package spec). For source installs, point the plugin manager at the absolute package directory or at an extracted `npm pack` tarball and enable row `dsh-recycle-bin`.

## Safety and compatibility

Only archived, inactive sessions are eligible. Permanent deletion requires a backend reporting `capabilities().delete === true` and implementing `reserveDeletion()`; DSH 0.4's JSONL backend qualifies, while SQLite reports unsupported and is refused. The plugin never deletes workspace directories or project files. See [SECURITY.md](SECURITY.md) for reporting vulnerabilities privately, [CHANGELOG.md](CHANGELOG.md) for version changes, and [CONTRIBUTING.md](CONTRIBUTING.md) for development and test commands.

## License

[MIT](LICENSE) © 2026 ScienceOE. DeepSeek Harness and DeepSeek are names of their respective owners; this is an independent community plugin, not an official DeepSeek product.
