# 2026-10-23 金标扩充执行记录（阶段 1：staged 录制）

> 任务：task-41 D4b，779 → 1,168 例（分级配额 + 边界簇 b13–b24）。§1–§9 是**阶段 1**（录制到
> `.artifacts/golden-expansion/staged/`）；**§10 是阶段 2**（lead GO 后落地 6 处 + 门禁实跑）。
>
> 纪律：阶段 1 仓库金标零改动；阶段 2 只改 lead 批准的 5 个仓库位置 + 本文件，未碰
> `scripts/conclusion-assertions/` 与 `rust/server-rs/tests/conclusion_assertions.rs`（归 rust-engine/task-49 之后），
> 全程无 `git add/commit`。
>
> **阶段 2 结论：金标已替换为 1,168 例，但 `cargo xtask verify-goldens` 实跑 1,114/1,168 通过、54 例红**
> （16 kind，红例全为 b13–b24 新边界例；b01–b12 既有 779 例全绿）。54 例是**真实实现分歧**（5 类根因，见 §10.4），
> 不是录制/链路问题 —— 这正是边界簇要暴露的东西。需要 lead 决策（§10.5）。

## 0. 一句话结论

用**未改动的录制器**跑出 39 kind / **1,168 例** / 23.1 分钟 / 20.73 MiB，四类验收过三缺一：
除 india 外 **771/779** 条既有 case 与仓库金标**逐字节相同**、39/39 deterministic、单一核心指纹、
12 条新负例全部按设计被拒；india 的 8 条差异已定位为**「今天」派生字段**（`transitDate` 2026/10/23 vs
2026/10/19），**非链路漂移**，直接决定阶段 2 必须把 `REPLAY_TODAY` 改成 2026-10-23。

## 1. 环境与可复制命令（全部真实输出）

```powershell
# 1) 起 legacy 栈（必须 pwsh 7：Windows PowerShell 5.1 会在 start-local.ps1:78/:82 的 ?. 语法 ParserError）
& ./scripts/start-local.ps1 -SkipBuild -SkipCoreVerification      # START_EXIT=0
# 2) 录制（39 kind 一次性；record-staged.py 用 importlib 复用仓库录制器，只改 OUT 与 cases_for）
python.exe -X utf8 .artifacts/golden-expansion/record-staged.py .artifacts/golden-expansion/staged <39-kinds> 1.05
# 3) 验收
python.exe -X utf8 .artifacts/golden-expansion/compare-staged.py   # -> stage1-acceptance.json
node .artifacts/golden-expansion/audit-today.cjs                   # 今天依赖度审计
# 4) 停栈
& ./scripts/stop-local.ps1
```

实测片段（原文）：

```
Independent core ready on private loopback ports 19089 / 19099
Local admin credentials: .data/admin-access.json
health 200 {"apiVersion":"v1","coreConfigured":true,"status":"UP",
            "coreVersion":"90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"}
listen: 19099=23940 19089=44768 8088=7672 5173=14724
{"kind":"qimen","cases":148,"status":{"200":147,"400":1},"deterministic":true}
...
STAGED WALL_SEC=1385.4 requests=1207
```

- 录制器 `scripts/generate-bff-goldens.py:216-267` 原样复用；`OUT` 在 `:31` 硬编码为
  `ROOT/rust/server-rs/tests/goldens`，阶段 1 用 `importlib` 载入后把 `mod.OUT` 改指 `staged/`，
  并**只** monkeypatch `mod.cases_for`（`:102-162`）为「原函数结果 + 新增例」，保证 779 条既有例
  走的仍是未改动代码路径。SUMMARY **合并写回**逻辑（`:260-267`）保证分批安全。
- `requests=1207 = 1,168 例 + 39 次 determinism 复算`（`:248-249` 每 kind 重跑 case0）；catalog 请求不计时。

## 2. 录制口径：779 既有 + 389 新增

| 项 | 数 | 说明 |
| --- | --- | --- |
| 既有 case（append 在其后，id/顺序不变） | 779 | 与原 39 个 gz 一一对应，`cases_for` 原路径产出 |
| 新增：分级边界簇 b13–b24 | 366 | 14 个 H-tier ×6 + 6 个 M-tier ×9 + 19 个 L-tier ×12 |
| 新增：kind 专属极值/负例（SPECIAL） | 23 | 见下节表 |
| 合计 | 1,168 | 与 `docs/parity/2026-10-23-golden-expansion-plan.md` §7 批准配额逐 kind 相等 |

