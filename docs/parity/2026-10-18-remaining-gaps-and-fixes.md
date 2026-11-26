# 2026-10-18 · 与星阙端剩余移植缺口 + 本轮修复实录

> 基线：`master` @ `fb2c687`（2026-10-18 17:53）+ 本工作区未提交改动
> 参考端（星阙 / Horosa Windows 工作站）：`Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b.../astrostudyui/src`（前端）+ `astrostudysrv`（Java 211 路由）+ `astropy`（Python 核心）
> 判定口径沿用 `2026-10-17-parity-recheck-all-menus.md`：
> **完整**=算法真实+参数可设+UI 可触达+结果渲染；**部分**=缺其中一环；**缺失**=零实现；**死入口**=UI 在而引擎 fail-closed；**孤儿**=引擎/数据在而 UI 未接。

---

## 0. 结论摘要

1. **整菜单级「零实现」已为 0。** 30 个原版菜单（27 一级 + 书籍阅读/直播/管理工具）在移动端都有落点与真实入口。
2. **剩余缺口集中在三种形态**（不是「没有算法」，而是最后一公里）：
   - **死交互**：UI 在、点击无效果（本轮修掉占星技法轨 7/11 个伪 pill）；
   - **页签/分段退化**：原版 5–16 页签内容被压成单列长卷（六爻/太乙/三式/3D 星盘/黄历/占星）；
   - **最后一公里数据源**：条文库、服务端目录、AI 快照未注册导致面板显示「未取数」。
3. **Rust 侧没有「未移植的整块算法」**：124 个模块、161 个生产 `.rs` 中零模块级孤儿；真正的缺口是 **33 条端点零调用** 与 **18 个 kind 建不出盘**（死入口）。
4. **本轮修复**：移动端整页横向溢出从 9 处（含 `#ai` 整页塌陷、`#profile` 页签 195px 越界）降到 **0 处**（360/390/430 全路由 + 768 平板）；触控目标从 175 个 <32px 降到个位数；占星死交互、chart3d 真交点、能力自述造假、塔罗/太乙孤儿、六爻页签等按批次收口。明细见 §2。
5. **仍然不能做本地化的部分需要后端或产品决策**：管理工具 5 子面板、直播推流、服务端书库/TTS、AI 平台服务商、支付渠道；已在 §5 单列，不算「移植缺口」。
6. **文档台账已重建**：本轮三份审计替代了 `migration-coverage.md` / `2026-10-12-technique-coverage.md` 的过期结论。

---

## 1. 方法与证据

| 产出 | 说明 |
|---|---|
| `docs/parity/2026-10-18-frontend-interaction-gaps.md` | 30 菜单 × 逐页签/交互对照，含原版页签真值表（附录 A） |
| `docs/parity/2026-10-18-native-gap-inventory.md` | 7 个 Tauri 命令 / 93 条命名端点台账、四类缺口、能力表一致性、Top 12 |
| `docs/parity/2026-10-18-mobile-layout-defects.md` | 5 视口 × 全路由量测，14 条缺陷（P0×2/P1×5/P2×4 + 3 条已修） |
| `scripts/audit/ui-probe.mjs` / `sweep.mjs` | 零依赖 headless-Chrome 探针：溢出/触控/fixed 条/流程截图；`force-offline.js` 可在无后端时驱动本地引擎出真盘 |
| `scripts/audit/README.md` | 回归方法与基线命令 |

判定只以「两端源码 + 可运行测试/量测」为据；文档自述不作证据。

---

## 2. 本轮已修复

### 2.1 移动端适配（布局/触控/安全区）

