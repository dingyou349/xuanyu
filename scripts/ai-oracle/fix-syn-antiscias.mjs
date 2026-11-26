import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const anchor = '    apply_via_combusta(&mut inner_chart, inner.initial_lons(), &inner_data);\n    apply_via_combusta(&mut outer_chart, outer.initial_lons(), &outer_data);';
const neu = [
  '    apply_via_combusta(&mut inner_chart, inner.initial_lons(), &inner_data);',
  '    apply_via_combusta(&mut outer_chart, outer.initial_lons(), &outer_data);',
  '    // Python `getAntiscia` 在 getChartObj 时现算，且 `_getSameSignlonObj` 会读**换轴后**的角度；',
  '    // 故 antiscias 也必须用最终盘重算（对象富化字段仍是 reinit 快照）。',
  '    if let (Some(map_i), Some(map_o)) = (inner_chart.as_object_mut(), outer_chart.as_object_mut()) {',
  '        map_i.insert("antiscias".into(), kinperchart::chart_obj::antiscias_of(&inner));',
  '        map_o.insert("antiscias".into(), kinperchart::chart_obj::antiscias_of(&outer));',
  '    }',
].join('\n');
if (!t.includes('antiscias_of(&inner)')) {
  if (!t.includes(anchor)) throw new Error('[miss] via comb anchor');
  t = t.replace(anchor, neu);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] refresh antiscias for synastry');
