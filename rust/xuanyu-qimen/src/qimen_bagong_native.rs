//! Original Windows DunJiaBaGongRules.js: eight-palace Ji/Xiong, overview,
//! doctrine paragraphs and optional full Bagong keying text, computed from pan.
//! The six static source dictionaries are reproduced as Rust string match tables
//! by scripts/generate-qimen-bagong-rust-source.cjs (no Golden answer lookup).
use xuanyu_core::qimen_bagong_tables::lookup;
use serde_json::Value;
const ORDER: [u64; 8] = [9, 8, 7, 4, 1, 2, 3, 6];
fn s(x: &Value) -> &str {
    x.as_str().unwrap_or("")
}
fn n(x: &Value) -> u64 {
    x.as_u64().unwrap_or(0)
}
fn c(x: &str) -> &str {
    x.get(..x.chars().next().map(char::len_utf8).unwrap_or(0))
        .unwrap_or("")
}
fn gua(p: u64) -> &'static str {
    match p {
        1 => "巽",
        2 => "离",
        3 => "坤",
        4 => "震",
        6 => "兑",
        7 => "艮",
        8 => "坎",
        9 => "乾",
        _ => "",
    }
}
fn direction(p: u64) -> &'static str {
    match p {
        1 => "东南",
        2 => "正南",
        3 => "西南",
        4 => "正东",
        5 => "中",
        6 => "正西",
        7 => "东北",
        8 => "正北",
        9 => "西北",
        _ => "",
    }
}
fn luo(g: &str) -> &'static str {
    match g {
        "坎" => "1",
        "坤" => "2",
        "震" => "3",
        "巽" => "4",
        "中" => "5",
        "乾" => "6",
        "兑" => "7",
        "艮" => "8",
        "离" => "9",
        _ => "",
    }
}
fn base_door(p: u64) -> &'static str {
    match p {
        9 => "开",
        8 => "休",
        7 => "生",
        4 => "伤",
        1 => "杜",
        2 => "景",
        3 => "死",
        6 => "惊",
        _ => "",
    }
}
fn base_star(p: u64) -> &'static str {
    match p {
        9 => "心",
        8 => "蓬",
        7 => "任",
        4 => "冲",
        1 => "辅",
        2 => "英",
        3 => "芮",
        6 => "柱",
        _ => "",
    }
}
fn door_base(d: &str) -> u64 {
    ORDER.into_iter().find(|&p| base_door(p) == d).unwrap_or(0)
}
fn door(d: &str) -> &str {
    let v = c(d);
    if matches!(v, "开" | "休" | "生" | "伤" | "杜" | "景" | "死" | "惊") {
        v
    } else {
        ""
    }
}
fn star(d: &str) -> &str {
    ["蓬", "任", "冲", "辅", "英", "芮", "柱", "心", "禽"]
        .into_iter()
        .find(|x| d.contains(x))
        .unwrap_or_else(|| c(d))
}
fn god(g: &str) -> &str {
    match c(g) {
        "符" => "值符",
        "蛇" => "螣蛇",
        "阴" => "太阴",
        "合" => "六合",
        "虎" => "白虎",
        "玄" => "玄武",
        "地" => "九地",
        "天" => "九天",
        _ => g,
    }
}
fn wuxing_door(d: &str) -> &'static str {
    match d {
        "开" | "惊" => "金",
        "休" => "水",
        "生" | "死" => "土",
        "伤" | "杜" => "木",
        "景" => "火",
        _ => "",
    }
}
fn wuxing_palace(p: u64) -> &'static str {
    match p {
        1 | 4 => "木",
        2 => "火",
        3 | 7 => "土",
        6 | 9 => "金",
        8 => "水",
        _ => "",
    }
}
fn sheng(x: &str, y: &str) -> bool {
    matches!(
        (x, y),
        ("木", "火") | ("火", "土") | ("土", "金") | ("金", "水") | ("水", "木")
    )
}
fn ke(x: &str, y: &str) -> bool {
    matches!(
        (x, y),
        ("木", "土") | ("土", "水") | ("水", "火") | ("火", "金") | ("金", "木")
    )
}
fn shenji(d: &str) -> bool {
    matches!(d, "开" | "休" | "生")
}
fn sanqi(g: &str) -> bool {
    matches!(g, "乙" | "丙" | "丁")
}
fn first_pan<'a>(p: &'a Value, key: &str) -> &'a str {
    c(s(&p["ganzhi"][key]))
}
fn source_cell<'a>(p: &'a Value, palace: u64) -> Option<&'a Value> {
    p["cells"]
        .as_array()?
        .iter()
        .find(|x| n(&x["palaceNum"]) == palace)
}
fn push(v: &mut Vec<&'static str>, word: &'static str) {
    if !v.contains(&word) {
        v.push(word)
    }
}
fn xun_liuyi(x: &str) -> &'static str {
    match x {
        "甲子" => "戊",
        "甲戌" => "己",
        "甲申" => "庚",
        "甲午" => "辛",
        "甲辰" => "壬",
        "甲寅" => "癸",
        _ => "",
    }
}
fn set_deshi(g: &str) -> &'static str {
    match g {
        "甲" | "己" | "丙" | "辛" => "丙",
        "乙" | "庚" | "丁" | "壬" => "乙",
        "戊" | "癸" => "丁",
        _ => "",
    }
}
fn yunu(g: &str) -> &'static str {
    match g {
        "甲" | "己" => "丙",
        "乙" | "庚" => "辛",
        "丙" | "辛" => "乙",
        "丁" | "壬" => "己",
        "戊" | "癸" => "壬",
        _ => "",
    }
}
fn time_ruler(day: &str, time: &str, tianfu: bool) -> bool {
    if tianfu {
        match day {
            "甲" | "己" => time == "己巳",
            "乙" | "庚" => time == "甲申",
            "丙" | "辛" => time == "甲午",
            "丁" | "壬" => time == "甲辰",
            "戊" | "癸" => time == "甲寅",
            _ => false,
        }
    } else {
        match day {
            "甲" | "己" => ["甲子", "甲戌"].contains(&time),
            "乙" | "庚" => time == "甲申",
            "丙" | "辛" => time == "甲午",
            "丁" | "壬" => time == "甲辰",
            "戊" | "癸" => time == "甲寅",
            _ => false,
        }
    }
}
fn liuyi_ji(g: &str, p: u64) -> bool {
    match g {
        "戊" => p == 4,
        "己" => p == 3,
        "庚" => p == 7,
        "辛" => p == 2,
        "壬" | "癸" => p == 1,
        _ => false,
    }
}
fn star_rumu(st: &str, d: &str, p: u64) -> bool {
    (p == 1 && d == "休" && st == "蓬")
        || (p == 7 && ["惊", "开"].contains(&d) && ["心", "柱"].contains(&st))
        || (p == 3 && ["伤", "杜"].contains(&d) && ["冲", "辅"].contains(&st))
        || (p == 9 && d == "景" && st == "英")
        || (p == 1 && ["生", "死"].contains(&d) && ["任", "芮", "禽"].contains(&st))
}
pub fn patterns(p: &Value, pal: u64, ji: bool) -> Result<Vec<&'static str>, String> {
    let x = source_cell(p, pal).ok_or_else(|| format!("missing source Qimen palace {pal}"))?;
    let t = s(&x["tianGan"]);
    let d = s(&x["diGan"]);
    let m = door(s(&x["door"]));
    let gd = god(s(&x["god"]));
    let st = star(s(&x["tianXing"]));
    let day = first_pan(p, "day");
    let month = first_pan(p, "month");
    let year = first_pan(p, "year");
    let hour = first_pan(p, "time");
    let gz = s(&p["ganzhi"]["time"]);
    let zs = door(s(&p["zhiShi"]));
    let zf = n(&p["zhiFuPalace"]);
    let mut out = Vec::new();
    if ji {
        if !set_deshi(day).is_empty() && t == set_deshi(day) && pal == door_base(zs) {
            push(&mut out, "三奇得使")
        }
        if !m.is_empty()
            && !zs.is_empty()
            && m == zs
            && ((!yunu(hour).is_empty() && t == yunu(hour))
                || [
                    "乙卯", "乙未", "丙午", "丁酉", "庚午", "庚子", "己卯", "戊子",
                ]
                .contains(&gz))
        {
            push(&mut out, "玉女守门")
        }
        if t == "戊" && d == "丙" {
            push(&mut out, "青龙回首")
        }
        if t == "丙" && d == "戊" {
            push(&mut out, "飞鸟跌穴")
        }
        if ((t == "乙" && pal == 4) || (t == "丙" && pal == 2) || (t == "丁" && pal == 6))
            && shenji(m)
            && x["hasMenPo"] != true
            && x["hasRuMu"] != true
        {
            push(&mut out, "三奇贵人升殿")
        }
        if time_ruler(day, gz, false) {
            push(&mut out, "天显时格")
        }
        if (t == "乙" && pal == 4) || (t == "丙" && pal == 1) || (t == "丁" && pal == 2) {
            push(&mut out, "奇游禄位")
        }
        if sanqi(t) && pal == zf {
            push(&mut out, "欢怡")
        }
        if ((t == "乙" && d == "丁") || (t == "丁" && d == "丙")) && shenji(m) {
            push(&mut out, "交泰")
        }
        if pal == zf && sanqi(d) {
            push(&mut out, "相佐")
        }
        if t == "丁" && d == "乙" && shenji(m) {
            push(&mut out, "天运昌气")
        }
        if [
            "乙庚", "庚乙", "丙辛", "辛丙", "丁壬", "壬丁", "戊癸", "癸戊", "甲己", "己甲",
        ]
        .contains(&format!("{t}{d}").as_str())
            && shenji(m)
        {
            push(&mut out, "奇仪相合")
        }
        if shenji(m)
            && (sheng(wuxing_door(m), wuxing_palace(pal))
                || sheng(wuxing_palace(pal), wuxing_door(m)))
        {
            push(&mut out, "门宫和义")
        }
        if time_ruler(day, gz, true) {
            push(&mut out, "天辅吉时")
        }
        if sanqi(t) && shenji(m) && gd == "太阴" {
            push(&mut out, "真诈")
        }
        if sanqi(t) && shenji(m) && gd == "九地" {
            push(&mut out, "重诈")
        }
        if sanqi(t) && shenji(m) && gd == "六合" {
            push(&mut out, "休诈")
        }
        if m == "景" && sanqi(t) && gd == "九天" {
            push(&mut out, "天假")
        }
        if m == "杜" && ["丁", "己", "癸"].contains(&t) && gd == "九地" {
            push(&mut out, "地假")
        }
        if m == "伤" && ["丁", "己", "癸"].contains(&t) && gd == "六合" {
            push(&mut out, "物假")
        }
        if m == "死" && ["丁", "己", "癸"].contains(&t) && gd == "九地" {
            push(&mut out, "鬼假")
        }
        if m == "惊" && t == "壬" && gd == "九天" {
            push(&mut out, "人假")
        }
        if t == "丙" && d == "丁" && m == "生" {
            push(&mut out, "天遁")
        }
        if t == "乙" && d == "己" && m == "开" && ["九地", "太阴", "六合"].contains(&gd) {
            push(&mut out, "地遁")
        }
        if t == "丁" && d == "乙" && ["休", "生"].contains(&m) && gd == "太阴" {
            push(&mut out, "人遁")
        }
        if t == "丙" && m == "生" && gd == "九天" {
            push(&mut out, "神遁")
        }
        if t == "辛" && d == "丁" && ["休", "生", "杜"].contains(&m) && gd == "九地" && pal == 7
        {
            push(&mut out, "鬼遁")
        }
        if t == "乙" && shenji(m) && pal == 1 {
            push(&mut out, "风遁")
        }
        if t == "乙" && d == "辛" && shenji(m) && pal == 3 {
            push(&mut out, "云遁")
        }
        if t == "乙" && d == "壬" && shenji(m) && pal == 8 {
            push(&mut out, "龙遁")
        }
        if t == "乙" && d == "辛" && ["休", "生"].contains(&m) && pal == 7 {
            push(&mut out, "虎遁")
        }
    } else {
        let xun = xun_liuyi(s(&p["xunShou"]));
        let ji_xing = liuyi_ji(t, pal);
        let san_mu = (t == "乙" && pal == 3) || (t == "丙" && pal == 9) || (t == "丁" && pal == 7);
        let men_po = !m.is_empty() && ke(wuxing_door(m), wuxing_palace(pal));
        let men_zhi = !m.is_empty() && ke(wuxing_palace(pal), wuxing_door(m));
        for (a, b, name) in [
            ("乙", "辛", "青龙逃走"),
            ("辛", "乙", "白虎猖狂"),
            ("癸", "丁", "螣蛇夭矫"),
            ("丁", "癸", "朱雀投江"),
            ("庚", "丙", "太白火荧"),
            ("丙", "庚", "荧入太白"),
        ] {
            if t == a && d == b {
                push(&mut out, name)
            }
        }
        if !xun.is_empty() && t == xun && d == "庚" {
            push(&mut out, "飞宫格")
        }
        if !xun.is_empty() && t == "庚" && d == xun {
            push(&mut out, "伏宫格")
        }
        if !day.is_empty() && t == day && d == "庚" {
            push(&mut out, "飞干格")
        }
        if !day.is_empty() && t == "庚" && d == day {
            push(&mut out, "伏干格")
        }
        if t == "庚" && d == "癸" {
            push(&mut out, "大格")
        }
        if t == "庚" && d == "壬" {
            push(&mut out, "小格")
        }
        for (g, name) in [
            (year, "年格"),
            (month, "月格"),
            (day, "日格"),
            (hour, "时格"),
        ] {
            if t == "庚" && !g.is_empty() && d == g {
                push(&mut out, name)
            }
        }
        if t == "庚" && d == "己" {
            push(&mut out, "刑格")
        }
        if t == "己" && d == "庚" {
            push(&mut out, "刑格返名")
        }
        if (t == "丙" && [year, month, day, hour].contains(&d))
            || (t == "丙" && pal == zf)
            || (pal == zf && d == "丙")
        {
            push(&mut out, "悖格")
        }
        if !xun.is_empty() && t == xun && d == "癸" {
            push(&mut out, "天网四张格")
        }
        if !hour.is_empty() && t == "壬" && d == hour {
            push(&mut out, "地罗遮格")
        }
        let opp = 10 - pal;
        if !m.is_empty() && !st.is_empty() && m == base_door(pal) && st == base_star(pal) {
            push(&mut out, "伏吟")
        }
        if !m.is_empty() && !st.is_empty() && m == base_door(opp) && st == base_star(opp) {
            push(&mut out, "返吟")
        }
        if ji_xing {
            push(&mut out, "六仪击刑")
        }
        let no_time = match day {
            "甲" => "庚午",
            "乙" => "辛巳",
            "丙" => "壬辰",
            "丁" => "癸卯",
            "戊" => "甲寅",
            "己" => "乙丑",
            "庚" => "丙子",
            "辛" => "丁酉",
            "壬" => "戊申",
            "癸" => "己未",
            _ => "",
        };
        if !day.is_empty() && gz == no_time {
            push(&mut out, "五不遇时")
        }
        if !hour.is_empty() && t == hour && ["戊戌", "壬辰", "丙戌", "癸未", "丁丑"].contains(&gz)
        {
            push(&mut out, "时干入墓")
        }
        if san_mu {
            push(&mut out, "三奇入墓")
        }
        if men_po {
            push(&mut out, "门迫")
        }
        if men_zhi {
            push(&mut out, "门受制")
        }
        if sanqi(t) && (san_mu || ji_xing || men_po || men_zhi) {
            push(&mut out, "三奇受制")
        }
        if star_rumu(st, m, pal) {
            push(&mut out, "星门入墓")
        }
    }
    Ok(out)
}
/// Every Bagong text is computed from this actual dynamic Rust nine-palace pan;
/// dictionary text is frozen from unmodified PC source, not from test cases.
#[derive(Clone, Debug)]
pub struct PalaceDoctrines {
    pub palace: u64,
    pub name: String,
    pub tian: String,
    pub di: String,
    pub door: String,
    pub base_door: String,
    pub god: String,
    pub ji: Vec<String>,
    pub xiong: Vec<String>,
    pub ten: String,
    pub door_base: String,
    pub door_tian: String,
    pub god_door: String,
    pub hex: String,
}
fn doctrine(group: &str, key: &str, fallback: &str) -> String {
    lookup(group, key)
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or(fallback)
        .to_string()
}
pub fn palace_doctrine(p: &Value, pal: u64) -> Result<PalaceDoctrines, String> {
    let x = source_cell(p, pal).ok_or_else(|| format!("missing source palace {pal}"))?;
    let tg = s(&x["tianGan"]);
    let dg = s(&x["diGan"]);
    let d = door(s(&x["door"]));
    let base = base_door(pal);
    let gd = god(s(&x["god"]));
    let ji = patterns(p, pal, true)?
        .into_iter()
        .map(|name| {
            format!(
                "{name}：{}",
                doctrine("QIMEN_JIGE_INTERPRETATION", name, "未附释义。")
            )
        })
        .collect();
    let xiong = patterns(p, pal, false)?
        .into_iter()
        .map(|name| {
            format!(
                "{name}：{}",
                doctrine("QIMEN_XIONGGE_INTERPRETATION", name, "未附释义。")
            )
        })
        .collect();
    let inner = gua(pal);
    let outer = match d {
        "休" => "坎",
        "生" => "艮",
        "伤" => "震",
        "杜" => "巽",
        "景" => "离",
        "死" => "坤",
        "惊" => "兑",
        "开" => "乾",
        _ => "",
    };
    let hn = crate::qimen_native_exegesis::hex_name(&format!("{outer}{inner}"));
    let hex = if hn.is_empty() {
        "无".to_string()
    } else {
        format!("{hn}卦（门卦{outer}，方卦{inner}）")
    };
    let name = if s(&x["palaceName"]).is_empty() {
        gua(pal).to_string()
    } else {
        s(&x["palaceName"]).to_string()
    };
    Ok(PalaceDoctrines {
        palace: pal,
        name,
        tian: tg.to_string(),
        di: dg.to_string(),
        door: d.to_string(),
        base_door: base.into(),
        god: gd.into(),
        ji,
        xiong,
        ten: doctrine(
            "QIMEN_TENGAN_RESPONSE",
            &format!("{tg}{dg}"),
            "文中未列该十干组合。",
        ),
        door_base: doctrine(
            "QIMEN_DOOR_BASE_RESPONSE",
            &format!("{d}{base}"),
            "文中未列该八门组合。",
        ),
        door_tian: doctrine(
            "QIMEN_DOOR_TIANGAN_RESPONSE",
            &format!("{d}{tg}"),
            "文中未列该奇仪组合。",
        ),
        god_door: doctrine(
            "QIMEN_GOD_DOOR_RESPONSE",
            &format!("{gd}{d}"),
            "文中未列该八神八门组合。",
        ),
        hex,
    })
}
fn display<'a>(s: &'a str, missing: &'a str) -> &'a str {
    if s.is_empty() {
        missing
    } else {
        s
    }
}
/// [八宫详解] = eight complete BaGongPanelData original source outputs.
pub fn eight_palace_snapshot(p: &Value) -> Result<String, String> {
    let mut lines = vec!["[八宫详解]".to_string()];
    for pal in ORDER {
        let d = palace_doctrine(p, pal)?;
        lines.push(format!("{}宫：", d.name));
        if d.ji.is_empty() {
            lines.push("奇门吉格：无".into())
        } else {
            lines.push("奇门吉格：".into());
            for text in &d.ji {
                lines.push(format!("- {text}"))
            }
        }
        if d.xiong.is_empty() {
            lines.push("奇门凶格：无".into())
        } else {
            lines.push("奇门凶格：".into());
            for text in &d.xiong {
                lines.push(format!("- {text}"))
            }
        }
        lines.push(format!(
            "十干克应（天{}加地{}）：{}",
            display(&d.tian, "—"),
            display(&d.di, "—"),
            d.ten
        ));
        lines.push(format!(
            "八门克应（人{}加地{}）：{}",
            display(&d.door, "—"),
            display(&d.base_door, "—"),
            d.door_base
        ));
        lines.push(format!(
            "奇仪主应（人{}加天{}）：{}",
            display(&d.door, "—"),
            display(&d.tian, "—"),
            d.door_tian
        ));
        lines.push(format!(
            "八神加八门（{}加{}门）：{}",
            display(&d.god, "—"),
            display(&d.door, "—"),
            d.god_door
        ));
        lines.push(format!("奇门演卦（门方）：{}", display(&d.hex, "无")));
        lines.push(String::new());
    }
    if lines.last().is_some_and(String::is_empty) {
        lines.pop();
    }
    Ok(lines.join("\n") + "\n\n")
}
/// [八宫克应] reproduces the independent original export section.
pub fn eight_keying_snapshot(p: &Value) -> Result<String, String> {
    let mut lines = vec!["[八宫克应]".to_string()];
    for pal in ORDER {
        let d = palace_doctrine(p, pal)?;
        lines.push(format!("◆ {}宫", d.name));
        lines.push(format!(
            "十干克应（天{}加地{}）：{}",
            display(&d.tian, "—"),
            display(&d.di, "—"),
            d.ten
        ));
        lines.push(format!(
            "八门克应（人{}加地{}）：{}",
            display(&d.door, "—"),
            display(&d.base_door, "—"),
            d.door_base
        ));
        lines.push(format!(
            "奇仪主应（人{}加天{}）：{}",
            display(&d.door, "—"),
            display(&d.tian, "—"),
            d.door_tian
        ));
        lines.push(format!(
            "八神加八门（{}加{}门）：{}",
            display(&d.god, "—"),
            display(&d.door, "—"),
            d.god_door
        ));
    }
    Ok(lines.join("\n") + "\n\n")
}
fn pos(p: u64) -> String {
    if p == 0 {
        return "未现".into();
    }
    // Original overview info() uses BAGONG_PALACE_NAME[5] || "5". The
    // Windows formatter then indexes LUOSHU_NUM["5"] (undefined), hence
    // this unusual but source-exact display when 值使飞门 enters 中宫.
    if p == 5 { return "5undefined宫·中".into(); }
    format!("{}{}宫·{}", gua(p), luo(gua(p)), direction(p))
}
fn pat_short(a: &[(String, u64)]) -> String {
    if a.is_empty() {
        return "无".into();
    }
    let mut out = a
        .iter()
        .take(3)
        .map(|(name, p)| format!("{name}({}{p})", gua(*p)))
        .collect::<Vec<_>>()
        .join("、");
    if a.len() > 3 {
        out.push_str(&format!(" 等{}例", a.len()))
    }
    out
}
/// [全局速览] exactly mirrors source overview collector, reusing the
/// same rule implementations used for per-palace interpretation.
pub fn overview_snapshot(p: &Value) -> Result<String, String> {
    let a = p["cells"]
        .as_array()
        .ok_or("missing computed Qimen nine palaces")?;
    if a.len() != 9 {
        return Err("nine palaces must be complete".into());
    }
    let mut dun = Vec::<(String, u64)>::new();
    let mut ji = Vec::<(String, u64)>::new();
    let mut xiong = Vec::<(String, u64)>::new();
    let mut deshi = 0;
    for pal in ORDER {
        for name in patterns(p, pal, true)? {
            if [
                "天遁", "地遁", "人遁", "神遁", "鬼遁", "风遁", "云遁", "龙遁", "虎遁",
            ]
            .contains(&name)
            {
                dun.push((name.into(), pal))
            } else if name == "三奇得使" {
                deshi = pal
            } else {
                ji.push((name.into(), pal))
            }
        }
        for name in patterns(p, pal, false)? {
            xiong.push((name.into(), pal))
        }
    }
    let genghu = a
        .iter()
        .filter(|c| {
            n(&c["palaceNum"]) != 5 && (s(&c["tianGan"]) == "庚" || god(s(&c["god"])) == "白虎")
        })
        .count();
    let count = |v: &Value| v.as_array().map(|x| x.len()).unwrap_or(0);
    let jixing = count(&p["liuYiJiXing"]);
    let rumu = count(&p["qiYiRuMu"]);
    let menpo = count(&p["menPo"]["list"]);
    let empty = count(&p["kongWangDesc"]);
    let total = jixing + rumu + menpo + empty + genghu;
    let harm = if total == 0 {
        "本局未现".to_string()
    } else {
        format!("击刑{jixing}·入墓{rumu}·门迫{menpo}·空亡{empty}·庚虎{genghu}")
    };
    let zf = a
        .iter()
        .find(|x| god(s(&x["god"])) == "值符")
        .map(|c| n(&c["palaceNum"]))
        .unwrap_or(0);
    let shi = door(s(&p["zhiShi"]));
    let zs = if shi.is_empty() {
        0
    } else {
        a.iter()
            .find(|x| door(s(&x["door"])) == shi)
            .map(|c| n(&c["palaceNum"]))
            .unwrap_or(0)
    };
    let dun_text = if dun.is_empty() {
        "无".to_string()
    } else {
        dun.iter()
            .map(|(name, p)| format!("{name}({}{p})", gua(*p)))
            .collect::<Vec<_>>()
            .join("、")
    };
    let d = if deshi == 0 { "无".into() } else { pos(deshi) };
    let label = if p["options"]["chartCategory"] == "ming" {
        "命局（日干＝内心 / 时干＝外在）"
    } else {
        "事局（日干＝实质 / 时干＝表象）"
    };
    let lines = vec![
        "[全局速览]".to_string(),
        format!("盘类：{label}"),
        format!("九遁：{dun_text}"),
        format!("三奇得使：{d}"),
        format!("吉格 {} 例：{}", ji.len(), pat_short(&ji)),
        format!("凶格 {} 例：{}", xiong.len(), pat_short(&xiong)),
        format!("六害分布：{harm}"),
        format!(
            "值符落宫：{}（{}）　值使落宫：{}（{}）",
            pos(zf),
            display(s(&p["zhiFu"]), "—"),
            pos(zs),
            display(s(&p["zhiShi"]), "—")
        ),
        String::new(),
    ];
    Ok(lines.join("\n") + "\n")
}

