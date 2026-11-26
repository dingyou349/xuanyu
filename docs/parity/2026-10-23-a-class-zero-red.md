# A 类（Java 原生）30 例红 → 0 的收口记录

日期：2026-10-23
范围：`docs/architecture/2026-10-23-type-migration-plan.md` §6 列出的 A 类 5 个 kind（bazi / calendar / liureng-gods / nongli / ziwei），共 111 例（18+24+24+24+21）。
依据：`docs/parity/2026-10-23-jieqi-exact-port-spec.md`（节气逐字移植规格）、`docs/parity/2026-10-23-boundary-truth.md`（边界真值包）、`docs/parity/2026-10-23-reference-anomalies.md`（参考侧异常登记）。

## 0. 结论

1. `cargo xtask verify-goldens --type A` → **111/111 例、5 kind 全 PASS**，exit 0（此前 30 红：bazi 4 / calendar 3 / liureng-gods 6 / nongli 1 / ziwei 6，其中 calendar 在中间口径回退时一度 13 红）。
2. 30 例红全部落到三条真实根因 + 一条参考侧异常：
   - R1 节气 jd 的数值层（`solve_term` 收敛方式 + `Datetime.fromJD` 量化往返）—— 影响 nongli / calendar / 所有嵌套 nongli；
   - R2 嵌套 nongli 与顶层 nongli 走了两条不同的时刻格式化链（顶层已 round、嵌套还在算术反算）；
   - R3 旧 Java 关系项数组的 `HashSet` 桶序（ganCong / ziHe / 子会 / 子穿）与农历 `moonJdn`/`moonTime`/闰月月份串；
   - R4 calendar 3 行 `dayOfWeek` 与自身 `jdn` 自相矛盾（参考侧不一致，登记为白盒异常，见 §1 R4）。
3. 全量 1,168 例：`verify-goldens` → **1145/1168**，A 类 0 红，剩 23 红全部在 B/C 类（按 Lead 指示本轮不动）。

## 1. 改了什么（按根因，file:line 为当前工作区行号）

### R1 节气 jd 数值层（逐字复刻 legacy）

- `rust/horosa-bazi/src/bazi_calendar.rs:334` `pub(crate) fn from_jd_roundtrip(jd, zone)`：复刻 `flatlib-ctrad2/flatlib/datetime.py:228-235` `fromJD`（local=jd+tz/24 → date=round(local) → hours=(local+0.5-date)*24 → 回推 jd）。
- `rust/horosa-bazi/src/bazi_calendar.rs:343` `pub(crate) fn cn_time_rounded(session, jd, zone)`：复刻 `astrostudy/jieqi/jieqiconst.py:338-346` `cnTimeRounded`（先 `fromJD(jd+0.5/86400)` 量化，再 `swe_jdut1_to_utc` 取年月日时分，**秒截断**）。
- `rust/horosa-bazi/src/bazi_calendar.rs:431` `fn solve_term(...)`：循环体改为「太阳视位置 → delta → `jd += delta/sun.speed` → **立刻** `from_jd_roundtrip` → 用本轮 delta 判 `|delta| <= 0.0003`」，对齐 `BirthJieQi.approach`（`BirthJieQi.py:76-105`）的收敛退出方式。
- `rust/horosa-bazi/src/bazi_calendar.rs:467` `fn term_value(...)`：`time` 改用 `cn_time_rounded`。
- `rust/horosa-bazi/src/traditional_solar_terms.rs:68`：24 气（含中气）的 `time` 由本地 `zoned_time` 改为 `crate::bazi_calendar::cn_time_rounded`，与十二节共用一条格式化链。
- `rust/horosa-contract/src/nongli_calendar.rs:775` `fn terms_for(...)`：节气表直接取共享层 `time` 串（不再自行格式化）；十二节命中分支优先用该串。

实测证据（参考侧 Python 探针 + Rust 同批 jd）：1984 立春 jd `2445735.1380164356`（legacy 23:18:44）、2024 立春 jd `2460344.8521631947`（16:27:08）——两者秒小数 44.29993 / 07.61011，`+0.5` 后截断正好 44 / 08，与金标一致；朴素 `(frac+0.5)*86400` 会差 −0.33~+0.66 秒，故必须走 fromJD 往返 + `swe_jdut1_to_utc`。

### R2 嵌套 nongli 与顶层 nongli 的时刻链

