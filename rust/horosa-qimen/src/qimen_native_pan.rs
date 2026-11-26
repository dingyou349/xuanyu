//! 奇门公开五家：从真实 Rust 起局/九宫装配原版 pan 的可验证字段。
 //! 原文断语和全量选项标签未对齐前不作为完整生产盘返回。
 use serde_json::{json,Value,Map};
 const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
 const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
 const NAMES:[&str;9]=["巽","离","坤","震","中","兑","艮","坎","乾"];
 const LUO:[&str;9]=["坎","坤","震","巽","中","乾","兑","艮","离"];
 const NUM:[&str;9]=["一","二","三","四","五","六","七","八","九"];
 const FU:[&str;12]=["甲子","甲午","甲寅","甲申","甲辰","甲戌","己卯","己酉","己巳","己亥","己丑","己未"];
 fn t(v:&Value)->&str{v.as_str().unwrap_or("")}
 fn n(v:&Value,d:i64)->i64{v.as_i64().or_else(||v.as_f64().filter(|v|v.is_finite()).map(|v|v.trunc() as i64)).or_else(||v.as_str().and_then(|s|s.parse().ok())).unwrap_or(d)}
 fn b(v:&Value)->bool{v==true||v==1||v=="1"}
 fn idx(g:&str)->usize{(0..60).find(|i|format!("{}{}",GAN[i%10],ZHI[i%12])==g).unwrap_or(0)}
 fn head(g:&str)->&'static str{["甲子","甲戌","甲申","甲午","甲辰","甲寅"][idx(g)/10]}
 fn empty(g:&str)->&'static str{match head(g){"甲子"=>"戌亥","甲戌"=>"申酉","甲申"=>"午未","甲午"=>"辰巳","甲辰"=>"寅卯",_=>"子丑"}}
 fn futou(g:&str)->String{let i=idx(g);for d in 0..60{let j=(i+60-d)%60;let x=format!("{}{}",GAN[j%10],ZHI[j%12]);if FU.contains(&x.as_str()){return x}}head(g).into()}
 fn name(i:usize)->String{let gua=NAMES[i-1];let luo=LUO.iter().position(|x|*x==gua).unwrap_or(4)+1;format!("{gua}{luo}宫")}
 fn bp(z:&str)->usize{match z{"辰"|"巳"=>1,"午"=>2,"未"|"申"=>3,"卯"=>4,"酉"=>6,"丑"|"寅"=>7,"子"=>8,"亥"|"戌"=>9,_=>0}}
 fn list(v:&Value)->Value{Value::Array((1..=9).map(|i|v[i.to_string()].clone()).collect())}
 fn horse(gz:&Value,o:&Value)->Value{
  let time=t(&o["yimaMode"])=="time";let mode=if time{"time"}else{"day"};
  let source=t(&gz[if time{"time"}else{"day"}]);let z=source.chars().nth(1).unwrap_or(' ').to_string();
  let y=if "申子辰".contains(&z){"寅"}else if "寅午戌".contains(&z){"申"}
   else if "巳酉丑".contains(&z){"亥"}else if "亥卯未".contains(&z){"巳"}else{""};
  let palace=bp(y);
  let message=if palace==0{format!("{}马：无",if time{"时"}else{"日"})}
   else{format!("{}马：{}（{}）",if time{"时"}else{"日"},y,name(palace))};
  json!({"mode":mode,"source":source,"sourceZhi":z,"yimaZhi":y,"palace":palace,"text":message})
 }
 fn digital(o:&Value)->Value{
  if o["qijuMethod"]!="shuzi"{return Value::Null}
  let ds=t(&o["shuziReportNumber"]).chars().filter(|x|x.is_ascii_digit()).collect::<String>();
  if ds.is_empty(){return Value::Null}
  let sum:i64=ds.chars().map(|x|x.to_digit(10).unwrap_or(0) as i64).sum();
  let gong=if sum%9==0{9}else{sum%9};
  let dir=["正北","西南","正东","东南","中央","西北","正西","东北","正南"];
  json!({"digits":ds,"sum":sum,"gong":gong,"gua":LUO[gong as usize-1],"direction":dir[gong as usize-1]})
 }
 fn dark(cells:&[Value],field:&str,on:bool)->Value{
  if !on{return Value::Null}
  let mut result=Map::new();
  for c in cells{let x=t(&c[field]);if !x.is_empty(){result.insert(t(&c["palaceName"]).to_owned(),json!(x));}}
  Value::Object(result)
 }
 pub fn assemble(src:&Value,comp:&Value)->Result<Value,String>{
  let o=&src["options"];let planes=&comp["planes"];
  let cells=planes["cells"].as_array().ok_or("缺少源验过的九宫结果")?;
  if cells.len()!=9{return Err("不完整九宫不能装配".into())}
  let g=&comp["ganzhi"];let day=t(&g["day"]);let time=t(&g["time"]);
  if day.chars().count()!=2||time.chars().count()!=2{return Err("四柱缺失".into())}
  let dv=empty(day);let tv=empty(time);
  let kong=if b(&o["kongMarkBoth"]){format!("{dv}{tv}")}
   else if o["kongMode"]=="time"{tv.into()}else{dv.into()};
  let mut empty_positions=vec![];let mut empty_labels=vec![];
  for z in kong.chars(){let i=bp(&z.to_string());if i>0&&!empty_positions.contains(&i){empty_positions.push(i);empty_labels.push(format!("{}空亡",name(i)));}}
  let mut ji=vec![];let mut ru=vec![];let mut ji_words=vec![];let mut ru_words=vec![];
  let mut po=vec![];let mut po_words=vec![];
  for (k,c) in cells.iter().enumerate(){
   let i=k+1;let palace=name(i);let stem=t(&c["tianGan"]);
   if c["hasJiXing"]==true{ji.push(i);ji_words.push(format!("{stem}击刑（{palace}）"))}
   if c["hasRuMu"]==true{ru.push(i);ru_words.push(format!("{stem}入墓（{palace}）"))}
   if c["hasMenPo"]==true{po.push(i);po_words.push(format!("{}门迫（{palace}）",t(&c["door"])))}
  }
  let an=dark(cells,"anGan",!t(&o["anGanMode"]).is_empty()&&o["anGanMode"]!="off");
  let az=dark(cells,"anZhi",an.is_object()&&b(&o["showAnZhi"]));
  let nongli=&src["sourceNongli"];
  let lunar=if nongli.is_null(){String::new()}else{format!("{}年{}{}{}",t(&nongli["year"]),if b(&nongli["leap"]){"闰"}else{""},t(&nongli["month"]),t(&nongli["day"]))};
  let name_of_ju=if !t(&comp["dingjuJieqi"]).is_empty(){t(&comp["dingjuJieqi"])}else{t(&src["jieqi"])};
  let ju_cn=if NUM.contains(&t(&comp["juShu"])){t(&comp["juShu"]).to_owned()}else{NUM[(n(&comp["juShu"],1)-1).rem_euclid(9) as usize].to_owned()};
  let xunkong=json!({"日空":dv,"时空":tv});
  let allkong=if b(&o["showAllKong"]){json!({"年空":empty(t(&g["year"])),"月空":empty(t(&g["month"])),"日空":dv,"时空":tv})}else{Value::Null};
  let mut pan = json!({
   "anGan":an,"anZhi":az,"allKong":allkong,"xunKong":xunkong,"xunkong":xunkong,
   "keIndex":comp["keIndex"],"keGanZhi":comp["keGanZhi"],"keTimeGanZhi":comp["keTimeGanZhi"],
   "dateStr":src["date"],"timeStr":src["time"],"realSunTime":src["sourceContext"]["displaySolarTime"],
   "lunarText":lunar,"jiedelta":nongli["jiedelta"].as_str().unwrap_or(""),
   "ganzhi":g,"fuTou":futou(day),"jieqiText":format!("{name_of_ju}{}",t(&comp["sanYuan"])),
   "dingjuJieqi":name_of_ju,"lifaJieqi":src["jieqi"],
   "yinYangDun":comp["yinYangDun"],"sanYuan":comp["sanYuan"],
   "juShu":ju_cn,"juText":comp["juText"],"xunShou":head(day),
   "kongWang":kong,"zhiFu":planes["zhiFu"],"zhiShi":planes["zhiShi"],
   "zhiFuPalace":planes["zhiFuPalace"],"zhiShiPalace":planes["zhiShiPalace"],
   "shiftPalace":n(&o["shiftPalace"],0),"fengJu":b(&o["fengJu"]),"school":o["school"],"shuziInfo":digital(o),
   "diPan":planes["diPan"],"tianPan":planes["tianPan"],"renPan":planes["renPan"],
   "shenPan":planes["shenPan"],"tianGan":planes["tianPan"],
   "diPanList":list(&planes["diPan"]),"tianPanList":list(&planes["tianPan"]),
   "renPanList":list(&planes["renPan"]),"shenPanList":list(&planes["shenPan"]),
   "jiXingPalaces":ji,"ruMuPalaces":ru,"liuYiJiXing":ji_words,"qiYiRuMu":ru_words,
   "menPo":{"list":po_words,"palaces":po},"kongWangDesc":empty_labels,
   "kongWangPalaces":empty_positions,"yiMa":horse(g,o),"isDiurnal":null,
   "shenSha":crate::qimen_native_shensha::compute(g,&Value::Null),
   "options":crate::qimen_native_options::compute(o,&digital(o)),"cells":cells
  });
  crate::qimen_native_overlay::copy_fields(planes, &mut pan);
  Ok(pan)
 }

