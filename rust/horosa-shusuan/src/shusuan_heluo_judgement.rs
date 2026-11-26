//! 河洛理数：星阙原版命运判断、卦气与十吉计算。
//! Only original static *rule tables* are imported, NOT computed judgement samples.
use serde_json::{json,Value};
use std::collections::HashSet;
use std::sync::OnceLock;
fn tables()->&'static Value{
    static T:OnceLock<Value>=OnceLock::new();
    T.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-heluo-judgement-source-tables.json"))
        .expect("actual original heluoLocal.js judgement source tables"))
}
fn strval<'a>(v:&'a Value)->&'a str{v.as_str().unwrap_or("")}
fn vs<'a>(v:&'a Value,k:&str)->&'a str{strval(&v[k])}
fn num(v:&Value)->i64{v.as_i64().unwrap_or(0)}
fn boolv(v:&Value)->bool{v.as_bool().unwrap_or(false)}
fn strings(v:&Value)->Vec<String>{
   v.as_array().map(|a|a.iter().filter_map(|x|x.as_str().map(str::to_owned)).collect())
      .unwrap_or_default()
}
fn chars_pair(s:&str)->Result<(&str,&str),String>{
    let mut it=s.char_indices();it.next().ok_or("干支为空")?;
    let (idx,_)=it.next().ok_or("干支至少两字")?;
    if it.next().is_some(){return Err("干支超出两字".into());}
    Ok((&s[..idx],&s[idx..]))
}
fn tri(bits:&[u8])->&'static str{
    match bits{[1,1,1]=>"乾",[1,1,0]=>"兌",[1,0,1]=>"離",[1,0,0]=>"震",
      [0,1,1]=>"巽",[0,1,0]=>"坎",[0,0,1]=>"艮",[0,0,0]=>"坤",_=>""}
}
fn lines(v:&Value)->Result<[u8;6],String>{
    let a=v.as_array().ok_or("河洛判断缺少六爻数组")?;
    if a.len()!=6{return Err("河洛判断需要恰好六爻".into());}
    let mut o=[0u8;6];
    for (i,n) in a.iter().enumerate(){let v=n.as_u64().ok_or("六爻必须是整数")?;
       if v>1{return Err("六爻必须为0或1".into());}o[i]=v as u8;}
    Ok(o)
}
fn tri_set(l:&[u8;6])->HashSet<String>{
    (0..4).map(|i|tri(&l[i..i+3]).to_owned()).collect()
}
fn yuan_tris(chart:&Value)->Result<HashSet<String>,String>{
    let x=lines(&chart["xian"]["lines"])?;
    let h=lines(&chart["hou"]["lines"])?;
    Ok(tri_set(&x).union(&tri_set(&h)).cloned().collect())
}
fn mk(g:&str,set:&HashSet<String>)->Value{json!({"gua":g,"present":set.contains(g)})}
fn select_list(src:&Value)->Vec<String>{strings(src)}
fn matches(list:&[String],s:&HashSet<String>)->Vec<String>{
    list.iter().filter(|g|s.contains(*g)).cloned().collect()
}
fn year_ganzhi(year:i64)->String{
    const G:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
    const Z:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
    format!("{}{}",G[(year-4).rem_euclid(10) as usize],Z[(year-4).rem_euclid(12) as usize])
}
fn short_name(n:&str)->String{
    let ch=n.chars().collect::<Vec<_>>();
    if ch.len()>1&&ch[1]=='為'{ch[0].to_string()}else{ch.iter().skip(2).collect()}
}
pub fn judge(chart:&Value,four:&Value,month:&str,override_rule:&Value)->Result<Value,String>{
    let (yg,yz)=chars_pair(vs(four,"year"))?;
    let (dg,_)=chars_pair(vs(four,"day"))?;
    let set=yuan_tris(chart)?;
    let base=[vs(&chart["xian"],"up"),vs(&chart["xian"],"low")];
    let mut base_set=HashSet::new();
    for t in base{base_set.insert(t.to_owned());}
    // The source checks chart.hou.up/low (not present in calculate() output).
    // Do not derive them from its six lines: doing so changes deSheng.
    for k in ["up","low"]{ if let Some(n)=chart["hou"][k].as_str(){base_set.insert(n.to_owned());} }
    let tbl=tables();
    let ygt=vs(&tbl["GAN_YUAN"],yg);
    let yzd=vs(&tbl["ZHI_YUAN"],yz);
    let fgt=vs(&tbl["GAN_FAN"],yg);
    let fzd=vs(&tbl["ZHI_FAN"],yz);
    let hg=if override_rule.get("hg").filter(|v|!v.is_null()).is_some(){
        select_list(&override_rule["hg"])
      }else{select_list(&tbl["MONTH_HG"][month])};
    let fh=if override_rule.get("fh").filter(|v|!v.is_null()).is_some(){
        select_list(&override_rule["fh"])
      }else{select_list(&tbl["MONTH_FH"][month])};
    let hg_present=matches(&hg,&set);
    let fh_present=matches(&fh,&set);
    let de_sheng=base_set.iter().any(|name|strings(&tbl["NAJIA"][name])
        .contains(&vs(four,"year").to_string()));
    let sn=[short_name(vs(&chart["xian"],"name")),short_name(vs(&chart["hou"],"name"))];
    let month_list=select_list(&tbl["MONTH_GUA"][month]);
    let de_time=sn.iter().any(|name|month_list.contains(name));
    let dti=vs(&tbl["DAY_TI"],dg);
    let t=num(&chart["tian"]);let d=num(&chart["di"]);
    let p=chart["xian"]["yuan"].as_u64().ok_or("元堂爻为空")? as usize;
    if !(1..=6).contains(&p){return Err("元堂爻位无效".into());}
    let xb=lines(&chart["xian"]["lines"])?;
    let yang=xb[p-1]==1;
    let yp=if p<=3{p+3}else{p-3};
    let xie=set.contains(ygt)||set.contains(yzd)||!hg_present.is_empty();
    Ok(json!({
      "yuan":{"tian":mk(ygt,&set),"di":mk(yzd,&set)},
      "fanYuan":{"tian":mk(fgt,&set),"di":mk(fzd,&set)},
      "huagong":{"guas":hg,"present":hg_present},
      "fanhua":{"guas":fh,"present":fh_present},
      "deSheng":de_sheng,"deTime":de_time,"deTi":mk(dti,&set),
      "xie":xie,
      "erShu":{"tian":t,"di":d,
        "tianState":if t>25{"过"}else if t<25{"不足"}else{"得中"},
        "diState":if d>30{"过"}else if d<30{"不足"}else{"得中"}},
      "yuanTang":{"pos":p,"yang":yang,
        "dangWei":((p%2)==1)==yang,
        "youYing":xb[yp-1]!=xb[p-1],
        "heLi":boolv(&chart["yangLing"])==yang}
    }))
}
fn transform_bits(l:[u8;6],mode:&str)->[u8;6]{
    match mode{
      "fu"=>[l[5],l[4],l[3],l[2],l[1],l[0]],
      "hu"=>[l[1],l[2],l[3],l[2],l[3],l[4]],
      _=>l.map(|v|1-v),
    }
}
fn gua_name(bits:&[u8;6])->Result<String,String>{
    let k=bits.iter().map(|b|if *b==1{'1'}else{'0'}).collect::<String>();
    let name=crate::shusuan_heluo::gua_name_for_bits(&k)
        .ok_or_else(||format!("原版河洛卦表无此六爻: {k}"))?;
    Ok(name.to_owned())
}
fn relations_for_gua(name:&str)->Result<Value,String>{
    let info=crate::shusuan_heluo::gua_bits_for_name(name)
       .ok_or_else(||format!("无法找到河洛卦名 {name}"))?;
    let a=lines(&info)?;
    Ok(json!({"fu":gua_name(&transform_bits(a,"fu"))?,
       "hu":gua_name(&transform_bits(a,"hu"))?,
       "cuo":gua_name(&transform_bits(a,"cuo"))?}))
}
fn shu_state(v:i64,base:i64,danger:i64,weak:i64)->&'static str{
    if v>=danger{"太過"}else if v<weak{"至弱"}else if v<base{"不足"}else{"得中"}
}
fn wx(tri:&str)->&str{vs(&tables()["GUA_WUXING"],tri)}
fn season(month:&str,provided:&str)->String{
    if provided.is_empty(){vs(&tables()["SEASON"],month).to_string()}else{provided.to_string()}
}
pub fn extras(chart:&Value,month:&str,jg:&Value,opts:&Value)->Result<Value,String>{
    let t=num(&chart["tian"]);let d=num(&chart["di"]);
    let season=season(month,vs(opts,"season"));
    let nayin=vs(opts,"nayin");
    let mut benwei=Vec::new();
    if !nayin.is_empty(){
        if wx(vs(&jg["yuan"]["tian"],"gua"))==nayin{benwei.push("天元居本位");}
        if wx(vs(&jg["yuan"]["di"],"gua"))==nayin{benwei.push("地元居本位");}
    }
    let p=chart["xian"]["yuan"].as_u64().ok_or("缺少元堂")? as usize;
    let bits=lines(&chart["xian"]["lines"])?;
    if !(1..=6).contains(&p){return Err("无效元堂".into());}
    let yang=bits[p-1]==1;
    let tri=if p>=4{vs(&chart["xian"],"up")}else{vs(&chart["xian"],"low")};
    let pos=if p>=4{p-3}else{p};
    let change=["下","中","上"][pos-1];
    Ok(json!({
      "shuLi":{"tian":shu_state(t,25,40,9),"di":shu_state(d,30,50,13)},
      "season":season,
      "jianDuan":format!("居{}爻，在{}卦，天數{}，值{}令",
        if yang{"陽"}else{"陰"},if p>=4{"上"}else{"下"},
        if t>=25{"足"}else{"不足"},if boolv(&chart["yangLing"]){"陽"}else{"陰"}),
      "xiaoxi":{"gua":vs(&tables()["XIAOXI_GUA"],month),
        "monthLabel":vs(&tables()["MONTH_NUM"],month)},
      "bianYi":format!("{tri}變{change}"),
      "duiXian":relations_for_gua(vs(&chart["xian"],"name"))?,
      "duiHou":relations_for_gua(vs(&chart["hou"],"name"))?,
      "nayin":nayin,"benWei":benwei,"sanhou":vs(opts,"sanhou"),
    }))
}pub fn classify_er_shu(t:i64,d:i64)->Value{
    let sign=|v:i64,n:i64|if v==n{0}else if v>n{1}else{-1};
    let k=format!("{},{}",sign(t,25),sign(d,30));
    let mut severity=Vec::new();
    if t<=8{severity.push("天數至弱");}else if t<25{severity.push("天數不足");}
    else if t>=40{severity.push("天數太過");}
    if d<=12{severity.push("地數至弱");}else if d<30{severity.push("地數不足");}
    else if d>=50{severity.push("地數太過");}
    json!({"primary":vs(&tables()["ERSHU_GRID"],&k),"severity":severity})
}
fn zhong_zong(bits:[u8;6],p:usize)->&'static str{
    if !(1..=6).contains(&p){return "";}
    let yang=bits.iter().filter(|b|**b==1).count();
    if yang==1{return if bits[p-1]==1{"眾宗"}else{"眾疾"};}
    if yang==5{return if bits[p-1]==0{"眾宗"}else{"眾疾"};}
    ""
}
fn shun(t:i64,d:i64,ling:bool)->Value{
    let lingming=if t>=d{"天"}else{"地"};
    let sh=if ling{t>=d}else{d>t};
    json!({"lingming":lingming,"shun":sh,
      "label":format!("{lingming}數領命·{}",if sh{"順數"}else{"反數"})})
}
fn season_fit(t:i64,d:i64,season:&str)->Value{
    let range=&tables()["SEASON_RANGE"][season];
    if !range.is_object(){return Value::Null;}
    let fit=|v:i64,r:&Value|->&'static str{
       let low=r[0].as_i64().unwrap_or(0);
       let hi=r[1].as_i64().unwrap_or(0);
       if v<low{"偏低"}else if v>hi{"偏高"}else{"合"}
    };
    json!({"season":season,"tian":fit(t,&range["tian"]),
      "di":fit(d,&range["di"]),"range":range})
}
fn period_energy(lines:[u8;6],jg:&Value)->Value{
    let set=tri_set(&lines);
    let t=vs(&jg["yuan"]["tian"],"gua");
    let d=vs(&jg["yuan"]["di"],"gua");
    let ft=vs(&jg["fanYuan"]["tian"],"gua");
    let fd=vs(&jg["fanYuan"]["di"],"gua");
    let hg=matches(&strings(&jg["huagong"]["guas"]),&set);
    let fh=matches(&strings(&jg["fanhua"]["guas"]),&set);
    let mut tags=Vec::new();
    if !t.is_empty()&&set.contains(t){tags.push("天元");}
    if !d.is_empty()&&set.contains(d){tags.push("地元");}
    if !hg.is_empty(){tags.push("化工");}
    if !ft.is_empty()&&set.contains(ft){tags.push("反天元");}
    if !fd.is_empty()&&set.contains(fd){tags.push("反地元");}
    if !fh.is_empty(){tags.push("反化");}
    json!({"tianYuan":!t.is_empty()&&set.contains(t),"diYuan":!d.is_empty()&&set.contains(d),
     "fanTian":!ft.is_empty()&&set.contains(ft),"fanDi":!fd.is_empty()&&set.contains(fd),
     "huagong":hg,"fanhua":fh,"tags":tags})
}
fn period_li_shu(lines:[u8;6],jg:&Value)->Value{
    let mut roles:Vec<(String,String,bool)>=vec![
      ("天元".into(),vs(&jg["yuan"]["tian"],"gua").into(),false),
      ("地元".into(),vs(&jg["yuan"]["di"],"gua").into(),false),
      ("天元".into(),vs(&jg["fanYuan"]["tian"],"gua").into(),true),
      ("地元".into(),vs(&jg["fanYuan"]["di"],"gua").into(),true),
    ];
    roles.extend(strings(&jg["huagong"]["guas"]).into_iter().map(|g|("化工".into(),g,false)));
    roles.extend(strings(&jg["fanhua"]["guas"]).into_iter().map(|g|("化工".into(),g,true)));
    let sources=[("含",lines),("藏",transform_bits(lines,"hu")),("覆",transform_bits(lines,"fu"))];
    let mut seen=HashSet::new();let mut out=Vec::new();
    for (label,bits) in sources{
       let set=tri_set(&bits);
       for (role,gua,fan) in &roles{
           if gua.is_empty()||!set.contains(gua){continue;}
           let text=format!("{label}{gua}{}{role}",if *fan{"反"}else{"為"});
           if seen.insert(text.clone()){
              out.push(json!({"label":label,"gua":gua,"role":role,"fan":fan,"text":text}));
           }
       }
    }
    json!(out)
}
fn gua_relations(bits:[u8;6],chart:&Value)->Result<Value,String>{
    let mut out=Vec::new();
    for (label,side) in [("先天",&chart["xian"]),("后天",&chart["hou"])]{
       let b=lines(&side["lines"])?;
       let msg=if bits==b{format!("本卦即{label}卦")}
          else if bits==transform_bits(b,"cuo"){format!("本卦正對{label}卦")}
          else if bits==transform_bits(b,"fu"){format!("本卦反對{label}卦")}
          else if bits==transform_bits(b,"hu"){format!("本卦为{label}卦之互")}
          else{continue};
       out.push(msg);
    }
    Ok(json!(out))
}
/// Source-exact natal hexagram seasonal 五行 score for original AI snapshot.
pub(crate) fn snapshot_wang_shuai(name:&str,season:&str)->Value{
    wang_shuai(name,season)
}
fn wang_shuai(name:&str,season:&str)->Value{
    let Some(bits)=crate::shusuan_heluo::gua_bits_for_name(name)else{return Value::Null;};
    let tbl=&tables()["WANGSHUAI_TABLE"][season];
    if !tbl.is_object(){return Value::Null;}
    let Ok(bits)=lines(&bits)else{return Value::Null;};
    let low=tri(&bits[0..3]);let up=tri(&bits[3..6]);
    let one=|t:&str|{
        let wuxing=wx(t);
        json!({"tri":t,"wuxing":wuxing,"state":vs(tbl,wuxing)})
    };
    json!({"low":one(low),"up":one(up),"season":season})
}
fn judgement_verdict(chart:&Value)->(String,String){
    let n=vs(&chart["xian"],"name");
    let p=chart["xian"]["yuan"].as_u64().unwrap_or(0).to_string();
    let info=crate::shusuan_heluo::gua_info(n).unwrap_or(Value::Null);
    (vs(&info,"verdict").to_owned(),vs(&info["yao"][&p],"verdict").to_owned())
}
fn ming_ge(chart:&Value,jg:&Value,zz:&str,sh:bool)->Value{
    let (gv,yv)=judgement_verdict(chart);
    let p=num(&chart["xian"]["yuan"]);
    let yuan=&jg["yuan"];let fan=&jg["fanYuan"];let tang=&jg["yuanTang"];
    let ji=[
      ("卦義吉",gv=="吉"),("爻辭吉",yv=="吉"),("爻位吉",p==2||p==5),
      ("當位",boolv(&tang["dangWei"])),("有應",boolv(&tang["youYing"])),
      ("眾宗",zz=="眾宗"),
      ("得元氣",boolv(&yuan["tian"]["present"])||boolv(&yuan["di"]["present"])),
      ("得化氣",!strings(&jg["huagong"]["present"]).is_empty()),
      ("得時",boolv(&jg["deTime"])),("得勢",boolv(&jg["deSheng"])),
      ("得體",boolv(&jg["deTi"]["present"])),("數順時",sh)
    ];
    let xiong=[
      ("卦義凶",gv=="凶"),("爻辭凶",yv=="凶"),("爻位凶",p==1||p==6),
      ("不當位",!boolv(&tang["dangWei"])),("無應",!boolv(&tang["youYing"])),
      ("眾疾",zz=="眾疾"),
      ("反元氣",boolv(&fan["tian"]["present"])||boolv(&fan["di"]["present"])),
      ("反化氣",!strings(&jg["fanhua"]["present"]).is_empty()),
      ("不得時",!boolv(&jg["deTime"])),("不得勢",!boolv(&jg["deSheng"])),
      ("不得體",!boolv(&jg["deTi"]["present"])),("數逆時",!sh)
    ];
    let jij=ji.iter().filter_map(|(n,v)|v.then_some(*n)).collect::<Vec<_>>();
    let xj=xiong.iter().filter_map(|(n,v)|v.then_some(*n)).collect::<Vec<_>>();
    let jgrade=match jij.len(){12.. =>"富貴福壽·五福全",10..=11=>"將相命",
        8..=9=>"貴命",6..=7=>"富命",4..=5=>"吉命",_=>""};
    let xgrade=match xj.len(){12.. =>"斬戮命",10..=11=>"夭橫凶禍命",
        8..=9=>"貧賤命",6..=7=>"孤獨命",4..=5=>"流枝藝命",_=>""};
    json!({"jiHit":jij,"xiongHit":xj,"jiCount":jij.len(),"xiongCount":xj.len(),
      "jiGe":jgrade,"xiongGe":xgrade})
}
fn shi_ji(chart:&Value,jg:&Value,zz:&str,sh:bool)->Value{
    let (gv,yv)=judgement_verdict(chart);
    let p=num(&chart["xian"]["yuan"]);let tang=&jg["yuanTang"];
    let items=[
      ("卦名吉",gv=="吉"),("爻位吉",p==2||p==5),("辞吉",yv=="吉"),
      ("得时",boolv(&jg["deTime"])),("有援",boolv(&tang["youYing"])),
      ("数顺时",sh),("得体",boolv(&jg["deTi"]["present"])),
      ("得位",boolv(&tang["dangWei"])),("合理",boolv(&tang["heLi"])),
      ("众宗",zz=="眾宗")
    ];
    let hit=items.iter().filter_map(|(n,v)|v.then_some(*n)).collect::<Vec<_>>();
    let all=items.iter().map(|(n,ok)|json!({"name":n,"ok":ok})).collect::<Vec<_>>();
    json!({"items":all,"hitCount":hit.len(),"hit":hit})
}
fn ji_nian(year:i64,opts:&Value)->Value{
    if year<=0{return Value::Null;}
    let offset=opts.get("huangdiOffset").and_then(Value::as_i64).unwrap_or(2697);
    let cycle=(year-1864).rem_euclid(180);
    let yuan=["上元","中元","下元"][(cycle/60) as usize];
    let yun=cycle/20+1;
    json!({"huangdi":year+offset,"huangdiOffset":offset,"yuan":yuan,
       "yunNo":yun,"ganzhi":year_ganzhi(year)})
}
pub fn calculate(input:&Value)->Result<Value,String>{
    let chart=&input["chart"];let pillars=&input["fourPillars"];
    let month=vs(input,"monthZhi");
    if month.is_empty(){return Err("河洛判断缺少 monthZhi".into());}
    for key in ["year","month","day","hour"]{
        let s=vs(pillars,key);
        let (a,b)=chars_pair(s)?;
        if !["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"].contains(&a)
          ||!["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"].contains(&b){
            return Err(format!("判断四柱 {key} 干支无效"));
        }
    }
    let jg=judge(chart,pillars,month,&input["override"])?;
    let options=&input["opts"];
    let ex=extras(chart,month,&jg,options)?;
    let bits=lines(&chart["xian"]["lines"])?;
    let pos=chart["xian"]["yuan"].as_u64().ok_or("元堂缺失")? as usize;
    let t=num(&chart["tian"]);let d=num(&chart["di"]);
    let z=zhong_zong(bits,pos);
    let sh=shun(t,d,boolv(&chart["yangLing"]));
    let mut segs=Vec::new();
    for el in input["segments"].as_array().ok_or("缺少待判断的真实岁运片段 segments")?{
        let li=lines(el)?;
        segs.push(json!({"lines":li,"energy":period_energy(li,&jg),
            "liShu":period_li_shu(li,&jg),
            "relations":gua_relations(li,chart)?}));
    }
    Ok(json!({"judge":jg,"extras":ex,"classify":classify_er_shu(t,d),
      "zhong":z,"shun":sh,"seasonFit":season_fit(t,d,vs(options,"season")),
      "mingGe":ming_ge(chart,&jg,z,boolv(&sh["shun"])),
      "shiJi":shi_ji(chart,&jg,z,boolv(&sh["shun"])),
      "jiNian":ji_nian(num(&input["birthYear"]),&input["jiOpts"]),
      "wangX":wang_shuai(vs(&chart["xian"],"name"),vs(options,"season")),
      "wangH":wang_shuai(vs(&chart["hou"],"name"),vs(options,"season")),
      "segments":segs
    }))
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test]
 fn real_native_rpc_recalculates_chart_and_source_judgement(){
    let natal:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-natal-original-oracle.json")).unwrap();
    let judgement:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-judgement-original-oracle.json")).unwrap();
    for selected in [0usize,37,119,239,479]{
       let mut params=natal["cases"][selected*2]["request"].clone();
       let entry=&judgement["cases"][selected];
       params["hgOverride"]=entry["request"]["override"].clone();
       params["judgementOptions"]=entry["request"]["opts"].clone();
       params["jiNianOptions"]=entry["request"]["jiOpts"].clone();
       let rpc=crate::chart_rpc("shusuan/heluo-judgement",
          Some(json!({"params":params}))).unwrap_or_else(|e|panic!("case {selected} RPC failure: {e}"));
       assert_eq!(rpc["ResultCode"],0);
       assert_eq!(rpc["Result"]["judgement"],entry["expected"],"RPC source case {selected}");
       assert_eq!(rpc["Result"]["completeShusuanReportAvailable"],false);
    }
    let denied=crate::chart_rpc("shusuan/heluo-judgement",
       Some(json!({"params":{"fourPillars":{}}})));
    assert!(denied.is_err(),"Must not fabricate missing chart parameters");
 }
 #[test]
 fn source_override_and_lunar_judgement_boundaries(){
    let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-judgement-original-oracle.json")).unwrap();
    let case=&gold["cases"][0];
    let mut input=case["request"].clone();
    input["segments"]=json!([case["expected"]["segments"][0]["lines"]]);
    let current=calculate(&input).unwrap();
    assert_eq!(current["judge"]["huagong"]["guas"],json!(["震"]));
    input["override"]=json!({"hg":[],"fh":[]});
    let changed=calculate(&input).unwrap();
    assert_eq!(changed["judge"]["huagong"]["guas"],json!([]));
    assert_eq!(changed["judge"]["fanhua"]["guas"],json!([]));
    assert_ne!(current["judge"]["huagong"],changed["judge"]["huagong"]);
    input["chart"]["xian"]["lines"]=json!([1,2,0,0,0,1]);
    assert!(calculate(&input).is_err());
 } #[test]
 fn source_480_original_judgement_cases_every_field(){
     let oracle:Value=serde_json::from_str(include_str!("../test-data/shusuan-heluo-judgement-original-oracle.json"))
         .expect("Real original heluoLocal.js golden results");
     let cases=oracle["cases"].as_array().unwrap();
     assert_eq!(cases.len(),480);
     for (i,c) in cases.iter().enumerate(){
         let mut request=c["request"].clone();
         request["segments"]=json!(c["expected"]["segments"].as_array().unwrap().iter()
           .map(|seg|seg["lines"].clone()).collect::<Vec<_>>());
         let got=calculate(&request).unwrap_or_else(|e|panic!("case {i}: {e}"));
         if got!=c["expected"]{
            fn first(a:&Value,b:&Value,path:&str)->Option<String>{
               if a==b{return None;}
               if let (Some(x),Some(y))=(a.as_object(),b.as_object()){
                 for k in x.keys().chain(y.keys()){
                    let p=format!("{path}.{k}");
                    if let Some(t)=first(x.get(k).unwrap_or(&Value::Null),y.get(k).unwrap_or(&Value::Null),&p){return Some(t);}
                 }
               }else if let (Some(x),Some(y))=(a.as_array(),b.as_array()){
                 for j in 0..x.len().max(y.len()){
                    let p=format!("{path}[{j}]");
                    if let Some(t)=first(x.get(j).unwrap_or(&Value::Null),y.get(j).unwrap_or(&Value::Null),&p){return Some(t);}
                 }
               }
               Some(format!("{path}: got={a} expected={b}"))
            }
            panic!("Actual 星阙 source case {i} mismatch: {}",first(&got,&c["expected"],"").unwrap());
         }
     }
 }
}