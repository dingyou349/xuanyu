# 项目结构审计（2026-10-20）

> 目标结构一句话：**一个 Rust 计算库 + 两个薄壳（Tauri 桌面 / axum BFF）+ TS 只做渲染与调度**。
> 本文是"现状 → 目标"的判定书，所有数字均由 `node scripts/audit/structure-audit.mjs` 与 `git ls-files` 实测（生成时间 2026-10-19T19:09Z，扫描 2211 个代码文件 / 64.9MB）。

---

## 0. 结论摘要

| # | 问题 | 实测证据 | 处置 |
|---|---|---|---|
| P1 | **算法被装进了壳里**：`web/src-tauri`（crate `horosa`）197 个文件 3.7MB 装着全部算法，而 `rust/horosa-engine` 反向依赖它（`horosa_lib = { package="horosa", path="../../web/src-tauri" }`），契约层 `contract/*` 却在 horosa-engine 内 | `web/src-tauri/src/lib.rs` 1252 行、146 个 `mod` 声明；`rust/horosa-engine/Cargo.toml` 反向 path 依赖 | 新建 `rust/horosa-core`，两壳只转发（task-37） |
| P2 | **两张分派表**：桌面端 `calculate_chart`（`web/src-tauri/src/lib.rs:519-554`）只认 **11** 个 kind；BFF 已能算 **25** 个（39 个里的 25 个金标全绿） | 桌面 = bazi/ziwei/astrology/natal/pc-astro-natal/india/canping + {qimen,taiyi,fenzhi,lingqijing,chart3d}；BFF MIGRATED 25 项见 `rust/server-rs/tests/bff_goldens.rs:21-26` | 同一 `dispatch(kind,…)`（task-37） |
| P3 | **前端仍在本地算**：184 个前端算法模块 / 518 条引用边 / 2.77MB，含 4 套历法（`lunar-javascript` 等） | `scripts/audit/frontend-calc-baseline.json`（棘轮基线） | 按域逐波删改走 `calcBridge`（task-29/30/31…） |
| P4 | **僵尸体积大**：未跟踪 13.9GB（`.data` 12GB / `.runtime` 1.1GB / 第三方快照 563MB），另有被跟踪的构建产物与日志 | `du` 实测（见 §5） | 物理删除 + `git rm --cached` + `.gitignore`（task-32） |
| P5 | **一次性脚本淹没正式目录**：`scripts/` 425 个 tracked 文件，其中 `scripts/ai-oracle/` 157 个补丁脚本、`scripts/generate-*-oracle.cjs` 一族 | `ls -R scripts` | 归档到 `scripts/archive/`（task-33） |

---

## 1. 规模底数

### 1.1 Git 跟踪文件（按顶层目录）

| 目录 | tracked 文件 | 职责 | 判定 |
|---|---:|---|---|
| `web/` | 2824 | 前端（React 19 + TS）+ `web/src-tauri`（原算法宿主） | 保留；算法迁出 |
| `scripts/` | 425 | 迁移期 oracle/审计/补丁脚本 | 分类归档 |
| `pc-ui/` | 388 | PC 端 UI（含 `vendor/` 279 文件 3.0MB） | 保留（独立产品线） |
| `docs/` | 228 | 架构/平权/交接文档 | 保留 |
| `rust/` | 157 | Rust 引擎与子库 | 保留并重构 |
| `backend/` | 61 | 旧后端迁移资料 | 归档 |
| `.artifacts/` | 45 | 审计/验证产物（gitignored） | 保留白名单 |
| `apps/` | 44 | Android / Harmony 壳（22.7MB / 12.0MB，多为 web 资源拷贝） | 只留源码 |
| `pc-contract/` | 15 | PC 端契约样本 | 保留 |
| `artifacts/` | 5 | 历史 oracle | 待批 |
| `deploy/` | 2 | 部署脚本 | 保留 |

### 1.2 代码体积（仅 8 个扫描根，排除 node_modules/target）

| 根 | 文件 | 体积 |
|---|---:|---:|
| `apps/android` | 23 | 22.7 MB |
| `web/src` | 1264 | 14.8 MB |
| `apps/harmony` | 22 | 12.0 MB |
| `web/src-tauri` | 197 | 3.7 MB |
| `rust/horosa-engine` | 22 | 3.2 MB |
| `pc-ui/vendor` | 279 | 3.0 MB |
| `scripts/parity` | 2 | 0.8 MB |
| `scripts/ai-oracle` | 157 | 0.5 MB |
| `rust/kinperchart` | 28 | 0.3 MB |
| `rust/astrostudycn` | 14 | 0.1 MB |

