# 迁移到官方 `conversation.chat.user-actions` slot

Status: needs-triage

日期：2026-12-15。背景：DSH 0.3.0-rc.2 的宿主 `user` 渲染器要求 `conversation.chat.node` 的 shadow 注册同时提供 `renderSlotChain` 与 `renderSlot` 绑定；`dsh-resend` 在 shadow 的 inject 面返回空 stub（`() => null`）。当前 `conversation.chat.user-actions` 没有其他 occupant，因此不丢失已有功能，但未来第三方插件在该 slot 注册的 entry 会被静默抑制。本项记录把编辑入口迁到官方 slot 的后续工作。

## 目标

- 编辑入口与临时输入框从 `conversation.chat.node` 的 `user` shadow 注册迁到官方 `conversation.chat.user-actions` list slot。
- 保留编辑入口的位置、行为、范围限制、隐藏规则与设置开关语义。
- 移除对 `renderSlotChain` / `renderSlot` 空 stub 的依赖，不再静默抑制其他插件在该 slot 的 entry。

## 非目标

- 不改写回、Rewind point 与 Regenerate 的注册。
- 不改变 Session log 或文件回滚存储格式。
- 不在本项重构临时输入框内部实现。

## 验收标准

- 在 `conversation.chat.user-actions` 与第三方 entry 共存时，双方入口都渲染。
- 编辑入口、临时输入框、文件引用、Skill 选择、范围限制与设置开关的回归测试通过。
- 真实 0.3.0 宿主渲染回归与全量测试通过；README/GUIDE 与契约表同步更新。
