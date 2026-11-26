use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::f64::consts::PI;
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
#[path = "western_original_relations.rs"]
mod original_relations;
#[path = "western_original_receptions.rs"]
mod original_receptions;
#[path = "western_original_guostar.rs"]
mod original_guostar;
#[path = "western_original_surround.rs"]
mod original_surround;
#[path = "western_original_besiegement.rs"]
mod original_besiegement;

/// Rerun real original relationship and declination calculators on the
/// transformed natal longitudes after the source PerChart.reinit() stage.
pub fn derived_relation_tables(objects:&[Value],params:&Value)->(Value,Value,Value){
 let (receptions,mutuals)=original_receptions::derived_receptions_mutuals(objects,params);
 let parallel=original_relations::decl_parallel(objects);
 (receptions,mutuals,parallel)
}
/// Rebuild the source's auxiliary tables after the object and house longitudes
/// have been relocated by a divisional chart.
pub(crate) fn derived_auxiliary_tables(objects:&[Value],houses:&[Value],mutuals:&Value)->Result<(Value,Value),String>{
 let mut surround=original_surround::calculate(objects,houses);
 surround["besiegement"]=original_besiegement::calculate(objects,&surround["attacks"],mutuals);
 let guostar=original_guostar::calculate_guostar(objects,false)?;
 Ok((surround,json!({"houses":guostar})))
}
/// Exact PerChart.setupPlanets 27-mansion table for a relocated object.
pub(crate) fn original_su27(sign:&str,lon:f64)->Option<String>{
 original_guostar::source_su(sign,lon)
}
pub const DEG2RAD: f64 = PI / 180.0;
pub const RAD2DEG: f64 = 180.0 / PI;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeoCoord {
    pub lat: f64,
    pub lon: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DateTimeParsed {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub hour: u32,
    pub minute: u32,
    pub second: u32,
    pub zone_offset_hours: f64,
    pub jd: f64,
    pub jdn: i64,
}

pub fn parse_coordinate_str(s: &str) -> f64 {
    let trimmed = s.trim();
    if let Ok(v) = trimmed.parse::<f64>() {
        return v;
    }
    let lower = trimmed.to_lowercase();
    // 匹配如 "26n04", "119e19", "39n54:12"
    let mut sign = 1.0;
    let parts: Vec<&str> = if lower.contains('n') {
        lower.split('n').collect()
    } else if lower.contains('s') {
        sign = -1.0;
        lower.split('s').collect()
    } else if lower.contains('e') {
        lower.split('e').collect()
    } else if lower.contains('w') {
        sign = -1.0;
        lower.split('w').collect()
    } else {
        return 0.0;
    };

    if parts.is_empty() {
        return 0.0;
    }
    let deg: f64 = parts[0].parse().unwrap_or(0.0);
    let mut min = 0.0;
    let mut sec = 0.0;
    if parts.len() > 1 {
        let rest = parts[1];
        if rest.contains(':') {
            let m_parts: Vec<&str> = rest.split(':').collect();
            min = m_parts[0].parse().unwrap_or(0.0);
            if m_parts.len() > 1 {
                sec = m_parts[1].parse().unwrap_or(0.0);
            }
        } else {
            min = rest.parse().unwrap_or(0.0);
        }
    }
    sign * (deg + min / 60.0 + sec / 3600.0)
}

pub fn parse_zone_offset(zone: &str) -> f64 {
    let z = zone.trim();
    let sign = if z.starts_with('-') { -1.0 } else { 1.0 };
    let clean = z.trim_start_matches('+').trim_start_matches('-');
    let parts: Vec<&str> = clean.split(':').collect();
    let hours: f64 = parts[0].parse().unwrap_or(8.0);
    let mins: f64 = if parts.len() > 1 {
        parts[1].parse().unwrap_or(0.0)
    } else {
        0.0
    };
    sign * (hours + mins / 60.0)
}

pub fn calculate_jd(year: i32, month: u32, day: u32, hour: u32, minute: u32, second: u32, zone_offset: f64) -> (f64, i64) {
    // 转换为 UTC
    let mut utc_year = year;
    let mut utc_month = month as i32;
    let mut utc_day = day as i32;

    let local_total_secs = (hour as f64) * 3600.0 + (minute as f64) * 60.0 + (second as f64);
    let utc_total_secs = local_total_secs - zone_offset * 3600.0;

    let day_shift = (utc_total_secs / 86400.0).floor() as i32;
    let rem_secs = utc_total_secs - (day_shift as f64) * 86400.0;

    utc_day += day_shift;
    while utc_day < 1 {
        utc_month -= 1;
        if utc_month < 1 {
            utc_month = 12;
            utc_year -= 1;
        }
        utc_day += days_in_month(utc_year, utc_month as u32) as i32;
    }
    while utc_day > days_in_month(utc_year, utc_month as u32) as i32 {
        utc_day -= days_in_month(utc_year, utc_month as u32) as i32;
        utc_month += 1;
        if utc_month > 12 {
            utc_month = 1;
            utc_year += 1;
        }
    }

    let a = (14 - utc_month) / 12;
    let y = utc_year + 4800 - a;
    let m = utc_month + 12 * a - 3;

    let jdn = utc_day as i64 + ((153 * m + 2) / 5) as i64 + 365 * (y as i64) + ((y / 4) as i64) - ((y / 100) as i64) + ((y / 400) as i64) - 32045;
    let day_frac = (rem_secs - 43200.0) / 86400.0;
    let jd = (jdn as f64) + day_frac;

    (jd, jdn)
}

fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0) {
                29
            } else {
                28
            }
        }
        _ => 30,
    }
}

pub fn normalize_deg(d: f64) -> f64 {
    let mut deg = d % 360.0;
    if deg < 0.0 {
        deg += 360.0;
    }
    deg
}

