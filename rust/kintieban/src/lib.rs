//! kintieban —— 铁板神数（tieban）坤集「扣入法」契约移植：`TieBanShenShu.calculate` 原始 dict 逐字复刻。
//!
//! ## 旧源码 provenance（唯一真源，逐行对照）
//!
//! 根：`.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/`
//!
//! - `vendor/kinastro/astro/tieban/tieban_calculator.py`
//!   - `Ganzhi` 87-119 / `TieBanBirthData` 121-167 / `TieBanResult` 170-230（= 本 crate 的
//!     [`Gz`] / [`BirthInput`] / [`calculate`] 输出 21 键）
//!   - `Mapping`（阳历五行局/纳音/河洛数）237-401
//!   - `StarPlacement`（命身宫、十二宫、紫微天府）402-534
//!   - `KeFenEngine`（刻分、96 刻、六亲刻分）541-731
//!   - `SecretCodeTable`（坤集密码表 + 梁表号码）733-1147
//!   - `VerseDatabase`（6208 条诗词库）1149-1414
//!   - `TiaowenDatabase`（12000 条足本条文）1416-1569
//!   - `TieBanShenShu.calculate` 1634-1811 / `kou_ru_fa` 1942-1956 / `get_tiaowen` 1978-2002
//!     / `get_tiaowen_database_info` 2084-2096
//! - `vendor/kinastro/astro/tieban/kunji_full_structure.py`
//!   - `kou_ru_fa` 41-64（扣入天干：条文号 5 位逐位查 `KUNJI_TIANGAN_CODE_REVERSE`）
//!   - `BAKE_96_KE` 173-325 / `SIX_QIN_KE_FEN` 328-480（96 刻、六亲刻分两表）
//! - `vendor/kinastro/astro/tieban/tieban_diviner.py`
//!   - `TieBanDiviner.get_dayun`（kunji 分支：`base+step*100` 后 `((n-1001)%12000)+1001`）
//!   - `TieBanDiviner.get_kunji_db_info`
//!
//! ## 数据表（机械导出，禁止手抄）
//!
//! `scripts/kin-contract-tables/gen-tieban-tables.py` 逐字节复制 + sha256 双验：
//! `data/verses.json`（6208 条）/ `data/tiaowen_full_12000.json`（12000 条）/
//! `data/liang_number_table.json`（120 键梁表）/ `data/kunji_tables.json`（导入旧模块常量后
//! 原样序列化：BAKE_96_KE、SIX_QIN_KE_FEN、KUNJI_TIANGAN_CODE(_REVERSE)、_KE_LABELS、
//! Mapping.*）。原表哈希见 `data/SHA256SUMS`。
//!
//! ## Python 语义保真点
//!
//! - `//` / `%` 一律按 Python 语义（floor 除、余数取除数符号）：`minutes_in_branch` 在权威四柱
//!   地支与钟表时不一致时可为负，`ke` 因此也可能为负 → 用 [`py_div`] / [`py_mod`]。
//! - `ke = min(ke, 7)` **只有上夹**（负值不夹），`fen = min(fen, 14)`。
//! - 宫位条文的 `offset` 与梁表下标都要 Python 正模。
//! - `str(number).zfill(4)` → `format!("{:04}", n)`；条文号范围 1001..=13000（越界 `ValueError`）。

use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::sync::OnceLock;

