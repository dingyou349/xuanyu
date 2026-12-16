//! 阶段 C：`webwuzhaosrv.py`（403 行）的 normalize / sections / snapshot 装配。
//!
//! 行号对应旧核心 `.runtime/core/90269b…/project/astropy/websrv/webwuzhaosrv.py`：
//! - 常量 :20-60、`_to_int` :63、`_clean_text` :71、`_json_safe` :77、
//!   `_format_value` :90、`_row` :105、`_lunar_text` :109
//! - `_normalize_positions` :113、`_shifa_detail_rows` :152、`_build_sections` :190
//! - `_classic_rows` :246、`_build_classic` :300、`_build_snapshot` :330
//! - `_extras` :337、`_lunar_month_num` :380、`_manual_splits` :396
//! - `_dunhuang_one` :230、`_dunhuang_shifa` :252、`_qian_shifa` :272
//! - `_assemble_from_nums` :296、`_calculate` :320、`pan` :352
use serde_json::{json, Map, Value};

use crate::classics;
use crate::config;
use crate::engine::{self, Position};
use crate::jieqi;
use crate::leizhan;
use xuanyu_core::cast_random::{is_entropy_seed, new_entropy_seed, CastRng, WUZHAO_ENTROPY_BYTES};
use crate::tables;

// ---------------------------------------------------------------------------
// 常量（webwuzhaosrv.py:20-60）
// ---------------------------------------------------------------------------

/// :22 `POSITION_ORDER`。
pub const POSITION_ORDER: [&str; 6] = ["兆", "木鄉", "火鄉", "土鄉", "金鄉", "水鄉"];

fn position_label(key: &str) -> &'static str {
    match key {
        "兆" => "兆",
        "木鄉" => "木乡",
        "火鄉" => "火乡",
        "土鄉" => "土乡",
        "金鄉" => "金乡",
        "水鄉" => "水乡",
        _ => "",
    }
}

fn flag_label(key: &str) -> &'static str {
    match key {
        "孤" => "孤",
        "虛" => "虚",
        "關" => "关",
        "籥" => "籥",
        "將軍" => "将军",
        "六獸死" => "六兽死",
        "六獸害" => "六兽害",
        _ => "",
    }
}

/// :30 `MODE_LABELS`（顺序即 capabilities.modes 的顺序）。
pub const MODE_ORDER: [&str; 8] = [
    "ganzhi", "day", "hour", "minute", "tang", "dunhuang", "qian", "zhushu",
];

fn mode_label(key: &str) -> &'static str {
    match key {
        "ganzhi" => "干支起盘",
        "day" => "日干起盘",
        "hour" => "时干起盘",
        "minute" => "分干起盘",
        "tang" => "唐代正法揲筮",
        "dunhuang" => "敦煌校录揲筮",
        "qian" => "以钱代筮",
        "zhushu" => "直输五兆数",
        _ => "",
    }
}

fn shifa_variant_label(key: &str) -> &'static str {
    match key {
        "guayi" => "挂一回加（0策=水、5=火、10=木、15=金、20=土）",
        "jiaolu" => "校录原案（0策=土、5=水、10=火、15=木、20=金）",
        _ => "",
    }
}

const QIAN_YANG_TO_ELEM: [&str; 5] = ["水", "木", "土", "金", "火"]; // 0..4
const QIAN_KE_SOURCE: [(&str, &str); 5] = [
    ("火", "水"),
    ("金", "火"),
    ("土", "木"),
    ("木", "金"),
    ("水", "土"),
];
const QIAN_YINYANG_TEXT: [&str; 5] = ["阴阴阴阴", "阳阴阴阴", "阳阳阴阴", "阳阳阳阴", "阳阳阳阳"];
const NUM_TO_ELEM: [&str; 5] = ["水", "火", "木", "金", "土"]; // 1..5

fn num_to_elem(n: i64) -> String {
    if (1..=5).contains(&n) {
        NUM_TO_ELEM[(n - 1) as usize].to_string()
    } else {
        String::new()
    }
}

fn elem_to_num(e: &str) -> i64 {
    match e {
        "水" => 1,
        "火" => 2,
        "木" => 3,
        "金" => 4,
        "土" => 5,
        _ => 0,
    }
}

fn qian_ke_source(coin_elem: &str) -> &'static str {
    QIAN_KE_SOURCE
        .iter()
        .find(|(k, _)| *k == coin_elem)
        .map(|(_, v)| *v)
        .unwrap_or("")
}

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

/// :63 `_to_int`。
pub fn to_int(v: Option<&Value>, default: i64) -> i64 {
    let Some(v) = v else { return default };
    match v {
        Value::Null => default,
        Value::String(s) => {
            let t = s.trim();
            if t.is_empty() {
                default
            } else {
                t.parse::<f64>().map(|f| f as i64).unwrap_or(default)
            }
        }
        Value::Number(n) => n
            .as_i64()
            .or_else(|| n.as_f64().map(|f| f as i64))
            .unwrap_or(default),
        Value::Bool(b) => i64::from(*b),
        _ => default,
    }
}

/// :71 `_clean_text`。
pub fn clean_text(v: Option<&Value>, default: &str) -> String {
    let Some(v) = v else {
        return default.to_string();
    };
    let t = match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        Value::Number(_) | Value::Bool(_) => v.to_string(),
        _ => String::new(),
    };
    let t = t.trim().to_string();
    if t.is_empty() {
        default.to_string()
    } else {
        t
    }
}

/// Python `str`/`repr` for the source controller's unvalidated date/time echo.
fn python_text(value: &Value) -> String {
    fn repr(value: &Value) -> String {
        match value {
            Value::String(value) => {
                let quote = if value.contains('\'') && !value.contains('"') { '"' } else { '\'' };
                format!("{quote}{}{quote}", value.replace('\\', "\\\\").replace(quote, &format!("\\{quote}"))
                    .replace('\n', "\\n").replace('\r', "\\r").replace('\t', "\\t"))
            }
            _ => python_text(value),
        }
    }
    match value {
        Value::Null => "None".into(),
        Value::Bool(value) => if *value { "True" } else { "False" }.into(),
        Value::String(value) => value.clone(),
        Value::Array(values) => format!("[{}]", values.iter().map(repr).collect::<Vec<_>>().join(", ")),
        Value::Object(values) => format!("{{{}}}", values.iter().map(|(key, value)|
            format!("{}: {}", repr(&json!(key)), repr(value))).collect::<Vec<_>>().join(", ")),
        Value::Number(value) => value.to_string(),
    }
}