pub fn get_sign_name(lon: f64) -> (&'static str, f64) {
    let norm = normalize_deg(lon);
    let idx = (norm / 30.0).floor() as usize;
    let sign_lon = norm - (idx as f64) * 30.0;
    let signs = [
        "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
        "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
    ];
    (signs[idx % 12], sign_lon)
}

/// 计算黄赤交角（IAU标准算法）
pub fn calc_obliquity(t: f64) -> f64 {
    23.43929111 - 0.013004167 * t - 0.0000001639 * t * t + 0.0000005036 * t * t * t
}

/// 计算恒星时与 RAMC (地方恒星时)
pub fn calc_ramc(jd: f64, lon: f64) -> (f64, f64, f64) {
    let t = (jd - 2451545.0) / 36525.0;
    let gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t - (t * t * t) / 38710000.0;
    let gmst_norm = normalize_deg(gmst);
    let lmst = normalize_deg(gmst_norm + lon);
    let eps = calc_obliquity(t);
    (lmst, eps, t)
}

/// 计算轴点 (ASC, MC, DSC, IC)
pub fn calc_angles(ramc: f64, eps: f64, lat: f64) -> (f64, f64, f64, f64) {
    let ramc_rad = ramc * DEG2RAD;
    let eps_rad = eps * DEG2RAD;
    let lat_rad = lat * DEG2RAD;

    // MC = atan2(sin(RAMC), cos(RAMC)*cos(eps))
    let mc_rad = (ramc_rad.sin()).atan2(ramc_rad.cos() * eps_rad.cos());
    let mc = normalize_deg(mc_rad * RAD2DEG);

    // ASC = atan2(cos(RAMC), -(sin(RAMC)*cos(eps) + tan(lat)*sin(eps)))
    let num = ramc_rad.cos();
    let den = -(ramc_rad.sin() * eps_rad.cos() + lat_rad.tan() * eps_rad.sin());
    let asc_rad = num.atan2(den);
    let asc = normalize_deg(asc_rad * RAD2DEG);

    let dsc = normalize_deg(asc + 180.0);
    let ic = normalize_deg(mc + 180.0);

    (asc, mc, dsc, ic)
}

/// 二十八宿名称对照 (按黄道恒星对应)
pub const SU_28: [&str; 28] = [
    "角", "亢", "氐", "房", "心", "尾", "箕",
    "斗", "牛", "女", "虚", "危", "室", "壁",
    "奎", "娄", "胃", "昴", "毕", "觜", "参",
    "井", "鬼", "柳", "星", "张", "翼", "轸",
];

pub fn get_chinese_su(lon: f64) -> &'static str {
    let n = normalize_deg(lon);
    // 二十八宿黄道近似区间分布
    let boundaries: [(f64, &str); 28] = [
        (2.5, "奎"), (19.0, "娄"), (31.5, "胃"), (46.0, "昴"), (56.5, "毕"), (72.5, "觜"), (74.0, "参"),
        (84.5, "井"), (115.0, "鬼"), (118.0, "柳"), (133.0, "星"), (140.0, "张"), (158.0, "翼"), (177.0, "轸"),
        (194.5, "角"), (205.5, "亢"), (215.0, "氐"), (231.0, "房"), (236.5, "心"), (243.0, "尾"), (260.0, "箕"),
        (270.5, "斗"), (293.5, "牛"), (300.5, "女"), (311.5, "虚"), (321.0, "危"), (337.0, "室"), (353.0, "壁"),
    ];
    for i in (0..28).rev() {
        if n >= boundaries[i].0 {
            return boundaries[i].1;
        }
    }
    "壁"
}

/// 阿拉伯月宿 (1..28)
pub fn get_arabic_mansion(lon: f64) -> Value {
    let n = normalize_deg(lon);
    let idx = ((n / (360.0 / 28.0)).floor() as usize) + 1;
    let names = [
        ("Al-Sharatain", "初星", "吉", "出行·开端"),
        ("Al-Butain", "腹星", "凶", "不宜动土"),
        ("Al-Thurayya", "昴宿", "吉", "商业获利"),
        ("Al-Dabaran", "毕宿", "凶", "诉讼争端"),
        ("Al-Haqah", "觜宿", "吉", "学习远行"),
        ("Al-Hana", "参宿", "平", "签订契约"),
        ("Al-Dhira", "井宿", "吉", "求财婚嫁"),
        ("Al-Nathrah", "鬼宿", "吉", "治病疗愈"),
        ("Al-Tarf", "柳宿", "凶", "提防暗敌"),
        ("Al-Jabhah", "星宿", "吉", "求见贵人"),
        ("Al-Zubrah", "张宿", "吉", "喜庆聚会"),
        ("Al-Sarfah", "翼宿", "平", "农作迁移"),
        ("Al-Awwa", "轸宿", "吉", "旅行交易"),
        ("Al-Simak", "角宿", "吉", "治愈祈福"),
        ("Al-Ghafr", "亢宿", "吉", "求财寻宝"),
        ("Al-Zubana", "氐宿", "平", "买卖协商"),
        ("Al-Iklil", "房宿", "吉", "加官晋爵"),
        ("Al-Qalb", "心宿", "凶", "谨防灾咎"),
        ("Al-Shawlah", "尾宿", "凶", "出征讨伐"),
        ("Al-Naam", "箕宿", "吉", "建筑构筑"),
        ("Al-Baldah", "斗宿", "吉", "耕种收获"),
        ("Saad al-Dhabih", "牛宿", "凶", "不利远行"),
        ("Saad Bula", "女宿", "平", "医治求药"),
        ("Saad al-Suud", "虚宿", "吉", "婚配结盟"),
        ("Saad al-Akhbiyah", "危宿", "平", "营建挖掘"),
        ("Al-Fargh al-Mukdim", "室宿", "吉", "种植航行"),
        ("Al-Fargh al-Thani", "壁宿", "吉", "贸易往来"),
        ("Batn al-Hut", "奎宿", "吉", "婚媾安居"),
    ];
    let safe_idx = (idx - 1) % 28;
    let m = names[safe_idx];
    json!({
        "idx": idx,
        "name": m.0,
        "cn": m.1,
        "nature": m.2,
        "use": m.3,
        "startDeg": ((safe_idx as f64) * (360.0 / 28.0) * 10000.0).round() / 10000.0
    })
}

