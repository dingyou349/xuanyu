//! 旧核心 `vendor/kinwuzhao/jieqi.py`（375 行）的 `jq(y,m,d,h,mi)` 等价实现。
//!
//! 旧实现（`.runtime/core/90269b…/project/vendor/kinwuzhao/jieqi.py:100-155`）用 ephem
//! 的 `ecliptic_lon` 迭代求交节瞬时，然后取「最近一次已过交节」的名字；节气名表见
//! `jieqi.py:26`：
//! `'春分清明穀雨立夏小滿芒種夏至小暑大暑立秋處暑白露秋分寒露霜降立冬小雪大雪冬至小寒大寒立春雨水驚蟄'`
//! （繁体，`jieqi_name[k]` 对应太阳黄经 λ = k*15°，春分 = 0°）。
//!
//! 这里不重算星历：复用全仓唯一星历口径
//! `horosa_bazi::traditional_solar_terms::compute_solar_terms`（Swiss 2.10.03），
//! 其 24 名表为简体、按 `小寒…冬至` 排列（`target = (285 + i*15) % 360`）。
//! 二者只是「名字表」差异，交节瞬时同源；切换顺序按「本地墙钟 ≤ 交节时刻」的
//! 最近一次交节判定，与旧 `jq` 的语义一致。

/// `jieqi.py:26` 的繁体名表（春分为 0°，即太阳黄经 0°）。
pub const JIEQI_NAME: [&str; 24] = [
    "春分", "清明", "穀雨", "立夏", "小滿", "芒種", "夏至", "小暑", "大暑", "立秋", "處暑", "白露",
    "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至", "小寒", "大寒", "立春", "雨水", "驚蟄",
];

/// `horosa_bazi::traditional_solar_terms` 的简体名表（`traditional_solar_terms.rs:NAMES`）。
const NAMES_SIMPLE: [&str; 24] = [
    "小寒", "大寒", "立春", "雨水", "惊蛰", "春分", "清明", "谷雨", "立夏", "小满", "芒种", "夏至",
    "小暑", "大暑", "立秋", "处暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
];

/// 简体 → 繁体（只需覆盖 24 节气名里简繁不同的四个：惊蛰/谷雨/小满/处暑）。
fn to_traditional(name: &str) -> &'static str {
    match name {
        "惊蛰" => "驚蟄",
        "谷雨" => "穀雨",
        "小满" => "小滿",
        "处暑" => "處暑",
        "小寒" => "小寒",
        "大寒" => "大寒",
        "立春" => "立春",
        "雨水" => "雨水",
        "春分" => "春分",
        "清明" => "清明",
        "立夏" => "立夏",
        "芒种" => "芒種",
        "夏至" => "夏至",
        "小暑" => "小暑",
        "大暑" => "大暑",
        "立秋" => "立秋",
        "白露" => "白露",
        "秋分" => "秋分",
        "寒露" => "寒露",
        "霜降" => "霜降",
        "立冬" => "立冬",
        "小雪" => "小雪",
        "大雪" => "大雪",
        "冬至" => "冬至",
        _ => "",
    }
}

fn pad_time(time: &str) -> String {
    let mut it = time.split(':');
    let h: u32 = it.next().and_then(|x| x.trim().parse().ok()).unwrap_or(0);
    let m: u32 = it.next().and_then(|x| x.trim().parse().ok()).unwrap_or(0);
    let s: u32 = it.next().and_then(|x| x.trim().parse().ok()).unwrap_or(0);
    format!("{h:02}:{m:02}:{s:02}")
}

/// `jieqi.py:100-155 jq(y,m,d,h,mi)`：返回该本地时刻所属节气名（繁体）。
///
/// 取「交节时刻 ≤ 本地墙钟」中最近的节气；跨年时回看上一年（例如 1 月 1 日
/// 属于上一年 12 月的冬至，`jieqi.py` 用迭代求的是「已过的交节」）。
pub fn jq(date: &str, time: &str, zone: &str) -> Result<String, String> {
    let params=serde_json::json!({"date":date,"time":time,"zone":"+08:00"});
    let(year,_,_,_,_,_)=horosa_bazi::kin_civil_calendar::date_time_parts(&params)?;
    if !(1801..=2398).contains(&year){
        return horosa_bazi::kin_civil_calendar::solar_term_name(&params);
    }
    // 请求墙钟只截到分钟（`jieqi.py:120-122` 用 "%Y/%m/%d %H:%M:00" 构造 current，
    // 秒被丢弃）；C2 规格 §0.3：两侧都截到分钟再比较，不是四舍五入。
    let pad = pad_time(time);
    let local = format!("{date} {}", &pad[0..5.min(pad.len())]);
    let mut best: Option<(String, String)> = None;
    // **保真复刻**：`jieqi.py:74-76 change()` 把 jd 取成「请求墙钟 - 30 天」，
    // `:131-133` 再用 `Date(jd + 1/3)` 取 tuple —— `+1/3` 天 ≈ +8 小时，即把
    // Julian 日（UT）折算成**北京时间**（+08:00）的本地日期/时分，最后按
    // "HH:MM:00" 重新解析比较。故交节表恒以 +08:00 输出（与请求 zone 无关：
    // 金标 b08 2024-06-21 05:51 +10:00 → 夏至，用的就是 04:50 北京时间）。
    let _ = zone;
    for y in [year - 1, year, year + 1] {
        let v = horosa_bazi::traditional_solar_terms::compute_solar_terms(
            &serde_json::json!({ "year": y, "zone": "+08:00" }),
        )?;
        let terms = v["fenzhi"]["terms"]
            .as_array()
            .cloned()
            .ok_or_else(|| "solar terms missing".to_string())?;
        for term in terms {
            let name = term["jieqi"].as_str().unwrap_or("");
            let t = term["time"].as_str().unwrap_or("");
            if t.is_empty() || name.is_empty() {
                continue;
            }
            // 交节时刻截到分钟（"YYYY-MM-DD HH:MM:SS" 取前 16 字符）。
            let term_minute = &t[0..16.min(t.len())];
            if term_minute <= local.as_str()
                && best.as_ref().map(|(bt, _)| t > bt.as_str()).unwrap_or(true)
            {
                best = Some((t.to_string(), to_traditional(name).to_string()));
            }
        }
    }
    best.map(|(_, name)| name)
        .ok_or_else(|| format!("no solar term before {local}"))
}

/// 简体名表（供 JSON 输出/调试时对照）。
pub fn names_simple() -> &'static [&'static str; 24] {
    &NAMES_SIMPLE
}
