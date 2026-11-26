//! pd_sky_geometry —— 原版主限 3D 天球帧（`astro_predictive_native` 的 `pd_sky_geometry`）。
//!
//! 金标口径（`rust/server-rs/tests/endpoints/predict-native.json.gz` 的 b01–b06 共 6 例）：
//! 普通盘 `Result` 包含 `frame` / `points` / `circles` / `rows`；3.14 南半球读法额外返回 `labelTurn`。
//!
//! - `frame`：`armc`（真 RAMC）、`phi`（地理纬度）、`eps`（当日真黄赤交角）、
//!   `epsMean`（当日平黄赤交角）、`jd`、`pdMethod`、`pdType`、`pdTimeKey`。
//! - `points`：以行 id 为键的点表（`N_*` 本体 + `S_`/`D_`/`N_*` 虚点），每点 7 键
//!   `lon,lat,ra,decl,raZ,declZ,kind`。赤道坐标一律用 `epsMean` 换算：
//!   `ra/decl` 用点自身黄纬，`raZ/declZ` 黄纬取 0。
//! - `circles`：按 `rows` 里应星首次出现顺序去重；四轴优先，其他点按原版
//!   方位法选大圆、黄道子午圈或 Swiss 等世俗位置采样曲线。
//! - `rows`：与 `/predict/pd` 同源同序的主限事件表 `{i,arc,prom,sig,cat,date}`，
//!   本模块不重排、不重算，避免出现第二套排序。
//!
//! 三处易错口径（逐位对照金标确认过）：
//! 1. 虚点黄经：`S_<体>_<asp>` = 本体 + asp、`D_<体>_<asp>` = 本体 − asp、
//!    `N_<体>_180` = 本体 + 180，黄纬一律继承本体；
//! 2. 3.14 的四轴位于黄道上，黄纬为 0；
//! 3. 核族点位使用 `epsMean`，原生 Horosa 方法使用真黄赤交角与恒星岁差。
//!
//! 未覆盖：部分 `pdtype=1/2/3`、`pdFramework=bounds/release` 和传统方法点表
//! 中的恒星/自定义宫始点等，本模块按 `rows` 惰性取点，
//! 解析不到的 id 直接跳过（与原版 3D 点表的防御式 `continue` 同口径），不会伪造坐标。
use horosa_ephe as ephemeris;
use horosa_ephe::chart_parameters;
use serde_json::{json, Map, Value};
#[path = "astro_primary_sphere_samples.rs"]
mod sphere_samples;

const FLAGS: i32 = ephemeris::SWIEPH | ephemeris::SPEED;
const BODIES: [(&str, i32); 11] = [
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
    ("North Node", 11),
];

#[derive(Clone, Copy)]
struct CorePoint {
    lon: f64,
    lat: f64,
}

fn engine_method(method: &str) -> bool {
    ["placidus", "regiomontanus", "campanus", "topocentric"].contains(&method)
}

fn norm(x: f64) -> f64 {
    x.rem_euclid(360.0)
}

fn norm180(x: f64) -> f64 {
    (x + 180.0).rem_euclid(360.0) - 180.0
}

/// 黄道 → 赤道（与瑞士星历 swe_cotrans 同路，逐位可复现）。
fn equatorial(ep: &ephemeris::EphemerisSession, lon: f64, lat: f64, obliquity: f64) -> (f64, f64) {
    let eq = ep.transform_coordinates(lon, lat, -obliquity);
    (norm(eq[0]), eq[1])
}

/// 原版 `_baseDirectionObjectId`：`D_Jupiter_90` → `Jupiter`；不足三段原样返回。
fn base_id(id: &str) -> String {
    let parts: Vec<&str> = id.split('_').collect();
    if parts.len() < 3 {
        return id.to_owned();
    }
    parts[1..parts.len() - 1].join("_").trim().to_owned()
}

/// 原版 `_pd3dKindOf`：只决定前端着色，不参与几何。
fn point_kind(id: &str) -> &'static str {
    let parts: Vec<&str> = id.split('_').collect();
    let prefix = parts.first().copied().unwrap_or("");
    if prefix == "T" {
        return "term";
    }
    if prefix == "A" || prefix == "C" {
        return "antiscia";
    }
    let asp = if parts.len() >= 3 {
        parts[parts.len() - 1].parse::<f64>().unwrap_or(0.0)
    } else {
        0.0
    };
    if prefix == "D" || prefix == "S" || asp.abs() > 1e-9 {
        return "aspect";
    }
    let base = base_id(id);
    if matches!(base.as_str(), "Asc" | "MC" | "Desc" | "IC") {
        return "angle";
    }
    if matches!(base.as_str(), "North Node" | "South Node") {
        return "node";
    }
    if base == "Pars Fortuna" {
        return "lot";
    }
    if base == "Vertex" || base == "Antivertex" {
        return "vertex";
    }
    if base.starts_with("House") {
        return "house";
    }
    if let Some(rest) = base.strip_prefix("Cusp") {
        if !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit()) {
            return "house";
        }
    }
    if crate::astro_primary_direction_original::original_sky_is_star(&base) {
        return "star";
    }
    if base.starts_with("Pars ") {
        return "lot";
    }
    "planet"
}

/// 原版核心点表：常规相位保留本体黄纬；映点与界点是黄道零纬点。
fn point_of(id: &str, core: &[(String, CorePoint)], prom_core: &[(String, CorePoint)], natal: &[(String, CorePoint)], q: &Value, is_diurnal: bool)
    -> Result<Option<CorePoint>, String>
{
    let method = q["pdMethod"].as_str().unwrap_or("core_alchabitius");
    // The installed type-0 sky uses its core/legacy point pool, which only
    // constructs N opposition points. The two engine rows D/S_*_180 remain
    // in the table but cannot be resolved by that pool.
    if q["pdtype"].as_i64().unwrap_or(0) == 0
        && ["zodiacal", "ra_direct"].contains(&resolved_projection(q,method))
        && (id.starts_with("D_") || id.starts_with("S_"))
        && id.ends_with("_180") {
        return Ok(None);
    }
    if method == "horosa_legacy" {
        return legacy_point_of(id, core, natal, q, is_diurnal);
    }
    let sky_engine = if q["pdtype"].as_i64() == Some(1) && q["pdProjection"] == "topocentric" {
        "topocentric"
    } else { method };
    // In 3.13 these worldly tables and their skies use the core point pool;
    // the engine pool is retained only if the legacy method is Topocentric.
    let mundane_core = q["pdtype"].as_i64() == Some(1)
        && ["placidus", "regiomontanus", "campanus", "morinus", "horizontal", "koch"].contains(&resolved_projection(q,method))
        && method != "topocentric";
    let zodiacal_position_circle = q["pdtype"].as_i64().unwrap_or(0) == 0
        && ["regiomontanus", "campanus", "placidus", "topocentric", "placidus_under_pole", "morinus", "horizontal", "koch", "zodiacal", "ra_direct"].contains(&resolved_projection(q,method));
    let field_plane = q["pdtype"].as_i64() == Some(4);
    if engine_method(sky_engine) && !mundane_core && !zodiacal_position_circle && !field_plane {
        return engine_point_of(id, core, prom_core, q, is_diurnal, sky_engine);
    }
    if let Some((_, point)) = core.iter().find(|(name, _)| name.as_str() == id) {
        return Ok(Some(*point));
    }
    if id.starts_with("T_") {
        let legacy = q["pdMethod"].as_str() == Some("horosa_legacy");
        let terms_enabled = q["pdTerms"].as_bool() == Some(true)
            || q["pdTerms"].as_i64().unwrap_or(0) != 0;
        if !legacy && !terms_enabled {
            return Ok(None);
        }
        let variant = if legacy { 0 } else { q["termsVariant"].as_i64()
            .or_else(|| q["termsVariant"].as_str()?.parse::<i64>().ok())
            .unwrap_or(0) };
        return Ok(crate::astro_primary_direction_original::original_term_marker_lon(
            variant, id, q, is_diurnal,
        )?.map(|lon| CorePoint { lon: norm(lon-q["_pdLabelTurn"].as_f64().unwrap_or(0.0)), lat: 0.0 }));
    }
    let parts: Vec<&str> = id.split('_').collect();
    if parts.len() < 3 {
        return Ok(None);
    }
    let Ok(asp) = parts[parts.len() - 1].parse::<f64>() else { return Ok(None); };
    let mother_id = format!("N_{}_0", base_id(id));
    let Some((_, mother)) = prom_core
        .iter()
        .find(|(name, _)| name.as_str() == mother_id.as_str()) else { return Ok(None); };
    let point = match parts[0] {
        "S" | "N" => CorePoint { lon: norm(mother.lon + asp), lat: mother.lat },
        "D" => CorePoint { lon: norm(mother.lon - asp), lat: mother.lat },
        "A" | "PD" if asp == 0.0 => CorePoint { lon: norm(180.0 - mother.lon), lat: 0.0 },
        "C" | "PC" if asp == 0.0 => CorePoint { lon: norm(360.0 - mother.lon), lat: 0.0 },
        _ => return Ok(None),
    };
    Ok(Some(point))
}