| # | 缺陷（修复前实测） | 根因 | 处置 | 验证 |
|---|---|---|---|---|
| L1 | 门户整页横向溢出 **72px**（390 视口 `scrollWidth 462`） | `.mobile-realms-sticky-navbar` 4 个境界页签 + 「全部」不换行、不滚动，把页面撑宽 | 容器自身横滑 + `max-width:100%`，「全部」sticky 右定 | sweep 360/390/430 `realOverflow 0/30` |
| L2 | 顶栏登录/主题胶囊被 `overflow:hidden` 裁掉（整页 549 > 视口 366），登录不可点 | 顶栏 3 个子项最小宽度合计 517px | 手机端两行：行1 品牌+账号，行2 技法条横滑；主题切换移入「我的 · 界面外观风格」（同一组件，功能未删） | 顶栏 `scrollWidth == clientWidth`，登录可点 |
| L3 | `#ai` 整页内容 **489px**（视口 390），右侧 1/4 不可见不可点 | 列向 flex 沿用桌面 `align-items:start`，子项按 max-content 排布 | `≤900` 断点补 `align-items:stretch` + `.ai-chat-stage{width:100%;min-width:0}` | sweep `#ai` 三视口 0 越界 |
| L4 | `#profile`/`#history` 页签右溢 **195px**，「名人数据库」不可见 | `.profile-tab-switcher` 无 `flex-wrap`，4 项 `flex:1 1 50%` 仍 nowrap | 窄屏换行 + 等分（`flex:1 1 40%`） | 四枚页签全部可见可点 |
| L5 | 技法库 realm 页签 54×106 **竖排文字** | TSX 用 `.realm-tab-pill`，CSS 只定义了 `.mobile-realm-tab`（类名错配→默认按钮样式被压窄） | 补齐 `.realm-tab-pill` 全套样式 + 条带横滑 | 截图对照 |
| L6 | 二级工作台顶栏 366×102，帮助按钮 **51×84 竖长**、档案胶囊高 24 | 五个元素未定义尺寸/换行，CJK 可断行 | 允许换行 + 帮助/档案胶囊 ≥32px；≤420px 只留「？」与头像（aria-label 保留全称） | 顶栏单行 ~72，按钮全 ≥32 |
| L7 | 底部 dock 「书籍阅读」被省略号截断 | 8 项均分后仅 ~41px | 底栏用 2 字简称（书库/数据/玄学），桌面侧栏仍显示全称（同一 DOM 双 span，CSS 断点切换） | 360/390 截图 |
| L8 | 触控目标 <32px 共 **175 个**（xuanshi 75 / direction 56 / chart-input 12 / ai 10 …） | 密集 chip/pill 只有 padding | 对测量到的密集控件统一 `min-height:32px`（不动罗盘/九宫/万年历数据格） | direction 56→**0**、xuanshi 75→**8**、profile 14→**2** |
| L9 | safe-area 全线失效（`env()` 恒 0） | `index.html` 缺 `viewport-fit=cover` | 补 viewport 元信息 | 真机待验（模拟器 `env()` 仍 0） |
| L10 | `#techniques` 滚到底被 dock 遮 64px；`#techniques` 点卡片不跳转 | 页面 padding 未避让 dock；`onSelectTechnique` 只改 kind 不切页 | 底部留 96px+safe-area；点选后先 `push(chart/input)` 再触发计算（失败反馈可见） | 截图 + 代码 |
| L11 | 430px 场景卡双列按钮文字被切；步骤条第三枚被裁 | 双列卡宽不足；步骤条横滑无提示 | ≤480 场景卡单列；步骤条换行（隐藏箭头） | 430 截图 |
| L12 | 塔罗详情抽屉 `100vw` 含滚动条宽度，桌面横溢 | `100vw` | 改 `100%` | 桌面探针 |

配套：新增 `web/src/styles/layout/mobile-shell.css` 作为**最后加载的移动端适配层**（所有窄屏覆盖集中一处，便于审查与回滚），并在 `web/src/styles/index.css` 末尾导入。

### 2.2 功能/交互批次

