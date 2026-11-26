use serde_json::Value;
use super::mundane_alcabitius_v313_tests::assert_rows;

fn source_cases() -> Value {
    super::geometry_v314_tests::upgraded_fixture("primary-mundane-placidus", include_str!("../test-data/primary-mundane-placidus-v313.json"))
}

fn assert_case(name: &str) {
    let fixture = source_cases();
    let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    let actual = super::compute(&case["params"]).expect(name);
    assert_rows(name, actual["pdlist"].as_array().unwrap(), case["rows"].as_array().unwrap());
}

pub(crate) fn assert_prior_rows(name: &str, params: &Value, actual: &[Value]) {
    let fixture=super::geometry_v314_tests::upgraded_fixture("primary-placidus-prior-cases",include_str!("../test-data/primary-placidus-prior-cases-v313.json"));
    let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    assert_eq!(params, &case["params"], "{name} original request");
    assert_rows(name, actual, case["rows"].as_array().unwrap());
}

pub(crate) fn assert_prior_case(name: &str, params: &Value) {
    let actual = super::compute(params).expect(name);
    assert_prior_rows(name, params, actual["pdlist"].as_array().unwrap());
}

macro_rules! source_case {
    ($name:ident, $case:literal) => { #[test] fn $name() { assert_case($case); } };
}
source_case!(default_hangzhou, "default-hangzhou");
source_case!(default_sydney, "default-sydney");
source_case!(sidereal, "sidereal");
source_case!(future, "future");
source_case!(bce, "bce");
source_case!(conjunction, "conjunction");
source_case!(direct, "direct");
source_case!(converse, "converse");
source_case!(right, "right");
source_case!(left, "left");
source_case!(neo, "neo");
source_case!(neo_direct, "neo-direct");
source_case!(ignore_prom, "ignore-prom");
source_case!(ignore_sig, "ignore-sig");
source_case!(true_parallax, "true-parallax");
source_case!(extra_cusps, "extra-cusps");
source_case!(mirrors_terms, "mirrors-terms");
source_case!(parallels, "parallels");
source_case!(parallel_only, "parallel-only");
source_case!(rapt_only, "rapt-only");
source_case!(parallels_classic, "parallels-classic");
source_case!(parallels_neo, "parallels-neo");
source_case!(parallels_options, "parallels-options");
source_case!(parallels_stars, "parallels-stars");
source_case!(parallels_cusps, "parallels-cusps");
source_case!(parallels_long, "parallels-long");
source_case!(stars, "stars");
source_case!(lots, "lots");
source_case!(neo_solar_key, "neo-solar-key");
source_case!(core_method_placidus, "core-method-placidus");
source_case!(topo_method_placidus, "topo-method-placidus");
source_case!(legacy_method_placidus, "legacy-method-placidus");
source_case!(classic, "classic");

#[test]
fn sky_rows_match_source_table() {
    let fixture = source_cases();
    for name in ["default-hangzhou","true-parallax","core-method-placidus","topo-method-placidus","legacy-method-placidus","stars","lots","extra-cusps","parallels-cusps"] {
        let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
        let actual = crate::astro_primary_sky_geometry::compute(&case["params"]).unwrap();
        let rows: Vec<Value> = actual["rows"].as_array().unwrap().iter().map(|r| serde_json::json!([
            r["arc"], r["prom"], r["sig"], r["cat"], r["date"]
        ])).collect();
        assert_rows(name, &rows, case["rows"].as_array().unwrap());
        let points = actual["points"].as_object().unwrap();
        let expected = case["points"].as_object().unwrap();
        let missing:Vec<_> = expected.keys().filter(|id| !points.contains_key(*id)).collect();
        let extra:Vec<_> = points.keys().filter(|id| !expected.contains_key(*id)).collect();
        assert_eq!(points.len(),expected.len(),"{name} points missing {missing:?} extra {extra:?}");
        for (id,want) in expected {
            let got=&points[id];
            assert_eq!(got["kind"],want["kind"],"{name} {id} kind");
            for field in ["lon","lat","ra","decl","raZ","declZ"] {
                let (a,b)=(got[field].as_f64().unwrap(),want[field].as_f64().unwrap());
                assert!((a-b).abs()<1e-7,"{name} {id} {field}: {a} != {b}");
            }
        }
        let circles=actual["circles"].as_object().unwrap();
        let expected=case["circles"].as_object().unwrap();
        assert_eq!(circles.len(),expected.len(),"{name} circle count");
        for (id,want) in expected {
            let got=&circles[id];
            assert_eq!(got["type"],want["type"],"{name} circle {id}");
            if want["type"]=="sampled" {
                let (a,b)=(got["points"].as_array().unwrap(),want["points"].as_array().unwrap());
                assert_eq!(a.len(),b.len(),"{name} circle {id} segments");
                for (a,b) in a.iter().zip(b) {
                    let (a,b)=(a.as_array().unwrap(),b.as_array().unwrap());
                    assert_eq!(a.len(),b.len(),"{name} circle {id} sample count");
                    for (a,b) in a.iter().zip(b) {
                        for field in ["ra","decl","lon","lat"] {
                            assert!((a[field].as_f64().unwrap()-b[field].as_f64().unwrap()).abs()<1e-5,
                                    "{name} circle {id} {field}");
                        }
                    }
                }
            }
        }
    }
}

#[test]
fn selected_parallel_star_and_cusp_are_unavailable_markers_not_fabricated_dots() {
    let fixture = source_cases();
    for (name, id) in [("parallels-stars", "RP_Alphecca_HOR"), ("parallels-cusps", "RP_Cusp11_HOR")] {
        let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
        let row = case["rows"].as_array().unwrap().iter().find(|r| r[1] == id).unwrap();
        let mut q = case["params"].clone();
        q["eventArc"] = row[0].clone();
        q["eventPromittorId"] = row[1].clone();
        q["eventSignificatorId"] = row[2].clone();
        q["eventCategory"] = row[3].clone();
        q["spherePointIds"] = serde_json::json!([row[1], row[2]]);
        let result = crate::astro_primary_event_chart::compute(&q).unwrap();
        let missing = result["unavailableEventMarkers"].as_array().unwrap();
        assert_eq!(missing.len(), 1, "{name}");
        assert_eq!(missing[0]["id"], row[1], "{name}");
        assert!(result["eventPoints"].as_array().unwrap().iter().all(|p| p["id"] != row[1]));
        assert!(result["unavailableSourcePointIds"].as_array().unwrap().contains(&row[1]));
    }
}

#[test]
fn selected_event_uses_source_sky_points_and_circle() {
    let fixture=source_cases();
    for name in ["default-hangzhou","true-parallax","core-method-placidus"] {
        let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap();
        let row=case["rows"].as_array().unwrap().iter().find(|r|
            r[2]=="N_North Node_0" && case["points"][r[1].as_str().unwrap()].is_object()).unwrap();
        let mut q=case["params"].clone();
        q["eventArc"]=row[0].clone();
        q["eventDate"]=row[4].clone();
        q["eventPromittorId"]=row[1].clone();
        q["eventSignificatorId"]=row[2].clone();
        q["eventCategory"]=row[3].clone();
        q["spherePointIds"]=serde_json::json!([row[1],row[2]]);
        let got=crate::astro_primary_event_chart::compute(&q).unwrap();
        for (id,role) in [(row[1].as_str().unwrap(),"promittor"),(row[2].as_str().unwrap(),"significator")] {
            let want=&case["points"][id];
            let marker=got["eventPoints"].as_array().unwrap().iter().find(|m|m["id"]==id && m["role"]==role).unwrap();
            let pool=got["sourcePoints"].as_array().unwrap().iter().find(|m|m["id"]==id).unwrap();
            for field in ["lon","lat","ra","decl","raZ","declZ"] {
                let expected=want[field].as_f64().unwrap();
                assert!((marker["natal"][field].as_f64().unwrap()-expected).abs()<1e-7,
                    "{name} {id} selected {field}");
                assert!((pool[field].as_f64().unwrap()-expected).abs()<1e-7,
                    "{name} {id} pool {field}");
            }
        }
        let want=case["circles"][row[2].as_str().unwrap()]["points"].as_array().unwrap();
        let actual=got["sampledCircles"].as_array().unwrap();
        assert_eq!(actual.len(),want.len(),"{name} segments");
        for (a,b) in actual.iter().zip(want) {
            assert_eq!(a.as_array().unwrap().len(),b.as_array().unwrap().len(),"{name} samples");
            for (a,b) in a.as_array().unwrap().iter().zip(b.as_array().unwrap()) {
                for field in ["ra","decl","lon","lat"] {
                    assert!((a[field].as_f64().unwrap()-b[field].as_f64().unwrap()).abs()<1e-5,
                        "{name} circle {field}");
                }
            }
        }
    }
}
