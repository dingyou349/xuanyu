//! Exact Windows perpredict.py Sun/Moon returns. Never substitute averaged orbital cycles.
use crate::astro_predictive_original;
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use serde_json::{json, Value};
fn norm(x: f64) -> f64 {
    x.rem_euclid(360.0)
}
fn signed(x: f64) -> f64 {
    (x + 180.0).rem_euclid(360.0) - 180.0
}
// Windows perpredict.dateSolarReturn/dateLunarReturn call flatlib.sweObjectLon,
// which invokes applySiderealMode() with the thread-local DEFAULT Lahiri
// context, while the natal target comes from the user-selected sidereal
// chart. Fagan/Raman/custom return roots therefore require separate source
// and natal coordinate modes. Preserve the original quirk deliberately.
fn original_return_lon(session:&ephemeris::EphemerisSession,jd:f64,body:i32,flags:i32)
 ->Result<f64,String>{
 let coords=if flags & ephemeris::SIDEREAL !=0 {
  session.planet_in_sidereal_mode(jd,body,flags,
   ephemeris::SiderealMode{mode:1,t0:0.0,ayan_t0:0.0})?
 }else{session.planet(jd,body,flags)?};
 Ok(norm(coords[0]))
}
fn next_return(
    session: &ephemeris::EphemerisSession,
    start: f64,
    target: f64,
    body: i32,
    flags: i32,
) -> Result<f64, String> {
    let step = if body == 0 { 1.0 } else { 0.125 };
    let limit = if body == 0 { 372.0 } else { 32.0 };
    let mut lo = start;
    let mut prev = original_return_lon(session,start,body,flags)?;
    let need = norm(target - prev);
    if need < 1e-9 {
        return Ok(start);
    }
    let mut swept = 0.0;
    while lo < start + limit {
        let hi = (lo + step).min(start + limit);
        let curr = original_return_lon(session,hi,body,flags)?;
        let delta = norm(curr - prev);
        if delta > 10.0 {
            return Err("日月黄经步长异常，拒绝不可靠返照根".into());
        }
        swept += delta;
        if swept >= need {
            let (mut a, mut b) = (lo, hi);
            for _ in 0..52 {
                let mid = (a + b) * 0.5;
                if signed(original_return_lon(session,mid,body,flags)? - target) < 0.0 {
                    a = mid
                } else {
                    b = mid
                }
            }
            return Ok((a + b) * 0.5);
        }
        lo = hi;
        prev = curr;
    }
    Err("未在完整日月回归周期内找到精确黄经过零点".into())
}
pub fn compute(raw: &Value) -> Result<Value, String> {
    let params = chart_parameters::flatten_options(raw)?;
    for field in ["date", "time", "zone"] {
        if params
            .get(field)
            .and_then(Value::as_str)
            .is_none_or(|s| s.trim().is_empty())
        {
            return Err(format!("返照计算缺少真实本命{field}"));
        }
    }
    // A missing/empty geographic field must not fall through to the
    // natal engine's legacy default birthplace. Zero degrees is valid.
    let verified_coordinate = |short: &str, long: &str, limit: f64| -> Result<f64, String> {
        let input = params.get(short)
            .filter(|v| !v.is_null() && v.as_str().map(|s| !s.trim().is_empty()).unwrap_or(true))
            .or_else(|| params.get(long)
                .filter(|v| !v.is_null() && v.as_str().map(|s| !s.trim().is_empty()).unwrap_or(true)))
            .ok_or_else(|| format!("返照计算缺少真实本命{short}"))?;
        chart_parameters::coordinate(Some(input), 0.0, limit)
    };
    verified_coordinate("lat", "latitude", 90.0)?;
    verified_coordinate("lon", "longitude", 180.0)?;
    let birth = chart_parameters::chart_time(&params)?;
    let kind = params
        .get("returnType")
        .and_then(Value::as_str)
        .unwrap_or("solar");
    let body = match kind {
        "solar" => 0,
        "lunar" => 1,
        _ => return Err("不支持的返照类别".into()),
    };
    let variant = params
        .get("solarReturnVariant")
        .and_then(Value::as_str)
        .unwrap_or("precise");
    if kind == "solar" && !["precise", "hellenistic"].contains(&variant) {
        return Err("不支持的原版太阳返照流派".into());
    }
    let latmode = params
        .get("returnLatitudeMode")
        .and_then(Value::as_str)
        .unwrap_or("ecliptic");
    if !["ecliptic", "withLatitude"].contains(&latmode) {
        return Err("不支持的返照纬度模式".into());
    }
    let target_date = params
        .get("targetDate")
        .and_then(Value::as_str)
        .filter(|s| !s.trim().is_empty())
        .ok_or("返照计算需要目标年度或月份起始日期")?;
    // Windows return panels permit an independent return-time-zone. It
    // affects the calendar search seed and displayed return clock but never
    // the real natal UT used for the target longitude.
    let return_zone = params.get("returnZone")
        .and_then(Value::as_str).filter(|s| !s.trim().is_empty())
        .unwrap_or(birth.zone_text.as_str());
    let mut seed = params.clone();
    seed["date"] = json!(target_date);
    ephemeris::civil_calendar::reset_ad_for_date(&mut seed);
    seed["time"] = json!("00:00:00");
    seed["zone"] = json!(return_zone);
    let search_time = chart_parameters::chart_time(&seed)?;
    let start = search_time.jd;
    let sidereal = chart_parameters::is_sidereal(&params);
    let (_, mode) = chart_parameters::ayanamsa(&params);
    let session = ephemeris::EphemerisSession::new(if sidereal { Some(mode) } else { None })?;
    let flags =
        ephemeris::SWIEPH | ephemeris::SPEED | (if sidereal { ephemeris::SIDEREAL } else { 0 });
    let natal = norm(session.planet(birth.jd, body, flags)?[0]);
    let precise = next_return(&session, start, natal, body, flags)?;
    let mut jd = precise;
    if kind == "solar" && variant == "hellenistic" {
        // Original _hellenisticSrDate: closest of two lunar returns from solar JD-17.
        let natal_moon = norm(session.planet(birth.jd, 1, flags)?[0]);
        let first = next_return(&session, precise - 17.0, natal_moon, 1, flags)?;
        let second = next_return(&session, first + 2.0, natal_moon, 1, flags)?;
        jd = if (first - precise).abs() <= (second - precise).abs() {
            first
        } else {
            second
        };
    }
    let stamp = astro_predictive_original::local_datetime(jd, search_time.zone_offset);
    let actual = original_return_lon(&session,jd,body,flags)?;
    let exact = original_return_lon(&session,precise,body,flags)?;
    let rendered = norm(session.planet(jd,body,flags)?[0]);
    let mut return_params = params.clone();
    return_params["date"] = stamp["date"].clone();
    ephemeris::civil_calendar::reset_ad_for_date(&mut return_params);
    return_params["time"] = stamp["time"].clone();
    return_params["zone"] = json!(return_zone);
    return_params["birth"] = json!(format!(
        "{} {}",
        stamp["date"].as_str().unwrap_or(""),
        stamp["time"].as_str().unwrap_or("")
    ));
    if kind == "solar" && latmode == "withLatitude" {
        return_params["_isReturnChart"] = json!(1);
    } else {
        // Avoid carrying an internal return-only marker from a prior chart.
        if let Some(o) = return_params.as_object_mut() { o.remove("_isReturnChart"); }
    }
    // Windows perpredict.getLunarReturn provides a second monthly return
    // only when first return occurs before day 5 and the event searched
    // from local day 21 remains inside that same calendar month.
    let mut second_return = Value::Null;
    if kind == "lunar" {
        let date = stamp["date"].as_str().ok_or("月返照日期缺失")?;
        let (month_prefix, day_text) = date.rsplit_once('-').ok_or("月返照日期格式错误")?;
        let day = day_text.parse::<u32>().map_err(|_| "月返照日期格式错误")?;
        if day < 5 {
            let mut second_seed = seed.clone();
            second_seed["date"] = json!(format!("{month_prefix}-21"));
            ephemeris::civil_calendar::reset_ad_for_date(&mut second_seed);
            let second_start = chart_parameters::chart_time(&second_seed)?.jd;
            let second_jd = next_return(&session, second_start, natal, body, flags)?;
            let second_stamp = astro_predictive_original::local_datetime(second_jd, search_time.zone_offset);
            if second_stamp["date"].as_str()
                .is_some_and(|d| d.rsplit_once('-').map(|(prefix,_)| prefix) == Some(month_prefix)) {
                let mut second_params = return_params.clone();
                second_params["date"] = second_stamp["date"].clone();
                ephemeris::civil_calendar::reset_ad_for_date(&mut second_params);
                second_params["time"] = second_stamp["time"].clone();
                second_params["birth"] = json!(format!("{} {}",
                    second_stamp["date"].as_str().unwrap_or(""),
                    second_stamp["time"].as_str().unwrap_or("")));
                let second_actual = original_return_lon(&session,second_jd,body,flags)?;
                let second_rendered=norm(session.planet(second_jd,body,flags)?[0]);
                second_return = json!({"jd":second_jd,"date":second_stamp["date"],
                    "time":second_stamp["time"],"datetime":second_stamp["datetime"],
                    "returnLongitude":second_actual,"renderedReturnLongitude":second_rendered,
                    "residual":signed(second_actual-natal).abs(),
                    "returnParams":second_params});
            }
        }
    }
    // 返照盘上升黄经（原版「回归轴」太阳/月亮返照时间轴逐年需要两上升）。
    // 必须复用当前 EphemerisSession：新建会话会重入不可重入的星历互斥锁而死锁。
    let asc = {
        let return_lat = chart_parameters::coordinate(
            return_params.get("lat").or_else(|| return_params.get("latitude")), 0.0, 90.0)
            .unwrap_or(0.0);
        let return_lon = chart_parameters::coordinate(
            return_params.get("lon").or_else(|| return_params.get("longitude")), 0.0, 180.0)
            .unwrap_or(0.0);
        let hsys_val = chart_parameters::house_system(return_params.get("hsys"));
        let (_, hsys_code) = chart_parameters::HOUSE_SYSTEMS[hsys_val];
        session
            .houses(jd, return_lat, return_lon, hsys_code,
                if sidereal { ephemeris::SIDEREAL } else { 0 })
            .ok()
            .map(|positions| positions.angles[0])
    };
    Ok(
        json!({"returnType":kind,"solarReturnVariant":variant,"returnLatitudeMode":latmode,
      "jd":jd,"preciseJd":precise,"date":stamp["date"],"time":stamp["time"],
      "datetime":stamp["datetime"],"natalLongitude":natal,"returnLongitude":actual,
      "renderedReturnLongitude":rendered,
      "searchAyanamsa":if sidereal {"lahiri"}else{"tropical"},
      "preciseLongitude":exact,"residual":signed(exact-natal).abs(),
      "returnParams":return_params,"secondReturn":second_return,"returnZone":return_zone,
      "sidereal":sidereal,"asc":asc}),
    )
}
#[cfg(test)]
#[path = "astro_return_genuine_goldens.rs"]
mod original_return_goldens;
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn return_response_carries_real_return_chart_ascendant() {
        let base = json!({"date":"1991/08/21","time":"14:30:00",
            "zone":"+08:00","lat":"31n14","lon":"121e28",
            "returnType":"solar","targetDate":"2025/01/01"});
        let first = compute(&base).unwrap();
        let asc = first["asc"].as_f64().expect("返照盘上升必须返回真实数值");
        assert!((0.0..360.0).contains(&asc), "上升黄经必须在 [0,360)");
        // 与按返照参数独立重算的返照盘上升完全一致
        let rebuilt = crate::astro_engine::compute_western_chart(&first["returnParams"]).unwrap();
        let expected = rebuilt["chart"]["objects"].as_array().unwrap().iter()
            .find(|o| o["id"] == json!("Asc")).unwrap()["lon"].as_f64().unwrap();
        // 返照参数按秒取整回代，与精确 jd 相差 <1s；上升随时间的移动约 0.004°/s。
        // 因此这里用 0.01° 容差比对同一返照时刻的上升，而不是要求逐位相等。
        assert!((asc - expected).abs() < 0.01,
            "asc={asc} expected={expected} delta={}", (asc - expected).abs());
        // 月亮返照同样带上升
        let lunar = json!({"date":"1991/08/21","time":"14:30:00",
            "zone":"+08:00","lat":"31n14","lon":"121e28",
            "returnType":"lunar","targetDate":"2025/01/01"});
        let lunar_res = compute(&lunar).unwrap();
        assert!(lunar_res["asc"].as_f64().is_some());
    }

    #[test]
    fn signed_wrap() {
        assert!((norm(2.0 - 359.0) - 3.0).abs() < 1e-12);
    }
    #[test]
    fn original_return_geographic_time_zone_does_not_shift_true_solar_jd() {
        let base = json!({"date":"1991/08/21","time":"14:30:00",
            "zone":"+08:00","lat":"31n14","lon":"121e28",
            "returnType":"solar","targetDate":"2025/01/01",
            "solarReturnVariant":"precise","returnLatitudeMode":"withLatitude"});
        let mut other = base.clone();
        other["returnZone"] = json!("-07:00");
        let first = compute(&base).unwrap();
        let second = compute(&other).unwrap();
        assert!((first["jd"].as_f64().unwrap() - second["jd"].as_f64().unwrap()).abs() < 1e-7);
        assert_eq!(first["returnParams"]["_isReturnChart"], 1);
        assert_eq!(second["returnParams"]["zone"], "-07:00");
        assert_ne!(first["datetime"], second["datetime"]);
    }
    #[test]
    fn with_latitude_marker_never_leaks_to_lunar_or_ecliptic_charts() {
        let mut data = json!({"date":"1991/08/21","time":"14:30:00",
            "zone":"+08:00","lat":"31n14","lon":"121e28",
            "returnType":"solar","targetDate":"2025/01/01",
            "returnLatitudeMode":"ecliptic","_isReturnChart":1});
        let first = compute(&data).unwrap();
        assert!(first["returnParams"].get("_isReturnChart").is_none());
        data["returnType"] = json!("lunar");
        data["returnLatitudeMode"] = json!("withLatitude");
        let second = compute(&data).unwrap();
        assert!(second["returnParams"].get("_isReturnChart").is_none());
    }
    #[test]
    fn lunar_optional_second_event_must_be_a_distinct_same_month_true_root() {
        let mut any_double = false;
        for m in 1..=12 {
            let r = compute(&json!({"date":"1991/08/21","time":"14:30:00",
                "zone":"+08:00","lat":"31n14","lon":"121e28",
                "returnType":"lunar","targetDate":format!("2025/{m:02}/01")})).unwrap();
            if r["secondReturn"].is_object() {
                any_double = true;
                let first_date = r["date"].as_str().unwrap();
                let second_date = r["secondReturn"]["date"].as_str().unwrap();
                assert_eq!(&first_date[..7], &second_date[..7]);
                assert!(r["secondReturn"]["jd"].as_f64().unwrap() > r["jd"].as_f64().unwrap());
                assert!(r["secondReturn"]["residual"].as_f64().unwrap() < 1e-5);
            }
        }
        assert!(any_double, "One year must contain at least one same-month second lunar return");
    }
    #[test]
    fn true_solar_lunar_crossings() {
        for (kind, date) in [("solar", "2025/01/01"), ("lunar", "2024/05/01")] {
            let r = compute(&json!({"date":"1990/02/28","time":"23:31:00",
    "zone":"+08:00","lat":39.9,"lon":116.4,"returnType":kind,"targetDate":date}))
            .unwrap();
            assert!(r["residual"].as_f64().unwrap() < 1e-6);
        }
    }
}
