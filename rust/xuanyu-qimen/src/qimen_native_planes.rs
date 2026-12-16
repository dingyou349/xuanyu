//! 星阙奇门飞盘原生九宫主链：宫位九星／天盘／八门九门／九神、阴阳
//! 逆顺飞、中五宫、移星与值符值使。直接计算源规则，不使用 Golden 查找答案。
//! 作为奇门一级模块主计算内核的一部分；只通过全字段实盘核对后才允许接入正式主排盘。
use crate::qimen_native_overlay::{self, Chart as OverlayChart};
use crate::qimen_settings_source::{compute, resolve_ji_gong};
use serde_json::{json, Value};

pub(super) const LUO: [&str;9]=["坎","坤","震","巽","中","乾","兑","艮","离"];
pub(super) const GRID: [&str;9]=["巽","离","坤","震","中","兑","艮","坎","乾"];
pub(super) const STARS: [&str;9]=["蓬","芮","冲","辅","禽","心","柱","任","英"];
pub(super) const GATE: [&str;9]=["休","死","伤","杜","中","开","惊","生","景"];
const YANG_GODS:[&str;9]=["符","蛇","阴","合","勾","常","雀","地","天"];
const YIN_GODS:[&str;9]=["符","蛇","阴","合","虎","常","玄","地","天"];
const GAN: [&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI: [&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
pub(super) const OUTER: [usize;8]=[1,2,3,6,9,8,7,4];
fn t(v:&Value)->&str{v.as_str().unwrap_or("")}
#[allow(dead_code)]
fn chr(s:&str)->&str{s.get(..3).unwrap_or("")}
fn n(v:&Value,d:i64)->i64{v.as_i64().or_else(||v.as_str().and_then(|s|s.parse().ok())).unwrap_or(d)}
pub(super) fn enabled(o:&Value,name:&str)->bool{
 let v=&o[name]; match v{Value::Bool(b)=>*b,Value::Number(k)=>k.as_i64()!=Some(0),Value::String(s)=>s!="0"&&!s.is_empty(),_=>false}
}
fn lp(i:i32)->usize{(i-1).rem_euclid(9) as usize+1}
fn palace(s:&str)->usize{LUO.iter().position(|x|*x==s).map(|i|i+1).unwrap_or(0)}
fn grid_palace(p:usize)->usize{GRID.iter().position(|x|*x==LUO[p-1]).map(|i|i+1).unwrap_or(0)}
fn plain(v:&[String])->Value{
 let mut o=serde_json::Map::new();for i in 1..=9{o.insert(i.to_string(),json!(v[i]));}Value::Object(o)
}
fn xun(gz:&str)->(String,String){
 let index=(0..60).find(|i|format!("{}{}",GAN[i%10],ZHI[i%12])==gz).unwrap_or(0);
 let i=(index/10)*10;
 let head=format!("{}{}",GAN[i%10],ZHI[i%12]);
 let dun=match i{0=>"戊",10=>"己",20=>"庚",30=>"辛",40=>"壬",_=>"癸"};
 (head,dun.to_owned())
}
fn earth(ju:&str)->Result<Vec<String>,String>{
 let yin=ju.contains("阴遁");let numbers="一二三四五六七八九";
 let j=ju.chars().find_map(|x|numbers.chars().position(|n|n==x)).ok_or("飞盘局数缺失")?;
 let stems=if yin{["戊","乙","丙","丁","癸","壬","辛","庚","己"]}
 else{["戊","己","庚","辛","壬","癸","丁","丙","乙"]};
 let mut e=vec![String::new();10];
 for k in 0..9{e[(j+k)%9+1]=stems[k].to_owned();}
 Ok(e)
}
fn shift_ring(input:&[String],count:usize)->Vec<String>{
 let mut out=input.to_vec();let step=count%8;
 for i in 0..8{out[OUTER[(i+step)%8]]=input[OUTER[i]].clone();}
 out
}
fn shift_p(p:usize,count:usize)->usize{
 OUTER.iter().position(|x|*x==p).map(|i|OUTER[(i+count%8)%8]).unwrap_or(p)
}
fn map_to_grid(p:&[String])->Vec<String>{
 let mut out=vec![String::new();10];
 for g in 1..=9{out[grid_palace(g)]=p[g].clone()} out
}
fn first(s:&str)->String{s.chars().next().map(|c|c.to_string()).unwrap_or_default()}

const RING:[usize;8]=[1,8,3,4,9,2,7,6];
const ROT_DOOR:[&str;8]=["休","生","伤","杜","景","死","惊","开"];
fn rotated<T:Clone+PartialEq>(slice:&[T], at:&T)->Result<Vec<T>,String>{
 let i=slice.iter().position(|x|x==at).ok_or("八宫飞转锚不存在")?;
 Ok((0..slice.len()).map(|k|slice[(i+k)%slice.len()].clone()).collect())
}
fn rotating_star(home: usize, host: usize) -> &'static str {
 let palace = if home == 5 { host } else { home };
 match STARS[palace - 1] {
  "芮" => "内",
  star => star,
 }
}
fn special_door(opts:&Value,yin:bool,jq:&str)->String{
 match n(&opts["zhiShiType"],0){
 1=>if yin{"死".into()}else{"生".into()},
 3=>if yin{"生".into()}else{"死".into()},
 2=>{
  let doors=[
   ("冬至小寒大寒","休"),("立春雨水惊蛰","生"),("春分清明谷雨","伤"),
   ("立夏小满芒种","杜"),("夏至小暑大暑","景"),("立秋处暑白露","死"),
   ("秋分寒露霜降","惊"),("立冬小雪大雪","开")];
  doors.iter().find(|(terms,_)|terms.contains(jq)&&!jq.is_empty()).map(|(_,d)|(*d).into()).unwrap_or("死".into())
 },
 _=>"死".into()
 }
}
struct RotPlate{
 sky:Vec<String>,star:Vec<String>,door:Vec<String>,god:Vec<String>,
 zfp:usize,zsp:usize,door_name:String
}
fn zhuan(earth:&[String],gz:&str,ju:&str,opts:&Value,jieqi:&str,meta_yin:bool)->Result<RotPlate,String>{
 let yin=ju.contains("阴遁");
 let mut ring=RING.to_vec();if yin{ring.reverse()}
 let jstr="一二三四五六七八九";
 let j=jstr.chars().position(|c|ju.contains(c)).ok_or("奇门转盘原版局数缺失")? as i32;
 let index=(0..60).find(|i|format!("{}{}",GAN[i%10],ZHI[i%12])==gz).unwrap_or(0);
 let xi=(index/10) as i32;let hgan=(index%10) as usize;
 // 对照原版 zhifuPai、zhishiPai：旬首依甲子/甲戌/甲申/甲午/甲辰/甲寅，
 // 阳逐宫、阴逆数；值符榜首数与落宫数源于不同的历代传本数字串。
 let step=if yin{-1}else{1};
 let first_slot=(j+step*xi).rem_euclid(9);
 let zf_index=if hgan==0{first_slot}else{
  let n=hgan as i32-1;
  if n<3{(j-step*(n+1)).rem_euclid(9)}
  else{(j+step*(n-3)).rem_euclid(9)}
 };
 let door_idx=first_slot as usize;
 let zf_raw=STARS[door_idx].to_string();
 let door_raw=GATE[door_idx].to_string();
 let star_gong=zf_index as usize+1;
 let zs_gong=(first_slot+step*hgan as i32).rem_euclid(9) as usize+1;
 let starting_door=if zf_raw=="禽"{special_door(opts,meta_yin,jieqi)}
  else if door_raw=="中"{"死".into()}else{door_raw};
 let host = palace(resolve_ji_gong(t(&opts["jiGongMode"]), !yin, jieqi));
 let star_home = if zf_raw == "禽" { host } else { door_idx + 1 };
 let mut star=vec![String::new();10];let mut door=vec![String::new();10];
 let mut god=vec![String::new();10];let mut sky=vec![String::new();10];
 let mut rotdoors=ROT_DOOR.to_vec();
 if yin{rotdoors.reverse();}
 let rd=rotated(&rotdoors,&starting_door.as_str())?;
 let ring_star=rotated(&ring,&if star_gong==5{host}else{star_gong})?;
 let ring_door=rotated(&ring,&if zs_gong==5{host}else{zs_gong})?;
 let star_home_ring = rotated(&ring, &star_home)?;
 for i in 0..8{
  let home = star_home_ring[i];
  let dest = ring_star[i];
  // 九星带各自本宫的地盘干。起点和落点同宫时，星与干一同伏吟。
  star[dest] = rotating_star(home, host).to_owned();
  sky[dest] = earth[home].clone();
  door[ring_door[i]]=rd[i].to_string();
 }
 let seq=if yin{"符蛇阴合虎玄地天"}else{"符蛇阴合勾雀地天"};
 for (i,ch) in seq.chars().enumerate(){
  let value=ch.to_string();
  god[ring_star[i]]=if opts["godsPreset"]=="gouchen_zhuque"{value.replace("虎","勾").replace("玄","雀")}
   else{value.replace("勾","虎").replace("雀","玄")};
 }
 sky[5]=earth[5].clone();
 Ok(RotPlate{sky,star,door,god,zfp:star_gong,zsp:zs_gong,door_name:starting_door})
}

fn branch_palace(b:&str)->usize{
 match b{
 "辰"|"巳"=>1,"午"=>2,"未"|"申"=>3,"卯"=>4,"酉"=>6,
 "丑"|"寅"=>7,"子"=>8,"亥"|"戌"=>9,_=>0}
}
fn day_void(gz:&str)->&'static str{
 match xun(gz).0.as_str(){"甲子"=>"戌亥","甲戌"=>"申酉","甲申"=>"午未",
 "甲午"=>"辰巳","甲辰"=>"寅卯","甲寅"=>"子丑",_=>"戌亥"}
}
fn yima_pos(source:&Value,options:&Value)->usize{
 let field=if options["yimaMode"]=="time"{"time"}else{"day"};
 let b=t(&source["ganzhi"][field]).chars().nth(1).unwrap_or(' ');
 let zhi=if "申子辰".contains(b){"寅"}
 else if "寅午戌".contains(b){"申"}
 else if "巳酉丑".contains(b){"亥"}
 else if "亥卯未".contains(b){"巳"}
 else{""};
 branch_palace(zhi)
}
fn flags(i:usize,tian:&str,door:&str)->(bool,bool,bool){
 let j=match i{1=>"壬癸",2=>"辛",3=>"己",4=>"戊",7=>"庚",_=>""};
 let ru=match i{1=>"辛壬",3=>"甲癸",7=>"丁己庚",9=>"乙丙戊",_=>""};
 let mp=match i{1|4=>"开惊",2=>"休",3|7=>"伤杜",6|9=>"景",8=>"生死",_=>""};
 let ch=door.chars().next().unwrap_or(' ');
 (!tian.is_empty()&&j.contains(tian),!tian.is_empty()&&ru.contains(tian),
  ch!=' '&&mp.contains(ch))
}
fn gua_map(values: &[String]) -> serde_json::Map<String, Value> {
 GRID.iter().zip(&values[1..]).map(|(gua, value)| ((*gua).to_owned(), json!(value))).collect()
}
/// Return native four flying planes + genuine value star/door markers, no source expected lookup.
pub fn calculate(source:&Value)->Result<Value,String>{
 let opts=&source["options"];let school=t(&opts["school"]);
 if school!="飞盘"&&school!="转盘"&&school!="混合"{return Err("奇门仅允许原版转盘/飞盘/混合盘".into())}
 // 原版年/月/日家把各自主柱作为九宫起布锚点，时/刻家仍以时柱为锚。
 let anchor=match n(&opts["paiPanType"],3){0=>"year",1=>"month",2=>"day",_=>"time"};
 let gz=t(&source["ganzhi"][anchor]);if gz.chars().count()!=2{return Err("奇门排盘锚柱干支不完整".into())}
 let ju=t(&source["ju"]);let yin=ju.contains("阴遁");let step=if yin{-1}else{1};
 let eg=earth(ju)?; let (head,dun)=xun(gz);
 let hv=(1..=9).find(|i|eg[*i]==dun).ok_or("找不到旬首地盘遁仪")?;
 let timegan=first(gz);let mut pp=hv;
 if timegan!="甲"{if let Some(i)=(1..=9).find(|i|eg[*i]==timegan){pp=i}}
 let xord=GAN.iter().position(|x|*x==timegan).map(|i|i+1).unwrap_or(1);
 let pu=lp(hv as i32+step*(xord as i32-1));
 let sx=if !yin||enabled(opts,"feiXingShun"){1}else{-1};
 let sm=if !yin||enabled(opts,"feiMenShun"){1}else{-1};
 let sg=if !yin||enabled(opts,"feiShenShun"){1}else{-1};
 let mut star=vec![String::new();10];let mut sky=vec![String::new();10];
 let mut door=vec![String::new();10];let mut gods=vec![String::new();10];
 for i in 1..=9 {star[lp(pp as i32+sx*(i as i32-hv as i32))]=STARS[i-1].to_owned();}
 let dpan=(pp as i32-hv as i32).rem_euclid(9);
 for i in 1..=9{sky[lp(i as i32+dpan)]=eg[i].clone();}
 let gate_center=opts.get("feiMenZhongCan").map(|v|v!=false&&v!=0&&v!="0").unwrap_or(true);
 let vd;
 let vdp;
 if gate_center{
  for i in 1..=9{door[lp(pu as i32+sm*(i as i32-hv as i32))]=GATE[i-1].into();}
  vd=GATE[hv-1].to_owned();vdp=pu;
 }else{
  let ring=[1,2,3,4,6,7,8,9];let doors=["休","死","伤","杜","开","惊","生","景"];
  vd=(if hv==5{"死"}else{GATE[hv-1]}).to_owned();
  let home=doors.iter().position(|x|*x==vd).ok_or("值使八门本位缺失")?;
  let hv8=if hv==5{ring[home]}else{hv};
  let k=ring.iter().position(|x|*x==hv8).ok_or("值使八宫无法定位")?;
  let target=((k as i32+step*(xord as i32-1)).rem_euclid(8)) as usize;
  for n in 0..8{
   let pos=(target as i32+sm*n as i32).rem_euclid(8) as usize;
   door[ring[pos]]=doors[(home+n)%8].to_owned();
  }
  if enabled(opts,"feiMenZhongShow"){door[5]="中".into();}
  vdp=(1..=9).find(|i|door[*i]==vd).unwrap_or(2);
 }
 let gods_src=if yin{&YIN_GODS}else{&YANG_GODS};
 for (i,g) in gods_src.iter().enumerate(){gods[lp(pp as i32+sg*i as i32)]=(*g).to_owned();}
 let mut raw_zfp=pp;let mut raw_zsp=vdp;
 let mut original_door = vd;
 let meta_yin = source["paiPanYy"].as_str().map(|v| v.starts_with('阴')).unwrap_or(yin);
 let jieqi = t(&source["jieqi"]);
 // 数字起局能改排盘遁向，值符名称与寄干附加层仍按所属排盘家的遁向取寄宫。
 let host_gua = resolve_ji_gong(t(&opts["jiGongMode"]), !meta_yin, jieqi);
 let host = palace(host_gua);
 let rotate_stars = school != "飞盘" && (school != "混合" || opts["mixXing"] != "fei");
 let rotate_sky = school != "飞盘" && (school != "混合" || opts["mixTian"] != "fei");
 if school!="飞盘"{
  let z=zhuan(&eg,gz,ju,opts,jieqi,meta_yin)?;
  if school=="转盘"{
   star=z.star;sky=z.sky;door=z.door;gods=z.god;
   raw_zfp=z.zfp;raw_zsp=z.zsp;original_door=z.door_name;
  }else{
   let layer=|name:&str,default:&str|{let v=t(&opts[name]);if v=="fei"||v=="zhuan"{v.to_string()}else{default.to_string()}};
   let mm=layer("mixMen","fei");let ms=layer("mixShen","fei");
   if rotate_stars{star=z.star;raw_zfp=z.zfp;}
   if rotate_sky{sky=z.sky;}
   if mm=="zhuan"{door=z.door;raw_zsp=z.zsp;original_door=z.door_name;}
   if ms=="zhuan"{gods=z.god;}
  }
 }
 if school=="转盘"{
  for g in &mut gods{
   if opts["godsPreset"]=="gouchen_zhuque"{*g=g.replace('虎',"勾").replace('玄',"雀")}
   else{*g=g.replace('勾',"虎").replace('雀',"玄");}
  }
 }

 let sh=n(&opts["shiftPalace"],0).rem_euclid(8) as usize;
 let d=shift_ring(&map_to_grid(&eg),sh);
 let sky=shift_ring(&map_to_grid(&sky),sh);
 let doors=shift_ring(&map_to_grid(&door),sh);
 let gods=shift_ring(&map_to_grid(&gods),sh);
 let stars=shift_ring(&map_to_grid(&star),sh);
 let hosted = if rotate_sky {
  qimen_native_overlay::hosted_stem(&eg[5], &eg[host], &d, &sky)
 } else { None };
 let mut zfp=shift_p(grid_palace(raw_zfp),sh);let mut zsp=shift_p(grid_palace(raw_zsp),sh);
 let mut star_name = if rotate_stars { rotating_star(hv, host) } else { STARS[hv - 1] }.to_owned();
 let mut door_name = original_door;
 if school!="飞盘"&&(star_name=="芮"||star_name=="禽"){star_name="内".into();}
 if sh!=0 && opts["shiftZhiFuMode"]=="recalc"{
  if let Some(dg)=(1..=9).find(|i|d[*i]==dun){
   let luo_num=LUO.iter().position(|g|*g==GRID[dg-1]).unwrap_or(4);
   let new_star = if rotate_stars{
    rotating_star(luo_num + 1, host)
   }else{STARS[luo_num]};
   star_name = if school != "飞盘" && matches!(new_star, "禽" | "芮") {
    "内".into()
   }else{new_star.into()};
   door_name=GATE[luo_num].to_string();
   if school!="飞盘"&&door_name=="中"{door_name="死".into();}
   if let Some(i)=(1..=9).find(|i|stars[*i]==new_star || (star_name=="内" && stars[*i]=="内")){zfp=i;}
   if let Some(i)=(1..=9).find(|i|doors[*i]==door_name){zsp=i;}
  }
 }
 let mut cells=Vec::new();
 let mode = &opts["anGanMode"];
 let dark = if t(mode).is_empty() || mode == "off" {
  Value::Null
 } else {
  let ctx = json!({"menGua": gua_map(&doors), "dipanGua": gua_map(&d),
   "tianpanGua": gua_map(&sky), "yy": if meta_yin { "阴" } else { "阳" },
   "shiGan": timegan, "shiDun": dun, "zhishiGong": LUO[raw_zsp - 1], "jiGong": host_gua,
   "jiTian": hosted.as_ref().and_then(|ji| ji.tian_num.map(|n| json!({"gua": GRID[n - 1], "gan": ji.gan})))});
  compute("panAnGan", &[mode.clone(), ctx])?
 };
 let real_time=t(&source["ganzhi"]["time"]);
 let real_day=t(&source["ganzhi"]["day"]);
 let marks=if enabled(opts,"kongMarkBoth"){format!("{}{}",day_void(real_day),day_void(real_time))}
  else if opts["kongMode"]=="time"{day_void(real_time).to_string()}
  else{day_void(real_day).to_string()};
 let mut void_palaces = Vec::new();
 for z in marks.chars(){
  let pos = branch_palace(&z.to_string());
  if pos > 0 && !void_palaces.contains(&pos) { void_palaces.push(pos); }
 }
 let yima=yima_pos(source,opts);
 for i in 1..=9{
  let (ji,ru,po)=flags(i,&sky[i],&doors[i]);
  let ag=&dark[GRID[i-1]];
  let az=if enabled(opts,"showAnZhi")&&!ag.is_null(){
   compute("anZhiOf",&[ag.clone(),json!(gz)])?
  }else{json!("")};
  cells.push(json!({"palaceNum":i,"palaceName":GRID[i-1],"diGan":d[i],
   "tianGan":sky[i],"door":doors[i],"god":gods[i],"tianXing":stars[i],
   "isCenter":i==5,"isFeipan":school=="飞盘"||school=="混合",
   "isZhiFu":i==zfp,"isZhiShi":i==zsp,
   "hasJiXing":ji,"hasRuMu":ru,"hasMenPo":po,"hasKongWang":void_palaces.contains(&i),
   "isYiMa":i==yima,"anGan":if ag.is_null(){String::new()}else{t(ag).to_owned()},
   "anZhi":az}));
 }
 let mut pan = json!({"diPan":plain(&d),"tianPan":plain(&sky),"renPan":plain(&doors),
  "shenPan":plain(&gods),"starPan":plain(&stars),"cells":cells,
  "zhiFuPalace":zfp,"zhiShiPalace":zsp,"zhiFu":format!("天{}",star_name),
  "zhiShi":format!("{}门",door_name),"xunHead":head});
 let anchor_stem = if timegan == "甲" { &dun } else { &timegan };
 qimen_native_overlay::decorate(&mut pan, opts, OverlayChart {
  earth: &d, sky: &sky, stars: &stars, doors: &doors, void_palaces: &void_palaces,
  zhi_fu_palace: zfp, zhi_shi_palace: zsp, anchor_stem, rotate_stars, hosted,
 });
 Ok(pan)
}

