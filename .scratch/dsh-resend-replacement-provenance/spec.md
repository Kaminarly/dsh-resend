# 非 rewind replacement 的 provenance 分类

Status: needs-triage

日期：2026-12-15。背景：`src/user-actions.js` 的 `SURFACE_SHADOW_DEFINITION` 将所有 `surfaceOp.op === 'replace'` 的 replacement 记录为隐藏资格，仅把 `data.source.kind === 'compact-checkpoint'` 标为 compacted 而不进入隐藏计划。宿主自行产生的其他 replacement（如 `system-prompt`、tool-result 重写）仍落入「可被本插件 rewind」的非 compacted 分类。本次 0.3.0 迁移维持这一既有分类，不扩大改动面。

## 目标

- 用可验证的 provenance 区分本插件可隐藏的 rewind replacement、compaction checkpoint 与宿主其他 replacement。
- 避免把宿主自己的替换误判为可回退历史，导致隐藏计划或操作资格计算错误。

## 非目标

- 不改变 Session log 格式与现有 rewind 写入语义。
- 不实现契约锚点提案或重构宿主依赖。
- 不改变用户可见的隐藏提示与 Rewind point 文案。

## 验收标准

- 为 `system-prompt`、tool-result 等宿主 replacement 建立夹具，验证其不进入隐藏计划或可回退资格。
- 既有 compact-checkpoint 与 rewind replacement 的隐藏行为保持不变。
- 相关 Host、Client 测试与真实宿主运行验证通过。
