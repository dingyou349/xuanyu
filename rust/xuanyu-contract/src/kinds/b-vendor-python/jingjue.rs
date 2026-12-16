//! jingjue（荊訣）BFF 契约：`astropy/websrv/webjingjuesrv.py` 逐函数移植。
//!
//! 2026-10-23 自 `crate::kin_python` 按技法切出（B 类一技法一文件，落地记录见
//! `docs/parity/2026-10-23-b-split-landed.md`）。共享件 MT19937 `PyRandom` 仍留在
//! `crate::kin_python`；本文件只含 jingjue 的移植代码与数据表。
//! 数据表（GUA_DICT / GUA_KEYWORDS / JINGJUE_README）随实现一并搬入本文件。

use xuanyu_core::cast_random::{seed_display_text, CastRng};
use crate::{ContractError, Validated};
use serde_json::{json, Map, Value};

// ══════════════════════════════════════════════════════════════════════════
// jingjue（荊訣）：`astropy/websrv/webjingjuesrv.py` 逐函数移植
//   `_cast`(:191-244) / `_verdict`(:143-158) / `_spirit_note`(:161-170) /
//   `_gua_table`(:173-188) / `_source_sections`(:247-284) /
//   `_build_sections`(:287-323) / `_build_snapshot`(:326-333) / `pan`(:342-380)
// 数据：`vendor/jingjue/gua_dict.py`（16 卦，插入序）+ `vendor/jingjue/README.md`（全文）
// ══════════════════════════════════════════════════════════════════════════

const JJ_POSITION_LABELS: [&str; 3] = ["上分", "中分", "下分"];
const JJ_METHOD: &str = "三十算分三";
/// 旧核心 `pan`：`seed = max(0, min(999999999, seed))`。
const JJ_SEED_MAX: i64 = 999_999_999;

fn jj_remainder_label(rem: i64) -> String {
    match rem {
        1 => "一".to_string(),
        2 => "二".to_string(),
        3 => "三".to_string(),
        4 => "四".to_string(),
        other => other.to_string(),
    }
}

/// `_verdict(text)`：末句显式定谳优先（`[大小]?[吉凶]` 后仅 `。．` 空白才采信），否则全文双扫。
fn jj_verdict(text: &str) -> String {
    let t = text.trim();
    let trimmed = t.trim_end_matches(|c: char| c == '。' || c == '．' || c.is_whitespace());
    let chars: Vec<char> = trimmed.chars().collect();
    if let Some(&last) = chars.last() {
        if last == '吉' || last == '凶' {
            if chars.len() >= 2 {
                let prev = chars[chars.len() - 2];
                if prev == '大' || prev == '小' {
                    return format!("{prev}{last}");
                }
            }
            return last.to_string();
        }
    }
    let has_ji = t.contains('吉');
    let has_xiong = t.contains('凶');
    if has_ji && has_xiong {
        "吉凶并见".to_string()
    } else if has_ji {
        "吉".to_string()
    } else if has_xiong {
        "凶".to_string()
    } else {
        "未明".to_string()
    }
}

/// `_spirit_note(text)`：取含「祟」的整句（以。断句），无则 `—`。
fn jj_spirit_note(text: &str) -> String {
    let trim_chars = |c: char| c == '，' || c == '；' || c == ';' || c == ' ';
    if !text.contains('祟') {
        return "—".to_string();
    }
    let sentences: Vec<&str> = text
        .split('。')
        .filter(|seg| seg.contains('祟'))
        .map(|seg| seg.trim_matches(trim_chars))
        .collect();
    if sentences.is_empty() {
        return "—".to_string();
    }
    sentences
        .join("。")
        .trim_matches(|c: char| c == '。' || c == '，' || c == '；' || c == ';' || c == ' ')
        .to_string()
}

/// `text.split("。", 1)[0]`。
fn jj_first_sentence(text: &str) -> &str {
    match text.find('。') {
        Some(idx) => &text[..idx],
        None => text,
    }
}

fn jj_gua_meta(name: &str) -> (String, String) {
    for (key, keyword, english) in GUA_KEYWORDS {
        if key == name {
            return (keyword.to_string(), english.to_string());
        }
    }
    (String::new(), String::new())
}