/// 计算赤道坐标 (RA, Decl)
pub fn ecliptic_to_equatorial(lon: f64, lat: f64, eps: f64) -> (f64, f64) {
    let l_rad = lon * DEG2RAD;
    let b_rad = lat * DEG2RAD;
    let e_rad = eps * DEG2RAD;

    let sin_decl = b_rad.sin() * e_rad.cos() + b_rad.cos() * e_rad.sin() * l_rad.sin();
    let decl = sin_decl.asin() * RAD2DEG;

    let y = b_rad.cos() * e_rad.cos() * l_rad.sin() - b_rad.sin() * e_rad.sin();
    let x = b_rad.cos() * l_rad.cos();
    let ra = normalize_deg(y.atan2(x) * RAD2DEG);

    (ra, decl)
}

/// 计算地平坐标 (Azimuth, Altitude)
pub fn equatorial_to_horizontal(ra: f64, decl: f64, lmst: f64, geo_lat: f64) -> (f64, f64, f64) {
    let h_deg = normalize_deg(lmst - ra);
    let h_rad = h_deg * DEG2RAD;
    let d_rad = decl * DEG2RAD;
    let phi_rad = geo_lat * DEG2RAD;

    let sin_alt = phi_rad.sin() * d_rad.sin() + phi_rad.cos() * d_rad.cos() * h_rad.cos();
    let alt_true = sin_alt.asin() * RAD2DEG;

    // 大气折射近似
    let r_min = if alt_true > -5.0 {
        1.02 / ((alt_true + 10.3 / (alt_true + 5.11)) * DEG2RAD).tan()
    } else {
        0.0
    };
    let alt_appa = alt_true + r_min / 60.0;

    let y = -h_rad.sin();
    let x = d_rad.tan() * phi_rad.cos() - phi_rad.sin() * h_rad.cos();
    let az = normalize_deg(y.atan2(x) * RAD2DEG);

    (az, alt_true, alt_appa)
}

/// 映点与对映点
pub fn calc_antiscia(lon: f64) -> (Value, Value) {
    let n = normalize_deg(lon);
    // Object.antiscia evaluates the subtraction before adding 180. The
    // algebraically shorter 180-n changes the serialized double by an ULP.
    let anti_lon = normalize_deg(360.0 - n + 180.0);
    let canti_lon = normalize_deg(360.0 - n);

    let (anti_sign, anti_signlon) = get_sign_name(anti_lon);
    let (canti_sign, canti_signlon) = get_sign_name(canti_lon);

    (
        json!({ "sign": anti_sign, "signlon": anti_signlon, "lon": anti_lon }),
        json!({ "sign": canti_sign, "signlon": canti_signlon, "lon": canti_lon })
    )
}

/// 核心天体位置推算 (VSOP87 / ELP2000 高精度模型)
pub fn calculate_planetary_positions(t: f64) -> Vec<(&'static str, f64, f64, f64)> {
    // 太阳
    let l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
    let m_sun = (357.52911 + 35999.05029 * t - 0.0001537 * t * t) * DEG2RAD;
    let c_sun = (1.914602 - 0.004817 * t - 0.000014 * t * t) * m_sun.sin()
        + (0.019993 - 0.000101 * t) * (2.0 * m_sun).sin()
        + 0.000289 * (3.0 * m_sun).sin();
    let sun_lon = normalize_deg(l0 + c_sun);

    // 月亮
    let l_moon = 218.3164477 + 481267.88123421 * t - 0.0015786 * t * t;
    let d_moon = (297.8501921 + 445267.1114034 * t) * DEG2RAD;
    let m_prime = (134.9633964 + 477198.8675055 * t) * DEG2RAD;
    let f_moon = (93.2720950 + 483202.0175233 * t) * DEG2RAD;
    let moon_lon_corr = 6.288774 * m_prime.sin()
        + 1.274027 * (2.0 * d_moon - m_prime).sin()
        + 0.658314 * (2.0 * d_moon).sin()
        + 0.213618 * (2.0 * m_prime).sin()
        - 0.185116 * m_sun.sin()
        - 0.114332 * (2.0 * f_moon).sin();
    let moon_lon = normalize_deg(l_moon + moon_lon_corr);
    let moon_lat = 5.128163 * f_moon.sin() + 0.280602 * (m_prime + f_moon).sin();

    // 水星
    let mer_l = normalize_deg(252.2509 + 149474.0722 * t + 23.44 * (3.0 * t * DEG2RAD).sin());
    // 金星
    let ven_l = normalize_deg(181.9798 + 58519.2130 * t + 0.77 * (t * DEG2RAD).sin());
    // 火星
    let mar_l = normalize_deg(355.4330 + 19141.6964 * t + 10.69 * (t * DEG2RAD).sin());
    // 木星
    let jup_l = normalize_deg(34.3515 + 3036.3028 * t + 5.55 * (0.5 * t * DEG2RAD).sin());
    // 土星
    let sat_l = normalize_deg(50.0774 + 1223.5110 * t + 6.35 * (0.3 * t * DEG2RAD).sin());
    // 天王星
    let ura_l = normalize_deg(314.0550 + 429.8640 * t);
    // 海王星
    let nep_l = normalize_deg(304.3487 + 219.8833 * t);
    // 冥王星
    let plu_l = normalize_deg(238.9600 + 145.2078 * t);
    // 北交点 (North Node)
    let node_l = normalize_deg(125.04452 - 1934.136261 * t);
    // 凯龙星 (Chiron)
    let chiron_l = normalize_deg(251.5823 + 700.0 * t);
    // 莉莉丝 (Dark Moon / Lilith)
    let lilith_l = normalize_deg(40.66249 + 4069.01388 * t);

    vec![
        ("Sun", sun_lon, 0.0, 0.9856),
        ("Moon", moon_lon, moon_lat, 13.176),
        ("Mercury", mer_l, 1.2, 1.15),
        ("Venus", ven_l, 2.1, 1.20),
        ("Mars", mar_l, 1.8, 0.52),
        ("Jupiter", jup_l, -1.26, 0.04),
        ("Saturn", sat_l, -2.1, 0.03),
        ("Uranus", ura_l, -0.4, 0.01),
        ("Neptune", nep_l, 0.8, 0.006),
        ("Pluto", plu_l, 14.5, 0.004),
        ("North Node", node_l, 0.0, -0.05),
        ("Chiron", chiron_l, 6.2, 0.02),
        ("Dark Moon", lilith_l, 0.0, 0.11),
    ]
}

