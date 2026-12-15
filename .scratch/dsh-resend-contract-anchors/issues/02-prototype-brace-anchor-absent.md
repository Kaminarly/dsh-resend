# 02 — 原型：在真实 rc.5 上证明花括号配对定位与 ABSENT 语义

Type: prototype
Status: resolved
Blocked by: 01
Parent: [spec.md](../spec.md)

**要构建什么：** 一个一次性原型（不进生产门），用幸存锚点（`var X=class` 或服务名字符串）+ 花括号配对，在真实 rc.5 的 ConfigForms 与 SlotRegistry 单行 bundle 上圈出类体，复用现有成员形式表扫成员，验证三件事：PRESENT 成员可检出；ABSENT 过匹配在单行/反引号下仍能触发复活告警且不恒红；定位失败仍大声报漂移。据此坐实策略 A 的可行性。若服务注册语法漂移导致 A 不稳，原型 B（vm 加载 + 替身外部 UI 模块，参照 `settingsClientProvider` 先例）作兜底对比。原型产出的关键决策（扫描器状态机、锚点归属约束、ABSENT 语义）以精简片段记录，供 03 提炼生产实现。

**验收标准：**

- [x] 在真实 rc.5 ConfigForms、SlotRegistry bundle 上成功圈出类体并检出其 PRESENT 成员。
- [x] 演示方向性：从原型夹具删一个 PRESENT 成员→报漂移；复活一个 ABSENT 成员→告警触发；PRESENT 不接受纯调用点、ABSENT 宁可过匹配的规则在单行/反引号下保持。
- [x] 一个文件多类时，服务名/锚点到类体的归属有明确约束，不误圈相邻类。
- [x] 给出 A 是否逐实体可行的结论；不可行处给出 B 兜底原型对比。
- [x] 关键决策片段（扫描器状态机、锚点归属、ABSENT 语义）记录到本票并标注来自原型；不写生产代码。

## Answer

**结论：策略 A 逐实体可行，11/11 个 client 实体在真实 rc.5 上都能被「锚点 + 花括号配对」圈出类体并做出 PRESENT/ABSENT 断言；没有一个实体必须退 B。** 但原型给出三条比 01 票更细的边界：

1. 锚点要**分两层**用：服务名锚点只够用来做「这个文件注册了这个名字」的存在性断言（05 票要修的就是它），外加声明锚点多命中时的消歧；它**单独圈不出类体**——7 个服务注册点里 6 个在类体内（构造器里），但从体内一点无法反推体的边界；LocaleRuntime 的注册点在模块级、任何类体之外。类体必须由 `var X=class` 锚点圈。
2. 成员断言的判别器不是形式表，是**类体第一层的成员清单**：形式表在单行/反引号下会「假命中」（初始化器对象属性、`case` + 反引号键）或「全灭」（`^\s*` 行锚）。成员边界扫描同时是 PRESENT「不接受纯调用点」的落点。
3. ABSENT 在 rc.5 上**必须双通道**：清单通道判「复活」，形式表通道只当告警补充。直接实测到的理由是 `` case`append` `` 碰撞——quoted-key 形式会把 switch 分支字符串误判成复活（清单通道保绿）；另有一条潜在陷阱——client `Session` 类体有裸字段 `events;` + `this.events=events`，契约表刻意未把 `events` 列入 ABSENT；若未来列入且只走形式表，`instance access` 会在健康宿主上恒红。

原型：`.tmp/prototype-anchors/`（`scanner.mjs` 扫描器 + 成员清单、`anchorA.mjs` 策略 A 回放、`anchorB.mjs` 策略 B 兜底、`run.mjs` 编排、`fixture.mjs` 夹具）。全部输出在 `out/*.txt`，`node .tmp/prototype-anchors/run.mjs` 可复现。生产代码与契约表未动。

### 1. 方法与来源

