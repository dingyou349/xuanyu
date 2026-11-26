//! 太乙流派六轴应用 —— 原版 `web/src/platform/taiyi/taiyiSchool.js` 逐字移植（含文件内常量表）。
//!
//! 金标：`taiyi-original-source-oracle.json` 中 `applyTaiyiSchool`（8 组）。
//! 本文件由移植实现替换体，**签名即金标契约，不得改动**。
//!
//! 自包含：只依赖 `serde_json` + `std`，不出现 `crate::` 跨模块引用。
//! 原版从 `taiyiDuanfa.js` 导入的 `suanFrom`（+ 其 ZHENG_POS/ZHENG_VAL/RING16 表）按原样私有复制于本文件，
//! 供流派覆盖层「主客算几何重算」用（`dateStrSafe.js` 的 `parseDateParts` 同样私有移植）。
#![allow(dead_code)] // 部分 pub 契约函数仅供上层快照/入口调用，harness 单 bin 不逐一引用
use serde_json::{Map, Value};

// ———————————————————————— 文件内常量表（原版同序、同值） ————————————————————————
/// 十二支（`DIZHI`）。
const DIZHI: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
/// 十六神环落点序（`RING16`，= POS2INDEX）。
const RING16: [&str; 16] = [
    "子", "丑", "艮", "寅", "卯", "辰", "巽", "巳", "午", "未", "坤", "申", "酉", "戌", "乾", "亥",
];
/// tn → 积年常数（`EPOCH`：0 统宗 / 1 金镜 / 2 淘金歌 / 3 太乙局≈统宗），与后端太乙引擎 accnum 的 tndict 同值。
const EPOCH: [i64; 4] = [10153917, 1936557, 10154193, 10153917];

// `suanFrom` 用表（原版 `taiyiDuanfa.js` 同名常量，逐字复制）。
/// 八正宫顺行环（`ZHENG_POS`）。
const ZHENG_POS: [&str; 8] = ["子", "艮", "卯", "巽", "午", "坤", "酉", "乾"];
/// 各正宫太乙宫数（`ZHENG_VAL`，与 ZHENG_POS 同序）。
const ZHENG_VAL: [i64; 8] = [8, 3, 4, 9, 2, 7, 6, 1];

// ———————————————————————— JS 语义小工具 ————————————————————————

/// JS `Array.prototype.indexOf` 等价（严格相等，未命中 -1）。
fn idx_of(table: &[&str], needle: &str) -> i64 {
    match table.iter().position(|item| *item == needle) {
        Some(i) => i as i64,
        None => -1,
    }
}

/// JS 真值（`''`/`0`/`null`/`undefined`/`false`/`NaN` 为假；数组/对象恒真）。
fn js_truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(_) => match v.as_f64() {
            Some(f) => f != 0.0 && !f.is_nan(),
            None => false,
        },
        Value::String(s) => !s.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

/// JS `String(x)` 等价（所需子集：字符串/数字/布尔/null/数组/对象）。
fn js_string(v: &Value) -> String {
    match v {
        Value::Null => "null".to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Number(_) => v.to_string(),
        Value::String(s) => s.clone(),
        Value::Array(items) => items
            .iter()
            .map(|item| match item {
                Value::Null => String::new(),
                other => js_string(other),
            })
            .collect::<Vec<String>>()
            .join(","),
        Value::Object(_) => "[object Object]".to_string(),
    }
}

/// JS `Number(str)` 等价（空白串→0、非法→NaN、16 进制与 Infinity 一并处理）。
fn js_parse_number(text: &str) -> f64 {
    let t = text.trim();
    if t.is_empty() {
        return 0.0;
    }
    if let Some(hex) = t.strip_prefix("0x").or_else(|| t.strip_prefix("0X")) {
        return match i64::from_str_radix(hex, 16) {
            Ok(v) => v as f64,
            Err(_) => f64::NAN,
        };
    }
    if t == "Infinity" || t == "+Infinity" {
        return f64::INFINITY;
    }
    if t == "-Infinity" {
        return f64::NEG_INFINITY;
    }
    t.parse::<f64>().unwrap_or(f64::NAN)
}

