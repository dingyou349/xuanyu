//! kintaiyi 契约移植（太乙神数）—— pan() 原始 dict 逐字复刻。
//!
//! 输入只依赖日历锚点（干支五柱、农历、节气名），全部由调用方（xuanyu-engine
//! contract 层）用 xuanyu_lib 日历机算出；本 crate 不碰历法，只负责太乙公式。
//! 数据表在 data/tables.json（scripts/generate-taiyi-tables.py 机械导出）。

use serde_json::{json, Map, Value};
use std::sync::OnceLock;

/// 原版模块级常量表。结构：`{ "<module>": { "<name>": value } }`；tuple 键 = "a;b"。
pub fn tables() -> &'static Value {
    static TABLES: OnceLock<Value> = OnceLock::new();
    TABLES.get_or_init(|| {
        serde_json::from_str(xuanyu_ephe::pack_str!(
            "taiyi-wangji",
            "kintaiyi_tables.json",
            "../data/tables.json"
        ))
        .expect("taiyi tables")
    })
}

/// 取模块常量（缺失返回 Null）。
pub fn table(module: &str, name: &str) -> Value {
    tables()
        .get(module)
        .and_then(|m| m.get(name))
        .cloned()
        .unwrap_or(Value::Null)
}

fn cfg(name: &str) -> Value {
    table("kintaiyi.config", name)
}

fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn i64v(v: &Value) -> i64 {
    v.as_i64().unwrap_or(0)
}

/// 原版 `config.new_list`。
pub fn new_list(list: &[Value], anchor: &Value) -> Vec<Value> {
    if let Some(pos) = list.iter().position(|v| v == anchor) {
        let mut out = list[pos..].to_vec();
        out.extend_from_slice(&list[..pos]);
        out
    } else {
        list.to_vec()
    }
}
fn new_list_str(list: &[&str], anchor: &str) -> Vec<String> {
    let vals: Vec<Value> = list.iter().map(|x| json!(x)).collect();
    new_list(&vals, &json!(anchor))
        .into_iter()
        .map(|v| s(&v).to_string())
        .collect()
}

/// 原版 `config.multi_key_dict_get`（tuple 键 "a;b"）。
pub fn multi_key_get(dict: &Value, needle: &str) -> Option<Value> {
    dict.as_object().and_then(|m| {
        m.iter().find_map(|(k, v)| {
            if k.split(';').any(|p| p == needle) {
                Some(v.clone())
            } else {
                None
            }
        })
    })
}
#[allow(dead_code)]
fn multi_key_get_i(dict: &Value, needle: i64) -> Option<Value> {
    multi_key_get(dict, &needle.to_string())
}

/// `dict(zip(range(1, n+1), itertools.cycle(seq))).get(k)`。
pub fn cycle_get(seq: &[Value], k: usize) -> Option<Value> {
    if seq.is_empty() || k == 0 {
        return None;
    }
    seq.get((k - 1) % seq.len()).cloned()
}

fn cycle_str(seq: &[&str], k: i64) -> String {
    if k <= 0 {
        return String::new();
    }
    seq[((k - 1) % seq.len() as i64) as usize].to_string()
}

/// 原版 `num2gong`（1..=9 → 卦位）。
pub fn num2gong(n: i64) -> &'static str {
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

/// 原版 `an2cn`（cn2an 简出 → 中文数；覆盖 1..=361 局数域）。
fn an2cn(n: i64) -> String {
    const CN: [&str; 10] = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
    let n = n.max(0);
    if n < 10 {
        return CN[n as usize].to_string();
    }
    if n < 20 {
        return format!("十{}", if n % 10 > 0 { CN[(n % 10) as usize] } else { "" });
    }
    if n < 100 {
        return format!(
            "{}十{}",
            CN[(n / 10) as usize],
            if n % 10 > 0 { CN[(n % 10) as usize] } else { "" }
        );
    }
    if n >= 1000 {
        return n.to_string(); // 域外哨兵，原版同域内不会出现
    }
    // 百位
    let h = n / 100;
    let r = n % 100;
    let mut out = format!("{}百", CN[h as usize]);
    if r == 0 {
        return out;
    }
    if r < 10 {
        out.push('零');
        out.push_str(CN[r as usize]);
    } else {
        let t = r / 10;
        let o = r % 10;
        // cn2an：百位后的十位恒显式（一十）
        out.push_str(CN[t as usize]);
        out.push('十');
        if o > 0 {
            out.push_str(CN[o as usize]);
        }
    }
    out
}

/// 原版 `gangzhi_to_num`：干支 → 1..60 甲子序号。
fn jiazi_index(gz: &str) -> i64 {
    for x in 0..60 {
        if format!("{}{}", GAN[x % 10], DI_ZHI[x % 12]) == gz {
            return x as i64 + 1;
        }
    }
    0
}

/// 原版 `Ganzhiwuxing`：tuple 键 dict ——
/// {甲寅乙卯震巽:木, 丙巳丁午離:火, 壬亥癸子坎:水, 庚申辛酉乾兌:金, 未丑戊己未辰戌艮坤:土}。
fn ganzhi_wuxing(gz: &str) -> String {
    let pairs: [(&str, &str); 5] = [
        ("甲寅乙卯震巽", "木"),
        ("丙巳丁午離", "火"),
        ("壬亥癸子坎", "水"),
        ("庚申辛酉乾兌", "金"),
        ("未丑戊己未辰戌艮坤", "土"),
    ];
    for (keys, wx) in pairs {
        if keys.contains(gz) {
            return wx.to_string();
        }
    }
    String::new()
}

/// 原版 `gong1` = "子丑艮寅卯辰巽巳午未坤申酉戌乾亥"（16 宫环）。
fn gong1() -> Vec<&'static str> {
    vec!["子", "丑", "艮", "寅", "卯", "辰", "巽", "巳", "午", "未", "坤", "申", "酉", "戌", "乾", "亥"]
}

/// 原版 `su` = 28 宿序（取 tables.json 繁体原文）。
fn su() -> Vec<String> {
    cfg("su")
        .as_array()
        .map(|a| a.iter().map(|v| s(v).to_string()).collect())
        .unwrap_or_default()
}

/// 表值统一为序列：string → 按字符拆；array → 原样。
fn seq_of(v: &Value) -> Vec<Value> {
    match v {
        Value::String(t) => t.chars().map(|c| json!(c.to_string())).collect(),
        Value::Array(a) => a.clone(),
        _ => Vec::new(),
    }
}
fn cfg_seq(name: &str) -> Vec<Value> {
    seq_of(&cfg(name))
}

/// 原版 `sixteen` / `gong`（16 宫名序）。
fn sixteen() -> Vec<&'static str> {
    gong1()
}

/// 原版 ephem `Date` 差的整数日 —— `int(Date(y/m/d h:00) - Date(...))` 等价 JDN 差。
fn jdn(y: i64, m: i64, d: i64) -> i64 {
    let y=if y<0{y+1}else{y};
    let a = (14 - m) / 12;
    let y2 = y + 4800 - a;
    let m2 = m + 12 * a - 3;
    let base=d+(153*m2+2).div_euclid(5)+365*y2+y2.div_euclid(4);
    if (y,m,d)>=(1582,10,15){base-y2.div_euclid(100)+y2.div_euclid(400)-32045}
    else{base-32083}
}

/// 太乙局日计积日早于公元 423 年 12 月 19 日时的错误标识与文案。
pub const ACCUM_BEFORE_EPOCH_REASON: &str = "accum_before_epoch";
pub const ACCUM_BEFORE_EPOCH_MESSAGE: &str = "太乙局的日计积日从公元 423 年 12 月 19 日(当年冬至前后)起算,这一天在它之前、书里没有积日;可改用金镜 / 统宗 / 淘金歌的日计,或换年计 / 月计 / 时计";

/// 所选流派的积数在这一天之前没有定义（书中起点之前）。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AccumBeforeEpoch {
    pub message: String,
}

impl std::fmt::Display for AccumBeforeEpoch {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.message)
    }
}

impl std::error::Error for AccumBeforeEpoch {}

/// 主客六子（《太乙局·門發將具》）。
pub const SITUATION_PIECES: [(&str, &str); 6] = [
    ("文昌", "主"),
    ("主大將", "主"),
    ("主參將", "主"),
    ("始擊", "客"),
    ("客大將", "客"),
    ("客參將", "客"),
];

/// 主客諸將與太乙的一條處境。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SituationItem {
    pub kind: &'static str,
    pub label: String,
    pub from: String,
    pub to: String,
    pub side: &'static str,
}

/// 起盤那一刻的上下文：預先解析的四柱與折成北京時間的節氣時刻。
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MomentContext {
    pub jie_moment: Option<(i64, i64, i64, i64, i64)>,
    pub pillars: Option<[String; 4]>,
}

fn palace_num(p: &str) -> Option<i64> {
    match p {
        "乾" => Some(1),
        "午" => Some(2),
        "艮" => Some(3),
        "卯" => Some(4),
        "酉" => Some(6),
        "坤" => Some(7),
        "子" => Some(8),
        "巽" => Some(9),
        _ => None,
    }
}

/// 主客定算同一數法：自目所在順十六神數到太乙宮前一宮止；途經正宮加宮數，間神不計；
/// 目本身在間神記一；目落太乙宮取該宮數。取不到返回 0。
pub fn count_suan_from_mu(mu: &str, taiyi_palace: &str) -> i64 {
    let g1 = gong1();
    if mu.is_empty() || palace_num(taiyi_palace).is_none() || !g1.contains(&mu) {
        return 0;
    }
    if mu == taiyi_palace {
        return palace_num(mu).unwrap_or(0);
    }
    let ring = new_list_str(&g1, mu);
    let mut total = 0i64;
    for (i, g) in ring.iter().enumerate() {
        if g == taiyi_palace {
            break;
        }
        if let Some(v) = palace_num(g) {
            total += v;
        } else if i == 0 {
            total += 1;
        }
    }
    total
}

/// 始擊（客目）：計神加和德（艮），順行十六神，視天目所臨之下。取不到返回空串。
pub fn shiji_from_jigod(skyeyes: &str, jigod: &str) -> String {
    let ring = gong1();
    let Some(wi) = ring.iter().position(|&x| x == skyeyes) else {
        return String::new();
    };
    let Some(ji) = ring.iter().position(|&x| x == jigod) else {
        return String::new();
    };
    let gi = ring.iter().position(|&x| x == "艮").unwrap();
    ring[(wi + gi + 16 - ji) % 16].to_string()
}

