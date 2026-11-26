# 2026-10-18 原生端（Rust / 端点 / 死入口）缺口台账

> 审计员：原生端能力与端点审计（task-2）｜只读审计，除本文件外未改动任何源码｜未执行 git 操作
>
> 基线：当前工作区（含他人未提交 WIP：`web/src/direction/AstroOriginalDerivedPanel.tsx`、
> `web/src/renderers/AuxiliaryChartBoard.tsx`、`web/src/direction/astroDerivedLabOriginal.ts`，本次审计未触碰）
>
> 参考端（只读）：`Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b.../`
> （`astrostudyui` 前端 + `astrostudysrv` Java 后端 + `astropy` Python 核心）
>
> 判定口径沿用 `2026-10-17-parity-recheck-all-menus.md` 的定义，但**本文件只审原生/后端一侧**：
> 孤儿=引擎在而 UI 未接；死入口=UI 在而引擎 fail-closed；双缺=两端都无；零调用=端点存在但前端从不发。
>
> 本文所有行号均为当前工作区的真实行号，可 grep 复核。

---

## 0. 结论摘要

1. **Rust 端没有模块级孤儿引擎。** 124 个 `pub mod` 中，161 个非测试文件里没有一个模块只在测试里被引用
   （唯一例外 `fixtures_engine`——它被编进生产二进制但生产代码零引用，属「潜伏造假面」而非能力）。
   也就是说「有引擎无 UI」在本仓库的真实形态**不是模块级，而是端点级**：引擎被路由接线，但前端零调用。

2. **真正的缺口集中在三处，且都是「前端入口/接线」而非「算法未移植」：**
   - **端点零调用 ≈ 33 条**（约 93 条原生命名端点中的 1/3）。最刺眼的是 `tarot/*` 16 个分支里 10 个零调用、
     `shusuan/heluo-*` 7 个里 5 个零调用、`india/prashna/*` 7 个里 3 个零调用。
   - **死入口 18 类**：`COMPLETE_MODULE_DIRECTORY` 暴露 46 个 kind，而 `calculate_chart` 白名单只有 11 个，
     客户端短路集合（`NATIVE_PANEL_KINDS` 13 + `CLIENT_STANDALONE_MODULES` 21 + `CLIENT_ENGINE_KINDS` 2）
     合起来仍有 18 个 kind 落在两者之间 → 真机点「排盘」必被 fail-closed 拒绝，但 UI 已为它们写好专属面板
     （`ModuleResults.tsx:807/820/635/727/845` 等）。
   - **双缺（两端都无 Rust 等价物）= 6 个技法域**：七政本命（`/qizheng/moira`）、骰子（`/predict/dice`）、
     六爻卦辞/梅易（`/gua/*`）、星阙计算器（`/calc/*`）、纳音/反推八字（`/common/naying`、`/common/inversebazi`）、
     AI 分析 9 端点（`/ai/*`，服务端 LLM 能力，不可本地化）。

3. **能力表三处不一致（可即刻修，工作量 S）：**
   - `chart_rpc("allowedcharts")` 自报 10 个 kind 为 true（`lib.rs:167-170`），但**漏了 `qimen` 之外的
     `guazhan/taiyi/liureng-gods` 三家真正由 TS 本地算的技法**，同时把 `canping/fenzhi/lingqijing/chart3d`
     标 true——与前端离线表 `OFFLINE_PORTED_KINDS`（`offlineCalculationEngine.ts:44`）完全错位。
   - 前端离线表把 `guazhan / taiyi / liureng-gods` 标为 true，而 Rust `compute_traditional`
     （`metaphysics_engine.rs:226-231`）对这三家**没有实现**（只有 qimen/fenzhi/lingqijing/chart3d）→
     在非原生环境这条表等于**虚假能力声明**（虽然 `allowedChartsOffline()` 目前实际未被调用，见 §3.4）。
   - 目录 `coverage` 字段与可达性脱钩：`qizhengkin / germany / analysis / synastry / composite`
     5 个 kind 标 `complete-core`（`completeModuleDirectory.ts:304/382/390/440/464`），
     但它们既不在建盘白名单也不在客户端短路集合里 → 「complete-core 但点不动」。

4. **既有的 `2026-10-17` 复核表在两条上已经不准确**（本文件据代码实证纠正）：
   - 批次 8 行「ACG 落点/世运事件端点…面板点击地图原生取数」：**`/location/acgevent` 前端零调用**
     （`web/src` 全量 grep `acgevent` = 0 命中）；只有 `/location/acgpoint` 真的接了
     （`AcgPanel.tsx:210`）。同批次「本批未做」段落里的说法才是对的。
   - 批次 8 行「铁板页签由「尚未取得」改为真实框架」：框架内容（`ShuSuanBoard`）在，
     但 **kind `tieban` 无法生成盘**（不在白名单、不在短路集合）→ 真机不可达（死入口）。

5. **Rust 端「造假」关键词扫描结果为空**（161 个生产 `.rs` 中 `placeholder|sample|demo|mock|fake|dummy|
   approximat|hardcod|TODO|FIXME` = **0 命中**，`sample` 的少数命中均为星历采样语义）。这是很强的正面证据：
   本仓库的纪律是「宁缺不猜」。真正的造假风险不在 Rust，而在 ① `fixtures_engine.rs` 这颗 dormant 引信、
   ② 前端网页端 `matchFixture` 兜底、③ 上面第 3 条的能力表虚报。

---

## 1. 端点台账

### 1.0 原生命令总表（7 个 Tauri command）

