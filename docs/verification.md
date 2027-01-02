# 验证记录与截图

本页记录 **2026-12-24** 对 `@jingwei12/dsh-recycle-bin@1.3.1` 的补丁验证、`1.3.0` 的删除安全基线，以及 **2026-12-26 至 12-27** 对更新后的 DSH 渠道版本做的兼容性回归。所有新验证均使用隔离的临时 `DSH_HOME`、合成会话与合成工作区，不包含真实用户会话、凭证、缓存或真实工作区删除。

> `1.3.2`、`1.3.3` 与 `1.3.4` 仅调整文档、文档契约测试、语言版本和 npm 打包清单。`1.3.3` 将英文根 README 补全为与中文页逐节对等的完整指南；`1.3.4` 在逐项对照源码审校后更正了追踪缺口条件、确认令牌有效期、清单字段、回滚失败报告、暂存递归删除范围及验证链接等表述，并把文档契约测试加入 `npm run check`（共 **43 项**）。`1.3.5` 与 `1.3.6` 在 DSH 连续发布新版本后更新了实测兼容性、CI 矩阵和文档，插件运行与客户端代码仍与已验证的 `1.3.1` 相同；下面保留各次实际验证证据。

## 1.4.1 对 DSH 0.4.1-alpha.2 的兼容性验证

- **环境**：DSH Desktop `0.4.1-alpha.2`（Windows x64，`desktop` profile），经 `Runtime.getVersion` 与已安装 `@deepseek-ai/dsh` 清单确认；该构建随包的 cordis 已将 `fiber.inject` 改为只读访问器并新增 `fiber.setInject()`。
- **静态核对**：插件不写入 `fiber.inject`；使用的 Host 事件 `tools/pre-execute`、`agent/turn-stopping`、`agent/disposed`、`workspace/session-deleted`、`workspace/session-activity`，服务方法 `sessionQuery.readTitleSnapshots()`、`sessionPersistence.list()`、`agents.resume()`、`workspaceRegistry.environments.mainDirectory()`，以及 Client 的 `connection.rpc.call()`、`sessions.refresh()` 与 `main` / `sidebar.panellist` 插槽在当前版本均存在。
- **加载与界面冒烟**：Host 条目与 `sidebar.panellist` 占用者均为 active；在真实桌面窗口点击侧栏「回收站」入口，面板打开并渲染空状态（0 条归档）；未执行任何归档、还原或删除操作。
- **自动化测试**：`npm test` 的 46 项单元/客户端/清单测试全部通过。此前因工作区缺少已提交的 `verification/` 报告与 `docs/screenshots/` 截图导致的 README 链接断言失败，已通过恢复这些文件修复。
- **运行代码**：`1.4.1` 与 `1.4.0` 的运行代码相同，`engines.dsh` 范围未变。

## 1.4.0 接入公开 `workspaceRegistry.deleteSession`、孤立清单清理与确认框文案修复

- **宿主公开删除协议**：在提供 `workspaceRegistry.deleteSession(sessionId)` 的 DSH `0.4.0-rc.1+` 上优先走该公开 API（自动级联清理 `subagent` / `side` 会话存储并广播 `workspace/session-deleted`，不再耦合工作区注册表私有字段）；旧版 `0.4-alpha` 的 `reserveDeletion()` 与 `0.3.x` 的 JSONL 受校验暂存回退完整保留。`listArchived` 补充并发上限（默认 12）。
- **外部删除清单回收**：`GeneratedArtifactTracker` 监听 `workspace/session-deleted`，在回收站外部删除会话或级联删除子代理会话时自动移除孤立 JSON 追踪清单（不触碰工作区文件），并通过 `markCleaning` 保护正在进行的回收站确认清理与 `pending` 待重试清单。
- **客户端确认框文案修复**：新增中英文 `confirmRecordsOnly`，修复未追踪会话（`tracked === false`）误落入 `confirmBody`（「下列由 Agent 新建的本地文件也会被永久删除：」）导致的文案矛盾。
- **清单对齐与实测**：`package.json` 补齐 `./package.json` 导出与对齐后的 `dsh.client.inject`；`npm run check` 扩展至 **46/46 项通过**；隔离临时 `DSH_HOME` 下针对本机 DSH `0.4.0-rc.1` 运行 `tests/integration/run.mjs`，**36/36 项真实服务断言通过**（确认走通 `remove completes through public workspaceRegistry.deleteSession`）。

