//! 星阙奇门（非金函）原文起盘信息、盘式说明 Rust 原生构建。
//! 由运行时 pan 生成；不按案例编号查表，也不使用 JS 当计算引擎。
use serde_json::Value;
fn val(x:&Value)->String{match x{Value::String(s)=>s.clone(),Value::Number(n)=>n.to_string(),Value::Bool(b)=>b.to_string(),Value::Null=>String::new(),_=>x.to_string()}}
fn yes(x:&Value)->bool{match x{Value::Null=>false,Value::Bool(b)=>*b,Value::Number(n)=>n.as_f64().unwrap_or(0.0)!=0.0,Value::String(s)=>!s.is_empty(),_=>true}}
fn or<'a>(x:&'a Value,d:&'a str)->&'a str{let s=x.as_str().unwrap_or("");if s.is_empty(){d}else{s}}
pub fn intro(p:&Value)->Result<String,String>{
 let o=&p["options"];if p["isJinhan"]==true{return Err("金函使用独立全文 Rust 算法".into())}
 if !o.is_object()||!p["ganzhi"].is_object()||p["cells"].as_array().map(|x|x.len())!=Some(9){return Err("非金函原版完整 pan 缺失".into())}
 let dt=format!("{} {}",or(&p["dateStr"],""),or(&p["timeStr"],"")).trim().to_owned();
 let tm=or(&o["timeAlgLabel"],"真太阳时");
 let mut l=vec!["[起盘信息]".to_owned(),format!("日期：{dt}"),format!("直接时间：{}",if dt.is_empty(){"—"}else{&dt}),format!("真太阳时：{}",or(&p["realSunTime"],"—")),format!("计算基准：{tm}")];
 if yes(&p["lunarText"]){l.push(format!("农历：{}",val(&p["lunarText"])))}
 if yes(&p["jiedelta"]){l.push(val(&p["jiedelta"]))}
 let g=&p["ganzhi"];
 l.extend([format!("干支：年{} 月{} 日{} 时{}",val(&g["year"]),val(&g["month"]),val(&g["day"]),val(&g["time"])),
 format!("空亡：{}",val(&p["kongWang"])),format!("旬首：{}",val(&p["xunShou"])),String::new(),
 "[盘型]".into(),format!("奇门遁甲方盘（{}）",val(&o["paiPanLabel"]))]);
 if yes(&o["sexLabel"]){l.push(format!("命式：{}",val(&o["sexLabel"])))}
 l.extend([format!("移星：{}",or(&o["shiftLabel"],"原宫")),
  format!("奇门封局：{}",or(&o["fengJuLabel"],if yes(&p["fengJu"]){"已封局"}else{"未封局"})),
  format!("换日：{}",or(&o["daySwitchLabel"],"23点算第二天")),format!("时间算法：{tm}"),
  format!("节气：{}",val(&p["jieqiText"]))]);
 if yes(&p["lifaJieqi"])&&yes(&p["dingjuJieqi"])&&p["lifaJieqi"]!=p["dingjuJieqi"]{
  l.push(format!("历法节气：{}（置闰超神，定局取{}）",val(&p["lifaJieqi"]),val(&p["dingjuJieqi"])))
 }
 l.push(format!("局数：{}",val(&p["juText"])));
 l.push(format!("定局法：{}",if yes(&o["dingFaLabel"]){val(&o["dingFaLabel"])}else{val(&o["qijuMethodLabel"])}));
 l.push(format!("盘式：{}",or(&o["schoolLabel"],"转盘（排宫）")));
 if yes(&o["godsPresetLabel"])&&yes(&o["godsPreset"])&&o["godsPreset"]!="baihu_xuanwu"{l.push(format!("八神取神：{}",val(&o["godsPresetLabel"])))}
 if yes(&o["jiGongModeLabel"])&&yes(&o["jiGongMode"])&&o["jiGongMode"]!="kun"{l.push(format!("中宫寄宫：{}",val(&o["jiGongModeLabel"])))}
 if o["zhiShiType"] == 3 { l.push(format!("值使取法：{}", val(&o["zhiShiLabel"]))); }
 let shun=[("feiXingShun","九星"),("feiMenShun","九门"),("feiShenShun","九神")].into_iter()
  .filter(|(k,_)|yes(&o[*k])).map(|(_,v)|v).collect::<Vec<_>>();
 if !shun.is_empty(){l.push(format!("飞宫顺飞：{}（阴阳遁皆顺）",shun.join("、")))}
 if o["feiMenZhongCan"]==false{l.push(format!("门层跳中：八门不入中宫{}",if yes(&o["feiMenZhongShow"]){"（中宫标「中」）"}else{""}))}
 let mix=[("mixTian","天盘"),("mixXing","九星"),("mixMen","八门"),("mixShen","九神")].into_iter()
  .filter(|(k,_)|yes(&o[*k])).map(|(k,v)|format!("{v}{}",if o[k]=="fei"{"飞"}else{"转"})).collect::<Vec<_>>();
 if !mix.is_empty(){l.push(format!("混合装配：{}",mix.join("、")))}
 if yes(&o["kongMarkBoth"]){l.push("空亡标注：日空＋时空并标".into())}
 if yes(&o["dayJiaJuLabel"])&&yes(&o["dayJiaJu"])&&o["dayJiaJu"]!="yiyuan"{l.push(format!("日家定局：{}",val(&o["dayJiaJuLabel"])))}
 if o["yearJiaJu"]=="yinian"{l.push(format!("年家定局：{}",val(&o["yearJiaJuLabel"])))}
 if o["shiftZhiFuMode"]=="recalc"{l.push("移星值符：移后重定值符值使".into())}
 if yes(&p["allKong"]){let a=&p["allKong"];l.push(format!("四柱空亡：年空{}、月空{}、日空{}、时空{}",val(&a["年空"]),val(&a["月空"]),val(&a["日空"]),val(&a["时空"])))}
 if yes(&p["keIndex"]){l.push(format!("刻序：本时辰第{}刻{}（十二分钟一局，{}{}）",val(&p["keIndex"]),
  if yes(&p["keGanZhi"]){format!("（刻柱{}）",val(&p["keGanZhi"]))}else{String::new()},
  or(&o["keJiaFenDunLabel"],"子后阳·午后阴"),
  if yes(&o["keZiZhengHuanShi"]){format!("，子正换时·时辰{}",val(&p["keTimeGanZhi"]))}else{String::new()}))}
 if yes(&p["anGan"]){
  l.push(format!("暗干：{}",val(&o["anGanModeLabel"])));
  let mut parts=Vec::new();
  for gua in ["坎","坤","震","巽","中","乾","兑","艮","离"]{if yes(&p["anGan"][gua]){
   parts.push(format!("{gua}{}{}",val(&p["anGan"][gua]),if yes(&p["anZhi"][gua]){val(&p["anZhi"][gua])}else{String::new()}))
  }}
  if !parts.is_empty(){l.push(format!("暗干分布：{}",parts.join("、")))}
 }
 l.extend(crate::qimen_native_overlay::snapshot_lines(p));
 if yes(&p["shuziInfo"]){let d=&p["shuziInfo"];l.push(format!("阴盘起局：报数 {}，各位求和 {}，除9(余0作9)定局数；用神宫 {} 宫（{}·{}）。阴阳遁按节气、局已据报数置换；阴盘奇门取数与余数映射各家有别，断盘侧重用神宫象意。",
 val(&d["digits"]),val(&d["sum"]),val(&d["gong"]),val(&d["gua"]),val(&d["direction"])))}
 if p["school"]=="飞盘"{l.push("飞盘体系：洛书飞布九星九门九神（含中宫），九神为符蛇阴合勾常雀地天。".into())}
 else if p["school"]=="混合"{l.push("飞转混合：九星=排宫(转盘·星寄坤2不入中、天禽)，八门=飞宫(飞盘·可入中5)，九神=飞泊(含中宫)。".into())}
 l.extend([format!("空亡方式：{}",val(&o["kongModeLabel"])),format!("驿马方式：{}",val(&o["yimaModeLabel"])),
  format!("值符：{}",val(&p["zhiFu"])),format!("值使：{}",val(&p["zhiShi"])),String::new()]);
 Ok(l.join("\n")+"\n")
}

