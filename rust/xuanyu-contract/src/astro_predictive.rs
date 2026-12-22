//! 占星预测技法（profection / solar* / lunar* / planetaryarc / zodiacalrelease）
//!
//! 负责 kind：profection, solararc, solarreturn, lunarreturn, planetaryarc, zodiacalrelease
//! 每个 kind 的验收：`cargo test -p xuanyu-engine <kind>_golden`
//! （金标 = rust/server-rs/tests/goldens/<kind>.json.gz，旧 Spring BFF + 固定核心离线录制）。
//!
//! ⚠️ **本文件（以及所有 astro 系测试）必须用 `--test-threads=1` 跑**：
//! `xuanyu_ephe::EphemerisSession::new` 持有**进程级** `SESSION_LOCK`
//! （`web/src-tauri/src/ephemeris.rs:13/168`），并行测试会互相阻塞（表现为「running for over 60
//! seconds」后进程超时），且同一线程内若把 session 活到 `compute_western_chart` 之后会自锁。
//! 标准命令：
//! `cargo test --offline --lib astro_predictive -- --test-threads=1 --nocapture`
//!
//! 口径纪律（见 docs/architecture/2026-10-19-contract-batch-spec.md）：
//! - 算法必须对回参考源码行，注释写 provenance；禁止按金标倒推常量、禁止近似/占位。
//! - 本文件只做「旧 Spring ModuleArguments → 引擎入参」与「引擎输出 → 旧 BFF 形状」两层，
//!   数值一律来自既有 Rust 移植（`xuanyu_lib::*`）。
//!
//! ## 金标 `chart.objects` 的富化键集**按对象类别不同**（实测 profection b01 全表）
//! 旧 core 的每个对象是 flatlib `Object` + `PerChart` 富化后的属性序列化，**键集随类别变**，
//! 不存在「统一 33 键」这回事（本文件早期误判过，原因正是抽样只看了 `Pallas`）：
//!
//! | 类别 | 例 | 键数 |
//! |---|---|---|
//! | 四轴 Generic | `Asc/IC/Desc/MC` | **16**（`id,type,lon,lat,ra,decl,sign,signlon,azimuth,altitudeTrue,altitudeAppa,su,mansion,house,antisciaPoint,cantisciaPoint`） |
//! | 现代小体/节点 | `Pallas,Ceres,Chiron,Pholus,Vesta,North/South Node,Syzygy,Purple Clouds,Intp_Perg` | **33**（基线） |
//! | 七政（传统） | `Jupiter,Mars,Saturn,Mercury,Venus` | **51**（基线 + `dignities,score,selfDignity,isPeregrining,governSign,governPlanets,ruleHouses,wholeSignHouse,joy,joyHouse,ofSect,feral,exaltHouse,apogeeDir,numberTrend,phase,phasisElong,phasisEvent`） |
//! | 太阳 | `Sun` | **48**（同 51 键但无 `phase/phasisElong/phasisEvent`） |
//! | 月亮 | `Moon` | **52**（51 键组 + `isVOC,moonPhase,lightTrend,oobMode`） |
//! | 外行星 | `Uranus,Neptune,Pluto` | **40**（基线 + `dignities,score,selfDignity,isPeregrining,governSign,governPlanets,ruleHouses`） |
//! | 燃烧路/暗月/婚神 | `Intp_Apog,Dark Moon,Juno` | **34**（基线 + `isViaCombust`） |
//! | 中点类 | `MoonSun,SaturnMars,JupiterVenus` | **31** |
//! | 阿拉伯点 | `Pars Fortuna` | **30**（基线 − `meanSpeed,aboveHorizon,hayyiz`） |
//!
//! 对应 Python：`perchart.py:2023 setupDignities`（`score/dignities/selfDignity/isPeregrining/
//! governSign/governPlanets/isVOC/moonPhase`）、`:1371 setupOutOfBounds`（`oobMode/outOfBounds/oobDelta`）、
//! `:1390 setupPhasis`（`apogeeDir/numberTrend/lightTrend/phase/phasisElong/phasisEvent`）、
//! `:1450 setupFeral`、`:1475 setupJoy`（`joy/joyHouse`）、`:1490 setupSect`（`ofSect`）、
//! `:1484 wholeSignHouse`、`ruleHouses/exaltHouse`（`:1837 setupPlanets` 族）。
//! ⚠️ 这些**全部由 `kinperchart::PerChart::enriched_objects()` 负责**（本文件只按字段名直取，不补偿）。
//! 早期我按「统一 33 键」给 kinperchart 派过 `enrich_chart_objects`（19 键）单子，**该派单可以撤销**：
//! 金标 `solararc.result.chart.objects[0].id = Moon`(52 键) 与 `natalChart.chart.objects[0].id = Pallas`(33 键)
//! 只是同一批对象按 lon 排序位置不同；`flatlib/object.py:86 relocate` 只改 `lon/sign/signlon`，
//! **不产生第二套富化**（所以本文件旋转后不再二次富化）。
//!
//! ## 金标 `chart` 的另一个来源：26 键命盘快照
//! `perchart.py:2091 PerChart.getChartObj()` 的
//! `{zodiacal,date,geo,hsys,houses,objects,nakshatras,siderealAyanamsa,isDiurnal,
//! antiscias,stars,orientOccident,displayCoord,fixedStarSu28,fixedStars,signsRA,
//! signsRaDoubingSu28,su28Adjust,su28Virtual,beidou,beiji,timerStar,dayerStar,dayofweek,
//! sunRiseTime,sunSetTime}` —— 同样由 `rust/kinperchart` 提供。
//! `solarreturn`/`lunarreturn` 的 `result.dirChart.chart` 带这一种；
//! `solararc`/`planetaryarc` 的 `natalChart.chart` 用的是它的 **6 键子集**
//! `getChartOnlyObj()`（`perchart.py:2172`：`hsys,houses,objects,nakshatras,
//! siderealAyanamsa,isDiurnal`）。
//! ⚠️ **`web/tests/fixtures/module-results.json` 是旧核心投影，不可当作本仓引擎输出基准。**
//!
//! ## 全仓级口径：经纬度必须是**弧分级字符串**（本文件实测定死）
//! 旧 Java BFF 传给核心的经纬度是 `39n54` / `151e13` 这种**弧分级字符串**，不是原始十进制：
//! 151.21 → `151°13′ = 151.2166667`、−0.13 → `0°08′W = −0.1333333`、40.71 → `40°43′ = 40.7166667`
//! （`contract/mod.rs::direction` = `round(abs*60)` 分）。因此**凡是直接用原始十进制
//! `v.params["lat"/"lon"]` 而不用 `java_args()`/`direction()` 口径的实现，在「坐标非整弧分」的用例上
//! 会偏 ≤0.0083°/轴** —— `germany` b08/b10 的 `meridian.cusps` 12 项差（−0.0061…−0.0073° /
//! +0.0032…+0.0034°）就是这么来的；中国坐标 39.9/116.4/121.5… 恰好全是整弧分，于是产生
//! 「只有非 +08:00 用例出错」的假象。本文件全程使用 `java_args()`，无此问题。
//!
//! ## 星历口径（已证伪的假设，记账避免重复踩）
//! `swe_houses_ex(tjd_ut, flags, lat, lon, hsys)` **不读星历文件**，只吃 `tjd_ut` + 经纬度 + hsys
//! + 内置 ΔT；实测同一 jd 用 `SEFLG_MOSEPH` 与 `SWIEPH` 得到的 `'X'`(轴向旋转) cusps 在 b08 上
//! **逐位相同**、b10 上仅末位 1e-11。因此「旧核心缺 `.se1` 静默回落 Moshier」只会影响
//! `swe_calc_ut` 系（行星/月亮黄经，如 `moonJdn`），**不影响 houses**；不要再用它解释宫位差。
//!
//! ## 待修共享引擎项（**不在契约层补偿**，由 Lead 统一修 + 全量复核）
//! 1. `su`（二十八宿宿名）：旧 core 用**不等分宿度表** + `get_chinese_su`；本仓
//!    `xuanyu_western::astro_engine::get_chinese_su` 是**等分 360/28**，于是 `Sun@303.0°` 本仓给「斗」、
//!    金标给「女」（`MC@298.9°` 两边都是「斗」属巧合）。这是 `astro_engine` 的真实缺陷；修它会影响
//!    `astrology` / `india` 等所有带 `su` 的 kind，需一次全量金标复核。
//! 2. `antisciaPoint` 1 ULP：Python `angle.norm(360 - lon + 180)`（先 `360-lon`、再 `+180`、再 `%360`）
//!    vs 本仓 `norm(180 - lon)` —— 浮点运算顺序不同造成 1 ULP（例：`178.51528908862753` vs
//!    `178.51528908862747`），同属 `astro_engine::calc_antiscia` 的写法差。
//!
//! ## 契约层给 kinperchart 的实现约束（实测自金标，勿用一个常量套三张表）
//! `solararc` / `planetaryarc` 的 `natalChart.aspects` 是**三张 body 集合不同**的分组表：
//! - `normalAsp`：**21** 个 body 键，值为 `{Applicative:[…], Separative:[…], Exact:[…], None:[…],
//!   Obvious:[…]}`，元素 `{id, asp, orb}`（`perchart.py:2374 getAspects`）；
//! - `immediateAsp`：**6** 个 body 键，值为 `[{id, asp, orb}]`（`perchart.py:2323 getImmediateAspects`）；
//! - `signAsp`：**10** 个 body 键，值为 `[{asp, id}]`（`perchart.py:3001 getSignAspects`）。
//! 三表 body 集合与元素结构都不同，实现时必须分别校验（不能用同一个 `LIST_*` 常量套三张表）。
//!
//! ## 亚秒/显示层取整：一律走 `ut1_to_utc`，不要手写 `Date/Time` 拆解
//! `flatlib/datetime.py:253 getLocalGregoDate` 的显示串不是「`Date(round(localJD))` + `Time()`
//! 手工拆 h/m/s」，而是 `sweJdnDate` → `swisseph.jdut1_to_utc(localJD, geoflag)`，返回
//! `(y,m,d,h,mi,sec: **float**)`，再由 `toCNString` 用 `'%02d' % sec` **截断**小数秒。
//! 实测 solarreturn b01：`sec = 32.81032472848892` → 金标显示 `11:37:32`；手工拆解会给 `33`。
//! Rust 对应：`xuanyu_ephe::EphemerisSession::ut1_to_utc(jd, gregorian)` + `second as u32`
//! （先例 `web/src-tauri/src/astro_primary_direction_original.rs:257-272`）。
//! ⚠️ 凡「差 1 秒/差 2 秒」类残差，先查这条链与重建次数（`Datetime.fromJD` 每过一次都会
//! 重新取整），再去查算法。
//!
//! ## 口径速查（全部实测/源码定位，勿再猜）
//! - **`asporb`**：旧 Java BFF **恒定注入**，缺省 `1`（`PredictiveController.java:158`），
//!   不是 Python 端签名的 `-1`；故本族相位容许度 = 1°（除非请求显式带 `asporb`）。
//! - **相位集分两套**：`predict.getAspects`（profection/返照）= `{0,60,90,120,180}`、`delta` 取最短弧；
//!   `solararc.compute`（太阳弧/行星弧）= `{0,45,90,135,180}`、`delta` 取**无符号原始差** [0,360)
//!   且 45/90/135 判两侧、合相判两头。两套不可混用（`aspects_to_natal` / `arc_aspects_to_natal`）。
//! - **迭代顺序**：`chart.aspects` 按**盘内顺序**（`objlists` 24+3 再四轴）；`chart.objects` 按 lon 升序。
//! - **`sunPos` 是副作用属性**：`getAspects()` 内 `_assignSunPos`（`perchart.py:2391`，阈值 `:837-839`）
//!   事后写回本命对象；`profections/solararc.compute` 的 `chart.copy()` 早于它 → **副本必须剥 `sunPos`**
//!   （`strip_side_effect_fields`）。其它「复制 PerChart 对象」的 kind 同此。
//! - **`houses[*].planets`** 只装十政（`LIST_SEVEN_PLANETS + Uranus/Neptune/Pluto`，固定顺序），
//!   引擎 houses 里装的是全部对象 → 需按旧口径重建（`houses_with_planets`）。
//!
//! ## 逐字对照的 Python 函数（provenance）
//! - `chart.objects` 归一与排序：`perpredict.py:304 getChartObjects`（objects + angles，按 lon 升序）。
//! - `chart.aspects`：`perpredict.py:352 PerPredict.getAspects`（0/60/90/120/180，`asporb>0` 用固定
//!   容许度，否则 `(natobj.orb()+obj.orb())/2`；角度 orb 见 `flatlib/object.py:63` 的 -1 与
//!   `flatlib/props.py:214 props.object.orb` 表）。
//! - `lots`：`perchart.py:3121 getPars(chart)` —— 只是把传入 chart 的 `pars` 原样返回（旋转后的本命
//!   阿拉伯点；`relocate()` 只改 lon/sign/signlon，故 `house` 等沿用本命）。
//! - `solararc` / `planetaryarc`：`astropy/astrostudy/solararc.py:20 compute`
//!   （`deltadays=(date.jd-natal.jd)/365.2421904`、`jddate=natal.jd+deltadays`、
//!   在 `jddate` 重算 `arcSource` 黄经、`rotation = sun.lon - orgsun.lon`，然后整体旋转；
//!   `orb = 1 if asporb<0 else asporb`）；输出形状见 `perpredict.py:2243 getSolarArcByDate`
//!   与 `perpredict.py:2290 getPlanetaryArcByDate`（后者多一个 `arcSource` 键）。
use super::{java_args, ContractError, Validated};
use serde_json::{json, Map, Value};
#[path = "predictive_returns_source.rs"]
mod returns_source;
pub(crate) use returns_source::calculate as source_return;

/// 十二星座顺序（flatlib `const.LIST_SIGNS`）。
pub(crate) const LIST_SIGNS: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius",
    "Capricorn", "Aquarius", "Pisces",
];

/// flatlib `ephem/tools.py:19 MAX_ERROR`（太阳返照搜索的收敛阈值，度）。
const SOLAR_RETURN_MAX_ERROR: f64 = 0.0003;
/// flatlib `ephem/tools.py:86` 的太阳平均日行度（Newton 步长）。
const SUN_MEAN_MOTION: f64 = 0.9833;
/// perpredict.py:337 dateLunarReturn 的月亮平均日行度。
const MOON_MEAN_MOTION: f64 = 13.17638889;
/// `profections.py` / 契约为 "one tropical year" 的固定天数（`profections.py:39`）。
pub(crate) const TROPICAL_YEAR: f64 = 365.2421904;

/// flatlib `angle.norm`：归一到 [0,360)。
use xuanyu_core::shared_primitives::norm360;

/// flatlib `angle.znorm`：归一到 (-180,180]。
fn znorm(value: f64) -> f64 {
    let wrapped = value.rem_euclid(360.0);
    if wrapped <= 180.0 {
        wrapped
    } else {
        wrapped - 360.0
    }
}

/// flatlib `Object.orb()`（`flatlib/props.py:214 props.object.orb`）；
/// 角度/虚点为 GenericObject，`Object.orb()` 不适用 → 调用方用 [`ORB_GENERIC`]。
const ORB_GENERIC: f64 = -1.0;

fn object_orb(id: &str) -> f64 {
    match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" => 8.0,
        "Mars" => 8.0,
        "Jupiter" => 9.0,
        "Saturn" => 9.0,
        "Uranus" | "Neptune" | "Pluto" | "Chiron" => 5.0,
        "North Node" | "South Node" => 12.0,
        "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta" => 3.0,
        // 其余（虚点/阿拉伯点/角度）为 0；角度另有 GenericObject 的 -1，由调用方区分。
        _ => 0.0,
    }
}

/// 角度 id（flatlib `const.LIST_ANGLES`）→ `GenericObject.orb()` == -1。
fn is_angle(id: &str) -> bool {
    matches!(id, "Asc" | "Desc" | "MC" | "IC")
}

