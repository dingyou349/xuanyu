# 渲染层「未接线」逐处收口（E4a 第三批）

- 任务：task-42 / 2026-10-23。范围 `web/src/renderers/`（本批契约写域），逐处把「未接线」定性为三类结论之一，禁止把该词当最终文案。
- 判定口径（三选一，逐处只能落一类）：
  - **(a) 真接线**：本仓已有后端/原生通道（`web/src/platform/tauriBridge.ts` 的 `isTauri` / `invokeUniversalBackendRpc` / `invokeRustBackend`，或 `web/src/api.ts` 的 `publicApi`），且缺的只是前端入参/分支 → 直接接上，不许再写「未接线」。
  - **(b) 未取数（notFetched）**：本仓无对应端点/引擎输出，但请求语义成立 → 用 `web/src/renderers/degradeCopy.ts` 的 `notFetched(...)` 写明缺哪件输入/哪个端点。
  - **(c) 本版不提供（notProvided）**：参考工程有、本仓无（或参考工程同样无算法）→ 如实写「本版不提供」并给参考侧 `file:line`，禁用 ≠ 未取数。
- 红线遵守：未碰 `web/src/shell/**`、`web/src/App.tsx`、`web/src/design/workbench.ts`、`web/src/pages/**`；未改 `rust/`、`backend/`；未 `git add/commit`；未新增依赖、未新增 fetch 直连、未伪造数据。

## 一、计数前后（口径 `grep -ro '<词>' <路径> | wc -l`）

| 口径 | 改动前 | 改动后 | 说明 |
| --- | --- | --- | --- |
| `web/src/renderers/` 内「未接线」 | 53 处 / 26 文件 | **0 处 / 0 文件** | 本批全部收口（31 处 15 文件在 `renderers/` 内，另 22 处在写域外） |
| `web/src/` 全库「未接线」 | 53 | 22 | 剩余 22 处全在写域外（见 §5） |
| 「未接线」出现文件数 | 26 | 11 | 剩余 11 个文件全部 `web/src/{ai,components,planetarium,platform}/` |
| `未取数` | 1190 | 1190 | 本批只改语义错误的 2 处措辞、未新增未取数出口 |
| `本版不提供` | 0 | 9 | (c) 类新措辞（紫微/铁板/择日/藏山/vedic 页签/刻制两项） |

## 二、(a) 真接线（唯一一处：三式合一「紫微四化」段）

原状：`web/src/renderers/sanshi/SanShiUnitedPanel.tsx:292` 把该段原因写成「未接线」，而 `web/src/platform/sanshi/compute.ts` 里 `ziweiSihua: null` 是硬编码，导致原版合参内核的紫微四化分支永远不触发。

证据链（全部本仓可复算）：
1. 原版内核已支持该段：`web/src/platform/sanshi/sanshiUnitedCore.js:1598-1601`（`if(ziweiSihua && ziweiSihua.chart){ buildSanShiZiweiSihuaSnapshotLines(...); appendSection(lines,'紫微四化',...) }`）。
2. 该段生成器已逐字随包：`web/src/platform/sanshi/sanShiZiWeiSihuaSlice.js:18`（`export function buildSanShiZiweiSihuaSnapshotLines`；sha 见 :1-11）。
3. 本地紫微引擎可离线排盘：`web/src/platform/ziwei/ziweiCalculation.ts:214` `calculateZiweiFull(params)`；大运顺逆依赖性别（`:261-267` `isMale`、`:344` `isClockwise`、`:452-463` `houses[].direction`）。
4. 参考工程同一段：`components/sanshi/SanShiZiWeiSihua.js:51`、`components/sanshi/SanShiUnitedMain.js:1687/:4067`（宿主注入 `ziweiSihua` 快照入参）。

