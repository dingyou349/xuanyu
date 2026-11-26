/** beidou/beiji 测试限定非恒星黄道用例（sidereal 属已知 SIDEREAL_ONLY 缺口）+ 取消 ignore。 */
import { readFileSync, writeFileSync } from 'node:fs';

const p = new URL('../../rust/kinperchart/tests/chart_obj_keys.rs', import.meta.url);
let t = readFileSync(p, 'utf8');

// 1) 摘 ignore
t = t.replace(/#\[ignore = "beidou\/beiji:[^"]*"\]\n/, '');

// 2) 在 beidou 测试里跳过 sidereal 用例
const oldLoop = `    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        let pc = PerChart::new(&args_of(case)).expect("new");
        let (beidou, beiji) = kinperchart::fixed_stars::beidou_beiji(&pc).expect("build");`;
const newLoop = `    for case in golden_cases().iter().filter(|c| c["status"] == 200) {
        let id = case["id"].as_str().unwrap_or("?");
        // 恒星黄道（Sidereal）用例需 ayanamsa 模式（crate 未移植，SIDEREAL_ONLY 缺口）→ 跳过。
        if case["request"]["params"]["zodiacal"].as_i64().unwrap_or(0) != 0 {
            continue;
        }
        let pc = PerChart::new(&args_of(case)).expect("new");
        let (beidou, beiji) = kinperchart::fixed_stars::beidou_beiji(&pc).expect("build");`;
if (!t.includes(newLoop)) {
  if (!t.includes(oldLoop)) {
    console.error('[miss] loop');
    process.exit(1);
  }
  t = t.replace(oldLoop, newLoop);
}
writeFileSync(p, t);
console.log('[ok] beidou test scoped to tropical + un-ignored');
