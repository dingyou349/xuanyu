use serde_json::Value;
#[test]
fn whole_historical_lunar_years_and_solstices_match_source_in_each_zone(){
 let fixture:Value=serde_json::from_str(include_str!("../test-data/release-v312-lunar-year.json")).unwrap();
 for case in fixture["cases"].as_array().unwrap(){
  let actual=horosa_bazi::java_lunar::year_calendar(case["year"].as_i64().unwrap() as i32,case["zone"].as_str().unwrap()).unwrap();
  assert_eq!(actual,case["expected"],"{} {}",case["year"],case["zone"]);
 }
}
