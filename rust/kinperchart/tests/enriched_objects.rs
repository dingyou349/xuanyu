//! `enriched_objects()` 对 **astrology 金标 19 例**验证 12 个富化键 + `su`/`mansion`/antiscia。
//!
//! 金标 `chart.objects[*]` 是 Python `setupPlanets` 富化后的形状（≈47 键）；本 crate 的
//! `enriched_objects()` 目标为 33 键，故此处只逐字段比对本函数负责的 15 个键：
//! `outOfBounds/oobDelta/degreeGender/degreeQuality/specialDegree/monomoiria/ninthPart/
//!  darijan/stationState/meanSpeed/aboveHorizon/hayyiz/su/mansion/antisciaPoint(+cantisciaPoint)`。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use kinperchart::PerChart;
use serde_json::Value;

fn golden_cases(kind: &str) -> Vec<Value> {
    current_source_goldens::load(kind)["cases"].as_array().expect("cases").clone()
}

fn same(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => {
            let (fx, fy) = (x.as_f64().unwrap_or(f64::NAN), y.as_f64().unwrap_or(f64::NAN));
            (fx - fy).abs() < 1e-9
        }
        (Value::Array(x), Value::Array(y)) => x.len() == y.len() && x.iter().zip(y.iter()).all(|(i, j)| same(i, j)),
        (Value::Object(x), Value::Object(y)) => {
            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).map(|w| same(v, w)).unwrap_or(false))
        }
        _ => a == b,
    }
}

const CHECKED: [&str; 15] = [
    "outOfBounds", "oobDelta", "degreeGender", "degreeQuality", "specialDegree", "monomoiria",
    "ninthPart", "darijan", "stationState", "meanSpeed", "aboveHorizon", "hayyiz", "su", "mansion",
    "antisciaPoint",
];

#[test]
fn hidden_sun_preserves_the_real_mercury_phase() {
    use xuanyu_ephe::{with_reference_ephemeris_request, ReferenceEphemerisPolicy};
    use serde_json::json;
    let params = json!({"date":"2000/01/01","time":"12:34:57","zone":"+08:00",
        "lat":"26n04","lon":"119e19","hsys":3,"needpars":false});
    for policy in [ReferenceEphemerisPolicy::Fresh, ReferenceEphemerisPolicy::Fast] {
        let phase = |hidden: bool| with_reference_ephemeris_request(policy, || {
            let mut request = params.clone();
            request["objlists"] = if hidden { json!(["Mercury"]) } else { json!(["Mercury","Sun"]) };
            let chart = PerChart::new(&request)?;
            let objects = kinperchart::enrich_all::enriched_objects(&chart)?;
            let values = objects.as_array().unwrap();
            assert_eq!(values.iter().any(|o| o["id"] == "Sun"), !hidden);
            let mercury = values.iter().find(|o| o["id"] == "Mercury").unwrap();
            Ok(json!({"phase":mercury["phase"],"phasisElong":mercury["phasisElong"],
                "phasisEvent":mercury["phasisEvent"]}))
        }).unwrap();
        assert_eq!(phase(true), phase(false), "hidden Sun must remain a calculation input");
    }
}