/// 全部五种原版公开排盘家：真实历法四柱／二十四节气输入后，
/// Rust 独立定元局，接完整转/飞/混九宫，兼容 5 起局法和刻家十分局。
/// 不接受原版未校准、未公开的综合盘 (5)；金函(6)使用独立源内核。
/// 上游生辰→四柱/节气与长篇断盘报告仍属于完整一级模块待验链。
pub fn from_source_calendar(p:&Value)->Result<Value,String>{
 let ty=p["options"]["paiPanType"].as_i64().unwrap_or(-1);
 if !(0..=4).contains(&ty){return Err("仅公开年/月/日/时/刻家；综合盘未校准、金函需独立主链".into());}
 let meta=if ty<=2{crate::qimen_native_yuanju::calculate(p)?}
   else{crate::qimen_native_shike::calculate(p)?};
 let mut request=p.clone();
 request["ju"]=meta["juText"].clone();
 request["paiPanYy"]=meta["yinYangDun"].clone();
 let pan=calculate(&request)?;
 let mut composed = json!({"nativeNinePalaceCoreAvailable":true,
   "completeQimenModuleAvailable":false,
   "juText":meta["juText"],"yinYangDun":meta["yinYangDun"],
   "sanYuan":meta["sanYuan"],"juShu":meta["juShu"],
   "dingjuJieqi":meta.get("dingjuJieqi").cloned().unwrap_or(p["jieqi"].clone()),
   "keIndex":meta.get("keIndex").cloned().unwrap_or(Value::Null),
   "keGanZhi":meta.get("keGanZhi").cloned().unwrap_or(json!("")),
   "keTimeGanZhi":meta.get("keTimeGanZhi").cloned().unwrap_or(json!("")),
   "ganzhi":request["ganzhi"],"cells":pan["cells"],
   "planes":pan});
 qimen_native_overlay::copy_fields(&pan, &mut composed);
 Ok(composed)
}
#[cfg(test)]
pub(crate) fn source_nine_planes_fixture() -> &'static Value {
 use sha2::{Digest, Sha256};
 use std::sync::OnceLock;

 static CASES: OnceLock<Value> = OnceLock::new();
 CASES.get_or_init(|| {
  let original = include_str!("../test-data/qimen-original-native-nine-planes.json");
  let current: Value =
   serde_json::from_str(include_str!("../test-data/qimen-rotating-plane-oracle.json")).unwrap();
  let digest: String = Sha256::digest(original.as_bytes()).iter()
   .map(|byte| format!("{byte:02x}")).collect();
  assert_eq!(digest, current["meta"]["historicalFixtureSha256"]);
  let mut cases: Value = serde_json::from_str(original).unwrap();
  let corrections = current["corrections"].as_array().unwrap();
  assert_eq!(corrections.len(), 17);
  for correction in corrections {
   let index = correction["index"].as_u64().unwrap() as usize;
   let row = &mut cases["cases"][index];
   for (field, value) in correction["fields"].as_object().unwrap() {
    assert!(row["originalPanCore"].get(field).is_some(), "source case {index} {field}");
    row["originalPanCore"][field] = value.clone();
    if row["expect"].get(field).is_some() {
     row["expect"][field] = value.clone();
    }
   }
   for (palace, changed_fields) in correction["cells"].as_object().unwrap() {
    let palace = palace.parse::<usize>().unwrap();
    for field_set in ["originalPanCore", "expect"] {
     let cell = &mut row[field_set]["cells"][palace - 1];
     assert_eq!(cell["palaceNum"], palace);
     for (field, value) in changed_fields.as_object().unwrap() {
      assert!(cell.get(field).is_some(), "source case {index} palace {palace} {field}");
      cell[field] = value.clone();
     }
    }
   }
  }
  cases
 })
}
#[cfg(test)]
mod tests{
 use super::*;

