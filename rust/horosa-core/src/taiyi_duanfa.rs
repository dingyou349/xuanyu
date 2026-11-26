//! 太乙断法 —— 原版 `web/src/platform/taiyi/taiyiDuanfa.js` 逐字移植。
//!
//! 金标：`taiyi-original-source-oracle.json` 各 `compute*` / `activeDoorJixiong` 用例。
//! 本文件由移植实现替换体，**签名即金标契约，不得改动**。
use serde_json::{json, Map, Value};

// ════════════════════════════════════════════════════════════════════
// 常量表
// ════════════════════════════════════════════════════════════════════

// —— 太乙九宫:门/九州/绝气/阴阳(§6.3,文档 TAIYI_GONG_INFO,键=太乙宫数) ——
struct GongInfo {
    gua: &'static str,
    men: &'static str,
    zhou: &'static str,
    qi: &'static str,
    #[allow(dead_code)]
    yy: &'static str,
}

const TAIYI_GONG_INFO: [(i64, GongInfo); 9] = [
    (1, GongInfo { gua: "乾", men: "天门", zhou: "冀州", qi: "绝阳", yy: "阳" }),
    (2, GongInfo { gua: "离", men: "火门", zhou: "荆州", qi: "易气", yy: "阴" }),
    (3, GongInfo { gua: "艮", men: "鬼门", zhou: "青州", qi: "和", yy: "阳" }),
    (4, GongInfo { gua: "震", men: "日门", zhou: "徐州", qi: "绝气", yy: "阳" }),
    (5, GongInfo { gua: "中", men: "中枢", zhou: "中原", qi: "枢纽", yy: "—" }),
    (6, GongInfo { gua: "兑", men: "月门", zhou: "雍州", qi: "绝气", yy: "阴" }),
    (7, GongInfo { gua: "坤", men: "人门", zhou: "益州", qi: "和", yy: "阴" }),
    (8, GongInfo { gua: "坎", men: "水门", zhou: "兖州", qi: "易气", yy: "阴" }),
    (9, GongInfo { gua: "巽", men: "风门", zhou: "扬州", qi: "绝阴", yy: "阳" }),
];

// 分野主象(气→水旱疾疫,§27.2 通则)
fn qi_omen(qi: &str) -> &'static str {
    match qi {
        "绝阳" => "阳衰、君弱、旱厄",
        "绝阴" => "阴极、水厄、阴疫",
        "绝气" => "气塞、兵戈、阻滞",
        "易气" => "变易、疾疫流行",
        "和" => "和平、岁稔",
        "枢纽" => "中枢、待时",
        _ => "",
    }
}

fn gong_info(n: f64) -> Option<&'static GongInfo> {
    if !n.is_finite() || n.fract() != 0.0 || n.abs() > 1e6 {
        return None;
    }
    let k = n as i64;
    TAIYI_GONG_INFO.iter().find(|(i, _)| *i == k).map(|(_, g)| g)
}

// —— 十六神逐神含义·主事(§8.2,落点→主事) ——
#[allow(dead_code)]
fn shen_meaning(luodian: &str) -> &'static str {
    match luodian {
        "子" => "动摇·言语",
        "丑" => "施恩·育物",
        "艮" => "和集·成就",
        "寅" => "运用·主宰",
        "卯" => "发挥·发展",
        "辰" => "危会·兵戈",
        "巽" => "申命·号令",
        "巳" => "毁拆·破废",
        "午" => "光明·威烈",
        "未" => "阴私",
        "坤" => "刑罚",
        "申" => "传送·迁移",
        "酉" => "更易·肃杀",
        "戌" => "危期·兵丧",
        "乾" => "命令",
        "亥" => "计谋·废弃",
        _ => "",
    }
}

// —— 太岁古名:岁阳(配干)/岁阴(配支)(§26.1) ——
fn suiyang(gan: char) -> &'static str {
    match gan {
        '甲' => "阏逢",
        '乙' => "旃蒙",
        '丙' => "柔兆",
        '丁' => "强圉",
        '戊' => "著雍",
        '己' => "屠维",
        '庚' => "上章",
        '辛' => "重光",
        '壬' => "玄黓",
        '癸' => "昭阳",
        _ => "",
    }
}

