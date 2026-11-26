# 帮助文档 ↔ 真实控件一致性（E10）

结论：33 份帮助文档共 646 处控件指称、358 个去重 token，其中 72 个在本仓 UI 语料里查不到字面量，已全部登记判定（24 concept / 11 absent / 37 drift / 5 renamed），未登记数 = 0；本轮把 17 处「参考端控件名」改成真实标签或显式标注缺席，并加了一道会随文档腐烂而变红的门禁测试。

## 一、扫描口径

- 被扫文档：`web/src/renderers/help/*.tsx` 33 个（`web/tests/helpers/helpControlParity.ts` 的 `helpFiles()`）。
- UI 语料：`web/src/**/*.{ts,tsx,js,jsx,mjs,cjs}`（排除 `/renderers/help/`，否则文档自己会证明自己）1313 个文件 + `web/public/**/*.{html,js,mjs}` 4 个文件，合计 ~19.7M 字符。**必须含 web/public**：数据库界面是自包含页 `web/public/astrodata/index.html`（不是 React），不含它会把真实存在的「加入命盘」「跳至」误判为不存在。
- 指称抽取三条正则（`helpControlParity.ts` 的 `CONTROL_PATTERNS`）：
  1. 动词 + 「X」：`(点击|点按|点|按下|打开|展开|收起|切到|切换到|进入|选|选择|勾选|输入|填)「X」`
  2. 「X」 + 控件名词：`「X」(按钮|页签|标签|下拉|菜单|开关|入口|弹窗|对话框|图标|面板|卡片|表格|列表|搜索框|输入框)`
  3. 区域 + 「X」：`(顶栏|底栏|侧栏|右栏|左栏|页头|页脚)「X」`
- 归一化：`normalizeToken()` 去掉空白与 `·、／/-—_:：（）()「」『』“”"…→×+`，只用于查语料与判重，不改文档。
- 跳过规则：行内出现 `未接入|未提供|没有|不存在|不提供|暂不支持|不支持` 视为文档在声明缺席，不参与匹配（`DECLARED_ABSENT_LINE`）。

## 二、三态判定与登记表

登记表 `web/tests/helpers/helpControlParity.ts` 的 `CONTROL_PARITY` 共 77 条，四类：

| 判定 | 条数 | 含义 | 代表例子（文档位置） |
| --- | --- | --- | --- |
| concept | 24 | 文档自己的分节标题 / 表格键 / 源码注释，不是界面控件 | 「古典深度」`AstroHelpDoc.tsx:361`、「资料范围」`AstrodataHelpDoc.tsx:224`、「生效范围」`AstroHelpDoc.tsx:10` 注释 |
| renamed | 5 | 参考端叫法 → 本仓真实标签，本轮已改文档 | 「导入为命盘」→「加入命盘」、「自定（每年度数）」→「自定义（每年度数）」 |
| drift | 37 | 功能在，但本仓没有同名标签（多为「技法前缀 + 说明」式入口），本轮不改 | 「择日设置」「三式设置」「流派与算法」 |
| absent | 11 | 本仓确实没有该控件，note 必须给代码证据 | 「添加图片」「打开校时器」「开始搜索」 |

## 三、本轮改动（17 处，只改 help 文档）

| 文件:行 | 改前指称 | 改后 | 真实标签证据 |
| --- | --- | --- | --- |
| `BaziHelpDoc.tsx:99` | 把「藏干版本 = 分野加权」选为… | 把「藏干版本」选为「分野加权」时 | `web/src/renderers/BaZiSettingsSidebar.tsx:460`/':465' |
| `BaziHelpDoc.tsx:127` | 断命流派 · 主用流派 | 左栏「断命流派」专区里「主用流派」 | `BaZiSettingsSidebar.tsx:493`/':502' |
| `BaziHelpDoc.tsx:135` | 「藏干版本 = 分野加权」时 | 「藏干版本」为「分野加权」时 | 同上 |
| `BaziHelpDoc.tsx:167` | 小节标题「断命流派 · 主用流派」 | 「断命流派与主用流派」 | 同上 |
| `BaziHelpDoc.tsx:413` | （「藏干版本 = 分野加权」时…） | （「藏干版本」为「分野加权」时…） | 同上 |
| `DirectionHelpDoc.tsx:234` | 自定（每年度数） | 自定义（每年度数） | `web/src/ai/original/astro/primaryDirectionSync.ts:131`；aria 见 `web/src/direction/AstroPrimaryDirectionTable.tsx:416` |
| `AstrodataHelpDoc.tsx:37` | 点「导入为命盘」 | 点「加入命盘」 | `web/public/astrodata/index.html` 按钮文案 |
| `AstrodataHelpDoc.tsx:138` | 「跳至 __ / n」输入框 | 「跳至」输入框（页码 / 总页数） | 同文件 html 的 jump:'跳至' |
| `AstrodataHelpDoc.tsx:164` | 请先「导入为命盘」 | 请先「加入命盘」 | 同上 |
| `AstrodataHelpDoc.tsx:202` | 小节标题「导入为命盘」 | 「加入命盘」 | 同上 |
| `AstrodataHelpDoc.tsx:204` | 表格键「导入为命盘」 | 「加入命盘」 | 同上 |
| `AstroHelpDoc.tsx:128` | 改完须点抽屉底部按钮 | …点抽屉里的应用按钮才生效（本版未接入该抽屉，见下文） | 全仓 grep「容许度」无抽屉实现，仅 `web/src/components/result/AstroMobileDataDeck.tsx:503` 的 orb-tag 显示 |
| `AstroHelpDoc.tsx:567` | 标题「容许度设置」 | 「容许度设置（原版有：中栏浮动「相位设置」▸「容许度」抽屉；本版未接入该抽屉与抽屉内按钮）」 | 同上 |
| `AstroHelpDoc.tsx:582` | 仍须点抽屉底部按钮 | …仍须点抽屉底部按钮（本版未接入） | 同上 |
| `AstroHelpDoc.tsx:584` | 表格键「应用并排盘」 | 「（本版未接入）应用并排盘」 | `web/src/renderers/AstroSettingsSidebar.tsx:184`/':186' 真实按钮为「⟳ 重算盘面并应用」 |
| `AIAnalysisHelpDoc.tsx:256` | 表格键「应用并重算」 | 「（原版，本版未接入）应用并重算」 | 本仓无「会话覆盖」机制，grep 仅命中帮助文档 |
| `AIAnalysisHelpDoc.tsx:434` | 后要点「应用并重算」才会重算 | …后要点「应用并重算」才会重算（本版未接入该按钮与技法挂载设置面板） | 同上；进阶页未接入见 `AIAnalysisHelpDoc.tsx:327` 自身声明 |

