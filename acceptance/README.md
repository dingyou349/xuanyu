# Horosa Acceptance v1

本目录是 [Horosa 移植验收规范 v1](../docs/HOROSA_PORTING_ACCEPTANCE_SPEC_v1.md) 的可执行配套：

- **inventory/**：行为清单（覆盖分母）。
- **contracts/**：机器可读的行为契约（输入/输出/分支/错误/副作用）。
- **oracle/**：Oracle Pack 规范、录制器、校验器。
- **reports/**：差分报告、[COVERAGE.md](reports/COVERAGE.md)（覆盖明细）与 [GAPS.md](reports/GAPS.md)（未覆盖与例外登记）。

> 本目录不继承既有金标、40 kind、1168 例或任何“完成度”口径。已有产物只能作为参考数据，不能作为验收证据。

## 全技法路线图

- [ROADMAP-ALL-TECHNIQUES.md](ROADMAP-ALL-TECHNIQUES.md)：27 个导航模块 / 26 门主技法 + 60+ 子技法的分阶段验收计划、完成定义与风险。

## 当前状态（2026-10-25 收口）

行为清单 71 份、**1124 项**：**1082 verified / 36 已批准例外 / 0 unverified / 6 not-applicable**。
按规范分母（扣除 N/A）覆盖（verified + excepted）**1118 / 1118 = 100%**。
**67 / 71 门技法纯 verified 100%**，其余 3 门（八字/奇门/六爻）为 verified + 已批准例外；内容页 3 个为 N/A（无确定性计算）。
36 项例外见 [EXCEPTIONS.md](reports/EXCEPTIONS.md)（批准人 user，批准日 2026-10-24，复审 2027-04-24）。
六爻 `zone/lat/lon` 已接真太阳时并以 Java `/nongli/time` 对拍（15/15 PASS），不再属于缺口。

> **模块级审计（2026-10-25 收口）**：[MODULE-COVERAGE.md](reports/MODULE-COVERAGE.md) 按 27 个菜单入口/78 个子项审计，
> **78 / 78 子项已有行为清单（0 缺口）**。其中 3 个内容页面（AI 分析、玄学史、数据库）
> 无确定性计算契约，按 N/A 登记；75 项计算型菜单子项全部 verified/已批准例外。

| 技法 | 行为项 | 当前状态 |
| --- | ---: | --- |
| 八字 bazi | 82 | **70 verified** / 12 已批准例外 |
| 奇门 qimen | 168 | **148 verified** / 19 已批准例外 / 1 N/A |
| 六爻 liuyao | 188 | **181 verified** / 5 已批准例外 / 2 N/A |
| 其余 67 门技法 | 683 | **全部 verified**（含新增 election/zeri/acg/canping/direction/planetarium） |
| 内容页 content-pages | 3 | **N/A**（无确定性计算契约，不计入技法分母） |

完整逐门清单见 [COVERAGE.md](reports/COVERAGE.md)（程序化生成）。

`verified` 只表示已通过当期 Oracle 差分并留下 case/evidence；不代表整个技法在渲染层 100%。

### 已批准例外（36）与剩余项（0）

- **已批准例外 36**（EXC 登记，复审 2027-04-24）：
  UI_RENDER 16（八字 chartStyle/uiMode/春分档、奇门 showPattern/askTopic/dateType/leapMonth）、
  STORAGE 13（事盘/命盘存档、AI 快照落盘、kentang 缓存）、
  CONTRACT_SURFACE 3（BC/10000 年、缺 date 宽松回落、非法 paipan 回落）、
  NONDETERMINISTIC 2（六爻随机起卦）、INFRA 1（引擎不可用）、OTHER 1（六爻快照同构改写）。
- **剩余 0 项**：六爻 `INPUT.ZONE / LAT / LON` 已接线真太阳时（经度时差 + 参考式均时差），并用 Java `/nongli/time` + 原版 `buildTimeGua` 对拍 15/15 PASS。
- **模块级 78 / 78 子项已有清单**：见 [MODULE-COVERAGE.md](reports/MODULE-COVERAGE.md)；3 个内容页面按 N/A 登记，无计算缺口。

### 已冻结的 Oracle Packs（30 个，34,249 case）

| Pack | 来源 | case | 说明 |
| --- | --- | ---: | --- |
| `horosa-win-3.11.3-snapshot-90269b7e` | 原始 Windows 核心快照 90269b7e（Java 19099 / Python 19089） | 315 | 西洋 17 技法 + 中式卜术 18 技法 + bazi/qimen + 分至 + 星运主限 + ACG 落点/世运 |
| `horosa-web-3.11.3-bazi-local-ts` | 原版 Web `baziLunarLocal.js` + `BaZi.js` 快照（esbuild bundle） | 35 | 本地 TS 盘 + 生肖两界 AI 快照，端口 JS 35/35 PASS |
| `horosa-web-3.11.3-qimen-local-ts` | 原版 Web `DunJiaCalc.js` 纯函数 | 134 | 92 选项矩阵（含 fullNameTips/性别）+ 42 数字奇门，TS 端口 parity PASS |
| `horosa-web-3.11.3-liuyao-local-ts` | 原版 Web `liuyaoFacade.js` / `GuaZhanMain.js` / `liuyaoSchools.js` | 2,068 | 分析盘 + 起卦五式（时间/数字/自定义/摇钱/手动）+ 设置持久化，TS 端口 parity PASS |
| `horosa-web-3.11.3-lingqijing-local-js` | 原版 Web `lingqi/*`（esbuild 纯函数） | 125 | 0..4³ 全棋数组合，Rust 125/125 PASS |
| `horosa-web-3.11.3-tarot-local-js` | 原版 Web `tarot/engine`（esbuild） | 213 | 71 阵 × 3 种子，端口 JS 213/213 PASS |
| `horosa-web-3.11.3-fengshui-local-js` | 原版 Web `fengshui` 纯引擎（esbuild） | 560 | 玄空 432 + 八宅 128，端口 JS 560/560 PASS |
| `horosa-web-3.11.3-sanshi-local-js` | 原版 Web `SanShiUnitedMain.js` / `sanshiSnapshotSections.js`（esbuild） | 1,177 | 干支/天将/快照分区 + 六壬天地盘/四课/三传/虚实/旬/外圈，端口 JS 1,177/1,177 PASS |
| `horosa-web-3.11.3-yizhangjing-local-js` | 原版 Web `yizhangjingLocal.js` / `yizhangjingReport.js`（esbuild） | 92 | 一掌经四宫/命宫/人事/九品/大限/小限/流年，源文件逐字节相同，端口 JS 92/92 PASS |
| `horosa-web-3.11.3-xiaochengtu-local-js` | 原版 Web `xiaochengtu/core/*`（esbuild） | 175 | 起卦三式 + 天地盘/正推/旁推/数占/推道/应期/荐宫，端口 JS 175/175 PASS |
| `horosa-web-3.11.3-tongshefa-local-js` | 原版 `TongSheFaMain.js:26-1086`（原版代码执行金标） | 4,353 | 8⁴ 全组合 model/snapshot 摘要 + 256 组全字段/快照全文 + 默认回落，端口 4,353/4,353 PASS |
| `horosa-web-3.11.3-guice-xiaoliuren-local-js` | 原版 `guice/core` + `xiaoliuren/core`（fixture） | 2,699 | 皇极轨策 952 例 + 小六壬 1,745 例 + 2 条 fail-closed，Rust 原生 2,699/2,699 PASS |
| `horosa-web-3.11.3-feigong-local-js` | 原版 `feigong/core`（fixture） | 3,723 | 起局/流年流月/命宫/断法/快照 3,722 例 + 1 条 fail-closed，Rust 原生 3,723/3,723 PASS |
| `horosa-web-3.11.3-cetian-local-js` | 原版 Python 策天源（fixture） | 3,725 | 完整盘 568 + 公历输入 273 + 农历核心 84 + 安星 1,878 + 移语 921 + 1 条 fail-closed，Rust 原生 3,725/3,725 PASS |
| `horosa-web-3.11.3-suzhan-local-js` | 原版 `SuZhanMain.js` 纯函数（fixture） | 949 | 128 组盘面 × 7 函数 + 53 定点工具，端口 JS 949/949 PASS |
| `horosa-web-3.11.3-relative-extra-local-js` | 原版合盘未尽诸法（fixture） | 583 | 影响盘/时空中点/马克斯/关系量化 + 中点/映点/uranianDial，端口 JS 583/583 PASS |
| `horosa-web-3.11.3-shusuan-heluo-zhengchuan-local-js` | 原版河洛/正传（fixture） | 5,317 | 河洛 96 + 正传大定 5,220 + 1 fail-closed，Rust chart-rpc 5,317/5,317 PASS |
| `horosa-web-3.11.3-dice-local-js` | 原版 `DiceMain.js`（fixture） | 171 | 掷骰 128 + 星体/相位/快照 14 + 工具 29，端口 JS 171/171 PASS |
| `horosa-web-3.11.3-babylon-local-js` | 原版 babylon 模块（fixture） | 684 | 单位/历法/微观/数理/天宫图/数据/流派/快照，端口 JS 684/684 PASS |
| `horosa-web-3.11.3-aux-derived-local-js` | 原版 `thirteenthchart.py`（fixture） | 17 | 十三分 8 + 十二分 8 + 1 fail-closed，Rust derived 17/17 PASS |
| `horosa-web-3.11.3-horary-local-js` | 原版 HoraryMain/HoraryJudgment（fixture） | 164 | 12 盘 × 七流派 × 19 问类 159 判定 + 5 叠层，端口 JS 164/164 PASS |
| `horosa-web-3.11.3-bazi-pithy-local-js` | 原版 `helper.twoTextOneLine`（fixture） | 49 | 每行 1/2/3/缺省条数合并，端口 JS 49/49 PASS |
| `horosa-web-3.11.3-mundane-local-js` | 原版世俗占星模块（fixture） | 966 | 入境/规则集/描述/推运/吠陀/大合表/工具，端口 JS 966/966 PASS |
| `horosa-web-3.11.3-guasym-local-js` | 原版 `DoubleMeiyiGuaSym.js` + 随包 JSON（fixture） | 200 | 8×8 爻变 64 + 互卦 64 + 64 卦/8 美易卦哈希，端口 JS 200/200 PASS |
| `horosa-win-3.11.3-gong12-java-source` | 原版 `Gong12Helper.java` 真实 JDK 执行（`gong12-oracle.json`） | 28 | 22 入参 × 四列串宫 + 五张原版表 + 5 条非法入参，Rust 原生 142/142 PASS |
| `horosa-web-3.11.3-election-local-js` | 原版 `ElectionMain/Judgment`（esbuild fixture） | 1,381 | 1,373 例引擎/判定/快照 + 8 张输入盘，端口 JS 逐例 PASS |
| `horosa-web-3.11.3-zeri-local-js` | 原版 `zeri/*` 十技法引擎（esbuild fixture） | 733 | 689 例条件/快照/方案库 + 33 组扫描 + 10 编排，端口 JS 逐例 PASS |
| `horosa-web-3.11.3-acg-local-js` | 原版 ACG JS + Python `ACGraph.py`（fixture） | 480 | 261 JS 函数 + 216 引擎例 + 3 完整盘；Rust Tauri 金标 13/13 PASS |
| `horosa-web-3.11.3-canping-local-js` | 原版 `canpingLocal.js`（fixture） | 114 | 100 本命/大运 + 14 流年，Rust 内联金标 PASS |
| `horosa-web-3.11.3-planetarium-local-js` | 原版天文馆 JS（esbuild fixture） | 3,019 | 2,640 投影 + 377 图层 + 2 资源校验，端口 JS 22/22 PASS |

- `timegan.error` 已对等：Rust `/bazi/direct` 同判并返回错误（`astrostudycn/src/bazi.rs`），Oracle 例 `bazi-error-timegan-error` 差分 PASS。
- 执行报告：[FOUR-SUGGESTIONS-EXECUTION.md](reports/FOUR-SUGGESTIONS-EXECUTION.md)、[WESTERN-PHASE3-PROGRESS.md](reports/WESTERN-PHASE3-PROGRESS.md)
- 输入批次报告：[input-batch-bazi-qimen.md](reports/input-batch-bazi-qimen.md)

### 六爻差分（2026-10-24 收口）

- 原版 `liuyaoFacade.js` vs 当前 TS 端口：分析盘 344/344 parity PASS。
- 起卦五式（时间/数字/自定义/摇钱/手动）用**原版 `GuaZhanMain` 组件方法无头执行**做 Oracle：1,594/1,594 PASS（含动爻三态：显式/附加时辰/仅总和）。
- 设置持久化（`liuyaoSchools` load/persist/round-trip）19/19 PASS。
- 六爻 verified：**178 / 188**；剩余：真太阳时三输入（功能缺口）、AI 快照、事盘/AI 快照持久化、随机起卦。
- Rust `liuyao/pan` 子集：修复八宫表后 248/248 pass；回归测试已加。
- 报告：[LIUYAO-DIFF-START.md](reports/LIUYAO-DIFF-START.md)、`reports/liuyao-cast-modes-diff-*.json`

### 当前差分结论（`horosa-win-3.11.3-snapshot-90269b7e`，222 例）

- Rust：**222 pass / 0 fail / 0 unsupported**（`diff-runner --target-mode rust`）。
- 已消除的契约缺口：Bazi 10 个 option、Qimen 2 个开关、Astrology/Synastry/Composite/Harmonic/Relocation 模块字段。
- 已修复的移植缺陷：`x-lat-90` 农历日差、合盘恒星宿度快照、`timerStar` 行星时路径、`southMonth` 只换月柱、`timegan.error` 对等、奇门天盘中宫分支。
- 覆盖率明细（程序化生成）：[COVERAGE.md](reports/COVERAGE.md)
- 未覆盖项登记（按原因分类，待批例外）：[GAPS.md](reports/GAPS.md)
- P9 例外登记（EXC ID / 理由 / 批准栏）：[EXCEPTIONS.md](reports/EXCEPTIONS.md) · [exceptions.json](reports/exceptions.json)
- 详见 [WESTERN-PHASE3-PROGRESS.md](reports/WESTERN-PHASE3-PROGRESS.md)、[DIVINATION-PHASE4-PROGRESS.md](reports/DIVINATION-PHASE4-PROGRESS.md)。

### 输入覆盖原则

只有**核心真正消费**的输入才录到后端 Oracle；由前端/本地引擎消费的输入改用「原版前端 bundle 对拍」：
- 八字：本地 TS 引擎（`baziLunarLocal.js`）覆盖 fenye/cang/school/晚子/南半球/闰日；生肖两界与 AI 快照由 `BaZi.js` 快照构建器对拍。
- 奇门：`DunJiaCalc.js` 纯函数覆盖 92 组选项（含 fullNameTips/性别/zone/lat/lon）；dateType/leapMonth 的农历输入转换尚未接线（见 GAPS）。
- 六爻：起卦五式与设置持久化均由原版组件/模块无头执行对拍；zone/lat/lon 的真太阳时尚未接线（见 GAPS）。
- 三式合一：`SanShiUnitedMain.js` 纯函数与构盘全量对拍。

## 快速开始

```bash
# 1. 生成/刷新行为清单（新增技法或选项后重跑）
node acceptance/inventory/tools/build-seed.mjs
node acceptance/inventory/tools/validate-inventory.mjs

# 2. 生成/刷新契约，并与现有 Rust/TS 类型做差异
node acceptance/contracts/tools/build-contracts.mjs
node acceptance/contracts/tools/validate-contracts.mjs
node acceptance/contracts/tools/compare-types.mjs

# 3. Oracle 工具自测
node acceptance/oracle/tools/selftest.mjs

# 4. 初始化真实 Oracle Pack（示例；实际使用前先冻结版本/环境）
node acceptance/oracle/tools/init-pack.mjs \
  --pack acceptance/oracle/packs/horosa-win-3.11.x \
  --id horosa-win-3.11.x-runtime-xxxx \
  --product 3.11.x --runtime <runtimeFingerprint> \
  --ephemeris-version <ver>

# 5. 录一条真实端点响应
node acceptance/oracle/tools/record-case.mjs \
  --pack acceptance/oracle/packs/horosa-win-3.11.x \
  --behavior HB.DESTINY.BAZI.INPUT.DATE --case bazi-b01 \
  --url http://127.0.0.1:8088/chart --method POST \
  --headers '{"Content-Type":"application/json"}' \
  --body '{"date":"1990-01-01","time":"12:00:00","zone":"+08:00","lat":"39n54","lon":"116e24"}'

# 6. 校验 Pack
node acceptance/oracle/tools/verify-pack.mjs --pack acceptance/oracle/packs/horosa-win-3.11.x

# 7. 本批 INPUT 批量录制 + 合并报告
node acceptance/oracle/tools/record-input-batch.mjs \
  --pack acceptance/oracle/packs/horosa-win-3.11.3-snapshot-90269b7e \
  --core-private .data/core-private.json
node acceptance/oracle/tools/summarize-input-batch.mjs \
  --pack acceptance/oracle/packs/horosa-win-3.11.3-snapshot-90269b7e
```

## 设计边界

- **Oracle 是唯一真值**：以星阙原端在冻结环境中的实际运行结果为准。
- **行为清单是唯一分母**：`100% = verified + approved exceptions = 全部行为项`。
- **精度按字段分级**：C0–C6；结构零容忍，数值按字段容差。
- **默认复刻参考行为**：包括参考侧的 bug、截断、哈希顺序；修正模式必须独立、默认关闭。
- **一技法一生产实现**：Rust/TS/旧 BFF 不得同时对外给出两个结果。
- **重构不改行为**：先写特征测试，再切换实现。

## 目录

```
acceptance/
├── inventory/          # 行为清单 + 校验器
├── contracts/          # 契约 + 类型差异
├── oracle/             # Pack 规范/录制器/校验器/示例
└── reports/            # 差分报告（待生成）
```
