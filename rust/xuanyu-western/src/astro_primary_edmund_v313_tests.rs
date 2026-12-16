use serde_json::Value;

fn case(name:&str)->Value {
    let data:Value=serde_json::from_str(include_str!("../test-data/primary-edmund-v313.json")).unwrap();
    let original = data["cases"].as_array().unwrap().iter().find(|item|item["name"]==name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-edmund", original).clone()
}
fn assert_case(name:&str) {
    let c=case(name);
    let result=super::compute(&c["params"]).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name,result["pdlist"].as_array().unwrap(),c["rows"].as_array().unwrap());
}
pub(super) fn assert_prior_case(name:&str, params:&Value) {
    let c = case(name);
    assert_eq!(&c["params"], params, "fixture request changed");
    let result = super::compute(params).unwrap();
    super::mundane_alcabitius_v313_tests::assert_rows(name, result["pdlist"].as_array().unwrap(), c["rows"].as_array().unwrap());
}
macro_rules! cases {($($test:ident=>$name:literal),+ $(,)?)=>{$(
    #[test] fn $test(){assert_case($name);}
)+};}
cases! {
    default=>"default",neo=>"neo",direct=>"direct",converse=>"converse",neither=>"neither",
    right=>"right",left=>"left",classic=>"classic",classic_left=>"classic-left",
    only_conjunction=>"only-conjunction",no_conjunction=>"no-conjunction",extensions=>"extensions",
    stars_lots=>"stars-lots",stars_left=>"stars-left",point_options=>"point-options",long=>"long",
    ignore_sig=>"ignore-sig",ignore_prom=>"ignore-prom",lunar_parallax=>"lunar-parallax",
    true_position=>"true-position",classic_left_options=>"classic-left-options",
    sydney=>"sydney",sidereal=>"sidereal",future=>"future",bce=>"bce",solar=>"solar",
    matrix_only_conjunction=>"matrix-only-conjunction",matrix_nonconjunction=>"matrix-nonconjunction",
    prior_southern_future=>"prior-southern-future",
}

#[test]
fn sky_rows_and_points_match_installed_version() {
    for name in ["default", "classic", "left", "extensions", "point-options", "sydney", "stars-lots"] {
        let c = case(name);
        let result = crate::astro_primary_sky_geometry::compute(&c["params"]).unwrap();
        let rows: Vec<Value> = result["rows"].as_array().unwrap().iter()
            .map(|r| serde_json::json!([r["arc"], r["prom"], r["sig"], r["cat"], r["date"]])).collect();
        super::mundane_alcabitius_v313_tests::assert_rows(name, &rows, c["rows"].as_array().unwrap());
        assert_eq!(result["points"].as_object().unwrap().keys().collect::<Vec<_>>(),
            c["points"].as_object().unwrap().keys().collect::<Vec<_>>(), "{name} sky point roster");
        assert_eq!(result["circles"].as_object().unwrap().keys().collect::<Vec<_>>(),
            c["circles"].as_object().unwrap().keys().collect::<Vec<_>>(), "{name} sky circle roster");
        for (id, circle) in c["circles"].as_object().unwrap() {
            assert_eq!(result["circles"][id]["type"], circle["type"], "{name} {id} sky circle type");
        }
        for key in ["armc", "phi", "eps", "epsMean", "jd"] {
            let a = result["frame"][key].as_f64().unwrap();
            let b = c["frame"][key].as_f64().unwrap();
            assert!((a-b).abs() < 1e-7, "{name} sky frame {key}: {a} != {b}");
        }
        for (id, point) in c["points"].as_object().unwrap() {
            let actual = &result["points"][id];
            assert!(actual.is_object(), "{name} missing {id}");
            for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
                let a = actual[key].as_f64().unwrap();
                let b = point[key].as_f64().unwrap();
                assert!((a-b).abs() < 1e-7, "{name} {id} {key}: {a} != {b}");
            }
            assert_eq!(actual["kind"], point["kind"], "{name} {id} kind");
        }
    }
}

#[test]
fn selected_events_use_installed_sky_points() {
    for name in ["default", "classic", "left", "extensions", "point-options", "sydney", "stars-lots"] {
        let c = case(name);
        let mut checked = 0;
        for kind in ["Moon", "Asc", "Mars", "Cusp", "Regulus"] {
            let Some(row) = c["rows"].as_array().unwrap().iter().find(|r|
                (r[1].as_str().unwrap().contains(kind) || r[2].as_str().unwrap().contains(kind))
                && c["points"][r[1].as_str().unwrap()].is_object()
                && c["points"][r[2].as_str().unwrap()].is_object()) else { continue };
            checked += 1;
            let mut q = c["params"].clone();
            q["eventArc"] = row[0].clone();
            q["eventPromittorId"] = row[1].clone();
            q["eventSignificatorId"] = row[2].clone();
            q["eventCategory"] = row[3].clone();
            q["spherePointIds"] = serde_json::json!([row[1], row[2]]);
            let output = crate::astro_primary_event_chart::compute(&q).unwrap();
            for id in [row[1].as_str().unwrap(), row[2].as_str().unwrap()] {
                let expected = &c["points"][id];
                let marker = output["eventPoints"].as_array().unwrap().iter().find(|p| p["id"] == id).unwrap();
                let source = output["sourcePoints"].as_array().unwrap().iter().find(|p| p["id"] == id).unwrap();
                for key in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
                    let want = expected[key].as_f64().unwrap();
                    let actual = marker["natal"][key].as_f64().unwrap();
                    let copied = source[key].as_f64().unwrap();
                    assert!((actual-want).abs() < 1e-7, "{name} event {id} {key}: {actual} != {want}");
                    assert!((copied-want).abs() < 1e-7, "{name} source {id} {key}: {copied} != {want}");
                }
            }
        }
        assert!(checked >= 2, "{name} has too few suitable events");
    }
}
