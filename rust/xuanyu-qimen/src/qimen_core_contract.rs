//! 奇门遁甲「固定核心」BFF 契约（webqimensrv.py 逐字段还原）。
//!
//! 旧 Java BFF 把 `/api/v1/charts/calculate {kind:"qimen"}` 转给 Python
//! `websrv/webqimensrv.py`，返回值是 `{source,engine,mode,modeLabel,...,
//! selected,raw,allRaw,sections,capabilities}`。本模块用 Rust 原生盘面重算同一
//! 契约，供 `rust/server-rs` 直接输出；Tauri 桌面原生结果形状不变。
//!
//! 数据来源：
//! - 時家/年家/日家：`crate::qimen_native_pan::full_birth` 已验证的原生九宫；
//! - 金函：共享历法的日柱、节气分盘 + 本文件逐字移植的 `gpan()`；
//! - 刻家：逐字移植 `config.pan_*_minute` 与 `zhifu_n_zhishi_ke`；
//! - 暗干/飞干、刻家天盘：从原版源码抽出的字面表
//!   `web/src-tauri/test-data/qimen-python-kinqimen-source-tables.json`
//!   （由 `scripts/extract_kinqimen_source_tables.py` 解析源码字面量，不在运行时跑旧核心）。
//!
//! 铁律：不认识的输入/缺失的源表一律报错（fail-closed），绝不补默认盘。

use serde_json::{json, Map, Value};
use std::sync::OnceLock;

const GAN: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const ZHI: [&str; 12] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
/// 洛书九宫（原版 `config.eight_gua`）。
const LUO9: [&str; 9] = ["坎", "坤", "震", "巽", "中", "乾", "兌", "艮", "離"];
/// 原版 `config.clockwise_eightgua`。
const CW8: [&str; 8] = ["坎", "艮", "震", "巽", "離", "坤", "兌", "乾"];
const DOOR_R: [&str; 8] = ["休", "生", "傷", "杜", "景", "死", "驚", "開"];
const STAR_R: [&str; 8] = ["蓬", "任", "沖", "輔", "英", "禽", "柱", "心"];
/// 原版 `pan_star` 的宫位顺序星表（`config.eight_gua` 对应）。
const STAR_BY_PALACE: [&str; 9] = ["蓬", "芮", "沖", "輔", "禽", "心", "柱", "任", "英"];
const GOLD_STARS: [&str; 9] = ["太乙", "攝提", "軒轅", "招搖", "天符", "青龍", "咸池", "太陰", "天乙"];
const CRANE_GUA: [&str; 8] = ["巽", "離", "坤", "兌", "乾", "坎", "天", "艮"];
const CRANE_LEN: [usize; 8] = [6, 5, 6, 5, 6, 5, 16, 6];
const GTW: [&str; 12] = [
    "地籥", "六賊", "五符", "天曹", "地符", "風伯", "雷公", "雨師", "風雲", "唐符", "國印", "天關",
];
const GTW_START: [&str; 10] = [
    "地籥", "天關", "唐符", "風雲", "唐符", "風雲", "雷公", "風伯", "天曹", "五符",
];
const MODE_LABELS: [(&str, &str); 5] = [
    ("year", "年家奇门"),
    ("hour", "时家奇门"),
    ("minute", "刻家奇门"),
    ("golden", "金函玉镜"),
    ("overall", "综合排盘"),
];

fn text(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn num(v: &Value, default: i64) -> i64 {
    v.as_i64()
        .or_else(|| v.as_u64().map(|x| x as i64))
        .or_else(|| v.as_f64().filter(|x| x.is_finite()).map(|x| x.trunc() as i64))
        .or_else(|| v.as_str().and_then(|s| s.trim().parse::<i64>().ok()))
        .unwrap_or(default)
}
fn jiazi() -> &'static Vec<String> {
    static J: OnceLock<Vec<String>> = OnceLock::new();
    J.get_or_init(|| {
        (0..60)
            .map(|i| format!("{}{}", GAN[i % 10], ZHI[i % 12]))
            .collect()
    })
}
fn jiazi_index(gz: &str) -> Option<usize> {
    jiazi().iter().position(|x| x == gz)
}
fn new_list<T: Clone + PartialEq>(list: &[T], at: &T) -> Result<Vec<T>, String> {
    let i = list
        .iter()
        .position(|x| x == at)
        .ok_or_else(|| "原版旋转表缺少锚点".to_string())?;
    let mut out = Vec::with_capacity(list.len());
    out.extend_from_slice(&list[i..]);
    out.extend_from_slice(&list[..i]);
    Ok(out)
}
fn reversed<T: Clone>(list: &[T]) -> Vec<T> {
    list.iter().rev().cloned().collect()
}
/// 与 `new_list` 相同，但用于 `&[&str]`：只借用入参切片，返回值不绑定锚点生命周期。
fn rotate_refs<'a>(list: &[&'a str], at: &str) -> Result<Vec<&'a str>, String> {
    let i = list
        .iter()
        .position(|x| *x == at)
        .ok_or_else(|| "原版旋转表缺少锚点".to_string())?;
    let mut out = Vec::with_capacity(list.len());
    out.extend_from_slice(&list[i..]);
    out.extend_from_slice(&list[..i]);
    Ok(out)
}
fn chars(s: &str) -> Vec<char> {
    s.chars().collect()
}
fn char_string(c: char) -> String {
    c.to_string()
}

