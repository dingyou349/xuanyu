# calendar 参考侧 dayOfWeek 异常登记（2026-10-23）

日期：2026-10-23
状态：已登记并做进 `bff_goldens` 门禁（自红机制）；`--type A` 5 kind 全绿
范围：`rust/server-rs/tests/bff_goldens.rs`、`rust/server-rs/tests/support/reference_anomalies.rs`
前置：`docs/parity/2026-10-23-jieqi-exact-port-spec.md`、`docs/parity/2026-10-23-boundary-truth.md`

## 0. 结论

1. calendar 金标 24 例共 **912 行**，其中 **909 行** 的 `dayOfWeek` 满足 Java 口径
   `trunc(jdn+2) % 7`（`DateTimeUtility.getDayOfWeek` + `ConvertUtility.getValueAsLong`
   的 `new BigDecimal(v).longValue()` 向零截断），Rust 与之一致。
2. 恰好 **3 行**（b21 `#35`、b22 `#35`、b23 `#30`，全部是 `dayInt == 1` 的「初一」行）
   与其自身 `jdn` 不自洽，而它们的 dow 等于**相邻日期**的 dow ⇒ 参考侧生成这 3 行时用了相邻日期的实例。
3. 这 3 行同时是 912 行里**唯一带 `moonTime/moonJdn` 的行**（朔日行），与「初一」严格重合。
4. 已试并否证全部候选假设（下表），**不是 Rust 实现缺陷**；处置为「参考侧已知异常登记表」：
   逐条钉死「金标值 + 当前引擎值」，命中才跳过该字段并打印 `ANOMALY` 行，任一端漂移即测试红。

## 1. 统计口径（912 行）

- 样本：`rust/server-rs/tests/goldens/calendar.json.gz` 全部 24 例的 `result.days[]`
  （每例 38 行 → 24×38 = 912）。
- 复算公式：`dow = trunc(jdn + 2) % 7`，`trunc` 为向零截断（与 `new BigDecimal(v).longValue()` 同）。
- 结果：**base 909 / 912**（`jdn` 取金标自身的 `days[i].jdn`）。
- 3 行坏例全部为 `dayInt == 1`，且 `moonJdn != 0` / `moonTime != null`。

## 2. 三行明细（含邻行）

| case | idx | date | jdn（金标） | 金标 dow | 公式值 | 前一行 dow | 后一行 dow |
| --- | --- | --- | --- | --- | --- | --- | --- |
| b21 | 35 | 2024-07-06 | 2460498.056875 | 6 | 0 | 6 | 1 |
| b22 | 35 | 2024-07-06 | 2460497.9827314815 | 0 | 6 | 5 | 0 |
| b23 | 30 | 2024-12-31 | 2460675.9838888887 | 3 | 2 | 1 | 3 |

对应请求（用来解释时区与真太阳时日的差别）：

| case | 请求 | zone | 说明 |
| --- | --- | --- | --- |
| b21 | 2024-06-21 12:00:00，lat -54.8/lon -68.3 | -03:00 | 南半球；`days[]` 覆盖 2024-06-21 起 38 天，2024-07-06 是「七月初一」 |
| b22 | 2024-06-21 12:00:00，lat 69.65/lon 25 | +01:00 | 北极圈；同一农历初一，jdn 与 b21 差约 0.07 天 |
| b23 | 2024-12-21 12:00:00，lat 69.65/lon 25 | +01:00 | 极夜；2024-12-31 是「腊月初一」 |

三行的 `moonTime/moonJdn`（金标）：

| case | idx | moonJdn | moonTime |
| --- | --- | --- | --- |
| b21 | 35 | 2460497.4565427513 | `06:57:25（北京时间）` |
| b22 | 35 | 2460497.4565427513 | `06:57:25（北京时间）` |
| b23 | 30 | 2460675.4352901126 | `06:26:48（北京时间）` |

`moonTime` 在东八区编算、非 `+08:00` 附注「（北京时间）」，Rust 侧已与金标逐字符一致
（`rust/horosa-contract/src/nongli_calendar.rs:492-514`，`format_jdn_utc` 见 :1074-1097）。

## 3. 邻行自洽证据

- b21：`dow=6` = 前一行（2024-07-05，`dow=6`），而非后一行（`dow=1`）。
- b22：`dow=0` = 后一行（2024-07-07，`dow=0`），而非前一行（`dow=5`）。
- b23：`dow=3` = 后一行（2025-01-01，`dow=3`），而非前一行（`dow=1`）。
- ⇒ 三行的 dow 与**自身 date/jdn 都不自洽**，只与邻行自洽；且三个方向（前/后/后）不统一，
  说明不是「整表偏移」而是**这三行单独用了另一天的实例**去算 dow。
- 更早的证据链：Java 侧 `NongliHelper.getNongLi` 在 `NongLi(map)` 之后又执行
  `nongli.jdn = DateTimeUtility.getDateNum(realBirth, zone)`（jar 反编译
  `.artifacts/jarx/nongli.javap.txt`，Lead 2026-10-23 核查）：dow 来自 map、jdn 被重算一次，
  顺序上「先算 dow、后覆盖 jdn」成立；`.data/pc-core-build-spike` 里的 `dayInt==30` 补丁在
  **jar 里不存在**（`javap` 全文只有一处 `putfield dayOfWeek`），故不能照 spike 源码移植这段。

