//! `su28Virtual`（`getVirtualFixedStarSu28@3138` → `guostarsect/guo74.py::Guo74.virtualSu28()`）逐行移植。
//!
//! provenance（全部行号可复核）：
//! - `guo74.py:104-137`：立春（若 `licunjdn > birth_jd` 用上一年，`y==0 -> -1`）→
//!   `sweFixedStar('Alkaid', licunjdn).ra` 作 `ygra`；`startdeg = ygra + 38/SU28TOTALDEG*360`
//!   （`SU28TOTALDEG = 365.25`，**归一化分母，不是度数**）；房起 28 宿逐项
//!   `swisseph.cotrans([startdeg, 真星decl, 1], 1)`（**ε=1° 不是 23.44°**，金标 `lon-ra≈0.55°` 即证据）；
//!   `startdeg = (startdeg + SuDeg[宿]/SU28TOTALDEG*360) % 360`。
//! - `perchart.py:3138-3144`：`relocateSouthObjects()`（仅 `southchart=True` 时生效，
//!   `perchart.py:958` 默认 False）+ `res.sort(key=takeRa)`。
//! - `YearJieQi.py:110-140/202-226`：`approach()` 牛顿迭代，容差 `0.0003°`；
//!   `Datetime.fromJD`（`flatlib/datetime.py:227-235`）的 jd 往返必须逐算子复刻：
//!   `localJD = jd + off/24`；`date = round(localJD)`；`time = (localJD + 0.5 - date)*24`；
//!   `jd' = date + time/24 - off/24 - 0.5`。
//! - `flatlib/ephem/swe.py::sweFixedStar/sweFixedStarSu28`：`swe_fixstar_ut`（**UT 版，不是 TT**），
//!   `SEDEFAULT_FLAG = SWIEPH|SPEED = 258`；`EQUATORIAL=2048`；`ra < 0` 时 `(ra+360)%360`；
//!   28 宿原星 `decl = eqlist[1]`（取数用**出生 jd**，立春 jd 只用于 Alkaid RA）。
use serde_json::{json, Value};

use xuanyu_ephe::{civil_calendar, EphemerisSession, SPEED, SWIEPH};

use crate::su28::{
    su28_anchor_of, su28_total_deg, LI_CUN_SU, SU28_ANCHOR, SU28_ANIMAL, SU28_NAME, SU28_WU_XING,
    SU_DEG,
};
use crate::PerChart;
use std::collections::HashMap;

/// `swe.SEDEFAULT_FLAG = _defaultModeFlag() + FLG_SPEED` = `SWIEPH|SPEED`（`swe.py:23-25/39-42`）。
const SEDEFAULT_FLAG: i32 = SWIEPH | SPEED;
/// `SEFLG_EQUATORIAL`（`swe.py:35` 区段常量；Rust 侧同名 2048）。
const EQUATORIAL: i32 = 2048;
use crate::dignities::SIGN_LIST as SIGNS;

/// `astrostudy/helper.py::distance`：`(ang1 - ang2 + 180) % 360 - 180`（有符号最短弧）。
fn distance(ang1: f64, ang2: f64) -> f64 {
    (ang1 - ang2 + 180.0).rem_euclid(360.0) - 180.0
}

/// `flatlib/datetime.py:227-235 Datetime.fromJD` 的 jd 往返（逐算子，含 `round()` 银行家舍入）。
pub(crate) fn datetime_from_jd(jd: f64, offset_hours: f64) -> f64 {
    let local_jd = jd + offset_hours / 24.0;
    let date_jdn = local_jd.round_ties_even();
    let time_value = (local_jd + 0.5 - date_jdn) * 24.0;
    date_jdn + time_value / 24.0 - offset_hours / 24.0 - 0.5
}

/// `YearJieQi.approach`（`YearJieQi.py:110-125` fast path）求指定节气黄经的 `newtm.jd`。
fn approach_solar_longitude(
    session: &EphemerisSession,
    seed_jd: f64,
    target_lon: f64,
    offset_hours: f64,
) -> Result<f64, String> {
    let flags = SEDEFAULT_FLAG;
    let mut sun = session.planet_source(seed_jd, 0, flags)?;
    let mut delta = distance(target_lon, sun[0]);
    let mut jd = seed_jd + delta / sun[3];
    let mut newtm = datetime_from_jd(jd, offset_hours);
    // `while abs(delta) > 0.0003` —— 用**上一轮 delta** 判据，循环体内再更新
    // （与 Python 顺序一致：先判后算，最后一次 newtm 可能对应 |delta|<=0.0003）。
    while delta.abs() > 0.0003 {
        sun = session.planet_source(newtm, 0, flags)?;
        delta = distance(target_lon, sun[0]);
        jd = newtm + delta / sun[3];
        newtm = datetime_from_jd(jd, offset_hours);
    }
    Ok(newtm)
}