/// 主客諸將與太乙的處境，逐條依《太乙局》。
pub fn taiyi_situations(taiyi_palace: &str, positions: &[(&str, &str)]) -> Vec<SituationItem> {
    let ring = gong1();
    let Some(ti) = ring.iter().position(|&x| x == taiyi_palace) else {
        return Vec::new();
    };
    let ring_idx = |p: &str| ring.iter().position(|&x| x == p);
    let mut pieces: Vec<(&'static str, &'static str, &str)> = Vec::new();
    for &(name, side) in &SITUATION_PIECES {
        if let Some(&(_, pos)) = positions.iter().find(|&&(k, _)| k == name) {
            if ring_idx(pos).is_some() {
                pieces.push((name, side, pos));
            }
        }
    }
    let mut out: Vec<SituationItem> = Vec::new();
    for &(name, side, pos) in &pieces {
        let pi = ring_idx(pos).unwrap();
        let d = (pi as i64 - ti as i64).rem_euclid(16);
        let zhu = side == "主";
        if d == 0 {
            out.push(SituationItem {
                kind: if zhu { "qiu" } else { "yan" },
                label: format!("{name}{}", if zhu { "囚" } else { "掩" }),
                from: name.into(),
                to: "太乙".into(),
                side,
            });
        } else if d == 8 {
            out.push(SituationItem {
                kind: if zhu { "dui" } else { "ge" },
                label: format!("{name}{}", if zhu { "對" } else { "格" }),
                from: name.into(),
                to: "太乙".into(),
                side,
            });
        } else if matches!(d, 1 | 2 | 14 | 15) {
            let where_ = format!(
                "{}{}",
                if d == 1 || d == 2 { "外" } else { "內" },
                if d == 1 || d == 15 { "辰" } else { "宮" }
            );
            out.push(SituationItem {
                kind: if zhu { "po" } else { "ji" },
                label: format!("{name}{where_}{}", if zhu { "迫" } else { "擊" }),
                from: name.into(),
                to: "太乙".into(),
                side,
            });
        }
    }
    for &(kn, ks, kp) in &pieces {
        if ks != "客" {
            continue;
        }
        for &(zn, zs, zp) in &pieces {
            if zs == "主" && zp == kp {
                out.push(SituationItem {
                    kind: "guan",
                    label: format!("{kn}關{zn}"),
                    from: kn.into(),
                    to: zn.into(),
                    side: "主",
                });
            }
        }
    }
    let near = |a: &str, b: &str| -> bool {
        let (Some(ia), Some(ib)) = (ring_idx(a), ring_idx(b)) else {
            return false;
        };
        matches!((ib as i64 - ia as i64).rem_euclid(16), 1 | 2)
    };
    let tixie = |pos: &str| -> &'static str {
        if ring_idx(pos).unwrap() % 2 == 0 {
            "ti"
        } else {
            "xie"
        }
    };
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
                let k = tixie(yp);
                let verb = if k == "ti" { "提" } else { "挾" };
                out.push(SituationItem {
                    kind: k,
                    label: format!("{yn}與太乙{verb}{xn}"),
                    from: yn.into(),
                    to: xn.into(),
                    side: xs,
                });
            }
        }
    }
    for side in ["主", "客"] {
        let mine: Vec<(&'static str, &str)> = pieces
            .iter()
            .filter(|&&(_, s, p)| s == side && p != taiyi_palace)
            .map(|&(n, _, p)| (n, p))
            .collect();
        let before: Vec<(&'static str, &str)> = mine
            .iter()
            .copied()
            .filter(|&(_, p)| near(p, taiyi_palace))
            .collect();
        let after: Vec<(&'static str, &str)> = mine
            .iter()
            .copied()
            .filter(|&(_, p)| near(taiyi_palace, p))
            .collect();
        if !before.is_empty() && !after.is_empty() {
            let k = if before
                .iter()
                .chain(after.iter())
                .all(|&(_, p)| ring_idx(p).unwrap() % 2 == 0)
            {
                "ti"
            } else {
                "xie"
            };
            let verb = if k == "ti" { "提" } else { "挾" };
            let b_names: Vec<&str> = before.iter().map(|&(n, _)| n).collect();
            let a_names: Vec<&str> = after.iter().map(|&(n, _)| n).collect();
            out.push(SituationItem {
                kind: k,
                label: format!("{}與{}{verb}太乙", b_names.join("、"), a_names.join("、")),
                from: before[0].0.into(),
                to: after[0].0.into(),
                side,
            });
        }
    }
    out
}

pub fn situation_text(items: &[SituationItem]) -> String {
    items
        .iter()
        .map(|it| it.label.as_str())
        .collect::<Vec<_>>()
        .join("、")
}

/// 五將發不發（《太乙局·門發將具》）。
pub fn generals_fa(items: &[SituationItem], home_general: i64, away_general: i64) -> String {
    let mut parts: Vec<String> = Vec::new();
    let mut both = true;
    for (side, gen, bad) in [
        ("主", home_general, &["qiu", "po", "ti", "xie"][..]),
        ("客", away_general, &["yan", "ji", "ge", "ti", "xie"][..]),
    ] {
        if gen == 5 {
            parts.push(format!("{side}將{side}參不出中門，杜塞無門"));
            both = false;
            continue;
        }
        let hit: Vec<&str> = items
            .iter()
            .filter(|it| it.side == side && bad.contains(&it.kind))
            .map(|it| it.label.as_str())
            .collect();
        if !hit.is_empty() {
            parts.push(format!("{side}將不發（{}）", hit.join("、")));
            both = false;
        } else {
            parts.push(format!("{side}將發"));
        }
    }
    if both {
        "五將發。".into()
    } else {
        format!("{}。", parts.join("；"))
    }
}

/// `webtaiyisrv._zone_hours`：'+05:30' / '-0800' / '+8' / 'UTC-5' / 'Z' / '5.5' / 5.5 → 時區小時數；
/// 認不出或出了 ±14 按東八區。
pub fn parse_zone_hours(value: &Value) -> f64 {
    if let Some(n) = value.as_f64() {
        return if (-14.0..=14.0).contains(&n) { n } else { 8.0 };
    }
    let Some(raw_str) = value.as_str() else {
        return 8.0;
    };
    let trimmed = raw_str.trim();
    let stripped = if trimmed.len() >= 3
        && (trimmed[..3].eq_ignore_ascii_case("UTC") || trimmed[..3].eq_ignore_ascii_case("GMT"))
    {
        trimmed[3..].trim()
    } else {
        trimmed
    };
    if stripped.eq_ignore_ascii_case("Z") {
        return 0.0;
    }
    if stripped.is_empty() {
        return 8.0;
    }
    let (neg, body) = if let Some(rest) = stripped.strip_prefix('-') {
        (true, rest)
    } else if let Some(rest) = stripped.strip_prefix('+') {
        (false, rest)
    } else {
        (false, stripped)
    };
    let hours_abs = if let Some((h_str, frac_str)) = body.split_once('.') {
        if (1..=2).contains(&h_str.len())
            && h_str.bytes().all(|b| b.is_ascii_digit())
            && !frac_str.is_empty()
            && frac_str.bytes().all(|b| b.is_ascii_digit())
        {
            body.parse::<f64>().ok()
        } else {
            None
        }
    } else if body.contains(':') {
        let parts: Vec<&str> = body.split(':').collect();
        if (parts.len() == 2 || parts.len() == 3)
            && (1..=2).contains(&parts[0].len())
            && parts[0].bytes().all(|b| b.is_ascii_digit())
            && parts[1].len() == 2
            && parts[1].bytes().all(|b| b.is_ascii_digit())
            && (parts.len() == 2
                || (parts[2].len() == 2 && parts[2].bytes().all(|b| b.is_ascii_digit())))
        {
            let h = parts[0].parse::<i64>().ok();
            let m = parts[1].parse::<i64>().ok();
            h.zip(m).map(|(h, m)| h as f64 + m as f64 / 60.0)
        } else {
            None
        }
    } else if body.bytes().all(|b| b.is_ascii_digit()) {
        match body.len() {
            1 | 2 => body.parse::<i64>().ok().map(|h| h as f64),
            3 => {
                let h = body[..1].parse::<i64>().ok();
                let m = body[1..].parse::<i64>().ok();
                h.zip(m).map(|(h, m)| h as f64 + m as f64 / 60.0)
            }
            4 => {
                let h = body[..2].parse::<i64>().ok();
                let m = body[2..].parse::<i64>().ok();
                h.zip(m).map(|(h, m)| h as f64 + m as f64 / 60.0)
            }
            _ => None,
        }
    } else {
        None
    };
    let Some(h) = hours_abs else {
        return 8.0;
    };
    let signed = if neg { -h } else { h };
    if (-14.0..=14.0).contains(&signed) {
        signed
    } else {
        8.0
    }
}

/// 判斷是否為有效六十甲子干支串。
pub fn is_valid_jiazi(gz: &str) -> bool {
    jiazi_index(gz) > 0
}

/// 甲子按偏移量平移。
pub fn shift_jiazi(gz: &str, shift: i64) -> String {
    let idx = jiazi_index(gz);
    if idx == 0 {
        return gz.to_string();
    }
    let next = (idx - 1 + shift).rem_euclid(60) as usize;
    format!("{}{}", GAN[next % 10], DI_ZHI[next % 12])
}

/// `config.gangzhi` 的時刻上下文覆蓋層：
/// 1) 若給了按北京時間絕對時刻算出的年/月柱，先替換年/月柱；
/// 2) 若給了頁面顯示四柱，逐柱認合法六十甲子覆蓋；
/// 3) 日柱變了時按日柱差同步挪分柱（與原版 `config.gangzhi` 同口徑）。
pub fn apply_moment_pillars(
    base_gz: &[String; 5],
    jie_year_month: Option<(&str, &str)>,
    pillars: Option<&[String; 4]>,
    base_civil_day: &str,
    year: i64,
    hour: i64,
    minute: i64,
) -> [String; 5] {
    let mut res = base_gz.clone();
    if let Some((jy, jm)) = jie_year_month {
        if is_valid_jiazi(jy) {
            res[0] = jy.to_string();
        }
        if is_valid_jiazi(jm) {
            res[1] = jm.to_string();
        }
    }
    let day0 = res[2].clone();
    if let Some(p) = pillars {
        for i in 0..4 {
            if is_valid_jiazi(&p[i]) {
                res[i] = p[i].clone();
            }
        }
    }
    if res[2] != day0 && is_valid_jiazi(&res[2]) && is_valid_jiazi(&day0) {
        let shift = (jiazi_index(&res[2]) - 1) - (jiazi_index(&day0) - 1);
        let anchor_day = if !(1..=9999).contains(&year) {
            day0.as_str()
        } else {
            base_civil_day
        };
        let shifted_day = shift_jiazi(anchor_day, shift);
        res[4] = minute_pillar(&shifted_day, hour, minute);
    }
    res
}

/// 太乙上下文：由 contract 层从 xuanyu_lib 日历机取齐。
/// `gz` = [年,月,日,时,分] 五柱；`lunar` = {年:月:日} 农历数字；`jieqi` = 当前节气名。
#[derive(Clone, Debug)]
pub struct TaiyiCtx {
    pub year: i64,
    pub month: i64,
    pub day: i64,
    pub hour: i64,
    pub minute: i64,
    pub gz: [String; 5],
    pub lunar_year: i64,
    pub lunar_month: i64,
    pub lunar_day: i64,
    pub jieqi: String,
    /// 距当前节气起整日数（jieqi.distancejq 口径）。
    pub jq_distance: i64,
    /// 请求时刻的本地公历日（year_gua/calculateAge 口径；可注入便于金标回放）。
    pub today: (i64, i64, i64),
    /// v3.17.0 年月计交界：`"pillar"`（缺省，随四柱立春换年/交节换月）或 `"lunar"`（按农历正月初一换年/农历月）。
    pub year_bound: String,
    /// v3.17.0 日计积日：`"sync"`（缺省，与日辰同步）或 `"literal"`（统宗/金镜/淘金歌各用原常数、不对日辰）。
    pub day_const: String,
}

impl TaiyiCtx {
    pub fn gz(&self, i: usize) -> &str {
        &self.gz[i.min(4)]
    }
    pub fn gz_branch(&self, i: usize) -> &str {
        // 干支第二字（原版 gz[n][1]）
        self.gz(i).get(3..6).unwrap_or("")
    }
    /// 預先注入時刻上下文的四柱覆蓋（在 `pan()` 計算局數/計神/積數之前調用）。
    pub fn with_moment_pillars(
        mut self,
        jie_year_month: Option<(&str, &str)>,
        pillars: Option<&[String; 4]>,
        base_civil_day: &str,
    ) -> Self {
        self.gz = apply_moment_pillars(
            &self.gz,
            jie_year_month,
            pillars,
            base_civil_day,
            self.year,
            self.hour,
            self.minute,
        );
        self
    }
    /// 預先注入按北京時間絕對時刻求得的節氣與節後日數。
    pub fn with_jieqi(mut self, jieqi: String, jq_distance: i64) -> Self {
        self.jieqi = jieqi;
        self.jq_distance = jq_distance;
        self
    }
    /// v3.17.0 注入年月计交界（`"pillar"` / `"lunar"`）。
    pub fn with_year_bound(mut self, year_bound: &str) -> Self {
        self.year_bound = if year_bound == "lunar" {
            "lunar".into()
        } else {
            "pillar".into()
        };
        self
    }
    /// v3.17.0 注入日计积日（`"sync"` / `"literal"`）。
    pub fn with_day_const(mut self, day_const: &str) -> Self {
        self.day_const = if day_const == "literal" {
            "literal".into()
        } else {
            "sync".into()
        };
        self
    }
    /// `_pillar_shift(ji_style)`：積數對齊歷上之柱的修正量（年 / 日計）。
    pub fn pillar_shift(&self, ji: i64) -> i64 {
        if ji == 0 && self.year_bound == "lunar" {
            return 0;
        }
        let gz = match ji {
            0 => self.gz(0),
            2 => self.gz(2),
            _ => return 0,
        };
        let idx = jiazi_index(gz);
        if idx == 0 {
            return 0;
        }
        let idx0 = idx - 1;
        let base = if ji == 0 {
            10_153_917 + self.lunar_year + if self.lunar_year < 0 { 1 } else { 0 }
        } else {
            708_010_920 + (jdn(self.year, self.month, self.day) - jdn(1900, 6, 19))
        };
        for d in [0i64, -1, 1, -2, 2] {
            if (base + d - 1 - idx0).rem_euclid(12) == 0 {
                return d;
            }
        }
        0
    }
    /// `_taiyi_year`：年神虛星（五福/大游/小游/陽九/百六/年禽）所用的「年」：隨年柱在立春換年，無公元 0 年。
    pub fn taiyi_year(&self) -> i64 {
        let y = self.lunar_year;
        let astro = (if y < 0 { y + 1 } else { y }) + self.pillar_shift(0);
        if astro > 0 { astro } else { astro - 1 }
    }
    /// `config.jiazi()` 60 甲子表（天干×地支循环同构生成，等价原版常量）。
    pub fn jiazi(&self) -> Vec<String> {
        (0..60)
            .map(|x| format!("{}{}", GAN[x % 10], DI_ZHI[x % 12]))
            .collect()
    }
    /// `config.di_zhi` 12 支；`di_zhi_reversed` 逆序。
    pub fn di_zhi(&self) -> Vec<String> {
        cfg("di_zhi")
            .as_array()
            .map(|a| a.iter().map(|v| s(v).to_string()).collect())
            .unwrap_or_else(|| DI_ZHI.iter().map(|x| x.to_string()).collect())
    }

    /// `jigod`：計神 —— 陽遁 jigod_map[ts]，陰遁 jigod_map_r[ts]。
    /// jigod_map = zip(di_zhi, new_list(di_zhi_reversed,"寅"))；
    /// jigod_map_r = zip(reversed(di_zhi), new_list(di_zhi,"酉"))。
    pub fn jigod(&self, ji: i64, tn: i64) -> String {
        let yy = s(&self.kook(ji, tn)["文"]).chars().next().unwrap_or(' ');
        let ts = self.taishui(ji);
        let dz: Vec<String> = self.di_zhi();
        let dzr: Vec<String> = dz.iter().rev().cloned().collect();
        if yy == '陽' {
            let vals = new_list(&dzr.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!("寅"));
            dz.iter()
                .position(|z| *z == ts)
                .and_then(|i| vals.get(i).cloned())
                .map(|v| s(&v).to_string())
                .unwrap_or_default()
        } else {
            let vals = new_list(&dz.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!("酉"));
            dzr.iter()
                .position(|z| *z == ts)
                .and_then(|i| vals.get(i).cloned())
                .map(|v| s(&v).to_string())
                .unwrap_or_default()
        }
    }
    /// `taishui`：太岁 = gz[ji_style][1]（style5 同 0）。
    pub fn taishui(&self, ji: i64) -> String {
        let idx = if ji == 5 { 0 } else { ji };
        self.gz_branch(idx.clamp(0, 4) as usize).to_string()
    }
    /// `hegod`：hegod_map = zip(di_zhi, new_list(di_zhi_reversed,"丑"))。
    pub fn hegod(&self, ji: i64) -> String {
        let ts = self.taishui(ji);
        let dz = self.di_zhi();
        let dzr: Vec<Value> = dz.iter().rev().map(|x| json!(x)).collect();
        let vals = new_list(&dzr, &json!("丑"));
        dz.iter()
            .position(|z| *z == ts)
            .and_then(|i| vals.get(i).cloned())
            .map(|v| s(&v).to_string())
            .unwrap_or_default()
    }
    /// `skyeyes`：文昌(天目) = skyeyes_dict[阴阳] 列表第 kook数 项。
    pub fn skyeyes(&self, ji: i64, tn: i64) -> String {
        let k = self.kook(ji, tn);
        let yy = s(&k["文"]).chars().next().map(|c| c.to_string()).unwrap_or_default();
        let n = i64v(&k["數"]);
        cfg("skyeyes_dict")
            .get(&yy)
            .and_then(Value::as_array)
            .and_then(|a| a.get((n - 1) as usize))
            .map(|v| s(v).to_string())
            .unwrap_or_default()
    }
    /// `situations`：主客諸將處境（逐條依《太乙局》，按盤上實際落點判，不查局表）。
    pub fn situations(&self, ji: i64, tn: i64) -> Vec<SituationItem> {
        let wc = self.skyeyes(ji, tn);
        let hg = num2gong(self.home_general(ji, tn));
        let hvg = num2gong(self.home_vgen(ji, tn));
        let sf = self.sf(ji, tn);
        let ag = num2gong(self.away_general(ji, tn));
        let avg = num2gong(self.away_vgen(ji, tn));
        let ty = self.ty_gong(ji, tn);
        taiyi_situations(
            &ty,
            &[
                ("文昌", wc.as_str()),
                ("主大將", hg),
                ("主參將", hvg),
                ("始擊", sf.as_str()),
                ("客大將", ag),
                ("客參將", avg),
            ],
        )
    }
    /// `skyeyes_des`：處境文字（無處境返回「無」）。
    pub fn skyeyes_des(&self, ji: i64, tn: i64) -> String {
        let text = situation_text(&self.situations(ji, tn));
        if text.is_empty() { "無".into() } else { text }
    }
    /// `try_accnum`：積數；日計且積日 <= 0（如太乙局早於公元 423 年 12 月 19 日）時返回 `AccumBeforeEpoch`。
    pub fn try_accnum(&self, ji: i64, tn: i64) -> Result<i64, AccumBeforeEpoch> {
        let result = self.accnum(ji, tn);
        if ji == 2 && result <= 0 {
            return Err(AccumBeforeEpoch {
                message: ACCUM_BEFORE_EPOCH_MESSAGE.to_string(),
            });
        }
        Ok(result)
    }
    /// `accnum`：積年數。ephem `Date` 日差 = JDN 整数差（时/分 <1 日被 int 截去）。
    pub fn accnum(&self, ji: i64, tn: i64) -> i64 {
        let tndict = [10153917i64, 1936557, 10154193, 10153917];
        let tn_c = tndict[tn.clamp(0, 3) as usize];
        let (ly, lm) = (self.lunar_year, self.lunar_month);
        let d0619 = jdn(self.year, self.month, self.day) - jdn(1900, 6, 19);
        let d1221 = jdn(self.year, self.month, self.day) - jdn(1900, 12, 21);
        match ji {
            0 => tn_c + ly + if ly < 0 { 1 } else { 0 } + self.pillar_shift(0),
            1 => {
                let accyear = tn_c + ly + if ly < 0 { 1 } else { 0 } + self.pillar_shift(0);
                let m = if self.year_bound == "lunar" {
                    lm
                } else {
                    DI_ZHI
                        .iter()
                        .position(|&z| z == self.gz_branch(1))
                        .map(|p| ((p as i64 - 2).rem_euclid(12)) + 1)
                        .unwrap_or(lm)
                };
                (accyear - 1) * 12 + 2 + m
            }
            2 => {
                let literal = self.day_const == "literal";
                let config_num = if literal {
                    match tn {
                        0 => 708_011_105,
                        1 => 708_010_920,
                        2 => 697_857_188,
                        3 => 539_280,
                        _ => 708_011_105,
                    }
                } else {
                    match tn {
                        3 => 539_280,
                        _ => 708_010_920,
                    }
                };
                let literal_free = literal && tn != 3;
                config_num + d0619 + if literal_free { 0 } else { self.pillar_shift(2) }
            }
            3 => {
                let config_num = 708011105 - if matches!(tn, 1 | 2) { 10153917 } else { 0 };
                let accday = config_num + d1221;
                let mut result =
                    ((accday - 1) * 12) + (self.hour + 1) / 2 + if tn != 1 { 1 } else { -11 };
                if tn == 3 {
                    // 原版：tiangan（dict）与 dgz_num（int）永不相等 → 恒走 else 分支
                    let jl = self.jiazi();
                    let dgz = self.gz(2).to_string();
                    let dgz_num = jiazi_index(&dgz);
                    let group = jl
                        .chunks(6)
                        .position(|g| g.iter().any(|v| *v == dgz))
                        .unwrap_or(0) as i64;
                    let getfut = 1 + 6 * group;
                    let zhi_num = DI_ZHI
                        .iter()
                        .position(|z| *z == self.gz_branch(3))
                        .map(|p| p as i64 + 1)
                        .unwrap_or(0);
                    result = (dgz_num - getfut) * 12 + zhi_num;
                }
                result
            }
            4 => {
                let config_num = 708011105 - if matches!(tn, 1 | 2) { 10153917 } else { 0 };
                let accday = config_num + d1221;
                ((accday - 1) * 23) + (self.hour * 10500) + (self.minute + 1)
            }
            _ => 0,
        }
    }
    /// `kook`：{文,數,年,積X數}。
    pub fn kook(&self, ji: i64, tn: i64) -> Value {
        let acc = self.accnum(ji, tn);
        let k = {
            let r = acc.rem_euclid(72);
            if r == 0 { 72 } else { r }
        };
        let three_year = ["理天", "理地", "理人"][((k - 1) % 3) as usize];
        let mut dun = if [0, 1, 5, 2].contains(&ji) {
            "陽遁".to_string()
        } else if jieqi_is_winter_half(&self.jieqi) {
            "陽遁".into()
        } else {
            "陰遁".into()
        };
        if ji == 4 {
            let winter = jieqi_is_winter_half(&self.jieqi);
            let yang_stem = "甲丙戊庚壬".contains(self.gz(2).get(..3).unwrap_or(""));
            let first_half = "申酉戌亥子丑".contains(self.gz_branch(3));
            // 冬至半：陽 = (yang_stem == first_half)；夏至半取反
            let is_yang = (yang_stem == first_half) == winter;
            dun = if is_yang { "陽遁".into() } else { "陰遁".into() };
        }
        let name = match ji {
            0 => "年",
            1 => "月",
            2 => "日",
            3 => "時",
            _ => "分",
        };
        json!({
            "文": format!("{}{}局", dun, an2cn(k)),
            "數": k,
            "年": three_year,
            format!("積{}數", name): acc,
        })
    }
    /// `ty`：太乙数 —— arrangement=repeat(0..10,3)；陽:(a[3:15]+a[18:])*3，
    /// 陰:(a_r[:12]+a_r[15:-3])*3，按 kook.數 取（5 被跳过）。
    pub fn ty(&self, ji: i64, tn: i64) -> i64 {
        let arr: Vec<i64> = (0..10).flat_map(|n| [n; 3]).collect();
        let arr_r: Vec<i64> = arr.iter().rev().cloned().collect();
        let k = self.kook(ji, tn);
        let yy = s(&k["文"]).chars().next().unwrap_or('陽');
        let n = i64v(&k["數"]) as usize;
        let seq: Vec<i64> = if yy == '陽' {
            let mut v: Vec<i64> = arr[3..15].to_vec();
            v.extend_from_slice(&arr[18..]);
            v.repeat(3)
        } else {
            let mut v: Vec<i64> = arr_r[..12].to_vec();
            v.extend_from_slice(&arr_r[15..27]);
            v.repeat(3)
        };
        seq.get(n - 1).copied().unwrap_or(0)
    }
    /// `ty_gong`：太乙落宮（v3.16.0 由太乙數派生，與盤面 `num2gong(self.ty(...))` 同一口徑；
    /// 舊作查 `taiyi_pai` 一張表不分陰陽遁，陰遁 72 局全落錯宮）。
    pub fn ty_gong(&self, ji: i64, tn: i64) -> String {
        num2gong(self.ty(ji, tn)).to_string()
    }
    /// `getepoch`：求太乙的紀。
    pub fn getepoch(&self, ji: i64, tn: i64) -> Value {
        let acc = self.accnum(ji, tn);
        if [0, 1, 2].contains(&ji) {
            let mut find_ji = if acc.rem_euclid(360) == 1 { 1 } else { acc.rem_euclid(360) / 60 + 1 };
            let mut find_ji2 = {
                let v = acc.rem_euclid(360) % 72 % 24 / 3;
                if v == 0 { 1 } else { v }
            };
            if find_ji2 > 6 {
                find_ji2 -= 6;
            }
            if find_ji > 6 {
                find_ji -= 6;
            }
            let cnum: Vec<String> = cfg("cnum")
                .as_array()
                .map(|a| a.iter().map(|v| s(v).to_string()).collect())
                .unwrap_or_default();
            let pick = |n: i64| -> String {
                cnum.get((n - 1) as usize).cloned().unwrap_or_default()
            };
            json!({ "元": pick(find_ji2), "紀": pick(find_ji) })
        } else {
            let key = if ji == 3 { self.gz(2) } else { self.gz(3) };
            json!(format!(
                "第{}紀",
                s(&multi_key_get(&cfg("epochdict"), key).unwrap_or(Value::Null))
            ))
        }
    }
    /// `getyuan`：求太乙的元（jiazi[0::12] 五子）。
    pub fn getyuan(&self, ji: i64, tn: i64) -> String {
        let acc = self.accnum(ji, tn);
        let find = if (acc.rem_euclid(360)) as f64 == 1.0 {
            1
        } else {
            ((acc.rem_euclid(360)) as f64 / 72.0).round() as i64
        };
        let jl = self.jiazi();
        let five: Vec<&String> = jl.iter().step_by(12).collect();
        five.get(((find.max(1)) - 1) as usize)
            .map(|v| v.to_string())
            .unwrap_or_default()
    }
    /// `jiyuan`：太乙紀元。
    pub fn jiyuan(&self, ji: i64, tn: i64) -> String {
        if [3, 4].contains(&ji) {
            let ep = s(&self.getepoch(ji, tn)).to_string();
            let key = if ji == 4 || tn == 1 { self.gz(3) } else { self.gz(2) };
            format!(
                "{}{}元",
                ep,
                s(&multi_key_get(&cfg("jiyuan_dict"), key).unwrap_or(Value::Null))
            )
        } else {
            let ep = self.getepoch(ji, tn);
            format!(
                "第{}紀第{}{}元",
                s(&ep["紀"]),
                s(&ep["元"]),
                self.getyuan(ji, tn)
            )
        }
    }
    /// `year_chin`：太歲禽星 —— 年取太乙年（立春換年），無 0 年。
    pub fn year_chin(&self) -> String {
        let y = self.taiyi_year();
        let y = if y < 0 { y + 1 } else { y };
        let n = {
            let r = (y + 15).rem_euclid(28);
            if r == 0 { 28 } else { r }
        };
        su()[(n - 1) as usize].to_string()
    }
    /// `sf_num`：始擊值宿 = new_list(su, su_gong[sf])[yc+gong_num-1 wrap28]。
    pub fn sf_num(&self, ji: i64, tn: i64) -> String {
        self.su_obj_num(ji, tn, &self.sf(ji, tn))
    }
    /// `su_obj_num`：宿位推算。
    pub fn su_obj_num(&self, ji: i64, tn: i64, obj: &str) -> String {
        let _ = (ji, tn);
        if obj == "中" {
            return "中".into();
        }
        let gong_names = sixteen();
        let sf_z = gong_names.iter().position(|g| *g == obj).map(|p| p as i64 + 1).unwrap_or(0);
        let sf_su = s(&cfg("su_gong").get(obj).cloned().unwrap_or(Value::Null)).to_string();
        let su_l: Vec<String> = su().iter().map(|x| x.to_string()).collect();
        let yc = su_l
            .iter()
            .position(|x| x == &self.year_chin())
            .map(|p| p as i64 + 1)
            .unwrap_or(0);
        let total = yc + sf_z;
        let idx = if total > 28 { total - 28 } else { total };
        let rotated = new_list(&su_l.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(sf_su));
        s(rotated.get((idx - 1) as usize).unwrap_or(&Value::Null)).to_string()
    }
    /// `twenty_eightstar`：二十八宿（返回旋转后的 28 宿数组）。
    pub fn twenty_eightstar(&self, ji: i64, tn: i64) -> Value {
        let s_f = self.sf_num(ji, tn);
        let sf = self.sf(ji, tn);
        let su_l: Vec<String> = su().iter().map(|x| x.to_string()).collect();
        let su_r: Vec<String> = su_l.iter().rev().cloned().collect();
        let six = sixteen();
        let offs = [
            ("坤", -2i64), ("酉", -3), ("亥", -5), ("巳", 1), ("寅", 4), ("卯", 3),
            ("子", 6), ("未", -1), ("申", -2), ("戌", -4), ("艮", 4), ("巽", 1),
            ("丑", 5), ("午", 0), ("乾", -5),
        ];
        let idx = |l: &[String], v: &str| l.iter().position(|x| x == v).map(|p| p as i64).unwrap_or(-999);
        let mut num = idx(&su_r, &s_f) - idx(&six.iter().map(|x| x.to_string()).collect::<Vec<_>>(), &sf)
            + idx(&six.iter().map(|x| x.to_string()).collect::<Vec<_>>(), "巳")
            + offs.iter().find(|(g, _)| *g == sf).map(|(_, o)| *o).unwrap_or(2);
        num = if num > 28 {
            num - 28
        } else if num < 0 {
            num + 28
        } else if num == 0 {
            28
        } else {
            num
        };
        // 原版返回整个旋转后的 28 宿列表
        Value::Array(new_list(
            &su_r.iter().map(|x| json!(x)).collect::<Vec<_>>(),
            &json!(su_r[(num - 1) as usize]),
        ))
    }
    /// `se`：定目 —— new_list(gong1,wc)[len(prefix(hg→..ts))-1]。
    pub fn se(&self, ji: i64, tn: i64) -> String {
        let wc = self.skyeyes(ji, tn);
        let hg = self.hegod(ji);
        let ts = self.taishui(ji);
        let g1: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
        let start = new_list(&g1, &json!(hg));
        let n = start
            .iter()
            .position(|v| s(v) == ts)
            .map(|p| p + 1)
            .unwrap_or(0);
        let rotated = new_list(&g1, &json!(wc));
        s(rotated.get(n.max(1) - 1).unwrap_or(&Value::Null)).to_string()
    }
    /// `shensha`：推太乙當時法（ji∈{3,4} 才布十二神；否则固定串）。
    pub fn shensha(&self, ji: i64, tn: i64) -> Value {
        if ![3, 4].contains(&ji) {
            return json!("太乙時計才顯示");
        }
        let general = [
            "貴人", "螣蛇", "朱雀", "六合", "勾陳", "青龍", "天空", "白虎", "太常", "玄武", "太陰", "天后",
        ];
        let tiany = self
            .ty_gong(ji, tn)
            .replace("巽", "辰")
            .replace("坤", "申")
            .replace("艮", "丑")
            .replace("乾", "亥");
        let dz = self.di_zhi();
        let base: Vec<String> = if s(&self.kook(ji, tn)["文"]).starts_with('陽') {
            dz.clone()
        } else {
            dz.iter().rev().cloned().collect()
        };
        let order = new_list(&base.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(tiany));
        let mut m = Map::new();
        for (idx, b) in order.iter().enumerate() {
            m.insert(s(b).to_string(), json!(general.get(idx).copied().unwrap_or("")));
        }
        Value::Object(m)
    }
    /// `tianzi_go`：明天子巡狩之期術。
    pub fn tianzi_go(&self, ji: i64, tn: i64) -> String {
        match self.skyeyes(ji, tn).as_str() {
            "坤" => "天目在大武坤，出北方。".into(),
            "乾" => "天目在陰德乾，出東方。".into(),
            "艮" => "天目在和德艮，出南方。".into(),
            "巽" => "天目在大靈巽，出西方。".into(),
            _ => String::new(),
        }
    }
    /// `gudan`：推孤單以占成敗。0/5 不在两集合 → 原版 f-string 输出字面 "None"。
    pub fn gudan(&self, ji: i64, tn: i64) -> String {
        // multi_key_dict_get(ying_yang, d)：{1,3,7,9}→單陽 {2,4,6,8}→單陰 else None
        let one = |d: i64| -> &str {
            if [1, 3, 7, 9].contains(&d) {
                "單陽"
            } else if [2, 4, 6, 8].contains(&d) {
                "單陰"
            } else {
                "None"
            }
        };
        let hs = self.home_cal(ji, tn).to_string();
        let as_ = self.away_cal(ji, tn).to_string();
        if hs.len() == 1 {
            let d: i64 = hs.parse().unwrap_or(-1);
            let o = one(d);
            return format!("主筭得{}，{}", o, if o == "單陽" { "不利上，不利主人也。" } else { "沒不利也。" });
        }
        if as_.len() == 1 {
            let d: i64 = as_.parse().unwrap_or(-1);
            let o = one(d);
            return format!("客筭得{}，{}", o, if o == "單陽" { "沒不利也。" } else { "不利上，不利客人也。" });
        }
        for (calc, prefix) in [(hs.as_str(), "主算"), (as_.as_str(), "客算")] {
            if calc.len() == 2 {
                let digits: Vec<i64> = calc.chars().filter_map(|c| c.to_digit(10).map(|d| d as i64)).collect();
                let two = if [1, 3].contains(&digits[1]) { "孤陽" } else { "孤陰" };
                let first = one(digits[0]);
                let r = match (first, two) {
                    ("單陰", "孤陰") => Some(format!("{prefix}為單陰並孤陰，為重陰。")),
                    ("單陰", "孤陽") => Some(format!("{prefix}為單陰並孤陽，沒不利。")),
                    ("單陽", "孤陰") => Some(format!("{prefix}為單陽並孤陰，沒不利。")),
                    ("單陽", "孤陽") => Some(format!("{prefix}為單陽並孤陽，為重陽。")),
                    _ => None, // first 为 None（0/5）→ 原版继续下一轮
                };
                if let Some(out) = r {
                    return out;
                }
            }
        }
        String::new()
    }
    /// `wufu_gb`：明五福吉算所主術。
    pub fn wufu_gb(&self, ji: i64, tn: i64) -> String {
        let hc = self.home_cal(ji, tn);
        let m: &[&[i64]] = &[
            &[1, 11, 21, 31, 41], &[2, 12, 22, 32, 42], &[3, 13, 23, 33, 43],
            &[4, 14, 24, 34, 44], &[5, 15, 25, 35, 45], &[6, 16, 26, 36, 46],
            &[7, 17, 27, 37], &[8, 18, 28, 38], &[9, 19, 29, 39], &[10, 20, 30, 40],
        ];
        const TXT: [&str; 10] = [
            "福利於君主。", "福利於王候臣宰。", "福利於后妃。", "福利於太子。", "福利於太子。",
            "福利於師帥。", "福利於上將軍。", "福利於中將軍。", "福利於下將軍。", "福利於士卒。",
        ];
        for (i, set) in m.iter().enumerate() {
            if set.contains(&hc) {
                return TXT[i].into();
            }
        }
        String::new()
    }
    /// `tui_danger`：推陰陽以占厄會。
    pub fn tui_danger(&self, ji: i64, tn: i64) -> String {
        let tai_yi = self.ty(ji, tn);
        let hc = self.home_cal(ji, tn);
        let ac = self.away_cal(ji, tn);
        let yang_gong = [8, 3, 4, 9].contains(&tai_yi);
        let hr = if hc % 2 != 0 && yang_gong {
            "太乙在陽宮，主筭得奇，為重陽，厄在火，主厄。"
        } else if hc % 2 != 0 {
            "太乙在陰宮，主筭得奇，主沒厄。"
        } else if yang_gong {
            "太乙在陽宮，主筭得偶，主沒厄。"
        } else {
            "太乙在陰宮，主筭得偶，為重陰，厄在水，主厄。"
        };
        // 原版顺序：每條 if 独立覆盖 → 等价最终命中的分支
        let hr = if hc % 2 == 0 && !yang_gong {
            "太乙在陰宮，主筭得偶，為重陰，厄在水，主厄。"
        } else {
            hr
        };
        let hr = if hc % 2 == 0 && yang_gong {
            "太乙在陽宮，主筭得偶，主沒厄。"
        } else {
            hr
        };
        let ar = if ac % 2 != 0 && yang_gong {
            "太乙在陽宮，客筭得奇，為重陽，厄在火，客厄。"
        } else if ac % 2 != 0 {
            "太乙在陰宮，客筭得奇，客沒厄。"
        } else if yang_gong {
            "太乙在陽宮，客筭得偶，客沒厄。"
        } else {
            "太乙在陰宮，客筭得偶，為重陰，厄在水，客厄。"
        };
        format!("{hr}{ar}")
    }
    /// `ty_gong_dist`：太乙在天外地內法（tyg = num2gong(ty 数)）。
    pub fn ty_gong_dist(&self, ji: i64, tn: i64) -> String {
        let tai_yi = self.ty(ji, tn);
        let tyg = num2gong(tai_yi);
        if [1, 8, 3, 4].contains(&tai_yi) {
            format!("太乙在{tyg}，助主。")
        } else if [9, 2, 6, 7].contains(&tai_yi) {
            format!("太乙在{tyg}，助客。")
        } else {
            String::new()
        }
    }
    /// `sf`：始擊落宮 —— 計神加和德（艮），視天目所臨（`shiji_from_jigod`）；取不到才回落立成始擊表。
    pub fn sf(&self, ji: i64, tn: i64) -> String {
        let val = shiji_from_jigod(&self.skyeyes(ji, tn), &self.jigod(ji, 0));
        if !val.is_empty() {
            return val;
        }
        let k = i64v(&self.kook(ji, tn)["數"]);
        let seq = cfg_seq("sf_list");
        s(&cycle_get(&seq, k as usize).unwrap_or(Value::Null)).to_string()
    }
    /// `home_cal`/`away_cal`/`set_cal`：主算查表；客算從始擊起數、定算從定目起數（取不到才回落立成表）。
    fn cal3(&self, ji: i64, tn: i64) -> [i64; 3] {
        let k = self.kook(ji, tn);
        let yy = s(&k["文"]).chars().next().map(|c| c.to_string()).unwrap_or_default();
        find_cal(&yy, i64v(&k["數"]))
    }
    pub fn home_cal(&self, ji: i64, tn: i64) -> i64 {
        self.cal3(ji, tn)[0]
    }
    pub fn away_cal(&self, ji: i64, tn: i64) -> i64 {
        let val = count_suan_from_mu(&self.sf(ji, tn), &self.ty_gong(ji, tn));
        if val != 0 { val } else { self.cal3(ji, tn)[1] }
    }
    pub fn set_cal(&self, ji: i64, tn: i64) -> i64 {
        let val = count_suan_from_mu(&self.se(ji, tn), &self.ty_gong(ji, tn));
        if val != 0 { val } else { self.cal3(ji, tn)[2] }
    }
    /// `home_general`：原版 dict-trick —— <10→cal; %10==0→1; 10-20→-10; 20-30→-20; 30-40→-30; 否→cal。
    pub fn home_general(&self, ji: i64, tn: i64) -> i64 {
        let c = self.home_cal(ji, tn);
        if c < 10 {
            c
        } else if c % 10 == 0 {
            1
        } else if c < 20 {
            c - 10
        } else if c < 30 {
            c - 20
        } else if c < 40 {
            c - 30
        } else {
            c
        }
    }
    /// `away_general`：原版 —— ==1→1; <10→cal; %10==0→5; 10-20→-10; 20-30→-20; 30-40→-30; 否→5。
    pub fn away_general(&self, ji: i64, tn: i64) -> i64 {
        let c = self.away_cal(ji, tn);
        if c == 1 {
            1
        } else if c < 10 {
            c
        } else if c % 10 == 0 {
            5
        } else if c < 20 {
            c - 10
        } else if c < 30 {
            c - 20
        } else if c < 40 {
            c - 30
        } else {
            5
        }
    }
    /// `set_general`：定大將 = set_cal % 10（0→5）。
    pub fn set_general(&self, ji: i64, tn: i64) -> i64 {
        let g = self.set_cal(ji, tn) % 10;
        if g == 0 { 5 } else { g }
    }
    fn vgen(g: i64) -> i64 {
        let v = g * 3 % 10;
        if v == 0 { 5 } else { v }
    }
    pub fn home_vgen(&self, ji: i64, tn: i64) -> i64 {
        Self::vgen(self.home_general(ji, tn))
    }
    pub fn away_vgen(&self, ji: i64, tn: i64) -> i64 {
        Self::vgen(self.away_general(ji, tn))
    }
    pub fn set_vgen(&self, ji: i64, tn: i64) -> i64 {
        Self::vgen(self.set_general(ji, tn))
    }
    /// `kingbase`：君基 = (acc+250)%360//30 → new_list(di_zhi,"午")[n]（0 亦 1-based→首项）。
    pub fn kingbase(&self, ji: i64, tn: i64) -> String {
        let acc = self.accnum(ji, tn);
        let n = ((acc + 250).rem_euclid(360) / 30).max(1);
        let dz = new_list_str(&DI_ZHI, "午");
        cycle_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), n)
    }
    pub fn officerbase(&self, ji: i64, tn: i64) -> String {
        let k = i64v(&self.kook(ji, tn)["數"]);
        let arr: Vec<String> = cfg_seq("officer_base").iter().map(|v| s(v).into()).collect();
        cycle_str(&arr.iter().map(|x| x.as_str()).collect::<Vec<_>>(), k)
    }
    pub fn pplbase(&self, ji: i64, tn: i64) -> String {
        let k = i64v(&self.kook(ji, tn)["數"]);
        let dz = new_list_str(&DI_ZHI, "申");
        cycle_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), k)
    }
    pub fn fgd(&self, ji: i64, tn: i64) -> String {
        let k = i64v(&self.kook(ji, tn)["數"]);
        let arr: Vec<String> = cfg_seq("four_god").iter().map(|v| s(v).into()).collect();
        cycle_str(&arr.iter().map(|x| x.as_str()).collect::<Vec<_>>(), k)
    }
    pub fn skyyi(&self, ji: i64, tn: i64) -> String {
        let k = i64v(&self.kook(ji, tn)["數"]);
        let arr: Vec<String> = cfg_seq("sky_yi").iter().map(|v| s(v).into()).collect();
        cycle_str(&arr.iter().map(|x| x.as_str()).collect::<Vec<_>>(), k)
    }
    pub fn earthyi(&self, ji: i64, tn: i64) -> String {
        let k = i64v(&self.kook(ji, tn)["數"]);
        let arr: Vec<String> = cfg_seq("earth_yi").iter().map(|v| s(v).into()).collect();
        cycle_str(&arr.iter().map(|x| x.as_str()).collect::<Vec<_>>(), k)
    }
    pub fn zhifu(&self, ji: i64, tn: i64) -> String {
        let k = i64v(&self.kook(ji, tn)["數"]);
        let arr: Vec<String> = cfg_seq("zhi_fu").iter().map(|v| s(v).into()).collect();
        cycle_str(&arr.iter().map(|x| x.as_str()).collect::<Vec<_>>(), k)
    }
    /// `flyfu`：飛符 = (acc%360%36/3) → new_list(di_zhi,"辰")[n]，空→"中"。
    pub fn flyfu(&self, ji: i64, tn: i64) -> String {
        let acc = self.accnum(ji, tn);
        let n = acc.rem_euclid(360) % 36 / 3;
        let dz = new_list_str(&DI_ZHI, "辰");
        let r = cycle_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), n);
        if r.is_empty() { "中".into() } else { r }
    }
    /// 推三門具不具
    pub fn threedoors(&self, ji: i64, tn: i64) -> String {
        let tai_yi = self.ty(ji, tn);
        let eightd = self.geteightdoors(ji, tn);
        let door = s(&eightd[tai_yi.to_string()]);
        if ["休", "生", "開"].contains(&door) {
            "三門不具。".into()
        } else {
            "三門具。".into()
        }
    }
    /// 推五將發不發
    pub fn fivegenerals(&self, ji: i64, tn: i64) -> String {
        generals_fa(
            &self.situations(ji, tn),
            self.home_general(ji, tn),
            self.away_general(ji, tn),
        )
    }
    /// 推主客相闗法
    pub fn wc_n_sj(&self, ji: i64, tn: i64) -> String {
        let wc_f = ganzhi_wuxing(&self.skyeyes(ji, tn));
        let sj_f = ganzhi_wuxing(&self.sf(ji, tn));
        let home_g = self.home_general(ji, tn);
        let tai_yi = self.ty(ji, tn);
        let hguan = s(&multi_key_get(&cfg("nayin_wuxing"), self.gz(3)).unwrap_or(Value::Null)).to_string();
        // 原版第二個 if/else 恆覆蓋第一個 if：guan = 客關 iff hguan==sj_f，否則 關
        let _ = wc_f == hguan; // 原版 "主關" 分支为死赋值
        let guan = if hguan == sj_f { "客關" } else { "關" };
        let rel = s(&multi_key_get(&cfg("wuxing_relation_2"), &format!("{wc_f}{sj_f}")).unwrap_or(Value::Null)).to_string();
        match rel.as_str() {
            "我尅" if tai_yi == home_g => "主將囚，不利主".into(),
            "我尅" => "主尅客，主勝".into(),
            "尅我" => format!("{guan}得主人，客勝"),
            "比和" | "生我" | "我生" => format!("{guan}{rel}，和"),
            _ => String::new(),
        }
    }
    /// `config.eight_door(accnum)`：值事门 —— acc%240（0→120），//30（%30!=0 再 +1，==0→1）。
    pub fn eight_door(&self, acc: i64) -> String {
        let mut accm = acc.rem_euclid(240);
        if accm == 0 {
            accm = 120;
        }
        let mut z = accm / 30;
        if z % 30 != 0 {
            z += 1;
        } else if z == 0 {
            z = 1;
        }
        let door = self.door_seq();
        door.get((z - 1) as usize).cloned().unwrap_or_default()
    }
    /// `geteightdoors`：八門分佈。
    pub fn geteightdoors(&self, ji: i64, tn: i64) -> Value {
        let acc = self.accnum(ji, tn);
        let tai_yi = self.ty(ji, tn);
        let mut order: Vec<i64> = vec![8, 3, 4, 9, 2, 7, 6, 1];
        if let Some(pos) = order.iter().position(|x| *x == tai_yi) {
            order.rotate_left(pos);
        }
        let door_start = self.eight_door(acc);
        let mut doors: Vec<String> = self.door_seq();
        if let Some(pos) = doors.iter().position(|d| d == &door_start) {
            doors.rotate_left(pos);
        }
        if ji != 3 {
            let mut m = Map::new();
            for (idx, num) in order.iter().enumerate() {
                m.insert(num.to_string(), json!(doors[idx % doors.len()]));
            }
            return Value::Object(m);
        }
        // ji==3：時計按冬夏半推另一套旋转
        let mut num = if jieqi_is_winter_half(&self.jieqi) {
            acc.rem_euclid(240) % 30
        } else {
            acc.rem_euclid(120) % 30
        };
        if num > 8 {
            num %= 8;
        }
        if num == 0 {
            num = 8;
        }
        let anchor = order[((num - 1) % 8) as usize];
        let mut rot = order.clone();
        if let Some(pos) = rot.iter().position(|x| *x == anchor) {
            rot.rotate_left(pos);
        }
        let mut m = Map::new();
        for (idx, nn) in rot.iter().enumerate() {
            m.insert(nn.to_string(), json!(doors[idx % doors.len()]));
        }
        Value::Object(m)
    }
    pub fn door_seq(&self) -> Vec<String> {
        // 原版 self.door = list("開休生傷杜景死驚")
        vec![
            "開".into(), "休".into(), "生".into(), "傷".into(),
            "杜".into(), "景".into(), "死".into(), "驚".into(),
        ]
    }
}

