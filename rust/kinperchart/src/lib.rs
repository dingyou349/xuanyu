//! `kinperchart` —— 旧核心 `astrostudy/perchart.py::PerChart` 的契约级装配件。
//!
//! 背景：旧 BFF 的 9 个 kind（astrology / synastry / composite / india / solarreturn /
//! lunarreturn / harmonic / draconic / relocation）都返回同一个 `PerChart` 序列化结果；
//! `web/src-tauri` 里的 `astro_original_derived_*` 是 Windows 口径且以 `#[path]` 私有包含，
//! 外部 crate 调不到。本 crate 按 Python 源码逐条移植，作为**唯一口径**供各 family 共用。
//!
//! ## 参考源码（provenance）
//! - `.runtime/core/<sha>/project/astropy/astrostudy/perchart.py`（3793 行，类 `PerChart`）
//!   - `getChartObj` @2091：26 键序列化（键序按 Python dict 插入序）
//!   - `getSignsRA` @2159 / `getDoubingSu28SignsRA` @2143 / `getAdjustFixedStarSu28` @3312
//!     / `getVirtualFixedStarSu28` @3138 / `getBeiDou` @3416 / `getBeiJi` @3425
//!     / `getTimerStar` @3573 / `getDayerStar` @3504 / `getSunRiseTime` @3512
//!     / `getSunSetTime` @3544 / `getStars` @2484 / `getFixedStars` @3408
//!     / `getFixedStarSu28` @3358 / `getAntiscia` / `getReceptions` / `getMutuals`
//!     / `getParallel` / `getPars` / `getAspects` / `getImmediateAspects` / `getSignAspects`
//!     / `orientalOccidental` / `relocate` / `reinit`
//! - 本 crate 暂以 `xuanyu_western::astro_engine::compute_western_chart` 作为「本命盘真实星历/宫位/
//!   相位/尊贵/赤纬」的底座（该函数本身是 Python `PerChart` 生命周期的 Rust 端口），
//!   未移植的 `PerChart` 私有缓存字段一律返回 `Err`（带 Python 行号 + 缺失字段清单），
//!   **绝不使用 `null`/`[]` 占位**（契约批次规范第 1 条）。
//!
//! ## 两个不同 builder（勿混用）
//! - **PerChart 家族**（`astrology`/`synastry`/`composite`/`solarreturn`/`lunarreturn`）：
//!   `chart_obj()` 出 26 键（`getChartObj@2091`）；`astrology` 的第 27 键 `nongli` 由契约层用
//!   `astrostudycn::shared_bazi::java_nongli` 注入，**不属本 crate**。
//! - **INDIAN builder**（`india`）：`india_chart_kernel.py` 另一套 29 键（无 `nakshatras/
//!   siderealAyanamsa/displayCoord`，多 `moonRiseTime/moonSetTime/riseSet/sunrise/sunset/
//!   moonrise/moonset`），由 `legacy_at`/`india_engine` 那条线负责，**不要复用 `chart_obj()`**。
//!
//! ## 口径判定表（审计留痕；2026-10-19 经 `audit-frontend-parity` 复核、Lead 采纳）
//! | 段 | 我们的实现 | 与 Python 的关系 | 金标实测 |
//! |---|---|---|---|
//! | receptions | 直传本命盘 receptions（`web/src-tauri/src/astro_engine.rs:803` → `western_original_receptions::receptions_mutuals`，该文件头写明是 Windows PerChart.getReceptions/_computeMutuals 的逐字移植） | **已是 Python getReceptions() 口径**（`{normal,abnormal}`），不是近似 | 与 astrology 金标逐字段相等 |
//! | declParallel | 直传本命盘 declParallel | 已是 Python getParallel() 口径（`{parallel:[[ids]],contraParallel:[[ids]]}`） | 与 astrology 金标逐字段相等 |
//! | mutuals | **本 crate 新移植**：flatlib `Chart.getMutuals` / `perchart.py:2245 _computeMutuals`，依赖本 crate `dignities` 模块的 flatlib 必然尊贵表 | 金标 mutuals 是**同盘互容**；Windows 侧 `_computeMutuals` 是**合盘**口径 → 不能直传，必须自算 | 与 astrology 金标逐字段相等 |
//! | aspects / immediateAsp / signAsp | **本 crate 新移植**：`src/aspects.rs`（`flatlib/aspects.py` 引擎 + `chartdynamics.py` aspectsByCat/immediateAspects + `perchart.py:2374/2323/3001` 三 getter） | 金标是**按 body 分组**的 dict（`Applicative/Separative/Exact/None/Obvious`），引擎数组不能直传 → 已自算 | 三张表各 19/19 逐字段相等 |
//! ### aspects 三张表的候选 body 集合（确定性推导，非按金标倒推数值）
//! 依据（全部源码行号可复核）：
//! - `perchart.py:1078-1096`：`objlists = LIST_OBJECTS`（凯龙域内 → 全表；域外按 `objectsForJD` 筛）；若 `data['objlists']` 存在则整表替换；随后补 Moon/Sun。
//! - `perchart.py:1149-1150`：Saturn/Mars/Jupiter/Venus 都在 `objset` 时 `objlists.extend(LIST_MIDDLE_POINTS)`。
//! - `flatlib/const.py:473-479 LIST_OBJECTS`（24 项）+ `:507 LIST_MIDDLE_POINTS`（MoonSun/SaturnMars/JupiterVenus）→ 本仓默认域内 **objlists = 27 项**。
//! - `flatlib/const.py:489-492 LIST_VIRTUAL_POINTS`（Dark Moon/Purple Clouds/North Node/South Node/Pars Fortuna/Syzygy/MC/IC/Asc/Desc）。
//! - `perchart.py:2374-2420 getAspects`：候选 = `objlists`（tradition==false）+ `LIST_ANGLES` + `LIST_PARS` + `LIST_MIDDLE_POINTS`；`virtualPointReceiveAsp==false`（默认）时跳过 `virPoints = LIST_VIRTUAL_POINTS + LIST_PARS`，并跳过 `OBJ_ARABIC_PART` 类型 → **候选 21 项**；每条相位再按 `aspectsByCat` 结果分桶，另拼 `Obvious`（Exact ∪ 各桶 orb≤MAX_MINOR_ASP_ORB）。
//! - `perchart.py:2323-2341 getImmediateAspects`：候选同上，但 `immediateAspects()` 返回的两端任一为 None 即不入表 → **数据子集**（19 个金标用例并集 15 项）。
//! - `perchart.py:3001-3008 getSignAspects`：候选 = `LIST_SEVEN_PLANETS`，非传统盘再加 Uranus/Neptune/Pluto = **10 项**；`res[objA]` 恒先置空数组 → **逐用例集合相等**。
//! - 金标 `astrology.json.gz` 19 个 200 用例确定性核对结果：
//!   `normalAsp` 全部键 ⊆ 21 候选（19/19），且并集恰好 = 21（集合相等）；
//!   `immediateAsp` 全部键 ⊆ 21 候选（19/19，数据子集）；
//!   `signAsp` 与 10 行星列表 **逐用例集合相等 19/19**。
//! - 结论：**三张表不是同一 LIST** —— normalAsp/immediateAsp 共用「objlists − virtualPoints = 21」候选；signAsp 用「七政+三王 = 10」。
//! - 另：`params` 缺 `strongRecption` 时按 Java BFF 缺省补 `false`（见上文口径判定表），否则 `getReceptions`/`_computeMutuals` 会漏项。
//!
//!
//! ## 当前里程碑（按 Lead 排期）
//! 1. `new()` + 非 chart 段 getter（`aspects/immediate_aspects/sign_aspects/receptions/
//!    mutuals/decl_parallel/pars/lots`）→ 解锁 synastry / composite 的非 chart 段；
//! 2. `relocate()` / `reinit()`；
//! 3. `chart_obj()` 26 键（逐键按 Python 行号移植）；
//! 4. `surround()` / `guo_star_sect()`。
pub mod aspects;
pub mod chart_obj;
pub mod dayer;
pub mod chinese;
pub mod enrich_all;
pub mod fixed_stars;
pub mod stars;
pub mod su28;
pub mod su28_virtual;
pub use xuanyu_western::realsuntime;
pub mod rise_set;
pub mod enriched;
pub mod dignities;
pub mod extra_aspects;
mod guostar;
mod surround;
use serde_json::{json, Map, Value};

/// Phase-2 富化管线（19 键）：见 [`enrich_all::enrich_chart_objects`]。
pub use enrich_all::enrich_chart_objects;

/// Python `PerChart.getChartObj()` @2091 的 26 键（插入序，不得重排）。
pub const CHART_OBJ_KEYS: [&str; 26] = [
    "zodiacal",
    "date",
    "geo",
    "hsys",
    "houses",
    "objects",
    "nakshatras",
    "siderealAyanamsa",
    "isDiurnal",
    "antiscias",
    "stars",
    "orientOccident",
    "displayCoord",
    "fixedStarSu28",
    "fixedStars",
    "signsRA",
    "signsRaDoubingSu28",
    "su28Adjust",
    "su28Virtual",
    "beidou",
    "beiji",
    "timerStar",
    "dayerStar",
    "dayofweek",
    "sunRiseTime",
    "sunSetTime",
];