## 四、未修清单

drift 37 条（功能存在、标签不同；统一成参考端命名会与真实侧栏/面板文案再次脱节，且属界面改动不属本文档范围）：快捷切换、排入宫盘、建置时刻候选 · 多盘对比、按阵营写入起盘时地、择日设置、宿盘设置、手动复现、子设置、生成时间轴、刷新星历 / 计算推运、概览／化解、用神·婚恋、南天星座、回归锚点、Moira流年、七政+相位、格局档位、命宫解读、座运中运分割、起卦（此刻）、盘面叠加、流派与算法、盘制与流派、三式设置、奇门流派 · 盘式、太乙流派 · 盘式、太乙流派 · 古法公式、三式合一占断 + 占时、自出(按出生时刻)、演算时天象、手动月日、太乙信息、时空基准、N 个事件钉点、手动农历、身宫口径、流派叠层·显示。

absent 11 条（本仓无该控件，已在文档或登记表标注；note 均带代码证据）：不用向量（`web/src/ai/*.tsx` 无 embedding）、添加图片（无 accept=image/attachment）、跳到最新、展开高级参数（仅 `web/src/ai/AiCustomConfigModal.tsx:163` 注释）、嵌入 / 向量模型、选文件上传、挂载字数预算（真实存在 `web/src/ai/AiAdvancedPanel.tsx:84`/':88' 但进阶页未接入）、手动季令、求测人性别、打开校时器（只有 `web/src/direction/AstroDateTimeLocationSection.tsx` 的「应用所选时间并重排」）、开始搜索（择日为找局工作台表单）。

## 五、门禁测试与实测

`web/tests/help-controls-consistency.test.ts` 9 例：①33 份文档、mentions>500 ②未登记指称必须为空（失败时打印 `文件:行 「token」 → 文档行`）③登记表 token 不重复 + note 实质 ④renamed 旧名已从文档消失且 realLabel 在语料 ⑤concept/drift/absent 仍出现在文档（防登记表腐烂）⑥absent 的 note 必须含 `file(:line)` 证据 ⑦登记 token 必须真的不在语料（界面补上后应删表项）⑧ratchet：drift ≤45、absent ≤12、总数 ≤85 ⑨5 个改名 token 的回归锚点。

- 三件套：`npx vitest run tests/help-docs-match-ui.test.tsx tests/help-controls-consistency.test.ts tests/help-coverage.test.ts` → **Test Files 3 passed / Tests 24 passed**（7 + 9 + 8）。
- 负例（证门禁真红）：把 `AstrodataHelpDoc.tsx:37` 的「加入命盘」临时改成「幽灵按钮ABC」→ `Tests 1 failed | 8 passed`，失败行 `AstrodataHelpDoc.tsx:37 「幽灵按钮ABC」`；已还原为「加入命盘」。注意：若临时名里含「不存在」等词，会被 `DECLARED_ABSENT_LINE` 当缺席声明跳过（这也是首轮负例假绿的原因）。
- 类型：`cd web && npx tsc --noEmit` → EXIT:0。

## 六、遗留风险

1. 语料匹配是**字面子串**判定：标签被 i18n / 变量拼接后（如 `{`${prefix}设置`}`）会掉进未匹配，需登记为 concept 或 drift，登记表会随重构缓慢膨胀（ratchet 已限 85）。
2. web/public 只收 html/js/mjs：若数据库界面迁到 React 或改由 WASM/JSON 驱动文案，语料会漏，需同步扩 `uiCorpus()`。
3. drift 37 条仍是「文档说参考端叫法、界面用本仓叫法」的实质不一致，只是被显式承认；要彻底一致得改界面文案。
4. 抽取正则只覆盖三种句式，疑问句（「没有『X』吗」）与无引号指称（boxed 名词裸写）不在扫描面。
5. 33 份文档是手写 JSX，标题/表格键天然像控件名，concept 24 条即此代价；新增文档时需先跑门禁看落桶。