fn suiyin(zhi: char) -> &'static str {
    match zhi {
        '寅' => "摄提格",
        '卯' => "单阏",
        '辰' => "执徐",
        '巳' => "大荒落",
        '午' => "敦牂",
        '未' => "协洽",
        '申' => "涒滩",
        '酉' => "作噩",
        '戌' => "阉茂",
        '亥' => "大渊献",
        '子' => "困敦",
        '丑' => "赤奋若",
        _ => "",
    }
}

// —— 诸神之算:通用几何法 _suan_from(§10.1/§28) ——
const ZHENG_POS: [&str; 8] = ["子", "艮", "卯", "巽", "午", "坤", "酉", "乾"]; // 八正宫顺行环
const ZHENG_VAL: [i64; 8] = [8, 3, 4, 9, 2, 7, 6, 1]; // 各正宫太乙宫数
const RING16: [&str; 16] = [
    "子", "丑", "艮", "寅", "卯", "辰", "巽", "巳", "午", "未", "坤", "申", "酉", "戌", "乾", "亥",
];
// 太乙宫数→正宫落点
const NUM2ZHENGPOS: [(i64, &str); 8] = [
    (1, "乾"),
    (2, "午"),
    (3, "艮"),
    (4, "卯"),
    (6, "酉"),
    (7, "坤"),
    (8, "子"),
    (9, "巽"),
];

// —— 八门吉凶(§12.1 玄女经断辞) ——
fn bamen_jixiong(door: char) -> &'static str {
    match door {
        '开' | '開' | '休' | '生' => "大吉",
        '景' => "小吉",
        '惊' | '驚' => "小凶",
        '死' | '伤' | '傷' | '杜' => "大凶",
        _ => "",
    }
}

// —— 五子元(§3.2) ——
const WUZIYUAN: [&str; 5] = ["甲子元", "丙子元", "戊子元", "庚子元", "壬子元"];

// —— 地支六合表(§ 合神):子丑/寅亥/卯戌/辰酉/巳申/午未 ——
fn liuhe(zhi: char) -> &'static str {
    match zhi {
        '子' => "丑",
        '丑' => "子",
        '寅' => "亥",
        '亥' => "寅",
        '卯' => "戌",
        '戌' => "卯",
        '辰' => "酉",
        '酉' => "辰",
        '巳' => "申",
        '申' => "巳",
        '午' => "未",
        '未' => "午",
        _ => "",
    }
}

// ════════════════════════════════════════════════════════════════════
// JS 语义辅助（真值 / Number(x) / String(x) / parseInt / 模板数字渲染）
// ════════════════════════════════════════════════════════════════════

fn field<'a>(v: &'a Value, key: &str) -> Option<&'a Value> {
    match v {
        Value::Object(map) => map.get(key),
        _ => None,
    }
}

fn truthy(v: Option<&Value>) -> bool {
    match v {
        None | Some(Value::Null) => false,
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map(|f| f != 0.0 && !f.is_nan()).unwrap_or(false),
        Some(Value::String(s)) => !s.is_empty(),
        _ => true,
    }
}

fn truthy_num(n: f64) -> bool {
    !n.is_nan() && n != 0.0
}