/// `perpredict.py:304 getChartObjects`：objects + angles，按 lon 升序（Python `sort` 稳定）。
fn chart_objects(chart: &Value) -> Vec<Value> {
    let mut rows: Vec<Value> = chart
        .get("objects")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    rows.sort_by(|a, b| {
        a.get("lon")
            .and_then(Value::as_f64)
            .unwrap_or(0.0)
            .partial_cmp(&b.get("lon").and_then(Value::as_f64).unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    rows
}

/// `perpredict.py:352 getAspects`：`pChart` 各点 vs 本命各点。
/// 按「盘内顺序」重排对象：`PerChart.objlists()`（24 星体 + 3 中点）再 `[Asc,Desc,MC,IC]`。
///
/// provenance：`perpredict.py:352 getAspects` 迭代 `pChart.objects`（flatlib 构造顺序）+ 角点，
/// **不排序**；金标 `profection b01` 的 `chart.aspects[*].directId` 顺序即
/// `Sun,Moon,Mercury,…,Intp_Perg,MoonSun,SaturnMars,JupiterVenus,Asc,Desc,MC,IC`。
pub(crate) fn chart_order_objects(objects: &Value, perchart: &kinperchart::PerChart) -> Vec<Value> {
    let mut rows: Vec<Value> = objects.as_array().cloned().unwrap_or_default();
    let mut ids: Vec<String> = perchart.objlists();
    ids.extend(["Asc", "Desc", "MC", "IC"].iter().map(|s| s.to_string()));
    let mut ordered: Vec<Value> = Vec::with_capacity(rows.len());
    for id in ids {
        if let Some(pos) = rows
            .iter()
            .position(|row| row.get("id").and_then(Value::as_str) == Some(id.as_str()))
        {
            ordered.push(rows.remove(pos));
        }
    }
    // 兜底：不在 objlists 内的对象追加在末尾（不静默丢弃）。
    ordered.extend(rows);
    ordered
}

/// 按参考数组的 id 顺序重排 `rows`（返照盘用本命盘的顺序，避免再引一份 objlists 常量）。
fn order_by_ids(reference: &[Value], rows: Vec<Value>) -> Vec<Value> {
    let mut pool: Vec<Value> = rows;
    let mut ordered: Vec<Value> = Vec::with_capacity(pool.len());
    for anchor in reference {
        let id = anchor.get("id").and_then(Value::as_str).unwrap_or("");
        if let Some(pos) = pool
            .iter()
            .position(|row| row.get("id").and_then(Value::as_str) == Some(id))
        {
            ordered.push(pool.remove(pos));
        }
    }
    ordered.extend(pool);
    ordered
}

pub(crate) fn aspects_to_natal(progressed: &[Value], natal: &[Value], asporb: f64) -> Vec<Value> {
    let source_orb = |object: &Value, id: &str| {
        object.get("_orbOverride").and_then(Value::as_f64).unwrap_or_else(|| {
            let base = if is_angle(id) { ORB_GENERIC } else { object_orb(id) };
            base * object.get("_orbScale").and_then(Value::as_f64).unwrap_or(1.0)
        })
    };
    let mut out = Vec::new();
    for obj in progressed {
        let obj_id = obj.get("id").and_then(Value::as_str).unwrap_or("");
        let obj_lon = obj.get("lon").and_then(Value::as_f64).unwrap_or(0.0);
        let obj_orb = source_orb(obj, obj_id);
        let mut hits = Vec::new();
        for nat in natal {
            let nat_id = nat.get("id").and_then(Value::as_str).unwrap_or("");
            let nat_lon = nat.get("lon").and_then(Value::as_f64).unwrap_or(0.0);
            let nat_orb = source_orb(nat, nat_id);
            let orb = if asporb > 0.0 {
                asporb
            } else {
                (nat_orb + obj_orb) / 2.0
            };
            // 先归一化到 [0,180] 最短分离角（原实现 0~360 绝对差的注释见 perpredict.py:378）。
            let mut delta = (obj_lon - nat_lon).abs();
            if delta > 180.0 {
                delta = 360.0 - delta;
            }
            let (aspect, diff) = if delta < orb {
                (0.0, delta)
            } else if (delta - 60.0).abs() < orb {
                (60.0, (delta - 60.0).abs())
            } else if (delta - 90.0).abs() < orb {
                (90.0, (delta - 90.0).abs())
            } else if (delta - 120.0).abs() < orb {
                (120.0, (delta - 120.0).abs())
            } else if (delta - 180.0).abs() < orb {
                (180.0, (delta - 180.0).abs())
            } else {
                (-1.0, -1.0)
            };
            if aspect >= 0.0 {
                hits.push(json!({ "natalId": nat_id, "aspect": aspect, "delta": diff }));
            }
        }
        out.push(json!({ "directId": obj_id, "objects": hits }));
    }
    out
}

/// flatlib `ephem/tools.py solarReturnJD`：二分前用太阳平均日行度做 Newton 迭代，
/// 直至 `|znorm(lon - sun)| <= 0.0003`（`forward=false` 时向过去收敛）。
pub(crate) fn solar_return_jd(
    session: &xuanyu_ephe::EphemerisSession,
    mut jd: f64,
    lon: f64,
    forward: bool,
    flags: i32,
) -> Result<f64, String> {
    let sun = |jd: f64| -> Result<f64, String> { Ok(session.planet(jd, 0, flags)?[0]) };
    let mut current = sun(jd)?;
    let mut dist = if forward {
        norm360(lon - current)
    } else {
        -norm360(current - lon)
    };
    let mut guard = 0;
    while dist.abs() > SOLAR_RETURN_MAX_ERROR {
        jd += dist / SUN_MEAN_MOTION;
        current = sun(jd)?;
        dist = znorm(lon - current);
        guard += 1;
        if guard > 10_000 {
            return Err("太阳返照搜索未收敛".into());
        }
    }
    Ok(jd)
}

/// `flatlib/predictives/profections.py:22 compute`：把小限盘旋转 `rotation` 度。
/// flatlib `relocate()` 只改 `lon/signlon/sign`，其余属性（速度/赤纬/衍生度数信息）保持本命值。
/// 旋转副本要剥掉的「副作用属性」。
///
/// `sunPos` 不是构造期属性：它由 `PerChart.getAspects()` 内的 `self._assignSunPos(planets)`
/// （`perchart.py:2391`，阈值见 `:837-839` cazimi 17′ / combust 8.5° / sunbeams 17°）**事后写回本命对象**。
/// 而 `profections.compute` / `solararc.compute` 的 `chart.copy()` 发生在这之前 → 副本里**没有** `sunPos`
/// （金标实证：`profection.result.chart.objects` 无 `sunPos`，而同源的 `natalChart.chart.objects` 有）。
fn strip_side_effect_fields(row: &mut Value) {
    if let Some(map) = row.as_object_mut() {
        map.remove("sunPos");
    }
}
fn rotate_longitudes(rows: &mut [Value], rotation: f64) {
    for row in rows.iter_mut() {
        if let Some(lon) = row.get("lon").and_then(Value::as_f64) {
            let rotated = norm360(lon + rotation);
            let sign_index = (rotated / 30.0).floor() as usize % 12;
            row["lon"] = json!(rotated);
            row["signlon"] = json!(rotated % 30.0);
            row["sign"] = json!(LIST_SIGNS[sign_index]);
        }
    }
}

/// 本命盘数据（objects/houses/lots + 引擎 aspects）。
///
/// 数据源 = 共享 crate `kinperchart::PerChart`（旧核心 `PerChart` 的 Rust 孪生，由
/// `fix-frontend-localize` 逐字移植）。本文件**不自行移植** chart 装配：
/// - `PerChart::new` → `PerChart.chart`（Python `perchart.py` 的定位、分宫、星体、阿拉伯点）；
/// - `partial_chart_obj()` 已给出 `hsys/houses/objects/isDiurnal` 等真实段；
/// - Phase-2 补齐后，`objects` 会带上 33 键（含 `outOfBounds/oobDelta/degreeGender/degreeQuality/
///   specialDegree/monomoiria/ninthPart/darijan/stationState/meanSpeed/aboveHorizon/hayyiz`、
///   不等的二十八宿 `su`、以及旧口径 `antisciaPoint`）——本文件按字段名直取，不做契约层补偿。
pub(crate) struct NatalChart {
    /// 本命儒略日（`PerChart.jd()`）。
    pub(crate) jd: f64,
    /// 出生地纬度/经度（十进制度，`PerChart.position()`）。
    lat: f64,
    lon: f64,
    /// 星体 + 4 角度，按 lon 升序（`getChartObjects` 顺序，用于响应里的 `chart.objects`）。
    objects: Vec<Value>,
    /// 星体 + 4 角度，按**盘内顺序**（`PerChart.objlists()` 24+3，再 `[Asc,Desc,MC,IC]`）。
    /// 用于 `result.chart.aspects`：Python `perpredict.py:352 getAspects` 迭代的是
    /// `pChart.objects`/角点（**未排序**）；金标实测 directId 顺序 = `Sun,Moon,Mercury,…,
    /// Intp_Perg,MoonSun,SaturnMars,JupiterVenus,Asc,Desc,MC,IC`。
    pub(crate) aspect_objects: Vec<Value>,
    houses: Vec<Value>,
    lots: Vec<Value>,
    nakshatras: Value,
    /// 引擎三相位组（`normalAsp/immediateAsp/signAsp`），用于 solararc/planetaryarc 的 natalChart.aspects。
    aspects: Value,
    is_diurnal: bool,
    hsys: String,
    /// 恒星制时的 ayanamsa 键名（回归盘为空串，与金标一致）。
    ayanamsa: String,
}

impl NatalChart {
    pub(crate) fn load(args: &Map<String, Value>) -> Result<Self, ContractError> {
        let value = Value::Object(args.clone());
        let perchart = kinperchart::PerChart::new(&value).map_err(ContractError::Engine)?;
        // 旧 core 的 `getChartObjects`：objects + angles，按 lon 升序（`perpredict.py:304`）。
        // 对象一律取 `kinperchart::PerChart::enriched_objects()`（33 键富化，含
        // `outOfBounds/oobDelta/degreeGender/…/hayyiz`、不等二十八宿 `su`、旧口径 `antisciaPoint`、
        // 16 键角度序列化）；**不要**回退到 `compute_western_chart` 的 21 键（会丢 12 个字段）。
        let objects_value = perchart.enriched_objects().map_err(ContractError::Engine)?;
        let chart = perchart.chart();
        let houses_value = chart
            .pointer("/chart/houses")
            .cloned()
            .unwrap_or_else(|| json!([]));
        let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(&value);
        let ayanamsa = if value["_sourcePerChartCalendar"] == true {
            perchart.sidereal_ayanamsa_label()
        } else if sidereal { xuanyu_ephe::chart_parameters::ayanamsa(&value).0 }
        else { String::new() };
        let (lat, lon) = perchart.position();
        let object_rows: Vec<Value> = objects_value.as_array().cloned().unwrap_or_default();
        Ok(Self {
            jd: perchart.jd(),
            lat,
            lon,
            objects: chart_objects(&json!({ "objects": objects_value })),
            aspect_objects: chart_order_objects(&objects_value, &perchart),
            houses: houses_with_planets(
                &houses_value.as_array().cloned().unwrap_or_default(),
                &object_rows,
            ),
            nakshatras: if sidereal { kinperchart::chart_obj::nakshatras_of(&object_rows) } else { Value::Null },
            lots: perchart
                .lots()
                .ok()
                .and_then(|lots| lots.as_array().cloned())
                .unwrap_or_default(),
            aspects: json!({
                "normalAsp": perchart.aspects().map_err(ContractError::Engine)?,
                "immediateAsp": perchart.immediate_aspects().map_err(ContractError::Engine)?,
                "signAsp": perchart.sign_aspects().map_err(ContractError::Engine)?,
            }),
            is_diurnal: chart
                .get("isDiurnal")
                .and_then(Value::as_bool)
                .unwrap_or(false),
            hsys: chart
                .pointer("/chart/hsys")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string(),
            ayanamsa,
        })
    }

    /// `getChartOnlyObj` and the three natal aspect tables used by the
    /// Python by-date arc response. Constructed once for all target dates.
    pub(crate) fn arc_natal_chart(&self) -> Value {
        json!({
            "chart": {
                "hsys": self.hsys,
                "houses": self.houses,
                "objects": self.objects,
                "nakshatras": self.nakshatras,
                "siderealAyanamsa": self.ayanamsa,
                "isDiurnal": self.is_diurnal,
            },
            "aspects": self.aspects,
        })
    }

    pub(crate) fn object_lon(&self, id: &str) -> Option<f64> {
        self.objects
            .iter()
            .find(|o| o.get("id").and_then(Value::as_str) == Some(id))
            .and_then(|o| o.get("lon"))
            .and_then(Value::as_f64)
    }

    /// `flatlib/object.py:86 relocate` 语义：只改 `lon/sign/signlon`，其余属性沿用本命；
    /// `nodeRetrograde` 时南北交点反向旋转（`profections.py` / `solararc.py` 同款分支）。
    /// 返回「objects + angles」按 lon 升序的数组（`getChartObjects`）。
    pub(crate) fn rotated_objects(&self, rotation: f64, node_retrograde: bool) -> Vec<Value> {
        let mut rows = self.objects.clone();
        for row in rows.iter_mut() {
            let id = row.get("id").and_then(Value::as_str).unwrap_or("").to_string();
            let reverse = node_retrograde && (id == "North Node" || id == "South Node");
            rotate_longitudes(std::slice::from_mut(row), if reverse { -rotation } else { rotation });
            strip_side_effect_fields(row);
        }
        rows.sort_by(|a, b| {
            a.get("lon")
                .and_then(Value::as_f64)
                .unwrap_or(0.0)
                .partial_cmp(&b.get("lon").and_then(Value::as_f64).unwrap_or(0.0))
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        rows
    }

    /// 旋转后的对象，但保持**盘内顺序**（`result.chart.aspects` 用；同 `getAspects` 迭代顺序）。
    pub(crate) fn rotated_aspect_objects(&self, rotation: f64, node_retrograde: bool) -> Vec<Value> {
        let mut rows = self.aspect_objects.clone();
        for row in rows.iter_mut() {
            let id = row.get("id").and_then(Value::as_str).unwrap_or("").to_string();
            let reverse = node_retrograde && (id == "North Node" || id == "South Node");
            rotate_longitudes(std::slice::from_mut(row), if reverse { -rotation } else { rotation });
            strip_side_effect_fields(row);
        }
        rows
    }

    /// `perchart.py:3121 getPars(chart)`：旋转后的本命阿拉伯点（`relocate` 只改经纬三键）。
    pub(crate) fn rotated_lots(&self, rotation: f64) -> Vec<Value> {
        let mut lots = self.lots.clone();
        rotate_longitudes(&mut lots, rotation);
        lots
    }
}

/// 目标时刻（`targetDate`+`targetTime`，时区 `targetZone` 优先，否则本命时区）。
/// 小限保留显式数值时区，其余推运沿用本命时区作为回退。
pub(crate) fn target_moment(v: &Validated) -> Result<(String, f64), ContractError> {
    let date = v
        .options
        .get("targetDate")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or(ContractError::InvalidInput)?;
    let time = v
        .options
        .get("targetTime")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("00:00:00");
    let natal_zone = v
        .params
        .get("zone")
        .and_then(Value::as_str)
        .unwrap_or("+00:00");
    let dir_zone = match v.options.get("targetZone") {
        Some(Value::String(zone)) if !zone.trim().is_empty() => json!(zone.trim()),
        // PredictSrv forwards numeric offsets to getProfectionByDate. Flatlib
        // reads Python's false/true as the integer hour offsets 0/1.
        Some(Value::Bool(offset)) if v.module.kind == "profection" => json!(i32::from(*offset)),
        Some(zone @ Value::Number(_)) if v.module.kind == "profection" => zone.clone(),
        _ => json!(natal_zone),
    };
    let mut args = Map::new();
    args.insert("date".into(), json!(date));
    args.insert("time".into(), json!(time));
    args.insert("zone".into(), dir_zone);
    let moment = xuanyu_ephe::chart_parameters::chart_time(&Value::Object(args))
        .map_err(|_| ContractError::InvalidInput)?;
    Ok((format!("{date} {time}"), moment.jd))
}

pub(crate) fn ephemeris_session(args: &Map<String, Value>) -> Result<xuanyu_ephe::EphemerisSession, ContractError> {
    let value = Value::Object(args.clone());
    let mode = if xuanyu_ephe::chart_parameters::is_sidereal(&value) {
        Some(xuanyu_ephe::chart_parameters::ayanamsa(&value).1)
    } else {
        None
    };
    xuanyu_ephe::EphemerisSession::new(mode).map_err(ContractError::Engine)
}


/// 旧 core 的布尔口径（`data['nodeRetrograde']` 既可能是 bool 也可能是 0/1）。
pub(crate) fn source_truthy(value: &Value) -> bool {
    match value {
        Value::Bool(flag) => *flag,
        Value::Number(num) => num.as_f64().is_some_and(|n| n != 0.0),
        Value::String(text) => matches!(text.trim(), "1" | "true" | "True"),
        _ => false,
    }
}

/// flatlib 行星 id → Swiss 天体编号（`flatlib/ephem/swe.py` 的 `sweObjectLon` 入参）。
pub(crate) fn swiss_body(id: &str) -> Result<i32, ContractError> {
    match id {
        "Sun" => Ok(0),
        "Moon" => Ok(1),
        "Mercury" => Ok(2),
        "Venus" => Ok(3),
        "Mars" => Ok(4),
        "Jupiter" => Ok(5),
        "Saturn" => Ok(6),
        "Uranus" => Ok(7),
        "Neptune" => Ok(8),
        "Pluto" => Ok(9),
        "North Node" => Ok(11),
        _ => Err(ContractError::InvalidInput),
    }
}

/// `solararc` / `planetaryarc` 共用实现（`astropy/astrostudy/solararc.py:20 compute`）。
///
/// - `deltadays = (date.jd - natal.jd) / 365.2421904`；`jddate = natal.jd + deltadays`；
///   在 `jddate` 重算 `arcSource` 黄经，`rotation = sun.lon - orgsun.lon`（**有符号**，
///   由 `relocate` 的 `%360` 归一）；
/// - `orb = 1 if asporb < 0 else asporb`（与 `getAspects` 的 orbs 表路径不同）；
/// - 输出形状：`perpredict.py:2243 getSolarArcByDate` / `:2290 getPlanetaryArcByDate`
///   （后者多一个 `arcSource` 键，且 `natalChart.chart` = `getChartOnlyObj()` 6 键子集）。
/// Flat desktop/web arc request adapter; both transports must use the same
/// contract and retain the original birth location and target-zone settings.
fn native_zodiac_code(value: &Value) -> Value {
    // The reference panels pass the PerChart names, while Java-shaped
    // contract requests also use 0/1. java_args itself expects an integer.
    match value.as_str() {
        Some("Sidereal") => json!(1),
        Some("Tropical") => json!(0),
        _ => value.clone(),
    }
}
fn native_target_validated(params: &Value, kind: &str) -> Result<Validated, ContractError> {
    let module=crate::find_module(kind)
        .ok_or(ContractError::InvalidInput)?;
    let mut base=Map::new();
    for key in ["date","time","zone","gender","hsys","zodiacal"] {
        if let Some(value)=params.get(key) {
            base.insert(key.into(),if key=="zodiacal" {native_zodiac_code(value)} else {value.clone()});
        }
    }
    let mut options=Map::new();
    for (short,long,limit) in [("lat","latitude",90.0),("lon","longitude",180.0)] {
        let value=params.get(short).or_else(||params.get(long)).ok_or(ContractError::InvalidInput)?;
        let degrees=xuanyu_ephe::chart_parameters::coordinate(Some(value),f64::NAN,limit)
            .map_err(|_|ContractError::InvalidInput)?;
        if !degrees.is_finite() {return Err(ContractError::InvalidInput);}
        base.insert(long.into(),json!(degrees));
        // Explicit direction strings may contain seconds and must survive the
        // Java adapter. Decimal strings/numbers must not overwrite java_args'
        // rounded arcminute conversion with unrounded raw coordinates.
        if value.as_str().is_some_and(|s| s.to_ascii_lowercase().contains(['n','s','e','w'])) {
            options.insert(short.into(),value.clone());
        }
    }
    for key in ["targetDate","targetTime","asporb","nodeRetrograde","arcSource",
        "siderealAyanamsa","userAyanT0","userAyanDeg","ad","virtualPointReceiveAsp"] {
        if let Some(value)=params.get(key).filter(|v|!v.is_null()) {options.insert(key.into(),value.clone());}
    }
    if let Some(zone)=params.get("dirZone").or_else(||params.get("targetZone")).filter(|v|!v.is_null()) {
        options.insert("targetZone".into(),zone.clone());
    }
    for key in RETURN_CLASSICAL_FIELDS {
        if let Some(value)=params.get(*key).filter(|v|!v.is_null()) {options.insert((*key).into(),value.clone());}
    }
    if let Some(datetime)=params.get("datetime").and_then(Value::as_str) {
        let mut parts=datetime.split_whitespace();
        if let Some(date) = parts.next() {
            options.entry("targetDate").or_insert_with(||json!(date));
            if let Some(time) = parts.next() {
                options.entry("targetTime").or_insert_with(||json!(time));
            }
        }
    }
    Ok(Validated{module,params:Value::Object(base),options})
}

fn normalize_native_predictive_scalars(input: &mut Validated, raw: &Value) {
    use xuanyu_ephe::java_parameters;

    input.params["hsys"] = json!(java_parameters::integer(raw.get("hsys"), 0));
    input.options.insert("asporb".into(), json!(java_parameters::double(raw.get("asporb"), 1.0)));
    if let Some(ad) = raw.get("ad").filter(|value| !value.is_null()) {
        // The era belongs to the natal date. The target keeps its own sign.
        input.options.insert("ad".into(), json!(java_parameters::integer(Some(ad), 1)));
    }
}

fn flat_arc_or_profection_input(params: &Value, kind: &str) -> Result<Validated, ContractError> {
    let mut input = native_target_validated(params, kind)?;
    normalize_native_predictive_scalars(&mut input, params);
    input.options.insert("nodeRetrograde".into(), json!(
        xuanyu_ephe::java_parameters::boolean(params.get("nodeRetrograde"), false)
    ));
    Ok(input)
}

fn echo_date_only(params: &Value, mut output: Value) -> Value {
    // PerPredict echoes a bare datetime date while calculating at midnight.
    // An explicitly different target date or time still takes precedence.
    let midnight = output["date"].as_str().and_then(|stamp| stamp.split_once(' '))
        .filter(|(date, time)| matches!(*time, "00:00" | "00:00:00") && params["datetime"] == *date);
    if let Some((date, _)) = midnight {
        output["date"] = json!(date);
    }
    output
}

pub fn profection_native(params: &Value) -> Result<Value, ContractError> {
    let v=flat_arc_or_profection_input(params,"profection")?;
    crate::kinds::c_python_core::profection::profection_workbench(&v)
        .map(|output| echo_date_only(params, output))
}

pub fn arc_native(params: &Value, planetary: bool) -> Result<Value, ContractError> {
    let v=flat_arc_or_profection_input(params,if planetary {"planetaryarc"} else {"solararc"})?;
    let source=if planetary {params.get("arcSource").and_then(Value::as_str).unwrap_or("Moon")} else {"Sun"};
    arc_snapshot(&v,source,planetary).map(|output| echo_date_only(params, output))
}

pub(crate) fn arc_snapshot(
    v: &Validated,
    arc_source: &str,
    include_arc_source: bool,
) -> Result<Value, ContractError> {
    let args = java_args(v);
    let natal = NatalChart::load(&args)?;
    let (date_text, target_jd) = target_moment(v)?;
    let org_lon = natal
        .object_lon(arc_source)
        .ok_or_else(|| ContractError::Engine(format!("本命盘缺少弧源天体 {arc_source}")))?;

    let deltadays = (target_jd - natal.jd) / TROPICAL_YEAR;
    let jdday = natal.jd + deltadays;
    // v3.17.0: solararc.py forwards chart.sidereal_mode to the progressed dayChart.
    let session = ephemeris_session(&args)?;
    let flags = xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED |
        if xuanyu_ephe::chart_parameters::is_sidereal(&Value::Object(args.clone())) {xuanyu_ephe::SIDEREAL} else {0};
    let body = swiss_body(arc_source)?;
    let moved_lon = session
        .planet(jdday, body, flags)
        .map_err(ContractError::Engine)?[0];
    let rotation = moved_lon - org_lon;

    let node_retrograde = v
        .options
        .get("nodeRetrograde")
        .map(source_truthy)
        .unwrap_or(false);
    let asporb = v
        .options
        .get("asporb")
        .and_then(Value::as_f64)
        .unwrap_or(1.0);
    let orb = if asporb < 0.0 { 1.0 } else { asporb };

    // 旋转盘的对象**不需要二次富化**：`flatlib/object.py:86 relocate` 只改 lon/sign/signlon，
    // 其余属性（含 PerChart 富化出来的）原样保留。金标 `solararc.result.chart.objects[0].id = Moon`
    // （52 键）与 `natalChart.chart.objects[0].id = Pallas`（33 键）只是同一批对象按 lon 排序位置不同，
    // **不是**两套富化口径（逐类键集见文件头）。
    let objects = natal.rotated_objects(rotation, node_retrograde);
    let aspect_objects = natal.rotated_aspect_objects(rotation, node_retrograde);
    let aspects = arc_aspects_to_natal(&aspect_objects, &natal.aspect_objects, orb);
    let lots = natal.rotated_lots(rotation);
    let ayanamsa = if args
        .get("siderealAyanamsa")
        .and_then(Value::as_str)
        .is_some_and(|mode| !mode.trim().is_empty())
    {
        natal.ayanamsa.as_str()
    } else {
        ""
    };
    let natal_chart_only = json!({
        "chart": {
            "hsys": natal.hsys,
            "houses": natal.houses,
            "objects": natal.objects,
            "nakshatras": natal.nakshatras,
            "siderealAyanamsa": ayanamsa,
            "isDiurnal": natal.is_diurnal,
        },
        "aspects": natal.aspects,
    });

    let mut payload = Map::new();
    payload.insert("date".into(), json!(date_text));
    if include_arc_source {
        payload.insert("arcSource".into(), json!(arc_source));
    }
    payload.insert("chart".into(), json!({ "objects": objects, "aspects": aspects }));
    payload.insert("natalChart".into(), natal_chart_only);
    payload.insert("lots".into(), json!(lots));
    Ok(Value::Object(payload))
}

#[cfg(test)]
mod arc_native_adapter_tests {
    use super::*;
    #[test]
    fn dated_native_predictive_preserves_the_reference_date_only_response() {
        let base = json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"39n54","lon":"116e24","hsys":0,"datetime":"2026-10-29"});
        let calculate = |method, params: &Value| match method {
            "profection" => profection_native(params),
            "solararc" => arc_native(params, false),
            _ => arc_native(params, true),
        };
        for method in ["profection", "solararc", "planetaryarc"] {
            let source = crate::predictive_reference_api::calculate_source(method, &base);
            assert_eq!(source["date"], "2026-10-29");
            let only_date = calculate(method, &base).unwrap();
            assert_eq!(only_date["date"], source["date"], "{method}");
            let mut explicit_midnight = base.clone();
            explicit_midnight["targetDate"] = json!("2026-10-29");
            explicit_midnight["targetTime"] = json!("00:00:00");
            assert_eq!(calculate(method, &explicit_midnight).unwrap(), only_date);
            let mut timed = explicit_midnight;
            timed["targetTime"] = json!("01:00:00");
            assert_eq!(calculate(method, &timed).unwrap()["date"], "2026-10-29 01:00:00");
        }
    }

    #[test]
    fn mounted_arc_preserves_the_requested_natal_aspect_receivers() {
        let params = json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"39n54","lon":"116e24","hsys":0,"datetime":"2026/05/18 10:30:00",
            "termsVariant":1,"triplicity":"Ptolemaic","lotReversal":0,"westNodeType":"true",
            "sectBuffer":"ptolemy5","houseCuspAdvance":0,"topocentricMoon":1,"orbs":{"Sun":4},
            "orbScale":0.7,"aspectIncludeCusps":true,"virtualPointReceiveAsp":true});
        for (method, planetary) in [("solararc", false), ("planetaryarc", true)] {
            let source = crate::predictive_reference_api::calculate_source(method, &params);
            let actual = arc_native(&params, planetary).unwrap();
            let natal_aspects = "/natalChart/aspects";
            let original = source.pointer(natal_aspects).unwrap();
            // Both original Windows responses include all seven applying
            // natal solar aspects when virtual points can receive them.
            assert_eq!(original["normalAsp"]["Sun"]["Applicative"].as_array().unwrap().len(), 7);
            assert_eq!(actual.pointer(natal_aspects).unwrap(), original);
        }
    }

    #[test]
    fn mounted_native_preserves_implicit_and_explicit_arc_ayanamsa() {
        // The Windows /predict controller keeps the implicit ayanamsa label
        // empty, while Swiss still calculates both inputs with Lahiri.
        for kind in [false, true] {
            let mut input = json!({
                "date": "1990/01/01", "time": "12:00:00", "zone": "+08:00",
                "lat": "30n00", "lon": "120e00", "hsys": 1, "zodiacal": 1,
                "datetime": "2026-10-29 12:34:56", "targetDate": "2026-10-29",
                "targetTime": "12:34:56"
            });
            let implicit = arc_native(&input, kind).unwrap();
            assert_eq!(implicit["natalChart"]["chart"]["siderealAyanamsa"], "");
            input["siderealAyanamsa"] = json!("lahiri");
            let explicit = arc_native(&input, kind).unwrap();
            assert_eq!(explicit["natalChart"]["chart"]["siderealAyanamsa"], "lahiri");
            assert_eq!(implicit["chart"], explicit["chart"]);
        }
    }

    #[test]
    fn v313_arc_text_zodiac_preserves_numeric_calculation() {
        for planetary in [false, true] {
            let mut args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,
                "siderealAyanamsa":"raman","targetDate":"2026-10-30",
                "targetTime":"12:00","dirZone":"+08:00","arcSource":"Moon"});
            let numeric=arc_native(&args,planetary).unwrap();
            args["zodiacal"]=json!("Sidereal");
            let named=arc_native(&args,planetary).unwrap();
            let sun=|result: &Value| result["natalChart"]["chart"]["objects"].as_array().unwrap()
                .iter().find(|object|object["id"]=="Sun").unwrap()["lon"].as_f64().unwrap();
            assert_eq!(sun(&numeric),sun(&named),"planetary={planetary}");
            assert_eq!(numeric,named,"planetary={planetary}");
        }
    }
    #[test]
    fn natal_house_dignities_follow_asc_sign_not_cusp_sign() {
        // The reference returns House11 in Aries but assigns it Taurus's
        // ruler/exaltation because Asc is in Cancer (whole-sign sequence).
        let args=json!({"date":"-0044/03/15","time":"12:00:00","ad":-1,
            "zone":"+08:00","lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
            "datetime":"2026-10-29 16:15","targetDate":"2026-10-29",
            "targetTime":"16:15","dirZone":"+08:00","asporb":1});
        for planetary in [false, true] {
            let result=arc_native(&args,planetary).unwrap();
            let houses=result["natalChart"]["chart"]["houses"].as_array().unwrap();
            let house11=houses.iter().find(|v|v["id"]=="House11").unwrap();
            assert_eq!(house11["sign"],"Aries");
            assert_eq!(house11["ruler"],"Venus");
            assert_eq!(house11["exalt"],"Moon");
            let house2=houses.iter().find(|v|v["id"]=="House2").unwrap();
            assert_eq!(house2["sign"],"Cancer");
            assert_eq!(house2["ruler"],"Sun");
            assert_eq!(house2["exalt"],Value::Null);
        }
    }
    #[test]
    fn preserves_flat_birth_coordinates_and_target_zone() {
        let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
            "targetDate":"2026-10-30","targetTime":"12:00","dirZone":"+08:00",
            "arcSource":"Moon","asporb":1,"nodeRetrograde":false});
        let result=arc_native(&args,true).unwrap();
        let chart=&result["natalChart"]["chart"];
        let sun=chart["objects"].as_array().unwrap().iter().find(|v|v["id"]=="Sun").unwrap();
        let asc=chart["houses"].as_array().unwrap().iter().find(|v|v["id"]=="House1").unwrap();
        assert_eq!(sun["house"],"House10");
        assert!((asc["lon"].as_f64().unwrap()-15.236447869153542).abs()<1e-9);
        let mut other=args.clone();other["dirZone"]=json!("-05:00");
        let changed=arc_native(&other,true).unwrap();
        assert_ne!(result["chart"]["objects"],changed["chart"]["objects"]);
    }
    #[test]
    fn sidereal_arc_uses_sidereal_source_longitude() {
        let result=arc_native(&json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,"siderealAyanamsa":"lahiri",
            "targetDate":"2026-10-30","targetTime":"12:00","dirZone":"+08:00","arcSource":"Moon"}),true).unwrap();
        let moon=result["chart"]["objects"].as_array().unwrap().iter().find(|v|v["id"]=="Moon").unwrap();
        assert!((moon["lon"].as_f64().unwrap()-79.21682188544838).abs()<1e-9);
    }
    #[test]
    fn nondefault_sidereal_arc_matches_reference_day_chart_and_nakshatras() {
        for mode in ["raman", "user"] {
            let result=arc_native(&json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,"siderealAyanamsa":mode,
                "userAyanT0":2451545,"userAyanDeg":22.5,"targetDate":"2026-10-30",
                "targetTime":"12:00","dirZone":"+08:00","arcSource":"Sun"}),true).unwrap();
            let sun=result["chart"]["objects"].as_array().unwrap().iter().find(|v|v["id"]=="Sun").unwrap();
            assert!((sun["lon"].as_f64().unwrap()-294.2177685405218).abs()<1e-9,"{mode}");
            assert!(result["natalChart"]["chart"]["nakshatras"]["Sun"].is_object());
        }
    }
}

