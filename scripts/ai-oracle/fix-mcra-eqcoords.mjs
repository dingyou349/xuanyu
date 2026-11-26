/** mcRA 改为 Python `utils.eqCoords(mc.lon, 0)`（固定 ε=23.44，perchart.py:3086）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/lib.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const oldBlock = [
  '        let mc_ra = objects',
  '            .iter()',
  '            .find(|o| o["id"].as_str() == Some("MC"))',
  '            .and_then(|o| o["ra"].as_f64())',
  '            .unwrap_or(0.0);',
].join('\n');
const newBlock = [
  '        // Python `PerChart.isAboveHorizon`（perchart.py:3080-3087）用的是',
  '        // `utils.eqCoords(mc.lon, 0)`（flatlib/utils.py:91 → `cotrans(lon,0,1,-23.44)`），',
  '        // **不是** MC 对象自带的 `ra`（后者含黄纬，二者差可达数度）。',
  '        let mc_ra = objects',
  '            .iter()',
  '            .find(|o| o["id"].as_str() == Some("MC"))',
  '            .and_then(|o| o["lon"].as_f64())',
  '            .map(enriched::eq_coords_ra)',
  '            .unwrap_or(0.0);',
].join('\n');
if (!t.includes(oldBlock)) {
  console.error('[miss] mc_ra block');
  process.exit(1);
}
t = t.replace(oldBlock, newBlock);
writeFileSync(p, t);
console.log('[ok] lib.rs mc_ra fixed');

// enriched.rs 追加 eq_coords_ra
{
  const e = new URL('../../rust/kinperchart/src/enriched.rs', import.meta.url);
  let s = readFileSync(e, 'utf8');
  if (!s.includes('pub fn eq_coords_ra')) {
    const anchor = '/// `flatlib/utils.isAboveHorizon(ra, decl, mcRA, lat)`。';
    const add = [
      '/// `flatlib/utils.py:91 eqCoords(lon, lat)` 的 RA 分量：`cotrans(..., -23.44)`。',
      '/// 赤纬用固定 23.44°（Python 常量 `ECLI2EQ_OBLIQUITY = -23.44`），而 RA 与 ε 符号无关，',
      '/// 故 `atan2(sinλ·cosε, cosλ)` 即精确等价（黄纬按 0 处理，同 `eqCoords(mc.lon, 0)`）。',
      'pub fn eq_coords_ra(lon: f64) -> f64 {',
      '    let lambda = lon.to_radians();',
      '    let eps = 23.44_f64.to_radians();',
      '    lambda',
      '        .sin()',
      '        .mul_add(eps.cos(), 0.0)',
      '        .atan2(lambda.cos())',
      '        .to_degrees()',
      '        .rem_euclid(360.0)',
      '}',
      '',
      anchor,
    ].join('\n');
    if (!s.includes(anchor)) {
      console.error('[miss] enriched anchor');
      process.exit(1);
    }
    s = s.replace(anchor, add);
    writeFileSync(e, s);
    console.log('[ok] enriched::eq_coords_ra');
  }
}