fn joinlist(v:&Value)->String{v.as_array().filter(|a|!a.is_empty()).map(|a|a.iter().map(val).collect::<Vec<_>>().join("、")).unwrap_or_else(||"无".into())}
fn stem_match(v:&str)->&'static str{match v{"甲"=>"己","乙"=>"庚","丙"=>"辛","丁"=>"壬","戊"=>"癸","己"=>"甲","庚"=>"乙","辛"=>"丙","壬"=>"丁","癸"=>"戊",_=>""}}
fn luo(v:&str)->&'static str{match v{"坎"=>"1","坤"=>"2","震"=>"3","巽"=>"4","中"=>"5","乾"=>"6","兑"=>"7","艮"=>"8","离"=>"9",_=>""}}
fn words(a:&Value)->String{a.as_array().map(|a|a.iter().map(val).collect::<Vec<_>>().join(" ")).unwrap_or_default()}
/// 原版 [盘面要素] 区块真实 Rust 构造：包含五合、刑墓迫空、日马和全体神煞。
pub fn elements(p:&Value)->Result<String,String>{
 if p["isJinhan"]==true||p["cells"].as_array().map(|a|a.len())!=Some(9){return Err("非法原版普通九宫盘".into())}
 let mut lines=vec!["[盘面要素]".to_string(),
  format!("符头：{}",val(&p["fuTou"])),
  format!("地盘：{}",words(&p["diPanList"])),
  format!("天盘：{}",words(&p["tianPanList"]))];
 let mut wu=Vec::new();
 for c in p["cells"].as_array().unwrap(){
  let stem=if yes(&c["tianGan"]){val(&c["tianGan"])}else{val(&c["diGan"])};
  let pair=stem_match(&stem);
  if !pair.is_empty(){
   let gua=val(&c["palaceName"]);
   wu.push(format!("{}{}宫{}合{}",gua,luo(&gua),stem,pair));
  }
 }
 if !wu.is_empty(){lines.push(format!("五合配干：{}",wu.join("、")))}
 lines.extend([format!("人盘：{}",words(&p["renPanList"])),
 format!("神盘：{}",words(&p["shenPanList"])),
 format!("六仪击刑：{}",joinlist(&p["liuYiJiXing"])),
 format!("奇仪入墓：{}",joinlist(&p["qiYiRuMu"])),
 format!("门迫：{}",joinlist(&p["menPo"]["list"])),
 format!("空亡宫：{}",joinlist(&p["kongWangDesc"])),
 if yes(&p["yiMa"]){val(&p["yiMa"]["text"])}else{"日马：无".into()}]);
 if let Some(a)=p["shenSha"]["summary"].as_array().filter(|a|!a.is_empty()){
  lines.push(format!("神煞概览：{}",a.iter().map(|x|format!("{}-{}",val(&x["name"]),val(&x["value"]))).collect::<Vec<_>>().join("  ")));
 }
 if let Some(a)=p["shenSha"]["allItems"].as_array().filter(|a|!a.is_empty()){
  lines.push(format!("神煞全量：{}",a.iter().map(|x|format!("{}-{}",val(&x["name"]),val(&x["value"]))).collect::<Vec<_>>().join("  ")));
 }
 lines.push(String::new());
 Ok(lines.join("\n")+"\n")
}

