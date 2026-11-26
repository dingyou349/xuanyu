use serde_json::Value;
use super::mundane_alcabitius_v313_tests::assert_rows;

fn source_cases() -> Value {
    super::geometry_v314_tests::upgraded_fixture("primary-mundane-position-circle", include_str!("../test-data/primary-mundane-position-circle-v313.json"))
}
fn assert_case(name: &str) {
    let fixture = source_cases();
    let case = fixture["cases"].as_array().unwrap().iter().find(|c| c["name"] == name).unwrap();
    let actual = super::compute(&case["params"]).expect(name);
    assert_rows(name, actual["pdlist"].as_array().unwrap(), case["rows"].as_array().unwrap());
}
pub(crate) fn assert_prior_case(name: &str, params: &Value) {
    let fixture:Value=serde_json::from_str(include_str!("../test-data/primary-position-circle-prior-cases-v313.json")).unwrap();
    let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap();
    assert_eq!(params,&case["params"],"{name} exact original request");
    let actual=super::compute(params).unwrap();
    assert_rows(name,actual["pdlist"].as_array().unwrap(),case["rows"].as_array().unwrap());
}
#[test] fn regiomontanus_default_hangzhou() { assert_case("regiomontanus-default-hangzhou"); }
#[test] fn regiomontanus_default_sydney() { assert_case("regiomontanus-default-sydney"); }
#[test] fn campanus_default_hangzhou() { assert_case("campanus-default-hangzhou"); }
#[test] fn campanus_default_sydney() { assert_case("campanus-default-sydney"); }

