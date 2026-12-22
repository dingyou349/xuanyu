//! 历法契约（nongli / calendar）
//!
//! 负责 kind：nongli(12 例), calendar(12 例)
//! 验收：`cargo test --offline nongli_golden` / `cargo test --offline calendar_golden`
//! 金标：`rust/server-rs/tests/goldens/{nongli,calendar}.json.gz`（旧 Spring BFF + 固定核心离线录制）
//!
//! ## 交付状态（实测，命令可复跑）
//! - `cargo test --offline nongli_golden`  → **12/12 通过**（exit 0）
//! - `cargo test --offline calendar_golden` → **12/12 通过**（exit 0，约 39 s）
//!
//! ## 金标重录记录（2026-10-19，Lead 批准）
//! 旧 `calendar.json.gz` 的 `moonJdn/moonTime` 在 12 例里**混了两种星历口径**（`moonJdn` 差 0.096–2.37 s），
//! 导致 `calendar` 最多只能 9/12。根因链条（已逐条证实，非推测）：
//! 1. `scripts/core-runner.py:104-107`：该 Windows Swiss 构建把**星历文件路径保存在线程局部**，
//!    进程级 fast-path 缓存会让 HTTP worker 跳过初始化 ⇒ 有的 worker 用真 `.se1`，有的静默回落 Moshier；
//! 2. 两线程最小实验（同一进程）：调过 `swe.setPath` 的线程 sun_lon=`276.2263890698877`，
//!    未初始化的线程 sun_lon=`276.226387937641`（月球黄经差 2.7e-4° ⇒ 朔瞬时约 2 s）；
//! 3. 把混口径**固化**下来的是旧核心的月表落盘缓存 `.data/core-mongo/nongli.json`（`AstroCacheHelper`
//!    的 Mongo fallback，见 `NongliHelper.java:342-354`）；仅重启服务不清缓存时，重录结果与旧金标**逐字段相同**。
//!
//! 处置：清空该缓存 + 重启本地固定核心（`scripts/start-local.ps1`）后，12 例口径统一为**真 `.se1`（SWIEPH）**
//! （例：b01 `1989-12-28` 的 `moonJdn` 由 `2447888.63863753` → `2447888.638615562`），
//! 再用 `python scripts/generate-bff-goldens.py --api http://127.0.0.1:8088 --kinds calendar,nongli` 重录；
//! 两 kind 均 `deterministic: true`，`nongli` 内容零变化，`calendar` 仅 6 例的 `moonJdn/moonTime` 改为统一口径。
//! 本实现的朔瞬时随之固定用 `SWIEPH`（`bazi_lunar_shouxing::approach_new_moon`，与仓内 `resources/ephe`
//! 及其它 family 一致）。
//!
//! 回归确认：`analysis`(4/19 抽样)、`harmonic`(2/24)、`draconic`(2/19) 的旧金标与统一 SWIEPH 后的核心输出
//! **逐字节相同** ⇒ 这些已在 `MIGRATED` 的 kind 未被该线程级口径缺陷污染。
//!
//! ## 参考源码与移植口径（逐条 provenance）
//! 旧 BFF 入口：
//! - `.data/pc-core-build-spike/source/astrostudycn/.../controller/NongliController.java`（`/nongli/time`）
//! - 同目录 `controller/CalendarController.java`（`/calendar/month`）
//! 二者都只做入参整形后调用 Java 核心：
//! - `astrostudycn/model/OnlyFourColumns.getNongli()`：`NongliHelper.getNongLi(...).toMap()` **+ `bazi`（FourColumns）+ `direct`**
//! - `astrostudy/helper/NongliHelper.java`（772 行）：农历日/月表判定、`jieord`、`jiedelta`、`chef`（用事）
//! - `astrostudy/model/NongLi.java`：字段集（`toMap()` 的 28 个标量键）
//! - `astrostudy/helper/JieqiChef.json`：节气用事表（**本仓已有逐字副本** `rust/xuanyu-engine/data/ziwei/JieqiChef.json`，sha256 一致）
//! - `astrostudy/helper/BaZiHelper.getMonthGanziStr`：五虎遁月干；`StemBranch.JiaZiNaYing/NaYingElement`：纳音与纳音五行
//! - `astrostudy/helper/QiMengHelper.getGua`：读 `qimeng/奇门年卦.xlsx`（**录制核心的资源里不存在该 xlsx** →
//!   金标 12/12 例 `qimengYearGua` 均为 `null`；本实现按「资源缺失 → null」如实处置，不编造年卦）
//! 算法本体**不重写**：本仓 `web/src-tauri`（crate `xuanyu_lib`）已把 lunar-javascript / Java 历法与
//! BaZi 模型逐字移植，直接复用：
//! - `bazi_calendar::compute_calendar`   → 真太阳时 `solarTime`、瞬时儒略日 `basisJd`、`prevJie/nextJie`、四柱
//! - `bazi_lunar::compute_ui_calendar`   → 农历年/月/日名（`yearGZByLunar`/`month`/`day`/`monthNum`/`dayNum`/`leap`）
//! - `bazi_columns::compute_four_columns`→ 金标 `bazi` 对象（19 顶层键；每柱 20 键；实测与金标逐字节同构）
//! - `bazi_columns::compute_ganzi`       → 大运主/子柱（Java `FateDirect` 的柱体）
// 2026-10-23 拆桶后 nongli/calendar 两个 kind 的载荷搬到 kinds/a-java-native/，
// 本文件只剩历法引擎：java_args 与 Validated 不再被引用（保留 ContractError 给载荷错误）。
use super::ContractError;
use serde_json::{json, Map, Value};

// ── 常量表（逐字移植自参考源码）────────────────────────────────────────

/// `StemBranch.java:55-70` `JiaZiNaYing` / `JiaZiNaYingElement`（60 甲子 → 30 纳音 + 五行下标）。
/// 这里只需「干支 → 纳音 / 纳音五行（中文）」，直接复用 `bazi_columns` 的 `naying` 与英文元素再映射为中文
/// （Java `FiveElement.toString()` 返回 木/火/土/金/水）。
fn element_cn(english: &str) -> &'static str {
    match english {
        "Wood" => "木",
        "Fire" => "火",
        "Earth" => "土",
        "Metal" => "金",
        "Water" => "水",
        _ => "",
    }
}

/// `BaZiHelper.MonthZi`：节气月序号(1=寅) → 地支。
const MONTH_ZI: [&str; 12] = ["寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥", "子", "丑"];
use xuanyu_core::shared_primitives::{BRANCHES, STEMS};

/// `JieqiChef.json`（本仓 `data/ziwei/JieqiChef.json`，与参考 Java 资源 sha256 一致）。
const JIEQI_CHEF_JSON: &str = include_str!("data/ziwei/JieqiChef.json");

/// 节气 → [(用事天干, 天数)]，保持 JSON 顺序（Java 用 `jieqiChefMap` 的有序 Tuple 数组扫描）。
pub(crate) fn chef_table() -> Vec<(String, Vec<(String, i64)>)> {
    let parsed: Value = serde_json::from_str(JIEQI_CHEF_JSON).unwrap_or(Value::Null);
    let mut out = Vec::new();
    if let Some(map) = parsed.as_object() {
        for (jieqi, list) in map {
            let mut tuples = Vec::new();
            if let Some(items) = list.as_array() {
                for item in items {
                    if let Some(pair) = item.as_object() {
                        for (gan, days) in pair {
                            tuples.push((gan.clone(), days.as_i64().unwrap_or(0)));
                        }
                    }
                }
            }
            out.push((jieqi.clone(), tuples));
        }
    }
    out
}

// ── JD / 日期工具（`DateTimeUtility` + `JdnHelper` 的最小等价实现）────────

