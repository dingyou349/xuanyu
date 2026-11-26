use serde_json::Value;
// Production must not embed tests/fixtures/module-results.json or reuse
// sample readings as if they were computed from the current person's chart.
// 基础干支/纳音常量已迁入 horosa-shusuan；此处 re-export 保持
// `crate::metaphysics_engine::HEAVENLY_STEMS` 等旧路径与单一真值。
pub use horosa_shusuan::metaphysics_engine::{
    BRANCH_ELEMENTS, EARTHLY_BRANCHES, HEAVENLY_STEMS, HIDDEN_STEMS, NA_YIN,
    STEM_ELEMENTS, STEM_YIN_YANG,
};

// 十神判定 (日元干 vs 目标干)
pub fn get_ten_god(day_stem: &str, target_stem: &str) -> &'static str {
    let day_idx = HEAVENLY_STEMS.iter().position(|&s| s == day_stem).unwrap_or(0);
    let target_idx = HEAVENLY_STEMS.iter().position(|&s| s == target_stem).unwrap_or(0);

    let day_el = day_idx / 2;
    let target_el = target_idx / 2;
    let same_polarity = (day_idx % 2) == (target_idx % 2);

    if day_el == target_el {
        if same_polarity { "比" } else { "劫" }
    } else if (day_el + 1) % 5 == target_el {
        // 我生者
        if same_polarity { "食" } else { "伤" }
    } else if (day_el + 2) % 5 == target_el {
        // 我克者
        if same_polarity { "才" } else { "财" }
    } else if (day_el + 3) % 5 == target_el {
        // 克我者
        if same_polarity { "杀" } else { "官" }
    } else {
        // 生我者
        if same_polarity { "枭" } else { "印" }
    }
}

/// 计算日柱干支 (基于 JDN 与基准锚点: 2026-05-18 = 壬辰, JDN 2461179)
pub fn get_day_ganzhi(jdn: i64) -> (usize, &'static str, &'static str) {
    // 2026-05-18 JDN = 2461179, 甲子序数为 28 (壬辰)
    let gz_idx = ((jdn + 49) % 60 + 60) % 60 as i64;
    let stem_idx = (gz_idx % 10) as usize;
    let branch_idx = (gz_idx % 12) as usize;
    (gz_idx as usize, HEAVENLY_STEMS[stem_idx], EARTHLY_BRANCHES[branch_idx])
}

/// Original front-end Bazi result, with mobile request option normalization.
pub fn compute_bazi(params: &Value) -> Result<Value, String> {
    crate::bazi_ui::compute_bazi_workbench(params)
}

/// Composed Java Bazi layers now live in `horosa-bazi`; keep one delegate.
pub fn compute_java_bazi(params: &Value) -> Result<Value, String> {
    horosa_bazi::metaphysics::compute_java_bazi(params)
}

/// 紫微斗数排盘推算 (1:1 严格对齐星阙端真实算法)
pub fn compute_ziwei(params: &Value) -> Result<Value, String> {
    crate::ziwei_engine::compute_ziwei(params)
}

/// 通用传统术数排盘分发 (奇门遁甲、太乙神数、金口诀、皇极经世、六爻、灵棋经、塔罗、风水、分至节气等)
/// Only genuinely computed methods may return a successful native result.
///
/// Previous versions returned hard-coded tarot/liuyao/fengshui/fenzhi values
/// and copied test fixtures for many other systems while relabeling birth data.
/// That is neither a calculation nor equivalent to the original StarQue engine.
/// Until each technique is ported, fail closed and preserve the original input.
/// `compute_traditional` 真实实现的 kind（与下方 match 同一口径，含大小写/空白归一）。
/// BFF 用它区分 501 NOT_MIGRATED 与 500 ENGINE_ERROR；新增 kind 时两处同步。
pub fn traditional_kind_supported(kind: &str) -> bool {
    matches!(
        kind.trim().to_ascii_lowercase().as_str(),
        "qimen" | "taiyi" | "fenzhi" | "lingqijing" | "chart3d"
    )
}

pub fn compute_traditional(kind: &str, params: &Value) -> Result<Value, String> {
    match kind.trim().to_ascii_lowercase().as_str() {
        "qimen" => crate::qimen_native_pan::full_birth(params),
        "taiyi" => crate::taiyi_nongli::compute_taiyi(params),
        "fenzhi" => crate::traditional_solar_terms::compute_solar_terms(params),
        "lingqijing" => horosa_qimen::lingqi_engine::compute_lingqi(params),
        "chart3d" => crate::chart3d_state::compute(params),
        other => Err(format!(
            "Native Rust technique '{other}' is not yet implemented; original algorithm and parameter parity are required. No demonstration chart has been returned."
        )),
    }
}