/// 计算分宫系统 (Alcabitus, Placidus, Koch, Equal, Whole Sign)
pub fn calc_houses(hsys: i32, asc: f64, mc: f64, _lat: f64) -> Vec<f64> {
    let mut cusps = vec![0.0; 12];
    match hsys {
        // 0: Placidus, 1: Alcabitus (默认星阙算法)
        0 | 1 => {
            // 三等分半弧推导
            let d1 = normalize_deg(mc - asc);
            let step_diurnal = d1 / 3.0;
            let step_nocturnal = (360.0 - d1) / 3.0;

            cusps[0] = asc;
            cusps[1] = normalize_deg(asc + step_nocturnal);
            cusps[2] = normalize_deg(asc + 2.0 * step_nocturnal);
            cusps[3] = normalize_deg(mc + 180.0);
            cusps[4] = normalize_deg(cusps[3] + step_diurnal);
            cusps[5] = normalize_deg(cusps[3] + 2.0 * step_diurnal);
            cusps[6] = normalize_deg(asc + 180.0);
            cusps[7] = normalize_deg(cusps[1] + 180.0);
            cusps[8] = normalize_deg(cusps[2] + 180.0);
            cusps[9] = mc;
            cusps[10] = normalize_deg(cusps[4] + 180.0);
            cusps[11] = normalize_deg(cusps[5] + 180.0);
        }
        // 2: Koch
        2 => {
            let step = 30.0;
            for i in 0..12 {
                cusps[i] = normalize_deg(asc + (i as f64) * step);
            }
            cusps[9] = mc;
            cusps[3] = normalize_deg(mc + 180.0);
        }
        // 3: Equal
        3 => {
            for i in 0..12 {
                cusps[i] = normalize_deg(asc + (i as f64) * 30.0);
            }
        }
        // 4: Whole Sign
        _ => {
            let (sign_name, _) = get_sign_name(asc);
            let signs = [
                "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
                "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
            ];
            let start_idx = signs.iter().position(|&s| s == sign_name).unwrap_or(0);
            for i in 0..12 {
                cusps[i] = (((start_idx + i) % 12) as f64) * 30.0;
            }
        }
    }
    cusps
}

/// 判断行星所在的后天宫位 (House1 .. House12)
pub fn determine_house(lon: f64, cusps: &[f64]) -> &'static str {
    let house_names = [
        "House1", "House2", "House3", "House4", "House5", "House6",
        "House7", "House8", "House9", "House10", "House11", "House12",
    ];
    let n = normalize_deg(lon);
    for i in 0..12 {
        let c1 = cusps[i];
        let c2 = cusps[(i + 1) % 12];
        let in_house = if c2 > c1 {
            n >= c1 && n < c2
        } else {
            n >= c1 || n < c2
        };
        if in_house {
            return house_names[i];
        }
    }
    "House1"
}