改动：
- `web/src/platform/sanshi/compute.ts:17` 新增 `import { calculateZiweiFull } from "../ziwei/ziweiCalculation";`；`:71` `SanshiComputeParams` 增 `gender?: string`；`:78` 新增 `readSanshiZiweiGender(params)`（先 `params.gender`，再 `params.chart.params.gender`）；`:293-324` 计算块：`calculateZiweiFull({date,time,...gender,lon,lat})` → `ziweiSihua={chart,daxianIdx:0,liunianIdx:0}`；**缺性别时 houses 逐项 `direction: null`（只出生年四化，绝不按默认性别推大运）**；`:328` `unavailable.push("紫微大运/流年四化（缺性别：大运顺逆需性别，已仅出生年四化）")`；`:346` 快照入参补 `ziweiSihua,`；`:368` 返回值补 `ziweiSihua,`。
- `web/src/renderers/sanshi/SanShiUnitedPanel.tsx:437-444`：段已产出但仍缺件时，把 `computed.unavailable` 中含「紫微」的条目原样显示在正文下（`role="status"`），不静默略过；promotedReason 不再拼「未接线」。
- 探针实测（临时测试已删）：`calculateZiweiFull({date:"1990-06-15",time:"10:30:00",gender:"male"}).chart` → `buildSanShiZiweiSihuaSnapshotLines` 输出 `◆ 生年四化（庚）：禄太阳·命；权武曲·兄弟；科太阴·命；忌天同·夫妻` / `◆ 大运四化（6~15　己丑限）` / `◆ 流年四化（1995　乙亥）`。

## 三、逐处处置表（renderers/ 内 31 处 / 15 文件）

| # | 文件:行（改后） | 原状 | 性质 | 处置 | 参考/本仓证据 |
| --- | --- | --- | --- | --- | --- |
| 1 | `renderers/sanshi/SanShiUnitedPanel.tsx:292`→:437 | 紫微四化「未接线」原因串 | (a) | 真接线：本地紫微引擎现排盘，缺性别只出生年四化 | §二 证据链 1-4 |
| 2 | `renderers/shusuan/ShuSuanInfoDeck.tsx:294`注释 / `:362` | 「本门暂无原生大运结果（未接线）」 | (b) | `未取数：本门暂无原生大运结果（后端未提供该门大运端点）` | 仅参评数有 dayun：`shusuan/ShuSuanInfoDeck.tsx:296` 分支；其余门派后端无端点 |
| 3 | `renderers/shusuan/ShuSuanCenterBoard.tsx:33`注释 / `:55` | 「该门派尚未接线 Rust 实算输出」 | (b) | `该门派没有 Rust 实算输出（本仓引擎只提供邵子参评数）：本面板未取数…` | 引擎仅 `canping`：`ShuSuanCenterBoard.tsx:42`（`activeSchool !== "canping"` 即返回态） |
| 4 | `renderers/shusuan/ShuSuanOptionsPanel.tsx:358`注释 / `:359` / `:360` | 明初刻 / 宋九刻选项标「未接线」 | (c) | 标签改「（本版不提供）」，保持 disabled | 参考工程 grep「明初刻/宋九刻」0 命中；本仓 `platform/shusuan` 只登记清八刻/明百刻/十二刻斗宫 |
| 5 | `renderers/shusuan/TiebanFrameworkPanel.tsx:265` | 所选刻制「未接线：框架层仅登记…」 | (c) | `本版不提供（无真实算法）：框架层仅登记清八刻/明百刻/十二刻斗宫` | 同上（无算法可依，`WIRED_KE_SYSTEMS` 见 `:262`） |
| 6 | `renderers/ziwei/ZiWeiSettingsSidebar.tsx:58` | 置灰项提示「未接线 · {text}」 | (c) | `本版不提供 · {text}`（缺输入/引擎不支持统一口径） | 置灰项本身是 `data-nowire` 契约：`web/tests/ziwei-no-dead-switches.test.tsx:484-487` |
| 7 | `renderers/zeri/ZeriBoard.tsx:106` | 「分册面板尚未接线」 | (c) | 「该分册的呈现面板本版未提供」 | 引擎在、面板无：`zeri/ZeriBoard.tsx:107` 指向 `zeriWorkbenches.ts` 注册表 |
| 8 | `renderers/zeri/TianxingZeriPanel.tsx:20`注释 | astroAiSnapshot「未接线」 | (c) | 写明「参考工程有 utils/astroAiSnapshot.js，本仓未随包、无后端能力」 | 参考 `utils/astroAiSnapshot.js`（104843B）+ `components/astro/AstroAgePoint.js:12` 导入；本仓 `platform/zeri/shims/astroAiSnapshot.js:6` 即 fail-closed 桩 |
| 9 | `renderers/vedic/VedicDashaDeck.tsx:556` | 页签标题「未接线与未取数项」 | (c) | 「未取数与本版未提供项」；正文按原样分别说明 | 页内 `:558` 纳迪 150 专名属未取数，其余为已接线页签 |
| 10 | `renderers/qizheng/QiZhengMoiraPanel.tsx:1056` | `SHIHUA_ORDER` 四化「未接线至实盘判定」 | (c) | `本版不做实盘判定（参考工程有 guolao 四化表，本仓无对应后端能力）` | 参考 `components/guolao/guolaoData.js:152` + `GuoLaoChartMain.js:1982/:3739`；本仓 `QizhengMoiraPanel.tsx` 只用 `SHIHUA_ORDER` 做展示（`renderers/qizheng/qizhengConstants.ts:170`） |
| 11 | `renderers/LuoPanDial.tsx:51-52`注释 / `:68`注释 / `:287` / `:288` / `:289`（各含 2 处词） | 简化画布三个盘法按钮「· 未接线」+ 注释 | (c) | 按钮 label 改「（用完整技法页签 / 用引擎工作台 / 用源码工作台）」，title 写「本简化画布不绘制 X；请使用…」 | 简化画布只有「上传底图 + 点击坐标」：`luopan/LuoPanSidebar.tsx:167-169`；真实实现分别在 `LuoPanDial.tsx` 的三/引擎/源码工作台分区 |
| 12 | `renderers/luopan/LuoPanSidebar.tsx:172`注释 / `:174` / `:175-176` / `:178-179`（6 处） | 「未接线能力」分组 + 盘面样式 / 吸附拖拽禁用按钮 | (c) | 分组标题「请在引擎画布使用」；按钮「盘面样式（用引擎画布）」「吸附 / 拖拽标记（用引擎画布）」 | 参考有：`components/fengshui/FengShuiMain.js:370`（盘面样式）、`:791`（吸附 XQToggle）、`components/fengshui/fengshuiEngine.js:1376` `toggleSnap()`；本仓简化画布无拖拽/样式层 |
| 13 | `renderers/luopan/LuoPanToolbar.tsx:20`注释 | 「盘法下拉…并未接线」 | (c) | 改「在简化画布无绘制实现」 | 同 #11 |
| 14 | `renderers/luopan/LuoPanStage.tsx:21`注释 | 「已移除…装饰叠层（未接线）」 | (c) | 改「（简化画布不提供，能力在引擎画布/源码工作台）」 | 同 #12 |
| 15 | `renderers/luopan/LuoPanBottomDock.tsx:13`注释 | 「未接线的旧盘法…」 | (c) | 改「简化画布不提供的旧盘法…」 | 同 #11 |