/// 繁简口径：旧 BFF 的返回是繁体字段值，Rust 原盘使用简体。只做字符映射。
fn to_trad(input: &str) -> String {
    input
        .chars()
        .map(|c| match c {
            '阳' => '陽',
            '阴' => '陰',
            '时' => '時',
            '门' => '門',
            '冲' => '沖',
            '辅' => '輔',
            '伤' => '傷',
            '惊' => '驚',
            '开' => '開',
            '离' => '離',
            '兑' => '兌',
            '马' => '馬',
            '驿' => '驛',
            '长' => '長',
            '运' => '運',
            '临' => '臨',
            '带' => '帶',
            '绝' => '絕',
            '养' => '養',
            '谷' => '穀',
            '满' => '滿',
            '种' => '種',
            '处' => '處',
            '蛰' => '蟄',
            '鹤' => '鶴',
            '飞' => '飛',
            '内' => '內',
            other => other,
        })
        .collect()
}
fn gua_of_palace(palace: i64) -> &'static str {
    match palace {
        1 => "坎",
        2 => "坤",
        3 => "震",
        4 => "巽",
        5 => "中",
        6 => "乾",
        7 => "兌",
        8 => "艮",
        9 => "離",
        _ => "",
    }
}
/// 原生九宫 cells/palace 编号用的是盘面网格位（qimen_native_planes::GRID：
/// 巽離坤 / 震中兌 / 艮坎乾），不是洛书宫数；gua_of_palace 才是洛书数→卦。
fn gua_of_grid(pos: i64) -> &'static str {
    match pos {
        1 => "巽",
        2 => "離",
        3 => "坤",
        4 => "震",
        5 => "中",
        6 => "兌",
        7 => "艮",
        8 => "坎",
        9 => "乾",
        _ => "",
    }
}
fn palace_of_gua(gua: &str) -> i64 {
    match gua {
        "坎" => 1,
        "坤" => 2,
        "震" => 3,
        "巽" => 4,
        "中" => 5,
        "乾" => 6,
        "兌" => 7,
        "艮" => 8,
        "離" => 9,
        _ => 0,
    }
}
fn xun_head(gz: &str) -> Result<String, String> {
    let i = jiazi_index(gz).ok_or_else(|| format!("非法干支 {gz}"))?;
    Ok(jiazi()[i / 10 * 10].clone())
}
fn xun_stem(gz: &str) -> Result<&'static str, String> {
    match xun_head(gz)?.as_str() {
        "甲子" => Ok("戊"),
        "甲戌" => Ok("己"),
        "甲申" => Ok("庚"),
        "甲午" => Ok("辛"),
        "甲辰" => Ok("壬"),
        "甲寅" => Ok("癸"),
        other => Err(format!("非法旬首 {other}")),
    }
}
fn void_of(gz: &str) -> Result<&'static str, String> {
    match xun_head(gz)?.as_str() {
        "甲子" => Ok("戌亥"),
        "甲戌" => Ok("申酉"),
        "甲申" => Ok("午未"),
        "甲午" => Ok("辰巳"),
        "甲辰" => Ok("寅卯"),
        "甲寅" => Ok("子丑"),
        other => Err(format!("非法旬首 {other}")),
    }
}
/// `config.shun(gz)`：原版只返回旬首天干。
fn shun(gz: &str) -> Result<&'static str, String> {
    let mut it = gz.chars();
    let g = it.next().ok_or("干支缺失")?;
    let z = it.next().ok_or("干支缺失")?;
    let d1 = ZHI
        .iter()
        .position(|x| x.chars().next() == Some(z))
        .ok_or("地支非法")? as i64
        + 1;
    let d2 = GAN
        .iter()
        .position(|x| x.chars().next() == Some(g))
        .ok_or("天干非法")? as i64
        + 1;
    let mut diff = d1 - d2;
    if diff < 0 {
        diff += 12;
    }
    Ok(match diff {
        0 => "戊",
        10 => "己",
        8 => "庚",
        6 => "辛",
        4 => "壬",
        2 => "癸",
        _ => return Err(format!("旬首天干越界 {gz}")),
    })
}
fn ju_day(day: &str) -> Result<&'static str, String> {
    let stem = day.chars().next().ok_or("日柱缺失")?;
    Ok(match stem {
        '甲' | '己' => "甲己日",
        '乙' | '庚' => "乙庚日",
        '丙' | '辛' => "丙辛日",
        '丁' | '壬' => "丁壬日",
        '戊' | '癸' => "戊癸日",
        _ => return Err("日干非法".into()),
    })
}
fn yuan_index(gz: &str) -> Result<usize, String> {
    let i = jiazi_index(gz).ok_or_else(|| format!("非法干支 {gz}"))?;
    Ok((i / 5) % 3)
}
fn yuan_name(i: usize) -> &'static str {
    ["上元", "中元", "下元"][i % 3]
}
/// 原版 `config.gangzhi(...)[4]`：刻柱/分柱。
fn minute_pillar(day: &str, hour: i64, minute: i64) -> Result<String, String> {
    let stem = day.chars().next().ok_or("日柱缺失")?;
    let zi = match stem {
        '甲' | '己' => "甲子",
        '乙' | '庚' => "丙子",
        '丙' | '辛' => "戊子",
        '丁' | '壬' => "庚子",
        '戊' | '癸' => "壬子",
        _ => return Err("日干非法".into()),
    };
    let zi_stem = zi.chars().next().unwrap();
    let anchor = match zi_stem {
        '丙' | '辛' => "甲午",
        '丁' | '壬' => "丙午",
        '戊' | '癸' => "戊午",
        '甲' | '己' => "庚午",
        '乙' | '庚' => "壬午",
        _ => return Err("子柱非法".into()),
    };
    let start = jiazi_index(anchor).ok_or("分柱锚点非法")?;
    let index = (hour * 6 + minute / 10).rem_euclid(60) as usize;
    Ok(jiazi()[(start + index) % 60].clone())
}
/// 上一甲子日柱（晚子时 after23 进位时还原民用日）。
fn prev_jiazi(day: &str) -> Result<String, String> {
    let i = jiazi_index(day).ok_or_else(|| format!("非法日柱 {day}"))?;
    Ok(jiazi()[(i + 59) % 60].clone())
}
fn parse_ymdhms(date: &str, time: &str) -> Result<(i64, i64, i64, i64, i64), String> {
    let negative=date.starts_with('-');
    let d: Vec<&str> = date.trim_start_matches('-').split('-').collect();
    if d.len() != 3 {
        return Err(format!("日期必须为 YYYY-MM-DD：{date}"));
    }
    let t: Vec<&str> = time.split(':').collect();
    if t.len() < 2 {
        return Err(format!("时间必须为 HH:MM[:SS]：{time}"));
    }
    let y = d[0].parse::<i64>().map_err(|_| "年份非法")? * if negative{-1}else{1};
    let m = d[1].parse::<i64>().map_err(|_| "月份非法")?;
    let day = d[2].parse::<i64>().map_err(|_| "日非法")?;
    let h = t[0].parse::<i64>().map_err(|_| "小时非法")?;
    let mi = t[1].parse::<i64>().map_err(|_| "分钟非法")?;
    if !(1..=12).contains(&m)
        || !(1..=31).contains(&day)
        || !(0..=23).contains(&h)
        || !(0..=59).contains(&mi)
    {
        return Err("日期时间越界".into());
    }
    Ok((y, m, day, h, mi))
}
fn option_of(flat: &Value) -> i64 {
    match text(&flat["qijuMethod"]).trim() {
        "chaibu" => 1,
        "zhirun" => 2,
        "maoshan" => 3,
        "wurun" => 4,
        _ => num(&flat["option"], 2),
    }
}
fn option_label(option: i64) -> &'static str {
    match option {
        1 => "拆補",
        2 => "置閏",
        3 => "茅山",
        4 => "無閏",
        _ => "",
    }
}
fn qiju_method_of(option: i64) -> &'static str {
    if option == 2 {
        "zhirun"
    } else {
        "chaibu"
    }
}
fn qiju_method_native(option: i64) -> &'static str {
    match option {
        1 => "chaibu",
        2 => "zhirun",
        3 => "maoshan",
        4 => "wurun",
        _ => "zhirun",
    }
}
fn mode_of(flat: &Value) -> String {
    let raw = text(&flat["qimenMode"]);
    if !raw.is_empty() {
        return match raw {
            "year" => "year",
            "hour" => "hour",
            "minute" => "minute",
            "golden" => "golden",
            "overall" => "overall",
            _ => "hour",
        }
        .to_string();
    }
    match num(&flat["paiPanType"], 3) {
        0 => "year",
        4 => "minute",
        6 => "golden",
        5 => "overall",
        _ => "hour",
    }
    .to_string()
}
fn mode_label(mode: &str) -> &'static str {
    MODE_LABELS
        .iter()
        .find(|(k, _)| *k == mode)
        .map(|(_, v)| *v)
        .unwrap_or("时家奇门")
}
fn star_out(raw: &str) -> String {
    let s = if raw == "内" { "禽" } else { raw };
    to_trad(s)
}
fn god_out(raw: &str, yang: bool) -> String {
    if yang {
        match raw {
            "虎" => "勾".into(),
            "玄" => "雀".into(),
            _ => to_trad(raw),
        }
    } else {
        to_trad(raw)
    }
}
fn horse_map(day: &str, hour: &str) -> Result<Value, String> {
    let day_zhi = day.chars().nth(1).ok_or("日支缺失")?;
    let hour_zhi = hour.chars().nth(1).ok_or("时支缺失")?;
    let tian = match day_zhi {
        '寅' | '申' => "午",
        '卯' | '酉' => "申",
        '辰' | '戌' => "戌",
        '巳' | '亥' => "子",
        '午' | '子' => "寅",
        '丑' | '未' => "辰",
        _ => return Err("日支非法".into()),
    };
    let ding = match xun_head(day)?.as_str() {
        "甲子" => "卯",
        "甲戌" => "丑",
        "甲申" => "亥",
        "甲午" => "酉",
        "甲辰" => "未",
        "甲寅" => "巳",
        _ => return Err("旬首非法".into()),
    };
    let yi = if "申子辰".contains(hour_zhi) {
        "寅"
    } else if "寅午戌".contains(hour_zhi) {
        "申"
    } else if "巳酉丑".contains(hour_zhi) {
        "亥"
    } else if "亥卯未".contains(hour_zhi) {
        "巳"
    } else {
        return Err("时支非法".into());
    };
    let mut m = Map::new();
    m.insert("天馬".into(), json!(tian));
    m.insert("丁馬".into(), json!(ding));
    m.insert("驛馬".into(), json!(yi));
    Ok(Value::Object(m))
}
/// 原版 `config.find_shier_luck(gan)`，按原版插入顺序返回 (地支, 长生十二神)。
fn shier_luck(stem: char) -> Result<Vec<(char, &'static str)>, String> {
    const EVEN_STATES: [&str; 12] = [
        "長生", "沐浴", "冠帶", "臨冠", "帝旺", "衰", "病", "死", "墓", "絕", "胎", "養",
    ];
    const ODD_STATES: [&str; 12] = [
        "死", "病", "衰", "帝旺", "臨冠", "冠帶", "沐浴", "長生", "養", "胎", "絕", "墓",
    ];
    let idx = GAN
        .iter()
        .position(|x| x.chars().next() == Some(stem))
        .ok_or("天干非法")?;
    let starts = ['亥', '寅', '寅', '巳', '申'];
    let start = starts[idx / 2];
    let states: &[&'static str; 12] = if idx % 2 == 0 { &EVEN_STATES } else { &ODD_STATES };
    let order = new_list(&chars(&ZHI.join("")), &start)?;
    Ok(order.into_iter().zip(states.iter().copied()).collect())
}
fn chang_sheng(
    day: &str,
    sky: &Map<String, Value>,
    earth: &Map<String, Value>,
) -> Result<Value, String> {
    let stem = day.chars().next().ok_or("日柱缺失")?;
    let luck = shier_luck(stem)?;
    let mapping: [(char, char); 12] = [
        ('子', '癸'),
        ('丑', '己'),
        ('寅', '甲'),
        ('卯', '乙'),
        ('辰', '戊'),
        ('巳', '丙'),
        ('午', '丁'),
        ('未', '己'),
        ('申', '庚'),
        ('酉', '辛'),
        ('戌', '戊'),
        ('亥', '壬'),
    ];
    // Python: {di_zhi_mapping.get(k): v for k, v in luck.items()} — later
    // duplicate branch stems overwrite earlier ones, so preserve source order.
    let mut inv: Vec<(char, &'static str)> = Vec::new();
    for (branch, state) in luck {
        let target = mapping
            .iter()
            .find(|(b, _)| *b == branch)
            .map(|(_, s)| *s)
            .ok_or("长生地支映射缺失")?;
        if let Some(slot) = inv.iter_mut().find(|(s, _)| *s == target) {
            slot.1 = state;
        } else {
            inv.push((target, state));
        }
    }
    let state_of = |stem: &str| -> Value {
        stem.chars()
            .next()
            .and_then(|c| inv.iter().find(|(s, _)| *s == c).map(|(_, v)| json!(*v)))
            .unwrap_or(Value::Null)
    };
    let mut sky_new = Map::new();
    for (gua, value) in sky {
        let stem = text(value);
        let mut inner = Map::new();
        inner.insert(stem.to_owned(), state_of(stem));
        sky_new.insert(gua.clone(), Value::Object(inner));
    }
    let mut earth_new = Map::new();
    for (gua, value) in earth {
        let stem = text(value);
        let mut inner = Map::new();
        inner.insert(stem.to_owned(), state_of(stem));
        earth_new.insert(gua.clone(), Value::Object(inner));
    }
    Ok(json!({"天盤": sky_new, "地盤": earth_new}))
}

/// 金函日家 `Qimen.gpan()` 的逐字移植。只依赖真实日柱与冬/夏至分盘。
fn gpan(flat: &Value, day: &str) -> Result<Value, String> {
    // Qimen.gpan() and pan() use the same config.gangzhi day, including after23NewDay.
    // The separate birth-page Jinhan calendar uses a different day/solar-time basis.
    let (year, _, _, _, _) = parse_ymdhms(text(&flat["date"]), text(&flat["time"]))?;
    let yang = if !(1800..=2399).contains(&year) {
        let term=xuanyu_bazi::kin_civil_calendar::solar_term_name(flat)?;
        let index=xuanyu_bazi::sxtwl_jieqi::TERM_NAMES.iter().position(|t|*t==term).ok_or("节气名称无效")?;
        xuanyu_bazi::sxtwl_jieqi::is_yang_half(index)
    } else {
        let term = xuanyu_bazi::sxtwl_jieqi::current_term(text(&flat["date"]), text(&flat["time"]))?;
        xuanyu_bazi::sxtwl_jieqi::is_yang_half(term.index)
    };
    if day.chars().count()!=2{return Err("金函日柱缺失".into())}
    let d = jiazi_index(day).ok_or("金函日柱非法")?;
    // 值符落宫：原版 ty_doors 60 甲子循环表。
    let ty_doors: [char; 9] = if yang {
        ['艮', '離', '坎', '坤', '震', '巽', '中', '乾', '兌']
    } else {
        ['坤', '坎', '離', '艮', '兌', '乾', '中', '巽', '震']
    };
    let gong = ty_doors[d % 9];
    let rotate_order: Vec<char> = if yang {
        chars(&LUO9.join(""))
    } else {
        reversed(&chars(&LUO9.join("")))
    };
    let a_gong = new_list(&rotate_order, &gong)?;
    let mut stars = Map::new();
    for (gua, star) in a_gong.iter().zip(GOLD_STARS.iter()) {
        stars.insert(char_string(*gua), json!(star));
    }
    // 八门：60 甲子按 3 日一组循环八宫；陰遁沿反向宫序（eg 反转）。
    let eg: Vec<char> = chars("坎坤震巽乾兌艮離");
    let eg_seq: Vec<char> = if yang { eg.clone() } else { reversed(&eg) };
    let rest = eg_seq[(d / 3) % 8];
    let rest_text = char_string(rest);
    let door_order: Vec<&'static str> = if yang {
        rotate_refs(&CW8, &rest_text)?
    } else {
        rotate_refs(&reversed(&CW8), &rest_text)?
    };
    let mut doors = Map::new();
    for (gua, door) in door_order.iter().zip(DOOR_R.iter()) {
        doors.insert((*gua).to_owned(), json!(door));
    }
    doors.insert("中".into(), json!(""));
    // 十二神：按日干取原版 gtw 表。
    let stem = day.chars().next().ok_or("日干缺失")?;
    let stem_index = GAN
        .iter()
        .position(|x| x.chars().next() == Some(stem))
        .ok_or("日干非法")?;
    let gtw_anchor = GTW_START[stem_index];
    let gtw_order = rotate_refs(&GTW, gtw_anchor)?;
    let mut gods = Map::new();
    for (branch, god) in ZHI.iter().zip(gtw_order.iter()) {
        gods.insert((*branch).to_owned(), json!(god));
    }
    // 鹤神：原版 dict(zip(new_list(jiazi(),"庚申"), segments))。
    let start = jiazi_index("庚申").ok_or("庚申锚点缺失")?;
    let mut crane = Map::new();
    for i in 0..8 {
        let key = jiazi()[(start + i) % 60].clone();
        crane.insert(
            key,
            Value::Array(
                (0..CRANE_LEN[i])
                    .map(|_| json!(CRANE_GUA[i]))
                    .collect::<Vec<_>>(),
            ),
        );
    }
    // 原版 `self.crane_god().get(dgz)`：表外日柱（庚申~丁卯 8 键之外）为 None → null，
    // 不得升级为错误（kinqimen.py gpan）。例：1990-05-18 癸未日 → 鶴神 null。
    let day_list = crane.get(day).cloned().unwrap_or(Value::Null);
    let mut out = Map::new();
    out.insert(
        "局".into(),
        json!(format!("{}遁{}日", if yang { "陽" } else { "陰" }, day)),
    );
    out.insert("鶴神".into(), day_list);
    out.insert("星".into(), Value::Object(stars));
    out.insert("門".into(), Value::Object(doors));
    out.insert("神".into(), Value::Object(gods));
    Ok(Value::Object(out))
}

/// 年家奇门 `Qimen.ypan()`。
/// `Qimen.ypan`：原版 `year_yuen` 的 return 在循环体内，年份 >=1324 首个边界
/// 即返回前一边界(yuen_list 末位=下元甲子)；表外亦回下元甲子 —— 恒为陰七局。
fn ypan(_year: i64) -> &'static str {
    "陰七局"
}

