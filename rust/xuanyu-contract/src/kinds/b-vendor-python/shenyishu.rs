//! shenyishu（神易数）BFF 契约：`astropy/websrv/webshenyishusrv.py` 逐函数移植。
//!
//! 2026-10-23 自 `crate::kin_python` 按技法切出（B 类一技法一文件，落地记录见
//! `docs/parity/2026-10-23-b-split-landed.md`）。共享件 MT19937 `PyRandom` 仍留在
//! `crate::kin_python`；本文件只含 shenyishu 的移植代码与数据表。
//!

use crate::kinds::b_vendor_python::jingjue::jj_build_snapshot;
use crate::{ContractError, Validated};
use serde_json::{json, Map, Value};

// ══════════════════════════════════════════════════════════════════════════
// shenyishu（神易數兵佔）：`astropy/websrv/webshenyishusrv.py` + `vendor/shenyishu/shenyishu.py`
//   引擎：`Shenyishu.get_bingzhan_result`(:419-441) / `gangzhi`(:340-365) / `ymd_total`(:367-373) /
//         `get_gua|get_lianshan|get_guicang|get_wuxing|get_shensha|get_changsheng_info`(:375-417)；
//         纯函数：`analyze_zongshu`(:74-87) / `get_zhuke_jieguo`(:89-124) / `get_bingzhan_jixiong`(:249-306)
//         及全部字典表（`JIAZI_CODE_TABLE`:17-28 等）逐字。
//   服务层：`_normalize_result`(:207-317) / `_build_sections`(:320-389) / `_build_snapshot`(:392-399) /
//         `pan`(:402-437)；`_DISPLAY_REPLACEMENTS`(:81-110) 繁→简映射逐条。
//   四柱：旧核心走 `sxtwl`（交节**时刻**界）；本仓用 `xuanyu_bazi::bazi_lunar::compute_ui_calendar`
//         （立春/定气真时刻 + after23NewDay=1 + lateZiHourUseNextDay=1，即 `pan` 的缺省）。
//         金标 12 例全对（含 b03=1984-02-04 23:30 已过立春 → 甲子/丙寅，与 taixuan 的日期粒度口径**相反**）。
// ══════════════════════════════════════════════════════════════════════════

#[allow(dead_code)]
const SY_GAN: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
/// `JIAZI_CODE_TABLE`（`shenyishu.py:17-28`，60 条，逐字）。
const SY_JIAZI_CODE: [(&str, i64); 60] = [
    ("甲子", 84), ("乙丑", 162), ("丙寅", 10), ("丁卯", 42), ("戊辰", 54), ("己巳", 70),
    ("庚午", 72), ("辛未", 182), ("壬申", 221), ("癸酉", 170), ("甲戌", 117), ("乙亥", 289),
    ("丙子", 28), ("丁丑", 54), ("戊寅", 72), ("己卯", 81), ("庚辰", 66), ("辛巳", 54),
    ("壬午", 91), ("癸未", 136), ("甲申", 221), ("乙酉", 170), ("丙戌", 100), ("丁亥", 187),
    ("戊子", 24), ("己丑", 35), ("庚寅", 108), ("辛卯", 99), ("壬辰", 195), ("癸巳", 84),
    ("甲午", 91), ("乙未", 136), ("丙申", 117), ("丁酉", 36), ("戊戌", 204), ("己亥", 169),
    ("庚子", 48), ("辛丑", 70), ("壬寅", 130), ("癸卯", 221), ("甲辰", 195), ("乙巳", 84),
    ("丙午", 50), ("丁未", 180), ("戊申", 187), ("己酉", 60), ("庚戌", 238), ("辛亥", 135),
    ("壬子", 84), ("癸丑", 162), ("甲寅", 130), ("乙卯", 221), ("丙辰", 63), ("丁巳", 48),
    ("戊午", 56), ("己未", 156), ("庚申", 78), ("辛酉", 80), ("壬戌", 117), ("癸亥", 289),
];
/// `_DISPLAY_REPLACEMENTS`（`webshenyishusrv.py:81-110`，繁→简，逐条；顺序即 dict 插入序）。
const SY_DISPLAY_REPLACEMENTS: [(&str, &str); 30] = [
    ("時", "时"), ("總", "总"), ("連", "连"), ("歸", "归"), ("兌", "兑"), ("離", "离"),
    ("陽", "阳"), ("陰", "阴"), ("數", "数"), ("強", "强"), ("於", "于"), ("將", "将"),
    ("賊", "贼"), ("個", "个"), ("軍", "军"), ("判斷", "判断"), ("參", "参"), ("謹", "谨"),
    ("擇", "择"), ("臨", "临"), ("貴", "贵"), ("驛", "驿"), ("馬", "马"), ("財", "财"),
    ("祿", "禄"), ("殺", "杀"), ("寶", "宝"), ("帶", "带"), ("世", "世"), ("應", "应"),
];
/// `POSITION_LABELS` / `role_names` / `pillar_labels`（srv 侧）。
const SY_PILLAR_KEYS: [&str; 4] = ["年", "月", "日", "時"];
const SY_PILLAR_LABELS: [&str; 4] = ["年柱", "月柱", "日柱", "时柱"];

fn sy_display(text: &str) -> String {
    let mut out = text.trim().to_string();
    for (old, new) in SY_DISPLAY_REPLACEMENTS {
        out = out.replace(old, new);
    }
    out
}

fn sy_jiazi_code(gz: &str) -> i64 {
    SY_JIAZI_CODE
        .iter()
        .find(|(key, _)| *key == gz)
        .map(|(_, code)| *code)
        .unwrap_or(0)
}

fn sy_wuxing(ch: char) -> &'static str {
    match ch {
        '甲' | '乙' => "木",
        '丙' | '丁' => "火",
        '戊' | '己' => "土",
        '庚' | '辛' => "金",
        '壬' | '癸' => "水",
        '子' => "水",
        '丑' => "土",
        '寅' => "木",
        '卯' => "木",
        '辰' => "土",
        '巳' => "火",
        '午' => "火",
        '未' => "土",
        '申' => "金",
        '酉' => "金",
        '戌' => "土",
        '亥' => "水",
        _ => "",
    }
}

