# 01 — 分离宿主非 rewind replacement 的分类

Type: task
Status: needs-triage
Blocked by: 无
Parent: [spec.md](../spec.md)

**要构建什么：** 在 `SURFACE_SHADOW_DEFINITION` 及资格判断中区分「本插件写入的 rewind carrier」「compaction checkpoint」与「宿主自行产生的其他 replacement」，让最后一类不参与隐藏计划与回退资格。

**验收标准：**

- [ ] 宿主 `system-prompt`、tool-result 等 replacement 的夹具不进入隐藏计划与可回退资格。
- [ ] 本插件 rewind carrier 与 compact-checkpoint 的既有分类和用户可见行为不变。
- [ ] 相关 Host / Client 测试与全量 `npm test` 通过。
