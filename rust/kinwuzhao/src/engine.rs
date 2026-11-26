//! 旧核心 `vendor/kinwuzhao/kinwuzhao.py`（785 行）的逐函数还原（阶段 B：排盘引擎）。
//!
//! 行号均指 `.runtime/core/90269b…/project/vendor/kinwuzhao/kinwuzhao.py`（简写 `kinwuzhao.py:行`）。
//! 六壬天地盘只复刻 `compute_lock_key_general` 用到的那一小块
//! （`vendor/kintaiyi/src/kintaiyi/kinliuren.py:174-213`），不引入整个 kintaiyi。
use serde_json::{json, Map, Value};

use crate::config;

// ---------------------------------------------------------------------------
// FiveElementsMapper（kinwuzhao.py:30-81）
// ---------------------------------------------------------------------------

/// kinwuzhao.py:39-45 `NUM_TO_ELEMENT`（P.2859「一水二火三木四金五土」）。
const NUM_TO_ELEMENT: [&str; 6] = ["", "水", "火", "木", "金", "土"];

/// kinwuzhao.py:56-65 `element_for`。
pub fn element_for(num: i64) -> String {
    NUM_TO_ELEMENT[num as usize].to_string()
}

/// kinwuzhao.py:48-53 `_RELATION_TO_LIUQIN`：
/// `zip(re.findall("..","尅我我尅比和生我我生"), re.findall("..","官鬼妻財兄弟父母子孫"))`。
pub fn relation_to_liuqin(rel: &str) -> &'static str {
    match rel {
        "尅我" => "官鬼",
        "我尅" => "妻財",
        "比和" => "兄弟",
        "生我" => "父母",
        "我生" => "子孫",
        _ => "",
    }
}

/// kinwuzhao.py:67-81 `relation(my_element, target_element)`。
pub fn relation(my_element: &str, target_element: &str) -> String {
    match config::wuxing_relation_pair(my_element, target_element) {
        Some(rel) => relation_to_liuqin(rel).to_string(),
        None => String::new(),
    }
}

// ---------------------------------------------------------------------------
// SixBeastsArranger（kinwuzhao.py:88-145）
// ---------------------------------------------------------------------------

/// kinwuzhao.py:95 `ORDER`。
pub const SIX_BEASTS_ORDER: [&str; 6] = ["青龍", "朱雀", "螣蛇", "勾陳", "白虎", "玄武"];

/// kinwuzhao.py:98-104 `DAY_GAN_TO_BEAST`。
pub fn day_gan_to_beast(gan: &str) -> Option<&'static str> {
    Some(match gan {
        "甲" | "乙" => "青龍",
        "丙" | "丁" => "朱雀",
        "戊" | "己" => "勾陳",
        "庚" | "辛" => "白虎",
        "壬" | "癸" => "玄武",
        _ => return None,
    })
}

/// kinwuzhao.py:107-114 `WEAKNESS`：六獸 → [死宫首字, 害宫首字]。
fn weakness(beast: &str) -> Option<(&'static str, &'static str)> {
    Some(match beast {
        "青龍" => ("坤", "兌"),
        "朱雀" => ("坎", "巽"),
        "螣蛇" => ("坎", "巽"),
        "勾陳" => ("巽", "巽"),
        "白虎" => ("坎", "離"),
        "玄武" => ("巽", "震"),
        _ => return None,
    })
}

/// kinwuzhao.py:116-133 `arrange(day_gan)`：从日干对应六獸起，循环取 6 个。
pub fn arrange_beasts(gan: &str) -> Result<Vec<&'static str>, String> {
    let first = day_gan_to_beast(gan).ok_or_else(|| {
        format!("日干不正確: {gan:?}，請輸入甲乙丙丁戊己庚辛壬癸")
    })?;
    let start = SIX_BEASTS_ORDER
        .iter()
        .position(|x| *x == first)
        .expect("六獸必在 ORDER 中");
    Ok((0..6)
        .map(|i| SIX_BEASTS_ORDER[(start + i) % 6])
        .collect())
}