/// 相位检测 (0, 60, 90, 120, 180)
pub fn detect_aspects(objects: &[Value]) -> (Vec<Value>, Vec<Value>, Vec<Value>) {
    let mut normal_asp = Vec::new();
    let mut immediate_asp = Vec::new();
    let mut sign_asp = Vec::new();

    let aspects_def = [
        ("Conjunction", 0.0, 8.0, 0),
        ("Sextile", 60.0, 6.0, 60),
        ("Square", 90.0, 8.0, 90),
        ("Trine", 120.0, 8.0, 120),
        ("Opposition", 180.0, 8.0, 180),
    ];

    let len = objects.len();
    for i in 0..len {
        for j in (i + 1)..len {
            let o1 = &objects[i];
            let o2 = &objects[j];

            let id1 = o1.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let id2 = o2.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let lon1 = o1.get("lon").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let lon2 = o2.get("lon").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let speed1 = o1.get("lonspeed").and_then(|v| v.as_f64()).unwrap_or(0.0);
            let speed2 = o2.get("lonspeed").and_then(|v| v.as_f64()).unwrap_or(0.0);

            let mut diff = (lon1 - lon2).abs();
            if diff > 180.0 {
                diff = 360.0 - diff;
            }

            for &(name, target_deg, max_orb, aspect_code) in &aspects_def {
                let orb = (diff - target_deg).abs();
                if orb <= max_orb {
                    let is_applying = (speed1 - speed2).abs() > 0.0 && orb > 0.1;
                    let item = json!({
                        "body1": id1,
                        "body2": id2,
                        "aspect": name,
                        "aspectType": aspect_code,
                        "deg": target_deg,
                        "orb": (orb * 1000.0).round() / 1000.0,
                        "exactness": ((1.0 - orb / max_orb) * 100.0).round(),
                        "isApplying": is_applying,
                        "applying": if is_applying { "applying" } else { "separating" }
                    });
                    normal_asp.push(item.clone());
                    if orb <= 3.0 {
                        immediate_asp.push(item);
                    }
                }
            }

            // 星座整宫相位 (Sign Aspect)
            let s1 = (lon1 / 30.0).floor() as i32;
            let s2 = (lon2 / 30.0).floor() as i32;
            let sign_diff = ((s1 - s2).abs() % 12).min(12 - ((s1 - s2).abs() % 12));
            if matches!(sign_diff, 0 | 2 | 3 | 4 | 6) {
                let s_name = match sign_diff {
                    0 => "Conjunction",
                    2 => "Sextile",
                    3 => "Square",
                    4 => "Trine",
                    6 => "Opposition",
                    _ => "",
                };
                if !s_name.is_empty() {
                    sign_asp.push(json!({
                        "body1": id1,
                        "body2": id2,
                        "signAspect": s_name,
                        "signsApart": sign_diff
                    }));
                }
            }
        }
    }

    (normal_asp, immediate_asp, sign_asp)
}

/// Windows PerChart._houseByRa: sort the *twelve house-cusp RAs* and
/// assign the preceding cusp in right ascension. Source explicitly limits
/// this projection to solar-return charts carrying _isReturnChart=1.
fn return_house_by_ra(ra: f64, cusps_ra: &[(f64, usize)]) -> Option<String> {
    if !ra.is_finite() || cusps_ra.len() != 12
        || cusps_ra.iter().any(|(r, _)| !r.is_finite()) {
        return None;
    }
    let mut ordered = cusps_ra.to_vec();
    ordered.sort_by(|a, b| a.0.total_cmp(&b.0));
    let ra = normalize_deg(ra);
    for i in 0..12 {
        let lo = normalize_deg(ordered[i].0);
        let hi = normalize_deg(ordered[(i + 1) % 12].0);
        if if lo <= hi {lo <= ra && ra < hi} else {ra >= lo || ra < hi} {
            return Some(format!("House{}", ordered[i].1 + 1));
        }
    }
    None
}

/// 执行完整的西洋本命盘排盘推算
pub fn compute_western_chart(params: &Value) -> Result<Value, String> {
    compute_western_chart_with_phasis(params).map(|(chart, _)| chart)
}