## 1.3.6 对 DSH 0.4.0-alpha.3 与 0.4.0-rc.1 的兼容性回归

**结论：插件 `1.3.5` 的未改动运行代码在两个新渠道版本上均通过真实服务和 stock Web 界面验证，无需修改代码；`1.3.6` 只更新兼容性文档、文档测试期望和版本/CI 元数据。**

验证时 npm 的 DSH 渠道为：

| DSH 渠道 | 版本 | 插件运行结果 |
| --- | --- | --- |
| `latest` | `0.3.0-rc.5` | ✅ 既有实测保持有效：真实服务 36/36、stock Web 界面 34/34；本次 CI 重新运行服务集成 |
| `alpha` | `0.4.0-alpha.3` | ✅ 本次实测：真实服务 36/36、stock Web 界面 33/33 |
| `next` | `0.4.0-rc.1` | ✅ 本次实测：真实服务 36/36、stock Web 界面 33/33 |

- **真实 DSH 服务集成**：把 `@deepseek-ai/dsh@0.4.0-alpha.3` 与 `@0.4.0-rc.1` 分别安装到临时目录，用 `DSH_BIN` 指向它并运行 `npm run test:integration`。每代均使用独立的临时 `DSH_HOME`、真实 `workspaceRegistry`、JSONL `sessionPersistence` 与插件实际服务/追踪器，**各 36/36 项断言通过**。两边都走后端删除预留路径，确认仅目标会话存储和已确认生成物被清理，原有文件、兄弟会话及其他工作区保留。机器可读记录见 [`real-dsh-0.4.0-alpha.3-report.json`](../verification/real-dsh-0.4.0-alpha.3-report.json) 与 [`real-dsh-0.4.0-rc.1-report.json`](../verification/real-dsh-0.4.0-rc.1-report.json)。
- **真实 stock Web 界面**：在各自全新的临时 `DSH_HOME` 中初始化 stock `web` profile，把待测插件链接进临时 profile，挂载仅测试使用的 fixture driver，用真实 `workspaceRegistry`、`sessionPersistence` 与 `GeneratedArtifactTracker` 创建两个合成已归档会话（一个已追踪新生成的 `report.html`、`assets/style.css`、`assets/hero.svg` 与新建 `assets/` 目录，且原有 `index.html`；另一个无追踪记录），再由无头 Chrome 操作真实回收站面板。所有测试数据为合成数据，未使用或改动真实用户会话。
  - **两个新版各 33/33 项断言通过**。已追踪会话：预览只列 3 个新生成文件、不列原有 `index.html`；确认后实际删除这些文件与变空的 `assets/`，原有 `index.html` 逐字节不变，目标会话存储移除、清单清除、兄弟会话保留，成功通知报告清理 3 个文件和 1 个空目录。无追踪记录的会话：确认框明确写明只删除会话记录，确认后只移除目标存储、兄弟会话保留。
  - 两次删除后，**已打开的侧栏均没有「未分组」残影**；页面未重载、未导航，原 Host 进程全程存活；`pageerror`、控制台 error 与 warning 均为空。原始汇总见 [`dsh-0.4.0-alpha.3-ui-report.json`](../verification/dsh-0.4.0-alpha.3-ui-report.json) 与 [`dsh-0.4.0-rc.1-ui-report.json`](../verification/dsh-0.4.0-rc.1-ui-report.json)。