fn js_num(v: Option<&Value>) -> f64 {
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
fn num_str(n: f64) -> String {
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

fn js_str(v: Option<&Value>) -> String {
    match v {
        None => "undefined".to_string(),
        Some(Value::Null) => "null".to_string(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Bool(b)) => if *b { "true" } else { "false" }.to_string(),
        Some(Value::Number(n)) => num_str(n.as_f64().unwrap_or(f64::NAN)),
        Some(_) => String::new(),
    }
}

/// `String(x)` 但 `null`/缺省视作空串（用于 `pan.x || ''`）。
fn js_str_or_empty(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => String::new(),
        _ => js_str(v),
    }
}

/// `parseInt(s, 10)`：可跳过前导空白与正负号，取前缀十进制整数；无数字则 NaN。
fn parse_int10(s: &str) -> f64 {
    let t = s.trim_start();
    let mut chars = t.chars().peekable();
    let mut sign = 1.0f64;
    if let Some(&c) = chars.peek() {
        if c == '-' {
            sign = -1.0;
            chars.next();
        } else if c == '+' {
            chars.next();
        }
    }
    let mut digits = String::new();
    while let Some(&c) = chars.peek() {
        if c.is_ascii_digit() {
            digits.push(c);
            chars.next();
        } else {
            break;
        }
    }
    if digits.is_empty() {
        return f64::NAN;
    }
    match digits.parse::<f64>() {
        Ok(v) => sign * v,
        Err(_) => f64::NAN,
    }
}

/// 仅取字符串值（`indexOf`/对象键查找对非字符串恒不命中）。
fn value_str(v: Option<&Value>) -> Option<&str> {
    match v {
        Some(Value::String(s)) => Some(s.as_str()),
        _ => None,
    }
}

// ════════════════════════════════════════════════════════════════════
// 数理标签（原 `taiyiShuli` 的 `palaceYinYang` / `shuliLabel`，本文件私有）
// ════════════════════════════════════════════════════════════════════

/// 八正宫阴阳(§22:艮震巽离为阳,坤兑乾坎为阴;中宫不计)。键=太乙宫名(pan.taiyiPalace)。
fn palace_yin_yang(palace: Option<&Value>) -> String {
    if !truthy(palace) {
        return String::new();
    }
    let text = js_str(palace);
    let raw = match text.chars().next() {
        Some(c) => c,
        None => return String::new(),
    };
    // 太乙落点名 → 卦名（四正宫用地支名：午/卯/酉/子；四维用卦名）
    let key = match raw {
        '午' => '离',
        '卯' => '震',
        '酉' => '兑',
        '子' => '坎',
        c => c,
    };
    match key {
        '艮' | '震' | '巽' | '离' => "阳".to_string(),
        '坤' | '兑' | '乾' | '坎' => "阴".to_string(),
        _ => String::new(),
    }
}

/// 数字 n 的数理标签列表;taiyi_yin_yang 为太乙宫阴阳(用于「不和」判定),缺省则跳过不和。
fn shuli_label(n: f64, taiyi_yin_yang: &str) -> Vec<&'static str> {
    if n.is_nan() {
        return vec!["—"];
    }
    let mut tags: Vec<&'static str> = Vec::new();
    if n == 33.0 || n == 39.0 {
        tags.push("重阳数(主火·亢旱)");
    }
    if n == 22.0 || n == 26.0 {
        tags.push("重阴数(主水·阴疫)");
    }
    if [12.0, 16.0, 21.0, 27.0, 34.0, 38.0].contains(&n) {
        tags.push("下和数");
    }
    if [1.0, 4.0, 8.0].contains(&n) {
        tags.push("上和数");
    }
    if [2.0, 6.0, 3.0, 9.0].contains(&n) {
        tags.push("次和数");
    }
    if [5.0, 15.0, 25.0, 35.0].contains(&n) {
        tags.push("无门·主大灾");
    }
    if n >= 1.0 && n <= 9.0 {
        tags.push("无天(无十)·短");
    }
    if n >= 11.0 {
        tags.push("长数");
    }
    if n % 10.0 == 0.0 {
        tags.push("无人(无一)");
    }
    // —— 数理十类补 3 子类(§22 散文表)。歧义处理=共存双标 ——
    let m = n % 10.0;
    if [1.0, 2.0, 3.0, 4.0].contains(&m) {
        tags.push("无地(未及五)");
    }
    if [1.0, 7.0].contains(&n) {
        tags.push("阴中重阳");
    }
    if [4.0, 8.0].contains(&n) {
        tags.push("阳中重阴");
    }
    if taiyi_yin_yang == "阳" && n % 2.0 == 1.0 {
        tags.push("不和(阳宫得奇)");
    }
    if taiyi_yin_yang == "阴" && n % 2.0 == 0.0 {
        tags.push("不和(阴宫得偶)");
    }
    if tags.is_empty() {
        tags.push("平");
    }
    tags
}

// ════════════════════════════════════════════════════════════════════
// 内部纯函数
// ════════════════════════════════════════════════════════════════════