/// Flatlib's legacy source uses the unshifted natal objects, their original
/// latitudes, mean node, and two-part A_/C_ identifiers. Its Egyptian terms
/// are always present regardless of the extended-point switches.
fn legacy_point_of(
    id: &str, core: &[(String, CorePoint)], natal: &[(String, CorePoint)], q: &Value, is_diurnal: bool,
) -> Result<Option<CorePoint>, String> {
    if id.starts_with("T_") {
        return Ok(crate::astro_primary_direction_original::original_term_marker_lon(0, id, q, is_diurnal)?
            .map(|lon| CorePoint { lon: norm(lon-q["_pdLabelTurn"].as_f64().unwrap_or(0.0)), lat: 0.0 }));
    }
    let parts: Vec<&str> = id.split('_').collect();
    let (prefix, name, aspect) = match parts.as_slice() {
        [prefix @ ("A" | "C"), name] => (*prefix, *name, 0.0),
        [prefix @ ("N" | "D" | "S"), name, aspect] => {
            let Ok(aspect) = aspect.parse::<f64>() else { return Ok(None); };
            (*prefix, *name, aspect)
        }
        _ => return Ok(None),
    };
    if ["Asc", "MC"].contains(&name) {
        return if prefix == "N" && aspect == 0.0 {
            Ok(core.iter().find(|(key, _)| key == id).map(|(_, p)| *p))
        } else { Ok(None) };
    }
    const LEGACY_OBJECTS: [&str; 15] = [
        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Pars Fortuna",
        "North Node", "South Node", "Dark Moon", "Purple Clouds", "Uranus", "Neptune", "Pluto",
    ];
    if !LEGACY_OBJECTS.contains(&name) { return Ok(None); }
    let Some((_, body)) = natal.iter().find(|(key, _)| key == name) else { return Ok(None); };
    let lon = match prefix {
        "N" if aspect == 0.0 || aspect == 180.0 => body.lon + aspect,
        "D" => body.lon - aspect,
        "S" => body.lon + aspect,
        "A" => 360.0 - body.lon + 180.0,
        "C" => 360.0 - body.lon,
        _ => return Ok(None),
    };
    Ok(Some(CorePoint { lon: norm(lon), lat: body.lat }))
}

/// The explicit pd_engine methods construct a separate point list: their
/// D/S longitude directions are the reverse of flatlib, and zodiacal
/// promissors use zero latitude. Regiomontanus and Campanus preserve the
/// actual latitude only for the seven planetary significators.
fn engine_point_of(
    id: &str, core: &[(String, CorePoint)], prom_core: &[(String, CorePoint)],
    q: &Value, is_diurnal: bool, method: &str,
) -> Result<Option<CorePoint>, String> {
    if id.starts_with("T_") {
        let enabled = q["pdTerms"].as_bool() == Some(true)
            || q["pdTerms"].as_i64().unwrap_or(0) != 0;
        return if enabled {
            Ok(crate::astro_primary_direction_original::original_term_marker_lon(0, id, q, is_diurnal)?
                .map(|lon| CorePoint { lon: norm(lon-q["_pdLabelTurn"].as_f64().unwrap_or(0.0)), lat: 0.0 }))
        } else { Ok(None) };
    }
    let parts: Vec<&str> = id.split('_').collect();
    let [prefix, name, aspect] = parts.as_slice() else { return Ok(None); };
    let Ok(aspect) = aspect.parse::<f64>() else { return Ok(None); };
    if *prefix == "N" && aspect == 0.0 && ["Asc", "MC"].contains(name) {
        return Ok(core.iter().find(|(key, _)| key == id)
            .map(|(_, p)| CorePoint { lon: p.lon, lat: 0.0 }));
    }
    const PROMISSORS: [&str; 10] = [
        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
    ];
    let topocentric_world = method == "topocentric" && q["pdtype"].as_i64() == Some(1);
    if !PROMISSORS.contains(name) && !(topocentric_world && ["North Node","Pars Fortuna"].contains(name)) {
        return Ok(None);
    }
    let Some((_, body)) = core.iter().find(|(key, _)| key == &format!("N_{name}_0")) else {
        return Ok(None);
    };
    let prom_body = prom_core.iter().find(|(key, _)| key == &format!("N_{name}_0"))
        .map(|(_,p)| p).unwrap_or(body);
    let point = match *prefix {
        "N" if aspect == 0.0 => CorePoint {
            lon: body.lon,
            lat: if topocentric_world || (["regiomontanus", "campanus"].contains(&method)
                && !["Uranus", "Neptune", "Pluto"].contains(name)) { body.lat } else { 0.0 },
        },
        "D" if aspect != 0.0 => CorePoint { lon: norm(prom_body.lon + aspect), lat: 0.0 },
        "S" if aspect != 0.0 => CorePoint { lon: norm(prom_body.lon - aspect), lat: 0.0 },
        "A" | "C" if aspect == 0.0 && (q["pdAntiscia"].as_bool() == Some(true)
            || q["pdAntiscia"].as_i64().unwrap_or(0) != 0) => CorePoint {
                lon: norm(if *prefix == "A" { 180.0 - prom_body.lon } else { 360.0 - prom_body.lon }), lat: 0.0,
            },
        _ => return Ok(None),
    };
    Ok(Some(point))
}

/// The original 3D endpoint fills missing term-direction IDs from a separate
/// TermDirection instance. These are unshifted natal longitudes, at zero
/// ecliptic latitude; its term table defaults to Egyptian regardless of the
/// table selected for the event rows.
fn term_fallback_point(
    id: &str, natal: &[(String, f64)], q: &Value, is_diurnal: bool, clockwise: bool,
) -> Result<Option<(CorePoint, &'static str)>, String> {
    if id.starts_with("T_") {
        let boundaries = crate::astro_primary_direction_original::terms_source::term_direction_boundaries(
            0, q, is_diurnal,
        )?;
        for (i, (ruler, sign, start)) in boundaries.iter().enumerate() {
            if id == format!("T_{ruler}_{sign}") {
                let end = if (i + 1) % 5 == 0 {
                    (i / 5 + 1) as f64 * 30.0
                } else {
                    boundaries[i + 1].2
                };
                return Ok(Some((CorePoint {
                    lon: norm((if clockwise { *start } else { end })-q["_pdLabelTurn"].as_f64().unwrap_or(0.0)), lat: 0.0,
                }, "term")));
            }
        }
        return Ok(None);
    }
    let parts: Vec<&str> = id.split('_').collect();
    let (name, prefix, asp) = match parts.as_slice() {
        [prefix @ ("A" | "C"), name] => (*name, *prefix, 0.0),
        [prefix @ ("N" | "D" | "S"), name, asp] => {
            let Ok(asp) = asp.parse::<f64>() else { return Ok(None); };
            (*name, *prefix, asp)
        }
        _ => return Ok(None),
    };
    let Some((_, lon)) = natal.iter().find(|(n, _)| n == name) else { return Ok(None); };
    let (lon, kind) = match prefix {
        "A" => (360.0 - lon + 180.0, "antiscia"),
        "C" => (360.0 - lon, "antiscia"),
        "D" => (lon - asp, "aspect"),
        "S" => (lon + asp, "aspect"),
        _ => (lon + asp, "object"),
    };
    Ok(Some((CorePoint { lon: norm(lon), lat: 0.0 }, kind)))
}

fn circle_type(id: &str, projection: &str, method: &str, has_source: bool) -> &'static str {
    match base_id(id).as_str() {
        "Asc" => "horizon-east",
        "MC" => "meridian",
        "Vertex" => "prime-vertical",
        _ if has_source && sampled_system(projection, method).is_some() => "sampled",
        _ if ["regiomontanus", "campanus"].contains(&projection)
            || ["regiomontanus", "campanus"].contains(&method) => "position-circle",
        _ if projection == "in_zodiaco_lon" || method == "in_zodiaco_lon" => "ecliptic-meridian",
        _ => "hour-circle",
    }
}

/// PerPredict resolves the projection independently from the legacy method;
/// the method remains a fallback for circle selection even if projection is set.
fn resolved_projection<'a>(q: &'a Value, method: &'a str) -> &'a str {
    q["pdProjection"].as_str().filter(|v| !v.is_empty()).unwrap_or(match method {
        "placidus" | "regiomontanus" | "campanus" | "topocentric" | "morinus" |
        "in_zodiaco_lon" | "in_zodiaco_abs" | "horosa_legacy" => method,
        _ => "ptolemy",
    })
}

fn sampled_system<'a>(projection: &'a str, method: &'a str) -> Option<&'a str> {
    let resolve = |v| match v {
        "placidus" | "placidus_under_pole" | "horosa_legacy" => Some("placidus"),
        "topocentric" => Some("topocentric"),
        "horizontal" => Some("horizontal"),
        "koch" => Some("koch"),
        _ => None,
    };
    resolve(projection).or_else(|| resolve(method))
}

