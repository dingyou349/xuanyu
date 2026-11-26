/** 修 antiscias：按 objlists 顺序取命中 + 角点单独追加（避免与 objs 内角点重复）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/src/chart_obj.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) same_signlon_objs 改为「按 items 顺序」扫描（Python 用 planets 列表顺序）
const oldFn = t.indexOf('fn same_signlon_objs(');
const oldFnEnd = t.indexOf('\n}\n', oldFn);
if (oldFn < 0 || oldFnEnd < 0) {
  console.error('[miss] same_signlon_objs');
  process.exit(1);
}
const newFn = [
  'fn same_signlon_objs(',
  '    objs: &[crate::aspects::Obj],',
  '    items: &[String],',
  '    target_sign: &str,',
  '    target_signlon: f64,',
  '    exclude: &str,',
  ') -> Vec<(String, f64)> {',
  '    const ORB: f64 = 1.0;',
  '    // Python `_getSameSignlonObj` 按 **planets 列表顺序**扫描（行序影响三元组顺序 → 金标逐位比对要求）。',
  '    let mut out: Vec<(String, f64)> = Vec::new();',
  '    for id in items {',
  '        if id == exclude {',
  '            continue;',
  '        }',
  '        let Some(o) = objs.iter().find(|o| &o.id == id) else { continue };',
  '        if o.sign == target_sign && (o.signlon - target_signlon).abs() < ORB {',
  '            out.push((o.id.clone(), o.signlon));',
  '        }',
  '    }',
  '    // 之后追加 `const.LIST_ANGLES`（Python 用 chart.getAngle 追加，**不去重**，但 planets 不含角点）。',
  '    for angle in ["Asc", "MC", "Desc", "IC"] {',
  '        if let Some(o) = objs.iter().find(|o| o.id == angle) {',
  '            if o.sign == target_sign && (o.signlon - target_signlon).abs() < ORB {',
  '                out.push((angle.to_string(), o.signlon));',
  '            }',
  '        }',
  '    }',
  '    out',
  '}',
].join('\n');
t = t.slice(0, oldFn) + newFn + t.slice(oldFnEnd + 1);

// 2) 调用点传 items
t = t.replace('same_signlon_objs(objs, anti_sign, anti_signlon, item)', 'same_signlon_objs(objs, items, anti_sign, anti_signlon, item)');
t = t.replace('same_signlon_objs(objs, canti_sign, canti_signlon, item)', 'same_signlon_objs(objs, items, canti_sign, canti_signlon, item)');

writeFileSync(p, t);
console.log('[ok] antiscias order/dup fixed');