| # | 命令 | 定义 | 前端桥 | 备注 |
|---|---|---|---|---|
| 1 | `xuanshi_rpc(action,payload)` | `lib.rs:139-143` | `tauriBridge.ts:239-244` | 转发 `xuanshi::handle_xuanshi_rpc` |
| 2 | `chart_rpc(action,payload)` | `lib.rs:145-360` | `tauriBridge.ts:249-254` | 19 个 action 字符串 + xuanshi 兜底 |
| 3 | `calculate_chart(kind,name,params)` | `lib.rs:394-429` | `tauriBridge.ts:269-277` | 主建盘口，白名单 11 kind |
| 4 | `astro_predictive_native(method,params)` | `lib.rs:376-392` | `tauriBridge.ts`（`invokeRustBackend`） | 24 个显式 method + 原版兜底 |
| 5 | `pc_operation(request)` | `lib.rs:431-473` | `tauriBridge.ts:282-286` | PC 契约：`astro.chart`、`calendar.jdn-date|num` |
| 6 | `get_backend_info()` | `lib.rs:475-522` | `tauriBridge.ts:226-234` | 自报能力 + `pendingRustTechniques` 15 项 |
| 7 | `universal_backend_rpc(endpoint,payload)` | `lib.rs:524-891` | `tauriBridge.ts:259-264` | 71 个 branch ≈ 74 个端点字符串 |

合计**原生命名端点 ≈ 93 条**（`chart_rpc` 19 + `universal_backend_rpc` 74），另加 5 个专用命令。

### 1.1 状态分布

| 状态 | 条数 | 说明 |
|---|---|---|
| 已接线（前端有真实调用点） | ≈ 57 | 面板/桥直接 `invokeUniversalBackendRpc` / `invokeChartRpc` |
| 零调用（有路由、有金标、无消费者） | **33** | 见 §1.2 明细 |
| 仅测试引用 | 0 | 与「零调用」重叠（金标测试只算验证不算消费） |
| fail-closed（有意拒绝，非缺口） | 见 §4 | 如 `get_backend_info().pendingRustTechniques` 15 项 |
| 造假风险 | 3 处 | 见 §1.3 |

### 1.2 零调用端点明细（33 条，已逐条 grep 复核）

> 复核方法：对端点的**完整字符串**与**唯一识别前缀**双向 grep `web/src`（`*.ts,*.tsx`），
> 并排除动态拼接（`"bazi/flow-"+kind` 这类已确认为已接线）。下表命中数均为 0。

| # | 端点 | Rust 行 | 归属 | 判断 |
|---|---|---|---|---|
| 1 | `tarot/reading-core` | `lib.rs:579` | 塔罗 | 前端只走 6 个 full-report 端点（`starqueNativeContract.ts:128-137`），单卡读取全链未接 |
| 2 | `tarot/spread-draw` | `lib.rs:583` | 塔罗 | 同上 |
| 3 | `tarot/card-meaning` | `lib.rs:574` | 塔罗 | 同上 |
| 4 | `tarot/verdict` | `lib.rs:577` | 塔罗 | 同上（定局页签实际由 full-report 内含） |
| 5 | `tarot/timing` | `lib.rs:567` | 塔罗 | 同上（timing 页签无独立取数） |
| 6 | `tarot/opening-of-key` | `lib.rs:570` | 塔罗 | 「开钥」页签零调用 |
| 7 | `tarot/marseille-pairs` | `lib.rs:563` | 塔罗 | 「对读」页签零调用 |
| 8 | `tarot/oracle36-reading` | `lib.rs:559` | 塔罗 | 仅 full-report 版被用 |
| 9 | `tarot/oracle52-reading` | `lib.rs:555` | 塔罗 | 仅 full-report 版被用 |
| 10 | `tarot/etteilla-reading` | `lib.rs:547` | 塔罗 | 仅 full-report 版被用 |
| 11 | `shusuan/heluo-birth-pillars` | `lib.rs:189` | 河洛 | `HeluoNativePeriodPanel` 只用 `from-birth` / `select-period` |
| 12 | `shusuan/heluo-solar-term` | `lib.rs:202` | 河洛 | 无消费者（judgement 内部会用同模块，但不经端点） |
| 13 | `shusuan/heluo-judgement` | `lib.rs:208` | 河洛 | 判词端点零调用 |
| 14 | `shusuan/heluo-gua-text` | `lib.rs:241` | 河洛 | 卦辞查询零调用 |
| 15 | `shusuan/heluo-natal` | `lib.rs:247` | 河洛 | 完整 natal 端点零调用 |
| 16 | `shusuan/zhengchuan-shaozi-natal` | `lib.rs:268` | 神数正传 | 别名，前端只用 `shusuan/shaozi-natal` |
| 17 | `astro/secondary-source` | `lib.rs:711` | 天文馆 | `planetarium_astrodata_original` 全模块只此一条路由且零调用 |
| 18 | `location/acgevent` | `lib.rs:672-710` | 世运 | **与批次 8 表述矛盾**，详见 §0.4 |
| 19 | `mingother/cetian/natal-core` | `lib.rs:593` | 策天 | `CetianNatalPanel` 只用 `lunar-core`；natal-core 零调用 |
| 20 | `dunjia/native-five-families-from-birth` | `lib.rs:607` | 奇门 | 三条 dunjia 原生族全部零调用 |
| 21 | `dunjia/native-five-families-composed` | `lib.rs:612` | 奇门 | 同上 |
| 22 | `dunjia/native-nine-planes` | `lib.rs:617` | 奇门 | 同上（qimen 实际走 `calculate_chart(kind=qimen)`→`qimen_native_pan::full_birth`） |
| 23 | `qizheng/election/minute-rows` | `lib.rs:717` | 七政择日 | 前端只用 `explain-at`/`scan-partial`/`snapshot` |
| 24 | `qizheng/election/mansion-kernel` | `lib.rs:720` | 七政择日 | 同上 |
| 25 | `qizheng/election/interval-kernel` | `lib.rs:730` | 七政择日 | 同上 |
| 26 | `electionscan/conditiontypes` | `lib.rs:747` | 择日扫描 | 前端用本地 TS 常量（`zeri/index.ts:11` 等 7 文件），端点无人用 |
| 27 | `electionscan/explain` | `lib.rs:751` | 择日扫描 | 单时刻判读端点零调用 |
| 28 | `india/prashna/segment` | `lib.rs:814` | 印占卜卦 | 分段/取用端点零调用 |
| 29 | `india/prashna/judge` | `lib.rs:820` | 印占卜卦 | 判词端点零调用 |
| 30 | `india/prashna/timing` | `lib.rs:826` | 印占卜卦 | 应期窗口端点零调用 |
| 31 | `india/tajaka` | `lib.rs:837` | 印占年盘 | 年度 Tajaka 端点零调用（前端走 `prashna/tajika-page`） |
| 32 | `jdn/date` | `lib.rs:865` | 历法 | 与 `pc/operations(calendar.jdn-date)` 重复，前端用后者 |
| 33 | `jdn/num` | `lib.rs:866` | 历法 | 同上 |

