//! `kintaiyi` 契约（webtaiyisrv._normalize_result 形状）。
use crate::{calculate_engine_error as engine_err, ContractError, Validated};
use kintaiyi::TaiyiCtx;
use serde_json::{json, Map, Value};

fn opt_int(v: &Validated, key: &str, default: i64) -> i64 {
    v.options
        .get(key)
        .and_then(Value::as_i64)
        .unwrap_or(default)
}

fn value_to_int(value: Option<&Value>, default: i64) -> i64 {
    match value {
        Some(Value::Number(n)) => n.as_i64().or_else(|| n.as_f64().map(|f| f as i64)).unwrap_or(default),
        Some(Value::String(s)) => s.trim().parse::<i64>().unwrap_or(default),
        _ => default,
    }
}

fn parse_ymd_hm(date: &str, time: &str) -> Option<(i64, i64, i64, i64, i64)> {
    let negative = date.starts_with('-');
    let d: Vec<i64> = date
        .trim_start_matches('-')
        .split('-')
        .filter_map(|x| x.parse().ok())
        .collect();
    let t: Vec<i64> = time.split(':').filter_map(|x| x.parse().ok()).collect();
    if d.len() != 3 || t.len() < 2 {
        return None;
    }
    Some((d[0] * if negative { -1 } else { 1 }, d[1], d[2], t[0], t[1]))
}

fn shift_civil_to_beijing(
    year: i64,
    month: i64,
    day: i64,
    hour: i64,
    minute: i64,
    zone_hours: f64,
) -> Result<(i64, i64, i64, i64, i64), ContractError> {
    let y32 = i32::try_from(year).map_err(|_| ContractError::InvalidInput)?;
    let m32 = u32::try_from(month).map_err(|_| ContractError::InvalidInput)?;
    let d32 = u32::try_from(day).map_err(|_| ContractError::InvalidInput)?;
    let delta_mins = ((8.0 - zone_hours) * 60.0).round() as i64;
    let base_jdn =
        (xuanyu_ephe::civil_calendar::julday_display(y32, m32, d32, 0.0) + 0.5).floor() as i64;
    let total_mins = hour * 60 + minute + delta_mins;
    let day_delta = total_mins.div_euclid(1440);
    let rem_mins = total_mins.rem_euclid(1440);
    let (ay, nm, nd, _) = xuanyu_ephe::civil_calendar::revjul((base_jdn + day_delta) as f64 - 0.5);
    let ny = xuanyu_ephe::civil_calendar::display_year(ay) as i64;
    Ok((ny, nm as i64, nd as i64, rem_mins / 60, rem_mins % 60))
}