// 2026-10-23 拆桶：原 `days_from_civil` / `jd_ut_midnight` 只被搬走的 calendar() 用到，
// 现已无引用（其余时间换算都用 `get_only_date_num` / `format_jdn`），随载荷一起删除。

// ── Java `DateTimeUtility` 的儒略日/日期换算（逐式复刻，含 Gregorian/Julian 1582 分界）────────
//
// `getDateNum(date, zone)` = `getOnlyDateNum(date) + (getTimeNum(time) - getZoneJdn(zone)) - 0.5`
// （`DateTimeUtility.java:639-645`）；`getDayOfWeek(jdn)` = `(long)(jdn + 2) % 7`（`:804-808`）。
// 这些式子的运算分组决定了 double 末位，必须逐式照抄，否则金标 f64 比对差 1 ULP。

/// `getOnlyDateNum`：公历/儒略历整数儒略日（1582-10-15 前用儒略历）。
fn only_date_num(y: i64, m: i64, d: i64) -> i64 {
    let a = (14 - m) / 12;
    let mut yy = y + 4800 - a;
    if y < 0 {
        yy += 1;
    }
    let mm = m + 12 * a - 3;
    let gregorian = !(y < 1582 || (y == 1582 && m < 10) || (y == 1582 && m == 10 && d < 15));
    if gregorian {
        d + (153 * mm + 2) / 5 + 365 * yy + yy.div_euclid(4) - yy.div_euclid(100) + yy.div_euclid(400) - 32045
    } else {
        d + (153 * mm + 2) / 5 + 365 * yy + yy.div_euclid(4) - 32083
    }
}

/// `getTimeNum`：(时 + 分/60 + 秒/3600)/24。
fn time_num(date_time: &str) -> Option<f64> {
    let (h, mi, s) = split_hms(date_time)?;
    let mut n = h as f64 + mi as f64 / 60.0;
    n += s as f64 / 3600.0;
    Some(n / 24.0)
}

/// `getZoneJdn`：时区（小时+分/60)/24，带符号。
fn zone_num(zone: &str) -> f64 {
    zone_hours(zone) / 24.0
}

/// `DateTimeUtility.getDateNum(date + " " + time, zone)`（逐式复刻）。
pub(crate) fn get_date_num(date: &str, time: &str, zone: &str) -> Option<f64> {
    let (y, m, d) = split_ymd(date)?;
    let date_num = only_date_num(y, m, d);
    let tm = time_num(time)?;
    let zn = zone_num(zone);
    Some(date_num as f64 + (tm - zn) - 0.5)
}

/// 儒略日数 → 公历/儒略历日期（`getOnlyDateNum` 的逆）。
fn civil_from_jdn(jdn: i64) -> (i64, i64, i64) {
    let a = jdn + 32044;
    let b = (4 * a + 3) / 146097;
    let c = a - 146097 * b / 4;
    let d = (4 * c + 3) / 1461;
    let e = c - 1461 * d / 4;
    let m = (5 * e + 2) / 153;
    let day = e - (153 * m + 2) / 5 + 1;
    let month = m + 3 - 12 * (m / 10);
    let mut year = 100 * b + d - 4800 + m / 10;
    // 注意：`m / 10` 已补偿 1/2 月的跨年（`month = m + 3 - 12*(m/10)`），**不可**再加 `if month <= 2`，
    // 否则 1/2 月日期会整体错一年（金标 b03 的 1984-02-04 立春曾因此变成 1985）。
    let _ = &mut year;
    (year, month, day)
}

/// `JdnHelper.getDateFromJdn(jdn, zone)`：`jdn + zone + 0.5` 的整数日为 JDN、余数为当日秒。
pub(crate) fn format_jdn(jdn: f64, zone: &str, truncate_seconds: bool) -> String {
    if jdn < 2299160.1666666665 {
        if let Ok(converted)=xuanyu_bazi::calendar_engine::compute_jdn_date_bff(&json!({"jdn":jdn,"zone":zone})){
            if let Some(stamp)=converted["date"].as_str(){return stamp.to_string();}
        }
    }
    let local = jdn + zone_num(zone) + 0.5;
    let mut day = local.floor() as i64;
    let frac = local - day as f64;
    let raw = frac * 86400.0;
    let mut secs = if truncate_seconds { raw.floor() as i64 } else { raw.round() as i64 };
    if secs >= 86400 {
        secs -= 86400;
        day += 1;
    }
    let (y, m, d) = civil_from_jdn(day);
    let (h, mi, s) = (secs / 3600, (secs % 3600) / 60, secs % 60);
    format!("{y:04}-{m:02}-{d:02} {h:02}:{mi:02}:{s:02}")
}

/// `DateTimeUtility.getDayOfWeek(jdn)` = `(long)(jdn + 2) % 7`（0=周日）。
fn day_of_week(jdn: f64) -> i64 {
    let days = (jdn + 2.0) as i64;
    days % 7
}

pub(crate) fn split_ymd(date: &str) -> Option<(i64, i64, i64)> {
    let (ym,day)=date.trim().rsplit_once('-')?;
    let (year,month)=ym.rsplit_once('-')?;
    let y: i64 = year.parse().ok()?;
    let m: i64 = month.parse().ok()?;
    let d: i64 = day.parse().ok()?;
    Some((y, m, d))
}

fn split_hms(time: &str) -> Option<(i64, i64, i64)> {
    let mut it = time.trim().split(':');
    let h: i64 = it.next()?.parse().ok()?;
    let mi: i64 = it.next()?.parse().ok()?;
    let s: i64 = it.next().unwrap_or("0").parse().ok()?;
    Some((h, mi, s))
}

fn zone_hours(zone: &str) -> f64 {
    let bytes = zone.as_bytes();
    if bytes.len() != 6 {
        return 0.0;
    }
    let sign = if bytes[0] == b'-' { -1.0 } else { 1.0 };
    let h: f64 = zone[1..3].parse().unwrap_or(0.0);
    let m: f64 = zone[4..6].parse().unwrap_or(0.0);
    sign * (h + m / 60.0)
}

pub(crate) fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

/// One `NongliHelper.getNongLiSeries` context. v3.17.0 keys the batch cache by
/// `(birth_timestamp, zone, ad)` so two moments on the same day before/after a
/// solar term never share each other's `jiedelta` or `monthGanZi`.
#[derive(Default)]
pub(crate) struct NongliBatch {
    days: std::collections::HashMap<(String, String, i64), Value>,
}

fn nongli_batch_real_calendar(args: &Value) -> Result<Value, String> {
    let mut calendar = xuanyu_bazi::bazi_calendar::compute_nongli_day_calendar(args)?;
    let solar_birth = text(&calendar, "solarTime");
    let (date, time) = solar_birth.split_once(' ').ok_or("Missing monthly solar birth")?;
    let jd = get_date_num(date, time, text(args, "zone")).ok_or("Missing monthly solar JD")?;
    let prev = calendar["prevJie"]["jd"].as_f64().ok_or("Missing prior monthly term")?;
    let next = calendar["nextJie"]["jd"].as_f64().ok_or("Missing next monthly term")?;
    // The existing term window is sufficient unless the solar offset
    // moves this raw lookup across one of its two boundaries.
    if jd < prev || jd >= next {
        let mut real = args.clone();
        real["date"] = json!(date);
        real["time"] = json!(time);
        real["timeAlg"] = json!(1);
        let terms = xuanyu_bazi::bazi_calendar::compute_nongli_day_calendar(&real)?;
        calendar["prevJie"] = terms["prevJie"].clone();
        calendar["nextJie"] = terms["nextJie"].clone();
    }
    // The record builder reads the lookup timestamp from clockTime.
    calendar["clockTime"] = calendar["solarTime"].clone();
    Ok(calendar)
}

