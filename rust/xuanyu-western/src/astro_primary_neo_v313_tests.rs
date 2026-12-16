use serde_json::Value;

fn fixture(name: &str) -> Value {
    let all: Value = serde_json::from_str(include_str!("../test-data/primary-neo-v313.json")).unwrap();
    let original=all["cases"].as_array().unwrap().iter().find(|case|case["name"]==name).unwrap();
    super::geometry_v314_tests::upgraded_case("primary-neo", original).clone()
}

fn assert_case(name: &str) {
    let case=fixture(name);
    let got=super::compute(&case["params"]).expect(name);
    super::mundane_alcabitius_v313_tests::assert_rows(name,got["pdlist"].as_array().unwrap(),
        case["rows"].as_array().unwrap());
}

macro_rules! cases {($($test:ident => $name:literal),+ $(,)?) => {$ (
    #[test] fn $test(){assert_case($name);}
)+};}
cases! {
    neo_default => "neo-default", traditional_control => "traditional-control",
    neo_direct => "neo-direct", neo_converse => "neo-converse", neo_neither => "neo-neither",
    neo_right => "neo-right", neo_left => "neo-left", neo_conjunction => "neo-conjunction",
    neo_extensions => "neo-extensions", neo_axes => "neo-axes", neo_stars => "neo-stars",
    neo_position => "neo-position", neo_sydney => "neo-sydney", neo_southchart => "neo-southchart",
    neo_sidereal => "neo-sidereal", neo_future => "neo-future", neo_bce => "neo-bce",
    neo_long => "neo-long", neo_solar => "neo-solar",
}

#[test]
fn sky_rows_and_points_match_installed_v313() {
    for name in ["neo-default","neo-extensions","neo-position","neo-southchart"] {
        let case=fixture(name);
        let got=crate::astro_primary_sky_geometry::compute(&case["params"]).unwrap();
        let rows:Vec<Value>=got["rows"].as_array().unwrap().iter().map(|r|serde_json::json!([
            r["arc"],r["prom"],r["sig"],r["cat"],r["date"]
        ])).collect();
        super::mundane_alcabitius_v313_tests::assert_rows(name,&rows,case["rows"].as_array().unwrap());
        for (id,point) in case["points"].as_object().unwrap() {
            let actual=&got["points"][id];
            assert!(actual.is_object(),"{name} missing {id}");
            for key in ["lon","lat","ra","decl","raZ","declZ"] {
                let a=actual[key].as_f64().unwrap();let b=point[key].as_f64().unwrap();
                assert!((a-b).abs()<1e-7,"{name} {id} {key}: {a} != {b}");
            }
            assert_eq!(actual["kind"],point["kind"],"{name} {id} kind");
        }
    }
}