/// JS `Number(x)` 等价。
fn js_number(v: &Value) -> f64 {
    match v {
        Value::Null => 0.0,
        Value::Bool(b) => {
            if *b {
                1.0
            } else {
                0.0
            }
        }
        Value::Number(_) => v.as_f64().unwrap_or(f64::NAN),
        Value::String(s) => js_parse_number(s),
        _ => f64::NAN,
    }
}

/// JS `String(x).charAt(i)` 等价（越界→`''`）。
fn char_at(text: &str, i: usize) -> String {
    match text.chars().nth(i) {
        Some(c) => c.to_string(),
        None => String::new(),
    }
}

/// `pan.school` 某轴是否为字符串 `'default'`（JS 严格相等）。
fn axis_is_default(school: &Value, key: &str) -> bool {
    matches!(school.get(key), Some(Value::String(v)) if v == "default")
}

/// `school[key] === val`（JS 严格相等）。
fn axis_is(school: &Value, key: &str, val: &str) -> bool {
    matches!(school.get(key), Some(Value::String(v)) if v == val)
}

/// 取轴值作 `&str`（非字符串回落 `""`，用于原版里只与已知字面量比较的场合）。
fn axis_str<'a>(school: &'a Value, key: &str) -> &'a str {
    school.get(key).and_then(Value::as_str).unwrap_or("")
}

/// 往对象里写字符串值。
fn insert_str(obj: &mut Map<String, Value>, key: &str, value: &str) {
    obj.insert(key.to_string(), Value::String(value.to_string()));
}

/// 十六神环上某「落点」的索引（非字符串/-1 表示不在环上）。
fn ring16_index(v: &Value) -> i64 {
    match v {
        Value::String(s) => idx_of(&RING16, s),
        _ => -1,
    }
}

// ———————————————————————— 原版 `dateStrSafe.js` 的 `parseDateParts` ————————————————————————

/// `'YYYY-MM-DD' | '-YYYY-MM-DD' | 'YYYY/MM/DD' | 含时间尾巴` → `Some((year带符号, month, day))`，否则 `None`。
///
/// 逐字对译原版正则 `^(-?)(\d{1,5})-(\d{1,2})-(\d{1,2})$`（`\d` 仅 ASCII），
/// 先 `String(str).trim().split(' ')[0].replace(/\//g,'-')`。只用 `std`，不引 regex crate。
fn parse_date_parts(v: &Value) -> Option<(i64, i64, i64)> {
    if v.is_null() {
        return None;
    }
    let raw = js_string(v);
    let head = raw.trim().split(' ').next().unwrap_or("").replace('/', "-");
    let (negative, rest) = match head.strip_prefix('-') {
        Some(tail) => (true, tail),
        None => (false, head.as_str()),
    };
    let parts: Vec<&str> = rest.split('-').collect();
    if parts.len() != 3 {
        return None;
    }
    let limits = [5usize, 2, 2];
    for (i, part) in parts.iter().enumerate() {
        if part.is_empty() || part.len() > limits[i] || !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
    }
    let year_abs = parts[0].parse::<i64>().ok()?;
    let month = parts[1].parse::<i64>().ok()?;
    let day = parts[2].parse::<i64>().ok()?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let year = if negative { -year_abs } else { year_abs };
    Some((year, month, day))
}

// ———————————————————————— 内部派生（原版私有/内部函数） ————————————————————————

/// 原版 `jishenZhi(baseZhi, dir, dun)`：`start=寅(阳)|申(阴)`；顺:start+支序；逆:start-支序。
fn jishen_zhi(base_zhi: &str, dir: &str, dun: &str) -> Option<&'static str> {
    let z = idx_of(&DIZHI, base_zhi);
    if z < 0 {
        return None;
    }
    let start: i64 = if dun == "阴" { 8 } else { 2 };
    let idx = if dir == "顺" {
        (start + z) % 12
    } else {
        ((start - z) % 12 + 12) % 12
    };
    Some(DIZHI[idx as usize])
}

