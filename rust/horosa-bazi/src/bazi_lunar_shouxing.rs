//! Direct port of lunar-javascript 1.7.7 ShouXingUtil.
//! Original immutable series, delta-T intervals and historical correction
//! strings are imported under MIT; chart oracles are test-only.
use serde_json::Value;
use std::f64::consts::PI;
use std::sync::OnceLock;

const J2000: f64 = 2451545.0;
const DAY: f64 = 86400.0;
const THIRD: f64 = 1.0 / 3.0;
const RAD_SECONDS: f64 = 648000.0 / PI;

#[allow(dead_code)]
pub(super) struct Tables {
    nut_b: Vec<f64>,
    dt_at: Vec<f64>,
    xl0: Vec<f64>,
    xl1: Vec<Vec<f64>>,
    qi_kb: Vec<f64>,
    shuo_kb: Vec<f64>,
    qb: String,
    sb: String,
    pub leap_11: Vec<i32>,
    pub leap_12: Vec<i32>,
    pub number: Vec<String>,
    pub month: Vec<String>,
    pub day: Vec<String>,
    pub shengxiao: Vec<String>,
    pub terms: Vec<String>,
}

pub(super) fn tables() -> &'static Tables {
    static DATA: OnceLock<Tables> = OnceLock::new();
    DATA.get_or_init(|| {
        let v: Value = serde_json::from_str(include_str!(
            "../resources/bazi-lunar/source-coefficients.json"
        ))
        .expect("bundled original ShouXing coefficient tables");
        let floats = |name: &str| {
            v[name]
                .as_array()
                .unwrap()
                .iter()
                .map(|n| n.as_f64().unwrap())
                .collect()
        };
        let integers = |name: &str| {
            v[name]
                .as_array()
                .unwrap()
                .iter()
                .map(|n| n.as_i64().unwrap() as i32)
                .collect()
        };
        let strings = |name: &str| {
            v[name]
                .as_array()
                .unwrap()
                .iter()
                .map(|n| n.as_str().unwrap().to_owned())
                .collect()
        };
        Tables {
            nut_b: floats("NUT_B"),
            dt_at: floats("DT_AT"),
            xl0: floats("XL0"),
            xl1: v["XL1"]
                .as_array()
                .unwrap()
                .iter()
                .map(|a| {
                    a.as_array()
                        .unwrap()
                        .iter()
                        .map(|n| n.as_f64().unwrap())
                        .collect()
                })
                .collect(),
            qi_kb: floats("QI_KB"),
            shuo_kb: floats("SHUO_KB"),
            qb: v["QB"].as_str().unwrap().to_owned(),
            sb: v["SB"].as_str().unwrap().to_owned(),
            leap_11: integers("LEAP_11"),
            leap_12: integers("LEAP_12"),
            number: strings("NUMBER"),
            month: strings("MONTH"),
            day: strings("DAY"),
            shengxiao: strings("SHENGXIAO"),
            terms: strings("JIE_QI_IN_USE"),
        }
    })
}

fn nutation_lon2(t: f64) -> f64 {
    let mut a = -1.742 * t;
    let t2 = t * t;
    let mut dl = 0.0;
    for row in tables().nut_b.chunks_exact(5) {
        dl += (row[3] + a) * (row[0] + row[1] * t + row[2] * t2).sin();
        a = 0.0;
    }
    dl / 100.0 / RAD_SECONDS
}

fn e_lon(mut t: f64, n: f64) -> f64 {
    t /= 10.0;
    let mut v = 0.0;
    let mut tn = 1.0;
    let a = &tables().xl0;
    let pn = 1;
    let m0 = a[pn + 1] - a[pn];
    for i in 0..6 {
        let n1 = a[pn + i].floor() as usize;
        let n2 = a[pn + 1 + i].floor() as usize;
        let n0 = n2 - n1;
        if n0 != 0 {
            let m = if n < 0.0 {
                n2
            } else {
                ((3.0 * n * n0 as f64 / m0 + 0.5) + n1 as f64).floor() as usize
                    + if i != 0 { 3 } else { 0 }
            }
            .min(n2);
            let mut c = 0.0;
            for j in (n1..m).step_by(3) {
                c += a[j] * (a[j + 1] + t * a[j + 2]).cos();
            }
            v += c * tn;
        }
        tn *= t;
    }
    v /= a[0];
    let t2 = t * t;
    v += (-0.0728 - 2.7702 * t - 1.1019 * t2 - 0.0996 * t2 * t) / RAD_SECONDS;
    v
}