/// 自 startPos(正宫或间神落点)起,顺行累加八正宫太乙宫数,至太乙前一宫止。
/// 间神起点取后一正宫且 base=1。`jian_chen=false` 时关闭「间辰加一」,间神起点仍取后一正宫但不+1。
fn suan_from(start_pos: Option<&Value>, taiyi_zheng_pos: Option<&Value>, jian_chen: bool) -> Option<i64> {
    if !truthy(start_pos) || !truthy(taiyi_zheng_pos) {
        return None;
    }
    let start = value_str(start_pos)?;
    let taiyi = value_str(taiyi_zheng_pos)?;
    let ti = ZHENG_POS.iter().position(|p| *p == taiyi)? as i64;

    let mut base: i64 = 0;
    let si: i64;
    if let Some(i) = ZHENG_POS.iter().position(|p| *p == start) {
        si = i as i64;
    } else {
        let mut i = RING16.iter().position(|p| *p == start)? as i64;
        while ZHENG_POS.iter().position(|p| *p == RING16[i as usize]).is_none() {
            i = (i + 1) % 16;
        }
        si = ZHENG_POS
            .iter()
            .position(|p| *p == RING16[i as usize])
            .expect("RING16 中必有正宫") as i64;
        base = if jian_chen { 1 } else { 0 };
    }

    let mut total = base;
    let mut k = si;
    for _n in 0..8 {
        total += ZHENG_VAL[k as usize];
        let nxt = (k + 1) % 8;
        if nxt == ti {
            break;
        }
        k = nxt;
    }
    Some(total)
}

/// 正宫落点 → 太乙宫数（经 NUM2ZHENGPOS 反查）。
fn gong_of_pos(pos: Option<&Value>) -> Option<i64> {
    let s = value_str(pos)?;
    NUM2ZHENGPOS.iter().find(|(_, p)| *p == s).map(|(k, _)| *k)
}

/// 太乙宫数 → 正宫落点（`NUM2ZHENGPOS[n]`）。
fn num2zhengpos(n: f64) -> Option<&'static str> {
    if !n.is_finite() || n.fract() != 0.0 || n.abs() > 1e6 {
        return None;
    }
    let k = n as i64;
    NUM2ZHENGPOS.iter().find(|(i, _)| *i == k).map(|(_, p)| *p)
}

/// 诸神之算的单项 `{value, tags}`；不可算时为 null。
fn shen_suan_entry(pos: Option<&Value>, taiyi: Option<&Value>, yy: &str) -> Value {
    match suan_from(pos, taiyi, true) {
        None => Value::Null,
        Some(v) => {
            let mut m = Map::new();
            m.insert("value".to_string(), json!(v));
            m.insert("tags".to_string(), json!(shuli_label(v as f64, yy)));
            Value::Object(m)
        }
    }
}

/// 十精落点渲染：`at(pos, gong)`。
fn shi_jing_at(pos: Option<&Value>, gong: Option<&Value>) -> String {
    let p = if truthy(pos) { js_str(pos) } else { String::new() };
    let g = match gong {
        None | Some(Value::Null) => String::new(),
        Some(gv) => {
            let s = js_str(Some(gv));
            if s.is_empty() {
                String::new()
            } else {
                format!("{}宫", s)
            }
        }
    };
    if !p.is_empty() && !g.is_empty() {
        format!("{}({})", p, g)
    } else if !p.is_empty() {
        p
    } else if !g.is_empty() {
        g
    } else {
        "—".to_string()
    }
}

/// 限运宫·卦渲染：`gongGua(n)`。
fn gong_gua(v: Option<&Value>) -> Value {
    match v {
        None | Some(Value::Null) => json!(""),
        Some(val) => {
            let n = js_num(Some(val));
            match gong_info(n) {
                Some(g) => json!(format!("{}宫·{}", js_str(Some(val)), g.gua)),
                None => json!(js_str(Some(val))),
            }
        }
    }
}

/// `pan.x || ''`（保留原值类型）。
fn or_empty(v: Option<&Value>) -> Value {
    if truthy(v) {
        v.cloned().unwrap_or(Value::Null)
    } else {
        json!("")
    }
}

/// 三元纪解析：等价于 JS `/第\s*([一二三四五六1-6])\s*[纪紀]/`。
fn sanyuan_ji(s: &str) -> Option<i64> {
    let chars: Vec<char> = s.chars().collect();
    let n = chars.len();
    let mut i = 0usize;
    while i < n {
        if chars[i] != '第' {
            i += 1;
            continue;
        }
        let mut j = i + 1;
        while j < n && chars[j].is_whitespace() {
            j += 1;
        }
        if j >= n {
            i += 1;
            continue;
        }
        let ji = match chars[j] {
            '一' => 1i64,
            '二' => 2,
            '三' => 3,
            '四' => 4,
            '五' => 5,
            '六' => 6,
            c if c.is_ascii_digit() => match c.to_digit(10) {
                Some(d) if (1..=6).contains(&d) => d as i64,
                _ => {
                    i += 1;
                    continue;
                }
            },
            _ => {
                i += 1;
                continue;
            }
        };
        j += 1;
        while j < n && chars[j].is_whitespace() {
            j += 1;
        }
        if j < n && (chars[j] == '纪' || chars[j] == '紀') {
            return Some(ji);
        }
        i += 1;
    }
    None
}

