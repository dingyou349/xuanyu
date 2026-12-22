//! Authentic StarQue Lingqi 125-reading engine. Reference: LingqiJing.js,
//! lingqiCast.js. All text is public-domain source material, not demo fixtures.
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use xuanyu_core::cast_random::{new_entropy_seed, EntropyTape, LINGQI_ENTROPY_BYTES};
use std::sync::OnceLock;

fn corpus() -> &'static Vec<Value> {
    static ROWS: OnceLock<Vec<Value>> = OnceLock::new();
    ROWS.get_or_init(|| {
        serde_json::from_str(xuanyu_ephe::pack_str!(
            "taiyi-wangji",
            "lingqi_gua_source.json",
            "lingqi_gua_source.json"
        ))
        .expect("Authentic original 125 Lingqi entries must parse")
    })
}
fn count(value: &Value) -> Result<usize,String> {
    value.as_f64()
        .filter(|v| v.is_finite() && v.fract()==0.0 && (0.0..=4.0).contains(v))
        .map(|v| v as usize)
        .ok_or_else(||"Each Lingqi count must be an integer between 0 and 4".into())
}
fn explicit_counts(params: &Value) -> Result<Option<[usize;3]>,String> {
    let raw=&params["counts"];
    if let Some(v)=raw.as_array() {
        if v.len()!=3 {return Err("Lingqi counts need three layers".into());}
        return Ok(Some([count(&v[0])?,count(&v[1])?,count(&v[2])?]));
    }
    if raw.is_object() {
        let (a,b,c)=if raw.get("u").is_some() {
            (&raw["u"],&raw["m"],&raw["l"])
        }else{
            (&raw["up"],&raw["middle"],&raw["down"])
        };
        return Ok(Some([count(a)?,count(b)?,count(c)?]));
    }
    if !raw.is_null(){return Err("Lingqi counts must be an array or keyed object".into());}
    Ok(None)
}
fn explicit_faces(params:&Value)->Result<Option<[[bool;4];3]>,String>{
    let raw=&params["faces"];
    if raw.is_null(){return Ok(None);}
    let layers=raw.as_array().filter(|a|a.len()==3)
        .ok_or("Lingqi faces need exactly 3 layers")?;
    let mut faces=[[false;4];3];
    for (i,row) in layers.iter().enumerate(){
        let row=row.as_array().filter(|r|r.len()==4)
            .ok_or("Lingqi face layer needs exactly 4 coins")?;
        for (k,coin) in row.iter().enumerate(){
            faces[i][k]=coin.as_bool().ok_or("Lingqi coin faces must be booleans")?;
        }
    }
    Ok(Some(faces))
}
pub fn faces_from_counts(c:[usize;3])->[[bool;4];3] {
    std::array::from_fn(|i|std::array::from_fn(|j|j<c[i]))
}
// Original sha256(seed UTF8), first 8 hex digits as big endian u32;
// mulberry32 with exactly 12 draws, upper/middle/lower order.
pub fn cast_lingqi(seed:&str)->([usize;3],[[bool;4];3]){
    if let Some(mut tape) = EntropyTape::from_seed(seed) {
        let faces: [[bool; 4]; 3] = std::array::from_fn(|_| std::array::from_fn(|_| tape.bit()));
        return (faces.map(|layer| layer.into_iter().filter(|face| *face).count()), faces);
    }
    let hash=Sha256::digest(seed.as_bytes());
    let mut a=u32::from_be_bytes([hash[0],hash[1],hash[2],hash[3]]);
    let mut faces=[[false;4];3];
    let mut counts=[0usize;3];
    for layer in 0..3 {
        for coin in 0..4 {
            a=a.wrapping_add(0x6D2B79F5);
            let mut t=(a^(a>>15)).wrapping_mul(a|1);
            t^=t.wrapping_add((t^(t>>7)).wrapping_mul(t|61));
            let up=(t^(t>>14))<0x8000_0000;
            faces[layer][coin]=up;
            counts[layer]+=usize::from(up);
        }
    }
    (counts,faces)
}
pub fn san_cai_of(c:[usize;3])->Value{
    const XING:[&str;5]=["覆","少陽","少隂","太陽","老隂"];
    let layers:Vec<Value>=(0..3).map(|i|{
        let (key,label,role,realm)=(["up","mid","down"][i],["上","中","下"][i],
            ["君","臣","民"][i],["天","人","地"][i]);
        json!({"key":key,"label":label,"role":role,"realm":realm,
            "value":c[i],"xing":XING[c[i]]})
    }).collect();
    let relations:Vec<Value>=[(0,1,"上中"),(1,2,"中下"),(0,2,"上下")]
        .into_iter().map(|(a,b,between)|{
            let (kind,label,gloss)=match (c[a],c[b]){
                (1,2)|(2,1)=>(Some("ou"),"耦","得耦而悦"),
                (3,4)|(4,3)=>(Some("di"),"敵","得敵而争"),
                _=>(None,"",""),
            };
            json!({"between":between,"kind":kind,"label":label,"gloss":gloss})
        }).collect();
    let yang=c.iter().filter(|&&v|v==1||v==3).count();
    let yin=c.iter().filter(|&&v|v==2||v==4).count();
    let tendency=if yang>yin{"陽多者道同而助"}else if yin>yang{"隂盛者志異而乖"}else{""};
    json!({"layers":layers,"relations":relations,"yang":yang,"yin":yin,"tendency":tendency})
}
/// Original StarQue isWuDay(nongli): warning only, never blocks casting.
pub fn is_wu_day(nongli:&Value)->bool{
    let stem=nongli["bazi"]["day"]["stem"]["cell"].as_str().unwrap_or("");
    if !stem.is_empty(){return stem=="戊";}
    nongli["dayGanZi"].as_str().unwrap_or("").trim().starts_with('戊')
}
/// Source splitVerse: consecutive line/fullwidth-space separators, then
/// optionally split any double-width segment at the shared UTF-16 code-unit
/// midpoint. JS String.length is UTF-16 code units, not Unicode scalar count.
pub fn split_verse(text:&str)->Vec<String>{
    let raw:Vec<String>=text.split(|c|c=='\n'||c=='　')
        .map(str::trim).filter(|s|!s.is_empty()).map(str::to_owned).collect();
    if raw.is_empty(){return raw;}
    let base=raw.iter().map(|s|s.encode_utf16().count()).min().unwrap_or(0);
    if base>=4 && raw.iter().all(|s|{
        let n=s.encode_utf16().count(); n==base||n==2*base
    }){
        let mut result=Vec::new();
        for s in raw{
            let units=s.encode_utf16().collect::<Vec<_>>();
            if units.len()==2*base{
                result.push(String::from_utf16_lossy(&units[..base]));
                result.push(String::from_utf16_lossy(&units[base..]));
            }else{result.push(s);}
        }
        result
    }else{raw}
}

