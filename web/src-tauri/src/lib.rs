#![recursion_limit = "256"]

mod xuanshi_runtime;
mod native_commands;
mod oauth_return;

// M1 迁移：以下模块已搬入 horosa-core；壳保留同名别名，既有 `crate::<module>` 路径不变。
pub use horosa_core::{
    qimen_bagong_tables, taiyi_duanfa, taiyi_engine, taiyi_geju, taiyi_nayin, taiyi_school,
    taiyi_shuli, taiyi_tables, xuanshi, ziwei_engine,
};

/// Western natal foundation now lives in `horosa-western` (M1); legacy paths
/// `crate::astro_engine` / `horosa_lib::western_lots` stay valid.
pub use horosa_western::{
    acg_engine, astro_direction_swiss_original, astro_engine, astro_predictive_original,
    astroextra_engine, chart3d_legacy, qizheng_election_mansion, western_lots, western_objects,
    western_time_lords,
};
/// Qizheng natal/election now lives in `horosa-qizheng` (M1).
pub use horosa_qizheng::{
    qizheng_election_dynamic, qizheng_election_explain, qizheng_election_interval,
    qizheng_election_rows, qizheng_election_snapshot, qizheng_natal,
};
/// Bazi foundation now lives in `horosa-bazi` (M1); legacy paths stay valid.
pub use horosa_bazi::{
    auxiliary_gong12, calendar_engine, bazi_analysis, bazi_calendar, bazi_columns, bazi_interpretation,
    bazi_lunar, bazi_ui, traditional_solar_terms,
};
pub use horosa_western::{
    astro_primary_direction_original, astro_primary_event_chart, astro_primary_sky_geometry,
    astro_primary_poles_original,
    astro_term_distributions_original,
};
/// Swiss Ephemeris now lives in `horosa-ephe` (L0b). Keep the legacy
/// `crate::ephemeris::*` / `horosa_lib::ephemeris::*` surface as a re-export.
pub mod ephemeris {
    pub use horosa_ephe::*;
}
/// Chart parameter identities now live in `horosa-ephe`; keep the legacy path.
pub mod chart_parameters {
    pub use horosa_ephe::chart_parameters::*;
}
/// 天星择日扫描与西洋古典/派生技法已搬入 horosa-western（M1）；壳保留同名别名，
/// 既有 `crate::election_scan_*` / `crate::western_*` 路径不变。
pub use horosa_western::{
    election_scan_engine, election_scan_ext_leaves, election_scan_leaves, election_scan_support,
    western_classical_degrees, western_six_techniques,
};
/// 七政古法（Guolao）已搬入 horosa-qizheng（M1）；壳保留同名别名。
pub use horosa_qizheng::qizheng_guolao_ancient;
/// 原版次级源码核（太乙/风水/奇门）与天文馆 astrodata 源码核已搬入
/// horosa-secondary；壳保留 `crate::<module>` 旧路径。
pub use horosa_secondary::{planetarium_astrodata_original, secondary_source_kernels};
/// 策天/飞宫/皇极/节气卜术已搬入 horosa-cnyibu（M1）；壳保留同名别名，
/// 既有 `crate::<module>` 路径不变。
pub use horosa_cnyibu::{
    cetian_full_chart, cetian_natal, cetian_yiyu, feigong_original_native, feigong_snapshot_native,
    guice_full_remainder, guice_full_snapshot, guice_source_engine, guice_source_qigua,
    guice_xiaoliuren_source, jieqi_cnyibu_original,
};
/// Qimen native engine now lives in `horosa-qimen` (M1).
pub use horosa_qimen::{
    qimen_bagong_native, qimen_core_contract, qimen_fa_p1_original, qimen_fa_p3_original,
    qimen_jinhan_native, qimen_native_birth, qimen_native_exegesis, qimen_native_options,
    qimen_native_pan, qimen_native_planes, qimen_native_shensha, qimen_native_shike,
    qimen_native_snapshot, qimen_native_yuanju, qimen_settings_source, qimen_standard_snapshot,
};

/// Indian astrology kernels now live in `horosa-india` (M1).
pub use horosa_india::{
    india_annual, india_ayurdaya, india_basics, india_dasha, india_engine, india_extended_dasha,
    india_graha_dasha, india_kernel, india_kp_muhurta, india_natal, india_prashna,
    india_prashna_rules, india_primitives, india_rasi_dasha, india_rectification_event,
    india_rectification_rules, india_rectification_scan, india_strengths, india_tajaka_pure,
    india_transit, india_varga, india_virtual_points, india_yogas,
};
// 数算六派已搬入 horosa-shusuan；壳保留同名别名，既有 `crate::shusuan_*` 路径不变。
pub use horosa_shusuan::{
    shusuan_canping, shusuan_heluo, shusuan_heluo_birth, shusuan_heluo_judgement,
    shusuan_heluo_solar_term, shusuan_shaozi_foundations, shusuan_shaozi_natal,
    shusuan_zhengchuan_dading, shusuan_zhengchuan_liuqin,
};
#[cfg(test)]
mod bazi_ui_command_parity_tests;
pub use horosa_western::chart3d_state;
pub mod metaphysics_engine;
mod portless_storage;
// 太乙神数（原版前端 `web/src/platform/taiyi/*` 的 Rust 逐字移植，金标驱动）：
// tables/geju/engine/shuli/duanfa/school/nayin 已搬入 horosa-core；其余仍按原版 1 文件 1 模块。
pub mod taiyi_snapshot;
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