fn jj_gua_entry(key: &str, name: &str, text: &str) -> Value {
    let (keyword, english) = jj_gua_meta(name);
    let keyword = if keyword.is_empty() {
        jj_first_sentence(text).to_string()
    } else {
        keyword
    };
    json!({
        "key": key,
        "name": name,
        "verdict": jj_verdict(text),
        "spirit": jj_spirit_note(text),
        "keyword": keyword,
        "english": english,
        "text": text,
        "summary": jj_first_sentence(text),
    })
}

/// `_gua_table()`：按 `gua_dict` 插入序产出 16 行。
fn jj_gua_table() -> Vec<Value> {
    GUA_DICT
        .iter()
        .map(|(key, name, text)| jj_gua_entry(key, name, text))
        .collect()
}

/// `_cast(seed)`：三十算分三（`random.seed` + 三次 `sample(...,1)`，含两处非法域重抽）。
fn jj_cast(seed: &Value, mut rng: CastRng) -> Result<Value, ContractError> {
    let stalks_first: i64 = 30;
    let divider = rng.sample_one(10, stalks_first);
    let mut top_count = divider - 10;
    if top_count < 1 {
        top_count = rng.sample_one(1, 20);
    }
    let remainder_pool = stalks_first - top_count;
    let mut lower_cut = rng.sample_one(1, 17);
    if remainder_pool - lower_cut < 1 {
        let upper = if remainder_pool > 2 { remainder_pool } else { 2 };
        lower_cut = rng.sample_one(1, upper);
    }
    let middle_count = remainder_pool - lower_cut;
    let bottom_count = lower_cut;
    let counts = [top_count, middle_count, bottom_count];
    let remainders: Vec<i64> = counts
        .iter()
        .map(|c| if c % 4 == 0 { 4 } else { c % 4 })
        .collect();
    let key: String = remainders.iter().map(|r| r.to_string()).collect();
    let entry = GUA_DICT
        .iter()
        .find(|(k, _, _)| *k == key)
        .ok_or_else(|| ContractError::Engine(format!("jingjue gua not found: {key}")))?;
    let (name, text) = (entry.1, entry.2);
    let (keyword, english) = jj_gua_meta(name);
    let keyword = if keyword.is_empty() {
        jj_first_sentence(text).to_string()
    } else {
        keyword
    };

    let groups: Vec<Value> = (0..3)
        .map(|idx| {
            json!({
                "key": JJ_POSITION_LABELS[idx],
                "count": counts[idx],
                "remainder": remainders[idx],
                "label": format!(
                    "{}：{}算，余{}",
                    JJ_POSITION_LABELS[idx],
                    counts[idx],
                    jj_remainder_label(remainders[idx])
                ),
            })
        })
        .collect();

    Ok(json!({
        "seed": seed,
        "method": JJ_METHOD,
        "key": key,
        "divider": divider,
        "lowerCut": lower_cut,
        "groups": groups,
        "remainders": remainders,
        "gua": {
            "name": name,
            "text": text,
            "verdict": jj_verdict(text),
            "spirit": jj_spirit_note(text),
            "keyword": keyword,
            "english": english,
        },
        "allGua": jj_gua_table(),
        "raw": [name, text],
    }))
}

