//! 旧 Spring BFF 契约层：`ModuleInput.validate` + `ModuleArguments.map` 的逐字移植。
//! 产物 = 核心端点返回的 `Result`（即旧 `/charts/calculate` 响应的 `result` 字段）。
//!
//! 参考：backend/src/main/java/com/horosa/mobile/{ModuleInput,ModuleArguments,ModuleCatalog,ApiError}.java
use serde_json::{json, Map, Value};

// C 类（Python 固定核心）已按「一技法一文件」拆进 kinds/c-python-core/（batch 1：analysis/chart3d/secondary）。
pub mod astro_derived;
pub mod astro_predictive;
pub mod chart_reference_api;
pub mod astroextra_reference_api;
pub mod astro_relative;
pub mod calculation_endpoints;
pub(crate) mod calc_cache;
pub mod calculate_v1;
pub mod western_calculation_endpoints;
pub mod fenzhi_season;
pub mod predictive_rpc;
pub mod reference_techniques;
pub mod kin_python;
pub mod shusuan_kinastro;
pub mod cetian_mount;
pub mod nongli_calendar;
// A 类（旧 Java 原生）五个 kind 已按「一技法一文件」拆进 kinds/a-java-native/；
// bazi_ziwei 只剩 re-export，nongli_calendar 只剩历法引擎。
pub mod kinds;
/// 领域驱动技法架构：按「命 · 卜 · 工具」统一模块化归集
pub mod domains;
#[cfg(test)]
pub mod goldens;

/// 对应 ApiError：InvalidInput → 400 `INVALID_INPUT`；Engine → 500 `ENGINE_ERROR`。
#[derive(Debug)]
pub enum ContractError {
    InvalidInput,
    Engine(String),
}

#[derive(Clone, Copy, PartialEq)]
pub enum FType {
    Integer,
    Number,
    Text,
    Date,
    ReferenceDate,
    Time,
    Zone,
    Boolean,
    Select,
    IntegerArray,
    CastSeed,
    SiderealAyanamsa,
    JsonTable,
}

#[derive(Clone, Copy)]
pub enum DVal {
    Str(&'static str),
    Int(i64),
    Bool(bool),
}

pub struct Field {
    pub key: &'static str,
    pub ftype: FType,
    pub required: bool,
    pub default: Option<DVal>,
    pub min: Option<f64>,
    pub max: Option<f64>,
    pub max_length: Option<usize>,
    pub choices: Option<&'static [&'static str]>,
}

pub struct Module {
    pub kind: &'static str,
    pub python: bool,
    pub path: &'static str,
    pub fields: &'static [Field],
}

const fn integer(key: &'static str, value: i64, min: i64, max: i64) -> Field {
    Field {
        key,
        ftype: FType::Integer,
        required: false,
        default: Some(DVal::Int(value)),
        min: Some(min as f64),
        max: Some(max as f64),
        max_length: None,
        choices: None,
    }
}
const fn cast_seed(key: &'static str, value: i64) -> Field {
    Field { ftype: FType::CastSeed, ..integer(key, value, 0, i32::MAX as i64) }
}

