//! 七政四余 Moira 原生规则与版式层（Qizheng Moira Prop Rule Engine）。
//!
//! 依据：
//! - `spacex.astrostudycn.controller.QizhengMoiraController`
//! - `spacex.astrostudycn.service.QizhengMoiraRuleService`
//! - `spacex.astrostudycn.service.MoiraPropRuleEngine`
//! - `resources/moira_s.prop`
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

const SIGN_IDS: [&str; 12] = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
];

const SIGN_NAMES: [&str; 12] = [
    "白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
];

const SIGN_ZI: [&str; 12] = [
    "戌", "酉", "申", "未", "午", "巳", "辰", "卯", "寅", "丑", "子", "亥",
];

const SIGN_AREAS: [&str; 12] = [
    "降娄", "大梁", "实沉", "鹑首", "鹑火", "鹑尾", "寿星", "大火", "析木", "星纪", "玄枵", "娵訾",
];

const MOIRA_HOUSE_NAMES: [&str; 12] = [
    "命宫", "财帛", "兄弟", "田宅", "男女", "奴仆", "夫妻", "疾厄", "迁移", "官禄", "福德", "相貌",
];

const MOIRA_STAR_HOUSES: [&str; 12] = [
    "命宫", "相貌", "福德", "官禄", "迁移", "疾厄", "夫妻", "奴仆", "男女", "田宅", "兄弟", "财帛",
];

const PLANET_ORDER: [&str; 11] = [
    "Sun",
    "Moon",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "North Node",
    "South Node",
    "Purple Clouds",
    "Dark Moon",
];

const QIZHENG: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];

const GOOD_GODS: [&str; 17] = [
    "禄勋", "文昌", "天喜", "国印", "天德", "天贵", "岁驾", "斗杓", "驿马", "红鸾", "解神", "玉贵",
    "紫微", "华盖", "卦气", "唐符", "天厨",
];

const BAD_GODS: [&str; 21] = [
    "大耗", "剑锋", "飞廉", "病符", "死符", "天雄", "天哭", "天狗", "地耗", "天耗", "阳刃", "劫杀",
    "的杀", "空亡", "天空", "孤辰", "寡宿", "咸池", "亡神", "六害", "血刃",
];

fn planet_name(id: &str) -> &'static str {
    match id {
        "Sun" => "日",
        "Moon" => "月",
        "Mercury" => "水",
        "Venus" => "金",
        "Mars" => "火",
        "Jupiter" => "木",
        "Saturn" => "土",
        "North Node" => "罗",
        "South Node" => "计",
        "Purple Clouds" => "炁",
        "Dark Moon" => "孛",
        "Pars Fortuna" => "福",
        "Asc" => "升",
        "MC" => "顶",
        "LifeMasterDeg74" => "命度",
        _ => "星",
    }
}

fn ruler_of(sign: &str) -> &'static str {
    match sign {
        "Aries" => "Mars",
        "Taurus" => "Venus",
        "Gemini" => "Mercury",
        "Cancer" => "Moon",
        "Leo" => "Sun",
        "Virgo" => "Mercury",
        "Libra" => "Venus",
        "Scorpio" => "Mars",
        "Sagittarius" => "Jupiter",
        "Capricorn" => "Saturn",
        "Aquarius" => "Saturn",
        "Pisces" => "Jupiter",
        _ => "",
    }
}

fn exalt_of(sign: &str) -> &'static str {
    match sign {
        "Aries" => "Sun",
        "Taurus" => "Moon",
        "Cancer" => "Jupiter",
        "Virgo" => "Mercury",
        "Libra" => "Saturn",
        "Capricorn" => "Mars",
        "Pisces" => "Venus",
        _ => "",
    }
}

fn exile_of(sign: &str) -> &'static str {
    match sign {
        "Aries" => "Venus",
        "Taurus" => "Mars",
        "Gemini" => "Jupiter",
        "Cancer" => "Saturn",
        "Leo" => "Saturn",
        "Virgo" => "Jupiter",
        "Libra" => "Mars",
        "Scorpio" => "Venus",
        "Sagittarius" => "Mercury",
        "Capricorn" => "Moon",
        "Aquarius" => "Sun",
        "Pisces" => "Mercury",
        _ => "",
    }
}

fn fall_of(sign: &str) -> &'static str {
    match sign {
        "Aries" => "Saturn",
        "Virgo" => "Venus",
        "Libra" => "Sun",
        "Scorpio" => "Moon",
        "Capricorn" => "Jupiter",
        "Pisces" => "Mercury",
        _ => "",
    }
}

fn dignity(id: &str, sign: &str) -> &'static str {
    if id == ruler_of(sign) {
        "入垣"
    } else if id == exalt_of(sign) {
        "升殿"
    } else if id == exile_of(sign) {
        "失垣"
    } else if id == fall_of(sign) {
        "落陷"
    } else {
        "平"
    }
}

fn wrap(val: i64, size: i64) -> usize {
    let v = val % size;
    let res = if v < 0 { v + size } else { v };
    res as usize
}

fn normalize_degree(val: f64) -> f64 {
    let d = val % 360.0;
    if d < 0.0 {
        d + 360.0
    } else {
        d
    }
}

fn sign_index(lon: f64) -> usize {
    wrap((normalize_degree(lon) / 30.0).floor() as i64, 12)
}

fn degree_text(lon: f64) -> String {
    let val = normalize_degree(lon);
    let s_idx = sign_index(val);
    let in_sign = val - (s_idx as f64) * 30.0;
    let deg = in_sign.floor() as i64;
    let min = ((in_sign - deg as f64) * 60.0).floor() as i64;
    format!("{}度{}分", deg, min)
}

fn zi_to_sign(zi: &str) -> Option<usize> {
    SIGN_ZI.iter().position(|&s| s == zi)
}

fn position(obj: Option<&Value>, display_ecliptic: bool) -> f64 {
    let Some(obj) = obj else { return 0.0 };
    if display_ecliptic {
        if let Some(lon) = obj.get("lon") {
            return original::number(lon, 0.0);
        }
    }
    if let Some(ra) = obj.get("ra") {
        return original::number(ra, 0.0);
    }
    if let Some(lon) = obj.get("lon") {
        return original::number(lon, 0.0);
    }
    if let Some(sign) = obj.get("sign").and_then(Value::as_str) {
        if let Some(pos) = SIGN_IDS.iter().position(|&s| s == sign) {
            let signlon = obj
                .get("signlon")
                .map(|v| original::number(v, 0.0))
                .unwrap_or(0.0);
            return (pos as f64) * 30.0 + signlon;
        }
    }
    obj.get("signlon")
        .map(|v| original::number(v, 0.0))
        .unwrap_or(0.0)
}

fn point(label: &str, obj: Option<&Value>, lon: f64, sign_idx: usize, house_name: &str) -> Value {
    let source_id = obj
        .and_then(|o| o.get("id"))
        .and_then(Value::as_str)
        .unwrap_or("");
    json!({
        "label": label,
        "sourceId": source_id,
        "longitude": (lon * 10000.0).round() / 10000.0,
        "degreeText": degree_text(lon),
        "sign": SIGN_IDS[sign_idx],
        "signName": SIGN_NAMES[sign_idx],
        "zi": SIGN_ZI[sign_idx],
        "area": SIGN_AREAS[sign_idx],
        "moiraHouse": house_name,
    })
}

fn guolao_hour_branch(params: &Value) -> usize {
    let time = params
        .get("time")
        .and_then(Value::as_str)
        .unwrap_or("12:00:00");
    let hour = time
        .split(':')
        .next()
        .and_then(|s| s.trim().parse::<i64>().ok())
        .unwrap_or(12);
    wrap((hour + 1) / 2, 12)
}

fn format_god_name(name: &str) -> String {
    let s = name.replace(|c: char| c.is_whitespace(), "");
    if s.is_empty() {
        return String::new();
    }
    let base = s.split(['/', '／']).next().unwrap_or(&s);
    match base {
        "天乙贵人" => "天贵".to_string(),
        "玉堂贵人" => "玉贵".to_string(),
        other => other.to_string(),
    }
}

