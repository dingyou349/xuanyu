//! 本命与关系盘（astrology / india / synastry / composite）
//!
//! 负责 kind：astrology, india, synastry, composite
//! 每个 kind 的验收：`cargo test --offline <kind>_golden`（金标 = rust/server-rs/tests/goldens/<kind>.json.gz）
//! 实现完成后把 `has_legacy` 之外的接线交给 Lead（本文件不动 mod.rs 的 dispatch）。
//!
//! ## 阶段状态（2026-10-19 21:45）
//!
//! 金标 `result.chart` 是旧 Python `astrostudy/perchart.py:2091 PerChart.getChartObj()` 的
//! 26 键序列化，由共享 crate `rust/kinperchart` 统一移植（Lead 已裁决，本文件不重复移植）。
//! 本文件的实现分层：
//! - **params 回显**：`/chart` 用 [`western_params`]（direction 串 + PD 元数据 + gps）；关系盘用
//!   [`relative_params`]（去掉 `/chart` 专有的 termsVariant/pdDirect/… 四键，composite 才有 gps）。
//! - **非 chart 段**：全部走 `kinperchart::PerChart` 的 getter（`perchart_sections` /
//!   `relative_result`），不再直接用 `compute_western_chart` 的 Windows 形状段。
//! - **关系盘装配**：[`synastry`] / [`composite`] 逐条移植 `modern/chartsynastry.py` /
//!   `chartcomposite.py`（对象级 relocate + reinit、orgAngles、短弧中点、整宫重排）。
//! - **`chart` 键**：`kinperchart::chart_obj()`（Phase-2）落地前**不输出**（宁可缺键，
//!   也不放占位/折算数据冒充）。
//! - 每个 kind 两条测试：`<kind>_golden`（官方 assert_kind，`#[ignore]` 至 chart 键就绪）+
//!   `<kind>_golden_non_chart`（除 chart 外逐字段一致；当前受限于 `surround`/`guo_star_sect`
//!   Phase-3/4 与角度序列化两处小项，见各测试的 `#[ignore]` 说明）。
//! - `india` 金标已于 2026-10-19 重录（清 Spring `ParamHashCacheHelper` 跨日缓存；commit 0099eb5），
//!   today 依赖段（gochara/transitDate）由 [`crate::kinds::c_python_core::india::india_at`] 注入金标 `generatedAt` 的
//!   +08 公历日。
use super::{calculate_engine_error as engine_err, ContractError};
use serde_json::{json, Map, Value};

// ────────────────────────── params 回显口径 ──────────────────────────

/// 旧核心回显的 `params.birth` 是 `YYYY-MM-DD HH:mm:ss`（年份可为负）；
/// 本地引擎内部用的是 `YYYY/MM/DD HH:mm:ss`（astrostudy 内部日期文本），此处只做分隔符归一。
pub(crate) fn core_birth(text: &str) -> String {
    let (date, time) = text.split_once(' ').map(|(date, time)| (date, Some(time))).unwrap_or((text, None));
    let date = date.replace('/', "-");
    let parts = date.rsplitn(3, '-').collect::<Vec<_>>();
    let date = match parts.as_slice() {
        [day, month, year] => match (year.parse::<i32>(), month.parse::<u32>(), day.parse::<u32>()) {
            (Ok(year), Ok(month), Ok(day)) => format!("{year:02}-{month:02}-{day:02}"),
            _ => date,
        },
        _ => date,
    };
    match time { Some(time) => format!("{date} {time}"), None => date }
}

/// 旧 `helper.getChartObj` 的 params 回显里，lat/lon 保留 Spring `ModuleArguments.direction`
/// 的 `39n54` / `116e24` 形态（入参原样），不是浮点。
pub(crate) fn direction_text(args: &Value, key: &str) -> Value {
    args.get(key).cloned().unwrap_or(Value::Null)
}

/// 西盘 `params` 的公共回显 + PD(主限向运) 元数据默认值。
///
/// provenance：
/// - `birth/ad/lat/lon/hsys/zone/tradition/zodiacal/doubingSu28` 由本地引擎
///   `astro_engine::compute_western_chart` 计算并回显（同 Python `helper.getChartObj`）；
/// - `siderealAyanamsa` 是**请求回显**而非引擎默认：`perchart.py:1102-1112` 先从
///   `data.get('siderealAyanamsa') or data.get('ayanamsa')` 取，缺失即 `''`；
///   恒星盘计算内部会回落到 Lahiri，但 `params` 回显仍是 `''`（金标 b01-sid 实测），
///   故不能直接抄本地引擎补的 "lahiri"；
/// - `termsVariant/showPdBounds/pdtype/pdMethod/pdTimeKey/pdDirect/pdConverse/pdAntiscia/pdTerms/
///   pdSyncRev` 来自 `perchart.py` 主限向运段及 Java `PdWire.REV`；各参数
///   请求携带时按请求值回显，而 `pdSyncRev` 恒为当前计算版本。
pub(crate) fn western_params(raw: &Value, args: &Value, with_gps: bool) -> Value {
    let mut out = Map::new();
    let src = raw.as_object().cloned().unwrap_or_default();
    // Java/Python echo the supplied date width, while calculated dates use
    // their own %02d formatting. Keep -0300 distinct from -300 here.
    let birth = match (
        args.get("date").and_then(Value::as_str),
        args.get("time").and_then(Value::as_str),
    ) {
        (Some(date), Some(time)) => {
            let era = if src.get("ad").and_then(Value::as_i64).unwrap_or(1) != 1
                && !date.starts_with('-')
            {
                "-"
            } else {
                ""
            };
            format!("{era}{} {time}", date.replace('/', "-"))
        }
        _ => src.get("birth").and_then(Value::as_str).map(core_birth).unwrap_or_default(),
    };
    out.insert("birth".into(), Value::String(birth));
    out.insert("ad".into(), src.get("ad").cloned().unwrap_or(Value::from(1)));
    out.insert("lat".into(), direction_text(args, "lat"));
    out.insert("lon".into(), direction_text(args, "lon"));
    for key in ["hsys", "zone", "tradition", "zodiacal", "doubingSu28"] {
        out.insert(key.into(), src.get(key).cloned().unwrap_or(Value::Null));
    }
    let ayanamsa = args
        .get("siderealAyanamsa")
        .or_else(|| args.get("ayanamsa"))
        .and_then(Value::as_str)
        .unwrap_or("");
    out.insert("siderealAyanamsa".into(), Value::String(ayanamsa.to_string()));
    // 主限向运（PD）参数默认值：请求显式携带时以请求为准。
    let pd_defaults = [
        ("termsVariant", Value::from(0)),
        ("showPdBounds", Value::from(1)),
        ("pdtype", Value::from(0)),
        ("pdMethod", Value::String("core_alchabitius".into())),
        ("pdTimeKey", Value::String("Ptolemy".into())),
        ("pdDirect", Value::from(1)),
        ("pdConverse", Value::from(1)),
        ("pdAntiscia", Value::from(0)),
        ("pdTerms", Value::from(0)),
    ];
    for (key, default) in pd_defaults {
        out.insert(
            key.into(),
            args.get(key)
                .or_else(|| src.get(key))
                .cloned()
                .unwrap_or(default),
        );
    }
    // helper.getChartObj and ChartController both set the running revision,
    // never the caller's possibly stale revision.
    out.insert("pdSyncRev".into(), Value::String("pd_method_sync_v28".into()));
    // ── 古典口径键「条件回显」（Python `helper.py:244-261`）：请求带了才回显。
    // 为什么必须做：这 46 个键是请求级口径开关，Python 侧 `data.get(_vk) is not None` 才写回
    // `params`；缺省时一个都不补。若我们平铺补默认值，默认响应会凭空多键（字节不等）；
    // 若我们完全不回显，请求带了这些键的用例就少键（pc 金标 conditional-mean|off 12 例、
    // all-39-backend-registry-choices 32 例正是这类）。
    // 注：`siderealAyanamsa` 不在本表 —— 它上面已无条件回显（金标恒有该键），
    // 若在这里再"条件回显"一次，`src` 里的引擎值（如 "lahiri"）会覆盖掉正确值，
    // kind 级 b01-sid/b08-h2-sid 的 `params.siderealAyanamsa` 就会从 "" 变 "lahiri"。
    const CONDITIONAL_ECHO: [&str; 46] = [
        "termsVariant",
        "leoBoundFirst",
        "geminiBoundEmended",
        "triplicity",
        "lotReversal",
        "westNodeType",
        "sectBuffer",
        "houseCuspAdvance",
        "cazimiOrb",
        "combustOrb",
        "underBeamsOrb",
        "vocMode",
        "vocIncludeOuter",
        "starOrb",
        "starOrbMode",
        "antisciaOrb",
        "viaCombustaVariant",
        "lotsDocReverse",
        "nodeExaltation",
        "combustOwnChariotExempt",
        "westLilithType",
        "topocentricMoon",
        "stationMarking",
        "hermeticLotsReversal",
        "erosConstruction",
        "lotFortuneVariant",
        "lotFatherCombustAlt",
        "lotProjection",
        "dignityDebilities",
        "almutenTripMode",
        "planetaryHourMethod",
        "sunriseMode",
        "orbSystem",
        "luminaryOrbBonus",
        "aspectIncludeCusps",
        "aspectIncludeLots",
        "aspectIncludeMidpoints",
        "solarReturnVariant",
        "returnLatitudeMode",
        "vulcanCalc",
        "customTermsDay",
        "customTermsNight",
        "userAyanT0",
        "userAyanDeg",
        "orbs",
        "orbScale",
    ];
    for key in CONDITIONAL_ECHO {
        if let Some(value) = args
            .get(key)
            .or_else(|| src.get(key))
            .filter(|value| !value.is_null())
        {
            out.insert(key.to_string(), value.clone());
        }
    }
    // 下面 8 个键是 Java `ChartController` 侧（不是 Python `getChartObj`）补进 `params` 的
    // 主限投影/世俗框架参数；金标 `conditional-mean-*` / `conditional-off-*` 共 12 例都带齐，
    // 且同样只在请求带值时才回显。
    const JAVA_CONDITIONAL_ECHO: [&str; 8] = [
        "pdProjection",
        "pdFrame",
        "pdParallel",
        "pdRaptParallel",
        "pdFramework",
        "pdTimeKeyCustom",
        "pdSignificators",
        "pdPromissorTypes",
    ];
    for key in JAVA_CONDITIONAL_ECHO {
        if let Some(value) = args
            .get(key)
            .or_else(|| src.get(key))
            .filter(|value| !value.is_null())
        {
            out.insert(key.to_string(), value.clone());
        }
    }
    // Java `ChartController.java:80-83`：请求带 `guolaoLifeMode` 才回显，且**总是**连带回显
    // `_guolaoLifeRev`（`GUOLAO_LIFE_REV` 常量，不是请求值 —— 请求里没有这个键）。
    if let Some(mode) = args
        .get("guolaoLifeMode")
        .or_else(|| src.get("guolaoLifeMode"))
        .filter(|value| !value.is_null())
    {
        out.insert("guolaoLifeMode".into(), mode.clone());
        out.insert("_guolaoLifeRev".into(), json!(GUOLAO_LIFE_REV));
    }
    if with_gps {
        // `gpsLat/gpsLon`：Java `ChartController.java:181-187 setupGps()` 从 `TransData` 读
        // （即**请求回显**），不是引擎算的。旧链路里这两个键先从 `keyparams` 剔除（:62-63）
        // 只进缓存键，算完再用请求值覆盖回 `params`。故此处取请求值，缺失才是 null。
        for key in ["gpsLat", "gpsLon"] {
            out.insert(
                key.into(),
                args.get(key)
                    .or_else(|| src.get(key))
                    .cloned()
                    .unwrap_or(Value::Null),
            );
        }
    }
    Value::Object(out)
}

