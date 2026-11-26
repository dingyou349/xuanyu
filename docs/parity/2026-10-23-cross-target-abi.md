# 跨平台计算核心 ABI（native + wasm32）交付与对拍记录

- 日期：2026-10-23
- 任务：task-72（P0 跨平台核心 ABI / P1 wasm 目标）
- 交付目录：`rust/horosa-core-abi/`、`scripts/abi/`、`web/src/platform/wasmCore.ts`
- 参考根：`docs/architecture/2026-10-23-cross-platform-core-delivery.md`（ABI 设计 §4、精度政策 §5、构建矩阵 §6）、`docs/parity/2026-10-23-toolchain-spike.md`（emcc 编 swisseph 可行性）、`docs/parity/2026-10-23-wasm-ephemeris-spike.md`（MEMFS / fmemopen 实测，apps-deploy S4）

## 1. 结论摘要

| 项 | 结果 | 证据 |
| --- | --- | --- |
| P0 ABI ↔ 库（同目标逐字节） | **377/377 相等** | `cargo test --offline -p horosa-core-abi --test abi_goldens`，逐例比对 C ABI 输出与 `horosa_service::calculate_at` 输出（掩掉 `calculatedAt`） |
| P0 ABI 回放金标（语义相等） | **377/377 全绿**（引擎侧归零后复跑） | 同一次测试打印 `goldens: 377/377 cases · 200 例 374 · 非 200 例 3 · kind 39 · 全样本 6 个`；`test result: ok. 4 passed`，323.91s |
| ABI 单测 | 12 passed | `cargo test --offline -p horosa-core-abi --lib`（alloc/free/now/错误体/双入口一致性） |
| P1 wasm 产物 | **可构建、可加载、可调用**：17,043,405 B，ABI v2 六个导出全通，14 个 wasm 导入全为函数型 | `node scripts/abi/build-wasm.mjs`；sha256 `e30acd7d…70cec81` |
| native 产物 | dll 17,334,784 B / import lib 3,052 B / rlib 278,480 B | `cargo build --offline -p horosa-core-abi --release` exit 0；交付壳请用 `--profile abi`（release 的 `panic=abort` 会让 catch_unwind 失效） |
| P1 跨目标逐字节 | **387 例相等 / 18 个 kind**，星历类 606 例阻塞，29 例引擎侧静默错值单列，未解释不一致 0 | `node scripts/abi/parity-node.mjs`（1022 例 / 39 kind） |

一句话：**C ABI 与库逐字节同源（P0 达成，含金标 377/377）**；wasm 目标的链接链已打通、可加载可调用，但引擎在 wasm32-unknown-unknown 上拿不到星历文件（Rust std 无文件系统），星历类技法在该目标或返回 `ENGINE_ERROR`（诚实失败）或静默错值（`taixuan`，见 §6.2）——两者都不是 ABI 的问题。

## 2. ABI 契约（语义版本 2）

| 导出 | 签名 | 语义 |
| --- | --- | --- |
| `horosa_abi_version` | `uint32_t(void)` | 返回 2；胶水启动时比对，不一致拒绝加载 |
| `horosa_alloc` | `char *(uint32_t len)` | 分配 `len + 1` 字节（多 1 字节供宿主写 NUL），失败 NULL |
| `horosa_free_buffer` | `void(char *ptr, uint32_t len)` | 释放 `horosa_alloc` 的缓冲，`len` 必须一致，NULL 安全 |
| `horosa_set_now_rfc3339` | `uint32_t(const char *now)` | 注入「现在」；成功 1、失败 0（NULL / 非 UTF-8 / 非法 RFC 3339）。wasm 不注入时为 1970 纪元，native 不注入时用系统时钟 |
| `horosa_calculate_json` | `const char *(const char *request)` | UTF-8 JSON 进 / 出，形状与 `POST /api/v1/charts/calculate` 完全一致；NULL / 非 UTF-8 / 坏 JSON 返回 `{"code":"INVALID_INPUT",...}` 而非崩溃 |
| `horosa_free_string` | `void(const char *ptr)` | 释放 `horosa_calculate_json` 的返回值，只能释放一次 |

