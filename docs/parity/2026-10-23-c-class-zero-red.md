# C 类 2 条红收口：secondary 秒进位与 zodiacalrelease 日期口径

日期：2026-10-23
范围：`rust/horosa-western/src/astro_direction_swiss_original.rs`、`rust/horosa-western/src/western_time_lords.rs`、`rust/horosa-ephe/src/lib.rs`
结论：**C 类归零**。`cargo xtask verify-goldens --kinds secondary,zodiacalrelease` → `secondary PASS 29/29`、`zodiacalrelease PASS 42/42`（71/71，exit 0）。

## 1. 起点

A 类收口后全量 1,145/1,168，其中 C 类（Python 核心包谱系）只剩 2 条，且都落在同一个样本 **b20**（`{"date":"2025-01-01","time":"00:00:00","zone":"+08:00",lat 39.9,lon 116.4}`，本地午夜整点）：

| kind | 差异路径 | 金标 | 我方（修前） |
| --- | --- | --- | --- |
| secondary | `/result/methods/2/progressedDate/datetime`、`/time` | `2025-02-21 16:55:00` | `2025-02-21 16:54:59` |
| zodiacalrelease | `/result/zr/0/date` 与 `sublevel/{0,1,2,3}/date` | `2024-12-31`（子层同步 −1 天） | `2025-01-01` |

两者 request 逐字节相同，故都不是「录制漂移」，是实现口径差。

## 2. 根因一：secondary 的秒进位被 `clamp` 吃掉

原版（`project/astropy/astrostudy/astroextra.py:164-184 date_time_from_jd`，由 `build_progressions` :1790-1824 使用）：

```text
local_jd = jd + zone/24
(y,m,d,hour_float) = swisseph.revjul(local_jd, GREG_CAL)
hour   = int(hour_float)
minute = int((hour_float - hour)*60)
second = int(round(((hour_float-hour)*60 - minute)*60))
if second >= 60: second -= 60; minute += 1     # 秒满进分
if minute >= 60: minute -= 60; hour   += 1     # 分满进时（不跨日）
```

我方旧代码（`astro_direction_swiss_original.rs:121-131`）把秒写死 `second.clamp(0,59)`：b20 的 jd `2460727.8715248513` 反算是 `16:54:59.99…`，`round` 得 60 后被 clamp 成 59。

修法（逐字移植）：
- 新增 `py_round`：Python 3 `round(float)` 是**银行家舍入**（half-to-even），Rust `f64::round` 是 half-away-from-zero，仅在恰好 `.5` 时不同，按原版语义实现。
- 秒满 60 进分、分满 60 进时，**不做日进位**（原版 `hour` 可到 24，属参考侧异常，照抄不修）。

## 3. 根因二：zodiacalrelease 的日期必须走 flatlib `toCNString`

原版链路：
- `project/astropy/astrostudy/zreleasing.py:28-42 computeLevelInfo` → `startDate.toCNString()` 取 `parts[0]` 作 `date`；`compute` :103-116 用 `Datetime.fromJD(...)` 递推。
- `project/flatlib-ctrad2/flatlib/datetime.py:55-60 sweJdnDate` → `swisseph.jdut1_to_utc(localJD, geoflag)`；`:253-280 getLocalGregoDate/toCNString` 秒用 `'%02d' % sec` **截断**。

关键点：`swe_jdut1_to_utc` 在 UT1→UTC 换算里带约 **−0.18 秒**的偏移（`swedate.c:583`：`jd_et = jd_ut + swe_deltat_ex(...)` 后再反算 UTC，含 leap-second/ΔT 表）。b20 的 jd `2460676.1666666665` 加 `8/24` 在 f64 里**恰好等于** `2460676.5`，于是：
- 裸 `revjul(2460676.5)` → `2025-01-01 00:00:00`（我方旧实现 `floor(jd + zone/24 − 2440587.5)` 同结论）；
- 原版 `toCNString` → `2024-12-31 23:59:59`（**日期整体早一天**）。

修法：
- `rust/horosa-ephe/src/lib.rs` 新增 `pub fn ut1_to_utc_no_session(jd, gregorian)`：同一个 C 函数 `swe_jdut1_to_utc`，但**不持会话锁、不要求星历数据文件**（该函数只用内置 leap-second/ΔT 表，不读 `.se1`、不改会话配置）。选择无会话版本的原因：法达/年岁 129/黄道释放都可能被已持有 `EphemerisSession` 的调用栈调用，`SESSION_LOCK` 不可重入。
- `western_time_lords::civil_date` 改为 `ut1_to_utc_no_session(jd + zone/24, local_jd >= 2299160.5)` + 秒截断 + 取 `y/m/d`，并按 flatlib 处理天文年 0 → 历史年 −1。
- 该函数同时被 `firdaria`、`year129` 使用；两者在原版里同样用 `toCNString`（`firdaria.py:75-81/:91-113`、`yearsystem129.py:44-56`），故统一改是**更忠实**而非副作用。

## 4. 验证

| 命令 | 结果 |
| --- | --- |
| `cargo test --offline -q -p horosa-western --lib time_lord` | 1 passed（76 例 source oracle 全字段） |
| `cargo xtask verify-goldens --kinds secondary,zodiacalrelease` | secondary 29/29、zodiacalrelease 42/42，71/71 exit 0 |
| 全量 `cargo xtask verify-goldens` | 见 `.artifacts/lead-full-verify.log`（本次运行，含 solararc / returns 等同样使用 `local_stamp` 的 kind） |

金标、比较器、`reference_anomalies` 登记表均未改动；没有新增白名单，也没有放宽相等语义。

## 5. 反例留档（为何不能"改取整开关"凑）

- `Datetime('2025/01/01','00:00:00','+08:00').toCNString()` = `2024-12-31 23:59:59`（金标 ✓）
- `Datetime('2000/02/29','00:15:00','+08:00').toCNString()` = `2000-02-29 00:14:59`（本地日，**不是** UT 日；早前"zr 用 UT 日历日"的判断对 b05 不成立）
- `Datetime('1990/01/01','00:00:00','+08:00').toCNString()` = `1989-12-31 23:59:60`（参考侧会输出 60 秒，属其自身行为）