const DI_ZHI: [&str; 12] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const GAN: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

/// `config.find_cal` 陽遁/陰遁立成表（v3.16.1 補訂定算 8 格：陽 6/27/57/58 → 32/24/1/37，陰 6/13/27/60 → 30/13/16/23）。
pub fn find_cal(yy: &str, num: i64) -> [i64; 3] {
    const YANG: [[i64; 3]; 72] = [
        [7,13,13],[6,1,1],[1,40,32],[25,17,10],[25,14,1],[25,10,32],[8,25,9],[1,22,3],[3,15,33],[1,12,25],[4,4,13],[37,1,4],[18,19,19],[10,9,9],[9,7,6],[1,33,26],[7,27,16],[7,26,11],[8,32,14],[7,26,2],[2,17,33],[16,30,1],[16,23,32],[16,17,23],[39,40,40],[32,31,31],[31,28,24],[14,9,38],[13,39,26],[10,32,17],[33,10,34],[25,8,24],[24,3,15],[26,4,11],[25,28,1],[25,27,36],[1,7,7],[6,35,35],[35,34,26],[27,19,12],[27,16,3],[27,12,34],[8,17,1],[33,14,32],[32,7,25],[5,16,29],[4,8,17],[1,5,8],[24,25,25],[16,15,15],[15,13,6],[39,31,24],[38,25,14],[38,24,9],[16,3,22],[15,34,10],[10,25,1],[12,26,37],[12,19,28],[12,13,19],[33,34,34],[26,25,25],[25,22,18],[16,11,7],[15,1,28],[12,34,19],[25,2,26],[17,8,16],[16,32,7],[30,4,15],[29,32,5],[29,31,9],
    ];
    const YIN: [[i64; 3]; 72] = [
        [5,29,7],[4,17,1],[1,16,30],[25,33,2],[25,30,1],[17,26,30],[2,3,3],[1,7,7],[7,33,27],[1,34,25],[6,26,19],[35,23,8],[12,37,13],[12,27,11],[11,25,4],[1,15,24],[3,9,16],[3,8,9],[14,16,16],[13,10,10],[10,1,39],[24,14,1],[24,7,40],[16,1,29],[31,16,32],[30,7,29],[29,4,16],[8,25,32],[7,15,26],[2,8,15],[27,28,28],[27,26,26],[26,18,15],[26,22,9],[25,10,1],[25,9,34],[1,25,3],[4,13,37],[37,12,26],[33,1,10],[33,38,9],[25,34,38],[2,1,1],[39,38,38],[38,31,25],[7,1,31],[6,32,25],[1,29,14],[16,1,17],[16,31,15],[15,29,4],[33,7,16],[32,1,8],[32,8,1],[16,18,18],[15,12,12],[12,3,1],[18,8,35],[18,1,34],[10,35,23],[27,12,28],[26,3,25],[25,4,12],[16,33,3],[15,23,34],[10,16,23],[25,26,26],[25,24,24],[24,16,13],[32,28,15],[31,16,7],[31,15,1],
    ];
    let t = if yy == "陽" { &YANG } else { &YIN };
    if num >= 1 && num <= 72 { t[(num - 1) as usize] } else { [0, 0, 0] }
}

