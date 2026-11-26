/** 修复 chinese.rs 中被误替换成 PLACEHOLDER 的 `#[cfg(test)] mod tests {` 并补 serialize_angles。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chinese.rs', import.meta.url);
const src = readFileSync(p, 'utf8');
const out = [];
for (const line of src.split('\n')) {
  if (line.trim() === 'PLACEHOLDER') {
    out.push('/// 批量序列化（`chart.angles` -> Python 形状数组）。');
    out.push('pub fn serialize_angles(angles: &Value) -> Value {');
    out.push('    let list: Vec<Value> = angles');
    out.push('        .as_array()');
    out.push('        .map(|arr| arr.iter().map(serialize_angle).collect())');
    out.push('        .unwrap_or_default();');
    out.push('    Value::Array(list)');
    out.push('}');
    out.push('');
    out.push('#[cfg(test)]');
    out.push('mod tests {');
  } else {
    out.push(line);
  }
}
writeFileSync(p, out.join('\n'));
console.log('[ok] chinese.rs repaired');