// Synchronous compatibility helper; IPC registers native_commands::xuanshi_rpc.
#[allow(dead_code)]
fn xuanshi_rpc(action: String, payload: Option<Value>) -> Result<Value, String> {
    let p = payload.unwrap_or(Value::Null);
    xuanshi::handle_xuanshi_rpc(&action, &p)
}

#[tauri::command]
fn chart_rpc(action: String, payload: Option<Value>) -> Result<Value, String> {
    let p = payload.unwrap_or(Value::Null);
    // 数算六派与 bazi/flow-gods 的单一路由在 horosa-shusuan；桌面壳只做委托，
    // HTTP `/api/v1/chart-rpc` 调同一函数，避免两套分支漂移。
    if horosa_shusuan::supports_chart_rpc(&action) {
        return horosa_shusuan::chart_rpc(&action, Some(p));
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
        // 两条历史调用口都要可达；同一 horosa_western 实现，不复制算法。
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
                "astrology" | "natal" | "pc-astro-natal" => astro_engine::compute_western_chart(&params)?,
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
        "ephemeris" | "ephemeris_events" | "ephemeris_observations" | "transit_window"
        | "progressions" | "jaynesprog" | "agepoint" | "michon" | "neroman" | "bezzafigure" | "jayprofection" | "timelords" | "chartdetails"
        | "great_conjunctions" | "planet_cycles"
        | "barbault" | "eclipse_detail" | "harmonic" | "draconic" | "chart13" | "chart12"
        | "relocation" | "relative_score" | "relative_score_auto" | "relative_compare"
        | "transformchart" | "zodiacsystems" | "zhufang" | "babylontables" | "mundanecycles" =>
            astro_direction_swiss_original::calculate(&method, &params),
        "planetary_arc" => horosa_contract::astro_predictive::arc_native(&params,true)
            .map_err(|e|format!("{e:?}")),
        "solar_arc" => horosa_contract::astro_predictive::arc_native(&params,false)
            .map_err(|e|format!("{e:?}")),
        "transits" => horosa_contract::astro_predictive::givenyear(&params)
            .map_err(|e|format!("{e:?}")),
        "profection" => horosa_contract::astro_predictive::profection_native(&params)
            .map_err(|e|format!("{e:?}")),
        "persianchart" => horosa_contract::astro_predictive::persianchart(&params)
            .map_err(|e|format!("{e:?}")),
        "term_distributions" => astro_term_distributions_original::compute(&params),
        "returns" => horosa_contract::astro_predictive::return_timeline(&params)
            .map_err(|e| format!("{e:?}")),
        "solar_lunar_return" => horosa_contract::astro_predictive::return_native(&params)
            .map_err(|e| format!("{e:?}")),
        "pd_sky_geometry" => astro_primary_sky_geometry::compute(&params),
        "pd_poles" => astro_primary_poles_original::compute(&params),
        "primary_directed_chart" => {
            if params.get("eventArc").is_none() && params.get("datetime").is_some() {
                horosa_contract::astro_predictive::primary_directed_chart(&params)
                    .map_err(|e| format!("{e:?}"))
            } else {
                astro_primary_event_chart::compute(&params)
            }
        },
        "primary_direction" => astro_primary_direction_original::compute(&params),
        _ => astro_predictive_original::calculate(&method, &params),
    }
}

/// 供 horosa-engine / server-rs 复用（tauri command 本身保持私有，避免宏命名冲突）。
pub fn calculate_chart_public(kind: String, name: String, params: Value) -> Result<Value, String> {
    calculate_chart(kind, name, params)
}