/// 尚未移植的 `getChartObj()` 字段 → Python 行号（`Err` 消息用，便于接力）。
#[allow(dead_code)]
const UNPORTED_CHART_FIELDS: [(&str, u32); 16] = [
    ("nakshatras（恒星黄道 27/28 宿）", 2114),
    ("antiscias（PerChart.getAntiscia）", 2117),
    ("stars（getStars@2484，67 恒星 + 入宿）", 2118),
    ("orientOccident（orientalOccidental）", 2119),
    ("displayCoord（su28 显示口径）", 2123),
    ("fixedStarSu28（getFixedStarSu28）", 2127),
    ("fixedStars（getFixedStars）", 2128),
    ("signsRA（getSignsRA）", 2159),
    ("signsDoubingSu28（getDoubingSu28SignsRA）", 2143),
    ("su28Adjust（getAdjustFixedStarSu28）", 3312),
    ("su28Virtual（getVirtualFixedStarSu28）", 3138),
    ("beidou（getBeiDou）", 3416),
    ("beiji（getBeiJi）", 3425),
    ("timerStar（getTimerStar）", 3573),
    ("dayerStar（getDayerStar）", 3504),
    ("sunRiseTime/sunSetTime（getSunRiseTime@3512 / getSunSetTime@3544）", 3512),
];

/// Match `PerChart.parseSu28Mode`: booleans and numeric strings are accepted;
/// invalid or out-of-range values select the real-star system.
pub fn su28_mode(params: &Value) -> i64 {
    let mode = params.get("doubingSu28").and_then(|v| {
        v.as_i64().or_else(|| v.as_bool().map(i64::from))
            .or_else(|| v.as_f64().filter(|n| n.is_finite()).map(|n| n.trunc() as i64))
            .or_else(|| v.as_str().and_then(|s| match s.trim().to_ascii_lowercase().as_str() {
                "true" => Some(1), "false" | "" => Some(0), n => n.parse().ok(),
            }))
    }).unwrap_or(0);
    if (0..=8).contains(&mode) { mode } else { 0 }
}

/// 旧核心 `PerChart` 的移动端孪生（Phase-1 子集）。
pub struct PerChart {
    /// 旧核心看到的入参（date/time/zone/lat/lon/hsys/zodiacal + options 平铺）。
    params: Value,
    /// Zheng's implicit calculation mode does not set the source display label.
    implicit_zheng_ayanamsa: bool,
    /// `compute_western_chart` 的真实本命盘（Python `PerChart.chart` 的 Rust 端口）。
    chart: Value,
    jd: f64,
    lat: f64,
    lon: f64,
    relocated: bool,
    /// Construction-time source heliacal results. Geometry is checked again
    /// at use so object transformations cannot reuse stale events.
    source_phasis: Option<xuanyu_western::source_phasis::SourcePhasisCache>,
    /// 构造时 objects 的 id→lon 快照（Python `setupSpecial` 在构造期置的 `isViaCombust` 等
    /// 只增不清，reinit 后仍需与构造期并集；见 `PerChart::initial_lons`）。
    initial_lons: Vec<(String, f64)>,
    /// 构造时的四轴深拷贝（Python chart.angles 副本；synastry 的 orgAngles 来源）。
    org_angles: Value,
    /// Python chart.otherAngles（ChartSynastry 赋值；未赋值时 None，不输出该键）。
    other_angles: Option<Value>,
}

impl PerChart {
    /// Python `PerChart.__init__`（本命盘生命周期）：传入旧核心入参字典（含 date/time/zone/
    /// lat/lon `39n54` 或十进制度皆可、hsys、zodiacal、options）。
    pub fn new(params: &Value) -> Result<PerChart, String> {
        Self::with_geometry(params, xuanyu_western::astro_engine::compute_western_chart_with_phasis)
    }

    /// Reuse the chart object order and lots for a raw return without running
    /// the extended PerChart visibility searches on the generated chart.
    pub fn new_flatlib_return(params: &Value) -> Result<Self, String> {
        Self::with_geometry(params, |construction| {
            xuanyu_western::astro_engine::compute_flatlib_chart(construction)
                .map(|chart| (chart, None))
        })
    }

    fn with_geometry(
        params: &Value,
        compute: impl FnOnce(&Value) -> Result<(Value, Option<xuanyu_western::source_phasis::SourcePhasisCache>), String>,
    ) -> Result<Self, String> {
        // Java BFF 的 `/chart` 引擎字典总是显式传 `strongRecption`（缺省 false）：
        // `.data/pc-core-build-spike/source/astrostudycn/.../ChartController.java:459`。
        // Python `PerChart` 类默认 True，但线上永远被 Java 覆盖 → 契约层按 Java 缺省补齐。
        let mut params = params.clone();
        let mut implicit_zheng_ayanamsa = false;
        if let Some(obj) = params.as_object_mut() {
            if !obj.contains_key("strongRecption") {
                obj.insert("strongRecption".into(), Value::Bool(false));
            }
            // PerChart forces the Zheng school to sidereal. Its historical
            // default uses the source's user epoch; an explicit ayanamsa wins.
            let mode = su28_mode(&Value::Object(obj.clone()));
            let zheng = obj.get("guolaoZhengSidereal").is_some_and(|v|
                v.as_i64() == Some(1) || v.as_bool() == Some(true) || v.as_str() == Some("1"));
            if mode == 4 || zheng {
                obj.insert("zodiacal".into(), json!(1));
                let has_explicit = |v: Option<&Value>| match v {
                    Some(Value::String(s)) => !s.is_empty(),
                    Some(Value::Number(n)) => n.as_f64().is_some_and(|x| x != 0.0),
                    Some(Value::Bool(b)) => *b,
                    _ => false,
                };
                if !has_explicit(obj.get("siderealAyanamsa")) && !has_explicit(obj.get("ayanamsa")) {
                    implicit_zheng_ayanamsa = true;
                    obj.insert("siderealAyanamsa".into(), json!("user"));
                    obj.insert("userAyanT0".into(), json!(2195875.5));
                    obj.insert("userAyanDeg".into(), json!(4.0));
                }
            }
            // Java BFF 契约层把经纬度转成「度+方向字母+弧分」字符串（`latitude 39.9 → "39n54"`、
            // `longitude 151.21 → "151e13"`），旧核心再解析回十进制度（见 `map_arguments` 的 lat/lon 口径）。
            // **非整弧分坐标**若跳过这一步，`swe_houses_ex`/Asc 会产生 0.006~0.015° 的系统差
            // （实测 b08 lat −33.87/lon 151.21：meridian cusps 0.0061°、vertex 0.0015°、Asc 0.0148°）。
            let lat_src = obj.get("latitude").or_else(|| obj.get("lat")).cloned();
            let lon_src = obj.get("longitude").or_else(|| obj.get("lon")).cloned();
            if let Some(v) = lat_src {
                if let Some(s) = quantize_geo(&v, true) {
                    obj.insert("lat".into(), Value::String(s));
                }
            }
            if let Some(v) = lon_src {
                if let Some(s) = quantize_geo(&v, false) {
                    obj.insert("lon".into(), Value::String(s));
                }
            }
        }
        let params = &params;
        // PerChart keeps both luminaries through setupPlanets/reinit even
        // when getChartObj later omits one from the requested public roster.
        let mut construction = params.clone();
        if let Some(ids) = construction.get_mut("objlists").and_then(Value::as_array_mut) {
            for id in ["Moon", "Sun"] {
                if !ids.iter().any(|value| value == id) { ids.push(json!(id)); }
            }
        }
        let (mut chart, source_phasis) = compute(&construction)?;
        let dignity_objects = chart["chart"]["objects"].as_array().cloned().unwrap_or_default();
        let asc_lon = dignity_objects.iter().find(|object| object["id"] == "Asc")
            .and_then(|object| object["lon"].as_f64()).unwrap_or(0.0);
        if let Some(houses) = chart["chart"]["houses"].as_array_mut() {
            chart_obj::apply_present_house_dignities(houses, asc_lon, &dignity_objects, true);
        }
        // PerChart.applyOrbOverrides attaches request values before reinit;
        // these attributes are both serialized and consumed by all aspect paths.
        let py_float = |value: &Value| value.as_f64().or_else(|| value.as_str().and_then(|s| s.parse::<f64>().ok()));
        let scale = params.get("orbScale").and_then(py_float).filter(|n| *n > 0.0 && n.is_finite());
        if let Some(objects) = chart["chart"]["objects"].as_array_mut() {
            for object in objects {
                let id = object["id"].as_str().unwrap_or_default().to_string();
                if let Some(value) = params.get("orbs").and_then(|orbs| orbs.get(&id)).and_then(py_float).filter(|n| *n >= 0.0 && n.is_finite()) {
                    object["_orbOverride"] = json!(value);
                }
                if let Some(scale) = scale {
                    object["_orbScale"] = json!(scale);
                }
            }
        }
        let jd = chart["chart"]["date"]["jd"]
            .as_f64()
            .ok_or_else(|| "PerChart::new: 星盘缺少儒略日".to_string())?;
        let lat = chart["chart"]["geo"]["lat"].as_f64().unwrap_or(0.0);
        let lon = chart["chart"]["geo"]["lon"].as_f64().unwrap_or(0.0);
        let angles_snapshot =
            chinese::serialize_angles(&angles_of(&chart), chinese::ViaCombusta::from_params(params));
        let initial_lons: Vec<(String, f64)> = chart["chart"]["objects"]
            .as_array()
            .map(|objects| {
                objects
                    .iter()
                    .filter_map(|obj| Some((obj["id"].as_str()?.to_string(), obj["lon"].as_f64()?)))
                    .collect()
            })
            .unwrap_or_default();
        Ok(PerChart {
            params: params.clone(),
            implicit_zheng_ayanamsa,
            chart,
            jd,
            lat,
            lon,
            relocated: false,
            source_phasis,
            initial_lons,
            org_angles: angles_snapshot,
            other_angles: None,
        })
    }