impl NongliBatch {
    pub(crate) fn record(
        &mut self,
        args: &Value,
        ad: i64,
        chef: &[(String, Vec<(String, i64)>)],
    ) -> Result<Value, ContractError> {
        self.record_at(args, ad, chef, 0)
    }

    fn record_at(
        &mut self,
        args: &Value,
        ad: i64,
        chef: &[(String, Vec<(String, i64)>)],
        depth: usize,
    ) -> Result<Value, ContractError> {
        if depth > 8 {
            return Err(ContractError::Engine("Nongli monthly lookahead did not advance".into()));
        }
        let mut record = nongli_record_with_calendar(
            args, ad, chef, true, false, true,
            nongli_batch_real_calendar,
        )?;
        let zone = text(args, "zone");
        let jieqi_by_clock = text(args, "jieqiFrame") == "absolute";
        let key = (text(&record, "birth").to_string(), zone.to_string(), ad);
        let cached = self.days.entry(key).or_insert_with(|| record.clone());
        // These are NongLi's raw fields and their pure derived month/year
        // fields. Only birth, jdn, dayGanZi and time are recomputed per call.
        for field in [
            "year", "yearJieqi", "month", "day", "dayInt", "monthInt", "leap",
            "monthGanZi", "yearNaying", "yearNayingElement", "jieqiYearNaying",
            "jieqiYearNayingElement", "ad", "dayOfWeek", "jieqi", "jieqiTime",
            "jieqiJdn", "jieqiAtDayStart", "jieqiAtDayStartTime", "moonTime",
            "moonJdn", "date", "chef", "jiedelta", "jieord", "qimengYearGua",
        ] {
            record[field] = cached[field].clone();
        }
        // v3.17.0: only when jieqiByClock ("absolute") is requested do we copy
        // solar-term fields from the clock timestamp onto the solar-time record.
        let clock_birth = format!("{} {}", text(args, "date"), text(args, "time"));
        if jieqi_by_clock && clock_birth != text(&record, "birth") {
            let clock_key = (clock_birth, zone.to_string(), ad);
            if !self.days.contains_key(&clock_key) {
                let mut clock = args.clone();
                clock["timeAlg"] = json!(1);
                let raw_clock = nongli_record_with_calendar(
                    &clock, ad, chef, true, false, true,
                    |args| {
                        let mut calendar = xuanyu_bazi::bazi_calendar::compute_nongli_day_calendar(args)?;
                        calendar["solarTime"] = calendar["clockTime"].clone();
                        Ok(calendar)
                    },
                )?;
                self.days.insert(clock_key.clone(), raw_clock);
            }
            let clock = &self.days[&clock_key];
            for field in [
                "yearJieqi", "monthGanZi", "jieqi", "jieqiTime", "jieqiJdn",
                "chef", "jiedelta", "jieord", "jieqiAtDayStart", "jieqiAtDayStartTime",
                "jieqiYearNaying", "jieqiYearNayingElement",
            ] {
                record[field] = clock[field].clone();
            }
        }
        if record["dayInt"] == 30 {
            // The Java recursion starts from the already corrected realBirth
            // plus a day and applies the true-solar correction once more.
            let next_birth = format_jdn(
                record["jdn"].as_f64().ok_or(ContractError::InvalidInput)? + 1.0,
                zone,
                false,
            );
            let (date, time) = next_birth.split_once(' ').ok_or(ContractError::InvalidInput)?;
            let mut next_args = args.clone();
            next_args["date"] = json!(date);
            next_args["time"] = json!(time);
            let mut next = self.record_at(&next_args, ad, chef, depth + 1)?;
            if next["dayInt"] == 2 {
                next["dayInt"] = json!(1);
                next["day"] = json!("初一");
                // v3.16.1 NongliHelper.java: copy all jieqi fields (`copyJieqiFields`) on day-30 lookahead.
                for field in [
                    "dayGanZi", "birth", "time", "date",
                    "yearJieqi", "monthGanZi", "jieqi", "jieqiTime", "jieqiJdn",
                    "chef", "jiedelta", "jieord", "jieqiAtDayStart", "jieqiAtDayStartTime",
                    "jieqiYearNaying", "jieqiYearNayingElement",
                ] {
                    next[field] = record[field].clone();
                }
                return Ok(next);
            }
        }
        Ok(record)
    }
}

// ── NongLi 单例（`OnlyFourColumns.getNongli()` 的载荷）──────────────────

struct EngineInputs {
    /// `bazi_calendar::compute_calendar` 的回包（含真太阳时/儒略日/节气/四柱/luck）。
    calendar: Value,
    /// `compute_four_columns` 的回包 = 金标 `bazi` 对象。
    bazi: Value,
}

/// 跑一次底层历法（等价 `OnlyFourColumns` 构造里的 `compute_calendar` + `getFourColums`）。
fn engine_inputs(
    args: &Value,
    calculate_calendar: impl FnOnce(&Value) -> Result<Value, String>,
) -> Result<EngineInputs, ContractError> {
    let calendar = calculate_calendar(args)
        .map_err(|e| ContractError::Engine(format!("bazi_calendar: {e}")))?;
    let mut bazi = xuanyu_bazi::bazi_columns::compute_four_columns(&calendar, args)
        .map_err(|e| ContractError::Engine(format!("bazi_columns: {e}")))?;
    // 国老十二支神：`compute_four_columns` 的元数据阶段留 `null`（后续层填充），
    // `enrich_four_columns`（bazi_analysis.rs:876 `guolao`）给出 Java `GuoLaoGods` 同构结果；
    // 金标 `bazi` 其余层（goodGods/gua64/starCharger）保持元数据阶段原值，故只取 `guolaoGods`。
    let enriched = xuanyu_bazi::bazi_analysis::enrich_four_columns(&bazi, args)
        .map_err(|e| ContractError::Engine(format!("bazi_analysis: {e}")))?;
    if let Some(gods) = enriched.get("guolaoGods") {
        bazi["guolaoGods"] = gods.clone();
    }
    // 关系表（合/冲/穿/刑/会/聚）在 Java 里是 `Map<String, Set<Item>>`（`FourColumns.java:59-67`），
    // `Item.hashCode() = zhu.hashCode() * cell.hashCode()`（`:37-41`，int 溢出）⇒ 序列化顺序 = HashSet 桶序。
    // 直接复用 `astrostudycn::java_hashset::reorder_item_array`（`xuanyu-engine` 已依赖该 crate），不再本地维护副本。
    for key in [
        "ganHe", "ganCong", "ziCong", "ziHe6", "ziHe3", "ziHui", "ziXing", "ziCuan", "ziPo",
    ] {
        if let Some(map) = bazi.get_mut(key).and_then(Value::as_object_mut) {
            for value in map.values_mut() {
                if value.is_array() {
                    *value = astrostudycn::java_hashset::reorder_item_array(value);
                }
            }
        }
    }
    // 国老支神：Java `GuoLaoZiGods.goodGods/badGods/neutralGods` 是 `HashSet<String>`
    // （`GuoLaoZiGods.java:15-17`），桶序 + **插入序**；插入序 = `gods.json` 规则数组序
    // （`GodsHelper.findGuoLaoGods`，`GodsHelper.java:252-312`：只取 `valueType=="支"`、`set.size()==1`，
    // 之后追加 `空亡`(badGods) 与 `岁殿`(neutralGods)）。故同桶时用规则序号排序。
    if let Some(zi_gods) = bazi
        .get_mut("guolaoGods")
        .and_then(|v| v.get_mut("ziGods"))
        .and_then(Value::as_object_mut)
    {
        for entry in zi_gods.values_mut() {
            for key in ["goodGods", "badGods", "neutralGods"] {
                if let Some(list) = entry.get_mut(key).and_then(Value::as_array_mut) {
                    let names: Vec<String> = list
                        .iter()
                        .map(|item| item.as_str().unwrap_or("").to_string())
                        .collect();
                    let ordered = astrostudycn::java_hashset::hashset_order_ranked(&names, &|name| god_rule_rank(name));
                    *list = ordered.into_iter().map(Value::String).collect();
                }
            }
        }
    }
    Ok(EngineInputs { calendar, bazi })
}

