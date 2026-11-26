//! `chart_obj()`：Python `PerChart.getChartObj()`（`perchart.py:2091-2158`）26 键的逐键移植。
//!
//! 键序（金标 `astrology` chart 实测；`nongli` 归契约层，不在本函数）：
//! `zodiacal,date,geo,hsys,houses,objects,nakshatras,siderealAyanamsa,isDiurnal,antiscias,stars,`
//! `orientOccident,displayCoord,fixedStarSu28,fixedStars,signsRA,signsRaDoubingSu28,su28Adjust,`
//! `su28Virtual,beidou,beiji,timerStar,dayerStar,dayofweek,sunRiseTime,sunSetTime`
//!
//! **Java DTO 大小写**：`signsRaDoubingSu28`（小写 a）。
//! 未移植段一律整体 `Err`（列明 Python 行号与缺口），**不用占位值**。
//!
//! 已实现：`zodiacal/date/geo/hsys/houses/objects/nakshatras/siderealAyanamsa/isDiurnal/`
//! `antiscias/orientOccident/displayCoord/signsRA/dayofweek`。
use serde_json::{json, Map, Value};

use crate::aspects::Obj;
use crate::PerChart;

/// `perchart.py:40-42 dayofweekStr` 的**周一基**投影（Python 表是 0=周日基，见 `dayer.rs` 注释）。
const DAYOFWEEK_STR: [&str; 7] = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/// `date.dayofweek()`：`JDN % 7`（0=周一；JDN 2447893 = 1990-01-01 周一）。
fn day_of_week(jdn: i64) -> &'static str {
    DAYOFWEEK_STR[jdn.rem_euclid(7) as usize]
}

/// `getSignsRA()`（`perchart.py:2159-2170`）。
fn signs_ra() -> Value {
    const SIGNS: [&str; 12] = [
        "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
        "Sagittarius", "Capricorn", "Aquarius", "Pisces",
    ];
    Value::Array(
        SIGNS
            .iter()
            .enumerate()
            .map(|(i, id)| json!({ "id": id, "ra": (i as f64) * 30.0, "decl": 0.0 }))
            .collect(),
    )
}

/// 按 lon 升序（Python `sort(key=takeLon)`）。
///
/// Python 是**稳定排序**：黄经完全相等时保留构造序（`LIST_OBJECTS`），不是输入数组序。
/// 详见 `crate::OBJECT_CONSTRUCTION_ORDER` —— 调波盘 `harmonic=12` 时南北交点
/// 变换后黄经完全相等（金标两值都是 `221.43163372031722`），必须 North 在前。
fn sort_by_lon(list: &mut Vec<Value>) {
    list.sort_by(|a, b| {
        a["lon"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&b["lon"].as_f64().unwrap_or(0.0))
            .then_with(|| {
                let ra = a["id"].as_str().map(crate::construction_rank).unwrap_or(usize::MAX);
                let rb = b["id"].as_str().map(crate::construction_rank).unwrap_or(usize::MAX);
                ra.cmp(&rb)
            })
    });
}

fn objs_of_base(base: &PerChart) -> Vec<Obj> {
    crate::aspects::objs_of(
        &base.chart()["chart"]["objects"]
            .as_array()
            .cloned()
            .unwrap_or_default(),
    )
}

/// `perchart.py:846-848`：`_antisciaOrb = _optional_float(data.get('antisciaOrb')) or 1.0`。
///
/// `_optional_float`（`:617-624`）对 None / 空串 / 解析失败一律回 None ⇒ 再 `or 1.0` 兜底。
fn antiscia_orb(params: &Value) -> f64 {
    let parsed = params.get("antisciaOrb").and_then(|v| match v {
        Value::Number(n) => n.as_f64(),
        Value::String(s) if !s.trim().is_empty() => s.trim().parse::<f64>().ok(),
        _ => None,
    });
    match parsed {
        Some(v) if v != 0.0 => v,
        _ => 1.0,
    }
}