/// kinwuzhao.py:135-139 `check_death`。
pub fn check_death(beast: &str, gong_char: &str) -> &'static str {
    match weakness(beast) {
        Some((death, _)) if death == gong_char => "死",
        _ => "",
    }
}

/// kinwuzhao.py:141-145 `check_harm`。
pub fn check_harm(beast: &str, gong_char: &str) -> &'static str {
    match weakness(beast) {
        Some((_, harm)) if harm == gong_char => "害",
        _ => "",
    }
}

// ---------------------------------------------------------------------------
// GuxuJudge（kinwuzhao.py:152-202）
// ---------------------------------------------------------------------------

/// kinwuzhao.py:181-185 `ZHI2GUA`。
pub fn zhi2gua(zhi: &str) -> Result<&'static str, String> {
    Ok(match zhi {
        "子" => "坎",
        "寅" | "卯" => "震",
        "辰" | "巳" => "巽",
        "午" => "離",
        "申" | "酉" => "兌",
        "戌" | "亥" => "乾",
        "丑" | "未" => "中",
        _ => return Err(format!("bad zhi {zhi}")),
    })
}

/// kinwuzhao.py:160-172 `GUXU_DATA`：六旬（按 `jiazi()[0::10]` 顺序）→ 陰陽 → 孤/虛 地支。
const GUXU_DATA: [((&str, &str), (&str, &str)); 6] = [
    // 陽: (孤, 虛) / 陰: (孤, 虛)
    (("戌", "辰"), ("亥", "巳")),
    (("申", "寅"), ("酉", "卯")),
    (("午", "子"), ("未", "丑")),
    (("辰", "戌"), ("巳", "亥")),
    (("寅", "申"), ("卯", "酉")),
    (("子", "午"), ("丑", "未")),
];

/// kinwuzhao.py:174-178 `YIN_YANG`（天干 → 陰陽）。
fn gan_yin_yang(gan: &str) -> Option<&'static str> {
    match gan {
        "甲" | "丙" | "戊" | "庚" | "壬" => Some("陽"),
        "乙" | "丁" | "己" | "辛" | "癸" => Some("陰"),
        _ => None,
    }
}

/// kinwuzhao.py:187-202 `judge(gz)`：返回 (孤宮, 虛宮)。
///
/// 旧实现用 `multi_key_dict_get(GUXU_DATA, gz)`：`gz` 是「干+支」两字，
/// 而键是六旬的 10 个干支元组 ⇒ 命中该干支所属的旬，得到旬序。
pub fn judge_guxu(gz: &str) -> Result<(String, String), String> {
    let chars: Vec<char> = gz.chars().collect();
    if chars.len() != 2 {
        return Err(format!("bad ganzhi {gz}"));
    }
    let gan: String = chars[0].to_string();
    // 旬序：以 jiazi()[0::10] 各旬首为键，找到包含 gz 的旬。
    let jiashun = config::liujiashun();
    let mut idx: Option<usize> = None;
    for (i, (members, _head)) in jiashun.iter().enumerate() {
        if members.iter().any(|m| *m == gz) {
            idx = Some(i);
            break;
        }
    }
    let idx = idx.ok_or_else(|| format!("gz {gz} 不在六十甲子"))?;
    let yy = gan_yin_yang(&gan).ok_or_else(|| format!("bad gan {gan}"))?;
    let pair = GUXU_DATA[idx];
    let (gu_zhi, xu_zhi) = if yy == "陽" { pair.0 } else { pair.1 };
    Ok((zhi2gua(gu_zhi)?.to_string(), zhi2gua(xu_zhi)?.to_string()))
}

// ---------------------------------------------------------------------------
// WuzhaoCalculator（kinwuzhao.py:209-315）
// ---------------------------------------------------------------------------

