# 2026-10-23 金标用例扩充设计方案（D4）

> **状态（2026-10-23 追加）**：本设计已由 task-41 阶段 2 落地 —— 金标换成 1,168 例，录制器 / xtask /
> `REPLAY_TODAY` / `m0.sh` 同步改完，但门禁实跑 **1,114/1,168**（54 例红，5 类真实实现分歧）。落地细节与红例
> 分类见 `docs/parity/2026-10-23-golden-expansion-execution.md` §10；本文档保留为「扩充设计」原始方案，未回改。
>
> 设计阶段纪律（历史）：只做「设计 + 2 个 kind 试录 + 落地方案」，**没有**改 `rust/server-rs/tests/goldens/`，
> 没有改 `scripts/conclusion-assertions/*`，没有 commit。所有试录产物在 `.artifacts/golden-expansion/`。
> 证据一律给 `相对路径:行号`；标「推测」的地方未验证。

## 0. 一句话结论

现状 39 kind / 779 例的瓶颈不是「链路不可信」而是**广度**：用未改动的录制脚本重录 qimen(132 例) + ziwei(12 例)
两轮，144/144 例响应与仓库既有金标**逐字节相同**、两轮自身**完全确定**，说明扩充可以沿用现有录制链路；
按「边界簇 12 例 + 分级配额 + 专属极值/负例」扩到 **1,168 例（+389）约 21.6 分钟、gz 体积 14.47MB → 21.09MB（+7.29MB）**，
统一 +12 例的粗放方案是 1,270 例 / 26.34MB，推荐前者。
唯一的硬约束是 `REPLAY_TODAY`（`rust/server-rs/tests/bff_goldens.rs:40`）与 `generatedAt` 的强校验
（`bff_goldens.rs:145-149`）：**重录当天必须同步改常量**，否则 39 kind 全红。

## 1. 现状盘点（实测，非估计）

| 指标 | 实测值 | 证据 |
| --- | --- | --- |
| 金标 kind 数 | 39（catalog 40 条，lingqijing 无 BFF 金标） | `rust/server-rs/tests/bff_goldens.rs:21-28`、`:34` |
| 金标用例数 | 779 | `rust/xtask/src/main.rs:247`、`scripts/ci/m0.sh:7` |
| goldens 目录 | 40 个 `*.json.gz` + `SUMMARY.json` | `ls rust/server-rs/tests/goldens` |
| gz 体积合计 | 14,467,773 B（13.8 MiB） | 本机统计（`.artifacts/golden-expansion/golden-stats.cjs`） |
| 原始响应合计 | 55,727,098 B | 同上 |
| 平均 gz 成本 | 18,572 B/例（0.5KiB qimen ~ 188.6KiB wangji） | 同上 |
| 每 kind 例数 | 2 kind 仅 8 例（bazi/india）、19 kind 12 例、其余 12~132 | `SUMMARY.json` |
| 负例数量 | **全库仅 1 条**（secondary 的一个 400） | `SUMMARY.json` 各 kind status 直方图 |
| 样本基底 | 固定 b01–b12 十二个生日 | `scripts/generate-bff-goldens.py:34-47` |
| 录制入口 | `python scripts/generate-bff-goldens.py --kinds ...`，OUT 硬编码 | `scripts/generate-bff-goldens.py:31` |
| 回放常量 | `REPLAY_TODAY=(2026,10,19)` | `bff_goldens.rs:40` |
| 核心指纹 | `90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30` | `SUMMARY.json`、`.runtime/active-core.json` |

短板集中在三处：①每个 kind 只覆盖「12 个普通生日 × 少量选项」，节气/闰月/跨年/极端经纬度几乎为零；
②负例 1 条，拒绝面等于没测；③选项极值（层数、阶数、枚举）只有金标里出现的值，没有边界。

## 2. 逐 kind 扩充矩阵（39 行）

分级口径：**单例 gz 成本** ≥30KiB 记 H（配额 +6）、10~30KiB 记 M（+9）、<10KiB 记 L（+12）；
「专属」= 该 kind 特有的极值/负例/选项边界（见 §4）。所有新增例 **append 到 cases 末尾**（理由见 §6 顺序风险）。