- 成功体 = HTTP 200 的 body；业务失败体 = HTTP 4xx/5xx 的 body（`{"code":...,"message":...}`），调用方以 body 是否含 `code` 判定；panic 被 `catch_unwind` 收敛成 `{"code":"ENGINE_ERROR"}`。
- 数字保留原始字面量（`serde_json` 的 `arbitrary_precision`）：`1.0`、`9007199254740993`、`1E+400` 原样穿过，调用方不得 parse 后再 stringify。
- **v1 → v2 只增不改**：v1 三函数（version / calculate_json / free_string）签名与语义未变；v2 新增 `horosa_alloc` / `horosa_free_buffer`（wasm 不能传指针进内存）与 `horosa_set_now_rfc3339`（wasm 读不到宿主时钟，且跨目标逐字节比较必须钉住 `calculatedAt`）。头文件 `rust/horosa-core-abi/include/horosa_core_abi.h`（53 行）已写成 v2。

## 3. 同一语义的两个目标

- native：`calculate_json` → `horosa_service::calculate` / `calculate_at`（与 axum `:8090` 的 `/api/v1/charts/calculate` 同一路径）。
- wasm32：`horosa-service` 依赖 axum/tokio/sqlx 编不进 wasm，故本 crate 用 target-specific 依赖——wasm 段只依赖 `horosa-contract`，并把 `calculate_at` 的外壳逐行照抄到 `rust/horosa-core-abi/src/envelope.rs`（`validate` → `has_legacy` → `calculate_legacy_at` → 包 `{kind,name,params,coreVersion,result,calculatedAt}`），两个目标共用这一份。
- 做减法确认：`horosa-service/src/lib.rs:1520` 的 `calculate_at` 除「解析 params → 调 `calculate_legacy_at` → 包外壳」外无别的语义（无 resultMeta、无特判分支），故外壳复制不是第二套语义；native 侧 377 例逐字节相等把两份钉在一起。

## 4. 构建与复跑

```bash
cargo build --profile abi -p horosa-core-abi --example dump_native   # native 对拍转储器（panic=unwind 保留 catch_unwind）
node scripts/abi/build-wasm.mjs                                      # staticlib + emcc 两步
node scripts/abi/parity-node.mjs                                     # 跨目标逐字节 + 负例 + 新鲜度门
```

为什么两步（两个坑都已封进脚本）：

1. cc-rs 默认给 emcc 传 `--target=wasm32-unknown-unknown`，emcc 报 `emcc: error: unsupported target`；rust-lld 直接链接又缺 35 个 libc 符号（`fopen`/`malloc`/`getenv`/`__errno_location`/`strdup` 等）。解法：`CRATE_CC_NO_DEFAULTS=1` + `CC_wasm32_unknown_unknown` / `AR_wasm32_unknown_unknown` / `CFLAGS_wasm32_unknown_unknown` 指向 emcc，先出 staticlib（28,200,482 B，约 3–4 分钟），再交 emcc 统一链 emscripten libc。
2. emsdk 自带 wasm-opt（版本 118）不认 emcc 传的 `--enable-bulk-memory-opt`，链接末尾 binaryen 后处理报错——但 **.wasm 已完整写出**；`emcc` 本身**没有** `--no-wasm-opt` 开关。解法：`build-wasm.mjs` 记录起始时间，emcc 返回非 0 时若产物存在且 mtime ≥ 起始时间，则打印警告并 exit 0，否则透传失败。另：Windows 下 `spawnSync` 直接跑 `emcc.bat` 会**无声失败**（status=null），必须 `shell: process.platform === "win32"`。

## 5. 对拍矩阵

### 5.1 P0（native ABI ↔ native 库，逐字节）

