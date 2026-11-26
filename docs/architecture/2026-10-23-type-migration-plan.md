# 按类型迁移纲领（A → B → C → D）与技法模块化结构（2026-10-23）

> 依据用户指令（2026-10-23）：**先修缺陷**，然后**按参考工程的四种实现类型、按顺序**把每类技法完整移植并测试完毕；要求**目录结构清晰、每种技法模块化、可以单独找到问题**。
>
> 本文是这条路的**唯一执行纲领**：定义四类边界、目标目录结构、每类的完成判据（DoD）、以及 A 类（当前阶段）的逐技法任务。

## 1. 四类技法边界（来自 docs/parity/2026-10-23-reference-architecture.md）

| 类型 | 参考侧计算位置 | 本仓 kind | 说明 |
| --- | --- | --- | --- |
| **A. Java 原生** | 参考 `astrostudysrv`（Java） | bazi, ziwei, liureng-gods, nongli, calendar | 日界/节气边界语义由 Java 定义，是本轮 54 例红的主战场 |
| **B. Python 厂商引擎** | 参考 `websrv/kentang/*` + `vendor/kin*` | qimen, taiyi, jinkou, wangji, wuzhao, taixuan, jingjue, shenyishu, geomancy, shaozi, tieban, fendjing, beiji, nanji, chunzi, xianqin, qizhengkin（17 kind；+xuanshi 无 kind） | 17 kind + 1 个无 kind 挂载点 |
| **C. Python 核心包** | 参考 `astropy/astrostudy/**`（webchartsrv CORE 挂载） | astrology, synastry, composite, analysis, solarreturn, lunarreturn, harmonic, draconic, relocation, germany, india, secondary, profection, solararc, planetaryarc, zodiacalrelease, chart3d | 预测层是本仓最大空白（无端点级金标） |
| **D. 纯前端 JS** | 参考 `astrostudyui/src/components/**` | lingqijing（+ liuyao, zeri, sanshi, yizhangjing, suzhan, fengshui 无 kind） | BFF 金标不可能覆盖，只能源码 sha256 钉死 + 逐例对拍 |

## 2. 实测现状：本仓 40 kind 的分派归属

`rust/horosa-contract/src/lib.rs:805-846`（`calculate_legacy_at` 的 match）是唯一分派表，实测归属：

| 分派目标 | 覆盖 kind | 行数 |
| --- | --- | --- |
| `bazi_ziwei.rs` | bazi, ziwei | 20 |
| `liureng.rs` | liureng-gods | 432 |
| `nongli_calendar.rs` | nongli, calendar | 972 |
| `qimen.rs` / `taiyi.rs` / `jinkou.rs` / `wuzhao.rs` / `tieban.rs` / `geomancy.rs` | 各 1 | 28 / 87 / 75 / 85 / 696 / 2558 |
| `kin_python.rs` | jingjue, taixuan, shenyishu, wangji | **3613** |
| `shusuan_kinastro.rs` | fendjing, shaozi, nanji, beiji, xianqin, chunzi | **15778** |
| `qizhengkin.rs` | qizhengkin | 1078 |
| `astro_predictive.rs` | zodiacalrelease, profection, solararc, planetaryarc, solarreturn, lunarreturn | **1470** |
| `astro_relative.rs` | india, astrology, synastry, composite | **1290** |
| `astro_derived.rs` | germany, harmonic, draconic, relocation | 761 |
| `analysis.rs` / `secondary.rs` / `chart3d.rs` | 各 1 | 13 / 69 / 8 |
| `horosa-qimen::lingqi_engine` | lingqijing | — |

**结构问题（这就是"不能单独找到问题"的根因）**：`horosa-contract` 30,124 行、18 个模块，其中 4 个文件各自捆绑 4–6 个技法（`shusuan_kinastro` 15,778 行 6 kind、`kin_python` 3,613 行 4 kind、`astro_predictive` 1,470 行 6 kind、`astro_relative` 1,290 行 4 kind）；没有单技法测试入口，金标只能整库跑（1 次 ~300s）。