fn sy_num_to_gua(num: i64) -> &'static str {
    match num {
        1 => "艮", 2 => "兌", 3 => "坎", 4 => "離", 5 => "震", 6 => "巽", 7 => "巽", 8 => "坤", 9 => "乾",
        _ => "艮",
    }
}

fn sy_lianshan_gua(total: i64) -> &'static str {
    let mut n = total % 10;
    if n == 0 {
        n = 10;
    }
    match n {
        1 => "艮", 2 => "兌", 3 => "坎", 4 => "離", 5 => "震", 6 => "巽", 7 => "巽", 8 => "坤", 9 => "乾",
        _ => "艮",
    }
}

fn sy_guicang_gua(total: i64) -> &'static str {
    let mut n = total % 9;
    if n == 0 {
        n = 9;
    }
    match n {
        1 => "山", 2 => "金", 3 => "水", 4 => "火", 5 => "木", 6 => "巽", 7 => "巽", 8 => "坤", 9 => "乾",
        _ => "山",
    }
}

/// `analyze_zongshu(total)`（`:74-87`）。
fn sy_analyze_zongshu(total: i64) -> Value {
    let bai = (total / 100) % 10;
    let shi = (total / 10) % 10;
    let ge = total % 10;
    let bai_gua = match bai { 8 => "艮", 9 => "乾", 2 => "兌", 1 => "坎", 3 => "震", 4 => "巽", 5 => "中", 6 => "乾", 7 => "兌", 0 => "坤", _ => "坤" };
    let shi_gua = match shi { 9 => "乾", 2 => "兌", 1 => "離", 3 => "坤", 4 => "震", 5 => "巽", 6 => "中", 7 => "乾", 8 => "兌", 0 => "離", _ => "離" };
    let ge_gua = match ge { 2 => "兌", 8 => "艮", 1 => "坎", 3 => "震", 4 => "巽", 5 => "中", 6 => "乾", 7 => "兌", 9 => "離", 0 => "乾", _ => "乾" };
    let odd = |n: i64| n % 2 == 1;
    json!({
        "百位": {"數": bai, "卦": bai_gua, "主將": "主將", "陰陽": if odd(bai) { "陽" } else { "陰" }},
        "十位": {"數": shi, "卦": shi_gua, "我兵": "我兵", "陰陽": if odd(shi) { "陽" } else { "陰" }},
        "個位": {"數": ge, "卦": ge_gua, "賊寇": "賊寇", "陰陽": if odd(ge) { "陽" } else { "陰" }},
    })
}

/// `get_zhuke_jieguo(zongshu)`（`:89-124`）。
fn sy_zhuke(zongshu: &Value) -> Value {
    let bai = zongshu["百位"]["數"].as_i64().unwrap_or(0);
    let shi = zongshu["十位"]["數"].as_i64().unwrap_or(0);
    let ge = zongshu["個位"]["數"].as_i64().unwrap_or(0);
    let mut result: Vec<String> = Vec::new();
    let mut jieguo = String::new();
    if bai > shi {
        result.push("主將強於我兵".into());
        jieguo.push_str("主將威明");
    } else if shi > bai {
        result.push("我兵強於主將".into());
        jieguo.push_str("兵強勇捍");
    } else {
        result.push("主將與我兵相當".into());
        jieguo.push_str("和");
    }
    if ge % 2 == 1 {
        result.push("陽數賊寇衰弱".into());
        jieguo.push_str(" - 陽數吉利");
    } else {
        result.push("陰數賊寇強盛".into());
        jieguo.push_str(" - 陰數主凶");
    }
    if bai == 0 {
        result.push("百位歸坤".into());
    }
    if shi == 0 {
        result.push("十位歸離".into());
    }
    if ge == 0 {
        result.push("個位歸乾".into());
    }
    json!({"結論": jieguo, "分析": result})
}

fn sy_guiren(year_gz: &str) -> Option<&'static str> {
    match year_gz {
        "甲子" => Some("艮"), "甲丑" => Some("坎"), "甲寅" => Some("乾"), "甲卯" => Some("乾"),
        "甲辰" => Some("艮"), "甲巳" => Some("坤"), "甲午" => Some("艮"), "甲未" => Some("艮"),
        "甲申" => Some("震"), "甲酉" => Some("震"), "甲戌" => Some("震"), "甲亥" => Some("震"),
        "乙子" => Some("坤"), "乙丑" => Some("坤"), "乙寅" => Some("兑"), "乙卯" => Some("兑"),
        "乙辰" => Some("坤"), "乙巳" => Some("坎"), "乙午" => Some("離"), "乙未" => Some("離"),
        "乙申" => Some("巽"), "乙酉" => Some("巽"), "乙戌" => Some("巽"), "乙亥" => Some("巽"),
        _ => None,
    }
}

fn sy_yima(year_gz: &str) -> &'static str {
    let dz: String = year_gz.chars().nth(1).map(|c| c.to_string()).unwrap_or_default();
    match dz.as_str() {
        "申" => "坤", "子" => "乾", "辰" => "巽", "午" => "乾", "寅" => "乾", "戌" => "乾",
        "卯" => "巽", "酉" => "艮", "亥" => "巽", "巳" => "艮", "丑" => "巽", "未" => "地",
        _ => "坤",
    }
}

fn sy_by_stem(year_gz: &str, table: &'static [(&'static str, &'static str)], default: &'static str) -> &'static str {
    let stem: String = year_gz.chars().next().map(|c| c.to_string()).unwrap_or_default();
    for (key, value) in table {
        if *key == stem {
            return value;
        }
    }
    default
}

