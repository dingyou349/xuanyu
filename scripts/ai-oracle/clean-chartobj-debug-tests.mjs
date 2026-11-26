import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
for (const name of ['debug_objects_ids', 'debug_houses_h2']) {
  const marker = '\n#[test]\nfn ' + name + '() {';
  const i = t.indexOf(marker);
  if (i < 0) continue;
  const next = t.indexOf('\n#[test]\n', i + marker.length);
  const end = next < 0 ? t.length : next;
  t = t.slice(0, i) + t.slice(end);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] remove debug tests');