    /// 构造时 objects 的 id→lon 快照（Python `setupSpecial` 构造期取值来源）。
    pub fn initial_lons(&self) -> &[(String, f64)] {
        &self.initial_lons
    }

    /// 构造入参（契约层 `map_arguments` 后的旧核心字典；含 `strongRecption` 等 Java 缺省）。
    pub fn params(&self) -> &Value {
        &self.params
    }

    /// PerChart.siderealAyanamsa records an explicit selection, independently
    /// of the calculation mode used by the Zheng default.
    pub fn sidereal_ayanamsa_label(&self) -> String {
        let has_explicit = |v: Option<&Value>| match v {
            Some(Value::String(s)) => !s.is_empty(),
            Some(Value::Number(n)) => n.as_f64().is_some_and(|x| x != 0.0),
            Some(Value::Bool(b)) => *b,
            _ => false,
        };
        let requested = has_explicit(self.params.get("siderealAyanamsa"))
            || has_explicit(self.params.get("ayanamsa"));
        if self.implicit_zheng_ayanamsa || !requested
            || !xuanyu_ephe::chart_parameters::is_sidereal(&self.params) {
            String::new()
        } else { xuanyu_ephe::chart_parameters::ayanamsa(&self.params).0 }
    }

    /// `perchart.py:938-939`：`simpleAsp` 请求开关（影响相位 `inOrb` 判据，默认 false）。
    fn simple_asp(&self) -> bool {
        dignities::truthy(self.params.get("simpleAsp"))
    }

    /// 本盘昼盘/夜盘（`perchart.py:1838 setupPlanets 的 self.isDiurnal`）。
    fn is_diurnal(&self) -> bool {
        self.chart["isDiurnal"].as_bool().unwrap_or(false)
    }

    /// 儒略日（UT，与 Python `PerChart.dateTime.jd` 同源）。
    pub fn jd(&self) -> f64 {
        self.jd
    }

    /// 出生地纬度/经度（十进制度）。
    pub fn position(&self) -> (f64, f64) {
        (self.lat, self.lon)
    }

    /// 完整本命盘（Python `PerChart.chart` 的 Rust 等价物；`chart_obj()` 的底座）。
    pub fn chart(&self) -> &Value {
        &self.chart
    }

    fn section(&self, key: &str) -> Result<Value, String> {
        self.chart
            .get(key)
            .cloned()
            .ok_or_else(|| format!("PerChart::{key}: 本命盘缺少该段（compute_western_chart 未产出）"))
    }

    /// Python `PerChart.getAspects()` @2374 —— 按 body 分组的相位 dict：
    /// `{body: {Applicative:[{id,asp,orb}], Separative:[…], Exact:[…], None:[…], Obvious:[…]}}`。
    ///
    /// 候选包括 `objlists`、四轴和实际存在的中点，`virtualPointReceiveAsp=false` 时跳过虚拟点；
    /// `asplist = MAJOR_ASPECTS + [45]`；`Obvious = Exact ∪ {Applicative/Separative/None 中 orb≤3}`。
    pub fn aspects(&self) -> Result<Value, String> {
        let objs = aspects::objects_of(&self.chart);
        if objs.is_empty() {
            return Err("PerChart::aspects: 本命盘无星体列表".into());
        }
        // `perchart.py:936-937` 原样存值，Python 用其真值（0/1 数字也要认）。
        let virtual_receive = dignities::truthy(self.params.get("virtualPointReceiveAsp"));
        let mut candidates = self.objlists();
        candidates.extend(["Asc", "Desc", "MC", "IC"].iter().map(|id| id.to_string()));
        for id in ["MoonSun", "SaturnMars", "JupiterVenus"] {
            if !candidates.iter().any(|candidate| candidate == id) {
                candidates.push(id.to_owned());
            }
        }
        Ok(aspects::get_aspects(
            &objs,
            &candidates,
            virtual_receive,
            &aspects::OrbPolicy::from_params(&self.params),
            self.simple_asp(),
        ))
    }

    /// Python `PerChart.getImmediateAspects()` @2323 —— 每 body 的 `[最近分离, 最近入相]`。
    /// 候选同为 `objlists`，但**两端齐全才入表** → 键集合是数据子集（金标并集 15 项，不是 21）。
    pub fn immediate_aspects(&self) -> Result<Value, String> {
        let objs = aspects::objects_of(&self.chart);
        if objs.is_empty() {
            return Err("PerChart::immediate_aspects: 本命盘无星体列表".into());
        }
        let virtual_receive = dignities::truthy(self.params.get("virtualPointReceiveAsp"));
        Ok(aspects::get_immediate_aspects(
            &objs,
            &self.objlists(),
            virtual_receive,
            &aspects::OrbPolicy::from_params(&self.params),
            self.simple_asp(),
        ))
    }

    /// Python `PerChart.getSignAspects()` —— 为盘中实际存在的行星保留相位表，
    /// 没有相位时输出空数组。
    pub fn sign_aspects(&self) -> Result<Value, String> {
        let objs = aspects::objects_of(&self.chart);
        if objs.is_empty() {
            return Err("PerChart::sign_aspects: 本命盘无星体列表".into());
        }
        let tradition = dignities::truthy(self.params.get("tradition"));
        Ok(aspects::get_sign_aspects(&objs, tradition))
    }

    /// Python `PerChart.getExtraAspects()` @3727 —— 相位参与对象扩展（宫头/希腊点/中点）。
    ///
    /// 三段开关全关时返回 `None`（响应里**不出现**该键），与参考一致。
    pub fn extra_aspects(&self) -> Result<Option<Value>, String> {
        extra_aspects::extra_aspects(self)
    }

    /// Python `PerChart.getVulcan()` @3686 —— 祝融星（`vulcanCalc` 未开时 `None`）。
    pub fn vulcan(&self) -> Result<Option<Value>, String> {
        extra_aspects::vulcan(self)
    }