/// 取 `/predict/pd` 同源同序的主限表（`pdlist`）。
///
/// 单独成函数只为一件事：调用方必须在**开星历会话之前**调用它，
/// 因为 `astro_primary_direction_original::compute` 内部会 `EphemerisSession::new`，
/// 而 `SESSION_LOCK` 是不可重入的进程级 `Mutex`（`horosa-ephe/src/lib.rs:17`）。
fn directions_pdlist(params: &Value) -> Result<Vec<Value>, String> {
    // PerPredict.getPrimaryDirection3D dispatches its own pdtype branches;
    // the separate Bounds/Release framework dispatch belongs to /predict/pd.
    let mut sky_params = chart_parameters::flatten_options(params)?;
    sky_params["pdFramework"] = json!("aspect");
    let directions = crate::astro_primary_direction_original::compute(&sky_params)?;
    Ok(directions
        .get("pdlist")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default())
}

pub fn compute(params: &Value) -> Result<Value, String> {
    compute_with_event_rows(params, &[])
}

// Internal event-chart resolver: additional rows have already been checked
// against the selected framework's real event table. They contribute only
// point/circle geometry, never rows to the public /predict/pd3d contract.
pub(super) fn compute_with_event_rows(params: &Value, event_rows: &[Value]) -> Result<Value, String> {
    let mut q = chart_parameters::flatten_options(params)?;
    if q.get("date").and_then(Value::as_str).unwrap_or("").is_empty() {
        return Err("主限天球需要真实出生日期，不能使用默认时间".into());
    }
    let time = chart_parameters::chart_time(&q)?;
    let lat = chart_parameters::coordinate(q.get("lat").or_else(|| q.get("latitude")), 0.0, 90.0)?;
    let lon =
        chart_parameters::coordinate(q.get("lon").or_else(|| q.get("longitude")), 0.0, 180.0)?;
    let sidereal = chart_parameters::is_sidereal(&q);
    let (_, sidereal_mode) = chart_parameters::ayanamsa(&q);
    // ⚠️ 主限表必须在本函数建星历会话**之前**算完：`astro_primary_direction_original::compute`
    // 自己也会 `EphemerisSession::new(None)`，而 `horosa-ephe/src/lib.rs:17` 的 `SESSION_LOCK`
    // 是不可重入的进程级 `Mutex` → 在 `ep` 存活期间调用会进程内自锁，测试与端点双双永久挂起
    // （2026-10-23 实测：`golden_b01_frame_points_circles_rows` 卡 > 60s 不返回）。
    let mut pdlist = directions_pdlist(params)?;
    let source_row_count = pdlist.len();
    pdlist.extend_from_slice(event_rows);
    let pd_type = q["pdtype"].as_i64().unwrap_or(0);
    let turned = lat < 0.0 && crate::western_objects::source_truthy(q.get("southchart"));
    // The event table and 3D geometry use the physical sky; only the
    // displayed zodiac labels turn.
    let label_turn = if turned { 180.0 } else { 0.0 };
    if label_turn != 0.0 {
        q["southchart"] = json!(false);
        q["_pdLabelTurn"] = json!(label_turn);
    }
    let southern = turned && label_turn == 0.0;
    let legacy_method = q["pdMethod"].as_str() == Some("horosa_legacy");
    let direct_core_sky = pd_type == 0 && !legacy_method
        && ["zodiacal", "ra_direct", "horosa_legacy"].contains(&q["pdProjection"].as_str().unwrap_or(""));
    let requested = |key:&str, name:&str| q[key].as_array()
        .is_some_and(|items| items.iter().any(|item| item.as_str() == Some(name)));
    let wants_lots = requested("pdSignificators", "Lots") || requested("pdPromissorTypes", "lots");
    let wants_spirit = requested("pdSignificators", "Spirit");
    let wants_sect = (q["pdTruePosition"].as_i64().unwrap_or(0) != 0 || q["pdTruePosition"] == true)
        && ["ptolemy5", "apparent"].contains(&q["sectBuffer"].as_str().unwrap_or(""));
    let station_moon = crate::western_objects::source_truthy(q.get("topocentricMoon"));
    let natal = if pd_type == 2 || pd_type == 3 || legacy_method || wants_lots || wants_spirit || wants_sect || southern || direct_core_sky || station_moon {
        Some(crate::astro_engine::compute_western_chart(&q)?)
    } else { None };
    let natal_points = if let Some(ref natal) = natal {
        let objects = natal["chart"]["objects"].as_array()
            .ok_or("界限向运天球需要真实本命星体")?;
        objects.iter().filter_map(|object| Some((
            object["id"].as_str()?.to_owned(),
            CorePoint { lon: object["lon"].as_f64()?, lat: object["lat"].as_f64().unwrap_or(0.0) },
        ))).collect::<Vec<_>>()
    } else {
        Vec::new()
    };
    let syzygy_lon = if requested("pdSignificators", "Syzygy") {
        Some(crate::astro_predictive_original::calculate("prenatal_syzygy", &q)?["hylegDegree"]
            .as_f64().ok_or("无法求得原版产前朔望黄经")?)
    } else { None };
    let term_natal = if pd_type == 2 || pd_type == 3 {
        const TERM_OBJECTS: [&str; 12] = [
            "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
            "Pars Fortuna", "North Node", "South Node", "Dark Moon", "Purple Clouds",
        ];
        TERM_OBJECTS.iter().filter_map(|name| {
            natal_points.iter().find(|(id, _)| id == name)
                .map(|(_, p)| ((*name).to_owned(), p.lon))
        }).collect::<Vec<_>>()
    } else {
        Vec::new()
    };
    let ep = ephemeris::EphemerisSession::new(if sidereal {
        Some(sidereal_mode)
    } else {
        None
    })?;
    let flags = if sidereal {
        FLAGS | ephemeris::SIDEREAL
    } else {
        FLAGS
    };
    let jd = time.jd;
    // body -1 = ECL_NUT：[0] 真黄赤交角、[1] 平黄赤交角（金标 frame.eps / frame.epsMean）。
    let ecl_nut = ep.planet(jd, -1, FLAGS)?;
    let eps_true = ecl_nut[0];
    let eps_mean = ecl_nut[1];
    // 原版 _core_ascmc 恒取回归口径（无 FLG_SIDEREAL）；本命轴点跟随请求黄道。
    let terrestrial = ep.houses(jd, lat, lon, b'P', 0)?.angles;
    let mut angles = if sidereal {
        ep.houses(jd, lat, lon, b'P', ephemeris::SIDEREAL)?.angles
    } else {
        terrestrial
    };
    if southern {
        angles[0] = norm(angles[0] + 180.0);
        angles[1] = norm(angles[1] + 180.0);
    }
    let armc = norm(terrestrial[2]);
    let axis_lat = 0.0;
    // 原版 perpredict._corePdDeltaTPointMap：2018+ 出生盘按未来纪元校准平移天体，
    // 轴点与 RAMC 仍留在 UT。
    let (year_num, month_num, day_num, _) = ephemeris::reverse_julian_day(jd, true);
    let year = year_num as f64 + (month_num as f64 - 1.0) / 12.0 + (day_num as f64 - 1.0) / 365.25;
    let delta = if year >= 2018.0 {
        let t = year - 2000.0;
        let dt_ref = 42.33232 + 1.390136 * t + 0.0036433 * t * t;
        (dt_ref - ep.delta_t_days(jd) * 86400.0) / 86400.0
    } else {
        0.0
    };
    // 原版 _coreTrueNodeBaseLons 先复位恒星模式再算真交点；其余天体沿用请求 ayanamsa。
    let node_mode = ephemeris::SiderealMode {
        mode: 1,
        t0: 0.0,
        ayan_t0: 0.0,
    };
    let mut core: Vec<(String, CorePoint)> = Vec::new();
    for (name, body_id) in BODIES {
        let node_override = sidereal && body_id == 11;
        let body = if node_override {
            ep.planet_in_sidereal_mode(jd, body_id, flags, node_mode)?
        } else {
            ep.planet(jd, body_id, flags)?
        };
        let shifted = if delta.abs() >= 1e-9 {
            if node_override {
                ep.planet_in_sidereal_mode(jd + delta, body_id, flags, node_mode)?
            } else {
                ep.planet(jd + delta, body_id, flags)?
            }
        } else {
            body
        };
        let natal_point = if ((southern || direct_core_sky) && body_id != 11) || (station_moon && body_id == 1) {
            Some(natal_points.iter().find(|(id,_)| id == name)
                .ok_or_else(|| format!("南半球主限天球缺少本命点 {name}"))?.1)
        } else { None };
        let point_lon = norm(natal_point.map_or(body[0], |p|p.lon) + norm180(shifted[0] - body[0]));
        // 真交点只保留黄经，黄纬按原版强制 0。
        let point_lat = natal_point.map_or(body[1], |p|p.lat) + if body_id == 11 { 0.0 } else { shifted[1] - body[1] };
        core.push((
            format!("N_{name}_0"),
            CorePoint {
                lon: point_lon,
                lat: point_lat,
            },
        ));
    }
    // 福点：昼夜用太阳的本地物理高度判（不拿 ayanamsa 平移后的黄经判）。
    let natal_sun = ep.planet(jd, 0, FLAGS)?;
    let (sun_ra, sun_decl) = equatorial(&ep, natal_sun[0], natal_sun[1], eps_mean);
    let hour_angle = (armc - sun_ra).to_radians();
    let phi = lat.to_radians();
    let dec = sun_decl.to_radians();
    let physical_sun_above = phi.sin() * dec.sin() + phi.cos() * dec.cos() * hour_angle.cos() >= 0.0;
    let sun_above = if southern || direct_core_sky { natal.as_ref().and_then(|chart|chart["isDiurnal"].as_bool()).unwrap_or(physical_sun_above) }
        else { physical_sun_above };
    let sun_lon = core[0].1.lon;
    let moon_lon = core[1].1.lon;
    let fortune_lon = if southern || direct_core_sky {
        let fortune = natal_points.iter().find(|(id,_)| id == "Pars Fortuna").ok_or("南半球主限天球缺少福点")?.1.lon;
        let sun_base = natal_points.iter().find(|(id,_)| id == "Sun").ok_or("缺少太阳")?.1.lon;
        let moon_base = natal_points.iter().find(|(id,_)| id == "Moon").ok_or("缺少月亮")?.1.lon;
        let sun_shift = norm180(sun_lon-sun_base);
        let moon_shift = norm180(moon_lon-moon_base);
        norm(fortune + if sun_above { moon_shift-sun_shift } else { sun_shift-moon_shift })
    } else { norm(if sun_above {
        angles[0] + moon_lon - sun_lon
    } else {
        angles[0] + sun_lon - moon_lon
    }) };
    core.push((
        "N_Pars Fortuna_0".to_owned(),
        CorePoint {
            lon: fortune_lon,
            lat: 0.0,
        },
    ));
    core.push((
        "N_Asc_0".to_owned(),
        CorePoint {
            lon: norm(angles[0]),
            lat: axis_lat,
        },
    ));
    core.push((
        "N_MC_0".to_owned(),
        CorePoint {
            lon: norm(angles[1]),
            lat: axis_lat,
        },
    ));
    // The 3D point pool follows the legacy method, independently of the
    // selected projection. Every core-method pool includes Vertex.
    let pd_method = q["pdMethod"]
        .as_str()
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .unwrap_or("core_alchabitius");
    let projection = resolved_projection(&q, pd_method);
    let field_core = pd_type == 4 && projection != "in_zodiaco_lon";
    let method_frame = match pd_method {
        "meridian" => "meridian", "porphyry" => "porphyry", "equal_ecliptic" => "equal",
        "equal_hour_circle" => "equal_hour_circle", "morinus" => "morinus", _ => "alcabitius",
    };
    let frame = q["pdFrame"].as_str().filter(|s| !s.is_empty()).unwrap_or(method_frame);
    let v313_mundane_alcabitius = pd_type == 1 && projection == "ptolemy" && frame == "alcabitius"
        && !legacy_method && !engine_method(pd_method);
    let v313_mundane_topocentric = pd_type == 1
        && (projection == "topocentric" || pd_method == "topocentric");
    let v313_mundane_placidus = pd_type == 1 && projection == "placidus"
        && !legacy_method && pd_method != "topocentric";
    let v313_mundane_position_circle = pd_type == 1
        && ["regiomontanus", "campanus"].contains(&projection)
        && !legacy_method && pd_method != "topocentric";
    let v313_mundane_new_circles = pd_type == 1
        && ["morinus", "horizontal", "koch"].contains(&projection)
        && !legacy_method && pd_method != "topocentric";
    let v313_zodiacal_position_circle = pd_type == 0
        && ["regiomontanus", "campanus", "placidus", "topocentric", "placidus_under_pole", "morinus", "horizontal", "koch"].contains(&projection) && !legacy_method;
    let v313_zodiacal_direct = pd_type == 0 && ["zodiacal", "ra_direct"].contains(&projection) && !legacy_method;
    // The legacy projection supplies the event rows, but when pdMethod is
    // still core the original sky separately uses its core point list.
    let v313_zodiacal_legacy_core = pd_type == 0 && projection == "horosa_legacy" && !legacy_method;
    let v313_mundane_frame = pd_type == 1 && projection == "ptolemy"
        && ["meridian", "equal_hour_circle", "porphyry", "equal"].contains(&frame)
        && !legacy_method && !engine_method(pd_method);
    // The remaining explicit In Mundo projections use the core world's
    // point pool even when their circle style comes from another projection.
    let mundane_baseline = pd_type == 1 && !legacy_method && !v313_mundane_topocentric
        && !v313_mundane_alcabitius && !v313_mundane_placidus
        && !v313_mundane_position_circle && !v313_mundane_frame && !v313_mundane_new_circles;
    let sky_has_conjunction = q["pdaspects"].as_array().is_none_or(|aspects|
        aspects.is_empty() || aspects.iter().any(|aspect| aspect.as_f64() == Some(0.0)));
    let source_lat = ephemeris::primary_time_key::source_core_coord(q.get("lat").or_else(|| q.get("latitude")), lat);
    let source_lon = ephemeris::primary_time_key::source_core_coord(q.get("lon").or_else(|| q.get("longitude")), lon);
    let source_terrestrial = if (legacy_method || field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || v313_zodiacal_direct || v313_zodiacal_legacy_core) && (source_lat != lat || source_lon != lon) {
        ep.houses(jd, source_lat, source_lon, b'P', 0)?.angles
    } else { terrestrial };
    if v313_mundane_topocentric {
        // Engine point pool starts from the natal mean node, with the
        // source's separately calculated true-node Delta-T displacement.
        let mean = ep.planet(jd, 10, flags)?;
        let true_at = if sidereal { ep.planet_in_sidereal_mode(jd,11,flags,node_mode)? }
                      else { ep.planet(jd,11,flags)? };
        let true_shifted = if delta.abs() >= 1e-9 {
            if sidereal { ep.planet_in_sidereal_mode(jd+delta,11,flags,node_mode)? }
            else { ep.planet(jd+delta,11,flags)? }
        } else { true_at };
        let shift = norm(true_shifted[0]-true_at[0]);
        let shift = if shift > 180.0 { shift-360.0 } else { shift };
        if let Some((_,point)) = core.iter_mut().find(|(id,_)| id == "N_North Node_0") {
            point.lon = norm(mean[0]+shift);
            point.lat = mean[1];
        }
    }
    let mut prom_core = core.clone();
    let mut field_prom_core = core.clone();
    if field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_topocentric || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || v313_zodiacal_direct || v313_zodiacal_legacy_core || ([0,4].contains(&pd_type) && ["ptolemy", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&projection)) {
        let adjustments = crate::astro_primary_direction_original::mundane_alcabitius_v313::PositionAdjustments::new(
            &ep, &q, if field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || v313_zodiacal_direct || v313_zodiacal_legacy_core {source_lat} else {lat},
            if field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || v313_zodiacal_direct || v313_zodiacal_legacy_core {source_lon} else {lon}, jd,
            natal.as_ref().and_then(|chart| chart["isDiurnal"].as_bool()).unwrap_or(sun_above))?;
        for (id, point) in &mut core {
            (point.lon, point.lat) = adjustments.apply(&base_id(id), point.lon, point.lat, false);
        }
        for (id, point) in &mut prom_core {
            (point.lon, point.lat) = adjustments.apply(&base_id(id), point.lon, point.lat, true);
        }
        if field_core {
            let mut field_options=q.clone();
            if q["pdGeometry"] == "classic" { field_options["pdIgnorePromLat"]=json!(false); }
            let field_adjustments = crate::astro_primary_direction_original::mundane_alcabitius_v313::PositionAdjustments::new(
                &ep,&field_options,source_lat,source_lon,jd,
                natal.as_ref().and_then(|chart|chart["isDiurnal"].as_bool()).unwrap_or(sun_above))?;
            for (id,point) in &mut field_prom_core {
                (point.lon,point.lat)=field_adjustments.apply(&base_id(id),point.lon,point.lat,true);
            }
        }
    }
    if !legacy_method && (!engine_method(pd_method) || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_new_circles || v313_zodiacal_position_circle) {
        core.push((
            "N_Vertex_0".to_owned(),
            CorePoint {
                lon: norm(source_terrestrial[3]),
                lat: 0.0,
            },
        ));
    }
    if field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || (pd_type == 0 && ["ptolemy", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&projection) && !legacy_method) {
        // In Mundo emits these axes even when the optional significator list
        // is empty. The 3.13 core point pool constructs them from tropical
        // houses, before the separate optional-point catalogue is consulted.
        for (name, longitude) in [("Desc",source_terrestrial[0]+180.0),
                                  ("IC",source_terrestrial[1]+180.0),
                                  ("Antivertex",source_terrestrial[3]+180.0)] {
            core.push((format!("N_{name}_0"), CorePoint { lon:norm(longitude), lat:0.0 }));
        }
    }
    // Original extra roster sits behind the method-specific point table and
    // ahead of the term-direction fallback. These points do not make the
    // method's own sampled-circle source list.
    let mut extra: Vec<(String, CorePoint)> = Vec::new();
    let mut add_extra = |id:String, lon:f64, point_lat:f64| {
        extra.push((id, CorePoint { lon:norm(lon), lat:point_lat }));
    };
    if requested("pdSignificators", "Desc") {
        add_extra("N_Desc_0".into(), angles[0]+180.0, 0.0);
    }
    if requested("pdSignificators", "IC") {
        add_extra("N_IC_0".into(), angles[1]+180.0, 0.0);
    }
    if let Some(longitude) = syzygy_lon {
        add_extra("N_Syzygy_0".into(), longitude, 0.0);
    }
    if wants_spirit {
        let find = |name:&str| natal_points.iter().find(|(id, _)| id == name).map(|(_, p)| p.lon);
        if let (Some(sun), Some(moon)) = (find("Sun"), find("Moon")) {
            add_extra("N_Spirit_0".into(), if sun_above {
                angles[0]+sun-moon
            } else { angles[0]+moon-sun }, 0.0);
        }
    }
    if requested("pdSignificators", "Cusps") || requested("pdPromissorTypes", "cusps") {
        let frame = q["pdFrame"].as_str().unwrap_or("alcabitius");
        let system = match frame {
            "alcabitius" => b'B', "placidus" => b'P', "regiomontanus" => b'R',
            "campanus" => b'C', "topocentric" => b'T', "meridian" | "equal_hour_circle" => b'X',
            "porphyry" => b'O', "equal" => b'E', "wholesign" => b'W', "morinus" => b'M',
            "koch" => b'K', other => return Err(format!("主限定局 {other} 的宫始点位置尚未实现")),
        };
        let houses = crate::astro_primary_direction_original::original_polar_safe_houses(&ep,jd,lat,lon,system)?;
        for n in [2,3,5,6,8,9,11,12] {
            if requested("pdSignificators", "Cusps") {
                add_extra(format!("N_Cusp{n}_0"), houses.cusps[n-1], 0.0);
            }
            if requested("pdPromissorTypes", "cusps") {
                add_extra(format!("HC_Cusp{n}_0"), houses.cusps[n-1], 0.0);
            }
        }
    }
    if requested("pdSignificators", "Stars") || requested("pdPromissorTypes", "stars") {
        let southern = lat < 0.0 && crate::western_objects::source_truthy(q.get("southchart"));
        for (name, longitude, point_lat) in crate::astro_primary_direction_original::original_sky_stars(
            &ep, jd, southern, sidereal,
        )? {
            if requested("pdSignificators", "Stars") {
                add_extra(format!("N_{name}_0"), longitude, point_lat);
            }
            if requested("pdPromissorTypes", "stars") {
                if pd_type == 1 || field_core || v313_zodiacal_position_circle || v313_zodiacal_direct || (pd_type == 0 && ["ptolemy", "in_zodiaco_lon", "in_zodiaco_abs"].contains(&projection)) {
                    let aspects = q["pdaspects"].as_array().filter(|a| !a.is_empty())
                        .map(|a| a.iter().filter_map(|x| x.as_f64()).collect::<Vec<_>>())
                        .unwrap_or_else(|| vec![0.0,60.0,90.0,120.0,180.0]);
                    for aspect in aspects {
                        let a = aspect.abs();
                        if a < 1e-9 || (a-180.0).abs() < 1e-9 {
                            add_extra(format!("FS_{name}_{a}"), longitude+a, point_lat);
                        } else {
                            add_extra(format!("FSD_{name}_{a}"), longitude-a, point_lat);
                            add_extra(format!("FSS_{name}_{a}"), longitude+a, point_lat);
                        }
                    }
                } else {
                    add_extra(format!("FS_{name}_0"), longitude, point_lat);
                }
            }
        }
    }
    if wants_lots {
        for (name, longitude, point_lat) in crate::astro_primary_direction_original::original_sky_lots(
            natal.as_ref().expect("natal chart was calculated for lots"),
        )? {
            if requested("pdSignificators", "Lots") {
                add_extra(format!("N_{name}_0"), longitude, point_lat);
            }
            if requested("pdPromissorTypes", "lots") {
                add_extra(format!("LT_{name}_0"), longitude, point_lat);
            }
        }
    }
    // 主限表已在本函数开头（建会话之前）取好，见 `directions_pdlist`。
    let mut points = Map::new();
    let mut circles = Map::new();
    let mut rows = Vec::with_capacity(pdlist.len());
    for (index, item) in pdlist.iter().enumerate() {
        let tuple = item.as_array().ok_or("主限表行格式无效")?;
        let arc = tuple
            .first()
            .and_then(Value::as_f64)
            .ok_or("主限表行缺少弧值")?;
        let prom = tuple
            .get(1)
            .and_then(Value::as_str)
            .ok_or("主限表行缺少迫星")?;
        let sig = tuple
            .get(2)
            .and_then(Value::as_str)
            .ok_or("主限表行缺少应星")?;
        let cat = tuple.get(3).and_then(Value::as_str).unwrap_or("Z");
        let date = tuple.get(4).and_then(Value::as_str).unwrap_or("");
        if index < source_row_count {
            rows.push(json!({
                "i": index as u64,
                "arc": arc,
                "prom": prom,
                "sig": sig,
                "cat": cat,
                "date": date,
            }));
        }
        for id in [prom, sig] {
            // Bounds has its own verified term entrances, independent of
            // the aspect-table term switch and its legacy point catalogue.
            let bounds_term = index >= source_row_count && q["pdFramework"] == "bounds" && id.starts_with("T_");
            if points.contains_key(id) && !bounds_term {
                continue;
            }
            // The 3.13 3D pool builds mirrors only from selected conjunction
            // points, even though the In Mundo event table still emits them.
            if (v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles) && !sky_has_conjunction
                && ["A_", "C_", "PD_", "PC_"].iter().any(|prefix| id.starts_with(prefix)) {
                continue;
            }
            let source = if bounds_term {
                let variant=q["termsVariant"].as_i64()
                    .or_else(||q["termsVariant"].as_str()?.parse().ok()).unwrap_or(0);
                crate::astro_primary_direction_original::original_term_marker_lon(
                    variant,id,&q,physical_sun_above)?
                    .map(|lon| (CorePoint{lon:norm(lon-label_turn),lat:0.0},"term"))
            } else {
                point_of(id, &core, &prom_core, &natal_points, &q, sun_above)?
                    .map(|point| (point, point_kind(id)))
            };
            let extra_point = extra.iter().find(|(key, _)| key == id)
                .map(|(_, point)| (*point, point_kind(id)));
            let resolved = if source.is_some() {
                source
            } else if extra_point.is_some() {
                extra_point
            } else if term_natal.is_empty() {
                None
            } else {
                term_fallback_point(id, &term_natal, &q, sun_above, pd_type == 2)?
            };
            let Some((mut point, kind)) = resolved else { continue; };
            // PerPredict overwrites entries in the original core point pool
            // with the calculation's borrowed promissor latitudes. Conjunction
            // IDs can also be significators, and are overwritten there too.
            if field_core && source.is_some() {
                let prefix=id.split('_').next().unwrap_or("");
                let body=base_id(id);
                let ordinary_promissor=BODIES.iter().any(|(name,_)|*name==body) || body=="Pars Fortuna";
                let aspect=id.rsplit('_').next().and_then(|s|s.parse::<f64>().ok());
                let allowed=q["pdaspects"].as_array().filter(|v|!v.is_empty())
                    .map(|a|a.iter().any(|v|v.as_f64()==aspect))
                    .unwrap_or_else(||aspect.is_some_and(|a|[0.0,60.0,90.0,120.0,180.0].contains(&a)));
                if ordinary_promissor && ["N","D","S"].contains(&prefix) && allowed
                    && !(projection=="in_zodiaco_abs" && prefix=="S") {
                    if let Some(prom)=point_of(id,&[],&field_prom_core,&natal_points,&q,sun_above)? {
                        if let Some(beta)=crate::astro_primary_direction_original::field_plane_v313::latitude(
                            &ep,&q,jd,flags,id,&body,prom.lon,prom.lat)? {point.lat=beta;}
                    }
                }
            }
            // Legacy point records now carry physical coordinates from
            // PrimaryDirections.G. Core and fallback points still use the
            // separate mean-obliquity conversion in the reference.
            let is_legacy_point = legacy_method && source.is_some();
            let point_obliquity = if is_legacy_point { eps_true } else { eps_mean };
            let offset = if is_legacy_point && sidereal { ep.apparent_ayanamsa(jd, flags)? } else { 0.0 };
            let (ra, decl) = equatorial(&ep, norm(point.lon+offset), point.lat, point_obliquity);
            let (ra_zero, decl_zero) = equatorial(&ep, norm(point.lon+offset), 0.0, point_obliquity);
            points.insert(
                id.to_owned(),
                json!({
                    "lon": point.lon,
                    "lat": point.lat,
                    "ra": ra,
                    "decl": decl,
                    "raZ": ra_zero,
                    "declZ": decl_zero,
                    "kind": kind,
                }),
            );
        }
        if !circles.contains_key(sig) {
            let source = point_of(sig, &core, &prom_core, &natal_points, &q, sun_above)?;
            let kind = circle_type(sig, projection, pd_method, source.is_some());
            let circle = if kind == "sampled" {
                let mut point = source.expect("sampled circles require an original point");
                if field_core {
                    if let Some(value)=points.get(sig).and_then(|p|p["lat"].as_f64()) {point.lat=value;}
                }
                let system = sampled_system(projection, pd_method).unwrap();
                // Legacy point lists represent Z rows at zero ecliptic latitude.
                let point_lat = if pd_method == "horosa_legacy" { 0.0 } else { point.lat };
                let samples = if (v313_zodiacal_position_circle || field_core || mundane_baseline) && projection=="placidus_under_pole" {
                    sphere_samples::placidus_pole_samples(point.lon,point_lat,
                        norm(source_terrestrial[2]),source_lat,eps_mean)
                } else if v313_mundane_topocentric || ((v313_zodiacal_position_circle || field_core) && projection=="topocentric") {
                    sphere_samples::topocentric_pole_samples(point.lon,point_lat,
                        if v313_zodiacal_position_circle || field_core {norm(source_terrestrial[2])} else {armc},
                        if v313_zodiacal_position_circle || field_core {source_lat} else {lat},eps_mean)
                } else if system=="horizontal" || system=="koch" {
                    sphere_samples::new_pole_samples(point.lon,point_lat,norm(source_terrestrial[2]),
                        source_lat,eps_mean,system)
                } else {
                    sphere_samples::source_samples(&ep, point.lon, point_lat,
                        if legacy_method || mundane_baseline || v313_mundane_placidus || v313_mundane_position_circle || v313_zodiacal_position_circle || v313_zodiacal_legacy_core {norm(source_terrestrial[2])} else {armc},
                        if legacy_method || mundane_baseline || v313_mundane_placidus || v313_mundane_position_circle || v313_zodiacal_position_circle || v313_zodiacal_legacy_core {source_lat} else {lat}, eps_mean, system)
                        .unwrap_or_default()
                };
                json!({"type": kind, "points": samples})
            } else {
                json!({"type": kind})
            };
            circles.insert(sig.to_owned(), circle);
        }
    }
    let pd_time_key = q["pdTimeKey"]
        .as_str()
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .unwrap_or("Ptolemy");
    let mut result = json!({
        "frame": {
            "armc": if legacy_method || field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || v313_zodiacal_direct || v313_zodiacal_legacy_core { norm(source_terrestrial[2]) } else { armc },
            "phi": if legacy_method || field_core || mundane_baseline || v313_mundane_alcabitius || v313_mundane_placidus || v313_mundane_position_circle || v313_mundane_frame || v313_mundane_new_circles || v313_zodiacal_position_circle || v313_zodiacal_direct || v313_zodiacal_legacy_core { source_lat } else { lat },
            "eps": eps_true,
            "epsMean": eps_mean,
            "jd": jd,
            "pdMethod": pd_method,
            "pdType": pd_type,
            "pdTimeKey": pd_time_key,
        },
        "points": Value::Object(points),
        "circles": Value::Object(circles),
        "rows": rows,
    });
    if label_turn != 0.0 { result["labelTurn"] = json!(label_turn); }
    Ok(result)
}