边界簇（12 个生日，append 在每个 kind 的既有 case 之后；H 取 b13..b17+b19，M 再加 b18/b20/b21，L 全 12 个）：

| id | 日期/时间 | 时区 | 经纬 | 抓什么 |
| --- | --- | --- | --- | --- |
| b13 | 2024-02-04 16:26:00 | +08:00 | 39.9/116.4 | 立春前 1 分钟：年柱/月柱换柱边界 |
| b14 | 2024-02-04 16:28:00 | +08:00 | 39.9/116.4 | 立春后 1 分钟 |
| b15 | 2024-12-21 17:19:00 | +08:00 | 39.9/116.4 | 冬至前 1 分钟（qimen 阴阳局切换） |
| b16 | 2024-12-21 17:21:00 | +08:00 | 39.9/116.4 | 冬至后 1 分钟 |
| b17 | 2023-03-22 12:00:00 | +08:00 | 31.2/121.5 | 闰二月初一（农历月序/闰月标记） |
| b18 | 2020-05-23 12:00:00 | +08:00 | 22.3/114.2 | 闰四月初一（另一闰月位置） |
| b19 | 2024-12-31 23:59:59 | +08:00 | 39.9/116.4 | 跨年前一秒（流年/流月边界） |
| b20 | 2025-01-01 00:00:00 | +08:00 | 39.9/116.4 | 跨年后第一秒 |
| b21 | 2024-06-21 12:00:00 | -03:00 | -54.8/-68.3 | 南半球高纬（季节/黄赤交角符号） |
| b22 | 2024-06-21 12:00:00 | +01:00 | 69.65/25.0 | 北极圈极昼（日出日落无解） |
| b23 | 2024-12-21 12:00:00 | +01:00 | 69.65/25.0 | 极夜 |
| b24 | 2024-06-21 12:00:00 | -07:00 | 37.77/-122.42 | 西经 + 负时区（本地日期回退一天） |

SPECIAL 23 条（`.artifacts/golden-expansion/record-staged.py` 的 `SPECIAL` 字典；括号内为期望 400）：

| kind | case | 参数 | 意义 |
| --- | --- | --- | --- |
| bazi | x-date-1850 / x-date-2200 | 1850-01-01 / 2200-01-01 | 历法可用域两端 |
| bazi | x-lat-90 / x-lon-180 | lat 90 / lon 180 | 极点/日期变更线退化 |
| chart3d | x-n12 / x-n720 | orbitSamples 12 / 720 | 白名单枚举外（实测 400） |
| harmonic | x-n2 / x-n359 / x-n0 / x-n3600 | harmonic 2/359/0/3600 | 域内两端 200、域外 400 |
| zodiacalrelease | x-l4 / x-l12 | stopLevelIdx 4 / 12 | 域外（400，实测域 0..3） |
| wuzhao | x-n10 / x-nneg | number 10 / -1 | 域外（400，实测域 0..9） |
| taiyi | x-style6 / x-tn5 | style 6 / tn 5 | 枚举外（400，既有覆盖 0..5 / 0..3） |
| taiyi | x-b13-s5 / x-b14-s5 | 立春两侧 + style 5 | 正例：交界处最高 style 仍可用 |
| qimen | x-badschool | school="转盘X" | 枚举外（400） |
| qimen | x-b13/x-b15/x-b16-zhirun | 交界两侧 + hour/zhirun/转盘 | 正例：置闰法在交界两侧的局数切换 |
| secondary | x-badtarget | targetDate 2024-02-30 | 日期非法（400） |

负例上限说明：legacy 所有 400 的 body 完全相同（58B `{"message":"请求参数不正确","code":"INVALID_INPUT"}`，
sha256 前 12 位 `ffe6a214da75`），且 `bff_goldens.rs:160-161` 对非 200 只比 `code`，因此负例金标
**只能冻结 status + code**，抓的是「该拒绝的没拒绝 / 不该拒绝的拒绝了」，抓不到字段级错误文案。

## 3. 阶段 1 结果总表（39 kind；gz 字节含新增例；mean/p95 为单次 HTTP 往返，不含 pace）