| kind | 现例数 | 单例KiB | tier | 边界例 | 专属例 | 建议例数 |
| --- | --- | --- | --- | --- | --- | --- |
| analysis | 19 | 1.9 | L | +12 | +0 | 31 |
| astrology | 19 | 43.9 | H | +6 | +0 | 25 |
| bazi | 8 | 163.3 | H | +6 | +4 | 18 |
| beiji | 12 | 2.3 | L | +12 | +0 | 24 |
| calendar | 12 | 2.0 | L | +12 | +0 | 24 |
| chart3d | 24 | 47.6 | H | +6 | +2 | 32 |
| chunzi | 12 | 6.8 | L | +12 | +0 | 24 |
| composite | 12 | 32.2 | H | +6 | +0 | 18 |
| draconic | 19 | 30.5 | H | +6 | +0 | 25 |
| fendjing | 12 | 1.5 | L | +12 | +0 | 24 |
| geomancy | 18 | 30.2 | H | +6 | +0 | 24 |
| germany | 19 | 11.4 | M | +9 | +0 | 28 |
| harmonic | 24 | 30.6 | H | +6 | +4 | 34 |
| india | 8 | 81.5 | H | +6 | +0 | 14 |
| jingjue | 17 | 0.7 | L | +12 | +0 | 29 |
| jinkou | 27 | 0.6 | L | +12 | +0 | 39 |
| liureng-gods | 12 | 1.8 | L | +12 | +0 | 24 |
| lunarreturn | 16 | 40.9 | H | +6 | +0 | 22 |
| nanji | 12 | 2.6 | L | +12 | +0 | 24 |
| nongli | 12 | 6.6 | L | +12 | +0 | 24 |
| planetaryarc | 22 | 18.2 | M | +9 | +0 | 31 |
| profection | 16 | 9.1 | L | +12 | +0 | 28 |
| qimen | 132 | 0.5 | L | +12 | +4 | 148 |
| qizhengkin | 12 | 17.5 | M | +9 | +0 | 21 |
| relocation | 14 | 29.9 | H | +6 | +0 | 20 |
| secondary | 16 | 3.5 | L | +12 | +1 | 29 |
| shaozi | 12 | 1.1 | L | +12 | +0 | 24 |
| shenyishu | 12 | 1.4 | L | +12 | +0 | 24 |
| solararc | 16 | 18.4 | M | +9 | +0 | 25 |
| solarreturn | 16 | 38.4 | H | +6 | +0 | 22 |
| synastry | 12 | 66.1 | H | +6 | +0 | 18 |
| taixuan | 17 | 0.7 | L | +12 | +0 | 29 |
| taiyi | 60 | 1.3 | L | +12 | +4 | 76 |
| tieban | 12 | 2.6 | L | +12 | +0 | 24 |
| wangji | 12 | 188.6 | H | +6 | +0 | 18 |
| wuzhao | 32 | 29.6 | H | +6 | +2 | 40 |
| xianqin | 12 | 10.7 | M | +9 | +0 | 21 |
| ziwei | 12 | 10.9 | M | +9 | +0 | 21 |
| zodiacalrelease | 28 | 3.8 | L | +12 | +2 | 42 |
| **合计** | **779** | 18.6 | — | **+363** | **+26** | **1,168** |

推导脚本：`.artifacts/golden-expansion/matrix.cjs`（读 gz 字节数 + 例数，按上面口径算配额与体积外推）。
uniform 方案（不分级、每 kind 一律 +12）实测外推 **1,270 例 / 26.34MB（+12.54MB）**，比分级多 6.5MB 只多 102 例。

## 3. 边界簇 b13–b24（12 例，全部实测 legacy 接受）

坐标/时区沿用 `base()` 的字段形状（`scripts/generate-bff-goldens.py:58-61`：date/time/zone/latitude/longitude/gender/hsys/zodiacal），
选项必须按 `:64-68` 嵌套进 `params["options"]`——扁平传 options 全部 400（第一版探针踩过）。