**① 能力表单一真值（防造假闸门，收益最大的一处结构性修复）**
- 新建 `web/src/platform/nativeCapabilities.ts`（纯数据、零 import）作为前端唯一真值表；Rust 侧 `lib.rs:157` 同构表驱动 `allowedcharts`（`:240`）与 `get_backend_info().kindCapabilities`（`:599`）。
- `NATIVE_PANEL_KINDS`、`OFFLINE_PORTED_KINDS`、目录 `coverage` 全部改为**派生**；5 个虚标 `complete-core` 的 kind 降级为 `partial-core` 并补真实边界；删掉「前端声称已移植 guazhan/taiyi/liureng-gods 而 Rust 无实现」的虚假声明（改为「客户端 TS 引擎能力」并如实标注）。
- 新增 `web/tests/native-capability-consistency.test.ts`（27 例）：Rust⇄前端逐行一致、**非空 endpoint 必须在 lib.rs 真有分支**、建盘白名单 11、离线表派生、D4 反向锁死。`cargo test --lib capability_registry` 6 例。
- 死入口：仅打通**真正能自算**的 `shusuan`/`tieban`；`fendjing/beiji/nanji/chunzi` 依 `ShuSuanBoard.tsx:24-27` 的 `SCHOOL_UNAVAILABLE_REASON`（原版 kinastro 服务）保持显式拒绝并补真实 `coverageNote`——**不为了「打通」而造假**。
- 孤儿端点：10 个塔罗细粒度端点登记为 internal（`lib.rs:217` + `get_backend_info().internalEndpoints` + 分支注释），并加「web/src 零消费者」测试；删除 `pythonBackendHub` 的 `universalPost`/`setGlobalBackendMode`/`serviceHandlers` 死扇出（161 行重写为能力登记），`allowedcharts` 原生失败直接抛错、不回落到离线表。

**② 占星工作台「技法秒切轨」死交互**
- `AstroResultStudio.tsx`：11 个 pill 全部真切换（transit→`AstroTrueSolarArcTransitPanel`、solararc→同面板 `solar_arc`、progression→`SecondaryProgressionPanel`、日月返照→`AstroSolarLunarReturnOriginalPanel`、小限→`AstroProfectionOriginalPanel`，法达/派生/古典/合盘沿用既有），非本命态卸载本命三栏舞台。
- 时间步进：5 个「面板驱动时间」技法改为 `aria-disabled` + 按钮 disabled + 可见说明（`role="note"`），**删除** transit 步进静默重排本命盘的链路；真实推进由面板内原生目标日期控件完成（各面板已有金标）。
- 底坞「本命」硬编码 active 改为真实 `aria-pressed`；移动端三分段/星曜条只在本命态渲染。
- 测试：`astro-result-studio-technique-rail.test.tsx` 16 例 + 更新 `aizhanxing-ux-features.test.tsx` 5 例（原断言锁定了 bug 行为，已按新契约改为 `not.toHaveBeenCalled()` + 断言禁用说明）。

**③ chart3d 南北交点真值（天文馆）**
- Rust：`chart3d_state.rs` 新增真交点/平交点两种口径（`SE_TRUE_NODE`/`SE_MEAN_NODE`），南北两体、逐体 `nodeType/nodeSource/distDefined/distNote`，`options.includeNodes`（默认 true）/`options.nodeType`（只接受 true|mean，其它显式报错）；**复用同一 EphemerisSession**，未触发星历会话锁重入。
- 金标 8 例全绿：互差 180°（1e-9）、确定性（整包 JSON 相等）、`includeNodes=false` 不出现、非法 nodeType 报错；并用月球 ±h 密切轨道**独立推导**升交点交叉验证（四种步长残差 <0.001°）。
- **口径澄清**：原版后端 bodies 的 `North Node` 实为**平交点**（与原版录制值逐位一致，1e-9），真交点同刻差 1.2°。因此默认输出真交点并逐体标注；需要与原版逐位对齐时用 `nodeType:"mean"`。
- 前端：`planetariumState.ts` 三态（ready/unlabeled/missing）+ `PlanetariumLayersPanel` 真实黄经/互差/口径渲染 + AI 快照同步；新增 `planetarium-nodes.test.tsx` 7 例（含「平交点不得写成真交点」防造假断言）。

**④ 前端本地化接线**
- `location/acgevent` 世运事件查询块（严格校验 kind/date/time/jd，`{err:'not found'}` 与失败都显式提示、绝不显示日期）；测试 5 例。
- 骰子/天象盘：天象盘改走原生 `calculate_chart(astrology)` 真算并严格结构校验；**骰子盘保持未取数**（原版 `getDiceChart` 整盘重定位本机无等价引擎，按红线不做近似）；测试 7 例。
- 巴比伦恒星黄道盘：改走原生 `zodiacal:1 + aldebaran_15tau`，**去掉 publicApi 离线夹具兜底**，口径闸读 Rust 真实字段位，不符即丢弃；测试 5 例。
- 印占卜卦：`prashna/segment|judge|timing` + `india/tajaka` 年度卡接线，输入全部来自原生返回，`available:false` 三处显式文案；测试 11 例（含入参逐值断言）。
- 合计 4 文件 / 60 例全绿。

