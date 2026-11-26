# 跨目标精度政策（2026-10-23 拍板 · 2026-10-23 落地口径更新）

参考根：`C:\Users\mi\Desktop\Horosa\horosa-mobile` · 适用：native(MSVC) ↔ wasm32(emscripten musl) 对拍
关联文档：[2026-10-23-wasm-ephemeris-landed.md](./2026-10-23-wasm-ephemeris-landed.md)（交付集 6 文件 + policy 最终账本）· [2026-10-23-cross-target-abi.md](./2026-10-23-cross-target-abi.md)（早期装置说明）
实现：`scripts/abi/parity-node.mjs`（743 行，无 `--allow-*`）+ `scripts/abi/libm-drift-baseline.json`（1,041 行冻结基线）

> 背景：1022 例全量对拍，native 侧 1168/1168 金标逐字节相等；wasm 侧最终账本为
> **611 逐字节 / 0 星历阻塞 / 1 边界例 / 410 数值容忍（含 4 例 ISO）/ L1 0 / L2 超界 0 / ISO 超界 0**，
> 数值包络 abs ≤ 1.6897357467404728e-7 度、ISO Δ ≤ 2e-6 s。最初观测到的「328 libm-drift + 82 未解释」已按本文口径重新归类：
> 一部分是交付集不全（§6），一部分是数值放大，真正结构差异只剩 1 例（§3）。

## 1. 决定

**采取「native 保真 + wasm 有界」双轨制，不做全局 libm 替换，不做定点重写，也不做分类量化。**

理由（按优先级）：

1. **金标是唯一真值，且它录自 legacy 的原生计算**。native 侧现在 1168/1168 逐字节相等。把引擎换成
   Rust libm（路线 a）或定点实现（路线 b）都会改变末位，从而**动摇唯一已证成的对齐**——这不是精度提升，
   是把已有证据作废。除非同时重录 1168 例金标（等于把真值从 legacy 换成我们自己），否则路线 a/b 不成立。
2. **+1.67 万分之一度的末位差不是用户可见精度**，而结构性翻转（星座/月宿/相位翻档）是用户可见错误。
   所以策略应是「结构性差异零容忍 + 数值差有界可测」，而不是追求两个不同 CRT 的逐字节相等。
3. 浏览器端是**可选目标**，不承载金标口径；但它是用户会用的目标，所以必须有机器化上界与可观测性，
   不能靠"差不多"。
4. **分类量化（早期提案）已被实测否决**：金标自身就依赖 1 ULP（§3.1），量化会让 native 从 1168 退到 1166。

## 2. 判据总表（与基线字段一一对应）

| 层 | 判据 | 门禁 | 基线字段 / 值 |
| --- | --- | --- | --- |
| L1 结构性 | 星座 / 月宿 / 相位 / 符号 / 分支 / 数组长度 / 键集合 / 字符串 必须完全相同 | 硬红，差异数恒 0（唯一例外见 §3） | 无字段；L1 命中数写进 `report.json` 的 `l1` 桶 |
| L2 数值 | `abs ≤ 1e-6（字段自身单位）` **OR** `rel ≤ 1e-8` —— **OR，不是 AND** | 超界即红 | `tolerances.numericAbsolute`=0.000001、`tolerances.numericRelative`=1e-8 |
| ISO 时标 | ISO-8601 字符串按整数 µs 比较，Δ 绝对值 ≤ 1e-5 s | 超界即红（§4） | `tolerances.isoInstantSeconds`=0.00001 |
| L3 逐字节 | 不依赖超越函数的 kind（整数/表驱动/字符串组装）必须逐字节相等，集合只增不减 | 缩减即红，新增只告警 | `l3Kinds`（22 个） |
| 冻结集合 | 已登记的容忍差异例 / ISO 例 / 边界例，新增即红、减少只告警 | — | `differingCases`(410) / `isoCases`(4) / `boundaryExceptions`(1) |