 #[test]
 fn rotating_stems_stay_home_when_tian_rui_hosts_a_center_hour_stem() {
  // Windows v3.15.0 qimenOverlayOracle: 2026-01-12 18:30, 阳八局丁酉时。
  let result = calculate(&json!({
   "options": {"school": "转盘"},
   "ju": "阳遁八局中元",
   "ganzhi": {"day": "丙戌", "time": "丁酉"}
  })).unwrap();
  assert_eq!(result["zhiFu"], "天内");
  assert_eq!(result["zhiFuPalace"], 5);
  assert_eq!(result["tianPan"], result["diPan"]);
 }

 #[test]
 fn center_tian_qin_uses_the_selected_host_star() {
  // Windows v3.15.0 qimenOverlayOracle: 2026-01-01 00:30, 阳四局丙子时。
  let options = json!({"school": "转盘", "jiGongMode": "yang_gen_yin_kun", "zhiShiType": 1,
   "showJiGan": true, "showTianQin": true});
  let mut input = json!({"options": options, "ju": "阳遁四局中元",
   "ganzhi": {"day": "乙亥", "time": "丙子"}});
  for shift in [0, 2] {
   input["options"]["shiftPalace"] = json!(shift);
   input["options"]["shiftZhiFuMode"] = json!("recalc");
   let result = calculate(&input).unwrap();
   assert_eq!(result["zhiFu"], "天任");
   if shift == 0 {
    assert_eq!(result["zhiShi"], "生门");
   }
   let carrier = result["zhiFuPalace"].as_u64().unwrap() as usize;
   assert_eq!(result["starPan"][carrier.to_string()], "任");
   assert_eq!(result["jiGan"]["tianNum"], carrier);
   assert_eq!(result["cells"][carrier - 1]["tianQin"], true);
   assert_eq!(result["cells"][carrier - 1]["jiTianGan"], "己");
  }
 }

