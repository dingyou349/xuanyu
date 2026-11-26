//! 飞宫小奇门：对照星阙 Windows 未修改 JS 的完整排局 + 断法两源码文件。
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
static ORIGINAL: OnceLock<Value> = OnceLock::new();
fn c() -> &'static Value {
    ORIGINAL
        .get_or_init(|| {
            serde_json::from_str(include_str!(
                "../test-data/feigong-original-source-constants.json"
            ))
            .expect("real Feigong original constants")
        })
        .get("data")
        .unwrap()
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn idx(v: &Value, k: &str) -> Value {
    c()[k].get(s(v)).cloned().unwrap_or(Value::Null)
}
fn anytruth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(x) => !x.is_empty(),
        Value::Number(x) => x.as_i64() != Some(0),
        _ => true,
    }
}
fn name(v: &Value) -> String {
    if let Some(x) = v.as_str() {
        x.into()
    } else if v.is_null() {
        "null".into()
    } else {
        v.to_string()
    }
}
fn num(v: &Value) -> Option<i64> {
    if let Some(x) = v.as_i64() {
        Some(x)
    } else if let Some(x) = v.as_str() {
        x.trim().parse().ok()
    } else {
        None
    }
}
fn at(v: &Value, i: usize) -> Value {
    v.as_array()
        .and_then(|x| x.get(i))
        .cloned()
        .unwrap_or(Value::Null)
}
fn pos(v: &Value, target: &Value) -> Option<usize> {
    v.as_array()
        .and_then(|a| a.iter().position(|x| x == target))
}
fn valid_zhi(z: &Value) -> bool {
    pos(&c()["ZHI"], z).is_some()
}
fn g_key(v: &Value) -> String {
    if let Some(n) = v.as_i64() {
        n.to_string()
    } else {
        name(v)
    }
}
fn lookup(map: &Value, key: &Value) -> Value {
    map.get(g_key(key)).cloned().unwrap_or(Value::Null)
}
fn object_insert(m: &mut Map<String, Value>, k: &str, v: Value) {
    m.insert(k.into(), v);
}
fn orbit(start: usize, labels: &Value) -> Value {
    let mut map = Map::new();
    for i in 0..12 {
        object_insert(
            &mut map,
            s(&at(&c()["ZHI"], (start + i) % 12)),
            at(labels, i),
        );
    }
    Value::Object(map)
}
fn yuan(z: &Value) -> Value {
    match pos(&c()["ZHI"], z) {
        Some(i) => orbit(i, &c()["YUAN_SHEN"]),
        None => Value::Null,
    }
}
fn jian(z: &Value) -> Value {
    let Some(i) = pos(&c()["ZHI"], z) else {
        return Value::Null;
    };
    at(&c()["ZHI"], (2 * (i + 1) + 7 + 11) % 12)
}
fn xing(z: &Value) -> Value {
    let z = jian(z);
    match pos(&c()["ZHI"], &z) {
        Some(i) => orbit(i, &c()["TIAN_XING"]),
        None => Value::Null,
    }
}
fn long_gong(z: &Value) -> Value {
    idx(z, "ZHI_GONG")
}
fn gan(z: &Value) -> Value {
    let lg = long_gong(z);
    if lg.is_null() {
        return Value::Null;
    }
    let Some(i) = pos(&c()["GAN_SLOTS"], &lg) else {
        return Value::Null;
    };
    let mut gan_g = Map::new();
    let mut gong_g = Map::new();
    for key in c()["SHU_XU"].as_array().unwrap() {
        gong_g.insert(g_key(key), json!([]));
    }
    gong_g.insert("中".into(), json!([]));
    for k in 0..10 {
        let slot = at(&c()["GAN_SLOTS"], (i + k) % 10);
        let sg = g_key(&slot);
        let g = at(&c()["GAN"], k);
        gan_g.insert(name(&g), slot);
        gong_g.get_mut(&sg).unwrap().as_array_mut().unwrap().push(g);
    }
    let center = gong_g.get("中").cloned().unwrap();
    json!({"longGong":lg,"ganGong":gan_g,"gongGan":gong_g,"zhongGong":center})
}
fn xiu(z: &Value) -> Value {
    let lg = long_gong(z);
    match pos(&c()["SHU_XU"], &lg) {
        Some(i) => at(&c()["SHU_XU"], (i + 1) % 8),
        None => Value::Null,
    }
}
fn bamen(z: &Value) -> Value {
    let x = xiu(z);
    let Some(i) = pos(&c()["FANG_WEI_RING"], &x) else {
        return Value::Null;
    };
    let mut gong_m = Map::new();
    let mut men_g = Map::new();
    for k in 0..8 {
        let gong = at(&c()["FANG_WEI_RING"], (i + k) % 8);
        let men = at(&c()["BA_MEN"], k);
        gong_m.insert(g_key(&gong), men.clone());
        men_g.insert(name(&men), gong);
    }
    json!({"xiuMenGong":x,"gongMen":gong_m,"menGong":men_g})
}
fn build(p: &Value) -> Value {
    let z = &p["zhi"];
    if !valid_zhi(z) {
        return Value::Null;
    }
    let y = yuan(z);
    let x = xing(z);
    let t = gan(z);
    let b = bamen(z);
    let mut out = json!({"qiZhi":z,"longGong":t["longGong"],"yuanShen":y,
  "jianZhi":jian(z),"tianXing":x,"tianGan":t,"baMen":b,"gongGua":c()["GONG_GUA"]});
    if pos(&c()["GAN"], &p["dayGan"]).is_some() {
        out["dayGan"] = p["dayGan"].clone();
        out["dayGanGong"] = lookup(&t["ganGong"], &p["dayGan"]);
    }
    if valid_zhi(&p["dayZhi"]) {
        let d = &p["dayZhi"];
        out["dayZhi"] = d.clone();
        out["dayZhiGong"] = long_gong(d);
        out["dayZhiShen"] = lookup(&y, d);
        out["dayZhiXing"] = lookup(&x, d);
    }
    out
}
fn resolve(p: &Value) -> Value {
    let mode = if p["mode"].is_null() {
        "hour"
    } else {
        s(&p["mode"])
    };
    match mode {
        "hour" | "manualZhi" | "yearZhi" => {
            let k = if mode == "hour" {
                "hourZhi"
            } else if mode == "manualZhi" {
                "zhi"
            } else {
                "yearZhi"
            };
            if valid_zhi(&p[k]) {
                p[k].clone()
            } else {
                Value::Null
            }
        }
        "manualNum" => {
            let Some(n) = num(&p["num"]) else {
                return Value::Null;
            };
            if n < 1 {
                return Value::Null;
            }
            at(&c()["ZHI"], ((n - 1) % 12) as usize)
        }
        _ => Value::Null,
    }
}
fn nian(p: &Value) -> Value {
    let z = &p["dayZhi"];
    let Some(start) = pos(&c()["ZHI"], z) else {
        return json!([]);
    };
    let ju = &p["ju"];
    if ju.is_null() {
        return json!([]);
    }
    let forward = if s(&p["gender"]) == "female" { -1 } else { 1 };
    let n = num(&p["maxAge"]).unwrap_or(12).max(1).min(120) as usize;
    let mut a = Vec::new();
    for k in 0..n {
        let z = at(
            &c()["ZHI"],
            ((start as i64 + forward * k as i64).rem_euclid(12)) as usize,
        );
        let gong = long_gong(&z);
        // Windows original looks up gongMen by *palace number*, not menGong.
        let men = lookup(&ju["baMen"]["gongMen"], &gong);
        a.push(json!({"age":k+1,"zhi":z,"gong":gong,
    "shen":lookup(&ju["yuanShen"],&z),"xing":lookup(&ju["tianXing"],&z),"men":men}));
    }
    json!(a)
}
fn yue(p: &Value) -> Value {
    let Some(m) = num(&p["monthNum"]) else {
        return Value::Null;
    };
    let ju = &p["ju"];
    if ju.is_null() || m < 1 || m > 12 {
        return Value::Null;
    }
    let z = at(&c()["ZHI"], ((m + 1) % 12) as usize);
    let gong = long_gong(&z);
    json!({"monthNum":m,"zhi":z,"gong":gong,"shen":lookup(&ju["yuanShen"],&z),
  "xing":lookup(&ju["tianXing"],&z),"men":lookup(&ju["baMen"]["gongMen"],&gong)})
}
fn ming(p: &Value) -> Value {
    let age = num(&p["age"]).unwrap_or(0);
    if age < 1 {
        return json!({"gong":null,"flags":["年龄无效"]});
    }
    let decade = age / 10;
    let delta = decade - 3;
    let mut flags = Vec::<String>::new();
    if decade == 0 {
        flags.push("原典存疑(今传本按语:几岁之中应减三)".into())
    }
    if decade >= 7 {
        flags.push("按规律推断,原典未载(七十以上每十岁递加一)".into())
    }
    let adj = age + delta;
    if adj <= 0 {
        flags.push("数不及位,须手动定宫".into());
        return json!({"gong":null,"adjusted":adj,"flags":flags});
    }
    let digit = adj % 10;
    if digit == 0 {
        flags.push("个位为零,原典未载,须手动定宫".into());
        return json!({"gong":null,"adjusted":adj,"digit":0,"flags":flags});
    }
    if digit != 5 {
        return json!({"gong":digit,"adjusted":adj,"digit":digit,"flags":flags});
    }
    let sex = if s(&p["gender"]) == "female" {
        "己"
    } else {
        "戊"
    };
    let mut via = vec![sex.to_string()];
    let ju = &p["ju"];
    if ju.is_null() || ju["tianGan"].is_null() {
        flags.push("值五宫须给定局盘以查干所飞宫".into());
        return json!({"gong":null,"adjusted":adj,"digit":digit,"zhiWu":true,"via":via,"flags":flags});
    }
    let mut gong = ju["tianGan"]["ganGong"][sex].clone();
    if gong == "中" {
        let alt = s(&c()["TONG_WUXING_GAN"][sex]).to_owned();
        via.push(alt.clone());
        gong = ju["tianGan"]["ganGong"][&alt].clone();
        if gong == "中" {
            flags.push("同五行之干亦入中宫,须手动".into());
            return json!({"gong":null,"adjusted":adj,"digit":digit,"zhiWu":true,"via":via,"flags":flags});
        }
        flags.push(format!("值五宫看{sex},其干入中宫,转看同五行之{alt}"));
        return json!({"gong":gong,"adjusted":adj,"digit":digit,"zhiWu":true,"via":via,"flags":flags});
    }
    json!({"gong":gong,"adjusted":adj,"digit":digit,"zhiWu":true,"via":via,"flags":flags})
}
fn wx(x: &Value) -> Value {
    for key in ["GAN_WUXING", "ZHI_WUXING", "GUA_WUXING", "BA_MEN_WUXING"] {
        let v = idx(x, key);
        if !v.is_null() {
            return v;
        }
    }
    Value::Null
}
fn wx_rel(a: &Value, b: &Value) -> Value {
    let from = if c()["WUXING_SHENG"].get(s(a)).is_some() {
        a.clone()
    } else {
        wx(a)
    };
    let to = if c()["WUXING_SHENG"].get(s(b)).is_some() {
        b.clone()
    } else {
        wx(b)
    };
    if from.is_null() || to.is_null() {
        return Value::Null;
    }
    let rel = if from == to {
        "比和"
    } else if idx(&from, "WUXING_SHENG") == to {
        "生我"
    } else if idx(&from, "WUXING_KE") == to {
        "克我"
    } else if idx(&to, "WUXING_SHENG") == from {
        "我生"
    } else if idx(&to, "WUXING_KE") == from {
        "我克"
    } else {
        return Value::Null;
    };
    json!(rel)
}
fn sunyi(j: &Value, rel: &Value) -> Value {
    let ji = s(j).contains("吉");
    match s(rel) {
        "生我" => json!(if ji { "大吉" } else { "小凶" }),
        "克我" => json!(if ji { "小吉" } else { "大凶" }),
        _ => Value::Null,
    }
}
fn wang(a: &Value, b: &Value) -> Value {
    let Some(m) = c()["WANG_XIANG_TABLE"].get(s(a)).and_then(Value::as_object) else {
        return Value::Null;
    };
    for (k, v) in m {
        if v == b {
            return json!(k);
        }
    }
    Value::Null
}
fn men(a: &Value) -> Value {
    let Some(info) = c()["MEN_DUAN"].get(s(a)) else {
        return Value::Null;
    };
    json!({"men":a,"jiXiong":idx(a,"BA_MEN_JI_XIONG"),"ti":info["ti"],"ge":info["ge"]})
}
fn shen(a: &Value) -> Value {
    let val = idx(a, "SHEN_DUAN");
    if val.is_null() {
        return Value::Null;
    }
    json!({"shen":a,"jiXiong":idx(a,"YUAN_SHEN_JI_XIONG"),"text":val})
}
fn xing_duan(a: &Value, mode: &Value) -> Value {
    let raw = idx(a, "XING_DUAN");
    if raw.is_null() {
        return Value::Null;
    }
    let mode = if c()["HEKUI_KOUJING"].get(s(mode)).is_some() {
        s(mode)
    } else {
        "zheng"
    };
    let alias = c()["HEKUI_KOUJING"][mode]["alias"]
        .get(s(a))
        .cloned()
        .or_else(|| c()["TIAN_XING_ALIAS"].get(s(a)).cloned())
        .unwrap_or(Value::Null);
    let text = c()["HEKUI_KOUJING"][mode]["duan"]
        .get(s(a))
        .cloned()
        .unwrap_or(raw);
    json!({"xing":a,"alias":alias,"text":text})
}
fn zhu_ke(p: &Value) -> Value {
    if p.is_null() {
        return Value::Null;
    }
    json!({"zhuGong":p.get("dayGanGong").cloned().unwrap_or(Value::Null),
  "keGong":p.get("dayZhiGong").cloned().unwrap_or(Value::Null),"text":at(&c()["TUI_DUAN"],0)})
}
fn yingqi(p: &Value) -> Value {
    let zg = &p["tianGan"]["zhongGong"];
    if p.is_null() || zg.as_array().is_none() {
        return Value::Null;
    }
    let list = zg.as_array().unwrap();
    let both = |a, b| list.iter().any(|v| v == a) && list.iter().any(|v| v == b);
    let (state, note) = if both("戊", "癸") {
        ("定时", "中宫戊癸合,为定时,主缓成、合则事就")
    } else if both("丁", "壬") {
        ("驿马", "中宫丁壬,为驿马,主动、应于千里之外")
    } else {
        ("冲", "中宫二干余合化对,主冲动,取地支冲位应期")
    };
    let dz = p
        .get("dayZhi")
        .filter(|x| anytruth(x))
        .cloned()
        .unwrap_or(Value::Null);
    let ch = if dz.is_null() {
        Value::Null
    } else {
        idx(&dz, "LIU_CHONG")
    };
    let he = if dz.is_null() {
        Value::Null
    } else {
        idx(&dz, "LIU_HE")
    };
    let note = if dz.is_null() {
        note.into()
    } else {
        format!(
            "{note};日支{},冲位{}(冲事不吉/凶事减凶)、合位{}(合则缓、主成)",
            s(&dz),
            if ch.is_null() { "—" } else { s(&ch) },
            if he.is_null() { "—" } else { s(&he) }
        )
    };
    json!({"zhongGong":list,"shi":state,"dingShi":state=="定时","yiMa":state=="驿马",
 "dayZhi":dz,"chongZhi":ch,"heZhi":he,"note":note})
}
fn event(v: &Value, config: &Value) -> Value {
    let ask = s(v).trim();
    if ask.is_empty() {
        return Value::Null;
    }
    let has = |words: &[&str]| words.iter().any(|w| ask.contains(w));
    if has(&["财", "钱", "买卖", "生意", "求利", "经营"]) {
        return json!({"key":"wealth","shen":"金匮","hint":"求财看金匮"});
    }
    if has(&["官非", "官司", "词讼", "诉讼", "讼事", "打官司"]) {
        return json!({"key":"lawsuit","shen":"白虎","hint":"官非看白虎"});
    }
    if has(&["盗", "贼", "失物", "遗失", "丢失", "寻物"]) {
        return json!({"key":"thief","shen":"玄武","hint":"盗贼失物看玄武"});
    }
    if has(&["女", "妻", "母", "婚", "嫁", "娶", "姻", "产"]) {
        let star = if s(&config["heKuiKoujing"]) == "yi" {
            "开"
        } else {
            "收"
        };
        return json!({"key":"female","xing":star,"hint":format!("女人之事看{star}(河魁)")});
    }
    if has(&["男", "夫", "父", "子嗣", "功名"]) {
        return json!({"key":"male","xing":"危","hint":"男人之事看危(天罡男星)"});
    }
    Value::Null
}
fn gong(p: &Value, g: &Value) -> Value {
    let zhis = lookup(&c()["GONG_ZHI"], g);
    let Some(arr) = zhis.as_array() else {
        return Value::Null;
    };
    if p.is_null() {
        return Value::Null;
    }
    let mut items = Vec::new();
    for z in arr {
        let sh = lookup(&p["yuanShen"], z);
        let xi = lookup(&p["tianXing"], z);
        items.push(json!({"zhi":z,"shen":sh,"xing":xi,
    "shenDuan":shen(&sh),"xingDuan":xing_duan(&xi,&json!("zheng")),
    "he":idx(z,"LIU_HE"),"chong":idx(z,"LIU_CHONG")}))
    }
    let me = lookup(&p["baMen"]["gongMen"], g);
    let gz = lookup(&c()["GONG_GUA"], g);
    json!({"gong":g,"gua":gz,"wuxing":wx(&gz),
  "gan":lookup(&p["tianGan"]["gongGan"],g),"men":me,
  "menDuan":men(&me),"zhis":items})
}
pub fn compute(req: &Value) -> Result<Value, String> {
    let fam = req["family"]
        .as_str()
        .ok_or("Feigong source family missing")?;
    let method = req["method"].as_str().ok_or("Feigong method missing")?;
    let args = req["args"].as_array().ok_or("Feigong args missing")?;
    if args.len() > 3 {
        return Err("Feigong source args over limit".into());
    }
    let nil = Value::Null;
    let a = args.first().unwrap_or(&nil);
    let b = args.get(1).unwrap_or(&nil);
    let r = match (fam, method) {
        ("ju", "resolveQiZhi") => resolve(a),
        ("ju", "yuanShenMap") => yuan(a),
        ("ju", "jianXingZhi") => jian(a),
        ("ju", "tianXingMap") => xing(a),
        ("ju", "tianGanMap") => gan(a),
        ("ju", "xiuMenGong") => xiu(a),
        ("ju", "baMenMap") => bamen(a),
        ("ju", "buildJu") => build(a),
        ("ju", "liuNian") => nian(a),
        ("ju", "liuYue") => yue(a),
        ("ju", "mingGong") => ming(a),
        ("duan", "wuXingOf") => wx(a),
        ("duan", "shengKeRel") => wx_rel(a, b),
        ("duan", "xingShenSunYi") => sunyi(a, b),
        ("duan", "wangXiang") => wang(a, b),
        ("duan", "liuHeOf") => idx(a, "LIU_HE"),
        ("duan", "liuChongOf") => idx(a, "LIU_CHONG"),
        ("duan", "menDuan") => men(a),
        ("duan", "shenDuan") => shen(a),
        ("duan", "xingDuan") => xing_duan(a, b),
        ("duan", "tuiDuanText") => {
            if let Some(i) = num(a).filter(|x| *x >= 1) {
                at(&c()["TUI_DUAN"], (i - 1) as usize)
            } else {
                Value::Null
            }
        }
        ("duan", "zhuKe") => zhu_ke(a),
        ("duan", "yingQi") => yingqi(a),
        ("duan", "shiXiangKey") => event(a, b),
        ("duan", "gongDuan") => gong(a, b),
        ("snapshot", "buildFeiGongSnapshotText") => crate::feigong_snapshot_native::compute(a, b),
        _ => {
            return Err(format!(
                "unknown full Feigong original function {fam}/{method}"
            ))
        }
    };
    Ok(r)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn source_original_all_26_feigong_complete_functions_3722_cases() {
        let data: Value = serde_json::from_str(include_str!(
            "../test-data/feigong-original-source-oracle.json"
        ))
        .unwrap();
        let rows = data["cases"].as_array().unwrap();
        assert_eq!(rows.len(), 3722);
        let mut methods = std::collections::HashSet::new();
        for (i, c) in rows.iter().enumerate() {
            let f = s(&c["family"]);
            let m = s(&c["method"]);
            methods.insert(format!("{f}/{m}"));
            let got = compute(&json!({"family":f,"method":m,"args":c["args"]})).unwrap();
            assert_eq!(
                got, c["expected"],
                "{f}/{m} original Windows source case {i} args {}",
                c["args"]
            );
        }
        assert_eq!(methods.len(), 26);
    }
    #[test]
    fn feigong_public_native_rpc_and_no_invented_module_parity() {
        let q = json!({"family":"ju","method":"buildJu","args":[{"zhi":"午","dayGan":"甲","dayZhi":"子"}]});
        let r =
            crate::universal_backend_rpc("cnyibu/feigong-original-native".into(), Some(q.clone()))
                .unwrap();
        assert_eq!(r["ResultCode"], 0);
        assert_eq!(r["Result"], compute(&q).unwrap());
        assert_eq!(r["completeModuleAvailable"], false);
        assert!(compute(&json!({"family":"ju","method":"unknown","args":[]})).is_err());
    }
}
