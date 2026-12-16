//! 地占（geomancy）契约层 —— 十六图盾牌盘 + 宫位盘 + 占星定局 + 解读技法。
//!
//! kind：`geomancy`（`/geomancy/reading`）
//!
//! ## 口径来源（算法对回参考源码行，禁按金标倒推）
//!
//! 全部移植自 Python 旧核心（`coreFingerprint = 90269b7e14cece…`）：
//!
//! - `astropy/websrv/webgeomancysrv.py:1-505`（`reading` 处理器 / `_fig_dict` /
//!   `_figure_catalog` / `_build_response` / `_QTYPES` / `_SIGN_ZH`）→ 本文件装配段
//! - `astropy/astrostudy/geomancy/chart.py:1-406`（`compute_reading` /
//!   `_pick` / 配置解析）→ `compute_reading`
//! - `astropy/astrostudy/geomancy/figures.py:1-132`（位代数 / `zodiac_of` /
//!   `active_elements`）→ `Geo::{points,reverse,inverse,converse,rotate,opposite,zodiac_of}`
//! - `astropy/astrostudy/geomancy/shield.py:1-85`（四女转置 / 四甥 / 二证 / 判官 /
//!   调和者）→ `Shield::{cast_from_mothers,from_numbers,cast}`
//! - `astropy/astrostudy/geomancy/house.py:1-218`（三式入宫 / 上升四式 /
//!   `house_signs` / 行星落宫）→ `house_chart` / `ascendant_from_source` / `house_signs`
//! - `astropy/astrostudy/geomancy/reading.py:1-717`（26 门技法，逐函数移植）
//! - `astropy/astrostudy/geomancy/correspondences.py:1-74`（`catalog` / 宫断语查询）
//! - `astropy/astrostudy/geomancy/numbers.py:1-72`（点数 / 行星序 / abjad 三系）
//! - `astropy/astrostudy/geomancy/ifa.py:1-144`（`odu_of` / `marks_of` 结构对照）
//! - `astropy/astrostudy/geomancy/vedic.py:1-56`（九曜 / Rāśi / Bhāva 叠加）
//! - `astropy/astrostudy/geomancy/traditions.py:1-23`（流派 Profile）
//! - `astropy/astrostudy/geomancy/random_source.py:1-35`（起卦随机源）
//!
//! 大表（`figures` 16 图全字段 / 逐图×问题含义 / 希腊·希伯来名 / 十二宫通义 /
//! 192 宫断语 / 9 流派 / Ifá 主形 / 九曜 / abjad / 模块级常量表）已机械提取到
//! `rust/xuanyu-engine/src/contract/data/geomancy/*.json`，生成脚本
//! `scripts/geomancy-tables/extract.py`（`include_str!` 加载，运行时不依赖 Python）。
//!
//! ## 保真复刻要点（金标是什么就复刻什么，勿"修正"）
//!
//! 1. **起卦随机源按 CPython `random.Random(seed)` 位级复刻**（MT19937 +
//!    `init_by_array`）：`cast_shield` 取 16 次 `randint(0,1)`，即
//!    `_randbelow(2)` → `getrandbits(2)`（每比特一次 32 位抽取，值 ≥2 则重抽）。
//!    新随机盘的 `tr1-` 记录依次读取原始随机位。
//! 2. `chart.py` 的 `astro_erection` 实参 `random.Random(rng.getrandbits(64))` 会在
//!    **起盘之后**多消耗一次 MT 抽取，但其结果只供 `fresh_points` 一式使用；
//!    缺省 `asc_source=h1_figure` 不读该 Random，故本实现直接不构造（输出无差）。
//! 3. `_fig_dict` 恒出 49 键（含 `keywordsEn` 空串、`keywordsZh` 取 `nature`、
//!    `numbers`/`number`/`odu` 三件套、`zodiacTriple` 三体系）。
//! 4. 缺省路径 `planet_placement` 为 `None`（`house_projection=sequential`），
//!    经 `_json_safe(... or {})` 后回传 **空对象 `{}`**，不是 null。
//! 5. `validity` 第 2 则：首母红色且两指示宫有精准相位时，code 改为
//!    `deceive_quesited`；缺省 `q=t=1` 故 `perfection = "occupation"`，
//!    首母为 `Rubeus` 时该条**必然**改判（复刻，非笔误）。
//! 6. `points_parity` 的 `houses12` 取样受结构所限恒为偶，故默认全盘十六图；
//!    本文件照旧保留 `degenerate` 与说明文案。
//! 7. 十二宫「图形入宫」缺省顺铺：宫 1-12 = 四母 + 四女 + 四甥。
use std::collections::HashMap;
use std::sync::OnceLock;

use xuanyu_core::cast_random::{CastRng, GEOMANCY_ENTROPY_BYTES};
use serde_json::{json, Map, Value};

use crate::{ContractError, Validated};

#[path = "geomancy_real.rs"]
mod real;
#[path = "geomancy_sikidy.rs"]
mod sikidy;
#[path = "geomancy_ifa.rs"]
mod ifa;

// ── 内嵌真值表（机械提取，勿手改：改口径请改 extract.py 后重跑）──────────────
macro_rules! data_table {
    ($name:ident, $path:literal) => {
        fn $name() -> &'static Value {
            static CACHE: OnceLock<Value> = OnceLock::new();
            CACHE.get_or_init(|| {
                serde_json::from_str(include_str!($path)).expect(concat!($path, " 解析失败"))
            })
        }
    };
}

data_table!(raw_figures, "../../data/geomancy/figures.json");
data_table!(raw_figure_meanings, "../../data/geomancy/figure_meanings.json");
data_table!(raw_names, "../../data/geomancy/names.json");
data_table!(raw_houses, "../../data/geomancy/houses.json");
data_table!(raw_house_readings, "../../data/geomancy/house_readings.json");
data_table!(raw_profiles, "../../data/geomancy/profiles.json");
data_table!(raw_hakata, "../../data/geomancy/hakata.json");
data_table!(raw_ifa_meji, "../../data/geomancy/ifa_meji.json");
data_table!(raw_vedic, "../../data/geomancy/vedic.json");
data_table!(raw_abjad, "../../data/geomancy/abjad.json");
data_table!(raw_tables, "../../data/geomancy/tables.json");

// ── 位代数（figures.py）────────────────────────────────────────────────
const FIRE: u32 = 3;
const AIR: u32 = 2;
const WATER: u32 = 1;
const EARTH: u32 = 0;
/// 自上而下 火气水地（`figures.py:ELEMENT_ROWS`）。
const ELEMENT_ROWS: [u32; 4] = [FIRE, AIR, WATER, EARTH];

fn row(fig: u32, bit: u32) -> u32 {
    (fig >> bit) & 1
}

/// 点数：单点行计 1、双点行计 2。
fn points(fig: u32) -> i64 {
    (0..4).map(|b| if (fig >> b) & 1 == 1 { 1 } else { 2 }).sum()
}

fn reverse(fig: u32) -> u32 {
    ((fig & 1) << 3) | ((fig & 2) << 1) | ((fig & 4) >> 1) | ((fig & 8) >> 3)
}

fn inverse(fig: u32) -> u32 {
    (!fig) & 0b1111
}

fn converse(fig: u32) -> u32 {
    reverse(inverse(fig))
}

fn rotate(fig: u32) -> u32 {
    ((fig & 1) << 3) | (fig >> 1)
}

fn opposite(fig: u32) -> u32 {
    let r = reverse(fig);
    if r != fig {
        r
    } else {
        inverse(fig)
    }
}

const SIGN_ZH: [(&str, &str); 12] = [
    ("Aries", "白羊"),
    ("Taurus", "金牛"),
    ("Gemini", "双子"),
    ("Cancer", "巨蟹"),
    ("Leo", "狮子"),
    ("Virgo", "处女"),
    ("Libra", "天秤"),
    ("Scorpio", "天蝎"),
    ("Sagittarius", "射手"),
    ("Capricorn", "摩羯"),
    ("Aquarius", "水瓶"),
    ("Pisces", "双鱼"),
];

/// `SIGN_ZH.get(name, name)`
fn sign_zh(sign: &str) -> String {
    SIGN_ZH
        .iter()
        .find(|(en, _)| *en == sign)
        .map(|(_, zh)| (*zh).to_string())
        .unwrap_or_else(|| sign.to_string())
}

// ── 真值表 ────────────────────────────────────────────────────────────
struct Geo {
    /// 0..15 → 图全字段（`figures.json` 以 int 为键）。
    figs: Vec<Value>,
    /// `figures.json` 的 JSON 键序（15…0），即 `catalog()` 的遍历序。
    order: Vec<u32>,
    figure_meanings: Map<String, Value>,
    names_greek: Map<String, Value>,
    names_hebrew: Map<String, Value>,
    houses: Map<String, Value>,
    question_house: Map<String, Value>,
    readings: HashMap<(String, i64), String>,
    default_profile: String,
    profiles: Vec<Value>,
    meji: Vec<Value>,
    vedic: Value,
    abjad: Value,
    tables: Value,
}

fn geo() -> &'static Geo {
    static CACHE: OnceLock<Geo> = OnceLock::new();
    CACHE.get_or_init(|| {
        let figures = raw_figures();
        let order: Vec<u32> = figures["order"]
            .as_array()
            .expect("figures.order")
            .iter()
            .map(|v| v.as_u64().expect("int") as u32)
            .collect();
        let mut figs = vec![Value::Null; 16];
        for (k, v) in figures["figures"].as_object().expect("figures").iter() {
            let i: u32 = k.parse().expect("int key");
            figs[i as usize] = v.clone();
        }
        let mut readings = HashMap::new();
        for entry in raw_house_readings().as_array().expect("house_readings") {
            readings.insert(
                (
                    entry["figure"].as_str().unwrap_or("").to_string(),
                    entry["house"].as_i64().unwrap_or(0),
                ),
                entry["reading"].as_str().unwrap_or("").to_string(),
            );
        }
        let profiles = raw_profiles();
        Geo {
            figs,
            order,
            figure_meanings: raw_figure_meanings()["figures"]
                .as_object()
                .expect("figure_meanings.figures")
                .clone(),
            names_greek: raw_names()["greek"].as_object().expect("names.greek").clone(),
            names_hebrew: raw_names()["hebrew"]
                .as_object()
                .expect("names.hebrew")
                .clone(),
            houses: raw_houses()["houses"]
                .as_object()
                .expect("houses.houses")
                .clone(),
            question_house: raw_houses()["question_house"]
                .as_object()
                .expect("houses.question_house")
                .clone(),
            readings,
            default_profile: profiles["default"].as_str().unwrap_or("").to_string(),
            profiles: profiles["profiles"].as_array().expect("profiles").clone(),
            meji: raw_ifa_meji().as_array().expect("meji").clone(),
            vedic: raw_vedic().clone(),
            abjad: raw_abjad().clone(),
            tables: raw_tables().clone(),
        }
    })
}

impl Geo {
    fn fd(&self, fig: u32) -> &Map<String, Value> {
        self.figs[fig as usize].as_object().expect("figure")
    }
    fn field(&self, fig: u32, key: &str) -> &str {
        self.fd(fig).get(key).and_then(Value::as_str).unwrap_or("")
    }
    fn name(&self, fig: u32) -> String {
        self.field(fig, "latin").to_string()
    }
    fn planet(&self, fig: u32) -> String {
        self.field(fig, "planet").to_string()
    }
    /// `figures.zodiac_of`（非法体系回落 planetary，与原函数历史行为一致）。
    fn zodiac_of(&self, fig: u32, system: &str) -> String {
        let fd = self.fd(fig);
        let key = match system {
            "classical" => "zodiac_classical",
            "planetary_alt" => "zodiac_planetary_alt",
            _ => "zodiac_planetary",
        };
        let raw = fd
            .get(key)
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .or_else(|| fd.get("zodiac_planetary").and_then(Value::as_str))
            .unwrap_or("");
        raw.trim_end_matches('?').to_string()
    }
    fn tarr(&self, name: &str) -> &Vec<Value> {
        self.tables[name]
            .as_array()
            .unwrap_or_else(|| panic!("tables.{name}"))
    }
    fn tobj(&self, name: &str) -> &Map<String, Value> {
        self.tables[name]
            .as_object()
            .unwrap_or_else(|| panic!("tables.{name}"))
    }
    #[allow(dead_code)] // 真源仅 time/real_chart 分支调用，本刀缺省路径用不到。
    fn tstr(&self, name: &str) -> &str {
        self.tables[name].as_str().unwrap_or("")
    }
    fn tlookup(&self, table: &str, key: &str) -> Option<String> {
        self.tobj(table).get(key).and_then(Value::as_str).map(str::to_string)
    }
    fn tin(&self, table: &str, key: &str) -> bool {
        self.tarr(table)
            .iter()
            .any(|v| v.as_str() == Some(key))
    }
    fn profile(&self, id: &str) -> &Map<String, Value> {
        self.profiles
            .iter()
            .filter_map(Value::as_object)
            .find(|p| p.get("id").and_then(Value::as_str) == Some(id))
            .or_else(|| {
                self.profiles
                    .iter()
                    .filter_map(Value::as_object)
                    .find(|p| p.get("id").and_then(Value::as_str) == Some(&self.default_profile))
            })
            .expect("profile")
    }
    fn odu(&self, fig: u32) -> Option<&Map<String, Value>> {
        self.meji
            .iter()
            .filter_map(Value::as_object)
            .find(|e| e.get("int").and_then(Value::as_i64) == Some(fig as i64))
    }
    fn house_meaning(&self, h: usize) -> Option<&Map<String, Value>> {
        self.houses.get(&h.to_string()).and_then(Value::as_object)
    }
    fn question_house(&self, question_type: &str) -> i64 {
        self.question_house
            .get(question_type)
            .and_then(Value::as_i64)
            .unwrap_or(1)
    }
    fn house_reading(&self, figure_latin: &str, house: usize) -> Option<&String> {
        self.readings
            .get(&(figure_latin.to_string(), house as i64))
    }
}

