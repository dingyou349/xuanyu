//! 荀爽法奇门源码排盘 P1：真正 Rust 索引、六害、五合、伏反吟、孤寡、干支物象。
//! Source goldens come from unmodified Windows DunJiaFaCalc.js / DunJiaFaDoc.js.
use serde_json::{json, Map, Value};
use std::sync::OnceLock;
static TABLE: OnceLock<Value> = OnceLock::new();
fn d() -> &'static Value {
    TABLE
        .get_or_init(|| {
            serde_json::from_str(include_str!(
                "../test-data/qimen-fa-p1-original-windows-tables.json"
            ))
            .expect("original Fa qimen tables")
        })
        .get("data")
        .unwrap()
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn val(v: &Value, k: &str) -> Value {
    v.get(k).cloned().unwrap_or(Value::Null)
}
fn list(v: &Value) -> Vec<Value> {
    v.as_array().cloned().unwrap_or_default()
}
fn truth(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(x) => *x,
        Value::String(x) => !x.is_empty(),
        Value::Number(x) => x.as_i64() != Some(0),
        _ => true,
    }
}
fn n(v: &Value) -> i64 {
    v.as_i64().or_else(|| s(v).parse().ok()).unwrap_or(0)
}
fn k(v: &Value) -> String {
    if let Some(x) = v.as_str() {
        x.into()
    } else {
        v.to_string()
    }
}
fn idx(v: &Value, key: &Value) -> Value {
    val(v, &k(key))
}
fn gname(p: i64) -> String {
    let v = val(&d()["POS_GUA"], &p.to_string());
    if let Some(x) = v.as_str() {
        x.into()
    } else if p > 0 {
        p.to_string()
    } else {
        String::new()
    }
}
fn direction(p: i64) -> String {
    s(&val(&d()["POS_DIRECTION"], &p.to_string())).into()
}
fn normal(g: &Value) -> String {
    match s(g) {
        "勾" => "虎".into(),
        "雀" => "玄".into(),
        x => x.into(),
    }
}
fn is_hu(g: &Value) -> bool {
    ["虎", "白虎"].contains(&normal(g).as_str())
}
fn cindex(p: &Value) -> Value {
    let cells = list(&p["cells"]);
    let mut by_p = Map::new();
    let mut t = Map::new();
    let mut di = Map::new();
    let mut god = Map::new();
    let mut door = Map::new();
    let mut star = Map::new();
    for c in &cells {
        by_p.insert(k(&c["palaceNum"]), c.clone());
    }
    for center in [false, true] {
        for c in &cells {
            let iscenter = n(&c["palaceNum"]) == 5 || truth(&c["isCenter"]);
            if iscenter != center {
                continue;
            }
            let pn = c["palaceNum"].clone();
            for (obj, key) in [
                (&mut t, k(&c["tianGan"])),
                (&mut di, k(&c["diGan"])),
                (&mut god, normal(&c["god"])),
                (&mut door, k(&c["door"])),
                (&mut star, k(&c["tianXing"])),
            ] {
                if !key.is_empty() && key != "null" && !obj.contains_key(&key) {
                    obj.insert(key, pn.clone());
                }
            }
        }
    }
    let _zhifu = n(&val(&Value::Object(god.clone()), "符"))
        .max(n(&val(&Value::Object(god.clone()), "值符")))
        .max(n(&p["zhiFuPalace"]));
    // JS uses logical OR not max, so symbols on cells take precedence over derived.
    let zhifu = ["符", "值符"]
        .iter()
        .map(|name| n(&val(&Value::Object(god.clone()), name)))
        .find(|v| *v > 0)
        .unwrap_or(n(&p["zhiFuPalace"]));
    let zs = s(&p["zhiShi"])
        .strip_suffix('门')
        .unwrap_or(s(&p["zhiShi"]));
    let zs_p = n(&val(&Value::Object(door.clone()), zs));
    let zs_p = if zs_p > 0 {
        zs_p
    } else {
        n(&val(&Value::Object(door.clone()), s(&p["zhiShi"])))
    };
    let zss = if zs_p > 0 {
        zs_p
    } else {
        n(&p["zhiShiPalace"])
    };
    json!({"cells":cells,"byPalace":by_p,"byTianGan":t,"byDiGan":di,"byGod":god,
  "byDoor":door,"byStar":star,"zhiFuPalace":zhifu,"zhiShiPalace":zss})
}
fn dangers(p: &Value) -> Value {
    if p.is_null() {
        return json!([]);
    }
    let ix = cindex(p);
    let mut out = Vec::<Value>::new();
    let mut push = |typ: &str, pal: &Value, symbol: &str| {
        let pn = n(pal);
        if pn == 0 {
            return;
        }
        let v = &d()["DANGER_SEVERITY"];
        out.push(json!({"type":typ,"oneChar":val(&d()["DANGER_ONECHAR"],typ),
   "palaceNum":pn,"palaceName":gname(pn),"direction":direction(pn),
   "symbol":symbol,"severity":n(&val(v,typ)),"note":val(&d()["DANGER_NOTE"],typ)}));
    };
    for (ty, values) in [("击刑", &p["jiXingPalaces"]), ("入墓", &p["ruMuPalaces"])] {
        for pp in list(values) {
            push(ty, &pp, s(&idx(&ix["byPalace"], &pp)["tianGan"]));
        }
    }
    for c in list(&ix["cells"]) {
        if c["tianGan"] == "庚" {
            push("庚", &c["palaceNum"], "庚")
        }
    }
    for c in list(&ix["cells"]) {
        if is_hu(&c["god"]) {
            push("白虎", &c["palaceNum"], "白虎")
        }
    }
    for pp in list(&p["menPo"]["palaces"]) {
        push("门迫", &pp, s(&idx(&ix["byPalace"], &pp)["door"]))
    }
    for pp in list(&p["kongWangPalaces"]) {
        push("空亡", &pp, "空亡")
    }
    out.sort_by(|a, b| {
        n(&b["severity"])
            .cmp(&n(&a["severity"]))
            .then_with(|| n(&a["palaceNum"]).cmp(&n(&b["palaceNum"])))
    });
    json!(out)
}
fn wuhe(p: &Value) -> Value {
    if p.is_null() {
        return json!({"pairs":[],"tianDiHe":[]});
    }
    let ix = cindex(p);
    let mut pairs = Vec::new();
    for entry in list(&d()["WU_HE_PAIRS"]) {
        let (a, b) = (&entry[0], &entry[1]);
        let locate = |gan: &Value| {
            if gan == "甲" {
                n(&ix["zhiFuPalace"])
            } else {
                n(&idx(&ix["byTianGan"], gan))
            }
        };
        let pa = locate(a);
        let pb = locate(b);
        pairs.push(json!({"ganA":a,"ganB":b,"palaceA":pa,"palaceB":pb,
   "nameA":gname(pa),"nameB":gname(pb),"directionA":direction(pa),"directionB":direction(pb),
   "hiddenJia":a=="甲","sameP":pa>0&&pa==pb}));
    }
    let mut tdi = Vec::new();
    for c in list(&ix["cells"]) {
        let tg = &c["tianGan"];
        let dg = &c["diGan"];
        if truth(tg) && !idx(&d()["WU_HE_MAP"], tg).is_null() && idx(&d()["WU_HE_MAP"], tg) == *dg {
            let pn = n(&c["palaceNum"]);
            tdi.push(
                json!({"palaceNum":pn,"palaceName":gname(pn),"direction":direction(pn),
    "tianGan":tg,"diGan":dg}),
            );
        }
    }
    json!({"pairs":pairs,"tianDiHe":tdi})
}
fn pantype(p: &Value) -> Value {
    if p.is_null() {
        return json!({"type":null,"text":""});
    }
    let t = &p["tianPan"];
    let di = &p["diPan"];
    let pal = [1, 2, 3, 4, 6, 7, 8, 9];
    let match_all = |opp: bool| -> bool {
        pal.iter().all(|x| {
            let key = x.to_string();
            let a = val(t, &key);
            let dk = if opp { (10 - x).to_string() } else { key };
            let b = val(di, &dk);
            truth(&a) && truth(&b) && a == b
        })
    };
    if match_all(false) {
        json!({"type":"伏吟","text":"天地伏吟局：天地盘干重叠，凝滞不动、进退两难、应事较慢；可借马宫带动能量。"})
    } else if match_all(true) {
        json!({"type":"反吟","text":"反吟局：天地盘对冲颠倒，事多反复折腾、重来不定。"})
    } else {
        json!({"type":null,"text":""})
    }
}
fn gugu(p: &Value) -> Value {
    if p.is_null() {
        return json!([]);
    }
    let mut out = Vec::new();
    for name in ["孤辰", "寡宿"] {
        let Some(found) = list(&p["shenSha"]["allItems"])
            .into_iter()
            .find(|v| v["name"] == name)
        else {
            continue;
        };
        if !truth(&found["value"]) {
            continue;
        }
        let z = s(&found["value"])
            .chars()
            .next()
            .map(|c| c.to_string())
            .unwrap_or_default();
        let he = s(&val(&d()["ZHI_LIUHE"], &z)).to_string();
        let pn = n(&val(&d()["BRANCH_POS"], &z));
        let text = if he.is_empty() {
            String::new()
        } else {
            format!(
                "于 {} 用「{}（{}）」六合住",
                if pn > 0 {
                    format!("{}·{}", gname(pn), direction(pn))
                } else {
                    String::new()
                },
                he,
                s(&val(&d()["ZHI_ZODIAC"], &he))
            )
        };
        out.push(json!({"name":name,"zhi":found["value"],"jie":text}));
    }
    json!(out)
}
fn ganxiang(sym: &Value) -> Value {
    let xi = &d()["GAN_XIANG"][s(sym)];
    if xi.is_null() {
        return json!("");
    }
    let z = s(&xi["branch"]);
    json!(format!(
        "{}·{}（支:{}={}）",
        s(&xi["color"]),
        s(&xi["material"]),
        z,
        s(&val(&d()["ZHI_ZODIAC"], z))
    ))
}
fn ganobj(sym: &Value) -> Value {
    let xi = &d()["GAN_XIANG"][s(sym)];
    if xi.is_null() {
        return json!("");
    }
    let suffix = val(&d()["GAN_OBJ_EG"], s(sym));
    json!(format!(
        "{}·{}{}",
        s(&xi["color"]),
        s(&xi["material"]),
        if truth(&suffix) {
            format!("，如{}", s(&suffix))
        } else {
            String::new()
        }
    ))
}
fn zhiobj(sym: &Value) -> Value {
    let zodiac = val(&d()["ZHI_ZODIAC"], s(sym));
    if truth(&zodiac) {
        json!(format!("{}＝{}象", s(sym), s(&zodiac)))
    } else {
        sym.clone()
    }
}

