//! Pure Rust port of the original UI Bazi analysis helpers.
//! Embedded constants come from the unchanged original JS source. Expected
//! output fixtures and the Node oracle are test-only, never calculation inputs.
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::sync::OnceLock;

const PILLARS: [&str; 4] = ["year", "month", "day", "time"];
const ELEMENTS: [&str; 5] = ["Wood", "Fire", "Earth", "Metal", "Water"];
use crate::bazi_lunar::{BRANCHES, STEMS};

fn text(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn number(v: &Value) -> f64 {
    v.as_f64().unwrap_or(0.0)
}
fn array(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or(&[])
}
fn has(v: &Value, s: &str) -> bool {
    array(v).iter().any(|v| text(v) == s)
}
fn round1(n: f64) -> f64 {
    let value = n * 10.0;
    if !value.is_finite() { return value; }
    let lower = value.floor();
    (if value - lower >= 0.5 { lower + 1.0 } else { lower }) / 10.0
}

// Public helper options follow JavaScript Number/+ semantics. Retaining string
// addition matters when the original tianGan weight is supplied as a string.
#[derive(Clone)]
enum JsPrimitive { Number(f64), String(String) }
fn js_number(value: &Value) -> f64 {
    match value {
        Value::Null => 0.0,
        Value::Bool(value) => if *value { 1.0 } else { 0.0 },
        Value::Number(value) => value.as_f64().unwrap_or(f64::NAN),
        Value::String(value) => js_parse_number(value),
        Value::Array(_) => js_parse_number(&js_string(value)),
        Value::Object(_) => f64::NAN,
    }
}
fn js_parse_number(raw: &str) -> f64 {
    let raw = raw.trim_matches(|ch: char| matches!(ch as u32,
        0x9..=0xd | 0x20 | 0xa0 | 0x1680 | 0x2000..=0x200a | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000 | 0xfeff));
    if raw.is_empty() { return 0.0; }
    match raw { "Infinity" | "+Infinity" => return f64::INFINITY, "-Infinity" => return f64::NEG_INFINITY, _ => {} }
    for (prefix, radix) in [("0x",16), ("0X",16), ("0b",2), ("0B",2), ("0o",8), ("0O",8)] {
        if let Some(digits) = raw.strip_prefix(prefix) {
            if digits.is_empty() { return f64::NAN; }
            let mut n = 0.0;
            for digit in digits.chars() {
                if !digit.is_ascii() { return f64::NAN; }
                let Some(digit) = digit.to_digit(radix) else { return f64::NAN; };
                n = n * f64::from(radix) + f64::from(digit);
            }
            return n;
        }
    }
    if raw.chars().any(|ch| !ch.is_ascii_digit() && !['+','-','.','e','E'].contains(&ch)) { return f64::NAN; }
    raw.parse().unwrap_or(f64::NAN)
}
fn js_number_string(n: f64) -> String {
    if n.is_nan() { return "NaN".into(); }
    if n == f64::INFINITY { return "Infinity".into(); }
    if n == f64::NEG_INFINITY { return "-Infinity".into(); }
    if n == 0.0 { return "0".into(); }
    if n.fract() == 0.0 && n.abs() < 1e21 { return format!("{n:.0}"); }
    if n.abs() >= 1e-6 && n.abs() < 1e21 { return n.to_string(); }
    let result = serde_json::Number::from_f64(n).unwrap().to_string();
    if let Some((mantissa, exponent)) = result.split_once('e') {
        let exponent: i32 = exponent.parse().unwrap();
        return format!("{}e{}{exponent}", mantissa.trim_end_matches(".0"), if exponent >= 0 { "+" } else { "" });
    }
    result
}
fn js_string(value: &Value) -> String {
    match value {
        Value::String(value) => value.clone(),
        Value::Null => "null".into(),
        Value::Bool(value) => value.to_string(),
        Value::Number(_) => js_number_string(js_number(value)),
        Value::Object(_) => "[object Object]".into(),
        Value::Array(values) => values.iter().map(|v| if v.is_null() { String::new() } else { js_string(v) }).collect::<Vec<_>>().join(","),
    }
}
impl JsPrimitive {
    fn from(value: &Value) -> Self {
        match value {
            Value::String(_) | Value::Array(_) | Value::Object(_) => Self::String(js_string(value)),
            _ => Self::Number(js_number(value)),
        }
    }
    fn number(&self) -> f64 { match self { Self::Number(n) => *n, Self::String(s) => js_parse_number(s) } }
    fn string(&self) -> String { match self { Self::Number(n) => js_number_string(*n), Self::String(s) => s.clone() } }
    fn add(&self, other: &Self) -> Self {
        if matches!(self, Self::String(_)) || matches!(other, Self::String(_)) { Self::String(format!("{}{}", self.string(), other.string())) }
        else { Self::Number(self.number() + other.number()) }
    }
}
fn tables() -> Result<&'static Value, String> {
    static TABLES: OnceLock<Result<Value, String>> = OnceLock::new();
    TABLES
        .get_or_init(|| {
            let value: Value = serde_json::from_str(include_str!(
                "../resources/bazi/interpretation-source-tables.json"
            ))
            .map_err(|e| format!("Invalid Bazi source tables: {e}"))?;
            for name in ["wuxing", "geju", "tiaohou", "zage", "fenye"] {
                if !value[name].is_object() {
                    return Err(format!("Missing Bazi source table {name}"));
                }
            }
            Ok(value)
        })
        .as_ref()
        .map_err(Clone::clone)
}
fn label<'a>(t: &'a Value, element: &str) -> &'a str {
    text(&t["geju"]["EL_LABEL"][element])
}
fn relation<'a>(t: &'a Value, kind: &str, element: &str) -> &'a str {
    text(&t["geju"][kind][element])
}
fn option_number(params: &Value, key: &str, default: f64) -> Result<f64, String> {
    match params.get(key).filter(|v| !v.is_null()) {
        None => Ok(default),
        Some(v) => Ok(js_number(v)),
    }
}
fn validate_columns(four: &Value) -> Result<(), String> {
    for p in PILLARS {
        let stem = &four[p]["stem"];
        let branch = &four[p]["branch"];
        if !STEMS.contains(&text(&stem["cell"])) || !ELEMENTS.contains(&text(&stem["element"])) {
            return Err(format!("Invalid Bazi interpretation {p} stem"));
        }
        if !BRANCHES.contains(&text(&branch["cell"]))
            || !ELEMENTS.contains(&text(&branch["element"]))
        {
            return Err(format!("Invalid Bazi interpretation {p} branch"));
        }
        let hidden = four[p]["stemInBranch"]
            .as_array()
            .ok_or_else(|| format!("Missing {p} hidden stems"))?;
        if hidden.is_empty()
            || hidden.iter().any(|s| {
                !STEMS.contains(&text(&s["cell"]))
                    || !ELEMENTS.contains(&text(&s["element"]))
                    || text(&s["relative"]).is_empty()
            })
        {
            return Err(format!("Invalid {p} hidden stems"));
        }
    }
    Ok(())
}
fn fenye(four: &Value, params: &Value, t: &Value) -> Result<Value, String> {
    if params.get("daysAfterJie").is_none_or(Value::is_null) {
        return Ok(Value::Null);
    }
    let day = option_number(params, "daysAfterJie", 0.0)?.max(0.0);
    let version = if params["fenyeVersion"] == "fajue" {
        "fajue"
    } else {
        "common"
    };
    let month = text(&four["month"]["branch"]["cell"]);
    let table = if version == "fajue" {
        "FENYE_FAJUE"
    } else {
        "FENYE_COMMON"
    };
    let raw = array(&t["fenye"][table][month]);
    if raw.is_empty() {
        return Err("Missing original FenYe month table".into());
    }
    let mut cum = 0.0;
    let segments: Vec<Value> = raw.iter().enumerate().map(|(i,row)|{
        let start=cum; let days=number(&row[1]); cum+=days;
        json!({"gan":row[0],"days":days,"start":start,"end":cum,"pos":if i==0 {"余气"}else if i==raw.len()-1 {"本气"}else{"中气"}})
    }).collect();
    let ruler = segments
        .iter()
        .find(|s| day < number(&s["end"]))
        .unwrap_or_else(|| segments.last().unwrap())
        .clone();
    Ok(
        json!({"version":version,"versionLabel":t["fenye"]["VERSION_LABEL"][version],"monthZhi":month,"daysAfterJie":round1(day),"segments":segments,"ruler":ruler}),
    )
}
/// 参考核心 `season`：月令五行旺相休囚死（夹具用「王」字形）。
pub fn season_states(four: &Value) -> Value {
    let Ok(t) = tables() else { return Value::Null };
    let wx = &t["wuxing"];
    let day_el = text(&four["day"]["stem"]["element"]);
    let mon = text(&four["month"]["branch"]["cell"]);
    let season = if day_el == "Earth" && has(&wx["KU_ZHI"], mon) {
        "siji"
    } else {
        text(&wx["BRANCH_SEASON"][mon])
    };
    let zh = |el: &str| -> &'static str {
        match el {
            "Metal" => "金", "Wood" => "木", "Water" => "水", "Fire" => "火", "Earth" => "土",
            _ => "?",
        }
    };
    let mut out = serde_json::Map::new();
    for el in ["Metal", "Water", "Wood", "Fire", "Earth"] {
        // 参考核心：土旺四季，不论季节恒为「王」。
        let state = if el == "Earth" { "王" } else { text(&wx["SEASON_STATE"][season][el]) };
        let glyph = if state == "旺" { "王" } else { state };
        out.insert(zh(el).to_string(), serde_json::json!(glyph));
    }
    Value::Object(out)
}