**⑤ 六爻/太乙/元数据/帮助**
- 六爻：右栏六页签（概览/装卦/断诀/占类/参考/卦辞，与原版同名同序）+「参考」九表接入此前零引用的 `liuyaoReference.js` +「卦辞」读随包原版卦库（本/互/之三页，失败显式「经文未取数」）；测试 10 例（含逐字比对磁盘原文）。
- 太乙：`TaiYiSourceDerivedPanel` 首次真实上界面（数据只送本盘已有字段，非原生端 fail-closed）；删除死壳 `TaiYiBoard.tsx` 与 import/export（其字段与工作台重复、`hostGuestRule` 全仓零生产者）。
- 辅助三技法（十二串宫/八字规则/八卦类象）补 `TECHNIQUE_METADATA`，不再被兜底进「命」境界；新增「元数据覆盖」测试 9 例。
- 帮助文档：六爻/太乙/AI 三份按移动端实际 UI 重写，未实现项统一标注「（原版，本版未接入）」；新增「帮助声明的页签名 == 面板实际 tablist」测试 7 例。
- 3D 星盘：信息/相位/行星/希腊点/显示 五页签（原版 key=1..5），行星卡读真实黄经/黄纬/距离/速度/逆行，交点 `distDefined:false` 不把 0 当真值；相位/希腊点因 chart3d 不回传 aspects/lots 而显式未取数（若调用方带真值则照实渲染）；「显示」页签开关与画布共用同一 state、真实生效。

**⑥ 本批代码量**：`git diff --stat` 约 50 文件 / +4000 行（含 14 个新增测试文件），无任何源码删除覆盖（唯一整文件删除是太乙死壳，已配套 import/export 清理与回归测试）。

**⑦ 校正的记录**：2026-10-17 复核表称「ACG 世运事件已原生取数」「铁板框架已接线」，经本轮复核：前者此前前端 0 调用（本轮才接线），后者框架在但 kind 建不出盘（本轮仅 `shusuan`/`tieban` 可自算，四派仍显式拒绝）。

### 2.3 页签/数据源补齐批次（黄历/三式/占星/分至/天文馆）

**黄历（`CalendarAlmanacBoard.tsx`）**：接入此前零引用的 `tongshuSchools.js`——流派下拉 = `TONGSHU_SCHOOLS` 五派逐字，参数控件按 `schoolNeeds()` 显隐（用事六类 / 用事类 / 仙命生年 60 甲子，复用 `fengshuiData.GANZHI_60` 同源），设置按 `getTongshuOptionsKey` 持久化；补「农历」视图（原版第一页签，复用既有 `monthCalendar` 真历法，可点日跳转）；五派真实结果块（董公金神七煞/三吉星/三煞方、奇门十二时辰表、三垣十六吉曜高亮、乌兔值星、玄空十二时辰+四时辰详断）。测试 12 例；同域既有 10 文件 44 例回归全绿（`tongshuSchools.js` 一字未改，仍过 sha256 金标）。

**三式合一（`SanShiUnitedPanel.tsx`）**：补「用神 / 化解 / 紫微四化」三张独立卡——按 `SANSHI_PROMOTED_SECTIONS` 从合参快照取原版段正文；缺段按缺哪件输入如实说明（紫微四化需紫微盘参与合参，`platform/sanshi/compute.ts:298` 仍 `ziweiSihua: null` → 显式未取数，登记为剩余 S~M 项）。测试 6 例 + 既有三式 6 例与逐字 parity 全绿。

