/** RA 按 flatlib `cotrans(lon,lat,-23.44)` 复刻（固定 ε），decl 等仍用 Swiss（保持不对称）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) 追加 RA 复刻函数
if (!t.includes('fn flatlib_ra')) {
  const anchor = 'fn norm(x: f64) -> f64 {';
  const add = [
    '/// flatlib 的 RA 换算（`flatlib/utils.py:91-92` → `swisseph.cotrans([lon,lat,1],',
    '/// `const.ECLI2EQ_OBLIQUITY)`，而 `const.py:620 ECLI2EQ_OBLIQUITY = -23.44`）。',
    '///',
    '/// **禁止用其它 ε 去凑金标**：这里严格是常数 **23.44°**（无章动、非当日真交角）。',
    '/// **函数内不对称（勿统一）**：本 crate 的 `ra` 走这条 flatlib 路径，而 `lon/lat/decl/',
    '/// azimuth/altitudeTrue/altitudeAppa` 继续用 Swiss（金标实测这些与 Swiss 逐位相等，',
    '/// 只有 `ra` 与之差整 0.004°，正是「固定 ε vs 当日真 ε」的量级）。',
    'fn flatlib_ra(lon: f64, lat: f64) -> f64 {',
    '    let eps = 23.44_f64.to_radians();',
    '    let lambda = lon.to_radians();',
    '    let beta = lat.to_radians();',
    '    let y = lambda.sin() * eps.cos() - beta.tan() * eps.sin();',
    '    let x = lambda.cos();',
    '    y.atan2(x).to_degrees().rem_euclid(360.0)',
    '}',
    '',
    anchor,
  ].join('\n');
  if (!t.includes(anchor)) {
    console.error('[miss] norm anchor');
    process.exit(1);
  }
  t = t.replace(anchor, add);
}

// 2) 67 星：ra 用 flatlib 复刻（覆盖 Swiss 的 eq[0]）
t = t.replace(
  `        unique.insert(
            id,
            json!({`,
  `        let ra_flatlib = flatlib_ra(pos[0], pos[1]);
        unique.insert(
            id,
            json!({`,
);
t = t.replace('                "ra": eq[0],\n                "decl": eq[1],', '                "ra": ra_flatlib,\n                "decl": eq[1],');

// 3) su28：同样替换
t = t.replace(
  `        su28.push(json!({`,
  `        let ra_flatlib = flatlib_ra(pos[0], pos[1]);
        su28.push(json!({`,
);
t = t.replace('            "ra": eq[0],\n            "decl": eq[1],', '            "ra": ra_flatlib,\n            "decl": eq[1],');

writeFileSync(p, t);
console.log('[ok] flatlib RA wired into fixedStars + fixedStarSu28');