/// `_getSameSignlonObj`（`perchart.py:2428-2441`）：同星座且 `|signlon 差| < _antisciaOrb`
/// （默认 `1.0`，见 `perchart.py:848`）。**按 planets 列表顺序扫描**（行序影响三元组顺序）；
/// 之后追加 `LIST_ANGLES`（`planets` 不含角点，故不会重复）。
fn same_signlon_objs(
    objs: &[Obj],
    items: &[String],
    target_sign: &str,
    target_signlon: f64,
    exclude: &str,
    orb: f64,
) -> Vec<(String, f64)> {
    let mut out: Vec<(String, f64)> = Vec::new();
    for id in items {
        if id == exclude {
            continue;
        }
        let Some(o) = objs.iter().find(|o| &o.id == id) else { continue };
        if o.sign == target_sign && (o.signlon - target_signlon).abs() < orb {
            out.push((o.id.clone(), o.signlon));
        }
    }
    for angle in ["Asc", "MC", "Desc", "IC"] {
        if let Some(o) = objs.iter().find(|o| o.id == angle) {
            if o.sign == target_sign && (o.signlon - target_signlon).abs() < orb {
                out.push((angle.to_string(), o.signlon));
            }
        }
    }
    out
}

/// 三元组里是否已出现过 `item`（Python `if item in tmp`：**任一元组任一位置**即跳过）。
fn already_listed(list: &[Value], item: &str) -> bool {
    list.iter().any(|v| {
        v.as_array()
            .map(|a| a.iter().any(|x| x.as_str() == Some(item)))
            .unwrap_or(false)
    })
}

/// `getAntiscia()`（`perchart.py:2443-2482`）。
///
/// **两条易错口径（勿改）**：
/// 1. 去重是「`item` 已出现在**任一三元组**中即整条跳过」（不是三元组级去重）；
/// 2. 三元组第三个元素 = `abs(antisciaObj.signlon - obj.signlon)`，即 **signlon 差**，不是黄经差。
///
/// 容许度取请求的 `antisciaOrb`（`perchart.py:846-848`：`_optional_float(...) or 1.0`，
/// `_optional_float` 在 `:617-624` 对 None/空串/解析失败一律回 None）。
pub fn antiscias(base: &PerChart, objs: &[Obj], items: &[String]) -> Value {
    let orb = antiscia_orb(base.params());
    let mut ares: Vec<Value> = Vec::new();
    let mut cares: Vec<Value> = Vec::new();
    for item in items {
        let Some(planet) = objs.iter().find(|o| &o.id == item) else { continue };
        let anti = crate::chinese::antiscia_point(planet.lon);
        let canti = crate::chinese::cantiscia_point(planet.lon);
        let anti_sign = anti["sign"].as_str().unwrap_or("").to_string();
        let anti_signlon = anti["signlon"].as_f64().unwrap_or(0.0);
        let canti_sign = canti["sign"].as_str().unwrap_or("").to_string();
        let canti_signlon = canti["signlon"].as_f64().unwrap_or(0.0);

        let hits = same_signlon_objs(objs, items, &anti_sign, anti_signlon, item, orb);
        if !hits.is_empty() && !already_listed(&ares, item) {
            for (oid, signlon) in hits {
                ares.push(json!([item, oid, (signlon - anti_signlon).abs()]));
            }
        }
        let chits = same_signlon_objs(objs, items, &canti_sign, canti_signlon, item, orb);
        if !chits.is_empty() && !already_listed(&cares, item) {
            // Python `perchart.py:2474` 的第三元素用的是 **`obj.signlon`（antiscia 的 signlon）**，
            // 不是 `cobj.signlon`（cantiscia 的）——原实现的书写失误，金标按原样复现。
            for (oid, signlon) in chits {
                cares.push(json!([item, oid, (signlon - anti_signlon).abs()]));
            }
        }
    }
    json!({ "antiscia": ares, "cantiscia": cares })
}

/// 契约/测试用：直接从 base 盘算 `antiscias`。
pub fn antiscias_of(base: &PerChart) -> Value {
    let objs = objs_of_base(base);
    antiscias(base, &objs, &base.objlists())
}