/// 天干（`GANZHI_STEMS`，tieban_calculator.py 常数区）。
pub const STEMS: [&str; 10] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
/// 地支（`GANZHI_BRANCHES`）。
pub const BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];
/// 十二宫名（`PALACE_NAMES`，繁体「宮」；tieban_calculator.py 常数区）。
pub const PALACE_NAMES: [&str; 12] = [
    "命宮", "兄弟宮", "夫妻宮", "子女宮", "財帛宮", "疾厄宮", "遷移宮", "交友宮", "官祿宮",
    "田宅宮", "福德宮", "父母宮",
];
/// 每宫取条文用的分类优先级（`TieBanShenShu.calculate` 内 `palace_categories`，1714-1727）。
const PALACE_CATEGORIES: [&[&str]; 12] = [
    &["綜合", "健康", "事業"],
    &["兄弟", "綜合"],
    &["夫妻", "綜合"],
    &["子女", "綜合"],
    &["財運", "事業", "綜合"],
    &["健康", "災厄", "綜合"],
    &["遷移", "事業", "綜合"],
    &["綜合"],
    &["事業", "綜合"],
    &["綜合", "財運"],
    &["綜合", "健康"],
    &["父母", "綜合"],
];
/// 十二时辰起钟点（`KeFenEngine.calculate_ke_fen` 的 `hour_branch_ranges`）。
const HOUR_RANGES: [(i64, i64); 12] = [
    (23, 1),
    (1, 3),
    (3, 5),
    (5, 7),
    (7, 9),
    (9, 11),
    (11, 13),
    (13, 15),
    (15, 17),
    (17, 19),
    (19, 21),
    (21, 23),
];
/// 六亲刻分的「分」标签（`lookup_six_qin` 内的 `FEN_LABELS`，704-731）。
const FEN_LABELS: [&str; 15] = [
    "一分", "二分", "三分", "四分", "五分", "六分", "七分", "八分", "九分", "十分", "十一分",
    "十二分", "十三分", "十四分", "十五分",
];
/// 坤集密码表（`SecretCodeTable._load_default_codes` 的 `self.codes`，990-1015）。
/// 键为「日干+日支」时恒落 `default`；契约路径金标 secret_code == default。
const SECRET_CODES: [(&str, &str); 15] = [
    ("甲己子午", "水火既濟_乙壬丁庚"),
    ("乙庚丑未", "澤火革_丙辛戊癸"),
    ("丙辛寅申", "雷火豐_丁壬己甲"),
    ("丁壬卯酉", "火風鼎_戊癸庚乙"),
    ("戊癸辰戌", "天風姤_己甲辛丙"),
    ("己甲巳亥", "地風升_庚乙壬丁"),
    ("流度_乾", "001-010"),
    ("流度_坤", "011-020"),
    ("流度_屯", "021-030"),
    ("流度_蒙", "031-040"),
    ("卦變_震", "艮"),
    ("卦變_兌", "巽"),
    ("卦變_巽", "離"),
    ("卦變_坤", "坎"),
    ("default", "查密碼表後續條文"),
];
/// `TiaowenDatabase._DATA_FILENAME`。
pub const TIAOWEN_DATA_FILE: &str = "tiaowen_full_12000.json";
/// 条文号区间（`kou_ru_fa` 的硬边界）。
const TIAOWEN_MIN: i64 = 1001;
const TIAOWEN_MAX: i64 = 13000;
const TIAOWEN_COUNT: i64 = 12000;

/// Python 整数 floor 除（`//`）。除数为正时等价 `div_euclid`。
#[inline]
fn py_div(a: i64, b: i64) -> i64 {
    a.div_euclid(b)
}

/// Python 取模（`%`），结果为非负（除数恒正）。
#[inline]
fn py_mod(a: i64, b: i64) -> i64 {
    a.rem_euclid(b)
}

/// `Ganzhi`（tieban_calculator.py 87-119）：下标即天干/地支序号。
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Gz {
    pub stem: usize,
    pub branch: usize,
}

impl Gz {
    pub fn new(stem: usize, branch: usize) -> Self {
        Gz { stem, branch }
    }

    pub fn stem_ch(&self) -> &'static str {
        STEMS[self.stem]
    }

    pub fn branch_ch(&self) -> &'static str {
        BRANCHES[self.branch]
    }

    /// `Ganzhi.__str__`
    pub fn text(&self) -> String {
        format!("{}{}", self.stem_ch(), self.branch_ch())
    }

    /// `Ganzhi.from_year`（112-119）：60 甲子循环，`(year-4)%60`。
    pub fn from_year(year: i64) -> Self {
        let n = py_mod(year - 4, 60);
        Gz::new((n % 10) as usize, (n % 12) as usize)
    }
}

/// `TieBanBirthData`（121-167）字段序：契约路径下父母四栏恒 `None`、三栏自述恒空串。
pub struct BirthInput {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub hour: u32,
    pub minute: u32,
    pub second: u32,
    pub year_gz: Gz,
    pub month_gz: Gz,
    pub day_gz: Gz,
    pub hour_gz: Gz,
    pub gender: String,
    pub father_birth: Option<i64>,
    pub father_death: Option<i64>,
    pub mother_birth: Option<i64>,
    pub mother_death: Option<i64>,
    pub siblings_info: String,
    pub marital_status: String,
    pub children_info: String,
}

impl BirthInput {
    /// `datetime.isoformat()`（秒恒存在；微秒为 0 故省）。
    fn birth_dt_text(&self) -> String {
        format!(
            "{}{:04}-{:02}-{:02}T{:02}:{:02}:{:02}",
            if self.year<0{"-"}else{""}, self.year.unsigned_abs(), self.month, self.day, self.hour, self.minute, self.second
        )
    }
}

/// `WebTiebanSrv._year_dt`：`datetime(year,1,1)` 的 isoformat；年份 <= 0 或缺失 → `None`。
fn year_dt(year: Option<i64>) -> Option<String> {
    match year {
        Some(y) if y > 0 => Some(format!("{y:04}-01-01T00:00:00")),
        _ => None,
    }
}

