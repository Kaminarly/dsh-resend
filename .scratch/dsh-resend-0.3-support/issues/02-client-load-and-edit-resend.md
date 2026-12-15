# 02 — Client 加载与 Edit-and-resend 主路径

**What to build:** Client plugin 在 DSH 0.3.0-rc.2 的 Web 客户端中挂载。用户在已发送的用户消息上看到编辑入口，打开独立的临时输入框，可引用文件或目录、选择 Skill 调用、撤销与重做，并完成一次 Edit-and-resend；用户消息行在宿主新的 `renderSlot` 绑定要求下正常渲染而不崩溃。技能菜单改用宿主共享搜索库排序，构建与 Client 测试替身同步更新。

**Blocked by:** 01 — 0.3.0-rc.2 版本门禁与 Host 基线

**Status:** ready-for-human

- [x] 所有对 `@deepseek-ai/dsh-client-ui-primitives` 的值导入来自 `/client` 入口，构建的 external 与测试用模块表相应更新。
- [x] 技能菜单使用 `TextSearchIndex`（来自宿主共享文本搜索库）完成过滤与排序；空查询、大小写不敏感、前缀优先与源顺序并列行为可用，测试按新匹配语义更新。
- [x] 在真实 0.3.0 宿主 Chat 客户端代码下渲染用户消息行，不因缺少 `renderSlot` 抛出，编辑入口仍然出现。
- [x] 打开临时输入框、文件或目录引用、Skill 选择、撤销与重做、关闭后恢复原界面均按原行为工作。
- [x] 一次完整的 Edit-and-resend 从 Client 入口到 Host 回退、提示发送与会话续接成功。
- [x] 相关 jsdom 集成测试与构建产物校验通过。

## Comments

### 2026-12-15 — 来自 issue 01 的前置说明（agent）

issue 01 为让 Typert 门禁在 0.3.0 下可运行，已前置完成本 issue 的两项基础改动，请勿重复：
- `src/reference-menu.js` 已改用内联 `TextSearchIndex`（`@deepseek-ai/dsh-util-text-search`，dev 依赖、非 peer、不注入），不再导入 `rankByName`。**仍需**按新匹配语义更新相关测试预期。
- `scripts/client-bundle.mjs` 已重写为物化 primitives `/client` 的 minified rolldown 分包以取真实 Modal/Checkbox，并移除 `rankByName`；`src/client.js` 的 `ctx.root` 已迁 `ctx[Symbol.for('cordis.root')]`。

仍待本 issue 完成：primitives 值导入统一改 `/client` 入口（含 build external 与测试 module table）、shadow `user` 注册补 `renderSlot`/`renderSlotChain`、真实宿主 Chat 渲染回归，以及编辑重发主路径的 jsdom 集成测试。当前失败文件：edit-hiding、edit-range-assembly、rewind-row、bounded-content-preview-ui、revalidation-recovery-ui、hidden-history-residuals、regenerate-control、integrated-acceptance 等。

### 2026-12-15 — Client 加载与 Edit-and-resend 主路径完成（agent）

已实现并验证。

**改动**
- primitives 值导入：`src/` 下 12 个文件均改为 `@deepseek-ai/dsh-client-ui-primitives/client`；`scripts/build.mjs` 的 client external、`scripts/client-bundle.mjs` 的 `MODULE_TABLE`、`test/rewind-row.test.mjs` 的图标校验路径与 `test/client-half-bundle.test.mjs` 的模块表断言同步；`scripts/preview-ui.mjs`、`scripts/fixtures/rich-input-browser.js`、`scripts/fixtures/native-trigger-menu.mjs` 的种子表键同步为 `/client`。
- Shadow `user` 注册：`src/client.js` 在 `inject` 同时提供 `renderSlotChain: () => null` 与 `renderSlot: () => null`，不声明 children；`test/native-user-actions.test.mjs` 断言两个绑定都存在并以真实安装宿主 `UserMessageNodeView` + 带 `messageId` 的节点渲染，证明不因缺少 `renderSlot` 抛错且编辑入口仍在。
- 宿主测试夹具：`test/helpers/conversation-assembler.mjs` 切片前置 0.3.0 chat bundle 自带的 `SURFACE_EVENT_TYPES` / `isAppendSurfaceEvent` 辅助函数，并改用 `_deepseek_ai_dsh_client_ui_primitives_client` 替身键；`test/settings-navigation.test.mjs` 补 `renderFactorySlot` 并改用 `/client` 替身键；`test/rewind-row.test.mjs` 按实际 `console.warn` 通道验证边界日志。
- 技能菜单新语义测试：`test/rich-input.test.mjs` 新增用例覆盖空查询保留源顺序、大小写不敏感（含 label 键）、前缀优先于子串、同分保持源顺序，以及模糊子序列必须从词首开始。
- 新增 `test/edit-resend-integration.test.mjs`：从真实 Host 组合 + Gateway + Client bundle + 安装版 assembler 渲染用户消息行，打开临时输入框、修改文本、Enter 触发 `resend/apply`，验证 Host 写入一次审计、回退提示发送（`followUp` 内容为编辑后文本）、原始日志保留、会话面续接成功，并且接受后临时输入框关闭。

**验证**
- `npm run check` 退出 0（check-syntax、check-typert、check-host-contract；宿主契约仍有 60 条 DRIFT，属 issue 06）。
- `npm run build` 后 `test/build-artifacts.test.mjs`、`test/client-half-bundle.test.mjs` 通过。
- `test/rich-input.test.mjs`、`test/native-user-actions.test.mjs`、`test/rewind-row.test.mjs`、`test/edit-hiding.test.mjs`、`test/edit-range-assembly.test.mjs`、`test/regenerate-control.test.mjs`、`test/hidden-history-residuals.test.mjs`、`test/edit-resend-integration.test.mjs` 全绿（143 passed / 5 skipped）。

**遗留（不属本 issue）**
- `preferences-persistence`、`cross-window-policy`、`integrated-acceptance` 的保存设置失败属 issue 04；`bounded-content-preview-ui`、`revalidation-recovery-ui` 的失败属 issue 05；宿主契约表迁到 `/client`、导出名补全与漂移分类属 issue 06。