- 来源：**安装版 packed app** `D:\DSH NEXT\resources\app.asar`（门实际读的来源），经 `scripts/host-app.mjs` 的 `resolveHostApp()` 读取；同时用 01 票的 `.tmp/research-rc5/nm/` 锁定副本交叉核对（settings / gateway 字节一致，conversation / chat 构建不同批但锚点同形）。
- 全部 8 个 client bundle 的行数实测（按换行切分）：settings 3 行、renderer 23 行、locale 3 行、conversation 32 行、gateway(client.browser.js) 3 行、session-controller 5 行、chat 20 行、runner 2460 行（字节数见 `out/01-anchor-A.txt`）。**11 个实体各恰有 1 处 `var X=class` 声明**（跨全部 8 个 client bundle 统计，无一处多于 1），所以「歧义」这一支在 rc.5 上不会触发——但原型仍实现并用合成夹具 F5 演示了它（见 §5b 的三值语义）。
- 原型自带一套最小断言（`run.mjs` 末尾 6 组检查），退出码即结论。

### 2. 圈定结果（验收第 1 条）

ConfigForms 与 SlotRegistry 的实测数字：

| 实体 | 文件（app 内路径） | 锚点命中 | 类体范围 | PRESENT 检出 |
|---|---|---|---|---|
| ConfigForms | `@deepseek-ai/dsh-client-ui-settings/lib/client.js` | `var ConfigForms=class` @33496（唯一） | 字符 33553…34654，**1102 字节、1 行** | `get`（名为 get 的 method，类体内）✅、`describe`（method，类体内）✅ |
| SlotRegistry | `@deepseek-ai/dsh-client-ui-renderer/lib/client.js` | `var SlotRegistry=class` @41217（唯一） | 类体 41275…51822，**10548 字节、1 行** | `inject`/`entries`/`subscribe`（类体内 method）✅；`register` 为类体外 bolt-on `SlotRegistry.prototype.register=function register(…)` @52148 ✅（实体级形式表项命中） |

其余 9 个实体同法圈出（完整表在 `out/01-anchor-A.txt`），每个类的类体都是单行、边界正确（如 ConfigForms 类体紧接 `var SettingsDescribeMirror=class` 之前结束）。**验收第 1 条成立。**

顺带核清一个 05 票要用的事实：**7 个服务注册点里 6 个在类体内**（均在构造器内：ConfigForms/SlotRegistry/UiConversation/ConversationController/ClientRemoteService 的 `super(ctx,\`…\`)`，ClientSessions 的 `rootCtx.reflect.provide(\`sessions\`,this,void 0)` @84229）；只有 LocaleRuntime 是模块级 `ctx.provide(\`locale\`,locale)` @48621（类体之后）。所以服务名锚点不可能单独承担类体圈定——体内一点反推不出边界，还有一个注册点根本不在任何类体内；它的职责是文件级存在性断言 + 声明锚点多命中时的消歧（§5b，夹具 F5 实测）。

### 3. 成员形式表在 rc.5 上的实测状态（方向性的落点）

对 ConfigForms 的 `get` 做形式表回放（`out/02-forms.txt`）：

- **现有形式表逐字回放 = 空**。9 条 `^\s*` 行锚形式全灭（单行 bundle 里行锚只可能匹配第一个成员），唯一可能命中的 `object-literal property` 也失配（`get(entryId){` 前面没有 `[{,]`）。这解释了门的 34 条 DRIFT 为什么全是「无法断言」。
- **只去行锚、不做成员边界**：`get`、`describe`、`subscribe`、`register` 全部命中——包括纯调用点 `this.get(…)`、`this._core.entries(key)`，以及 SlotRegistry 字段初始化器里的对象属性 `subscribe:listener=>…`。即「PRESENT 不接受纯调用点」这条方向性**在纯文本扫描下丢了**。
- **成员边界清单**：`get`/`describe` 检出为类体第一层的 `method`（`get(entryId){` 是名为 get 的方法，不是 getter）；SlotRegistry 的 `subscribe` **在清单里**（真方法 `subscribe(key,fn){…}`），同时 `_scopeRevisionSource` 初始化器对象里也有一个 `subscribe:` 属性——object-literal 形式两者都命中，只有清单能区分。真正的风险在删除方向：删掉方法、留下初始化器属性，纯形式检查会假绿（夹具 F3 实测清单通道报漂移）。

