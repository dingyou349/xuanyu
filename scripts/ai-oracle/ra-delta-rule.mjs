/**
 * RA 按 perchart.py 源码落：Swiss eq[0] + delta=0.004 规则 + WEI/GUI 年份修正。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../../rust/kinperchart/src/', import.meta.url);

{
  const p = new URL('fixed_stars.rs', src);
  let t = readFileSync(p, 'utf8');

  // 1) 用 Python 规则替换 flatlib_ra
  const start = t.indexOf('/// flatlib 的 RA 换算');
  const end = t.indexOf('fn norm(x: f64) -> f64 {');
  if (start < 0 || end < 0) {
    console.error('[miss] flatlib_ra block');
    process.exit(1);
  }
  const repl = [
    '/// RA 修正：严格照 `astropy/astrostudy/perchart.py` 的旧核心实现。',
    '///',
    '/// - 基础值 = **Swiss** `swe_fixstar`(UT)+`EQUATORIAL` 的 `eq[0]`（**不是** flatlib cotrans；',
    '///   cotrans(−23.44) 只是数值上巧合接近，已实测两例反证）；',
    '/// - 统一 `delta = 0.004`（`perchart.py:3330`、`:3199`）：`90 <= ra < 270 → ra − 0.004`，否则 `ra + 0.004`；',
    '/// - **两处人为年份修正**（`perchart.py:3336-3347`，仅 `START_WEI=,41Ari` 与 `START_GUI=,etCnc`）：',
    '///   `y<=2000`: `,41Ari: ra − 0.000053625*(y+2000) − 1.4175`、`,etCnc: ra − 0.000255*(y+2000) + 0.7425`；',
    '///   `y>2000` : `,41Ari: ra − 0.00003*(y−2000) − 1.632`、`,etCnc: ra − 0.0001725*(y−2000) − 0.2775`。',
    '///   **这是旧核心人为修正，勿当 bug 删除**（与 `gender` 恒男、`tiaowen_text` 占位、`beforeDirection` 全 `[]`、',
    '///   `fixedStars` 67 不去重、`beiji` 跳过 Polaris 同属一类「旧核心行为」）。',
    '///',
    '/// 函数内不对称（勿统一）：`ra` 走本函数，`decl/azimuth/altitude*` 仍用 Swiss UT 原值。',
    'fn ra_with_python_delta(eq_ra: f64, id: Option<&str>, year: i32) -> f64 {',
    '    let mut ra = eq_ra;',
    '    if let Some(id) = id {',
    '        let y = year as f64;',
    '        if id == ",41Ari" {',
    '            ra = if year <= 2000 {',
    '                ra - 0.000053625 * (y + 2000.0) - 1.4175',
    '            } else {',
    '                ra - 0.00003 * (y - 2000.0) - 1.632',
    '            };',
    '        } else if id == ",etCnc" {',
    '            ra = if year <= 2000 {',
    '                ra - 0.000255 * (y + 2000.0) + 0.7425',
    '            } else {',
    '                ra - 0.0001725 * (y - 2000.0) - 0.2775',
    '            };',
    '        }',
    '    }',
    '    // `90 <= star.ra < 270 → −delta`，否则 `+delta`（Python 用**修正后**的 ra 判区间）。',
    '    let delta = 0.004;',
    '    if (90.0..270.0).contains(&ra) {',
    '        ra - delta',
    '    } else {',
    '        ra + delta',
    '    }',
    '}',
    '',
    'fn norm(x: f64) -> f64 {',
  ].join('\n');
  t = t.slice(0, start) + repl + t.slice(end + 'fn norm(x: f64) -> f64 {'.length);

  // 2) 调用点：67 星 / su28 / beidou → ra_with_python_delta
  t = t.replace('        let ra_flatlib = flatlib_ra(pos[0], pos[1]);\n        unique.insert(', '        let ra = ra_with_python_delta(eq[0], Some(id), year);\n        unique.insert(');
  t = t.replace('                "ra": ra_flatlib,\n                "decl": eq[1],', '                "ra": ra,\n                "decl": eq[1],');
  t = t.replace('        let ra_flatlib = flatlib_ra(pos[0], pos[1]);\n        su28.push(json!({', '        let ra = ra_with_python_delta(eq[0], Some(anchor), year);\n        su28.push(json!({');
  t = t.replace('            "ra": ra_flatlib,\n            "decl": eq[1],', '            "ra": ra,\n            "decl": eq[1],');

  // 3) year：从 params.date 取年份
  t = t.replace(
    '    let by_mag = q.get("starOrbMode").and_then(Value::as_str) == Some("byMagnitude");',
    '    let by_mag = q.get("starOrbMode").and_then(Value::as_str) == Some("byMagnitude");\n    // `self.year`：出生年份 int（用于 START_WEI/START_GUI 的年代修正）。\n    let year: i32 = q\n        .get("date")\n        .and_then(Value::as_str)\n        .and_then(|d| d.get(0..4))\n        .and_then(|y| y.parse().ok())\n        .unwrap_or(2000);',
  );

  // 4) beidou_beiji 里也用同一规则
  t = t.replace('            "ra": flatlib_ra(pos[0], pos[1]),', '            "ra": ra_with_python_delta(eq[0], Some(id), year),');
  t = t.replace(
    '    let south = truthy(q.get("southchart")) && lat < 0.0;',
    '    let south = truthy(q.get("southchart")) && lat < 0.0;\n    let year: i32 = q\n        .get("date")\n        .and_then(Value::as_str)\n        .and_then(|d| d.get(0..4))\n        .and_then(|y| y.parse().ok())\n        .unwrap_or(2000);',
  );

  writeFileSync(p, t);
  console.log('[ok] RA delta rule wired');
}