pub fn analyze(
    chart_obj: &Value,
    params: &Value,
    transit_chart_obj: Option<&Value>,
    transit_params: Option<&Value>,
) -> Result<Value, String> {
    if chart_obj.is_null() || !chart_obj.is_object() {
        return Err("miss.qizheng.chartObj".to_string());
    }

    let chart = chart_obj.get("chart").unwrap_or(chart_obj);
    let display_ecliptic = chart.get("displayCoord").and_then(Value::as_str) == Some("ecliptic");

    let empty_arr = vec![];
    let objects = chart
        .get("objects")
        .and_then(Value::as_array)
        .unwrap_or(&empty_arr);
    let houses = chart
        .get("houses")
        .and_then(Value::as_array)
        .unwrap_or(&empty_arr);

    let mut by_id: HashMap<&str, &Value> = HashMap::new();
    for obj in objects {
        if let Some(id) = obj.get("id").and_then(Value::as_str) {
            by_id.insert(id, obj);
        }
    }

    let mut house_by_id: HashMap<&str, &Value> = HashMap::new();
    for h in houses {
        if let Some(id) = h.get("id").and_then(Value::as_str) {
            house_by_id.insert(id, h);
        }
    }

    let raw_life_mode = params
        .get("guolaoLifeMode")
        .and_then(Value::as_str)
        .unwrap_or("asc");
    let life_mode = if matches!(raw_life_mode, "yumao" | "cotrans" | "gumao")
        || (raw_life_mode.chars().count() == 1
            && "子丑寅卯辰巳午未申酉戌亥".contains(raw_life_mode))
    {
        raw_life_mode
    } else {
        "asc"
    };
    let life_master_first = matches!(life_mode, "yumao" | "cotrans" | "gumao")
        || (life_mode.chars().count() == 1 && "子丑寅卯辰巳午未申酉戌亥".contains(life_mode));

    let life_obj = if life_master_first {
        by_id
            .get("LifeMasterDeg74")
            .or_else(|| by_id.get("Asc"))
            .or_else(|| by_id.get("Sun"))
            .copied()
    } else {
        by_id
            .get("Asc")
            .or_else(|| by_id.get("LifeMasterDeg74"))
            .or_else(|| by_id.get("Sun"))
            .copied()
    };
    let self_obj = by_id
        .get("Moon")
        .or_else(|| by_id.get("LifeMasterDeg74"))
        .or_else(|| by_id.get("Asc"))
        .copied();

    let life_lon = normalize_degree(position(life_obj, display_ecliptic));
    let life_sign_index = sign_index(life_lon);

    let moon_lon = normalize_degree(position(self_obj, display_ecliptic));
    let moon_sign_index = sign_index(moon_lon);

    let body_mode = params
        .get("guolaoBodyMode")
        .and_then(Value::as_str)
        .unwrap_or("taiyin");
    let custom_body_idx = zi_to_sign(body_mode);
    let (self_sign_index, self_lon) = if body_mode == "youjin" {
        let hour_branch = guolao_hour_branch(params);
        let s_idx = wrap(moon_sign_index as i64 + 9 - hour_branch as i64, 12);
        (s_idx, (s_idx as f64) * 30.0)
    } else if let Some(cb_idx) = custom_body_idx {
        (cb_idx, (cb_idx as f64) * 30.0)
    } else {
        (moon_sign_index, moon_lon)
    };

    let life_mode_name = match life_mode {
        "yumao" => "日出安命",
        "cotrans" => "赤黄转换",
        "gumao" => "遇卯安命(古法)",
        m if m.chars().count() == 1 && "子丑寅卯辰巳午未申酉戌亥".contains(m) => {
            "自定命宫"
        }
        _ => "占星上升",
    };
    let life_mode_name = if life_mode_name == "自定命宫" {
        format!("自定命宫·{life_mode}")
    } else {
        life_mode_name.to_string()
    };

    // 12 Moira houses
    let mut moira_houses = Vec::with_capacity(12);
    for i in 0..12 {
        let idx = wrap((life_sign_index + i) as i64, 12);
        moira_houses.push(json!({
            "index": i + 1,
            "name": MOIRA_HOUSE_NAMES[i],
            "moiraStarHouse": MOIRA_STAR_HOUSES[wrap((idx + 2) as i64, 12)],
            "sign": SIGN_IDS[idx],
            "signName": SIGN_NAMES[idx],
            "zi": SIGN_ZI[idx],
            "area": SIGN_AREAS[idx],
        }));
    }

    // Planet rows
    let mut planets = Vec::new();
    let mut p_house = HashMap::new();
    let mut by_house: HashMap<usize, Vec<&str>> = HashMap::new();

    for id in PLANET_ORDER {
        if let Some(obj) = by_id.get(id) {
            let lon = normalize_degree(position(Some(obj), display_ecliptic));
            let idx = sign_index(lon);
            let sign_str = obj
                .get("sign")
                .and_then(Value::as_str)
                .unwrap_or(SIGN_IDS[idx]);
            let speed = obj
                .get("lonspeed")
                .map(|v| original::number(v, 0.0))
                .unwrap_or(0.0);
            let house_idx = wrap((idx as i64) - (life_sign_index as i64), 12) + 1;
            let house_name = MOIRA_HOUSE_NAMES[house_idx - 1];
            let name = planet_name(id);
            let horosa_house = obj.get("house").and_then(Value::as_str).unwrap_or("");
            let kind = if QIZHENG.contains(&id) {
                "七政"
            } else {
                "四余"
            };

            p_house.insert(id, house_idx);
            by_house.entry(house_idx).or_default().push(name);

            planets.push(json!({
                "id": id,
                "name": name,
                "longitude": (lon * 10000.0).round() / 10000.0,
                "degreeText": degree_text(lon),
                "sign": sign_str,
                "signName": SIGN_NAMES[idx],
                "zi": SIGN_ZI[idx],
                "su28": obj.get("su28").and_then(Value::as_str).unwrap_or(""),
                "speed": (speed * 1000000.0 + 0.5).floor() / 1000000.0,
                "retrograde": speed < 0.0,
                "moiraHouse": house_name,
                "moiraHouseIndex": house_idx,
                "dignity": dignity(id, sign_str),
                "horosaHouse": house_by_id.get(horosa_house).and_then(|h| h.get("id")).and_then(Value::as_str).unwrap_or(horosa_house),
                "kind": kind,
            }));
        }
    }

    // Anchors
    let anchors = json!({
        "life": point("命度", life_obj, life_lon, life_sign_index, MOIRA_HOUSE_NAMES[0]),
        "self": point("身度", self_obj, self_lon, self_sign_index, MOIRA_HOUSE_NAMES[wrap((self_sign_index as i64) - (life_sign_index as i64), 12)]),
        "lifeSignIndex": life_sign_index,
        "lifeSignName": SIGN_NAMES[life_sign_index],
        "lifeZi": SIGN_ZI[life_sign_index],
        "lifeMode": life_mode,
        "lifeModeName": life_mode_name,
    });

    // God hits from chart.nongli / chart_obj.nongli
    let mut god_hits = Vec::new();
    let nongli = chart.get("nongli").or_else(|| chart_obj.get("nongli"));
    let zi_gods = nongli
        .and_then(|n| n.get("bazi"))
        .and_then(|b| b.get("guolaoGods"))
        .and_then(|g| g.get("ziGods"));

    if let Some(zg_map) = zi_gods.and_then(Value::as_object) {
        for i in 0..12 {
            let s_idx = wrap((life_sign_index + i) as i64, 12);
            let zi = SIGN_ZI[s_idx];
            if let Some(one) = zg_map.get(zi).and_then(Value::as_object) {
                let extract_gods = |key: &str| -> Vec<String> {
                    let mut seen = HashSet::new();
                    let mut res = Vec::new();
                    if let Some(arr) = one.get(key).and_then(Value::as_array) {
                        for item in arr {
                            if let Some(s) = item.as_str() {
                                let f = format_god_name(s);
                                if !f.is_empty() && seen.insert(f.clone()) {
                                    res.push(f);
                                }
                            }
                        }
                    }
                    res
                };
                let good = extract_gods("goodGods");
                let neutral = extract_gods("neutralGods");
                let bad = extract_gods("badGods");
                let tai = extract_gods("taisuiGods");
                let important_good: Vec<String> = good
                    .iter()
                    .filter(|g| GOOD_GODS.contains(&g.as_str()))
                    .cloned()
                    .collect();
                let important_bad: Vec<String> = bad
                    .iter()
                    .filter(|g| BAD_GODS.contains(&g.as_str()))
                    .cloned()
                    .collect();

                if !good.is_empty() || !neutral.is_empty() || !bad.is_empty() || !tai.is_empty() {
                    god_hits.push(json!({
                        "house": MOIRA_HOUSE_NAMES[i],
                        "houseIndex": i + 1,
                        "signName": SIGN_NAMES[s_idx],
                        "zi": zi,
                        "goodGods": good,
                        "neutralGods": neutral,
                        "badGods": bad,
                        "taisuiGods": tai,
                        "importantGood": important_good,
                        "importantBad": important_bad,
                    }));
                }
            }
        }
    }

    let native_rules = original::build(
        chart_obj,
        params,
        transit_chart_obj,
        transit_params,
        life_sign_index,
        display_ecliptic,
    );
    if let Some(native_gods) = native_rules["birthGodHits"]
        .as_array()
        .filter(|rows| !rows.is_empty())
    {
        god_hits = native_gods.clone();
    }

    // Pattern hints
    let mut pattern_hints = Vec::new();
    let sun_h = p_house.get("Sun").copied();
    let moon_h = p_house.get("Moon").copied();
    if let (Some(s), Some(m)) = (sun_h, moon_h) {
        if (s == 12 && m == 2) || (s == 2 && m == 12) {
            pattern_hints.push(json!({"name":"日月夹命","level":"good","detail":"日月分居命宫前后，按 Horosa 近似规则作提示。"}));
        }
        if (s == 5 && m == 9) || (s == 9 && m == 5) {
            pattern_hints.push(json!({"name":"日月拱命","level":"good","detail":"日月在三方拱照命宫，按 Horosa 近似规则作提示。"}));
        }
    }

    let remainders = ["North Node", "South Node", "Purple Clouds", "Dark Moon"];
    let rem_houses: HashSet<usize> = remainders
        .iter()
        .filter_map(|id| p_house.get(id).copied())
        .collect();
    if rem_houses.len() == 4 {
        pattern_hints.push(json!({"name":"四余独步","level":"good","detail":"炁、孛、罗、计分居四宫，按 Horosa 近似规则作提示。"}));
    }

    for h_idx in 1..=12 {
        if let Some(names) = by_house.get(&h_idx).filter(|names| names.len() >= 3) {
            pattern_hints.push(json!({
                "name": "政余聚宫",
                "level": "notice",
                "detail": format!("{}见{}，宜细看同宫生克与神煞。", MOIRA_HOUSE_NAMES[h_idx - 1], names.join("、")),
            }));
        }
    }

    let check_pair = |hints: &mut Vec<Value>, a: &str, b: &str, name: &str, detail: &str| {
        if let (Some(ha), Some(hb)) = (p_house.get(a), p_house.get(b)) {
            if ha == hb {
                hints.push(json!({"name": name, "level": "good", "detail": detail}));
            }
        }
    };
    check_pair(
        &mut pattern_hints,
        "Mercury",
        "Venus",
        "金水相涵",
        "金水同宫，按 Horosa 近似规则作提示。",
    );
    check_pair(
        &mut pattern_hints,
        "Mars",
        "Saturn",
        "火土高强",
        "火土同宫，按 Horosa 近似规则作提示。",
    );
    check_pair(
        &mut pattern_hints,
        "Jupiter",
        "Purple Clouds",
        "木炁连枝",
        "木炁同宫，按 Horosa 近似规则作提示。",
    );

    for row in &god_hits {
        if row.get("houseIndex").and_then(Value::as_i64) == Some(1) {
            let ig = row
                .get("importantGood")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            let ib = row
                .get("importantBad")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            if !ig.is_empty() {
                let s = ig
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join("、");
                pattern_hints.push(
                    json!({"name":"命临吉曜","level":"good","detail":format!("命宫见{}。", s)}),
                );
            }
            if !ib.is_empty() {
                let s = ib
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
                    .join("、");
                pattern_hints.push(json!({"name":"命临忌曜","level":"bad","detail":format!("命宫见{}，按 Horosa 近似规则提示需谨慎解读。", s)}));
            }
        }
    }

    if pattern_hints.is_empty() {
        pattern_hints.push(json!({
            "name": "未触发收录格局",
            "level": "neutral",
            "detail": "当前仅按 Horosa 近似提示规则检查，没有命中强提示项。",
        }));
    }

    let patterns = style_original::patterns(
        chart,
        &by_id,
        params,
        life_sign_index,
        self_sign_index,
        &god_hits,
        display_ecliptic,
    );

    // Summary & Snapshot
    let good_count = patterns
        .iter()
        .filter(|p| p.get("level").and_then(Value::as_str) == Some("good"))
        .count();
    let bad_count = patterns
        .iter()
        .filter(|p| p.get("level").and_then(Value::as_str) == Some("bad"))
        .count();
    let summary = format!(
        "命度采用{}，落{}（{}），Moira 政余格局 DSL 已接入当前七政盘：命中喜格 {} 条、忌格 {} 条。",
        life_mode_name,
        SIGN_NAMES[life_sign_index],
        SIGN_ZI[life_sign_index],
        good_count,
        bad_count
    );

    let mut snapshot_lines = Vec::new();
    snapshot_lines.push("[Moira版式层]".to_string());
    snapshot_lines.push(summary.clone());
    snapshot_lines.push("".to_string());
    snapshot_lines.push("[格局]".to_string());
    if patterns.is_empty() {
        snapshot_lines.push("当前盘未命中已接入的 Moira 政余喜格/忌格。".to_string());
    }
    for p in &patterns {
        let pname = p.get("name").and_then(Value::as_str).unwrap_or("");
        let pdetail = p.get("detail").and_then(Value::as_str).unwrap_or("");
        snapshot_lines.push(format!("{}：{}", pname, pdetail));
    }
    snapshot_lines.push("".to_string());
    snapshot_lines.push("[星曜]".to_string());
    for p in &planets {
        snapshot_lines.push(format!(
            "{}：{} {} {} {}",
            p.get("name").and_then(Value::as_str).unwrap_or(""),
            p.get("moiraHouse").and_then(Value::as_str).unwrap_or(""),
            p.get("signName").and_then(Value::as_str).unwrap_or(""),
            p.get("degreeText").and_then(Value::as_str).unwrap_or(""),
            p.get("su28").and_then(Value::as_str).unwrap_or("")
        ));
    }
    let snapshot = format!("{}\n", snapshot_lines.join("\n"));
    let year_stars = json!({"birth":native_rules["birthYearStars"],"transit":native_rules["currentYearStars"],
        "yearStarSeq":native_rules["yearStarSeq"],"yearStarMap":native_rules["yearStarMap"],
        "tenGodListOrg":native_rules["tenGodListOrg"],"tenGodListAlt":native_rules["tenGodListAlt"]});

    let result = json!({
        "engine": "moira-prop-native",
        "engineLabel": "Moira原生规则层",
        "version": "qizheng-moira-prop-v1",
        "isFallback": false,
        "lifeMode": life_mode,
        "lifeModeName": life_mode_name,
        "styleSource": "moira_s.prop",
        "styleWarning": "",
        "params": params,
        "transitParams": transit_params.unwrap_or(&json!({})),
        "anchors": anchors,
        "houses": moira_houses,
        "planets": planets,
        "godHits": god_hits,
        "nativeRules": native_rules,
        "weakSolid": native_rules["weakSolid"],
        "yearStars": year_stars,
        "natalYearStars": native_rules["natalYearStars"],
        "transitYearStars": native_rules["transitYearStars"],
        "transitGodHits": native_rules["transitGodHits"],
        "signStatus": native_rules["signStatus"],
        "patterns": patterns,
        "styleLevel": 3,
        "styleLevelMin": 1,
        "styleLevelMax": 5,
        "styleDisplayLevel": 2,
        "styleFillMax": 6,
        "styleRuleCount": style_original::rule_count(),
        "patternHints": pattern_hints,
        "summary": summary,
        "snapshot": snapshot,
    });

    Ok(result)
}

