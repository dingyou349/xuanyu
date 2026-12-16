//! `enriched_objects()` 按类别给键的金标验收（profection + solararc）：
//! 1) **键集合**逐对象相等；2) 非旋转基线键（富化键）**值**逐字段相等。
//!
//! 说明：金标 objects 的 `lon/sign/...` 是**旋转后**的值，而富化键在 Python 里于旋转前算好，
//! 因此只比键集合 + 富化键值（旋转不改变它们）。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use current_source_goldens::{golden_cases, request_args_of as args_of, same};
use kinperchart::PerChart;

/// 旋转不改变的键（富化阶段产物）——只比这些的值。
const ENRICH_KEYS: [&str; 24] = [
    "oobMode", "wholeSignHouse", "joy", "joyHouse", "ofSect", "feral", "apogeeDir", "numberTrend",
    "lightTrend", "ruleHouses", "exaltHouse", "score", "dignities", "selfDignity", "isPeregrining",
    "governSign", "governPlanets", "isVOC", "moonPhase", "phase", "phasisElong", "phasisEvent",
    "isViaCombust", "su",
];

fn check_kind(kind: &str) {
    let cases = golden_cases(kind);
    let mut checked = 0usize;
    for case in cases.iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).unwrap_or_else(|e| panic!("{id}: new {e}"));
        let mine = pc.enriched_objects().expect("enriched_objects");
        let mine_arr = mine.as_array().expect("array");
        let golden = case["response"]["result"]["chart"]["objects"].as_array().expect("golden objects");
        for g in golden {
            let gid = g["id"].as_str().unwrap_or("?");
            let Some(m) = mine_arr.iter().find(|o| o["id"].as_str() == Some(gid)) else {
                continue;
            };
            // 1) 键集合相等
            let mut gk: Vec<&String> = g.as_object().expect("obj").keys().collect();
            // `sunPos` 是 `getAspects` 的**副作用**（`perchart.py:2344 _assignSunPos`）：本命对象侧有，
            // 而金标 profection/solararc 的 `chart.objects` 是**旋转前复制**的副本 → 无 sunPos；
            // 故与旋转副本比对时排除该键（其存在性由本命侧单独验证）。
            let mut mk: Vec<&String> = m
                .as_object()
                .expect("obj")
                .keys()
                .filter(|k| k.as_str() != "sunPos")
                .collect();
            gk.sort();
            mk.sort();
            assert_eq!(mk, gk, "{kind}/{id}/{gid}: 键集合不一致");
            // 2) 富化键值相等
            for key in ENRICH_KEYS {
                if g.get(key).is_none() {
                    continue;
                }
                assert!(
                    same(&m[key], &g[key]),
                    "{kind}/{id}/{gid}: {key} 与金标不一致\n  实际={}\n  金标={}",
                    m[key],
                    g[key]
                );
            }
            checked += 1;
        }
    }
    println!("{kind}: enriched_objects 键集合 + 富化键值 × {checked} 个星体全部一致");
    assert!(checked > 20);
}

#[test]
fn enriched_objects_match_profection_golden() {
    check_kind("profection");
}

#[test]
fn enriched_objects_match_solararc_golden() {
    check_kind("solararc");
}