/// `orientalOccidental()`（`perchart.py:2900-2947`）。
///
/// **口径（按原式核过）**：只算**七政**（`:2905`，三王注释掉）；`delta` 是**黄经差**
/// （`planet.lon - planetB.lon` 或反向，`mod 360`），**不是赤经差**；每侧按 `delta` 升序。
pub fn orient_occident(objs: &[Obj]) -> Value {
    const SEVEN: [&str; 7] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
    let mut res = Map::new();
    for id in SEVEN {
        let Some(planet) = objs.iter().find(|o| o.id == id) else { continue };
        let pnt_a = planet.lon;
        let pnt_b = if pnt_a <= 180.0 { pnt_a + 180.0 } else { pnt_a - 180.0 };
        let mut oriental: Vec<Value> = Vec::new();
        let mut occidental: Vec<Value> = Vec::new();
        for other in SEVEN {
            if other == id {
                continue;
            }
            let Some(b) = objs.iter().find(|o| o.id == other) else { continue };
            let lb = b.lon;
            let is_oriental = (pnt_b < lb && lb < pnt_a)
                || (0.0 <= lb && lb < pnt_a && pnt_b > 180.0)
                || (pnt_b > 180.0 && lb > pnt_b);
            if is_oriental {
                let mut delta = planet.lon - lb;
                if delta < 0.0 {
                    delta += 360.0;
                }
                oriental.push(json!({ "id": other, "delta": delta }));
            } else {
                let mut delta = lb - planet.lon;
                if delta < 0.0 {
                    delta += 360.0;
                }
                occidental.push(json!({ "id": other, "delta": delta }));
            }
        }
        let by_delta = |a: &Value, b: &Value| {
            a["delta"].as_f64().unwrap_or(0.0).total_cmp(&b["delta"].as_f64().unwrap_or(0.0))
        };
        oriental.sort_by(by_delta);
        occidental.sort_by(by_delta);
        res.insert(id.to_string(), json!({ "oriental": oriental, "occidental": occidental }));
    }
    Value::Object(res)
}

/// 契约/测试用：直接从 base 盘算 `orientOccident`。
pub fn orient_occident_of(base: &PerChart) -> Value {
    orient_occident(&objs_of_base(base))
}

/// 剥掉 `sunPos`（`getAspects()` 副作用键）。
///
/// **顺序依赖（金标实测）**：`solararc/planetaryarc` 的 `natalChart.chart.objects` **有** `sunPos`，
/// 而同响应的 `result.chart.objects`（`getAspects()` 之后复制的 pChart 副本）**没有**。
/// ⇒ 凡「先 `getAspects()`、再 copy」得到的盘（`synastry`/`composite`/`india` 同类），
/// 复制后必须调用本函数剥掉副作用键，否则会多键。
pub fn strip_sun_pos(objects: &mut Value) {
    if let Some(list) = objects.as_array_mut() {
        for obj in list {
            if let Some(map) = obj.as_object_mut() {
                map.remove("sunPos");
            }
        }
    }
}

/// `getDoubingSu28SignsRA`: the reference anchors the ring to the
/// initial right ascension of 房 in `Guo74.virtualSu28`.
pub fn signs_ra_doubing(base: &PerChart) -> Result<Value, String> {
    if crate::su28_mode(base.params()) != 1 { return Ok(json!([])); }
    let virtual_stars = crate::su28_virtual::su28_virtual(base)?;
    signs_ra_doubing_from_virtual(base, &virtual_stars)
}

fn signs_ra_doubing_from_virtual(base: &PerChart, stars: &Value) -> Result<Value, String> {
    if crate::su28_mode(base.params()) != 1 {
        return Ok(json!([]));
    }
    let east = stars.as_array().and_then(|items| items.iter().find(|star| star["name"] == "房"))
        .and_then(|star| star["ra"].as_f64())
        .ok_or("斗柄盘缺少房宿赤经")?;
    let signs = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
        "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
    Ok(json!(signs.iter().enumerate().map(|(i, id)|
        json!({"id": id, "ra": (east - 225.0 + i as f64 * 30.0).rem_euclid(360.0), "decl": 0}))
        .collect::<Vec<_>>()))
}

/// flatlib `House.ruler`（星座主星）与 `House.exalt`（星座擢升星，无则 None）。
const HOUSE_RULERS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter",
    "Saturn", "Saturn", "Jupiter",
];
const HOUSE_EXALT: [Option<&str>; 12] = [
    Some("Sun"), Some("Moon"), None, Some("Jupiter"), None, Some("Mercury"), Some("Saturn"),
    None, None, Some("Mars"), None, Some("Venus"),
];