// The reference service reads this same UTF-16BE prop resource. The routines
// below translate MoiraPropRuleEngine and its style DSL; no Python/Java runs at
// runtime. Values and alias expansion come from the source resource itself.
mod original {
    use super::*;
    use std::sync::OnceLock;

    const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
    const BRANCHES: [&str; 12] = [
        "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
    ];
    const PILLARS: [&str; 4] = ["年", "月", "日", "时"];
    const PILLAR_KEYS: [&str; 4] = ["year", "month", "day", "time"];
    const PLANETS_CN: [&str; 11] = [
        "日", "月", "金", "木", "水", "火", "土", "计", "罗", "炁", "孛",
    ];
    const DEFAULT_YEAR_STARS: [&str; 10] =
        ["火", "孛", "木", "金", "土", "月", "水", "炁", "计", "罗"];

    pub(super) fn number(v: &Value, fallback: f64) -> f64 {
        v.as_f64()
            .or_else(|| v.as_str().and_then(|s| s.parse::<f64>().ok()))
            .unwrap_or(fallback)
    }
    fn string(v: Option<&Value>, fallback: &str) -> String {
        match v {
            None | Some(Value::Null) => fallback.to_string(),
            Some(Value::String(s)) => s.clone(),
            Some(v) => v.to_string(),
        }
    }
    fn get_string(v: &Value, key: &str, fallback: &str) -> String {
        string(v.get(key), fallback)
    }
    fn first_text(v: &Value, keys: &[&str]) -> String {
        keys.iter()
            .map(|k| get_string(v, k, ""))
            .find(|s| !s.is_empty())
            .unwrap_or_default()
    }
    fn unquote(s: &str) -> &str {
        let t = s.trim();
        if t.len() >= 2
            && ((t.starts_with('"') && t.ends_with('"'))
                || (t.starts_with('\'') && t.ends_with('\'')))
        {
            &t[1..t.len() - 1]
        } else {
            t
        }
    }
    pub(super) fn source() -> &'static str {
        static TEXT: OnceLock<String> = OnceLock::new();
        TEXT.get_or_init(|| {
            let bytes = include_bytes!("../resources/moira_s.prop");
            let words: Vec<u16> = bytes
                .chunks_exact(2)
                .map(|c| u16::from_be_bytes([c[0], c[1]]))
                .collect();
            String::from_utf16(&words).expect("packaged Moira UTF-16BE resource is valid")
        })
    }
    fn props() -> &'static HashMap<String, String> {
        static PROP: OnceLock<HashMap<String, String>> = OnceLock::new();
        PROP.get_or_init(|| {
            let mut map = HashMap::new();
            for line in source().lines() {
                let line = line.trim();
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some((key, value)) = line.split_once('=') {
                    if !key.is_empty() {
                        map.insert(key.trim().to_string(), unquote(value).to_string());
                    }
                }
            }
            map
        })
    }
    fn prop(key: &str) -> Option<&'static str> {
        props().get(key).map(String::as_str)
    }
    fn prop_string<'a>(key: &str, fallback: &'a str) -> &'a str {
        prop(key).filter(|s| !s.is_empty()).unwrap_or(fallback)
    }
    fn split_list(value: &str) -> Vec<String> {
        value
            .split(',')
            .map(unquote)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .collect()
    }
    fn array(key: &str, fallback: &[&str]) -> Vec<String> {
        match prop(key) {
            Some(value) => split_list(value),
            None => fallback.iter().map(|s| s.to_string()).collect(),
        }
    }
    fn int_array(key: &str, fallback: &[i64]) -> Vec<i64> {
        let arr = array(key, &[]);
        if arr.is_empty() {
            return fallback.to_vec();
        }
        arr.iter().map(|s| s.trim().parse().unwrap_or(0)).collect()
    }
    fn year_names() -> Vec<String> {
        let fallback: Vec<String> = (0..60)
            .map(|i| format!("{}{}", STEMS[i % 10], BRANCHES[i % 12]))
            .collect();
        match prop("birth_year_names") {
            Some(v) => split_list(v),
            None => fallback,
        }
    }
    fn year_star(index: Option<usize>, order: i64) -> String {
        let Some(index) = index else {
            return String::new();
        };
        let seq = array("year_star_seq", &DEFAULT_YEAR_STARS);
        let range = int_array("year_star_range", &[90, 100]);
        let start = *range.first().unwrap_or(&90);
        if seq.is_empty() || order < start {
            return String::new();
        }
        seq[(index + (order - start) as usize) % seq.len()].clone()
    }
    fn lookup_pair(key: &str, prefix: &str) -> String {
        if prefix.is_empty() {
            return String::new();
        }
        for item in array(key, &[]) {
            if let Some((k, v)) = item.split_once(':') {
                if k == prefix {
                    return v.to_string();
                }
            }
        }
        String::new()
    }
    fn nth(s: &str, index: usize) -> String {
        s.chars()
            .nth(index)
            .map(|c| c.to_string())
            .unwrap_or_default()
    }
    fn year_from_params(params: &Value) -> i32 {
        let date = get_string(params, "date", "");
        let date = date
            .trim()
            .split(' ')
            .next()
            .unwrap_or("")
            .split('T')
            .next()
            .unwrap_or("")
            .replace('/', "-");
        let negative = date.starts_with('-');
        let piece = date.trim_start_matches('-').split('-').next().unwrap_or("");
        match piece.parse::<i32>() {
            Ok(0) | Err(_) => 2000,
            Ok(y) => {
                if negative {
                    -y.abs()
                } else {
                    y
                }
            }
        }
    }
    fn read_poles(chart_obj: &Value, params: &Value) -> [String; 4] {
        let chart = &chart_obj["chart"];
        let inside = &chart["nongli"]["bazi"];
        let root = &chart_obj["nongli"]["bazi"];
        let bazi = if inside.as_object().is_some_and(|o| !o.is_empty()) {
            inside
        } else {
            root
        };
        let names = year_names();
        let mut poles: [String; 4] = std::array::from_fn(|_| String::new());
        for (i, key) in PILLAR_KEYS.iter().enumerate() {
            let one = &bazi[*key];
            let mut value = first_text(one, &["text", "name", "value"]);
            if value.is_empty() {
                value = first_text(&one["stem"], &["cell", "text", "name"]);
                value.push_str(&first_text(&one["branch"], &["cell", "text", "name"]));
            }
            if let Some(found) = names.iter().find(|name| value.contains(name.as_str())) {
                poles[i] = found.clone();
            }
        }
        if poles[0].is_empty() {
            let y = year_from_params(params);
            let idx = wrap(y as i64 - 1984, 60);
            poles[0] = format!("{}{}", STEMS[idx % 10], BRANCHES[idx % 12]);
        }
        poles
    }
    fn replace_first(text: &mut String, pattern: &str, replacement: &str) {
        if let Some(pos) = text.find(pattern) {
            text.replace_range(pos..pos + pattern.len(), replacement);
        }
    }
    fn resolved_year_info(poles: &[String; 4], text: &str, birth: bool, life_idx: usize) -> String {
        let year = &poles[0];
        let mut s = text.replace('@', " ");
        for (i, value) in array(year, &[]).iter().enumerate() {
            replace_first(&mut s, &format!("{:02}", i + 1), value);
        }
        if birth {
            let wife = array("wife_signs", &[]);
            let wife_pos = prop("birth_wife_sign")
                .and_then(|v| v.parse::<i64>().ok())
                .unwrap_or(6);
            let star = if wife.is_empty() {
                " ".to_string()
            } else {
                wife[wrap(life_idx as i64 - wife_pos, wife.len() as i64)].clone()
            };
            replace_first(&mut s, "00", &star);
            let month = nth(&poles[1], 1);
            for (key, index) in array("month_key_seq", &[])
                .iter()
                .zip(array("month_index_seq", &[]))
            {
                let val = lookup_pair(key, &month);
                if !val.is_empty() {
                    replace_first(&mut s, &index, &val);
                }
            }
            let life = SIGN_ZI[life_idx];
            let earth = array("year_birth_earth_key", &[]);
            if earth.len() >= 2 {
                let val = lookup_pair(&earth[0], life);
                if !val.is_empty() {
                    replace_first(&mut s, &earth[1], &val);
                }
            }
            let stem = nth(year, 0);
            for (name, index) in array("sky_key_seq", &[])
                .iter()
                .zip(array("sky_index_seq", &[]))
            {
                let val = lookup_pair(&format!("{name}{stem}"), life);
                if !val.is_empty() {
                    replace_first(&mut s, &index, &val);
                }
            }
            for (name, index) in array("power_key", &[])
                .iter()
                .zip(array("power_index", &[]))
            {
                let val = lookup_pair(name, &stem);
                if !val.is_empty() {
                    replace_first(&mut s, &index, &val);
                }
            }
        } else {
            replace_first(&mut s, "00", " ");
        }
        let names = year_names();
        let index = names.iter().position(|n| n == year);
        let range = int_array("year_star_range", &[90, 100]);
        let start = *range.first().unwrap_or(&90);
        let end = *range.get(1).unwrap_or(&100);
        for order in start..end {
            s = s.replace(&format!("{order:02}"), &year_star(index, order));
        }
        s
    }
    fn parse_year_groups(text: &str) -> Vec<Value> {
        let clean = text.replace('$', "").replace('@', " ");
        let mut groups = Vec::new();
        for part in clean.trim().split('|') {
            let mut items = Vec::new();
            for token in part.trim().split('%') {
                let token = token.trim();
                let Some((name, rest)) = token.split_once('︵') else {
                    continue;
                };
                let Some((star, _)) = rest.split_once('︶') else {
                    continue;
                };
                if name.is_empty() {
                    continue;
                }
                items.push(json!({"name":name.trim(),"star":star.trim()}));
            }
            if !items.is_empty() {
                groups.push(
                    json!({"main":items[0]["name"], "mainStar":items[0]["star"], "items":items}),
                );
            }
        }
        groups
    }
    fn year_star_context(poles: &[String; 4], birth: bool, life_idx: usize) -> Value {
        let year = &poles[0];
        let names = year_names();
        let index = names.iter().position(|n| n == year);
        let range = int_array("year_star_range", &[90, 100]);
        let text = prop(if birth {
            "birth_year_info"
        } else {
            "current_year_info"
        })
        .unwrap_or("");
        let groups = parse_year_groups(&resolved_year_info(poles, text, birth, life_idx));
        let ten = array("ten_god_list_org", &[]);
        let mut by_planet: HashMap<String, Vec<String>> = PLANETS_CN
            .iter()
            .map(|s| (s.to_string(), Vec::new()))
            .collect();
        for group in &groups {
            for item in group["items"].as_array().into_iter().flatten() {
                let star = item["star"].as_str().unwrap_or("");
                let name = item["name"].as_str().unwrap_or("");
                if let Some(names) = by_planet.get_mut(star) {
                    if !names.iter().any(|n| n == name) {
                        names.push(name.to_string());
                    }
                }
            }
        }
        let rows: Vec<Value> = PLANETS_CN
            .iter()
            .map(|p| {
                let items = &by_planet[*p];
                let change = items
                    .iter()
                    .find(|name| ten.contains(name))
                    .map_or("", String::as_str);
                json!({"star":p,"changeTo":change,"items":items})
            })
            .collect();
        json!({"yearPole":year,"yearStar":if year.is_empty(){String::new()}else{year_star(index,*range.first().unwrap_or(&90))},"groups":groups,"planetRows":rows})
    }
    fn year_sign_rows(poles: &[String; 4], birth: bool, life_idx: usize) -> Vec<Value> {
        let names = year_names();
        let year_index = names.iter().position(|n| n == &poles[0]);
        let fallback = [
            "命宫", "相貌", "福德", "官禄", "迁移", "疾厄", "夫妻", "奴仆", "男女", "田宅", "兄弟",
            "财帛",
        ];
        let mut rows = Vec::new();
        for (i, name) in array("birth_year_signs", &fallback).iter().enumerate() {
            let entries = array(
                &format!("{}{}", name, prop_string("year_sign_key", "星")),
                &[],
            );
            if entries.len() < 3 {
                continue;
            }
            let code = entries[0].parse::<i64>().unwrap_or(-1);
            let star = if code > 0 {
                year_star(year_index, code)
            } else {
                String::new()
            };
            let sign = wrap(life_idx as i64 - i as i64, 12);
            rows.push(json!({"name":name,"star":star,"shortName":entries[1],"quality":entries[2],
                "zi":SIGN_ZI[sign],"sign":SIGN_IDS[sign],"signName":SIGN_NAMES[sign],"area":SIGN_AREAS[sign],
                "mode":if birth {"birth"} else {"current"}}));
        }
        rows
    }
    fn weak_solid(poles: &[String; 4], life_idx: usize) -> Value {
        let years = year_names();
        let mut weak_by_zi: HashMap<String, Vec<String>> = HashMap::new();
        let mut solid_by_zi: HashMap<String, Vec<String>> = HashMap::new();
        let mut pillar_rows = Vec::new();
        for i in 0..4 {
            let weak = years
                .iter()
                .position(|n| n == &poles[i])
                .map(|idx| {
                    let n = 10 - 2 * (idx as i64 / 10) + (idx as i64 % 2);
                    BRANCHES[wrap(n, 12)].to_string()
                })
                .unwrap_or_default();
            let solid = nth(&poles[i], 1);
            if !weak.is_empty() {
                weak_by_zi
                    .entry(weak.clone())
                    .or_default()
                    .push(PILLARS[i].to_string());
            }
            if !solid.is_empty() {
                solid_by_zi
                    .entry(solid.clone())
                    .or_default()
                    .push(PILLARS[i].to_string());
            }
            pillar_rows.push(json!({"pillar":PILLARS[i],"stemBranch":poles[i],"weakZi":weak,"solidZi":solid,"weak":weak,"solid":solid}));
        }
        let mut houses = Vec::new();
        for i in 0..12 {
            let idx = (life_idx + i) % 12;
            let zi = SIGN_ZI[idx];
            let weak = weak_by_zi.get(zi).cloned().unwrap_or_default();
            let solid = solid_by_zi.get(zi).cloned().unwrap_or_default();
            let mut labels = Vec::new();
            if !weak.is_empty() {
                labels.push(format!("虚{}", weak.join("")));
            }
            if !solid.is_empty() {
                labels.push(format!("实{}", solid.join("")));
            }
            houses.push(json!({"house":MOIRA_HOUSE_NAMES[i],"houseIndex":i+1,"zi":zi,"signName":SIGN_NAMES[idx],
                "area":SIGN_AREAS[idx],"weakPillars":weak,"solidPillars":solid,"weak":!weak.is_empty(),
                "solid":!solid.is_empty(),"label":labels.join("、")}));
        }
        json!({"pillars":pillar_rows,"houses":houses})
    }
    pub(super) fn cn_id(name: &str) -> Option<&'static str> {
        Some(match name {
            "日" => "Sun",
            "月" => "Moon",
            "金" => "Venus",
            "木" => "Jupiter",
            "水" => "Mercury",
            "火" => "Mars",
            "土" => "Saturn",
            "罗" => "North Node",
            "计" => "South Node",
            "炁" => "Purple Clouds",
            "孛" => "Dark Moon",
            "福" => "Pars Fortuna",
            "升" => "Asc",
            "顶" => "MC",
            "命度" => "LifeMasterDeg74",
            _ => return None,
        })
    }
    fn object_by_id<'a>(chart_obj: &'a Value, id: &str) -> Option<&'a Value> {
        chart_obj["chart"]["objects"]
            .as_array()?
            .iter()
            .find(|o| o["id"].as_str() == Some(id))
    }
    pub(super) fn is_day(params: &Value) -> bool {
        let time = get_string(params, "time", "");
        let hour = time
            .split(':')
            .next()
            .unwrap_or("")
            .parse::<i32>()
            .unwrap_or(12);
        (6..18).contains(&hour)
    }
    fn add_star(
        table: &mut HashMap<String, Vec<String>>,
        zi: &str,
        star: &str,
        seen: &mut HashSet<String>,
    ) {
        if zi.is_empty() || star.is_empty() {
            return;
        }
        let row = table.entry(zi.to_string()).or_default();
        if !row.iter().any(|s| s == star) {
            row.push(star.to_string());
        }
        if !seen.insert(star.to_string()) {
            return;
        }
        let Some(value) = prop(star) else { return };
        if value.contains(':')
            || value.starts_with('+')
            || value.starts_with('-')
            || value.contains('[')
        {
            return;
        }
        for item in split_list(value) {
            add_star(table, zi, &item, seen);
        }
    }
    fn add_entries(table: &mut HashMap<String, Vec<String>>, key: &str) {
        for entry in array(key, &[]) {
            if let Some((zi, star)) = entry.split_once(':') {
                if !zi.is_empty() && !star.is_empty() {
                    add_star(table, zi.trim(), star.trim(), &mut HashSet::new());
                }
            }
        }
    }
    fn god_rows(
        poles: &[String; 4],
        chart_obj: &Value,
        params: &Value,
        now: bool,
        life_idx: usize,
        ecliptic: bool,
    ) -> Vec<Value> {
        let mut table: HashMap<String, Vec<String>> = HashMap::new();
        let stem = nth(&poles[0], 0);
        let branch = nth(&poles[0], 1);
        let month = nth(&poles[1], 1);
        let hour = nth(&poles[3], 1);
        for key in [
            format!("{}{}", prop_string("star_sky_earth_key", "干支"), poles[0]),
            format!("{}{}", prop_string("star_sky_key", "天干"), stem),
            format!("{}{}", prop_string("star_earth_key", "地支"), branch),
            format!("{}{}", prop_string("star_month_key", "月支"), month),
            format!(
                "{}{}{}",
                prop_string("star_month_hour_key", "月时"),
                month,
                hour
            ),
        ] {
            add_entries(&mut table, &key);
        }
        let qi_key = prop_string("star_sky_qi_key", "卦气");
        if let Some(qi) = prop(&format!("{qi_key}{stem}")) {
            if qi.chars().count() >= 3 && qi.contains(':') {
                let start = nth(qi, 0);
                let object = object_by_id(chart_obj, if is_day(params) { "Sun" } else { "Moon" });
                if let (Some(start_idx), Some(obj), Some(stem_idx)) = (
                    zi_to_sign(&start),
                    object,
                    STEMS.iter().position(|s| *s == stem),
                ) {
                    let sign = sign_index(position(Some(obj), ecliptic));
                    let shift = wrap(sign as i64 - start_idx as i64, 12);
                    if let Some(value) = prop(&format!(
                        "{qi_key}{}",
                        STEMS[(stem_idx + shift) % STEMS.len()]
                    )) {
                        if let Some((_, rest)) = value.split_once(':') {
                            let zi = nth(rest, 0);
                            if !zi.is_empty() {
                                add_star(&mut table, &zi, qi_key, &mut HashSet::new());
                            }
                        }
                    }
                }
            }
        }
        let display = array(
            if now {
                "now_master_display_list"
            } else {
                "birth_master_display_list"
            },
            &[],
        );
        let mut rows = Vec::new();
        for i in 0..12 {
            let idx = (life_idx + i) % 12;
            let zi = SIGN_ZI[idx];
            let present = table.get(zi).cloned().unwrap_or_default();
            let mut ordered = Vec::new();
            for name in &display {
                if present.contains(name) {
                    ordered.push(name.clone());
                }
            }
            for name in present {
                if !ordered.contains(&name) {
                    ordered.push(name);
                }
            }
            rows.push(json!({"house":MOIRA_HOUSE_NAMES[i],"houseIndex":i+1,"zi":zi,"signName":SIGN_NAMES[idx],
                "area":SIGN_AREAS[idx],"gods":ordered,"goodGods":ordered,"neutralGods":[],"badGods":[],
                "taisuiGods":if now {ordered.clone()} else {Vec::<String>::new()},"source":"moira_s.prop"}));
        }
        rows
    }
    fn sign_status(chart_obj: &Value, ecliptic: bool) -> Vec<Value> {
        let mut rows = Vec::new();
        for star in PLANETS_CN {
            let Some(id) = cn_id(star) else { continue };
            let Some(obj) = object_by_id(chart_obj, id) else {
                continue;
            };
            let idx = sign_index(position(Some(obj), ecliptic));
            let mut statuses = Vec::new();
            for entry in array(
                &format!("{}{}", prop_string("sign_status_key", "星辰"), star),
                &[],
            ) {
                if let Some((zi, status)) = entry.split_once(':') {
                    if zi == SIGN_ZI[idx] {
                        statuses.push(status.to_string());
                    }
                }
            }
            rows.push(json!({"star":star,"zi":SIGN_ZI[idx],"signName":SIGN_NAMES[idx],"statuses":statuses,"status":statuses.join("、")}));
        }
        rows
    }
    pub(super) fn build(
        birth: &Value,
        params: &Value,
        transit: Option<&Value>,
        transit_params: Option<&Value>,
        life_idx: usize,
        ecliptic: bool,
    ) -> Value {
        let empty = json!({});
        let transit = transit
            .filter(|v| v.as_object().is_some_and(|o| !o.is_empty()))
            .unwrap_or(&empty);
        let transit_params = transit_params.unwrap_or(&empty);
        let birth_poles = read_poles(birth, params);
        let transit_poles = read_poles(
            if transit.as_object().is_some_and(|o| o.is_empty()) {
                birth
            } else {
                transit
            },
            transit_params,
        );
        let weak = weak_solid(&birth_poles, life_idx);
        let birth_stars = year_star_context(&birth_poles, true, life_idx);
        let transit_stars = year_star_context(&transit_poles, false, life_idx);
        let natal_rows = year_sign_rows(&birth_poles, true, life_idx);
        let transit_rows = year_sign_rows(&transit_poles, false, life_idx);
        let birth_gods = god_rows(&birth_poles, birth, params, false, life_idx, ecliptic);
        let transit_gods = god_rows(
            &transit_poles,
            transit,
            transit_params,
            true,
            life_idx,
            ecliptic,
        );
        let status = sign_status(birth, ecliptic);
        json!({"source":"moira_s.prop","encoding":"UTF-16BE","ruleCount":props().len(),
            "yearStarSeq":array("year_star_seq", &DEFAULT_YEAR_STARS),
            "yearStarMap":int_array("year_star_map", &[0,9,2,1,4,3,6,5,8,7]),
            "tenGodListOrg":array("ten_god_list_org", &[]),"tenGodListAlt":array("ten_god_list_alt", &[]),
            "weakSolid":weak,"birthYearStars":birth_stars,"currentYearStars":transit_stars,
            "natalYearStars":natal_rows,"transitYearStars":transit_rows,"birthGodHits":birth_gods,
            "transitGodHits":transit_gods,"signStatus":status})
    }
}

