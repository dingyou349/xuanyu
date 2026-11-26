/** chart_obj 收口三：isDiurnal 取顶层 + houses.planets 用 setupPlanets 名单 + 临时 id 对比测试。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) isDiurnal：Python self.isDiurnal 在 chart 顶层（chart()["isDiurnal"]），不在 chart()["chart"] 内。
t = t.replace(
  '    out.insert("isDiurnal".into(), inner["isDiurnal"].clone());',
  '    // Python self.isDiurnal（perchart.py:2116）在 chart 顶层，不在 chart()["chart"] 内。\n    out.insert("isDiurnal".into(), chart["isDiurnal"].clone());',
);

// 2) houses.planets：Python setupPlanets 的名单顺序（七政 + 非传统天/海/冥），不是引擎的「全部 Planet」
const housesAnchor = '    let mut houses = inner["houses"].as_array().cloned().unwrap_or_default();\n    sort_by_lon(&mut houses);\n    out.insert("houses".into(), Value::Array(houses));';
const housesReplacement = [
  '    let mut houses = inner["houses"].as_array().cloned().unwrap_or_default();',
  '    // Python setupPlanets 只把 planets 名单（七政 + 非传统盘天/海/冥）写进 house.planets；',
  '    // 引擎 construction 的 house.planets 含小行星等，须按名单重算（与 reinit() 同源口径）。',
  '    let tradition = base.params().get("tradition").and_then(Value::as_bool).unwrap_or(false);',
  '    let mapped = crate::house_planets_map(&objs_of_base(base), &houses, tradition);',
  '    for house in houses.iter_mut() {',
  '        let Some(id) = house["id"].as_str().map(str::to_string) else { continue };',
  '        let planets: Vec<String> = mapped',
  '            .iter()',
  '            .filter(|(_, hid)| *hid == id)',
  '            .map(|(pid, _)| pid.clone())',
  '            .collect();',
  '        house["planets"] = json!(planets);',
  '    }',
  '    sort_by_lon(&mut houses);',
  '    out.insert("houses".into(), Value::Array(houses));',
].join('\n');
if (!t.includes('crate::house_planets_map')) {
  if (!t.includes(housesAnchor)) throw new Error('[miss] houses anchor');
  t = t.replace(housesAnchor, housesReplacement);
}

writeFileSync(p, t, 'utf8');
console.log('[patch] chart_obj isDiurnal + house planets');

// 3) 临时诊断：打印 b01 的 objects id 集合差集
const tp = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let tt = readFileSync(tp, 'utf8');
if (!tt.includes('fn debug_objects_ids')) {
  tt += [
    '',
    '#[test]',
    'fn debug_objects_ids() {',
    '    for case in golden_cases().iter().filter(|c| c["status"] == 200).take(1) {',
    '        let pc = PerChart::new(&args_of(case)).expect("new");',
    '        let mine = pc.chart_obj().expect("chart_obj");',
    '        let golden = &case["response"]["result"]["chart"]["objects"];',
    '        let ids = |v: &Value| v.as_array().cloned().unwrap_or_default().iter().map(|o| o["id"].as_str().unwrap_or("").to_string()).collect::<Vec<_>>();',
    '        let (a, b) = (ids(&mine["objects"]), ids(golden));',
    '        println!("实际({})={:?}", a.len(), a);',
    '        println!("金标({})={:?}", b.len(), b);',
    '        let missing: Vec<&String> = b.iter().filter(|id| !a.contains(id)).collect();',
    '        let extra: Vec<&String> = a.iter().filter(|id| !b.contains(id)).collect();',
    '        println!("金标有实际无: {missing:?}");',
    '        println!("实际有金标无: {extra:?}");',
    '    }',
    '}',
    '',
  ].join('\n');
}
writeFileSync(tp, tt, 'utf8');
console.log('[patch] debug_objects_ids');