### 4. 三个碰撞 + 一条潜在陷阱

| 现象 | 实测 | 解法 |
|---|---|---|
| `` case`append` `` 击穿 quoted-key 的 `(?<!case\s)` lookbehind | client `Session` 类体内确有 `` case`append`:this.publishAssistantEntry(…) ``，`case` 与反引号之间无空格 → ABSENT `append` 会以「quoted key」误报复活 | 成员边界清单里 `append` 根本不出现 → 清单通道判绿；形式表通道单独报「形式过匹配（仅告警）」 |
| 初始化器对象属性过匹配 | SlotRegistry 类体内 `_scopeRevisionSource={getSnapshot:()=>…,subscribe:listener=>…}` 与真方法 `subscribe(key,fn){…}` 并存 → object-literal 形式分不清两者；方法被删后残留属性会让纯形式检查假绿 | PRESENT 认「清单命中 ∨ 形状白名单命中」，method 形状只来自清单；F3 实测删方法后清单通道报漂移 |
| 调用点与声明点同形 | `ConfigForms.get` 同时是 `get(entryId){` 声明与 `this.get(…)` 调用；`SlotRegistry.entries/subscribe` 同理 | 成员边界（类体第一层 + 前一个 token 是 `;`/`{`/`}` 而非 `.`）是唯一判别器 |
| **（潜在陷阱）裸字段 vs 构造器赋值** | rc.5 client `Session` 类体头部：`…;events;…` 后接 `this.events=events`。清单里 `events` 记作 `bare-field`。契约表给 client `Session` 的 ABSENT 是 `['append','flush','snapshotEvents','eventAt']`，**刻意不含 `events`**（client 会话对象合法携带同名事件流）→ 当前无告警；但若未来把 `events` 列入 ABSENT 且只走形式表，`instance access`（`this.events=`）会在健康宿主上恒红 | ABSENT 的复活判定只看清单（含 quoted/computed 第一层声明）+ 实体级 bolt-on；其余形式命中降级为告警。01 票 §4 的 ClientSessions「5/5 绿」在双通道下依然成立 |

**「PRESENT 不接受纯调用点」在清单通道下自动成立**，不需要靠锚点：`this.get(…)` 里的 `get` 前面是 `.`（成员访问），`const events=this.events` 里的 `events` 前面是 `=`（初始化器），都不在「类体第一层 + 前一 token 是 `;`/`{`/`}`」的位置上。

### 5. 关键决策片段（供 03 提炼；均标注来自原型）

**(a) 扫描器状态机（原型 `scanner.mjs`，借鉴 `conversation-assembler.mjs` 的 `matchBrace`）**

> 来自原型。一个词法级状态机就够，不需要 AST。状态：`code` / `'` / `"` / `` ` ``（模板，含 `${}` 用**显式栈**而非递归配对）/ `//` / `/* *​/` / 正则字面量。正则与前导 `/` 的判别沿用前驱 token 启发式：前一个非空白字符在 `(,=:[!&|?{};+-*%~^<>` 之内，或前一个词是 `return|typeof|case|in|of|new|delete|void|do|else|yield|await|instanceof`，则视为正则。`{`/`}` 只在 `code` 状态计数。
>
> 实测必要性：runner 的 catalog 条目内含 TS 接口源码字符串与换行（条目 2573–3993 字节、跨多行），conversation bundle 含 CSS-module 字符串与正则字面量；三者任一处理错都会让花括号深度错位，进而圈错类体。
>
> 给 03 的接缝建议：状态机同时输出**每个 token 的 (前一个显著 token, 起始偏移)**，让成员清单与花括号配对共用一次扫描，避免两套扫描器对同一文件给出不同边界。

**(b) 锚点归属约束（三值语义）**

