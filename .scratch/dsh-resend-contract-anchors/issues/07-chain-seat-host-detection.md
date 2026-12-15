# 07 — chain-seat 宿主声明重新检出，消除误报

Type: task
Status: ready-for-agent
Blocked by: 04
Parent: [spec.md](../spec.md)

**要构建什么：** 让 chain-seat 宿主侧检查容反引号与 minify 布局，正确检出 rc.5 chat 仍声明的 `conversation.chat.user.before`（`` kind:`chain` ``），把报告从误导的「host renderer no longer needs the binding / stub inert」翻转为「已声明 / 绑定 load-bearing」。这是 spec §6 Q6 的误报修正。宿主侧仍只报告不阻断；插件侧 chain-seat 硬不变量不变。

**验收标准：**

- [ ] 对安装版 rc.5 与 minify 夹具，宿主 chain 声明检出为「已声明」，报告文案正确。
- [ ] 宿主真正停止声明 chain 时，仍正确报「未声明 / stub inert」（方向性保持，不恒报已声明）。
- [ ] 插件侧 chain-seat 绑定硬失败语义不变。
- [ ] 有回归测试覆盖反引号/布局形状；`npm run check` 与全量测试双模式保持绿。

## Comments