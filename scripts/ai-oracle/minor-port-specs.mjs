/**
 * 「组件内 async builder」三键（planetaryarc / jaynesprog / extrareturns）的**共用移植规格**（task-20）。
 *
 * 被两个脚本共享，确保「本仓移植件」与「oracle 执行的原版代码」用的是**同一套区间与同一套取数层替换**：
 *  - scripts/ai-oracle/port-minor-original.mjs（生成 web/src/ai/original/astro/*.ts）
 *  - scripts/ai-oracle/gen-minor-oracle.mjs（生成金标期望值）
 * 若两者出现分歧，金标的逐字节断言会立刻失败 —— 这是刻意的双保险。
 *
 * `chunks` 允许交错「逐字区间（数组 [from,to]，1-based 闭区间）」与「胶水代码（字符串）」；
 * `extraFiles` 从另一个原版文件抽逐字片段（如 MINOR_VARIANT_OPTIONS）；
 * `subs` 是**登记的取数层替换**（原文 → 本仓数据来源），逐条写在对应 note 里。
 */
export const RANGE_PORTS = [
  {
    file: "components/astro/AstroPlanetaryArc.js",
    out: "planetaryArcSnapshot.ts",
    imports: [
      "import * as AstroConst from '../../../renderers/astroClassical/astroConst';",
      "import * as AstroText from '../../../renderers/astroClassical/astroText';",
      "import { buildStarAndLotPositionLines, buildHouseCuspLines, buildPredictiveBirthLines, buildCurrentMomentLines, buildMethodNoteLines } from './astroAiSnapshot';",
      "import { natalClassicalParams, transitOrbDefault } from '../../../renderers/astroClassical/AstroExtraCommon';",
    ],
    note: `逐字移植：ARC_SOURCES[21] / PLANETARY_ARC_DEFAULT_OPTS[23] / safeHelperLines[27] / natalParams[29..45] /
 * todayStr[49..53] / **formatArcSnapshot[56..102]**（本键全部文案与表结构）/ opts+查询参数组装[110..118]
 * （置于 planetaryArcQueryParams 内，逐字，末尾仅补 return params）。
 * **取数层替换（登记）**：原版 builder[107..126] 内部 \`await request(ServerRoot + '/predict/planetaryarc')\`
 * 取回 \`data[ResultKey]\` 再交给 formatArcSnapshot；本仓改为**入参 result**：
 *   result ← 原生 \`astro_predictive_native{method:"planetary_arc"}\` 回包，经 planetaryArcResultOf() 归一为
 *   原版形状 \`{chart:{objects,houses,aspects:[{directId,objects:[{natalId,aspect,delta}]}]}}\`
 *   （字段名与原生回包完全同名，见 direction/AstroPlanetaryArcNativePanel.tsx 的 ArcResponse）。
 * request/结果解包那三行（原版 [119..122] 前段）整体移除，其余文案与顺序一字未改。`,
    chunks: [
      [21, 21],
      "",
      [23, 23],
      "",
      [27, 27],
      "",
      [29, 45],
      "",
      [49, 53],
      "",
      [56, 102],
      "",
      "// ── 原版 [110..118]：opts 归一 + 后端查询参数组装（逐字；末尾仅补 return）──",
      "export function planetaryArcQueryParams(chartObj, opts){",
      [110, 118],
      "\treturn params;",
      "}",
      "",
      "// ── 取数层替换后的 builder（原版 [107..126] 的 request 段由 result 入参顶替；formatArcSnapshot 调用逐字）──",
      "export function buildPlanetaryArcSnapshotText(chartObj, opts, result){",
      "\tif(!chartObj){ return ''; }",
      "\tif(!result){ return ''; }",
      "\treturn formatArcSnapshot(result, '行星弧（Planetary Arc）', '行星弧(默认月亮弧)：以所选天体的二次推运移动量为弧推进全盘，看向运星对本命的相位。', chartObj);",
      "}",
    ],
  },
  {
    file: "components/astro/AstroJaynesProgressions.js",
    out: "jaynesProgSnapshot.ts",
    imports: [
      "import * as AstroText from '../../../renderers/astroClassical/astroText';",
      "import { buildStarAndLotPositionLines, buildHouseCuspLines, buildPredictiveBirthLines, buildCurrentMomentLines, buildMethodNoteLines } from './astroAiSnapshot';",
      "import { fmtNum } from '../../../renderers/astroClassical/AstroExtraCommon';",
    ],
    extraFiles: [{ file: "components/astro/AstroProgChart.js", ranges: [[21, 25]] }],
    note: `逐字移植：today/typeLabel/safeHelperLines/methodTab[17..30]、opts 归一[36..39]、
 * **正文组装[48..119]**（methods/sec 归一、[本命盘配置]、[时段盘 赤纬平行反平行]、二次/三次/小推运三法小节、
 * 尾部 [当前时点]/[方法说明]）+ MINOR_VARIANT_OPTIONS（AstroProgChart.js[21..25] 逐字）。
 * **取数层替换（登记）**：原版 [40..47] 是 \`result=null; try{ await request(ServerRoot+'/astroextra/jaynesprog') }catch{}\`；
 * 本仓改为**入参 result**：← 原生 \`astro_predictive_native\` 的赤纬推运回包
 * （\`{natalDeclinations, methods:[{method,natalDeclinations,declinations,parallels,progressedDate}]}\`，字段与原生一致）。
 * 除该取数段外其余一字未改。`,
    chunks: [
      [17, 30],
      "",
      "// ── 取数层替换后的 builder（原版 [34..120]；[40..47] 的 request 段由 result 入参顶替）──",
      "export function buildJaynesProgSnapshotText(chartObj, opts, result){",
      "\tif(!chartObj){ return ''; }",
      [36, 39],
      "\tresult = result || null;",
      "\tif(!result){ return ''; }",
      [48, 119],
      "}",
    ],
  },
  {
    file: "components/astro/AstroExtraReturns.js",
    out: "extraReturnsSnapshot.ts",
    imports: [
      "import * as AstroConst from '../../../renderers/astroClassical/astroConst';",
      "import * as astroAiSnapshot from './astroAiSnapshot';",
    ],
    note: `逐字移植：astroAiSnapshot 三 helper 包装[12..14]、BODIES[20..24]、bodyMeta[25]、
 * **正文组装[39..73]**（三体返照逐体一行 + 逆行三过合并 + 尾部 helper）。
 * **取数层替换（登记）**：原版 [27..36] \`fetchReturns()\` 走 \`await request(ServerRoot+'/astroextra/planetreturn')\`；
 * 循环内 [45] \`const r = await fetchReturns(chartObj, b.key, 5);\` 是本键唯一取数点，改为
 * \`const r = (results && results[b.key]) || null;\` —— results 由原生端点预取（每体 5 回，含
 * \`returns:[{which,date,time,passes,natalLon}]\`）后按体名传入。除该行外文案/顺序/合并逻辑一字未改。`,
    chunks: [
      [12, 14],
      "",
      [20, 25],
      "",
      "// ── 取数层替换后的 builder（原版 [40..72]，已含原函数右括号；唯一取数行由 results 入参顶替）──",
      "export function buildExtraReturnsSnapshotText(chartObj, results){",
      [40, 72],
    ],
    subs: [["\t\tconst r = await fetchReturns(chartObj, b.key, 5);", "\t\tconst r = (results && results[b.key]) || null;"]],
  },
];