pub(crate) fn four_columns(args: &Value) -> Result<Value, ContractError> {
    Ok(engine_inputs(args, xuanyu_bazi::bazi_calendar::compute_calendar)?.bazi)
}

/// 构造一条 NongLi 记录（对应 Java `NongliHelper.getNongLi` + `NongLi.toMap()` 的 28 个标量键）。
///
/// `birth` = 请求的出生/目标时刻文本；`ad` = 公元/公元前（1 / -1）。
pub(crate) fn nongli_record(
    args: &Value,
    ad: i64,
    chef: &[(String, Vec<(String, i64)>)],
    allow_swiss_terms: bool,
    include_bazi: bool,
    rounded_jieqi_times: bool,
) -> Result<Value, ContractError> {
    nongli_record_with_calendar(
        args, ad, chef, allow_swiss_terms, include_bazi, rounded_jieqi_times,
        xuanyu_bazi::bazi_calendar::compute_calendar,
    )
}

pub(crate) fn nongli_record_with_calendar(
    args: &Value,
    ad: i64,
    chef: &[(String, Vec<(String, i64)>)],
    allow_swiss_terms: bool,
    include_bazi: bool,
    rounded_jieqi_times: bool,
    calculate_calendar: impl FnOnce(&Value) -> Result<Value, String>,
) -> Result<Value, ContractError> {
    let zone = text(args, "zone").to_string();
    let _zh = zone_hours(&zone);
    let inputs = engine_inputs(args, calculate_calendar)?;
    let cal = &inputs.calendar;
    let use_java_calendar = split_ymd(text(args, "date")).is_some_and(|(year, month, day)| {
        (year, month, day) < (1582, 10, 15) || (args["_sourcePerChartCalendar"] == true && year > 9999)
    });
    if use_java_calendar {
        // Chart, BaZi and Ziwei share the Java calendar for historical dates.
        // Source chart requests also use it beyond the UI calendar's year range.
        let mut record=astrostudycn::shared_bazi::java_nongli(args,&json!({"calendar":cal}))
            .map_err(|e|ContractError::Engine(format!("java_nongli: {e}")))?;
        if include_bazi {
            let day_stem=text(&inputs.bazi["day"],"ganzi").chars().next().map(|c|c.to_string()).unwrap_or_default();
            record["bazi"]=inputs.bazi.clone();
            record["direct"]=build_direct(cal,&day_stem,args,record["jdn"].as_f64().unwrap_or(0.0))?;
        } else if let Some(map)=record.as_object_mut(){map.remove("clockTime");map.remove("solarTime");}
        return Ok(record);
    }

    // 1) 真太阳时时刻（Java：`RealSunTimeOffset.getOffsetByDate` + `JdnHelper.addOffset`；
    //    `compute_calendar` 已给出同一结果 `solarTime`/`basisJd`）。
    let real_birth = text(cal, "solarTime").to_string();
    let (real_date, real_time) = match real_birth.split_once(' ') {
        Some((d, t)) => (d.to_string(), t.to_string()),
        None => return Err(ContractError::Engine("solarTime 缺失".into())),
    };
    // `NongLi.jdn` = `DateTimeUtility.getDateNum(realBirth, zone)`：按同一运算顺序重算，
    // 直接用引擎 `basisJd` 会有 1 ULP 差（金标逐字段比对不通过）。
    let jdn = get_date_num(&real_date, &real_time, &zone)
        .unwrap_or_else(|| cal.get("basisJd").and_then(Value::as_f64).unwrap_or(0.0));

    // 2) 农历年/月/日（Java：`getNongli` 月表判定；此处用已移植的 lunar-javascript 历法，
    //    以真太阳时刻为「钟表时间」并将 timeAlg 强制为直读，避免二次真太阳时偏移）。
    let ui = xuanyu_bazi::bazi_lunar::compute_ui_calendar(&json!({
        "date": real_date,
        "time": real_time,
        "zone": zone,
        "timeAlg": 1,
    }))
    .map_err(|e| ContractError::Engine(format!("bazi_lunar: {e}")))?;
    let nl = ui.get("nongli").cloned().unwrap_or(Value::Null);
    // `NongliHelper.getNongli`（:624）取的 `year` 是**农历月表里的年**（农历年），
    // 与 lunar-javascript 的 `yearGZByLunar`（立春年）在「立春后、春节前」会差一年（金标 b10 即此例）。
    // `compute_ui_calendar` 的 `nongli.year` 是农历年的中文数字（如「一九八九」），据此换算干支。
    let lunar_year_gz = lunar_year_number(text(&nl, "year"))
        .map(|year| jiazi_at((year - 4).rem_euclid(60)))
        .unwrap_or_else(|| text(&nl, "yearGZByLunar").to_string());
    // 金标 `month` 是**不带闰前缀**的月名（闰信息只在 `leap` 布尔里；金标 b17/b18：
    // `2023-03-22` → `month="二月"` + `leap=true`）。`compute_ui_calendar` 的 `nongli.month`
    // 复用 lunar-javascript 的月份显示（闰月带「闰」前缀），故此处剥掉前缀。
    let lunar_month_raw = text(&nl, "month").to_string();
    let lunar_month = lunar_month_raw
        .strip_prefix('闰')
        .or_else(|| lunar_month_raw.strip_prefix('閏'))
        .unwrap_or(&lunar_month_raw)
        .to_string();
    let lunar_day = text(&nl, "day").to_string();
    let month_int = nl.get("monthNum").and_then(Value::as_i64).unwrap_or(0);
    let day_int = nl.get("dayNum").and_then(Value::as_i64).unwrap_or(0);
    let leap = nl.get("leap").and_then(Value::as_bool).unwrap_or(false);

    // 3) 节气：`getMonthJie` 取「出生前的节」；v3.17.0 缺省 jieqiFrame="apparent" 按换算后视时取，
    //    仅显式 jieqiFrame="absolute" 时按钟表时刻（clockTime）取。
    let jieqi_by_clock = text(args, "jieqiFrame") == "absolute";
    let clock_birth = text(cal, "clockTime").to_string();
    let (clock_date, clock_time) = clock_birth
        .split_once(' ')
        .map(|(d, t)| (d.to_string(), t.to_string()))
        .unwrap_or_else(|| (real_date.clone(), real_time.clone()));
    let clock_jdn = get_date_num(&clock_date, &clock_time, &zone)
        .unwrap_or_else(|| cal.get("jd").and_then(Value::as_f64).unwrap_or(jdn));
    let ref_date = if jieqi_by_clock { &clock_date } else { &real_date };
    let ref_jdn = if jieqi_by_clock { clock_jdn } else { jdn };

    let prev_jie = cal.get("prevJie").cloned().unwrap_or(Value::Null);
    let next_jie = cal.get("nextJie").cloned().unwrap_or(Value::Null);
    let prev_name = text(&prev_jie, "name").to_string();
    let prev_jd = prev_jie.get("jd").and_then(Value::as_f64).unwrap_or(0.0);
    let jieord = prev_jie.get("ord").and_then(Value::as_i64).unwrap_or(0);
    let prev_time = text(&prev_jie, "time").to_string();
    let next_name = text(&next_jie, "name").to_string();
    let next_time = text(&next_jie, "time").to_string();
    let next_jd = next_jie.get("jd").and_then(Value::as_f64).unwrap_or(0.0);

    let mut jieqi_hit: Option<(String, f64, Option<String>)> = None;
    if !prev_time.is_empty() && prev_time.starts_with(ref_date) {
        jieqi_hit = Some((prev_name.clone(), prev_jd, Some(prev_time.clone())));
    } else if !next_time.is_empty() && next_time.starts_with(ref_date) {
        jieqi_hit = Some((next_name.clone(), next_jd, Some(next_time.clone())));
    }
    if jieqi_hit.is_none() && allow_swiss_terms {
        if let Some((y, _, _)) = split_ymd(ref_date) {
            jieqi_hit = term_matching_date(ref_date, &zone, y)
                .map(|(name, jd, time_text)| (name, jd, Some(time_text)));
        }
    }
    // 两个端点都走 `jieqiconst.cnTimeRounded`（参考 `astropy/astrostudy/jieqi/jieqiconst.py:338-346`：
    // `Datetime.fromJD(tm.jd + 0.5/86400.0)` 再 `toCNString()`＝四舍五入到秒）。
    // 早期实现把 `/nongli/time` 当作 `toCNString()` 纯截断（`format_jdn(.., true)`），
    // 导致 1,168 例回归 b13/b14 立春 `16:27:07`（少 1 秒）及 bazi/ziwei/liureng-gods 嵌套 nongli 同错。
    // 见 `docs/parity/2026-10-23-boundary-truth.md`（C1）。
    let render_jieqi_time = |jd: f64| -> String {
        if rounded_jieqi_times {
            format_jdn_utc(jd + 0.5 / 86400.0, &zone)
        } else {
            format_jdn(jd, &zone, false)
        }
    };
    let (jieqi, jieqi_time, jieqi_jdn) = match jieqi_hit {
        // 节气时刻按 `jieqiconst.cnTimeRounded`（四舍五入到秒；金标 b04 寒露 `23:11:02`、
        // b07 立秋 `11:16:11` 均为 round，截断会各少 1 秒）。
        Some((name, jd, Some(time_text))) => (
            Value::String(name),
            // 有现成时间串（十二「节」来自 `compute_calendar` 的 `prevJie/nextJie.time`；
            // 中气来自共享层 `traditional_solar_terms` 的 `time`）就用它——这两个串本身就是
            // 旧 Java 侧 `cnTimeRounded` / `toCNString` 的产物，重算反而会在 1 秒边界上漂。
            // 无时间串时按 `jieqiconst.cnTimeRounded`（先加 0.5 秒再截断）。
            Value::String(if time_text.is_empty() {
                format_jdn_utc(jd + 0.5 / 86400.0, &zone)
            } else {
                time_text
            }),
            json!(jd),
        ),
        Some((name, jd, None)) => (
            Value::String(name),
            Value::String(render_jieqi_time(jd)),
            json!(jd),
        ),
        None => (Value::Null, Value::Null, json!(0.0)),
    };
    // v3.17.0 NongliHelper.getJieqiInEffect: 24 solar terms (both Jie and Zhongqi)
    // in effect at local 00:00:00 of `ref_date`.
    let (jieqi_at_day_start, jieqi_at_day_start_time) = match jieqi_in_effect(ref_date, &zone) {
        Some((name, stamp)) => (Value::String(name), Value::String(stamp)),
        None => (Value::Null, Value::Null),
    };

    // 4) `jiedelta` / `chef`：v3.17.0 按交节比较口径 `ref_jdn` 算 `deltadays = (int)(ref_jdn - jiejdn)`；
    //    `chef` = 该节气的用事天干 + 其五行（`JieqiChef.json` 按 0 起天数 `delta_days < count` 分段）。
    let delta_days = (ref_jdn - prev_jd) as i64;
    let jiedelta = format!("{}后第{}天", prev_name, delta_days + 1);
    let gan = chef
        .iter()
        .find(|(name, _)| *name == prev_name)
        .and_then(|(_, tuples)| {
            let mut count = 0;
            let mut last: Option<&(String, i64)> = None;
            for tuple in tuples {
                last = Some(tuple);
                count += tuple.1;
                if delta_days < count {
                    break;
                }
            }
            last.map(|tuple| tuple.0.clone())
        })
        .unwrap_or_else(|| "甲".to_string()); // Java：无配置时 Tuple("甲",30)、并打 warn
    let chef_text = format!("{}{}用事", gan, element_cn(stem_element(&gan)));

    // 5) `yearJieqi`/`monthGanZi`：按交节比较口径日期的农历年月 + jieord 派生（deriveJieqiYearMonth）。
    let (ref_lunar_year_gz, ref_month_int) = if !jieqi_by_clock || clock_date == real_date {
        (lunar_year_gz.clone(), month_int)
    } else {
        let clock_ui = xuanyu_bazi::bazi_lunar::compute_ui_calendar(&json!({
            "date": clock_date,
            "time": clock_time,
            "zone": zone,
            "timeAlg": 1,
        }))
        .map_err(|e| ContractError::Engine(format!("bazi_lunar(clock): {e}")))?;
        let cnl = clock_ui.get("nongli").cloned().unwrap_or(Value::Null);
        let cy = lunar_year_number(text(&cnl, "year"))
            .map(|year| jiazi_at((year - 4).rem_euclid(60)))
            .unwrap_or_else(|| text(&cnl, "yearGZByLunar").to_string());
        let cm = cnl.get("monthNum").and_then(Value::as_i64).unwrap_or(month_int);
        (cy, cm)
    };
    let _month_zi_idx = (((jieord / 2) + 1) as i64 - 1).rem_euclid(12); // jiem
    let mut year_jieqi = ref_lunar_year_gz;
    let mut m = ref_month_int;
    let jiem = (jieord / 2) + 1;
    if jiem != ref_month_int {
        if m == 12 && jiem == 1 {
            m = 1;
            year_jieqi = shift_jiazi(&year_jieqi, 1);
        } else if jiem < ref_month_int {
            m -= 1;
        }
        if jiem == 12 {
            // v3.17.0: 过了小寒即丑月；冬月(11)里过了小寒节气年不变，但月柱须为丑月(12)。
            if m != 11 {
                year_jieqi = shift_jiazi(&year_jieqi, -1);
            }
            m = 12;
        } else if jiem > ref_month_int {
            m = jiem;
        }
    }
    let month_ganzi = month_ganzi(&year_jieqi, m);

    // 6) 日/时柱、纳音：金标 `bazi` 对象里已是 Java 同构柱体。
    let four = &inputs.bazi;
    let day_ganzi = text(four.get("day").unwrap_or(&Value::Null), "ganzi").to_string();
    let time_ganzi = text(four.get("time").unwrap_or(&Value::Null), "ganzi").to_string();
    let day_stem = day_ganzi.chars().next().map(|c| c.to_string()).unwrap_or_default();
    // Java `NongliHelper.getNongLi` :497-499：`yearNaying = StemBranch.getNaYing(nongli.year)` —— 取
    // **农历年柱**（月表 year，见 :624）而非四柱年柱（立春年），二者在「立春后、春节前」差一年。
    let lunar_year_col = xuanyu_bazi::bazi_columns::compute_ganzi(&lunar_year_gz, &day_stem, args)
        .map_err(|e| ContractError::Engine(format!("compute_ganzi(lunarYear): {e}")))?;
    let year_naying = text(&lunar_year_col, "naying").to_string();
    let year_naying_element = element_cn(text(&lunar_year_col, "nayingElement"));
    let jieqi_year_col = xuanyu_bazi::bazi_columns::compute_ganzi(&year_jieqi, &day_stem, args)
        .map_err(|e| ContractError::Engine(format!("compute_ganzi(yearJieqi): {e}")))?;
    let jieqi_year_naying = text(&jieqi_year_col, "naying").to_string();
    let jieqi_year_naying_element = element_cn(text(&jieqi_year_col, "nayingElement"));

    // 7) `direct`（Java `FateDirect`）：主/子柱取自 `luck.direction`，逐柱换成 Java 柱体。
    let direct = build_direct(cal, &day_stem, args, jdn)?;

    // 8) `moonTime/moonJdn`：Java `NongliHelper.getNongli` 仅在「出生日 == 该农历月朔日」时填
    //    （`firstDt.equals(date)`），值是月表里的朔瞬时与时刻——金标 calendar b01 `prevDays/3`
    //    → `moonTime "11:19:38"` / `moonJdn 2447888.63863753`。`compute_lunar_year` 的 `firstJd`
    //    只到「天」精度，瞬时由 Swiss 日月合朔求根补齐（`solve_new_moon`）。
    let (moon_jdn, moon_time) = match new_moon_on_date(&real_date, &zone, true) {
        Some((_first_jd, instant)) => {
            // 月表 `time` 文本走 `flatlib.Datetime.toCNString()`（Swiss `jdut1_to_utc`，秒按 `%02d` 截断：
            // 金标 b02 `12:27:26`、b03 `02:30:54`；普通 JD 反算会多 1 秒）。
            // 月表 `time` 文本走 `flatlib.Datetime.toCNString()`（Swiss `jdut1_to_utc`，秒按 `%02d` 截断：
            // 金标 b02 `12:27:26`、b03 `02:30:54`；普通 JD 反算会多 1 秒）。
            // 月表按**东八区**编算：非 +08:00 用例的时刻字段仍是北京时间并附注「（北京时间）」
            // —— 金标 b08（+10:00）`20:37:45（北京时间）`，按当地时区格式化会得 22:37:xx。
            let clock_zone = if zone == "+08:00" { &zone } else { "+08:00" };
            let stamp = format_jdn_utc(instant, clock_zone);
            let clock = stamp
                .split_once(' ')
                .map(|(_, t)| t.to_string())
                .unwrap_or_default();
            let clock = if zone == "+08:00" {
                clock
            } else {
                format!("{clock}（北京时间）")
            };
            (json!(instant), Value::String(clock))
        }
        None => (json!(0.0), Value::Null),
    };

    let mut record = json!({
        "birth": real_birth,
        // Java `BaZi` 构造：`clockTime` = 原始钟表时刻，`solarTime` = 真太阳时（两者恒输出）。
        "clockTime": format!("{} {}", text(args, "date"), text(args, "time")),
        "solarTime": real_birth,
        "year": lunar_year_gz,
        "yearJieqi": year_jieqi,
        "month": lunar_month,
        "day": lunar_day,
        "dayInt": day_int,
        "monthInt": month_int,
        "time": time_ganzi,
        "leap": leap,
        "monthGanZi": month_ganzi,
        "dayGanZi": day_ganzi,
        "yearNaying": year_naying,
        "yearNayingElement": year_naying_element,
        "jieqiYearNaying": jieqi_year_naying,
        "jieqiYearNayingElement": jieqi_year_naying_element,
        "ad": ad,
        // Raw true-solar birth JD; monthly batches may reuse an earlier lookahead value.
        "dayOfWeek": day_of_week(jdn),
        "jdn": jdn,
        "jieqi": jieqi,
        "jieqiTime": jieqi_time,
        "jieqiJdn": jieqi_jdn,
        "jieqiAtDayStart": jieqi_at_day_start,
        "jieqiAtDayStartTime": jieqi_at_day_start_time,
        "moonJdn": moon_jdn,
        "moonTime": moon_time,
        "date": real_date,
        "jiedelta": jiedelta,
        "jieord": jieord,
        "chef": chef_text,
        // QiMengHelper 读 `qimeng/奇门年卦.xlsx`；录制核心资源里无该 xlsx（金标 12/12 例均 null）。
        "qimengYearGua": Value::Null,
    });
    if include_bazi {
        // `/nongli/time` 走 `OnlyFourColumns.getNongli()`：NongLi.toMap() **+ bazi + direct**，
        // 且追加 clockTime/solarTime（`BaZi.java:205-206`）。
        record["bazi"] = inputs.bazi.clone();
        record["direct"] = direct;
    } else {
        // `/calendar/month` 走 `NongliHelper.getNongLiSeries(...)`：只有 `NongLi.toMap()`，
        // 金标 days/prevDays 元素键集不含 bazi/direct/clockTime/solarTime。
        if let Some(map) = record.as_object_mut() {
            map.remove("clockTime");
            map.remove("solarTime");
        }
    }
    Ok(record)
}

