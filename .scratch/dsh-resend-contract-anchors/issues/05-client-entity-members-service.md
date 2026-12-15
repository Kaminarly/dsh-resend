# 05 — client 实体成员与服务断言在 minify bundle 上重新生效

Type: task
Status: ready-for-agent
Blocked by: 03, 04
Parent: [spec.md](../spec.md)

**要构建什么：** 把花括号定位器插进 seam，成员形式表容反引号/行中声明，服务注册检测容反引号与非 `Service` 类（如 LocaleRuntime），恢复全部 Client plugin 实体的 PRESENT/ABSENT 成员断言与服务注册断言。完成后，门对安装版 rc.5 的 client 实体重新做出有效断言：因定位失败产生的 DRIFT 归零，剩余 DRIFT 均为真实宿主漂移。插件侧不变量硬失败语义不变，宿主漂移仍非阻断（维持 c97545a 决定）。

**验收标准：**

- [ ] 对安装版 rc.5，client 实体的 PRESENT/ABSENT 成员与服务注册重新断言；定位失败 DRIFT 归零。
- [ ] 成员形式表在单行/反引号下保持 §12 方向性：PRESENT 不接受纯调用点/计算访问；ABSENT 宁可过匹配不可漏匹配，且不恒红。
- [ ] 方向性回归在 minify 夹具与真实 rc.5 上：删一个 PRESENT 成员→对应漂移；复活一个 ABSENT 成员→告警触发。
- [ ] Host plugin 实体断言与导入路径检查不受影响。
- [ ] 插件侧不变量（chain-seat 绑定、旧读取禁令、无 JS 守卫）硬失败语义不变；宿主漂移仍非阻断。
- [ ] `npm run check` 与全量测试在 installed/CI 双模式保持绿。

## Comments