struct Db {
    /// `VerseDatabase.verses`（6208 条，保持 JSON 文件顺序）
    verses: Map<String, Value>,
    /// `VerseDatabase._cat_index`（分类 → 条文号，插入序）
    cat_index: HashMap<String, Vec<String>>,
    /// `TiaowenDatabase._data`（1001..=13000）
    tiaowen: HashMap<i64, Value>,
    /// `SecretCodeTable.liang_table`（120 键梁表）
    liang: Map<String, Value>,
    /// `data/kunji_tables.json`（旧模块常量原样序列化）
    tables: Value,
}

fn db() -> &'static Db {
    static DB: OnceLock<Db> = OnceLock::new();
    DB.get_or_init(Db::load)
}

impl Db {
    fn load() -> Db {
        let verses_raw: Value = serde_json::from_str(xuanyu_ephe::pack_str!(
            "shusuan",
            "verses.json",
            "../data/verses.json"
        ))
        .expect("verses.json");
        let mut verses = Map::new();
        let mut cat_index: HashMap<String, Vec<String>> = HashMap::new();
        if let Some(obj) = verses_raw.as_object() {
            for (number, entry) in obj {
                if number.starts_with('_') {
                    continue;
                }
                if let Some(cat) = entry.get("category").and_then(Value::as_str) {
                    cat_index
                        .entry(cat.to_string())
                        .or_default()
                        .push(number.clone());
                }
                verses.insert(number.clone(), entry.clone());
            }
        }

        let tiaowen_raw: Value = serde_json::from_str(xuanyu_ephe::pack_str!(
            "shusuan",
            "tiaowen_full_12000.json",
            "../data/tiaowen_full_12000.json"
        ))
        .expect("tiaowen_full_12000.json");
        let mut tiaowen: HashMap<i64, Value> = HashMap::new();
        if let Some(obj) = tiaowen_raw.as_object() {
            for (number, entry) in obj {
                let Ok(n) = number.parse::<i64>() else { continue };
                let value = if entry.is_object() {
                    entry.clone()
                } else {
                    json!({ "text": entry.clone(), "note": "", "is_blank": false })
                };
                tiaowen.insert(n, value);
            }
        }

        let liang_raw: Value = serde_json::from_str(include_str!("../data/liang_number_table.json"))
            .expect("liang_number_table.json");
        let mut liang = Map::new();
        if let Some(obj) = liang_raw.as_object() {
            for (key, value) in obj {
                if key.starts_with('_') {
                    continue;
                }
                liang.insert(key.clone(), value.clone());
            }
        }

        let tables: Value = serde_json::from_str(include_str!("../data/kunji_tables.json"))
            .expect("kunji_tables.json");

        Db {
            verses,
            cat_index,
            tiaowen,
            liang,
            tables,
        }
    }

    fn table(&self, name: &str) -> &Value {
        self.tables.get(name).unwrap_or(&Value::Null)
    }
}

/// `kunji_full_structure.kou_ru_fa`（41-64）：条文号 5 位逐位反查天干。
/// 旧实现越界抛 `ValueError("鐵板神數條文編號範圍：1001~13000")`。
pub fn kou_ru_fa(number: i64) -> Result<Vec<String>, String> {
    if !(TIAOWEN_MIN..=TIAOWEN_MAX).contains(&number) {
        return Err(format!("鐵板神數條文編號範圍：1001~13000（收到 {number}）"));
    }
    let reverse = db().table("kunji_tiangan_code_reverse");
    let text = format!("{number:05}");
    let mut out = Vec::with_capacity(text.len());
    for ch in text.chars() {
        let stem = reverse
            .get(ch.to_string())
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        out.push(stem);
    }
    Ok(out)
}

/// `TiaowenDatabase.total`
pub fn tiaowen_total() -> i64 {
    db().tiaowen.len() as i64
}

/// `TieBanShenShu.get_tiaowen_database_info`（2084-2096）
pub fn db_info() -> Value {
    json!({
        "total": tiaowen_total(),
        "data_file": TIAOWEN_DATA_FILE,
    })
}

/// `TiaowenDatabase.get`（1472-1497）：`dict(entry)` + `tiangan = kou_ru_fa(n)`（越界 `[]`）。
pub fn get_tiaowen(number: i64) -> Option<Value> {
    let entry = db().tiaowen.get(&number)?;
    let mut out = match entry {
        Value::Object(map) => map.clone(),
        other => {
            let mut map = Map::new();
            map.insert("text".to_string(), other.clone());
            map.insert("note".to_string(), json!(""));
            map.insert("is_blank".to_string(), json!(false));
            map
        }
    };
    let tiangan = kou_ru_fa(number).unwrap_or_default();
    out.insert("tiangan".to_string(), json!(tiangan));
    Some(Value::Object(out))
}

