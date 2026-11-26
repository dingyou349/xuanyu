/** dayerStar 落地 + lib.rs:859 注释「勿统一」 + chart_obj 接入。 */
import { readFileSync, writeFileSync } from 'node:fs';

const src = new URL('../../rust/kinperchart/src/', import.meta.url);

// ── 1) dayer.rs：加 dayer_star_for(jdn) ──
{
  const p = new URL('dayer.rs', src);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub fn dayer_star_for')) {
    const anchor = '#[cfg(test)]\nmod tests {';
    const block = [
      '/// `PerChart.getDayerStar@3504`：`dayerStar[self.dateTime.date.dayofweek()]`。',
      '///',
      '/// flatlib `date.dayofweek()` 以 **0=周日** 为基（`perchart.py:40 dayofweekStr` 同基），',
      '/// 而本 crate 内部用 `jdn % 7`（0=周一）→ 索引换算 `(jdn%7 + 1) % 7`。',
      '/// `DAYER_STAR`（`perchart.py:30-38`）= `[Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn]`。',
      'pub fn dayer_star_for(jdn: i64) -> &\'static str {',
      '    let sunday_base = (jdn.rem_euclid(7) + 1) % 7;',
      '    DAYER_STAR[sunday_base as usize]',
      '}',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] dayer test anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }
  if (!t.includes('fn dayer_star_matches_python')) {
    const anchor = '    #[test]\n    fn two_weekday_bases_differ_by_constant()';
    const block = [
      '    #[test]',
      '    fn dayer_star_matches_python() {',
      '        // 1990-01-01（周一）→ 金标 dayerStar = "Moon"；2000-01-01（周六）→ "Saturn"',
      '        assert_eq!(dayer_star_for(2447893), "Moon");',
      '        assert_eq!(dayer_star_for(2451545), "Saturn");',
      '        // 2026-10-19（周一）同 1990-01-01 的星期 → "Moon"',
      '        assert_eq!(dayer_star_for(2461333), "Moon");',
      '    }',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] dayer tests anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }
  writeFileSync(p, t);
  console.log('[ok] dayer.rs');
}

// ── 2) chart_obj.rs：接入 dayerStar + 去掉缺口项 ──
{
  const p = new URL('chart_obj.rs', src);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('dayerStar')) {
    const anchor = '    let jdn = inner["date"]["date"]["jdn"].as_i64().unwrap_or(0);\n    out.insert("dayofweek".into(), json!(day_of_week(jdn)));';
    const block = [
      '    let jdn = inner["date"]["date"]["jdn"].as_i64().unwrap_or(0);',
      '    out.insert("dayofweek".into(), json!(day_of_week(jdn)));',
      '    // `getDayerStar@3504`：dayerStar[dayofweek()]（0=周日基，见 `dayer::dayer_star_for`）。',
      '    out.insert("dayerStar".into(), json!(crate::dayer::dayer_star_for(jdn)));',
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] dayofweek anchor');
      process.exit(1);
    }
    t = t.replace(anchor, block);
  }
  t = t.replace('        "dayerStar（getDayerStar@3504）",\n', '');
  t = t.replace('"signsRA", "dayofweek",', '"signsRA", "dayofweek", "dayerStar",');
  writeFileSync(p, t);
  console.log('[ok] chart_obj dayerStar');
}

// ── 3) lib.rs：orgAngles 顺序注释「勿统一」 ──
{
  const p = new URL('lib.rs', src);
  let t = readFileSync(p, 'utf8');
  const old = '    const LIST_ANGLES: [&str; 4] = ["Asc", "IC", "Desc", "MC"];';
  if (t.includes(old) && !t.includes('勿统一')) {
    t = t.replace(
      old,
      '    // **勿统一为 [Asc,MC,Desc,IC]**：金标 `synastry orgAngles` 4/4 逐字段实测的顺序是\n    // `chart.angles.content` 插入序 = **[Asc, IC, Desc, MC]**（与 `const.LIST_ANGLES` 不同）。\n    const LIST_ANGLES: [&str; 4] = ["Asc", "IC", "Desc", "MC"];',
    );
    writeFileSync(p, t);
    console.log('[ok] lib.rs comment');
  } else {
    console.log('[skip] lib.rs comment');
  }
}