**占星 InfoDeck**：补「解读」页签——只渲染 `ai/snapshotRegistry` 已注册的真实快照素材（**不生成任何文本**），空态显式「尚未生成解读」+ 跳 `#ai`；补「批注」页签——`AstroNotePanel` 新增 `mode="memo"`，字段 `record.memos[chart.kind]`，与 `notes` 互不覆写（测试锁定），缺省行为不变。测试 9 例；受影响 astro 系 10 文件 69 例回归全绿。原「恰好 7 页签」的陈旧断言改为按页签名断言（原版 10 TabPane vs 本仓 9 页签，笔记由结果区承担）。

**分至 3D 盘（`FenZhiJieQiBoard.tsx`）**：实测更正——分至端点 `fenzhi_swiss_chart.rs` 本就回传 `result.bodies/orbits`（自带金标测试在保契约），空盘真正原因是前端只透传 result、缺 `center/jd/source`。修法：优先用端点已有真值（不重复请求），仅在旧原生二进制无 bodies 时用该节气真实交节时刻调 `chart3d` 兜底（按交节时刻 memo，只打 1 次）；`aspects` 由端点 `normalAsp` 只改名不增删；无真值显式「三维场景未取数…不以节气盘黄经自造坐标」。测试 5 例。

**天文馆北斗七星（task-12）**：`chart3d_state.rs` 新增 `BEIDOU_STARS`（原版 `flatlib const.py:375-383 LIST_BEIDOU` 同序七星，中文名/拜耳名/星等取原版常量）+ `options.includeBeidou` → 复用同一 EphemerisSession 调 `swe_fixstar_ut`（黄道+赤道双口径）→ `beidou` 段自报 `source/coordinate/starList/nameSource/magSource`；**明确 `magSource: 原版 flatlib 固定星表常量（非星历求值）`**，只有 lon/lat/ra/decl 是星历真值。金标：七星与原版录制值逐位一致（1e-9）+ 确定性 + 两两不同整度区间（最小间隔 0.588°）+ `includeBeidou:false`/日心 fail-closed。前端独立 fail-closed（不拖累 bodies/交点）+ 面板真实连线 + 快照/天象提示同步；11 个 planetarium 文件 93 例全绿。**未动 lib.rs/tests.rs**（chart3d 分支原样回传 `compute()` 结果，`beidou` 随信封自动回传）。

**3D 星盘交点投影修正**：`SpaceChart.tsx` 新增 `isNodeLike()`/`radialRatio()`——`nodeType`/`distDefined:false`/`id` 以 Node 结尾的天体投影半径固定为最外层天球半径（SVG 与 three.js 同一判定），真实 `dist` 文本原样保留；测试 10 例。

### 2.4 本轮验证与遗留

- **提交**：`b1f6eb5 feat(parity): 全菜单交互收口 + 移动端适配层（2026-10-18 批次）`（88 文件 / +12,045 行；仅源码、测试、`scripts/audit` 与 `index.html`；`docs/**` 按仓库 `.gitignore` 惯例只留本地）。
- **web 全量（最终树）**：`1017 套件 / 3499 用例，3497 通过`。2 个失败为满载资源竞争导致：
  - `acg-panel.test.tsx`、`archive-ui.test.tsx`（该文件 44 例串行需 ~90s，满载易触发超时）——**单文件串行 3/3 全绿**。
- **web 全量（提交前一轮，20:53）**：392 套件 / 3494 用例、3493 通过，唯一失败是七政任务改文件期间的中间态（其后单跑 3/3 绿）。
- `tsc --noEmit` → **0 错误**（提交前复跑）。
- **Rust 定向**：`chart3d` 10 例、`qizheng` 31 例、`capability_registry` 6 例、`planetarium` 相关全绿。
- **Rust 全量**：`620 passed / 23 failed`。失败集中在 `tests::*`（建盘命令/星历参数/印占/八字层）与 `traditional_solar_terms::*`，**本次运行期间同时有第二个全量测试二进制在跑**（同 target 目录的 `horosa_lib-*.exe`，两进程抢星历/文件锁）。逐条 `--exact --test-threads=1` 复跑：**23/23 全部通过**（含 `chart3d_endpoint_returns_real_swiss_ephemeris_envelope`、`concurrent_native_charts_...`、`ephemeris_parity_real_positions_and_house_parameters`、`test_calculate_chart_command` 等），与仓库既有记录一致（「满载 8 线程时 601 passed / 16 failed，全部为星历数据路径瞬时竞态 flake，单跑必过」）。**结论：非本轮回归，属并发满载 flake；Rust 侧以「定向全绿 + 失败项串行复跑通过」作为本批证据，未签「全量一次通过」。**
- 检查过 `git diff -- web/tests`：**没有被削弱的覆盖点**；唯一「能力被移除」的是占星顶部步进对 5 个面板驱动技法的静默重排（已按新契约反转为「不得调用 + 置灰说明」），若将来恢复受控步进需补正面路径用例。
- 既有旧债（非本轮引入）：`web/scratch/*.test.*` 与 `web/src/utils/lunarSolarUtils.test.ts` 为已跟踪调试文件但会被全量收进去跑，建议后续 exclude 或删除。

