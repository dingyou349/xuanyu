//! 中文/阿拉伯表 + Python 侧对象序列化（供 `org_angles()` 与后续 `chart_obj` 复用）。
//!
//! provenance：
//! - `.runtime/core/.../project/astropy/astrostudy/guostarsect/guotables.py:38-112 TERM_SU27`
//!   ——27 宿（娄始）逐星座 segment 表（白羊 0–13°20′ 娄 / 13°20′–26°40′ 胃 / 26°40′–30° 昴 …）。
//! - `.runtime/core/.../project/astropy/astrostudy/classical_tables.py:12-63`
//!   ——28 月站 `LUNAR_MANSIONS`（等分 360/28，0° 白羊起）+ `mansion_of(lon)`。
//! - `astrostudy/perchart.py:1884-1915`：角点与七政的 `su` 由 `TERM_SU27[sign]` 按 `signlon` 命中；
//!   `aster.mansion = ctab.mansion_of(lon)`（`perchart.py:1911` 角点、`:1951` 行星）。
//! - 角度对象 JSON 形状取 `synastry` 金标 `inner.orgAngles`（Python `[obj.copy() …]` 的字段集）：
//!   `id,type,lon,lat,ra,decl,sign,signlon,azimuth,altitudeTrue,altitudeAppa,su,
//!    antisciaPoint,cantisciaPoint,house,mansion` —— **不含 `lonspeed`**。
use serde_json::{json, Map, Value};

/// `guotables.TERM_SU27` 的 27 宿（'娄' 起），每宫 3 段 `(宿名, 起度, 止度)`（宫位内度数）。
const TERM_SU27: [&[(&str, f64, f64)]; 12] = [
    // Aries
    &[("娄", 0.0, 13.0 + 20.0 / 60.0), ("胃", 13.0 + 20.0 / 60.0, 26.0 + 40.0 / 60.0), ("昴", 26.0 + 40.0 / 60.0, 30.0)],
    // Taurus
    &[("昴", 0.0, 10.0), ("毕", 10.0, 23.0 + 20.0 / 60.0), ("觜", 23.0 + 20.0 / 60.0, 30.0)],
    // Gemini
    &[("觜", 0.0, 6.0 + 40.0 / 60.0), ("参", 6.0 + 40.0 / 60.0, 20.0), ("井", 20.0, 30.0)],
    // Cancer
    &[("井", 0.0, 3.0 + 20.0 / 60.0), ("鬼", 3.0 + 20.0 / 60.0, 16.0 + 40.0 / 60.0), ("柳", 16.0 + 40.0 / 60.0, 30.0)],
    // Leo
    &[("星", 0.0, 13.0 + 20.0 / 60.0), ("张", 13.0 + 20.0 / 60.0, 26.0 + 40.0 / 60.0), ("翼", 26.0 + 40.0 / 60.0, 30.0)],
    // Virgo
    &[("翼", 0.0, 10.0), ("轸", 10.0, 23.0 + 20.0 / 60.0), ("角", 23.0 + 20.0 / 60.0, 30.0)],
    // Libra
    &[("角", 0.0, 6.0 + 40.0 / 60.0), ("亢", 6.0 + 40.0 / 60.0, 20.0), ("氐", 20.0, 30.0)],
    // Scorpio
    &[("氐", 0.0, 3.0 + 20.0 / 60.0), ("房", 3.0 + 20.0 / 60.0, 16.0 + 40.0 / 60.0), ("心", 16.0 + 40.0 / 60.0, 30.0)],
    // Sagittarius
    &[("尾", 0.0, 13.0 + 20.0 / 60.0), ("箕", 13.0 + 20.0 / 60.0, 26.0 + 40.0 / 60.0), ("斗", 26.0 + 40.0 / 60.0, 30.0)],
    // Capricorn
    &[("斗", 0.0, 10.0), ("女", 10.0, 23.0 + 20.0 / 60.0), ("虚", 23.0 + 20.0 / 60.0, 30.0)],
    // Aquarius
    &[("虚", 0.0, 6.0 + 40.0 / 60.0), ("危", 6.0 + 40.0 / 60.0, 20.0), ("室", 20.0, 30.0)],
    // Pisces
    &[("室", 0.0, 3.0 + 20.0 / 60.0), ("壁", 3.0 + 20.0 / 60.0, 16.0 + 40.0 / 60.0), ("奎", 16.0 + 40.0 / 60.0, 30.0)],
];

