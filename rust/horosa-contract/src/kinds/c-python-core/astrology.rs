//! astrology — /chart（Java `astrostudycn ChartController#chart`）契约层：入参归一、
//! `params` 回显、`chart` 26 键 + Java 专有 `nongli`（金标 27 键）、`predictives` /
//! `predict.PlanetSign`。
//!
//! 自 `crate::astro_relative` 提出（只 move 不改语义）；共享 helper 仍留在原文件
//! （`pub(crate)`）：`western_params` / `perchart_sections` / `western_predictives` /
//! `planet_sign_predict` / `apply_via_combusta` / `inject_life_master_deg` /
//! `project_java_four_columns` / `project_java_direction`。

use crate::astro_relative::{
    apply_via_combusta, inject_life_master_deg, perchart_sections, planet_sign_predict,
    project_java_direction, project_java_four_columns, western_params, western_predictives,
};
use crate::{calculate_engine_error as engine_err, map_arguments, ContractError, Validated};
use serde_json::{json, Map, Value};

/// `/chart`'s Java controller replaces the Python boundaries after BaZi
/// inserts the life point, and reassigns every object's mansion by its RA.
fn apply_zheng_sidereal_su28(chart: &mut Value, args: &Value) -> Result<(), ContractError> {
    if kinperchart::su28_mode(args) != 4 { return Ok(()); }
    const NAMES: [&str; 28] = [
        "娄", "胃", "昴", "毕", "觜", "参", "井", "鬼", "柳", "星", "张", "翼", "轸", "角",
        "亢", "氐", "房", "心", "尾", "箕", "斗", "牛", "女", "虚", "危", "室", "壁", "奎",
    ];
    const RA: [f64; 28] = [
        15.9, 26.3, 41.1, 53.2, 69.0, 70.0, 81.8, 112.3, 115.2, 130.5, 136.4, 151.4, 170.1, 187.2,
        200.0, 208.9, 225.2, 230.6, 237.0, 255.6, 266.3, 290.1, 298.0, 308.9, 318.3, 333.6, 349.4, 358.3,
    ];
    let date = args["date"].as_str().ok_or_else(|| ContractError::Engine("郑氏岁差缺少日期".into()))?;
    let ad = args["ad"].as_i64().unwrap_or(1);
    let (year, month, day) = horosa_ephe::civil_calendar::parse_date(date, ad).map_err(engine_err)?;
    let decimal_year = year as f64 + (((month.clamp(1, 12) - 1) as f64 * 30.4375)
        + (day.clamp(1, 31) - 1) as f64) / 365.25;
    let ayanamsha = (4.0 + (decimal_year - 1300.0) * (50.290966 / 3600.0)).rem_euclid(360.0);
    let stars: Vec<Value> = NAMES.iter().zip(RA).map(|(name, ra)|
        json!({"name": name, "ra": ra, "siderealRa": ra, "source": "zheng-sidereal"})).collect();
    let Some(map) = chart.as_object_mut() else { return Ok(()); };
    map.insert("fixedStarSu28".into(), json!(stars));
    map.insert("su28Mode".into(), json!(4));
    map.insert("su28ModeName".into(), json!("郑式恒星制"));
    map.insert("su28Ayanamsha".into(), json!(ayanamsha));
    if let Some(objects) = map.get_mut("objects").and_then(Value::as_array_mut) {
        for object in objects {
            let Some(object) = object.as_object_mut() else { continue; };
            let number = |value: Option<&Value>| value.and_then(|v| v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())));
            let ra = number(object.get("ra")).or_else(|| number(object.get("lon"))).unwrap_or(0.0).rem_euclid(360.0);
            let index = RA.iter().rposition(|boundary| *boundary <= ra).unwrap_or(RA.len() - 1);
            object.insert("su28".into(), json!(NAMES[index]));
            object.insert("su28Mode".into(), json!("zheng-sidereal"));
        }
    }
    Ok(())
}

#[cfg(test)]
mod guolao_zheng_controller_v3132_tests {
    use super::*;

