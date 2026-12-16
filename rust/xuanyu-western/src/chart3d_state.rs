//! 3D 星盘（chart3d）的真实数据源。
//!
//! 移动端 `SpaceChart` 需要 `{ bodies: [{id, lon, lat, dist}], orbits: { id: { samples } } }`；
//! 此前全仓没有任何生产者，导致 `chart3d` 入口在原生端 fail-closed（死入口）。
//! 本模块用瑞士星历真实计算：
//! - bodies：按 `center`（geo=地心 / helio=日心）逐体位置；
//! - orbits：各行星同中心下 365 天、5 天步长的真实采样路径（用于绘制运行轨道）；
//! - nodes：南北交点（默认 Swiss `SE_TRUE_NODE` 真交点；`SE_MEAN_NODE` 仅在显式索取时给）；
//! - beidou：北斗七星（原版 flatlib `LIST_BEIDOU` 同星名，Swiss `fixstar_ut` 真实恒星位置）。
//! 一切数值来自星历求值，绝无近似公式或写死表；星等/星名等**非星历量**逐字段自报来源。
//!
//! 会话纪律：本模块只创建**一个** `EphemerisSession` 并全程复用；`EphemerisSession` 的
//! 全局锁不可重入，任何会新建会话的函数都不得在持有会话时调用。

use xuanyu_ephe::{EphemerisSession, EQUATORIAL, SPEED, SWIEPH};
use serde_json::{json, Value};

/// SEFLG_HELCTR：日心坐标标志。
const HELCTR: i32 = 8;

/// 北斗七星（原版 `flatlib-ctrad2/flatlib/const.py:375-383` 的 `LIST_BEIDOU` 同序同星名）：
/// (Swiss 恒星名 = 原版 id, 中文星名, 拜耳名(中文), 拜耳名(ASCII, 原版 mag 字段第二段), 原版 name 原文, 星等)
///
/// - 星名/中文名/拜耳名/星等为**原版常量**（`const.LIST_BEIDOU` + 原版后端回包实测），
///   属非星历元数据，回包里以 `nameSource`/`magSource` 自报来源；
/// - 黄经/黄纬/赤经/赤纬一律由 Swiss `swe_fixstar_ut` 按请求时刻真实求值，绝不用 J2000 常量或近似。
const BEIDOU_STARS: &[(&str, &str, &str, &str, &str, f64)] = &[
    ("Dubhe", "天枢", "大熊座α", "alUMa", "天枢，大熊座α", 1.79),
    ("Merak", "天璇", "大熊座β", "beUMa", "天璇，大熊座β", 2.37),
    ("Phecda", "天玑", "大熊座γ", "gaUMa", "天玑，大熊座γ", 2.44),
    ("Megrez", "天权", "大熊座δ", "deUMa", "天权，大熊座δ", 3.32),
    ("Alioth", "玉衡", "大熊座ε", "epUMa", "玉衡，大熊座ε", 1.77),
    ("Mizar", "开阳", "大熊座ζ", "zeUMa", "开阳，大熊座ζ", 2.27),
    ("Alkaid", "摇光", "大熊座η", "etUMa", "摇光，大熊座η", 1.86),
];

/// Swiss Ephemeris 月球轨道**真交点**（升交点）编号 SE_TRUE_NODE。
///
/// 真交点是月球瞬时密切轨道与黄道的交点，随摄动在平交点附近以约 ±1.5° 幅度摆动；
/// 它与「平交点」（平均运动的长期线性值）是两个不同的量。本模块默认只出真交点；
/// 平交点仅在调用方显式传 `nodeType:"mean"` 时给出，并在每个天体与顶层 `nodes`
/// 上以 `nodeType` 明示来源，绝不以平交点/平均运动冒充真交点。
const TRUE_NODE: i32 = 11;
/// Swiss Ephemeris **平交点**编号 SE_MEAN_NODE（仅当显式要求 mean 时使用）。
const MEAN_NODE: i32 = 10;

/// 交点类型（真交点默认 / 平交点显式）。
#[derive(Clone, Copy, PartialEq, Eq)]
enum NodeKind {
    TrueNode,
    MeanNode,
}

impl NodeKind {
    fn as_str(self) -> &'static str {
        match self {
            NodeKind::TrueNode => "true",
            NodeKind::MeanNode => "mean",
        }
    }

    fn swiss_code(self) -> i32 {
        match self {
            NodeKind::TrueNode => TRUE_NODE,
            NodeKind::MeanNode => MEAN_NODE,
        }
    }

    fn source(self) -> &'static str {
        match self {
            NodeKind::TrueNode => "swiss-ephemeris SE_TRUE_NODE",
            NodeKind::MeanNode => "swiss-ephemeris SE_MEAN_NODE",
        }
    }
}

fn norm360(deg: f64) -> f64 {
    let value = deg.rem_euclid(360.0);
    if value == 360.0 { 0.0 } else { value }
}