- **静态核对**：两个新版已安装的 `dsh-api-session-controller` 客户端包中，公开 `sessions.refresh()` 仍委托给 `manager.refreshList()`；`0.4.0-alpha.3` 的升级指南仅涉及 LLM 类型映射声明，不涉及本插件接口；本机已更新的 DSH Desktop 实际运行 `0.4.0-rc.1`，测试环境为同一候选版本的隔离 profile。
- 两份 UI 报告在保存时已把本机临时路径和仓库路径替换为 `<temp>`、`<repo>` 等占位符；没有保存认证 token。

## 1.3.5 对 DSH 0.3.0-rc.5 与 0.4.0-alpha.2 的兼容性回归

**结论：插件 `1.3.4` 的未改动运行代码在两代新版 DSH 上均通过真实服务和 stock Web 界面验证，无需修改代码；`1.3.5` 只更新兼容性文档、文档测试期望和版本/CI 元数据。**

验证时 npm 渠道已更新为：

| DSH 渠道 | 版本 | 插件 `1.3.4` 运行结果 |
| --- | --- | --- |
| `latest` | `0.3.0-rc.5` | ✅ 真实服务 36/36、stock Web 界面 34/34 |
| `alpha` | `0.4.0-alpha.2` | ✅ 真实服务 36/36、stock Web 界面 34/34 |

- **真实 DSH 服务集成**：把两个新版本的 `@deepseek-ai/dsh` CLI 分别安装到临时目录，用 `DSH_BIN` 指向它并运行 `npm run test:integration`。每代均使用独立的临时 `DSH_HOME`、真实 `workspaceRegistry`、JSONL `sessionPersistence` 和本插件实际服务/追踪器，**各 36/36 项断言通过**。DSH 0.3 走写所有权与受校验暂存回退，DSH 0.4 走后端 `reserveDeletion()`；两边都确认仅目标会话存储和已确认生成物被清理，原有文件、兄弟会话及其他工作区保留。机器可读记录见 [`real-dsh-0.3.0-rc.5-report.json`](../verification/real-dsh-0.3.0-rc.5-report.json) 与 [`real-dsh-0.4.0-alpha.2-report.json`](../verification/real-dsh-0.4.0-alpha.2-report.json)。
- **真实 stock Web 界面**：在全新的临时 `DSH_HOME` 中初始化 stock `web` profile，把待测插件链接进临时 profile，挂载仅在测试中存在的 fixture driver，用真实 `workspaceRegistry`、`sessionPersistence` 与 `GeneratedArtifactTracker` 创建两个合成已归档会话（一个已追踪新生成的 `report.html`、`assets/style.css`、`assets/hero.svg` 与新建 `assets/` 目录，且已有 `index.html`；另一个没有追踪记录），再由无头 Chrome 通过真实回收站面板操作。测试没有使用任何真实用户数据，也没有把凭据输入页面。
  - **每代 34/34 项断言通过**。已追踪会话：预览只列出 3 个新生成文件、不列原有 `index.html`；确认后实际删除这些文件与变空的 `assets/`，原有 `index.html` 逐字节不变，目标会话存储被移除、清单清除、兄弟会话保留，成功通知报告清理 3 个文件和 1 个空目录。无追踪记录的会话：确认框明确写明只删除会话记录；确认后目标存储移除、兄弟会话保留。
  - 两次删除后，**已打开的侧栏均没有「未分组」残影**；页面未重载、未导航，原 Host 进程全程存活；`pageerror`、控制台 error 与 warning 均为空。原始汇总见 [`dsh-0.3.0-rc.5-ui-report.json`](../verification/dsh-0.3.0-rc.5-ui-report.json) 与 [`dsh-0.4.0-alpha.2-ui-report.json`](../verification/dsh-0.4.0-alpha.2-ui-report.json)。