| kind | cases | 新增 | 非200 | gz 字节 | mean ms | p95 ms |
| --- | --- | --- | --- | --- | --- | --- |
| analysis | 31 | +12 | 0 | 58180 | 192.3 | 316.8 |
| astrology | 25 | +6 | 0 | 1122444 | 227.4 | 354.6 |
| bazi | 18 | +10 | 0 | 3022429 | 116.4 | 236.2 |
| beiji | 24 | +12 | 0 | 44248 | 11.7 | 13.7 |
| calendar | 24 | +12 | 0 | 49033 | 21.8 | 42.3 |
| chart3d | 32 | +8 | 2 | 1417373 | 49 | 98.5 |
| chunzi | 24 | +12 | 0 | 157235 | 43.6 | 58.8 |
| composite | 18 | +6 | 0 | 593239 | 199.2 | 448 |
| draconic | 25 | +6 | 0 | 780773 | 131.8 | 236.1 |
| fendjing | 24 | +12 | 0 | 28671 | 11.1 | 14.8 |
| geomancy | 24 | +6 | 0 | 743315 | 25.7 | 34.3 |
| germany | 28 | +9 | 0 | 326737 | 75.1 | 107.3 |
| harmonic | 34 | +10 | 2 | 1003353 | 94.9 | 149.9 |
| india | 14 | +6 | 0 | 1169517 | 249.8 | 343.1 |
| jingjue | 29 | +12 | 0 | 14364 | 10.7 | 26.5 |
| jinkou | 39 | +12 | 0 | 20202 | 13 | 19.7 |
| liureng-gods | 24 | +12 | 0 | 35311 | 31.5 | 49 |
| lunarreturn | 22 | +6 | 0 | 945548 | 227.7 | 379.1 |
| nanji | 24 | +12 | 0 | 49257 | 12.5 | 21.7 |
| nongli | 24 | +12 | 0 | 160096 | 23 | 28.1 |
| planetaryarc | 31 | +9 | 0 | 580240 | 76.3 | 110.4 |
| profection | 28 | +12 | 0 | 261552 | 118.1 | 124.9 |
| qimen | 148 | +16 | 1 | 87637 | 14 | 23 |
| qizhengkin | 21 | +9 | 0 | 372606 | 84.2 | 109.1 |
| relocation | 20 | +6 | 0 | 612641 | 176 | 261.7 |
| secondary | 29 | +13 | 2 | 100449 | 320.9 | 468.3 |
| shaozi | 24 | +12 | 0 | 20173 | 9.3 | 17.1 |
| shenyishu | 24 | +12 | 0 | 25989 | 9.9 | 15.2 |
| solararc | 25 | +9 | 0 | 472440 | 74.3 | 115.9 |
| solarreturn | 22 | +6 | 0 | 865137 | 255.4 | 380 |
| synastry | 18 | +6 | 0 | 1218638 | 373.9 | 502.6 |
| taixuan | 29 | +12 | 0 | 15742 | 9.2 | 14.9 |
| taiyi | 76 | +16 | 2 | 103346 | 13.6 | 28.5 |
| tieban | 24 | +12 | 0 | 55330 | 51 | 117.3 |
| wangji | 18 | +6 | 0 | 3475952 | 51.5 | 74.7 |
| wuzhao | 40 | +8 | 2 | 1151739 | 23.8 | 35.2 |
| xianqin | 21 | +9 | 0 | 229011 | 14 | 19.9 |
| ziwei | 21 | +9 | 0 | 233238 | 51 | 49.8 |
| zodiacalrelease | 42 | +14 | 2 | 113373 | 109.6 | 139 |

合计：**1,168 例**（389 新增 / 779 既有）、非 200 共 13 条（12 条设计负例 + secondary 既有 1 条）、
39/39 `deterministic:true`、gz **20.73 MiB**（既有 13.80 MiB，+6.93 MiB ≈ +50%）、
单请求 mean **76.4 ms** / p95 **277.4 ms**、端到端 1,385.4 s ÷ 1,207 ≈ **1.15 s/例**（pace 1.05 s 主导）。

体积 Top5：wangji 3,475,952B / bazi 3,022,429B / chart3d 1,417,373B / synastry 1,218,638B / india 1,169,517B。
体积 Bottom5：jingjue 14,364B / taixuan 15,742B / shaozi 20,173B / jinkou 20,202B / shenyishu 25,989B。
个别 kind 的 max 尖峰来自每 kind 首请求冷启动（secondary 4395.5 ms、zodiacalrelease 1882.7 ms、
analysis 1787.4 ms、profection 1551.7 ms），与样本本身无关。

## 4. 四条验收逐条