---

## 2. Rust 侧现状

### 2.1 crate 清单

| crate | 路径 | .rs | 体积 | 角色 |
|---|---|---:|---:|---|
| `horosa` | `web/src-tauri` | 197 | 3.7 MB | **算法宿主 + Tauri 壳（要拆）** |
| `horosa-engine` | `rust/horosa-engine` | 22 | 3.26 MB | 契约层 `contract/*` + 39 kind CATALOG |
| `horosa-server` | `rust/server-rs` | 3 | 25 KB | axum BFF（`/api/v1/*`） |
| `kinperchart` | `rust/kinperchart` | 28 | 327 KB | 星盘对象/相位/尊贵/恒星（chart_obj 26/26） |
| `astrostudycn` | `rust/astrostudycn` | 14 | 148 KB | 八字/紫微 Java 口径（GodRule/hashset 顺序） |
| `kintaiyi` | `rust/kintaiyi` | 4 | 125 KB | 太乙 |
| `kinjinkou` | `rust/kinjinkou` | 2 | 28 KB | 金口诀 |
| `kinwuzhao` | `rust/kinwuzhao` | 0 | — | **空壳（无 Cargo.toml）**，只有 PORTING.md 计划 |

### 2.2 契约层 `rust/horosa-engine/src/contract/`

| 文件 | 行数 | 说明 |
|---|---:|---|
| `shusuan_kinastro.rs` | 15754 | 数算 8 流派（含大表） |
| `kin_python.rs` | 3613 | 荆诀/太玄/忘机/五兆/神易数/地占 |
| `astro_predictive.rs` | 1353 | 推运族（profection/solararc/planetaryarc/solarreturn/lunarreturn/zodiacalrelease） |
| `astro_relative.rs` | 1243 | astrology/india/synastry/composite |
| `nongli_calendar.rs` | 972 | 农历/黄历 |
| `mod.rs` | 907 | CATALOG/validate/java_args/dispatch |
| `astro_derived.rs` | 477 | germany/harmonic/draconic/relocation |
| `goldens.rs` | 147 | 金标读取与 `assert_kind` |
| 其余（`qimen.rs` 28、`taiyi.rs` 87、`jinkou.rs` 75、`secondary.rs` 69、`bazi_ziwei.rs` 16、`chart3d.rs` 8、`analysis.rs` 13） | — | 多为**转发薄壳**（真正的实现在 `web/src-tauri`） |

> 注意：`bazi_ziwei.rs`（16 行）与 `chart3d.rs`（8 行）是纯粹的一行转发——它们的存在恰恰证明算法在另一侧，是 R1 结构收敛的直接依据。

### 2.3 金标进度

- `cargo test --offline --test bff_goldens`：**25/39 kind 全绿，549/779 例**；报告 `.artifacts/bff-golden-report.json`。
- 未绿 14 kind（230 例）：`astrology 0/19`、`composite 0/12`、`synastry 0/12`、`solarreturn 0/16`、`lunarreturn 0/16`、`draconic 0/19`、`harmonic 0/24`、`relocation 0/14`、`liureng-gods 0/12`、`chunzi 0/12`、`qizhengkin 0/12`、`tieban 0/12`、`geomancy 0/18`、`wuzhao 0/32`。

---

## 3. 前端现状

### 3.1 本地算法分布（184 模块 / 518 边 / 2.77MB）

| 模块 | 体积 | 归属 |
|---|---:|---|
| `web/src/platform/zeri/liurengMainCore.js` | 153.7 KB | 六壬（待迁 Rust） |
| `web/src/platform/qimen/DunJiaCalc.js` | 145.8 KB | 奇门（task-29 删除） |
| `web/src/platform/fengshui/fengshuiEngine.js` | 73.8 KB | 风水（无后端 kind） |
| `web/src/platform/sanshi/sanshiUnitedCore.js` | 70.6 KB | 三式合一（task-31） |
| `web/src/platform/zeri/conditionTypes.js` | 57.6 KB | 择日条件（判定层，可保留） |
| `web/src/platform/zeri/baziLunarLocal.js` | 57.4 KB | 八字历法（task-30 删除） |
| `web/src/xuanshi/xuanshiBackendEngine.ts` | 53.4 KB | 玄学后端桥（需重写） |

### 3.2 无后端 kind 的大域（需新增 Rust kind 或并入既有 kind）