// ════════════════════════════════════════════════════════════════════
// 对外函数
// ════════════════════════════════════════════════════════════════════

/// 原版 `computeSanyuan(pan)` → 三元（'阳遁…' 文本或空串）。
pub fn compute_sanyuan(pan: &Value) -> Value {
    // [Q-269/T-258] 时计/日计/月计盘 jiyuan 为空(纪元只在年计给)→ 回落同盘年计积年的纪元(jiyuanByYear)
    let jiyuan = field(pan, "jiyuan");
    let by_year = field(pan, "jiyuanByYear");
    let picked = if truthy(jiyuan) {
        jiyuan
    } else if truthy(by_year) {
        by_year
    } else {
        return json!("");
    };
    let s = js_str(picked);
    let ji = match sanyuan_ji(&s) {
        Some(v) => v,
        None => return json!(""),
    };
    if ji == 0 {
        return json!("");
    }
    let idx = ((ji - 1) % 3) as usize;
    json!(["上元", "中元", "下元"][idx])
}

/// 原版 `computeTaisuiAlias(pan)` → 太岁古名。
pub fn compute_taisui_alias(pan: &Value) -> Value {
    let year = field(pan, "ganzhi").and_then(|g| field(g, "year"));
    let gz = if truthy(year) { js_str(year) } else { String::new() };
    if gz.chars().count() < 2 {
        return json!("");
    }
    let mut it = gz.chars();
    let gan = it.next().unwrap_or('\0');
    let zhi = it.next().unwrap_or('\0');
    let ya = suiyang(gan);
    let yi = suiyin(zhi);
    if !ya.is_empty() && !yi.is_empty() {
        json!(format!("{}{}", ya, yi))
    } else {
        json!("")
    }
}

/// 原版 `computeShenSuan(pan)` → 诸神之算。
pub fn compute_shen_suan(pan: &Value) -> Value {
    if pan.is_null() {
        return Value::Null;
    }
    let taiyi = field(pan, "taiyiPalace");
    if !truthy(taiyi) {
        return Value::Null;
    }
    let yy = palace_yin_yang(taiyi); // 太乙正宫落点
    let wufu_num = js_num(field(pan, "wufuNum"));
    let wufu_pos = num2zhengpos(wufu_num).map(|p| Value::String(p.to_string()));
    let mut out = Map::new();
    let king = field(pan, "kingbase");
    if truthy(king) {
        out.insert(
            "君基算".to_string(),
            shen_suan_entry(Some(king.unwrap()), taiyi, &yy),
        );
    }
    let officer = field(pan, "officerbase");
    if truthy(officer) {
        out.insert(
            "臣基算".to_string(),
            shen_suan_entry(Some(officer.unwrap()), taiyi, &yy),
        );
    }
    let ppl = field(pan, "pplbase");
    if truthy(ppl) {
        out.insert(
            "民基算".to_string(),
            shen_suan_entry(Some(ppl.unwrap()), taiyi, &yy),
        );
    }
    if let Some(pos) = wufu_pos.as_ref() {
        out.insert(
            "五福算".to_string(),
            shen_suan_entry(Some(pos), taiyi, &yy),
        );
    }
    let sf = field(pan, "sf");
    if truthy(sf) {
        out.insert(
            "始击算".to_string(),
            shen_suan_entry(Some(sf.unwrap()), taiyi, &yy),
        );
    }
    Value::Object(out)
}

