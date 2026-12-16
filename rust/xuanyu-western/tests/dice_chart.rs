//! Integration coverage for the `/predict/dice` relocation chart.
//!
//! These tests exercise the public `dice_chart::compute` entry point against
//! real Swiss Ephemeris positions. The partner-selection assertions
//! independently re-implement the source `getAspects()` orb rule instead of
//! reading the module's own grouped table.

use serde_json::{json, Value};

const SIGNS: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
    "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
const TARGETS: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
    "Pluto",
];
const ANGLES: [&str; 4] = ["Asc", "MC", "Desc", "IC"];
const HOUSES: [&str; 12] = [
    "House1", "House2", "House3", "House4", "House5", "House6",
    "House7", "House8", "House9", "House10", "House11", "House12",
];

fn base() -> Value {
    json!({
        "date": "1990-01-01",
        "time": "12:00:00",
        "zone": "+08:00",
        "lat": "31n14",
        "lon": "121e28",
        "hsys": 0,
        "zodiacal": 0,
        "planet": "Sun",
        "sign": "Gemini",
        "house": 4,
    })
}

#[test]
fn dice_retains_selected_house_system_and_source_visible_objects() {
    // 3.13 /predict/dice, verified against a Placidus node cast. The clone's
    // `hid` argument does not override the original request's `hsys`.
    let params = json!({"date":"2026-11-03", "time":"23:50:00", "zone":"+08:00",
        "lat":"30n00", "lon":"120e00", "hsys":1, "zodiacal":0, "ad":1,
        "planet":"South Node", "sign":"Aquarius", "house":6});
    let response = xuanyu_western::dice_chart::compute(&params).unwrap();
    // AstroWheel reads the sky chart's nested sect for its day/night display.
    assert_eq!(response["chart"]["chart"]["isDiurnal"], json!(false));
    assert_eq!(response["chart"]["chart"]["isDiurnal"], response["chart"]["isDiurnal"]);
    let dice = &response["diceChart"]["chart"];
    let house1 = dice["houses"].as_array().unwrap().iter().find(|h| h["id"] == "House1").unwrap();
    assert!((house1["lon"].as_f64().unwrap() - 137.28401835910046).abs() < 1e-8);
    assert!((house1["size"].as_f64().unwrap() - 28.190615037589964).abs() < 1e-8);
    let mut ids: Vec<&str> = dice["objects"].as_array().unwrap().iter().map(|o| o["id"].as_str().unwrap()).collect();
    ids.sort();
    assert_eq!(ids, ["Asc", "Desc", "IC", "MC", "MoonSun", "South Node"]);
}

#[test]
fn dice_virtual_points_option_includes_reference_partners() {
    let params = json!({"date":"2026-11-03", "time":"23:50:00", "zone":"+08:00",
        "lat":"30n00", "lon":"120e00", "hsys":1, "zodiacal":0, "ad":1,
        "planet":"South Node", "sign":"Aquarius", "house":6, "virtualPointReceiveAsp":true});
    let response = xuanyu_western::dice_chart::compute(&params).unwrap();
    let mut ids: Vec<&str> = response["diceChart"]["chart"]["objects"].as_array().unwrap().iter()
        .map(|o| o["id"].as_str().unwrap()).collect();
    ids.sort();
    assert_eq!(ids, ["Asc", "Desc", "IC", "Jupiter", "JupiterVenus", "MC", "Mars", "Moon", "MoonSun", "South Node", "Venus", "Vesta"]);
}

#[test]
fn dice_advanced_settings_match_reference() {
    // Values sampled from the installed 3.13 /predict/dice endpoint at the
    // same instant and coordinates, including options that affect the clone.
    let base = json!({"date":"2026-11-03", "time":"23:50:00", "zone":"+08:00",
        "lat":"30n00", "lon":"120e00", "hsys":1, "zodiacal":0, "ad":1,
        "planet":"South Node", "sign":"Aquarius", "house":6});
    let mut params = base.clone();
    params["westNodeType"] = json!("true");
    let result = xuanyu_western::dice_chart::compute(&params).unwrap();
    assert!((obj(&result["diceChart"], "South Node")["lon"].as_f64().unwrap() - 326.932690748149).abs() < 1e-8);

    params = base.clone();
    params["planet"] = json!("Moon"); params["sign"] = json!("Cancer"); params["house"] = json!(2);
    params["topocentricMoon"] = json!(1);
    let result = xuanyu_western::dice_chart::compute(&params).unwrap();
    // Reference re-applies the topocentric Moon during the clone's reinit.
    assert!((obj(&result["diceChart"], "Moon")["lon"].as_f64().unwrap() - 155.038243560571).abs() < 1e-8);

    params = base.clone();
    params["planet"] = json!("Moon"); params["sign"] = json!("Cancer"); params["house"] = json!(2);
    params["orbSystem"] = json!("byAspect"); params["luminaryOrbBonus"] = json!(20);
    let result = xuanyu_western::dice_chart::compute(&params).unwrap();
    let mut ids: Vec<&str> = result["diceChart"]["chart"]["objects"].as_array().unwrap().iter()
        .filter_map(|o| o["id"].as_str()).collect();
    ids.sort();
    assert_eq!(ids, ["Asc", "Desc", "IC", "MC", "Moon", "MoonSun", "Uranus"]);

    params = base;
    params["planet"] = json!("Sun"); params["sign"] = json!("Gemini"); params["house"] = json!(4);
    params["sectBuffer"] = json!("apparent");
    let result = xuanyu_western::dice_chart::compute(&params).unwrap();
    assert_eq!(result["diceChart"]["chart"]["isDiurnal"], json!(false));
}

