# 2026-10-19 AI 分析「技法挂载」与星阙端对齐报告

> 目标：把 AI 分析挂载所需的技法信息（技法键目录 + 每种技法的真实结果快照 + 未成盘语义）
> 与星阙 PC 端 `utils/aiAnalysisContext.js` / `utils/moduleAiSnapshot.js` 的机制对齐。
> 本文件为本地文件（`/docs/` 按仓库 .gitignore 不入库），可与代码、提交 `c615d0a` 一起复核。

## 1. 对齐后的机制（与原版逐条对应）

| 原版机制 | 本仓实现 | 证据 |
|---|---|---|
| `ANALYSIS_TECHNIQUE_LABELS`（102 键中文名） | `web/src/ai/originalTechniqueRegistry.ts`（逐字提取，源文件 sha256 记头部） | `scripts/extract-ai-technique-registry.mjs` + `tests/ai-original-technique-registry.test.ts`（5 例） |
| `ANALYSIS_CHART_TECHNIQUES`(56) / `ANALYSIS_CASE_TECHNIQUES`(25) / `TIME_CASTABLE_DIVINATION` | 同上 | 同上 |
| `normalizeTechniqueKey` / `getTechniqueAliasList`（liuyao→sixyao、dunjia→qimen、locastro/chart13→astrochart_like、calendar→三个子键…） | 同上（逐字） | 别名测试 7 条断言 + 快照仓库别名解析测试 |
| `moduleAiSnapshot.save/load`（模块键、latest-wins、空文本不覆盖、内存+localStorage） | `web/src/ai/techniqueSnapshots.ts` | `tests/ai-technique-snapshot-store.test.ts`（7 例） |
| AI 挂载时按技法键取快照；无快照 = missing | `aiTechniqueContext.ts`：核心键走结构化构建器，其余按原版键/别名读快照；未成盘收集进 `missingTechniques`，摘要明示「请勿臆测」 | `tests/ai-technique-snapshot-prompt.test.ts`（4 例） |
| 技法下拉按原版目录列出 | `SUPPORTED_TECHNIQUES = 核心 19 条 + 原版其余可挂载键`，原版条目显示「已就绪/未成盘」 | `AiTechniqueSelector.tsx` + 头部「原版成盘 M/N」 |

## 2. 逐字移植与「不是自证」的护栏

- 移植件统一放 `web/src/ai/original/{astro,predictive,eastern,mantic,misc}/`，文件头记录**原版相对路径 + sha256 + 行数**。
- 生成器可重放：`scripts/ai-oracle/port-astro-original.mjs`、`port-germany-original.mjs`、`extract-eastern-snapshots.mjs`、`extract-mantic-snapshots.mjs`。
- 机检：`node scripts/ai-oracle/check-astro-port-parity.mjs` → PASS，10 个移植件与原版**逐代码行一致**（1825/131/26/12/239/127/41/61/60/125 行；仅放行登记的 import/rename/shim）。
- 金标：`scripts/ai-oracle/gen-predictive-oracle.mjs` 用「原版源文件 sha256 校验 → 按行区间逐字节抽取 builder / 抽取原版组合逻辑 → esbuild 打包 → node 冻结时钟执行」生成期望值，落 `tests/fixtures/ai-predictive-oracle.json`（10 cases，含 `sources[].sha256/ranges|bodyRange`、`normalizations`、`expectedSha256`）。测试断言**逐字节相等**，不是「看起来像」。
- 归一化全部登记：async 取数层改入参（distributions/agepoint/india 等）、`moment` shim、`memoEnabled` 关闭、`msg` 副本等，逐条写在文件头与 oracle 的 `normalizations`。

## 3. 覆盖率（按域，端到端 = 面板真结果 → 快照落库 → AI 可挂载）

### 3.1 占星 / 星运（task-14 + task-15）
| 键 | 状态 | 面板 |
|---|---|---|
| astro | ✅ 端到端（真实录制金标 14 段） | `AstroInfoDeck.tsx` |
| harmonic / draconic / relocation | ✅ 端到端 | `AstroOriginalDerivedPanel.tsx` |
| germany | 🟡 builder+金标（本仓无真实中点盘结果，未接线） | `ai/original/astro/germanySnapshot.ts` |
| yearsystem129 / firdaria / planetaryages / profection / solararc / givenyear / solarreturn / lunarreturn / distributions / agepoint | ✅ 端到端，**10 键逐字节等于原版输出** | `WesternTimeLordsPanel`、`AstroClassicalDerivedOriginalPanels`、`AstroTrueSolarArcTransitPanel`、`AstroSolarLunarReturnOriginalPanel`、`AstroTermDistributionsPanel`、`AstroAgePointOriginalPanel` |
| hellenastro / dwadasamsa | ⛔ 无数据源（十三分盘整模块未移植；十二分盘无该 method） | — |
| primarydirect / primarydirchart / prog / vedicprog / ephemeris / returntimeline / prenatalsyzygy | ❌ 未开工（来源行号/端点、预定接线文件、估时已登记） | — |
| zodiacalrelease / decennials | ❌ 未开工（ZR 约 400 行 + async 取数改造；decennials 29KB 链） | — |

