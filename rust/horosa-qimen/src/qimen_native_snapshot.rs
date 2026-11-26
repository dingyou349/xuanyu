//! Original Windows Jinhan day-family full snapshot, constructed in native Rust.
//! Exact text from a computed nine-palace pan; never a Golden lookup.
use serde_json::Value;
fn txt(v:&Value)->&str {v.as_str().unwrap_or("")}
fn or<'a>(s:&'a str, d:&'a str)->&'a str{if s.is_empty(){d}else{s}}
pub fn build(pan:&Value)->Result<String,String>{
 if pan["isJinhan"]!=true||!pan["jinhan"].is_object(){return Err("仅支持金函真实盘全文；其他盘需独立源实现".into())}
 let j=&pan["jinhan"];let o=&pan["options"];
 let cells=pan["cells"].as_array().ok_or("缺少金函九宫")?;
 if cells.len()!=9{return Err("金函必须含九个真实宫位".into())}
 let center=cells.iter().find(|c|c["isCenter"]==true).ok_or("金函中宫缺失")?;
 let mut lines=Vec::<String>::new();
 lines.push("【日家占方（古籍金函系）】".into());
 lines.push(format!("日期：{} {}（{}）",txt(&pan["dateStr"]),txt(&pan["timeStr"]),txt(&pan["lunarText"])));
 lines.push(format!("日干支：{}（{}盘·冬至后为阳/夏至后为阴）",txt(&j["dayGz"]),txt(&j["pantype"])));
 lines.push(format!("八门排法：{}",or(txt(&o["jinhanMenPaiLabel"]),"书表直录")));
 lines.push(format!("中宫星：{}（{}）",txt(&j["center"]),txt(&center["jinhanStarJi"])));
 let mut parts=Vec::new();
 for c in cells {
  if c["isCenter"]==true{continue}
  let mut p=format!("{}:{}({}){}门({})",txt(&c["jinhanDir"]),txt(&c["tianXing"]),txt(&c["jinhanStarJi"]),txt(&c["door"]),txt(&c["jinhanDoorJi"]));
  if c["isXiShen"]==true{p.push_str("·喜神")}
  if c["isDaJi"]==true{p.push_str("·大吉")}
  parts.push(p);
 }
 if parts.len()!=8{return Err("金函八方数目错误".into())}
 lines.push(format!("八方星门：{}",parts.join("；")));
 lines.push(format!("喜神方：{}；大吉方：{}",txt(&j["xiShen"]),or(txt(&j["daJiFang"]),"—")));
 lines.push(format!("大吉时：{}",txt(&j["jiShi"])));
 lines.push(format!("十二时辰黄黑道：{}",txt(&j["shiText"])));
 lines.push("吉凶判则（书定）：门重于星；开休生=吉门，杜景=平，死惊伤=凶门；天乙太乙太阴青龙=吉星，轩辕招摇=平，摄提咸池天符=凶星。".into());
 Ok(lines.join("\n"))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn all_322_original_windows_jinhan_full_snapshot_text_exact(){
  let f:Value=serde_json::from_str(include_str!("../test-data/qimen-jinhan-birth-original-source-oracle.json")).unwrap();
  let cases=f["cases"].as_array().unwrap();
  assert_eq!(cases.len(),322);
  for (i,c) in cases.iter().enumerate(){
   let actual=build(&c["expected"]).unwrap_or_else(|e|panic!("Jinhan original {i}: {e}"));
   assert_eq!(actual,c["snapshot"],"original Windows Jinhan full text {i}");
  }
 }
 #[test]
 fn official_native_rust_chart_carries_independent_full_original_text(){
  let f:Value=serde_json::from_str(include_str!("../test-data/qimen-jinhan-birth-original-source-oracle.json")).unwrap();
  let cases=f["cases"].as_array().unwrap();
  // Mix dates, genders, ancient book vs clockwise school and midnight boundaries.
  for i in [0,1,2,31,83,162,246,321] {
   let c=&cases[i];
   let chart=crate::test_shim::calculate_chart("qimen".into(),"真实金函原生全文".into(),c["nativeInput"].clone()).unwrap_or_else(|e|panic!("source birth {i}: {e}"));
   assert_eq!(chart["result"]["snapshotEngine"],"rust-original-windows-jinhan");
   assert_eq!(chart["result"]["snapshotText"],c["snapshot"],"official Rust Jinhan snapshot source {i}");
  }
 }
 #[test]fn pan_missing_data_fails_closed(){
  assert!(build(&serde_json::json!({})).is_err());
  assert!(build(&serde_json::json!({"isJinhan":true,"jinhan":{},"cells":[]})).is_err());
 }
}