const fn select(key: &'static str, value: &'static str, choices: &'static [&'static str]) -> Field {
    Field {
        key,
        ftype: FType::Select,
        required: false,
        default: Some(DVal::Str(value)),
        min: None,
        max: None,
        max_length: Some(40),
        choices: Some(choices),
    }
}
const fn optional_select(key: &'static str, choices: &'static [&'static str]) -> Field {
    Field { key, ftype: FType::Select, required: false, default: None,
        min: None, max: None, max_length: Some(40), choices: Some(choices) }
}
const fn moment(key: &'static str, ftype: FType, required: bool) -> Field {
    Field {
        key,
        ftype,
        required,
        default: None,
        min: None,
        max: None,
        max_length: Some(match ftype {
            FType::Date | FType::ReferenceDate => 12,
            FType::Time => 8,
            _ => 6,
        }),
        choices: None,
    }
}
const fn coordinate(key: &'static str, required: bool, max: i64) -> Field {
    Field {
        key,
        ftype: FType::Number,
        required,
        default: None,
        min: Some(-(max as f64)),
        max: Some(max as f64),
        max_length: None,
        choices: None,
    }
}
const fn text_field(key: &'static str, default: &'static str, max_length: usize) -> Field {
    Field {
        key,
        ftype: FType::Text,
        required: false,
        default: Some(DVal::Str(default)),
        min: None,
        max: None,
        max_length: Some(max_length),
        choices: None,
    }
}
const fn boolean(key: &'static str, value: bool) -> Field {
    Field {
        key,
        ftype: FType::Boolean,
        required: false,
        default: Some(DVal::Bool(value)),
        min: None,
        max: None,
        max_length: None,
        choices: None,
    }
}
// Five Zhao's six positions are submitted together, in a fixed order.
const fn six_integers(key: &'static str, min: i64, max: i64) -> Field {
    Field { key, ftype: FType::IntegerArray, required: false, default: None,
        min: Some(min as f64), max: Some(max as f64), max_length: Some(6), choices: None }
}
const fn branch(key: &'static str, value: Option<DVal>) -> Field {
    Field {
        key,
        ftype: FType::Select,
        required: false,
        default: value,
        min: None,
        max: None,
        max_length: Some(40),
        choices: Some(&BRANCHES),
    }
}
const fn second_person_select(key: &'static str) -> Field {
    Field {
        key,
        ftype: FType::Select,
        required: true,
        default: None,
        min: None,
        max: None,
        max_length: Some(40),
        choices: Some(&["male", "female"]),
    }
}
const fn module(kind: &'static str, python: bool, path: &'static str, fields: &'static [Field]) -> Module {
    Module { kind, python, path, fields }
}

static BRANCHES: [&str; 12] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
static ZR_STARTS: [&str; 13] = [
    "Pars Fortuna",
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius",
    "Capricorn", "Aquarius", "Pisces",
];
static ARC_SOURCES: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
static QIMEN_MODES: [&str; 5] = ["hour", "year", "minute", "golden", "overall"];
static QIJU_METHODS: [&str; 4] = ["zhirun", "chaibu", "maoshan", "wurun"];
static SCHOOLS: [&str; 2] = ["转盘", "飞盘"];
static CENTERS: [&str; 11] = ["geo", "helio", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];

static TARGET_PLAIN: [Field; 4] = [
    moment("targetDate", FType::Date, true),
    moment("targetTime", FType::Time, true),
    optional_select("minorVariant", &["synodic", "sidereal", "engine"]),
    number_option("orb", 0.0, 30.0),
];
static TARGET_ARC: [Field; 5] = [
    moment("targetDate", FType::ReferenceDate, true),
    moment("targetTime", FType::Time, false),
    moment("targetZone", FType::Zone, false),
    coordinate("targetLatitude", false, 90),
    coordinate("targetLongitude", false, 180),
];
static TARGET_PLANET: [Field; 6] = [
    moment("targetDate", FType::ReferenceDate, true),
    moment("targetTime", FType::Time, false),
    moment("targetZone", FType::Zone, false),
    coordinate("targetLatitude", false, 90),
    coordinate("targetLongitude", false, 180),
    select("arcSource", "Moon", &ARC_SOURCES),
];
static SECOND_PERSON: [Field; 11] = [
    moment("secondDate", FType::Date, true),
    moment("secondTime", FType::Time, true),
    moment("secondZone", FType::Zone, true),
    coordinate("secondLatitude", true, 90),
    coordinate("secondLongitude", true, 180),
    second_person_select("secondGender"),
    optional(text_field("innerName", "", 80)),
    optional(text_field("secondName", "", 80)),
    optional(boolean("innerStrongRecption", true)),
    optional(boolean("secondStrongRecption", true)),
    optional(boolean("relativeExactCoordinates", false)),
];
static LINGQI_FIELDS: [Field; 3] = [
    integer("up", 0, 0, 4),
    integer("middle", 0, 0, 4),
    integer("down", 0, 0, 4),
];
static QIMEN_FIELDS: [Field; 5] = [
    select("qimenMode", "hour", &QIMEN_MODES),
    select("qijuMethod", "zhirun", &QIJU_METHODS),
    select("school", "转盘", &SCHOOLS),
    boolean("after23NewDay", true),
    boolean("lateZiHourUseNextDay", true),
];
/// 八字 options：底层 `xuanyu-bazi`/`astrostudycn` 已实现这些开关；
/// 此前契约层为空，导致所有显式 option 被 400 拒绝。
static BAZI_FIELDS: [Field; 13] = [
    integer("timeAlg", 0, 0, 3),
    integer("phaseType", 0, 0, 2),
    select("godKeyPos", "年日", &["年", "日", "年日"]),
    boolean("after23NewDay", true),
    boolean("lateZiHourUseNextDay", true),
    select("minggongMethod", "shufa", &["tongxing", "shufa", "xingming", "fengyou"]),
    select("southMonth", "none", &["none", "chong"]),
    select("guaScheme", "najia", &["najia", "fangwei"]),
    select("jieqiFrame", "apparent", &["apparent", "absolute"]),
    optional(select("luRenGe", "luren", &["luren", "benqi"])),
    boolean("adjustJieqi", false),
    boolean("useZodicalLon", false),
    integer("ad", 1, 0, 1),
];
// Optional so existing Java-compatible callers retain their historical defaults.
static ZIWEI_FIELDS: [Field; 4] = [
    optional(integer("timeAlg", 0, 0, 1)),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
    optional(text_field("sihua", "", 4096)),
];
static SHAOZI_KE: [&str; 8] = ["初刻", "二刻", "三刻", "四刻", "五刻", "六刻", "七刻", "八刻"];
static HEAVENLY_STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
static SHAOZI_FIELDS: [Field; 9] = [
    select("ke", "初刻", &SHAOZI_KE),
    boolean("useKey", true),
    optional_select("shaoziSex", &["male", "female"]),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
    optional(text_field("yearGz", "", 2)),
    optional(text_field("monthGz", "", 2)),
    optional(text_field("dayGz", "", 2)),
    optional(text_field("hourGz", "", 2)),
];
const TIEBAN_WITNESS_YEAR_MAX: i64 = 16799;
static TIEBAN_FIELDS: [Field; 17] = [
    optional_select("tiebanSex", &["male", "female"]),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
    optional_select("method", &["kunji", "suanpan"]),
    optional(integer("startAge", 0, 0, 120)),
    optional(integer("dayunSteps", 8, 1, 12)),
    optional(text_field("yearGz", "", 2)),
    optional(text_field("monthGz", "", 2)),
    optional(text_field("dayGz", "", 2)),
    optional(text_field("hourGz", "", 2)),
    optional(integer("fatherBirthYear", 1, 1, TIEBAN_WITNESS_YEAR_MAX)),
    optional(integer("fatherDeathYear", 1, 1, TIEBAN_WITNESS_YEAR_MAX)),
    optional(integer("motherBirthYear", 1, 1, TIEBAN_WITNESS_YEAR_MAX)),
    optional(integer("motherDeathYear", 1, 1, TIEBAN_WITNESS_YEAR_MAX)),
    optional(text_field("siblingsInfo", "", 1000)),
    optional(text_field("maritalStatus", "", 1000)),
    optional(text_field("childrenInfo", "", 1000)),
];
static FENDJING_FIELDS: [Field; 6] = [
    boolean("stemOverride", false),
    optional_select("yearStem", &HEAVENLY_STEMS),
    optional_select("hourStem", &HEAVENLY_STEMS),
    optional_select("fendjingSex", &["male", "female"]),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
];
// Optional fields leave the legacy Java adapter's default behavior intact.
static BEIJI_FIELDS: [Field; 5] = [
    optional_select("beijiSex", &["male", "female"]),
    optional_select("beijiKeMode", &["auto", "manual"]),
    optional(integer("beijiKe", 1, 1, 8)),
    optional(text_field("beijiLookupCode", "", 64)),
    optional(text_field("beijiKeyword", "", 256)),
];
// 南极工作台的选择值以手稿库繁体键传递，空的“自出”选项由调用方省略。
static NANJI_FIELDS: [Field; 17] = [
    optional_select("nanjiSex", &["male", "female"]),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
    optional_select("nanjiMode", &["solar", "manual"]),
    Field { default: None, ..integer("nanjiLunarYear", 2026, 1, 16799) },
    Field { default: None, ..integer("nanjiSolarMonth", 1, 1, 12) },
    branch("nanjiHourZhi", None),
    Field { default: None, ..boolean("nanjiAfterLichun", true) },
    optional_select("nanjiDayGan", &HEAVENLY_STEMS),
    branch("nanjiDayZhi", None),
    optional_select("nanjiSection", &["子部", "丑部", "寅部", "卯部", "辰部", "巳部", "午部", "未部", "申部", "酉部", "戌部", "亥部"]),
    optional_select("nanjiJianchu", &["建", "除", "滿", "满", "平", "定", "執", "执", "破", "危", "成", "收", "開", "开", "閉", "闭"]),
    optional_select("nanjiXiu", &["角", "亢", "氏", "氐", "房", "心", "尾", "箕", "斗", "牛", "女", "虛", "虚", "危", "室", "壁", "奎", "婁", "娄", "胃", "昴", "畢", "毕", "觜", "嘴", "參", "参", "井", "鬼", "柳", "星", "張", "张", "翼", "翌", "軫", "轸"]),
    optional_select("nanjiPasswordCode", &["海異山同", "山異海同", "將脫這際", "除柳", "蕉局", "財勝局", "原比", "花牌同乾", "跳重", "重肘", "則要荊茨", "天地局", "陰盛"]),
    Field { default: None, ..integer("nanjiChart", 1, 1, 18) },
    branch("nanjiPalace", None),
    Field { key: "nanjiDegree", ftype: FType::Number, required: false, default: None,
        min: Some(0.0), max: Some(30.0), max_length: None, choices: None },
];
// The explicit sex field opts the current workbench into the reference UI's
// gender behavior while preserving the older Java-adapter contract for callers
// that never supplied workbench options.
static CHUNZI_FIELDS: [Field; 14] = [
    optional_select("chunziSex", &["male", "female"]),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
    optional_select("chunziKeMode", &["auto", "manual", "none"]),
    optional(integer("chunziKe", 1, 1, 10)),
    optional_select("chunziLunarMode", &["auto", "manual", "none"]),
    optional(integer("chunziLunarMonth", 1, 1, 12)),
    optional(integer("chunziLunarDay", 1, 1, 30)),
    optional_select("chunziMansion", &["角", "亢", "氐", "房", "心", "尾", "箕", "斗", "牛", "女", "虛", "虚", "危", "室", "壁", "奎", "婁", "娄", "胃", "昴", "畢", "毕", "觜", "參", "参", "井", "鬼", "柳", "星", "張", "张", "翼", "軫", "轸"]),
    branch("chunziHourBranch", None),
    optional(integer("chunziResultLimit", 20, 5, 50)),
    optional(text_field("chunziLookupCode", "", 512)),
    optional(text_field("chunziKeyword", "", 256)),
    optional(text_field("chunziTags", "", 512)),
];
static TAIYI_FIELDS: [Field; 9] = [
    integer("style", 3, 0, 5),
    integer("tn", 0, 0, 3),
    select("timeBasis", "direct", &["direct", "trueSolar"]),
    boolean("after23NewDay", true),
    boolean("lateZiHourUseNextDay", true),
    boolean("gameTheory", false),
    boolean("includeDisplayMetadata", false),
    select("yearBound", "pillar", &["pillar", "lunar"]),
    select("dayConst", "sync", &["sync", "literal"]),
];
static XIANQIN_FIELDS: [Field; 1] = [optional_select("xianqinSex", &["male", "female"])];
// The workbench exposes automatic branches; legacy callers still default to 子.
const JINKOU_BRANCHES: [&str; 13] = ["auto", "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const fn jinkou_branch(key: &'static str, default: Option<DVal>) -> Field {
    Field { choices: Some(&JINKOU_BRANCHES), ..branch(key, default) }
}
static JINKOU_FIELDS: [Field; 6] = [
    jinkou_branch("difen", Some(DVal::Str("子"))),
    jinkou_branch("yuejiang", None),
    jinkou_branch("zhanshi", None),
    select("timeBasis", "direct", &["direct", "trueSolar"]),
    boolean("after23NewDay", true),
    boolean("lateZiHourUseNextDay", true),
];
// Optional workbench choices preserve the legacy response for existing callers.
static WANGJI_FIELDS: [Field; 11] = [
    optional(integer("historyYear", 2025, -4712, 9999)),
    optional(select("classicKey", "huangji_jingshi_shu", &["huangji_jingshi_shu", "xinyi_fawei", "guanwu_yanyi"])),
    optional(select("xinyiMethod", "datetime", &["datetime", "number", "direction", "character"])),
    optional(integer("upperNum", 5, 1, 1000000000)),
    optional(integer("lowerNum", 10, 1, 1000000000)),
    optional(integer("upperStrokes", 5, 1, 1000000000)),
    optional(integer("lowerStrokes", 8, 1, 1000000000)),
    optional(select("objectGua", "離", &["乾", "兌", "離", "震", "巽", "坎", "艮", "坤"])),
    optional(select("direction", "南", &["北", "東北", "東", "東南", "南", "西南", "西", "西北", "中"])),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
];
static WUZHAO_FIELDS: [Field; 14] = [
    integer("number", 0, 0, 9),
    optional(select("mode", "ganzhi", &["ganzhi", "day", "hour", "minute", "tang", "dunhuang", "qian", "zhushu"])),
    optional(boolean("manual", false)), six_integers("manualSplits", 1, 35),
    optional(select("shifaVariant", "guayi", &["guayi", "jiaolu"])),
    six_integers("qianThrows", 0, 4), optional(boolean("qianAuto", true)),
    six_integers("zhaoNums", 1, 5), optional(select("xingshenMonth", "lunar", &["lunar", "jieqi"])),
    Field { default: None, ..branch("mingZhi", None) },
    optional_select("gender", &["male", "female"]), optional(cast_seed("castSeed", 0)),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
];
static SEED_FIELDS: [Field; 1] = [cast_seed("seed", 19900101)];
static TAIXUAN_FIELDS: [Field; 3] = [
    cast_seed("seed", 19900101),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
];
static SHENYISHU_FIELDS: [Field; 6] = [
    optional_select("hourSource", &["auto", "manual"]),
    optional(integer("manualHour", 0, 0, 23)),
    optional_select("seasonSource", &["auto", "manual"]),
    optional_select("manualSeason", &["春", "夏", "秋", "冬"]),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
];
static GEOMANCY_FIELDS: [Field; 28] = [
    cast_seed("seed", 19900101),
    optional(select("castMethod", "manual", &["manual", "time", "rng", "dice", "coins", "sand", "tablets", "numbers"])),
    text_field("question", "", 1000),
    optional(select("tradition", "european_classical", &["european_classical", "european_planetary", "european_modern", "arabic_raml", "india_ramal", "greek", "hakata", "sikidy", "ifa"])),
    optional(select("questionType", "custom", &["life", "health", "wealth", "marriage", "career", "children", "journey", "religion", "enemy", "death", "custom"])),
    optional(integer("quesitedHouse", 1, 1, 12)),
    optional(integer("turnTo", 1, 1, 12)),
    optional(select("markStyle", "dots", &["dots", "lines", "bindu", "tablets"])),
    optional(select("direction", "LTR", &["LTR", "RTL"])),
    optional(select("houseProjection", "sequential", &["sequential", "astro_from_chart", "astro_bytwelves", "real_ephemeris"])),
    optional(boolean("wrapHouses", false)),
    optional(boolean("reconciler", true)),
    optional(select("reconcilerMode", "judge_first_mother", &["judge_first_mother", "judge_querent_significator"])),
    optional(boolean("haltEnabled", true)),
    optional(select("compoundMode", "inverse", &["inverse", "reverse"])),
    optional(select("numberSystem", "points", &["points", "planetary", "abjad"])),
    optional(select("houseSystem", "whole_sign", &["whole_sign", "quadrant"])),
    optional(select("ascSource", "h1_figure", &["h1_figure", "fresh_points", "judge_figure", "real_chart"])),
    optional(select("namesSystem", "latin", &["latin", "arabic", "greek", "hebrew", "yoruba"])),
    optional(select("parityScope", "shield16", &["shield16", "mothers", "houses12"])),
    optional(select("housePlacement", "sequential", &["sequential", "angular", "golden_dawn"])),
    optional(select("zodiacSystem", "classical", &["classical", "planetary", "planetary_alt"])),
    optional(select("readingScope", "L3", &["L0", "L1", "L2", "L3", "L4"])),
    optional(text_field("castNumbers", "", 512)),
    optional(boolean("planetaryChart", false)),
    optional(select("planetaryChartZodiac", "classical", &["classical", "planetary_alt"])),
    optional(boolean("planetaryChartNodes", false)),
    optional(boolean("planetaryChartExtras", false)),
];
static HARMONIC_FIELDS: [Field; 4] = [
    integer("harmonic", 9, 1, 360), number_option("orb", 0.0, 30.0),
    optional_select("westNodeType", &["mean", "true"]),
    Field { ftype: FType::SiderealAyanamsa, ..optional(text_field("siderealAyanamsa", "", 40)) },
];
static DRACONIC_FIELDS: [Field; 4] = [
    optional_select("draconicHouses", &["whole", "shift"]), number_option("orb", 0.0, 30.0),
    optional_select("westNodeType", &["mean", "true"]),
    Field { ftype: FType::SiderealAyanamsa, ..optional(text_field("siderealAyanamsa", "", 40)) },
];
static GERMANY_FIELDS: [Field; 13] = [
    optional(boolean("frames", true)), optional(boolean("declination", true)),
    number_option("orb", 0.0, 10.0), number_option("personalOrb", 0.0, 30.0),
    optional_select("school", &["classic", "cosmo"]), optional_select("mpCoord", &["lon", "ra", "decl"]),
    Field { ftype: FType::SiderealAyanamsa, ..optional(text_field("siderealAyanamsa", "", 40)) },
    moment("davisonDate", FType::Date, false), moment("davisonTime", FType::Time, false),
    moment("davisonZone", FType::Zone, false), coordinate("davisonLatitude", false, 90), coordinate("davisonLongitude", false, 180),
    optional(integer("davisonHsys", 0, 0, 24)),
];
const fn number_option(key: &'static str, min: f64, max: f64) -> Field {
    Field {
        min: Some(min),
        max: Some(max),
        ..coordinate(key, false, max as i64)
    }
}

// Defaults and the complete analysis request projection belong to the original
// AstroExtra adapter. Only explicit, validated overrides enter that projection.
static ANALYSIS_FIELDS: [Field; 49] = [
    optional(integer("termsVariant", 0, 0, 4)),
    optional(integer("geminiBoundEmended", 0, 0, 1)),
    optional(integer("leoBoundFirst", 0, 0, 1)),
    optional_select("triplicity", &["Dorothean", "Ptolemaic", "PtolemaicWaterVariant"]),
    optional(integer("dignityDebilities", 1, 0, 1)),
    optional_select("almutenTripMode", &["all", "sectRulerOnly"]),
    optional_select("planetaryHourMethod", &["sunrise", "unequal", "equal24"]),
    optional_select("sectBuffer", &["geo", "ptolemy5", "apparent"]),
    optional_select("sunriseMode", &["center", "apparent"]),
    optional_select("westNodeType", &["mean", "true"]),
    optional(integer("nodeExaltation", 0, 0, 1)),
    number_option("cazimiOrb", 0.0, 30.0),
    number_option("combustOrb", 0.0, 30.0),
    optional(integer("combustOwnChariotExempt", 0, 0, 1)),
    number_option("underBeamsOrb", 0.0, 30.0),
    optional_select("vocMode", &["classic", "lilly", "backend", "by_orb", "by_sign_perfect", "by_sign_orb", "kenodromia", "exempt4"]),
    optional(integer("vocIncludeOuter", 0, 0, 1)),
    optional_select("westLilithType", &["mean", "true"]),
    optional(integer("topocentricMoon", 0, 0, 1)),
    optional_select("viaCombustaVariant", &["standard", "narrow", "scorpioFull", "bothFull"]),
    optional(integer("lotReversal", 1, 0, 1)),
    optional(integer("lotsDocReverse", 0, 0, 1)),
    optional(integer("hermeticLotsReversal", 1, 0, 1)),
    optional_select("erosConstruction", &["paulus", "valens"]),
    optional_select("lotFortuneVariant", &["standard", "moonAboveNight"]),
    optional(integer("lotFatherCombustAlt", 0, 0, 1)),
    optional_select("lotProjection", &["portion", "sign"]),
    optional_select("orbSystem", &["perObject", "byAspect", "wholeSign", "wholeSignMoiety"]),
    optional(integer("luminaryOrbBonus", 0, 0, 100)),
    optional(integer("aspectIncludeCusps", 0, 0, 1)),
    optional(integer("aspectIncludeLots", 0, 0, 1)),
    optional(integer("aspectIncludeMidpoints", 0, 0, 1)),
    number_option("antisciaOrb", 0.0, 30.0),
    number_option("starOrb", 0.0, 30.0),
    number_option("fixedStarOrb", 0.0, 30.0),
    optional_select("starOrbMode", &["school", "byMagnitude"]),
    optional_select("stationMarking", &["off", "exactWindow", "distance", "absSpeed", "relSpeed"]),
    optional_select("solarReturnVariant", &["precise", "hellenistic"]),
    optional_select("returnLatitudeMode", &["ecliptic", "withLatitude"]),
    optional(integer("houseCuspAdvance", 5, 0, 5)),
    optional_select("vulcanCalc", &["off", "weston", "baker"]),
    optional(boolean("voidClassical", false)),
    optional(boolean("tradition", false)),
    optional(boolean("predictive", false)),
    Field { ftype: FType::SiderealAyanamsa, ..optional(text_field("siderealAyanamsa", "", 40)) },
    number_option("userAyanT0", -10_000_000.0, 10_000_000.0),
    number_option("userAyanDeg", -360.0, 360.0),
    Field { ftype: FType::JsonTable, ..optional(text_field("customTermsDay", "", 0)) },
    Field { ftype: FType::JsonTable, ..optional(text_field("customTermsNight", "", 0)) },
];
static PREDICTIVE_CHART_FIELDS: [Field; 6] = [
    number_option("asporb", -360.0, 360.0),
    number_option("orbScale", 0.0, 100.0),
    Field { ftype: FType::JsonTable, ..optional(text_field("orbs", "", 0)) },
    optional(boolean("nodeRetrograde", false)),
    optional(boolean("southchart", false)),
    optional(boolean("virtualPointReceiveAsp", false)),
];
static RELOCATION_FIELDS: [Field; 2] = [
    coordinate("relocationLatitude", true, 90),
    coordinate("relocationLongitude", true, 180),
];
static ZR_FIELDS: [Field; 3] = [
    optional_select("startSign", &ZR_STARTS),
    integer("stopLevelIdx", 3, 0, 3),
    optional(boolean("exactCoordinates", false)),
];
// Workbench-only options are optional so older liureng callers keep their original defaults.
static LIURENG_WORKBENCH_FIELDS: [Field; 5] = [
    Field { default: None, ..text_field("yue", "", 40) },
    Field { default: None, ..boolean("isDiurnal", true) },
    Field { default: None, ..integer("timeAlg", 0, 0, 3) },
    Field { default: None, ..boolean("after23NewDay", true) },
    Field { default: None, ..boolean("lateZiHourUseNextDay", true) },
];
static CHART3D_FIELDS: [Field; 3] = [
    select("center", "geo", &CENTERS),
    boolean("includeMoon", true),
    integer("orbitSamples", xuanyu_western::chart3d_legacy::DEFAULT_ORBIT_SAMPLES, 24, 360),
];
/// 七政流时（原版 `transitMode` / `transitDate`；默认 `none` 保持金标输出）。
static TRANSIT_MODES: [&str; 4] = ["none", "same", "now", "custom"];
static QIZHENG_FIELDS: [Field; 13] = [
    select("transitMode", "none", &TRANSIT_MODES),
    moment("transitDate", FType::Date, false),
    optional_select("qizhengkinSex", &["male", "female"]),
    optional(boolean("qizhengkinExactCoordinates", false)),
    optional(boolean("after23NewDay", true)),
    optional(boolean("lateZiHourUseNextDay", true)),
    optional(integer("qizhengKinCurrentYear", 2026, 1, 9999)),
    optional_select("qizhengKinTransitMode", &TRANSIT_MODES),
    moment("qizhengKinTransitDate", FType::Date, false),
    moment("qizhengKinTransitTime", FType::Time, false),
    moment("qizhengKinElectionalStartDate", FType::Date, false),
    optional_select("qizhengKinElectionalCriteria", &["general", "marriage", "travel", "business", "moving"]),
    optional(integer("qizhengKinElectionalDays", 30, 1, 60)),
];

const fn optional(mut field: Field) -> Field { field.default = None; field }
static INDIA_FIELDS: [Field; 19] = [
    optional(integer("chartnum", 1, 1, 300)), optional(integer("indiaHsys", 0, 0, 24)),
    optional(text_field("indiaAyanamsa", "", 40)), optional(text_field("indiaNodeType", "", 10)),
    optional(text_field("dashaSystem", "", 40)), optional(text_field("dashaSeed", "", 40)),
    Field { min: Some(360.0), max: Some(366.0), ..coordinate("dashaYearLength", false, 366) },
    optional(text_field("dashaVariants", "", 4096)), optional(text_field("vargaVariant", "", 1024)),
    optional(text_field("vargaSet", "", 100)), optional(text_field("karakaScheme", "", 40)),
    optional(text_field("yuddhaCriterion", "", 40)), optional(text_field("sthiraStart", "", 40)),
    moment("transitDate", FType::Date, false), optional(boolean("tripataki", false)),
    optional(integer("returnYear", 2026, 1, 9999)),
    optional(integer("tajakaYear", 2026, 1, 9999)),
    optional_select("annualChartType", &["varsha", "tithi"]),
    optional_select("panelBasis", &["display", "time_d1", "d1"]),
];

/// 与 ModuleCatalog.MODULES 逐项一致（40 条；kind/python/path/optionFields）。
///
/// 其中 lingqijing 是本仓新增 kind：legacy /api/v1/modules 只暴露 39 条，
/// 参考真值在桌面端前端 JS（astrostudyui/src/components/lingqi/），
/// 因此它没有 BFF 金标，见 docs/parity/2026-10-22-lingqijing-golden-probe.md。
static CATALOG: &[Module] = &[
    module("astrology", false, "/chart", &[]),
    module("bazi", false, "/bazi/direct", &BAZI_FIELDS),
    module("ziwei", false, "/ziwei/birth", &ZIWEI_FIELDS),
    module("qimen", true, "/qimen/pan", &QIMEN_FIELDS),
    module("lingqijing", true, "/lingqijing/pan", &LINGQI_FIELDS),
    module("taiyi", true, "/taiyi/pan", &TAIYI_FIELDS),
    module("jinkou", true, "/jinkou/pan", &JINKOU_FIELDS),
    module("wangji", true, "/wangji/pan", &WANGJI_FIELDS),
    module("wuzhao", true, "/wuzhao/pan", &WUZHAO_FIELDS),
    module("taixuan", true, "/taixuan/pan", &TAIXUAN_FIELDS),
    module("jingjue", true, "/jingjue/pan", &SEED_FIELDS),
    module("shenyishu", true, "/shenyishu/pan", &SHENYISHU_FIELDS),
    module("shaozi", true, "/shaozi/pan", &SHAOZI_FIELDS),
    module("tieban", true, "/tieban/pan", &TIEBAN_FIELDS),
    module("fendjing", true, "/fendjing/pan", &FENDJING_FIELDS),
    module("beiji", true, "/beiji/pan", &BEIJI_FIELDS),
    module("nanji", true, "/nanji/pan", &NANJI_FIELDS),
    module("chunzi", true, "/chunzi/pan", &CHUNZI_FIELDS),
    module("xianqin", true, "/xianqin/pan", &XIANQIN_FIELDS),
    module("qizhengkin", true, "/qizhengkin/pan", &QIZHENG_FIELDS),
    module("geomancy", true, "/geomancy/reading", &GEOMANCY_FIELDS),
    module("liureng-gods", false, "/liureng/gods", &LIURENG_WORKBENCH_FIELDS),
    module("india", false, "/india/chart", &INDIA_FIELDS),
    module("germany", false, "/germany/midpoint", &GERMANY_FIELDS),
    module("analysis", false, "/astroextra/analysis", &ANALYSIS_FIELDS),
    module("harmonic", false, "/astroextra/harmonic", &HARMONIC_FIELDS),
    module("draconic", false, "/astroextra/draconic", &DRACONIC_FIELDS),
    module("relocation", false, "/astroextra/relocation", &RELOCATION_FIELDS),
    module("secondary", false, "/astroextra/progressions", &TARGET_PLAIN),
    module("synastry", false, "/modern/relative", &SECOND_PERSON),
    module("composite", false, "/modern/relative", &SECOND_PERSON),
    module("profection", false, "/predict/profection", &TARGET_ARC),
    module("solararc", false, "/predict/solararc", &TARGET_ARC),
    module("solarreturn", false, "/predict/solarreturn", &TARGET_ARC),
    module("lunarreturn", false, "/predict/lunarreturn", &TARGET_ARC),
    module("planetaryarc", false, "/predict/planetaryarc", &TARGET_PLANET),
    module(
        "zodiacalrelease",
        false,
        "/predict/zr",
        &ZR_FIELDS,
    ),
    module("nongli", false, "/nongli/time", &[]),
    module("calendar", false, "/calendar/month", &[]),
    module("chart3d", false, "/chart3d/state", &CHART3D_FIELDS),
];

/// 契约全集（顺序即 CATALOG 声明序）。服务目录导出与测试的面积断言都走这里，
/// 避免把 40 条 kind 清单复制到第二个地方（复制即漂移）。
pub fn catalog() -> &'static [Module] {
    CATALOG
}

