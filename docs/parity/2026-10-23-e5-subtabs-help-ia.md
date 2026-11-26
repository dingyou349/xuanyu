# E5 · 页内子页签条 / 帮助 40 kind 全覆盖 / IA 单入口收敛

- 日期：2026-10-23（任务 task-37，owner web-shell）
- 范围：`web/src/design`、`web/src/pages/technique`、`web/src/renderers/help`、`web/src/App.tsx`、`web/src/domainRegistry.ts`（仅注释）、`web/tests`
- 结论：① 8 个含子页签的菜单（共 59 档）现在进页即可见条、激活档按语义解析、键盘可达；② Rust 契约 40 kind 手册覆盖 40/40，未映射白名单为空且由测试锁死；③ IA 收敛为「30 条菜单是唯一导航真值，cluster 只是展示分组」，13 个无菜单主页的契约 kind 有显式落点表。

## ① 页内子页签条

### 修前状态（全带证据）

- HEAD `web/src/design/workbench.ts:60-61` 的 `workbenchTabs` 为 `menu?.subtabs?.filter((tab) => Boolean(tab.kind || tab.page)) ?? []`：星运菜单第二档 `{ id: "direction", label: "星运" }` 既无 kind 也无 page（`web/src/design/techniqueMenu.ts:47`），被过滤后只剩 1 档 → `web/src/pages/technique/TechniquePage.tsx:89` 的 `subTabs.length > 1` 不成立 → **星运页内整条消失**。
- 其余 7 个菜单有条约，但激活项只认路由参数：HEAD `web/src/App.tsx:202-204` 为 `const activeSubtab = subtabId ? activeMenu?.subtabs?.find(...) : undefined`，kind 深链 / 保存命盘 / ⌘K 选择只落 kind 不落 subtab → `activeSubtab` 为 undefined → `TechniquePage.tsx:93` 回落 `subTabs[0].id` → **无论进哪一档都标首档**（cntradition + auxiliary-gong12 应标「十二串宫」却标「八卦类象」）。
- HEAD `web/src/design/components/Tabs.tsx:8-27` 只有 `role=tablist/tab` + `aria-selected`，**没有 tabIndex/onKeyDown**：条上所有按钮都在 Tab 序列里，方向键无反应，不是 WAI-ARIA tabs 模型。
- HEAD `web/src/App.tsx:1156` 起的 `onSelectSubtab` 内嵌三分支（page 跳转 / direction 切 mode / kind 排盘），与 ⌘K 选择器 `openPickerTarget` 是两套分叉逻辑。

### 修法（本轮）

- 数据层 `web/src/design/workbench.ts`：
  - `:68-70` `workbenchTabs` 改为 `return menu?.subtabs ?? [];`——声明的档位全保留，顺序即 `TECHNIQUE_MENU` 声明顺序（对齐原版 `constants/SubTabRegistry.js` 的数组序）。
  - `:83-97` 新增 `activeSubtabFor(menu, { tabId?, kind?, remembered? })`，解析顺序：显式 tabId → **唯一认领该 kind 的档**（`:92-93` 只在 `kindTabs.length === 1` 时生效，germany/synastry 这类 12/6 档共享宿主 kind 绝不乱猜）→ 上次记忆（`design/subTabMemory`）→ 首档。
- 渲染层 `web/src/design/components/Tabs.tsx:16-61`：roving tabIndex（选中 0、其余 -1，`:52`）；`:17-42` `handleKeyDown` 支持 ArrowRight/ArrowLeft 环绕、Home/End，`preventDefault` 后 `onChange(next.value)` 并把焦点移到第 nextIndex 个 `[role="tab"]`（`:40-41`）；未匹配的键直接 return（Tab 本身不被劫持）。
- `web/src/pages/technique/TechniquePage.tsx:90` 条容器加 `data-testid="technique-subtabs"`，供测试与后续自动化定位（渲染条件不变，见风险 4）。
- 接线 `web/src/App.tsx`：
  - `:204-215` 派生改为 `activeTabs = workbenchTabs(activeMenu)` + `rememberedSubtabId = recallSubTab(...)` + `activeSubtab = activeSubtabFor(...)`；kindTabs/kindSubtabLabel 保持原义（`:220-221`）。
  - `:1164-1173` `subTabs` 用 `activeTabs`；`activeSubtab={mode === "direction" ? "direction" : activeSubtab?.id}`（星运是 mode 子态，不是 kind，见风险 3）；`onSelectSubtab` 收敛为一行 `openPickerTarget(activeMenu.id, id)`（单一入口，含记忆/页面/星运/排盘，定义在 `:994`）。
  - `:29` import `activeSubtabFor`；`:105` import `resolveHelpKey`（见 ②）。
