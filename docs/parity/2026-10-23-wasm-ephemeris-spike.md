# wasm 星历可用性 spike（S4）

任务：task-79（apps-deploy）。纯 C 层 spike + 只读 Rust recon；未改 `rust/` 生产代码、未 commit。产物 `.artifacts/wasm-ephe/`；脚本 `scripts/spike/spike-wasm-ephemeris.ps1`、`spike-wasm-standalone-fs.ps1`、`spike-mosh-vs-swieph.ps1`。

## 0. 一句话结论与三个决策答案

- **Q1（wasm 能否读 .se1 跑 SWIEPH）：能。** Emscripten MEMFS + `--preload-file` 下 swisseph 正常 fopen 到 `.se1`，9 个采样字段里 8 个与 MSVC native **逐字节相同**，1 个差 1 ULP（数值等价）。
- **但当前 ABI 的加载形态用不了 MEMFS**：`scripts/abi/build-wasm.mjs:63-79` 用 `-sSTANDALONE_WASM=1 --no-entry` 链成「无 JS glue 的 standalone wasm」，此形态下 `--preload-file` **不打包数据、运行时 fopen 返回 NULL**（本轮 probe A 实测）。要它生效必须换 emcc MODULARIZE + FORCE_FILESYSTEM 的 JS glue，等于改掉现在的 Node/Harmony 加载契约。
- **Q3（退化到 Moshier 的代价）：不可接受。** 1990–2030 共 984 个节气交叉点，MOSEPH 与 SWIEPH 的**秒级字段 46.2% 不同**、**分钟桶 1.32% 翻转**（含 2011 大雪 11:28:59.76 vs 11:29:00.53、2019 处暑 10:02:00.34 vs 10:01:59.78）、月亮的差达 0.97″、最差 1.918 s。金标的 `jieqiTime` 是精确到秒的字符串，MOSEPH 会让近半断言变红。
- **Q4（Rust 最小改动面）：不必换 wasm32-wasip1。** 最小改动是两处：(a) `rust/horosa-ephe/src/lib.rs` 在 `target_arch = "wasm32"` 下跳过 `std::fs` 校验与 canonicalize；(b) 用 `fmemopen` 把 `.se1` 字节喂给现有 `horosa_swe_fopen` 兼容层（probe B 已证 standalone wasm 里 `fmemopen` 可用）。wasip1 是备选但代价更大（wasi-sdk 未装需联网、Node 需 `node:wasi` preopen、浏览器根本没 preopen）。

## 1. MEMFS 可行性实测（native vs wasm，同一批 .c、同一批 .se1）

探针 `spike_ephe.c`：3 个节气交叉点（swe_solcross_ut）+ 6 个 `swe_calc_ut`（b13 = 2024-02-04 16:26 +08:00 = 08:26 UT），全部 `%.17g`。

| 字段 | native SWIEPH | wasm SWIEPH（/ephe MEMFS） | 结论 |
| --- | --- | --- | --- |
| S1/S2/S4 节气 jd（立春 1984、立春 2024、冬至 2024） | 2445735.1380165927 / 2460344.8521724883 / 2460665.8892869642 | 三行全同 | 逐字节同 |
| S3_sun_1990T12Z lon | 280.81426076715303 | 同 | 逐字节同 |
| P_moon_b13 lon | 241.05753011325953 | 同 | 逐字节同 |
| P_merc / P_mars / P_jup lon | 298.67850420041327 / 293.18048620817768 / 37.640777015912853 | 全同 | 逐字节同 |
| P_sun_b13 lon | 314.9992051019313 | 314.99920510193135 | **差 1 ULP（5.7e-14°≈2e-10″）** |

- 体积：`wasm_swieph.data = 1,788,832 B`，与 `sepl_18.se1 + semo_18.se1` 之和**精确相等**（484,061 + 1,304,771）⇒ `--preload-file` 是原样打包，压缩只发生在 gzip 传输层。
- 1 ULP 归因：`/Od` 与 `/O2` 的 native 输出**完全相同**（`OD_vs_O2_DIFF=0`）⇒ 不是 MSVC 优化级别；`/fp:strict` 编不过（`sweph.h(315)/(351): error C2099`，常量折叠被禁，vendor 不该改）⇒ 只能归到 MSVC/UCRT libm 与 emscripten libm 的最后一位差（S1 的取样点没暴露）。对秒级 `jieqiTime` 无影响，但**跨目标逐字节断言要么留容差、要么只做 native↔native**。
- 缺文件行为（重要）：只预载 `sepl_18` 时 swisseph **不报错、静默退化**——Moon 变 241.05726068008698（差 0.970″），其余天体也出现 ~1e-8° 变化；native 用同一个「只 sepl」目录跑出的结果与 wasm **逐字节相同**（`PLONLY_NATIVE_VS_WASM_DIFF_LINES=0`）⇒ 退化是 swisseph 自身行为，**不是** wasm 差异，也意味着「文件漏打包」在生产里是静默降精度而不是报错。