fn m_lon(t: f64, mut n: f64) -> f64 {
    let ob = &tables().xl1;
    let obl = ob[0].len();
    let mut tn = 1.0;
    let mut v = 0.0;
    let mut t2 = t * t;
    let mut t3 = t2 * t;
    let mut t4 = t3 * t;
    let t5 = t4 * t;
    let tx = t - 10.0;
    v += (3.81034409 + 8399.684730072 * t - 3.319e-05 * t2 + 3.11e-08 * t3 - 2.033e-10 * t4)
        * RAD_SECONDS;
    v += 5028.792262 * t + 1.1124406 * t2 + 0.00007699 * t3 - 0.000023479 * t4 - 0.0000000178 * t5;
    if tx > 0.0 {
        v += -0.866 + 1.43 * tx + 0.054 * tx * tx;
    }
    t2 /= 1e4;
    t3 /= 1e8;
    t4 /= 1e8;
    n *= 6.0;
    if n < 0.0 {
        n = obl as f64;
    }
    for (i, f) in ob.iter().enumerate() {
        let l = f.len();
        let m =
            ((n * l as f64 / obl as f64 + 0.5).floor() as usize + if i > 0 { 6 } else { 0 }).min(l);
        let mut c = 0.0;
        for j in (0..m).step_by(6) {
            c += f[j]
                * (f[j + 1] + t * f[j + 2] + t2 * f[j + 3] + t3 * f[j + 4] + t4 * f[j + 5]).cos();
        }
        v += c * tn;
        tn *= t;
    }
    v / RAD_SECONDS
}