    #[test]
    fn bce_controller_matches_actual_java_with_boundary_and_wrap() {
        let oracle: Value = serde_json::from_str(include_str!("../../../test-data/guolao-full-life-v3132.json")).unwrap();
        let case = oracle["cases"].as_array().unwrap().iter()
            .find(|c| c["id"] == "zheng-bce-controller").unwrap();
        let mut chart = case["inputChart"].clone();
        apply_zheng_sidereal_su28(&mut chart, &case["params"]).unwrap();
        assert_eq!(chart, case["expectedChart"]);
    }
}
/// `astrology`（`/chart`，旧核心 = Java `astrostudycn ChartController#chart`）。
///
/// 数值段来自 `kinperchart::PerChart`（旧 Python `PerChart` 的逐字移植层）。
/// 本函数做四件事：
/// 1. 入参层：`ModuleArguments.map` 的 Java 入参（`map_arguments`），不用前端扁平口径；
/// 2. 出参层：按旧 `helper.getChartObj` 的回显口径重建 `params`（direction 串、日期分隔符、
///    PD 元数据默认值），并补 Java `ChartController` 侧派生段 `predictives` /
///    `predict.PlanetSign`；
/// 3. `chart` 键 = `kinperchart::PerChart::chart_obj()` 的 **26 键**，再追加 Java DTO 专有的
///    `nongli`（`ChartController` 里 `OnlyFourColumns.getNongli` 的结果）→ 金标 27 键。
///    注意：金标键名是 `signsRaDoubingSu28`（小写 a，26 键里已由 kinperchart 修正）；
///    `nongli` 是 32 键（`compute_java_bazi` 的 `calendar` → `java_nongli`，与
///    `astrostudycn::bazi::legacy` 同一调用范式）；ziwei 侧 28 键变体不含
///    `solarTime/clockTime`，勿混；
///    **2026-10-23 复核**：`chart_obj()` 26 组字段已全部就绪（当初挂的 `#[ignore]` 与
///    本段「暂不输出 chart 键」的说明均已过期并删除），`astrology_golden` 25 例逐字段一致；
/// 4. `india` 不走本函数：它的 chart 是另一套 30 键 builder（见 [`india_result`]）。
pub fn astrology(v: &Validated) -> Result<Value, ContractError> {
    let args = map_arguments(v);
    astrology_with_args(&args)
}

/// PC 通道（`pc-operations` 的 `astro.chart`）入口：入参是**旧 Java BFF 的扁平口径**
/// （`lat`/`lon` 本身就是 `26n04` 形态方向串、`date` 是 `2000/01/01`、其余 40+ 个古典口径键
/// 与 `pdXxx` 元数据平铺在顶层），不是本仓契约的 `params{date,time,zone,latitude,…}` + `options`。
///
/// 归一规则（逐条对上 `MODULE_ARGUMENTS_MAP` 与 `ChartController#chart`）：
/// - `date/time/zone/lat/lon/ad/hsys/zodiacal/siderealAyanamsa` 原样进 args（**经纬度不重算**，
///   否则 `39n54:12` 会被量化成 `39n54`，而金标回显的是请求原串）；
/// - 其余扁平键（`termsVariant`/`pdXxx`/`guolaoLifeMode`/`after23NewDay`/…）原样并入 args，
///   与 `map_arguments` 的 `options` 平铺语义等价；
/// - 不要走 [`crate::validate`]：那是 HTTP 契约的入参门（只认 9 个 params 键 + 模块 field 白名单），
///   PC 通道的入参门在 `pc_operations` 自己的 operation 白名单与引擎侧参数校验，不在此处放宽。
pub fn astrology_flat(raw: &Value) -> Result<Value, ContractError> {
    let Some(src) = raw.as_object() else {
        return Err(ContractError::InvalidInput);
    };
    let mut args = Map::new();
    for key in [
        "date", "time", "zone", "lat", "lon", "latitude", "longitude", "ad", "hsys",
        "zodiacal", "siderealAyanamsa", "gender", "tradition", "doubingSu28",
    ] {
        if let Some(value) = src.get(key) {
            args.insert(key.to_string(), value.clone());
        }
    }
    // `gender` 缺省：Java `/chart` 的四柱段恒用男性（`java_nongli_args` 会再覆盖一次），
    // 此处补 false 只保证引擎侧拿到布尔而不是 None。
    args.entry("gender").or_insert(Value::Bool(false));
    args.entry("hsys").or_insert(json!(0));
    args.entry("zodiacal").or_insert(json!(0));
    args.entry("ad").or_insert(json!(1));
    for (key, value) in src {
        if matches!(
            key.as_str(),
            "date" | "time" | "zone" | "lat" | "lon" | "latitude" | "longitude" | "ad" | "hsys"
                | "zodiacal" | "siderealAyanamsa" | "gender" | "tradition" | "doubingSu28"
        ) {
            continue;
        }
        args.insert(key.clone(), value.clone());
    }
    astrology_with_args(&Value::Object(args))
}

