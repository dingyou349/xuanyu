/** 交付 1 第 1 步：signsRaDoubingSu28 真分支（非 doubing → []；doubing → Err 缺口）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../../rust/kinperchart/src/', import.meta.url);
const tests = new URL('../../rust/kinperchart/tests/', import.meta.url);

{
  const p = new URL('chart_obj.rs', src);
  let t = readFileSync(p, 'utf8');

  // 1) 追加两个函数（真分支 + 测试用包装）
  if (!t.includes('pub fn signs_ra_doubing')) {
    const anchor = '/// 26 键 `chart` 对象。未移植段返回 `Err`（列明缺口与 Python 行号）。';
    const block = [
      '/// `getDoubingSu28SignsRA`（`perchart.py:2143-2157`）。',
      '///',
      '/// 源码**第一行**即 `if not self.isDoubingSu28: return []`（`:2145-2146`），而',
      '/// `isDoubingSu28 = (su28Mode == SU28_MODE_DOUBING)`（`:1099`）——金标 19 例 `params.doubingSu28 = 0`，',
      '/// 故该键在金标上恒为 `[]`。这里保持**真分支**（不硬编码空数组）：',
      '/// - 非 doubing → `Ok([])`；',
      '/// - doubing（LiCun 起度 `eastRa` 未移植）→ `Err`，**显式失败而非静默错值**',
      '///   （Python 侧 `eastRa is None` 时会 `TypeError`，见 `:2148`）。',
      'pub fn signs_ra_doubing(base: &PerChart) -> Result<Value, String> {',
      '    let q = base.params();',
      '    // `su28Mode`/`doubingSu28` 开关（`perchart.py:1099`）；金标取值 0/缺省 = 非 doubing。',
      '    let is_doubing = q',
      '        .get("doubingSu28")',
      '        .map(|v| {',
      '            v.as_i64() == Some(1)',
      '                || v.as_str() == Some("1")',
      '                || v.as_str() == Some("doubing")',
      '        })',
      '        .unwrap_or(false);',
      '    if !is_doubing {',
      '        return Ok(json!([]));',
      '    }',
      '    Err("signsRaDoubingSu28: doubing 模式（guo74.py:100-160 LiCun 起度 / eastRa）未移植；\\',
      '         Python 侧 eastRa 为 None 时会 TypeError（perchart.py:2148），按缺口记账"',
      '        .into())',
      '}',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] chart_obj anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }

  // 2) chart_obj 里接入（放在 signsRA 之后，键序与金标一致）
  if (!t.includes('signsRaDoubingSu28".into()' + '')) {
    const anchor = '    out.insert("signsRA".into(), signs_ra());';
    if (t.includes(anchor)) {
      t = t.replace(
        anchor,
        '    out.insert("signsRA".into(), signs_ra());\n    out.insert("signsRaDoubingSu28".into(), signs_ra_doubing(base)?);',
      );
    }
  }
  // 3) 缺口清单移除
  t = t.replace('        "signsRaDoubingSu28（getDoubingSu28SignsRA@2143）",\n', '');
  t = t.replace('"signsRA", "dayofweek", "dayerStar",', '"signsRA", "dayofweek", "dayerStar", "signsRaDoubingSu28",');
  writeFileSync(p, t);
  console.log('[ok] signsRaDoubingSu28 wired');
}

{
  const p = new URL('chart_obj_keys.rs', tests);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('fn signs_ra_doubing_matches_golden')) {
    const block = [
      '',
      '#[test]',
      'fn signs_ra_doubing_matches_golden() {',
      '    let mut n = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let mine = kinperchart::chart_obj::signs_ra_doubing(&pc).expect("doubing");',
      '        let golden = &case["response"]["result"]["chart"]["signsRaDoubingSu28"];',
      '        assert!(same(&mine, golden), "{id}: signsRaDoubingSu28 不一致 我={mine} 金标={golden}");',
      '        n += 1;',
      '    }',
      '    println!("astrology: signsRaDoubingSu28 {n}/19 逐字段一致");',
      '}',
      '',
    ].join('\n');
    t = t.trimEnd() + '\n' + block;
    writeFileSync(p, t);
    console.log('[ok] test added');
  }
}