#[cfg(test)]
mod tests {
    #[test]
    fn mundane_explicit_projection_dispatch_matches_v312() {
        let fixture=crate::astro_primary_direction_original::geometry_v314_tests::upgraded_fixture(
            "mundane-projection-dispatch",include_str!("../test-data/mundane-projection-dispatch-v312.json"));
        assert_v313_sky_fixture_cases(fixture.as_array().unwrap().iter(), "3.14 explicit dispatch", Some(9));
    }
    #[test]
    fn mundane_implicit_legacy_dispatch_matches_v314() {
        crate::astro_primary_direction_original::geometry_v314_tests::assert_all_skies("mundane-implicit-legacy");
    }
    #[test]
    fn sidereal_core_and_solar_timekeys_match_v312() {
        let fixture=crate::astro_primary_direction_original::geometry_v314_tests::upgraded_fixture(
            "mundane-sidereal",include_str!("../test-data/mundane-sidereal-v312.json"));
        assert_v313_sky_fixture_cases(fixture.as_array().unwrap().iter(), "3.14 sidereal", Some(19));
        assert_v313_mundane_sky_cases("sidereal");
        assert_placidus_prior_sky_cases("prior-sky-", 7);
    }
    #[test]
    fn sidereal_sky_dates_follow_v313_time_key_table() {
        // The 3.12 geometry arcs formerly used in this test changed in 3.13.
        // The current independent 3D oracle captures every real row and date.
        assert_placidus_prior_sky_cases("prior-dates-", 8);
        assert_v313_mundane_sky_cases("dates");
    }
    #[test]
    fn primary_aspect_selection_follows_v312_source() {
        let fixture=crate::astro_primary_direction_original::geometry_v314_tests::upgraded_fixture(
            "mundane-aspect-selection",include_str!("../test-data/mundane-aspect-selection-v312.json"));
        assert_v313_sky_fixture_cases(fixture.as_array().unwrap().iter(), "3.14 aspects", Some(6));
        assert_v313_mundane_sky_cases("aspects");
    }
    #[test]
    fn mundane_terms_match_request_scoped_v313_source() {
        assert_v313_mundane_sky_cases("terms");
    }

