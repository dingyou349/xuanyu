//! `enrich_chart_objects(base, chart, params)`：PerChart 富化管线（19 键）的移植。
//!
//! 覆盖 `astrostudy/perchart.py` 的 `setupPlanets` 富化段 + `setupDignities`：
//!
//! | 键 | Python 位置 | 语义 |
//! |---|---|---|
//! | `oobMode` | `:1371 setupOutOfBounds`（Moon 分支 1380-1388） | \|decl\| 与 1 小时前比较：变大 `going`，否则 `returning` |
//! | `wholeSignHouse`/`joy`/`joyHouse` | `:1475 setupJoy` | 整宫制 `((signIdx-ascSignIdx)%12)+1`；JOY 表 `{Mercury:1,Moon:3,Venus:5,Mars:6,Sun:9,Jupiter:11,Saturn:12}` |
//! | `ofSect` | `:1490 setupSect` | 日木土=昼盘、月金火=夜盘、水星随东西向（`(lon-sunLon+180)%360-180 < 0` 为东出） |
//! | `feral` | `:1450 setupFeral` + `:1430 _feralPtolTargets` | 与其余六政**双向并集**皆无 0/60/90/120/180 相位 → 野逸 |
//! | `apogeeDir`/`numberTrend` | `:1968`/`:1969` | 距速 `distspeed>0` → 趋远地点 `rising` / 数减 `decreasing` |
//! | `lightTrend` | `:1972` | Moon 与太阳黄经差 `<180 → waxing` |
//! | `ruleHouses`/`exaltHouse` | `:2004-2021` | 逐宫判 `ESSENTIAL_DIGNITIES` 的 ruler/exalt（仅七政+三王） |
//! | `score`/`dignities`/`selfDignity`/`isPeregrining`/`governSign`/`governPlanets` | `:2023 setupDignities`（2054-2059） | 必然尊贵、游走、位移 3 宫的 `governSign` 及其宫内星 |
//! | `isVOC` | `planets.py:394`（`dynchart.isVOC`） | 月亮空亡六口径，默认 lilly |
//! | `moonPhase` | `:2062`（`chart.getMoonPhase()`，`flatlib/chart.py:217`） | `(moon-sun)%360` 四分：First/Second/Third/Last Quarter |
use serde_json::{json, Map, Value};

use crate::aspects::{self, Obj};
use crate::dignities::{self, sign_index, SEVEN_PLANETS as SEVEN};
const OUTER: [&str; 3] = ["Uranus", "Neptune", "Pluto"];

/// `setupJoy` 的 JOY 表。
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

/// `swe` 体号（`setupPlanets` 的 `_SWE_BODY`，仅七政）。
fn swe_body(id: &str) -> Option<i32> {
    Some(match id {
        "Sun" => 0,
        "Moon" => 1,
        "Mercury" => 2,
        "Venus" => 3,
        "Mars" => 4,
        "Jupiter" => 5,
        "Saturn" => 6,
        _ => return None,
    })
}

use crate::PerChart;

/// `takePlanetDignity` 的 `dignities` dict 形状（键序 = `essential.getInfo` 插入序）。
fn dignities_object(info: &[(&'static str, Option<&'static str>)]) -> Value {
    let mut out = Map::new();
    for (key, owner) in info {
        out.insert((*key).to_string(), json!(owner));
    }
    Value::Object(out)
}

/// Python `flatlib/chart.py:217 getMoonPhase`。
fn moon_phase(sun_lon: f64, moon_lon: f64) -> &'static str {
    let dist = (moon_lon - sun_lon).rem_euclid(360.0);
    if dist < 90.0 {
        "First Quarter"
    } else if dist < 180.0 {
        "Second Quarter"
    } else if dist < 270.0 {
        "Third Quarter"
    } else {
        "Last Quarter"
    }
}

fn obj_of<'a>(objs: &'a [Obj], id: &str) -> Option<&'a Obj> {
    objs.iter().find(|o| o.id == id)
}

/// `chartdynamics._vocPairOrb`（v3.16.0）。
fn voc_pair_orb(obj: &Obj, other: &Obj, angle: f64, policy: &aspects::OrbPolicy) -> f64 {
    match policy.mode {
        "wholeSign" | "wholeSignMoiety" => 0.0,
        "byAspect" => aspects::BY_ASPECT_ORBS
            .iter()
            .find(|(a, _)| *a == angle as i64)
            .map(|(_, v)| *v)
            .unwrap_or(aspects::MAX_MINOR_ASP_ORB),
        _ => policy.eff_orb(obj).max(policy.eff_orb(other)),
    }
}