/// :90 `_format_value`。
pub fn format_value(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(s) => {
            if s.is_empty() {
                String::new()
            } else {
                s.trim().to_string()
            }
        }
        Value::Object(m) => {
            let mut parts = Vec::new();
            for (k, val) in m {
                let f = format_value(val);
                if !f.is_empty() {
                    parts.push(format!("{k}：{f}"));
                }
            }
            parts.join("；")
        }
        Value::Array(a) => {
            let mut parts = Vec::new();
            for val in a {
                let f = format_value(val);
                if !f.is_empty() {
                    parts.push(f);
                }
            }
            parts.join("、")
        }
        Value::Number(_) | Value::Bool(_) => v.to_string(),
    }
}

/// :105 `_row`。
fn row(label: &str, value: &str) -> Value {
    let v = if value.is_empty() { "—" } else { value };
    json!({"label": label, "value": v})
}

fn rowv(label: &str, value: &Value) -> Value {
    row(label, &format_value(value))
}

/// :109 `_lunar_text`。
fn lunar_text(lunar: &Value) -> String {
    let Some(m) = lunar.as_object() else {
        return "—".into();
    };
    let year = m.get("年").map(|v| format_value(v)).unwrap_or_default();
    let mut month = m.get("農曆月").map(|v| format_value(v)).unwrap_or_default();
    if month.is_empty() {
        month = m.get("月").map(|v| format_value(v)).unwrap_or_default();
    }
    let day = m.get("日").map(|v| format_value(v)).unwrap_or_default();
    format!("{year}年{month}{day}日").trim().to_string()
}

// ---------------------------------------------------------------------------
// _normalize_positions（:113）
// ---------------------------------------------------------------------------

fn normalize_positions(raw: &Map<String, Value>) -> Vec<Value> {
    let mut out = Vec::new();
    for key in POSITION_ORDER {
        let Some(item) = raw.get(key).and_then(|v| v.as_object()) else {
            continue;
        };
        let mut flags = Vec::new();
        for name in ["孤", "虛", "關", "籥", "將軍", "六獸死", "六獸害"] {
            let hit = item
                .get(name)
                .map(|v| !v.is_null() && v.as_str().map(|s| !s.is_empty()).unwrap_or(false))
                .unwrap_or(false);
            if hit {
                flags.push(Value::String(flag_label(name).to_string()));
            }
        }
        let mut rows = vec![
            rowv("宫位", item.get("宮位1").unwrap_or(&Value::Null)),
            rowv("旺相", item.get("旺相").unwrap_or(&Value::Null)),
            rowv("数字", item.get("數字").unwrap_or(&Value::Null)),
            rowv("五行", item.get("五行").unwrap_or(&Value::Null)),
            rowv("六兽", item.get("六獸").unwrap_or(&Value::Null)),
            rowv("六亲", item.get("六親").unwrap_or(&Value::Null)),
        ];
        let special: Vec<String> = flags
            .iter()
            .map(|f| f.as_str().unwrap_or("").to_string())
            .collect();
        rows.push(row("特殊", &special.join("、")));

        let mut m = Map::new();
        m.insert("key".into(), Value::String(key.to_string()));
        m.insert(
            "label".into(),
            Value::String(position_label(key).to_string()),
        );
        m.insert(
            "palace".into(),
            item.get("宮位1").cloned().unwrap_or(Value::Null),
        );
        m.insert(
            "prosperity".into(),
            item.get("旺相").cloned().unwrap_or(Value::Null),
        );
        m.insert(
            "number".into(),
            item.get("數字").cloned().unwrap_or(Value::Null),
        );
        m.insert(
            "element".into(),
            item.get("五行").cloned().unwrap_or(Value::Null),
        );
        m.insert(
            "beast".into(),
            item.get("六獸").cloned().unwrap_or(Value::Null),
        );
        m.insert(
            "relation".into(),
            item.get("六親").cloned().unwrap_or(Value::Null),
        );
        m.insert("flags".into(), Value::Array(flags));
        m.insert("raw".into(), Value::Object(item.clone()));
        m.insert("rows".into(), Value::Array(rows));
        out.push(Value::Object(m));
    }
    out
}

// ---------------------------------------------------------------------------
// _shifa_detail_rows（:152）
// ---------------------------------------------------------------------------

fn shifa_detail_rows(detail: &Value) -> Vec<Value> {
    let Some(d) = detail.as_object() else {
        return Vec::new();
    };
    let Some(rows) = d.get("rows").and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    if rows.is_empty() {
        return Vec::new();
    }
    let kind = clean_text(d.get("kind"), "");
    let title = match kind.as_str() {
        "qian" => "掷钱明细",
        "dunhuang" => "揲筮明细",
        "zhushu" => "五兆卜数",
        _ => "起兆明细",
    };
    let label = clean_text(d.get("variantLabel"), "");
    let head = if label.is_empty() {
        "逐位".to_string()
    } else {
        format!("{label}（逐位)")
    };
    let mut out = vec![row(title, &head)];
    for it in rows {
        let pos = clean_text(it.get("position"), "").replace('鄉', "乡");
        let num = to_int(it.get("num"), 0);
        let elem = clean_text(it.get("element"), "");
        let text = match kind.as_str() {
            "qian" => {
                let yy = clean_text(it.get("yinyang"), "");
                let coin = clean_text(it.get("coinElement"), "");
                format!("{yy}　撒币{coin} → {elem}（{num}）")
            }
            "dunhuang" => {
                let remain = to_int(it.get("remain"), 0);
                format!("剩{remain}策 → {elem}（{num}）")
            }
            _ => format!("{num}　{elem}"),
        };
        out.push(row(&pos, &text));
    }
    out
}

// ---------------------------------------------------------------------------
// _build_sections（:190）
// ---------------------------------------------------------------------------