// ── 小工具 ────────────────────────────────────────────────────────────
fn o(pairs: Vec<(&str, Value)>) -> Value {
    let mut m = Map::new();
    for (k, v) in pairs {
        m.insert(k.to_string(), v);
    }
    Value::Object(m)
}

fn s(x: &str) -> Value {
    Value::String(x.to_string())
}

fn n(x: i64) -> Value {
    json!(x)
}

fn slist(items: &[String]) -> Value {
    Value::Array(items.iter().map(|x| s(x)).collect())
}

fn ilist(items: &[i64]) -> Value {
    Value::Array(items.iter().map(|x| n(*x)).collect())
}

fn or_null(v: Option<Value>) -> Value {
    v.unwrap_or(Value::Null)
}

// ── 盾牌盘（shield.py）────────────────────────────────────────────────
struct Shield {
    mothers: [u32; 4],
    daughters: [u32; 4],
    nieces: [u32; 4],
    right_witness: u32,
    left_witness: u32,
    judge: u32,
    reconciler: u32,
}

impl Shield {
    fn from_mothers(mothers: [u32; 4]) -> Shield {
        let m = mothers;
        let mut daughters = [0u32; 4];
        for (j, slot) in daughters.iter_mut().enumerate() {
            let mut f = 0u32;
            for k in 0..4 {
                let bit = (m[k] >> (3 - j)) & 1;
                f |= bit << (3 - k);
            }
            *slot = f;
        }
        let d = daughters;
        let nieces = [m[0] ^ m[1], m[2] ^ m[3], d[0] ^ d[1], d[2] ^ d[3]];
        let rw = nieces[0] ^ nieces[1];
        let lw = nieces[2] ^ nieces[3];
        let judge = rw ^ lw;
        debug_assert_eq!(points(judge) % 2, 0, "法官点数必为偶——算法/输入有误");
        Shield {
            mothers: m,
            daughters,
            nieces,
            right_witness: rw,
            left_witness: lw,
            judge,
            reconciler: judge ^ m[0],
        }
    }

    /// `cast_shield(rng)`：16 随机比特自上而下填四母。
    fn cast(rng: &mut CastRng) -> Shield {
        let bits: Vec<u32> = (0..16).map(|_| rng.below(2) as u32).collect();
        let mut m = [0u32; 4];
        for i in 0..4 {
            let mut f = 0u32;
            for k in 0..4 {
                f |= bits[i * 4 + k] << (3 - k);
            }
            m[i] = f;
        }
        Shield::from_mothers(m)
    }

    /// `cast_shield_from_numbers`：十六数奇偶定爻（奇数＝单点）。
    fn from_numbers(numbers: &[i64]) -> Option<Shield> {
        if numbers.len() != 16 {
            return None;
        }
        let mut m = [0u32; 4];
        for i in 0..4 {
            let mut f = 0u32;
            for k in 0..4 {
                if numbers[i * 4 + k].rem_euclid(2) == 1 {
                    f |= 1 << (3 - k);
                }
            }
            m[i] = f;
        }
        Some(Shield::from_mothers(m))
    }

    /// 十二宫（1..12 → 图），`house_chart_sequential`。
    fn sequential(&self) -> [u32; 13] {
        let order = [
            self.mothers[0],
            self.mothers[1],
            self.mothers[2],
            self.mothers[3],
            self.daughters[0],
            self.daughters[1],
            self.daughters[2],
            self.daughters[3],
            self.nieces[0],
            self.nieces[1],
            self.nieces[2],
            self.nieces[3],
        ];
        let mut hc = [0u32; 13];
        for h in 0..12 {
            hc[h + 1] = order[h];
        }
        hc
    }

    fn sequence(&self) -> [u32; 12] {
        [
            self.mothers[0],
            self.mothers[1],
            self.mothers[2],
            self.mothers[3],
            self.daughters[0],
            self.daughters[1],
            self.daughters[2],
            self.daughters[3],
            self.nieces[0],
            self.nieces[1],
            self.nieces[2],
            self.nieces[3],
        ]
    }
}

// ── 宫位盘（house.py）─────────────────────────────────────────────────
fn house_chart(shield: &Shield, placement: &str) -> [u32; 13] {
    let seq = shield.sequence();
    let mut hc = [0u32; 13];
    match placement {
        "angular" => {
            let m = shield.mothers;
            let d = shield.daughters;
            hc[1] = m[0];
            hc[10] = m[1];
            hc[7] = m[2];
            hc[4] = m[3];
            hc[11] = d[0];
            hc[2] = d[1];
            hc[8] = d[2];
            hc[5] = d[3];
            hc[3] = m[2] ^ d[1];
            hc[6] = m[1] ^ d[0];
            hc[9] = m[0] ^ d[3];
            hc[12] = m[3] ^ d[2];
        }
        "golden_dawn" => {
            let perm = [10usize, 1, 4, 7, 11, 2, 5, 8, 12, 3, 6, 9];
            for (i, p) in perm.iter().enumerate() {
                hc[*p] = seq[i];
            }
        }
        _ => hc = shield.sequential(),
    }
    hc
}

/// `astro_place_planets_from_chart`：行星落入其所主图所在之宫。
#[allow(dead_code)] // 真源仅在 house_projection=real_ephemeris 时调用；本刀缺省 sequential 故空位。
fn place_planets(g: &Geo, hc: &[u32; 13]) -> Value {
    let mut out = Map::new();
    let order = g.tarr("planet_order");
    let figures = g.tobj("planet_figures");
    for p in order {
        let Some(pname) = p.as_str() else { continue };
        let ruled: Vec<String> = figures
            .get(pname)
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(Value::as_str)
                    .map(str::to_string)
                    .collect()
            })
            .unwrap_or_default();
        let houses: Vec<i64> = (1..=12usize)
            .filter(|h| ruled.iter().any(|r| r == &g.name(hc[*h])))
            .map(|h| h as i64)
            .collect();
        out.insert(pname.to_string(), ilist(&houses));
    }
    Value::Object(out)
}

/// `ascendant_from_source`：三种图形取法及可选的真实时地。
fn ascendant_from_source(
    g: &Geo,
    hc: &[u32; 13],
    zodiac_system: &str,
    asc_source: &str,
    rng: &mut CastRng,
    judge: u32,
    real_chart: Option<&real::RealChart>,
) -> Map<String, Value> {
    let mut src = if g.tin("asc_sources", asc_source) {
        asc_source.to_string()
    } else {
        "h1_figure".to_string()
    };
    let real_unavailable = src == "real_chart" && real_chart.is_none();
    if src == "real_chart" {
        if let Some(chart) = real_chart {
            let signs = g.tarr("sign_order");
            let sign = signs[(chart.asc / 30.0).floor() as usize % 12].as_str().unwrap_or("Aries");
            return o(vec![
                ("asc_source", s("real_chart")), ("figure", Value::Null), ("sign", s(sign)),
                ("sign_zh", s(&sign_zh(sign))), ("asc_lon", json!(chart.asc)),
                ("asc_deg_in_sign", json!(real::round4(chart.asc % 30.0))),
            ]).as_object().cloned().unwrap_or_default();
        }
        src = "h1_figure".to_string();
    }
    let fig = if src == "fresh_points" {
        let mut f = 0u32;
        for k in 0..4 {
            // randint(1,2)==1 → 1；此处与 Python 同序同量消耗 RNG
            let bit = if randint12(rng) == 1 { 1 } else { 0 };
            f |= bit << (3 - k);
        }
        f
    } else if src == "judge_figure" {
        fig_judge_or_h1(&mut src, hc, judge)
    } else {
        hc[1]
    };
    let sign = g.zodiac_of(fig, zodiac_system);
    let mut out = Map::new();
    out.insert("asc_source".into(), s(&src));
    out.insert("figure".into(), s(&g.name(fig)));
    out.insert("sign".into(), s(&sign));
    out.insert("sign_zh".into(), s(&sign_zh(&sign)));
    if real_unavailable {
        out.insert("real_chart_requested".into(), json!(true));
        out.insert("real_chart_unavailable".into(), s("缺所问之时地或星历不可用,已回落「取第一宫之图」"));
    }
    out
}

fn fig_judge_or_h1(src: &mut String, hc: &[u32; 13], judge: u32) -> u32 {
    // `judge_figure` 未得法官时如實回落甲式并标出（此处法官必得，分支仅为对齐语义）。
    if *src == "judge_figure" {
        judge
    } else {
        *src = "h1_figure".to_string();
        hc[1]
    }
}

/// `randint(1, 2)`：`_randbelow(2) + 1`。
fn randint12(rng: &mut CastRng) -> u32 {
    rng.below(2) as u32 + 1
}

/// `house_signs`：整宫制十二宫星座序（无度数时象限族如实退化）。
fn house_signs(g: &Geo, asc_sign: &str, house_system: &str, real_chart: Option<&real::RealChart>) -> Value {
    let hs = if g.tin("house_systems", house_system) {
        house_system.to_string()
    } else {
        "whole_sign".to_string()
    };
    let sign_order: Vec<String> = g
        .tarr("sign_order")
        .iter()
        .filter_map(Value::as_str)
        .map(str::to_string)
        .collect();
    if let Some(chart) = real_chart {
        let signs: Vec<Value> = chart.cusps.iter().enumerate().map(|(index, cusp)| {
            let sign = &sign_order[(*cusp / 30.0).floor() as usize % 12];
            o(vec![("house", n((index + 1) as i64)), ("sign", s(sign)),
                ("sign_zh", s(&sign_zh(sign))), ("cusp_lon", json!(real::round4(*cusp))),
                ("cusp_deg_in_sign", json!(real::round4(*cusp % 30.0)))])
        }).collect();
        return o(vec![("house_system", s(&hs)), ("degenerate_to_whole_sign", json!(false)),
            ("note", Value::Null), ("from_real_chart", json!(true)),
            ("quadrant_system", if chart.quadrant { s("regiomontanus") } else { Value::Null }),
            ("signs", Value::Array(signs))]);
    }
    let i0 = sign_order
        .iter()
        .position(|x| x == asc_sign)
        .unwrap_or(0);
    let degenerate = hs == "quadrant";
    let signs: Vec<Value> = (0..12)
        .map(|k| {
            let sign = sign_order[(i0 + k) % 12].clone();
            o(vec![
                ("house", n((k + 1) as i64)),
                ("sign", s(&sign)),
                ("sign_zh", s(&sign_zh(&sign))),
            ])
        })
        .collect();
    o(vec![
        ("house_system", s(&hs)),
        ("degenerate_to_whole_sign", json!(degenerate)),
        (
            "note",
            if degenerate {
                s("地占定局只出上升星座而无度数,象限分宫须有宫头度数,故此处退化为整宫制")
            } else {
                Value::Null
            },
        ),
        ("signs", Value::Array(signs)),
    ])
}