/// 原版 [九宫方盘] Markdown 全九宫表，严格保留空格、列顺序、空值长划线。
pub fn nine_palace_table(p:&Value)->Result<String,String>{
 if p["isJinhan"]==true{return Err("古籍金函使用独立九宫全文".into())}
 let cells=p["cells"].as_array().ok_or("奇门九宫输入不存在")?;
 if cells.len()!=9{return Err("必须包含真实九宫".into())}
 let mut rows=vec![
 "[九宫方盘]".to_owned(),
 "| 宫 | 天干 | 神 | 门 | 天星 | 地干 |".into(),
 "| --- | --- | --- | --- | --- | --- |".into()];
 for c in cells{
  let gua=val(&c["palaceName"]);
  let data=[
   format!("{}{}宫",gua,luo(&gua)),
   val(&c["tianGan"]),val(&c["god"]),val(&c["door"]),
   val(&c["tianXing"]),val(&c["diGan"])];
  let data=data.map(|x|if x.is_empty(){"—".to_owned()}else{x});
  rows.push(format!("| {} |",data.join(" | ")));
 }
 rows.push(String::new());Ok(rows.join("\n")+"\n")
}
#[cfg(test)]
mod tests{
 use super::*;
 use std::io::Read;
 #[test]fn windows_original_1650_all_public_nonjinhan_intro_byte_exact(){
  let mut z=flate2::read::GzDecoder::new(&include_bytes!("../test-data/qimen-all-families-original-module-oracle.json.gz")[..]);
  let mut buf=String::new();z.read_to_string(&mut buf).unwrap();
  let root:Value=serde_json::from_str(&buf).unwrap();let mut by=[0;5];
  for (i,c) in root["cases"].as_array().unwrap().iter().enumerate(){
   let ty=c["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) as usize;
   if ty>=5{continue}
   let source=c["snapshot"].as_str().unwrap();
   let cut=source.find("[全局速览]").expect("原版全文必须有全局速览");
   let got=intro(&c["expected"]).unwrap_or_else(|e|panic!("Windows {i}: {e}"));
   assert_eq!(got,&source[..cut],"Windows nonjinhan original snapshot prefix case {i} family {ty}");
   by[ty]+=1;
  }
  assert_eq!(by,[330,495,330,165,330]);
 }
 #[test]fn windows_original_1650_families_all_screen_elements_verbatim(){
  let mut z=flate2::read::GzDecoder::new(&include_bytes!("../test-data/qimen-all-families-original-module-oracle.json.gz")[..]);
  let mut buf=String::new();z.read_to_string(&mut buf).unwrap();
  let root:Value=serde_json::from_str(&buf).unwrap();let mut total=0;
  for (i,c) in root["cases"].as_array().unwrap().iter().enumerate(){
   if c["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6)>=5{continue}
   let source=c["snapshot"].as_str().unwrap();
   let start=source.find("[盘面要素]").unwrap();let end=source.find("[奇门演卦]").unwrap();
   let got=elements(&c["expected"]).unwrap_or_else(|e|panic!("source case {i}: {e}"));
   assert_eq!(got,&source[start..end],"full source elements {i}");
   total+=1;
  }
  assert_eq!(total,1650);
 }
 #[test]fn windows_original_1650_families_nine_palace_markdown_verbatim(){
  let mut z=flate2::read::GzDecoder::new(&include_bytes!("../test-data/qimen-all-families-original-module-oracle.json.gz")[..]);
  let mut buf=String::new();z.read_to_string(&mut buf).unwrap();
  let root:Value=serde_json::from_str(&buf).unwrap();let mut total=0;
  for (i,c) in root["cases"].as_array().unwrap().iter().enumerate(){
   if c["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6)>=5{continue}
   let src=c["snapshot"].as_str().unwrap();
   let start=src.find("[九宫方盘]").unwrap();let end=src.find("[旺相休囚死·月令能量]").unwrap();
   let got=nine_palace_table(&c["expected"]).unwrap_or_else(|e|panic!("case {i}: {e}"));
   assert_eq!(got,&src[start..end],"source full markdown nine palaces {i}");
   total+=1;
  }
  assert_eq!(total,1650);
 }
 #[test]fn refuses_partial_or_different_tradition(){
  assert!(intro(&serde_json::json!({})).is_err());
  assert!(intro(&serde_json::json!({"isJinhan":true,"options":{},"cells":[]})).is_err());
 }
}
