# 01 — 调研：核清 rc.5 minify 形状，逐实体判定锚点策略 A/B

Type: research
Status: resolved
Blocked by: 无，可立即开始
Parent: [spec.md](../spec.md)

**要构建什么：** 一份供维护者评估的结论文档，回答 spec §6 中属于事实核清的待决问题：在 0.2.2-rc.5 的 client bundle（安装版 packed app 与锁定 `node_modules` 两种来源）里，每个 Client plugin 契约实体究竟哪些锚点幸存、哪些失效；三个 catalog Slot 现在声明在哪个 bundle、什么形状；chain-seat 宿主声明的实际拼写。据此逐实体判定策略 A（字符串锚点 + 花括号配对）是否成立，还是必须退到 B（运行时 inspect）。本票是后续原型与实现的唯一事实依据，不写生产代码。

已实测的起点（供核对，非最终结论）：顶层类名其实幸存（`var ConfigForms=class`、`var SlotRegistry=class`、`var LocaleRuntime=class`、`var ClientSessions=class`）；真正失效的是单行布局、esbuild minify 改用反引号字符串（`` super(ctx,`configForms`) ``、`` kind:`chain` ``）、以及插槽目录改形状/位置。chain-seat `conversation.chat.user.before` 在 rc.5 chat 里仍声明，门因反引号误报「stub inert」。

**验收标准：**

- [x] 逐 Client plugin 实体（ConfigForms、ConfigFormController、SettingsDescribeMirror、SlotRegistry、LocaleRuntime、UiConversation、ConversationEventRegistry、ConversationController、ClientRemoteService、ClientSessions、client 侧 Session）列明：顶层类名是否幸存、服务名注册拼写（引号风格、是否仍 `extends Service`）、成员声明形状（行中/反引号/类字段/getter/bolt-on）。
- [x] 核清三个 catalog Slot（`conversation.chat.node`、`conversation.chat.assistant-actions`、`settings.section`）在 rc.5 的实际声明位置与形状；判定是否需跨 bundle 搜索、一个 Slot 多处声明时的歧义处理。
- [x] 核清 chain-seat（`conversation.chat.user.before`）宿主声明的实际拼写与布局。
- [x] 给出逐实体 A/B 判定与理由；A 不稳的实体明确标注退 B。
- [x] 结论追加到本票 `## Answer` 段（或 issues 目录下的结论文档），供 02–07 引用，并可追溯到 spec §6 对应问题。
- [x] 不修改任何生产代码或契约表。

## Answer

**结论先行：策略 A（字符串锚点 + 花括号配对）在 rc.5 上对全部 11 个 client 实体成立，无一必须退 B。** 前提是做四处机制修正（类声明定位去行锚、服务注册容反引号、成员扫描按类体成员边界而非行首锚、ABSENT 用成员清单而非纯行扫描）。B（运行时 inspect）在 rc.5 上不是主机制所需，保留为兜底：A 唯一依赖 esbuild 可能再次拿走的锚点是顶层类名，rc.5 全部幸存（宿主构建未开 identifier minify，参数名 `ctx`/`config` 都原样保留）。

### 0. 方法与来源

- 来源一：**安装版 packed app** `D:\DSH NEXT\resources\app.asar`（门实际读取的来源；346 个包，全部 0.2.2-rc.5）。
- 来源二：**锁定 `node_modules`**（本项目 devDependencies，全部 0.2.2-rc.5）。契约表涉及的 client 包中，settings、conversation、gateway（client.browser.js）、chat 在其中；**renderer、locale、session-controller、cordis-client-runner 不在**（与 04 票背景一致）。
- 两来源共有包的锚点逐条比对：settings 与 gateway 文件字节一致；conversation 与 chat 有字节级差异（构建不同批），但全部实体锚点（类声明、服务注册、成员串）在两来源中同存同形（16/16 锚点双源验证）。
- 探针脚本（一次性，不进生产）：`.tmp/research-rc5/analyze.mjs`（花括号配对 + 类体成员清单 + 形式表回放，packed/nm 双跑）、`chainseat.mjs`、`catalog.mjs`；bundle 副本在 `.tmp/research-rc5/{packed,nm}/`。
- 门的现状基线：`node scripts/check-host-contract.mjs` 对安装版输出 **34 条 DRIFT = 31 条 client（逐 PRESENT 成员 + scope marker）+ 3 条 catalog missing**，host 侧零漂移。另有两个被掩盖的事实：**区域定位失败时门 `continue`，client 实体的服务注册检查与 ABSENT 复活检查根本没有运行**（不是通过，是没扫）——这正是 spec §1「client 宿主成员覆盖变哑」的准确含义。