| id | 样本 | 关键参数 | 实测（status/字节/sha 前 12） | 能抓到什么实现偏差 |
| --- | --- | --- | --- | --- |
| b13 | 立春前 1 分钟 | 2024-02-04 16:26:00 +08:00 39.9/116.4 | bazi 200/1659261；qimen 200/9378 | 年柱/月柱/生肖在节气瞬间的切换：错一侧就整体差一年或差一支 |
| b14 | 立春后 1 分钟 | 同上 16:28:00 | bazi 200/1659262；qimen 200/9378 但 sha 不同（0272b5fcde43 vs 33a92d8cfc14） | 奇门阳遁/阴遁与局数在节气点的判定（尺寸同、内容不同 ⇒ 真的换局） |
| b15 | 冬至前 1 分钟 | 2024-12-21 17:19:00 +08:00 | bazi 200/1663714；qimen 200/9281 | 阴遁阳遁切换、节气索引（冬至为奇门起局基准点之一） |
| b16 | 冬至后 1 分钟 | 同上 17:21:00 | bazi 200/1663705；qimen 200/9280（两侧 sha 全不同） | 同 b15，反向一侧 |
| b17 | 闰二月初一 | 2023-03-22 12:00:00 | bazi 200/1652665；ziwei 200/127003 | 农历闰月标记：把闰月和平月混同 → 月柱/命宫偏一月 |
| b18 | 闰四月初一 | 2020-05-23 12:00:00 | bazi 200/1657279 | 同上，第二个闰月样本（避免只对一个闰月过拟合） |
| b19 | 跨年前 1 秒 | 2024-12-31 23:59:59 | bazi 200/1675755；ziwei 200/127225 | 年柱/流年/起运年在公历跨年点的判定 |
| b20 | 跨年后 1 秒 | 2025-01-01 00:00:00 | bazi 200/1675758 | 同上，反向；与 b19 只差 1 秒，任何「差一年」都会暴露 |
| b21 | 南半球高纬 | 2024-06-21 12:00:00 -03:00 39.9→-54.8/-68.3 | bazi 200/1639417 | 南半球是否翻转季节/宫位、上升与宫头计算 |
| b22 | 极昼 | 2024-06-21 12:00:00 +01:00 69.65/25.0 | bazi 200/1644446 | 太阳不出落时 acos 定义域越界 → NaN/兜底值；ASC/MC 退化 |
| b23 | 极夜 | 2024-12-21 12:00:00 +01:00 69.65/25.0 | bazi 200/1660445 | 同上（极夜一侧），并暴露「昼长=0」时排盘是否仍完整 |
| b24 | 西经时区 | 2024-06-21 12:00:00 -07:00 37.77/-122.42 | bazi 200/1639417（与 b21 字节数同、sha 不同 eb99…/ce04…） | 经度符号与本地恒星时：时区偏移用错 → 上升/宫头偏几分钟 |

闰秒只能作为**负例**：`2016-12-31 23:59:60` 对 bazi 与 ziwei 都是 400 `INVALID_INPUT`
（`.artifacts/golden-expansion/boundary-probe-v4.json`），而 `23:59:59` 与次日 `00:00:00` 均 200。
所以「闰秒式日期」用「b19/b20 跨秒边界 + 1 条 23:59:60 负例」表达，不能当正样本。
另：`2100-02-29` 400（2100 非闰年）、`2024-02-29 23:59:59` 200/1653528、`1900-01-01` 200/1671990，
说明日期校验是真日历而非字符串白名单。

## 4. 专属极值/负例簇（+26 例，全部实测）

| kind | 新增 | 取值 → 实测 | 冻结的是什么 |
| --- | --- | --- | --- |
| bazi | +4 | 1850-01-01 200/1671547；2200-01-01 200/1667429；lat=90 200；lon=180 200 | 极早/极晚日期与经纬度边界不炸（算法不越界） |
| chart3d | +2 | orbitSamples 12、720 均 400（24/96/360 才是 200） | 枚举白名单（非数值范围） |
| harmonic | +4 | 2→200/115161；359→200/114102；0、3600→400 | 有效域 1..360 的两端 |
| zodiacalrelease | +2 | stopLevelIdx 4、12 → 400（0 可 200/611） | 有效域 0..3 的上界 |
| wuzhao | +2 | number 10、-1 → 400（9 可 200/100786） | 0..9 |
| taiyi | +4 | style 6、tn 5 → 400（金标已覆盖 style 0..5、tn 0..3）；再加冬至±1 的 taiyi 变体 | 两维枚举上界 + 节气点 |
| qimen | +4 | school="转盘X" → 400；立春±1 与冬至±1 各 1 例（zhirun/转盘） | 枚举拒绝面 + 节气换局 |
| secondary | +1 | 与既有那条 400 对称的第二条负例 | 负例不只 1 条 |