// ── 数（numbers.py）──────────────────────────────────────────────────
fn abjad_value(g: &Geo, text: &str) -> i64 {
    // 真源 numbers.py 读 `abjad.json` 的 letters / ignore_chars / ignore_words。
    let letters = g.abjad["letters"].as_object().cloned().unwrap_or_default();
    let ignore_chars: Vec<String> = g.abjad["ignore_chars"]
        .as_array()
        .map(|a| a.iter().filter_map(Value::as_str).map(str::to_string).collect())
        .unwrap_or_default();
    let ignore_words: Vec<String> = g.abjad["ignore_words"]
        .as_array()
        .map(|a| a.iter().filter_map(Value::as_str).map(str::to_string).collect())
        .unwrap_or_default();
    let _ = g;
    let mut text = text.to_string();
    for w in &ignore_words {
        text = text.replace(w.as_str(), "");
    }
    text.chars()
        .filter(|c| !ignore_chars.iter().any(|x| x == &c.to_string()))
        .map(|c| {
            let key = c.to_string();
            letters.get(&key).and_then(Value::as_i64).unwrap_or(0)
        })
        .sum()
}

/// `figure_number(fig, system)`。
fn figure_number(g: &Geo, fig: u32, system: &str) -> Value {
    let sysx = if g.tin("number_systems", system) {
        system
    } else {
        "points"
    };
    match sysx {
        "planetary" => {
            let p = g.planet(fig);
            match g.tobj("planet_number").get(&p).and_then(Value::as_i64) {
                Some(v) => o(vec![
                    ("system", s("planetary")),
                    ("value", n(v)),
                    ("basis", s(&format!("行星序:{p}"))),
                    ("fallback", json!(false)),
                ]),
                None => o(vec![
                    ("system", s("planetary")),
                    ("value", n(points(fig))),
                    ("basis", s("交点无行星序,回落点数")),
                    ("fallback", json!(true)),
                ]),
            }
        }
        "abjad" => {
            let ar = g.field(fig, "name_arabic_script").to_string();
            o(vec![
                ("system", s("abjad")),
                ("value", n(abjad_value(g, &ar))),
                (
                    "basis",
                    if ar.is_empty() {
                        s("缺阿拉伯名")
                    } else {
                        s(&format!("阿拉伯名字母值和:{ar}"))
                    },
                ),
                ("fallback", json!(ar.is_empty())),
            ])
        }
        _ => o(vec![
            ("system", s("points")),
            ("value", n(points(fig))),
            ("basis", s("点数")),
            ("fallback", json!(false)),
        ]),
    }
}

fn all_numbers(g: &Geo, fig: u32) -> Value {
    let mut out = Map::new();
    for sysx in g.tarr("number_systems") {
        if let Some(name) = sysx.as_str() {
            out.insert(name.to_string(), figure_number(g, fig, name));
        }
    }
    Value::Object(out)
}

// ── 对应查表（correspondences / ifa / vedic）──────────────────────────
fn odu_of(g: &Geo, fig: u32) -> Option<&Map<String, Value>> {
    g.odu(fig)
}

fn marks_of(fig: u32) -> Vec<String> {
    [3u32, 2, 1, 0]
        .iter()
        .map(|b| if (fig >> b) & 1 == 1 { "I" } else { "II" }.to_string())
        .collect()
}

fn active_elements(fig: u32) -> Value {
    let zh = |bit: u32| match bit {
        FIRE => "火",
        AIR => "气",
        WATER => "水",
        _ => "地",
    };
    let en = |bit: u32| match bit {
        FIRE => "Fire",
        AIR => "Air",
        WATER => "Water",
        _ => "Earth",
    };
    let on: Vec<u32> = ELEMENT_ROWS
        .iter()
        .copied()
        .filter(|b| row(fig, *b) == 1)
        .collect();
    o(vec![
        (
            "bits",
            Value::Array(on.iter().map(|b| s(en(*b))).collect()),
        ),
        ("zh", Value::Array(on.iter().map(|b| s(zh(*b))).collect())),
        ("count", n(on.len() as i64)),
    ])
}

fn vedic_overlay(g: &Geo, fig: u32, house: Option<usize>) -> Value {
    let p = g.planet(fig);
    let graha = g.vedic["graha"].get(&p).and_then(Value::as_object);
    let sign = g.zodiac_of(fig, "classical");
    let rashi = g.vedic["rashi"]
        .get(&sign)
        .and_then(Value::as_str)
        .map(s)
        .unwrap_or(Value::Null);
    let mut out = Map::new();
    out.insert("graha".into(), s(&p));
    out.insert(
        "graha_sanskrit".into(),
        graha
            .and_then(|x| x.get("sanskrit"))
            .cloned()
            .unwrap_or(Value::Null),
    );
    out.insert(
        "graha_zh".into(),
        graha
            .and_then(|x| x.get("vedic_zh"))
            .cloned()
            .unwrap_or(Value::Null),
    );
    out.insert("rashi".into(), rashi);
    out.insert("rashi_sign".into(), s(&sign));
    if let Some(h) = house {
        let b = g.vedic["bhava"].get(h.to_string()).and_then(Value::as_object);
        out.insert("bhava".into(), n(h as i64));
        out.insert(
            "bhava_sanskrit".into(),
            b.and_then(|x| x.get("sanskrit")).cloned().unwrap_or(Value::Null),
        );
        out.insert(
            "bhava_zh".into(),
            b.and_then(|x| x.get("zh")).cloned().unwrap_or(Value::Null),
        );
    }
    Value::Object(out)
}

// ── 图形输出（webgeomancysrv._fig_dict，49 键）─────────────────────────
fn fig_dict(g: &Geo, fig: u32, zodiac_system: &str, number_system: &str, names_system: &str) -> Value {
    let fd = g.fd(fig);
    let get = |k: &str| fd.get(k).cloned().unwrap_or(Value::Null);
    let text = |k: &str| s(g.field(fig, k));
    let sign = g.zodiac_of(fig, zodiac_system);
    let latin = g.name(fig);
    let meanings = g.figure_meanings.get(&latin).cloned().unwrap_or(Value::Null);
    let name_greek = g.names_greek.get(&latin).cloned().unwrap_or(Value::Null);
    let name_hebrew = g.names_hebrew.get(&latin).cloned().unwrap_or(Value::Null);
    let numbers = all_numbers(g, fig);
    let number = figure_number(g, fig, number_system);
    let odu = match odu_of(g, fig) {
        Some(e) => o(vec![
            ("name", e.get("name").cloned().unwrap_or(Value::Null)),
            ("seniority", e.get("seniority").cloned().unwrap_or(Value::Null)),
            (
                "marks",
                Value::Array(marks_of(fig).iter().map(|m| s(m)).collect()),
            ),
        ]),
        None => Value::Null,
    };
    let triple = |key: &str| -> Value {
        let raw = g.field(fig, key).trim_end_matches('?').to_string();
        if raw.is_empty() {
            Value::Null
        } else {
            o(vec![("en", s(&raw)), ("zh", s(&sign_zh(&raw)))])
        }
    };
    let kabbalah = fd
        .get("kabbalah")
        .and_then(Value::as_array)
        .filter(|a| !a.is_empty())
        .map(|a| Value::Array(a.clone()))
        .unwrap_or(Value::Null);
    let display = match names_system {
        "arabic" => get("name_arabic"),
        "greek" => name_greek.clone(),
        "hebrew" => name_hebrew.clone(),
        "yoruba" => get("name_yoruba"),
        _ => s(&latin),
    };
    let display = if display.is_null() { s(&latin) } else { display };

    o(vec![
        ("nameEn", s(&latin)),
        ("nameZh", text("name_zh")),
        ("dots", get("bits")),
        ("element", text("element_inner")),
        ("elementZh", text("element_inner_zh")),
        ("planet", text("planet")),
        ("planetZh", text("planet_zh")),
        ("sign", s(&sign)),
        ("signZh", s(&sign_zh(&sign))),
        ("quality", text("quality")),
        ("qualityZh", text("quality_zh")),
        ("keywordsZh", text("nature")),
        ("keywordsEn", s("")),
        ("points", n(points(fig))),
        ("tone", text("tone")),
        ("elementOuter", text("element_outer")),
        ("elementOuterZh", text("element_outer_zh")),
        ("direction", text("direction")),
        ("partiality", text("partiality")),
        ("bodyPart", text("body_part")),
        ("color", text("color")),
        ("humor", text("humor")),
        ("unicode", text("unicode")),
        ("nameArabic", text("name_arabic")),
        ("nameYoruba", text("name_yoruba")),
        ("nameGreek", name_greek),
        ("nameHebrew", name_hebrew),
        ("meanings", meanings),
        ("reverseOf", s(&g.name(reverse(fig)))),
        ("inverseOf", s(&g.name(inverse(fig)))),
        ("converseOf", s(&g.name(converse(fig)))),
        ("nameArabicScript", text("name_arabic_script")),
        ("directionCompass", text("direction_compass")),
        ("numbers", numbers.clone()),
        ("number", number),
        ("odu", odu),
        ("displayName", display),
        ("namesSystem", s(names_system)),
        ("isPalindrome", json!(reverse(fig) == fig)),
        ("activeElements", active_elements(fig)),
        ("vedic", vedic_overlay(g, fig, None)),
        ("toneBook", text("tone_book")),
        ("qualityBook", text("quality_book")),
        ("imageryZh", text("imagery_zh")),
        ("bodyDetailZh", text("body_detail_zh")),
        ("kabbalah", kabbalah),
        ("oppositeOf", s(&g.name(opposite(fig)))),
        ("rotateOf", s(&g.name(rotate(fig)))),
        (
            "zodiacTriple",
            o(vec![
                ("classical", triple("zodiac_classical")),
                ("planetary", triple("zodiac_planetary")),
                ("planetaryAlt", triple("zodiac_planetary_alt")),
            ]),
        ),
    ])
}

/// 原始图形对象用于阿拉伯房屋盘总览，与 `_fig_dict` 的前端格式不同。
fn fig_obj(g: &Geo, figure: u32, number_system: &str, names_system: &str) -> Value {
    let mut out = g.fd(figure).clone();
    let latin = g.name(figure);
    let name_greek = g.names_greek.get(&latin).cloned().unwrap_or(Value::Null);
    let name_hebrew = g.names_hebrew.get(&latin).cloned().unwrap_or(Value::Null);
    out.insert("int".into(), n(figure as i64));
    out.insert("points".into(), n(points(figure)));
    out.insert("reverse_of".into(), s(&g.name(reverse(figure))));
    out.insert("inverse_of".into(), s(&g.name(inverse(figure))));
    out.insert("converse_of".into(), s(&g.name(converse(figure))));
    out.insert("opposite_of".into(), s(&g.name(opposite(figure))));
    out.insert("rotate_of".into(), s(&g.name(rotate(figure))));
    out.insert("name_greek".into(), name_greek.clone());
    out.insert("name_hebrew".into(), name_hebrew.clone());
    out.insert("meanings".into(), g.figure_meanings.get(&latin).cloned().unwrap_or(Value::Null));
    out.insert("numbers".into(), all_numbers(g, figure));
    out.insert("number".into(), figure_number(g, figure, number_system));
    let odu = odu_of(g, figure).map(|entry| o(vec![
        ("name", entry.get("name").cloned().unwrap_or(Value::Null)),
        ("seniority", entry.get("seniority").cloned().unwrap_or(Value::Null)),
        ("marks", Value::Array(marks_of(figure).iter().map(|mark| s(mark)).collect())),
    ]));
    out.insert("odu".into(), or_null(odu));
    out.insert("is_palindrome".into(), json!(reverse(figure) == figure));
    out.insert("active_elements".into(), active_elements(figure));
    out.insert("vedic".into(), vedic_overlay(g, figure, None));
    let display = match names_system {
        "arabic" => out.get("name_arabic").cloned(),
        "greek" => Some(name_greek),
        "hebrew" => Some(name_hebrew),
        "yoruba" => out.get("name_yoruba").cloned(),
        _ => Some(s(&latin)),
    }.filter(|value| value.as_str().is_some_and(|name| !name.is_empty())).unwrap_or_else(|| s(&latin));
    out.insert("display_name".into(), display);
    out.insert("names_system".into(), s(names_system));
    Value::Object(out)
}

// ── 解读技法（reading.py）─────────────────────────────────────────────
fn adj(h: usize, wrap: bool) -> Vec<usize> {
    if wrap {
        vec![
            (((h as i64 - 2).rem_euclid(12)) + 1) as usize,
            ((h as i64).rem_euclid(12) + 1) as usize,
        ]
    } else {
        [h as i64 - 1, h as i64 + 1]
            .iter()
            .copied()
            .filter(|x| (1..=12).contains(x))
            .map(|x| x as usize)
            .collect()
    }
}

fn forward_house(h: usize, wrap: bool) -> Option<usize> {
    if h >= 12 {
        if wrap {
            Some(1)
        } else {
            None
        }
    } else {
        Some(h + 1)
    }
}

fn backward_house(h: usize, wrap: bool) -> Option<usize> {
    if h <= 1 {
        if wrap {
            Some(12)
        } else {
            None
        }
    } else {
        Some(h - 1)
    }
}