**结构性观察**：零调用不是随机分布，而是「**同一能力有两个入口，前端只接了其中一个**」——
`tarot` 选了 full-report、`heluo` 选了 from-birth/select-period、`jdn` 选了 pc/operations、
`dunjia` 选了 `calculate_chart`。这说明**移植批次是按面板逐个接线，缺少一次「端点 → 消费者」总账**。

### 1.3 造假风险（Rust 侧 3 处，前端侧 1 处）

| # | 位置 | 性质 | 严重度 |
|---|---|---|---|
| R1 | `web/src-tauri/src/fixtures_engine.rs:1-25` | `include_str!("../../pc-contract/fixtures/source-responses.json")` 编进生产 lib，提供 `get_fixtures()` 回放录制响应。**当前生产代码零引用**（全仓 `fixtures_engine::` 仅测试文件 1 处）。属 dormant 引信：任何一次「先让它跑通」的接线都会把夹具当成功值返回 | 高（潜伏） |
| R2 | `web/src/platform/offlineCalculationEngine.ts:15,56-130` | 网页端 `matchFixture("astro.chart", params)` 用同一份 fixture 匹配真实出生数据并返回录制值。**Tauri 路径已由 `api.ts:161-177` 短路到真 Rust，故原生端不受影响**；但它是「fixture 成功」的现成通道，若被原生兜底复用即造假 | 中（隔离良好） |
| R3 | `web/src/platform/offlineCalculationEngine.ts:44` + `:262-267` | `allowedChartsOffline()` 对 `guazhan/taiyi/liureng-gods` 返回 `true`，而 Rust `compute_traditional`（`metaphysics_engine.rs:226-231`）无这三家实现 → **虚假能力声明**（当前因 `allowedChartsOffline` 无调用者而未暴露，见 §3.4） | 中 |
| R4 | `web/src-tauri/src/lib.rs:483-511` | `get_backend_info().capabilities` 里列的是「塔罗/八字/紫微/印占」等**模块名**，不是可核对的能力断言；`pendingRustTechniques`（`:515-520`）列的 15 项与真实实现**不同步**（例：`liuyao` 挂着，但 `guazhan` 已在 TS 本地实现；`tarot` 挂着，但已有 16 个端点） | 低（元信息失真，易误导排期） |

> **正面证据**：生产 Rust 文件中 `placeholder / mock / fake / dummy / hardcode / 示例 / TODO / FIXME` **零命中**；
> 全部原生端点均带显式 availability 旗标（`completeModuleAvailable:false`、`fullReadingAvailable:false`、
> `completeShusuanReportAvailable:false` 等），符合「宁缺不猜」纪律。

---

## 2. 四类缺口清单

### 2.1 孤儿引擎（引擎在，UI/入口未接）

**模块级：0 项。** 逐个 `pub mod` 反查生产引用（排除 `*_test*`、`*_golden*`、`*_parity*`、`*_fixture*`），
无模块落在「仅测试引用」；唯一零生产引用的 `fixtures_engine` 是夹具模块（见 R1），不是能力。

**端点级：33 项**（即 §1.2 全表）。这些是真正的「孤儿」——算法+金标齐全，前端零消费者。

按域聚合后的孤儿端点族：

| 族 | 孤儿数 | 目标文件（现有引擎） | 前端应有位置 | 工作量 |
|---|---|---|---|---|
| 塔罗单卡族 | 10 | `tarot_draw_engine.rs` / `tarot_meaning_engine.rs` / `tarot_verdict_engine.rs` / `tarot_timing_engine.rs` / `tarot_opening_engine.rs` / `tarot_pair_engine.rs` | `renderers/tarot/*`（页签「定局/开钥/对读/牌义」目前由 full-report 内含） | S（删除重复端点）或 M（改成页签按需取数） |
| 河洛族 | 5 | `shusuan_heluo.rs` / `shusuan_heluo_judgement.rs` / `shusuan_heluo_solar_term.rs` | `renderers/shusuan/HeluoNativePeriodPanel.tsx` | M（面板还有 3 个页签没取数） |
| 奇门原生族 | 3 | `qimen_native_birth.rs` / `qimen_native_planes.rs` | `renderers/qimen/*`（现走 `calculate_chart(qimen)` 单口） | S（明示为内部 API）或 M（开放逐层端点） |
| 七政择日内核族 | 3 | `qizheng_election_rows.rs` / `qizheng_election_mansion.rs` / `qizheng_election_interval.rs` | `renderers/qizheng/QiZhengElectionDynamicPanel.tsx` | S |
| 印占卜卦族 | 4 | `india_prashna_rules.rs` / `india_engine.rs`(tajaka) | `renderers/vedic/VedicUnifiedPrashnaPanel.tsx` 三分段 | S |
| 择日扫描 | 2 | `election_scan_engine.rs` | `renderers/zeri/*`（前端已有本地条件表） | S |
| 策天/天文馆/历法 | 4 | `cetian_natal.rs` / `planetarium_astrodata_original.rs` / `calendar_engine.rs` | `CetianNatalPanel` / `PlanetariumMain` / — | S |

### 2.2 死入口（UI 在，引擎 fail-closed）

目录暴露 46 kind（`completeModuleDirectory.ts`），可达性三闸：

- **闸 A**：`calculate_chart` 白名单 = `bazi, ziwei, astrology|natal|pc-astro-natal, india, canping`
  （`lib.rs:399-406`）+ `compute_traditional` 的 `qimen, fenzhi, lingqijing, chart3d`
  （`metaphysics_engine.rs:226-231`）→ **11 个 kind**