/// 原版 `jishenBaseZhi(pan)`：底盘计式对应的太岁支（缺柱回落年支）；无则 `""`。
fn jishen_base_zhi(pan: &Value) -> String {
    let gz = match pan.get("ganzhi") {
        Some(v) if js_truthy(v) => v,
        _ => &Value::Null,
    };
    let style = pan.get("options").and_then(|options| options.get("style"));
    let st = match style {
        None | Some(Value::Null) => 3.0,
        Some(v) => js_number(v),
    };
    let pillar: Option<&Value> = if st == 0.0 {
        gz.get("year")
    } else if st == 1.0 {
        gz.get("month")
    } else if st == 2.0 {
        gz.get("day")
    } else if st == 4.0 {
        let minute = gz.get("minute");
        match minute {
            Some(v) if js_truthy(v) => Some(v),
            _ => gz.get("time"),
        }
    } else {
        gz.get("time")
    };
    let pick = match pillar {
        Some(v) if js_truthy(v) => char_at(&js_string(v), 1),
        _ => String::new(),
    };
    if !pick.is_empty() && idx_of(&DIZHI, &pick) >= 0 {
        return pick;
    }
    match gz.get("year") {
        Some(v) if js_truthy(v) => char_at(&js_string(v), 1),
        _ => String::new(),
    }
}

/// 原版 `shijiIndex(wcIdx, jishenChar)`：始击 = 文昌按「计神→艮」位移后的十六神环位。
fn shiji_index(wc_idx: i64, jishen_char: &str) -> Option<i64> {
    let jp = idx_of(&RING16, jishen_char);
    let gp = idx_of(&RING16, "艮");
    if jp < 0 || gp < 0 || wc_idx < 0 {
        return None;
    }
    let shift = ((gp - jp) % 16 + 16) % 16;
    Some((wc_idx + shift) % 16)
}

/// 原版 `wenchangIndex(ju, dun, withDouble)`：按局数、遁向排文昌落点（可含乾坤/艮巽重留）。
fn wenchang_index(ju: f64, dun: &str, with_double: bool) -> i64 {
    let mut r = ju % 18.0;
    if r == 0.0 {
        r = 18.0;
    }
    let target = (r as i64) - 1;
    if target < 0 {
        return -1;
    }
    let start = if dun == "阳" {
        idx_of(&RING16, "申")
    } else {
        idx_of(&RING16, "寅")
    };
    let mut dbl: Vec<i64> = Vec::new();
    if with_double {
        if dun == "阳" {
            dbl.push(idx_of(&RING16, "乾"));
            dbl.push(idx_of(&RING16, "坤"));
        } else {
            dbl.push(idx_of(&RING16, "艮"));
            dbl.push(idx_of(&RING16, "巽"));
        }
    }
    let mut seq: Vec<i64> = Vec::with_capacity(18);
    let mut i = start;
    while seq.len() < 18 {
        seq.push(i);
        if dbl.contains(&i) {
            seq.push(i);
        }
        i = (i + 1) % 16;
    }
    match seq.get(target as usize) {
        Some(v) => *v,
        None => -1,
    }
}

/// `EPOCH[tn]`（JS 对象键 = `String(tn)`；未命中回落 `EPOCH[0]`）。
fn epoch_of(tn: f64) -> i64 {
    if tn.is_finite() && tn.fract() == 0.0 && (0.0..4.0).contains(&tn) {
        return EPOCH[tn as usize];
    }
    EPOCH[0]
}