fn build_sections(pan: &Map<String, Value>, positions: &[Value], raw_echo: bool) -> Vec<Value> {
    let s = |k: &str| if raw_echo && matches!(k, "dateStr" | "timeStr") {
        pan.get(k).map(python_text).unwrap_or_default()
    } else { clean_text(pan.get(k), "") };
    let ganzhi = pan.get("ganzhi").cloned().unwrap_or(Value::Null);
    let gz = |k: &str| clean_text(ganzhi.get(k), "");
    let lunar = pan.get("lunarDate").cloned().unwrap_or(Value::Null);

    let mut sections: Vec<Value> = Vec::new();
    let qipan = json!({
        "title": "起盘",
        "rows": [
            row(
                "起盘时间",
                format!("{} {}", s("dateStr"), s("timeStr")).trim(),
            ),
            row("起盘方式", &s("modeLabel")),
            row("报数", &format!("{}", to_int(pan.get("number"), 0))),
            row("节气", &s("solarTerm")),
            row("农历", &clean_text(lunar.get("text"), "—")),
            row("年柱", &gz("year")),
            row("月柱", &gz("month")),
            row("日柱", &gz("day")),
            row("时柱", &gz("hour")),
            row("分柱", &gz("minute")),
        ],
    });
    sections.push(qipan);

    let manual = pan.get("manual").and_then(|v| v.as_bool()).unwrap_or(false);
    let mut shishi_rows = vec![
        row(
            "揲筮模式",
            if manual { "手动复现" } else { "自动随机/干支计算" },
        ),
        rowv(
            "手动六数",
            pan.get("manualSplits").unwrap_or(&Value::Null),
        ),
        row("上柱", &s("upperGanzhi")),
        row("下柱", &s("lowerGanzhi")),
    ];
    shishi_rows.extend(shifa_detail_rows(
        pan.get("shifaDetail").unwrap_or(&Value::Null),
    ));
    sections.push(json!({"title": "揲筮", "rows": shishi_rows}));

    for item in positions {
        sections.push(json!({
            "title": clean_text(item.get("label"), ""),
            "rows": item.get("rows").cloned().unwrap_or(Value::Array(vec![])),
        }));
    }

    // 特殊标记
    let mut marks = Vec::new();
    for item in positions {
        let label = clean_text(item.get("label"), "");
        if let Some(flags) = item.get("flags").and_then(|v| v.as_array()) {
            for f in flags {
                marks.push(format!("{label}：{}", format_value(f)));
            }
        }
    }
    sections.push(json!({
        "title": "特殊标记",
        "rows": [row("标记", &if marks.is_empty() { "无".to_string() } else { marks.join("；") })],
    }));

    // 前九段补 key（:236-241）
    let legacy_keys = [
        "qipan",
        "shishi",
        "zhao",
        "muxiang",
        "huoxiang",
        "tuxiang",
        "jinxiang",
        "shuixiang",
        "flags",
    ];
    for (i, sec) in sections.iter_mut().enumerate() {
        if i >= legacy_keys.len() {
            break;
        }
        if let Some(m) = sec.as_object_mut() {
            m.insert("key".into(), Value::String(legacy_keys[i].to_string()));
        }
    }
    sections
}

// ---------------------------------------------------------------------------
// _classic_rows（:246）
// ---------------------------------------------------------------------------