补充否定知识（决定「极值」能写什么）：`lat=0/lon=0`、`lat=90`、`lon=180` 都是 200；
`lat=91`、`lon=181`、`zone=+14:30`、`time="12:00"`（无秒）、`date="19900101"`、`24:00:00`、缺 `gender`、
`hsys=99` 全部 400。所有 400 的 body 完全相同（58 B，`{"message":"请求参数不正确","code":"INVALID_INPUT"}`，
sha `ffe6a214da75…`）——**负例金标只能冻结 status+code**，这也正是 `bff_goldens.rs:160-161` 的比较口径，
所以负例的价值在「拒绝面边界」而不在错误细节，不要指望它测出「哪个字段错」。

## 5. 成本实测（qimen + ziwei 两轮试录）

试录方式：`.artifacts/golden-expansion/record.py` 用 `importlib` 载入未改动的 `scripts/generate-bff-goldens.py`，
只改 `mod.OUT`（指向 `.artifacts/golden-expansion/passN`）与 `sys.argv`，调用 `mod.main()`；同时 wrap `post` 逐请求记时到
`passN/_timings.json`。即「录制链路就是当初那条」，不是重写。

| 轮次 | 命令 | 结果 | 端到端 |
| --- | --- | --- | --- |
| pass1 | `record.py .artifacts/golden-expansion/pass1 qimen,ziwei 1.05` | qimen 132/132 200、ziwei 12/12 200，两 kind `deterministic:true` | 156.6 s / 146 请求 |
| pass2 | 同上（`pass2`） | 同上，逐字节相同 | 156.1 s / 146 请求 |

单例/单 kind 计算耗时（`_timings.json`，含 1 次 determinism 复算）：

| kind | 请求数 | mean | p50 | p95 | max | 合计 |
| --- | --- | --- | --- | --- | --- | --- |
| qimen | 133（132+1） | 12.4 ms | 10.0 ms | 25.6 ms | 32.0 ms | 1,643 ms |
| ziwei | 13（12+1） | 66.4 ms | 33.6 ms | 432.1 ms | 432.1 ms | 863 ms |
| 全体 | 146 | 17.2 ms | 10.6 ms | 32.0 ms | 432.1 ms | 2,505 ms |

端到端 **1.073 s/请求**，几乎全部是 `--pace 1.05` 的限速（`scripts/generate-bff-goldens.py:181` 附近 sleep），
不是算力瓶颈。据此外推：全量重录 779 例 ≈ 14.6 分钟；分级扩到 1,168 例（+每 kind 1 次 determinism 复算 +1 次 catalog）
共 1,208 请求 ≈ **21.6 分钟**；uniform 1,270 例 ≈ 23.4 分钟。
磁盘：qimen 整 kind ≈1MB（单例 ≤9,831B）、ziwei 整 kind ≈1.6MB（单例最大 130,120B）；全库外推见 §2。

## 6. 与既有金标的逐字节一致证据

`.artifacts/golden-expansion/compare.py` → `compare-report.json`：

| kind | cases | ids_same_order | deterministic_all_cases | golden_request_equal | golden_status_equal | golden_response_equal |
| --- | --- | --- | --- | --- | --- | --- |
| qimen | 132 | true | true | 132/132 | 132/132 | **132/132** |
| ziwei | 12 | true | true | 12/12 | 12/12 | **12/12** |