- 页内条与 ⌘K 选择器（`App.tsx:1490` `onOpenTarget={openPickerTarget}`）现在共用同一解析，不再各写一份。

### 8 个菜单 / 59 档实测（`TECHNIQUE_MENU` 声明）

| 菜单 id | label | 档数 | 首档 | 宿主 kind | 证据 |
| --- | --- | --- | --- | --- | --- |
| direction | 星运 | 2 | 本命 | astrology | techniqueMenu.ts:45-48 |
| auxchart | 辅盘 | 12 | 量化 | germany | techniqueMenu.ts:60-73 |
| relativechart | 合盘 | 6 | 比较盘 | synastry | techniqueMenu.ts:81-88 |
| shusuan | 数算 | 9 | 邵子 | shusuan | techniqueMenu.ts:96-106 |
| mingother | 其他（命） | 3 | 策天飞星 | cetian-yiyu | techniqueMenu.ts:114-118 |
| cnyibu | 其他（卜） | 14 | 宿盘 | jinkou | techniqueMenu.ts:134-151 |
| cntradition | 辅助 | 3 | 八卦类象 | auxiliary-gong12 | techniqueMenu.ts:162-166 |
| zeri | 择日 | 10 | 天星 | zeri | techniqueMenu.ts:177-188 |

合计 8 菜单 / 59 档（`subtabs-strip.test.tsx` 断言菜单集合与档数逐一相等）。

### 测试 `web/tests/subtabs-strip.test.tsx`（151 行，7 例，全绿）

- 8 菜单 id 顺序与档数；direction 两档 label = 本命/星运。
- `activeSubtabFor`：cntradition+auxiliary-gong12→十二串宫；cnyibu+jinkou→金口诀；direction+astrology→本命；auxchart+germany→首档量化（共享 kind 不猜）；tabId harmonic→调波盘；zeri 记忆 ziweizeri；undefined menu→undefined。
- DOM：12 档条渲染、`aria-label="辅盘子技法"`、量化 `aria-selected=true`/`tabindex=0`、调波盘 `tabindex=-1`、点击回调 `onSelectSubtab("harmonic")`；星运两档均可见且星运选中（回归项）；单档/空档不渲染。
- 键盘：ArrowRight/ArrowLeft/Home/End 回调与 `document.activeElement` 焦点断言；Tab 键不触发回调。

## ② 帮助：契约 40 kind 全覆盖

### 实测数字（`web/tests/help-coverage.test.ts` 运行时从 Rust 源码取真值）

- Rust 契约 kind：**40**（`rust/horosa-contract/src/lib.rs:257-303` `static CATALOG`，`:307-309` `pub fn catalog()`）。
- 30 条菜单可达 kind：**27**（`menu.kind ∪ subtabs[].kind`）。
- 契约 − 菜单可达 = **13**，与 `web/src/design/kindEntry.ts:26-44` 逐项相等（见 ③）。
- 手册注册表 `HELP_DOC_BY_KEY`：**65** 键 = 契约 40 + 本仓扩展/伪 kind 22 + 页面键 3（ai/astrodata/xuanshi）。
- 契约 40 的缺失集合：**0**，`HELP_UNMAPPED_KINDS` 为空数组（`web/src/renderers/help/helpRegistry.ts:156`）。

### 修前缺口

- cnyibu 三个子页 kind `guice`（皇极轨策）/`xiaoliuren`（小六壬）/`feigong`（飞宫小奇门）（`techniqueMenu.ts:146-149`）在 `HELP_DOC_BY_KEY` 里没有条目 → 点帮助落「该技法暂无操作手册」空态。

### 修法

- `helpRegistry.ts:120-122` 三 kind 都映射 `CnyibuHelpDoc`（同一族手册），并在 `:117-119` 注释说明它们在 `TECHNIQUE_METADATA` 里暂无条目。
- `helpRegistry.ts:156` 新增 `export const HELP_UNMAPPED_KINDS: readonly string[] = []`：未映射 kind 的**显式白名单**，测试要求差集等于它且它为空——新增契约 kind 漏登记会直接红，不再静默 null。
- `helpRegistry.ts:166-170` `TITLE_FALLBACKS`（guice/xiaoliuren/feigong → 中文名）+ `:181-187` `getHelpTitle` 回落顺序 `PAGE_LABELS → TITLE_FALLBACKS → key`（无 metadata 的 kind 不再拿英文 kind 当标题）。
- 新文件 `web/src/renderers/help/helpKeys.ts`（23 行）：`HELP_PAGE_KEYS = ["ai","astrodata","xuanshi"]`、`isHelpPageKey`、`resolveHelpKey(page, kind)`（页面键优先，AI/数据库/玄学史页的 kind 是残留值）。独立成小文件是为了 `App.tsx` 不静态 import `helpRegistry`（那里静态引入全部手册组件，会破坏 HelpSheet 的 lazy 分包）。`App.tsx:1477` 改为 `kind={resolveHelpKey(page, kind)}`。

