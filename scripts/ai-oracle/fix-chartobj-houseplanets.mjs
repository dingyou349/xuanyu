import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.replace('let mapped = crate::house_planets_map(&objs_of_base(base), &houses, tradition);',
  'let raw_objects = inner["objects"].as_array().cloned().unwrap_or_default();\n    let mapped = crate::house_planets_map(&raw_objects, &houses, tradition);');
writeFileSync(p, t, 'utf8');
console.log('[patch] house_planets_map arg');