fn jieqi_is_winter_half(jq: &str) -> bool {
    // 原版 jqmap：冬至起 12 节气属「冬至」半（陽遁域），夏至半属陰遁。
    let order: Vec<String> = table("kintaiyi.jieqi","jieqi_name")
        .as_array()
        .map(|a| a.iter().map(|v| s(v).into()).collect())
        .unwrap_or_default();
    let winter: Vec<String> = new_list_str(
        &order.iter().map(|x| x.as_str()).collect::<Vec<_>>(),
        "冬至",
    )[..12.min(order.len())]
        .to_vec();
    winter.iter().any(|j| j == jq)
}

#[allow(dead_code)]
fn find_half(branch: &str) -> &'static str {
    if "申酉戌亥子丑".contains(branch) {
        "申酉戌亥子丑"
    } else {
        "寅卯辰巳午未"
    }
}

// ==================== config.py 函数层 ====================

/// `config.divide`：整除至不整除（num<=0 → "請輸入一個正整數" 哨兵串，调用点皆正）。
fn divide(num: i64, d: i64) -> i64 {
    let mut n = num;
    while n % d == 0 {
        n /= d;
    }
    n
}

/// `config.taiyi_name`。
pub fn taiyi_name(ji: i64) -> &'static str {
    match ji {
        0 => "年計",
        1 => "月計",
        2 => "日計",
        3 => "時計",
        4 => "分計",
        _ => "",
    }
}