## 4. 已否证的假设（912 行全量实测）

| 假设 | 含义 | 命中 |
| --- | --- | --- |
| base | `trunc(jdn+2)%7`（jdn 取金标 `days[i].jdn`） | **909/912** |
| H1 | dow 用 `date + " 12:00:00"` 名义 birth 的 jdn | 871/912 |
| H2 | dow 用本命 birth 的 jdn | 129/912 |
| H3prev | dow = 上一行 dow | 1/912 |
| H3next | dow = 下一行 dow | 2/912 |

moon 系列假设（Lead 侧 `probe-dow-moon.cjs`，35 行样本）全部更差：
`moon 27/35`、`moonLocal 17/35`、`moonBj 18/35`、`moonHalf 17/35`。

⇒ 没有任何单一公式能同时解释 912 行；参考侧在这 3 行上自身不自洽，不构成可回归的期望值。

## 5. 处置：参考侧异常登记表

代码：`rust/server-rs/tests/support/reference_anomalies.rs`（模块头注释含完整背景与复跑引用）。

- `REF_ANOMALIES`（:34）恰好 3 条，字段 `kind/case_id/path/golden/engine/evidence`；
  `path` 与 `bff_goldens::diff` 打印的路径逐字符一致。
- `check()`（:89）：按 `(kind, case_id)` 命中条目后
  ①断言金标值 == 登记的 `golden`；②断言引擎值 == 登记的 `engine`；
  ③打印 `ANOMALY <kind>/<case> <path> golden=… engine=… — <evidence>`；
  ④返回要跳过的路径集合。**任一断言失败 → 测试直接红**（提示删除/更新登记表），不是静默放过。
- 比较器：`rust/server-rs/tests/bff_goldens.rs:106-115` `diff()` 新增 `skip: &BTreeSet<String>`，
  入口 `if out.len() >= limit || skip.contains(path) { return; }` —— **只跳过登记表列出的字段路径**，
  其余字段仍逐字比较；未登记 kind/case 的 `skip` 为空集，语义不变。
- 回放接线：`bff_goldens.rs:229-231` 每例先 `reference_anomalies::check(...)`，把命中路径记进
  `anomalies_seen`（:205），再调 `diff(..., &skip)`。
- 面积断言 1：全量回放（未设 `HOROSA_GOLDEN_KINDS`）时 `anomalies_seen.len() == REF_ANOMALIES.len()`
  （`bff_goldens.rs:262-267`）——登记表任一条没被真实命中（路径写错/金标结构漂移）即红。
- 面积断言 2：`reference_anomalies_registry_is_sound`（`bff_goldens.rs:349`）静态校验
  条数 == 3、每个 `path` 在金标响应里存在且值等于 `golden`、`golden != engine`。

## 6. 实测（本机，2026-10-23）

```
$ HOROSA_GOLDEN_KINDS=calendar cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens -- --nocapture
ANOMALY calendar/b21 /result/days/35/dayOfWeek golden=6 engine=0 — 2024-07-06 初一：dow 与自身 jdn(2460498.056875) 不自洽，等于前一日(2024-07-05)的 dow=6；zone -03:00
ANOMALY calendar/b22 /result/days/35/dayOfWeek golden=0 engine=6 — 2024-07-06 初一：dow 与自身 jdn(2460497.9827314815) 不自洽，等于后一日(2024-07-07)的 dow=0；zone +01:00
ANOMALY calendar/b23 /result/days/30/dayOfWeek golden=3 engine=2 — 2024-12-31 初一：dow 与自身 jdn(2460675.9838888887) 不自洽，等于后一日(2025-01-01)的 dow=3；zone +01:00
          calendar: PASS   24/24   cases=24
goldens: 24/24 cases, 1 kind(s) (filtered)
test result: ok. 4 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 88.09s
```

## 7. 复跑命令

```bash
export PATH="$HOME/.cargo/bin:$PATH"
export TMP='<repo>/.artifacts/tmp' TEMP='<repo>/.artifacts/tmp'
# 单 kind（会打印 3 条 ANOMALY）
HOROSA_GOLDEN_KINDS=calendar cargo test --offline --manifest-path rust/server-rs/Cargo.toml \
  --test bff_goldens -- --nocapture
# A 类五技法门禁
cargo run --offline -q -p xtask -- verify-goldens --type A
# 全量 1,168 例（登记表面积断言只在未过滤时生效）
cargo run --offline -q -p xtask -- verify-goldens
```

## 8. 风险与遗留

1. **自红机制的边界**：登记表钉的是「当前引擎值」。若后续重录 calendar 金标而参考侧恰好修掉这 3 行，
   `reference_anomalies_registry_is_sound` 会因 `golden != engine` 或值不符而红 —— 这是设计目标，
   处理方式是删条目（不是改条目值）。
2. **归因仍停在「参考侧不自洽」**：产生 `days[]` 的 `/calendar/month` 控制器不在
   `.data/pc-core-build-spike` 的 Java 快照里（jar 反编译也只覆盖 `NongliHelper`/`DateTimeUtility`），
   所以「为什么是邻日实例」没闭环到代码行；若将来补到该控制器，可回头验证并删除登记表。
3. **不覆盖性**：本登记表只处理 dow 这一字段；同三行的 `jdn/date/moonTime/moonJdn` 仍逐字比较，
   且已与金标一致（`calendar: 24/24` 在一次跑内同时证明）。