fn sy_xueguang(year_gz: &str) -> &'static str {
    sy_by_stem(year_gz, &[("甲", "坤"), ("乙", "坤"), ("丙", "乾"), ("丁", "乾"), ("戊", "艮"), ("己", "巽"), ("庚", "坎"), ("辛", "地"), ("壬", "乾"), ("癸", "艮")], "坤")
}
fn sy_tiancai(year_gz: &str) -> &'static str {
    sy_by_stem(year_gz, &[("甲", "艮"), ("乙", "艮"), ("丙", "乾"), ("丁", "乾"), ("戊", "坎"), ("己", "震"), ("庚", "離"), ("辛", "離"), ("壬", "震"), ("癸", "離")], "艮")
}
fn sy_kuiyuan(year_gz: &str) -> &'static str {
    sy_by_stem(year_gz, &[("甲", "震"), ("乙", "震"), ("丙", "乾"), ("丁", "乾"), ("戊", "坤"), ("己", "坤"), ("庚", "兑"), ("辛", "兑"), ("壬", "坎"), ("癸", "坎")], "震")
}
fn sy_yangren(year_gz: &str) -> &'static str {
    sy_by_stem(year_gz, &[("甲", "震"), ("乙", "巽"), ("丙", "離"), ("丁", "離"), ("戊", "坤"), ("己", "坤"), ("庚", "兑"), ("辛", "乾"), ("壬", "坎"), ("癸", "艮")], "震")
}
fn sy_zhenglu(year_gz: &str) -> &'static str {
    sy_by_stem(year_gz, &[("甲", "艮"), ("乙", "震"), ("丙", "巽"), ("丁", "離"), ("戊", "巽"), ("己", "離"), ("庚", "坤"), ("辛", "兑"), ("壬", "乾"), ("癸", "坎")], "艮")
}
fn sy_baihu(year_gz: &str) -> &'static str {
    sy_by_stem(year_gz, &[("甲", "金"), ("乙", "震"), ("丙", "木"), ("丁", "西"), ("戊", "火"), ("己", "坎"), ("庚", "水"), ("辛", "離"), ("壬", "上"), ("癸", "離")], "金")
}

fn sy_po_sui(year_gz: &str) -> &'static str {
    let dz: String = year_gz.chars().nth(1).map(|c| c.to_string()).unwrap_or_default();
    if dz.chars().any(|c| "子午卯酉".contains(c)) {
        "巽"
    } else if dz.chars().any(|c| "寅申巳亥".contains(c)) {
        "兑"
    } else {
        "艮"
    }
}

fn sy_jie_sha(year_gz: &str) -> &'static str {
    let dz: String = year_gz.chars().nth(1).map(|c| c.to_string()).unwrap_or_default();
    if dz.chars().any(|c| "寅午戌".contains(c)) {
        "乾"
    } else if dz.chars().any(|c| "申子辰".contains(c)) {
        "巽"
    } else if dz.chars().any(|c| "亥卯未".contains(c)) {
        "坤"
    } else if dz.chars().any(|c| "巳酉丑".contains(c)) {
        "艮"
    } else {
        "乾"
    }
}

fn sy_changsheng(gan: char) -> Vec<&'static str> {
    const ORDER: [&str; 12] = ["長生", "沐浴", "冠帶", "臨官", "帝旺", "衰", "病", "死", "墓", "絕", "胎", "養"];
    let idx = match gan {
        '甲' => 0, '乙' => 6, '丙' => 3, '丁' => 3, '戊' => 5, '己' => 5,
        '庚' => 6, '辛' => 0, '壬' => 3, '癸' => 3, _ => 0,
    };
    ORDER[idx..idx + 4].to_vec()
}

fn sy_wuxing_strength(season: &str) -> Value {
    match season {
        "春" => json!({"旺": "木", "相": "火", "休": "水", "囚": "金", "死": "土"}),
        "夏" => json!({"旺": "火", "相": "土", "休": "木", "囚": "水", "死": "金"}),
        "秋" => json!({"旺": "金", "相": "水", "休": "土", "囚": "火", "死": "木"}),
        "冬" => json!({"旺": "水", "相": "木", "休": "金", "囚": "土", "死": "火"}),
        _ => json!({}),
    }
}

/// `is_ma_dai_dao` / `is_baoma` / `is_yinquan_shigu`（`:234-247`）。
fn sy_is_ma_dai_dao(year_gz: &str) -> bool {
    sy_yima(year_gz) == sy_yangren(year_gz)
}
fn sy_is_baoma(year_gz: &str) -> bool {
    sy_guiren(year_gz) == Some(sy_zhenglu(year_gz)) && ["乾", "艮", "巽"].contains(&sy_yima(year_gz))
}
fn sy_is_yinquan_shigu(year_gz: &str) -> bool {
    ["坎", "震", "巽"].contains(&sy_yima(year_gz))
}

/// `get_bingzhan_jixiong(shensha, active_gua)`（`:249-306`）。
fn sy_jixiong(shensha: &Value, active_gua: &str) -> Value {
    let mut score: i64 = 0;
    let mut reasons: Vec<String> = Vec::new();
    let get = |key: &str| shensha.get(key).and_then(Value::as_str).unwrap_or("");
    if get("貴人") == active_gua {
        score += 30;
        reasons.push("貴人助力(+30)".into());
    }
    if get("天財") == active_gua {
        score += 20;
        reasons.push("天財加持(+20)".into());
    }
    if get("魁元") == active_gua {
        score += 15;
        reasons.push("魁元照臨(+15)".into());
    }
    let yima = get("驛馬");
    if yima == active_gua && ["乾", "艮", "巽"].contains(&yima) {
        score += 15;
        reasons.push("驛馬得地(+15)".into());
    }
    if get("血光") == active_gua {
        score -= 30;
        reasons.push("血光之災(-30)".into());
    }
    if get("白虎") == active_gua {
        score -= 25;
        reasons.push("白虎凶煞(-25)".into());
    }
    if get("破碎") == active_gua {
        score -= 20;
        reasons.push("破碎殺伐(-20)".into());
    }
    if get("劫殺") == active_gua {
        score -= 15;
        reasons.push("劫殺顯現(-15)".into());
    }
    let year_gz = get("年干");
    if sy_is_ma_dai_dao(year_gz) {
        score -= 40;
        reasons.push("馬帶刀凶兆(-40)".into());
    }
    if sy_is_baoma(year_gz) {
        score += 30;
        reasons.push("寶馬吉兆(+30)".into());
    }
    if sy_is_yinquan_shigu(year_gz) {
        score += 15;
        reasons.push("飲泉食谷(+15)".into());
    }
    let (level, detail) = if score >= 40 {
        ("大吉", "出征大吉，諸事順利")
    } else if score >= 20 {
        ("吉", "出兵有利，可行軍事")
    } else if score >= 0 {
        ("平", "吉凶參半，謹慎行事")
    } else if score >= -20 {
        ("凶", "不宜出兵，另擇吉日")
    } else {
        ("大凶", "兵佔大凶，切勿妄動")
    };
    json!({"level": level, "score": score, "detail": detail, "reasons": reasons})
}