## 2. 当前 ABI 的加载形态：preload 无效，fmemopen 可行

probe A（`-sSTANDALONE_WASM=1 --preload-file <ephe>@/ephe`，Node 直接 `WebAssembly.instantiate`，无 glue）：

```
BUILD_A_EXIT=0  exists=True
IMPORTS=["env.emscripten_notify_memory_growth","wasi_snapshot_preview1.fd_write",...]
FOPEN path=/ephe/sepl_18.se1 NULL
FOPEN_SIZE=-1
```

两版 wasm **同为 16,924 B**（带不带 1.79 MB 预载目录一模一样）⇒ 数据根本没进模块，运行时 `fopen` 必然 NULL。这与 `scripts/abi/build-wasm.mjs:74-78` 的 `STANDALONE_WASM=1 / --no-entry / EXPORTED_FUNCTIONS` 一致：EMFS 由 Emscripten JS runtime 提供，standalone 形态没有它。

probe B（同一 `-sSTANDALONE_WASM=1`，不预载，用 `fmemopen` 直接从内存字节造 `FILE*`）：

```
BUILD_B_EXIT=0  exists=True
FMEMOPEN n=16 data=FAKE-SE1-CONTENT
FMEMOPEN_RESULT=16
```

⇒ 把 `.se1` 字节放进 wasm 数据段，用 `fmemopen` 就能给 swisseph 提供「文件」，**不需要 FS、JS glue 或 wasip1**。这与 `rust/horosa-ephe/native/horosa_swiss_io.c:75-96` 的 alias 机制天然契合：该函数已在 `fopen` 处拦截 `__horosa_packaged_ephemeris__/xxx` 并拼到 resource_path，wasm 分支改成「按文件名查内存表 → `fmemopen`」即可。

## 3. 体积代价（决定能不能上）

| 文件 | 必要性 | raw | gz9 |
| --- | --- | --- | --- |
| `sepl_18.se1` | 必需（`lib.rs:201` 校验、全部行星） | 484,061 | 432,707 |
| `semo_18.se1` | 必需（`lib.rs:201` 校验、月亮/朔望/nongli） | 1,304,771 | 1,229,981 |
| `fixstars.cat` | **必需**：`fixstar_ut`/`fixstar_mag`（`lib.rs:386/412/433`、`horosa-western/src/acg_engine.rs:2214`）走它，但 `validate_data_path` **不校验**它 | 106,145 | 38,675 |
| `seas_18.se1` | 可省：Rust 侧 grep 无 `SE_ASTEROID`/`SE_AST_OFFSET` 引用 | 223,004 | 209,175 |
| 其余 153 个（`semo_00..162`/`seas_00..162`） | 不需要（18 号文件覆盖 1800–2399） | ~124.9 MB | — |
| **合计（上三件）** | | **1,894,977 B = 1.81 MiB** | **1,701,363 B = 1.62 MiB** |

对照：`web/src-tauri/resources/ephe` 全目录 157 文件 126,755,480 B（120.88 MiB），真正需要的是它的 **1.4%**。现有 ABI 产物 `target/wasm32-unknown-unknown/abi/horosa_core_abi.wasm` = 17,038,150 B，加 1.81 MiB 数据段 = **+10.6%**（约 18.7 MiB）；若存 gz 需在 wasm 内 inflate（要 zlib/miniz 依赖），不建议。

## 4. Moshier 退化的代价（984 个节气交叉点，1990–2030）

`scripts/spike/spike-mosh-vs-swieph.ps1` → `.artifacts/wasm-ephe/solcross-dump.txt`：

```
terms=984
delta_seconds: min=-1.6493 max=+1.9182 mean=+0.1021 p50=0.3955 p90=1.0142 p99=1.5428
flip_second_field=455 (46.24%)  flip_minute_bucket=13 (1.32%)  flip_day=0
  MINUTE_FLIP y=2011 255_DAXUE  swieph=2011-12-07 11:28:59.755896 mosh=2011-12-07 11:29:00.528412 delta=+0.7725s
  MINUTE_FLIP y=2019 150_CHUSHU swieph=2019-08-23 10:02:00.343812 mosh=2019-08-23 10:01:59.778174 delta=-0.5656s
  MINUTE_FLIP y=2024 90_XIAZHI  swieph=2024-06-20 20:50:59.911801 mosh=2024-06-20 20:51:00.170379 delta=+0.2586s
```