fn build_classic_rows(classic: &Value) -> Vec<Value> {
    let Some(c) = classic.as_object() else {
        return Vec::new();
    };
    if c.is_empty() {
        return Vec::new();
    }
    let mut out: Vec<Value> = Vec::new();
    let arr = |k: &str| c.get(k).and_then(|v| v.as_array()).cloned().unwrap_or_default();
    let obj = |k: &str| c.get(k).and_then(|v| v.as_object()).cloned().unwrap_or_default();

    // 1) 断辞
    let mut rows = Vec::new();
    for item in arr("duanci25") {
        let xiang = clean_text(item.get("xiang"), "");
        let xiang_role = clean_text(item.get("xiangRole"), "");
        let zhi = clean_text(item.get("zhiElem"), "");
        rows.push(rowv(
            &format!("{xiang}（{xiang_role}）见{zhi}支"),
            item.get("text").unwrap_or(&Value::Null),
        ));
    }
    let zz = c.get("duanciZhaozhi").and_then(|v| v.as_object()).cloned();
    if let Some(zz) = zz {
        if let Some(t) = zz.get("text").and_then(|v| v.as_str()) {
            if !t.is_empty() {
                let title = clean_text(zz.get("title"), "兆支总断");
                rows.push(row(&title, t));
            }
        }
    }
    let ss = c.get("duanciSishi").and_then(|v| v.as_object()).cloned();
    if let Some(ss) = ss {
        if let Some(t) = ss.get("text").and_then(|v| v.as_str()) {
            if !t.is_empty() {
                let title = clean_text(ss.get("title"), "");
                rows.push(row(&format!("候四时·{title}"), t));
            }
        }
    }
    for pos in arr("positions").iter().skip(1) {
        let x13 = pos.get("xiang13").and_then(|v| v.as_object());
        if let Some(x13) = x13 {
            let name = clean_text(x13.get("name"), "");
            if !name.is_empty() {
                let label = clean_text(pos.get("label"), "");
                rows.push(rowv(
                    &format!("{label}·{name}"),
                    x13.get("text").unwrap_or(&Value::Null),
                ));
            }
        }
    }
    if !rows.is_empty() {
        out.push(json!({"key": "duanci", "title": "断辞", "rows": rows}));
    }

    // 2) 君子小人
    let mut rows = Vec::new();
    let junzi = obj("junzi");
    if !junzi.is_empty() {
        let role = clean_text(junzi.get("role"), "");
        let reason = clean_text(junzi.get("reason"), "");
        // webwuzhaosrv.py:319-322：只判 role，reason 空也照样出「role（）」。
        if !role.is_empty() {
            rows.push(row(
                "君子小人",
                &format!("{role}（{reason}）"),
            ));
        } else {
            rows.push(row(
                "君子小人",
                if reason.is_empty() { "—" } else { &reason },
            ));
        }
        for t in junzi
            .get("texts")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
        {
            rows.push(rowv("兆辞", &t));
        }
        if let Some(boluo) = junzi.get("boluo").and_then(|v| v.as_object()) {
            if boluo.get("hit").and_then(|v| v.as_bool()).unwrap_or(false) {
                let text = clean_text(boluo.get("text"), "");
                let verdict = clean_text(boluo.get("verdict"), "");
                rows.push(row("剥落卦", &format!("{text}{verdict}")));
            }
        }
    }
    // webwuzhaosrv.py:328-330：身命一行夹在剥落卦与兆支贵贱之间。
    let sm = c.get("shenming").and_then(|v| v.as_object()).cloned();
    if let Some(sm) = sm {
        let verdict = clean_text(sm.get("verdict"), "");
        if !verdict.is_empty() {
            let detail = clean_text(sm.get("detail"), "");
            rows.push(row("身命", &format!("{verdict}：{detail}")));
        }
    }
    let jz = c.get("junziZhaozhi").cloned().unwrap_or(Value::Null);
    if !format_value(&jz).is_empty() {
        rows.push(row("兆支贵贱", &format_value(&jz)));
    }
    let qi = obj("qi");
    if !qi.is_empty() {
        let zws = clean_text(qi.get("zhaoWangshuai"), "");
        if !zws.is_empty() {
            let zq = clean_text(qi.get("zhaoQi"), "");
            let season = clean_text(qi.get("season"), "");
            rows.push(row("本兆休王", &format!("{zws}（{zq}）·{season}")));
        }
    }
    if !rows.is_empty() {
        out.push(json!({"key": "junzi", "title": "君子小人", "rows": rows}));
    }

    // 3) 纳甲
    let mut rows = Vec::new();
    let najia = obj("najia");
    if !najia.is_empty() {
        let xun = clean_text(najia.get("xun"), "");
        if !xun.is_empty() {
            rows.push(row("所在旬", &xun));
        }
        let kw = najia
            .get("kongwang")
            .and_then(|v| v.as_object())
            .cloned()
            .unwrap_or_default();
        let kw_branches: Vec<String> = kw
            .get("branches")
            .and_then(|v| v.as_array())
            .map(|a| a.iter().map(|x| format_value(x)).collect())
            .unwrap_or_default();
        if !kw_branches.is_empty() {
            rows.push(row(
                "空亡",
                &format!("{}　{}", kw_branches.join("、"), clean_text(kw.get("text"), "")),
            ));
        }
        let zhao_text = clean_text(kw.get("zhaoText"), "");
        if !zhao_text.is_empty() {
            rows.push(row("占空亡", &zhao_text));
        }
        for pos in arr("positions") {
            let nj = pos
                .get("najia")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            let xnj = pos
                .get("xiangNajia")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            let gzs = |list: &[Value]| -> String {
                list.iter()
                    .map(|it| clean_text(it.get("gz"), ""))
                    .filter(|x| !x.is_empty())
                    .collect::<Vec<_>>()
                    .join("、")
            };
            let mut parts: Vec<String> = Vec::new();
            let idx = to_int(pos.get("index"), 0);
            // webwuzhaosrv.py:352-359：gz 为空则不出该段（旧核心同）。
            if idx == 0 {
                let zhi_gz = gzs(&nj);
                if !zhi_gz.is_empty() {
                    parts.push(format!("本兆{}：{}", clean_text(pos.get("elem"), ""), zhi_gz));
                }
            } else {
                let xiang_gz = gzs(&xnj);
                let zhi_gz = gzs(&nj);
                if !xiang_gz.is_empty() {
                    parts.push(format!(
                        "乡{}：{}",
                        clean_text(pos.get("xiangElem"), ""),
                        xiang_gz
                    ));
                }
                if !zhi_gz.is_empty() {
                    parts.push(format!("支{}：{}", clean_text(pos.get("elem"), ""), zhi_gz));
                }
            }
            // webwuzhaosrv.py:360：空亡只取**本位**的 xiangKongwang + kongwang 去重，
            // 不是旬空亡全表（旧核心同，勿改）。
            let mut kws: Vec<String> = Vec::new();
            let mut candidates: Vec<String> = pos
                .get("xiangKongwang")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().map(|x| format_value(x)).collect())
                .unwrap_or_default();
            candidates.extend(
                pos.get("kongwang")
                    .and_then(|v| v.as_array())
                    .map(|a| a.iter().map(|x| format_value(x)).collect::<Vec<_>>())
                    .unwrap_or_default(),
            );
            for bs in candidates {
                if !bs.is_empty() && !kws.contains(&bs) {
                    kws.push(bs);
                }
            }
            if !kws.is_empty() {
                parts.push(format!("空亡：{}", kws.join("、")));
            }
            rows.push(row(&clean_text(pos.get("label"), ""), &parts.join("　")));
        }
        for item in najia
            .get("ruMu")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
        {
            let name = clean_text(item.get("name"), "入墓");
            rows.push(rowv(&name, item.get("detail").unwrap_or(&Value::Null)));
        }
        for (key, title) in [("ganZhuan", "干转"), ("zhiZhuan", "支转")] {
            if let Some(it) = najia.get(key).and_then(|v| v.as_object()) {
                let detail = clean_text(it.get("detail"), "");
                if !detail.is_empty() {
                    rows.push(row(title, &detail));
                }
            }
        }
        for rel in najia
            .get("relations")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
        {
            let position = clean_text(rel.get("position"), "");
            let gz = clean_text(rel.get("gz"), "");
            let day_branch = clean_text(rel.get("dayBranch"), "");
            let rels: Vec<String> = rel
                .get("rels")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().map(|x| format_value(x)).collect())
                .unwrap_or_default();
            rows.push(row(
                &format!("{position} {gz}"),
                &format!("与日支{day_branch}：{}", rels.join("、")),
            ));
        }
    }
    if !rows.is_empty() {
        out.push(json!({"key": "najia", "title": "纳甲", "rows": rows}));
    }

    // 4) 神煞
    let mut rows = Vec::new();
    let shensha = obj("shensha");
    if !shensha.is_empty() {
        let items = shensha
            .get("items")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        for item in &items {
            let name = clean_text(item.get("name"), "");
            // webwuzhaosrv.py:381-384：先取 branch，若 branches 存在则**覆盖**为 joints。
            let mut val = clean_text(item.get("branch"), "");
            if let Some(branches) = item.get("branches").and_then(|v| v.as_object()) {
                if !branches.is_empty() {
                    val = branches
                        .iter()
                        .map(|(k, v)| format!("{k}{}", format_value(v)))
                        .collect::<Vec<_>>()
                        .join("；");
                }
            }
            if !name.is_empty() {
                rows.push(row(&name, &val));
            }
        }
        for pos in arr("positions") {
            let label = clean_text(pos.get("label"), "");
            let hits = pos
                .get("shensha")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();
            if !hits.is_empty() {
                let text = hits
                    .iter()
                    .map(|h| {
                        format!(
                            "{}({})",
                            clean_text(h.get("name"), ""),
                            clean_text(h.get("branch"), "")
                        )
                    })
                    .collect::<Vec<_>>()
                    .join("、");
                rows.push(row(&format!("{label}所犯"), &text));
            }
        }
    }
    if !rows.is_empty() {
        out.push(json!({"key": "shensha", "title": "神煞", "rows": rows}));
    }

    // 5) 行神
    let mut rows = Vec::new();
    let xs = obj("xingshen");
    if !xs.is_empty() {
        for r in xs
            .get("rows")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
        {
            let beast = clean_text(r.get("beast"), "");
            let mut val = clean_text(r.get("branch"), "");
            let flags: Vec<String> = r
                .get("flags")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().map(|x| format_value(x)).collect())
                .unwrap_or_default();
            if !flags.is_empty() {
                val.push_str(&format!("（{}）", flags.join("、")));
            }
            rows.push(row(&beast, &val));
        }
        for item in xs
            .get("xingFu")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default()
        {
            rows.push(rowv(
                &format!(
                    "{}·行{}伏{}",
                    clean_text(item.get("position"), ""),
                    clean_text(item.get("xing"), ""),
                    clean_text(item.get("fu"), "")
                ),
                item.get("text").unwrap_or(&Value::Null),
            ));
        }
        let liushen = obj("liushen");
        if let Some(yg) = liushen.get("yougong").and_then(|v| v.as_array()) {
            let text = yg
                .iter()
                .map(|it| {
                    format!(
                        "{}{}",
                        clean_text(it.get("position"), ""),
                        clean_text(it.get("beast"), "")
                    )
                })
                .collect::<Vec<_>>()
                .join("；");
            if !text.is_empty() {
                rows.push(row("六神游宫", &text));
            }
        }
    }
    if !rows.is_empty() {
        out.push(json!({"key": "xingshen", "title": "行神", "rows": rows}));
    }

    // 6) 类占
    let mut rows = Vec::new();
    if let Some(lz) = c.get("leizhan").and_then(|v| v.as_object()) {
        // webwuzhaosrv.py:406-412：每门是 {'rules': [...], 'texts': [...]}，只取 rules。
        for (men, group) in lz {
            let Some(rules) = group.get("rules").and_then(|v| v.as_array()) else {
                continue;
            };
            for rule in rules {
                rows.push(rowv(
                    &format!("{men}·{}", clean_text(rule.get("title"), "")),
                    rule.get("text").unwrap_or(&Value::Null),
                ));
            }
        }
    }
    if !rows.is_empty() {
        out.push(json!({"key": "leizhan", "title": "类占", "rows": rows}));
    }
    out
}

