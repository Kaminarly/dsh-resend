# 06 — 宿主契约门窄适配与漂移分类

**What to build:** 宿主契约检查反映 DSH 0.3.0-rc.2 的真实宿主表面：真实搬迁登记到新包与新入口；锚点定位失败单独报告，不再伪装成宿主真实缺失成员；插件侧不变量要求 shadow 的 `user` 注册同时提供 `renderSlotChain` 与 `renderSlot`。宿主漂移继续只报告不阻断，客户端成员断言暂不复原。

**Blocked by:** 01 — 0.3.0-rc.2 版本门禁与 Host 基线；02 — Client 加载与 Edit-and-resend 主路径

**Status:** ready-for-human

- [x] 契约表把 `Session`、`SurfaceManager`、`SessionStore` 与 `foldSurface` 的锚点登记到 `@deepseek-ai/dsh-session-store`，服务注册与插槽目录锚点按 0.3.0 的实际形状修正。
- [x] primitives 的导出条目指向 `/client` 入口，并补全插件实际导入但契约表遗漏的名称。
- [x] 漂移输出明确区分「锚点定位失败」与「宿主真实缺失成员」，并有夹具测试覆盖两类。
- [x] 插件侧不变量在 shadow 注册缺少 `renderSlot` 时硬失败，正常注册同时提供两个绑定时通过。
- [x] 宿主漂移仍不阻断构建，插件侧不变量仍硬失败。
- [x] 本次不实现契约锚点提案；31 条客户端成员断言仍以「锚点定位失败」类别报告，不误报为成员被移除。

## Comments

### 2026-12-15 — 宿主契约门窄适配与漂移分类完成（agent）

- `scripts/host-contract.mjs`：`Session`、`SurfaceManager`、`SessionStore` 的宿主锚点迁到 `@deepseek-ai/dsh-session-store`；`foldSurface` 单独登记到该包并从 `dsh-session` 导出条目移除；primitives 条目改为 `@deepseek-ai/dsh-client-ui-primitives/client` → `lib/client.js`，补齐 `Checkbox`、`Modal`、`FileTypeIcon`、`IconCheckOutlineRegular`、`IconShieldOutlineRegular` 等实际导入名称并移除已迁移的 `rankByName`；catalog 定位改为按 `{key:…}` 条目切分，兼容 0.3.0 的单行反引号目录；chain-seat 不变量登记 `renderSlotChain` 与 `renderSlot` 两个绑定。
- `scripts/check-host-contract.mjs`：实体声明找不到时输出 `DRIFT ANCHOR …`（锚点定位失败），真实缺失成员仍输出 `DRIFT PRESENT …`，汇总分开计数；服务注册接受反引号拼写并在实体区域定位失败时仍检查服务名；导出检查支持客户端的 `exports.X=` 形态；`renderSlot` 缺失成为插件侧硬失败。
- `test/helpers/host-contract.mjs`、`test/host-contract.test.mjs`、`test/asar-reader.test.mjs`：夹具版本更新到 `0.3.0-rc.2`；新增紧凑反引号 catalog、`exports.X=`、反引号服务名、锚点失败与真实缺失对照、缺少 `renderSlot` 硬失败等用例；同步旧包路径断言。

**验证：**

- `npm run check` 退出 0：`check-syntax`、`check-typert` 通过；宿主契约对安装的 packed app 报告 31 条 `DRIFT ANCHOR`（全部为客户端成员锚点定位失败），0 条其他宿主漂移，非阻断。
- `npx vitest run test/host-contract.test.mjs`：144 passed / 5 skipped。
- 全量 `npm test`：53 passed / 1 skipped（54 files），882 passed / 14 skipped（896 tests）。

**遗留：** 31 条客户端成员断言仍未恢复，按 spec 留给后续契约锚点提案；本次未实现字符串锚点、花括号配对、运行时 inspect 或 AST 方案。