/// `solararc.py:20 compute` 的相位段（**与 `predict.getAspects` 不同**）：
///
/// - 相位集 = **{0, 45, 90, 135, 180}**（含 45/135 次相位，**不含** 60/120）；
/// - `delta` 用**无符号原始差** `|lon1-lon2| in [0,360)`（不是最短弧），且 45/90/135 判两侧
///   （45/315、90/270、135/225），合相判两头（`delta < orb` 或 `delta > 360-orb`）；
/// - `orb = 1 if asporb < 0 else asporb`（旧 Java BFF 恒传 `asporb`，缺省 1，
///   见 `PredictiveController.java:158`）。
///
/// 金标实测 planetaryarc b01 出现 `aspect: 135`（delta≈0.81）→ 印证 45/135 次相位。
/// 旧 core `PerChart` 的落宫表（`perchart.py:1985-2019 setupPlanets` 段）：
/// `planets = LIST_SEVEN_PLANETS + (非传统盘追加 Uranus/Neptune/Pluto)`，按该**固定顺序**遍历，
/// 若 `obj.house == house.id` 则 `house.planets.append(obj)`；`getChartObj` 直接序列化这个列表。
///
/// 引擎 `chart.houses[*].planets` 装的是「全部对象」（含小体/阿拉伯点/虚点），与旧 core 不同，
/// 故这里按旧 core 口径重建（金标实测 b01：house9 = `Sun,Mercury,Saturn,Uranus,Neptune`，
/// house0 空 —— 即只有十政入表）。
const HOUSE_PLANET_IDS: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
];

fn houses_with_planets(houses: &[Value], objects: &[Value]) -> Vec<Value> {
    let mut out = Vec::with_capacity(houses.len());
    for house in houses {
        let mut row = house.clone();
        let house_id = row.get("id").cloned().unwrap_or(Value::Null);
        let mut planets: Vec<Value> = Vec::new();
        for planet_id in HOUSE_PLANET_IDS {
            if let Some(obj) = objects
                .iter()
                .find(|obj| obj.get("id").and_then(Value::as_str) == Some(planet_id))
            {
                if obj.get("house") == Some(&house_id) {
                    planets.push(Value::String(planet_id.to_string()));
                }
            }
        }
        if let Some(map) = row.as_object_mut() {
            map.insert("planets".into(), Value::Array(planets));
        }
        out.push(row);
    }
    let asc_lon = objects.iter()
        .find(|obj| obj.get("id").and_then(Value::as_str) == Some("Asc"))
        .and_then(|obj| obj.get("lon")).and_then(Value::as_f64)
        .unwrap_or(0.0);
    kinperchart::chart_obj::apply_house_dignities(&mut out, asc_lon);
    out
}

pub(crate) fn arc_aspects_to_natal(progressed: &[Value], natal: &[Value], orb: f64) -> Vec<Value> {
    let mut out = Vec::new();
    for obj in progressed {
        let obj_id = obj.get("id").and_then(Value::as_str).unwrap_or("");
        let obj_lon = obj.get("lon").and_then(Value::as_f64).unwrap_or(0.0);
        let mut hits = Vec::new();
        for nat in natal {
            let nat_id = nat.get("id").and_then(Value::as_str).unwrap_or("");
            let nat_lon = nat.get("lon").and_then(Value::as_f64).unwrap_or(0.0);
            let delta = if obj_lon >= nat_lon { obj_lon - nat_lon } else { nat_lon - obj_lon };
            let mut aspect = -1.0_f64;
            let mut diff = 0.0_f64;
            if delta < orb || delta > 360.0 - orb {
                aspect = 0.0;
                diff = if delta < orb { delta } else { 360.0 - delta };
            } else if (delta - 45.0).abs() < orb || (delta - 315.0).abs() < orb {
                let mut tmp = (delta - 45.0).abs();
                if tmp > orb { tmp = (delta - 315.0).abs(); }
                aspect = 45.0;
                diff = tmp;
            } else if (delta - 90.0).abs() < orb || (delta - 270.0).abs() < orb {
                let mut tmp = (delta - 90.0).abs();
                if tmp > orb { tmp = (delta - 270.0).abs(); }
                aspect = 90.0;
                diff = tmp;
            } else if (delta - 135.0).abs() < orb || (delta - 225.0).abs() < orb {
                let mut tmp = (delta - 135.0).abs();
                if tmp > orb { tmp = (delta - 225.0).abs(); }
                aspect = 135.0;
                diff = tmp;
            } else if (delta - 180.0).abs() < orb {
                aspect = 180.0;
                diff = (delta - 180.0).abs();
            }
            if aspect >= 0.0 {
                hits.push(json!({ "natalId": nat_id, "aspect": aspect, "delta": diff }));
            }
        }
        out.push(json!({ "directId": obj_id, "objects": hits }));
    }
    out
}






pub(crate) fn return_chart(v: &Validated, is_solar: bool) -> Result<Value, ContractError> {
    let mut core = return_chart_core(v, is_solar)?;
    if is_solar && v.options.get("returnLatitudeMode").and_then(Value::as_str)==Some("withLatitude") {
        if let Some(Value::Object(params))=core.get_mut("dirParams") {
            params.insert("returnLatitudeMode".into(),json!("withLatitude"));
            params.insert("_isReturnChart".into(),json!(1));
        }
    }
    let dir_chart = dir_chart_for(v, core.get("dirParams"))?;
    core.insert("dirChart".into(), dir_chart);
    // `webpredictsrv.py:136-141`：月亮返照的 `secLuneReturn` 是**独立一张盘**，也要各自补
    // `dirChart`（用自身的 `dirParams` 重建 PerChart），键序为 `date,pos,chart,dirParams,lots,dirChart`。
    if let Some(Value::Object(sec)) = core.get_mut("secLuneReturn") {
        let sec_dir_chart = dir_chart_for(v, sec.get("dirParams"))?;
        sec.insert("dirChart".into(), sec_dir_chart);
    }
    Ok(Value::Object(core))
}

/// Public chart requests use the same current controller projection and full
/// result as the actual Windows return endpoint. The native return workbench
/// keeps its independent settings adapter.
pub(crate) fn current_return_chart_entry(v: &Validated) -> Result<Value, ContractError> {
    let mut args = crate::predictive_reference_api::chart_entry_args(v)?;
    if v.params.get("zodiacal").is_none() {
        args.remove("zodiacal");
    }
    if v.module.kind == "lunarreturn" {
        for (target, natal) in [("dirLat", "lat"), ("dirLon", "lon")] {
            let fallback = args[natal].clone();
            args.entry(target).or_insert(fallback);
        }
    }
    let endpoint = format!("reference/java/predict/{}", v.module.kind);
    let reply = crate::reference_techniques::dispatch(&endpoint, &Value::Object(args))
        .ok_or(ContractError::InvalidInput)?
        .map_err(crate::calculate_engine_error)?;
    reply.get("Result").cloned().ok_or(ContractError::InvalidInput)
}

const RETURN_CLASSICAL_FIELDS: &[&str] = &[
    "termsVariant","leoBoundFirst","geminiBoundEmended","customTermsDay","customTermsNight",
    "triplicity","houseCuspAdvance","lotsDocReverse","nodeExaltation","dignityDebilities",
    "orbSystem","luminaryOrbBonus","lotReversal","westNodeType","sectBuffer","cazimiOrb",
    "combustOrb","underBeamsOrb","vocMode","vocIncludeOuter","starOrb","starOrbMode",
    "antisciaOrb","viaCombustaVariant","combustOwnChariotExempt","westLilithType","topocentricMoon",
    "stationMarking","hermeticLotsReversal","erosConstruction","lotFortuneVariant",
    "lotFatherCombustAlt","lotProjection","almutenTripMode","planetaryHourMethod",
    "aspectIncludeCusps","aspectIncludeLots","aspectIncludeMidpoints","vulcanCalc","orbs","orbScale",
];
const RETURN_CLASSICAL_CONTEXT: &[&str] = &[
    "termsVariant","leoBoundFirst","geminiBoundEmended","customTermsDay","customTermsNight",
    "triplicity","houseCuspAdvance","lotsDocReverse","nodeExaltation","dignityDebilities",
    "orbSystem","luminaryOrbBonus",
];
const NATIVE_RETURN_LAT: &str = "_nativeReturnLatitude";
const NATIVE_RETURN_LON: &str = "_nativeReturnLongitude";
const NATIVE_BIRTH_LAT: &str = "_nativeBirthLatitude";
const NATIVE_BIRTH_LON: &str = "_nativeBirthLongitude";
fn return_derived_args(mut args: Map<String,Value>) -> Map<String,Value> {
    for key in RETURN_CLASSICAL_FIELDS {
        if !RETURN_CLASSICAL_CONTEXT.contains(key) { args.remove(*key); }
    }
    args.remove(NATIVE_RETURN_LAT);
    args.remove(NATIVE_RETURN_LON);
    args.remove(NATIVE_BIRTH_LAT);
    args.remove(NATIVE_BIRTH_LON);
    // Return charts replace the natal coordinates; their timing must not
    // retain the raw coordinate lists belonging to the natal PerChart.
    args.remove("_sourcePerChartLat");
    args.remove("_sourcePerChartLon");
    args
}

