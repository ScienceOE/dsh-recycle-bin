# 回收站（DSH 插件）

[![CI](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml/badge.svg)](https://github.com/ScienceOE/dsh-recycle-bin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

为 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）的左侧栏添加「回收站」入口，用来管理已经归档的项目（DSH 中归档的对象是会话）。

从 `1.2.0` 起，永久删除会话时还会清理该会话中 **Agent 新建且未被改动的本地工作区文件**。

![回收站面板：隔离 DSH 实例中的合成归档数据](docs/screenshots/recycle-bin-panel.png)

> 界面截图使用隔离 DSH `0.4.0-alpha.1` 实例中的合成数据，不包含任何真实用户会话或路径。

## 功能

- 列出已归档且仍存在的项目，显示标题、所属工作区、主目录路径、创建时间，以及已记录的新建文件数量。
- 支持按标题、工作区、路径或会话 ID 搜索。
- **还原**：立即取消归档，项目回到原工作区与原来的位置；不触碰会话日志或已记录的生成物。
- **永久删除**：先读取新建文件清理预览，列出将随会话永久删除的 Agent 新建文件；确认后先释放闲置驻留 Agent，再由 DSH 后端的带锁删除预留移除会话，最后只清理清单中仍与记录哈希一致的普通文件和因此变空的 Agent 新建目录。
- **保守保留**：会话开始前已存在的文件（即使被 Agent 修改）、在 Agent 回合之外被你或其他程序改过的生成物、符号链接、`.git/.hg/.svn` 数据以及工作区之外的文件不会被自动清理。
- 跟随宿主浅色/深色主题，内置简体中文与英文，支持窄屏布局、键盘焦点、Esc 取消、错误提示与成功通知。

## 安装

**环境要求：DSH `0.4.0-alpha.1`（`engines.dsh: ^0.4.0-alpha.1`）。** 当前版本不再支持 DSH 0.3.x。

### 从 npm 安装

包名为 [`@jingwei12/dsh-recycle-bin`](https://www.npmjs.com/package/@jingwei12/dsh-recycle-bin)。可在 DSH 的插件管理页面选择添加插件并输入该包名，或调用插件管理工具：

```json
{ "action": "install_bundle", "target": "@jingwei12/dsh-recycle-bin" }
```

### 从源码或离线包安装

1. 克隆本仓库（或运行 `npm pack` 生成 tarball 并解压）。
2. 在 DSH 的插件管理页面选择添加本地插件目录，或调用 `install_bundle`，`target` 指向该包目录的绝对路径。
3. 确认插件行 `dsh-recycle-bin` 处于启用状态；如页面尚未刷新，重启 DSH。

升级前请先阅读下方[删除范围](#删除范围重要)和已知限制，并备份 `~/.dsh` 与工作区中需要保留的数据。**升级本身不会追溯获知旧会话以前新建了哪些文件。**

## 使用

1. 在左侧栏点击 **回收站**（垃圾桶图标）。
2. 在列表中找到归档项目：
   - 点击 **还原** 将项目送回工作区。
   - 点击 **永久删除**，等待读取新建文件预览，核对将删除的绝对路径、保留数量及缺口警告，再确认。此操作不可恢复。
3. 点击 **返回会话** 回到普通对话界面。

### 一个例子

你在会话中让 Agent 新建 `report.html`、`assets/page.css` 和引用的一张图片：这些文件在会话期间被插件记录为新建成果。归档会话不会删除它们；还原也不会。永久删除时，确认框会列出这三个文件及其绝对路径；确认后 DSH 删除会话记录，插件删除三个未被修改的文件，再移除因此变空的 `assets` 目录。

如果 `index.html` 原本就存在、Agent 只是修改了它，则它不会出现在删除清单中。若你后来编辑了 `report.html` 或替换了图片，该文件也会被保留。

## 删除范围（重要）

### 会清理什么

1. **会话记录**：插件处理 DSH 的已归档会话。永久删除通过 DSH 后端移除该会话的专属存储（例如 JSONL 后端的 `sessions/<项目路径编码>/<会话ID>/`）及工作区归档、归属、置顶引用。
2. **Agent 新建的本地文件**：从 `1.2.0` 起，插件在每轮第一次本地工具调用前记录当前工作目录的基线，在回合停止时比较新增路径。新建的普通文件与目录归到启动该子代理树的根会话；确认对话框展示的是**对应当前磁盘状态的完整候选清单**，包括绝对路径。确认后仅删除仍为普通文件、不是符号链接、且 SHA-256 与记录一致的候选文件；只移除因此变空的追踪目录。Agent 新建的 HTML 页面、源码、样式、图片、导出的文档等均按此规则处理。
3. **会话专属追踪记录**：完整清理后删除该会话的插件清单。若文件删除失败，清单标记为待重试，下次插件启动时再次校验并清理。

### 不会清理或撤销什么

- **原有文件**：会话基线中已经存在的文件永不属于自动清理对象，即使 Agent 改过它。插件不回滚旧文件，也不恢复 Git 历史。
- **后来由你或其他程序修改的生成物**：在 Agent 回合之外发生变化的已追踪文件会被永久保留，即使删除会话也不覆盖它；预览中会显示保留数量。若修改发生在 Agent 正在执行、且你在同一回合内编辑了同一生成物，这一竞争情况无法可靠区分，请核对清单后再确认。
- **工作区范围外**：只追踪当前会话工作目录中发生的文件，以及会话中切换进入的新工作目录。在别的目录、临时目录、系统目录或其他机器上由 shell、外部 MCP 或插件写出的文件不在保证范围；会话工作目录本身和原有目录不会被删除。
- **DSH 自己的共享素材**：上传或回传的图片/文件附件保留在 `DSH_HOME/attachments/v1`（内容寻址、可能被分叉或续聊共用）；DSH 的投影缓存、请求图片缓存和检索索引由 DSH 自行维护，插件不直接删除这些内部数据。
- **子代理的会话存储**：子代理新建的文件会归到根会话一并清理，但每个本地子代理的独立会话记录目前不会级联删除；不想保留时请在 DSH 中单独处理。
- **外部副作用**：Git 提交/推送、npm 发布、网页部署、邮件/消息发送、安装的全局软件、环境变量或凭据等无法通过撤销会话还原，插件不会尝试撤销。删除会话不等于撤销它的所有外部影响。

### 追踪从何时开始

新建文件清单依赖本插件 `1.2.0+` 在 Host 中实际观察到的回合，无法可靠还原历史归属。升级前已经存在的会话，或安装/启用插件前由 Agent 新建的文件没有基线；预览会明确显示“没有追踪记录”，此时只删除会话记录。首次扫描超过 `50,000` 个目录项、工作目录不可读或插件未参与某回合时会留下追踪缺口并显示警告，**有缺口时不能把清单视为完整**。升级后请先在新会话中验证一次，再依赖联动清理。

## 安全边界与已知限制

- 只有位于归档集合中的会话才能被永久删除；未归档会话、无效 ID、运行中或仍有活动工作的会话都会被拒绝。存在运行中的回合、子代理、后台任务或排程时，列表会显示原因并禁用删除。
- 永久删除的会话存储由 DSH 后端清理（消息、工具调用、标题等）；工作区原有文件与共享附件不由会话后端删除。DSH 的全文检索索引与投影缓存属于其自行维护的派生数据，会在后续读取时自行对账。
- 对于已归档但仍被当前进程驻留的闲置 Agent，插件通过其按会话标记的生命周期 effect 执行与 `AgentHandle.dispose()` 相同的清理（取消、结算、关闭会话写入器、注销 Agent 与会话），确认释放后再请求删除。如果当前 DSH 版本的内部布局不可用，插件会保守地拒绝删除并提示重启，而不是猜测或强删。还原不受这些限制。
- 永久删除要求会话存储后端声明 `capabilities().delete === true` 并实现 `reserveDeletion()`。DSH 0.4 的 JSONL 后端满足条件；不支持删除的后端（例如内置 SQLite 后端）会显示为不支持删除，而不会直接改文件。
- 确认令牌绑定预览中的路径与每个候选文件的 SHA-256。预览后文件或目录清单变化会要求重新核对；真正删除前会再次校验文件类型和哈希。清理只使用 `unlink` 删除已确认的普通文件，再加 `rmdir` 仅移除空目录，不递归删除非空目录。`.git/` 等版本控制目录从不进入基线清单。
- 追踪清单保存在 `DSH_HOME/state/dsh-recycle-bin/sessions/`，只包含会话 ID、绝对路径、大小、时间戳、文件哈希和保留/缺口状态，不保存文件内容。删除成功后清除对应清单；恢复会话不会清除。卸载插件不会自动删除已有清单，可按需手动清理该目录。
- 内容哈希只能证明文件仍与 Agent 最后写入的内容一致，不能证明文件系统底层或备份中不存在旧数据块；它不是安全擦除工具。符号链接本身、只读/受权限保护而无法删除的文件不会被强行接管；删除失败会保留待重试状态并报告。
- 删除流程：拒绝运行中/有活动任务的会话 → 释放空闲驻留 Agent → 计算并核对生成物清单与确认令牌 → 取得 DSH 持久化后端的删除预留（持有写锁和跨进程锁）→ 在工作区注册表操作链内移除归档与会话归属引用 → 调用 `delete()` 由 DSH 后端移出并清理会话专属存储 → 校验哈希并删除已确认的新建文件及空目录。若注册表写入或后端删除失败，会恢复工作区成员与归档顺序并释放预留，**工作区文件此时完全未动**。若会话已成功删除但文件清理失败，会保留待重试清单并明确报告未清理数量。插件不自行拼接、移动或递归删除会话目录。
- 插件注册一个带身份验证的 DSH Connection RPC 通道 `/dsh-recycle-bin`（`list`、`restore`、`inspect`、`delete`）以及一个左侧栏入口和主面板。它监听 `tools/pre-execute` 取得基线、监听 `agent/turn-stopping` / `agent/disposed` 记录新增文件，不修改模型消息、工具列表或预设。
- 版本 `1.2.x` 仍保留用于清理 1.0.0 遗留 staging 目录的启动时兼容逻辑；它只操作插件旧版本创建的兄弟目录，不参与日常删除。后续主版本将移除。

## 兼容性

| 插件版本 | DSH 版本 | 状态 |
| --- | --- | --- |
| `1.2.x` | `0.4.0-alpha.1` | ✅ 已验证：真实桌面端 Host 激活、追踪单元测试、隔离实例的真实 DSH 服务集成测试 |
| `1.2.x` 声明的范围 | `^0.4.0-alpha.1` | 仅 `0.4.0-alpha.1` 经过实测；DSH 预发布 API 可能继续变化 |
| `1.1.x` | `0.4.0-alpha.1` | 旧版本，只删除会话记录，不清理生成物 |
| `1.0.x` | `0.3.0-rc.4` | 旧版本，不支持当前 DSH 0.4 |

`1.2.x` 使用 DSH 0.4 的 `workspaceRegistry.environments.mainDirectory()` 和 `sessionPersistence.reserveDeletion()`。插件仍有两处依赖 DSH 内部结构以完成 DSH 尚未公开提供的操作：工作区注册表的操作链/状态写入，以及 AgentLoop 的按会话生命周期 effect；它们都有运行时能力检查并保守失败。文件追踪依赖 DSH 事件载荷的现有形状，升级后若追踪不可用会留下缺口或没有记录，应先在隔离工作区验证；若升级后删除不可用，请先使用「还原」，不要手工删除 DSH 存储文件。

## 验证与截图

当前版本的验证记录位于 [`docs/verification.md`](docs/verification.md)，合成界面截图位于 [`docs/screenshots/`](docs/screenshots/)。验证覆盖：

- 单元测试与故障注入：已有会话隔离、权限/能力检查、回滚、新建文件与空目录归属、同一 Agent 跨轮更新、用户事后修改保留、跨实例重启清单、令牌过期、删除失败重试、扫描上限缺口等。
- 真实服务集成测试：在临时 `DSH_HOME` 启动隔离的 DSH `0.4.0-alpha.1` Web 主机，挂载真实的 `workspaceRegistry` 与 JSONL `sessionPersistence`，通过本插件实际 `createRecycleBinService()` 与持久追踪器创建合成 HTML/CSS、归档、预览、验证错误令牌、确认删除，并断言仅目标会话存储及追踪的新建成果消失，原有源文件与兄弟会话保留。**不会读取或写入真实 `~/.dsh`。**
- 桌面 Host 激活：在真实 DSH Desktop `0.4.0-alpha.1` 中加载 `1.2.0`，确认插件在真实工具调用前创建了追踪基线。合成数据 UI 验证见 [`docs/verification.md`](docs/verification.md)；CI 另覆盖 Ubuntu 与 Windows。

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
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A community plugin for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH) that adds a **Recycle bin** entry to the left sidebar for archived projects (DSH archives sessions).

Starting with `1.2.0`, permanently deleting a conversation also removes the **unmodified local workspace files newly created by the Agent in that conversation**.

> Screenshot from an isolated DSH `0.4.0-alpha.1` instance with synthetic data. It contains no real user sessions or paths.

## Features

- Lists archived items with title, owning workspace, main directory, creation time, and the number of recorded new files.
- Search across titles, workspaces, paths, and session IDs.
- **Restore** immediately unarchives an item and returns it to its recorded workspace position without touching session storage or recorded artifacts.
- **Delete forever** first reads a cleanup preview listing the Agent-created files that will be permanently deleted with the conversation. After confirmation it releases an idle resident Agent, removes the session through DSH's locked deletion reservation, then unlinks only previewed regular files whose SHA-256 still matches and removes recorded new directories only when empty.
- **Conservative retention:** files present before the conversation started (even if the Agent edited them), generated files changed outside Agent turns, symbolic links, `.git/.hg/.svn` data, and files outside the observed working directories are preserved.

## Install

Requires **DSH `0.4.0-alpha.1`** (`engines.dsh: ^0.4.0-alpha.1`); DSH 0.3.x is not supported by 1.2.x.

Install `@jingwei12/dsh-recycle-bin` from DSH's plugin manager (or `install_bundle` with that package spec). For source installs, point the plugin manager at the absolute package directory or at an extracted `npm pack` tarball and enable row `dsh-recycle-bin`.

Upgrading does not retroactively discover files created by old conversations. Back up data you need to keep and read the cleanup scope before relying on this feature.

## Cleanup scope and safety

**Removed or cleaned:** the conversation's DSH session storage and workspace archive/membership/pin references; recorded local files newly created by the Agent in its observed working directories, but only when they are still regular files with the recorded bytes; recorded new directories that are empty afterwards; and the conversation's tracking manifest after complete cleanup.

**Preserved or outside this feature:** pre-existing files (including files edited by the Agent); generated files edited by you or another program outside Agent turns; files outside the observed working directories, on other hosts, or in temporary/system locations; symlinks; DSH attachment objects, caches and search indexes; independent child-subagent session records; and external effects such as Git commits/pushes, npm releases, deployments, messages, or installed global software. A content hash is not a secure erase guarantee and does not cover filesystem logs or backups.

The plugin records a baseline before the first local tool call of each Agent turn and compares new paths when that turn stops. Files from local subagents are attributed to the Agent tree's root conversation. Sessions that predate the active `1.2.0+` tracker have no reliable manifest and are shown as untracked. Scans stop at 50,000 entries per directory tree and report a tracking gap; a preview with gaps is not guaranteed complete. The preview shows absolute candidate paths, retained-file counts, and gaps. Its confirmation token binds those paths and hashes; a changed candidate set requires re-review, and each file is verified again immediately before unlink. Only `unlink` on confirmed regular files and `rmdir` on empty tracked directories is used; no recursive workspace deletion is performed. See [README 中文](#删除范围重要) for the full Chinese contract.

Tracking manifests live under `DSH_HOME/state/dsh-recycle-bin/sessions/` and store paths, hashes, metadata, and status flags, not file contents. Successful cleanup removes the manifest. Restoring a conversation keeps it; uninstalling the plugin does not remove existing manifests.

The plugin uses DSH's `workspaceRegistry.environments.mainDirectory()` and `sessionPersistence.reserveDeletion()`. It retains two explicitly capability-checked private integration points for operations DSH does not expose publicly: the workspace registry operation chain and the AgentLoop per-session lifecycle effect. If session deletion fails, **workspace files are not touched**. If the session is deleted but file cleanup fails, the manifest stays pending and startup retries the cleanup. See [SECURITY.md](SECURITY.md) for private vulnerability reporting and [CHANGELOG.md](CHANGELOG.md) for version changes.

## License

[MIT](LICENSE) © 2026 ScienceOE. DeepSeek Harness and DeepSeek are names of their respective owners; this is an independent community plugin, not an official DeepSeek product.