/// `get_shensha()`（`:396-413`）。
fn sy_shensha(gz: &Value) -> Value {
    let year_gz = gz["年"].as_str().unwrap_or("").to_string();
    json!({
        "年干": year_gz,
        "貴人": sy_guiren(&year_gz),
        "驛馬": sy_yima(&year_gz),
        "血光": sy_xueguang(&year_gz),
        "天財": sy_tiancai(&year_gz),
        "魁元": sy_kuiyuan(&year_gz),
        "羊刃": sy_yangren(&year_gz),
        "正祿": sy_zhenglu(&year_gz),
        "白虎": sy_baihu(&year_gz),
        "破碎": sy_po_sui(&year_gz),
        "劫殺": sy_jie_sha(&year_gz),
        "馬帶刀": if sy_is_ma_dai_dao(&year_gz) { "是" } else { "否" },
        "寶馬": if sy_is_baoma(&year_gz) { "是" } else { "否" },
    })
}

/// `_format_value(value)`（`webshenyishusrv.py:137-149`；`None`→「无」）。
fn sy_format_value(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(s) => {
            let text = sy_display(s);
            if text.is_empty() { String::new() } else { text.replace("None", "无") }
        }
        Value::Number(n) => n.to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Array(items) => {
            let parts: Vec<String> = items
                .iter()
                .map(sy_format_value)
                .filter(|s| !s.is_empty())
                .collect();
            parts.join("、")
        }
        Value::Object(map) => {
            let parts: Vec<String> = map
                .iter()
                .filter_map(|(key, val)| {
                    let text = sy_format_value(val);
                    if text.is_empty() { None } else { Some(format!("{key}：{text}")) }
                })
                .collect();
            parts.join("；")
        }
    }
}

fn sy_row(label: &str, value: &Value) -> Value {
    let text = sy_format_value(value);
    json!({"label": label, "value": if text.is_empty() { "—".to_string() } else { text }})
}

/// `_normalize_season(value, month)`（`:120-134`）。
fn sy_season(month: i64) -> &'static str {
    match month {
        3..=5 => "春",
        6..=8 => "夏",
        9..=11 => "秋",
        _ => "冬",
    }
}

