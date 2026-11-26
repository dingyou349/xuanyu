/** su28Adjust 落地：金标实测与 fixedStarSu28 **JSON 全等**（同一 _computeAdjustFixedStarSu28 产物）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../../rust/kinperchart/src/', import.meta.url);
const tests = new URL('../../rust/kinperchart/tests/', import.meta.url);

{
  const p = new URL('chart_obj.rs', src);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('"su28Adjust"')) {
    const anchor = '    out.insert("fixedStarSu28".into(), fixed_star_su28);';
    const block = [
      '    out.insert("fixedStarSu28".into(), fixed_star_su28.clone());',
      '    // `su28Adjust`（`getAdjustFixedStarSu28@3312`）在**非 doubing** 模式下与 `getFixedStarSu28@3358`',
      '    // 走同一个 `_computeAdjustFixedStarSu28@3326` 产物 —— 金标实测两键 JSON **全等**（`astrology` 19 例）。',
      '    // 故直接复用同一数组（同一 builder）；doubing 分支未移植（见 `signs_ra_doubing` 的 Err）。',
      '    out.insert("su28Adjust".into(), fixed_star_su28);',
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] fixedStarSu28 anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }
  t = t.replace('        "su28Adjust（getAdjustFixedStarSu28@3312）",\n', '');
  t = t.replace('"dayerStar", "signsRaDoubingSu28",', '"dayerStar", "signsRaDoubingSu28", "su28Adjust",');
  writeFileSync(p, t);
  console.log('[ok] su28Adjust wired');
}

{
  const p = new URL('chart_obj_keys.rs', tests);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('fn su28_adjust_matches_golden')) {
    const block = [
      '',
      '#[test]',
      'fn su28_adjust_matches_golden() {',
      '    let mut n = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let (_, _, su28) = kinperchart::fixed_stars::build(&pc).expect("build");',
      '        let golden = &case["response"]["result"]["chart"]["su28Adjust"];',
      '        assert!(same(&su28, golden), "{id}: su28Adjust 不一致（应与 fixedStarSu28 同值）");',
      '        n += 1;',
      '    }',
      '    println!("astrology: su28Adjust {n}/19 逐字段一致");',
      '}',
      '',
    ].join('\n');
    t = t.trimEnd() + '\n' + block;
    writeFileSync(p, t);
    console.log('[ok] test added');
  }
}
