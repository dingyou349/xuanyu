import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
t = t.replace('session.transform_coordinates(lon, 0.0, -23.4392911)', 'session.transform_coordinates(lon, 0.0, -23.44)');
t = t.replace('cotrans(lon, 0, ECLI2EQ_OBLIQUITY=-23.4392911)', 'cotrans(lon, 0, ECLI2EQ_OBLIQUITY=-23.44)');
writeFileSync(p, t, 'utf8');
console.log('[patch] obliquity -23.44');
