# 1.1.1 验证记录与截图

本页材料生成于 **2026-12-24**，对应当前公开包 `@jingwei12/dsh-recycle-bin@1.1.1` 和 DeepSeek Harness `0.4.0-alpha.1`。所有界面截图、会话、工作区和文件均为隔离环境中的合成数据，不包含真实用户会话、路径或凭证。`1.1.1` 仅调整 npm scope 与版本号，功能和界面与验证时使用的 `1.1.0` 代码一致。

## 界面截图

### 回收站面板

![隔离 DSH 中的回收站面板](screenshots/recycle-bin-panel.png)

在独立的临时 `DSH_HOME` 中初始化 stock Web profile，以本地链接挂载本插件，由真实 `workspaceRegistry` 和 JSONL `sessionPersistence` 创建 3 个合成工作区及归档会话，再通过无头 Chrome 打开该隔离实例。截图展示了插件 Client 在 DSH 0.4 中实际注册的侧栏入口、真实工作区环境路径、标题、搜索框与操作按钮。

### 永久删除确认

![永久删除确认对话框](screenshots/delete-confirmation.png)

在同一合成环境点击「永久删除」生成。对话框明确说明不可恢复及不会删除的范围；截图后点击「取消」，未删除截图数据。

## 真实 DSH 服务集成验证

![真实 DSH 0.4 删除安全验证摘要](screenshots/verification-delete-safety.png)

图像由 [`verification/report-src/delete-safety.html`](../verification/report-src/delete-safety.html) 渲染，概括了真实运行结果和测试覆盖。原始断言记录见 [`verification/latest-real-dsh-report.json`](../verification/latest-real-dsh-report.json)。

测试命令：

```sh
npm run test:integration
```

测试运行器 [`tests/integration/run.mjs`](../tests/integration/run.mjs) 使用 Node.js 创建临时目录作为 `DSH_HOME`，以 DSH CLI 初始化独立 profile，并通过 `--patch` 只在该隔离进程中挂载一次性 driver（[`driver.mjs`](../tests/integration/driver.mjs)）。driver 注入真实 `workspaceRegistry`、`sessionPersistence`、`sessionQuery` 服务并调用插件导出的真实 `createRecycleBinService(ctx)`。

本次运行的 25 项断言全部通过：

- 真实 JSONL 后端报告 `capabilities().delete === true`，会话日志真实落盘。
- 列表从真实 `environments.mainDirectory(defaultEnvironmentId)` 解析出两个工作区的主目录。
- 对另一个工作区会话执行还原：归档集合移除 ID，工作区归属保留；随后重新归档成功。
- 执行永久删除：真实 `reserveDeletion()` 接管写锁，插件的注册表更新与预留删除完成。
- 目标会话专属目录被后端删除，从真实持久化列表、归档集合和工作区成员中消失。
- 兄弟会话、另一工作区的会话、其归档/成员引用以及工作区项目源文件保持不变。
- 临时目录和进程在测试后清理。

## 单元测试和故障注入

`npm run check` 执行语法检查与 `npm test`。Host 单元测试用模拟的 DSH 0.4 契约覆盖：

- `environments` 工作区路径解析、标题与 live 状态列表。
- 闲置驻留 Agent 仅按精确会话标签释放；无生命周期 effect 时拒绝删除。
- 运行中/活动工作保护、未归档会话保护、删除能力缺失时的保守拒绝。
- 后端写锁被其他 writer 占用时返回 `session-live` 且不删除。
- 注册表写入失败时恢复工作区成员，后端 `delete()` 未被调用，预留释放。
- 后端删除失败时恢复成员位置、归档顺序、pin 状态，并释放预留。
- 成功后仅目标会话目录消失，其他文件逐字节一致。
- 旧版 staging 目录清理仅影响插件自己的遗留目录。

另有包清单元数据测试，保证公开包名、MIT 许可证、发布配置，以及 bundle patch 与 Client 模块 ID 一致。

## 限制与复现材料

- 测试固定针对 `0.4.0-alpha.1`。DSH 处于快速演进期，其他 0.4 预发布版本虽可能满足引擎范围，但尚未经过验证。
- CI 在 Ubuntu 与 Windows 上运行单元测试、固定版本真实 DSH 集成测试和 `npm pack --dry-run`。
- 旧版纯模拟文件系统演示脚本位于 [`verification/isolation-demo.mjs`](../verification/isolation-demo.mjs)；其输出仅写入被忽略的 `verification/demo/`。
- 历史 1.0.0 手动 staging 截图与报告源已移除，因为它们描述的目录校验、staging 与回滚路径已不再属于当前实现。