fn gxc_sun_lon(t: f64) -> f64 {
    let t2 = t * t;
    let v = -0.043126 + 628.301955 * t - 0.000002732 * t2;
    let e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t2;
    -20.49552 * (1.0 + e * v.cos()) / RAD_SECONDS
}
fn ev(t: f64) -> f64 {
    let f = 628.307585 * t;
    628.332
        + 21.0 * (1.527 + f).sin()
        + 0.44 * (1.48 + f * 2.0).sin()
        + 0.129 * (5.82 + f).sin() * t
        + 0.00055 * (4.21 + f).sin() * t * t
}
fn sa_lon(t: f64, n: f64) -> f64 {
    e_lon(t, n) + nutation_lon2(t) + gxc_sun_lon(t) + PI
}
fn dt_ext(y: f64, jsd: f64) -> f64 {
    let dy = (y - 1820.0) / 100.0;
    -20.0 + jsd * dy * dy
}
fn dt_calc(y: f64) -> f64 {
    let a = &tables().dt_at;
    let size = a.len();
    let y0 = a[size - 2];
    let t0 = a[size - 1];
    if y >= y0 {
        let jsd = 31.0;
        if y > y0 + 100.0 {
            return dt_ext(y, jsd);
        }
        return dt_ext(y, jsd) - (dt_ext(y0, jsd) - t0) * (y0 + 100.0 - y) / 100.0;
    }
    let mut i = 0;
    while i + 5 < size && y >= a[i + 5] {
        i += 5;
    }
    let t1 = (y - a[i]) / (a[i + 5] - a[i]) * 10.0;
    let t2 = t1 * t1;
    let t3 = t2 * t1;
    a[i + 1] + a[i + 2] * t1 + a[i + 3] * t2 + a[i + 4] * t3
}
fn dt_t(t: f64) -> f64 {
    dt_calc(t / 365.2425 + 2000.0) / DAY
}
fn mv(t: f64) -> f64 {
    let mut v = 8399.71 - 914.0 * (0.7848 + 8328.691425 * t + 0.0001523 * t * t).sin();
    v -= 179.0 * (2.543 + 15542.7543 * t).sin()
        + 160.0 * (0.1874 + 7214.0629 * t).sin()
        + 62.0 * (3.14 + 16657.3828 * t).sin()
        + 34.0 * (4.827 + 16866.9323 * t).sin()
        + 22.0 * (4.9 + 23871.4457 * t).sin()
        + 12.0 * (2.59 + 14914.4523 * t).sin()
        + 7.0 * (0.23 + 6585.7609 * t).sin()
        + 5.0 * (0.9 + 25195.624 * t).sin()
        + 5.0 * (2.32 - 7700.3895 * t).sin()
        + 5.0 * (3.88 + 8956.9934 * t).sin()
        + 5.0 * (0.49 + 7771.3771 * t).sin();
    v
}
fn sa_lon_t(w: f64) -> f64 {
    let mut v = 628.3319653318;
    let mut t = (w - 1.75347 - PI) / v;
    v = ev(t);
    t += (w - sa_lon(t, 10.0)) / v;
    v = ev(t);
    t += (w - sa_lon(t, -1.0)) / v;
    t
}
fn msa_lon(t: f64, mn: f64, sn: f64) -> f64 {
    m_lon(t, mn) + (-3.4e-6) - (e_lon(t, sn) + gxc_sun_lon(t) + PI)
}
fn msa_lon_t(w: f64) -> f64 {
    let mut v = 7771.37714500204;
    let mut t = (w + 1.08472) / v;
    t += (w - msa_lon(t, 3.0, 3.0)) / v;
    v = mv(t) - ev(t);
    t += (w - msa_lon(t, 20.0, 10.0)) / v;
    t += (w - msa_lon(t, -1.0, 60.0)) / v;
    t
}
fn sa_lon_t2(w: f64) -> f64 {
    let v = 628.3319653318;
    let mut t = (w - 1.75347 - PI) / v;
    t -= (0.000005297 * t * t
        + 0.0334166 * (4.669257 + 628.307585 * t).cos()
        + 0.0002061 * (2.67823 + 628.307585 * t).cos() * t)
        / v;
    t += (w - e_lon(t, 8.0) - PI + (20.5 + 17.2 * (2.1824 - 33.75705 * t).sin()) / RAD_SECONDS) / v;
    t
}
fn msa_lon_t2(w: f64) -> f64 {
    let mut v = 7771.37714500204;
    let mut t = (w + 1.08472) / v;
    let mut t2 = t * t;
    t -= (-0.00003309 * t2
        + 0.10976 * (0.784758 + 8328.6914246 * t + 0.000152292 * t2).cos()
        + 0.02224 * (0.18740 + 7214.0628654 * t - 0.00021848 * t2).cos()
        - 0.03342 * (4.669257 + 628.307585 * t).cos())
        / v;
    t2 = t * t;
    let l = m_lon(t, 20.0)
        - (4.8950632
            + 628.3319653318 * t
            + 0.000005297 * t2
            + 0.0334166 * (4.669257 + 628.307585 * t).cos()
            + 0.0002061 * (2.67823 + 628.307585 * t).cos() * t
            + 0.000349 * (4.6261 + 1256.61517 * t).cos()
            - 20.5 / RAD_SECONDS);
    v = 7771.38
        - 914.0 * (0.7848 + 8328.691425 * t + 0.0001523 * t2).sin()
        - 179.0 * (2.543 + 15542.7543 * t).sin()
        - 160.0 * (0.1874 + 7214.0629 * t).sin();
    t += (w - l) / v;
    t
}
fn qi_high(w: f64) -> f64 {
    let mut t = sa_lon_t2(w) * 36525.0;
    t = t - dt_t(t) + THIRD;
    let v = ((t + 0.5) % 1.0) * DAY;
    if v < 1200.0 || v > DAY - 1200.0 {
        t = sa_lon_t(w) * 36525.0 - dt_t(t) + THIRD;
    }
    t
}
fn shuo_high(w: f64) -> f64 {
    let mut t = msa_lon_t2(w) * 36525.0;
    t = t - dt_t(t) + THIRD;
    let v = ((t + 0.5) % 1.0) * DAY;
    if v < 1800.0 || v > DAY - 1800.0 {
        t = msa_lon_t(w) * 36525.0 - dt_t(t) + THIRD;
    }
    t
}
fn qi_low(w: f64) -> f64 {
    let v = 628.3319653318;
    let mut t = (w - 4.895062166) / v;
    t -= (53.0 * t * t
        + 334116.0 * (4.67 + 628.307585 * t).cos()
        + 2061.0 * (2.678 + 628.3076 * t).cos() * t)
        / v
        / 10000000.0;
    let n = 48950621.66
        + 6283319653.318 * t
        + 53.0 * t * t
        + 334166.0 * (4.669257 + 628.307585 * t).cos()
        + 3489.0 * (4.6261 + 1256.61517 * t).cos()
        + 2060.6 * (2.67823 + 628.307585 * t).cos() * t
        - 994.0
        - 834.0 * (2.1824 - 33.75705 * t).sin();
    t -= (n / 10000000.0 - w) / 628.332 + (32.0 * (t + 1.8) * (t + 1.8) - 20.0) / DAY / 36525.0;
    t * 36525.0 + THIRD
}
fn shuo_low(w: f64) -> f64 {
    let v = 7771.37714500204;
    let mut t = (w + 1.08472) / v;
    t -= (-0.0000331 * t * t
        + 0.10976 * (0.785 + 8328.6914 * t).cos()
        + 0.02224 * (0.187 + 7214.0629 * t).cos()
        - 0.03342 * (4.669 + 628.3076 * t).cos())
        / v
        + (32.0 * (t + 1.8) * (t + 1.8) - 20.0) / DAY / 36525.0;
    t * 36525.0 + THIRD
}