| 口径 | 例数 | 结果 |
| --- | --- | --- |
| ABI 输出 vs `horosa_service::calculate_at` 输出（掩 `calculatedAt`） | 377 | 377/377 逐字节相等 |
| 200 例响应 vs 金标（语义比较，排除 `calculatedAt` / `coreVersion`） | 377 | 377/377 通过（200 例 374 + 非 200 例 3） |

### 5.2 P1（native ABI ↔ wasm32 ABI，逐字节）：1022 例 / 39 kind

| 组 | kind（例数） | 结果 |
| --- | --- | --- |
| 逐字节相等 | 18 个 kind：taiyi 40/40、zodiacalrelease 40/40、jinkou 39/39、jingjue 29/29、beiji 24/24、chunzi 24/24、fendjing 24/24、geomancy 24/24、nanji 24/24、shaozi 24/24、shenyishu 24/24、tieban 24/24、xianqin 21/21、wangji 18/18，以及 chart3d 2/32、harmonic 2/34、secondary 2/29、wuzhao 2/40 | **合计 387 例**，无 1 例字节差 |
| 星历阻塞（wasm 返回 ENGINE_ERROR，诚实失败） | 20 个 kind 全部：analysis、astrology、bazi、calendar、composite、draconic、germany、india、liureng-gods、lunarreturn、nongli、planetaryarc、profection、qimen、qizhengkin、relocation、solararc、solarreturn、synastry、ziwei；另 chart3d/harmonic/secondary/wuzhao 的其余例 | **合计 606 例** |
| 引擎侧已定性静默错值 | taixuan 29/29 | **29 例单列**（§6.2），默认判 FAIL，不计入相等 |
| 未解释不一致 | — | **0** |

负例（装置自检，必须成立）：跨例比较 5/5 不相等；篡改请求数字字节后响应变化 = true（探针用例 `beiji/b01`）；换 `now` 后 `calculatedAt` 变化 = true。新鲜度门：`rust/` 下任一源文件比产物新即 exit 2（本轮 rebuild 后 `stale=false`）。

> **后续（task-84）**：wasm 侧已通过 `horosa_ephemeris_add` + `fmemopen` 注入星历，上面的 606 例星历阻塞已归零；新实测数字、文件清单与残余 libm-drift 见 [2026-10-23-wasm-ephemeris-landed.md](./2026-10-23-wasm-ephemeris-landed.md)。本节表格保留为 task-72 当时的历史快照。

### 5.3 cross-target 门禁规则（含 1 ULP 情形）

- PASS 判据：①逐字节相等例数 ≥ `--min-cases`（默认 100）②未解释不一致 = 0 ③libm-drift = 0 且 ULP_DIFF ≤ `--max-ulp`（默认 0）④三条负例成立 ⑤新鲜度门通过。
- 2026-10-23 起 `--allow-engine-degraded` 已删除（taixuan 静默错值由 rust-engine 修好，见 §6.2 更新行）；新增的 `libm-drift` 桶同样**不可放行**，只用于把「跨 CRT 超越函数末位差」写清根因。
- 若将来出现 **1 ULP 级数值差**（native MSVC libm vs emscripten libm，实测 `P_sun_b13` 314.9992051019313 vs …135，约 2e-10 角秒；`/Od` 与 `/O2` 输出完全相同，故不是优化级别问题）：**不得放宽容差比较**，应单列 `ULP_DIFF` 并统计条数（只允许 0 增长）。当前 387 例全为逐字节相等，`ULP_DIFF = 0`；分桶逻辑尚未实现（无触发样本），列为门禁待办。

## 6. 星历阻塞

### 6.1 诚实失败：606 例 ENGINE_ERROR

```bash
node scripts/abi/build-wasm.mjs
node scripts/abi/parity-node.mjs --per-kind 1 --min-cases 0
# wasm 侧星历类请求的响应体：
# {"code":"ENGINE_ERROR","message":"Missing packaged ephemeris data: set HOROSA_EPHE_PATH or call set_data_path()"}
```