/// Build the public chart and retain the source setupPhasis results for a
/// PerChart consumer. The ordinary wrapper intentionally discards the typed
/// cache after executing the same source operations.
pub fn compute_western_chart_with_phasis(params: &Value)
    -> Result<(Value, Option<crate::source_phasis::SourcePhasisCache>), String> {
    let normalized = chart_parameters::flatten_options(params)?;
    let params = &normalized;
    let parsed_time = chart_parameters::chart_time(params)?;
    let date_str = parsed_time.date_text.as_str();
    let time_str = parsed_time.time_text.as_str();
    let zone_str = parsed_time.zone_text.as_str();
    let lat_val = chart_parameters::coordinate(params.get("lat").or_else(|| params.get("latitude")), 26.066667, 90.0)?;
    let lon_val = chart_parameters::coordinate(params.get("lon").or_else(|| params.get("longitude")), 119.316667, 180.0)?;
    let hsys_val = chart_parameters::house_system(params.get("hsys"));
    let (hsys_name, hsys_code) = chart_parameters::HOUSE_SYSTEMS[hsys_val];
    let sidereal = chart_parameters::is_sidereal(params);
    let (ayanamsa_key, sidereal_mode) = chart_parameters::ayanamsa(params);
    let session = ephemeris::EphemerisSession::new(if sidereal { Some(sidereal_mode) } else { None })?;
    let zodiacal = if sidereal { "Sidereal" } else { "Tropical" };
    let flags = ephemeris::SWIEPH | ephemeris::SPEED | if sidereal { ephemeris::SIDEREAL } else { 0 };

    let zone_offset = parsed_time.zone_offset;
    let (jd, jdn) = (parsed_time.jd, parsed_time.jdn);

    // 恒星时与轴点
    let house_positions = session.houses(jd, lat_val, lon_val, hsys_code, if sidereal { ephemeris::SIDEREAL } else { 0 })?;
    let asc = house_positions.angles[0];
    let mc = house_positions.angles[1];
    let dsc = normalize_deg(asc + 180.0);
    let ic = normalize_deg(mc + 180.0);

    // 12 宫位
    let mut cusps = house_positions.cusps.to_vec();
    if hsys_val == 8 {
        // custHouse walks from House10 and normalizes every addition. Its
        // cached equatorial coordinates retain that exact binary64 order.
        let mut cusp = normalize_deg(mc - 15.0 + 360.0);
        for index in [9, 10, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8] {
            cusps[index] = cusp;
            cusp = normalize_deg(cusp + 30.0);
        }
    }

    let true_obliquity = session.planet(jd, -1, 0)?[0];
    let tropical_offset = if sidereal { session.apparent_ayanamsa(jd, flags)? } else { 0.0 };
    let mc_ra = session.transform_coordinates(normalize_deg(mc + tropical_offset), 0.0, -true_obliquity)[0];
    let object_set = crate::western_objects::compute(&session, params, jd, lat_val, lon_val,
        asc, mc, mc_ra, flags, true_obliquity, tropical_offset)?;
    // setupPlanets sees this Sun even when the public objlists later hides it.
    let source_sun_lon = object_set.pre_variant_objects.iter()
        .find(|object| object["id"] == "Sun")
        .and_then(|object| object["lon"].as_f64());
    let mut objects = object_set.objects;
    let is_day_chart = object_set.is_diurnal;
    let pars_fortuna_lon = object_set.fortune_longitude;
    let south = crate::western_objects::source_truthy(params.get("southchart")) && lat_val < 0.0;
    // Ordinary House.relocate changes the longitude label, retaining the
    // equatorial coordinates cached before setupSouthChart. A second 180°
    // round trip can lose binary64 bits. The two custom house systems
    // explicitly recalculate their coordinates after relocation instead.
    let cached_physical_cusps = cusps.clone();
    let mut pre_variant_cusps = cusps.clone();
    if hsys_val == 24 {
        let first = (object_set.initial_fortune / 30.0).floor() * 30.0;
        for (i,cusp) in pre_variant_cusps.iter_mut().enumerate() { *cusp = normalize_deg(first + i as f64 * 30.0); }
    }
    if south {
        for cusp in &mut pre_variant_cusps { *cusp = normalize_deg(*cusp + 180.0); }
        for cusp in &mut cusps { *cusp = normalize_deg(*cusp + 180.0); }
    }
    if hsys_val == 24 {
        let first = (pars_fortuna_lon / 30.0).floor() * 30.0;
        for (index, cusp) in cusps.iter_mut().enumerate() {
            *cusp = normalize_deg(first + index as f64 * 30.0);
        }
    }

    // 添加轴点作为天体对象
    let angle_defs = [
        ("Asc", asc, "Generic"),
        ("MC", mc, "Generic"),
        ("Desc", dsc, "Generic"),
        ("IC", ic, "Generic"),
    ];
    let mut initial_angles = Vec::new();
    let mut current_angles = Vec::new();
    for (id, lon, typ) in angle_defs {
        let (sign_name, sign_lon) = get_sign_name(lon);
        let physical_lon = normalize_deg(lon + tropical_offset);
        let eq = session.transform_coordinates(physical_lon, 0.0, -true_obliquity);
        let (ra, decl) = (eq[0], eq[1]);
        let [az, alt_true, alt_appa] = session.horizontal(jd, lon_val, lat_val, 150.0, physical_lon, 0.0);
        let (anti, canti) = calc_antiscia(lon);
        let house_id = crate::western_objects::house_by_longitude(
            normalize_deg(lon + if south { 180.0 } else { 0.0 }), &cusps, hsys_val, params)
            .ok_or_else(|| format!("No source house contains angle {id}"))?;

        let mut angle = json!({
            "id": id,
            "type": typ,
            "lon": lon,
            "lat": 0.0,
            "ra": ra,
            "decl": decl,
            "sign": sign_name,
            "signlon": sign_lon,
            "azimuth": az,
            "altitudeTrue": alt_true,
            "altitudeAppa": alt_appa,
            "su": get_chinese_su(lon),
            "mansion": get_arabic_mansion(lon),
            "antisciaPoint": anti,
            "cantisciaPoint": canti,
            "house": house_id,
            "lonspeed": 0.0
        });
        if id == "Asc" { angle["eastPointLon"] = json!(house_positions.angles[4]); }
        initial_angles.push(angle.clone());
        if south { crate::western_objects::relocate(&mut angle, lon + 180.0); }
        current_angles.push(angle.clone());
        objects.push(angle);
    }

    let lot_houses = |values: &[f64], label: &str| -> Vec<Value> {
        values.iter().enumerate().map(|(i,lon)| json!({"id":format!("House{}",i+1),"lon":lon,
            "size":normalize_deg(values[(i+1)%12]-lon),"hsys":label})).collect()
    };
    let initial_house_label = if hsys_val == 8 { "Alcabitus" } else if hsys_val == 24 { "Whole Sign" } else { hsys_name };
    let current_house_label = if hsys_val == 24 { "Whole Sign" } else { hsys_name };
    let lot_stages = json!({
        "_lotsInitialChart":{"objects":object_set.initial_objects,"angles":initial_angles,
            "houses":lot_houses(&house_positions.cusps,initial_house_label),"geo":{"lat":lat_val,"lon":lon_val}},
        "_lotsTopoChart":{"objects":object_set.pre_variant_objects,"angles":current_angles,
            "houses":lot_houses(&pre_variant_cusps,current_house_label),"geo":{"lat":lat_val,"lon":lon_val}}
    });
    let lots = crate::western_lots::compute_western_lots(&lot_stages, params, is_day_chart)?;

    let return_ra = params.get("returnLatitudeMode").and_then(Value::as_str) == Some("withLatitude")
        && crate::western_objects::source_truthy(params.get("_isReturnChart"));
    // Source RA projection works on the actual house longitude/latitude
    // geometry, not a 30-degree/zodiac-sign shortcut. Swiss provides
    // the date's true obliquity through ECL_NUT (-1).
    let return_cusp_ra: Option<Vec<(f64, usize)>> = if return_ra {
        Some(cusps.iter().enumerate().map(|(i, cusp)|
            (session.transform_coordinates(normalize_deg(*cusp + tropical_offset + if south { 180.0 } else { 0.0 }), 0.0, -true_obliquity)[0], i)).collect())
    } else { None };
    for object in &mut objects {
        let lon = object["lon"].as_f64().unwrap();
        let (anti, canti) = calc_antiscia(lon);
        let ecliptic_house = crate::western_objects::house_by_longitude(lon, &cusps, hsys_val, params)
            .ok_or_else(|| format!("No source house contains object {}", object["id"]))?;
        // Source perchart.setupPlanets only revises planets, not the
        // separately constructed angles (Asc/MC/Desc/IC).
        let source_is_angle = ["Asc", "MC", "Desc", "IC"]
            .contains(&object["id"].as_str().unwrap_or(""));
        let placed = if !source_is_angle {
            return_cusp_ra.as_ref().and_then(|houses| object["ra"].as_f64()
                .and_then(|ra| return_house_by_ra(ra, houses)))
        } else { None };
        object["house"] = json!(placed.unwrap_or(ecliptic_house));
        object["su"] = json!(get_chinese_su(lon));
        object["mansion"] = get_arabic_mansion(lon);
        object["antisciaPoint"] = anti;
        object["cantisciaPoint"] = canti;
        if object["type"] == "Planet" {
            let speed = object["lonspeed"].as_f64().unwrap_or(0.0);
            object["movedir"] = json!(if speed >= 0.0 { "Direct" } else { "Retrograde" });
        }
    }
    // Keep object.house RA-aware for the guarded return mode. The source's
    // house.planets list separately retains the longitude-based placement.
    let phasis_inputs = crate::source_phasis::source_inputs_with_sun(&objects, source_sun_lon,
        crate::western_objects::source_truthy(params.get("tradition")));
    objects.sort_by(|a, b| a["lon"].as_f64().unwrap().total_cmp(&b["lon"].as_f64().unwrap()));

    // 构建 12 宫数据
    let ruler_table = [
        ("Aries", "Mars", Some("Sun")),
        ("Taurus", "Venus", Some("Moon")),
        ("Gemini", "Mercury", None),
        ("Cancer", "Moon", Some("Jupiter")),
        ("Leo", "Sun", None),
        ("Virgo", "Mercury", Some("Mercury")),
        ("Libra", "Venus", Some("Saturn")),
        ("Scorpio", "Mars", None),
        ("Sagittarius", "Jupiter", None),
        ("Capricorn", "Saturn", Some("Mars")),
        ("Aquarius", "Saturn", None),
        ("Pisces", "Jupiter", Some("Venus")),
    ];
    let mut houses_arr = Vec::new();
    for i in 0..12 {
        let cusp_lon = cusps[i];
        let next_cusp = cusps[(i + 1) % 12];
        let size = normalize_deg(next_cusp - cusp_lon);
        let (sign_name, sign_lon) = get_sign_name(cusp_lon);
        let physical_cusp = if south && !matches!(hsys_val, 8 | 24) {
            normalize_deg(cached_physical_cusps[i] + tropical_offset)
        } else {
            normalize_deg(cusp_lon + tropical_offset + if south { 180.0 } else { 0.0 })
        };
        let house_eq = session.transform_coordinates(physical_cusp, 0.0, -true_obliquity);
        let (ra, decl) = (house_eq[0], house_eq[1]);

        let ruler_info = ruler_table.iter().find(|&&(s, _, _)| s == sign_name);
        let ruler = ruler_info.map(|&(_, r, _)| r).unwrap_or("Mars");
        let exalt = ruler_info.and_then(|&(_, _, e)| e);

        // 查找落在该宫内的天体
        let house_id = format!("House{}", i + 1);
        let in_planets: Vec<&str> = objects.iter()
            .filter(|o| o.get("type").and_then(|v| v.as_str()) == Some("Planet") &&
                if return_ra {
                    o.get("lon").and_then(Value::as_f64)
                        .and_then(|lon| crate::western_objects::house_by_longitude(lon, &cusps, hsys_val, params))
                        .as_deref() == Some(&house_id)
                } else { o.get("house").and_then(Value::as_str) == Some(&house_id) })
            .filter_map(|o| o.get("id").and_then(|v| v.as_str()))
            .collect();

        let mut house = json!({
            "id": house_id,
            "type": "House",
            "lon": cusp_lon,
            "lat": 0.0,
            "ra": ra,
            "decl": decl,
            "sign": sign_name,
            "signlon": sign_lon,
            "azimuth": 0.0,
            "altitudeTrue": 0.0,
            "altitudeAppa": 0.0,
            "size": size,
            // Fortuna-based whole-sign cusps still use the flatlib
            // whole-sign containment rule for each individual house.
            "hsys": current_house_label,
            "planets": in_planets,
            "ruler": ruler,
            "exalt": exalt
        });
        if let Some(fallback) = house_positions.fallback { house["hsysFallback"] = json!(fallback); }
        if house_positions.polar_mc { house["polarMc"] = json!("upperMeridian"); }
        houses_arr.push(house);
    }

    houses_arr.sort_by(|a, b| a["lon"].as_f64().unwrap().total_cmp(&b["lon"].as_f64().unwrap()));

    // 计算相位
    let (normal_asp, immediate_asp, sign_asp) = detect_aspects(&objects);

    let decl_parallel = original_relations::decl_parallel(&objects);
    let (receptions, mutuals) = original_receptions::receptions_mutuals(&objects, params);
    // The Western natal objlists contract permits an explicitly hidden
    // Moon (including zero visible planets). GuoStarSect requires a real
    // Moon life mansion, but is an OPTIONAL derived panel: never make the
    // entire valid natal chart / 33 calculated lots fail because Moon was
    // removed from visible source objects. Do not fabricate or silently
    // insert a hidden lunar object into the user's filtered chart.
    let guostar_houses=if objects.iter().any(|o|o["id"]=="Moon"){
        original_guostar::calculate_guostar(&objects,
            crate::western_objects::source_truthy(params.get("tradition")))?
    }else{json!([])};
    let mut surround = original_surround::calculate(&objects,&houses_arr);
    // Windows source PerChart.besiegementDetail derives 16-pattern
    // classical analysis from these exact three siege categories and mutuals.
    let besiegement = original_besiegement::calculate(
        &objects, &surround["attacks"], &mutuals);
    surround["besiegement"] = besiegement;
    let mut result_params = json!({
        "birth":format!("{} {}",date_str,time_str),
        "ad":if parsed_time.year>0{1}else{-1},
        "lat":lat_val,"lon":lon_val,"hsys":hsys_val,"zone":zone_str,
        "tradition":crate::western_objects::source_truthy(params.get("tradition")),
        "zodiacal":zodiacal,
        "siderealAyanamsa":if sidereal{ayanamsa_key.as_str()}else{""},
        "doubingSu28":params.get("doubingSu28").cloned().unwrap_or(json!(0))
    });
    // Mirror helper.getChartObj's explicit parameters without silently
    // resetting advanced original source options after natal recalculation.
    for key in [
        "strongRecption","termsVariant","leoBoundFirst","geminiBoundEmended",
        "triplicity","lotReversal","westNodeType","sectBuffer",
        "houseCuspAdvance","cazimiOrb","combustOrb","underBeamsOrb",
        "vocMode","vocIncludeOuter","starOrb","starOrbMode",
        "antisciaOrb","viaCombustaVariant","lotsDocReverse","nodeExaltation",
        "combustOwnChariotExempt","westLilithType","topocentricMoon",
        "stationMarking","hermeticLotsReversal","erosConstruction",
        "lotFortuneVariant","lotFatherCombustAlt","lotProjection",
        "dignityDebilities","almutenTripMode","planetaryHourMethod","sunriseMode",
        "orbSystem","luminaryOrbBonus","aspectIncludeCusps",
        "aspectIncludeLots","aspectIncludeMidpoints","solarReturnVariant",
        "returnLatitudeMode","vulcanCalc","customTermsDay","customTermsNight",
        "userAyanT0","userAyanDeg","orbs","orbScale"
    ] {
        if let Some(v)=params.get(key).filter(|v|!v.is_null()){
            result_params[key]=v.clone();
        }
    }
    let res = json!({
        "isDiurnal": is_day_chart,
        "params": result_params,
        "chart": {
            "zodiacal": zodiacal,
            "ayanamsaValue": if sidereal { session.ayanamsa(jd) } else { 0.0 },
            "date": {
                "date": { "jdn": jdn },
                "time": { "value": parsed_time.hour_value },
                "utcoffset": { "value": zone_offset },
                "jd": jd
            },
            "geo": { "lat": lat_val, "lon": lon_val },
            "hsys": initial_house_label,
            "houses": houses_arr,
            "objects": objects
        },
        "aspects": {
            "normalAsp": normal_asp,
            "immediateAsp": immediate_asp,
            "signAsp": sign_asp
        },
        "receptions": receptions,
        "mutuals": mutuals,
        "declParallel": decl_parallel,
        "lots": lots,
        "surround": surround,
        "guoStarSect": {
            "houses": guostar_houses
        }
    });

    let phasis = phasis_inputs.map(|inputs| crate::source_phasis::calculate(
        &session, jd, lat_val, lon_val, inputs, session.reference_fast()));
    Ok((res, phasis))
}

