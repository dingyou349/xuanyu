#![recursion_limit = "256"]

mod dianji_runtime;
mod mcp_bridge;
mod updater_bridge;
mod xuanshi_runtime;
mod native_commands;
mod oauth_return;
#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
mod windows_updater;

// M1 迁移：以下模块已搬入 xuanyu-core；壳保留同名别名，既有 `crate::<module>` 路径不变。
pub use xuanyu_core::{
    qimen_bagong_tables, taiyi_duanfa, taiyi_engine, taiyi_geju, taiyi_nayin, taiyi_school,
    taiyi_shuli, taiyi_tables, xuanshi, ziwei_engine,
};

/// Western natal foundation now lives in `xuanyu-western` (M1); legacy paths
/// `crate::astro_engine` / `xuanyu_lib::western_lots` stay valid.
pub use xuanyu_western::{
    acg_engine, astro_direction_swiss_original, astro_engine, astro_predictive_original,
    astroextra_engine, chart3d_legacy, qizheng_election_mansion, western_lots, western_objects,
    western_time_lords,
};
/// Qizheng natal/election now lives in `xuanyu-qizheng` (M1).
pub use xuanyu_qizheng::{
    qizheng_election_dynamic, qizheng_election_explain, qizheng_election_interval,
    qizheng_election_rows, qizheng_election_snapshot, qizheng_natal,
};
/// Bazi foundation now lives in `xuanyu-bazi` (M1); legacy paths stay valid.
pub use xuanyu_bazi::{
    auxiliary_gong12, calendar_engine, bazi_analysis, bazi_calendar, bazi_columns, bazi_interpretation,
    bazi_lunar, bazi_ui, traditional_solar_terms,
};
pub use xuanyu_western::{
    astro_primary_direction_original, astro_primary_event_chart, astro_primary_sky_geometry,
    astro_primary_poles_original,
    astro_term_distributions_original,
};
/// Swiss Ephemeris now lives in `xuanyu-ephe` (L0b). Keep the legacy
/// `crate::ephemeris::*` / `xuanyu_lib::ephemeris::*` surface as a re-export.
pub mod ephemeris {
    pub use xuanyu_ephe::*;
}
/// Chart parameter identities now live in `xuanyu-ephe`; keep the legacy path.
pub mod chart_parameters {
    pub use xuanyu_ephe::chart_parameters::*;
}
/// 天星择日扫描与西洋古典/派生技法已搬入 xuanyu-western（M1）；壳保留同名别名，
/// 既有 `crate::election_scan_*` / `crate::western_*` 路径不变。
pub use xuanyu_western::{
    election_scan_engine, election_scan_ext_leaves, election_scan_leaves, election_scan_support,
    western_classical_degrees, western_six_techniques,
};
/// 七政古法（Guolao）已搬入 xuanyu-qizheng（M1）；壳保留同名别名。
pub use xuanyu_qizheng::qizheng_guolao_ancient;
/// 原版次级源码核（太乙/风水/奇门）与天文馆 astrodata 源码核已搬入
/// xuanyu-secondary；壳保留 `crate::<module>` 旧路径。
pub use xuanyu_secondary::{planetarium_astrodata_original, secondary_source_kernels};
/// 策天/飞宫/皇极/节气卜术已搬入 xuanyu-cnyibu（M1）；壳保留同名别名，
/// 既有 `crate::<module>` 路径不变。
pub use xuanyu_cnyibu::{
    cetian_full_chart, cetian_natal, cetian_yiyu, feigong_original_native, feigong_snapshot_native,
    guice_full_remainder, guice_full_snapshot, guice_source_engine, guice_source_qigua,
    guice_xiaoliuren_source, jieqi_cnyibu_original,
};
/// Qimen native engine now lives in `xuanyu-qimen` (M1).
pub use xuanyu_qimen::{
    qimen_bagong_native, qimen_core_contract, qimen_fa_p1_original, qimen_fa_p3_original,
    qimen_jinhan_native, qimen_native_birth, qimen_native_exegesis, qimen_native_options,
    qimen_native_pan, qimen_native_planes, qimen_native_shensha, qimen_native_shike,
    qimen_native_snapshot, qimen_native_yuanju, qimen_settings_source, qimen_standard_snapshot,
};

/// Indian astrology kernels now live in `xuanyu-india` (M1).
pub use xuanyu_india::{
    india_annual, india_ayurdaya, india_basics, india_dasha, india_engine, india_extended_dasha,
    india_graha_dasha, india_kernel, india_kp_muhurta, india_natal, india_prashna,
    india_prashna_rules, india_primitives, india_rasi_dasha, india_rectification_event,
    india_rectification_rules, india_rectification_scan, india_strengths, india_tajaka_pure,
    india_transit, india_varga, india_virtual_points, india_yogas,
};
// 数算六派已搬入 xuanyu-shusuan；壳保留同名别名，既有 `crate::shusuan_*` 路径不变。
pub use xuanyu_shusuan::{
    shusuan_canping, shusuan_heluo, shusuan_heluo_birth, shusuan_heluo_judgement,
    shusuan_heluo_solar_term, shusuan_shaozi_foundations, shusuan_shaozi_natal,
    shusuan_zhengchuan_dading, shusuan_zhengchuan_liuqin,
};
#[cfg(test)]
mod bazi_ui_command_parity_tests;
pub use xuanyu_western::chart3d_state;
mod asset_bundle;
pub mod metaphysics_engine;
mod portless_storage;
mod vault_bridge;
// 太乙神数（原版前端 `web/src/platform/taiyi/*` 的 Rust 逐字移植，金标驱动）：
// tables/geju/engine/shuli/duanfa/school/nayin 已搬入 xuanyu-core；其余仍按原版 1 文件 1 模块。
pub mod taiyi_nongli;
#[cfg(test)]
pub mod fixtures_engine;

#[cfg(test)]
mod tests;
#[cfg(test)]
mod parity_matrix;

use serde_json::{json, Value};