fn table_cell_guas() -> [&'static str; 9] {
    ["坎", "坤", "震", "巽", "中", "乾", "兌", "艮", "離"]
}

/// 按原版 dict 插入顺序重排（JSON 对象比较与 sections 文本都依赖顺序）。
fn reordered(source: &Map<String, Value>, order: &[String]) -> Map<String, Value> {
    let mut out = Map::new();
    for key in order {
        if let Some(value) = source.get(key) {
            out.insert(key.clone(), value.clone());
        }
    }
    for (key, value) in source {
        if !out.contains_key(key) {
            out.insert(key.clone(), value.clone());
        }
    }
    out
}

/// 原版 `pan_earth` 的键顺序：new_list(cnumber, 局数) -> 八/九宫。
fn earth_gua_order(ju_text: &str) -> Vec<String> {
    let numbers: Vec<char> = chars("一二三四五六七八九");
    let number = ju_text
        .chars()
        .find(|c| numbers.contains(c))
        .unwrap_or('一');
    let start = numbers.iter().position(|c| *c == number).unwrap_or(0);
    (0..9)
        .map(|k| gua_of_palace(((start + k) % 9) as i64 + 1).to_string())
        .collect()
}

/// 原版 `pan_sky/pan_door/pan_star/pan_god` 的顺时针八宫顺序。
fn clockwise_gua_order(palace: i64, yang: bool) -> Vec<String> {
    let mut rotate: Vec<&str> = CW8.to_vec();
    if !yang {
        rotate.reverse();
    }
    let anchor = if palace == 5 {
        "坤"
    } else {
        gua_of_palace(palace)
    };
    let start = rotate.iter().position(|x| *x == anchor).unwrap_or(0);
    (0..8)
        .map(|k| rotate[(start + k) % 8].to_string())
        .collect()
}