fn obj<'a>(chart: &'a Value, id: &str) -> &'a Value {
    chart["chart"]["objects"]
        .as_array()
        .unwrap()
        .iter()
        .find(|object| object["id"].as_str() == Some(id))
        .unwrap_or_else(|| panic!("missing {id}"))
}

fn optional_obj<'a>(chart: &'a Value, id: &str) -> Option<&'a Value> {
    chart["chart"]["objects"]
        .as_array()?
        .iter()
        .find(|object| object["id"].as_str() == Some(id))
}

fn orb(id: &str) -> f64 {
    match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" | "Mars" => 8.0,
        "Jupiter" | "Saturn" => 9.0,
        "Uranus" | "Neptune" | "Pluto" | "Chiron" => 5.0,
        "North Node" | "South Node" => 12.0,
        _ => 0.0,
    }
}

fn closest(from: f64, to: f64) -> f64 {
    let value = (to - from).rem_euclid(360.0);
    if value > 180.0 { value - 360.0 } else { value }
}

/// Source `getAspects()` membership from the *natal* longitudes/speeds:
/// first matching aspect in `[0,60,90,120,180,45]`, then `getRole(planet).inOrb`
/// (= aspect orb within the rolled planet's own orb).
fn source_aspect(planet: &Value, other: &Value) -> bool {
    let planet_id = planet["id"].as_str().unwrap();
    let planet_speed = planet["lonspeed"].as_f64().unwrap_or(0.0).abs();
    let other_speed = other["lonspeed"].as_f64().unwrap_or(0.0).abs();
    // `_getActivePassive`: ties pick obj2 (the target) as active.
    let (active, passive) = if planet_speed > other_speed {
        (planet, other)
    } else {
        (other, planet)
    };
    let active_id = active["id"].as_str().unwrap();
    let passive_id = passive["id"].as_str().unwrap();
    let sep = closest(
        active["lon"].as_f64().unwrap(),
        passive["lon"].as_f64().unwrap(),
    );
    for asp in [0.0_f64, 60.0, 90.0, 120.0, 180.0, 45.0] {
        let aspect_orb = (sep.abs() - asp).abs();
        if [0.0, 60.0, 90.0, 120.0, 180.0].contains(&asp) {
            if aspect_orb > orb(active_id) && aspect_orb > orb(passive_id) {
                continue;
            }
        } else if aspect_orb > 3.0 {
            continue;
        }
        let conjunction_only = matches!(
            active_id,
            "Pars Fortuna" | "Purple Clouds" | "Dark Moon" | "North Node" | "South Node"
                | "MoonSun" | "SaturnMars" | "JupiterVenus"
        );
        if conjunction_only && asp != 0.0 {
            continue;
        }
        return aspect_orb <= orb(planet_id);
    }
    false
}

#[test]
fn dice_rolls_planet_into_requested_sign_and_preserves_signlon() {
    let response = xuanyu_western::dice_chart::compute(&base()).unwrap();
    let natal_sun = obj(&response["chart"], "Sun");
    let dice_sun = obj(&response["diceChart"], "Sun");
    let signlon = natal_sun["signlon"].as_f64().unwrap();
    assert_eq!(dice_sun["sign"], json!("Gemini"));
    assert!((dice_sun["signlon"].as_f64().unwrap() - signlon).abs() < 1e-9);
    assert!((dice_sun["lon"].as_f64().unwrap() - (60.0 + signlon)).abs() < 1e-9);
    assert_eq!(response["planet"], json!("Sun"));
    assert_eq!(response["sign"], json!("Gemini"));
    assert_eq!(response["house"], json!(4));
}