- **闸 B**：客户端短路 `isClientComputedKind`（`clientPanels.ts:40-44`，被 `App.tsx:610` 与
  `useTechniqueCalculation.ts:144` 调用）→ `CLIENT_ENGINE_KINDS`（nongli, calendar）
  + `CLIENT_STANDALONE_MODULES` 21 项（`moduleConstants.ts:16-302`）
  + Tauri 下 `NATIVE_PANEL_KINDS` 13 项（`clientPanels.ts:14-31`）
- **闸 C**：每条建盘路径最终都走 `openResult`（`App.tsx:299`；全仓仅 5 个调用点：
  `App.tsx:636/660`、`useTechniqueCalculation.ts:155/177`）→ 无第三方建盘通道

**A∪B 之外的 kind = 真机死入口**。实测 18 个：

| kind | 目录行 | coverage 自称 | `ModuleResults` 是否有专属面板 | 缺什么 |
|---|---|---|---|---|
| `jinkou` 金口诀 | 124 | partial-core | 是（`:635`） | 建盘闸 + 引擎 |
| `wangji` 皇极经世 | 157 | partial-core | 是（`:845`） | 建盘闸 + 引擎 |
| `wuzhao` 五兆 | 167 | partial-core | 是（`:837`） | 建盘闸 + 引擎 |
| `taixuan` 太玄 | 179 | partial-core | 是（`:820`） | 建盘闸 + 引擎 |
| `jingjue` 京房 | 191 | partial-core | 是（`:820`） | 建盘闸 + 引擎 |
| `shenyishu` 神枢 | 203 | partial-core | 是（`:820`） | 建盘闸 + 引擎 |
| `tieban` 铁板 | 221 | partial-core | 是（`:807` ShuSuanBoard） | **仅建盘闸**（框架已本地） |
| `fendjing` 鬼谷分定 | 229 | partial-core | 是（`:807`） | **仅建盘闸** |
| `beiji` 北极神数 | 237 | partial-core | 是（`:807`） | **仅建盘闸** |
| `nanji` 南极神数 | 245 | partial-core | 是（`:807`） | **仅建盘闸** |
| `chunzi` 蠢子数 | 253 | partial-core | 是（`:807`） | **仅建盘闸** |
| `shusuan` 数算总 | 285 | partial-core | 是（`:807`） | **仅建盘闸** |
| `qizhengkin` 七政本命 | 304 | **complete-core** | 是（QiZheng Moira 面板） | 建盘闸 + **Rust 引擎**（真双缺） |
| `geomancy` 风水罗盘 | 312 | partial-core | 是（`:727`） | 引擎 |
| `germany` 德国占星 | 382 | **complete-core** | 是（`:655`） | 建盘闸（`western/derived` 已可算） |
| `analysis` 古典分析 | 390 | **complete-core** | 是 | 引擎（需 `astroextra/analysis` 接线） |
| `synastry` 合盘 | 440 | **complete-core** | 是（`:698`） | 建盘闸（板自算，需两盘） |
| `composite` 组合盘 | 464 | **complete-core** | 是 | 建盘闸（板自算，需两盘） |

> 归类说明：`tieban/fendjing/beiji/nanji/chunzi/shusuan` 6 项的面板（`ShuSuanBoard`）**自身带算法**，
> 缺的只是「允许建空壳盘」这一步，因此是**成本最低的一批**（改 `clientPanels.ts` 一行集合即可，S）。
> `jinkou/wangji/wuzhao/taixuan/jingjue/shenyishu` 6 项的面板依赖结果字段（如 `r.classics`、`r.fullText`），
> 建盘后仍需引擎（M/L）。`synastry/composite/germany` 需两盘或参数形态改造（M）。

### 2.3 双缺（两端都未移植）

对照参考端 Java 控制器（55 个 controller / 211 条路由，见 `astrostudysrv/*/controller/*.java`）
与本机 Rust 端点，**原版有、本机完全无等价物**的技法面：

| # | 原版端点 | Java 位置 | 本机状态 | 可否本地化 | 工作量 |
|---|---|---|---|---|---|
| 1 | `POST /qizheng/moira` | `QizhengMoiraController`（2 路由） | Rust 只有 `qizheng_election_*` / `qizheng_guolao_ancient`；无本命盘、无庙旺/行度/命度 | 可（Swiss 星历 + 原版 py 常量已在 `qizheng_election_mansion.rs` 随包） | **L** |
| 2 | `POST /predict/dice` | `PredictiveController#dice` | 无。`DicePanel.tsx:15` 明写「一律显式需后端」 | **可**：骰子随机已本地（diceCore 128 金标），天象盘=该时刻星盘=现成 `chart3d` | **M** |
| 3 | `GET /gua/desc`、`/gua/meiyi` | `GuaController`（3 路由） | `compute_traditional` 无 `guazhan`；`offlineCalculationEngine.ts:44` 却自称已移植 | 可（卦辞库 + 梅易规则，纯离线） | M |
| 4 | `POST /calc/formula|calculate|azimuth|cotrans` | `CalcController`（5 路由） | 无 | 可（球面三角/方位角，纯算法） | M |
| 5 | `GET /common/naying`、`/common/inversebazi` | `CommController` | Rust 只有 `common/gong12` / `common/gong12gods` | 可（纳音表 60 甲子 + 反推，纯表驱动） | S |
| 6 | `/ziwei/luck`、`/ziwei/rules` | `ZiWeiController` | 只有 `compute_ziwei`（本命）；流运/规则库端点无 | 可 | M |
| 7 | `/chart/chart12`、`/chart/chart13` | `ChartController` | Rust 无 12/13 分度盘端点；十二分度目前靠原版 JS 切片在面板内算 | 部分（12 分可，13 分=希腊整模块未移植，批次 8 已如实说明） | M/L |
| 8 | `/bazi/pattern`、`/bazi/pattern/update`、`/bazi/direct` | `BaZiPatternController`、`PaiBaZiController` | Rust 有 `bazi_analysis`/`bazi_interpretation` 但无对应端点 | 可（已有判据库） | M |
| 9 | `/nongli/time`、`/calendar/month`、`/jieqi/year` | `NongliController`、`CalendarController`、`JieQiController` | 前端纯 TS 历法（lunar-javascript）+ Rust `traditional_solar_terms` | 已由客户端覆盖，端点级不需要 | — |
| 10 | `/liureng/gods`、`/liureng/runyear` | `LiuRengController` | 面板为原版 JS 切片（`LiuRenNativeBoard`），非 Rust | 已覆盖（客户端） | — |
| 11 | `/ai/*`（9 路由）、`/deeplearn/*`、`/statis/*` | `AIAnalysisController` 等 | 无，且**天然不可本地化**（服务端 LLM/训练） | **否** | 不排期 |
| 12 | `/reader/*`（12 路由：书库/TTS/流） | `ReaderController` 等 | 书库=本机 IndexedDB（已离线可用）；服务端书库/上传/TTS `{ok:false,'need-backend'}` | 服务端能力不可本地化 | 不排期 |
| 13 | `/bak/*`（4 路由）+ 管理 5 子面板 | `BackupMgmtController`、`UserMgmtController` | `AdminToolsBoard.tsx:9-16` 显式「未接入」，零伪造行 | 服务端能力 | 不排期 |
| 14 | `/location/acgevent`（Java 有，Rust 也有） | `AcgController` | **Rust 已移植但前端零调用**（§1.2 #18） | 只需接线 | **S** |

