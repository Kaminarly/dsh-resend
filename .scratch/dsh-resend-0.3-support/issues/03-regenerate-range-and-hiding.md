# 03 — Regenerate、操作范围限制与固定隐藏

**What to build:** 在 DSH 0.3.0-rc.2 宿主下，用户可以从助手回复发起 Regenerate，并按「操作范围限制」分别限制 Edit-and-resend 与 Regenerate 只能作用于最后一条用户消息或最后一条助手回复。被替换的消息继续固定从 Transcript 中隐藏，原始 Session log 保留；Rewind point 继续显示计数通知或失败的「再次发送」行，重试只重试发送、不重复回退。

**Blocked by:** 02 — Client 加载与 Edit-and-resend 主路径

**Status:** ready-for-human

- [x] 助手回复旁出现可用的 Regenerate 入口，能完成一次重新生成。
- [x] 两项操作范围限制互相独立，分别覆盖 Edit-and-resend 与 Regenerate，并按当前有效对话而不是屏幕显示位置判断。
- [x] 被替换的消息固定隐藏，原始 Session log 中的记录仍然保留。
- [x] Rewind point 显示正确的计数通知；prompt 未排队时显示错误行，「再次发送」只重试发送，不再次写入回退对。
- [x] 相关客户端集成测试在新宿主下通过。

## Comments

### 2026-12-15 — Regenerate、范围限制与固定隐藏完成（agent）

行为本身在 issue 02 机械迁移后已恢复；本 issue 补上此前只覆盖到组件/主机局部的真实宿主集成证据，未改动源码。

**改动**
- 新增 `test/regenerate-integration.test.mjs`：
  - 从真实 Host 组合、Gateway 与安装版 Chat assembler 渲染最后一条助手回复的 Regenerate 入口，点击后验证 Host 回退、`followup` 重新发送原问题（`second prompt`）、原始 Session log 前缀保留、表面续接为 `[0, 3, 13, 14]`；重新装配后 Rewind point 显示与隐藏计划一致的计数通知，被替换的 user / assistant-step / turn-tail 行隐藏，新行可见。
  - 使用不会接收 prompt 的 agent 触发无 `resendMessageId` 的成功回包，验证 Rewind point 显示错误行；点击「再次发送」后只重试发送（`resend/apply`），不产生第二次回退或新的审计/载体事件，成功后回到计数通知。
  - 切片安装版 `TurnTailNodeView`，验证它调用 `conversation.chat.assistant-actions` 并把 `messageId` 交给插件注册的 Regenerate 控件，按钮可用且点击产生一次 `regenerate` 操作。

**验证**
- `npx vitest run test/regenerate-integration.test.mjs test/regenerate-control.test.mjs test/regenerate-range.test.mjs test/edit-hiding.test.mjs test/edit-range.test.mjs test/edit-range-assembly.test.mjs test/edit-range-host.test.mjs test/hidden-history-residuals.test.mjs test/rewind-row.test.mjs test/operation-gateway.test.mjs test/edit-resend-integration.test.mjs test/settings-locale-boundary.test.mjs test/resolution.test.mjs test/apply-refusals.test.mjs test/resend.test.mjs test/write-pair.test.mjs`：16 files、239 passed。
- `DSH_SETTINGS_HOST_ROOT=.` 下 `test/regenerate-integration.test.mjs` 3 passed，确认 CI 使用的仓库内宿主包路径同样可运行。
- 全量 `npm test`：54 files（48 passed / 1 skipped）、886 tests（803 passed / 69 failed / 14 skipped）；69 个失败与改动前相同，只集中在 issue 04/05 的 5 个文件，本次未新增失败。

**遗留（不属本 issue）**
- `integrated-acceptance` 中 saved ranges / restart fixed-hiding 用例仍在保存设置第一步失败，`preferences-persistence` 与 `cross-window-policy` 的同类失败同属 issue 04；`bounded-content-preview-ui`、`revalidation-recovery-ui` 属 issue 05。