/// 原版 `jinianOfPan(pan)`：太乙积年 = 纪元常数 + 带符号年（BC 安全）；无效日期 → `None`。
fn jinian_of_pan(pan: &Value) -> Option<i64> {
    let tn = match pan.get("tn") {
        Some(v) => js_number(v),
        None => 0.0,
    };
    let ep = epoch_of(tn);
    let year = match pan.get("dateStr") {
        Some(v) if js_truthy(v) => parse_date_parts(v).map(|(year, _, _)| year),
        _ => None,
    };
    year.map(|year| ep + year)
}

/// 原版 `youGong(jinian, kind, dir)`：大游/小游落宫数；`dir='顺'` 正序、其余反向遍历。
fn you_gong(jinian: i64, big: bool, dir: &str) -> i64 {
    let seq: [i64; 8] = if big {
        [7, 8, 9, 1, 2, 3, 4, 6]
    } else {
        [1, 2, 3, 4, 6, 7, 8, 9]
    };
    let period: i64 = if big { 288 } else { 24 };
    let per: i64 = if big { 36 } else { 3 };
    let mut k = (((jinian % period) + period) % period) / per;
    if dir == "逆" {
        let len = seq.len() as i64;
        k = (len - k) % len;
    }
    seq[k as usize]
}

/// 原版 `gongName(num)`：太乙宫数 → 落点名（2/4/6/8=午/卯/酉/子，非纯卦离/震/兑/坎）。
fn gong_name(num: i64) -> String {
    let name = match num {
        1 => "乾",
        2 => "午",
        3 => "艮",
        4 => "卯",
        6 => "酉",
        7 => "坤",
        8 => "子",
        9 => "巽",
        _ => "",
    };
    name.to_string()
}

/// 原版 `isDefaultSchool(s)`：`DEFAULT_TAIYI_SCHOOL` 的每个键都 `=== 'default'`。
fn is_default_school(school: &Value) -> bool {
    const AXES: [&str; 6] = [
        "jishen",
        "wenchang",
        "keJianChen",
        "sanji",
        "youshen",
        "shijiCoord",
    ];
    AXES.iter().all(|key| axis_is_default(school, key))
}

/// 原版 `taiyiDuanfa.js` 的 `suanFrom(startPos, taiyiZhengPos, jianChen)`：
/// 自 startPos 起顺行累加八正宫太乙宫数，至太乙前一宫止；间神起点取后一正宫且 base=1（`jianChen` 关则 base=0）。
fn suan_from(start: Option<&Value>, taiyi: &Value, jian_chen: bool) -> Option<i64> {
    let start = start?;
    if !js_truthy(start) || !js_truthy(taiyi) {
        return None;
    }
    let start_pos = match start {
        Value::String(s) => s.as_str(),
        _ => return None,
    };
    let taiyi_pos = match taiyi {
        Value::String(s) => s.as_str(),
        _ => return None,
    };
    let ti = idx_of(&ZHENG_POS, taiyi_pos);
    if ti < 0 {
        return None;
    }
    let mut base = 0i64;
    let si;
    if let Some(z) = ZHENG_POS.iter().position(|pos| *pos == start_pos) {
        si = z as i64;
    } else {
        let mut i = idx_of(&RING16, start_pos);
        if i < 0 {
            return None;
        }
        let mut guard = 0;
        while ZHENG_POS
            .iter()
            .position(|pos| *pos == RING16[i as usize])
            .is_none()
        {
            i = (i + 1) % 16;
            guard += 1;
            if guard > 16 {
                return None;
            }
        }
        si = ZHENG_POS
            .iter()
            .position(|pos| *pos == RING16[i as usize])? as i64;
        base = if jian_chen { 1 } else { 0 };
    }
    let mut total = base;
    let mut k = si;
    for _ in 0..8 {
        total += ZHENG_VAL[k as usize];
        let next = (k + 1) % 8;
        if next == ti {
            break;
        }
        k = next;
    }
    Some(total)
}