/// Adapter for the desktop panel's flat birth and independent return-location fields.
pub fn return_native(params: &Value) -> Result<Value, ContractError> {
    let is_solar = match params.get("returnType").and_then(Value::as_str).unwrap_or("solar") {
        "solar" => true,
        "lunar" => false,
        _ => return Err(ContractError::InvalidInput),
    };
    let kind=if is_solar {"solarreturn"} else {"lunarreturn"};
    let module=crate::find_module(kind).ok_or(ContractError::InvalidInput)?;
    let mut base=Map::new();
    let mut options=Map::new();
    if let Some(southchart) = params.get("southchart") {
        options.insert(
            "southchart".into(),
            json!(xuanyu_ephe::java_parameters::boolean(Some(southchart), false)),
        );
    }
    for key in ["date","time","zone","gender","hsys","zodiacal"] {
        if let Some(value)=params.get(key) {
            base.insert(key.into(),if key=="zodiacal" {native_zodiac_code(value)} else {value.clone()});
        }
    }
    for (short,long,limit) in [("lat","latitude",90.0),("lon","longitude",180.0)] {
        let value=params.get(short).or_else(||params.get(long)).ok_or(ContractError::InvalidInput)?;
        let degrees=xuanyu_ephe::chart_parameters::coordinate(Some(value),f64::NAN,limit)
            .map_err(|_|ContractError::InvalidInput)?;
        if !degrees.is_finite() { return Err(ContractError::InvalidInput); }
        base.insert(long.into(),json!(degrees));
        // Native callers may supply the reference endpoint's original
        // coordinate string. Preserve its precision; legacy numeric inputs
        // continue through java_args' arcminute conversion.
        if value.is_string() {
            options.insert(short.into(),value.clone());
            options.insert(if short=="lat" {NATIVE_BIRTH_LAT} else {NATIVE_BIRTH_LON}.into(),value.clone());
        }
    }
    for (source,target) in [("targetDate","targetDate"),("targetTime","targetTime"),
        ("returnZone","targetZone"),
        ("solarReturnVariant","solarReturnVariant"),("returnLatitudeMode","returnLatitudeMode"),
        ("siderealAyanamsa","siderealAyanamsa"),("userAyanT0","userAyanT0"),("userAyanDeg","userAyanDeg")] {
        if let Some(value)=params.get(source).filter(|v|!v.is_null()) { options.insert(target.into(),value.clone()); }
    }
    for (source,target,limit) in [("returnLat","targetLatitude",90.0),("returnLon","targetLongitude",180.0)] {
        if let Some(value)=params.get(source).filter(|v|!v.is_null()) {
            let degrees=xuanyu_ephe::chart_parameters::coordinate(Some(value),f64::NAN,limit)
                .map_err(|_|ContractError::InvalidInput)?;
            if !degrees.is_finite() { return Err(ContractError::InvalidInput); }
            options.insert(target.into(),json!(degrees));
            if value.is_string() {
                options.insert(if source=="returnLat" {NATIVE_RETURN_LAT} else {NATIVE_RETURN_LON}.into(),value.clone());
            }
        }
    }
    for key in RETURN_CLASSICAL_FIELDS {
        if let Some(value)=params.get(*key).filter(|v|!v.is_null()) {options.insert((*key).into(),value.clone());}
    }
    let mut validated=Validated{module,params:Value::Object(base),options};
    normalize_native_predictive_scalars(&mut validated, params);
    let mut result=return_chart(&validated,is_solar)?;
    // A missing zodiac is only a calculation default, never an echoed input.
    // Keep both return holders consistent with webpredictsrv's conditional
    // parameter copy (the explicit numeric and named forms remain intact).
    if params.get("zodiacal").is_none() {
        for pointer in ["/dirParams","/secLuneReturn/dirParams"] {
            if let Some(Value::Object(args))=result.pointer_mut(pointer) {args.remove("zodiacal");}
        }
    }
    // The reference echoes the original zodiac representation in each
    // returned dirParams, including a second lunar return if present.
    if let Some(value)=params.get("zodiacal").filter(|v|matches!(v.as_str(),Some("Tropical"|"Sidereal"))) {
        result["dirParams"]["zodiacal"]=value.clone();
        if let Some(second)=result.get_mut("secLuneReturn") {
            second["dirParams"]["zodiacal"]=value.clone();
        }
    }
    Ok(result)
}

/// 返照响应里**不依赖 PerChart 全装配**的五段：`date/pos/chart/dirParams/lots`。
fn return_chart_core(v: &Validated, is_solar: bool) -> Result<Map<String, Value>, ContractError> {
    let mut args = java_args(v);
    args.remove(NATIVE_RETURN_LAT);
    args.remove(NATIVE_RETURN_LON);
    args.remove(NATIVE_BIRTH_LAT);
    args.remove(NATIVE_BIRTH_LON);
    if let Some(value)=v.options.get("solarReturnVariant") { args.insert("solarReturnVariant".into(),value.clone()); }
    if let Some(value)=v.options.get("returnLatitudeMode") { args.insert("returnLatitudeMode".into(),value.clone()); }
    let natal = NatalChart::load(&args)?;
    // The original predictor reads the southern natal longitude, then builds
    // the return chart without applying a second southern rotation.
    args.remove("southchart");
    let (date_text, time_text, _seed_jd) = target_parts(v)?;
    let pos = return_position(v, &natal, &args)?;
    // 种子时刻（返照地时区解释）。
    // - 太阳返照：目标时刻按返照地时区解释，搜索前退两天（`perpredict.py:3282`）；
    // - 月亮返照：**强制当月 1 日 00:00**（`perpredict.py:2160`
    //   `parts = dt.split('/'); dt = '{0}/{1}/01'; tm = '00:00'`），否则会在月中随机收敛到不同回照。
    let (seed_date, seed_time) = if is_solar {
        (date_text.clone(), time_text.clone())
    } else {
        let (year,month,_)=xuanyu_ephe::civil_calendar::parse_date(&date_text,1)
            .map_err(|_|ContractError::InvalidInput)?;
        (xuanyu_ephe::civil_calendar::format_display_date(
            xuanyu_ephe::civil_calendar::display_year(year),month,1,'-'), "00:00:00".to_string())
    };
    let asporb = v.options.get("asporb").and_then(Value::as_f64).unwrap_or(1.0);
    let built = build_return_chart(
        &natal,
        &args,
        &pos,
        &seed_date,
        &seed_time,
        is_solar,
        asporb,
    )?;
    let mut core = built.core;
    // `perpredict.py:2160-2193`：月亮返照里，若**首次返照日 < 当月 5 日**，还要再算一次
    // 「当月 21 日 00:00 起搜」的返照；若该次返照仍落在**同一个月**，则作为 `secLuneReturn`
    // 附在第一返照之后（键序：`date,pos,chart,dirParams,lots,secLuneReturn[,dirChart]`）。
    // 金标铁证：`lunarreturn` 16 例里只有 b08（2024-06-21）带该键。
    if !is_solar && built.day < 5 {
        let second_seed = xuanyu_ephe::civil_calendar::format_display_date(built.year as i32,built.month as u32,21,'-');
        let second = build_return_chart(
            &natal,
            &args,
            &pos,
            &second_seed,
            "00:00:00",
            is_solar,
            asporb,
        )?;
        // Python 只比较月份字符串（`parts[1] == m`），年份不参与判据。
        if second.month == built.month {
            core.insert("secLuneReturn".into(), Value::Object(second.core));
        }
    }
    Ok(core)
}

/// 单次返照盘的装配结果：显示日期串 + 从日期串拆出的年月日 + 五段载荷。
#[allow(dead_code)]
struct ReturnChart {
    jd: f64,
    stamp_date: String,
    year: i64,
    month: i64,
    day: i64,
    core: Map<String, Value>,
}

struct ReturnPosition {
    lat: f64,
    lon: f64,
    zone: String,
    lat_arg: Value,
    lon_arg: Value,
}

/// 一次返照盘的完整装配：`{date, pos, chart{objects,aspects}, dirParams, lots}`。
///
/// 与 [`return_chart_core`] 拆开是为了复刻 `perpredict.py:2160-2193` 的「二次月亮返照」——
/// 同一套流程要用不同种子时刻跑两遍。
#[allow(clippy::too_many_arguments)]
fn build_return_chart(
    natal: &NatalChart,
    args: &Map<String, Value>,
    pos: &ReturnPosition,
    seed_date: &str,
    seed_time: &str,
    is_solar: bool,
    asporb: f64,
) -> Result<ReturnChart, ContractError> {
    let pos_zone = pos.zone.as_str();
    let mut seed_args = Map::new();
    seed_args.insert("date".into(), json!(seed_date));
    seed_args.insert("time".into(), json!(seed_time));
    seed_args.insert("zone".into(), json!(pos_zone));
    let seed = xuanyu_ephe::chart_parameters::chart_time(&Value::Object(seed_args))
        .map_err(|_| ContractError::InvalidInput)?;
    let seed_jd = if is_solar {
        // Match Datetime.fromJD(seed.jd - SR_SEED_BACK_DAYS, utcoffset),
        // including its reconstruction before the forward search.
        let offset = xuanyu_ephe::chart_parameters::zone(Some(&json!(pos_zone)))
            .map_err(|_| ContractError::InvalidInput)?.0;
        let (day, hours, _, _) = flatlib_local_parts(seed.jd - 2.0, offset);
        day + hours / 24.0 - offset / 24.0 - 0.5
    } else {
        seed.jd
    };

    let (body_name, body_id) = if is_solar { ("Sun", 0) } else { ("Moon", 1) };
    let natal_lon = natal
        .object_lon(body_name)
        .ok_or_else(|| ContractError::Engine(format!("本命盘缺少{body_name}黄经")))?;
    // ⚠️ `EphemerisSession::new` 会持有进程级 `SESSION_LOCK`（见 `xuanyu_ephe`），
    // 因此**必须在块作用域内用后立即 drop**，否则随后 `compute_western_chart` 再建会话会自锁。
    let sidereal=xuanyu_ephe::chart_parameters::is_sidereal(&Value::Object(args.clone()));
    let flags = xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED | if sidereal {xuanyu_ephe::SIDEREAL} else {0};
    let return_jd = {
        // v3.17.0: dateSolarReturn / dateLunarReturn preserve natal chart's sidereal_mode.
        let session = ephemeris_session(args)?;
        let precise=return_moment_jd(&session, seed_jd, natal_lon, body_id, flags)
            .map_err(ContractError::Engine)?;
        if is_solar && args.get("solarReturnVariant").and_then(Value::as_str)==Some("hellenistic") {
            let moon=natal.object_lon("Moon").ok_or(ContractError::InvalidInput)?;
            let first=return_moment_jd(&session,precise-17.0,moon,1,flags).map_err(ContractError::Engine)?;
            let second=return_moment_jd(&session,first+2.0,moon,1,flags).map_err(ContractError::Engine)?;
            if (first-precise).abs()<=(second-precise).abs(){first}else{second}
        } else { precise }
    };
    build_return_chart_from_jd(natal, args, pos, return_jd, asporb, kinperchart::PerChart::new)
}

fn build_return_chart_from_jd(
    natal: &NatalChart, args: &Map<String, Value>, pos: &ReturnPosition,
    return_jd: f64, asporb: f64,
    build_chart: fn(&Value) -> Result<kinperchart::PerChart, String>,
) -> Result<ReturnChart, ContractError> {
    let (pos_lat, pos_lon, pos_zone) = (pos.lat, pos.lon, pos.zone.as_str());
    // 返照地时区（`targetZone || 本命时区`）下的本地时刻串。
    let pos_zone_offset = xuanyu_ephe::chart_parameters::zone(Some(&json!(pos_zone)))
        .map_err(|_| ContractError::InvalidInput)?
        .0;
    // `flatlib Datetime.fromJD` 重建：**盘按重建后的 jd 计算**，显示串按 `floatSlist` 分级 floor。
    // Python 实际链路是「搜索得到 jd → `Datetime.fromJD` 得到 srDate（重建 1 次）→ `Chart(srDate)`
    // 用 srDate.jd 建盘 → 显示再用 `Datetime.fromJD(srDate.jd)` 重建 1 次」，即**两次重建**；
    // 单次重建会让 .5 秒边界处的秒位偏 1，故这里严格照做两次。
    let (day1, hours1, _d1, _t1) = flatlib_local_parts(return_jd, pos_zone_offset);
    let sr_jd = day1 + hours1 / 24.0 - pos_zone_offset / 24.0 - 0.5;
    let (_day2, local_hours, _date2, _time2) =
        flatlib_local_parts(sr_jd, pos_zone_offset);
    // 显示串走 `flatlib/datetime.py:253 getLocalGregoDate` → `sweJdnDate` 的
    // `swisseph.jdut1_to_utc(localJD, geoflag)`（**不是** `Date/Time` 手工拆解）。
    // 它返回 `(y,m,d,h,mi,sec: float)`，`toCNString` 用 `'%02d' % sec` → **截断**小数秒
    // （实测 solarreturn b01：`sec=32.81032472848892` → 显示 `32`；手工拆解会给 `33`，差 1 秒）。
    // 同一口径的既有实现见 `web/src-tauri/src/astro_primary_direction_original.rs:257-272`。
    let (year, month, day, hour, minute, second) = {
        let session = ephemeris_session(args)?;
        let local_jd = sr_jd + pos_zone_offset / 24.0;
        session.ut1_to_utc(local_jd, local_jd >= 2299160.5)
    };
    let historical_year = if year <= 0 { year - 1 } else { year };
    let stamp_date = xuanyu_ephe::civil_calendar::format_display_date(historical_year,month,day,'-');
    let stamp_time = format!("{hour:02}:{minute:02}:{:02}", second as u32);
    let stamp = format!("{stamp_date} {stamp_time}");
    // 给引擎的时刻串保留 9 位小数，使其按同一 jd 重建盘（`chart_time` 的 second 是 f64）。
    let chart_time_text = precise_time_text(local_hours);

    // 返照盘：`Chart(srDate, pos, zodiacal, hsys=natal.hsys, IDs=LIST_OBJECTS)`。
    let mut chart_args = return_derived_args(args.clone());
    chart_args.insert("date".into(), json!(stamp_date));
    chart_args.insert("time".into(), json!(chart_time_text));
    chart_args.insert("zone".into(), json!(pos_zone));
    chart_args.insert("lat".into(), pos.lat_arg.clone());
    chart_args.insert("lon".into(), pos.lon_arg.clone());
    let mut chart_args_value = Value::Object(chart_args);
    xuanyu_ephe::civil_calendar::reset_ad_for_date(&mut chart_args_value);
    let chart_args = chart_args_value.as_object().unwrap().clone();
    let return_perchart = build_chart(&Value::Object(chart_args))
        .map_err(ContractError::Engine)?;
    let chart_raw = return_perchart.chart();
    let flat = flat_objects(chart_raw.pointer("/chart/objects"));
    // `result.chart.objects` 按 lon 升序；`result.chart.aspects` 按盘内顺序（见 chart_order_objects）。
    let objects = sorted_by_lon(flat.clone());
    // PerPredict iterates the return chart's own object list. A BCE natal
    // chart may omit Chiron while its modern return includes it, so ordering
    // by the natal list moves that real return object to the wrong position.
    let aspect_objects = chart_order_objects(&Value::Array(flat), &return_perchart);
    let aspects = aspects_to_natal(&aspect_objects, &natal.aspect_objects, asporb);
    let lots = chart_raw
        .get("lots")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let mut core = Map::new();
    core.insert("date".into(), json!(stamp));
    core.insert("pos".into(), json!({ "lat": pos_lat, "lon": pos_lon }));
    core.insert("chart".into(), json!({ "objects": objects, "aspects": aspects }));
    core.insert(
        "dirParams".into(),
        json!({
            "date": stamp_date,
            "time": stamp_time,
            "zone": pos_zone,
            "lat": pos.lat_arg,
            "lon": pos.lon_arg,
            "hsys": args.get("hsys").cloned().unwrap_or(json!(0)),
            "zodiacal": args.get("zodiacal").cloned().unwrap_or(json!(0)),
            "siderealAyanamsa": natal.ayanamsa,
        }),
    );
    if natal.ayanamsa=="user" {
        if let Some(Value::Object(params))=core.get_mut("dirParams") {
            for key in ["userAyanT0","userAyanDeg"] {
                if let Some(value)=args.get(key) {params.insert(key.into(),value.clone());}
            }
        }
    }
    core.insert("lots".into(), json!(lots));
    Ok(ReturnChart {
        jd: sr_jd,
        stamp_date,
        year: historical_year as i64,
        month: month as i64,
        day: day as i64,
        core,
    })
}

/// 返照地的 `(lat, lon, zone)`：给了 `targetLatitude/targetLongitude/targetZone` 就用它，
/// 否则回落本命出生地与时区（`perpredict.py:2118 getSolarReturnByDatePos` 的 `pos` 入参）。
fn return_position(
    v: &Validated,
    natal: &NatalChart,
    args: &Map<String, Value>,
) -> Result<ReturnPosition, ContractError> {
    let target_lat = v.options.get("targetLatitude").and_then(Value::as_f64);
    let target_lon = v.options.get("targetLongitude").and_then(Value::as_f64);
    let lat = match target_lat {
        Some(value) => value,
        None => natal.lat,
    };
    let lon = match target_lon {
        Some(value) => value,
        None => natal.lon,
    };
    let natal_zone = args
        .get("zone")
        .and_then(Value::as_str)
        .unwrap_or("+00:00")
        .to_string();
    let zone = v
        .options
        .get("targetZone")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or(natal_zone);
    // 返照地坐标的**弧分口径往返**：Java `Direction.getValue` 先把十进制转成方向串
    // （度+弧分四舍五入），Python `perpredict` 收到方向串后再解析回十进制（`direction2value`）。
    // 金标铁证：solarreturn b01-tloc 请求 `targetLatitude = 40.71` →
    // `dirParams.lat = "40n43"` 且 `result.pos.lat = 40.71666666666667`（= 40 + 43/60），
    // 原始十进制 40.71 不会出现在响应里。
    let raw_lat = v.options.get(NATIVE_RETURN_LAT).or_else(|| target_lat.is_none().then(||v.options.get(NATIVE_BIRTH_LAT)).flatten());
    let raw_lon = v.options.get(NATIVE_RETURN_LON).or_else(|| target_lon.is_none().then(||v.options.get(NATIVE_BIRTH_LON)).flatten());
    let lat = if raw_lat.is_some() { lat } else { quantize_direction(lat, true)? };
    let lon = if raw_lon.is_some() { lon } else { quantize_direction(lon, false)? };
    Ok(ReturnPosition { lat,lon,zone,
        lat_arg: raw_lat.cloned().unwrap_or_else(||json!(format_coord(lat,true))),
        lon_arg: raw_lon.cloned().unwrap_or_else(||json!(format_coord(lon,false))) })
}

/// 十进制 → 方向串（弧分四舍五入）→ 十进制，复刻 Java/Python 两端的坐标往返。
fn quantize_direction(value: f64, is_lat: bool) -> Result<f64, ContractError> {
    let text = format_coord(value, is_lat);
    let maximum = if is_lat { 90.0 } else { 180.0 };
    xuanyu_ephe::chart_parameters::coordinate(Some(&json!(text)), 0.0, maximum)
        .map_err(|_| ContractError::InvalidInput)
}

/// `targetDate`/`targetTime` 原文拆分（返照把种子时刻按「返照地时区」重建）。
fn target_parts(v: &Validated) -> Result<(String, String, Option<f64>), ContractError> {
    let date = v
        .options
        .get("targetDate")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or(ContractError::InvalidInput)?
        .to_string();
    let time = v
        .options
        .get("targetTime")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("00:00:00")
        .to_string();
    Ok((date, time, None))
}

/// `perpredict.py:313 dateSolarReturn` / `:330 dateLunarReturn` 的寻根迭代。
fn return_moment_jd(
    session: &xuanyu_ephe::EphemerisSession,
    seed_jd: f64,
    natal_lon: f64,
    body: i32,
    flags: i32,
) -> Result<f64, String> {
    let (mean_motion, label) = if body == 0 {
        (SUN_MEAN_MOTION, "太阳")
    } else {
        (MOON_MEAN_MOTION, "月亮")
    };
    let lon_at = |jd: f64| -> Result<f64, String> { Ok(session.planet(jd, body, flags)?[0]) };
    let mut jd = seed_jd;
    let mut current = lon_at(jd)?;
    // `delta = -helper.absDistance(sun, lon)`（absDistance = (lon - sun) % 360）。
    let mut delta = -norm360(natal_lon - current);
    let mut guard = 0;
    while delta.abs() > SOLAR_RETURN_MAX_ERROR {
        jd -= delta / mean_motion;
        current = lon_at(jd)?;
        // `helper.distance(ang1, ang2) = (ang1 - ang2 + 180) % 360 - 180`。
        delta = znorm(current - natal_lon);
        guard += 1;
        if guard > 20_000 {
            return Err(format!("{label}返照搜索未收敛"));
        }
    }
    // v3.16.0: 收敛后再补一步牛顿残差修正（与 perpredict.py dateSolarReturn/dateLunarReturn 一致）。
    jd -= delta / mean_motion;
    Ok(jd)
}

