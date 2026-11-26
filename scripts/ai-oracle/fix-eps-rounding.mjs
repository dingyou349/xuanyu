/** 修 eps 计算：calc_obliquity 返回 f64（非 Result），用半偶 round4。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);
const lines = (a) => a.join('\n');

{
  const p = new URL('enriched.rs', base);
  let t = readFileSync(p, 'utf8');
  if (t.includes('fn round4(v: f64) -> f64 {')) {
    t = t.replace('fn round4(v: f64) -> f64 {', 'pub(crate) fn round4(v: f64) -> f64 {');
    writeFileSync(p, t);
    console.log('[ok] enriched::round4 pub(crate)');
  }
}

{
  const p = new URL('lib.rs', base);
  let t = readFileSync(p, 'utf8');
  const oldBlock = lines([
    '        let eps = horosa_lib::astro_engine::calc_obliquity(self.jd)',
    '            .map(|v| (v * 10000.0).round() / 10000.0)',
    '            .unwrap_or(23.4367);',
  ]);
  const newBlock = lines([
    '        // Python `eclObliquity = round(swe.calc_ut(jd, ECL_NUT)[0][0], 4)`（perchart.py:1921）。',
    '        let eps = enriched::round4(horosa_lib::astro_engine::calc_obliquity(self.jd));',
  ]);
  if (!t.includes(oldBlock)) {
    console.error('[miss] eps block');
    process.exit(1);
  }
  t = t.replace(oldBlock, newBlock);
  writeFileSync(p, t);
  console.log('[ok] lib.rs eps fixed');
}
