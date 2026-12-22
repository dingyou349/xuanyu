//! 蠢子数（chunzi）— `astropy/websrv/webchunzisrv.py` + `vendor/kinastro/astro/chunzi/chunzi.py`
//! 的逐字移植。
//!
//! 数据表：`data/chunzi_verse.json`（由 `scripts/kin-contract-tables/gen-chunzi-tables.py`
//! 机械抽取，行序 = pandas `drop_duplicates(code, keep="first")` 之后的 df 行序）。
//!
//! 关键语义（全部来自参考实现，勿"改好"）：
//! * 老契约保留 Java 中间层的默认性别；工作台显式传入性别时采用参考界面口径。
//! * `get_hour_codes` 的性别排序对「乾」是 **非女分类在前**；`ke` 只在「時+刻」交集非空时收窄。
//! * `_chart_verse_to_dict` 把 `mansion28 := category`、`sevenGovernors := star`（重复展示）。
//! * `analysis` 的字典字段「不覆盖已有值」，列表字段 extend 后 `dict.fromkeys` 去重。

use crate::shusuan_kinastro::{
    authoritative_pillars, build_snapshot, clean_text, display_text, gender_cn_java, json_safe,
    kinastro_source_sections, row, split_datetime, timezone_to_float, utc_label,
};
use crate::{ContractError, Validated};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

// ════════════════════════════════════════════════════════════════════
// 常量（chunzi.py 逐字）
// ════════════════════════════════════════════════════════════════════

use xuanyu_core::shared_primitives::BRANCHES;
/// `MANSIONS_28`（東→北→西→南顺序）。
const MANSIONS_28: [&str; 28] = [
    "角", "亢", "氐", "房", "心", "尾", "箕", // 東方青龍七宿
    "斗", "牛", "女", "虛", "危", "室", "壁", // 北方玄武七宿
    "奎", "婁", "胃", "昴", "畢", "觜", "參", // 西方白虎七宿
    "井", "鬼", "柳", "星", "張", "翼", "軫", // 南方朱雀七宿
];
/// `_ZODIAC_CHARS`。
const ZODIAC_CHARS: [char; 12] = [
    '鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬',
];
/// `_MONTH_CN`（1–12，诗词习惯以「正月」代一月）。
const MONTH_CN: [&str; 12] = [
    "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二",
];
/// `MANSION_ALIASES`（简体 → 库内繁体）。
const MANSION_ALIASES: &[(char, char)] = &[
    ('氏', '氐'),
    ('虚', '虛'),
    ('娄', '婁'),
    ('毕', '畢'),
    ('参', '參'),
    ('张', '張'),
    ('翌', '翼'),
    ('轸', '軫'),
    ('嘴', '觜'),
];

/// `CHINESE_NUM`（一..十）。
fn chinese_num(ch: char) -> Option<i64> {
    "一二三四五六七八九十"
        .chars()
        .position(|item| item == ch)
        .map(|index| index as i64 + 1)
}

/// `INT_TO_CN`（1..10 → 一..十）。
fn int_to_cn(value: i64) -> Option<char> {
    "一二三四五六七八九十".chars().nth((value - 1) as usize)
}

fn is_cn_digit(ch: char) -> bool {
    chinese_num(ch).is_some()
}

fn is_branch(ch: char) -> bool {
    BRANCHES.iter().any(|item| item.chars().next() == Some(ch))
}

// ════════════════════════════════════════════════════════════════════
// 数据表
// ════════════════════════════════════════════════════════════════════

/// 一行诗词：`code, category, star, degree, branch, verse, mansion28, seven_governors`。
struct Verse {
    code: String,
    category: String,
    star: String,
    degree: i64,
    branch: String,
    verse: String,
    mansion28: String,
    seven_governors: String,
}

type RawRow = (String, String, String, i64, String, String, String, String);

/// `ChunZiShu.df`（去重后的行序）。
fn table() -> &'static Vec<Verse> {
    static TABLE: OnceLock<Vec<Verse>> = OnceLock::new();
    TABLE.get_or_init(|| {
        let raw: Vec<RawRow> = serde_json::from_str(xuanyu_ephe::pack_str!(
            "shusuan",
            "chunzi_verse.json",
            "../../shusuan_kinastro/data/chunzi_verse.json"
        ))
        .expect("chunzi 数据表解析失败");
        raw.into_iter()
            .map(|(code, category, star, degree, branch, verse, mansion28, seven_governors)| Verse {
                code,
                category,
                star,
                degree,
                branch,
                verse,
                mansion28,
                seven_governors,
            })
            .collect()
    })
}

/// `ChunZiShu.code_index`。
fn code_index() -> &'static HashMap<&'static str, usize> {
    static INDEX: OnceLock<HashMap<&'static str, usize>> = OnceLock::new();
    INDEX.get_or_init(|| {
        table()
            .iter()
            .enumerate()
            .map(|(index, item)| (item.code.as_str(), index))
            .collect()
    })
}

fn verse_at(code: &str) -> Option<&'static Verse> {
    let code = code.trim();
    code_index().get(code).map(|index| &table()[*index])
}

// The data table uses traditional characters while the UI shows simplified
// text. Resolve both forms without changing the original stored verses.
fn lookup_verse(code: &str) -> Option<&'static Verse> {
    verse_at(code).or_else(|| {
        let shown = display_text(code);
        table().iter().find(|item| display_text(&item.code) == shown)
    })
}

fn display_verses() -> &'static Vec<String> {
    static DISPLAY: OnceLock<Vec<String>> = OnceLock::new();
    DISPLAY.get_or_init(|| table().iter().map(|item| display_text(&item.verse)).collect())
}

// ════════════════════════════════════════════════════════════════════
// 文本工具（chunzi.py `_cn_to_int` / `_build_day_cn` / `_extract_branch`）
// ════════════════════════════════════════════════════════════════════

/// `_cn_to_int(text)`。
fn cn_to_int(text: &str) -> Option<i64> {
    let text = text.trim();
    if text.is_empty() {
        return None;
    }
    let chars: Vec<char> = text.chars().collect();
    if text == "十" {
        return Some(10);
    }
    if chars.len() == 1 {
        return chinese_num(chars[0]);
    }
    if chars.len() == 2 {
        if chars[0] == '十' {
            return Some(10 + chinese_num(chars[1]).unwrap_or(0));
        }
        if chars[1] == '十' {
            return Some(chinese_num(chars[0]).unwrap_or(0) * 10);
        }
    }
    if chars.len() == 3 && chars[1] == '十' {
        return Some(chinese_num(chars[0]).unwrap_or(0) * 10 + chinese_num(chars[2]).unwrap_or(0));
    }
    None
}

