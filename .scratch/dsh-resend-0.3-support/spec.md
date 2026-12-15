# dsh-resend：支持 DSH 0.3.0-rc.2

Status: ready-for-agent

日期：2026-12-15

## Problem Statement

用户把 DSH Desktop 升级到 `2.0.28-next`（DSH runtime `0.3.0-rc.2`）后，`dsh-resend` 仍能在插件列表中看到并处于启用状态，但 Host plugin 在导入时失败，插件实际没有加载；用户无法再使用 Edit-and-resend、Regenerate、文件回滚和相关设置。

具体表现是：Host 侧从 `@deepseek-ai/dsh-session` 导入的 `foldSurface` 已不在该包导出中；即使修好这一处，Client 侧还会因为宿主 `user` 渲染器新增的 `renderSlot` 绑定要求、`@deepseek-ai/dsh-client-ui-primitives` 值迁移到 `/client` 入口、以及 `rankByName` 被移除而无法正常工作。插件清单没有声明 `engines.dsh`，现有的 `@deepseek-ai/dsh-*` 范围在 DSH 的预发布匹配规则下反而放行了 `0.3.0-rc.2`，所以安装与启动都没有给出可理解的版本不兼容提示。

开发者也受到影响：`npm run check` 对当前安装的宿主报告 60 条 DRIFT，其中混有真实的包迁移与锚点定位失败；测试仍固定在旧的 `0.2.2-rc.5` 依赖上，在当前环境下有 63 个失败，不能作为这次兼容性的证据。

## Solution

发布 `dsh-resend` `0.2.0`，只支持 DSH runtime `0.3.0-rc.2`（DSH Desktop `2.0.28-next`），不再兼容 `0.2.2-rc.5`。用户在新版 Desktop 中重新安装或升级到 `0.2.0` 后，插件能作为 Host plugin 与 Client plugin 正常加载，原有的 Edit-and-resend、Regenerate、临时输入框、固定隐藏、文件回滚、设置页与清理入口全部可用；行为、界面和数据存储格式保持不变。

插件清单通过 `engines.dsh` 明确拒绝不受支持的宿主版本，安装或启动时给出正常的版本不兼容处理，而不是“启用了但没加载”。继续使用旧版 DSH Desktop 的用户保留并继续使用已发布的 `0.1.3`。

这次只做机械移植：把迁移到新包或新入口的宿主 API 接上，把测试、契约检查、构建夹具和文档同步到新基线，不重构插件对宿主 API 的依赖，也不实现契约锚点提案。

## User Stories