fn dimensions(four: &Value, t: &Value) -> Value {
    let wx = &t["wuxing"];
    let day_el = text(&four["day"]["stem"]["element"]);
    let day_gan = text(&four["day"]["stem"]["cell"]);
    let mon = text(&four["month"]["branch"]["cell"]);
    let season = if day_el == "Earth" && has(&wx["KU_ZHI"], mon) {
        "siji"
    } else {
        text(&wx["BRANCH_SEASON"][mon])
    };
    let state = text(&wx["SEASON_STATE"][season][day_el]);
    let got = state == "旺" || state == "相";
    let de_ling = json!({"state":state,"score":wx["STATE_SCORE"][state],"got":got});
    let mut roots = Vec::new();
    let mut root_score = 0.0;
    for pk in PILLARS {
        let pillar = &four[pk];
        let zhi = text(&pillar["branch"]["cell"]);
        if let Some(idx) = array(&pillar["stemInBranch"])
            .iter()
            .position(|s| text(&s["element"]) == day_el)
        {
            let kind =
                if text(&wx["LU_ZHI"][day_gan]) == zhi || text(&wx["REN_ZHI"][day_gan]) == zhi {
                    "禄刃"
                } else if idx == 0 {
                    if has(&wx["KU_ZHI"], zhi) {
                        "本气库"
                    } else {
                        "本气"
                    }
                } else if text(&wx["CHANG_SHENG_ZHI"][day_gan]) == zhi {
                    "长生"
                } else if idx == 1 {
                    "中气"
                } else {
                    "余气"
                };
            let score = number(&wx["ROOT_SCORE"][kind]) * if pk == "month" { 2.0 } else { 1.0 };
            root_score += score;
            roots
                .push(json!({"pillar":wx["PILLAR_CN"][pk],"branch":zhi,"type":kind,"score":score}));
        }
    }
    let helpers:Vec<_>=["year","month","time"].into_iter().filter_map(|pk|{
        let stem=&four[pk]["stem"]; let rel=text(&stem["relative"]);
        if ["印","枭","比","劫"].contains(&rel) { Some(json!({"pillar":text(&wx["PILLAR_CN"][pk]).replace("支","干"),"gan":stem["cell"],"rel":rel})) }else{None}
    }).collect();
    let summary = format!(
        "{}令({})·{}·{}",
        if got { "得" } else { "失" },
        state,
        if roots.is_empty() {
            "不得地".into()
        } else {
            format!("得地({}根)", roots.len())
        },
        if helpers.is_empty() {
            "不得势".into()
        } else {
            format!("得势({}透)", helpers.len())
        }
    );
    json!({"deLing":de_ling,"deDi":{"roots":roots,"score":(root_score+0.5).floor()},"deShi":{"count":helpers.len(),"stems":helpers,"score":helpers.len()*20},"summary":summary})
}
fn wuxing(four: &Value, params: &Value, fen: &Value, t: &Value) -> Result<Value, String> {
    let mut weights = t["wuxing"]["DEFAULT_WEIGHTS"]
        .as_object()
        .ok_or("Missing source weights")?
        .clone();
    if let Some(extra) = params.get("weights") {
        match extra {
            Value::Object(extra) => weights.extend(extra.clone()),
            Value::Array(extra) => weights.extend(extra.iter().enumerate().map(|(i,v)| (i.to_string(),v.clone()))),
            Value::String(extra) => {
                if extra.chars().any(|ch| ch.len_utf16() != 1) {
                    return Err("Bazi weights string creates unpaired UTF-16 properties; supply an object".into());
                }
                weights.extend(extra.chars().enumerate().map(|(i,v)| (i.to_string(),json!(v.to_string()))));
            },
            _ => {},
        }
    }
    let tg = JsPrimitive::from(&weights["tianGan"]);
    let hidden = ["cangBenQi", "cangZhongQi", "cangYuQi"].map(|name| {
        let value = if weights[name].is_null() { &weights["cangYuQi"] } else { &weights[name] };
        js_number(value)
    });
    let mult = js_number(&weights["monthMult"]);
    let fenye = params["cangVersion"] == "fenye";
    let ruler = if !fen.is_null() {
        text(&fen["ruler"]["gan"])
    } else {
        text(&params["siLingGan"])
    };
    let mut raw: [JsPrimitive; 5] = std::array::from_fn(|_| JsPrimitive::Number(0.0));
    for p in PILLARS {
        if let Some(i) = ELEMENTS
            .iter()
            .position(|e| *e == text(&four[p]["stem"]["element"]))
        {
            raw[i] = raw[i].add(&tg);
        }
        for (i, s) in array(&four[p]["stemInBranch"]).iter().enumerate() {
            if let Some(el) = ELEMENTS.iter().position(|e| *e == text(&s["element"])) {
                let m = if p != "month" {
                    1.0
                } else if fenye && !ruler.is_empty() && text(&s["cell"]) != ruler {
                    1.0
                } else {
                    mult
                };
                raw[el] = raw[el].add(&JsPrimitive::Number(hidden[i.min(2)] * m));
            }
        }
    }
    let total = raw.iter().fold(JsPrimitive::Number(0.0), |sum,v| sum.add(v));
    let total_number = total.number();
    let total = if matches!(&total, JsPrimitive::Number(n) if *n == 0.0 || n.is_nan()) { 1.0 } else { total_number };
    let scores:Vec<_>=ELEMENTS.iter().enumerate().map(|(i,e)|json!({"key":e,"label":label(t,e),"score":round1(raw[i].number()),"percent":round1(raw[i].number()/total*100.0)})).collect();
    let mut sorted: Vec<_> = (0..5).collect();
    sorted.sort_by(|a, b| {
        let difference = round1(raw[*b].number()) - round1(raw[*a].number());
        difference.partial_cmp(&0.0).unwrap_or(std::cmp::Ordering::Equal)
    });
    let day = text(&four["day"]["stem"]["element"]);
    let di = ELEMENTS
        .iter()
        .position(|e| *e == day)
        .ok_or("Invalid day element")?;
    let yin = relation(t, "GEN_BY", day);
    let yi = ELEMENTS
        .iter()
        .position(|e| *e == yin)
        .ok_or("Missing original GEN_BY element")?;
    let same = raw[yi].add(&raw[di]).number();
    let ratio = same / total;
    let strong = option_number(params, "strongCut", 0.55)?;
    let weak = option_number(params, "weakCut", 0.45)?;
    let verdict = if ratio > strong {
        "身强"
    } else if ratio < weak {
        "身弱"
    } else {
        "中和"
    };
    Ok(
        json!({"scores":scores,"total":round1(total),"dominant":label(t,ELEMENTS[sorted[0]]),"weakest":label(t,ELEMENTS[sorted[4]]),"dayMaster":{"element":label(t,day),"same":round1(same),"other":round1(total-same),"samePercent":round1(ratio*100.0),"verdict":verdict},"dimensions":dimensions(four,t),"weights":weights,"cangVersion":if fenye {"fenye"}else{"common"},"method":if fenye {"分野加权"}else{"通行示例"}}),
    )
}
fn geju(four: &Value, params: &Value, t: &Value) -> Value {
    let hidden = array(&four["month"]["stemInBranch"]);
    let benqi = &hidden[0];
    let day = text(&four["day"]["stem"]["cell"]);
    let month = text(&four["month"]["branch"]["cell"]);
    let exposed: Vec<_> = ["year", "month", "time"]
        .iter()
        .map(|p| text(&four[*p]["stem"]["cell"]))
        .collect();
    if params["luRenGe"] == "benqi" {
        // v3.17.0 禄刃定格=按月令本气比劫：本气比肩即建禄格、劫财即阳刃格（先决），其余直接走透干取格。
        let benqi_rel = text(&benqi["relative"]);
        if benqi_rel == "比" {
            return json!({"name":"建禄格","tenGod":"比","gan":benqi["cell"],"via":"月令本气比肩"});
        }
        if benqi_rel == "劫" {
            return json!({"name":"阳刃格","tenGod":"劫","gan":benqi["cell"],"via":"月令本气劫财"});
        }
        return geju_by_tou(hidden, benqi, &exposed, t);
    }
    if !day.is_empty() && !month.is_empty() && month == text(&t["wuxing"]["LU_ZHI"][day]) {
        return json!({"name":"建禄格","tenGod":"比","gan":day,"via":"月令禄位"});
    }
    let blade = match (day, month) {
        ("甲", "卯") => "乙",
        ("丙", "午") => "丁",
        ("戊", "午") => "己",
        ("庚", "酉") => "辛",
        ("壬", "子") => "癸",
        _ => "",
    };
    if !blade.is_empty() {
        return json!({"name":"阳刃格","tenGod":"劫","gan":blade,"via":"月令刃位"});
    }
    let is_peer = |stem: &Value| matches!(text(&stem["relative"]), "比" | "劫");
    if is_peer(benqi) {
        if !matches!(month, "辰" | "戌" | "丑" | "未") {
            return json!({"name":"月劫格","tenGod":"劫","gan":benqi["cell"],"via":"月令本气劫财(阴干无刃)","lujie":true});
        }
        let others = hidden.iter().skip(1).filter(|stem| !is_peer(stem));
        if let Some(stem) = others.clone().find(|stem| exposed.contains(&text(&stem["cell"]))) {
            return geju_from_stem(stem, "杂气透干", t);
        }
        if let Some(stem) = others.into_iter().next() {
            return geju_from_stem(stem, "杂气暗藏", t);
        }
    }
    geju_by_tou(hidden, benqi, &exposed, t)
}

