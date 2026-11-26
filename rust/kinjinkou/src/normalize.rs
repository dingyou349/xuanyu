//! `webjinkousrv.py` `_normalize`/`_build_sections`/`_row` 逐字移植。

use crate::{GAN, ZHI};
use serde_json::{json, Map, Value};

fn clean_text(v: &Value, default: &str) -> String {
    if v.is_null() {
        return default.to_string();
    }
    let t = match v {
        Value::String(s) => s.clone(),
        Value::Number(n) => n.to_string(),
        Value::Bool(b) => b.to_string(),
        _ => String::new(),
    };
    let t = t.trim();
    if t.is_empty() {
        return default.to_string();
    }
    t.replace("None", "").trim().to_string()
}

/// `_branch`：串中第一个地支字。
pub fn first_branch(text: &str) -> Option<String> {
    for ch in text.chars() {
        if ZHI.contains(&ch.to_string().as_str()) {
            return Some(ch.to_string());
        }
    }
    None
}

fn branch_of(v: &Value, default: &str) -> String {
    for ch in clean_text(v, "").chars() {
        if ZHI.contains(&ch.to_string().as_str()) {
            return ch.to_string();
        }
    }
    default.to_string()
}

fn gan_of(v: &Value, default: &str) -> String {
    for ch in clean_text(v, "").chars() {
        if GAN.contains(&ch.to_string().as_str()) {
            return ch.to_string();
        }
    }
    default.to_string()
}

fn parse_ganzhi_name(v: &Value) -> Value {
    let text = clean_text(v, "");
    let mut name = String::new();
    if let (Some(a), Some(b)) = (text.find('（'), text.find('）')) {
        if a < b {
            name = text[a + '（'.len_utf8()..b].trim().to_string();
        }
    }
    let mut plain = String::new();
    let mut skip = false;
    for ch in text.chars() {
        if ch == '（' {
            skip = true;
        } else if ch == '）' && skip {
            skip = false;
        } else if !skip {
            plain.push(ch);
        }
    }
    json!({
        "gan": gan_of(&Value::String(plain.clone()), ""),
        "branch": branch_of(&Value::String(plain.clone()), ""),
        "ganZhi": plain,
        "name": name,
    })
}

fn sign_of(yinyang: &str) -> &'static str {
    match yinyang {
        "阳" => "+",
        "阴" => "-",
        _ => "",
    }
}

fn nayin(v: &Value) -> String {
    let t = clean_text(v, "");
    t.strip_prefix("纳音").unwrap_or(&t).to_string()
}

fn extract_ganzhi(text: &str) -> Value {
    let cleaned = clean_text(&Value::String(text.to_string()), "").replace("干支：", "");
    let head = cleaned.split("空亡：").next().unwrap_or("");
    let parts: Vec<&str> = head.split(' ').collect();
    let get = |i: usize| parts.get(i).copied().unwrap_or("");
    json!({"year": get(0), "month": get(1), "day": get(2), "time": get(3)})
}

fn row(label: &str, src: &Value) -> Value {
    let parsed = parse_ganzhi_name(&src["干支"]);
    let element = clean_text(&src["五行"], "");
    let yinyang = clean_text(&src["阴阳"], "");
    let sign = sign_of(&yinyang);
    let power_state = clean_text(&src["旺衰"], "");
    let mut gan = crate::sv(&parsed["gan"]);
    let mut content = {
        let b = crate::sv(&parsed["branch"]);
        if b.is_empty() { crate::sv(&parsed["ganZhi"]) } else { b }
    };
    if label == "人元" || label == "地分" {
        let gz = crate::sv(&parsed["ganZhi"]);
        if !gz.is_empty() {
            content = gz;
        }
        gan = String::new();
    }
    let power = if !element.is_empty() || !sign.is_empty() || !power_state.is_empty() {
        format!("{element}{sign}{power_state}")
    } else {
        "—".to_string()
    };
    let shenjiang = crate::sv(&parsed["name"]);
    json!({
        "label": label,
        "gan": if gan.is_empty() { "-".into() } else { gan },
        "content": if content.is_empty() { "—".into() } else { content },
        "ganZhi": crate::sv(&parsed["ganZhi"]),
        "branch": crate::sv(&parsed["branch"]),
        "shenjiang": if shenjiang.is_empty() { "-".into() } else { shenjiang },
        "element": element,
        "yinYang": yinyang,
        "sign": sign,
        "season": power_state,
        "power": power,
        "nayin": nayin(&src["纳音"]),
        "isYong": clean_text(&src["用神"], "") == "用",
        "raw": src,
    })
}

fn mk_row(label: &str, value: Value) -> Value {
    json!({"label": label, "value": value})
}