// ────────────────────────── 旧 Java 侧派生段（/chart 专有） ──────────────────────────

/// 旧 Java `spacex.astrostudy.helper.predict.PlanetSignPredictHelper` 的内嵌数据
/// `src/main/resources/spacex/astropredict/planetsign.json`（16 天体 × 12 星座 + `Common`）。
/// 原文件 sha256：`F000033045AA8134A08FE212FC87AFFFB1C4A9DB65812FD10150FC96B72CF516`。
/// 数据整文件随包（未改一字）；代码逻辑逐行对应 Java helper：
/// 遍历 `chart.objects`，命中 table[id][sign] 才输出，`Common` 非空时追加为第二行。
const PLANET_SIGN_JSON: &str = include_str!("data/planetsign.json");

pub(crate) fn planet_sign_predict(chart_objects: &[Value]) -> Result<Value, ContractError> {
    static TABLE: std::sync::OnceLock<Value> = std::sync::OnceLock::new();
    let table = TABLE.get_or_init(|| {
        serde_json::from_str(PLANET_SIGN_JSON).expect("planetsign.json 是随包固定数据")
    });
    let mut out = Map::new();
    for object in chart_objects {
        let (Some(id), Some(sign)) = (
            object.get("id").and_then(Value::as_str),
            object.get("sign").and_then(Value::as_str),
        ) else {
            continue;
        };
        let Some(row) = table.get(id).and_then(Value::as_object) else {
            continue;
        };
        let desc = row.get(sign).and_then(Value::as_str).unwrap_or_default();
        if desc.is_empty() {
            continue;
        }
        let mut lines = vec![Value::String(desc.to_string())];
        let common = row.get("Common").and_then(Value::as_str).unwrap_or_default();
        if !common.is_empty() {
            lines.push(Value::String(common.to_string()));
        }
        out.insert(id.to_string(), Value::Array(lines));
    }
    Ok(Value::Object(out))
}

/// Java `/chart` 的默认 `predictives` 返回法达；主限按下方既有条件分支追加。
///
/// 法达实现复用 `xuanyu_western::western_time_lords`。129 年系统仍由该模块
/// 独立提供；25 例实录的默认 `/chart` 响应不包含 `yearsystem129`。
pub(crate) fn western_predictives(computed: &Value, args: &Value) -> Result<Value, ContractError> {
    let chart = computed.get("chart").cloned().unwrap_or(Value::Null);
    let jd = chart
        .pointer("/date/jd")
        .and_then(Value::as_f64)
        .ok_or_else(|| ContractError::Engine("本命盘缺少 Julian day（旧核心 predictives 需要）".into()))?;
    let diurnal = computed
        .get("isDiurnal")
        .and_then(Value::as_bool)
        .or_else(|| chart.get("isDiurnal").and_then(Value::as_bool))
        .ok_or_else(|| ContractError::Engine("本命盘缺少昼夜判断（旧核心 predictives 需要）".into()))?;
    let zone = args
        .get("zone")
        .and_then(Value::as_str)
        .ok_or(ContractError::InvalidInput)?;
    let params = serde_json::json!({ "jd": jd, "zone": zone, "diurnal": diurnal });
    let firdaria = xuanyu_western::western_time_lords::compute_western_time_lord("firdaria", &params)
        .map_err(engine_err)?;
    let mut out = Map::new();
    out.insert("firdaria".into(), firdaria);
    // Java `ChartController.java:371-390 syncPredictiveMetaAndRows`：`predictive` 与
    // `includePrimaryDirection` 都为真、且 Python 侧已给的 `primaryDirection` 为空时，
    // 再打一次主限向运（`AstroHelper.getPrimaryDirection(args)` → Python `/predict/pd`），
    // 把 `pd` 数组塞进 `predictives.primaryDirection`，位于 firdaria 之后。
    let flag = |key: &str| -> bool {
        args.get(key)
            .map(|value| match value {
                Value::Bool(flag) => *flag,
                Value::Number(number) => number.as_i64().unwrap_or(0) != 0,
                Value::String(text) => matches!(text.as_str(), "1" | "true"),
                _ => false,
            })
            .unwrap_or(false)
    };
    if flag("predictive") && flag("includePrimaryDirection") {
        let pd = xuanyu_western::astro_primary_direction_original::compute(args).map_err(engine_err)?;
        if let Some(rows) = pd.get("pdlist") {
            out.insert("primaryDirection".into(), rows.clone());
        }
    }
    Ok(Value::Object(out))
}