/// kind 能力真值表（**单一真值**，2026-10-18 T11）。
///
/// 背景：`chart_rpc("allowedcharts")`、前端 `OFFLINE_PORTED_KINDS`、`NATIVE_PANEL_KINDS`
/// 与目录 `coverage` 曾各写一份，互相对不上（gap-inventory §3.2 D1~D7）。现在：
/// - `allowedcharts` 的 `true` 集合**只能**由本表的 `native_build = true` 行派生；
/// - `get_backend_info().kindCapabilities` 直接输出本表（机器可读三元组）；
/// - 前端 `web/src/platform/nativeCapabilities.ts` 是本表的同构镜像，
///   `web/tests/native-capability-consistency.test.ts` 会逐行比对两边（漂移即红）。
///
/// 行格式：`(kind, native_build, endpoint, offline)`
/// - `native_build`：`calculate_chart(kind)` **真实**能建盘（旧 `allowedcharts` 的 true 集合语义）；
/// - `endpoint`：真实数据来源。建盘行为 `calculate_chart`；面板自算行填面板实际调用的原生 RPC
///   （纯前端计算/无需额外取数时为空串）；不得填「计划中」的端点；
/// - `offline`：**无后端**（网页/PWA）环境能否由本地 TypeScript 引擎真实算出结果。
///
/// 纪律：只把「有 UI 入口」当成「能算」是本仓库最大的历史坑。新增 kind 时三件事必须同时做：
/// 本表加行、前端镜像表加行、`calculate_chart`/端点真的实现。否则一致性测试与
/// 「allowedcharts 必须等于真实建盘集合」的行为测试会同时失败。
const KIND_CAPABILITIES: &[(&str, bool, &str, bool)] = &[
    // ── 原生 calculate_chart 建盘白名单 ──
    ("astrology", true, "calculate_chart", false),
    ("natal", true, "calculate_chart", false),
    ("pc-astro-natal", true, "calculate_chart", false),
    ("bazi", true, "calculate_chart", true),
    ("ziwei", true, "calculate_chart", true),
    ("india", true, "calculate_chart", false),
    ("canping", true, "calculate_chart", false),
    ("qimen", true, "calculate_chart", true),
    ("fenzhi", true, "calculate_chart", false),
    ("lingqijing", true, "calculate_chart", false),
    ("chart3d", true, "calculate_chart", false),
    ("fendjing", true, "calculate_chart", false),
    ("beiji", true, "calculate_chart", false),
    ("nanji", true, "calculate_chart", false),
    ("chunzi", true, "calculate_chart", false),
    ("jinkou", true, "calculate_chart", false),
    ("wangji", true, "calculate_chart", false),
    ("wuzhao", true, "calculate_chart", false),
    ("taixuan", true, "calculate_chart", false),
    ("jingjue", true, "calculate_chart", false),
    ("shenyishu", true, "calculate_chart", false),
    ("geomancy", true, "calculate_chart", false),
    // ── 原生端点真实产出、但不占建盘白名单（前端建空壳盘，面板自调 RPC） ──
    ("heluo", false, "shusuan/heluo-from-birth", false),
    ("zhengchuan", false, "shusuan/zhengchuan-dading", false),
    ("shaozi", true, "calculate_chart", false),
    ("shusuan", true, "calculate_chart", false),
    // 铁板主盘使用通用建盘，前端框架视图独立。
    ("tieban", true, "calculate_chart", false),
    // 皇极轨策 / 小六壬 / 飞宫小奇门：原生 RPC 真实实算，面板自取数。
    ("guice", false, "cnyibu/guice-full-pan-native", false),
    ("xiaoliuren", false, "cnyibu/interpretation-history", false),
    ("feigong", false, "cnyibu/feigong-original-native", false),
    // 七政四余本命：契约全段（chart/planets/houses/立命/dasha/transit/electional/
    // zhangguo/shensha/mansions/sections/snapshot）已逐字段对齐原版 12/12 金标。
    ("qizhengkin", true, "calculate_chart", false),
    ("solararc", false, "astro_predictive_native(solar_arc)", false),
    ("planetaryarc", false, "astro_predictive_native(planetary_arc)", false),
    ("solarreturn", false, "astro_predictive_native(solar_lunar_return)", false),
    ("lunarreturn", false, "astro_predictive_native(solar_lunar_return)", false),
    // 小限由本命盘结果本地推算，不需要额外取数。
    ("profection", false, "", false),
    ("secondary", false, "astro_predictive_native(progressions)", false),
    ("zodiacalrelease", false, "western/timing/compute", false),
    ("harmonic", false, "astro_predictive_native(harmonic)", false),
    ("draconic", false, "astro_predictive_native(draconic)", false),
    ("relocation", false, "astro_predictive_native(relocation)", false),
];

/// `calculate_chart` 真实建盘白名单（由 [`KIND_CAPABILITIES`] 派生）。
fn native_build_kind(kind: &str) -> bool {
    KIND_CAPABILITIES
        .iter()
        .any(|(k, build, _, _)| *k == kind && *build)
}

/// `allowedcharts` 契约键集合（保持原版键空间；`true` 集合由能力表决定，不再手写）。
const ALLOWED_CHART_KEYS: &[&str] = &[
    "astrology", "pc-astro-natal", "natal", "transit", "synastry", "composite", "secondary",
    "profection", "solararc", "solarreturn", "lunarreturn", "planetaryarc", "zodiacalrelease",
    "harmonic", "draconic", "relocation", "india", "germany", "analysis", "bazi", "ziwei",
    "qizheng", "qizhengkin", "liuren", "liureng_gods", "liureng-gods", "qimen", "taiyi",
    "jinkou", "wangji", "wuzhao", "taixuan", "jingjue", "shenyishu", "shaozi", "tieban",
    "fendjing", "beiji", "nanji", "chunzi", "xianqin", "canping", "geomancy", "nongli",
    "calendar", "chart3d", "planetarium", "tarot", "fengshui", "guazhan", "liuyao", "fenzhi",
    "lingqijing", "shusuan", "heluo", "zhengchuan", "zhengguan",
];

/// 塔罗尚无前端消费者的内部端点；报告和四个细粒度操作由界面直接调用。
const INTERNAL_TAROT_ENDPOINTS: &[&str] = &[
    "tarot/etteilla-reading",
    "tarot/oracle52-reading",
    "tarot/oracle36-reading",
    "tarot/marseille-pairs",
    "tarot/reading-core",
    "tarot/spread-draw",
];