根因链（有行号）：`rust/horosa-ephe/src/lib.rs:200-206` `validate_data_path` 用 `std::fs` 检查 `sepl_18.se1`/`semo_18.se1`；`:218-227` `EphemerisSession::new` 取已配置路径否则 `default_data_path()`；`:179-198` 顺序为 `HOROSA_EPHE_PATH` → `<crate>/resources/ephe` → `web/src-tauri/resources/ephe`（native 正是靠最后这一处）。wasm32-unknown-unknown 的 Rust std 没有文件系统与环境变量，且 `set_data_path` 也要过 `validate_data_path`，故任何路径都不可接受。

### 6.2 静默错值：taixuan 29/29（引擎侧缺陷，已定性，非 ABI）

- 现象：wasm 返回 200，但 `result.ganzhi.year` / `month`（及 `sections[0].rows[2..3]`、`snapshot`）与 native 不同；日柱/时柱/农历/冬至等全部一致。
- 实测规律（29/29 全中）：wasm 的**月支恒为「寅」**、**年柱恒为 `year-1` 的干支**（例：1990-05-18 native 庚午/辛巳 vs wasm 己巳/丙寅；1984-02-04 native 癸亥/乙丑 vs wasm 癸亥/甲寅）。
- 代码链：`rust/horosa-contract/src/kin_python.rs:1131` 调 `tx_year_month_pillars`；后者 `:885` `tx_terms()` 用 `let Ok(terms) = horosa_bazi::traditional_solar_terms::compute_solar_terms(...)`——**把 Err 吞成空表**；该函数 `rust/horosa-bazi/src/traditional_solar_terms.rs:43-46` 第一行就 `EphemerisSession::new(None)?`，wasm 上必然失败。空表 → `:976-980` `unwrap_or(0)` 使 month_branch=0 → `:999` `(0+2)%12=2=寅`；`:981-990` 立春查不到 → `_ => year - 1`。
- 对比：同文件 `:2573`、`:1788`、`:2629`、`:2922` 走 `horosa_bazi::sxtwl_jieqi::*`（表用 `include_bytes!("../data/sxtwl-jieqi.bin")` 编译期嵌入，wasm 可用），所以 shenyishu/fendjing/wangji 等不受影响——**只有依赖 Swiss 的节气路径（taixuan 年/月柱）在 wasm 上静默降级**。
- 修复归属：`rust-engine`（`rust/horosa-contract/src/kin_python.rs`）。建议让 `tx_terms` 失败上抛 → wasm 上 taixuan 变成诚实的 `ENGINE_ERROR`（归入 §6.1），而不是返回错值。**本轮不改引擎**（不在 task-72 写域）。

## 7. P1 解除阻塞的路线（apps-deploy S4 实测结论，尚未实现）

| 项 | 结论 |
| --- | --- |
| MEMFS 预载 | `-sSTANDALONE_WASM=1 --no-entry` 下 `--preload-file` **不打包数据**（probe A：wasm 仍 16,924 B，`fopen("/ephe/sepl_18.se1")` 返回 NULL）→ 当前 ABI 形态直接用不了 |
| 最小改法 | (a) `rust/horosa-ephe/src/lib.rs` 在 `target_arch="wasm32"` 下跳过 `std::fs` 校验与 `canonicalize`；(b) `rust/horosa-ephe/native/horosa_swiss_io.c` 的 fopen 兼容层加 `__EMSCRIPTEN__` 分支，把 .se1 字节走内存 blob → `fmemopen`（probe B：standalone wasm 里 `fmemopen` 可用，FMEMOPEN_RESULT=16） |
| 星历数据量 | 只需 3 个文件：`sepl_18.se1` 484,061 + `semo_18.se1` 1,304,771 + `fixstars.cat` 106,145 = 1.81 MiB raw / 1.62 MiB gz9，相对现产物 17,043,405 B 约 +10.6%（整目录 120.88 MiB 只需 1.4%，不要整体打包） |
| Moshier 退化 | **不可接受**：1990–2030 的 984 个节气交叉点中秒级字段 46.24% 不同、分钟桶 1.32% 翻转（2011 大雪 11:28:59.76 vs 11:29:00.53）；金标 jieqiTime 精确到秒 ⇒ 不能用 MOSEPH 替代 SWIEPH |
| 当前 ABI 用到的星历文件 | 只用 `sepl_18.se1` + `semo_18.se1`；`fixstars.cat` 仅在 fixstar 相关 API 暴露后需要（当前 ABI 未暴露） |