/// `/astroextra/returns` uses the natal wall clock as its annual search seed,
/// then rebuilds each chart from the rounded civil second. This is distinct
/// from the full-precision chart returned by `/predict/solarreturn`.
pub fn return_timeline(params: &Value) -> Result<Value, ContractError> {
    let mut args = params.as_object().cloned().ok_or(ContractError::InvalidInput)?;
    for (short,long,limit,is_lat) in [("lat","latitude",90.0,true),("lon","longitude",180.0,false)] {
        let value=args.get(short).or_else(||args.get(long));
        let degrees=xuanyu_ephe::chart_parameters::coordinate(value, f64::NAN, limit)
            .map_err(ContractError::Engine)?;
        if !degrees.is_finite(){return Err(ContractError::InvalidInput);}
        let text=if let Some(original)=value.and_then(Value::as_str).filter(|s|s.to_lowercase().contains(['n','s','e','w'])) {
            original.to_string()
        } else {
            let marker=match (is_lat,degrees<0.0){(true,true)=>'s',(true,false)=>'n',(false,true)=>'w',(false,false)=>'e'};
            let absolute=degrees.abs();let whole=absolute.floor();
            format!("{}{marker}{:.9}",whole as i64,(absolute-whole)*60.0)
        };
        args.insert(short.into(),json!(text));
        // PerChart otherwise prefers stale latitude/longitude over explicit lat/lon.
        args.remove(long);
    }
    let natal=NatalChart::load(&args)?;
    let sun=natal.object_lon("Sun").ok_or(ContractError::InvalidInput)?;
    let moon=natal.object_lon("Moon").ok_or(ContractError::InvalidInput)?;
    let zone=args.get("zone").and_then(Value::as_str).ok_or(ContractError::InvalidInput)?;
    let zone_hours=xuanyu_ephe::chart_parameters::zone(Some(&json!(zone)))
        .map_err(|_|ContractError::InvalidInput)?.0;
    let birth_date=args.get("date").and_then(Value::as_str).ok_or(ContractError::InvalidInput)?;
    let ad=args.get("ad").and_then(Value::as_i64).unwrap_or(1);
    let (birth_year,_,_)=xuanyu_ephe::civil_calendar::parse_date(birth_date,ad).map_err(ContractError::Engine)?;
    let start=args.get("startYear").and_then(Value::as_i64).filter(|x|*x!=0)
        .map(|x|xuanyu_ephe::civil_calendar::astro_year(x as i32)).unwrap_or(birth_year);
    let count=args.get("count").and_then(Value::as_i64).unwrap_or(10).clamp(1,40);
    let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(&Value::Object(args.clone()));
    let flags=xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED |
        if sidereal {xuanyu_ephe::SIDEREAL} else {0};
    let year_days = if sidereal { 365.25636 } else { 365.24219 };
    let mut rows=Vec::new();
    for year in start..start+count as i32 {
        let display=xuanyu_ephe::civil_calendar::display_year(year);
        // v3.17.0: solar return uses solarReturnNearAnniversary; lunar return seeds at Jan 1 00:00:00.
        let sr_raw_seed = natal.jd + (year - birth_year) as f64 * year_days - 10.0;
        let (sr_day, sr_hours, _, _) = flatlib_local_parts(sr_raw_seed, zone_hours);
        let solar_seed_jd = sr_day + sr_hours / 24.0 - zone_hours / 24.0 - 0.5;
        let mut lunar_seed=args.clone();
        lunar_seed.insert("date".into(),json!(xuanyu_ephe::civil_calendar::format_display_date(display,1,1,'/')));
        lunar_seed.insert("time".into(),json!("00:00:00"));
        lunar_seed.insert("ad".into(),json!(if display<0 {-1} else {1}));
        let lunar_seed_jd=xuanyu_ephe::chart_parameters::chart_time(&Value::Object(lunar_seed))
            .map_err(|_|ContractError::InvalidInput)?.jd;
        let mut row=json!({"year":display});
        for (body,lon,seed_jd,date_key,asc_key) in [(0,sun,solar_seed_jd,"solarReturn","solarAsc"),(1,moon,lunar_seed_jd,"lunarReturn","lunarAsc")] {
            let jd={let session=ephemeris_session(&args)?;
                return_moment_jd(&session,seed_jd,lon,body,flags).map_err(ContractError::Engine)?};
            let (day,hours,_,_)=flatlib_local_parts(jd,zone_hours);
            let rebuilt=day+hours/24.0-zone_hours/24.0-0.5;
            let stamp=xuanyu_ephe::civil_calendar::local_datetime(rebuilt,zone_hours);
            let mut chart_args=args.clone();
            chart_args.insert("date".into(),stamp["date"].clone());
            chart_args.insert("time".into(),stamp["time"].clone());
            let mut chart_value=Value::Object(chart_args);
            xuanyu_ephe::civil_calendar::reset_ad_for_date(&mut chart_value);
            let point=kinperchart::PerChart::new(&chart_value).ok()
                .and_then(|chart| chart.chart().pointer("/chart/objects").and_then(Value::as_array)
                    .and_then(|xs|xs.iter().find(|x|x["id"]=="Asc")).cloned())
                .map(|p|json!({"id":"Asc","lon":p["lon"],"lat":p["lat"],"sign":p["sign"],"signlon":p["signlon"],"lonspeed":0}))
                .unwrap_or(Value::Null);
            row[date_key]=stamp;row[asc_key]=point;
        }
        rows.push(row);
    }
    Ok(json!({"rows":rows}))
}

#[cfg(test)]
mod return_timeline_parity_tests {
    use super::*;
    #[test]
    fn source_uses_birth_clock_and_rounded_chart_time_for_timeline() {
        let args = json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,"startYear":2026,"count":1});
        let row = &return_timeline(&args).unwrap()["rows"][0];
        assert_eq!(row["solarReturn"]["datetime"], "2027-01-01 11:37:38");
        assert_eq!(row["lunarReturn"]["datetime"], "2026-01-21 12:34:58");
        assert!((row["solarAsc"]["lon"].as_f64().unwrap()-7.231879966936869).abs()<1e-8);
        assert!((row["lunarAsc"]["lon"].as_f64().unwrap()-52.83038854002345).abs()<1e-8);
    }
    #[test]
    fn explicit_dms_coordinates_take_precedence_over_aliases() {
        let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "latitude":30,"longitude":120,"lat":"30n30:30","lon":"120e12:30",
            "hsys":1,"zodiacal":0,"startYear":2026,"count":1});
        let row=&return_timeline(&args).unwrap()["rows"][0];
        assert!((row["solarAsc"]["lon"].as_f64().unwrap()-7.5851404191399086).abs()<1e-8);
    }
}

#[cfg(test)]
#[path = "legacy_western_current.rs"]
mod legacy_western_current;

#[cfg(test)]
mod return_native_adapter_tests {
    use super::*;
    #[test]
    fn v313_return_text_zodiac_preserves_wire_value_and_numeric_calculation() {
        // Installed reference 7d09acb4: July has two lunar returns; both
        // echo the exact request while the chart uses the chosen zodiac.
        for (number,text) in [(0,"Tropical"),(1,"Sidereal")] {
            for kind in ["solar","lunar"] {
                let mut args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                    "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":number,
                    "siderealAyanamsa":"lahiri","returnType":kind,"targetDate":"2026/07/01",
                    "targetTime":"12:00:00","returnZone":"+08:00","asporb":1});
                let numeric=return_native(&args).unwrap();
                args["zodiacal"]=json!(text);
                let mut named=return_native(&args).unwrap();
                assert_eq!(named["dirParams"]["zodiacal"],text,"{kind}");
                assert_eq!(named["dirChart"]["params"]["zodiacal"],text,"{kind}");
                named["dirParams"]["zodiacal"]=json!(number);
                if kind=="lunar" {
                    assert!(named.get("secLuneReturn").is_some());
                    assert_eq!(named["secLuneReturn"]["dirParams"]["zodiacal"],text);
                    assert_eq!(named["secLuneReturn"]["dirChart"]["params"]["zodiacal"],text);
                    named["secLuneReturn"]["dirParams"]["zodiacal"]=json!(number);
                }
                assert_eq!(numeric,named,"{kind} {text} must calculate like numeric {number}");
            }
        }
    }
    #[test]
    fn historical_return_dates_follow_reference_for_both_bodies() {
        let mut args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
            "targetDate":"-0044/03/15","targetTime":"12:00:00","returnZone":"+08:00"});
        args["returnType"]=json!("solar");
        let solar=return_native(&args).unwrap();
        assert_eq!(solar["date"],legacy_western_current::return_assertion("historical-solar",&args,"date","-0043-01-02 23:11:50"));
        assert_eq!(solar["dirParams"]["date"],"-0043-01-02");
        assert_eq!(solar["dirChart"]["params"]["ad"],-1);
        assert_eq!(
            solar["dirChart"]["params"]["pdSyncRev"],
            crate::reference_techniques::PD_SYNC_REV
        );
        args["returnType"]=json!("lunar");
        let lunar=return_native(&args).unwrap();
        assert_eq!(lunar["date"],legacy_western_current::return_assertion("historical-lunar",&args,"date","-0044-03-18 05:44:42"));
        assert_eq!(lunar["dirParams"]["date"],"-0044-03-18");
        assert_eq!(lunar["dirChart"]["params"]["ad"],-1);
        assert_eq!(
            lunar["dirChart"]["params"]["pdSyncRev"],
            crate::reference_techniques::PD_SYNC_REV
        );
    }

    #[test]
    fn native_lunar_return_preserves_the_southern_natal_chart() {
        // Current Windows Java /predict/lunarreturn, lunarreturn/southern-sidereal.
        let mut args = json!({
            "date": "1990/01/01", "time": "12:00:00", "zone": "+10:00",
            "lat": "33s52", "lon": "151e12", "hsys": 0, "zodiacal": 1,
            "siderealAyanamsa": "raman", "southchart": true, "returnType": "lunar",
            "targetDate": "2026/05/18", "targetTime": "10:30:00", "returnZone": "+10:00",
            "returnLat": "30n15", "returnLon": "120e10", "asporb": 1
        });
        let lunar = return_native(&args).unwrap();
        assert_eq!(lunar["date"], "2026-05-23 16:16:38");
        assert_eq!(lunar["chart"]["objects"][0]["id"], "Chiron");
        assert_eq!(lunar["dirChart"]["params"]["birth"], "2026-05-23 16:16:38");
        args["southchart"] = json!(false);
        assert_eq!(return_native(&args).unwrap()["date"], "2026-05-11 02:57:02");
    }

    #[test]
    fn native_return_keeps_natal_and_return_locations_separate() {
        let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
            "returnType":"solar","targetDate":"2026/01/01","targetTime":"12:00:00",
            "returnZone":"-05:00","returnLat":"40n43","returnLon":"74w00"});
        let result=return_native(&args).unwrap();
        assert_eq!(result["pos"]["lat"],40.0+43.0/60.0);
        assert_eq!(result["pos"]["lon"],-74.0);
        assert_eq!(result["dirParams"]["zone"],"-05:00");
        assert_eq!(result["date"],legacy_western_current::return_assertion("location-precise",&args,"date","2026-12-31 22:37:37"));
        assert!(result["dirChart"]["chart"]["objects"].as_array().is_some_and(|v|!v.is_empty()));
        let mut projected_args=args.clone();projected_args["returnLatitudeMode"]=json!("withLatitude");
        let projected=return_native(&projected_args).unwrap();
        assert_eq!(projected["dirChart"]["params"]["returnLatitudeMode"],"withLatitude");
        let objects=projected["dirChart"]["chart"]["objects"].as_array().unwrap();
        for (id,house) in [("Neptune","House7"),("Saturn","House7"),("Uranus","House9"),
            ("Jupiter","House12"),("Mars","House12"),("Moon","House2"),("Venus","House3"),
            ("Mercury","House4"),("Sun","House4"),("Pluto","House5")] {
            let source=legacy_western_current::return_assertion("location-with-latitude",&projected_args,&format!("house:{id}"),house);
            assert_eq!(objects.iter().find(|o|o["id"]==id).unwrap()["house"],source,"{id}");
        }
    }
    #[test]
    fn native_return_preserves_south_and_west_zero_coordinates() {
        for (kind,date) in [("solar","2026/01/01"),("lunar","2026/07/01")] {
            let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,
                "returnType":kind,"targetDate":date,"targetTime":"12:00:00",
                "returnZone":"+08:00","returnLat":"0s00","returnLon":"0w00"});
            let result=return_native(&args).unwrap();
            for path in ["/dirParams","/dirChart/params"] {
                assert_eq!(result.pointer(&format!("{path}/lat")).unwrap(),"0s00","{kind} {path}");
                assert_eq!(result.pointer(&format!("{path}/lon")).unwrap(),"0w00","{kind} {path}");
            }
            if kind=="lunar" { assert!(result.get("secLuneReturn").is_some(),"July must cover the second lunar return"); }
            if let Some(second)=result.get("secLuneReturn") {
                for path in ["/dirParams","/dirChart/params"] {
                    assert_eq!(second.pointer(&format!("{path}/lat")).unwrap(),"0s00","second {path}");
                    assert_eq!(second.pointer(&format!("{path}/lon")).unwrap(),"0w00","second {path}");
                }
            }
        }
    }
    #[test]
    fn hellenistic_variant_uses_the_nearest_lunar_return() {
        let mut args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "latitude":30,"longitude":120,"hsys":1,"zodiacal":0,"returnType":"solar",
            "targetDate":"2026/01/01","targetTime":"12:00:00"});
        let precise=return_native(&args).unwrap();
        assert_eq!(precise["date"],legacy_western_current::return_source("hellenistic-precise",&args)["date"]);
        args["solarReturnVariant"]=json!("hellenistic");
        let traditional=return_native(&args).unwrap();
        assert_eq!(traditional["date"],legacy_western_current::return_source("hellenistic-birth-location",&args)["date"]);
        assert_ne!(traditional["date"],precise["date"]);
        args["returnZone"]=json!("-05:00");args["returnLat"]=json!("40n43");args["returnLon"]=json!("74w00");
        assert_eq!(return_native(&args).unwrap()["date"],legacy_western_current::return_assertion("hellenistic-return-location",&args,"date","2027-01-11 03:10:55"));
    }
    #[test]
    fn sidereal_return_uses_reference_search_and_selected_ayanamsa() {
        for (mode,kind,date) in [("lahiri","solar","2026-01-01 17:35:13"),
            ("lahiri","lunar","2026-01-21 13:30:49"),
            ("raman","solar","2026-01-03 03:39:38"),
            ("raman","lunar","2026-01-21 16:11:32")] {
            let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,"siderealAyanamsa":mode,
                "returnType":kind,"targetDate":"2026/01/01","targetTime":"12:00:00"});
            let result=return_native(&args).unwrap();
            let source=legacy_western_current::return_assertion(&format!("sidereal-{mode}-{kind}"),&args,"date",date);
            assert_eq!(result["date"],source,"{mode} {kind}");
            assert_eq!(result["dirParams"]["siderealAyanamsa"],mode);
            assert_eq!(result["dirChart"]["params"]["siderealAyanamsa"],mode);
        }
    }
    #[test]
    fn user_ayanamsa_is_preserved_in_both_return_parameter_sets() {
        let args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":1,"siderealAyanamsa":"user",
            "userAyanT0":2451545,"userAyanDeg":24.5,"returnType":"solar",
            "targetDate":"2026/01/01","targetTime":"12:00:00"});
        let result=return_native(&args).unwrap();
        assert_eq!(result["date"],legacy_western_current::return_assertion("sidereal-user-solar",&args,"date","2027-01-01 08:39:02"));
        for path in ["/dirParams","/dirChart/params"] {
            assert_eq!(result.pointer(&format!("{path}/userAyanT0")).unwrap(),2451545);
            assert_eq!(result.pointer(&format!("{path}/userAyanDeg")).unwrap(),24.5);
        }
    }
    #[test]
    fn return_chart_uses_requested_classical_context() {
        let mut args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,"returnType":"solar",
            "targetDate":"2026/01/01","targetTime":"12:00:00","termsVariant":1});
        let result=return_native(&args).unwrap();
        let sun=result["dirChart"]["chart"]["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap();
        assert_eq!(sun["dignities"]["term"],"Mercury");
        args.as_object_mut().unwrap().remove("termsVariant");args["triplicity"]=json!("Ptolemaic");
        let result=return_native(&args).unwrap();
        let sun=result["dirChart"]["chart"]["objects"].as_array().unwrap().iter().find(|o|o["id"]=="Sun").unwrap();
        assert_eq!(sun["dignities"]["partTrip"],"");
    }
    #[test]
    fn return_latitude_mode_reaches_the_derived_chart_only() {
        let mut args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "latitude":30,"longitude":120,"hsys":1,"zodiacal":0,"returnType":"solar",
            "targetDate":"2026/01/01","targetTime":"12:00:00","solarReturnVariant":"hellenistic"});
        args["returnLatitudeMode"]=json!("ecliptic");let ordinary=return_native(&args).unwrap();
        let ordinary_args=args.clone();
        args["returnLatitudeMode"]=json!("withLatitude");let projected=return_native(&args).unwrap();
        assert_eq!(projected["dirParams"]["_isReturnChart"],1);
        let objects=projected["dirChart"]["chart"]["objects"].as_array().unwrap();
        let old_objects=ordinary["dirChart"]["chart"]["objects"].as_array().unwrap();
        let uranus=objects.iter().find(|o|o["id"]=="Uranus").unwrap();
        let old_uranus=old_objects.iter().find(|o|o["id"]=="Uranus").unwrap();
        // v3.12 perchart.py setupPlanets computes planethouse by longitude,
        // overrides planet.house by RA, then appends using planethouse. Thus
        // this list intentionally retains longitude placement while the
        // individual object's house reports the latitude-aware projection.
        assert_eq!(old_uranus["house"],legacy_western_current::return_assertion("latitude-ecliptic",&ordinary_args,"house:Uranus","House12"));
        assert_eq!(uranus["house"],legacy_western_current::return_assertion("latitude-withLatitude",&args,"house:Uranus","House11"));
        // The new source return date places Uranus in the same house in both
        // modes. Venus now exercises the original latitude projection boundary.
        let old_venus=old_objects.iter().find(|o|o["id"]=="Venus").unwrap();
        let venus=objects.iter().find(|o|o["id"]=="Venus").unwrap();
        assert_eq!(old_venus["house"],legacy_western_current::return_house("latitude-ecliptic",&ordinary_args,"Venus"));
        assert_eq!(venus["house"],legacy_western_current::return_house("latitude-withLatitude",&args,"Venus"));
        assert_ne!(old_venus["house"],venus["house"]);
        let houses=projected["dirChart"]["chart"]["houses"].as_array().unwrap();
        let old_houses=ordinary["dirChart"]["chart"]["houses"].as_array().unwrap();
        for house in houses {
            let old=old_houses.iter().find(|h|h["id"]==house["id"]).unwrap();
            assert_eq!(house["planets"],old["planets"],"{}",house["id"]);
        }
        assert!(houses.iter().find(|h|h["id"]==old_venus["house"]).unwrap()["planets"].as_array().unwrap().contains(&json!("Venus")));
    }
}

/// `flatlib/datetime.py:228 Datetime.fromJD` 的重建 + `angle.floatSlist` 的拆分（逐位对齐）。
///
/// 返回 `(本地日整数, 本地浮点小时, "YYYY-MM-DD", "HH:MM:SS")`：
/// - Python：`localJD = jd + utcoffset/24`；`date = Date(round(localJD))`；
///   `time = Time((localJD + 0.5 - date.jdn) * 24)` —— **盘按这个重建后的 jd 计算**，
///   而显示串再由 `angle.floatSlist`（逐级 `floor`，末位 1/60 秒 ≥30 进位）得到。
fn flatlib_local_parts(jd: f64, zone_offset: f64) -> (f64, f64, String, String) {
    let local_jd = jd + zone_offset / 24.0;
    // Python `round()` = 四舍六入五成双（banker's rounding）。
    let day = round_ties_even(local_jd);
    let hour_value = (local_jd + 0.5 - day) * 24.0;
    let (year, month, date) = civil_from_jdn(day);
    // `angle.floatSlist`：逐级 floor；`_roundSlist` 再按最后一级（1/60 秒）≥30 向秒进位。
    let mut hours = hour_value.floor();
    let mut minutes = ((hour_value - hours) * 60.0).floor();
    let sec_float = ((hour_value - hours) * 60.0 - minutes) * 60.0;
    let mut seconds = sec_float.floor();
    if sec_float - seconds >= 0.5 {
        seconds += 1.0;
    }
    if seconds >= 60.0 {
        seconds = 0.0;
        minutes += 1.0;
    }
    if minutes >= 60.0 {
        minutes = 0.0;
        hours += 1.0;
    }
    (
        day,
        hour_value,
        format!("{year:04}-{month:02}-{date:02}"),
        format!(
            "{:02}:{:02}:{:02}",
            hours as i64, minutes as i64, seconds as i64
        ),
    )
}

/// Python 的 `round()`（banker's rounding）对 `f64` 的实现。
fn round_ties_even(value: f64) -> f64 {
    let floor = value.floor();
    let diff = value - floor;
    if (diff - 0.5).abs() < f64::EPSILON * value.abs().max(1.0) * 4.0 {
        if (floor as i64) % 2 == 0 { floor } else { floor + 1.0 }
    } else if diff > 0.5 {
        floor + 1.0
    } else {
        floor
    }
}

/// JDN（整数日，含 .5 偏移已处理）→ 公历 (年, 月, 日)。
fn civil_from_jdn(jdn: f64) -> (i64, i64, i64) {
    let (year, month, day, _) =
        xuanyu_ephe::reverse_julian_day(jdn, jdn >= 2299160.5);
    (year as i64, month as i64, day as i64)
}

