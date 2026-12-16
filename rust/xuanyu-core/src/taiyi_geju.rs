//! 太乙格局（主客诸将的处境） —— 原版 `web/src/platform/taiyi/taiyiGeju.js` v3.16.1 逐字移植。
//!
//! 逐条依《太乙局》（关囚 / 格 / 对 / 掩 / 击 / 迫 / 提挟 / 门发将具），与 `kintaiyi::taiyi_situations` 同判法。
use serde_json::{json, Map, Value};

const RING16: [&str; 16] = [
    "子", "丑", "艮", "寅", "卯", "辰", "巽", "巳", "午", "未", "坤", "申", "酉", "戌", "乾", "亥",
];

pub const SITUATION_PIECES: [(&str, &str); 6] = [
    ("文昌", "主"),
    ("主大將", "主"),
    ("主參將", "主"),
    ("始擊", "客"),
    ("客大將", "客"),
    ("客參將", "客"),
];

fn simp(name: &str) -> &str {
    match name {
        "文昌" => "文昌",
        "主大將" => "主大将",
        "主參將" => "主参将",
        "始擊" => "始击",
        "客大將" => "客大将",
        "客參將" => "客参将",
        "太乙" => "太乙",
        other => other,
    }
}

fn num_to_palace(n: i64) -> &'static str {
    match n {
        1 => "乾",
        2 => "午",
        3 => "艮",
        4 => "卯",
        5 => "中",
        6 => "酉",
        7 => "坤",
        8 => "子",
        9 => "巽",
        _ => "",
    }
}

fn field<'a>(v: &'a Value, key: &str) -> Option<&'a Value> {
    match v {
        Value::Object(map) => map.get(key),
        _ => None,
    }
}

pub(crate) fn truthy(v: Option<&Value>) -> bool {
    v.is_some_and(crate::shared_primitives::truthy_js)
}

pub(crate) fn js_num(v: Option<&Value>) -> f64 {
    match v {
        None => f64::NAN,
        Some(Value::Number(n)) => n.as_f64().unwrap_or(f64::NAN),
        Some(Value::String(s)) => {
            let t = s.trim();
            if t.is_empty() {
                0.0
            } else {
                t.parse::<f64>().unwrap_or(f64::NAN)
            }
        }
        Some(Value::Bool(b)) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        Some(Value::Null) => 0.0,
        _ => f64::NAN,
    }
}

/// 模板字符串里 `${n}` 的数字渲染（JS Number#toString 的整数/小数常态）。
pub(crate) fn num_str(n: f64) -> String {
    if n.is_nan() {
        return "NaN".to_string();
    }
    if n.is_infinite() {
        return if n > 0.0 { "Infinity" } else { "-Infinity" }.to_string();
    }
    if n.fract() == 0.0 && n.abs() < 1e21 {
        return format!("{}", n as i64);
    }
    format!("{}", n)
}

fn ring_idx_str(p: &str) -> i32 {
    RING16
        .iter()
        .position(|&x| x == p)
        .map(|i| i as i32)
        .unwrap_or(-1)
}

fn near(a: &str, b: &str) -> bool {
    let ia = ring_idx_str(a);
    let ib = ring_idx_str(b);
    if ia < 0 || ib < 0 {
        return false;
    }
    let d = ((ib - ia) % 16 + 16) % 16;
    d == 1 || d == 2
}

fn tixie(p: &str) -> &'static str {
    if ring_idx_str(p) % 2 == 0 {
        "ti"
    } else {
        "xie"
    }
}

fn text_of(kind: &str) -> &'static str {
    match kind {
        "qiu" => "与太乙同宫,拘系之象,主奔亡篡弑之祸;行兵遇之,所当之将凶",
        "yan" => "与太乙同宫,掩袭击杀之义,王纲失序、君弱臣强",
        "po" => "在太乙前后一宫,逼迫挟持之象;宫迫灾缓、辰迫灾急,外迫大臣逆命、内迫后妃同姓",
        "ji" => "在太乙前后一宫,上凌下替;外击诸侯逆命、外夷侵凌,内击同姓内宦专权",
        "dui" => "冲太乙之宫,大臣怀二心、不逊于君",
        "ge" => "冲太乙之宫,上下相格、臣挟君主之象,多侮犯之虞",
        "guan" => "主客之将同宫,将相自相嫉忌、事不由君,宜先举者胜",
        "ti" | "xie" => "推势挟持之义,被挟一方凶",
        _ => "",
    }
}

fn kind_name(kind: &str) -> &'static str {
    match kind {
        "qiu" => "囚",
        "yan" => "掩",
        "po" => "迫",
        "ji" => "击",
        "dui" => "对",
        "ge" => "格",
        "guan" => "关",
        "ti" => "提",
        "xie" => "挟",
        _ => "",
    }
}

