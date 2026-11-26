import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const old = [
  '    if let Some(asc_lon) = asc_sign_lon {',
  '        if let Some(chart) = out.get_mut("chart") {',
  '            override_house_rulers(chart, asc_lon);',
  '        }',
  '    }',
  '    out.insert(',
  '        "aspects".into(),',
].join('\n');
const neu = [
  '    out.insert(',
  '        "aspects".into(),',
].join('\n');
if (!t.includes(old)) throw new Error('[miss] leftover2');
t = t.replace(old, neu);
t = t.replace('    out.insert("chart".into(), pc.chart_obj().map_err(engine_err)?); // relative chart\n', '    out.insert("chart".into(), chart);\n');
writeFileSync(p, t, 'utf8');
console.log('[patch] leftover2 removed');
