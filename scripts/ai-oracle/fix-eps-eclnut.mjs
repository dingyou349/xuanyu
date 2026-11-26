/** eps 改为 Swiss ECL_NUT[0]（真黄赤交角，含章动），对齐 Python perchart.py:1921。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/lib.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const oldBlock = [
  '        // Python `eclObliquity = round(swe.calc_ut(jd, ECL_NUT)[0][0], 4)`（perchart.py:1921）。',
  '        let eps = enriched::round4(horosa_lib::astro_engine::calc_obliquity(self.jd));',
].join('\n');
const newBlock = [
  '        // Python `eclObliquity = round(swe.calc_ut(jd, ECL_NUT)[0][0], 4)`（perchart.py:1921）：',
  '        // Swiss ECL_NUT[0] = **真**黄赤交角（含章动），不是 astro_engine::calc_obliquity 的 IAU 平交角。',
  '        let eps = horosa_lib::ephemeris::EphemerisSession::new(None)',
  '            .ok()',
  '            .and_then(|session| session.planet(self.jd, -1, horosa_lib::ephemeris::SWIEPH).ok())',
  '            .map(|ecl_nut| enriched::round4(ecl_nut[0]))',
  '            .unwrap_or(23.4367);',
].join('\n');
if (!t.includes(oldBlock)) {
  console.error('[miss] eps block');
  process.exit(1);
}
t = t.replace(oldBlock, newBlock);
writeFileSync(p, t);
console.log('[ok] eps via ECL_NUT');