/// `shenyishu` 契约：`webshenyishusrv.py:pan` + `_normalize_result` 逐字移植。
pub fn shenyishu(v: &Validated) -> Result<Value, ContractError> {
    let date = v.params.get("date").and_then(Value::as_str).unwrap_or("").to_string();
    let time = v.params.get("time").and_then(Value::as_str).unwrap_or("").to_string();
    let (ay, month, day) = xuanyu_ephe::civil_calendar::parse_date(&date, 1).map_err(ContractError::Engine)?;
    let (year, month, day) = (xuanyu_ephe::civil_calendar::display_year(ay) as i64, month as i64, day as i64);
    let (clock_hour, minute, second) = {
        let mut it = time.split(':');
        (
            it.next().and_then(|x| x.parse::<i64>().ok()).unwrap_or(0),
            it.next().and_then(|x| x.parse::<i64>().ok()).unwrap_or(0),
            it.next().and_then(|x| x.parse::<i64>().ok()).unwrap_or(0),
        )
    };
    let hour_source = v.options.get("hourSource").and_then(Value::as_str).unwrap_or("auto");
    let season_source = v.options.get("seasonSource").and_then(Value::as_str).unwrap_or("auto");
    let hour = if hour_source == "manual" {
        v.options.get("manualHour").and_then(Value::as_i64).unwrap_or(0)
    } else { clock_hour };
    let season = if season_source == "manual" {
        v.options.get("manualSeason").and_then(Value::as_str).unwrap_or_else(|| sy_season(month))
    } else { sy_season(month) };
    // The reference keeps the displayed civil time while calculating the pillars
    // from the separately selected hour.
    let calculation_time = format!("{hour:02}:{minute:02}:{second:02}");
    let switch = |key: &str| v.options.get(key).map(|value| value.as_bool().unwrap_or_else(|| value.as_i64().unwrap_or(1) != 0)).unwrap_or(true);
    let after23 = switch("after23NewDay");
    let late_next = switch("lateZiHourUseNextDay");
    let full_domain = !(1..=9999).contains(&year);
    let actual_params = json!({"date":date,"time":calculation_time,"zone":"+08:00","timeAlg":1,
        "after23NewDay":after23,"lateZiHourUseNextDay":late_next});
    let actual = if full_domain {
        json!({"pillars":xuanyu_bazi::kin_civil_calendar::extreme_pillars(&actual_params).map_err(ContractError::Engine)?})
    } else { xuanyu_bazi::bazi_lunar::compute_ui_calendar(&actual_params).map_err(ContractError::Engine)? };
    // v3.16.1 shenyishu.py: advance via historical civil calendar (`next_civil_day`:
    // 1500-02-28 -> 02-29, 1500-02-29 -> 03-01, 1582-10-04 -> 10-15).
    let daily_date = if !full_domain && hour == 23 && after23 {
        let (next_year, next_month, next_day) = xuanyu_bazi::kin_civil_calendar::next_civil_day(
            year as i32,
            month as u32,
            day as u32,
        )
        .map_err(|_| ContractError::InvalidInput)?;
        format!("{next_year:04}-{next_month:02}-{next_day:02}")
    } else { date.clone() };
    let daily = if daily_date != date {
        xuanyu_bazi::bazi_lunar::compute_ui_calendar(&json!({"date":daily_date,"time":"12:00:00","zone":"+08:00","timeAlg":1})).map_err(ContractError::Engine)?
    } else { actual.clone() };
    let p = &daily["pillars"];
    // 自动小时使用输入分钟，手动小时从整点判交节。年月柱沿用输入日期，
    // 日柱和晚子时时柱由各自的进位开关控制。
    let calculation_minute = if hour_source == "manual" { 0 } else { minute };
    let pillar_time = format!("{hour:02}:{calculation_minute:02}:00");
    let mut sy_year = p["year"].as_str().unwrap_or("").to_string();
    let mut sy_month = p["month"].as_str().unwrap_or("").to_string();
    if let Some((year, month)) =
        xuanyu_bazi::kin_civil_calendar::exact_jie_year_month(&date, &pillar_time).map_err(ContractError::Engine)?
    {
        sy_year = year;
        sy_month = month;
    } else if !full_domain {
        // v3.16.1 shenyishu.py: pre-1900 uses sun_year_month (solar longitude).
        let (year, month) = xuanyu_bazi::kin_civil_calendar::sun_year_month(&date, &pillar_time, 8.0)
            .map_err(ContractError::Engine)?;
        sy_year = year;
        sy_month = month;
    }
    let sy_hour = if hour == 23 {
        xuanyu_bazi::kin_civil_calendar::extreme_pillars(&actual_params).map_err(ContractError::Engine)?["hour"].clone()
    } else { actual["pillars"]["hour"].clone() };
    let gz_json = json!({
        "年": sy_year,
        "月": sy_month,
        "日": p["day"].as_str().unwrap_or(""),
        "時": sy_hour,
    });
    let code = |key: &str| sy_jiazi_code(gz_json[key].as_str().unwrap_or(""));
    let total = code("年") + code("月") + code("日") + code("時");
    let zongshu = sy_analyze_zongshu(total);
    let zhuke = sy_zhuke(&zongshu);
    let shensha = sy_shensha(&gz_json);
    let lianshan = sy_lianshan_gua(total);
    let guicang = sy_guicang_gua(total);
    let jixiong = sy_jixiong(&shensha, lianshan);
    let bagua: Vec<&str> = total.to_string().chars().map(|c| sy_num_to_gua(c.to_digit(10).unwrap_or(0) as i64)).collect();
    let wuxing = json!({
        "年": format!("{}{}", sy_wuxing(gz_json["年"].as_str().unwrap_or("").chars().next().unwrap_or(' ')), sy_wuxing(gz_json["年"].as_str().unwrap_or("").chars().nth(1).unwrap_or(' '))),
        "月": format!("{}{}", sy_wuxing(gz_json["月"].as_str().unwrap_or("").chars().next().unwrap_or(' ')), sy_wuxing(gz_json["月"].as_str().unwrap_or("").chars().nth(1).unwrap_or(' '))),
        "日": format!("{}{}", sy_wuxing(gz_json["日"].as_str().unwrap_or("").chars().next().unwrap_or(' ')), sy_wuxing(gz_json["日"].as_str().unwrap_or("").chars().nth(1).unwrap_or(' '))),
        "時": format!("{}{}", sy_wuxing(gz_json["時"].as_str().unwrap_or("").chars().next().unwrap_or(' ')), sy_wuxing(gz_json["時"].as_str().unwrap_or("").chars().nth(1).unwrap_or(' '))),
    });
    let changsheng: Map<String, Value> = {
        let mut map = Map::new();
        for key in ["年", "月", "日"] {
            let gan = gz_json[key].as_str().unwrap_or("").chars().next().unwrap_or(' ');
            map.insert(key.to_string(), json!(sy_changsheng(gan)));
        }
        map
    };

    // ── `_normalize_result`（:207-317） ──
    let mut pillars: Vec<Value> = Vec::new();
    let mut pillar_codes: Vec<Value> = Vec::new();
    for (index, key) in SY_PILLAR_KEYS.iter().enumerate() {
        let gz_value = gz_json[*key].clone();
        let code = sy_jiazi_code(gz_value.as_str().unwrap_or(""));
        let label = SY_PILLAR_LABELS[index];
        pillars.push(json!({
            "key": key,
            "label": label,
            "ganzhi": gz_value,
            "wuxing": wuxing[*key],
            "code": code,
        }));
        pillar_codes.push(json!({
            "key": key,
            "label": label,
            "ganzhi": gz_value,
            "code": code,
        }));
    }
    let roles: Vec<Value> = [("百位", "主将", "百位"), ("十位", "我兵", "十位"), ("個位", "贼寇", "个位")]
        .iter()
        .map(|(key, role, label)| {
            let item = &zongshu[*key];
            let yinyang = item["陰陽"].as_str().unwrap_or("");
            json!({
                "key": label,
                "role": role,
                "number": item["數"],
                "gua": sy_display(item["卦"].as_str().unwrap_or("")),
                "yinyang": if yinyang == "陽" { "阳" } else if yinyang == "陰" { "阴" } else { yinyang },
            })
        })
        .collect();
    let shensha_items: Vec<Value> = {
        let mut items: Vec<Value> = Vec::new();
        for (key, value) in shensha.as_object().cloned().unwrap_or_default() {
            let text = sy_display(value.as_str().unwrap_or(""));
            items.push(json!({
                "label": sy_display(&key),
                "value": if text.is_empty() { "原表未载".to_string() } else { text },
            }));
        }
        items
    };
    let year_gz = gz_json["年"].as_str().unwrap_or("");
    let mut shensha_items = shensha_items;
    shensha_items.push(json!({"label": "正禄羊刃", "value": sy_display(&format!("{}/{}", sy_zhenglu(year_gz), sy_yangren(year_gz)))}));
    shensha_items.push(json!({"label": "饮泉食谷", "value": if sy_is_yinquan_shigu(year_gz) { "是" } else { "否" }}));
    let changsheng_items: Vec<Value> = changsheng
        .iter()
        .map(|(key, value)| {
            let label = match key.as_str() { "年" => "年柱", "月" => "月柱", "日" => "日柱", _ => "时柱" };
            let shown: Vec<String> = value
                .as_array()
                .cloned()
                .unwrap_or_default()
                .iter()
                .map(|item| sy_display(item.as_str().unwrap_or("")))
                .collect();
            json!({"label": label, "value": shown})
        })
        .collect();
    let zhuke_display = json!({
        "結論": sy_display(zhuke["結論"].as_str().unwrap_or("")),
        "分析": zhuke["分析"].as_array().cloned().unwrap_or_default().iter()
            .map(|item| sy_display(item.as_str().unwrap_or(""))).collect::<Vec<_>>(),
    });
    let jixiong_display = json!({
        "level": sy_display(jixiong["level"].as_str().unwrap_or("")),
        "score": jixiong["score"],
        "detail": sy_display(jixiong["detail"].as_str().unwrap_or("")),
        "reasons": jixiong["reasons"].as_array().cloned().unwrap_or_default().iter()
            .map(|item| sy_display(item.as_str().unwrap_or(""))).collect::<Vec<_>>(),
    });
    let total_digits: Vec<i64> = total.to_string().chars().filter_map(|c| c.to_digit(10).map(|d| d as i64)).collect();
    let digit_gua: Vec<Value> = total_digits
        .iter()
        .map(|digit| json!({"digit": digit, "gua": sy_display(sy_num_to_gua(*digit))}))
        .collect();
    let formula = pillar_codes
        .iter()
        .map(|item| format!("{} {}={}", item["label"].as_str().unwrap_or(""), item["ganzhi"].as_str().unwrap_or(""), item["code"].as_i64().unwrap_or(0)))
        .collect::<Vec<_>>()
        .join(" + ");
    let strength = sy_wuxing_strength(season);
    let season_strength: Vec<Value> = strength
        .as_object()
        .cloned()
        .unwrap_or_default()
        .iter()
        .map(|(key, value)| json!({"label": key, "value": value}))
        .collect();
    let sheng_lines: Vec<String> = ["金生水", "水生木", "木生火", "火生土", "土生金"]
        .iter()
        .map(|s| sy_display(s))
        .collect();
    let ke_lines: Vec<String> = ["金克木", "木克土", "土克水", "水克火", "火克金"]
        .iter()
        .map(|s| sy_display(s))
        .collect();
    let wuxing_rules = json!({
        "sheng": sheng_lines,
        "ke": ke_lines,
        "season": season,
        "seasonSource": season_source,
        "seasonStrength": season_strength,
    });
    let birth = format!("{year}年{month}月{day}日{hour}时");
    let mut ss = Map::new();
    ss.insert("pillars".into(), json!(pillars));
    ss.insert("pillarCodes".into(), json!(pillar_codes));
    ss.insert("total".into(), json!(total));
    ss.insert("totalFormula".into(), json!(formula));
    ss.insert("digitGua".into(), json!(digit_gua));
    ss.insert("roles".into(), json!(roles));
    ss.insert("zhuke".into(), zhuke_display);
    ss.insert("lianshan".into(), json!(sy_display(lianshan)));
    ss.insert("guicang".into(), json!(sy_display(guicang)));
    ss.insert("bagua".into(), json!(bagua.iter().map(|g| sy_display(g)).collect::<Vec<_>>()));
    ss.insert("wuxing".into(), wuxing.clone());
    ss.insert("wuxingRules".into(), wuxing_rules);
    ss.insert("shensha".into(), json!(shensha_items));
    ss.insert("changsheng".into(), json!(changsheng_items));
    ss.insert("jixiong".into(), jixiong_display);
    ss.insert("raw".into(), json!({
        "生辰": format!("{year}年{month}月{day}日{hour}時"),
        "干支": gz_json,
        "總數": total,
        "總數分析": zongshu,
        "主客判斷": zhuke,
        "連山卦": lianshan,
        "歸藏卦": guicang,
        "八卦": bagua,
        "五行": wuxing.clone(),
        "神煞": shensha,
        "長生": changsheng,
        "吉凶": jixiong,
    }));

    let mut normalized = Map::new();
    normalized.insert("source".into(), json!("shenyishu"));
    normalized.insert("engine".into(), json!("shenyishu"));
    normalized.insert("dateStr".into(), json!(date));
    normalized.insert("timeStr".into(), json!(time));
    normalized.insert("hour".into(), json!(hour));
    normalized.insert("minute".into(), json!(minute));
    normalized.insert("second".into(), json!(second));
    normalized.insert("hourSource".into(), json!(hour_source));
    normalized.insert("seasonSource".into(), json!(season_source));
    normalized.insert("season".into(), json!(season));
    normalized.insert("birth".into(), json!(birth));
    normalized.insert("shenyishu".into(), Value::Object(ss));
    normalized.insert("classics".into(), sy_source_sections());
    normalized.insert(
        "capabilities".into(),
        json!({
            "inputs": ["year", "month", "day", "hour"],
            "options": ["hourSource", "manualHour", "seasonSource", "manualSeason"],
            "outputs": ["fourPillars", "jiaziCodes", "wuxing", "wuxingRules", "seasonStrength", "total",
                "totalFormula", "lianshan", "guicang", "bagua", "digitGua", "roles", "zhuke", "shensha",
                "changsheng", "jixiong", "readme"],
        }),
    );
    let mut payload = Value::Object(normalized);
    crate::mancy_reference_api::apply_display_input(&mut payload, v);
    payload["sections"] = sy_build_sections(&payload);
    let snapshot = jj_build_snapshot(&payload);
    payload["snapshot"] = json!(snapshot);
    Ok(payload)
}