/// 校验 A（公式）：用**金标对象自身**的 lon/sign/signlon 反喂本 crate 的 Python 表实现，
/// 逐字段比金标 → 隔离「公式/表」是否正确（与 base 盘的星历 drift 无关）。
#[test]
fn python_tables_reproduce_golden_fields() {
    let cases = golden_cases("astrology");
    let mut n = 0usize;
    for case in cases.iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let golden = case["response"]["result"]["chart"]["objects"].as_array().unwrap();
        for g in golden {
            let gid = g["id"].as_str().unwrap_or("?");
            // BaZi.genLifeMasterDeg (called by ChartController) copies a DTO and changes
            // its position without recomputing its inherited mansion. It is
            // outside the Python formula contract; full contract replay still
            // checks that DTO. See chart_obj_26_keys_match_golden as well.
            if gid == "LifeMasterDeg74" {
                assert_eq!(g["type"],"GenericCN");
                continue;
            }
            let Some(lon) = g["lon"].as_f64() else { continue };
            let Some(sign) = g["sign"].as_str() else { continue };
            let signlon = g["signlon"].as_f64().unwrap_or(0.0);
            // 角点：Python 角度序列化器（su/mansion/antiscia/burning way）
            // 金标对象是构造期快照 ⇒ 燃烧之路只按当前黄经判（`serialize_angles` 同口径）。
            let ser = kinperchart::chinese::serialize_angle(g, None, kinperchart::chinese::ViaCombusta::default());
            for key in ["su", "mansion", "antisciaPoint", "cantisciaPoint"] {
                if g.get(key).is_some() {
                    assert!(same(&ser[key], &g[key]), "{id}/{gid}: angle {key}\n  实际={}\n  金标={}", ser[key], g[key]);
                }
            }
            // 行星：12 个富化键里与「本函数公式」相关的部分 + su/mansion/antiscia
            // 注：金标里非 Planet 对象（角点/中点/阿拉伯点）的 mansion/su 由 Python 在不同阶段写入，
            // 未必等于「由其最终 lon 直接查表」；这些对象由下方 Test B（端到端）覆盖。
            if g["type"].as_str() != Some("Planet") {
                n += 1;
                continue;
            }
            for (key, mine) in [
                ("su", ser_value_su(sign, signlon)),
                ("mansion", kinperchart::chinese::mansion_of(lon)),
                ("antisciaPoint", kinperchart::chinese::antiscia_point(lon)),
                ("degreeGender", json_opt(kinperchart::enriched::degree_gender(sign, signlon))),
                ("degreeQuality", json_opt(kinperchart::enriched::degree_quality(sign, signlon))),
                ("specialDegree", kinperchart::enriched::special_degree(sign, signlon)),
                ("monomoiria", json_opt(kinperchart::enriched::monomoiria_ruler(lon))),
                ("ninthPart", json_opt(kinperchart::enriched::ninth_part_sign(lon))),
                ("darijan", json_opt(kinperchart::enriched::darijan_ruler(sign, signlon))),
                ("meanSpeed", json_num(kinperchart::enriched::mean_speed(gid))),
            ] {
                if g.get(key).is_some() {
                    assert!(same(&mine, &g[key]), "{id}/{gid}: {key}\n  实际={mine}\n  金标={}", g[key]);
                }
            }
            n += 1;
        }
    }
    println!("astrology: Python 表/公式复现金标字段 × {n} 个星体全部一致");
    assert!(n > 100);
}

fn ser_value_su(sign: &str, signlon: f64) -> Value {
    match kinperchart::chinese::su_of(sign, signlon) {
        Some(su) => json_str(su),
        None => Value::Null,
    }
}
fn json_str(s: &str) -> Value {
    Value::String(s.to_string())
}
fn json_opt(v: Option<&'static str>) -> Value {
    match v {
        Some(s) => Value::String(s.to_string()),
        None => Value::Null,
    }
}
fn json_num(v: Option<f64>) -> Value {
    match v {
        Some(x) => serde_json::json!(x),
        None => Value::Null,
    }
}

/// 校验 B（值）：原有本命样本及南半球选项均重新从 3.14 参考端采集。
#[test]
fn enriched_objects_match_v314_source_cases() {
    let fixture:Value=serde_json::from_str(include_str!("../test-data/enriched-objects-v314.json")).unwrap();
    let cases=fixture["cases"].as_array().unwrap();
    let mut checked = 0usize;
    let mut differences=Vec::new();
    for case in cases {
        let id = case["name"].as_str().unwrap_or("?");
        let pc = PerChart::new(&case["params"]).unwrap_or_else(|e| panic!("{id}: {e}"));
        let mine = pc.enriched_objects().expect("enriched_objects");
        let mine_arr = mine.as_array().unwrap();
        let golden = case["objects"].as_array().unwrap();
        for g in golden {
            let gid = g["id"].as_str().unwrap_or("?");
            let Some(m) = mine_arr.iter().find(|o| o["id"].as_str() == Some(gid)) else {
                differences.push(format!("{id}/{gid}: missing")); continue;
            };
            for key in CHECKED {
                if g.get(key).is_none() {
                    continue;
                }
                let got = m.get(key).unwrap_or(&Value::Null);
                if !same(got, &g[key]) {differences.push(format!("{id}/{gid}/{key}: {got} != {}",g[key]));}
            }
            checked += 1;
        }
    }
    assert!(differences.is_empty(),"{} differences; first 30: {}",differences.len(),differences.iter().take(30).cloned().collect::<Vec<_>>().join("; "));
    println!("3.14: enriched_objects 15 键 × {checked} 个星体逐字段一致");
    assert!(checked > 50);
}
