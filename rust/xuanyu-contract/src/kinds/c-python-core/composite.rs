//! composite — 组合盘（/chart 族 composite）契约层：中点盘对象、ViaCombusta、互容/相位表。
//!
//! 自 `crate::astro_relative` 提出（只 move 不改语义）；共享 helper 仍留在原文件
//! （`pub(crate)`）：`apply_via_combusta` / `relative_pair` / `relative_result` /
//! `object_lons` / `angle_lon` / `short_arc_midpoint` / `ANGLE_IDS`。

use crate::astro_relative::{
    angle_lon, apply_via_combusta, object_lons, relative_pair, relative_result,
    short_arc_midpoint, ANGLE_IDS,
};
use crate::{calculate_engine_error as engine_err, map_arguments, ContractError, Validated};
use serde_json::Value;
/// `composite`（`/modern/relative` relative=1，旧核心 = Python `ChartComposite`）。
///
/// 两盘对应的星体、轴和宫头取短弧中点；整宫或无效宫头按组合上升起整宫。
pub fn composite(v: &Validated) -> Result<Value, ContractError> {
    let args = map_arguments(v);
    crate::modern_relative_api::java_chart_response(&args).map_err(engine_err)
}

fn midpoint_cusps(inner: &kinperchart::PerChart, outer: &kinperchart::PerChart) -> Option<Vec<(f64, f64)>> {
    let left = inner.chart()["chart"]["houses"].as_array()?;
    let right = outer.chart()["chart"]["houses"].as_array()?;
    let mut points = Vec::with_capacity(12);
    for number in 1..=12 {
        let id = format!("House{number}");
        let a = left.iter().find(|h| h["id"] == id)?["lon"].as_f64()?;
        let b = right.iter().find(|h| h["id"] == id)?["lon"].as_f64()?;
        points.push(short_arc_midpoint(a, b).rem_euclid(360.0));
    }
    let mut out = Vec::with_capacity(12);
    for i in 0..12 {
        let size = (points[(i + 1) % 12] - points[i]).rem_euclid(360.0);
        if !(size > 0.0 && size < 180.0) { return None; }
        out.push((points[i], size));
    }
    if (out.iter().map(|(_, size)| size).sum::<f64>() - 360.0).abs() > 1e-6 { return None; }
    Some(out)
}