/// kinwuzhao.py:221 `BASE_STICKS`（P.2859：「凡筮用三十六莖」）。
pub const BASE_STICKS: i64 = 36;

/// kinwuzhao.py:223-227 `_mod5_nonzero`（「盡則為五」）。
pub fn mod5_nonzero(n: i64) -> i64 {
    let r = n.rem_euclid(5);
    if r != 0 {
        r
    } else {
        5
    }
}

/// kinwuzhao.py:229-243 `random_split`：`random.randint(1, total-1)`。
/// **保真复刻**：金标 32 例全走 `gangzhi_paipan`（干支数值法），不走随机折竹，
/// 故此函数仅为接口完整性保留；调用它必须显式传入 rng。
pub fn random_split(total: i64, rng: &mut impl FnMut(i64, i64) -> i64) -> i64 {
    if total <= 1 {
        return 1;
    }
    rng(1, total - 1)
}

/// kinwuzhao.py:245-295 `tang_shi_divination`（唐代正法 36 算子六次揲筮）。
/// 宋代折竹的日、时、分盘也沿用这套取策边界。
pub fn tang_shi_divination(
    manual_splits: Option<&[i64]>,
    rng: &mut impl FnMut(i64, i64) -> i64,
) -> Vec<i64> {
    let mut remain = BASE_STICKS;
    let mut results: Vec<i64> = Vec::new();
    for i in 0..6 {
        let left = match manual_splits {
            Some(splits) if i < splits.len() => splits[i].clamp(1, (remain - 1).max(1)),
            _ => random_split(remain, rng),
        };
        results.push(mod5_nonzero(left));
        remain -= left;
        if remain <= 0 {
            let need = 6 - results.len();
            results.extend(std::iter::repeat(5).take(need));
            break;
        }
    }
    results
}

/// kinwuzhao.py:297-315 `gangzhi_calculation`：
/// `sum(jz2num.get(i, i) for i in parts)` 后取模 5（干支串查 60 甲子序，整数原样相加）。
pub fn gangzhi_calculation(parts: &[PartVal]) -> i64 {
    let mut total = 0i64;
    for p in parts {
        total += match p {
            PartVal::Gz(s) => (config::new_list_index(s).map(|i| i as i64 + 1))
                .unwrap_or_else(|| {
                    // `jz2num.get(i, i)`：查不到时回退为原值本身；字符串原值在 Python 里
                    // 会触发 TypeError，旧核心不会走到（调用方保证都是干支串）。
                    panic!("非六十甲子干支 {s}")
                }),
            PartVal::Num(n) => *n,
        };
    }
    mod5_nonzero(total)
}

/// `gangzhi_calculation` 的入参元素：干支串或整数。
#[derive(Clone, Debug)]
pub enum PartVal {
    Gz(String),
    Num(i64),
}

// ---------------------------------------------------------------------------
// InterpretationEngine（kinwuzhao.py:322-484）
// ---------------------------------------------------------------------------

/// kinwuzhao.py:330-337 `POSITIONS`。
pub const POSITIONS: [(&str, &str); 6] = [
    ("巽宮", "兆"),
    ("震宮", "木鄉"),
    ("離宮", "火鄉"),
    ("中宮", "土鄉"),
    ("兌宮", "金鄉"),
    ("坎宮", "水鄉"),
];

/// kinwuzhao.py:339-344 `GONG_TO_LABEL`。
pub fn gong_to_label(gong: &str) -> &'static str {
    match gong {
        "巽宮" => "兆",
        "震宮" => "木鄉",
        "離宮" => "火鄉",
        "中宮" => "土鄉",
        "兌宮" => "金鄉",
        "坎宮" => "水鄉",
        _ => "",
    }
}