/// 大运：`directAge/directTime/directTimeJdn/direction[]`（每步 10 年，9 步）。
fn build_direct(cal: &Value, day_stem: &str, args: &Value, jdn: f64) -> Result<Value, ContractError> {
    let luck = cal.get("luck").cloned().unwrap_or(Value::Null);
    let mut direction = Vec::new();
    if let Some(items) = luck.get("direction").and_then(Value::as_array) {
        for item in items {
            let ganzi = text(item, "ganzi");
            let main = xuanyu_bazi::bazi_columns::compute_ganzi(ganzi, day_stem, args)
                .map_err(|e| ContractError::Engine(format!("compute_ganzi(direct): {e}")))?;
            let mut subs = Vec::new();
            if let Some(list) = item.get("subDirect").and_then(Value::as_array) {
                for sub in list {
                    let sub_ganzi = text(sub.get("pillar").unwrap_or(&Value::Null), "ganzi");
                    let column = xuanyu_bazi::bazi_columns::compute_ganzi(sub_ganzi, day_stem, args)
                        .map_err(|e| ContractError::Engine(format!("compute_ganzi(subDirect): {e}")))?;
                    subs.push(column);
                }
            }
            direction.push(json!({
                "age": item.get("age").cloned().unwrap_or(Value::Null),
                "startYear": item.get("startYear").cloned().unwrap_or(Value::Null),
                "mainDirect": main,
                "subDirect": subs,
                // `gong12God` 由 `BaZiDirect` 宫位层填充；`/nongli/time` 的 OnlyFourColumns 路径不填
                // （金标 12/12 例为 10 个 null + null）。
                "gong12God": json!([null, null, null, null, null, null, null, null, null, null]),
                "gong12GodDirect": Value::Null,
            }));
        }
    }
    // v3.17.0 OnlyFourColumns / BaZiDirect: `directTimeJdn` 起算点随 `jieqiFrame`
    // （缺省 apparent = 真太阳时 `jdn`，absolute = 钟表时刻 `oldBirthJdn`）。
    let jie_seconds = luck.get("jieSeconds").and_then(Value::as_f64).unwrap_or(0.0);
    let sec = (jie_seconds * (365.25 / 3.0)).trunc();
    let birth_jdn = if text(args, "jieqiFrame") == "absolute" {
        get_date_num(text(args, "date"), text(args, "time"), text(args, "zone")).unwrap_or(jdn)
    } else {
        jdn
    };
    let mut accumulated = birth_jdn + sec / 3600.0 / 24.0;
    for _ in 0..direction.len() {
        accumulated += 10.0 * 365.2425;
    }
    Ok(json!({
        "directAge": luck.get("directAge").cloned().unwrap_or(Value::Null),
        "directTime": luck.get("directTime").cloned().unwrap_or(Value::Null),
        "directTimeJdn": accumulated,
        "direction": direction,
    }))
}