```
$ python.exe -X utf8 .artifacts/golden-expansion/compare-staged.py
{"expectedCases": 1168, "cases": 1168, "new": 389, "common": 779,
 "request_equal": 779, "status_equal": 779, "response_equal": 771,
 "non200_new": 12, "det_false": 0,
 "fingerprints": ["90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30"],
 "gzMB": 20.73,
 "mismatches": [{"kind": "india", "want": 14, "got": 14, "committed": 8, "common": 8,
                 "req_eq": 8, "status_eq": 8, "resp_eq": 0}]}
CMP_EXIT=0
staged *.json.gz = 40（39 kind + modules-catalog），staged/SUMMARY.json kinds = 39
```

| # | 验收项 | 实测 | 判定 |
| --- | --- | --- | --- |
| 1 | 新例与既有同 id 例逐字节一致 | 779/779 request、status 相等；**response 771/779**，唯一例外 india 8 条（§5 已定性） | ⚠️ 条件通过（37 个 kind 全绿，india 差异有确定解释） |
| 2 | deterministic 且两轮仅 `generatedAt` 不同 | `det_false=0`；`generatedAt` 39 个值全部落在 UTC `2026-10-22T18:34–18:57`（+08:00 即 10-23） | ✅ |
| 3 | coreFingerprint 恒 90269b7e… | 39 个 gz + SUMMARY 全部单值 `90269b7e14ce…`，与 `.runtime/active-core.json` 一致 | ✅ |
| 4 | 体积与耗时实测表 | §3 表 + §7 成本表 | ✅ |

`deterministic` 的实现依据：录制器 `:248-249` 对每 kind 的首例重跑一次并对 `strip()` 后（`:198-201`
去掉 `calculatedAt`/`coreVersion`）的响应做 sha256 比对，39 个 kind 全相等；跨轮不逐字节一致是 gzip
文件名/mtime 无关的 `generatedAt` 差异所致（`write_gz :208-213` 已固定 `mtime=0`/`filename=""`）。

## 5. india 的 8 条差异：根因是「今天」，不是链路

```
.artifacts/golden-expansion/audit-today.cjs 输出
TODAY_TOKENS_IN_STAGED {"astrology":["2026-10-23"],"calendar":["2026-10-23"],
                        "india":["2026/10/23"],"qizhengkin":["2026-10-23"]}
INDIA_DIFF  b01 48 leaves / b02 34 / b03 50 / b04 44 / b05 56 / b06 53 / b07 33 / b08 46
INDIA_UNIQ_DIFF_PATHS 77      INDIA_NON_TRANSIT_DIFFS 0
```

典型差异（staged vs committed）：

```
response.result.jyotish.gochara.transitDate            "2026/10/23"  vs  "2026/10/19"
response.result.jyotish.rasiDasha.kalachakra.dehachanchala.transitDate  同上
response.result.jyotish.gochara.fromMoon[1].sign       "Aquarius"    vs  "Capricorn"
response.result.jyotish.gochara.fromSun[1].verdict     "good"        vs  "bad"
response.result.jyotish.gochara.taraBala[1].transitNak  25           vs  21
response.result.jyotish.sarvatobhadra.transits[1].nak28 26           vs  22
```

结论与证据链：

1. 差异**只**落在 `transitDate` 及其下游（gochara/taraBala/sarvatobhadra/kalachakra/dehachanchala）：
   77 条去重路径里**非 transit 类差异 = 0** ⇒ 只有「今天」这一维漂移，没有独立语义漂移。
2. committed 金标录制日 = `REPLAY_TODAY=(2026,10,19)`（`rust/server-rs/tests/bff_goldens.rs:36-40`），
   今天 = 2026-10-23；india 的 `transitDate` 就是「录制当天」，两边必然差 4 天。
3. astrology / calendar / qizhengkin 里也有 `2026-10-23` 字面量，但它们与 committed **逐字节一致**
   ⇒ 那些 token 是「未来日期列表/区间」而非当天派生，**唯一天级 today 依赖是 india**。
4. `bff_goldens.rs:143-149` 会把 `generatedAt` 换算成 +08:00 日期并与 `REPLAY_TODAY` 断言相等
   （换算见 `:285-308`，源码里是「civil → epoch days → +8h → civil」）；staged 的
   `generatedAt=2026-10-22T18:3x+00:00` 经 +8h 恰为 **2026-10-23** ⇒ 阶段 2 的
   `REPLAY_TODAY` 必须写 `(2026, 10, 23)`，否则 39 个 kind 会在录制日断言处先红。