#[test]
fn dice_delta_is_whole_sign_and_moves_axes_and_all_cusps() {
    let response = xuanyu_western::dice_chart::compute(&base()).unwrap();
    let natal = &response["chart"];
    let dice = &response["diceChart"];
    let natal_house1 = natal["chart"]["houses"]
        .as_array()
        .unwrap()
        .iter()
        .find(|house| house["id"] == json!("House1"))
        .unwrap();
    let dice_house1 = dice["chart"]["houses"]
        .as_array()
        .unwrap()
        .iter()
        .find(|house| house["id"] == json!("House1"))
        .unwrap();
    let delta = (dice_house1["lon"].as_f64().unwrap()
        - natal_house1["lon"].as_f64().unwrap())
    .rem_euclid(360.0);
    assert!((delta % 30.0).abs() < 1e-9, "delta={delta} 必须是整宫倍数");
    for id in ANGLES {
        let before = obj(natal, id)["lon"].as_f64().unwrap();
        let after = obj(dice, id)["lon"].as_f64().unwrap();
        assert!(((after - before).rem_euclid(360.0) - delta).abs() < 1e-9, "{id}");
    }
    for id in HOUSES {
        let before = natal["chart"]["houses"]
            .as_array()
            .unwrap()
            .iter()
            .find(|house| house["id"] == json!(id))
            .unwrap()["lon"]
            .as_f64()
            .unwrap();
        let after = dice["chart"]["houses"]
            .as_array()
            .unwrap()
            .iter()
            .find(|house| house["id"] == json!(id))
            .unwrap()["lon"]
            .as_f64()
            .unwrap();
        assert!(((after - before).rem_euclid(360.0) - delta).abs() < 1e-9, "{id}");
    }
}

#[test]
fn dice_delta_matches_source_house_lookup() {
    let mut params = base();
    params["planet"] = json!("Mars");
    params["sign"] = json!("Aquarius");
    params["house"] = json!(7);
    let response = xuanyu_western::dice_chart::compute(&params).unwrap();
    let natal = &response["chart"];
    let dice = &response["diceChart"];
    let mars = obj(natal, "Mars");
    let newlon = 10.0 * 30.0 + mars["signlon"].as_f64().unwrap();

    // Source `getDiceChart`:
    //   if (newlon - hobj.lon) % 360 <= hobj.size: hidx = int(hobj.id[5:7]) - 1
    let houses = natal["chart"]["houses"].as_array().unwrap();
    let mut hidx = 0usize;
    for index in 0..12 {
        let id = format!("House{}", index + 1);
        let house = houses.iter().find(|house| house["id"] == json!(id)).unwrap();
        let lon = house["lon"].as_f64().unwrap();
        let size = house["size"].as_f64().unwrap();
        if (newlon - lon).rem_euclid(360.0) <= size {
            hidx = index;
            break;
        }
    }
    let expected_delta = ((hidx as i64 - 7) as f64 * 30.0 + 360.0).rem_euclid(360.0);
    let natal_house1 = houses.iter().find(|house| house["id"] == json!("House1")).unwrap();
    let dice_house1 = dice["chart"]["houses"]
        .as_array()
        .unwrap()
        .iter()
        .find(|house| house["id"] == json!("House1"))
        .unwrap();
    let actual_delta = (dice_house1["lon"].as_f64().unwrap()
        - natal_house1["lon"].as_f64().unwrap())
    .rem_euclid(360.0);
    assert!((actual_delta - expected_delta).abs() < 1e-9, "{actual_delta} != {expected_delta}");
    let dice_mars = obj(dice, "Mars");
    assert!((dice_mars["lon"].as_f64().unwrap() - newlon.rem_euclid(360.0)).abs() < 1e-9);
    assert_eq!(dice_mars["sign"], "Aquarius");
}

#[test]
fn dice_partner_subset_comes_from_natal_aspects_only() {
    let mut params = base();
    params["planet"] = json!("Moon");
    params["sign"] = json!("Scorpio");
    params["house"] = json!(2);
    let response = xuanyu_western::dice_chart::compute(&params).unwrap();
    let natal = &response["chart"];
    let dice = &response["diceChart"];
    let ids: Vec<String> = dice["chart"]["objects"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|object| object["id"].as_str().map(str::to_string))
        .collect();
    assert!(ids.contains(&"Moon".to_string()));
    assert!(ids.contains(&"Sun".to_string()), "本例 Sun 是 Moon 的相位伙伴");
    let mut expected: Vec<String> = TARGETS
        .iter()
        .filter(|id| **id != "Moon" && **id != "Sun")
        .filter(|id| {
            optional_obj(natal, id)
                .map(|other| source_aspect(obj(natal, "Moon"), other))
                .unwrap_or(false)
        })
        .map(|id| id.to_string())
        .collect();
    expected.sort();
    let mut actual: Vec<String> = ids
        .iter()
        .filter(|id| id.as_str() != "Moon" && id.as_str() != "Sun" && !ANGLES.contains(&id.as_str())
            && !["MoonSun", "SaturnMars", "JupiterVenus"].contains(&id.as_str()))
        .cloned()
        .collect();
    actual.sort();
    assert_eq!(actual, expected, "子盘星集必须恰为 Moon 的本命相位伙伴");
}