// ---------------------------------------------------------------------------
// _build_snapshot（:330）
// ---------------------------------------------------------------------------

fn build_snapshot(pan: &Map<String, Value>) -> String {
    let mut lines: Vec<String> = Vec::new();
    if let Some(sections) = pan.get("sections").and_then(|v| v.as_array()) {
        for sec in sections {
            lines.push(format!("[{}]", clean_text(sec.get("title"), "")));
            for r in sec
                .get("rows")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default()
            {
                lines.push(format!(
                    "{}：{}",
                    clean_text(r.get("label"), ""),
                    clean_text(r.get("value"), "")
                ));
            }
            lines.push(String::new());
        }
    }
    lines.join("\n").trim().to_string()
}

// ---------------------------------------------------------------------------
// extras / manual_splits / lunar_month_num
// ---------------------------------------------------------------------------

struct Extras {
    cast_seed: Option<Value>,
    shifa_variant: String,
    qian_throws: Vec<i64>,
    qian_auto: bool,
    zhao_nums: Vec<i64>,
    xingshen_month: String,
    ming_zhi: String,
    gender: String,
}

/// :337 `_extras(data)`。
fn extras(data: &Map<String, Value>) -> Extras {
    let variant = {
        let v = clean_text(data.get("shifaVariant"), "guayi");
        if shifa_variant_label(&v).is_empty() {
            "guayi".to_string()
        } else {
            v
        }
    };
    let mut throws = Vec::new();
    if let Some(list) = data.get("qianThrows").and_then(|v| v.as_array()) {
        for item in list.iter().take(6) {
            let n = to_int(Some(item), 0);
            throws.push(n.clamp(0, 4));
        }
    }
    let mut zhao_nums = Vec::new();
    if let Some(list) = data.get("zhaoNums").and_then(|v| v.as_array()) {
        for item in list.iter().take(6) {
            let n = to_int(Some(item), 5);
            zhao_nums.push(n.clamp(1, 5));
        }
    }
    let xingshen_month = {
        let v = clean_text(data.get("xingshenMonth"), "lunar");
        if v == "lunar" || v == "jieqi" {
            v
        } else {
            "lunar".to_string()
        }
    };
    let ming_zhi = {
        let v = clean_text(data.get("mingZhi"), "");
        if config::zhi_index(&v).is_some() {
            v
        } else {
            String::new()
        }
    };
    let gender = {
        let v = clean_text(data.get("gender"), "");
        if v == "male" || v == "female" {
            v
        } else {
            String::new()
        }
    };
    let cast_seed = match data.get("castSeed") {
        None | Some(Value::Null) => None,
        Some(Value::String(s)) if s.trim().is_empty() => None,
        Some(Value::String(s)) if is_entropy_seed(s.trim()) => Some(json!(s.trim())),
        Some(v) => Some(json!(to_int(Some(v), 0))),
    };
    Extras {
        cast_seed,
        shifa_variant: variant,
        qian_throws: throws,
        qian_auto: data.get("qianAuto").and_then(|v| v.as_bool()).unwrap_or(false),
        zhao_nums,
        xingshen_month,
        ming_zhi,
        gender,
    }
}

/// :396 `_manual_splits`。
fn manual_splits(data: &Map<String, Value>) -> Option<Vec<i64>> {
    if !data.get("manual").and_then(|v| v.as_bool()).unwrap_or(false) {
        return None;
    }
    let raw = data
        .get("manualSplits")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let mut values: Vec<i64> = raw.iter().take(6).map(|v| to_int(Some(v), 1)).collect();
    while values.len() < 6 {
        values.push(1);
    }
    Some(values.into_iter().map(|x| x.clamp(1, 35)).collect())
}

/// :380 `_lunar_month_num`。
fn lunar_month_num(lunar: &Value) -> i64 {
    let mut text = clean_text(lunar.get("農曆月"), "");
    for ch in ["閏", "闰", "月"] {
        text = text.replace(ch, "");
    }
    if text.starts_with("十一") {
        return 11;
    }
    if text.starts_with("十二") {
        return 12;
    }
    let names = [
        "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二",
    ];
    for (i, n) in names.iter().enumerate() {
        if text.starts_with(n) {
            return i as i64 + 1;
        }
    }
    0
}

// ---------------------------------------------------------------------------
// 随机三法（dunhuang / qian / zhushu）
// ---------------------------------------------------------------------------

/// :230 `_dunhuang_one`。
fn dunhuang_one(rng: &mut CastRng) -> (i64, Vec<Value>) {
    let mut remain = 36i64;
    let mut trace: Vec<Value> = Vec::new();
    for step in 0..4 {
        if remain <= 1 {
            break;
        }
        remain -= 1;
        let left = if remain > 1 {
            rng.randint(1, remain - 1)
        } else {
            remain
        };
        let right = remain - left;
        let drop = if step == 0 {
            (left % 5) + (right % 5)
        } else {
            let lm = if left % 5 == 0 { 5 } else { left % 5 };
            let rm = if right % 5 == 0 { 5 } else { right % 5 };
            lm + rm
        };
        let after = (remain - drop).max(0);
        trace.push(json!({
            "step": step + 1,
            "left": left, "right": right, "drop": drop, "remain": after,
        }));
        remain = after;
    }
    (remain, trace)
}

