//! 河洛理数原生起命与三层岁运：逐参数移植 original 星阙 heluoLocal.js.
//! Explicit boundary: this is the natal, 大限, 流年, 流月, 流日 subchain.
//! Additional judge, extras, 节气化工 are NOT declared source-complete.
use serde_json::{json,Value};
use std::sync::OnceLock;

fn source()->&'static Value{
    static DATA:OnceLock<Value>=OnceLock::new();
    DATA.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-heluo-source-names-and-texts.json"))
      .expect("Original 星阙 Helo gua names and all 64 texts must exist"))
}
const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const TRI:[(&str,[u8;3]);8]=[
 ("乾",[1,1,1]),("兌",[1,1,0]),("離",[1,0,1]),("震",[1,0,0]),
 ("巽",[0,1,1]),("坎",[0,1,0]),("艮",[0,0,1]),("坤",[0,0,0])];
fn bit_key(lines:&[u8;6])->String{lines.iter().map(|b|if *b==0{'0'}else{'1'}).collect()}
fn gua_name(lines:&[u8;6])->Result<&'static str,String>{
    let key=bit_key(lines);
    source()["bitNames"].get(&key).and_then(Value::as_str)
       .ok_or_else(||format!("原版河洛理数卦表不存在六爻 {key}"))
}
fn trigram_bits(tri:&str)->Option<[u8;3]>{
    TRI.iter().find(|(name,_)|*name==tri).map(|(_,bits)|*bits)
}
fn gua_lines(up:&str,low:&str)->Result<[u8;6],String>{
    let low=trigram_bits(low).ok_or("河洛理数无效下卦")?;
    let up=trigram_bits(up).ok_or("河洛理数无效上卦")?;
    Ok([low[0],low[1],low[2],up[0],up[1],up[2]])
}
#[allow(dead_code)]
fn gua_tribits(lines:&[u8;6])->Result<(&'static str,&'static str),String>{
    let lo=TRI.iter().find(|(_,v)|v.as_slice()==&lines[0..3]).map(|(n,_)|*n);
    let up=TRI.iter().find(|(_,v)|v.as_slice()==&lines[3..6]).map(|(n,_)|*n);
    up.zip(lo).ok_or_else(||"河洛卦的三爻配卦未命中原表".to_string())
}
fn field<'a>(v:&'a Value,k:&str)->Result<&'a str,String>{
    v.get(k).and_then(Value::as_str).ok_or_else(||format!("河洛理数必须提供字段 {k}"))
}
fn ganzhi<'a>(v:&'a Value,k:&str)->Result<(&'a str,&'a str),String>{
    let gz=field(v,k)?;
    let mut chars=gz.char_indices();
    let (_,a)=chars.next().ok_or("干支不能为空")?;
    let (idx,b)=chars.next().ok_or("干支必须恰为天干和地支")?;
    if chars.next().is_some(){return Err(format!("河洛理数 {k} 干支长度无效"));}
    let st=&gz[..idx];let zh=&gz[idx..];
    if !GAN.contains(&st)||!ZHI.contains(&zh){return Err(format!("河洛理数 {k} 干支无效"));}
    // Reject non-sexagenary pairs; never fabricate charts from invalid input.
    if GAN.iter().position(|g|*g==st).unwrap()%2!=ZHI.iter().position(|z|*z==zh).unwrap()%2{
        return Err(format!("河洛理数 {k} 非六十甲子干支"));
    }
    let _=a;let _=b;
    Ok((st,zh))
}
fn tian_gan_num(s:&str)->i64{
    match s{"甲"|"壬"=>6,"乙"|"癸"=>2,"丙"=>8,"丁"=>7,"戊"=>1,"己"=>9,"庚"=>3,"辛"=>4,_=>0}
}
fn zhi_pair(s:&str)->(i64,i64){
    match s{"子"|"亥"=>(1,6),"寅"|"卯"=>(3,8),"巳"|"午"=>(7,2),
      "申"|"酉"=>(9,4),"辰"|"戌"|"丑"|"未"=>(5,10),_=>(0,0)}
}
fn lua_gua(n:i64)->Option<&'static str>{
   match n{1=>Some("坎"),2=>Some("坤"),3=>Some("震"),4=>Some("巽"),
     6=>Some("乾"),7=>Some("兌"),8=>Some("艮"),9=>Some("離"),_=>None}
}
fn reduce_tian(mut t:i64)->i64{
   while t>25{t-=25;}
   if t==25{return 5;}
   if t>=10{let u=t%10;if u==0{return t/10;}return u;}
   t
}
fn reduce_di(mut d:i64)->i64{
   while d>30{d-=30;}
   if d==30{return 3;}
   if d>=10{let u=d%10;if u==0{return d/10;}return u;}
   d
}
fn san_yuan(year:i64)->i64{(year-1864).rem_euclid(180)/60}
fn ji_gong(year:i64,yang_gan:bool,male:bool,mode:&str)->&'static str{
   let group=(yang_gan&&male)||(!yang_gan&&!male);
   let yuan=san_yuan(year);
   if mode=="legacy"{
     if yuan==0{return if male{"艮"}else{"坤"};}
     if yuan==1{return if group{"艮"}else{"坤"};}
     return if male{"離"}else{"兌"};
   }
   if yuan<=1{if group{"艮"}else{"坤"}}else if group{"離"}else{"兌"}
}
fn flip(mut lines:[u8;6],pos:usize)->[u8;6]{
    lines[pos-1]^=1;
    lines
}
fn swap(lines:[u8;6])->[u8;6]{
    [lines[3],lines[4],lines[5],lines[0],lines[1],lines[2]]
}
fn next_pos(pos:usize)->usize{pos%6+1}
fn ying(pos:usize)->usize{if pos<=3{pos+3}else{pos-3}}
fn pure_hour_pos(hour:&str)->usize{
   match hour{"子"|"卯"=>1,"丑"|"辰"=>2,"寅"|"巳"=>3,
      "午"|"酉"=>4,"未"|"戌"=>5,"申"|"亥"=>6,_=>1}
}
fn yuan_tang(lines:[u8;6],hour:&str,male:bool,up:&str,yang_ling:bool,variant:&str)->Result<usize,String>{
    let index=ZHI.iter().position(|z|*z==hour).ok_or("河洛理数无效时支")?;
    let yang_hour=index<6;
    let hi=if yang_hour{index}else{index-6};
    let mut matching=Vec::new();
    let mut other=Vec::new();
    for (i,b) in lines.iter().enumerate(){
        if (*b==1)==yang_hour{matching.push(i+1);}else{other.push(i+1);}
    }
    let k=matching.len();
    if k==0||k==6{
        let base=pure_hour_pos(hour);
        let mut reverse=if up=="乾"{!male&&yang_ling}else{male&&!yang_ling};
        if variant=="alt"{reverse=!reverse;}
        return Ok(if reverse{7-base}else{base});
    }
    let mut slots=matching.clone();
    if k<=3{slots.extend(matching);}
    slots.extend(other);
    slots.truncate(6);
    Ok(slots[hi])
}
fn transform(xian:&[u8;6],name:&str,yuan:usize,yang_ling:bool,enabled:bool)->Result<Value,String>{
   if !(1..=6).contains(&yuan){return Err("河洛元堂必须在1至6爻".into());}
   let flipped=flip(*xian,yuan);
   let exceptional=["坎為水","水雷屯","水山蹇"].contains(&name);
   let bu_yi=(yuan==5&&!yang_ling)||(yuan==6&&yang_ling);
   let (lines,p)=if enabled&&exceptional&&bu_yi{(flipped,yuan)}
     else{(swap(flipped),ying(yuan))};
   let name=gua_name(&lines)?;
   Ok(json!({"name":name,"lines":lines,"yuan":p}))
}
pub fn calculate(input:&Value)->Result<Value,String>{
   let four=input.get("fourPillars").ok_or("河洛理数需要 fourPillars 四柱")?;
   let (year_gan,year_zhi)=ganzhi(four,"year")?;
   let mut tian=0;let mut di=0;
   let opts=input.get("opts").unwrap_or(&Value::Null);
   let zi_mode=opts.get("ziShuMode").and_then(Value::as_str).unwrap_or("pair");
   let gong_mode=opts.get("jiGongMode").and_then(Value::as_str).unwrap_or("manualSanYuan");
   let pure_variant=opts.get("pureGanKunVariant").and_then(Value::as_str).unwrap_or("current");
   if !["pair","single"].contains(&zi_mode)
       ||!["manualSanYuan","legacy"].contains(&gong_mode)
       ||!["current","alt"].contains(&pure_variant){
       return Err("河洛理数流派参数必须取星阙原版支持的选项".into());
   }
   for key in ["year","month","day","hour"]{
       let (gan,zhi)=ganzhi(four,key)?;
       let gn=tian_gan_num(gan);
       if gn%2==1{tian+=gn;}else{di+=gn;}
       let (odd,even)=zhi_pair(zhi);
       if zi_mode=="single"{
           if ZHI.iter().position(|z|*z==zhi).unwrap()%2==0{tian+=odd;}else{di+=even;}
       }else{tian+=odd;di+=even;}
   }
   let gender=input.get("gender").and_then(Value::as_str).unwrap_or("男");
   let male=match gender{"女"|"F"|"female"=>false,"男"|"M"|"male"=>true,
     _=>return Err("河洛理数 gender 必须为男/女".into())};
   let year=input.get("birthYear").and_then(Value::as_i64).ok_or("河洛理数缺少出生公历年 birthYear")?;
   if !(1..=9999).contains(&year){return Err("河洛理数出生年必须在 1..9999".into());}
   let ygan=GAN.iter().position(|s|*s==year_gan).unwrap()%2==0;
   let tz=reduce_tian(tian);let dz=reduce_di(di);
   let tg=if tz==5{Some(ji_gong(year,ygan,male,gong_mode))}else{lua_gua(tz)}
     .ok_or("河洛理数天数无卦（原版数表未命中）")?;
   let dg=if dz==5{Some(ji_gong(year,ygan,male,gong_mode))}else{lua_gua(dz)}
     .ok_or("河洛理数地数无卦（原版数表未命中）")?;
   let yang_ming=["子","寅","辰","午","申","戌"].contains(&year_zhi);
   let tian_top=(male&&yang_ming)||(!male&&!yang_ming);
   let up=if tian_top{tg}else{dg};
   let low=if tian_top{dg}else{tg};
   let lines=gua_lines(up,low)?;
   let xian_name=gua_name(&lines)?;
   let month_zhi=field(input,"monthZhi")?;
   if !ZHI.contains(&month_zhi){return Err("河洛理数无效 monthZhi".into());}
   let yang_ling=input.get("monthYangLing").and_then(Value::as_bool)
      .unwrap_or_else(||["子","丑","寅","卯","辰","巳"].contains(&month_zhi));
   let hour=field(input,"hourZhi")?;
   if !ZHI.contains(&hour){return Err("河洛理数无效 hourZhi".into());}
   let yuan=yuan_tang(lines,hour,male,up,yang_ling,pure_variant)?;
   let hou=transform(&lines,xian_name,yuan,yang_ling,
       opts.get("zhiZunEnabled").and_then(Value::as_bool)!=Some(false))?;
   Ok(json!({
      "gender":if male{"男"}else{"女"},"tian":tian,"di":di,
      "tianNum":tz,"diNum":dz,"tianGua":tg,"diGua":dg,"tianTop":tian_top,
      "yangMing":yang_ming,"yangGan":ygan,"yangLing":yang_ling,"hourZhi":hour,
      "xian":{"name":xian_name,"up":up,"low":low,"lines":lines,"yuan":yuan},
      "hou":hou
   }))
}
pub fn gua_info(name:&str)->Option<Value>{source()["tiaowen"].get(name).cloned()}
pub fn gua_name_for_bits(bits:&str)->Option<&'static str>{
   source()["bitNames"][bits].as_str()
}
pub fn gua_bits_for_name(name:&str)->Option<Value>{
   source()["bitNames"].as_object()?.iter()
       .find(|(_,n)|n.as_str()==Some(name))
       .map(|(bits,_)|json!(bits.chars().map(|b|if b=='1'{1}else{0}).collect::<Vec<_>>()))
}fn from_value(v:&Value)->Result<[u8;6],String>{
   let a=v.as_array().ok_or("原版河洛六爻必须是数组")?;
   if a.len()!=6{return Err("河洛六爻数组必须为6位".into());}
   let mut bits=[0u8;6];
   for (i,x) in a.iter().enumerate(){
      let n=x.as_u64().ok_or("河洛爻值必须是0或1")?;
      if n>1{return Err("河洛爻值仅限0或1".into());} bits[i]=n as u8;
   }
   Ok(bits)
}
fn year_ganzhi(year:i64)->String{
   let n=(year-4).rem_euclid(60) as usize;
   format!("{}{}",GAN[n%10],ZHI[n%12])
}
fn segment_six(g:&Value,start:i64,birth_year:i64)->Result<(Vec<Value>,i64),String>{
   let name=field(g,"name")?;
   let bits=from_value(&g["lines"])?;
   let p=g["yuan"].as_u64().ok_or("河洛元堂爻缺失")? as usize;
   if !(1..=6).contains(&p){return Err("河洛元堂不在1..6".into());}
   let mut age=start;
   let mut out=Vec::new();
   for i in 0..6{
      let pos=(p-1+i)%6+1;
      let yang=bits[pos-1]==1;
      let yrs=if yang{9}else{6};
      out.push(json!({"gua":name,"lines":bits,"pos":pos,
        "yang":yang,"years":yrs,"ageStart":age,"ageEnd":age+yrs-1,
        "yearStart":if birth_year==0{None}else{Some(birth_year+age-1)}}));
      age+=yrs;
   }
   Ok((out,age-1))
}
fn dayun(reading:&Value,year:i64)->Result<Value,String>{
   let (x,xend)=segment_six(&reading["xian"],1,year)?;
   let (h,end)=segment_six(&reading["hou"],xend+1,year)?;
   let mut all=x.clone();all.extend(h.clone());
   Ok(json!({"xian":x,"hou":h,"all":all,"xianEndAge":xend,"endAge":end}))
}
pub(crate) fn liunian(seg:&Value,birth_year:i64,step2:&str)->Result<Vec<Value>,String>{
   let name=field(seg,"gua")?;
   let start=seg["ageStart"].as_i64().ok_or("大限缺少起运虚岁")?;
   let pos=seg["pos"].as_u64().ok_or("大限缺少元堂位")? as usize;
   let yang=seg["yang"].as_bool().ok_or("大限缺少阴阳爻")?;
   let yrs=seg["years"].as_u64().ok_or("大限缺少年数")? as usize;
   let mut lines=from_value(&seg["lines"])?;
   // Always derive the initial hexagram from the original gua name, not a guessed seed.
   if gua_name(&lines)?!=name{return Err("河洛大限卦名和阴阳六爻不符".into());}
   let mut out=Vec::new();
   let mut push=|i:usize,bits:[u8;6],p:usize|->Result<(),String>{
       let year=if birth_year==0{None}else{Some(birth_year+start-1+i as i64)};
       out.push(json!({"age":start+i as i64,"year":year,
         "ganzhi":year.map(year_ganzhi).unwrap_or_default(),
         "gua":gua_name(&bits)?,"lines":bits,"pos":p}));
       Ok(())
   };
   if yang{
      let first=if birth_year==0{true}else{
        (birth_year+start-1-4).rem_euclid(10)%2==0
      };
      if !first{lines=flip(lines,pos);}
      push(0,lines,pos)?;
      if step2=="sequential"{
          let mut prev=pos;
          for i in 1..yrs{
            prev=next_pos(prev);lines=flip(lines,prev);push(i,lines,prev)?;
          }
      }else{
          let p1=ying(pos);lines=flip(lines,p1);push(1,lines,p1)?;
          let p2=ying(p1);lines=flip(lines,p2);push(2,lines,p2)?;
          let mut prev=p2;
          for i in 3..yrs{prev=next_pos(prev);lines=flip(lines,prev);push(i,lines,prev)?;}
      }
   }else{
       lines=flip(lines,pos);push(0,lines,pos)?;
       let mut prev=pos;
       for i in 1..yrs{prev=next_pos(prev);lines=flip(lines,prev);push(i,lines,prev)?;}
   }
   out.truncate(yrs);
   Ok(out)
}
fn liuyue(year_lines:[u8;6],yuan:usize,mode:&str)->Result<Vec<Value>,String>{
   let labels=["正","二","三","四","五","六","七","八","九","十","十一","十二"];
   let zhis=["寅","卯","辰","巳","午","未","申","酉","戌","亥","子","丑"];
   let mut out=Vec::new();
   let mut running=year_lines;
   let mut last_odd=running;
   let mut last_pos=yuan;
   let seed=ying(next_pos(yuan));
   for month in 1..=12{
      let (lines,pos)=if mode=="legacy"{
         if month%2==1{
            let step=(month+1)/2;
            let p=(yuan-1+step)%6+1;
            running=flip(running,p);last_odd=running;last_pos=p;
            (running,p)
         }else{
            let p=ying(last_pos);(flip(last_odd,p),p)
         }
      }else if month%2==1{
          let step=(month+1)/2;
          let mut lines=year_lines;
          let pos=if month==1{
             lines=flip(lines,seed);seed
          }else{
             for k in 1..=step{lines=flip(lines,k);}
             step
          };
          last_odd=lines;last_pos=pos;
          (lines,pos)
      }else{
          let p=ying(last_pos);(flip(last_odd,p),p)
      };
      out.push(json!({"month":month,"label":labels[month-1],"zhi":zhis[month-1],
         "gua":gua_name(&lines)?,"lines":lines,"pos":pos}));
   }
   Ok(out)
}
fn liuri(month_lines:[u8;6],yuan:usize)->Result<Vec<Value>,String>{
   let mut out=Vec::new();
   for b in 0..5{
       let flip_pos=(yuan+b)%6+1;
       let lines=flip(month_lines,flip_pos);
       let name=gua_name(&lines)?;
       for day in 1..=6{
          out.push(json!({"block":b+1,"dayInMonth":b*6+day,
             "gua":name,"lines":lines,"pos":day}));
       }
   }
   Ok(out)
}
/// Four-stage native Rust calculation. Source exact on fields and ordering.
pub fn calculate_with_dynamics(input:&Value)->Result<Value,String>{
   let reading=calculate(input)?;
   let year=input["birthYear"].as_i64().ok_or("缺失出生年份")?;
   let opts=input.get("opts").unwrap_or(&Value::Null);
   let step2=opts.get("liuNianStep2").and_then(Value::as_str).unwrap_or("ying");
   let ymode=opts.get("liuYueMode").and_then(Value::as_str).unwrap_or("ying");
   if !["ying","sequential"].contains(&step2)||!["ying","legacy"].contains(&ymode){
      return Err("河洛理数流年/流月参数不是原版支持的选项".into());
   }
   let da=dayun(&reading,year)?;
   let mut years=liunian(&da["xian"][0],year,"ying")?;
   years.extend(liunian(&da["hou"][0],year,step2)?);
   let first=years.first().ok_or("河洛流年为空")?;
   let months=liuyue(from_value(&first["lines"])?,first["pos"].as_u64().unwrap() as usize,ymode)?;
   let m=months.first().ok_or("河洛流月为空")?;
   let days=liuri(from_value(&m["lines"])?,m["pos"].as_u64().unwrap() as usize)?;
   Ok(json!({"reading":reading,"daYun":da,"years":years,"months":months,"days":days}))
}
/// Native, source-exact *selected* 河洛理数大限→流年→流月→流日.
/// period must name the selected segment (0..11); year by offset, Gregorian
/// year, or virtual age; month 1..12 and day 1..30 (original schematic day).
/// Uses actual chart and actual 12 original source 大限 segments.
pub fn calculate_selected(input:&Value)->Result<Value,String>{
    let period=input.get("period").and_then(Value::as_object)
        .ok_or("河洛理数选运必须提供 period 对象")?;
    let opts=input.get("opts").unwrap_or(&Value::Null);
    let step2=opts.get("liuNianStep2").and_then(Value::as_str).unwrap_or("ying");
    let ymode=opts.get("liuYueMode").and_then(Value::as_str).unwrap_or("ying");
    if !["ying","sequential"].contains(&step2)||!["ying","legacy"].contains(&ymode){
        return Err("河洛流年/流月法派仅支持原版 ying/sequential 和 ying/legacy".into());
    }
    let require_u64=|key:&str|->Result<Option<u64>,String>{
        match period.get(key){
          None=>Ok(None),
          Some(v)=>v.as_u64().ok_or_else(||format!("河洛理数选运参数 {key} 必须为非负整数")).map(Some),
        }
    };
    let seg_index=require_u64("segmentIndex")?
       .ok_or("河洛理数选运必须提供 segmentIndex 0..11")? as usize;
    if seg_index>=12{return Err("河洛大限段索引必须为 0..11".into());}
    let month=require_u64("month")?.unwrap_or(1);
    let day=require_u64("day")?.unwrap_or(1);
    if !(1..=12).contains(&month)||!(1..=30).contains(&day){
        return Err("河洛选运月份必须为1..12、拟制流日必须为1..30".into());
    }
    let birth=input.get("birthYear").and_then(Value::as_i64)
       .ok_or("河洛选运缺少 birthYear 出生公历年")?;
    let reading=calculate(input)?;
    let da=dayun(&reading,birth)?;
    let segment=&da["all"][seg_index];
    if segment.is_null(){return Err("河洛指定大限段不存在".into());}
    let start_age=segment["ageStart"].as_i64().ok_or("大限段缺失起运虚岁")?;
    let start_year=birth+start_age-1;
    // Unlike reading defaults, explicit competing ways to select a year must agree.
    // Using an out-of-range Gregorian target must fail, not silently fall back.
    let by_index=require_u64("yearIndex")?.map(|v|v as i64);
    let by_year=period.get("targetYear")
       .map(|v|v.as_i64().ok_or("河洛 targetYear 必须为整数"))
       .transpose()?.map(|y|y-start_year);
    let by_age=period.get("targetAge")
       .map(|v|v.as_i64().ok_or("河洛 targetAge 必须为整数"))
       .transpose()?.map(|a|a-start_age);
    let choices=[by_index,by_year,by_age];
    let year_index=choices.into_iter().flatten().next().unwrap_or(0);
    if choices.into_iter().flatten().any(|x|x!=year_index){
       return Err("河洛指定 yearIndex/targetYear/targetAge 相互冲突".into());
    }
    let count=segment["years"].as_i64().ok_or("大限段缺少年限")?;
    if year_index<0||year_index>=count{
       return Err(format!("河洛选定流年超出当前大限 {count} 年范围"));
    }
    let years=liunian(segment,birth,step2)?;
    let year=&years[year_index as usize];
    let months=liuyue(from_value(&year["lines"])?,year["pos"].as_u64().unwrap() as usize,ymode)?;
    let selected_month=&months[(month-1) as usize];
    let days=liuri(from_value(&selected_month["lines"])?,selected_month["pos"].as_u64().unwrap() as usize)?;
    let selected_day=&days[(day-1) as usize];
    let selected=json!({
       "selection":{
          "segmentIndex":seg_index,"yearIndex":year_index,"month":month,"day":day,
          "targetYear":year["year"],"targetAge":year["age"],
          "stage":if seg_index<6{"xian"}else{"hou"}
       },
       "segment":segment,"years":years,"year":year,
       "months":months,"month":selected_month,"days":days,"day":selected_day
    });
    Ok(json!({"reading":reading,"daYun":da,"selected":selected}))
}
/// Read complete original 星阙 original-64 source text and exact changed-line
/// text for the dynamically selected 大限 / 年 / 月 / 日. No generated divination.
pub fn selected_original_texts(selected:&Value)->Result<Value,String>{
    let mut out=serde_json::Map::new();
    for label in ["segment","year","month","day"]{
        let v=&selected[label];
        let name=v["gua"].as_str().ok_or_else(||format!("河洛选定 {label} 缺卦名"))?;
        let yao=v["pos"].as_u64().ok_or_else(||format!("河洛选定 {label} 缺动爻位"))?;
        if !(1..=6).contains(&yao){return Err(format!("河洛选定 {label} 动爻超出范围"));}
        let all=gua_info(name).ok_or_else(||format!("原版河洛理数缺 {name} 卦正文"))?;
        let key=yao.to_string();
        let line=all["yao"].get(&key).cloned().ok_or_else(||format!("原版河洛 {name} 第 {yao} 爻正文缺失"))?;
        out.insert(label.to_string(),json!({"gua":name,"pos":yao,"source":all,"yao":line}));
    }
    Ok(Value::Object(out))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn all_original_heluo_charts_and_dynasties_exact(){
   let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-natal-original-oracle.json"))
       .expect("Original StarQue 960 source Helo charts");
   let cases=oracle["cases"].as_array().expect("original cases");
   assert_eq!(cases.len(),960);
   for (i,c) in cases.iter().enumerate(){
      let got=calculate_with_dynamics(&c["request"])
          .unwrap_or_else(|e|panic!("Original Helo case {i}: {e}"));
      assert_eq!(got,c["expected"],"original Helo natal+运 calculation case {i}");
   }
 }
 #[test]
 fn all_64_guas_transformation_four_per_line_exact(){
   let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-natal-original-oracle.json")).unwrap();
   let cases=oracle["transformCases"].as_array().unwrap();
   assert_eq!(cases.len(),1536);
   for (i,c) in cases.iter().enumerate(){
       let lines=from_value(&c["lines"]).unwrap();
       let got=transform(&lines,c["name"].as_str().unwrap(),
           c["pos"].as_u64().unwrap() as usize,c["yangLing"].as_bool().unwrap(),
           c["zhiZunEnabled"].as_bool().unwrap())
           .unwrap_or_else(|e|panic!("Transform case {i}: {e}"));
       assert_eq!(got,c["expected"],"Source Helo transform case {i}");
   }
 }
 #[test]
 fn original_64_guas_12_hours_both_genders_and_pure_variants(){
   let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-natal-original-oracle.json")).unwrap();
   let cases=oracle["yuanCases"].as_array().unwrap();
   assert_eq!(cases.len(),3072);
   for (i,c) in cases.iter().enumerate(){
     let lines=from_value(&c["lines"]).unwrap();
     let (up,_)=gua_tribits(&lines).unwrap();
     let hour=c["hourZhi"].as_str().unwrap();
     let yang=ZHI.iter().position(|z|*z==hour).unwrap()<6;
     let got=yuan_tang(lines,hour,c["male"].as_bool().unwrap(),up,yang,
        c["variant"].as_str().unwrap()).unwrap_or_else(|e|panic!("Yuan case {i}: {e}"));
     assert_eq!(json!(got),c["expected"],"Source Helo yuantang {i}");
   }
 }
 #[test]
 fn all_1482_original_source_selected_period_cases_exact(){
    let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-selectable-period-original-oracle.json"))
       .expect("Original StarQue selected-period golden");
    let cases=oracle["cases"].as_array().expect("actual 1482 source cases");
    assert_eq!(cases.len(),1482);
    let mut seen=[false;12];
    for (i,c) in cases.iter().enumerate(){
        let got=calculate_selected(&c["request"])
           .unwrap_or_else(|e|panic!("Helo selected source case {i}: {e}"));
        assert_eq!(got["selected"],c["expected"],"Original Helo selected case {i}");
        seen[got["selected"]["selection"]["segmentIndex"].as_u64().unwrap() as usize]=true;
    }
    assert!(seen.iter().all(|v|*v),"All twelve 大限 segments must be covered");
 }
 #[test]
 fn selected_period_validates_bounds_conflicts_and_changed_calendar(){
    let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-selectable-period-original-oracle.json")).unwrap();
    let mut req=oracle["cases"][0]["request"].clone();
    let r=calculate_selected(&req).unwrap();
    assert_eq!(r["selected"],oracle["cases"][0]["expected"]);
    let base=r["selected"].clone();
    req["period"]["month"]=json!(2);
    let feb=calculate_selected(&req).unwrap();
    assert_ne!(base["month"],feb["selected"]["month"]);
    for (field,value) in [("segmentIndex",json!(12)),("yearIndex",json!(99)),
        ("month",json!(0)),("day",json!(31))]{
        let mut bad=req.clone();bad["period"][field]=value;
        assert!(calculate_selected(&bad).is_err(),"Invalid {field} must reject");
    }
    let mut contradiction=req.clone();
    contradiction["period"]["targetYear"]=json!(1000);
    assert!(calculate_selected(&contradiction).is_err(),"Conflicting year selectors must fail");
    let mut missing=req.clone();missing.as_object_mut().unwrap().remove("period");
    assert!(calculate_selected(&missing).is_err());
 }
 #[test]
 fn selected_period_native_rpc_is_source_exact_and_never_reports_full_shusuan(){
    let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-selectable-period-original-oracle.json")).unwrap();
    for i in [0usize,59,390,959,960,1080,1400,1481]{
       let c=&oracle["cases"][i];
       let rpc=crate::chart_rpc("shusuan/heluo-select-period",
          Some(json!({"params":c["request"]}))).unwrap_or_else(|e|panic!("case {i}: {e}"));
       assert_eq!(rpc["ResultCode"],0);
       assert_eq!(rpc["Result"]["selected"],c["expected"],"official RPC selected case {i}");
       for label in ["segment","year","month","day"]{
          let lookup=&rpc["Result"]["texts"][label];
          let gua=c["expected"][label]["gua"].as_str().unwrap();
          let yao=c["expected"][label]["pos"].as_u64().unwrap().to_string();
          assert_eq!(lookup["gua"],gua);
          assert_eq!(lookup["source"],source()["tiaowen"][gua]);
          assert_eq!(lookup["yao"],source()["tiaowen"][gua]["yao"][&yao]);
       }
       assert_eq!(rpc["Result"]["completeShusuanReportAvailable"],false);
       assert!(rpc["Result"]["reading"]["xian"]["name"].as_str().is_some());
       assert_eq!(rpc["Result"]["daYun"]["all"].as_array().unwrap().len(),12);
    }
    assert!(crate::chart_rpc("shusuan/heluo-select-period",
       Some(json!({"params":{"period":{"segmentIndex":0}}}))).is_err());
 } #[test]
 fn official_rpc_resolves_dynamic_results_and_source_gua_texts(){
    let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-natal-original-oracle.json")).unwrap();
    let request=gold["cases"][0]["request"].clone();
    let got=crate::chart_rpc("shusuan/heluo-natal",
       Some(json!({"params":request}))).expect("Real Helo RPC");
    assert_eq!(got["ResultCode"],0);
    assert_eq!(got["Result"]["reading"]["xian"]["name"],"風天小畜");
    assert_eq!(got["Result"]["years"][0]["age"],1);
    assert_eq!(got["Result"]["months"].as_array().unwrap().len(),12);
    assert_eq!(got["Result"]["days"].as_array().unwrap().len(),30);
    assert_eq!(got["Result"]["completeShusuanReportAvailable"],false);
    let name=got["Result"]["reading"]["xian"]["name"].as_str().unwrap();
    let real_text=gua_info(name).expect("Original full 河洛 64卦正文");
    assert_eq!(real_text,source()["tiaowen"][name]);
    let verses=crate::chart_rpc("shusuan/heluo-gua-text",
      Some(json!({"name":name}))).expect("Original verse RPC");
    assert_eq!(verses["Result"],real_text);
    assert!(crate::chart_rpc("shusuan/heluo-gua-text",
      Some(json!({"name":"不存在的卦"}))).is_err());
    assert!(crate::chart_rpc("shusuan/heluo-natal",
      Some(json!({"params":{"fourPillars":{}}}))).is_err());
 } #[test]
 fn invalid_options_and_pillars_fail_closed(){
   let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-natal-original-oracle.json")).unwrap();
   let base=gold["cases"][0]["request"].clone();
   assert_eq!(calculate_with_dynamics(&base).unwrap()["reading"]["xian"]["name"],"風天小畜");
   let mut bad=base.clone();bad["fourPillars"]["year"]=json!("甲丑");
   assert!(calculate(&bad).is_err());
   let mut bad=base.clone();bad["opts"]["ziShuMode"]=json!("invented");
   assert!(calculate(&bad).is_err());
   let mut bad=base.clone();bad["hourZhi"]=json!("invalid");
   assert!(calculate(&bad).is_err());
   let mut bad=base.clone();bad["opts"]["liuYueMode"]=json!("invented");
   assert!(calculate_with_dynamics(&bad).is_err());
   assert_eq!(source()["tiaowen"].as_object().unwrap().len(),64);
 }
}