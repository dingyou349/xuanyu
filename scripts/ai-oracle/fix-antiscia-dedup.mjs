/** 修 antiscia 去重（内联，无闭包），并把上一步写坏的行复原。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) 删掉被写坏的 seen 闭包定义（以 `let seen` 开头、到 `};` 为止）
const badStart = t.indexOf('        // Python 去重');
if (badStart >= 0) {
  const badEnd = t.indexOf('        if !hits.is_empty()', badStart);
  if (badEnd > badStart) {
    t = t.slice(0, badStart) + t.slice(badEnd);
  }
}

// 2) 两处条件改为内联「三元组任一位命中即跳过」
const inline = (list) =>
  `!${list}.iter().any(|v| {\n            v.as_array()\n                .map(|a| a.iter().any(|x| x.as_str() == Some(item.as_str())))\n                .unwrap_or(false)\n        })`;

t = t.replace(
  /if !hits\.is_empty\(\) && !ares\.iter\(\)[^{]*\{/,
  `if !hits.is_empty() && ${inline('ares')} {`,
);
t = t.replace(
  /if !chits\.is_empty\(\) && !cares\.iter\(\)[^{]*\{/,
  `if !chits.is_empty() && ${inline('cares')} {`,
);

writeFileSync(p, t);
console.log('[ok] antiscia dedup inlined');