/// `PerChart` getter 的取用策略（forward-compatible，Phase-1/Phase-2 自动切换）：
///
/// 金标的 8 个非 chart 段全部来自 Python `PerChart` 的 getter；`rust/kinperchart` 的
/// Phase-1 把这些 getter 直传 `compute_western_chart` 输出（值可用但形状是 Windows 口径），
/// Phase-2 才会逐字移植。为避免二次返工，本模块**优先**取 `kinperchart::PerChart` 的 getter：
/// - `aspects()` 只有在返回 **对象**（Python `{body:{Applicative/Separative}}` dict）时才采用；
///   返回数组（Windows 口径）时回退到 `compute_western_chart` 的整段（Phase-1 遗留；
///   2026-10-23 实测 `kinperchart` 已返回对象口径，`astrology_golden_non_chart` 全绿）；
/// - `receptions/mutuals/decl_parallel/lots`：getter 返回 `Ok` 即采用（Phase-1 与 fallback 同值，
///   Phase-2 自动升级为 PerChart 口径）；
/// - `surround/guo_star_sect`：Phase-1 仍 `Err`，回退本地段；Phase-4 后自动采用。
pub(crate) fn perchart_sections(
    pc: &kinperchart::PerChart,
    computed: &Value,
) -> Result<Map<String, Value>, ContractError> {
    let mut out = Map::new();
    let pick = |section: &str, getter: Result<Value, String>| -> Option<Value> {
        getter.ok().or_else(|| computed.get(section).cloned())
    };
    let aspects_python_shape = matches!(pc.aspects(), Ok(Value::Object(_)));
    let aspects = if aspects_python_shape {
        serde_json::json!({
            "normalAsp": pc.aspects().map_err(engine_err)?,
            "immediateAsp": pc.immediate_aspects().map_err(engine_err)?,
            "signAsp": pc.sign_aspects().map_err(engine_err)?,
        })
    } else {
        computed.get("aspects").cloned().unwrap_or(Value::Null)
    };
    out.insert("aspects".into(), aspects);
    for (key, getter) in [
        ("receptions", pc.receptions()),
        ("mutuals", pc.mutuals()),
        ("declParallel", pc.decl_parallel()),
        ("lots", pc.pars()),
        ("surround", pc.surround()),
        ("guoStarSect", pc.guo_star_sect()),
    ] {
        if let Some(value) = pick(key, getter) {
            out.insert(key.into(), value);
        }
    }
    Ok(out)
}

/// 轴点换位后同步 `chart.objects` 里 4 个轴对象的 lon/sign/signlon（其余字段保持 reinit 快照）。
pub(crate) fn patch_angle_objects(chart: &mut Value, pc: &kinperchart::PerChart) {
    let Some(objects) = chart.get_mut("objects").and_then(Value::as_array_mut) else {
        return;
    };
    let source = pc.chart()["chart"]["objects"].as_array().cloned().unwrap_or_default();
    for id in ANGLE_IDS {
        let Some(angle) = source.iter().find(|obj| obj["id"].as_str() == Some(id)) else {
            continue;
        };
        let Some(target) = objects.iter_mut().find(|obj| obj["id"].as_str() == Some(id)) else {
            continue;
        };
        for key in ["lon", "sign", "signlon"] {
            target[key] = angle[key].clone();
        }
    }
    // Python getChartObj 在换轴之后才 `objs.sort(key=takeLon)`（稳定排序）。
    objects.sort_by(|a, b| {
        a["lon"]
            .as_f64()
            .unwrap_or(0.0)
            .total_cmp(&b["lon"].as_f64().unwrap_or(0.0))
    });
}

/// Python `setupSpecial`（`perchart.py:1364-1369`）：`isViaCombust`/`isViaRepression`
/// 只在命中时置键、永不撤销 ⇒ 构造期快照与 reinit 期快照取并集。
pub(crate) fn apply_via_combusta(chart: &mut Value, initial_lons: &[(String, f64)], params: &Value) {
    let variant = params
        .get("viaCombustaVariant")
        .and_then(Value::as_str)
        .unwrap_or("standard");
    let (lo, hi) = match variant {
        "narrow" => (208.0, 217.0),
        "scorpioFull" => (195.0, 240.0),
        "bothFull" => (180.0, 240.0),
        _ => (195.0, 225.0),
    };
    let Some(objects) = chart.get_mut("objects").and_then(Value::as_array_mut) else {
        return;
    };
    // `Python setupSpecial` 只对 `objs`(=objlists 24) 与 4 角点执行；中点不在其列。
    const MIDDLE_POINTS: [&str; 3] = ["MoonSun", "SaturnMars", "JupiterVenus"];
    for obj in objects.iter_mut() {
        let Some(id) = obj["id"].as_str().map(str::to_string) else { continue };
        if MIDDLE_POINTS.contains(&id.as_str()) {
            continue;
        }
        // 角点：Python 构造期与 reinit 期都用**未换位**的角度（synastry 换轴在 reinit 之后），
        // 故角点只查构造期 lon，不查换轴后的值。
        let is_angle = ["Asc", "MC", "Desc", "IC"].contains(&id.as_str());
        let current = if is_angle { None } else { obj["lon"].as_f64() };
        let initial = initial_lons
            .iter()
            .find(|(other, _)| *other == id)
            .map(|(_, lon)| *lon);
        let hit_range = |lon: Option<f64>| lon.is_some_and(|lon| lo <= lon.rem_euclid(360.0) && lon.rem_euclid(360.0) < hi);
        if hit_range(initial) || hit_range(current) {
            obj["isViaCombust"] = Value::Bool(true);
        }
        let hit_repression = |lon: Option<f64>| lon.is_some_and(|lon| 178.0 <= lon.rem_euclid(360.0) && lon.rem_euclid(360.0) < 186.0);
        if hit_repression(initial) || hit_repression(current) {
            obj["isViaRepression"] = Value::Bool(true);
        }
    }
}

/// 换轴后用最终盘重算 `stars/fixedStars/fixedStarSu28/su28Adjust`（Python `getChartObj` 现算）。
pub(crate) fn refresh_fixed_star_keys(
    chart: &mut Value,
    pc: &kinperchart::PerChart,
) -> Result<(), ContractError> {
    let (stars, fixed_stars, su28) =
        kinperchart::fixed_stars::build(pc).map_err(engine_err)?;
    if let Some(map) = chart.as_object_mut() {
        map.insert("stars".into(), stars);
        map.insert("fixedStars".into(), fixed_stars);
        map.insert("fixedStarSu28".into(), su28.clone());
        map.insert("su28Adjust".into(), su28);
    }
    Ok(())
}

// ── LifeMasterDeg74（Java `BaZi.java:410 genLifeMasterDeg`，默认分支）──

/// `spacex.astrostudy.constants.ganjizi.json::signzi`：地支 → 西方星座名。
const SIGN_ZI: [(&str, &str); 12] = [
    ("子", "Aquarius"), ("丑", "Capricorn"), ("寅", "Sagittarius"), ("卯", "Scorpio"),
    ("辰", "Libra"), ("巳", "Virgo"), ("午", "Leo"), ("未", "Cancer"),
    ("申", "Gemini"), ("酉", "Taurus"), ("戌", "Aries"), ("亥", "Pisces"),
];
/// `ganjizi.json::signList`。
const SIGN_LIST: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio",
    "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];
/// `ganjizi.json::su27`（娄起，27 宿）。
const SU27: [&str; 27] = [
    "娄", "胃", "昴", "毕", "觜", "参", "井", "鬼", "柳", "星", "张", "翼", "轸", "角",
    "亢", "氐", "房", "心", "尾", "箕", "斗", "女", "虚", "危", "室", "壁", "奎",
];

fn sign_deg_of(sign: &str) -> Option<i64> {
    SIGN_LIST.iter().position(|name| *name == sign).map(|idx| idx as i64 * 30)
}

/// Java `ChartController.java:36` 的 `GUOLAO_LIFE_REV`（版本字符串，不是请求值）。
pub(crate) const GUOLAO_LIFE_REV: &str = "life_cotrans_v5_gumao_custom";

/// 十二地支（`BaZi.java:423` 用 `"子丑寅卯辰巳午未申酉戌亥".contains(mode) && length==1` 判自定命宫）。
const EARTH_BRANCHES: [&str; 12] = [
    "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
];

fn is_earth_branch(mode: &str) -> bool {
    EARTH_BRANCHES.contains(&mode)
}

/// Java `BaZi.java:724-753 fillLifeMasterSu`：
/// - `su28` = `chart.fixedStarSu28` 里**最后一个 `ra <= suDegree`** 的 `name`，全越界则回绕到末宿；
/// - `su` = `int(lon / 13.3333333)`，clamp 到 `Su27` 长度。
///
/// ⚠️ 两个参数不是一回事：`su28` 按**赤经**查（`BaZi.java:731-741`），`su` 按**黄经**查（`:745`）。
fn fill_life_master_su(chart: &Value, master: &mut Map<String, Value>, lon: f64, su_degree: f64) {
    if let Some(stars) = chart["fixedStarSu28"].as_array() {
        if let Some(star) = stars
            .iter()
            .take_while(|star| star["ra"].as_f64().unwrap_or(0.0) <= su_degree)
            .last()
            .or_else(|| stars.last())
        {
            master.insert("su28".into(), star["name"].clone());
        }
    }
    let mut su27idx = (lon / 13.3333333).trunc() as i64;
    if su27idx < 0 {
        su27idx = 0;
    } else if su27idx >= SU27.len() as i64 {
        su27idx = SU27.len() as i64 - 1;
    }
    master.insert("su".into(), json!(SU27[su27idx as usize]));
}