#[tauri::command]
fn chart_rpc(action: String, payload: Option<Value>) -> Result<Value, String> {
    let p = payload.unwrap_or(Value::Null);
    // 数算六派与 bazi/flow-gods 的单一路由在 xuanyu-shusuan；桌面壳只做委托，
    // HTTP `/api/v1/chart-rpc` 调同一函数，避免两套分支漂移。
    if xuanyu_shusuan::supports_chart_rpc(&action) {
        return xuanyu_shusuan::chart_rpc(&action, Some(p));
    }
    match action.as_str() {
        "allowedcharts" => {
            // 严禁造假：`true` 只表示 `calculate_chart(kind)` 真实能建盘。
            // true 集合由 KIND_CAPABILITIES（单一真值表）派生，不再手写匹配模式，
            // 因此「表说 true 但实现没有」与「实现有但表说 false」都会立刻被测试抓住。
            let mut map = serde_json::Map::new();
            for k in ALLOWED_CHART_KEYS {
                map.insert((*k).to_string(), json!(native_build_kind(k)));
            }
            // 表里新增、但契约键集合尚未列出的 kind 也必须如实自报（防止再次漂移）。
            for (k, build, _, _) in KIND_CAPABILITIES {
                if !map.contains_key(*k) {
                    map.insert((*k).to_string(), json!(build));
                }
            }
            Ok(json!({
                "ResultCode": 0,
                "Result": Value::Object(map)
            }))
        },
        // 星运时间主星（黄道释放/法达/小限等）在 chart_rpc 与 universal_backend_rpc
        // 两条历史调用口都要可达；同一 xuanyu_western 实现，不复制算法。
        "western/timing/compute" => {
            let method = p["method"].as_str().ok_or("Western time lord technique method missing")?;
            let value = western_time_lords::compute_western_time_lord(method, &p)?;
            Ok(json!({"ResultCode":0,"Result":value,
                "completeWesternTimingAvailable":false}))
        },
        "bazi/flow-months" | "bazi/flow-days" | "bazi/flow-hours" => {
            // Source-exact dates and Ganzhi from Rust lunar primitives.
            let params = p.get("params").unwrap_or(&p);
            let int = |k: &str| -> Result<i32, String> {
                let n = params.get(k).and_then(Value::as_i64)
                    .ok_or_else(|| format!("八字流运缺少整数 {k}"))?;
                i32::try_from(n).map_err(|_| format!("八字流运{k}超范围"))
            };
            let year = int("year")?;
            if !(1..=9999).contains(&year) {
                return Err("八字流运年份必须介于1至9999".into());
            }
            let day_gan = params.get("dayGan").and_then(Value::as_str)
                .ok_or("八字流运必须提供原始命盘日干")?;
            if !["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"].contains(&day_gan) {
                return Err("八字流运日干不合法".into());
            }
            let rows = match action.as_str() {
                "bazi/flow-months" => bazi_ui::build_flow_months_by_year(
                    year, params.get("birthParts").filter(|v| !v.is_null()), day_gan)?,
                "bazi/flow-days" => {
                    let month = int("month")?;
                    if !(1..=12).contains(&month) {return Err("八字流日月份不合法".into());}
                    bazi_ui::build_flow_days(year, month, day_gan)
                },
                _ => {
                    let month=int("month")?;
                    let day=int("day")?;
                    if !(1..=12).contains(&month)||!(1..=31).contains(&day) {
                        return Err("八字流时年月日不合法".into());
                    }
                    bazi_ui::build_flow_hours(year,month,day,day_gan)
                }
            };
            Ok(json!({"ResultCode":0,"Result":rows,"engine":"rust-bazi-original-ui"}))
        },
        "calc" | "chart" => {
            let kind = p.get("kind").and_then(|v| v.as_str()).unwrap_or("astrology");
            let params = p.get("params").cloned().unwrap_or_else(|| p.clone());

            // 原生引擎实时推算
            let res = match kind {
                "bazi" => metaphysics_engine::compute_bazi(&params)?,
                "ziwei" => metaphysics_engine::compute_ziwei(&params)?,
                "astrology" => astro_engine::compute_western_chart(&params)?,
                "natal" | "pc-astro-natal" => legacy_natal_chart(chart_parameters::flatten_options(&params)?)?,
                "india" => india_engine::compute_india_chart(&params)?,
                "canping" => shusuan_canping::calculate_chart(&params)?,
                "qimen" => {
                    // 金函玉镜（paiPanType=6 / isJinhan）独立主链；不得用时家 general 实现冒充。
                    let is_jinhan = params.get("isJinhan").and_then(|v| v.as_bool()).unwrap_or(false)
                        || params.get("paiPanType").and_then(|v| v.as_u64()) == Some(6)
                        || params.get("options").and_then(|o| o.get("paiPanType")).and_then(|v| v.as_u64()) == Some(6);
                    if is_jinhan {
                        qimen_jinhan_native::calculate_chart(&params)?
                    } else {
                        metaphysics_engine::compute_traditional("qimen", &params)?
                    }
                }
                other => metaphysics_engine::compute_traditional(other, &params)?
            };

            Ok(json!({
                "ResultCode": 0,
                "ResultMessage": "Success (Native Rust Engine)",
                "Result": res
            }))
        },
        _ => xuanshi::handle_chart_rpc(&action, &p)
    }
}

#[cfg(test)]
#[path="astro_command_routing_audit_tests.rs"]
mod astro_command_routing_audit_tests;
#[cfg(test)]
mod directed_figures_v3132_routing_tests;
#[cfg(test)]
mod xianqin_v3132_routing_tests;
#[cfg(test)]
mod ziwei_mount_compat_tests;
#[cfg(test)]
mod acg_original_source_goldens;
#[cfg(test)]
mod acg_extra_family_goldens;
#[cfg(test)]
mod acg_endpoint_routing_tests;
#[cfg(test)]
mod astroextra_goldens;
#[cfg(test)]
mod electionscan_goldens;
// Two independently exposed precision methods from Windows astroextra.py.
#[tauri::command]
fn astro_predictive_native(method: String, params: Value) -> Result<Value, String> {
    match method.as_str() {
        // Tauri keeps direct swiss dispatch for babylontables/mundanecycles, raw pdlist+metadata
        // for primary_direction, and legacy fallback for solar_return/lunar_return.
        "babylontables" | "mundanecycles" => {
            astro_direction_swiss_original::calculate(&method, &params)
        }
        "primary_direction" => astro_primary_direction_original::compute(&params),
        "solar_return" | "lunar_return" => astro_predictive_original::calculate(&method, &params),
        other => xuanyu_contract::western_calculation_endpoints::predict_method(
            other,
            &params,
            xuanyu_contract::local_today_pub,
        ),
    }
}