### 1. rc.5 client bundle 的形状事实

1. **塌缩为极少数长行**：settings 3 行（最长行 36989 字符）、gateway 3 行、locale 3 行、session-controller 5 行、renderer 23 行、conversation 32 行、chat 20 行、runner 2460 行（目录条目因 ownerProps 内嵌 TS 接口源码字符串而跨行）。类的成员全部位于行中，`^` 行锚形式一律失配。
2. **字符串一律反引号**：`` super(ctx,`configForms`) ``、`` provide(`locale`,…) ``、`` kind:`chain` ``、`` key:`user` ``。归因修正：本机 esbuild 0.28.2 `--minify` 实验显示完整 minify 会重命名参数（`ctx`→`r`）且保留双引号；宿主 bundle 参数名与类名都保留、字符串是反引号——与「仅空白/语法级压缩 + 源码本就用模板字面量」一致。spec 所称「esbuild minify」方向正确，但 **identifier minify 未开启**是类名幸存的直接原因，这点比工具归因更重要。
3. **顶层类名全部幸存**：11 个实体各恰有 1 处 `var X=class` 声明（含未导出的 ClientRemoteService、ClientSessions、Session——它们靠内部引用保留名字；导出的有 SlotRegistry、LocaleRuntime、UiConversation、ConversationController、ConversationEventRegistry 等，尾部 `exports.X=X`）。`X.prototype.m` 形式的 bolt-on 因类名幸存而继续可用。
4. **`extends Service` 的拼写**：5 个实体仍继承 cordis 的 Service，但基类经 esbuild 命名空间绑定引用——`extends _deepseek_ai_cordis.Service`（ConfigForms、SlotRegistry、UiConversation、ConversationController、ClientRemoteService）。ConversationEventRegistry 继承**本地普通类** `ConversationDefinitionRegistry`（其构造器用 `Object.defineProperty(this, _deepseek_ai_cordis.Service.tracker, …)`，不注册服务名）。其余 5 个是普通类，无 extends（ConfigFormController、SettingsDescribeMirror、LocaleRuntime、ClientSessions、Session）。门本身不断言 extends，但夹具生成器（test/helpers/host-contract.mjs 的 `entitySource`）对所有实体写 `extends Service`——04 的 minify 夹具变体须按此如实区分。

### 2. 逐实体核清表

