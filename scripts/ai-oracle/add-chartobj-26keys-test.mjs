/** 追加 `chart_obj()` 26 键整体金标验收（去掉 Java 追加的 nongli）。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
if (!t.includes('fn chart_obj_26_keys_match_golden')) {
  t += `
/// \`chart_obj()\` 26 键整体验收：键序 = \`CHART_OBJ_KEYS\`，逐字段与金标 \`chart\` 相等
/// （金标第 27 键 \`nongli\` 是 Java DTO 追加，归契约层）。
#[test]
fn chart_obj_26_keys_match_golden() {
    let mut checked = 0;
    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let mine = pc.chart_obj().expect("chart_obj");
        let golden_all = &case["response"]["result"]["chart"];
        let keys: Vec<&str> = mine.as_object().expect("obj").keys().map(String::as_str).collect();
        assert_eq!(keys.len(), 26, "{id}: chart_obj 必须 26 键，实际 {keys:?}");
        assert_eq!(keys, kinperchart::CHART_OBJ_KEYS.to_vec(), "{id}: 键序不一致");
        let mut golden = golden_all.clone();
        golden.as_object_mut().expect("golden obj").remove("nongli");
        assert_eq!(
            golden.as_object().map(|m| m.len()),
            Some(26),
            "{id}: 金标去 nongli 后应 26 键"
        );
        assert!(same(&mine, &golden), "{id}: chart_obj 与金标不一致");
        checked += 1;
    }
    println!("astrology: chart_obj 26 键 {checked}/19 逐字段一致");
}
`;
}
writeFileSync(p, t, 'utf8');
console.log('[patch] chart_obj 26-key aggregate test');