/// provenance: `vendor/shenyishu/README.md` 全文（`_source_sections()` 按 4 个标记切段，逐字）。
const SHENYISHU_README: &str = "# 神易數兵占 | Shenyishu Military Divination System\n\n**講武全書兵佔卷之十六 · 明州玄谷蔡時宜撰**\n\n---\n\n[中文](#中文說明) | [English](#english)\n\n## 中文說明\n\n### 簡介\n\n**神易數**是一套基於《講武全書》卷十六的古代兵佔推演系統。本系統運用天干地支、八卦、五行、神煞等傳統易學理論，對指定時間進行軍事吉凶推演，為研究中國古代兵學與易學的交叉領域提供工具。\n\n### 功能特色\n\n- 🔮 **干支推演** — 自動計算年、月、日、時四柱干支\n- ☯️ **八卦與五行** — 連山卦、歸藏卦、八卦及五行分析\n- ⚔️ **行軍佔** — 總數分析（主將、我兵、賊寇三方對比）\n- 🏯 **主客判斷** — 陰陽數理判定主客形勢\n- 🌟 **神煞系統** — 貴人、驛馬、天財、魁元、羊刃、正祿、白虎、血光、破碎、劫殺等\n- 📊 **吉凶評分** — 綜合評分與等級（大吉、吉、平、凶、大凶）\n- 🖥️ **多種介面** — 命令列（CLI）、JSON 輸出、Web 伺服器\n\n### 安裝\n\n```bash\npip install -r requirements.txt\n```\n\n### 使用方式\n\n#### 命令列模式\n\n```bash\n# 基本使用（預設時間）\npython shenyishu.py\n\n# 指定時間\npython shenyishu.py --year 2024 --month 3 --day 15 --hour 10\n\n# 簡寫參數\npython shenyishu.py -y 2024 -m 3 -d 15 -t 10\n```\n\n#### JSON 輸出\n\n```bash\npython shenyishu.py --year 2024 --month 3 --day 15 --hour 10 --json\n```\n\n#### Web 伺服器模式\n\n```bash\n# 啟動伺服器（預設埠 8080）\npython shenyishu.py --server\n\n# 指定埠\npython shenyishu.py --server --port 9090\n```\n\n啟動後可訪問：\n- 網頁介面：`http://localhost:8080`\n- API 端點：`http://localhost:8080/api/bingzhan?year=2024&month=3&day=15&hour=10`\n\n### API 參數\n\n| 參數   | 說明   | 類型  | 預設值 |\n|--------|--------|-------|--------|\n| `year` | 年份   | int   | 2023   |\n| `month`| 月份   | int   | 7      |\n| `day`  | 日期   | int   | 4      |\n| `hour` | 時辰   | int   | 22     |\n\n### 系統依賴\n\n- Python 3.6+\n- [sxtwl](https://pypi.org/project/sxtwl/) — 壽星天文曆（中國農曆計算庫）\n\n---\n\n## English\n\n### Introduction\n\n**Shenyishu** (神易數) is an ancient Chinese military divination system based on Volume 16 of *\"The Complete Book of Military Arts\"* (講武全書). The system uses traditional Chinese metaphysics — Heavenly Stems and Earthly Branches (天干地支), Eight Trigrams (八卦), Five Elements (五行), and Spirit Stars (神煞) — to perform auspiciousness analysis for military affairs based on a given date and time.\n\n### Features\n\n- 🔮 **Stem-Branch Calculation** — Automatic computation of the Four Pillars (year, month, day, hour)\n- ☯️ **Trigrams & Five Elements** — Lianshan, Guicang, Bagua, and Wuxing analysis\n- ⚔️ **Military Analysis** — Numerical analysis of commander, troops, and enemy forces\n- 🏯 **Host-Guest Judgment** — Yin-Yang determination of strategic positions\n- 🌟 **Spirit Stars System** — Noble Person, Post Horse, Heavenly Wealth, Star Chief, Blade, Official Salary, White Tiger, Blood Light, Broken, Robbery Star, and more\n- 📊 **Auspiciousness Score** — Comprehensive scoring with five levels (Great Fortune, Fortune, Neutral, Misfortune, Great Misfortune)\n- 🖥️ **Multiple Interfaces** — CLI, JSON output, and Web server with UI\n\n### Installation\n\n```bash\npip install -r requirements.txt\n```\n\n### Usage\n\n#### Command Line\n\n```bash\n# Basic usage (default date/time)\npython shenyishu.py\n\n# Specify date and time\npython shenyishu.py --year 2024 --month 3 --day 15 --hour 10\n\n# Short flags\npython shenyishu.py -y 2024 -m 3 -d 15 -t 10\n```\n\n#### JSON Output\n\n```bash\npython shenyishu.py --year 2024 --month 3 --day 15 --hour 10 --json\n```\n\n#### Web Server\n\n```bash\n# Start server (default port 8080)\npython shenyishu.py --server\n\n# Custom port\npython shenyishu.py --server --port 9090\n```\n\nOnce running, access:\n- Web UI: `http://localhost:8080`\n- API endpoint: `http://localhost:8080/api/bingzhan?year=2024&month=3&day=15&hour=10`\n\n### API Parameters\n\n| Parameter | Description | Type | Default |\n|-----------|-------------|------|---------|\n| `year`    | Year        | int  | 2023    |\n| `month`   | Month       | int  | 7       |\n| `day`     | Day         | int  | 4       |\n| `hour`    | Hour        | int  | 22      |\n\n### Requirements\n\n- Python 3.6+\n- [sxtwl](https://pypi.org/project/sxtwl/) — Chinese Astronomical Calendar library\n\n---\n\n## 授權 | License\n\n此項目僅供學術研究與文化傳承之用。\n\nThis project is for academic research and cultural heritage purposes.\n";