| 实体 | 文件（@deepseek-ai/…） | 顶层类名 | 服务注册拼写 | extends | PRESENT 成员实际形状 |
|---|---|---|---|---|---|
| ConfigForms | dsh-client-ui-settings/lib/client.js | 幸存 `var ConfigForms=class` | `` super(ctx,`configForms`) `` 反引号 | `_deepseek_ai_cordis.Service` | `get(entryId){…}`、`describe(){…}` 行中方法；另有裸字段 `mirror;schema;owner;` 与构造器赋值 |
| ConfigFormController | 同上 | 幸存 | 无（普通类） | 无 | `getSnapshot(){…}`、`set(field,value){…}` 行中方法；字段 `tail=Promise.resolve()` 等带初始化器 |
| SettingsDescribeMirror | 同上 | 幸存 | 无 | 无 | `getSnapshot(){…}`、`subscribe(listener){…}`、`load(){…}`、`ensure(){…}` 行中方法 |
| SlotRegistry | dsh-client-ui-renderer/lib/client.js | 幸存 | `` super(ctx,`slots`) `` 反引号 | `_deepseek_ai_cordis.Service` | `inject(key,callback){…}`、`entries(key){…}`、`subscribe(key,fn){…}` 行中方法；**`register` 是类体外的 bolt-on**：`SlotRegistry.prototype.register=function register(rawOptions,component){…}`（实体级形式表项幸存，且尾部 `exports.SlotRegistry=SlotRegistry`） |
| LocaleRuntime | dsh-client-locale/lib/client.js | 幸存 | `` ctx.provide(`locale`,locale) `` 反引号，**模块作用域、类体之后**（构造器内无 super 注册） | 无 | `register(ns,localeOrDicts,dict){…}`、`bind(ns){…}`、`getSnapshot(){…}` 行中方法 |
| UiConversation | dsh-client-ui-conversation/lib/client.js | 幸存 | `` super(ctx,`uiConversation`) `` 反引号 | `_deepseek_ai_cordis.Service` | `events`：**裸字段声明 `events;`**（无 `=`，class-field 形式失配）+ 构造器赋值 `this.events=new ConversationEventRegistry(ctx)`（constructor-assignment 形式命中） |
| ConversationEventRegistry | 同上 | 幸存 | 无（继承普通类构造器） | `ConversationDefinitionRegistry`（本地类） | `register(definition){…}` 行中方法 |
| ConversationController | 同上 | 幸存 | `` super(ctx,`conversation`) `` 反引号 | `_deepseek_ai_cordis.Service` | `input`：裸字段 `input;` + `this.input=config.input`（同 UiConversation.events） |
| ClientRemoteService | dsh-api-gateway/lib/client.browser.js | 幸存 | `` super(ctx,`remote`) `` 反引号 | `_deepseek_ai_cordis.Service` | `` async $mount(contribution){…} `` 行中异步方法（method 形式的 `async\s+` 前缀容忍仍有效，只是行锚失效）；`$` 前缀成员名幸存 |
| ClientSessions | dsh-api-session-controller/lib/client.js | 幸存 | `` rootCtx.reflect.provide(`sessions`,this,void 0) `` 反引号，**构造器内**（`\bprovide\(` 形式可匹配 `.provide(`） | 无 | `scope(id){…}` 行中方法 |
| Session（client 侧） | 同上 | 幸存 `var Session=class` | 无 | 无 | PRESENT 空。ABSENT `append` 以 `` case`append`:… `` switch 分支字符串出现；`flush`/`snapshotEvents`/`eventAt` 类体内零出现 |

服务注册合计 7 个实体，**全部反引号**；现有 `super\([^)]*,\s*["']name["']\s*\)|\bprovide\(\s*["']name["']\s*,` 的引号类容反引号后 7/7 命中（packed 与 nm 双源验证）。

成员形状的两个具体碰撞（02/05 必须处理，均已实测）：

1. **`` case`append` `` 击穿 quoted-key 的 lookbehind**。client Session 类体内有 `` case`append`:this.publishAssistantEntry(…) ``；`(?<!case\s)` 是为可读源码 `case "append":` 写的，esbuild 输出 `case` 与反引号之间**没有空格**，lookbehind 不再拦截 → ABSENT `append` 会以「quoted key」形式误报复活。ABSENT 若改走成员边界清单（见 §4），此碰撞自动消解；若保留纯形式扫描，需把 lookbehind 放宽为 `(?<!case)` 一类。
2. **object-literal 形式在初始化器对象上过匹配**。SlotRegistry 类体内 `_scopeRevisionSource={getSnapshot:()=>…,subscribe:listener=>…}`——`subscribe:` 是字段初始化器里的对象属性，不是类成员；strict 形式表对 PRESENT `subscribe` 会经 object-literal-property 形式「假命中」。成员边界扫描（只认类体第一层的声明位置）是精确判别器。

另有两处**调用点/声明点同形**的固有张力（§12 方向性规则的落点）：`ConfigForms.get` 既是成员又是 `this.get(…)` 调用与 getter 关键字；`SlotRegistry.entries/subscribe` 在类体内既有 `entries(key){` 声明又有 `this._core.entries(key)` 调用。单行扫描下 `name(` 无法区分二者，**必须靠成员位置（类体第一层、前一个 token 是 `{`/`}`/`;` 而非 `.`）判别**——这正是花括号扫描器要做的事，也是 02 原型的验证点。

### 3. 三个 catalog Slot 与 chain-seat

**catalog（spec §6 Q3）**：三个 Slot 全部仍声明在 `dsh-cordis-client-runner/lib/client.js`（与 rc.4 同文件，**不是找不到，是形状变了**）。核清如下：