/// `_build_day_cn(day)`。
fn build_day_cn(day: i64) -> String {
    if day <= 0 || day > 30 {
        return String::new();
    }
    if day == 10 {
        return "初十".to_string();
    }
    if day < 10 {
        return format!(
            "初{}",
            int_to_cn(day).map(String::from).unwrap_or_default()
        );
    }
    let tens = day / 10;
    let ones = day % 10;
    let tens_cn = int_to_cn(tens).map(String::from).unwrap_or_default();
    let ones_cn = if ones != 0 {
        int_to_cn(ones).map(String::from).unwrap_or_default()
    } else {
        String::new()
    };
    format!("{tens_cn}十{ones_cn}")
}

/// `_extract_branch(pillar)`。
fn extract_branch(pillar: &str) -> String {
    let pillar = pillar.trim();
    let chars: Vec<char> = pillar.chars().collect();
    if chars.len() >= 2 && is_branch(chars[1]) {
        return chars[1].to_string();
    }
    if !chars.is_empty() && is_branch(chars[0]) {
        return chars[0].to_string();
    }
    pillar.to_string()
}

// ════════════════════════════════════════════════════════════════════
// 正则等价物（regex 语义：leftmost-first，逐模式顺序尝试）
// ════════════════════════════════════════════════════════════════════

fn zodiac_at(chars: &[char], index: usize) -> Option<char> {
    chars
        .get(index)
        .copied()
        .filter(|ch| ZODIAC_CHARS.contains(ch))
}

/// `re.search(rf"{literal}([{_ZODIAC_CHARS}])", text)`。
fn zodiac_after(chars: &[char], literal: &[char]) -> Option<char> {
    if literal.is_empty() || chars.len() < literal.len() + 1 {
        return None;
    }
    for start in 0..=(chars.len() - literal.len() - 1) {
        if chars[start..start + literal.len()] == *literal {
            if let Some(ch) = zodiac_at(chars, start + literal.len()) {
                return Some(ch);
            }
        }
    }
    None
}

/// Match a zodiac after `head`, optionally allowing one of `middle` before `tail`.
fn zodiac_optional_middle(chars: &[char], head: char, tail: char, middle: &[char]) -> Option<char> {
    for index in 0..chars.len() {
        if chars[index] != head {
            continue;
        }
        let mut next = index + 1;
        if next < chars.len() && middle.contains(&chars[next]) {
            next += 1;
        }
        if next < chars.len() && chars[next] == tail {
            if let Some(ch) = zodiac_at(chars, next + 1) {
                return Some(ch);
            }
        }
    }
    None
}

/// `v.parents` / `v.spouse` 的属相匹配（多模式，由严格到宽松）。
fn match_zodiac(
    chars: &[char],
    head: char,
    patterns: &[&[char]],
) -> Option<char> {
    if let Some(ch) = zodiac_optional_middle(chars, head, '屬', &['是', '命']) {
        return Some(ch);
    }
    for pattern in patterns {
        if let Some(ch) = zodiac_after(chars, pattern) {
            return Some(ch);
        }
    }
    None
}

/// `re.search(rf"[育生]([一二三四五六七八九十])子", text)`。
fn match_children_1(chars: &[char]) -> Option<i64> {
    if chars.len() < 3 {
        return None;
    }
    for index in 0..=(chars.len() - 3) {
        if (chars[index] == '育' || chars[index] == '生')
            && is_cn_digit(chars[index + 1])
            && chars[index + 2] == '子'
        {
            return chinese_num(chars[index + 1]);
        }
    }
    None
}

/// `re.search(rf"子息([一二三四五六七八九十])[個名]?", text)`。
fn match_children_2(chars: &[char]) -> Option<i64> {
    if chars.len() < 3 {
        return None;
    }
    for index in 0..=(chars.len() - 3) {
        if chars[index] == '子'
            && chars[index + 1] == '息'
            && is_cn_digit(chars[index + 2])
        {
            return chinese_num(chars[index + 2]);
        }
    }
    None
}

/// `re.search(rf"([{_BRANCH_CHARS}])時生人", text)`。
fn match_birth_hour(chars: &[char]) -> Option<char> {
    if chars.len() < 4 {
        return None;
    }
    for index in 0..=(chars.len() - 4) {
        if is_branch(chars[index])
            && chars[index + 1] == '時'
            && chars[index + 2] == '生'
            && chars[index + 3] == '人'
        {
            return Some(chars[index]);
        }
    }
    None
}

/// `re.search(rf"[一二三四五六七八九十]刻生", text)`。
fn match_birth_ke(chars: &[char]) -> Option<i64> {
    if chars.len() < 3 {
        return None;
    }
    for index in 0..=(chars.len() - 3) {
        if is_cn_digit(chars[index]) && chars[index + 1] == '刻' && chars[index + 2] == '生' {
            return chinese_num(chars[index]);
        }
    }
    None
}

/// `re.search(rf"壽[享元]?({_CN_AGE_PAT})歲", text)` 族：返回 `Some(valid_age)` 表示该模式
/// 命中了；`Some(None)` 表示命中但岁数不在 30..=130（Python 侧该模式作废，转下一模式）；
/// `None` 表示未命中。逐字对应 `_parse_longevity` 的 `re.search` + 值域判断次序。
fn first_age_match(chars: &[char], head: &[char]) -> Option<Option<i64>> {
    let head_len = head.len();
    if chars.len() < head_len + 3 {
        return None;
    }
    for start in 0..=(chars.len() - head_len - 3) {
        if chars[start..start + head_len] != *head {
            continue;
        }
        // 模式 1：`壽[享元]?` —— head 为「壽」时允许可选的 享/元
        let mut pos = start + head_len;
        if head_len == 1
            && head[0] == '壽'
            && pos < chars.len()
            && (chars[pos] == '享' || chars[pos] == '元')
        {
            pos += 1;
        }
        // `{2,3}` 贪婪：先试 3 位再退回 2 位。
        for len in [3usize, 2] {
            if pos + len >= chars.len() {
                continue;
            }
            let digits: Vec<char> = chars[pos..pos + len].to_vec();
            if digits.iter().all(|ch| is_cn_digit(*ch)) && chars[pos + len] == '歲' {
                let text: String = digits.into_iter().collect();
                let value = cn_to_int(&text)
                    .filter(|age| (30..=130).contains(age));
                return Some(value);
            }
        }
    }
    None
}

/// `_parse_longevity(text)`。
fn parse_longevity(text: &str) -> Option<i64> {
    let chars: Vec<char> = text.chars().collect();
    for head in [
        &['壽'][..],
        &['享', '壽'][..],
        &['壽', '到'][..],
        &['壽', '至'][..],
    ] {
        if let Some(valid) = first_age_match(&chars, head) {
            if let Some(age) = valid {
                return Some(age);
            }
        }
    }
    None
}