pub fn find_module(kind: &str) -> Option<&'static Module> {
    CATALOG.iter().find(|m| m.kind == kind)
}

/// `ModuleInput.Validated`：module + 请求原样 params + 应用默认值后的 effective options。
pub struct Validated {
    pub module: &'static Module,
    pub params: Value,
    pub options: Map<String, Value>,
}

// ── Input.java 等价原语 ──────────────────────────────────────────────
fn req_text(n: &Value, key: &str, min: usize, max: usize) -> Result<String, ContractError> {
    let s = n
        .get(key)
        .and_then(Value::as_str)
        .ok_or(ContractError::InvalidInput)?;
    let len = s.chars().count();
    if len < min || len > max {
        return Err(ContractError::InvalidInput);
    }
    Ok(s.to_string())
}

fn req_int(n: &Value, key: &str, min: i64, max: i64) -> Result<i64, ContractError> {
    let v = n.get(key).ok_or(ContractError::InvalidInput)?;
    let i = v
        .as_i64()
        .filter(|_| v.is_i64() || v.is_u64())
        .filter(|i| *i >= i32::MIN as i64 && *i <= i32::MAX as i64)
        .ok_or(ContractError::InvalidInput)?;
    if i < min || i > max {
        return Err(ContractError::InvalidInput);
    }
    Ok(i)
}