/// Raw /modern/relative-shaped request, shared by web and desktop.
pub fn composite_flat(args: &Value) -> Result<Value, ContractError> {
    crate::astro_relative::validate_relative_pair(args)?;
    let (mut inner_data, mut outer_data) = relative_pair(args, false);
    let requested = inner_data["hsys"].as_i64().unwrap_or(0);
    let mut inner = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;
    let mut outer = kinperchart::PerChart::new(&outer_data).map_err(engine_err)?;
    let whole_family = requested == 0 || inner.chart()["chart"]["houses"].as_array()
        .is_some_and(|houses| houses.iter().any(|house| house["hsys"] == "Whole Sign"));
    let mut note = String::new();
    let mut whole_derived = false;
    let mut polar_fallback = false;
    let mut cusps = None;
    if requested != 0 && whole_family {
        note = "整宫一类宫制在组合盘上统一按组合上升所在星座起第一宫".into();
        whole_derived = true;
    } else if !whole_family {
        let fallback = |chart: &kinperchart::PerChart| chart.chart()["chart"]["houses"].as_array()
            .is_some_and(|houses| houses.iter().any(|house| house.get("hsysFallback").is_some_and(|v| !v.is_null())));
        let a = fallback(&inner);
        let b = fallback(&outer);
        if a || b {
            let which = if a && b { "两盘" } else if a { "星盘A" } else { "星盘B" };
            note = format!("{which}在所选宫制下处于极区无解,两盘统一改用 Porphyry 合出组合宫头");
            polar_fallback = true;
            inner_data["hsys"] = serde_json::json!(9);
            outer_data["hsys"] = serde_json::json!(9);
            inner = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;
            outer = kinperchart::PerChart::new(&outer_data).map_err(engine_err)?;
        }
        cusps = midpoint_cusps(&inner, &outer);
        if cusps.is_none() {
            let reason = if polar_fallback { "Porphyry 在这对星盘上也合不出有效宫头" } else { "所选宫制在这对星盘上合不出有效宫头" };
            let fallback_note = format!("{reason},已改按整宫制(组合上升所在星座起第一宫)显示");
            note = if note.is_empty() { fallback_note } else { format!("{note};{fallback_note}") };
            whole_derived = true;
            polar_fallback = false;
        }
    }
    if whole_derived {
        inner_data["hsys"] = serde_json::json!(0);
        outer_data["hsys"] = serde_json::json!(0);
        inner = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;
        outer = kinperchart::PerChart::new(&outer_data).map_err(engine_err)?;
    }
    let inner_initial = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;

    let outer_lons = object_lons(&outer);
    for (id, lon) in object_lons(&inner) {
        if let Some((_, other)) = outer_lons.iter().find(|(other, _)| *other == id) {
            inner.relocate_object(&id, short_arc_midpoint(lon, *other));
        }
    }

    // v3.14 also takes each separately stored Greek lot's short-arc midpoint.
    // Fortune is in chart.objects and has already been transformed above.
    let inner_lots = inner.pars().map_err(engine_err)?;
    let outer_lots = outer.pars().map_err(engine_err)?;
    for lot in inner_lots.as_array().ok_or_else(|| ContractError::Engine("组合盘缺少希腊点列表".into()))? {
        let (Some(id), Some(lon)) = (lot["id"].as_str(), lot["lon"].as_f64()) else { continue };
        if let Some(other) = outer_lots.as_array().and_then(|lots|
            lots.iter().find(|other| other["id"] == id)).and_then(|lot| lot["lon"].as_f64()) {
            inner.relocate_lot(id, short_arc_midpoint(lon, other));
        }
    }

    let inner_angles = inner.org_angles();
    let outer_angles = outer.org_angles();
    let mut asclon = 0.0;
    let mut mclon = 0.0;
    for id in ANGLE_IDS {
        let (Some(a), Some(b)) = (angle_lon(&inner_angles, id), angle_lon(&outer_angles, id)) else {
            continue;
        };
        let deg = short_arc_midpoint(a, b);
        if id == "Asc" {
            asclon = deg;
        } else if id == "MC" {
            mclon = deg;
        }
        inner.relocate_angle(id, deg);
    }
    inner.relocate_angle("Desc", (asclon + 180.0) % 360.0);
    inner.relocate_angle("IC", (mclon + 180.0) % 360.0);

    let house1lon = ((asclon / 30.0) as i64 % 12) as f64 * 30.0;
    for hid in 1..=12 {
        let id = format!("House{hid}");
        let (lon, size) = cusps.as_ref().map(|values| values[hid - 1])
            .unwrap_or((house1lon + 30.0 * (hid - 1) as f64, 30.0));
        inner.set_house_size(&id, size);
        inner.relocate_house(&id, lon);
        if whole_derived { inner.set_house_metadata(&id, "hsysDerived", "compositeWholeFromAsc"); }
        if polar_fallback { inner.set_house_metadata(&id, "hsysFallback", "Porphyry"); }
    }

    inner.reinit().map_err(engine_err)?;
    let mut chart = inner.chart_obj().map_err(engine_err)?;
    apply_via_combusta(&mut chart, inner_initial.initial_lons(), &inner_data);
    let mut result = relative_result(&inner, &inner_data, true, chart)?;
    if !note.is_empty() { result.insert("compositeHouseNote".into(), serde_json::json!(note)); }
    Ok(Value::Object(result))
}

#[cfg(test)]
mod tests {
        use serde_json::{json, Value};

        #[test]
        fn composite_lots_match_independent_v314_reference() {
            let fixture: Value = serde_json::from_str(include_str!(concat!(
                env!("CARGO_MANIFEST_DIR"), "/test-data/relative-composite-v314-lots.json"
            ))).unwrap();
            for case in fixture["cases"].as_array().unwrap() {
                let actual = super::composite_flat(&case["params"]).unwrap();
                let case_id = case["id"].as_str().unwrap();
                for (key, expected) in [("lots", &case["lots"]), ("points", &case["points"])] {
                    let rows = if key == "lots" { &actual["lots"] } else { &actual["chart"]["objects"] };
                    let rows = rows.as_array().unwrap();
                    if key == "lots" { assert_eq!(rows.len(), expected.as_array().unwrap().len(), "{case_id} lot roster"); }
                    for item in expected.as_array().unwrap() {
                        let id = item["id"].as_str().unwrap();
                        let row = rows.iter().find(|row| row["id"] == id)
                            .unwrap_or_else(|| panic!("{case_id}: missing {id}"));
                        for field in ["lon", "signlon"] {
                            let delta = (row[field].as_f64().unwrap() - item[field].as_f64().unwrap()).abs();
                            assert!(delta < 1e-7, "{case_id} {id}.{field}: actual={} reference={}", row[field], item[field]);
                        }
                        assert_eq!(row["sign"], item["sign"], "{case_id} {id}.sign");
                        assert_eq!(row["house"], item["house"], "{case_id} {id}.house");
                    }
                }
            }
        }