- `rust/astrostudycn/src/shared_bazi.rs:259-353`：出生时刻命中节气时写 `jieqi/jieqiTime/jieqiJdn`；`jieqiTime` 改为优先取历法层 `prevJie/nextJie` 的 `time` 串（已是 `cnTimeRounded` 口径），取不到才退回原算术反算。修前 bazi/ziwei/liureng-gods 的 b13/b14 全是 `16:27:07 != 16:27:08`。

### R3 关系项桶序 + 农历 moon/闰月

- `rust/horosa-bazi/src/bazi_columns.rs:446` `fn java_string_hash` / `:460` `fn hashset_order` / `:478` `fn relations`：复刻旧 Java `FourColumns.setupGanCong/setupGanHe/setupZiHe6`（`.data/pc-core-build-spike/source/astrostudy/src/main/java/spacex/astrostudy/model/FourColumns.java:240-309`）的插入序 + `HashSet` 桶序（cap 从 16 起按 0.75 装载率翻倍，桶内保持插入序；rank = `spread(item_hash) & (cap-1)`，item_hash = `java_string_hash(zhu) * java_string_hash(cell)`）。修前 b19/b20 的 `ganCong/金木阳/0..1/{zhu,cell}` 与 b08 的 `ziHui/ziCuan` 顺序相反。
- `rust/astrostudycn/src/shared_bazi.rs:186-196`：`month` 剥掉「闰/閏」前缀（闰信息只在 `leap` 布尔；金标 b17/b18 `month="二月"/"四月"` + `leap=true`）。
- `rust/horosa-bazi/src/bazi_calendar.rs:366` `pub fn moon_of_date(local_date)`（配 `:390 fn jdn_civil_date`、`:404 fn legacy_clock_string`）：由 `compute_lunar_year` 的 `months[].firstJd` 反查该农历月初的瞬时 jd 与本地时刻串（秒截断、不加 0.5 秒，对应 flatlib `toCNString`）；`rust/astrostudycn/src/shared_bazi.rs:316-322` 用它填 `moonTime`/`moonJdn`（原为 `null` / `0.0`）。一处修复同时转绿 bazi b17/b18、liureng-gods b17-b20、ziwei b17（ziwei 的 `patterns` 4 vs 5 是该链下游，`sameAnyOf` 算子无需改动）。

### R4 calendar 3 行 dayOfWeek（参考侧异常登记）

- `rust/server-rs/tests/support/reference_anomalies.rs:34` `REF_ANOMALIES` 3 条（b21 `/result/days/35/dayOfWeek` golden 6 / engine 0；b22 同路径 0 / 6；b23 `/result/days/30/dayOfWeek` 3 / 2），`:89 pub fn check` 命中时**双断言**金标值与引擎值并打印 `ANOMALY` 行，任一侧不符即红（修复后必须删条目）。
- `rust/server-rs/tests/bff_goldens.rs:21-22` 引入模块；`:188-231` 单技法过滤 + `check(...)` 得 skip 路径集合；`:229-231` 比较器跳过这些路径并累计；`:262-267` 未过滤时断言命中条数 == 登记条数；`:349` `reference_anomalies_registry_is_sound`（条数、kind、路径存在性、golden != engine）。
- 归因数据（912 行日历行）：`trunc(jdn+2)%7` 与金标吻合 909 行；3 行例外恰为 912 行里唯一带 `moonTime/moonJdn` 的「农历初一」行，且 dow 与前一/后一行自洽而与自身 jdn 不符；jar 反编译（`.artifacts/jarx/nongli.javap.txt`、`dtu.javap.txt`）确认 `getNongLi` 在 `NongLi(map)` 之后又用本命 jdn 覆盖 `nongli.jdn`，而 `dayOfWeek` 沿用前者 —— 属参考实现自身不一致，非 Rust 缺陷。详见 `docs/parity/2026-10-23-reference-anomalies.md`。

## 2. 单技法机制（先落地机制再逐 kind 修）

- `rust/xtask/src/main.rs:191` `KINDS_A`、`:203 fn kinds_of_type`、`:219 fn parse_selection`：`verify-goldens --kinds a,b` / `--type A|B|C|D`（A/B/C/D 与迁移计划 §1 同源；C 类补回计划漏掉的 `chart3d`，40 = 5+17+17+1）。
- `rust/xtask/src/main.rs:294-295`：过滤时给子进程设 `HOROSA_GOLDEN_KINDS`。`rust/server-rs/tests/bff_goldens.rs:66 fn selected_kinds`、`:188-201` 过滤并打印 `filter:` 行、`:345-348` 每 kind 一行 `PASS/FAIL pass/total cases=n`。
- 实测：`cargo run -q -p xtask -- verify-goldens --kinds bazi` 真只跑 1 kind（bazi 18/18，约 17s）；`--type A` 5 kind 111 例（约 90s）。