/// `config.ty_method`。
pub fn ty_method(tn: i64) -> &'static str {
    match tn {
        0 => "太乙統宗",
        1 => "太乙金鏡",
        2 => "太乙淘金歌",
        3 => "太乙局",
        4 => "太乙淘金歌時計捷法",
        _ => "",
    }
}

/// `config.cal_des`：算数评断（numdict 在表）。
pub fn cal_des(num: i64) -> Value {
    let mut out: Vec<Value> = Vec::new();
    if num > 10 && num % 10 > 5 {
        out.push(json!("三才足數"));
    }
    if num < 10 {
        out.push(json!("無天，二曜虛蝕、五緯失度、慧孛飛流、霜雹為害"));
    }
    if num % 10 < 5 {
        out.push(json!("無地，有崩地震、川竭蝗蝻之象"));
    }
    if num % 10 == 0 {
        out.push(json!("無人，口舌妖言更相殘賊，疾疫、遷移、流亡"));
    }
    if let Some(v) = cfg("numdict").get(num.to_string()) {
        out.push(v.clone());
    }
    Value::Array(out)
}

/// `config.wuxing`（accnum→宮名）。
pub fn wuxing(acc: i64) -> String {
    let f = acc.rem_euclid(5);
    if f == 0 {
        let fv = divide(acc, 5);
        let g1 = gong1();
        g1[((fv % 5 - 1).rem_euclid(16)) as usize].to_string()
    } else {
        ["乾", "子", "艮", "巽", "坤"][((f - 1) % 5) as usize].to_string()
    }
}

/// `config.kingfu`（帝符）。
pub fn kingfu(acc: i64) -> String {
    let mut n = acc.rem_euclid(20);
    if n == 0 {
        n = divide(acc, 20) % 20;
    }
    if n > 16 {
        n -= 16;
    }
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1v, &json!("戌"));
    s(&cycle_get(&rot, n as usize).unwrap_or(Value::Null)).to_string()
}

/// `config.tian_wang`（天皇）。
pub fn tian_wang(acc: i64) -> String {
    let tw = acc.rem_euclid(20);
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    if tw == 0 {
        let mut tw_v = divide(acc, 20) % 20;
        if tw_v > 16 {
            tw_v -= 16;
        }
        s(&cycle_get(&g1v, tw_v as usize).unwrap_or(Value::Null)).to_string()
    } else {
        let rot = new_list(&g1v, &json!("申"));
        s(&cycle_get(&rot, tw as usize).unwrap_or(Value::Null)).to_string()
    }
}

/// `config.tian_shi`（天時）。
pub fn tian_shi(acc: i64) -> String {
    let tw = acc.rem_euclid(12);
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    if tw == 0 {
        let mut tw_v = divide(acc, 12) % 12;
        if tw_v > 16 {
            tw_v -= 16;
        }
        s(&cycle_get(&g1v, tw_v as usize).unwrap_or(Value::Null)).to_string()
    } else {
        let rot = new_list(&g1v, &json!("寅"));
        s(&cycle_get(&rot, tw as usize).unwrap_or(Value::Null)).to_string()
    }
}

/// `config.taijun`（太尊）。
pub fn taijun(acc: i64) -> String {
    let f = acc.rem_euclid(4);
    if f == 0 {
        let mut f_v = divide(acc, 4) % 4;
        if f_v > 16 {
            f_v -= 16;
        }
        let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
        s(&cycle_get(&g1v, f_v as usize).unwrap_or(Value::Null)).to_string()
    } else {
        ["子", "午", "卯", "酉"][((f - 1) % 4) as usize].to_string()
    }
}

/// `config.flybird`（飛鳥 → 宮數或"坤"）。
pub fn flybird(acc: i64) -> Value {
    let f = acc.rem_euclid(8);
    if f == 0 {
        json!("坤")
    } else {
        json!([1, 8, 3, 4, 9, 2, 7, 6][((f - 1) % 8) as usize])
    }
}

/// `config.threewind`/`fivewind`/`eightwind`（accnum→數）。
pub fn threewind(acc: i64) -> i64 {
    let f = acc.rem_euclid(9);
    if f == 0 {
        divide(acc, 9) % 9
    } else {
        let t = [7, 2, 6, 1, 3, 9, 4, 8];
        let idx = if f % 9 == 0 { f / 9 } else { f % 9 };
        t[((idx - 1).rem_euclid(8)) as usize]
    }
}
pub fn fivewind(acc: i64) -> i64 {
    let f = acc.rem_euclid(29);
    if f == 0 {
        divide(acc, 29) % 29
    } else {
        let t = [1, 3, 5, 7, 9, 2, 4, 6, 8];
        let idx = if f % 9 == 0 { f / 9 } else { f % 9 };
        t[((idx - 1).rem_euclid(9)) as usize]
    }
}
pub fn eightwind(acc: i64) -> i64 {
    let f = acc.rem_euclid(9);
    if f == 0 {
        divide(acc, 9) % 9
    } else {
        let t = [2, 3, 4, 6, 7, 8, 9, 1];
        let idx = if f % 9 == 0 { f / 9 } else { f % 9 };
        t[((idx - 1).rem_euclid(8)) as usize]
    }
}

/// `config.wufu_year`/`bigyo_year`/`smyo_year`（按太乙年，無公元 0 年）。
pub fn wufu_year(year: i64) -> i64 {
    let a = 12607 + year + if year < 0 { 1 } else { 0 };
    [1, 3, 9, 7, 5][((a.rem_euclid(225)) / 45) as usize]
}
pub fn bigyo_year(year: i64) -> i64 {
    let a = 12607 + year + if year < 0 { 1 } else { 0 };
    [7, 8, 9, 1, 2, 3, 4, 6][(((a.rem_euclid(4320)).rem_euclid(288)) / 36) as usize]
}
pub fn smyo_year(year: i64) -> i64 {
    let a = 2637 + year + if year < 0 { 1 } else { 0 };
    [1, 2, 3, 4, 6, 7, 8, 9][(((a.rem_euclid(240)).rem_euclid(24)) / 3) as usize]
}

/// `config.yangjiu`/`baliu`（陽九/百六 → 地支，按太乙年，無公元 0 年）。
pub fn yangjiu(year: i64) -> String {
    let a = year + 12607 + if year < 0 { 1 } else { 0 };
    let getyj = a.rem_euclid(4560).rem_euclid(456).rem_euclid(12);
    let dz = new_list_str(&DI_ZHI, "寅");
    let n = if getyj >= 12 { getyj % 12 } else if getyj == 0 { 12 } else { getyj };
    cycle_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), n)
}
pub fn baliu(year: i64) -> String {
    let a = year + 12607 + if year < 0 { 1 } else { 0 };
    let getbl = a.rem_euclid(4320).rem_euclid(288).rem_euclid(24);
    if getbl > 12 {
        let n = (getbl - 12) % 12;
        let dz = new_list_str(&DI_ZHI, "卯");
        cycle_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), n.max(1))
    } else if getbl == 0 {
        "申".into()
    } else {
        let dz = new_list_str(&DI_ZHI, "酉");
        cycle_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), getbl)
    }
}

/// `config.suenwl`：推多少以占勝負。
pub fn suenwl(hc: i64, ac: i64, hg: i64, ag: i64) -> String {
    if ac < hc && hg != 5 {
        "客以少筭臨多，主人勝也。".into()
    } else if ac < hc {
        "雖客以少筭臨多，惟主人不出中門，主客俱不利，和。".into()
    } else if ac > hc && ag != 5 {
        "客以多筭臨少，主人敗也。".into()
    } else if ac > hc {
        "雖客以多筭臨少，惟客人不出中門，主客俱不利，和。".into()
    } else {
        "主客旗鼓相當。".into()
    }
}

/// 七大兵法：leigong/lijin/lion/cloud/tiger/dragon/returnarmy。
pub fn leigong(ty: i64) -> String {
    let find_ty = match ty {
        1 => "乾", 2 => "午", 3 => "艮", 4 => "卯",
        6 => "酉", 7 => "坤", 8 => "子", 9 => "巽",
        _ => "",
    };
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1v, &json!(find_ty));
    s(rot.get(5 - 1).unwrap_or(&Value::Null)).to_string() // range(1,17).get(1+4)=index4
}
pub fn lijin(year_branch: &str) -> String {
    // 原版 zip(di_zhi, range(1,13)) → 1-based；再作 rot 的 0-based 索引（=pos+1 本身）
    let year = DI_ZHI.iter().position(|z| *z == year_branch).map(|p| p as i64 + 1).unwrap_or(0);
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1v, &json!("寅"));
    s(rot.get(year as usize).unwrap_or(&Value::Null)).to_string()
}
pub fn lion(year_branch: &str) -> String {
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1v, &json!(year_branch));
    s(rot.get(4).unwrap_or(&Value::Null)).to_string()
}
pub fn cloud(hg_num: i64) -> String {
    let g1r: Vec<String> = gong1().iter().rev().map(|x| x.to_string()).collect();
    let g1rv: Vec<Value> = g1r.iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1rv, &json!("寅"));
    s(rot.get(hg_num as usize).unwrap_or(&Value::Null)).to_string()
}
pub fn tiger(ty: i64) -> String {
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1v, &json!("寅"));
    s(rot.get(ty as usize).unwrap_or(&Value::Null)).to_string()
}
pub fn dragon(ty: i64) -> String {
    let g1r: Vec<String> = gong1().iter().rev().map(|x| x.to_string()).collect();
    let g1rv: Vec<Value> = g1r.iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1rv, &json!("寅"));
    s(rot.get(ty as usize).unwrap_or(&Value::Null)).to_string()
}pub fn returnarmy(ag_num: i64) -> String {
    let g1v: Vec<Value> = gong1().iter().map(|x| json!(x)).collect();
    let rot = new_list(&g1v, &json!("寅"));
    s(rot.get(ag_num as usize).unwrap_or(&Value::Null)).to_string()
}

/// `config.kingyear`：年號（ruler_data 7-stride）。
pub fn kingyear(year: i64) -> String {
    let data = cfg("ruler_data");
    let arr = match data.as_array() {
        Some(a) => a,
        None => return String::new(),
    };
    let n = arr.len() / 7;
    // ruler_data 年份为字符串（"-2069" 等），原版 int(x)
    let years: Vec<i64> = (0..n)
        .map(|i| {
            let v = &arr[i * 7];
            v.as_i64().or_else(|| v.as_str().and_then(|x| x.parse().ok())).unwrap_or(0)
        })
        .collect();
    let idx = years
        .iter()
        .enumerate()
        .min_by_key(|(_, y)| (*y - year).abs())
        .map(|(i, _)| i)
        .unwrap_or(0);
    let field = |i: usize, stride: usize| -> String {
        s(&arr.get(i * 7 + stride).cloned().unwrap_or(Value::Null)).to_string()
    };
    if year == years[idx] {
        format!("{}{}{} {}元年", field(idx, 3), field(idx, 4), field(idx, 5), field(idx, 6))
    } else if year > years[idx] {
        format!("{}{}{} {}{}年", field(idx, 3), field(idx, 4), field(idx, 5), field(idx, 6), an2cn(year - years[idx] + 1))
    } else if year > 0 && idx >= 1 {
        format!("{}{}{} {}{}年", field(idx - 1, 3), field(idx - 1, 4), field(idx - 1, 5), field(idx - 1, 6), an2cn(year - years[idx - 1] + 1))
    } else if year < 0 && idx >= 1 {
        format!("{}{}{} {}{}年", field(idx - 1, 3), field(idx - 1, 4), field(idx - 1, 5), field(idx - 1, 6), an2cn(year - years[idx - 1] + 2))
    } else {
        String::new()
    }
}

/// 五子元局共享序列：c = 甲子/丙子/戊子/庚子/壬子 各起 72 甲子环；d = 1/73/145/217/289 起 72 数列。
fn five_zi_seq() -> (Vec<Vec<String>>, Vec<Vec<i64>>) {
    let jl: Vec<String> = (0..60).map(|x| format!("{}{}", GAN[x % 10], DI_ZHI[x % 12])).collect();
    let a = ["甲子", "丙子", "戊子", "庚子", "壬子"];
    let b = [1i64, 73, 145, 217, 289];
    let c: Vec<Vec<String>> = a
        .iter()
        .map(|anchor| {
            let mut v = new_list_str(&jl.iter().map(|x| x.as_str()).collect::<Vec<_>>(), anchor);
            v.extend(v.clone());
            v[..72].to_vec()
        })
        .collect();
    let d: Vec<Vec<i64>> = b.iter().map(|i| (*i..*i + 72).collect()).collect();
    (c, d)
}
/// `config.five_zi_yuan`。
pub fn five_zi_yuan(taiyiju: i64, gangzhi: &str) -> String {
    let (c, d) = five_zi_seq();
    let hit = (0..5).find(|&i| c[i][(taiyiju - 1) as usize] == gangzhi).map(|i| d[i][(taiyiju - 1) as usize]);
    match hit {
        Some(v) => format!("{}局", an2cn(v)),
        None => "None局".into(),
    }
}
/// `config.min_five_zi_yuan`（支序 -2 移位；key 用 taiyiju-2，val 用 taiyiju-1）。
pub fn min_five_zi_yuan(taiyiju: i64, gangzhi: &str) -> String {
    let stem = &gangzhi[..3];
    let br = &gangzhi[3..6];
    let br_idx = DI_ZHI.iter().position(|z| *z == br).unwrap_or(0) as i64;
    let shifted = DI_ZHI[((br_idx - 2).rem_euclid(12)) as usize];
    let gz = format!("{stem}{shifted}");
    let (c, d) = five_zi_seq();
    // 原版 c[i][taiyiju-2]：taiyiju==1 时 Python 负索引 → 末元素
    let ci = ((taiyiju - 2).rem_euclid(72)) as usize;
    let hit = (0..5).find(|&i| c[i][ci] == gz).map(|i| d[i][(taiyiju - 1) as usize]);
    match hit {
        Some(v) => format!("{}局", an2cn(v)),
        None => "None局".into(),
    }
}