fn geju_by_tou(hidden: &[Value], benqi: &Value, exposed: &[&str], t: &Value) -> Value {
    let exposed_base = exposed.contains(&text(&benqi["cell"]));
    let mut source = benqi;
    let mut via = if exposed_base {
        "本气透干"
    } else {
        "本气暗藏"
    };
    if !exposed_base {
        if let Some(i) = hidden.iter().enumerate().find_map(|(i, c)| {
            if i > 0 && exposed.contains(&text(&c["cell"])) {
                Some(i)
            } else {
                None
            }
        }) {
            source = &hidden[i];
            via = if i == hidden.len() - 1 {
                "余气透干"
            } else {
                "中气透干"
            };
        }
    }
    geju_from_stem(source, via, t)
}

fn geju_from_stem(source: &Value, via: &str, t: &Value) -> Value {
    let rel = text(&source["relative"]);
    let name = text(&t["geju"]["GE_NAME"][rel]);
    let name = if !name.is_empty() {
        name.to_owned()
    } else if !rel.is_empty() {
        format!("{rel}格")
    } else {
        "未定".into()
    };
    json!({"name":name,"tenGod":rel,"gan":source["cell"],"via":via})
}

fn geju_kind(ge: &Value) -> &str {
    if ge["lujie"] == true {
        "比"
    } else {
        text(&ge["tenGod"])
    }
}
fn fuyi(four: &Value, stat: &Value, t: &Value) -> Value {
    let day = text(&four["day"]["stem"]["element"]);
    let yin = relation(t, "GEN_BY", day);
    let shi = relation(t, "GEN", day);
    let cai = relation(t, "KE", day);
    let guan = relation(t, "KE_BY", day);
    let verdict = text(&stat["dayMaster"]["verdict"]);
    let (xi, ji, note) = match verdict {
        "身强" => (
            vec![shi, cai, guan],
            vec![yin, day],
            "身强宜泄耗克：喜食伤泄、财耗、官杀克；忌印生、比劫助。",
        ),
        "身弱" => (
            vec![yin, day],
            vec![shi, cai, guan],
            "身弱宜生扶：喜印生、比劫助；忌食伤泄、财耗、官杀克。",
        ),
        _ => (
            vec![shi],
            vec![],
            "中和近衡：宜流通（食伤泄秀／通关），或从格局、调候定用。",
        ),
    };
    json!({"school":"扶抑派","verdict":verdict,"xi":xi.iter().map(|e|label(t,e)).collect::<Vec<_>>(),"ji":ji.iter().map(|e|label(t,e)).collect::<Vec<_>>(),"note":note})
}
fn tiaohou(four: &Value, t: &Value) -> Value {
    let day = text(&four["day"]["stem"]["cell"]);
    let month = text(&four["month"]["branch"]["cell"]);
    let yong = &t["tiaohou"]["TIAOHOU"][day][month];
    json!({"school":"调候派","version":"速查版","climate":t["tiaohou"]["CLIMATE"][month],"monthZhi":month,"yong":yong,"primary":yong[0]})
}
fn score(stat: &Value, e: &str) -> f64 {
    array(&stat["scores"])
        .iter()
        .find(|s| text(&s["key"]) == e)
        .map(|s| number(&s["percent"]))
        .unwrap_or(0.0)
}
fn bingyao(four: &Value, stat: &Value, t: &Value) -> Value {
    let day = text(&four["day"]["stem"]["element"]);
    let verdict = text(&stat["dayMaster"]["verdict"]);
    let elements = match verdict {
        "身强" => vec![relation(t, "GEN_BY", day), day],
        "身弱" => vec![
            relation(t, "GEN", day),
            relation(t, "KE", day),
            relation(t, "KE_BY", day),
        ],
        _ => return Value::Null,
    };
    let mut best = -1.0;
    let mut bing = "";
    for e in elements {
        let s = score(stat, e);
        if s > best {
            best = s;
            bing = e;
        }
    }
    if bing.is_empty() || best < 15.0 {
        return Value::Null;
    }
    let yao = relation(t, "KE_BY", bing);
    let note = format!(
        "局病在{}({}%{})，取{}制病为药。",
        label(t, bing),
        best,
        if verdict == "身强" {
            "·助身太过"
        } else {
            "·克泄耗太过"
        },
        label(t, yao)
    );
    json!({"school":"病药派","xi":[label(t,yao)],"ji":[label(t,bing)],"note":note})
}
fn tongguan(stat: &Value, t: &Value) -> Value {
    let mut best: Option<(f64, &str, &str, &str, f64, f64)> = None;
    for a in ELEMENTS {
        let b = relation(t, "KE", a);
        let guan = relation(t, "GEN", a);
        let (sa, sb, sg) = (score(stat, a), score(stat, b), score(stat, guan));
        if sa >= 18.0 && sb >= 18.0 && (sa - sb).abs() <= 18.0 && sg < sa.min(sb) {
            let need = sa.min(sb) - sg;
            if best.as_ref().is_none_or(|b| need > b.0) {
                best = Some((need, a, b, guan, sa, sb));
            }
        }
    }
    match best {
        None => Value::Null,
        Some((_, a, b, g, sa, sb)) => {
            json!({"school":"通关派","xi":[label(t,g)],"ji":[label(t,relation(t,"KE_BY",g))],"note":format!("{}{}交战({}%/{}%)，取{}通关（{}生{}生{}）；忌{}夺通关。",label(t,a),label(t,b),sa,sb,label(t,g),label(t,a),label(t,g),label(t,b),label(t,relation(t,"KE_BY",g)))})
        }
    }
}

