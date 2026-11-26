/** 修 movedir（按 |lonspeed|<0.0003 判 Stationary，角点不带）+ 加 sunPos（仅本命侧）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/enrich_all.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// ── 1) movedir：把「仅中点缺键时补」改为「所有非角点按 Python movement() 覆盖」 ──
const oldMovedir = [
  '        // 移动方向（Python `setupPlanets`: `planet.movedir = planet.movement()`）',
  '        if ["MoonSun", "SaturnMars", "JupiterVenus"].contains(&id) && !map.contains_key("movedir") {',
  '            let speed = obj.lonspeed;',
  '            let movedir = if speed.abs() < 0.0003 {',
  '                "Stationary"',
  '            } else if speed > 0.0 {',
  '                "Direct"',
  '            } else {',
  '                "Retrograde"',
  '            };',
  '            map.insert("movedir".into(), json!(movedir));',
  '        }',
].join('\n');
const newMovedir = [
  '        // 移动方向（`flatlib/object.py:149-159 movement()`）：',
  '        // **按 `abs(lonspeed) < 0.0003` 判 Stationary**（0 速度的 Pars Fortuna/Purple Clouds/',
  '        // MoonSun/SaturnMars/JupiterVenus 都是 Stationary，**不是 Direct**）；>0 Direct、<0 Retrograde。',
  '        // 角点（Asc/IC/Desc/MC）在 Python 里是 `Generic`，**不带 `movedir` 键**——若引擎给了也删掉。',
  '        if ["Asc", "Desc", "MC", "IC"].contains(&id) {',
  '            map.remove("movedir");',
  '        } else {',
  '            let speed = obj.lonspeed;',
  '            let movedir = if speed.abs() < 0.0003 {',
  '                "Stationary"',
  '            } else if speed > 0.0 {',
  '                "Direct"',
  '            } else {',
  '                "Retrograde"',
  '            };',
  '            map.insert("movedir".into(), json!(movedir));',
  '        }',
].join('\n');
if (!t.includes(oldMovedir)) {
  console.error('[miss] movedir block');
  process.exit(1);
}
t = t.replace(oldMovedir, newMovedir);

// ── 2) sunPos：只在本命侧（enriched_objects 的后处理）加；旋转副本不加 ──
const sunPosAnchor = '    Ok(Value::Array(objs52))\n}';
const sunPosBlock = [
  '    // ── `sunPos`：`getAspects` 的**副作用**（`perchart.py:2344-2372 _assignSunPos`）──',
  '    // 关键顺序（金标实测）：`solararc/planetaryarc` 的 `natalChart.chart.objects` **有** `sunPos`，',
  '    // 而同响应的 `result.chart.objects`（pChart 副本，复制发生在 `getAspects` 之前）**没有**。',
  '    // ⇒ 只能加在「本命对象」这一侧；`enrich_chart_objects`（旋转/派生盘）绝不加。',
  '    // 阈值：cazimi = 17′、combust = 8.5°、sunbeams = 17.0°（`perchart.py:837-839`）。',
  '    const LIST_OBJECTS_HAS_SUNPOS: [&\'static str; 24] = [',
  '        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",',
  '        "Pluto", "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon",',
  '        "Purple Clouds", "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",',
  '    ];',
  '    let sun_lon_for_pos = objs.iter().find(|o| o.id == "Sun").map(|o| o.lon).unwrap_or(0.0);',
  '    for (idx, item) in objs52.iter_mut().enumerate() {',
  '        let Some(obj) = objs.get(idx) else { continue };',
  '        if obj.id == "Sun" || !LIST_OBJECTS_HAS_SUNPOS.contains(&obj.id.as_str()) {',
  '            continue;',
  '        }',
  '        let elong = (((obj.lon - sun_lon_for_pos + 180.0).rem_euclid(360.0)) - 180.0).abs();',
  '        let sunpos = if elong < 17.0 / 60.0 {',
  '            Some("Cazimi")',
  '        } else if elong < 8.5 {',
  '            Some("Combust")',
  '        } else if elong < 17.0 {',
  '            Some("Sunbeams")',
  '        } else {',
  '            None',
  '        };',
  '        if let (Some(sp), Some(map)) = (sunpos, item.as_object_mut()) {',
  '            map.insert("sunPos".into(), json!(sp));',
  '        }',
  '    }',
  sunPosAnchor,
].join('\n');
if (!t.includes(sunPosAnchor)) {
  console.error('[miss] sunPos anchor');
  process.exit(1);
}
t = t.replace(sunPosAnchor, sunPosBlock);

writeFileSync(p, t);
console.log('[ok] movedir + sunPos');