fn time_seed(params:&Value)->Result<String,String>{
    use chrono::{Datelike,Timelike,NaiveDate,NaiveTime};
    let date=params["date"].as_str().ok_or("Lingqi time seed needs a date")?;
    let time=params["time"].as_str().ok_or("Lingqi time seed needs a time")?;
    let date=NaiveDate::parse_from_str(date,"%Y-%m-%d")
        .or_else(|_|NaiveDate::parse_from_str(date,"%Y/%m/%d"))
        .map_err(|_|"Invalid Lingqi question date")?;
    let time=NaiveTime::parse_from_str(time,"%H:%M:%S")
        .or_else(|_|NaiveTime::parse_from_str(time,"%H:%M"))
        .map_err(|_|"Invalid Lingqi question time")?;
    let v=(date.year()%100) as i64*100_000_000
        +date.month() as i64*1_000_000+date.day() as i64*10_000
        +time.hour() as i64*100+time.minute() as i64;
    Ok(format!("t-{}",v%2_147_483_647))
}
fn seed_as_js(v:&Value)->String{
    match v{
        Value::Null=>"0".into(),
        Value::String(s)=>s.clone(),
        _=>v.to_string()
    }
}
fn requested_seed(params:&Value)->Result<String,String>{
    if let Some(v)=params.get("seed").filter(|v|!v.is_null()){return Ok(seed_as_js(v));}
    match params["seedMode"].as_str().unwrap_or(""){
        "manual"=>Ok(seed_as_js(&params["manualSeed"])),
        "time"|"time_seed"=>time_seed(params),
        "random"=>new_entropy_seed(LINGQI_ENTROPY_BYTES),
        _=>Err("Lingqi needs explicit counts or a deterministic seed".into()),
    }
}
pub fn compute_lingqi(params:&Value)->Result<Value,String>{
    // The original LingQiMain mounts with counts = null and does not cast
    // automatically. Opening the module should be a valid blank reading,
    // NEVER a fabricated gua or a startup error. An explicit cast must
    // supply seed / seedMode / manual counts / faces.
    if ["seed","seedMode","manualSeed","counts","faces"]
        .iter().all(|key|params.get(*key).is_none_or(Value::is_null)){
        return Ok(json!({"available":false,"waitingForCast":true,
            "source":"Original StarQue Lingqi Jing public-domain 125-reading corpus"}));
    }

    let given_counts=explicit_counts(params)?;
    let (counts,faces,seed)=if let Some(faces)=explicit_faces(params)?{
        let derived=std::array::from_fn(|i|faces[i].iter().filter(|&&v|v).count());
        if given_counts.is_some_and(|c|c!=derived){
            return Err("Lingqi manual faces disagree with layer counts".into());
        }
        (derived,faces,None)
    }else if let Some(c)=given_counts{
        (c,faces_from_counts(c),None)
    }else{
        let seed=requested_seed(params)?;
        let (c,f)=cast_lingqi(&seed);
        (c,f,Some(seed))
    };
    // Look up all 125 source entries by the three chess counts, NOT id/order.
    let gua=corpus().iter().find(|row|
        row["counts"].as_array().is_some_and(|a|a.len()==3
        &&(0..3).all(|i|a[i].as_u64()==Some(counts[i] as u64))))
        .ok_or("Missing original Lingqi reading for given counts")?;
    let mut out=json!({
        "counts":counts,"faces":faces,"gua":gua,"sanCai":san_cai_of(counts),
        "index":gua["id"],"name":gua["name"],"xiang":gua["xiang"],
        "attr":gua["attr"],"note":gua["note"],
        "yaoci":gua["yao"],"pattern":format!("上{}中{}下{}",counts[0],counts[1],counts[2]),
        "yanzhu":gua["zhu"]["yan"],"hezhu":gua["zhu"]["he"],
        "chenjie":gua["zhu"]["chen"],"liuzhu":gua["zhu"]["liu"],
        "keduan":gua["ke"],"duanshi":gua["shi"],"shiEx":gua["shiEx"],
        "shiLines":split_verse(gua["shi"].as_str().unwrap_or("")),
        "shiExLines":split_verse(gua["shiEx"].as_str().unwrap_or("")),
        "wuDayWarning":is_wu_day(&params["nongli"]),
        "source":"Original StarQue Lingqi Jing public-domain 125-reading corpus"
    });
    if let Some(seed)=seed{out["seed"]=json!(seed);}
    Ok(out)
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn entropy_tape_reads_each_face_in_layer_order() {
        let seed = "tr1-a5c0";
        let actual = compute_lingqi(&json!({"seed":seed})).unwrap();
        assert_eq!(actual["counts"], json!([2, 2, 2]));
        assert_eq!(actual["faces"], json!([
            [true, false, true, false],
            [false, true, false, true],
            [true, true, false, false]
        ]));
        assert_eq!(actual["seed"], seed);
    }

    fn original()->Value{
        // 单一真值：oracle 由 scripts/import-lingqi-original.mjs 生成到 web/src-tauri/test-data/，
        // 桌面壳测试（web/src-tauri/src/tests.rs）与本模块共用同一份，避免复制漂移。
        serde_json::from_str(include_str!(
            "../../../web/src-tauri/test-data/lingqi-original-oracle.json"
        ))
        .unwrap()
    }
    #[test]
    fn all_125_original_gua_and_sancai_match(){
        let original=original();
        assert_eq!(corpus().len(),125);
        for case in original["structuralCases"].as_array().unwrap(){
            let out=compute_lingqi(&json!({"counts":case["counts"]})).unwrap();
            assert_eq!(out["index"],case["expectedGuaId"],"{}",case["counts"]);
            assert_eq!(out["name"],case["expectedGuaName"],"{}",case["counts"]);
            assert_eq!(out["yaoci"],case["expectedGuaYao"],"{}",case["counts"]);
            assert_eq!(out["sanCai"],case["expected"],"{}",case["counts"]);
        }
        assert_eq!(compute_lingqi(&json!({"counts":[0,0,0]})).unwrap()["index"],125);
        assert_eq!(compute_lingqi(&json!({"counts":[1,1,1]})).unwrap()["name"],"大通");
    }
    #[test]
    fn reference_js_corpus_cases_cover_every_snapshot_field(){
        // 快照（lingqiSnapshot.js 七段）消费的正是这批字段：逐一与参考 JS 的
        // LINGQI_GUA 对拍，避免「引擎只对得上卦名/繇辞」的半覆盖。
        let cases=original();
        let list=cases["corpusParityCases"].as_array().unwrap();
        assert_eq!(list.len(),125);
        let fields=["index","name","xiang","attr","note","yaoci",
            "yanzhu","hezhu","chenjie","liuzhu","keduan","duanshi"];
        for case in list{
            let got=compute_lingqi(&json!({"counts":case["counts"]})).unwrap();
            for field in fields{
                assert_eq!(got[field],case["expected"][field],
                    "{} 的 {} 与参考 JS 不一致",case["counts"],field);
            }
            let want_ex=case["expected"].get("shiEx").cloned().unwrap_or(Value::Null);
            assert_eq!(got["shiEx"],want_ex,"{} 的 shiEx 与参考 JS 不一致",case["counts"]);
            assert_eq!(got["sanCai"],case["expectedSanCai"],"{} 三才结构",case["counts"]);
        }
    }
    #[test]
    fn reference_js_parity_cases_freeze_counts_and_echo_seed(){
        // counts×seed 交叉：给 counts 时掷棋必须冻结（不得按 seed 重掷），seed 只做原样回显。
        let cases=original();
        let list=cases["parityCases"].as_array().unwrap();
        assert_eq!(list.len(),72);
        for case in list{
            let got=compute_lingqi(&json!({"counts":case["counts"],"seed":case["seed"]})).unwrap();
            assert_eq!(got["counts"],case["expected"]["counts"],"seed={}",case["seed"]);
            assert_eq!(got["faces"],case["expected"]["faces"],"seed={}",case["seed"]);
            assert_eq!(got["index"],case["expected"]["index"]);
            assert_eq!(got["name"],case["expected"]["name"]);
            // counts 已给出时掷棋冻结：引擎不走 cast 分支，seed 不应被回显（防止「有 counts 还按 seed 重掷」）。
            assert!(got.get("seed").is_none(),"counts 冻结时不应回显 seed");
        }
    }
    #[test]
    fn reference_js_snapshot_cases_are_seven_section_and_data_consistent(){
        // 快照文案由 web 侧（React/AI 导出）实现，Rust 只保「数据面 + 段结构口径」不漂：
        // 七段头恒出、卦名出现在文案里、文案背后的卦数据与引擎逐字段一致。
        let cases=original();
        let snap=cases["snapshotCases"].as_array().unwrap();
        assert_eq!(snap.len(),12);
        let headers=["[起盘信息]","[棋势]","[卦象]","[繇辞]","[诸家注]","[课断]","[断诗]"];
        for case in snap{
            let text=case["expectedText"].as_str().unwrap_or("");
            for header in headers{
                assert!(text.contains(header),"{} 快照缺段头 {}",case["name"],header);
            }
            let got=compute_lingqi(&json!({"counts":case["counts"]})).unwrap();
            assert_eq!(got["index"],case["expectedGua"]["index"]);
            assert_eq!(got["name"],case["expectedGua"]["name"]);
            assert_eq!(got["sanCai"],case["expectedSanCai"]);
            // 卦名/象名在文案里被繁简转换（純隂鏝→纯阴镘、衆凶→众凶），
            // 故用「棋数句」（汉字数字繁简同形）校验文案与引擎 counts 对上。
            let counts_text=case["expectedCountsText"].as_str().unwrap();
            assert!(text.contains(counts_text),
                "{} 快照文案未出现棋数句 {}",case["name"],counts_text);
            assert_eq!(got["counts"],case["counts"]);
            // 文案恒简体（lingqiToSimp），引擎 yaoci 是繁体原文，只能断言段内引导词与卦题结构。
            assert!(text.contains("象曰:"),"{} 快照文案���出现繇辞引导词",case["name"]);
            assert!(text.contains("卦("),"{} 快照文案缺卦题",case["name"]);
        }
    }
    #[test]
    fn reference_js_sha256_mulberry_casts_match_all_seeds(){
        for case in original()["seededCases"].as_array().unwrap(){
            let seed=case["seed"].as_str().unwrap();
            let (c,f)=cast_lingqi(seed);
            assert_eq!(json!({"counts":c,"faces":f}),case["expected"],"seed={seed}");
            assert_eq!(compute_lingqi(&json!({"seed":seed})).unwrap()["counts"],json!(c));
        }
    }
    #[test]
    fn original_manual_coin_positions_survive_even_for_identical_counts(){
        let faces=json!([[false,true,false,false],[false,false,false,true],
          [true,false,false,false]]);
        let got=compute_lingqi(&json!({"counts":[1,1,1],"faces":faces})).unwrap();
        assert_eq!(got["faces"],faces);
        assert_eq!(got["index"],1);
        assert!(compute_lingqi(&json!({"counts":[2,1,1],"faces":faces})).is_err());
        assert!(compute_lingqi(&json!({"faces":[[true],[false],[true]]})).is_err());
    }
    #[test]
    fn original_verse_splitting_wu_day_and_time_seed_oracles(){
        let cases=original();
        assert_eq!(cases["timeCases"].as_array().unwrap().len(),6);
        assert_eq!(cases["wuCases"].as_array().unwrap().len(),6);
        assert_eq!(cases["verseCases"].as_array().unwrap().len(),165);
        for c in cases["timeCases"].as_array().unwrap(){
            let out=compute_lingqi(&json!({"seedMode":"time_seed",
              "date":c["date"],"time":c["time"]})).unwrap();
            assert_eq!(out["seed"],c["expectedSeed"],"{} {}",c["date"],c["time"]);
            assert_eq!(out["seed"],c["expectedResolved"]);
        }
        for c in cases["wuCases"].as_array().unwrap(){
            assert_eq!(is_wu_day(&c["input"]),c["expected"].as_bool().unwrap(),
              "Wu day: {}",c["input"]);
        }
        for c in cases["verseCases"].as_array().unwrap(){
            let actual=split_verse(c["text"].as_str().unwrap());
            assert_eq!(json!(actual),c["expected"],
               "Original {} verse {}",c["id"],c["field"]);
        }
    }
    #[test]
    fn manual_time_and_missing_settings_have_defined_behavior(){
        let a=compute_lingqi(&json!({"date":"2026-08-10","time":"15:29:11","seedMode":"time_seed"})).unwrap();
        let b=compute_lingqi(&json!({"date":"2026-08-10","time":"15:29:59","seedMode":"time_seed"})).unwrap();
        assert_eq!(a["seed"],b["seed"]);
        assert_eq!(a["counts"],b["counts"]);
        assert_eq!(compute_lingqi(&json!({"counts":{"u":1,"m":1,"l":1}})).unwrap()["index"],1);
        assert_eq!(compute_lingqi(&json!({})).unwrap()["waitingForCast"],true);
        let random = compute_lingqi(&json!({"seedMode":"random"})).unwrap();
        let seed = random["seed"].as_str().unwrap();
        assert!(seed.starts_with("tr1-") && seed.len() == 8);
        assert_eq!(compute_lingqi(&json!({"seed":seed})).unwrap(), random);
        for bad in [json!({"counts":[1,5,2]}),
            json!({"counts":[2,2]}),
            json!({"seedMode":"time_seed","date":"bad","time":"12:00"})]{
            assert!(compute_lingqi(&bad).is_err(),"should reject {bad}");
        }
    }
}
