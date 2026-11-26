# 2026-10-19 AI 挂载对齐 · 第二批（收口报告）

> 承接 `2026-10-19-ai-mount-parity.md`：上一轮「如实未完成」清单在本批逐项消掉。
> 本文件为本地文件（`/docs/` 按 .gitignore 不入库）。提交：`0ce0f99`、`8aa7e58`。

## 1. 本批消掉的缺口

### 占星族（原「未开工 7 键」+「builder-only」全部收口）
| 键 | 状态 | 面板 |
|---|---|---|
| primarydirect / primarydirchart | ✅ 端到端 | `AstroPrimaryDirectionTable` / `AstroPrimaryDirectedEventPanel` |
| prog / vedicprog | ✅ 端到端（取数层替换） | `AstroSwissOriginalPanels` |
| ephemeris | ✅ 端到端（事件面板补查 transit_window；本机无 eclipses → 正文显式「本机后端未提供（未查询）」+ meta `eclipsesSource:unavailable`，不用空表冒充） | `AstroSwissEventTimelinePanel` |
| returntimeline / prenatalsyzygy | ✅ 端到端 | `AstroReturnTimelineOriginalPanel` / `AstroPredictiveOriginalPanels` |
| balbillus / triplicityrulers / keypoints / lunationphase | ✅ 端到端（原版 utils 整文件逐字，机检 214/247/106/102 行） | `AstroClassicalTimeLordsOriginalPanels` / `AstroClassicalDerivedOriginalPanels` / `AstroLunationPhasePanel` |
| persiandirected | ✅ 端到端 | `AstroPersianOriginalPanel` |
| planetaryarc / jaynesprog / extrareturns | ✅ 端到端（新增只读三体返照面板；缺体 n/3 报错且不覆盖旧快照） | `AstroPlanetaryArcNativePanel` / `AstroDeclinationOriginalPanel` / `AstroExtraReturnsOriginalPanel` |
| germany | 🟡 builder+金标 | 本仓无真实中点盘结果，未接线（不造假） |

### 星运两键
| 键 | 状态 | 关键点 |
|---|---|---|
| zodialrelease | ✅ 端到端 | AstroZR.js 15 段 + 8 helper 逐字；取数改吃原生 `zr-level`；**双源金标**（Python 原版 `zreleasing.py` 产出输入 + 前端原版 builder 产出期望） |
| decennials | ✅ 端到端 | 8 段逐字节 + 原版 decennials 引擎整文件执行；14 case 金标含 timeline probe；meta 8 键对齐原版 `saveAISnapshot` |

### 紫微逐字版
14 个 helper（ZWConst/ZWText/ziweiSchools/ziweiTables/ziweiOptions/ziweiOverlays/ziweiCore/ZiWeiHelper/ZWLuckPanel/ganzhiYearBase/julianDayIndex…）整文件逐字；`ZiWeiStudio` 逐字优先（`verbatim:true`），字段对齐版 fallback（`verbatim:false`）。

### 数术族
- 新接线：shaozi / tieban / canping / heluo / zhengchuan（各校只读模型登记 + 汇总出口）/ suzhan / xianqin / yizhangjing / **wuzhao / taixuan / jingjue / shenyishu**（四家此前「缺面板」，已用 `ModuleResults` 的 sink 接线，真实 fixture 来自真后端 Result）
- calendar 月历键：`nongliSnapshot` 逐字件 + `nongliSnapshotMapping` 纯解码映射层
- 无源如实不写：fendjing / beiji / nanji / chunzi（原版 kinastro 服务未移植）、cetian / guolao（原版无模块快照生产者）、huangji（本仓无皇极引擎，adapter 就绪但不写）

### 卜术补全
- jinkou：逐字 builder + **前端字段映射**（`rows → four symbols`，四象所属/五行文案用原版文档表），映射后关键段全「无」→ 闸门拒绝写入
- lingqi：3 个依赖整文件逐字（101KB 经库/繁简表/起卦切片）
- xiaochengtu / xiaoliuren：逐字 builder + 真实引擎/Rust 分支接线
- guice：Rust 真实返回后落库；geomancy builder 就绪但无引擎（不写）；骰子锁「不可复算」