fn only_fields(n: &Value, allowed: &[&str]) -> Result<(), ContractError> {
    let obj = n.as_object().ok_or(ContractError::InvalidInput)?;
    if obj.keys().any(|k| !allowed.contains(&k.as_str())) {
        return Err(ContractError::InvalidInput);
    }
    Ok(())
}

fn check_date(n: &Value, key: &str) -> Result<String, ContractError> {
    let value = req_text(n, key, 10, 12)?;
    validate_date(&value, b'-')?;
    Ok(value)
}

fn validate_date(value: &str, separator: u8) -> Result<(), ContractError> {
    let unsigned = value.strip_prefix('-').unwrap_or(&value);
    let bytes = unsigned.as_bytes();
    let year_width=bytes.len().saturating_sub(6);
    if !(4..=5).contains(&year_width) || bytes[year_width] != separator || bytes[year_width+3] != separator
        || !bytes.iter().enumerate().all(|(i, b)| i == year_width || i == year_width+3 || b.is_ascii_digit()) {
        return Err(ContractError::InvalidInput);
    }
    let (year, month, day) = xuanyu_ephe::civil_calendar::parse_date(value, 1).map_err(|_| ContractError::InvalidInput)?;
    if !xuanyu_ephe::civil_calendar::ymd_valid(xuanyu_ephe::civil_calendar::display_year(year), month, day) {
        return Err(ContractError::InvalidInput);
    }
    Ok(())
}

