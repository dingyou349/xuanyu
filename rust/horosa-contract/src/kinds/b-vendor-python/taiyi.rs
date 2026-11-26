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
        horosa_bazi::bazi_lunar::compute_ui_calendar(&Value::Object(args.clone())).ok()
    } else { None };
    // A true-solar calculation must have an actual solar time. Display-only
    // metadata is optional and must not prevent a direct-time chart.
    let solar_time = if true_solar || display_metadata {
        match horosa_bazi::bazi_calendar::compute_calendar(&Value::Object(args)) {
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
    let negative=date.starts_with('-');
    let d: Vec<i64> = date.trim_start_matches('-').split('-').filter_map(|x| x.parse().ok()).collect();
    let t: Vec<i64> = time.split(':').filter_map(|x| x.parse().ok()).collect();
    if d.len() != 3 || t.len() < 2 {
        return Err(ContractError::InvalidInput);
    }
    let (year, month, day) = (d[0]*if negative{-1}else{1}, d[1], d[2]);
    let (hour, minute) = (t[0], t[1]);
    // 与原 kintaiyi 的线程局部选项一致，日柱和晚子时时柱分别受控。
    let cal_params = json!({
        "date": date, "time": time, "zone": "+08:00", "timeAlg": 1,
        "after23NewDay": after23, "lateZiHourUseNextDay": late_zi,
    });
    let cal = horosa_bazi::kin_civil_calendar::compute_calendar(&cal_params).map_err(engine_err)?;
    let pillar = |k: &str| -> String {
        cal["pillars"][k].as_str().unwrap_or("").to_string()
    };
    // 年/月柱用 sxtwl 日级口径（参考 `vendor/kinqimen/jieqi.py:506-560 gangzhi()`）：
    // 当日交 12 節、且请求墙钟分钟 < 交节分钟时退回前一日；中氣日不换月建。
    // config.gangzhi only applies the exact-jie correction from 1900 onward;
    // older positive years keep its Five Tigers lunar-month pillar.
    let corrected = if hour == 23 && after23 {
        horosa_bazi::kin_civil_calendar::exact_jie_year_month(date, time).map_err(engine_err)?
    } else if (1900..=9999).contains(&year) {
        horosa_bazi::sxtwl_jieqi::day_level_year_month(&cal_params).map_err(engine_err)?
    } else { None };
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
    let source_lunar=if !(1..=9999).contains(&year){
        Some(horosa_bazi::kin_civil_calendar::source_sxtwl_lunar_date(year as i32,month as u32,day as u32).map_err(engine_err)?)
    }else{None};
    let lunar_year = source_lunar.as_ref().map(|l|l["year"].as_i64().unwrap_or(0)).unwrap_or_else(||cal["lunar"]["year"].as_i64().unwrap_or(0));
    let month_num = source_lunar.as_ref().map(|l|l["month"].as_i64().unwrap_or(0)).unwrap_or_else(||cal["nongli"]["monthNum"].as_i64().unwrap_or(0));
    let leap = cal["nongli"]["leap"].as_bool().unwrap_or(false);
    let ctx = TaiyiCtx {
        year,
        month,
        day,
        hour,
        minute,
        gz,
        lunar_year,
        // 参考 `lunar_date_d()`（vendor/kintaiyi/src/kintaiyi/config.py:238-244）月序恒正 1..12，
        // 闰月不取负号（`docs/parity/2026-10-23-leap-month-port-spec.md` L3）。
        lunar_month: {
            let _ = leap;
            month_num
        },
        lunar_day: source_lunar.as_ref().map(|l|l["day"].as_i64().unwrap_or(0)).unwrap_or_else(||cal["nongli"]["dayNum"].as_i64().unwrap_or(0)),
        // 节气名走 sxtwl 分钟档（参考 jq() 同样是 sxtwl），非 Swiss 瞬时口径。
        jieqi: horosa_bazi::kin_civil_calendar::solar_term_name(&cal_params).map_err(engine_err)?,
        // jieqi.distancejq：int(现刻JD − 当前节气起始JD)，两侧皆截到分钟
        // （注意：cal.daysAfterJie 是「上一節」口径，非 24 节气；须用 prevJieQi）
        jq_distance: if !(1800..=2399).contains(&year) {
            horosa_bazi::kin_civil_calendar::distance_jieqi(&cal_params).map_err(engine_err)?
        } else {
            let jd = cal["jd"].as_f64().unwrap_or(0.0);
            let pjd = cal["prevJieQi"]["jd"].as_f64().unwrap_or(jd);
            ((jd * 1440.0).floor() - (pjd * 1440.0).floor()).div_euclid(1440.0) as i64
        },
        today,
    };
    let style = opt_int(v, "style", 3);
    let tn = opt_int(v, "tn", 0);
    let sex = if v.params.get("gender").and_then(Value::as_str) == Some("female") {
        "女"
    } else {
        "男"
    };
    let mut raw = if style == 5 {
        ctx.taiyi_life(sex)
    } else {
        ctx.pan(style, tn)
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
            if let Some(pillars) = display_calendar.as_ref().and_then(|v| v["pillars"].as_object()) {
                if let Some(ganzhi) = map.get_mut("ganzhi").and_then(Value::as_object_mut) {
                    for key in ["year", "month", "day", "hour"] {
                        if let Some(value) = pillars.get(key).filter(|v| v.as_str().is_some_and(|s| !s.is_empty())) {
                            ganzhi.insert(if key == "hour" { "time".into() } else { key.into() }, value.clone());
                        }
                    }
                }
            }
        }
    }
    Ok(result)
}