fn has_number(v: &Value, n: i64) -> bool {
    list(v).iter().any(|x| self::n(x) == n)
}
fn hazards_at(pan: &Value, ix: &Value, pn: i64) -> Vec<String> {
    let cell = idx(&ix["byPalace"], &json!(pn));
    let mut out = Vec::new();
    if has_number(&pan["jiXingPalaces"], pn) {
        out.push("击刑".into())
    }
    if has_number(&pan["ruMuPalaces"], pn) {
        out.push("入墓".into())
    }
    if cell["tianGan"] == "庚" {
        out.push("庚".into())
    }
    if is_hu(&cell["god"]) {
        out.push("白虎".into())
    }
    if has_number(&pan["menPo"]["palaces"], pn) {
        out.push("门迫".into())
    }
    if has_number(&pan["kongWangPalaces"], pn) {
        out.push("空亡".into())
    }
    out
}
fn jiehua(p: &Value) -> Value {
    if p.is_null() {
        return json!([]);
    }
    let ix = cindex(p);
    let dangers = list(&dangers(p));
    let mut grouped = std::collections::BTreeMap::<i64, Vec<Value>>::new();
    for item in dangers {
        grouped.entry(n(&item["palaceNum"])).or_default().push(item);
    }
    let mut output = Vec::<Value>::new();
    for (pn, mut ds) in grouped {
        ds.sort_by(|a, b| n(&b["severity"]).cmp(&n(&a["severity"])));
        let cell = idx(&ix["byPalace"], &json!(pn));
        let symbol = s(&cell["tianGan"]).to_string();
        let door = s(&cell["door"]).to_string();
        let g = gname(pn);
        let meta = val(&d()["PALACE_META"], &g);
        let opposite = if pn == 5 { 0 } else { 10 - pn };
        let ben = list(&idx(&d()["POS_TO_BRANCHES"], &json!(pn)))
            .iter()
            .map(s)
            .collect::<Vec<_>>()
            .join("·");
        let dui = if pn == 5 {
            String::new()
        } else {
            list(&idx(&d()["POS_TO_BRANCHES"], &json!(opposite)))
                .iter()
                .map(s)
                .collect::<Vec<_>>()
                .join("·")
        };
        let types = ds.iter().map(|x| s(&x["type"])).collect::<Vec<_>>();
        let has = |t: &str| types.contains(&t);
        let mut mie = Vec::<String>::new();
        if has("击刑") || has("入墓") || has("庚") {
            let mv = if has("入墓") {
                "只可移、不可扔送（入墓乃机遇/三奇，不可丢）"
            } else {
                "可移、可扔、可送"
            };
            mie.push(format!(
                "找出天盘干「{}」的现实物（{}），移出本方位（{}）。",
                symbol,
                s(&ganobj(&json!(symbol))),
                mv
            ));
        }
        if has("门迫") {
            mie.push(format!("拆走与「{}门」对应的现实物。", door))
        }
        if has("白虎") {
            mie.push("移走凶硬、尖锐、金属之物。".into())
        }
        let mut placements = Vec::<Value>::new();
        let mut seen = std::collections::HashSet::<String>::new();
        let mut add = |key: String, where_: &str, text: String| {
            if !text.is_empty() && seen.insert(key) {
                placements.push(json!({"where":where_,"text":text}));
            }
        };
        if has("庚") || has("白虎") {
            add(
                "gao乙".into(),
                "高处放·天干",
                format!("「乙」（{}）", s(&ganobj(&json!("乙")))),
            );
        }
        if has("击刑") {
            let j = val(&d()["JI_XING_JIE"], &symbol);
            let wu = s(&j["wuHe"]);
            let he = s(&j["liuHe"]);
            if !wu.is_empty() {
                add(
                    format!("gao{wu}"),
                    "高处放·天干",
                    format!("「{wu}」（{}）", s(&ganobj(&json!(wu)))),
                )
            }
            if !he.is_empty() {
                add(
                    format!("di{he}"),
                    "低处放·地支",
                    format!("「{he}」（{}）", s(&zhiobj(&json!(he)))),
                )
            }
        }
        if has("入墓") {
            let ku = s(&val(&d()["MU_KU"], &symbol)).to_string();
            let ch = s(&val(&d()["ZHI_CHONG"], &ku)).to_string();
            if !ch.is_empty() {
                add(
                    format!("chong{ch}"),
                    &format!("本宫（或对宫 {}·{}）", gname(opposite), direction(opposite)),
                    format!("放「{ch}」（{}）", s(&zhiobj(&json!(ch)))),
                );
            }
        }
        if has("门迫") {
            let po = s(&val(&d()["MEN_PO_JIE"], &door)).to_string();
            if !po.is_empty() {
                add(
                    format!("di{po}"),
                    "低处放·地支",
                    format!("「{po}」（{}）", s(&zhiobj(&json!(po)))),
                )
            }
        }
        if has("空亡") {
            add(
                "fill".into(),
                "填实·本宫（或对宫）",
                format!(
                    "补「{}」（{}）的现实物，缺啥补啥",
                    symbol,
                    s(&ganobj(&json!(symbol)))
                ),
            );
        }
        let mut notes = Vec::<String>::new();
        if has("击刑") {
            notes.push("击刑危害最烈，须第一个解。".into())
        }
        if has("庚") {
            notes.push("乾·西北「乙」入墓，故西北只灭象、不放乙；从事高风险/武力行业者庚为用武之地，勿灭。".into())
        }
        if has("入墓") {
            notes.push("入墓只可移、不可扔送；若用对宫，该宫须无四害。".into())
        }
        if has("空亡") {
            notes.push("空亡若本宫另有六害，先灭象、再于对宫放空亡之形象。".into())
        }
        let mut sub = Vec::new();
        for (z, txt) in [
            ("辰", "水盆代龙（辰）"),
            ("巳", "红烛代蛇（巳）"),
            ("寅", "猫科代虎（寅）"),
        ] {
            if placements
                .iter()
                .any(|e| s(&e["text"]).contains(&format!("「{z}」")))
            {
                sub.push(txt)
            }
        }
        if !sub.is_empty() {
            notes.push(format!(
                "龙/蛇/虎之象普通人把握不住，可用替代物：{}。",
                sub.join("、")
            ))
        }
        output.push(
            json!({"palaceNum":pn,"palaceName":g,"direction":direction(pn),
   "deg":if truth(&meta["deg"]){meta["deg"].clone()}else{json!("")},
   "ben":if truth(&meta["ben"]){meta["ben"].clone()}else{json!("")},
   "dui":if truth(&meta["dui"]){meta["dui"].clone()}else{json!("")},
   "benZhi":ben,"duiZhi":dui,"tianGan":symbol,
   "dangers":ds.iter().map(|x|json!({"type":x["type"],"oneChar":x["oneChar"]})).collect::<Vec<_>>(),
   "worstSeverity":ds.first().map(|x|n(&x["severity"])).unwrap_or(0),
   "mie":mie,"placements":placements,"notes":notes}),
        );
    }
    output.sort_by(|a, b| {
        n(&b["worstSeverity"])
            .cmp(&n(&a["worstSeverity"]))
            .then_with(|| n(&a["palaceNum"]).cmp(&n(&b["palaceNum"])))
    });
    json!(output)
}
fn protect_row(label: &str, gan: &str, pn: i64, pan: &Value, ix: &Value) -> Value {
    let hazards = if pn > 0 {
        hazards_at(pan, ix, pn)
    } else {
        vec![]
    };
    let advice = if pn == 0 {
        "局中未现，留意补位。".into()
    } else if !hazards.is_empty() {
        format!("落「{}」之宫，宜移出该宫或就地化解。", hazards.join("/"))
    } else {
        "宫位平稳，护其不受克即可。".into()
    };
    json!({"label":label,"gan":gan,"palaceNum":pn,
  "palaceName":if pn>0{gname(pn)}else{"—".into()},
  "direction":if pn>0{direction(pn)}else{String::new()},
  "hazards":hazards,"ok":pn>0&&hazards.is_empty(),"advice":advice})
}
fn first(s: &str) -> &str {
    s.chars().next().map(|c| &s[..c.len_utf8()]).unwrap_or("")
}
fn protect(p: &Value, ctx: &Value) -> Value {
    if p.is_null() {
        return json!([]);
    }
    let ix = cindex(p);
    let gz = &p["ganzhi"];
    let cat = if truth(&ctx["chartCategory"]) {
        s(&ctx["chartCategory"])
    } else if truth(&p["options"]["chartCategory"]) {
        s(&p["options"]["chartCategory"])
    } else {
        "shi"
    };
    let (dr, tr) = if cat == "ming" {
        ("内心", "外在")
    } else {
        ("实质", "表象")
    };
    let mut rows = Vec::<Value>::new();
    let locate = |gan: &str| {
        if gan == "甲" {
            n(&ix["zhiFuPalace"])
        } else {
            n(&val(&ix["byTianGan"], gan))
        }
    };
    for (label, role, day) in [("日干", dr, "day"), ("时干", tr, "time")] {
        let gan = first(s(&gz[day]));
        if !gan.is_empty() {
            rows.push(protect_row(
                &format!("{label}·{role}"),
                gan,
                locate(gan),
                p,
                &ix,
            ))
        }
    }
    for person in list(&p["faRelatedPeople"]) {
        let gan = s(&person["yearGan"]);
        if !gan.is_empty() {
            let label = if truth(&person["name"]) {
                s(&person["name"])
            } else {
                "相关人员"
            };
            rows.push(protect_row(
                &format!("生年干·{label}"),
                gan,
                locate(gan),
                p,
                &ix,
            ));
        }
    }
    let topic = s(&ctx["topic"]);
    let (yi_gan, yi_label) = match topic {
        "wealth" => ("戊", "财富"),
        "career" => ("甲", "事业"),
        "romance" => ("癸", "婚恋"),
        _ => ("", ""),
    };
    if !yi_gan.is_empty() {
        rows.push(protect_row(
            &format!("意象·{yi_label}"),
            yi_gan,
            locate(yi_gan),
            p,
            &ix,
        ))
    }
    let zf = n(&ix["zhiFuPalace"]);
    let zs = n(&ix["zhiShiPalace"]);
    rows.push(protect_row(
        "值符（话语权）",
        s(&idx(&ix["byPalace"], &json!(zf))["tianGan"]),
        zf,
        p,
        &ix,
    ));
    rows.push(protect_row(
        "值使（用武之地）",
        s(&idx(&ix["byPalace"], &json!(zs))["tianGan"]),
        zs,
        p,
        &ix,
    ));
    json!(rows)
}
pub fn compute(req: &Value) -> Result<Value, String> {
    let family = req["family"]
        .as_str()
        .ok_or("FaQimen source family missing")?;
    let method = req["method"]
        .as_str()
        .ok_or("FaQimen source method missing")?;
    let args = req["args"]
        .as_array()
        .ok_or("FaQimen source args missing")?;
    if args.len() > 2 {
        return Err("FaQimen source excessive args".into());
    }
    let a = args.first().unwrap_or(&Value::Null).clone();
    let out = match (family, method) {
        ("calc", "buildFaP1P2NativeBatch") => {
            let docs = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"]
                .iter()
                .map(|g| json!({"gan":g,"text":ganxiang(&json!(g))}))
                .collect::<Vec<_>>();
            json!({"dangers":dangers(&a),"wuHe":wuhe(&a),"panType":pantype(&a),
                "guGua":gugu(&a),"jieHua":jiehua(&a),
                "protect":protect(&a,args.get(1).unwrap_or(&Value::Null)),"doc":docs})
        }
        ("calc", "computeYongShen" | "computeWealth" | "computeCareer" | "computeRomance" | "buildFaQimenAnalysis") => {
            crate::qimen_fa_p3_original::compute(method, &a, args.get(1).unwrap_or(&Value::Null))?
        }
        ("calc", "readCells") => cindex(&a),
        ("calc", "computeDangers") => dangers(&a),
        ("calc", "computeWuHe") => wuhe(&a),
        ("calc", "computePanType") => pantype(&a),
        ("calc", "buildJieHua") => jiehua(&a),
        ("calc", "computeProtect") => protect(&a, args.get(1).unwrap_or(&Value::Null)),
        ("calc", "computeGuGua") => gugu(&a),
        ("doc", "ganXiangText") => ganxiang(&a),
        ("doc", "ganObjText") => ganobj(&a),
        ("doc", "zhiObjText") => zhiobj(&a),
        _ => return Err(format!("unknown FaQimen source method {family}/{method}")),
    };
    Ok(out)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn independent_windows_fa_original_10_functions_4032_cases() {
        let doc: Value = serde_json::from_str(include_str!(
            "../test-data/qimen-fa-p1-original-windows-oracle.json"
        ))
        .unwrap();
        let rows = doc["cases"].as_array().unwrap();
        assert_eq!(rows.len(), 4032);
        let mut funcs = std::collections::HashSet::new();
        for (i, row) in rows.iter().enumerate() {
            let f = s(&row["family"]);
            let m = s(&row["method"]);
            funcs.insert(format!("{f}/{m}"));
            let actual = compute(&json!({"family":f,"method":m,"args":row["args"]})).unwrap();
            assert_eq!(
                actual, row["expected"],
                "original untouched Windows Fa Qimen case #{i} {f}/{m}"
            );
        }
        assert_eq!(funcs.len(), 10);
    }
    #[test]
    fn full_native_batch_is_exact_composition_of_original_windows_source_functions() {
        let original: Value = serde_json::from_str(include_str!(
            "../test-data/qimen-fa-p1-original-windows-oracle.json"
        ))
        .unwrap();
        let rows = original["cases"].as_array().unwrap();
        let pan = rows[0]["args"][0].clone();
        let ctx = json!({"topic":"wealth","chartCategory":"ming"});
        let req = json!({"family":"calc","method":"buildFaP1P2NativeBatch","args":[pan.clone(),ctx.clone()]});
        let response =
            crate::test_shim::universal_backend_rpc("dunjia/fa-p1-original-native".into(), Some(req.clone()))
                .unwrap();
        assert_eq!(response["ResultCode"], 0);
        assert_eq!(response["fullQimenModuleAvailable"], false);
        let whole = &response["Result"];
        for (key, method) in [
            ("dangers", "computeDangers"),
            ("wuHe", "computeWuHe"),
            ("panType", "computePanType"),
            ("jieHua", "buildJieHua"),
            ("guGua", "computeGuGua"),
        ] {
            assert_eq!(
                whole[key],
                compute(&json!({"family":"calc","method":method,"args":[pan.clone()]})).unwrap()
            );
        }
        assert_eq!(
            whole["protect"],
            compute(&json!({"family":"calc","method":"computeProtect","args":[pan,ctx]})).unwrap()
        );
        assert_eq!(whole["doc"].as_array().unwrap().len(), 10);
    }
    #[test]
    fn rpc_and_fail_closed() {
        let req = json!({"family":"doc","method":"ganXiangText","args":["甲"]});
        let r =
            crate::test_shim::universal_backend_rpc("dunjia/fa-p1-original-native".into(), Some(req.clone()))
                .unwrap();
        assert_eq!(r["ResultCode"], 0);
        assert_eq!(r["Result"], compute(&req).unwrap());
        assert_eq!(r["fullQimenModuleAvailable"], false);
        assert!(compute(&json!({"family":"calc","method":"fake","args":[]})).is_err());
    }
}
