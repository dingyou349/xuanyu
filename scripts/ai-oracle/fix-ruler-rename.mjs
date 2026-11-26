import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.split('house1_sign_index').join('asc_sign_index');
writeFileSync(p, t, 'utf8');
console.log('[patch] rename rest');