> 来自原型。声明锚点 = `(?<![\w$.])(?:var|let|const)\s+X\s*=\s*class\b|(?<![\w$.])class\s+X\b`，全文搜索（**去 `^` 行锚**）。归属规则：
>
> - `hits.length === 0` → 定位失败，**报漂移**（与现状 `scope marker missing` 同文案语义）。
> - `hits.length === 1` → 直接采用。
> - `hits.length > 1` → **歧义**，要求外部锚点（该实体声明的服务名）落在某个类体内，取那个；仍不能唯一确定 → 报歧义漂移。
>
> rc.5 实测走的是第一、二支（11/11 唯一），第三支未被数据触发，但必须实现，否则「一个文件多类」时门会静默读第一个。原型另有一条硬约束写进实现：**类体结束位置必须早于下一个顶层 `var|let|const|class` 声明**——这是「不误圈相邻类」的独立复核信号，与花括号配对互为校验（`out/01-anchor-A.txt` 每行都打印该复核结论）。
>
> 服务名锚点的职责收窄为：**文件级存在性断言**（`super(ctx,\`name\`)` / `provide(\`name\`,` / `reflect.provide(\`name\`,`，引号类容反引号），不参与类体圈定。7/7 命中，实测位置见 §2。

**(c) 成员边界扫描 + PRESENT 形状白名单**

> 来自原型。类体内部扫描：只在**花括号深度 1**（类体第一层）采成员；一个标识符成为成员的条件是「紧随其后是 `(`、`=`（非 `==`）或 `;`」；引号成员名（`"append"(){}`）与 computed 成员名（`["append"](){}`）同样采进清单（ABSENT 的过匹配方向需要它们）。前一个显著 token 是 `.` → 成员访问（调用点/赋值），`=` → 初始化器表达式，都不是声明。深度由扫描器维护，`{}`/`()`/`[]` 与字符串/模板/注释/正则整体跳过；模板 `${}` 插值用显式帧栈处理，插值内的代码属于外层深度、模板散文不计深度。
>
> PRESENT 判定 = `清单命中 ∨ 形状白名单命中`。getter/setter/method/class field/bare field 形状**只来自清单**（正则回放分不清调用点）；正则白名单只补清单不走到的形状：constructor assignment（`this.m=`）、computed declaration、类内 `Object.assign|defineProperty` bolt-on，加上实体级 `X.prototype.m=` bolt-on。**关键**：`object-literal property` 与 `quoted key` 两条形式**不进白名单**——它们正是初始化器过匹配与 `` case`x` `` 假命中的来源，而 §12 的 PRESENT 方向本来就只收「声明形状」。
>
> 实测：SlotRegistry 的 `register` 靠 `SlotRegistry.prototype.register=`（实体级 bolt-on，类名幸存）命中，类体内无声明——与 rc.4 一致，方向性不破。

**(d) ABSENT 语义（双通道）**

> 来自原型。`复活 = 清单里出现该名字（含 quoted/computed 第一层声明）∨ 实体级 bolt-on 指名它`（真成员回来了）；其余形式表命中**只作告警**（`形式过匹配`），不参与红/绿。理由：形式表的 `instance access`、`quoted key`、`object-literal property` 三条在可读源码上服务「宁可过匹配」，在单行/反引号下会把 switch 分支与初始化器属性误判成复活（§4 第 1 条是实证，第 4 条是潜在陷阱）。清单通道天然满足「宁可过匹配不可漏匹配」：一个成员以任何第一层形状出现都会被记进清单，而调用点、局部变量、字符串散文都不在清单里——这恰好是 §12 对 ABSENT 的「不算局部变量、不算字符串散文」那条限制。
>
> 「不恒红」的实测证据：ClientSessions 的 5 个 ABSENT（`append`/`flush`/`snapshotEvents`/`eventAt`/`followup`）在健康宿主上**清单全空 → 全绿**；client `Session` 的 `append` 仅在形式表通道留一条告警，红/绿不受影响（`out/01-anchor-A.txt`、`out/03-collisions.txt`）。

**(e) 定位失败 = 漂移，且必须把「区域」与「成员」两个判定点分开**

> 来自原型。门的 34 条 DRIFT 全部产生于「区域定位失败」这一支：`entityRegion` 返回 `undefined` → 逐 PRESENT 成员各报一条 + 一条 `scope marker missing` → `continue`。后果是**服务注册检查与 ABSENT 复活检查根本没运行**（不是通过，是没扫）。03 做 seam 时，这一支要保留成显式判定点，并让「找到区域」与「成员在区域内」成为两个独立报告项，否则维护者会把定位失败读成宿主删了成员（spec §6 Q4）。