## 8. 已知限制与风险

| 项 | 影响 | 处置 |
| --- | --- | --- |
| wasm 无星历文件 | 20/39 kind 完全不可用、4 个 kind 部分可用；taixuan 静默错值 | §6、§7；需先做 §7 最小改法再评估 |
| wasm 体积 17,043,405 B（staticlib 28 MB） | 首屏下载成本高 | 未做 `-Oz`/分包/按需加载；由 shell 决定放置策略 |
| `calculatedAt` 在 wasm 上由宿主注入 | 不注入时是 1970 纪元 | 对拍与生产都由胶水调 `horosa_set_now_rfc3339`；这是跨目标逐字节比较成立的前提 |
| 并发开发导致产物不同源 | 会看到「假差异」（见 §9） | 新鲜度门：`rust/` 下任何源文件比任一产物新即 exit 2（`--allow-stale` 才继续） |
| `tests/abi_goldens.rs` 用 `#[path]` 复用 `rust/server-rs/tests/support/reference_anomalies.rs` | 跨 crate 复用，server-rs 改测试结构会连带影响 | 技术债：后续移到独立 crate 或让 server-rs 暴露 lib 目标；本轮不动 server-rs |
| 历史记录：引擎未归零时曾 367/377 | 10 例红（qimen b13-b19、taiyi b13/b17/b18 等），与既有门 `bff_goldens` 同源 | 该批已由 rust-engine 修完并入库（564500a），本文件 §1/§5.1 已按复跑 377/377 更新；保留此条只为解释历史日志 |

## 9. 「假差异」排障样例（保留）

首轮 `--per-kind 3` 抽样时 `taixuan/b01`、`fendjing/b03` 两侧都 200 但字节不同，差异正好落在立春边界干支；native 连跑两次完全一致（排除 HashMap 迭代序）。查 mtime 即真相：native 转储器 06:56:53、wasm 06:48:48，而 `rust/horosa-bazi/src/sxtwl_jieqi.rs` 是 06:55:35 才新增的——**两个产物来自不同源码快照**。重建后 `fendjing 24/24` 全等，证明那是假差异；`taixuan` 重建后仍 29/29 不一致，才是真问题（§6.2）。

## 10. 复跑清单（验收用）

```bash
cargo test --offline -p horosa-core-abi --lib                   # 12 passed
cargo test --offline -p horosa-core-abi --test abi_goldens      # 377/377 逐字节 + 金标 377/377（约 5.4 分钟）
cargo build --profile abi -p horosa-core-abi --example dump_native
node scripts/abi/build-wasm.mjs                                 # 约 4 分钟（含 staticlib 编译）
node scripts/abi/parity-node.mjs                                # task-72 当时：387 相等 / 606 阻塞 / 29 引擎侧已定性 → FAIL exit 1
node scripts/abi/parity-node.mjs --allow-stale                  # task-84 之后：星历注入生效，数字见 landed 文档（并发开发时先加 --allow-stale）
# 若 rust/ 下有源文件比产物新（并发开发常态），上述命令先 exit 2（STALE）；确认后加 --allow-stale 再跑
cd web && npx tsc --noEmit                                      # 胶水类型检查（web/src/platform/wasmCore.ts 148 行）
```

交付物行数：`src/lib.rs` 313、`src/clock.rs` 136、`src/envelope.rs` 114、`include/horosa_core_abi.h` 53、`tests/abi_goldens.rs` 456、`examples/dump_native.rs` 28、`Cargo.toml` 31；`scripts/abi/build-wasm.mjs` 105、`scripts/abi/parity-node.mjs` 370；`web/src/platform/wasmCore.ts` 148。