/// `YearJieQi.computeOneJieQiByName('立春')`：`jieqiconst.py:157` 立春 `start='02/02'`、`lon=315`。
fn lichun_jd(session: &EphemerisSession, year: i32, offset_hours: f64) -> Result<f64, String> {
    // `Datetime('{year}/02/02', '00:00', zone).jd` = jdn(0h) - zone/24。
    let seed = civil_calendar::julday_display(year, 2, 2, 0.0) - offset_hours / 24.0;
    approach_solar_longitude(session, seed, 315.0, offset_hours)
}

/// `params.zone`（`+08:00` 等）→ 小时偏移；Python `Time(value)` 用 `angle.toFloat` 同一口径。
pub(crate) fn zone_hours(zone: Option<&str>) -> Result<f64, String> {
    let Some(text) = zone else { return Ok(0.0) };
    let text = text.trim();
    if text.is_empty() || text == "Z" || text.eq_ignore_ascii_case("UTC") {
        return Ok(0.0);
    }
    if let Ok(value) = text.parse::<f64>() {
        return Ok(value);
    }
    let (sign, body) = match text.chars().next() {
        Some('+') => (1.0, &text[1..]),
        Some('-') => (-1.0, &text[1..]),
        _ => (1.0, text),
    };
    let mut parts = body.split(':');
    let hours: f64 = parts
        .next()
        .ok_or("zone: 缺小时段")?
        .parse()
        .map_err(|_| "zone: 小时非法".to_string())?;
    let minutes: f64 = match parts.next() {
        Some(part) => part.parse().map_err(|_| "zone: 分钟非法".to_string())?,
        None => 0.0,
    };
    Ok(sign * (hours + minutes / 60.0))
}

/// `perchart.year`（包含 `ad != 1` 的历史纪年；缺省回退本命盘 jdn）。
fn chart_year(base: &PerChart) -> Result<i32, String> {
    // Reuse the effective historical year used by this chart itself.
    if base.params().get("date").and_then(Value::as_str).is_some() {
        if let Ok(time) = xuanyu_ephe::chart_parameters::chart_time(base.params()) {
            return Ok(time.year);
        }
    }
    let jdn = base.chart()["chart"]["date"]["date"]["jdn"]
        .as_i64()
        .ok_or("su28Virtual: 缺 jdn 无法定位年份")?;
    let (year, _, _, _) = civil_calendar::revjul(jdn as f64);
    Ok(civil_calendar::display_year(year))
}

/// The original fixed-star UT cache is keyed by birth JD and sidereal
/// context. This batch is built only from the same chart's immediately
/// preceding 28-star calculation and never stored across requests.
struct RawSu28Decls {
    jd: f64,
    sidereal: Option<(i32, f64, f64)>,
    decls: HashMap<String, f64>,
}

fn sidereal_key(base: &PerChart) -> Option<(i32, f64, f64)> {
    if xuanyu_ephe::chart_parameters::is_sidereal(base.params()) {
        let mode = xuanyu_ephe::chart_parameters::ayanamsa(base.params()).1;
        Some((mode.mode, mode.t0, mode.ayan_t0))
    } else {
        None
    }
}

impl RawSu28Decls {
    fn from_chart(base: &PerChart, raw: &Value) -> Option<Self> {
        let rows = raw.as_array()?;
        if rows.len() != SU28_ANCHOR.len() {
            return None;
        }
        let mut decls = HashMap::with_capacity(SU28_ANCHOR.len());
        for row in rows {
            let id = row["id"].as_str()?;
            let decl = row["decl"].as_f64().filter(|n| n.is_finite())?;
            if !SU28_ANCHOR.contains(&id) || decls.insert(id.to_string(), decl).is_some() {
                return None;
            }
        }
        Some(Self { jd: base.jd(), sidereal: sidereal_key(base), decls })
    }

    fn matches(&self, base: &PerChart) -> bool {
        self.jd == base.jd() && self.sidereal == sidereal_key(base)
    }
}

/// `Guo74.virtualSu28()`（`guo74.py:104-150`）。
pub fn su28_virtual(base: &PerChart) -> Result<Value, String> {
    su28_virtual_inner(base, None)
}

/// Chart assembly already calculated these 28 original star declinations.
/// The source reads the same (star, birth JD, flags, context) entries from
/// its request cache after solving 立春. Only Fast reuses that local batch.
pub(crate) fn su28_virtual_with_cached_raw(base: &PerChart, raw: &Value) -> Result<Value, String> {
    // The source's non-real mansion schools build their own anchor batches;
    // the shared raw batch is proven only for the real (mode 0) path.
    if crate::su28_mode(base.params()) != 0 {
        return su28_virtual_inner(base, None);
    }
    let batch = RawSu28Decls::from_chart(base, raw);
    su28_virtual_inner(base, batch.as_ref())
}