性质汇总：**(a) 1 处**（#1）、**(b) 4 处**（#2 两处 + #3 两处）、**(c) 26 处**（其余）。

## 四、测试与验证

新增测试：
- `web/tests/sanshi-ziwei-sihua-wiring.test.tsx`（**7 tests**，新文件）：compute 层三行四化真值 / 与独立 `calculateZiweiFull+buildSanShiZiweiSihuaSnapshotLines` 逐字一致 / 缺性别只生年且 `direction===null` + unavailable 原因 / `chart.params.gender` 可取 / 无起局时刻不产段；面板两条：有性别逐字显示三行且无「未取数/未接线」、缺性别显示生年 + 「缺性别」原因。
- `web/tests/renderer-degrade-cleanup.test.ts` 扩到 **16 tests**：新增 5 条防回潮 —— `renderers/` 全目录「未接线」必须为 0；`compute.ts` 无 `ziweiSihua: null` 且含 `calculateZiweiFull(`/`direction: null`；简化画布三个按钮新文案与 `请在引擎画布使用`；铁板/明初刻/宋九刻/本门大运的新措辞；紫微/七政/择日/vedic 的「本版不提供」口径。
- 断言同步（收紧语义、未放宽）：`web/tests/sanshi-promoted-sections.test.tsx:58-66`（原「显式未取数」→ 真实生年行 + 「紫微大运/流年四化（缺性别」）、`fengshui-p4-default-workspace.test.tsx:66/:75`、`shusuan-tieban-ke-system.test.tsx:30/:31/:50/:64`、`qizheng-honesty.test.tsx:113/:248`（后者改为锁定 `择日动星：未取数` + `神煞：未取数`）、`ziwei-no-dead-switches.test.tsx:487/:541`、`vedic-dasha-deck-more-tab.test.tsx:11`。

