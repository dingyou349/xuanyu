//! `webtaiyisrv._normalize_result` / `_build_sections` / `_build_palace_marks` / `_display_value` 逐字移植。

use serde_json::{json, Map, Value};

const SECTION_LABELS: &[(&str, &str)] = &[
    ("太乙計", "计类"), ("太乙公式類別", "古法公式"), ("公元日期", "公历"), ("干支", "干支"),
    ("農曆", "农历"), ("年號", "年号"), ("紀元", "纪元"), ("太歲", "太岁"), ("局式", "局式"),
    ("命局", "命局"), ("五子元局", "五子元局"), ("陽九", "阳九"), ("百六", "百六"),
    ("太乙落宮", "太乙数"), ("太乙", "太乙"), ("天乙", "天乙"), ("地乙", "地乙"), ("四神", "四神"),
    ("直符", "直符"), ("文昌", "文昌"), ("始擊", "始击"), ("處境", "处境"), ("合神", "合神"), ("計神", "计神"),
    ("定目", "定目"), ("君基", "君基"), ("臣基", "臣基"), ("民基", "民基"), ("五福", "五福"),
    ("帝符", "帝符"), ("太尊", "太尊"), ("飛鳥", "飞鸟"), ("三風", "三风"), ("五風", "五风"),
    ("八風", "八风"), ("大游", "大游"), ("小游", "小游"), ("主算", "主算"), ("主將", "主将"),
    ("主參", "主参"), ("客算", "客算"), ("客將", "客将"), ("客參", "客参"), ("定算", "定算"),
    ("金函玉鏡", "金函玉镜"), ("二十八宿值日", "值日宿"), ("太歲二十八宿", "太岁宿"),
    ("太歲值宿斷事", "太岁宿断"), ("始擊二十八宿", "始击宿"), ("始擊值宿斷事", "始击宿断"),
    ("十天干歲始擊落宮預測", "始击预测"), ("八門值事", "八门值事"), ("八門分佈", "八门分布"),
    ("八宮旺衰", "八宫旺衰"), ("推太乙當時法", "太乙当时法"), ("推主客相闗法", "主客关系"),
    ("推陰陽以占厄會", "阴阳厄会"), ("推三門具不具", "三门"), ("推五將發不發", "五将"),
    ("推多少以占勝負", "胜负"), ("推太乙風雲飛鳥助戰法", "风云飞鸟"), ("推孤單以占成敗", "孤单成败"),
    ("明臣基太乙所主術", "臣基主事"), ("明五福吉算所主術", "五福吉算"), ("明地乙太乙所主術", "地乙主事"),
    ("明天子巡狩之期術", "天子巡狩"), ("明君基太乙所主術", "君基主事"), ("明民基太乙所主術", "民基主事"),
    ("明五福太乙所主術", "五福主事"), ("明天乙太乙所主術", "天乙主事"), ("明值符太乙所主術", "值符主事"),
    ("推雷公入水", "雷公入水"), ("推臨津問道", "临津问道"), ("推獅子反擲", "狮子反掷"),
    ("推白雲捲空", "白云卷空"), ("推猛虎相拒", "猛虎相拒"), ("推白龍得雲", "白龙得云"),
    ("推回軍無言", "回军无言"), ("性別", "性别"), ("出生日期", "出生日期"), ("出生干支", "出生干支"),
    ("安命宮", "命宫"), ("安身宮", "身宫"), ("飛祿", "飞禄"), ("飛馬", "飞马"), ("黑符", "黑符"),
    ("天盤", "天盘"), ("十二命宮排列", "十二命宫"), ("陽九行限", "阳九行限"), ("百六行限", "百六行限"),
    ("出身卦", "出身卦"), ("年卦", "年卦"), ("月卦", "月卦"), ("日卦", "日卦"), ("時卦", "时卦"),
    ("分卦", "分卦"), ("運籌博弈分析", "运筹博弈"),
];

fn label_of(key: &str) -> &str {
    SECTION_LABELS
        .iter()
        .find(|(k, _)| *k == key)
        .map(|(_, v)| *v)
        .unwrap_or(key)
}