> 结论：**「双缺且应当移植」的只有 1~8 共 8 项**；11~13 是服务端专有能力，不属移植缺口，
> 应当在 UI 上保持「需后端」并在能力表中登记为 `server-only`（当前只是散落在文案里）。

### 2.4 端点零调用

见 §1.2 全部 33 条。补充一个**结构性根因**（本次审计新发现）：

`web/src/platform/pythonBackendHub.ts:94-121` 的 `universalPost()` 是「全项目 Python 后端虚拟化」总入口，
内部唯一的 Rust 分发逻辑是 `globalMode === "tauri-rust" && isTauri()` → `invokeUniversalBackendRpc`。
但：

- `universalPost` **全仓零调用**；
- `setGlobalBackendMode`（唯一切换 `globalMode` 的函数）**全仓零调用**，`globalMode` 恒为 `"local-fast"`；
- 因此 `serviceHandlers` 里注册的 `"chart"` / `"allowedcharts"` 两个 handler **永远不可达**，
  连带 `invokeChartRpc(payload.action)`（`:45`）与 `invokeChartRpc("allowedcharts")`（`:59`）**从未执行**；
- 于是 `chart_rpc` 命令在真机上只被 8 个 `renderers/shusuan/*` + `BaZiFlowGodsSection` +
  `baziNativeFlowBridge` 直调，而 `chart_rpc("chart"/"calc")` 这条通用建盘通道是**死代码**
  （真正建盘走 `api.ts` → `calculate_chart`）。

→ 建议：直接删除 `pythonBackendHub.ts`（161 行）或改造为纯能力登记表；`allowedcharts` 的**唯一活路径**
只剩 `api.ts` 不会调用的离线表，这解释了为什么 §3 的三张表能长期各自漂移而没人发现。

---

## 3. 能力表一致性核对（含行号）

### 3.1 三张表

| 表 | 位置 | 覆盖 | 语义 |
|---|---|---|---|
| T1 Rust 自报 | `lib.rs:149-176`（`chart_rpc("allowedcharts")`） | 52 个键 | true 恰好 10 个：`natal/astrology/india/bazi/ziwei/canping/qimen/fenzhi/lingqijing/chart3d`（`:167-170`） |
| T2 前端离线 | `offlineCalculationEngine.ts:44` `OFFLINE_PORTED_KINDS` | 6 个 | `bazi/ziwei/qimen/guazhan/taiyi/liureng-gods` 全 true（`:262-267`） |
| T3 前端原生短路 | `clientPanels.ts:14-31` `NATIVE_PANEL_KINDS` | 13 个 | `heluo/zhengchuan/shaozi/solararc/planetaryarc/solarreturn/lunarreturn/profection/secondary/zodiacalrelease/harmonic/draconic/relocation` |
| （参考）T4 建盘白名单 | `lib.rs:399-406` + `metaphysics_engine.rs:226-231` | 11 个 | T1 的真子集 + `pc-astro-natal` |
| （参考）T5 目录 | `completeModuleDirectory.ts` | 46 kind | 27 `complete-core` / 19 `partial-core` |

### 3.2 不一致（逐条）

| # | 不一致 | 证据 | 影响 |
|---|---|---|---|
| D1 | T1 未包含 T3 的 13 个 kind，但这 13 个**确实由原生端点算**（如 `heluo`→`shusuan/heluo-*`、`solararc`→`astro_predictive_native`） | `lib.rs:167-170` vs `clientPanels.ts:14-31` | 任何按 T1 做入口门禁的代码都会把这些判为不可用；目前靠 `isClientComputedKind` 旁路，属**双轨制** |
| D2 | T1 缺 `pc-astro-natal` 别名（T4 有） | `lib.rs:168` vs `lib.rs:402` | 低（前端不发该 kind） |
| D3 | T2 声明 `guazhan/taiyi/liureng-gods` 可算，但 Rust 无此三家（`compute_traditional` 只有 4 家） | `offlineCalculationEngine.ts:44` vs `metaphysics_engine.rs:228-231` | **虚假能力声明风险**（R3）；实际由 TS 本地算，故真实能力存在、表的口径错 |
| D4 | T2 完全遗漏 `canping/fenzhi/lingqijing/chart3d`（T1 有） | 同上 | 非原生环境会把 4 个真能力误判为不可用 |
| D5 | T5 有 5 个 `complete-core` 却不可达（`qizhengkin/germany/analysis/synastry/composite`） | `completeModuleDirectory.ts:304/382/390/440/464` vs 闸 A/B | **UI 谎报完成度**，用户点进去必失败 |
| D6 | T5 有 13 个 kind 既不在 A 也不在 B（§2.2 全表 18 项减去 5 个 complete-core） | 同上 | 死入口 |
| D7 | `get_backend_info().pendingRustTechniques` 15 项与实现不同步（`liuyao` 已有 `LiuYaoNativeBoard`、`tarot` 已有 16 端点、`fengshui` 已有 `fengshui/three-original-native`、`taiyi` 已有 `TaiYiNativeBoard`） | `lib.rs:515-520` vs `ModuleResults.tsx:771/768/769/634` | 元信息失真，影响排期判断 |