/// 原版 `computeFenye(pan)` → 分野占。
pub fn compute_fenye(pan: &Value) -> Value {
    if pan.is_null() {
        return Value::Null;
    }
    let mut out = Map::new();
    let taiyi_num_raw = js_num(field(pan, "taiyiNum"));
    let t_num = if truthy_num(taiyi_num_raw) {
        Some(taiyi_num_raw)
    } else {
        gong_of_pos(field(pan, "taiyiPalace")).map(|v| v as f64)
    };
    if let Some(t) = t_num {
        if let Some(g) = gong_info(t) {
            let mut m = Map::new();
            m.insert("gong".to_string(), json!(t as i64));
            m.insert("gua".to_string(), json!(g.gua));
            m.insert("men".to_string(), json!(g.men));
            m.insert("zhou".to_string(), json!(g.zhou));
            m.insert("qi".to_string(), json!(g.qi));
            m.insert("omen".to_string(), json!(qi_omen(g.qi)));
            out.insert("taiyi".to_string(), Value::Object(m));
        }
    }
    // 始击在正宫才有分野;间神则无
    if let Some(sj) = gong_of_pos(field(pan, "sf")) {
        if let Some(g) = gong_info(sj as f64) {
            let mut m = Map::new();
            m.insert("gong".to_string(), json!(sj));
            m.insert("gua".to_string(), json!(g.gua));
            m.insert("men".to_string(), json!(g.men));
            m.insert("zhou".to_string(), json!(g.zhou));
            m.insert("qi".to_string(), json!(g.qi));
            m.insert("omen".to_string(), json!(qi_omen(g.qi)));
            out.insert("shiji".to_string(), Value::Object(m));
        }
    }
    Value::Object(out)
}

/// 原版 `activeDoorJixiong(pan)` → 值使门吉凶。
pub fn active_door_jixiong(pan: &Value) -> Value {
    let duty = field(pan, "eightDoorDuty");
    let text = if truthy(duty) { js_str(duty) } else { String::new() };
    for d in ['开', '開', '休', '生', '伤', '傷', '杜', '景', '死', '惊', '驚'] {
        let needle = d.to_string();
        if text.contains(needle.as_str()) {
            let door = match d {
                '開' => '开',
                '傷' => '伤',
                '驚' => '惊',
                c => c,
            };
            return json!({
                "door": door.to_string(),
                "jixiong": bamen_jixiong(d),
            });
        }
    }
    Value::Null
}

/// 原版 `computeEhui(pan)` → 厄会数组。
pub fn compute_ehui(pan: &Value) -> Value {
    if pan.is_null() {
        return json!([]);
    }
    let yy = palace_yin_yang(field(pan, "taiyiPalace"));
    let mut out: Vec<Value> = Vec::new();
    let mut chk = |label: &str, key: &str| {
        let v = match field(pan, key) {
            Some(Value::Number(n)) => n.as_f64().unwrap_or(f64::NAN),
            Some(Value::String(s)) => parse_int10(s),
            _ => f64::NAN,
        };
        if v.is_nan() {
            return;
        }
        let tags = shuli_label(v, &yy);
        // ⚠️ 只认「重阳数/重阴数」灾级全标,不认「阴中重阳/阳中重阴」子类(含相同子串,属微妙转化非厄)。
        if tags.iter().any(|t| t.contains("重阳数")) {
            out.push(json!(format!("{}重阳厄({})", label, num_str(v))));
        }
        if tags.iter().any(|t| t.contains("重阴数")) {
            out.push(json!(format!("{}重阴厄({})", label, num_str(v))));
        }
        if tags.iter().any(|t| t.contains("无门")) {
            out.push(json!(format!("{}无门厄({})", label, num_str(v))));
        }
    };
    chk("主算", "homeCal");
    chk("客算", "awayCal");
    chk("定算", "setCal");
    Value::Array(out)
}

/// 原版 `computeLimitYun(pan)` → 大限/小限/二限。
pub fn compute_limit_yun(pan: &Value) -> Value {
    if pan.is_null() {
        return Value::Null;
    }
    json!({
        "daxian": {
            "who": "太乙",
            "at": or_empty(field(pan, "taiyiPalace")),
            "span": "每宫3年",
        },
        "xiaoxian": {
            "who": "文昌",
            "at": or_empty(field(pan, "skyeyes")),
            "span": "每宫1年",
        },
        "erxian": {
            "dayou": gong_gua(field(pan, "bigyoNum")),
            "xiaoyou": gong_gua(field(pan, "smyoNum")),
        },
    })
}

