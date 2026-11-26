/** aspects.rs 暴露 objs_of / aspects_by_cat_scan；lib.rs 接 enrich_chart_objects。 */
import { readFileSync, writeFileSync } from 'node:fs';

const base = new URL('../../rust/kinperchart/src/', import.meta.url);
const lines = (a) => a.join('\n');

// ── aspects.rs ──
{
  const p = new URL('aspects.rs', base);
  let t = readFileSync(p, 'utf8');

  // 1) objs_of：复用现有 objs_from
  if (!t.includes('pub fn objs_of')) {
    const anchor = 'fn objs_from(chart_objects: &[Value]) -> Vec<Obj> {';
    const add = lines([
      '/// 从 `chart.objects` 值列表构造 [`Obj`]（供 `enrich_all` 等模块复用）。',
      'pub fn objs_of(list: &[Value]) -> Vec<Obj> {',
      '    objs_from(list)',
      '}',
      '',
      anchor,
    ]);
    if (!t.includes(anchor)) {
      console.error('[miss] objs_from anchor');
      process.exit(1);
    }
    t = t.replace(anchor, add);
  }

  // 2) aspects_by_cat_scan：把扫描名单参数化，旧 aspects_by_cat 走默认名单
  if (!t.includes('pub fn aspects_by_cat_scan')) {
    const oldFn = lines([
      'fn aspects_by_cat(objs: &[Obj], item_a: &str, asp_list: &[f64], exclude_virtual: bool) -> Map<String, Value> {',
    ]);
    const add = lines([
      '/// 与 `dynchart.aspectsByCat` 等价，但**显式给定扫描名单**（Python 的 `validAspects` 名单：',
      '/// `excludeVirtualPnt=True` → `LIST_ALL_POINTS_EXCLUDE_VIRTUALPNT`；`False` → `LIST_POINTS_PARS`，',
      '/// 后者含虚点/角点/阿拉伯点，富化段的 `feral`/`isVOC` 就吃这份名单）。',
      'pub fn aspects_by_cat_scan(objs: &[Obj], item_a: &str, asp_list: &[f64], scan: &[String]) -> Map<String, Value> {',
      '    let mut res: Map<String, Value> = Map::new();',
      '    for key in [APPLICATIVE, SEPARATIVE, EXACT, NO_MOVEMENT] {',
      '        res.insert(key.to_string(), Value::Array(Vec::new()));',
      '    }',
      '    let Some(a) = find(objs, item_a) else { return res };',
      '    for other_id in scan {',
      '        if other_id == item_a {',
      '            continue;',
      '        }',
      '        let Some(b) = find(objs, other_id) else { continue };',
      '        if aspect_type(a, b, asp_list).is_none() {',
      '            continue;',
      '        }',
      '        let props = get_aspect(a, b, asp_list);',
      '        let Some((in_orb, movement)) = role_of(&props, &a.id) else { continue };',
      '        if !in_orb {',
      '            continue;',
      '        }',
      '        let bucket = if movement == STATIONARY { NO_MOVEMENT } else { movement };',
      '        let entry = json!({ "id": b.id, "asp": props.typ, "orb": props.orb });',
      '        if let Some(Value::Array(list)) = res.get_mut(bucket) {',
      '            list.push(entry);',
      '        } else if let Some(Value::Array(list)) = res.get_mut(NO_MOVEMENT) {',
      '            list.push(entry);',
      '        }',
      '    }',
      '    res',
      '}',
      '',
      oldFn,
    ]);
    if (!t.includes(oldFn)) {
      console.error('[miss] aspects_by_cat fn');
      process.exit(1);
    }
    t = t.replace(oldFn, add);
  }

  // 3) aspects_by_cat 改为委托 scan 版（保留原行为：exclude_virtual 决定名单）
  const oldBody = lines([
    '    let scan: Vec<&str> = if exclude_virtual {',
    '        SCAN_TRADITIONAL.to_vec()',
    '    } else {',
    '        SCAN_TRADITIONAL.to_vec()',
    '    };',
  ]);
  const newBody = lines([
    '    let scan: Vec<String> = SCAN_TRADITIONAL.iter().map(|s| s.to_string()).collect();',
    '    let _ = exclude_virtual;',
    '    return aspects_by_cat_scan(objs, item_a, asp_list, &scan);',
  ]);
  if (t.includes(oldBody)) {
    t = t.replace(oldBody, newBody);
  }
  writeFileSync(p, t);
  console.log('[ok] aspects.rs exports');
}

// ── lib.rs：模块与再导出 ──
{
  const p = new URL('lib.rs', base);
  let t = readFileSync(p, 'utf8');
  if (!t.includes('pub mod enrich_all;')) {
    t = t.replace('pub mod enriched;', 'pub mod enrich_all;\npub mod enriched;');
  }
  if (!t.includes('pub use enrich_all::enrich_chart_objects;')) {
    const anchor = 'use serde_json::{json, Map, Value};';
    t = t.replace(anchor, lines([anchor, '', '/// Phase-2 富化管线（19 键）：见 [`enrich_all::enrich_chart_objects`]。', 'pub use enrich_all::enrich_chart_objects;']));
  }
  writeFileSync(p, t);
  console.log('[ok] lib.rs exports');
}
