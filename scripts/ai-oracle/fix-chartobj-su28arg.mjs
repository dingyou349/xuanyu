import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.replace('assign_su28(&mut objects, &fixed_star_su28);',
  'let su28_list = fixed_star_su28.as_array().cloned().unwrap_or_default();\n    assign_su28(&mut objects, &su28_list);');
writeFileSync(p, t, 'utf8');
console.log('[patch] su28 list arg');