/// 十干五行（`StemBranch.StemFiveElemMap`）。
fn stem_element(gan: &str) -> &'static str {
    match gan {
        "甲" | "乙" => "Wood",
        "丙" | "丁" => "Fire",
        "戊" | "己" => "Earth",
        "庚" | "辛" => "Metal",
        _ => "Water",
    }
}

/// 六十甲子平移（`StemBranch.JiaZi[(idx±n) % 60]`）。
fn shift_jiazi(ganzi: &str, delta: i64) -> String {
    let idx = jiazi_index(ganzi);
    jiazi_at((idx + delta).rem_euclid(60))
}

fn jiazi_index(ganzi: &str) -> i64 {
    let mut chars = ganzi.chars();
    let gan = chars.next().unwrap_or('甲');
    let zhi = chars.next().unwrap_or('子');
    let g = STEMS.iter().position(|s| s.chars().next() == Some(gan)).unwrap_or(0) as i64;
    let z = BRANCHES.iter().position(|s| s.chars().next() == Some(zhi)).unwrap_or(0) as i64;
    // 甲子=0 起，解同余：idx % 10 = g, idx % 12 = z
    for idx in 0..60i64 {
        if idx % 10 == g && idx % 12 == z {
            return idx;
        }
    }
    0
}

fn jiazi_at(idx: i64) -> String {
    format!(
        "{}{}",
        STEMS[(idx % 10) as usize],
        BRANCHES[(idx % 12) as usize]
    )
}

