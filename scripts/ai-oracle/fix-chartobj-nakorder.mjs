import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.replace('    sort_by_lon(&mut objects);\n    out.insert("objects".into(), Value::Array(objects));',
  '    sort_by_lon(&mut objects);\n    // 恒星黄道 nakshatras 需在 objects 移入 out 之前算（`perchart.py:2114`）。\n    let nakshatras_value = nakshatras_map(&objects);\n    out.insert("objects".into(), Value::Array(objects));');
t = t.replace('out.insert("nakshatras".into(), nakshatras_map(&objects));', 'out.insert("nakshatras".into(), nakshatras_value);');
writeFileSync(p, t, 'utf8');
console.log('[patch] nakshatras ordering');