### 3.3 建议的单一真值方案（S，1 处改动）

新增 `web/src/platform/nativeCapabilities.generated.ts`，由 Rust 侧 `get_backend_info()` 输出
（扩展为**按 kind 的机器可读三元组** `{kind, native: 'rust'|'client-ts'|'backend-only'|'none', endpoint?}`），
前端 `clientPanels.isClientComputedKind` / T2 / T5 的 `coverage` **全部读它**，并加一条 vitest
「T1∩T2∩T3 与 T5 的 complete-core 一致」。这样同类漂移下次会被 CI 抓住。

### 3.4 为什么长期没被发现

`allowedcharts` 的两条消费路径（`pythonBackendHub.ts:56-65`、`universalPost → chart handler`）都在
**零调用**的 `universalPost` 扇出之下（§2.4）。也就是说 T1/T2 **今天都没有运行时消费者**——
表再错也不会有人报错，这正是需要一条一致性测试而不是人工核对的原因。

---

## 4. 依赖后端的剩余面（逐条判断可否本地化）

> 口径：只列**当前 UI 明确对用户显示「需后端 / 未取数 / 请使用本机」**的位置。

| # | UI 位置 | 当前文案/行为 | 原版是否依赖后端 | 本机 Rust 是否已有等价引擎 | 判断 |
|---|---|---|---|---|---|
| B1 | `renderers/dice/DicePanel.tsx:15-16,97` | 「骰子盘与天象盘在原版由后端 `/predict/dice` 生成…一律显式需后端」 | 是（后端起盘+随机） | 随机：diceCore 已本地；天象盘：`chart3d` 可算该时刻盘 | **可本地化**（缺 UI 映射，非引擎）→ Top#2 |
| B2 | `renderers/babylon/BabylonPanel.tsx:25-30,65-75` | 「位置类读数留未取数」 | 是（恒星黄道毕宿锚盘） | `astro_engine` 支持 `zodiacal/ayanamsa`，`astroextra_engine` 已出朔望/食 | **可本地化**（接线 + 口径校验）→ Top#3 |
| B3 | `renderers/horary/HoraryPanel.tsx:22-29,89` | 「需要星阙原版排盘结果（`/chart` 的 Result）」 | 是（`/chart` + 后端接纳/互容段） | `/chart` 的等价物= `calculate_chart(astrology)` 已完整；接纳/互容段 Rust 无独立端点 | **半可本地化**：盘面可立即接，接纳互容需补 `western/derived` 或新端点 → Top#5 |
| B4 | `renderers/relative/RelativeComparePanel.tsx:238` | 「两盘出生资料缺失，且当前环境无原生引擎」 | 是（`/modern/relative`） | `astro_original_chartcomp.rs` + `relative_score_auto`（`AstroOriginalSynastryNative.tsx:77`、`RelativeScorePanel.tsx:112` 已在用） | **大部分已本地化**；此文案仅在资料缺失时触发，属**如实**，非缺口 |
| B5 | `renderers/planetarium/PlanetariumLayersPanel.tsx:232` | 「原版 bodies 含南北交点；Rust chart3d 只出日月与行星 → 交点显式未取数」 | 是（后端 bodies 含 Node） | `chart3d_state.rs:17-28` 的 `GEO_BODIES` 实测仅 `Sun..Pluto` 共 10 体（**无 Node、无 Chiron、无 Lilith**）；Swiss 可直接算 True/Mean Node | **可本地化**（Rust 加 2 体 + 金标）→ Top#1 |
| B6 | `platform/planetarium/planetariumState.ts:294` | `beidou: {endpoint:"（原版 getBeiDou；Rust 无生产者）", ok:false}` | 是（后端 `getBeiDou`） | 无；但 28 宿距星表已随包（`astro_original_derived_su28_modes.rs`） | **可本地化**（北斗七星黄经=Swiss 直算）→ M |
| B7 | `renderers/qizheng/QiZhengMoiraPanel.tsx:191-208` | 命度/庙旺/行度/化曜/神煞/格局一律「未取数」 | 是（`/qizheng/moira`） | 无本命引擎（只有 election/guolao） | **真双缺**，工作量 L；可先拆「行星黄经+宿度」两栏（M） |
| B8 | `renderers/admintools/AdminToolsBoard.tsx:9-16,85,129` | 5 子面板 + `/bak/*` 显式「未接入/未取数」 | 是（服务端目录备份/用户/书籍/日志/统计/深度学习） | 无且不应有 | **不可本地化**，保持现状（建议登记 `server-only`） |
| B9 | `moduleConstants.ts` `liveplayer` coverageNote | 频道/推流地址「需后端」，零内置地址 | 是 | 无且不应有 | **不可本地化**，保持现状 |
| B10 | `platform/reader/*` + 批次 8 记载 | 服务端书库/上传/TTS `{ok:false,'need-backend'}` | 是 | 书库已改本机 IndexedDB | **不可本地化**（除 TTS 可考虑系统 TTS） |
| B11 | `components/.../MundanePanel.tsx`（23 处）等 | 世俗相位格局等「需后端」 | 是 | `astroextra/analysis` 已移植且接线 | 应复查：批次 8 已收口，文案可能**残留过时** → Top#8 |

**汇总**：11 处「需后端」位置中，**6 处其实本地可算**（B1/B2/B5/B6 + B3 盘面部分 + B11 残留文案），
4 处是真正的服务端能力（B8/B9/B10 + AI），1 处如实（B4）。

---

## 5. Top 12 可直接开工项

> 排序依据：用户可感知收益 ÷ 工作量。每项给出目标文件、改动要点、验收标准、工作量。

### T1｜chart3d 补南北交点（解 3 处「未取数」）｜**M**
- 目标：`web/src-tauri/src/chart3d_state.rs:17-28`（`GEO_BODIES`，实测仅 `Sun..Pluto` 10 体，
  无 Node/Chiron/Lilith），新增 `NorthNode`/`SouthNode`（或 `GoldenNode`/`TrueNode`）两体；对应金标 `chart3d` 测试。