/// `classical_tables.LUNAR_MANSIONS`（28 项：转写名 / 中文 / 性质 / 择日用途）。
const LUNAR_MANSIONS: [(&str, &str, &str, &str); 28] = [
    ("Al-Sharatain", "初星", "吉", "出行·开端"),
    ("Al-Butain", "腹星", "凶", "不宜动土"),
    ("Al-Thurayya", "昴聚", "参半", "炼金·种植"),
    ("Al-Dabaran", "随星", "凶", "破败·冲突"),
    ("Al-Haqah", "冠星", "吉", "建造·和合"),
    ("Al-Hanah", "印星", "吉", "狩猎·围攻"),
    ("Al-Dhira", "臂星", "吉", "增益·收获"),
    ("Al-Nathrah", "气星", "吉", "远行·释囚"),
    ("Al-Tarf", "目星", "凶", "损耗·疾病"),
    ("Al-Jabhah", "额星", "吉", "建造·恩宠"),
    ("Al-Zubrah", "鬃星", "吉", "荣升·丰收"),
    ("Al-Sarfah", "转星", "凶", "宜破·不宜立"),
    ("Al-Awwa", "吠星", "吉", "婚姻·旅行"),
    ("Al-Simak", "独星", "参半", "掘井·和睦/亦主分离"),
    ("Al-Ghafr", "覆星", "凶", "掘井·亦主败"),
    ("Al-Zubana", "螯星", "凶", "赎金·离散"),
    ("Al-Iklil", "冕星", "吉", "婚姻·修好"),
    ("Al-Qalb", "心星", "参半", "攻伐·复仇"),
    ("Al-Shaulah", "尾星", "凶", "围攻·毒害"),
    ("Al-Naaim", "鸵星", "凶", "驯兽·亦主险"),
    ("Al-Baldah", "荒星", "平", "耕作·建造"),
    ("Sad al-Dhabih", "屠者吉", "吉", "医疗·脱困"),
    ("Sad Bula", "吞者吉", "凶", "和解·亦主散"),
    ("Sad al-Suud", "至吉", "吉", "婚姻·商旅"),
    ("Sad al-Akhbiyah", "帐吉", "凶", "围攻·囚禁"),
    ("Al-Fargh al-Muqaddam", "前泻", "凶", "不宜立约"),
    ("Al-Fargh al-Muakhkhar", "后泻", "吉", "增益·得利"),
    ("Batn al-Hut", "鱼腹", "吉", "行船·商贸·和合"),
];

const LUNAR_MANSION_WIDTH: f64 = 360.0 / 28.0;

/// Python `round(x, 4)` 的半偶舍入（与 Rust `f64::round` 的远离零舍入不同）。
fn round4(v: f64) -> f64 {
    let scaled = v * 10000.0;
    let floor = scaled.floor();
    let diff = scaled - floor;
    let rounded = if (diff - 0.5).abs() < 1e-9 {
        if (floor as i64) % 2 == 0 {
            floor
        } else {
            floor + 1.0
        }
    } else {
        scaled.round()
    };
    rounded / 10000.0
}

/// `ctab.mansion_of(lon)`：`{idx,name,cn,nature,use,startDeg}`。
pub fn mansion_of(lon: f64) -> Value {
    let l = lon.rem_euclid(360.0);
    let idx = (((l / LUNAR_MANSION_WIDTH).floor() as i64) % 28) as usize;
    let (name, cn, nature, use_) = LUNAR_MANSIONS[idx];
    json!({
        "idx": idx + 1,
        "name": name,
        "cn": cn,
        "nature": nature,
        "use": use_,
        "startDeg": round4(idx as f64 * LUNAR_MANSION_WIDTH),
    })
}