/// All original non-Jinhan full-snapshot sections, generated entirely by Rust
/// from the current computed pan. It is a CANDIDATE until the user's deferred
/// final unified Rust compilation + source Golden verification.
pub fn complete_source_snapshot(p: &Value) -> Result<String, String> {
    if p["isJinhan"] == true {
        return Err("金函必须走独立全盘原文算法".into());
    }
    let sections = [
        crate::qimen_standard_snapshot::intro(p)?,
        overview_snapshot(p)?,
        crate::qimen_standard_snapshot::elements(p)?,
        crate::qimen_native_exegesis::fushi_hexagram_snapshot(p)?,
        eight_palace_snapshot(p)?,
        eight_keying_snapshot(p)?,
        crate::qimen_standard_snapshot::nine_palace_table(p)?,
        crate::qimen_native_exegesis::month_strength_snapshot(p)?,
        crate::qimen_native_exegesis::fa_snapshot(p)?,
    ];
    let merged = sections.concat();
    // A full pan must include every source section exactly once.
    let required = [
        "[起盘信息]",
        "[全局速览]",
        "[盘面要素]",
        "[奇门演卦]",
        "[八宫详解]",
        "[八宫克应]",
        "[九宫方盘]",
        "[旺相休囚死·月令能量]",
        "[六害总览]",
        "[化解方案]",
        "[八门化气大阵]",
        "[用神分论]",
        "[财富七要]",
        "[事业七要]",
        "[恋爱姻缘]",
        "[孤辰寡宿]",
    ];
    // Count and order only exact standalone heading lines; a heading may
    // appear inside descriptive prose (e.g. 见[八宫详解]) before its section.
    let actual: Vec<&str> = merged.lines()
        .filter(|line| required.contains(line))
        .collect();
    if actual.as_slice() != required.as_slice() {
        return Err("完整奇门源全文组装的16个原版章节存在缺失、重复或顺序错误".into());
    }
    Ok(merged)
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::Read;
    fn original() -> Value {
        let mut decoder = flate2::read::GzDecoder::new(
            &include_bytes!("../test-data/qimen-all-families-original-module-oracle.json.gz")[..],
        );
        let mut content = String::new();
        decoder
            .read_to_string(&mut content)
            .expect("decode UNMODIFIED Windows Qimen source");
        serde_json::from_str(&content).expect("source Golden JSON")
    }
    #[test]
    fn all_1650_public_qimen_eight_palace_full_original_snapshot_byte_exact() {
        let src = original();
        let mut n = 0;
        for (i, c) in src["cases"].as_array().unwrap().iter().enumerate() {
            if c["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) >= 5 {
                continue;
            }
            let snapshot = s(&c["snapshot"]);
            let start = snapshot.find("\n[八宫详解]\n").expect("original eight palaces") + 1;
            let end = snapshot
                .find("[八宫克应]")
                .expect("original keying section");
            let got = eight_palace_snapshot(&c["expected"]).unwrap();
            assert_eq!(got, &snapshot[start..end], "Windows 8 palaces case {i}");
            n += 1;
        }
        assert_eq!(n, 1650);
    }
    #[test]
    fn all_1650_public_qimen_eight_keying_text_byte_exact() {
        let src = original();
        let mut n = 0;
        for (i, c) in src["cases"].as_array().unwrap().iter().enumerate() {
            if c["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) >= 5 {
                continue;
            }
            let snapshot = s(&c["snapshot"]);
            let start = snapshot.find("[八宫克应]").expect("original eight keying");
            let end = snapshot.find("[九宫方盘]").expect("original nine cells");
            let got = eight_keying_snapshot(&c["expected"]).unwrap();
            assert_eq!(
                got,
                &snapshot[start..end],
                "Windows 8 palace keying case {i}"
            );
            n += 1;
        }
        assert_eq!(n, 1650);
    }
    #[test]
    fn all_1650_public_qimen_overview_source_full_verbatim() {
        let src = original();
        let mut n = 0;
        for (i, c) in src["cases"].as_array().unwrap().iter().enumerate() {
            if c["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) >= 5 {
                continue;
            }
            let snapshot = s(&c["snapshot"]);
            let start = snapshot.find("[全局速览]").expect("source overview");
            let end = snapshot.find("[盘面要素]").expect("source elements");
            let got = overview_snapshot(&c["expected"]).unwrap();
            assert_eq!(got, &snapshot[start..end], "Windows source overview {i}");
            n += 1;
        }
        assert_eq!(n, 1650);
    }
    #[test]
    fn all_1650_public_families_entire_native_rust_snapshot_verbatim() {
        let src = original();
        let mut counts = [0usize; 5];
        for (i, c) in src["cases"].as_array().unwrap().iter().enumerate() {
            let ty = c["inputs"]["options"]["paiPanType"].as_u64().unwrap_or(6) as usize;
            if ty >= 5 {
                continue;
            }
            let got = complete_source_snapshot(&c["expected"])
                .unwrap_or_else(|e| panic!("source row {i} family {ty}: {e}"));
            assert_eq!(
                got,
                s(&c["snapshot"]),
                "entire unmodified Windows source snapshot row {i} family {ty}"
            );
            counts[ty] += 1;
        }
        assert_eq!(counts, [330, 495, 330, 165, 330]);
    }
    #[test]
    fn cannot_fabricate_missing_palace_from_source() {
        assert!(overview_snapshot(&json!({})).is_err());
        assert!(eight_palace_snapshot(&json!({})).is_err());
    }
}