fn side_of(base: usize, other: usize, wrap: bool) -> Option<&'static str> {
    if Some(other) == forward_house(base, wrap) {
        Some("forward")
    } else if Some(other) == backward_house(base, wrap) {
        Some("backward")
    } else {
        None
    }
}

fn perfection(hc: &[u32; 13], q: usize, t: usize, wrap: bool) -> &'static str {
    let (fq, ft) = (hc[q], hc[t]);
    if fq == ft {
        return "occupation";
    }
    if adj(t, wrap).iter().any(|h| *h != q && hc[*h] == fq)
        || adj(q, wrap).iter().any(|h| *h != t && hc[*h] == ft)
    {
        return "conjunction";
    }
    let mut pairs: Vec<(usize, usize)> = (1..12).map(|h| (h, h + 1)).collect();
    if wrap {
        pairs.push((12, 1));
    }
    for (a, b) in pairs {
        if a == q || b == q || a == t || b == t {
            continue;
        }
        if (hc[a] == fq && hc[b] == ft) || (hc[a] == ft && hc[b] == fq) {
            return "mutation";
        }
    }
    let adj_q: Vec<u32> = adj(q, wrap).iter().map(|h| hc[*h]).collect();
    let adj_t: Vec<u32> = adj(t, wrap).iter().map(|h| hc[*h]).collect();
    if adj_q
        .iter()
        .any(|f| *f != fq && *f != ft && adj_t.contains(f))
    {
        return "translation";
    }
    "none"
}

fn aspect(h1: usize, h2: usize) -> &'static str {
    let d = (h1 as i64 - h2 as i64).unsigned_abs() as usize;
    let d = d.min(12 - d);
    match d {
        0 => "conjunction",
        2 => "sextile",
        3 => "square",
        4 => "trine",
        6 => "opposition",
        _ => "none",
    }
}

fn company(g: &Geo, hc: &[u32; 13], a: usize, b: usize, compound_mode: &str) -> &'static str {
    let (fa, fb) = (hc[a], hc[b]);
    if fa == fb {
        return "simple";
    }
    if g.planet(fa) == g.planet(fb) {
        return "demi_simple";
    }
    let opp = if compound_mode == "inverse" {
        inverse(fb)
    } else {
        reverse(fb)
    };
    if fa == opp {
        return "compound";
    }
    if row(fa, FIRE) == row(fb, FIRE) {
        return "capitular";
    }
    "none"
}

fn prohibition(g: &Geo, hc: &[u32; 13], q: usize, t: usize, wrap: bool) -> Option<usize> {
    let (lo, hi) = if q <= t { (q, t) } else { (t, q) };
    let inner: Vec<usize> = ((lo + 1)..hi).collect();
    let span = if wrap {
        let outer: Vec<usize> = ((hi + 1)..=12).chain(1..lo).collect();
        if inner.len() <= outer.len() {
            inner
        } else {
            outer
        }
    } else {
        inner
    };
    for h in span {
        if g.tin("malefic", &g.name(hc[h])) {
            return Some(h);
        }
    }
    None
}

fn points_parity(g: &Geo, hc: &[u32; 13], shield: &Shield, scope: &str) -> Value {
    let mut sc = if g.tin("parity_scopes", scope) {
        scope.to_string()
    } else {
        "shield16".to_string()
    };
    let figs: Vec<u32> = if sc == "houses12" {
        (1..=12).map(|h| hc[h]).collect()
    } else if sc == "mothers" {
        shield.mothers.to_vec()
    } else {
        let mut v = Vec::new();
        v.extend_from_slice(&shield.mothers);
        v.extend_from_slice(&shield.daughters);
        v.extend_from_slice(&shield.nieces);
        v.extend_from_slice(&[
            shield.right_witness,
            shield.left_witness,
            shield.judge,
            shield.reconciler,
        ]);
        v
    };
    if sc != "houses12" && sc != "mothers" {
        sc = "shield16".to_string();
    }
    let total: i64 = figs.iter().map(|f| points(*f)).sum();
    let even = total % 2 == 0;
    o(vec![
        ("total", n(total)),
        ("parity", s(if even { "even" } else { "odd" })),
        ("bias", s(if even { "yes" } else { "no" })),
        ("scope", s(&sc)),
        ("sampled", n(figs.len() as i64)),
        ("degenerate", json!(sc == "houses12")),
        (
            "degenerate_note",
            if sc == "houses12" {
                s("十二宫之和受四女转置与四甥成对异或所限,结构上恒为偶数,此项在该取样下恒答「是」,不具判别力")
            } else {
                Value::Null
            },
        ),
    ])
}

fn quantity(_geo: &Geo, hc: &[u32; 13]) -> Value {
    let total: i64 = (1..=12).map(|h| points(hc[h])).sum();
    let (band, label) = if total <= 63 {
        ("few", "少")
    } else if total <= 79 {
        ("moderate", "中")
    } else {
        ("many", "多")
    };
    o(vec![
        ("total", n(total)),
        ("min", n(48)),
        ("max", n(96)),
        ("band", s(band)),
        ("label", s(label)),
    ])
}

fn timing(g: &Geo, hc: &[u32; 13], house: usize) -> Value {
    let fd = g.fd(hc[house]);
    let quality = fd.get("quality").and_then(Value::as_str).unwrap_or("");
    let element_inner = fd.get("element_inner").and_then(Value::as_str).unwrap_or("");
    let speed = if quality == "mobile" { "fast" } else { "slow" };
    let unit = g.tlookup("unit", element_inner).unwrap_or_else(|| "月".into());
    let angularity = g
        .tlookup("angular", &house.to_string())
        .unwrap_or_else(|| "mid".into());
    o(vec![
        ("speed", s(speed)),
        ("unit", s(&unit)),
        ("angularity", s(&angularity)),
        ("reason", s(&format!("{quality}·{element_inner}"))),
        ("quantity", quantity(g, hc)),
    ])
}

fn triplicities(g: &Geo, house: usize) -> Value {
    for (_, hs) in g.tobj("triplicity") {
        let list: Vec<i64> = hs
            .as_array()
            .map(|a| a.iter().filter_map(Value::as_i64).collect())
            .unwrap_or_default();
        if list.contains(&(house as i64)) {
            return ilist(&list);
        }
    }
    ilist(&[house as i64])
}

fn perfection_by_aspect(
    g: &Geo,
    hc: &[u32; 13],
    q: usize,
    t: usize,
    wrap: bool,
) -> Value {
    if perfection(hc, q, t, wrap) != "none" {
        return Value::Null;
    }
    let asp = aspect(q, t);
    if (asp == "sextile" || asp == "trine") && prohibition(g, hc, q, t, wrap).is_none() {
        return s(asp);
    }
    Value::Null
}

fn node(fig: u32, children: Vec<Value>, g: &Geo) -> Value {
    o(vec![
        ("figure", n(fig as i64)),
        ("name", s(&g.name(fig))),
        ("children", Value::Array(children)),
    ])
}

fn leaf(fig: u32, g: &Geo) -> Value {
    node(fig, Vec::new(), g)
}

fn paternitas(g: &Geo, s0: &Shield) -> Value {
    let n1 = node(s0.nieces[0], vec![leaf(s0.mothers[0], g), leaf(s0.mothers[1], g)], g);
    let n2 = node(s0.nieces[1], vec![leaf(s0.mothers[2], g), leaf(s0.mothers[3], g)], g);
    let n3 = node(s0.nieces[2], vec![leaf(s0.daughters[0], g), leaf(s0.daughters[1], g)], g);
    let n4 = node(s0.nieces[3], vec![leaf(s0.daughters[2], g), leaf(s0.daughters[3], g)], g);
    let rw = node(s0.right_witness, vec![n1, n2], g);
    let lw = node(s0.left_witness, vec![n3, n4], g);
    node(s0.judge, vec![rw, lw], g)
}

fn via_puncti(g: &Geo, s0: &Shield) -> Value {
    let tree = paternitas(g, s0);
    let level_names = ["判官", "证", "甥/母层"];
    let mut path = vec![tree["name"].as_str().unwrap_or("").to_string()];
    let mut current = tree;
    let mut broken_at: Option<String> = None;
    let mut depth = 0usize;
    loop {
        let children = current["children"].as_array().cloned().unwrap_or_default();
        if children.is_empty() {
            break;
        }
        let actives: Vec<&Value> = children
            .iter()
            .filter(|c| row(c["figure"].as_u64().unwrap_or(0) as u32, FIRE) == 1)
            .collect();
        if actives.len() == 1 {
            current = actives[0].clone();
            path.push(current["name"].as_str().unwrap_or("").to_string());
        } else {
            broken_at = Some(
                level_names
                    .get(depth)
                    .map(|x| x.to_string())
                    .unwrap_or_else(|| format!("层{depth}")),
            );
            break;
        }
        depth += 1;
    }
    let through = broken_at.is_none();
    o(vec![
        ("path", slist(&path)),
        ("broken_at", or_null(broken_at.map(|x| s(&x)))),
        ("through", json!(through)),
    ])
}

fn natural_cosignificator(g: &Geo, judge_fig: u32) -> Value {
    let name = g.name(judge_fig);
    if name == "Populus" || name == "Via" {
        s("Moon")
    } else {
        Value::Null
    }
}

fn locus(g: &Geo, hc: &[u32; 13], house: usize) -> Value {
    let h = house.clamp(1, 12);
    let fortunate = g.tarr("fortunate_houses");
    let unfortunate = g.tarr("unfortunate_houses");
    let has = |arr: &Vec<Value>, v: usize| arr.iter().any(|x| x.as_i64() == Some(v as i64));
    let (band, label) = if has(fortunate, h) {
        ("fortunate", "吉宫")
    } else if has(unfortunate, h) {
        ("unfortunate", "凶宫")
    } else {
        ("neutral", "平宫")
    };
    o(vec![
        ("house", n(h as i64)),
        ("band", s(band)),
        ("label", s(label)),
        ("figure_tone", g.fd(hc[h]).get("tone").cloned().unwrap_or(Value::Null)),
        ("figure", s(g.field(hc[h], "latin"))),
    ])
}

fn motus(g: &Geo, hc: &[u32; 13]) -> Value {
    let mut order: Vec<u32> = Vec::new();
    let mut where_: HashMap<u32, Vec<i64>> = HashMap::new();
    for h in 1..=12usize {
        let f = hc[h];
        if !where_.contains_key(&f) {
            order.push(f);
        }
        where_.entry(f).or_default().push(h as i64);
    }
    let mut recur: Vec<(String, Vec<i64>)> = order
        .iter()
        .filter(|f| where_[f].len() > 1)
        .map(|f| (g.name(*f), where_[f].clone()))
        .collect();
    recur.sort_by(|a, b| {
        b.1.len()
            .cmp(&a.1.len())
            .then(a.1.first().cmp(&b.1.first()))
    });
    let max_recurrence = recur.iter().map(|r| r.1.len()).max().unwrap_or(1);
    o(vec![
        (
            "recurring",
            Value::Array(
                recur
                    .iter()
                    .map(|(name, hs)| {
                        o(vec![
                            ("figure", s(name)),
                            ("houses", ilist(hs)),
                            ("count", n(hs.len() as i64)),
                        ])
                    })
                    .collect(),
            ),
        ),
        ("distinct_figures", n(order.len() as i64)),
        ("max_recurrence", n(max_recurrence as i64)),
    ])
}

fn shield_triads(g: &Geo, s0: &Shield) -> Value {
    let groups: Vec<(&str, u32, u32, u32)> = vec![
        ("母一母二→甥一", s0.mothers[0], s0.mothers[1], s0.nieces[0]),
        ("母三母四→甥二", s0.mothers[2], s0.mothers[3], s0.nieces[1]),
        ("女一女二→甥三", s0.daughters[0], s0.daughters[1], s0.nieces[2]),
        ("女三女四→甥四", s0.daughters[2], s0.daughters[3], s0.nieces[3]),
        ("甥一甥二→右证", s0.nieces[0], s0.nieces[1], s0.right_witness),
        ("甥三甥四→左证", s0.nieces[2], s0.nieces[3], s0.left_witness),
        ("右证左证→判官", s0.right_witness, s0.left_witness, s0.judge),
    ];
    Value::Array(
        groups
            .iter()
            .map(|(label, a, b, c)| {
                o(vec![
                    ("label", s(label)),
                    ("parents", Value::Array(vec![s(&g.name(*a)), s(&g.name(*b))])),
                    ("child", s(&g.name(*c))),
                    ("parent_ints", ilist(&[*a as i64, *b as i64])),
                    ("child_int", n(*c as i64)),
                ])
            })
            .collect(),
    )
}