pub(super) fn calc_shuo(jd: f64) -> f64 {
    let a = &tables().shuo_kb;
    let jd = jd + J2000;
    let pc = 14.0;
    let f1 = a[0] - pc;
    let f2 = a[a.len() - 1] - pc;
    let f3 = 2436935.0;
    if jd < f1 || jd >= f3 {
        return (shuo_high(((jd + pc - 2451551.0) / 29.5306).floor() * PI * 2.0) + 0.5).floor();
    }
    if jd < f2 {
        let mut i = 0;
        while i + 2 < a.len() && jd + pc >= a[i + 2] {
            i += 2;
        }
        let mut d = (a[i] + a[i + 1] * ((jd + pc - a[i]) / a[i + 1]).floor() + 0.5).floor();
        if d == 1683460.0 {
            d += 1.0;
        }
        return d - J2000;
    }
    let mut d = (shuo_low(((jd + pc - 2451551.0) / 29.5306).floor() * PI * 2.0) + 0.5).floor();
    let from = ((jd - f2) / 29.5306).floor() as usize;
    match tables().sb.as_bytes().get(from) {
        Some(b'1') => d += 1.0,
        Some(b'2') => d -= 1.0,
        _ => {}
    }
    d
}
pub(super) fn calc_qi(jd: f64) -> f64 {
    let a = &tables().qi_kb;
    let jd = jd + J2000;
    let pc = 7.0;
    let f1 = a[0] - pc;
    let f2 = a[a.len() - 1] - pc;
    let f3 = 2436935.0;
    if jd < f1 || jd >= f3 {
        return (qi_high(((jd + pc - 2451259.0) / 365.2422 * 24.0).floor() * PI / 12.0) + 0.5)
            .floor();
    }
    if jd < f2 {
        let mut i = 0;
        while i + 2 < a.len() && jd + pc >= a[i + 2] {
            i += 2;
        }
        let mut d = (a[i] + a[i + 1] * ((jd + pc - a[i]) / a[i + 1]).floor() + 0.5).floor();
        if d == 1683460.0 {
            d += 1.0;
        }
        return d - J2000;
    }
    let mut d =
        (qi_low(((jd + pc - 2451259.0) / 365.2422 * 24.0).floor() * PI / 12.0) + 0.5).floor();
    let from = ((jd - f2) / 365.2422 * 24.0).floor() as usize;
    match tables().qb.as_bytes().get(from) {
        Some(b'1') => d += 1.0,
        Some(b'2') => d -= 1.0,
        _ => {}
    }
    d
}
fn qi_accurate(w: f64) -> f64 {
    let t = sa_lon_t(w) * 36525.0;
    t - dt_t(t) + THIRD
}
pub(super) fn qi_accurate2(jd: f64) -> f64 {
    let d = PI / 12.0;
    let w = ((jd + 293.0) / 365.2422 * 24.0).floor() * d;
    let a = qi_accurate(w);
    if a - jd > 5.0 {
        return qi_accurate(w - d);
    }
    if a - jd < -5.0 {
        return qi_accurate(w + d);
    }
    a
}

