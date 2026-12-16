//! flatlib 必然尊贵表 + `essential.getInfo/score/isPeregrine` 的逐字移植。
//!
//! provenance（源码逐条对照）：
//! - `flatlib-ctrad2/flatlib/dignities/tables.py`：`SIGN_LIST` / `CHALDEAN_FACES` /
//!   `EGYPTIAN_TERMS` / `TETRABIBLOS_TERMS` / `LILLY_TERMS` / `ESSENTIAL_DIGNITIES` 原样转录
//!   （后两张表由 `rust/xuanyu-western/resources/western-essential-original-tables.json` 取证）。
//! - `flatlib/dignities/essential.py`：`getInfo` 九键、`SCORES`、`score`、`isPeregrine`；
//!   `TABLE` / `TERMS` / `FACES` / `SCORES` 四个模块级全局就是请求级开关（push/pop 换符号）。
//! - `astrostudy/perchart.py:445-473 push_request_terms`、`:530-545 push_request_trip`、
//!   `:569-596 push_request_exalt_variants`、`:660-670 push_request_scores`、
//!   `:1837-1870 setupPlanets`（迦勒底界/水象变体的夜盘换表）—— 本文件用 [`DignityContext`]
//!   把这一整串「请求级临界区」表达成值，不再靠进程级全局。
//!
//! **不变量**：`ruleHouses`/`exaltHouse`/`house.ruler`/`house.exalt` 在参考侧读的是
//! `tables.ESSENTIAL_DIGNITIES`（模块静态表，`perchart.py:2004-2021`），**不受**上述任何
//! push 影响 ⇒ 那几处必须继续用 [`get_info`]（默认口径），不能改成 context。

/// `tables.SIGN_LIST`（顺序即宫序，索引用于整宫制与 `governSign` 位移）。
pub const SIGN_LIST: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
    "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
pub const SEVEN_PLANETS: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];

