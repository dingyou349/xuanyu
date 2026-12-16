//! Cross-domain parameter propagation checks. These are invariant checks,
 //! not a substitute for direct StarQue differential-output oracles.
use crate::{astro_engine, bazi_calendar, calculate_chart, chart_rpc, ziwei_engine};
use serde_json::{json,Value};

#[test]
fn west_zodiacal_and_house_menu_affect_native_geometry() {
    let seed=json!({"date":"1990/05/18","time":"10:00:00","zone":"+08:00",
        "lat":"31n38","lon":"118e27","hsys":0,"zodiacal":0});
    let tropical=astro_engine::compute_western_chart(&seed).unwrap();
    let mut placidus=seed.clone();placidus["hsys"]=json!(3);
    let equal=astro_engine::compute_western_chart(&placidus).unwrap();
    assert_ne!(tropical["chart"]["houses"],equal["chart"]["houses"]);
    assert_eq!(tropical["chart"]["objects"].as_array().unwrap().len(),
               equal["chart"]["objects"].as_array().unwrap().len());

    let mut sidereal=placidus.clone();
    sidereal["zodiacal"]=json!(1);
    sidereal["siderealAyanamsa"]=json!("raman");
    let sidereal_chart=astro_engine::compute_western_chart(&sidereal).unwrap();
    assert_eq!(sidereal_chart["chart"]["zodiacal"],json!("Sidereal"));
    assert_ne!(equal["chart"]["objects"][0]["lon"],sidereal_chart["chart"]["objects"][0]["lon"]);

    let native=calculate_chart("natal".into(),"native alias".into(),sidereal.clone()).unwrap();
    assert_eq!(native["result"]["chart"]["objects"],sidereal_chart["chart"]["objects"]);
    let rpc=chart_rpc("calc".into(),Some(json!({"kind":"natal","params":sidereal}))).unwrap();
    assert_eq!(rpc["Result"]["chart"]["houses"],sidereal_chart["chart"]["houses"]);
}
#[test]
fn bazi_time_and_calendar_options_change_the_actual_source_basis(){
    let mut p=json!({"date":"1990/05/18","time":"22:40:00","zone":"+08:00",
         "lat":31.6333,"lon":118.45,"gender":"male","timeAlg":2});
    let standard=bazi_calendar::compute_calendar(&p).unwrap();
    p["time"]=json!("00:40:00");
    let changed_time=bazi_calendar::compute_calendar(&p).unwrap();
    assert_ne!(standard["basisJd"],changed_time["basisJd"]);
    p["time"]=json!("22:40:00");
    p["timeAlg"]=json!(3);
    let mean_solar=bazi_calendar::compute_calendar(&p).unwrap();
    assert_ne!(standard["basisJd"],mean_solar["basisJd"]);
}
#[test]
fn ziwei_sex_hour_date_inputs_have_genuine_independent_effects(){
    let p=json!({"date":"1950-03-12","time":"10:30:00","gender":"male"});
    let male=ziwei_engine::compute_ziwei(&p).unwrap();
    let mut other=p.clone();other["gender"]=json!("female");
    let female=ziwei_engine::compute_ziwei(&other).unwrap();
    assert_ne!(male["chart"]["gender"],female["chart"]["gender"]);
    let male_houses=male["chart"]["houses"].as_array().unwrap();
    let female_houses=female["chart"]["houses"].as_array().unwrap();
    assert_eq!(male_houses.len(),12);assert_eq!(female_houses.len(),12);
    assert_ne!(male_houses,female_houses,"gender must affect Ziwei cycle direction");
    other["gender"]=json!("male");other["time"]=json!("12:30:00");
    let noon=ziwei_engine::compute_ziwei(&other).unwrap();
    assert_ne!(male["chart"]["timeZi"],noon["chart"]["timeZi"]);
    other["date"]=json!("1951-03-12");
    let next=ziwei_engine::compute_ziwei(&other).unwrap();
    assert_ne!(noon["chart"]["yearGan"],next["chart"]["yearGan"]);
}

