//! 原版 Windows astroextra 引擎移植 —— `astropy/astrostudy/astroextra.py`
//! (sha256 `be1390bb70b4132a3c1b24496b6002e96c2de70aeeb263e8be140b232fef377b`, 2614 行)。
//!
//! 逐函数对照移植（两端点）：
//!   * `analyze_chart` 族：`detect_patterns` / `distribution` / `almuten_table` / `extra_lots` /
//!     `fixed_star_hits` / `compute_classical_patterns` / `compute_accidental_dignity` /
//!     `compute_bonification` / `compute_aspect_dynamics` / `compute_topic_almuten` /
//!     `compute_planetary_hours` / `compute_egyptian_calendar` / `compute_babylonian_stars`
//!     （含其依赖：flatlib `essential.getInfo`（界/旺/三分/面/落/陷）、`Temperament` 因子、
//!     `arabicparts` 33 点、`FixedStar.orb()` 星等轨、`props.object` 均速/容许度/元素表）。
//!   * `build_ephemeris` 族：`refine_crossing` / `calc_daily_positions` / `calc_ingresses` /
//!     `calc_stations` / `calc_lunar_phases` / `calc_eclipses`（含 `_syzygy_near` / `eclipse_type` /
//!     `_eclipse_band`）/ `calc_transit_aspects` / `calc_rise_set` / `calc_phenomena` / `calc_heliacal`。
//!
//! 数值全部真算：本命点取本仓既有原生 PerChart 管线（`astro_engine::compute_western_chart`，
//! 与 flatlib Chart 同款 Swiss 调用），宫内/界/旺/三分/面/星等轨逐表照抄 flatlib 源；恒星/偕日/
//! 升落/现象/日月食/行运求根全部走 Swiss Ephemeris（本模块新增的 FFI 仅做声明，既有文件不改）。
//!
//! Python 语义保真点：
//!   * `x % 360` 为地板取模 → `py_mod`；
//!   * `round(x, n)` 为十进制半数取偶 → `crate::acg_engine::py_round`；
//!   * `int(round(x))`（巴比伦 finger）同用 py_round；
//!   * dict 迭代序（`LIST_SEVEN_PLANETS` / `DIGNITY_SCORES` / `by_sign`）逐处保留插入序。
//!
//! 金标验收：`web/tests/fixtures/astroextra-original-source-oracle.json`（60 analysis 例 + 8 ephemeris 例，
//! 未改动原版 Python 直执行产出），逐例逐字段比对见 `astroextra_goldens.rs`。绝不按例硬编码。

use xuanyu_ephe as ephemeris;
use xuanyu_ephe::EphemerisSession;
// 相位轨体系的三张表在参考侧只有一份（flatlib `aspects.py`），复用 election_scan_support
// 的移植件，避免在 temperament 里再写第二份拷贝。
use crate::election_scan_support::{BY_ASPECT_ORBS, LUM_BONUS_IDS, MAX_MINOR_ASP_ORB};
use serde_json::{json, Map, Value};
use std::os::raw::{c_char, c_double, c_int};

/// 被移植原版引擎的源文件 sha256（`astropy/astrostudy/astroextra.py`）——金标 meta 必须与之一致。
pub const ASTROEXTRA_ENGINE_SOURCE_SHA256: &str =
    "be1390bb70b4132a3c1b24496b6002e96c2de70aeeb263e8be140b232fef377b";

// ── 本模块新增的 FFI 声明（既有 `ephemeris.rs` 函数一律不改、不重复定义）────────────────
extern "C" {
    fn swe_rise_trans(
        jd: c_double,
        body: c_int,
        star: *mut c_char,
        epheflag: c_int,
        rsmi: c_int,
        geo: *mut c_double,
        pressure: c_double,
        temperature: c_double,
        result: *mut c_double,
        err: *mut c_char,
    ) -> c_int;
    fn swe_pheno_ut(
        jd: c_double,
        body: c_int,
        flags: c_int,
        attr: *mut c_double,
        err: *mut c_char,
    ) -> c_int;
    fn swe_heliacal_ut(
        jd: c_double,
        geo: *mut c_double,
        atmosphere: *mut c_double,
        observer: *mut c_double,
        object: *mut c_char,
        event_type: c_int,
        flags: c_int,
        result: *mut c_double,
        err: *mut c_char,
    ) -> c_int;
    #[allow(dead_code)]
    fn swe_day_of_week(jd: c_double) -> c_int;
}

// ── 原版模块常量（astroextra.py 21-81 行 + flatlib const/props）──────────────────────────
pub const SIGN_NAMES: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
    "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
const EVENT_PLANETS: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
];
pub const SEVEN_PLANETS: [&str; 7] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
];
const LIST_OBJECTS: [&str; 24] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
    "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
    "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
];
/// flatlib `LIST_MIDDLE_POINTS`（chart_points 剔除）。
const MIDDLE_POINTS: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];
/// flatlib `chart.angles` 顺序（sweHouses 构造序：Asc, Desc, MC, IC）。
const ANGLE_ORDER: [&str; 4] = ["Asc", "Desc", "MC", "IC"];
/// astroextra `MAJOR_ASPECTS`（detect_patterns 用，非星盘容差）。
const MAJOR_ASPECTS: [(&str, f64, f64); 6] = [
    ("Conjunction", 0.0, 8.0),
    ("Sextile", 60.0, 4.0),
    ("Square", 90.0, 6.0),
    ("Trine", 120.0, 6.0),
    ("Quincunx", 150.0, 3.0),
    ("Opposition", 180.0, 8.0),
];
fn sign_element(sign: &str) -> Option<&'static str> {
    Some(match sign {
        "Aries" | "Leo" | "Sagittarius" => "Fire",
        "Taurus" | "Virgo" | "Capricorn" => "Earth",
        "Gemini" | "Libra" | "Aquarius" => "Air",
        "Cancer" | "Scorpio" | "Pisces" => "Water",
        _ => return None,
    })
}
fn sign_mode(sign: &str) -> Option<&'static str> {
    Some(match sign {
        "Aries" | "Cancer" | "Libra" | "Capricorn" => "Cardinal",
        "Taurus" | "Leo" | "Scorpio" | "Aquarius" => "Fixed",
        "Gemini" | "Virgo" | "Sagittarius" | "Pisces" => "Mutable",
        _ => return None,
    })
}
/// astroextra `HOUSE_SCORES`（House1..12）。
const HOUSE_SCORES: [i64; 12] = [12, 6, 3, 9, 7, 1, 10, 4, 5, 11, 8, 2];
/// astroextra `DIGNITY_SCORES`：迭代序即计分键序（同分取先出现者）。
const DIGNITY_SCORES: [(&str, i64); 7] = [
    ("ruler", 5), ("exalt", 4), ("dayTrip", 3), ("nightTrip", 3),
    ("partTrip", 3), ("term", 2), ("face", 1),
];
/// flatlib `props.object.meanMotion`（度/日）。
fn mean_motion(id: &str) -> Option<f64> {
    Some(match id {
        "Sun" | "Mercury" | "Venus" => 0.9833,
        "Moon" | "North Node" | "South Node" | "Dark Moon" => 13.1833,
        "Mars" => 0.5166,
        "Jupiter" => 0.0833,
        "Saturn" => 0.0333,
        "Uranus" => 0.001,
        "Neptune" => 0.0001,
        "Pluto" | "Chiron" | "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta"
        | "Intp_Apog" | "Intp_Perg" => 0.00001,
        "Purple Clouds" => 0.0357,
        "Syzygy" => 0.0,
        "MoonSun" | "SaturnMars" | "JupiterVenus" => 0.00001,
        _ => return None,
    })
}
/// flatlib `props.object.orb`（逐星容许度；请求级 orbs/orbScale 覆盖在其上）。
fn object_orb(id: &str) -> Option<f64> {
    Some(match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" | "Mars" => 8.0,
        "Jupiter" | "Saturn" => 9.0,
        "Uranus" | "Neptune" | "Pluto" | "Chiron" => 5.0,
        "North Node" | "South Node" => 12.0,
        "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta" => 3.0,
        "Dark Moon" | "Purple Clouds" | "Syzygy" | "Pars Fortuna" | "Asc" | "Desc" | "MC"
        | "IC" | "Intp_Apog" | "Intp_Perg" | "MoonSun" | "SaturnMars" | "JupiterVenus" => 0.0,
        // flatlib 对 33 阿拉伯点逐一列 0；未列出的点回退 0（与 props.object.orb 缺失键的
        // KeyError 等价——调用方 _wheel_orb/ isAspecting 均有 try/except 兜底）。
        _ => return None,
    })
}
/// flatlib `props.object.element`（七政）。
fn planet_element(id: &str) -> Option<&'static str> {
    Some(match id {
        "Saturn" => "Earth",
        "Jupiter" => "Air",
        "Mars" | "Sun" => "Fire",
        "Venus" => "Air",
        "Mercury" => "Earth",
        "Moon" => "Water",
        _ => return None,
    })
}
/// flatlib `props.sign.sunseason`（座序 → 季，每三座一季）。
fn sign_sunseason(sign: &str) -> Option<&'static str> {
    Some(match sign {
        "Aries" | "Taurus" | "Gemini" => "Spring",
        "Cancer" | "Leo" | "Virgo" => "Summer",
        "Libra" | "Scorpio" | "Sagittarius" => "Autumn",
        "Capricorn" | "Aquarius" | "Pisces" => "Winter",
        _ => return None,
    })
}
fn sunseason_element(season: &str) -> &'static str {
    match season {
        "Spring" => "Air",
        "Summer" => "Fire",
        "Autumn" => "Earth",
        _ => "Water",
    }
}
fn moonphase_element(phase: &str) -> &'static str {
    match phase {
        "First Quarter" => "Air",
        "Second Quarter" => "Fire",
        "Third Quarter" => "Earth",
        _ => "Water",
    }
}
/// flatlib `props.sign.element`（座序 Fire/Earth/Air/Water 循环）。
fn sign_element_by_order(sign: &str) -> Option<&'static str> {
    let index = SIGN_NAMES.iter().position(|s| *s == sign)?;
    Some(["Fire", "Earth", "Air", "Water"][index % 4])
}
/// perchart `ARCUS_VISIONIS`（只有五星；日月不判相）。
fn arcus_visionis(id: &str) -> Option<f64> {
    Some(match id {
        "Mercury" => 10.0,
        "Venus" => 5.0,
        "Mars" => 11.5,
        "Jupiter" => 10.0,
        "Saturn" => 11.0,
        _ => return None,
    })
}
/// perchart `setupJoy` 的喜乐宫（整宫序）。
fn joy_house(id: &str) -> Option<i64> {
    Some(match id {
        "Mercury" => 1,
        "Moon" => 3,
        "Venus" => 5,
        "Mars" => 6,
        "Sun" => 9,
        "Jupiter" => 11,
        "Saturn" => 12,
        _ => return None,
    })
}
/// astroextra `_BEHENIAN_NATURE`（15 比尼星性质）。
fn behenian_nature(id: &str) -> &'static str {
    match id {
        "Algol" => "土·木",
        "Alcyone" => "月·火",
        "Aldebaran" => "火",
        "Capella" => "火·水",
        "Sirius" => "木·火",
        "Procyon" => "水·火",
        "Regulus" => "火·木",
        "Algorab" => "火·土",
        "Spica" => "金·水",
        "Arcturus" => "火·木",
        "Alphecca" => "金·水",
        "Antares" => "火·木",
        "Vega" => "金·水",
        "Deneb Algedi" => "土·木",
        "Fomalhaut" => "金·水",
        _ => "",
    }
}
/// astroextra `_ROYAL_WATCHER`（四王者星守望方位）。
fn royal_watcher(id: &str) -> &'static str {
    match id {
        "Aldebaran" => "东",
        "Regulus" => "北",
        "Antares" => "西",
        "Fomalhaut" => "南",
        _ => "",
    }
}
/// astroextra `_LOT_CATEGORY`（题别归类；未列者「其它」）。
fn lot_category(id: &str) -> &'static str {
    match id {
        "Pars Spirit" | "Pars Fortuna" | "Pars Faith" | "Pars Life" | "Pars Radix" => "核心",
        "Pars Substance" => "财帛",
        "Pars Father" | "Pars Mother" | "Pars Brothers" | "Pars Sons" => "亲属",
        "Pars Wedding [Male]" | "Pars Wedding [Female]" => "婚配",
        "Pars Diseases" | "Pars Death" => "疾厄",
        "Pars Travel" => "行旅",
        "Pars Friends" | "Pars Enemies" => "人际",
        "Pars Saturn" | "Pars Jupiter" | "Pars Mars" | "Pars Venus" | "Pars Mercury" => "行星点",
        "Pars Horsemanship" => "事务",
        "Pars Eros" | "Pars Necessity" | "Pars Courage" | "Pars Victory" | "Pars Nemesis" => "七点",
        _ => "其它",
    }
}
/// flatlib `const.LIST_FIXED_STARS` 67 项名录（id, 中文名, Swiss 检索名, 星等）。
/// 星等与 `swisseph.fixstar_mag(...)[0]` 逐条相等（源表；非金标倒推）。
const FIXED_STAR_ROSTER: [(&str, &str, &str, f64); 67] = [
    ("Algenib", "壁宿一", "Algenib,gaPeg", 2.84),
    ("Alpheratz", "壁宿二", "Alpheratz,alAnd", 2.06),
    ("Zaur", "天苑一", "Zaurak,gaEri", 2.94),
    ("Algol", "大陵五", "Algol,bePer", 2.12),
    ("Alcyone", "昴宿六", "Alcyone,etTau", 2.87),
    ("Alcyone", "昴宿六", "Alcyone,etTau", 2.87),
    ("Aldebaran", "毕宿五", "Aldebaran,alTau", 0.86),
    ("Rigel", "参宿七", "Rigel,beOri", 0.13),
    ("Capella", "五车二", "Capella,alAur", 0.08),
    ("Betelgeuse", "参宿四", "Betelgeuse,alOri", 0.42),
    ("Sirius", "天狼星", "Sirius,alCMa", -1.46),
    ("Canopus", "老人星", "Canopus,alCar", -0.74),
    ("Castor", "北河二", "Castor,alGem", 1.58),
    ("Pollux", "北河三", "Pollux,beGem", 1.14),
    ("Procyon", "南河三", "Procyon,alCMi", 0.37),
    ("Asellus Borealis", "鬼宿三", "Asellus Borealis,gaCnc", 4.652),
    ("Asellus Australis", "鬼宿四", "Asellus Australis,deCnc", 3.94),
    ("Alphard", "星宿一", "Alphard,alHya", 1.97),
    ("Regulus", "狮心轩辕十四", "Regulus,alLeo", 1.4),
    ("Denebola", "五帝座一", "Denebola,beLeo", 2.13),
    ("Algorab", "轸宿三", "Algorab,deCrv", 2.94),
    ("Spica", "角宿一", "Spica,alVir", 0.97),
    ("Arcturus", "大角", "Arcturus,alBoo", -0.05),
    ("Alphecca", "贯索四", "Alphecca,alCrB", 2.24),
    ("Zuben Eshamali", "氐宿四", "Zubeneshamali,beLib", 2.62),
    ("Unuk Alhai", "蜀", "Unukalhai,alSer", 2.63),
    ("Agena", "马腹一", "Agena,beCen", 0.6),
    ("Rigel Kentaurus", "南門二", "Rigel Kentaurus,alCen", -0.1),
    ("Antares", "蝎心心宿二", "Antares,alSco", 0.91),
    ("Lesath", "尾宿九", "Lesath,upSco", 2.7),
    ("Vega", "织女星", "Vega,alLyr", 0.03),
    ("Altair", "牛郎星", "Altair,alAql", 0.76),
    ("Deneb Algedi", "垒壁阵四", "Deneb Algedi,deCap", 2.83),
    ("Fomalhaut", "北落师门", "Fomalhaut,alPsA", 1.16),
    ("Deneb", "天津四", "Deneb,alCyg", 1.25),
    ("Achernar", "水委一", "Achernar,alEri", 0.46),
    ("Alderamin", "天鉤五", "Alderamin,alCep", 2.46),
    ("Andromeda", "仙女星雲", "Andromeda Galaxy,M31", 3.44),
    ("Alrischa", "外屏七", "Alrischa,alPsc", 3.82),
    ("Mirach", "奎宿九", "Mirach,beAnd", 2.05),
    ("Almac", "天大將軍一", "Almac,ga-1And", 2.1),
    ("Alnath", "五車五", "Alnath,beTau", 1.65),
    ("Alnilam", "參宿二", "Alnilam,epOri", 1.69),
    ("Menkalinan", "五车三", "Menkalinan,beAur", 1.9),
    ("Murzim", "軍市一", "Murzim,beCMa", 1.97),
    ("Alhena", "井宿三", "Alhena,gaGem", 1.92),
    ("Wasat", "天樽二", "Wasat,deGem", 3.53),
    ("Adara", "弧矢七", "Adara,epCMa", 1.5),
    ("Wezen", "弧矢一", "Wezen,deCMa", 1.84),
    ("Kochab", "帝星，北极二", "Kochab,beUMi", 2.08),
    ("Acubens", "柳宿增三", "Acubens,alCnc", 4.249),
    ("Suhail", "天社", "Suhail Hadar,zePup", 2.25),
    ("Avior", "海石一", "Avior,epCar", 1.953),
    ("Vindemiatrix", "东次將", "Vindemiatrix,epVir", 2.79),
    ("Miaplacidus", "南船五", "Miaplacidus,beCar", 1.69),
    ("Gacrux", "十字架一", "Gacrux,gaCru", 1.64),
    ("Acrux", "十字架二", "Acrux,alCru", 0.81),
    ("Unuk Alhai", "蜀", "Unukalhai,alSer", 2.63),
    ("Ras Alhague", "侯", "Rasalhague,alOph", 2.07),
    ("Shaula", "尾宿八", "Shaula,laSco", 1.62),
    ("Sargas", "尾宿五", "Sargas,thSco", 1.862),
    ("Apex", "太陽奔赴点", "Apex,Apex", 999.99),
    ("Kaus Australis", "箕宿三", "Kaus Australis,epSgr", 1.85),
    ("Peacock", "孔雀十一", "Peacock,alPav", 1.918),
    ("Alnair", "鶴一", "Alnair,alGru", 1.71),
    ("Nashira", "壁垒阵三", "Nashira,gaCap", 3.67),
    ("Skat", "羽林军二六", "Skat,deAqr", 3.28),
];
fn fixed_star_orb_for_magnitude(mag: f64) -> f64 {
    // flatlib FixedStar._ORBS = [[2, 7.5], [3, 5.5], [4, 3.5], [5, 1.5]]，余 0.5。
    if mag < 2.0 { 7.5 } else if mag < 3.0 { 5.5 }
    else if mag < 4.0 { 3.5 } else if mag < 5.0 { 1.5 } else { 0.5 }
}
/// astroextra `_BABYLON_NORMAL_STARS`（30 颗楔文距星）+ `_BABYLON_CUBIT_DEG`。
const BABYLON_STARS: [(&str, &str, &str); 30] = [
    ("Sheratan", "雇工头之前星", "β Ari"),
    ("Hamal", "雇工头之后星", "α Ari"),
    ("Alcyone", "星团", "η Tau"),
    ("Aldebaran", "牛颚", "α Tau"),
    ("Elnath", "战车北星", "β Tau"),
    (",zeTau", "战车南星", "ζ Tau"),
    ("Propus", "前双子", "η Gem"),
    ("Alhena", "后双子", "γ Gem"),
    ("Castor", "中双子", "α Gem"),
    ("Pollux", "后双子星", "β Gem"),
    (",gaCnc", "蟹前北星", "γ Cnc"),
    (",deCnc", "蟹前南星", "δ Cnc"),
    (",kaLeo", "狮头", "κ Leo"),
    ("Regulus", "王星", "α Leo"),
    (",rhLeo", "王后小星", "ρ Leo"),
    (",thLeo", "狮心", "θ Leo"),
    ("Denebola", "狮尾", "β Leo"),
    ("Zavijava", "犁沟前星", "β Vir"),
    ("Porrima", "犁沟前亮星", "γ Vir"),
    ("Spica", "犁沟", "α Vir"),
    ("Zuben Elgenubi", "南秤", "α Lib"),
    ("Zuben Eschamali", "北秤", "β Lib"),
    ("Dschubba", "蝎头上星", "δ Sco"),
    ("Acrab", "蝎头中星", "β Sco"),
    ("Antares", "蝎胸亮星", "α Sco"),
    (",thOph", "山羊鱼角", "θ Oph"),
    ("Dabih", "山羊鱼前星", "β Cap"),
    ("Nashira", "山羊鱼后星", "γ Cap"),
    ("Deneb Algedi", "山羊鱼尾", "δ Cap"),
    (",etPsc", "鱼带亮星", "η Psc"),
];
const BABYLON_CUBIT_DEG: f64 = 2.2;

