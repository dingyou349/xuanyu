//! synastry — 合盘（/chart 族 synastry）契约层：内外盘对象对齐、ViaCombusta、互容/相位表。
//!
//! 自 `crate::astro_relative` 提出（只 move 不改语义）；共享 helper 仍留在原文件
//! （`pub(crate)`）：`apply_via_combusta` / `patch_angle_objects` /
//! `refresh_fixed_star_keys` / `relative_pair` / `relative_result` / `object_lons` /
//! `angle_lon` / `angles_sorted_by_lon` / `ANGLE_IDS`。

use crate::astro_relative::{
    angle_lon, angles_sorted_by_lon, apply_via_combusta, object_lons, patch_angle_objects,
    refresh_fixed_star_keys, relative_pair, relative_result, ANGLE_IDS,
};
use crate::{calculate_engine_error as engine_err, map_arguments, ContractError, Validated};
use serde_json::Value;
/// `synastry`（`/modern/relative` relative=2，旧核心 = Python `ChartSynastry`）。
///
/// 逐条对源 `astropy/astrostudy/modern/chartsynastry.py`：
/// 1. `inner`/`innerChart1`（同一 data 两份）与 `outer` 各建 PerChart；
/// 2. inner 的**非轴**对象 ← outer 同名对象 lon；outer 的非轴对象 ← innerChart1（原始）同名 lon；
///    3.14 的独立希腊点也按同样方向交换，保留各自已计算的变体。
/// 3. `outer.chart.otherAngles = inner.chart.angles.copy()`；
/// 4. 两侧 `reinit()`（按当前 lon 就地重算 sign/house/antiscia 等）；
/// 5. `orgAngles` = **构造时**四轴深拷贝（= Python reinit 后、轴 relocation 前的 angles，
///    因为对象级 relocation 不动四轴；Lead 已确认用构造快照），输出前按 lon 排序；
/// 6. 轴：inner 四轴 ← outer 四轴 lon；outer 四轴 ← innerChart1（原始）四轴 lon；
/// 7. 每侧输出 `helper.getChartObj` 段 + `orgAngles`；`chart` 键待 Phase-2。
pub fn synastry(v: &Validated) -> Result<Value, ContractError> {
    let args = map_arguments(v);
    crate::modern_relative_api::java_chart_response(&args).map_err(engine_err)
}

/// Raw /modern/relative-shaped influence request, shared by web and desktop.
pub fn synastry_flat(args: &Value) -> Result<Value, ContractError> {
    crate::astro_relative::validate_relative_pair(args)?;
    let (inner_data, outer_data) = relative_pair(args, false);
    let mut inner = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;
    let inner_original = kinperchart::PerChart::new(&inner_data).map_err(engine_err)?;
    let mut outer = kinperchart::PerChart::new(&outer_data).map_err(engine_err)?;

    let outer_lons = object_lons(&outer);
    for (id, _) in object_lons(&inner) {
        // Source ChartSynastry calls outer.chart.getObject(id) for every
        // inner object. A missing counterpart raises KeyError (for example,
        // the two dates can fall on opposite sides of an ephemeris domain).
        let (_, lon) = outer_lons.iter().find(|(other, _)| *other == id)
            .ok_or_else(|| engine_err(format!("synastry outer chart is missing object {id}")))?;
        inner.relocate_object(&id, *lon);
    }
    let inner_original_lons = object_lons(&inner_original);
    for (id, _) in object_lons(&outer) {
        let (_, lon) = inner_original_lons.iter().find(|(other, _)| *other == id)
            .ok_or_else(|| engine_err(format!("synastry inner chart is missing object {id}")))?;
        outer.relocate_object(&id, *lon);
    }
    outer.set_other_angles(inner.org_angles());

    // Separate lots follow the partner's original chart, like planet objects.
    // reinit keeps these relocated lots; it must not derive new lots from mixed charts.
    for lot in outer.lots().map_err(engine_err)?.as_array().into_iter().flatten() {
        if let (Some(id), Some(lon)) = (lot["id"].as_str(), lot["lon"].as_f64()) {
            inner.relocate_lot(id, lon);
        }
    }
    for lot in inner_original.lots().map_err(engine_err)?.as_array().into_iter().flatten() {
        if let (Some(id), Some(lon)) = (lot["id"].as_str(), lot["lon"].as_f64()) {
            outer.relocate_lot(id, lon);
        }
    }

    inner.reinit().map_err(engine_err)?;
    outer.reinit().map_err(engine_err)?;

    // Python `getChartObj` 的逐对象富化字段是 `reinit()` 当时的快照（synastry 的 reinit 在换轴之前）。
    let mut inner_chart = inner.chart_obj().map_err(engine_err)?;
    let mut outer_chart = outer.chart_obj().map_err(engine_err)?;

    let org_inner = angles_sorted_by_lon(inner.org_angles());
    let org_outer = angles_sorted_by_lon(outer.org_angles());

    let outer_angles = outer.org_angles();
    for id in ANGLE_IDS {
        if let Some(lon) = angle_lon(&outer_angles, id) {
            inner.relocate_angle(id, lon);
        }
    }
    let original_angles = inner_original.org_angles();
    for id in ANGLE_IDS {
        if let Some(lon) = angle_lon(&original_angles, id) {
            outer.relocate_angle(id, lon);
        }
    }
    // 轴点换位后只改 4 个轴对象的 lon/sign/signlon（`relocate` 语义，其余富化字段保持 reinit 快照）。
    patch_angle_objects(&mut inner_chart, &inner);
    patch_angle_objects(&mut outer_chart, &outer);
    // Python `getChartObj` 在换轴后才现算 fixed-star 三键；对象富化字段保持 reinit 快照。
    refresh_fixed_star_keys(&mut inner_chart, &inner)?;
    refresh_fixed_star_keys(&mut outer_chart, &outer)?;
    apply_via_combusta(&mut inner_chart, inner.initial_lons(), &inner_data);
    apply_via_combusta(&mut outer_chart, outer.initial_lons(), &outer_data);
    // Python `getAntiscia` 在 getChartObj 时现算，且 `_getSameSignlonObj` 会读**换轴后**的角度；
    // 故 antiscias 也必须用最终盘重算（对象富化字段仍是 reinit 快照）。
    if let (Some(map_i), Some(map_o)) = (inner_chart.as_object_mut(), outer_chart.as_object_mut()) {
        map_i.insert("antiscias".into(), kinperchart::chart_obj::antiscias_of(&inner));
        map_o.insert("antiscias".into(), kinperchart::chart_obj::antiscias_of(&outer));
    }


    // Python 在 `ang.relocate()` 之后才 `helper.getChartObj`（chartsynastry.py:39-46），
    // 27 宿按**换轴后**的角度对象现算；仅换轴前快照的 lon 会留下旧宿。
    for chart in [&mut inner_chart, &mut outer_chart] {
        if let Some(map) = chart.as_object_mut() {
            if map.get("nakshatras").is_some_and(Value::is_object) {
                let objects = map
                    .get("objects")
                    .and_then(Value::as_array)
                    .cloned()
                    .unwrap_or_default();
                map.insert("nakshatras".into(), kinperchart::chart_obj::nakshatras_of(&objects));
            }
        }
    }
    let mut inner_out = relative_result(&inner, &inner_data, false, inner_chart)?;
    let mut outer_out = relative_result(&outer, &outer_data, false, outer_chart)?;
    inner_out.insert("orgAngles".into(), org_inner);
    outer_out.insert("orgAngles".into(), org_outer);
    Ok(serde_json::json!({
        "inner": Value::Object(inner_out),
        "outer": Value::Object(outer_out),
    }))
}