1. As a DSH Desktop `2.0.28-next` 用户，I want 升级到 `dsh-resend` `0.2.0` 后插件行实际处于加载完成状态，so that 我能继续使用插件的全部功能。
2. As a 用户，I want 在已发送的用户消息旁看到编辑入口，so that 我可以使用 Edit-and-resend。
3. As a 用户，I want 在助手回复旁看到重新生成入口，so that 我可以使用 Regenerate。
4. As a 用户，I want 在临时输入框中编辑消息、引用文件或目录、选择 Skill 调用并撤销/重做，so that 编辑体验与升级前一致。
5. As a 用户，I want 临时输入框继续不复制原消息的上传附件，so that 我不会误以为附件已被重新发送。
6. As a 用户，I want 在「DSH Resend」设置中分别显示或隐藏编辑与重新生成入口，so that 我可以按自己的习惯减少按钮。
7. As a 用户，I want 当「操作范围限制」开启时，只能编辑最后一条用户消息或只能重新生成最后一条助手回复，so that 我不会在较早位置意外隐藏大量后续内容。
8. As a 用户，I want 设置的切换按 Profile 保存并重启后保留，so that 我的选择不会每次重置。
9. As a 用户，I want 被替换的消息固定从 Transcript 中隐藏而原始 Session log 保留，so that 我仍能保留可追溯的历史。
10. As a 用户，I want 在 Rewind point 看到计数通知或在 prompt 未排队时看到带「再次发送」的错误行，so that 我能理解回退结果并安全重试。
11. As a 用户，I want 「再次发送」只重试发送、不重复回退，so that 重试不会破坏会话。
12. As a 用户，I want Replay turn 继续由相邻的 Audit claim 与 Carrier 组成并一次写入，so that 模型看到的内容与用户看到的内容保持一致。
13. As a 用户，I want 如果这段工作改过文件，先看到文件回滚预览并在确认后执行，so that 我不会在不知情的情况下覆盖文件。
14. As a 用户，I want 在文件回滚预览中分别列出可还原文件与保留文件及原因，so that 我能判断哪些文件可以安全还原。
15. As a 用户，I want 查看文件回滚内容预览时标出将被删除和恢复的行，so that 我能在确认前检查差异。
16. As a 用户，I want 只还原我选中还原文件，未选中的文件按用户选择保留处理，so that 我能逐文件决定。
17. As a 用户，I want 部分还原失败后看到逐文件结果，并在重新检查后决定剩余文件，so that 失败不会静默继续。
18. As a 用户，I want 在设置中预览并清理无用残留或按会话清除回滚数据，so that 我能释放不再需要的数据。
19. As a 用户，I want 升级完成后仍能识别旧的会话历史和回滚数据，so that 升级不会要求迁移或丢失我已有的文件版本记录。
20. As a 用户，I want 多个窗口中的设置与「再次发送」状态遵循同一份有效记录，so that 我在不同窗口看到的行为一致。
21. As a 使用旧版 DSH Desktop（`2.0.24-next` / runtime `0.2.2-rc.5`）的用户，I want 继续使用已发布的 `0.1.3`，so that 升级插件不会破坏我当前的桌面环境。
22. As a 使用旧版 DSH Desktop 的用户，I want 安装 `0.2.0` 时被明确拒绝而不是安装后静默不加载，so that 我知道应升级宿主或继续使用旧版本。
23. As a 安装者，I want 兼容性判定由 `engines.dsh` 单独决定，so that 版本限制不会被多个 peer 范围的预发布匹配意外绕过。
24. As a 安装者，I want `0.2.0` 接受 `0.3.0-rc.2` 并拒绝 `0.2.2-rc.5`、`0.2.3-alpha.3`、`0.3.0-rc.1` 与 `0.4.0` 系列，so that 安装门禁与已验证基线一致。
25. As a 安装者，I want 所有 `@deepseek-ai/dsh-*` 的 peer 与开发依赖声明与新基线一致，so that 清单不会继续误导或产生不需要的安装警告。
26. As a 开发者，I want 在进程内用真实 `0.3.0-rc.2` 宿主包装配 Host plugin 并启动它，so that 我验证的是实际加载与行为，而不只是语法。
27. As a 开发者，I want 用安装在宿主的真实 Chat 与设置客户端代码渲染插件界面，so that 我能发现宿主渲染契约中的真实崩溃。
28. As a 开发者，I want 验证宿主 `user` 渲染器在插件 shadow 行下仍能渲染出消息与编辑入口而不抛错，so that 新增加的 `renderSlot` 绑定要求不会再次打断用户消息操作。
29. As a 开发者，I want 技能菜单的过滤与排序继续可用且结果可预测，so that 迁移搜索库不会让 Skill 选择变得难用。
30. As a 开发者，I want Typert 贡献与拒绝路径继续通过 `0.3.0-rc.2` 的 registry 校验，so that Remote、设置与拒绝路径不会因升级失效。
31. As a 开发者，I want 宿主契约检查把真正的 API 搬迁登记到新包与新入口，so that 契约表不会指向已经不存在的表面。
32. As a 开发者，I want 契约检查区分「锚点定位失败」与「宿主真实缺失成员」，so that 漂移报告能反映真实风险而不是定位噪音。
33. As a 开发者，I want 宿主漂移继续只报告不阻断、插件侧不变量继续硬失败，so that 这次迁移不改变既有门禁的阻断语义。
34. As a 开发者，I want 插件侧不变量同时要求 shadow 的 `user` 注册提供 `renderSlotChain` 与 `renderSlot`，so that 这次漏绑定问题能被门禁发现。
35. As a 开发者，I want `npm run check`、`npm run build`、构建产物一致性与 `npm test` 全部通过，so that 源码与提交的发布产物可信。
36. As a 开发者，I want 在隔离 Profile 中通过 DSH Launcher 验证 Bundle 装配、Host 启动与 Client 注册，so that 我验证的是实际安装路径而不是仓库内替代品。
37. As a 开发者，I want 在本机 DSH Desktop 中重载后逐项操作编辑重发、重新生成、文件回滚和设置，so that 最终交付以真实运行结果为准。
38. As a 开发者，I want 测试与 CI 的锁文件依赖升级到 `0.3.0-rc.2`，so that 测试验证的是目标宿主版本。
39. As a 开发者，I want CI 使用宿主要求的 Node 版本运行，so that 验证环境与宿主运行环境一致。
40. As a 开发者，I want CI 的宿主补丁夹具从锁文件中的 `dsh-app-boot` 版本派生并随锁文件一起更新，so that 持久化设置集成测试继续模拟真实的宿主补丁应用。
41. As a 开发者，I want README 与 GUIDE 只声明最新已验证的 DSH Desktop、runtime 与 Cordis 组合，so that 文档不会继续暗示旧版本仍受 `0.2.0` 支持。
42. As a 开发者，I want `0.2.0` 的安装说明、发布标签与兼容性提示同步更新，so that 用户能安装到正确版本。
43. As a 开发者，I want 不修改 DSH 安装目录中的任何打包文件，so that 修复只作用于这个 Bundle。
44. As a 开发者，I want 这次迁移不改变 Session log 格式与回滚文件记录结构，so that 升级不要求数据迁移。
45. As a 开发者，I want 已知的后续改进被单独记录而不是塞进这次迁移，so that 版本升级的改动面保持可验证。