/// 把「本地浮点小时」写成 `HH:MM:SS.frac`（给引擎按同一 jd 重建盘用）。
fn precise_time_text(hour_value: f64) -> String {
    let hours = hour_value.floor();
    let minutes_total = (hour_value - hours) * 60.0;
    let minutes = minutes_total.floor();
    let seconds = (minutes_total - minutes) * 60.0;
    // 9 位小数足以让 `chart_time` 的 `hour + minute/60 + second/3600` 复原到浮点精度极限。
    format!("{:02}:{:02}:{:012.9}", hours as i64, minutes as i64, seconds)
}

/// 十进制度 → flatlib 的 `39n54` / `116e24` 形式（`helper` 的经纬度串口径）。
fn format_coord(value: f64, is_latitude: bool) -> String {
    // Direction strings such as 0s00/0w00 parse to IEEE negative zero.
    // A numerical comparison with zero loses that reference-side hemisphere.
    let hemisphere = if is_latitude {
        if value.is_sign_negative() { 's' } else { 'n' }
    } else if value.is_sign_negative() {
        'w'
    } else {
        'e'
    };
    let absolute = value.abs();
    let degrees = absolute.floor();
    let minutes = ((absolute - degrees) * 60.0).round();
    format!("{}{}{:02}", degrees as i64, hemisphere, minutes as i64)
}

/// `dirParams` 的经纬度 → `PerChart` 入参：**数值必须先转十进制字符串**。
///
/// `kinperchart::PerChart::new` 会把数值经纬度量化成 Java BFF 的方向串
/// （`-33.87 → "33s52" = -33.8667`，见 `rust/kinperchart/src/lib.rs:152-177` 与 `:902-919`），
/// 而旧 core 的 `PerChart(dirParams)`（`websrv/webpredictsrv.py:186-188`）拿到的是**原始数值**：
/// b08 金标 `dirChart.chart.geo.lat = -33.87`，量化后是 -33.8667（Asc 差 0.0148°，见
/// `rust/kinperchart/src/lib.rs:163-164`）。十进制字符串不是方向串，`quantize_geo` 原样透传
/// （`rust/kinperchart/src/lib.rs:903-906`），`chart_parameters::coordinate` 再按数值解析
/// （`rust/xuanyu-ephe/src/chart_parameters.rs:266-276`），值不变。
/// 返照场景的 `dirParams.lat` 本来就是方向串（`"40n43"`）→ 原样透传，行为不变。
fn geo_arg(value: Option<&Value>, fallback: &str) -> Value {
    match value {
        Some(Value::Number(number)) => json!(number.to_string()),
        Some(Value::String(text)) => json!(text),
        _ => json!(fallback),
    }
}

/// 裸 flatlib `Object` 的属性集随 `type` 变化（`flatlib/object.py` 的 `GenericObject` /
/// `MiddlePoints` / `Planet` 三族各自的 `__init__` 赋值集，序列化即 `asdict`）：
/// - `Planet`：15 键全有；
/// - `Middle`（中点 `SaturnMars/JupiterVenus/MoonSun`）：**无 `raspeed/declspeed`**；
/// - `Generic`（四轴 `Asc/MC/Desc/IC`）：**四个速度全无**。
/// 金标 `solarreturn`/`lunarreturn` 31 条 objects 逐条印证（`objects[1] Asc Generic` 11 键、
/// `objects[7] SaturnMars Middle` 13 键、其余 15 键）。
const FLAT_OBJECT_KEYS: [&str; 15] = [
    "id", "type", "lon", "lat", "ra", "decl", "sign", "signlon", "azimuth", "altitudeTrue",
    "altitudeAppa", "lonspeed", "latspeed", "raspeed", "declspeed",
];

/// `type` → 该对象实际存在的属性键（顺序同 [`FLAT_OBJECT_KEYS`]）。
fn flat_keys_for(object_type: Option<&str>) -> &'static [&'static str] {
    match object_type {
        // Generic：id/type/lon/lat/ra/decl/sign/signlon/azimuth/altitudeTrue/altitudeAppa
        Some("Generic") => &FLAT_OBJECT_KEYS[..11],
        // Middle：Generic 的 11 键 + lonspeed/latspeed
        Some("Middle") => &FLAT_OBJECT_KEYS[..13],
        _ => &FLAT_OBJECT_KEYS[..],
    }
}

/// 把引擎对象裁到 flatlib 裸对象口径（返照盘未过 PerChart 富化，见 `return_chart` 注释）。
fn flat_objects(rows: Option<&Value>) -> Vec<Value> {
    let out: Vec<Value> = rows
        .and_then(Value::as_array)
        .map(|rows| {
            rows.iter()
                .map(|row| {
                    let keys = flat_keys_for(row.get("type").and_then(Value::as_str));
                    let mut trimmed = Map::new();
                    for key in keys {
                        trimmed.insert(key.to_string(), row.get(key).cloned().unwrap_or(Value::Null));
                    }
                    // Current flatlib attaches the east point only to Asc.
                    // Preserve that source field when trimming the raw object.
                    if row.get("id").and_then(Value::as_str) == Some("Asc") {
                        if let Some(east_point) = row.get("eastPointLon") {
                            trimmed.insert("eastPointLon".to_string(), east_point.clone());
                        }
                    }
                    Value::Object(trimmed)
                })
                .collect()
        })
        .unwrap_or_default();
    out
}