/// :252 `_dunhuang_shifa`。
fn dunhuang_shifa(variant: &str, rng: &mut CastRng) -> (Vec<i64>, Vec<Value>) {
    let mut nums = Vec::new();
    let mut details = Vec::new();
    for (i, key) in POSITION_ORDER.iter().enumerate() {
        let (remain, trace) = dunhuang_one(rng);
        let quotient = remain / 5;
        let mut num = if variant == "jiaolu" {
            if quotient == 0 {
                5
            } else {
                quotient
            }
        } else {
            quotient + 1
        };
        num = num.clamp(1, 5);
        nums.push(num);
        details.push(json!({
            "index": i,
            "position": key,
            "remain": remain,
            "quotient": quotient,
            "num": num,
            "element": num_to_elem(num),
            "trace": trace,
        }));
    }
    (nums, details)
}

/// :272 `_qian_shifa`。
fn qian_shifa(throws: &[i64], auto: bool, rng: &mut CastRng) -> (Vec<i64>, Vec<Value>) {
    let mut nums = Vec::new();
    let mut details = Vec::new();
    for (i, key) in POSITION_ORDER.iter().enumerate() {
        let yang = if auto || i >= throws.len() {
            (0..4).map(|_| rng.randint(0, 1)).sum::<i64>()
        } else {
            throws[i].clamp(0, 4)
        };
        let coin_elem = QIAN_YANG_TO_ELEM[yang.clamp(0, 4) as usize].to_string();
        let gua_elem = qian_ke_source(&coin_elem).to_string();
        let num = elem_to_num(&gua_elem);
        nums.push(num);
        details.push(json!({
            "index": i,
            "position": key,
            "yang": yang,
            "yinyang": QIAN_YINYANG_TEXT[yang.clamp(0, 4) as usize],
            "coinElement": coin_elem,
            "element": gua_elem,
            "num": num,
        }));
    }
    (nums, details)
}

// ---------------------------------------------------------------------------
// _assemble_from_nums（:296）
// ---------------------------------------------------------------------------

fn assemble_from_nums(
    zhao_nums: &[i64],
    solar_term: &str,
    lunar_month: &str,
    gz1: &str,
    gz2: &str,
) -> Result<Vec<Position>, String> {
    let day_gan: String = gz1.chars().take(1).collect();
    let beast_seq = engine::arrange_beasts(&day_gan)?;
    let (lock, key, general) = engine::compute_lock_key_general(solar_term, lunar_month, gz1, gz2)?;
    let (gu, xu) = engine::judge_guxu(gz2)?;
    let mut out = Vec::new();
    let mut my_element = String::new();
    for (idx, (gong, label)) in engine::POSITIONS.iter().enumerate() {
        let num = zhao_nums.get(idx).copied().unwrap_or(5);
        let zhao_element = engine::element_for(num);
        if idx == 0 {
            my_element = zhao_element.clone();
        }
        out.push(engine::build_position_result(
            gong,
            label,
            num,
            beast_seq[idx],
            &my_element,
            idx,
            solar_term,
            &lock,
            &key,
            &general,
            &gu,
            &xu,
        )?);
    }
    Ok(out)
}

// ---------------------------------------------------------------------------
// _calculate（:320）
// ---------------------------------------------------------------------------

struct Calculated {
    positions: Vec<Position>,
    upper: String,
    lower: String,
    detail: Value,
}

#[allow(clippy::too_many_arguments)]
fn calculate(
    mode: &str,
    gz: &[String],
    number: i64,
    solar_term: &str,
    lunar_month: &str,
    splits: Option<&[i64]>,
    ex: &Extras,
) -> Result<Calculated, String> {
    let mut detail = Value::Null;
    let mut rng = ex.cast_seed.as_ref().and_then(Value::as_str).and_then(CastRng::from_entropy)
        .map(|(_, rng)| rng)
        .unwrap_or_else(|| CastRng::legacy(ex.cast_seed.as_ref().and_then(Value::as_i64).unwrap_or(0)));
    let (positions, upper, lower) = match mode {
        "day" | "hour" | "minute" | "tang" => {
            let (upper, lower) = match mode {
                "day" => (&gz[1], &gz[2]),
                "minute" => (&gz[3], &gz[4]),
                _ => (&gz[2], &gz[3]),
            };
            let nums = engine::tang_shi_divination(splits, &mut |min, max| rng.randint(min, max));
            let pos = assemble_from_nums(&nums, solar_term, lunar_month, upper, lower)?;
            (pos, upper.clone(), lower.clone())
        }
        "dunhuang" => {
            let (nums, rows) = dunhuang_shifa(&ex.shifa_variant, &mut rng);
            detail = json!({
                "kind": "dunhuang",
                "variant": ex.shifa_variant,
                "variantLabel": shifa_variant_label(&ex.shifa_variant),
                "rows": rows,
            });
            let pos = assemble_from_nums(&nums, solar_term, lunar_month, &gz[2], &gz[3])?;
            (pos, gz[2].clone(), gz[3].clone())
        }
        "qian" => {
            let (nums, rows) = qian_shifa(&ex.qian_throws, ex.qian_auto, &mut rng);
            detail = json!({"kind": "qian", "auto": ex.qian_auto, "rows": rows});
            let pos = assemble_from_nums(&nums, solar_term, lunar_month, &gz[2], &gz[3])?;
            (pos, gz[2].clone(), gz[3].clone())
        }
        "zhushu" => {
            let mut nums: Vec<i64> = ex.zhao_nums.iter().map(|x| (*x).clamp(1, 5)).collect();
            while nums.len() < 6 {
                nums.push(5);
            }
            let rows: Vec<Value> = nums
                .iter()
                .enumerate()
                .map(|(i, n)| {
                    json!({
                        "index": i,
                        "position": POSITION_ORDER[i],
                        "num": n,
                        "element": num_to_elem(*n),
                    })
                })
                .collect();
            detail = json!({"kind": "zhushu", "rows": rows});
            let pos = assemble_from_nums(&nums, solar_term, lunar_month, &gz[2], &gz[3])?;
            (pos, gz[2].clone(), gz[3].clone())
        }
        _ => {
            let pos = engine::gangzhi_paipan(gz, number, solar_term, lunar_month)?;
            (pos, gz[3].clone(), gz[4].clone())
        }
    };
    Ok(Calculated {
        positions,
        upper,
        lower,
        detail,
    })
}

// ---------------------------------------------------------------------------
// capabilities（:354-393）
// ---------------------------------------------------------------------------

