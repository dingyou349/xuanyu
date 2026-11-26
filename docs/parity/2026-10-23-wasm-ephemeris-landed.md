# wasm 星历落地：交付集 6 文件 + 跨目标精度政策账本

日期：2026-10-23 · 参考根：`C:\Users\mi\Desktop\Horosa\horosa-mobile` · 任务：task-84（承接 task-72 的 P1 对拍）
前置文档：[2026-10-23-cross-target-abi.md](./2026-10-23-cross-target-abi.md)（历史快照，本文取代其 §5.2/§6 数字）
政策依据：[2026-10-23-cross-target-precision-policy.md](./2026-10-23-cross-target-precision-policy.md)（方案 A 双轨制；边界例登记 / ISO 时标两节由 Lead 同步补写）

## 1. 结论（就两条事实）

1. **星历交付集是 6 个文件 / 2,260,662 B（2.16 MiB）**，不是先前计划的 3 个，也不是只带 5 个就能收工。清单与校验的单一来源是 `scripts/abi/ephemeris-files.mjs`（`EPHEMERIS_FILES` 6 项 + 期望字节数 + sha256），`build-wasm.mjs` 与 `parity-node.mjs` 都从它读。
2. **`germany/b11` 的 19.8 角秒不是 libm 差异，是交付集不全**：wasm 少注入 `seorbel.txt` 时，Uranian 行星（body 40–47）退回 swisseph 内置 Neely 元素表，Kronos 半长轴 64.81960 vs 表里 64.81690 → 黄经偏 5.5e-3°（≈19.8″），midpoints 再继承一半。**这条证明「未解释差异」里有相当一部分其实是打包/注入不全，而不是数学库差异**；补上后该例两侧 `tnp[3].lon` 完全相同（107.67695612395693）。

## 2. policy 模式的最终账本（1022 例 / 39 kinds / 全量 40 例每 kind）

| 项 | 实测 |
| --- | --- |
| 逐字节相等（L3 基线集合） | **611 / 1022**，22 kinds 全等，集合冻结在基线里只增不减 |
| 星历阻塞（ENGINE_ERROR） | **0** |
| 边界例（登记例外，不计入数值桶） | **1**（`draconic/b05`，见 §5） |
| L1 结构硬红 | **0** |
| L2 容忍（abs ≤ 1e-6 **或** rel ≤ 1e-8） | **410 例**（其中 4 例同时是 ISO 时标差异） |
| L2 超界 / ISO 超界 | **0 / 0** |
| ISO 时标（按 µs 语义，Δ 绝对值 ≤ 1e-5 s） | **4 例**（`india` 的 dasha `startIso/endIso`，实测最大 2 µs） |
| 数值包络（边界例不计） | abs ≤ **1.6897357467404728e-7**（度）；rel ≤ 1（只出现在近零 `delta` 字段，其 abs 仍 ≤1e-6） |
| 负例 | 跨例不相等 **5/5**、篡改请求响应变化 **true**、换 now 响应变化 **true** |
| 判定 | **PASS（exit 0）**——除下面的新鲜度项外全部通过 |

> 最后一次运行（2026-10-23 11:08 +0800，`.artifacts/abi-parity/final-policy-2.log`）**exit 1**，唯一失败项是
> `产物过期（rust/ 源 mtime > 产物 mtime）：newestSource 2026-10-23T03:02:18.996Z / olderArtifact 2026-10-23T02:21:15.489Z`。
> 因为 rust-engine 仍在改 `rust/horosa-bazi/src/calendar_engine.rs`、`rust/horosa-service/src/lib.rs`，两侧产物不是同一源码快照
> （10:57 那次同样只错这一项，`final-policy.log`）。**该项由「重建两个产物后重跑」解决**（见 §6），不是实现缺陷，
> 也没有为了变绿放宽任何容差——两次运行的判定行完全一致：`逐字节 611 · 星历阻塞 0 · 边界例 1 · L2 容忍 410（含 ISO 4） · L1 0 · L2 超界 0 · ISO 超界 0`。

产物（本轮实测，未随交付集变化——星历是运行期注入，不编译进 wasm）：

| 产物 | 实测 |
| --- | --- |
| `target/wasm32-unknown-unknown/abi/horosa_core_abi.wasm` | **17,047,177 B**，sha256 `1ff567dd52031dacc0e44d97387b8d0555f945ab2d919cb5144ee5d42487cfda` |
| `target/abi/examples/dump_native.exe` | 25,368,576 B（`--profile abi`） |
| 星历注入 | 6 个文件注册成功，`horosa_ephemeris_count()=6`，2,260,662 B |

## 3. 交付集 6 文件（目录 `web/src-tauri/resources/ephe`，120.88 MiB 全目录只用 1.4%）