最终验收（真实输出尾部）：
```
$ cd web && npx vitest run <18 files: sanshi-ziwei-sihua-wiring, sanshi-promoted-sections, renderer-degrade-cleanup, fengshui-p4-default-workspace, fengshui-engine-canvas-ui, luopan-floorplan-honest, shusuan-center-board, shusuan-tieban-ke-system, vedic-dasha-deck-more-tab, qizheng-honesty, qizheng-moira-patterns, ziwei-no-dead-switches, zeri-board, zeri-scan-workbench, zeri-five-panels, new-techniques-routing, module-coverage-honesty, ai-workspace-ui>
 Test Files  18 passed (18)
      Tests  168 passed (168)

$ cd web && npx tsc --noEmit 2>&1 | tail -30; echo TSC_EXIT=${PIPESTATUS[0]}
TSC_EXIT=0
```

## 五、遗留（22 处「未接线」，全部在本批写域外：ai / components / planetarium / platform）

| 位置 | 处数 | 建议性质 | 建议处置 |
| --- | --- | --- | --- |
| `web/src/ai/AiAdvancedPanel.tsx:53`、`:186` | 2 | (c) | 小标题「本版不提供的能力（需原生/后端）」，保留 `UNWIRED_CAPABILITIES` 常量的不可点击语义 |
| `web/src/platform/nativeCapabilities.ts:201`、`:206`、`:207`、`:209` | 4 | (c) | reason 串里「X 未接线」改成「X 本版不提供」，能力表口径与 `renderers/degradeCopy.ts` 对齐 |
| `web/src/platform/zeri/shims/{astroAiSnapshot.js:6,:9}` | 2 | (c) | 参考工程有 `utils/astroAiSnapshot.js`、本仓未随包 → 文案改「本版不提供」 |
| `web/src/platform/zeri/shims/{kentangCache.js:1,:3,:6,:9}`、`{kentangServiceRoot.js:1,:3}`、`{request.js:1,:3}` | 8 | (b)/(c) | 依赖本地 kentang 服务通道：有 `/predict/native` 通道的走 (b)「未取数：需本地服务」，其余 (c) |
| `web/src/platform/zeri/shims/electionScan.js:18` | 1 | (b) | 已是「需后端：…」fail-closed，仅换词为「未取数：需本地计算服务」 |
| `web/src/platform/babylon/index.ts:7` | 1 | (b) | 注释口径（依赖后端 → 未取数），非用户可见文案 |
| `web/src/planetarium/planetariumService.ts:48` | 1 | — | 注释自称「不再写过期表述」，但同句仍含该词；改写注释即可 |
| `web/src/components/moduleForm/completeModuleDirectory.ts:331`、`moduleConstants.ts:96`、`:158` | 3 | (b)/(c) | 菜单 `coverageNote` 里「事盘存档回写/农历月桥/AI 快照未接线」→ 按端点有无分别写「未取数：缺 X 端点」或「本版不提供」 |

后续批次建议顺序：先 `platform/zeri/shims`（8 处，影响择日失败文案，风险低）→ `nativeCapabilities` + `moduleForm`（7 处，菜单口径）→ `ai/AiAdvancedPanel` + 注释类（4 处）。三者均需各自测试锁口（`zeri` shim 失败文案已有 `web/tests/electionscan-shim.test.ts`，可扩展）。

## 六、复跑记录

- 2026-10-23 02:45 首轮：sanshi 两文件 13 tests 绿（先修 1 红：`chart.params.gender` 用例需真 chart，改用 oracle `charts["rel0-ts"]`）。
- 02:47 受影响批次 7 文件 62 tests 绿；02:48 扩面 8 文件 70 tests 绿。
- 02:49 `npx tsc --noEmit` exit 0（后台 job `bash-046b52d74115421a`，输出为空）。
- 02:52 最终 18 文件 168 tests 绿；`renderers/` 内「未接线」=0。
- 未提交：`git diff --stat` 23 文件 +189/−69（其中 `renderers/` 15 文件、`compute.ts` +57、`tests/` 7 文件 +新增 1 测试文件未跟踪）。