### 测试

- 新 `web/tests/help-coverage.test.ts`（69 行，8 例）：契约长度为 40；每个契约 kind `getHelpDoc` 非 null；缺失集合 === `HELP_UNMAPPED_KINDS`（且为空）;菜单可达 kind 全部有手册；guice/xiaoliuren/feigong 标题≠kind 且含中文；`HELP_PAGE_KEYS` 三项；`resolveHelpKey("ai","astrology") === "ai"`；未知 key 仍返回 null（不伪造）。
- 真值读取：新 `web/tests/helpers/contractCatalog.ts`（45 行）从 cwd 向上找仓库根后直接读 `rust/horosa-contract/src/lib.rs`，正则取 `static CATALOG` 与 `pub fn catalog()` 之间全部 `module("<kind>"`；不在 web 侧另存清单。
- 既有 `web/tests/help-manuals.test.tsx`：`TITLE_BY_KEY` 补 guice/xiaoliuren/feigong → 「其他术数 · 操作手册」（`:97-161` 该表须与注册表键集合完全相等），16 例全绿。

## ③ IA 双入口收敛（`domainRegistry.ts:100-119` 移动 cluster 与 30 菜单）

### 取证

- 导航活入口只有两个，且都落到 `App.tsx:492 autoStartTechnique`：`TechniquePicker`（`App.tsx:1490` onOpenTarget）与 `MobileTechniquesPage`（`App.tsx:1308-1310` onSelectTechnique）。
- `web/src/components/AppHeader.tsx` 是死代码：grep `AppHeader` 只命中自身 `:7,:49,:75,:192`，零 import；其 `ModuleSelector` 唯一渲染点 `AppHeader.tsx:121` 随之永不渲染 → 桌面「kind 直选」入口实际已死，不构成第三套入口。
- `domainRegistry` 的消费者全是展示/取数：`MobileDashboardPortal.tsx:3-7`、`MobileTechniquesPage.tsx:3-7`、`ModuleSelector.tsx:12`、`ModuleOptions.tsx:2`、`techniqueThemes.ts:1`、`helpRegistry.ts:13`（均只用 `METAPHYSICAL_REALMS/TECHNIQUE_METADATA/getRealmForModule`）；`SubCluster.kinds` 本身没有导航消费者。

### 方案与理由

- 真值单一化：**30 条菜单 → 子页签 → kind** 是唯一导航链；cluster 只做分组展示（`domainRegistry.ts:4-13` 新增视图层契约注释、`:19` 字段行内注释「视图分组用的 kind 列表；不是入口清单」）。
- 不把导航塞进 cluster：cluster 的用途是 realm 页分组与图标主题（`techniqueThemes.ts:1` `getRealmForModule`），且 `auxiliary-*` 3 个伪 kind 与移动端 28 个星运 tab key 都不在 metadata 里；若让 cluster 承担入口，就必须维护「kind → 菜单」反向表，等于第二套真值。
- 契约差集显式化：新 `web/src/design/kindEntry.ts`（49 行）登记 13 个「无菜单主页」的契约 kind 及真实入口——7 个星运技法在星运板（`directionConstants.ts:14-43` 的 tab，App kind 状态里不出现 tab key）、4 个辅盘/关系盘 variant（`techniqueMenu.ts:65-67、83`）、analysis 走 kind 直选目录、nongli 走黄历快捷入口（`MobileDashboardPortal.tsx:282、514`）。`MENU_UNREACHABLE_KIND_SET` 供测试做对称差。
- 已知视图漂移：`auxiliary-gong12/pithy/guasym` 在 cluster 里出现但 metadata 侧有、cluster 声明缺失，属历史分组遗留，由 `ia-convergence.test.ts:15` 的 `CLUSTER_VIEW_DRIFT` 白名单锁定，不再扩散。

### 测试 `web/tests/ia-convergence.test.ts`（81 行，7 例）

- 契约 40 − 菜单可达 27 === 13 条白名单（逐项）；白名单 kind 都在 `COMPLETE_MODULE_DIRECTORY`（不是死 kind）；菜单可达与白名单无交集；`TECHNIQUE_MENU` 长 30。
- `domainRegistry` 导出的键里不得匹配 `navigate|open|start|goto|launch`（模块级断言：不导出入口）。
- 每个 cluster 的 `kinds ⊆ metadata 派生子集 ∪ 漂移`，且反向不漏列；cluster 出现的 kind 都在 metadata ∪ 漂移内。