/// Java `BaZi.java:755-765 insertLifeMaster`：黄经升序位插入，**等经度时排在已有元素之后**。
///
/// 金标证据：`LifeMasterDeg74.lon` 恒等于 `Asc.lon`（`BaZi.java:614-639` 直接 `putAll(asc)`），
/// 用 `>` 而非 `>=` 比较时命中「扫到 Asc 后继续前进一位」，落位 = Asc 之后一格。
fn insert_life_master(objects: &mut Vec<Value>, master: Value, lon: f64) {
    let position = objects
        .iter()
        .position(|obj| obj["lon"].as_f64().unwrap_or(0.0) > lon)
        .unwrap_or(objects.len());
    objects.insert(position, master);
}

/// Java `BaZi.java:614-639 genAscLifeMasterDeg`（`guolaoLifeMode="asc"`，旧口又称「上升安命」）。
///
/// 与默认分支的**根本区别**：这里不做任何天文推算，直接 `master.putAll(asc)` 复制上升点，
/// 只覆盖 `id` / `type` / `lon` / `signlon` / `house` 五项，再用 `master.ra`（= `asc.ra`）查宿度。
///
/// 金标锚点（`pc-operations.json.gz` 的 `actual-factory-default`）：
/// `Asc` 与 `LifeMasterDeg74` 的 17 个键值**逐字段相同**（含 `lat 16.41529340702211`、
/// `ra 19.717721932009916`、`mansion.cn 腹星`、`su 胃`、`su28 奎`），只差 `id` 与 `type`。
/// 返回 `false` 表示「chart 里没有 Asc」，交由调用方回退默认分支（与 Java `return false` 同义）。
fn gen_asc_life_master_deg(chart: &mut Value) -> bool {
    let Some(objects) = chart["objects"].as_array().cloned() else {
        return false;
    };
    let Some(asc) = objects
        .iter()
        .find(|obj| obj["id"].as_str() == Some("Asc"))
        .cloned()
    else {
        return false;
    };
    let lon = asc["lon"].as_f64().unwrap_or(0.0).rem_euclid(360.0);
    let ra = asc["ra"].as_f64().unwrap_or(lon);
    let mut master = asc;
    let Some(map) = master.as_object_mut() else {
        return false;
    };
    map.insert("lon".into(), json!(lon));
    map.insert("signlon".into(), json!(lon.rem_euclid(30.0)));
    map.insert("id".into(), json!("LifeMasterDeg74"));
    map.insert("type".into(), json!("GenericCN"));
    if map.get("house").map(Value::is_null).unwrap_or(true) {
        let house = find_house_for_lon(chart, lon);
        map.insert("house".into(), json!(house));
    }
    fill_life_master_su(chart, map, lon, ra);
    let Some(list) = chart["objects"].as_array_mut() else {
        return false;
    };
    insert_life_master(list, master, lon);
    true
}

/// Java `BaZi.findHouseForLon`（`BaZi.java:706-722`）。
fn find_house_for_lon(chart: &Value, lon: f64) -> String {
    let Some(houses) = chart["houses"].as_array() else {
        return "House1".to_string();
    };
    for house in houses {
        let Some(id) = house["id"].as_str() else { continue };
        let house_lon = house["lon"].as_f64().unwrap_or(0.0).rem_euclid(360.0);
        let size = house["size"].as_f64().unwrap_or(30.0);
        let next_lon = (house_lon + size).rem_euclid(360.0);
        let in_house = if house_lon <= next_lon {
            lon >= house_lon && lon < next_lon
        } else {
            lon >= house_lon || lon < next_lon
        };
        if in_house {
            return id.to_string();
        }
    }
    "House1".to_string()
}

/// Java `OnlyFourColumns.getNongli()` 的**快照投影**：`bazi` 与 `direct.direction[*]` 里的
/// GanZi/Cell 对象是「神煞与卦字段尚未回填」的状态（金标 19 例实测）。
///
/// 只对 **GanZi/Cell 形状**的对象动手，避免误伤 `guolaoGods.ziGods.*`（那里的
/// `goodGods/badGods/neutralGods/taisuiGods` 是**真实数据**，必须保留）：
/// - Cell（含 `cell` + `relative`）：`goodGods/badGods/neutralGods/taisuiGods` → `[]`、`gua` → null；
/// - GanZi（含 `stem` 与 `branch` 对象）：柱级 `goodGods/badGods/neutralGods` → `[]`、
///   `gua64/huGuaUp/huGuaDown/huGua/tongGua` → null、`starCharger` → null、删 `naYin` 键
///   （金标柱级只有小写 `naying`）；
/// - 其余节点递归（`direction[*].mainDirect/subDirect[j]`、`stemInBranch` 等一视同仁）。
pub(crate) fn project_java_four_columns(value: &Value) -> Value {
    fn is_cell(map: &Map<String, Value>) -> bool {
        map.contains_key("cell") && map.contains_key("relative")
    }
    fn is_ganzi(map: &Map<String, Value>) -> bool {
        map.get("stem").map(Value::is_object).unwrap_or(false)
            && map.get("branch").map(Value::is_object).unwrap_or(false)
    }
    fn walk(value: &mut Value) {
        match value {
            Value::Array(items) => {
                for item in items.iter_mut() {
                    walk(item);
                }
            }
            Value::Object(map) => {
                if is_cell(map) {
                    for key in ["goodGods", "badGods", "neutralGods", "taisuiGods"] {
                        if map.contains_key(key) {
                            map.insert(key.into(), json!([]));
                        }
                    }
                    if map.contains_key("gua") {
                        map.insert("gua".into(), Value::Null);
                    }
                } else if is_ganzi(map) {
                    for key in ["goodGods", "badGods", "neutralGods"] {
                        if map.contains_key(key) {
                            map.insert(key.into(), json!([]));
                        }
                    }
                    for key in ["gua64", "huGuaUp", "huGuaDown", "huGua", "tongGua"] {
                        if map.contains_key(key) {
                            map.insert(key.into(), Value::Null);
                        }
                    }
                    if map.contains_key("starCharger") {
                        map.insert("starCharger".into(), Value::Null);
                    }
                    map.remove("naYin");
                }
                for child in map.values_mut() {
                    walk(child);
                }
            }
            _ => {}
        }
    }
    let mut out = value.clone();
    walk(&mut out);
    out
}

/// Java `FateDirect` 快照投影：`gong12God`（十干宫神煞数组，长度不变但元素全 null）与
/// `gong12GodDirect`（null）在 `OnlyFourColumns.getNongli()` 取快照时尚未回填。
///
/// 依据：金标 `astrology` 19 例 `chart.nongli.direct.direction[*].gong12God` 全 `null`、
/// `gong12GodDirect` 恒 `null`，而同一层 `mainDirect/subDirect` 的甘支/纳音与本地
/// `astrostudycn::bazi` 逐字段相等 ⇒ 只是「神煞未回填」这一 Java 时序缺陷，保真复刻。
pub(crate) fn project_java_direction(value: &Value) -> Value {
    let projected = project_java_four_columns(value);
    let mut out = projected;
    if let Some(items) = out.as_array_mut() {
        for item in items.iter_mut() {
            let Some(map) = item.as_object_mut() else { continue };
            if let Some(Value::Array(gods)) = map.get_mut("gong12God") {
                for god in gods.iter_mut() {
                    *god = Value::Null;
                }
            }
            if map.contains_key("gong12GodDirect") {
                map.insert("gong12GodDirect".into(), Value::Null);
            }
        }
    }
    out
}

/// Parse a source-compatible local clock or full civil timestamp. A missing or
/// invalid value is an error rather than an invented midnight.
fn life_clock_hours(value: &Value) -> Option<f64> {
    let text = value.as_str()?.trim();
    let clock = text.rsplit_once(' ').map(|(_, clock)| clock).unwrap_or(text);
    let parts: Vec<&str> = clock.split(':').collect();
    if !(2..=3).contains(&parts.len()) { return None; }
    let hour: u32 = parts[0].parse().ok()?;
    let minute: u32 = parts[1].parse().ok()?;
    let second: u32 = if parts.len() == 3 { parts[2].parse().ok()? } else { 0 };
    if hour > 23 || minute > 59 || second > 59 { return None; }
    Some(hour as f64 + minute as f64 / 60.0 + second as f64 / 3600.0)
}