/// `_source_sections()`：README 按四个标记切段（`split(marker,1)[1]` + `strip`）。
fn jj_source_sections() -> Value {
    let readme = JINGJUE_README;
    let intro_marker = "## **1. 導讀";
    let gua_marker = "## **2. 十六卦";
    let install_marker = "## **3. 安裝";
    let refs_marker = "## **6. 參考資料";

    let mut intro = readme.to_string();
    if readme.contains(intro_marker) && readme.contains(gua_marker) {
        intro = readme
            .split(intro_marker)
            .nth(1)
            .unwrap_or("")
            .split(gua_marker)
            .next()
            .unwrap_or("")
            .trim()
            .to_string();
    }
    let mut gua_overview = String::new();
    if readme.contains(gua_marker) && readme.contains(install_marker) {
        gua_overview = readme
            .split(gua_marker)
            .nth(1)
            .unwrap_or("")
            .split(install_marker)
            .next()
            .unwrap_or("")
            .trim()
            .to_string();
    }
    let mut refs = String::new();
    if readme.contains(refs_marker) {
        refs = readme
            .split(refs_marker)
            .nth(1)
            .unwrap_or("")
            .trim()
            .to_string();
    }
    let link_lines = [
        "jingjue：kentang2017 荆诀 Python 项目（https://github.com/kentang2017/jingjue）",
        "PyPI jingjue：上游 README 中列出的 PyPI 包页面（https://pypi.org/project/jingjue/）",
    ];
    let gua_overview = if gua_overview.is_empty() {
        "十六卦内容已整理在“十六卦”页。".to_string()
    } else {
        gua_overview
    };
    let refs = if refs.is_empty() {
        "暂无参考资料。".to_string()
    } else {
        refs
    };
    json!({
        "meta": [{
            "key": "jingjue_readme",
            "title": "jingjue 来源内容",
            "author": "Ken Tang / kentang2017",
            "description": "上游未提供单独古籍 Markdown；星阙从 README、核心十六卦字典与参考资料中整理展示。",
        }],
        "selectedKey": "jingjue_readme",
        "sections": [
            {"title": "导读", "content": intro},
            {"title": "十六卦一览", "content": gua_overview},
            {"title": "参考资料", "content": refs},
            {"title": "相关项目", "content": link_lines.join("\n")},
        ],
        "links": [
            {"name": "jingjue", "url": "https://github.com/kentang2017/jingjue", "description": "kentang2017 荆诀 Python 项目。"},
            {"name": "PyPI jingjue", "url": "https://pypi.org/project/jingjue/", "description": "上游 README 中列出的 PyPI 包页面。"},
        ],
    })
}

/// `_format_value(value)`。
fn jj_format_value(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(s) => s.trim().to_string(),
        Value::Array(items) => {
            let parts: Vec<String> = items
                .iter()
                .map(jj_format_value)
                .filter(|s| !s.is_empty())
                .collect();
            parts.join("、")
        }
        Value::Object(map) => {
            let parts: Vec<String> = map
                .iter()
                .filter_map(|(key, val)| {
                    let text = jj_format_value(val);
                    if text.is_empty() {
                        None
                    } else {
                        Some(format!("{key}：{text}"))
                    }
                })
                .collect();
            parts.join("；")
        }
        Value::Bool(b) => b.to_string(),
        other => other.to_string(),
    }
}

/// 行 helper：**跨 kind 共享**（taixuan 的 sections 复用；原与 taixuan 同文件）。
pub(crate) fn jj_row(label: &str, value: &Value) -> Value {
    let text = jj_format_value(value);
    let value = if text.is_empty() { "—".to_string() } else { text };
    json!({"label": label, "value": value})
}

pub(crate) fn jj_seed_row(seed: &Value) -> Value {
    match seed.as_str() {
        Some(text) => jj_row("起筮种子", &json!(seed_display_text(text))),
        None => jj_row("起筮种子", seed),
    }
}

/// `_build_sections(payload)`。
fn jj_build_sections(payload: &Value) -> Value {
    let cast = &payload["jingjue"];
    let gua = &cast["gua"];
    let groups = cast["groups"].as_array().cloned().unwrap_or_default();
    let all_gua = cast["allGua"].as_array().cloned().unwrap_or_default();
    let time_text = format!(
        "{} {}",
        payload["dateStr"].as_str().unwrap_or(""),
        payload["timeStr"].as_str().unwrap_or("")
    );
    let qipan = json!({
        "title": "起课",
        "rows": [
            jj_row("起课时间", &json!(time_text.trim())),
            jj_row("起课方式", &cast["method"]),
            jj_seed_row(&payload["seed"]),
            jj_row("卦键", &cast["key"]),
            jj_row("三分余数", &cast["remainders"]),
            jj_row("第一次分界", &cast["divider"]),
            jj_row("下分截数", &cast["lowerCut"]),
        ],
    });
    let guaci = json!({
        "title": "卦辞",
        "rows": [
            jj_row("干卦", &gua["name"]),
            jj_row("吉凶", &gua["verdict"]),
            jj_row("关键词", &gua["keyword"]),
            jj_row("英文提示", &gua["english"]),
            jj_row("祟提示", &gua["spirit"]),
            jj_row("卦义", &gua["text"]),
        ],
    });
    let sanfen = json!({
        "title": "三分",
        "rows": groups
            .iter()
            .map(|item| jj_row(item["key"].as_str().unwrap_or(""), &item["label"]))
            .collect::<Vec<_>>(),
    });
    let shiliu = json!({
        "title": "十六卦",
        "rows": all_gua
            .iter()
            .map(|item| jj_row(
                item["name"].as_str().unwrap_or(""),
                &json!(format!(
                    "{}｜{}｜{}",
                    item["key"].as_str().unwrap_or(""),
                    item["verdict"].as_str().unwrap_or(""),
                    item["keyword"].as_str().unwrap_or("")
                )),
            ))
            .collect::<Vec<_>>(),
    });
    json!([qipan, guaci, sanfen, shiliu])
}