        #[test]
        fn relative_request_level_orbs_change_component_aspects_v314() {
            // 3.14 copies both request-wide settings to each component chart.
            // These contacts distinguish the narrower setting from defaults.
            let request = json!({"hsys":9, "zodiacal":0, "termsVariant":1,
                "orbs":{"Venus":7}, "orbScale":0.5,
                "inner":{"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"},
                "outer":{"date":"1987/03/15", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"}});
            let composite = super::composite_flat(&request).unwrap();
            let contacts = composite["aspects"]["normalAsp"]["Venus"]["Separative"].as_array().unwrap();
            assert!(!contacts.iter().any(|a| a["id"] == "Sun" && a["asp"].as_f64() == Some(0.0)), "scaled composite Venus-Sun contact should be outside the orb: {contacts:?}");
            let influence = crate::kinds::c_python_core::synastry::synastry_flat(&request).unwrap();
            let contacts = influence["inner"]["aspects"]["normalAsp"]["Venus"]["Separative"].as_array().unwrap();
            assert!(!contacts.iter().any(|a| a["id"] == "Saturn" && a["asp"].as_f64() == Some(60.0)), "scaled influence Venus-Saturn contact should be outside the orb: {contacts:?}");
        }

        #[test]
        fn composite_bound_system_changes_dignity_like_reference() {
            let mut request = json!({"relative":1, "hsys":9, "zodiacal":0,
                "inner":{"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"},
                "outer":{"date":"1987/03/15", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"}});
            let term = |variant: i32, request: &mut Value| {
                request["termsVariant"] = json!(variant);
                let chart = super::composite_flat(request).unwrap();
                chart["chart"]["objects"].as_array().unwrap().iter()
                    .find(|item| item["id"] == "Sun").unwrap()["dignities"]["term"].clone()
            };
            assert_eq!(term(0, &mut request), "Jupiter");
            assert_eq!(term(1, &mut request), "Venus");
        }

        #[test]
        fn composite_respects_reference_quadrant_house_cusps_v313() {
            let fixture: Value = serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/relative-composite-v313.json"))).unwrap();
            let expected = fixture["cases"].as_array().unwrap().iter()
                .find(|case| case["id"] == "same-place-1").unwrap();
            let request = json!({"kind":"composite", "name":"synthetic", "params":{
                "date":"1990-01-01", "time":"12:00:00", "zone":"+08:00",
                "latitude":26.0 + 4.0/60.0, "longitude":119.0 + 19.0/60.0,
                "gender":"male", "hsys":1, "zodiacal":0,
                "options":{"secondDate":"1987-03-15", "secondTime":"12:00:00",
                    "secondZone":"+08:00", "secondLatitude":26.0 + 4.0/60.0,
                    "secondLongitude":119.0 + 19.0/60.0, "secondGender":"male"}
            }});
            let validated = crate::validate(&request).unwrap();
            let actual = super::composite(&validated).unwrap();
            assert_eq!(actual["chart"]["hsys"], expected["chartHsys"]);
            for house in expected["houses"].as_array().unwrap() {
                let id = house["id"].as_str().unwrap();
                let got = actual["chart"]["houses"].as_array().unwrap().iter()
                    .find(|item| item["id"] == id).unwrap();
                for field in ["lon", "size"] {
                    let delta = (got[field].as_f64().unwrap() - house[field].as_f64().unwrap()).abs();
                    assert!(delta < 0.0003, "{id}.{field}: actual={} reference={}", got[field], house[field]);
                }
            }
        }

        #[test]
        fn composite_matches_reference_house_systems_and_polar_fallback_v313() {
            let fixture: Value = serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/relative-composite-v313.json"))).unwrap();
            for case in fixture["cases"].as_array().unwrap() {
                let actual = super::composite_flat(&case["params"]).unwrap();
                let id = case["id"].as_str().unwrap();
                assert_eq!(actual["chart"]["hsys"], case["chartHsys"], "{id}");
                assert_eq!(actual.get("compositeHouseNote"), case.get("note").filter(|v| !v.is_null()), "{id}");
                for section in ["houses", "objects"] {
                    let expected = case[section].as_array().unwrap();
                    let got = actual["chart"][section].as_array().unwrap();
                    for item in expected {
                        let item_id = item["id"].as_str().unwrap();
                        let row = got.iter().find(|row| row["id"] == item_id).unwrap_or_else(|| panic!("{id}: missing {section}.{item_id}"));
                        for field in ["lon", "size"] {
                            if let Some(expected_number) = item[field].as_f64() {
                                let actual_number = row[field].as_f64().unwrap();
                                let difference = (actual_number - expected_number).abs();
                                let delta = if field == "lon" { difference.min((360.0 - difference).abs()) } else { difference };
                                assert!(delta < 0.0003, "{id} {section}.{item_id}.{field}: actual={actual_number}, reference={expected_number}");
                            }
                        }
                        for field in ["hsysDerived", "hsysFallback"] {
                            assert_eq!(row.get(field), item.get(field), "{id} {section}.{item_id}.{field}");
                        }
                    }
                }
            }
        }

        #[test]
        fn composite_golden() {
            crate::goldens::assert_kind("composite");
        }
}
