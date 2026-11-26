/** 追加 dayerStar 金标验证测试（纯函数：dayer_star_for(jdn) vs 金标 dayerStar）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
if (!t.includes('fn dayer_star_matches_golden')) {
  const block = [
    '',
    '#[test]',
    'fn dayer_star_matches_golden() {',
    '    let mut n = 0;',
    '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
    '        let id = case["id"].as_str().unwrap_or("?");',
    '        let chart = &case["response"]["result"]["chart"];',
    '        let jdn = chart["date"]["date"]["jdn"].as_i64().expect("jdn");',
    '        let mine = kinperchart::dayer::dayer_star_for(jdn);',
    '        let golden = chart["dayerStar"].as_str().unwrap_or("");',
    '        assert_eq!(mine, golden, "{id}: dayerStar 不一致（jdn={jdn}）");',
    '        n += 1;',
    '    }',
    '    println!("astrology: dayerStar {n}/19 逐字段一致");',
    '}',
    '',
  ].join('\n');
  t = t.trimEnd() + '\n' + block;
  writeFileSync(p, t);
  console.log('[ok] dayerStar test added');
}