/// `config.starhouse`：二十八宿值日（distance = 距当前节气起整日数）。
pub fn starhouse(jieqi_name_now: &str, distance: i64) -> String {
    const NUMLIST: [i64; 28] = [
        13, 9, 16, 5, 5, 17, 10, 24, 7, 11, 10, 18, 17, 10, 17, 13, 14, 11, 16, 1, 9, 30, 3, 14,
        7, 19, 19, 18,
    ];
    const JQSULIST: [(&str, i64); 24] = [
        ("斗", 9), ("斗", 24), ("女", 8), ("危", 2), ("室", 1), ("壁", 1), ("奎", 4), ("婁", 2),
        ("胃", 4), ("昴", 4), ("畢", 8), ("參", 6), ("井", 12), ("井", 27), ("柳", 8), ("張", 3),
        ("翼", 1), ("翼", 16), ("軫", 13), ("角", 9), ("氐", 2), ("房", 1), ("尾", 6), ("箕", 4),
    ];
    let su_l = su();
    let mut gensulist: Vec<String> = Vec::new();
    for (i, s_) in su_l.iter().enumerate() {
        for _ in 0..NUMLIST[i] {
            gensulist.push(s_.clone());
        }
    }
    let zhoutian = gensulist.len() as i64;
    let alljq: Vec<String> = table("kintaiyi.jieqi", "jieqi_name")
        .as_array()
        .map(|a| a.iter().map(|v| s(v).to_string()).collect())
        .unwrap_or_default();
    let njq = new_list_str(&alljq.iter().map(|x| x.as_str()).collect::<Vec<_>>(), "冬至");
    let anchor = njq.iter().position(|n| n == jieqi_name_now).map(|i| JQSULIST[i]);
    let (asu, adeg) = match anchor {
        Some(a) => a,
        None => return String::new(),
    };
    let base = gensulist.iter().position(|x| x == asu).unwrap_or(0) as i64;
    let num = base + adeg + distance;
    gensulist[(num % zhoutian).rem_euclid(zhoutian) as usize].clone()
}

/// `config.gpan`：金函玉鏡（太乙版）。
pub fn gpan(jieqi_now: &str, dgz: &str) -> Value {
    let alljq: Vec<String> = table("kintaiyi.jieqi", "jieqi_name")
        .as_array()
        .map(|a| a.iter().map(|v| s(v).to_string()).collect())
        .unwrap_or_default();
    let njq = new_list_str(&alljq.iter().map(|x| x.as_str()).collect::<Vec<_>>(), "冬至");
    let dh = if njq[..12].iter().any(|j| j == jieqi_now) { "冬至" } else { "夏至" };
    let yy = if dh == "冬至" { "陽遁" } else { "陰遁" };
    let split = |t: &str| -> Vec<String> {
        t.chars().map(|c| c.to_string()).collect()
    };
    let eg = split("坎坤震巽乾兌艮離");
    let eight_gua = split("坎坤震巽中乾兌艮離");
    let clockwise = split("坎艮震巽離坤兌乾");
    let door_r = split("休生傷杜景死驚開");
    let jl: Vec<String> = (0..60).map(|x| format!("{}{}", GAN[x % 10], DI_ZHI[x % 12])).collect();
    let cyc: Vec<&str> = if dh == "冬至" {
        vec!["艮", "離", "坎", "坤", "震", "巽", "中", "乾", "兌"]
    } else {
        vec!["坤", "坎", "離", "艮", "兌", "乾", "中", "巽", "震"]
    };
    let gong = jl.iter().position(|g| g == dgz).map(|i| cyc[i % 9]).unwrap_or("");
    let rotate_order: Vec<String> = if yy == "陽遁" {
        eight_gua.clone()
    } else {
        eight_gua.iter().rev().cloned().collect()
    };
    let a_gong = new_list(&rotate_order.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(gong));
    let golden_d = cfg_seq("golden_d");
    let mut star_pai = Map::new();
    for (i, g) in a_gong.iter().enumerate() {
        star_pai.insert(s(g).to_string(), golden_d.get(i).cloned().unwrap_or(Value::Null));
    }
    let triple: Vec<usize> = (0..21).map(|x| x * 3).collect();
    let b: Vec<Vec<String>> = (0..20).map(|i| jl[triple[i]..triple[i + 1]].to_vec()).collect();
    let eg_cyc: Vec<String> = if yy == "陽遁" {
        eg.clone()
    } else {
        eg.iter().rev().cloned().collect()
    };
    let grp_idx = b.iter().position(|g| g.iter().any(|x| x == dgz)).unwrap_or(0);
    let rest = eg_cyc[grp_idx % eg_cyc.len()].clone();
    let door_order: Vec<String> = if yy == "陽遁" {
        new_list_str(&clockwise.iter().map(|x| x.as_str()).collect::<Vec<_>>(), &rest)
    } else {
        let rev: Vec<String> = clockwise.iter().rev().cloned().collect();
        new_list_str(&rev.iter().map(|x| x.as_str()).collect::<Vec<_>>(), &rest)
    };
    let mut the_doors = Map::new();
    for (i, g) in door_order.iter().enumerate() {
        the_doors.insert(g.clone(), json!(door_r[i % 8]));
    }
    json!({ "門": Value::Object(the_doors), "星": Value::Object(star_pai) })
}

/// `jieqi.gong_wangzhuai`：八宮旺衰。
pub fn gong_wangzhuai(j_q: &str) -> Value {
    let wangzhuai = ["旺", "相", "胎", "沒", "死", "囚", "休", "廢"];
    let wz_num = [3i64, 4, 9, 2, 7, 6, 1, 8];
    let alljq: Vec<String> = table("kintaiyi.jieqi", "jieqi_name")
        .as_array()
        .map(|a| a.iter().map(|v| s(v).to_string()).collect())
        .unwrap_or_default();
    let eight_starts: Vec<String> = alljq.iter().step_by(3).cloned().collect();
    let group_of: [(&str, [&str; 3]); 8] = [
        ("春分", ["春分", "清明", "穀雨"]), ("立夏", ["立夏", "小滿", "芒種"]),
        ("夏至", ["夏至", "小暑", "大暑"]), ("立秋", ["立秋", "處暑", "白露"]),
        ("秋分", ["秋分", "寒露", "霜降"]), ("立冬", ["立冬", "小雪", "大雪"]),
        ("冬至", ["冬至", "小寒", "大寒"]), ("立春", ["立春", "雨水", "驚蟄"]),
    ];
    let group = group_of.iter().find(|(_, g)| g.contains(&j_q)).map(|(k, _)| *k).unwrap_or("");
    let anchor = eight_starts.iter().position(|e| e == group).map(|i| wz_num[i]).unwrap_or(0);
    let mut nums: Vec<i64> = wz_num.to_vec();
    if let Some(pos) = nums.iter().position(|x| *x == anchor) {
        nums.rotate_left(pos);
    }
    let mut m = Map::new();
    for (i, n) in nums.iter().enumerate() {
        m.insert(n.to_string(), json!(wangzhuai[i % 8]));
    }
    Value::Object(m)
}

// ==================== Taiyi 方法补齐 ====================

impl TaiyiCtx {
    /// `get_five_yuan_kook`：太乙五子元局 = 文[:2] + five_zi_yuan(kook數, gz[ji])（ji4→min）。
    pub fn five_yuan_kook(&self, ji: i64, tn: i64) -> String {
        let k = self.kook(ji, tn);
        let head: String = s(&k["文"]).chars().take(2).collect();
        let gz = self.gz(ji.clamp(0, 4) as usize).to_string();
        let num = i64v(&k["數"]);
        let tail = if ji != 4 {
            five_zi_yuan(num, &gz)
        } else {
            min_five_zi_yuan(num, &gz)
        };
        // 原版 try/except ValueError → 查表 miss（an2cn(None)）时整式返回 ""
        if tail == "None局" {
            String::new()
        } else {
            format!("{head}{tail}")
        }
    }

    /// 原版 `config.suenwl` 包装（推多少以占勝負）。
    pub fn suenwl_call(&self, ji: i64, tn: i64) -> String {
        suenwl(
            self.home_cal(ji, tn),
            self.away_cal(ji, tn),
            self.home_general(ji, tn),
            self.away_general(ji, tn),
        )
    }

    /// `flybird_wl`：推太乙風雲飛鳥助戰法 —— 原版传 taiyi_acumyear(tn) 给 flybird（笔误照抄）。
    pub fn flybird_wl(&self, ji: i64, tn: i64) -> String {
        let fb = flybird(tn);
        let hg = self.home_general(ji, tn);
        let ag = self.away_general(ji, tn);
        let hvg = self.home_vgen(ji, tn);
        let avg = self.away_vgen(ji, tn);
        let ty = self.ty(ji, tn);
        let gong2_v = cfg("gong2");
        let wc = i64v(&gong2_v.get(self.skyeyes(ji, tn)).cloned().unwrap_or(Value::Null));
        let sj = i64v(&gong2_v.get(self.sf(ji, tn)).cloned().unwrap_or(Value::Null));
        let eq = |x: &Value, n: i64| x.as_i64() == Some(n);
        if eq(&fb, ty) {
            "太乙所在宮有風雲飛鳥等來衝格迫擊太乙者，大敗之兆。".into()
        } else if eq(&fb, wc) {
            "從主目上去擊客，主勝".into()
        } else if eq(&fb, sj) {
            "從客目上去擊主，客勝".into()
        } else if eq(&fb, hg) || eq(&fb, hvg) {
            "飛鳥扶主人陣者，主人勝".into()
        } else if eq(&fb, ag) || eq(&fb, avg) {
            "飛鳥扶客人陣者，客人勝".into()
        } else {
            "飛鳥方向不明確，和".into()
        }
    }

    /// `geteightdoors_text`：an2cn 键 + "|" 分隔的文本版。
    pub fn geteightdoors_text(&self, ji: i64, tn: i64) -> String {
        let d = self.geteightdoors(ji, tn);
        let mut parts: Vec<String> = Vec::new();
        if let Value::Object(m) = &d {
            for (k, v) in m.iter() {
                parts.push(format!("{}: {}", an2cn(k.parse().unwrap_or(0)), s(v)));
            }
        }
        parts.join(" | ")
    }

    /// 共用取数：ming_* 系列同宫判定。
    fn ming_common(&self, ji: i64, tn: i64) -> [String; 10] {
        [
            self.kingbase(ji, tn),
            self.officerbase(ji, tn),
            self.pplbase(ji, tn),
            num2gong(wufu_year(self.taiyi_year())).to_string(),
            self.ty_gong(ji, tn),
            self.skyyi(ji, tn),
            self.earthyi(ji, tn),
            self.fgd(ji, tn),
            self.zhifu(ji, tn),
            String::new(),
        ]
    }
    fn ming_bs(&self) -> (String, String) {
        (
            num2gong(bigyo_year(self.taiyi_year())).to_string(),
            num2gong(smyo_year(self.taiyi_year())).to_string(),
        )
    }

