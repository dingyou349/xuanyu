import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/horosa-engine/src/contract/astro_relative.rs', import.meta.url);
let t = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const anchor = [
  '        for key in ["lon", "sign", "signlon"] {',
  '            target[key] = angle[key].clone();',
  '        }',
  '    }',
  '}',
].join('\n');
const neu = [
  '        for key in ["lon", "sign", "signlon"] {',
  '            target[key] = angle[key].clone();',
  '        }',
  '    }',
  '    // Python getChartObj 在换轴之后才 `objs.sort(key=takeLon)`（稳定排序）。',
  '    objects.sort_by(|a, b| {',
  '        a["lon"]',
  '            .as_f64()',
  '            .unwrap_or(0.0)',
  '            .total_cmp(&b["lon"].as_f64().unwrap_or(0.0))',
  '    });',
  '}',
].join('\n');
if (!t.includes('换轴之后才')) {
  if (!t.includes(anchor)) throw new Error('[miss] patch_angle tail');
  t = t.replace(anchor, neu);
}
writeFileSync(p, t, 'utf8');
console.log('[patch] re-sort objects after angle patch');