fn capabilities() -> Value {
    let modes: Vec<Value> = MODE_ORDER
        .iter()
        .map(|k| json!({"key": k, "label": mode_label(k)}))
        .collect();
    json!({
        "inputs": [
            "date", "time", "mode", "number", "manualSplits", "shifaVariant",
            "qianThrows", "zhaoNums", "xingshenMonth", "mingZhi", "gender",
        ],
        "modes": modes,
        "shifaVariants": [
            {"key": "guayi", "label": shifa_variant_label("guayi")},
            {"key": "jiaolu", "label": shifa_variant_label("jiaolu")},
        ],
        "outputs": [
            "sixPositions", "fiveElements", "sixBeasts", "sixRelations", "guxu",
            "lockKeyGeneral", "prosperity", "xiangZhiThirteen", "seasonalProsperity",
            "duanci25", "zhaozhiJudgement", "sishiJudgement", "junziXiaoren",
            "shenMing", "najiaXun", "kongwang", "ruMuThree", "ganZhiZhuan",
            "shenshaFull", "xingshenMonthly", "leizhanNineMen",
        ],
    })
}

// ---------------------------------------------------------------------------
// pan（:352）
// ---------------------------------------------------------------------------

/// 取 `params` 里某个键（先看 `params.options`，再看 `params` 本身）。
fn param_option<'a>(params: &'a Value, options: Option<&'a Map<String, Value>>, key: &str) -> Option<&'a Value> {
    if let Some(opts) = options {
        if let Some(v) = opts.get(key) {
            return Some(v);
        }
    }
    if let Some(opts) = params.get("options").and_then(|v| v.as_object()) {
        if let Some(v) = opts.get(key) {
            return Some(v);
        }
    }
    params.get(key)
}

/// `webwuzhaosrv.py:352 pan()`：整盘装配。
///
/// `params` 需含 `date`/`time`/`zone`（与契约层一致）；`options` 为契约层解析出的选项
/// （当前只有 `number`）。其余可选键（mode/manual/manualSplits/castSeed/…）从
/// `params` 或 `params.options` 里取，与旧核心的 data 字典一致。
pub fn pan(params: &Value, options: Option<&Map<String, Value>>) -> Result<Value, String> {
    pan_with_input(params, options, None)
}

/// Source protocol: root options only and original typed date/time echoes.
pub fn reference_pan(params: &Value, input: &Map<String, Value>) -> Result<Value, String> {
    pan_with_input(params, Some(input), Some(input))
}

fn pan_with_input(params: &Value, options: Option<&Map<String, Value>>, input: Option<&Map<String, Value>>) -> Result<Value, String> {
    let params_obj = params.as_object().cloned().unwrap_or_default();
    let date = clean_text(params_obj.get("date"), "");
    if date.is_empty() {
        return Err("missing date".into());
    }
    let time = clean_text(params_obj.get("time"), "00:00:00");
    let zone = clean_text(params_obj.get("zone"), "+08:00");

    // 保真复刻：旧核心 `pan(data)` 的 `data` 是五兆服务的请求体（`webwuzhaosrv.py:340-352`
    // 只读 year/month/day/hour/minute/mode/number/manual/manualSplits/shifaVariant/
    // qianThrows/qianAuto/zhaoNums/xingshenMonth/mingZhi/gender/castSeed）。
    // 金标 32 例的 `gender` 恒为 ""、`mingZhi` 恒为 ""、`xingshenMonth` 恒为 "lunar"，
    // 说明生成金标时该请求体只带了 `number`（options 展平），未带 gender/mingZhi。
    // 故此处 data 仅由 options 展平而来，不把契约 params 里的 gender 塞进去。
    let mut data: Map<String, Value> = Map::new();
    if let Some(o) = options {
        for (k, v) in o {
            data.insert(k.clone(), v.clone());
        }
    }

    // :355-357 number 夹取与九进制
    let mut number = to_int(param_option(params, options, "number"), 0).clamp(0, 90);
    if number > 9 {
        number %= 9;
    }

    let mode = {
        let v = clean_text(data.get("mode"), "ganzhi");
        if mode_label(&v).is_empty() {
            "ganzhi".to_string()
        } else {
            v
        }
    };
    let splits = manual_splits(&data);
    let mut ex = extras(&data);
    let draws_randomly = (matches!(mode.as_str(), "day" | "hour" | "minute" | "tang") && splits.is_none())
        || mode == "dunhuang" || (mode == "qian" && ex.qian_auto);
    if draws_randomly && ex.cast_seed.is_none() {
        ex.cast_seed = Some(json!(new_entropy_seed(WUZHAO_ENTROPY_BYTES)?));
    }

    let cal = if let Some(input) = input {
        config::gangzhi_with_boundary(&date, &time, &zone,
            to_int(input.get("after23NewDay"), 1) != 0,
            to_int(input.get("lateZiHourUseNextDay"), 1) != 0)?
    } else {
        config::gangzhi_with_boundary(&date, &time, &zone,
            to_int(param_option(params, options, "after23NewDay"), 1) != 0,
            to_int(param_option(params, options, "lateZiHourUseNextDay"), 1) != 0)?
    };
    let solar_term = jieqi::jq(&date, &time, &zone)?;
    let lunar = cal.lunar.clone();
    let lunar_month = {
        let t = clean_text(lunar.get("農曆月"), "");
        if t.is_empty() {
            "正".to_string()
        } else {
            t.chars().take(1).collect::<String>()
        }
    };

    let calc = calculate(
        &mode,
        &cal.pillars,
        number,
        &solar_term,
        &lunar_month,
        splits.as_deref(),
        &ex,
    )?;

    // raw：以「兆/木鄉/…」为键的十四键字典
    let mut raw = Map::new();
    for p in &calc.positions {
        raw.insert(p.label.clone(), Value::Object(p.raw.clone()));
    }

    let positions = normalize_positions(&raw);

    let mut pan = Map::new();
    pan.insert("source".into(), json!("kinwuzhao"));
    pan.insert("engine".into(), json!("kinwuzhao"));
    pan.insert("mode".into(), Value::String(mode.clone()));
    pan.insert(
        "modeLabel".into(),
        Value::String(mode_label(&mode).to_string()),
    );
    pan.insert("number".into(), json!(number));
    pan.insert("manual".into(), json!(splits.is_some()));
    pan.insert(
        "manualSplits".into(),
        json!(splits.clone().unwrap_or_default()),
    );
    pan.insert(
        "dateStr".into(),
        json!(if date.is_empty() { date.clone() } else { date.clone() }),
    );
    pan.insert("timeStr".into(), json!(time));
    pan.insert("solarTerm".into(), json!(solar_term));
    pan.insert(
        "lunarDate".into(),
        json!({
            "raw": lunar.clone(),
            "text": lunar_text(&lunar),
            "month": lunar_month,
        }),
    );
    pan.insert(
        "ganzhi".into(),
        json!({
            "year": cal.pillars[0], "month": cal.pillars[1],
            "day": cal.pillars[2], "hour": cal.pillars[3],
            "minute": cal.pillars[4],
            "raw": cal.pillars,
        }),
    );
    pan.insert("upperGanzhi".into(), json!(calc.upper));
    pan.insert("lowerGanzhi".into(), json!(calc.lower));
    pan.insert("positions".into(), Value::Array(positions.clone()));
    pan.insert("raw".into(), Value::Object(raw.clone()));
    pan.insert("shifaVariant".into(), json!(ex.shifa_variant));
    pan.insert(
        "shifaVariantLabel".into(),
        json!(shifa_variant_label(&ex.shifa_variant)),
    );
    pan.insert("shifaDetail".into(), calc.detail);
    pan.insert("qianThrows".into(), json!(ex.qian_throws));
    pan.insert("qianAuto".into(), json!(ex.qian_auto));
    if input.is_none() {
        if let Some(seed) = ex.cast_seed.as_ref().filter(|seed| seed.is_string()) {
            // The local workbench stores the draw. StarQue only accepts castSeed on input.
            pan.insert("castSeed".into(), seed.clone());
        }
    }
    pan.insert("zhaoNums".into(), json!(ex.zhao_nums));
    pan.insert("xingshenMonth".into(), json!(ex.xingshen_month));
    pan.insert("mingZhi".into(), json!(ex.ming_zhi));
    pan.insert("gender".into(), json!(ex.gender));
    pan.insert("capabilities".into(), capabilities());
    if let Some(input) = input {
        for (field, target) in [("date", "dateStr"), ("time", "timeStr")] {
            if let Some(value) = input.get(field) { pan.insert(target.into(), value.clone()); }
        }
    }

    // classic（:300）
    let elements: Vec<String> = POSITION_ORDER
        .iter()
        .map(|k| clean_text(raw.get(*k).and_then(|v| v.get("五行")), ""))
        .collect();
    let classic = build_classic(
        &elements,
        &cal.pillars,
        &solar_term,
        &lunar,
        &ex,
    );
    pan.insert("classic".into(), classic.clone());

    let mut sections = build_sections(&pan, &positions, input.is_some());
    sections.extend(build_classic_rows(&classic));
    pan.insert("sections".into(), Value::Array(sections));
    let snapshot = build_snapshot(&pan);
    pan.insert("snapshot".into(), Value::String(snapshot));
    Ok(Value::Object(pan))
}