## 2. 覆盖率（对原版 79 个可挂载键）

| 状态 | 数量 | 说明 |
|---|---|---|
| 端到端（真实结果 → 快照落库 → AI 可挂载） | **67+** | 占星 36 / 星运 10 / 东方 13 / 卜术 17 / 杂项 12（含择日十册 10、黄历三子键、jieqi+current+四分至） |
| builder + 字节级金标（本仓无真实结果源） | 3 | germany（无中点盘）、geomancy（无引擎）、huangji（无皇极引擎） |
| 无数据源 / 无生产者（如实不写） | 6 | hellenastro、dwadasamsa、cetian、guolao、fendjing/beiji/nanji/chunzi（4） |
| 按设计不单写 | 1 | `astrochart_like` 聚合键（由派生盘键聚合） |

机检：79 个键中 **76 个在源码里有生产者入口**（grep 可核），仅 `astrochart_like/hellenastro/dwadasamsa` 无生产者。
注：真实数字以各键台账（`ai/original/{misc,shusuan,eastern}/keys.ts`、`mantic/index.ts`）与面板接线为准；上表按域汇总。

## 3. 反造假纪律（本批强化）

- **QA 独立复核**（`docs/parity/2026-10-19-ai-snapshot-qa-review.md`）：38 处落库点正文第二参数为字面量 = **0**；含「未取数/暂无/示例/占位」正文调用 = **0**；空/缺数据落库 = **0**；写死数值 7 处全部是原版口径文案。
- **金标不自证**：本批新增 `gen-primary-oracle.mjs` / `gen-prog-oracle.mjs` / `gen-decennials-oracle.mjs` / `gen-zr-oracle.mjs` / `gen-minor-oracle.mjs`，全部「sha256 校验 → 从原版源逐字节抽取 / 整文件执行 → esbuild → 冻结时钟」，期望值再带 `expectedSha256` 双保险；`gen-zr-fixtures.py` 直接执行原版 Python `zreleasing.py` 产出输入，与前端 builder 形成**双源互证**。
- 失败即不写的闸门：`mantic/index.ts` 内容闸门、`panelResultSnapshots` 占位句过滤、`extrareturns` 三体齐全才写、`ephemeris` 食相显式标注、`ziwei` 逐字失败回退要标 `verbatim:false`。

## 4. 验证

| 检查 | 结果 |
|---|---|
| `tsc --noEmit` | **0 错误** |
| AI 快照套件 | **28 文件 / 348 用例全绿** |
| 逐字机检 | `check-astro-port-parity.mjs` **PASS**（15 个移植件逐代码行一致） |
| 面板回归 | 每批 40–139 例（direction/shusuan/calendar/guice/dice/mantic 等）全绿 |
| web 全量（vitest run） | **1127 文件 / 3833 用例 / 3833 通过 / 0 失败** |

## 5. 仍如实存在的边界

1. **无数据源**：hellenastro（十三分盘整模块未移植）、dwadasamsa（十二分盘无该 method 真实结果）→ AI 目录保持「未就绪」。
2. **无服务/无生产者**：fendjing/beiji/nanji/chunzi 需原版 kinastro 计算服务；cetian/guolao 原版无模块快照生产者。
3. **builder-only**：germany（本仓量化盘子页无真实中点盘结果）、geomancy（无地占引擎）、huangji（无皇极引擎）——宁可 missing 也不造假。
4. **zr/decennials 选项控件**：原版的面板有基点/AI 模式/层级下拉，本仓按默认 opts 落库；做成可选需补 UI 控件（S）。
5. **Rust 侧可优化**：若 `astro_predictive_native{method:"ephemeris_events"}` 补 `eclipses` 字段，可去掉前端二次 `transit_window` 调用与食相标注包装（一行删除）。
6. **jinkou 剩余段**：原版 `geju/relations/cike/taixuan/phaseTable…` 字段后端未返回 → 正文如实写「无」，不伪造。