    /// `PerChart.objlists`（`perchart.py:1078-1150`）：LIST_OBJECTS(24) + LIST_MIDDLE_POINTS(3)。
    /// 凯龙域外时按 `objectsForJD` 域筛（本 crate Phase-1 只实现域内分支，域外返回全表并留 TODO 注释）。
    pub fn objlists(&self) -> Vec<String> {
        const LIST_OBJECTS: [&str; 24] = [
            "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
            "Pluto", "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon",
            "Purple Clouds", "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
        ];
        const MIDDLE: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];
        let mut out: Vec<String> = if let Some(ids) = self.params.get("objlists").and_then(Value::as_array) {
            ids.iter().filter_map(Value::as_str).map(str::to_string).collect()
        } else {
            LIST_OBJECTS.iter().filter(|id| self.objects().iter().any(|object| object["id"] == **id))
                .map(|s| s.to_string()).collect()
        };
        for id in ["Moon", "Sun"] {
            if !out.iter().any(|value| value == id) { out.push(id.into()); }
        }
        if ["Saturn", "Mars", "Jupiter", "Venus"].iter().all(|id| out.iter().any(|value| value == id)) {
            out.extend(MIDDLE.iter().map(|s| s.to_string()));
        }
        out
    }

    pub(crate) fn public_object(&self, id: &str) -> bool {
        if !["Sun", "Moon"].contains(&id) { return true; }
        self.params.get("objlists").and_then(Value::as_array)
            .is_none_or(|values| values.iter().any(|value| value == id))
    }

    /// Python `PerChart.getReceptions()` @2202-2241（**现算**，不读构造期缓存）：
    ///
    /// 对 `planets = 七政 +（非传统盘）三王` 的两两组合 `(supplier=A, beneficiary=B)`：
    /// `rec = inDignities(B.sign, B.signlon, A)`（仅当 `aspects.isAspecting(B, A, MAJOR_ASPECTS)`）；
    /// 过滤 `exile/fall` 得 `list`；`dig = takePlanetDignity(B, getInfo(B))`；
    /// 收录条件 `("exalt" ∈ list || "ruler" ∈ list) || (len(list) > 1 && strongRecption == false)`；
    /// `dig` 含 `exile/fall` → `abnormal`，否则 `normal`。输出 `{normal, abnormal}`。
    ///
    /// 之所以必须现算：`relocate_object/angle/house` 改黄经后，构造期缓存的 receptions 会过期
    /// （Lead 实测 synastry b01 长度 3≠6 即此因）。
    pub fn receptions(&self) -> Result<Value, String> {
        let objs = aspects::objects_of(&self.chart);
        if objs.is_empty() {
            return Err("PerChart::receptions: 本命盘无星体列表".into());
        }
        let tradition = dignities::truthy(self.params.get("tradition"));
        let strong_reception = dignities::truthy(self.params.get("strongRecption"));
        let mut planets: Vec<&str> = vec!["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
        if !tradition {
            planets.extend(["Uranus", "Neptune", "Pluto"]);
        }
        // 请求级口径：`getReceptions` 在 `push_classical_request` 临界区内
        // （`webchartsrv.py:287` 先 push 后构造 PerChart），故尊严与相位轨都取请求值。
        let policy = aspects::OrbPolicy::from_params(&self.params);
        let dignity_ctx = dignities::DignityContext::from_params(&self.params, self.is_diurnal());
        let find = |id: &str| objs.iter().find(|o| o.id == id);
        let mut normal: Vec<Value> = Vec::new();
        let mut abnormal: Vec<Value> = Vec::new();
        for supplier in &planets {
            for beneficiary in &planets {
                if supplier == beneficiary {
                    continue;
                }
                let (Some(a), Some(b)) = (find(supplier), find(beneficiary)) else { continue };
                // dynchart.receives(A, B)：B 是否成相于 A（只比 B 的轨），且 A 的尊严落在 B 的宫位/度数上。
                let rec = if aspects::is_aspecting(b, a, &aspects::MAJOR_ASPECTS, &policy) {
                    dignity_ctx.in_dignities(&b.sign, b.signlon, supplier)
                } else {
                    Vec::new()
                };
                if rec.is_empty() {
                    continue;
                }
                let list: Vec<&'static str> = rec
                    .iter()
                    .copied()
                    .filter(|d| *d != "exile" && *d != "fall")
                    .collect();
                let info = dignity_ctx.get_info(&b.sign, b.signlon);
                let dig = dignities::take_planet_dignity(beneficiary, &info);
                let has_good = list.contains(&"exalt") || list.contains(&"ruler");
                if !(has_good || (list.len() > 1 && !strong_reception)) {
                    continue;
                }
                let item = json!({
                    "beneficiary": beneficiary,
                    "supplier": supplier,
                    "beneficiaryDignity": dig,
                    "supplierRulerShip": rec,
                });
                if dig.contains(&"exile") || dig.contains(&"fall") {
                    abnormal.push(item);
                } else {
                    normal.push(item);
                }
            }
        }
        Ok(json!({ "normal": normal, "abnormal": abnormal }))
    }

    /// Python `getMutuals()` @2245 —— **同盘互容**（`flatlib Chart.getMutuals`，与
    /// `_computeMutuals` 的合盘口径不同）：逐对七政（`tradition==false` 时含天/海/冥）
    /// 计算「A 宫位尊贵中归属 B」与「B 宫位尊贵中归属 A」，`strongRecption` 默认 True
    /// 要求双向都含 ruler/exalt；输出 `{normal, abnormal}`，abnormal = 任一侧含 exile/fall。
    ///
    /// 依赖 [`crate::dignities`] 的 flatlib 尊贵表（埃及界，`termsVariant` 缺省 0）。
    pub fn mutuals(&self) -> Result<Value, String> {
        let tradition = dignities::truthy(self.params.get("tradition"));
        let strong_reception = dignities::truthy(self.params.get("strongRecption"));
        let mut planets: Vec<&str> = vec!["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
        if !tradition {
            planets.extend(["Uranus", "Neptune", "Pluto"]);
        }
        // _computeMutuals 同样在 push_classical_request 临界区内（webchartsrv.py:287）。
        let dignity_ctx = dignities::DignityContext::from_params(&self.params, self.is_diurnal());
        let objects = self.chart["chart"]["objects"]
            .as_array()
            .ok_or_else(|| "PerChart::mutuals: 本命盘无星体列表".to_string())?;
        let find = |id: &str| objects.iter().find(|o| o["id"].as_str() == Some(id));
        let pos = |id: &str| -> Option<(&str, f64, f64)> {
            let o = find(id)?;
            let sign = o["sign"].as_str()?;
            let signlon = o["signlon"].as_f64()?;
            let lon = o["lon"].as_f64()?;
            Some((sign, signlon, lon))
        };

        // res: (itemA, itemB, orgba, orgab) —— 与 Python `_computeMutuals` 的两阶段一致。
        let mut res: Vec<(&str, &str, Vec<&'static str>, Vec<&'static str>)> = Vec::new();
        for &item_a in &planets {
            for &item_b in &planets {
                if item_a == item_b {
                    continue;
                }
                if res.iter().any(|(a, b, _, _)| (*a == item_a && *b == item_b) || (*a == item_b && *b == item_a)) {
                    continue;
                }
                let (Some((sign_a, lon_a, _)), Some((sign_b, lon_b, _))) = (pos(item_a), pos(item_b)) else {
                    continue;
                };
                let orgab = dignity_ctx.in_dignities(sign_a, lon_a, item_b);
                let orgba = dignity_ctx.in_dignities(sign_b, lon_b, item_a);
                let good = |xs: &[&'static str]| xs.iter().any(|d| *d == "exalt" || *d == "ruler");
                let ablist: Vec<&'static str> = orgab.iter().copied().filter(|d| *d != "exile" && *d != "fall").collect();
                let balist: Vec<&'static str> = orgba.iter().copied().filter(|d| *d != "exile" && *d != "fall").collect();
                let abgood = good(&ablist);
                let bagood = good(&balist);
                // perchart.py:2282-2283 的四条并列条件（strongRecption=false 分支）：
                //   (len(ablist)>1 && len(balist)>1) || (abgood && bagood)
                //   || (abgood && len(balist)>1) || (len(ablist)>1 && bagood)
                let accepted = if strong_reception {
                    abgood && bagood
                } else {
                    (ablist.len() > 1 && balist.len() > 1)
                        || (abgood && bagood)
                        || (abgood && balist.len() > 1)
                        || (ablist.len() > 1 && bagood)
                };
                if accepted {
                    res.push((item_a, item_b, orgba, orgab));
                }
            }
        }

        let mut normal = Vec::new();
        let mut abnormal = Vec::new();
        for (item_a, item_b, orgba, orgab) in res {
            let has_bad = orgba.iter().chain(orgab.iter()).any(|d| *d == "exile" || *d == "fall");
            let item = json!({
                "planetA": { "id": item_a, "rulerShip": orgba },
                "planetB": { "id": item_b, "rulerShip": orgab },
            });
            if has_bad {
                abnormal.push(item);
            } else {
                normal.push(item);
            }
        }
        Ok(json!({ "normal": normal, "abnormal": abnormal }))
    }

    /// Python `getParallel()`（赤纬平行/反平行）。
    pub fn decl_parallel(&self) -> Result<Value, String> {
        self.section("declParallel")
    }

    /// Python `getPars(chart)`（= 快照 `lots` 段）。
    pub fn pars(&self) -> Result<Value, String> {
        self.section("lots")
    }

    /// Python `getPars(chart)` 别名（历史 BFF 同时暴露 `lots`）。
    pub fn lots(&self) -> Result<Value, String> {
        self.pars()
    }

    /// Python `getChartObj()` @2091 —— 26 键序列化。
    ///
    /// Phase-1：已移植段（`zodiacal/date/geo/hsys/houses/objects/isDiurnal`）返回真实值，
    /// 其余 16 组字段未移植 → 返回 `Err`（带 Python 行号 + 字段清单），**不以 null/[] 占位**。
    pub fn chart_obj(&self) -> Result<Value, String> {
        chart_obj::chart_obj(self)
    }

    /// 已移植段的真实取值（Phase-1 内部自测/接线过渡用；**不是** `getChartObj()` 全量）。
    pub fn partial_chart_obj(&self) -> Value {
        let chart = &self.chart["chart"];
        let mut out = Map::new();
        out.insert("zodiacal".into(), chart["zodiacal"].clone());
        out.insert("date".into(), chart["date"].clone());
        out.insert("geo".into(), chart["geo"].clone());
        out.insert("hsys".into(), chart["hsys"].clone());
        out.insert("houses".into(), sort_by_lon(chart["houses"].clone()));
        out.insert("objects".into(), sort_by_lon(chart["objects"].clone()));
        out.insert("isDiurnal".into(), self.chart["isDiurnal"].clone());
        // Python chart.otherAngles：仅 ChartSynastry 显式赋值后才存在（普通盘不输出该键）。
        if let Some(angles) = &self.other_angles {
            out.insert("otherAngles".into(), angles.clone());
        }
        Value::Object(out)
    }

    /// Python `relocate`：换地点、同出生时刻重算（含四轴 Asc/Desc/MC/IC 重设）。
    ///
    /// 与 Python 的差异（如实记录）：Python 在**已建好的 PerChart 上**就地重算整盘；
    /// 本实现用同一 `compute_western_chart` 以新经度重建，并把出生纬度带上（`lat` 不变）。
    pub fn relocate(&mut self, lon: f64) -> Result<(), String> {
        let mut params = self.params.clone();
        if let Some(obj) = params.as_object_mut() {
            obj.insert("lat".into(), json!(self.lat));
            obj.insert("lon".into(), json!(lon));
        }
        let (chart, source_phasis) =
            xuanyu_western::astro_engine::compute_western_chart_with_phasis(&params)?;
        let jd = chart["chart"]["date"]["jd"]
            .as_f64()
            .ok_or_else(|| "PerChart::relocate: 星盘缺少儒略日".to_string())?;
        self.chart = chart;
        self.source_phasis = source_phasis;
        self.jd = jd;
        self.lon = lon;
        self.relocated = true;
        Ok(())
    }

    /// 本命 objects 的 **33 键**（Python `setupPlanets` 富化段）：在引擎现有字段上补齐
    /// `outOfBounds / oobDelta / degreeGender / degreeQuality / specialDegree / monomoiria /
    /// ninthPart / darijan / stationState / meanSpeed / aboveHorizon / hayyiz`，
    /// 并用 Python 表重算 `su`（28 宿 TERM_SU27）与 `mansion`（28 月站），
    /// `antisciaPoint/cantisciaPoint` 按 Python 原式重算；角点走 16 键角度序列化器。
    ///
    /// 依据：`classical_tables.py:68-217`、`perchart.py:1371-1388/1552/3080-3118`、
    /// `flatlib/props.py meanMotion/faction`、`flatlib/utils.py ascdiff/isAboveHorizon`。
    ///
    /// 顺序约束：**先富化、再旋转**（profection 金标 = 旋转后 lon + 本命派生值）。
    pub fn enriched_objects(&self) -> Result<Value, String> {
        // 按对象类别给键（四轴 16 / 中点 31 / 阿拉伯点 30 / 五星 51 / Sun 48 / Moon 52 / 外行星 40），
        // 详见 [`enrich_all::enriched_objects`] 的类别表与 Python 行号。
        enrich_all::enriched_objects(self)
    }

    /// chart.objects（Python PerChart.chart.objects）。
    pub fn objects(&self) -> &[Value] {
        self.chart["chart"]["objects"].as_array().map(|v| v.as_slice()).unwrap_or(&[])
    }

    /// 逐对象改黄经（flatlib/object.py:86-93 relocate 语义）：只改 lon/sign/signlon，
    /// 不重排数组（synastry 的 orgAngles 依赖排序前的副本）。
    pub fn relocate_object(&mut self, id: &str, lon: f64) {
        if let Some(list) = self.chart["chart"]["objects"].as_array_mut() {
            if let Some(obj) = list.iter_mut().find(|o| o["id"].as_str() == Some(id)) {
                relocate_in_place(obj, lon);
            }
        }
    }

    /// Move a separately stored Greek lot, preserving its source metadata.
    pub fn relocate_lot(&mut self, id: &str, lon: f64) {
        if let Some(lots) = self.chart["lots"].as_array_mut() {
            if let Some(lot) = lots.iter_mut().find(|lot| lot["id"].as_str() == Some(id)) {
                relocate_in_place(lot, lon);
            }
        }
    }

    /// 逐轴点改黄经（移动端盘把 Asc/Desc/MC/IC 与星体同存于 chart.objects）。
    pub fn relocate_angle(&mut self, id: &str, lon: f64) {
        if !["Asc", "Desc", "MC", "IC"].contains(&id) {
            return;
        }
        self.relocate_object(id, lon);
    }

    /// `getDiceChart` recomputes equatorial coordinates for its moved body
    /// and four axes before reinit. Other relocation callers keep their
    /// existing snapshot semantics.
    pub fn relocate_dice_point(&mut self, id: &str, lon: f64) -> Result<(), String> {
        let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(&self.params);
        let mode = xuanyu_ephe::chart_parameters::ayanamsa(&self.params).1;
        let session = xuanyu_ephe::EphemerisSession::new(if sidereal { Some(mode) } else { None })?;
        let eps = session.planet(self.jd, -1, 0)?[0];
        let offset = if sidereal {
            session.apparent_ayanamsa(self.jd, xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED)?
        } else { 0.0 };
        let turn = if self.lat < 0.0
            && xuanyu_western::western_objects::source_truthy(self.params.get("southchart")) {
            180.0
        } else { 0.0 };
        if let Some(object) = self.chart["chart"]["objects"].as_array_mut()
            .and_then(|objects| objects.iter_mut().find(|object| object["id"] == id)) {
            relocate_in_place(object, lon);
            let lat = if ["Asc", "Desc", "MC", "IC"].contains(&id) { 0.0 }
                else { object["lat"].as_f64().unwrap_or(0.0) };
            let moved_lon = object["lon"].as_f64().unwrap();
            let physical_lon = norm360(norm360(moved_lon + turn) + offset);
            let equatorial = session.transform_coordinates(physical_lon, lat, -eps);
            object["ra"] = json!(equatorial[0]);
            object["decl"] = json!(equatorial[1]);
        }
        self.relocated = true;
        Ok(())
    }

    /// 逐宫头改黄经（chart.houses[i]）：同样只改 lon/sign/signlon。
    pub fn relocate_house(&mut self, id: &str, lon: f64) {
        if let Some(list) = self.chart["chart"]["houses"].as_array_mut() {
            if let Some(house) = list.iter_mut().find(|h| h["id"].as_str() == Some(id)) {
                relocate_in_place(house, lon);
            }
        }
    }

    /// 宫位大小（Python house.size 的 setter 语义，不改其它字段）。
    pub fn set_house_size(&mut self, id: &str, size: f64) {
        if let Some(list) = self.chart["chart"]["houses"].as_array_mut() {
            if let Some(house) = list.iter_mut().find(|h| h["id"].as_str() == Some(id)) {
                house["size"] = json!(size);
            }
        }
    }

    /// Mark houses rebuilt by a derived chart or a polar house-system fallback.
    pub fn set_house_metadata(&mut self, id: &str, key: &str, value: &str) {
        if !matches!(key, "hsysDerived" | "hsysFallback") { return; }
        if let Some(list) = self.chart["chart"]["houses"].as_array_mut() {
            if let Some(house) = list.iter_mut().find(|h| h["id"].as_str() == Some(id)) {
                house[key] = json!(value);
            }
        }
    }

    /// synastry 的 orgAngles：构造时四轴 [Asc, MC, Desc, IC] 的深拷贝。
    pub fn org_angles(&self) -> Value {
        self.org_angles.clone()
    }

    /// Python chart.otherAngles = angles（ChartSynastry 用于画双轮盘）。
    /// 仅在显式赋值后存在；partial_chart_obj() 赋值后会带出该键。
    pub fn set_other_angles(&mut self, angles: Value) {
        self.other_angles = Some(angles);
    }

    /// 读取已赋值的 chart.otherAngles（未赋值 -> None）。
    pub fn other_angles(&self) -> Option<&Value> {
        self.other_angles.as_ref()
    }

    /// Python PerChart.reinit（:1311 -> setupPlanets）：以当前对象 lon 就地重算派生，
    /// 不按初始 params 重建（因此 relocate 的结果不会被丢弃）。
    ///
    /// 重算内容（对应 Python setupPlanets）：
    /// - 每个 object/角点：sign/signlon（由当前 lon 推出）、house（按 `Chart.getHouseByLon`
    ///   = 按 House1..House12 的 id 顺序 + flatlib inHouse 判据，**不按数组下标**）、
    ///   antisciaPoint/cantisciaPoint（`astro_engine::calc_antiscia` 同源）；
    /// - 每个 house：planets（Python `setupPlanets` 的 `planets` 名单顺序：七政 +
    ///   非传统时的天/海/冥）。
    pub fn reinit(&mut self) -> Result<(), String> {
        let houses = self.chart["chart"]["houses"].as_array().cloned().unwrap_or_default();
        let tradition = dignities::truthy(self.params.get("tradition"));
        if let Some(objects) = self.chart["chart"]["objects"].as_array_mut() {
            for obj in objects.iter_mut() {
                let Some(lon) = obj["lon"].as_f64() else { continue };
                relocate_in_place(obj, lon);
                let (anti, canti) = xuanyu_western::astro_engine::calc_antiscia(norm360(lon));
                obj["antisciaPoint"] = anti;
                obj["cantisciaPoint"] = canti;
                if let Some(house_id) = house_id_by_lon(&houses, lon, &self.params) {
                    obj["house"] = json!(house_id);
                }
            }
        }
        // 宫位 planets 重排（Python setupPlanets:1904-2021：按 planets 名单顺序追加）。
        let mapped = house_planets_map(
            self.chart["chart"]["objects"].as_array().map(Vec::as_slice).unwrap_or(&[]),
            &houses,
            tradition,
            &self.params,
        );
        if let Some(houses_mut) = self.chart["chart"]["houses"].as_array_mut() {
            for house in houses_mut.iter_mut() {
                let Some(id) = house["id"].as_str().map(str::to_string) else { continue };
                let planets: Vec<String> = mapped
                    .iter()
                    .filter(|(_, hid)| *hid == id)
                    .map(|(pid, _)| pid.clone())
                    .collect();
                house["planets"] = json!(planets);
            }
        }
        let dignity_objects = self.objects().to_vec();
        let asc_lon = self.object_lon("Asc").unwrap_or(0.0);
        if let Some(houses) = self.chart["chart"]["houses"].as_array_mut() {
            chart_obj::apply_present_house_dignities(houses, asc_lon, &dignity_objects, false);
        }
        // Python `reinit() -> setupPlanets()` 会重算 `self.isDiurnal`（`perchart.py:1838`）：
        // 用**当前 objects 的 Sun lon/lat** 与**当前 MC**（synastry 换轴前=原 MC）现算。
        let diurnal = {
            let objects = self.chart["chart"]["objects"]
                .as_array()
                .cloned()
                .unwrap_or_default();
            diurnal_with_sect_buffer(&objects, &self.params, self.lat, self.jd, self.lon)?
        };
        self.chart["isDiurnal"] = json!(diurnal);
        Ok(())
    }
    /// 某对象的当前黄经（`chart.objects` 查找；四轴在本端口也存于此）。
    pub fn object_lon(&self, id: &str) -> Option<f64> {
        self.objects()
            .iter()
            .find(|object| object["id"].as_str() == Some(id))
            .and_then(|object| object["lon"].as_f64())
    }

    /// Python `HarmonicChart(perchart, harmonic).apply()`（`thirteenthchart.py:114-157`）。
    ///
    /// 变换 `newlon = (lon * harmonic) % 360`（`harmonicObject@125-128`）。
    pub fn warp_harmonic(&mut self, harmonic: i64) -> Result<(), String> {
        // Python `HarmonicChart.__init__@123`：`max(1, min(int(harmonic), 360))`。
        let h = harmonic.clamp(1, 360) as f64;
        self.warp(&|lon| norm360(lon * h))
    }

    /// Python `DraconicChart(perchart).apply()`（`thirteenthchart.py:160-204`）。
    ///
    /// 变换 `newlon = (lon - 北交点黄经) % 360`（`draconicObject@172-175`）。
    pub fn warp_draconic(&mut self) -> Result<(), String> {
        let node_lon = self
            .object_lon("North Node")
            .ok_or_else(|| "PerChart::warp_draconic: 盘面缺少 North Node".to_string())?;
        self.warp(&|lon| norm360(lon - node_lon))
    }

    /// 调波盘 / 龙盘共用的「变换 + reinit」骨架（`thirteenthchart.py` 三个 apply 的同构部分）。
    ///
    /// 逐条对应 `HarmonicChart.apply@130-157`（`DraconicChart.apply@177-204` 逐字同构）：
    /// 1. `for obj in chart.objects: relocate(f(obj.lon))` —— 本端口把四轴与阿拉伯点同存于
    ///    `chart.objects`（Python 另有 `chart.angles`/`chart.pars`），故一次全量变换即覆盖；
    /// 2. `for obj in chart.pars: relocate(f(obj.lon))` —— 对应本端口的 `chart.lots` 段
    ///    （`getPars@3121-3125` 直接回显该段，金标实测 harmonic b01 `lots[0].lon`
    ///    = natal `323.5096593959105 * 9 % 360 = 31.586934563194518`，必须同步变换）；
    /// 3. Asc/MC 取变换值，`Desc=(Asc'+180)%360`、`IC=(MC'+180)%360`（`@142-143`）；
    /// 4. 宫位恒「变换后 Asc 整宫」：`house1lon = (int(asc/30) % 12) * 30`，
    ///    每宫 `lon = house1lon + 30*(hid-1)`、`size = 30`、打 `hsysDerived`（`@145-155`）；
    /// 5. `reinit()`（Python `setupPlanets`）。
    fn warp(&mut self, f: &dyn Fn(f64) -> f64) -> Result<(), String> {
        let natal_diurnal = self.chart["isDiurnal"].clone();
        let Some(objects) = self.chart["chart"]["objects"].as_array_mut() else {
            return Err("PerChart::warp: 盘面缺少 objects".to_string());
        };
        let mut asc: Option<f64> = None;
        let mut mc: Option<f64> = None;
        for object in objects.iter_mut() {
            let Some(lon) = object["lon"].as_f64() else { continue };
            let new_lon = f(lon);
            relocate_in_place(object, new_lon);
            match object["id"].as_str() {
                Some("Asc") => asc = Some(norm360(new_lon)),
                Some("MC") => mc = Some(norm360(new_lon)),
                _ => {}
            }
        }
        match self.chart.get_mut("lots") {
            Some(Value::Array(items)) => {
                for item in items.iter_mut() {
                    warp_point(item, f);
                }
            }
            Some(Value::Object(map)) => {
                for item in map.values_mut() {
                    warp_point(item, f);
                }
            }
            _ => {}
        }
        let (Some(asc), Some(mc)) = (asc, mc) else {
            return Err("PerChart::warp: 盘面缺少 Asc/MC，无法派生四轴".to_string());
        };
        if let Some(objects) = self.chart["chart"]["objects"].as_array_mut() {
            for object in objects.iter_mut() {
                match object["id"].as_str() {
                    Some("Desc") => relocate_in_place(object, norm360(asc + 180.0)),
                    Some("IC") => relocate_in_place(object, norm360(mc + 180.0)),
                    _ => {}
                }
            }
        }
        // `int(asclon / 30) % 12`（Python int() 截断；asclon 已 0..360 故等价 floor）。
        let house1lon = ((asc / 30.0).floor() as i64 % 12) as f64 * 30.0;
        if let Some(houses) = self.chart["chart"]["houses"].as_array_mut() {
            for house in houses.iter_mut() {
                let Some(id) = house["id"].as_str().map(str::to_string) else { continue };
                // Python `int(obj.id[5:7])`：House1 → 1 … House12 → 12。
                let Some(hid) = id.strip_prefix("House").and_then(|n| n.parse::<i64>().ok()) else {
                    continue;
                };
                relocate_in_place(house, norm360(house1lon + 30.0 * (hid as f64 - 1.0)));
                house["size"] = json!(30);
                house["hsysDerived"] = json!(DERIVED_HOUSE_MODE);
            }
        }
        self.reinit()?;
        // thirteenthchart.reinit_derived keeps sect as a natal fact.
        self.chart["isDiurnal"] = natal_diurnal;
        Ok(())
    }

    /// 是否已 relocate（Python `params.relocation` 标志的来源）。
    pub fn is_relocated(&self) -> bool {
        self.relocated
    }

    /// Python `surroundPlanets()` / `surroundAttacks()` / `surroundHouses()` / `besiegementDetail()`
    /// 四段（`webchartsrv.py:326-331` 的 `surround` 契约）。
    ///
    /// 实现在 `src/surround.rs`（perchart.py @2511-2899 逐字移植；浮点按 Python 逐算子顺序，
    /// 金标 `attacks.*.signlon` 的 1e-13 由算术顺序保证，不做容差）。
    pub fn surround(&self) -> Result<Value, String> {
        // `besiegementDetail` 的日木互容制约读 `getMutuals()`；Python 里用 try/except 包住，
        // 失败退化为空互容，不阻断 surround 主段。
        let mutuals = self
            .mutuals()
            .unwrap_or_else(|_| json!({ "normal": [], "abnormal": [] }));
        Ok(surround::calculate(&self.chart, &mutuals, &self.params))
    }

    /// Python `GuoStarSect(perchart).allTerm()`（`webchartsrv.py:332-334` 的
    /// `guoStarSect: {houses: [...]}` 契约）。
    ///
    /// 实现在 `src/guostar.rs`（`guostarsect/guostarsect.py` 逐字移植；27 宿原版表内嵌随包）。
    pub fn guo_star_sect(&self) -> Result<Value, String> {
        let tradition = dignities::truthy(self.params.get("tradition"));
        Ok(json!({ "houses": guostar::all_term(&self.chart, tradition)? }))
    }
}

/// Python `flatlib/const.py:LIST_OBJECTS`（:473-478）的**构造序**。
///
/// `getChartObj` 里 `objs.sort(key=takeLon)`（`perchart.py:2105`）是 Python 的**稳定排序**：
/// 黄经完全相等时保留 `chart.objects.content` 的插入序，而插入序就是 `LIST_OBJECTS` 的顺序
/// （四轴最后追加，`perchart.py:2101-2102`）。稳定排序不能用「输入数组顺序」当 tie-break ——
/// 本端口存进 `chart.objects` 的数组是 xuanyu_lib 产出的**黄经序**，与 Python 的构造序不同：
/// 调波盘 `harmonic=12` 时南北交点变换后黄经**完全相等**（`(N+180)*12 % 360 == N*12 % 360`，
/// 金标实测两值都是 `221.43163372031722`），Python 稳定排序保留构造序 → North 在前；
/// 若按输入数组序 tie-break 会得到 South 在前，与金标相反（harmonic b01-n12 实测）。
const OBJECT_CONSTRUCTION_ORDER: [&str; 28] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto", "Chiron", "North Node",
    "South Node", "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds",
    "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
    // `perchart.py:2101-2102` `for key in chart.angles.content.keys(): objs.append(...)`
    "Asc", "MC", "Desc", "IC",
];

pub(crate) fn construction_rank(id: &str) -> usize {
    OBJECT_CONSTRUCTION_ORDER
        .iter()
        .position(|known| *known == id)
        .unwrap_or(usize::MAX)
}

/// Python `getChartObj` 的 `houses.sort(key=takeLon)` / `objs.sort(key=takeLon)` @2104-2105。
///
/// 与 Python `list.sort` 逐字同语义：主键黄经升序，**相等时按构造序**（[`construction_rank`]），
/// 构造序未收录的 id（中点三件等）再退回原数组序（稳定排序天然保留）。
fn sort_by_lon(value: Value) -> Value {
    let mut list = match value {
        Value::Array(items) => items,
        other => return other,
    };
    list.sort_by(|a, b| {
        let la = a["lon"].as_f64().unwrap_or(f64::INFINITY);
        let lb = b["lon"].as_f64().unwrap_or(f64::INFINITY);
        la.total_cmp(&lb).then_with(|| {
            let ra = a["id"].as_str().map(construction_rank).unwrap_or(usize::MAX);
            let rb = b["id"].as_str().map(construction_rank).unwrap_or(usize::MAX);
            ra.cmp(&rb)
        })
    });
    Value::Array(list)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn params() -> Value {
        json!({
            "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
            "lat": "39n54", "lon": "116e24", "hsys": 0, "zodiacal": 0,
        })
    }

    #[test]
    fn new_builds_real_natal_chart() {
        let pc = PerChart::new(&params()).expect("PerChart::new");
        assert!(pc.jd() > 2_400_000.0);
        let (lat, lon) = pc.position();
        assert!((lat - 39.9).abs() < 0.02, "lat {lat}");
        assert!((lon - 116.4).abs() < 0.02, "lon {lon}");
        assert!(pc.chart()["chart"]["objects"].as_array().is_some_and(|v| !v.is_empty()));
    }

    #[test]
    fn non_chart_getters_return_real_sections() {
        let pc = PerChart::new(&params()).expect("PerChart::new");
        assert!(pc.aspects().is_ok());
        assert!(pc.immediate_aspects().is_ok());
        assert!(pc.sign_aspects().is_ok());
        assert!(pc.receptions().is_ok());
        assert!(pc.mutuals().is_ok());
        assert!(pc.decl_parallel().is_ok());
        assert!(pc.pars().is_ok());
        assert_eq!(pc.pars().unwrap(), pc.lots().unwrap());
    }

    #[test]
    fn chart_obj_returns_26_keys_after_phase2() {
        // Phase-2 收口（2026-10-20）：chart_obj 已 26 键，不再返回「未移植」Err。
        let pc = PerChart::new(&params()).expect("PerChart::new");
        let chart = pc.chart_obj().expect("chart_obj");
        let keys: Vec<&str> = chart
            .as_object()
            .expect("chart_obj obj")
            .keys()
            .map(String::as_str)
            .collect();
        assert_eq!(keys, CHART_OBJ_KEYS.to_vec(), "chart_obj 键序必须等于 CHART_OBJ_KEYS");
        assert_eq!(chart["nakshatras"], Value::Null, "回归盘 nakshatras = null");
        // Phase-1 已移植段：真实值且按 lon 升序
        let partial = pc.partial_chart_obj();
        assert_eq!(partial["zodiacal"], json!("Tropical"));
        let houses = partial["houses"].as_array().unwrap();
        let lons: Vec<f64> = houses.iter().map(|h| h["lon"].as_f64().unwrap()).collect();
        assert!(lons.windows(2).all(|w| w[0] <= w[1]), "houses must be sorted by lon");
    }

    #[test]
    fn relocate_and_reinit_stay_real() {
        let mut pc = PerChart::new(&params()).expect("PerChart::new");
        let before = pc.position().1;
        pc.relocate(121.5).expect("relocate");
        assert!(pc.is_relocated());
        assert!((pc.position().1 - 121.5).abs() < 1e-9);
        assert!((before - 116.4).abs() < 0.02);
        // task A 语义变更：`reinit` 不再「回到初始装配」，而是以**当前** lon 就地重算派生，
        // 因此 relocate 结果必须保留（`is_relocated()` 仍为 true）。
        let sun_lon = pc
            .objects()
            .iter()
            .find(|o| o["id"].as_str() == Some("Sun"))
            .and_then(|o| o["lon"].as_f64())
            .expect("Sun lon");
        pc.reinit().expect("reinit");
        assert!(pc.is_relocated(), "reinit 不得丢弃 relocate（Lead 验收点 1）");
        assert!((pc.position().1 - 121.5).abs() < 1e-9, "reinit 不得还原经度");
        let sun_after = pc
            .objects()
            .iter()
            .find(|o| o["id"].as_str() == Some("Sun"))
            .and_then(|o| o["lon"].as_f64())
            .expect("Sun lon");
        assert!((sun_after - sun_lon).abs() < 1e-12, "reinit 不得改动 objects 的 lon");
        assert!(pc.chart()["chart"]["objects"].as_array().is_some());
    }

    #[test]
    fn reinit_keeps_natal_sect_across_coordinate_frames() {
        for (lat, lon, south) in [(26.0, 119.0, false), (-33.0, 151.0, false), (-33.0, 151.0, true)] {
            for zodiacal in [0, 1] {
                for time in ["06:30:00", "18:30:00"] {
                    let request = json!({"date":"2000/01/01", "time":time, "zone":"+08:00",
                        "lat":lat, "lon":lon, "hsys":3, "zodiacal":zodiacal, "southchart":south,
                        "siderealAyanamsa":"user", "userAyanT0":2451545.0, "userAyanDeg":45.0});
                    let mut chart = PerChart::new(&request).unwrap();
                    let expected = chart.chart()["isDiurnal"].clone();
                    chart.reinit().unwrap();
                    assert_eq!(chart.chart()["isDiurnal"], expected,
                        "reinit without moving objects must preserve sect: {request}");
                }
            }
        }
    }
}

/// Java BFF 的经纬度序列化：十进制度 → 「度+方向字母+弧分」串（弧分四舍五入，Java `Math.round` 口径）。
/// `39.9 → "39n54"`、`151.21 → "151e13"`、`-33.87 → "33s52"`。
pub fn quantize_geo(v: &Value, is_lat: bool) -> Option<String> {
    if let Some(s) = v.as_str() {
        // 已是方向串（如契约层的 `39n54`）→ 原样保留。
        return Some(s.to_string());
    }
    let x = v.as_f64()?;
    let total = (x.abs() * 60.0 + 0.5).floor() as i64;
    let deg = total / 60;
    let min = total % 60;
    let letter = if is_lat {
        if x >= 0.0 { "n" } else { "s" }
    } else if x >= 0.0 {
        "e"
    } else {
        "w"
    };
    Some(format!("{deg}{letter}{min}"))
}

/// 方向串 → 十进制度（`"39n54"` → 39.9、`"33s52"` → −33.866666…）。
pub fn parse_geo(s: &str) -> Option<f64> {
    let letter_pos = s.find(|c: char| c.is_alphabetic())?;
    let deg: f64 = s[..letter_pos].trim().parse().ok()?;
    let rest = &s[letter_pos + 1..];
    let min: f64 = if rest.trim().is_empty() { 0.0 } else { rest.trim().parse().ok()? };
    let letter = s[letter_pos..].chars().next()?.to_ascii_lowercase();
    let value = deg + min / 60.0;
    Some(if letter == 's' || letter == 'w' { -value } else { value })
}

/// flatlib `utils.ascdiff`：赤纬在给定纬度的升落差（度）。
fn asc_diff(decl: f64, lat: f64) -> f64 {
    let delta = decl.to_radians();
    let phi = lat.to_radians();
    let x = delta.tan() * phi.tan();
    if x >= 1.0 {
        return 90.0;
    }
    if x <= -1.0 {
        return -90.0;
    }
    x.asin().to_degrees()
}

/// flatlib `utils.dnarcs` 的昼弧。
fn diurnal_arc(decl: f64, lat: f64) -> f64 {
    180.0 + 2.0 * asc_diff(decl, lat)
}

use crate::aspects::closest_distance;

/// `flatlib/chart.py::isDiurnal()`：Sun 的赤道坐标是否在地平上（相对 MC 赤经的半昼弧）。
fn chart_is_diurnal(objects: &[Value], lat: f64, jd: f64, params: &Value) -> Result<bool, String> {
    let sun = objects.iter().find(|obj| obj["id"].as_str() == Some("Sun"));
    let mc = objects.iter().find(|obj| obj["id"].as_str() == Some("MC"));
    let (Some(sun), Some(mc)) = (sun, mc) else {
        return Err("PerChart::reinit: 昼夜判定缺少太阳或天顶".into());
    };
    let sun_lon = sun["lon"].as_f64().unwrap_or(0.0);
    let sun_lat = sun["lat"].as_f64().unwrap_or(0.0);
    let mc_lon = mc["lon"].as_f64().unwrap_or(0.0);
    let sidereal = xuanyu_ephe::chart_parameters::is_sidereal(params);
    let mode = xuanyu_ephe::chart_parameters::ayanamsa(params).1;
    let session = xuanyu_ephe::EphemerisSession::new(if sidereal { Some(mode) } else { None })?;
    let eps = session.planet(jd, -1, 0)?[0];
    let flags = xuanyu_ephe::SWIEPH | xuanyu_ephe::SPEED | if sidereal { xuanyu_ephe::SIDEREAL } else { 0 };
    let offset = if sidereal { session.apparent_ayanamsa(jd, flags)? } else { 0.0 };
    // The southern chart rotates labels by 180 degrees, without moving the sky.
    let turn = if lat < 0.0 && xuanyu_western::western_objects::source_truthy(params.get("southchart")) { 180.0 } else { 0.0 };
    let sun_eq = session.transform_coordinates(norm360(sun_lon + turn + offset), sun_lat, -eps);
    let mc_eq = session.transform_coordinates(norm360(mc_lon + turn + offset), 0.0, -eps);
    let arc = diurnal_arc(sun_eq[1], lat);
    Ok(closest_distance(mc_eq[0], sun_eq[0]).abs() <= arc / 2.0 + 0.0003)
}

/// `perchart.py:1654 _diurnalWithSectBuffer`（默认 geo；`ptolemy5` 5° 缓冲；`apparent` 用
/// rise_trans 下一事件判昼）。
fn diurnal_with_sect_buffer(
    objects: &[Value],
    params: &Value,
    lat: f64,
    jd: f64,
    geo_lon: f64,
) -> Result<bool, String> {
    let base = chart_is_diurnal(objects, lat, jd, params)?;
    let sect_buffer = params.get("sectBuffer").and_then(Value::as_str).unwrap_or("");
    Ok(match sect_buffer {
        "apparent" => {
            if let Ok(session) = xuanyu_ephe::EphemerisSession::new(None) {
                let geo = [geo_lon, lat, 0.0];
                let rise = session.rise_set_transit(jd, 0, 1, geo);
                let set = session.rise_set_transit(jd, 0, 2, geo);
                if let (Ok(rise), Ok(set)) = (rise, set) {
                    // 下一事件是日没 ⇒ 当前在地平上（昼）。
                    return Ok(set < rise);
                }
            }
            base
        }
        "ptolemy5" => {
            if base {
                return Ok(true);
            }
            let sun = objects.iter().find(|obj| obj["id"].as_str() == Some("Sun"));
            let asc = objects.iter().find(|obj| obj["id"].as_str() == Some("Asc"));
            match (sun, asc) {
                (Some(sun), Some(asc)) => {
                    let sun_lon = sun["lon"].as_f64().unwrap_or(0.0);
                    let asc_lon = asc["lon"].as_f64().unwrap_or(0.0);
                    let distance = ((sun_lon - asc_lon + 180.0).rem_euclid(360.0) - 180.0).abs();
                    distance <= 5.0
                }
                _ => base,
            }
        }
        _ => base,
    })
}

/// 角度归一（Python angle.norm）。
fn norm360(v: f64) -> f64 {
    v.rem_euclid(360.0)
}

/// `thirteenthchart.py:6`：调波盘/龙盘派生宫制的固定标签（整宫制，以变换后的 Asc 起宫）。
const DERIVED_HOUSE_MODE: &str = "wholeFromAsc";

/// 对单个盘面对象应用变换（调波/龙盘共用；只改 lon/sign/signlon，其余字段原样保留）。
fn warp_point(item: &mut Value, f: &dyn Fn(f64) -> f64) {
    if let Some(lon) = item["lon"].as_f64() {
        relocate_in_place(item, f(lon));
    }
}

/// flatlib/object.py:89-93 relocate：原地改 lon 并重算 signlon/sign（不动数组顺序）。
fn relocate_in_place(item: &mut Value, lon: f64) {
    let n = norm360(lon);
    item["lon"] = json!(n);
    item["signlon"] = json!(n % 30.0);
    let idx = ((n / 30.0).floor() as usize).min(11);
    item["sign"] = json!(dignities::SIGN_LIST[idx]);
}

/// Python `flatlib/angle.py::distance`：`(to - from) % 360`（正向弧；逐算子不合并）。
pub(crate) fn angle_distance(from: f64, to: f64) -> f64 {
    // Python `norm(x) = x % 360.0`：不仅负数要 +360，`>= 360` 也必须取余
    // （`inHouse` 传入的宫头基准可为负，如 `House12` 的 `0 - 5 = -5`，此时
    // `to - from` 会 ≥ 360，旧实现漏掉取余会让 House12 永不命中）。
    let mut delta = (to - from) % 360.0;
    if delta < 0.0 {
        delta += 360.0;
    }
    delta
}

/// 十二宫 id（`flatlib/const.py::LIST_HOUSES` 顺序 = House1..House12）。
pub(crate) const LIGHT_HOUSES: [&str; 12] = [
    "House1", "House2", "House3", "House4", "House5", "House6", "House7", "House8", "House9",
    "House10", "House11", "House12",
];

/// flatlib `House.inHouse(lon)`（`object.py:247-254`）：
/// 整宫制从宫头起；其余宫制使用请求级前移量，缺省 5 度。
pub(crate) fn house_contains(house: &Value, lon: f64, params: &Value) -> bool {
    let (Some(cusp), Some(size)) = (house["lon"].as_f64(), house["size"].as_f64()) else {
        return false;
    };
    let whole_sign = house["hsys"].as_str() == Some("Whole Sign");
    let advance = params.get("houseCuspAdvance").and_then(|value| {
        value.as_f64().or_else(|| value.as_bool().map(|v| if v { 1.0 } else { 0.0 }))
            .or_else(|| value.as_str().and_then(|text| text.trim().parse::<f64>().ok()))
    }).filter(|value| [0.0, 1.0, 3.0, 5.0].contains(value)).unwrap_or(5.0);
    let base = if whole_sign { cusp } else { cusp - advance };
    angle_distance(base, lon) < size
}

/// `Chart.houses.getHouseByLon`（`flatlib/lists.py:87-92`）：按 **House1..House12 的 id 顺序**
/// 逐宫试 `inHouse`，返回首个命中的 `house.id`。
///
/// **不能按数组下标映射宫号**：`compute_western_chart` 输出的 `chart.houses` 已按 lon 升序
/// 排序（House7/House8… 可能排在数组最前），下标 ≠ 宫号；旧实现用下标返回 `House{i+1}`，
/// relocate 后会整盘串宫（synastry b01 outer 的 Moon/Venus 306°/328° 被错记成 House11）。
pub(crate) fn house_id_by_lon(houses: &[Value], lon: f64, params: &Value) -> Option<String> {
    for id in LIGHT_HOUSES {
        let Some(house) = houses.iter().find(|house| house["id"].as_str() == Some(id)) else {
            continue;
        };
        if house_contains(house, lon, params) {
            return Some(id.to_string());
        }
    }
    None
}

/// Python `setupPlanets` 的 `planets` 名单（`perchart.py:1873-1877`）：
/// 七政 + 非传统盘的天/海/冥；`house.planets` 按该名单顺序追加。
pub(crate) const HOUSE_PLANETS: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
];