/// `chartdynamics.vocAllModes`（v3.16.0）：六口径 × [只计七政, 加计三王星]，随盘下发并同时驱动 `isVOC`。
fn moon_voc_all_modes(
    moon: &Obj,
    objs: &[Obj],
    policy: &aspects::OrbPolicy,
    simple_asp: bool,
) -> Map<String, Value> {
    let remain = 30.0 - moon.signlon;
    let exempt = ["Taurus", "Cancer", "Sagittarius", "Pisces"].contains(&moon.sign.as_str());
    let mut classic_arr = [false, false];
    let mut by_orb_arr = [false, false];
    let mut by_sign_perfect_arr = [false, false];
    let mut by_sign_orb_arr = [false, false];
    let mut kenodromia_arr = [false, false];
    let mut exempt4_arr = [false, false];

    for (i, include_outer) in [false, true].into_iter().enumerate() {
        let mut targets: Vec<&str> = SEVEN.iter().copied().filter(|id| *id != "Moon").collect();
        if include_outer {
            targets.extend(OUTER.iter().copied());
        }
        let mut app: Vec<(f64, &'static str)> = Vec::new();
        let mut arcs: Vec<(f64, f64)> = Vec::new();
        let vm = moon.lonspeed;
        for tid in targets {
            let Some(other) = obj_of(objs, tid) else { continue };
            if let Some(hit) = aspects::voc_applying_pair(moon, other, policy, simple_asp) {
                app.push(hit);
            }
            let vt = other.lonspeed;
            let rel = vm - vt;
            let scale = if vm > 0.0 && rel > 1e-6 {
                Some(vm / rel)
            } else if vm <= 0.0 {
                Some(1.0)
            } else {
                None
            };
            if let Some(sc) = scale {
                for a in aspects::MAJOR_ASPECTS {
                    let l = voc_pair_orb(moon, other, a, policy);
                    for pt in [(other.lon - a).rem_euclid(360.0), (other.lon + a).rem_euclid(360.0)] {
                        let x = (pt - moon.lon).rem_euclid(360.0);
                        if x > 1e-9 {
                            arcs.push((x * sc, l * sc));
                        }
                    }
                }
            }
        }
        let classic = app.is_empty();
        let exact_now = app.iter().any(|(_, m)| *m == "Exact");
        classic_arr[i] = classic;
        exempt4_arr[i] = classic && !exempt;
        by_orb_arr[i] = !app.iter().any(|(o, _)| *o <= 12.5);
        by_sign_perfect_arr[i] = !exact_now && !arcs.iter().any(|(x, _)| *x <= remain + 1e-9);
        kenodromia_arr[i] = !exact_now && !arcs.iter().any(|(x, _)| *x <= 30.0 + 1e-9);
        by_sign_orb_arr[i] = classic && !arcs.iter().any(|(x, l)| *x - *l <= remain + 1e-9);
    }

    let mut out = Map::new();
    out.insert("classic".into(), json!(classic_arr));
    out.insert("by_orb".into(), json!(by_orb_arr));
    out.insert("by_sign_perfect".into(), json!(by_sign_perfect_arr));
    out.insert("by_sign_orb".into(), json!(by_sign_orb_arr));
    out.insert("kenodromia".into(), json!(kenodromia_arr));
    out.insert("exempt4".into(), json!(exempt4_arr));
    out
}

fn moon_is_voc_from_modes(modes: &Map<String, Value>, mode: Option<&str>, include_outer: bool) -> bool {
    let key = match mode {
        Some(k @ ("classic" | "by_orb" | "by_sign_perfect" | "by_sign_orb" | "kenodromia" | "exempt4")) => k,
        _ => "classic",
    };
    let idx = if include_outer { 1 } else { 0 };
    modes
        .get(key)
        .and_then(Value::as_array)
        .and_then(|arr| arr.get(idx))
        .and_then(Value::as_bool)
        .unwrap_or(false)
}

/// 对任意 chart（含旋转/派生后）跑富化管线，返回 19 键已补齐的 objects 数组。
///
/// `base` 提供与位置无关的东西（`jd`、`isDiurnal`、星历会话所需的出生时刻）；
/// 与**目标 chart 位置**相关的量（`ascSignIdx`、各星 `sign/signlon/lon`）一律由 `chart` 现算，
/// 因此「先旋转、再富化」成立（反向会把 lon 派生字段算错）。
pub fn enrich_chart_objects(base: &PerChart, chart: &Value, params: &Value) -> Result<Vec<Value>, String> {
    // 目标盘既可是 `PerChart.chart`（含 `objects` 顶层键），也可是 `{"chart": {...}}` 包一层。
    let objects = chart["chart"]["objects"]
        .as_array()
        .or_else(|| chart["objects"].as_array())
        .cloned()
        .ok_or_else(|| "enrich_chart_objects: 目标盘缺少 objects".to_string())?;
    let objs = aspects::objs_of(&objects);
    let _tradition = dignities::truthy(params.get("tradition"));
    let is_diurnal = chart["isDiurnal"]
        .as_bool()
        .or_else(|| chart["chart"]["isDiurnal"].as_bool())
        .or_else(|| base.chart()["isDiurnal"].as_bool())
        .unwrap_or(false);
    let sun_lon = obj_of(&objs, "Sun").map(|o| o.lon).unwrap_or(0.0);
    let asc_sign_idx = obj_of(&objs, "Asc")
        .and_then(|o| sign_index(&o.sign))
        .unwrap_or(0);
    let jd = base.jd();
    let session = xuanyu_ephe::EphemerisSession::new(None).ok();
    // 请求级尊贵口径（`perchart.py:762-802 push_classical_request` 的 terms/trip/exalt/scores 四族）。
    // **只用于 `setupDignities`**：`ruleHouses`/`exaltHouse` 在参考侧读模块静态表
    // （`perchart.py:2008-2009 tables.ESSENTIAL_DIGNITIES`），不受任何 push 影响，故那里继续用
    // `dignities::get_info` 的默认口径。
    let dignity_ctx = dignities::DignityContext::from_params(params, is_diurnal);
    // 相位轨制同样是请求级（`aspects.py:47-70`）；构造期在古典临界区内（`webchartsrv.py:287`）。
    let orb_policy = aspects::OrbPolicy::from_params(params);
    let simple_asp = dignities::truthy(params.get("simpleAsp"));
    // ChartDynamics.validAspects(lilly) scans LIST_ALL_POINTS and chart.pars,
    // which Python stores separately from chart.objects. The latter also
    // contains midpoint objects that are not in that scan list. Synastry and
    // harmonic transformations relocate `lots` before reinit, so use the
    // current chart snapshot rather than re-deriving the parts from planets.
    let mut voc_objs = objs.clone();
    if let Some(lots) = base.chart()["lots"].as_array() {
        voc_objs.extend(aspects::objs_of(lots));
    }

    // 七政经度（`_sevenLons`）与 feral 的目标集。
    let seven: Vec<&Obj> = SEVEN.iter().filter_map(|id| obj_of(&objs, id)).collect();
    let mut feral_targets: std::collections::HashMap<String, Vec<String>> = Default::default();
    {
        // 【旧核心缓存缺陷，必须复刻】Python `setupFeral` 走 `_feralPtolTargets`，其结果缓存在
        // `self._feralAspCache`（`perchart.py:1433-1447`），而 `reinit()`（`:1311-1326`）**不清该缓存**
        // ⇒ 首次构造期（本命黄经，`__init__`→`reinit`→`setupPlanets`）算出的「谁与谁成托勒密相位」
        // 一直被后续 reinit 复用。调波盘/龙盘 `apply()` 改完 lon 再 reinit 时，`feral` 仍按**本命**相位集判定。
        // 金标实测：harmonic b01/b01-n5/b01-n7/b01-h12/b01-n360/b01-sid 的七政 `feral`
        // 与 astrology b01 的本命值**逐星相同**（即便 warped 黄经已差很远）。
        // ⇒ 目标集必须用构造期黄经快照（`PerChart::initial_lons`）而不是目标盘当前黄经。
        let natal_lons: std::collections::HashMap<&str, f64> = base
            .initial_lons()
            .iter()
            .map(|(id, lon)| (id.as_str(), *lon))
            .collect();
        let natal_objs: Vec<Obj> = objs
            .iter()
            .map(|o| match natal_lons.get(o.id.as_str()) {
                Some(lon) => {
                    // Whole-sign policies inspect sign as well as longitude.
                    // Relocation changes both, but the source's cached natal
                    // aspect targets must use the original sign and degree.
                    let natal_lon = lon.rem_euclid(360.0);
                    let sign_index = (natal_lon / 30.0).floor() as usize;
                    Obj { lon: *lon, sign: dignities::SIGN_LIST[sign_index].to_string(),
                          signlon: natal_lon % 30.0, ..o.clone() }
                }
                None => o.clone(),
            })
            .collect();
        // `validAspects` 在 `excludeVirtualPnt=False` 时扫全点集；这里用目标盘全部 objects 近似
        // （阿拉伯点不在 objects 内，差异仅在「月亮与阿拉伯点」的极端情形，实测金标未触发）。
        let scan: Vec<String> = natal_objs.iter().map(|o| o.id.clone()).collect();
        for o in &seven {
            let buckets = aspects::aspects_by_cat_scan(
                &natal_objs,
                &o.id,
                &aspects::MAJOR_ASPECTS,
                &scan,
                &orb_policy,
                simple_asp,
            );
            let mut targets = Vec::new();
            for cat in ["Exact", "Applicative", "Separative"] {
                if let Some(Value::Array(list)) = buckets.get(cat) {
                    for a in list {
                        if let Some(id) = a["id"].as_str() {
                            targets.push(id.to_string());
                        }
                    }
                }
            }
            feral_targets.insert(o.id.clone(), targets);
        }
    }

    // `signplanets`（setupDignities 前置）：10 星的星座归属。
    let mut sign_planets: std::collections::HashMap<String, Vec<String>> = Default::default();
    for id in SEVEN.iter().chain(OUTER.iter()) {
        if let Some(o) = obj_of(&objs, id) {
            sign_planets.entry(o.sign.clone()).or_default().push((*id).to_string());
        }
    }

    let mut result: Vec<Value> = Vec::with_capacity(objects.len());
    for (idx, original) in objects.iter().enumerate() {
        let Some(obj) = objs.get(idx) else {
            result.push(original.clone());
            continue;
        };
        let mut out = original.as_object().cloned().unwrap_or_default();
        let id = obj.id.as_str();
        let is_seven = SEVEN.contains(&id);
        let is_planet10 = is_seven || OUTER.contains(&id);

        // ── setupOutOfBounds 的 Moon 附加项 ──
        if id == "Moon" {
            let mut mode = Value::Null;
            if let Some(session) = &session {
                let eq_flag = xuanyu_ephe::SWIEPH | xuanyu_ephe::EQUATORIAL;
                let now = session.planet(jd, 1, eq_flag).ok().map(|p| p[1].abs());
                let prev = session.planet(jd - 1.0 / 24.0, 1, eq_flag).ok().map(|p| p[1].abs());
                if let (Some(a), Some(b)) = (now, prev) {
                    mode = json!(if a > b { "going" } else { "returning" });
                }
            }
            out.insert("oobMode".into(), mode);
        }

        // ── setupJoy / setupSect / setupFeral（七政） ──
        if is_seven {
            if let Some(j) = joy_house(id) {
                let psidx = sign_index(&obj.sign).unwrap_or(0) as i64;
                let wsh = (psidx - asc_sign_idx as i64).rem_euclid(12) + 1;
                out.insert("wholeSignHouse".into(), json!(wsh));
                out.insert("joy".into(), json!(wsh == j));
                out.insert("joyHouse".into(), json!(j));
            }
            let of_sect = if ["Sun", "Jupiter", "Saturn"].contains(&id) {
                is_diurnal
            } else if ["Moon", "Venus", "Mars"].contains(&id) {
                !is_diurnal
            } else {
                // Mercury：东出为日间
                let oriental = ((obj.lon - sun_lon + 180.0).rem_euclid(360.0)) - 180.0 < 0.0;
                oriental == is_diurnal
            };
            out.insert("ofSect".into(), json!(of_sect));
            // feral：双向并集
            let mut feral = true;
            let mine = feral_targets.get(id).cloned().unwrap_or_default();
            for q in &seven {
                if q.id == id {
                    continue;
                }
                if mine.contains(&q.id) {
                    feral = false;
                    break;
                }
                let theirs = feral_targets.get(&q.id).cloned().unwrap_or_default();
                if theirs.contains(&id.to_string()) {
                    feral = false;
                    break;
                }
            }
            out.insert("feral".into(), json!(feral));
        }

        // ── apogeeDir / numberTrend / lightTrend（distspeed） ──
        if let Some(session) = &session {
            if let Some(body) = swe_body(id) {
                if let Ok(p) = session.planet(jd, body, xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED) {
                    let distspeed = p[5];
                    out.insert("apogeeDir".into(), json!(if distspeed > 0.0 { "rising" } else { "falling" }));
                    out.insert(
                        "numberTrend".into(),
                        json!(if distspeed > 0.0 { "decreasing" } else { "increasing" }),
                    );
                    if id == "Moon" {
                        let elong = (obj.lon - sun_lon).rem_euclid(360.0);
                        out.insert("lightTrend".into(), json!(if elong < 180.0 { "waxing" } else { "waning" }));
                    }
                }
            }
        }

        // ── ruleHouses / exaltHouse（七政+三王） ──
        if is_planet10 {
            {
                let mut rule: Vec<String> = Vec::new();
                let mut exalt: Option<String> = None;
                // Python `perchart.py:2004-2021`：从 **Asc 所在星座** 起算十二宫（整宫制）。
                for i in 0..12 {
                    let sign = dignities::SIGN_LIST[(asc_sign_idx + i) % 12];
                    let info = dignities::get_info(sign, 0.0);
                    let ruler = info.iter().find(|(k, _)| *k == "ruler").and_then(|(_, v)| *v);
                    let ex = info.iter().find(|(k, _)| *k == "exalt").and_then(|(_, v)| *v);
                    let house_id = format!("House{}", i + 1);
                    if ex == Some(id) {
                        exalt = Some(house_id.clone());
                    }
                    if ruler == Some(id) {
                        rule.push(house_id);
                    }
                }
                out.insert("ruleHouses".into(), json!(rule));
                if let Some(e) = exalt {
                    out.insert("exaltHouse".into(), json!(e));
                }
            }
        }

        // ── setupDignities（10 星；Moon 另加 isVOC/moonPhase） ──
        if is_planet10 {
            let info = dignity_ctx.get_info(&obj.sign, obj.signlon);
            out.insert("score".into(), json!(dignity_ctx.score(id, &obj.sign, obj.signlon)));
            out.insert("dignities".into(), dignities_object(&info));
            out.insert(
                "selfDignity".into(),
                json!(dignities::take_planet_dignity(id, &info)),
            );
            out.insert(
                "isPeregrining".into(),
                json!(dignity_ctx.is_peregrine(id, &obj.sign, obj.signlon)),
            );
            if let Some(sidx) = sign_index(&obj.sign) {
                let govsign = dignities::SIGN_LIST[(sidx + 9) % 12];
                out.insert("governSign".into(), json!(govsign));
                let govplanets: Vec<String> = sign_planets.get(govsign).cloned().unwrap_or_default();
                out.insert("governPlanets".into(), json!(govplanets));
            }
            if id == "Moon" {
                let mode = params.get("vocMode").and_then(Value::as_str);
                let include_outer = xuanyu_western::western_objects::source_truthy(params.get("vocIncludeOuter"));
                let _ = &voc_objs;
                let vm = moon_voc_all_modes(obj, &objs, &orb_policy, simple_asp);
                out.insert("isVOC".into(), json!(moon_is_voc_from_modes(&vm, mode, include_outer)));
                out.insert("vocModes".into(), Value::Object(vm));
                out.insert("moonPhase".into(), json!(moon_phase(sun_lon, obj.lon)));
            }
        }

        result.push(Value::Object(out));
    }
    Ok(result)
}

/// `ARCUS_VISIONIS`（`perchart.py:341-343`）：可见弧半径（仅五星）。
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

/// 相位/偕日相（`perchart.py:1390-1409 setupPhasis`）。
/// `cazimi = 17'`、`combust = 8.5°`（`:840-841` 缺省）。
fn phasis_fields(id: &str, lon: f64, sun_lon: f64) -> Option<(String, f64)> {
    let arcus = arcus_visionis(id)?;
    let ae = ((lon - sun_lon + 180.0).rem_euclid(360.0) - 180.0).abs();
    let phase = if ae <= 17.0 / 60.0 {
        "cazimi"
    } else if ae < 8.5 {
        "combust"
    } else if ae < arcus {
        "underBeams"
    } else {
        "free"
    };
    Some((phase.to_string(), (ae * 1000.0).round() / 1000.0))
}

/// `phasisEvent`（`perchart.py:1406-1426 setupPhasis` + `_phasis_event`）。
///
/// 语义：**只有**当 `|ae - arcus| <= 5°`（落可见弧边界窗）时才查 Swiss `swe_heliacal_ut`
/// （注释原文：heliacal 昂贵，远离边界无意义）；从 `birth_jd - 15` 起搜索
/// `HELIACAL_RISING`(1) 与 `HELIACAL_SETTING`(2)，任一事件与出生时刻相差 ≤7 天
/// 即返回 `morningRising` / `eveningSetting`（先升后没，命中即返）。任何异常 → `None`
/// （Python 是 `try/except: pass`，宁漏不错）。
///
/// 参数口径逐字对齐：`geopos = [pos.lon, pos.lat, 0.0]`、`atmo = [1013.25, 15.0, 40.0, 0.25]`、
/// `observer = [36.0, 1.0, 0.0, 0.0, 0.0, 0.0]`、`flag = SWIEPH | HELFLAG_HIGH_PRECISION(256)`。
fn phasis_event(base: &PerChart, id: &str, lon: f64, sun_lon: f64) -> Option<&'static str> {
    let arcus = arcus_visionis(id)?;
    let ae = ((lon - sun_lon + 180.0).rem_euclid(360.0) - 180.0).abs();
    if (ae - arcus).abs() > 5.0 { return None; }
    let jd = base.jd();
    let (lat, geo_lon) = base.position();
    // 会话必须在块内即建即销：`EphemerisSession::new` 持进程级 `SESSION_LOCK`。
    let session = xuanyu_ephe::EphemerisSession::new(None).ok()?;
    xuanyu_western::source_phasis::event(&session, jd, lat, geo_lon, id, lon, sun_lon)
}