fn check_time(n: &Value, key: &str) -> Result<String, ContractError> {
    let value = req_text(n, key, 8, 8)?;
    let bytes = value.as_bytes();
    if bytes[2] != b':' || bytes[5] != b':' {
        return Err(ContractError::InvalidInput);
    }
    let num = |a: usize, b: usize| -> Option<i64> {
        value[a..b]
            .parse::<i64>()
            .ok()
            .filter(|_| bytes[a..b].iter().all(|c| c.is_ascii_digit()))
    };
    let (h, m, s) = (
        num(0, 2).ok_or(ContractError::InvalidInput)?,
        num(3, 5).ok_or(ContractError::InvalidInput)?,
        num(6, 8).ok_or(ContractError::InvalidInput)?,
    );
    if !(0..=23).contains(&h) || !(0..=59).contains(&m) || !(0..=59).contains(&s) {
        return Err(ContractError::InvalidInput);
    }
    Ok(value)
}

fn check_zone(n: &Value, key: &str) -> Result<String, ContractError> {
    let value = req_text(n, key, 6, 6)?;
    let bytes = value.as_bytes();
    if !matches!(bytes[0], b'+' | b'-') || bytes[3] != b':' {
        return Err(ContractError::InvalidInput);
    }
    let num = |a: usize, b: usize| -> Option<i64> {
        value[a..b]
            .parse::<i64>()
            .ok()
            .filter(|_| bytes[a..b].iter().all(|c| c.is_ascii_digit()))
    };
    let (h, m) = (
        num(1, 3).ok_or(ContractError::InvalidInput)?,
        num(4, 6).ok_or(ContractError::InvalidInput)?,
    );
    if m > 59 {
        return Err(ContractError::InvalidInput);
    }
    let seconds = (h * 3600 + m * 60) * if bytes[0] == b'-' { -1 } else { 1 };
    if !(-43200..=50400).contains(&seconds) {
        return Err(ContractError::InvalidInput);
    }
    Ok(value)
}

fn req_coord(n: &Value, key: &str, max: f64) -> Result<f64, ContractError> {
    let v = n.get(key).ok_or(ContractError::InvalidInput)?;
    let x = v.as_f64().filter(|x| x.is_finite()).ok_or(ContractError::InvalidInput)?;
    if x.abs() > max {
        return Err(ContractError::InvalidInput);
    }
    Ok(x)
}

// ── ModuleInput.validate ────────────────────────────────────────────
pub fn validate(request: &Value) -> Result<Validated, ContractError> {
    only_fields(request, &["kind", "name", "params"])?;
    let kind = req_text(request, "kind", 1, 40)?;
    let module = find_module(&kind).ok_or(ContractError::InvalidInput)?;
    req_text(request, "name", 0, 80)?;
    let params = request.get("params").cloned().unwrap_or(Value::Null);
    only_fields(
        &params,
        &[
            "date", "time", "zone", "latitude", "longitude", "gender", "hsys", "zodiacal",
            "options",
        ],
    )?;
    check_date(&params, "date")?;
    check_time(&params, "time")?;
    check_zone(&params, "zone")?;
    req_coord(&params, "latitude", 90.0)?;
    req_coord(&params, "longitude", 180.0)?;
    let gender = req_text(&params, "gender", 1, 10)?;
    if gender != "male" && gender != "female" {
        return Err(ContractError::InvalidInput);
    }
    if params.get("hsys").is_some() {
        req_int(&params, "hsys", 0, if kind == "india" { 24 } else { 12 })?;
    }
    if params.get("zodiacal").is_some() {
        req_int(&params, "zodiacal", 0, 1)?;
    }
    let options = match params.get("options") {
        Some(o) => o.clone(),
        None => Value::Object(Map::new()),
    };
    let shared_fields: &[&[Field]] = match kind.as_str() {
        "zodiacalrelease" | "profection" | "solararc" | "planetaryarc" | "solarreturn" | "lunarreturn" => {
            &[&ANALYSIS_FIELDS, &PREDICTIVE_CHART_FIELDS]
        }
        _ => &[],
    };
    let fields = module.fields.iter().chain(shared_fields.iter().flat_map(|group| group.iter()));
    let allowed: Vec<&str> = fields.clone().map(|f| f.key).collect();
    {
        let obj = options.as_object().ok_or(ContractError::InvalidInput)?;
        let max_options = 20.max(allowed.len());
        if obj.len() > max_options || options.to_string().len() > 8 * 1024 {
            return Err(ContractError::InvalidInput);
        }
    }
    only_fields(&options, &allowed)?;
    let mut effective = Map::new();
    for field in fields {
        match options.get(field.key) {
            None => {
                if field.required {
                    return Err(ContractError::InvalidInput);
                }
                if kind == "geomancy" && field.key == "seed"
                    && matches!(options["castMethod"].as_str(), Some("rng" | "dice" | "coins" | "sand" | "tablets"))
                {
                    continue;
                }
                if let Some(d) = &field.default {
                    effective.insert(
                        field.key.to_string(),
                        match d {
                            DVal::Str(s) => json!(s),
                            DVal::Int(i) => json!(i),
                            DVal::Bool(b) => json!(b),
                        },
                    );
                }
            }
            Some(_) => {
                validate_field(&options, field)?;
                effective.insert(field.key.to_string(), options[field.key].clone());
            }
        }
    }
    if matches!(kind.as_str(), "shaozi" | "tieban") {
        for key in ["yearGz", "monthGz", "dayGz", "hourGz"] {
            let chars: Vec<char> = effective.get(key).and_then(Value::as_str).unwrap_or("").trim().chars().collect();
            if let [stem, branch] = chars.as_slice() {
                let stem_index = "甲乙丙丁戊己庚辛壬癸".chars().position(|c| c == *stem);
                let branch_index = "子丑寅卯辰巳午未申酉戌亥".chars().position(|c| c == *branch);
                if let (Some(stem_index), Some(branch_index)) = (stem_index, branch_index) {
                    if stem_index % 2 != branch_index % 2 { return Err(ContractError::InvalidInput); }
                }
            }
        }
    }
    if kind == "geomancy" {
        let numbers = effective.get("castNumbers");
        if numbers.is_some_and(|value| value.as_str().and_then(parse_geomancy_cast_numbers).is_none()) {
            return Err(ContractError::InvalidInput);
        }
        if let Some(method) = effective.get("castMethod").and_then(Value::as_str) {
            if (method == "numbers") != numbers.is_some() {
                return Err(ContractError::InvalidInput);
            }
        }
    }
    if kind == "ziwei" {
        if let Some(text) = effective.get("sihua").and_then(Value::as_str) {
            let table: Value = serde_json::from_str(text).map_err(|_| ContractError::InvalidInput)?;
            if !astrostudycn::ziwei::valid_sihua_overrides(&table) {
                return Err(ContractError::InvalidInput);
            }
            // An empty override table produces the default chart in Java /ziwei/birth.
            if table.as_object().is_some_and(Map::is_empty) {
                effective.remove("sihua");
            }
        }
    }
    Ok(Validated {
        module,
        params,
        options: effective,
    })
}

fn parse_geomancy_cast_numbers(text: &str) -> Option<Vec<i64>> {
    let nums: Option<Vec<i64>> = text
        .split(|c: char| c.is_whitespace() || matches!(c, ',' | '，' | '、'))
        .filter(|item| !item.is_empty())
        .map(|item| item.parse::<i64>().ok().filter(|value| *value >= 1))
        .collect();
    nums.filter(|numbers| numbers.len() == 16)
}