    #[test]
    fn mundane_alcabitius_v313_sky_options_match_source() {
        assert_v313_mundane_sky_cases("options");
    }

    #[test]
    fn mundane_hour_v313_sky_options_match_source() {
        let fixture=crate::astro_primary_direction_original::geometry_v314_tests::upgraded_fixture(
            "primary-mundane-hour",include_str!("../test-data/primary-mundane-hour-v313.json"));
        assert_v313_sky_fixture_cases(fixture["cases"].as_array().unwrap().iter()
            .filter(|case| case.get("points").is_some()), "hour sky", Some(18));
    }

    #[test]
    fn mundane_ecliptic_v313_sky_options_match_source() {
        let fixture=crate::astro_primary_direction_original::geometry_v314_tests::upgraded_fixture(
            "primary-mundane-ecliptic",include_str!("../test-data/primary-mundane-ecliptic-v313.json"));
        assert_v313_sky_fixture_cases(fixture["cases"].as_array().unwrap().iter()
            .filter(|case| case.get("points").is_some()), "ecliptic sky", Some(18));
    }

    fn assert_v313_mundane_sky_cases(group: &str) {
        let fixture=crate::astro_primary_direction_original::geometry_v314_tests::upgraded_fixture(
            "primary-mundane-alcabitius-regression",include_str!("../test-data/primary-mundane-alcabitius-regression-v313.json"));
        assert_v313_sky_fixture_cases(fixture["cases"].as_array().unwrap().iter().filter(|c| c["group"] == group), group, None);
    }