/// Python `setupPlanets` 的落宫结果：`(planet_id, house_id)`，按 `HOUSE_PLANETS` 名单顺序。
pub(crate) fn house_planets_map(
    objects: &[Value],
    houses: &[Value],
    tradition: bool,
    params: &Value,
) -> Vec<(String, String)> {
    let roster: &[&str] = if tradition {
        &HOUSE_PLANETS[..7]
    } else {
        &HOUSE_PLANETS[..]
    };
    // setupPlanets iterates objlists before testing membership in planets.
    // Custom Dice rosters also append the internally required Moon and Sun.
    let mut selected: Vec<String> = if !tradition {
        params.get("objlists").and_then(Value::as_array)
            .map(|ids| ids.iter().filter_map(Value::as_str).map(str::to_string).collect())
            .unwrap_or_else(|| roster.iter().map(|id| (*id).to_string()).collect())
    } else { roster.iter().map(|id| (*id).to_string()).collect() };
    if !tradition && params.get("objlists").is_some() {
        for id in ["Moon", "Sun"] {
            if !selected.iter().any(|other| other == id) { selected.push(id.into()); }
        }
    }
    let mut out = Vec::new();
    for id in selected.iter().filter(|id| roster.contains(&id.as_str())) {
        let Some(object) = objects.iter().find(|object| object["id"].as_str() == Some(id.as_str())) else {
            continue;
        };
        let Some(lon) = object["lon"].as_f64() else {
            continue;
        };
        if let Some(house) = house_id_by_lon(houses, lon, params) {
            out.push((id.to_string(), house));
        }
    }
    out
}