#[test]
fn dice_node_roll_hides_injected_sun_and_moon_but_preserves_midpoint() {
    let mut params = base();
    params["planet"] = json!("North Node");
    params["sign"] = json!("Libra");
    params["house"] = json!(9);
    let response = xuanyu_western::dice_chart::compute(&params).unwrap();
    let dice = &response["diceChart"];
    let ids: Vec<String> = dice["chart"]["objects"]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|object| object["id"].as_str().map(str::to_string))
        .collect();
    let allowed = ["North Node", "MoonSun", "Asc", "MC", "Desc", "IC"];
    for id in &ids {
        assert!(allowed.contains(&id.as_str()), "虚点掷星不应纳入伙伴 {id}");
    }
    for id in allowed {
        assert!(ids.contains(&id.to_string()), "缺少 {id}");
    }
}

#[test]
fn dice_rejects_missing_and_invalid_inputs() {
    for (key, value) in [
        ("date", Value::Null),
        ("time", Value::Null),
        ("zone", Value::Null),
        ("lat", Value::Null),
        ("lon", Value::Null),
        ("date", json!("1990-13-40")),
        ("time", json!("25:00:00")),
        ("zone", json!("+25:00")),
        ("lat", json!("91n00")),
        ("lon", json!("200e00")),
        ("planet", json!("Ceres")),
        ("sign", json!("Ophiuchus")),
        ("house", json!(12)),
        ("house", json!(-1)),
    ] {
        let mut params = base();
        if value.is_null() {
            params.as_object_mut().unwrap().remove(key);
        } else {
            params[key] = value;
        }
        assert!(
            xuanyu_western::dice_chart::compute(&params).is_err(),
            "{key} 非法时必须拒绝"
        );
    }
    let mut params = base();
    params["orbScale"] = json!(2);
    assert!(
        xuanyu_western::dice_chart::compute(&params).is_err(),
        "未知选项必须拒绝而非静默忽略"
    );
}

#[test]
fn dice_chart_has_twelve_houses_and_finite_longitudes() {
    let response = xuanyu_western::dice_chart::compute(&base()).unwrap();
    let dice = &response["diceChart"];
    let houses = dice["chart"]["houses"].as_array().unwrap();
    assert_eq!(houses.len(), 12);
    assert!(!dice["aspects"]["normalAsp"].as_object().unwrap().is_empty());
    for object in dice["chart"]["objects"].as_array().unwrap() {
        let lon = object["lon"].as_f64().unwrap();
        assert!(lon.is_finite() && (0.0..360.0).contains(&lon));
        if object["type"] == json!("Planet") {
            assert!(object["house"].as_str().unwrap().starts_with("House"));
            assert!(!object["sign"].as_str().unwrap().is_empty());
            assert!(SIGNS.contains(&object["sign"].as_str().unwrap()));
        }
    }
}