fn source_tables() -> &'static Value {
    static SRC: OnceLock<Value> = OnceLock::new();
    SRC.get_or_init(|| {
        serde_json::from_str(include_str!(
            "../test-data/qimen-python-kinqimen-source-tables.json"
        ))
        .expect("original kinqimen source tables")
    })
}

/// 時家 `Qimen.pan()` 的契约形状（值全部来自原生九宫）。
fn hour_pan(
    hour_result: &Value,
    option: i64,
    school_yan: bool,
    zhuan_result: Option<&Value>,
) -> Result<Value, String> {
    let pan = &hour_result["pan"];
    let cells = pan["cells"].as_array().ok_or("原生九宫缺失")?;
    if cells.len() != 9 {
        return Err("原生九宫宫数不足".into());
    }
    let gz = &hour_result["ganzhi"];
    let day = text(&gz["day"]).to_owned();
    let hour_gz = text(&gz["time"]).to_owned();
    let yang = !text(&pan["yinYangDun"]).contains('阴');
    let zhi_fu_palace = num(&pan["zhiFuPalace"], 0);
    let zhi_shi_palace = num(&pan["zhiShiPalace"], 0);
    // zhiFuPalace/zhiShiPalace 是网格位（planes GRID），换算成卦再取洛书宫数。
    let zhi_fu_gua = gua_of_grid(zhi_fu_palace);
    let zhi_shi_gua = gua_of_grid(zhi_shi_palace);
    let zhi_fu_luo = palace_of_gua(zhi_fu_gua);
    let zhi_shi_luo = palace_of_gua(zhi_shi_gua);
    let zhi_shi_raw = text(&pan["zhiShi"]);
    let zhi_shi = zhi_shi_raw
        .strip_suffix('门')
        .or_else(|| zhi_shi_raw.strip_suffix('門'))
        .unwrap_or(zhi_shi_raw);
    let chour = xun_head(&hour_gz)?;
    let zhi_fu_gan = xun_stem(&hour_gz)?;
    let mut tian = Map::new();
    let mut tian_chs = Map::new(); // 转盘口径天盘（原版 gong_chengsun 恒用 pan_sky）
    let mut di = Map::new();
    let mut men = Map::new();
    let mut xing = Map::new();
    let mut shen = Map::new();
    for cell in cells {
        let raw_name = text(&cell["palaceName"]);
        let gua = if palace_of_gua(raw_name) > 0 {
            gua_of_palace(palace_of_gua(raw_name)).to_string()
        } else {
            to_trad(raw_name)
        };
        let center = cell["isCenter"].as_bool().unwrap_or(false);
        // 飛盤原版 to_gua() 恒出九宫（含中宫与空值）；轉盤原版仅给值符落中宫时补回。
        let fei = school_yan;
        let di_gan = text(&cell["diGan"]);
        if fei || !di_gan.is_empty() {
            di.insert(gua.clone(), json!(di_gan));
        }
        if center {
            // 转盘口径 pan_sky(長生運恒用)：值符落中宫→只给八宫；否则补回中宫。
            if zhi_fu_palace != 5 {
                let tian_gan = text(&cell["tianGan"]);
                if !tian_gan.is_empty() {
                    tian_chs.insert(gua.clone(), json!(tian_gan));
                }
            }
            if !fei {
                if zhi_fu_palace != 5 {
                    let tian_gan = text(&cell["tianGan"]);
                    if !tian_gan.is_empty() {
                        tian.insert(gua, json!(tian_gan));
                    }
                }
                continue;
            }
        }
        let tian_gan = text(&cell["tianGan"]);
        if fei || !tian_gan.is_empty() {
            tian.insert(gua.clone(), json!(tian_gan));
        }
        if !tian_gan.is_empty() && !(center && zhi_fu_palace == 5) && !fei {
            tian_chs.insert(gua.clone(), json!(tian_gan));
        }
        let door = text(&cell["door"]);
        if fei || !door.is_empty() {
            men.insert(gua.clone(), json!(to_trad(door)));
        }
        let star = text(&cell["tianXing"]);
        if fei || !star.is_empty() {
            xing.insert(gua.clone(), json!(star_out(star)));
        }
        let god = text(&cell["god"]);
        if fei || !god.is_empty() {
            shen.insert(gua, json!(god_out(god, yang)));
        }
    }
    // 原版值符星 = 旬首遁干所落宫位之本位星（zhifu_pai v[0]宫 → 八神序），芮不并入禽。
    let dun_luo = di
        .iter()
        .find_map(|(g, s)| (s.as_str() == Some(zhi_fu_gan)).then(|| palace_of_gua(g)))
        .unwrap_or(0);
    let zhi_fu_star = STAR_BY_PALACE[(dun_luo.max(1) as usize - 1) % 9].to_string();
    // 与原版 dict 插入顺序一致（金标是 JSON 深比较，顺序参与相等性）。
    let star_order = clockwise_gua_order(zhi_fu_luo, yang);
    let door_order_keys = clockwise_gua_order(zhi_shi_luo, yang);
    let earth_order = earth_gua_order(text(&pan["juText"]));
    let _luo9_order: Vec<String> = LUO9.iter().map(|s| s.to_string()).collect();
    // 原版 pan_sky 分支：时干为甲时 fu_location=None → 直接返回 pan_earth（洛书序，天盘同地盘）。
    let pan_earth_branch = hour_gz.starts_with('甲')
        && zhi_fu_star != "禽"
        && zhi_fu_luo != 5
        && dun_luo != 5;
    let fei = school_yan;
    let di = reordered(&di, &earth_order);
    // pan_feipan（原版飞盘洛书飞布）：天盘/门/星/神/值符值使全部自算，不经 cells。
    let mut zhi_fu_shi = json!({
        "值符天干": [chour, zhi_fu_gan],
        "值符星宮": [zhi_fu_star, zhi_fu_gua],
        "值使門宮": [to_trad(zhi_shi), zhi_shi_gua],
    });
    let mut tian_yi = STAR_BY_PALACE[(zhi_fu_luo.max(1) as usize - 1) % 9];
    let (mut tian, men, xing, shen) = if fei {
        // earth_gong: 洛书宫→地盘干；hv=遁干落宫; pp=时干落宫(甲→hv)
        let mut pal_stem = vec![String::new(); 10];
        for (g, s) in di.iter() {
            let p = palace_of_gua(g) as usize;
            if p > 0 {
                pal_stem[p] = s.as_str().unwrap_or("").to_string();
            }
        }
        let time_gan = hour_gz.chars().next().map(|c| c.to_string()).unwrap_or_default();
        let hv = (1..=9usize).find(|p| pal_stem[*p] == *zhi_fu_gan).unwrap_or(5);
        let mut pp = hv;
        if time_gan != "甲" {
            if let Some(g) = (1..=9usize).find(|p| pal_stem[*p] == time_gan) {
                pp = g;
            }
        }
        let xord = GAN.iter().position(|x| *x == time_gan).map(|i| i + 1).unwrap_or(1);
        let step: i64 = if yang { 1 } else { -1 };
        let lp9 = |n: i64| -> usize { ((n - 1).rem_euclid(9) + 1) as usize };
        let pu = lp9(hv as i64 + step * (xord as i64 - 1));
        let hv_eff = if hv == 5 { 2 } else { hv };
        const GATE_HOME: [&str; 10] = ["", "休", "死", "傷", "杜", "", "開", "驚", "生", "景"];
        let mut tian = Map::new();
        let mut men = Map::new();
        let mut xing = Map::new();
        let mut shen = Map::new();
        let dsky = pp as i64 - hv as i64;
        let dgate = pu as i64 - hv_eff as i64;
        let mut gate_pos: Vec<Option<&str>> = vec![None; 10];
        for hk in [1usize, 8, 3, 4, 9, 2, 7, 6] {
            gate_pos[lp9(hk as i64 + dgate)] = Some(GATE_HOME[hk]);
        }
        // 九神原版固定 符蛇陰合勾常雀地天，占位去重（lp(P+i*step) 首次写入）。
        let gods9 = ["符", "蛇", "陰", "合", "勾", "常", "雀", "地", "天"];
        let mut god_pos: Vec<Option<&str>> = vec![None; 10];
        for (i, g) in gods9.iter().enumerate() {
            let np = lp9(pp as i64 + i as i64 * step);
            if god_pos[np].is_none() {
                god_pos[np] = Some(*g);
            }
        }
        for hj in 1..=9usize {
            // 星随干同移：star_g[lp(hj+dsky)] = 本位星(hj)
            let np = lp9(hj as i64 + dsky);
            xing.insert(LUO9[np - 1].into(), json!(STAR_BY_PALACE[hj - 1].to_string()));
            tian.insert(LUO9[np - 1].into(), json!(pal_stem[hj].clone()));
        }
        for g in 1..=9usize {
            men.insert(LUO9[g - 1].into(), json!(gate_pos[g].unwrap_or("")));
            shen.insert(LUO9[g - 1].into(), json!(god_pos[g].unwrap_or("")));
        }
        zhi_fu_shi = json!({
            "值符天干": [chour, zhi_fu_gan],
            "值符星宮": [STAR_BY_PALACE[hv - 1], LUO9[pp - 1]],
            "值使門宮": [GATE_HOME[hv_eff], LUO9[pu - 1]],
        });
        (tian, men, xing, shen)
    } else {
        let star_order = star_order.clone();
        if pan_earth_branch {
            (
                di.clone(),
                reordered(&men, &door_order_keys),
                reordered(&xing, &star_order),
                reordered(&shen, &star_order),
            )
        } else {
            (
                reordered(&tian, &star_order),
                reordered(&men, &door_order_keys),
                reordered(&xing, &star_order),
                reordered(&shen, &star_order),
            )
        }
    };
    // 天乙与長生運均取自转盘 pan_sky 口径（原版 gong_chengsun/tianyi 用時家值符）。
    if let Some(zhuan) = zhuan_result {
        let zcells = zhuan["pan"]["cells"].as_array();
        let zzfp = num(&zhuan["pan"]["zhiFuPalace"], 0);
        let zzfl = palace_of_gua(gua_of_grid(zzfp));
        tian_yi = STAR_BY_PALACE[(zzfl.max(1) as usize - 1) % 9];
        if let Some(zcells) = zcells {
            tian_chs.clear();
            for cell in zcells {
                let name = text(&cell["palaceName"]);
                let gua = if palace_of_gua(name) > 0 {
                    gua_of_palace(palace_of_gua(name)).to_string()
                } else {
                    to_trad(name)
                };
                let tg = text(&cell["tianGan"]);
                let center = cell["isCenter"].as_bool().unwrap_or(false);
                if center && zzfp == 5 {
                    continue;
                }
                if !tg.is_empty() {
                    tian_chs.insert(gua, json!(tg));
                }
            }
        }
    }
    let mut tian_chs = if pan_earth_branch {
        di.clone()
    } else {
        reordered(&tian_chs, &star_order)
    };
    // 原版 pan_sky 只在两种分支下返回八宫：值符星落中宫，或值符星为禽且
    // 遁干落中宫（23:30 一类晚子时）；其余情况补回「中」= 地盘同宫干。
    // 飞盘（pan_feipan）恒出九宫。
    let omit_center = !fei && (zhi_fu_luo == 5 || (zhi_fu_star == "禽" && dun_luo == 5));
    if omit_center {
        tian.remove("中");
        tian_chs.remove("中");
    }
    let horses = horse_map(&day, &hour_gz)?;
    let chang = chang_sheng(&day, &tian_chs, &di)?;
    let mut out = Map::new();
    out.insert("排盤方式".into(), json!(option_label(option)));
    out.insert(
        "盤式".into(),
        json!(if school_yan { "飛盤" } else { "轉盤" }),
    );
    out.insert(
        "干支".into(),
        json!(format!(
            "{}年{}月{}日{}時",
            text(&gz["year"]),
            text(&gz["month"]),
            day,
            hour_gz
        )),
    );
    out.insert("旬首".into(), json!(shun(&day)?));
    out.insert(
        "旬空".into(),
        json!({
            "日空": text(&pan["xunKong"]["日空"]),
            "時空": text(&pan["xunKong"]["时空"]),
        }),
    );
    out.insert("局日".into(), json!(ju_day(&day)?));
    // 原版拆補定局名(qimen_ju_name_chaibu)末字只取元名一字（上/中/下），
    // 置閏(qimen_ju_name_zhirun)为双字（上元/中元/下元）。
    let ju_text = to_trad(text(&pan["juText"]));
    let source_year=xuanyu_bazi::kin_civil_calendar::date_time_parts(&json!({"date":pan["dateStr"],"time":pan["timeStr"]})).map(|p|p.0).unwrap_or(2000);
    let ju_text = if option == 1 || (option >= 2 && !(2..=9998).contains(&source_year)) {
        ju_text.strip_suffix('元').unwrap_or(&ju_text).to_string()
    } else {
        ju_text
    };
    out.insert("排局".into(), json!(ju_text));
    out.insert(
        "節氣".into(),
        json!(to_trad(text(&pan["dingjuJieqi"]))),
    );
    out.insert("值符值使".into(), zhi_fu_shi);
    out.insert("天乙".into(), json!(tian_yi));
    out.insert("天盤".into(), Value::Object(tian));
    out.insert("地盤".into(), Value::Object(di));
    out.insert("門".into(), Value::Object(men));
    out.insert("星".into(), Value::Object(xing));
    out.insert("神".into(), Value::Object(shen));
    out.insert("馬星".into(), horses);
    out.insert("長生運".into(), chang);
    Ok(Value::Object(out))
}