/// 构造时的四轴快照（Python LIST_ANGLES = [Asc, MC, Desc, IC] 顺序，深拷贝）。
fn angles_of(chart: &Value) -> Value {
    // Python `chart.angles.content` 的插入序（金标 `inner.orgAngles` 实测）：Asc, IC, Desc, MC。
    // **勿统一为 [Asc,MC,Desc,IC]**：金标 `synastry orgAngles` 4/4 逐字段实测的顺序是
    // `chart.angles.content` 插入序 = **[Asc, IC, Desc, MC]**（与 `const.LIST_ANGLES` 不同）。
    const LIST_ANGLES: [&str; 4] = ["Asc", "IC", "Desc", "MC"];
    let objects = chart["chart"]["objects"].as_array();
    let list: Vec<Value> = LIST_ANGLES
        .iter()
        .filter_map(|id| {
            objects.and_then(|objs| objs.iter().find(|o| o["id"].as_str() == Some(id)).cloned())
        })
        .collect();
    Value::Array(list)
}

#[cfg(test)]
mod flag_truthiness_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn integer_tradition_and_strong_reception_match_boolean_flags() {
        let base = json!({
            "date": "2026/06/15",
            "time": "12:00:00",
            "zone": "+08:00",
            "lat": "39n54",
            "lon": "116e24",
            "hsys": 0,
            "zodiacal": 0,
        });
        let mut p_int = base.clone();
        p_int["tradition"] = json!(1);
        p_int["strongRecption"] = json!(1);
        p_int["simpleAsp"] = json!(1);

        let mut p_bool = base;
        p_bool["tradition"] = json!(true);
        p_bool["strongRecption"] = json!(true);
        p_bool["simpleAsp"] = json!(true);

        let c_int = PerChart::new(&p_int).expect("chart with integer flags");
        let c_bool = PerChart::new(&p_bool).expect("chart with boolean flags");

        assert_eq!(c_int.mutuals().unwrap(), c_bool.mutuals().unwrap());
        assert_eq!(c_int.receptions().unwrap(), c_bool.receptions().unwrap());
        assert_eq!(c_int.sign_aspects().unwrap(), c_bool.sign_aspects().unwrap());
        assert_eq!(c_int.guo_star_sect().unwrap(), c_bool.guo_star_sect().unwrap());
    }
}