/// 按 lon 升序（`getChartObjects` 的 `objs.sort(key=takeLon)`）。
fn sorted_by_lon(mut rows: Vec<Value>) -> Vec<Value> {
    rows.sort_by(|a, b| {
        a.get("lon")
            .and_then(Value::as_f64)
            .unwrap_or(0.0)
            .partial_cmp(&b.get("lon").and_then(Value::as_f64).unwrap_or(0.0))
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    rows
}

/// `dirChart`（整盘快照）：`{params, chart, receptions, mutuals, declParallel, aspects, lots,
/// surround, guoStarSect}` —— `chart` 是 `getChartObj()` 的 26 键，`surround`/`guoStarSect`
/// 分属 kinperchart Phase-3/4。未就绪时 `?` 透传 Err（**不占位**）。
fn dir_chart_for(v: &Validated, dir_params: Option<&Value>) -> Result<Value, ContractError> {
    let dir_params = dir_params
        .cloned()
        .ok_or_else(|| ContractError::Engine("返照缺少 dirParams".into()))?;
    let mut args = return_derived_args(java_args(v));
    args.remove("southchart");
    dir_chart_from(&args, &dir_params, crate::reference_techniques::PD_SYNC_REV)
}

/// `dirChart` 装配主体（`dir_chart_for` 的返照盘与 `givenyear` 的给定时点盘共用）。
///
/// `base_args` = 本命入参（`java_args` 同形：date/time/zone/lat/lon/gender/hsys/zodiacal/ad），
/// `dir_params` 的 date/time/zone/lat/lon 会覆盖它 —— 对应 `PerChart(dirParams)`。
fn dir_chart_from(
    base_args: &Map<String, Value>,
    dir_params: &Value,
    pd_sync_rev: &str,
) -> Result<Value, ContractError> {
    let stamp_date = dir_params.get("date").cloned().unwrap_or(json!(""));
    let stamp_time = dir_params.get("time").cloned().unwrap_or(json!(""));
    // 旧 core 用 dirParams 重建 PerChart（`cparams['date'/'time']` = 目标本地时刻）。
    let mut args = base_args.clone();
    args.insert("date".into(), stamp_date);
    args.insert("time".into(), stamp_time);
    let target_ad=if args.get("date").and_then(Value::as_str).unwrap_or("").trim().starts_with('-') {-1} else {1};
    args.insert("ad".into(),json!(target_ad));
    args.insert("zone".into(), dir_params.get("zone").cloned().unwrap_or(json!("+00:00")));
    args.insert("lat".into(), geo_arg(dir_params.get("lat"), "0n00"));
    args.insert("lon".into(), geo_arg(dir_params.get("lon"), "0e00"));
    for key in ["returnLatitudeMode","_isReturnChart","siderealAyanamsa","userAyanT0","userAyanDeg"] {
        if let Some(value)=dir_params.get(key) { args.insert(key.into(),value.clone()); }
    }
    let mut perchart_args = args.clone();
    // 旧 core 返照分支的 `PerChart` 走类默认 `strongRecption = True`（`perchart.py:891`），
    // 因为 `/predict/*` 的 `PredictiveController` 不像 `ChartController.java:459` 那样恒塞
    // `strongRecption=false`。口径差别见 `getReceptions()`（`perchart.py:2229`）：false 时多一条
    // `len(list) > 1` 的宽松分支 → 收受条目变多（金标 solarreturn b01 = 6 条，false 口径 7 条）。
    perchart_args.insert("strongRecption".into(), Value::Bool(true));
    let perchart = kinperchart::PerChart::new(&Value::Object(perchart_args))
        .map_err(ContractError::Engine)?;
    // `dirChart.params` = 旧 core 的**参数快照**（15 键，实测金标）：
    // `birth,ad,lat,lon,hsys,zone,tradition,zodiacal,siderealAyanamsa,doubingSu28,
    //  showPdBounds,pdtype,pdMethod,pdTimeKey,pdSyncRev`
    // `zodiacal` 这里始终是名称，dirParams 则回显数值或名称；
    // `birth` 是返照本地时刻串（`cparams['date'+'time']`）。
    let zodiacal_text = if xuanyu_ephe::chart_parameters::is_sidereal(&Value::Object(args.clone())) { "Sidereal" } else { "Tropical" };
    let birth = format!(
        "{} {}",
        dir_params.get("date").and_then(Value::as_str).unwrap_or(""),
        dir_params.get("time").and_then(Value::as_str).unwrap_or("")
    );
    let mut params_snapshot = json!({
        "birth": birth,
        "ad": args.get("ad").cloned().unwrap_or(json!(1)),
        "lat": dir_params.get("lat").cloned().unwrap_or(json!("0n00")),
        "lon": dir_params.get("lon").cloned().unwrap_or(json!("0e00")),
        "hsys": dir_params.get("hsys").cloned().unwrap_or(json!(0)),
        "zone": dir_params.get("zone").cloned().unwrap_or(json!("+00:00")),
        "tradition": false,
        "zodiacal": zodiacal_text,
        "siderealAyanamsa": dir_params.get("siderealAyanamsa").cloned().unwrap_or(json!("")),
        "doubingSu28": 0,
        "showPdBounds": 1,
        "pdtype": 0,
        "pdMethod": "core_alchabitius",
        "pdTimeKey": "Ptolemy",
        "pdSyncRev": pd_sync_rev,
    });
    if let Some(value)=dir_params.get("returnLatitudeMode") {
        params_snapshot["returnLatitudeMode"]=value.clone();
    }
    for key in ["userAyanT0","userAyanDeg"] {
        if let Some(value)=dir_params.get(key) {params_snapshot[key]=value.clone();}
    }
    // `dirChart.surround` 只有 `planets/attacks/houses` 三键：金标 32 例（solarreturn 16 +
    // lunarreturn 16）逐例都不含 `besiegement` —— 该键只在 `/chart`（astrology）走另一条
    // 序列化路径时出现，故这里按旧 core 形状剥掉（`surround.besiegement` 本身仍由
    // `kinperchart::surround()` 提供，供 natal `/chart` 侧使用）。
    let mut surround = perchart.surround().map_err(ContractError::Engine)?;
    if let Some(map) = surround.as_object_mut() {
        map.remove("besiegement");
    }
    Ok(json!({
        "params": params_snapshot,
        "chart": perchart.chart_obj().map_err(ContractError::Engine)?,
        "receptions": perchart.receptions().map_err(ContractError::Engine)?,
        "mutuals": perchart.mutuals().map_err(ContractError::Engine)?,
        "declParallel": perchart.decl_parallel().map_err(ContractError::Engine)?,
        "aspects": {
            "normalAsp": perchart.aspects().map_err(ContractError::Engine)?,
            "immediateAsp": perchart.immediate_aspects().map_err(ContractError::Engine)?,
            "signAsp": perchart.sign_aspects().map_err(ContractError::Engine)?,
        },
        "lots": perchart.pars().map_err(ContractError::Engine)?,
        "surround": surround,
        "guoStarSect": perchart.guo_star_sect().map_err(ContractError::Engine)?,
    }))
}

// ── `transits` = 参考 `/predict/givenyear`（**给定时点直接建盘**，不是行运搜索）──────────

/// `predict_native_method` 的 `transits` 分支（`astro_predictive_native` 端点）。
///
/// provenance：
/// - `astropy/websrv/webpredictsrv.py:152-196 givenyear`：`PerChart(data)` 取本命入参，
///   `params = {date,time,zone,lat:dirLat,lon:dirLon,hsys}`（`dirZone` 存在时覆盖 `zone`），
///   `asporb` 缺省 -1；`res = predict.getGivenYear(params, data["datetime"], GeoPos(dirLat,dirLon), asporb)`；
///   返回 dict 且含 `dirParams` 时再追加 `res["dirChart"] = getChartObj(res["dirParams"], PerChart(res["dirParams"]))`。
/// - `astropy/astrostudy/perpredict.py:2197-2221 getGivenYear`：`parts = datetime.split(" ")`；
///   `Chart(Datetime(helper.getChartDate(parts[0]), parts[1], params["zone"]), pos, zodiacal,
///   hsys=self.perchart.house, IDs=LIST_OBJECTS)`（**目标时刻按 `dirZone || zone` 解释**）；
///   `params["date"/"time"] = parts`、`params["siderealAyanamsa"] = self.perchart.siderealAyanamsa`、
///   `_fill_user_ayan(perchart, params)`；返回键序 `date,pos,chart,dirParams,lots`。
/// - `perpredict.py:352-394 getAspects`（= `aspects_to_natal`：盘内对象对**本命**对象，asporb<=0 用
///   `(nat.orb()+obj.orb())/2`）、`perchart.py getChartObjects`（= `flat_objects` 的 15/13/11 键裁剪）。
///
/// 与返照（`solarreturn`/`lunarreturn`）的差别只有一处：**时刻是给的，不是搜的** ——
/// 没有「太阳回到本命黄经」的求根，因此也不需要 `floatSlist` 的两次 jd 重建；
/// 金标 `date` 原样回显请求里的 `datetime` 串（`2026-10-02 12:00:00`），`dirParams.date`/`time` 是拆开的两段。
pub fn givenyear(params: &Value) -> Result<Value, ContractError> {
    // The UI can supply birth coordinates as decimal strings or DMS. Use
    // the same verified adapter as the other predictive pages, rather than
    // silently treating anything but a JSON number as Greenwich/equator.
    let natal_args = java_args(&native_target_validated(params, "planetaryarc")?);
    let natal = NatalChart::load(&natal_args)?;
    let datetime = params
        .get("datetime")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .ok_or(ContractError::InvalidInput)?;
    // `parts = datetime.split(" ")`：参考只取前两段，缺时刻会 IndexError（400 级），这里按 00:00:00 兜底。
    let (given_date, given_time) = match datetime.split_once(' ') {
        Some((date, time)) => (date.trim(), time.trim()),
        None => (datetime, "00:00:00"),
    };
    let dir_lat_value = params.get("dirLat").cloned().unwrap_or(json!(natal.lat));
    let dir_lon_value = params.get("dirLon").cloned().unwrap_or(json!(natal.lon));
    let dir_lat = xuanyu_ephe::chart_parameters::coordinate(Some(&dir_lat_value),natal.lat,90.0)
        .map_err(|_|ContractError::InvalidInput)?;
    let dir_lon = xuanyu_ephe::chart_parameters::coordinate(Some(&dir_lon_value),natal.lon,180.0)
        .map_err(|_|ContractError::InvalidInput)?;
    let zone_text = params
        .get("dirZone")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .or_else(|| params.get("zone").and_then(Value::as_str))
        .unwrap_or("+00:00");
    // 目标时刻盘：`Chart(givenDate, pos, zodiacal, hsys=natal.house, IDs=LIST_OBJECTS)`。
    // 经纬度用**数值**（`coordinate()` 数值直通，见 `chart_parameters.rs:266-276`），
    // 才能让 `chart.objects`/`dirChart.chart.geo` 落回金标的原样小数（b08 −33.87）。
    let mut chart_args = natal_args.clone();
    chart_args.insert("date".into(), json!(given_date));
    chart_args.insert("time".into(), json!(given_time));
    chart_args.insert("zone".into(), json!(zone_text));
    chart_args.insert("lat".into(), json!(dir_lat));
    chart_args.insert("lon".into(), json!(dir_lon));
    let chart_raw = xuanyu_western::astro_engine::compute_western_chart(&Value::Object(chart_args))
        .map_err(ContractError::Engine)?;
    let flat = flat_objects(chart_raw.pointer("/chart/objects"));
    let objects = sorted_by_lon(flat.clone());
    let aspect_objects = order_by_ids(&natal.aspect_objects, flat);
    // `asporb`：Python 签名缺省 -1，但旧 Java BFF 进 Python 前**恒定注入**（缺省 1，
    // 见本文件头部「asporb 旧 Java BFF 恒定注入」条）；金标实测即 1° 口径：
    // b01-t0 transits `Sun→Mars` 六合 delta 0.7798911223579239、`Saturn→Asc` 合 0.336877692092596，
    // 31×31 全表里只有 |delta-aspect| < 1 的对被收录（= asporb 1 → orb 1）；若按签名缺省 -1 走
    // (nat.orb()+obj.orb())/2，Sun 会多出 Ceres 六合 0.924 等 18 项，与金标不符。
    let asporb = params.get("asporb").and_then(Value::as_f64).unwrap_or(1.0);
    let aspects = aspects_to_natal(&aspect_objects, &natal.aspect_objects, asporb);
    let lots = chart_raw
        .get("lots")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    // Keep the input spelling in dirParams; GeoPos normalizes only `pos`.
    let mut dir_params = json!({
        "date": given_date,
        "time": given_time,
        "zone": zone_text,
        "lat": dir_lat_value,
        "lon": dir_lon_value,
        "hsys": natal_args.get("hsys").cloned().unwrap_or(json!(0)),
        "siderealAyanamsa": natal.ayanamsa,
    });
    if let Some(value)=params.get("zodiacal") {dir_params["zodiacal"]=value.clone();}
    if natal.ayanamsa=="user" {
        for key in ["userAyanT0","userAyanDeg"] {
            if let Some(value)=natal_args.get(key) {dir_params[key]=value.clone();}
        }
    }
    let dir_chart = dir_chart_from(&natal_args, &dir_params, "pd_method_sync_v28")?;
    let mut out = Map::new();
    out.insert("date".into(), json!(datetime));
    out.insert("pos".into(), json!({ "lat": dir_lat, "lon": dir_lon }));
    out.insert("chart".into(), json!({ "objects": objects, "aspects": aspects }));
    out.insert("dirParams".into(), dir_params);
    out.insert("lots".into(), json!(lots));
    out.insert("dirChart".into(), dir_chart);
    Ok(Value::Object(out))
}

use xuanyu_core::shared_primitives::{norm360 as norm_deg, SIGNS as ZODIAC_SIGNS};

fn set_lon_lat(payload: &mut Value, lon: f64, lat: f64, ra: f64, decl: f64) {
    let norm_lon = norm_deg(lon);
    payload["lon"] = json!(norm_lon);
    payload["lat"] = json!(lat);
    payload["ra"] = json!(norm_deg(ra));
    payload["decl"] = json!(decl);
    payload["sign"] = json!(ZODIAC_SIGNS[(norm_lon / 30.0) as usize % 12]);
    payload["signlon"] = json!(norm_lon % 30.0);
}

fn pd_chart_house(params:&Value)->(&'static str,u8) {
    let frame=params["pdFrame"].as_str().filter(|s|!s.is_empty()).or_else(||match params["pdMethod"].as_str().unwrap_or("core_alchabitius") {
        "placidus"=>Some("placidus"),"regiomontanus"=>Some("regiomontanus"),"campanus"=>Some("campanus"),
        "topocentric"=>Some("topocentric"),"meridian"=>Some("meridian"),"porphyry"=>Some("porphyry"),
        "equal_ecliptic"=>Some("equal"),"equal_hour_circle"=>Some("equal_hour_circle"),"morinus"=>Some("morinus"),
        "in_zodiaco_lon"|"in_zodiaco_abs"|"horosa_legacy"=>None,_=>Some("alcabitius")
    });
    match frame {
        Some("placidus")=>("Placidus",b'P'),Some("regiomontanus")=>("Regiomontanus",b'R'),
        Some("campanus")=>("Campanus",b'C'),Some("topocentric")=>("Polich Page",b'T'),
        Some("meridian"|"equal_hour_circle")=>("Meridian",b'X'),Some("porphyry")=>("Porphyrius",b'O'),
        Some("equal")=>("Equal",b'A'),Some("wholesign")=>("Whole Sign",b'W'),
        Some("morinus")=>("Morinus",b'M'),Some("koch")=>("Koch",b'K'),
        Some(_)=>("Alcabitus",b'B'),None=>xuanyu_ephe::chart_parameters::HOUSE_SYSTEMS[xuanyu_ephe::chart_parameters::house_system(params.get("hsys"))],
    }
}

/// 主限法盘 by-date（`astropy/astrostudy/perpredict.py:1323-1410 getPrimaryDirectionChartByDate`）。
pub fn primary_directed_chart(params: &Value) -> Result<Value, ContractError> {
    let flattened = xuanyu_ephe::chart_parameters::flatten_options(params).map_err(ContractError::Engine)?;
    let params = &flattened;
    let mut natal_args = params.as_object().cloned().ok_or(ContractError::InvalidInput)?;
    for (short,long,limit,is_lat) in [("lat","latitude",90.0,true),("lon","longitude",180.0,false)] {
        let value=natal_args.get(short).or_else(||natal_args.get(long));
        let degrees=xuanyu_ephe::chart_parameters::coordinate(value,f64::NAN,limit).map_err(ContractError::Engine)?;
        if !degrees.is_finite(){return Err(ContractError::InvalidInput);}
        let text=if let Some(original)=value.and_then(Value::as_str).filter(|s|s.to_lowercase().contains(['n','s','e','w'])) {
            original.to_string()
        } else {
            let marker=match (is_lat,degrees<0.0){(true,true)=>'s',(true,false)=>'n',(false,true)=>'w',(false,false)=>'e'};
            let absolute=degrees.abs();let whole=absolute.floor();
            format!("{}{marker}{:.9}",whole as i64,(absolute-whole)*60.0)
        };
        natal_args.insert(short.into(),json!(text));
        natal_args.remove(long);
    }
    let perchart = kinperchart::PerChart::new(&Value::Object(natal_args.clone()))
        .map_err(ContractError::Engine)?;
    let birth_jd = perchart.jd();
    let core_coord = |short: &str, long: &str| -> f64 {
        let Some(value) = params.get(short).or_else(|| params.get(long)) else { return 0.0; };
        if let Some(number) = value.as_f64() { return number; }
        let text = value.as_str().unwrap_or("").trim().to_ascii_uppercase();
        if let Some(index) = text.find(['N', 'S', 'E', 'W']) {
            let (degrees, remainder) = text.split_at(index);
            let (marker, minutes) = remainder.split_at(1);
            if !degrees.is_empty() && !minutes.is_empty() && degrees.chars().all(|c| c.is_ascii_digit()) && minutes.chars().all(|c| c.is_ascii_digit()) {
                let value = degrees.parse::<f64>().unwrap_or(0.0) + minutes.parse::<f64>().unwrap_or(0.0) / 60.0;
                return if marker == "S" || marker == "W" { -value } else { value };
            }
        }
        text.parse::<f64>().unwrap_or(0.0)
    };
    let (lat, lon) = (core_coord("lat", "latitude"), core_coord("lon", "longitude"));
    let is_diurnal = perchart.chart()["isDiurnal"].as_bool().unwrap_or(false);
    let natal_chart_obj = perchart.chart_obj().map_err(ContractError::Engine)?;
    let mut natal_objects = natal_chart_obj["objects"].as_array().cloned().unwrap_or_default();
    let mut natal_lots = perchart.pars().map_err(ContractError::Engine)?
        .as_array().cloned().unwrap_or_default();
    drop(perchart);
    let southern = lat < 0.0 && xuanyu_western::western_objects::source_truthy(params.get("southchart"));
    let mut label_objects = Vec::new();
    let mut label_lots = Vec::new();
    let mut calculation_is_diurnal = is_diurnal;
    if southern {
        // The 180-degree southern reading changes zodiac labels only. Project
        // points on the physical chart, then restore the label chart's natal
        // annotations after projection, as the reference does.
        label_objects = std::mem::take(&mut natal_objects);
        label_lots = std::mem::take(&mut natal_lots);
        natal_args.insert("southchart".into(), json!(false));
        let physical = kinperchart::PerChart::new(&Value::Object(natal_args))
            .map_err(ContractError::Engine)?;
        calculation_is_diurnal = physical.chart()["isDiurnal"].as_bool().unwrap_or(false);
        natal_objects = physical.chart_obj().map_err(ContractError::Engine)?["objects"]
            .as_array().cloned().unwrap_or_default();
        natal_lots = physical.pars().map_err(ContractError::Engine)?
            .as_array().cloned().unwrap_or_default();
        drop(physical);
    }

    let natal_zone_text = params
        .get("zone")
        .and_then(Value::as_str)
        .unwrap_or("+00:00");
    let natal_zone_offset = xuanyu_ephe::chart_parameters::zone(Some(&json!(natal_zone_text)))
        .map_err(ContractError::Engine)?
        .0;

    let datetime_text = params
        .get("datetime")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .ok_or(ContractError::InvalidInput)?;
    let (given_date, given_time) = match datetime_text.split_once(' ') {
        Some((date, time)) => (date.trim(), time.trim()),
        None => (datetime_text, "00:00:00"),
    };
    let dir_zone_text = params
        .get("dirZone")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .unwrap_or(natal_zone_text);
    let dir_zone_offset = xuanyu_ephe::chart_parameters::zone(Some(&json!(dir_zone_text)))
        .map_err(ContractError::Engine)?
        .0;

    let target_jd = xuanyu_ephe::chart_parameters::chart_time(&json!({
        "date":given_date,"time":given_time,"zone":dir_zone_text,
    })).map_err(|_| ContractError::InvalidInput)?.jd;

    let years = xuanyu_ephe::civil_calendar::primary_direction_age(
        birth_jd, natal_zone_offset, target_jd,
        xuanyu_ephe::civil_calendar::primary_year_days_option(params.get("pdYearDays")));
    let converse = params
        .get("direction")
        .and_then(Value::as_str)
        .map(|s| s.eq_ignore_ascii_case("converse"))
        .unwrap_or(false);
    let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(params);
    let mode = xuanyu_ephe::chart_parameters::ayanamsa(params).1;
    let ep = xuanyu_ephe::EphemerisSession::new(if sidereal {Some(mode)} else {None})
        .map_err(ContractError::Engine)?;
    let ayanamsa = if sidereal { ep.ayanamsa(birth_jd) } else { 0.0 };
    let lahiri=xuanyu_ephe::SiderealMode{mode:1,t0:0.0,ayan_t0:0.0};
    let object_ayanamsa=if sidereal {ep.ayanamsa_in_sidereal_mode(birth_jd,lahiri)} else {0.0};
    let current_arc = xuanyu_ephe::primary_time_key::PrimaryTimeKey::from_options(&ep,birth_jd,lat,lon,params)
        .and_then(|key|key.arc_of_years(years,converse)).map_err(ContractError::Engine)?;
    let directed_arc = if converse { -current_arc } else { current_arc };
    let ecl_nut = ep.planet(birth_jd, -1, xuanyu_ephe::SWIEPH)
        .map_err(ContractError::Engine)?;
    let eps_mean = ecl_nut[1];
    let natal_houses = ep.houses(birth_jd, lat, lon, b'B', 0)
        .map_err(ContractError::Engine)?;
    let armc = (natal_houses.angles[2] + directed_arc).rem_euclid(360.0);
    let (house_name,house_code)=pd_chart_house(params);
    let dir_houses = ep.houses_armc(armc, lat, eps_mean, house_code)
        .map_err(ContractError::Engine)?;

    let mut houses = Vec::new();
    for i in 0..12 {
        let cusp_lon = (dir_houses.cusps[i] - ayanamsa).rem_euclid(360.0);
        let next_lon = (dir_houses.cusps[(i + 1) % 12] - ayanamsa).rem_euclid(360.0);
        let size = (next_lon - cusp_lon).rem_euclid(360.0);
        let eq = ep.transform_coordinates(dir_houses.cusps[i], 0.0, -eps_mean);
        let sign_idx = (cusp_lon / 30.0) as usize % 12;
        houses.push(json!({
            "hsys": house_name,
            "id": format!("House{}", i + 1),
            "lon": cusp_lon,
            "size": size,
            "ra": eq[0].rem_euclid(360.0),
            "decl": eq[1],
            "sign": ZODIAC_SIGNS[sign_idx],
            "signlon": cusp_lon % 30.0,
        }));
    }

    let asc_lon = (dir_houses.angles[0] - ayanamsa).rem_euclid(360.0);
    let mc_lon = (dir_houses.angles[1] - ayanamsa).rem_euclid(360.0);
    let desc_lon = (asc_lon + 180.0).rem_euclid(360.0);
    let ic_lon = (mc_lon + 180.0).rem_euclid(360.0);
    let make_angle = |id: &str, l: f64| -> Value {
        let eq = ep.transform_coordinates(l, 0.0, -eps_mean);
        let normalized = (l - ayanamsa).rem_euclid(360.0);
        let sign_idx = (normalized / 30.0) as usize % 12;
        json!({
            "id": id,
            "type": "Generic",
            "lon": normalized,
            "lat": 0.0,
            "ra": eq[0].rem_euclid(360.0),
            "decl": eq[1],
            "sign": ZODIAC_SIGNS[sign_idx],
            "signlon": normalized % 30.0,
        })
    };
    let angle_map = [
        ("Asc", make_angle("Asc", asc_lon)),
        ("Desc", make_angle("Desc", desc_lon)),
        ("MC", make_angle("MC", mc_lon)),
        ("IC", make_angle("IC", ic_lon)),
    ];

    let flags=xuanyu_ephe::SWIEPH | if sidereal { xuanyu_ephe::SIDEREAL } else { 0 };
    let position=|jd,body| if sidereal {ep.planet_in_sidereal_mode(jd,body,flags,lahiri)} else {ep.planet(jd,body,flags)};
    let true_node = norm_deg(position(birth_jd,11).map_err(ContractError::Engine)?[0]);
    let (year,month,day,_)=xuanyu_ephe::reverse_julian_day(birth_jd,true);
    let y=year as f64+(month as f64-1.0)/12.0+(day as f64-1.0)/365.25;
    let delta=if y>=2018.0 {let t=y-2000.0;(42.33232+1.390136*t+0.0036433*t*t-ep.delta_t_days(birth_jd)*86400.0)/86400.0} else {0.0};
    let mut corrections=std::collections::HashMap::new();
    if delta.abs()>=1e-9 {
        for (id,body) in [("Sun",0),("Moon",1),("Mercury",2),("Venus",3),("Mars",4),("Jupiter",5),("Saturn",6),("Uranus",7),("Neptune",8),("Pluto",9),("North Node",11)] {
            let a=position(birth_jd,body).map_err(ContractError::Engine)?;
            let b=position(birth_jd+delta,body).map_err(ContractError::Engine)?;
            corrections.insert(id,((b[0]-a[0]+180.0).rem_euclid(360.0)-180.0,if body==11 {0.0} else {b[1]-a[1]}));
        }
        corrections.insert("South Node",corrections["North Node"]);
        let (moon,_)=corrections["Moon"];let (sun,_)=corrections["Sun"];
        corrections.insert("Pars Fortuna",(if calculation_is_diurnal {moon-sun} else {sun-moon},0.0));
    }

    let mut directed_objects = Vec::new();
    for obj in natal_objects {
        let id = obj["id"].as_str().unwrap_or("");
        if let Some((_, angle_obj)) = angle_map.iter().find(|(aid, _)| *aid == id) {
            directed_objects.push(angle_obj.clone());
            continue;
        }
        let mut base_lon = obj["lon"].as_f64().unwrap_or(0.0);
        let mut base_lat = obj["lat"].as_f64().unwrap_or(0.0);
        if id == "North Node" {
            base_lon = true_node;
            base_lat = 0.0;
        } else if id == "South Node" {
            base_lon = norm_deg(true_node + 180.0);
            base_lat = 0.0;
        }
        if let Some((dlon,dlat))=corrections.get(id) {base_lon=norm_deg(base_lon+dlon);base_lat+=dlat;}
        let eq = ep.transform_coordinates(base_lon, base_lat, -eps_mean);
        let directed_ra = norm_deg(eq[0] + directed_arc);
        let decl = eq[1];
        let ecl = ep.transform_coordinates(directed_ra, decl, eps_mean);
        let mut projected = obj.clone();
        set_lon_lat(&mut projected, ecl[0] - object_ayanamsa, ecl[1], directed_ra, decl);
        projected.as_object_mut().map(|m| m.remove("sunPos"));
        directed_objects.push(projected);
    }

    let mut directed_lots = Vec::new();
    for lot in natal_lots {
        let id=lot["id"].as_str().unwrap_or("");
        let (dlon,dlat)=corrections.get(id).copied().unwrap_or((0.0,0.0));
        let base_lon = lot["lon"].as_f64().unwrap_or(0.0)+dlon;
        let base_lat = lot["lat"].as_f64().unwrap_or(0.0)+dlat;
        let eq = ep.transform_coordinates(base_lon, base_lat, -eps_mean);
        let directed_ra = norm_deg(eq[0] + directed_arc);
        let decl = eq[1];
        let ecl = ep.transform_coordinates(directed_ra, decl, eps_mean);
        let mut projected = lot.clone();
        set_lon_lat(&mut projected, ecl[0] - object_ayanamsa, ecl[1], directed_ra, decl);
        directed_lots.push(projected);
    }

    if southern {
        fn relabel(items:&mut [Value], natal:&[Value]) {
            for item in items {
                if let Some(lon)=item["lon"].as_f64() {
                    let lon=norm_deg(lon+180.0);
                    item["lon"]=json!(lon);
                    item["sign"]=json!(ZODIAC_SIGNS[(lon/30.0) as usize%12]);
                    item["signlon"]=json!(lon%30.0);
                }
                if let Some(base)=natal.iter().find(|base|base["id"]==item["id"]) {
                    let mut merged=base.clone();
                    // The reference clones before getAspects adds its transient sunPos field.
                    if let Some(map)=merged.as_object_mut() {map.remove("sunPos");}
                    for key in ["lon","lat","ra","decl","sign","signlon"] {
                        if let Some(value)=item.get(key) {merged[key]=value.clone();}
                    }
                    *item=merged;
                }
            }
        }
        relabel(&mut directed_objects,&label_objects);
        relabel(&mut directed_lots,&label_lots);
        relabel(&mut houses,&[]);
    }
    directed_objects.sort_by(|a, b| a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0)));
    directed_lots.sort_by(|a, b| a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0)));
    houses.sort_by(|a, b| a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0)));

    let local_target_jd = target_jd + dir_zone_offset / 24.0;
    let (year, month, day, hour, minute, second) = ep.ut1_to_utc(
        local_target_jd, local_target_jd >= xuanyu_ephe::civil_calendar::GREG_START_JD);
    let year = xuanyu_ephe::civil_calendar::display_year(year);
    let sec_int = second.floor() as u32;
    let date_str = format!("{year:02}-{month:02}-{day:02} {hour:02}:{minute:02}:{sec_int:02}");

    let mut out = Map::new();
    out.insert("date".into(), json!(date_str));
    out.insert("arc".into(), json!(current_arc));
    out.insert("converse".into(), json!(converse));
    out.insert("pos".into(), json!({ "lat": lat, "lon": lon }));
    out.insert("chart".into(), json!({
        "objects": directed_objects,
        "houses": houses,
        "isDiurnal": is_diurnal,
    }));
    out.insert("lots".into(), json!(directed_lots));
    Ok(Value::Object(out))
}


fn persian_periodic_years(id: &str) -> Option<f64> {
    Some(match id {
        "Moon" => 4.0, "Mercury" => 10.0, "Venus" => 8.0, "Sun" => 19.0,
        "Mars" => 15.0, "Jupiter" => 12.0, "Saturn" => 30.0,
        "Uranus" => 84.0, "Neptune" => 165.0, "Pluto" => 248.0,
        _ => return None,
    })
}

/// 波斯向运盘（Symbolic Direction / Persian Directed by date）。
pub fn persianchart(params: &Value) -> Result<Value, ContractError> {
    let module=crate::find_module("planetaryarc").ok_or(ContractError::InvalidInput)?;
    let mut base=Map::new();
    for key in ["date","time","zone","gender","hsys","zodiacal"] {
        if let Some(value)=params.get(key) {base.insert(key.into(),value.clone());}
    }
    let mut options=Map::new();
    for (short,long,limit) in [("lat","latitude",90.0),("lon","longitude",180.0)] {
        let value=params.get(short).or_else(||params.get(long)).cloned().unwrap_or(json!(0.0));
        let degrees=xuanyu_ephe::chart_parameters::coordinate(Some(&value),f64::NAN,limit)
            .map_err(|_|ContractError::InvalidInput)?;
        if !degrees.is_finite(){return Err(ContractError::InvalidInput);}
        base.insert(long.into(),json!(degrees));
        if params.get(short).is_some(){options.insert(short.into(),value);}
    }
    for key in ["ad","siderealAyanamsa","userAyanT0","userAyanDeg"] {
        if let Some(value)=params.get(key).filter(|v|!v.is_null()){options.insert(key.into(),value.clone());}
    }
    for key in RETURN_CLASSICAL_FIELDS {
        if let Some(value)=params.get(*key).filter(|v|!v.is_null()){options.insert((*key).into(),value.clone());}
    }
    let args=java_args(&Validated{module,params:Value::Object(base),options});
    let natal=NatalChart::load(&args)?;
    persianchart_core(params, &natal)
}

/// PredictSrv already supplies PerChart arguments. Preserve its civil values,
/// roster, defaults and classical options instead of passing a workbench map.
pub(crate) fn persianchart_source(params: &Value) -> Result<Value, ContractError> {
    let args=params.as_object().ok_or(ContractError::InvalidInput)?;
    let natal=NatalChart::load(args)?;
    persianchart_core(params, &natal)
}

fn persianchart_core(params: &Value, natal: &NatalChart) -> Result<Value, ContractError> {
    let datetime=params.get("datetime").and_then(Value::as_str).map(str::trim)
        .filter(|s|!s.is_empty()).ok_or(ContractError::InvalidInput)?;
    let (date,time)=datetime.split_once(' ').unwrap_or((datetime,"00:00:00"));
    let zone=params.get("dirZone").and_then(Value::as_str).filter(|s|!s.is_empty())
        .or_else(||params.get("zone").and_then(Value::as_str)).unwrap_or("+00:00");
    let target=xuanyu_ephe::chart_parameters::chart_time(&json!({"date":date,"time":time,"zone":zone}))
        .map_err(|_|ContractError::InvalidInput)?.jd;
    let year_days=match params.get("persianYear").and_then(Value::as_str) {
        Some("sidereal")=>365.256363, Some("hellenistic")=>360.0,
        Some("bija")=>365.258756, Some("bijaClassic")=>366.256399, _=>365.2421904,
    };
    let age=(target-natal.jd)/year_days;
    let rate_key=params.get("rateKey").and_then(Value::as_str).unwrap_or("persian");
    let rate=match rate_key {"prophected"=>30.0,"naibod"=>0.9856473,_=>1.0};
    let direction=params.get("direction").and_then(Value::as_str).unwrap_or("direct");
    let sign=if direction=="converse" {-1.0} else {1.0};
    let periodic=rate_key=="periodic";
    let arc=if periodic {0.0} else {age*rate*sign};
    let reverse=params.get("nodeRetrograde").map(source_truthy).unwrap_or(false);
    let value=params.get("asporb").and_then(Value::as_f64).unwrap_or(1.0);
    let orb=if value<0.0 {1.0} else {value};
    let is_angle=|row:&Value| matches!(row.get("id").and_then(Value::as_str),Some("Asc"|"Desc"|"MC"|"IC"));
    let mut objects=natal.rotated_objects(arc,reverse);
    objects.retain(|row|!is_angle(row));
    if periodic {
        objects.retain(|row|row["id"].as_str().and_then(persian_periodic_years).is_some());
        for row in &mut objects {
            let years=persian_periodic_years(row["id"].as_str().unwrap()).unwrap();
            rotate_longitudes(std::slice::from_mut(row),sign*age*360.0/years);
        }
        objects.sort_by(|a,b|a["lon"].as_f64().unwrap_or(0.0).total_cmp(&b["lon"].as_f64().unwrap_or(0.0)));
    }
    let advance=params.get("houseCuspAdvance").and_then(|v|v.as_f64().or_else(||v.as_str().and_then(|s|s.parse().ok())))
        .filter(|v|[0.0,1.0,3.0,5.0].contains(v)).unwrap_or(5.0);
    for row in &mut objects {
        let lon=row["lon"].as_f64().unwrap_or(0.0);
        for house in &natal.houses {
            let start=house["lon"].as_f64().unwrap_or(0.0);
            let size=house["size"].as_f64().unwrap_or(30.0);
            let offset=if house["hsys"].as_str()==Some("Whole Sign") {0.0} else {advance};
            if (lon-start+offset).rem_euclid(360.0)<size {row["house"]=house["id"].clone();break;}
        }
    }
    let mut aspect_objects=natal.rotated_aspect_objects(arc,reverse);
    aspect_objects.retain(|row|!is_angle(row));
    if periodic {
        aspect_objects.retain(|row|row["id"].as_str().and_then(persian_periodic_years).is_some());
        for row in &mut aspect_objects {
            let years=persian_periodic_years(row["id"].as_str().unwrap()).unwrap();
            rotate_longitudes(std::slice::from_mut(row),sign*age*360.0/years);
        }
    }
    let aspects=arc_aspects_to_natal(&aspect_objects,&natal.aspect_objects,orb);
    let lots=natal.rotated_lots(arc);
    Ok(json!({"date":datetime,"rateKey":params.get("rateKey").cloned().unwrap_or(json!("persian")),"direction":direction,
        "ageYears":(age*10000.0).round()/10000.0,
        "chart":{"objects":objects,"aspects":aspects},
        "natalChart":{"chart":{"hsys":natal.hsys,"houses":natal.houses,"objects":natal.objects,
            "nakshatras":natal.nakshatras,"siderealAyanamsa":natal.ayanamsa,"isDiurnal":natal.is_diurnal},
            "aspects":natal.aspects},"lots":lots}))
}