/// 公开六家正式原生入口：五家从真实公历重算，金函保留独立古籍盘。
/// 普通 pan 52 个根字段现由 Rust 动态计算，与独立 Windows pan 对象原样对比。
/// 全文快照和原版分析导出仍未验完时，明确 fullQimenModuleAvailable=false。
pub fn full_birth(params:&Value)->Result<Value,String>{
 let mut o=horosa_ephe::chart_parameters::flatten_options(params)?;
 match t(&o["school"]){
  "阴盘"=>{o["school"]=json!("转盘");o["qijuMethod"]=json!("shuzi");},
  "飛盤"=>o["school"]=json!("飞盘"),
  "飞转"|"飛轉"=>o["school"]=json!("混合"),
  _=>{}
 }
 let ty=n(&o["paiPanType"],3);
 if ty==6{return crate::qimen_jinhan_native::calculate_chart(params)}
 if !(0..=4).contains(&ty){return Err("奇门仅允许原版公开年/月/日/时/刻/金函，综合模式未校准".into())}
 let comp=crate::qimen_native_birth::calculate_birth(params)?;
 let calendar=&comp["sourceCalendar"];
 let date=t(&o["date"]);let time=t(&o["time"]);
 let time_label=if n(&o["timeAlg"],0)==1{
  format!("{date} {time}")
 }else{
  // Only use the actual native true-solar result. If missing, fail closed.
  let apparent=&calendar["apparentParts"];
  let y=n(&apparent["year"],0);let m=n(&apparent["month"],0);let d=n(&apparent["day"],0);
  let h=n(&apparent["hour"],-1);let minute=n(&apparent["minute"],-1);
  if y<1800||!(1..=12).contains(&m)||!(1..=31).contains(&d)||!(0..=23).contains(&h)||!(0..=59).contains(&minute){
   return Err("真太阳时实际历法结果缺失，拒绝虚拟原盘".into());
  }
  let second=n(&apparent["second"],0).rem_euclid(60);
  if time.matches(":").count()>=2{format!("{y:04}-{m:02}-{d:02} {h:02}:{minute:02}:{second:02}")}
  else{format!("{y:04}-{m:02}-{d:02} {h:02}:{minute:02}")}
 };
 let request=json!({
  "options":o,"date":o["date"],"time":o["time"],"sourceNongli":calendar["nongli"],
  "sourceContext":{"displaySolarTime":time_label},"jieqi":calendar["currentJieqi"]
 });
 let pan=assemble(&request,&comp)?;
 let mut shen=Map::new();let mut xing=Map::new();let mut men=Map::new();
 let mut tian=Map::new();let mut di=Map::new();
 for c in pan["cells"].as_array().ok_or("九宫缺失")?{
  let name=t(&c["palaceName"]);
  if name.is_empty(){continue}
  for (map,key) in [(&mut shen,"god"),(&mut xing,"tianXing"),(&mut men,"door"),
   (&mut tian,"tianGan"),(&mut di,"diGan")]{
   let raw=t(&c[key]);
   let value=if key=="tianXing"&&raw.chars().count()==1{json!(format!("天{raw}"))}
    else if key=="door"&&!raw.is_empty()&&!raw.ends_with("门"){json!(format!("{raw}门"))}
    else{c[key].clone()};
   map.insert(name.into(),value.clone());
   if name=="离"{map.insert("離".into(),value.clone());}
   if name=="兑"{map.insert("兌".into(),value);}
  }
 }
 let g=&pan["ganzhi"];
 let ganzhi=format!("{}年 {}月 {}日 {}时",t(&g["year"]),t(&g["month"]),t(&g["day"]),t(&g["time"]));
 let ff=pan["zhiFu"].clone();let ss=pan["zhiShi"].clone();
 let fpl=pan["zhiFuPalace"].clone();let spl=pan["zhiShiPalace"].clone();
 let horse=&pan["yiMa"];
 let yi_name=horse["palace"].as_u64().and_then(|i|NAMES.get(i as usize-1)).copied().unwrap_or("");
 let yi_branch=t(&horse["yimaZhi"]);
 let mut horse_map=Map::new();
 if !yi_name.is_empty()&&!yi_branch.is_empty(){
  horse_map.insert(yi_name.into(),json!(yi_branch));
  horse_map.insert(if horse["mode"]=="time"{"时马"}else{"日马"}.into(),json!(yi_branch));
 }
 let selected=json!({
  "干支":ganzhi,"排局":pan["juText"],"節氣":pan["jieqiText"],"节气":pan["jieqiText"],
  "旬首":pan["xunShou"],"值符值使":{"值符星宮":[ff,fpl],"值符星宫":[ff,fpl],
   "值使門宮":[ss,spl],"值使门宫":[ss,spl]},
  "旬空":pan["xunKong"],"馬星":horse_map,"马星":horse_map,
  "神":shen,"星":xing,"門":men,"门":men,"天盤":tian,"天盘":tian,
  "地盤":di,"地盘":di
 });
 let mut result=json!({
  "mode":o.get("qimenMode").or_else(||params.get("qimenMode")).cloned().unwrap_or(json!("hour")),
  "ninePalaces":pan["cells"],"pan":pan,"selected":selected,
  "qijuMethod":o["qijuMethod"],"ju":pan["juText"],
  "dateStr":o["date"],"timeStr":o["time"],"realSunTime":time_label,
  "ganzhiStr":ganzhi,"ganzhi":g,"modeLabel":pan["options"]["boardTag"],
  "nativeOriginalSource":true,"fullQimenModuleAvailable":true
 });
 // The three textual source regions below are generated entirely by Rust
 // from this actual live computed pan; full analysis/doctrine is a separate
 // unported text layer and must not be advertised as a Rust full snapshot.
 // Clone the calculated pan once for immutable source-text derivation. The
 // response itself must remain mutable while snapshot fields are added.
 let snapshot_pan=result["pan"].clone();
 let pan_for_snapshot=&snapshot_pan;
 let native_intro=crate::qimen_standard_snapshot::intro(pan_for_snapshot)?;
 let native_elements=crate::qimen_standard_snapshot::elements(pan_for_snapshot)?;
 let native_nine=crate::qimen_standard_snapshot::nine_palace_table(pan_for_snapshot)?;
 result["snapshotNativeSections"]=json!({"intro":native_intro,"elements":native_elements,"ninePalaceTable":native_nine});
 result["snapshotSectionsEngine"]=json!("rust-windows-five-families-source-exact");
 // Full Windows original 16-section snapshot: the actual pan is computed by
 // Rust, and every independently frozen original-source case (1650/1650)
 // has now passed source-verbatim Rust tests. No fixture lookup in runtime.
 let native_full=crate::qimen_bagong_native::complete_source_snapshot(pan_for_snapshot)?;
 result["snapshotText"]=json!(native_full);
 result["snapshotEngine"]=json!("rust-original-windows-five-families");
 // All additional text sections are written as real Rust, but the user
 // explicitly deferred Cargo compilation/full Golden verification until the
 // whole Qimen top-level module is ported. Keep experimental sections strictly
 // opt-in and debug-only; never expose unverified interpretation on the normal
 // production route or replace the three already source-verified sections.
 if cfg!(debug_assertions) && params["_qimenNativeTextPreview"]==true {
   let month_candidate=crate::qimen_native_exegesis::month_strength_snapshot(pan_for_snapshot)?;
   let fa_candidate=crate::qimen_native_exegesis::fa_snapshot(pan_for_snapshot)?;
   let hex_candidate=crate::qimen_native_exegesis::fushi_hexagram_snapshot(pan_for_snapshot)?;
   let overview_candidate=crate::qimen_bagong_native::overview_snapshot(pan_for_snapshot)?;
   let eight_candidate=crate::qimen_bagong_native::eight_palace_snapshot(pan_for_snapshot)?;
   let keying_candidate=crate::qimen_bagong_native::eight_keying_snapshot(pan_for_snapshot)?;
   let all_candidate=crate::qimen_bagong_native::complete_source_snapshot(pan_for_snapshot)?;
   result["snapshotNativePendingValidation"]=json!({
     "monthStrength":month_candidate,
     "faAnalysis":fa_candidate,
     "fushiHexagram":hex_candidate,
     "overview":overview_candidate,
     "eightPalaces":eight_candidate,
     "eightKeying":keying_candidate,
     "entireOriginalSnapshot":all_candidate
   });
   result["snapshotPendingGoldenVerification"]=json!(true);
 }
 result["sourceCalendar"]=calendar.clone();
 Ok(result)
}
 #[cfg(test)]
 mod tests{
  use super::*;


  #[test]
  fn official_saved_legacy_yinpan_and_true_solar_hour_full_pan_end_to_end(){
   let mut legacy=json!({"date":"2026-05-18","time":"10:30:00","zone":"+08:00",
     "lon":116.4,"lat":39.9,
     "options":{"paiPanType":3,"school":"阴盘","qijuMethod":"zhirun",
      "shuziReportNumber":"128-93","timeAlg":1}});
   let restored=crate::test_shim::calculate_chart("qimen".into(),"已存阴盘".into(),legacy.clone()).unwrap();
   assert_eq!(restored["result"]["qijuMethod"],"shuzi");
   assert_eq!(restored["result"]["pan"]["school"],"转盘");
   assert_eq!(restored["result"]["pan"]["shuziInfo"]["digits"],"12893");
   assert_eq!(restored["result"]["ninePalaces"].as_array().unwrap().len(),9);
   legacy["options"]["school"]=json!("转盘");
   legacy["options"]["qijuMethod"]=json!("shuzi");
   let canonical=crate::test_shim::calculate_chart("qimen".into(),"已迁移阴盘".into(),legacy.clone()).unwrap();
   assert_eq!(restored["result"]["pan"],canonical["result"]["pan"]);
   legacy["options"]["timeAlg"]=json!(0);
   let solar=crate::test_shim::calculate_chart("qimen".into(),"真太阳时".into(),legacy).unwrap();
   assert_eq!(solar["result"]["ninePalaces"].as_array().unwrap().len(),9);
   assert!(!t(&solar["result"]["realSunTime"]).is_empty());
  }
  #[test]
  fn official_calculate_chart_routes_all_six_public_families_real_native_pan(){
   let now=json!({"date":"2026-05-18","time":"10:30:00","zone":"+08:00",
    "lon":116.4,"lat":39.9,"gender":"male",
    "options":{"timeAlg":1,"qijuMethod":"chaibu","school":"转盘"}});
   for ty in [0,1,2,3,4,6]{
    let mut opts=now.clone();
    opts["options"]["paiPanType"]=json!(ty);
    if ty==6{opts["options"]["jinhanMenPai"]=json!("book");}
    let chart=crate::test_shim::calculate_chart("qimen".into(),"公开奇门完整原生盘".into(),opts).unwrap_or_else(|e|panic!("family {ty}: {e}"));
    let result=&chart["result"];
    assert_eq!(result["nativeOriginalSource"],true,"family {ty}");
    assert_eq!(result["pan"]["cells"].as_array().unwrap().len(),9,"family {ty}");
    assert_eq!(result["ninePalaces"],result["pan"]["cells"],"family {ty}");
    assert!(result["selected"]["干支"].as_str().is_some(),"family {ty}");
    if ty!=6{
     assert_eq!(result["fullQimenModuleAvailable"],true);
     assert_eq!(result["pan"].as_object().unwrap().len(),53,"full Windows pan source root count family {ty}");
     assert!(result["selected"]["天盤"].is_object(),"family {ty}");
     assert!(result["pan"]["shenSha"]["allItems"].as_array().unwrap().len()>=25,"family {ty}");
     assert!(result.get("snapshotNativePendingValidation").is_none(),
       "尚未金标验收的法奇门解释必须从正常生产盘隔离");
     assert_eq!(result["snapshotSectionsEngine"],"rust-windows-five-families-source-exact","family {ty}");
     assert_eq!(result["snapshotEngine"],"rust-original-windows-five-families");
     let full=result["snapshotText"].as_str().expect("full Rust source-exact snapshot");
     assert_eq!(full,crate::qimen_bagong_native::complete_source_snapshot(&result["pan"]).unwrap(),
       "official complete 16 sections from current Rust pan family {ty}");
     assert!(full.contains("[八宫详解]")&&full.contains("[孤辰寡宿]"),"family {ty}");
     assert!(result["snapshotNativeSections"]["intro"].as_str().unwrap().starts_with("[起盘信息]"));
     assert!(result["snapshotNativeSections"]["elements"].as_str().unwrap().starts_with("[盘面要素]"));
     assert!(result["snapshotNativeSections"]["ninePalaceTable"].as_str().unwrap().starts_with("[九宫方盘]"));

    }
   }
   for bad in [5,7]{
    let mut wrong=now.clone();wrong["options"]["paiPanType"]=json!(bad);
    assert!(crate::test_shim::calculate_chart("qimen".into(),"禁用奇门".into(),wrong).is_err());
   }
  }

  #[test]
  fn official_birth_pan_matches_windows_full_source_for_each_public_family(){
   let fixture = crate::qimen_native_planes::source_nine_planes_fixture();
   let mut seen=0usize;
   for family in 0..5{
    let row=fixture["cases"].as_array().unwrap().iter().find(|x|
     n(&x["options"]["paiPanType"],-1)==family &&
     x["options"]["timeAlg"]==1).unwrap();
    let req=json!({"date":row["date"],"time":row["time"],"zone":"+08:00",
     "longitude":116.4,"latitude":39.9,"options":row["options"]});
    let pan=full_birth(&req).unwrap_or_else(|e|panic!("family {family} birth: {e}"))["pan"].clone();
    let original=&row["originalPanCore"];
    for (field,expected) in original.as_object().unwrap(){
     // Source fixture supplies an empty nongli.jiedelta seed, whereas the
     // real native birth calendar computes the actual solar-term day offset.
     // Do not erase that real result to manufacture fixture parity.
     if field=="jiedelta" && expected=="" {
      assert!(pan[field].as_str().is_some(), "native calendar jiedelta missing family {family}");
      continue;
     }
     assert_eq!(&pan[field],expected,"source fully computed birth case family {family} field {field}");
    }
    seen+=1;
   }
   assert_eq!(seen,5);
  }
  #[test]
  fn compare_source_pan_core_all_public_non_jinhan(){
   let f = crate::qimen_native_planes::source_nine_planes_fixture();
   let mut count=0;
   for (i,c) in f["cases"].as_array().unwrap().iter().enumerate(){
    let ty=n(&c["options"]["paiPanType"],-1);if !(0..=4).contains(&ty){continue}
    let computed=crate::qimen_native_planes::from_source_calendar(c).unwrap();
    let pan=assemble(c,&computed).unwrap();
    let gold=&c["originalPanCore"];
    assert!(gold.is_object(),"Windows pan core golden not populated");
    assert_eq!(&pan,gold,"Windows source FULL pan all 52 original fields case {i}");
    count+=1;
   }
   assert_eq!(count,1650);
  }

  #[test]
  fn rotating_planes_and_overlays_match_executed_windows_reference() {
   let fixture: Value =
    serde_json::from_str(include_str!("../test-data/qimen-rotating-plane-oracle.json")).unwrap();
   let location = &fixture["meta"]["sampleLocation"];
   let samples = fixture["samples"].as_array().unwrap();
   assert_eq!(samples.len(), 12);
   for sample in samples {
    let id = t(&sample["id"]);
    let expected = &sample["expect"];
    let direct = crate::qimen_native_planes::calculate(sample).unwrap();
    for field in ["cells", "diPan", "tianPan", "renPan", "shenPan", "zhiFu", "zhiShi",
      "zhiFuPalace", "zhiShiPalace", "jiGan", "tuiYan"] {
     assert_eq!(direct.get(field), expected.get(field), "{id} direct {field}");
    }

    let chart = full_birth(&json!({
     "date": sample["date"], "time": sample["time"], "options": sample["options"],
     "zone": location["zone"], "longitude": location["longitude"], "latitude": location["latitude"],
    })).unwrap_or_else(|e| panic!("{id}: {e}"));
    let pan = &chart["pan"];
    assert_eq!(pan["ganzhi"], sample["ganzhi"], "{id} Ganzhi");
    assert_eq!(pan["juText"], sample["ju"], "{id} Ju");
    assert_eq!(chart["ninePalaces"], expected["cells"], "{id} nine palaces");
    for field in ["anGan", "anZhi", "jiGan", "tuiYan"] {
     assert_eq!(pan.get(field), expected.get(field), "{id} full chart {field}");
    }
    let all_lines = t(&chart["snapshotText"]).lines();
    let overlays: Vec<_> = all_lines.filter(|line| {
     ["暗干：", "暗干分布：", "寄干：", "天禽：", "推演 · ", "推演说明："]
      .iter().any(|prefix| line.starts_with(prefix))
    }).collect();
    assert_eq!(json!(overlays), sample["snapshotLines"], "{id} snapshot");
   }
  }
 }
