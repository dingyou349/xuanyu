//! 星阙神数正传·六亲：生肖旬遁与玄机卦动爻源精确 Rust 算法。
//! 原版 zhengchuanLiuqinLocal.js + data/zhengchuanLiuqinTables.json。
//! 妻姓氏「范围秘音」尚未实现，禁止把该独立子链说成六亲全功能完成。
use serde_json::{json,Value};
use std::sync::OnceLock;
const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const SHENGXIAO:[&str;12]=["鼠","牛","虎","兔","龍","蛇","馬","羊","猴","雞","狗","豬"];
const GONG_GUA:[&str;9]=["坎","坤","震","巽","中","乾","兌","艮","離"];
const DIPAN:[&str;9]=["戊","己","庚","辛","壬","癸","丁","丙","乙"];
const XUN_YI:[&str;6]=["戊","己","庚","辛","壬","癸"];
fn source()->&'static Value{
 static ORIGINAL:OnceLock<Value>=OnceLock::new();
 ORIGINAL.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-zhengchuan-liuqin-original-static.json"))
    .expect("Source copied exactly from original StarQue 六亲 source tables"))
}
fn gan_index(s:&str)->Option<usize>{GAN.iter().position(|x|*x==s)}
fn zhi_index(s:&str)->Option<usize>{ZHI.iter().position(|x|*x==s)}
fn split_gz(gz:&str)->Option<(usize,usize)>{
 let ch:Vec<_>=gz.chars().collect();
 if ch.len()!=2{return None;}
 let g=gan_index(&ch[0].to_string())?;
 let z=zhi_index(&ch[1].to_string())?;
 if g%2==z%2{Some((g,z))}else{None}
}
fn gz_index(gz:&str)->Option<usize>{
 let (g,z)=split_gz(gz)?;
 (0..60).find(|i|i%10==g&&i%12==z)
}
fn mod12(n:i64)->usize{n.rem_euclid(12) as usize}
fn at_zhi(i:i64)->&'static str{ZHI[mod12(i)]}
fn string<'a>(v:&'a Value,k:&str)->Result<&'a str,String>{
 v.get(k).and_then(Value::as_str).ok_or_else(||format!("原版六亲缺少字符串 {k}"))
}
fn int(v:&Value,k:&str)->Result<i64,String>{
 v.get(k).and_then(Value::as_i64).ok_or_else(||format!("原版六亲缺少整数 {k}"))
}
fn valid_birth_pillars(input:&Value)->Result<Vec<String>,String>{
 let a=input["pillars"].as_array().ok_or("原版六亲必须有四柱数组")?;
 if a.len()!=4{return Err("原版六亲仅接受四个出生干支".into());}
 let mut out=Vec::new();
 for (i,v) in a.iter().enumerate(){
  let strval=v.as_str().ok_or("六亲干支只能是字符串")?;
  if split_gz(strval).is_none(){return Err(format!("出生第{}柱不是合法六十甲子: {}",i+1,strval));}
  out.push(strval.to_owned());
 }
 Ok(out)
}
fn xun_of(gz:&str)->Result<Value,String>{
 let n=gz_index(gz).ok_or("原版旬首需合法六十甲子")?;
 let head=n/10*10;
 Ok(json!({"shou":format!("{}{}",GAN[head%10],ZHI[head%12]),"k":n-head+1}))
}
fn twelve_palaces(gan:&str)->Result<Value,String>{
 let g=gan_index(gan).ok_or("五虎遁需真实年干")?;
 let yin=((g%5)*2+2)%10;
 let mut map=serde_json::Map::new();
 for i in 0..12{let z=(2+i)%12;map.insert(ZHI[z].to_owned(),json!(format!("{}{}",GAN[(yin+i)%10],ZHI[z])));}
 Ok(Value::Object(map))
}
fn ming_gong(m:i64,hour:&str)->Result<String,String>{
 if !(1..=12).contains(&m){return Err("六亲阴历月仅限1..12".into());}
 let hi=zhi_index(hour).ok_or("六亲需有效生时地支")? as i64;
 Ok(at_zhi(2+(m-1)-hi).to_owned())
}
fn liuqin_gong(ming:&str,male:bool)->Result<Value,String>{
 let i=zhi_index(ming).ok_or("命宫需真实地支")? as i64;
 Ok(json!({"ming":ming,"spouse":at_zhi(i+if male{-2}else{2}),
             "parent":at_zhi(i+if male{1}else{-1})}))
}
fn xun_dun(gz:&str)->Result<Value,String>{
 let x=xun_of(gz)?;
 let head=string(&x,"shou")?;
 let k=int(&x,"k")?;
 let (gi,_)=split_gz(gz).ok_or("旬遁须合法干支")?;
 let is_jia=gi==0;
 let instrument= if is_jia{
   let head_n=gz_index(head).ok_or("本旬无法定位")?;
   XUN_YI[head_n/10]
 }else{GAN[gi]};
 let p0=DIPAN.iter().position(|x|*x==instrument).ok_or("旬遁天干未落地盘")?+1;
 let p=((p0 as i64-1+k-1).rem_euclid(9)+1) as usize;
 let d=DIPAN[p-1];
 let head_n=gz_index(head).ok_or("旬遁原始旬首缺失")?;
 let mut hit=None;
 for j in 0..10{let at=head_n+j;if GAN[at%10]==d{
    let gz=format!("{}{}",GAN[at%10],ZHI[at%12]);
    hit=Some((gz,at%12));break;
 }}
 let (hit_gz,z)=hit.ok_or("旬遁旬内天干未出现")?;
 let gan_note=if is_jia{format!("甲不上盘，取本旬之仪 {instrument}")}else{String::new()};
 Ok(json!({"palaceGz":gz,"xunShou":head,"k":k,"ganUsed":instrument,
   "ganNote":gan_note,"p0":p0,"p0Gua":GONG_GUA[p0-1],"p":p,"pGua":GONG_GUA[p-1],
   "dunGan":d,"hitGz":hit_gz,"zhi":ZHI[z],"shengxiao":SHENGXIAO[z]}))
}
fn shengxiao(input:&Value)->Result<Value,String>{
 let pillars=valid_birth_pillars(input)?;
 let gender=int(input,"gender")?;
 if gender!=0&&gender!=1{return Err("六亲性别必须0或1".into());}
 let n=input.get("lunarMonth").and_then(|x|x.as_i64()).unwrap_or(0);
 let month=if n!=0{n}else{(zhi_index(&pillars[1].chars().nth(1).unwrap().to_string())
    .ok_or("月支无法还原建寅正月")? as i64-2).rem_euclid(12)+1};
 let hour=pillars[3].chars().nth(1).unwrap().to_string();
 let year_stem=pillars[0].chars().next().unwrap().to_string();
 let palaces=twelve_palaces(&year_stem)?;
 let ming=ming_gong(month,&hour)?;
 let gongs=liuqin_gong(&ming,gender==1)?;
 let gz=string(&palaces,&ming)?;
 let mut items=serde_json::Map::new();
 for name in ["spouse","parent"]{
     let z=string(&gongs,name)?;
     let gz=string(&palaces,z)?;
     items.insert(name.to_owned(),json!({"gong":z,"gz":gz,"dun":xun_dun(gz)?}));
 }
 let steps=vec![
  json!({"label":"十二宫干支","detail":format!("年干 {} 五虎遁起 {}",year_stem,string(&palaces,"寅")?),
    "value":format!("寅{} … 丑{}",string(&palaces,"寅")?,string(&palaces,"丑")?)}),
  json!({"label":"命宫","detail":format!("寅上起正月顺数至 {} 月，得支上起子时逆数至 {} 时",month,hour),
   "value":format!("{ming}（{gz}）")}),
  json!({"label":"夫妻宫","detail":if gender==1{"乾造：命宫逆二位"}else{"坤造：命宫顺二位"},
   "value":format!("{}（{}）",string(&gongs,"spouse")?,string(&palaces,string(&gongs,"spouse")?)?)}),
  json!({"label":"父母宫","detail":if gender==1{"乾造：命宫顺一位"}else{"坤造：命宫逆一位"},
   "value":format!("{}（{}）",string(&gongs,"parent")?,string(&palaces,string(&gongs,"parent")?)?)})
 ];
 Ok(json!({"palaces":palaces,"mingGong":ming,"mingGz":gz,"gongs":gongs,"items":items,"steps":steps}))
}
fn xuanji(input:&Value)->Result<Value,String>{
 let year_zhi=string(input,"yearZhi")?;
 let year=zhi_index(year_zhi).ok_or("玄机年支无效")? as i64;
 let m=int(input,"lunarMonth")?;
 let day=int(input,"lunarDay")?;
 let hour=string(input,"hourZhi")?;
 let hi=zhi_index(hour).ok_or("玄机时支无效")? as i64;
 if !(1..=12).contains(&m)||!(1..=30).contains(&day){return Err("玄机月日不在原版1..12月/1..30日".into());}
 let gender=int(input,"gender")?;
 if gender!=0&&gender!=1{return Err("玄机性别应为0/1".into());}
 let yang=input["yangYear"].as_bool().ok_or("玄机缺少年阴阳参数")?;
 let leap=input["isLeapMonth"].as_bool().ok_or("玄机缺少闰月标记")?;
 let mut mm=m;
 let mut leap_note="";
 if leap{
    if day>=16{mm+=1;leap_note="闰月十六日后作后月";}else{leap_note="闰月十五日前作前月";}
    if mm>12{mm=1;}
 }
 let forward=(gender==1&&yang)||(gender==0&&!yang);
 let step=if forward{1}else{-1};
 let p1=mod12(year+step*(mm-1));
 let p2=mod12(p1 as i64+step*(day-1));
 let p3=mod12(p2 as i64+step*hi);
 let gong=ZHI[p3];
 let ask=string(input,"askHourZhi")?;
 let ask_idx=zhi_index(ask).ok_or("玄机演算时辰无效")?;
 let env=string(input,"env")?;
 let daylight=(3..=8).contains(&ask_idx);
 let src=source();
 let table=if daylight{"tianSiXiang"}else{"diSiXiang"};
 let dy=if daylight{"tianDongYao"}else{"diDongYao"};
 let key=format!("{ask}時");
 let sixiang=src[table][env][&key].as_str();
 let yao=sixiang.and_then(|sx|src[dy][sx].get(p3)).and_then(Value::as_i64);
 let detail1=format!("{year_zhi} 上起正月{}数至 {} 月{}",
   if step>0{"顺"}else{"逆"},mm,
   if leap_note.is_empty(){String::new()}else{format!("（{leap_note}）")});
 let steps=vec![
   json!({"label":"年上起月","detail":detail1,"value":ZHI[p1]}),
   json!({"label":"月上起日","detail":format!("{} 上起初一{}数至 {} 日",ZHI[p1],if step>0{"顺"}else{"逆"},day),"value":ZHI[p2]}),
   json!({"label":"日上起时","detail":format!("{} 上起子时{}数至 {} 时",ZHI[p2],if step>0{"顺"}else{"逆"},hour),"value":gong}),
   json!({"label":"四象","detail":format!("{}：{} 时逢「{}」",if daylight{"白天（卯–申）取天四象"}else{"昼夜（酉–寅）取地四象"},ask,env),"value":sixiang.unwrap_or("—")}),
   json!({"label":"动爻","detail":if let Some(sx)=sixiang{
      format!("{}四象「{}」配宫位「{}」",if daylight{"天"}else{"地"},sx,gong)
    }else{"四象不可得".to_owned()},
    "value":yao.map(|n|format!("{n} 爻动")).unwrap_or_else(||"—".to_owned())})
 ];
 Ok(json!({"gong":gong,"sixiang":sixiang,"dongYao":yao,"isDay":daylight,
   "env":env,"askHourZhi":ask,"direction":if forward{"顺数"}else{"逆数"},
   "steps":steps}))
}
fn shengxiao_from_birth(input:&Value)->Result<Value,String>{
 let birth=input.get("birth").filter(|v|v.is_object()).ok_or("六亲需真实出生年月日时 birth 对象")?;
 let gender=int(birth,"gender")?;
 if ![0,1].contains(&gender){return Err("出生性别必须0或1".into());}
 let calendar=xuanyu_bazi::bazi_lunar::compute_ui_calendar(birth)?;
 let p=&calendar["pillars"];
 let pillars=vec![p["year"].clone(),p["month"].clone(),p["day"].clone(),p["hour"].clone()];
 let original_month=calendar["lunar"]["month"].as_i64().ok_or("真实农历月份不可用")?;
 let lunar_month=original_month.abs();
 let param=json!({"pillars":pillars,"gender":gender,"lunarMonth":lunar_month});
 let reading=shengxiao(&param)?;
 Ok(json!({"birthPillars":pillars,"lunarMonth":lunar_month,"isLeapMonth":original_month<0,
  "shengxiao":reading,"fullLiuqinAvailable":false}))
}
// The original source intentionally does not define 阴支遁仪 or 姓氏入卦谱;
// preserve \`missing\` and \`chengShuNote\` rather than filling a fictitious reading.
fn xingshi_static()->&'static Value{
 static ORIGINAL:OnceLock<Value>=OnceLock::new();
 ORIGINAL.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-zhengchuan-liuqin-xingshi-original-static.json"))
   .expect("Actual source xian/houtian, surnames, NAJIA and radicals"))
}
fn source_num(t:&Value,s:&str)->Result<i64,String>{
 t.get(s).and_then(Value::as_i64).ok_or_else(||format!("六亲原版先后天数表缺少 {s}"))
}
fn xingshi(p:&Value)->Result<Value,String>{
 let pillars=valid_birth_pillars(p)?;
 let src=xingshi_static();
 let xt=&src["xianTianNum"];
 let ht=&src["houTianNum"];
 let num=|gz:&str,t:&Value|->Result<i64,String>{
  let (gi,zi)=split_gz(gz).ok_or("六亲妻姓原生四柱缺少真实干支")?;
  Ok(source_num(t,GAN[gi])?+source_num(t,ZHI[zi])?)
 };
 let shi=num(&pillars[3],xt)?;
 let ri=num(&pillars[2],xt)?;
 let yue=num(&pillars[1],xt)?;
 let xian_tian_base=shi*100+ri*10+yue;
 let gan_sum=pillars.iter().map(|gz|num_stem(gz,ht)).collect::<Result<Vec<_>,_>>()?.iter().sum::<i64>();
 let zhi_sum=pillars.iter().map(|gz|num_branch(gz,ht)).collect::<Result<Vec<_>,_>>()?.iter().sum::<i64>();
 let hou_tian_base=gan_sum*10+zhi_sum;
 let total=xian_tian_base+hou_tian_base;
 let digits:Vec<i64>=format!("{total:04}").chars().map(|c|c.to_digit(10).unwrap() as i64).collect();
 if digits.len()!=4{return Err("原版连山卦四位数超过可靠取位范围".into());}
 let qian_bai=digits[0]*10+digits[1];
 let shi_ge=digits[2]*10+digits[3];
 let r_up=match qian_bai%8{0=>8,r=>r};
 let r_down=match shi_ge%8{0=>8,r=>r};
 let up=src["lianshanGua"][r_up.to_string()].as_str().ok_or("原版上卦缺失")?;
 let down=src["lianshanGua"][r_down.to_string()].as_str().ok_or("原版下卦缺失")?;
 let digit_sum:i64=digits.iter().sum();
 let dong_yao=match digit_sum%6{0=>6,r=>r};
 let tri=|name:&str|->Result<[i64;3],String>{
  match name {
   "乾"=>Ok([1,1,1]),"兌"=>Ok([1,1,0]),"離"=>Ok([1,0,1]),
   "震"=>Ok([1,0,0]),"巽"=>Ok([0,1,1]),"坎"=>Ok([0,1,0]),
   "艮"=>Ok([0,0,1]),"坤"=>Ok([0,0,0]),
   _=>Err(format!("连山三爻卦未知: {name}"))
  }
 };
 tri(up)?;tri(down)?;
 let index=dong_yao as usize-1;
 let names=if index<3{(&src["NAJIA"][down],index)}else{(&src["NAJIA"][up],index)};
 let yao_gz=names.0[names.1].as_str().ok_or("原版六爻纳甲不完整")?;
 let yao_zhi=yao_gz.chars().nth(1).ok_or("原版纳甲支缺失")?.to_string();
 let mut steps=vec![
   json!({"label":"先天基数","detail":format!("时 {}={} ×100 + 日 {}={} ×10 + 月 {}={}",pillars[3],shi,pillars[2],ri,pillars[1],yue),"value":xian_tian_base}),
   json!({"label":"后天基数","detail":format!("四干和 {gan_sum} ×10 + 四支和 {zhi_sum}"),"value":hou_tian_base}),
   json!({"label":"合先后天数","detail":format!("{xian_tian_base} + {hou_tian_base}"),"value":total}),
   json!({"label":"连山卦（上）","detail":format!("千百 {qian_bai} ÷8 余 {r_up}"),"value":up}),
   json!({"label":"连山卦（下）","detail":format!("十个 {shi_ge} ÷8 余 {r_down}"),"value":down}),
   json!({"label":"动爻","detail":format!("四位相加 {}={digit_sum} ÷6 余 {dong_yao}",digits.iter().map(i64::to_string).collect::<Vec<_>>().join("+")),
     "value":format!("{dong_yao} 爻动（纳甲 {yao_gz}）")})
 ];
 let mut output=json!({"input":{"pillars":pillars},"xianTianBase":xian_tian_base,
     "houTianBase":hou_tian_base,"total":total,"upGua":up,"downGua":down,
     "dongYao":dong_yao,"yaoGz":yao_gz,"yaoZhi":yao_zhi,"steps":steps});
 let (gi,zi)=split_gz(yao_gz).ok_or("原版纳甲非法")?;
 let _=gi;
 if zi%2==1{
  output["missing"]=json!(format!("动爻纳甲为 {yao_gz}，其支属阴。古籍此法只载阳支配甲之例（如「地支子遁为甲子戊」），阴支之遁法未载 → 本格不推。"));
  return Ok(output);
 }
 let xun_shou=format!("甲{yao_zhi}");
 let yi=match yao_zhi.as_str(){
   "子"=>"戊","戌"=>"己","申"=>"庚","午"=>"辛","辰"=>"壬","寅"=>"癸",
   _=>return Err("六亲阳支没有原版旬仪".into())
 };
 let xt_gua=src["dunjiaXianTian"][yi].as_str().ok_or("先天盘遁仪缺失")?;
 let ht_gua=src["dunjiaHouTian"][yi].as_str().ok_or("后天盘遁仪缺失")?;
 let xt_wx=src["guaWuxing"][xt_gua].as_str().ok_or("先天盘五行缺失")?;
 let ht_wx=src["guaWuxing"][ht_gua].as_str().ok_or("后天盘五行缺失")?;
 steps.push(json!({"label":"动爻之支遁仪","detail":format!("地支 {yao_zhi} 遁为 {xun_shou}{yi}"),"value":yi}));
 steps.push(json!({"label":"先天五行","detail":format!("{xun_shou}{yi} 临先天盘 {xt_gua}"),"value":xt_wx}));
 steps.push(json!({"label":"后天五行","detail":format!("{xun_shou}{yi} 临后天盘 {ht_gua}"),"value":ht_wx}));
 let pair=src["houTianPair"][&yao_zhi].as_array().ok_or("原版后天对数缺失")?;
 let pairs=pair.iter().map(|v|v.as_i64().ok_or("后天对数非整数".to_owned())).collect::<Result<Vec<_>,_>>()?;
 let total_pair=source_num(xt,"甲")?+pairs.iter().sum::<i64>();
 let table_no=match total_pair%6{0=>6,v=>v};
 steps.push(json!({"label":"入姓氏谱表号","detail":format!("甲 {} + {}{} 共 {}，÷6 余 {}",source_num(xt,"甲")?,yao_zhi,pairs.iter().map(i64::to_string).collect::<Vec<_>>().join("、"),total_pair,total_pair%6),
  "value":format!("第 {table_no} 表")}));
 let gan_row=["丙丁","壬癸","庚辛","戊己","甲乙"].into_iter()
   .find(|g|src["ganWuxing"][g].as_str()==Some(xt_wx)).ok_or("原版先天五行无干行")?;
 let row=src["xingshiPu"][(table_no-1) as usize][gan_row].as_array().ok_or("原版姓氏谱第N表缺行")?;
 let mut candidates=Vec::<Value>::new();
 for (i,val) in row.iter().enumerate(){
  let Some(name)=val.as_str().filter(|v|!v.is_empty()) else{continue;};
  let Some(ch)=name.chars().next()else{continue;};
  let wx=["木","火","土","金","水"].into_iter()
    .find(|e|src["RADICAL"][e].as_str().map(|s|s.contains(ch)).unwrap_or(false));
  if wx==Some(ht_wx){
    let zhi=ZHI.get(i).ok_or("姓氏谱条目超过十二支")?;
    candidates.push(json!({"name":name,"zhi":zhi}));
  }
 }
 let candidate_text=if candidates.is_empty(){"此格无合者".to_string()}else{
    candidates.iter().map(|c|format!("{}（{} 栏）",c["name"].as_str().unwrap(),c["zhi"].as_str().unwrap()))
      .collect::<Vec<_>>().join("、")
 };
 steps.push(json!({"label":"取姓氏","detail":format!("第 {table_no} 表 {gan_row} 行（先天五行 {xt_wx}）中，偏旁属后天五行 {ht_wx} 者"),"value":candidate_text}));
 output["tableNo"]=json!(table_no);
 output["ganRow"]=json!(gan_row);
 output["xianTianWuxing"]=json!(xt_wx);
 output["houTianWuxing"]=json!(ht_wx);
 output["candidates"]=json!(candidates);
 if candidates.len()==1{
     output["xingshi"]=candidates[0]["name"].clone();
     output["xingshiZhi"]=candidates[0]["zhi"].clone();
 }
 output["chengShuNote"]=json!("成数序须由姓氏所入之卦起算（支序×1000 + 下卦先天数×100 + 先天五行卦先天数×10 + 上卦先天数），其「姓氏入卦」之谱古籍未载 → 条文号不推。");
 output["steps"]=json!(steps);
 Ok(output)
}
fn num_stem(gz:&str,t:&Value)->Result<i64,String>{
 let (g,_)=split_gz(gz).ok_or("妻姓先后天干支非法")?;
 source_num(t,GAN[g])
}
fn num_branch(gz:&str,t:&Value)->Result<i64,String>{
 let (_,z)=split_gz(gz).ok_or("妻姓先后天干支非法")?;
 source_num(t,ZHI[z])
}
pub fn xingshi_from_birth(input:&Value)->Result<Value,String>{
 let birth=input.get("birth").filter(|v|v.is_object()).ok_or("六亲妻姓必须提供真实生辰 birth")?;
 let calendar=xuanyu_bazi::bazi_lunar::compute_ui_calendar(birth)?;
 let p=&calendar["pillars"];
 let pillars=vec![p["year"].clone(),p["month"].clone(),p["day"].clone(),p["hour"].clone()];
 let result=xingshi(&json!({"pillars":pillars}))?;
 Ok(json!({"birthPillars":pillars,"xingshi":result,"source":"native StarQue Bazi to original Liuqin surname","completeLiuqinAvailable":false}))
}