// ════════════════════════════════════════════════════════════════════
// `ChunZiShu._parse` → 解析结果
// ════════════════════════════════════════════════════════════════════

#[derive(Clone, Default)]
struct Parsed {
    parents: Map<String, Value>,
    spouse: Map<String, Value>,
    children: Map<String, Value>,
    career: Vec<String>,
    conflicts: Vec<String>,
    longevity: Option<i64>,
    flags: Vec<String>,
    confidence: f64,
}

fn parse_verse(text: &str) -> Parsed {
    let chars: Vec<char> = text.chars().collect();
    let mut parsed = 0i64;
    let total = 7i64;

    let mut result = Parsed::default();
    // 父親屬相
    if let Some(ch) = match_zodiac(&chars, '父', &[&['父', '親', '屬'], &['父', '屬']]) {
        result.parents.insert("father".into(), json!(ch.to_string()));
        parsed += 1;
    }
    // 母親屬相
    if let Some(ch) = match_zodiac(&chars, '母', &[&['母', '親', '屬'], &['母', '屬']]) {
        result.parents.insert("mother".into(), json!(ch.to_string()));
        parsed += 1;
    }
    if text.contains("先去父") {
        result.parents.insert("father_first".into(), json!(true));
    }
    if text.contains("母先") || text.contains("先去母") {
        result.parents.insert("mother_first".into(), json!(true));
    }

    // 妻宮屬相
    if let Some(ch) = zodiac_after(&chars, &['妻', '宮', '屬'])
        .or_else(|| zodiac_optional_middle(&chars, '妻', '屬', &['命']))
        .or_else(|| zodiac_after(&chars, &['配', '偶', '屬']))
    {
        result.spouse.insert("zodiac".into(), json!(ch.to_string()));
        parsed += 1;
    }
    if text.contains("側室") {
        result.spouse.insert("concubine".into(), json!(true));
    }
    if text.contains("再娶") {
        result.spouse.insert("remarriage".into(), json!(true));
    }

    // 子息數量
    if let Some(count) = match_children_1(&chars).or_else(|| match_children_2(&chars)) {
        result.children.insert("count".into(), json!(count));
        parsed += 1;
    }
    if text.contains("石皮") || text.contains("帶破") {
        result.children.insert("stone_skin".into(), json!(true));
    }

    // 壽元
    result.longevity = parse_longevity(text);
    if result.longevity.is_some() {
        parsed += 1;
    }

    // 出生時辰 / 刻數（计信心分）
    if match_birth_hour(&chars).is_some() {
        parsed += 1;
    }
    if match_birth_ke(&chars).is_some() {
        parsed += 1;
    }

    // 事業標記
    if ["折桂", "入泮", "封章", "及第", "功名"]
        .iter()
        .any(|kw| text.contains(kw))
    {
        result.career.push("文業/科舉".to_string());
    }
    if ["手藝", "工匠", "技藝"].iter().any(|kw| text.contains(kw)) {
        result.career.push("手藝".to_string());
    }

    // 刑沖標記
    if ["刑冲", "刑沖", "沖克"].iter().any(|kw| text.contains(kw)) {
        result.conflicts.push("刑沖".to_string());
    }
    if text.contains("破財") {
        result.conflicts.push("破財".to_string());
    }

    // 其他命理標記
    if text.contains("孤獨") {
        result.flags.push("孤獨".to_string());
    }
    if text.contains("再娶") {
        result.flags.push("再娶".to_string());
    }
    if ["折桂", "及第", "功名", "科舉", "入泮"]
        .iter()
        .any(|kw| text.contains(kw))
    {
        result.flags.push("科舉".to_string());
    }
    if ["手藝", "工匠"].iter().any(|kw| text.contains(kw)) {
        result.flags.push("手藝".to_string());
    }

    let capped = parsed.min(total);
    result.confidence = round2(capped as f64 / total as f64);
    result
}

/// Python `round(x, 2)`（此处除数 7，不存在 .xx5 的银行家舍入歧义）。
fn round2(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

// ════════════════════════════════════════════════════════════════════
// `display_safe` / `_verse_to_dict` / `explain`
// ════════════════════════════════════════════════════════════════════

/// `display_safe(value)`：递归把字符串（含字典键）过 `display_text`。
fn display_safe(value: &Value) -> Value {
    match value {
        Value::String(text) => json!(display_text(text)),
        Value::Array(items) => Value::Array(items.iter().map(display_safe).collect()),
        Value::Object(map) => {
            let mut out = Map::new();
            for (key, item) in map {
                out.insert(display_text(key), display_safe(item));
            }
            Value::Object(out)
        }
        other => other.clone(),
    }
}

/// `ChunZiShu.explain(code)`。
fn explain(code: &str) -> Value {
    let Some(item) = verse_at(code) else {
        return json!({ "error": format!("找不到代碼「{code}」") });
    };
    let chars: Vec<char> = item.verse.chars().collect();
    let parsed = parse_verse(&item.verse);
    json!({
        "code": item.code,
        "verse": item.verse,
        "father_zodiac": parsed.parents.get("father").cloned().unwrap_or(Value::Null),
        "mother_zodiac": parsed.parents.get("mother").cloned().unwrap_or(Value::Null),
        "spouse_zodiac": parsed.spouse.get("zodiac").cloned().unwrap_or(Value::Null),
        "children_count": parsed.children.get("count").cloned().unwrap_or(Value::Null),
        "birth_hour": match match_birth_hour(&chars) { Some(ch) => json!(ch.to_string()), None => Value::Null },
        "birth_ke": match match_birth_ke(&chars) { Some(ke) => json!(ke), None => Value::Null },
        "longevity": match parsed.longevity { Some(age) => json!(age), None => Value::Null },
        "flags": parsed.flags,
    })
}

/// `_verse_to_dict(czs, item)`：`item` 为 8 字段字典（raw 值）。
#[allow(clippy::too_many_arguments)]
fn verse_to_dict(
    code: &str,
    category: &str,
    star: &str,
    degree: i64,
    branch: &str,
    verse: &str,
    mansion28: &str,
    seven_governors: &str,
) -> Value {
    let code = code.trim();
    let explained = if code.is_empty() {
        json!({})
    } else {
        explain(code)
    };
    json!({
        "code": display_text(code),
        "rawCode": code,
        "category": display_text(category),
        "star": display_text(star),
        "degree": degree,
        "branch": display_text(branch),
        "mansion28": display_text(mansion28),
        "sevenGovernors": display_text(seven_governors),
        "verse": display_text(verse),
        "explain": display_safe(&explained),
    })
}

fn verse_value(item: &Verse) -> Value {
    verse_to_dict(
        &item.code,
        &item.category,
        &item.star,
        item.degree,
        &item.branch,
        &item.verse,
        &item.mansion28,
        &item.seven_governors,
    )
}

/// `_chart_verse_to_dict(czs, item)`：`mansion28 := category`、`seven_governors := star`。
fn chart_verse_value(item: &Verse) -> Value {
    verse_to_dict(
        &item.code,
        &item.category,
        &item.star,
        item.degree,
        &item.branch,
        &item.verse,
        &item.category,
        &item.star,
    )
}

// ════════════════════════════════════════════════════════════════════
// 查询（ChunZiShu 公开方法）
// ════════════════════════════════════════════════════════════════════

/// `search(keyword, limit)`：`verse` 字面子串匹配，保持 df 行序。
fn search(keyword: &str, limit: usize) -> Vec<&'static Verse> {
    let keyword = keyword.trim();
    if keyword.is_empty() {
        return Vec::new();
    }
    let normalized = display_text(keyword);
    table()
        .iter().zip(display_verses())
        .filter(|(_, shown)| shown.contains(&normalized))
        .map(|(item, _)| item)
        .take(limit)
        .collect()
}

