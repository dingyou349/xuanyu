//! 星阙奇门原版 options 全标签/布尔归一/盘型文案。
 //! 下拉标签真表按原版 Windows JS 常量提取，非拼造模拟值。
 use serde_json::{json,Value};
 use crate::qimen_native_overlay::{gong_spec, view_label};
 fn t(v:&Value)->&str{v.as_str().unwrap_or("")}
 fn n(v:&Value,d:i64)->i64{v.as_i64().or_else(||v.as_str().and_then(|s|s.parse().ok())).unwrap_or(d)}
 fn b(v:&Value)->bool{v==true||v==1||v=="1"}
 fn fallback(v:&Value)->String{
  if v.is_null(){String::new()}else if let Some(s)=v.as_str(){s.to_owned()}else{v.to_string()}
 }
 fn label(tables:&Value,table:&str,key:&Value)->String{
  if let Some(arr)=tables[table].as_array(){
   for item in arr{if item["value"]==*key{return t(&item["label"]).into()}}
  }
  fallback(key)
 }
 fn val_or(v:&Value,fallback:&str)->Value{
  if v.is_null()||t(v)==""{json!(fallback)}else{v.clone()}
 }
 pub fn compute(o:&Value,shuzi_info:&Value)->Value{
  let tables:Value=serde_json::from_str(include_str!("../test-data/qimen-shensha-original-source-tables.json")).expect("Windows options source constants");
  let tb=&tables["values"];
  let lookup=|table:&str,v:&Value|label(tb,table,v);
  let ty=n(&o["paiPanType"],3);
  let school=if ["飞盘","飛盤"].contains(&t(&o["school"])){"飞盘"}
   else if ["混合","飞转","飛轉"].contains(&t(&o["school"])){"混合"}else{"转盘"};
  let method=if o["school"]=="阴盘"{"shuzi"}else if t(&o["qijuMethod"]).is_empty(){"zhirun"}else{t(&o["qijuMethod"])};
  let _m=t(&o["yueJiaQiJuType"]);
  let mnum=n(&o["yueJiaQiJuType"],0);
  let year_ju=if o["yearJiaJu"]=="yinian"{"yinian"}else{"sanyuan"};
  let day_ju=if t(&o["dayJiaJu"]).is_empty(){"yiyuan"}else{t(&o["dayJiaJu"])};
  let ke_ju=if t(&o["keJiaFenDun"]).is_empty(){"zihou"}else{t(&o["keJiaFenDun"])};
  let gods=if t(&o["godsPreset"]).is_empty(){"baihu_xuanwu"}else{t(&o["godsPreset"])};
  let jigong=if t(&o["jiGongMode"]).is_empty(){"kun"}else{t(&o["jiGongMode"])};
  let angan=if t(&o["anGanMode"]).is_empty(){"off"}else{t(&o["anGanMode"])};
  let mix=|key:&str|{if o[key]=="zhuan"||o[key]=="fei"{t(&o[key])}else{""}};
  let shift=n(&o["shiftPalace"],0).rem_euclid(8);
  let tag_fam=lookup("PAIPAN_OPTIONS",&json!(ty)).replace("奇门","").replace("排盘","");
  let method_short=if method=="shuzi"&&!shuzi_info.is_null(){"阴盘"}
   else if ty==0{if year_ju=="yinian"{"逐年"}else{"三元"}}
   else if ty==1{if mnum==2{"逐月"}else if mnum==1{"年支"}else{"符头"}}
   else if ty==2{"节气"}else if ty==4{"十分局"}
   else{""};
  let ms=if method_short==""{lookup("QIJU_METHOD_OPTIONS",&json!(method))}else{method_short.into()};
  let school_label=if school=="飞盘"{"飞盘"}else if school=="混合"{"飞转"}else{"转盘"};
  let dingfa=if method=="shuzi"&&!shuzi_info.is_null(){"阴盘·报数定局".to_owned()}
   else if ty==0{if year_ju=="yinian"{"逐年换局·皆阴遁".into()}else{"三元起宫·皆阴遁".into()}}
   else if ty==1{if mnum==2{"逐月换局·皆阴遁".into()}else if mnum==1{"年支直取·皆阴遁".into()}else{"年符头定局·皆阴遁".into()}}
   else if ty==2{"节气三元·六十日一局".into()}
   else if ty==4{if ke_ju=="jieqi"{"十分局·节气分遁".into()}else{"十分局·子后阳午后阴".into()}}
   else{lookup("QIJU_METHOD_OPTIONS",&json!(method))};
  let mut out=json!({
   "sexLabel":lookup("SEX_OPTIONS",&o["sex"]),
   "dateTypeLabel":lookup("DATE_TYPE_OPTIONS",&o["dateType"]),
   "leapLabel":lookup("LEAP_MONTH_OPTIONS",&o["leapMonthType"]),
   "xuShiLabel":lookup("XUSHI_OPTIONS",&o["xuShiSuiType"]),
   "jieQiLabel":lookup("JIEQI_OPTIONS",&o["jieQiType"]),
   "paiPanLabel":lookup("PAIPAN_OPTIONS",&json!(ty)),
   "zhiShiLabel":if school!="转盘"{"飞宫定序(取法不适用)".into()}
    else if n(&o["zhiShiType"], 0) == 3 {"天禽值符-阳遁死门·阴遁生门".into()}
    else{lookup("ZHISHI_OPTIONS",&o["zhiShiType"])},
   "yueJiaLabel":lookup("YUEJIA_QIJU_OPTIONS",&o["yueJiaQiJuType"]),
   "yearLabel":lookup("YEAR_GZ_OPTIONS",&o["yearGanZhiType"]),
   "monthLabel":lookup("MONTH_GZ_OPTIONS",&o["monthGanZhiType"]),
   "dayLabel":lookup("DAY_GZ_OPTIONS",&o["dayGanZhiType"]),
   "daySwitchLabel":lookup("DAY_SWITCH_OPTIONS",&o.get("after23NewDay").cloned().unwrap_or(json!(0))),
   "qijuMethodLabel":lookup("QIJU_METHOD_OPTIONS",&json!(method)),
   "schoolLabel":lookup("SCHOOL_OPTIONS",&json!(school)),
   "godsPreset":gods,"godsPresetLabel":lookup("GODS_PRESET_OPTIONS",&json!(gods)),
   "jiGongMode":jigong,"jiGongModeLabel":if jigong == "yang_kun_yin_gen" {
    "阳遁寄坤·阴遁寄艮".into()
   } else { lookup("JIGONG_MODE_OPTIONS", &json!(jigong)) },
   "feiXingShun":b(&o["feiXingShun"]),"feiMenShun":b(&o["feiMenShun"]),
   "feiShenShun":b(&o["feiShenShun"]),
   "feiMenZhongCan":o.get("feiMenZhongCan").map(|x|!(*x==false||*x==0||*x=="0")).unwrap_or(true),
   "feiMenZhongShow":b(&o["feiMenZhongShow"]),
   "mixTian":mix("mixTian"),"mixXing":mix("mixXing"),
   "mixMen":mix("mixMen"),"mixShen":mix("mixShen"),
   "kongMarkBoth":b(&o["kongMarkBoth"]),"showAllKong":b(&o["showAllKong"]),
   "shiftZhiFuMode":if o["shiftZhiFuMode"]=="recalc"{"recalc"}else{"follow"},
   "dayJiaJu":day_ju,"dayJiaJuLabel":lookup("DAYJIA_JU_OPTIONS",&json!(day_ju)),
   "keJiaFenDun":ke_ju,"keJiaFenDunLabel":lookup("KEJIA_FENDUN_OPTIONS",&json!(ke_ju)),
   "keZiZhengHuanShi":b(&o["keZiZhengHuanShi"]),
   "yearJiaJu":year_ju,"yearJiaJuLabel":lookup("YEARJIA_JU_OPTIONS",&json!(year_ju)),
   "anGanModeLabel":if angan == "tianpan_zhuan" { "时干加值使·按天盘干序转".into() }
    else if angan == "manpan_fei" { "满盘旋转飞(值符地盘宫起甲)".into() }
    else if angan == "manpan_fei_wu" { "满盘旋转飞(地盘戊宫起甲)".into() }
    else { lookup("ANGAN_MODE_OPTIONS", &json!(angan)) },
   "fullNameTips":b(&o["fullNameTips"]),
   "dingFaLabel":dingfa,
   "boardTag":format!("{}·{}（{}）",if tag_fam.is_empty(){"时家"}else{&tag_fam},school_label,ms),
   "kongModeLabel":lookup("KONG_MODE_OPTIONS",&val_or(&o["kongMode"],"day")),
   "yimaModeLabel":lookup("MA_MODE_OPTIONS",&val_or(&o["yimaMode"],"day")),
   "timeAlgLabel":if n(&o["timeAlg"],0)==1{"直接时间"}else{"真太阳时"},
   "shiftLabel":lookup("YIXING_OPTIONS",&json!(shift)),
   "fengJuLabel":if b(&o["fengJu"]){"已封局"}else{"未封局"}
  });
  for key in ["showJiGan", "showTianQin"] {
   if b(&o[key]) { out[key] = Value::Bool(true); }
  }
  if school == "转盘" && n(&o["zhiShiType"], 0) == 3 {
   out["zhiShiType"] = json!(3);
  }
  let view = t(&o["tuiYanView"]);
  if let Some(label) = view_label(view) {
   out["tuiYanView"] = json!(view);
   out["tuiYanViewLabel"] = json!(label);
   out["tuiYanGong"] = json!(gong_spec(o));
  }
  if !t(&o["chartCategory"]).is_empty(){out.as_object_mut().unwrap().insert("chartCategory".into(),o["chartCategory"].clone());}
  // Strict source comparison rejects a layout label that only *looks* similar.
  out
 }
 #[cfg(test)]
 mod tests{
  use super::*;
  #[test]
  fn all_original_1650_public_pan_option_objects_match_windows(){
   let doc:Value=serde_json::from_str(include_str!("../test-data/qimen-original-native-nine-planes.json")).unwrap();
   let mut tested=0;
   for (i,c) in doc["cases"].as_array().unwrap().iter().enumerate(){
    if c["options"]["paiPanType"].as_i64().unwrap_or(6)>=5{continue}
    let got=compute(&c["options"],&c["originalPanCore"]["shuziInfo"]);
    for (k,v) in c["originalPanCore"]["options"].as_object().unwrap(){
     assert_eq!(&got[k],v,"Windows pan.options case {i} field {k}");
    }
    tested+=1;
   }
   assert_eq!(tested,1650);
  }
 }
