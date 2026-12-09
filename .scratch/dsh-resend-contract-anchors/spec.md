# 宿主契约门：不依赖声明名的锚点策略

Status: needs-triage

日期：2026-12-09。背景：0.2.2-rc.5 / DSH Desktop 2.0.24-next 升级（提交 a7207d0）后，client bundle 被部分 minify，[check-host-contract.mjs](../../scripts/check-host-contract.mjs) 对安装版宿主的 client 侧成员断言大面积失效，输出 34 条 DRIFT。按 c97545a 的维护者决定，宿主漂移只报告不阻断，插件侧不变量仍硬失败——门没有空洞绿，但对安装版的 client 宿主成员覆盖变哑。本方案提出让契约门在 minify 世代重新做出有效断言的锚点策略，供维护者评估，尚未定稿、尚未实现。

## 1. 问题

契约门按「实体（类）声明名 + 缩进布局」在宿主源码里圈定区域，再在区域内断言成员。rc.5 的 client bundle（`lib/client.js`）被 minify 成单行：类名被重命名、`//#region` 与注释被剥离、多行缩进布局塌缩。于是：

- 类声明定位失败 → 该实体下所有 PRESENT 成员无法断言、ABSENT 复活告警无法触发；
- 插槽目录的 `key: "slot"` 行标记与缩进边界失效 → catalog 条目报「missing」（实为定位失败，未必真缺失）；
- chain-seat 的 `kind: "chain"` 目录形式正则失配 → 误报「host renderer no longer needs the binding」（rc.5 chat 实际仍声明 `conversation.chat.user.before`）。

漂移**全部集中在 client 侧**。host 侧的 `lib/index.js`（dsh-session、dsh-settings、dsh-config-editor 等）仍是 esbuild 多行可读格式，服务注册（settings、configEditor、sessions…）与成员断言全部正常。

## 2. 目标与非目标

目标：

- 对 minify 后的 client 宿主，重新做出**有效的** PRESENT / ABSENT 成员断言与插槽目录断言，使漂移计数反映真实漂移而非定位失败。
- 保留 §12 的方向性规则：PRESENT 不接受纯调用点，ABSENT 宁可过匹配不可漏匹配；定位失败仍是漂移而非通过。
- 复用现有 [host-contract.mjs](../../scripts/host-contract.mjs) 契约表与成员形式表，尽量不重写门。

非目标：

- 不改插件侧不变量（chain-seat 绑定、旧读取禁令、无 JS 守卫）的硬失败语义。
- 不把宿主漂移改成阻断（维持 c97545a 决定）。
- 不追求对任意未来 minify 配置免疫；以当前 esbuild minify 形状为基准，定位失败仍大声报漂移。

## 3. 现状机制（失效点）

| 机制 | 位置 | 依赖 | rc.5 client 上的状态 |
|---|---|---|---|
| 实体区域定位 | [`entityRegion`](../../scripts/host-contract.mjs) | 类声明名正则 + 缩进边界 | 类名丢失、单行 → 失效 |
| 成员断言 | [`memberForms` / `locateMember`](../../scripts/host-contract.mjs) | 区域内逐行 + 实体级 bolt-on | 成员名（属性/方法名）esbuild 默认保留，但失去区域可扫 |
| 服务注册 | check-host-contract.mjs `service` 检查 | `super(…,"name")` / `provide("name",` 字符串 | 字符串字面量幸存，注册语法可能变化（待核） |
| 插槽目录 | [`catalogEntries`](../../scripts/host-contract.mjs) | `key: "slot"` 行 + 缩进 | 行标记/布局失效 |
| 导入路径 | `exportTarget` | package.json exports | 正常（manifest 不 minify） |

关键观察：**成员名与服务名字符串在 minify 后幸存，丢失的是类名与多行布局**。这决定了候选策略的可行边界。

## 4. 候选锚点策略

### A. 字符串锚点 + 花括号配对区域

用幸存的服务名字符串（注册点）或 `exports.X=` 赋值定位实体所在区域，用花括号配对（而非缩进）圈定单行类体，再复用现有 `memberForms` 扫成员。插槽目录改为按 slot 字符串键跨 bundle 搜索 + 花括号配对条目。

- 优点：复用契约表与成员形式表最多；[conversation-assembler.mjs](../../test/helpers/conversation-assembler.mjs) 已写出可处理字符串/模板/注释/正则的花括号扫描器，可借鉴。
- 风险：服务注册语法在 rc.5 是否仍匹配待核；一个文件多个类时，服务名到类体的归属需要额外约束；ABSENT 过匹配语义在单行扫描下需重新验证。

### B. 运行时 inspect