#[test]
fn dice_classical_global_params_match_reference_python_receptions_and_echo() {
    // Verified against Windows Horosa-Web Reference Python
    // `PerChart(data) + getDiceChart('Mars','Leo',4) + getChartObj` at 2026/04/15 14:30 +08:00 30n00 120e00.
    let base = json!({
        "date": "2026/04/15", "time": "14:30:00", "zone": "+08:00",
        "lat": "30n00", "lon": "120e00", "ad": 1, "hsys": 0,
        "planet": "Mars", "sign": "Leo", "house": 4, "tradition": 0,
    });

    // 1. Lilly termsVariant=2: Sun<->Mars mutual adds "term" on Mars, Saturn->Pluto reception adds "term".
    let mut lilly = base.clone();
    lilly["termsVariant"] = json!(2);
    let r_lilly = xuanyu_western::dice_chart::compute(&lilly).unwrap();
    assert_eq!(r_lilly["chart"]["params"]["termsVariant"], json!(2));
    assert_eq!(r_lilly["diceChart"]["params"]["termsVariant"], json!(2));
    assert_eq!(
        r_lilly["diceChart"]["mutuals"]["normal"],
        json!([
            {"planetA": {"id": "Sun", "rulerShip": ["ruler", "dayTrip"]}, "planetB": {"id": "Mars", "rulerShip": ["ruler", "term"]}},
            {"planetA": {"id": "Moon", "rulerShip": ["exalt", "nightTrip", "face"]}, "planetB": {"id": "Venus", "rulerShip": ["exalt", "dayTrip"]}}
        ])
    );

    // 2. Ptolemaic triplicity: Moon<->Venus mutual drops Venus "dayTrip" in Pisces; Saturn abnormal reception drops "partTrip".
    let mut ptol = base.clone();
    ptol["triplicity"] = json!("Ptolemaic");
    let r_ptol = xuanyu_western::dice_chart::compute(&ptol).unwrap();
    assert_eq!(
        r_ptol["diceChart"]["mutuals"]["normal"],
        json!([
            {"planetA": {"id": "Sun", "rulerShip": ["ruler", "dayTrip"]}, "planetB": {"id": "Mars", "rulerShip": ["ruler"]}},
            {"planetA": {"id": "Moon", "rulerShip": ["exalt", "nightTrip", "face"]}, "planetB": {"id": "Venus", "rulerShip": ["exalt"]}}
        ])
    );
    assert_eq!(
        r_ptol["diceChart"]["receptions"]["abnormal"],
        json!([
            {"beneficiary": "Saturn", "supplier": "Mars", "beneficiaryDignity": ["fall"], "supplierRulerShip": ["ruler", "face"]}
        ])
    );

    // 3. Weak reception + Lilly terms: relocated Mars in Leo gains abnormal mutual with Saturn.
    let mut weak = base.clone();
    weak["termsVariant"] = json!(2);
    weak["strongRecption"] = json!(false);
    let r_weak = xuanyu_western::dice_chart::compute(&weak).unwrap();
    assert_eq!(
        r_weak["diceChart"]["mutuals"]["abnormal"],
        json!([
            {"planetA": {"id": "Mars", "rulerShip": ["ruler", "face"]}, "planetB": {"id": "Saturn", "rulerShip": ["partTrip", "term", "face", "exile"]}}
        ])
    );

    // 4. Full kitchen-sink classicalBackendOverrides payload succeeds and echoes cleanly.
    let mut all_classical = base;
    for (k, v) in [
        ("termsVariant", json!(2)), ("geminiBoundEmended", json!(1)), ("leoBoundFirst", json!(1)),
        ("triplicity", json!("Ptolemaic")), ("dignityDebilities", json!(0)), ("almutenTripMode", json!("dayOnly")),
        ("planetaryHourMethod", json!("equal")), ("sectBuffer", json!("ptolemy5")), ("sunriseMode", json!("center")),
        ("westNodeType", json!("true")), ("nodeExaltation", json!(1)), ("cazimiOrb", json!(1)),
        ("combustOrb", json!(9)), ("combustOwnChariotExempt", json!(1)), ("underBeamsOrb", json!(18)),
        ("vocMode", json!("by_orb")), ("vocIncludeOuter", json!(1)), ("westLilithType", json!("true")),
        ("topocentricMoon", json!(1)), ("viaCombustaVariant", json!("ptolemy")), ("lotReversal", json!(0)),
        ("lotsDocReverse", json!(1)), ("hermeticLotsReversal", json!(0)), ("erosConstruction", json!("valens")),
        ("lotFortuneVariant", json!("day_only")), ("lotFatherCombustAlt", json!(0)), ("lotProjection", json!("whole_sign")),
        ("orbSystem", json!("wholeSign")), ("luminaryOrbBonus", json!(20)), ("aspectIncludeCusps", json!(1)),
        ("aspectIncludeLots", json!(1)), ("aspectIncludeMidpoints", json!(1)), ("antisciaOrb", json!(2)),
        ("starOrbMode", json!("byMagnitude")), ("starOrb", json!(2)), ("stationMarking", json!(1)),
        ("solarReturnVariant", json!("sidereal")), ("returnLatitudeMode", json!("natal")),
        ("houseCuspAdvance", json!(0)), ("vulcanCalc", json!(1)),
    ] {
        all_classical[k] = v;
    }
    let r_all = xuanyu_western::dice_chart::compute(&all_classical).unwrap();
    assert_eq!(r_all["planet"], json!("Mars"));
    assert_eq!(r_all["sign"], json!("Leo"));
    assert_eq!(r_all["house"], json!(4));
    assert_eq!(r_all["diceChart"]["chart"]["houses"].as_array().unwrap().len(), 12);
}