fn perfection_detail(g: &Geo, hc: &[u32; 13], q: usize, t: usize, wrap: bool) -> Value {
    let typ = perfection(hc, q, t, wrap);
    let mut out = Map::new();
    out.insert("type".into(), s(typ));
    out.insert("via_figure".into(), Value::Null);
    out.insert("via_house".into(), Value::Null);
    out.insert("mover".into(), Value::Null);
    if typ == "none" || typ == "occupation" {
        return Value::Object(out);
    }
    let (fq, ft) = (hc[q], hc[t]);
    match typ {
        "conjunction" => {
            for h in adj(t, wrap) {
                if h != q && hc[h] == fq {
                    out.insert("mover".into(), s("querent"));
                    out.insert("via_house".into(), n(h as i64));
                    out.insert("via_figure".into(), s(&g.name(fq)));
                    return Value::Object(out);
                }
            }
            for h in adj(q, wrap) {
                if h != t && hc[h] == ft {
                    out.insert("mover".into(), s("quesited"));
                    out.insert("via_house".into(), n(h as i64));
                    out.insert("via_figure".into(), s(&g.name(ft)));
                    return Value::Object(out);
                }
            }
        }
        "mutation" => {
            let mut pairs: Vec<(usize, usize)> = (1..12).map(|h| (h, h + 1)).collect();
            if wrap {
                pairs.push((12, 1));
            }
            for (a, b) in pairs {
                if a == q || b == q || a == t || b == t {
                    continue;
                }
                if (hc[a] == fq && hc[b] == ft) || (hc[a] == ft && hc[b] == fq) {
                    out.insert("via_house".into(), ilist(&[a as i64, b as i64]));
                    out.insert(
                        "via_figure".into(),
                        Value::Array(vec![s(&g.name(hc[a])), s(&g.name(hc[b]))]),
                    );
                    return Value::Object(out);
                }
            }
        }
        "translation" => {
            let adj_q: Vec<(usize, u32)> = adj(q, wrap).iter().map(|h| (*h, hc[*h])).collect();
            let adj_t: Vec<(usize, u32)> = adj(t, wrap).iter().map(|h| (*h, hc[*h])).collect();
            let mut shared: Vec<u32> = adj_q
                .iter()
                .map(|(_, f)| *f)
                .filter(|f| *f != fq && *f != ft && adj_t.iter().any(|(_, x)| x == f))
                .collect();
            shared.sort_unstable();
            shared.dedup();
            if let Some(fig) = shared.first() {
                let mut hs: Vec<i64> = adj_q
                    .iter()
                    .chain(adj_t.iter())
                    .filter(|(_, f)| f == fig)
                    .map(|(h, _)| *h as i64)
                    .collect();
                hs.sort_unstable();
                out.insert("via_figure".into(), s(&g.name(*fig)));
                out.insert("via_house".into(), ilist(&hs));
            }
        }
        _ => {}
    }
    Value::Object(out)
}

fn perfection_direction(g: &Geo, hc: &[u32; 13], q: usize, t: usize, wrap: bool) -> Value {
    let typ = perfection(hc, q, t, wrap);
    let mut out = Map::new();
    out.insert("type".into(), s(typ));
    out.insert("conjunctions_all".into(), Value::Array(Vec::new()));
    out.insert("sides".into(), Value::Null);
    out.insert("knowledge_code".into(), Value::Null);
    out.insert("hint_code".into(), Value::Null);
    if typ == "none" {
        return Value::Object(out);
    }
    let (fq, ft) = (hc[q], hc[t]);
    let mut conj: Vec<Value> = Vec::new();
    for h in adj(t, wrap) {
        if h != q && hc[h] == fq {
            conj.push(o(vec![
                ("mover", s("querent")),
                ("house", n(h as i64)),
                ("figure", s(&g.name(fq))),
                ("direction", or_null(side_of(t, h, wrap).map(s))),
                ("relative_to", n(t as i64)),
            ]));
        }
    }
    for h in adj(q, wrap) {
        if h != t && hc[h] == ft {
            conj.push(o(vec![
                ("mover", s("quesited")),
                ("house", n(h as i64)),
                ("figure", s(&g.name(ft))),
                ("direction", or_null(side_of(q, h, wrap).map(s))),
                ("relative_to", n(q as i64)),
            ]));
        }
    }
    out.insert("conjunctions_all".into(), Value::Array(conj));
    if typ == "mutation" {
        out.insert("hint_code".into(), s("venue_clue"));
        return Value::Object(out);
    }
    if typ == "translation" {
        let adj_q: Vec<(usize, u32)> = adj(q, wrap).iter().map(|h| (*h, hc[*h])).collect();
        let adj_t: Vec<(usize, u32)> = adj(t, wrap).iter().map(|h| (*h, hc[*h])).collect();
        let mut shared: Vec<u32> = adj_q
            .iter()
            .map(|(_, f)| *f)
            .filter(|f| *f != fq && *f != ft && adj_t.iter().any(|(_, x)| x == f))
            .collect();
        shared.sort_unstable();
        shared.dedup();
        if let Some(fig) = shared.first() {
            let hq: Vec<usize> = adj_q.iter().filter(|(_, f)| f == fig).map(|(h, _)| *h).collect();
            let ht: Vec<usize> = adj_t.iter().filter(|(_, f)| f == fig).map(|(h, _)| *h).collect();
            let sq = hq.first().and_then(|h| side_of(q, *h, wrap));
            let st = ht.first().and_then(|h| side_of(t, *h, wrap));
            out.insert(
                "sides".into(),
                o(vec![
                    ("querent_side", or_null(sq.map(s))),
                    ("quesited_side", or_null(st.map(s))),
                ]),
            );
            out.insert(
                "knowledge_code".into(),
                or_null(lookup_pair(g, "translation_knowledge", sq, st).map(|c| s(&c))),
            );
        }
    }
    Value::Object(out)
}

/// 以 (a, b) 查 `[[a, b], code]` 型常量表。
fn lookup_pair(
    g: &Geo,
    table: &str,
    a: Option<&str>,
    b: Option<&str>,
) -> Option<String> {
    let (a, b) = (a?, b?);
    for pair in g.tarr(table) {
        let key = pair.get(0)?.as_array()?;
        if key.len() == 2
            && key[0].as_str() == Some(a)
            && key[1].as_str() == Some(b)
        {
            return pair.get(1)?.as_str().map(str::to_string);
        }
    }
    None
}

fn tone_class(g: &Geo, fig: u32) -> &'static str {
    let fd = g.fd(fig);
    let tb = fd
        .get("tone_book")
        .and_then(Value::as_str)
        .filter(|x| !x.is_empty())
        .or_else(|| fd.get("tone").and_then(Value::as_str))
        .unwrap_or("");
    match tb {
        "good" => "good",
        "bad" => "bad",
        _ => "mid",
    }
}

fn court_verdict(g: &Geo, s0: &Shield) -> Value {
    let (rw, lw, jd) = (s0.right_witness, s0.left_witness, s0.judge);
    let combo = [tone_class(g, lw), tone_class(g, jd), tone_class(g, rw)];
    let code = lookup3(g, "court_table", combo);
    o(vec![
        (
            "left",
            o(vec![
                ("figure", s(&g.name(lw))),
                ("tone_class", s(combo[0])),
            ]),
        ),
        (
            "judge",
            o(vec![
                ("figure", s(&g.name(jd))),
                ("tone_class", s(combo[1])),
            ]),
        ),
        (
            "right",
            o(vec![
                ("figure", s(&g.name(rw))),
                ("tone_class", s(combo[2])),
            ]),
        ),
        (
            "combo",
            Value::Array(combo.iter().map(|c| s(c)).collect()),
        ),
        (
            "verdict_code",
            s(code.as_deref().unwrap_or("unlisted")),
        ),
        ("listed", json!(code.is_some())),
        (
            "judge_special",
            or_null(g.tlookup("judge_special", &g.name(jd)).map(|x| s(&x))),
        ),
    ])
}

fn lookup3(g: &Geo, table: &str, combo: [&str; 3]) -> Option<String> {
    for pair in g.tarr(table) {
        let key = pair.get(0)?.as_array()?;
        if key.len() == 3
            && key[0].as_str() == Some(combo[0])
            && key[1].as_str() == Some(combo[1])
            && key[2].as_str() == Some(combo[2])
        {
            return pair.get(1)?.as_str().map(str::to_string);
        }
    }
    None
}

fn time_flow(g: &Geo, s0: &Shield) -> Value {
    o(vec![
        (
            "past",
            o(vec![
                ("role", s("right_witness")),
                ("figure", s(&g.name(s0.right_witness))),
            ]),
        ),
        (
            "present",
            o(vec![
                ("role", s("judge")),
                ("figure", s(&g.name(s0.judge))),
            ]),
        ),
        (
            "future",
            o(vec![
                ("role", s("left_witness")),
                ("figure", s(&g.name(s0.left_witness))),
            ]),
        ),
        ("segmenting", s("tri")),
        (
            "segment_order",
            Value::Array(
                ["right_witness", "judge", "left_witness"]
                    .iter()
                    .map(|x| s(x))
                    .collect(),
            ),
        ),
    ])
}

fn validity(g: &Geo, s0: &Shield, hc: &[u32; 13], q: usize, t: usize, wrap: bool) -> Value {
    let first = s0.mothers[0];
    let fname = g.name(first);
    let mut rules: Vec<Value> = Vec::new();
    for (idx, key) in ["Cauda Draconis", "Rubeus", "Amissio", "Populus"]
        .iter()
        .enumerate()
    {
        let entry = g.tobj("validity_by_first").get(*key);
        let mut code = entry
            .and_then(|e| e.get(0))
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let note = entry
            .and_then(|e| e.get(1))
            .cloned()
            .unwrap_or(Value::Null);
        let hit = fname == *key;
        if hit && *key == "Rubeus" && perfection(hc, q, t, wrap) != "none" {
            code = "deceive_quesited".to_string();
        }
        rules.push(o(vec![
            ("id", n(idx as i64 + 1)),
            ("hit", json!(hit)),
            ("figure", s(key)),
            ("code", if hit { s(&code) } else { Value::Null }),
            ("book_note", note),
        ]));
    }
    let (h1, h11) = (g.name(hc[1]), g.name(hc[11]));
    let hit5 = h1 == "Populus" && h11 == "Rubeus";
    rules.push(o(vec![
        ("id", n(5)),
        ("hit", json!(hit5)),
        ("figure", s("Populus+Rubeus")),
        (
            "code",
            if hit5 {
                s("false_question")
            } else {
                Value::Null
            },
        ),
        ("book_note", Value::Null),
        ("scope", s("chart")),
    ]));
    let any_hit = rules
        .iter()
        .any(|r| r["hit"].as_bool().unwrap_or(false));
    o(vec![
        ("first_figure", s(&fname)),
        ("rules", Value::Array(rules)),
        ("any_hit", json!(any_hit)),
    ])
}

fn tenancy_grade(g: &Geo, fig_element: &str, position_element: &str) -> &'static str {
    if fig_element == position_element {
        return "full";
    }
    let hot = |x: &str| g.tin("hot", x);
    let dry = |x: &str| g.tin("dry", x);
    if hot(fig_element) == hot(position_element) {
        return "assist";
    }
    if dry(fig_element) == dry(position_element) {
        return "stall";
    }
    "weak"
}

fn tenancy(g: &Geo, s0: &Shield, reconciler_fig: Option<u32>) -> Value {
    let mut figs: Vec<Option<u32>> = Vec::new();
    figs.extend(s0.mothers.iter().map(|f| Some(*f)));
    figs.extend(s0.daughters.iter().map(|f| Some(*f)));
    figs.extend(s0.nieces.iter().map(|f| Some(*f)));
    figs.push(Some(s0.right_witness));
    figs.push(Some(s0.left_witness));
    figs.push(Some(s0.judge));
    figs.push(reconciler_fig);
    let elements = g.tarr("tenancy_position_elements");
    let labels = g.tarr("tenancy_position_labels");
    let out: Vec<Value> = figs
        .iter()
        .enumerate()
        .map(|(i, f)| {
            let pe = elements[i].as_str().unwrap_or("");
            let label = labels[i].as_str().unwrap_or("");
            match f {
                None => o(vec![
                    ("position", n(i as i64 + 1)),
                    ("label", s(label)),
                    ("position_element", s(pe)),
                    ("figure", Value::Null),
                    ("figure_element", Value::Null),
                    ("grade", Value::Null),
                ]),
                Some(fig) => {
                    let fe = g.field(*fig, "element_inner");
                    o(vec![
                        ("position", n(i as i64 + 1)),
                        ("label", s(label)),
                        ("position_element", s(pe)),
                        ("figure", s(&g.name(*fig))),
                        ("figure_element", s(fe)),
                        ("grade", s(tenancy_grade(g, fe, pe))),
                    ])
                }
            }
        })
        .collect();
    Value::Array(out)
}