/// `guotables.TERM_SU27[sign]` 按 `signlon` 命中宿名（`perchart.py:1884-1892`）。
pub fn su_of(sign: &str, signlon: f64) -> Option<&'static str> {
    const SIGNS: [&str; 12] = [
        "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
        "Sagittarius", "Capricorn", "Aquarius", "Pisces",
    ];
    let idx = SIGNS.iter().position(|s| *s == sign)?;
    for (su, start, end) in TERM_SU27[idx] {
        if *start <= signlon && signlon < *end {
            return Some(su);
        }
    }
    TERM_SU27[idx].last().map(|(su, _, _)| *su)
}

/// Python 角度对象序列化（`[obj.copy() for obj in chart.angles]` 的字段集，见本文件 provenance）。
/// 数值字段取自 `angle`（chart 内已有值），`su`/`mansion` 按上面的 Python 表重算，
/// **不输出 `lonspeed`**（金标无此键）。
pub fn serialize_angle(angle: &Value, natal_lon: Option<f64>, via_combusta: ViaCombusta) -> Value {
    let lon = angle["lon"].as_f64().unwrap_or(0.0);
    let sign = angle["sign"].as_str().unwrap_or("");
    let signlon = angle["signlon"].as_f64().unwrap_or(0.0);
    let mut out: Map<String, Value> = Map::new();
    out.insert("id".into(), angle["id"].clone());
    out.insert("type".into(), angle["type"].clone());
    out.insert("lon".into(), json!(lon));
    out.insert("lat".into(), angle["lat"].clone());
    out.insert("ra".into(), angle["ra"].clone());
    out.insert("decl".into(), angle["decl"].clone());
    // 3.14 keeps the legacy east-point value alongside the corrected true RA.
    // Carry it through both the chart object and the original-angle snapshot.
    if angle["id"].as_str() == Some("Asc") {
        if let Some(east_point_lon) = angle.get("eastPointLon") {
            out.insert("eastPointLon".into(), east_point_lon.clone());
        }
    }
    out.insert("sign".into(), angle["sign"].clone());
    out.insert("signlon".into(), json!(signlon));
    out.insert("azimuth".into(), angle["azimuth"].clone());
    out.insert("altitudeTrue".into(), angle["altitudeTrue"].clone());
    out.insert("altitudeAppa".into(), angle["altitudeAppa"].clone());
    out.insert("su".into(), json!(su_of(sign, signlon).unwrap_or("")));
    out.insert("antisciaPoint".into(), antiscia_point(lon));
    out.insert("cantisciaPoint".into(), cantiscia_point(lon));
    out.insert("house".into(), angle["house"].clone());
    out.insert("mansion".into(), mansion_of(lon));
    // flatlib `setupSpecial`（perchart.py:1364-1369）：燃烧之路四档，档位由请求的
    // `viaCombustaVariant` 决定（默认 standard = [195,225)）；isViaRepression = [178,186)。
    // 仅在为真时置键（Python 亦只在命中时赋值）。
    // **只置不清**：调波/龙盘先改 lon 再 reinit，构造期的标记会留在同一对象上 ⇒ 需并上构造期黄经。
    let cur = lon.rem_euclid(360.0);
    let natal = natal_lon.map(|l| l.rem_euclid(360.0));
    let in_any = |(lo, hi): (f64, f64)| {
        (lo..hi).contains(&cur) || natal.map(|n| (lo..hi).contains(&n)).unwrap_or(false)
    };
    if in_any(via_combusta.combusta) {
        out.insert("isViaCombust".into(), Value::Bool(true));
    }
    if in_any(via_combusta.repression) {
        out.insert("isViaRepression".into(), Value::Bool(true));
    }
    Value::Object(out)
}

/// `perchart.py:1357-1362 _VIA_COMBUSTA_RANGES` 四档 + `:1367` 的 isViaRepression 区间。
///
/// 参考侧 `setupSpecial` 读的是 `self._viaCombustaRange`，由**请求的** `viaCombustaVariant`
/// 在构造期定下（缺省 `standard`）。四角也跑 `setupSpecial`（`perchart.py:1912`），所以角度
/// 序列化器必须吃同一档位 —— 用 standard 硬编码会让 all-39 那类 `viaCombustaVariant:"narrow"`
/// 的请求给 Desc 多出一个 `isViaCombust`（金标无此键）。
#[derive(Clone, Copy)]
pub struct ViaCombusta {
    pub combusta: (f64, f64),
    pub repression: (f64, f64),
}

