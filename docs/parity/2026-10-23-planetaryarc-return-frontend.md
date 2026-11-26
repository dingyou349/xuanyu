# 行星弧 / 太阳月亮返照：前端适配契约层新回包（task-110）

日期：2026-10-23 · 范围：web/src/direction、web/src/platform/mundane、web/src/ai/original/astro、web/tests

## 一、契约层的变化（金标 rust/server-rs/tests/endpoints/predict-native.json.gz）
- planetary_arc 成功体键：`date, arcSource, chart, natalChart, lots`；`chart={objects, aspects}`，`chart.aspects=[{directId, objects:[{natalId, aspect, delta}]}]`；本命盘在 `natalChart.chart={hsys,houses,objects,...}` 且**不含阿拉伯点**；`lots` 顶层 33 项。
- solar_lunar_return 成功体键：`date, pos, chart, dirParams, lots, dirChart`，月返可能有 `secLuneReturn`；`dirChart.chart` 即完整返照盘（objects 含 Asc/MC），宫头只在其中；旧键 `jd/residual/natalLongitude/returnLongitude/returnParams/secondReturn` 已全部消失。
- 参考：`rust/horosa-contract/src/astro_predictive.rs:568-631`（arc_snapshot）、`:725-787`（returns）。

## 二、改动清单
- `web/src/direction/AstroPlanetaryArcNativePanel.tsx`
  - 类型对齐新回包：`ArcResponse{date,arcSource,chart:{objects,aspects},natalChart:{chart:{houses,objects}},lots}`（:16-21）。
  - `wrapSigned`（:22）+ `arcCalc`（:83-91）：统一旋转 = 同 id 弧源 `chart.objects.lon − natalChart.chart.objects.lon`，任一缺失/非有限返回 null；**不再读取 rotation/ natalArcLon / progressedArcLon / target**。
  - 渲染：本命/推运黄经与「统一旋转 ±X（弧差 Y）」（:145-151），缺失时显示「无法还原统一旋转角（不填常数）」（:150）；宫头表用 `natalChart.chart.houses` 并标「本命宫头黄经」（:94, :164-170）；阿拉伯点本命黄经按同 id 回查 `natalChart.chart.objects`，查不到显示 —（:174-181）；相位表由 `chart.aspects.flatMap` 摊平（:99-100）。
- `web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx`
  - 删除 `calculateChartNative` 二次重排；`ReturnSide/OriginalReturn` 新类型（:13-25）；`wheelOfReturnSide` 直接取 `dirChart.chart/lots` 喂轮盘（:72-77）。
  - 校验改为「`date` 可正则+可 Date.parse」且「`dirChart.chart.objects` 非空」，否则抛「返照端点未返回可解析的返照时刻与真实返照星盘」（:138-147）。
  - 精确返照行显示 `dirParams.date/time`、`dirParams.zone||returnZone`、`pos.lat/lon` 与 dirChart 星体数（:252-260）；banner 去掉求根残差承诺（:185）；第二返照页签仅当 `type==="lunar" && secLuneReturn`（:265-266, :291-294）。
- `web/src/direction/AstroReturnTimelineOriginalPanel.tsx`
  - `OriginalReturn` 新形状（:23-31）；`ascendantOf` 取 `dirChart.chart.objects[Asc].lon`（:32-37）；每年两次 `ask()` 校验 date 可解析 + dirChart 有星体，失败抛「第 N 年太阳/月亮返照未返回可验证的返照时刻与真实返照星盘」（:82-96）；行数据 `String(res.date)` + ascendantOf（:99-105）。
- `web/src/platform/mundane/nativeRequest.ts`
  - 新增 `returnMomentOf`（date 拆 date/time，优先 dirParams，:135-145）与 `returnAscOf`（dirChart Asc.lon，:146-151）；`fetchReturns` 不再给 jd/returnParams，`solarAsc` 由 Asc 反推星座/宫内度（:153-175）。消费方 `web/src/renderers/mundane/MundanePanel.tsx:649-651` 键名不变（solarReturn.datetime / solarAsc.sign·signlon / lunarReturn.datetime），未受影响。
- `web/src/ai/original/astro/minorSnapshotPersist.ts`：`planetaryArcResultOf` 先验 `native.chart.objects`，aspects 取 `chart.aspects`（旧形状回落顶层 aspects），houses 取 `chart.houses`（回落 `natalChart.chart.houses`）（:47-66）。

## 三、测试
- 六个套件 58 例全绿：`direction-original-three-panels`（行星弧 4 例 + 界/推运等共 21 例）、`direction-solar-lunar-return-original`（11 例）、`direction-return-original-double-wheel`、`direction-return-original-aspects-lots`、`direction-return-timeline-original`、`ai-snapshot-registry`。
- fixture 全部改新形状：弧 mock 给 `natalChart.chart={houses,objects}`（three-panels :51-59, :287-293）；返照 mock 统一走 `contractReturn()` 给 `{date,pos,chart,dirParams,lots,dirChart}`，月返第二盘用 `secLuneReturn`（solar-lunar :25 起）；时间轴 mock `side(year,monthDay,ascLon)`（timeline :23-31）。坏回包用例覆盖「时刻缺失/不可解析/无 dirChart/objects 空」四种（solar-lunar :164-174）与「只有 date 没有 dirChart」（timeline :76-91），均断言新错误文案且不渲染星体表。
- `cd web && npx tsc --noEmit` → EXIT:0（后台 job bash-bf91b8948f3440c4）。
- `cd web && npx vitest run` → **535 文件 / 4686 例全通过**（446.8s）。首轮同命令在与他人构建并行时出过 1 例失败 + 7 条 `[vitest-worker]: Timeout calling "onTaskUpdate"`（高负载 worker 超时），复跑全绿，非本次改动引入。
- `node scripts/audit/renderer-dod.mjs --check` → `CHECK OK: 8 门全通过，看板未漂移（138 行）`。

## 四、风险 / 缺口（带证据）
1. `minorSnapshotPersist.ts:1` 标志是 `// @ts-nocheck`，快照归一逻辑（:47-66）不受 tsc 保护，字段漂移只能靠 AI 快照测试发现。
2. 行星弧轮盘 `wheelData` 喂的是 `chart.objects + natalChart.chart.houses`（:97-98），契约层未给宫头黄道内度，轮盘宫位线与推运宫位语义需 renderer 侧确认（结果面板内部属 task-89 范围）。
3. `fetchReturns` 仍只返回 1 行（startYear 单年，nativeRequest.ts:167-173），原版 /astroextra/returns 多行语义靠 MundanePanel 循环调用，未在本任务扩范围。
4. 弧/返照黄经完全依赖契约层 `lon`，缺字段只显示 —；若后端将来省略 `natalChart.chart.objects`，面板会整体降级为「无法还原统一旋转角」而不再有请求失败提示（:150, :141）。
5. 本任务不含 `AstroTrueSolarArcTransitPanel.tsx`/`panelAdapters.ts`（task-109 写域，工作树中另有他人未提交改动）。
