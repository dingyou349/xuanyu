/** chart_obj 收口二：补 `dayerStar` 键 + 输出按 `CHART_OBJ_KEYS` 键序重排。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) dayerStar：插在 dayofweek 之前（金标键序 beiji → timerStar → dayerStar → dayofweek）
const dayofweekAnchor = '    out.insert("dayofweek".into(), json!(day_of_week(jdn)));\n';
if (!t.includes(dayofweekAnchor)) throw new Error('[miss] dayofweek anchor');
if (!t.includes('out.insert("dayerStar"')) {
  t = t.replace(
    dayofweekAnchor,
    '    // `dayerStar`（`getDayerStar@3504`）：`dayerStar[date.dayofweek()]`（`dayer.rs` 表）。\n' +
      '    out.insert("dayerStar".into(), json!(crate::dayer::dayer_star_for(jdn)));\n' +
      dayofweekAnchor,
  );
}

// 2) 输出按 CHART_OBJ_KEYS 重排（Python dict 插入序；缺键显式报错）
const okAnchor = '    Ok(Value::Object(out))\n}\n\n#[cfg(test)]';
if (!t.includes(okAnchor)) throw new Error('[miss] Ok tail');
if (!t.includes('for key in crate::CHART_OBJ_KEYS')) {
  t = t.replace(
    okAnchor,
    [
      '    // 键序 = Python `getChartObj()` 插入序（`CHART_OBJ_KEYS`）；缺键显式报错（禁止占位）。',
      '    let mut ordered = Map::new();',
      '    for key in crate::CHART_OBJ_KEYS {',
      '        let value = out',
      '            .get(key)',
      '            .cloned()',
      '            .ok_or_else(|| format!("chart_obj: 缺键 {key}"))?;',
      '        ordered.insert(key.to_string(), value);',
      '    }',
      '    Ok(Value::Object(ordered))',
      '}',
      '',
      '#[cfg(test)]',
    ].join('\n'),
  );
}

writeFileSync(p, t, 'utf8');
console.log('[patch] chart_obj.rs dayerStar + key order');
