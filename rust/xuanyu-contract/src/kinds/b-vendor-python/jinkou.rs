//! `jinkou`（金口诀）契约：`webjinkousrv.py` + `vendor/kinjinkou` 逐字移植。
//! Python 服务拿到 ModuleArguments 拆出的民用年月日时分秒 + options（difen/yuejiang/zhanshi）。

use crate::{calculate_engine_error as engine_err, ContractError, Validated};
use serde_json::{json, Map, Value};

fn branch_opt(v: &Validated, key: &str) -> Option<String> {
    let s = v.options.get(key).and_then(Value::as_str)?;
    kinjinkou::normalize::first_branch(s)
}

/// `gangzhi1(y,m,d,h,minute)` → {'年柱','月柱','日柱','时柱','文本'}（民用钟表时口径）。
fn ganzhi(cal: &Value, year_month: Option<&(String, String)>) -> Value {
    let p = &cal["pillars"];
    let sv = |k: &str| p[k].as_str().unwrap_or("").to_string();
    let (y, m1, d, h1) = match year_month {
        Some((dy, dm)) => (dy.clone(), dm.clone(), sv("day"), sv("hour")),
        None => (sv("year"), sv("month"), sv("day"), sv("hour")),
    };
    json!({
        "类别": "干支",
        "年柱": y,
        "月柱": m1,
        "日柱": d,
        "时柱": h1,
        "五柱类型": "",
        "五柱内容": "",
        // v3.16.1 jinkoujue_api.gangzhi1: 文本与四柱同一份（用校正后的 m1/h1）
        "文本": format!("干支：{} {} {} {} 空亡：", y, m1, d, h1),
    })
}

pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    let clock_date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let clock_time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let after23 = v.options.get("after23NewDay").and_then(Value::as_bool).unwrap_or(true);
    let late_zi = v.options.get("lateZiHourUseNextDay").and_then(Value::as_bool).unwrap_or(true);
    let true_solar = v.options.get("timeBasis").and_then(Value::as_str) == Some("trueSolar");
    // The reference resolves true solar time before sending the moment to kinjinkou.
    // Keep legacy direct-time output unchanged and reject a missing solar moment.
    let solar_time = if true_solar {
        let mut args = crate::java_args(v);
        args.insert("timeAlg".into(), json!(0));
        let calendar = xuanyu_bazi::bazi_calendar::compute_calendar(&Value::Object(args)).map_err(engine_err)?;
        Some(calendar["solarTime"].as_str().filter(|value| value.contains(' '))
            .ok_or_else(|| engine_err("真太阳时未取到".to_string()))?.to_string())
    } else { None };
    let (date, time) = if let Some(moment) = solar_time.as_deref() {
        moment.split_once(' ').ok_or(ContractError::InvalidInput)?
    } else { (clock_date, clock_time) };
    let year: i64 = date.rsplit_once('-').and_then(|(ym,_)|ym.rsplit_once('-')).and_then(|(y,_)|y.parse().ok()).unwrap_or(0);
    let ordinary_year = (1..=9999).contains(&year);
    let rolled_day = ordinary_year && after23 && time.split(':').next() == Some("23");
    let cal_params = json!({
        "date": date, "time": time, "zone": "+08:00", "timeAlg": 1,
        // In the ordinary calendar the reference derives the hour stem from
        // the selected day upon rollover. The extended calendar is independent.
        "after23NewDay": after23, "lateZiHourUseNextDay": late_zi || rolled_day,
    });
    let cal = if ordinary_year {
        xuanyu_bazi::bazi_lunar::compute_ui_calendar(&cal_params).map_err(engine_err)?
    } else {
        json!({"pillars": xuanyu_bazi::kin_civil_calendar::extreme_pillars(&cal_params).map_err(engine_err)?})
    };
    let year_month = if (1..1900).contains(&year) {
        // v3.16.1 jinkoujue_api.gangzhi1: pre-1900 uses sun_year_month (solar longitude).
        Some(xuanyu_bazi::kin_civil_calendar::sun_year_month(date, time, 8.0).map_err(engine_err)?)
    } else if (1900..=9999).contains(&year) {
        // v3.16.1 jinkoujue_api.gangzhi1: 1900..=9999 uses jie_exact_year_month (wall clock + jie_eve_fix).
        xuanyu_bazi::kin_civil_calendar::exact_jie_year_month(date, time).map_err(engine_err)?
    } else {
        None
    };
    let ganzhi = ganzhi(&cal, year_month.as_ref());

    // websrv._branch(data.get("difen"), "子")：options.difen 默认 "子"（ModuleCatalog）
    let source_input = crate::mancy_reference_api::raw_input(v);
    let difen = if source_input.is_none() && v.options.get("difen").and_then(Value::as_str) == Some("auto") {
        cal["pillars"]["hour"].as_str().and_then(kinjinkou::normalize::first_branch)
            .ok_or_else(|| engine_err("占时地支未取到".to_string()))?
    } else {
        branch_opt(v, "difen").unwrap_or_else(|| "子".to_string())
    };
    let yuejiang = branch_opt(v, "yuejiang");
    let zhanshi = branch_opt(v, "zhanshi");

    let mut p = kinjinkou::Paipan::new();
    let raw = p.paipan(&ganzhi, &difen, yuejiang.as_deref(), zhanshi.as_deref());
    let text = p.output();

    let mut data = Map::new();
    data.insert("date".into(), json!(date));
    data.insert("time".into(), json!(time));
    data.insert("realSunTime".into(), json!(solar_time.unwrap_or_default()));
    data.insert("jiedelta".into(), json!(""));
    data.insert("difen".into(), json!(difen));
    data.insert("yuejiang".into(), json!(yuejiang.unwrap_or_default()));
    data.insert("zhanshi".into(), json!(zhanshi.unwrap_or_default()));
    let mut result = kinjinkou::normalize::normalize_result(&raw, &text, &Value::Object(data));
    if let Some(source) = source_input {
        for (field, target) in [("date", "dateStr"), ("time", "timeStr"), ("realSunTime", "realSunTime"), ("jiedelta", "jiedelta")] {
            result[target] = source.get(field).cloned().unwrap_or_else(|| json!(""));
        }
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    /// Dedicated golden: rust/server-rs/tests/goldens/jinkou.json.gz (DoD G5 gap).
    #[test]
    fn jinkou_golden() {
        crate::goldens::assert_kind("jinkou");
    }

    /// Upstream `vendor/test_month_pillar_boundary.py` (`kinjinkou`) + v3.16.1 `文本` uses m1/h1.
    #[test]
    fn jinkou_v3161_month_boundary_and_text_consistency() {
        let cases = [
            ("1850-02-08", "12:00:00", "庚戌", "戊寅"),
            ("1682-09-04", "12:00:00", "壬戌", "戊申"),
            ("1785-06-10", "12:00:00", "乙巳", "壬午"),
            ("1600-08-07", "12:00:00", "庚子", "癸未"),
            ("1917-12-07", "12:00:00", "丁巳", "辛亥"),
            ("1917-12-08", "00:00:00", "丁巳", "辛亥"),
            ("1917-12-08", "00:02:00", "丁巳", "壬子"),
            ("1927-09-08", "12:00:00", "丁卯", "戊申"),
            ("1927-09-08", "23:30:00", "丁卯", "戊申"),
            ("1927-09-09", "00:06:00", "丁卯", "己酉"),
            ("1917-12-06", "23:30:00", "丁巳", "辛亥"),
            ("1927-09-07", "23:30:00", "丁卯", "戊申"),
        ];
        for (date, time, want_y, want_m) in cases {
            let req = json!({
                "kind": "jinkou",
                "name": "v3161",
                "params": {
                    "date": date, "time": time, "zone": "+08:00",
                    "latitude": 39.9, "longitude": 116.4, "gender": "male",
                    "options": {}
                }
            });
            let v = crate::validate(&req).unwrap();
            let res = super::legacy(&v).unwrap();
            let gz = &res["ganzhi"];
            assert_eq!(gz["year"], want_y, "jinkou year {date} {time}");
            assert_eq!(gz["month"], want_m, "jinkou month {date} {time}");
            let raw_text = res["raw"]["占时"]["占时"]["干支"].as_str().unwrap();
            let expected_prefix = format!(
                "干支：{} {} {} {} 空亡：",
                gz["year"].as_str().unwrap(),
                gz["month"].as_str().unwrap(),
                gz["day"].as_str().unwrap(),
                gz["time"].as_str().unwrap(),
            );
            assert!(
                raw_text.starts_with(&expected_prefix),
                "jinkou text {date} {time}: got `{raw_text}`, expected prefix `{expected_prefix}`"
            );
        }
    }
}