/// kinwuzhao.py:346-352 `GENERAL_MAP`：地支 → 將軍起始支（12 项，周期 4）。
pub fn general_map(zhi: &str) -> Result<&'static str, String> {
    Ok(match zhi {
        "子" | "辰" | "申" => "子",
        "丑" | "巳" | "酉" => "酉",
        "寅" | "午" | "戌" => "午",
        "卯" | "未" | "亥" => "卯",
        _ => return Err(format!("bad zhi {zhi}")),
    })
}

/// kinwuzhao.py:355-360 `TWENTY_FOUR_SOLAR_TERMS`（立春起，繁体）。
pub const TWENTY_FOUR_SOLAR_TERMS: [&str; 24] = [
    "立春", "雨水", "驚蟄", "春分", "清明", "穀雨", "立夏", "小滿", "芒種", "夏至", "小暑", "大暑",
    "立秋", "處暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至", "小寒", "大寒",
];

/// kinwuzhao.py:362-368 `SOLAR_TERMS_BY_SEASON`：节气 → {關, 籥} 地支。
pub fn lock_key_zhi(jq: &str) -> Result<(&'static str, &'static str), String> {
    let idx = TWENTY_FOUR_SOLAR_TERMS
        .iter()
        .position(|x| *x == jq)
        .ok_or_else(|| format!("未知節氣 {jq}"))?;
    Ok(match idx / 6 {
        0 => ("丑", "巳"),
        1 => ("辰", "申"),
        2 => ("未", "亥"),
        _ => ("戌", "寅"),
    })
}

/// kinwuzhao.py:371-382 `_WANGXIANG` / `_TRIGRAMS` / `_JIEQI_GROUPS`。
const WANGXIANG: [&str; 8] = ["王", "相", "胎", "沒", "死", "囚", "廢", "休"];
const TRIGRAMS: [&str; 8] = ["艮", "震", "巽", "離", "坤", "兌", "乾", "坎"];

/// kinwuzhao.py:395-400 `get_wangxiang(jq, gong_char)`。
/// 每组 3 个节气取同一张「旋转八卦 → 王相胎沒死囚廢休」表；
/// `gong_char.replace("中", "坤")` 后查表。
pub fn get_wangxiang(jq: &str, gong_char: &str) -> Result<&'static str, String> {
    let idx = TWENTY_FOUR_SOLAR_TERMS
        .iter()
        .position(|x| *x == jq)
        .ok_or_else(|| format!("未知節氣 {jq}"))?;
    let group = idx / 3; // 0..8：立春雨水驚蟄 = 0 …
    let lookup = if gong_char == "中" { "坤" } else { gong_char };
    // dict(zip(_rotate(_TRIGRAMS, group), _WANGXIANG))
    for (i, w) in WANGXIANG.iter().enumerate() {
        let tri = TRIGRAMS[(group + i) % 8];
        if tri == lookup {
            return Ok(w);
        }
    }
    Ok("")
}

// ---------------------------------------------------------------------------
// 六壬地盘/天盘偏移（kinliuren.py:174-213，只取最小必要部分）
// ---------------------------------------------------------------------------

/// `kinliuren.py:174-185` `moon_general_dict`：节气 → 月将地支。
fn moon_general(jq: &str) -> Result<&'static str, String> {
    Ok(match jq {
        "雨水" | "驚蟄" => "亥",
        "春分" | "清明" => "戌",
        "穀雨" | "立夏" => "酉",
        "小滿" | "芒種" => "申",
        "夏至" | "小暑" => "未",
        "大暑" | "立秋" => "午",
        "處暑" | "白露" => "巳",
        "秋分" | "寒露" => "辰",
        "霜降" | "立冬" => "卯",
        "小雪" | "大雪" => "寅",
        "冬至" | "小寒" => "丑",
        "大寒" | "立春" => "子",
        _ => return Err(format!("未知節氣 {jq}")),
    })
}