## 3. 目标目录结构（一技法一文件 + 一技法一测试入口）

```
rust/horosa-contract/src/
├── lib.rs                  # 只留 catalog / validate / map_arguments / calculate_legacy_at 分派
├── kinds/                  # ★ 按参考实现类型分目录，一个 kind 一个文件
│   ├── a-java-native/
│   │   ├── bazi.rs         # 从 bazi_ziwei.rs 拆
│   │   ├── ziwei.rs
│   │   ├── liureng.rs      # 从 liureng.rs 拆（432 行，已较内聚）
│   │   ├── nongli.rs       # 从 nongli_calendar.rs 拆
│   │   └── calendar.rs
│   ├── b-vendor-python/
│   │   ├── qimen.rs  taiyi.rs  jinkou.rs  wuzhao.rs  tieban.rs  geomancy.rs  qizhengkin.rs
│   │   ├── jingjue.rs  taixuan.rs  shenyishu.rs  wangji.rs        # 从 kin_python.rs 拆
│   │   └── fendjing.rs shaozi.rs nanji.rs beiji.rs xianqin.rs chunzi.rs  # 从 shusuan_kinastro.rs 拆
│   ├── c-python-core/
│   │   ├── zodiacalrelease.rs profection.rs solararc.rs planetaryarc.rs solarreturn.rs lunarreturn.rs
│   │   ├── astrology.rs synastry.rs composite.rs india.rs
│   │   └── germany.rs harmonic.rs draconic.rs relocation.rs secondary.rs chart3d.rs analysis.rs
│   └── d-frontend-js/
│       └── lingqijing.rs
└── shared/                 # 跨技法公共件（原 astro_predictive/astro_relative 的内部算法）
    ├── astro_predictive_core.rs   # 已存在的 rotation 等纯函数（:561/:639）
    └── astro_relative_core.rs
```

**单技法测试入口（DoD 的硬机制）**：

1. `cargo test --manifest-path rust/server-rs/Cargo.toml --test bff_goldens` 支持 `HOROSA_GOLDEN_KINDS=bazi,ziwei` 环境变量过滤；
2. `cargo xtask verify-goldens --kinds bazi` 单技法跑，**输出每 kind 一行 `PASS/FAIL cases=n`** 的表（现在只有 "all 39 kinds migrated" 一句）；
3. `cargo xtask verify-goldens --type A` 按类型跑（A/B/C/D 由 `kinds/` 目录名派生，类型表只在本文与目录名两处存在）。

## 4. 四阶段 DoD

**阶段 A（当前）**：
- A1 54 例红中 A 类的 **27 例**（bazi 4 / ziwei 6 / nongli 6 / liureng-gods 6 / calendar 5）全绿；
- A2 5 个技法拆到 `kinds/a-java-native/`，每文件 ≤600 行（超者再分子模块）；
- A3 单技法可跑且 `HOROSA_GOLDEN_KINDS=<kind>` 全绿；`--type A` 输出 5 行 PASS；
- A4 每技法一份结论级断言（已有 conclusion_assertions 逐例 + 5 技法新增边界断言）。

**阶段 B**：17 个 B 类 kind 同样拆文件（另有 xuanshi 挂载点无 kind）；B 类 21 例红修复；`--type B` 17 行 PASS；新增边界例覆盖 b13–b24 全部 B 类。

**阶段 C**：C 类 17 kind 拆文件；C 类 6 例红修复；`task-49` 端点级金标落地（/predict/pd、/predict/native、pc/operations）；A1 审计的 **14 条真缺口**逐条决定"补实现/标 N/A/退休"。

**阶段 D**：7 个前端自算技法（liuyao/zeri/sanshi/lingqijing/yizhangjing/suzhan/fengshui）走"参考 JS sha256 钉死 + 逐例对拍"，参照 `scripts/parity/lingqi-ref.mjs`；每技法一个 `scripts/parity/<tech>-ref.mjs` + 一个 cargo 测试。