// The workbench uses the same strict calculation contract in Web and Tauri.
// Keep calculate_chart's existing native routes intact for older callers.
#[tauri::command]
fn calculate_contract_chart(kind: String, name: String, params: Value) -> Result<Value, String> {
    if !matches!(kind.as_str(), "taiyi" | "shaozi" | "tieban" | "fendjing" | "beiji" | "nanji" | "chunzi" | "jinkou" | "wuzhao" | "liureng-gods" | "qizhengkin" | "chart3d" | "ziwei") {
        return Err("unsupported contract workbench kind".into());
    }
    let request = json!({"kind": kind, "name": name, "params": params});
    let validated = xuanyu_contract::validate(&request).map_err(|e| format!("{e:?}"))?;
    let result = xuanyu_contract::calculate_legacy(&validated).map_err(|e| format!("{e:?}"))?;
    Ok(json!({
        "kind": kind, "name": name, "params": params,
        "coreVersion": "xuanyu-rust-contract", "result": result,
        "calculatedAt": chrono::Utc::now().to_rfc3339()
    }))
}

#[tauri::command]
fn calculate_chart(kind: String, name: String, params: Value) -> Result<Value, String> {
    if kind == "shusuan" { return calculate_contract_chart("shaozi".into(), name, params); }
    let now_iso = chrono::Utc::now().to_rfc3339();

    let normalized = chart_parameters::flatten_options(&params)?;
    let final_res = match kind.as_str() {
                "bazi" => metaphysics_engine::compute_bazi(&normalized)?,
                "ziwei" => metaphysics_engine::compute_ziwei(&normalized)?,
                "astrology" => astro_engine::compute_western_chart(&normalized)?,
                "natal" | "pc-astro-natal" => legacy_natal_chart(normalized)?,
                "india" => india_engine::compute_india_chart(&normalized)?,
                "canping" => shusuan_canping::calculate_chart(&normalized)?,
                "shaozi" | "tieban" | "fendjing" | "beiji" | "nanji" | "chunzi"
                | "jinkou" | "wangji" | "wuzhao" | "taixuan" | "jingjue" | "shenyishu" | "geomancy"
                | "qizhengkin" => {
                    // 数算 kinastro 四派由契约层逐字段移植（12/12 金标）；
                    // Tauri 与本地 HTTP 服务共用同一结果。
                    let request = json!({
                        "kind": kind,
                        "name": name,
                        "params": params,
                    });
                    let validated = xuanyu_contract::validate(&request)
                        .map_err(|error| format!("{error:?}"))?;
                    xuanyu_contract::calculate_legacy(&validated)
                        .map_err(|error| format!("{error:?}"))?
                }
                other => metaphysics_engine::compute_traditional(other, &normalized)?
    };

    let mut clean_params = params.clone();
    if let Some(obj) = clean_params.as_object_mut() {
        if let Some(g) = obj.get("gender") {
            if g.is_number() {
                let s = if g.as_i64().unwrap_or(1) == 0 { "female" } else { "male" };
                obj.insert("gender".into(), json!(s));
            } else if g.is_boolean() {
                let s = if g.as_bool().unwrap_or(true) { "male" } else { "female" };
                obj.insert("gender".into(), json!(s));
            }
        }
    }

    Ok(json!({
        "kind": kind,
        "name": name,
        "params": clean_params,
        "coreVersion": "xuanyu-rust-core-0.3",
        "result": final_res,
        "calculatedAt": now_iso
    }))
}

fn legacy_natal_chart(mut params: Value) -> Result<Value, String> {
    let input = params.as_object_mut().ok_or("Chart params must be an object")?;
    for (short, long) in [("lat", "latitude"), ("lon", "longitude")] {
        if let Some(value) = input.get(long).cloned() {
            input.entry(short).or_insert(value);
        }
    }
    input.entry("hsys").or_insert(json!(0));
    let mut response = xuanyu_contract::reference_techniques::dispatch("reference/python/chart", &params)
        .expect("the original Python chart route is registered")?;
    let result = response.get_mut("Result").ok_or("Original chart response is missing")?.take();
    if let Some(error) = result.get("err") {
        return Err(error.as_str().map(str::to_owned).unwrap_or_else(|| error.to_string()));
    }
    Ok(result)
}

#[tauri::command]
fn pc_operation(request: Value) -> Result<Value, String> {
    let operation = request.get("operation").and_then(|v| v.as_str()).unwrap_or("astro.chart");
    let params = request.get("params").cloned().unwrap_or(json!({}));
    let now_str = chrono::Utc::now().to_rfc3339();
    let res = match operation {
        "astro.chart" => xuanyu_contract::calculation_endpoints::pc_astrology_chart(&params)?,
        "astro.analysis" => xuanyu_contract::calculation_endpoints::pc_analysis(&params)?,
        "astro.germany" => xuanyu_contract::calculation_endpoints::pc_germany(&params)?,
        "astro.relative.chart" => xuanyu_contract::astro_relative::relative_chart_flat(&params)
            .map_err(|error| format!("{error:?}"))?,
        "astro.relative" => xuanyu_contract::calculation_endpoints::pc_relative(&params)?,
        "calendar.jdn-date" => calendar_engine::compute_jdn_date_pc(&params)?,
        "calendar.jdn-num" => xuanyu_contract::calculation_endpoints::pc_jdn_num(&params)?,
        _ => return Err(format!("Unsupported native PC operation: {operation}")),
    };
    Ok(json!({
        "version": 1,
        "operation": operation,
        "input": params,
        "response": { "ResultCode": 0, "Result": res },
        "coreVersion": "xuanyu-rust-pc-0.3",
        "receivedAt": now_str
    }))
}