---

## 3. 剩余功能缺口（去重后）

### 3.1 整块/大件（需要单独批次）

| 域 | 缺口 | 依据 | 量 |
|---|---|---|---|
| 七政 guolao | **step2**：庙旺/化曜/神煞/格局（原版 Java Moira 规则层）仍未移植；step1（真实黄经/黄纬/宿度/宫位/立命）与本批已交付并接进 Moira 面板；端点已回包但面板未渲染的还有：今制/古制双宿度系统、岐度、黄纬、本命十二宫宫头、`tests.rs` 缺端点级测试 | native B7 / T6 / task-10 | M（step2） |
| 骰子盘 | 原版 `/predict/dice` 的 `getDiceChart` 整盘重定位（clone→WHOLE_SIGN 重建→四轴十二宫按 delta 重定位→reinit 重算相位）本机无等价引擎；**天象盘已本地真算，骰子盘保持显式未取数** | task-5 复核 | M–L + 金标 |
| AI 分析 | 原版 6 页签只做 3 个：**资料库 / 模版 / 进阶** 无实现；平台模式已诚实降级为本地规则引擎 | frontend §2.20 / Top4 | M→L |
| AI 快照 | 注册面约 18/94 面板；未注册技法在 AI 上下文里回落静态兜底句 | 批次 3/4 + 本轮复核 | S×N |
| 星阙计算器 `/calc/*`、卦辞/梅易 `/gua/*`、纳音反推、ziwei 流运、chart12/13、bazi 格局 | 原版后端端点在本机无等价物 | native §4 双缺 | S–M 各 |
| 塔罗/印占/分至/六壬 deck/玄学史/数据库 | 逐页签**验收未做**（只在实现层抽检） | frontend §4 | M（研究型） |
| 三式·紫微四化 | 合参缺紫微盘：`platform/sanshi/compute.ts:298` 硬编码 `ziweiSihua: null`，原版 `buildSanShiZiweiSihuaSnapshotLines` 已随包可用 → 排紫微盘后传入即可 | task-9 复核 | S–M |
| 天文馆剩余 | 北极七星（原版 `getBeiJi` 另一图层，可复用 fixstar_ut）、28 宿历元统一、3D 视图 AI 快照；北斗七星本批已完成 | native §6 / task-12 | S–M |

### 3.2 页签/交互形态（「部分」的主要来源）

| 域 | 剩余 | 量 |
|---|---|---|
| 占星 | 「解读」页签（盘内 AI 文本块）、「批注」与「笔记」拆列 | S–M |
| 三式 | 用神 / 化解 / 紫微四化 三段未独立呈现（合参 details 内） | S |
| 黄历 | 「农历」视图不在面板内；通书五派注册表未接线（用事/三垣用事类/仙命年控件缺失） | M |
| 其他卜术 | 皇极轨策 / 小六壬 / 飞宫小奇门 入口藏在折叠 `details`，非原生环境直接拒绝 | M |
| 六壬 | 原版 9 页签压成「右 deck」；神煞表需后端 | M |
| 合盘 | 比较盘未画原版双轮盘；中点/映点表 Rust 已返回未渲染 | M |
| 数算 | 条文层需后端；铁板秘传层如实拒绝 | — （受数据源限制） |
| 推运 | kind 分支与「星运」页两套面板并存（同参数可能两种呈现） | M（归一） |
| 天文馆 | 北斗七星星表无生产者；28 宿历元与 2D 图层一致性待核 | M |
| 分至 | 24 节气 ×（星盘/宿盘/3D 盘）全矩阵未逐项验收 | M |