impl Default for ViaCombusta {
    fn default() -> Self {
        Self { combusta: (195.0, 225.0), repression: (178.0, 186.0) }
    }
}

impl ViaCombusta {
    /// 从请求 params 取档位（非法/缺省回落 standard，与参考 `dict.get(...,"standard")` 同义）。
    pub fn from_params(params: &Value) -> Self {
        let combusta = match params.get("viaCombustaVariant").and_then(Value::as_str) {
            Some("narrow") => (208.0, 217.0),
            Some("scorpioFull") => (195.0, 240.0),
            Some("bothFull") => (180.0, 240.0),
            _ => (195.0, 225.0),
        };
        Self { combusta, repression: (178.0, 186.0) }
    }
}

/// 批量序列化（`chart.angles` -> Python 形状数组）。
///
/// 只用于 `PerChart::new` 的构造期快照（那时 lon 就是构造期黄经，sticky 无需并集）；派生盘走
/// [`serialize_angle`] 并显式传入构造期黄经。
pub fn serialize_angles(angles: &Value, via_combusta: ViaCombusta) -> Value {
    let list: Vec<Value> = angles
        .as_array()
        .map(|arr| arr.iter().map(|a| serialize_angle(a, None, via_combusta)).collect())
        .unwrap_or_default();
    Value::Array(list)
}

/// Python `flatlib/object.py:95-100 antiscia`：`relocate(360 - lon + 180)` →
/// `angle.norm(x) = x % 360`。**按原式逐算子复现**（不合并为 `norm(180 - lon)`），
/// 避免末位 1ULP drift（synastry 金标实测）。
pub fn antiscia_point(lon: f64) -> Value {
    let raw = 360.0 - lon + 180.0;
    let n = raw % 360.0;
    point_of(n)
}

/// Python `flatlib/object.py:102-107 cantiscia`：`relocate(360 - lon)`。
pub fn cantiscia_point(lon: f64) -> Value {
    let n = (360.0 - lon) % 360.0;
    point_of(n)
}

/// `{sign, signlon, lon}` 三元组（`relocate()` 的 sign/signlon 语义）。
pub fn point_of(lon: f64) -> Value {
    let idx = (((lon / 30.0).floor() as i64).rem_euclid(12)) as usize;
    json!({
        "sign": crate::dignities::SIGN_LIST[idx],
        "signlon": lon % 30.0,
        "lon": lon,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn su27_matches_python_table() {
        // synastry 金标 inner.orgAngles：Asc Aries 11.8239 → 娄；IC Cancer 6.3821 → 鬼；
        // Desc Libra 11.8239 → 亢；MC Capricorn 6.3821 → 斗。
        assert_eq!(su_of("Aries", 11.823856520568034), Some("娄"));
        assert_eq!(su_of("Cancer", 6.382140380553949), Some("鬼"));
        assert_eq!(su_of("Libra", 11.823856520568029), Some("亢"));
        assert_eq!(su_of("Capricorn", 6.382140380553949), Some("斗"));
        // 边界：白羊 13°20′ 起为胃
        assert_eq!(su_of("Aries", 13.0 + 20.0 / 60.0), Some("胃"));
        assert_eq!(su_of("Aries", 13.0 + 20.0 / 60.0 - 1e-9), Some("娄"));
    }

    #[test]
    fn mansion_matches_python_table() {
        assert_eq!(mansion_of(11.823856520568034)["cn"], json!("初星"));
        assert_eq!(mansion_of(11.823856520568034)["idx"], json!(1));
        assert_eq!(mansion_of(191.82385652056803)["name"], json!("Al-Ghafr"));
        assert_eq!(mansion_of(191.82385652056803)["cn"], json!("覆星"));
        assert_eq!(mansion_of(191.82385652056803)["nature"], json!("凶"));
        assert_eq!(mansion_of(191.82385652056803)["use"], json!("掘井·亦主败"));
        // 268.0°：27 号月站（Sad al-Dhabih）·startDeg 270 附近
        assert_eq!(mansion_of(276.38214038055395)["name"], json!("Sad al-Dhabih"));
        assert_eq!(mansion_of(276.38214038055395)["cn"], json!("屠者吉"));
    }
}