## Implementation Decisions

### 目标基线与发布

- `0.2.0` 只支持 DSH runtime `0.3.0-rc.2`、DSH Desktop `2.0.28-next`、Cordis `4.2.0`、Node `24.22.3`（或 `26.13.1`）。不再兼容 `0.2.2-rc.5`；旧宿主用户继续使用 `0.1.3`。
- 版本门禁使用 `engines.dsh: "^0.3.0-rc.2"`，存在它时由它单独决定兼容性。所有 `@deepseek-ai/dsh-*` peer 范围与开发依赖对齐到 `^0.3.0-rc.2` / `0.3.0-rc.2`，并新增 `@deepseek-ai/dsh-session-store` 的 peer 与开发依赖。
- 不书写运行期新旧宿主分支，不保留旧包的兼容导入；目标版本外的宿主由版本门禁拒绝。
- 插件版本升至 `0.2.0`，安装标签与发布说明同步到 `v0.2.0`。

### Host 侧

- `foldSurface` 改为从 `@deepseek-ai/dsh-session-store` 导入；`isAppendSurfaceEvent`、`deriveEventMessage`、`SESSION_FORMAT_VERSION` 继续从 `@deepseek-ai/dsh-session` 导入。
- 插件不直接导入 `Session` 或 `SessionStore` 类，继续通过 `ctx.sessions` 服务访问；契约表与依赖声明指向新的宿主包，但不改变插件运行期获取会话服务的方式。
- Session log 仍为格式 v4；Replay turn 的 Audit claim 与 Carrier 组成、预检与一次 flush 的写入语义、Carrier 的来源类型与提示发送流程都不变。
- Typert 描述符、Remote namespace、设置写入与拒绝路径不做改动。
- 不进行减少宿主内部 API 依赖的重构。

### Client 侧

- 对宿主 `@deepseek-ai/dsh-client-ui-primitives` 的值导入统一改为 `/client` 入口；不依赖浏览器模块表对包根的兼容别名。构建的 external 列表、测试用 module table 与测试替身同步更新。
- `rankByName` 迁移为 `@deepseek-ai/dsh-util-text-search` 的 `TextSearchIndex`。该库是普通库而非 Cordis 服务，按指南放入开发依赖并在浏览器包中内联；不放入 peerDependencies，也不通过 `dsh.client.inject` 注入。搜索键映射 Skill 的 `name` 与可选 `label`。
- 接受 `TextSearchIndex` 与旧实现的语义差异：查询按空白分词、每个词都必须命中、模糊子序列必须从词首开始、宽度/变音符号归一化更强、空查询返回全部、前缀优先、并列保持源顺序。相关测试按新语义更新。
- 保留对宿主 `conversation.chat.node` 中 `user` 行的 shadow 注册，不迁移到官方 `conversation.chat.user-actions` list slot。
- 在该 shadow 注册的 inject 面同时提供 `renderSlotChain: () => null` 与 `renderSlot: () => null`，不声明 children。当前安装组合下 `conversation.chat.user-actions` 没有其他 occupant，因此不会丢失已有功能；明确接受“未来第三方插件在此 slot 注册的 entry 会被静默抑制”这一限制。
- 继续通过包装宿主消息元素的 `actions` / `extraActions` 注入编辑入口与临时输入框，不改变其位置与行为。
- React 与 React DOM 的 peer 改为 `^19.3.1`，类型依赖改为 `~19.3`；确认插件不使用被 React 19 移除的 API。
- `mirror.load()` 继续作为未在 `SettingsDescribeFace` 公开的 concrete 方法使用；`ensure()` 不等价，不替换。把它记录为耦合风险，不在本次修改。