/// `_source_sections()`（`webshenyishusrv.py:172-204`；README 按 4 个标记切段）。
fn sy_source_sections() -> Value {
    let readme = SHENYISHU_README;
    let mut zh = readme.to_string();
    if let Some((head, _)) = readme.split_once("## English") {
        zh = head.trim().to_string();
    }
    let mut feature = String::new();
    if let Some((_, rest)) = readme.split_once("### 功能特色") {
        if let Some((body, _)) = rest.split_once("### 安裝") {
            feature = body.trim().to_string();
        }
    }
    let mut usage = String::new();
    if let Some((_, rest)) = readme.split_once("### API 參數") {
        if let Some((body, _)) = rest.split_once("### 系統依賴") {
            usage = body.trim().to_string();
        }
    }
    let mut license_note = String::new();
    if let Some((_, rest)) = readme.split_once("## 授權") {
        license_note = rest.trim().to_string();
    }
    json!({
        "meta": [{
            "key": "shenyishu_readme",
            "title": "shenyishu 来源内容",
            "author": "Ken Tang / kentang2017",
            "description": "上游未提供独立 LICENSE 文件；README 标注项目仅供学术研究与文化传承之用。",
        }],
        "selectedKey": "shenyishu_readme",
        "sections": [
            {"title": "导读", "content": zh},
            {"title": "功能特色", "content": if feature.is_empty() { "神易数兵占包含干支、八卦五行、主客、神煞与吉凶评分。".to_string() } else { feature }},
            {"title": "API 参数", "content": if usage.is_empty() { "year、month、day、hour。".to_string() } else { usage }},
            {"title": "授权说明", "content": if license_note.is_empty() { "上游未提供独立开源许可证文件。".to_string() } else { license_note }},
        ],
        "links": [
            {"name": "shenyishu", "url": "https://github.com/kentang2017/shenyishu", "description": "kentang2017 神易数兵占 Python 项目。"},
            {"name": "sxtwl", "url": "https://pypi.org/project/sxtwl/", "description": "上游使用的寿星天文历依赖。"},
        ],
    })
}