## 验证实测（本机 Windows，2026-10-23）

- `cd web && npx tsc --noEmit` → `EXIT:0`（日志 `C:/Users/mi/AppData/Local/Temp/tsc-e5.log`，后台 job `bash-69814e1735c149f6`）。
- 定向新测试：`npx vitest run tests/subtabs-strip.test.tsx tests/help-coverage.test.ts tests/ia-convergence.test.ts` → `Test Files 3 passed (3)` / `Tests 22 passed (22)`；`npx vitest run tests/help-manuals.test.tsx` → 16 passed。
- 回归批次（13 文件）：`tests/design-workbench.test.tsx`、`tests/technique-metadata-coverage.test.ts`、`tests/new-techniques-routing.test.tsx`、`tests/help-manuals.test.tsx`、`tests/help-entry-wired.test.tsx`、`tests/design-shell.test.tsx`、`tests/design-routes.test.ts`、`tests/app.test.tsx`、`tests/subtabs-strip.test.tsx`、`tests/help-coverage.test.ts`、`tests/ia-convergence.test.ts`、`tests/topbar-actions.test.tsx`、`tests/topbar-residual.test.tsx` → `Test Files 13 passed (13)` / `Tests 112 passed (112)`。
- 追加 `npx vitest run tests/subtab-memory.test.ts` → 10 passed。

## 遗留 / 风险

1. **cnyibu 三个 kind 缺 metadata**：`guice/xiaoliuren/feigong` 在 `TECHNIQUE_METADATA` 无条目（helpRegistry.ts:117-119 注释），选择器图标/主题/`getHelpTitle` 只能走 fallback。建议后续在 domainRegistry 补 3 条 metadata（本轮未扩白名单）。
2. **共享宿主 kind 的深链定位缺口**：germany（12 档）/synastry（6 档）所有档同 kind，`activeSubtabFor` 的 kind 认领只在唯一时生效（workbench.ts:92-93），只带 kind 的深链/保存命盘只能落首档，要精确定位须带 `subtab` 参数。属设计取舍（不猜）。
3. **direction 激活是双源**：`mode` state 定义在 `App.tsx:292`，晚于 `:204-215` 的派生，所以星运激活只能写在 JSX props（`:1167`）。若未来把 mode 提到派生之前，可统一进 `activeSubtabFor`。
4. **条只在多档显示**：`TechniquePage.tsx:89` 仍是 `subTabs.length > 1`，将来若出现单档工作台不会显示条（当前 8 菜单最少 2 档，无实际影响）。
5. **测试依赖 cwd**：`contractCatalog.ts:12-24` 从 `process.cwd()` 向上找 `rust/horosa-contract/src/lib.rs`，必须从 `web/` 运行 vitest（`npm test` 已固定，CI 若改 cwd 会红并给明确报错）。
6. **3 条视图漂移仍在**：`domainRegistry.ts:11-12` 注释与 `ia-convergence.test.ts:15` 白名单兜住 `auxiliary-*`，属历史分组，彻底一致需改 cluster 声明（会动 realm 页展示，未在本轮做）。
7. **死代码未清理**：`web/src/components/AppHeader.tsx`（含 ModuleSelector）零引用（证据见 ③），本轮按红线未删；删它属独立清理，建议 lead 单独排期。
8. **`App.tsx` 单文件 1532 行**：`menuId/subtabId/kind/mode` 四个状态 + subTabMemory 共同决定当前工作台（`:202-221`、`:994`、`:1266-1294`），本轮已把解析收敛到 `activeSubtabFor`/`openPickerTarget`，但未做状态机重构。

### 本轮改动文件

- 改：`web/src/design/workbench.ts`、`web/src/design/components/Tabs.tsx`、`web/src/pages/technique/TechniquePage.tsx`、`web/src/App.tsx`、`web/src/renderers/help/helpRegistry.ts`、`web/src/domainRegistry.ts`（仅注释）、`web/tests/help-manuals.test.tsx`（+3 标题 fixture）。
- 新增：`web/src/design/kindEntry.ts`、`web/src/renderers/help/helpKeys.ts`、`web/tests/helpers/contractCatalog.ts`、`web/tests/help-coverage.test.ts`、`web/tests/subtabs-strip.test.tsx`、`web/tests/ia-convergence.test.ts`。
- 未提交：工作树同时含队友改动（backend/renderers 等），提交请按文件清单挑拣，勿整仓 add。