fn su28_virtual_inner(base: &PerChart, raw: Option<&RawSu28Decls>) -> Result<Value, String> {
    let offset = match base.chart()["chart"]["date"]["utcoffset"]["value"].as_f64() {
        Some(value) => value,
        None => zone_hours(base.params().get("zone").and_then(Value::as_str))?,
    };
    let year = chart_year(base)?;
    // 当前 flatlib/ephem/swe.py 的 equatorialFlags（366-370 行）在取恒星
    // 赤经赤纬时清除 SIDEREAL，sweFixedStarSu28（600-606 行）也走该路径。
    // 保留恒星盘会话的 ayanamsa，以匹配同一次盘计算的其他星历调用。
    let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(base.params());
    let session = if sidereal {
        let (_, mode) = xuanyu_ephe::chart_parameters::ayanamsa(base.params());
        EphemerisSession::new(Some(mode))?
    } else {
        EphemerisSession::new(None)?
    };
    let star_flags = SEDEFAULT_FLAG | EQUATORIAL;
    let birth_jd = base.jd();
    let raw = raw.filter(|batch| session.reference_fast() && batch.matches(base));

    let mut licun = lichun_jd(&session, year, offset)?;
    if licun > birth_jd {
        // `y = int(year) - 1; if y == 0: y = -1`
        let mut previous = year - 1;
        if previous == 0 {
            previous = -1;
        }
        licun = lichun_jd(&session, previous, offset)?;
    }

    // `sweFixedStar(BEIDOU_YAOGUANG='Alkaid', licunjdn)`：UT 版 + EQUATORIAL。
    let alkaid = session.fixed_star_source(licun, "Alkaid", SEDEFAULT_FLAG | EQUATORIAL)?;
    let mut ygra = alkaid[0];
    if ygra < 0.0 {
        ygra = (ygra + 360.0) % 360.0;
    }

    let total = su28_total_deg();
    let mut startdeg = ygra + 38.0 / total * 360.0;
    let mut out: Vec<Value> = Vec::with_capacity(28);
    for su in LI_CUN_SU {
        let anchor = su28_anchor_of(su).ok_or_else(|| format!("su28Virtual: 宿 {su} 无锚星"))?;
        let name_index = SU28_NAME
            .iter()
            .position(|name| *name == su)
            .ok_or_else(|| format!("su28Virtual: 宿 {su} 不在 SU28_NAME"))?;
        // 28 宿原星：`getRawFixedStarSu28Cached()`（`perchart.py:3321-3324`）→
        // `getFixedStartsSu28()`（flatlib chart）→ `sweFixedStarSu28`，取**出生 jd** 的赤纬。
        let decl = if let Some(batch) = raw {
            *batch.decls.get(anchor).ok_or_else(|| format!("su28Virtual: 宿 {su} 无原星赤纬"))?
        } else {
            session.fixed_star_source(birth_jd, anchor, star_flags)?[1]
        };
        // `swisseph.cotrans([startdeg, decl, 1], 1)`：ε=1°（原始行号证据见模块头注）。
        let ecliptic = session.transform_coordinates(startdeg, decl, 1.0);
        let lon = ecliptic[0];
        let lat = ecliptic[1];
        // Python `int(lon/30) % 12`（截断取整后再 Python 正模）+ `lon % 30`（正模）。
        let sign_index = ((lon / 30.0).trunc() as i64).rem_euclid(12) as usize;
        let sign = SIGNS[sign_index];
        let signlon = lon.rem_euclid(30.0);
        out.push(json!({
            "id": anchor,
            "type": "Fixed Star",
            "lon": lon,
            "lat": lat,
            "ra": startdeg,
            "decl": decl,
            "sign": sign,
            "signlon": signlon,
            "azimuth": 0.0,
            "altitudeTrue": 0.0,
            "altitudeAppa": 0.0,
            "lonspeed": 0.0,
            "latspeed": 0.0,
            "name": su,
            "wuxing": SU28_WU_XING[name_index],
            "animal": SU28_ANIMAL[name_index],
        }));
        let su_len = SU_DEG[name_index] / total * 360.0;
        startdeg = (startdeg + su_len) % 360.0;
    }
    if base.position().0 < 0.0
        && xuanyu_western::western_objects::source_truthy(base.params().get("southchart")) {
        for star in &mut out {
            let lon = (star["lon"].as_f64().unwrap() + 180.0).rem_euclid(360.0);
            star["lon"] = json!(lon);
            star["sign"] = json!(SIGNS[(lon / 30.0) as usize]);
            star["signlon"] = json!(lon % 30.0);
        }
    }
    out.sort_by(|a, b| {
        a["ra"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&b["ra"].as_f64().unwrap_or(0.0))
    });
    Ok(Value::Array(out))
}