- **静态核对**：两代新版的已安装客户端包 `dsh-api-session-controller` 中，公开 `sessions.refresh()` 仍委托给 `manager.refreshList()`；本机已更新的 DSH Desktop `0.4.0-alpha.2` 的真实 `plugin_manager/list_bundles` 中，`@jingwei12/dsh-recycle-bin@1.3.4` 为已启用、已安装且无兼容错误。
- **上游变更阅读**：读取了 `0.4.0-alpha.2` 随包升级指南。该版把 `workspace/session-stop` 的负载改为 `{ sessionIds }` 并用于永久删除释放；插件不监听这个事件，而是在删除前走自己的已验证 Agent 释放路径，真实服务和界面删除均通过。新指南列出的其他变更不涉及本插件使用的接口。`0.4.0-alpha.2` 与 `0.3.0-rc.5` 的真实集成、界面回归没有出现行为回归。
- 两份 UI 报告在保存时已把本机临时路径和仓库路径替换为 `<temp>`、`<repo>` 占位符；没有保存浏览器页面 URL 的认证 token。

## 1.3.1 补丁：冷会话永久删除后同步侧栏

### 问题与修复

在 DSH `0.4.0-alpha.1` 中通过保留删除（`reserveDeletion()` → `reservation.delete()`）永久删除一个已归档、当前没有驻留 Agent 的冷会话时，磁盘日志确实被删除，但 Host 不会为它发出 `session/disposed`，旧客户端只移除了插件面板自己的条目。侧栏内存中还留着会话摘要；工作区归属被移除后，这一行被归到「未分组」，直到重连或重启重新拉取权威列表才消失。

`1.3.1` 的修复仅在客户端 `confirmDelete` 收到删除 RPC `ok: true` 后调用一次可选的公开 `ctx.get('sessions').refresh()`。这条调用发生在回收站面板自身的成功提示逻辑之前，因此即使面板在等待 RPC 时已经卸载，侧栏仍会同步。RPC 失败不调用；缺少 `ctx.get`、没有 `sessions` 服务或没有可调用的 `refresh` 时静默跳过；同步抛错或 Promise 拒绝只记录警告，不改变已提交删除的成功状态，也不重试删除。

核对的是已安装 `0.4.0-alpha.1` 的真实客户端实现：`dsh-api-session-controller` 的公开客户端契约 `ISessions` 声明 `refresh(): Promise<void>`，安装构建中的 `refresh(){return this.manager.refreshList()}` 真实存在，`mergeOrderedBaseline()` 会移除权威基线中已不存在的身份。Inspector 的 Client Service 方法目录漏列了 `refresh`，因此本次没有只依赖该目录；打包后的 `1.3.1` 在真实 stock Web 界面的删除后同步也直接验证了该调用生效。插件没有监听私有移除事件，也没有修改 DSH 的会话管理器内存。

### 自动化验证

```powershell
npm run check
```

结果：语法检查通过，**42 项测试全部通过**：`tests/host.test.mjs` 26 项、`tests/tracking.test.mjs` 8 项、`tests/manifest.test.mjs` 2 项、新增 `tests/client.test.mjs` **6 项**。客户端测试在 Node `vm` 中加载**实际的 `client.js` 模块加载器包**，用最小 React Hook 运行时渲染真实组件并调用真实按钮处理函数，覆盖：

1. 删除 RPC 挂起时不刷新；只有返回 `ok` 且删除已提交后才对公开 `sessions` 服务调用一次 `refresh()`，并保持面板条目、成功通知和单次删除提交。
2. `refresh()` 返回被拒绝的 Promise：记录警告，删除仍显示成功，不重复提交删除，也不显示错误通知。
3. `refresh()` 同步抛错：同样被隔离，删除成功提示保留。
4. DSH 0.3 风格的四种缺失形态：没有 `ctx.get`、没有 `sessions` 服务、服务没有 `refresh`、`refresh` 不是函数；均静默跳过并成功删除。
5. 删除 RPC 返回失败：不刷新列表，目标行与确认框保留供恢复/重试。
6. 删除 RPC 尚未返回时卸载回收站页面；随后 Host 提交成功，仍会刷新侧栏。

`tests/manifest.test.mjs` 同时确认当前包版本为 `1.3.1`，引擎声明仍为 `^0.3.0-rc.4 || ^0.4.0-alpha.1`。

### 真实双版本服务集成回归

```powershell
npm run test:integration       # DSH 0.4.0-alpha.1
$env:DSH_BIN = '<隔离的 DSH 0.3.0-rc.4>\lib\bin.js'
npm run test:integration
```