/// 原版 `computeShiJing(pan)` → 十精（二目·八将）。
pub fn compute_shi_jing(pan: &Value) -> Value {
    if pan.is_null() {
        return Value::Null;
    }
    // 今义十精 = 文昌·始击(二目) + 计神 + 主大将·主参将 + 客大将·客参将 + 君基·臣基·民基。
    let items = [
        ("文昌", field(pan, "skyeyes"), None, "目"),
        ("始击", field(pan, "sf"), None, "目"),
        ("计神", field(pan, "jigod"), None, "将"),
        (
            "主大将",
            field(pan, "homeGeneralPalace"),
            field(pan, "homeGeneral"),
            "将",
        ),
        (
            "主参将",
            field(pan, "homeVGenPalace"),
            field(pan, "homeVGen"),
            "将",
        ),
        (
            "客大将",
            field(pan, "awayGeneralPalace"),
            field(pan, "awayGeneral"),
            "将",
        ),
        (
            "客参将",
            field(pan, "awayVGenPalace"),
            field(pan, "awayVGen"),
            "将",
        ),
        ("君基", field(pan, "kingbase"), None, "基"),
        ("臣基", field(pan, "officerbase"), None, "基"),
        ("民基", field(pan, "pplbase"), None, "基"),
    ];
    let mut out: Vec<Value> = Vec::with_capacity(10);
    for (name, pos, gong, role) in items {
        out.push(json!({
            "name": name,
            "at": shi_jing_at(pos, gong),
            "role": role,
        }));
    }
    Value::Array(out)
}

/// 原版 `computeWuziyuan(pan)` → 五子元。
pub fn compute_wuziyuan(pan: &Value) -> Value {
    if pan.is_null() {
        return json!("");
    }
    let acc = js_num(field(pan, "accNum"));
    if !acc.is_finite() || acc <= 0.0 {
        return json!("");
    }
    let idx = (((acc % 360.0) + 360.0) % 360.0 / 72.0).floor();
    if !idx.is_finite() || idx < 0.0 || idx >= WUZIYUAN.len() as f64 {
        return json!("");
    }
    json!(WUZIYUAN[idx as usize])
}

/// 原版 `computeHeShen(pan)` → 合神/六合。
pub fn compute_he_shen(pan: &Value) -> Value {
    let hegod = field(pan, "hegod");
    let hg = if truthy(hegod) {
        js_str(hegod).chars().next()
    } else {
        None
    };
    let hg = match hg {
        Some(c) => c,
        None => return Value::Null,
    };
    json!({
        "hegod": or_empty(hegod),
        "he": liuhe(hg),
    })
}

/// 原版 `computeVictory(pan, geju)` → 主客胜负。
pub fn compute_victory(pan: &Value, geju: &Value) -> Value {
    if pan.is_null() {
        return Value::Null;
    }
    let home = js_num(field(pan, "homeCal"));
    let away = js_num(field(pan, "awayCal"));
    let side: &str;
    let verdict: String;
    if home > away {
        side = "主胜";
        verdict = format!(
            "主算 {} > 客算 {},主方得算、利主(先动/我方)。",
            num_str(home),
            num_str(away)
        );
    } else if away > home {
        side = "客胜";
        verdict = format!(
            "客算 {} > 主算 {},客方得算、利客(后应/彼方)。",
            num_str(away),
            num_str(home)
        );
    } else {
        side = "势均";
        verdict = format!(
            "主算 {} = 客算 {},势均力敌、宜静待时。",
            num_str(home),
            num_str(away)
        );
    }
    let mut reasons: Vec<Value> = vec![json!(format!("主客算总则:{}", verdict))];
    // 太乙宫气(旺衰底色)
    let t_num = js_num(field(pan, "taiyiNum"));
    if truthy_num(t_num) {
        if let Some(g) = gong_info(t_num) {
            reasons.push(json!(format!(
                "太乙临{}·{}({}),{}。",
                g.gua,
                g.qi,
                g.men,
                qi_omen(g.qi)
            )));
        }
    }
    // 格局压制
    let mut names: Vec<String> = Vec::new();
    if let Value::Array(items) = geju {
        for item in items {
            if let Some(kind) = value_str(field(item, "kind")) {
                if kind == "yan" || kind == "qiu" || kind == "ge" {
                    names.push(js_str_or_empty(field(item, "name")));
                }
            }
        }
    }
    if !names.is_empty() {
        reasons.push(json!(format!(
            "格局压制:{} — 主势受掩/囚/格之制,胜负打折。",
            names.join("、")
        )));
    }
    json!({
        "side": side,
        "verdict": verdict,
        "reasons": reasons,
    })
}
