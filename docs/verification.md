# 1.3.0 验证记录与截图

本页记录 **2026-12-24** 对 `@jingwei12/dsh-recycle-bin@1.3.0` 的验证。所有界面、会话、工作区、文件内容与路径均为隔离环境中的合成数据，不包含真实用户会话、凭证或真实工作区删除。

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

除 `1.2.0` 已有的原有文件排除、跨轮哈希更新、用户事后修改保留、过期确认令牌、跨实例清单、扫描上限缺口、子代理归属、删除失败重试与 0.4 的写锁/回滚测试外，本次新增覆盖：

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
- 错误或缺失的确认令牌被 `confirmation-required` 拒绝；此时真实会话目录、日志和所有生成物均未改变，也没有取得写所有权或删除预留。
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
- 追踪从 `1.2.0+` Host 实际观察回合开始，旧会话没有可靠清单；不清理原有文件、被用户修改的生成物、DSH 共享附件/缓存、子代理独立会话记录或 Git/npm 等外部副作用。完整规则见 [README 删除范围](../README.md#删除范围重要)。
- `0.3.0-rc.4` 的 GUI 实测在 Windows 工作区进行；Linux CI 覆盖真实服务集成，不包含 Chrome 界面自动化。
- 旧的纯模拟文件系统演示脚本仍位于 [`verification/isolation-demo.mjs`](../verification/isolation-demo.mjs)；它只写被忽略的 `verification/demo/`，不属于 `1.3.0` 的发布验证依据。
