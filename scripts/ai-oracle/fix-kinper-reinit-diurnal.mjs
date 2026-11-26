/**
 * `reinit()` 补 Python `isDiurnal` 重算（`perchart.py:1838 _diurnalWithSectBuffer`
 * + `flatlib/chart.py::isDiurnal`）+ 构造期 lon 快照（供 setupSpecial 构造/重算双快照用）。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/lib.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// 1) struct 字段
t = t.replace(
  '    /// 构造时的四轴深拷贝（Python chart.angles 副本；synastry 的 orgAngles 来源）。',
  '    /// 构造时 objects 的 id→lon 快照（Python `setupSpecial` 在构造期置的 `isViaCombust` 等\n' +
    '    /// 只增不清，reinit 后仍需与构造期并集；见 `PerChart::initial_lons`）。\n' +
    '    initial_lons: Vec<(String, f64)>,\n' +
    '    /// 构造时的四轴深拷贝（Python chart.angles 副本；synastry 的 orgAngles 来源）。',
);

// 2) new() 填快照
t = t.replace(
  '        let angles_snapshot = chinese::serialize_angles(&angles_of(&chart));\n        Ok(PerChart {',
  '        let angles_snapshot = chinese::serialize_angles(&angles_of(&chart));\n        let initial_lons: Vec<(String, f64)> = chart["chart"]["objects"]\n' +
    '            .as_array()\n' +
    '            .map(|objects| {\n' +
    '                objects\n' +
    '                    .iter()\n' +
    '                    .filter_map(|obj| Some((obj["id"].as_str()?.to_string(), obj["lon"].as_f64()?)))\n' +
    '                    .collect()\n' +
    '            })\n' +
    '            .unwrap_or_default();\n        Ok(PerChart {',
);
t = t.replace(
  '            org_angles: angles_snapshot,\n            other_angles: None,',
  '            initial_lons,\n            org_angles: angles_snapshot,\n            other_angles: None,',
);

// 3) accessor
t = t.replace(
  '    /// 构造入参（契约层 `map_arguments` 后的旧核心字典；含 `strongRecption` 等 Java 缺省）。',
  '    /// 构造时 objects 的 id→lon 快照（Python `setupSpecial` 构造期取值来源）。\n' +
    '    pub fn initial_lons(&self) -> &[(String, f64)] {\n' +
    '        &self.initial_lons\n' +
    '    }\n\n' +
    '    /// 构造入参（契约层 `map_arguments` 后的旧核心字典；含 `strongRecption` 等 Java 缺省）。',
);

// 4) reinit 末尾补 isDiurnal
t = t.replace(
  '                house["planets"] = json!(planets);\n            }\n        }\n        Ok(())\n    }\n    /// 是否已 relocate',
  '                house["planets"] = json!(planets);\n            }\n        }\n' +
    '        // Python `reinit() -> setupPlanets()` 会重算 `self.isDiurnal`（`perchart.py:1838`）：\n' +
    '        // 用**当前 objects 的 Sun lon/lat** 与**当前 MC**（synastry 换轴前=原 MC）现算。\n' +
    '        let diurnal = {\n' +
    '            let objects = self.chart["chart"]["objects"]\n' +
    '                .as_array()\n' +
    '                .cloned()\n' +
    '                .unwrap_or_default();\n' +
    '            diurnal_with_sect_buffer(&objects, &self.params, self.lat, self.jd, self.lon)\n' +
    '        };\n' +
    '        self.chart["isDiurnal"] = json!(diurnal);\n        Ok(())\n    }\n    /// 是否已 relocate',
);

// 5) helpers：插在 norm360 之前
const helperAnchor = '/// 角度归一（Python angle.norm）。\nfn norm360(v: f64) -> f64 {';
const helpers = [
  '/// flatlib `utils.ascdiff`：赤纬在给定纬度的升落差（度）。',
  'fn asc_diff(decl: f64, lat: f64) -> f64 {',
  '    let delta = decl.to_radians();',
  '    let phi = lat.to_radians();',
  '    let x = delta.tan() * phi.tan();',
  '    if x >= 1.0 {',
  '        return 90.0;',
  '    }',
  '    if x <= -1.0 {',
  '        return -90.0;',
  '    }',
  '    x.asin().to_degrees()',
  '}',
  '',
  '/// flatlib `utils.dnarcs` 的昼弧。',
  'fn diurnal_arc(decl: f64, lat: f64) -> f64 {',
  '    180.0 + 2.0 * asc_diff(decl, lat)',
  '}',
  '',
  '/// flatlib `angle.closestdistance`：有符号最短弧（-180,180]）。',
  'fn closest_distance(angle1: f64, angle2: f64) -> f64 {',
  '    let distance = (angle2 - angle1).rem_euclid(360.0);',
  '    if distance > 180.0 {',
  '        distance - 360.0',
  '    } else {',
  '        distance',
  '    }',
  '}',
  '',
  '/// `flatlib/chart.py::isDiurnal()`：Sun 的赤道坐标是否在地平上（相对 MC 赤经的半昼弧）。',
  'fn chart_is_diurnal(objects: &[Value], lat: f64) -> bool {',
  '    let sun = objects.iter().find(|obj| obj["id"].as_str() == Some("Sun"));',
  '    let mc = objects.iter().find(|obj| obj["id"].as_str() == Some("MC"));',
  '    let (Some(sun), Some(mc)) = (sun, mc) else {',
  '        return false;',
  '    };',
  '    let sun_lon = sun["lon"].as_f64().unwrap_or(0.0);',
  '    let sun_lat = sun["lat"].as_f64().unwrap_or(0.0);',
  '    let mc_lon = mc["lon"].as_f64().unwrap_or(0.0);',
  '    let Ok(session) = horosa_lib::ephemeris::EphemerisSession::new(None) else {',
  '        return false;',
  '    };',
  '    let sun_eq = session.transform_coordinates(sun_lon, sun_lat, -23.44);',
  '    let mc_eq = session.transform_coordinates(mc_lon, 0.0, -23.44);',
  '    let arc = diurnal_arc(sun_eq[1], lat);',
  '    closest_distance(mc_eq[0], sun_eq[0]).abs() <= arc / 2.0 + 0.0003',
  '}',
  '',
  '/// `perchart.py:1654 _diurnalWithSectBuffer`（默认 geo；`ptolemy5` 5° 缓冲；`apparent` 用',
  '/// rise_trans 下一事件判昼）。',
  'fn diurnal_with_sect_buffer(',
  '    objects: &[Value],',
  '    params: &Value,',
  '    lat: f64,',
  '    jd: f64,',
  '    geo_lon: f64,',
  ') -> bool {',
  '    let base = chart_is_diurnal(objects, lat);',
  '    let sect_buffer = params.get("sectBuffer").and_then(Value::as_str).unwrap_or("");',
  '    match sect_buffer {',
  '        "apparent" => {',
  '            if let Ok(session) = horosa_lib::ephemeris::EphemerisSession::new(None) {',
  '                let geo = [geo_lon, lat, 0.0];',
  '                let rise = session.rise_set_transit(jd, 0, 1, geo);',
  '                let set = session.rise_set_transit(jd, 0, 2, geo);',
  '                if let (Ok(rise), Ok(set)) = (rise, set) {',
  '                    // 下一事件是日没 ⇒ 当前在地平上（昼）。',
  '                    return set < rise;',
  '                }',
  '            }',
  '            base',
  '        }',
  '        "ptolemy5" => {',
  '            if base {',
  '                return true;',
  '            }',
  '            let sun = objects.iter().find(|obj| obj["id"].as_str() == Some("Sun"));',
  '            let asc = objects.iter().find(|obj| obj["id"].as_str() == Some("Asc"));',
  '            match (sun, asc) {',
  '                (Some(sun), Some(asc)) => {',
  '                    let sun_lon = sun["lon"].as_f64().unwrap_or(0.0);',
  '                    let asc_lon = asc["lon"].as_f64().unwrap_or(0.0);',
  '                    let distance = ((sun_lon - asc_lon + 180.0).rem_euclid(360.0) - 180.0).abs();',
  '                    distance <= 5.0',
  '                }',
  '                _ => base,',
  '            }',
  '        }',
  '        _ => base,',
  '    }',
  '}',
  '',
  helperAnchor,
].join('\n');
if (!t.includes('fn diurnal_with_sect_buffer(')) {
  if (!t.includes(helperAnchor)) throw new Error('[miss] norm360 anchor');
  t = t.replace(helperAnchor, helpers);
}

writeFileSync(p, t, 'utf8');
console.log('[patch] reinit isDiurnal + initial_lons');