- 条目以 `` {key:`<slot>`,kind:`<kind>`,scope:`…`,summary:…,doc:…,registerOptions:[…],ownerProps:[…],ownerPropsReferences:[…],standardProps:[…],keyDomain:…,…} `` 出现，**条目起点在行中**（前行以 `},{key:` 接续），runner 文件里没有任何以 `key:` 开头的行——旧标记 `^\s*key: ["']slot["'],?$` 同时败于行锚与引号风格。
- `kind:` 为反引号（`` kind:`keyed` ``/`` kind:`list` ``）；三个 Slot 的 kind 与契约表一致（keyed/list/list）。
- `standardProps` 变为**反引号签名字符串数组**：`` `useChat: UseChat` ``、`` `useInput: SnapshotSelectorHook<InputState>` `` 等；契约表 15 个 prop 全部仍在（7+7+1）。旧断言 `["']prop: [^"']*["']` 败于反引号；容反引号后 15/15 命中。
- `ownerProps` 变为**内嵌 TS 接口源码字符串数组**（如 `` export interface AssistantActionOwnerProps { messageId: MessageId } ``）；`messageId:`/`close:` 均在接口源码中命中。旧断言先找 `^\s*ownerProps: ` 行（行中失配）再查 `prop:`——两步都要容行中。
- **歧义处理**：`` key:`<slot>` `` 闭合引号形式在全部 client bundle 中每 Slot 恰 1 处（runner 内 119 个 `key:` 形式全部唯一；`settings.section` 不会误配 `settings.section.icon`，因闭合引号紧邻 Slot 名）。裸字符串则多处出现（`conversation.chat.node` 在 chat bundle ×45，多为 prose/example/`declaredBy` 引用）——**只搜裸字符串会歧义，搜 `key:` 形式不歧义**。判定：06 维持「钉死 runner 文件」即可（rc.5 唯一声明者就是它）；若改跨 bundle 搜索，搜索词必须是 `key:` 闭合形式而非裸串，歧义规则（≠1 → 歧义漂移）原样保留。
- 条目可用花括号配对圈出（实测 3993/2573/3215 字节）；条目跨多行仅因 ownerProps 字符串内含换行，扫描器须吃字符串/模板/`${}`。

**chain-seat（spec §6 Q6）**：宿主声明**仍在**，实际拼写（dsh-client-ui-chat/lib/client.js，第 19/20 行长行中行中；packed 与 nm 同形）：

```
ctx.slots.inject(`conversation.chat.node`,()=>ctx.slots.register({name:`conversation.chat.node`,key:`user`,locale:NS,children:{"conversation.chat.user.before":{kind:`chain`,scope:`session`}}},UserMessageNodeView))
```