/// `get_verses_by_mansion(name, limit)`：`category == name | mansion28 == name`。
fn verses_by_mansion(name: &str, limit: usize) -> Vec<&'static Verse> {
    let name = name.trim();
    if name.is_empty() {
        return Vec::new();
    }
    table()
        .iter()
        .filter(|item| item.category == name || item.mansion28 == name)
        .take(limit)
        .collect()
}

/// `search_by_tags(tags, limit)`：全部标签都须出现在 `verse`（AND）。
fn search_by_tags(tags: &[String], limit: usize) -> Vec<&'static Verse> {
    let tags: Vec<String> = tags
        .iter()
        .map(|tag| tag.trim())
        .filter(|tag| !tag.is_empty())
        .map(display_text)
        .collect();
    if tags.is_empty() {
        return Vec::new();
    }
    table()
        .iter().zip(display_verses())
        .filter(|(_, shown)| tags.iter().all(|tag| shown.contains(tag)))
        .map(|(item, _)| item)
        .take(limit)
        .collect()
}

/// `get_verses_by_hour(branch)` = `search("{branch}時生人", limit=len(df))`。
fn verses_by_hour(branch: &str) -> Vec<&'static Verse> {
    let branch = branch.trim();
    if branch.is_empty() || !BRANCHES.contains(&branch) {
        return Vec::new();
    }
    search(&format!("{branch}時生人"), table().len())
}

/// 性别排序：坤 →「女」在前；乾 →「女」在后（`pd.concat` 两段顺序）。
fn gender_order<'a>(rows: Vec<&'a Verse>, gender: &str) -> Vec<&'a Verse> {
    let (mut female, mut other): (Vec<&Verse>, Vec<&Verse>) = (Vec::new(), Vec::new());
    for item in rows {
        if item.category == "女" {
            female.push(item);
        } else {
            other.push(item);
        }
    }
    if gender == "坤" {
        female.extend(other);
        female
    } else {
        other.extend(female);
        other
    }
}

/// `get_hour_codes(gender, hour_branch, ke)`。
fn hour_codes(gender: &str, hour_branch: &str, ke: Option<i64>) -> Vec<String> {
    let branch = extract_branch(hour_branch);
    if branch.is_empty() || !BRANCHES.contains(&branch.as_str()) {
        return Vec::new();
    }
    let pattern = format!("{branch}時生人");
    let rows: Vec<&Verse> = table()
        .iter()
        .filter(|item| item.verse.contains(&pattern))
        .collect();
    if rows.is_empty() {
        return Vec::new();
    }
    let codes: Vec<String> = gender_order(rows, gender)
        .iter()
        .map(|item| item.code.clone())
        .collect();
    if let Some(ke) = ke {
        if let Some(ke_cn) = int_to_cn(ke) {
            let ke_pattern = format!("{ke_cn}刻生");
            let ke_codes: Vec<&str> = table()
                .iter()
                .filter(|item| item.verse.contains(&ke_pattern))
                .map(|item| item.code.as_str())
                .collect();
            let intersection: Vec<String> = codes
                .iter()
                .filter(|code| ke_codes.contains(&code.as_str()))
                .cloned()
                .collect();
            if !intersection.is_empty() {
                return intersection;
            }
        }
    }
    codes
}

/// `get_month_day_codes(gender, month, day)`。
fn month_day_codes(gender: &str, month: i64, day: i64) -> Vec<String> {
    let month_cn = if (1..=12).contains(&month) {
        MONTH_CN[(month - 1) as usize]
    } else {
        ""
    };
    let day_cn = build_day_cn(day);
    if month_cn.is_empty() || day_cn.is_empty() {
        return Vec::new();
    }
    let month_pat = format!("{month_cn}月");
    let rows: Vec<&Verse> = table()
        .iter()
        .filter(|item| item.verse.contains(&month_pat) && item.verse.contains(&day_cn))
        .collect();
    if rows.is_empty() {
        return Vec::new();
    }
    gender_order(rows, gender)
        .iter()
        .map(|item| item.code.clone())
        .collect()
}

// ════════════════════════════════════════════════════════════════════
// `ChunZiChart._analyze`
// ════════════════════════════════════════════════════════════════════

