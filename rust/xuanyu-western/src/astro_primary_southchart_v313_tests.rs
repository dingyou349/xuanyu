use serde_json::Value;

fn fixture(name: &str) -> Value {
    let data: Value = serde_json::from_str(include_str!("../test-data/primary-southchart-v314.json")).unwrap();
    let mut case = data["cases"].as_array().unwrap().iter().find(|case| case["name"] == name).unwrap().clone();
    super::geometry_v314_tests::apply_current_aspect_order(&mut case);
    case
}

fn assert_case(name: &str) {
    let case = fixture(name);
    let got = super::compute(&case["params"]).expect(name);
    super::mundane_alcabitius_v313_tests::assert_rows(name,
        got["pdlist"].as_array().unwrap(), case["rows"].as_array().unwrap());
}

macro_rules! cases {
    ($($test:ident => $name:literal),+ $(,)?) => {$ (
        #[test]
        fn $test() { assert_case($name); }
    )+};
}

cases! {
    zodiac_default => "zodiac-default",
    zodiac_future => "zodiac-future",
    zodiac_north_control => "zodiac-north-control",
    zodiac_sidereal => "zodiac-sidereal",
    zodiac_right => "zodiac-right",
    zodiac_extra => "zodiac-extra",
    zodiac_topo_moon => "zodiac-topo-moon",
    zodiac_topo_parallax => "zodiac-topo-parallax",
    zodiac_true => "zodiac-true",
    zodiac_parallax => "zodiac-parallax",
    zodiac_ignore => "zodiac-ignore",
    zodiac_true_extra => "zodiac-true-extra",
    zodiac_north_true_parallax => "zodiac-north-true-parallax",
    zodiac_north_sidereal_axes => "zodiac-north-sidereal-axes",
    zodiac_true_parallax => "zodiac-true-parallax",
    mundane_alcabitius => "mundane-alcabitius",
    mundane_alcabitius_future => "mundane-alcabitius-future",
    mundane_placidus => "mundane-placidus",
    mundane_regio => "mundane-regio",
    mundane_meridian => "mundane-meridian",
    bounds_south => "bounds-south",
    bounds_plain => "bounds-north-reading-off",
    terms_south_forward => "terms-south-forward",
    terms_south_reverse => "terms-south-reverse",
    terms_plain_forward => "terms-plain-forward",
    terms_plain_reverse => "terms-plain-reverse",
    south_placidus => "south-zodiac-placidus",
    south_regiomontanus => "south-zodiac-regiomontanus",
    south_campanus => "south-zodiac-campanus",
    south_topocentric => "south-zodiac-topocentric",
    south_morinus => "south-zodiac-morinus",
    south_horizontal => "south-zodiac-horizontal",
    south_koch => "south-zodiac-koch",
    south_under_pole => "south-zodiac-placidus_under_pole",
    south_zodiacal => "south-zodiac-zodiacal",
    south_ra_direct => "south-zodiac-ra_direct",
}

fn assert_sky(name:&str) {
    let case=fixture(name);
    let got=crate::astro_primary_sky_geometry::compute(&case["params"]).unwrap();
    assert_eq!(got["labelTurn"].as_f64().unwrap_or(0.0),case["labelTurn"].as_f64().unwrap(),"{name} labelTurn");
    let expected=case["points"].as_object().unwrap();
    let actual=got["points"].as_object().unwrap();
    assert_eq!(actual.keys().collect::<Vec<_>>(),expected.keys().collect::<Vec<_>>(),"{name} point roster");
    for (id,point) in expected {
        assert_eq!(actual[id]["kind"],point["kind"],"{name} {id} kind");
        for key in ["lon","lat","ra","decl","raZ","declZ"] {
            let a=actual[id][key].as_f64().unwrap();
            let b=point[key].as_f64().unwrap();
            assert!((a-b).abs()<1e-7,"{name} {id} {key}: {a} != {b}");
        }
    }
}
macro_rules! skies {($($test:ident=>$name:literal),+ $(,)?)=>{$(#[test] fn $test(){assert_sky($name);})+};}
skies! {
    sky_terms_forward=>"terms-south-forward", sky_terms_reverse=>"terms-south-reverse",
    sky_south_placidus=>"south-zodiac-placidus", sky_south_regio=>"south-zodiac-regiomontanus",
    sky_south_campanus=>"south-zodiac-campanus", sky_south_topocentric=>"south-zodiac-topocentric",
    sky_south_morinus=>"south-zodiac-morinus", sky_south_horizontal=>"south-zodiac-horizontal",
    sky_south_koch=>"south-zodiac-koch", sky_south_under_pole=>"south-zodiac-placidus_under_pole",
    sky_south_zodiacal=>"south-zodiac-zodiacal", sky_south_ra_direct=>"south-zodiac-ra_direct",
}

#[test]
fn zodiac_sky_points_match_v314() {
    for name in ["zodiac-default", "zodiac-extra", "zodiac-sidereal", "zodiac-topo-moon",
                 "zodiac-true-parallax", "zodiac-ignore", "zodiac-north-true-parallax", "zodiac-north-sidereal-axes",
                 "mundane-alcabitius", "mundane-placidus", "mundane-regio", "mundane-meridian"] {
        let case = fixture(name);
        let got = crate::astro_primary_sky_geometry::compute(&case["params"]).unwrap();
        assert_eq!(got["labelTurn"].as_f64().unwrap_or(0.0), case["labelTurn"].as_f64().unwrap(), "{name} labelTurn");
        for (id, point) in case["points"].as_object().unwrap() {
            let actual = &got["points"][id];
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
    for name in ["zodiac-default", "zodiac-extra", "zodiac-topo-moon", "zodiac-true-parallax",
                 "zodiac-ignore", "zodiac-north-true-parallax", "mundane-alcabitius", "mundane-regio"] {
        let case = fixture(name);
        let rows = case["rows"].as_array().unwrap();
        let mut checked = 0;
        for kind in ["Moon", "Asc", "Mars"] {
            let Some(row) = rows.iter().find(|r| (r[1].as_str().unwrap().contains(kind) || r[2].as_str().unwrap().contains(kind))
                && case["points"][r[1].as_str().unwrap()].is_object()
                && case["points"][r[2].as_str().unwrap()].is_object()) else { continue };
            checked += 1;
            let mut q = case["params"].clone();
            q["eventArc"] = row[0].clone();
            q["eventPromittorId"] = row[1].clone();
            q["eventSignificatorId"] = row[2].clone();
            q["eventCategory"] = row[3].clone();
            q["spherePointIds"] = serde_json::json!([row[1], row[2]]);
            let output = crate::astro_primary_event_chart::compute(&q).unwrap();
            for id in [row[1].as_str().unwrap(), row[2].as_str().unwrap()] {
                let expected = &case["points"][id];
                let marker = output["eventPoints"].as_array().unwrap().iter().find(|p|p["id"] == id).unwrap();
                let source = output["sourcePoints"].as_array().unwrap().iter().find(|p|p["id"] == id).unwrap();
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
