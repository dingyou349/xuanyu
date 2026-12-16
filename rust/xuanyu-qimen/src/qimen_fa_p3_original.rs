//! 原版星阙荀爽法奇门 P3 五个完整导出函数：用神、财富、事业、婚恋、全链总入口。
//! 金标独立运行未经修改的 Windows JS 源码；常量及原文来自原始 JS 而非 Rust 输出。
use serde_json::{json, Value};
use std::sync::OnceLock;
static SOURCE: OnceLock<Value> = OnceLock::new();
fn d() -> &'static Value {
    SOURCE.get_or_init(||serde_json::from_str(include_str!("../test-data/qimen-fa-p3-original-windows-tables.json")).unwrap()).get("data").unwrap()
}
fn primary() -> &'static Value {
    static BASE: OnceLock<Value> = OnceLock::new();
    BASE.get_or_init(||serde_json::from_str(include_str!("../test-data/qimen-fa-p1-original-windows-tables.json")).unwrap()).get("data").unwrap()
}
fn s(v:&Value)->&str {v.as_str().unwrap_or("")}
fn n(v:&Value)->i64 {v.as_i64().or_else(||s(v).parse().ok()).unwrap_or(0)}
fn get(v:&Value,k:&str)->Value {v.get(k).cloned().unwrap_or(Value::Null)}
fn fchar(v:&Value,offset:usize)->String {s(v).chars().nth(offset).map(|c|c.to_string()).unwrap_or_default()}
fn from_map(map:&Value,key:&str)->String {s(&get(map,key)).to_string()}
fn luoshu(p:i64)->String {let v=get(&primary()["LUOSHU_NUM"],&gname(p));if v.is_number(){v.to_string()}else{s(&v).to_string()}}
fn gname(p:i64)->String {
    if p==0 {return "—".into();}
    let name=from_map(&primary()["POS_GUA"],&p.to_string());
    if name.is_empty(){p.to_string()}else{name}
}
fn direction(p:i64)->String {from_map(&primary()["POS_DIRECTION"],&p.to_string())}
fn ix(p:&Value)->Value {p1("readCells",p,&Value::Null)}
fn p1(method:&str,p:&Value,ctx:&Value)->Value {
    let args=if method=="computeProtect"{json!([p,ctx])}else{json!([p])};
    crate::qimen_fa_p1_original::compute(&json!({"family":"calc","method":method,"args":args}))
        .expect("previously independently validated P1/P2 algorithm")
}
fn has(xs:&Value,num:i64)->bool {xs.as_array().map(|a|a.iter().any(|e|n(e)==num)).unwrap_or(false)}
fn hazards(p:&Value,ix:&Value,pn:i64)->Vec<String> {
    let mut h=Vec::new();
    if has(&p["jiXingPalaces"],pn){h.push("击刑".into())}
    if has(&p["ruMuPalaces"],pn){h.push("入墓".into())}
    let c=&ix["byPalace"][pn.to_string()];
    if c["tianGan"]=="庚"{h.push("庚".into())}
    if ["虎","白虎","勾"].contains(&s(&c["god"])){h.push("白虎".into())}
    if has(&p["menPo"]["palaces"],pn){h.push("门迫".into())}
    if has(&p["kongWangPalaces"],pn){h.push("空亡".into())}
    h
}
fn palace_info(p:&Value,ix:&Value,pn:i64)->Value {
    let hz=if pn!=0 {hazards(p,ix,pn)} else{vec![]};
    json!({"palaceNum":pn,"palaceName":gname(pn),"direction":if pn!=0{direction(pn)}else{String::new()},
      "hazards":hz,"ok":pn>0&&hz.is_empty()})
}
fn attach(base:&Value,other:&Value)->Value {
    let mut map=base.as_object().cloned().unwrap_or_default();
    if let Some(m)=other.as_object(){for (k,v) in m {map.insert(k.clone(),v.clone());}}
    Value::Object(map)
}
fn locate(p:&Value,ix:&Value,symbol:&str,field:&str)->Value {
    let pn=if field=="byTianGan" && symbol=="甲"{n(&ix["zhiFuPalace"])}
       else{n(&get(&ix[field],symbol))};
    attach(&json!({"symbol":symbol}),&palace_info(p,ix,pn))
}
fn item(p:&Value,ix:&Value,template:&Value,symbol:&str,field:&str)->Value {
    attach(template,&locate(p,ix,symbol,field))
}
fn pinfo_item(p:&Value,ix:&Value,template:&Value,pn:i64)->Value {
    attach(template,&palace_info(p,ix,pn))
}
fn roles(p:&Value,ctx:&Value)->(bool,&'static str,&'static str) {
    let cat=if !s(&ctx["chartCategory"]).is_empty(){s(&ctx["chartCategory"])}
      else if !s(&p["options"]["chartCategory"]).is_empty(){s(&p["options"]["chartCategory"])}
      else{"shi"};
    if cat=="ming"{(true,"内心","外在")}else{(false,"实质","表象")}
}
fn yongshen(p:&Value,ctx:&Value)->Value {
    if p.is_null(){return Value::Null}
    let ix=ix(p);let gz=&p["ganzhi"];
    let day=fchar(&gz["day"],0);let time=fchar(&gz["time"],0);
    let month=fchar(&gz["month"],0);let year=fchar(&gz["year"],0);
    let he=from_map(&primary()["WU_HE_MAP"],&day);
    let (isming,day_role,time_role)=roles(p,ctx);
    let dayloc=locate(p,&ix,&day,"byTianGan");
    let time_loc=locate(p,&ix,&time,"byTianGan");
    let ganhe=if he.is_empty(){Value::Null}else{attach(&json!({"heOf":day}),&locate(p,&ix,&he,"byTianGan"))};
    let liuqin=[
      ("年干·父母长辈",&year),("月干·兄弟同辈",&month),
      ("日干·自己",&day),("时干·子女晚辈",&time)
    ].iter().map(|(rel,gan)|attach(&json!({"rel":rel}),&locate(p,&ix,gan,"byTianGan"))).collect::<Vec<_>>();
    let yin_yang=from_map(&d()["constants"]["GAN_YINYANG"],&day);
    let suffix=if n(&dayloc["palaceNum"])>0 {format!("{}宫",luoshu(n(&dayloc["palaceNum"])))}else{String::new()};
    let caption=format!("用神＝日干「{}」（{}·{}），落 {}{}；时干为平台（{}）。",
        day,yin_yang,day_role,s(&dayloc["palaceName"]),suffix,if isming{"此人外在"}else{"事之表象"});
    json!({"isMing":isming,"dayRole":day_role,"timeRole":time_role,
      "dayGan":dayloc,"timeGan":time_loc,"ganHe":ganhe,
      "zhiFu":palace_info(p,&ix,n(&ix["zhiFuPalace"])),
      "zhiShi":palace_info(p,&ix,n(&ix["zhiShiPalace"])),
      "liuQin":liuqin,"yongShenText":caption})
}
fn wealth(p:&Value)->Value {
    if p.is_null(){return Value::Null}
    let ix=ix(p);let gz=&p["ganzhi"];let base=&d()["templates"]["wealth"];
    let day=fchar(&gz["day"],0);let year=fchar(&gz["year"],0);let time=fchar(&gz["time"],0);
    let month=fchar(&gz["month"],1);
    let yue=from_map(&d()["constants"]["ZHI_WUXING"],&month);
    let yong=from_map(&d()["constants"]["GAN_WUXING"],&day);
    let mut rel="";
    if !yue.is_empty() && !yong.is_empty() {
        if from_map(&d()["constants"]["WX_SHENG"],&yue)==yong {rel="月令生用神：扩张＋量大";}
        else if yue==yong {rel="月令同用神：稳健＋量大";}
        else if from_map(&d()["constants"]["WX_KE"],&yong)==yue {rel="用神克月令：努力＋量小";}
        else if from_map(&d()["constants"]["WX_SHENG"],&yong)==yue {rel="用神生月令：损耗＋量小";}
        else if from_map(&d()["constants"]["WX_KE"],&yue)==yong {rel="月令克用神：大亏＋量小";}
    }
    let choices=[("日干财",&day),("生年财",&year)];
    let mut gan_cai=Vec::new();
    for (label,gan) in choices {
        if let Some(group)=d()["constants"]["GAN_KE"][gan].as_array(){
            for g in group {gan_cai.push(attach(&json!({"src":label}),&locate(p,&ix,s(g),"byTianGan")));}
        }
    }
    let rows=&base["items"];
    let items=vec![
      item(p,&ix,&rows[0],"戊","byTianGan"),
      item(p,&ix,&rows[1],"生","byDoor"),
      item(p,&ix,&rows[2],"合","byGod"),
      item(p,&ix,&rows[3],&time,"byTianGan")
    ];
    json!({"items":items,"month":{"zhi":month,"wuxing":yue,"relation":rel},
      "ganCai":gan_cai,"industryHint":base["industryHint"]})
}
fn career(p:&Value)->Value {
    if p.is_null(){return Value::Null}
    let ix=ix(p);let gz=&p["ganzhi"];let base=&d()["templates"]["career"];let rows=&base["items"];
    let geng=n(&get(&ix["byTianGan"],"庚"));let hu=n(&get(&ix["byGod"],"虎"));
    let same=geng>0 && hu>0 && geng==hu;
    let note=if same{"庚＋白虎同宫，强敌压力"}else{"庚与白虎（压力/敌人）"};
    let items=vec![
      item(p,&ix,&rows[0],"开","byDoor"),
      item(p,&ix,&rows[1],"景","byDoor"),
      item(p,&ix,&rows[2],"玄","byGod"),
      pinfo_item(p,&ix,&attach(&rows[3],&json!({"note":note})),if same{geng}else{if geng>0{geng}else{hu}})
    ];
    let fu=vec![
      pinfo_item(p,&ix,&base["fuShi"][0],n(&ix["zhiFuPalace"])),
      pinfo_item(p,&ix,&base["fuShi"][1],n(&ix["zhiShiPalace"]))
    ];
    let cols=[("年干·大老板","year"),("月干·同事","month"),("时干·下属","time")];
    let zhu=cols.iter().map(|(rel,key)|attach(&json!({"rel":rel}),&locate(p,&ix,&fchar(&gz[key],0),"byTianGan"))).collect::<Vec<_>>();
    json!({"items":items,"fuShi":fu,"zhuGan":zhu,"industryHint":base["industryHint"]})
}
fn romance(p:&Value)->Value {
    if p.is_null(){return Value::Null}
    let ix=ix(p);let day=fchar(&p["ganzhi"]["day"],0);
    let he=from_map(&primary()["WU_HE_MAP"],&day);
    let pan_type=p1("computePanType",p,&Value::Null);
    let mu=from_map(&d()["constants"]["MUYU_ZHI"],&day);
    let mu_p=n(&get(&d()["constants"]["BRANCH_POS"],&mu));
    let day_p=if day=="甲"{n(&ix["zhiFuPalace"])}else{n(&get(&ix["byTianGan"],&day))};
    let he_p=if he=="甲"{n(&ix["zhiFuPalace"])}else{n(&get(&ix["byTianGan"],&he))};
    let he_god_p=n(&get(&ix["byGod"],"合"));
    let mut trouble=Vec::<&str>::new();
    if pan_type["type"]=="伏吟"{trouble.push("伏吟局：孤独执着、舔狗纯爱，难逢变通。");}
    if pan_type["type"]=="反吟"{trouble.push("反吟局：反复折腾、朝三暮四，难长久。");}
    if day_p>0 && has(&p["kongWangPalaces"],day_p){trouble.push("日干空亡：自身不现实、错失机会。");}
    if he_p>0 && has(&p["kongWangPalaces"],he_p){trouble.push("干合空亡：意中人一直不出现。");}
    if he_god_p>0 && has(&p["kongWangPalaces"],he_god_p){trouble.push("六合空亡：互有意却无交往机会。");}
    let gen=hazards(p,&ix,7);let kun=hazards(p,&ix,3);
    if gen.iter().chain(kun.iter()).any(|x| x=="击刑"||x=="门迫"){trouble.push("艮坤刑迫：家庭/情感多变故、伤害大。");}
    let base=&d()["templates"]["romance"];
    let zheng=vec![
      attach(&attach(&base["zhengYuan"][0],&json!({"symbol":he})),&palace_info(p,&ix,he_p)),
      attach(&attach(&base["zhengYuan"][1],&json!({"symbol":"合"})),&palace_info(p,&ix,he_god_p))
    ];
    let san=["乙","丙","丁"].iter().map(|gan|attach(&json!({"gan":gan}),&locate(p,&ix,gan,"byTianGan"))).collect::<Vec<_>>();
    json!({"zhengYuan":zheng,"taoHua":{"sanQi":san,"muYu":{"zhi":mu,"palaceNum":mu_p,
      "palaceName":gname(mu_p),"direction":if mu_p>0{direction(mu_p)}else{String::new()}}},
      "zhanTaoHua":base["zhanTaoHua"],"trouble":trouble})
}
pub fn full(p:&Value,ctx:&Value)->Value {
    if p.is_null(){return Value::Null}
    json!({"dangers":p1("computeDangers",p,ctx),"wuHe":p1("computeWuHe",p,ctx),
      "panType":p1("computePanType",p,ctx),"jieHua":p1("buildJieHua",p,ctx),
      "protect":p1("computeProtect",p,ctx),"yongShen":yongshen(p,ctx),
      "wealth":wealth(p),"career":career(p),"romance":romance(p),
      "guGua":p1("computeGuGua",p,ctx),"ctx":ctx})
}
pub fn compute(method:&str,p:&Value,ctx:&Value)->Result<Value,String>{
    Ok(match method {
      "computeYongShen"=>yongshen(p,ctx),
      "computeWealth"=>wealth(p),
      "computeCareer"=>career(p),
      "computeRomance"=>romance(p),
      "buildFaQimenAnalysis"=>full(p,ctx),
      _=>return Err(format!("unknown Fa P3 original source function {method}"))
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn independent_unmodified_windows_fa_p3_all_five_original_exports() {
        let original:Value=serde_json::from_str(include_str!("../test-data/qimen-fa-p3-original-windows-oracle.json")).unwrap();
        assert_eq!(original["cases"].as_array().unwrap().len(),5740);
        let mut funcs=std::collections::HashSet::new();
        for (i,row) in original["cases"].as_array().unwrap().iter().enumerate(){
            let method=s(&row["method"]);funcs.insert(method.to_owned());
            let args=row["args"].as_array().unwrap();
            let actual=compute(method,args.first().unwrap_or(&Value::Null),args.get(1).unwrap_or(&Value::Null)).unwrap();
            assert_eq!(actual,row["expected"],"unmodified Windows P3 case #{} {}",i,method);
        }
        assert_eq!(funcs.len(),5);
    }
    #[test]
    fn fail_closed_and_rpc_p3_full_analysis() {
        assert!(compute("unrecognized",&Value::Null,&Value::Null).is_err());
        let original:Value=serde_json::from_str(include_str!("../test-data/qimen-fa-p3-original-windows-oracle.json")).unwrap();
        let row=&original["cases"][8];
        let req=json!({"family":"calc","method":"buildFaQimenAnalysis","args":row["args"]});
        let res=crate::test_shim::universal_backend_rpc("dunjia/fa-p1-original-native".into(),Some(req.clone())).unwrap();
        assert_eq!(res["ResultCode"],0);
        assert_eq!(res["Result"],row["expected"]);
        assert_eq!(res["fullQimenModuleAvailable"],false);
    }
}