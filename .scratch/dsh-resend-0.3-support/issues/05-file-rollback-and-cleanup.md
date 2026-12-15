# 05 — 文件回滚、内容预览与清理入口

**What to build:** 编辑重发与重新生成前的文件回滚流程在 DSH 0.3.0-rc.2 下继续可用：先展示文件回滚预览，分别列出可还原文件与保留文件及原因；可查看文件回滚内容预览；用户勾选选中还原文件，未勾选的文件按用户选择保留处理；部分还原失败时显示逐文件结果，并在重新检查后决定剩余文件。设置中的「清理无用残留」与「按会话清除回滚数据」继续工作，升级后仍能识别旧会话的回滚数据。

**Blocked by:** 02 — Client 加载与 Edit-and-resend 主路径

**Status:** ready-for-human

- [x] 编辑重发与重新生成前检查文件改动，存在改动时先显示文件回滚预览，不直接写入。
- [x] 文件回滚内容预览标出将删除和恢复的行，并遵守既有的可预览范围限制。
- [x] 确认仅执行选中还原文件；用户选择保留的文件在本次成功后不再被同一回滚点自动补还原。
- [x] 部分失败或系统无法还原时逐文件展示结果，停止自动续接并允许重新检查。
- [x] 「清理无用残留」与「按会话清除回滚数据」按既有语义预览并执行，保护仍被引用的内容。
- [x] 升级后仍能识别旧会话的回滚数据；无文件快照的会话仍可被按会话清除选择。
- [x] 相关 Host 与客户端测试在新基线下通过。

## Comments

### 2026-12-15 — 文件回滚、内容预览与清理在 0.3.0 下恢复（agent）

行为与源码无需改动；问题在测试辅助对 0.3.0 宿主 `Modal` 的装配方式。

**根因**
`scripts/client-bundle.mjs` 为绕过 primitives 的压缩分包，在 Node VM 中重放了 `/client` 的注册，但给 VM 的是定义期固定的假 `document`/`window`。0.3.0 的真实 `Modal` 在渲染时调用 `createPortal(..., document.body)`，于是把 React 的 portal 指向了假元素，内容预览相关测试全部抛出 `Target container is not a DOM element`；卸载路径还因 VM 上下文缺少 `HTMLElement` 等浏览器全局量失败。升级前的脚本是手工切片 `Modal` 源码并用取值器读取全局 `document`，所以没有暴露这个问题。

**改动**
- `scripts/client-bundle.mjs`：`materializePrimitives` 的 VM 上下文改为在访问时解析全局 `window`/`document`/`navigator`，并补齐 `HTMLElement`、`Element`、`Node`、`MutationObserver`、`ResizeObserver`、`getComputedStyle`、`requestAnimationFrame` 等渲染/卸载期会用到的浏览器全局量；无 DOM 的纯 Node 调用仍回落到最小替身。真实宿主 `Modal`/`Checkbox` 得以在 jsdom 的 document 上挂载。
- `test/bounded-content-preview-ui.test.mjs`：不再查找旧切片替身生成的 `.host-modal-mask`，改为从前景内容对话框的父节点定位同级的遮罩层，保持“只关闭前景对话框”的断言。

**覆盖的行为（既有测试，全部在新基线下通过）**
- 编辑重发/重新生成前的文件回滚预检与选择性还原、保留文件不补还原：`file-rollback-ui`、`selective-rollback-ui`、`selective-rollback`、`selective-rollback-race`、`session-rollback-replay`。
- 内容预览的删除/恢复行标记、范围限制、失焦重查、过期与部分失败后的逐文件结果和重新检查：`bounded-content-preview`、`bounded-content-preview-ui`、`revalidation-recovery-ui`、`file-rollback-race`。
- 「清理无用残留」与「按会话清除回滚数据」的预览/执行、共享内容保护、旧会话与无文件快照会话的识别：`storage-cleanup`、`storage-cleanup-ui`。
- 升级后的旧格式回滚完成记录仍按“已还原”识别：`selective-rollback-ui` 的 legacy completion 用例。

**验证**
- `npx vitest run test/bounded-content-preview-ui.test.mjs test/revalidation-recovery-ui.test.mjs`：28 passed。
- 全量 `npm test`：53 passed / 1 skipped（54 files），872 passed / 14 skipped（886 tests）。
- `npm run check` 退出 0（宿主契约仍为 60 条非阻断 DRIFT，属 issue 06）；`npm run build` 后产物与源码一致。

**遗留（不属本 issue）**
- 宿主契约表的 `/client` 入口与漂移分类属 issue 06；文档、发布标签与本机桌面整体验收属 issue 07。
