# 1.2.0 验证记录与截图

本页材料生成于 **2026-12-24**，对应当前包 `@jingwei12/dsh-recycle-bin@1.2.0` 和 DeepSeek Harness `0.4.0-alpha.1`。所有界面截图、会话、工作区、文件内容与路径均为隔离环境中的合成数据，不包含真实用户会话、用户名路径或凭证。

## 界面验证

### 回收站面板

![隔离 DSH 中的回收站面板，显示已记录新建文件数量](screenshots/recycle-bin-panel.png)

在独立的临时 `DSH_HOME` 中初始化 stock Web profile，以本地链接挂载待发布的 `1.2.0` 包，由真实 `workspaceRegistry` 与 JSONL `sessionPersistence` 创建 3 个合成工作区和归档会话，再用真实插件 `GeneratedArtifactTracker` 记录一个合成网页任务新建的 HTML、CSS、JS、SVG 与 Markdown 文件，随后通过无头 Chrome 打开该隔离实例。

截图展示了两项归档记录：没有追踪的新会话，以及记录了 5 个新建文件的合成任务。所有数据位于 `C:\dsh-rb-synthetic-demo` 合成目录。

### 永久删除确认与清理结果

![永久删除确认对话框，列出待删除的新建文件并提示保留被修改的生成物](screenshots/delete-confirmation.png)

点击目标行的「永久删除」后，真实 Client 调用 `inspect`，对话框显示：

- 将永久删除的 4 个文件：`assets/campaign.css`、`assets/campaign.js`、`autumn-campaign.html`、`images/hero.svg`。
- 1 个曾由 Agent 新建、后来被用户修改的 `review-notes.md` 将保留。
- 原有 `index.html` 不在候选清单中；共享附件、外部副作用等排除范围写在说明中。

第一次操作点击「取消」：6 个合成工作区文件全部仍在，未删除任何会话或文件。随后用独立 Chrome profile 重新打开同一隔离实例，再次核对后点击「删除会话和文件」，实际结果：

![清理后显示成功通知，原会话从列表移除](screenshots/cleanup-result.png)

- 列表从 2 项变为 1 项；仍在归档的另一个合成会话保留。
- 4 个待删文件实际不存在：`autumn-campaign.html`、`assets/campaign.css`、`assets/campaign.js`、`images/hero.svg`。
- 原有 `index.html` 内容保持不变；被用户改过的 `review-notes.md` 保留其用户内容；另一个合成工作区的文件保持不变。
- 成功通知明确显示「清理 4 个新建文件；另有 1 个已修改的生成物被保留」。
- 会话的追踪清单已移除（隔离环境清单目录剩余 0 项）。

### 窄屏

同一隔离页面设置 `390 × 844` 视口后，页面实测：

- `innerWidth = 390`
- `document.documentElement.scrollWidth = 390`
- 回收站滚动容器 `scrollWidth = clientWidth = 385`

无横向溢出；侧栏入口、标题、追踪数量、路径和按钮均可见。窄屏截图仅用于临时核对，未作为发布资产保留。

## 真实 DSH 服务集成验证

![真实 DSH 0.4 会话与新建成果清理验证摘要](screenshots/verification-delete-safety.png)

图像由 [`verification/report-src/delete-safety.html`](../verification/report-src/delete-safety.html) 用无头 Chrome 以 `1600 × 1440` 渲染，概括真实运行结果和测试覆盖。机器可读断言记录见 [`verification/latest-real-dsh-report.json`](../verification/latest-real-dsh-report.json)。

```sh
npm run test:integration
```

测试运行器 [`tests/integration/run.mjs`](../tests/integration/run.mjs) 使用临时目录作为 `DSH_HOME`，通过 `--patch` 仅在隔离进程挂载一次性 driver。driver 注入真实 `workspaceRegistry`、`sessionPersistence`、`sessionQuery` 并调用插件真实 `createRecycleBinService(ctx, { tracker })` 与 `GeneratedArtifactTracker`。

本次 **36 项真实 DSH 0.4 集成断言全部通过**，包括：