/// `kinliuren.py:205-213 sky_n_earth_list()` 的逆查等价：
/// `dict(zip(new_zhi_list(时支), new_zhi_list(月将)))` 的 `inverse[b]`
/// = 地盤支 `Zhi[(idx(时支) + idx(b) - idx(月将)) mod 12]`。
fn sky2earth_inverse(earth_zhi: &str, jq: &str, b: &str) -> Result<&'static str, String> {
    let h = config::zhi_index(earth_zhi).ok_or_else(|| format!("bad zhi {earth_zhi}"))?;
    let mg = moon_general(jq)?;
    let m = config::zhi_index(mg).ok_or_else(|| format!("bad zhi {mg}"))?;
    let t = config::zhi_index(b).ok_or_else(|| format!("bad zhi {b}"))?;
    let idx = (h as i64 + t as i64 - m as i64).rem_euclid(12) as usize;
    Ok(config::DI_ZHI[idx])
}

/// kinwuzhao.py:402-423 `compute_lock_key_general(jq, cm, gz1, gz2)` → (關宮, 籥宮, 將軍宮)。
///
/// `cm`（農曆月）在六壬天地盘里不参与（`kinliuren` 只用 `jieqi` 与两柱干支），
/// 保留参数以对齐旧核心签名。
pub fn compute_lock_key_general(
    jq: &str,
    _cm: &str,
    _gz1: &str,
    gz2: &str,
) -> Result<(String, String, String), String> {
    let earth_zhi = gz2
        .chars()
        .nth(1)
        .ok_or_else(|| format!("bad ganzhi {gz2}"))?
        .to_string();
    let (lock_zhi, key_zhi) = lock_key_zhi(jq)?;
    let lock = zhi2gua(sky2earth_inverse(&earth_zhi, jq, lock_zhi)?)?.to_string();
    let key = zhi2gua(sky2earth_inverse(&earth_zhi, jq, key_zhi)?)?.to_string();
    let gen_zhi = general_map(&earth_zhi)?;
    let general = zhi2gua(sky2earth_inverse(&earth_zhi, jq, gen_zhi)?)?.to_string();
    Ok((lock, key, general))
}

// ---------------------------------------------------------------------------
// build_position_result（kinwuzhao.py:425-484）
// ---------------------------------------------------------------------------

/// 单宫结果（另附 `宮位` 的原始宫名，便于 srv 层组装 `key/label`）。
#[derive(Clone, Debug)]
pub struct Position {
    pub gong: String,
    pub label: String,
    pub raw: Map<String, Value>,
}

/// kinwuzhao.py:425-484 `build_position_result(...)`。
///
/// 键序严格复刻旧 dict：宮位,旺相,宮位1,數字,五行,六獸,六獸死,六獸害,六親,孤,虛,關,籥,將軍。
#[allow(clippy::too_many_arguments)]
pub fn build_position_result(
    gong: &str,
    label: &str,
    zhao_num: i64,
    beast: &str,
    my_element: &str,
    idx: usize,
    jq: &str,
    lock: &str,
    key: &str,
    general_gong: &str,
    gu: &str,
    xu: &str,
) -> Result<Position, String> {
    let gong_char: String = gong.chars().take(1).collect();
    let zhao_element = element_for(zhao_num);
    let rel = if idx == 0 {
        String::new()
    } else {
        relation(my_element, &zhao_element)
    };
    let mut m = Map::new();
    m.insert("宮位".into(), json!(gong_to_label(gong)));
    m.insert("旺相".into(), json!(get_wangxiang(jq, &gong_char)?));
    m.insert("宮位1".into(), json!(gong_char));
    m.insert("數字".into(), json!(zhao_num));
    m.insert("五行".into(), json!(zhao_element));
    m.insert("六獸".into(), json!(beast));
    m.insert("六獸死".into(), json!(check_death(beast, &gong_char)));
    m.insert("六獸害".into(), json!(check_harm(beast, &gong_char)));
    m.insert("六親".into(), json!(rel));
    m.insert("孤".into(), json!(if gu == gong_char { "孤" } else { "" }));
    m.insert("虛".into(), json!(if xu == gong_char { "虛" } else { "" }));
    m.insert("關".into(), json!(if lock == gong_char { "關" } else { "" }));
    m.insert("籥".into(), json!(if key == gong_char { "籥" } else { "" }));
    m.insert(
        "將軍".into(),
        json!(if general_gong == gong_char { "將軍" } else { "" }),
    );
    Ok(Position {
        gong: gong.to_string(),
        label: label.to_string(),
        raw: m,
    })
}