fn minute_ju(hour_gz: &str) -> Result<(String, bool), String> {
    let branch = hour_gz.chars().nth(1).ok_or("时柱缺失")?;
    let yin = "午未申酉戌亥".contains(branch);
    let yuan = yuan_index(hour_gz)?;
    let number = if yin { "九三六" } else { "一七四" }
        .chars()
        .nth(yuan)
        .ok_or("刻家局数缺失")?;
    Ok((
        format!(
            "{}遁{}局{}",
            if yin { "陰" } else { "陽" },
            number,
            yuan_name(yuan)
        ),
        yin,
    ))
}

fn minute_earth(ju: &str, yin: bool) -> Result<Map<String, Value>, String> {
    let numbers = "一二三四五六七八九";
    let num_char = ju.chars().nth(2).ok_or("刻家排局局数缺失")?;
    let start = numbers
        .chars()
        .position(|c| c == num_char)
        .ok_or("刻家排局局数非法")?;
    let stems: Vec<char> = if yin {
        chars("戊乙丙丁癸壬辛庚己")
    } else {
        chars("戊己庚辛壬癸丁丙乙")
    };
    let guas = table_cell_guas();
    let mut out = Map::new();
    for k in 0..9 {
        let n = numbers.chars().nth((start + k) % 9).unwrap();
        let gua = match n {
            '一' => guas[0],
            '二' => guas[1],
            '三' => guas[2],
            '四' => guas[3],
            '五' => guas[4],
            '六' => guas[5],
            '七' => guas[6],
            '八' => guas[7],
            '九' => guas[8],
            _ => return Err("刻家地盘局数非法".into()),
        };
        out.insert(gua.to_owned(), json!(char_string(stems[k])));
    }
    Ok(out)
}

fn minute_sky(ju: &str, minute_gz: &str) -> Result<Map<String, Value>, String> {
    let kook = format!(
        "{}{}",
        ju.chars().next().unwrap_or(' '),
        ju.chars().nth(2).unwrap_or(' ')
    );
    let key = format!("{kook}{minute_gz}");
    let explicit = &source_tables()["skyMinuteExplicit"];
    let seq = explicit
        .get(key.as_str())
        .and_then(Value::as_str)
        .ok_or_else(|| format!("原版刻家天盘源表缺 {key}"))?;
    let guas = table_cell_guas();
    let mut out = Map::new();
    for (gu, ch) in guas.iter().zip(seq.chars()) {
        out.insert((*gu).to_owned(), json!(char_string(ch)));
    }
    Ok(out)
}