/// PerChart assigns house dignities by advancing signs from the Ascendant,
/// even when the house cusp itself is in another sign.
pub fn apply_house_dignities(houses: &mut [Value], asc_lon: f64) {
    let asc_sign_index = ((asc_lon.rem_euclid(360.0) / 30.0) as usize) % 12;
    for house in houses {
        let number = house["id"].as_str().and_then(|id| id.strip_prefix("House"))
            .and_then(|id| id.parse::<usize>().ok()).unwrap_or(0);
        if number == 0 { continue; }
        let sign_index = (asc_sign_index + number - 1) % 12;
        house["ruler"] = json!(HOUSE_RULERS[sign_index]);
        house["exalt"] = match HOUSE_EXALT[sign_index] {
            Some(planet) => json!(planet),
            None => Value::Null,
        };
    }
}

/// `setPlanetSu28`（`perchart.py:3435-3448`，默认 byLon=False）：按 **RA** 落宿 ——
/// 取最后一个 `star.ra <= obj.ra`；全部越界时回绕到末宿（`fillPlanetSu28` 在
/// `getFixedStarSu28` 的 REAL 分支里对 `LIST_ALL_POINTS` 逐点执行，是 `objects[*].su28` 的来源）。
fn assign_su28(objects: &mut [Value], su28: &[Value]) {
    let stars: Vec<(f64, String)> = su28
        .iter()
        .filter_map(|star| {
            Some((star["ra"].as_f64()?, star["name"].as_str()?.to_string()))
        })
        .collect();
    if stars.is_empty() {
        return;
    }
    // `LIST_MIDDLE_POINTS`（`const.py:507`）不在 `LIST_ALL_POINTS` 里，Python 不给它们 su28。
    const MIDDLE_POINTS: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];
    for obj in objects.iter_mut() {
        if obj["id"].as_str().is_some_and(|id| MIDDLE_POINTS.contains(&id)) {
            continue;
        }
        let Some(ra) = obj["ra"].as_f64() else { continue };
        let mut selected = stars.last().expect("non-empty");
        for star in &stars {
            if star.0 <= ra {
                selected = star;
            } else {
                break;
            }
        }
        obj["su28"] = json!(selected.1);
    }
}

/// 由一组 chart objects 现算 27 宿表（`perchart.py:2114`）。合盘换轴后需重算：
/// Python 在 `ang.relocate()` 之后才调 `getChartObj`。
pub fn nakshatras_of(objects: &[Value]) -> Value {
    nakshatras_map(objects)
}

/// `getChartObj` 第 7 键（`perchart.py:2114`）：恒星黄道盘输出 `{obj.id: nakshatra}`。
fn nakshatras_map(objects: &[Value]) -> Value {
    let mut map = Map::new();
    for obj in objects {
        let (Some(id), Some(lon)) = (obj["id"].as_str(), obj["lon"].as_f64()) else {
            continue;
        };
        map.insert(id.to_string(), horosa_ephe::nakshatra::from_longitude(lon));
    }
    Value::Object(map)
}