fn bian_ge(four: &Value, stat: &Value, t: &Value) -> Value {
    let day = text(&four["day"]["stem"]["element"]);
    let gan = text(&four["day"]["stem"]["cell"]);
    // Non-finite intermediate percentages serialize as null. The original
    // helper evaluates this comparison before JSON serialization, with NaN.
    let same = stat["dayMaster"]["samePercent"].as_f64().unwrap_or(f64::NAN);
    let root = PILLARS
        .iter()
        .any(|p| text(&four[*p]["stemInBranch"][0]["element"]) == day);
    let mut out = Vec::new();
    if same >= 85.0 && root {
        out.push(json!({"type":"专旺/从强","name":t["geju"]["ZHUAN_WANG"][day],"cond":format!("同党{same}%·日主成势"),"yong":"顺势（印·比·食伤泄秀）","bei":"官杀（逆势引战）","note":"须地支会方/会局、无克破方为真专旺，请复核。"}));
    } else if same <= 12.0 && !root {
        let (shi, cai, guan) = (
            relation(t, "GEN", day),
            relation(t, "KE", day),
            relation(t, "KE_BY", day),
        );
        let values = [score(stat, shi), score(stat, cai), score(stat, guan)];
        let mx = values.iter().copied().fold(f64::NEG_INFINITY, f64::max);
        let mn = values.iter().copied().fold(f64::INFINITY, f64::min);
        if mn >= 15.0 && mx - mn <= 12.0 {
            out.push(json!({"type":"从势","name":"从势格","cond":format!("同党{same}%·食{}%财{}%官杀{}%三势均停",values[0],values[1],values[2]),"yong":format!("顺三势·以{}(财)通关（食伤生财、财生官杀）",label(t,cai)),"bei":"印·比劫（破从）","note":"从势须三势均旺无一独大；若一势独旺则依从儿/从财/从杀论，请复核。"}));
        } else {
            let mut candidates = [("从儿格", shi), ("从财格", cai), ("从杀格", guan)];
            candidates.sort_by(|a, b| score(stat, b.1).total_cmp(&score(stat, a.1)));
            out.push(json!({"type":"从弱","name":candidates[0].0,"cond":format!("同党{same}%·日主无本气根"),"yong":format!("顺{}之势",label(t,candidates[0].1)),"bei":"印·比劫（破从）","note":"真从须印比无根不现；尚有微根为假从，逢帮身运败，请复核。"}));
        }
    }
    let mut desc = ELEMENTS.map(|e| (e, score(stat, e)));
    desc.sort_by(|a, b| b.1.total_cmp(&a.1));
    let ((a, pa), (b, pb), (_, pc)) = (desc[0], desc[1], desc[2]);
    if pb >= 35.0 && pa + pb >= 85.0 && pc <= 8.0 && (day == a || day == b) {
        let (la, lb) = (label(t, a), label(t, b));
        if relation(t, "GEN", a) == b || relation(t, "GEN", b) == a {
            let mother = if relation(t, "GEN", a) == b { a } else { b };
            let child = relation(t, "GEN", mother);
            out.push(json!({"type":"两神成象","name":format!("{}{}相生两象",label(t,mother),label(t,child)),"cond":format!("{la}{pa}%·{lb}{pb}%·余行近无"),"yong":"两行流通为用（顺其气势）","bei":"第三行破象（尤忌克泄交加）","note":"相生两象贵在纯粹流通；行运引出第三行即破象，请复核。"}));
        } else {
            let attacker = if relation(t, "KE", a) == b { a } else { b };
            let middle = relation(t, "GEN", attacker);
            out.push(json!({"type":"两神成象","name":format!("{la}{lb}相成两象"),"cond":format!("{la}{pa}%·{lb}{pb}%·两行相战"),"yong":format!("取{}通关（{}生{}生{}）",label(t,middle),label(t,attacker),label(t,middle),label(t,relation(t,"KE",attacker))),"bei":"无通关而两行交战","note":"相克两象须食伤或印通关成象；通关神被夺即破，请复核。"}));
        }
    }
    for (p, pos) in [("month", "月干"), ("time", "时干")] {
        let target = text(&four[p]["stem"]["cell"]);
        let key = format!("{gan}{target}");
        let element = text(&t["geju"]["WU_HE"][&key]);
        if !element.is_empty() {
            let got = text(&four["month"]["stemInBranch"][0]["element"]) == element;
            out.push(json!({"type":"化气","name":format!("{gan}{target}合化{}",label(t,element)),"cond":format!("日干合{pos}·{}",if got {"化神当令"}else{"化神未必得令"}),"yong":format!("生扶{}",label(t,element)),"bei":format!("克泄{}",label(t,element)),"note":if got {"化神当令近真化；须无争合、无克破方成。"}else{"化神未得令恐假化，待运补化神，请复核。"}}));
        }
    }
    if out.is_empty() {
        Value::Null
    } else {
        json!(out)
    }
}
fn geju_yong(four: &Value, ge: &Value, t: &Value) -> Value {
    let day = text(&four["day"]["stem"]["element"]);
    let yin = relation(t, "GEN_BY", day);
    let shi = relation(t, "GEN", day);
    let cai = relation(t, "KE", day);
    let guan = relation(t, "KE_BY", day);
    let (xi, ji, note) = match geju_kind(ge) {
        "官" => (
            vec![cai, yin],
            vec![shi],
            "正官格顺用：财生官、印护身；忌伤官见官、刑冲。",
        ),
        "杀" => (
            vec![shi, yin],
            vec![cai],
            "七杀格逆用：食神制杀、印化杀；忌财党生杀攻身。",
        ),
        "财" => (
            vec![shi, guan],
            vec![day],
            "财格顺用：食伤生财、官护财；忌比劫夺财。",
        ),
        "才" => (
            vec![shi, guan],
            vec![day],
            "偏财格顺用：食伤生财、官护财；忌比劫夺财。",
        ),
        "印" => (vec![guan], vec![cai], "正印格顺用：官杀生印；忌财坏印。"),
        "枭" => (vec![cai], vec![yin], "偏印格逆用：财制枭；忌枭夺食。"),
        "食" => (
            vec![cai],
            vec![yin],
            "食神格顺用：财泄食、身旺有气；忌枭印夺食。",
        ),
        "伤" => (
            vec![yin, cai],
            vec![guan],
            "伤官格逆用：伤官配印、伤官生财；忌伤官见官。",
        ),
        "比" => (
            vec![guan, shi, cai],
            vec![day],
            "禄劫不立格：另取官杀/食伤/财为用；忌比劫再成群。",
        ),
        "劫" => (
            vec![guan, shi],
            vec![day],
            "阳刃格逆用：官杀制刃、食伤泄秀；忌群刃无制。",
        ),
        _ => return Value::Null,
    };
    let xi: Vec<_> = xi.iter().map(|e| label(t, e)).collect();
    let ji: Vec<_> = ji
        .iter()
        .map(|e| label(t, e))
        .filter(|e| !xi.contains(e))
        .collect();
    json!({"school":"格局派","xi":xi,"ji":ji,"note":format!("{}·相神 {}。{note}",text(&ge["name"]),xi.join("·"))})
}
struct Break {
    gan: String,
    element: String,
    why: String,
}
fn cheng_bai(four: &Value, ge: &Value, yong: &Value, t: &Value) -> Value {
    let exposed: Vec<_> = ["year", "month", "time"]
        .iter()
        .map(|p| &four[*p]["stem"])
        .collect();
    let hidden: Vec<_> = PILLARS
        .iter()
        .map(|p| text(&four[*p]["stemInBranch"][0]["element"]))
        .collect();
    let god = geju_kind(ge);
    let mut breaks = Vec::new();
    let rule = &t["geju"]["GE_JI"][god];
    if !rule.is_null() {
        for stem in &exposed {
            if has(&rule["rels"], text(&stem["relative"])) {
                breaks.push(Break {
                    gan: text(&stem["cell"]).into(),
                    element: text(&stem["element"]).into(),
                    why: text(&rule["why"]).into(),
                });
            }
        }
    }
    if god == "杀" {
        let has_shi = exposed
            .iter()
            .any(|s| ["食", "伤"].contains(&text(&s["relative"])));
        if !has_shi {
            for s in exposed
                .iter()
                .filter(|s| ["财", "才"].contains(&text(&s["relative"])))
            {
                breaks.push(Break {
                    gan: text(&s["cell"]).into(),
                    element: text(&s["element"]).into(),
                    why: "财党生杀攻身（无食制）".into(),
                });
            }
        }
    }
    if god == "劫" {
        let control = exposed
            .iter()
            .any(|s| ["官", "杀", "食", "伤"].contains(&text(&s["relative"])))
            || hidden.contains(&relation(t, "KE_BY", text(&four["day"]["stem"]["element"])));
        if !control {
            breaks.push(Break {
                gan: "".into(),
                element: "".into(),
                why: "刃旺无制（官杀食伤俱缺）".into(),
            });
        }
    }
    if god == "比" {
        let count = exposed
            .iter()
            .filter(|s| ["比", "劫"].contains(&text(&s["relative"])))
            .count();
        let control = exposed
            .iter()
            .any(|s| ["官", "杀", "财", "才", "食", "伤"].contains(&text(&s["relative"])));
        if count >= 2 && !control {
            breaks.push(Break {
                gan: "".into(),
                element: "".into(),
                why: "比劫成群无泄无克".into(),
            });
        }
    }
    let month = text(&four["month"]["branch"]["cell"]);
    let others: Vec<_> = ["year", "day", "time"]
        .iter()
        .map(|p| text(&four[*p]["branch"]["cell"]))
        .collect();
    let clash = others.contains(&text(&t["geju"]["ZHI_CHONG"][month]));
    let punish = array(&t["geju"]["ZHI_XING"][month])
        .iter()
        .any(|x| others.contains(&text(x)));
    if clash || punish {
        breaks.push(Break {
            gan: "".into(),
            element: "".into(),
            why: format!("月令{month}逢{}", if clash { "冲" } else { "刑" }),
        });
    }
    let xi_elements: Vec<_> = array(&yong["xi"])
        .iter()
        .filter_map(|e| ELEMENTS.iter().find(|el| label(t, el) == text(e)).copied())
        .collect();
    let mut xiang = Value::Null;
    if let Some(stem) = exposed
        .iter()
        .find(|s| xi_elements.contains(&text(&s["element"])))
    {
        xiang = json!({"how":"透干","gan":stem["cell"],"el":label(t,text(&stem["element"]))});
    } else if let Some(element) = xi_elements.iter().find(|e| hidden.contains(e)) {
        xiang = json!({"how":"本气藏支","gan":"","el":label(t,element)});
    }
    let all_stems: Vec<_> = PILLARS
        .iter()
        .map(|p| text(&four[*p]["stem"]["cell"]))
        .collect();
    let mut rescues = Vec::new();
    for b in &breaks {
        if b.gan.is_empty() {
            continue;
        }
        let partner = text(&t["geju"]["GAN_HE_PAIR"][&b.gan]);
        if all_stems.iter().any(|s| *s != b.gan && *s == partner) {
            rescues.push(format!("{}被{partner}合去", b.gan));
            continue;
        }
        if let Some(stem) = exposed.iter().find(|s| {
            relation(t, "KE", text(&s["element"])) == b.element && text(&s["cell"]) != b.gan
        }) {
            rescues.push(format!(
                "{}({})克制{}",
                text(&stem["cell"]),
                label(t, text(&stem["element"])),
                b.gan
            ));
        }
    }
    let whys: Vec<_> = breaks.iter().map(|b| b.why.clone()).collect();
    let (verdict, reason) = if !breaks.is_empty() {
        if !rescues.is_empty() {
            (
                "败中复成",
                format!("{}；幸 {}，破而有救。", whys.join("、"), rescues.join("、")),
            )
        } else {
            ("破格", format!("{}，忌神坏格无救。", whys.join("、")))
        }
    } else if !xiang.is_null() {
        let stem = text(&xiang["gan"]);
        (
            "成格",
            format!(
                "相神{}{}{}得力，格局有成。",
                text(&xiang["el"]),
                text(&xiang["how"]),
                if stem.is_empty() {
                    "".into()
                } else {
                    format!("({stem})")
                }
            ),
        )
    } else {
        (
            "待复核",
            "无明显破格忌神，然相神不透不藏、得力与否待参旺衰。".into(),
        )
    };
    json!({"verdict":verdict,"reason":reason,"breaks":whys,"rescues":rescues,"xiang":xiang,"note":"按透干十神/月令刑冲机械判定，会合牵制之细致变化请人工复核。"})
}

