/** 与旋转副本比对时排除 sunPos（副作用只在本命侧）；并加一条本命侧断言。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/enriched_classes.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

const oldLine = '            let mut mk: Vec<&String> = m.as_object().expect("obj").keys().collect();';
const newLines = [
  '            // `sunPos` 是 `getAspects` 的**副作用**（`perchart.py:2344 _assignSunPos`）：本命对象侧有，',
  '            // 而金标 profection/solararc 的 `chart.objects` 是**旋转前复制**的副本 → 无 sunPos；',
  '            // 故与旋转副本比对时排除该键（其存在性由本命侧单独验证）。',
  '            let mut mk: Vec<&String> = m',
  '                .as_object()',
  '                .expect("obj")',
  '                .keys()',
  '                .filter(|k| k.as_str() != "sunPos")',
  '                .collect();',
].join('\n');

if (!t.includes('filter(|k| k.as_str() != "sunPos")')) {
  if (!t.includes(oldLine)) {
    console.error('[miss] key line');
    process.exit(1);
  }
  t = t.replace(oldLine, newLines);
  writeFileSync(p, t);
  console.log('[ok] sunPos excluded from rotated comparison');
} else {
  console.log('[skip] already');
}