#[tauri::command]
fn get_backend_info() -> Result<Value, String> {
    Ok(json!({
        "engine": "tauri-rust-native",
        "version": "0.3.0",
        "platform": "native",
        "capabilities": [
            "xuanshi_rpc",
            "chart_rpc",
            "calculate_chart",
            "pc_operation",
            "bazi",
            "shusuan_canping_full_birth_and_verse_source_parity",
            "ziwei",
            "western",
            "india_prashna_rules",
            "india_tajaka",
            "fenzhi",
            "lingqijing",
            "tarot_reading_core",
            "tarot_meaning_core",
            "tarot_verdict_core",
            "tarot_opening_of_key",
            "tarot_timing_five_methods",
            "tarot_marseille_pair_reading",
            "tarot_lenormand_kipper_oracle36",
            "tarot_cartomancy_sibilla_oracle52",
            "tarot_continental_wirth_bota_egyptian",
            "tarot_etteilla_78_dual_significator",
            "tarot_etteilla_complete_native_report",
            "tarot_visconti_minchiate_historical",
            "tarot_complete_core_reading_envelope_and_report_overview",
            "tarot_original_report_detail_and_synthesis",
            "tarot_original_report_verdict_and_pairs",
            "tarot_original_core_report_birth_opening_single_full_text",
            "tarot_lenormand_kipper_complete_native_report",
            "tarot_cartomancy_sibilla_complete_native_report"
        ],
        // 机器可读 kind 能力表（单一真值 KIND_CAPABILITIES，见文件顶部说明）。
        // 前端 platform/nativeCapabilities.ts 是本表的同构镜像，一致性测试逐行比对。
        // 字段：kind / nativeBuild（calculate_chart 真实能建盘）/ endpoint（真实数据来源，
        // 纯前端计算或无需额外取数时为空串）/ offline（无后端环境本地 TS 引擎能否真实自算）。
        "kindCapabilities": KIND_CAPABILITIES.iter().map(|(kind, native_build, endpoint, offline)| json!({
            "kind": kind,
            "nativeBuild": native_build,
            "endpoint": endpoint,
            "offline": offline
        })).collect::<Vec<_>>(),
        // 仅由面板自算可达的 kind（未进建盘白名单但确有原生端点真实产出）。
        "nativePanelKinds": KIND_CAPABILITIES.iter()
            .filter(|(_, build, _, _)| !*build)
            .map(|(kind, _, _, _)| *kind)
            .collect::<Vec<_>>(),
        // 塔罗内部端点登记（T7）：有真实引擎与金标，但前端零消费者。
        // 这些不是「已交付能力」，不得对外宣称前端可用。
        "internalEndpoints": INTERNAL_TAROT_ENDPOINTS,
        // 只列真正尚无**完整** Rust 实现的技法（粗粒度）。
        // 逐 kind 的精确状态（建盘/面板/离线/无实现）以 kindCapabilities 为准；
        // 本清单沿用历史语义：包含「仅有部分分层」的技法（如 tarot 只到 reading、
        // qizheng 只有择日端点、shusuan 只覆盖邵子/河洛/参评/正传），不表示毫无实现。
        "pendingRustTechniques": [
            "liuren", "taiyi", "liuyao", "tarot", "fengshui",
            "qizheng", "planetarium", "tieban"
        ]
    }))
}