- JSONL 后端真实报告 `capabilities().delete === true`，会话日志真实落盘。
- 列表解析真实 `environments.mainDirectory()`，并返回追踪器的文件计数。
- 在真实合成工作区中先建立基线，新建 `integration-generated.html` 与 `integration-assets/page.css`；预览只列这两个文件和新的 `integration-assets` 目录，不含原有 `source.txt`。
- 不带令牌调用删除被 `confirmation-required` 拒绝：真实会话目录、目标日志和新建文件都未改变，后端删除预留尚未获取。
- 使用预览令牌：真实 `reserveDeletion()` 取得写锁，注册表和预留删除目标会话成功，随后追踪器仅移除确认的 HTML/CSS 文件和变空的新目录。
- 目标会话从真实持久化列表、归档集合和成员中消失；原有 `source.txt` 和所在目录仍在且字节一致。
- 兄弟会话、另一工作区的会话、归档/成员引用、工作区环境均保留；追踪清单被清除。
- 所有临时目录和进程在测试后清理，未接触真实 `~/.dsh`。

## 单元测试、故障注入和真实 Host 激活

`npm run check` 执行 `node --check index.js`、`node --check tracking.js`、`node --check client.js` 和 `npm test`。**29 项单元/包清单测试全部通过**。

文件追踪测试使用真实临时文件系统与可替换的文件删除实现，覆盖：

- 基线中的原有文件不计入；仅新增普通文件和目录被记录。
- 同一 Agent 在后续回合修改自己的新建文件，清单哈希随之更新。
- Agent 回合之外（含归档后、重启后）修改的新建文件被永久保留；清理时即使拿到旧预览也不会删除变化后的字节。
- 生成文件中后来放入用户文件时，只删追踪的生成文件，不用 `rmdir` 强制删除非空目录。
- 清单跨实例持久化；本地子代理的新建文件归到根会话，独立 Agent 不混入。
- `.git` 元数据、工作目录外的文件不追踪。
- 扫描超过条目上限时 `fail closed`，记录 `scan-limit` 缺口并且不将扫描结果当作可清理清单。
- 模拟 `EBUSY` 时报告 `cleanupPending`、保留清单；重启后的实例再次校验并完成删除，不把失败伪装成成功。

Host 服务测试在模拟 DSH 0.4 契约上额外覆盖：

- 缺少令牌不能触及后端或工作区文件；预览后文件被改写，重算令牌不同并要求重新确认。
- 新会话/后端删除流程失败时不删除任何生成物，清单仍在，可重试。
- 只有会话删除成功后，追踪的新建文件才被移除。
- 原有空闲 Agent 释放、活动保护、不支持的后端、写锁占用、注册表回滚、后端回滚、兄弟会话隔离与原有文件逐字节一致仍全部通过。
- 包元数据为 `@jingwei12/dsh-recycle-bin@1.2.0`、MIT、public、DSH 0.4 引擎，发布文件清单包含 `tracking.js`。

在真实桌面 DSH `0.4.0-alpha.1` 中应用候选版本后，本机 `DSH_HOME/state/dsh-recycle-bin/sessions/` 出现当前会话的追踪清单：`version=1`、`observed=true`、`roots=1`、`gaps=0`，证明真实 Host 的 `apply` 与工具前基线监听成功激活。桌面窗口当时正被正在进行的对话占用，未在该真实用户会话中执行删除测试；界面删除交互在隔离合成实例中验证，真实服务删除通过上述集成测试验证。

## 限制

- 固定针对 DSH `0.4.0-alpha.1`。预发布内部事件仍可能变化；追踪事件形状不匹配时无法保证发现所有文件，预览会显示缺口或没有记录。
- 追踪从 `1.2.0` Host 参与真实回合开始；升级前已存在的新建文件不能可靠追溯。截图测试是通过真实 tracker API 为合成会话预置观测数据，并非让模型实际调用工具生成网页。
- 不清理原有文件改动、后来被修改的生成物、工作区外/其他机器的文件、DSH 共享附件和缓存、子代理独立会话记录、Git/npm 等外部副作用。完整清单见 [README 删除范围](../README.md#删除范围重要)。
- 内容哈希不是安全擦除；备份、文件系统历史与某些外部副本不在此功能保证范围。
- 旧的纯模拟文件系统演示脚本仍位于 [`verification/isolation-demo.mjs`](../verification/isolation-demo.mjs)；它只写被忽略的 `verification/demo/`，不属于 `1.2.0` 的发布验证依据。
