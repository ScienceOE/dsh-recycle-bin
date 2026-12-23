# 回收站删除范围 · 可视验证

这组材料用来回答三个问题：

1. **归档的项目指向什么？** DSH 归档的是会话（UI 中显示为项目/对话）。归档集合只保存 `SessionId`；文件位置由 `sessionPersistence.list()` 返回的快照 `location.path` 给出。工作区目录 `workspace.path` 只是列表展示信息，不参与删除。
2. **插件如何确认相关性？** 必须满足：ID 在 `archivedSessionIds` 中 → 没有运行中/活动工作 → 闲置驻留 Agent 按精确 ID 释放 → 快照为 `location.kind === 'jsonl'` → 日志父目录名精确等于 `encodeSegment(sessionId)` → 会话目录不是符号链接/Junction。详见 `screenshots/verification-07-relationship-map.png`。
3. **真的删了吗，其他东西没动吗？** `isolation-demo.mjs` 用真实 Host 服务 `createRecycleBinService(ctx).remove('session-demo-target')` 删除隔离合成目录中的目标，再对比整棵目录树、全部 SHA-256 和注册表状态。前后 Explorer 截图与结果见 `verification-08`、`verification-09`。

## 证据文件

| 文件 | 内容 |
|---|---|
| `screenshots/verification-07-relationship-map.png` | 归档记录 → 持久化快照 → 会话目录的关系图与校验门槛（源码示意） |
| `screenshots/verification-08-sessions-before-after.png` | Explorer 前后同视角：目标会话目录消失，兄弟会话保留；真实 Host 返回 `{ deleted: true, cleanupPending: false }` |
| `screenshots/verification-09-project-files-and-hashes.png` | 删除后项目源码/文档/生成报告仍在；完整 SHA-256 对照；注册表只移除目标 ID 引用 |
| `screenshots/verification-01…06-*.png` | 合成证据的 Windows Explorer 窗口截图（未拼接；左侧个人导航快捷方式已遮白，保留工具栏、地址栏与文件列表） |
| `last-run-summary.txt` | 本地运行后生成的真实脚本输出：removed 3 / added 0 / modified 0、六项哈希全部 UNCHANGED、注册表断言 PASS（生成物，不纳入版本库） |
| `demo/before.manifest.json`, `demo/after.manifest.json`, `demo/diff.json` | 删除前后逐文件清单（含 SHA-256）与差异摘要（生成物，不纳入版本库） |
| `demo/dsh-home/`, `demo/project-files/` | 本地运行 `setup` 后生成的合成 fixture；可自行打开验证目标目录确实不存在、项目文件仍在（不纳入版本库） |

## 真实与模拟的边界

- **真实执行**：文件系统的创建、重命名到 staging、`fs.rm` 递归删除、前后目录树/哈希对比，以及插件导出函数 `createRecycleBinService` 的全部校验/删除逻辑。
- **演示适配器**：`workspaceRegistry`、`sessionPersistence`、`sessionQuery` 使用与 DSH 同形的内存对象，这样不必对真实 `~/.dsh` 注入测试数据，也不会误删用户的 40+ 条真实归档。这与单元测试使用同类适配器；真实 DSH 中的端到端还原/删除已在插件安装会话中由自建测试会话验证。
- **截图脱敏**：Windows Explorer 左侧的个人快速访问/OneDrive 快捷方式名称已遮白；右侧文件列表、地址栏与状态栏保持原样。原始未遮白截图只保留在本地，不纳入版本库。
- 因此这些图片是**合成数据上的实际文件系统删除证据**，不是真实用户归档会话的删除截图。

## 复现

在 `dsh-recycle-bin` 目录执行（Windows 自带 Node 或 DSH 的 Node 均可）：

```powershell
node verification/isolation-demo.mjs setup    # 只重建 verification/demo 合成 fixture
node verification/isolation-demo.mjs run      # setup + 调用真实 remove() + 生成 diff/summary
node --test tests/*.test.mjs                 # 文件/注册表隔离、篡改路径、链接拒绝等测试
```

`isolation-demo.mjs` 只会删除 `verification/demo` 中明确名为 `session-demo-target` 的合成会话目录；它不接受外部路径参数。`verification/report-src/` 是生成说明图的 HTML 源，渲染结果在 `screenshots/verification-07…09-*.png`。