/// `calculate_chart` 实际路由覆盖的 kind 集合（BFF 501 NOT_MIGRATED 判定的单一真值）。
/// 与下方 `calculate_chart` 的 match 保持同步：显式分支 + `compute_traditional` 已实现者。
pub fn is_native_chart_kind(kind: &str) -> bool {
    match kind {
        "bazi" | "ziwei" | "astrology" | "natal" | "pc-astro-natal" | "india" | "canping" | "shaozi" | "tieban" | "shusuan" => true,
        other => metaphysics_engine::traditional_kind_supported(other),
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
    let validated = horosa_contract::validate(&request).map_err(|e| format!("{e:?}"))?;
    let result = horosa_contract::calculate_legacy(&validated).map_err(|e| format!("{e:?}"))?;
    Ok(json!({
        "kind": kind, "name": name, "params": params,
        "coreVersion": "horosa-rust-contract", "result": result,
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
                "astrology" | "natal" | "pc-astro-natal" => astro_engine::compute_western_chart(&normalized)?,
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
                    let validated = horosa_contract::validate(&request)
                        .map_err(|error| format!("{error:?}"))?;
                    horosa_contract::calculate_legacy(&validated)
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
        "coreVersion": "horosa-rust-core-0.3",
        "result": final_res,
        "calculatedAt": now_iso
    }))
}

#[tauri::command]
fn pc_operation(request: Value) -> Result<Value, String> {
    let operation = request.get("operation").and_then(|v| v.as_str()).unwrap_or("astro.chart");
    let params = request.get("params").cloned().unwrap_or(json!({}));
    let now_str = chrono::Utc::now().to_rfc3339();

    // 原生引擎实时推算
    match operation {
        "astro.chart" => {
            // Match the local service's PC channel: this preserves the full
            // classical chart and selected sidereal parameters on every host.
            let mut res = horosa_contract::kinds::c_python_core::astrology::astrology_flat(&params)
                .map_err(|error| format!("{error:?}"))?;
            horosa_ephe::java_json::chart_result(&mut res);
            Ok(json!({
                "version": 1,
                "operation": operation,
                "input": params,
                "response": {
                    "ResultCode": 0,
                    "Result": res
                },
                "coreVersion": "horosa-rust-pc-0.3",
                "receivedAt": now_str
            }))
        },
        "astro.analysis" => {
            let res = horosa_western::astroextra_java::analyze_chart(&params)?;
            Ok(json!({
                "version": 1, "operation": operation, "input": params,
                "response": {"ResultCode": 0, "Result": res},
                "coreVersion": "horosa-rust-pc-0.3", "receivedAt": now_str
            }))
        },
        "astro.germany" => {
            let res = horosa_contract::kinds::c_python_core::germany::germany_flat(&params)
                .map_err(|error| format!("{error:?}"))?;
            Ok(json!({
                "version": 1, "operation": operation, "input": params,
                "response": {"ResultCode": 0, "Result": res},
                "coreVersion": "horosa-rust-pc-0.3", "receivedAt": now_str
            }))
        },
        "astro.relative.chart" => {
            let res = horosa_contract::astro_relative::relative_chart_flat(&params)
                .map_err(|error| format!("{error:?}"))?;
            Ok(json!({
                "version": 1, "operation": operation, "input": params,
                "response": {"ResultCode": 0, "Result": res},
                "coreVersion": "horosa-rust-pc-0.3", "receivedAt": now_str
            }))
        },
        "astro.relative" => {
            let res = match params.get("relative").and_then(Value::as_i64) {
                Some(1) => horosa_contract::kinds::c_python_core::composite::composite_flat(&params),
                Some(2) => horosa_contract::kinds::c_python_core::synastry::synastry_flat(&params),
                _ => return Err("只支持组合盘或影响盘".into()),
            }.map_err(|error| format!("{error:?}"))?;
            Ok(json!({
                "version": 1, "operation": operation, "input": params,
                "response": {"ResultCode": 0, "Result": res},
                "coreVersion": "horosa-rust-pc-0.3", "receivedAt": now_str
            }))
        },
        "calendar.jdn-date" | "calendar.jdn-num" => {
            let result = if operation == "calendar.jdn-date" {
                calendar_engine::compute_jdn_date_pc(&params)?
            } else {
                calendar_engine::compute_jdn_num(&params)?
            };
            Ok(json!({
                "version": 1,
                "operation": operation,
                "input": params,
                "response": {
                    "ResultCode": 0,
                    "Result": result
                },
                "coreVersion": "horosa-rust-pc-0.3",
                "receivedAt": now_str
            }))
        },
        _ => Err(format!("Unsupported native PC operation: {operation}"))
    }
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
    if let Some(result) = horosa_service::reference_techniques::dispatch(clean, &p) {
        let (status, result) = horosa_service::reference_techniques::envelope(clean, result);
        return if status < 400 { Ok(result) } else if clean.starts_with("reference/") {
            Err(json!({"httpStatus":status,"body":result}).to_string())
        } else {
            let error = if matches!(clean, "jdn/date" | "jdn/num") {
                result.get("Result").or_else(|| result.get("message"))
            } else {
                result.get("message")
            };
            Err(error.and_then(Value::as_str).unwrap_or("原生参考查询失败").to_owned())
        };
    }

    // ── 塔罗端点归属（2026-10-18 T7 定案） ──
    // 报告入口见 starqueNativeContract；细粒度入口见 nativeFineGrained。
    // 未被界面消费的端点在 INTERNAL_TAROT_ENDPOINTS 中登记。
    if clean == "mingother/cetian/ai-mount" {
        let result = horosa_contract::cetian_mount::compute(&p)?;
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "mingother/xianqin/main" {
        let result = horosa_contract::kinds::b_vendor_python::xianqin::xianqin_native(&p)
            .map_err(|error| match error {
                horosa_contract::ContractError::InvalidInput => "演禽主命盘需要有效的日期、时间、时区和性别".to_string(),
                horosa_contract::ContractError::Engine(message) => message,
            })?;
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "mingother/tieban/main" {
        let result = horosa_contract::kinds::b_vendor_python::tieban::tieban_native(&p)
            .map_err(|error| match error {
                horosa_contract::ContractError::InvalidInput => "铁板主盘的出生资料、四柱或亲属年份无效".to_string(),
                horosa_contract::ContractError::Engine(message) => message,
            })?;
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "tarot/oracle52-full-report" {
        let result=horosa_tarot::tarot_oracle52_report::native_oracle52_full_report(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/oracle36-full-report" {
        let result=horosa_tarot::tarot_oracle36_report::native_oracle36_full_report(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/complete-core-reading" {
        let result=horosa_tarot::tarot_reading_envelope::native_full_envelope(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/bota-full-report" {
        // BOTA is CORE78 + nameKey rws in the original, so it uses the full
        // buildReading/reportText path rather than a reading-only endpoint.
        let result=horosa_tarot::tarot_bota_report::native_bota_full_report(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":true}))
    } else if clean == "tarot/historical-full-report" {
        let result=horosa_tarot::tarot_historical_report::native_historical_full_report(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"fullReadingAvailable":true}))
    } else if clean == "tarot/historical-reading" {
        let result=horosa_tarot::tarot_historical_engine::historical_reading(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/etteilla-full-report" {
        let result=horosa_tarot::tarot_etteilla_report::native_etteilla_full_report(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"fullReadingAvailable":false}))
    } else if clean == "tarot/etteilla-reading" {
        // internal：无前端消费者（埃特拉页签只走 etteilla-full-report）。
        let result=horosa_tarot::tarot_etteilla_engine::etteilla_reading(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/continental-reading" {
        let result=horosa_tarot::tarot_continental_engine::continental_reading(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/oracle52-reading" {
        // internal：无前端消费者（西比拉/扑克只走 oracle52-full-report）。
        let result=horosa_tarot::tarot_oracle52_engine::compute_oracle52_reading(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/oracle36-reading" {
        // internal：无前端消费者（雷诺曼/基普只走 oracle36-full-report）。
        let result=horosa_tarot::tarot_oracle36_engine::compute_oracle36_reading(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/marseille-pairs" {
        // internal：「对读」页签由 full-report 内含，无独立取数。
        let result=horosa_tarot::tarot_pair_engine::compute_native_pair_reading(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
           "fullReadingAvailable":false}))
    } else if clean == "tarot/timing" {
        // internal：timing 页签由 full-report 内含，无独立取数。
        let result=horosa_tarot::tarot_timing_engine::compute_native_timing(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"fullReadingAvailable":false}))
    } else if clean == "tarot/opening-of-key" {
        // internal：「开钥」页签由 complete-core-reading 随报告产出，无独立消费者。
        let result=horosa_tarot::tarot_opening_engine::compute_opening_of_key(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/card-meaning" {
        // internal：单卡释义由 complete-core-reading 的 cardMeanings 提供。
        let result = horosa_tarot::tarot_meaning_engine::compute_card_meaning(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"fullReadingAvailable":false}))
    } else if clean == "tarot/verdict" {
        // internal：定局由 complete-core-reading 的 verdicts 段提供（本端点供金标对照）。
        horosa_tarot::tarot_verdict_engine::compute_tarot_verdict(&p)
    } else if clean == "tarot/reading-core" {
        // internal：单卡读取全链未接前端（前端只用 full-report/complete-core-reading）。
        let result = horosa_tarot::tarot_draw_engine::compute_tarot_reading_core(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean == "tarot/spread-draw" {
        // internal：抽牌层由 complete-core-reading 的 draws 提供。
        let result = horosa_tarot::tarot_draw_engine::compute_tarot_spread_draw(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "fullReadingAvailable":false}))
    } else if clean.starts_with("xuanshi") {
        let action = clean.trim_start_matches("xuanshi/").to_string();
        xuanshi::handle_xuanshi_rpc(&action, &p)
    } else if clean == "mingother/cetian/full-chart" {
        let result=cetian_full_chart::compute(&p)?;
        let complete=result.get("completeCetianAvailable").and_then(Value::as_bool).unwrap_or(false);
        Ok(json!({"ResultCode":0,"Result":result,"completeCetianAvailable":complete}))
    } else if clean == "mingother/cetian/lunar-core" {
        let result=cetian_natal::lunar_core(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeCetianAvailable":false}))
    } else if clean == "mingother/cetian/natal-core" {
        let method=p["sourceMethod"].as_str().or_else(||p["method"].as_str()).ok_or("Original Cetian natal method missing")?;
        let result=cetian_natal::compute(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeCetianAvailable":false}))
    } else if clean == "mingother/cetian/yiyu" {
        let method=p["method"].as_str().ok_or("Original Cetian method missing")?;
        let result=cetian_yiyu::compute(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeCetianAvailable":false}))
    } else if clean == "jieqi/24-real-swiss" {
        let result=traditional_solar_terms::compute_solar_terms(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeOriginalJieqiAvailable":false}))
    } else if clean == "lingqijing/pan" {
        // 灵棋经 seed/counts/faces 为前端投掷参数，独立端点原样透传。
        let result=horosa_qimen::lingqi_engine::compute_lingqi(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeLingqiAvailable":false}))
    } else if clean == "jieqi/season-real-swiss" {
        let (status, result) = horosa_service::fenzhi_season::calculate(&p);
        if status == 200 { Ok(result) } else {
            Err(result["message"].as_str().unwrap_or("分至星盘计算失败").to_owned())
        }
    } else if clean == "dunjia/native-five-families-from-birth" {
        // 真正从公历日期与瑞士/原历法Rust数据取节气/四柱；绝不代表全部判读已齐。
        let result=qimen_native_birth::calculate_birth(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"nativeFiveFamiliesBirthToJuAndNinePalaces":true,
            "fullQimenModuleAvailable":false}))
    } else if clean == "dunjia/native-five-families-composed" {
        let result=qimen_native_planes::from_source_calendar(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
          "nativeFivePublicFamiliesYuanJuAndNinePalacesAvailable":true,
          "fullQimenModuleAvailable":false}))
    } else if clean == "dunjia/native-nine-planes" {
        // 真 Rust 逐宫演算：必须有已经校验的原版阴阳定局/主柱输入；
        // 不返回整套出生日历及格局，不能冒充奇门一级模块已交付。
        let result=qimen_native_planes::calculate(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"nativeNinePalaceCoreAvailable":true,
          "fullQimenModuleAvailable":false}))
    } else if clean == "dunjia/settings-source-native" {
        let result=qimen_settings_source::rpc(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"fullQimenModuleAvailable":false}))
    } else if clean == "dunjia/fa-p1-original-native" {
        let result=qimen_fa_p1_original::compute(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"fullQimenModuleAvailable":false}))
    } else if clean == "fengshui/three-original-native" {
        let result=horosa_western::fengshui_three_native::compute(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeFengshuiModuleAvailable":false}))
    } else if clean == "cnyibu/feigong-original-native" {
        let result=feigong_original_native::compute(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean == "cnyibu/guice-full-pan-native" {
        let result=guice_full_remainder::calculate(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean == "cnyibu/guice-complete-native" {
        let result=guice_source_engine::calculate(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean == "cnyibu/interpretation-history" {
        let result=guice_xiaoliuren_source::calculate(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean == "trad/source-multi" {
        let result=jieqi_cnyibu_original::calculate(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean == "astroextra/analysis" {
        // 原版路由 /astroextra/analysis → AstroExtraController → astroextra.analyze_chart
        // （detect_patterns / almuten / 恒星命中 / 古典格局 / 行星时 / 埃及天狼偕日升 / 巴比伦距星）。
        let result = astroextra_engine::analyze_chart(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean == "astroextra/ephemeris" {
        // 原版路由 /astroextra/ephemeris → astroextra.build_ephemeris
        // （逐日行 / 入座 / 留驻 / 朔望 / 日月食 / 行运触发 / 升落 / 现象 / 偕日）。
        let result = astroextra_engine::build_ephemeris(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean.starts_with("indiaelectionscan/") {
        // 原版 /indiaelectionscan/{scan,explain,conditiontypes}（horosa-india 逐函数移植）。
        let result = match clean {
            "indiaelectionscan/scan" => horosa_india::india_election_scan::scan(&p),
            "indiaelectionscan/explain" => horosa_india::india_election_scan::explain_at(&p),
            _ => horosa_india::india_election_scan::conditiontypes(),
        };
        if result.get("err").is_some() {
            return Ok(json!({"ResultCode":-1,"Result":result}));
        }
        Ok(json!({"ResultCode":0,"Result":result,"completeIndiaElectionScanAvailable":false}))
    } else if clean == "location/acg" {
        // 原版路由 /location/acg → AcgController.chart() → AstroHelper.getAcg →
        // astropy/astrostudy/acg/ACGraph.py（flatlib + Swiss Ephemeris）。参数即原版
        // ACGraph(data) 的请求包；返回其 compute() 原样结果（线几何全部真算）。
        let result = acg_engine::compute(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeAcgAvailable":false}))
    } else if clean == "location/acgpoint" {
        // 原版 AcgSrv.acgpoint：ACGraph(data).pointReport(float(clickLat), float(clickLon),
        // orb 默认 2.0, hsys 默认 'whole')。
        let click_lat = acg_engine::float_arg(&p, "clickLat").ok_or("acgpoint 需要 clickLat")?;
        let click_lon = acg_engine::float_arg(&p, "clickLon").ok_or("acgpoint 需要 clickLon")?;
        let orb = acg_engine::float_arg(&p, "orb").unwrap_or(2.0);
        let hsys = p.get("hsys").and_then(Value::as_str).unwrap_or("whole").to_string();
        let result = acg_engine::point_report(&p, click_lat, click_lon, orb, &hsys)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeAcgAvailable":false}))
    } else if clean == "location/acgevent" {
        // 原版 AcgSrv.acgevent：kind/direction/fromDate(→julday(date,12:00 UT)，缺省
        // 2026/01/01 0h)/zone；findMundaneEvent 后 revjul(jd+zone_hours/24) 回本命时区钟面(T-49)。
        let kind = p.get("kind").and_then(Value::as_str).unwrap_or("solar_eclipse");
        let direction = p.get("direction").and_then(Value::as_str).unwrap_or("next");
        let from_date = p
            .get("fromDate")
            .and_then(Value::as_str)
            .unwrap_or("")
            .replace('-', "/");
        let parts: Vec<i64> = from_date.split('/').filter_map(|s| s.trim().parse().ok()).collect();
        let jd0 = if parts.len() == 3 {
            crate::ephemeris::julian_day(parts[0] as i32, parts[1] as u32, parts[2] as u32, 12.0, true)
        } else {
            crate::ephemeris::julian_day(2026, 1, 1, 0.0, true)
        };
        let session = crate::ephemeris::EphemerisSession::new(None)?;
        let Some(jd) = acg_engine::find_mundane_event(&session, kind, jd0, direction) else {
            return Ok(json!({"ResultCode":0,"Result":{"err":"not found"},"completeAcgAvailable":false}));
        };
        let zone_hours = acg_engine::zone_to_hours(p.get("zone"));
        let (y, m, d, h) = crate::ephemeris::reverse_julian_day(jd + zone_hours / 24.0, true);
        let mut hh = h as i64;
        let mut mi = ((h - hh as f64) * 60.0) as i64;
        let mut ss = (((h - hh as f64) * 60.0 - mi as f64) * 60.0).round() as i64;
        if ss >= 60 { ss -= 60; mi += 1; }
        if mi >= 60 { mi -= 60; hh += 1; }
        let zone_out = if zone_hours != 0.0 {
            p.get("zone").cloned().unwrap_or(json!("+00:00"))
        } else {
            json!("+00:00")
        };
        Ok(json!({"ResultCode":0,"Result":{
            "kind": kind,
            "jd": (jd * 1e6).round() / 1e6,
            "date": format!("{}/{:02}/{:02}", y, m, d),
            "time": format!("{:02}:{:02}:{:02}", hh, mi, ss),
            "zone": zone_out,
        },"completeAcgAvailable":false}))
    } else if clean == "astro/secondary-source" {
        let result=planetarium_astrodata_original::from_request(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
    } else if clean == "secondary/source-kernels" {
        let result=secondary_source_kernels::from_request(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeTechniqueAvailable":false}))
    } else if clean == "qizheng/election/minute-rows" {
        let result=qizheng_election_rows::compute(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeQizhengElectionScanAvailable":false}))
    } else if clean == "qizheng/election/mansion-kernel" {
        let op=p["op"].as_str().ok_or("Original qizheng mansion op missing")?;
        let result=qizheng_election_mansion::compute(op,&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeQizhengElectionScanAvailable":false}))
    } else if clean == "qizheng/election/explain-at" {
        let result=qizheng_election_dynamic::explain_at(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeQizhengElectionScanAvailable":false}))
    } else if clean == "qizheng/election/scan-partial" {
        let result=qizheng_election_dynamic::scan(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeQizhengElectionScanAvailable":false}))
    } else if clean == "qizheng/election/interval-kernel" {
        let method=p["method"].as_str().ok_or("Election interval method missing")?;
        let result=qizheng_election_interval::compute(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeQizhengElectionScanAvailable":false}))
    } else if clean == "qizheng/election/snapshot" {
        let method=p["method"].as_str().ok_or("Seven-body election leaf method missing")?;
        let result=qizheng_election_snapshot::compute(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completeQizhengElectionScanAvailable":false}))
    } else if clean == "qizheng/natal" {
        // 七政本命（Moira）step1：原版 kinastro `astro/qizheng/calculator.py::compute_chart`
        // 的真实黄经/黄纬/逆行 + 三套原版宿界 + 十二宫 + 立命，回包自报 source/ayanamsa/
        // houseSystem/jd/mansionSystem。神煞与四柱已按原版算法真实交付；庙旺/化曜/格局/大限
        // 仍属未交付段，故完整标志由引擎自报（当前为 false），前端对其余字段显式「未取数」。
        let result = qizheng_natal::compute(&p)?;
        let complete = result
            .get("completeQizhengNatalAvailable")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        Ok(json!({"ResultCode":0,"Result":result,
            "completeQizhengNatalAvailable":complete}))
    } else if clean == "electionscan/scan" {
        // 原版路由 POST /electionscan/scan → ElectionScanSrv.scan → astrostudy.election_scan.scan。
        // 结构化错误按原版语义以 ResultCode=-1 + Result={'err','detail'} 回包。
        match election_scan_engine::scan(&p) {
            Ok(result) => Ok(json!({"ResultCode":0,"Result":result,
                "completeElectionScanAvailable":false})),
            Err(payload) => Ok(json!({"ResultCode":-1,"Result":payload,
                "completeElectionScanAvailable":false})),
        }
    } else if clean == "electionscan/conditiontypes" {
        // 原版 GET /electionscan/conditiontypes → 已实现条件类型集合（哨兵的运行时孪生）。
        Ok(json!({"ResultCode":0,"Result":election_scan_engine::conditiontypes(),
            "completeElectionScanAvailable":false}))
    } else if clean == "electionscan/explain" {
        // 原版 POST /electionscan/explain → election_scan.explain（单时刻逐叶判读）。
        match election_scan_engine::explain(&p) {
            Ok(result) => Ok(json!({"ResultCode":0,"Result":result,
                "completeElectionScanAvailable":false})),
            Err(payload) => Ok(json!({"ResultCode":-1,"Result":payload,
                "completeElectionScanAvailable":false})),
        }
    } else if clean == "qizheng/guolao/compute" {
        let method=p["method"].as_str().ok_or("Guolao method missing")?;
        let value=qizheng_guolao_ancient::compute(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":value,"completeQizhengAvailable":false}))
    } else if clean == "western/classical/compute" {
        let method=p["method"].as_str().ok_or("Western classical method missing")?;
        let result=if method=="all"{
            western_classical_degrees::compute_all(&p)?
        }else{
            western_classical_degrees::compute(method,&p)?
        };
        Ok(json!({"ResultCode":0,"Result":result,
            "completeWesternClassicalAvailable":false}))
    } else if clean == "western/derived/compute" {
        let method=p["method"].as_str().ok_or("Western derived method missing")?;
        let result=western_six_techniques::compute(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "completeWesternDerivedAvailable":false}))
    } else if clean == "western/timing/compute" {
        let method=p["method"].as_str().ok_or("Western time lord technique method missing")?;
        let value=western_time_lords::compute_western_time_lord(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":value,
            "completeWesternTimingAvailable":false}))
    } else if clean == "india/rectification/scan" {
        let result=india_rectification_scan::rectify_scan(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "completeRectificationAvailable":true}))
    } else if clean == "india/rectification/rule" {
        let method=p["method"].as_str().ok_or("校时纯判据需要 method")?;
        let result=india_rectification_rules::compute_india_rectification_rule(method,&p)?;
        Ok(json!({"ResultCode":0,"Result":result,
            "completeRectificationAvailable":false}))
    } else if clean == "india/prashna/full" {
        let natal_owned=if p.get("natal").is_none() {
            india_kernel::compute_india_kernel(&p).ok()
        }else{None};
        let natal=p.get("natal").or(natal_owned.as_ref()).unwrap_or(&Value::Null);
        let result=india_prashna::compute_india_prashna(&p,natal,"");
        Ok(json!({"ResultCode":0,"Result":result,"completePrashnaAvailable":result.is_some()}))
    } else if clean == "india/prashna/parashari-page" {
        // Explicit natal=null means no birth chart; otherwise use a
        // supplied D1 or compute real natal ephemeris from the birth date.
        // Never substitute the question-time Moon for the natal Moon.
        let natal_owned=if p["withNatalMoon"]==false||p.get("natal").is_some(){None}
            else {india_kernel::compute_india_kernel(&p).ok()};
        let natal=if p["withNatalMoon"]==false {None}
            else {p.get("natal").filter(|v|!v.is_null()).or(natal_owned.as_ref())};
        let result=india_prashna_rules::parashari_horary_block(&p,natal)?;
        Ok(json!({"ResultCode":0,"Result":result,"completePrashnaAvailable":false}))
    } else if clean == "india/prashna/tajika-page" {
        let result=india_prashna_rules::tajika_horary_block(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completePrashnaAvailable":false}))
    } else if clean == "india/prashna/kp-cusps" {
        let result=india_prashna_rules::kp_horary_cusps(&p)?;
        Ok(json!({"ResultCode":0,"Result":result,"completePrashnaAvailable":false}))
    } else if clean == "india/prashna/segment" {
        let number = p.get("number").or_else(||p.get("prashnaNumber")).unwrap_or(&Value::Null);
        let segment = india_prashna_rules::horary_segment(number);
        let target_lon = india_prashna_rules::horary_target_lon(number);
        Ok(json!({"ResultCode":0,"Result":{"available":!segment.is_null(),
            "segment":segment,"targetLon":target_lon}}))
    } else if clean == "india/prashna/judge" {
        let matter = p.get("matter").and_then(Value::as_str).unwrap_or("general");
        let sig = p.get("primaryCslHouses").or_else(||p.get("primary_csl_houses")).unwrap_or(&Value::Null);
        let primary = p.get("primaryHouse").and_then(Value::as_i64);
        let result = india_prashna_rules::judge_matter(matter, sig, primary);
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "india/prashna/timing" {
        let question_dt = p.get("questionTime").and_then(Value::as_str);
        let moon = p.get("moonLon").and_then(Value::as_f64);
        let year_days = p.get("yearDays").and_then(Value::as_f64).unwrap_or(365.25);
        let depth = p.get("depth").and_then(Value::as_u64).unwrap_or(5).min(5) as usize;
        let path = india_prashna_rules::horary_vimshottari_path(moon,question_dt,year_days,depth)?;
        let windows = india_prashna_rules::timing_windows(
            &path["levels"],&p["rulingPlanets"],&p["matterHouses"],&p["housesByPlanet"],
            p.get("topK").and_then(Value::as_u64).unwrap_or(8).min(100) as usize
        );
        Ok(json!({"ResultCode":0,"Result":{"path":path,"timingWindows":windows}}))
    } else if clean == "india/tajaka" {
        let chart = india_engine::compute_india_chart(&p)?;
        let annual = chart["jyotish"]["tajaka"].clone();
        if annual.is_null() {
            Err(chart["jyotish"]["tajakaError"].as_str()
                .unwrap_or("Native Tajaka is unavailable for this request").into())
        } else {
            Ok(json!({"ResultCode":0,"Result":annual}))
        }
    } else if clean == "astroextra/mundanecycles" {
        let result = astro_direction_swiss_original::calculate("mundanecycles", &p)?;
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "astroextra/babylontables" {
        let result = horosa_western::astro_babylon_tables_v314::calculate(&p)?;
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "astroextra/transitevents" {
        let result = horosa_india::india_transit_events_v314::compute_transit_events(&p)?;
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "india/chart" {
        let result = india_engine::compute_india_chart(&p)?;
        Ok(json!({"ResultCode":0, "Result":result}))
    } else if clean == "common/gong12" {
        // 原版 CommController./common/gong12 → Gong12Helper.getGong12（辅助菜单·十二串宫查询）
        let gz = p["干支"]
            .as_str()
            .or_else(|| p["gz"].as_str())
            .ok_or("十二串宫查询需要「干支」参数")?;
        let gong12 = auxiliary_gong12::gong12_query(gz)?;
        Ok(json!({"ResultCode":0,"Result":{"gong12":gong12}}))
    } else if clean == "common/gong12gods" {
        // 原版 CommController./common/gong12gods → stars / starSu / starTypeSu
        let catalog = auxiliary_gong12::gong12_catalog()?;
        Ok(json!({"ResultCode":0,"Result":{
            "stars":catalog["stars"].clone(),
            "starSu":catalog["starSu"].clone(),
            "starTypeSu":catalog["starTypeSu"].clone(),
        }}))
    } else if clean == "charts/calculate" {
        let kind = p.get("kind").and_then(|v| v.as_str()).unwrap_or("astrology").to_string();
        let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("命盘").to_string();
        let params = p.get("params").cloned().unwrap_or(json!({}));
        calculate_chart(kind, name, params)
    } else if clean == "predict/dice" {
        // 原版 /predict/dice：本命盘 + getDiceChart 整盘重定位（真实星历，禁止示例盘）。
        let result = horosa_western::dice_chart::compute(&p)?;
        Ok(json!({"ResultCode":0,"Result":result}))
    } else if clean == "pc/operations" {
        pc_operation(p)
    } else if clean == "chart3d" {
        // 3D 星盘与天文馆共用的真实星历天体（Swiss Ephemeris）。此前 chart3d 只在
        // calculate_chart(kind=chart3d) 通路可算，而 universal_backend_rpc("chart3d")
        // 会落到下面 starts_with("chart") 的 chart_rpc 兜底分支报「未实现该 action」，
        // 天文馆行星层因此恒为未取数。此处补上端点分支（信封口径与其他端点一致）。
        if p.get("options").is_some_and(Value::is_object) {
            let result = crate::chart3d_state::compute(&p)?;
            Ok(json!({"ResultCode":0,"Result":result,"completeModuleAvailable":false}))
        } else {
            let result = horosa_western::chart3d_legacy::compute_java(&p)?;
            Ok(json!({"ResultCode":0,"Result":result}))
        }
    } else if clean.starts_with("chart") || clean == "allowedcharts" {
        chart_rpc(clean.to_string(), Some(p))
    } else {
        Err(format!("Unsupported native endpoint: {clean}"))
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
            if std::env::var_os("HOROSA_XUANSHI_DATA_DIR").is_none() {
                match xuanshi_runtime::prepare_resources(&resource_directory, &app.path().app_data_dir()?) {
                    Ok(directory) => std::env::set_var("HOROSA_XUANSHI_DATA_DIR", directory),
                    Err(message) => {
                        eprintln!("{message}");
                        native_commands::record_resource_error(message);
                    }
                }
            }
            let configured = std::env::var_os("HOROSA_DATA_DIR").filter(|value| !value.is_empty());
            #[cfg(any(target_os = "android", target_os = "ios"))]
            let directory = match configured {
                Some(path) => std::path::PathBuf::from(path),
                None => app.path().app_data_dir()?,
            };
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            let directory = configured.map(std::path::PathBuf::from)
                .unwrap_or_else(horosa_service::storage::default_data_dir);
            app.manage(portless_storage::NativeStorage::new(directory.join(horosa_service::storage::DB_FILE)));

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
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            native_commands::xuanshi_rpc,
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
            portless_storage::predict_pd_native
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

    /// 数算路由（从 horosa-shusuan 迁移过来的壳级断言）：四派契约建盘真实成功，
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