`fengshui 860KB`、`liuyao 696KB`、`acg 409KB`、`liureng 371KB`、`horary 328KB`、`election 321KB`、`suzhan 312KB`、`yizhangjing 239KB`、`mundane 179KB`、`calendar 126KB`、`babylon 128KB`、`yanqin 79KB`、`reader 77KB`、`xiaochengtu 61KB`、`tongshefa 43KB`。
→ 这些是「TS 只渲染」的**主要剩余工作量**，必须按 `docs/architecture/2026-10-20-new-kind-migration-template.md` 的模板逐域迁 Rust。

### 3.3 重复实现（同一算法多份）

| 算法 | 份数 | 位置 |
|---|---|---|
| 农历/节气 | 4 | `lunar-javascript`（npm）、`baziLunarLocal.js`、`platform/calendar/**`、Rust `nongli_calendar.rs` |
| 奇门排盘 | 2 | `DunJiaCalc.js`（JS 7 模式）vs Rust `qimen_*.rs`（132/132 金标） |
| 六壬 | 2 | `liurengMainCore.js` vs 后端待补 `liureng-gods` |

---

## 4. 目标结构树

```
horosa-mobile/
├─ rust/
│  ├─ horosa-core/          # ★新：唯一算法库（算法 + contract/* + dispatch(kind,…) + supported_kinds()）
│  ├─ horosa-engine/        # 薄壳：BFF 信封（{kind,name,params,coreVersion,result,calculatedAt}）+ 金标测试
│  ├─ server-rs/            # 薄壳：axum /api/v1/{health,modules,charts/calculate}
│  ├─ kinperchart/ kintaiyi/ kinjinkou/ astrostudycn/   # 领域子库（被 core 依赖）
│  └─ kinwuzhao/            # 空壳：要么补 Cargo.toml 实现五兆，要么删除
├─ web/
│  ├─ src/                  # 只渲染 + 调度；唯一计算入口 platform/calcBridge.ts
│  └─ src-tauri/            # 薄壳：tauri 命令/窗口/插件，calculate_chart → horosa_core::dispatch
├─ apps/{android,harmony}/  # 打包壳（只留源码，产物 gitignore）
├─ pc-ui/  pc-contract/     # PC 产品线（独立保留）
├─ scripts/
│  ├─ audit/                # 活工具：structure-audit / check-no-frontend-calc / ui-probe
│  ├─ parity/               # 平权校验工具（去 .cache）
│  └─ archive/<YYYY-MM>/    # 冻结的一次性脚本 + README 索引
├─ docs/{architecture,parity}/
└─ .artifacts/              # 只保留 bff-golden-report.json / structure-audit.json / frontend-calc-guard.json
```

**依赖方向（唯一允许）**：`kinperchart…` ← `horosa-core` ← {`horosa`(Tauri 壳), `horosa-engine` ← `server-rs`}。
任何反向依赖都是缺陷。

---

## 5. 僵尸与冗余清单

### 5.1 未跟踪大目录（13.9GB，建议物理删除）

| 路径 | 体积 | 文件数 | 判定 |
|---|---:|---:|---|
| `.data/` | 12.1 GB | 55851 | 迁移期 parity 临时数据（`horosa.mv.db` 63MB、`backend-parity-audit` 3.8GB）→ 删 |
| `.runtime/` | 1.1 GB | 16127 | 旧 Java/Python 运行时（目标态零依赖）→ 删 |
| `Horosa-Web-App-comprehensively-improved-Windows/` | 563 MB | 5684 | 参考端源码快照 → 归档或删（口径已固化为 `docs/parity/*` 与金标） |
| `.artifacts/` | 538 MB | — | 只留 3 个 json |
| `artifacts/` | 387 MB | — | 历史 oracle，待批 |
| `.tools/` | 18.9 MB | — | 删 |
| `.vite/`、`.claude/` | — | — | 删 |

### 5.2 被跟踪但不应入库

- `apps/android/app/build/**`（`mergeDebugAssets` 里整份 web 拷贝）、`apps/android/*.log`、`apps/harmony/**/rawfile/web/...`（同上）。

### 5.3 代码僵尸（331 个零入度）