## 5. 阶段 A 任务分解（当前批次）

| # | 技法 | 现状模块 | A 类红例 | 动作 |
| --- | --- | --- | --- | --- |
| A-1 | bazi | `bazi_ziwei.rs`(20) → `horosa-bazi`(17 files) | 4 | 拆文件 + 修节气时刻/边界 |
| A-2 | ziwei | `bazi_ziwei.rs` → `horosa-core::ziwei_engine` | 6 | 拆文件 + 修闰月/马落空亡 pattern |
| A-3 | liureng-gods | `liureng.rs`(432) | 6 | 拆文件 + 修节气时刻 |
| A-4 | nongli | `nongli_calendar.rs`(972) | 6 | 拆分 + 修节气时刻/闰月编码 |
| A-5 | calendar | `nongli_calendar.rs` | 5 | 拆分 + 修闰二月编码 |
| A-0 | 机制 | `bff_goldens.rs` / `xtask` | — | `HOROSA_GOLDEN_KINDS` 过滤 + `--kinds/--type` + 每 kind 一行报告 |

## 6. 54 例红按类型分布（本轮"修复缺陷"的分工依据）

| 类型 | 例数 | 明细 |
| --- | --- | --- |
| A | 27 | bazi 4 / ziwei 6 / nongli 6 / liureng-gods 6 / calendar 5 |
| B | 21 | qimen 6 / fendjing 2 / taiyi 4 / wangji 2 / wuzhao 4 / jinkou 1 / shenyishu 1 / nanji 1 |
| C | 6 | astrology 4 / secondary 1 / zodiacalrelease 1 |

五类根因：C1 节气时刻差 1 秒 / C2 节气边界粒度相反 / C3 闰月编码不等价 / C4 整点取整 / C5 Rust 数据缺口（wangji 小满、fendjing 命格）。

> **C1 的定性已在 2026-10-23 定死（见 `docs/parity/2026-10-23-jieqi-exact-port-spec.md`）**：不是"参考侧两种取整口径"，
> 而是同一条 `cnTimeRounded = fromJD(jd + 0.5/86400, tz).toCNString()`（+0.5 秒后按 `swe_jdut1_to_utc` 的秒截断）。
> 我们差 0.0586–0.383 秒的两个来源：①`solve_term` 退出方式与 `BirthJieQi.approach` 不同（不含 fromJD 往返）；
> ②时间串用朴素算术而不是同一个 C 函数（朴素算法与 C 函数差 −0.33~+0.66 秒且随日期变化）。
> 上表 A=27 是 `apps-deploy` 最初归因的例数；**活的数字以 `cargo xtask verify-goldens --type A` 的五行为准**，
> 不要引用历史快照（修程中 nongli 已由 6→1，calendar 边界例实际比 5 多）。

## 7. 门禁与纪律

1. **禁白名单、禁放宽比较器、禁改金标**——54 例是真实实现分歧，只能改 Rust（`docs/architecture/2026-10-22-rust-node-program.md` §8.3）。
2. 每次改动后必须过 `cargo xtask verify-goldens`（1,168 例）与 `conclusion_assertions`（188+779 例级）。
3. `REPLAY_TODAY=(2026,10,23)` 与两份 expected 已随金标同批处理，任何重录必须同批。
4. 单技法拆分不得改变 wire format；拆分提交必须 `cargo test --workspace` 绿。
5. commit 必须带 pathspec（`git add <path>` 后 `git commit -F - -- <path>`）。

## 8. 风险

1. `shusuan_kinastro.rs` 15,778 行拆 6 份是最大机械风险（内部互相引用），建议先做"文件内 section 边界标注 + 按 kind 拆出 public 入口"，再逐块 move。
2. `kin_python.rs` 3,613 行内嵌厂商算法，拆分时若动算法语义会误伤金标；只做 move、不做 rewrite。
3. C5（wangji 小满缺失 / fendjing 命格 0 条）是**数据表缺口**，可能需要在 `horosa-contract/src/data/` 补表，与拆分解耦，可并行。