/// `Mapping.get_he_luo_num`（358-368）：按表序首个命中（天干或地支同在一组）即返回。
fn he_luo_num(stem: usize, branch: usize) -> i64 {
    let pairs = db().table("mapping").get("he_luo_pairs").cloned();
    let Some(Value::Array(pairs)) = pairs else {
        return 0;
    };
    let stem_ch = STEMS[stem];
    let branch_ch = BRANCHES[branch];
    for pair in pairs {
        let Some(items) = pair.get(0).and_then(Value::as_array) else {
            continue;
        };
        let value = pair.get(1).and_then(Value::as_i64).unwrap_or(0);
        let hit = items.iter().any(|item| {
            let text = item.as_str().unwrap_or("");
            text == stem_ch || text == branch_ch
        });
        if hit {
            return value;
        }
    }
    0
}

/// `Mapping.get_nayin`（378-382）：60 甲子 → 纳音（繁体），缺失「未知」。
fn nayin_of(gz: Gz) -> String {
    db().table("mapping")
        .get("nayin")
        .and_then(|v| v.get(gz.text()))
        .and_then(Value::as_str)
        .unwrap_or("未知")
        .to_string()
}

/// `Mapping.get_wuxing_ju`（384-395）→ `(纳音, 局数)`
fn wuxing_ju(gz: Gz) -> (String, i64) {
    let nayin = nayin_of(gz);
    let ju = db()
        .table("mapping")
        .get("nayin_to_ju")
        .and_then(|v| v.get(&nayin))
        .and_then(Value::as_i64)
        .unwrap_or(2);
    (nayin, ju)
}

/// `StarPlacement.an_ming`（406-441）：命身宫与索引，键序同旧 dict。
fn an_ming(month_gz: Gz, hour_gz: Gz) -> Value {
    let month_num = month_gz.branch as i64;
    let month_palace = py_mod(2 + month_num - 2, 12);
    let hour_num = hour_gz.branch as i64;
    let ming_idx = py_mod(month_palace - hour_num, 12);
    let shen_idx = py_mod(month_palace + hour_num, 12);
    json!({
        "命宮": BRANCHES[ming_idx as usize],
        "身宮": BRANCHES[shen_idx as usize],
        "命宮索引": ming_idx,
        "身宮索引": shen_idx,
    })
}

/// `StarPlacement.an_twelve_palaces`（443-462）：自命宫起地支递减。
fn an_twelve_palaces(ming_branch: &str) -> Map<String, Value> {
    let ming_idx = BRANCHES
        .iter()
        .position(|b| *b == ming_branch)
        .unwrap_or(0) as i64;
    let mut out = Map::new();
    for (i, name) in PALACE_NAMES.iter().enumerate() {
        let branch_idx = py_mod(ming_idx - i as i64, 12);
        out.insert(name.to_string(), json!(BRANCHES[branch_idx as usize]));
    }
    out
}

/// `StarPlacement.an_ziwei`（464-503）：年干定基 + `(lunar_day-1)%局数` 偏移。
fn an_ziwei(year_stem: usize, ju: i64, lunar_day: i64) -> usize {
    // base_positions：甲寅 己申 乙卯 庚酉 丙辰 辛戌 丁巳 壬亥 戊午 癸子（缺省寅）
    let base = match STEMS[year_stem] {
        "甲" => 2,
        "己" => 8,
        "乙" => 3,
        "庚" => 9,
        "丙" => 4,
        "辛" => 10,
        "丁" => 5,
        "壬" => 11,
        "戊" => 6,
        "癸" => 0,
        _ => 2,
    };
    let offset = py_mod(lunar_day - 1, ju.max(1));
    py_mod(base + offset, 12) as usize
}

/// `StarPlacement.an_tianfu`（505-514）：紫微对宫 `(idx+6)%12`。
fn an_tianfu(ziwei: usize) -> usize {
    py_mod(ziwei as i64 + 6, 12) as usize
}

/// `StarPlacement.get_complete_stars`（516-534）：契约路径只落紫微、天府两星。
fn ziwei_stars(birth: &BirthInput, ju: i64) -> Value {
    let lunar_day = 15; // 旧实现硬编码
    let ziwei = an_ziwei(birth.year_gz.stem, ju, lunar_day);
    let tianfu = an_tianfu(ziwei);
    let mut out = Map::new();
    out.insert("紫微".to_string(), json!(BRANCHES[ziwei]));
    out.insert("天府".to_string(), json!(BRANCHES[tianfu]));
    Value::Object(out)
}

