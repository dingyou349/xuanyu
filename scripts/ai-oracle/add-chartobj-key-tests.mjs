/** 暴露 antiscias/orient_occident 供金标比对 + 新增比对测试。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);

{
  const p = new URL('chart_obj.rs', base);
  let t = readFileSync(p, 'utf8');
  t = t.replace('fn antiscias(base: &PerChart', 'pub fn antiscias(base: &PerChart');
  t = t.replace('fn orient_occident(objs', 'pub fn orient_occident(objs');
  // 供测试直接调用的包装
  if (!t.includes('pub fn antiscias_of')) {
    const anchor = '/// 26 键 `chart` 对象。未移植段返回 `Err`（列明缺口与 Python 行号）。';
    const add = [
      '/// 测试/契约层用：直接从 base 盘算 `antiscias`。',
      'pub fn antiscias_of(base: &PerChart) -> Value {',
      '    let objs = crate::aspects::objs_of(&base.chart()["chart"]["objects"].as_array().cloned().unwrap_or_default());',
      '    antiscias(base, &objs, &base.objlists())',
      '}',
      '',
      '/// 测试/契约层用：直接从 base 盘算 `orientOccident`。',
      'pub fn orient_occident_of(base: &PerChart) -> Value {',
      '    let objs = crate::aspects::objs_of(&base.chart()["chart"]["objects"].as_array().cloned().unwrap_or_default());',
      '    orient_occident(&objs)',
      '}',
      '',
      anchor,
    ].join('\n');
    if (!t.includes(anchor)) {
      console.error('[miss] anchor');
      process.exit(1);
    }
    t = t.replace(anchor, add);
  }
  writeFileSync(p, t);
  console.log('[ok] chart_obj exports');
}

{
  const p = new URL('../tests/chart_obj_keys.rs', base);
  writeFileSync(
    p,
    [
      '//! `chart_obj` 已实现键对 `astrology` 金标 19 例的逐字段验收（antiscias / orientOccident）。',
      'use flate2::read::GzDecoder;',
      'use kinperchart::PerChart;',
      'use serde_json::Value;',
      'use std::io::Read;',
      '',
      'fn golden_cases() -> Vec<Value> {',
      '    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))',
      '        .join("..").join("server-rs").join("tests").join("goldens").join("astrology.json.gz");',
      '    let mut text = String::new();',
      '    GzDecoder::new(std::fs::File::open(&path).expect("open golden")).read_to_string(&mut text).expect("gunzip");',
      '    let json: Value = serde_json::from_str(&text).expect("json");',
      '    json["cases"].as_array().expect("cases").clone()',
      '}',
      '',
      'fn args_of(case: &Value) -> Value {',
      '    let p = &case["request"]["params"];',
      '    serde_json::json!({',
      '        "date": p["date"], "time": p["time"], "zone": p["zone"],',
      '        "lat": p["latitude"], "lon": p["longitude"], "hsys": p["hsys"], "zodiacal": p["zodiacal"],',
      '    })',
      '}',
      '',
      'fn same(a: &Value, b: &Value) -> bool {',
      '    match (a, b) {',
      '        (Value::Number(x), Value::Number(y)) => {',
      '            let (fx, fy) = (x.as_f64().unwrap_or(f64::NAN), y.as_f64().unwrap_or(f64::NAN));',
      '            fx == fy || (fx == 0.0 && fy == 0.0)',
      '        }',
      '        (Value::Array(x), Value::Array(y)) => x.len() == y.len() && x.iter().zip(y.iter()).all(|(i, j)| same(i, j)),',
      '        (Value::Object(x), Value::Object(y)) => {',
      '            x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).map(|w| same(v, w)).unwrap_or(false))',
      '        }',
      '        _ => a == b,',
      '    }',
      '}',
      '',
      '#[test]',
      'fn antiscias_match_golden() {',
      '    let mut n = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let mine = kinperchart::chart_obj::antiscias_of(&pc);',
      '        let golden = &case["response"]["result"]["chart"]["antiscias"];',
      '        assert!(same(&mine, golden), "{id}: antiscias\\n  实际={}\\n  金标={}", mine, golden);',
      '        n += 1;',
      '    }',
      '    println!("astrology: antiscias {n}/19 逐字段一致");',
      '}',
      '',
      '#[test]',
      'fn orient_occident_match_golden() {',
      '    let mut n = 0;',
      '    for case in golden_cases().iter().filter(|c| c["status"] == 200) {',
      '        let id = case["id"].as_str().unwrap_or("?");',
      '        let pc = PerChart::new(&args_of(case)).expect("new");',
      '        let mine = kinperchart::chart_obj::orient_occident_of(&pc);',
      '        let golden = &case["response"]["result"]["chart"]["orientOccident"];',
      '        assert!(same(&mine, golden), "{id}: orientOccident\\n  实际={}\\n  金标={}", mine, golden);',
      '        n += 1;',
      '    }',
      '    println!("astrology: orientOccident {n}/19 逐字段一致");',
      '}',
      '',
    ].join('\n'),
  );
  console.log('[ok] tests/chart_obj_keys.rs');
}
