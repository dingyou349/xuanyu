/** chart_obj 26 键聚合测试：不一致时打印前 10 条差异路径。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
if (!t.includes('fn collect_diffs(')) {
  t += `
fn collect_diffs(a: &Value, b: &Value, path: &str, out: &mut Vec<String>) {
    if out.len() >= 10 {
        return;
    }
    match (a, b) {
        (Value::Object(x), Value::Object(y)) => {
            for (k, v) in x {
                let next = format!("{path}/{k}");
                match y.get(k) {
                    Some(w) => collect_diffs(v, w, &next, out),
                    None => out.push(format!("{next}: 金标缺键")),
                }
                if out.len() >= 10 { return; }
            }
            for k in y.keys() {
                if !x.contains_key(k) {
                    out.push(format!("{path}/{k}: 实际缺键"));
                    if out.len() >= 10 { return; }
                }
            }
        }
        (Value::Array(x), Value::Array(y)) => {
            if x.len() != y.len() {
                out.push(format!("{path}: 长度 {} != {}", x.len(), y.len()));
                return;
            }
            for (i, (v, w)) in x.iter().zip(y.iter()).enumerate() {
                collect_diffs(v, w, &format!("{path}/{i}"), out);
                if out.len() >= 10 { return; }
            }
        }
        _ => {
            if !same(a, b) {
                out.push(format!("{path}: {a} != {b}"));
            }
        }
    }
}
`;
}

const oldAssert = 'assert!(same(&mine, &golden), "{id}: chart_obj 与金标不一致");';
if (t.includes(oldAssert)) {
  t = t.replace(
    oldAssert,
    [
      'let mut diffs = Vec::new();',
      '        collect_diffs(&mine, &golden, "", &mut diffs);',
      '        assert!(',
      '            diffs.is_empty(),',
      '            "{id}: chart_obj 与金标不一致:\\n    {}",',
      '            diffs.join("\\n    ")',
      '        );',
    ].join('\n        '),
  );
}
writeFileSync(p, t, 'utf8');
console.log('[patch] aggregate diff print');
