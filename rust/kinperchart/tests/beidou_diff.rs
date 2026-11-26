//! 全 19 例扫描：统计 `beidou`/`beiji` 失败例的**差异字段集合**（按 lead 的判别法）。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn cases() -> Vec<Value> {
    current_source_goldens::load("astrology")["cases"].as_array().expect("cases").clone()
}

const FIELDS: [&str; 13] = [
    "id", "type", "lon", "lat", "ra", "decl", "sign", "signlon", "azimuth", "altitudeTrue",
    "altitudeAppa", "mag", "name",
];

fn eq_val(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => x.as_f64() == y.as_f64(),
        (Value::Array(x), Value::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y.iter()).all(|(i, j)| eq_val(i, j))
        }
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).map(|w| eq_val(v, w)).unwrap_or(false))
        }
        _ => a == b,
    }
}

#[test]
fn beidou_beiji_failure_field_sets() {
    let mut coord = 0usize;
    let mut mag = 0usize;
    let mut name = 0usize;
    let mut other = 0usize;
    let mut pass = 0usize;
    let mut printed = 0usize;
    for case in cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let p = &case["request"]["params"];
        let args = serde_json::json!({
            "date": p["date"], "time": p["time"], "zone": p["zone"],
            "lat": p["latitude"], "lon": p["longitude"], "hsys": p["hsys"], "zodiacal": p["zodiacal"],
        });
        let pc = PerChart::new(&args).expect("new");
        let (beidou, beiji) = kinperchart::fixed_stars::beidou_beiji(&pc).expect("build");
        let g = &case["response"]["result"]["chart"];
        let mut bad: Vec<String> = Vec::new();
        for (label, mine, gold) in [("beidou", &beidou, &g["beidou"]), ("beiji", &beiji, &g["beiji"])] {
            let m = mine.as_array().cloned().unwrap_or_default();
            let gg = gold.as_array().cloned().unwrap_or_default();
            if m.len() != gg.len() {
                bad.push(format!("{label}:len {} vs {}", m.len(), gg.len()));
                continue;
            }
            let mut fset: Vec<&str> = Vec::new();
            for i in 0..m.len() {
                for f in FIELDS {
                    let a = m[i].get(f).unwrap_or(&Value::Null);
                    let b = gg[i].get(f).unwrap_or(&Value::Null);
                    if !eq_val(a, b) && !fset.contains(&f) {
                        fset.push(f);
                    }
                }
            }
            if !fset.is_empty() {
                bad.push(format!("{label}:{:?}", fset));
            }
        }
        if bad.is_empty() {
            pass += 1;
            continue;
        }
        let joined = bad.join(" | ");
        if joined.contains("lon") || joined.contains("ra") || joined.contains("decl") || joined.contains("lat") {
            coord += 1;
        } else if joined.contains("mag") {
            mag += 1;
        } else if joined.contains("name") {
            name += 1;
        } else {
            other += 1;
        }
        if printed < 6 {
            println!("FAIL {id}: {joined}");
            printed += 1;
        }
    }
    println!("扫描完成：pass={pass} coord类={coord} mag类={mag} name类={name} 其它={other}");
}