fn validate_field(options: &Value, field: &Field) -> Result<(), ContractError> {
    let key = field.key;
    match field.ftype {
        FType::Integer => {
            req_int(options, key, field.min.unwrap_or(0.0) as i64, field.max.unwrap_or(0.0) as i64)?;
        }
        FType::CastSeed => {
            if options[key].as_str().is_none_or(|seed| !xuanyu_core::cast_random::is_entropy_seed(seed)) {
                req_int(options, key, field.min.unwrap_or(0.0) as i64, field.max.unwrap_or(0.0) as i64)?;
            }
        }
        FType::Number => {
            req_coord(options, key, field.max.unwrap_or(0.0))?;
            let v = options.get(key).unwrap().as_f64().unwrap();
            if v < field.min.unwrap_or(f64::MIN) {
                return Err(ContractError::InvalidInput);
            }
        }
        FType::Text => {
            req_text(options, key, 0, field.max_length.unwrap_or(usize::MAX))?;
        }
        FType::Date => {
            check_date(options, key)?;
        }
        FType::ReferenceDate => {
            let value = req_text(options, key, 10, 12)?;
            validate_date(&value, if value.contains('/') { b'/' } else { b'-' })?;
        }
        FType::Time => {
            check_time(options, key)?;
        }
        FType::Zone => {
            check_zone(options, key)?;
        }
        FType::Boolean => {
            if !options.get(key).is_some_and(Value::is_boolean) {
                return Err(ContractError::InvalidInput);
            }
        }
        FType::Select => {
            let value = req_text(options, key, 1, 40)?;
            if !field
                .choices
                .unwrap_or(&[])
                .iter()
                .any(|c| *c == value)
            {
                return Err(ContractError::InvalidInput);
            }
        }
        FType::IntegerArray => {
            let values = options.get(key).and_then(Value::as_array).ok_or(ContractError::InvalidInput)?;
            if values.len() != field.max_length.unwrap_or(0) || values.iter().any(|value| {
                !value.as_i64().is_some_and(|n| n >= field.min.unwrap_or(0.0) as i64 && n <= field.max.unwrap_or(0.0) as i64)
            }) {
                return Err(ContractError::InvalidInput);
            }
        }
        FType::SiderealAyanamsa => {
            if !options[key].is_i64() {
                req_text(options, key, 0, field.max_length.unwrap_or(40))?;
            }
        }
        FType::JsonTable => {
            if !matches!(options[key], Value::Object(_) | Value::Array(_)) {
                return Err(ContractError::InvalidInput);
            }
        }
    }
    Ok(())
}

// ── ModuleArguments.map ─────────────────────────────────────────────
/// 旧 Java `ModuleArguments.direction` 的公开入口（十进制度 → `39n54` 这类度+方向+两位分串）。
///
/// 端点层（`/predict/native` 的 astroextra 族）必须先把 `latitude/longitude` 转成这个口径再
/// 交给引擎：参考侧 `AstroExtraController.getBaseParams` 只认 `lat/lon`，`base_params` 又只
/// 在缺键时补 `0n00/0e00`，直接用十进制度会让经纬度静默退化成 (0,0)。
pub fn java_direction(value: f64, lat: bool) -> String {
    direction(value, lat)
}

fn direction(value: f64, lat: bool) -> String {
    let minutes = (value.abs() * 60.0).round() as i64;
    let suffix = if lat {
        if value < 0.0 { "s" } else { "n" }
    } else if value < 0.0 {
        "w"
    } else {
        "e"
    };
    format!("{}{}{:02}", minutes / 60, suffix, minutes % 60)
}

fn prefixed<'a>(prefix: &str, field: &'a str) -> String {
    if prefix.is_empty() {
        field.to_string()
    } else {
        let mut c = field.chars();
        format!("{}{}{}", prefix, c.next().unwrap().to_uppercase(), c.as_str())
    }
}

fn common(p: &Value, prefix: &str) -> Map<String, Value> {
    let mut args = Map::new();
    for field in ["date", "time", "zone"] {
        args.insert(
            field.to_string(),
            p.get(prefixed(prefix, field)).cloned().unwrap_or(Value::Null),
        );
    }
    let lat = p
        .get(prefixed(prefix, "latitude"))
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let lon = p
        .get(prefixed(prefix, "longitude"))
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    args.insert("lat".into(), json!(direction(lat, true)));
    args.insert("lon".into(), json!(direction(lon, false)));
    let male = p
        .get(prefixed(prefix, "gender"))
        .and_then(Value::as_str)
        .unwrap_or("")
        == "male";
    args.insert("gender".into(), json!(male));
    args.insert(
        "hsys".into(),
        p.get("hsys").and_then(Value::as_i64).map_or(json!(0), |i| json!(i)),
    );
    args.insert(
        "zodiacal".into(),
        p.get("zodiacal")
            .and_then(Value::as_i64)
            .map_or(json!(0), |i| json!(i)),
    );
    args.insert("ad".into(), json!(1));
    args
}

/// `ModuleArguments.map`：validated → 核心端点 args。
pub fn map_arguments(v: &Validated) -> Value {
    let p = &v.params;
    let o = &v.options;
    let mut args = common(p, "");
    if v.module.python {
        if let Some(date) = p.get("date").and_then(Value::as_str) {
            if let Some((y, m, d)) = split_ymd(date) {
                args.insert("year".into(), json!(y));
                args.insert("month".into(), json!(m));
                args.insert("day".into(), json!(d));
            }
        }
        if let Some(time) = p.get("time").and_then(Value::as_str) {
            if let Some((h, m, s)) = split_hms(time) {
                args.insert("hour".into(), json!(h));
                args.insert("minute".into(), json!(m));
                args.insert("second".into(), json!(s));
            }
        }
    }
    let kind = v.module.kind;
    match kind {
        "relocation" => {
            args.insert(
                "relocLat".into(),
                json!(direction(o["relocationLatitude"].as_f64().unwrap_or(0.0), true)),
            );
            args.insert(
                "relocLon".into(),
                json!(direction(o["relocationLongitude"].as_f64().unwrap_or(0.0), false)),
            );
        }
        "synastry" | "composite" => {
            let mut inner = args;
            let mut outer = common(&Value::Object(o.clone()), "second");
            let hsys = p.get("hsys").and_then(Value::as_i64).unwrap_or(0);
            let zodiacal = p.get("zodiacal").and_then(Value::as_i64).unwrap_or(0);
            outer.insert("hsys".into(), json!(hsys));
            outer.insert("zodiacal".into(), json!(zodiacal));
            for (person, prefix) in [(&mut inner, "inner"), (&mut outer, "second")] {
                for (option, field) in [("Name", "name"), ("StrongRecption", "strongRecption")] {
                    if let Some(value) = o.get(&format!("{prefix}{option}")) {
                        person.insert(field.into(), value.clone());
                    }
                }
            }
            if o.get("relativeExactCoordinates").and_then(Value::as_bool) == Some(true) {
                for (field, first, second) in [("lat", "latitude", "secondLatitude"), ("lon", "longitude", "secondLongitude")] {
                    inner.insert(field.into(), p[first].clone());
                    outer.insert(field.into(), o[second].clone());
                }
            }
            args = Map::new();
            args.insert("inner".into(), Value::Object(inner));
            args.insert("outer".into(), Value::Object(outer));
            args.insert("relative".into(), json!(if kind == "synastry" { 2 } else { 1 }));
            args.insert("hsys".into(), json!(hsys));
            args.insert("zodiacal".into(), json!(zodiacal));
        }
        "profection" | "solararc" | "solarreturn" | "lunarreturn" | "planetaryarc" => {
            let datetime = format!(
                "{} {}",
                o["targetDate"].as_str().unwrap_or(""),
                o["targetTime"].as_str().unwrap_or("")
            );
            args.insert("datetime".into(), json!(datetime));
            let dir_zone = o
                .get("targetZone")
                .and_then(Value::as_str)
                .unwrap_or_else(|| p.get("zone").and_then(Value::as_str).unwrap_or(""));
            args.insert("dirZone".into(), json!(dir_zone));
            let dir_lat = o
                .get("targetLatitude")
                .and_then(Value::as_f64)
                .unwrap_or_else(|| p.get("latitude").and_then(Value::as_f64).unwrap_or(0.0));
            let dir_lon = o
                .get("targetLongitude")
                .and_then(Value::as_f64)
                .unwrap_or_else(|| p.get("longitude").and_then(Value::as_f64).unwrap_or(0.0));
            args.insert("dirLat".into(), json!(direction(dir_lat, true)));
            args.insert("dirLon".into(), json!(direction(dir_lon, false)));
            if kind == "planetaryarc" {
                args.insert("arcSource".into(), o["arcSource"].clone());
            }
        }
        _ => {
            for (k, val) in o {
                args.insert(k.clone(), val.clone());
            }
        }
    }
    if kind == "taiyi" {
        let male = p.get("gender").and_then(Value::as_str).unwrap_or("") == "male";
        args.insert("sex".into(), json!(if male { "男" } else { "女" }));
    }
    if kind == "geomancy" {
        let method = o.get("castMethod").and_then(Value::as_str)
            .unwrap_or(if o.contains_key("castNumbers") { "numbers" } else { "manual" });
        args.insert("castMethod".into(), json!(method));
        if method == "time" {
            if let Some(seed) = args.get("seed").filter(|value| value.is_number()).cloned() {
                args.remove("seed");
                args.insert("timeSeed".into(), seed);
            }
        } else if method != "manual" && args.get("seed") == Some(&json!(0)) {
            // The reference Python service uses `seed or manualSeed`; numeric zero
            // is treated as absent there, while the string "0" parses as zero.
            args.insert("seed".into(), json!("0"));
        }
        args.entry("questionType".to_string()).or_insert_with(|| json!("custom"));
    }
    Value::Object(args)
}

