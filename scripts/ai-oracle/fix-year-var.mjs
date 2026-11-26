/** 在 build() 里补 year 变量（RA 年份修正用）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/fixed_stars.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
const anchor = '    let jd = chart["chart"]["date"]["jd"].as_f64().ok_or("fixed_stars: 缺儒略日")?;';
if (!t.includes(anchor)) {
  console.error('[miss] jd anchor');
  process.exit(1);
}
if (!t.includes('let year: i32 = q')) {
  t = t.replace(
    anchor,
    anchor +
      '\n    // 出生年份（用于 START_WEI/START_GUI 的年代修正，`self.year`）。\n    let year: i32 = q\n        .get("date")\n        .and_then(Value::as_str)\n        .and_then(|d| d.get(0..4))\n        .and_then(|y| y.parse().ok())\n        .unwrap_or(2000);',
  );
  writeFileSync(p, t);
  console.log('[ok] year inserted');
} else {
  console.log('[skip] year exists');
}
