# 09 — 把锚点策略扩展到 0.3.0 的包搬迁与 `exports.X=` 形态

Type: task
Status: needs-triage
Blocked by: 01–08（契约锚点提案主体）
Parent: [spec.md](../spec.md)

**要构建什么：** 把 01–08 的锚点策略扩展到 0.3.0-rc.2 基线，恢复本次迁移中被降级为「锚点定位失败」的宿主契约断言：

- `Session`、`SurfaceManager`、`SessionStore` 与 `foldSurface` 从 `@deepseek-ai/dsh-session` 迁到 `@deepseek-ai/dsh-session-store`；
- primitives 的值导出迁到 `@deepseek-ai/dsh-client-ui-primitives/client` 入口；
- client bundle 的导出采用 `exports.X=` 形态、服务名为反引号拼写、catalog 条目为紧凑单行 `{key:…}` 形态；
- 套用字符串锚点 / 花括号配对 / 跨 bundle 插槽目录搜索后，`npm run check` 对 0.3.0-rc.2 安装宿主不再以 31 条 `DRIFT ANCHOR …` 空转。

**验收标准：**

- [ ] 在 0.3.0-rc.2 安装宿主上，31 条客户端成员锚点定位失败归零，剩余 DRIFT 均为真实宿主漂移。
- [ ] host 侧新包位置、`/client` 入口、`exports.X=` 导出、反引号服务名与紧凑 catalog 均有夹具覆盖。
- [ ] 插件侧不变量继续硬失败、宿主漂移继续非阻断；定位失败仍报告为漂移而不是通过。
- [ ] `npm run check` 与全量测试在 installed / CI 双模式通过。