- 要点：`EphemerisSession` 直取 `SE_TRUE_NODE`/`SE_MEAN_NODE`；不得用平均运动近似冒充真交点，
  两体分别标注 `nodeType`；`includeNodes` 默认 true 与 `includeMoon` 同风格。
- 验收：新增 golden 对照原版（原版 bodies 含 North/South Node）；`PlanetariumLayersPanel.tsx:232`
  改为读真实值，缺值时仍 fail-closed；`cargo test --lib chart3d`。
- 连带：`renderers/planetarium/planetariumState.ts` 与 2D 天图图层。

### T2｜骰子盘 + 天象盘本地化｜**M**
- 目标：`web/src/renderers/dice/DicePanel.tsx:15-16,97`（去掉「需后端」分支）。
- 要点：掷骰已有本地 `diceCore`（128 金标）；天象盘 = 该 `dateStr/timeStr/zone/lon/lat` 的
  `calculate_chart(astrology)` 或 `chart3d` 真实盘 → 组装为原版 dice 盘面结构；缺时刻/地照旧「未取数」。
- 验收：新增 vitest：①无时刻→未取数 ②有完整输入→盘面来自原生 RPC 且字段校验严格 ③任何 RPC 失败→未取数不画近似盘。工作量 M。

### T3｜巴比伦恒星黄道盘本地化｜**S/M**
- 目标：`web/src/renderers/babylon/BabylonPanel.tsx:25-75`。
- 要点：走 `calculate_chart(astrology)` + `zodiacal=sidereal` + 毕宿 anchor（`aldebaran_15tau`），
  校验返回口径字段后才渲染位置读数；口径不符保持「未取数」。
- 验收：vitest 锁「口径字段不匹配→不渲染位置」+「匹配→渲染」。已有 `astroextra` 朔望/食真值可复用。

### T4｜补 NATIVE_PANEL_KINDS：解 6 个零成本死入口｜**S**
- 目标：`web/src/platform/clientPanels.ts:14-31`。
- 要点：加入 `tieban/fendjing/beiji/nanji/chunzi/shusuan`（`ShuSuanBoard` 自带算法，见 `ModuleResults.tsx:807`）。
- 验收：新增 vitest 遍历 6 kind，断言 `isClientComputedKind` 为 true 且 `ModuleResults` 渲出 `ShuSuanBoard`；
  真机点「铁板神数 → 排盘」不再收到 fail-closed 提示。
- 风险：`ShuSuanBoard` 对这三个流派是否有「需结果字段」的分支 → 逐类核实，不能自算的页签保持显式拒绝。

### T5｜其余 6 个死入口（金口诀/皇极/五兆/太玄/京房/神枢）逐个定案｜**M**
- 目标：`renderers/ShuSuanBoard.tsx` 之外，`ModuleResults.tsx:635/820/837/845` 对应 board。
- 要点：先跑通「建盘闸」（空壳盘），再让 board 自身 RPC 取数；board 拿不到结果时显式未取数。
  若某家确认原版就靠后端条文库（金口诀/神枢），则**不要建盘**，改为目录项 `coverageNote` 如实降级。
- 验收：每个 kind 一条 vitest：能自算→真实字段；不能自算→显式「需后端」且不渲假表。

### T6｜七政本命（Moira）分层落地｜**L**（可拆三步）
- 目标：新增 `web/src-tauri/src/qizheng_natal.rs` + `lib.rs` 端点 `qizheng/natal`。
- 要点：分三步交付：①七曜真实黄经/宿度/宫位（复用 `qizheng_election_dynamic` 的 ayanamsha 与
  `qizheng_election_mansion` 的距星表）②庙旺/行度（原版表逐字随包）③化曜/神煞/格局（需条文库，可后置）。
- 验收：每步独立 golden；`QiZhengMoiraPanel.tsx:191-208` 的「未取数」逐项减少，
  未交付项**继续显示未取数**（不得提前显示）。

### T7｜塔罗 10 个孤儿端点：一次性定案｜**S**
- 目标：`lib.rs:555-586` 与 `renderers/tarot/starqueNativeContract.ts:128-137`。
- 要点：二选一——①删除（页签数据已由 full-report 内含）②保留但登记为 internal API，
  并在 `README`/能力表标注「无前端消费者」。**不允许**继续留成「看起来能用」。
- 验收：`grep` 端点 → 有注释说明归属；若删除，`cargo test` 与 web 套件全绿。

### T8｜过时「需后端」文案清账（含 `MundanePanel` 23 处 / 埃及天狼偕日升）｜**S**
- 目标：`web/src/renderers/mundane/*`、`components/moduleForm/moduleConstants.ts` 各 `coverageNote`。
- 要点：批次 8 已交付 `astroextra/analysis`、ACG 三端点、择日七本地分册；逐条把已收口的
  「需后端」改为真实来源说明，仍缺的（印度选举扫描、天星远端）保留。
- 验收：新增 vitest「fail-closed 文案表」快照——文案一旦与 `nativeCapabilities` 表不符即红。

### T9｜`location/acgevent`（世运事件）接线｜**S**
- 目标：`renderers/acg/AcgPanel.tsx`（现只有 `:64` `/location/acg` 与 `:210` `/location/acgpoint`）。
- 要点：新增「世运事件」查询块，调 `invokeUniversalBackendRpc("/location/acgevent", {kind,direction,fromDate,zone})`；
  `{err:'not found'}` 与失败均显式提示，不显示假日期。
- 验收：Rust 侧已有 `acg_endpoint_routing_tests`；补前端 3 例（命中/未命中/非原生）。

### T10｜印占卜卦 3 端点 + `india/tajaka` 接线｜**S**
- 目标：`renderers/vedic/VedicUnifiedPrashnaPanel.tsx`（现只发 `prashna/full`）。
- 要点：三段式（segment 取用 / judge 判词 / timing 应期）分别接 `india/prashna/segment|judge|timing`，
  缺字段未取数；`india/tajaka` 年盘接到年度卡。
- 验收：4 条 vitest（含 `available:false` 分支）。