/// astroextra `_TOPIC_HOUSES`（逐题：宫号 + 自然象征星）。
const TOPIC_HOUSES: [(&str, usize, &str); 9] = [
    ("父亲", 4, "Saturn"),
    ("母亲", 10, "Venus"),
    ("兄弟", 3, "Mars"),
    ("婚配", 7, "Venus"),
    ("子女", 5, "Jupiter"),
    ("事业", 10, "Sun"),
    ("财帛", 2, "Jupiter"),
    ("疾厄", 6, "Mars"),
    ("死亡", 8, "Saturn"),
];

// ── Python 语义助手 ─────────────────────────────────────────────────────────────────
/// Python `%`（地板取模）。
#[inline]
pub fn py_mod(value: f64, modulus: f64) -> f64 {
    crate::western_primitives::py_mod(value, modulus)
}
/// astroextra `norm360` / `norm180`。
pub fn norm360(value: f64) -> f64 {
    py_mod(value, 360.0)
}
pub fn norm180(value: f64) -> f64 {
    py_mod(value + 180.0, 360.0) - 180.0
}
/// flatlib `angle.closestdistance`（含向最小角距）。
fn closest_distance(a: f64, b: f64) -> f64 {
    norm180(b - a)
}
/// astroextra `angle_distance`。
fn angle_distance(a: f64, b: f64) -> f64 {
    norm180(a - b).abs()
}
/// astroextra `sign_index` / `sign_name_from_lon`。
fn sign_index(lon: f64) -> usize {
    ((norm360(lon) / 30.0) as i64 % 12).max(0) as usize
}
fn sign_name_from_lon(lon: f64) -> &'static str {
    SIGN_NAMES[sign_index(lon)]
}
use crate::western_primitives::{py_float, zone_value};
/// astroextra `safe_float`。
fn safe_float(value: Option<&Value>, default: f64) -> f64 {
    value.and_then(py_float).filter(|v| v.is_finite()).unwrap_or(default)
}
/// 取字段并按 safe_float。
fn field_float(map: &Value, key: &str, default: f64) -> f64 {
    safe_float(map.get(key), default)
}
/// astroextra `to_bool`。
fn to_bool(value: Option<&Value>, default: bool) -> bool {
    match value {
        None | Some(Value::Null) => default,
        Some(Value::Bool(flag)) => *flag,
        Some(Value::String(text)) => {
            matches!(text.trim().to_lowercase().as_str(), "1" | "true" | "yes" | "on")
        }
        Some(Value::Number(number)) => number.as_f64().map(|v| v != 0.0).unwrap_or(false),
        Some(Value::Array(items)) => !items.is_empty(),
        Some(Value::Object(map)) => !map.is_empty(),
    }
}
/// perchart `_truthy`（`v in (1, '1', True, 'true', 'True')`）。
fn perchart_truthy(value: Option<&Value>) -> bool {
    match value {
        Some(Value::Number(number)) => number.as_f64() == Some(1.0),
        Some(Value::String(text)) => text == "1" || text == "true" || text == "True",
        Some(Value::Bool(flag)) => *flag,
        _ => false,
    }
}
/// astroextra `zone_value`（'+08:00' → 8.0；'-05:30' → -5.5）。
fn zone_str_of(params: &Value) -> String {
    params
        .get("zone")
        .and_then(Value::as_str)
        .map(str::to_string)
        .unwrap_or_else(|| "+00:00".into())
}
/// astroextra `geo_to_degree`（数值直取；'39n54' → 39.9；'0e00' → 0.0）。
fn geo_to_degree(value: Option<&Value>, positive: char, negative: char) -> f64 {
    match value {
        Some(Value::Number(number)) => number.as_f64().unwrap_or(0.0),
        other => {
            let text = match other.and_then(Value::as_str) {
                Some(text) => text.trim().to_lowercase(),
                None => "0".to_string(),
            };
            let neg = text.contains(negative);
            let cleaned = text
                .replace(positive, " ")
                .replace(negative, " ")
                .replace(':', " ");
            let parts: Vec<&str> = cleaned.split_whitespace().collect();
            let deg = parts.first().and_then(|p| p.parse::<f64>().ok()).unwrap_or(0.0);
            let minute = parts.get(1).and_then(|p| p.parse::<f64>().ok()).unwrap_or(0.0);
            let second = parts.get(2).and_then(|p| p.parse::<f64>().ok()).unwrap_or(0.0);
            let sign = if neg { -1.0 } else { 1.0 };
            sign * (deg.abs() + minute / 60.0 + second / 3600.0)
        }
    }
}
/// astroextra `base_params`（setdefault 五项）。
fn base_params(data: &Value) -> Value {
    let mut map = data.as_object().cloned().unwrap_or_default();
    let defaults: [(&str, Value); 6] = [
        ("time", json!("12:00:00")),
        ("zone", json!("+00:00")),
        ("lat", json!("0n00")),
        ("lon", json!("0e00")),
        ("hsys", json!(0)),
        ("zodiacal", json!(0)),
    ];
    for (key, value) in defaults {
        if !map.contains_key(key) {
            map.insert(key.to_string(), value);
        }
    }
    if !map.contains_key("tradition") {
        map.insert("tradition".into(), json!(false));
    }
    if !map.contains_key("predictive") {
        map.insert("predictive".into(), json!(false));
    }
    Value::Object(map)
}
/// v3.12 astroextra `date_time_from_jd`（共享民用历及秒/日期进位）。
fn date_time_from_jd(jd: f64, zone: &str) -> Value {
    ephemeris::civil_calendar::local_datetime(jd, zone_value(zone))
}
/// 会话恒星黄道模式（与 `compute_western_chart` 同口径）。
fn session_sidereal_mode(params: &Value) -> Option<ephemeris::SiderealMode> {
    if xuanyu_ephe::chart_parameters::is_sidereal(params) {
        Some(xuanyu_ephe::chart_parameters::ayanamsa(params).1)
    } else {
        None
    }
}

// ── 本命图表视图（chart_points / chart.objects / chart.houses 的 flatlib 语义）─────────
#[derive(Clone)]
pub struct ChartPoint {
    pub id: String,
    pub lon: f64,
    pub lat: f64,
    pub sign: String,
    pub signlon: f64,
    pub lonspeed: f64,
    pub house: String,
    pub typ: String,
    pub ra: f64,
    pub decl: f64,
    /// perchart `setupPhasis`（仅五星；日月不判相）。
    pub phase: Option<&'static str>,
    /// perchart `setupJoy`（整宫制落宫 == 喜乐宫）。
    pub joy: Option<bool>,
}
impl ChartPoint {
    fn from_json(value: &Value) -> Option<Self> {
        Some(Self {
            id: value["id"].as_str()?.to_string(),
            lon: value["lon"].as_f64()?,
            lat: value["lat"].as_f64().unwrap_or(0.0),
            sign: value["sign"].as_str().unwrap_or("").to_string(),
            signlon: value["signlon"].as_f64().unwrap_or(0.0),
            lonspeed: value["lonspeed"].as_f64().unwrap_or(0.0),
            house: value["house"].as_str().unwrap_or("").to_string(),
            typ: value["type"].as_str().unwrap_or("Generic").to_string(),
            ra: value["ra"].as_f64().unwrap_or(0.0),
            decl: value["decl"].as_f64().unwrap_or(0.0),
            phase: None,
            joy: None,
        })
    }
    fn is_planet(&self) -> bool {
        self.typ == "Planet"
    }
    fn phase(&self) -> Option<&'static str> {
        self.phase
    }
    fn joy(&self) -> Option<bool> {
        self.joy
    }
    /// flatlib `Planet.orb()`（props.object.orb + 请求级 orbs/orbScale）。
    fn orb(&self, params: &Value) -> Option<f64> {
        let base = object_orb(&self.id)?;
        if let Some(overrides) = params.get("orbs").and_then(Value::as_object) {
            if let Some(value) = overrides.get(&self.id).and_then(py_float) {
                return Some(value);
            }
        }
        let scale = params.get("orbScale").and_then(py_float).filter(|v| *v > 0.0);
        Some(match scale {
            Some(scale) => base * scale,
            None => base,
        })
    }
    fn mean_speed(&self) -> Option<f64> {
        mean_motion(&self.id)
    }
}

pub struct ChartView {
    /// `chart_points(perchart, include_angles=True)`（LIST_OBJECTS 序 + Asc/Desc/MC/IC）。
    pub points: Vec<ChartPoint>,
    /// `perchart.chart.objects`（含中点；按表列序）。
    pub objects: Vec<ChartPoint>,
    /// `perchart.chart.houses` 12 宫（id/lon/size/hsys，flatlib inHouse 语义）。
    pub houses: Vec<Value>,
    pub is_diurnal: bool,
    pub raw: Value,
}
impl ChartView {
    fn object(&self, id: &str) -> Option<&ChartPoint> {
        self.objects.iter().find(|point| point.id == id)
    }
    fn point(&self, id: &str) -> Option<&ChartPoint> {
        self.points.iter().find(|point| point.id == id)
    }
    /// flatlib `HouseList.getHouseByLon`（House1..12 迭代序 + `House.inHouse` 距离判据）。
    /// 整宫分支的判据是 Chart 建盘时的 hsys（index 0/24 均为 'Whole Sign'），不是盘面标签。
    fn house_by_lon(&self, lon: f64, params: &Value) -> Option<String> {
        let advance = params
            .get("houseCuspAdvance")
            .and_then(py_float)
            .filter(|v| [0.0, 1.0, 3.0, 5.0].contains(v))
            .unwrap_or(5.0);
        let whole_sign = matches!(xuanyu_ephe::chart_parameters::house_system(params.get("hsys")), 0 | 24);
        for number in 1..=12usize {
            let id = format!("House{number}");
            let house = self.houses.iter().find(|house| house["id"] == id.as_str())?;
            let offset = if whole_sign { 0.0 } else { -advance };
            let cusp = house["lon"].as_f64()?;
            let size = house["size"].as_f64().unwrap_or(30.0);
            // flatlib angle.distance(a,b)=norm(b-a)（正向；非最短距离）。
            if cusp.is_finite() && py_mod(lon - (cusp + offset), 360.0) < size {
                return Some(id);
            }
        }
        None
    }
    /// flatlib `_wheel_in_orb`（v3.16.0）：与盘上相位表同一套容许度判据体系。
    fn wheel_in_orb(&self, a: &str, b: &str, asp: f64, sep: f64, params: &Value) -> bool {
        let orbs = AspectOrbs::from_params(params);
        let (Some(oa), Some(ob)) = (self.object(a), self.object(b)) else {
            return sep <= 8.0;
        };
        match orbs.mode {
            "byAspect" => {
                let limit = BY_ASPECT_ORBS
                    .iter()
                    .find(|(angle, _)| *angle == asp as i64)
                    .map(|(_, limit)| *limit)
                    .unwrap_or(MAX_MINOR_ASP_ORB);
                sep <= limit
            }
            "wholeSign" => orbs.sign_matches(oa, ob, asp),
            "wholeSignMoiety" => {
                if !orbs.sign_matches(oa, ob, asp) {
                    return false;
                }
                let ea = orbs.eff(oa, params).unwrap_or(0.0);
                let eb = orbs.eff(ob, params).unwrap_or(0.0);
                sep <= (ea + eb) / 2.0
            }
            _ => match (orbs.eff(oa, params), orbs.eff(ob, params)) {
                (Some(ea), Some(eb)) => sep <= ea.max(eb),
                _ => sep <= 8.0,
            },
        }
    }
}

/// 由原生 `compute_western_chart` 输出装配 flatlib 语义视图。
pub fn chart_view(chart: &Value, params: &Value) -> Result<ChartView, String> {
    let objects_json = chart["chart"]["objects"]
        .as_array()
        .ok_or("原生本命盘缺少 chart.objects")?;
    let mut objects: Vec<ChartPoint> = Vec::new();
    for value in objects_json {
        if let Some(point) = ChartPoint::from_json(value) {
            if !objects.iter().any(|existing| existing.id == point.id) {
                objects.push(point);
            }
        }
    }
    // perchart `setupPlanets`：phasis（五星偕日相）+ joy（整宫喜乐宫）逐星落值。
    let sun_lon = objects.iter().find(|point| point.id == "Sun").map(|point| point.lon);
    let asc_sign_index = objects
        .iter()
        .find(|point| point.id == "Asc")
        .and_then(|point| SIGN_NAMES.iter().position(|s| *s == point.sign));
    for object in objects.iter_mut() {
        if let (Some(arcus), Some(sun_lon)) = (arcus_visionis(&object.id), sun_lon) {
            let ae = py_mod(object.lon - sun_lon + 180.0, 360.0) - 180.0;
            let ae = ae.abs();
            object.phase = Some(if ae <= 17.0 / 60.0 {
                "cazimi"
            } else if ae < 8.5 {
                "combust"
            } else if ae < arcus {
                "underBeams"
            } else {
                "free"
            });
        }
        if let (Some(joy), Some(asc_index)) = (joy_house(&object.id), asc_sign_index) {
            if let Some(sign_index) = SIGN_NAMES.iter().position(|s| *s == object.sign) {
                let whole_sign_house = ((sign_index as i64 - asc_index as i64).rem_euclid(12)) + 1;
                object.joy = Some(whole_sign_house == joy);
            }
        }
    }
    let order: Vec<String> = params
        .get("objlists")
        .and_then(Value::as_array)
        .map(|list| list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect())
        .unwrap_or_else(|| LIST_OBJECTS.iter().map(|s| s.to_string()).collect());
    let mut points: Vec<ChartPoint> = Vec::new();
    for id in &order {
        if MIDDLE_POINTS.contains(&id.as_str()) {
            continue;
        }
        if let Some(point) = objects.iter().find(|point| point.id == *id) {
            points.push(point.clone());
        }
    }
    for id in ANGLE_ORDER {
        if let Some(point) = objects.iter().find(|point| point.id == id) {
            points.push(point.clone());
        }
    }
    let houses = chart["chart"]["houses"]
        .as_array()
        .cloned()
        .ok_or("原生本命盘缺少 chart.houses")?;
    let is_diurnal = chart["isDiurnal"].as_bool().unwrap_or(false);
    Ok(ChartView {
        points,
        objects,
        houses,
        is_diurnal,
        raw: chart.clone(),
    })
}