macro_rules! oracle_cases {
    ($($test:ident => $case:literal),* $(,)?) => { $(#[test] fn $test() { assert_case($case); })* };
}
oracle_cases! {
    regio_sidereal => "regiomontanus-sidereal", campanus_sidereal => "campanus-sidereal",
    regio_future => "regiomontanus-future", campanus_future => "campanus-future",
    regio_bce => "regiomontanus-bce", campanus_bce => "campanus-bce",
    regio_seconds => "regiomontanus-seconds", campanus_seconds => "campanus-seconds",
    regio_conjunction => "regiomontanus-conjunction", campanus_conjunction => "campanus-conjunction",
    regio_direct => "regiomontanus-direct", campanus_direct => "campanus-direct",
    regio_converse => "regiomontanus-converse", campanus_converse => "campanus-converse",
    regio_right => "regiomontanus-right", campanus_right => "campanus-right",
    regio_left => "regiomontanus-left", campanus_left => "campanus-left",
    regio_neo => "regiomontanus-neo", campanus_neo => "campanus-neo",
    regio_classic => "regiomontanus-classic", campanus_classic => "campanus-classic",
    regio_classic_north => "regiomontanus-classic-north", campanus_classic_north => "campanus-classic-north",
    regio_ignore_prom => "regiomontanus-ignore-prom", campanus_ignore_prom => "campanus-ignore-prom",
    regio_ignore_sig => "regiomontanus-ignore-sig", campanus_ignore_sig => "campanus-ignore-sig",
    regio_true_parallax => "regiomontanus-true-parallax", campanus_true_parallax => "campanus-true-parallax",
    regio_extra_cusps => "regiomontanus-extra-cusps", campanus_extra_cusps => "campanus-extra-cusps",
    regio_mirrors_terms => "regiomontanus-mirrors-terms", campanus_mirrors_terms => "campanus-mirrors-terms",
    regio_parallel => "regiomontanus-parallel", campanus_parallel => "campanus-parallel",
    regio_parallel_classic => "regiomontanus-parallel-classic", campanus_parallel_classic => "campanus-parallel-classic",
    regio_rapt => "regiomontanus-rapt", campanus_rapt => "campanus-rapt",
    regio_parallels_options => "regiomontanus-parallels-options", campanus_parallels_options => "campanus-parallels-options",
    regio_parallels_stars => "regiomontanus-parallels-stars", campanus_parallels_stars => "campanus-parallels-stars",
    regio_parallels_cusps => "regiomontanus-parallels-cusps", campanus_parallels_cusps => "campanus-parallels-cusps",
    regio_long => "regiomontanus-long", campanus_long => "campanus-long",
    regio_stars => "regiomontanus-stars", campanus_stars => "campanus-stars",
    regio_lots => "regiomontanus-lots", campanus_lots => "campanus-lots",
    regio_neo_solar_key => "regiomontanus-neo-solar-key", campanus_neo_solar_key => "campanus-neo-solar-key",
    regio_core_method => "regiomontanus-core-method", campanus_core_method => "campanus-core-method",
    regio_topo_method => "regiomontanus-topo-method", campanus_topo_method => "campanus-topo-method",
    regio_legacy_method => "regiomontanus-legacy-method", campanus_legacy_method => "campanus-legacy-method",
    regio_no_conjunction_mirrors => "regiomontanus-no-conjunction-mirrors", campanus_no_conjunction_mirrors => "campanus-no-conjunction-mirrors",
}

#[test]
fn sky_points_and_circles_match_installed_source() {
    let fixture = source_cases();
    for case in fixture["cases"].as_array().unwrap().iter().filter(|c| c.get("points").is_some()) {
        let name = case["name"].as_str().unwrap();
        let actual = crate::astro_primary_sky_geometry::compute(&case["params"]).unwrap();
        let rows:Vec<Value> = actual["rows"].as_array().unwrap().iter().map(|r| serde_json::json!([
            r["arc"],r["prom"],r["sig"],r["cat"],r["date"]
        ])).collect();
        assert_rows(name,&rows,case["rows"].as_array().unwrap());
        let points=actual["points"].as_object().unwrap();
        let expected=case["points"].as_object().unwrap();
        let missing:Vec<_>=expected.keys().filter(|id|!points.contains_key(*id)).collect();
        let extra:Vec<_>=points.keys().filter(|id|!expected.contains_key(*id)).collect();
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
            assert_eq!(circles[id]["type"],want["type"],"{name} circle {id}");
            if want["type"]=="sampled" {
                let (got,want)=(circles[id]["points"].as_array().unwrap(),want["points"].as_array().unwrap());
                assert_eq!(got.len(),want.len(),"{name} {id} segments");
                for (got,want) in got.iter().zip(want) {
                    let (got,want)=(got.as_array().unwrap(),want.as_array().unwrap());
                    assert_eq!(got.len(),want.len(),"{name} {id} sample count");
                    for (got,want) in got.iter().zip(want) {
                        for field in ["lon","lat","ra","decl"] {
                            let (a,b)=(got[field].as_f64().unwrap(),want[field].as_f64().unwrap());
                            assert!((a-b).abs()<1e-5,"{name} {id} {field}: {a} != {b}");
                        }
                    }
                }
            }
        }
    }
}

#[test]
fn selected_event_markers_use_installed_sky_pool() {
    let fixture=source_cases();
    for name in ["regiomontanus-default-hangzhou","campanus-default-hangzhou",
                 "regiomontanus-true-parallax","campanus-true-parallax",
                 "regiomontanus-topo-method","campanus-topo-method",
                 "regiomontanus-legacy-method","campanus-legacy-method"] {
        let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap();
        let row=case["rows"].as_array().unwrap().iter().find(|r|
            r[2]=="N_North Node_0" && case["points"][r[1].as_str().unwrap()].is_object()).unwrap();
        let mut q=case["params"].clone();
        q["eventArc"]=row[0].clone(); q["eventDate"]=row[4].clone();
        q["eventPromittorId"]=row[1].clone(); q["eventSignificatorId"]=row[2].clone();
        q["eventCategory"]=row[3].clone(); q["spherePointIds"]=serde_json::json!([row[1],row[2]]);
        let got=crate::astro_primary_event_chart::compute(&q).unwrap();
        for (id,role) in [(row[1].as_str().unwrap(),"promittor"),(row[2].as_str().unwrap(),"significator")] {
            let marker=got["eventPoints"].as_array().unwrap().iter().find(|p|p["id"]==id && p["role"]==role).unwrap();
            let pool=got["sourcePoints"].as_array().unwrap().iter().find(|p|p["id"]==id).unwrap();
            for field in ["lon","lat","ra","decl","raZ","declZ"] {
                let expected=case["points"][id][field].as_f64().unwrap();
                assert!((marker["natal"][field].as_f64().unwrap()-expected).abs()<1e-7,"{name} {id} selected {field}: got {} expected {expected}", marker["natal"][field]);
                assert!((pool[field].as_f64().unwrap()-expected).abs()<1e-7,"{name} {id} pool {field}");
            }
        }
        let circle=&case["circles"][row[2].as_str().unwrap()];
        if circle["type"]=="sampled" {
            let (got,want)=(got["sampledCircles"].as_array().unwrap(),circle["points"].as_array().unwrap());
            assert_eq!(got.len(),want.len(),"{name} selected circle segments");
            for (got,want) in got.iter().zip(want) {
                let (got,want)=(got.as_array().unwrap(),want.as_array().unwrap());
                assert_eq!(got.len(),want.len(),"{name} selected circle samples");
                for (got,want) in got.iter().zip(want) {
                    for field in ["lon","lat","ra","decl"] {
                        assert!((got[field].as_f64().unwrap()-want[field].as_f64().unwrap()).abs()<1e-5,
                                "{name} selected circle {field}");
                    }
                }
            }
        } else { assert!(got["sampledCircles"].as_array().unwrap().is_empty(),"{name} non-sampled circle"); }
    }
}

#[test]
fn selected_parallel_star_is_an_unavailable_marker_and_unknown_body_is_rejected() {
    let fixture=source_cases();
    for name in ["regiomontanus-parallels-stars","campanus-parallels-stars"] {
        let case=fixture["cases"].as_array().unwrap().iter().find(|c|c["name"]==name).unwrap();
        let row=case["rows"].as_array().unwrap().iter().find(|r|r[1]=="RP_Alphecca_HOR").unwrap();
        let mut q=case["params"].clone();
        q["eventArc"]=row[0].clone(); q["eventPromittorId"]=row[1].clone();
        q["eventSignificatorId"]=row[2].clone(); q["eventCategory"]=row[3].clone();
        q["spherePointIds"]=serde_json::json!([row[1],row[2]]);
        let got=crate::astro_primary_event_chart::compute(&q).unwrap();
        assert_eq!(got["unavailableEventMarkers"][0]["id"],row[1],"{name}");
        assert!(got["eventPoints"].as_array().unwrap().iter().all(|p|p["id"]!=row[1]));
        q["eventPromittorId"]=serde_json::json!("RP_Fabricated_HOR");
        assert!(crate::astro_primary_event_chart::compute(&q).is_err(),"{name} unknown body");
    }
}