/// v3.13.2 `BaZi.java` custom-palace / sunrise / fixed-mao calculation.
/// Keep the chosen display coordinate as the source of the zodiac sign and
/// project the result into the other system with the same Swiss obliquity.
fn gen_selected_life_master(chart: &mut Value, core: &Value, args: &Value, mode: &str) -> Result<(), ContractError> {
    let fail = |message: &str| ContractError::Engine(format!("guolaoLifeMode={mode}: {message}"));
    let sun = chart["objects"].as_array()
        .and_then(|objects| objects.iter().find(|object| object["id"] == "Sun"))
        .and_then(Value::as_object).cloned().ok_or_else(|| fail("缺少太阳位置"))?;
    let ecliptic = chart["displayCoord"].as_str() == Some("ecliptic");
    let sun_lon = sun.get("lon").and_then(Value::as_f64).filter(|x| x.is_finite())
        .ok_or_else(|| fail("缺少太阳黄经"))?;
    let base = if ecliptic { sun_lon } else {
        sun.get("ra").and_then(Value::as_f64).filter(|x| x.is_finite()).unwrap_or(sun_lon)
    };
    let index = if is_earth_branch(mode) {
        let sign = SIGN_ZI.iter().find(|(branch, _)| *branch == mode)
            .map(|(_, sign)| *sign).ok_or_else(|| fail("未知命宫"))?;
        (sign_deg_of(sign).ok_or_else(|| fail("未知命宫星座"))? / 30) as usize
    } else {
        let rise = if mode == "gumao" { 6.0 } else {
            life_clock_hours(&chart["sunRiseTime"]).ok_or_else(|| fail("缺少有效日出时间"))?
        };
        let is_one = |v: &Value| v.as_i64() == Some(1) || v.as_bool() == Some(true) || v.as_str() == Some("1");
        let raw = kinperchart::su28_mode(args) == 4
            || args.get("guolaoZhengSidereal").is_some_and(is_one);
        let field = if raw { "clockTime" } else { "basisTime" };
        let birth = life_clock_hours(&core["calendar"][field]).ok_or_else(|| fail("缺少有效出生时间"))?;
        (base - (rise - birth) * 15.0).rem_euclid(360.0).div_euclid(30.0) as usize
    };
    let pos = (index as f64 * 30.0 + base.rem_euclid(30.0)).rem_euclid(360.0);
    let projected = life_master_cotrans(pos, 0.0, if ecliptic { -1 } else { 1 })?
        [0].rem_euclid(360.0);
    let (lon, ra) = if ecliptic { (pos, projected) } else { (projected, pos) };
    let mut master = sun;
    master.insert("id".into(), json!("LifeMasterDeg74"));
    master.insert("type".into(), json!("GenericCN"));
    master.insert("lon".into(), json!(lon));
    master.insert("ra".into(), json!(ra));
    master.insert("sign".into(), json!(SIGN_LIST[index]));
    master.insert("signlon".into(), json!(lon % 30.0));
    master.insert("house".into(), json!(find_house_for_lon(chart, lon)));
    // Java's three-argument overload uses the selected coordinate for both
    // su27 and su28, even when it differs from the projected longitude.
    fill_life_master_su(chart, &mut master, pos, pos);
    let objects = chart["objects"].as_array_mut().ok_or_else(|| fail("缺少星体列表"))?;
    insert_life_master(objects, Value::Object(master), lon);
    Ok(())
}

fn life_master_cotrans(lon: f64, lat: f64, conversion: i32) -> Result<[f64; 2], ContractError> {
    // Java AstroHelper.getCotrans is an uncached HTTP request. The Python
    // handler occupies the next worker but its pure Swiss rotation leaves that
    // worker's loaded ephemeris unmodified.
    let projected = xuanyu_ephe::on_reference_python_worker(|| {
        xuanyu_western::calc_coordinates::cotrans(&json!({"lon": lon, "lat": lat, "type": conversion}))
    }).map_err(engine_err)?;
    let lon = projected["lon"].as_f64().ok_or_else(|| engine_err("Invalid cotrans longitude".into()))?;
    let lat = projected["lat"].as_f64().ok_or_else(|| engine_err("Invalid cotrans latitude".into()))?;
    Ok([lon, lat])
}

/// `BaZi.java:410-438 genLifeMasterDeg` 的分派：按 `guolaoLifeMode` 选命度算法。
///
/// 分支（严格照 `BaZi.java:411-437` 的顺序与短路语义）：
/// - `yumao` / `gumao` 和单字地支：按显示仪制选择太阳基准并计算；
///   缺少必要日出或出生时间时返回错误。
/// - `asc`（`BaZi.java:614 genAscLifeMasterDeg`）→ 已移植，见 [`gen_asc_life_master_deg`]；
/// - `cotrans`（`BaZi.java:433`）与**其它一切取值** → 默认分支（`BaZi.java:522`）：已移植，是下方主逻辑。
///
/// 金标覆盖：`astrology` kind 25 例请求不带 `guolaoLifeMode`（走默认分支）；`pc-operations` 28 例带
/// `guolaoLifeMode="asc"`（走 asc 分支，`life_master_from_asc` 有独立金标常量测试）。
///
/// `nongli` 只需提供四柱时支（`bazi.time.branch.cell`）。
pub(crate) fn inject_life_master_deg(
    chart: &mut Value,
    core: &Value,
    args: &Value,
) -> Result<(), ContractError> {
    match args
        .get("guolaoLifeMode")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
    {
        "asc" => {
            if gen_asc_life_master_deg(chart) {
                return Ok(());
            }
        }
        mode @ ("yumao" | "gumao") => return gen_selected_life_master(chart, core, args, mode),
        mode if is_earth_branch(mode) => return gen_selected_life_master(chart, core, args, mode),
        _ => {}
    }
    let Some(objects) = chart["objects"].as_array().cloned() else {
        return Ok(());
    };
    let Some(sun) = objects.iter().find(|obj| obj["id"].as_str() == Some("Sun")).cloned() else {
        return Ok(());
    };
    let sun_ra = sun["ra"].as_f64().unwrap_or(0.0);
    let sun_decl = sun["decl"].as_f64().unwrap_or(0.0);
    let sun_lon = sun["lon"].as_f64().unwrap_or(0.0);
    // 四柱时支：`compute_java_bazi` 的 `bazi.fourColumns.time.branch.cell`（与 Java FourColumns 同源）。
    let time_branch = core
        .pointer("/bazi/fourColumns/time/branch/cell")
        .and_then(Value::as_str)
        .unwrap_or("");
    let Some(timesig) = SIGN_ZI
        .iter()
        .find(|(zi, _)| *zi == time_branch)
        .map(|(_, sign)| *sign)
    else {
        return Ok(());
    };
    let Some(sign_deg) = sign_deg_of(timesig) else {
        return Ok(());
    };
    let tmsigidx = sign_deg / 30;
    let sunidx = (sun_ra / 30.0).trunc() as i64;
    let idx = (sunidx - tmsigidx - 5 + 24).rem_euclid(12) as usize;
    let zi = SIGN_LIST[idx];
    let Some(deg) = sign_deg_of(zi) else {
        return Ok(());
    };
    let ra = deg as f64 + sun_ra.rem_euclid(30.0);
    // Java `AstroHelper.getCotrans(type=1)`：`obliquity = EQ2ECLI_OBLIQUITY = +23.44`。
    let ecliptic = life_master_cotrans(ra, sun_decl, 1)?;
    let lon = ecliptic[0].rem_euclid(360.0);
    let lat = ecliptic[1];
    let mut eclipsign_idx = (lon / 30.0).trunc() as i64;
    if !(0..12).contains(&eclipsign_idx) {
        eclipsign_idx = eclipsign_idx.rem_euclid(12);
    }
    let sun_house = sun["house"].as_str().unwrap_or("House1");
    // Java `BaZi.java:564`：`int sunhidx = ConvertUtility.getValueAsInt(sunhouse.substring(4, 5)) - 1;`
    // ⚠️ Java `substring(4,5)` 取**下标 4 的单个字符**，而 `"HouseN"` 的下标 4 是 `'e'`
    // （0..4 = H,o,u,s,e）→ `getValueAsInt("e")` 解析失败得 0 ⇒ `sunhidx` **恒为 -1**。
    // 金标 19 例实测吻合：`hidx = (hdelta + 11) % 12 + 1`
    // （b01：Sun=House10、hdelta=-9 → House3；b06：hdelta=0 → House12）。
    let sun_house_chars: Vec<char> = sun_house.chars().collect();
    let sunhidx: i64 = sun_house_chars
        .get(4)
        .and_then(|c| c.to_string().parse::<i64>().ok())
        .unwrap_or(0)
        - 1;
    let hdelta = ((lon - sun_lon) / 30.0).trunc() as i64;
    let hidx = (sunhidx + hdelta + 12).rem_euclid(12) + 1;
    let mut master = sun.clone();
    master["lon"] = json!(lon);
    master["lat"] = json!(lat);
    master["ra"] = json!(ra);
    master["sign"] = json!(SIGN_LIST[eclipsign_idx as usize]);
    master["signlon"] = json!(lon.rem_euclid(30.0));
    master["id"] = json!("LifeMasterDeg74");
    master["type"] = json!("GenericCN");
    master["house"] = json!(format!("House{hidx}"));
    let Some(map) = master.as_object_mut() else {
        return Ok(());
    };
    // 默认分支：`su28` 按 `ra` 查、`su` 按 `lon` 查（`BaZi.java:584` / `:595`）。
    fill_life_master_su(chart, map, lon, ra);
    let Some(list) = chart["objects"].as_array_mut() else {
        return Ok(());
    };
    insert_life_master(list, master, lon);
    Ok(())
}