    pub fn ming_kingbase(&self, ji: i64, tn: i64) -> String {
        let m = self.ming_common(ji, tn);
        let (kingb, officerb, pplb, wufu, ty, _tiany, earthy, fgod, zhifu) = (
            &m[0], &m[1], &m[2], &m[3], &m[4], &m[5], &m[6], &m[7], &m[8],
        );
        let (big, small) = self.ming_bs();
        let mut r = String::new();
        if *kingb == *wufu { r += "君基與五福同宮，皇國鞏固，宇內清寧，家有祥瑞，福祿並慶。"; }
        if *kingb == *officerb { r += "君基與臣基同宮，君臣際會，國富民殷。"; }
        if *kingb == *pplb { r += "君基與民基同宮，務農桑安，百姓五穀豐。有巡狩，不失序，視民之象。"; }
        if *kingb == *ty { r += "君基與太乙同宮，敷德宣命練兵，敵眾以征不義，古者天子伏鉞，以征不道，所以止暴。其黷武好戰則變異，而火災口舌興也。"; }
        if *kingb == *earthy { r += "君基與地乙同宮，人民宜愛君，勸穡稼，則德永昌，而天下風和命維新矣，如若淫慢，則地生妖言，異物病疫傷民而喪亡也。"; }
        if *kingb == *zhifu { r += "君基與值符同宮，人君定典章，別忠佞，明嫡庶，重功勛，則風化熙而嘉祥至矣，若寵奸佞，邪營建，吏酷民愁，則火早、災荒而不利於君。"; }
        if *kingb == *fgod { r += "君基與四神同宮，人君宜抵肅，以奉宗廟祭祀先王，所以順陰陽而和神人也。其若廢祀失時，而傷穡稼，則潼川溺咎自君也。"; }
        if *kingb == big { r += "君基與大游同宮，其神凶惡也。所臨主兵革、水旱、疾病、君宜修政，明刑、宣文、治化，施恩者，賦命將率師以弱災患，其若與甲兵危士臣，則國耗民竭，喪無日也。"; }
        if *kingb == small { r += "君基與小游同宮，人君宜修德，布恩，明刑，修武，以御奸寇。"; }
        r
    }
    pub fn ming_officerbase(&self, ji: i64, tn: i64) -> String {
        let m = self.ming_common(ji, tn);
        let (_k, officerb, pplb, wufu, _ty, tiany, earthy, fgod, zhifu) =
            (&m[0], &m[1], &m[2], &m[3], &m[4], &m[5], &m[6], &m[7], &m[8]);
        let (big, small) = self.ming_bs();
        let mut r = String::new();
        if *officerb == *wufu { r += "臣基與五福同宮，利於輔宰，貴極人臣，常親帝座，能大任以定治亂，所以臨於分野之方，人民豐稔，其出英俊。"; }
        if *officerb == *pplb { r += "臣基與民基同宮，賢者在位，民安其業，政正訟息，而民殷庶。"; }
        if *officerb == *tiany { r += "臣基與天乙同宮，有橫逆不義，侵君之位，其分盜賊兵起。"; }
        if *officerb == *earthy { r += "臣基與地乙同宮，其分土工興，而民失務。"; }
        if *officerb == *zhifu { r += "臣基與值符同宮，其分禮法不明，民無所止，而有火旱。"; }
        if *officerb == *fgod { r += "臣基與四神同宮，其分賦紫稅重，以奪民時而水湧。"; }
        if *officerb == *big { r += "臣基與大游同宮，訟政不平，農夫不務，水旱，民力竭而兵荒疫病。"; }
        if *officerb == small { r += "臣基與小游同宮，下侵上，君囚臣，輔宰不利，其分上下不協。"; }
        r
    }
    pub fn ming_pplbase(&self, ji: i64, tn: i64) -> String {
        let m = self.ming_common(ji, tn);
        let (_k, _o, pplb, wufu, _t, tiany, earthy, fgod, zhifu) =
            (&m[0], &m[1], &m[2], &m[3], &m[4], &m[5], &m[6], &m[7], &m[8]);
        let (big, small) = self.ming_bs();
        let mut r = String::new();
        if *pplb == *wufu { r += "民基與五福同宮，民富而壽家，出賢良。"; }
        if *pplb == *tiany { r += "民基與天乙同宮，其分無盜荒，雨雪穀物。"; }
        if *pplb == *earthy { r += "民基與地乙同宮，其分土工役作，妨農禾不收，民多疫災。"; }
        if *pplb == *zhifu { r += "民基與值符同宮，其分火旱傷，飛蝗，兵盜。"; }
        if *pplb == *fgod { r += "民基與四神同宮，其分水旱飢荒，民多流徙。"; }
        if *pplb == *big { r += "民基與大游同宮，其分兵火、水旱，人民勞苦。"; }
        if *pplb == small { r += "民基與小游同宮，其分禾稼半收，兵役民苦。"; }
        r
    }
    pub fn ming_wufu(&self, ji: i64, tn: i64) -> String {
        let m = self.ming_common(ji, tn);
        let (kingb, officerb, pplb, wufu, _t, _ty2, _e, fgod, _z) =
            (&m[0], &m[1], &m[2], &m[3], &m[4], &m[5], &m[6], &m[7], &m[8]);
        let (big, small) = self.ming_bs();
        let mut r = String::new();
        if *wufu == *kingb { r += "五福與君基同宮，人君福壽祚享，如同宮在初爻之始合，生賢儲。如遇君基相衝之所，乃生草寇之君。"; }
        if *wufu == *officerb { r += "五福與臣基同宮，福利輔宰，如同宮在初爻之始，賢相當生貴人之家。"; }
        if *wufu == *pplb { r += "五福與民基同宮，四民樂業，天下熙和，如同宮在初交之始，其分富貴人生於白屋之家。"; }
        if *wufu == *fgod { r += "五福與四神同宮，為福減損，有兵盜，主有疫，厲民災火，有旱蝗水湧，兩川潰。"; }
        if *wufu == big { r += "五福與大游同宮，為福減半，兵盜水旱不免有之。"; }
        if *wufu == small { r += "五福與小游同宮，有德者昌，無德者殃。"; }
        r
    }
    pub fn ming_tiany(&self, ji: i64, tn: i64) -> String {
        let m = self.ming_common(ji, tn);
        let (_k, _o, _p, _w, ty, tiany, earthy, fgod, zhifu) =
            (&m[0], &m[1], &m[2], &m[3], &m[4], &m[5], &m[6], &m[7], &m[8]);
        let (big, small) = self.ming_bs();
        let mut r = String::new();
        if *tiany == *ty { r += "天乙與太乙同宮，即有勝負，以金能決斷也。其神經行之分，兵戈大起，多主暴。金兵戮，人民流血千里及霜雪而肅物也。"; }
        if *tiany == *earthy { r += "天乙與地乙同宮，其分兵戈發土工興廢農桑傷百姓，交兵結雙仇，盜賊凶攘人民愁困。"; }
        if *tiany == *zhifu { r += "天乙與值符同宮，其分火旱刀兵飢饉疾困。"; }
        if *tiany == *fgod { r += "天乙與四神同宮，其分水澇、霜雪、兵喪，舟車不通，盜賊四起。"; }
        if *tiany == big { r += "天乙與大游同宮，其分兵喪禍亂，飢兵流亡。"; }
        if *tiany == small { r += "天乙與小游同宮，其分下凌於上，不利其事。"; }
        r
    }
    pub fn ming_earthy(&self, ji: i64, tn: i64) -> String {
        let m = self.ming_common(ji, tn);
        let (_k, _o, _p, _w, _t, _ty2, earthy, fgod, zhifu) =
            (&m[0], &m[1], &m[2], &m[3], &m[4], &m[5], &m[6], &m[7], &m[8]);
        let (big, small) = self.ming_bs();
        let mut r = String::new();
        if *earthy == *zhifu { r += "地乙與值符同宮，其分大旱、兵盜，土工興，人民受病，五穀不成，農人受困。"; }
        if *earthy == *fgod { r += "地乙與四神同宮，其分水旱不調，民多病困，而地中生妖異。"; }
        if *earthy == big { r += "地乙與大游同宮，其分兵喪大作，荒民流，盜賊蜂起。"; }
        if *earthy == small { r += "地乙與小游同宮，其分土木土工興，法令暴虐，主兵盜。"; }
        r
    }
    pub fn ming_zhifu(&self, ji: i64, tn: i64) -> String {
        let m = self.ming_common(ji, tn);
        let (_k, _o, _p, _w, _t, _ty2, _e, fgod, zhifu) =
            (&m[0], &m[1], &m[2], &m[3], &m[4], &m[5], &m[6], &m[7], &m[8]);
        let (big, small) = self.ming_bs();
        let mut r = String::new();
        if *zhifu == *fgod { r += "值符與四神同宮，其分旱涸乾不均，四時失節，民飢疾疫多生，兵盜溺於水火刀兵之厄。"; }
        if *zhifu == big { r += "值符與大游同宮，其分兵喪民流，五穀不成，突橫暴起。"; }
        if *zhifu == small { r += "值符與小游同宮，其分火炎、兵革，人民不安。"; }
        r
    }
}

// ==================== pan() raw dict 装配（源序） ====================

impl TaiyiCtx {
    /// `Taiyi.pan(ji_style, taiyi_acumyear)`（可失敗版本：日計早於書中起點時返回 `AccumBeforeEpoch`）。
    pub fn try_pan(&self, ji: i64, tn: i64) -> Result<Value, AccumBeforeEpoch> {
        let _ = self.try_accnum(ji, tn)?;
        Ok(self.pan(ji, tn))
    }

    /// `Taiyi.pan(ji_style, taiyi_acumyear)` —— 73 键 raw dict，键序同原版。
    pub fn pan(&self, ji: i64, tn: i64) -> Value {
        let acc = self.accnum(ji, tn);
        let ty_n = self.ty(ji, tn);
        let sf = self.sf(ji, tn);
        let hc = self.home_cal(ji, tn);
        let ac = self.away_cal(ji, tn);
        let sc = self.set_cal(ji, tn);
        let hg = self.home_general(ji, tn);
        let ag = self.away_general(ji, tn);
        let yc = self.year_chin();
        let sfn = self.sf_num(ji, tn);
        let year_branch = self.gz(0).get(3..6).unwrap_or("").to_string();
        let ty_year = self.taiyi_year();
        let mut m = Map::new();
        let put = |m: &mut Map<String, Value>, k: &str, v: Value| {
            m.insert(k.to_string(), v);
        };
        put(&mut m, "太乙計", json!(taiyi_name(ji)));
        let method = ty_method(tn);
        put(&mut m, "太乙公式類別", if method.is_empty() { Value::Null } else { json!(method) });
        put(&mut m, "公元日期", json!(format!("{}年{}月{}日{}時{}分", self.year, self.month, self.day, self.hour, self.minute)));
        put(&mut m, "干支", Value::Array(self.gz.iter().map(|x| json!(x)).collect()));
        put(&mut m, "農曆", json!({"年": self.lunar_year, "月": self.lunar_month, "日": self.lunar_day}));
        put(&mut m, "年號", json!(kingyear(self.lunar_year)));
        put(&mut m, "紀元", json!(self.jiyuan(ji, tn)));
        put(&mut m, "太歲", json!(self.taishui(ji)));
        put(&mut m, "局式", self.kook(ji, tn));
        put(&mut m, "五子元局", json!(self.five_yuan_kook(ji, tn)));
        put(&mut m, "陽九", json!(yangjiu(ty_year)));
        put(&mut m, "百六", json!(baliu(ty_year)));
        put(&mut m, "太乙落宮", json!(ty_n));
        put(&mut m, "太乙", json!(self.ty_gong(ji, tn)));
        put(&mut m, "天乙", json!(self.skyyi(ji, tn)));
        put(&mut m, "地乙", json!(self.earthyi(ji, tn)));
        put(&mut m, "四神", json!(self.fgd(ji, tn)));
        put(&mut m, "直符", json!(self.zhifu(ji, tn)));
        put(&mut m, "文昌", json!(self.skyeyes(ji, tn)));
        put(&mut m, "始擊", json!(sf));
        put(&mut m, "處境", json!(self.skyeyes_des(ji, tn)));
        put(&mut m, "主算", json!([json!(hc), cal_des(hc)]));
        put(&mut m, "主將", json!(hg));
        put(&mut m, "主參", json!(self.home_vgen(ji, tn)));
        put(&mut m, "客算", json!([json!(ac), cal_des(ac)]));
        put(&mut m, "客將", json!(ag));
        put(&mut m, "客參", json!(self.away_vgen(ji, tn)));
        put(&mut m, "定算", json!([json!(sc), cal_des(sc)]));
        put(&mut m, "合神", json!(self.hegod(ji)));
        put(&mut m, "計神", json!(self.jigod(ji, tn)));
        put(&mut m, "定目", json!(self.se(ji, tn)));
        put(&mut m, "君基", json!(self.kingbase(ji, tn)));
        put(&mut m, "臣基", json!(self.officerbase(ji, tn)));
        put(&mut m, "民基", json!(self.pplbase(ji, tn)));
        put(&mut m, "五福", json!(wufu_year(ty_year)));
        put(&mut m, "帝符", json!(kingfu(acc)));
        put(&mut m, "太尊", json!(taijun(acc)));
        put(&mut m, "飛鳥", flybird(acc));
        put(&mut m, "三風", json!(threewind(acc)));
        put(&mut m, "五風", json!(fivewind(acc)));
        put(&mut m, "八風", json!(eightwind(acc)));
        put(&mut m, "大游", json!(bigyo_year(ty_year)));
        put(&mut m, "小游", json!(smyo_year(ty_year)));
        put(&mut m, "金函玉鏡", gpan(&self.jieqi, self.gz(2)));
        put(&mut m, "二十八宿值日", json!(starhouse(&self.jieqi, self.jq_distance)));
        put(&mut m, "太歲二十八宿", json!(yc));
        put(&mut m, "太歲值宿斷事", table("kintaiyi.taiyidict", "su_dist").get(&yc).cloned().unwrap_or(Value::Null));
        put(&mut m, "始擊二十八宿", json!(sfn));
        put(&mut m, "始擊值宿斷事", table("kintaiyi.taiyidict", "su_dist").get(&sfn).cloned().unwrap_or(Value::Null));
        // 十天干歲始擊落宮預測：tengan_shiji[年干][Ganzhiwuxing(sf)]
        let stem0 = self.gz(0).get(..3).unwrap_or("").to_string();
        let shiji_val = table("kintaiyi.taiyidict", "tengan_shiji");
        let inner = multi_key_get(&shiji_val, &stem0).unwrap_or(Value::Null);
        put(&mut m, "十天干歲始擊落宮預測", inner.get(ganzhi_wuxing(&sf)).cloned().unwrap_or(Value::Null));
        put(&mut m, "八門值事", json!(self.eight_door(acc)));
        put(&mut m, "八門分佈", self.geteightdoors(ji, tn));
        put(&mut m, "八宮旺衰", gong_wangzhuai(&self.jieqi));
        put(&mut m, "推太乙當時法", self.shensha(ji, tn));
        put(&mut m, "推三門具不具", json!(self.threedoors(ji, tn)));
        put(&mut m, "推五將發不發", json!(self.fivegenerals(ji, tn)));
        put(&mut m, "推主客相闗法", json!(self.wc_n_sj(ji, tn)));
        put(&mut m, "推陰陽以占厄會", json!(self.tui_danger(ji, tn)));
        put(&mut m, "明天子巡狩之期術", json!(self.tianzi_go(ji, tn)));
        put(&mut m, "明君基太乙所主術", json!(self.ming_kingbase(ji, tn)));
        put(&mut m, "明臣基太乙所主術", json!(self.ming_officerbase(ji, tn)));
        put(&mut m, "明民基太乙所主術", json!(self.ming_pplbase(ji, tn)));
        put(&mut m, "明五福太乙所主術", json!(self.ming_wufu(ji, tn)));
        put(&mut m, "明五福吉算所主術", json!(self.wufu_gb(ji, tn)));
        put(&mut m, "明天乙太乙所主術", json!(self.ming_tiany(ji, tn)));
        put(&mut m, "明地乙太乙所主術", json!(self.ming_earthy(ji, tn)));
        put(&mut m, "明值符太乙所主術", json!(self.ming_zhifu(ji, tn)));
        put(&mut m, "推多少以占勝負", json!(self.suenwl_call(ji, tn)));
        put(&mut m, "推太乙風雲飛鳥助戰法", json!(self.flybird_wl(ji, tn)));
        put(&mut m, "推孤單以占成敗", json!(self.gudan(ji, tn)));
        put(&mut m, "推雷公入水", json!(leigong(ty_n)));
        put(&mut m, "推臨津問道", json!(lijin(&year_branch)));
        put(&mut m, "推獅子反擲", json!(lion(&year_branch)));
        put(&mut m, "推白雲捲空", json!(cloud(hg)));
        put(&mut m, "推猛虎相拒", json!(tiger(ty_n)));
        put(&mut m, "推白龍得雲", json!(dragon(ty_n)));
        put(&mut m, "推回軍無言", json!(returnarmy(ag)));
        Value::Object(m)
    }
}

// ==================== taiyi_life（style 5 命法） ====================

/// `config.Ganzhi_num`：天干→数（甲己5 乙庚4 丙辛1 丁壬3 戊癸2）。
fn ganzhi_num(stem: &str) -> i64 {
    for (ks, v) in [("甲己", 5i64), ("乙庚", 4), ("丙辛", 1), ("丁壬", 3), ("戊癸", 2)] {
        if ks.contains(stem) {
            return v;
        }
    }
    0
}
/// `config.Ganzhi_place`：天干→宫支（甲己午 乙庚巳 丙辛申 丁壬亥 戊癸寅）。
fn ganzhi_place(stem: &str) -> &'static str {
    for (ks, v) in [("甲己", "午"), ("乙庚", "巳"), ("丙辛", "申"), ("丁壬", "亥"), ("戊癸", "寅")] {
        if ks.contains(stem) {
            return v;
        }
    }
    ""
}
/// `config.element_to_num`/`gangzhi_to_num`：五行→数。
fn element_to_num(wx: &str) -> i64 {
    for (k, v) in [("金", 13i64), ("木", 11), ("水", 7), ("火", 9), ("土", 15)] {
        if k == wx {
            return v;
        }
    }
    0
}
fn gz_to_num(gz: &str) -> i64 {
    element_to_num(&ganzhi_wuxing(gz))
}
/// `config.generate_ranges`：["1-{a}", "a+1-a+n", ...] 共 1+num_ranges 项。
fn generate_ranges(start: i64, n: i64, num_ranges: i64) -> Vec<String> {
    let mut ranges = vec![format!("1-{start}")];
    let mut s = start;
    for _ in 0..num_ranges {
        let end = s + n - 1;
        ranges.push(format!("{}-{}", s + 1, end + 1));
        s = end + 1;
    }
    ranges
}
/// `config.calculateAge`：今日 − 生日（原版随系统日期；契约层与原版同时运行同结果）。
fn calculate_age(today: (i64, i64, i64), by: i64, bm: i64, bd: i64) -> i64 {
    let (ty, tm, td) = today;
    ty - by - if (tm, td) < (bm, bd) { 1 } else { 0 }
}
/// `config.gua` 表（64 卦名，键 1..=64）。
fn gua_get(n: i64) -> String {
    s(&cfg("gua").get(n.to_string()).cloned().unwrap_or(Value::Null)).to_string()
}
/// nayin_wuxing[gz] → 五行字。
fn nayin(gz: &str) -> String {
    s(&multi_key_get(&cfg("nayin_wuxing"), gz).unwrap_or(Value::Null)).to_string()
}

