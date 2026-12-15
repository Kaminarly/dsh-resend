# 07 — 文档、发布基线与整体验收

**What to build:** 把 README、GUIDE、安装说明与发布标签同步到最新已验证组合（DSH Desktop `2.0.28-next`、runtime `0.3.0-rc.2`、Cordis `4.2.0`）；所有 slice 集成后全量检查、测试与真实桌面操作验证通过，`v0.2.0` 可发布。兼容性章节只声明这个最新已验证组合，并说明 `engines.dsh` 是允许范围的来源。

**Blocked by:** 03 — Regenerate、操作范围限制与固定隐藏；04 — 设置页与偏好持久化；05 — 文件回滚、内容预览与清理入口；06 — 宿主契约门窄适配与漂移分类

**Status:** ready-for-human

- [x] README 与 GUIDE 的兼容性描述更新为最新已验证组合，安装标签更新为 `v0.2.0`，并说明旧版 DSH Desktop 继续使用 `0.1.3`。
- [x] 包元数据、文档断言与 CI 工作流测试全部与新的基线和夹具一致。
- [x] `npm run check`、构建、构建产物与源码一致性比较、`npm test` 全部通过。
- [x] 隔离 Profile 的 `probe`、Bundle 验收与浏览器验收通过。
- [ ] 本机 DSH Desktop 重载后插件行加载完成；逐项完成一次 Edit-and-resend、Regenerate、文件回滚预览与确认、设置修改与恢复，并确认用户消息操作不崩溃。
- [x] 契约锚点提案扩展、官方 `user-actions` slot 迁移、非 rewind replacement 分类与 `mirror.load()` 耦合风险已记录为后续 issue。
- [x] 已准备 `v0.2.0` 发布标签与说明，且没有修改 DSH 安装目录中的打包文件。

## Comments

### 2026-12-15 — 文档、发布基线与集成验收（agent）

已完成文档与验收基线的收口；本机桌面逐项操作保留给人工确认。

**文档与断言**

- `README.md`、`GUIDE.md`：兼容性章节只写已验证组合（DSH Desktop `2.0.28-next`、runtime `0.3.0-rc.2`、Cordis `4.2.0`），说明 `engines.dsh` 是允许范围的来源；安装标签与 GitHub Release 改为 `v0.2.0`，并注明旧版 DSH Desktop 继续使用 `v0.1.3`。
- `GUIDE.md` 补充打包安装的验收说明：用 `DSH_APP_ROOT` 指向展开副本运行 `probe`、Bundle 与浏览器验收，不修改 DSH 安装目录。
- `test/package-metadata.test.mjs` 新增文档断言：README/GUIDE 的发布标签、旧版入口、兼容性组合、`engines.dsh` 来源与退役基线不得再出现。

**验收夹具适配（0.3.0 安装宿主）**

- 新增 `scripts/fixtures/host-modules.mjs`：按 `__ModuleLoader__` 注册与 `provides` 映射物化安装宿主的真实 React、React DOM、primitives，并注入模块 `meta` 样式表。
- 新增 `scripts/fixtures/ui-source.mjs`：用函数/声明锚点从 0.3.0 压缩客户端源码提取原生菜单与设置面板所需代码，替代已失效的 `//#region` 切片。
- `scripts/preview-ui.mjs`、`scripts/fixtures/host-browser.mjs`、`scripts/fixtures/native-trigger-menu.mjs` 改用上述模块与来源；`scripts/fixtures/skill-host.mjs` 补上 0.3.0 技能钩子需要的 `workingDirectory`、`skills.list`/`snapshot` 与 `ctx.get` 替身；回滚验收按 0.3.0 Checkbox 的 label 包裹形态操作勾选框。

**验证结果**

- `npm run check` 退出 0：`check-syntax`、`check-typert` 通过；宿主契约对安装 app 报告 31 条客户端锚点定位失败、0 条其他宿主漂移（非阻断，后续契约锚点 issue 跟进）。
- 构建后 `lib/` 与工作区一致；`npm test`：53 passed / 1 skipped（54 files），882 passed / 14 skipped（896 tests）。
- 以展开的 0.3.0 应用作为 `DSH_APP_ROOT` 运行 `npm run probe`：Bundle 装配、Host 启动、启动审计静默、Client 注册与 served 模块校验全部 PASS。
- `npm run acceptance:bundle`、`npm run acceptance:browser`、`npm run acceptance:rollback:bundle`、`npm run acceptance:rollback:visual`、`node scripts/verify-settings-display-browser.mjs` 全部通过；浏览器验收使用安装宿主的真实前端模块与原生控件。
- 本机 DSH Desktop 通过 Profile HMR 重载后，日志确认 `dsh-resend host half loaded`，重载后未再出现 `slot.crashed` 或 `renderSlot is not a function`；未修改 DSH 安装目录中的打包文件。

**未完成项**

- 本机桌面窗口内的逐项人工操作（Edit-and-resend、Regenerate、文件回滚预览与确认、设置修改与恢复）未在停止测试前完成，保留为人工验收项；对应的真实宿主代码路径已由 jsdom 集成测试、Browser 验收与 Bundle 验收覆盖。

**遗留 issue**

- [契约锚点提案扩展到 0.3.0 包搬迁与 `exports.X=` 形态](../../dsh-resend-contract-anchors/issues/09-extend-to-0.3-bundle-migration.md)
- [迁移到官方 `conversation.chat.user-actions` slot](../../dsh-resend-user-actions-slot/spec.md)
- [非 rewind replacement 的 provenance 分类](../../dsh-resend-replacement-provenance/spec.md)
- [`mirror.load()` 的公开 API 风险](../../dsh-resend-mirror-load/spec.md)