// ── detect_patterns（astroextra.py 305-418）───────────────────────────────────────────
fn find_aspect(points: &[ChartPoint], a: &str, b: &str, target: f64, orb: f64) -> Option<Value> {
    let pa = points.iter().find(|point| point.id == a)?;
    let pb = points.iter().find(|point| point.id == b)?;
    let delta = (angle_distance(pa.lon, pb.lon) - target).abs();
    if delta <= orb {
        Some(json!({"a": a, "b": b, "aspect": target, "orb": delta}))
    } else {
        None
    }
}

pub fn detect_patterns(points: &[ChartPoint]) -> Vec<Value> {
    use std::collections::HashMap;
    let ids: Vec<&str> = points
        .iter()
        .filter(|p| EVENT_PLANETS.contains(&p.id.as_str()) || p.id == "Asc" || p.id == "MC")
        .map(|p| p.id.as_str())
        .collect();
    let mut patterns: Vec<Value> = Vec::new();
    let mut aspects: HashMap<(String, String, i64), ()> = HashMap::new();
    for (i, ida) in ids.iter().enumerate() {
        for idb in ids.iter().skip(i + 1) {
            for (_, angle, orb) in MAJOR_ASPECTS {
                if find_aspect(points, ida, idb, angle, orb).is_some() {
                    aspects.insert((ida.to_string(), idb.to_string(), angle as i64), ());
                    aspects.insert((idb.to_string(), ida.to_string(), angle as i64), ());
                }
            }
        }
    }
    let has = |a: &str, b: &str, deg: f64| aspects.contains_key(&(a.to_string(), b.to_string(), deg as i64));

    for (i, a) in ids.iter().enumerate() {
        for (j, b) in ids.iter().enumerate().skip(i + 1) {
            for c in ids.iter().skip(j + 1) {
                if has(a, b, 120.0) && has(a, c, 120.0) && has(b, c, 120.0) {
                    patterns.push(json!({"type": "grand_trine", "label": "Grand Trine", "points": [a, b, c]}));
                }
                if has(a, b, 60.0) && has(a, c, 150.0) && has(b, c, 150.0) {
                    patterns.push(json!({"type": "yod", "label": "Yod", "points": [a, b, c], "apex": c}));
                }
                if has(a, c, 60.0) && has(a, b, 150.0) && has(c, b, 150.0) {
                    patterns.push(json!({"type": "yod", "label": "Yod", "points": [a, c, b], "apex": b}));
                }
                if has(b, c, 60.0) && has(b, a, 150.0) && has(c, a, 150.0) {
                    patterns.push(json!({"type": "yod", "label": "Yod", "points": [b, c, a], "apex": a}));
                }
                for (apex, left, right) in [(a, b, c), (b, a, c), (c, a, b)] {
                    if has(left, right, 180.0) && has(apex, left, 90.0) && has(apex, right, 90.0) {
                        patterns.push(json!({"type": "t_square", "label": "T-Square",
                            "points": [apex, left, right], "apex": apex}));
                    }
                }
            }
        }
    }

    let n = ids.len();
    for a in 0..n {
        for b in (a + 1)..n {
            for c in (b + 1)..n {
                for d in (c + 1)..n {
                    let quad = [ids[a], ids[b], ids[c], ids[d]];
                    let mut opps = 0;
                    let mut squares = 0;
                    let mut sextiles = 0;
                    let mut trines = 0;
                    for i in 0..4 {
                        for j in (i + 1)..4 {
                            if has(quad[i], quad[j], 180.0) { opps += 1; }
                            if has(quad[i], quad[j], 90.0) { squares += 1; }
                            if has(quad[i], quad[j], 60.0) { sextiles += 1; }
                            if has(quad[i], quad[j], 120.0) { trines += 1; }
                        }
                    }
                    if opps >= 2 && squares >= 4 {
                        patterns.push(json!({"type": "grand_cross", "label": "Grand Cross", "points": quad}));
                    }
                    if opps >= 2 && sextiles >= 2 && trines >= 2 {
                        patterns.push(json!({"type": "mystic_rectangle", "label": "Mystic Rectangle", "points": quad}));
                    }
                    for tri in [[0usize, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]] {
                        let rest = (0..4).find(|idx| !tri.contains(idx)).unwrap();
                        let tri_ids = [quad[tri[0]], quad[tri[1]], quad[tri[2]]];
                        let rest_id = quad[rest];
                        if has(tri_ids[0], tri_ids[1], 120.0)
                            && has(tri_ids[0], tri_ids[2], 120.0)
                            && has(tri_ids[1], tri_ids[2], 120.0)
                        {
                            let opposition = tri_ids.iter().any(|t| has(rest_id, t, 180.0));
                            let sextile_count = tri_ids.iter().filter(|t| has(rest_id, t, 60.0)).count();
                            if opposition && sextile_count >= 2 {
                                patterns.push(json!({"type": "kite", "label": "Kite", "points": quad, "tail": rest_id}));
                            }
                        }
                    }
                    // Cradle 摇篮：itertools.permutations(quad) 首尾半序去重（pa > pd 跳过）。
                    'cradle: {
                        for p0 in 0..4 {
                            for p1 in 0..4 {
                                if p1 == p0 { continue; }
                                for p2 in 0..4 {
                                    if p2 == p0 || p2 == p1 { continue; }
                                    let p3 = (0..4).find(|idx| *idx != p0 && *idx != p1 && *idx != p2).unwrap();
                                    let (pa, pb, pc, pd) = (quad[p0], quad[p1], quad[p2], quad[p3]);
                                    if pa > pd {
                                        continue;
                                    }
                                    if has(pa, pb, 60.0) && has(pb, pc, 60.0) && has(pc, pd, 60.0) && has(pa, pd, 180.0) {
                                        patterns.push(json!({"type": "cradle", "label": "Cradle",
                                            "points": [pa, pb, pc, pd]}));
                                        break 'cradle;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Grand Sextile 大六角：六星按黄经环序相邻皆 60°。
    let lon_of = |id: &str| points.iter().find(|p| p.id == id).map(|p| p.lon);
    let mut combos: Vec<Vec<usize>> = Vec::new();
    fn combinations(indices: &mut Vec<usize>, start: usize, n: usize, k: usize, out: &mut Vec<Vec<usize>>) {
        if indices.len() == k {
            out.push(indices.clone());
            return;
        }
        for i in start..n {
            indices.push(i);
            combinations(indices, i + 1, n, k, out);
            indices.pop();
        }
    }
    if n >= 6 {
        combinations(&mut Vec::new(), 0, n, 6, &mut combos);
    }
    for combo in combos {
        let members: Vec<&str> = combo.iter().map(|idx| ids[*idx]).collect();
        if members.iter().any(|id| lon_of(id).is_none()) {
            continue;
        }
        let mut ring: Vec<&str> = members.clone();
        ring.sort_by(|a, b| lon_of(a).unwrap().total_cmp(&lon_of(b).unwrap()));
        let mut ok = true;
        for i in 0..6 {
            if !has(ring[i], ring[(i + 1) % 6], 60.0) {
                ok = false;
                break;
            }
        }
        if ok {
            patterns.push(json!({"type": "grand_sextile", "label": "Grand Sextile", "points": ring}));
        }
    }

    // 同座星群（by_sign 插入序）。
    let mut sign_order: Vec<String> = Vec::new();
    let mut by_sign: HashMap<String, Vec<String>> = HashMap::new();
    for point in points {
        if ids.contains(&point.id.as_str()) {
            if !by_sign.contains_key(&point.sign) {
                sign_order.push(point.sign.clone());
            }
            by_sign.entry(point.sign.clone()).or_default().push(point.id.clone());
        }
    }
    for sign in &sign_order {
        let members = &by_sign[sign];
        if members.len() >= 3 {
            patterns.push(json!({"type": "stellium_sign", "label": "Sign Stellium",
                "sign": sign, "points": members}));
        }
    }

    // 紧密星群（≤10°，环序 + 首尾 360 复制）。
    let mut sorted_points: Vec<&ChartPoint> = points.iter().filter(|p| ids.contains(&p.id.as_str())).collect();
    sorted_points.sort_by(|a, b| a.lon.total_cmp(&b.lon));
    let mut doubled: Vec<(String, f64)> = sorted_points.iter().map(|p| (p.id.clone(), p.lon)).collect();
    doubled.extend(sorted_points.iter().map(|p| (p.id.clone(), p.lon + 360.0)));
    let mut seen: Vec<Vec<String>> = Vec::new();
    for i in 0..sorted_points.len() {
        let mut cluster: Vec<(String, f64)> = vec![doubled[i].clone()];
        let mut j = i + 1;
        while j < i + sorted_points.len() && doubled[j].1 - doubled[i].1 <= 10.0 {
            cluster.push(doubled[j].clone());
            j += 1;
        }
        if cluster.len() >= 3 {
            let mut key: Vec<String> = cluster.iter().map(|(id, _)| id.clone()).collect();
            key.sort();
            if !seen.contains(&key) {
                seen.push(key.clone());
                let span = cluster.last().unwrap().1 - cluster.first().unwrap().1;
                patterns.push(json!({"type": "stellium_orb", "label": "Tight Stellium",
                    "span": span, "points": key}));
            }
        }
    }

    // 去重：key = (type, sorted(points), sign)。
    let mut unique: Vec<Value> = Vec::new();
    let mut keys: Vec<(String, Vec<String>, String)> = Vec::new();
    for item in patterns {
        let mut points_key: Vec<String> = item
            .get("points")
            .and_then(Value::as_array)
            .map(|list| list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect())
            .unwrap_or_default();
        points_key.sort();
        let key = (
            item["type"].as_str().unwrap_or("").to_string(),
            points_key,
            item.get("sign").and_then(Value::as_str).unwrap_or("").to_string(),
        );
        if !keys.contains(&key) {
            keys.push(key);
            unique.push(item);
        }
    }
    unique
}

// ── distribution（astroextra.py 433-459）──────────────────────────────────────────────
pub fn distribution(points: &[ChartPoint], asc_lon: Option<f64>, mc_lon: Option<f64>) -> Value {
    let allow: Vec<&str> = SEVEN_PLANETS.to_vec();
    let mut elements = json!({"Fire": 0, "Earth": 0, "Air": 0, "Water": 0});
    let mut modes = json!({"Cardinal": 0, "Fixed": 0, "Mutable": 0});
    let mut hemispheres = json!({"east": 0, "west": 0, "above": 0, "below": 0});
    for point in points {
        if !allow.contains(&point.id.as_str()) {
            continue;
        }
        if let Some(element) = sign_element(&point.sign) {
            let key = element.to_string();
            elements[&key] = json!(elements[&key].as_i64().unwrap_or(0) + 1);
        }
        if let Some(mode) = sign_mode(&point.sign) {
            let key = mode.to_string();
            modes[&key] = json!(modes[&key].as_i64().unwrap_or(0) + 1);
        }
        if let (Some(asc), Some(mc)) = (asc_lon, mc_lon) {
            let rel_h = py_mod(point.lon - asc, 360.0);
            let key = if rel_h < 180.0 { "below" } else { "above" };
            hemispheres[key] = json!(hemispheres[key].as_i64().unwrap_or(0) + 1);
            let rel_v = py_mod(point.lon - mc, 360.0);
            let key = if rel_v < 180.0 { "east" } else { "west" };
            hemispheres[key] = json!(hemispheres[key].as_i64().unwrap_or(0) + 1);
        } else {
            let key = if (0.0..180.0).contains(&point.lon) { "below" } else { "above" };
            hemispheres[key] = json!(hemispheres[key].as_i64().unwrap_or(0) + 1);
            let key = if (90.0..270.0).contains(&point.lon) { "west" } else { "east" };
            hemispheres[key] = json!(hemispheres[key].as_i64().unwrap_or(0) + 1);
        }
    }
    json!({"elements": elements, "modes": modes, "hemispheres": hemispheres})
}

// ── flatlib essential 尊贵表（resources 源表 + perchart 请求级变体）───────────────────
pub struct DignitySet {
    /// 12 座：ruler / exalt / trip[3] / exile / fall。
    table: Value,
    /// 界表（每座 [[planet,start,end]×5]）。
    terms: Value,
    /// 面表（每座 [3]）。
    faces: Value,
}
impl DignitySet {
    pub fn new(params: &Value, is_diurnal: bool) -> Result<Self, String> {
        static SOURCE: &str = include_str!("../resources/western-essential-original-tables.json");
        static PARSED_SOURCE: std::sync::OnceLock<Result<Value, String>> = std::sync::OnceLock::new();
        let source = PARSED_SOURCE
            .get_or_init(|| serde_json::from_str(SOURCE).map_err(|e| format!("尊贵源表解析: {e}")))
            .as_ref()
            .map_err(Clone::clone)?;
        let mut table = source["ESSENTIAL_DIGNITIES"].clone();
        // push_request_trip：Ptolemaic / PtolemaicWaterVariant（水象昼/夜分表）。
        let triplicity = params.get("triplicity").and_then(Value::as_str).unwrap_or("Dorothean");
        if triplicity == "Ptolemaic" || triplicity == "PtolemaicWaterVariant" {
            let ptolemaic: [(&str, [&str; 3]); 4] = [
                ("Fire", ["Sun", "Jupiter", ""]),
                ("Earth", ["Venus", "Moon", ""]),
                ("Air", ["Saturn", "Mercury", ""]),
                ("Water", ["Mars", "Mars", ""]),
            ];
            for (sign, element) in chaldean_sign_element() {
                if let Some(row) = table.get_mut(sign) {
                    let mut trip: [&str; 3] = ptolemaic
                        .iter()
                        .find(|(elem, _)| *elem == element)
                        .map(|(_, trip)| *trip)
                        .unwrap();
                    if triplicity == "PtolemaicWaterVariant" && element == "Water" {
                        trip = if is_diurnal { ["Mars", "Venus", ""] } else { ["Mars", "Moon", ""] };
                    }
                    row["trip"] = json!(trip);
                }
            }
        }
        // _applyClassicalNightTables replaces the whole essential TABLE
        // for both Ptolemaic variants after request node exaltations are set.
        if !matches!(triplicity, "Ptolemaic" | "PtolemaicWaterVariant")
            && perchart_truthy(params.get("nodeExaltation")) {
            if let Some(row) = table.get_mut("Gemini") {
                row["exalt"] = json!(["North Node", 3]);
                row["fall"] = json!(["South Node", 3]);
            }
            if let Some(row) = table.get_mut("Sagittarius") {
                row["exalt"] = json!(["South Node", 3]);
                row["fall"] = json!(["North Node", 3]);
            }
        }
        // push_request_terms（0 埃及 / 1 托勒密(+leoBoundFirst) / 2 莉莉(+geminiBoundEmended) /
        // 3 迦勒底(夜盘土↔水互换) / 4 自定义(非法整表回落埃及)）。
        let variant = params.get("termsVariant").and_then(|v| v.as_i64().or_else(|| {
            v.as_str().and_then(|s| s.trim().parse::<i64>().ok())
        })).unwrap_or(0);
        let terms = match variant {
            1 if perchart_truthy(params.get("leoBoundFirst")) => {
                let mut terms = source["TETRABIBLOS_TERMS"].clone();
                terms["Leo"] = json!([["Saturn", 0, 6], ["Mercury", 6, 13], ["Jupiter", 13, 19],
                    ["Venus", 19, 25], ["Mars", 25, 30]]);
                terms
            }
            1 => source["TETRABIBLOS_TERMS"].clone(),
            2 if perchart_truthy(params.get("geminiBoundEmended")) => {
                let mut terms = source["LILLY_TERMS"].clone();
                terms["Gemini"] = json!([["Mercury", 0, 7], ["Jupiter", 7, 14], ["Venus", 14, 21],
                    ["Mars", 21, 25], ["Saturn", 25, 30]]);
                terms
            }
            2 => source["LILLY_TERMS"].clone(),
            3 => chaldean_terms(!is_diurnal),
            4 => match build_custom_terms(params.get("customTermsDay")) {
                // 昼表合法才可上盘；夜盘且夜表合法时换夜表（原版 _CUSTOM_TERMS_NIGHT_ACTIVE 槽）。
                Some(day) if !is_diurnal => build_custom_terms(params.get("customTermsNight"))
                    .unwrap_or(day),
                Some(day) => day,
                // 非法整表回落埃及（前端编辑器禁存非法=双保险）。
                None => source["EGYPTIAN_TERMS"].clone(),
            },
            _ => source["EGYPTIAN_TERMS"].clone(),
        };
        let faces = source["CHALDEAN_FACES"].clone();
        Ok(Self { table, terms, faces })
    }

    fn terms_of(&self, sign: &str) -> &Vec<Value> {
        static EMPTY: Vec<Value> = Vec::new();
        self.terms.get(sign).and_then(Value::as_array).unwrap_or(&EMPTY)
    }
    /// flatlib `essential.getInfo`。
    pub fn info(&self, sign: &str, lon: f64) -> Map<String, Value> {
        let row = &self.table[sign];
        let mut map = Map::new();
        map.insert("ruler".into(), row["ruler"].clone());
        map.insert("exalt".into(), row["exalt"][0].clone());
        map.insert("dayTrip".into(), row["trip"][0].clone());
        map.insert("nightTrip".into(), row["trip"][1].clone());
        map.insert("partTrip".into(), row["trip"][2].clone());
        let term = self.terms_of(sign).iter().find(|entry| {
            let start = entry[1].as_f64().unwrap_or(-1.0);
            let end = entry[2].as_f64().unwrap_or(-1.0);
            start <= lon && lon < end
        }).and_then(|entry| entry[0].as_str().map(str::to_string));
        map.insert("term".into(), term.map(Value::String).unwrap_or(Value::Null));
        let face = self.faces.get(sign).and_then(Value::as_array).and_then(|faces| {
            let index = if lon < 10.0 { 0 } else if lon < 20.0 { 1 } else { 2 };
            faces.get(index).cloned()
        });
        map.insert("face".into(), face.unwrap_or(Value::Null));
        map.insert("exile".into(), row["exile"].clone());
        map.insert("fall".into(), row["fall"][0].clone());
        map
    }
}
fn chaldean_sign_element() -> Vec<(&'static str, &'static str)> {
    vec![
        ("Aries", "Fire"), ("Leo", "Fire"), ("Sagittarius", "Fire"),
        ("Taurus", "Earth"), ("Virgo", "Earth"), ("Capricorn", "Earth"),
        ("Gemini", "Air"), ("Libra", "Air"), ("Aquarius", "Air"),
        ("Cancer", "Water"), ("Scorpio", "Water"), ("Pisces", "Water"),
    ]
}
fn chaldean_terms(night: bool) -> Value {
    let widths = [8, 7, 6, 5, 4];
    let day_order: [(&str, [&str; 5]); 4] = [
        ("Fire", ["Jupiter", "Venus", "Saturn", "Mercury", "Mars"]),
        ("Earth", ["Venus", "Saturn", "Mercury", "Mars", "Jupiter"]),
        ("Air", ["Saturn", "Mercury", "Mars", "Jupiter", "Venus"]),
        ("Water", ["Mercury", "Venus", "Saturn", "Mars", "Jupiter"]),
    ];
    let mut table = Map::new();
    for (sign, element) in chaldean_sign_element() {
        let mut order = day_order.iter().find(|(elem, _)| *elem == element).unwrap().1;
        if night {
            let si = order.iter().position(|x| *x == "Saturn").unwrap();
            let mi = order.iter().position(|x| *x == "Mercury").unwrap();
            order.swap(si, mi);
        }
        let mut segments = Vec::new();
        let mut start = 0.0;
        for (lord, width) in order.iter().zip(widths) {
            segments.push(json!([lord, start, start + width as f64]));
            start += width as f64;
        }
        table.insert(sign.to_string(), Value::Array(segments));
    }
    Value::Object(table)
}
fn build_custom_terms(rows: Option<&Value>) -> Option<Value> {
    let rows = rows?.as_array()?;
    if rows.len() != 12 {
        return None;
    }
    let mut out = Map::new();
    for (index, sign) in SIGN_NAMES.iter().enumerate() {
        let row = rows[index].as_array()?;
        if row.len() != 5 {
            return None;
        }
        let mut cells = Vec::new();
        let mut acc = 0.0f64;
        for cell in row {
            let star = match cell[0].as_str()?.trim().to_lowercase().as_str() {
                "sun" => "Sun", "moon" => "Moon", "mercury" => "Mercury", "venus" => "Venus",
                "mars" => "Mars", "jupiter" => "Jupiter", "saturn" => "Saturn", _ => return None,
            };
            let width = cell[1].as_f64()?;
            if !width.is_finite() || width <= 0.0 {
                return None;
            }
            cells.push(json!([star, acc, acc + width]));
            acc += width;
        }
        if (acc - 30.0).abs() > 1e-9 {
            return None;
        }
        out.insert((*sign).to_string(), Value::Array(cells));
    }
    Some(Value::Object(out))
}

// ── almuten_table（astroextra.py 462-507）────────────────────────────────────────────
pub fn almuten_table(chart: &ChartView, params: &Value, dignities: &DignitySet) -> Value {
    let mut rows: Vec<Value> = Vec::new();
    let mut totals: Map<String, Value> = SEVEN_PLANETS
        .iter()
        .map(|id| (id.to_string(), json!(0)))
        .collect();
    let trip_mode = params.get("almutenTripMode").and_then(Value::as_str);
    let sect_trip_key = if chart.is_diurnal { "dayTrip" } else { "nightTrip" };
    let hylegic: [&str; 5] = ["Sun", "Moon", "Asc", "Pars Fortuna", "Syzygy"];
    for point_id in hylegic {
        let point = match chart.point(point_id) {
            Some(point) => point,
            None => continue,
        };
        let mut scores: Map<String, Value> = SEVEN_PLANETS
            .iter()
            .map(|id| (id.to_string(), json!(0)))
            .collect();
        let dig = dignities.info(&point.sign, point.signlon);
        for (key, score) in DIGNITY_SCORES {
            if trip_mode == Some("sectRulerOnly")
                && matches!(key, "dayTrip" | "nightTrip" | "partTrip")
                && key != sect_trip_key
            {
                continue;
            }
            let obj_id = dig.get(key).and_then(Value::as_str).unwrap_or("");
            if scores.contains_key(obj_id) {
                let current = scores[obj_id].as_i64().unwrap_or(0);
                scores[obj_id] = json!(current + score);
                let total = totals[obj_id].as_i64().unwrap_or(0);
                totals[obj_id] = json!(total + score);
            }
        }
        rows.push(json!({"point": point_id, "scores": scores}));
    }
    let mut house_scores: Map<String, Value> = SEVEN_PLANETS
        .iter()
        .map(|id| (id.to_string(), json!(0)))
        .collect();
    for obj_id in SEVEN_PLANETS {
        let score = chart
            .object(obj_id)
            .and_then(|point| chart.house_by_lon(point.lon, params))
            .and_then(|house| house.strip_prefix("House").and_then(|n| n.parse::<usize>().ok()))
            .map(|num| HOUSE_SCORES.get(num.wrapping_sub(1)).copied().unwrap_or(0))
            .unwrap_or(0);
        house_scores[obj_id] = json!(house_scores[obj_id].as_i64().unwrap_or(0) + score);
        totals[obj_id] = json!(totals[obj_id].as_i64().unwrap_or(0) + score);
    }
    rows.push(json!({"point": "Houses", "scores": house_scores}));
    // max(totals.items(), key=score)：同分取插入序第一个（LIST_SEVEN_PLANETS 序）。
    let mut winner: Option<String> = None;
    let mut best = i64::MIN;
    for id in SEVEN_PLANETS {
        let score = totals[id].as_i64().unwrap_or(0);
        if score > best {
            best = score;
            winner = Some(id.to_string());
        }
    }
    json!({"rows": rows, "totals": totals, "winner": winner})
}

/// 排盘接口附带的 `chart.almutenFiguris`（与 `almuten_table` 同单源口径）。
pub fn chart_almuten_figuris(chart: &Value, params: &Value) -> Result<Value, String> {
    let view = chart_view(chart, params)?;
    let dignities = DignitySet::new(params, view.is_diurnal)?;
    let alm = almuten_table(&view, params, &dignities);
    Ok(json!({
        "winner": alm["winner"],
        "totals": alm["totals"],
    }))
}

// ── extra_lots（astroextra.py 510-541，flatlib arabicparts 33 点）────────────────────
pub fn extra_lots(
    session: &EphemerisSession, chart: &Value, lot_source: &Value, params: &Value,
    is_diurnal: bool,
) -> Result<Value, String> {
    // flatlib `chart.pars` 在建盘（custHouse 前的原始宫位）时就地算出：hsys 8/24 的宫位重排
    // 只改 chart.houses，不改已存 pars（$RHouseN 取的是建盘时宫位）。故此处按建盘时 hsys 重取。
    let hsys_index = xuanyu_ephe::chart_parameters::house_system(params.get("hsys"));
    let houses = if matches!(hsys_index, 8 | 24) {
        let jd = jd_of_chart_json(chart)?;
        let lat = chart["chart"]["geo"]["lat"].as_f64().unwrap_or(0.0);
        let lon = chart["chart"]["geo"]["lon"].as_f64().unwrap_or(0.0);
        let sidereal = chart["chart"]["zodiacal"].as_str() == Some("Sidereal");
        let flags = if sidereal { ephemeris::SIDEREAL } else { 0 };
        let code = if hsys_index == 24 { b'W' } else { b'B' };
        let positions = session.houses(jd, lat, lon, code, flags)?;
        let mut list = Vec::new();
        for index in 0..12usize {
            let cusp = positions.cusps[index];
            let next = positions.cusps[(index + 1) % 12];
            list.push(json!({
                "id": format!("House{}", index + 1),
                "lon": cusp,
                "size": norm360(next - cusp),
                "hsys": if code == b'W' { "Whole Sign" } else { "Alcabitus" },
            }));
        }
        Value::Array(list)
    } else {
        lot_source["chart"]["houses"].clone()
    };
    // 南盘：PerChart 的 chart.pars 在建盘（setupSouthChart 之前）算出，随后整表 +180；
    // 故公式必须用「未置换」的盘（lot_source = 同经纬、无 southchart 的建盘）再交
    // compute_western_lots 统一做 south 旋转（$RHouseN 主星取座，旋转前后不等价）。
    let lot_chart = json!({
        "objects": lot_source["chart"]["objects"].clone(),
        "angles": lot_source["chart"]["objects"].as_array().map(|objects| objects
            .iter().filter(|o| ANGLE_ORDER.contains(&o["id"].as_str().unwrap_or("")))
            .cloned().collect::<Vec<Value>>()).unwrap_or_default(),
        "houses": houses,
        "geo": lot_source["chart"]["geo"].clone(),
    });
    let parts = crate::western_lots::compute_western_lots(&lot_chart, params, is_diurnal)?;
    let mut out = Vec::new();
    for part in parts.as_array().cloned().unwrap_or_default() {
        let id = part["id"].as_str().unwrap_or("").to_string();
        out.push(json!({
            "id": id,
            "label": id,
            "lon": part["lon"].clone(),
            "sign": part["sign"].clone(),
            "signlon": part["signlon"].clone(),
            "category": lot_category(&id),
        }));
    }
    Ok(Value::Array(out))
}

// ── fixed_star_hits（astroextra.py 554-600）──────────────────────────────────────────
pub fn fixed_star_hits(
    session: &EphemerisSession,
    chart: &ChartView,
    params: &Value,
    orb: f64,
    by_magnitude: bool,
) -> Result<Value, String> {
    let jd = jd_of(chart)?;
    let sidereal = chart.raw["chart"]["zodiacal"].as_str() == Some("Sidereal");
    let flags = ephemeris::SWIEPH | ephemeris::SPEED | if sidereal { ephemeris::SIDEREAL } else { 0 };
    // perchart._getFixedStars67Cached → relocateSouthObjects：南盘恒星黄经 +180。
    let south = params.get("southchart").map(python_truthy).unwrap_or(false)
        && chart.raw["chart"]["geo"]["lat"].as_f64().unwrap_or(0.0) < 0.0;
    // 星盘 67 名录逐星取基准星等；重复 id（Alcyone/Unuk Alhai）与逐条记录一致。
    let mut hits: Vec<(String, String, f64, String, f64, f64, f64)> = Vec::new();
    // (star, point, orb, cn, mag, star_lon, point_lon)
    let points: Vec<&ChartPoint> = chart
        .points
        .iter()
        .filter(|point| {
            EVENT_PLANETS.contains(&point.id.as_str())
                || ["Asc", "MC", "Desc", "IC"].contains(&point.id.as_str())
        })
        .collect();
    for (star, cn, _search, mag) in FIXED_STAR_ROSTER {
        let position = match session.flatlib_star_coordinates(jd, star, flags) {
            Ok((position, _)) => position,
            Err(_) => continue,
        };
        let slon = if south { norm360(position[0] + 180.0) } else { position[0] };
        let star_orb = if by_magnitude { fixed_star_orb_for_magnitude(mag) } else { orb };
        for point in &points {
            let delta = angle_distance(slon, point.lon);
            if delta <= star_orb {
                hits.push((
                    star.to_string(), point.id.clone(), delta, cn.to_string(), mag, slon, point.lon,
                ));
            }
        }
    }
    // 去重（同星-点取最紧）；再按 王者→比尼→其余、容许度升序稳定排序。
    let mut deduped: Vec<(String, String, f64, String, f64, f64, f64)> = Vec::new();
    for hit in hits {
        match deduped.iter_mut().find(|existing| existing.0 == hit.0 && existing.1 == hit.1) {
            Some(existing) => {
                if hit.2 < existing.2 {
                    *existing = hit;
                }
            }
            None => deduped.push(hit),
        }
    }
    let rank = |star: &str| -> i32 {
        if !royal_watcher(star).is_empty() { 0 }
        else if !behenian_nature(star).is_empty() { 1 }
        else { 2 }
    };
    deduped.sort_by(|a, b| (rank(&a.0), a.2).partial_cmp(&(rank(&b.0), b.2)).unwrap());
    let rows: Vec<Value> = deduped
        .iter()
        .map(|(star, point, delta, cn, mag, slon, point_lon)| {
            json!({
                "star": star, "cn": cn, "mag": mag, "point": point, "orb": delta,
                "starLon": slon, "pointLon": point_lon,
                "sign": sign_name_from_lon(*slon), "signlon": py_mod(*slon, 30.0),
                "behenian": !behenian_nature(star).is_empty(),
                "royal": royal_watcher(star),
                "nature": behenian_nature(star),
            })
        })
        .collect();
    Ok(Value::Array(rows))
}

/// 本命盘儒略日（UT）。
fn jd_of(chart: &ChartView) -> Result<f64, String> {
    jd_of_chart_json(&chart.raw)
}
fn jd_of_chart_json(chart: &Value) -> Result<f64, String> {
    chart["chart"]["date"]["jd"]
        .as_f64()
        .ok_or_else(|| "原生本命盘缺少真实儒略日".to_string())
}

// ── compute_classical_patterns（astroextra.py 603-670）───────────────────────────────
pub fn compute_classical_patterns(chart: &ChartView) -> Value {
    let signed = |a: f64, b: f64| py_mod(a - b + 180.0, 360.0) - 180.0;
    let pts: Vec<&ChartPoint> = chart
        .objects
        .iter()
        .filter(|point| !ANGLE_ORDER.contains(&point.id.as_str()))
        .collect();
    let find = |id: &str| pts.iter().find(|point| point.id == id).copied();
    let is_diurnal = chart.is_diurnal;
    let mut doryphory = Vec::new();
    let mut overcoming = Vec::new();
    let mut besieging = Vec::new();

    let sun = find("Sun");
    let merc_oriental = matches!(
        (sun, find("Mercury")),
        (Some(sun), Some(mercury)) if signed(mercury.lon, sun.lon) < 0.0
    );
    let mut diurnal_planets: Vec<&str> = vec!["Sun", "Jupiter", "Saturn"];
    if merc_oriental {
        diurnal_planets.push("Mercury");
    }
    let mut nocturnal_planets: Vec<&str> = vec!["Moon", "Venus", "Mars"];
    if !merc_oriental {
        nocturnal_planets.push("Mercury");
    }
    let sect_planets = if is_diurnal { diurnal_planets } else { nocturnal_planets };
    let seven: Vec<&str> = SEVEN_PLANETS.to_vec();

    let light = if is_diurnal { "Sun" } else { "Moon" };
    if let Some(light_point) = find(light) {
        let ll = light_point.lon;
        for pid in &sect_planets {
            if *pid == light {
                continue;
            }
            let Some(point) = find(pid) else { continue };
            let el = signed(point.lon, ll);
            if (-15.0..=-7.0).contains(&el) {
                doryphory.push(json!({"planet": pid, "light": light,
                    "elong": crate::acg_engine::py_round(el, 2)}));
            }
        }
    }

    for a in &seven {
        for b in &seven {
            if a == b {
                continue;
            }
            let (Some(pa), Some(pb)) = (find(a), find(b)) else { continue };
            let (Some(sa), Some(sb)) = (
                SIGN_NAMES.iter().position(|s| *s == pa.sign),
                SIGN_NAMES.iter().position(|s| *s == pb.sign),
            ) else {
                continue;
            };
            let off = ((sa as i64 - sb as i64).rem_euclid(12)) as usize;
            if let Some(aspect) = match off {
                8 => Some("trine"),
                9 => Some("square"),
                10 => Some("sextile"),
                _ => None,
            } {
                overcoming.push(json!({"over": a, "under": b, "aspect": aspect,
                    "overSign": pa.sign, "underSign": pb.sign}));
            }
        }
    }

    let malefics = ["Mars", "Saturn"];
    for tid in &seven {
        if malefics.contains(tid) {
            continue;
        }
        let Some(t) = find(tid) else { continue };
        let mut left: Option<(&str, f64)> = None;
        let mut right: Option<(&str, f64)> = None;
        for mid in malefics {
            let Some(point) = find(mid) else { continue };
            let el = signed(point.lon, t.lon);
            if (-7.0..0.0).contains(&el) {
                left = Some((mid, el));
            } else if (0.0..=7.0).contains(&el) {
                right = Some((mid, el));
            }
        }
        if let (Some(left), Some(right)) = (left, right) {
            let between = seven.iter().any(|oid| {
                if [tid, left.0, right.0].contains(oid) {
                    return false;
                }
                let Some(point) = find(oid) else { return false };
                let el = signed(point.lon, t.lon);
                left.1 < el && el < right.1
            });
            if !between {
                besieging.push(json!({"planet": tid, "left": left.0, "right": right.0,
                    "leftOrb": crate::acg_engine::py_round(left.1.abs(), 2),
                    "rightOrb": crate::acg_engine::py_round(right.1.abs(), 2)}));
            }
        }
    }
    json!({"doryphory": doryphory, "overcoming": overcoming, "besieging": besieging})
}

// ── compute_accidental_dignity（astroextra.py 682-758）──────────────────────────────
pub fn compute_accidental_dignity(chart: &ChartView, params: &Value) -> Value {
    let signed = |a: f64, b: f64| py_mod(a - b + 180.0, 360.0) - 180.0;
    let angular = [1usize, 4, 7, 10];
    let succedent = [2usize, 5, 8, 11];
    let inner = ["Mercury", "Venus"];
    let outer = ["Mars", "Jupiter", "Saturn"];
    let malefics = ["Mars", "Saturn"];
    let sun = chart.object("Sun").cloned();
    let obj = |id: &str| chart.object(id).cloned();

    let mut rows: Vec<(i64, Value)> = Vec::new();
    for pid in SEVEN_PLANETS {
        let Some(o) = obj(pid) else { continue };
        let mut score: i64 = 0;
        let mut parts: Vec<&str> = Vec::new();
        let house_num: i64 = o
            .house
            .replace("House", "")
            .parse()
            .unwrap_or(0);
        if angular.contains(&(house_num as usize)) {
            score += 5;
            parts.push("角宫+5");
        } else if succedent.contains(&(house_num as usize)) {
            score += 3;
            parts.push("续宫+3");
        } else if house_num != 0 {
            score -= 2;
            parts.push("果宫-2");
        }
        let ms = o.mean_speed();
        let sp = Some(o.lonspeed);
        if let (Some(ms), Some(sp)) = (ms, sp) {
            if pid != "Sun" && pid != "Moon" {
                if sp.abs() > ms.abs() {
                    score += 2;
                    parts.push("行速+2");
                } else {
                    score -= 2;
                    parts.push("行迟-2");
                }
            }
        }
        if let Some(sun) = &sun {
            if pid != "Sun" {
                let el = signed(o.lon, sun.lon);
                if outer.contains(&pid) && el < 0.0 {
                    score += 2;
                    parts.push("东出+2");
                } else if inner.contains(&pid) && el > 0.0 {
                    score += 2;
                    parts.push("西入+2");
                }
            }
        }
        match o.phase() {
            Some("free") => { score += 5; parts.push("自由光+5"); }
            Some("combust") => { score -= 5; parts.push("焦伤-5"); }
            Some("cazimi") => { score += 5; parts.push("核心+5"); }
            _ => {}
        }
        if pid == "Moon" {
            if let Some(sun) = &sun {
                let me = py_mod(o.lon - sun.lon, 360.0);
                if me > 0.0 && me < 180.0 {
                    score += 2;
                    parts.push("增光+2");
                } else {
                    score -= 2;
                    parts.push("减光-2");
                }
            }
        }
        for (bid, weight, label) in [
            ("Jupiter", 5, "会木+5"), ("Venus", 4, "会金+4"),
            ("Saturn", -5, "会土-5"), ("Mars", -4, "会火-4"),
        ] {
            if bid == pid {
                continue;
            }
            if let Some(other) = obj(bid) {
                if chart.wheel_in_orb(pid, bid, 0.0, signed(o.lon, other.lon).abs(), params) {
                    score += weight;
                    parts.push(label);
                }
            }
        }
        if o.joy() == Some(true) {
            score += 5;
            parts.push("喜乐+5");
        }
        if !malefics.contains(&pid) {
            let mut left = false;
            let mut right = false;
            for mid in malefics {
                if let Some(point) = obj(mid) {
                    let el = signed(point.lon, o.lon);
                    if (-7.0..0.0).contains(&el) {
                        left = true;
                    } else if (0.0..=7.0).contains(&el) {
                        right = true;
                    }
                }
            }
            if left && right {
                score -= 5;
                parts.push("围攻-5");
            }
        }
        rows.push((score, json!({"planet": pid, "score": score, "factors": parts})));
    }
    rows.sort_by(|a, b| b.0.cmp(&a.0));
    Value::Array(rows.into_iter().map(|(_, row)| row).collect())
}

// ── compute_bonification（astroextra.py 761-797）─────────────────────────────────────
pub fn compute_bonification(chart: &ChartView, params: &Value) -> Value {
    let signed = |a: f64, b: f64| py_mod(a - b + 180.0, 360.0) - 180.0;
    let ben = ["Jupiter", "Venus"];
    let mal = ["Saturn", "Mars"];
    let mut out = Vec::new();
    for tid in SEVEN_PLANETS {
        let Some(t) = chart.object(tid) else { continue };
        let mut bon = Vec::new();
        let mut maltreated = Vec::new();
        for src in ben.iter().chain(mal.iter()) {
            if *src == tid {
                continue;
            }
            let Some(source) = chart.object(src) else { continue };
            let rel: Option<&str> =
                if chart.wheel_in_orb(tid, src, 0.0, signed(t.lon, source.lon).abs(), params) {
                    Some("会合")
                } else {
                    match (SIGN_NAMES.iter().position(|s| *s == source.sign),
                           SIGN_NAMES.iter().position(|s| *s == t.sign)) {
                        (Some(sa), Some(sb)) => {
                            let off = ((sa as i64 - sb as i64).rem_euclid(12)) as usize;
                            match off {
                                8 => Some("三分压制"),
                                9 => Some("四分压制"),
                                10 => Some("六分压制"),
                                _ => None,
                            }
                        }
                        _ => None,
                    }
                };
            if let Some(rel) = rel {
                if ben.contains(src) {
                    bon.push(json!({"by": src, "rel": rel}));
                } else {
                    maltreated.push(json!({"by": src, "rel": rel}));
                }
            }
        }
        if !bon.is_empty() || !maltreated.is_empty() {
            out.push(json!({"planet": tid, "bonified": bon, "maltreated": maltreated}));
        }
    }
    Value::Array(out)
}

// ── compute_aspect_dynamics（astroextra.py 804-970）─────────────────────────────────
pub fn compute_aspect_dynamics(chart: &ChartView, params: &Value, void_classical: bool) -> Value {
    let ptolemy = [0.0, 60.0, 90.0, 120.0, 180.0];
    let objs: Vec<&ChartPoint> = SEVEN_PLANETS
        .iter()
        .filter_map(|id| chart.object(id))
        .collect();
    let ids: Vec<&str> = objs.iter().map(|o| o.id.as_str()).collect();
    let diff = |a: f64, b: f64| (py_mod(a - b + 180.0, 360.0) - 180.0).abs();

    let applying = |a: &ChartPoint, b: &ChartPoint, asp: f64| -> bool {
        let now = (diff(a.lon, b.lon) - asp).abs();
        let nxt = (diff(a.lon + a.lonspeed * 0.02, b.lon + b.lonspeed * 0.02) - asp).abs();
        nxt < now
    };

    let mut aspects: Vec<Value> = Vec::new();
    for (i, a) in ids.iter().enumerate() {
        let pa = objs[i];
        for b in ids.iter().skip(i + 1) {
            let pb = chart.object(b).unwrap();
            for asp in ptolemy {
                let d = diff(pa.lon, pb.lon);
                if chart.wheel_in_orb(a, b, asp, (d - asp).abs(), params) {
                    let (Some(sa), Some(sb)) = (
                        SIGN_NAMES.iter().position(|s| *s == pa.sign),
                        SIGN_NAMES.iter().position(|s| *s == pb.sign),
                    ) else { continue };
                    let off = ((sa as i64 - sb as i64).rem_euclid(12)) as usize;
                    let hand = if [9, 10, 11, 8].contains(&off) { "dexter" } else { "sinister" };
                    aspects.push(json!({"a": a, "b": b, "aspect": asp,
                        "orb": crate::acg_engine::py_round((d - asp).abs(), 2),
                        "applying": applying(pa, pb, asp), "hand": hand}));
                    break;
                }
            }
        }
    }
    let speeds: Vec<(&str, f64)> = ids
        .iter()
        .map(|id| (*id, chart.object(id).map(|o| o.lonspeed.abs()).unwrap_or(0.0)))
        .collect();
    let speed_of = |id: &str| speeds.iter().find(|(name, _)| *name == id).map(|(_, s)| *s).unwrap_or(0.0);

    // 传光 translation。
    let mut translation = Vec::new();
    for mover in &ids {
        let seps: Vec<&Value> = aspects.iter().filter(|x| {
            (x["a"].as_str() == Some(mover) || x["b"].as_str() == Some(mover))
                && x["applying"] == json!(false)
        }).collect();
        let apps: Vec<&Value> = aspects.iter().filter(|x| {
            (x["a"].as_str() == Some(mover) || x["b"].as_str() == Some(mover))
                && x["applying"] == json!(true)
        }).collect();
        for s in seps {
            let other_s = if s["a"].as_str() == Some(mover) { s["b"].as_str().unwrap() } else { s["a"].as_str().unwrap() };
            for ap in &apps {
                let other_a = if ap["a"].as_str() == Some(mover) { ap["b"].as_str().unwrap() } else { ap["a"].as_str().unwrap() };
                if other_s != other_a
                    && speed_of(mover) >= speed_of(other_s)
                    && speed_of(mover) >= speed_of(other_a)
                {
                    translation.push(json!({"mover": mover, "from": other_s, "to": other_a}));
                }
            }
        }
    }
    // 聚光 collection。
    let mut aspect_set: Vec<(String, String)> = Vec::new();
    for x in &aspects {
        let a = x["a"].as_str().unwrap().to_string();
        let b = x["b"].as_str().unwrap().to_string();
        aspect_set.push((a.clone(), b.clone()));
        aspect_set.push((b, a));
    }
    let mut collection = Vec::new();
    for collector in &ids {
        let incoming: Vec<&Value> = aspects.iter().filter(|x| {
            (x["a"].as_str() == Some(collector) || x["b"].as_str() == Some(collector))
                && x["applying"] == json!(true)
        }).collect();
        let fasters: Vec<&str> = incoming.iter().filter_map(|x| {
            let other = if x["a"].as_str() == Some(collector) { x["b"].as_str().unwrap() } else { x["a"].as_str().unwrap() };
            (speed_of(other) > speed_of(collector)).then_some(other)
        }).collect();
        for m in 0..fasters.len() {
            for n in (m + 1)..fasters.len() {
                if !aspect_set.contains(&(fasters[m].to_string(), fasters[n].to_string())) {
                    collection.push(json!({"collector": collector, "p1": fasters[m], "p2": fasters[n]}));
                }
            }
        }
    }
    // 不合意 aversion。
    let mut aversion = Vec::new();
    for (i, a) in ids.iter().enumerate() {
        let pa = objs[i];
        for b in ids.iter().skip(i + 1) {
            let pb = chart.object(b).unwrap();
            let (Some(sa), Some(sb)) = (
                SIGN_NAMES.iter().position(|s| *s == pa.sign),
                SIGN_NAMES.iter().position(|s| *s == pb.sign),
            ) else { continue };
            let off = ((sa as i64 - sb as i64).rem_euclid(12)) as usize;
            if [1, 5, 7, 11].contains(&off) {
                aversion.push(json!({"a": a, "b": b}));
            }
        }
    }
    // 交点弯曲 bending。
    let mut bending = Vec::new();
    if let Some(node) = chart.object("North Node") {
        for id in &ids {
            let Some(point) = chart.object(id) else { continue };
            for (target, tag) in [(node.lon + 90.0, "北弯"), (node.lon - 90.0, "南弯")] {
                if diff(point.lon, py_mod(target, 360.0)) <= 3.0 {
                    bending.push(json!({"planet": id, "at": tag}));
                }
            }
        }
    }
    // 入相清单（施动星 = 更快者；r = 已 round(2) 的 orb）。
    let mut applying_list: Vec<(String, String, f64, f64)> = Vec::new();
    for x in &aspects {
        if x["applying"] != json!(true) {
            continue;
        }
        let a = x["a"].as_str().unwrap();
        let b = x["b"].as_str().unwrap();
        let (mover, target) = if speed_of(a) >= speed_of(b) { (a, b) } else { (b, a) };
        applying_list.push((
            mover.to_string(), target.to_string(),
            x["aspect"].as_f64().unwrap(), x["orb"].as_f64().unwrap(),
        ));
    }
    // 空亡 void。
    let mut void = Vec::new();
    let void_id: Option<&str> = if chart.object("Moon").is_some() {
        Some("Moon")
    } else {
        ids.first().copied()
    };
    if let Some(void_id) = void_id {
        if let Some(vo) = chart.object(void_id) {
            let raw_speed = vo.lonspeed;
            let window = if void_classical {
                30.0
            } else if raw_speed < 0.0 {
                vo.signlon
            } else {
                30.0 - vo.signlon
            };
            let mut will_perfect = false;
            let mut next_within: Option<f64> = None;
            for (mover, target, _, r) in &applying_list {
                if mover != void_id && target != void_id {
                    continue;
                }
                if *r <= window {
                    will_perfect = true;
                    if next_within.is_none() || *r < next_within.unwrap() {
                        next_within = Some(*r);
                    }
                }
            }
            if !will_perfect {
                void.push(json!({"planet": void_id, "window": crate::acg_engine::py_round(window, 2),
                    "mode": if void_classical { "classical" } else { "sign" }}));
            }
        }
    }
    // 阻止 prohibition。
    let mut prohibition = Vec::new();
    for ab in &applying_list {
        let (a, b) = (&ab.0, &ab.1);
        for cb in &applying_list {
            if cb.1 != *b || cb.0 == *a {
                continue;
            }
            let c = &cb.0;
            if cb.3 < ab.3 && speed_of(c) > speed_of(a) {
                prohibition.push(json!({"blocker": c, "between": a, "to": b,
                    "rBlocker": crate::acg_engine::py_round(cb.3, 2),
                    "rOriginal": crate::acg_engine::py_round(ab.3, 2)}));
            }
        }
    }
    // 挫败 frustration。
    let mut frustration = Vec::new();
    for ab in &applying_list {
        let (a, b) = (&ab.0, &ab.1);
        for bd in &applying_list {
            if bd.0 != *b && bd.1 != *b {
                continue;
            }
            let d = if bd.0 == *b { &bd.1 } else { &bd.0 };
            if d == a || d == b {
                continue;
            }
            if bd.3 < ab.3 {
                frustration.push(json!({"frustrated": a, "via": b, "to": d,
                    "rOriginal": crate::acg_engine::py_round(ab.3, 2),
                    "rDefect": crate::acg_engine::py_round(bd.3, 2)}));
            }
        }
    }
    // 收回 refranation（每施动星只记首个入相）。
    let mut refranation = Vec::new();
    let mut seen_refran: Vec<String> = Vec::new();
    for ab in &applying_list {
        let a = &ab.0;
        if seen_refran.contains(a) {
            continue;
        }
        if let Some(o) = chart.object(a) {
            let sp = o.lonspeed;
            let ms = o.mean_speed();
            let tiny = ms.map(|ms| ms.abs() > 0.0 && sp.abs() < ms.abs() * 0.04).unwrap_or(false)
                || sp.abs() < 0.0005;
            if tiny {
                refranation.push(json!({"planet": a, "to": ab.1,
                    "r": crate::acg_engine::py_round(ab.3, 2)}));
                seen_refran.push(a.to_string());
            }
        }
    }
    json!({
        "aspects": aspects, "translation": translation, "collection": collection,
        "aversion": aversion, "bending": bending, "void": void,
        "prohibition": prohibition, "frustration": frustration, "refranation": refranation,
    })
}

// ── compute_topic_almuten（astroextra.py 981-998）───────────────────────────────────
pub fn compute_topic_almuten(chart: &ChartView, dignities: &DignitySet) -> Value {
    let mut out = Vec::new();
    for (label, house_num, significator) in TOPIC_HOUSES {
        let winner = chart
            .houses
            .iter()
            .find(|house| house["id"].as_str() == Some(format!("House{house_num}").as_str()))
            .and_then(|house| {
                let sign = house["sign"].as_str()?;
                let signlon = house["signlon"].as_f64()?;
                let dig = dignities.info(sign, signlon);
                let mut scores: Vec<(String, i64)> = Vec::new();
                for (key, score) in DIGNITY_SCORES {
                    if let Some(oid) = dig.get(key).and_then(Value::as_str) {
                        if !oid.is_empty() {
                            match scores.iter_mut().find(|(id, _)| id == oid) {
                                Some((_, total)) => *total += score,
                                None => scores.push((oid.to_string(), score)),
                            }
                        }
                    }
                }
                // max(scores.items(), key=score)：同分取插入序第一个。
                let mut best: Option<(String, i64)> = None;
                for (oid, score) in &scores {
                    if best.as_ref().map(|(_, s)| score > s).unwrap_or(true) {
                        best = Some((oid.clone(), *score));
                    }
                }
                best.map(|(oid, _)| oid)
            });
        out.push(json!({"topic": label, "house": house_num, "significator": significator,
            "almuten": winner}));
    }
    Value::Array(out)
}

// ── Temperament（flatlib protocols/temperament.py + props）──────────────────────────
struct TemperamentFactor {
    element: &'static str,
}
/// flatlib `aspects` 的请求级轨策略（`perchart.push_classical_request` 的第七族
/// `push_request_orb_policy(orbSystem, luminaryOrbBonus)` 等价物）。
///
/// 参考侧 `astroextra.py:1247` 用 `push_classical_request(params)` 把整套古典口径压进
/// 全局临界区，`analyze_chart` 全段（含 `Temperament.getScore()`）都在这套口径下求值；
/// 默认 `perObject` + `lumBonus=0` 与历史行为逐字节相同，所以只有请求显式给了
/// `orbSystem`/`luminaryOrbBonus` 时结果才会变。
#[derive(Clone, Copy)]
struct AspectOrbs {
    mode: &'static str,
    lum_bonus: f64,
}
impl AspectOrbs {
    /// flatlib `aspects.push_request_orb_policy` 的解析与守卫（非有限/出 (0,1) 归零）。
    fn from_params(params: &Value) -> Self {
        let mode = match params.get("orbSystem").and_then(Value::as_str) {
            Some("byAspect") => "byAspect",
            Some("wholeSign") => "wholeSign",
            Some("wholeSignMoiety") => "wholeSignMoiety",
            _ => "perObject",
        };
        let mut lum_bonus = match params.get("luminaryOrbBonus") {
            Some(Value::Number(n)) => n.as_f64().unwrap_or(0.0),
            Some(Value::String(s)) => s.trim().parse::<f64>().unwrap_or(0.0),
            _ => 0.0,
        } / 100.0;
        if !lum_bonus.is_finite() || lum_bonus < 0.0 || lum_bonus > 1.0 {
            lum_bonus = 0.0;
        }
        Self { mode, lum_bonus }
    }
    /// flatlib `aspects._effOrb`（v3.16.0）：日、月且自身轨 > 0 才按 lumBonus 放大，其余原值。
    fn eff(&self, point: &ChartPoint, params: &Value) -> Option<f64> {
        let base = point.orb(params)?;
        if self.lum_bonus > 0.0 && base > 0.0 && LUM_BONUS_IDS.contains(&point.id.as_str()) {
            Some(base * (1.0 + self.lum_bonus))
        } else {
            Some(base)
        }
    }
    /// flatlib `aspects._signDistanceMatches`：星座序距 ×30 == 相位角。
    fn sign_matches(&self, a: &ChartPoint, b: &ChartPoint, asp: f64) -> bool {
        let (Some(left), Some(right)) = (
            SIGN_NAMES.iter().position(|s| *s == a.sign),
            SIGN_NAMES.iter().position(|s| *s == b.sign),
        ) else {
            return false;
        };
        let distance = (left as i64 - right as i64).rem_euclid(12);
        let distance = distance.min(12 - distance);
        (distance * 30) as f64 == asp.trunc()
    }
}
/// flatlib `aspects._aspectDict`（四档轨体系；默认 perObject 与历史行为一致）。
fn aspect_within(
    active: &ChartPoint,
    passive: &ChartPoint,
    asp_list: &[f64],
    params: &Value,
    orbs: &AspectOrbs,
) -> Option<f64> {
    if active.id == passive.id || active.id == "Syzygy" {
        return None;
    }
    let sep = closest_distance(active.lon, passive.lon);
    let abs_sep = sep.abs();
    for asp in asp_list {
        let orb = (abs_sep - asp).abs();
        if [0.0, 60.0, 90.0, 120.0, 180.0].contains(asp) {
            match orbs.mode {
                "byAspect" => {
                    let limit = BY_ASPECT_ORBS
                        .iter()
                        .find(|(angle, _)| *angle == *asp as i64)
                        .map(|(_, limit)| *limit)
                        .unwrap_or(MAX_MINOR_ASP_ORB);
                    if limit < orb {
                        continue;
                    }
                }
                "wholeSign" => {
                    if !orbs.sign_matches(active, passive, *asp) {
                        continue;
                    }
                }
                "wholeSignMoiety" => {
                    if !orbs.sign_matches(active, passive, *asp) {
                        continue;
                    }
                    let left = orbs.eff(active, params).unwrap_or(0.0);
                    let right = orbs.eff(passive, params).unwrap_or(0.0);
                    if (left + right) / 2.0 < orb {
                        continue;
                    }
                }
                _ => {
                    // perObject（历史口径）：任一星轨覆盖即成相。
                    let small = |value: Option<f64>| value.map(|v| v < orb).unwrap_or(true);
                    if small(orbs.eff(active, params)) && small(orbs.eff(passive, params)) {
                        continue;
                    }
                }
            }
        } else if MAX_MINOR_ASP_ORB < orb {
            continue;
        }
        if ["Pars Fortuna", "Purple Clouds", "Dark Moon", "North Node", "South Node",
            "MoonSun", "SaturnMars", "JupiterVenus"].contains(&active.id.as_str())
            && *asp != 0.0
        {
            continue;
        }
        return Some(orb);
    }
    None
}
/// flatlib `ObjectList.getObjectsAspecting(point, aspList)`：对每个 `isPlanet()` 且
/// `aspects.isAspecting(obj, point, aspList)` 成立者收集；`isAspecting` 的终判是
/// `aspDict["orb"] < obj1.orb()`，注意这里用的是**原始轨**而不是 `_effOrb`（参考如此）。
fn object_aspecting(
    chart: &ChartView,
    point: &ChartPoint,
    asp_list: &[f64],
    params: &Value,
    orbs: &AspectOrbs,
) -> Vec<ChartPoint> {
    chart
        .objects
        .iter()
        .filter(|obj| obj.is_planet() && !MIDDLE_POINTS.contains(&obj.id.as_str()))
        .filter(|obj| {
            aspect_within(obj, point, asp_list, params, orbs)
                .map(|orb| obj.orb(params).map(|own| orb < own).unwrap_or(false))
                .unwrap_or(false)
        })
        .cloned()
        .collect()
}
fn active_passive<'a>(a: &'a ChartPoint, b: &'a ChartPoint) -> (&'a ChartPoint, &'a ChartPoint) {
    let speed_a = if a.is_planet() { a.lonspeed.abs() } else { -1.0 };
    let speed_b = if b.is_planet() { b.lonspeed.abs() } else { -1.0 };
    if speed_a > speed_b { (a, b) } else { (b, a) }
}
pub fn compute_temperament(chart: &ChartView, params: &Value) -> Value {
    // perchart.push_classical_request 的第七族（orbSystem/luminaryOrbBonus）：参考侧
    // astroextra.py:1247 在整个 analyze_chart 期间持有它，Temperament 也在这套口径下求值。
    let orbs = AspectOrbs::from_params(params);
    let mut factors: Vec<TemperamentFactor> = Vec::new();
    // 月相因子（flatlib chart.getMoonPhase()，单次求得供所有 Moon 因子复用）。
    let moon_phase_element: &'static str = match (chart.object("Sun"), chart.object("Moon")) {
        (Some(sun), Some(moon)) => {
            let dist = py_mod(moon.lon - sun.lon, 360.0);
            let phase = if dist < 90.0 {
                "First Quarter"
            } else if dist < 180.0 {
                "Second Quarter"
            } else if dist < 270.0 {
                "Third Quarter"
            } else {
                "Last Quarter"
            };
            moonphase_element(phase)
        }
        _ => "Water",
    };
    let push_string_element = |factors: &mut Vec<TemperamentFactor>, sign: &str| {
        if let Some(element) = sign_element_by_order(sign) {
            factors.push(TemperamentFactor { element });
        }
    };
    // flatlib singleFactor 分支：日→季元素 / 月→月相元素 / 七政→(有相?座元素:行星元素) / 其余不记。
    let push_planet = |factors: &mut Vec<TemperamentFactor>, id: &str, sign: &str, aspect: Option<f64>| {
        if id == "Sun" {
            if let Some(season) = sign_sunseason(sign) {
                factors.push(TemperamentFactor { element: sunseason_element(season) });
            }
        } else if id == "Moon" {
            factors.push(TemperamentFactor { element: moon_phase_element });
        } else if SEVEN_PLANETS.contains(&id) {
            if aspect.is_some() {
                if let Some(element) = sign_element_by_order(sign) {
                    factors.push(TemperamentFactor { element });
                }
            } else if let Some(element) = planet_element(id) {
                factors.push(TemperamentFactor { element });
            }
        }
    };
    let asc = chart.point("Asc").cloned();
    if let Some(asc) = &asc {
        push_string_element(&mut factors, &asc.sign);
    }
    // 上升主星（essential.ruler(asc.sign)，默认表）。
    if let Some(dignities) = DignitySet::new(params, chart.is_diurnal).ok() {
        if let Some(asc) = &asc {
            let ruler = dignities.info(&asc.sign, asc.signlon)["ruler"]
                .as_str().unwrap_or("").to_string();
            if let Some(ruler_point) = chart.object(&ruler) {
                push_planet(&mut factors, &ruler, &ruler_point.sign, None);
            }
            push_string_element(&mut factors, &ruler_point_sign(chart, &ruler));
        }
    }
    // 一宫行星（整宫判据同 flatlib House.inHouse：Chart 建盘 hsys index 0/24 走整宫分支）。
    let whole_sign_house = matches!(xuanyu_ephe::chart_parameters::house_system(params.get("hsys")), 0 | 24);
    let house1_planets: Vec<ChartPoint> = chart
        .objects
        .iter()
        .filter(|obj| {
            let advance = params.get("houseCuspAdvance").and_then(py_float)
                .filter(|v| [0.0, 1.0, 3.0, 5.0].contains(v)).unwrap_or(5.0);
            let offset = if whole_sign_house { 0.0 } else { -advance };
            let (Some(cusp), Some(size)) = (
                chart.houses.iter().find(|h| h["id"] == json!("House1")).and_then(|h| h["lon"].as_f64()),
                chart.houses.iter().find(|h| h["id"] == json!("House1")).and_then(|h| h["size"].as_f64()),
            ) else { return false };
            py_mod(obj.lon - (cusp + offset), 360.0) < size
        })
        .cloned()
        .collect();
    for obj in &house1_planets {
        if SEVEN_PLANETS.contains(&obj.id.as_str()) {
            push_planet(&mut factors, &obj.id, &obj.sign, None);
        }
    }
    // 合上升（严格 < 自身容许度）且不在 1 宫。
    if let Some(asc) = &asc {
        for obj in object_aspecting(chart, asc, &[0.0], params, &orbs) {
            if house1_planets.iter().any(|h| h.id == obj.id) {
                continue;
            }
            push_planet(&mut factors, &obj.id, &obj.sign, None);
        }
        for obj in object_aspecting(chart, asc, &[60.0, 90.0, 120.0, 180.0], params, &orbs) {
            let (active, passive) = active_passive(&obj, asc);
            let aspect = aspect_within(active, passive, &[60.0, 90.0, 120.0, 180.0], params, &orbs);
            push_planet(&mut factors, &obj.id, &obj.sign, aspect);
        }
    }
    // 月亮。
    if let Some(moon) = chart.object("Moon").cloned() {
        push_string_element(&mut factors, &moon.sign);
        factors.push(TemperamentFactor { element: moon_phase_element });
        if let Some(dignities) = DignitySet::new(params, chart.is_diurnal).ok() {
            let moon_ruler = dignities.info(&moon.sign, moon.signlon)["ruler"]
                .as_str().unwrap_or("").to_string();
            push_string_element(&mut factors, &ruler_point_sign(chart, &moon_ruler));
        }
        for obj in object_aspecting(chart, &moon, &[0.0], params, &orbs) {
            push_planet(&mut factors, &obj.id, &obj.sign, None);
        }
        for obj in object_aspecting(chart, &moon, &[60.0, 90.0, 120.0, 180.0], params, &orbs) {
            let (active, passive) = active_passive(&obj, &moon);
            let aspect = aspect_within(active, passive, &[60.0, 90.0, 120.0, 180.0], params, &orbs);
            push_planet(&mut factors, &obj.id, &obj.sign, aspect);
        }
    }
    // 太阳季（日因子用季元素，非行星元素）。
    if let Some(sun) = chart.object("Sun") {
        if let Some(season) = sign_sunseason(&sun.sign) {
            factors.push(TemperamentFactor { element: sunseason_element(season) });
        }
    }
    // 计分。
    let mut temperaments = json!({"Choleric": 0, "Melancholic": 0, "Sanguine": 0, "Phlegmatic": 0});
    let mut qualities = json!({"Hot": 0, "Cold": 0, "Dry": 0, "Humid": 0});
    for factor in &factors {
        let temperament = match factor.element {
            "Fire" => "Choleric",
            "Earth" => "Melancholic",
            "Air" => "Sanguine",
            _ => "Phlegmatic",
        };
        temperaments[temperament] = json!(temperaments[temperament].as_i64().unwrap_or(0) + 1);
        let quality = match temperament {
            "Choleric" => ["Hot", "Dry"],
            "Melancholic" => ["Cold", "Dry"],
            "Sanguine" => ["Hot", "Humid"],
            _ => ["Cold", "Humid"],
        };
        for q in quality {
            qualities[q] = json!(qualities[q].as_i64().unwrap_or(0) + 1);
        }
    }
    json!({"temperaments": temperaments, "qualities": qualities})
}
fn ruler_point_sign(chart: &ChartView, ruler: &str) -> String {
    chart.object(ruler).map(|point| point.sign.clone()).unwrap_or_default()
}

// ── compute_planetary_hours（astroextra.py 1010-1119）───────────────────────────────
pub fn compute_planetary_hours(params: &Value) -> Result<Option<Value>, String> {
    crate::planetary_hours::compute_planetary_hours(params)
}

// ── compute_egyptian_calendar（astroextra.py 1206-1239）─────────────────────────────
fn heliacal_jd(geo: [f64; 3], atmo: [f64; 4], observer: [f64; 6], body: &str, event: i32, jd: f64)
    -> Result<f64, String>
{
    let mut geo = geo;
    let mut atmo = atmo;
    let mut observer = observer;
    let name = std::ffi::CString::new(body).map_err(|_| "Invalid Swiss name")?;
    let mut name: Vec<c_char> = name.into_bytes_with_nul().into_iter().map(|b| b as c_char).collect();
    let mut result = [0.0f64; 50];
    let mut error = [0 as c_char; 256];
    let status = unsafe {
        swe_heliacal_ut(jd, geo.as_mut_ptr(), atmo.as_mut_ptr(), observer.as_mut_ptr(),
            name.as_mut_ptr(), event, ephemeris::SWIEPH | 256, result.as_mut_ptr(), error.as_mut_ptr())
    };
    if status < 0 || !result[0].is_finite() {
        let msg = unsafe { std::ffi::CStr::from_ptr(error.as_ptr()) }
            .to_string_lossy()
            .trim()
            .to_owned();
        if !msg.is_empty() {
            return Err(format!("swisseph.heliacal_ut: {msg}"));
        }
        return Err("heliacal search failed".into());
    }
    Ok(result[0])
}

pub fn compute_egyptian_calendar(chart: &ChartView, params: &Value) -> Value {
    let mut out = Map::new();
    let zone = zone_str_of(params);
    let geo = [
        geo_to_degree(params.get("lon"), 'e', 'w'),
        geo_to_degree(params.get("lat"), 'n', 's'),
        field_float(params, "altitude", 0.0),
    ];
    let atmo = [1013.25, 15.0, 40.0, 0.25];
    let observer = [36.0, 1.0, 0.0, 0.0, 0.0, 0.0];
    // v3.12 calendars.py: historical year input and a civil New Year search seed.
    let sirius = (|| -> Result<(), String> {
        let date = params.get("date").and_then(Value::as_str).unwrap_or("");
        let ad = params.get("ad").and_then(Value::as_i64).unwrap_or(1);
        let (year, _, _) = ephemeris::civil_calendar::parse_date(date, ad)?;
        let jd0 = ephemeris::civil_calendar::julday(year, 1, 1, 0.0);
        let jd = heliacal_jd(geo, atmo, observer, "Sirius", 1, jd0)?;
        let rising = date_time_from_jd(jd, &zone)["date"].clone();
        let rising_text = rising.as_str().unwrap_or("").to_string();
        let sirius_year = ephemeris::civil_calendar::display_year(
            ephemeris::civil_calendar::parse_date(&rising_text, 1)?.0);
        out.insert("siriusRising".into(), rising);
        out.insert("siriusYear".into(), json!(sirius_year));
        Ok(())
    })();
    if sirius.is_err() {
        out.insert("siriusRising".into(), Value::Null);
    }
    if let Some(asc) = chart.point("Asc") {
        let d = (asc.lon / 10.0).floor() as i64 % 36;
        out.insert("decanIndex".into(), json!(d + 1));
        out.insert("decanSign".into(), json!(asc.sign));
        if let Ok(dignities) = DignitySet::new(params, chart.is_diurnal) {
            out.insert("decanRuler".into(), dignities.info(&asc.sign, asc.signlon)["face"].clone());
        }
    }
    Value::Object(out)
}

// ── compute_babylonian_stars（astroextra.py 1145-1203）──────────────────────────────
pub fn compute_babylonian_stars(session: &EphemerisSession, chart: &ChartView) -> Result<Value, String> {
    let jd = jd_of(chart)?;
    let sidereal = chart.raw["chart"]["zodiacal"].as_str() == Some("Sidereal");
    let flags = ephemeris::SWIEPH | if sidereal { ephemeris::SIDEREAL } else { 0 };
    let mut stars: Vec<(String, String, f64, f64)> = Vec::new();
    for (name, cn, modern) in BABYLON_STARS {
        let Ok(position) = session.fixed_star(jd, name, flags) else { continue };
        stars.push((cn.to_string(), modern.to_string(), py_mod(position[0], 360.0), position[1]));
    }
    if stars.is_empty() {
        return Ok(json!([]));
    }
    let mut out = Vec::new();
    for pid in SEVEN_PLANETS {
        let Some(point) = chart.object(pid) else { continue };
        let plon = point.lon;
        let plat = point.lat;
        let mut best: Option<&(String, String, f64, f64)> = None;
        let mut bestd = 999.0f64;
        for star in &stars {
            let d = angle_distance(star.2, plon);
            if d < bestd {
                bestd = d;
                best = Some(star);
            }
        }
        let Some(best) = best else { continue };
        let lat_diff = plat - best.3;
        let lon_signed = py_mod(plon - best.2 + 540.0, 360.0) - 180.0;
        let total_cubits = bestd / BABYLON_CUBIT_DEG;
        let cubits = total_cubits.trunc() as i64;
        let mut fingers = crate::acg_engine::py_round((total_cubits - cubits as f64) * 24.0, 0) as i64;
        let mut cubits = cubits;
        if fingers == 24 {
            cubits += 1;
            fingers = 0;
        }
        out.push(json!({
            "planet": pid,
            "star": best.1,
            "cn": best.0,
            "dist": crate::acg_engine::py_round(bestd, 2),
            "conj": bestd < 1.0,
            "latDir": if lat_diff >= 0.0 { "上" } else { "下" },
            "lonDir": if lon_signed >= 0.0 { "后" } else { "前" },
            "latDiff": crate::acg_engine::py_round(lat_diff.abs(), 2),
            "lonDiff": crate::acg_engine::py_round(lon_signed.abs(), 2),
            "cubits": cubits,
            "fingers": fingers,
        }));
    }
    Ok(Value::Array(out))
}

// ── analyze_chart（astroextra.py 1242-1283 端点入口）────────────────────────────────
pub fn analyze_chart(data: &Value) -> Result<Value, String> {
    let params = base_params(data);
    // 先建本命盘（其内部自持会话，不可与外层会话嵌套）；再建本模块会话（恒星/升落/偕日）。
    let chart = crate::astro_engine::compute_western_chart(&params)?;
    // 南盘 lots 需「south 置换前」建盘口径；重算须在会话建立前完成（EphemerisSession 不可重入）。
    let lot_source = if params.get("southchart").map(python_truthy).unwrap_or(false) {
        let mut source_params = params.clone();
        if let Some(map) = source_params.as_object_mut() {
            map.remove("southchart");
        }
        crate::astro_engine::compute_western_chart(&source_params)
            .unwrap_or_else(|_| chart.clone())
    } else {
        chart.clone()
    };
    let view = chart_view(&chart, &params)?;
    let session = EphemerisSession::new(session_sidereal_mode(&params))?;
    let dignities = DignitySet::new(&params, view.is_diurnal)?;

    let patterns = detect_patterns(&view.points);
    let distribution_value = distribution(
        &view.points,
        view.point("Asc").map(|point| point.lon),
        view.point("MC").map(|point| point.lon),
    );
    let almutem = almuten_table(&view, &params, &dignities);
    let temperament = compute_temperament(&view, &params);
    let lots = extra_lots(&session, &chart, &lot_source, &params, view.is_diurnal)?;
    let fallback_orb = json!(1.0);
    let star_orb_value = match data.get("fixedStarOrb") {
        Some(value) => value,
        None => data.get("starOrb").unwrap_or(&fallback_orb),
    };
    let star_orb = safe_float(Some(star_orb_value), 1.0);
    let by_magnitude = data.get("fixedStarOrbMode").and_then(Value::as_str) == Some("byMagnitude")
        || data.get("starOrbMode").and_then(Value::as_str) == Some("byMagnitude");
    let star_hits = fixed_star_hits(&session, &view, &params, star_orb, by_magnitude)?;
    let classical = compute_classical_patterns(&view);
    let accidental = compute_accidental_dignity(&view, &params);
    let bonification = compute_bonification(&view, &params);
    let aspect_dynamics = compute_aspect_dynamics(
        &view, &params, to_bool(data.get("voidClassical"), false));
    let topic = compute_topic_almuten(&view, &dignities);
    let hours = crate::planetary_hours::compute_planetary_hours_with_session(&session, &params)?;
    let egyptian = compute_egyptian_calendar(&view, &params);
    let babylonian = compute_babylonian_stars(&session, &view)?;

    Ok(json!({
        "patterns": patterns,
        "distribution": distribution_value,
        "almutem": almutem,
        "temperament": temperament,
        "extraLots": lots,
        "fixedStarHits": star_hits,
        "classicalPatterns": classical,
        "accidentalDignity": accidental,
        "bonification": bonification,
        "aspectDynamics": aspect_dynamics,
        "topicAlmuten": topic,
        "planetaryHours": hours,
        "egyptianCalendar": egyptian,
        "babylonianStars": babylonian,
    }))
}

// ── build_ephemeris（astroextra.py 1285-1747）───────────────────────────────────────
/// Swiss 体号（`PLANET_SWISS_IDS` 的十体）。
fn swe_body(id: &str) -> Option<i32> {
    Some(match id {
        "Sun" => 0,
        "Moon" => 1,
        "Mercury" => 2,
        "Venus" => 3,
        "Mars" => 4,
        "Jupiter" => 5,
        "Saturn" => 6,
        "Uranus" => 7,
        "Neptune" => 8,
        "Pluto" => 9,
        _ => return None,
    })
}
/// astroextra `swe_lon(body, jd)`（geo 中心；返回 (norm360(lon), speed, xx)）。
fn swe_lon(session: &EphemerisSession, body: &str, jd: f64) -> Result<(f64, f64, [f64; 6]), String> {
    let id = swe_body(body).ok_or_else(|| format!("非原版星历体: {body}"))?;
    let row = session.planet(jd, id, ephemeris::SWIEPH | ephemeris::SPEED)?;
    Ok((norm360(row[0]), row[3], row))
}
/// astroextra `refine_crossing`（24 次二分）。
fn refine_crossing<F>(f: F, mut a: f64, mut b: f64) -> Result<f64, String>
where
    F: Fn(f64) -> Result<f64, String>,
{
    let mut fa = f(a)?;
    let fb = f(b)?;
    if fa == 0.0 {
        return Ok(a);
    }
    if fb == 0.0 {
        return Ok(b);
    }
    for _ in 0..24 {
        let mid = (a + b) / 2.0;
        let fm = f(mid)?;
        if (fa <= 0.0 && 0.0 <= fm) || (fa >= 0.0 && 0.0 >= fm) {
            b = mid;
        } else {
            a = mid;
            fa = fm;
        }
    }
    Ok((a + b) / 2.0)
}
fn sort_by_jd(events: &mut [Value]) {
    events.sort_by(|a, b| a["jd"].as_f64().unwrap_or(0.0).total_cmp(&b["jd"].as_f64().unwrap_or(0.0)));
}
fn body_list(data: &Value, key: &str, default: &[&'static str]) -> Vec<String> {
    match data.get(key).and_then(Value::as_array) {
        Some(list) if !list.is_empty() => list
            .iter()
            .filter_map(|value| value.as_str().map(str::to_string))
            .collect(),
        _ => default.iter().map(|id| id.to_string()).collect(),
    }
}

/// `calc_ingresses`（含 `refine_crossing`）。
fn calc_ingresses(
    session: &EphemerisSession, start_jd: f64, end_jd: f64, zone: &str, planets: &[String],
) -> Result<Vec<Value>, String> {
    let mut events = Vec::new();
    for body in planets {
        if swe_body(body).is_none() {
            continue;
        }
        let step = if body == "Moon" { 0.25 } else { 1.0 };
        let mut jd = start_jd;
        let (prev_lon, _, _) = swe_lon(session, body, jd)?;
        let mut prev_sign = sign_index(prev_lon);
        while jd < end_jd {
            let next = (jd + step).min(end_jd);
            let (lon, _, _) = swe_lon(session, body, next)?;
            let cur_sign = sign_index(lon);
            if cur_sign != prev_sign {
                let boundary = cur_sign as f64 * 30.0;
                let hit = refine_crossing(
                    |x| Ok(norm180(swe_lon(session, body, x)?.0 - boundary)), jd, next)?;
                let (hit_lon, hit_speed, _) = swe_lon(session, body, hit)?;
                let mut event = date_time_from_jd(hit, zone);
                event["type"] = json!("ingress");
                event["body"] = json!(body);
                event["toSign"] = json!(SIGN_NAMES[cur_sign]);
                event["lon"] = json!(hit_lon);
                event["speed"] = json!(hit_speed);
                events.push(event);
                prev_sign = cur_sign;
            }
            jd = next;
        }
    }
    sort_by_jd(&mut events);
    Ok(events)
}

fn crosses_zero(left: f64, right: f64) -> bool {
    (left <= 0.0 && right >= 0.0) || (left >= 0.0 && right <= 0.0)
}

fn station_longitude_rate(
    session: &EphemerisSession, body: &str, jd: f64, reference_lon: f64,
) -> Result<f64, String> {
    const STEP: f64 = 1.0 / 48.0;
    let mut derivative = 0.0;
    for offset in -12..=12 {
        let x = f64::from(offset);
        // Exact least-squares derivative weight for the center of the
        // reference's 25 equally spaced samples with a quartic fit.
        let weight = x * (51815.0 - 467.0 * x * x) / 10656360.0;
        let lon = swe_lon(session, body, jd + x * STEP)?.0;
        derivative += weight * norm180(lon - reference_lon);
    }
    Ok(derivative / STEP)
}

fn station_moment(
    session: &EphemerisSession, body: &str, mut lo: f64, mut hi: f64,
) -> Result<Option<(f64, &'static str)>, String> {
    let reference_lon = swe_lon(session, body, (lo + hi) / 2.0)?.0;
    let mut before = station_longitude_rate(session, body, lo, reference_lon)?;
    let after = station_longitude_rate(session, body, hi, reference_lon)?;
    if !crosses_zero(before, after) {
        return Ok(None);
    }
    let direction = if after > before { "Direct" } else { "Retrograde" };
    for _ in 0..36 {
        let mid = (lo + hi) / 2.0;
        if mid == lo || mid == hi {
            break;
        }
        let rate = station_longitude_rate(session, body, mid, reference_lon)?;
        if crosses_zero(before, rate) {
            hi = mid;
        } else {
            lo = mid;
            before = rate;
        }
    }
    Ok(Some(((lo + hi) / 2.0, direction)))
}

/// StarQue v3.15 longitude extrema on a fixed daily scan grid.
pub(crate) fn calc_stations(
    session: &EphemerisSession, start_jd: f64, end_jd: f64, zone: f64, planets: &[String],
) -> Result<Vec<Value>, String> {
    let mut events: Vec<Value> = Vec::new();
    let first_day = start_jd.floor() as i64 - 1;
    let last_day = end_jd.ceil() as i64 + 1;
    for body in planets {
        if swe_body(body).is_none() || body == "Sun" || body == "Moon" {
            continue;
        }
        let (_, mut prev_speed, _) = swe_lon(session, body, first_day as f64)?;
        for day in first_day..last_day {
            let jd = day as f64;
            let next = jd + 1.0;
            let (_, speed, _) = swe_lon(session, body, next)?;
            let possible_station = crosses_zero(prev_speed, speed);
            prev_speed = speed;
            if !possible_station {
                continue;
            }
            // Swiss reported speed locates a candidate day. Refine in a
            // wider bracket using only the change in longitude.
            let Some((moment, direction)) = station_moment(session, body, jd - 0.5, next + 0.5)? else {
                continue;
            };
            let hit = (moment * 1440.0).round_ties_even() / 1440.0;
            if !(start_jd..=end_jd).contains(&hit) || events.iter().any(|event|
                event["body"] == body.as_str()
                    && (event["jd"].as_f64().unwrap() - hit).abs() < 0.5
            ) {
                continue;
            }
            let (hit_lon, hit_speed, _) = swe_lon(session, body, hit)?;
            let mut event = ephemeris::civil_calendar::local_datetime(hit, zone);
            event["type"] = json!("station");
            event["body"] = json!(body);
            event["direction"] = json!(direction);
            event["lon"] = json!(hit_lon);
            event["speed"] = json!(hit_speed);
            event["sign"] = json!(sign_name_from_lon(hit_lon));
            event["signlon"] = json!(py_mod(hit_lon, 30.0));
            events.push(event);
        }
    }
    sort_by_jd(&mut events);
    Ok(events)
}

#[cfg(test)]
mod station_direction_tests {
    use super::*;

    #[test]
    fn station_moments_match_v315_and_are_independent_of_scan_start() {
        let session = EphemerisSession::new(None).unwrap();
        let start = ephemeris::julian_day(2030, 1, 1, 0.0, true);
        let end = ephemeris::julian_day(2031, 1, 1, 0.0, true);
        let bodies = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]
            .map(str::to_owned);
        let rows = calc_stations(&session, start, end, 8.0, &bodies).unwrap();
        let stamps: Vec<_> = rows.iter().map(|r| (
            r["datetime"].as_str().unwrap(),
            r["body"].as_str().unwrap(),
            r["direction"].as_str().unwrap(),
        )).collect();
        // Actual v3.15.0 calc_stations output for the same range and zone.
        assert_eq!(stamps, [
            ("2030-01-11 13:45:00", "Mercury", "Direct"),
            ("2030-01-19 11:54:00", "Saturn", "Direct"),
            ("2030-01-27 05:33:00", "Venus", "Direct"),
            ("2030-02-21 07:23:00", "Uranus", "Direct"),
            ("2030-03-13 22:33:00", "Jupiter", "Retrograde"),
            ("2030-04-13 10:33:00", "Mercury", "Retrograde"),
            ("2030-05-07 04:15:00", "Mercury", "Direct"),
            ("2030-05-13 07:13:00", "Pluto", "Retrograde"),
            ("2030-07-15 09:26:00", "Jupiter", "Direct"),
            ("2030-07-17 00:28:00", "Neptune", "Retrograde"),
            ("2030-08-16 09:20:00", "Mercury", "Retrograde"),
            ("2030-09-08 17:28:00", "Mercury", "Direct"),
            ("2030-09-21 05:30:00", "Saturn", "Retrograde"),
            ("2030-09-28 16:27:00", "Uranus", "Retrograde"),
            ("2030-10-23 11:06:00", "Pluto", "Direct"),
            ("2030-12-06 10:47:00", "Mercury", "Retrograde"),
            ("2030-12-22 04:39:00", "Neptune", "Direct"),
            ("2030-12-26 05:14:00", "Mercury", "Direct"),
        ]);
        assert_eq!(
            calc_stations(&session, start - 0.367, end + 0.642, 8.0, &bodies).unwrap(),
            rows,
        );
        let neptune = &rows[9];
        let jd = neptune["jd"].as_f64().unwrap();
        let narrow = calc_stations(&session, jd - 0.1, jd + 0.1, 8.0, &["Neptune".to_owned()]).unwrap();
        assert_eq!(narrow, [neptune.clone()]);
    }

    #[test]
    fn station_direction_matches_motion_after_the_crossing() {
        let session = EphemerisSession::new(None).unwrap();
        let start = ephemeris::julian_day(2026, 11, 1, 0.0, true);
        let end = ephemeris::julian_day(2027, 2, 15, 0.0, true);
        let bodies = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"]
            .iter().map(|body| body.to_string()).collect::<Vec<_>>();
        let stations = calc_stations(&session, start, end, 8.0, &bodies).unwrap();
        assert!(!stations.is_empty());
        for station in stations {
            let jd = station["jd"].as_f64().unwrap();
            let body = station["body"].as_str().unwrap();
            let before = swe_lon(&session, body, jd - 0.25).unwrap().1;
            let after = swe_lon(&session, body, jd + 0.25).unwrap().1;
            assert!(before * after < 0.0, "{body} must cross zero at {jd}");
            let expected = if after > 0.0 { "Direct" } else { "Retrograde" };
            assert_eq!(station["direction"].as_str().unwrap(), expected,
                "{body} at {jd}: speed before={before}, after={after}");
        }
    }
}

fn moon_sun_elongation(session: &EphemerisSession, jd: f64) -> Result<f64, String> {
    let (moon, _, _) = swe_lon(session, "Moon", jd)?;
    let (sun, _, _) = swe_lon(session, "Sun", jd)?;
    Ok(norm360(moon - sun))
}

/// `calc_lunar_phases`。
fn calc_lunar_phases(
    session: &EphemerisSession, start_jd: f64, end_jd: f64, zone: &str,
) -> Result<Vec<Value>, String> {
    let mut events = Vec::new();
    for (target, label) in [(0.0, "New Moon"), (90.0, "First Quarter"),
                            (180.0, "Full Moon"), (270.0, "Last Quarter")] {
        let mut jd = start_jd;
        let mut prev = norm180(moon_sun_elongation(session, jd)? - target);
        while jd < end_jd {
            let next = (jd + 0.5).min(end_jd);
            let cur = norm180(moon_sun_elongation(session, next)? - target);
            if ((prev <= 0.0 && 0.0 <= cur) || (prev >= 0.0 && 0.0 >= cur))
                && (cur - prev).abs() < 180.0
            {
                let hit = refine_crossing(
                    |x| Ok(norm180(moon_sun_elongation(session, x)? - target)), jd, next)?;
                let (moon_lon, _, _) = swe_lon(session, "Moon", hit)?;
                let (sun_lon, _, _) = swe_lon(session, "Sun", hit)?;
                let mut event = date_time_from_jd(hit, zone);
                event["type"] = json!("lunar_phase");
                event["phase"] = json!(label);
                event["moonLon"] = json!(moon_lon);
                event["sunLon"] = json!(sun_lon);
                event["sign"] = json!(sign_name_from_lon(moon_lon));
                event["signlon"] = json!(py_mod(moon_lon, 30.0));
                events.push(event);
            }
            prev = cur;
            jd = next;
        }
    }
    sort_by_jd(&mut events);
    Ok(events)
}

fn eclipse_type(flags: i32, lunar: bool) -> String {
    let mut kinds = Vec::new();
    if flags & 4 != 0 { kinds.push("total"); }
    if flags & 8 != 0 { kinds.push("annular"); }
    if flags & 32 != 0 { kinds.push("hybrid"); }
    if flags & 16 != 0 { kinds.push("partial"); }
    if lunar && flags & 64 != 0 { kinds.push("penumbral"); }
    if kinds.is_empty() { "eclipse".into() } else { kinds.join("/") }
}
fn eclipse_band(digit: Option<f64>) -> Option<&'static str> {
    let digit = digit?;
    Some(if digit < 3.0 { "小" } else if digit < 7.0 { "中" } else if digit < 12.0 { "大" } else { "全" })
}
fn syzygy_near(session: &EphemerisSession, e_jd: f64, target: f64) -> f64 {
    let f = |t: f64| -> Result<f64, String> {
        let (sun, _, _) = swe_lon(session, "Sun", t)?;
        let (moon, _, _) = swe_lon(session, "Moon", t)?;
        Ok(py_mod(moon - sun - target + 180.0, 360.0) - 180.0)
    };
    let mut lo = e_jd - 1.5;
    let mut hi = e_jd + 1.5;
    let Ok(mut flo) = f(lo) else { return e_jd };
    let Ok(fhi) = f(hi) else { return e_jd };
    if (flo < 0.0) == (fhi < 0.0) {
        return e_jd;
    }
    for _ in 0..40 {
        let mid = (lo + hi) / 2.0;
        let Ok(fmid) = f(mid) else { return e_jd };
        if (flo < 0.0) == (fmid < 0.0) {
            lo = mid;
            flo = fmid;
        } else {
            hi = mid;
        }
    }
    (lo + hi) / 2.0
}

/// `_calc_eclipses_inner` + `calc_eclipses`（域外失败整体回落空表）。
fn calc_eclipses(
    session: &EphemerisSession, start_jd: f64, end_jd: f64, zone: &str, time_mode: &str,
) -> Vec<Value> {
    let mut events = Vec::new();
    for (lunar, event_type, body, target) in
        [(false, "solar_eclipse", "Sun", 0.0), (true, "lunar_eclipse", "Moon", 180.0)]
    {
        let mut jd = start_jd - 1.0;
        for _ in 0..400 {
            let Ok((flags, tret)) = session.eclipse_next(jd, lunar) else { return Vec::new() };
            let e_jd = tret[0];
            if e_jd > end_jd {
                break;
            }
            if e_jd >= start_jd {
                let Ok((lon, _, _)) = swe_lon(session, body, e_jd) else { return Vec::new() };
                let mag = session.eclipse_magnitude(e_jd, lunar).ok();
                let digit = mag.map(|m| crate::acg_engine::py_round(m * 12.0, 1));
                let display = if time_mode == "syzygy" { syzygy_near(session, e_jd, target) } else { e_jd };
                let mut event = date_time_from_jd(display, zone);
                event["type"] = json!(event_type);
                event["eclipseType"] = json!(eclipse_type(flags, lunar));
                event["body"] = json!(body);
                event["lon"] = json!(lon);
                event["sign"] = json!(sign_name_from_lon(lon));
                event["signlon"] = json!(py_mod(lon, 30.0));
                event["magnitude"] = json!(mag);
                event["digit"] = json!(digit);
                event["band"] = json!(eclipse_band(digit));
                events.push(event);
            }
            jd = e_jd + 1.0;
        }
    }
    sort_by_jd(&mut events);
    events
}

/// `calc_daily_positions`。
fn calc_daily_positions(
    session: &EphemerisSession, start_jd: f64, end_jd: f64, zone: &str,
    planets: &[String], max_days: i64,
) -> Result<Vec<Value>, String> {
    let mut rows = Vec::new();
    let mut days = (end_jd - start_jd).floor() as i64 + 1;
    if days > max_days {
        days = max_days;
    }
    for index in 0..days {
        let jd = start_jd + index as f64;
        let mut row = date_time_from_jd(jd, zone);
        let mut positions = Map::new();
        for body in planets {
            if swe_body(body).is_none() {
                continue;
            }
            let (lon, speed, xx) = swe_lon(session, body, jd)?;
            positions.insert(body.clone(), json!({
                "lon": lon,
                "sign": sign_name_from_lon(lon),
                "signlon": py_mod(lon, 30.0),
                "speed": speed,
                "retrograde": speed < 0.0,
                "lat": xx[1],
                "distance": xx[2],
            }));
        }
        row["positions"] = Value::Object(positions);
        rows.push(row);
    }
    Ok(rows)
}

/// astroextra `signed_aspect_delta`（行运触发过零函数）。
fn signed_aspect_delta(lon_a: f64, lon_b: f64, aspect: f64) -> f64 {
    if aspect <= 0.0 {
        norm180(lon_a - lon_b)
    } else if aspect >= 180.0 {
        norm180(lon_a - lon_b - 180.0)
    } else {
        norm180(lon_a - lon_b).abs() - aspect
    }
}

/// `calc_transit_aspects`（含 stats 回填）。
fn calc_transit_aspects(
    params: &Value, start_jd: f64, end_jd: f64, zone: &str, planets: &[String],
    natal_points: &[String], aspects: &[f64], max_hits: usize,
) -> (Vec<Value>, usize, bool) {
    let Ok(chart) = crate::astro_engine::compute_western_chart(params) else {
        return (Vec::new(), 0, false);
    };
    let Ok(view) = chart_view(&chart, params) else { return (Vec::new(), 0, false) };
    let natal: Vec<(String, f64)> = view
        .points
        .iter()
        .filter(|point| natal_points.contains(&point.id))
        .map(|point| (point.id.clone(), point.lon))
        .collect();
    let Ok(session) = EphemerisSession::new(session_sidereal_mode(params)) else {
        return (Vec::new(), 0, false);
    };
    let mut events: Vec<Value> = Vec::new();
    for body in planets {
        if swe_body(body).is_none() {
            continue;
        }
        let step = if body == "Moon" { 0.25 } else { 1.0 };
        let mut grid: Vec<(f64, f64)> = Vec::new();
        let Ok((lon0, _, _)) = swe_lon(&session, body, start_jd) else { continue };
        grid.push((start_jd, lon0));
        let mut jd = start_jd;
        while jd < end_jd {
            let next = (jd + step).min(end_jd);
            let Ok((lon, _, _)) = swe_lon(&session, body, next) else { break };
            grid.push((next, lon));
            jd = next;
        }
        for (natal_id, natal_lon) in &natal {
            for aspect in aspects {
                let target = *aspect;
                let mut prev = signed_aspect_delta(grid[0].1, *natal_lon, target);
                for gi in 1..grid.len() {
                    let (jd_prev, _) = grid[gi - 1];
                    let (next, cur_lon) = grid[gi];
                    let cur = signed_aspect_delta(cur_lon, *natal_lon, target);
                    if ((prev <= 0.0 && 0.0 <= cur) || (prev >= 0.0 && 0.0 >= cur))
                        && (prev - cur).abs() < 180.0
                    {
                        let hit = refine_crossing(
                            |x| Ok(signed_aspect_delta(swe_lon(&session, body, x)?.0, *natal_lon, target)),
                            jd_prev, next,
                        );
                        let Ok(hit_jd) = hit else { continue };
                        let Ok((hit_lon, hit_speed, _)) = swe_lon(&session, body, hit_jd) else { continue };
                        let mut event = date_time_from_jd(hit_jd, zone);
                        event["type"] = json!("transit_aspect");
                        event["transitBody"] = json!(body);
                        event["natalPoint"] = json!(natal_id);
                        event["aspect"] = json!(target);
                        event["orb"] = json!(signed_aspect_delta(hit_lon, *natal_lon, target).abs());
                        event["lon"] = json!(hit_lon);
                        event["speed"] = json!(hit_speed);
                        event["sign"] = json!(sign_name_from_lon(hit_lon));
                        event["signlon"] = json!(py_mod(hit_lon, 30.0));
                        events.push(event);
                    }
                    prev = cur;
                }
            }
        }
    }
    sort_by_jd(&mut events);
    let total = events.len();
    let truncated = max_hits != 0 && total > max_hits;
    if truncated {
        events.truncate(max_hits);
    }
    (events, total, truncated)
}

/// `calc_rise_set`（含原版 retflag 透传；极区 -2 不报错）。
fn calc_rise_set(start_jd: f64, data: &Value, planets: &[String]) -> Vec<Value> {
    let geo = [
        geo_to_degree(data.get("lon"), 'e', 'w'),
        geo_to_degree(data.get("lat"), 'n', 's'),
        field_float(data, "altitude", 0.0),
    ];
    let zone = data.get("zone").and_then(Value::as_str).unwrap_or("+00:00");
    let zero = (start_jd - 0.5).floor() + 0.5;
    let mut rows = Vec::new();
    for body in planets {
        let Some(id) = swe_body(body) else { continue };
        let mut item = json!({"body": body});
        for (key, flag) in [("rise", 1), ("set", 2), ("upperTransit", 4), ("lowerTransit", 8)] {
            let mut geo = geo;
            let mut result = [0.0f64; 10];
            let mut error = [0 as c_char; 256];
            let status = unsafe {
                swe_rise_trans(zero, id, std::ptr::null_mut(), ephemeris::SWIEPH, flag,
                    geo.as_mut_ptr(), 0.0, 0.0, result.as_mut_ptr(), error.as_mut_ptr())
            };
            let mut stamp = date_time_from_jd(result[0], zone);
            stamp["retflag"] = json!(status);
            item[key] = stamp;
        }
        rows.push(item);
    }
    rows
}

/// `calc_phenomena`。
fn calc_phenomena(start_jd: f64, planets: &[String]) -> Vec<Value> {
    let mut rows = Vec::new();
    for body in planets {
        let Some(id) = swe_body(body) else { continue };
        let mut attr = [0.0f64; 20];
        let mut error = [0 as c_char; 256];
        let status = unsafe {
            swe_pheno_ut(start_jd, id, ephemeris::SWIEPH, attr.as_mut_ptr(), error.as_mut_ptr())
        };
        if status < 0 || attr[..5].iter().any(|v| !v.is_finite()) {
            rows.push(json!({"body": body, "err": "Swiss phenomenon failed"}));
        } else {
            rows.push(json!({
                "body": body,
                "phaseAngle": attr[0],
                "phase": attr[1],
                "elongation": attr[2],
                "apparentDiameter": attr[3],
                "magnitude": attr[4],
            }));
        }
    }
    rows
}

/// `calc_heliacal`（水金火木土；SWIEPH|HELFLAG_HIGH_PRECISION）。
fn calc_heliacal(start_jd: f64, data: &Value, planets: &[String]) -> Vec<Value> {
    let geo = [
        geo_to_degree(data.get("lon"), 'e', 'w'),
        geo_to_degree(data.get("lat"), 'n', 's'),
        field_float(data, "altitude", 0.0),
    ];
    let atmo = [1013.25, 15.0, 40.0, 0.25];
    let observer = [36.0, 1.0, 0.0, 0.0, 0.0, 0.0];
    let zone = data.get("zone").and_then(Value::as_str).unwrap_or("+00:00");
    let mut rows = Vec::new();
    for body in planets {
        if !["Mercury", "Venus", "Mars", "Jupiter", "Saturn"].contains(&body.as_str()) {
            continue;
        }
        let mut item = json!({"body": body});
        for (key, event) in [("rising", 1), ("setting", 2)] {
            match heliacal_jd(geo, atmo, observer, body, event, start_jd) {
                Ok(jd) => item[key] = date_time_from_jd(jd, zone),
                Err(why) => item[key] = json!({"err": why}),
            }
        }
        rows.push(item);
    }
    rows
}

/// Python 真值。
fn python_truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(flag) => *flag,
        Value::Number(number) => number.as_f64() != Some(0.0),
        Value::String(text) => !text.is_empty(),
        Value::Array(items) => !items.is_empty(),
        Value::Object(map) => !map.is_empty(),
    }
}
/// Python `a or b`（falsy → b）。
fn python_or<'a>(first: Option<&'a Value>, second: Option<&'a Value>) -> Option<&'a Value> {
    match first {
        Some(value) if python_truthy(value) => Some(value),
        _ => second,
    }
}

pub fn build_ephemeris(data: &Value) -> Result<Value, String> {
    let params = base_params(data);
    let zone = zone_str_of(&params);
    let start_value = python_or(data.get("startDate"), data.get("date"))
        .and_then(Value::as_str)
        .map(str::to_string)
        .ok_or("星历需要 startDate 或 date")?;
    let end_owned = json!(start_value);
    let end_value = match python_or(data.get("endDate"), Some(&end_owned)) {
        Some(Value::String(text)) => text.clone(),
        _ => start_value.clone(),
    };
    let start_time = data.get("startTime").and_then(Value::as_str).unwrap_or("00:00:00");
    let end_time = data.get("endTime").and_then(Value::as_str).unwrap_or("23:59:59");
    let mut q = params.clone();
    q["date"] = json!(start_value);
    ephemeris::civil_calendar::reset_ad_for_date(&mut q);
    q["time"] = json!(start_time);
    let start_jd = xuanyu_ephe::chart_parameters::chart_time(&q)?.jd;
    q["date"] = json!(end_value);
    ephemeris::civil_calendar::reset_ad_for_date(&mut q);
    q["time"] = json!(end_time);
    let end_dt = xuanyu_ephe::chart_parameters::chart_time(&q)?.jd;
    let mut end_jd = end_dt.max(start_jd + 1.0);
    let requested_end_jd = end_jd;
    let range_limit_days = 732.0;
    let daily_limit_days = 370i64;
    if end_jd - start_jd > range_limit_days {
        end_jd = start_jd + range_limit_days;
    }
    let planets = body_list(data, "planets", &EVENT_PLANETS);
    let natal_points = body_list(data, "natalPoints", &[
        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Asc", "MC",
    ]);
    let aspects: Vec<f64> = match data.get("aspects").and_then(Value::as_array) {
        Some(list) if !list.is_empty() => list.iter().filter_map(py_float).collect(),
        _ => vec![0.0, 60.0, 90.0, 120.0, 180.0],
    };
    let include_transits = to_bool(data.get("includeTransits"), true);
    let (transit_aspects, transit_total, transit_truncated) = if include_transits {
        calc_transit_aspects(&params, start_jd, end_jd, &zone, &planets, &natal_points,
            &aspects, 600)
    } else {
        (Vec::new(), 0, false)
    };
    let daily_days = (end_jd - start_jd).floor() as i64 + 1;
    let session = EphemerisSession::new(session_sidereal_mode(&params))?;
    let daily = calc_daily_positions(&session, start_jd, end_jd, &zone, &planets, daily_limit_days)?;
    let ingresses = calc_ingresses(&session, start_jd, end_jd, &zone, &planets)?;
    let stations = calc_stations(&session, start_jd, end_jd, zone_value(&zone), &planets)?;
    let lunar_phases = calc_lunar_phases(&session, start_jd, end_jd, &zone)?;
    let eclipse_mode = data.get("eclipseTimeMode").and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .unwrap_or("max");
    let eclipses = calc_eclipses(&session, start_jd, end_jd, &zone, eclipse_mode);
    let rise_set = calc_rise_set(start_jd, &params, &planets);
    let phenomena = calc_phenomena(start_jd, &planets);
    let heliacal = calc_heliacal(start_jd, &params, &planets);
    Ok(json!({
        "params": {
            "startDate": date_time_from_jd(start_jd, &zone),
            "endDate": date_time_from_jd(end_jd, &zone),
            "planets": planets,
            "natalPoints": natal_points,
            "aspects": aspects,
            "limits": {
                "rangeDays": range_limit_days,
                "rangeTruncated": requested_end_jd > end_jd,
                "requestedEndDate": date_time_from_jd(requested_end_jd, &zone),
                "dailyDays": daily_limit_days,
                "dailyTruncated": daily_days > daily_limit_days,
                "transitLimit": 600,
                "transitTotal": transit_total,
                "transitTruncated": transit_truncated,
            },
        },
        "dailyPositions": daily,
        "ingresses": ingresses,
        "stations": stations,
        "lunarPhases": lunar_phases,
        "eclipses": eclipses,
        "transitAspects": transit_aspects,
        "riseSet": rise_set,
        "phenomena": phenomena,
        "heliacal": heliacal,
    }))
}
