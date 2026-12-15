# 03 — 预重构：按实体可配置的定位 seam + 共享容错花括号扫描器

Type: task
Status: ready-for-agent
Blocked by: 02
Parent: [spec.md](../spec.md)

**要构建什么：** 把契约门的「定位机制」做成按实体可配置的 seam（spec 策略 D 的骨架）：Host plugin 实体保留现有缩进扫描，Client plugin 实体可插入新定位器，默认行为不变。同时从原型与 `conversation-assembler` 先例提炼出生产级花括号扫描器（识别字符串/模板/注释/正则，容反引号），作为共享 helper。这是「先让改动变容易」：本票完成后，门在现有可读夹具上保持绿，不新增任何断言能力，只把机制变成可插拔，为 05/06 铺路。

**验收标准：**

- [ ] 定位机制按实体可配置；Host plugin 实体仍走缩进扫描，断言结果逐字节不变。
- [ ] 生产级花括号扫描器落地为共享 helper，覆盖字符串/模板（含 `${}`）/注释/正则，容反引号；有单元测试。
- [ ] 现有 host-contract 测试与 `npm run check` 在 installed/CI 双模式保持绿（无行为变化）。
- [ ] 不改变任何 PRESENT/ABSENT/catalog/chain-seat 断言结果；定位失败仍报漂移，不静默放宽。

## Comments