/// `_build_snapshot(payload)`。
/// 快照拼装：**跨 kind 共享**（taixuan / shenyishu 复用；原与它们同文件）。
pub(crate) fn jj_build_snapshot(payload: &Value) -> String {
    let mut lines: Vec<String> = Vec::new();
    for section in payload["sections"].as_array().cloned().unwrap_or_default() {
        lines.push(format!("[{}]", section["title"].as_str().unwrap_or("")));
        for row in section["rows"].as_array().cloned().unwrap_or_default() {
            lines.push(format!(
                "{}：{}",
                row["label"].as_str().unwrap_or(""),
                row["value"].as_str().unwrap_or("")
            ));
        }
        lines.push(String::new());
    }
    lines.join("\n").trim().to_string()
}

/// `jingjue` 契约：`webjingjuesrv.py:pan` 逐字移植（`seed` 取 effective options，缺省 19900101）。
pub fn jingjue(v: &Validated) -> Result<Value, ContractError> {
    let record = v.options.get("seed").and_then(Value::as_str);
    let (seed, rng) = if let Some((record, rng)) = record.and_then(CastRng::from_entropy) {
        (json!(record), rng)
    } else {
        let seed = v.options.get("seed").and_then(Value::as_i64).unwrap_or(19_900_101).clamp(0, JJ_SEED_MAX);
        (json!(seed), CastRng::legacy(seed))
    };
    let date_str = v.params.get("date").and_then(Value::as_str).unwrap_or("");
    let time_str = v.params.get("time").and_then(Value::as_str).unwrap_or("");
    let cast = jj_cast(&seed, rng)?;
    let mut normalized = Map::new();
    normalized.insert("source".into(), json!("jingjue"));
    normalized.insert("engine".into(), json!("jingjue"));
    normalized.insert("dateStr".into(), json!(date_str));
    normalized.insert("timeStr".into(), json!(time_str));
    normalized.insert("seed".into(), seed);
    normalized.insert("jingjue".into(), cast);
    normalized.insert("classics".into(), jj_source_sections());
    normalized.insert(
        "capabilities".into(),
        json!({
            "inputs": ["seed", "date", "time"],
            "outputs": ["gua", "key", "remainders", "groups", "keywords", "allGua", "readme", "references"],
        }),
    );
    let mut payload = Value::Object(normalized);
    let sections = jj_build_sections(&payload);
    payload["sections"] = sections;
    let snapshot = jj_build_snapshot(&payload);
    payload["snapshot"] = json!(snapshot);
    Ok(payload)
}

/// 老 BFF legacy 载荷分发（Lead 负责接 `has_legacy` / `calculate_legacy_at`）。