### 3.3 元数据/文案

- **能力表口径已校正**（`nativeCapabilities.ts`，我复核 fix-native-entry 的自评后修正 4 条）：天文馆端点由 `astro_predictive_native(harmonic)` 改为真实来源 `chart3d`、并删掉「日月行星仍非瑞士星历」的错误表述；风水由「3 派实算/14 派未迁移」改为「16 派随包实算 + 纳气盘/八卦阳宅画布 + 理气工作台，原生侧仅少数端点」；择日补「天星/奇门/黄历/八字/太乙等分册本地起盘」；塔罗改为「原生引擎族 + 6 个 full-report 端点消费，另 10 个 internal」。
- 一致性测试新增的「reason 不得含 TODO/占位/待补」闸门已生效（我第一版修正文案里写了「待补」，被测试拦下，已改为具体缺口描述）——这正是该闸门的价值。
- 部分目录项 `coverageNote` 仍需按能力表派生（本轮已收口 D5 五个虚标 + 四派 kinastro）。
- `docs/parity/2026-10-12-technique-coverage.*`、`migration-coverage.md` 为过期台账，建议以本轮三份报告为准并归档旧文件。
- `pc-parity-matrix.json` 47,059 条锚点 **0 verified**，不能作完成度证据。
- 塔罗 10 个 internal 端点的登记目前只在代码侧（`lib.rs` const + `get_backend_info` 自报 + 测试）；README 说明未补（低优先）。

---

## 4. 布局/适配剩余（本轮量测后）

| ID | 状态 | 说明 |
|---|---|---|
| MOB-01 `#ai` 整页塌陷 | ✅ 已修 | align-items/stretch + chat-stage 宽度 |
| MOB-02 `#profile` 页签越界 | ✅ 已修 | 窄屏换行 |
| MOB-04 safe-area | ✅ 代码就绪 | `viewport-fit=cover`；真机/模拟器待验 |
| MOB-05 dock 文案截断 | ✅ 已修 | 2 字简称 + 桌面全称 |
| MOB-06 触控目标 | ✅ 主体已修 | direction 0 / xuanshi 8 / profile 2 / techniques 3 |
| MOB-07 430 场景卡/步骤条 | ✅ 已修 | 单列 + 换行 |
| MOB-08 二级顶栏 | ✅ 已修 | 单行 ≤72px，按钮 ≥32 |
| MOB-09 技法库点选不跳转 | ✅ 已修 | 先切排盘页再触发计算 |
| MOB-11 底栏遮挡 | ✅ 已修 | 96px + safe-area |
| MOB-13 `100vw` 溢出 | ✅ 已修 | 塔罗抽屉改 `100%` |
| MOB-12 装饰 orb 溢出 | 可接受 | 父级 `overflow:hidden` 兜底 |
| MOB-14 桌面主题胶囊 26px | 低优先 | 鼠标环境，不影响功能 |

仍**未量测**：6 个技法结果页的后半段（表格/长列表）与 iPad 横屏。
已补量测：八字/紫微/六爻/奇门/太乙 结果页（经 `force-offline` 本地引擎出真盘）在 360/390 下无横向越界。
原因：本机后端 `/api/*` 不可用（Java 17 未安装、无 JAR），带后端的技法只能在真机/部署环境复验。

---

## 5. 不能本地化（服务端专有，非移植缺口）

- 管理工具 5 子面板（用户/书籍/日志/统计/深度学习）与 `/bak/*` 备份 —— 需服务端目录与权限。
- 星阙直播：频道/推流地址一律「需后端」，零内置地址（正确）。
- 书籍阅读：服务端书库/上传/TTS；本机书库已走 IndexedDB 离线可用。
- AI 分析：需真实服务商（`chat/completions`）；未配置时显式不可用。
- 支付：微信/支付宝需商户资质与 HTTPS 通知地址。

---

## 6. 下一批建议路线

