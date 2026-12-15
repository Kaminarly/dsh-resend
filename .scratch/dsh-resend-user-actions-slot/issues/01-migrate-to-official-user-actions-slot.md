# 01 — 把编辑入口迁到官方 `conversation.chat.user-actions` slot

Type: task
Status: needs-triage
Blocked by: 无
Parent: [spec.md](../spec.md)

**要构建什么：** 停止在 `conversation.chat.node` 为 `user` 行提供 shadow 注册，改为在官方 `conversation.chat.user-actions` list slot 注册编辑入口，并保留临时输入框与现有操作行为。确认迁移后 `conversation.chat.node` 的 `user` 行恢复由宿主原生渲染，不再需要 `renderSlotChain` / `renderSlot` 空 stub。

**验收标准：**

- [ ] 编辑入口渲染在 `conversation.chat.user-actions` slot，位置与操作行为符合现有界面要求。
- [ ] 与第三方同 slot entry 共存时双方都能渲染；不再静默抑制其他插件入口。
- [ ] `conversation.chat.node` 的 `user` 行不再被 shadow；宿主原生消息、复制与其他操作正常。
- [ ] 编辑重发集成测试、用户消息渲染回归与全量 `npm test` 通过。
- [ ] 契约表与 GUIDE 中关于 shadow 注册的说明同步更新。