/// `_build_sections(payload)`（`webshenyishusrv.py:320-389`）。
fn sy_build_sections(payload: &Value) -> Value {
    let ss = &payload["shenyishu"];
    let jixiong = &ss["jixiong"];
    let zhuke = &ss["zhuke"];
    let qipan = json!({
        "title": "起盘",
        "rows": [
            sy_row("起盘时间", &json!(format!("{} {}", crate::mancy_reference_api::display_value(&payload["dateStr"]), crate::mancy_reference_api::display_value(&payload["timeStr"])).trim())),
            sy_row("生辰", &payload["birth"]),
            sy_row("计时", &json!(if payload["hourSource"] == "manual" { "手动小时" } else { "自动取小时" })),
            sy_row("入式小时", &json!(format!("{}时", payload["hour"].as_i64().unwrap_or(0)))),
            sy_row("季令", &json!(format!("{}（{}）", payload["season"].as_str().unwrap_or(""), if payload["seasonSource"] == "manual" { "手动" } else { "自动" }))),
        ],
    });
    let ganzhi_rows: Vec<Value> = ss["pillars"].as_array().cloned().unwrap_or_default().iter()
        .map(|item| sy_row(
            item["label"].as_str().unwrap_or(""),
            &json!(format!("{}（{}，数码 {}）", item["ganzhi"].as_str().unwrap_or(""), item["wuxing"].as_str().unwrap_or(""), item["code"].as_i64().unwrap_or(0))),
        ))
        .collect();
    let shengua = json!({
        "title": "神卦",
        "rows": [
            sy_row("总数", &ss["total"]),
            sy_row("数码公式", &ss["totalFormula"]),
            sy_row("连山卦", &ss["lianshan"]),
            sy_row("归藏卦", &ss["guicang"]),
            sy_row("八卦", &ss["bagua"]),
            sy_row("逐数取卦", &json!(ss["digitGua"].as_array().cloned().unwrap_or_default().iter()
                .map(|item| format!("{}→{}", item["digit"].as_i64().unwrap_or(0), item["gua"].as_str().unwrap_or("")))
                .collect::<Vec<_>>())),
        ],
    });
    let season_rows: Vec<Value> = ss["wuxingRules"]["seasonStrength"].as_array().cloned().unwrap_or_default().iter()
        .map(|item| json!(format!("{}：{}", item["label"].as_str().unwrap_or(""), item["value"].as_str().unwrap_or(""))))
        .collect();
    let wuxing_faze = json!({
        "title": "五行法则",
        "rows": [
            sy_row("相生", &ss["wuxingRules"]["sheng"]),
            sy_row("相克", &ss["wuxingRules"]["ke"]),
            sy_row("季令旺衰", &json!(season_rows)),
        ],
    });
    let bingzhan_rows: Vec<Value> = ss["roles"].as_array().cloned().unwrap_or_default().iter()
        .map(|item| sy_row(
            item["role"].as_str().unwrap_or(""),
            &json!(format!("{} {} → {}，{}数",
                item["key"].as_str().unwrap_or(""),
                item["number"].as_i64().unwrap_or(0),
                item["gua"].as_str().unwrap_or(""),
                item["yinyang"].as_str().unwrap_or(""))),
        ))
        .collect();
    let zhuke_panel = json!({
        "title": "主客判断",
        "rows": [
            sy_row("结论", &zhuke["結論"]),
            sy_row("分析", &zhuke["分析"]),
        ],
    });
    let shensha_rows: Vec<Value> = ss["shensha"].as_array().cloned().unwrap_or_default().iter()
        .map(|item| sy_row(item["label"].as_str().unwrap_or(""), &item["value"]))
        .collect();
    let changsheng_rows: Vec<Value> = ss["changsheng"].as_array().cloned().unwrap_or_default().iter()
        .map(|item| sy_row(item["label"].as_str().unwrap_or(""), &item["value"]))
        .collect();
    let jixiong_panel = json!({
        "title": "吉凶",
        "rows": [
            sy_row("等级", &jixiong["level"]),
            sy_row("评分", &jixiong["score"]),
            sy_row("结论", &jixiong["detail"]),
            sy_row("理由", &jixiong["reasons"]),
        ],
    });
    json!([
        qipan,
        {"title": "干支与五行", "rows": ganzhi_rows},
        shengua,
        wuxing_faze,
        {"title": "兵占", "rows": bingzhan_rows},
        zhuke_panel,
        {"title": "神煞", "rows": shensha_rows},
        {"title": "长生", "rows": changsheng_rows},
        jixiong_panel,
    ])
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    #[test]
    fn shenyishu_golden() {
        crate::goldens::assert_kind("shenyishu");
    }

    /// Upstream `test_kin_next_civil_day.py` + `vendor/test_month_pillar_boundary.py` (`shenyishu`).
    #[test]
    fn shenyishu_julian_late_zi_and_month_boundary_v3161() {
        for date in ["1500-02-28", "1500-02-29", "1582-10-04"] {
            let req = json!({
                "kind": "shenyishu",
                "name": "v3161",
                "params": {
                    "date": date, "time": "23:30:00", "zone": "+08:00",
                    "latitude": 39.9, "longitude": 116.4, "gender": "male",
                    "options": {}
                }
            });
            let v = crate::validate(&req).unwrap();
            let res = super::shenyishu(&v).unwrap_or_else(|e| panic!("shenyishu {date}: {e:?}"));
            assert_eq!(res["shenyishu"]["pillars"].as_array().unwrap().len(), 4);
        }
        for (date, time, want_y, want_m) in [
            ("1850-02-08", "12:00:00", "庚戌", "戊寅"),
            ("1682-09-04", "12:00:00", "壬戌", "戊申"),
            ("1785-06-10", "12:00:00", "乙巳", "壬午"),
            ("1600-08-07", "12:00:00", "庚子", "癸未"),
            ("1917-12-07", "12:00:00", "丁巳", "辛亥"),
            ("1927-09-08", "23:30:00", "丁卯", "戊申"),
        ] {
            let req = json!({
                "kind": "shenyishu",
                "name": "v3161",
                "params": {
                    "date": date, "time": time, "zone": "+08:00",
                    "latitude": 39.9, "longitude": 116.4, "gender": "male",
                    "options": {}
                }
            });
            let v = crate::validate(&req).unwrap();
            let res = super::shenyishu(&v).unwrap();
            let pillars = res["shenyishu"]["pillars"].as_array().unwrap();
            assert_eq!(pillars[0]["ganzhi"], want_y, "shenyishu year {date} {time}");
            assert_eq!(pillars[1]["ganzhi"], want_m, "shenyishu month {date} {time}");
        }
    }
}