struct MinuteZhiFu {
    /// 旋转锚点用的星（芮 被替换成 禽，因为 STAR_R 的八星序列里没有 芮）。
    star: String,
    /// 原版回报用的星：pan_star_minute 只把 芮 替换用于锚点，
    /// zhifu_star 仍保留原星（金标 b17/b23 刻家 值符星宮[0] = 芮，同盘 天乙/星·艮 = 禽）。
    star_raw: String,
    star_palace: String,
    door: String,
    door_palace: String,
    stem: &'static str,
}

fn minute_zhi_fu(
    ju: &str,
    minute_gz: &str,
    earth: &Map<String, Value>,
) -> Result<MinuteZhiFu, String> {
    let kook = format!(
        "{}{}",
        ju.chars().next().unwrap_or(' '),
        ju.chars().nth(2).unwrap_or(' ')
    );
    let chour = xun_head(minute_gz)?;
    let chour_idx = jiazi_index(&chour).ok_or("旬首非法")?;
    let liujia = ["甲子", "甲戌", "甲申", "甲午", "甲辰", "甲寅"];
    let li = liujia
        .iter()
        .position(|x| *x == chour)
        .ok_or("旬首不在六甲")?;
    let zftg = xun_stem(minute_gz)?;
    let stars: [&[&str]; 6] = [
        &["蓬", "芮", "沖", "輔", "禽", "心"],
        &["輔", "禽", "心", "柱", "任", "英"],
        &["柱", "任", "英", "蓬", "芮", "沖"],
        &["英", "任", "柱", "心", "禽", "輔"],
        &["心", "禽", "輔", "沖", "芮", "蓬"],
        &["沖", "芮", "蓬", "英", "任", "柱"],
    ];
    let door_rows: [&[(&str, &str)]; 6] = [
        &[
            ("休", "坎"),
            ("死", "坤"),
            ("傷", "震"),
            ("杜", "巽"),
            ("死", "中"),
            ("開", "乾"),
        ],
        &[
            ("杜", "巽"),
            ("死", "中"),
            ("開", "乾"),
            ("驚", "兌"),
            ("生", "艮"),
            ("景", "離"),
        ],
        &[
            ("驚", "兌"),
            ("生", "艮"),
            ("景", "離"),
            ("休", "坎"),
            ("死", "坤"),
            ("傷", "震"),
        ],
        &[
            ("景", "離"),
            ("生", "艮"),
            ("驚", "兌"),
            ("開", "乾"),
            ("死", "中"),
            ("杜", "巽"),
        ],
        &[
            ("開", "乾"),
            ("死", "中"),
            ("杜", "巽"),
            ("傷", "震"),
            ("死", "坤"),
            ("休", "坎"),
        ],
        &[
            ("傷", "震"),
            ("死", "坤"),
            ("休", "坎"),
            ("景", "離"),
            ("生", "艮"),
            ("驚", "兌"),
        ],
    ];
    let li_group = match kook.as_str() {
        "陽一" => 0,
        "陽四" => 1,
        "陽七" => 2,
        "陰九" => 3,
        "陰六" => 4,
        "陰三" => 5,
        other => return Err(format!("刻家值符未知局 {other}")),
    };
    let star_raw = stars[li_group][li].to_owned();
    let starting_star = star_raw.replace("芮", "禽");
    let (starting_door, starting_head) = door_rows[li_group][li];
    let yin = ju.starts_with('陰');
    let eight_gua = chars(&LUO9.join(""));
    let head_char = starting_head.chars().next().unwrap();
    let door_order = if yin {
        new_list(&reversed(&eight_gua), &head_char)?
    } else {
        new_list(&eight_gua, &head_char)?
    };
    let fifteen: Vec<String> = (0..16)
        .map(|k| jiazi()[(chour_idx + k) % 60].clone())
        .collect();
    let pos = fifteen
        .iter()
        .position(|x| x == minute_gz)
        .ok_or_else(|| format!("刻家分柱 {minute_gz} 不在旬内"))?;
    // 原版 door_order 基于 9 宫（含中宫）循环：cycle(door_order).get(gz[4]) → pos % 9。
    let door_palace = char_string(door_order[pos % door_order.len()]);
    // ep = pan_earth_min_r：天干 -> 宫。
    let mut ep: Vec<(String, String)> = Vec::new();
    for (gua, value) in earth {
        ep.push((text(value).to_owned(), gua.clone()));
    }
    let minute_stem = minute_gz.chars().next().ok_or("分柱缺失")?.to_string();
    let star_palace = ep
        .iter()
        .find(|(s, _)| *s == minute_stem)
        .or_else(|| ep.iter().find(|(s, _)| *s == zftg))
        .map(|(_, g)| g.clone())
        .ok_or("刻家值符落宫缺失")?;
    Ok(MinuteZhiFu {
        star: starting_star,
        star_raw,
        star_palace,
        door: starting_door.to_owned(),
        door_palace,
        stem: zftg,
    })
}

fn rotate_zip8(
    starting_gong: &str,
    starting_value: &str,
    values: &[&str],
    yin: bool,
) -> Result<Map<String, Value>, String> {
    // 原版 pan_door_minute/pan_star_minute 用 clockwise_eightgua（8 宫，无中宫）。
    let eight_gua = chars(&CW8.join(""));
    let rotate = if yin {
        reversed(&eight_gua)
    } else {
        eight_gua.clone()
    };
    let anchor = if starting_gong == "中" {
        '坤'
    } else {
        starting_gong.chars().next().unwrap_or('坤')
    };
    let gong_reorder = new_list(&rotate, &anchor)?;
    let reorder = if yin {
        rotate_refs(&reversed(values), starting_value)?
    } else {
        rotate_refs(values, starting_value)?
    };
    let mut out = Map::new();
    for (gua, value) in gong_reorder.iter().zip(reorder.iter().take(8)) {
        out.insert(char_string(*gua), json!(value));
    }
    Ok(out)
}