/// 判法本体（与后端 `kintaiyi::taiyi_situations` / 前端 `taiyiGeju.taiyiSituations` 逐行对应）。
pub fn taiyi_situations(taiyi_palace: &str, positions: &Value) -> Vec<Value> {
    let ti = ring_idx_str(taiyi_palace);
    if ti < 0 {
        return Vec::new();
    }
    let pieces: Vec<(&str, &str, &str)> = SITUATION_PIECES
        .iter()
        .filter_map(|&(n, s)| {
            let p = positions.get(n).and_then(Value::as_str)?;
            if ring_idx_str(p) >= 0 {
                Some((n, s, p))
            } else {
                None
            }
        })
        .collect();
    let mut out: Vec<Value> = Vec::new();
    for &(name, side, pos) in &pieces {
        let d = ((ring_idx_str(pos) - ti) % 16 + 16) % 16;
        let zhu = side == "主";
        if d == 0 {
            out.push(json!({
                "kind": if zhu { "qiu" } else { "yan" },
                "from": name,
                "to": "太乙",
                "side": side,
            }));
        } else if d == 8 {
            out.push(json!({
                "kind": if zhu { "dui" } else { "ge" },
                "from": name,
                "to": "太乙",
                "side": side,
            }));
        } else if matches!(d, 1 | 2 | 14 | 15) {
            let how = format!(
                "{}{}",
                if d <= 2 { "外" } else { "内" },
                if d == 1 || d == 15 { "辰" } else { "宫" }
            );
            out.push(json!({
                "kind": if zhu { "po" } else { "ji" },
                "from": name,
                "to": "太乙",
                "side": side,
                "how": how,
            }));
        }
    }
    for &(kn, ks, kp) in &pieces {
        if ks != "客" {
            continue;
        }
        for &(zn, zs, zp) in &pieces {
            if zs == "主" && zp == kp {
                out.push(json!({
                    "kind": "guan",
                    "from": kn,
                    "to": zn,
                    "side": "主",
                }));
            }
        }
    }
    for &(xn, xs, xp) in &pieces {
        if xp == taiyi_palace {
            continue;
        }
        for &(yn, ys, yp) in &pieces {
            if ys == xs || yp == taiyi_palace {
                continue;
            }
            if (near(xp, taiyi_palace) && near(yp, xp))
                || (near(taiyi_palace, xp) && near(xp, yp))
            {
                out.push(json!({
                    "kind": tixie(yp),
                    "from": yn,
                    "to": xn,
                    "side": xs,
                    "flank": true,
                }));
            }
        }
    }
    for side in ["主", "客"] {
        let mine: Vec<(&str, &str)> = pieces
            .iter()
            .filter(|&&(_, s, p)| s == side && p != taiyi_palace)
            .map(|&(n, _, p)| (n, p))
            .collect();
        let before: Vec<(&str, &str)> = mine
            .iter()
            .copied()
            .filter(|&(_, p)| near(p, taiyi_palace))
            .collect();
        let after: Vec<(&str, &str)> = mine
            .iter()
            .copied()
            .filter(|&(_, p)| near(taiyi_palace, p))
            .collect();
        if !before.is_empty() && !after.is_empty() {
            let kind = if before
                .iter()
                .chain(after.iter())
                .all(|&(_, p)| ring_idx_str(p) % 2 == 0)
            {
                "ti"
            } else {
                "xie"
            };
            let b_simp: Vec<&str> = before.iter().map(|&(n, _)| simp(n)).collect();
            let a_simp: Vec<&str> = after.iter().map(|&(n, _)| simp(n)).collect();
            out.push(json!({
                "kind": kind,
                "from": before[0].0,
                "to": after[0].0,
                "side": side,
                "around": [b_simp, a_simp],
            }));
        }
    }
    out
}

fn label_of(it: &Value) -> String {
    let f = simp(it["from"].as_str().unwrap_or(""));
    let t = simp(it["to"].as_str().unwrap_or(""));
    let kind = it["kind"].as_str().unwrap_or("");
    let k = kind_name(kind);
    if kind == "guan" {
        return format!("{f}关{t}");
    }
    if let Some(around) = it.get("around").and_then(Value::as_array) {
        if around.len() == 2 {
            let left: Vec<&str> = around[0]
                .as_array()
                .map(|a| a.iter().filter_map(Value::as_str).collect())
                .unwrap_or_default();
            let right: Vec<&str> = around[1]
                .as_array()
                .map(|a| a.iter().filter_map(Value::as_str).collect())
                .unwrap_or_default();
            return format!("{}与{}{k}太乙", left.join("、"), right.join("、"));
        }
    }
    if it.get("flank").and_then(Value::as_bool) == Some(true) {
        return format!("{f}与太乙{k}{t}");
    }
    let how = it.get("how").and_then(Value::as_str).unwrap_or("");
    format!("{f}{how}{k}")
}