/// :300 `_build_classic`。
fn build_classic(
    elements: &[String],
    ganzhi: &[String],
    solar_term: &str,
    lunar: &Value,
    ex: &Extras,
) -> Value {
    if elements.is_empty() || elements[0].is_empty() {
        return Value::Null;
    }
    let mut opts = Map::new();
    opts.insert("xingshenMonth".into(), json!(ex.xingshen_month));
    opts.insert("mingZhi".into(), json!(ex.ming_zhi));
    opts.insert("gender".into(), json!(ex.gender));
    let mut classic = classics::enrich(
        elements,
        ganzhi,
        solar_term,
        lunar_month_num(lunar),
        &opts,
    );
    let Some(cm) = classic.as_object_mut() else {
        return Value::Null;
    };
    // shensha_map：name → item
    let mut shensha_map = Map::new();
    if let Some(items) = cm
        .get("shensha")
        .and_then(|v| v.get("items"))
        .and_then(|v| v.as_array())
    {
        for item in items {
            let name = clean_text(item.get("name"), "");
            if !name.is_empty() {
                shensha_map.insert(name, item.clone());
            }
        }
    }
    let zhao_najia: Vec<String> = cm
        .get("positions")
        .and_then(|v| v.as_array())
        .and_then(|a| a.first())
        .and_then(|p| p.get("najia"))
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .map(|it| clean_text(it.get("branch"), ""))
                .collect()
        })
        .unwrap_or_default();
    let beasts: Vec<String> = cm
        .get("positions")
        .and_then(|v| v.as_array())
        .map(|a| a.iter().map(|p| clean_text(p.get("beast"), "")).collect())
        .unwrap_or_default();
    let wangshuai_map = cm
        .get("qi")
        .and_then(|v| v.get("map"))
        .and_then(|v| v.as_object())
        .cloned()
        .unwrap_or_default();
    let kongwang: Vec<String> = cm
        .get("najia")
        .and_then(|v| v.get("kongwang"))
        .and_then(|v| v.get("branches"))
        .and_then(|v| v.as_array())
        .map(|a| a.iter().map(|x| format_value(x)).collect())
        .unwrap_or_default();
    // webwuzhaosrv.py:1003：options={'zhaoNajiaBranches': zhao_najia}
    let mut lz_opts: Map<String, Value> = Map::new();
    lz_opts.insert(
        "zhaoNajiaBranches".into(),
        Value::Array(zhao_najia.iter().map(|x| Value::String(x.clone())).collect()),
    );
    let lz = leizhan::leizhan(
        &clean_text(cm.get("zhaoElem"), ""),
        &clean_text(cm.get("zhiElem"), ""),
        elements,
        ganzhi,
        &clean_text(cm.get("season"), ""),
        &beasts,
        &shensha_map,
        &wangshuai_map,
        &clean_text(cm.get("xun"), ""),
        &kongwang,
        &lz_opts,
    );
    cm.insert("leizhan".into(), lz);
    cm.insert(
        "leizhanOrder".into(),
        Value::Array(
            leizhan::men_order()
                .iter()
                .map(|x| Value::String(x.to_string()))
                .collect(),
        ),
    );
    Value::Object(cm.clone())
}

/// 供 crate 外部（契约层）直接调用：`pan` 的薄封装。
pub fn pan_params(params: &Value, options: &Map<String, Value>) -> Result<Value, String> {
    pan(params, Some(options))
}

/// 暴露给测试/调试：数据表模块名与项数。
pub fn table_stats() -> Value {
    json!({
        "classics": tables::map("classics", "SHENG").map(|m| m.len()).unwrap_or(0),
        "duanci": tables::list("duanci", "RU_HE_FANG").len(),
    })
}

/// 旧的内部工具：`engine::Position` → 归一化条目（测试可直接用）。
pub fn positions_of(raw: &Map<String, Value>) -> Vec<Value> {
    normalize_positions(raw)
}