// `QizhengMoiraRuleService` expands the source prop's style expressions and
// evaluates their references, aliases and exclusions in four passes.
mod style_original {
    use super::*;
    use std::sync::OnceLock;

    #[derive(Clone)]
    struct Rule {
        name: String,
        output_name: String,
        level: &'static str,
        score: String,
        expr: String,
        moira_level: i32,
        moira_rank: i32,
        display: bool,
        never: bool,
        rejects: Vec<String>,
    }
    fn expand_names(expr: &str) -> Vec<(String, String)> {
        let Some(start) = expr.find('{') else {
            return vec![(expr.trim().into(), expr.trim().into())];
        };
        let Some(end_rel) = expr[start + 1..].find('}') else {
            return vec![(expr.trim().into(), expr.trim().into())];
        };
        let end = start + 1 + end_rel;
        expr[start + 1..end]
            .split(',')
            .filter_map(|token| {
                let token = token.trim();
                if token.is_empty() {
                    return None;
                }
                let (name, value) = token.split_once('=').unwrap_or((token, token));
                Some((
                    format!("{}{}{}", &expr[..start], name.trim(), &expr[end + 1..])
                        .trim()
                        .to_string(),
                    value.trim().to_string(),
                ))
            })
            .collect()
    }
    fn rank_string(cond: &str) -> String {
        let mut raw = cond.trim();
        let prefix = if raw.starts_with('^') {
            raw = &raw[1..];
            "^"
        } else {
            ""
        };
        if raw.starts_with('[') {
            if let Some(end) = raw.find(']') {
                return format!("{prefix}{}", &raw[..=end]);
            }
        }
        prefix.into()
    }
    fn parse_rank(rank: &str) -> (i32, i32) {
        let body = rank.replace('^', "");
        if let Some(body) = body.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
            let parts: Vec<_> = body.split('.').collect();
            let parse = |i: usize| {
                parts
                    .get(i)
                    .and_then(|s| s.trim().parse::<i32>().ok())
                    .unwrap_or(0)
            };
            (parse(0), parse(1) * 256 + parse(2))
        } else {
            (0, 65536)
        }
    }
    fn extract_rejects(expr: &str) -> Vec<String> {
        expr.split('~')
            .skip(1)
            .filter_map(|s| {
                let s = s.trim();
                let s = s
                    .strip_prefix('{')
                    .and_then(|s| s.strip_suffix('}'))
                    .unwrap_or(s)
                    .trim();
                (!s.is_empty()).then(|| s.to_string())
            })
            .collect()
    }
    fn rules() -> &'static Vec<Rule> {
        static RULES: OnceLock<Vec<Rule>> = OnceLock::new();
        RULES.get_or_init(|| {
            let mut aliases = HashMap::new();
            let mut rules = Vec::new();
            let mut section = "";
            for line in original::source().lines() {
                if line.contains("# 政余喜格") {
                    section = "good";
                    continue;
                }
                if line.contains("# 政余忌格") {
                    section = "bad";
                    continue;
                }
                if line.contains("# 神煞注释") {
                    section = "";
                }
                let text = line.split('#').next().unwrap_or("").trim();
                if section.is_empty() || text.is_empty() {
                    continue;
                }
                let Some((name, cond)) = text.split_once(':') else {
                    continue;
                };
                let name = name.trim();
                let cond = cond.trim();
                if let Some(name) = name.strip_prefix('=') {
                    for (alias, value) in expand_names(name) {
                        let source = cond
                            .replace("{}", &value)
                            .replace(['{', '}'], "")
                            .trim()
                            .to_string();
                        if !source.is_empty() {
                            aliases.insert(source, alias);
                        }
                    }
                } else if name.starts_with('+') || name.starts_with('-') {
                    let level = if name.starts_with('+') { "good" } else { "bad" };
                    let never = name.as_bytes().get(1) == Some(&b'&');
                    let key = name[if never { 2 } else { 1 }..].trim();
                    let rank = rank_string(cond);
                    let (moira_level, moira_rank) = parse_rank(&rank);
                    let expr = cond[rank.len()..].trim();
                    let rejects = extract_rejects(expr);
                    let expr = expr.split('~').next().unwrap_or("").trim();
                    for (expanded, value) in expand_names(key) {
                        rules.push(Rule {
                            output_name: expanded.clone(),
                            name: expanded,
                            level,
                            score: format!(
                                "{moira_level}.{}.{}",
                                moira_rank / 256,
                                moira_rank % 256
                            ),
                            expr: expr
                                .replace("{}", &format!("{{{value}}}"))
                                .trim()
                                .to_string(),
                            moira_level,
                            moira_rank,
                            display: !never,
                            never,
                            rejects: rejects.clone(),
                        });
                    }
                }
            }
            for rule in &mut rules {
                if let Some(alias) = aliases.get(&rule.name) {
                    rule.output_name = alias.clone();
                }
                rule.display = !rule.never || aliases.contains_key(&rule.name);
            }
            rules
        })
    }
    pub(super) fn rule_count() -> usize {
        rules().len()
    }

    fn matching(s: &str, open: char, close: char) -> Option<usize> {
        let mut depth = 0;
        for (i, ch) in s.char_indices() {
            if ch == open {
                depth += 1;
            } else if ch == close {
                depth -= 1;
                if depth == 0 {
                    return Some(i);
                }
            }
        }
        None
    }
    fn clean_outer(mut expr: &str) -> &str {
        expr = expr.trim();
        while expr.starts_with('(')
            && expr.ends_with(')')
            && matching(expr, '(', ')') == Some(expr.len() - 1)
        {
            expr = expr[1..expr.len() - 1].trim();
        }
        expr
    }
    fn split_top(expr: &str, sep: char) -> Vec<&str> {
        let (mut paren, mut brace, mut bracket) = (0, 0, 0);
        let mut start = 0;
        let mut out = Vec::new();
        for (i, ch) in expr.char_indices() {
            match ch {
                '(' => paren += 1,
                ')' => paren -= 1,
                '{' => brace += 1,
                '}' => brace -= 1,
                '[' => bracket += 1,
                ']' => bracket -= 1,
                _ if ch == sep && paren == 0 && brace == 0 && bracket == 0 => {
                    out.push(expr[start..i].trim());
                    start = i + ch.len_utf8();
                }
                _ => {}
            }
        }
        out.push(expr[start..].trim());
        out
    }
    #[derive(Clone, Debug)]
    enum Term {
        Int(i64),
        Text(String),
        Missing,
    }
    impl Term {
        fn java_string(&self) -> String {
            match self {
                Self::Int(n) => n.to_string(),
                Self::Text(s) => s.clone(),
                Self::Missing => "null".into(),
            }
        }
    }
    fn same(a: &Term, b: &Term) -> bool {
        if matches!(a, Term::Missing) || matches!(b, Term::Missing) {
            return false;
        }
        match (a, b) {
            (Term::Int(x), Term::Int(y)) => x == y,
            _ => a.java_string() == b.java_string(),
        }
    }
    fn overcome(star: &str) -> Option<&'static str> {
        Some(match star {
            "日" => "月",
            "月" => "日",
            "金" => "火",
            "木" => "金",
            "水" => "土",
            "火" => "水",
            "土" => "木",
            "炁" => "金",
            "孛" => "土",
            "罗" => "水",
            "计" => "木",
            _ => return None,
        })
    }
    fn helper(star: &str) -> Option<&'static str> {
        Some(match star {
            "金" => "土",
            "木" => "水",
            "水" => "金",
            "火" => "木",
            "土" => "火",
            _ => return None,
        })
    }
    fn su_ruler(su: &str) -> &'static str {
        if su.is_empty() {
            return "";
        }
        for (s, r) in [
            ("星房虚昴", "日"),
            ("张心危毕", "月"),
            ("亢牛娄鬼", "金"),
            ("角斗奎井", "木"),
            ("轸壁参箕", "水"),
            ("尾室觜翼", "火"),
            ("氐女胃柳", "土"),
        ] {
            if s.contains(su) {
                return r;
            }
        }
        ""
    }
    struct Context<'a> {
        chart: &'a Value,
        by_id: &'a HashMap<&'a str, &'a Value>,
        params: &'a Value,
        house_signs: HashMap<String, i64>,
        god_signs: HashMap<String, i64>,
        ecliptic: bool,
    }
    impl<'a> Context<'a> {
        fn new(
            chart: &'a Value,
            by_id: &'a HashMap<&'a str, &'a Value>,
            params: &'a Value,
            life: usize,
            body: usize,
            gods: &[Value],
            ecliptic: bool,
        ) -> Self {
            let mut house_signs = HashMap::new();
            for (i, name) in MOIRA_HOUSE_NAMES.iter().enumerate() {
                house_signs.insert((*name).into(), ((life + i) % 12) as i64);
            }
            for (alias, house) in [
                ("命", "命宫"),
                ("官", "官禄"),
                ("福", "福德"),
                ("财", "财帛"),
                ("田", "田宅"),
                ("妻", "夫妻"),
                ("嗣", "男女"),
                ("奴", "奴仆"),
                ("疾", "疾厄"),
                ("迁", "迁移"),
                ("相", "相貌"),
            ] {
                house_signs.insert(alias.into(), house_signs[house]);
            }
            house_signs.insert("身".into(), body as i64);
            let mut god_signs = HashMap::new();
            for row in gods {
                let Some(sign) = zi_to_sign(row["zi"].as_str().unwrap_or("")) else {
                    continue;
                };
                for key in ["goodGods", "neutralGods", "badGods", "taisuiGods"] {
                    if let Some(names) = row[key].as_array() {
                        for name in names {
                            let name = format_god_name(name.as_str().unwrap_or(""));
                            if !name.is_empty() {
                                god_signs.entry(name).or_insert(sign as i64);
                            }
                        }
                    }
                }
            }
            Self {
                chart,
                by_id,
                params,
                house_signs,
                god_signs,
                ecliptic,
            }
        }
        fn sign_of(&self, name: &str) -> Option<i64> {
            if name.is_empty() {
                return None;
            }
            if let Some(sign) = self.house_signs.get(name) {
                return Some(*sign);
            }
            if let Some(sign) = self.god_signs.get(name) {
                return Some(*sign);
            }
            if let Some(id) = original::cn_id(name) {
                if let Some(obj) = self.by_id.get(id) {
                    return Some(sign_index(position(Some(obj), self.ecliptic)) as i64);
                }
            }
            // Java returns the int -1, boxed as Integer, for unrecognized names.
            Some(zi_to_sign(name).map_or(-1, |v| v as i64))
        }
        fn ruler(&self, sign: i64) -> String {
            planet_name(ruler_of(SIGN_IDS[wrap(sign, 12)])).to_string()
        }
        fn object(&self, name: &str) -> Option<&Value> {
            self.by_id.get(original::cn_id(name)?).copied()
        }
        fn eval(&self, expr: &str, valid: &HashSet<String>) -> bool {
            let expr = clean_outer(expr);
            let ors = split_top(expr, '|');
            if ors.len() > 1 {
                return ors.iter().any(|e| self.eval(e, valid));
            }
            let ands = split_top(expr, '&');
            if ands.len() > 1 {
                return ands.iter().all(|e| self.eval(e, valid));
            }
            if let Some(rest) = expr.strip_prefix('!') {
                return !self.eval(rest, valid);
            }
            if let Some(rest) = expr.strip_prefix('?') {
                let rest = rest.trim();
                let name = rest
                    .strip_prefix('{')
                    .and_then(|s| s.strip_suffix('}'))
                    .unwrap_or(rest)
                    .trim();
                return self.predicate(name, valid);
            }
            let eq = split_top(expr, '=');
            if eq.len() > 1 {
                let left = self.term(eq[0]);
                // splitTop locates the first top-level equals for this grammar.
                let cut = eq[0].len();
                let tail = expr[cut..].trim_start();
                let right = self.term(tail.strip_prefix('=').unwrap_or(""));
                return same(&left, &right);
            }
            self.predicate(expr, valid)
        }
        fn predicate(&self, name: &str, valid: &HashSet<String>) -> bool {
            let name = name.trim();
            if valid.contains(name) {
                return true;
            }
            if name == "昼" {
                return original::is_day(self.params);
            }
            if name == "夜" {
                return !original::is_day(self.params);
            }
            if name == "冬" {
                let date = self.params["date"].as_str().unwrap_or("").trim();
                let date = date
                    .split(' ')
                    .next()
                    .unwrap_or("")
                    .split('T')
                    .next()
                    .unwrap_or("")
                    .replace('/', "-");
                let month = date
                    .trim_start_matches('-')
                    .split('-')
                    .nth(1)
                    .and_then(|s| s.parse::<i32>().ok())
                    .unwrap_or(1);
                return [11, 12, 1].contains(&month);
            }
            if name.ends_with('会') || name.ends_with('遇') {
                let chars: Vec<_> = name.chars().collect();
                if chars.len() >= 3 {
                    let a = self
                        .sign_of(&chars[0].to_string())
                        .map_or(Term::Missing, Term::Int);
                    let b = self
                        .sign_of(&chars[1].to_string())
                        .map_or(Term::Missing, Term::Int);
                    return same(&a, &b);
                }
            }
            if let Some(rest) = name.strip_prefix('孤') {
                if let Some(ch) = rest.chars().next() {
                    let Some(sign) = self.sign_of(&ch.to_string()) else {
                        return false;
                    };
                    let count = PLANET_ORDER
                        .iter()
                        .filter(|id| self.sign_of(planet_name(id)) == Some(sign))
                        .count();
                    return count == 1;
                }
            }
            if let Some(last) = name.chars().last().filter(|c| "东南西北".contains(*c)) {
                let star = name.chars().next().unwrap_or(' ').to_string();
                let Some(sign) = self.sign_of(&star) else {
                    return false;
                };
                let zi = SIGN_ZI[wrap(sign, 12)];
                return match last {
                    '东' => "寅卯辰",
                    '南' => "巳午未",
                    '西' => "申酉戌",
                    _ => "亥子丑",
                }
                .contains(zi);
            }
            if let Some(subject) = name.strip_suffix("失垣") {
                let ruler = match subject {
                    "官" => Some(self.ruler(self.house_signs["官禄"])),
                    "福" => Some(self.ruler(self.house_signs["福德"])),
                    s if s.chars().count() == 1 => Some(s.to_string()),
                    _ => None,
                };
                let Some(ruler) = ruler else { return false };
                let Some(sign) = self.sign_of(&ruler) else {
                    return false;
                };
                return same(
                    &Term::Text(self.ruler(sign)),
                    &overcome(&ruler).map_or(Term::Missing, |v| Term::Text(v.into())),
                );
            }
            if let Some(subject) = name.strip_suffix("失躔") {
                let Some(obj) = self.object(subject) else {
                    return false;
                };
                let su = obj["su28"].as_str().unwrap_or("");
                return same(
                    &Term::Text(su_ruler(su).into()),
                    &overcome(subject).map_or(Term::Missing, |v| Term::Text(v.into())),
                );
            }
            if let Some(subject) = name.strip_suffix('垣') {
                let Some(sign) = self.sign_of(subject) else {
                    return false;
                };
                return self.ruler(sign) == subject;
            }
            if let Some(subject) = name.strip_suffix('殿') {
                let Some(obj) = self.object(subject) else {
                    return false;
                };
                return su_ruler(obj["su28"].as_str().unwrap_or("")) == subject;
            }
            if let Some(subject) = name.strip_suffix('生') {
                let Some(sign) = self.sign_of(subject) else {
                    return false;
                };
                return same(
                    &Term::Text(self.ruler(sign)),
                    &helper(subject).map_or(Term::Missing, |v| Term::Text(v.into())),
                );
            }
            if name == "命宫歧" || name == "命宿歧" || name == "命坐两歧" {
                let obj = ["LifeMasterDeg74", "Asc", "Sun"]
                    .iter()
                    .find_map(|id| self.by_id.get(id).copied());
                let lon = normalize_degree(position(obj, self.ecliptic));
                let inside = lon % 30.0;
                let near_sign = inside <= 1.0 || inside >= 29.0;
                let near_su = self.chart["fixedStarSu28"].as_array().is_some_and(|rows| {
                    rows.iter().any(|row| {
                        let raw = row
                            .get("ra")
                            .map(|v| original::number(v, -999.0))
                            .unwrap_or(-999.0);
                        if raw < -900.0 {
                            return false;
                        }
                        let d = (lon - normalize_degree(raw)).abs();
                        d.min(360.0 - d) <= 1.0
                    })
                });
                return match name {
                    "命宫歧" => near_sign,
                    "命宿歧" => near_su,
                    _ => near_sign || near_su,
                };
            }
            false
        }
        fn term(&self, raw: &str) -> Term {
            let s = clean_outer(raw);
            for (prefix, mapper) in [
                ("${克", overcome as fn(&str) -> Option<&'static str>),
                ("${生", helper as fn(&str) -> Option<&'static str>),
            ] {
                if let Some(inner) = s.strip_prefix(prefix).and_then(|v| v.strip_suffix('}')) {
                    let inner = inner
                        .strip_prefix('{')
                        .and_then(|v| v.strip_suffix('}'))
                        .unwrap_or(inner);
                    return mapper(&self.term(inner).java_string())
                        .map_or(Term::Missing, |v| Term::Text(v.into()));
                }
            }
            if s.starts_with('@') || s.starts_with('%') {
                return self.at_term(s);
            }
            Term::Text(s.into())
        }
        fn at_term(&self, s: &str) -> Term {
            let op = s.as_bytes()[0];
            let body = s[1..].trim();
            let (name, mut suffix): (String, &str);
            if body.starts_with('{') {
                let Some(end) = matching(body, '{', '}') else {
                    return Term::Text(String::new());
                };
                let inner = body[1..end].trim();
                name = if inner.starts_with('@')
                    || inner.starts_with('%')
                    || inner.starts_with("${")
                {
                    self.term(inner).java_string()
                } else {
                    inner.into()
                };
                suffix = body[end + 1..].trim();
            } else {
                let cut = body
                    .char_indices()
                    .find(|(_, ch)| matches!(ch, '[' | '+' | '-') || ch.is_whitespace())
                    .map_or(body.len(), |(i, _)| i);
                name = body[..cut].to_string();
                suffix = body[cut..].trim();
            }
            let mut value = if op == b'%' {
                let su = self
                    .object(&name)
                    .map(|o| o["su28"].as_str().unwrap_or(""))
                    .unwrap_or("");
                let value = if suffix.starts_with("[1]") {
                    su_ruler(su)
                } else {
                    su
                };
                if suffix.starts_with('[') {
                    if let Some(end) = suffix.find(']') {
                        suffix = suffix[end + 1..].trim();
                    }
                }
                Term::Text(value.into())
            } else {
                self.sign_of(&name)
                    .map_or_else(|| Term::Text(name.clone()), Term::Int)
            };
            while suffix.starts_with('[') {
                let Some(end) = suffix.find(']') else { break };
                let idx = &suffix[1..end];
                if let Term::Int(n) = value {
                    if idx == "0" {
                        value = Term::Text(SIGN_ZI[wrap(n, 12)].into());
                    } else if idx == "1" {
                        value = Term::Text(self.ruler(n));
                    }
                }
                suffix = suffix[end + 1..].trim();
            }
            if let Term::Int(n) = value {
                if suffix.starts_with('+') || suffix.starts_with('-') {
                    value = Term::Int(wrap(n + suffix.parse::<i64>().unwrap_or(0), 12) as i64);
                }
            }
            value
        }
    }
    pub(super) fn patterns(
        chart: &Value,
        by_id: &HashMap<&str, &Value>,
        params: &Value,
        life: usize,
        body: usize,
        god_hits: &[Value],
        ecliptic: bool,
    ) -> Vec<Value> {
        let ctx = Context::new(chart, by_id, params, life, body, god_hits, ecliptic);
        let mut valid = HashSet::new();
        for _ in 0..4 {
            let mut changed = false;
            for rule in rules() {
                if !valid.contains(&rule.name) && ctx.eval(&rule.expr, &valid) {
                    valid.insert(rule.name.clone());
                    changed = true;
                }
            }
            if !changed {
                break;
            }
        }
        let mut rejected = HashSet::new();
        for rule in rules() {
            if valid.contains(&rule.name) {
                rejected.extend(rule.rejects.iter().cloned());
            }
        }
        let mut hits: Vec<&Rule> = rules()
            .iter()
            .filter(|r| {
                valid.contains(&r.name)
                    && r.display
                    && !rejected.contains(&r.name)
                    && !rejected.contains(&r.output_name)
            })
            .collect();
        hits.sort_by(|a, b| {
            let la = if a.level == "good" { 0 } else { 1 };
            let lb = if b.level == "good" { 0 } else { 1 };
            la.cmp(&lb)
                .then_with(|| b.moira_level.cmp(&a.moira_level))
                .then_with(|| b.moira_rank.cmp(&a.moira_rank))
                .then_with(|| a.output_name.cmp(&b.output_name))
        });
        hits.into_iter().map(|r|json!({"name":r.output_name,"ruleName":r.name,"level":r.level,
            "moiraLevel":r.moira_level,"moiraRank":r.moira_rank,"score":r.score,"source":"moira_s.prop","dsl":r.expr,
            "detail":format!("{}：{}。",if r.level=="good"{"政余喜格"}else{"政余忌格"},r.name)})).collect()
    }
}