fn split_ymd(date: &str) -> Option<(i64, i64, i64)> {
    let negative = date.starts_with('-');
    let mut it = date.trim_start_matches('-').split('-');
    Some((
        it.next()?.parse::<i64>().ok()? * if negative { -1 } else { 1 },
        it.next()?.parse().ok()?,
        it.next()?.parse().ok()?,
    ))
}
fn split_hms(time: &str) -> Option<(i64, i64, i64)> {
    let mut it = time.split(':');
    Some((
        it.next()?.parse().ok()?,
        it.next()?.parse().ok()?,
        it.next()?.parse().ok()?,
    ))
}

/// 统一把引擎错误映射为 ContractError::Engine（子模块用 `map_err(engine_err)`）。
#[inline]
pub fn calculate_engine_error(e: String) -> ContractError {
    ContractError::Engine(e)
}

/// 引擎入参：请求 params + effective options（旧核心看到的是合并后的顶层字段；
/// xuanyu_lib 的 flatten_options 对 options{} 与顶层同键等价处理）。
pub fn engine_params(v: &Validated) -> Value {
    let mut p = v.params.clone();
    if let Some(obj) = p.as_object_mut() {
        obj.insert("options".into(), Value::Object(v.options.clone()));
    }
    p
}

/// 旧 Spring 对 **Java 系端点**（`/chart`、`/astroextra/*`、`/predict/*` …）用的公共入参：
/// `ModuleArguments.map` 把数值经纬度转核心方向串（`39n54` / `116e24`）、性别转 bool、附加 `ad=1`，
/// 再把 effective options 平铺进顶层。核心侧（astropy / xuanyu-core）看到的就是这份字典。
pub fn java_args(v: &Validated) -> Map<String, Value> {
    let lat = v.params.get("latitude").and_then(Value::as_f64).unwrap_or(0.0);
    let lon = v.params.get("longitude").and_then(Value::as_f64).unwrap_or(0.0);
    let mut args = Map::new();
    for key in ["date", "time", "zone"] {
        args.insert(key.to_string(), v.params.get(key).cloned().unwrap_or(Value::Null));
    }
    args.insert("lat".into(), json!(direction(lat, true)));
    args.insert("lon".into(), json!(direction(lon, false)));
    args.insert(
        "gender".into(),
        json!(v.params.get("gender").and_then(Value::as_str) == Some("male")),
    );
    args.insert(
        "hsys".into(),
        json!(v.params.get("hsys").and_then(Value::as_i64).unwrap_or(0)),
    );
    args.insert(
        "zodiacal".into(),
        json!(v.params.get("zodiacal").and_then(Value::as_i64).unwrap_or(0)),
    );
    args.insert("ad".into(), json!(1));
    for (key, value) in &v.options {
        args.insert(key.clone(), value.clone());
    }
    args
}

/// 契约层已实现的 kind（server-rs 501 门：`is_native_chart_kind || has_legacy`）。
pub fn has_legacy(kind: &str) -> bool {
    matches!(
        kind,
        "qimen" | "chart3d" | "taiyi" | "jinkou" | "analysis" | "secondary" | "bazi" | "ziwei"
            | "india" | "nongli" | "calendar" | "germany" | "fendjing" | "shaozi" | "nanji"
            | "beiji" | "xianqin" | "tieban" | "jingjue" | "taixuan" | "shenyishu" | "wangji"
            | "zodiacalrelease" | "profection" | "solararc" | "planetaryarc" | "harmonic"
            | "draconic" | "relocation"
            | "astrology" | "synastry" | "composite" | "solarreturn" | "lunarreturn" | "wuzhao"
            | "liureng-gods"
            | "chunzi"
            | "geomancy"
            | "qizhengkin"
            | "lingqijing"
    )
}

/// 返回旧 BFF `result` 载荷（不含 kind/name/params 外壳）。
pub fn calculate_legacy(v: &Validated) -> Result<Value, ContractError> {
    if v.module.kind == "india" {
        let now_minute = xuanyu_ephe::runtime_clock::unix_now()
            .map(|d| d.as_secs() / 60)
            .unwrap_or(0);
        let key = calc_cache::canonical_key(&[
            ("scope", &json!("legacy_india_live")),
            ("params", &v.params),
            ("options", &Value::Object(v.options.clone())),
            ("minute", &json!(now_minute)),
        ]);
        if let Some(hit) = calc_cache::get(&key) {
            return Ok(hit.value);
        }
        let result = kinds::c_python_core::india::india(v)?;
        calc_cache::insert(key, result.clone());
        return Ok(result);
    }
    calculate_legacy_at(v, local_today())
}

pub(crate) fn calculate_legacy_cached_with_bytes(
    v: &Validated,
    today: Option<(i64, i64, i64)>,
) -> Result<(Value, usize, bool), ContractError> {
    if today.is_none() && v.module.kind == "india" {
        let now_minute = xuanyu_ephe::runtime_clock::unix_now()
            .map(|d| d.as_secs() / 60)
            .unwrap_or(0);
        let key = calc_cache::canonical_key(&[
            ("scope", &json!("legacy_india_live")),
            ("params", &v.params),
            ("options", &Value::Object(v.options.clone())),
            ("minute", &json!(now_minute)),
        ]);
        if let Some(hit) = calc_cache::get(&key) {
            return Ok((hit.value, hit.bytes, true));
        }
        let result = kinds::c_python_core::india::india(v)?;
        let bytes = calc_cache::insert(key, result.clone());
        return Ok((result, bytes, false));
    }
    let eff_today = today.unwrap_or_else(local_today);
    if calc_cache::is_cacheable_legacy_kind(v.module.kind) {
        let day_val = if calc_cache::legacy_kind_uses_today(v.module.kind) {
            json!([eff_today.0, eff_today.1, eff_today.2])
        } else {
            Value::Null
        };
        let key = calc_cache::canonical_key(&[
            ("scope", &json!("legacy_at")),
            ("kind", &json!(v.module.kind)),
            ("params", &v.params),
            ("options", &Value::Object(v.options.clone())),
            ("today", &day_val),
        ]);
        if let Some(hit) = calc_cache::get(&key) {
            return Ok((hit.value, hit.bytes, true));
        }
        let result = compute_legacy_at_uncached(v, eff_today)?;
        let bytes = calc_cache::insert(key, result.clone());
        return Ok((result, bytes, false));
    }
    let result = compute_legacy_at_uncached(v, eff_today)?;
    let bytes = serde_json::to_vec(&result).map(|b| b.len()).unwrap_or(0);
    Ok((result, bytes, false))
}

/// 注入「今日」的契约入口（kintaiyi year_gua/calculateAge 等随系统日的字段用；
/// 回放金标时以 generatedAt +08:00 日期为 today）。
pub fn calculate_legacy_at(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    if calc_cache::is_cacheable_legacy_kind(v.module.kind) {
        let day_val = if calc_cache::legacy_kind_uses_today(v.module.kind) {
            json!([today.0, today.1, today.2])
        } else {
            Value::Null
        };
        let key = calc_cache::canonical_key(&[
            ("scope", &json!("legacy_at")),
            ("kind", &json!(v.module.kind)),
            ("params", &v.params),
            ("options", &Value::Object(v.options.clone())),
            ("today", &day_val),
        ]);
        if let Some(hit) = calc_cache::get(&key) {
            return Ok(hit.value);
        }
        let result = compute_legacy_at_uncached(v, today)?;
        calc_cache::insert(key, result.clone());
        return Ok(result);
    }
    compute_legacy_at_uncached(v, today)
}