/// 与 `calc_shuo` **同一算法/同一分支结构**，但**不做 `(…).floor()`**：返回合朔瞬时（J2000 相对日）。
///
/// provenance（为什么需要它）：
/// - 金标 `calendar` 用例 b01 的 `prevDays/3` 需要 `moonJdn = 2447888.63863753`、`moonTime = "11:19:38"`
///   （旧核心 `/calendar/month` → `NongliHelper.getNongLiSeries` 的月表 `jdn/time`）；
/// - 本地 Swiss 日月合朔求根给的是 `2447888.638603949`（差 ≈2.9 s，属另一套朔望理论），
///   而旧核心月表来自**寿星天文历**（`calc_shuo` 家族），故必须用同一理论、只去掉取整；
/// - `calc_shuo` 的三段结构（超出表段→`shuo_high`；表段→快表整天；表后→`shuo_low`+改正）保持不变，
///   表段改用同一 θ 的 `shuo_low` 精确式（快表只存整天，取不到瞬时）。
/// 既有 `calc_shuo` 的行为**未改动**。
#[allow(dead_code)]
pub fn calc_shuo_precise(jd: f64) -> f64 {
    let a = &tables().shuo_kb;
    let jd = jd + J2000;
    let pc = 14.0;
    let f1 = a[0] - pc;
    let f2 = a[a.len() - 1] - pc;
    let f3 = 2436935.0;
    if jd < f1 || jd >= f3 {
        let theta = ((jd + pc - 2451551.0) / 29.5306).floor() * PI * 2.0;
        return shuo_high(theta) + 0.5;
    }
    if jd < f2 {
        let theta = ((jd + pc - 2451551.0) / 29.5306).floor() * PI * 2.0;
        return shuo_low(theta) + 0.5;
    }
    let theta = ((jd + pc - 2451551.0) / 29.5306).floor() * PI * 2.0;
    let mut d = shuo_low(theta) + 0.5;
    let from = ((jd - f2) / 29.5306).floor() as usize;
    match tables().sb.as_bytes().get(from) {
        Some(b'1') => d += 1.0,
        Some(b'2') => d -= 1.0,
        _ => {}
    }
    d
}
// ── astropy 月表朔序列：逐行移植 Python `NongLi.compute` + `approach` ───────────────
//
// 参考源码：`.runtime/core/<hash>/project/astropy/astrostudy/jieqi/NongLi.py`
//   `approach`  :79-94（FAST 分支，Swiss calc_ut + 牛顿迭代，`+1/7200` 常量偏置，停机阈值
//                 `|delta| > 0.0003` 度 —— 该阈值 ≈2.1 秒天，故参考返回的是「最后一跳的过冲值」，
//                 **不是真实根**；这是金标 `moonJdn` 与理论合朔差 0.2~1.9 秒的根因）。
//   `compute`   :239-276（种子链：`Datetime((year-1)/12/21 00:00, zone)` → `fromJD(jd-30)` 的当地日期；
//                 之后每步 `fromJD(prev.jd + 29)` 的当地日期；共 16 个朔）。
// flatlib 相关口径（`flatlib-ctrad2/flatlib/datetime.py`）：
//   `jd  = date.jdn + time.value/24 - utcoffset.value/24 - 0.5`（:223）
//   `fromJD(jd, off)`: `localJD = jd + off/24`; `date = Date(round(localJD))`;
//                      `time = Time((localJD + 0.5 - date.jdn) * 24)`（:228-235，`round` 为银行家舍入）
//   `Time.__init__` 走 `angle.toFloat(float)` = 原样返回（无取整）。
// 取舍：本仓 `calc_shuo`（寿星快表）只给整天；`calc_shuo_precise` 的 `shuo_high/low` 返回 J2000 相对量
// 且与旧核心差 ~20 h。旧核心月表由 astropy Python 服务生成（`NongliHelper.java:344` →
// `AstroHelper.getNongliMonth`），故朔瞬时必须用同一 Python 式子。既有函数一律未改。

