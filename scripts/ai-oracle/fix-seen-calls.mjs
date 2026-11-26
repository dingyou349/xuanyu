/** 用内联判定替换残留的 seen(...) 调用，恢复编译。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

const cond = (list) =>
  [
    `!${list}`,
    '            .iter()',
    '            .any(|v| {',
    '                v.as_array()',
    '                    .map(|a| a.iter().any(|x| x.as_str() == Some(item.as_str())))',
    '                    .unwrap_or(false)',
    '            })',
  ].join('\n');

t = t.replace('if !hits.is_empty() && !seen(&ares, item) {', `if !hits.is_empty() && ${cond('ares')} {`);
t = t.replace('if !chits.is_empty() && !seen(&cares, item) {', `if !chits.is_empty() && ${cond('cares')} {`);

writeFileSync(p, t);
console.log('[ok] seen() inlined');