/// 一座的界表（五段 `[星, 起度, 止度)`）。
pub type TermsRow = [(&'static str, f64, f64); 5];
/// 十二座界表。
pub type TermsTable = [TermsRow; 12];

/// `tables.CHALDEAN_FACES`（默认面主表，`essential.FACES = tables.CHALDEAN_FACES`）。
/// 参考侧没有任何 push_request_* 换 FACES ⇒ 面主表恒为这一张。
const CHALDEAN_FACES: [[&str; 3]; 12] = [
    ["Mars", "Sun", "Venus"],
    ["Mercury", "Moon", "Saturn"],
    ["Jupiter", "Mars", "Sun"],
    ["Venus", "Mercury", "Moon"],
    ["Saturn", "Jupiter", "Mars"],
    ["Sun", "Venus", "Mercury"],
    ["Moon", "Saturn", "Jupiter"],
    ["Mars", "Sun", "Venus"],
    ["Mercury", "Moon", "Saturn"],
    ["Jupiter", "Mars", "Sun"],
    ["Venus", "Mercury", "Moon"],
    ["Saturn", "Jupiter", "Mars"],
];

/// `tables.EGYPTIAN_TERMS`（界系 0 = 默认）。
const EGYPTIAN_TERMS: TermsTable = [
    [("Jupiter", 0.0, 6.0), ("Venus", 6.0, 12.0), ("Mercury", 12.0, 20.0), ("Mars", 20.0, 25.0), ("Saturn", 25.0, 30.0)],
    [("Venus", 0.0, 8.0), ("Mercury", 8.0, 14.0), ("Jupiter", 14.0, 22.0), ("Saturn", 22.0, 27.0), ("Mars", 27.0, 30.0)],
    [("Mercury", 0.0, 6.0), ("Jupiter", 6.0, 12.0), ("Venus", 12.0, 17.0), ("Mars", 17.0, 24.0), ("Saturn", 24.0, 30.0)],
    [("Mars", 0.0, 7.0), ("Venus", 7.0, 13.0), ("Mercury", 13.0, 19.0), ("Jupiter", 19.0, 26.0), ("Saturn", 26.0, 30.0)],
    [("Jupiter", 0.0, 6.0), ("Venus", 6.0, 11.0), ("Saturn", 11.0, 18.0), ("Mercury", 18.0, 24.0), ("Mars", 24.0, 30.0)],
    [("Mercury", 0.0, 7.0), ("Venus", 7.0, 17.0), ("Jupiter", 17.0, 21.0), ("Mars", 21.0, 28.0), ("Saturn", 28.0, 30.0)],
    [("Saturn", 0.0, 6.0), ("Mercury", 6.0, 14.0), ("Jupiter", 14.0, 21.0), ("Venus", 21.0, 28.0), ("Mars", 28.0, 30.0)],
    [("Mars", 0.0, 7.0), ("Venus", 7.0, 11.0), ("Mercury", 11.0, 19.0), ("Jupiter", 19.0, 24.0), ("Saturn", 24.0, 30.0)],
    [("Jupiter", 0.0, 12.0), ("Venus", 12.0, 17.0), ("Mercury", 17.0, 21.0), ("Saturn", 21.0, 26.0), ("Mars", 26.0, 30.0)],
    [("Mercury", 0.0, 7.0), ("Jupiter", 7.0, 14.0), ("Venus", 14.0, 22.0), ("Saturn", 22.0, 26.0), ("Mars", 26.0, 30.0)],
    [("Mercury", 0.0, 7.0), ("Venus", 7.0, 13.0), ("Jupiter", 13.0, 20.0), ("Mars", 20.0, 25.0), ("Saturn", 25.0, 30.0)],
    [("Venus", 0.0, 12.0), ("Jupiter", 12.0, 16.0), ("Mercury", 16.0, 19.0), ("Mars", 19.0, 28.0), ("Saturn", 28.0, 30.0)],
];

/// `tables.TETRABIBLOS_TERMS`（界系 1）。
const TETRABIBLOS_TERMS: TermsTable = [
    [("Jupiter", 0.0, 6.0), ("Venus", 6.0, 14.0), ("Mercury", 14.0, 21.0), ("Mars", 21.0, 26.0), ("Saturn", 26.0, 30.0)],
    [("Venus", 0.0, 8.0), ("Mercury", 8.0, 15.0), ("Jupiter", 15.0, 22.0), ("Saturn", 22.0, 24.0), ("Mars", 24.0, 30.0)],
    [("Mercury", 0.0, 7.0), ("Jupiter", 7.0, 13.0), ("Venus", 13.0, 20.0), ("Mars", 20.0, 26.0), ("Saturn", 26.0, 30.0)],
    [("Mars", 0.0, 6.0), ("Jupiter", 6.0, 13.0), ("Mercury", 13.0, 20.0), ("Venus", 20.0, 27.0), ("Saturn", 27.0, 30.0)],
    [("Jupiter", 0.0, 6.0), ("Mercury", 6.0, 13.0), ("Saturn", 13.0, 19.0), ("Venus", 19.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Mercury", 0.0, 7.0), ("Venus", 7.0, 13.0), ("Jupiter", 13.0, 18.0), ("Saturn", 18.0, 24.0), ("Mars", 24.0, 30.0)],
    [("Saturn", 0.0, 6.0), ("Venus", 6.0, 11.0), ("Mercury", 11.0, 16.0), ("Jupiter", 16.0, 24.0), ("Mars", 24.0, 30.0)],
    [("Mars", 0.0, 6.0), ("Venus", 6.0, 13.0), ("Jupiter", 13.0, 21.0), ("Mercury", 21.0, 27.0), ("Saturn", 27.0, 30.0)],
    [("Jupiter", 0.0, 8.0), ("Venus", 8.0, 14.0), ("Mercury", 14.0, 19.0), ("Saturn", 19.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Venus", 0.0, 6.0), ("Mercury", 6.0, 12.0), ("Jupiter", 12.0, 19.0), ("Saturn", 19.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Saturn", 0.0, 6.0), ("Mercury", 6.0, 12.0), ("Venus", 12.0, 20.0), ("Jupiter", 20.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Venus", 0.0, 8.0), ("Jupiter", 8.0, 14.0), ("Mercury", 14.0, 20.0), ("Mars", 20.0, 25.0), ("Saturn", 25.0, 30.0)],
];

/// `tables.LILLY_TERMS`（界系 2）。
const LILLY_TERMS: TermsTable = [
    [("Jupiter", 0.0, 6.0), ("Venus", 6.0, 14.0), ("Mercury", 14.0, 21.0), ("Mars", 21.0, 26.0), ("Saturn", 26.0, 30.0)],
    [("Venus", 0.0, 8.0), ("Mercury", 8.0, 15.0), ("Jupiter", 15.0, 22.0), ("Saturn", 22.0, 26.0), ("Mars", 26.0, 30.0)],
    [("Mercury", 0.0, 7.0), ("Jupiter", 7.0, 14.0), ("Venus", 14.0, 21.0), ("Saturn", 21.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Mars", 0.0, 6.0), ("Jupiter", 6.0, 13.0), ("Mercury", 13.0, 20.0), ("Venus", 20.0, 27.0), ("Saturn", 27.0, 30.0)],
    [("Saturn", 0.0, 6.0), ("Mercury", 6.0, 13.0), ("Venus", 13.0, 19.0), ("Jupiter", 19.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Mercury", 0.0, 7.0), ("Venus", 7.0, 13.0), ("Jupiter", 13.0, 18.0), ("Saturn", 18.0, 24.0), ("Mars", 24.0, 30.0)],
    [("Saturn", 0.0, 6.0), ("Venus", 6.0, 11.0), ("Jupiter", 11.0, 19.0), ("Mercury", 19.0, 24.0), ("Mars", 24.0, 30.0)],
    [("Mars", 0.0, 6.0), ("Jupiter", 6.0, 14.0), ("Venus", 14.0, 21.0), ("Mercury", 21.0, 27.0), ("Saturn", 27.0, 30.0)],
    [("Jupiter", 0.0, 8.0), ("Venus", 8.0, 14.0), ("Mercury", 14.0, 19.0), ("Saturn", 19.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Venus", 0.0, 6.0), ("Mercury", 6.0, 12.0), ("Jupiter", 12.0, 19.0), ("Mars", 19.0, 25.0), ("Saturn", 25.0, 30.0)],
    [("Saturn", 0.0, 6.0), ("Mercury", 6.0, 12.0), ("Venus", 12.0, 20.0), ("Jupiter", 20.0, 25.0), ("Mars", 25.0, 30.0)],
    [("Venus", 0.0, 8.0), ("Jupiter", 8.0, 14.0), ("Mercury", 14.0, 20.0), ("Mars", 20.0, 25.0), ("Saturn", 25.0, 30.0)],
];

/// `perchart.py:352-353 _TETRABIBLOS_LEO_SATURN_FIRST['Leo']`（界系 1 + leoBoundFirst）。
const LEO_SATURN_FIRST: TermsRow = [
    ("Saturn", 0.0, 6.0), ("Mercury", 6.0, 13.0), ("Jupiter", 13.0, 19.0), ("Venus", 19.0, 25.0), ("Mars", 25.0, 30.0),
];
/// `perchart.py:357-358 _LILLY_GEMINI_EMENDED['Gemini']`（界系 2 + geminiBoundEmended）。
const GEMINI_EMENDED: TermsRow = [
    ("Mercury", 0.0, 7.0), ("Jupiter", 7.0, 14.0), ("Venus", 14.0, 21.0), ("Mars", 21.0, 25.0), ("Saturn", 25.0, 30.0),
];

/// `tables.ESSENTIAL_DIGNITIES`：每宫 (ruler, exalt星, exalt度, [昼,夜,参与]三分, exile, fall星, fall度)。
const ESSENTIAL_DIGNITIES: [(&str, &str, f64, [&str; 3], &str, &str, f64); 12] = [
    ("Mars", "Sun", 19.0, ["Sun", "Jupiter", "Saturn"], "Venus", "Saturn", 21.0),
    ("Venus", "Moon", 3.0, ["Venus", "Moon", "Mars"], "Mars", "", 0.0),
    ("Mercury", "", 0.0, ["Saturn", "Mercury", "Jupiter"], "Jupiter", "", 0.0),
    ("Moon", "Jupiter", 15.0, ["Venus", "Mars", "Moon"], "Saturn", "Mars", 28.0),
    ("Sun", "", 0.0, ["Sun", "Jupiter", "Saturn"], "Saturn", "", 0.0),
    ("Mercury", "Mercury", 15.0, ["Venus", "Moon", "Mars"], "Jupiter", "Venus", 27.0),
    ("Venus", "Saturn", 21.0, ["Saturn", "Mercury", "Jupiter"], "Mars", "Sun", 19.0),
    ("Mars", "", 0.0, ["Venus", "Mars", "Moon"], "Venus", "Moon", 3.0),
    ("Jupiter", "", 0.0, ["Sun", "Jupiter", "Saturn"], "Mercury", "", 0.0),
    ("Saturn", "Mars", 28.0, ["Venus", "Moon", "Mars"], "Moon", "Jupiter", 15.0),
    ("Saturn", "", 0.0, ["Saturn", "Mercury", "Jupiter"], "Sun", "", 0.0),
    ("Jupiter", "Venus", 27.0, ["Venus", "Mars", "Moon"], "Mercury", "Mercury", 15.0),
];

/// `perchart.py:491-494 _PTOL_TRIP`（托勒密二主：火/土/风各两主，水象昼夜有别）。
const PTOL_TRIP: [(&str, [&str; 2]); 4] = [
    ("Fire", ["Sun", "Jupiter"]),
    ("Earth", ["Venus", "Moon"]),
    ("Air", ["Saturn", "Mercury"]),
    ("Water", ["Mars", "Mars"]),
];

/// `perchart.py:369-374 _CHALDEAN_SIGN_ELEMENT`。
fn sign_element(sign: &str) -> &'static str {
    match sign {
        "Aries" | "Leo" | "Sagittarius" => "Fire",
        "Taurus" | "Virgo" | "Capricorn" => "Earth",
        "Gemini" | "Libra" | "Aquarius" => "Air",
        _ => "Water",
    }
}

/// `perchart.py:362-368 _CHALDEAN_WIDTHS` + `_CHALDEAN_DAY_ORDER`（迦勒底界，界系 3）。
const CHALDEAN_WIDTHS: [f64; 5] = [8.0, 7.0, 6.0, 5.0, 4.0];
fn chaldean_day_order(element: &str) -> [&'static str; 5] {
    match element {
        "Fire" => ["Jupiter", "Venus", "Saturn", "Mercury", "Mars"],
        "Earth" => ["Venus", "Saturn", "Mercury", "Mars", "Jupiter"],
        "Air" => ["Saturn", "Mercury", "Mars", "Jupiter", "Venus"],
        _ => ["Mercury", "Venus", "Saturn", "Mars", "Jupiter"],
    }
}

/// `perchart.py:376-390 _build_chaldean_terms`：夜盘土↔水（Saturn↔Mercury）位置互换。
fn build_chaldean_terms(night: bool) -> Vec<TermsRow> {
    SIGN_LIST
        .iter()
        .map(|sign| {
            let mut order = chaldean_day_order(sign_element(sign));
            if night {
                let si = order.iter().position(|s| *s == "Saturn").unwrap_or(0);
                let mi = order.iter().position(|s| *s == "Mercury").unwrap_or(0);
                order.swap(si, mi);
            }
            let mut row: TermsRow = [("", 0.0, 0.0); 5];
            let mut start = 0.0;
            for (i, lord) in order.iter().enumerate() {
                row[i] = (*lord, start, start + CHALDEAN_WIDTHS[i]);
                start += CHALDEAN_WIDTHS[i];
            }
            row
        })
        .collect()
}

/// `perchart.py:394-400 parse_terms_variant`：非法回落 0。
pub fn parse_terms_variant(value: Option<&serde_json::Value>) -> i64 {
    let parsed = match value {
        Some(serde_json::Value::Number(n)) => n.as_i64().or_else(|| n.as_f64().map(|f| f as i64)),
        Some(serde_json::Value::String(s)) => s.trim().parse::<i64>().ok(),
        _ => None,
    };
    match parsed {
        Some(tv) if (0..=4).contains(&tv) => tv,
        _ => 0,
    }
}

/// `perchart.py:583-584 _truthy`。
pub fn truthy(value: Option<&serde_json::Value>) -> bool {
    match value {
        Some(serde_json::Value::Bool(b)) => *b,
        Some(serde_json::Value::Number(n)) => n.as_f64().map(|f| f == 1.0).unwrap_or(false),
        Some(serde_json::Value::String(s)) => matches!(s.as_str(), "1" | "true" | "True"),
        _ => false,
    }
}

/// 界表来源（`essential.TERMS`）。
#[derive(Clone)]
pub enum TermsSet {
    /// 静态表（埃及/托勒密/莉莉）。
    Static(&'static TermsTable),
    /// 请求期生成（迦勒底推演表、自定义界表）。
    Owned(Vec<TermsRow>),
}

impl TermsSet {
    fn row(&self, idx: usize) -> &TermsRow {
        match self {
            TermsSet::Static(table) => &table[idx],
            TermsSet::Owned(rows) => &rows[idx],
        }
    }
}

/// 三分集变体（`essential.TABLE[sign]['trip']`）。
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum TripMode {
    /// 默认 Dorothean（`tables.ESSENTIAL_DIGNITIES`）。
    Dorothean,
    /// `push_request_trip('Ptolemaic')`。
    Ptolemaic,
    /// `PtolemaicWaterVariant` 昼盘（水象 = 火+金）。
    PtolemaicWaterDay,
    /// `PtolemaicWaterVariant` 夜盘（水象 = 火+月）。
    PtolemaicWaterNight,
}

/// 请求级「古典口径临界区」的值化表达（`push_classical_request` 的 terms/trip/exalt/scores 四族
/// + `setupPlanets` 的夜盘换表）。
///
/// 与 `astrostudy/perchart.py:762-802` 的七族一一对应；`houseCuspAdvance`/`lotsDocReverse`/
/// `orbSystem` 三族分别落在宫位、希腊点、相位模块，不在此处。
#[derive(Clone)]
pub struct DignityContext {
    terms: TermsSet,
    trip: TripMode,
    node_exalt: bool,
    debilities: bool,
}

impl Default for DignityContext {
    /// 默认口径 = Dorothean 三分 + 埃及界 + 交点旺关闭 + fall/exile 照常减分。
    fn default() -> Self {
        Self {
            terms: TermsSet::Static(&EGYPTIAN_TERMS),
            trip: TripMode::Dorothean,
            node_exalt: false,
            debilities: true,
        }
    }
}

/// `_buildCustomTermsTable`（`perchart.py:416-442`）：任何非法（缺座/界数≠5/星名未知/
/// 宽度非正/合计≠30）整表返回 None（调用方回落埃及界，绝不半表上盘）。
fn build_custom_terms(rows: Option<&serde_json::Value>) -> Option<Vec<TermsRow>> {
    let rows = rows?.as_array()?;
    if rows.len() != 12 {
        return None;
    }
    let mut out = Vec::with_capacity(12);
    for row in rows {
        let cells = row.as_array()?;
        if cells.len() != 5 {
            return None;
        }
        let mut acc = 0.0_f64;
        let mut built: TermsRow = [("", 0.0, 0.0); 5];
        for (i, cell) in cells.iter().enumerate() {
            let pair = cell.as_array()?;
            if pair.len() != 2 {
                return None;
            }
            let star = match pair[0].as_str()?.trim().to_ascii_lowercase().as_str() {
                "sun" => "Sun",
                "moon" => "Moon",
                "mercury" => "Mercury",
                "venus" => "Venus",
                "mars" => "Mars",
                "jupiter" => "Jupiter",
                "saturn" => "Saturn",
                _ => return None,
            };
            let width = pair[1].as_f64()?;
            if !width.is_finite() || width <= 0.0 {
                return None;
            }
            built[i] = (star, acc, acc + width);
            acc += width;
        }
        if (acc - 30.0).abs() > 1e-9 {
            return None;
        }
        out.push(built);
    }
    Some(out)
}

impl DignityContext {
    /// 从请求构建（`push_request_terms` → `push_request_trip` → `push_request_exalt_variants`
    /// → `push_request_scores` → `setupPlanets` 夜盘换表，顺序与参考一致）。
    pub fn from_params(params: &serde_json::Value, is_diurnal: bool) -> Self {
        let tv = parse_terms_variant(params.get("termsVariant"));
        let mut custom_night: Option<Vec<TermsRow>> = None;
        let terms = if tv == 4 {
            match build_custom_terms(params.get("customTermsDay")) {
                Some(row) => {
                    if params.get("customTermsNight").is_some() {
                        custom_night = build_custom_terms(params.get("customTermsNight"));
                    }
                    TermsSet::Owned(row)
                }
                // 非法整表回落埃及（前端编辑器禁存非法 = 双保险）。
                None => TermsSet::Static(&EGYPTIAN_TERMS),
            }
        } else if tv == 3 {
            // 迦勒底界：昼表起手，夜盘换夜表（`setupPlanets`）。
            TermsSet::Owned(if is_diurnal { build_chaldean_terms(false) } else { build_chaldean_terms(true) })
        } else if tv == 1 && truthy(params.get("leoBoundFirst")) {
            let mut table = TETRABIBLOS_TERMS;
            table[4] = LEO_SATURN_FIRST;
            TermsSet::Owned(table.to_vec())
        } else if tv == 2 && truthy(params.get("geminiBoundEmended")) {
            let mut table = LILLY_TERMS;
            table[2] = GEMINI_EMENDED;
            TermsSet::Owned(table.to_vec())
        } else {
            TermsSet::Static(match tv {
                1 => &TETRABIBLOS_TERMS,
                2 => &LILLY_TERMS,
                _ => &EGYPTIAN_TERMS,
            })
        };
        // 夜盘且自带夜表（自定义界系）→ 换夜表；否则沿用上表。
        let terms = if tv == 4 && !is_diurnal {
            match custom_night {
                Some(row) => TermsSet::Owned(row),
                None => terms,
            }
        } else {
            terms
        };
        let trip = match params.get("triplicity").and_then(|v| v.as_str()).unwrap_or("Dorothean") {
            "Ptolemaic" => TripMode::Ptolemaic,
            "PtolemaicWaterVariant" => {
                if is_diurnal {
                    TripMode::PtolemaicWaterDay
                } else {
                    TripMode::PtolemaicWaterNight
                }
            }
            _ => TripMode::Dorothean,
        };
        // `push_request_scores`：dignityDebilities 只在显式 "0"/"false"/"False" 时关闭减分。
        let debilities = match params.get("dignityDebilities") {
            Some(serde_json::Value::String(s)) => !matches!(s.as_str(), "0" | "false" | "False"),
            Some(serde_json::Value::Number(n)) => n.as_f64().map(|f| f != 0.0).unwrap_or(true),
            Some(serde_json::Value::Bool(b)) => *b,
            _ => true,
        };
        // 【参考侧时序缺陷，必须复刻】`push_classical_request` 先 push trip（`:774`）再 push
        // exalt 异文（`:777`），但 `PerChart.__init__` → `setupPlanets` 会在构造期执行
        // `elif _PUSH_TRIP_DAY_ACTIVE is not None: essential.TABLE = _PUSH_TRIP_DAY_ACTIVE`
        // （`perchart.py:1867-1868`，为「昼盘复位」而设）—— 那张表是 `_PTOLEMAIC_DIGNITIES`
        // 的深拷贝，**不含**交点旺位异文 ⇒ 只要 trip 被 push 过，nodeExaltation 就被静默抹掉。
        // 实测（固定核心 Python，all-39 参数）：push 后 Sagittarius.exalt = [South Node,3]，
        // 构造 PerChart 后回到 [None,0]；金标 Venus Sagittarius 的 exalt/fall 也确为 null。
        // ⇒ node_exalt 只在 trip 未 push（Dorothean 默认）时生效。
        let node_exalt = truthy(params.get("nodeExaltation"))
            && matches!(trip, TripMode::Dorothean);
        Self {
            terms,
            trip,
            node_exalt,
            debilities,
        }
    }

    fn sign_trip(&self, sign: &str) -> [Option<&'static str>; 3] {
        let idx = match sign_index(sign) {
            Some(i) => i,
            None => return [None, None, None],
        };
        match self.trip {
            TripMode::Dorothean => {
                let trip = ESSENTIAL_DIGNITIES[idx].3;
                [Some(trip[0]), Some(trip[1]), opt(trip[2])]
            }
            TripMode::Ptolemaic => {
                let element = sign_element(sign);
                let pair = PTOL_TRIP
                    .iter()
                    .find(|(name, _)| *name == element)
                    .map(|(_, pair)| *pair)
                    .unwrap_or(["", ""]);
                // `_PTOL_TRIP` 的第三位是 Python 空串（不是 None）⇒ `partTrip` 输出空字符串。
                // 金标 all-39 的 Jupiter/Saturn/Moon 都是 `partTrip: ""`，给 None 会变 null。
                [Some(pair[0]), Some(pair[1]), Some("")]
            }
            TripMode::PtolemaicWaterDay | TripMode::PtolemaicWaterNight => {
                if sign_element(sign) != "Water" {
                    let pair = PTOL_TRIP
                        .iter()
                        .find(|(name, _)| *name != "Water" && *name == sign_element(sign))
                        .map(|(_, pair)| *pair)
                        .unwrap_or(["", ""]);
                    return [Some(pair[0]), Some(pair[1]), Some("")];
                }
                // 水象：昼 火+金 / 夜 火+月（`perchart.py:514-515`）。
                let second = if self.trip == TripMode::PtolemaicWaterDay { "Venus" } else { "Moon" };
                [Some("Mars"), Some(second), Some("")]
            }
        }
    }

    fn term_of(&self, sign: &str, lon: f64) -> Option<&'static str> {
        let idx = sign_index(sign)?;
        for (lord, start, end) in self.terms.row(idx) {
            if *start <= lon && lon < *end {
                return Some(lord);
            }
        }
        None
    }

    /// `essential.getInfo(sign, lon)` 的逐键同序输出（键名/顺序与 Python dict 插入序一致）。
    pub fn get_info(&self, sign: &str, lon: f64) -> Vec<(&'static str, Option<&'static str>)> {
        let idx = match sign_index(sign) {
            Some(i) => i,
            None => return Vec::new(),
        };
        let (ruler, exalt, _exalt_deg, _trip, exile, fall, _fall_deg) = ESSENTIAL_DIGNITIES[idx];
        let (mut exalt, mut fall) = (opt(exalt), opt(fall));
        // `push_request_exalt_variants`：交点旺位异文（双子 北交旺 / 射手 南交旺，对宫互落）。
        if self.node_exalt {
            match sign {
                "Gemini" => {
                    exalt = Some("North Node");
                    fall = Some("South Node");
                }
                "Sagittarius" => {
                    exalt = Some("South Node");
                    fall = Some("North Node");
                }
                _ => {}
            }
        }
        let trip = self.sign_trip(sign);
        vec![
            ("ruler", Some(ruler)),
            ("exalt", exalt),
            ("dayTrip", trip[0]),
            ("nightTrip", trip[1]),
            ("partTrip", trip[2]),
            ("term", self.term_of(sign, lon)),
            ("face", face_of(sign, lon)),
            ("exile", Some(exile)),
            ("fall", fall),
        ]
    }

    /// `essential.score(ID, sign, lon)`（`dignityDebilities=0` 时 fall/exile 计 0）。
    pub fn score(&self, id: &str, sign: &str, lon: f64) -> i32 {
        self.get_info(sign, lon)
            .into_iter()
            .filter(|(_, owner)| *owner == Some(id))
            .map(|(dign, _)| {
                if !self.debilities && (dign == "fall" || dign == "exile") {
                    0
                } else {
                    score_of(dign)
                }
            })
            .sum()
    }

    /// `essential.isPeregrine(ID, sign, lon)`：除 exile/fall 外无任何尊贵归属 → 游走。
    pub fn is_peregrine(&self, id: &str, sign: &str, lon: f64) -> bool {
        !self
            .get_info(sign, lon)
            .into_iter()
            .any(|(dign, owner)| dign != "exile" && dign != "fall" && owner == Some(id))
    }

    /// `perchart.py:2269 dynchart.inDignities(idA, idB)`：A 所在宫位/度数的必然尊贵中归属 B 的那些尊严名。
    pub fn in_dignities(&self, sign_a: &str, lon_a: f64, owner: &str) -> Vec<&'static str> {
        self.get_info(sign_a, lon_a)
            .into_iter()
            .filter(|(_, who)| *who == Some(owner))
            .map(|(dign, _)| dign)
            .collect()
    }
}

/// `essential.SCORES`。
fn score_of(dignity: &str) -> i32 {
    match dignity {
        "ruler" => 5,
        "exalt" => 4,
        "dayTrip" | "nightTrip" | "partTrip" => 3,
        "term" => 2,
        "face" => 1,
        "fall" => -4,
        "exile" => -5,
        _ => 0,
    }
}

pub(crate) fn sign_index(sign: &str) -> Option<usize> {
    SIGN_LIST.iter().position(|s| *s == sign)
}

fn opt(planet: &'static str) -> Option<&'static str> {
    // 表中的空串 = Python `None`（无旺/无落）。
    if planet.is_empty() {
        None
    } else {
        Some(planet)
    }
}

fn face_of(sign: &str, lon: f64) -> Option<&'static str> {
    let idx = sign_index(sign)?;
    let faces = &CHALDEAN_FACES[idx];
    Some(if lon < 10.0 {
        faces[0]
    } else if lon < 20.0 {
        faces[1]
    } else {
        faces[2]
    })
}

// ── 默认口径薄封装（`tables.ESSENTIAL_DIGNITIES` + 埃及界 + Dorothean）──
//
// `ruleHouses`/`exaltHouse`/`house.ruler` 在参考侧**只读**模块静态表，不受请求级 push 影响
// （`perchart.py:2004-2021`），所以那几处必须用下面这套默认封装，不能改成 `DignityContext`。

/// `essential.getInfo(sign, lon)`（默认口径）。
pub fn get_info(sign: &str, lon: f64) -> Vec<(&'static str, Option<&'static str>)> {
    DignityContext::default().get_info(sign, lon)
}

/// `essential.score(ID, sign, lon)`（默认口径）。
pub fn score(id: &str, sign: &str, lon: f64) -> i32 {
    DignityContext::default().score(id, sign, lon)
}

/// `essential.isPeregrine(ID, sign, lon)`（默认口径）。
pub fn is_peregrine(id: &str, sign: &str, lon: f64) -> bool {
    DignityContext::default().is_peregrine(id, sign, lon)
}

/// `perchart.py:2269 dynchart.inDignities`（默认口径）。
pub fn in_dignities(sign_a: &str, lon_a: f64, owner: &str) -> Vec<&'static str> {
    DignityContext::default().in_dignities(sign_a, lon_a, owner)
}

/// `astrostudy/perchart.py:2064-2085 PerChart.takePlanetDignity(planetId, dignities)`：
/// 该体在自身宫位/度数上拥有的尊严名，**顺序固定** ruler → exalt → dayTrip → nightTrip
/// → partTrip → term → face → fall → exile（供 `beneficiaryDignity` / `selfDignity` 复现）。
pub fn take_planet_dignity(planet_id: &str, info: &[(&'static str, Option<&'static str>)]) -> Vec<&'static str> {
    let mut res = Vec::new();
    for key in ["ruler", "exalt", "dayTrip", "nightTrip", "partTrip", "term", "face", "fall", "exile"] {
        if info
            .iter()
            .any(|(dign, owner)| *dign == key && *owner == Some(planet_id))
        {
            res.push(key);
        }
    }
    res
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn egyptian_terms_and_faces_match_flatlib() {
        // 白羊 0° → 埃及界 Jupiter（辉），面主 Mars；狮子 19° → Mercury 18-24 段
        let ctx = DignityContext::default();
        assert_eq!(ctx.term_of("Aries", 0.0), Some("Jupiter"));
        assert_eq!(ctx.term_of("Aries", 26.0), Some("Saturn"));
        assert_eq!(ctx.term_of("Leo", 19.0), Some("Mercury"));
        assert_eq!(face_of("Aries", 0.0), Some("Mars"));
        assert_eq!(face_of("Aries", 11.0), Some("Sun"));
        assert_eq!(face_of("Aries", 25.0), Some("Venus"));
    }

    #[test]
    fn essential_score_and_peregrine() {
        assert_eq!(score("Mars", "Aries", 0.0), 6);
        assert!(!is_peregrine("Mars", "Aries", 0.0));
        assert!(is_peregrine("Venus", "Aries", 0.0));
        assert_eq!(score("Venus", "Aries", 0.0), -5);
    }

    #[test]
    fn classical_context_matches_all_39_choices() {
        // pc-operations/actual-factory-all-39-backend-registry-choices 的六个真值
        // （termsVariant=1 + leoBoundFirst=1 + triplicity=Ptolemaic + dignityDebilities=0）。
        let params = json!({
            "termsVariant": 1,
            "leoBoundFirst": 1,
            "geminiBoundEmended": 1,
            "triplicity": "Ptolemaic",
            "dignityDebilities": 0,
            "nodeExaltation": 1
        });
        let ctx = DignityContext::from_params(&params, true);
        let info = ctx.get_info("Aries", 25.24065043216682);
        let pick = |key: &str| info.iter().find(|(k, _)| *k == key).and_then(|(_, v)| *v);
        assert_eq!(pick("term"), Some("Mars"));
        // `_PTOL_TRIP` 第三位是 Python 空串 ⇒ partTrip 是 "" 不是 null（金标同）。
        assert_eq!(pick("partTrip"), Some(""));
        assert_eq!(ctx.score("Jupiter", "Aries", 25.24065043216682), 3);
        let moon = ctx.get_info("Scorpio", 9.00642941634456);
        let mpick = |key: &str| moon.iter().find(|(k, _)| *k == key).and_then(|(_, v)| *v);
        assert_eq!(mpick("dayTrip"), Some("Mars"));
        assert_eq!(mpick("partTrip"), Some(""));
        // nodeExaltation 被 setupPlanets 的「昼盘复位」抹掉（trip 已 push）⇒ Venus 射手无旺无落。
        let venus = ctx.get_info("Sagittarius", 1.1922);
        let vpick = |key: &str| venus.iter().find(|(k, _)| *k == key).and_then(|(_, v)| *v);
        assert_eq!(vpick("exalt"), None);
        assert_eq!(vpick("fall"), None);
        // dignityDebilities=0 ⇒ fall(-4)/exile(-5) 不计分。
        assert_eq!(ctx.score("Moon", "Scorpio", 9.00642941634456), 0);
        // 界系 1 + leoBoundFirst：狮子 Saturn 0-6。
        assert_eq!(ctx.term_of("Leo", 3.0), Some("Saturn"));
    }

    #[test]
    fn default_context_keeps_legacy_values() {
        // 同参数但清空全部古典开关 → 必须与历史默认口径逐位一致（零回归护栏）。
        let ctx = DignityContext::from_params(&json!({}), true);
        assert_eq!(ctx.get_info("Aries", 25.24065043216682), get_info("Aries", 25.24065043216682));
        assert_eq!(ctx.score("Moon", "Scorpio", 9.0), score("Moon", "Scorpio", 9.0));
    }
}
