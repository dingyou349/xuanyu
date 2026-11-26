//! 神数正传·邵子流派 original 星阙 complete native natal subchain:
//! five foundations -> 六爻装卦 -> 性情/祖业/财运/职业.
//! This is not the whole nine-technique service or 寿命/岁运 report.
use serde_json::{json,Value};
use std::sync::OnceLock;

fn source()->&'static Value{
    static DATA:OnceLock<Value>=OnceLock::new();
    DATA.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-shaozi-natal-static-source.json"))
        .expect("The actual original 星阙 Shaozi tables and 64 hexagrams"))
}
fn foundations()->&'static Value{
    static DATA:OnceLock<Value>=OnceLock::new();
    DATA.get_or_init(||serde_json::from_str(include_str!("../test-data/shusuan-shaozi-foundations-source-data.json"))
        .expect("The actual original 星阙 Shaozi foundations"))
}
fn number(table:&Value,k:&str)->Option<i64>{table.get(k)?.as_i64()}
fn string<'a>(table:&'a Value,k:&str)->Option<&'a str>{table.get(k)?.as_str()}
fn field<'a>(row:&'a Value,k:&str)->&'a str{row.get(k).and_then(Value::as_str).unwrap_or("")}
#[allow(dead_code)]
fn nested_number(table:&Value,k:&str)->Option<i64>{table.get(k)?.as_i64()}
fn add_optional_number(obj:&mut Value,field_name:&str,source_val:Option<i64>,dependent_present:bool){
    if source_val.is_some() || !dependent_present {obj[field_name]=json!(source_val);}
}
fn key(lines:&Value)->Result<String,String>{
    let a=lines.as_array().ok_or("邵子神数六爻线数组缺失")?;
    if a.len()!=6{return Err("邵子神数六爻线必须为六位".into());}
    let mut bits=String::with_capacity(6);
    for v in a{
        bits.push(match v.as_i64(){Some(0)=>'0',Some(1)=>'1',_=>return Err("邵子神数六爻仅限0/1".into())});
    }
    Ok(bits)
}
fn source_gua(lines:&Value)->Result<Value,String>{
    let bits=key(lines)?;
    source()["staticGua"].get(&bits).and_then(|v|v.get("gua")).cloned()
       .ok_or_else(||format!("星阙原版六十四卦表未命中 {bits}"))
}
fn dress(lines:&Value,dong:i64)->Result<Value,String>{
    let bits=key(lines)?;
    let meta=source()["staticGua"].get(&bits).ok_or("缺少原始卦宫属性")?;
    let gua=meta["gua"].clone();
    let names=gua["yaoname"].as_array().ok_or("缺少原始爻名表")?;
    let palace=meta["palaceType"].clone();
    let gzs=foundations()["najiaByBits"][&bits].as_array().ok_or("缺少原始纳甲表")?;
    if names.len()!=6||gzs.len()!=6{return Err("原版六爻表长度无效".into());}
    let gua_shen=&meta["guaShen"];
    let holders=gua_shen["holders"].as_array().ok_or("缺少原始卦身表")?;
    let fushen=meta["fushen"].as_array().ok_or("缺少原始伏神表")?;
    let mut yaos=Vec::with_capacity(6);
    for i in 0..6 {
        let name=names[i].as_str().ok_or("原版爻名无效")?;
        let glyphs:Vec<char>=name.chars().collect();
        if glyphs.len()<4{return Err("原版爻名字段损坏".into());}
        let shi=if glyphs.len()>4 {glyphs[4].to_string()} else {
            let pos=(i+1) as i64;
            if palace["shi"].as_i64()==Some(pos){"世".into()}
            else if palace["ying"].as_i64()==Some(pos){"应".into()}
            else {"".into()}
        };
        let is_shen=holders.iter().any(|h|h.as_i64()==Some((i+1) as i64));
        let yao=json!({
           "pos":i+1,
           "yin":gua["value"][i]==0,
           "moving":dong==(i+1) as i64,
           "zhi":glyphs[0].to_string(),"wuxing":glyphs[1].to_string(),
           "liuqin":glyphs[2..4].iter().collect::<String>(),
           "shiYing":shi,"wangShuai":"","dayRel":null,
           "yuePo":false,"xunKong":false,"changsheng":"",
           "ruMu":false,"isShen":is_shen,
           "fushen":fushen[i],
           "voidKind":"","gz":gzs[i],
        });
        yaos.push(yao);
    }
    Ok(json!({"gua":gua,"yaos":yaos,"palaceType":palace,"palace":gua["house"]["name"]}))
}
fn pick_yao<'a>(yaos:&'a[Value],liuqins:&[&str])->Option<&'a Value>{
    let mut candidates=yaos.iter().filter(|y|liuqins.contains(&field(y,"liuqin"))).collect::<Vec<_>>();
    if candidates.len()<2 {return candidates.first().copied();}
    let shi=yaos.iter().find(|y|field(y,"shiYing")=="世");
    if let Some(shi)=shi{
       let at=shi["pos"].as_i64()?;
       candidates.sort_by_key(|y|(y["pos"].as_i64().unwrap_or(0)-at).abs());
       candidates.first().copied()
    }else {candidates.last().copied()}
}
fn rem12(v:i64)->i64{let r=v%12;if r==0{12}else{r}}
fn gua_and_sound_numbers(obj:&mut Value,gua:Option<&str>,sound:Option<&str>){
   let table=&source()["tables"];
   let gn=gua.and_then(|g|number(&table["gua64Num"],g));
   let qn=sound.and_then(|s|number(&table["qi96Num"],s));
   add_optional_number(obj,"guaNum",gn,gua.is_some());
   add_optional_number(obj,"qiNum",qn,sound.is_some());
   obj["num"]=json!(gn.zip(qn).map(|(a,b)|a+b));
}
fn sexing(d:&Value,ren:i64,dong:i64)->Value{
    let Some(yaos)=d["yaos"].as_array()else{return Value::Null;};
    let Some(shi)=yaos.iter().find(|y|field(y,"shiYing")=="世")else{return Value::Null;};
    let Some(ben)=number(&source()["tables"]["wuxingBen"],field(shi,"wuxing"))else{return Value::Null;};
    let sum=ben+ren;
    let rem=rem12(sum);
    let name=["初爻","二爻","三爻","四爻","五爻","六爻"].get(dong as usize-1).copied().unwrap_or("");
    let tbl=&source()["tables"]["xingqingSound"];
    let sound=string(&tbl[rem.to_string()],name);
    let gua=string(&tbl["所屬卦位"],name);
    let mut o=json!({"shiYao":shi,"ben":ben,"sum":sum,"rem":rem,"yaoName":name,
       "sound":sound,"gua":gua});
    gua_and_sound_numbers(&mut o,gua,sound);
    o
}
fn zhuye(d:&Value,ren:i64,month_zhi:&str)->Value{
    let Some(yaos)=d["yaos"].as_array()else{return Value::Null;};
    let Some(fu)=pick_yao(yaos,&["父母"])else{return Value::Null;};
    let Some(sheng)=number(&source()["tables"]["wuxingSheng"],field(fu,"wuxing"))else{return Value::Null;};
    let sum=sheng+ren;let rem=rem12(sum);
    let table=&source()["tables"];
    let gua=string(&table["zuyeGua"][rem.to_string()],field(fu,"wuxing"));
    let sound=gua.and_then(|g|string(&table["zuyeSound"][g],month_zhi));
    let mut o=json!({"fuYao":fu,"sheng":sheng,"sum":sum,"rem":rem,"gua":gua});
    // StarQue source assigns undefined (omitted in JSON) for a missing sound when a gua exists.
    if sound.is_some()||gua.is_none(){o["sound"]=json!(sound);}
    gua_and_sound_numbers(&mut o,gua,sound);
    o
}
fn taixuan(gz:&str,ren:i64)->Option<Value>{
    let glyphs:Vec<char>=gz.chars().collect();
    if glyphs.len()!=2{return None;}
    fn peishu(c:char)->Option<i64>{
        match c{
          '甲'|'己'|'子'|'午'=>Some(9),
          '乙'|'庚'|'丑'|'未'=>Some(8),
          '丙'|'辛'|'寅'|'申'=>Some(7),
          '丁'|'壬'|'卯'|'酉'=>Some(6),
          '戊'|'癸'|'辰'|'戌'=>Some(5),
          '巳'|'亥'=>Some(4),_=>None,
        }
    }
    let t=peishu(glyphs[0])?+peishu(glyphs[1])?;
    let sum=t+ren;
    let quotient=sum/81;
    let remainder=if sum%81==0{81}else{sum%81};
    let shou=source()["tables"]["taixuanYuJing"].get(remainder.to_string())
        .cloned().unwrap_or(Value::Null);
    let yao_idx=if quotient%9==0{9}else{quotient%9};
    let guizang=shou["yao"][(yao_idx-1) as usize].as_i64();
    Some(json!({"peishu":t,"sum":sum,"quotient":quotient,"rem":remainder,
      "shou":shou,"yaoIdx":yao_idx,"guizang":guizang}))
}
fn caiyun(d:&Value,ren:i64)->Value{
   let Some(yaos)=d["yaos"].as_array()else{return Value::Null;};
   let Some(cai)=pick_yao(yaos,&["妻財","妻财"])else{return Value::Null;};
   let Some(mut p)=taixuan(field(cai,"gz"),ren)else{return Value::Null;};
   let table=&source()["tables"];
   let n=p["guizang"].as_i64();
   let gua=n.and_then(|v|string(&table["caiyunGua"],&v.to_string()));
   let guizang_name=n.and_then(|v|match v{
      1=>Some("坤"),2=>Some("巽"),3=>Some("離"),4=>Some("兌"),
      5=>Some("中宮"),6=>Some("艮"),7=>Some("坎"),8=>Some("震"),9=>Some("乾"),_=>None,
   });
   let sound=gua.and_then(|g|guizang_name.and_then(|n|string(&table["caiyunSound"][g][n],field(cai,"wuxing"))));
   p["caiYao"]=cai.clone();
   p["gua"]=json!(gua);p["guizangGua"]=json!(guizang_name);p["sound"]=json!(sound);
   gua_and_sound_numbers(&mut p,gua,sound);
   p
}
fn zhiye(d:&Value,ren:i64)->Value{
   let Some(yaos)=d["yaos"].as_array()else{return Value::Null;};
   let Some(guan)=pick_yao(yaos,&["官鬼"])else{return Value::Null;};
   let Some(mut p)=taixuan(field(guan,"gz"),ren)else{return Value::Null;};
   let table=&source()["tables"];
   let gua=p["guizang"].as_i64().and_then(|v|string(&table["zhiyeGua"],&v.to_string()));
   let pos_name=if guan["pos"].as_i64().unwrap_or(0)<=2{"下爻"}
      else if guan["pos"].as_i64().unwrap_or(0)<=4{"中爻"}else{"上爻"};
   let sound=string(&table["zhiyeSound"][pos_name],field(guan,"zhi"));
   p["guanYao"]=guan.clone();p["gua"]=json!(gua);
   p["posName"]=json!(pos_name);p["sound"]=json!(sound);
   gua_and_sound_numbers(&mut p,gua,sound);
   p
}
/// Native, source-exact original calcShaozi 本命 4 categories.
pub fn calculate(input:&Value)->Result<Value,String>{
   let basis=crate::shusuan_shaozi_foundations::calculate(input)?;
   let mut xt=basis["xianTian"].clone();
   let mut result=json!({"school":"shaozi","input":input,
     "xianTian":null,"tianMing":basis["tianMing"],"diMing":basis["diMing"],
     "renMing":basis["renMing"]});
   xt["gua"]=source_gua(&xt["lines"])?;
   result["xianTian"]=xt;
   let ren=basis["renMing"]["num"].as_i64();
   let Some(ren)=ren else{
      result["notes"]=json!(["人命数不可得（生辰查表未命中）"]);
      return Ok(result);
   };
   let mut ht=basis["houTian"].clone();
   if ht.is_null(){
      result["notes"]=json!(["后天命卦不可得（三命数未全，多因父母年龄未录或非正数）"]);
      return Ok(result);
   }
   let dong=ht["dongYao"].as_i64().ok_or("后天动爻缺失")?;
   let d=dress(&ht["lines"],dong)?;
   ht["gua"]=d["gua"].clone();
   ht["bianGua"]=source_gua(&ht["bianLines"])?;
   let pillars=input["pillars"].as_array().ok_or("缺少四柱")?;
   let month_zhi=pillars[1].as_str().and_then(|p|p.chars().nth(1)).ok_or("月柱缺支")?.to_string();
   result["houTian"]=ht;
   result["dress"]=d.clone();
   result["benming"]=json!({
     "性情":sexing(&d,ren,dong),
     "祖业":zhuye(&d,ren,&month_zhi),
     "财运":caiyun(&d,ren),
     "职业":zhiye(&d,ren),
   });
   result["notes"]=json!([]);
   Ok(result)
}
/// Literal original verses for computed numbers, separate from source calcShaozi
/// structure so full source comparison stays exact.
pub fn verse_details(reading:&Value)->Value{
    let verses=&source()["verses"];
    let mut result=serde_json::Map::new();
    for category in ["性情","祖业","财运","职业"]{
        let number=reading["benming"][category]["num"].as_i64();
        let value=number.and_then(|n|string(verses,&n.to_string()));
        result.insert(category.into(),json!({"num":number,"text":value}));
    }
    Value::Object(result)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn all_1201_original_shaozi_natal_calcs_match_each_field(){
       let gold:Value=serde_json::from_str(include_str!("../test-data/shusuan-shaozi-natal-original-oracle.json"))
          .expect("Real StarQue source golden JSON");
       let cases=gold["cases"].as_array().expect("cases");
       assert_eq!(cases.len(),1201);
       let mut full=0;let mut half=0;
       for (i,c) in cases.iter().enumerate(){
          let actual=calculate(&c["request"]).unwrap_or_else(|e|panic!("case {i} failed: {e}"));
          assert_eq!(actual,c["expected"],"Original 星阙 calcShaozi case {i}");
          if actual.get("benming").is_some(){full+=1}else{half+=1;}
       }
       assert_eq!((full,half),(1101,100));
    }
    #[test]
    fn all_64_guas_six_moving_lines_match_original_dress(){
       let gold:Value=serde_json::from_str(
          include_str!("../test-data/shusuan-shaozi-natal-original-oracle.json"))
          .expect("Original real dress output cases");
       let cases=gold["dressCases"].as_array().expect("The original dress cases");
       assert_eq!(cases.len(),384);
       for (i,c) in cases.iter().enumerate(){
           let d=dress(&c["lines"],c["moving"].as_i64().unwrap())
              .unwrap_or_else(|e|panic!("source dress case {i}: {e}"));
           assert_eq!(d,c["expected"],"Full exact original dress output {i}");
       }
       assert_eq!(source()["verses"].as_object().unwrap().len(),6144);
    }
    #[test]
    fn rpc_returns_original_full_natal_but_not_unported_longevity_and_annual(){
       let request=json!({"pillars":["癸巳","戊午","乙巳","辛巳"],
           "gender":"男","fatherAge":27,"motherAge":26,
           "lunarMonth":5,"lunarDay":13,"isLeapMonth":false});
       let res=crate::chart_rpc("shusuan/zhengchuan-shaozi-natal",Some(json!({"params":request})))
          .expect("Real Rust natal endpoint");
       assert_eq!(res["ResultCode"],0);
       assert_eq!(res["Result"]["reading"]["benming"]["职业"]["num"],10378);
       assert_eq!(res["Result"]["reading"]["dress"]["yaos"][4]["shiYing"],"世");
       assert!(res["Result"]["verses"]["财运"]["text"].as_str().is_some());
       assert_eq!(res["Result"]["completeShusuanReportAvailable"],false);
       assert!(crate::chart_rpc("shusuan/zhengchuan-shaozi-natal",
          Some(json!({"params":{"pillars":[]}}))).is_err());
    }    #[test]
    fn source_natal_classic_verdict_and_verse_texts(){
       let example=json!({"pillars":["癸巳","戊午","乙巳","辛巳"],"gender":"男",
          "fatherAge":27,"motherAge":26,"lunarMonth":5,"lunarDay":13,"isLeapMonth":false});
       let r=calculate(&example).unwrap();
       assert_eq!(r["xianTian"]["gua"]["name"],"天风姤");
       assert_eq!(r["houTian"]["gua"]["name"],"火雷噬嗑");
       assert_eq!(r["benming"]["性情"]["num"],4323);
       assert_eq!(r["benming"]["祖业"]["num"],7872);
       assert_eq!(r["benming"]["财运"]["num"],8178);
       assert_eq!(r["benming"]["职业"]["num"],10378);
       let verses=verse_details(&r);
       for category in ["性情","祖业","财运","职业"]{
         assert!(verses[category]["text"].as_str().is_some_and(|x|!x.is_empty()),
            "Missing original verse for {category}");
       }
    }
}