- 两轮与仓库的 `coreFingerprint` 均为 `90269b7e14ce…`，与 `SUMMARY.json` 一致。
- 两轮 `*.json.gz` 文件 sha 不同（qimen `1763d3cc…` vs `af04011b…`），**差异仅 `generatedAt` 字段**
  （pass1 18:22:19Z / pass2 18:25:04Z）；committed qimen.json.gz 70,630B、试录 70,629B，ziwei 133,679B / 133,678B。
- 独立链路自检：把 `rust/server-rs/tests/goldens/qimen.json.gz` 的 `cases[0].request` 原样重放，strip 后 body 与文件内
  response **逐字节相同**（sha `ac2c12bcbdf47932`），说明当前 legacy 栈 = 当初录制链路的真值来源。

## 7. 落地步骤表（本轮只写不改）

| # | 文件:行 | 改法 |
| --- | --- | --- |
| 1 | `scripts/generate-bff-goldens.py:34-47` | BIRTHS 追加 b13–b24 十二条；`:49` ALL 自动继承；`:50` HEAVY=ALL[:8] **不要动**（bazi/india 靠 HEAVY 控制成本，边界例走普通路径） |
| 2 | `scripts/generate-bff-goldens.py:102-162` | `cases_for()` 末尾追加边界簇与 §4 专属分支；新增 case **必须 append**，不能插到头部 |
| 3 | `scripts/generate-bff-goldens.py:31` | OUT 继续硬编码（试录用模块注入绕开），不要为测试新增 `--out`，避免录制链路分叉 |
| 4 | `rust/xtask/src/main.rs:247` | 常量 `779` → `1168`；`:5` 注释「767/779 today」、`:257` 「all 39 kinds migrated」同步更新（kind 数不变） |
| 5 | `rust/server-rs/tests/bff_goldens.rs:40` | `REPLAY_TODAY` 改为重录当天（**同一 commit**，见 §8） |
| 6 | `rust/server-rs/tests/bff_goldens.rs:21-28`、`:34`、`:185` | 不动：MIGRATED 仍 39 项、`EXPECTED_WITHOUT_BFF_GOLDEN=[lingqijing]`、`catalog.len()==40` |
| 7 | `rust/server-rs/tests/goldens/SUMMARY.json` | 不手改，录制脚本 `:260-267` 重写；review `coreFingerprint` 与各 kind 的 status 直方图 |
| 8 | `scripts/conclusion-assertions/expected.json`（`emit-expected.mjs:24`） | 重录后跑 `node scripts/conclusion-assertions/emit-expected.mjs`；kind 级断言取 **first case**（`emit-expected.mjs:83`），append 才不影响既有 188 条 |
| 9 | `scripts/conclusion-assertions/expected-all.json` | 跑 `node scripts/conclusion-assertions/emit-expected-all.mjs`（`scripts/ci/m0.sh:53-61` 注释里 779 → 1,168、3,675 fields 会变） |
| 10 | `scripts/ci/m0.sh:7-8`、`:53` | 「779 BFF goldens」「all 779 golden cases」→ 1,168；`:59-61` 重录命令不变 |
| 11 | `rust/server-rs/tests/conclusion_assertions.rs` | 若断言条数/字段数有硬编码，需同 task-34 的 owner 对齐（本文件不归本轮改） |

顺序建议：先改录制器跑全量 → review diff（`git diff --stat` 应只动 goldens/ + SUMMARY）→ 同步 REPLAY_TODAY →
xtask 常量 → 重生成两个 expected*.json → 最后改 m0 注释与 xtask 注释。

## 8. 风险与回滚

1. **REPLAY_TODAY 强校验**（`bff_goldens.rs:143-149`）：录制日经 +08:00 归一后必须等于常量，否则每条金标在
   `:146` 直接 panic。重录当天不改常量 = 39 kind 全红；改了常量但漏改某 kind 的 generatedAt = 该 kind 红。
2. **核心指纹交叉校验**（`bff_goldens.rs:205-217`）：SUMMARY 的 `coreFingerprint` 必须与 `.runtime/active-core.json` 一致；
   核心升级要整库重录，不能只补几个 kind，否则 SUMMARY 与目录两份真值打架。
3. **顺序敏感**：conclusion assertions 的 kind 级断言取 first case（`emit-expected.mjs:83`）；把边界例插到头部会让
   188 条冻结值静默换样本（看起来只是 diff 噪音）。**只 append**。