**两个版本各 36 / 36 项断言再次全部通过**，与 `1.3.0` 的 Host 删除安全矩阵一致：

| DSH 版本 | 实际删除协议 | 本次 `1.3.1` 回归 | 沿用记录 |
| --- | --- | --- | --- |
| `0.4.0-alpha.1` | 后端 `reserveDeletion()` | **36 / 36 通过** | [`real-dsh-0.4.0-alpha.1-report.json`](../verification/real-dsh-0.4.0-alpha.1-report.json) |
| `0.3.0-rc.4` | 插件取得 `open(id,'write')` 写所有权 → 校验暂存 → 注册表 → 删除 | **36 / 36 通过** | [`real-dsh-0.3.0-rc.4-report.json`](../verification/real-dsh-0.3.0-rc.4-report.json) |

真实服务集成继续使用一次性临时 `DSH_HOME`，覆盖确认令牌拒绝、仅目标会话与追踪的新建成果被清理、兄弟会话与其他工作区保留、原有文件逐字节不变、失败回滚与持久清单。`1.3.1` 没有修改 Host 删除代码或存储范围。

### 真实 stock Web 界面：修复前后对照

把 `v1.3.0` 标签的源码包和候选 `1.3.1` 的 npm-pack 产物分别安装到**各自全新的**隔离 DSH 0.4 profile（均经真实插件管理命令安装）。每个 profile 用真实 `workspaceRegistry` 与 `sessionPersistence` 创建合成工作区 `RB Cold Delete E2E`、一个已归档冷目标 `session-rb-e2e-cold-target`（无追踪清单）和一个仍属工作区的兄弟会话；启动真实 stock Web Host，再由无头 Chrome 打开真实页面，通过回收站面板点击「永久删除」并确认。下表的基线对照用于证明缺陷可复现；`1.3.1` 才是提交的修复。

| 检查项 | `1.3.0` 基线（DSH `0.4.0-alpha.1`） | `1.3.1` 候选（同一 DSH 版本） |
| --- | --- | --- |
| 删除前 | 侧栏显示合成工作区与兄弟会话，没有「未分组」；回收站列出 1 个归档冷会话 | 相同，安装后的客户端显示 1 个归档冷会话 |
| 确认框 | 列出待删会话及其工作区，明确提示该会话没有追踪记录，只删除会话记录 | 相同，原有追踪范围与警告未被修改或跳过 |
| 成功通知 | 「已永久删除『未命名项目』的会话记录。」 | 相同 |
| 回收站面板 | 0 项，显示空状态 | 相同 |
| **未重载的 sidebar** | **出现新的「未分组」分组；展开后显示旧的「未命名」行（残影可复现）** | **没有「未分组」；工作区与兄弟会话仍在，已删冷会话的旧行不残留** |
| 页面与 Host | 在已打开页面操作，未重启；问题只在丢弃旧 renderer 状态后消失 | 主框架导航计数 **1**，无 reload；同一 Host 进程全程存活；等待 1.2 秒及额外 1.8 秒后仍干净 |
| 磁盘与会话存储 | 目标日志目录已不存在，兄弟日志目录仍在；归档集合不再含目标 | 同样只有目标存储目录被移除，兄弟目录保留，工作区目录未动，归档集合不再含目标 |
| 浏览器错误 | 基线用于复现，未作为通过性断言 | `browserErrors=[]`；无未捕获错误 |

对照截图（隔离的合成数据，页面仅显示合成工作区名与通用「未命名」标题；基线图是在删除成功后展开新出现的「未分组」得到）：

![1.3.0：成功删除并清空回收站后，侧栏新出现未分组，展开含旧会话行](screenshots/cold-delete-sidebar-before-1.3.0.png)

![1.3.1：同一 DSH 版本、未重载，删除成功且侧栏无未分组，工作区与兄弟会话保留](screenshots/cold-delete-sidebar-after-1.3.1.png)

