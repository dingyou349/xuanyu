//! Exact textual renderer of StarQue heluoLocal.js::buildSnapshotText.
//! Operates on already-computed native Rust charts, never invokes JS or golden fixtures.
use serde_json::{json,Value};
fn v<'a>(o:&'a Value,k:&str)->&'a str{o.get(k).and_then(Value::as_str).unwrap_or("")}
fn n(o:&Value,k:&str)->i64{o.get(k).and_then(Value::as_i64).unwrap_or(0)}
fn yes(o:&Value,k:&str)->bool{o.get(k).and_then(Value::as_bool)==Some(true)}
fn strings(a:&Value)->Vec<String>{a.as_array().map(|v|v.iter().filter_map(Value::as_str).map(str::to_string).collect()).unwrap_or_default()}
fn joined(a:&Value,sep:&str)->String{strings(a).join(sep)}
fn js_or(s:&str)->&str{if s.is_empty(){"—"}else{s}}
fn yao_name(lines:&Value,pos:usize)->Result<String,String>{
    let arr=lines.as_array().ok_or("原版报告六爻数组不存在")?;
    if arr.len()!=6||!(1..=6).contains(&pos){return Err("原版报告爻位无效".into());}
    let yang=arr[pos-1].as_u64()==Some(1);
    let a=if yang{"九"}else{"六"};
    Ok(match pos{1=>format!("初{a}"),6=>format!("上{a}"),p=>format!("{a}{}",["初","二","三","四","五","上"][p-1])})
}
fn name_at(o:&Value)->Result<String,String>{yao_name(&o["lines"],o["pos"].as_u64().or_else(||o["yuan"].as_u64()).ok_or("原版爻位缺失")? as usize)}
fn sect(out:&mut Vec<String>,heading:&str){out.push(String::new());out.push(format!("[{heading}]"));}
fn state(g:&Value)->String{format!("{}{}",v(g,"gua"),if yes(g,"present"){"(有)"}else{"(无)"})}
fn season_fit(chart:&Value,season:&str)->String{
    let fit=|val:i64,(lo,hi):(i64,i64)|if val<lo{"偏低"}else if val>hi{"偏高"}else{"合"};
    let (t,d)=match season{"春"=>((25,35),(30,35)),"夏"=>((25,50),(0,30)),
       "秋"=>((0,25),(30,50)),"冬"=>((0,20),(35,60)),_=>return String::new()};
    format!("／{season}宜·天{}地{}",fit(n(chart,"tian"),t),fit(n(chart,"di"),d))
}
fn xiong_pair(a:&Value,b:&Value)->&'static str{
    let Some(x)=a.as_array()else{return ""};
    let Some(y)=b.as_array()else{return ""};
    if x.len()!=6||y.len()!=6||x==y{return "";}
    if x.iter().zip(y).all(|(u,v)|u.as_i64().unwrap_or(-1)+v.as_i64().unwrap_or(-1)==1){return "正對體";}
    if x.iter().zip(y.iter().rev()).all(|(u,v)|u==v){return "反對體";}
    ""
}
fn year_ganzhi(year:i64)->String{
   const GAN:[&str;10]=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
   const ZHI:[&str;12]=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
   format!("{}{}",GAN[(year-4).rem_euclid(10) as usize],ZHI[(year-4).rem_euclid(12) as usize])
}
fn ji_nian(birth_year:i64,offset:i64)->(i64,&'static str,i64,String){
   let cycle=(birth_year-1864).rem_euclid(180);
   (birth_year+offset,["上元","中元","下元"][(cycle/60) as usize],
      cycle/20+1,year_ganzhi(birth_year))
}
fn wang_shuai(name:&str,season:&str)->Value{
    // Use the existing source-precise Rust judgement kernel. Never approximate
    // Five Elements states in the report renderer.
    crate::shusuan_heluo_judgement::snapshot_wang_shuai(name,season)
}
pub fn build(chart:&Value,j:&Value,dy:&Value,extra:&Value)->Result<String,String>{
    let mut out=Vec::<String>::new();
    let opts=&extra["opts"];
    let det=&extra["detail"];
    let jg=&j["judge"];
    let having_jg=!jg.is_null();
    let x=&chart["xian"];let h=&chart["hou"];
    let season=extra["season"].as_str().filter(|x|!x.is_empty())
        .or_else(||det["monthZhi"].as_str().and_then(|z|match z{
            "寅"|"卯"|"辰"=>Some("春"),"巳"|"午"|"未"=>Some("夏"),
            "申"|"酉"|"戌"=>Some("秋"),"亥"|"子"|"丑"=>Some("冬"),_=>None
        })).unwrap_or("");
    out.push("[起命]".into());
    out.push(format!("天数{}→{}　地数{}→{}",n(chart,"tian"),v(chart,"tianGua"),n(chart,"di"),v(chart,"diGua")));
    out.push(format!("先天卦：{}　元堂 {}",v(x,"name"),name_at(x)?));
    out.push(format!("后天卦：{}　元堂 {}",v(h,"name"),name_at(h)?));
    for (gua,heading) in [(x,"先天卦·元堂爻辞"),(h,"后天卦·元堂爻辞")]{
        let all=crate::shusuan_heluo::gua_info(v(gua,"name"));
        let Some(info)=all else{return Err(format!("原始六十四卦未找到{}爻辞",v(gua,"name")));};
        let pos=n(gua,"yuan");
        let one=&info["yao"][pos.to_string()];
        if !one.is_null(){
            sect(&mut out,heading);
            out.push(format!("{}　元堂 {}",v(gua,"name"),
                yao_name(&gua["lines"],pos as usize)?));
            out.push(format!("摘要：{}",v(one,"detail")));
            out.push(format!("诗歌：{}",v(one,"shige")));
        }
    }
    if having_jg{
        sect(&mut out,"命运篇");
        out.push(format!("天元气 {}　地元气 {}",state(&jg["yuan"]["tian"]),state(&jg["yuan"]["di"])));
        let hg=&jg["huagong"];
        let present=joined(&hg["present"],"");
        out.push(format!("化工 {}{}　{}",joined(&hg["guas"],"/"),
            if present.is_empty(){"(无)".to_owned()}else{format!("(有:{present})")},
            if yes(jg,"xie"){"葉"}else{"不葉"}));
        out.push(format!("得势{}　得时{}　得体 {}",if yes(jg,"deSheng"){"有"}else{"无"},
            if yes(jg,"deTime"){"有"}else{"无"},state(&jg["deTi"])));
        out.push(format!("二数：天{}({}) 地{}({})",n(&jg["erShu"],"tian"),v(&jg["erShu"],"tianState"),
            n(&jg["erShu"],"di"),v(&jg["erShu"],"diState")));
        let tang=&jg["yuanTang"];
        out.push(format!("元堂：{}　{}　{}",if yes(tang,"dangWei"){"当位"}else{"不当位"},
            if yes(tang,"youYing"){"有应"}else{"无应"},
            if yes(tang,"heLi"){"顺气"}else{"逆气"}));
        if !jg["fanYuan"].is_null()&&!jg["fanhua"].is_null(){
            let fh=&jg["fanhua"];let names=joined(&fh["guas"],"/");let hit=joined(&fh["present"],"");
            out.push(format!("反天元 {}　反地元 {}　反化工 {}{}",
                state(&jg["fanYuan"]["tian"]),state(&jg["fanYuan"]["di"]),
                js_or(&names),if hit.is_empty(){"(无)".to_owned()}else{format!("(有:{hit})")}));
        }
        out.push(format!("顺逆：{}{}　众宗：{}",v(&j["shun"],"label"),
            season_fit(chart,season),js_or(j["zhong"].as_str().unwrap_or(""))));
    }
    if having_jg && det["fourPillars"].is_object() && det["monthZhi"].as_str().is_some(){
        let ex=&det["extras"];
        let cls=&j["classify"];let mg=&j["mingGe"];
        let pos=n(x,"yuan") as usize;
        let rank=match pos{5=>"上吉（五最尊）",2=>"次吉（二得中）",3|4=>"中平（三四）",1|6=>"下（初上位卑）",_=>"—"};
        let pair=xiong_pair(&x["lines"],&h["lines"]);
        let month=v(det,"monthZhi");
        sect(&mut out,"起卦详情");
        out.push(format!("簡斷：{}",js_or(v(ex,"jianDuan"))));
        out.push(format!("數理：天數 {}·{}　地數 {}·{}",n(chart,"tian"),v(&ex["shuLi"],"tian"),
            n(chart,"di"),v(&ex["shuLi"],"di")));
        let severity=joined(&cls["severity"],"·");
        out.push(format!("數名：{}{}",js_or(v(cls,"primary")),
            if severity.is_empty(){String::new()}else{format!("（{severity}）")}));
        out.push(format!("氣運：{}",js_or(v(ex,"sanhou"))));
        let xiaoxi=&ex["xiaoxi"];
        out.push(format!("值月消息卦：{}",if v(xiaoxi,"gua").is_empty(){"—".to_string()}
            else{format!("{}月建{}·{}",v(xiaoxi,"monthLabel"),month,v(xiaoxi,"gua"))}));
        out.push(format!("先後天八卦變化：{}",js_or(v(ex,"bianYi"))));
        let ben=joined(&ex["benWei"],"、");let nayin=v(det,"nayin");
        out.push(format!("五命：{}生人・{}{}",v(&det["fourPillars"],"year"),nayin,
            if ben.is_empty(){String::new()}else{format!("（{ben}）")}));
        out.push(format!("元堂爻位：{}·{}",name_at(&json!({"lines":x["lines"],"pos":pos}))?,rank));
        out.push(format!("命格：吉{}/12 {}　凶{}/12 {}",n(mg,"jiCount"),js_or(v(mg,"jiGe")),
            n(mg,"xiongCount"),js_or(v(mg,"xiongGe"))));
        out.push(format!("命局對體：{}",if pair.is_empty(){"—".to_owned()}
            else{format!("先後天{pair}（凶·防災咎）")}));
    }
    if let Some(segments)=dy["all"].as_array(){
        sect(&mut out,"大限·岁运");
        out.push("| 岁段 | 卦 | 爻 | 爻性 |".into());
        out.push("| --- | --- | --- | --- |".into());
        for s in segments{
            out.push(format!("| {}-{}岁 | {} | {} | {} |",n(s,"ageStart"),n(s,"ageEnd"),
                v(s,"gua"),name_at(s)?,if yes(s,"yang"){"阳9"}else{"阴6"}));
        }
        let birth=segments.first().and_then(|s|s["yearStart"].as_i64())
            .map(|y|y-n(&segments[0],"ageStart")+1).unwrap_or(0);
        let step2=opts["liunianStep2"].as_str().unwrap_or("ying");
        if !["ying","sequential"].contains(&step2){return Err("快照流年动爻法不是星阙原版参数".into());}
        let mut years=Vec::new();
        for seg in segments{
            years.extend(crate::shusuan_heluo::liunian(seg,birth,step2)?);
        }
        if !years.is_empty(){
            sect(&mut out,"流年·岁运");
            out.push("| 岁 | 年·干支 | 卦 | 爻 |".into());
            out.push("| --- | --- | --- | --- |".into());
            for row in &years{
                let yzz=if row["year"].as_i64().unwrap_or(0)!=0{
                    format!("{}·{}",n(row,"year"),v(row,"ganzhi"))
                }else{v(row,"ganzhi").to_owned()};
                out.push(format!("| {}岁 | {} | {} | {} |",n(row,"age"),yzz,
                    v(row,"gua"),name_at(row)?));
            }
        }
    }
    let by=dy["all"][0]["yearStart"].as_i64()
        .map(|y|y-n(&dy["all"][0],"ageStart")+1)
        .or_else(||extra["birthYear"].as_i64()).unwrap_or(0);
    let jn=if by>0{let offset=opts["huangdiOffset"].as_i64().unwrap_or(2697);
       let (y,yuan,yun,gz)=ji_nian(by,offset);
       Some((y,yuan.to_owned(),yun,gz))}else{None};
    let wx=if !season.is_empty(){Some((
       wang_shuai(v(x,"name"),season),wang_shuai(v(h,"name"),season)))}else{None};
    if jn.is_some()||having_jg||wx.is_some(){
        sect(&mut out,"断验");
        if let Some((year,yuan,yun,gz))=jn{
            out.push(format!("纪年：黄帝{year}年 · {yuan}{yun}运 · {gz}"));
        }
        if !season.is_empty(){out.push(format!("时令：{season}"));}
        if let Some((xw,hw))=wx{
            for (part,w) in [("先天卦气",xw),("后天卦气",hw)]{
                if !w.is_null(){
                    out.push(format!("{part}：内{}{} /外{}{}",v(&w["low"],"wuxing"),
                       v(&w["low"],"state"),v(&w["up"],"wuxing"),v(&w["up"],"state"))
                       .replace(" /外","/外"));
                }
            }
        }
        if having_jg{
            let sj=&j["shiJi"];
            let miss=sj["items"].as_array().ok_or("原版十吉项目缺失")?.iter()
               .filter(|v|v["ok"]==false).filter_map(|v|v["name"].as_str())
               .collect::<Vec<_>>().join("、");
            let hit=joined(&sj["hit"],"、");
            out.push(format!("十吉：{}/10{}{}",n(sj,"hitCount"),
                if hit.is_empty(){String::new()}else{format!(" 合[{hit}]")},
                if miss.is_empty(){String::new()}else{format!(" 缺[{miss}]")}));
        }
    }
    Ok(out.join("\n"))
}