**为什么 L2 必须是 OR**：实测包络 abs ≤ 1.69e-7、rel ≤ 3.24e-5；rel>1e-8 的 72 例里 64 例只超在
`lonspeed/latspeed` 这类近零速率字段（rel 会被近零量放大，最大到 1），其 abs 仍 ≤1e-6。
AND 会把这类用例全判红，OR 才是「要么绝对量小、要么相对量小」。**不允许**给速度字段单开容差。

**不允许**：把容差当默认放行、把新差异加进白名单、用 `--allow-*` 开关让门禁变绿。
脚本里只剩 `--write-baseline`（重钉基线，写完立刻按新基线判同一轮，且拒绝在 `--limit/--per-kind` 截断集上写）。

## 3. 边界例登记（L1 的唯一例外通道）

### 3.1 先说结论：不能靠量化修掉

早期提案是「分类前按固定量子（建议 1e-9 度）量化，使分类对末位差免疫」。**实测否决**——金标自己就依赖 1 ULP：

- `draconic` 金标 **b06** objects[9]（South Node）`lon=179.99999999999997` → 金标 `sign=Virgo`、`signlon=29.99999999999997`、`house=House10`、`mansion.idx=14`；
- `draconic` 金标 **b08-h2-sid** objects[19] `lon=180.00000000000006` → 金标 `sign=Libra`、`signlon=5.68e-14`、`house=House5`、`mansion.idx=15`。

legacy 的分类就是裸 `floor(lon/30)`。按 1e-9 量化后 b06 会从 Virgo 翻成 Libra ⇒ native 金标必然回归（1168→1166）。
所以边界只登记、不量化，也**不允许**用阈值把它吸收掉。

### 3.2 登记三条件（缺一不认）

一条 L1 结构差异只有在同时满足下列三条时才可登记为边界例，否则一律硬红：

1. **母数值可指认**：差异的源头是某个数值叶（如 `…objects[14].lon`），且该叶在两侧**都贴着同一个分类边界**（30° 的倍数）；
2. **距边界足够近**：两侧母数值到该倍数的距离都 ≤ `tolerances.boundaryDistanceDeg` = **1e-9 度**（本次实测 0 与 2.842170943040401e-14）；
3. **母数值本身合规**：两侧母数值之差落在 L2 内（本次 2.842e-14 度），即「分类翻转不是数值真跑偏，而是 1 ULP 落在边界两侧」。

且登记必须是**独立记录**（`boundaryExceptions[]`），**不混进数值差异集合**（`differingCases[]`），
该例也不计入 L2 容忍桶；集合**只减不增**，新增必须 review。

校验由 `parity-node.mjs` 的 `validateBoundaryException()` 机器执行：差异路径集合与登记**完全一致** + 贴界点集合一致 + 铰链仍在 L2 内，任一不满足即判红。

### 3.3 唯一已登记例（对应 `boundaryExceptions[0]`）

| 字段 | 值 |
| --- | --- |
| `case` / `kind` / `id` | `draconic/b05` / `draconic` / `b05` |
| `reason` | legacy 分类是裸 `floor(lon/30)`，两侧母数值相距 30 的倍数 ≤1e-9°，1 ULP 级差异导致 sign/mansion/house 级联翻转；母数值差本身在 L2 内 |
| `hinges[]`（3 个贴界点） | `result.chart.chart.objects[14].cantisciaPoint.lon`（180 vs 180.00000000000003）· `…[14].cantisciaPoint.signlon`（0 vs 2.842e-14）· `…[14].lon`（180 vs 179.99999999999997） |
| 每个 hinge 的字段 | `path` / `boundaryMultipleOfDeg`(30) / `native` / `wasm` / `deltaAbs` / `nativeDistanceDeg` / `wasmDistanceDeg` |
| `differingPaths[]` | 该例其余全部 orb 路径（校验要求**集合完全一致**） |

机理：South Node 的 lon 是（北交点 + 180）再减北交点，消去后落在 180±2.8e-14；native 得 180.0（Libra），
wasm 得 179.99999999999997（Virgo），`sign/house/mansion/antiscias` 级联不同。**无法用阈值或量化掩盖**。

