# 08 — 双模式回归、漂移文案区分与 GUIDE 更新

Type: task
Status: ready-for-agent
Blocked by: 05, 06, 07
Parent: [spec.md](../spec.md)

**要构建什么：** 收尾集成：把「定位失败」DRIFT 文案与「真实删成员」明确区分，避免维护者把定位失败误读为宿主删成员（spec §6 Q4）；验证 `npm run check` 与全量测试在 installed/CI 双模式保持绿、spec §7 验收线全部满足；更新 GUIDE 契约门说明，描述锚点策略与 minify 世代的有效断言。

**验收标准：**

- [ ] 定位失败 DRIFT 文案与真实缺失明确区分，维护者可一眼辨别。
- [ ] spec §7 验收逐条满足：client 侧重新断言、定位失败 DRIFT 归零、方向性回归、host 侧与导入路径不受影响、双模式绿。
- [ ] 插件侧不变量硬失败、宿主漂移非阻断的语义不变。
- [ ] GUIDE 契约门说明更新，描述锚点策略；若触及 README/GUIDE 兼容性段，按 AGENTS.md 约定只写最新已验证组合。
- [ ] 全量测试与 `npm run check` 在 installed/CI 双模式绿。

## Comments