候选 1.3.1 的真实界面脚本执行 **14 项断言全部通过**，原始摘要见 [`verification/cold-delete-refresh-report.json`](../verification/cold-delete-refresh-report.json)。

### DSH `0.3.0-rc.4` 真实界面回归

另用独立的临时 `DSH_HOME` 和通过 npm 安装的 `0.3.0-rc.4` CLI，经真实插件管理命令安装同一份 `1.3.1` 打包产物，再用真实 stock Web 删除同类合成归档冷会话：

- **13 项断言全部通过**：回收站删除前显示目标；确认成功；成功通知为「已永久删除『未命名项目』的会话记录。」；面板清空；工作区与兄弟会话保留；未发生重载；同一 Host 保持运行。
- 真实存储中目标会话目录与归档/成员引用已移除，兄弟会话目录保留，合成工作区目录仍在。
- 删除后未出现「未分组」残影；浏览器 `pageerror`、控制台 error 与 warning 均为空。客户端变更没有打断 0.3 的受校验暂存删除、面板结果或原有提示。

### 仍由 DSH 上游负责的投影缓存

永久删除后，DSH 0.4 的 `session_projcache` 可能保留没有对应日志的孤立小 JSON 记录。`0.4.0-alpha.1` 的 `SessionProjectionCache` 没有删除/驱逐接口，它属于 DSH 自行维护的独立存储域；本补丁不直接修改或删除该缓存。侧栏残影来自旧客户端摘要，刷新权威列表即可消除；孤立缓存不会让历史重新可打开，也不是残影行的来源。缓存生命周期与冷删除通知的根治仍应提交给 DSH 上游；维护记录中的真实桌面已确认重启后目标缓存仍在而侧栏行消失。

---

以下为 **`1.3.0` 删除安全基线与历史验证**；其中测试数量、版本号和 1.3.0 的截图描述保留其发布时状态。

## 上游版本状态

截至本次验证，npm 上的 `@deepseek-ai/dsh` **没有不带预发布后缀的正式稳定版**：

- `latest` → `0.3.0-rc.4`
- `alpha` → `0.4.0-alpha.1`
- `next` → `0.3.0-rc.5`

`1.3.0` 的 `engines.dsh` 为 `^0.3.0-rc.4 || ^0.4.0-alpha.1`。本次实际验证的是 `latest` 的 `0.3.0-rc.4` 与 `alpha` 的 `0.4.0-alpha.1`；其他预发布构建和未来稳定版未逐个实测，不能把 SemVer 范围当作这些版本的测试结果。

## 自动化验证

### 语法、单元与故障注入

```powershell
npm run check
```

结果：语法检查通过，**36 项测试全部通过**（`tests/host.test.mjs`、`tests/tracking.test.mjs`、`tests/manifest.test.mjs`）。

除 `1.2.0` 已有的原有文件排除、跨轮哈希更新、用户事后修改保留、预览变化后失效的确认令牌、跨实例清单、扫描上限缺口、子代理归属、删除失败重试与 0.4 的写锁/回滚测试外，本次新增覆盖：

- DSH 0.3 表面没有 `capabilities()` 与 `reserveDeletion()` 时选择受校验暂存回退；列表读取 `Workspace.path`。
- 0.3 回退在删除前通过 `persistence.open(sessionId, 'write')` 取得写所有权，并在成功后释放；另一个 writer 已占用时返回 `session-live`，不移动或删除任何存储，也不释放对方的句柄。
- 0.3 回退缺少确认令牌时不触碰会话、日志或新建文件；正确令牌下也只有会话删除成功后才清理新建文件与空目录。
- 0.3 注册表写入失败时，会话目录从暂存恢复原位，归档集合与成员顺序恢复，写所有权释放，生成物与追踪清单保持不变。
- 0.3 回退拒绝非 JSONL 快照和目录名不匹配的伪造位置，不移动或删除目标文件。
- Host 监听器在子代理首次本地工具前取基线，在回合结束时把新增文件归到根会话而不是子代理独立清单。

### 真实 DSH 服务集成

