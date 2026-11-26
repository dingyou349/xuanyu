//! `jinkou`（金口诀）契约：`webjinkousrv.py` + `vendor/kinjinkou` 逐字移植。
//! Python 服务拿到 ModuleArguments 拆出的民用年月日时分秒 + options（difen/yuejiang/zhanshi）。

use crate::{calculate_engine_error as engine_err, ContractError, Validated};
use horosa_ephe::civil_calendar;
use serde_json::{json, Map, Value};

fn branch_opt(v: &Validated, key: &str) -> Option<String> {
    let s = v.options.get(key).and_then(Value::as_str)?;
    kinjinkou::normalize::first_branch(s)
}

/// `gangzhi1(y,m,d,h,minute)` → {'年柱','月柱','日柱','时柱','文本'}（民用钟表时口径）。
fn ganzhi(cal: &Value, year: i64, day_level: Option<&(String, String)>) -> Value {
    let p = &cal["pillars"];
    let sv = |k: &str| p[k].as_str().unwrap_or("").to_string();
    // 年/月柱取 sxtwl 日级（参考 `wannianli/_calendar.py:326-360` 的 `ganzhi()`：年柱只看
    // 日级节气名，`_yuezhu` 用节气名的月建序号；`SolarTerm.solarTerm` 的表只到「日」没有时刻），
    // 金标 b13（2024-02-04 16:26，立春日）期望 甲辰/丙寅。
    let (y, m, d, h) = match day_level {
        Some((dy, dm)) => (dy.clone(), dm.clone(), sv("day"), sv("hour")),
        None => (sv("year"), sv("month"), sv("day"), sv("hour")),
    };
    // jinkoujue_api.gangzhi1：year<1900 时月柱改走五虎遁（月=农历月序）
    let m1 = if (1..1900).contains(&year) {
        let month_num = cal["nongli"]["monthNum"].as_i64().unwrap_or(1);
        let anchor = match &y[..3] {
            "甲" | "己" => "丙寅",
            "乙" | "庚" => "戊寅",
            "丙" | "辛" => "庚寅",
            "丁" | "壬" => "壬寅",
            _ => "甲寅",
        };
        let start = kinjinkou::JIAZI.iter().position(|x| *x == anchor).unwrap_or(0);
        kinjinkou::JIAZI[(start + (month_num as usize - 1)) % 60].to_string()
    } else {
        m.clone()
    };
    json!({
        "类别": "干支",
        "年柱": y,
        "月柱": m1,
        "日柱": d,
        "时柱": h,
        "五柱类型": "",
        "五柱内容": "",
        // Python 文本用 mTG/hTG（非 mTG1/hTG1）
        "文本": format!("干支：{} {} {} {} 空亡：", y, m, d, h),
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
        let calendar = horosa_bazi::bazi_calendar::compute_calendar(&Value::Object(args)).map_err(engine_err)?;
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
        horosa_bazi::bazi_lunar::compute_ui_calendar(&cal_params).map_err(engine_err)?
    } else {
        json!({"pillars": horosa_bazi::kin_civil_calendar::extreme_pillars(&cal_params).map_err(engine_err)?})
    };
    let day_level = if ordinary_year {
        let mut day_params = cal_params;
        if rolled_day {
            let (year, month, day) = civil_calendar::parse_date(date, 1).map_err(engine_err)?;
            let next_day = civil_calendar::parts_from_jd(civil_calendar::julday(year, month, day, 0.0) + 1.0);
            day_params["date"] = next_day["date"].clone();
        }
        horosa_bazi::sxtwl_jieqi::day_level_year_month_pure(&day_params).map_err(engine_err)?
    } else { None };
    let ganzhi = ganzhi(&cal, year, day_level.as_ref());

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
    /// Dedicated golden: rust/server-rs/tests/goldens/jinkou.json.gz (DoD G5 gap).
    #[test]
    fn jinkou_golden() {
        crate::goldens::assert_kind("jinkou");
    }
}