fn shield_tree_with_positions(g: &Geo, s0: &Shield) -> Value {
    let leaf = |f: u32, pos: i64, g: &Geo| {
        o(vec![
            ("figure", n(f as i64)),
            ("name", s(&g.name(f))),
            ("position", n(pos)),
            ("children", Value::Array(Vec::new())),
        ])
    };
    let node = |f: u32, kids: Vec<Value>, g: &Geo| {
        o(vec![
            ("figure", n(f as i64)),
            ("name", s(&g.name(f))),
            ("position", Value::Null),
            ("children", Value::Array(kids)),
        ])
    };
    let n1 = node(
        s0.nieces[0],
        vec![leaf(s0.mothers[0], 1, g), leaf(s0.mothers[1], 2, g)],
        g,
    );
    let n2 = node(
        s0.nieces[1],
        vec![leaf(s0.mothers[2], 3, g), leaf(s0.mothers[3], 4, g)],
        g,
    );
    let n3 = node(
        s0.nieces[2],
        vec![leaf(s0.daughters[0], 5, g), leaf(s0.daughters[1], 6, g)],
        g,
    );
    let n4 = node(
        s0.nieces[3],
        vec![leaf(s0.daughters[2], 7, g), leaf(s0.daughters[3], 8, g)],
        g,
    );
    let rw = node(s0.right_witness, vec![n1, n2], g);
    let lw = node(s0.left_witness, vec![n3, n4], g);
    node(s0.judge, vec![rw, lw], g)
}

fn via_elements(g: &Geo, s0: &Shield) -> Value {
    let tree = shield_tree_with_positions(g, s0);
    let level_names = ["判官", "证", "甥/母层"];
    let lines = g.tobj("via_lines").clone();
    let mut out = Map::new();
    for (key, bit) in lines {
        let bit = bit.as_u64().unwrap_or(0) as u32;
        let line_zh = g.tlookup("via_line_zh", &key).unwrap_or_default();
        if row(s0.judge, bit) != 1 {
            out.insert(
                key,
                o(vec![
                    ("traceable", json!(false)),
                    ("line_zh", s(&line_zh)),
                    ("reason", s("法官此行为双点(阴爻),传本不由此寻源")),
                    ("path", Value::Array(Vec::new())),
                    ("broken_at", Value::Null),
                    ("through", json!(false)),
                    ("terminus", Value::Null),
                ]),
            );
            continue;
        }
        let mut current = tree.clone();
        let mut path = vec![current["name"].as_str().unwrap_or("").to_string()];
        let mut broken_at: Option<String> = None;
        let mut depth = 0usize;
        loop {
            let children = current["children"].as_array().cloned().unwrap_or_default();
            if children.is_empty() {
                break;
            }
            let actives: Vec<&Value> = children
                .iter()
                .filter(|c| row(c["figure"].as_u64().unwrap_or(0) as u32, bit) == 1)
                .collect();
            if actives.len() == 1 {
                current = actives[0].clone();
                path.push(current["name"].as_str().unwrap_or("").to_string());
            } else {
                broken_at = Some(
                    level_names
                        .get(depth)
                        .map(|x| x.to_string())
                        .unwrap_or_else(|| format!("层{depth}")),
                );
                break;
            }
            depth += 1;
        }
        let pos = current["position"].as_i64();
        let through = broken_at.is_none();
        let terminus = if through && pos.is_some() {
            let pos = pos.unwrap();
            o(vec![
                ("position", n(pos)),
                ("side", s(if pos <= 4 { "self" } else { "other" })),
                (
                    "sphere",
                    s(if pos <= 4 { "personal" } else { "interpersonal" }),
                ),
                ("figure", s(current["name"].as_str().unwrap_or(""))),
            ])
        } else {
            Value::Null
        };
        out.insert(
            key,
            o(vec![
                ("traceable", json!(true)),
                ("line_zh", s(&line_zh)),
                ("reason", Value::Null),
                ("path", slist(&path)),
                ("broken_at", or_null(broken_at.map(|x| s(&x)))),
                ("through", json!(through)),
                ("terminus", terminus),
            ]),
        );
    }
    Value::Object(out)
}

fn element_supply(g: &Geo, s0: &Shield, via: &Value) -> Value {
    let mut out = Map::new();
    out.insert(
        "note".into(),
        s("元素之有无、充沛与否皆非吉凶判断,须结合盾图综合考虑"),
    );
    let mut per = Map::new();
    let lines = g.tobj("via_lines").clone();
    for (key, bit) in lines {
        let bit = bit.as_u64().unwrap_or(0) as u32;
        let d_idx = g
            .tobj("element_daughter_index")
            .get(&key)
            .and_then(Value::as_i64)
            .unwrap_or(0) as usize;
        let fig = s0.daughters[d_idx];
        let positions: Vec<i64> = (0..4usize)
            .filter(|k| (fig >> (3 - *k)) & 1 == 1)
            .map(|k| k as i64 + 1)
            .collect();
        let cnt = positions.len();
        let judge_has = row(s0.judge, bit) == 1;
        let source = if judge_has {
            via.get(&key)
                .and_then(|v| v.get("terminus"))
                .cloned()
                .unwrap_or(Value::Null)
        } else {
            Value::Null
        };
        let supply = if source.is_null() {
            Value::Null
        } else if source.get("side").and_then(Value::as_str) == Some("self") {
            s("self_supplied")
        } else {
            s("borrowed")
        };
        per.insert(
            key,
            o(vec![
                ("figure", s(&g.name(fig))),
                ("daughter_index", n(d_idx as i64 + 1)),
                ("shield_position", n(d_idx as i64 + 5)),
                ("active_count", n(cnt as i64)),
                ("mother_positions", ilist(&positions)),
                ("level", s(if cnt >= 3 { "abundant" } else { "scarce" })),
                ("judge_has", json!(judge_has)),
                ("source", source),
                ("supply", supply),
            ]),
        );
    }
    out.insert("elements".into(), Value::Object(per));
    Value::Object(out)
}

fn success(g: &Geo, hc: &[u32; 13], q: usize, t: usize, wrap: bool) -> Value {
    let perf = perfection(hc, q, t, wrap);
    let has = perf != "none";
    let cq = tone_class(g, hc[q]);
    let ct = tone_class(g, hc[t]);
    let key = lookup_pair(g, "success_tone", Some(cq), Some(ct));
    let stem = if has { "occur" } else { "fail" };
    o(vec![
        ("has_perfection", json!(has)),
        ("perfection", s(perf)),
        ("querent_tone", s(cq)),
        ("quesited_tone", s(ct)),
        (
            "code",
            match &key {
                Some(k) => s(&format!("{stem}_{k}")),
                None => s("not_covered"),
            },
        ),
        ("covered", json!(key.is_some())),
        ("caveat", s("只判成否,不判好坏顺逆;须与法官合参,勿滥用")),
    ])
}

fn greek_points(_geo: &Geo, hc: &[u32; 13]) -> Value {
    let f_total: i64 = (1..=12).map(|h| points(hc[h])).sum();
    let s_total: i64 = (1..=12)
        .map(|h| ELEMENT_ROWS.iter().map(|b| row(hc[h], *b) as i64).sum::<i64>())
        .sum();
    o(vec![
        ("fortune_total", n(f_total)),
        (
            "fortune_house",
            n(if f_total % 12 == 0 { 12 } else { f_total % 12 }),
        ),
        ("spirit_total", n(s_total)),
        (
            "spirit_house",
            n(if s_total % 12 == 0 { 12 } else { s_total % 12 }),
        ),
    ])
}

fn shield_triangles(g: &Geo, s0: &Shield) -> Value {
    let seq = s0.sequence();
    let groups: Vec<(i64, [usize; 3])> = g
        .tarr("triangle_groups")
        .iter()
        .enumerate()
        .map(|(i, grp)| {
            let a = grp.as_array().cloned().unwrap_or_default();
            (
                i as i64 + 1,
                [
                    a[0].as_u64().unwrap_or(0) as usize,
                    a[1].as_u64().unwrap_or(0) as usize,
                    a[2].as_u64().unwrap_or(0) as usize,
                ],
            )
        })
        .collect();
    Value::Array(
        groups
            .iter()
            .map(|(idx, grp)| {
                let (a, b, c) = (grp[0], grp[1], grp[2]);
                let (fa, fb, fc) = (seq[a - 1], seq[b - 1], seq[c - 1]);
                o(vec![
                    ("index", n(*idx)),
                    (
                        "base",
                        Value::Array(vec![
                            o(vec![
                                ("position", n(a as i64)),
                                ("figure", s(&g.name(fa))),
                                ("tone_class", s(tone_class(g, fa))),
                            ]),
                            o(vec![
                                ("position", n(b as i64)),
                                ("figure", s(&g.name(fb))),
                                ("tone_class", s(tone_class(g, fb))),
                            ]),
                        ]),
                    ),
                    (
                        "apex",
                        o(vec![
                            ("position", n(c as i64)),
                            ("figure", s(&g.name(fc))),
                            ("tone_class", s(tone_class(g, fc))),
                        ]),
                    ),
                    ("time_flow_note", s("静态以顶卦概括、底卦补充;动态可按时间流三分")),
                ])
            })
            .collect(),
    )
}

fn reconciler_parity(g: &Geo, recon: Option<u32>) -> Value {
    let Some(fig) = recon else {
        return Value::Null;
    };
    let pts = points(fig);
    let parity = if pts % 2 == 0 { "even" } else { "odd" };
    o(vec![
        ("figure", s(&g.name(fig))),
        ("points", n(pts)),
        ("parity", s(parity)),
        (
            "code",
            or_null(g.tlookup("reconciler_parity_code", parity).map(|x| s(&x))),
        ),
        ("basis", s("对应系统奇偶主客观义")),
        ("tradition_note", s("arabic")),
    ])
}

// ── 配置解析（chart.py `_pick`）───────────────────────────────────────
fn pick(g: &Geo, explicit: Option<&str>, profile_value: Option<&str>, allowed: Option<&str>, default: &str) -> String {
    let v = explicit.or(profile_value);
    match v {
        None => default.to_string(),
        Some(v) => match allowed {
            None => v.to_string(),
            Some(table) => {
                if g.tin(table, v) {
                    v.to_string()
                } else if let Some(pv) = profile_value {
                    if g.tin(table, pv) {
                        pv.to_string()
                    } else {
                        default.to_string()
                    }
                } else {
                    default.to_string()
                }
            }
        },
    }
}

fn normalize_mark_style(g: &Geo, v: &str) -> String {
    let v = g
        .tlookup("mark_style_aliases", v)
        .unwrap_or_else(|| v.to_string());
    if g.tin("mark_styles", &v) {
        v
    } else {
        "dots".to_string()
    }
}

// 占星定局乙：每星各抽四个 1..16 的数，求和对十二取余定宫。
fn place_planets_bytwelves(rng: &mut CastRng) -> Value {
    let mut placements = Map::new();
    for planet in ["Sun", "Moon", "Venus", "Mercury", "Saturn", "Jupiter", "Mars", "NorthNode", "SouthNode"] {
        let total: u32 = (0..4).map(|_| rng.randint(1, 16) as u32).sum();
        let remainder = total % 12;
        placements.insert(planet.to_owned(), json!(if remainder == 0 { 12 } else { remainder }));
    }
    Value::Object(placements)
}