```powershell
npm run test:integration                         # PATH 中的 DSH，或默认本地安装
$env:DSH_BIN = '<另一份 DSH>\lib\bin.js'          # 可指定 JavaScript 入口或启动器
npm run test:integration
```

同一 driver 分别在临时 `DSH_HOME` 中启动真实 DSH Web Host，使用真实的 `workspaceRegistry`、JSONL `sessionPersistence`、`sessionQuery`，导入插件的真实 `createRecycleBinService()` 与 `GeneratedArtifactTracker`，创建合成项目源文件、HTML/CSS、新目录、多个工作区与归档会话。

| DSH 版本 | 渠道 | 实际删除协议 | 断言结果 | 机器可读记录 |
| --- | --- | --- | --- | --- |
| `0.3.0-rc.4` | `latest` | 插件取得 `open(id, 'write')` 写所有权 → 校验并暂存单个 JSONL 会话目录 → 更新注册表 → 释放所有权并删除暂存 | **36 / 36 通过** | [`real-dsh-0.3.0-rc.4-report.json`](../verification/real-dsh-0.3.0-rc.4-report.json) |
| `0.4.0-alpha.1` | `alpha` | 后端 `capabilities().delete === true` + `reserveDeletion()` 写锁、跨进程锁与后端自清理 | **36 / 36 通过** | [`real-dsh-0.4.0-alpha.1-report.json`](../verification/real-dsh-0.4.0-alpha.1-report.json) |

两个版本均断言：

- 真实 JSONL 会话日志已经落盘，能够从真实持久化列表读取；还原会移出归档集合并保留工作区成员，随后可再次归档。
- 列表解析真实工作区目录并报告追踪到的 2 个新建文件；预览只列这两个文件与 1 个新建目录，不包含会话开始前就存在的 `source.txt`。
- 在刷新后的计划仍有待删候选时，错误或缺失的确认令牌被 `confirmation-required` 拒绝；此时真实会话目录、日志和所有生成物均未改变，也没有取得写所有权或删除预留。
- 携带正确令牌调用真实 `remove()` 后，仅目标会话存储消失，归档/成员/置顶引用精确更新；新建 HTML、CSS 与变空的新建目录被移除；原有源文件逐字节一致；兄弟会话与其他工作区的会话、日志和成员保留；追踪清单被清除。
- 所有测试使用一次性临时目录，不接触真实 `~/.dsh`。`0.3.0-rc.4` 的集成运行在本机 Windows 环境实际覆盖了持有 DSH 写句柄时重命名目录、注册表成功后关闭句柄并删除暂存目录。

CI 在 Ubuntu 与 Windows 上分别运行这两个固定版本，共四个矩阵任务，每个任务执行单元测试、真实服务集成和包内容检查。

## 合成界面实测

### 保留的界面参考图

以下三张图是 `1.2.0` 在隔离 DSH `0.4.0-alpha.1` 合成环境中的界面记录；`1.3.0` 保留相同的主面板与确认界面，仅新增旧版会话存储残留的独立错误提示分支。本次未用真实用户会话制作截图。

![合成回收站面板，显示已记录的新建文件数量](screenshots/recycle-bin-panel.png)

![合成永久删除确认框，列出 4 个待删文件并提示 1 个被修改的生成物保留](screenshots/delete-confirmation.png)

![合成确认删除后的成功通知，原归档项移除](screenshots/cleanup-result.png)

这些界面图来自真实 stock Client，在独立临时 `DSH_HOME` 中由本地候选包加载；会话、归档与追踪清单使用真实插件 API 准备，属于合成数据，并非让模型现场执行工具生成网页。

### 1.3.0 在 DSH 0.3.0-rc.4 的端到端结果

在另一份全新的临时 `DSH_HOME` 中用 DSH 0.3.0-rc.4 自带的插件管理命令实际安装 `1.3.0` 候选包，启动 stock Web Host，再由无头 Chrome 打开并操作真实页面。工作区、两个归档会话与追踪清单均由真实 DSH 服务和真实 `GeneratedArtifactTracker` 在隔离合成目录中创建。