### T11｜能力表单一真值 + 一致性测试｜**S**
- 目标：`lib.rs:475-522`（`get_backend_info` 扩展为机器可读 kind 表）、`clientPanels.ts`、
  `offlineCalculationEngine.ts:44`、`completeModuleDirectory.ts` coverage 派生。
- 要点：见 §3.3；同时修正 D1~D7（尤其 D3 虚假声明、D5 五个 complete-core）。
- 验收：一条 `native-capability-consistency.test.ts`：T1∩T2∩T3 = T5 的 `complete-core` 集合；
  不一致即失败。**这是防止下一次漂移的关键闸门。**

### T12｜删除 `pythonBackendHub.universalPost` 死扇出｜**S**
- 目标：`web/src/platform/pythonBackendHub.ts:34-121`（161 行整体重写为能力登记）。
- 要点：`universalPost`、`setGlobalBackendMode`、`serviceHandlers` 零调用；删除后
  `pythonBackendHub` 只保留 `getGlobalBackendMode`/`inspectUniversalHub` 或一并删除（先 grep 确认无引用）。
- 验收：`tsc` 0 错误 + web 套件全绿；`allowedcharts` 的唯一活路径改为显式调用并接入 T11 的表。

**备选（超出 12，记录在案）**：北斗 `getBeiDou` 本地化（M）、河洛 5 端点接线（M）、
奇门三原生端点开放（S）、择日扫描 2 端点（S）、`jdn/date|num` 与 `pc/operations` 合并（S）、
`fixtures_engine.rs` 加 `#[cfg(test)]`（S，消除 R1 潜伏引信）。

---

## 6. 方法与不确定性

### 6.1 方法

1. **路由总表提取**：手读 `web/src-tauri/src/lib.rs` 全文 912 行，逐条登记 7 个 Tauri 命令 /
   `chart_rpc` 19 个 action / `universal_backend_rpc` 71 个 branch / `astro_predictive_native` 24 个 method。
2. **前端消费点反查**：对每个端点字符串与其唯一识别前缀，在 `web/src`（`*.ts,*.tsx`）做
   `Select-String -SimpleMatch` 双向 grep；对动态拼接（`"bazi/flow-"+kind`）单独确认已接线。
3. **孤儿反查（模块级）**：解析 lib.rs 的 124 个 `pub mod`，对每个模块统计 `\bmod::` 在
   「非测试文件名」（排除 `*test*|*golden*|*parity*|*fixture*|*oracle*`）中的引用数。
4. **可达性三闸推导**：`calculate_chart` 白名单 ∩ `compute_traditional` ∩ `isClientComputedKind`
   （`App.tsx:610`、`useTechniqueCalculation.ts:144` 两处短路）∩ `openResult` 全仓 5 个调用点。
5. **参考端对照**：解析 `astrostudysrv` 下 55 个 `*Controller.java` 的 `@*Mapping` 共 211 条路由，
   按技法族与本机 Rust 端点对齐。
6. **造假风险扫描**：161 个生产 `.rs` 做关键词扫描（0 命中）+ `fixtures_engine` 生产引用计数；
   前端两处 fixture 通道反向确认是否被原生路径复用。

**未执行**（受时间/纪律限制，如实记录）：未跑 `cargo test`（全量很慢且本次是只读审计，
所有结论均由代码结构推导，非由测试结果推导）；未跑 web 套件；未启动真机。

### 6.2 不确定性（需下一轮实证）

| # | 不确定项 | 影响 | 建议核实方式 |
|---|---|---|---|
| U1 | §2.2 的 18 个死入口是**静态推导**（闸 A∪B 外的 kind + 无第三方建盘通道）。已排除的旁路：`ASTRO_RELATED_KINDS`（`routes/appRoute.ts:56-73`）只被 `SpatioTemporalCard.tsx:457` 用来决定**是否显示分宫制/黄道坐标系高级选项**，不是导航；`#germany` 之类 hash 路由不存在（`APP_PAGES` 只有 11 个页面，`appRoute.ts:10-22`）。若仍存在未被 grep 覆盖的动态建盘（如某 effect 直接 `openResult`），结论需修正 | 高 | 真机逐 kind 点击「排盘」实录 18 条；或临时在 `openResult`（`App.tsx:299`）打点跑一遍目录遍历 |
| U2 | `ShuSuanBoard`（`renderers/ShuSuanBoard.tsx:36-249`）对 `tieban/fendjing/beiji/nanji/chunzi` 是否真的**完全自算**（T4 的前提）。**部分已核实**：`ShuSuanBoard.tsx:23-34` 存在 `SCHOOL_UNAVAILABLE_REASON` 逐派表（如 `tieban:"框架层已本地实算；条文号需后端"`），且 `verifiedSchool` 只对 `canping` 设门槛 → 空壳盘能渲染并给出逐派如实边界 | 中 | 读 `TiebanFrameworkPanel` 与 `ShuSuanCenterBoard` 取参来源；跑一次 `result:{}` 渲染 |
| U3 | B11「过时需后端文案」只抽样了 `MundanePanel` 共 23 处，未逐条溯源 | 中 | 按 `nativeConstants.ts` 的端点映射表逐条核对 |
| U4 | `get_backend_info().pendingRustTechniques` 的「不同步」判断基于 4 个例证（liuyao/tarot/fengshui/taiyi），未穷举 15 项 | 低 | 逐项 grep |
| U5 | 参考端 Python (`astropy`) 侧可能还有 Java 未暴露的端点（本次只对 Java controller 做了穷举） | 中 | 对 `astropy/astrostudy/**/srv*.py` 做同类映射提取 |
| U6 | `chart3d` 天体表**已核实**：`chart3d_state.rs:17-28` 仅 `Sun..Pluto` 10 体，无 Node/Chiron/Lilith（T1 依据）；但 `astro_engine` 的 `objects` 是否含小行星未逐体核对 | 低 | 读 `astro_engine.rs` objects 全表并与 `western_objects.rs` 对照 |

### 6.3 与本轮其他审计的关系

本文件只覆盖**原生/后端一侧**。前端交互对齐、AI 快照注册面、存档链路另有审计员负责；
§5 的 Top 12 已尽量标注「改 Rust」还是「改前端」，以便与前端侧清单去重。
