# 偏好读取与 `mirror.load()` 的公开 API 风险

Status: needs-triage

日期：2026-12-15。背景：`src/preferences.js` 直接调用 `SettingsDescribeMirror` 的 concrete 方法 `mirror.load()` 作为强制刷新；该方法未在 `SettingsDescribeFace` 公开，`ensure()` 不等价，在 0.3.0-rc.2 中仍可用。宿主若将其改为私有、改名或替换刷新聚合方式，设置读取会失效。本次迁移保持 `mirror.load()` 不动。

## 目标

- 在宿主提供公开等价刷新 API 后替换 `mirror.load()`，或为 API 不可用提供可检测的降级与明确错误提示。
- 在替换前把该依赖集中到单一适配点并补充回归测试。

## 非目标

- 不在本项改变设置持久化格式、跨窗口同步语义或 `ensure()` 的使用方式。
- 不要求宿主在本次提供新 API。

## 验收标准

- 记录当前宿主版本下 `SettingsDescribeMirror` 的公开表面与 `mirror.load()` 的实际可用事实，并指明来源版本。
- 替换或适配后，设置加载、保存、失败重试、跨窗口同步与重启保留测试通过。
- API 不可用时有明确错误 UI 或日志，不静默使用陈旧值。
