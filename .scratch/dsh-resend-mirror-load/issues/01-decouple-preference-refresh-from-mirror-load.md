# 01 — 将偏好强制刷新从 `mirror.load()` 解耦

Type: task
Status: needs-triage
Blocked by: 宿主公开等价刷新 API（当前未提供）
Parent: [spec.md](../spec.md)

**要构建什么：** 把 `src/preferences.js` 对 `SettingsDescribeMirror.load()` concrete 方法的直接调用收拢到一个适配点；在宿主公开 API 可用时改用公开 API，否则保留受限回退并加能力检测，缺失时输出明确错误。

**验收标准：**

- [ ] 偏好保存后的强制刷新只经过单一适配点，并说明所用宿主 API 的事实来源。
- [ ] 宿主不提供方法时有可检测的错误路径，不静默保留旧值。
- [ ] 设置加载、保存、重试、跨窗口与重启测试全部通过。