/// [`astrology`] / [`astrology_flat`] 的共同主体：入参已是旧核心口径的 args 字典。
fn astrology_with_args(args: &Value) -> Result<Value, ContractError> {
    let mut args = args.clone();
    // Java `ChartController#getParams` 恒注入 `doubingSu28`（缺省 0）。Python 的
    // `getTimerStar` 只要看到该键就走太阳时旧算法，而不是行星时表 —— 十字段必须同形。
    if let Some(map) = args.as_object_mut() {
        map.entry("doubingSu28").or_insert(json!(0));
    }
    // The Python chart handler keeps one ephemeris path for this complete
    // PerChart stage. Java calendar, life-master and predictive projections
    // below run after the request policy has been restored.
    let (computed, mut out, mut chart, initial_lons) =
        horosa_ephe::with_reference_ephemeris_request(
            horosa_ephe::ReferenceEphemerisPolicy::Fast,
            || Ok((|| -> Result<_, ContractError> {
                let pc = kinperchart::PerChart::new(&args).map_err(engine_err)?;
                let computed = pc.chart().clone();
                let raw_params = computed.get("params").cloned().unwrap_or(Value::Null);
                let mut out = Map::new();
                let mut params = western_params(&raw_params, &args, true);
                // WebChartSrv provides these defaults for /chart. ChartController overlays
                // the request's raw settings, including explicit null and non-scalar JSON.
                if let Some(params) = params.as_object_mut() {
                    for (key, default) in [
                        ("pdGeometry", json!("improved")),
                        ("pdAspectSide", json!(0)),
                        ("pdTradConverse", json!(1)),
                        ("pdIgnoreSigLat", json!(0)),
                        ("pdIgnorePromLat", json!(0)),
                        ("pdLunarParallax", json!(0)),
                        ("pdTruePosition", json!(0)),
                        ("pdSolarArcRegressive", json!(0)),
                        ("pdYearDays", json!(0)),
                        ("pdPromAspectLat", json!(0)),
                    ] {
                        params.insert(key.to_string(), args.get(key).cloned().unwrap_or(default));
                    }
                }
                out.insert("params".into(), params);
                for (key, value) in perchart_sections(&pc, &computed)? {
                    out.insert(key, value);
                }
                // `webchartsrv.py:348-355`：`getExtraAspects()`/`getVulcan()` 在 `guoStarSect` 之后、
                // `predictives` 之前条件写入（返回 None 时**不产字段**，默认响应字节零变）。
                if let Some(extra) = pc.extra_aspects().map_err(engine_err)? {
                    out.insert("extraAspects".into(), extra);
                }
                if let Some(vulcan) = pc.vulcan().map_err(engine_err)? {
                    out.insert("vulcan".into(), vulcan);
                }
                // [`chart`] 26 键（`kinperchart::chart_obj()`）+ Java DTO 追加 `nongli`（金标 27 键）； // astro chart 26+nongli
                let chart = pc.chart_obj().map_err(engine_err)?;
                let initial_lons = pc.initial_lons().to_vec();
                Ok((computed, out, chart, initial_lons))
            })()),
        )
        .map_err(engine_err)??;
    let bazi_core = horosa_bazi::metaphysics::compute_java_bazi(&args).map_err(engine_err)?;
    let mut nongli = astrostudycn::shared_bazi::java_nongli(&args, &bazi_core).map_err(engine_err)?;
    // Java `OnlyFourColumns.getNongli()` 比 Python `NongLi.toMap()` 多 `bazi`（四柱富化）与
    // `direct`（童限 Direction）；二者在 `compute_java_bazi` 的 core 里现成，直接补入。
    // Java `OnlyFourColumns.getNongli()`（`astrostudycn/model/OnlyFourColumns.java`）：
    // - `bazi` = 该时刻的 `FourColumns` **快照**：神煞与卦字段尚未回填（金标实测
    //   `goodGods/badGods/neutralGods/taisuiGods` 全 `[]`、`gua/gua64/huGua*/tongGua` 全 `null`、
    //   且无 `naYin` 键），故按 Java DTO 做投影（`project_java_four_columns`）；
    // - `direct` = `{direction, directAge, directTime, directTimeJdn}` 包装，其中 `direction` 是
    //   `FateDirect[9]`（含 `gong12God/gong12GodDirect`、无 `startJd`）。
    // 形状与数组顺序取 `astrostudycn::bazi::astrology_projection`（内部 `ordered_four_columns`
    // 复刻 Java `HashSet` 桶序 + `GodRule` 插入序，`reshape_direction` 复刻 `FateDirect`）。
    let bazi_projection =
        astrostudycn::bazi::astrology_projection(&java_nongli_args(&args)).map_err(engine_err)?;
    if let Some(map) = nongli.as_object_mut() {
        if let Some(four) = bazi_projection.pointer("/bazi/fourColumns") {
            map.insert("bazi".into(), project_java_four_columns(four));
        }
        map.insert(
            "direct".into(),
            json!({
                "direction": project_java_direction(
                    &bazi_projection.pointer("/bazi/direction").cloned().unwrap_or_else(|| json!([])),
                ),
                "directAge": bazi_projection.pointer("/bazi/directAge").cloned().unwrap_or(Value::Null),
                "directTime": bazi_projection.pointer("/bazi/directTime").cloned().unwrap_or(Value::Null),
                "directTimeJdn": bazi_projection
                    .pointer("/bazi/directTimeJdn")
                    .cloned()
                    .unwrap_or(Value::Null),
            }),
        );
    }
    // Java `ChartController.java:107` 在响应前调用 `genLifeMasterDeg`（对象列表里追加第 32 条），
    // 随后 `ChartController.java:109` 放 `nongli`（JS DTO 顺序：先 life master 后 nongli 写入对象）。
    apply_via_combusta(&mut chart, &initial_lons, &args);
    let mode = args.get("guolaoLifeMode").and_then(Value::as_str).unwrap_or("").trim();
    let mut life_core = bazi_core.clone();
    if matches!(mode, "yumao" | "gumao") {
        // Java's chart endpoint uses nongliTimeAlg, independent of the Bazi
        // page's timeAlg. Its sidereal variant selects clockTime later.
        let mut life_args = java_nongli_args(&args);
        life_args["timeAlg"] = args.get("nongliTimeAlg").cloned().unwrap_or(json!(0));
        life_core["calendar"] = horosa_bazi::bazi_calendar::compute_calendar(&life_args).map_err(engine_err)?;
    }
    inject_life_master_deg(&mut chart, &life_core, &args)?;
    apply_zheng_sidereal_su28(&mut chart, &args)?;
    if mode == "yumao" {
        out["params"]["guolaoSunRiseTime"] = chart["sunRiseTime"].clone();
    }
    if let Some(map) = chart.as_object_mut() {
        map.insert("nongli".into(), nongli);
    }
    out.insert("chart".into(), chart);
    out.insert("predictives".into(), western_predictives(&computed, &args)?);
    let objects = computed
        .pointer("/chart/objects")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    out.insert(
        "predict".into(),
        serde_json::json!({ "PlanetSign": planet_sign_predict(&objects)? }),
    );
    Ok(Value::Object(out))
}

