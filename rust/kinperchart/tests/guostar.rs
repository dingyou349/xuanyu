//! `guo_star_sect()`（Phase-4）对金标逐字段验收：
//! `astrology` 19 例的 `result.guoStarSect`（`{houses: [27 宿]}`）整段相等。
//!
//! 判定同 `bff_goldens.rs`：键集合/数组长度/字符串精确、数值 f64 相等（仅 `-0.0==0.0`），无容差。
#[path = "support/current_source_goldens.rs"]
mod current_source_goldens;
use current_source_goldens::{compare, java_args_of as args_of, load as goldens};
use kinperchart::PerChart;

#[test]
fn astrology_guo_star_sect_matches_golden_all_cases() {
    let golden = goldens("astrology");
    let mut failures = Vec::new();
    let mut passed = 0;
    // 金标库 2026-10-23 由 779 例扩到 1,168 例后，astrology 的 200 例从 19 涨到 25。
    // 按「实际 status==200 的例数」判满额，避免以后再扩库时写死数字。
    let mut expected_cases = 0usize;
    for case in golden["cases"].as_array().expect("cases") {
        if case["status"].as_i64() != Some(200) {
            continue;
        }
        expected_cases += 1;
        let id = case["id"].as_str().unwrap_or("?");
        let args = args_of(&case["request"]["params"]);
        let chart = match PerChart::new(&args) {
            Ok(chart) => chart,
            Err(error) => {
                failures.push(format!("{id}: PerChart::new 失败 {error}"));
                continue;
            }
        };
        let expected = &case["response"]["result"]["guoStarSect"];
        match chart.guo_star_sect() {
            Ok(actual) => {
                let mut diffs = Vec::new();
                compare(expected, &actual, "", &mut diffs);
                if diffs.is_empty() {
                    passed += 1;
                } else {
                    failures.push(format!("{id}: {} 处差异", diffs.len()));
                    failures.extend(diffs.into_iter().map(|line| format!("    {line}")));
                }
            }
            Err(error) => failures.push(format!("{id}: guo_star_sect() 失败 {error}")),
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
    assert_eq!(passed, expected_cases, "astrology guoStarSect 用例数");
    println!("astrology guoStarSect: {passed}/{expected_cases} 例逐字段一致");
}
