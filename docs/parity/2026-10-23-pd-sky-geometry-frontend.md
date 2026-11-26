# 前端适配 `pd_sky_geometry` 严格四键响应

日期：2026-10-23。任务 task-106。基线 `bb6e8e3`（后端四键重写在 `69e3ede` 之前已提交）。

## 1. 为什么必须改（硬缺陷）

后端 `rust/horosa-western/src/astro_primary_sky_geometry.rs` 已按金标重写为**严格四键**
`{frame, points, circles, rows}`（模块头 `:1-26` 有完整口径）。
而前端 `web/src/direction/AstroPrimarySkyOriginalPanels.tsx` 仍按旧 8 键读
（`jd / latitude / longitude / ramc / obliquity / natalPoints / fullPrimaryDirectionsSupported / note`），
`sky.natalPoints.map(...)` 与 `sky.ramc.toFixed(4)` 在新响应下是 `undefined.map` / `undefined.toFixed` ⇒ **打开页面即崩**。

## 2. 映射口径（旧键 → 新键）

| 旧键 | 新落点 |
| --- | --- |
| `ramc` | `frame.armc` |
| `obliquity` | **`frame.epsMean`**（旧键语义是平黄赤，不是 `frame.eps` 的真黄赤） |
| `latitude` | `frame.phi` |
| `jd` | `frame.jd` |
| `natalPoints[]` | `Object.entries(points)`（`points` 是**对象表**，99 项） |
| `fullPrimaryDirectionsSupported` / `note` | **没有对应字段，删除不伪造** |
| — | 新增展示 `frame.eps`（真黄赤）、`pdMethod`、`pdType`、`pdTimeKey` |
| — | 新增 `circles` 圈归属表（15 项） |
| — | 新增 `rows` 主限事件表（金标 b01 = 687 行） |

旧 `natalPoints` 每项的 `eclipticLatitude / hourAngle / altitude / azimuth / diurnalSemiArc / aboveHorizon`
在新响应的 `points` 里**没有**：新增的七键是 `lon,lat,ra,decl,raZ,declZ,kind`。
但地平投影需要的时角/高度/方位/日半弧可由 `frame.armc`、`frame.phi` 与点的 `ra/decl` 现算，
本面板按**与旧实现同一个公式**换算出（见 `horizonOf()`），所以功能没有退化，也没有引入第二套数据源。

## 3. 点 id 的三段语义

`points` 的键形如 `N_Asc_0` / `S_Jupiter_90` / `D_North Node_120`，由 `splitPointId()` 拆成 `{prefix, body, asp}`：

- `S_<体>_<asp>` = 本体黄经 + asp，`D_<体>_<asp>` = 本体 − asp，`N_<体>_180` = 本体 + 180（黄纬继承本体）；
- 双圈本命环只取 `prefix === "N" && asp === 0` 的隔离点，避免把虚点叠到本命环上；
- 中文名与符号表按 `body` 取名（`North Node` / `Pars Fortuna` 这类含空格与多词的键也能命中）。

## 4. 新增的两张表

- **`circles` 圈归属**（`aria-label="主限天球圈归属"`）：`horizon-east` / `meridian` / `prime-vertical` / `hour-circle`
  译成 地平东 / 子午圈 / 卯酉圈 / 时圈，其余原样显示。
- **`rows` 主限事件表**（`aria-label="主限事件表（与 predict/pd 同源同序）"`）：列 `i / arc / prom / sig / cat / date`，
  滚动容器限高 360px。**前端不排序、不重算、不截断**——后端模块头 `:13-14` 明确「与 `/predict/pd` 同源同序，
  本模块不重排、不重算，避免出现第二套排序」，前端再排一次就会造出第三个真值源。

## 5. 测试（改写 `web/tests/direction-primary-swiss-sky-geometry.test.tsx`，7 例全绿）

fixture 直接钉金标 b01 真值：`frame.armc 276.9509203972028 / phi 39.9 / eps 23.442362123789202 /
epsMean 23.440580404912346 / jd 2447892.6666666665 / pdMethod core_alchabitius / pdType 0 / pdTimeKey Ptolemy`；
七点 `N_Asc_0 / N_MC_0 / N_Vertex_0 / N_North Node_0 / N_Pars Fortuna_0 / N_Jupiter_0 / S_Jupiter_90`；
`circles` 四个 type；`rows[0] = {i:0, arc:0.1202187830573962, prom:"S_Neptune_90", sig:"N_Asc_0", cat:"Z",
date:"1990-02-14 01:06:59"}`、`rows[686] = {i:686, arc:-99.88882066627833, prom:"D_North Node_120",
sig:"N_Jupiter_0", cat:"Z", date:"2089-11-21 14:04:08"}`。

断言：文本含 `276.9509` / `23.44058`（**epsMean 而非 eps**）/ `23.44236`、事件表含 `S_Neptune_90` 与 `1990-02-14 01:06:59`、
圈表含 地平东 与 卯酉圈、无本命时不发请求且不渲染表格、网页通道照样打 `pd_sky_geometry`。

## 6. 门禁

| 门 | 结果 |
| --- | --- |
| `cd web && npx tsc --noEmit` | EXIT 0 |
| `npx vitest run tests/direction-primary-swiss-sky-geometry.test.tsx tests/direction-real-natal-guards.test.tsx` | 2 files / 10 passed |
| `npx vitest run tests/direction-` | **43 files / 345 passed** |
| `node scripts/audit/renderer-dod.mjs --check` | CHECK OK：8 门全通过，看板未漂移（138 行） |
| `node scripts/audit/alignment-scorecard.mjs --write` → `--check` | OK 一致（109 行）；⑤ 面 13/115 → **59/115**（三端点回放现场值 9+22+28） |

## 7. 未覆盖

- `pdtype=1/2/3`、`pdFramework=bounds/release`、`pdProjection=horosa_legacy` 走原版另一套点表，
  后端模块按 `rows` 惰性取点、解析不到的 id 直接跳过；前端同样只渲染响应里真实存在的点，不补造。
- 完整三维交互/天球动画仍未提供（与旧版一致，文案已改为「完整三维动画仍未提供」）。