/// 解析结果 → `analysis`（raw 文本，未 display）。
fn analyze(gender: &str, verses: &[&'static Verse]) -> Value {
    let parsed: Vec<(Parsed, &'static Verse)> = verses
        .iter()
        .map(|item| (parse_verse(&item.verse), *item))
        .collect();
    let ordered: Vec<&(Parsed, &'static Verse)> = if gender == "坤" {
        let mut list: Vec<&(Parsed, &'static Verse)> =
            parsed.iter().filter(|(_, item)| item.category == "女").collect();
        list.extend(parsed.iter().filter(|(_, item)| item.category != "女"));
        list
    } else {
        parsed.iter().collect()
    };

    let mut parents = Map::new();
    let mut spouse = Map::new();
    let mut children = Map::new();
    let mut career: Vec<String> = Vec::new();
    let mut conflicts: Vec<String> = Vec::new();
    let mut flags: Vec<String> = Vec::new();
    let mut verse_rows: Vec<Value> = Vec::new();
    let mut longevity: Option<i64> = None;

    for (parsed_item, item) in ordered {
        verse_rows.push(json!({
            "code": item.code,
            "text": item.verse,
            "confidence": parsed_item.confidence,
        }));
        for (target, source) in [
            (&mut parents, &parsed_item.parents),
            (&mut spouse, &parsed_item.spouse),
            (&mut children, &parsed_item.children),
        ] {
            for (key, value) in source {
                if !target.contains_key(key) {
                    target.insert(key.clone(), value.clone());
                }
            }
        }
        career.extend(parsed_item.career.iter().cloned());
        conflicts.extend(parsed_item.conflicts.iter().cloned());
        flags.extend(parsed_item.flags.iter().cloned());
        if longevity.is_none() {
            if let Some(age) = parsed_item.longevity {
                longevity = Some(age);
            }
        }
    }

    json!({
        "parents": parents,
        "spouse": spouse,
        "children": children,
        "career": dedupe(career),
        "conflicts": dedupe(conflicts),
        "flags": dedupe(flags),
        "verses": verse_rows,
        "longevity": match longevity { Some(age) => json!(age), None => Value::Null },
    })
}

/// `list(dict.fromkeys(items))`。
fn dedupe(items: Vec<String>) -> Vec<String> {
    let mut seen: Vec<String> = Vec::new();
    for item in items {
        if !seen.contains(&item) {
            seen.push(item);
        }
    }
    seen
}

// ════════════════════════════════════════════════════════════════════
// sections（webchunzisrv.py `_build_sections`）
// ════════════════════════════════════════════════════════════════════

fn text_of(value: Option<&Value>) -> String {
    clean_text(value, "")
}

fn value_i64(value: Option<&Value>, default: i64) -> i64 {
    match value {
        None | Some(Value::Null) => default,
        Some(Value::Bool(flag)) => {
            if *flag {
                1
            } else {
                0
            }
        }
        Some(Value::Number(number)) => number
            .as_i64()
            .or_else(|| number.as_f64().map(|item| item as i64))
            .unwrap_or(default),
        Some(Value::String(text)) => text.trim().parse::<i64>().unwrap_or(default),
        _ => default,
    }
}

/// `_rows_for_verses(verses, limit)`。
fn rows_for_verses(verses: &[Value], limit: usize) -> Vec<Value> {
    verses
        .iter()
        .take(limit)
        .map(|item| {
            let degree = item.get("degree").and_then(Value::as_i64).unwrap_or(0);
            let head_parts = [
                text_of(item.get("category")),
                text_of(item.get("star")),
                if degree != 0 {
                    format!("{degree}度")
                } else {
                    String::new()
                },
                text_of(item.get("branch")),
            ];
            let head = head_parts
                .iter()
                .map(|part| part.trim().to_string())
                .filter(|part| !part.is_empty())
                .collect::<Vec<_>>()
                .join(" · ");
            let verse = text_of(item.get("verse"));
            row(
                &text_of(item.get("code")),
                &Value::String(format!("{head}｜{verse}")),
            )
        })
        .collect()
}

/// `_build_sections(pan)`。
fn build_sections(pan: &Value) -> Value {
    let chunzi = pan.get("chunzi").cloned().unwrap_or_else(|| json!({}));
    let analysis = chunzi
        .get("analysis")
        .cloned()
        .unwrap_or_else(|| json!({}));
    let empty = json!({});
    let parents = analysis.get("parents").cloned().unwrap_or_else(|| empty.clone());
    let spouse = analysis.get("spouse").cloned().unwrap_or_else(|| empty.clone());
    let children = analysis.get("children").cloned().unwrap_or_else(|| empty.clone());
    let search = chunzi.get("search").cloned().unwrap_or_else(|| json!({}));
    let lookup = search.get("lookup").cloned().unwrap_or_else(|| json!({}));
    let lookup_results = search
        .get("lookupResults")
        .cloned()
        .unwrap_or_else(|| json!({}));
    let keyword = search.get("keyword").cloned().unwrap_or_else(|| json!({}));
    let tags = search.get("tags").cloned().unwrap_or_else(|| json!({}));
    let mansion = search.get("mansion").cloned().unwrap_or_else(|| json!({}));
    let hour = search.get("hour").cloned().unwrap_or_else(|| json!({}));
    let limit = value_i64(chunzi.get("resultLimit"), 20).clamp(5, 50) as usize;

    let mut sections: Vec<Value> = Vec::new();

    sections.push(json!({
        "title": "起盘",
        "rows": [
            row("起盘时间", &json!(format!("{} {}", crate::mancy_reference_api::display_value(&pan["dateStr"]), crate::mancy_reference_api::display_value(&pan["timeStr"])).trim())),
            row("性别", &pan.get("gender").cloned().unwrap_or(Value::Null)),
            row("时区", &pan.get("timezoneText").cloned().unwrap_or(Value::Null)),
            row("刻法", &chunzi.get("keModeLabel").cloned().unwrap_or(Value::Null)),
            row("刻", &chunzi.get("keValueLabel").cloned().unwrap_or(Value::Null)),
            row("月日匹配", &chunzi.get("lunarModeLabel").cloned().unwrap_or(Value::Null)),
            row("农历月日", &chunzi.get("lunarText").cloned().unwrap_or(Value::Null)),
            row("显示数量", &json!(format!("{limit}条"))),
        ],
    }));

    let mut pillar_rows: Vec<Value> = Vec::new();
    let default_pillars: Vec<Value> = Vec::new();
    let pillars = chunzi
        .get("pillars")
        .and_then(Value::as_array)
        .unwrap_or(&default_pillars);
    for item in pillars {
        pillar_rows.push(row(
            &text_of(item.get("label")),
            &item.get("ganzhi").cloned().unwrap_or(Value::Null),
        ));
    }
    sections.push(json!({ "title": "四柱", "rows": pillar_rows }));

    let default_codes: Vec<Value> = Vec::new();
    let hour_code_len = chunzi
        .get("hourCodes")
        .and_then(Value::as_array)
        .unwrap_or(&default_codes)
        .len();
    let month_day_len = chunzi
        .get("monthDayCodes")
        .and_then(Value::as_array)
        .unwrap_or(&default_codes)
        .len();
    sections.push(json!({
        "title": "代码来源",
        "rows": [
            row("时辰候选", &json!(hour_code_len)),
            row("月日候选", &json!(month_day_len)),
            row("起盘代码", &chunzi.get("codes").cloned().unwrap_or(Value::Null)),
            row("条文库", &chunzi.get("verseCount").cloned().unwrap_or(Value::Null)),
        ],
    }));

    sections.push(json!({
        "title": "结构解析",
        "rows": [
            row("父母", &json!({
                "父属": parents.get("father").cloned().unwrap_or(Value::Null),
                "母属": parents.get("mother").cloned().unwrap_or(Value::Null),
                "父先亡": parents.get("father_first").cloned().unwrap_or(Value::Null),
                "母先亡": parents.get("mother_first").cloned().unwrap_or(Value::Null),
            })),
            row("妻宫", &json!({
                "属相": spouse.get("zodiac").cloned().unwrap_or(Value::Null),
                "侧室": spouse.get("concubine").cloned().unwrap_or(Value::Null),
                "再娶": spouse.get("remarriage").cloned().unwrap_or(Value::Null),
            })),
            row("子息", &json!({
                "数量": children.get("count").cloned().unwrap_or(Value::Null),
                "带石皮": children.get("stone_skin").cloned().unwrap_or(Value::Null),
            })),
            row("事业", &analysis.get("career").cloned().unwrap_or(Value::Null)),
            row("刑冲", &analysis.get("conflicts").cloned().unwrap_or(Value::Null)),
            row("寿元", &analysis.get("longevity").cloned().unwrap_or(Value::Null)),
            row("特记", &analysis.get("flags").cloned().unwrap_or(Value::Null)),
        ],
    }));

    let default_verses: Vec<Value> = Vec::new();
    let verses = chunzi
        .get("verses")
        .and_then(Value::as_array)
        .unwrap_or(&default_verses);
    sections.push(json!({
        "title": "候选条文",
        "rows": rows_for_verses(verses, limit),
    }));

    let truthy = |value: &Value| -> bool {
        match value {
            Value::Null => false,
            Value::Bool(flag) => *flag,
            Value::String(text) => !text.trim().is_empty(),
            Value::Array(items) => !items.is_empty(),
            Value::Object(map) => !map.is_empty(),
            Value::Number(_) => true,
        }
    };

    if truthy(&lookup) {
        sections.push(json!({
            "title": "代码查询",
            "rows": rows_for_verses(std::slice::from_ref(&lookup), 1),
        }));
    }
    if truthy(lookup_results.get("codes").unwrap_or(&Value::Null)) {
        let default_results: Vec<Value> = Vec::new();
        let results = lookup_results
            .get("results")
            .and_then(Value::as_array)
            .unwrap_or(&default_results);
        let mut rows = vec![
            row("代码", lookup_results.get("codes").unwrap_or(&Value::Null)),
            row("命中数", lookup_results.get("count").unwrap_or(&Value::Null)),
        ];
        rows.extend(rows_for_verses(results, limit));
        sections.push(json!({ "title": "批量代码查询", "rows": rows }));
    }
    if truthy(keyword.get("keyword").unwrap_or(&Value::Null)) {
        let default_results: Vec<Value> = Vec::new();
        let results = keyword
            .get("results")
            .and_then(Value::as_array)
            .unwrap_or(&default_results);
        let mut rows = vec![
            row("关键词", keyword.get("keyword").unwrap_or(&Value::Null)),
            row("命中数", keyword.get("count").unwrap_or(&Value::Null)),
        ];
        rows.extend(rows_for_verses(results, limit));
        sections.push(json!({ "title": "关键词检索", "rows": rows }));
    }
    if truthy(tags.get("tags").unwrap_or(&Value::Null)) {
        let default_results: Vec<Value> = Vec::new();
        let results = tags
            .get("results")
            .and_then(Value::as_array)
            .unwrap_or(&default_results);
        let mut rows = vec![
            row("标签", tags.get("tags").unwrap_or(&Value::Null)),
            row("命中数", tags.get("count").unwrap_or(&Value::Null)),
        ];
        rows.extend(rows_for_verses(results, limit));
        sections.push(json!({ "title": "多标签检索", "rows": rows }));
    }
    if truthy(mansion.get("mansion").unwrap_or(&Value::Null)) {
        let default_results: Vec<Value> = Vec::new();
        let results = mansion
            .get("results")
            .and_then(Value::as_array)
            .unwrap_or(&default_results);
        let mut rows = vec![
            row("宿名", mansion.get("mansion").unwrap_or(&Value::Null)),
            row("命中数", mansion.get("count").unwrap_or(&Value::Null)),
        ];
        rows.extend(rows_for_verses(results, limit));
        sections.push(json!({ "title": "宿名检索", "rows": rows }));
    }
    if truthy(hour.get("branch").unwrap_or(&Value::Null)) {
        let default_results: Vec<Value> = Vec::new();
        let results = hour
            .get("results")
            .and_then(Value::as_array)
            .unwrap_or(&default_results);
        let mut rows = vec![
            row(
                "时辰",
                &json!(format!("{}时", text_of(hour.get("branch")))),
            ),
            row("命中数", hour.get("count").unwrap_or(&Value::Null)),
        ];
        rows.extend(rows_for_verses(results, limit));
        sections.push(json!({ "title": "时辰检索", "rows": rows }));
    }

    Value::Array(sections)
}

// ════════════════════════════════════════════════════════════════════
// 端点
// ════════════════════════════════════════════════════════════════════

/// `_solar_to_lunar_md(dt)`：公历日 → 农历 (月序 1..12, 日 1..30)，闰月按本月序。
fn solar_to_lunar_md(year: i64, month: i64, day: i64) -> Option<(i64, i64)> {
    let cal = xuanyu_bazi::kin_civil_calendar::compute_calendar(&json!({
        "date": format!("{year:04}-{month:02}-{day:02}"),
        "time": "12:00:00",
        "zone": "+08:00",
        "timeAlg": 0,
        "after23NewDay": 0,
        "lateZiHourUseNextDay": 0,
    }))
    .ok()?;
    let lunar_month = cal["nongli"]["monthNum"].as_i64()?;
    let lunar_day = cal["nongli"]["dayNum"].as_i64()?;
    if (1..=12).contains(&lunar_month) && (1..=30).contains(&lunar_day) {
        Some((lunar_month, lunar_day))
    } else {
        None
    }
}

/// 参数取值：`clean_text(data.get(first) or data.get(second), default)`。
fn param_or(v: &Validated, first: &str, second: &str) -> Option<Value> {
    let pick = |key: &str| -> Option<Value> {
        match v.options.get(key).or_else(|| v.params.get(key)) {
            None | Some(Value::Null) => None,
            Some(Value::String(text)) if text.trim().is_empty() => None,
            Some(value) => Some(value.clone()),
        }
    };
    pick(first).or_else(|| pick(second))
}

/// `chunzi` 端点。
pub fn pan(v: &Validated) -> Result<Value, ContractError> {
    let date = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let time = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let (year, month, day, hour, minute, _second) =
        split_datetime(date, time).ok_or(ContractError::InvalidInput)?;
    let zone_text = v.params.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let timezone_value = timezone_to_float(zone_text);

    let gender_text = match v.options.get("chunziSex").and_then(Value::as_str) {
        Some("female") => "女",
        Some("male") => "男",
        _ => gender_cn_java(v, "男"),
    };
    let gender = if gender_text == "男" { "乾" } else { "坤" };

    let (year_gz, month_gz, day_gz, hour_gz) =
        authoritative_pillars(v, year, month, day, hour, minute)?;
    let pillars = json!([
        {"key": "year", "label": "年柱", "ganzhi": display_text(&year_gz)},
        {"key": "month", "label": "月柱", "ganzhi": display_text(&month_gz)},
        {"key": "day", "label": "日柱", "ganzhi": display_text(&day_gz)},
        {"key": "hour", "label": "时柱", "ganzhi": display_text(&hour_gz)},
    ]);
    let bazi = [
        display_text(&year_gz),
        display_text(&month_gz),
        display_text(&day_gz),
        display_text(&hour_gz),
    ]
    .join(" ");

    // A branch spans two hours: odd hours are its first half, even hours its second.
    let elapsed_minutes = if hour == 23 || hour % 2 == 1 { minute } else { 60 + minute };
    let auto_ke = (elapsed_minutes / 12 + 1).clamp(1, 10);
    let ke_mode = {
        let text = match param_or(v, "chunziKeMode", "keMode") {
            Some(value) => clean_text(Some(&value), "auto"),
            None => "auto".to_string(),
        };
        if ["auto", "manual", "none"].contains(&text.as_str()) {
            text
        } else {
            "auto".to_string()
        }
    };
    let manual_ke = value_i64(
        param_or(v, "chunziKe", "ke").as_ref(),
        auto_ke,
    )
    .clamp(1, 10);
    let selected_ke: Option<i64> = if ke_mode == "none" {
        None
    } else if ke_mode == "manual" {
        Some(manual_ke)
    } else {
        Some(auto_ke)
    };
    let result_limit = value_i64(
        param_or(v, "chunziResultLimit", "resultLimit").as_ref(),
        20,
    )
    .clamp(5, 50);

    let lunar_mode = {
        let text = match param_or(v, "chunziLunarMode", "lunarMode") {
            Some(value) => clean_text(Some(&value), "auto"),
            None => "auto".to_string(),
        };
        if ["auto", "manual", "none"].contains(&text.as_str()) {
            text
        } else {
            "auto".to_string()
        }
    };
    let mut lunar_month: Option<i64> = None;
    let mut lunar_day: Option<i64> = None;
    if lunar_mode != "none" {
        let auto_md = if lunar_mode == "auto" {
            solar_to_lunar_md(year, month, day)
        } else {
            None
        };
        match auto_md {
            Some((lm, ld)) => {
                lunar_month = Some(lm);
                lunar_day = Some(ld);
            }
            None => {
                lunar_month = Some(
                    value_i64(param_or(v, "chunziLunarMonth", "lunarMonth").as_ref(), month)
                        .clamp(1, 12),
                );
                lunar_day = Some(
                    value_i64(param_or(v, "chunziLunarDay", "lunarDay").as_ref(), day.min(30))
                        .clamp(1, 30),
                );
            }
        }
    }

    let hour_branch = extract_branch(&hour_gz);
    let hour_code_list = hour_codes(gender, &hour_gz, selected_ke);
    let month_day_code_list = match (lunar_month, lunar_day) {
        (Some(lm), Some(ld)) => month_day_codes(gender, lm, ld),
        _ => Vec::new(),
    };
    let mut merged: Vec<String> = Vec::new();
    for code in hour_code_list.iter().chain(month_day_code_list.iter()) {
        if !merged.contains(code) {
            merged.push(code.clone());
        }
    }
    let verse_rows: Vec<&'static Verse> = merged.iter().filter_map(|code| verse_at(code)).collect();
    let verses: Vec<Value> = verse_rows.iter().map(|item| chart_verse_value(item)).collect();
    let analysis = analyze(gender, &verse_rows);

    // ── 检索 ──
    let lookup_code = clean_text(
        param_or(v, "chunziLookupCode", "lookupCode").as_ref(),
        "",
    );
    let keyword = clean_text(param_or(v, "chunziKeyword", "keyword").as_ref(), "");
    let tag_text = clean_text(param_or(v, "chunziTags", "tags").as_ref(), "");
    let tag_list: Vec<String> = tag_text
        .replace('，', ",")
        .split(',')
        .map(|item| item.trim().to_string())
        .filter(|item| !item.is_empty())
        .collect();
    let mansion_raw = clean_text(param_or(v, "chunziMansion", "mansion").as_ref(), "");
    let mansion_name = {
        let mapped: String = mansion_raw
            .chars()
            .map(|ch| {
                MANSION_ALIASES
                    .iter()
                    .find(|(from, _)| *from == ch)
                    .map(|(_, to)| *to)
                    .unwrap_or(ch)
            })
            .collect();
        if MANSIONS_28.contains(&mapped.as_str()) {
            mapped
        } else {
            "室".to_string()
        }
    };
    let hour_branch_param = {
        let text = clean_text(param_or(v, "chunziHourBranch", "hourBranch").as_ref(), "");
        if BRANCHES.contains(&text.as_str()) {
            text
        } else {
            hour_branch.clone()
        }
    };

    let mut search = Map::new();
    let lookup_codes: Vec<String> = lookup_code
        .split(|ch: char| ch.is_whitespace() || ",，、;；".contains(ch))
        .map(|item| item.trim().to_string())
        .filter(|item| !item.is_empty())
        .collect();
    if !lookup_codes.is_empty() {
        let first = &lookup_codes[0];
        match lookup_verse(first) {
            Some(item) => {
                search.insert("lookup".into(), verse_value(item));
            }
            None => {
                search.insert(
                    "lookup".into(),
                    json!({"code": display_text(first), "verse": "未找到此代码"}),
                );
            }
        }
        if lookup_codes.len() > 1 {
            let batch: Vec<Value> = lookup_codes
                .iter()
                .map(|code| match lookup_verse(code) {
                    Some(item) => verse_value(item),
                    None => json!({
                        "code": code,
                        "verse": format!("⚠️  無此代碼：「{code}」"),
                        "category": "", "star": "", "degree": 0, "branch": "",
                        "mansion28": "", "seven_governors": "",
                    }),
                })
                .collect();
            let count = batch
                .iter()
                .filter(|item| {
                    let verse = item.get("verse").and_then(Value::as_str).unwrap_or("");
                    !verse.is_empty() && !display_text(verse).contains("无此代码")
                })
                .count();
            search.insert(
                "lookupResults".into(),
                json!({
                    "codes": lookup_codes.iter().map(|code| display_text(code)).collect::<Vec<_>>(),
                    "count": count,
                    "results": batch,
                }),
            );
        }
    }
    if !keyword.is_empty() {
        let items: Vec<Value> = self::search(&keyword, result_limit as usize)
            .iter()
            .map(|item| verse_value(item))
            .collect();
        search.insert(
            "keyword".into(),
            json!({
                "keyword": display_text(&keyword),
                "count": items.len(),
                "results": items,
            }),
        );
    }
    if !tag_list.is_empty() {
        let items: Vec<Value> = search_by_tags(&tag_list, result_limit as usize)
            .iter()
            .map(|item| verse_value(item))
            .collect();
        search.insert(
            "tags".into(),
            json!({
                "tags": tag_list.iter().map(|tag| display_text(tag)).collect::<Vec<_>>(),
                "count": items.len(),
                "results": items,
            }),
        );
    }
    if !mansion_name.is_empty() {
        let items: Vec<Value> = verses_by_mansion(&mansion_name, result_limit as usize)
            .iter()
            .map(|item| verse_value(item))
            .collect();
        search.insert(
            "mansion".into(),
            json!({
                "mansion": display_text(&mansion_name),
                "count": items.len(),
                "results": items,
            }),
        );
    }
    if !hour_branch_param.is_empty() {
        let items: Vec<Value> = verses_by_hour(&hour_branch_param)
            .iter()
            .take(result_limit as usize)
            .map(|item| verse_value(item))
            .collect();
        search.insert(
            "hour".into(),
            json!({
                "branch": display_text(&hour_branch_param),
                "count": items.len(),
                "results": items,
            }),
        );
    }

    let ke_mode_label = match ke_mode.as_str() {
        "manual" => "手动指定",
        "none" => "不取刻数",
        _ => "自动换算",
    };
    let lunar_mode_label = match lunar_mode.as_str() {
        "manual" => "手动月日",
        "none" => "关闭",
        _ => "随当前日期",
    };
    let ke_value_label = match selected_ke {
        Some(ke) => format!("{ke}刻"),
        None => "不取".to_string(),
    };
    let lunar_text = match (lunar_month, lunar_day) {
        (Some(lm), Some(ld)) => format!("{lm}月{ld}日"),
        _ => "不取".to_string(),
    };

    let raw = json!({
        "gender": gender,
        "bazi": bazi,
        "ke": match selected_ke { Some(ke) => json!(ke), None => Value::Null },
        "codes": merged,
        "analysis": analysis.clone(),
    });

    let chunzi = json!({
        "genderCode": gender,
        "genderLabel": if gender == "乾" { "乾造" } else { "坤造" },
        "pillars": pillars,
        "bazi": bazi,
        "keMode": ke_mode,
        "keModeLabel": ke_mode_label,
        "keValue": match selected_ke { Some(ke) => json!(ke), None => Value::Null },
        "keValueLabel": ke_value_label,
        "autoKe": auto_ke,
        "lunarMode": lunar_mode,
        "lunarModeLabel": lunar_mode_label,
        "lunarMonth": match lunar_month { Some(value) => json!(value), None => Value::Null },
        "lunarDay": match lunar_day { Some(value) => json!(value), None => Value::Null },
        "lunarText": lunar_text,
        "resultLimit": result_limit,
        "codes": merged.iter().map(|code| display_text(code)).collect::<Vec<_>>(),
        "hourCodes": hour_code_list.iter().map(|code| display_text(code)).collect::<Vec<_>>(),
        "monthDayCodes": month_day_code_list.iter().map(|code| display_text(code)).collect::<Vec<_>>(),
        "verses": verses,
        "analysis": display_safe(&analysis),
        "search": Value::Object(search),
        "verseCount": table().len(),
        "raw": json_safe(raw),
    });

    let mut pan = Map::new();
    pan.insert("source".into(), json!("kinastro"));
    pan.insert("engine".into(), json!("kinastro-chunzi"));
    pan.insert("technique".into(), json!("chunzi"));
    pan.insert("title".into(), json!("蠢子数"));
    pan.insert("dateStr".into(), json!(date));
    pan.insert("timeStr".into(), json!(time));
    pan.insert("gender".into(), json!(gender_text));
    pan.insert("timezone".into(), json!(timezone_value));
    pan.insert("timezoneText".into(), json!(utc_label(timezone_value)));
    pan.insert("chunzi".into(), chunzi);
    pan.insert(
        "classics".into(),
        kinastro_source_sections(
            "蠢子数",
            "接入 kinastro 的蠢子数纏度资料库，以二十八宿、七政四余、度数和地支组成代码，按时辰、刻数、农历月日与关键词检索候选条文。",
        ),
    );
    let ke_options: Vec<Value> = (1..=10)
        .map(|item| json!({"value": item.to_string(), "label": format!("{item}刻")}))
        .collect();
    let mansion_options: Vec<Value> = MANSIONS_28
        .iter()
        .map(|item| json!({"value": item, "label": item}))
        .collect();
    let hour_branches: Vec<Value> = BRANCHES
        .iter()
        .map(|item| json!({"value": item, "label": item}))
        .collect();
    let limit_options: Vec<Value> = [10i64, 20, 30, 50]
        .iter()
        .map(|item| json!({"value": item, "label": format!("{item}条")}))
        .collect();
    pan.insert(
        "capabilities".into(),
        json!({
            "inputs": ["date", "time", "timezone", "gender", "keMode", "ke", "lunarMode", "lunarMonth", "lunarDay", "lookupCode", "keyword", "tags", "mansion", "hourBranch", "resultLimit"],
            "outputs": ["fourPillars", "hourCandidates", "monthDayCandidates", "verseLookup", "batchLookup", "keywordSearch", "tagSearch", "mansionSearch", "parsedFamilySpouseChildren"],
            "keOptions": ke_options,
            "mansionOptions": mansion_options,
            "hourBranches": hour_branches,
            "resultLimitOptions": limit_options,
        }),
    );

    let mut pan = Value::Object(pan);
    crate::mancy_reference_api::apply_display_input(&mut pan, v);
    let sections = build_sections(&pan);
    pan["sections"] = sections;
    crate::shusuan_kinastro::annotate_day_boundary(&mut pan, v);
    pan["snapshot"] = json!(build_snapshot(&pan));
    Ok(pan)
}

#[cfg(test)]
mod tests {
    #[test]
    fn spouse_and_parent_optional_words_follow_the_source_patterns() {
        let parsed = super::parse_verse("父是屬羊，母命屬牛，妻是屬馬");
        assert_eq!(parsed.parents["father"], "羊");
        assert_eq!(parsed.parents["mother"], "牛");
        assert!(parsed.spouse.get("zodiac").is_none());

        for text in ["妻屬羊", "妻命屬羊", "妻是屬牛，妻命屬羊"] {
            assert_eq!(super::parse_verse(text).spouse["zodiac"], "羊", "{text}");
        }
        assert_eq!(super::parse_verse("妻命屬羊，妻宮屬牛").spouse["zodiac"], "牛");
    }

    #[test]
    fn chunzi_golden() {
        crate::goldens::assert_kind("chunzi");
    }
}