#[cfg(test)]
mod tests {
    fn current_direct_source(group: &str, index: usize, original: &serde_json::Value) -> &'static serde_json::Value {
        use std::sync::OnceLock;
        static SOURCE: OnceLock<serde_json::Value> = OnceLock::new();
        let source = SOURCE.get_or_init(|| {
            let bytes = include_bytes!("../test-data/backend-direct-current-source.json.gz");
            serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..]))
                .expect("independent current predictive source recording")
        });
        assert_eq!(source["git"]["head"], "1f86099610876ae7a4ba6d8c36840a483d57c916");
        assert_eq!(source["swissephVersion"], "2.10.03");
        let id = index.to_string();
        let case = source["cases"].as_array().unwrap().iter()
            .find(|case| case["group"] == group && case["id"] == id)
            .unwrap_or_else(|| panic!("missing current source case {group}/{id}"));
        assert_eq!(case["oldRequest"], *original, "original input drift for {group}/{id}");
        assert_eq!(case["ok"], true, "source request must have succeeded for {group}/{id}");
        &case["pythonResponse"]
    }

    #[test]
    fn v314_persian_periodic_and_year_lengths_match_reference() {
        let fixtures: serde_json::Value = serde_json::from_str(include_str!("../test-data/persianchart-v314.json")).unwrap();
        for case in fixtures["cases"].as_array().unwrap() {
            let actual = super::persianchart(&case["params"]).unwrap();
            let expected = &case["expected"];
            let label = case["params"].to_string();
            assert!((actual["ageYears"].as_f64().unwrap() - expected["ageYears"].as_f64().unwrap()).abs() < 1e-4, "age {label}");
            for (key, actual_rows) in [("objects", &actual["chart"]["objects"]), ("lots", &actual["lots"])] {
                let wanted = expected[key].as_array().unwrap();
                let got = actual_rows.as_array().unwrap();
                assert_eq!(got.len(), wanted.len(), "{key} count {label}");
                for row in wanted {
                    let found = got.iter().find(|item| item["id"] == row["id"]).unwrap_or_else(|| panic!("missing {key} {} {label}", row["id"]));
                    let delta = (found["lon"].as_f64().unwrap() - row["lon"].as_f64().unwrap() + 180.0).rem_euclid(360.0) - 180.0;
                    assert!(delta.abs() < 1e-6, "{key} {} lon {delta} {label}", row["id"]);
                    if key == "objects" { assert_eq!(found["house"], row["house"], "house {} {label}", row["id"]); }
                }
            }
            let got = actual["chart"]["aspects"].as_array().unwrap();
            let wanted = expected["aspects"].as_array().unwrap();
            assert_eq!(got.len(), wanted.len(), "aspect movers {label}");
            for row in wanted {
                let found = got.iter().find(|item| item["directId"] == row["directId"]).unwrap();
                let a = found["objects"].as_array().unwrap();
                let b = row["objects"].as_array().unwrap();
                assert_eq!(a.len(), b.len(), "aspect count {} {label}", row["directId"]);
                for aspect in b {
                    let match_row = a.iter().find(|v| v["natalId"] == aspect["natalId"] && v["aspect"].as_f64() == aspect["aspect"].as_f64()).unwrap_or_else(||panic!("missing aspect {} expected {} actual {} {label}",row["directId"],aspect,found["objects"]));
                    assert!((match_row["delta"].as_f64().unwrap() - aspect["delta"].as_f64().unwrap()).abs() < 1e-6);
                }
            }
        }
    }

    #[test]
    fn v313_givenyear_text_zodiac_preserves_wire_value_and_numeric_calculation() {
        use serde_json::json;
        for (number,text) in [(0,"Tropical"),(1,"Sidereal")] {
            let mut args=json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":number,
                "siderealAyanamsa":"lahiri","datetime":"2026-07-01 12:00",
                "dirLat":"30n00","dirLon":"120e00","dirZone":"+08:00","asporb":1});
            let numeric=super::givenyear(&args).unwrap();
            args["zodiacal"]=json!(text);
            let mut named=super::givenyear(&args).unwrap();
            assert_eq!(named["dirParams"]["zodiacal"],text);
            assert_eq!(named["dirChart"]["params"]["zodiacal"],text);
            named["dirParams"]["zodiacal"]=json!(number);
            assert_eq!(numeric,named,"{text} must calculate like numeric {number}");
        }
    }
    #[test]
    fn v312_native_predictive_normalizes_decimal_birth_coordinates_without_losing_dms_seconds() {
        use serde_json::json;
        let base=json!({"date":"1990/01/01","time":"12:00:00","zone":"+10:00",
            "lat":"-33.87","lon":"151.21","hsys":1,"zodiacal":0,
            "datetime":"2026-01-01 12:00:00","dirLat":"33s52","dirLon":"151e13"});
        let validated=super::native_target_validated(&base,"planetaryarc").unwrap();
        let args=crate::java_args(&validated);
        assert_eq!(args["lat"],"33s52");
        assert_eq!(args["lon"],"151e13");
        let mut canonical=base.clone();
        canonical["lat"]=json!("33s52");canonical["lon"]=json!("151e13");
        assert_eq!(super::givenyear(&base).unwrap(),super::givenyear(&canonical).unwrap());
        let mut dms=base.clone();
        dms["lat"]=json!("33s52:12");dms["lon"]=json!("151e13:12");
        let args=crate::java_args(&super::native_target_validated(&dms,"planetaryarc").unwrap());
        assert_eq!(args["lat"],"33s52:12");
        assert_eq!(args["lon"],"151e13:12");
    }

    #[test]
    fn v313_givenyear_reference_matrix_matches_complete_responses() {
        use std::io::Read;
        fn compare(expected: &serde_json::Value, actual: &serde_json::Value, path: &str) {
            match (expected, actual) {
                (serde_json::Value::Object(x), serde_json::Value::Object(y)) => {
                    assert_eq!(x.len(), y.len(), "keys at {path}");
                    for (k, v) in x { compare(v, y.get(k).unwrap_or_else(|| panic!("missing {path}/{k}")), &format!("{path}/{k}")); }
                }
                (serde_json::Value::Array(x), serde_json::Value::Array(y)) => {
                    assert_eq!(x.len(), y.len(), "length at {path}");
                    for (i, (v, w)) in x.iter().zip(y).enumerate() { compare(v, w, &format!("{path}/{i}")); }
                }
                (serde_json::Value::Number(x), serde_json::Value::Number(y)) =>
                    assert!((x.as_f64().unwrap() - y.as_f64().unwrap()).abs() < 1e-8, "number at {path}: {x} vs {y}"),
                _ => assert_eq!(expected, actual, "value at {path}"),
            }
        }
        let mut data = String::new();
        flate2::read::GzDecoder::new(&include_bytes!("../test-data/givenyear-v313-matrix.json.gz")[..])
            .read_to_string(&mut data).unwrap();
        let fixture: serde_json::Value = serde_json::from_str(&data).unwrap();
        assert_eq!(fixture["webCommit"], "7d09acb4b75bd1312a312fbee168497a3f59d70a");
        let cases = fixture["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 21);
        for (index, case) in cases.iter().enumerate() {
            let actual = super::givenyear(&case["params"]).unwrap();
            let expected = current_direct_source("givenyear313", index, &case["params"]);
            compare(expected, &actual, &case["params"].to_string());
        }
    }

    #[test]
    fn v312_givenyear_preserves_direction_coordinates_and_zodiac() {
        fn compare(expected:&serde_json::Value,actual:&serde_json::Value,path:&str){
            match (expected,actual){
                (serde_json::Value::Object(x),serde_json::Value::Object(y))=>{
                    assert_eq!(x.len(),y.len(),"keys at {path}");
                    for(k,v)in x{compare(v,y.get(k).unwrap_or_else(||panic!("missing {path}/{k}")),&format!("{path}/{k}"));}
                },
                (serde_json::Value::Array(x),serde_json::Value::Array(y))=>{
                    assert_eq!(x.len(),y.len(),"length at {path}");
                    for(i,(v,w))in x.iter().zip(y).enumerate(){compare(v,w,&format!("{path}/{i}"));}
                },
                (serde_json::Value::Number(x),serde_json::Value::Number(y))=>
                    assert!((x.as_f64().unwrap()-y.as_f64().unwrap()).abs()<1e-8,"number at {path}: {x} vs {y}"),
                _=>assert_eq!(expected,actual,"value at {path}"),
            }
        }
        let fixtures:serde_json::Value=serde_json::from_str(include_str!("../test-data/givenyear-v312-matrix.json")).unwrap();
        assert_eq!(fixtures.as_array().unwrap().len(), 3);
        for (index, fixture) in fixtures.as_array().unwrap().iter().enumerate(){
            let result=super::givenyear(&fixture["params"]).unwrap();
            assert_eq!(fixture["expected"]["dirChart"]["params"]["pdSyncRev"],"pd_method_sync_v15");
            let expected=current_direct_source("givenyear312",index,&fixture["params"]);
            assert_eq!(expected["dirChart"]["params"]["pdSyncRev"],"pd_method_sync_v28");
            compare(expected,&result,&fixture["params"].to_string());
        }
        for (zodiacal,mode) in [(0,"lahiri"),(1,"raman")] {
            let params=serde_json::json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
                "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":zodiacal,"siderealAyanamsa":mode,
                "userAyanT0":2451545,"userAyanDeg":24.5,"datetime":"2026-10-29 12:34:56","dirLat":30,"dirLon":120});
            let result=super::givenyear(&params).unwrap();
            assert!(result["dirParams"].get("userAyanT0").is_none());
            assert!(result["dirChart"]["params"].get("userAyanDeg").is_none());
        }
    }
    #[test]
    fn v312_persianchart_uses_birth_coordinates_and_keeps_angles_fixed() {
        let params=serde_json::json!({"date":"1990/01/01","time":"12:00:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","hsys":1,"zodiacal":0,"datetime":"2026-10-30 12:00",
            "dirZone":"+08:00","rateKey":"persian","direction":"direct","asporb":1,"nodeRetrograde":false});
        let expected:serde_json::Value=serde_json::from_str(include_str!("../test-data/persianchart-v312-baseline.json")).unwrap();
        let actual=super::persianchart(&params).unwrap();
        let expected_h1=expected["natalChart"]["chart"]["houses"].as_array().unwrap().iter().find(|v|v["id"]=="House1").unwrap()["lon"].as_f64().unwrap();
        let actual_h1=actual["natalChart"]["chart"]["houses"].as_array().unwrap().iter().find(|v|v["id"]=="House1").unwrap()["lon"].as_f64().unwrap();
        assert!((actual_h1-expected_h1).abs()<1e-8,"birth location must determine natal houses: {actual_h1} != {expected_h1}");
        let e=expected["chart"]["objects"].as_array().unwrap();let a=actual["chart"]["objects"].as_array().unwrap();
        assert_eq!(a.len(),e.len());
        assert!(!a.iter().any(|o|["Asc","Desc","MC","IC"].contains(&o["id"].as_str().unwrap_or(""))));
        for (x,y) in a.iter().zip(e){assert_eq!(x["id"],y["id"]);assert!((x["lon"].as_f64().unwrap()-y["lon"].as_f64().unwrap()).abs()<1e-8);}
        fn compare(a:&serde_json::Value,b:&serde_json::Value,path:&str){
            match (a,b){
                (serde_json::Value::Object(x),serde_json::Value::Object(y))=>{assert_eq!(x.len(),y.len(),"keys at {path}");for(k,v)in x{compare(v,y.get(k).unwrap_or_else(||panic!("missing {path}/{k}")),&format!("{path}/{k}"));}},
                (serde_json::Value::Array(x),serde_json::Value::Array(y))=>{assert_eq!(x.len(),y.len(),"length at {path}");for(i,(v,w))in x.iter().zip(y).enumerate(){compare(v,w,&format!("{path}/{i}"));}},
                (serde_json::Value::Number(x),serde_json::Value::Number(y))=>assert!((x.as_f64().unwrap()-y.as_f64().unwrap()).abs()<1e-8,"number at {path}: {x} vs {y}"),
                _=>assert_eq!(a,b,"value at {path}"),
            }
        }
        let current=current_direct_source("persian312",0,&params);
        compare(current,&actual,"");
        let fixtures:serde_json::Value=serde_json::from_str(include_str!("../test-data/persianchart-v312-matrix.json")).unwrap();
        assert_eq!(fixtures.as_array().unwrap().len(), 12);
        assert_eq!(fixtures[0]["expected"], expected);
        for (index, fixture) in fixtures.as_array().unwrap().iter().enumerate(){
            let result=super::persianchart(&fixture["params"]).unwrap();
            let current=current_direct_source("persian312",index,&fixture["params"]);
            compare(current,&result,&fixture["params"].to_string());
        }
    }
    #[test]
    fn v314_south_pdchart_matches_reference() {
        fn compare(actual:&serde_json::Value,expected:&serde_json::Value,path:&str,differences:&mut Vec<String>) {
            match (actual,expected) {
                (serde_json::Value::Object(a),serde_json::Value::Object(e)) => {
                    for key in a.keys().filter(|key|!e.contains_key(*key)) {differences.push(format!("{path}/{key}: unexpected"));}
                    for (key,value) in e {
                        match a.get(key) {
                            Some(got)=>compare(got,value,&format!("{path}/{key}"),differences),
                            None=>differences.push(format!("{path}/{key}: missing")),
                        }
                    }
                },
                (serde_json::Value::Array(a),serde_json::Value::Array(e)) => {
                    if a.len()!=e.len() {differences.push(format!("{path}: length {} != {}",a.len(),e.len()));}
                    for (i,(got,want)) in a.iter().zip(e).enumerate() {compare(got,want,&format!("{path}/{i}"),differences);}
                },
                (serde_json::Value::Number(a),serde_json::Value::Number(e)) => {
                    if (a.as_f64().unwrap()-e.as_f64().unwrap()).abs()>=1e-7 {
                        differences.push(format!("{path}: {a} != {e}"));
                    }
                },
                _ if actual!=expected=>differences.push(format!("{path}: {actual} != {expected}")),
                _=>{},
            }
        }
        let fixture:serde_json::Value=serde_json::from_str(include_str!("../test-data/primary-south-pdchart-v314.json")).unwrap();
        let mut differences=Vec::new();
        for case in fixture["cases"].as_array().unwrap() {
            let name=case["name"].as_str().unwrap();
            let actual=super::primary_directed_chart(&case["params"]).unwrap_or_else(|e|panic!("{name}: {e:?}"));
            compare(&actual,&case["result"],name,&mut differences);
        }
        let mut groups=std::collections::BTreeMap::<String,(usize,String)>::new();
        for difference in &differences {
            let path=difference.split(':').next().unwrap_or("");
            let mut pieces=path.split('/');
            let group=format!("{}/{}",pieces.next().unwrap_or(""),path.rsplit('/').next().unwrap_or(""));
            let entry=groups.entry(group).or_insert((0,difference.clone()));
            entry.0+=1;
        }
        assert!(differences.is_empty(),"{} differences: {groups:?}",differences.len());
    }
    #[test]
    fn v313_pdchart_year_days_matches_reference() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(
            "../test-data/primary-year-days-chart-v313.json"
        )).unwrap();
        for case in fixture["cases"].as_array().unwrap() {
            let actual = super::primary_directed_chart(&case["params"]).unwrap();
            let got = actual["arc"].as_f64().unwrap();
            let want = case["arc"].as_f64().unwrap();
            assert!((got-want).abs()<1e-8, "{}: {got} != {want}",case["name"]);
            assert_eq!(actual["date"],case["date"],"{} date",case["name"]);
        }
    }
    #[test]
    fn v313_pdchart_time_keys_match_reference() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(
            "../test-data/primary-timekeys-chart-v313.json"
        )).unwrap();
        for case in fixture["cases"].as_array().unwrap() {
            let actual = super::primary_directed_chart(&case["params"]).unwrap();
            let got = actual["arc"].as_f64().unwrap();
            let want = case["arc"].as_f64().unwrap();
            assert!((got-want).abs()<1e-7, "{}: {got} != {want}",case["name"]);
            assert_eq!(actual["date"],case["date"],"{} date",case["name"]);
        }
    }
    #[test]
    fn v313_pdchart_nested_time_key_options_and_top_level_precedence() {
        let base = serde_json::json!({"date":"1990/01/01","time":"02:15:00","zone":"+08:00",
            "lat":"30n00","lon":"120e00","datetime":"2026-10-29 12:00:00","direction":"converse"});
        let mut flat = base.clone();
        flat["pdTimeKey"] = serde_json::json!("TrueSolarArc");
        flat["pdSolarArcRegressive"] = serde_json::json!(1);
        flat["pdYearDays"] = serde_json::json!(1);
        let mut nested = base;
        nested["options"] = serde_json::json!({"pdTimeKey":"TrueSolarArc","pdSolarArcRegressive":1,"pdYearDays":1});
        let expected = super::primary_directed_chart(&flat).unwrap();
        let actual = super::primary_directed_chart(&nested).unwrap();
        assert_eq!(actual["arc"], expected["arc"]);
        nested["pdSolarArcRegressive"] = serde_json::json!(0);
        flat["pdSolarArcRegressive"] = serde_json::json!(0);
        assert_eq!(super::primary_directed_chart(&nested).unwrap()["arc"],super::primary_directed_chart(&flat).unwrap()["arc"]);
    }
    #[test]
    fn v312_primary_anniversaries_use_continuous_solar_years_in_bce() {
        let birth = xuanyu_ephe::civil_calendar::julday_display(-300, 5, 10, 12.0);
        let next = xuanyu_ephe::civil_calendar::primary_direction_jd(birth, 0.0, 1.0, 0);
        assert!(next - birth == 365.0 || next - birth == 366.0);
    }

    #[test]
    fn v312_symbolic_target_accepts_bce_and_rejects_the_reform_gap() {
        let mut params = serde_json::json!({"date":"-0300/07/05","time":"12:00:00",
            "zone":"+00:00","latitude":30.0,"longitude":31.0,
            "datetime":"-0299-07-05 12:00:00"});
        let out = super::persianchart(&params).unwrap();
        assert_eq!(out["ageYears"], serde_json::json!(0.9993));
        params["datetime"] = serde_json::json!("1582-10-10 12:00:00");
        assert!(super::persianchart(&params).is_err());
    }







}
