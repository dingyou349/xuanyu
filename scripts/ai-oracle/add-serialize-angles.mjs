/** 向 chinese.rs 追加 serialize_angles。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chinese.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
if (!t.includes('pub fn serialize_angles')) {
  const anchor = '#[cfg(test)]\nmod tests {';
  if (!t.includes(anchor)) {
    console.error('[miss] test anchor in chinese.rs');
    process.exit(1);
  }
  const add = [
    '/// 批量序列化（`chart.angles` -> Python 形状数组）。',
    'pub fn serialize_angles(angles: &Value) -> Value {',
    '    let list: Vec<Value> = angles',
    '        .as_array()',
    '        .map(|arr| arr.iter().map(serialize_angle).collect())',
    '        .unwrap_or_default();',
    '    Value::Array(list)',
    '}',
    '',
    anchor,
  ].join('\n');
  t = t.replace(anchor, add);
  writeFileSync(p, t);
  console.log('[ok] chinese::serialize_angles');
} else {
  console.log('[skip] already present');
}