fn parse_pillars_opt(value: Option<&Value>) -> Option<[String; 4]> {
    match value? {
        Value::Object(m) => {
            let pick = |k: &str| {
                m.get(k)
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string()
            };
            let time = m
                .get("time")
                .or_else(|| m.get("hour"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            Some([pick("year"), pick("month"), pick("day"), time])
        }
        Value::Array(a) => Some([
            a.first().and_then(Value::as_str).unwrap_or("").to_string(),
            a.get(1).and_then(Value::as_str).unwrap_or("").to_string(),
            a.get(2).and_then(Value::as_str).unwrap_or("").to_string(),
            a.get(3).and_then(Value::as_str).unwrap_or("").to_string(),
        ]),
        _ => None,
    }
}

fn zone_present(value: Option<&Value>) -> Option<&Value> {
    value.filter(|v| !v.is_null() && v.as_str() != Some(""))
}

/// 对应 `webtaiyisrv._moment_context`：解析页面显示的四柱与折成北京时间的节气时刻。
fn resolve_moment_context(
    v: &Validated,
    key: (i64, i64, i64, i64, i64),
    clock_fallback: (i64, i64, i64, i64, i64),
    true_solar: bool,
    display_calendar: Option<&Value>,
) -> Result<(Option<[String; 4]>, Option<(i64, i64, i64, i64, i64)>), ContractError> {
    if let Some(input) = crate::mancy_reference_api::raw_input(v) {
        let pillars = parse_pillars_opt(input.get("pillars"));
        let clock = input.get("clock").and_then(Value::as_object);
        let zone = zone_present(input.get("zone"))
            .map(kintaiyi::parse_zone_hours)
            .unwrap_or(8.0);
        let jie = if clock.is_some() || (zone - 8.0).abs() > 1e-9 {
            let cy = value_to_int(clock.and_then(|c| c.get("year")), key.0);
            let cm = value_to_int(clock.and_then(|c| c.get("month")), key.1);
            let cd = value_to_int(clock.and_then(|c| c.get("day")), key.2);
            let ch = value_to_int(clock.and_then(|c| c.get("hour")), key.3);
            let cmi = value_to_int(clock.and_then(|c| c.get("minute")), key.4);
            Some(shift_civil_to_beijing(cy, cm, cd, ch, cmi, zone)?)
        } else {
            None
        };
        return Ok((pillars, jie));
    }

    let explicit_pillars = parse_pillars_opt(v.options.get("pillars"));
    let clock = v.options.get("clock").and_then(Value::as_object);
    let zone = zone_present(v.options.get("zone"))
        .or_else(|| zone_present(v.params.get("zone")))
        .map(kintaiyi::parse_zone_hours)
        .unwrap_or(8.0);
    let jie = if let Some(c) = clock {
        let cy = value_to_int(c.get("year"), key.0);
        let cm = value_to_int(c.get("month"), key.1);
        let cd = value_to_int(c.get("day"), key.2);
        let ch = value_to_int(c.get("hour"), key.3);
        let cmi = value_to_int(c.get("minute"), key.4);
        Some(shift_civil_to_beijing(cy, cm, cd, ch, cmi, zone)?)
    } else if true_solar || (zone - 8.0).abs() > 1e-9 {
        Some(shift_civil_to_beijing(
            clock_fallback.0,
            clock_fallback.1,
            clock_fallback.2,
            clock_fallback.3,
            clock_fallback.4,
            zone,
        )?)
    } else {
        None
    };

    let pillars = explicit_pillars.or_else(|| {
        let p = display_calendar.and_then(|c| c.get("pillars"));
        parse_pillars_opt(p)
    });
    Ok((pillars, jie))
}

fn compute_kin_pillars(
    date: &str,
    time: &str,
    year: i64,
    hour: i64,
    minute: i64,
    after23: bool,
    late_zi: bool,
) -> Result<(Value, Value, [String; 5], String), ContractError> {
    let cal_params = json!({
        "date": date, "time": time, "zone": "+08:00", "timeAlg": 1,
        "after23NewDay": after23, "lateZiHourUseNextDay": late_zi,
    });
    let cal = xuanyu_bazi::kin_civil_calendar::compute_calendar(&cal_params).map_err(engine_err)?;
    let pillar = |k: &str| -> String {
        cal["pillars"][k].as_str().unwrap_or("").to_string()
    };
    let corrected = if hour == 23 && after23 {
        xuanyu_bazi::kin_civil_calendar::exact_jie_year_month(date, time).map_err(engine_err)?
    } else if (1900..=9999).contains(&year) {
        xuanyu_bazi::sxtwl_jieqi::day_level_year_month(&cal_params).map_err(engine_err)?
    } else {
        None
    };
    let (year_gz, month_gz) = match corrected {
        Some((y, m)) => (y, m),
        None => (pillar("year"), pillar("month")),
    };
    let day_gz = pillar("day");
    // 分柱锚定民用日（config.gangzhi 内 zi=gangzhi1(y,m,d,0,0)，不随 23 时进位）
    let civil_day = if hour == 23 && after23 {
        kintaiyi::prev_jiazi(&day_gz)
    } else {
        day_gz.clone()
    };
    let gz = [
        year_gz,
        month_gz,
        day_gz,
        pillar("hour"),
        kintaiyi::minute_pillar(&civil_day, hour, minute),
    ];
    Ok((cal_params, cal, gz, civil_day))
}

/// 将 `AccumBeforeEpoch` 映射为结构化错误负载（对齐 `webtaiyisrv.py` 的 `reason: "accum_before_epoch"`）。
pub fn accum_before_epoch_payload(err: &kintaiyi::AccumBeforeEpoch) -> Value {
    json!({
        "available": false,
        "reason": kintaiyi::ACCUM_BEFORE_EPOCH_REASON,
        "message": err.message,
        "ResultCode": 1,
        "Result": err.message,
    })
}

/// 参考端先选钟表时或历法服务返回的真太阳时，再把该时刻和换日口径交给 kintaiyi。
pub fn legacy(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    let clock_date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let clock_time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let after23 = v.options.get("after23NewDay").and_then(Value::as_bool).unwrap_or(true);
    let late_zi = v.options.get("lateZiHourUseNextDay").and_then(Value::as_bool).unwrap_or(true);
    let true_solar = v.options.get("timeBasis").and_then(Value::as_str) == Some("trueSolar");
    let display_metadata = v.options.get("includeDisplayMetadata").and_then(Value::as_bool).unwrap_or(false);
    // Existing contract callers receive the original normalized kintaiyi
    // payload. The workbench opts into the reference's separate Bazi display
    // fields; their calendar uses the selected zone, unlike the raw pan.
    let mut args = crate::java_args(v);
    args.insert("timeAlg".into(), json!(if true_solar { 0 } else { 1 }));
    let display_calendar = if display_metadata {
        xuanyu_bazi::bazi_lunar::compute_ui_calendar(&Value::Object(args.clone())).ok()
    } else { None };
    // A true-solar calculation must have an actual solar time. Display-only
    // metadata is optional and must not prevent a direct-time chart.
    let solar_time = if true_solar || display_metadata {
        match xuanyu_bazi::bazi_calendar::compute_calendar(&Value::Object(args)) {
            Ok(value) => value["solarTime"].as_str().filter(|s| s.contains(' ')).map(str::to_string),
            Err(error) if true_solar => return Err(engine_err(error)),
            Err(_) => None,
        }
    } else { None };
    let (date, time) = if true_solar {
        solar_time.as_deref()
            .ok_or_else(|| engine_err("真太阳时未取到".to_string()))?
            .split_once(' ').ok_or(ContractError::InvalidInput)?
    } else {
        (clock_date, clock_time)
    };
    let (year, month, day, hour, minute) = parse_ymd_hm(date, time).ok_or(ContractError::InvalidInput)?;
    let clock_ymd_hm = parse_ymd_hm(clock_date, clock_time).unwrap_or((year, month, day, hour, minute));

    // 与原 kintaiyi 的线程局部选项一致，日柱和晚子时时柱分别受控。
    let (cal_params, cal, base_gz, civil_day) =
        compute_kin_pillars(date, time, year, hour, minute, after23, late_zi)?;

    let (moment_pillars, jie_opt) = resolve_moment_context(
        v,
        (year, month, day, hour, minute),
        clock_ymd_hm,
        true_solar,
        display_calendar.as_ref(),
    )?;

    let (jie_year, jie_cal_params, jie_cal, jie_year_month) = match jie_opt {
        Some((jy, jm, jd_day, jh, jmi)) if (jy, jm, jd_day, jh, jmi) != (year, month, day, hour, minute) => {
            let jdate = xuanyu_ephe::civil_calendar::format_display_date(
                jy as i32,
                jm as u32,
                jd_day as u32,
                '-',
            );
            let jtime = format!("{jh:02}:{jmi:02}:00");
            let (j_params, j_cal, j_gz, _) =
                compute_kin_pillars(&jdate, &jtime, jy, jh, jmi, after23, late_zi)?;
            (jy, j_params, j_cal, Some((j_gz[0].clone(), j_gz[1].clone())))
        }
        _ => (year, cal_params, cal.clone(), None),
    };

    let source_lunar = if !(1..=9999).contains(&year) {
        Some(xuanyu_bazi::kin_civil_calendar::source_sxtwl_lunar_date(year as i32, month as u32, day as u32).map_err(engine_err)?)
    } else { None };
    let lunar_year = source_lunar.as_ref().map(|l| l["year"].as_i64().unwrap_or(0)).unwrap_or_else(|| cal["lunar"]["year"].as_i64().unwrap_or(0));
    let month_num = source_lunar.as_ref().map(|l| l["month"].as_i64().unwrap_or(0)).unwrap_or_else(|| cal["nongli"]["monthNum"].as_i64().unwrap_or(0));
    let leap = cal["nongli"]["leap"].as_bool().unwrap_or(false);

    // 节气与节后天数按折成北京时间的绝对时刻判（非东八区 / 真太阳时不因时差错节气）。
    let jieqi = xuanyu_bazi::kin_civil_calendar::solar_term_name(&jie_cal_params).map_err(engine_err)?;
    let jq_distance = if !(1800..=2399).contains(&jie_year) {
        xuanyu_bazi::kin_civil_calendar::distance_jieqi(&jie_cal_params).map_err(engine_err)?
    } else {
        let jd = jie_cal["jd"].as_f64().unwrap_or(0.0);
        let pjd = jie_cal["prevJieQi"]["jd"].as_f64().unwrap_or(jd);
        ((jd * 1440.0).floor() - (pjd * 1440.0).floor()).div_euclid(1440.0) as i64
    };

    let style = opt_int(v, "style", 3);
    let tn = opt_int(v, "tn", 0);
    let raw_in = crate::mancy_reference_api::raw_input(v);
    let year_bound_raw = raw_in
        .and_then(|m| m.get("yearBound"))
        .or_else(|| v.options.get("yearBound"))
        .and_then(Value::as_str)
        .unwrap_or("pillar");
    let day_const_raw = raw_in
        .and_then(|m| m.get("dayConst"))
        .or_else(|| v.options.get("dayConst"))
        .and_then(Value::as_str)
        .unwrap_or("sync");
    let year_bound = if year_bound_raw == "lunar" && style != 5 {
        "lunar"
    } else {
        "pillar"
    };
    let day_const = if day_const_raw == "literal" {
        "literal"
    } else {
        "sync"
    };

    let ctx = TaiyiCtx {
        year,
        month,
        day,
        hour,
        minute,
        gz: base_gz,
        lunar_year,
        // 参考 `lunar_date_d()`（vendor/kintaiyi/src/kintaiyi/config.py:238-244）月序恒正 1..12，
        // 闰月不取负号（`docs/parity/2026-10-23-leap-month-port-spec.md` L3）。
        lunar_month: {
            let _ = leap;
            month_num
        },
        lunar_day: source_lunar.as_ref().map(|l| l["day"].as_i64().unwrap_or(0)).unwrap_or_else(|| cal["nongli"]["dayNum"].as_i64().unwrap_or(0)),
        jieqi,
        jq_distance,
        today,
        year_bound: year_bound.into(),
        day_const: day_const.into(),
    }
    .with_moment_pillars(
        jie_year_month.as_ref().map(|(y, m)| (y.as_str(), m.as_str())),
        moment_pillars.as_ref(),
        &civil_day,
    );

    let sex = if v.params.get("gender").and_then(Value::as_str) == Some("female") {
        "女"
    } else {
        "男"
    };
    let mut raw = if style == 5 {
        ctx.taiyi_life(sex)
    } else {
        match ctx.try_pan(style, tn) {
            Ok(pan) => pan,
            Err(err) => return Ok(accum_before_epoch_payload(&err)),
        }
    };
    let game_requested = style != 5 && v.options.get("gameTheory").and_then(Value::as_bool).unwrap_or(false);
    let game_unavailable = if game_requested {
        if let Some(report) = kintaiyi::game_theory::analyze(&raw) {
            if let Some(map) = raw.as_object_mut() { map.insert("運籌博弈分析".into(), report); }
            false
        } else { true }
    } else { false };
    let mut data = Map::new();
    // `dateStr` / `timeStr` describe the moment used by the calculation, as
    // in the reference request. The separate clockTime retains user input.
    // School overrides use dateStr for the accumulated year, so using the
    // clock date here would select the wrong year across a solar-time boundary.
    data.insert("date".into(), json!(date));
    data.insert("time".into(), json!(time));
    if let Some(input) = crate::mancy_reference_api::raw_input(v) {
        // Raw Taiyi calculates to the minute but echoes the original time,
        // including seconds. Missing/empty dates use the raw birth-date field.
        data.insert("date".into(), input.get("date").filter(|value|
            crate::cetian_reference_api::truthy(value)).cloned().unwrap_or(json!("")));
        data.insert("time".into(), input.get("time").cloned().unwrap_or(json!("")));
        for key in ["realSunTime", "jiedelta"] {
            if let Some(value) = input.get(key) {
                data.insert(key.into(), value.clone());
            }
        }
    }
    let display_nongli = display_calendar.as_ref().map(|value| &value["nongli"]);
    if display_metadata {
        if let Some(value) = display_nongli.and_then(|n| n["solarTime"].as_str()).filter(|s| !s.is_empty()).or(solar_time.as_deref()) {
            data.insert("realSunTime".into(), json!(value));
        }
        if let Some(value) = display_nongli.and_then(|n| n["jiedelta"].as_str()).filter(|s| !s.is_empty())
            .or_else(|| cal["nongli"]["jiedelta"].as_str().filter(|s| !s.is_empty())) {
            data.insert("jiedelta".into(), json!(value));
        }
    }
    let mut result = kintaiyi::normalize_result(&raw, &data, style, tn, sex);
    if let Some(map) = result.as_object_mut() {
        if display_metadata {
            map.insert("clockTime".into(), json!(format!("{clock_date} {clock_time}")));
            map.insert("calculationTime".into(), json!(format!("{date} {time}")));
        }
        if game_unavailable { map.insert("gameTheoryUnavailable".into(), json!("求解失败")); }
        if let Some(nongli) = display_nongli {
            if let (Some(month), Some(day)) = (nongli["month"].as_str(), nongli["day"].as_str()) {
                let lunar_year = nongli["yearGZByLunar"].as_str().unwrap_or("");
                map.insert("lunarText".into(), json!(format!("{}{}{}", if lunar_year.is_empty() { String::new() } else { format!("{lunar_year}年") }, month, day)));
            }
        }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_taiyi_contract_structure() {
        let req = json!({
            "kind": "taiyi",
            "name": "test",
            "params": {
                "date": "2026-10-23",
                "time": "12:00:00",
                "zone": "+08:00",
                "latitude": 39.9042,
                "longitude": 116.4074,
                "gender": "male"
            }
        });
        let validated = crate::validate(&req).expect("validate");
        let res = legacy(&validated, (2026, 10, 23)).expect("calculate taiyi");
        assert!(res.is_object());
        assert!(res["raw"]["文昌"].is_string());
        assert!(res["raw"]["處境"].is_string());
    }

    #[test]
    fn test_taiyi_non_east8_moment_resolves_before_pan() {
        // 纽约(-05:00) 2026-02-03 16:30 = 北京时间 2026-02-04 05:30，已过立春 (04:02)
        let mk = |zone: &str| {
            let req = json!({
                "kind": "taiyi",
                "name": "test",
                "params": {
                    "date": "2026-02-03",
                    "time": "16:30:00",
                    "zone": zone,
                    "latitude": 40.7128,
                    "longitude": -74.0060,
                    "gender": "male",
                    "options": {"style": 0, "tn": 0}
                }
            });
            let v = crate::validate(&req).expect("validate");
            legacy(&v, (2026, 10, 23)).expect("calculate")
        };
        let bj = mk("+08:00");
        let ny = mk("-05:00");
        assert_eq!(bj["kook"]["num"], json!(54));
        assert_eq!(ny["kook"]["num"], json!(55));
        assert_eq!(ny["ganzhi"]["year"], json!("丙午"));
        assert_eq!(ny["ganzhi"]["month"], json!("庚寅"));
        assert_eq!(ny["ganzhi"]["day"], json!("戊申"));
        assert_eq!(ny["ganzhi"]["time"], json!("庚申"));
    }

    #[test]
    fn test_taiyi_raw_reference_accepts_pillars_clock_zone() {
        let base = json!({"year": 2026, "month": 2, "day": 3, "hour": 16, "minute": 30, "style": 0, "tn": 0});
        let plain = crate::mancy_reference_api::calculate_at("taiyi", &base, (2026, 10, 23)).unwrap();
        let ny = crate::mancy_reference_api::calculate_at(
            "taiyi",
            &json!({
                "year": 2026, "month": 2, "day": 3, "hour": 16, "minute": 30, "style": 0, "tn": 0,
                "zone": "-05:00",
                "clock": {"year": 2026, "month": 2, "day": 3, "hour": 16, "minute": 30}
            }),
            (2026, 10, 23),
        )
        .unwrap();
        assert_eq!(plain["kook"]["num"], json!(54));
        assert_eq!(ny["kook"]["num"], json!(55));
        let with_pillars = crate::mancy_reference_api::calculate_at(
            "taiyi",
            &json!({
                "year": 2026, "month": 2, "day": 3, "hour": 16, "minute": 30, "style": 0, "tn": 0,
                "pillars": {"year": "丙午", "month": "庚寅", "day": "甲子", "time": "壬申"}
            }),
            (2026, 10, 23),
        )
        .unwrap();
        assert_eq!(with_pillars["kook"]["num"], json!(55));
        assert_eq!(with_pillars["jigod"], json!("申"));
    }

    #[test]
    fn test_taiyi_accum_before_epoch_returns_structured_reason() {
        let before = crate::mancy_reference_api::calculate_at(
            "taiyi",
            &json!({"year": 423, "month": 12, "day": 18, "hour": 12, "minute": 0, "style": 2, "tn": 3}),
            (2026, 10, 23),
        )
        .unwrap();
        assert_eq!(before["ResultCode"], json!(1));
        assert_eq!(before["reason"], json!("accum_before_epoch"));
        assert_eq!(before["available"], json!(false));
        assert!(before["Result"].as_str().unwrap().contains("423 年 12 月 19 日"));
        assert!(!before["Result"].as_str().unwrap().contains("param error"));

        let on_epoch = crate::mancy_reference_api::calculate_at(
            "taiyi",
            &json!({"year": 423, "month": 12, "day": 19, "hour": 12, "minute": 0, "style": 2, "tn": 3}),
            (2026, 10, 23),
        )
        .unwrap();
        assert_eq!(on_epoch["source"], json!("kintaiyi"));
        assert_eq!(on_epoch["accNum"], json!(1));

        let dispatched = crate::reference_techniques::dispatch(
            "reference/python/taiyi/pan",
            &json!({"year": 423, "month": 12, "day": 18, "hour": 12, "minute": 0, "style": 2, "tn": 3}),
        )
        .expect("taiyi/pan route supported")
        .expect("taiyi/pan envelope");
        assert_eq!(dispatched["ResultCode"], json!(1));
        assert_eq!(dispatched["reason"], json!("accum_before_epoch"));
        assert_eq!(
            dispatched["Result"],
            json!("太乙局的日计积日从公元 423 年 12 月 19 日(当年冬至前后)起算,这一天在它之前、书里没有积日;可改用金镜 / 统宗 / 淘金歌的日计,或换年计 / 月计 / 时计")
        );
    }
}