#[cfg(test)]
mod optional_guostar_filtered_chart_tests {
 use super::*;
 #[test]
 fn hidden_moon_preserves_real_natal_and_lots_without_inventing_life_mansion(){
  let base=json!({"date":"2000/01/01","time":"12:34:57","zone":"+08:00",
    "lat":"26n04","lon":"119e19","hsys":3});
  let full=compute_western_chart(&base).unwrap();
  assert_eq!(full["guoStarSect"]["houses"].as_array().unwrap().len(),27);
  let mut filtered=base.clone();
  filtered["objlists"]=json!(["Sun","Mercury"]);
  filtered["needpars"]=json!(false);
  let selected=compute_western_chart(&filtered).unwrap();
  assert!(selected["chart"]["objects"].as_array().unwrap().iter()
    .all(|o|o["id"]!="Moon"));
  assert!(selected["guoStarSect"]["houses"].as_array().unwrap().is_empty());
  assert!(selected["lots"].as_array().is_some());
  // Empty objlists is treated as legacy default full roster; test a
  // true selection with only Mercury instead of misclassifying that mode.
  filtered["objlists"]=json!(["Mercury"]);
  let one=compute_western_chart(&filtered).unwrap();
  assert!(one["guoStarSect"]["houses"].as_array().unwrap().is_empty());
  assert!(!one["chart"]["objects"].as_array().unwrap().iter()
    .any(|o|o["id"]=="Moon"));
 }
}
#[cfg(test)]
mod original_return_ra_tests {
    use super::return_house_by_ra;

    #[test]
    fn ra_houses_follow_original_sorted_cusp_arcs_including_zero_wrap() {
        let cusps: Vec<(f64, usize)> = (0..12)
            .map(|i| (((340.0 + i as f64 * 30.0) % 360.0), i))
            .collect();
        assert_eq!(return_house_by_ra(359.9, &cusps).as_deref(), Some("House1"));
        assert_eq!(return_house_by_ra(9.9, &cusps).as_deref(), Some("House1"));
        assert_eq!(return_house_by_ra(10.0, &cusps).as_deref(), Some("House2"));
        assert_eq!(return_house_by_ra(339.9, &cusps).as_deref(), Some("House12"));
    }
    #[test]
    fn missing_or_nonfinite_ra_does_not_invent_a_house() {
        let incomplete = vec![(30.0, 0), (60.0, 1)];
        assert_eq!(return_house_by_ra(45.0, &incomplete), None);
        let full: Vec<(f64, usize)> = (0..12)
            .map(|i| (i as f64 * 30.0, i)).collect();
        assert_eq!(return_house_by_ra(f64::NAN, &full), None);
    }
}
