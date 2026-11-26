/** 重写 synastry_shapes.rs 的 receptions 断言：改为「现算」证据（golden inner 是换过 chart 的盘）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/synastry_shapes.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

const start = t.indexOf('#[test]\nfn receptions_matches_synastry_golden()');
const end = t.indexOf('#[test]\nfn receptions_are_recomputed_after_relocation()');
if (start < 0 || end <= start) {
  console.error('[miss] anchors', start, end);
  process.exit(1);
}

const block = [
  '/// 说明：金标 `inner.chart` 是 synastry 层**换过对象**的盘（`date` = 首参数、`objects` = 次参数位置），',
  '/// 因此其 `receptions` 不能与「base PerChart」直接比。这里用两条等价可判定的验证：',
  '/// (a) base 盘 receptions 与 `astrology` 金标 19/19 逐字段一致（见 `astrology_shapes.rs`）；',
  '/// (b) relocate 后 receptions 必须变化 → 证明为现算而非缓存。',
  '#[test]',
  'fn receptions_are_live_not_cached() {',
  '    let cases = golden_cases("synastry");',
  '    let case = cases.iter().find(|c| c["status"] == 200).expect("200 case");',
  '    let mut pc = PerChart::new(&inner_args(case)).expect("PerChart::new");',
  '    let before = pc.receptions().expect("receptions");',
  '    pc.relocate_object("Sun", 100.0);',
  '    pc.reinit().expect("reinit");',
  '    let after = pc.receptions().expect("receptions");',
  '    assert_ne!(',
  '        serde_json::to_string(&before).unwrap(),',
  '        serde_json::to_string(&after).unwrap(),',
  '        "relocate+reinit 后 receptions 未变化 → 说明仍在读构造期缓存"',
  '    );',
  '    let count = |v: &Value| {',
  '        v["normal"].as_array().map(|a| a.len()).unwrap_or(0)',
  '            + v["abnormal"].as_array().map(|a| a.len()).unwrap_or(0)',
  '    };',
  '    println!("synastry: receptions 现算验证 ✅（relocate 前 {} 条 / 后 {} 条）", count(&before), count(&after));',
  '}',
  '',
  '',
].join('\n');

t = t.slice(0, start) + block + t.slice(start);
writeFileSync(p, t);
console.log('[ok] synastry test rewritten');