fn num_to_gong(n: i64) -> &'static str {
    match n {
        1 => "乾", 2 => "午", 3 => "艮", 4 => "卯", 5 => "中",
        6 => "酉", 7 => "坤", 8 => "子", 9 => "巽",
        _ => "",
    }
}

fn to_int(v: &Value, default: i64) -> i64 {
    match v {
        Value::Null => default,
        Value::Number(n) => n.as_i64().unwrap_or(default),
        Value::String(s) => s.parse().unwrap_or(default),
        _ => default,
    }
}

fn first<'a>(v: &'a Value, default: &'a str) -> Value {
    match v {
        Value::Array(a) if !a.is_empty() => a[0].clone(),
        Value::Null => json!(default),
        other => other.clone(),
    }
}

fn string_of(v: &Value) -> String {
    match v {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

fn clean_text(v: &Value) -> String {
    let text = string_of(v).trim().to_string();
    if text.is_empty() {
        return String::new();
    }
    text.replace("得None", "未得").replace("None", "未得")
}

fn format_lunar(v: &Value) -> String {
    if let Value::Object(m) = v {
        let mut out = String::new();
        let y = m.get("年").map(string_of).unwrap_or_default();
        let mo = m.get("月").map(string_of).unwrap_or_default();
        let d = m.get("日").map(string_of).unwrap_or_default();
        if !y.is_empty() {
            out += &format!("{y}年");
        }
        if !mo.is_empty() {
            out += &format!("{mo}月");
        }
        if !d.is_empty() {
            out += &format!("{d}日");
        }
        return out;
    }
    clean_text(v)
}

fn sanitize_reign(v: &Value) -> String {
    let t = clean_text(v);
    if t.contains("中華人民共和國") || t.contains("中华人民共和国") {
        "无".into()
    } else {
        t
    }
}

fn compact_pair(key: &str, value: &Value) -> String {
    let val = display_value(value, None);
    if val.is_empty() {
        return String::new();
    }
    let key_text = clean_text(&json!(key));
    if key_text.chars().count() <= 2 && val.chars().count() <= 4 {
        format!("{key_text}{val}")
    } else {
        format!("{key_text}：{val}")
    }
}

const PALACE_LABELS: &[&str] = &[
    "太乙落宮", "五福", "飛鳥", "三風", "五風", "八風", "大游", "小游", "主將", "主參", "客將", "客參",
];

fn palace_of(v: &Value) -> String {
    let v = match v {
        Value::Array(_) => first(v, ""),
        other => other.clone(),
    };
    if let Some(n) = v.as_i64() {
        return num_to_gong(n).to_string();
    }
    if let Value::String(s) = &v {
        if let Ok(n) = s.parse::<i64>() {
            let g = num_to_gong(n);
            return if g.is_empty() { s.clone() } else { g.to_string() };
        }
        return s.clone();
    }
    string_of(&v)
}

fn calc_num(v: &Value) -> i64 {
    let v = match v {
        Value::Array(a) if !a.is_empty() => &a[0],
        other => other,
    };
    to_int(v, 0)
}

fn display_value(value: &Value, label: Option<&str>) -> String {
    if value.is_null() || value == &json!("") {
        return String::new();
    }
    if label == Some("農曆") {
        return format_lunar(value);
    }
    if label == Some("年號") {
        return sanitize_reign(value);
    }
    if label.is_some_and(|l| PALACE_LABELS.contains(&l)) {
        let palace = palace_of(value);
        let number = calc_num(value);
        if !palace.is_empty() && number != 0 {
            return format!("{palace}宫（{number}）");
        }
        return if !palace.is_empty() { palace } else { clean_text(value) };
    }
    if let Value::Object(m) = value {
        if label == Some("運籌博弈分析") {
            let mut rows = Vec::new();
            for key in ["主方最優純策略", "客方最優純策略", "博弈均衡值", "主方勝率判斷", "八宮旺衰狀態", "古法推主客相闗"] {
                if let Some(v) = m.get(key) {
                    let d = display_value(v, None);
                    rows.push(format!("{}：{d}", label_of(key)));
                }
            }
            if let Some(lp) = m.get("LP最大勝率").and_then(Value::as_object) {
                let t = clean_text(lp.get("建議文字").unwrap_or(&Value::Null));
                if !t.is_empty() {
                    rows.push(t);
                }
            }
            return rows.into_iter().filter(|r| !r.is_empty()).collect::<Vec<_>>().join("；");
        }
        if m.contains_key("文") {
            let mut parts = vec![clean_text(m.get("文").unwrap_or(&Value::Null))];
            let num = m.get("數");
            if !num.is_none() && num != Some(&json!("")) && !num.unwrap().is_null() {
                parts.push(format!("局数{}", string_of(num.unwrap())));
            }
            if let Some(y) = m.get("年") {
                if !y.is_null() {
                    parts.push(clean_text(y));
                }
            }
            for (key, val) in m {
                if key.starts_with("積") {
                    parts.push(format!("{key}{}", string_of(val)));
                }
            }
            return parts.into_iter().filter(|p| !p.is_empty()).collect::<Vec<_>>().join("；");
        }
        if label == Some("金函玉鏡") {
            let mut parts = Vec::new();
            for sub_label in ["門", "星"] {
                if let Some(Value::Object(sub)) = m.get(sub_label) {
                    let row = sub
                        .iter()
                        .map(|(k, v)| compact_pair(k, v))
                        .filter(|s| !s.is_empty())
                        .collect::<Vec<_>>()
                        .join("、");
                    if !row.is_empty() {
                        parts.push(format!("{sub_label}：{row}"));
                    }
                }
            }
            return parts.join("；");
        }
        return m
            .iter()
            .map(|(k, v)| compact_pair(k, v))
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join("、");
    }
    if let Value::Array(a) = value {
        if a.is_empty() {
            return String::new();
        }
        if a.len() == 2 && a[1].is_array() && a[0].is_number() {
            let mut out = vec![clean_text(&a[0])];
            for item in a[1].as_array().unwrap() {
                let d = display_value(item, None);
                if !d.is_empty() {
                    out.push(d);
                }
            }
            return out.join("；");
        }
        return a
            .iter()
            .map(|item| display_value(item, None))
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join("、");
    }
    clean_text(value)
}

fn build_sections(raw: &Map<String, Value>) -> Value {
    let groups: &[(&str, &[&str])] = &[
        ("起盘", &["太乙計", "太乙公式類別", "公元日期", "出生日期", "干支", "出生干支", "農曆", "年號", "紀元", "太歲", "局式", "命局", "五子元局", "陽九", "百六"]),
        ("命法", &["性別", "安命宮", "安身宮", "飛祿", "飛馬", "黑符", "出身卦", "年卦", "月卦", "日卦", "時卦", "分卦"]),
        ("命宫行限", &["天盤", "十二命宮排列", "陽九行限", "百六行限"]),
        ("太乙诸神", &["太乙落宮", "太乙", "天乙", "地乙", "四神", "直符", "文昌", "始擊", "處境", "合神", "計神", "定目", "君基", "臣基", "民基", "五福", "帝符", "太尊", "飛鳥"]),
        ("风游", &["三風", "五風", "八風", "大游", "小游"]),
        ("主客定算", &["主算", "主將", "主參", "客算", "客將", "客參", "定算"]),
        ("八门与宿曜", &["金函玉鏡", "二十八宿值日", "太歲二十八宿", "太歲值宿斷事", "始擊二十八宿", "始擊值宿斷事", "十天干歲始擊落宮預測", "八門值事", "八門分佈", "八宮旺衰"]),
        ("十二神", &["推太乙當時法"]),
        ("断法", &["推三門具不具", "推五將發不發", "推主客相闗法", "推陰陽以占厄會", "明天子巡狩之期術", "明君基太乙所主術", "明臣基太乙所主術", "明民基太乙所主術", "明五福太乙所主術", "明五福吉算所主術", "明天乙太乙所主術", "明地乙太乙所主術", "明值符太乙所主術", "推多少以占勝負", "推太乙風雲飛鳥助戰法", "推孤單以占成敗"]),
        ("七大兵法", &["推雷公入水", "推臨津問道", "推獅子反擲", "推白雲捲空", "推猛虎相拒", "推白龍得雲", "推回軍無言"]),
        ("博弈", &["運籌博弈分析"]),
    ];
    let mut sections = Vec::new();
    for (title, keys) in groups {
        let mut rows = Vec::new();
        for key in *keys {
            if let Some(v) = raw.get(*key) {
                let value = display_value(v, Some(key));
                if !value.is_empty() {
                    rows.push(json!({"label": label_of(key), "value": value, "sourceKey": key}));
                }
            }
        }
        if !rows.is_empty() {
            sections.push(json!({"title": title, "rows": rows}));
        }
    }
    Value::Array(sections)
}

fn build_palace_marks(pan: &Map<String, Value>) -> (Value, Value, Value) {
    let mark_keys: &[(&str, &str)] = &[
        ("太乙", "taiyiPalace"), ("文昌", "skyeyes"), ("太岁", "taishui"), ("合神", "hegod"),
        ("计神", "jigod"), ("始击", "sf"), ("定目", "se"), ("君基", "kingbase"),
        ("臣基", "officerbase"), ("民基", "pplbase"), ("四神", "fgd"), ("天乙", "skyyi"),
        ("地乙", "earthyi"), ("直符", "zhifu"), ("飞符", "flyfu"), ("主大", "homeGeneralPalace"),
        ("主参", "homeVGenPalace"), ("客大", "awayGeneralPalace"), ("客参", "awayVGenPalace"),
        ("定大", "setGeneralPalace"), ("定参", "setVGenPalace"), ("五福", "wufuPalace"),
        ("帝符", "kingfu"), ("太尊", "taijun"), ("飞鸟", "flybird"), ("三风", "threewindPalace"),
        ("五风", "fivewindPalace"), ("八风", "eightwindPalace"), ("大游", "bigyoPalace"),
        ("小游", "smyoPalace"),
    ];
    let gong16 = ["子", "丑", "艮", "寅", "卯", "辰", "巽", "巳", "午", "未", "坤", "申", "酉", "戌", "乾", "亥", "中"];
    let di_zhi = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
    fn alias<'a>(p: &'a str) -> &'a str {
        match p {
            "巽" => "辰", "坤" => "申", "艮" => "丑", "乾" => "亥",
            other => other,
        }
    }
    let mut map16: Map<String, Value> = gong16.iter().map(|p| (p.to_string(), json!([]))).collect();
    let mut map12: Map<String, Value> = di_zhi.iter().map(|b| (b.to_string(), json!([]))).collect();
    let mut marks = Vec::new();
    for (label, key) in mark_keys {
        let palace = pan.get(*key).cloned().unwrap_or(Value::Null);
        marks.push(json!({"label": label, "palace": palace}));
        let p = palace.as_str().unwrap_or("");
        if p.is_empty() {
            continue;
        }
        if let Some(arr) = map16.get_mut(p).and_then(Value::as_array_mut) {
            arr.push(json!(label));
        }
        let branch = alias(p);
        if let Some(arr) = map12.get_mut(branch).and_then(Value::as_array_mut) {
            arr.push(json!(label));
        }
    }
    let palace16: Vec<Value> = gong16
        .iter()
        .map(|p| json!({"palace": p, "items": map16.get(*p).cloned().unwrap_or(json!([]))}))
        .collect();
    let branch12: Vec<Value> = di_zhi
        .iter()
        .map(|b| json!({"branch": b, "items": map12.get(*b).cloned().unwrap_or(json!([]))}))
        .collect();
    (Value::Array(marks), Value::Array(palace16), Value::Array(branch12))
}