#[allow(dead_code)]
const SHUO_ZONE_HOURS: f64 = 8.0;

/// Python 3 `round()`：银行家舍入（.5 取偶）。
fn py_round(value: f64) -> f64 {
    let floor = value.floor();
    let diff = value - floor;
    if diff > 0.5 {
        floor + 1.0
    } else if diff < 0.5 {
        floor
    } else if (floor as i64) % 2 == 0 {
        floor
    } else {
        floor + 1.0
    }
}

/// `flatlib.datetime.dateJDN`（Gregorian/Julian 分界 1582-10-15）：公历日期 → JDN（正午制）。
fn jdn_from_ymd(year: i64, month: i64, day: i64) -> i64 {
    let a = (14 - month) / 12;
    let mut y = year + 4800 - a;
    if year < 0 {
        y += 1;
    }
    let m = month + 12 * a - 3;
    let julian = year < 1582 || (year == 1582 && month < 10) || (year == 1582 && month == 10 && day < 15);
    if julian {
        day + (153 * m + 2) / 5 + 365 * y + y / 4 - 32083
    } else {
        day + (153 * m + 2) / 5 + 365 * y + y / 4 - y / 100 + y / 400 - 32045
    }
}

/// `flatlib.datetime.jdnDate`：JDN → 公历日期。
fn ymd_from_jdn(jdn: i64) -> (i64, i64, i64) {
    let a = jdn + 32044;
    let b = (4 * a + 3) / 146097;
    let c = a - 146097 * b / 4;
    let d = (4 * c + 3) / 1461;
    let e = c - 1461 * d / 4;
    let m = (5 * e + 2) / 153;
    let day = e + 1 - (153 * m + 2) / 5;
    let month = m + 3 - 12 * (m / 10);
    let year = 100 * b + d - 4800 + m / 10;
    (year, month, day)
}

/// `Datetime(y/m/d 00:00, zone).jd`（加法次序照抄 Python，不做代数化简）。
fn jd_of_midnight(year: i64, month: i64, day: i64, zone_hours: f64) -> f64 {
    jdn_from_ymd(year, month, day) as f64 + 0.0 / 24.0 - zone_hours / 24.0 - 0.5
}

/// `Datetime.fromJD(jd, zone).jd`：往返一次（`round` 为银行家舍入）。
fn jd_roundtrip(jd: f64, zone_hours: f64) -> f64 {
    let local_jd = jd + zone_hours / 24.0;
    let date_jdn = py_round(local_jd);
    let time_value = (local_jd + 0.5 - date_jdn) * 24.0;
    date_jdn + time_value / 24.0 - zone_hours / 24.0 - 0.5
}