/// `BaZiHelper.getMonthGanziStr(yearGanZi, nongliMonth)`：五虎遁（年干起月干）+ `MonthZi`。
fn month_ganzi(year_ganzi: &str, month_number: i64) -> String {
    let year_stem = year_ganzi.chars().next().unwrap_or('甲');
    let stem_idx = STEMS.iter().position(|s| s.chars().next() == Some(year_stem)).unwrap_or(0) as i64;
    let start = (stem_idx % 5) * 2 + 2; // 甲/己→丙(2)、乙/庚→戊(4)…
    let gan = STEMS[((start + month_number - 1).rem_euclid(10)) as usize];
    let zi = MONTH_ZI[(month_number - 1).rem_euclid(12) as usize];
    format!("{gan}{zi}")
}


#[allow(dead_code)]
fn _unused(_: Map<String, Value>) {}



// ── 24 节气（含中气）查询：`traditional_solar_terms::compute_solar_terms` ─────────
thread_local! {
    static TERM_CACHE: std::cell::RefCell<std::collections::HashMap<(i64, String), Vec<(String, f64, String)>>> =
        std::cell::RefCell::new(std::collections::HashMap::new());
}

/// 某年 24 气（按时间升序）的 `(名, 儒略日, 当地时刻文本)`；同一 (年, 时区) 只算一次。
/// 时刻文本**直接取共享层** `compute_solar_terms` 的 `time`（与旧核心同一格式化链），不再自行格式化。
pub(crate) fn terms_for(year: i64, zone: &str) -> Vec<(String, f64, String)> {
    TERM_CACHE.with(|cache| {
        if let Some(hit) = cache.borrow().get(&(year, zone.to_string())) {
            return hit.clone();
        }
        let mut out = Vec::new();
        if let Ok(v) = xuanyu_bazi::traditional_solar_terms::compute_solar_terms(&json!({
            "year": year,
            "zone": zone,
        })) {
            if let Some(terms) = v["fenzhi"]["terms"].as_array() {
                for term in terms {
                    let name = term["jieqi"].as_str().unwrap_or("").to_string();
                    let jd = term["jd"].as_f64().unwrap_or(0.0);
                    let time_text = term["time"].as_str().unwrap_or("").to_string();
                    if !name.is_empty() && jd > 0.0 && !time_text.is_empty() {
                        out.push((name, jd, time_text));
                    }
                }
            }
        }
        cache.borrow_mut().insert((year, zone.to_string()), out.clone());
        out
    })
}

/// 找「当地日期 == `date`」的节气（含中气），跨 [-1, 0, +1] 年查；返回共享层的时刻文本。
fn term_matching_date(date: &str, zone: &str, year: i64) -> Option<(String, f64, String)> {
    for y in [year - 1, year, year + 1] {
        for (name, jd, time_text) in terms_for(y, zone) {
            if time_text.starts_with(date) {
                return Some((name, jd, time_text));
            }
        }
    }
    None
}

/// v3.16.1 `NongliHelper.getJieqiInEffect`: 当日 0 点（当地）正当令的节气（节与中气都算），
/// 本年无早于 0 点者则回查上一年（跳过 0 年）。
fn jieqi_in_effect(date: &str, zone: &str) -> Option<(String, String)> {
    let day_start_jdn = get_date_num(date, "00:00:00", zone)?;
    let (year, _, _) = split_ymd(date)?;
    if year == 0 {
        return None;
    }
    let last_before = |terms: Vec<(String, f64, String)>| {
        terms
            .into_iter()
            .filter(|(_, jd, _)| *jd < day_start_jdn)
            .max_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(name, _, stamp)| (name, stamp))
    };
    let current = terms_for(year, zone);
    // 只有本年节气表可用，才能合并相邻三年 [prev, year, next] 查节气。
    if !current.is_empty() {
        let prev_year = if year == 1 { -1 } else { year - 1 };
        let next_year = if year == -1 { 1 } else { year + 1 };
        let mut span = terms_for(prev_year, zone);
        span.extend(current);
        span.extend(terms_for(next_year, zone));
        if let Some(term) = last_before(span) {
            return Some(term);
        }
    }
    let lunar = xuanyu_bazi::java_lunar::for_java_clock_date(date, zone).ok()?;
    let name = lunar.get("jieqiAtDayStart")?.as_str()?.to_string();
    let stamp = lunar.get("jieqiAtDayStartTime")?.as_str()?.to_string();
    Some((name, stamp))
}
/// `compute_ui_calendar` 的 `nongli.year` 是农历年的中文数字（如「一九八九」）→ 年份数值。
fn lunar_year_number(text: &str) -> Option<i64> {
    let digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
    let alt_zero = ["〇", "○"];
    let mut value: i64 = 0;
    let mut count = 0;
    for ch in text.chars() {
        let chs = ch.to_string();
        if let Some(index) = digits.iter().position(|d| *d == chs) {
            value = value * 10 + index as i64;
            count += 1;
        } else if alt_zero.iter().any(|z| *z == chs) {
            value *= 10;
            count += 1;
        }
    }
    if count >= 3 {
        Some(value)
    } else {
        None
    }
}

// ── 朔（新月）瞬时：Swiss 求根（与 `traditional_solar_terms` 同法）────────────────
thread_local! {
    static SHUO_CACHE: std::cell::RefCell<std::collections::HashMap<(i64, String), Vec<(i64, i64, i64, f64, f64)>>> =
        std::cell::RefCell::new(std::collections::HashMap::new());
}

/// 某农历年 15 个月首 `(年, 月, 日, 月首 JDN)`；`compute_lunar_year` 的 `firstJd` 是**天**精度，
/// 只用于定位「哪一天是朔日」，瞬时另用 Swiss 求根（见 `solve_new_moon`）。
fn month_starts(year: i64, zone: &str) -> Vec<(i64, i64, i64, f64, f64)> {
    SHUO_CACHE.with(|cache| {
        if let Some(hit) = cache.borrow().get(&(year, zone.to_string())) {
            return hit.clone();
        }
        let mut out = Vec::new();
        if let Ok(api) = xuanyu_bazi::bazi_lunar::compute_lunar_year(year as i32) {
            if let Some(months) = api["months"].as_array() {
                for month in months {
                    let first_jd = month["firstJd"].as_f64().unwrap_or(0.0);
                    if first_jd <= 0.0 {
                        continue;
                    }
                    // `firstJd` = 天精度月首 JDN；`firstInstant` = 寿星天文历的合朔瞬时（`calc_shuo_precise`），
                    // 旧核心 `/calendar/month` 的 `moonJdn/moonTime` 用的就是它。
                    let first_instant = month["firstInstant"].as_f64().unwrap_or(0.0);
                    let (y, m, d) = civil_from_jdn(first_jd.round() as i64);
                    out.push((y, m, d, first_jd, first_instant));
                }
            }
        }
        cache.borrow_mut().insert((year, zone.to_string()), out.clone());
        out
    })
}