/// 组装原版返回值 `{ pan, overrides, geoSuan }`。
///
/// 原版 `overrides` 是 `Set<string>`，`JSON.stringify(new Set(...))` 恒为 `{}` —— 金标里也就是 `{}`，
/// 故此处同构返回空对象（成员集合本身不可序列化；语义见下方 apply 内注释）。
fn school_result(pan: Value, geo_suan: bool) -> Value {
    let mut out = Map::new();
    out.insert("pan".to_string(), pan);
    out.insert("overrides".to_string(), Value::Object(Map::new()));
    out.insert("geoSuan".to_string(), Value::Bool(geo_suan));
    Value::Object(out)
}

// ———————————————————————— 公开契约（签名逐字固定） ————————————————————————

/// 原版 `DEFAULT_TAIYI_SCHOOL`：六轴全 default。
pub fn default_taiyi_school() -> Value {
    let mut school = Map::new();
    for key in [
        "jishen",
        "wenchang",
        "keJianChen",
        "sanji",
        "youshen",
        "shijiCoord",
    ] {
        school.insert(key.to_string(), Value::String("default".to_string()));
    }
    Value::Object(school)
}

/// 原版 `TAIYI_SCHOOL_OPTIONS`（面板选项表）。
pub fn taiyi_school_options() -> Value {
    fn options(items: &[(&str, &str)]) -> Value {
        Value::Array(
            items
                .iter()
                .map(|(value, label)| {
                    let mut item = Map::new();
                    item.insert("value".to_string(), Value::String((*value).to_string()));
                    item.insert("label".to_string(), Value::String((*label).to_string()));
                    Value::Object(item)
                })
                .collect(),
        )
    }
    let mut table = Map::new();
    table.insert(
        "jishen".to_string(),
        options(&[
            ("default", "默认(从盘)"),
            ("逆", "逆行·古法"),
            ("顺", "顺行·今本"),
        ]),
    );
    table.insert(
        "wenchang".to_string(),
        options(&[
            ("default", "默认(从盘)"),
            ("重留", "乾坤/艮巽重留"),
            ("无重留", "不重留"),
        ]),
    );
    table.insert(
        "keJianChen".to_string(),
        options(&[
            ("default", "默认(从盘)"),
            ("加一", "间辰加一"),
            ("无加一", "间辰不加"),
        ]),
    );
    table.insert(
        "sanji".to_string(),
        options(&[
            ("default", "默认(从盘)"),
            ("淘金歌", "淘金歌(君臣午·民戌)"),
            ("金镜", "金镜(三基皆戌)"),
        ]),
    );
    table.insert(
        "youshen".to_string(),
        options(&[
            ("default", "默认(从盘)"),
            ("顺", "金镜顺行"),
            ("逆", "淘金歌逆行"),
        ]),
    );
    table.insert(
        "shijiCoord".to_string(),
        options(&[
            ("default", "默认(从盘)"),
            ("九宫", "九宫坐标(实验·存疑)"),
            ("十六神", "十六神坐标(实验·存疑)"),
        ]),
    );
    Value::Object(table)
}

/// 原版 `normalizeTaiyiSchool(s)`：`{ ...DEFAULT_TAIYI_SCHOOL, ...(s || {}) }`。
pub fn normalize_taiyi_school(school: &Value) -> Value {
    let mut merged = match default_taiyi_school() {
        Value::Object(map) => map,
        _ => Map::new(),
    };
    // JS 对象展开语义：对象取自有键，数组/字符串取下标键，其余（null/布尔/数字）无键。
    match school {
        Value::Object(entries) => {
            for (key, value) in entries {
                merged.insert(key.clone(), value.clone());
            }
        }
        Value::Array(items) => {
            for (index, value) in items.iter().enumerate() {
                merged.insert(index.to_string(), value.clone());
            }
        }
        Value::String(text) => {
            for (index, ch) in text.chars().enumerate() {
                merged.insert(index.to_string(), Value::String(ch.to_string()));
            }
        }
        _ => {}
    }
    Value::Object(merged)
}