| 文件 | 字节 | sha256 | 作用 / 缺了会怎样 |
| --- | --- | --- | --- |
| `sepl_18.se1` | 484,061 | `ca1393ceab3a44fbc895887cf789c68819ae6a1cbc9b22225872dbe4ccd99a66` | 1800–2400 行星片段（SEFLG_SWIEPH 必需） |
| `semo_18.se1` | 1,304,771 | `1ca07bd67c24374d77226180c20a4f9996cba013697894810518e7eb582ca4f7` | 月亮片段；缺它静默降级 Moshier，Moon 约 0.970″ 误差 |
| `seas_18.se1` | 223,004 | `a2cd8fc33807c78ca9a700c91c2e042258b12fc4796519e00781440b5ad8b2e2` | 恒星黄道 / ayanamsa 片段；缺它实测 413 例报 `SwissEph file 'seas_18.se1' not found in PATH` |
| `sefstars.txt` | 136,618 | `18b0dcafbe5b7240773daba2c038a325f5b3fc4163f61e0a7f4e92abd4f517c6` | 新格式固定星表，`sweph.c:7513` 首选；native 实际打开的就是它 |
| `fixstars.cat` | 106,145 | `7a14f75b6f4d2629ec24729209629564c1f398e52ec19619289ddc03344d007b` | 旧格式回退（`sweph.c:7515`），仅当 sefstars.txt 缺失 |
| `seorbel.txt` | 6,063 | `97b454ff78f4f4716b5cc987a93ca8f33e44ef4b524a165a155a8a4885fd2e18` | Uranian 轨道元素表（见 §4） |
| **合计** | **2,260,662 B（2.16 MiB）** | | |

为什么不能少（全部实测，不是推测）：

1. 只带 `sepl+semo+fixstars` → 全量 1022 例里 413 例 wasm 返回 `{"code":"ENGINE_ERROR","message":"Swiss Ephemeris body 15: SwissEph file 'seas_18.se1' not found in PATH…"}`；加 `seas_18.se1` 后归零。
2. 有 `seas` 但缺 `sefstars.txt` → 16 例报 `Swiss fixed star ,41Ari: star ,41Ari not found`（`sweph.c:7513` 先试 `SE_STARFILE="sefstars.txt"`，缺失才退回 `SE_STARFILE_OLD="fixstars.cat"`；旧表没有 `,41 Ari` 这种 Bayer 名）。补上后归零，且两侧打开**同一份**星表。
3. 缺 `seorbel.txt` → Uranian 行星偏 19.8″（§4），补上后 germany 的 `tnp[3].lon` 两侧完全相同。

## 4. `germany/b11` 19.8″ 的根因链（file:line）

1. 契约侧把 Uranian 点算成 body 40–47：`rust/horosa-contract/src/astro_derived.rs:432 fn tnp_points(...)`，`:436 let body = 40 + idx as i32; // Cupido=40 … Poseidon=47`，名字表在 `:360 ["Cupido","Hades","Zeus","Kronos","Apollon","Admetos","Vulcanus","Poseidon"]` ⇒ `tnp[3]` 是 Kronos。
2. swisseph 虚星走 `rust/horosa-ephe/vendor/swisseph/swemplan.c:579 int swi_osc_el_plan(...)`，`:594-597` 调 `read_elements_file()`（定义 `:694`），其 `:707` 先 `swi_fopen(-1, SE_FICTFILE, …)`；打不开才用内置 `plan_oscu_elem`（`:522`，`#define SE_NEELY` 段 `:524-531`）。`SE_FICTFILE = "seorbel.txt"` 定义在 `swephexp.h:389`。
3. 两份元素表不是同一份：内置 Kronos 半长轴 `swemplan.c:527` = **64.81960**；仓库 `web/src-tauri/resources/ephe/seorbel.txt` **第 31 行** `J1900, J1900, 169.0193, 64.81690, 0.00305, 208.8801, 0.0000, 0.0000, Kronos   # 4` = **64.81690**。半长轴同时进入位置与日均运动（`swemplan.c:598 dmot = 0.9856076686 * DEGTORAD / sema / sqrt(sema)`），量级正好 5.5e-3°。
4. 结论：`19.8″` 与 libm 无关；它是「wasm 侧交付集缺一个 6,063 B 的表」。补入后该例不再是未解释差异，germany 28 例全部落进 L2 容忍桶（数值差 ≤1.7e-7 度）。

## 5. `scripts/abi/parity-node.mjs` 的政策实现（743 行）