const METHOD_SOURCES: &[&str] = &["《太乙統宗寶鑑》", "《太乙金鏡式經》", "《太乙淘金歌》", "《太乙局》"];

/// `webtaiyisrv._normalize_result(raw, data, style, tn, sex)`。
/// data 仅取 date/time/realSunTime/jiedelta（Spring 实际只送 date/time，其余空串）。
pub fn normalize_result(raw: &Value, data: &Map<String, Value>, style: i64, tn: i64, sex: &str) -> Value {
    let mut raw = match raw.clone() {
        Value::Object(m) => m,
        other => {
            let mut m = Map::new();
            m.insert("_".into(), other);
            m
        }
    };
    if raw.contains_key("年號") {
        let v = sanitize_reign(raw.get("年號").unwrap_or(&Value::Null));
        raw.insert("年號".into(), json!(v));
    }
    let ty_num = to_int(raw.get("太乙落宮").unwrap_or(&Value::Null), 0);
    if ty_num != 5 {
        let gong = num_to_gong(ty_num);
        if !gong.is_empty() {
            raw.insert("太乙".into(), json!(gong));
        }
    }
    let kook_src = raw.get("局式").cloned().filter(|v| v.is_object()).or_else(|| raw.get("命局").cloned());
    let kook = kook_src.and_then(|v| v.as_object().cloned()).unwrap_or_default();
    let ganzhi: Vec<Value> = raw
        .get("干支")
        .cloned()
        .filter(|v| v.is_array())
        .or_else(|| raw.get("出生干支").cloned())
        .and_then(|v| v.as_array().cloned())
        .unwrap_or_default();
    let g = |i: usize| ganzhi.get(i).cloned().unwrap_or(json!(""));
    let set_general = {
        let v = calc_num(raw.get("定算").unwrap_or(&Value::Null)) % 10;
        if v == 0 { 5 } else { v }
    };
    let set_vgen = {
        let v = (set_general * 3) % 10;
        if v == 0 { 5 } else { v }
    };
    let method_label = if style == 5 {
        "命法不适用".to_string()
    } else {
        clean_text(raw.get("太乙公式類別").unwrap_or(&Value::Null))
    };
    let method_source = if style == 5 {
        "命法不适用".to_string()
    } else {
        METHOD_SOURCES.get(tn as usize).copied().unwrap_or("").to_string()
    };
    let style_label = if style == 5 {
        "太乙命法".to_string()
    } else {
        clean_text(raw.get("太乙計").unwrap_or(&Value::Null))
    };
    let mut acc_num = 0i64;
    for (key, value) in &kook {
        if key.starts_with("積") {
            acc_num = to_int(value, 0);
            break;
        }
    }
    let get = |k: &str| -> Value { raw.get(k).cloned().unwrap_or(json!("")) };
    let int_or = |k: &str| -> i64 { to_int(raw.get(k).unwrap_or(&Value::Null), 0) };
    let get_d = |k: &str| -> Value { data.get(k).cloned().unwrap_or(json!("")) };
    let mut normalized = Map::new();
    let put = |m: &mut Map<String, Value>, k: &str, v: Value| {
        m.insert(k.to_string(), v);
    };
    put(&mut normalized, "source", json!("kintaiyi"));
    put(&mut normalized, "style", json!(style));
    put(&mut normalized, "styleForPan", json!(if style == 5 { 3 } else { style }));
    put(&mut normalized, "tn", json!(tn));
    put(&mut normalized, "tnForPan", json!(if style == 5 { 0 } else { tn }));
    put(&mut normalized, "sex", json!(sex));
    put(&mut normalized, "zhao", json!(if sex == "女" { "坤造" } else { "乾造" }));
    let date_str = get_d("date");
    put(&mut normalized, "dateStr", if date_str == json!("") { get("出生日期") } else { date_str });
    put(&mut normalized, "timeStr", get_d("time"));
    put(&mut normalized, "realSunTime", get_d("realSunTime"));
    put(&mut normalized, "lunarText", json!(format_lunar(&get("農曆"))));
    put(&mut normalized, "jiedelta", get_d("jiedelta"));
    put(&mut normalized, "methodLabel", json!(method_label));
    put(&mut normalized, "methodSource", json!(method_source));
    put(&mut normalized, "reignYear", json!(sanitize_reign(&get("年號"))));
    put(&mut normalized, "calendarEra", json!(clean_text(&get("紀元"))));
    put(&mut normalized, "ganzhi", json!({
        "year": g(0), "month": g(1), "day": g(2), "time": g(3), "minute": g(4)
    }));
    put(&mut normalized, "raw", Value::Object(raw.clone()));
    put(&mut normalized, "sections", build_sections(&raw));
    put(&mut normalized, "accNum", json!(acc_num));
    put(&mut normalized, "jiyuan", get("紀元"));
    put(&mut normalized, "kook", json!({
        "num": to_int(kook.get("數").unwrap_or(&Value::Null), 0),
        "text": kook.get("文").cloned().unwrap_or(json!("")),
        "year": kook.get("年").cloned().unwrap_or(json!("")),
        "raw": Value::Object(kook),
    }));
    put(&mut normalized, "taishui", get("太歲"));
    put(&mut normalized, "hegod", get("合神"));
    put(&mut normalized, "jigod", get("計神"));
    put(&mut normalized, "sf", get("始擊"));
    put(&mut normalized, "skyeyes", first(&get("文昌"), ""));
    put(&mut normalized, "se", get("定目"));
    put(&mut normalized, "taiyiNum", json!(int_or("太乙落宮")));
    put(&mut normalized, "taiyiPalace", get("太乙"));
    put(&mut normalized, "homeCal", json!(calc_num(&get("主算"))));
    put(&mut normalized, "awayCal", json!(calc_num(&get("客算"))));
    put(&mut normalized, "setCal", json!(calc_num(&get("定算"))));
    put(&mut normalized, "homeGeneral", json!(int_or("主將")));
    put(&mut normalized, "homeVGen", json!(int_or("主參")));
    put(&mut normalized, "awayGeneral", json!(int_or("客將")));
    put(&mut normalized, "awayVGen", json!(int_or("客參")));
    put(&mut normalized, "setGeneral", json!(set_general));
    put(&mut normalized, "setVGen", json!(set_vgen));
    put(&mut normalized, "kingbase", get("君基"));
    put(&mut normalized, "officerbase", get("臣基"));
    put(&mut normalized, "pplbase", get("民基"));
    put(&mut normalized, "fgd", get("四神"));
    put(&mut normalized, "skyyi", get("天乙"));
    put(&mut normalized, "earthyi", get("地乙"));
    put(&mut normalized, "zhifu", get("直符"));
    put(&mut normalized, "flyfu", get("飛符"));
    put(&mut normalized, "wufuNum", json!(int_or("五福")));
    put(&mut normalized, "wufuPalace", json!(palace_of(&get("五福"))));
    put(&mut normalized, "kingfu", get("帝符"));
    put(&mut normalized, "taijun", get("太尊"));
    put(&mut normalized, "flybird", json!(palace_of(&get("飛鳥"))));
    put(&mut normalized, "threewindNum", json!(int_or("三風")));
    put(&mut normalized, "threewindPalace", json!(palace_of(&get("三風"))));
    put(&mut normalized, "fivewindNum", json!(int_or("五風")));
    put(&mut normalized, "fivewindPalace", json!(palace_of(&get("五風"))));
    put(&mut normalized, "eightwindNum", json!(int_or("八風")));
    put(&mut normalized, "eightwindPalace", json!(palace_of(&get("八風"))));
    put(&mut normalized, "bigyoNum", json!(int_or("大游")));
    put(&mut normalized, "bigyoPalace", json!(palace_of(&get("大游"))));
    put(&mut normalized, "smyoNum", json!(int_or("小游")));
    put(&mut normalized, "smyoPalace", json!(palace_of(&get("小游"))));
    put(&mut normalized, "homeGeneralPalace", json!(palace_of(&get("主將"))));
    put(&mut normalized, "homeVGenPalace", json!(palace_of(&get("主參"))));
    put(&mut normalized, "awayGeneralPalace", json!(palace_of(&get("客將"))));
    put(&mut normalized, "awayVGenPalace", json!(palace_of(&get("客參"))));
    put(&mut normalized, "setGeneralPalace", json!(palace_of(&json!(set_general))));
    put(&mut normalized, "setVGenPalace", json!(palace_of(&json!(set_vgen))));
    put(&mut normalized, "eightDoorDuty", get("八門值事"));
    put(&mut normalized, "eightDoorMap", raw.get("八門分佈").cloned().unwrap_or(json!({})));
    put(&mut normalized, "eightPalacePower", raw.get("八宮旺衰").cloned().unwrap_or(json!({})));
    put(&mut normalized, "hostGuestRule", get("推主客相闗法"));
    put(&mut normalized, "options", json!({
        "styleLabel": style_label,
        "methodLabel": method_label,
        "methodSource": method_source,
        "accumLabel": method_label,
        "sexLabel": sex,
    }));
    let (marks, palace16, branch12) = build_palace_marks(&normalized);
    normalized.insert("palaceMarks".into(), marks);
    normalized.insert("palace16".into(), palace16);
    normalized.insert("branch12".into(), branch12);
    Value::Object(normalized)
}