5. 连带风险：india 把「录制当天」烙进结果 ⇒ **整库必须在同一自然日录完**。本轮 02:32–02:57 安全；
   若 23:50 起跑跨零点，同一库会混两个 `transitDate`，单一常量无法同时满足（重录前先看时钟）。
## 6. 阶段 2 落地清单（本轮全部**未改**，供 lead 审批后执行）

| # | 文件:行 | 现状 | 改法 |
| --- | --- | --- | --- |
| 1 | `scripts/generate-bff-goldens.py:34-47` | BIRTHS b01–b12 | 追加 b13–b24（12 行，与 §2 表一致）；`:50` `HEAVY = ALL[:8]` 保持不动（bazi/india 仍只用前 8） |
| 2 | `scripts/generate-bff-goldens.py:102-162` | `cases_for` 39 分支 | 每分支 `+ boundary + specials`（照抄 `record-staged.py` 已验证的组合；options 必须嵌在 `params["options"]`，见 `:64-68`）；新增分支只能 append |
| 3 | `rust/xtask/src/main.rs:247-250` | `if total != 779` | 改 1168；`:257` 文案「all 39 kinds migrated」可保留 |
| 4 | `rust/server-rs/tests/bff_goldens.rs:40` | `REPLAY_TODAY=(2026,10,19)` | 改 `(2026, 10, 23)`（§5 证据）；`:36-39` 注释同步，点名 india 为「今天」敏感 kind |
| 5 | `rust/server-rs/tests/conclusion_assertions.rs:42` | `ALL_REPLAY_TODAY=(2026,10,19)`（`:596` 使用） | **跨轨**：同一常量必须同步改，否则该测试第二个用例红。此文件由 rust-engine 在改（task-34/35），我不碰 → 需 lead 协调 |
| 6 | `rust/server-rs/tests/goldens/*.json.gz` + `SUMMARY.json` | 39 gz / 779 例 | 用 staged 的 40 个 gz 覆盖；`modules-catalog.json.gz` 先比 sha256（同一 `/api/v1/modules` 响应，预期一致）；SUMMARY 由录制器 `:260-267` 自动重写 |
| 7 | `scripts/ci/m0.sh:7-9`、`:53-58` | 注释写 779 例 / 3675 字段 | 注释改 1,168 例；`:53` 的 3675 字段数随 `expected-all.json` 重生成而变（`scripts/conclusion-assertions/expected-all.json:17` 现为 `cases: 779`） |
| 8 | `scripts/conclusion-assertions/*` | expected.json 188 行 / expected-all.json 779 例 | **按 lead 要求由 lead 统一重生成**，我只提供「已落地可回放」的金标 |

门禁顺序建议（阶段 2）：先改 #4 与 #5（日期常量）→ 拷金标 → `cargo xtask verify-goldens` 期望 `1168/1168`
→ `cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens` → lead 重生成两份 expected
后再跑 `--test conclusion_assertions`（`ALL_CASE_ROWS: 3675` 也会随 expected-all 变化）。

## 7. 成本与容量

| 指标 | 实测 |
| --- | --- |
| 录制墙钟 | 1,385.4 s（23.1 min）/ 1,207 请求 |
| 单例端到端 | ≈1.15 s（pace 1.05 s + 往返） |
| 单请求往返 | mean 76.4 ms / p95 277.4 ms |
| gz 总量 | 20.73 MiB（既有 13.80 MiB，+6.93 MiB） |
| 每例平均 gz | 20.73 MiB ÷ 1,168 ≈ 18.2 KiB（既有 18,572B/例，口径接近） |
| 仓库体积压力 | goldens 目录 13.80 → 20.73 MiB；最大单文件 `wangji.json.gz` 3.32 MiB |

结论：扩容成本几乎全由 pace 决定（净计算只占 mean 76 ms/例），再扩一轮线性可预期；当前配额已把
「结构 / 边界 / 拒绝面」三类补齐，继续堆同质生日收益低。后续要再扩，优先补**新 kind** 或
**跨年流运多目标日**，而不是同一批生日的排列组合。

## 8. 风险 / 回滚 / 诚实边界

风险（按严重度）：

1. **跨零点录制**会把两个 `transitDate` 混进同一库（§5.5）→ 重录前确认时钟，录制后核对 `generatedAt`
   的 +08:00 日期是否单一（本轮 39 个值全落在同一天）。