// ---------------------------------------------------------------------------
// gangzhi_paipan（kinwuzhao.py:303-369）—— 金标唯一路径
// ---------------------------------------------------------------------------

/// kinwuzhao.py:303-369 `gangzhi_paipan(gz_list, num, jq, cm)`：干支数值法排盘。
///
/// **保真复刻（旧核心人为缺陷）**：
/// - 六獸按**分柱天干** `mi[0]` 起（`kinwuzhao.py:328`），不是日干；
/// - 关籥将军用「上柱=時柱、下柱=分柱」（`kinwuzhao.py:330-332`），不是月/日；
/// - 孤虚用分柱 `judge(mi)`（`kinwuzhao.py:333`）。
/// 返回 `Result<Vec<Position>, String>`；`Err` 对应旧核心的 `{"錯誤": ...}` 短路。
pub fn gangzhi_paipan(
    gz_list: &[String],
    num: i64,
    jq: &str,
    cm: &str,
) -> Result<Vec<Position>, String> {
    if gz_list.len() < 4 {
        return Err("干支資料不足".into());
    }
    let (y, m, d, h, mi) = (
        gz_list[0].clone(),
        gz_list[1].clone(),
        gz_list[2].clone(),
        gz_list[3].clone(),
        gz_list[4].clone(),
    );
    let mi_gan: String = mi.chars().take(1).collect();
    if day_gan_to_beast(&mi_gan).is_none() {
        return Err("日干不正確，請輸入：甲乙丙丁戊己庚辛壬癸".into());
    }
    let beast_seq = arrange_beasts(&mi_gan)?;
    let (lock, key, general_gong) = compute_lock_key_general(jq, cm, &h, &mi)?;
    let (gu, xu) = judge_guxu(&mi)?;

    let parts: Vec<Vec<PartVal>> = vec![
        vec![
            PartVal::Gz(y.clone()),
            PartVal::Gz(m.clone()),
            PartVal::Gz(d.clone()),
            PartVal::Gz(h.clone()),
            PartVal::Gz(mi.clone()),
            PartVal::Num(num),
        ],
        vec![
            PartVal::Gz(m.clone()),
            PartVal::Gz(d.clone()),
            PartVal::Gz(h.clone()),
            PartVal::Gz(mi.clone()),
            PartVal::Num(num),
        ],
        vec![
            PartVal::Gz(d.clone()),
            PartVal::Gz(h.clone()),
            PartVal::Gz(mi.clone()),
            PartVal::Num(num),
        ],
        vec![
            PartVal::Gz(h.clone()),
            PartVal::Gz(mi.clone()),
            PartVal::Num(num),
        ],
        vec![PartVal::Gz(mi.clone()), PartVal::Num(num)],
        vec![PartVal::Num(num)],
    ];

    let mut out = Vec::new();
    let mut my_element = String::new();
    for (idx, (gong, label)) in POSITIONS.iter().enumerate() {
        let zhao_num = gangzhi_calculation(&parts[idx]);
        let zhao_element = element_for(zhao_num);
        if idx == 0 {
            my_element = zhao_element.clone();
        }
        out.push(build_position_result(
            gong,
            label,
            zhao_num,
            beast_seq[idx],
            &my_element,
            idx,
            jq,
            &lock,
            &key,
            &general_gong,
            &gu,
            &xu,
        )?);
    }
    Ok(out)
}