/// 四轴 id（Python flatlib `chart.angles` 的顺序：`[Asc, MC, Desc, IC]`）。
pub(crate) const ANGLE_IDS: [&str; 4] = ["Asc", "MC", "Desc", "IC"];

/// `webmodernsrv.py` 里透传给 inner/outer 的古典口径键（请求带了才塞；金标请求未带）。
const RELATIVE_CLASSICAL_KEYS: [&str; 45] = [
    "westNodeType", "sectBuffer", "lotReversal", "houseCuspAdvance", "triplicity",
    "cazimiOrb", "combustOrb", "underBeamsOrb", "vocMode", "vocIncludeOuter",
    "starOrb", "starOrbMode", "antisciaOrb", "viaCombustaVariant",
    "combustOwnChariotExempt", "westLilithType", "topocentricMoon",
    "stationMarking", "planetaryHourMethod", "sunriseMode", "vulcanCalc",
    "hermeticLotsReversal", "erosConstruction", "lotFortuneVariant",
    "lotFatherCombustAlt", "lotProjection",
    "siderealAyanamsa", "userAyanT0", "userAyanDeg",
    "termsVariant", "leoBoundFirst", "geminiBoundEmended", "customTermsDay", "customTermsNight",
    "lotsDocReverse", "nodeExaltation", "dignityDebilities", "almutenTripMode", "orbSystem",
    "luminaryOrbBonus", "aspectIncludeCusps", "aspectIncludeLots", "aspectIncludeMidpoints",
    "orbs", "orbScale",
];

fn is_angle_object(object: &Value) -> bool {
    object
        .get("id")
        .and_then(Value::as_str)
        .is_some_and(|id| ANGLE_IDS.contains(&id))
}

/// 关系盘两侧的 PerChart 入参（`webmodernsrv.relative` 的两步）：
/// 1. Java `ModuleArguments.map` 已给出 `inner`（本人）与 `outer`（第二人，`second*` 前缀）；
/// 2. Python `PerChart` 的类默认 `strongRecption=True`（`perchart.py:891`）；`/modern/relative`
///    的 Java 分支**不**像 `/chart` 那样显式覆盖为 false（`ChartController.java:459` 只作用于
///    `/chart`），故这里必须显式补 `true`，否则 mutuals/receptions 会按 false 口径算错；
/// 3. Python 侧再强制 `tradition=false / predictive=false`，并把请求级 `hsys/zodiacal/
///    siderealAyanamsa` 灌进两侧 + 古典口径键按需透传。
pub(crate) fn relative_pair(args: &Value, force_whole_sign: bool) -> (Value, Value) {
    let hsys = if force_whole_sign {
        0
    } else {
        args.get("hsys").and_then(Value::as_i64).unwrap_or(0)
    };
    let zodiacal = args.get("zodiacal").and_then(Value::as_i64).unwrap_or(0);
    let ayanamsa = args
        .get("siderealAyanamsa")
        .and_then(Value::as_str)
        .unwrap_or("");
    let build = |side: Option<&Value>| -> Value {
        let mut map = side
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        map.insert("tradition".into(), serde_json::json!(false));
        map.insert("predictive".into(), serde_json::json!(false));
        map.insert("hsys".into(), serde_json::json!(hsys));
        map.insert("zodiacal".into(), serde_json::json!(zodiacal));
        map.insert("siderealAyanamsa".into(), serde_json::json!(ayanamsa));
        map.entry("strongRecption").or_insert(serde_json::json!(true));
        for key in RELATIVE_CLASSICAL_KEYS {
            if let Some(value) = args.get(key) {
                map.insert(key.to_string(), value.clone());
            }
        }
        Value::Object(map)
    };
    (build(args.get("inner")), build(args.get("outer")))
}

/// Python `helper.getChartObj` 的 `params` 回显（关系盘版）：与 `/chart` 同源，
/// 不追加 Java `syncPredictiveMetaAndRows` 的主限字段；`termsVariant` 仅在请求明确提供时回显。
/// `gpsLat/gpsLon` 仅 composite（`ModernChartController` 只给它补顶层 params）。
fn relative_params(raw: &Value, data: &Value, with_gps: bool) -> Value {
    let mut value = western_params(raw, data, with_gps);
    if let Some(map) = value.as_object_mut() {
        for key in [
            "pdDirect",
            "pdConverse",
            "pdAntiscia",
            "pdTerms",
        ] {
            map.remove(key);
        }
        if data.get("termsVariant").is_none() {
            map.remove("termsVariant");
        }
    }
    value
}

pub(crate) fn object_lons(pc: &kinperchart::PerChart) -> Vec<(String, f64)> {
    pc.objects()
        .iter()
        .filter(|object| !is_angle_object(object))
        .filter_map(|object| {
            Some((
                object.get("id").and_then(Value::as_str)?.to_string(),
                object.get("lon").and_then(Value::as_f64)?,
            ))
        })
        .collect()
}

pub(crate) fn angle_lon(angles: &Value, id: &str) -> Option<f64> {
    angles
        .as_array()?
        .iter()
        .find(|angle| angle.get("id").and_then(Value::as_str) == Some(id))
        .and_then(|angle| angle.get("lon").and_then(Value::as_f64))
}

/// Python `chartcomposite.py` 的短弧中点：`deg=(a+b)/2; if abs(deg-a)>90: deg=(deg+180)%360`。
pub(crate) fn short_arc_midpoint(a: f64, b: f64) -> f64 {
    let mut deg = (a + b) / 2.0;
    if (deg - a).abs() > 90.0 {
        deg = (deg + 180.0) % 360.0;
    }
    deg
}

/// `helper.getChartObj(data, perchart)` 的非 chart 段（关系盘用；chart 键待 kinperchart
/// `chart_obj()` Phase-2）。顺序与金标一致：params → receptions → mutuals → declParallel →
/// aspects → lots → surround → guoStarSect。
pub(crate) fn relative_result(
    pc: &kinperchart::PerChart,
    data: &Value,
    with_gps: bool,
    chart: Value,
) -> Result<Map<String, Value>, ContractError> {
    let mut out = Map::new();
    out.insert(
        "params".into(),
        relative_params(&pc.chart()["params"], data, with_gps),
    );
    for (key, getter) in [
        ("receptions", pc.receptions()),
        ("mutuals", pc.mutuals()),
        ("declParallel", pc.decl_parallel()),
        ("lots", pc.pars()),
        ("surround", pc.surround()),
        ("guoStarSect", pc.guo_star_sect()),
    ] {
        // Phase-3/4 未移植时如实缺键，不做占位。
        let Ok(mut value) = getter else { continue };
        // Python `helper.getChartObj` 的 surround 只有 planets/attacks/houses；
        // `besiegement` 是 `/chart`（webchartsrv.py:330）专有段，关系盘金标里没有。
        if key == "surround" {
            if let Some(map) = value.as_object_mut() {
                map.remove("besiegement");
            }
        }
        out.insert(key.into(), value);
    }
    // 关系盘每侧 `chart` = Python `helper.getChartObj` 的 `perchart.getChartObj()`（26 键；
    // `synastry`/`composite` 无 Java 侧 `nongli`/`LifeMasterDeg74` 追加）。
    out.insert("chart".into(), chart);
    out.insert(
        "aspects".into(),
        serde_json::json!({
            "normalAsp": pc.aspects().map_err(engine_err)?,
            "immediateAsp": pc.immediate_aspects().map_err(engine_err)?,
            "signAsp": pc.sign_aspects().map_err(engine_err)?,
        }),
    );
    Ok(out)
}

/// Require actual birth data before calling PerChart, whose general defaults are
/// useful elsewhere but would fabricate a relationship chart for malformed input.
pub(crate) fn validate_relative_birth(raw: &Value) -> Result<(), ContractError> {
    let Some(map) = raw.as_object() else { return Err(ContractError::InvalidInput) };
    for key in ["date", "time"] {
        if map.get(key).and_then(Value::as_str).is_none_or(|value| value.trim().is_empty()) {
            return Err(ContractError::InvalidInput);
        }
    }
    for key in ["zone", "lat", "lon"] {
        let valid = map.get(key).is_some_and(|value| value.is_number() ||
            value.as_str().is_some_and(|text| !text.trim().is_empty()));
        if !valid { return Err(ContractError::InvalidInput); }
    }
    Ok(())
}

pub(crate) fn validate_relative_pair(args: &Value) -> Result<(), ContractError> {
    for side in ["inner", "outer"] {
        validate_relative_birth(args.get(side).ok_or(ContractError::InvalidInput)?)?;
    }
    Ok(())
}