// ─── 数据区（由 vendor/websrv 源码机械抽取，逐字；不按金标倒推） ───
/// provenance: `.runtime/core/.../project/vendor/jingjue/gua_dict.py`（16 卦，dict 插入序）。
const GUA_DICT: [(&str, &str, &str); 16] = [
    ("433", "甲", "窮奇。欲登於天，浮雲如人。既已行之，乘雲冥冥。行遇大神，其高如城，太息如雷，中道而驚。泰父為祟，欲求犧牲，凶。"),
    ("411", "乙", "龍處於澤，欲登於天。吉日嘉時，登高矚望，相須以色。今日何日，吉樂無極？津橋既行，願欲中意。吉，外為祟。"),
    ("343", "丙", "有鳥將來，文身翠翼。今日何日，吉樂獨極。釋怒亡憂，適中我意。有人將來，嘉喜毋極。吉，祟百厲。"),
    ("424", "丁", "善哉善哉，百事順成。得天之時，弗召自來。翩翩飛鳥，止陽之枝。美人將來，與我相知。中心愛之，不知其疵。吉。"),
    ("312", "戊", "冥冥之海，吾獨得其光。雷電大陰，吾獨得陽。有人將至，貴如公王。樹木未產，其葉青青 ， 凶事盡除，吉事順成。吉。"),
    ("334", "己", "泰官甚敬，身獨遇惡。且恐且懼，身毋定處。中心不樂，相追道路。請謁不得，獨留系舍。先求其祟，後乃毋故。凶。"),
    ("231", "壬", "鳳鳥不處，洋洋四國。我欲見之，多害不得。疾飛哀鳴，憂心默默。勞身毋功，其事不得。凶，祟外、死不葬。"),
    ("222", "癸", "玄鳥朝飛，洋洋翠羽。與人偕行，其身獨處。請謁雲諾，有欲弗許。今日何日，吉人將來。日夜望之，責求會期。吉，祟王父母，小吉。"),
    ("213", "子", "善哉首，如登高台。甫有美人，弗召自來。齊其翠羽，又舉旌旗。非以為首，如登高丘，安而毋咎。今日何日，遠人將來。吉，祟在司命。"),
    ("141", "丑", "沛沛羽蓋乎，吾誰與持之？道路矚望，美人不來。 既大又小，如羊與牛。 所求不得，或為之患，雖欲行作，有閉於關。祟陽。"),
    ("132", "寅", "山有玄木，其葉披離。勞心將死，人莫之知。欲與美會，其後必離。有隱者雲，雲胡滿滿。晨鳴不會，直為人笑。祟行、灶、百厲，凶。"),
    ("321", "卯", "藹藹者雲，蔽天白日。美人不來，曰心疾。翩翩飛鳥，間關浮雲。吾召不來，或為是恨。以車馳之，壹反壹傾。欲會美人，其事不成。凶，祟行、灶。"),
    ("123", "辰", "玄龍在淵，雲待在天。嘉賓將來，以我為親。往來如矢，人莫之止。今日何如，如得父母。盈意中欲，其後不悔。吉，祟社。"),
    ("114", "巳", "海有琅玕，南山有植。時命將合，不期而相得。同心不去，結志不離。有人將來，直其遄盈。今日何日，百事皆成。吉，祟泰父母。"),
    ("442", "午", "玄鳥朝食，南山之陽。奮羽將飛，路毋關梁。前如凶，後乃吉光。有人將至，甚好以良。笑言夷色，美人懌極。吉。"),
    ("244", "未", "釋哉心乎，何憂而不已？雖欲行作，關梁之止。翩翩飛鵠，不 飲 不食。疾飛哀鳴，所求不得。藹藹者雲，乍陰乍陽。效人祠祀，百鬼莫嘗。凶，祟巫、位、社。"),
];