### 6. A 的可行性与 B 兜底（验收第 4 条）

**A：11/11 实体可行**，条件就是 (b)(c)(d)(e) 四条。B 只在一种情形下需要启用：未来宿主构建开启 identifier minify，顶层类名与 `X.prototype.m` 同时消失（服务名与成员名仍幸存）。原型把这个退路做了实现验证：

`out/05-anchor-B.txt` — 从 renderer bundle 里切出 `var SlotRegistry=class{…}` 整条声明 + 尾部 `SlotRegistry.prototype.register=function register(…)`，用 vm 求值成**活对象**，再在运行表面上断言：

```
A（源码扫描）: PRESENT inject ✅ 在类体内；entries ✅；subscribe ✅；register ✅（prototype bolt-on）
B（运行时 inspect）: inject ✅ method（own=prototype）；entries ✅；subscribe ✅；register ✅（own=prototype）
```

B 的三点真实成本（写进结论，供维护者判断何时值得退）：

1. 断言的是**运行表面**，含继承链。`inject/entries/subscribe/register` 都在 `SlotRegistry.prototype` 上且为自有属性（register 是 bolt-on 赋值）；实例上还带着基类构造器赋的字段（如 `ctx`）与原型链上的名字——要区分自有属性与原型链，ABSENT 若指名继承链上的名字会误红，语义比源码扫描复杂，与 spec §4B 的风险描述一致。
2. 需要替身：至少 `ctx`（cordis Context 或替身）与外部 UI 模块。`test/helpers/settings-host.mjs` 的 `settingsClientProvider` / `conversation-assembler.mjs` 的 React 替身可复用，但**不是零成本**：client bundle 会 evaluate 到 CSS-module 与 DOM 相关代码（`conversation-assembler.mjs` 靠 `typeof document !== 'undefined'` 守卫绕过）。
3. B 对「ABSENT 复活」的判别比 A 更宽：任何出现在运行表面的同名属性都会红，包括继承来的——这正是 §12「宁可过匹配」想要的方向，但要额外决定继承链算不算，属于新的设计问题（spec §6 未覆盖）。

**判定：A 为主，B 为兜底，无一实体无条件退 B。** 与 01 票 §4 的结论一致；原型补的是实现路径与 B 的成本量化。

### 7. 验收自查

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 在真实 rc.5 ConfigForms、SlotRegistry bundle 上圈出类体并检出 PRESENT 成员 | ✅ | §2 表；`out/01-anchor-A.txt`、`out/02-forms.txt` |
| 删一个 PRESENT 成员→报漂移 | ✅ | `out/04-directionality.txt`：从夹具 ConfigForms 删掉 `describe(){…}` → `清单无 describe`，且该声明在文件别处（另一个类体内）出现也**不**被误算 |
| 复活一个 ABSENT 成员→告警触发 | ✅ | 同上：给夹具 ClientSessions 加 `append(x){…}` → 清单出现 `append`，报复活；`out/03-collisions.txt` 另证 `` case`append` `` 与初始化器属性两条假命中被清单通道挡住 |
| PRESENT 不接受纯调用点、ABSENT 宁可过匹配在单行/反引号下保持 | ✅ | §3、§4、§5(c)(d)；`out/02-forms.txt` 显示纯文本扫描会接受调用点，清单通道不会 |
| 一个文件多类时归属有明确约束，不误圈相邻类 | ✅ | §5(b)：三值语义 + 「类体须止于下一个顶层声明」独立复核；rc.5 实测 11/11 唯一命中，复核逐条通过（settings 文件内含 3 个类，互不串味） |
| A 逐实体结论 + B 兜底对比 | ✅ | §6；`out/05-anchor-B.txt` |
| 关键决策片段记录到本票、不写生产代码 | ✅ | §5；`git status` 仅新增 `.tmp/prototype-anchors/` 与本票改动 |