把 client 模块加载进 vm/Context（替身外部 UI 模块，参照 [settings-host.mjs](../../test/helpers/settings-host.mjs) 的 `settingsClientProvider`），直接查活服务对象：PRESENT 断言方法存在，ABSENT 断言已移除成员不在自有属性/原型上。

- 优点：对 minify 完全免疫；断言的是真实运行表面，与插件实际读取一致。
- 风险：client 模块加载需要 DOM/store 替身，较重；ABSENT 复活告警须区分自有属性与继承链，语义比源码扫描复杂；源码级 bolt-on 与运行表面可能不完全对应。

### C. AST 解析

用解析器（acorn 或 esbuild）把 bundle 解析成 AST，遍历类节点（不靠名字），按构造函数里的服务名字符串或成员集合识别目标类，在 AST 上断言成员。

- 优点：对布局免疫、成员断言精确、保持静态源码哲学（不执行宿主代码）。
- 风险：引入解析依赖与较大新代码量；esbuild JS API 不直接暴露完整 AST，acorn 是新依赖；类名丢失后「哪个类是 ConfigForms」仍需字符串/成员锚点。

### D. 混合分层（推荐基础）

host 侧实体保留现有源码扫描（仍有效）；client 侧实体换用 A 或 B；插槽目录与 chain-seat 改为字符串键跨 bundle 搜索 + 容错布局。把「定位机制」做成按实体可配置的 seam，而非全门一刀切。

## 5. 推荐方向

以 **D 混合分层**为骨架，client 侧优先试 **A（字符串锚点 + 花括号配对）**：复用契约表与成员形式表最多，且花括号扫描器已有先例。先做一个最小原型验证「服务名字符串能否在 rc.5 client bundle 里稳定圈出 ConfigForms / SlotRegistry 等类体」；若服务注册语法漂移导致 A 不稳，再退到 **B 运行时 inspect** 作为 client 侧主机制。C 作为更精确但更重的备选，仅在 A/B 都不满足 §12 方向性规则时考虑。

理由：host 侧无需改动，改动面收敛在 client 侧；A 与现有门哲学（静态源码断言、ABSENT 过匹配）最契合；B 是最稳的兜底但成本最高。

## 6. 待决设计问题

1. client 侧主机制选 A 还是 B？取决于原型中服务名锚点的稳定性与 ABSENT 语义的可保持性。
2. ABSENT 复活告警在单行/运行表面下如何维持「宁可过匹配」且不恒红？
3. 插槽目录是否改为跨 bundle 搜索（不再钉死 dsh-cordis-client-runner）？搜索范围与歧义处理（一个 slot 多处声明）如何定？
4. 定位失败的漂移文案如何与「真实缺失」区分，避免维护者把定位失败误读为宿主删成员？
5. 测试夹具（[host-contract.test.mjs](../../test/host-contract.test.mjs) 用契约文件清单构造安装形状夹具）如何覆盖 minify 形状？是否需要一份 rc.5 client bundle 夹具？
6. 是否同时修正 chain-seat 宿主侧检查的误报（当前报「not declared」但 rc.5 实际声明）？

## 7. 验收标准

- 对安装版 rc.5，契约门对 client 侧实体重新做出 PRESENT/ABSENT 断言；因定位失败产生的 DRIFT 归零，剩余 DRIFT 均为真实宿主漂移。
- 插件侧不变量硬失败语义不变；宿主漂移仍非阻断。
- 故意从夹具移除一个 PRESENT 成员 → 门报对应漂移；复活一个 ABSENT 成员 → 告警触发（方向性规则回归）。
- host 侧断言与导入路径检查不受影响。
- `npm run check` 与全量测试在 installed / CI 双模式保持绿。

## 8. 拆分建议（候选 ticket，待 triage 后发布）

- 01 research：核清 rc.5 client bundle 的服务注册语法、成员名保留情况、插槽目录实际位置，判定 A 的可行性。
- 02 prototype：用花括号扫描器 + 服务名锚点对 ConfigForms / SlotRegistry 做最小区域定位原型，验证成员断言与 ABSENT 语义。
- 03 task：实现 client 侧锚点 seam（A 或 B），改 catalog/chain-seat 为字符串键搜索，更新夹具与测试。
- 04 task：回归验证双模式 + 漂移文案区分，更新 GUIDE 契约门说明。

## 9. 风险

- esbuild minify 形状随版本变化，锚点可能再次失效；须保持「定位失败即漂移」的大声失败，避免静默空洞绿。
- B 运行时 inspect 加载 client 模块的替身成本可能高于预期，需原型先行。
- 改动触及 §12 方向性规则，须有方向性回归测试兜底，防止把门改宽。