// 行星地占自成一盘，与盾牌十二宫的占星落星互不覆盖。
// 子随机源和抽取顺序对应 astrostudy/geomancy/planetary.py。
fn planetary_chart(g: &Geo, first: u32, rng: &mut CastRng, table: &str, nodes: bool, extras: bool) -> Value {
    let asc = g.zodiac_of(first, table);
    let start = SIGN_ZH.iter().position(|(sign, _)| *sign == asc).unwrap_or(0);
    let houses: Vec<Value> = (0..12).map(|i| {
        let (sign, zh) = SIGN_ZH[(start + i) % 12];
        json!({"house": i + 1, "sign": sign, "sign_zh": zh})
    }).collect();
    fn draw(rng: &mut CastRng, planet: &str, zh: &str) -> Value {
        let draws: Vec<u32> = (0..4).map(|_| rng.randint(1, 9) as u32).collect();
        let total: u32 = draws.iter().sum();
        let remainder = total % 12;
        json!({"planet":planet, "planet_zh":zh, "draws":draws, "total":total,
            "house": if remainder == 0 { 12 } else { remainder }})
    }
    let planets: Vec<Value> = [("Sun","太阳"), ("Moon","太阴"), ("Mercury","水星"),
        ("Venus","金星"), ("Mars","火星"), ("Saturn","土星"), ("Jupiter","木星")]
        .iter().map(|(planet, zh)| draw(rng, planet, zh)).collect();
    let node_data = if nodes {
        let north = draw(rng, "NorthNode", "北交");
        let house = north["house"].as_u64().expect("draw house");
        json!({"north":north, "south":{"planet":"SouthNode", "planet_zh":"南交",
            "house":((house - 1 + 6) % 12) + 1, "derived_from":"north_opposite"}})
    } else { Value::Null };
    let extra_data = if extras {
        Value::Array([("Lilith","月孛"), ("Uranus","天王"), ("Neptune","海王"), ("Pluto","冥王")]
            .iter().map(|(planet, zh)| draw(rng, planet, zh)).collect())
    } else { Value::Null };
    json!({"zodiac_table":table, "first_figure":g.name(first), "asc_sign":asc,
        "asc_sign_zh":sign_zh(&asc), "houses":houses, "planets":planets,
        "nodes":node_data, "extras":extra_data, "draw_domain":[1,9,4]})
}

// ── 装配（chart.py compute_reading + webgeomancysrv._build_response）──
/// 地占契约入口：`geomancy`（`/geomancy/reading`）。
pub fn legacy(v: &Validated) -> Result<Value, ContractError> {
    calculate(v, None)
}

pub(crate) fn reference(v: &Validated) -> Result<Value, ContractError> {
    calculate(v, v.options.get("seed").and_then(Value::as_number))
}

fn calculate(v: &Validated, reference_seed: Option<&serde_json::Number>) -> Result<Value, ContractError> {
    let g = geo();

    // 请求 → 内核入参（契约层恒传 castMethod=manual / questionType=custom）
    let question = sanitize_question(
        v.options
            .get("question")
            .and_then(Value::as_str)
            .unwrap_or(""),
    );
    let opt = |key: &str| v.options.get(key).and_then(Value::as_str);
    let opt_bool = |key: &str| v.options.get(key).and_then(Value::as_bool);
    let profile_id = opt("tradition").unwrap_or("european_classical");
    let profile = g.profile(profile_id);
    let resolved_profile_id = profile
        .get("id")
        .and_then(Value::as_str)
        .unwrap_or("european_classical");
    let question_type = opt("questionType").unwrap_or("custom");

    // 显式选项优先，未传时跟随当前传本。
    let pstr = |k: &str| profile.get(k).and_then(Value::as_str);
    let pbool = |k: &str| profile.get(k).and_then(Value::as_bool);
    let g_mark = normalize_mark_style(g, &pick(g, opt("markStyle"), pstr("mark_style"), None, "dots"));
    let g_dir = pick(g, opt("direction"), pstr("direction"), None, "LTR");
    let g_proj = pick(g, opt("houseProjection"), pstr("house_projection"), None, "sequential");
    let g_wrap = opt_bool("wrapHouses").or_else(|| pbool("wrap_houses")).unwrap_or(false);
    let g_recon = opt_bool("reconciler").or_else(|| pbool("reconciler")).unwrap_or(true);
    let g_rmode = pick(g, opt("reconcilerMode"), pstr("reconciler_mode"), None, "judge_first_mother");
    let g_halt = opt_bool("haltEnabled").unwrap_or(true);
    let g_comp = pick(g, opt("compoundMode"), pstr("compound_mode"), None, "inverse");
    let g_nums = pick(g, opt("numberSystem"), pstr("number_system"), None, "points");
    let g_chart = pick(g, None, pstr("chart"), None, "shield+house");
    let g_hsys = pick(g, opt("houseSystem"), pstr("house_system"), Some("house_systems"), "whole_sign");
    let g_asc = pick(g, opt("ascSource"), pstr("asc_source"), Some("asc_sources"), "h1_figure");
    let g_names = pick(g, opt("namesSystem"), pstr("names"), None, "latin");
    let g_parity = pick(g, opt("parityScope"), pstr("parity_scope"), Some("parity_scopes"), "shield16");
    let g_place = pick(g, opt("housePlacement"), pstr("house_placement"), Some("house_placements"), "sequential");
    let g_pchart = opt_bool("planetaryChart").or_else(|| pbool("planetary_chart")).unwrap_or(false);
    let g_pczod = opt("planetaryChartZodiac").or_else(|| pstr("planetary_chart_zodiac"))
        .filter(|v| matches!(*v, "classical" | "planetary_alt")).unwrap_or("classical");
    let g_pcnodes = opt_bool("planetaryChartNodes").or_else(|| pbool("planetary_chart_nodes")).unwrap_or(false);
    let g_pcextras = opt_bool("planetaryChartExtras").or_else(|| pbool("planetary_chart_extras")).unwrap_or(false);
    let zsys = pick(g, opt("zodiacSystem"), pstr("zodiac_system"), None, "classical");
    let scope = pick(g, opt("readingScope"), pstr("reading_scope"), None, "L3");

    // ── 起卦（random_source.make_rng: manual → Random(seed)）──
    let cast_numbers = cast_numbers(v);
    let cast_method = v.options.get("castMethod").and_then(Value::as_str)
        .unwrap_or(if cast_numbers.is_some() { "numbers" } else { "manual" });
    let (seed, mut rng) = if let Some((record, rng)) = opt("seed").and_then(CastRng::from_entropy) {
        (json!(record), rng)
    } else if let Some(seed) = reference_seed {
        let rng = CastRng::from_reference_integer(seed).map_err(ContractError::Engine)?;
        (Value::Number(seed.clone()), rng)
    } else if let Some(seed) = v.options.get("seed").and_then(Value::as_i64) {
        let seed = seed.min(g.tables["seed_max"].as_i64().unwrap_or(i32::MAX as i64));
        (json!(seed), CastRng::legacy(seed))
    } else if matches!(cast_method, "rng" | "dice" | "sand" | "coins" | "tablets") {
        let (record, rng) = CastRng::system_record(GEOMANCY_ENTROPY_BYTES).map_err(ContractError::Engine)?;
        (json!(record), rng)
    } else {
        let seed = 19_900_101;
        (json!(seed), CastRng::legacy(seed))
    };
    let shield = match &cast_numbers {
        Some(nums) if nums.len() == 16 => Shield::from_numbers(nums).expect("16 数"),
        _ => Shield::cast(&mut rng),
    };
    let hc = house_chart(&shield, &g_place);
    let q_house = 1usize;
    let explicit_house = v.options.get("quesitedHouse").and_then(Value::as_u64).map(|value| value as usize);
    let t_house = explicit_house.unwrap_or_else(|| g.question_house(question_type).clamp(1, 12) as usize);
    let indicators_coincide = q_house == t_house;
    // 转宫将该宫作为问者指示星，影响调和者及其派生判读。
    let turn_to = v.options.get("turnTo").and_then(Value::as_u64).map(|value| value as usize);
    let recon_house: Option<usize> = if g_rmode == "judge_querent_significator" {
        Some(turn_to.unwrap_or(q_house))
    } else {
        None
    };
    let recon_other = match recon_house {
        Some(h) => hc[h],
        None => shield.mothers[0],
    };
    let recon_fig = shield.judge ^ recon_other;
    let recon_coincides = g_rmode == "judge_querent_significator" && recon_other == shield.mothers[0];
    let halted = g_halt
        && profile
            .get("halt_on_first_mother")
            .and_then(Value::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(Value::as_str)
                    .any(|x| x == g.name(shield.mothers[0]))
            })
            .unwrap_or(false);

    // ── 占星定局 ──
    // 参考端仅在乙式落星时先抽取一个子源，再依次抽上升与独立行星盘子源。
    let by_twelves = if g_proj == "astro_bytwelves" {
        let mut child = rng.fork(32);
        Some(place_planets_bytwelves(&mut child))
    } else { None };
    let real_requested = g_asc == "real_chart" || g_proj == "real_ephemeris";
    let (real_chart, real_placement) = if real_requested {
        real::calculate(v, g_hsys == "quadrant", g_proj == "real_ephemeris")
    } else { (None, None) };
    let mut asc_rng = rng.fork(8);
    let asc = ascendant_from_source(g, &hc, &zsys, &g_asc, &mut asc_rng, shield.judge, real_chart.as_ref());
    // The reference takes this seed after the ascendant child, only when enabled.
    let planetary = if g_pchart {
        let mut child = rng.fork(96);
        Some(planetary_chart(g, shield.mothers[0], &mut child, g_pczod, g_pcnodes, g_pcextras))
    } else { None };
    let asc_sign = asc
        .get("sign")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let asc_sign_h1 = g.zodiac_of(hc[1], &zsys);
    let signs_block = house_signs(g, &asc_sign, &g_hsys, if g_asc == "real_chart" { real_chart.as_ref() } else { None });
    let mut erection = asc;
    for (k, val) in signs_block.as_object().cloned().unwrap_or_default() {
        erection.insert(k, val);
    }
    let sign_by_house: HashMap<usize, String> = signs_block["signs"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|x| {
                    Some((
                        x["house"].as_u64()? as usize,
                        x["sign"].as_str()?.to_string(),
                    ))
                })
                .collect()
        })
        .unwrap_or_default();

    // ── 十二宫 ──
    let fig = |f: u32| fig_dict(g, f, &zsys, &g_nums, &g_names);
    let mut houses: Vec<Value> = Vec::new();
    for h in 1..=12usize {
        let f = hc[h];
        let mut roles: Vec<Value> = Vec::new();
        if h == q_house {
            roles.push(s("querent"));
        }
        if h == t_house {
            roles.push(s("quesited"));
        }
        let hm = g.house_meaning(h);
        let nat = hm
            .and_then(|m| m.get("sign"))
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let sign = sign_by_house
            .get(&h)
            .cloned()
            .unwrap_or_else(|| nat.clone());
        let reading = g
            .house_reading(&g.name(f), h)
            .map(|x| s(x))
            .unwrap_or(Value::Null);
        let vedic = vedic_overlay(g, f, Some(h));
        houses.push(o(vec![
            ("house", n(h as i64)),
            ("figure", fig(f)),
            ("roles", Value::Array(roles)),
            ("reading", reading),
            (
                "nameZh",
                or_null(hm.and_then(|m| m.get("latin")).cloned()),
            ),
            (
                "topicsZh",
                or_null(hm.and_then(|m| m.get("theme")).cloned()),
            ),
            (
                "topicsDetailZh",
                or_null(hm.and_then(|m| m.get("theme_detail")).cloned()),
            ),
            ("sign", s(&sign)),
            ("signZh", s(&sign_zh(&sign))),
            ("naturalSign", s(&nat)),
            ("naturalSignZh", s(&sign_zh(&nat))),
            ("ruler", or_null(hm.and_then(|m| m.get("ruler")).cloned())),
            ("element", or_null(hm.and_then(|m| m.get("element")).cloned())),
            (
                "bhava",
                or_null(vedic.get("bhava_sanskrit").cloned()),
            ),
            ("bhavaZh", or_null(vedic.get("bhava_zh").cloned())),
        ]));
    }

    // ── 技法（26 门）──
    let mut rd = Map::new();
    rd.insert("perfection".into(), s(perfection(&hc, q_house, t_house, g_wrap)));
    rd.insert(
        "perfection_by_aspect".into(),
        perfection_by_aspect(g, &hc, q_house, t_house, g_wrap),
    );
    rd.insert("aspect".into(), s(aspect(q_house, t_house)));
    rd.insert(
        "prohibition".into(),
        or_null(prohibition(g, &hc, q_house, t_house, g_wrap).map(|h| n(h as i64))),
    );
    let pairs: Vec<Value> = g
        .tarr("paired_houses")
        .iter()
        .map(|p| {
            let a = p[0].as_u64().unwrap_or(0) as usize;
            let b = p[1].as_u64().unwrap_or(0) as usize;
            o(vec![
                ("pair", ilist(&[a as i64, b as i64])),
                ("type", s(company(g, &hc, a, b, &g_comp))),
            ])
        })
        .collect();
    rd.insert("company".into(), Value::Array(pairs));
    rd.insert("points_parity".into(), points_parity(g, &hc, &shield, &g_parity));
    rd.insert("timing".into(), timing(g, &hc, t_house));
    rd.insert("triplicities".into(), triplicities(g, t_house));
    rd.insert("via_puncti".into(), via_puncti(g, &shield));
    rd.insert(
        "natural_cosignificator".into(),
        natural_cosignificator(g, shield.judge),
    );
    rd.insert("locus_querent".into(), locus(g, &hc, q_house));
    rd.insert("locus_quesited".into(), locus(g, &hc, t_house));
    rd.insert("motus".into(), motus(g, &hc));
    rd.insert("shield_triads".into(), shield_triads(g, &shield));
    rd.insert(
        "perfection_detail".into(),
        perfection_detail(g, &hc, q_house, t_house, g_wrap),
    );
    rd.insert(
        "perfection_direction".into(),
        perfection_direction(g, &hc, q_house, t_house, g_wrap),
    );
    rd.insert("court_verdict".into(), court_verdict(g, &shield));
    rd.insert("time_flow".into(), time_flow(g, &shield));
    rd.insert(
        "validity".into(),
        validity(g, &shield, &hc, q_house, t_house, g_wrap),
    );
    rd.insert(
        "tenancy".into(),
        tenancy(g, &shield, if g_recon { Some(recon_fig) } else { None }),
    );
    let via = via_elements(g, &shield);
    rd.insert("via_elements".into(), via.clone());
    rd.insert("success".into(), success(g, &hc, q_house, t_house, g_wrap));
    rd.insert("greek_points".into(), greek_points(g, &hc));
    rd.insert("shield_triangles".into(), shield_triangles(g, &shield));
    rd.insert(
        "reconciler_parity".into(),
        reconciler_parity(g, if g_recon { Some(recon_fig) } else { None }),
    );
    rd.insert("element_supply".into(), element_supply(g, &shield, &via));

    // ── settings ──
    let mut settings = o(vec![
        ("mark_style", s(&g_mark)),
        ("direction", s(&g_dir)),
        ("house_projection", s(&g_proj)),
        ("wrap_houses", json!(g_wrap)),
        ("reconciler", json!(g_recon)),
        ("reconciler_mode", s(&g_rmode)),
        ("halt_enabled", json!(g_halt)),
        ("compound_mode", s(&g_comp)),
        ("number_system", s(&g_nums)),
        ("chart_mode", s(&g_chart)),
        ("cast_method", s(cast_method)),
        ("house_system", s(&g_hsys)),
        ("asc_source", s(&g_asc)),
        ("names_system", s(&g_names)),
        ("parity_scope", s(&g_parity)),
        ("house_placement", s(&g_place)),
        ("cast_numbers", or_null(cast_numbers.map(|v| ilist(&v)))),
        ("planetary_chart", json!(g_pchart)),
        ("planetary_chart_zodiac", s(g_pczod)),
        ("planetary_chart_nodes", json!(g_pcnodes)),
        ("planetary_chart_extras", json!(g_pcextras)),
        ("quesited_house", n(t_house as i64)),
        ("quesited_house_explicit", json!(explicit_house.is_some())),
        ("indicators_coincide", json!(indicators_coincide)),
        ("reconciler_house", or_null(recon_house.map(|h| n(h as i64)))),
        ("reconciler_modes_coincide", json!(recon_coincides)),
    ]);

    if real_requested {
        let settings = settings.as_object_mut().expect("settings object");
        settings.insert("real_chart_requested".into(), json!(true));
        settings.insert("real_chart_available".into(), json!(real_chart.is_some()));
    }

    // ── reading ──
    let mut reading = Map::new();
    reading.insert("questionType".into(), s(question_type));
    reading.insert("primaryHouse".into(), n(t_house as i64));
    reading.insert("querentHouse".into(), n(q_house as i64));
    reading.insert("ascendantSign".into(), s(&asc_sign));
    reading.insert("ascendantSignZh".into(), s(&sign_zh(&asc_sign)));
    reading.insert("ascendantSignH1".into(), s(&asc_sign_h1));
    reading.insert("ascendantFigure".into(), fig(shield.mothers[0]));
    reading.insert("zodiacSystem".into(), s(&zsys));
    reading.insert("readingScope".into(), s(&scope));
    reading.insert("haltedOnFirstMother".into(), json!(halted));
    reading.insert(
        "motherFigures".into(),
        Value::Array(shield.mothers.iter().map(|f| fig(*f)).collect()),
    );
    reading.insert(
        "daughterFigures".into(),
        Value::Array(shield.daughters.iter().map(|f| fig(*f)).collect()),
    );
    reading.insert(
        "nieceFigures".into(),
        Value::Array(shield.nieces.iter().map(|f| fig(*f)).collect()),
    );
    reading.insert("rightWitness".into(), fig(shield.right_witness));
    reading.insert("leftWitness".into(), fig(shield.left_witness));
    let mut figures16: Vec<Value> = shield.sequence().iter().map(|f| fig(*f)).collect();
    figures16.extend([fig(shield.right_witness), fig(shield.left_witness), fig(shield.judge)]);
    if g_recon { figures16.push(fig(recon_fig)); }
    reading.insert("figures16".into(), Value::Array(figures16));
    reading.insert("judge".into(), fig(shield.judge));
    reading.insert("reconciler".into(), if g_recon { fig(recon_fig) } else { Value::Null });
    reading.insert("houses".into(), Value::Array(houses));
    reading.insert("technique".into(), Value::Object(rd));
    if let Some(dq) = turn_to {
        let dt = ((dq - 1) + (t_house - 1)) % 12 + 1;
        reading.insert("derived".into(), o(vec![
            ("turn_to", n(dq as i64)),
            ("derived_querent_house", n(dq as i64)),
            ("derived_quesited_house", n(dt as i64)),
            ("perfection", s(perfection(&hc, dq, dt, g_wrap))),
            ("perfection_by_aspect", perfection_by_aspect(g, &hc, dq, dt, g_wrap)),
            ("aspect", s(aspect(dq, dt))),
            ("prohibition", or_null(prohibition(g, &hc, dq, dt, g_wrap).map(|h| n(h as i64)))),
            ("timing", timing(g, &hc, dt)),
            ("figure", fig_obj(g, hc[dt], &g_nums, &g_names)),
        ]));
    }
    let place_from_chart = g_proj == "astro_from_chart"
        || (g_proj == "real_ephemeris" && real_placement.is_none())
        || (scope == "L4" && !v.options.contains_key("houseProjection")
            && !matches!(g_proj.as_str(), "astro_bytwelves" | "real_ephemeris"));
    reading.insert("planetPlacement".into(), if place_from_chart {
        place_planets(g, &hc)
    } else { Value::Object(Map::new()) });
    if g_chart == "buyut" {
        let overview: Vec<Value> = [
            ("right_witness", shield.right_witness), ("left_witness", shield.left_witness),
            ("judge", shield.judge), ("reconciler", shield.reconciler),
        ].iter().map(|(role, figure)| o(vec![
            ("role", s(role)), ("figure", fig_obj(g, *figure, &g_nums, &g_names)),
        ])).collect();
        reading.insert("buyut".into(), o(vec![
            ("read_order", ilist(&(1..=12).rev().collect::<Vec<i64>>())),
            ("daira_order", ilist(&(0..16).collect::<Vec<i64>>())),
            ("overview", Value::Array(overview)),
            ("note", s("前十二图入十二宫,余四图作总览;宫序自右向左读。")),
        ]));
    }
    if g_chart == "sikidy" {
        reading.insert("sikidy".into(), sikidy::cast(g, &mut rng));
    }
    if g_chart == "ifa" {
        reading.insert("ifa".into(), ifa::cast(g, &mut rng, &g_nums, &g_names));
        reading.insert("culturalNotice".into(), ifa::notice());
        reading.insert("structuralOnly".into(), json!(true));
        reading.insert("technique".into(), json!({"structural_only":true,
            "note":"结构对照模式不产出地占判读。"}));
    }
    if g_chart == "hakata" {
        // The reference casts the four tablets from the parent RNG only after
        // the optional by-twelves, ascendant, and planetary child seeds.
        let bits: Vec<u32> = (0..4).map(|_| rng.below(2) as u32).collect();
        let number = bits.iter().fold(0, |value, bit| (value << 1) | bit);
        let data = raw_hakata();
        let tablets: Vec<Value> = data["tablets"].as_array().expect("hakata tablets")
            .iter().zip(&bits).map(|(tablet, bit)| json!({
                "id": tablet["id"], "label": tablet["label"], "open": *bit == 1,
            })).collect();
        let cast = &data["casts"][number.to_string()];
        reading.insert("hakata".into(), json!({
            "tablets": tablets, "bits": bits, "int": number,
            "figure": cast["figure"], "figure_zh": cast["figure_zh"],
            "tone": cast["tone"], "reading": cast["reading"], "orientation": data["orientation"],
        }));
    }
    reading.insert("profileId".into(), s(resolved_profile_id));
    reading.insert("seed".into(), seed);
    reading.insert("settings".into(), settings);
    reading.insert("astroErection".into(), Value::Object(erection));
    reading.insert("question".into(), s(&question));
    if let (Some(chart), Some(placement)) = (&real_chart, real_placement) {
        reading.insert("planetPlacementReal".into(), placement);
        reading.insert("realChart".into(), chart.response());
    }
    if let Some(value) = by_twelves { reading.insert("planetPlacementByTwelves".into(), value); }
    if let Some(value) = planetary { reading.insert("planetaryChart".into(), value); }

    // ── 目录 / 流派 / 技法清单 ──
    Ok(o(vec![
        ("reading", Value::Object(reading)),
        ("squareSvg", s("")),
        ("wheelSvg", s("")),
        ("figures", figures_catalog(g, &zsys, &g_nums, &g_names)),
        ("questionTypes", question_types(g)),
        ("traditions", traditions(g)),
        ("aiPrompt", s("")),
    ]))
}