#[cfg(test)]
mod tests {
        #[test]
        fn influence_lots_match_independent_v314_reference() {
            let fixture: serde_json::Value = serde_json::from_str(include_str!(concat!(
                env!("CARGO_MANIFEST_DIR"), "/test-data/relative-composite-v314-lots.json"
            ))).unwrap();
            for case in fixture["influenceCases"].as_array().unwrap() {
                let actual = super::synastry_flat(&case["params"]).unwrap();
                let case_id = case["id"].as_str().unwrap();
                for (side, key) in [("inner", "innerLots"), ("outer", "outerLots")] {
                    let rows = actual[side]["lots"].as_array().unwrap();
                    let expected = case[key].as_array().unwrap();
                    assert_eq!(rows.len(), expected.len(), "{case_id} {side} lot roster");
                    for item in expected {
                        let id = item["id"].as_str().unwrap();
                        let row = rows.iter().find(|row| row["id"] == id)
                            .unwrap_or_else(|| panic!("{case_id} {side}: missing {id}"));
                        for field in ["lon", "signlon"] {
                            let delta = (row[field].as_f64().unwrap() - item[field].as_f64().unwrap()).abs();
                            assert!(delta < 1e-7, "{case_id} {side} {id}.{field}: actual={} reference={}", row[field], item[field]);
                        }
                        assert_eq!(row["sign"], item["sign"], "{case_id} {side} {id}.sign");
                        assert_eq!(row["house"], item["house"], "{case_id} {side} {id}.house");
                    }
                }
            }
        }

        #[test]
        fn influence_sect_matches_independent_v314_reference() {
            let fixture: serde_json::Value = serde_json::from_str(include_str!(concat!(
                env!("CARGO_MANIFEST_DIR"), "/test-data/relative-composite-v314-lots.json"
            ))).unwrap();
            for case in fixture["influenceCases"].as_array().unwrap() {
                let actual = super::synastry_flat(&case["params"]).unwrap();
                let case_id = case["id"].as_str().unwrap();
                for side in ["inner", "outer"] {
                    let expected = &case["sect"][side];
                    assert_eq!(actual[side]["chart"]["isDiurnal"], expected["isDiurnal"], "{case_id} {side} isDiurnal");
                    let objects = actual[side]["chart"]["objects"].as_array().unwrap();
                    for planet in expected["planets"].as_array().unwrap() {
                        let id = planet["id"].as_str().unwrap();
                        let row = objects.iter().find(|row| row["id"] == id).unwrap();
                        for field in ["ofSect", "hayyiz"] {
                            assert_eq!(row[field], planet[field], "{case_id} {side} {id}.{field}");
                        }
                    }
                }
            }
        }

        #[test]
        fn synastry_golden() {
            crate::goldens::assert_kind("synastry");
        }
}