| 层 | 实现 | 门禁 |
| --- | --- | --- |
| 比较器 | `collectDiffs()` 按 JSON 路径类型化 walk：数字对数字、`YYYY-MM-DDTHH:MM:SS.ffffff` 字符串转整数微秒比较、**其余任何差异**（字符串/布尔/null/数组长度/缺键/类型不同）都记结构差异 | — |
| L1 | 有结构差异且不是已登记边界例 ⇒ 硬红（`.artifacts/abi-parity/report.json` 的 `l1` 桶） | 必须为 0 |
| L2 | `withinL2 = abs ≤ 1e-6 \|\| rel ≤ 1e-8`（**OR**，字段自身单位） | 超界即红 |
| ISO | `isoMicros()` 解析到整数 µs，Δ 绝对值 ≤ 1e-5 s | 超界即红 |
| L3 | 基线 `l3Kinds` 里的 kind 必须全部逐字节相等 | 缩减即红；新增只告警 |
| 冻结集合 | 410 条容忍差异例、4 条 ISO 例、1 条边界例全部写进 `scripts/abi/libm-drift-baseline.json`（1,041 行 / 39,816 B） | **新增**未登记差异例即红；减少只告警 |
| 放行开关 | **无**。只剩 `--write-baseline`（写完立刻按新基线判同一轮，且拒绝在 `--limit/--per-kind` 截断集上写） | — |

边界例登记必须同时满足三条（缺一不认）：①差异路径集合与登记完全一致；②母数值距分类边界（30° 的倍数，legacy 是裸 `floor(lon/30)`）≤ 1e-9°；③两侧母数值之差在 L2 内。`draconic/b05` 的登记：3 个贴界点 `result.chart.chart.objects[14].lon`（180 vs 179.99999999999997）、`…[14].cantisciaPoint.lon`（180 vs 180.00000000000003）、`…[14].cantisciaPoint.signlon`（0 vs 2.842e-14），距 30 的倍数 0 / 2.842e-14°，差 2.842e-14°。**不能靠量化修掉**：金标 `draconic/b06` 自己就是 `lon=179.99999999999997 → Virgo`、`b08-h2-sid` 是 `180.00000000000006 → Libra`，量化会让 native 1166/1168。

## 6. 如何复跑（顺序不能反）

```bash
export PATH="$HOME/.cargo/bin:$PATH"

# ① 先重建两个产物（不做这步，对拍会因「产物过期」直接判红，且数字无意义）
cargo build --offline --profile abi -p horosa-core-abi --example dump_native   # → target/abi/examples/dump_native.exe
node scripts/abi/build-wasm.mjs                                                # 打印 6 文件清单 → target/wasm32-unknown-unknown/abi/horosa_core_abi.wasm

# ② 再对拍（policy 模式，无任何 --allow-*）
node scripts/abi/parity-node.mjs          # exit 0 = L1/L2/ISO/L3 全过；1 = 有失败项；2 = 环境/参数/基线问题
```

**新鲜度检查口径（判据是 mtime，不是 git 状态）**：取 `rust/` 下所有 `.rs/.c/.h/.toml` 的最大 mtime 作 `newestSource`，取两个产物的较小 mtime 作 `olderArtifact`；`newestSource > olderArtifact` 即 `stale`，计入失败项并**直接打印重建命令**。脚本故意不自动重建——一次校验里偷偷换实现会让数字失去可比性。并发开发时可以先用 `--per-kind 2 --min-cases 0` 做快速探针，但要进正式门禁必须跑全量。

## 7. 仍未覆盖 / 风险

1. **L2 里的 410 例差异根因仍在**：native(MSVC CRT) 与 wasm32(emscripten musl libm) 的 `sin/cos/asin/atan2` 末位差（相对 1e-10–1e-9）经有限差分、反三角、迭代求解放大；`libm-drift-baseline.json` 只是把它**冻结成可回归的账本**，不是修掉。彻底消除需要两侧编译同一份可移植数学实现（政策文档 §5 列为独立项目）。
2. **`draconic/b05` 这类边界翻转无法用容差/量化消除**：它在 1e-10° 量级上做离散分类，只能登记；登记集合**只减不增**，未来若出现第二个边界例必须新登记并 review。
3. **`india` 的 ISO 差异（2 µs）** 是 f64 日→秒文本渲染差，用户可见精度是秒；容差 1e-5 s，集合同样冻结。
4. **近零字段的 rel=1**（`aspect.delta` 一侧 0、另一侧 6e-8）说明 rel 判据单独用时会被近零量放大；L2 的 OR 语义必须保留 abs 分支，删掉 abs 会让这类用例假失败。
5. **未提交**：本轮改动留在工作区（`scripts/abi/parity-node.mjs`、`scripts/abi/libm-drift-baseline.json`、`scripts/abi/ephemeris-files.mjs`、本文），等 Lead 复核后统一提交；`rust/kinwuzhao`、`rust/server-rs/tests/goldens`、`reference_anomalies` 未触碰。