### 宿主契约门

- 契约表中真实搬迁的条目改到新位置：`Session`、`SurfaceManager`、`SessionStore` 指向 `@deepseek-ai/dsh-session-store`；`foldSurface` 单独指向该包；primitives 的导出条目指向 `/client` 入口，并补全插件实际导入但当前表未登记的导出名称。
- 服务注册与插槽目录的锚点按 `0.3.0-rc.2` 的实际形状修正。
- 契约检查输出把「实体区域/声明锚点定位不到」与「宿主不再提供成员或导出」分成两类漂移；前者不再伪装成后者。
- 宿主漂移继续只报告不阻断；插件侧不变量继续硬失败（配置描述符表非空、chain-seat 绑定、旧读取禁令、无 JS 守卫等）。
- 插件侧不变量新增要求：shadow 的 `user` 注册必须同时提供 `renderSlotChain` 与 `renderSlot`。
- 不实现契约锚点提案中的字符串锚点、花括号配对、运行时 inspect 或 AST 方案；不恢复 31 条客户端成员断言；不改为以随包分发的 TypeScript 源码为锚点。

### 工程与文档

- 升级开发依赖、锁文件与 CI 到新基线：DSH `0.3.0-rc.2`、Cordis `4.2.0`、React 19，新增 `@deepseek-ai/dsh-session-store`、`@deepseek-ai/dsh-session-data`、`@deepseek-ai/dsh-util-text-search` 等测试与打包所需依赖；CI Node 改为宿主要求的版本。
- 测试辅助中的会话构造迁移到 `Session.fromData` 与 `ctx.sessionData` 语义，测试桩补上 `/client` 入口产生的新外部变量名。
- 宿主补丁夹具改为从锁文件中的 `dsh-app-boot` 版本派生，重命名为 `0.3.0-rc.2` 对应的补丁；CI 步骤名、路径与派生断言同步更新。
- 包元数据测试的 DSH runtime、Desktop、Cordis 目标常量更新为新基线；新增对 `engines.dsh` 接受/拒绝矩阵与 peer 范围一致性的断言。
- README 与 GUIDE 的兼容性章节只写最新已验证组合：DSH Desktop `2.0.28-next`、runtime `0.3.0-rc.2`、Cordis `4.2.0`；说明 `engines.dsh` 是允许范围的来源，修正当前“peerDependencies 给出允许范围”的表述；更新安装标签为 `v0.2.0`。
- 构建产物由源码重新生成并提交，不手改发布产物。

## Testing Decisions

好的测试只断言外部行为与契约，不断言内部实现细节：例如“插件 Host 能加载并完成一次 Replay turn”而不是“某个函数从某个模块导入”；“用户消息渲染出编辑入口且不崩溃”而不是“注入对象的字段清单”。契约检查是例外，它本身就是宿主表面契约，因此可以断言包名、导出名与槽目录形状，但同样要区分定位失败与真实缺失。

采用现有三处测试 seam，不新增 seam：

1. **Host 集成 seam**：在进程内用真实 `0.3.0-rc.2` 宿主包装配并启动 Host plugin，经过 Request 解析、Replay turn 预检与写入、提示发送、文件回滚与清理路径。
   - 被测模块：Host 注册与服务启动、目标解析、Replay turn 写入、文件记录与回滚、设置与清理。
   - 既有先例：现有的 Host 启动、集成验收、Replay 预检、写入事件对、Resend、文件回滚与选择性回滚测试。迁移这些测试的会话构造与依赖后，它们就是这次 Host 行为的主要证据。
2. **Client 集成 seam**：在 jsdom 中用安装在当前宿主的真实 Chat、Conversation、Settings 客户端代码渲染插件界面。
   - 被测模块：用户消息 shadow 行与编辑入口、临时输入框、Regenerate 控件与范围限制、设置持久化、固定隐藏与 Rewind point 行、请求依赖与多窗口状态。
   - 既有先例：现有的编辑隐藏、编辑范围装配、重新生成控件、用户消息操作、设置持久化、设置导航与跨窗口策略测试。必须加入一个针对宿主 `user` 渲染器的回归：在 shadow 行注入 `renderSlot` 后，渲染不抛错且编辑入口仍出现。