/// Build one relationship-derived chart from its already calculated time and
/// location, using the same PerChart options and response as getChartObj.
pub fn relative_chart_flat(raw: &Value) -> Result<Value, ContractError> {
    validate_relative_birth(raw)?;
    let mut data = raw.clone();
    let args = data.as_object_mut().unwrap();
    args.insert("tradition".into(), json!(false));
    args.insert("predictive".into(), json!(false));
    args.insert("strongRecption".into(), json!(true));
    args.entry("hsys").or_insert(json!(0));
    args.entry("zodiacal").or_insert(json!(0));
    let pc = kinperchart::PerChart::new(&data).map_err(engine_err)?;
    let mut chart = pc.chart_obj().map_err(engine_err)?;
    apply_via_combusta(&mut chart, pc.initial_lons(), &data);
    Ok(Value::Object(relative_result(&pc, &data, false, chart)?))
}

/// 按 lon 升序排序一个 angles 数组（Python `sort(key=takeLon)`；稳定排序）。
pub(crate) fn angles_sorted_by_lon(mut angles: Value) -> Value {
    if let Some(list) = angles.as_array_mut() {
        list.sort_by(|a, b| {
            a.get("lon")
                .and_then(Value::as_f64)
                .unwrap_or(f64::INFINITY)
                .total_cmp(&b.get("lon").and_then(Value::as_f64).unwrap_or(f64::INFINITY))
        });
    }
    angles
}

#[cfg(test)]
mod tests {
    #[test]
    fn guolao_life_cotrans_preserves_and_advances_python_workers() {
        use xuanyu_ephe::{
            with_reference_ephemeris_request, EphemerisSession, ReferenceEphemerisPolicy,
            ReferenceWorkerPool, SiderealMode, SIDEREAL, SPEED, SWIEPH,
        };
        use serde_json::json;
        use std::{num::NonZeroUsize, sync::Arc};

        // The Windows source observes different Jupiter vectors when these
        // historical Swiss files have overlapping segments in a warm worker.
        const JD: f64 = 1_721_058.2117592592;
        fn position(jd: f64, body: i32) -> [f64; 6] {
            with_reference_ephemeris_request(ReferenceEphemerisPolicy::Fast, || {
                let sidereal = SiderealMode { mode: 255, t0: 2_451_545.0, ayan_t0: 23.857123456789 };
                EphemerisSession::new(Some(sidereal))?.planet(jd, body, SWIEPH | SPEED | SIDEREAL)
            }).unwrap()
        }
        let advance = |workers: usize, mode: &str| {
            let pool = Arc::new(ReferenceWorkerPool::new(NonZeroUsize::new(workers).unwrap()));
            pool.run(|| {
                position(JD + 0.5, 5);
                position(JD - 60.0, 0);
            });
            pool.controller(|| {
                let mut chart = json!({
                    "objects": [{"id": "Sun", "lon": 225.0, "ra": 221.0, "decl": -16.0, "house": "House5"}]
                });
                let core = json!({"bazi": {"fourColumns": {"time": {"branch": {"cell": "子"}}}}});
                super::inject_life_master_deg(&mut chart, &core, &json!({"guolaoLifeMode": mode})).unwrap();
                assert!(chart["objects"].as_array().unwrap().iter().any(|object| object["id"] == "LifeMasterDeg74"));
            });
            pool.run(|| position(JD, 5))
        };
        let warm_jupiter = [163.92970834135951, 1.4864152397824908, 4.883575535720871,
            -0.01547703468785503, 0.00500015519613773, -0.01408239309089312];
        assert_eq!(advance(1, "cotrans"), warm_jupiter, "pure cotrans must preserve its worker");
        assert_eq!(advance(2, "子"), warm_jupiter, "the selected mode must consume the next worker");
    }

