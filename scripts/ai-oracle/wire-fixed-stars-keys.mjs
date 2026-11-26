/** chart_obj 接入 fixedStars / stars / fixedStarSu28 三键 + 对应金标测试。 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../../rust/kinperchart/src/', import.meta.url);
const tests = new URL('../../rust/kinperchart/tests/', import.meta.url);

// ── chart_obj.rs ──
{
  let t = readFileSync(new URL('chart_obj.rs', src), 'utf8');
  const anchor = '    out.insert("signsRA".into(), signs_ra());';
  const block = [
    '    // 三键同源（`fixed_stars::build`：67 恒星 + 逐体星组 + 28 宿锚星）。',
    '    let (stars_rows, fixed_stars, fixed_star_su28) = crate::fixed_stars::build(base)?;',
    '    out.insert("stars".into(), stars_rows);',
    '    out.insert("fixedStars".into(), fixed_stars);',
    '    out.insert("fixedStarSu28".into(), fixed_star_su28);',
    anchor,
  ].join('\n');
  if (!t.includes('crate::fixed_stars::build')) {
    if (!t.includes(anchor)) {
      console.error('[miss] chart_obj anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }
  // 缺口/就绪清单更新
  t = t.replace('        "stars（getStars@2484，67 恒星+入宿）",\n', '');
  t = t.replace('        "fixedStarSu28（getFixedStarSu28@3358）",\n', '');
  t = t.replace('        "fixedStars（getFixedStars@3408）",\n', '');
  t = t.replace('        "signsRA", "dayofweek",\n    ];', '        "signsRA", "dayofweek", "stars", "fixedStars", "fixedStarSu28",\n    ];');
  writeFileSync(new URL('chart_obj.rs', src), t);
  console.log('[ok] chart_obj wired 3 keys');
}

// ── tests/chart_obj_keys.rs 追加三键测试 ──
{
  const p = new URL('chart_obj_keys.rs', tests);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('fn fixed_stars_67_match_golden')) {
    const extra = [
      '',
      '/// 67 恒星：逐条比 `id/name/lon/lat/ra/decl/sign/signlon/mag/azimuth` 与 67 条计数。',
      '#[test]',
      'fn fixed_stars_67_match_golden() {',
      '    let mut checked = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let (_, fixed, _) = kinperchart::fixed_stars::build(&pc).expect("build");',
      '        let golden = &case["response"]["result"]["chart"]["fixedStars"];',
      '        assert_eq!(fixed.as_array().map(|a| a.len()), Some(67), "{id}: fixedStars 必须 67 条");',
      '        assert!(same(&fixed, golden), "{id}: fixedStars 不一致\\n  实际={}\\n  金标={}", fixed, golden);',
      '        checked += 1;',
      '    }',
      '    println!("astrology: fixedStars {checked}/19 逐字段一致");',
      '}',
      '',
      '/// `stars`：逐体星组。',
      '#[test]',
      'fn stars_match_golden() {',
      '    let mut checked = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let (rows, _, _) = kinperchart::fixed_stars::build(&pc).expect("build");',
      '        let golden = &case["response"]["result"]["chart"]["stars"];',
      '        assert!(same(&rows, golden), "{id}: stars 不一致\\n  实际={}\\n  金标={}", rows, golden);',
      '        checked += 1;',
      '    }',
      '    println!("astrology: stars {checked}/19 逐字段一致");',
      '}',
      '',
      '/// 28 宿锚星。',
      '#[test]',
      'fn fixed_star_su28_match_golden() {',
      '    let mut checked = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let (_, _, su28) = kinperchart::fixed_stars::build(&pc).expect("build");',
      '        let golden = &case["response"]["result"]["chart"]["fixedStarSu28"];',
      '        assert_eq!(su28.as_array().map(|a| a.len()), Some(28), "{id}: fixedStarSu28 必须 28 条");',
      '        assert!(same(&su28, golden), "{id}: fixedStarSu28 不一致\\n  实际={}\\n  金标={}", su28, golden);',
      '        checked += 1;',
      '    }',
      '    println!("astrology: fixedStarSu28 {checked}/19 逐字段一致");',
      '}',
      '',
    ].join('\n');
    t = t.trimEnd() + '\n' + extra;
    writeFileSync(p, t);
    console.log('[ok] tests added');
  }
}