/// 原版 `dunOfKook(pan)`：返回 '阳'/'阴'（无法判定时原版返回 `''`）。
pub fn dun_of_kook(pan: &Value) -> String {
    let kook = pan.get("kook").cloned().unwrap_or(Value::Null);
    let text = if js_truthy(pan) && js_truthy(&kook) {
        match kook.get("text") {
            Some(v) if js_truthy(v) => js_string(v),
            _ => String::new(),
        }
    } else {
        String::new()
    };
    if text.contains('阴') || text.contains('陰') {
        return "阴".to_string();
    }
    if text.contains('阳') || text.contains('陽') {
        return "阳".to_string();
    }
    String::new()
}

/// 原版 `applyTaiyiSchool(basePan, school)` → `{ pan, overrides, geoSuan }`。
///
/// 语义要点（与原版逐句对应）：
/// - `overrides`：原版记录被覆盖的盘面字段名（`Set<string>`），**不可序列化**，金标即 `{}`。
/// - `geoSuan`：主客算是否改用几何 `suanFrom` 重算（文昌/计神/客算间辰/始击坐标任一非默认即为真），
///   真时连带覆写 `homeCal`/`awayCal` 并在 `_schoolNote` 末尾标「(主客算:古法几何)」。
pub fn apply_taiyi_school(pan: &Value, school: &Value) -> Value {
    let s = normalize_taiyi_school(school);
    if !js_truthy(pan) || is_default_school(&s) {
        // 原版：覆盖为空操作 → 原样返回底盘（浅引用）。
        return school_result(pan.clone(), false);
    }
    let mut out_pan: Map<String, Value> = match pan.as_object() {
        Some(map) => map.clone(),
        None => Map::new(),
    };
    let dun = {
        let detected = dun_of_kook(pan);
        if detected.is_empty() {
            "阳".to_string()
        } else {
            detected
        }
    };
    let ju: f64 = match pan.get("kook") {
        Some(kook) if js_truthy(kook) => js_number(kook.get("num").unwrap_or(&Value::Null)),
        _ => 0.0,
    };
    // 原版此处另有 `const yearZhi = ...`（未被使用，死代码），不移植。
    let taiyi_pos = pan.get("taiyiPalace").cloned().unwrap_or(Value::Null);

    // 1) 文昌重留 → 文昌落点
    if !axis_is_default(&s, "wenchang") && ju != 0.0 && !ju.is_nan() {
        let wc_idx = wenchang_index(ju, &dun, axis_is(&s, "wenchang", "重留"));
        if wc_idx >= 0 {
            insert_str(&mut out_pan, "skyeyes", RING16[wc_idx as usize]);
        }
    }
    // 2) 计神方向 → 计神 + 始击（始击随计神/文昌）
    let jishen_base = jishen_base_zhi(pan); // [Q-298/T-284] 按底盘计式取基准支（缺柱回落年支）
    if !axis_is_default(&s, "jishen") && !jishen_base.is_empty() {
        if let Some(js) = jishen_zhi(&jishen_base, axis_str(&s, "jishen"), &dun) {
            insert_str(&mut out_pan, "jigod", js);
            let wc_idx = ring16_index(out_pan.get("skyeyes").unwrap_or(&Value::Null));
            if let Some(sj_idx) = shiji_index(wc_idx, js) {
                insert_str(&mut out_pan, "sf", RING16[sj_idx as usize]);
            }
        }
    }
    // 2.5) 始击坐标系（实验·存疑待源）：九宫=始击投影至后一正宫；十六神=留几何环位。非默认→连带重算客算。
    if !axis_is_default(&s, "shijiCoord") {
        let sf_value = out_pan.get("sf").cloned().unwrap_or(Value::Null);
        if js_truthy(&sf_value) {
            let sj_idx = ring16_index(&sf_value);
            if sj_idx >= 0 && axis_is(&s, "shijiCoord", "九宫") {
                let mut i = sj_idx;
                while i % 2 == 1 {
                    i = (i + 1) % 16; // 间神（奇索引）→ 后一正宫（偶索引）
                }
                insert_str(&mut out_pan, "sf", RING16[i as usize]);
            }
            // '十六神' 留 sf 几何环位不动；客算仍由下方 geoSuan 以几何 suanFrom 重算。
            out_pan.insert("_shijiExperimental".to_string(), Value::Bool(true));
        }
    }
    // 3) 主客算几何重算（任一非默认 → 改用几何 _suan_from，标【古法几何】）
    let geo_suan = !axis_is_default(&s, "wenchang")
        || !axis_is_default(&s, "jishen")
        || !axis_is_default(&s, "keJianChen")
        || !axis_is_default(&s, "shijiCoord");
    if geo_suan && js_truthy(&taiyi_pos) {
        let jian_chen = !axis_is(&s, "keJianChen", "无加一");
        let home = suan_from(out_pan.get("skyeyes"), &taiyi_pos, true);
        let away = suan_from(out_pan.get("sf"), &taiyi_pos, jian_chen);
        if let Some(home) = home {
            out_pan.insert("homeCal".to_string(), Value::from(home));
        }
        if let Some(away) = away {
            out_pan.insert("awayCal".to_string(), Value::from(away));
        }
    }
    // 4) 三基起宫（淘金歌午/戌 ↔ 金镜皆戌）：君基/臣基 据起宫平移（民基两家一致，不动）
    if !axis_is_default(&s, "sanji") {
        if let Some(jinian) = jinian_of_pan(pan) {
            let start_zhi = if axis_is(&s, "sanji", "金镜") { "戌" } else { "午" };
            let start_idx = idx_of(&DIZHI, start_zhi);
            let king = (start_idx + ((jinian % 360) / 30)) % 12;
            insert_str(&mut out_pan, "kingbase", DIZHI[king as usize]);
            let officer = (start_idx + (((jinian % 360) / 3) % 12)) % 12;
            insert_str(&mut out_pan, "officerbase", DIZHI[officer as usize]);
        }
    }
    // 5) 游神方向（金镜顺/淘金歌逆）
    if !axis_is_default(&s, "youshen") {
        if let Some(jinian) = jinian_of_pan(pan) {
            let dir = axis_str(&s, "youshen");
            let big = you_gong(jinian, true, dir);
            out_pan.insert("bigyoNum".to_string(), Value::from(big));
            let big_palace = gong_name(big);
            if !big_palace.is_empty() {
                insert_str(&mut out_pan, "bigyoPalace", &big_palace);
            }
            let small = you_gong(jinian, false, dir);
            out_pan.insert("smyoNum".to_string(), Value::from(small));
            let small_palace = gong_name(small);
            if !small_palace.is_empty() {
                insert_str(&mut out_pan, "smyoPalace", &small_palace);
            }
        }
    }
    // 附流派注记（供 AI 快照 / 右栏 badge）
    const NOTE_LABELS: [(&str, &str); 6] = [
        ("jishen", "计神"),
        ("wenchang", "文昌重留"),
        ("keJianChen", "客算间辰"),
        ("sanji", "三基起宫"),
        ("youshen", "游神"),
        ("shijiCoord", "始击坐标"),
    ];
    let mut notes: Vec<String> = Vec::new();
    for (key, label) in NOTE_LABELS {
        if !axis_is_default(&s, key) {
            notes.push(format!(
                "{}={}",
                label,
                js_string(s.get(key).unwrap_or(&Value::Null))
            ));
        }
    }
    if !notes.is_empty() {
        let mut note = notes.join("、");
        if geo_suan {
            note.push_str("(主客算:古法几何)");
        }
        let experimental = out_pan
            .get("_shijiExperimental")
            .map(js_truthy)
            .unwrap_or(false);
        if experimental {
            note.push_str("〔始击坐标:实验·存疑待源〕");
        }
        out_pan.insert("_schoolNote".to_string(), Value::String(note));
        out_pan.insert("_geoSuan".to_string(), Value::Bool(geo_suan));
    }
    school_result(Value::Object(out_pan), geo_suan)
}