2. **漏改 `conclusion_assertions.rs:42`** → 那份测试必红；两份 expected 的重生成也必须与金标同批完成。
3. **未被发现的「今天」依赖**：本轮只证明「其余 37 kind 在 10-19 与 10-23 之间无差异」，
   不等于无依赖（粒度粗于 4 天的字段会静默通过，如按年/按月的 age、year_gua）。
   `bff_goldens.rs:143-149` 的录制日断言把「录制日 ≠ 回放日」转成显式失败，是最低成本的护栏。
4. **负例只冻结 status+code**（§2 末），不能当字段级校验；要断言错误文案需另立契约。
5. **体积 +50% 进入仓库历史**（20.73 MiB）；将来要收只能按 plan §7 配额重录更少的例。

回滚（阶段 2 若门禁红）：`git checkout -- rust/server-rs/tests/goldens rust/server-rs/tests/bff_goldens.rs
rust/xtask/src/main.rs`（若已改录制器则一并 checkout `scripts/generate-bff-goldens.py`），再起栈重录；
staged 产物在 `.artifacts/`（`.gitignore:34` 的 `/.artifacts/` 忽略）可随时重拷，不占仓库历史。

诚实边界：本文件所有 `response_equal`/`deterministic`/核心指纹数字来自
`.artifacts/golden-expansion/stage1-acceptance.json` 与 `_timings.json` 的实际输出；india 的 8 条**没有**
做到逐字节一致，已定性为 today 依赖而非链路成功；阶段 2 的门禁（1168/1168）**尚未运行**，本文件不宣称其通过。

## 9. 产物清单（均在 `.artifacts/golden-expansion/`）

| 路径 | 内容 |
| --- | --- |
| `staged/<kind>.json.gz`（39）+ `staged/modules-catalog.json.gz` | 阶段 1 录制产物（阶段 2 的输入） |
| `staged/SUMMARY.json` | kinds=39、coreFingerprint=90269b7e… |
| `staged/_timings.json` | 1,207 条 {kind,name,status,ms,bytes} + wallSec |
| `record-staged.py` | 录制包装器（importlib 复用仓库脚本，只改 `OUT`/`cases_for`） |
| `compare-staged.py`、`stage1-acceptance.json` | §4 四条验收的机器可读结果 |
| `audit-today.cjs` | 今天依赖度审计 + india 差异分类 |
| `stage1-table.json`、`table-body.md` | §3 表的数据源 |
| `backup-goldens/`（40 个 gz） | 阶段 2 覆盖前对 `rust/server-rs/tests/goldens/` 的完整备份，回滚用 |
| `verify-port.py` | 改造后录制器与 staged 的 1,168 例 request 逐条比对（`CHECK_OK`） |
| `verify-goldens.log` | 阶段 2 门禁完整 stdout/stderr（含 16 kind 红例明细） |
| `tmp/` | 隔离的 TMP/TEMP（避免 Windows 临时目录噪声） |

## 10. 阶段 2 实际落地（lead GO 后执行）

### 10.1 改了哪些文件（全部 file:line）

| # | 文件:行 | 改动 |
| --- | --- | --- |
| 1 | `rust/server-rs/tests/goldens/`（40 个 `*.json.gz` + `SUMMARY.json`） | 用 `.artifacts/golden-expansion/staged/` 覆盖：39 kind / 1,168 例；逐文件 sha256 与 staged 相同（`SHA_MISMATCH=0`）；覆盖前 40 个文件已备份到 `.artifacts/golden-expansion/backup-goldens/` |
| 2 | `scripts/generate-bff-goldens.py:102` 前插入 D4b 块 | 原 `cases_for` 改名 `base_cases`；新增 `BOUNDARY`（b13–b24）、`birth_params`、`BOUNDARY_QUOTA`（H=6/M=9/默认 12）、`EXPECTED_CASES`（39 项合计 1,168）、`event_opts`、`boundary_cases`、`SPECIAL`（23 条极值/负例）、`extra_cases` |
| 3 | `scripts/generate-bff-goldens.py:102-162`（现为 `cases_for` wrapper） | `cases_for = base_cases(kind) + extra_cases(kind)`，并断言 `len == EXPECTED_CASES[kind]` 且 case id 不重复（配额漂移会直接 SystemExit） |
| 4 | `rust/xtask/src/main.rs:5`、`:247-250` | 头部注释 767/779 → 1168/1168；`if total != 1168` + 文案 |
| 5 | `rust/server-rs/tests/bff_goldens.rs:36-43` | `REPLAY_TODAY` 改 `(2026, 10, 23)`；注释写明 india 的 `transitDate` 是「录制当天」派生、整库必须同一自然日录完 |
| 6 | `scripts/ci/m0.sh:7`、`:53-56` | 注释 779 → 1,168 例；字段/哨兵/非 200 行数标注「随 expected-all 重生成再定，D4b 后 13 条非 200」 |
| 7 | 本文件 §10 | 阶段 2 实测与红例分析 |