/// 26 键 `chart` 对象。未移植段返回 `Err`（列明缺口与 Python 行号）。
pub fn chart_obj(base: &PerChart) -> Result<Value, String> {
    let chart = base.chart();
    let inner = &chart["chart"];
    let mut out: Map<String, Value> = Map::new();

    out.insert("zodiacal".into(), inner["zodiacal"].clone());
    out.insert("date".into(), inner["date"].clone());
    out.insert("geo".into(), inner["geo"].clone());
    // Python `perchart.py:941-949`：`getHSys()` 取到 custom 名后再换回标准名（`houseCust` 另存）。
    // `chart.hsys` = Alcabitus / Whole Sign；逐宫 Equal_MC_Middle 保留自定义名，
    // 福点整宫则使用 Whole Sign，使落宫与包围计算沿用原版整宫规则。
    let hsys_label = match inner["hsys"].as_str() {
        Some("Equal_MC_Middle") => "Alcabitus",
        Some("Fortuna_Whole") => "Whole Sign",
        Some(other) => other,
        None => "",
    };
    out.insert("hsys".into(), json!(hsys_label));

    let mut houses = inner["houses"].as_array().cloned().unwrap_or_default();
    // Python setupPlanets 只把 planets 名单（七政 + 非传统盘天/海/冥）写进 house.planets；
    // 引擎 construction 的 house.planets 含小行星等，须按名单重算（与 reinit() 同源口径）。
    let tradition = base.params().get("tradition").and_then(Value::as_bool).unwrap_or(false);
    let raw_objects = inner["objects"].as_array().cloned().unwrap_or_default();
    // setupPlanets first computes planethouse by longitude. The optional
    // return-only RA projection changes planet.house but the later
    // house.planets append still uses the original planethouse.
    let mapped = crate::house_planets_map(&raw_objects, &houses, tradition, base.params());
    // Python `setupPlanets:2006-2017`：从 `sidx = LIST_SIGNS.index(asc.sign)` 起顺推 12 宫，
    // `House(i+1).ruler/exalt` = 第 i 个星座的 ruler/exalt；**起点是 Asc 角点**，
    // 不是 House1 cusp（hsys≠0 时二者可不同，b01-h5 金标即此证据）。
    let asc_lon = raw_objects
        .iter()
        .find(|obj| obj["id"].as_str() == Some("Asc"))
        .and_then(|obj| obj["lon"].as_f64())
        .unwrap_or(0.0);
    // hsys=8 = Python 自定义 `Equal_MC_Middle`（`perchart.py:1220-1241`）：
    // 起点 `(mc.lon - 15 + 360) % 360` 归 House10，逐宫 +30；`size=30`；
    // ra/decl 使用出生时刻的真黄赤交角；恒星黄道先加回岁差，南半球翻转先还原天空位置。
    // engine 用 `normalize_deg(mc-15+90)` 直接算 House1，算术顺序不同 → 金标 5.8e-14 差。
    let hsys_value = base
        .params()
        .get("hsys")
        .and_then(|v| v.as_i64().or_else(|| v.as_str().and_then(|s| s.parse().ok())))
        .unwrap_or(0);
    if hsys_value == 8 {
        const CUST_EQUAL_MC_ORDER: [&str; 12] = [
            "House10", "House11", "House12", "House1", "House2", "House3",
            "House4", "House5", "House6", "House7", "House8", "House9",
        ];
        const SIGN_NAMES: [&str; 12] = [
            "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
            "Sagittarius", "Capricorn", "Aquarius", "Pisces",
        ];
        // 构造期 `custHouse`（`perchart.py:1220-1241`，`__init__@1154` 调用）按**构造期 MC** 定
        // 12 宫头并写 `ra/decl`；调波/龙盘 `apply()` 事后把宫头 relocate 到整宫起点
        // （`thirteenthchart.py:148-155`，只改 `lon/sign/signlon` + `size` + `hsysDerived`，**不动 ra/decl**）。
        // ⇒ 派生盘（带 `hsysDerived`）的 `ra/decl` 仍是构造期按**本命 MC** 算出的那套：
        //   赤道坐标仍取本命 House10 的构造期位置；`lon/sign/size` 则取 warp 后的值。
        let warped = houses.iter().any(|house| house.get("hsysDerived").is_some());
        let mc_lon = if warped {
            base.initial_lons()
                .iter()
                .find(|(id, _)| id == "MC")
                .map(|(_, lon)| *lon)
        } else {
            raw_objects
                .iter()
                .find(|obj| obj["id"].as_str() == Some("MC"))
                .and_then(|obj| obj["lon"].as_f64())
        };
        if let Some(mc_lon) = mc_lon {
            let params = base.params();
            let sidereal = horosa_ephe::chart_parameters::is_sidereal(params);
            let mode = horosa_ephe::chart_parameters::ayanamsa(params).1;
            let session = horosa_ephe::EphemerisSession::new(if sidereal { Some(mode) } else { None })
                .map_err(|e| format!("chart_obj: {e}"))?;
            let true_obliquity = session.planet(base.jd(), -1, 0)?[0];
            let tropical_offset = if sidereal {
                session.apparent_ayanamsa(base.jd(), horosa_ephe::SWIEPH | horosa_ephe::SPEED)?
            } else {
                0.0
            };
            let south_turn = if base.position().0 < 0.0
                && horosa_western::western_objects::source_truthy(params.get("southchart")) {
                180.0
            } else {
                0.0
            };
            let mut startlon = (mc_lon - 15.0 + 360.0) % 360.0;
            for house_id in CUST_EQUAL_MC_ORDER {
                if let Some(house) = houses
                    .iter_mut()
                    .find(|house| house["id"].as_str() == Some(house_id))
                {
                    let lon = startlon.rem_euclid(360.0);
                    let physical_lon = ((lon + south_turn).rem_euclid(360.0) + tropical_offset)
                        .rem_euclid(360.0);
                    let eq = session.transform_coordinates(physical_lon, 0.0, -true_obliquity);
                    if warped {
                        house["hsys"] = json!("Equal_MC_Middle");
                        house["ra"] = json!(eq[0]);
                        house["decl"] = json!(eq[1]);
                    } else {
                        let sign_index = ((lon / 30.0).floor() as i64).rem_euclid(12) as usize;
                        house["lon"] = json!(lon);
                        house["size"] = json!(30.0);
                        house["hsys"] = json!("Equal_MC_Middle");
                        house["sign"] = json!(SIGN_NAMES[sign_index]);
                        house["signlon"] = json!(lon.rem_euclid(30.0));
                        house["ra"] = json!(eq[0]);
                        house["decl"] = json!(eq[1]);
                    }
                }
                startlon = (startlon + 30.0) % 360.0;
            }
        }
    }
    for house in houses.iter_mut() {
        let Some(id) = house["id"].as_str().map(str::to_string) else { continue };
        let planets: Vec<String> = mapped
            .iter()
            .filter(|(_, hid)| *hid == id)
            .map(|(pid, _)| pid.clone())
            .collect();
        house["planets"] = json!(planets);
    }
    apply_house_dignities(&mut houses, asc_lon);
    sort_by_lon(&mut houses);
    out.insert("houses".into(), Value::Array(houses));

    // 三键同源（`fixed_stars::build`：67 恒星 + 逐体星组 + 28 宿锚星）。
    // 必须先算：`objects[*].su28` 由 `getFixedStarSu28` 的 fillPlanetSu28 产生（Python 侧副作用）。
    let (stars_rows, fixed_stars, fixed_star_su28) = crate::fixed_stars::build(base)?;
    let enriched = crate::enrich_all::enriched_objects(base)?;
    let mut objects = enriched.as_array().cloned().unwrap_or_default();
    objects.retain(|o| o["id"].as_str() != Some("Sun") || base.objlists().iter().any(|x| x == "Sun"));
    let su28_list = fixed_star_su28.as_array().cloned().unwrap_or_default();
    assign_su28(&mut objects, &su28_list);
    sort_by_lon(&mut objects);
    // 恒星黄道 nakshatras 需在 objects 移入 out 之前算（`perchart.py:2114`）。
    let nakshatras_value = nakshatras_map(&objects);
    out.insert("objects".into(), Value::Array(objects));

    let zodiacal = inner["zodiacal"].as_str().unwrap_or("");
    if zodiacal == "Sidereal" {
        // `perchart.py:2114`：`{o.id: nakshatra_from_lon(o.lon) for o in objs}`（恒星黄道 27 宿）。
        out.insert("nakshatras".into(), nakshatras_value);
    } else {
        out.insert("nakshatras".into(), Value::Null);
    }
    let requested_ayanamsa = base.params().get("siderealAyanamsa")
        .or_else(|| base.params().get("ayanamsa"))
        .and_then(Value::as_str).unwrap_or_default();
    let ayanamsa_label = if zodiacal == "Sidereal" && !requested_ayanamsa.is_empty() {
        horosa_ephe::chart_parameters::ayanamsa(base.params()).0
    } else {
        String::new()
    };
    out.insert("siderealAyanamsa".into(), json!(ayanamsa_label));
    // Python self.isDiurnal（perchart.py:2116）在 chart 顶层，不在 chart()["chart"] 内。
    out.insert("isDiurnal".into(), chart["isDiurnal"].clone());

    let objs = objs_of_base(base);
    let items = base.objlists();
    out.insert("antiscias".into(), antiscias(base, &objs, &items));
    out.insert("orientOccident".into(), orient_occident(&objs));
    out.insert("stars".into(), stars_rows);
    out.insert("fixedStars".into(), fixed_stars);
    out.insert("fixedStarSu28".into(), fixed_star_su28.clone());
    let virtual_su28 = crate::su28_virtual::su28_virtual_with_cached_raw(base, &fixed_star_su28)?;
    // The selected non-default school is applied after the skeleton below;
    // for the default real-star school these two arrays share the same source.
    out.insert("su28Adjust".into(), fixed_star_su28);
    // `su28Virtual`（`getVirtualFixedStarSu28@3138` → `guo74.virtualSu28()`）。
    out.insert("su28Virtual".into(), virtual_su28);
    let (beidou, beiji) = crate::fixed_stars::beidou_beiji_with_fixed_stars(base, &out["fixedStars"])?;
    out.insert("beidou".into(), beidou);
    out.insert("beiji".into(), beiji);
    // `timerStar`（`getTimerStar@3573`）：西洋盘族走 rise_trans 行星时（`astroextra_engine`）。
    out.insert("timerStar".into(), json!(crate::rise_set::timer_star(base)?));
    out.insert("signsRA".into(), signs_ra());
    out.insert("signsRaDoubingSu28".into(), signs_ra_doubing_from_virtual(base, &out["su28Virtual"])?);
    out.insert("displayCoord".into(), json!("equatorial"));
    let jdn = inner["date"]["date"]["jdn"].as_i64().unwrap_or(0);
    // `dayerStar`（`getDayerStar@3504`）：`dayerStar[date.dayofweek()]`（`dayer.rs` 表）。
    out.insert("dayerStar".into(), json!(crate::dayer::dayer_star_for(jdn)));
    out.insert("dayofweek".into(), json!(day_of_week(jdn)));
    // `sunRiseTime`/`sunSetTime`（`getSunRiseTime@3512` / `getSunSetTime@3544`）：
    // 牛顿迭代找「太阳黄经 = Asc/Desc」，时间串走 `swe_jdut1_to_utc`（toCNString 口径）。
    out.insert("sunRiseTime".into(), json!(crate::rise_set::sun_rise_time(base)?));
    out.insert("sunSetTime".into(), json!(crate::rise_set::sun_set_time(base)?));

    // 26 键全部移植完成（2026-10-20；su28Virtual + timerStar + sunRiseTime/sunSetTime 收口）。
    // 保留缺口 Err 机制：将来若有新键未移植，加入 `missing` 即回到 Err（禁止 null/[] 占位）。
    let missing: Vec<&str> = Vec::new();
    if !missing.is_empty() {
        return Err(format!("chart_obj 未移植：{}（禁止占位）", missing.join("、")));
    }
    // 键序 = Python `getChartObj()` 插入序（`CHART_OBJ_KEYS`）；缺键显式报错（禁止占位）。
    let mut ordered = Map::new();
    for key in crate::CHART_OBJ_KEYS {
        let value = out
            .get(key)
            .cloned()
            .ok_or_else(|| format!("chart_obj: 缺键 {key}"))?;
        ordered.insert(key.to_string(), value);
    }
    let mut result = Value::Object(ordered);
    let mode = crate::su28_mode(base.params());
    if (1..=8).contains(&mode) {
        // The legacy builder above supplies the chart skeleton. Replace the
        // selected mansion system and per-object assignments together, so no
        // consumer sees the real-star defaults labelled as another school.
        let mut wrapper = json!({"chart": result, "params": {}});
        let mut normalized = base.params().clone();
        normalized["doubingSu28"] = json!(mode);
        horosa_western::astro_direction_swiss_original::apply_perchart_su28(&normalized, &mut wrapper)?;
        result = wrapper["chart"].clone();
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signs_ra_and_dayofweek_match_python() {
        let ra = signs_ra();
        assert_eq!(ra[0]["id"], json!("Aries"));
        assert_eq!(ra[0]["ra"], json!(0.0));
        assert_eq!(ra[11]["id"], json!("Pisces"));
        assert_eq!(ra[11]["ra"], json!(330.0));
        assert_eq!(day_of_week(2447893), "周一");
        assert_eq!(day_of_week(2461333), "周一");
        assert_eq!(day_of_week(2451545), "周六");
    }

    #[test]
    fn strip_sun_pos_removes_side_effect_key() {
        let mut objects = json!([{ "id": "Sun" }, { "id": "Mars", "sunPos": "Combust" }]);
        strip_sun_pos(&mut objects);
        assert!(objects[1].get("sunPos").is_none());
    }
}
