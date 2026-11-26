//! 诊断：`stars`(31 组) 与 `fixedStars`(67) 的差异字段集合（19 例扫描）。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn cases() -> Vec<Value> {
    current_source_goldens::load("astrology")["cases"].as_array().expect("cases").clone()
}

fn eq(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => x.as_f64() == y.as_f64(),
        (Value::Array(x), Value::Array(y)) => {
            x.len() == y.len() && x.iter().zip(y.iter()).all(|(i, j)| eq(i, j))
        }
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).map(|w| eq(v, w)).unwrap_or(false))
        }
        _ => a == b,
    }
}

#[test]
fn stars_and_fixedstars_field_scan() {
    let (mut stars_pass, mut fixed_pass) = (0usize, 0usize);
    let mut printed = 0usize;
    for case in cases().iter().filter(|c| c["status"] == 200) {
        let cid = case["id"].as_str().unwrap_or("?");
        let p = &case["request"]["params"];
        let args = serde_json::json!({
            "date": p["date"], "time": p["time"], "zone": p["zone"],
            "lat": p["latitude"], "lon": p["longitude"], "hsys": p["hsys"], "zodiacal": p["zodiacal"],
        });
        let pc = PerChart::new(&args).expect("new");
        let (rows, fixed, _su28) = kinperchart::fixed_stars::build(&pc).expect("build");
        let g = &case["response"]["result"]["chart"];

        // ── stars：逐组比 starId 序列 + 每个三元组元素 ──
        let mine = rows.as_array().cloned().unwrap_or_default();
        let gold = g["stars"].as_array().cloned().unwrap_or_default();
        let mut bad: Vec<String> = Vec::new();
        if mine.len() != gold.len() {
            bad.push(format!("len {} vs {}", mine.len(), gold.len()));
        } else {
            for i in 0..mine.len() {
                let mi = &mine[i];
                let gi = &gold[i];
                if mi["id"] != gi["id"] {
                    bad.push(format!("[{i}] id {} vs {}", mi["id"], gi["id"]));
                    continue;
                }
                let ms = mi["stars"].as_array().cloned().unwrap_or_default();
                let gs = gi["stars"].as_array().cloned().unwrap_or_default();
                if ms.len() != gs.len() {
                    bad.push(format!("[{i}] {} 组数 {} vs {}", mi["id"], ms.len(), gs.len()));
                    continue;
                }
                for k in 0..ms.len() {
                    if !eq(&ms[k], &gs[k]) {
                        bad.push(format!("[{i}] {} 项[{k}] 我={} 金标={}", mi["id"], ms[k], gs[k]));
                    }
                }
            }
        }
        if bad.is_empty() {
            stars_pass += 1;
        } else if printed < 4 {
            println!("STARS FAIL {cid}: {}", bad.into_iter().take(3).collect::<Vec<_>>().join(" | "));
            printed += 1;
        }

        // ── fixedStars：字段级 ──
        let mf = fixed.as_array().cloned().unwrap_or_default();
        let gf = g["fixedStars"].as_array().cloned().unwrap_or_default();
        let mut fset: Vec<String> = Vec::new();
        if mf.len() != gf.len() {
            fset.push(format!("len {} vs {}", mf.len(), gf.len()));
        } else {
            for i in 0..mf.len() {
                for f in ["id", "name", "lon", "lat", "ra", "decl", "sign", "signlon", "mag", "azimuth", "altitudeTrue", "altitudeAppa"] {
                    if !eq(mf[i].get(f).unwrap_or(&Value::Null), gf[i].get(f).unwrap_or(&Value::Null)) {
                        let key = format!("{f}@{}", mf[i]["id"].as_str().unwrap_or("?"));
                        if !fset.iter().any(|x| x.starts_with(f)) {
                            fset.push(key);
                        }
                    }
                }
            }
        }
        if fset.is_empty() {
            fixed_pass += 1;
        } else if printed < 4 {
            println!("FIXED FAIL {cid}: {}", fset.iter().take(6).cloned().collect::<Vec<_>>().join(", "));
        }
    }
    println!("扫描：stars pass={stars_pass}/19；fixedStars pass={fixed_pass}/19");
}