**P0（收益/成本最高）**
1. 七政本命 step1：`qizheng_natal.rs`（七曜黄经/宿度/宫位，复用既有 ayanamsha 与距星表）+ 金标 → 让七政主面板从「全未取数」变为「主盘真实」。
2. AI 快照覆盖率：按原版 `build*SnapshotText` 逐面板注册（S 级 × N，直接提升 AI 解读质量）。
3. AI 资料库/模版 两块（先本地 storage，上传后置）+ 帮助同步。
4. 推运 kind 双路径归一，消除同参数两套呈现。
5. 占星「解读/批注」+ 三式三段 + 黄历农历/通书（本批已排期项落地）。

**P1**
6. 六爻卦辞经文随包（若原版古籍数据可抽取）；合盘双轮盘；分至 24×3 全矩阵验收。
7. 印占/塔罗/六壬 deck/玄学史/数据库逐页签验收补齐（研究型批次）。
8. 皇极轨策/小六壬/飞宫小奇门 提升为正式技法条目（Entry 可达性）。
9. 北斗星表 + 28 宿历元统一。

**P2**
10. 管理工具/直播按服务端能力接入（依赖部署）。
11. 桌面端主题胶囊触控尺寸、宽表格在窄屏的统一横滑容器。

---

## 7. 未核实项与风险

- 印占逐页签 1:1、塔罗 10 页签逐页渲染、分至 24 节气 ×3 盘、六壬右栏页签覆盖、玄学史/数据库细节：**未逐页核验**（本轮广度优先）。
- 「死入口 18 类」为静态推导（已排除 hash 路由与 `ASTRO_RELATED_KINDS` 旁路），建议真机逐 kind 点「排盘」实录复核。
- `ShuSuanBoard` 对四家无本地算法流派的拒绝路径已核实为显式文案；其余派别的条文层仍需后端。
- 参考端 Python (`astropy`) 侧可能还有 Java Controller 未暴露的端点（本轮只穷举了 211 条 Java 路由）。
- 所有量测基于本机 Chrome（WebView2/Chromium 同源），HarmonyOS ArkWeb 与 iOS WKWebView 的 `100dvh`/`env()` 行为需真机复验。

---

## 8. 2026-10-19 补记：AI 挂载对齐批次（提交 c615d0a）

本批把「AI 挂载所需的技法信息」按星阙原版口径对齐，并交付了 45+ 个技法的真实结果快照生产者：

- **机制对齐**：原版 `aiAnalysisContext.js` 的 102 标签 / 56 命盘类 / 25 事盘类 / 别名与归一函数**逐字移植**为 `web/src/ai/originalTechniqueRegistry.ts`；`moduleAiSnapshot` 语义（模块键/latest-wins/空不覆盖/持久化）落地为 `web/src/ai/techniqueSnapshots.ts`；AI 上下文按原版技法键挂载，未成盘进 `missingTechniques` 并明示「请勿臆测」。
- **逐字移植 + 机检**：移植件统一 `web/src/ai/original/**`（头记来源 sha256），生成器可重放；`check-astro-port-parity.mjs` PASS（10 件逐代码行一致）。
- **逐字节金标**：星运 10 键（yearsystem129/firdaria/planetaryages/profection/solararc/givenyear/solarreturn/lunarreturn/distributions/agepoint）与 election 等，用「原版源码行区间抽取 + esbuild 执行 + 冻结时钟」产出期望值，断言逐字节相等。
- **端到端覆盖（按域）**：占星 astro/harmonic/draconic/relocation；星运 10 键；东方 bazi/ziwei(字段对齐)/indiachart(+current)/qizhengkin；卜术 qimen/taiyi/sixyao/liureng/sanshiunited/tarot/tongshefa/feigong；杂项 election/horary/relative/babylon/otherbu/huangli/tongshu/rizi/fengshui/mundane/jieqi(+4 分至子键)/择日十册。
- **如实未完成**：占星 7 键（primarydirect/prog/…）、星运 2 键（zodialrelease/decennials）、ziwei 逐字版（缺 14 helper）、14 数术键、calendar 月历键（缺字段映射层）；geomancy/germany/huangji 仅 builder（本仓无引擎/真实数据），不以占位文本充数。
- 详情见 `docs/verification/2026-10-19-ai-mount-parity.md`（本地）。