### 3.2 东方命理 / 数术（task-16）
| 键 | 状态 | 说明 |
|---|---|---|
| bazi | ✅ 端到端 | 原版 `buildBaziSnapshotForParams` 逐字 + `techniqueScope` 槽位；`BaZiResultStudio.tsx` |
| ziwei | ✅ 端到端（**字段对齐版**，非逐字） | 原版依赖 14 个紫微 helper 未移植；本版只用 core result 真实字段（十二宫/星曜/四化/格局），测试逐格核对来源；`ZiWeiStudio.tsx` |
| indiachart / indiachart_current | ✅ 端到端 | 原版未删节：复用西占核心段；`VedicStudio.tsx` |
| qizhengkin | ✅ 端到端 | 原版 `buildKinAstroSnapshotText` 逐字；`QiZhengMoiraPanel.tsx` |
| huangji | 🟡 adapter 就绪，不写键 | 本仓无皇极引擎（目录 fail-closed / Rust 拒绝 / allowedcharts 恒 false），不造假 |
| canping/heluo/zhengchuan/yizhangjing/xianqin/cetian/shaozi/tieban/fendjing/beiji/nanji/chunzi/suzhan/guolao-qizhengkin | ❌ 未开工 | 原版多为后端 `pan.snapshot` 或独立排版函数，需逐键 adapter + panel sections |

### 3.3 卜术（task-17）
| 键 | 状态 |
|---|---|
| qimen / taiyi / sanshiunited / tongshefa | ✅ 端到端（原版逐字端口；正文与端口同字节） |
| sixyao / liureng / tarot | ✅ 端到端（同构改写：原版入参是 GUI state / 8 参对象，本仓为 analysis 结果；测试断言真实字段，注明非逐字） |
| feigong | ✅ 端到端（Rust 侧原版逐字端口，经 `cnyibu/feigong-original-native` 取回） |
| geomancy | 🟡 builder 已逐字提取 + 入参守卫；本仓无地占引擎/面板，不接线 |
| jinkou / lingqi / xiaoliuren / xiaochentu / guice / wuzhao / taixuan / jingjue / shenyishu | ⛔ 无数据源（缺六壬盘对象 / `st` 同构 / 独立面板 / 引擎）；guice 已有 Rust 端口，下一轮约 10 行可接 |

### 3.4 杂项（task-18）
| 键 | 状态 |
|---|---|
| election / horary / relative / babylon / otherbu / huangli / tongshu / rizi | ✅ 端到端（election 与原版 oracle 全文逐字相等；骰子标注不可复算） |
| zeri 十册（tianxing/qimenzeri/huanglizeri/bazizeri/taiyizeri/ziweizeri/liurengzeri/sanshizeri/qizhengzeri/indiazeri） | ✅ 端到端（唯一落库点 `useZeriAiSnapshot` + 标题→键真值表） |
| jieqi + jieqi_current + 四分至子键 | ✅ 端到端（主键/子键接线；`getJieqiFourColumns`/`buildJieQiSuSection`/`paramsToFields` 三件本仓缺，逐段如实标注缺数，不补假值） |
| fengshui | ✅ 端到端（正向 `buildSnapshot` 已随包逐字；shim 真写入才落库） |
| mundane | ✅ 端到端（原版全库无该键生产者，按面板真实文本落库，已记 keys.ts `sourceNote`） |
| calendar（NongLiMain 月历键） | ⏸ 未接线（原版消费后端 `days/dateSelected/yearGua`，本仓数据源字段形状不同，需映射层）；无半接线残留 |

## 4. 验证（本批实跑）

| 检查 | 结果 |
|---|---|
| `cd web && pnpm exec tsc --noEmit` | **0 错误** |
| AI 快照测试（15 文件） | **138 passed**（含逐字节金标、sha256 复算、别名解析、missing 语义、空不覆盖） |
| 逐字移植机检 | `check-astro-port-parity.mjs` **PASS**（10 件逐行一致）；eastern/mantic 提取器均带 sha256 追溯闸门 |
| 面板回归 | 20+ 文件全绿（misc 207 例批量、mantic 89 例批量、面板逐项 5–20 例） |
| web 全量（vitest run） | **1059 文件 / 3609 用例 / 3609 通过 / 0 失败** |

## 5. 如实未完成（下一批候选，按价值排序）

1. **占星 7 键**：primarydirect / primarydirchart / prog / vedicprog / ephemeris / returntimeline / prenatalsyzygy（口径已批：格式层逐字 + 取数层替换；合计约 4–6 h，可拆两人并行）。
2. **星运 2 键**：zodialrelease（~3–4 h）、decennials（~2–3 h）。
3. **ziwei 逐字版**：需移植 `ZWConst`/`ziweiOverlays`/`ZWLuckPanel` 等 14 helper（2–3 h）；当前字段对齐版已可挂载真实数据。
4. **14 数术键**：canping/heluo/zhengchuan/yizhangjing/xianqin/cetian/shaozi/tieban/fendjing/beiji/nanji/chunzi/suzhan/guolao-qizhengkin（逐键提取 + 面板 sections）。
5. **可快速接上的**：guice（Rust 端口已在，约 10 行）、huangji 事盘（eastern `huangjiSnapshot.ts` roots 已修正，待 adapter）、calendar 月历键（字段映射层）。
6. **无数据源，随引擎落地才能挂**：hellenastro / dwadasamsa / jinkou / lingqi / xiaoliuren / xiaochentu / wuzhao / taixuan / jingjue / shenyishu / geomancy / 骰子可复算性。