impl TaiyiCtx {
    /// `souqi_num`：收气数。
    pub fn souqi_num(&self) -> i64 {
        let dg = gz_to_num(&self.gz(2)[..3].to_string());
        let dz = gz_to_num(&self.gz_branch(2).to_string());
        let hg = gz_to_num(&self.gz(3)[..3].to_string());
        let hz = gz_to_num(&self.gz_branch(3).to_string());
        let dny = element_to_num(&nayin(self.gz(2)));
        let hny = element_to_num(&nayin(self.gz(3)));
        (dg + dz + hg + hz + dny + hny + 55) % 60
    }
    /// `life_start_gua`：出身卦 → [num, gua]。
    pub fn life_start_gua(&self) -> (i64, String) {
        let mut tot = 0i64;
        for i in 0..4 {
            let g = self.gz(i);
            tot += gz_to_num(&g[..3].to_string())
                + gz_to_num(&g[3..6].to_string())
                + element_to_num(&nayin(g));
        }
        let n = (tot + 55) % 64;
        (n, gua_get(n))
    }
    /// `year_gua`/`month_gua`/`day_gua`/`hour_gua`/`minute_gua`。
    fn wrap_gua(num: i64) -> (i64, String) {
        if num > 64 {
            (num, gua_get(num % 64))
        } else {
            (num, gua_get(num))
        }
    }
    pub fn year_gua(&self) -> (i64, String) {
        Self::wrap_gua(self.life_start_gua().0 + calculate_age(self.today, self.year, self.month, self.day))
    }
    pub fn month_gua(&self) -> (i64, String) {
        Self::wrap_gua(self.year_gua().0 + 2 + self.lunar_month)
    }
    pub fn day_gua(&self) -> (i64, String) {
        Self::wrap_gua(self.month_gua().0 + jiazi_index(self.gz(2)))
    }
    pub fn hour_gua(&self) -> (i64, String) {
        let h = DI_ZHI.iter().position(|z| *z == self.gz_branch(3)).map(|p| p as i64 + 1).unwrap_or(0);
        Self::wrap_gua(self.day_gua().0 + h)
    }
    pub fn minute_gua(&self) -> (i64, String) {
        Self::wrap_gua(self.hour_gua().0 + jiazi_index(self.gz(4)))
    }
    /// `yangjiu_xingxian`：陽九行限。
    pub fn yangjiu_xingxian(&self, sex: &str) -> Value {
        let mg = self.gz(1).get(..3).unwrap_or("").to_string();
        let num = ganzhi_num(&mg);
        let place = ganzhi_place(&mg);
        let dz: Vec<String> = self.di_zhi();
        let seq = if sex == "男" {
            new_list(&dz.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(place))
        } else {
            let rev: Vec<Value> = dz.iter().rev().map(|x| json!(x)).collect();
            new_list(&rev, &json!(place))
        };
        let keys = generate_ranges(num, 10, 11);
        let mut m = Map::new();
        for (i, k) in keys.iter().enumerate() {
            m.insert(k.clone(), seq.get(i).cloned().unwrap_or(Value::Null));
        }
        Value::Object(m)
    }
    /// `bailiu_xingxian`：百六行限。
    pub fn bailiu_xingxian(&self, sex: &str) -> Value {
        let sqn = self.souqi_num();
        let jl = self.jiazi();
        if sqn < 1 || sqn > 60 {
            return Value::Object(Map::new());
        }
        let sqn_gua = &jl[(sqn - 1) as usize];
        let place = s(&cfg("cheungsun")
            .get(ganzhi_wuxing(&sqn_gua[3..6].to_string()))
            .cloned()
            .unwrap_or(Value::Null))
        .to_string();
        let wx = ganzhi_wuxing(&place);
        let num = element_to_num_rev(&wx);
        let dz: Vec<String> = self.di_zhi();
        let seq = if sex == "男" {
            new_list(&dz.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(place))
        } else {
            let rev: Vec<Value> = dz.iter().rev().map(|x| json!(x)).collect();
            new_list(&rev, &json!(place))
        };
        let keys = generate_ranges(num, 10, 11);
        let mut m = Map::new();
        for (i, k) in keys.iter().enumerate() {
            m.insert(k.clone(), seq.get(i).cloned().unwrap_or(Value::Null));
        }
        Value::Object(m)
    }
    /// `taiyi_life`：style 5 命法 raw（51 键）。
    pub fn taiyi_life(&self, sex: &str) -> Value {
        let twelve = ["命宮", "兄弟", "妻妾", "子孫", "財帛", "田宅", "官祿", "奴僕", "疾厄", "福德", "相貌", "父母"];
        let dz: Vec<String> = self.di_zhi();
        let dzr: Vec<String> = dz.iter().rev().cloned().collect();
        let (yz, mz, dzb, hz) = (
            self.gz_branch(0).to_string(),
            self.gz_branch(1).to_string(),
            self.gz_branch(2).to_string(),
            self.gz_branch(3).to_string(),
        );
        // 天盤
        let skypan = {
            let k1 = new_list(&dz.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(mz));
            let v1 = new_list(&dzr.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(hz));
            let mut mm = Map::new();
            for (i, k) in k1.iter().enumerate() {
                mm.insert(s(k).to_string(), v1.get(i).cloned().unwrap_or(Value::Null));
            }
            Value::Object(mm)
        };
        let zhinum = |b: &str| dz.iter().position(|x| x == b).map(|p| p as i64 + 1).unwrap_or(0);
        let yy = if dz.iter().step_by(2).any(|x| x == &yz) { "陽" } else { "陰" };
        let direction = match (sex, yy) {
            ("男", "陽") | ("女", "陰") => "順",
            _ => "逆",
        };
        let pick12 = |list: &Vec<String>, anchor: &str, num: i64| -> String {
            let rot = new_list(&list.iter().map(|x| json!(x)).collect::<Vec<_>>(), &json!(anchor));
            s(rot.get((num - 1).max(0) as usize).unwrap_or(&Value::Null)).to_string()
        };
        let yz_arrange = pick12(&dz, &yz, zhinum(&yz));
        let mz_arrange = pick12(&dz, &yz_arrange, zhinum(&mz));
        let mz_arrange_r = pick12(&dzr, &yz_arrange, zhinum(&mz));
        let mz1_arrange = pick12(&dz, &mz, zhinum(&mz));
        let dz_arrange = pick12(&dz, &mz1_arrange, zhinum(&dzb));
        // 原版 dz_arrange_r 锚点是 dz_arrange（kintaiyi.py:1478）
        let dz_arrange_r = pick12(&dzr, &dz_arrange, zhinum(&dzb));
        // 原版 順/逆 皆用顺行 di_zhi（仅锚点不同）
        let arrangelist: Vec<String> = if direction == "順" {
            new_list_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), &mz_arrange_r)
        } else {
            new_list_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), &mz_arrange)
        };
        let d_arrangelist: Vec<String> = if direction == "順" {
            new_list_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), &dz_arrange_r)
        } else {
            new_list_str(&dz.iter().map(|x| x.as_str()).collect::<Vec<_>>(), &dz_arrange)
        };
        // 长生飞禄/飞马/黑符
        let fly = |stem: &str| -> &str {
            if "甲乙".contains(stem) { "亥" } else if "丙丁".contains(stem) { "寅" }
            else if "戊己".contains(stem) { "午" } else if "庚辛".contains(stem) { "巳" }
            else if "壬癸".contains(stem) { "申" } else { "" }
        };
        let blackfu_t = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
        let blackfu_v = ["寅", "卯", "子", "亥", "戌", "酉", "申", "未", "午", "巳"];
        let hs0 = self.gz(3).get(..3).unwrap_or("");
        let blackfu = blackfu_t
            .iter()
            .position(|x| *x == hs0)
            .map(|i| blackfu_v[i])
            .unwrap_or("");
        let acc = self.accnum(0, 0);
        let mut m = Map::new();
        let put = |m: &mut Map<String, Value>, k: &str, v: Value| {
            m.insert(k.to_string(), v);
        };
        put(&mut m, "性別", json!(format!("{}{}", yy, sex)));
        put(&mut m, "出生日期", json!(format!("{}年{}月{}日{}時{}分", self.year, self.month, self.day, self.hour, self.minute)));
        put(&mut m, "出生干支", Value::Array(self.gz.iter().map(|x| json!(x)).collect()));
        put(&mut m, "農曆", json!({"年": self.lunar_year, "月": self.lunar_month, "日": self.lunar_day}));
        put(&mut m, "紀元", json!(self.jiyuan(0, 0)));
        put(&mut m, "太歲", json!(self.taishui(0)));
        put(&mut m, "命局", self.kook(0, 0));
        put(&mut m, "安命宮", json!(arrangelist.first().cloned().unwrap_or_default()));
        put(&mut m, "安身宮", json!(d_arrangelist.first().cloned().unwrap_or_default()));
        put(&mut m, "飛祿", json!(fly(&self.gz(0)[..3].to_string())));
        put(&mut m, "飛馬", json!(fly(hs0)));
        put(&mut m, "黑符", json!(blackfu));
        put(&mut m, "天盤", skypan);
        let mut g12 = Map::new();
        for (i, a) in arrangelist.iter().enumerate() {
            g12.insert(a.clone(), json!(twelve.get(i).copied().unwrap_or("")));
        }
        put(&mut m, "十二命宮排列", Value::Object(g12));
        let ty_year = self.taiyi_year();
        put(&mut m, "陽九", json!(yangjiu(ty_year)));
        put(&mut m, "百六", json!(baliu(ty_year)));
        put(&mut m, "陽九行限", self.yangjiu_xingxian(sex));
        put(&mut m, "百六行限", self.bailiu_xingxian(sex));
        put(&mut m, "太乙落宮", json!(self.ty(0, 0)));
        put(&mut m, "出身卦", json!(self.life_start_gua().1));
        put(&mut m, "年卦", {let g=self.year_gua().1;if g.is_empty(){Value::Null}else{json!(g)}});
        put(&mut m, "月卦", {let g=self.month_gua().1;if g.is_empty(){Value::Null}else{json!(g)}});
        put(&mut m, "日卦", {let g=self.day_gua().1;if g.is_empty(){Value::Null}else{json!(g)}});
        put(&mut m, "時卦", {let g=self.hour_gua().1;if g.is_empty(){Value::Null}else{json!(g)}});
        put(&mut m, "分卦", {let g=self.minute_gua().1;if g.is_empty(){Value::Null}else{json!(g)}});
        put(&mut m, "太乙", json!(self.ty_gong(0, 0)));
        put(&mut m, "天乙", json!(self.skyyi(0, 0)));
        put(&mut m, "地乙", json!(self.earthyi(0, 0)));
        put(&mut m, "四神", json!(self.fgd(0, 0)));
        put(&mut m, "直符", json!(self.zhifu(0, 0)));
        put(&mut m, "文昌", json!(self.skyeyes(0, 0)));
        put(&mut m, "始擊", json!(self.sf(0, 0)));
        put(&mut m, "處境", json!(self.skyeyes_des(0, 0)));
        put(&mut m, "主算", json!([json!(self.home_cal(0, 0)), cal_des(self.home_cal(0, 0))]));
        put(&mut m, "主將", json!(self.home_general(0, 0)));
        put(&mut m, "主參", json!(self.home_vgen(0, 0)));
        put(&mut m, "客算", json!([json!(self.away_cal(0, 0)), cal_des(self.away_cal(0, 0))]));
        put(&mut m, "客將", json!(self.away_general(0, 0)));
        put(&mut m, "客參", json!(self.away_vgen(0, 0)));
        put(&mut m, "定算", json!([json!(self.set_cal(0, 0)), cal_des(self.set_cal(0, 0))]));
        put(&mut m, "合神", json!(self.hegod(0)));
        put(&mut m, "計神", json!(self.jigod(0, 0)));
        put(&mut m, "定目", json!(self.se(0, 0)));
        put(&mut m, "君基", json!(self.kingbase(0, 0)));
        put(&mut m, "臣基", json!(self.officerbase(0, 0)));
        put(&mut m, "民基", json!(self.pplbase(0, 0)));
        put(&mut m, "五福", json!(wufu_year(ty_year)));
        put(&mut m, "帝符", json!(kingfu(acc)));
        put(&mut m, "太尊", json!(taijun(acc)));
        put(&mut m, "飛鳥", flybird(acc));
        put(&mut m, "三風", json!(threewind(acc)));
        put(&mut m, "五風", json!(fivewind(acc)));
        put(&mut m, "八風", json!(eightwind(acc)));
        put(&mut m, "大游", json!(bigyo_year(ty_year)));
        put(&mut m, "小游", json!(smyo_year(ty_year)));
        Value::Object(m)
    }
}

/// `dict(zip(list("土金水木火"),[5,4,1,3,2]))`。
fn element_to_num_rev(wx: &str) -> i64 {
    for (k, v) in [("土", 5i64), ("金", 4), ("水", 1), ("木", 3), ("火", 2)] {
        if k == wx {
            return v;
        }
    }
    0
}

pub mod game_theory;
pub mod normalize;
pub use normalize::normalize_result;

/// `config.minutes_jiazi_d` + `find_lunar_minute`：日干 → 五鼠遁子时干 → 五狗遁分柱锚点，
/// 分柱 = jiazi[(anchor + hour*60 + minute) % 60]（民用日柱，不受 after23 进位影响）。
pub fn minute_pillar(day_gz: &str, hour: i64, minute: i64) -> String {
    let jl: Vec<String> = (0..60).map(|x| format!("{}{}", GAN[x % 10], DI_ZHI[x % 12])).collect();
    let day_stem = &day_gz[..3.min(day_gz.len())];
    // 五鼠遁：日干→子时时干
    let zi_stem = if "甲己".contains(day_stem) {
        "甲"
    } else if "乙庚".contains(day_stem) {
        "丙"
    } else if "丙辛".contains(day_stem) {
        "戊"
    } else if "丁壬".contains(day_stem) {
        "庚"
    } else {
        "壬"
    };
    // 五狗遁：时干→分柱锚（甲戌/丙戌/戊戌/庚戌/壬戌）
    let anchor = if "甲己".contains(zi_stem) {
        "甲戌"
    } else if "乙庚".contains(zi_stem) {
        "丙戌"
    } else if "丙辛".contains(zi_stem) {
        "戊戌"
    } else if "丁壬".contains(zi_stem) {
        "庚戌"
    } else {
        "壬戌"
    };
    let a = jl.iter().position(|x| x == anchor).unwrap_or(0) as i64;
    jl[((a + hour * 60 + minute) % 60) as usize].clone()
}

/// 上一甲子日柱（after23 进位后还原民用日）。
pub fn prev_jiazi(day_gz: &str) -> String {
    let jl: Vec<String> = (0..60).map(|x| format!("{}{}", GAN[x % 10], DI_ZHI[x % 12])).collect();
    let i = jl.iter().position(|x| x == day_gz).unwrap_or(0);
    jl[(i + 59) % 60].clone()
}