fn build_sections(normalized: &Value) -> Value {
    let z = &normalized["ganzhi"];
    let qike = vec![
        mk_row("占时", normalized["zhanshi"].clone()),
        mk_row("月将", normalized["yuejiang"].clone()),
        mk_row("地分", normalized["difen"].clone()),
        mk_row("四大空亡", normalized["siDaKong"].clone()),
        mk_row("年柱", z["year"].clone()),
        mk_row("月柱", z["month"].clone()),
        mk_row("日柱", z["day"].clone()),
        mk_row("时柱", z["time"].clone()),
    ];
    let mut sanpan = Vec::new();
    for item in normalized["plates"].as_array().cloned().unwrap_or_default() {
        sanpan.push(mk_row(
            &crate::sv(&item["di"]),
            json!(format!(
                "天盘{} 将神{} 神盘{} 贵神{}",
                crate::sv(&item["tian"]),
                crate::sv(&item["jiang"]),
                crate::sv(&item["shen"]),
                crate::sv(&item["gui"])
            )),
        ));
    }
    let mut sike = Vec::new();
    for item in normalized["rows"].as_array().cloned().unwrap_or_default() {
        let gz = crate::sv(&item["ganZhi"]);
        let head = if gz.is_empty() { crate::sv(&item["content"]) } else { gz };
        let yong = if item["isYong"].as_bool().unwrap_or(false) { " 用" } else { "" };
        sike.push(mk_row(
            &crate::sv(&item["label"]),
            json!(format!(
                "{head} {} {}{yong}",
                crate::sv(&item["shenjiang"]),
                crate::sv(&item["power"])
            )
            .trim()
            .to_string()),
        ));
    }
    json!([
        {"title": "起课", "rows": qike},
        {"title": "三盘", "rows": sanpan},
        {"title": "四课", "rows": sike},
    ])
}

/// `webjinkousrv._normalize(raw, text, data)`；data = {date,time,realSunTime,jiedelta,difen,yuejiang,zhanshi}
pub fn normalize_result(raw: &Value, text: &str, data: &Value) -> Value {
    let zhanshi = if raw["占时"].is_object() { raw["占时"].clone() } else { json!({}) };
    let pan = if raw["盘"].is_object() { raw["盘"].clone() } else { json!({}) };
    let ke = if raw["课"].is_object() { raw["课"].clone() } else { json!({}) };
    let ganzhi_text = if zhanshi["占时"].is_object() {
        clean_text(&zhanshi["占时"]["干支"], "")
    } else {
        String::new()
    };
    let ganzhi = extract_ganzhi(&ganzhi_text);
    let rows: Vec<Value> = ["人元", "贵神", "将神", "地分"]
        .iter()
        .map(|l| {
            let src = if ke[l].is_object() { ke[l].clone() } else { json!({}) };
            row(l, &src)
        })
        .collect();
    let yong = rows.iter().find(|r| r["isYong"].as_bool().unwrap_or(false)).cloned();
    let mut plates = Vec::new();
    for idx in 1..=12i64 {
        let item = if pan[idx.to_string().as_str()].is_object() {
            pan[idx.to_string().as_str()].clone()
        } else {
            json!({})
        };
        plates.push(json!({
            "index": idx,
            "di": clean_text(&item["地盘"], ""),
            "tian": clean_text(&item["天盘"], ""),
            "jiang": clean_text(&item["将神"], ""),
            "shen": clean_text(&item["神盘"], ""),
            "gui": clean_text(&item["贵神"], ""),
        }));
    }
    let difen_fallback = rows
        .iter()
        .find(|r| r["label"].as_str() == Some("地分"))
        .map(|r| crate::sv(&r["content"]))
        .unwrap_or_default();
    let difen = {
        let d = clean_text(&data["difen"], "");
        if d.is_empty() { difen_fallback } else { d }
    };
    let yuejiang = if zhanshi["月将"].is_object() {
        clean_text(&zhanshi["月将"]["干支"], "")
    } else {
        clean_text(&data["yuejiang"], "")
    };
    let zhanshi_v = {
        let d = clean_text(&data["zhanshi"], "");
        if d.is_empty() { branch_of(&ganzhi["time"], "") } else { d }
    };
    let si_da_kong = clean_text(&zhanshi["四大空亡"], "无");
    let mut n = Map::new();
    n.insert("source".into(), json!("kinjinkou"));
    n.insert("dateStr".into(), json!(clean_text(&data["date"], "")));
    n.insert("timeStr".into(), json!(clean_text(&data["time"], "")));
    n.insert("realSunTime".into(), json!(clean_text(&data["realSunTime"], "")));
    n.insert("jiedelta".into(), json!(clean_text(&data["jiedelta"], "")));
    n.insert("difen".into(), json!(difen));
    n.insert("yuejiang".into(), json!(yuejiang));
    n.insert("zhanshi".into(), json!(zhanshi_v));
    n.insert("siDaKong".into(), json!(if si_da_kong.is_empty() { "无".into() } else { si_da_kong }));
    n.insert("xunKong".into(), json!(""));
    n.insert("ganzhi".into(), ganzhi);
    n.insert("rows".into(), Value::Array(rows));
    n.insert(
        "yongYao".into(),
        json!({
            "label": yong.as_ref().map(|y| crate::sv(&y["label"])).unwrap_or_default(),
            "sign": yong.as_ref().map(|y| crate::sv(&y["sign"])).unwrap_or_default(),
            "reason": if yong.is_some() { "由 kinjinkou 阴阳用神规则判定".to_string() } else { String::new() },
        }),
    );
    n.insert("plates".into(), Value::Array(plates));
    n.insert("rawText".into(), json!(text));
    n.insert("raw".into(), raw.clone());
    let mut nv = Value::Object(n);
    let sections = build_sections(&nv);
    nv.as_object_mut().unwrap().insert("sections".into(), sections);
    nv
}
