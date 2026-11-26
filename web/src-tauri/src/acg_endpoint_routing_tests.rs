//! `location/acgpoint` 与 `location/acgevent` 端点路由验收。
//!
//! 原版路由（websrv/webacgsrv.py）：
//! - `/location/acgpoint` → `ACGraph(data).pointReport(clickLat, clickLon, orb(默认2.0), hsys(默认'whole'))`
//! - `/location/acgevent` → `findMundaneEvent(kind, julday(fromDate, 12:00 UT), direction)`，
//!   再 `revjul(jd + zone_hours/24)` 把事件时刻换算回本命时区钟面（T-49 修复）。
//!
//! 落点真值取自 `acg_extra_families_oracle.json`（python 直执行未改动原版引擎产出）；
//! 世运事件端点断言方向语义（prev < 起点 < next）、时区钟面往返与季节真值
//! （0°白羊应在三月春分附近），引擎级数值已由 `acg_extra_family_goldens` 逐例锁定。
use serde_json::{json, Value};

fn extra_oracle() -> &'static Value {
    static PARSED: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    PARSED.get_or_init(|| {
        serde_json::from_str(include_str!("acg_extra_families_oracle.json")).expect("extra oracle 解析")
    })
}

fn zone_hours(zone: &str) -> f64 {
    let text = zone.trim();
    let sign = if text.starts_with('-') { -1.0 } else { 1.0 };
    let body = text.trim_start_matches(['+', '-']);
    if let Some((hh, mm)) = body.split_once(':') {
        sign * (hh.parse::<f64>().unwrap_or(0.0) + mm.parse::<f64>().unwrap_or(0.0) / 60.0)
    } else {
        sign * body.parse::<f64>().unwrap_or(0.0)
    }
}

/// 端点回包（date/time 为本命时区钟面）→ UTC JD。往返核验 T-49 换算。
fn clock_to_utc_jd(date: &str, time: &str, zone: &str) -> f64 {
    let parts: Vec<i32> = date.split('/').map(|p| p.parse().unwrap()).collect();
    let tparts: Vec<f64> = time.split(':').map(|p| p.parse().unwrap()).collect();
    let hour = tparts[0] + tparts[1] / 60.0 + tparts.get(2).copied().unwrap_or(0.0) / 3600.0;
    crate::ephemeris::julian_day(parts[0], parts[1] as u32, parts[2] as u32, hour, true)
        - zone_hours(zone) / 24.0
}

const KINDS: [&str; 8] = [
    "solar_eclipse",
    "lunar_eclipse",
    "newmoon",
    "fullmoon",
    "aries_ingress",
    "cancer_ingress",
    "libra_ingress",
    "capricorn_ingress",
];

#[test]
fn acgpoint_endpoint_matches_original_point_report() {
    let oracle = extra_oracle();
    let case = &oracle["pointReports"][0];
    let mut payload = case["params"].clone();
    {
        let map = payload.as_object_mut().unwrap();
        map.insert("clickLat".into(), case["lat"].clone());
        map.insert("clickLon".into(), case["lon"].clone());
        map.insert("orb".into(), case["orb"].clone());
        map.insert("hsys".into(), case["hsys"].clone());
    }
    let env = crate::universal_backend_rpc("location/acgpoint".into(), Some(payload))
        .expect("acgpoint 端点应可算");
    assert_eq!(env["ResultCode"], json!(0));
    let result = &env["Result"];
    // 逐字段对照 extra oracle 的数值真值（hits[0].orb / relocAngles / sensitive）
    let expect = |path: &str| -> f64 {
        let paths = oracle["paths"].as_array().unwrap();
        for pair in case["nums"].as_array().unwrap() {
            let idx = pair[0].as_u64().unwrap() as usize;
            if paths[idx].as_str() == Some(path) {
                return pair[1].as_f64().unwrap();
            }
        }
        panic!("oracle 缺少 path {path}");
    };
    let got = |v: &Value| v.as_f64().expect("数值字段");
    assert!((got(&result["hits"][0]["orb"]) - expect("hits.0.orb")).abs() < 1e-9);
    assert!((got(&result["relocAngles"]["Asc"]) - expect("relocAngles.Asc")).abs() < 1e-9);
    assert!((got(&result["relocAngles"]["MC"]) - expect("relocAngles.MC")).abs() < 1e-9);
    assert!((got(&result["sensitive"]["vertex"]) - expect("sensitive.vertex")).abs() < 1e-9);
    assert!((got(&result["sensitive"]["antiscia_mc"]) - expect("sensitive.antiscia_mc")).abs() < 1e-9);
}

#[test]
fn acgevent_endpoint_direction_semantics_and_zone_clock() {
    // 端点口径：jd0 = julday(2026/01/01, 12:00 UT)
    let jd0 = crate::ephemeris::julian_day(2026, 1, 1, 12.0, true);
    for kind in KINDS {
        let call = |direction: &str, zone: &str| -> Value {
            let env = crate::universal_backend_rpc(
                "location/acgevent".into(),
                Some(json!({ "kind": kind, "direction": direction, "fromDate": "2026/01/01", "zone": zone })),
            )
            .unwrap_or_else(|e| panic!("{kind}/{direction} 端点应可算: {e}"));
            assert_eq!(env["ResultCode"], json!(0));
            env["Result"].clone()
        };
        let next = call("next", "+00:00");
        let prev = call("prev", "+00:00");
        let next_jd = next["jd"].as_f64().expect("jd");
        let prev_jd = prev["jd"].as_f64().expect("jd");
        assert!(
            prev_jd < jd0 && jd0 < next_jd,
            "{kind}: 应满足 prev({prev_jd}) < 起点({jd0}) < next({next_jd})",
        );
        assert_eq!(next["kind"].as_str().unwrap(), kind);
        assert_eq!(next["zone"].as_str().unwrap(), "+00:00");

        // T-49：同一事件换 +08:00 钟面 → jd 不变，date/time 时钟相差恰 8 小时
        let next8 = call("next", "+08:00");
        assert!((next8["jd"].as_f64().unwrap() - next_jd).abs() < 1e-9);
        let utc_back = clock_to_utc_jd(
            next8["date"].as_str().unwrap(),
            next8["time"].as_str().unwrap(),
            "+08:00",
        );
        assert!(
            (utc_back - next_jd).abs() * 86400.0 < 90.0,
            "{kind}: +08:00 钟面往返 UTC 应≈事件 jd（差 {:.0}s）",
            (utc_back - next_jd).abs() * 86400.0,
        );
        // 不给 zone → 回 UT（旧调用零回归）
        let no_zone = call("next", "");
        assert_eq!(no_zone["zone"].as_str().unwrap(), "+00:00");
        assert!((no_zone["jd"].as_f64().unwrap() - next_jd).abs() < 1e-9);
    }
}

#[test]
fn acgevent_aries_ingress_lands_on_march_equinox() {
    // 真值常识校验：2026-01-01 之后的首次 0°白羊 = 三月春分（±1 天）
    let env = crate::universal_backend_rpc(
        "location/acgevent".into(),
        Some(json!({ "kind": "aries_ingress", "direction": "next", "fromDate": "2026/01/01", "zone": "+00:00" })),
    )
    .expect("acgevent 应可算");
    let date = env["Result"]["date"].as_str().unwrap();
    assert!(date.starts_with("2026/03/"), "0°白羊应在 2026/03，实得 {date}");
    let day: i32 = date.split('/').nth(2).unwrap().parse().unwrap();
    assert!((19..=22).contains(&day), "春分应在 19–22 日，实得 {day}");
}
