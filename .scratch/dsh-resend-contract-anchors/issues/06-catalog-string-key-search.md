# 06 — 插槽目录改为字符串键搜索，重新断言

Type: task
Status: ready-for-agent
Blocked by: 03, 04
Parent: [spec.md](../spec.md)

**要构建什么：** 把 catalog 条目定位从「`key: "slot"` 行标记 + 缩进」改为按 Slot 字符串键搜索（按 01 结论决定是否跨 bundle，不再钉死 runner）+ 花括号配对条目，恢复 minify 形状下的 kind / standardProps / ownerProps 断言。一个 Slot 多处声明仍报歧义漂移，不取首个匹配。完成后，三个 catalog Slot 在安装版 rc.5 上重新做出有效断言，因定位失败产生的「missing」DRIFT 归零。

**验收标准：**

- [ ] 三个 catalog Slot 在 rc.5 上重新断言 kind / standardProps / ownerProps；定位失败 DRIFT 归零。
- [ ] 搜索范围与歧义处理按 01 结论实现；一个 Slot 多处声明→歧义漂移，不读首个。
- [ ] 方向性回归在 minify 夹具上：删 Slot/删 prop→红；kind 改变→红；重复声明→歧义漂移。
- [ ] catalog 文件缺失仍报漂移，不静默跳过条目断言。
- [ ] `npm run check` 与全量测试双模式保持绿。

## Comments