fn broken(pairs: &[(bool, &str)]) -> Vec<String> {
    pairs
        .iter()
        .filter(|p| p.0)
        .map(|p| p.1.to_owned())
        .collect()
}
fn push_virtual(out: &mut Vec<Value>, name: &str, cond: String, broken: Vec<String>, note: &str) {
    out.push(json!({"name":name,"cond":cond,"note":note,"group":"虚邀暗冲","quality":if broken.is_empty(){"真"}else{"假"},"broken":broken}));
}
fn zage(four: &Value, t: &Value) -> Value {
    let table = &t["zage"];
    let stems: Vec<_> = PILLARS
        .iter()
        .map(|p| text(&four[*p]["stem"]["cell"]))
        .collect();
    let zhis: Vec<_> = PILLARS
        .iter()
        .map(|p| text(&four[*p]["branch"]["cell"]))
        .collect();
    let day_gan = text(&four["day"]["stem"]["cell"]);
    let day_gz = format!("{}{}", day_gan, text(&four["day"]["branch"]["cell"]));
    let time_gz = format!(
        "{}{}",
        text(&four["time"]["stem"]["cell"]),
        text(&four["time"]["branch"]["cell"])
    );
    let has_z = |z: &str| zhis.contains(&z);
    let has_g = |g: &str| stems.contains(&g);
    let cnt = |z: &str| zhis.iter().filter(|x| **x == z).count();
    let mut out = Vec::new();
    let unique_stems: BTreeSet<_> = stems.iter().collect();
    let unique_zhis: BTreeSet<_> = zhis.iter().collect();
    if unique_stems.len() == 1 {
        out.push(
            json!({"name":"天元一气格","cond":"四天干相同","note":"纯而有用为贵，全看地支配合。"}),
        );
    }
    if unique_zhis.len() == 1 {
        out.push(json!({"name":"地支一气格","cond":"四地支相同","note":"一气专纯，最忌冲破。"}));
    }
    if unique_stems.len() == 2 {
        out.push(json!({"name":"两干不杂格","cond":"四柱天干仅两干交互","note":"清纯为贵。"}));
    }
    let mut elements = BTreeSet::new();
    for p in PILLARS {
        elements.insert(text(&four[p]["stem"]["element"]));
        elements.insert(text(&four[p]["branch"]["element"]));
    }
    if elements.len() == 5 {
        out.push(json!({"name":"五行俱足格","cond":"五行齐全流通","note":"周流不滞为贵。"}));
    }
    if has(&table["RI_DE"], &day_gz) {
        out.push(json!({"name":"日德格","cond":format!("日柱{day_gz}"),"note":"喜身旺，忌刑冲、忌叠魁罡。"}));
    }
    if has(&table["RI_GUI"], &day_gz) {
        out.push(json!({"name":"日贵格","cond":format!("日坐天乙（{day_gz}）"),"note":"忌刑冲破害、空亡。"}));
    }
    if has(&table["FU_DE_XIU"], &day_gz) {
        out.push(json!({"name":"福德秀气格","cond":format!("日柱{day_gz}"),"note":"喜身旺有制。"}));
    }
    if has(&table["JIN_SHEN"], &time_gz) {
        out.push(json!({"name":"金神格","cond":format!("时柱{time_gz}"),"note":"需火制：喜火炼、忌水。"}));
    }
    if ["庚子", "壬子"].contains(&day_gz.as_str()) && cnt("子") >= 2 {
        push_virtual(
            &mut out,
            "飞天禄马格",
            format!("日{day_gz}·{}子暗冲午中官星", cnt("子")),
            broken(&[(has_z("午"), "午填实"), (has_z("丑"), "子被丑合绊")]),
            "倒冲虚邀：忌午填实、丑合绊子。",
        );
    }
    if ["辛亥", "癸亥"].contains(&day_gz.as_str()) && cnt("亥") >= 2 {
        push_virtual(
            &mut out,
            "飞天禄马格",
            format!("日{day_gz}·{}亥暗冲巳中官星", cnt("亥")),
            broken(&[(has_z("巳"), "巳填实"), (has_z("寅"), "亥被寅合绊")]),
            "倒冲虚邀：忌巳填实、寅合绊亥。",
        );
    }
    if ["庚子", "庚申", "庚辰"].contains(&day_gz.as_str())
        && has_z("申")
        && has_z("子")
        && has_z("辰")
    {
        push_virtual(
            &mut out,
            "井栏叉格",
            format!("日{day_gz}·地支申子辰全"),
            broken(&[
                (has_g("丙") || has_g("丁"), "丙丁显"),
                (has_z("巳") || has_z("午"), "巳午填实"),
            ]),
            "水局虚冲寅午戌官禄：忌丙丁巳午填实。",
        );
    }
    if day_gz == "壬辰" && (cnt("辰") >= 2 || cnt("寅") >= 2) {
        let yin = if cnt("寅") > 0 {
            format!("{}寅", cnt("寅"))
        } else {
            String::new()
        };
        push_virtual(
            &mut out,
            "壬骑龙背格",
            format!("日壬辰·{}辰{yin}", cnt("辰")),
            broken(&[(has_z("戌"), "辰戌冲破局")]),
            "辰多冲戌邀财官主贵，寅多合财主富；忌戌填实相冲。",
        );
    }
    if day_gan == "乙" && time_gz == "丙子" {
        push_virtual(
            &mut out,
            "六乙鼠贵格",
            "乙日丙子时·鼠邀贵气".into(),
            broken(&[
                (
                    has_g("庚") || has_g("辛") || has_z("申") || has_z("酉"),
                    "官杀显",
                ),
                (has_z("午"), "午冲子"),
                (has_z("丑"), "丑合子"),
            ]),
            "忌官杀（庚辛申酉）、午冲、丑合。",
        );
    }
    if day_gan == "辛" && time_gz == "戊子" {
        push_virtual(
            &mut out,
            "六阴朝阳格",
            "辛日戊子时·子中癸邀丙官".into(),
            broken(&[
                (has_g("丙") || has_g("丁"), "丙丁显"),
                (has_z("午"), "午冲填"),
                (has_z("申"), "申破局"),
            ]),
            "忌丙丁官杀显、午冲子、申泄局。",
        );
    }
    if day_gz == "甲子" && time_gz == "甲子" {
        push_virtual(
            &mut out,
            "子遥巳格",
            "甲子日甲子时·子遥合巳中戊丙".into(),
            broken(&[
                (has_g("庚") || has_g("辛"), "庚辛官杀显"),
                (has_z("午"), "午冲子"),
            ]),
            "忌庚辛官杀、午冲。",
        );
    }
    if ["辛丑", "癸丑"].contains(&day_gz.as_str()) && cnt("丑") >= 2 {
        let guan = if day_gan == "辛" {
            has_g("丙") || has_g("丁")
        } else {
            has_g("戊") || has_g("己")
        };
        push_virtual(
            &mut out,
            "丑遥巳格",
            format!("日{day_gz}·{}丑遥合巳中官贵", cnt("丑")),
            broken(&[
                (has_z("子"), "子合丑绊"),
                (has_z("巳"), "巳填实"),
                (guan, "官杀明现"),
            ]),
            "忌子合丑、巳填实、官杀明现。",
        );
    }
    if ["戊", "癸"].contains(&day_gan) && time_gz == "庚申" {
        let guan = if day_gan == "戊" {
            has_g("乙")
        } else {
            has_g("戊")
        };
        push_virtual(
            &mut out,
            "合禄格",
            format!("{day_gan}日庚申时·时禄暗合官星"),
            broken(&[
                (has_z("寅"), "寅冲申"),
                (has_g("丙"), "丙伤庚"),
                (guan, "官星明现"),
            ]),
            "忌寅冲申、丙伤庚、官星填实。",
        );
    }
    let dz = text(&four["day"]["branch"]["cell"]);
    let tz = text(&four["time"]["branch"]["cell"]);
    let di = BRANCHES.iter().position(|z| *z == dz).unwrap();
    let ti = BRANCHES.iter().position(|z| *z == tz).unwrap();
    let diff = (ti + 12 - di) % 12;
    let mid = match diff {
        2 => Some(BRANCHES[(di + 1) % 12]),
        10 => Some(BRANCHES[(di + 11) % 12]),
        _ => None,
    };
    if let Some(mid) = mid {
        let opposite = text(&table["CHONG_OF"][mid]);
        if text(&table["LU_OF"][day_gan]) == mid {
            push_virtual(
                &mut out,
                "拱禄格",
                format!("日支{dz}时支{tz}虚拱禄位{mid}"),
                broken(&[
                    (has_z(mid), &format!("{mid}填实")),
                    (has_z(opposite), &format!("{opposite}冲开拱口")),
                ]),
                "虚拱贵在空处邀禄：忌填实、忌冲。",
            );
        }
        if has(&table["GUI_OF"][day_gan], mid) {
            push_virtual(
                &mut out,
                "拱贵格",
                format!("日支{dz}时支{tz}虚拱天乙{mid}"),
                broken(&[
                    (has_z(mid), &format!("{mid}填实")),
                    (has_z(opposite), &format!("{opposite}冲开拱口")),
                ]),
                "虚拱天乙贵人：忌填实、忌冲。",
            );
        }
    }
    if day_gan == "癸" && time_gz == "甲寅" {
        push_virtual(
            &mut out,
            "刑合格",
            "癸日甲寅时·寅刑巳邀戊官".into(),
            broken(&[
                (has_z("申"), "申冲寅"),
                (has_z("巳"), "巳填实"),
                (has_g("戊") || has_g("己"), "官杀明现"),
            ]),
            "忌申冲寅、巳填实、官杀明现。",
        );
    }
    if day_gan == "甲" && cnt("亥") >= 2 {
        push_virtual(
            &mut out,
            "趋乾格",
            format!("甲日·{}亥聚乾宫", cnt("亥")),
            broken(&[(has_z("巳"), "巳冲亥")]),
            "甲趋乾贵：忌巳冲。",
        );
    }
    if day_gan == "壬" && cnt("寅") >= 2 {
        push_virtual(
            &mut out,
            "趋艮格",
            format!("壬日·{}寅聚艮宫", cnt("寅")),
            broken(&[(has_z("申"), "申冲寅")]),
            "壬趋艮（寅中甲合己、暗邀亥禄）：忌申冲。",
        );
    }
    let month = text(&four["month"]["branch"]["cell"]);
    if ["辰", "戌", "丑", "未"].contains(&month) {
        let store: Vec<_> = array(&four["month"]["stemInBranch"])
            .iter()
            .skip(1)
            .filter(|c| ["财", "才", "官", "杀", "印", "枭"].contains(&text(&c["relative"])))
            .collect();
        if !store.is_empty() {
            let exposed = store.iter().any(|c| has_g(text(&c["cell"])));
            let clash = ["year", "day", "time"]
                .iter()
                .any(|p| text(&four[*p]["branch"]["cell"]) == text(&table["CHONG_OF"][month]));
            let desc = store
                .iter()
                .map(|c| format!("{}({})", text(&c["cell"]), text(&c["relative"])))
                .collect::<Vec<_>>()
                .join("·");
            out.push(json!({"name":"杂气财官格","cond":format!("{month}月库藏{desc}"),"note":if exposed{"库物透出可用。"}else if clash{"库逢冲开，藏物可取。"}else{"喜刑冲开库或透出，库闭则待运。"},"group":"虚邀暗冲","quality":if exposed||clash {"真"}else{"待复核"},"broken":[]}));
        }
    }
    if out.is_empty() {
        Value::Null
    } else {
        json!(out)
    }
}
fn interpretation(four: &Value, stat: &Value, params: &Value, t: &Value) -> Value {
    let ge = geju(four, params, t);
    let fu = fuyi(four, stat, t);
    let th = tiaohou(four, t);
    let bing = bingyao(four, stat, t);
    let tong = tongguan(stat, t);
    let yong = geju_yong(four, &ge, t);
    let mut schools = vec![fu.clone()];
    if !yong.is_null() {
        schools.push(yong.clone());
    }
    if !th.is_null() {
        schools.push(json!({"school":"调候派","xi":th["yong"],"ji":[],"note":format!("{}；{}·{}调候用神。调候以寒暖燥湿论急缓，本派不单列忌神。",text(&th["climate"]),text(&th["school"]),text(&th["version"]))}));
    }
    if !bing.is_null() {
        schools.push(bing.clone());
    }
    if !tong.is_null() {
        schools.push(tong.clone());
    }
    json!({"geju":ge,"chengBai":cheng_bai(four,&ge,&yong,t),"yongshen":fu,"tiaohou":th,"bianGe":bian_ge(four,stat,t),"zaGe":zage(four,t),"bingyao":bing,"tongguan":tong,"gejuYong":yong,"schools":schools})
}

