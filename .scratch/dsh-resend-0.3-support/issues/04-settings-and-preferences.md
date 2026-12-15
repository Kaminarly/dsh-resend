# 04 — 设置页与偏好持久化

**What to build:** 「DSH Resend」设置页在 DSH 0.3.0-rc.2 宿主下正常加载与导航；显示编辑重发按钮、显示重新生成按钮、只允许编辑最后一条用户消息、只允许重新生成最后一条助手回复这四项设置按 Profile 持久化，重新加载后仍然保留；跨窗口的设置变化保持一致。

**Blocked by:** 02 — Client 加载与 Edit-and-resend 主路径

**Status:** ready-for-human

- [x] 设置页在真实 0.3.0 宿主设置客户端中加载，导航入口与布局保持原行为。
- [x] 四项设置可按 Profile 读写并持久化，重新加载后值不丢失。
- [x] 两个显示开关能实际隐藏或显示对应操作入口。
- [x] 两个操作范围限制的配置值被有效读取；跨窗口修改后其他窗口读取到一致结果。
- [x] 设置宿主测试辅助迁到 Cordis 4.2 与 0.3.0 宿主设置客户端，相关集成测试通过。

## Comments

### 2026-12-15 — 设置页与偏好持久化在 0.3.0 宿主下恢复（agent）

**根因**
0.3.0 的 `ConfigEditor` 在写入配置前要求插件条目的声明位于 `loaded.prefix` 内。设置宿主测试辅助此前通过 `profileContext.readPatches` 在补丁列表最前面合成 `dsh-resend` 的 insert 行，而 `ConfigEditor.load()` 只读取磁盘上的 Profile 目录，看不到这条声明，因此每次 `settings.mutate` 都抛出 `Configuration for "dsh-resend" is overridden by a home patch or command-line overlay`。客户端偏好保存把这个拒绝当作失败返回 `false`，导致 `preferences-persistence`、`cross-window-policy`、`integrated-acceptance` 中所有设置写入失败；插件源码本身不需要改动。

**改动**（仅测试辅助）
- `test/helpers/settings-host.mjs`：不再用 `profileContext.readPatches` 合成基础 insert；首次创建 Profile 时将 `dsh-resend` 的 insert 行写入 Profile 自己的 `cordis.patch.yml`（与 `ConfigEditor` 读写同一层），已存在补丁文件时保留原值，覆盖重启后设置不丢失。Profile context 的旧字段 `overlays` 同步为 0.3.0 `readProfilePatches` 读取的 `overlayPaths`。Cordis 4.2 与 0.3.0 宿主设置客户端仍经 `settingsClientProvider` 直接装配。

**验证**
- `npx vitest run test/preferences-persistence.test.mjs test/cross-window-policy.test.mjs test/integrated-acceptance.test.mjs test/settings-navigation.test.mjs test/settings-locale-boundary.test.mjs`：5 files、80 passed。
- `DSH_SETTINGS_HOST_ROOT=.` 下运行同一组 5 个文件：80 passed（覆盖 CI 使用的仓库内锁定宿主包路径）。
- 全量 `npm test`：54 files（51 passed / 2 failed / 1 skipped）、886 tests（848 passed / 24 failed / 14 skipped）；24 个失败仅在 `bounded-content-preview-ui` 与 `revalidation-recovery-ui`，属 issue 05，其余全部通过。
- `npm run check` 退出 0；宿主契约仍为 60 条非阻断 DRIFT，属 issue 06。

**验收覆盖**
- 设置页：`settings-navigation` 用安装版 `dsh-client-ui-settings-general` 渲染导航入口，验证编辑图标、标签与原布局；`preferences-persistence` 用安装版 `dsh-client-ui-settings` 的 `ConfigForms` 渲染真实设置行。
- 四项设置持久化：覆盖页面刷新、宿主重启、Profile 隔离与四项分别恢复。
- 两个显示开关：`cross-window-policy` 验证隐藏与重新显示 Edit、Regenerate 入口，以及开关与范围限制的联动。
- 两个操作范围限制：保存值被 direct operation service 读取，跨窗口修改后另一窗口读取到一致结果；`integrated-acceptance` 覆盖全部 16 种范围组合。

**遗留（不属本 issue）**
- `bounded-content-preview-ui`、`revalidation-recovery-ui` 的 24 个失败属 issue 05。