/// `fromJD(jd, zone)` 得到的当地日期（`Datetime.toCNString()` 的日期部分）。
fn local_ymd(jd: f64, zone_hours: f64) -> (i64, i64, i64) {
    ymd_from_jdn(py_round(jd + zone_hours / 24.0) as i64)
}

/// `NongLi.approach`（FAST 分支）：从「当地日期 00:00」种子求该月朔。
fn approach_new_moon(seed_jd: f64, zone_hours: f64) -> Result<f64, String> {
    use horosa_ephe::{EphemerisSession, SPEED, SWIEPH};
    // 星历口径：**SWIEPH（仓库 `web/src-tauri/resources/ephe` 的真 .se1）**，与其它 family 一致。
    //
    // 曾误判为「Moshier」的证据链（保留备查）：
    // - 旧金标 `moonJdn` 在 12 例里混了两种口径（1990/1984/1976/2000/2026 是 Moshier 值，
    //   1949/2008/2024 是真 .se1 值），两口径月球黄经差 2.7e-4°，朔瞬时差 1.5–2.4 秒；
    // - 两线程最小实验（同一进程）：调过 `swe.setPath` 的线程 sun_lon=276.2263890698877，
    //   未初始化的线程 sun_lon=276.226387937641 ⇒ 该 Windows Swiss 构建把星历路径存**线程局部**；
    //   `scripts/core-runner.py:104-107` 原文亦写明 "keeps file paths per thread … process-wide
    //   fast-path cache skips initialization in HTTP workers"。
    // - 把混口径**固化**下来的是旧核心的月表缓存 `.data/core-mongo/nongli.json`（Mongo 落盘 fallback）：
    //   清掉该缓存 + 重启栈后，同一请求全部返回真 .se1 值（1990 例 `2447888.63863753` →
    //   `2447888.63861556`），12 例口径统一。
    // ⇒ 金标已按「清缓存 + 固定 SWIEPH」重录（2026-10-19），本函数随之用 `SWIEPH`。
    let session = EphemerisSession::new(None)?;
    let distance = |a: f64, b: f64| -> f64 { (a - b + 180.0).rem_euclid(360.0) - 180.0 };
    let sample = |jd: f64| -> Result<(f64, f64), String> {
        let sun = session.planet(jd, 0, SWIEPH | SPEED)?;
        let moon = session.planet(jd, 1, SWIEPH | SPEED)?;
        Ok((distance(sun[0], moon[0]) + 1.0 / 7200.0, moon[3]))
    };
    let (mut delta, mut speed) = sample(seed_jd)?;
    let mut tm = jd_roundtrip(seed_jd + delta / speed, zone_hours);
    let mut guard = 0;
    while delta.abs() > 0.0003 {
        guard += 1;
        if guard > 60 {
            return Err("new moon approach did not converge".into());
        }
        let (next_delta, next_speed) = sample(tm)?;
        delta = next_delta;
        speed = next_speed;
        tm = jd_roundtrip(tm + delta / speed, zone_hours);
    }
    Ok(tm)
}

/// astropy 月表的 16 个朔瞬时（首个为冬至前那一个）。
pub fn new_moon_series(year: i32, zone_hours: f64) -> Vec<f64> {
    let mut out = Vec::with_capacity(16);
    // firstm = Datetime("{year-1}/12/21 00:00", zone)；再 fromJD(jd - 30) 取其当地日期
    let base = jd_of_midnight(year as i64 - 1, 12, 21, zone_hours);
    let (y, m, d) = local_ymd(jd_roundtrip(base - 30.0, zone_hours), zone_hours);
    let Ok(mut tm) = approach_new_moon(jd_of_midnight(y, m, d, zone_hours), zone_hours) else {
        return out;
    };
    out.push(tm);
    for _ in 0..15 {
        let (y, m, d) = local_ymd(jd_roundtrip(tm + 29.0, zone_hours), zone_hours);
        match approach_new_moon(jd_of_midnight(y, m, d, zone_hours), zone_hours) {
            Ok(next) => {
                tm = next;
                out.push(tm);
            }
            Err(_) => break,
        }
    }
    out
}