对 kind 的含义（边界粒度见 `docs/parity/2026-10-23-term-granularity-port-spec.md`）：
- **秒级**（`jieqiTime` 字符串：bazi/ziwei/nongli/astrology/liureng-gods）：MOSEPH 会改 **46%** 的节气时刻 —— 1,168 例金标里所有落在节气日的样本几乎必红。
- **分钟桶**（qimen/taiyi/wangji/wuzhao 的年月柱/节气锚点）：13/984 ≈ **1.3%** 的节气会跨桶；2024 夏至（20:50→20:51）这类交界正好是金标特意采样的一类。
- **行星黄经**（astrology/ziwei 星位）：太阳 0.016″、水星 0.042″、火星 0.051″、木星 0.126″、月亮 0.970″ —— 只在宫位/星座临界 1″ 内才翻，风险远小于节气类。
- 结论：**不能把 Moshier 当成 wasm 的兜底**；只可用于「无星历文件的降级提示」，且必须在响应里显式标注数据源。

## 5. Rust 侧最小改动面（结论，本轮未落地）

1. `rust/horosa-ephe/src/lib.rs:200-206` `validate_data_path`：wasm32 下跳过 `is_file`/`canonicalize`（改判「内存表里是否有 sepl_18/semo_18」）。
2. `rust/horosa-ephe/src/lib.rs:179-198` `default_data_path`（wasm32 下 `var_os` 恒 None、两候选路径都不可用 ⇒ 返回伪路径 `/ephe`）与 `:218-227` `EphemerisSession::new` 里的第二道 `is_file` 一并 cfg 掉。
4. `rust/horosa-ephe/native/horosa_swiss_io.c:75-96` `horosa_swe_fopen`：`__EMSCRIPTEN__` 下改成「查内存 blob 表 → `fmemopen`」；新增 `horosa_swe_set_blob(const char*, const void*, size_t)` 由 Rust 在首会话前用 `include_bytes!` 注册（含 `fixstars.cat`）。
5. `rust/horosa-ephe/native/horosa_swiss_io.c:30-35` `horosa_swe_getenv` 已把 `SE_EPHE_PATH` 屏蔽，wasm 侧行为不变，无需改。
6. 校验缺口（与本 task 直接相关）：`validate_data_path` 只查 `sepl_18/semo_18`，**不查 `fixstars.cat`** ⇒ 打包漏了恒星表时，星历类照常启动、`fixstar_ut` 运行时才报错。建议顺手把 `fixstars.cat` 纳入校验。

备选（不推荐，但可行）：`wasm32-wasip1` + wasi-sdk 编 C + Node `node:wasi` preopen 目录 —— Rust 侧零改动（`std::fs` 可用），代价是本机没装 wasi-sdk（需联网）、浏览器端没有 preopen、Harmony 端要自建 WASI 宿主。

## 6. 未验证项（诚实边界）

1. 未在**真实 ABI 产物**上验：本轮是纯 C 层探针，没有把 `horosa_core_abi.wasm` 改成带 blob 的版本（属于生产代码改动，被任务红线排除）。
2. 未验 `fixstars.cat` 经 `fmemopen` 的实际读取（本轮只证 `fmemopen` 通用可用 + 文件体积）。
3. 未验长驻内存代价（`include_bytes!` 使 1.81 MiB 常驻数据段）、未测 wasm 端 `swe_calc_ut` 单点耗时。
4. 未验 `swe_set_ephe_path` 之外的其他文件访问点（`swe_fixstar_mag` 走 `fixstars.cat` 已定位，但没有全量 grep `fopen` 的调用方）。

## 7. 产物与脚本

| 文件 | 说明 |
| --- | --- |
| `scripts/spike/spike-wasm-ephemeris.ps1` | 主 spike：emcc 两版 wasm（min/plonly）+ MSVC native + 5 次运行 + sha256 比对 |
| `scripts/spike/spike-wasm-standalone-fs.ps1` + `probe_standalone_fs.c` + `run-standalone-probe.mjs` | probe A/B：standalone + preload（失败）与 standalone + fmemopen（成功），Node 自带最小 WASI 桩 |
| `scripts/spike/spike-mosh-vs-swieph.ps1` + `probe_solcross_dump.c` + `analyze-solcross.py` | 984 节气 MOSEPH/SWIEPH 差异统计 |
| `.artifacts/wasm-ephe/` | `*.out.txt` 5 份运行输出、`solcross-dump.txt`/`solcross-scan.txt` 984 行交节 JD、`standalone/*.wasm` probe A/B 产物（各 16,924 B） |

复跑：`pwsh -File scripts/spike/spike-wasm-ephemeris.ps1 -Clean`（约 3 分钟）、`pwsh -File scripts/spike/spike-wasm-standalone-fs.ps1`、`pwsh -File scripts/spike/spike-mosh-vs-swieph.ps1`。纪律：本轮 `git status` 只新增上述脚本与本文件；`rust/` 零改动（`rust/` 下的 M 项是他人分支的既有改动）。