## 3. 验证命令与实测输出

```bash
export PATH="$HOME/.cargo/bin:$PATH"
mkdir -p .artifacts/tmp; export TMP="$PWD/.artifacts/tmp" TEMP="$PWD/.artifacts/tmp"  # 规避 Windows LNK1104
cargo xtask verify-goldens --type A          # 期望 111/111、exit 0
cargo xtask verify-goldens                   # 全量 1,168 例，A 类全绿
```

`--type A` 实测（真实输出）：

```
  bazi             PASS  18/18  cases=18
  calendar         PASS  24/24  cases=24
  liureng-gods     PASS  24/24  cases=24
  nongli           PASS  24/24  cases=24
  ziwei            PASS  21/21  cases=21
verify-goldens: 111/111（5 kind，--type A（5 kind））
verify-goldens: --type A（5 kind） 全绿（过滤跑，跳过 1168 例总数校验）
```

全量实测（`.artifacts/full-1168.log`）：`verify-goldens: 1145/1168（39 kind，全部）`，子进程 `test result: FAILED. 3 passed; 1 failed; ... finished in 286.85s`；A 类五 kind 全 PASS；23 红分布：fendjing 22/24、jinkou 38/39、nanji 23/24、qimen 142/148、secondary 28/29、shenyishu 23/24、taiyi 72/76、wangji 16/18、wuzhao 36/40、zodiacalrelease 41/42。

逐口径对比（同一份代码只换格式化口径，nongli/calendar 共 48 例）：

| 口径 | nongli | calendar | 合计 |
| --- | --- | --- | --- |
| 基线（算术反算 + 截断） | 23/24 | 11/24 | 34/48 |
| 两侧都 round-of-jd（V1） | 23/24 | 11/24 | 34/48 |
| 十二节用共享 time 串 + 缺省 round（V2） | 23/24 | 11/24 | 34/48 |
| 一律截断 jd | 21/24 | 4/24 | 25/48 |
| **逐字移植（fromJD 往返 + cnTimeRounded + solve_term）** | **24/24** | **24/24**（含 3 行登记） | **48/48** |

说明：V1/V2 与基线同分说明差异不在「取整开关」，而在 jd 数值本身（R1），故任何全局取整策略都无法收敛；这也是为什么不能给 nongli 与 calendar 选同一条全局规则。

## 4. 遗留 / 风险

1. **B/C 类 23 红未动**（按 Lead 指示）：fendjing / jinkou / nanji / shenyishu / taiyi / wangji / wuzhao 多为数据缺口与日/分钟粒度差异（`docs/parity/2026-10-23-boundary-truth.md` 的 C2/C5），qimen 6 红与 boundary 边界簇相关，zodiacalrelease 1 红属整数日截断；它们不阻塞 A 类完工。
2. calendar 3 行依赖**白盒登记**：参考侧若修好，`reference_anomalies_registry_is_sound` 会直接变红提示删条目；这是有意的，不是白名单。
3. `moon_of_date` 每次调用都会 `compute_lunar_year` 三次（year-1/year/year+1），目前只命中年内几个特定日期，缓存未做；单例耗时在毫秒级，暂不优化。
4. `cn_time_rounded` 依赖 `EphemerisSession`（`ut1_to_utc` 需要历书段）；纯算术回退路径只用于 session 构造失败时，与 legacy 行为不完全等价（未在金标中触发）。
5. 结论级门禁（`conclusion_assertions`）已按 1,168 例重录冻结件（`scripts/conclusion-assertions/expected-all.json`：kinds=39 / cases=1168 / rows=5500 / missing=70 / non200=13 / sha256=1c7011bb…），`ALL_REPLAY_TODAY=(2026,10,23)`；该门禁同时暴露 B/C 类字段级红例（属预期）。

## 5. 复跑清单

```bash
node scripts/conclusion-assertions/emit-expected-all.mjs --write   # 金标变更后重录全用例冻结件
node scripts/conclusion-assertions/emit-expected-all.mjs --check   # 校验冻结件与金标一致
node scripts/conclusion-assertions/emit-expected.mjs --write       # 188 行 kind 级首例冻结件
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test tarot_conclusions
bash scripts/ci/m0.sh                                             # 全门禁（含上述两项）
```