/// 星历天体编号（Swiss Ephemeris）。
const GEO_BODIES: &[(&str, i32)] = &[
    ("Sun", 0),
    ("Moon", 1),
    ("Mercury", 2),
    ("Venus", 3),
    ("Mars", 4),
    ("Jupiter", 5),
    ("Saturn", 6),
    ("Uranus", 7),
    ("Neptune", 8),
    ("Pluto", 9),
];

/// 日心视角不含月（月绕地），且太阳位于原点。
const HELIO_BODIES: &[(&str, i32)] = &[
    ("Mercury", 2),
    ("Venus", 3),
    ("Mars", 4),
    ("Jupiter", 5),
    ("Saturn", 6),
    ("Uranus", 7),
    ("Neptune", 8),
    ("Pluto", 9),
];

/// 轨道采样：365 天、5 天步长（真实星历求值，非拟合）。
const ORBIT_DAYS: i64 = 365;

fn body_json(id: &str, pos: &[f64; 6]) -> Value {
    json!({
        "id": id,
        "lon": pos[0],
        "lat": pos[1],
        "dist": pos[2],
    })
}

/// 交点天体：交点只是黄道上的方向，没有实体；Swiss 对其**距离**返回的是该交点所在处的
/// 月球轨道半径（实测真交点 ≈ 0.0026321 AU、平交点 ≈ 0.0025696 AU，即月轨半长轴），
/// 这里原样透传星历返回值并由 `distDefined`（= 星历距离是否 > 0）标明该量是否有定义，
/// 绝不用月亮距以外的任意半径顶替，也不把 0 说成「真实地心距」。
/// `nodeType` 逐体标注 true/mean，`nodeSource` 逐体标注 Swiss 求值入口。
fn node_body_json(id: &str, lon: f64, lat: f64, pos: &[f64; 6], kind: NodeKind) -> Value {
    json!({
        "id": id,
        "lon": lon,
        "lat": lat,
        "dist": pos[2],
        "distDefined": pos[2] > 0.0,
        "distNote": "交点＝月球轨道上的点，Swiss 返回该处月轨半径",
        "nodeType": kind.as_str(),
        "nodeSource": kind.source(),
        "lonspeed": pos[3],
    })
}