    fn assert_placidus_prior_sky_cases(prefix: &str, expected_count: usize) {
        let fixture=crate::astro_primary_direction_original::geometry_v314_tests::upgraded_fixture(
            "primary-placidus-prior-cases",include_str!("../test-data/primary-placidus-prior-cases-v313.json"));
        assert_v313_sky_fixture_cases(fixture["cases"].as_array().unwrap().iter()
            .filter(|c| c["name"].as_str().unwrap().starts_with(prefix)), prefix, Some(expected_count));
    }

    fn assert_v313_sky_fixture_cases<'a>(cases: impl Iterator<Item = &'a serde_json::Value>, label: &str, expected_count: Option<usize>) {
        let mut count = 0;
        for case in cases {
            count += 1;
            let name = case["name"].as_str().unwrap();
            let actual = super::compute(&case["params"]).expect(name);
            let convert = |rows: &Vec<serde_json::Value>| -> Vec<serde_json::Value> {
                rows.iter().map(|r| if r.is_array() { r.clone() } else {
                    serde_json::json!([r["arc"],r["prom"],r["sig"],r["cat"],r["date"]])
                }).collect()
            };
            let got = convert(actual["rows"].as_array().unwrap());
            let want = convert(case["rows"].as_array().unwrap());
            crate::astro_primary_direction_original::mundane_alcabitius_v313_tests::assert_rows(name, &got, &want);
            let expected_points = case.get("points").or_else(|| case.get("termPoints"));
            if let Some(expected_points) = expected_points {
                let expected = expected_points.as_object().unwrap();
                let points = actual["points"].as_object().unwrap();
                if case.get("points").is_some() {
                    let missing: Vec<_> = expected.keys().filter(|key| !points.contains_key(*key)).collect();
                    let extra: Vec<_> = points.keys().filter(|key| !expected.contains_key(*key)).collect();
                    assert_eq!(points.len(), expected.len(), "{name} point count, missing {missing:?}, extra {extra:?}");
                }
                for (id, want) in expected {
                    let got = &points[id];
                    assert_eq!(got["kind"], want["kind"], "{name} point {id} kind");
                    for field in ["lon", "lat", "ra", "decl", "raZ", "declZ"] {
                        let (got, want) = (got[field].as_f64().expect(id), want[field].as_f64().unwrap());
                        assert!((got - want).abs() < 1e-7, "{name} point {id} {field}: {got} versus {want}");
                    }
                }
            }
            if let Some(expected) = case.get("circles") {
                let expected = expected.as_object().unwrap();
                let circles = actual["circles"].as_object().unwrap();
                assert_eq!(circles.len(), expected.len(), "{name} circle count");
                for (id, want) in expected {
                    let got = &circles[id];
                    assert_eq!(got["type"], want["type"], "{name} circle {id}");
                    if want["type"] == "sampled" {
                        let got_segments = got["points"].as_array().unwrap();
                        let want_segments = want["points"].as_array().unwrap();
                        assert_eq!(got_segments.len(), want_segments.len(), "{name} circle {id} segments");
                        for (got_segment, want_segment) in got_segments.iter().zip(want_segments) {
                            let got_points = got_segment.as_array().unwrap();
                            let want_points = want_segment.as_array().unwrap();
                            assert_eq!(got_points.len(), want_points.len(), "{name} circle {id} samples");
                            for (got_point, want_point) in got_points.iter().zip(want_points) {
                                for field in ["ra", "decl", "lon", "lat"] {
                                    assert!((got_point[field].as_f64().unwrap() - want_point[field].as_f64().unwrap()).abs() < 1e-5,
                                        "{name} circle {id} {field}");
                                }
                            }
                        }
                    }
                }
            }
        }
        assert!(count > 0, "missing {label} source cases");
        if let Some(n) = expected_count { assert_eq!(count, n, "{label} source case count"); }
    }
    use super::*;
    // 金标 b01：1990-01-01 12:00:00 +08:00 / 北纬 39.9 / 东经 116.4 / male，
    // 数值全部取自 rust/server-rs/tests/endpoints/predict-native.json.gz 的
    // b01-pd_sky_geometry（端点比较器是无容差的 f64 相等，这里同口径）。
    fn b01() -> Value {
        json!({
            "date": "1990-01-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 39.9,
            "longitude": 116.4,
            "gender": "male",
        })
    }

    fn number(value: &Value, path: &[&str]) -> f64 {
        let mut node = value;
        for step in path {
            node = &node[*step];
        }
        node.as_f64().expect("金标数值")
    }

    #[test]
    fn golden_b01_frame_points_circles_rows() {
        let out = compute(&b01()).unwrap();
        let mut keys: Vec<&str> = out.as_object().unwrap().keys().map(String::as_str).collect();
        keys.sort_unstable();
        assert_eq!(keys, vec!["circles", "frame", "points", "rows"]);
        assert_eq!(number(&out, &["frame", "armc"]), 276.9509203972028);
        assert_eq!(number(&out, &["frame", "phi"]), 39.9);
        assert_eq!(number(&out, &["frame", "eps"]), 23.442362123789202);
        assert_eq!(number(&out, &["frame", "epsMean"]), 23.440580404912346);
        assert_eq!(number(&out, &["frame", "jd"]), 2447892.6666666665);
        assert_eq!(out["frame"]["pdMethod"], "core_alchabitius");
        assert_eq!(out["frame"]["pdType"], 0);
        assert_eq!(out["frame"]["pdTimeKey"], "Ptolemy");
        assert_eq!(out["points"].as_object().unwrap().len(), 99);
        assert_eq!(out["circles"].as_object().unwrap().len(), 15);
        assert_eq!(out["rows"].as_array().unwrap().len(), 687);
        let asc = &out["points"]["N_Asc_0"];
        assert_eq!(number(asc, &["lon"]), 11.823856520568034);
        assert_eq!(number(asc, &["raZ"]), 10.872329238317846);
        assert_eq!(number(asc, &["declZ"]), 4.675377675485135);
        assert_eq!(asc["kind"], "angle");
        let mc = &out["points"]["N_MC_0"];
        assert_eq!(number(mc, &["lon"]), 276.38214038055395);
        assert_eq!(number(mc, &["raZ"]), 276.9508275916507);
        assert_eq!(number(mc, &["declZ"]), -23.28671259490493);
        // 3.14 makes the axes ecliptic points. Keep the old endpoint capture
        // intact and compare every changed coordinate to the new source.
        let reference=crate::astro_primary_direction_original::geometry_v314_tests::current_case("sky-extra-v314","b01");
        assert_eq!(reference["params"],b01());
        for id in ["N_Asc_0","N_MC_0"] {
            assert_eq!(out["points"][id]["lat"],0.0);
            for key in ["lon","lat","ra","decl","raZ","declZ"] {
                assert!((number(&out["points"][id],&[key])-number(&reference["points"][id],&[key])).abs()<1e-7,
                    "{id} {key} must follow the 3.14 source");
            }
        }
        assert_eq!(number(&out, &["points", "N_Vertex_0", "lon"]), 184.98831017987447);
        assert_eq!(number(&out, &["points", "N_Vertex_0", "lat"]), 0.0);
        assert_eq!(out["points"]["N_Vertex_0"]["kind"], "vertex");
        assert_eq!(number(&out, &["points", "N_North Node_0", "lon"]), 316.86334323207967);
        assert_eq!(number(&out, &["points", "N_North Node_0", "lat"]), 0.0);
        assert_eq!(out["points"]["N_North Node_0"]["kind"], "node");
        assert_eq!(number(&out, &["points", "N_Pars Fortuna_0", "lon"]), 60.13805364522557);
        assert_eq!(out["points"]["N_Pars Fortuna_0"]["kind"], "lot");
        let jupiter = &out["points"]["N_Jupiter_0"];
        assert_eq!(number(jupiter, &["lon"]), 95.19365033765915);
        assert_eq!(number(jupiter, &["lat"]), -0.11779759643045594);
        assert_eq!(number(jupiter, &["ra"]), 95.65288591148565);
        assert_eq!(number(jupiter, &["decl"]), 23.220921024513473);
        assert_eq!(number(jupiter, &["raZ"]), 95.65791297775229);
        assert_eq!(number(jupiter, &["declZ"]), 23.338628074979145);
        let aspect = &out["points"]["S_Jupiter_90"];
        assert_eq!(number(aspect, &["lon"]), 185.19365033765916);
        assert_eq!(number(aspect, &["lat"]), -0.11779759643045594);
        assert_eq!(number(aspect, &["ra"]), 184.72036691852364);
        assert_eq!(number(aspect, &["decl"]), -2.1717862299936903);
        assert_eq!(number(aspect, &["raZ"]), 184.76709798336995);
        assert_eq!(number(aspect, &["declZ"]), -2.063640661802005);
        assert_eq!(aspect["kind"], "aspect");
        let first = &out["rows"][0];
        assert_eq!(first["i"], 0);
        assert_eq!(number(first, &["arc"]), 0.1202187830573962);
        assert_eq!(first["prom"], "S_Neptune_90");
        assert_eq!(first["sig"], "N_Asc_0");
        assert_eq!(first["cat"], "Z");
        assert_eq!(first["date"], "1990-02-14 01:06:59");
        let last = &out["rows"][686];
        assert_eq!(number(last, &["arc"]), -99.88882066627833);
        assert_eq!(last["prom"], "D_North Node_120");
        assert_eq!(last["sig"], "N_Jupiter_0");
        assert_eq!(last["date"], "2089-11-21 14:04:08");
        assert_eq!(out["circles"]["N_Asc_0"]["type"], "horizon-east");
        assert_eq!(out["circles"]["N_MC_0"]["type"], "meridian");
        assert_eq!(out["circles"]["N_Vertex_0"]["type"], "prime-vertical");
        assert_eq!(out["circles"]["N_Jupiter_0"]["type"], "hour-circle");
    }

    #[test]
    fn every_point_has_seven_keys_and_rejects_missing_date() {
        let out = compute(&b01()).unwrap();
        for (id, point) in out["points"].as_object().unwrap() {
            let mut fields: Vec<&str> = point.as_object().unwrap().keys().map(String::as_str).collect();
            fields.sort_unstable();
            assert_eq!(
                fields,
                vec!["decl", "declZ", "kind", "lat", "lon", "ra", "raZ"],
                "点位 {id} 键集不符"
            );
        }
        assert!(compute(&json!({"latitude": 39.9, "longitude": 116.4})).is_err());
    }

    // Independent outputs from the v3.12 Windows PerPredict.getPrimaryDirection3D,
    // 1990-01-01 12:00 +08, Beijing (39.9 N, 116.4 E), 50 years, aspects 0/90.
    // An explicit projection does not change pdMethod's default core point list.
    #[test]
    fn original_projection_selects_the_actual_significator_circle() {
        for (projection, expected) in [
            ("ptolemy", "hour-circle"),
            ("regiomontanus", "position-circle"),
            ("campanus", "position-circle"),
            ("in_zodiaco_lon", "ecliptic-meridian"),
        ] {
            let mut q = b01();
            q["pdYears"] = json!(50);
            q["pdaspects"] = json!([0, 90]);
            q["pdProjection"] = json!(projection);
            q["pdFrame"] = json!("alcabitius");
            let actual = compute(&q).unwrap();
            assert_eq!(actual["circles"]["N_Asc_0"]["type"], "horizon-east");
            assert_eq!(actual["circles"]["N_MC_0"]["type"], "meridian");
            assert_eq!(actual["circles"]["N_Moon_0"]["type"], expected,
                       "projection {projection}");
        }
    }

    #[test]
    fn original_placidus_and_topocentric_return_real_sampled_moon_circle() {
        // Recaptured this exact prior request on 3.13, including all sampled
        // circle segments and their equatorial/ecliptic coordinates.
        for projection in ["placidus", "topocentric"] {
            let mut q = b01();
            q["pdYears"] = json!(50);
            q["pdaspects"] = json!([0, 90]);
            q["pdProjection"] = json!(projection);
            q["pdFrame"] = json!("alcabitius");
            let actual = compute(&q).unwrap();
            crate::astro_primary_direction_original::semiarc_zodiacal_v313_tests::assert_prior_sky(
                &format!("{projection}-sky-projection"), &q, &actual);
        }
    }

    #[test]
    fn original_extended_events_have_their_own_source_point_coordinates() {
        // v3.12 reference: same Beijing chart, aspect set [0, 90],
        // 50 years, antiscia + terms + parallels enabled.
        let mut q = b01();
        q["pdYears"] = json!(50);
        q["pdaspects"] = json!([0, 90]);
        q["pdAntiscia"] = json!(1);
        q["pdTerms"] = json!(1);
        q["pdParallel"] = json!(1);
        let actual = compute(&q).unwrap();
        for (id, lon, lat, kind) in [
            ("A_Venus_0", 233.736947595576, 0.0, "antiscia"),
            ("PD_Venus_0", 233.736947595576, 0.0, "planet"),
            ("PC_Mercury_0", 64.23995668567477, 0.0, "planet"),
            ("T_Mercury_Aries", 12.0, 0.0, "term"),
        ] {
            assert!(actual["rows"].as_array().unwrap().iter().any(|row|
                row["prom"] == id || row["sig"] == id), "fixture row {id}");
            let point = &actual["points"][id];
            assert!(point.is_object(), "missing original source point {id}");
            assert!((number(point, &["lon"]) - lon).abs() < 1e-9, "point {id}");
            assert!((number(point, &["lat"]) - lat).abs() < 1e-9, "point {id}");
            assert_eq!(point["kind"], kind, "point {id}");
        }
    }

    #[test]
    fn original_term_direction_fills_its_natal_points_without_sampling_them() {
        // Independent v3.12 pd3d outputs, Beijing 1990-01-01, aspects [0,90].
        let mut q = b01();
        q["pdYears"] = json!(50);
        q["pdaspects"] = json!([0, 90]);
        q["pdtype"] = json!(2);
        q["pdProjection"] = json!("placidus");
        let actual = compute(&q).unwrap();
        for (id, lon, kind) in [
            ("A_Moon", 211.2113707189481, "antiscia"),
            ("C_Jupiter", 264.80634966234084, "antiscia"),
            ("N_Dark Moon_0", 216.42665354715373, "object"),
            ("D_Dark Moon_90", 126.42665354715373, "aspect"),
            ("N_South Node_0", 138.45263614335977, "object"),
            ("N_Purple Clouds_0", 60.169391662127765, "object"),
        ] {
            let point = &actual["points"][id];
            assert!(point.is_object(), "missing term-direction source point {id}");
            assert!((number(point, &["lon"]) - lon).abs() < 1e-8, "point {id}");
            assert_eq!(number(point, &["lat"]), 0.0, "point {id}");
            assert_eq!(point["kind"], kind, "point {id}");
        }
        assert!(actual["rows"].as_array().unwrap().iter().all(|row|
            actual["points"][row["prom"].as_str().unwrap()].is_object()
                && actual["points"][row["sig"].as_str().unwrap()].is_object()));
        assert_eq!(actual["circles"]["N_Dark Moon_0"]["type"], "hour-circle");
        assert_eq!(actual["circles"]["N_Moon_0"]["type"], "sampled");
    }

    #[test]
    fn original_reverse_term_points_use_fallback_or_core_table_by_source_precedence() {
        let mut q = b01();
        q["pdYears"] = json!(50);
        q["pdaspects"] = json!([0, 90]);
        q["pdtype"] = json!(3);
        q["termsVariant"] = json!(1);
        let fallback = compute(&q).unwrap();
        // The original 3D fallback constructs TermDirection with its default
        // Egyptian table, even though rows use the selected Ptolemaic table.
        assert_eq!(fallback["points"]["T_Mercury_Aries"]["lon"], 20.0);
        assert_eq!(fallback["points"]["T_Jupiter_Aries"]["lon"], 6.0);
        q["pdTerms"] = json!(1);
        let source = compute(&q).unwrap();
        assert_eq!(source["points"]["T_Mercury_Aries"]["lon"], 14.0);
        assert_eq!(source["points"]["T_Jupiter_Aries"]["lon"], 0.0);
    }

    #[test]
    fn original_term_mirror_uses_unshifted_natal_longitude_for_future_birth() {
        let mut q = b01();
        q["date"] = json!("2021/05/06");
        q["pdYears"] = json!(50);
        q["pdaspects"] = json!([0, 90]);
        q["pdtype"] = json!(2);
        let actual = compute(&q).unwrap();
        assert!((number(&actual, &["points", "A_Moon", "lon"]) - 196.38764632193545).abs() < 1e-8);
        assert!((number(&actual, &["points", "N_Moon_0", "lon"]) - 343.6129788374352).abs() < 1e-8);
    }

    #[test]
    fn original_engine_methods_use_their_own_aspect_and_latitude_rules() {
        // Compare the exact explicit method request with 3.13 source rows,
        // point coordinates and sampled position circles.
        for method in ["placidus", "topocentric", "regiomontanus", "campanus"] {
            let mut q = b01();
            q["pdYears"] = json!(50);
            q["pdaspects"] = json!([0, 90]);
            q["pdMethod"] = json!(method);
            q["pdProjection"] = json!(method);
            let actual = compute(&q).unwrap();
            crate::astro_primary_direction_original::semiarc_zodiacal_v313_tests::assert_prior_sky(
                &format!("{method}-sky-method"), &q, &actual);
        }
    }

    #[test]
    fn original_legacy_points_match_v314_true_obliquity_and_mean_nodes() {
        crate::astro_primary_direction_original::geometry_v314_tests::assert_sky("legacy-sky", "b01");
    }

    #[test]
    fn original_explicit_rosters_are_available_for_every_selected_event() {
        let mut q = b01();
        q["pdYears"] = json!(50);
        q["pdaspects"] = json!([0, 90]);
        q["pdSignificators"] = json!(["Desc", "IC", "Spirit", "Syzygy", "Cusps", "Stars", "Lots"]);
        q["pdPromissorTypes"] = json!(["cusps", "stars", "lots"]);
        let actual = compute(&q).unwrap();
        let rows:Vec<Value>=actual["rows"].as_array().unwrap().iter().map(|r|
            json!([r["arc"],r["prom"],r["sig"],r["cat"],r["date"]])).collect();
        crate::astro_primary_direction_original::geometry_v314_tests::assert_current_rows(
            "sky-extra-v314","b01-extra-roster",&q,&rows);
        assert!(actual["rows"].as_array().unwrap().iter().all(|r|
            actual["points"][r["prom"].as_str().unwrap()].is_object()
                && actual["points"][r["sig"].as_str().unwrap()].is_object()));
        for (id, lon, lat, kind) in [
            ("N_Desc_0", 191.82385652056803, 0.0, "angle"),
            ("N_IC_0", 96.38214038055395, 0.0, "angle"),
            ("N_Spirit_0", 323.5096593959105, 0.0, "planet"),
            ("N_Syzygy_0", 276.3677, 0.0, "planet"),
            ("HC_Cusp2_0", 42.00555368267075, 0.0, "house"),
            ("FS_Aldebaran_0", 69.65765213482351, -5.468320108518495, "star"),
            ("LT_Pars Spirit_0", 323.5096593959105, 0.0, "lot"),
        ] {
            let p = &actual["points"][id];
            assert!((number(p, &["lon"]) - lon).abs() < 1e-7, "{id} longitude");
            assert!((number(p, &["lat"]) - lat).abs() < 1e-7, "{id} latitude");
            assert_eq!(p["kind"], kind, "{id}");
        }
    }

    #[test]
    fn original_sky_endpoint_uses_pdtype_even_with_other_frameworks_selected() {
        // getPrimaryDirection3D dispatches ByZ/ByM/TermDirection itself;
        // it does not dispatch the separate Bounds/Release summary tables.
        for framework in ["bounds", "release"] {
            let mut q = b01();
            q["pdYears"] = json!(50);
            q["pdaspects"] = json!([0, 90]);
            q["pdFramework"] = json!(framework);
            let actual = compute(&q).unwrap();
            let rows = actual["rows"].as_array().unwrap();
            assert_eq!(rows.len(), 149, "{framework}");
            assert_eq!(rows[0]["prom"], "S_Neptune_90");
            assert_eq!(rows[0]["sig"], "N_Asc_0");
            assert_eq!(rows[0]["date"], "1990-02-14 01:06:59");
        }
    }
}