/// `KeFenEngine.calculate_ke_fen`（550-618）→ `(ke, fen, candidates[120])`
fn calculate_ke_fen(birth: &BirthInput) -> (i64, i64, Vec<(i64, i64)>) {
    let branch = birth.hour_gz.branch;
    let (start_hour, _end_hour) = HOUR_RANGES[branch];
    let hour = birth.hour as i64;
    let minute = birth.minute as i64;
    let minutes_in_branch = if BRANCHES[branch] == "子" {
        if hour >= 23 {
            (hour - 23) * 60 + minute
        } else {
            hour * 60 + minute
        }
    } else {
        (hour - start_hour) * 60 + minute
    };
    let mut ke = py_div(minutes_in_branch, 15);
    let mut fen = py_mod(minutes_in_branch, 15);
    ke = ke.min(7); // 只有上夹，负值不夹
    fen = fen.min(14);
    let mut candidates = Vec::with_capacity(120);
    for k in 0..8 {
        for f in 0..15 {
            candidates.push((k, f));
        }
    }
    (ke, fen, candidates)
}

/// `KeFenEngine.kao_ke_fen_with_parents`（619-664）：父年调刻、母年调分，各自可缺省。
fn kao_ke_fen_with_parents(birth: &BirthInput, ke: i64, fen: i64) -> (i64, i64) {
    let ke = birth.father_birth.map_or(ke, |year| py_mod(ke + Gz::from_year(year).stem as i64, 8));
    let fen = birth.mother_birth.map_or(fen, |year| py_mod(fen + Gz::from_year(year).stem as i64, 15));
    (ke, fen)
}