4. **体积**：+389 例带来 +7.29MB gz（bazi +6 例 ≈ +1MB、wangji +6 例 ≈ +1.1MB——单例 188.6KiB）。
   若仓库对体积敏感，可把 H 组配额从 +6 降到 +4（省 ~2.4MB，仍保留每 kind 4 条边界）。
5. **负例天花板**：所有 400 同码同 body，负例只能保 status+code；实现若从 400 改 422 会红（这是想要的），
   但「字段级错误信息」永远测不到，别把它算进覆盖率。
6. **lingqijing 不得凑数**：它没有 BFF 金标（`bff_goldens.rs:34` 白名单），task-13 已实测 legacy 对它 400/不在 catalog；
   扩库时保持 N/A，用 reference-JS oracle 覆盖。
7. **回滚**：五处必须同 commit 回退——`rust/server-rs/tests/goldens/`（含 SUMMARY.json）、`REPLAY_TODAY`、
   `rust/xtask/src/main.rs` 的 779 常量、`expected*.json`、`scripts/ci/m0.sh` 注释。只回退金标会让
   `cargo xtask verify-goldens` 与 conclusion assertions 同时红。
8. **未验证（诚实边界）**：本轮没有在 Rust 引擎侧回放新增边界样本（禁改 rust/），所以**不知道**新样本在
   `horosa-server` 下是否一致——这正是扩库的目的，落地后必须跑
   `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens` 与 `--test conclusion_assertions`；
   若边界例在 Rust 侧红，是发现的真差异（不是金标错），要单独记账而不是删样本。

## 9. 复跑命令与产物

```powershell
# 1) 起 legacy 栈（PowerShell 7；5.1 会因 scripts/start-local.ps1:78/:82 的 ?. 语法直接 ParserError）
& ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification
# 2) 试录（未改仓库脚本，产物落 .artifacts）
& "C:\Users\mi\AppData\Local\Programs\Python\Python311\python.exe" -X utf8 .artifacts/golden-expansion/record.py .artifacts/golden-expansion/pass1 qimen,ziwei 1.05
# 3) 与既有金标逐字节比对
node .artifacts/golden-expansion/compare.py
# 4) 收尾
& ./scripts/stop-local.ps1
```

产物（`.artifacts/golden-expansion/`）：`record.py`、`compare.py`、`probe-boundaries-v3/v4/v5.py`、
`boundary-probe-v3/v4/v5.json`、`pass1/`、`pass2/`（各含 qimen.json.gz、ziwei.json.gz、_timings.json）、
`compare-report.json`、`golden-stats.cjs`、`matrix.cjs`、`timing-stats.cjs`。
该目录被 `.gitignore:34` 的 `/.artifacts/` 忽略，试录产物不会进仓库，也不可能覆盖既有金标。
收尾实测：`stop-local.ps1` 停四个服务，`Get-NetTCPConnection` 8088/19089/19099/5173 无 LISTENING，
`.data/owned-processes.json` 的 `processes` 为空；`git status` 未 add/commit。

## 10. 未做的与下一步

- 只试录 2 个 kind（qimen 最便宜、ziwei 中等）；另外 37 kind 的边界接受性未逐一实测（推测同走 birth 参数校验路径，
  bazi/chart3d/harmonic/taiyi/wuzhao/zodiacalrelease 已单独探过）。
- 节气时刻用的是天文年历整分（立春 16:26/16:28、冬至 17:19/17:21），未核对核心内部节气表精度；两侧响应已证明不同，
  说明切换点落在两分钟窗口内——若首录发现某 kind 两侧响应相同，需要用实际节气表反查真值再收紧。
- 建议下一步（按性价比）：①先落地 b13–b20 八条「节气/闰月/跨年」边界（时间维度收益最高）；②再加 b21–b24 极端经纬度
  （只对 astrology/relocation/solarreturn/lunarreturn/synastry/composite/harmonic/chart3d 有意义，其它 kind 可跳过，进一步省体积）；
  ③负例簇最后做（对覆盖率贡献小，但对「拒绝面不静默放宽」有守护价值）。