/// Java `ChartController.java:89-99` 的 `OnlyFourColumns` 入参口径（`/chart` 的农历四柱段）：
/// - `gender` **恒传 `BaZiGender.Male`**（与请求里的 `gender` 无关），它决定童限顺逆
///   （`OnlyFourColumns.getFourColums`：`Male && yearStemPositive` → `forwardDirect`，否则
///   `backwardDirect`），顺逆不同会选 `nextJieSeconds` 或 `prevJieSeconds`，起运年龄直接差开；
///   金标铁证：`astrology` b02（1990-05-18 16:30:25，请求 gender=female）金标
///   `nongli.direct.directAge = 6.200617283950617`（= next 节 18.6 天），而 `bazi` 金标同例
///   （female，`BaZi` 富化路径）是 4.190787037037037（= prev 节 12.57 天）。
/// - `adjustJieqi` 恒 `false`（`new OnlyFourColumns(..., false, lateZiHourUseNextDay)`）；
/// - 时柱时间算法取 `nongliTimeAlg`（缺省 0 = 真太阳时），不是 `timeAlg`。
fn java_nongli_args(args: &Value) -> Value {
    let mut out = args.clone();
    let Some(map) = out.as_object_mut() else { return out };
    map.insert("gender".into(), Value::Bool(true));
    map.insert("adjustJieqi".into(), Value::Bool(false));
    if !map.contains_key("timeAlg") {
        if let Some(alg) = map.get("nongliTimeAlg").cloned() {
            map.insert("timeAlg".into(), alg);
        }
    }
    out
}

#[cfg(test)]
mod tests {
        /// 官方金标：25 例逐字段一致（含 `chart` 27 键）。
        ///
        /// 2026-10-23 实测已全绿，去掉了自 Phase-1 起挂的 `#[ignore]`（当初理由是
        /// `kinperchart::chart_obj()` 缺 14 组字段、不输出 `chart` 键）。此处沿用唯一
        /// 比较器 `assert_kind`，不允许另写宽松比较。
        #[test]
        fn astrology_golden() {
            crate::goldens::assert_kind("astrology");
        }
}