/// Produce the original UI blocks from actual four-column metadata. When
/// supplied, daysAfterJie is elapsed time from the chart to its preceding Jie;
/// it selects the original FenYe ruler. Direct helper options may instead
/// supply siLingGan, matching computeWuxingStrength's public options API.
pub fn compute_bazi_interpretation(columns: &Value, params: &Value) -> Result<Value, String> {
    if !params.is_null() && !params.is_object() {
        return Err("Invalid Bazi interpretation params: expected object".into());
    }
    validate_columns(columns)?;
    let t = tables()?;
    let fen = fenye(columns, params, t)?;
    let wx = wuxing(columns, params, &fen, t)?;
    let ge = interpretation(columns, &wx, params, t);
    Ok(json!({"wuxingStat":wx,"gejuYongShen":ge,"fenYe":fen}))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bazi_columns;
    use std::sync::OnceLock;

    fn oracle() -> &'static Value {
        static CACHE: OnceLock<Value> = OnceLock::new();
        CACHE.get_or_init(|| {
            serde_json::from_str(include_str!("../test-data/bazi-interpretation-oracle.json"))
                .unwrap()
        })
    }
    fn compare(got: &Value, want: &Value, path: &str, id: &str) {
        match (got, want) {
            (Value::Object(got), Value::Object(want)) => {
                assert_eq!(got.len(), want.len(), "{id} {path} field count");
                for (name, value) in want {
                    compare(
                        got.get(name)
                            .unwrap_or_else(|| panic!("{id} {path}/{name} missing")),
                        value,
                        &format!("{path}/{name}"),
                        id,
                    );
                }
            }
            (Value::Array(got), Value::Array(want)) => {
                assert_eq!(got.len(), want.len(), "{id} {path} length");
                for (i, (g, w)) in got.iter().zip(want).enumerate() {
                    compare(g, w, &format!("{path}/{i}"), id);
                }
            }
            (Value::Number(g), Value::Number(w)) => {
                let (g, w) = (g.as_f64().unwrap(), w.as_f64().unwrap());
                assert!((g - w).abs() < 1e-9, "{id} {path}: {g} != {w}");
            }
            _ => assert_eq!(got, want, "{id} {path}"),
        }
    }
    fn verify(group: &str, minimum: usize) {
        let mut count = 0;
        for case in oracle()["cases"].as_array().unwrap() {
            let id = case["id"].as_str().unwrap();
            let selected = match group {
                "fenye" => id.starts_with("fenye-"),
                "options" => {
                    case["params"].as_object().unwrap().len() > 0 && !id.starts_with("fenye-")
                }
                _ => case["params"].as_object().unwrap().is_empty(),
            };
            if !selected {
                continue;
            }
            count += 1;
            let columns =
                bazi_columns::compute_four_columns(&case["calendar"], &case["columnParams"])
                    .unwrap();
            let actual = compute_bazi_interpretation(&columns, &case["params"])
                .unwrap_or_else(|e| panic!("{id}: {e}"));
            compare(&actual, &case["expected"], "", id);
        }
        assert!(count >= minimum, "{group} count={count}");
    }
    #[test]
    fn original_ui_strength_geju_and_yongshen_match_complete_source_charts() {
        verify("default", 1494);
    }
    #[test]
    fn original_ui_interpretation_matches_custom_weights_thresholds_and_zero_scores() {
        verify("options", 360);
    }
    #[test]
    fn original_ui_fenye_weights_match_both_versions_and_all_segment_boundaries() {
        verify("fenye", 408);
    }

    #[test]
    fn source_corpus_exercises_each_geju_school_root_and_miscellaneous_form() {
        for (field, count) in [
            ("geju", 10),
            ("bian", 5),
            ("za", 22),
            ("cheng", 4),
            ("roots", 6),
            ("schools", 5),
        ] {
            assert_eq!(
                oracle()["coverage"][field].as_array().unwrap().len(),
                count,
                "{field}"
            );
        }
    }

    #[test]
    fn interpretation_rejects_incomplete_columns_and_non_numeric_options() {
        let case = &oracle()["cases"][0];
        let columns =
            bazi_columns::compute_four_columns(&case["calendar"], &case["columnParams"]).unwrap();
        for p in PILLARS {
            let mut invalid = columns.clone();
            invalid.as_object_mut().unwrap().remove(p);
            assert!(
                compute_bazi_interpretation(&invalid, &json!({})).is_err(),
                "missing {p}"
            );
            let mut invalid = columns.clone();
            invalid[p]["stemInBranch"] = json!([]);
            assert!(
                compute_bazi_interpretation(&invalid, &json!({})).is_err(),
                "empty hidden stems {p}"
            );
        }
        for params in [json!([]), json!("invalid top-level request")] {
            assert!(
                compute_bazi_interpretation(&columns, &params).is_err(),
                "invalid params {params}"
            );
        }
    }
}