3. **门禁与打包 seam**：使用现有 `npm run check`（语法、Typert、宿主契约）、隔离 Profile 的 Launcher `probe`、Bundle/浏览器验收脚本及本机 DSH Desktop 实际加载验证。
   - 被测对象：版本门禁、Typert 贡献、宿主契约表与漂移分类、Bundle 装配、Host 启动、Client 注册、真实界面操作。
   - 既有先例：现有的宿主契约与夹具测试、包元数据测试、CI 工作流测试、隔离 Profile 探针、Rich input/Bundle/回滚验收。新增用例覆盖：`engines.dsh` 对 `0.3.0-rc.2` 接受、对 `0.2.2-rc.5` 与 `0.2.3-alpha.3` 与 `0.3.0-rc.1` 与 `0.4.0` 拒绝；契约门在“锚点缺失但成员存在”的夹具上报告定位失败类别，在“成员真实移除”的夹具上报告缺失类别；shadow 注册缺少 `renderSlot` 时插件侧不变量硬失败。
   - 最终验收不只依赖自动化：在本机 DSH Desktop 重载后，确认插件行加载完成，并分别完成一次 Edit-and-resend、一次 Regenerate、一次文件回滚预览与确认、一次设置修改再恢复。

## Out of Scope

- 在 `0.2.0` 中继续支持 DSH `0.2.2-rc.5` 或更早版本，或提供运行期双版本适配。
- 减少插件对宿主内部 API 的运行时依赖；迁移到官方 `conversation.chat.user-actions` slot 并重新设计内联编辑器渲染位置。
- 契约锚点提案的实现（字符串锚点、花括号配对、运行时 inspect、AST、改读随包 TypeScript 源码等）；恢复 31 条客户端成员断言。
- 把宿主自行产生的非 `compact-checkpoint` replacement（如 `system-prompt`、tool-result 重写）从“非 compacted”分类中分离出来的 provenance 改进。
- 替换 `mirror.load()`；在宿主没有公开等价强制刷新 API 前不改变偏好读取流程。
- 功能、界面、文案、设置语义、文件回滚流程、Session log 或回滚存储格式的任何改变。
- 修改 DSH 安装目录中的打包文件、宿主补丁或宿主行为。
- 发布流程自动化、npm registry 发布或除 GitHub 标签 `v0.2.0` 之外的新分发渠道。
- 旧版本 `0.1.3` 的后续维护改动。

## Further Notes

- 当前验证环境：DSH Desktop `2.0.28-next`、安装在宿主的 DSH runtime `0.3.0-rc.2`、Cordis `4.2.0`。升级前 `npm run check` 对安装宿主报告 60 条 DRIFT（14 条真实 API 搬迁/移除、46 条门禁定位或包搬迁类），`npm test` 有 63 个失败（主要是旧 Cordis 4.1 与宿主 4.2 不匹配、旧宿主源码切片与旧 `/client` 替身），这些失败属于这次迁移的测试更新范围。
- 已验证但不应重新设计的事实：0.3.0-rc.2 的 Typert registry 校验通过现有描述符；Session log 仍为 v4；Replay turn 的 Audit claim 与 Carrier 写入和事件校验规则未变；`conversation.chat.user-actions` 在当前宿主与 profile 中没有被任何插件占用，因此 `renderSlot` 的空 stub 当前不抑制任何已有入口。
- `rankByName` 没有在 `0.3.0-rc.2` 的 primitives 中出现，升级指南指定用 `TextSearchIndex` 迁移；注意其匹配语义与旧实现不等价（见 Implementation Decisions），测试预期要随之调整。
- 契约门中的 31 条客户端成员断言在本次仍会以“锚点定位失败”类别存在，这是已接受的中间状态，不应在验收时被当作通过；独立的契约锚点提案负责后续恢复。
- 延迟的问题：非 rewind replacement 的分类改进、官方 `user-actions` slot 迁移与内联编辑器位置设计、契约锚点提案扩展到 0.3.0 的包搬迁与 `exports.X=` 形态、`mirror.load()` 的公开 API 风险，均应另记 issue，不阻塞本 spec。
- 验证顺序：依赖安装 → `npm run check` → 构建 → 构建产物与源码一致性比较 → 全量测试 → 隔离 Profile `probe` → Bundle/浏览器验收 → 本机 Desktop 实际加载与操作。提交源码改动时，构建产物必须与源码一致。
- 文档约定：兼容性章节只写最新已验证组合，不做历史版本表；`package.json` 的 `peerDependencies` 仍是允许范围的事实来源，但 `engines.dsh` 存在时版本门禁由它单独判定。
- 本 spec 不与现有 ADR 冲突；它不改变文件回滚完成语义、临时输入框独立性或回滚数据清理归属规则。
