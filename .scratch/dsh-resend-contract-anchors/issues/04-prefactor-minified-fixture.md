# 04 — 预重构：minify 形状夹具能力

Type: task
Status: ready-for-agent
Blocked by: 01
Parent: [spec.md](../spec.md)

**要构建什么：** 让契约夹具生成器能产出 minify 变体——单行布局、反引号字符串、行中声明、`children:{…}` 目录形状——镜像 01 核清的真实 rc.5 形状，使方向性回归能在 CI 里对 minify 证明新机制，而不只是可读多行布局。背景：CI 用 `DSH_SETTINGS_HOST_ROOT=.` 指向锁定 rc.5 `node_modules`，但 renderer/runner/locale/session-controller 等契约包不在其中，CI 的完整覆盖只能靠合成夹具；而现有夹具只写可读形状，从不写 minify。本票只扩夹具与测试基础设施，不改门行为。

**验收标准：**

- [ ] 夹具生成器可产出 minify 变体（单行、反引号、行中声明、`children:{…}` 目录），形状与 01 结论一致。
- [ ] 现有方向性回归（删 PRESENT→红、复活 ABSENT→红、catalog 缺失/歧义→红）可在 minify 夹具上运行。
- [ ] 可读夹具与 minify 夹具共用同一契约表来源，夹具不会比契约更窄。
- [ ] 门行为不变；现有测试与 `npm run check` 双模式保持绿。

## Comments