fn sanitize_question(raw: &str) -> String {
    let text = raw.trim();
    let replaced: String = text
        .chars()
        .filter(|c| *c != '<' && *c != '>')
        .map(|c| if c == '&' { '＆' } else { c })
        .collect();
    replaced.chars().take(200).collect()
}

fn cast_numbers(v: &Validated) -> Option<Vec<i64>> {
    v.options.get("castNumbers").and_then(Value::as_str).and_then(crate::parse_geomancy_cast_numbers)
}

/// `_figure_catalog`：16 图全字段目录（遍历序 = figures.json 键序）。
fn figures_catalog(g: &Geo, zodiac_system: &str, number_system: &str, names_system: &str) -> Value {
    Value::Array(
        g.order
            .iter()
            .map(|i| fig_dict(g, *i, zodiac_system, number_system, names_system))
            .collect(),
    )
}

fn question_types(g: &Geo) -> Value {
    Value::Array(
        g.tarr("qtypes")
            .iter()
            .map(|pair| {
                let key = pair[0].as_str().unwrap_or("");
                o(vec![
                    ("key", s(key)),
                    ("label", s(pair[1].as_str().unwrap_or(""))),
                    ("primaryHouse", n(g.question_house(key))),
                ])
            })
            .collect(),
    )
}

fn traditions(g: &Geo) -> Value {
    Value::Array(
        g.profiles
            .iter()
            .filter_map(Value::as_object)
            .map(|p| {
                let id = p.get("id").and_then(Value::as_str).unwrap_or("");
                o(vec![
                    ("id", s(id)),
                    (
                        "label",
                        s(p.get("label")
                            .and_then(Value::as_str)
                            .unwrap_or(id)),
                    ),
                ])
            })
            .collect(),
    )
}

/// Build the reference 16-figure catalogue without casting a reading.
/// Empty system strings inherit the selected profile's original defaults.
pub fn reference_catalogue(profile_id: &str, zodiac: &str, number: &str, names: &str) -> Value {
    let g = geo();
    let profile = g.profile(profile_id);
    let default = |key: &str, fallback: &str| {
        profile.get(key).and_then(Value::as_str).filter(|value| !value.is_empty())
            .unwrap_or(fallback).to_string()
    };
    let zodiac = if zodiac.is_empty() { default("zodiac_system", "classical") } else { zodiac.to_string() };
    let number = if number.is_empty() { default("number_system", "points") } else { number.to_string() };
    let names = if names.is_empty() { default("names", "latin") } else { names.to_string() };
    json!({
        "figures": figures_catalog(g, &zodiac, &number, &names),
        "traditions": traditions(g),
    })
}

#[cfg(test)]
mod tests {
    /// 金标 18 例：`cargo test -p xuanyu-engine geomancy_goldens`
    #[test]
    fn geomancy_goldens() {
        crate::goldens::assert_kind("geomancy");
    }

    #[test]
    fn unknown_tradition_falls_back_to_resolved_profile_id() {
        let input = serde_json::json!({
            "tradition": "madagascar_sikidy",
            "castMethod": "manual",
            "seed": 42,
        });
        let result = crate::mancy_reference_api::calculate("geomancy", &input).expect("reading");
        assert_eq!(
            result["reading"]["profileId"].as_str(),
            Some("european_classical")
        );
    }
}