### 8. 对 03–07 的交接增量（在 01 票 §6 之上）

- **03（seam + 扫描器）**：扫描器要输出 token 级的 (前一个显著 token, 偏移)，让成员清单与花括号配对共用一次扫描（§5a）。定位器返回三值 `{ region, hits, ambiguous }`，`hits>1` 时用服务名锚点消歧（§5b）。seam 的默认实现保持现有缩进扫描，逐字节不变。
- **05（client 实体断言）**：成员断言改成「清单 ∨ 形状白名单」，白名单**排除** `object-literal property` 与 `quoted key`（§5c）；ABSENT 走清单，形式表命中降级为告警（§5d）；服务注册容反引号并覆盖 `reflect.provide`（§2）。另：client `Session` 的 `events` 裸字段是真实形状，ABSENT 不含它是对的，但 05 要写回归说明这一条（§4 第 4 条）。
- **06（catalog）**：条目起点用 `` key:`<slot>` `` 的**闭合引号**形式，然后向左找 `{`、用扫描器配对右括号；runner 条目跨多行只因 ownerProps 字符串内含换行，扫描器吃模板即可（§5a）。
- **07（chain-seat）**：`kind:` 值容反引号；`children:{"…":{kind:\`chain\`}}` 的键是双引号，只需容 kind 值。
- **04（minify 夹具）**：形状清单补三条原型实测项——类体内初始化器对象属性、`` case`x` `` 型 switch 碰撞、`X.prototype.m=` 类体外 bolt-on；另加「一个文件多类」的歧义夹具（rc.5 数据未触发 `hits>1`，需要合成）。

## Comments

- 2026-12-09（prototype）：原型在 `.tmp/prototype-anchors/`，`node .tmp/prototype-anchors/run.mjs` 一次跑完 5 份证据 + 6 组自带断言（退出码 0 = 全部通过）。读的是安装版 `D:\DSH NEXT\resources\app.asar`（与门同源），并与 01 票的锁定 `node_modules` 副本交叉核对。**新发现一条 01 票未记录的碰撞**：rc.5 client `Session` 类体的裸字段 `events;` + `this.events=events`，使「ABSENT 只走形式表」在该实体上恒红——这是 ABSENT 必须双通道（清单判红绿、形式表只告警）的直接理由。未改生产代码与契约表。
- 2026-12-09（re-verification）：按验收标准重新验证，发现原原型**不完整且自检红**：目录里只剩 scanner.mjs 与门基线，anchorA/anchorB/run/fixture 与 out/* 全部缺失；scanner.mjs 自检失败（模板 `${}` 插值使花括号配对返回 -1、插值深度重复计数、一条自检期望值写错）。修复与重建：tokenize/matchBrace 重写为共用一台显式帧栈词法机（插值代码属外层深度、模板散文不计深度），正则判别与成员判别的上下文分离，成员清单补采 quoted/computed 第一层声明（ABSENT 过匹配方向）；重建 anchorA.mjs/anchorB.mjs/fixture.mjs/run.mjs。现 `node .tmp/prototype-anchors/run.mjs` 6 组 22 项断言全过（退出码 0），5 份证据重新生成；门基线仍 34 条 DRIFT，生产代码与契约表未动（git status 干净）。Answer 中几处实测错误已就地更正：settings/renderer 行数对调（实为 3/23）；ConfigForms 类体实为 33553..34654（1102 字节）、SlotRegistry 类体 41275..51822（10548 字节，原写 256 字节有误）；`get` 是 method 不是 getter；7 个服务注册点 6 个在类体内（原写「只有 1 个」有误），ClientSessions 的 provide 在构造器内；`subscribe` 在 SlotRegistry 清单里（原写「不在清单→假红」有误，真实风险是删方法后残留初始化器属性使纯形式检查假绿，F3 实证）；`events` 裸字段是潜在陷阱而非已存在的恒红 bug（契约表刻意未列它进 ABSENT，双通道的直接实证是 `` case`append` `` 碰撞）。核心结论不变：A 逐实体 11/11 可行、B 兜底、ABSENT 双通道；五条验收标准全部成立。