    #[test]
    fn guolao_life_v3132_matches_upstream_java_modes() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"), "/test-data/guolao-life-v3132.json"
        ))).unwrap();
        let cases = fixture["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 40);
        for case in cases {
            let id = case["id"].as_str().unwrap();
            let mut chart = case["chart"].clone();
            super::inject_life_master_deg(&mut chart, &case["core"], &case["args"])
                .unwrap_or_else(|e| panic!("{id}: {e:?}"));
            let objects = chart["objects"].as_array().unwrap();
            let actual = objects.iter().find(|object| object["id"] == "LifeMasterDeg74")
                .unwrap_or_else(|| panic!("{id}: missing life degree"));
            for (key, expected) in case["expected"].as_object().unwrap() {
                if let Some(number) = expected.as_f64() {
                    let found = actual[key].as_f64().unwrap_or_else(|| panic!("{id}: missing {key}"));
                    assert!((found - number).abs() < 1e-9, "{id} {key}: {found} != {number}");
                } else {
                    assert_eq!(&actual[key], expected, "{id} {key}");
                }
            }
            assert!(objects.windows(2).all(|pair| pair[0]["lon"].as_f64() <= pair[1]["lon"].as_f64()), "{id}: object order");
        }
    }

    #[test]
    fn guolao_life_v3132_does_not_guess_missing_inputs() {
        let fixture: serde_json::Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"), "/test-data/guolao-life-v3132.json"
        ))).unwrap();
        let case = fixture["cases"].as_array().unwrap().iter()
            .find(|x| x["id"] == "yumao-equatorial-day").unwrap();
        let mut no_rise = case["chart"].clone(); no_rise["sunRiseTime"] = serde_json::Value::Null;
        assert!(super::inject_life_master_deg(&mut no_rise, &case["core"], &case["args"]).is_err());
        let mut no_basis = case["core"].clone(); no_basis["calendar"]["basisTime"] = serde_json::Value::Null;
        assert!(super::inject_life_master_deg(&mut case["chart"].clone(), &no_basis, &case["args"]).is_err());
        let mut no_sun = case["chart"].clone(); no_sun["objects"] = serde_json::json!([]);
        assert!(super::inject_life_master_deg(&mut no_sun, &case["core"], &case["args"]).is_err());
    }

    use super::super::goldens;
    use super::super::{validate, ContractError};
    use serde_json::Value;

    #[test]
    fn relationship_flat_inputs_do_not_silently_default_malformed_births() {
        use serde_json::json;
        let birth = json!({"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00", "lat":"30n00", "lon":"120e00"});
        for (key, invalid) in [("date", json!(19900101)), ("time", json!(1200))] {
            let mut bad = birth.clone();
            bad[key] = invalid;
            for side in ["inner", "outer"] {
                let mut request = json!({"hsys":0, "inner":birth, "outer":birth});
                request[side] = bad.clone();
                assert!(crate::kinds::c_python_core::composite::composite_flat(&request).is_err(), "composite {side}.{key}");
                assert!(crate::kinds::c_python_core::synastry::synastry_flat(&request).is_err(), "influence {side}.{key}");
            }
            assert!(super::relative_chart_flat(&bad).is_err(), "derived {key}");
        }
        let numeric_location = json!({"date":"1990/01/01", "time":"12:00:00", "zone":0, "lat":0, "lon":0});
        let zero = super::relative_chart_flat(&numeric_location).expect("zero coordinates and UTC are valid");
        assert_eq!(zero["chart"]["geo"]["lat"].as_f64(), Some(0.0));
        assert_eq!(zero["chart"]["geo"]["lon"].as_f64(), Some(0.0));
    }

    #[test]
    fn relative_derived_chart_matches_reference_v313() {
        let fixture: Value = serde_json::from_str(include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/test-data/relative-derived-v313.json"))).unwrap();
        for case in fixture["cases"].as_array().unwrap() {
            let actual = super::relative_chart_flat(&case["params"]).unwrap();
            let id = case["id"].as_str().unwrap();
            for section in ["objects", "houses"] {
                for expected in case[section].as_array().unwrap() {
                    let item_id = expected["id"].as_str().unwrap();
                    let row = actual["chart"][section].as_array().unwrap().iter()
                        .find(|row| row["id"] == item_id).unwrap_or_else(|| panic!("{id}: missing {section}.{item_id}"));
                    let diff = (row["lon"].as_f64().unwrap() - expected["lon"].as_f64().unwrap()).abs();
                    assert!(diff.min((360.0 - diff).abs()) < 0.0003, "{id} {section}.{item_id}");
                    assert_eq!(row["sign"], expected["sign"], "{id} {section}.{item_id}");
                    if section == "objects" { assert_eq!(row["house"], expected["house"], "{id} {item_id}"); }
                }
            }
            assert_eq!(actual["receptions"], case["receptions"], "{id} receptions");
            assert_eq!(actual["mutuals"], case["mutuals"], "{id} mutuals");
            assert!(actual["surround"].get("besiegement").is_none(), "{id} must use the relationship response");
            assert!(actual["chart"].get("nongli").is_none(), "{id} must not include natal-only data");
        }
        assert!(super::relative_chart_flat(&serde_json::json!({})).is_err());
    }

    /// 阶段守护：除 `chart` 外逐字段与金标一致。
    ///
    /// 2026-10-19 金标已重录（清空 ParamHashCacheHelper 磁盘缓存后重新录制）：
    /// `generatedAt` 的 +08 日（2026/10/19）与全部 8 例 `gochara/sarvatobhadra/
    /// rasiDasha.kalachakra.dehachanchala.transitDate` 一致，deterministic=true。
    #[test]
    fn india_golden_non_chart() {
        assert_non_chart("india", india_with_golden_today);
    }

    /// 阶段守护：除 `chart` 外逐字段与金标一致。
    ///
    /// 历史上曾因 `PerChart` getter 面的 1e-13 drift 挂过 `#[ignore]`（receptions/mutuals/
    /// signAsp/surround attacks 的漂移），按 Lead 裁决由 `rust/kinperchart` 统一提供。
    /// kinperchart 接线后已恢复正常并全绿（2026-10-23 复核）。禁止在此加容差。
    #[test]
    fn astrology_golden_non_chart() {
        assert_non_chart("astrology", crate::kinds::c_python_core::astrology::astrology);
    }

    /// 阶段守护：除 `inner.chart` / `outer.chart` 外逐字段一致。
    ///
    /// 2026-10-19 实测（12 例）：只剩 4 类 —— `inner/outer.surround`、`inner/outer.guoStarSect`
    /// 缺失（kinperchart Phase-3/4）；`orgAngles.antisciaPoint/cantisciaPoint` 的 1e-13
    /// （角度序列化运算顺序）；`orgAngles.isViaCombust` 缺失（金标 true）。其余段（params/
    /// mutuals/aspects 三表/lots/declParallel/receptions）零差异。
    #[test]
    fn synastry_golden_non_chart() {
        assert_non_chart("synastry", crate::kinds::c_python_core::synastry::synastry);
    }

    /// 阶段守护：除 `chart` 外逐字段一致。
    ///
    /// 2026-10-19 实测（12 例）：每例恒 2 条 —— `surround`、`guoStarSect` 缺失
    /// （kinperchart Phase-3/4）；params/receptions/mutuals/aspects/lots/declParallel 零差异。
    #[test]
    fn composite_golden_non_chart() {
        assert_non_chart("composite", crate::kinds::c_python_core::composite::composite);
    }

    /// 金标 `generatedAt` 的 +08:00 公历日（与 `rust/server-rs/tests/bff_goldens.rs`
    /// 的 `golden_today` 同口径）；印度盘 gochara/transitDate 依赖它。
    static INDIA_GOLDEN_TODAY: std::sync::OnceLock<(i64, i64, i64)> = std::sync::OnceLock::new();

    fn india_with_golden_today(
        v: &crate::Validated,
    ) -> Result<Value, ContractError> {
        let today = *INDIA_GOLDEN_TODAY.get_or_init(|| golden_generated_today("india"));
        crate::kinds::c_python_core::india::india_at(v, today)
    }

    fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
        let y = y - if m <= 2 { 1 } else { 0 };
        let era = if y >= 0 { y } else { y - 399 } / 400;
        let yoe = y - era * 400;
        let mp = if m > 2 { m - 3 } else { m + 9 };
        let doy = (153 * mp + 2) / 5 + d - 1;
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        era * 146097 + doe - 719468
    }

    fn civil_from_days(z: i64) -> (i64, i64, i64) {
        let z = z + 719468;
        let era = if z >= 0 { z } else { z - 146096 } / 146097;
        let doe = z - era * 146097;
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        let y = yoe + era * 400;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let d = doy - (153 * mp + 2) / 5 + 1;
        let m = if mp < 10 { mp + 3 } else { mp - 9 };
        (if m <= 2 { y + 1 } else { y }, m, d)
    }

    fn golden_generated_today(kind: &str) -> (i64, i64, i64) {
        use std::io::Read;
        let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("server-rs")
            .join("tests")
            .join("goldens")
            .join(format!("{kind}.json.gz"));
        let mut text = String::new();
        flate2::read::GzDecoder::new(
            std::fs::File::open(&path).unwrap_or_else(|e| panic!("打开金标 {path:?} 失败: {e}")),
        )
        .read_to_string(&mut text)
        .expect("gunzip golden");
        let golden: Value = serde_json::from_str(&text).expect("golden json");
        let iso = golden.get("replayAt").unwrap_or(&golden["generatedAt"])
            .as_str()
            .unwrap_or("2026-01-01T00:00:00Z");
        let num = |range: std::ops::Range<usize>| -> i64 {
            iso.get(range).and_then(|s| s.parse::<i64>().ok()).unwrap_or(0)
        };
        let (y, mo, d) = (num(0..4), num(5..7), num(8..10));
        let (h, mi, s) = (num(11..13), num(14..16), num(17..19));
        let seconds = days_from_civil(y, mo, d) * 86400 + h * 3600 + mi * 60 + s + 8 * 3600;
        civil_from_days(seconds.div_euclid(86400))
    }

    fn brief(value: &Value) -> String {
        let text = value.to_string();
        if text.chars().count() > 120 {
            format!("{}…", text.chars().take(120).collect::<String>())
        } else {
            text
        }
    }

    fn same_number(a: &Value, b: &Value) -> bool {
        match (a.as_f64(), b.as_f64()) {
            (Some(x), Some(y)) => x == y || (x == 0.0 && y == 0.0),
            _ => false,
        }
    }

    /// 与 `goldens::assert_kind` 同一套相等判定，但跳过 `chart` 子树（其键集合由
    /// `rust/kinperchart` 统一负责，本阶段不属于本模块的验收范围）。
    fn compare(expected: &Value, actual: &Value, path: &str, out: &mut Vec<String>) {
        if out.len() >= 5000 {
            return;
        }
        if path == "/chart" {
            return;
        }
        match (expected, actual) {
            (Value::Object(e), Value::Object(a)) => {
                for (key, value) in e {
                    // `chart`（含 synastry 的 inner.chart / outer.chart）由
                    // `rust/kinperchart` 的 `chart_obj()`（Phase-2）统一提供，本阶段跳过。
                    if key == "chart" {
                        continue;
                    }
                    match a.get(key) {
                        Some(found) => compare(value, found, &format!("{path}/{key}"), out),
                        None => out.push(format!("{path}/{key}: 缺失（金标 {}）", brief(value))),
                    }
                }
                for key in a.keys().filter(|k| !e.contains_key(*k)) {
                    if key == "chart" {
                        continue;
                    }
                    out.push(format!("{path}/{key}: 多余 {}", brief(&a[key])));
                }
            }
            (Value::Array(e), Value::Array(a)) => {
                if e.len() != a.len() {
                    out.push(format!("{path}: 长度 {} != 金标 {}", a.len(), e.len()));
                }
                for (index, (left, right)) in e.iter().zip(a.iter()).enumerate() {
                    compare(left, right, &format!("{path}/{index}"), out);
                }
            }
            (Value::Number(_), Value::Number(_)) => {
                if !same_number(expected, actual) {
                    out.push(format!("{path}: {actual} != 金标 {expected}"));
                }
            }
            _ if expected == actual => {}
            _ => out.push(format!(
                "{path}: {} != 金标 {}",
                brief(actual),
                brief(expected)
            )),
        }
    }

    fn assert_non_chart<F>(kind: &str, f: F)
    where
        F: Fn(&crate::Validated) -> Result<Value, ContractError>,
    {
        let mut failures = Vec::new();
        for case in goldens::cases(kind) {
            let id = case["id"].as_str().unwrap_or("?").to_string();
            if case["status"].as_i64() != Some(200) {
                continue;
            }
            let validated = match validate(&case["request"]) {
                Ok(v) => v,
                Err(e) => {
                    failures.push(format!("{id}: 请求校验失败 {e:?}"));
                    continue;
                }
            };
            match f(&validated) {
                Ok(actual) => {
                    let mut diffs = Vec::new();
                    compare(&case["response"]["result"], &actual, "", &mut diffs);
                    if !diffs.is_empty() {
                        failures.push(format!("{id}: {} 处差异", diffs.len()));
                        failures.extend(diffs.into_iter().map(|line| format!("    {line}")));
                    }
                }
                Err(e) => failures.push(format!("{id}: 期望 200，实际错误 {e:?}")),
            }
        }
        if !failures.is_empty() {
            for line in failures.iter().take(80) {
                println!("{line}");
            }
            panic!("{kind}: 非 chart 段仍有差异（见上）");
        }
        println!("{kind}: 非 chart 段逐字段一致");
    }

}