界面与文件系统实测结果：

- 左侧栏出现「回收站」入口；面板显示 2 个归档项，其中目标任务显示「已记录 5 个新建文件」且「永久删除」可用。
- 点击「永久删除」后，确认框标题为「永久删除会话及新建文件？」，列出 4 个待删文件的绝对路径、2 个将在清空后移除的新建目录，并提示「1 个曾由 Agent 新建的文件后来被修改，将保留。」。原有 `index.html` 不在清单中。按钮为「取消」与「删除会话和文件」。
- **取消**：对话框关闭；原有页面、被修改的 `review-notes.md`、4 个待删生成文件、目标会话目录、另一归档会话目录全部仍在，列表仍有 2 项。
- **再次打开并确认**：界面出现成功通知：
  > 已永久删除「未命名项目」并清理 4 个新建文件；另有 1 个已修改的生成物被保留。
- 文件系统核对：`autumn-campaign.html`、`assets/campaign.css`、`assets/campaign.js`、`images/hero.svg` 实际不存在；变空的 `assets/` 与 `images/` 目录被移除；原来就存在的 `index.html` 内容未变；用户在 Agent 回合后编辑的 `review-notes.md` 保留其用户内容。
- 会话核对：目标会话目录不存在；另一归档会话目录保留；列表从 2 项变为 1 项，只剩未追踪的另一会话；目标清单被移除；插件暂存目录不存在。

该次临时截图包含本机临时目录用户名路径，仅用于本地核验，未作为发布资产保存。上面的界面实测结果来自浏览器 DOM、文件系统和成功通知的实际读取。

## 真实 Host 激活与范围说明

- 在真实桌面 DSH `0.4.0-alpha.1` 中加载 `1.2.0` 时，本机 `DSH_HOME/state/dsh-recycle-bin/sessions/` 已生成当前会话的真实追踪清单（`observed=true`、`roots=1`、`gaps=0`）；没有对该真实用户会话执行删除。升级到 `1.3.0` 后需重启 DSH Desktop 才会加载新的 Host 代码。
- `1.3.0` 本次分别在隔离的 DSH `0.3.0-rc.4` 与 `0.4.0-alpha.1` profile 中由真实插件管理命令安装并启动，两个 Host 日志均无插件加载错误。`0.3.0-rc.4` 的实际界面确认删除由该运行实例处理；`0.4.0-alpha.1` 的删除协议由真实服务集成与故障注入覆盖。
- `0.3.0-rc.4` 界面端到端中的会话追踪数据由真实 tracker API 预置，不是实际模型调用生成。两代 DSH 均为预发布版本，内部事件载荷与私有工作区注册表布局仍可能变化。

## 限制

- 上游尚无正式稳定版；已实测的只有 `0.3.0-rc.4` 和 `0.4.0-alpha.1`。`next` 的 `0.3.0-rc.5` 与未来稳定版不在本次实测结论中。
- DSH 0.3 没有原生会话删除 API。回退路径依赖 DSH 实际的 `persistence.open(..., 'write')`、JSONL 快照/目录布局、工作区注册表操作链与 AgentLoop 生命周期 effect，并均有运行时能力检查；不满足条件、其他 writer 占用或移动失败时保守拒绝。DSH 0.4 的后端删除预留仍优先且是未来版本的预期路径。
- 追踪从 `1.2.0+` Host 实际观察回合开始，旧会话没有可靠清单；不清理原有文件、被用户修改的生成物、DSH 共享附件/缓存、子代理独立会话记录或 Git/npm 等外部副作用。完整规则见 [中文 README 删除范围](README.zh-CN.md#删除范围重要)。
- `0.3.0-rc.4` 的 GUI 实测在 Windows 工作区进行；Linux CI 覆盖真实服务集成，不包含 Chrome 界面自动化。
- 旧的纯模拟文件系统演示脚本仍位于 [`verification/isolation-demo.mjs`](../verification/isolation-demo.mjs)；它只写被忽略的 `verification/demo/`，不属于 `1.3.0` 的发布验证依据。
