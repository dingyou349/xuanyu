//! 诊断：`fixedStarSu28` 的 19 例 × 28 锚点逐字段扫描。
//! 输出：首个不等项 `(用例, 锚点, 字段, 我的值, 金标值)`、`y`（实际使用年份）、锚点是否在 67 ROSTER 内，
//! 以及全部不等项的汇总（按 用例/锚点/字段 计数）。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn cases() -> Vec<Value> {
    current_source_goldens::load("astrology")["cases"].as_array().expect("cases").clone()
}

const FIELDS: [&str; 15] = [
    "id", "lon", "lat", "ra", "decl", "sign", "signlon", "name", "wuxing", "animal",
    "mag", "type", "azimuth", "altitudeTrue", "altitudeAppa",
];

fn eq(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => x.as_f64() == y.as_f64(),
        (Value::Array(x), Value::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y.iter()).all(|(i, j)| eq(i, j))
        }
        _ => a == b,
    }
}

#[test]
fn su28_anchor_full_scan() {
    use std::collections::BTreeMap;
    let mut by_anchor: BTreeMap<String, usize> = BTreeMap::new();
    let mut by_case: BTreeMap<String, usize> = BTreeMap::new();
    let mut by_field: BTreeMap<String, usize> = BTreeMap::new();
    let mut printed = 0usize;
    let mut total_bad = 0usize;
    let mut total_cmp = 0usize;

    for case in cases().iter().filter(|c| c["status"] == 200) {
        let cid = case["id"].as_str().unwrap_or("?").to_string();
        let p = &case["request"]["params"];
        let args = serde_json::json!({
            "date": p["date"], "time": p["time"], "zone": p["zone"],
            "lat": p["latitude"], "lon": p["longitude"], "hsys": p["hsys"], "zodiacal": p["zodiacal"],
        });
        let pc = PerChart::new(&args).expect("new");
        let (_, _, mine) = kinperchart::fixed_stars::build(&pc).expect("build");
        let golden = case["response"]["result"]["chart"]["fixedStarSu28"]
            .as_array()
            .cloned()
            .unwrap_or_default();
        let m = mine.as_array().cloned().unwrap_or_default();
        let y = p["date"].as_str().and_then(|d| d.get(0..4)).unwrap_or("?");
        for g in golden.iter() {
            let anchor = g["id"].as_str().unwrap_or("?");
            let Some(mm) = m.iter().find(|x| x["id"].as_str() == Some(anchor)) else {
                total_bad += 1;
                *by_anchor.entry(anchor.to_string()).or_default() += 1;
                if printed < 8 {
                    println!("MISSING {cid} y={y} anchor={anchor}");
                    printed += 1;
                }
                continue;
            };
            for f in FIELDS {
                total_cmp += 1;
                if !eq(mm.get(f).unwrap_or(&Value::Null), g.get(f).unwrap_or(&Value::Null)) {
                    total_bad += 1;
                    *by_anchor.entry(anchor.to_string()).or_default() += 1;
                    *by_case.entry(cid.clone()).or_default() += 1;
                    *by_field.entry(f.to_string()).or_default() += 1;
                    if printed < 8 {
                        let in_roster = kinperchart::fixed_stars::is_in_roster(anchor);
                        println!(
                            "DIFF {cid} y={y} anchor={anchor} roster={in_roster} field={f} 我={} 金标={}",
                            mm.get(f).unwrap_or(&Value::Null),
                            g.get(f).unwrap_or(&Value::Null)
                        );
                        printed += 1;
                    }
                }
            }
        }
    }
    println!("=== 汇总：比较 {total_cmp} 项，不等 {total_bad} 项");
    println!("按锚点: {by_anchor:?}");
    println!("按用例: {by_case:?}");
    println!("按字段: {by_field:?}");
}
