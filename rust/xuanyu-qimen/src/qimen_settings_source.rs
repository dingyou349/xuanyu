//! Rust reimplementation of 15 unchanged Windows DunJiaCalc.js parameter and derivation exports.
//! Independent Windows JS oracle supplied by scripts/generate-qimen-settings-windows-source.cjs.
use serde_json::{json,Map,Value};
use std::sync::OnceLock;
static TABLES: OnceLock<Value> = OnceLock::new();
fn d()->&'static Value {
 TABLES.get_or_init(||serde_json::from_str(include_str!("../test-data/qimen-settings-source-windows-tables.json")).unwrap()).get("data").unwrap()
}
fn c(k:&str)->&Value {&d()["staticSource"][k]}
fn s(v:&Value)->&str {v.as_str().unwrap_or("")}
fn string(v:&Value)->String{match v {Value::String(x)=>x.clone(),Value::Number(x)=>x.to_string(),Value::Bool(b)=>b.to_string(),Value::Null=>String::new(),_=>"[object Object]".to_string()}}
fn ch(v:&Value,offset:usize)->String {s(v).chars().nth(offset).map(|x|x.to_string()).unwrap_or_default()}
fn obj(v:&Value,k:&str)->Value {v.get(k).cloned().unwrap_or(Value::Null)}
fn strmap(v:&Value,k:&str)->String {string(&obj(v,k))}
#[allow(dead_code)]
fn val(k:&str,n:&str)->Value{obj(c(k),n)}
fn ss(k:&str,n:&str)->String{strmap(c(k),n)}
fn truth(v:&Value)->bool {match v {Value::Null=>false,Value::Bool(b)=>*b,Value::Number(n)=>n.as_f64().map(|x|x!=0.0&&!x.is_nan()).unwrap_or(false),Value::String(s)=>!s.is_empty(),_=>true}}
fn p_int(v:&Value,default:i64)->i64 {
 let raw=string(v);let raw=raw.trim_start();let mut it=raw.char_indices().peekable();let mut end=0;
 if let Some((_,x))=it.peek(){if *x=='-'||*x=='+' {end=1;it.next();}}
 let mut digits=0;
 for (i,x) in it {if x.is_ascii_digit(){digits+=1;end=i+x.len_utf8()}else{break}}
 if digits==0{default}else{raw.get(..end).and_then(|x|x.parse().ok()).unwrap_or(default)}
}
fn p_num(v:&Value)->Option<f64>{match v {Value::Null=>Some(0.),Value::Number(n)=>n.as_f64(),Value::String(s)=>if s.trim().is_empty(){Some(0.)}else{s.parse::<f64>().ok()},Value::Bool(b)=>Some(if *b{1.}else{0.}),_=>None}}
fn norm_shift(v:&Value)->i64{let x=p_int(v,0);if x<0{0}else if x>7{x%8}else{x}}
fn method_uses(v:&Value)->bool{matches!(p_num(v),Some(3.0)|Some(4.0))}
fn qiju_options(v:&Value)->Value {
 if method_uses(v){d()["enums"]["QIJU_METHOD_OPTIONS"].clone()}else{d()["enums"]["QIJU_METHOD_NONSHI_OPTIONS"].clone()}
}
fn qiju_select(v:&Value,m:&Value)->Value{
 if method_uses(v){m.clone()}else if m=="shuzi"{json!("shuzi")}else{json!("zhirun")}
}
fn chars(s:&str)->Vec<String> {s.chars().map(|x|x.to_string()).collect()}
fn ring_gong()->Vec<String>{chars("坎艮震巽离坤兑乾")}
fn luoshu()->Vec<String>{chars("坎坤震巽中乾兑艮离")}
fn gan()->Vec<String>{chars("甲乙丙丁戊己庚辛壬癸")}
fn zhi()->Vec<String>{chars("子丑寅卯辰巳午未申酉戌亥")}
fn rot_ring(ring:&[String],at:&str)->Result<Vec<String>,String>{
 let start=ring.iter().position(|x|x==at).ok_or_else(||format!("start.not.found:{at}"))?;
 Ok(ring[start..].iter().chain(ring[..start].iter()).cloned().collect())
}
fn an_gan(mode:&str,ctx:&Value)->Result<Value,String> {
 if mode.is_empty()||mode=="off"{return Ok(Value::Null)}
 let mut out=Map::<String,Value>::new();
 if mode=="dipan" {
  if let Some(ms)=ctx["menGua"].as_object(){
   for (palace,door) in ms {
    let first=ch(door,0);
    let home=ss("DOOR_HOME",&first);
    let v=obj(&ctx["dipanGua"],&home);
    if !home.is_empty()&&truth(&v){out.insert(palace.clone(),v);}
   }
  }
  return Ok(Value::Object(out))
 }
 let yang=ctx["yy"]=="阳";let step:i64=if yang{1}else{-1};let gan=gan();let luo=luoshu();
 if mode=="manpan_fei" || mode=="manpan_fei_wu"{
   // v3.17.0: manpan_fei = 时柱旬首遁仪（值符）在地盘落宫起甲；manpan_fei_wu = 一律地盘戊宫起甲
   let dun = if mode == "manpan_fei_wu" {
     "戊".to_string()
   } else {
     let d = ch(&ctx["shiDun"], 0);
     if d.is_empty() { "戊".to_string() } else { d }
   };
   let mut start: Option<String> = None;
   if let Some(map)=ctx["dipanGua"].as_object(){
     for (k,v) in map{if ch(v, 0) == dun{start = Some(k.clone())}}
     if start.is_none() {
       for (k,v) in map{if ch(v, 0) == "戊"{start = Some(k.clone())}}
     }
   }
   let start = start.unwrap_or_else(|| "坎".to_string());
   let si=luo.iter().position(|g|g==&start).map(|x|x as i64).unwrap_or(-1);
   for i in 0..9{let k=(si+step*i).rem_euclid(9) as usize;out.insert(luo[k].clone(),json!(gan[i as usize].clone()));}
   return Ok(Value::Object(out))
 }
 if mode == "tianpan_zhuan" {
  let target = match ch(&ctx["shiGan"], 0).as_str() {
   "甲" => ch(&ctx["shiDun"], 0),
   stem => stem.to_owned(),
  };
  if target.is_empty() { return Ok(Value::Null); }

  let ring = ring_gong();
  let sky = &ctx["tianpanGua"];
  let hosted = &ctx["jiTian"];
  let stems_at = |palace: &str| {
   let primary = s(&sky[palace]);
   let secondary = if hosted["gua"] == palace { s(&hosted["gan"]) } else { "" };
   format!("{primary}{secondary}")
  };
  let host = if truth(&ctx["jiGong"]) { s(&ctx["jiGong"]) } else { "坤" };
  let host_index = ring.iter().position(|palace| palace == host);
  let source = ring.iter().position(|palace| stems_at(palace).contains(&target))
   .or_else(|| host_index.filter(|_| s(&sky["中"]).contains(&target)));
  let dest = match s(&ctx["zhishiGong"]) {
   "" | "中" => host,
   palace => palace,
  };
  let Some((from, to)) = source.zip(ring.iter().position(|palace| palace == dest)) else {
   return Ok(Value::Null);
  };
  for offset in 0..ring.len() {
   let source_palace = &ring[(from + offset) % ring.len()];
   let dest_palace = &ring[(to + offset) % ring.len()];
   out.insert(dest_palace.clone(), json!(stems_at(source_palace)));
  }
  return Ok(Value::Object(out));
 }
 let shigan=ch(&ctx["shiGan"],0);
 if shigan.is_empty(){return Ok(Value::Null)}
 let mut start=if truth(&ctx["zhishiGong"])&&ctx["zhishiGong"]!="中"{s(&ctx["zhishiGong"]).to_string()}else{"中".into()};
 if ctx["dipanGua"][&start]==shigan{start="中".into()}
 let gi=gan.iter().position(|g|g==&shigan).map(|x|x as i64).unwrap_or(-1);
 if mode=="zhishi_fei" {
   let si=luo.iter().position(|g|g==&start).map(|x|x as i64).unwrap_or(-1);
   for i in 0..9{let j=(si+step*i).rem_euclid(9) as usize;let t=(gi+i).rem_euclid(10) as usize;out.insert(luo[j].clone(),json!(gan[t].clone()));}
   return Ok(Value::Object(out))
 }
 let mut ring=ring_gong();if !yang{ring.reverse()}
 let target=if start=="中" {if truth(&ctx["jiGong"]){s(&ctx["jiGong"])}else{"坤"}}else{&start};
 let rotated=rot_ring(&ring,target)?;
 for i in 0..8{out.insert(rotated[i].clone(),json!(gan[(gi+i as i64).rem_euclid(10) as usize].clone()));}
 Ok(Value::Object(out))
}
fn get_xun(gz:&str)->String{
 let stems=gan();let branches=zhi();
 let keys=(0..60).map(|i|format!("{}{}",stems[i%10],branches[i%12])).collect::<Vec<_>>();
 let idx=keys.iter().position(|k|k==gz).unwrap_or(0);
 keys[(idx/10)*10].clone()
}
fn an_zhi(stem:&Value,time:&Value)->Value{
 if !truth(stem){return json!("")}
 let xun=get_xun(if truth(time){s(time)}else{"甲子"});
 let branch=xun.chars().nth(1).map(|x|x.to_string()).unwrap_or_default();
 let zs=zhi();let gs=gan();
 let a=zs.iter().position(|z|z==&branch);let b=gs.iter().position(|g|g==&ch(stem,0));
 match (a,b){(Some(a),Some(b))=>json!(zs[(a+b)%12]),_=>json!("")}
}
fn gods(name:&Value,preset:&Value)->Value{
 let input=if truth(name){string(name)}else{String::new()};
 if preset=="system"{json!(input)}
 else if preset=="gouchen_zhuque"{json!(input.replace("虎","勾").replace("玄","雀"))}
 else {json!(input.replace("勾","虎").replace("雀","玄"))}
}
pub(crate) fn resolve_ji_gong(mode: &str, yang: bool, jieqi: &str) -> &'static str {
 match mode {
  "gen" => "艮",
  "yang_gen_yin_kun" if yang => "艮",
  "yang_kun_yin_gen" if !yang => "艮",
  "siwei" | "bajie" => {
   let table = if mode == "siwei" { "SIWEI_JIGONG" } else { "BAJIE_JIGONG" };
   let term: String = jieqi.chars().take(2).collect();
   c(table)[&term].as_str().unwrap_or("坤")
  }
  _ => "坤",
 }
}
fn ji_gong(mode: &Value, yy: &Value, jieqi: &Value) -> Value {
 json!(resolve_ji_gong(s(mode), s(yy).starts_with('阳'), s(jieqi)))
}
fn wang_shuai(p:&Value)->Value{
 if p.is_null()||p.get("ganzhi").is_none()||p["ganzhi"].is_null(){return Value::Null}
 let month=ch(&p["ganzhi"]["month"],1);
 let month_ele=ss("BRANCH_WUXING",&month);
 let mut palaces=Vec::<Value>::new();
 if let Some(cells)=p["cells"].as_array(){
  for cell in cells{
   if truth(&cell["isCenter"]){continue}
   let star=string(&cell["tianXing"]);let door=string(&cell["door"]);
   let tian=string(&cell["tianGan"]);let di=string(&cell["diGan"]);
   let star_ele=ss("STAR_WUXING",&star);let door_ele=ss("MEN_WUXING",&door);
   let tian_ele=ss("GAN_WUXING",&tian);let di_ele=ss("GAN_WUXING",&di);
   let pn=string(&cell["palaceNum"]);let gong_ele=ss("PALACE_GUA_WUXING",&pn);
   let wl=|ele:&str| -> String {ss_from_wang(ele,&month_ele)};
   let mut row=Map::new();
   for key in ["palaceNum","palaceName","tianXing","door","tianGan","diGan"]{
    if let Some(v)=cell.get(key){if key=="tianXing"{row.insert("star".into(),v.clone());}else{row.insert(key.into(),v.clone());}}
   }
   for (key,value) in [("starWuxing",star_ele.clone()),("starWangShuai",wl(&star_ele)),
    ("doorWuxing",door_ele.clone()),("doorWangShuai",wl(&door_ele)),
    ("tianGanWangShuai",wl(&tian_ele)),("diGanWangShuai",wl(&di_ele)),
    ("gongWuxing",gong_ele.clone()),("gongWangShuai",wl(&gong_ele))]{
      row.insert(key.into(),json!(value));
   }
   palaces.push(Value::Object(row))
  }
 }
 json!({"monthBranch":month,"monthElem":month_ele,"palaces":palaces})
}
fn ss_from_wang(ele:&str,month_ele:&str)->String {
 if ele.is_empty()||month_ele.is_empty(){return String::new()}
 s(&d()["staticSource"]["WANGSHUAI_BY_MONTH"][month_ele][ele]).to_string()
}
fn shuzi(v:&Value)->Value {
 let raw=if truth(v){string(v)}else{String::new()};
 let digits=raw.chars().filter(|c|c.is_ascii_digit()).collect::<String>();
 if digits.is_empty(){return Value::Null}
 let sum:i64=digits.chars().map(|c|c.to_digit(10).unwrap() as i64).sum();
 let gong=if sum%9==0{9}else{sum%9};
 let a=&c("SHUZI_GONG_INFO")[gong.to_string()];
 json!({"digits":digits,"sum":sum,"gong":gong,"gua":a[0],"direction":a[1]})
}
fn is_backend(v:&Value)->bool{let ty=p_int(v,3);ty==3||ty==5}
fn only_options(o:&Value)->Value {
 let mut out=Vec::<String>::new();
 if p_int(&o["zhiShiType"],0)!=0{out.push("zhiShiType".into())}
 let qiju=s(&o["qijuMethod"]);let qiju=if ["zhirun","chaibu","maoshan","wurun","shuzi"].contains(&qiju){qiju}else{"chaibu"};
 if qiju=="zhirun"&&p_int(&o["zhirunLeapDays"],9)!=9{out.push("zhirunLeapDays".into())}
 if truth(&o["godsPreset"])&&o["godsPreset"]!="baihu_xuanwu"{out.push("godsPreset".into())}
 if truth(&o["jiGongMode"])&&o["jiGongMode"]!="kun"{out.push("jiGongMode".into())}
 if truth(&o["anGanMode"])&&o["anGanMode"]!="off"{out.push("anGanMode".into())}
 if truth(&o["kongMarkBoth"]){out.push("kongMarkBoth".into())}
 if norm_shift(&o["shiftPalace"])!=0&&o["shiftZhiFuMode"]=="recalc"{out.push("shiftZhiFuMode".into())}
 json!(out)
}
fn local_route(o:&Value)->bool{
 if !is_backend(&o["paiPanType"]){return true}
 if o["school"]=="飞盘"||o["school"]=="混合"||o["qijuMethod"]=="shuzi"{return true}
 only_options(o).as_array().map(|x|!x.is_empty()).unwrap_or(false)
}
fn jieqi_seed(o:&Value)->bool{
 let ty=p_int(&o["paiPanType"],3);
 let shen=["zhirun","wurun","maoshan"].contains(&s(&o["qijuMethod"]));
 if ty==2||ty==6{return true}
 if ty==0||ty==1{return false}
 if ty==4{return shen}
 local_route(o)&&shen
}
fn seed_years(o:&Value,year:&Value)->Value{
 let Some(y)=p_num(year)else{return json!([])};
 if !y.is_finite()||y==0.0{return json!([])}
 let ty=p_int(&o["paiPanType"],3);
 if y.fract()==0.0 && y>=i64::MIN as f64 && y<i64::MAX as f64{
  let v=y as i64;
  if ty==2||ty==6{json!([v-1,v,v+1])}else{json!([v-1,v])}
 }else if ty==2||ty==6{json!([y-1.0,y,y+1.0])}else{json!([y-1.0,y])}
}
fn seed_sig(seeds:&Value)->Value{
 let mut keys=seeds.as_object().map(|o|o.iter().filter(|(_,v)|truth(v)).map(|(k,_)|k.clone()).collect::<Vec<_>>()).unwrap_or_default();
 keys.sort();json!(format!("seed:{}",keys.join(",")))
}
pub fn compute(method:&str,args:&[Value])->Result<Value,String>{
 if args.len()>4{return Err("source settings exceeds argument count".into())}
 let nil=Value::Null;
 let a=args.first().unwrap_or(&nil);let b=args.get(1).unwrap_or(&nil);let c=args.get(2).unwrap_or(&nil);
 match method{
  "qijuMethodUsesJieqiFa"=>Ok(json!(method_uses(a))),
  "qijuMethodOptionsFor"=>Ok(qiju_options(a)),
  "qijuMethodSelectValue"=>Ok(qiju_select(a,b)),
  "panAnGan"=>an_gan(s(a),b),
  "anZhiOf"=>Ok(an_zhi(a,b)),
  "applyGodsPreset"=>Ok(gods(a,b)),
  "resolveJiGong"=>Ok(ji_gong(a,b,c)),
  "buildQimenWangShuai"=>Ok(wang_shuai(a)),
  "computeShuziYongShenGong"=>Ok(shuzi(a)),
  "isKinqimenMode"=>Ok(json!(is_backend(a))),
  "qimenLocalOnlyOverrides"=>Ok(only_options(a)),
  "isQimenLocalRoute"=>Ok(json!(local_route(a))),
  "needJieqiYearSeed"=>Ok(json!(jieqi_seed(a))),
  "jieqiSeedYears"=>Ok(seed_years(a,b)),
  "jieqiSeedSignature"=>Ok(seed_sig(a)),
  "fullSettingsBatch"=> {
   let pan=a;let opts=b;let context=c;
   let mut dark=Map::<String,Value>::new();
   for mode in ["dipan","zhishi_fei","zhishi_zhuan","manpan_fei"]{dark.insert(mode.into(),an_gan(mode,context)?);}
   if context["tianpanGua"].is_object() {
    dark.insert("tianpan_zhuan".into(), an_gan("tianpan_zhuan", context)?);
   }
   let mode=s(&opts["anGanMode"]);let active=an_gan(mode,context)?;
   let mut branches=Map::<String,Value>::new();
   if let Some(map)=active.as_object(){for (pal,stem) in map{
     branches.insert(pal.clone(),an_zhi(stem,&pan["ganzhi"]["time"]));
   }}
   Ok(json!({"darkGans":dark,"activeDarkGans":active,"darkBranches":branches,
    "jiGong":ji_gong(&opts["jiGongMode"],&context["yy"],&opts["jieqi"]),
    "wangShuai":wang_shuai(pan),"shuzi":shuzi(&opts["shuziNumber"]),
    "route":{"backend":is_backend(&opts["paiPanType"]),"local":local_route(opts),
      "overrides":only_options(opts),"needJieqiSeed":jieqi_seed(opts),
      "seedYears":seed_years(opts,&opts["year"]),"seedSignature":seed_sig(&opts["seeds"])},
    "qiju":{"usesJieqi":method_uses(&opts["paiPanType"]),
      "options":qiju_options(&opts["paiPanType"]),
      "selectValue":qiju_select(&opts["paiPanType"],&opts["qijuMethod"])}
   }))
  },
  _=>Err(format!("unknown original Windows Qimen settings function {method}"))
 }
}
pub fn rpc(req:&Value)->Result<Value,String> {
 let method=req["method"].as_str().ok_or("missing method")?;
 let args=req["args"].as_array().ok_or("missing args")?;
 compute(method,args)
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn all_15_real_original_js_functions_4247_exact_json_cases(){
  let fixture:Value=serde_json::from_str(include_str!("../test-data/qimen-settings-source-windows-oracle.json")).unwrap();
  let rows=fixture["cases"].as_array().unwrap();
  assert_eq!(rows.len(),4247);
  let mut funcs=std::collections::HashSet::new();
  for (i,row) in rows.iter().enumerate(){
    let name=s(&row["method"]);funcs.insert(name.to_owned());
    let result=compute(name,row["args"].as_array().unwrap()).unwrap();
    assert_eq!(result,row["expected"],"source Qimen settings #{} {}",i,name);
  }
  assert_eq!(funcs.len(),15);
 }
 #[test]
 fn rpc_batch_matches_underlying_actual_rust_algorithms_and_fails_closed(){
  let doc:Value=serde_json::from_str(include_str!("../test-data/qimen-settings-source-windows-oracle.json")).unwrap();
  let p=doc["cases"].as_array().unwrap().iter().find(|r|r["method"]=="buildQimenWangShuai"&&r["expected"]["palaces"][0].is_object()).unwrap()["args"][0].clone();
  let opts=json!({"paiPanType":3,"qijuMethod":"zhirun","anGanMode":"dipan","jiGongMode":"bajie","jieqi":"立春","year":2026,"shuziNumber":"18-9","seeds":{"2025":true}});
  let context=json!({"yy":"阳","shiGan":"甲","zhishiGong":"坤","jiGong":"坤","menGua":{"坎":"休"},"dipanGua":{"坎":"甲"}});
  let req=json!({"method":"fullSettingsBatch","args":[p,opts,context]});
  let rpc=crate::test_shim::universal_backend_rpc("dunjia/settings-source-native".into(),Some(req.clone())).unwrap();
  assert_eq!(rpc["ResultCode"],0);
  assert_eq!(rpc["fullQimenModuleAvailable"],false);
  let out=&rpc["Result"];
  assert_eq!(out["activeDarkGans"],compute("panAnGan",&[json!("dipan"),context]).unwrap());
  assert_eq!(out["route"]["needJieqiSeed"],json!(true));
  assert!(compute("invented",&[]).is_err());
 }
}