 #[test]
 fn rotating_heaven_stem_dark_stems_carry_the_hosted_stem() {
  // Windows v3.15.0 qimenOverlayOracle: 2026-06-27 21:30, 阴三局辛亥时。
  let result = calculate(&json!({
   "options": {"school": "转盘", "anGanMode": "tianpan_zhuan", "showAnZhi": true},
   "ju": "阴遁三局中元",
   "ganzhi": {"day": "壬申", "time": "辛亥"}
  })).unwrap();
  let clockwise = [8, 7, 4, 1, 2, 3, 6, 9];
  let dark: Vec<_> = clockwise.map(|n| t(&result["cells"][n - 1]["anGan"])).into();
  assert_eq!(dark, ["辛", "己丙", "癸", "丁", "庚", "壬", "戊", "乙"]);
  assert_eq!(result["cells"][6]["anZhi"], "酉");
  assert!(result.get("jiGan").is_none());
 }


 #[test]
 fn all_five_public_families_ju_plus_all_schools_full_nine_palaces(){
  let fixture = source_nine_planes_fixture();
  let mut count=0usize;
  for (idx,row) in fixture["cases"].as_array().unwrap().iter().enumerate(){
   if !matches!(row["options"]["paiPanType"].as_i64(),Some(0|1|2|3|4)){continue}
   let result=from_source_calendar(row).unwrap_or_else(|e|panic!("composed original case {idx}: {e}"));
   assert_eq!(result["juText"],row["ju"],"whole native Ju date case {idx}");
   assert_eq!(result["yinYangDun"],row["paiPanYy"],"whole native YinYang date case {idx}");
   if result["keIndex"].is_number(){assert_eq!(result["keIndex"],row["originalMeta"]["keIndex"]);}
   assert_eq!(result["cells"],row["expect"]["cells"],"whole native Ju+9palaces original case {idx}");
   assert_eq!(result["completeQimenModuleAvailable"],false);
   count+=1;
  }
  assert_eq!(count,1650,"all five publicly calibrated families, 3 schools, all qiju modes");
 }