/// 刻家 `Qimen.pan_minute()` 的契约形状。
fn minute_pan(hour_result: &Value, option: i64, minute_gz: &str) -> Result<Value, String> {
    let pan = &hour_result["pan"];
    let gz = &hour_result["ganzhi"];
    let day = text(&gz["day"]).to_owned();
    let hour_gz = text(&gz["time"]).to_owned();
    let (ju, yin) = minute_ju(&hour_gz)?;
    let earth = minute_earth(&ju, yin)?;
    let sky = minute_sky(&ju, minute_gz)?;
    let zf = minute_zhi_fu(&ju, minute_gz, &earth)?;
    let door = rotate_zip8(&zf.door_palace, &zf.door, &DOOR_R, yin)?;
    let star = rotate_zip8(&zf.star_palace, &zf.star, &STAR_R, yin)?;
    let god_values: &[&str] = if yin {
        &["符", "蛇", "陰", "合", "虎", "玄", "地", "天"]
    } else {
        &["符", "蛇", "陰", "合", "勾", "雀", "地", "天"]
    };
    // 八神按值符落宫起，原版直接按宫序铺（不 new_list values）。
    let eight_gua = chars(&CW8.join(""));
    let rotate = if yin {
        reversed(&eight_gua)
    } else {
        eight_gua.clone()
    };
    let anchor = if zf.star_palace == "中" {
        '坤'
    } else {
        zf.star_palace.chars().next().unwrap_or('坤')
    };
    let gong_reorder = new_list(&rotate, &anchor)?;
    let mut god = Map::new();
    for (gua, value) in gong_reorder.iter().zip(god_values.iter()) {
        god.insert(char_string(*gua), json!(value));
    }
    // 天乙仍取原版時家值符落宫（`Qimen.tianyi`）；zhiFuPalace 是网格位。
    let zhi_fu_palace = num(&pan["zhiFuPalace"], 0);
    let tian_yi = STAR_BY_PALACE
        [(palace_of_gua(gua_of_grid(zhi_fu_palace)).max(1) as usize - 1) % 9];
    let kook = format!(
        "{}{}",
        ju.chars().next().unwrap_or(' '),
        ju.chars().nth(2).unwrap_or(' ')
    );
    let angan_key = format!("{kook}{minute_gz}");
    let angan = source_tables()["angan"]
        .get(angan_key.as_str())
        .and_then(Value::as_array)
        .ok_or_else(|| format!("原版暗干源表缺 {angan_key}"))?;
    if angan.len() != 10 {
        return Err(format!("原版暗干源表 {angan_key} 长度异常"));
    }
    let guas = table_cell_guas();
    let mut dark = Map::new();
    for (gua, value) in guas.iter().zip(angan.iter().take(9)) {
        let key = value
            .as_str()
            .ok_or_else(|| format!("原版暗干源表 {angan_key} 条目异常"))?;
        dark.insert(key.to_owned(), json!(gua));
    }
    let fei = angan[9]
        .as_str()
        .ok_or_else(|| format!("原版飞干源表 {angan_key} 异常"))?
        .to_owned();
    let horses = horse_map(&day, &hour_gz)?;
    let mut out = Map::new();
    out.insert("排盤方式".into(), json!(option_label(option)));
    out.insert(
        "干支".into(),
        json!(format!(
            "{}年{}月{}日{}時{}分",
            text(&gz["year"]),
            text(&gz["month"]),
            day,
            hour_gz,
            minute_gz
        )),
    );
    out.insert("旬首".into(), json!(shun(&hour_gz)?));
    out.insert(
        "旬空".into(),
        json!({
            "日空": void_of(&hour_gz)?,
            "時空": void_of(minute_gz)?,
        }),
    );
    out.insert("局日".into(), json!(ju_day(&day)?));
    out.insert("排局".into(), json!(ju));
    out.insert(
        "節氣".into(),
        json!(to_trad(text(
            &hour_result["sourceCalendar"]["currentJieqi"]
        ))),
    );
    out.insert(
        "值符值使".into(),
        json!({
            "值符天干": zf.stem,
            "值符星宮": [zf.star_raw, zf.star_palace],
            "值使門宮": [zf.door, zf.door_palace],
        }),
    );
    out.insert("天乙".into(), json!(tian_yi));
    out.insert("天盤".into(), Value::Object(sky));
    out.insert("地盤".into(), Value::Object(earth));
    out.insert("門".into(), Value::Object(door));
    out.insert("星".into(), Value::Object(star));
    out.insert("神".into(), Value::Object(god));
    out.insert("馬星".into(), horses);
    out.insert("暗干".into(), Value::Object(dark));
    out.insert("飛干".into(), json!(fei));
    Ok(Value::Object(out))
}

/* ------------------------- sections（webqimensrv.py 逐字） ------------------------- */

fn format_value(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(s) => s.trim().to_owned(),
        Value::Bool(b) => b.to_string(),
        Value::Number(n) => n.to_string(),
        Value::Array(items) => items
            .iter()
            .map(format_value)
            .filter(|s| !s.is_empty())
            .collect::<Vec<_>>()
            .join("、"),
        Value::Object(map) => map
            .iter()
            .filter_map(|(key, val)| {
                let text = format_value(val);
                if text.is_empty() {
                    None
                } else {
                    Some(format!("{key}：{text}"))
                }
            })
            .collect::<Vec<_>>()
            .join("；"),
    }
}
fn row(label: &str, value: &Value) -> Value {
    let text = format_value(value);
    json!({"label": label, "value": if text.is_empty() { "—".to_owned() } else { text }})
}
fn palace_rows(selected: &Value) -> Vec<Value> {
    let mut rows = Vec::new();
    let order = ["巽", "離", "坤", "震", "中", "兌", "艮", "坎", "乾"];
    let fields = [
        ("天盘", "天盤"),
        ("地盘", "地盤"),
        ("门", "門"),
        ("星", "星"),
        ("神", "神"),
    ];
    for gua in order {
        let mut parts = Vec::new();
        for (label, key) in fields {
            if let Some(value) = selected
                .get(key)
                .and_then(|m| m.get(gua))
                .and_then(Value::as_str)
            {
                if !value.is_empty() {
                    parts.push(format!("{label}{value}"));
                }
            }
        }
        if !parts.is_empty() {
            rows.push(json!({"label": format!("{gua}宫"), "value": parts.join("、")}));
        }
    }
    rows
}
fn build_sections(selected: &Value, all_raw: &Value, mode: &str, option: i64) -> Vec<Value> {
    let mut sections = Vec::new();
    sections.push(json!({
        "title": "起盘",
        "rows": [
            row("起盘方式", &json!(mode_label(mode))),
            row("排盘方式", &json!(option_label(option))),
            row("干支", selected.get("干支").unwrap_or(&Value::Null)),
            row("节气", selected.get("節氣").unwrap_or(&Value::Null)),
            row("排局", selected.get("排局").or_else(|| selected.get("局")).unwrap_or(&Value::Null)),
            row("旬首", selected.get("旬首").unwrap_or(&Value::Null)),
            row("旬空", selected.get("旬空").unwrap_or(&Value::Null)),
            row("局日", selected.get("局日").unwrap_or(&Value::Null)),
            row("天乙", selected.get("天乙").unwrap_or(&Value::Null)),
        ],
    }));
    if let Some(zf) = selected.get("值符值使").filter(|v| v.is_object()) {
        let rows = zf
            .as_object()
            .map(|m| m.iter().map(|(k, v)| row(k, v)).collect::<Vec<_>>())
            .unwrap_or_default();
        sections.push(json!({"title": "值符值使", "rows": rows}));
    }
    let palace = palace_rows(selected);
    if !palace.is_empty() {
        sections.push(json!({"title": "九宫", "rows": palace}));
    }
    for (title, key) in [("马星", "馬星"), ("长生运", "長生運"), ("暗干飞干", "暗干")] {
        if let Some(value) = selected.get(key).filter(|v| !v.is_null()) {
            let truthy = match value {
                Value::Object(m) => !m.is_empty(),
                Value::Array(a) => !a.is_empty(),
                Value::String(s) => !s.is_empty(),
                Value::Bool(b) => *b,
                Value::Number(n) => n.as_f64().unwrap_or(0.0) != 0.0,
                _ => false,
            };
            if truthy {
                let mut rows = vec![row(key, value)];
                if key == "暗干" {
                    if let Some(fei) = selected.get("飛干") {
                        rows.push(row("飛干", fei));
                    }
                }
                sections.push(json!({"title": title, "rows": rows}));
            }
        }
    }
    if let Some(golden) = all_raw.get("金函玉鏡(日家奇門)").filter(|v| v.is_object()) {
        sections.push(json!({
            "title": "金函玉镜",
            "rows": [
                row("局", golden.get("局").unwrap_or(&Value::Null)),
                row("鹤神", golden.get("鶴神").unwrap_or(&Value::Null)),
                row("星", golden.get("星").unwrap_or(&Value::Null)),
                row("门", golden.get("門").unwrap_or(&Value::Null)),
                row("神", golden.get("神").unwrap_or(&Value::Null)),
            ],
        }));
    }
    if let Some(minute) = all_raw.get("刻家奇門").filter(|v| v.is_object()) {
        sections.push(json!({
            "title": "刻家奇门",
            "rows": [
                row("干支", minute.get("干支").unwrap_or(&Value::Null)),
                row("排局", minute.get("排局").unwrap_or(&Value::Null)),
                row("值符值使", minute.get("值符值使").unwrap_or(&Value::Null)),
                row("暗干", minute.get("暗干").unwrap_or(&Value::Null)),
                row("飞干", minute.get("飛干").unwrap_or(&Value::Null)),
            ],
        }));
    }
    let year_pan = selected
        .get("年家")
        .and_then(Value::as_str)
        .map(str::to_owned)
        .or_else(|| {
            all_raw
                .get("年家奇門")
                .and_then(Value::as_str)
                .map(str::to_owned)
        });
    if let Some(year_pan) = year_pan.filter(|s| !s.is_empty()) {
        sections.push(json!({"title": "年家", "rows": [row("年家奇门", &json!(year_pan))]}));
    }
    sections
}