| 类别 | 数量 | 说明 |
|---|---:|---|
| Rust 真孤儿 | **2** | `web/src-tauri/src/python_unicode14.rs` 15.6KB、`web/src-tauri/src/india_source_value.rs` 5.4KB（无 `mod` 链可达，编译期不展开） |
| JS/TS 高置信零入度 | 312 | 含 `scripts/parity/.cache/qimen-adapter.cjs` 771KB（构建缓存）、`scripts/generate-*-oracle.cjs` 一次性生成器族 |
| apps/ 低置信 | 17 | 由原生清单（`module.json5`/AndroidManifest）引用，静态图看不到 |

> Rust 侧干净是本次审计的好消息：22 个"疑似孤儿"经 `mod` 图复算后只剩 2 个真孤儿（`tests/*`、`examples/*` 各自是 crate 根，不参与 lib 的 mod 链）。

### 5.4 仓库根杂物

`examine.js`、`examine2..10.js`、`pelican-bicycle.html`、`.pelican-crop.jpg`（均未跟踪，直接删）。

---

## 6. 分波计划与任务映射

| 任务 | 波次 | 域（写范围） | owner | 依赖 |
|---|---|---|---|---|
| **task-37** | **R1（最高优先）** | `rust/horosa-core`、`rust/horosa-engine`、`rust/server-rs`、`web/src-tauri` | fix-native-entry | — |
| task-29 | W1 | `web/src/platform/qimen/**`、`platform/zeri/qimen*`、奇门渲染 | fix-frontend-orphans | — |
| task-30 | W2 | `platform/ziwei|bazi|shusuan/**`、`zeri/bazi*`、`zeri/ziwei*` | audit-frontend-parity | — |
| task-31 | W3 | `platform/calendar|sanshi|taiyi/**` | —（待派） | **task-37** |
| task-32 | W4 | `.gitignore`、`apps/**`、`.artifacts/**` | audit-mobile-layout | — |
| task-33 | W5 | `scripts/**`、`web/src-tauri/src` 一次性文件、`docs/` | audit-native-gaps | — |
| task-34 | W6 | 新 kind 模板（小成图/骰子试点）+ `contract/**` | fix-frontend-localize | — |
| task-35 | W7 | `contract/shusuan_kinastro.rs`（liureng-gods 12/12） | fix-chart3d-nodes | — |
| task-36 | W8 | `contract/astro_relative.rs`、`astro_predictive.rs`、`kinperchart` | fix-astro-studio | — |

**排序理由**：W1/W2 的两端（桌面 + BFF）都已能算 qimen/bazi/ziwei，可立即删前端算法；W3 的 calendar/nongli 桌面端尚不可达，必须等 R1 的统一分派落地，否则删掉前端本地历法会让桌面端功能丢失。

---

## 7. 验收护栏（四条，缺一不可）

1. **`node scripts/audit/check-no-frontend-calc.mjs`**：棘轮守卫。基线 184 模块 / 518 边；**只许减不许增**，`--prune` 收缩，禁止 `--update` 上抬。
2. **`cargo test --offline --test bff_goldens`**：25 个 MIGRATED kind 必须 100%，任何时候不得回归。
3. **`npx tsc --noEmit -p web`** + 前端构建：任何一波删除后必须通过。
4. **`node scripts/audit/structure-audit.mjs`**：每波结束后重跑，确认零入度文件数单调下降、Rust 不可达文件保持 0（除已知 2 个待删）。

---

## 8. 风险与未决

| 风险 | 影响 | 缓解 |
|---|---|---|
| R1 一次性搬 197 个 Rust 文件 | 编译大面积红、金标回归 | 分 3–5 批、每批 `cargo build` + `cargo test --lib bazi`（基线 30 passed/1 pre-existing failure）+ 全量 `bff_goldens` |
| 桌面端参数口径 ≠ BFF `java_args`（arcminute 字符串 `lat:"39n54"`、options 展平、`ad=1`） | 同一 kind 两端结果不同 | 统一 dispatch 时必须走同一参数桥，抽样对齐 qimen/bazi/ziwei/germany 各 2 例 |
| 月家奇门无后端实现（`qimen_core_contract.rs:1502` `unsupportedByKinqimen:["月家完整盘"]`） | 删前端算法后该功能下线 | 产品确认：下线并在 UI 标注不可用（禁止本地兜底） |
| 13 个大域（fengshui/liuyao/acg/liureng/horary…）无后端 kind | "TS 只渲染"无法一次达成 | 按 `new-kind-migration-template.md` 逐域迁移，先小成图/骰子试点 |
| `pc-ui` 与 `web` 双前端重复 | 维护成本翻倍 | 本阶段保留；待 Rust 单源稳定后评估合并 |
