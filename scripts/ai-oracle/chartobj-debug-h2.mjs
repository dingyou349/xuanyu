import { readFileSync, writeFileSync } from 'node:fs';
const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');
if (!t.includes('fn debug_houses_h2')) {
  t += [
    '',
    '#[test]',
    'fn debug_houses_h2() {',
    '    let case = golden_cases().into_iter().find(|c| c["id"] == "b01-h2").expect("b01-h2");',
    '    let pc = PerChart::new(&args_of(&case)).expect("new");',
    '    let mine = pc.chart_obj().expect("chart_obj");',
    '    let golden = &case["response"]["result"]["chart"]["houses"];',
    '    let show = |v: &Value| v.as_array().cloned().unwrap_or_default().iter().map(|h| format!("{} lon={} sign={} ruler={} exalt={}", h["id"], h["lon"], h["sign"], h["ruler"], h["exalt"])).collect::<Vec<_>>();',
    '    println!("实际:");',
    '    for line in show(&mine["houses"]) { println!("  {line}"); }',
    '    println!("金标:");',
    '    for line in show(golden) { println!("  {line}"); }',
    '}',
    '',
  ].join('\n');
}
writeFileSync(p, t, 'utf8');
console.log('[patch] debug h2 houses');