键是双引号（`["']` 可配），**唯一失配点是 `kind:` 后的反引号**：现行 `` ["']chain["'] `` 失配 → 误报「host renderer no longer needs the binding / stub inert」。渲染器调用点为 `` renderSlotChain(`conversation.chat.user.before`,{source:…,kind:…},{fallback:null}) ``（反引号）。插件侧 src/client.js 与 lib/client.bundle.js 的影子 user 描述符仍供应 `renderSlotChain`（硬不变量无恙）。07 的修正 = kind 值容反引号；方向性保持：宿主真删 chain 时仍报「未声明/stub inert」。

### 4. 逐实体 A/B 判定

**判定：11/11 实体 A 成立（rc.5 实测），B 全部为兜底而非必需。** 成立条件是四处机制修正：

1. **区域定位**：`var X=class` 全文搜索（去 `^` 行锚）+ 花括号配对圈类体（吃字符串/模板/`${}`/注释/正则）。实测 11/11 声明各 1 处命中，类体边界正确（如 ConfigForms 类体 33553..34654，止于下一声明前）。
2. **服务注册**：引号类容反引号。7/7 命中。
3. **成员扫描**：在圈出的类体内按**成员边界**扫（类体第一层、声明位置 vs 调用点 vs 初始化器属性），复用现有 MEMBER_FORMS 的方向性语义。实测 20 个 PRESENT 成员全部可检出：19 个为类体内声明（方法/构造器赋值/裸字段），SlotRegistry.register 为实体级 bolt-on（类名幸存 → `SlotRegistry.prototype.register=` 形式命中）。
4. **ABSENT**：以成员清单为准确判别（成员不在类体第一层 → 绿），过匹配形式只作告警补充。实测：client 侧 9 个 ABSENT 中 8 个绿；ClientSessions 5/5 绿；client Session 的 flush/snapshotEvents/eventAt 绿，`append` 仅因 `` case`append` `` 碰撞误红（修 lookbehind 或走清单即绿）；host 侧 Session.events 不受影响（可读多行，现状即绿）。

**A 的唯一结构性脆弱点**：顶层类名。rc.5 宿主构建未开 identifier minify（参数名都保留），所以 `var X=class` 与 `X.prototype.m` 都稳；若未来构建开启 identifier minify，这两个锚点同时失效，而服务名字符串与成员名仍幸存——届时退 B（vm 加载 + 替身），或退「服务名 + 成员集合识别」的锚点变体。门的「定位失败即漂移」大声失败语义保证这一退路不会静默发生。**无实体需要无条件退 B。**

### 5. 对 spec §6 六问的回答

- **Q1（A 还是 B）**：A。11/11 实体在四处机制修正下成立；B 仅当类名锚点在未来构建中失效时启用。
- **Q2（ABSENT 单行/反引号下不恒红）**：ABSENT 以成员边界清单为准（成员真消失 → 绿），过匹配形式保留为告警；两个具体碰撞（`` case`append` `` lookbehind、初始化器对象属性）已定位并可修。ClientSessions 5 个 ABSENT 在健康宿主上全绿，证明「不恒红」可保持。
- **Q3（catalog 跨 bundle？）**：不必跨 bundle 才能找到——三 Slot 的唯一 `key:` 声明都在 runner；但搜索词必须是 `key:` 闭合形式（裸串跨 bundle 歧义：chat ×45 等）。钉死 runner + `key:` 形式标记 + 花括号配对条目 + ≠1 歧义漂移，即可恢复 kind/standardProps/ownerProps 断言（standardProps 容反引号签名字符串、ownerProps 容行中与接口源码）。
- **Q4（定位失败 vs 真实缺失的文案）**：现状 34 条 DRIFT 全部是定位失败（31 client + 3 catalog），零真实成员漂移；修正后剩余 DRIFT 才是真实漂移。两类的可区分信号：声明/条目「找到与否」与「成员在区域/清单内与否」是两个独立判定点——08 据此写文案（本票只核清事实，不定稿措辞）。
- **Q5（夹具）**：minify 夹具须镜像的形状清单：单行塌缩、`var X=class`、反引号字符串、行中成员声明、裸字段 `events;`、`X.prototype.m=` 类体外 bolt-on、`` children:{"…":{kind:`chain`}} ``、catalog 条目 `key:` 反引号 + 签名字符串 standardProps + 接口源码 ownerProps、`` case`append` `` 型 switch 碰撞。CI 的锁定 node_modules 缺 renderer/runner/locale/session-controller——minify 夹具必须合成这些包（04 的背景成立）。
- **Q6（chain-seat 误报）**：声明仍在，仅 `kind:` 反引号失配；07 容反引号后翻正为「已声明 / 绑定 load-bearing」，方向性保持。

### 6. 对 02–07 的交接

- **02（原型）**：在真实 rc.5 的 ConfigForms 与 SlotRegistry 上验证 §4 的四处修正；重点演示三个碰撞（`` case`append` ``、初始化器对象属性、调用点同形）与 ABSENT 方向性。A 的可行性已被本票证实，原型的任务是证明实现路径。
- **03（seam + 扫描器）**：扫描器须吃字符串/模板/`${}`/注释/正则（catalog 条目与类体都依赖）；成员边界判别是 PRESENT 方向性（不接受纯调用点）的落点。
- **04（minify 夹具）**：形状清单见 §5 Q5；注意两来源差异——conversation/chat 的 packed 与 nm 构建不同批但锚点同形，夹具取其一即可，另 4 个包只能合成。
- **05（client 实体断言）**：服务注册容反引号 + 非 Service 类（LocaleRuntime 模块级 provide、ClientSessions 构造器内 reflect.provide）；成员形式补 bare-field；ABSENT 走成员清单。
- **06（catalog）**：`key:` 闭合形式标记；钉死 runner 即可；歧义规则保留；kind/standardProps/ownerProps 三步断言各自容行中/反引号。
- **07（chain-seat）**：kind 值容反引号；回归夹具覆盖「反引号声明 → 已声明」与「真删 → stub inert」两向。

## Comments

- 2026-12-09（research）：探针与证据副本在 `.tmp/research-rc5/`（analyze.mjs / chainseat.mjs / catalog.mjs，packed 与 nm 双源）。门的 34 条 DRIFT 基线、`extends _deepseek_ai_cordis.Service` 拼写、`` case`append` `` lookbehind 碰撞、catalog `key:` 形式唯一性均为本机实测，非推论。未改任何生产代码与契约表。