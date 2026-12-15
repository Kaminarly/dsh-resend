# 01 — 0.3.0-rc.2 版本门禁与 Host 基线

**What to build:** `dsh-resend` `0.2.0` 按新的版本门禁安装：只接受 DSH runtime `0.3.0-rc.2`，拒绝旧宿主；Host plugin 在真实 `0.3.0-rc.2` 宿主包的进程内组合中加载，并能完成一次 Replay turn 的预检、Audit claim 与 Carrier 的一次写入及提示发送。依赖、锁文件、CI 运行时、宿主补丁夹具和 Host 测试辅助同步迁到同一基线。

**Blocked by:** None — can start immediately

**Status:** ready-for-human

- [x] `engines.dsh` 声明为 `^0.3.0-rc.2`；版本门禁接受 `0.3.0-rc.2`，拒绝 `0.2.2-rc.5`、`0.2.3-alpha.3`、`0.3.0-rc.1` 与 `0.4.0` 系列。
- [x] 所有 `@deepseek-ai/dsh-*` peer 与开发依赖对齐到新基线，并补充 `@deepseek-ai/dsh-session-store`；React 与 React DOM 的 peer 和类型依赖更新到 19.x。
- [x] 锁文件、CI 的 Node 版本与宿主补丁夹具随新依赖更新；夹具仍由锁文件中的 `dsh-app-boot` 版本派生。
- [x] Host plugin 从 `@deepseek-ai/dsh-session-store` 取得 `foldSurface`，在真实 0.3.0 宿主包装配中加载，不再出现缺失导出错误。
- [x] 一次 Replay turn 的预检、Audit claim 与 Carrier 相邻写入及提示发送流程保持原语义，并通过 Host 集成测试。
- [x] Host 测试辅助改用新的会话构造与数据服务接口，原 Host 行为测试在新基线上通过。
- [x] Typert 描述符、拒绝路径与设置写入路径在 0.3.0 registry 下保持通过。

## Comments

### 2026-12-15 — Host 基线与版本门禁完成（agent）

已实现并验证。验证环境：DSH Desktop `2.0.28-next`、runtime `0.3.0-rc.2`、Cordis `4.2.0`、本机 Node `24.23.0`。

**改动**
- `package.json`：版本 `0.2.0`；`engines.dsh: ^0.3.0-rc.2`、`engines.node: ^24.22.3 || >=26.13.1`；全部 `@deepseek-ai/dsh-*` peer/dev 对齐 `^0.3.0-rc.2` / `0.3.0-rc.2`，新增 `dsh-session-store`（peer+dev）与 `dsh-session-data`（dev）；cordis peer `^4.2.0`、dev `~4.2.0`，loader dev `~1.2.0`；react/react-dom peer `^19.3.1`、react-dom dev `^19.3.1`。锁文件整体重解析（旧树精确钉死无法就地升级）。
- Host 源码：`src/resolve.js`、`src/write.js` 的 `foldSurface` 改从 `@deepseek-ai/dsh-session-store` 导入；`isAppendSurfaceEvent`/`deriveEventMessage`/`SESSION_FORMAT_VERSION` 仍在 `dsh-session`。Cordis 4.2 移除 `ctx.root`，`src/index.js`/`src/host.js` 改 `ctx[Context.root]`（`logWarning` 用可选链，兼容测试 mock ctx），`src/client.js` 用 `ctx[Symbol.for('cordis.root')]`。
- Host 测试辅助：`test/helpers/host.mjs` 以 `Session.fromData` + 绑定到真实 `sessionData` 服务的 `ArraySessionData` 取代已移除的 `Session.create`；fixture 服务挂载 `SessionProjectionRegistry`+`TokenMeter`，使 fixture 会话能折叠 `contextPressure`（0.3.0 状态经数据绑定服务读取）。各测试的 `Session.create(id, events, header)` 迁到 `fixtureSession(id,{seed,header})`。`plugHostDoubles` 按 inject 顺序先挂 `sessionData`。
- CI/夹具：`.github/workflows/ci.yml` Node 改 `24.22.3`；补丁步骤与 `test/ci-workflow.test.mjs` 断言改 `2.0.28-next`。新夹具 `test/fixtures/dsh-app-boot-0.3.0-rc.2.patch` 由「npm `dsh-app-boot@0.3.0-rc.2` → 安装版 Desktop 补丁副本」逐字节 diff 生成（`git apply` 后与 Desktop 副本哈希一致），删除旧 `0.2.2-rc.5` 夹具。注意：0.3.0 Desktop 只保留 `readProfilePatches` 钩子，旧 `manifestOf` 钩子已不存在，夹具随之只含前者及相关 Desktop 解析补丁。
- 门禁测试：`test/package-metadata.test.mjs` 目标常量改 `0.3.0-rc.2`/`4.2.0`/`2.0.28-next`；新增 `engines.dsh` 接受/拒绝矩阵（直接驱动宿主 `evaluatePluginCompatibility`）与「engines.dsh 单独判定、peer 对齐」断言；ESM 导入清单补 `dsh-session-store`；React 断言改 19。
- 文档：`README.md`/`GUIDE.md` 兼容性章节按 AGENTS.md 就地替换为最新已验证组合，并把「允许范围来源」表述改为 `engines.dsh`。