未改（红线）：`rust/server-rs/tests/goldens/` 以外的 kind 级资产未动；`conclusion_assertions.rs`（含 `:36`
`ALL_CASE_ROWS=3675`、`:42` `ALL_REPLAY_TODAY`）与 `scripts/conclusion-assertions/**` 一字未动 —— 金标换代后这两处
**必然红**，须由 lead/rust-engine 在同批重生成（`expected-all.json` 的 `cases` 仍是 779）。

### 10.2 落地前的移植保真验证（先证明「代码生成 = 已验收的 staged」）

``.artifacts/golden-expansion/verify-port.py` 载入改造后的 `generate-bff-goldens.py`，对 39 kind 逐条比较
`cases_for(kind)` 生成的 request 与 staged 金标内 request（params 用 `sort_keys` JSON 归一）：

```text
kinds 39 total_cases 1168
mismatches []
CHECK_OK
```

同一脚本还验证「前 779 条 = 原 committed 金标 request」逐条相等（含 id 与顺序）⇒ 录制器改造**只做了 append**，
没有重排既有 case id（`emit-expected.mjs:83` 取 first case 的约束因此不破）。

### 10.3 门禁实跑（`cargo xtask verify-goldens`，隔离 TMP/TEMP）

```text
verify-goldens: running bff_goldens (this compiles first; ~3–5 min)
...
test result: FAILED. 2 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 306.83s
error: test failed, to rerun pass `--test bff_goldens`
verify-goldens: cargo test failed with exit code: 101
VERIFY_EXIT=1
```

- 通过 `comparator_identifies_only_serialisation_artefacts`、`negative_probes_reject_unknown_kinds_and_bad_params`；
  挂的是主用例 `bff_goldens`（`rust/server-rs/tests/bff_goldens.rs:122-219`，`:221` panic）。
- 合计 **1,114 / 1,168** 通过、**54 例红**，分布在 **16 个 kind**；其余 23 个 kind 全绿。
- 红色明细（`pass/total`，红 = total − pass）：astrology 21/25(4)、bazi 14/18(4)、calendar 19/24(5)、fendjing 22/24(2)、
  jinkou 38/39(1)、liureng-gods 18/24(6)、nanji 23/24(1)、nongli 18/24(6)、qimen 142/148(6)、secondary 28/29(1)、
  shenyishu 23/24(1)、taiyi 72/76(4)、wangji 16/18(2)、wuzhao 36/40(4)、ziwei 15/21(6)、zodiacalrelease 41/42(1)。
- 报告里采样到的红例 id **只有 b13/b14/b15/b17/b18/b20/b21**，无一条 b01–b12；且逐 kind「红数 ≤ 该 kind 新增数」
  成立 ⇒ 既有 779 例在金标换代后仍全绿。红例 id 的完整清单不可得：`bff_goldens.rs:45` `MAX_REPORTED_DIFFS=8`
  只保留每 kind 前 8 条 diff 明细（`B5`：这是测试的采样上限，不是红例数）。

### 10.4 54 例红例的分类（actual = rust 引擎，expected/金标 = legacy）

| 类 | 证据（`实际 != 金标`） | 判读 |
| --- | --- | --- |
| C1 节气时刻 1 秒级精度差 | ziwei b13/b14 `/result/chart/nongli/jieqiTime: "2024-02-04 16:27:07" != "2024-02-04 16:27:08"`（bazi/astrology/nongli/liureng-gods 同签名） | 两侧星历取整/ΔT 处理不同；不影响交界判定（都 > 16:26），但字段级必须一致才算「完全一致」 |
| C2 节气边界粒度按 kind 相反 | legacy 日级 / rust 时刻级：qimen b13 `干支 "癸卯年乙丑月戊戌日庚申時" != "甲辰年丙寅月…"`；fendjing b13 年柱、shenyishu b13 年柱、taiyi b13、wangji b13、nanji b13 `palaceSection "卯部" != "辰部"`、jinkou b13 `yuejiang "子" != "亥"`。反向：wuzhao b13 `solarTerm "立春" != "大寒"`、b15 `"冬至" != "大雪"` | 16:26:00 在立春（约 16:27）之前：legacy 在这 7 个 kind 用**日粒度**判节气（2024-02-04 当天即算立春后），rust 用**时刻**判；wuzhao 恰好反过来（rust 日粒度）。同一仓库两种口径并存，是「按 kind 各自实现」的历史债 |
| C3 闰月编码/标注约定不同 | calendar b17/b18 `days[].month "闰二月"/"闰四月" != "二月"/"四月"`；wuzhao b17 `lunarDate.raw.月 -2 != 2`；taiyi b17 `lunarText "2023年-2月1日" != "2023年2月1日"`；ziwei b17 `patterns` 少一条「马落空亡」（天马 + 旬空/截空），actual 多出「火铃照命」 | legacy 用「月=正数 + 独立 isLeap」表示闰月，rust 用「月=-2」；负号还泄漏进展示文本（taiyi）与杂曜判定（ziwei 旬空/截空），说明**闰月语义**在两侧不等价，不只是一个格式问题 |
| C4 精确时刻取整/进位 | secondary b20 `progressedDate.datetime "2025-02-21 16:54:59" != "16:55:00"`；zodiacalrelease b20 `zr[0].date "2025-01-01" != "2024-12-31"`（sublevel 顺移 1 天） | 跨年 00:00:00 这种整点上，时间/日期取整策略不同（秒级截断 vs 进位；日期归属用哪一侧的时区/取整） |
| C5 rust 侧功能缺口（最严重） | wangji b18 `status 500 != 200` + `ENGINE_ERROR "wangji wangxiang missing: 小满"`；fendjing b18 `fendjing.raw.命格 array length 0 != 2` | 不是舍入或口径，是**缺数据/缺规则**：旺相表没有「小满」条目直接 500；fendjing 命格规则在特定日期下一条都不产出。legacy 有答案而 rust 无，属真 bug |

另有 calendar b21（南半球高纬 −54.8/−68.3）1 例红，签名未在采样内出现（`MAX_REPORTED_DIFFS` 截断），
只能确认它不是 b13/b14/b17/b18；需单独复现（推测与高纬日出/日落或时区处理相关，**未验证**）。

**这些偏差为什么以前看不见**：旧 779 例的 12 个生日（b01–b12）全在普通日期上，既没有节气交界前后 1 分钟、
也没有闰月、跨年整点、南半球高纬 ⇒ 四类分歧一直潜伏。D4b 的 389 例新边界第一次把它们变成红字。

### 10.5 需要 lead 决策（阈值与口径不在我权限内）

1. **修 rust（推荐顺序）**：先 C5（wangji 小满 500、fendjing 命格空 → 真 bug），再 C4/C1（取整与 1 秒精度，改一侧即可对齐），
   C2/C3 需要先定契约（节气判定用日还是时刻、闰月用 `-2` 还是 `正数+isLeap`），再决定改哪侧。
2. **或先白名单**：把 54 例标 known-divergence（需改 `bff_goldens.rs` 的阈值/白名单，按规矩由 lead 统一改）。
3. **或暂缓落地**：`git checkout -- rust/server-rs/tests/goldens` 即可回到 779 例全绿；staged 产物在
   `.artifacts/golden-expansion/staged/`（`.gitignore:34` 的 `/.artifacts/` 忽略），随时可重拷回，不占仓库历史。
4. **无论选哪条**，`conclusion_assertions.rs:36/:42` 与两份 expected 都必须与金标同批处理，否则那份测试必红。

### 10.6 复跑命令（阶段 2 用过的原样命令）

```powershell
$tmp = Join-Path (Get-Location) '.artifacts\golden-expansion\tmp'; New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$env:TMP = $tmp; $env:TEMP = $tmp
$env:PATH = 'C:\Users\mi\.cargo\bin;' + $env:PATH
& 'C:\Users\mi\.cargo\bin\cargo.exe' xtask verify-goldens   # 期望 1168/1168；本轮 1,114/1,168（54 红）
# 只看方法级细节（不进 xtask 汇总）：
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens
```

回滚清单（5 处，全部已改）：`rust/server-rs/tests/goldens`、`scripts/generate-bff-goldens.py`、
`rust/xtask/src/main.rs`、`rust/server-rs/tests/bff_goldens.rs`、`scripts/ci/m0.sh`。