/// provenance: `webjingjuesrv.py:53-70 GUA_KEYWORDS`（16 项，dict 序）。
const GUA_KEYWORDS: [(&str, &str, &str); 16] = [
    ("甲", "穷奇升天，中道而惊", "Danger mid-journey; beware of powerful spirits"),
    ("乙", "龙处于泽，欲登于天", "Dragon ascending from the marsh; joyful occasion"),
    ("丙", "有鸟将来，文身翠翼", "Colorful bird arriving; happiness without limit"),
    ("丁", "百事顺成，美人相知", "All affairs succeed; a beautiful meeting of minds"),
    ("戊", "冥冥之海，独得其光", "Light amid darkness; noble arrival foretold"),
    ("己", "泰官甚敬，身独遇恶", "Honours without, hardship within; inauspicious"),
    ("壬", "凤鸟不处，洋洋四国", "The Phoenix alights nowhere; efforts go unrewarded"),
    ("癸", "玄鸟朝飞，洋洋翠羽", "The dark swallow soars; a person of promise draws near"),
    ("子", "善哉首，如登高台", "A fine beginning; a distant traveller returns"),
    ("丑", "道路瞩望，美人不来", "Watching the road in vain; obstacles block the way"),
    ("寅", "山有玄木，劳心将死", "Dark wood on the mountain; toil without recognition"),
    ("卯", "蔼蔼者云，蔽天白日", "Clouds veil the sun; desired meeting fails"),
    ("辰", "玄龙在渊，嘉宾将来", "Black dragon in the deep; honoured guest arrives"),
    ("巳", "时命将合，百事皆成", "Destined union; all endeavours meet with success"),
    ("午", "前如凶，后乃吉光", "Hardship before, brightness after; a turning point"),
    ("未", "释哉心乎，翩翩飞鹄", "The heart unsettled; prayers go unanswered"),
];