/// 在 `approx_jd` 附近求「日月合朔」（黄经差 = 0）的瞬时儒略日（Newton，最多 30 步）。
fn solve_new_moon(approx_jd: f64) -> Option<f64> {
    let session = xuanyu_ephe::EphemerisSession::new(None).ok()?;
    let mut jd = approx_jd;
    for _ in 0..30 {
        let sun = session
            .planet(jd, 0, xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED)
            .ok()?;
        let moon = session
            .planet(jd, 1, xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED)
            .ok()?;
        let delta = (moon[0] - sun[0] + 180.0).rem_euclid(360.0) - 180.0;
        let speed = moon[3] - sun[3];
        if !speed.is_finite() || speed.abs() < 1e-6 {
            return None;
        }
        jd -= delta / speed;
        if delta.abs() < 1e-7 {
            return Some(jd);
        }
    }
    Some(jd)
}

/// 找 `date`（当地日期）对应的朔瞬时：`(月首 JDN, 瞬时儒略日)`。
///
/// `firstJd` 只有「天」精度（旧 UI 消费方需要）；`firstInstant` 是寿星天文历的**合朔瞬时**
/// （`bazi_lunar_shouxing::calc_shuo_precise`，见 `bazi_lunar_core::Month`），与旧核心
/// `/calendar/month` 月表的 `jdn/time` 同源，故 `moonJdn/moonTime` 可逐字段对齐。
/// 万一本仓未带 `firstInstant`（旧数据），退回 Swiss 日月合朔求根近似。
fn new_moon_on_date(date: &str, zone: &str, _prefer_first_instant: bool) -> Option<(f64, f64)> {
    let (year, _, _) = split_ymd(date)?;
    for y in [year - 1, year, year + 1] {
        for (my, mm, md, first_jd, first_instant) in month_starts(y, zone) {
            let stamp = format!("{my:04}-{mm:02}-{md:02}");
            if stamp == date {
                if first_instant > 0.0 {
                    return Some((first_jd, first_instant));
                }
                let instant = solve_new_moon(first_jd - 0.5)?;
                return Some((first_jd, instant));
            }
        }
    }
    None
}

// ── 国老支神「插入序」= gods.json 规则数组序（`GodsHelper.findGuoLaoGods`）────────────
const GODS_JSON: &str = include_str!("../../xuanyu-bazi/resources/bazi/gods.json");

fn god_name_rewrite(name: &str) -> &str {
    match name {
        // `GodsHelper.java`：果老文昌 → 文昌、干墓(水土同) → 干墓、长生(水土同) → 长生
        "果老文昌" => "文昌",
        "干墓(水土同)" => "干墓",
        "长生(水土同)" => "长生",
        other => other,
    }
}

/// 规则名 → 在 gods.json 数组中的首次出现序号（跳过含 `子平文昌` 的整条规则）。
/// `空亡`/`岁殿` 是规则之后再追加的（`GodsHelper` 尾部），给足够大的固定序号即可。
fn god_rule_rank(name: &str) -> usize {
    thread_local! {
        static RANKS: std::cell::OnceCell<std::collections::HashMap<String, usize>> =
            std::cell::OnceCell::new();
    }
    let ranks = RANKS.with(|cell| {
        cell.get_or_init(|| {
            let mut map = std::collections::HashMap::new();
            if let Ok(rules) = serde_json::from_str::<Value>(GODS_JSON) {
                if let Some(list) = rules.as_array() {
                    for (index, rule) in list.iter().enumerate() {
                        let raw = rule.get("name").and_then(Value::as_str).unwrap_or("");
                        if raw.is_empty() || raw.contains("子平文昌") {
                            continue;
                        }
                        map.entry(god_name_rewrite(raw).to_string()).or_insert(index);
                    }
                }
            }
            map
        })
        .clone()
    });
    match name {
        "空亡" => 100_000,
        "岁殿" => 100_001,
        other => ranks.get(other).copied().unwrap_or(100_002),
    }
}

/// `flatlib.Datetime.toCNString()` / `sweJdnDate` 口径的本地时刻文本：走 Swiss
/// `swe_jdut1_to_utc`（含闰秒表与 UT1→UTC 换算），秒为 double 后按 `%02d` **截断**。
///
/// 旧核心月表/节气的 `time` 字段就是这个链（`flatlib-ctrad2/flatlib/datetime.py:getLocalGregoDate`
/// → `sweJdnDate` → `swisseph.jdut1_to_utc`），用普通 JD 反算会差 1 秒（金标 b02 `12:27:26`、
/// b03 `02:30:54` 均为截断值）。
fn format_jdn_utc(jd: f64, zone: &str) -> String {
    let zone_hours = zone_num(zone) * 24.0;
    let local_jd = jd + zone_hours / 24.0;
    // `flatlib.sweJdnDate`：与 1582-10-15（格里历起始）比较选择历法标志。
    let gregorian_start = 2299160.5_f64;
    let gregorian = local_jd >= gregorian_start;
    let session = match xuanyu_ephe::EphemerisSession::new(None) {
        Ok(session) => session,
        Err(_) => return format_jdn(jd, zone, true),
    };
    let (mut year, month, day, hour, minute, second) = session.ut1_to_utc(local_jd, gregorian);
    if year <= 0 {
        year -= 1;
    }
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        year,
        month,
        day,
        hour,
        minute,
        second as i64
    )
}

#[cfg(test)]
mod v3161_tests {
    use super::*;

    fn nongli(ad: i64, date: &str, time: &str) -> Value {
        let chef = chef_table();
        let args = json!({
            "date": date,
            "time": time,
            "zone": "+08:00",
            "lon": "120e00",
            "lat": "39n54",
            "ad": ad,
            "timeAlg": 1,
            "after23NewDay": false,
            "lateZiHourUseNextDay": true,
            "gender": true,
        });
        nongli_record(&args, ad, &chef, true, false, true).unwrap()
    }

    /// Upstream `NongliJieqiAtDayStartTest.java` on `nongli_calendar`.
    #[test]
    fn nongli_calendar_jieqi_at_day_start_bc_and_modern() {
        let mid = nongli(-1, "-500-03-05", "10:00:00");
        assert_eq!(mid["jieqiAtDayStart"], "雨水");
        assert!(mid["jieqiAtDayStartTime"]
            .as_str()
            .unwrap()
            .starts_with("-500-02-24 "));
        assert!(mid["jiedelta"].as_str().unwrap().starts_with("立春后第"));

        let day = nongli(-1, "-500-02-24", "08:00:00");
        assert_eq!(day["jieqiAtDayStart"], "立春");
        assert_eq!(day["jieqi"], "雨水");
        assert!(day["jieqiTime"]
            .as_str()
            .unwrap()
            .starts_with("-500-02-24 09:59"));

        assert_eq!(nongli(1, "2026-02-25", "10:00:00")["jieqiAtDayStart"], "雨水");
        assert_eq!(nongli(1, "2026-03-10", "10:00:00")["jieqiAtDayStart"], "惊蛰");
        assert_eq!(nongli(1, "2026-01-03", "10:00:00")["jieqiAtDayStart"], "冬至");
    }
}