/// 旧 BFF 的 `/qimen/pan` 归一结果。`source` 保留算法血统，`engine` 明确 Rust 实现。
pub fn calculate(params: &Value) -> Result<Value, String> {
    let flat = xuanyu_ephe::chart_parameters::flatten_options(params)?;
    let date = text(&flat["date"]).to_owned();
    let time = text(&flat["time"]).to_owned();
    let (year, _month, _day, hour, minute) = parse_ymdhms(&date, &time)?;
    let option = option_of(&flat);
    let mode = mode_of(&flat);
    let school_raw = text(&flat["school"]);
    let school_yan = school_raw == "飞盘" || school_raw == "飛盤";
    let school_out = if school_yan { "飞盘" } else { "转盘" };

    let mut hour_params = flat.clone();
    if let Some(obj) = hour_params.as_object_mut() {
        obj.insert("paiPanType".into(), json!(3));
        obj.insert("timeAlg".into(), json!(1));
        obj.insert("kinqimenAnchor".into(), json!(true));
        obj.insert("qijuMethod".into(), json!(qiju_method_native(option)));
        obj.insert(
            "school".into(),
            json!(if school_yan { "飞盘" } else { "转盘" }),
        );
    }
    let hour_result = crate::qimen_native_pan::full_birth(&hour_params)?;
    // 飞盘的長生運/天乙/值符落宫口径来自转盘 pan_sky —— 同参数重算一盘转盘。
    let zhuan_result = if school_yan {
        let mut zp = hour_params.clone();
        if let Some(obj) = zp.as_object_mut() {
            obj.insert("school".into(), json!("转盘"));
        }
        crate::qimen_native_pan::full_birth(&zp).ok()
    } else {
        None
    };
    let hour_contract = hour_pan(&hour_result, option, school_yan, zhuan_result.as_ref())?;
    // 分柱锚 = gangzhi1(y,m,d,0,0)[3]，即时辰0点的子时柱——恒取民用日柱：
    // after23 只在 hour==23 进位，故显示日柱回退一天还原民用日。
    let display_day = text(&hour_result["ganzhi"]["day"]);
    let after23_on = flat
        .get("after23NewDay")
        .is_some_and(|v| v.as_i64() == Some(1) || v.as_bool() == Some(true) || v.as_str() == Some("1"));
    let civil_day = if (1..=9999).contains(&year) && hour == 23 && after23_on {
        prev_jiazi(display_day)?
    } else {
        display_day.to_owned()
    };
    let minute_gz = minute_pillar(&civil_day, hour, minute)?;
    let minute_contract = minute_pan(&hour_result, option, &minute_gz)?;
    let golden_contract = gpan(&flat, display_day)?;
    let year_pan = ypan(year).to_owned();

    let selected = match mode.as_str() {
        "year" => json!({"年家": year_pan.clone()}),
        "minute" => minute_contract.clone(),
        "golden" => {
            let mut obj = golden_contract
                .as_object()
                .cloned()
                .ok_or("金函盘形状异常")?;
            obj.insert("年家".into(), json!(year_pan.clone()));
            Value::Object(obj)
        }
        _ => hour_contract.clone(),
    };
    let all_raw = json!({
        "金函玉鏡(日家奇門)": golden_contract,
        "時家奇門": hour_contract,
        "刻家奇門": minute_contract,
        "年家奇門": year_pan,
    });
    let sections = build_sections(&selected, &all_raw, &mode, option);
    let capabilities = json!({
        "modes": ["year", "hour", "minute", "golden", "overall"],
        "methods": ["chaibu", "zhirun"],
        "unsupportedByKinqimen": ["月家完整盘"],
    });
    Ok(json!({
        "source": "kinqimen",
        "engine": "rust-kinqimen-port",
        "mode": mode,
        "modeLabel": mode_label(&mode),
        "dateStr": date,
        "timeStr": time,
        "realSunTime": text(&flat["realSunTime"]),
        "jiedelta": text(&flat["jiedelta"]),
        "qijuMethod": qiju_method_of(option),
        "option": option,
        "school": school_out,
        "selected": selected,
        "raw": selected.clone(),
        "allRaw": all_raw,
        "sections": sections,
        "capabilities": capabilities,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gpan_uses_reference_day_boundary_in_every_mode() {
        // Captured from the actual v3.15.0 `/qimen/pan` with 2024-02-04
        // 23:30, all combinations of the two switches. The late-Zi hour
        // stem changes do not alter the golden section's day.
        for (roll, day, anchor, first_god) in [
            (false, "戊戌", "乾", "唐符"),
            (true, "己亥", "兌", "風雲"),
        ] {
            for late in [false, true] {
                let result = calculate(&json!({"date": "2024-02-04", "time": "23:30:00", "zone": "+08:00",
                    "longitude": 0, "latitude": 0, "qimenMode": "golden", "qijuMethod": "zhirun",
                    "school": "转盘", "after23NewDay": roll, "lateZiHourUseNextDay": late})).unwrap();
                let golden = &result["selected"];
                assert_eq!(golden["局"], format!("陽遁{day}日"));
                assert_eq!(golden["星"][anchor], "太乙");
                assert_eq!(golden["神"]["子"], first_god);
                assert_eq!(result["allRaw"]["金函玉鏡(日家奇門)"]["局"], golden["局"]);
            }
        }
    }

    #[test]
    fn golden_fixture_selected_is_reproduced_from_native_calendar() {
        let fixture: Value = serde_json::from_str(include_str!(
            "../../../web/tests/fixtures/qimen-core-golden.json"
        ))
        .unwrap();
        let got = calculate(&json!({
            "date": "1990-01-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 0,
            "longitude": 0,
            "options": {"qimenMode": "golden", "qijuMethod": "zhirun"}
        }))
        .unwrap();
        assert_eq!(got["selected"], fixture["selected"], "golden selected");
    }

    #[test]
    fn center_hour_fuyin_matches_the_kinqimen_rotating_plate() {
        // 收录 v3.15.0 vendor/kinqimen 的 Qimen(2026, 1, 12, 18, 30).pan(1) 回包。
        let result = calculate(&json!({
            "date": "2026-01-12", "time": "18:30:00", "zone": "+08:00",
            "longitude": 120, "latitude": 0, "qimenMode": "hour", "qijuMethod": "chaibu",
        }))
        .unwrap();
        let selected = &result["selected"];
        assert_eq!(selected["排局"], "陽遁八局中");
        assert_eq!(selected["值符值使"]["值符星宮"], json!(["芮", "中"]));
        assert_eq!(
            selected["天盤"],
            json!({"坤":"辛", "兌":"乙", "乾":"丙", "坎":"庚", "艮":"戊",
                   "震":"壬", "巽":"癸", "離":"己"})
        );
        assert_eq!(selected["地盤"]["中"], "丁");
    }

    /// 回归：1990-05-18 癸未日不在鹤神 8 键表内；原版返回 鶴神=null（kinqimen
    /// `crane_god().get(dgz)`），曾因误升 Err 导致整个 calculate 500。
    #[test]
    fn gpan_day_outside_crane_table_returns_null_he_shen() {
        let got = calculate(&json!({
            "date": "1990-05-18",
            "time": "16:30:25",
            "zone": "+08:00",
            "latitude": 39.9,
            "longitude": 116.4,
            "options": {"qimenMode": "hour", "qijuMethod": "zhirun", "school": "转盘"}
        }))
        .expect("癸未日鹤神应为 null 而非报错");
        let golden = &got["allRaw"]["金函玉鏡(日家奇門)"];
        assert_eq!(golden["局"], json!("陽遁癸未日"));
        assert_eq!(golden["鶴神"], Value::Null);
    }

    /// 参考端 matrix.py 回归：wurun 须对齐 kinqimen zhirun_jieqi_noleap 锚点，AD1 茅山须回落拆补。
    #[test]
    fn wurun_anchor_and_ad1_maoshan_match_reference_matrix() {
        let wurun = calculate(&json!({
            "date": "2026-05-15", "time": "00:12:00", "zone": "+08:00",
            "longitude": 120, "latitude": 0, "qimenMode": "hour", "qijuMethod": "wurun", "school": "转盘",
        }))
        .unwrap();
        assert_eq!(wurun["selected"]["排局"], "陽遁八局下元");
        assert_eq!(wurun["selected"]["天乙"], "任");

        let ad1 = calculate(&json!({
            "date": "0001-06-15", "time": "12:00:00", "zone": "+08:00",
            "longitude": 120, "latitude": 0, "qimenMode": "hour", "qijuMethod": "maoshan", "school": "转盘",
        }))
        .unwrap();
        assert_eq!(ad1["selected"]["排局"], "陽遁九局下");
        assert_eq!(ad1["selected"]["天乙"], "柱");
    }
}