/// provenance: `vendor/jingjue/README.md` 全文（`_source_sections()` 按 4 个标记切段，逐字）。
const JINGJUE_README: &str = "# **Python Jingjue 荊訣**\n\n[![Python](https://img.shields.io/pypi/pyversions/jingjue)](https://pypi.org/project/jingjue/)\n[![PIP](https://img.shields.io/pypi/v/jingjue)](https://pypi.org/project/jingjue/)\n[![Downloads](https://img.shields.io/pypi/dm/jingjue)](https://pypi.org/project/jingjue/)\n[![TG](https://img.shields.io/badge/chat-on%20telegram-blue)](https://t.me/gnatnek)\n[![Donate](https://img.shields.io/badge/Donate-PayPal-green.svg?logo=paypal&style=flat-square)](https://www.paypal.me/kinyeah)&nbsp;\n\n<img src=\"https://github.com/kentang2017/jingjue/blob/master/pic/jingjue.png\" alt=\"jingjue\" style=\"max-width: 100%; height: auto;\">\n\n---\n\n## **1. 導讀 · Introduction**\n\n### 中文簡介\n\n《荊訣》是出土於北京大學所藏西漢竹書中的一篇占筮文獻，是迄今所見最完整的漢代算籌占卜法之一。全篇共記十六卦，卦名以天干地支命名，分別為：**甲、乙、丙、丁、戊、己、壬、癸**（天干）及**子、丑、寅、卯、辰、巳、午、未**（地支）。\n\n《荊訣》原文記載占法如下：\n\n> 「鑽龜告筮，不如荊訣。若陰若陽，若短若長。所蔔毋方，所占毋良，必察以明。卅筭以蔔其事，若吉若凶，唯筭所從。左手持書，右手操筭，必東面。用卅筭分，以為三分，其上分橫，中分從縱，下分橫。四四而除之，不盈者勿除。」\n\n**起卦方法**：取三十根算籌，隨機分為上、中、下三份，各份以四除取餘數（餘數為零則視為四），三組餘數合為卦名，查表得卦辭，以判斷吉凶。《荊訣》與《易》之筮法相近，但自成一體，卦辭多具詩意，富含象徵意涵，描繪飛鳥、龍鳳、雲雨等自然意象，以此回應問卜者的疑問。\n\n本系統卦辭文字內容參考自子居著[〈北大簡《荊訣》解析〉](http://xianqin.byethost10.com/2015/12/28/309)。\n\n---\n\n### English Introduction\n\n**Jingjue (荊訣)** is an ancient Chinese divination text recovered from Western Han dynasty bamboo slips housed in the Peking University collection. It is one of the most complete surviving examples of Han-era stalk divination (算籌占), predating or contemporaneous with many received divinatory traditions.\n\nThe text records **sixteen hexagram-like figures (卦, Gua)**, each named after a Heavenly Stem (天干, Tiangan) or Earthly Branch (地支, Dizhi):\n\n| Stems 天干 | Branches 地支 |\n|-----------|--------------|\n| 甲 乙 丙 丁 戊 己 壬 癸 | 子 丑 寅 卯 辰 巳 午 未 |\n\n**How it works**:\nUsing **30 stalks (算籌)**, the diviner:\n1. Divides the stalks into **three groups** (top, middle, bottom).\n2. Calculates the **remainder of each group divided by 4** (a remainder of 0 counts as 4, giving values of 1–4).\n3. The three remainders form a three-digit key that maps to one of the sixteen Gua.\n4. The associated verse (卦辭) — often lyrical and imagery-rich, featuring birds, dragons, clouds, and travelling figures — is then interpreted to answer the diviner's question.\n\nJingjue shares structural similarities with the *Yi Jing* (易經) milfoil divination but stands as an independent system with its own poetic voice and symbolic vocabulary, offering a rare window into popular divination practice in early imperial China.\n\n![cover](https://github.com/kentang2017/jingjue/blob/master/cover.jpg)\n\n---\n\n## **2. 十六卦一覽 · The Sixteen Gua**\n\n| 卦名 | 關鍵詞 | Keyword |\n|------|--------|---------|\n| 甲 | 窮奇升天，中道而驚 | Danger mid-journey; beware of powerful spirits |\n| 乙 | 龍處於澤，欲登於天 | Dragon ascending from the marsh; joyful occasion |\n| 丙 | 有鳥將來，文身翠翼 | Colorful bird arriving; happiness without limit |\n| 丁 | 百事順成，美人相知 | All affairs succeed; a beautiful meeting of minds |\n| 戊 | 冥冥之海，獨得其光 | Light amid darkness; noble arrival foretold |\n| 己 | 泰官甚敬，身獨遇惡 | Honours without, hardship within; inauspicious |\n| 壬 | 鳳鳥不處，洋洋四國 | The Phoenix alights nowhere; efforts go unrewarded |\n| 癸 | 玄鳥朝飛，洋洋翠羽 | The dark swallow soars; a person of promise draws near |\n| 子 | 善哉首，如登高台 | A fine beginning; a distant traveller returns |\n| 丑 | 道路矚望，美人不來 | Watching the road in vain; obstacles block the way |\n| 寅 | 山有玄木，勞心將死 | Dark wood on the mountain; toil without recognition |\n| 卯 | 藹藹者雲，蔽天白日 | Clouds veil the sun; desired meeting fails |\n| 辰 | 玄龍在淵，嘉賓將來 | Black dragon in the deep; honoured guest arrives |\n| 巳 | 時命將合，百事皆成 | Destined union; all endeavours meet with success |\n| 午 | 前如凶，後乃吉光 | Hardship before, brightness after; a turning point |\n| 未 | 釋哉心乎，翩翩飛鵠 | The heart unsettled; prayers go unanswered |\n\n---\n\n## **3. 安裝套件 · Installation**\n\n```bash\npip install jingjue\n```\n\n---\n\n## **4. 起課方式 · Usage**\n\n```python\nfrom jingjue import jingjue\n\n# Cast a divination and retrieve the result\nresult = jingjue.qigua()\n\n# result[0] — Gua name (卦名), e.g. \"辰\"\n# result[1] — Gua verse (卦辭), e.g. \"玄龍在淵，雲待在天...\"\nprint(\"干卦：\", result[0])\nprint(\"卦義：\", result[1])\n```\n\n**Sample output:**\n\n```\n干卦： 辰\n卦義： 玄龍在淵，雲待在天。嘉賓將來，以我為親。往來如矢，人莫之止。今日何如，如得父母。盈意中欲，其後不悔。吉，祟社。\n```\n\n---\n\n## **5. 網頁版 · Web App**\n\nAn interactive web application built with **Streamlit** is included (`app.py`).\nIt allows you to cast a divination and view the Gua name and verse directly in your browser.\n\n```bash\nstreamlit run app.py\n```\n\n---\n\n## **6. 參考資料 · References**\n\n- 子居，[〈北大簡《荊訣》解析〉](http://xianqin.byethost10.com/2015/12/28/309)，先秦史研究室網站，2015年12月28日。\n- 北京大學藏西漢竹書整理小組，《北京大學藏西漢竹書》，上海古籍出版社。\n";

#[cfg(test)]
mod tests {
    #[test]
    fn jingjue_golden() {
        crate::goldens::assert_kind("jingjue");
    }
}