/// 盘上六子的落点（大将 / 参将缺落点名时由宫数推）。
pub fn situation_positions(pan: &Value) -> Value {
    let pal = |name: &str, num: &str| -> String {
        if let Some(s) = field(pan, name).and_then(Value::as_str) {
            if !s.is_empty() {
                return s.to_string();
            }
        }
        let n = js_num(field(pan, num));
        if n.is_finite() && n.fract() == 0.0 {
            num_to_palace(n as i64).to_string()
        } else {
            String::new()
        }
    };
    let mut m = Map::new();
    m.insert("文昌".into(), json!(field(pan, "skyeyes").and_then(Value::as_str).unwrap_or("")));
    m.insert("主大將".into(), json!(pal("homeGeneralPalace", "homeGeneral")));
    m.insert("主參將".into(), json!(pal("homeVGenPalace", "homeVGen")));
    m.insert("始擊".into(), json!(field(pan, "sf").and_then(Value::as_str).unwrap_or("")));
    m.insert("客大將".into(), json!(pal("awayGeneralPalace", "awayGeneral")));
    m.insert("客參將".into(), json!(pal("awayVGenPalace", "awayVGen")));
    Value::Object(m)
}

/// 原版 `computeGeju(pan)` → 格局数组 `[{name, text, kind, from, to, side}]`。
pub fn compute_geju(pan: &Value) -> Value {
    if pan.is_null() {
        return json!([]);
    }
    let Some(taiyi_pos) = field(pan, "taiyiPalace").and_then(Value::as_str).filter(|s| !s.is_empty()) else {
        return json!([]);
    };
    let pos = situation_positions(pan);
    let items: Vec<Value> = taiyi_situations(taiyi_pos, &pos)
        .into_iter()
        .map(|it| {
            let kind = it["kind"].as_str().unwrap_or("");
            let from = simp(it["from"].as_str().unwrap_or(""));
            let to = simp(it["to"].as_str().unwrap_or(""));
            let side = it["side"].as_str().unwrap_or("");
            json!({
                "name": label_of(&it),
                "text": text_of(kind),
                "kind": kind,
                "from": from,
                "to": to,
                "side": side,
            })
        })
        .collect();
    Value::Array(items)
}

/// 五将发不发（《太乙局·门发将具》）。回 `{ zhu, ke, text }`。
pub fn generals_fa(pan: &Value, geju: Option<&Value>) -> Value {
    if pan.is_null() {
        return Value::Null;
    }
    let computed;
    let gj: &[Value] = match geju.and_then(Value::as_array) {
        Some(arr) => arr.as_slice(),
        None => {
            computed = compute_geju(pan);
            computed.as_array().map(Vec::as_slice).unwrap_or(&[])
        }
    };
    let mut zhu_ok = true;
    let mut ke_ok = true;
    let mut parts: Vec<String> = Vec::new();
    let home_gen = js_num(field(pan, "homeGeneral"));
    let away_gen = js_num(field(pan, "awayGeneral"));
    for (side, is_zhu, gen, bad) in [
        ("主", true, home_gen, &["qiu", "po", "ti", "xie"][..]),
        ("客", false, away_gen, &["yan", "ji", "ge", "ti", "xie"][..]),
    ] {
        if gen == 5.0 {
            if is_zhu { zhu_ok = false; } else { ke_ok = false; }
            parts.push(format!("{side}将{side}参不出中门,杜塞无门"));
            continue;
        }
        let hit: Vec<&str> = gj
            .iter()
            .filter(|g| {
                g.get("side").and_then(Value::as_str) == Some(side)
                    && g.get("kind").and_then(Value::as_str).is_some_and(|k| bad.contains(&k))
            })
            .filter_map(|g| g.get("name").and_then(Value::as_str))
            .collect();
        if is_zhu { zhu_ok = hit.is_empty(); } else { ke_ok = hit.is_empty(); }
        if !hit.is_empty() {
            parts.push(format!("{side}将不发({})", hit.join("、")));
        } else {
            parts.push(format!("{side}将发"));
        }
    }
    let text = if zhu_ok && ke_ok {
        "五将发。".to_string()
    } else {
        format!("{}。", parts.join(";"))
    };
    json!({
        "zhu": zhu_ok,
        "ke": ke_ok,
        "text": text,
    })
}

/// 处境一行文字。
pub fn situation_text(geju: &Value) -> String {
    geju.as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|g| g.get("name").and_then(Value::as_str))
                .collect::<Vec<_>>()
                .join("、")
        })
        .unwrap_or_default()
}