/// `KeFenEngine.ke_to_label`（670-678）
fn ke_to_label(ke: i64) -> String {
    let labels = db().table("ke_labels");
    labels
        .get(py_mod(ke, 8) as usize)
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

/// `KeFenEngine.lookup_bake_96ke`（681-703）：`{小时}時 / 父母兄弟 / 刻标`。
fn lookup_bake_96ke(hour_branch: &str, category: &str, ke: i64) -> String {
    let hour_key = format!("{hour_branch}時");
    let label = ke_to_label(ke);
    db().table("bake_96_ke")
        .get(&hour_key)
        .and_then(|v| v.get(category))
        .and_then(|v| v.get(&label))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

/// `KeFenEngine.lookup_six_qin`（705-731）：`{小时}時 / 妻子 / 分标`。
fn lookup_six_qin(hour_branch: &str, category: &str, fen: i64) -> String {
    let hour_key = format!("{hour_branch}時");
    let label = FEN_LABELS[py_mod(fen, 15) as usize];
    db().table("six_qin_ke_fen")
        .get(&hour_key)
        .and_then(|v| v.get(category))
        .and_then(|v| v.get(label))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

/// `SecretCodeTable.lookup`（1017-1019）
fn secret_code_lookup(key: &str) -> String {
    SECRET_CODES
        .iter()
        .find(|(k, _)| *k == key)
        .map(|(_, v)| (*v).to_string())
        .unwrap_or_else(|| {
            SECRET_CODES
                .iter()
                .find(|(k, _)| *k == "default")
                .map(|(_, v)| (*v).to_string())
                .unwrap_or_default()
        })
}

/// `SecretCodeTable.get_number_from_code`（1021-1089）：梁表优先，`zfill(4)`。
fn get_number_from_code(day: Gz, ke: i64, fen: i64) -> String {
    let palace = BRANCHES[day.branch];
    let stem = STEMS[day.stem];
    let primary = format!("{palace}_{stem}");
    let secondary = format!("{primary}_2");
    for key in [primary, secondary] {
        if let Some(Value::Array(numbers)) = db().liang.get(&key) {
            if numbers.is_empty() {
                continue;
            }
            let len = numbers.len() as i64;
            let idx = py_mod(ke * 15 + fen, len);
            let number = numbers.get(idx as usize).and_then(Value::as_i64).unwrap_or(0);
            return format!("{number:04}");
        }
    }
    secret_code_lookup(&format!("{}{}", day.stem_ch(), day.branch_ch()))
}

/// `VerseDatabase.lookup`（1221-1260）：精确 → 去前导零 → 顺序号 → 兜底。
fn lookup_verse(number: &str) -> Value {
    let db = db();
    if let Some(entry) = db.verses.get(number) {
        return entry.clone();
    }
    let strip = |text: &str| {
        let s = text.trim_start_matches('0');
        if s.is_empty() {
            "0".to_string()
        } else {
            s.to_string()
        }
    };
    let want = strip(number);
    for (key, entry) in &db.verses {
        if strip(key) == want {
            return entry.clone();
        }
    }
    if let Ok(num) = number.parse::<i64>() {
        let total = db.verses.len() as i64;
        if total > 0 && (1..=total).contains(&num) {
            let mut keys: Vec<&String> = db.verses.keys().collect();
            keys.sort();
            let idx = py_mod(num - 1, total) as usize;
            if let Some(entry) = db.verses.get(keys[idx]) {
                return entry.clone();
            }
        }
    }
    json!({
        "verse": format!("【{number}號】條文待查（完整版需載入全文資料庫）"),
        "category": "未知",
        "tags": [],
    })
}

/// `VerseDatabase.search_by_category`（1318-1347）：保持原字典顺序，`number` 置首键。
fn search_by_category(category: &str) -> Vec<Value> {
    let db = db();
    let mut out = Vec::new();
    if let Some(numbers) = db.cat_index.get(category) {
        for number in numbers {
            let Some(entry) = db.verses.get(number) else {
                continue;
            };
            let mut map = Map::new();
            map.insert("number".to_string(), json!(number));
            if let Some(obj) = entry.as_object() {
                for (key, value) in obj {
                    map.insert(key.clone(), value.clone());
                }
            }
            out.push(Value::Object(map));
        }
    }
    out
}

/// `VerseDatabase.get_random_verse` 的空候选兜底（`random.choice` 在契约路径不可达：
/// 每宫首分类恒非空，循环必 `break`）。
fn empty_verse() -> Value {
    json!({ "verse": "無條文", "category": "未知", "tags": [] })
}

/// `TieBanShenShu.calculate`（1634-1811）的产物：`TieBanResult` asdict + 供大运复用的条文号。
pub struct Kunji {
    /// 21 键 `TieBanResult`（= 旧 `json_safe(asdict(result))`，键序逐字）
    pub raw: Value,
    /// `result.tiaowen_number`（大运基准；`get_dayun` 内 `or 1001`）
    pub tiaowen_number: i64,
}

/// `TieBanShenShu.calculate`（1634-1811）
pub fn calculate(birth: &BirthInput) -> Kunji {
    let ming_shen = an_ming(birth.month_gz, birth.hour_gz);
    let ming_palace = ming_shen
        .get("命宮")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let shen_palace = ming_shen
        .get("身宮")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let palaces = an_twelve_palaces(&ming_palace);

    let (nayin, ju) = wuxing_ju(birth.year_gz);
    let stars = ziwei_stars(birth, ju);

    let (ke, fen, candidates) = calculate_ke_fen(birth);
    let (final_ke, final_fen) = kao_ke_fen_with_parents(birth, ke, fen);

    let he_luo = he_luo_num(birth.day_gz.stem, birth.day_gz.branch);
    let tieban_number = get_number_from_code(birth.day_gz, final_ke, final_fen);

    // 主条文：梁表号码 → 诗词库；`verse` 取此处的文本（循环会覆盖 `verse_data` 变量）
    let mut verse_data = lookup_verse(&tieban_number);
    let verse = verse_data
        .get("verse")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();

    // 十二宫条文：每宫按分类优先级取首个非空分类，偏移 = (i*50 + 支序*5 + 刻*2 + 分) % 长度
    let mut palace_verses = Map::new();
    for (i, palace_name) in PALACE_NAMES.iter().enumerate() {
        let branch = palaces
            .get(*palace_name)
            .and_then(Value::as_str)
            .unwrap_or("");
        if branch.is_empty() {
            continue;
        }
        let categories = PALACE_CATEGORIES[i];
        let mut picked: Option<Value> = None;
        for category in categories {
            let verses_in_cat = search_by_category(category);
            if verses_in_cat.is_empty() {
                continue;
            }
            let branch_idx = BRANCHES
                .iter()
                .position(|b| *b == branch)
                .unwrap_or(0) as i64;
            let offset = py_mod(
                i as i64 * 50 + branch_idx * 5 + final_ke * 2 + final_fen,
                verses_in_cat.len() as i64,
            ) as usize;
            picked = Some(verses_in_cat[offset].clone());
            break;
        }
        if picked.is_none() {
            picked = Some(empty_verse());
        }
        let picked = picked.unwrap_or_else(empty_verse);
        verse_data = picked.clone();

        let mut entry = Map::new();
        entry.insert("branch".to_string(), json!(branch));
        entry.insert("verse_data".to_string(), picked.clone());
        entry.insert(
            "verse".to_string(),
            json!(picked.get("verse").and_then(Value::as_str).unwrap_or("")),
        );
        entry.insert(
            "category".to_string(),
            json!(picked
                .get("category")
                .and_then(Value::as_str)
                .unwrap_or("")),
        );
        entry.insert(
            "tags".to_string(),
            picked.get("tags").cloned().unwrap_or_else(|| json!([])),
        );
        entry.insert(
            "number".to_string(),
            picked
                .get("number")
                .cloned()
                .unwrap_or_else(|| json!(format!("{:04}", i * 500 + 1))),
        );
        palace_verses.insert(palace_name.to_string(), Value::Object(entry));
    }

    // 足本条文：铁板号码 → ((n-1)%12000)+1001
    let mut tiaowen_number = 0i64;
    let mut kunji_tiangan: Vec<String> = Vec::new();
    let mut tiaowen_data = Value::Null;
    if let Ok(tieban_int) = tieban_number.parse::<i64>() {
        let number = py_mod(tieban_int - 1, TIAOWEN_COUNT) + TIAOWEN_MIN;
        tiaowen_number = number;
        kunji_tiangan = kou_ru_fa(number).unwrap_or_default();
        tiaowen_data = get_tiaowen(number).unwrap_or(Value::Null);
    }

    let hour_branch = birth.hour_gz.branch_ch();
    let ke_label = ke_to_label(final_ke);
    let bake_fuqin_info = lookup_bake_96ke(hour_branch, "父母兄弟", final_ke);
    let six_qin_qizi_info = lookup_six_qin(hour_branch, "妻子", final_fen);
    let secret_code = secret_code_lookup(&birth.day_gz.text());

    // raw_data：命身宫 + 前 10 个 (刻,分) 候选（tuple → JSON 数组）
    let mut raw_data = Map::new();
    raw_data.insert("ming_shen".to_string(), ming_shen.clone());
    raw_data.insert(
        "candidates".to_string(),
        Value::Array(
            candidates
                .iter()
                .take(10)
                .map(|(k, f)| json!([k, f]))
                .collect(),
        ),
    );

    // TieBanBirthData asdict（字段序）
    let mut birth_data = Map::new();
    birth_data.insert("birth_dt".to_string(), json!(birth.birth_dt_text()));
    for (key, gz) in [
        ("year_gz", birth.year_gz),
        ("month_gz", birth.month_gz),
        ("day_gz", birth.day_gz),
        ("hour_gz", birth.hour_gz),
    ] {
        birth_data.insert(
            key.to_string(),
            json!({ "stem": gz.stem_ch(), "branch": gz.branch_ch() }),
        );
    }
    birth_data.insert("gender".to_string(), json!(birth.gender));
    birth_data.insert(
        "father_birth".to_string(),
        json!(year_dt(birth.father_birth)),
    );
    birth_data.insert(
        "father_death".to_string(),
        json!(year_dt(birth.father_death)),
    );
    birth_data.insert(
        "mother_birth".to_string(),
        json!(year_dt(birth.mother_birth)),
    );
    birth_data.insert(
        "mother_death".to_string(),
        json!(year_dt(birth.mother_death)),
    );
    birth_data.insert("siblings_info".to_string(), json!(birth.siblings_info));
    birth_data.insert("marital_status".to_string(), json!(birth.marital_status));
    birth_data.insert("children_info".to_string(), json!(birth.children_info));

    // TieBanResult（1714-1811 组装顺序，21 键）
    let mut result = Map::new();
    result.insert("birth_data".to_string(), Value::Object(birth_data));
    result.insert("ming_palace".to_string(), json!(ming_palace));
    result.insert("shen_palace".to_string(), json!(shen_palace));
    result.insert("palaces".to_string(), Value::Object(palaces));
    result.insert("ziwei_stars".to_string(), stars);
    result.insert("wuxing_ju".to_string(), json!(nayin));
    result.insert("ke".to_string(), json!(final_ke));
    result.insert("fen".to_string(), json!(final_fen));
    result.insert("he_luo_number".to_string(), json!(he_luo));
    result.insert("tieban_number".to_string(), json!(tieban_number));
    result.insert("verse_data".to_string(), verse_data);
    result.insert("verse".to_string(), json!(verse));
    result.insert("palace_verses".to_string(), Value::Object(palace_verses));
    result.insert("secret_code".to_string(), json!(secret_code));
    result.insert("kunji_tiangan".to_string(), json!(kunji_tiangan));
    result.insert("ke_label".to_string(), json!(ke_label));
    result.insert("bake_fuqin_info".to_string(), json!(bake_fuqin_info));
    result.insert("six_qin_qizi_info".to_string(), json!(six_qin_qizi_info));
    result.insert("tiaowen_data".to_string(), tiaowen_data);
    result.insert("tiaowen_number".to_string(), json!(tiaowen_number));
    result.insert("raw_data".to_string(), Value::Object(raw_data));

    Kunji {
        raw: Value::Object(result),
        tiaowen_number,
    }
}

/// `TieBanDiviner.get_dayun` 的 kunji 分支（tieban_diviner.py）：`base+step*100` 后回卷。
pub fn dayun(tiaowen_number: i64, start_age: i64, steps: i64) -> Vec<Value> {
    let base = if tiaowen_number != 0 {
        tiaowen_number
    } else {
        TIAOWEN_MIN
    };
    let mut out = Vec::new();
    for step in 0..steps {
        let age = start_age + step * 10;
        let raw = base + step * 100;
        let number = py_mod(raw - TIAOWEN_MIN, TIAOWEN_COUNT) + TIAOWEN_MIN;
        let entry = get_tiaowen(number).unwrap_or(Value::Null);
        out.push(json!({
            "age": age,
            "step": step + 1,
            "tiaowen_number": number,
            "tiaowen": entry,
        }));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn b01() -> BirthInput {
        BirthInput {
            year: 1990,
            month: 1,
            day: 1,
            hour: 12,
            minute: 0,
            second: 0,
            year_gz: Gz::new(5, 5),  // 己巳
            month_gz: Gz::new(2, 0), // 丙子
            day_gz: Gz::new(2, 2),   // 丙寅
            hour_gz: Gz::new(0, 6),  // 甲午
            gender: "男".to_string(),
            father_birth: None,
            father_death: None,
            mother_birth: None,
            mother_death: None,
            siblings_info: String::new(),
            marital_status: String::new(),
            children_info: String::new(),
        }
    }

    #[test]
    fn kou_ru_fa_matches_reference() {
        assert_eq!(
            kou_ru_fa(1865).unwrap(),
            vec!["癸".to_string(), "甲".to_string(), "己".to_string(), "乙".to_string(), "壬".to_string()]
        );
        assert!(kou_ru_fa(1000).is_err());
        assert!(kou_ru_fa(13001).is_err());
    }

    #[test]
    fn ke_fen_and_number() {
        let birth = b01();
        let (ke, fen, candidates) = calculate_ke_fen(&birth);
        assert_eq!((ke, fen), (4, 0));
        assert_eq!(candidates.len(), 120);
        assert_eq!(get_number_from_code(birth.day_gz, ke, fen), "0865");
        assert_eq!(ke_to_label(ke), "正四刻");
    }

    #[test]
    fn parent_witnesses_adjust_only_their_own_axis() {
        // v3.13.2 KeFenEngine.kao_ke_fen_with_parents: 父年只调刻、母年只调分。
        let mut birth = b01();
        assert_eq!(kao_ke_fen_with_parents(&birth, 4, 0), (4, 0));
        birth.father_birth = Some(1960); // 庚：天干序 6
        assert_eq!(kao_ke_fen_with_parents(&birth, 4, 0), (2, 0));
        birth.father_birth = None;
        birth.mother_birth = Some(1962); // 壬：天干序 8
        assert_eq!(kao_ke_fen_with_parents(&birth, 4, 0), (4, 8));
        birth.father_birth = Some(1960);
        assert_eq!(kao_ke_fen_with_parents(&birth, 4, 0), (2, 8));
    }

    #[test]
    fn b01_calculate_matches_golden_constants() {
        let birth = b01();
        let kunji = calculate(&birth);
        let raw = &kunji.raw;
        assert_eq!(raw["ming_palace"], json!("午"));
        assert_eq!(raw["shen_palace"], json!("午"));
        assert_eq!(raw["wuxing_ju"], json!("大林木"));
        assert_eq!(raw["he_luo_number"], json!(7));
        assert_eq!(raw["tieban_number"], json!("0865"));
        assert_eq!(raw["secret_code"], json!("查密碼表後續條文"));
        assert_eq!(raw["bake_fuqin_info"], json!("得乾初爻"));
        assert_eq!(raw["six_qin_qizi_info"], json!("夫佳 子少"));
        assert_eq!(raw["tiaowen_number"], json!(1865));
        assert_eq!(
            raw["verse"],
            json!("一願惟知匡社稷，無如年來古稀時")
        );
        assert_eq!(raw["verse_data"]["number"], json!("2087"));
        assert_eq!(raw["palaces"]["命宮"], json!("午"));
        assert_eq!(raw["palaces"]["父母宮"], json!("未"));
        assert_eq!(raw["palace_verses"]["命宮"]["number"], json!("0069"));
        assert_eq!(raw["ziwei_stars"]["紫微"], json!("戌"));
        assert_eq!(raw["ziwei_stars"]["天府"], json!("辰"));
        assert_eq!(raw["tiaowen_data"]["text"], json!("文星照命,功名顯達"));
        let dayun = dayun(kunji.tiaowen_number, 0, 8);
        assert_eq!(dayun[0]["tiaowen_number"], json!(1865));
        assert_eq!(dayun[7]["tiaowen_number"], json!(2565));
        assert_eq!(dayun[2]["tiaowen"]["note"], json!("37 38"));
    }
}