/// 传本参数必须穿透 `calculate_chart` 的 `flatten_options`（options{} 与平铺两种落点），
/// 且嵌套 options 优先于同名顶层键（同 TS `readZiWeiEngineOptions`）。
#[test]
fn ziwei_school_options_survive_native_parameter_normalization(){
    let nested=calculate_chart("ziwei".into(),"t".into(),json!({
        "date":"2000-01-01","time":"23:30:00","gender":"male",
        "options":{"lateZi":"dual","chartType":0}
    })).unwrap();
    let chart=&nested["result"]["chart"];
    assert_eq!(chart["lateZi"],json!("dual"));
    assert_eq!(chart["dualAvailable"],json!(true));
    assert_eq!(chart["dualAlt"]["nongli"]["dayInt"],json!(26));
    assert_eq!(chart["displayMode"],json!("sanhe"));
    assert_eq!(chart["engineOptions"]["lateZi"],json!("zi_zheng"));

    let flat=calculate_chart("ziwei".into(),"t".into(),json!({
        "date":"2000-01-01","time":"23:30:00","gender":"male","lateZi":"zi_chu"
    })).unwrap();
    assert_eq!(flat["result"]["chart"]["nongli"]["dayInt"],json!(26));

    let precedence=calculate_chart("ziwei".into(),"t".into(),json!({
        "date":"2000-01-01","time":"23:30:00","gender":"male",
        "lateZi":"zi_zheng","options":{"lateZi":"zi_chu"}
    })).unwrap();
    assert_eq!(precedence["result"]["chart"]["nongli"]["dayInt"],json!(26));

    let invalid=calculate_chart("ziwei".into(),"t".into(),json!({
        "date":"2000-01-01","time":"12:00:00","gender":"male",
        "options":{"yearBoundary":"bogus"}
    }));
    assert!(invalid.is_err(),"invalid school option must fail closed");
}

/// `chart_parameters` 已迁入 `xuanyu-ephe`；此处保留它和真实 Swiss 盘联动的集成断言。
#[test]
fn native_western_sidm_user_actually_changes_real_swiss_planet_longitude() {
    let base = json!({"date":"2000/01/01","time":"12:00:00",
      "zone":"+00:00","lat":40.0,"lon":-73.0,"hsys":1,
      "zodiacal":1,"siderealAyanamsa":"user",
      "userAyanT0":2451545.0,"userAyanDeg":20.0});
    let a = astro_engine::compute_western_chart(&base)
        .expect("native real Swiss user sidereal");
    let mut other = base.clone();
    other["userAyanDeg"] = json!(24.0);
    let b = astro_engine::compute_western_chart(&other)
        .expect("native real Swiss changed user sidereal");
    assert_eq!(a["params"]["siderealAyanamsa"], "user");
    assert_eq!(a["params"]["userAyanT0"], 2451545.0);
    assert_eq!(b["params"]["userAyanDeg"], 24.0);
    let ayan_a = a["chart"]["ayanamsaValue"].as_f64().unwrap();
    let ayan_b = b["chart"]["ayanamsaValue"].as_f64().unwrap();
    assert!((ayan_b - ayan_a - 4.0).abs() < 1e-5);
    let sun = |chart: &Value| {
        chart["chart"]["objects"]
            .as_array()
            .unwrap()
            .iter()
            .find(|p| p["id"] == "Sun")
            .unwrap()["lon"]
            .as_f64()
            .unwrap()
    };
    let displacement = (sun(&a) - sun(&b)).rem_euclid(360.0);
    assert!(
        (displacement - 4.0).abs() < 1e-4,
        "custom degrees did not change Swiss Sun: {displacement}"
    );
}

/// `western_time_lords` 已迁入 `xuanyu-western`；此处保留它和原生 RPC 的集成断言。
#[test]
fn western_time_lords_native_rpc_has_real_dynamic_state_and_rejects_invalid_methods() {
    let a = json!({"method":"firdaria","jd":2451545.,"zone":"+00:00","diurnal":true});
    let day = chart_rpc("western/timing/compute".into(), Some(a.clone())).unwrap();
    assert_eq!(day["ResultCode"], 0);
    assert_eq!(day["Result"][0]["mainDirect"], "Sun");
    let mut night = a.clone();
    night["diurnal"] = json!(false);
    let night = chart_rpc("western/timing/compute".into(), Some(night)).unwrap();
    assert_eq!(night["Result"][0]["mainDirect"], "Moon");
    assert_ne!(day["Result"], night["Result"]);
    assert!(!day["completeWesternTimingAvailable"].as_bool().unwrap_or(true));
    assert!(xuanyu_western::western_time_lords::compute_western_time_lord("invented", &a).is_err());
}