## 4. ISO 时标（第四类判据，单独一条）

数值容差管不了 ISO 字符串，故单列：

- **判据**：形如 `YYYY-MM-DDTHH:MM:SS.ffffff`（可带 `Z` 或 `±HH:MM`）的字符串先解析成**整数微秒**再比，
  Δ 绝对值 ≤ `tolerances.isoInstantSeconds` = **1e-5 s（10 µs）**；超界按 L1 级硬红处理。
- **实测**：两端各 2,592 个 ISO 字段中被比较，差异集中在 **4 例 / 142 处字段**（`india/b03` 22、`b05` 76、`b07` 22、`b17` 22，全部是
  `result.jyotish.dasha.*.startIso/endIso`），最大 Δ = **2e-6 s**（如 `2012-08-29T03:09:24.249452` vs `…249450`），余量 5×。
  写进 `isoCases[]`，与 `differingCases[]` 分开记。
- **为什么不用字符串比较**：day-f64 → 秒文本的渲染差恰好落在末两位微秒；按字符串比会把 2 µs 当「完全不同」，
  且会把正确的秒级结论误判为结构差异。
- 集合同样**冻结、只减不增**；新增 ISO 差异例即红。

## 5. 与「精度第一」的关系（写给后来者）

精度第一 = **对唯一真值（legacy 金标）逐字节相等**，这一条只对 native 成立且必须一直成立；
对 wasm 则要求「结构相同、数值有界、偏差可观测可回归」。任何把这句解释成"放宽 native 门禁"的改动一律驳回。

## 6. 已闭环的两个缺陷（不再是容差）

1. **`germany/b11` 的 19.8 角秒**：根因是 wasm 少注入 `seorbel.txt`——内置 Neely 表 Kronos 半长轴 `swemplan.c:527`=64.81960，
   而 `web/src-tauri/resources/ephe/seorbel.txt` 第 31 行=64.81690（差 0.0027 → 5.5e-3° ≈ 19.8″）。补入后该例 `tnp[3].lon` 两侧完全相同。
2. **交付集实为 6 文件 / 2,260,662 B（2.16 MiB）**：`sepl_18.se1`+`semo_18.se1`+`seas_18.se1`+`sefstars.txt`+`fixstars.cat`+`seorbel.txt`，
   单一来源 `scripts/abi/ephemeris-files.mjs`。缺 `seas` → 413 例 ENGINE_ERROR；缺 `sefstars.txt` → 16 例固定星找不到。
   **教训：未解释差异里有一部分其实是打包/注入不全，不是数学库差异**；先查交付集，再谈精度。

## 7. 落地清单与复跑

- `scripts/abi/parity-node.mjs`：L1 结构差=0 硬门（仅 §3 例外）；L2 读冻结基线（OR 语义）；ISO 单列；L3 逐字节集合只增不减。**已删除全部 `--allow-*`**。
- 基线：`scripts/abi/libm-drift-baseline.json`，改动只能通过 `--write-baseline` 重钉并 review（`version`/`generatedAt`/`policyDoc` 同步）。
- 复跑顺序（**必须先重建产物**，否则新鲜度检查会挡）：
  ```bash
  cargo build --offline --profile abi -p horosa-core-abi --example dump_native
  node scripts/abi/build-wasm.mjs
  node scripts/abi/parity-node.mjs        # 0 全过 / 1 有失败项 / 2 环境或基线错误
  ```
- 新鲜度口径：`rust/` 下 `.rs/.c/.h/.toml` 的最大 mtime（newestSource）vs 两产物的较小 mtime（olderArtifact），前者更新即 stale → 计入失败并打印重建命令，不自动重建。

## 8. 后续可选研究（不在本轮范围）

若将来要 wasm 也逐字节相等，唯一正当路径是「两个目标都编译同一份可移植数学实现（如 fdlibm 子集，
随 swisseph 一样用 cc 编进各目标）」，并且**同一批改动里重录 1168 例金标并重新证明与 legacy 的关系**。
那是独立项目，不是本轮的收尾动作。