**验证**
- `npm run check` 退出 0：check-typert 对 0.3.0 registry 通过（6 描述符、42 拒绝 + 8 接受探针、两侧注册路径）；check-host-contract 报 60 条 DRIFT（不阻断，属 issue 06 的分类/锚点范围）。
- Host 行为与门禁测试全绿：write-pair/resolution/apply-refusals/replay-preflight/selective-replay-preflight/file-rollback(+race/selective)/bounded-content-preview/log-read/host-access/host-half-boot/edit-range-host/regenerate-range/shape-probe/storage-cleanup/ci-workflow/package-metadata/build-artifacts/host-contract/asar-reader/probe-profile/gates/client-half-bundle/remote-contract 等，合计 500+ 通过。
- 持久化设置 Host 在真实宿主包（Loader/ConfigEditor/SettingsForms + 宿主补丁）下启动，entry fiber ACTIVE，`dsh-resend` 命名空间注册成功。
- `npm ci --dry-run` 一致；`npm run build` 产物与源码一致（build-artifacts 通过）。

**为通过 Typert 门禁而前置的 issue 02 项**（门禁在 import `scripts/client-bundle.mjs` 时即崩溃，无法只修 Host）：
- `src/reference-menu.js` 技能菜单已由 `rankByName` 迁到内联 `TextSearchIndex`（`@deepseek-ai/dsh-util-text-search`，dev 依赖、非 peer、不注入）。新匹配语义的测试预期更新仍归 issue 02。
- `scripts/client-bundle.mjs` 重写：0.3.0 primitives 为 minified rolldown 分包，根入口只剩空 `apply`；改为在 Node VM 中按浏览器 module-loader 方式物化 `/client` 各注册（runtime/syntax chunk 依序物化 + DOM/store 最小替身），取真实 Modal/Checkbox；移除 `rankByName`。其余原子替身保持不变。
- `src/client.js` 的 `ctx.root` 同步迁移。

**遗留（不属本 issue）**
- 11 个 Client 渲染/设置客户端测试文件仍失败（edit-hiding、rewind-row、integrated-acceptance、preferences-persistence、settings-navigation 等）：源于宿主 `user` 渲染器新增 `renderSlot` 绑定、primitives 值迁到 `/client`、安装版 chat/settings 客户端 bundle 形态变化。属 issue 02–05。
- 60 条宿主契约 DRIFT 的分类与锚点修正属 issue 06；README/GUIDE 安装标签 `v0.2.0`、发布与真实桌面逐项验收属 issue 07。
- 本仓库为纯 JS，无 `@types/react`；「类型依赖 ~19.3」在此体现为 peer `^19.3.1`，未新增类型包。