pub fn compute(params: &Value) -> Result<Value, String> {
    let date = params
        .get("date")
        .and_then(Value::as_str)
        .ok_or("chart3d 需要公历日期 date")?;
    let time = params.get("time").and_then(Value::as_str).unwrap_or("12:00:00");
    let zone = params.get("zone").and_then(Value::as_str).unwrap_or("+00:00");
    // 表单选项写入 params.options（见 useTechniqueCalculation），顶层键兼容面板直调。
    let opt = |key: &str| -> Option<&Value> {
        params
            .get("options")
            .and_then(|o| o.get(key))
            .or_else(|| params.get(key))
    };
    let requested_center = opt("center").and_then(Value::as_str).unwrap_or("geo");
    // The reference's additional planet-centred frames use the same
    // calc_pctr-based implementation on web and desktop.
    if matches!(requested_center, "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn" | "uranus" | "neptune" | "pluto") {
        return crate::chart3d_legacy::compute(params);
    }
    let center = match Some(requested_center) {
        Some("helio") => "helio",
        _ => "geo",
    };
    let include_moon = opt("includeMoon").and_then(Value::as_bool).unwrap_or(true);
    // 北斗七星：与 includeMoon/includeNodes 同风格，默认 true（原版图层面板默认开北斗）。
    let include_beidou = opt("includeBeidou").and_then(Value::as_bool).unwrap_or(true);
    // 交点：与 includeMoon 同风格，默认 true（原版 bodies 含南北交点）。
    let include_nodes = opt("includeNodes").and_then(Value::as_bool).unwrap_or(true);
    // 交点类型：缺省=真交点（Swiss SE_TRUE_NODE）。只接受 "true"/"mean"，
    // 其它值显式报错——不静默回落到某一口径（宁缺不猜）。
    let node_kind = match opt("nodeType") {
        None | Some(Value::Null) => NodeKind::TrueNode,
        Some(Value::String(value)) if value == "true" => NodeKind::TrueNode,
        Some(Value::String(value)) if value == "mean" => NodeKind::MeanNode,
        Some(other) => {
            return Err(format!(
                "chart3d 交点类型不合法（options.nodeType 仅支持 true|mean）：{other}"
            ))
        }
    };
    let orbit_samples = opt("orbitSamples")
        .and_then(Value::as_i64)
        .map(|n| n.clamp(24, 360))
        .unwrap_or(74);

    let ad = params.get("ad").and_then(Value::as_i64).unwrap_or(1);
    let (year, month, day) = xuanyu_ephe::civil_calendar::parse_date(date, ad)?;
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return Err(format!("chart3d 日期不合法：{date}"));
    }
    let time_parts: Vec<u32> = time.split(':').filter_map(|p| p.parse().ok()).collect();
    let (hour, minute, second) = (
        time_parts.first().copied().unwrap_or(12),
        time_parts.get(1).copied().unwrap_or(0),
        time_parts.get(2).copied().unwrap_or(0),
    );

    let local_hour = f64::from(hour.min(23))
        + f64::from(minute.min(59)) / 60.0
        + f64::from(second.min(59)) / 3600.0;
    let zone_offset = crate::astro_engine::parse_zone_offset(zone);
    let jd = xuanyu_ephe::civil_calendar::julday(year, month, day, local_hour - zone_offset);

    let session = EphemerisSession::new(None)?;
    // True obliquity at this instant lets the UI orient the equatorial plane
    // without substituting a fixed 23.44-degree approximation.
    let eps = session.planet(jd, -1, 0)?[0];
    let helio = center == "helio";
    let flags = SWIEPH | SPEED | if helio { HELCTR } else { 0 };

    let mut bodies = Vec::new();
    if helio {
        bodies.push(json!({"id": "Sun", "lon": 0.0, "lat": 0.0, "dist": 0.0}));
    }
    let list: Vec<(&str, i32)> = if helio {
        HELIO_BODIES.to_vec()
    } else {
        GEO_BODIES
            .iter()
            .copied()
            .filter(|(id, _)| include_moon || *id != "Moon")
            .collect()
    };
    for (id, code) in &list {
        let pos = session.planet(jd, *code, flags)?;
        bodies.push(body_json(id, &pos));
    }

    // 南北交点：北交点由 Swiss 真交点（默认）/平交点（显式）直接求值；南交点按**对交点定义**
    // 取其黄经 +180°（不是二次近似、也不是平均运动推算）。日心视角下交点无定义
    // （交点只定义于地心黄道）→ 不出，并在 nodes 元信息里显式说明原因。
    let mut nodes_meta = if helio {
        json!({
            "included": false,
            "reason": "center=helio：交点为地心黄道量，日心视角无定义",
        })
    } else {
        json!({
            "included": false,
            "reason": "includeNodes=false：调用方显式关闭交点",
        })
    };
    if include_nodes && !helio {
        let pos = session.planet(jd, node_kind.swiss_code(), flags)?;
        let north_lon = norm360(pos[0]);
        let north_lat = pos[1];
        let south_lon = norm360(north_lon + 180.0);
        // 交点黄纬恒为 0（落在黄道上）；南交点写 0 而非 −0.0，避免输出里出现负零。
        let south_lat = if north_lat == 0.0 { 0.0 } else { -north_lat };
        bodies.push(node_body_json("North Node", north_lon, north_lat, &pos, node_kind));
        bodies.push(node_body_json("South Node", south_lon, south_lat, &pos, node_kind));
        nodes_meta = json!({
            "included": true,
            "nodeType": node_kind.as_str(),
            "source": node_kind.source(),
            "southNodeDerivation": "north node longitude + 180°（对交点定义）",
            "distDefined": pos[2] > 0.0,
            "distNote": "交点＝月球轨道上的点，Swiss 返回该处月轨半径",
        });
    }

    // 北斗七星：恒星是地心方向量，只有地心视角有意义；星名/星等是原版常量（自报来源）。
    // 任一颗求值失败即整体 Err —— fail-closed，绝不返回残缺星位或用 J2000 常量顶替。
    let mut beidou_meta = if helio {
        json!({
            "included": false,
            "reason": "center=helio：恒星为地心方向量，日心视角无定义",
        })
    } else {
        json!({
            "included": false,
            "reason": "includeBeidou=false：调用方显式关闭北斗七星",
        })
    };
    if include_beidou && !helio {
        let mut stars = Vec::new();
        for (id, name_zh, bayer_zh, bayer_ascii, name, mag) in BEIDOU_STARS {
            let ecliptic = session.fixed_star(jd, id, SWIEPH | SPEED)?;
            let equatorial = session.fixed_star(jd, id, SWIEPH | SPEED | EQUATORIAL)?;
            stars.push(json!({
                "id": id,
                "type": "Fixed Star",
                "name": name,
                "nameZh": name_zh,
                "nameEn": id,
                "bayer": bayer_ascii,
                "bayerZh": bayer_zh,
                "mag": mag,
                "epoch": "date",
                "lon": norm360(ecliptic[0]),
                "lat": ecliptic[1],
                "ra": norm360(equatorial[0]),
                "decl": equatorial[1],
            }));
        }
        beidou_meta = json!({
            "included": true,
            "source": "swiss-ephemeris swe_fixstar_ut",
            "coordinate": "黄道 lon/lat（tropical，与 bodies 同口径）+ 赤道 ra/decl，均为请求 JD 当日真值（含岁差与自行）",
            "starList": "flatlib-ctrad2/flatlib/const.py:375-383 LIST_BEIDOU（Dubhe,Merak,Phecda,Megrez,Alioth,Mizar,Alkaid）",
            "nameSource": "原版 PerChart.getBeiDou 回包 name 字段（中文星名+拜耳名）",
            "magSource": "原版 flatlib 固定星表常量（非星历求值）",
            "stars": stars,
        });
    }

    let mut orbits = serde_json::Map::new();
    let step = ORBIT_DAYS as f64 / (orbit_samples.max(2) - 1) as f64;
    for (id, code) in &list {
        // 月的地心路径一年内绕行约 13 圈，粗采样无法成形，不绘轨道。
        if !helio && *id == "Moon" {
            continue;
        }
        let mut samples = Vec::new();
        let mut i = 0i64;
        while i < orbit_samples {
            let jd_i = jd - ORBIT_DAYS as f64 / 2.0 + step * i as f64;
            let pos = session.planet(jd_i, *code, flags)?;
            samples.push(body_json(id, &pos));
            i += 1;
        }
        orbits.insert(id.to_string(), json!({ "samples": samples }));
    }

    Ok(json!({
        "center": center,
        "jd": jd,
        "eps": eps,
        "source": "swiss-ephemeris",
        "bodies": bodies,
        "orbits": Value::Object(orbits),
        "nodes": nodes_meta,
        "beidou": beidou_meta,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn base_params() -> Value {
        // 测试统一 24 采样，降低全局星历会话锁下的并行竞争（生产默认 74）。
        json!({
            "date": "2026-10-17",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 30.0,
            "longitude": 120.0,
            "options": { "orbitSamples": 24 }
        })
    }

    /// 地心：真实星历坐标 + 全周采样轨道 + 确定性 + 表单选项生效。
    #[test]
    fn geo_chart3d_is_real_ephemeris_and_honors_options() {
        let out = compute(&base_params()).expect("chart3d 应可算");
        assert_eq!(out["center"], json!("geo"));
        let bodies = out["bodies"].as_array().unwrap();
        assert!(bodies.len() >= 10, "地心应含九曜+月: {}", bodies.len());
        let sun = bodies.iter().find(|b| b["id"] == json!("Sun")).unwrap();
        let dist = sun["dist"].as_f64().unwrap();
        assert!((0.95..=1.05).contains(&dist), "地心日距应≈1AU，实得 {dist}");
        for b in bodies {
            for k in ["lon", "lat", "dist"] {
                assert!(b[k].as_f64().unwrap().is_finite(), "{b}");
            }
        }
        let samples = out["orbits"]["Jupiter"]["samples"].as_array().unwrap();
        assert_eq!(samples.len(), 24);
        for s in samples {
            assert!(s["lon"].as_f64().unwrap().is_finite());
            assert!(s["dist"].as_f64().unwrap() > 0.0);
        }
        // 确定性 + includeMoon=false 生效
        let mut p = base_params();
        p["options"] = json!({ "includeMoon": false, "orbitSamples": 24 });
        let no_moon = compute(&p).unwrap();
        assert!(no_moon["bodies"].as_array().unwrap().iter().all(|b| b["id"] != json!("Moon")));
        assert_eq!(no_moon["orbits"]["Jupiter"]["samples"].as_array().unwrap().len(), 24);
    }

    /// 日心：Swiss HELCTR 坐标系（太阳在原点、木星≈5.2AU），且非法日期显式报错。
    #[test]
    fn helio_chart3d_uses_swiss_heliocentric_frame() {
        let mut p = base_params();
        p["center"] = json!("helio");
        let out = compute(&p).expect("日心模式应可算");
        assert_eq!(out["center"], json!("helio"));
        let bodies = out["bodies"].as_array().unwrap();
        assert!(bodies.iter().all(|b| b["id"] != json!("Moon")), "日心不含月");
        assert_eq!(bodies.iter().find(|b| b["id"] == json!("Sun")).unwrap()["dist"], json!(0.0));
        let jupiter = bodies.iter().find(|b| b["id"] == json!("Jupiter")).unwrap();
        let d = jupiter["dist"].as_f64().unwrap();
        assert!((4.0..=6.0).contains(&d), "木星日心距应≈5.2AU，实得 {d}");
        let mut bad = base_params();
        bad["date"] = json!("不是日期");
        assert!(compute(&bad).is_err());
    }

    #[test]
    fn chart3d_observation_respects_bce_dates_and_local_zone() {
        // The reference uses the historical Julian calendar before the reform.
        // 44 BCE corresponds to astronomical year -43.
        let expected = xuanyu_ephe::julian_day(-43, 3, 15, 4.0, false);
        let mut input = base_params();
        input["date"] = json!("-0044-03-15");
        input["options"] = json!({ "orbitSamples": 24, "includeBeidou": false });
        let signed = compute(&input).unwrap();
        assert_eq!(signed["jd"], json!(expected));

        input["date"] = json!("0044/03/15");
        input["ad"] = json!(-1);
        let with_era = compute(&input).unwrap();
        assert_eq!(with_era["jd"], signed["jd"]);
        assert_eq!(with_era["bodies"], signed["bodies"]);
    }

    // ── 南北交点（T1）金标 ──────────────────────────────────────────────────
    // 口径（铁律）：北交点 = Swiss SE_TRUE_NODE 真实求值；南交点 = 北交点黄经 +180°
    // （对交点定义）。平交点（SE_MEAN_NODE）只能经 nodeType:"mean" 显式索取，且逐体带
    // nodeType/nodeSource 标注，绝不以平均运动冒充真交点。
    //
    // 外部金标来源（非本仓自证）：
    //   web/tests/fixtures/planetarium-original-source-oracle.json
    //   meta.backendContract.sample.bodies ← python 直执行**未改动原版** webplanetariumsrv.py
    //   （swisseph 2.10.03 + flatlib PerChart，2026/10/17 12:00:00 +08:00, JD 2461330.6666666665）
    //   原版 bodies 的 "North Node" 黄经 = 326.85902103008874°、"South Node" = 146.85902103008874°。
    //   用 Meeus 平交点解析式 Ω = 125.04452 − 1934.136261T + … 复核得 326.85678°（差 0.0022°），
    //   即**原版出的是平交点**；故该录制值只能当 mean 口径金标，不可当真交点金标 ——
    //   这正是本模块默认出真交点（并同时保留可显式索取 mean）的原因。
    const ORACLE_JD: f64 = 2461330.6666666665;
    /// 原版录制（Swiss SE_MEAN_NODE）北交点黄经。
    const ORACLE_MEAN_NORTH_NODE_LON: f64 = 326.85902103008874;
    /// 原版录制（Swiss SE_MEAN_NODE）南交点黄经。
    const ORACLE_MEAN_SOUTH_NODE_LON: f64 = 146.85902103008874;
    /// 同一时刻 Swiss SE_TRUE_NODE（真交点）北交点黄经；由本仓星历实算记录，
    /// 并由下方「月球密切轨道法向」独立推导交叉验证（四种步长残差均 < 0.001°）。
    const SWISS_TRUE_NORTH_NODE_LON: f64 = 328.06234394816516;
    /// 同刻真交点距离（AU）：Swiss 原样返回的该处月球轨道半径 ≈ 393 700 km。
    const SWISS_TRUE_NODE_DIST_AU: f64 = 0.0026321442355638053;
    /// 同刻平交点距离（AU）：即月球轨道半长轴 384 400 km。仅用于逐位对照，不作显示口径。
    const SWISS_MEAN_NODE_DIST_AU: f64 = 0.0025695552897999907;

    fn nodes_of(out: &Value) -> Vec<Value> {
        out["bodies"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|body| body["id"] == json!("North Node") || body["id"] == json!("South Node"))
            .cloned()
            .collect()
    }

    // ── 北斗七星（T12）金标 ────────────────────────────────────────────────
    // 外部金标（非本仓自证）：web/tests/fixtures/planetarium-original-source-oracle.json
    //   meta.backendContract.sample.traditions.beidou ← python 直执行**未改动原版**
    //   webplanetariumsrv.py（swisseph 2.10.03 + flatlib PerChart.getBeiDou），
    //   同一时刻 2026/10/17 12:00:00 +08:00（JD 2461330.6666666665）。
    // 原版星序/星名 = flatlib-ctrad2/flatlib/const.py:375-383 LIST_BEIDOU。
    // (id, 黄经, 黄纬, 赤经, 赤纬) —— 全部为原版录制值。
    const ORACLE_BEIDOU: &[(&str, f64, f64, f64, f64)] = &[
        ("Dubhe", 135.57297208458598, 49.67766734222705, 166.33735672956388, 61.6035704693509),
        ("Merak", 139.81117851474295, 45.131895590830254, 165.85846065977628, 56.236090938265875),
        ("Phecda", 150.85290215328715, 47.140125481525224, 178.80432719576388, 53.54410406195923),
        ("Megrez", 151.44082688937658, 51.655065024370764, 184.1814709695485, 56.882248687838896),
        ("Alioth", 159.30898512287524, 54.316955207268876, 193.79575595956084, 55.813603572557916),
        ("Mizar", 166.07525450367575, 56.37695244178528, 201.2452455783196, 54.78516329347903),
        ("Alkaid", 177.3047901925705, 54.38507609120465, 207.14416281988926, 49.17985682075904),
    ];
    /// 原版 `PerChart.getBeiDou` 回包的 name 字段（中文星名+拜耳名），逐字。
    const ORACLE_BEIDOU_NAMES: &[&str] = &[
        "天枢，大熊座α", "天璇，大熊座β", "天玑，大熊座γ", "天权，大熊座δ",
        "玉衡，大熊座ε", "开阳，大熊座ζ", "摇光，大熊座η",
    ];

    fn beidou_of(out: &Value) -> Vec<Value> {
        out["beidou"]["stars"]
            .as_array()
            .cloned()
            .unwrap_or_default()
    }

    /// 北斗七星的黄经/黄纬/赤经/赤纬必须与原版录制 Swiss 值一致（逐位对照），
    /// 星序与星名逐字取原版 LIST_BEIDOU / getBeiDou，且同输入同输出（确定性）。
    #[test]
    fn beidou_stars_match_recorded_swiss_goldens() {
        let out = compute(&base_params()).expect("chart3d 应可算");
        assert_eq!(out["jd"].as_f64().unwrap(), ORACLE_JD, "儒略日须与原版录制时刻一致");
        assert_eq!(out["beidou"]["included"], json!(true));
        assert_eq!(out["beidou"]["source"], json!("swiss-ephemeris swe_fixstar_ut"));
        assert!(out["beidou"]["starList"].as_str().unwrap().contains("LIST_BEIDOU"));
        assert!(out["beidou"]["nameSource"].as_str().unwrap().contains("getBeiDou"));
        assert!(out["beidou"]["magSource"].as_str().unwrap().contains("非星历"));
        let stars = beidou_of(&out);
        assert_eq!(stars.len(), 7, "北斗必须七星齐全: {stars:?}");
        for (index, (id, lon, lat, ra, decl)) in ORACLE_BEIDOU.iter().enumerate() {
            let star = &stars[index];
            assert_eq!(star["id"], json!(id), "第 {index} 星必须与原版 LIST_BEIDOU 同序");
            assert_eq!(star["nameEn"], json!(id));
            assert_eq!(star["name"], json!(ORACLE_BEIDOU_NAMES[index]), "{star}");
            assert_eq!(star["type"], json!("Fixed Star"));
            // 口径自报：当日历元（Swiss fixstar_ut 已含岁差/自行），不是 J2000 常量
            assert_eq!(star["epoch"], json!("date"), "{star}");
            assert_eq!(star["nameZh"], json!(BEIDOU_STARS[index].1));
            assert_eq!(star["bayer"], json!(BEIDOU_STARS[index].3));
            assert_eq!(star["bayerZh"], json!(BEIDOU_STARS[index].2));
            assert!(
                (star["mag"].as_f64().unwrap() - BEIDOU_STARS[index].5).abs() < 1e-12,
                "星等须为原版常量（非星历求值）: {star}"
            );
            // 真实 Swiss 值对照（容差 1e-9 仅为浮点书写，实测与原版录制值逐位一致）
            for (key, expected) in [("lon", lon), ("lat", lat), ("ra", ra), ("decl", decl)] {
                let actual = star[key].as_f64().unwrap();
                assert!(
                    (actual - expected).abs() < 1e-9,
                    "{id}.{key} 必须等于原版录制 Swiss 值 {expected}，实得 {actual}"
                );
            }
        }
        // 确定性：同输入同输出（含北斗整段）
        let again = compute(&base_params()).expect("重复调用应可算");
        assert_eq!(out["beidou"], again["beidou"], "北斗段必须确定性");
    }

    /// 形态：七星齐全、黄经严格递增、两两落在**不同的整数度区间**（最近一对 Phecda/Megrez
    /// 也相差 0.588°），黄纬均在北天 40°–60°；`includeBeidou=false` 与日心视角显式 fail-closed。
    #[test]
    fn beidou_shape_and_toggles_are_fail_closed() {
        let out = compute(&base_params()).unwrap();
        let stars = beidou_of(&out);
        let lons: Vec<f64> = stars.iter().map(|star| star["lon"].as_f64().unwrap()).collect();
        for pair in lons.windows(2) {
            assert!(
                pair[1] > pair[0],
                "北斗黄经必须严格递增（原版 LIST_BEIDOU 序）：{lons:?}"
            );
            assert!(
                pair[1] - pair[0] > 0.5,
                "相邻两星不得落在同一区间（最近一对 0.588°）：{lons:?}"
            );
        }
        let mut bins: Vec<i64> = lons.iter().map(|lon| lon.floor() as i64).collect();
        bins.sort_unstable();
        bins.dedup();
        assert_eq!(bins.len(), 7, "七颗星必须两两落在不同的整数度区间：{lons:?}");
        for star in &stars {
            let lat = star["lat"].as_f64().unwrap();
            assert!(
                (40.0..60.0).contains(&lat),
                "北斗七星黄纬应在北天 40°–60°：{star}"
            );
        }

        // includeBeidou=false：整段不出现，且原因写明是调用方关闭
        let mut off = base_params();
        off["options"] = json!({ "orbitSamples": 24, "includeBeidou": false });
        let off_out = compute(&off).unwrap();
        assert_eq!(off_out["beidou"]["included"], json!(false));
        assert!(beidou_of(&off_out).is_empty(), "关闭时不得出现任何星");
        let off_reason = off_out["beidou"]["reason"].as_str().unwrap();
        assert!(off_reason.contains("includeBeidou=false"), "{off_reason}");
        // 其余天体/交点不受影响
        assert!(off_out["bodies"].as_array().unwrap().len() >= 12);

        // 日心：恒星为地心方向量 → 不出，并说明原因
        let mut helio = base_params();
        helio["center"] = json!("helio");
        let helio_out = compute(&helio).unwrap();
        assert_eq!(helio_out["beidou"]["included"], json!(false));
        assert!(beidou_of(&helio_out).is_empty());
        let helio_reason = helio_out["beidou"]["reason"].as_str().unwrap();
        assert!(helio_reason.contains("日心"), "{helio_reason}");
    }

    fn lon_of(bodies: &[Value], id: &str) -> f64 {
        bodies
            .iter()
            .find(|body| body["id"] == json!(id))
            .unwrap_or_else(|| panic!("缺少天体 {id}"))
            .get("lon")
            .and_then(Value::as_f64)
            .unwrap()
    }

    fn lon_of_dist(bodies: &[Value], id: &str) -> f64 {
        bodies
            .iter()
            .find(|body| body["id"] == json!(id))
            .unwrap_or_else(|| panic!("缺少天体 {id}"))
            .get("dist")
            .and_then(Value::as_f64)
            .unwrap()
    }

    /// ①真交点与南交点黄经互差 180°；逐体口径/距离语义如实。
    #[test]
    fn geo_chart3d_nodes_are_swiss_true_nodes_and_half_circle_apart() {
        let out = compute(&base_params()).expect("chart3d 应可算");
        assert_eq!(
            out["jd"].as_f64().unwrap(),
            ORACLE_JD,
            "儒略日必须与原版录制时刻一致"
        );
        let nodes = nodes_of(&out);
        assert_eq!(nodes.len(), 2, "地心默认应含南北交点: {nodes:?}");
        for node in &nodes {
            assert_eq!(node["nodeType"], json!("true"), "默认必须是真交点: {node}");
            assert_eq!(
                node["nodeSource"],
                json!("swiss-ephemeris SE_TRUE_NODE"),
                "{node}"
            );
            assert_eq!(
                node["lat"].as_f64().unwrap(),
                0.0,
                "交点必在黄道（黄纬 0）: {node}"
            );
            // 交点距离 = Swiss 原样返回的该处月球轨道半径（真交点录制值），不是 0、不是估算
            let dist = node["dist"].as_f64().unwrap();
            assert!(
                (dist - SWISS_TRUE_NODE_DIST_AU).abs() < 1e-12,
                "真交点距离须为 Swiss 返回的月轨半径 {SWISS_TRUE_NODE_DIST_AU}，实得 {dist}"
            );
            assert_eq!(node["distDefined"], json!(true), "{node}");
            assert!(
                node["distNote"].as_str().unwrap().contains("月球轨道"),
                "交点距离必须自我说明是月球轨道半径: {node}"
            );
            assert!(
                node["lonspeed"].as_f64().unwrap().is_finite(),
                "真实星历速度必须有限: {node}"
            );
        }
        let north = lon_of(&nodes, "North Node");
        let south = lon_of(&nodes, "South Node");
        // ①：互差严格 180°（对交点定义；容差仅为双精度舍入，不是「近似即可」）
        let gap = (south - north).rem_euclid(360.0);
        assert!(
            (gap - 180.0).abs() < 1e-9,
            "南北交点黄经必须互差 180°，实得 {gap}"
        );
        // 顶层元信息如实登记口径
        assert_eq!(out["nodes"]["included"], json!(true));
        assert_eq!(out["nodes"]["nodeType"], json!("true"));
        assert_eq!(out["nodes"]["source"], json!("swiss-ephemeris SE_TRUE_NODE"));
        assert_eq!(out["nodes"]["distDefined"], json!(true));
        assert!(out["nodes"]["distNote"].as_str().unwrap().contains("月球轨道"));
        // 交点不绘轨道（交点不是绕行天体）
        assert!(out["orbits"].get("North Node").is_none());
        assert!(out["orbits"].get("South Node").is_none());
        // ②确定性：同输入必须逐字节同输出（真实星历求值，无隐藏状态/随机/时间依赖）
        let again = compute(&base_params()).expect("重复调用应可算");
        assert_eq!(out, again, "同输入必须同输出（确定性）");
    }

    /// ②金标对照：真交点/平交点分别对齐真实 Swiss 值，且用月球密切轨道独立推导交叉验证。
    #[test]
    fn chart3d_node_longitudes_match_recorded_swiss_goldens() {
        // 平交点：与原版录制值逐位对齐（证明材料正是 Swiss，而不是本地公式）
        let mut mean_params = base_params();
        mean_params["options"] = json!({ "orbitSamples": 24, "nodeType": "mean" });
        let mean_out = compute(&mean_params).unwrap();
        let mean_bodies = nodes_of(&mean_out);
        assert_eq!(mean_bodies.len(), 2);
        for node in &mean_bodies {
            assert_eq!(node["nodeType"], json!("mean"), "{node}");
            assert_eq!(
                node["nodeSource"],
                json!("swiss-ephemeris SE_MEAN_NODE"),
                "{node}"
            );
        }
        let mean_north = lon_of(&mean_bodies, "North Node");
        let mean_south = lon_of(&mean_bodies, "South Node");
        assert!(
            (mean_north - ORACLE_MEAN_NORTH_NODE_LON).abs() < 1e-9,
            "平交点北交点须与原版录制 Swiss 值一致，实得 {mean_north}"
        );
        assert!(
            (mean_south - ORACLE_MEAN_SOUTH_NODE_LON).abs() < 1e-9,
            "平交点南交点须与原版录制 Swiss 值一致，实得 {mean_south}"
        );
        let mean_dist = lon_of_dist(&mean_bodies, "North Node");
        assert!(
            (mean_dist - SWISS_MEAN_NODE_DIST_AU).abs() < 1e-12,
            "平交点距离须为 Swiss 返回的月轨半长轴，实得 {mean_dist}"
        );

        // 真交点：与 Swiss SE_TRUE_NODE 记录值一致，且**不等于**平交点（证明不是平均运动冒充）
        let true_out = compute(&base_params()).unwrap();
        let true_bodies = nodes_of(&true_out);
        let true_north = lon_of(&true_bodies, "North Node");
        assert!(
            (true_north - SWISS_TRUE_NORTH_NODE_LON).abs() < 1e-9,
            "真交点北交点须与 Swiss SE_TRUE_NODE 记录值一致，实得 {true_north}"
        );
        let true_minus_mean = (true_north - mean_north).rem_euclid(360.0);
        assert!(
            (0.5..2.5).contains(&true_minus_mean),
            "真交点相对平交点必须有真实摆幅（典型 ±1.5°），实得 {true_minus_mean}"
        );

        // 独立推导（不经过 SE_TRUE_NODE）：月球 ±h 两时刻真实星历位置 → 密切轨道法向 → 升交点黄经
        let session = EphemerisSession::new(None).unwrap();
        let jd = true_out["jd"].as_f64().unwrap();
        let osculating = |h: f64| -> f64 {
            let before = session.planet(jd - h, 1, SWIEPH | SPEED).unwrap();
            let after = session.planet(jd + h, 1, SWIEPH | SPEED).unwrap();
            let vector = |x: &[f64; 6]| -> [f64; 3] {
                let (lon, lat) = (x[0].to_radians(), x[1].to_radians());
                [lat.cos() * lon.cos(), lat.cos() * lon.sin(), lat.sin()]
            };
            let (a, b) = (vector(&before), vector(&after));
            // 轨道角动量 ĥ = r₁ × r₂；升交点方向 = ẑ × ĥ → 黄经 = atan2(h_x, −h_y)
            let hx = a[1] * b[2] - a[2] * b[1];
            let hy = a[2] * b[0] - a[0] * b[2];
            norm360(hx.atan2(-hy).to_degrees())
        };
        for h in [0.01_f64, 0.02, 0.05, 0.1] {
            let derived = osculating(h);
            let delta = ((derived - true_north + 180.0).rem_euclid(360.0) - 180.0).abs();
            assert!(
                delta < 0.001,
                "密切轨道独立推导（h={h}d）应复现真交点：推导 {derived} vs 星历 {true_north}（差 {delta}）"
            );
        }
    }

    /// ③includeNodes=false 时两体不出现；非法 nodeType 与日心模式均显式 fail-closed。
    #[test]
    fn chart3d_include_nodes_false_omits_nodes_and_bad_node_type_is_rejected() {
        let mut off = base_params();
        off["options"] = json!({ "includeNodes": false, "orbitSamples": 24 });
        let off_out = compute(&off).unwrap();
        assert!(
            nodes_of(&off_out).is_empty(),
            "includeNodes=false 时不得出现交点: {:?}",
            nodes_of(&off_out)
        );
        assert_eq!(off_out["nodes"]["included"], json!(false));
        // 关闭原因必须说清是「调用方关闭」，不能误报成日心
        let off_reason = off_out["nodes"]["reason"].as_str().unwrap();
        assert!(off_reason.contains("includeNodes=false"), "{off_reason}");
        // 其余天体不受影响（不是整块丢弃）
        let ids: Vec<&str> = off_out["bodies"]
            .as_array()
            .unwrap()
            .iter()
            .map(|body| body["id"].as_str().unwrap())
            .collect();
        assert!(
            ids.contains(&"Sun") && ids.contains(&"Moon") && ids.contains(&"Pluto"),
            "{ids:?}"
        );
        assert_eq!(ids.len(), 10, "includeMoon=true 时仍是日月+八大行星: {ids:?}");

        // 非法 nodeType：显式报错，不静默回落到任一交点口径
        let mut bad = base_params();
        bad["options"] = json!({ "orbitSamples": 24, "nodeType": "osculating" });
        let err = compute(&bad).expect_err("非法 nodeType 必须报错");
        assert!(err.contains("nodeType"), "{err}");

        // 日心：交点无定义 → 不出，并在 nodes 元信息说明原因（不伪造）
        let mut helio = base_params();
        helio["center"] = json!("helio");
        let helio_out = compute(&helio).unwrap();
        assert!(nodes_of(&helio_out).is_empty(), "日心视角不得出交点");
        assert_eq!(helio_out["nodes"]["included"], json!(false));
        let reason = helio_out["nodes"]["reason"].as_str().unwrap();
        assert!(reason.contains("日心"), "{reason}");
    }
}