fn compute_legacy_at_uncached(v: &Validated, today: (i64, i64, i64)) -> Result<Value, ContractError> {
    match v.module.kind {
        "qimen" => kinds::b_vendor_python::qimen::legacy(v),
        "lingqijing" => kinds::d_frontend_js::lingqijing::lingqijing(v),
        "chart3d" => kinds::c_python_core::chart3d::legacy(v),
        "taiyi" => kinds::b_vendor_python::taiyi::legacy(v, today),
        "jinkou" => kinds::b_vendor_python::jinkou::legacy(v),
        "analysis" => kinds::c_python_core::analysis::legacy(v),
        "secondary" => kinds::c_python_core::secondary::legacy(v),
        "bazi" => kinds::a_java_native::bazi::bazi(v),
        "ziwei" => kinds::a_java_native::ziwei::ziwei(v),
        "india" => kinds::c_python_core::india::india_at(v, today),
        "astrology" => kinds::c_python_core::astrology::astrology(v),
        "synastry" => kinds::c_python_core::synastry::synastry(v),
        "composite" => kinds::c_python_core::composite::composite(v),
        "nongli" => kinds::a_java_native::nongli::nongli(v),
        "calendar" => kinds::a_java_native::calendar::calendar(v),
        "germany" => kinds::c_python_core::germany::germany(v),
        "harmonic" => kinds::c_python_core::harmonic::harmonic(v),
        "draconic" => kinds::c_python_core::draconic::draconic(v),
        "relocation" => kinds::c_python_core::relocation::relocation(v),
        "chunzi" => kinds::b_vendor_python::chunzi::pan(v),
        "fendjing" => kinds::b_vendor_python::fendjing::fendjing(v),
        "shaozi" => kinds::b_vendor_python::shaozi::shaozi(v),
        "nanji" => kinds::b_vendor_python::nanji::nanji(v),
        "beiji" => kinds::b_vendor_python::beiji::beiji(v),
        "xianqin" => kinds::b_vendor_python::xianqin::xianqin(v),
        "qizhengkin" => kinds::b_vendor_python::qizhengkin::legacy(v, today),
        "tieban" => kinds::b_vendor_python::tieban::legacy(v),
        "jingjue" => kinds::b_vendor_python::jingjue::jingjue(v),
        "taixuan" => kinds::b_vendor_python::taixuan::taixuan(v),
        "shenyishu" => kinds::b_vendor_python::shenyishu::shenyishu(v),
        "wangji" => kinds::b_vendor_python::wangji::wangji(v),
        "wuzhao" => kinds::b_vendor_python::wuzhao::legacy(v),
        "geomancy" => kinds::b_vendor_python::geomancy::legacy(v),
        "liureng-gods" => kinds::a_java_native::liureng_gods::legacy(v),
        "zodiacalrelease" => kinds::c_python_core::zodiacalrelease::zodiacalrelease(v),
        "profection" => kinds::c_python_core::profection::profection(v),
        "solararc" => kinds::c_python_core::solararc::solararc(v),
        "planetaryarc" => kinds::c_python_core::planetaryarc::planetaryarc(v),
        "solarreturn" => kinds::c_python_core::solarreturn::solarreturn(v),
        "lunarreturn" => kinds::c_python_core::lunarreturn::lunarreturn(v),
        // 所有 legacy kind 都必须有显式契约分支；没有就是契约表与迁移表漂移，
        // 不再回落到壳内的通用分派（那会让第二张分派表悄悄复活）。
        other => Err(ContractError::Engine(format!(
            "contract branch missing for kind {other}"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req(kind: &str) -> Value {
        json!({"kind":kind,"name":"t","params":{"date":"1990-01-01","time":"12:00:00",
            "zone":"+08:00","latitude":39.9,"longitude":116.4,"gender":"male","hsys":0,"zodiacal":0}})
    }

    #[test]
    fn typed_bazi_uses_source_clock_and_palace_choices() {
        let mut input = req("bazi");
        input["params"]["date"] = json!("2000-02-29");
        input["params"]["time"] = json!("00:00:01");
        input["params"]["options"] = json!({"timeAlg": 1});
        let bazi = calculate_legacy_at(&validate(&input).unwrap(), (2026, 12, 3)).unwrap();
        // Signed /bazi/direct source-gregorian-leap-day.
        assert_eq!(bazi["bazi"]["nongli"]["date"], "2000-02-29");
        assert_eq!(bazi["bazi"]["nongli"]["solarTime"], "2000-02-28 23:32:58");
        assert_eq!(bazi["bazi"]["nongli"]["jdn"], 2451603.1666782405);

        input["params"]["date"] = json!("1990-05-18");
        input["params"]["time"] = json!("16:30:25");
        input["params"]["options"] = json!({"timeAlg": 1, "minggongMethod": "xingming"});
        let bazi = calculate_legacy_at(&validate(&input).unwrap(), (2026, 12, 3)).unwrap();
        // Signed /bazi/direct source-xingming-palace (verified live v3.16.1 Java 3ce47211).
        assert_eq!(bazi["bazi"]["fourColumns"]["ming"]["ganzi"], "庚辰");
        assert_eq!(bazi["bazi"]["fourColumns"]["shen"]["ganzi"], "戊寅");
    }

    #[test]
fn bazi_options_are_accepted_by_contract() {
    let req = json!({
        "kind":"bazi","name":"options",
        "params":{
            "date":"1990-01-01","time":"12:00:00","zone":"+08:00",
            "latitude":39.9,"longitude":116.4,"gender":"male","hsys":0,"zodiacal":0,
            "options":{
                "timeAlg":1,"phaseType":2,"godKeyPos":"日",
                "after23NewDay":true,"lateZiHourUseNextDay":false,
                "minggongMethod":"shufa","southMonth":"chong",
                "adjustJieqi":false,"useZodicalLon":false,"ad":1
            }
        }
    });
    let v = validate(&req).expect("bazi options must validate");
    assert_eq!(v.options["timeAlg"], json!(1));
    assert_eq!(v.options["godKeyPos"], json!("日"));
}

#[test]
fn qimen_switches_are_accepted_by_contract() {
    let req = json!({
        "kind":"qimen","name":"options",
        "params":{
            "date":"1990-01-01","time":"23:30:00","zone":"+08:00",
            "latitude":39.9,"longitude":116.4,"gender":"male","hsys":0,"zodiacal":0,
            "options":{
                "qimenMode":"golden","qijuMethod":"chaibu","school":"飞盘",
                "after23NewDay":false,"lateZiHourUseNextDay":true
            }
        }
    });
    let v = validate(&req).expect("qimen switches must validate");
    assert_eq!(v.options["after23NewDay"], json!(false));
}

#[test]
    fn direction_matches_java_format() {
        assert_eq!(direction(39.9, true), "39n54");
        assert_eq!(direction(116.4, false), "116e24");
        assert_eq!(direction(-33.8688, true), "33s52");
        assert_eq!(direction(-0.0, false), "0e00");
    }

    #[test]
    fn validate_accepts_canonical_request_and_applies_defaults() {
        let v = validate(&req("qimen")).unwrap();
        assert_eq!(v.options["qimenMode"], json!("hour"));
        assert_eq!(v.options["qijuMethod"], json!("zhirun"));
        assert_eq!(v.options["school"], json!("转盘"));
    }

    #[test]
    fn validate_rejects_like_spring() {
        // 未知 kind
        assert!(matches!(validate(&req("nope")), Err(ContractError::InvalidInput)));
        // 顶层多余字段
        assert!(validate(&json!({"kind":"qimen","name":"t","params":{},"x":1})).is_err());
        // params 多余字段
        let mut r = req("qimen");
        r["params"]["cityName"] = json!("x");
        assert!(validate(&r).is_err());
        // 非法日期/时区/纬度/性别
        for (k, v) in [
            ("date", json!("1990-02-30")),
            ("zone", json!("+19:00")),
            ("latitude", json!(91.0)),
            ("gender", json!("x")),
            ("hsys", json!(13)),
        ] {
            let mut r = req("qimen");
            r["params"][k] = v;
            assert!(validate(&r).is_err(), "{k} must be 400");
        }
        // options 未知键
        let mut r = req("qimen");
        r["params"]["options"] = json!({"bad":1});
        assert!(validate(&r).is_err());
        // select 值越界
        let mut r = req("qimen");
        r["params"]["options"] = json!({"qimenMode":"day"});
        assert!(validate(&r).is_err());
        let mut r = req("qimen");
        r["params"]["options"] = json!({"qimenMode":"golden"});
        assert!(validate(&r).is_ok());
    }

    #[test]
    fn map_arguments_matches_spring_common_shape() {
        let v = validate(&req("taiyi")).unwrap();
        let a = map_arguments(&v);
        assert_eq!(a["lat"], json!("39n54"));
        assert_eq!(a["lon"], json!("116e24"));
        assert_eq!(a["gender"], json!(true));
        assert_eq!(a["ad"], json!(1));
        assert_eq!(a["sex"], json!("男"));
        assert_eq!(a["style"], json!(3));
        // python module：年月日时分秒注入
        assert_eq!(a["year"], json!(1990));
        assert_eq!(a["second"], json!(0));
    }
}

/// 本机今日公历（UTC+8 主机口径，与 legacy datetime.today() 同）。
fn local_today() -> (i64, i64, i64) {
    local_today_pub()
}

/// pub 版：server-rs calculate() 默认入参。
pub fn local_today_pub() -> (i64, i64, i64) {
    let days = ((xuanyu_ephe::runtime_clock::unix_now()
        .unwrap_or_default()
        .as_secs()
        + 8 * 3600)
        / 86400) as i64;
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}
pub mod calendar_reference_api;
pub mod liureng_gods_reference_api;
pub mod modern_relative_api;
pub mod cetian_reference_api;
pub mod predictive_reference_api;
pub mod zodiacal_release_api;
pub mod qimen_reference_api;
pub mod mancy_reference_api;
pub mod reference_catalogues;