 #[test]
 fn all_five_native_composed_rpc_source_mode_and_fail_closed(){
  let fixture = source_nine_planes_fixture();
  for family in 0..=4{
   for school in ["转盘","飞盘","混合"]{
    let row=fixture["cases"].as_array().unwrap().iter().find(|r|
      r["options"]["paiPanType"]==family&&r["options"]["school"]==school).unwrap();
    let rpc=crate::test_shim::universal_backend_rpc("dunjia/native-five-families-composed".into(),Some(row.clone())).unwrap();
    assert_eq!(rpc["ResultCode"],0);
    assert_eq!(rpc["nativeFivePublicFamiliesYuanJuAndNinePalacesAvailable"],true);
    assert_eq!(rpc["fullQimenModuleAvailable"],false);
    assert_eq!(rpc["Result"]["juText"],row["ju"]);
    assert_eq!(rpc["Result"]["cells"],row["expect"]["cells"]);
   }
  }
  for family in [5,6,-1]{
   let mut sample=fixture["cases"][0].clone();
   sample["options"]["paiPanType"]=json!(family);
   assert!(from_source_calendar(&sample).is_err(),"Hidden or Jinhan chart must never be advertised as complete regular Qimen");
  }
  let mut no_time=fixture["cases"][0].clone();
  no_time["options"]["paiPanType"]=json!(4);
  no_time["time"]=json!("");
  assert!(from_source_calendar(&no_time).is_err());
 }
 #[test]
 fn nine_palace_native_rpc_real_source_layers_and_explicit_incomplete_status(){
  let fixture = source_nine_planes_fixture();
  for school in ["转盘","飞盘","混合"]{
   let row=fixture["cases"].as_array().unwrap().iter()
    .find(|c|c["options"]["school"]==school&&c["options"]["paiPanType"]==3).unwrap();
   let input=json!({"options":row["options"],"ju":row["ju"],"ganzhi":row["ganzhi"],
      "jieqi":row["jieqi"],"paiPanYy":row["paiPanYy"]});
   let rpc=crate::test_shim::universal_backend_rpc("dunjia/native-nine-planes".into(),Some(input)).unwrap();
   assert_eq!(rpc["ResultCode"],0);
   assert_eq!(rpc["nativeNinePalaceCoreAvailable"],true);
   assert_eq!(rpc["fullQimenModuleAvailable"],false);
   assert_eq!(rpc["Result"]["cells"],row["expect"]["cells"]);
  }
  assert!(calculate(&json!({"options":{"school":"mock"},"ju":"阳遁一局上元"})).is_err());
  assert!(calculate(&json!({"options":{"school":"转盘"},"ju":"阳遁一局上元",
      "ganzhi":{"time":""}})).is_err());
 }
 #[test]
 fn original_source_all_three_schools_nine_palace_layers(){
  let fixture = source_nine_planes_fixture();
  let mut n=0;
  for (i,case) in fixture["cases"].as_array().unwrap().iter().enumerate(){
   if case["options"]["paiPanType"]==6{continue} // 金函有独立完整Rust原生内核
   let input=json!({"options":case["options"],"ju":case["ju"],"ganzhi":case["ganzhi"],"jieqi":case["jieqi"],"paiPanYy":case["paiPanYy"]});
   let res=calculate(&input).unwrap_or_else(|e|panic!("{i} failed:{e}"));
   for k in ["diPan","tianPan","renPan","shenPan","zhiFuPalace","zhiShiPalace","zhiFu","zhiShi"]{
    assert_eq!(res[k],case["expect"][k],"full original multi-school source case {i} mismatch {k}");
   }
   for (ic,cell) in case["expect"]["cells"].as_array().unwrap().iter().enumerate(){
    assert_eq!(&res["cells"][ic],cell,"original complete Windows palace case {i} palace {ic}");
   }
   n+=1;
  }
  assert_eq!(n,1815,"all non-Jinhan 6 families and 3 schools must be covered: {n}");
 }
}
