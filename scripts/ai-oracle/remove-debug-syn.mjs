import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const start = t.indexOf('    #[test]\n    fn debug_synastry_inner_fields()');
if (start >= 0) {
  const next = t.indexOf('    #[test]', start + 20);
  t = t.slice(0, start) + t.slice(next);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] debug test removed');