/// 本命 objects 的最终形状：**按对象类别给键**（各 key 数即金标实测值）。
///
/// | 类别 | 键数 | 额外键 |
/// |---|---|---|
/// | 四轴 | 16 | 角度序列化器（`chinese::serialize_angle`） |
/// | 中点 MoonSun/SaturnMars/JupiterVenus | 31 | 基线去掉 `raspeed/declspeed` |
/// | 阿拉伯点 Pars Fortuna | 30 | 基线去掉 `meanSpeed/aboveHorizon/hayyiz` |
/// | 七政五星（Mercury/Venus/Mars/Jupiter/Saturn） | 51 | 15 富化键 + `phase/phasisElong/phasisEvent` |
/// | Sun | 48 | 15 富化键（无 phasis 三键） |
/// | Moon | 52 | 15 富化键 + `oobMode/lightTrend/isVOC/moonPhase` |
/// | 外行星 Uranus/Neptune/Pluto | 40 | 7 尊贵键（无 joy/ofSect/feral 等） |
/// | Intp_Apog/Dark Moon/Juno | 33+1 | 燃烧之路内追加 `isViaCombust` |
pub fn enriched_objects(base: &PerChart) -> Result<Value, String> {
    let objects = base.chart()["chart"]["objects"]
        .as_array()
        .cloned()
        .ok_or_else(|| "enriched_objects: 本命盘无星体列表".to_string())?;
    let objs = aspects::objs_of(&objects);
    // 构造期黄经快照：`setupSpecial` 的 `isViaCombust/isViaRepression` 是「只置不清」的属性，
    // `reinit()` 再跑也只是再置一次（`perchart.py:1364-1369`），故最终值 = 构造期命中 ∪ 当前黄经命中。
    // 调波/龙盘先改 lon 再 reinit ⇒ 金标里两批标记同时存在（如 harmonic b01 Intp_Apog 当前 121.888°、
    // 本命 213.54°，标记为 true；Chiron/MoonSun 只在 warped 命中时才 true）。
    let initial_lons: std::collections::HashMap<&str, f64> = base
        .initial_lons()
        .iter()
        .map(|(id, lon)| (id.as_str(), *lon))
        .collect();
    let is_diurnal = base.chart()["isDiurnal"].as_bool().unwrap_or(false);
    let natal_horizon = base.chart()["chart"]["houses"].as_array()
        .is_some_and(|houses| houses.iter().any(|house| house["hsysDerived"] == "wholeFromAsc"));
    let via_combusta = crate::chinese::ViaCombusta::from_params(base.params());
    // 1) 33 键基线（12 富化键 + su/mansion/antiscia；角点走 16 键序列化器）
    let base33: Vec<Value> = {
        let params = base.params();
        let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(params);
        let mode = xuanyu_ephe::chart_parameters::ayanamsa(params).1;
        let ep = xuanyu_ephe::EphemerisSession::new(if sidereal { Some(mode) } else { None })?;
        let true_eps = ep.planet(base.jd(), -1, xuanyu_ephe::SWIEPH)?[0];
        let eps = crate::enriched::round4(true_eps);
        let offset = if sidereal { ep.apparent_ayanamsa(base.jd(), xuanyu_ephe::SWIEPH)? } else { 0.0 };
        let turn = if base.position().0 < 0.0
            && xuanyu_western::western_objects::source_truthy(params.get("southchart")) {180.0} else {0.0};
        let mc_lon = objs.iter().find(|o| o.id == "MC").map(|o| o.lon).unwrap_or(0.0);
        let physical_mc = if natal_horizon { initial_lons.get("MC").copied().unwrap_or(mc_lon) } else { mc_lon };
        let mc_ra = ep.transform_coordinates((physical_mc + turn + offset).rem_euclid(360.0), 0.0, -true_eps)[0];
        objects.iter().map(|o| {
            let natal = initial_lons.get(o["id"].as_str().unwrap_or("")).copied();
            let mut enriched = crate::enriched::enriched_object(
                o, mc_ra, base.position().0, eps, is_diurnal, natal, via_combusta,
            );
            // reinit_derived freezes natal horizon flags; keep the derived
            // sign for hayyiz while using natal physical positions here.
            if enriched.get("aboveHorizon").is_some() {
                let physical_lon = if natal_horizon { natal.or_else(|| o["lon"].as_f64()) } else { o["lon"].as_f64() };
                if let Some(lon) = physical_lon {
                    let eq = ep.transform_coordinates((lon + turn + offset).rem_euclid(360.0),
                        o["lat"].as_f64().unwrap_or(0.0), -true_eps);
                    let above = crate::enriched::is_above_horizon(eq[0], eq[1], mc_ra, base.position().0);
                    enriched["aboveHorizon"] = json!(above);
                    enriched["hayyiz"] = json!(crate::enriched::hayyiz(
                        o["id"].as_str().unwrap_or(""), o["sign"].as_str().unwrap_or(""), above, is_diurnal));
                }
            }
            enriched
        }).collect()
    };
    // 2) 19 键富化（复用已验收的 enrich_chart_objects）
    let target = json!({ "objects": base33, "isDiurnal": is_diurnal });
    let params = base.params();
    let mut objs52 = enrich_chart_objects(base, &target, params)?;
    // 3) 按类别裁剪/补齐
    let (base_lat, base_lon) = base.position();
    let sun_lon = objs.iter().find(|o| o.id == "Sun").map(|o| o.lon)
        .or_else(|| base.source_phasis.as_ref()
            .and_then(|cache| cache.solar_lon(base.jd(), base_lat, base_lon)))
        .unwrap_or(0.0);
    for (idx, item) in objs52.iter_mut().enumerate() {
        let Some(obj) = objs.get(idx) else { continue };
        let id = obj.id.as_str();
        let Some(map) = item.as_object_mut() else { continue };
        match id {
            // 中点：基线去掉 raspeed/declspeed
            "MoonSun" | "SaturnMars" | "JupiterVenus" => {
                map.remove("raspeed");
                map.remove("declspeed");
            }
            // 阿拉伯点：不属星体，去掉 meanSpeed/aboveHorizon/hayyiz
            "Pars Fortuna" => {
                map.remove("meanSpeed");
                map.remove("aboveHorizon");
                map.remove("hayyiz");
            }
            _ => {}
        }
        // 五星：相位/偕日相（Sun/Moon 无）
        if let Some((phase, elong)) = phasis_fields(id, obj.lon, sun_lon) {
            map.insert("phase".into(), json!(phase));
            map.insert("phasisElong".into(), json!(elong));
            let (lat, geo_lon) = base.position();
            let event = base.source_phasis.as_ref()
                .and_then(|cache| cache.event(base.jd(), lat, geo_lon, id, obj.lon, sun_lon))
                .unwrap_or_else(|| phasis_event(base, id, obj.lon, sun_lon));
            map.insert("phasisEvent".into(), json!(event));
        }
        // 移动方向（`flatlib/object.py:149-159 movement()`）：
        // **按 `abs(lonspeed) < 0.0003` 判 Stationary**（0 速度的 Pars Fortuna/Purple Clouds/
        // MoonSun/SaturnMars/JupiterVenus 都是 Stationary，**不是 Direct**）；>0 Direct、<0 Retrograde。
        // 角点（Asc/IC/Desc/MC）在 Python 里是 `Generic`，**不带 `movedir` 键**——若引擎给了也删掉。
        if ["Asc", "Desc", "MC", "IC"].contains(&id) {
            map.remove("movedir");
        } else {
            let speed = obj.lonspeed;
            let movedir = if speed.abs() < 0.0003 {
                "Stationary"
            } else if speed > 0.0 {
                "Direct"
            } else {
                "Retrograde"
            };
            map.insert("movedir".into(), json!(movedir));
        }
        // 燃烧之路（`perchart.py:1364-1369 setupSpecial`，对 suobjs 全体生效；角点已在序列化器内处理）。
        // standard 档 = [195,225)；isViaRepression = [178,186)。命中才加键（Python 亦只在为真时赋值）。
        // **只置不清**：需并上构造期黄经命中（见本函数开头的 `initial_lons`）。
        if !["Asc", "Desc", "MC", "IC"].contains(&id) {
            let cur = obj.lon.rem_euclid(360.0);
            let natal = initial_lons.get(id).map(|lon| lon.rem_euclid(360.0));
            let in_any = |(lo, hi): (f64, f64)| {
                (lo..hi).contains(&cur) || natal.map(|n| (lo..hi).contains(&n)).unwrap_or(false)
            };
            if in_any(via_combusta.combusta) {
                map.insert("isViaCombust".into(), Value::Bool(true));
            }
            if in_any(via_combusta.repression) {
                map.insert("isViaRepression".into(), Value::Bool(true));
            }
        }
    }
    // ── `sunPos`：`getAspects` 的**副作用**（`perchart.py:2344-2372 _assignSunPos`）──
    // 关键顺序（金标实测）：`solararc/planetaryarc` 的 `natalChart.chart.objects` **有** `sunPos`，
    // 而同响应的 `result.chart.objects`（pChart 副本，复制发生在 `getAspects` 之前）**没有**。
    // ⇒ 只能加在「本命对象」这一侧；`enrich_chart_objects`（旋转/派生盘）绝不加。
    // 阈值：cazimi = 17′、combust = 8.5°、sunbeams = 17.0°（`perchart.py:837-839`）。
    const LIST_OBJECTS_HAS_SUNPOS: [&'static str; 24] = [
        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
        "Pluto", "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon",
        "Purple Clouds", "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
    ];
    let sun_lon_for_pos = objs.iter().find(|o| o.id == "Sun").map(|o| o.lon).unwrap_or(0.0);
    let threshold = |key, default| params.get(key).and_then(|value| value.as_f64()
        .or_else(|| value.as_bool().map(|b| if b { 1.0 } else { 0.0 }))
        .or_else(|| value.as_str().and_then(|text| text.parse::<f64>().ok())))
        .filter(|value| value.is_finite()).unwrap_or(default);
    let cazimi = threshold("cazimiOrb", 17.0 / 60.0);
    let combust = threshold("combustOrb", 8.5);
    let beams = threshold("underBeamsOrb", 17.0);
    let chariot = crate::dignities::truthy(params.get("combustOwnChariotExempt"));
    let dignity = crate::dignities::DignityContext::from_params(params, is_diurnal);
    for (idx, item) in objs52.iter_mut().enumerate() {
        let Some(obj) = objs.get(idx) else { continue };
        if obj.id == "Sun" || !LIST_OBJECTS_HAS_SUNPOS.contains(&obj.id.as_str()) {
            continue;
        }
        let elong = (((obj.lon - sun_lon_for_pos + 180.0).rem_euclid(360.0)) - 180.0).abs();
        let exempt = chariot && dignity.get_info(&obj.sign, obj.signlon).iter().any(|(kind, owner)|
            (*kind == "term" || *kind == if is_diurnal { "dayTrip" } else { "nightTrip" })
                && *owner == Some(obj.id.as_str()));
        let sunpos = if elong < cazimi {
            Some("Cazimi")
        } else if exempt {
            None
        } else if elong >= cazimi && elong < combust {
            Some("Combust")
        } else if elong >= combust && elong < beams {
            Some("Sunbeams")
        } else {
            None
        };
        if let (Some(sp), Some(map)) = (sunpos, item.as_object_mut()) {
            map.insert("sunPos".into(), json!(sp));
        }
    }
    // Flatlib creates pair midpoints even when PerChart.objlists does not
    // include them. setupPlanets enriches only its roster, leaving those
    // implicit objects with GenericObject's eleven fields and two speeds.
    let roster = base.objlists();
    for (item, raw) in objs52.iter_mut().zip(&objects) {
        if raw["type"] == "Middle" && !roster.iter().any(|id| raw["id"] == id.as_str()) {
            let mut basic = raw.clone();
            basic.as_object_mut().unwrap().retain(|key, _| matches!(key.as_str(),
                "id" | "type" | "lon" | "lat" | "ra" | "decl" | "sign" | "signlon" |
                "azimuth" | "altitudeTrue" | "altitudeAppa" | "lonspeed" | "latspeed" |
                "_orbOverride" | "_orbScale"));
            *item = basic;
        }
    }
    // Required luminaries take part in enrichment, then follow the public roster.
    objs52.retain(|object| base.public_object(object["id"].as_str().unwrap_or_default()));
    Ok(Value::Array(objs52))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn point(id: &str, lon: f64, speed: f64) -> Obj {
        let normalized = lon.rem_euclid(360.0);
        Obj {
            id: id.to_owned(), lon: normalized,
            sign: dignities::SIGN_LIST[(normalized / 30.0) as usize].to_owned(),
            signlon: normalized % 30.0, lonspeed: speed, kind: "Planet".to_owned(),
            orb_override: None, orb_scale: None,
        }
    }

    #[test]
    fn voc_geometric_windows_and_outer_planets_follow_source() {
        let moon = point("Moon", 28.0, 13.0);
        let outer = point("Uranus", 35.0, 0.1);
        let objects = vec![moon.clone(), outer];
        let policy = aspects::OrbPolicy::default();
        let modes = moon_voc_all_modes(&moon, &objects, &policy, false);
        let voc = |mode, include| moon_is_voc_from_modes(&modes, Some(mode), include);
        // Seven planets have no target; adding Uranus creates an applying
        // conjunction in the 30-degree window but outside Aries' remaining 2°.
        assert!(voc("kenodromia", false));
        assert!(!voc("kenodromia", true));
        assert!(voc("by_sign_perfect", true));
        assert!(!voc("by_sign_orb", true));
        assert!(!voc("by_orb", true));
        // v3.16.0: classic respects include_outer (7 planets = VOC, 10 planets = not VOC).
        assert!(voc("classic", false));
        assert!(!voc("classic", true));

        let at_boundary = vec![moon.clone(), point("Uranus", 30.0, 0.0)];
        assert!(!moon_is_voc_from_modes(&moon_voc_all_modes(&moon, &at_boundary, &policy, false), Some("by_sign_perfect"), true));
        // With positive target speed, velocity scaling stretches catch-up arc past boundary.
        let moving_boundary = vec![moon.clone(), point("Uranus", 30.0, 0.1)];
        assert!(moon_is_voc_from_modes(&moon_voc_all_modes(&moon, &moving_boundary, &policy, false), Some("by_sign_perfect"), true));
        let past_boundary = vec![moon.clone(), point("Uranus", 30.0001, 0.0)];
        assert!(moon_is_voc_from_modes(&moon_voc_all_modes(&moon, &past_boundary, &policy, false), Some("by_sign_perfect"), true));
        // Exact conjunction now counts as non-VOC in v3.16.0 (`exact_now`).
        let exact = vec![moon.clone(), point("Uranus", 28.0, 0.1)];
        assert!(!moon_is_voc_from_modes(&moon_voc_all_modes(&moon, &exact, &policy, false), Some("kenodromia"), true));
    }

    #[test]
    fn voc_orb_cutoff_exemption_and_unknown_mode_follow_source() {
        let mut moon = point("Moon", 0.0, 13.0);
        moon.orb_scale = Some(2.0);
        let objects = vec![moon.clone(), point("Sun", 14.0, 1.0)];
        let policy = aspects::OrbPolicy::default();
        let modes = moon_voc_all_modes(&moon, &objects, &policy, false);
        assert!(moon_is_voc_from_modes(&modes, Some("by_orb"), false));
        assert!(!moon_is_voc_from_modes(&modes, Some("by_sign_orb"), false));
        assert_eq!(
            moon_is_voc_from_modes(&modes, Some("unknown"), false),
            moon_is_voc_from_modes(&modes, Some("classic"), false)
        );

        let cancer = point("Moon", 91.0, 13.0);
        let alone = vec![cancer.clone()];
        let alone_modes = moon_voc_all_modes(&cancer, &alone, &policy, false);
        assert!(moon_is_voc_from_modes(&alone_modes, Some("classic"), false));
        assert!(!moon_is_voc_from_modes(&alone_modes, Some("exempt4"), false));
    }

    #[test]
    fn joy_table_and_moon_phase_match_python() {
        assert_eq!(joy_house("Sun"), Some(9));
        assert_eq!(joy_house("Saturn"), Some(12));
        assert_eq!(joy_house("Uranus"), None);
        // 月亮 48.3° 领先太阳 → First Quarter
        assert_eq!(moon_phase(317.8626, 6.1768), "First Quarter");
        assert_eq!(moon_phase(0.0, 100.0), "Second Quarter");
        assert_eq!(moon_phase(0.0, 200.0), "Third Quarter");
        assert_eq!(moon_phase(0.0, 350.0), "Last Quarter");
    }
}