pub fn calculate(input:&Value)->Result<Value,String>{
 let operation=string(input,"operation")?;
 let result=match operation{
    "xunOf"=>xun_of(string(input,"gz")?)?,
    "twelvePalaces"=>twelve_palaces(string(input,"yearGan")?)?,
    "mingGong"=>json!(ming_gong(int(input,"lunarMonth")?,string(input,"hourZhi")?)?),
    "liuqinGong"=>liuqin_gong(string(input,"mingZhi")?,int(input,"gender")?==1)?,
    "xunDun"=>xun_dun(string(input,"palaceGz")?)?,
    "shengxiao"=>shengxiao(input)?,
    "shengxiaoFromBirth"=>shengxiao_from_birth(input)?,
    "xuanji"=>xuanji(input)?,
    "xingshi"=>xingshi(input)?,
    "xingshiFromBirth"=>xingshi_from_birth(input)?,
    "xinFaSeq"=>source()["xinFaSeq"][string(input,"hourZhi")?].clone(),
    _=>return Err(format!("六亲技法 {operation} 尚未源完整移植（范围秘音妻姓等仍待实施）"))
 };
 Ok(json!({"school":"zhengchuan-liuqin","operation":operation,"value":result,
  "completeLiuqinAvailable":false,"originalSource":"zhengchuanLiuqinLocal.js"}))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn original_real_js_source_natal_and_xuanji(){
   let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-zhengchuan-liuqin-original-oracle.json")).unwrap();
   let cases=oracle["cases"].as_array().unwrap();
   assert!(cases.len()>=2000,"Need true source coverage for Liuqin branches");
   for (i,c) in cases.iter().enumerate(){
     let actual=calculate(&c["request"]).unwrap_or_else(|e|panic!("source {}: {}",i,e));
     assert_eq!(actual["value"],c["expected"],"Original source 六亲 case #{i} {}",c["request"]);
   }
 }
 #[test]
 fn true_bazi_source_birth_to_liuqin_palace_parity(){
  let source:Value=serde_json::from_str(include_str!("../test-data/shusuan-zhengchuan-liuqin-birth-source-oracle.json")).unwrap();
  let cases=source["cases"].as_array().unwrap();
  assert_eq!(cases.len(),12);
  for (i,c) in cases.iter().enumerate(){
    let req=json!({"operation":"shengxiaoFromBirth","birth":c["birth"]});
    let actual=calculate(&req).unwrap_or_else(|e|panic!("Original source Bazi 六亲 natal {i}: {e}"));
    assert_eq!(actual["value"]["birthPillars"],c["birthPillars"],"Original Bazi birth pillars {i}");
    assert_eq!(actual["value"]["lunarMonth"],c["lunarMonth"],"Original lunar month {i}");
    assert_eq!(actual["value"]["isLeapMonth"],c["isLeapMonth"],"Original leap month {i}");
    assert_eq!(actual["value"]["shengxiao"],c["expected"],"Original Liuqin生肖 chart {i}");
  }
 }
 #[test]
 fn original_source_xingshi_all_branches_including_missing_and_unique(){
  let fixture:Value=serde_json::from_str(include_str!("../test-data/shusuan-zhengchuan-liuqin-xingshi-original-oracle.json")).unwrap();
  let cases=fixture["cases"].as_array().unwrap();
  assert_eq!(cases.len(),3601,"original xingshi source golden must be complete");
  let mut missing=0;let mut full=0;let mut unique=0;
  for (i,c) in cases.iter().enumerate(){
    let actual=calculate(&c["request"]).unwrap_or_else(|e|panic!("Original source xingshi case {i} err {e}"));
    assert_eq!(actual["value"],c["expected"],"StarQue original surname exact full JSON case {i}");
    if !c["expected"]["missing"].is_null(){missing+=1;}else{full+=1;if !c["expected"]["xingshi"].is_null(){unique+=1;}}
  }
  assert_eq!((missing,full,unique),(2237,1364,671),
      "Original unsupported and uniquely determined surname branches must all be accounted");
  assert_eq!(cases[0]["expected"]["xingshi"],"林","Historic source annotated case");
 }
 #[test]
 fn original_source_xingshi_real_natal_birth_chain_and_rpc(){
   let fixture:Value=serde_json::from_str(include_str!("../test-data/shusuan-zhengchuan-liuqin-xingshi-birth-source-oracle.json")).unwrap();
   let cases=fixture["cases"].as_array().unwrap();
   assert_eq!(cases.len(),12,"actual 12 StarQue natal source cases");
   for (i,c) in cases.iter().enumerate(){
     let request=json!({"operation":"xingshiFromBirth","birth":c["birth"]});
     let actual=calculate(&request).unwrap_or_else(|e|panic!("Original birth xingshi #{i} {e}"));
     assert_eq!(actual["value"]["birthPillars"],c["birthPillars"],"Actual natal birth pillars {i}");
     assert_eq!(actual["value"]["xingshi"],c["expected"],"Source original surname result for actual natal case #{i}");
   }
   let request=json!({"operation":"xingshiFromBirth","birth":cases[0]["birth"]});
   let rpc=crate::chart_rpc("shusuan/zhengchuan-liuqin",Some(json!({"params":request}))).unwrap();
   assert_eq!(rpc["ResultCode"],0);
   assert_eq!(rpc["Result"]["value"]["xingshi"],cases[0]["expected"]);
   assert_eq!(rpc["Result"]["completeLiuqinAvailable"],false);
   assert_eq!(rpc["completeShusuanReportAvailable"],false);
   for request in [
     json!({"operation":"xingshiFromBirth"}),
     json!({"operation":"xingshi","pillars":["甲子"]}),
     json!({"operation":"xingshi","pillars":["甲丑","乙丑","丙寅","丁卯"]})
   ]{assert!(calculate(&request).is_err(),"No fake surname for invalid input {request}");}
 }

 #[test]
 fn illegal_inputs_fail_closed(){
   for request in [
     json!({"operation":"xunDun","palaceGz":"甲丑"}),
     json!({"operation":"shengxiao","pillars":["甲子"],"gender":1,"lunarMonth":1}),
     json!({"operation":"shengxiao","pillars":["甲子","乙丑","丙寅","丁卯"],"gender":2}),
     json!({"operation":"xuanji","yearZhi":"子","lunarMonth":13,"lunarDay":1,"hourZhi":"子","gender":1,"yangYear":true,"isLeapMonth":false,"askHourZhi":"午","env":"晴"}),
     json!({"operation":"xingshi","pillars":["甲丑","乙丑","丙寅","丁卯"]}),
   ]{
      assert!(calculate(&request).is_err(),"invalid request should not pretend success {request}");
   }
 }
 #[test]
 fn native_rpc_reaches_true_source_calculation(){
   let params=json!({"operation":"shengxiao","pillars":["乙未","甲申","己酉","己巳"],"gender":1,"lunarMonth":7});
   let native=calculate(&params).unwrap();
   let rpc=crate::chart_rpc("shusuan/zhengchuan-liuqin",Some(json!({"params":params}))).unwrap();
   assert_eq!(rpc["ResultCode"],0);
   assert_eq!(rpc["Result"]["value"],native["value"]);
   assert_eq!(rpc["Result"]["completeLiuqinAvailable"],false);
   assert_eq!(rpc["completeShusuanReportAvailable"],false);
 }
}