// Synchronous library dispatcher; IPC registers the asynchronous wrapper.
fn universal_backend_rpc(endpoint: String, payload: Option<Value>) -> Result<Value, String> {
    let p = payload.unwrap_or(Value::Null);
    let clean = endpoint.trim_start_matches('/');
    if let Some(result) = xuanyu_service::reference_techniques::dispatch(clean, &p) {
        let (status, result) = xuanyu_service::reference_techniques::envelope(clean, result);
        return if status < 400 { Ok(result) } else if clean.starts_with("reference/") {
            Err(json!({"httpStatus":status,"body":result}).to_string())
        } else {
            let error = if matches!(clean, "jdn/date" | "jdn/num" | "location/acgevent") {
                result.get("Result").or_else(|| result.get("message"))
            } else {
                result.get("message")
            };
            Err(error.and_then(Value::as_str).unwrap_or("原生参考查询失败").to_owned())
        };
    }

    // ── Tauri-only / envelope-divergent branches; remaining ~49 endpoints delegate to predictive_rpc ──
    match clean {
        c if c.starts_with("xuanshi") => {
            xuanshi::handle_xuanshi_rpc(c.trim_start_matches("xuanshi/"), &p)
        }
        "jieqi/24-real-swiss" => Ok(json!({
            "ResultCode": 0,
            "Result": xuanyu_contract::calendar_reference_api::fenzhi_year(&p)?,
            "completeOriginalJieqiAvailable": false
        })),
        "astroextra/analysis" => Ok(json!({
            "ResultCode": 0,
            "Result": astroextra_engine::analyze_chart(&p)?,
            "completeModuleAvailable": false
        })),
        "astroextra/ephemeris" => Ok(json!({
            "ResultCode": 0,
            "Result": astroextra_engine::build_ephemeris(&p)?,
            "completeModuleAvailable": false
        })),
        c if c.starts_with("indiaelectionscan/") => {
            let result = match c {
                "indiaelectionscan/scan" => xuanyu_india::india_election_scan::scan(&p),
                "indiaelectionscan/explain" => xuanyu_india::india_election_scan::explain_at(&p),
                _ => xuanyu_india::india_election_scan::conditiontypes(),
            };
            if result.get("err").is_some() {
                return Ok(json!({"ResultCode": -1, "Result": result}));
            }
            Ok(json!({"ResultCode": 0, "Result": result, "completeIndiaElectionScanAvailable": false}))
        }
        "astro/secondary-source" => Ok(json!({
            "ResultCode": 0,
            "Result": planetarium_astrodata_original::from_request(&p)?,
            "completeModuleAvailable": false
        })),
        "electionscan/scan" => match election_scan_engine::scan(&p) {
            Ok(result) => Ok(json!({"ResultCode": 0, "Result": result, "completeElectionScanAvailable": false})),
            Err(payload) => Ok(json!({"ResultCode": -1, "Result": payload, "completeElectionScanAvailable": false})),
        },
        "electionscan/conditiontypes" => Ok(json!({
            "ResultCode": 0,
            "Result": election_scan_engine::conditiontypes(),
            "completeElectionScanAvailable": false
        })),
        "electionscan/explain" => match election_scan_engine::explain(&p) {
            Ok(result) => Ok(json!({"ResultCode": 0, "Result": result, "completeElectionScanAvailable": false})),
            Err(payload) => Ok(json!({"ResultCode": -1, "Result": payload, "completeElectionScanAvailable": false})),
        },
        "india/prashna/full" => {
            let natal_owned = p.get("natal").is_none().then(|| india_kernel::compute_india_kernel(&p).ok()).flatten();
            let natal = p.get("natal").or(natal_owned.as_ref()).unwrap_or(&Value::Null);
            let result = india_prashna::compute_india_prashna(&p, natal, "");
            Ok(json!({"ResultCode": 0, "Result": result, "completePrashnaAvailable": result.is_some()}))
        }
        "india/chart" => Ok(json!({"ResultCode": 0, "Result": india_engine::compute_india_chart(&p)?})),
        "common/gong12gods" => {
            let catalog = auxiliary_gong12::gong12_catalog()?;
            Ok(json!({"ResultCode": 0, "Result": {
                "stars": catalog["stars"].clone(),
                "starSu": catalog["starSu"].clone(),
                "starTypeSu": catalog["starTypeSu"].clone(),
            }}))
        }
        "charts/calculate" => {
            let kind = p.get("kind").and_then(|v| v.as_str()).unwrap_or("astrology").to_string();
            let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("命盘").to_string();
            let params = p.get("params").cloned().unwrap_or(json!({}));
            calculate_chart(kind, name, params)
        }
        "predict/dice" => Ok(json!({"ResultCode": 0, "Result": xuanyu_western::dice_chart::compute(&p)?})),
        "pc/operations" => pc_operation(p),
        c if c != "chart3d" && (c.starts_with("chart") || c == "allowedcharts") => {
            chart_rpc(clean.to_string(), Some(p))
        }
        "liuyao/pan"
        | "liuren/full"
        | "fengshui/xuankong"
        | "fengshui/name-position"
        | "sanshi/united"
        | "astro_predictive_native"
        | "astroextra/progressions"
        | "predict/persianchart"
        | "persianchart"
        | "liureng/runyear"
        | "liureng_runyear"
        | "qizheng/moira"
        | "qizheng_moira" => Err(format!("Unsupported native endpoint: {clean}")),
        _ => {
            let (status, body) = xuanyu_contract::predictive_rpc::calculate(
                &json!({"endpoint": clean, "params": p}),
                xuanyu_contract::local_today_pub,
                || chrono::Utc::now().naive_utc(),
            );
            if status < 400 {
                Ok(body)
            } else if status == 403 {
                Err(format!("Unsupported native endpoint: {clean}"))
            } else {
                let fallback = if clean == "jieqi/season-real-swiss" {
                    "分至星盘计算失败"
                } else {
                    "原生计算失败"
                };
                Err(body["message"].as_str().unwrap_or(fallback).to_owned())
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(oauth_return::DesktopOAuthReturn::default())
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .setup(|app| {
            use tauri::Manager;
            let resource_directory = app.path().resource_dir()?;
            ephemeris::set_data_path(resource_directory.join("ephe"))?;
            // An explicit override is authoritative, including an empty value.
            if std::env::var_os("XUANYU_XUANSHI_DATA_DIR").is_none() {
                match xuanshi_runtime::prepare_resources(&resource_directory, &app.path().app_data_dir()?) {
                    Ok(directory) => std::env::set_var("XUANYU_XUANSHI_DATA_DIR", directory),
                    Err(message) => {
                        eprintln!("{message}");
                        native_commands::record_resource_error(message);
                    }
                }
            }
            if std::env::var_os("XUANYU_DIANJI_DATA_DIR").is_none() {
                match dianji_runtime::prepare_resources(&resource_directory, &app.path().app_data_dir()?) {
                    Ok(directory) => std::env::set_var("XUANYU_DIANJI_DATA_DIR", directory),
                    Err(message) => {
                        eprintln!("{message}");
                        native_commands::record_dianji_resource_error(message);
                    }
                }
            }
            let configured = std::env::var_os("XUANYU_DATA_DIR").filter(|value| !value.is_empty());
            #[cfg(any(target_os = "android", target_os = "ios"))]
            let directory = match configured {
                Some(path) => std::path::PathBuf::from(path),
                None => app.path().app_data_dir()?,
            };
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            let directory = configured.map(std::path::PathBuf::from)
                .unwrap_or_else(xuanyu_service::storage::default_data_dir);
            #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
            let directory = windows_updater::test_storage_directory(app)?.unwrap_or(directory);
            app.manage(portless_storage::NativeStorage::new(directory.join(xuanyu_service::storage::DB_FILE)));
            dianji_runtime::set_data_root(directory);

            // Older native releases accidentally installed the browser offline worker.
            // Its shell cache ignores query-bearing URLs, so use a fresh local startup
            // URL before the frontend unregisters that worker. The origin is unchanged.
            let mut window_config = app.config().app.windows.iter()
                .find(|window| window.label == "main")
                .cloned()
                .ok_or("main window configuration is missing")?;
            let timestamp = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_nanos();
            window_config.url = tauri::WebviewUrl::App(
                format!("index.html?native_shell={timestamp:x}-{}", std::process::id()).into(),
            );
            tauri::WebviewWindowBuilder::from_config(app, &window_config)?
                .on_web_resource_request(|request, response| {
                    let uri = request.uri();
                    let local_shell = matches!(uri.path(), "/" | "/index.html")
                        && ((uri.scheme_str() == Some("tauri") && uri.host() == Some("localhost"))
                            || (matches!(uri.scheme_str(), Some("http" | "https"))
                                && uri.host() == Some("tauri.localhost")));
                    if local_shell {
                        response.headers_mut().insert(
                            tauri::http::header::CACHE_CONTROL,
                            tauri::http::HeaderValue::from_static("no-store"),
                        );
                    }
                })
                .build()?;
            #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
            windows_updater::start(app);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            native_commands::xuanshi_rpc,
            native_commands::dianji_rpc,
            chart_rpc,
            calculate_chart,
            calculate_contract_chart,
            astro_predictive_native,
            pc_operation,
            get_backend_info,
            native_commands::open_github_authorization,
            native_commands::open_google_authorization,
            native_commands::open_discord_authorization,
            native_commands::open_qq_authorization,
            native_commands::open_linux_do_authorization,
            reserve_oauth_return,
            take_oauth_return,
            cancel_oauth_return,
            native_commands::universal_backend_rpc,
            portless_storage::local_storage_request,
            portless_storage::predict_pd_native,
            vault_bridge::vault_status,
            vault_bridge::vault_put_secret,
            vault_bridge::vault_get_secret,
            vault_bridge::vault_delete_secret,
            mcp_bridge::mcp_get_status,
            mcp_bridge::mcp_check_config,
            mcp_bridge::mcp_apply_config,
            mcp_bridge::mcp_open_config_dir,
            updater_bridge::updater_get_state,
            updater_bridge::updater_set_preferences,
            updater_bridge::updater_check_now,
            updater_bridge::updater_download_and_stage,
            updater_bridge::updater_install_staged
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[tauri::command]
fn reserve_oauth_return(
    state: tauri::State<'_, oauth_return::DesktopOAuthReturn>,
    token: String,
) -> Result<u16, &'static str> {
    if cfg!(mobile) {
        return Err("此应用版本使用浏览器确认码完成授权。");
    }
    state.reserve(token)
}

#[tauri::command]
fn take_oauth_return(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, oauth_return::DesktopOAuthReturn>,
    token: String,
) -> Result<Option<[String; 2]>, &'static str> {
    let receipt = state.take(&token)?;
    if receipt.is_some() {
        let _ = window.set_focus();
    }
    Ok(receipt)
}

#[tauri::command]
fn cancel_oauth_return(
    state: tauri::State<'_, oauth_return::DesktopOAuthReturn>,
    token: String,
) -> Result<(), &'static str> {
    state.cancel(&token)
}

/// 能力表单一真值的一致性测试（2026-10-18 T11/T7）。
///
/// 与 `web/tests/native-capability-consistency.test.ts` 配对：
/// 这里守「Rust 内部自洽 + 表说 true 就必须真能算」，那边守「Rust 表 ⇄ 前端表逐行一致」。
#[cfg(test)]
mod capability_registry_tests {
    use super::*;

    /// allowedcharts 的 true 集合必须**恰好**等于表里的 native_build 行。
    #[test]
    fn allowedcharts_true_set_equals_single_source_table() {
        let res = chart_rpc("allowedcharts".to_string(), None).expect("allowedcharts");
        let table = res["Result"].as_object().expect("Result object");
        let mut true_keys: Vec<String> = table
            .iter()
            .filter(|(_, v)| v.as_bool() == Some(true))
            .map(|(k, _)| k.clone())
            .collect();
        true_keys.sort();
        let mut build_keys: Vec<String> = KIND_CAPABILITIES
            .iter()
            .filter(|(_, build, _, _)| *build)
            .map(|(k, _, _, _)| (*k).to_string())
            .collect();
        build_keys.sort();
        assert_eq!(
            true_keys, build_keys,
            "allowedcharts 的 true 集合与 KIND_CAPABILITIES.native_build 不一致（能力表漂移）"
        );
        // false 侧也要在契约键集合里出现（否则前端读不到 key，无法区分「false」与「无此项」）。
        for (kind, build, _, _) in KIND_CAPABILITIES {
            assert!(
                table.contains_key(*kind),
                "allowedcharts 缺少能力表 kind `{kind}`（build={build}）"
            );
        }
    }

    /// 表本身：kind 唯一、空 endpoint 只有已登记的纯前端计算行。
    #[test]
    fn capability_table_is_unique_and_endpoints_documented() {
        let mut seen = std::collections::HashSet::new();
        for (kind, _, _, _) in KIND_CAPABILITIES {
            assert!(seen.insert(*kind), "KIND_CAPABILITIES 重复登记 kind: {kind}");
        }
        let mut empty: Vec<&str> = KIND_CAPABILITIES
            .iter()
            .filter(|(_, _, endpoint, _)| endpoint.is_empty())
            .map(|(kind, _, _, _)| *kind)
            .collect();
        empty.sort();
        assert_eq!(
            empty,
            vec!["profection"],
            "空 endpoint 行只能是「纯前端计算/由本命盘本地推算」的已登记 kind"
        );
    }

    /// 表说 native_build=true 的 kind，calculate_chart 必须真的能算（不能只在表上写着）。
    #[test]
    fn native_build_kinds_really_compute_through_calculate_chart() {
        let payload = json!({
            "date": "1987-09-04", "time": "23:48:51", "zone": "+05:30",
            "latitude": 28.66, "longitude": 121.43, "gender": "male", "cityName": "台州"
        });
        for (kind, build, endpoint, _) in KIND_CAPABILITIES {
            if !*build {
                continue;
            }
            assert_eq!(
                *endpoint, "calculate_chart",
                "建盘行 `{kind}` 的 endpoint 必须写 calculate_chart"
            );
            match calculate_chart((*kind).to_string(), "能力表一致性".to_string(), payload.clone()) {
                Ok(out) => {
                    assert_eq!(out["kind"], json!(*kind));
                    assert!(out["result"].is_object() || out["result"].is_string(),
                        "`{kind}` 返回空 result");
                }
                Err(err) => assert!(
                    !err.contains("not yet implemented"),
                    "能力表把 `{kind}` 标为可建盘，但 calculate_chart 明确拒绝：{err}"
                ),
            }
        }
    }

    /// 表说 false 的 kind 必须 fail-closed（不得悄悄返回示例盘）。
    #[test]
    fn non_build_kinds_fail_closed_through_calculate_chart() {
        let payload = json!({
            "date": "1987-09-04", "time": "23:48:51", "zone": "+05:30",
            "latitude": 28.66, "longitude": 121.43, "gender": "male"
        });
        for kind in ["tarot"] {
            assert!(!native_build_kind(kind), "`{kind}` 不应在建盘白名单");
            let err = calculate_chart(kind.to_string(), "fail-closed".to_string(), payload.clone())
                .expect_err(&format!("`{kind}` 无实现却返回了成功盘面"));
            assert!(err.contains("not yet implemented") || err.contains("INVALID"), "{kind}: {err}");
        }
    }

    /// get_backend_info 必须把同一张表机器可读地输出（前端据此派生，不再各写一份）。
    #[test]
    fn backend_info_exposes_the_same_kind_table() {
        let info = get_backend_info().expect("backend info");
        let rows = info["kindCapabilities"].as_array().expect("kindCapabilities array");
        assert_eq!(rows.len(), KIND_CAPABILITIES.len(), "kindCapabilities 行数与表不一致");
        for (i, (kind, build, endpoint, offline)) in KIND_CAPABILITIES.iter().enumerate() {
            let row = &rows[i];
            assert_eq!(row["kind"], json!(*kind));
            assert_eq!(row["nativeBuild"], json!(*build));
            assert_eq!(row["endpoint"], json!(*endpoint));
            assert_eq!(row["offline"], json!(*offline));
        }
        let panel: Vec<&str> = info["nativePanelKinds"]
            .as_array()
            .expect("nativePanelKinds")
            .iter()
            .filter_map(|v| v.as_str())
            .collect();
        for kind in ["heluo", "zhengchuan", "solararc"] {
            assert!(panel.contains(&kind), "nativePanelKinds 缺少 `{kind}`");
        }
        // 面板行不得混进建盘白名单（否则前端会去调 calculate_chart 并被拒绝）。
        let allowed = chart_rpc("allowedcharts".to_string(), None).expect("allowedcharts");
        for kind in panel {
            assert_eq!(allowed["Result"][kind], json!(false), "`{kind}` 是面板自算，不该在 allowedcharts 置 true");
        }
    }

    /// 数算路由（从 xuanyu-shusuan 迁移过来的壳级断言）：四派契约建盘真实成功，
    /// 尚未建盘的 kind 明确拒绝；allowedcharts 与能力表一致。
    #[test]
    fn shusuan_main_contracts_build_real_results_and_panel_kinds_fail_closed() {
        // 四派 kinastro 已由契约层逐字段还原（12/12 金标）：必须真实成功。
        for kind in ["shaozi", "tieban", "shusuan", "fendjing", "beiji", "nanji", "chunzi"] {
            let pan = calculate_chart(
                kind.into(),
                "契约实算".into(),
                json!({"date":"2003-11-28","time":"16:30:25","zone":"+08:00",
                    "latitude":28.6614,"longitude":121.4286,"gender":"male"}),
            )
            .unwrap_or_else(|error| panic!("{kind}: {error}"));
            assert!(pan["result"].is_object(), "{kind}: {pan}");
        }
        // 其余四法仍无原生建盘通道，继续显式拒绝。
        for kind in ["heluo", "zhengchuan"] {
            let failure = calculate_chart(
                kind.into(),
                "对齐失败须拒绝".into(),
                json!({"date":"2003-11-28","time":"16:30:25","zone":"+08:00",
                    "latitude":28.6614,"longitude":121.4286,"gender":"male"}),
            )
            .unwrap_err();
            assert!(failure.contains("not yet implemented"), "{kind}: {failure}");
        }
        let flags = chart_rpc("allowedcharts".into(), None).unwrap();
        assert_eq!(flags["Result"]["canping"], json!(true));
        for kind in ["fendjing", "beiji", "nanji", "chunzi"] {
            assert_eq!(flags["Result"][kind], json!(true));
        }
        for kind in ["shaozi", "tieban", "shusuan"] {
            assert_eq!(flags["Result"][kind], json!(true));
        }
    }

    /// 未接线的塔罗端点不得与前端消费端点重叠，且必须有实际路由。
    #[test]
    fn internal_tarot_endpoints_are_registered_and_served() {
        let consumed = [
            "tarot/complete-core-reading",
            "tarot/bota-full-report",
            "tarot/etteilla-full-report",
            "tarot/oracle36-full-report",
            "tarot/oracle52-full-report",
            "tarot/historical-full-report",
            "tarot/card-meaning",
            "tarot/verdict",
            "tarot/timing",
            "tarot/opening-of-key",
        ];
        assert_eq!(INTERNAL_TAROT_ENDPOINTS.len(), 6, "未接线端点应为 6 个");
        for endpoint in INTERNAL_TAROT_ENDPOINTS {
            assert!(!consumed.contains(endpoint), "`{endpoint}` 是前端消费端点，不该登记为 internal");
            // 只校验路由分支存在（参数缺失时报错属正常；「Unsupported native endpoint」才说明路由没了）。
            if let Err(err) = universal_backend_rpc((*endpoint).to_string(), Some(json!({}))) {
                assert!(
                    !err.contains("Unsupported native endpoint"),
                    "internal 端点 `{endpoint}` 没有路由分支：{err}"
                );
            }
        }
        let info = get_backend_info().expect("backend info");
        let advertised: Vec<&str> = info["internalEndpoints"]
            .as_array()
            .expect("internalEndpoints")
            .iter()
            .filter_map(|v| v.as_str())
            .collect();
        assert_eq!(advertised, INTERNAL_TAROT_ENDPOINTS.to_vec(), "自报的 internal 端点与常表不一致");
    }
}


#[cfg(test)]
mod uranian_pc_operation_tests {
    use super::pc_operation;
    use serde_json::json;

    #[test]
    fn uranian_pc_operation_uses_requested_coordinates() {
        let response = pc_operation(json!({"version":1, "operation":"astro.germany",
            "params":{"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00",
                "lat":"30n00", "lon":"120e00", "hsys":13, "zodiacal":1,
                "siderealAyanamsa":"raman", "mpCoord":"ra"}})).unwrap();
        assert_eq!(response["response"]["ResultCode"], 0);
        assert_eq!(response["response"]["Result"]["coordMidpoints"]["coord"], "ra");
        assert!(response["response"]["Result"]["coordMidpoints"]["midpoints"]
            .as_array().is_some_and(|rows| !rows.is_empty()));
        assert!(pc_operation(json!({"operation":"astro.germany", "params":{}})).is_err());
    }
}

#[cfg(test)]
mod relative_pc_operation_tests {
    use super::pc_operation;
    use serde_json::json;

    #[test]
    fn relationship_operations_use_chart_options_and_reject_missing_inputs() {
        let inner = json!({"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"});
        let outer = json!({"date":"1987/03/15", "time":"12:00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19"});
        for relative in [1, 2] {
            let response = pc_operation(json!({"version":1, "operation":"astro.relative", "params":{
                "relative":relative, "hsys":9, "zodiacal":0, "termsVariant":1,
                "inner":inner, "outer":outer
            }})).unwrap();
            let result = &response["response"]["Result"];
            let chart = if relative == 1 { result } else { &result["outer"] };
            assert_eq!(chart["chart"]["houses"].as_array().unwrap().len(), 12);
            let sun = chart["chart"]["objects"].as_array().unwrap().iter().find(|item| item["id"] == "Sun").unwrap();
            assert_eq!(sun["dignities"]["term"], if relative == 1 { "Venus" } else { "Mercury" });
        }
        let response = pc_operation(json!({"version":1, "operation":"astro.relative.chart", "params":{
            "date":"1988-08-08", "time":"00:00", "zone":"+08:00", "lat":"26n04", "lon":"119e19", "hsys":1
        }})).unwrap();
        assert_eq!(response["response"]["Result"]["chart"]["houses"].as_array().unwrap().len(), 12);
        assert!(pc_operation(json!({"operation":"astro.relative", "params":{"relative":1}})).is_err());
        assert!(pc_operation(json!({"operation":"astro.relative.chart", "params":{}})).is_err());
        let mut malformed = inner.clone();
        malformed["date"] = json!(19900101);
        assert!(pc_operation(json!({"operation":"astro.relative", "params":{
            "relative":2, "inner":malformed, "outer":outer
        }})).is_err());
        assert!(pc_operation(json!({"operation":"astro.relative.chart", "params":{
            "date":"1990/01/01", "time":"12:00", "zone":0, "lat":0, "lon":0
        }})).is_ok());
    }
}
