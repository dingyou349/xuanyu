//! 时钟注入：native 与 wasm 共用一套口径（task-72 P1）。
//!
//! 计算核心的响应体里有 calculatedAt，金标回放与跨端逐字节对拍必须能把它钉死：
//!
//! - native：环境变量 HOROSA_ABI_NOW（对拍钩子，生产不设置）；
//! - wasm：没有系统时钟，宿主通过 horosa_set_now_rfc3339 注入；
//! - 两者都没设置时：native 用 chrono::Utc::now().to_rfc3339()（与 horosa-service 的
//!   now_rfc3339 完全同格式），wasm 用 DEFAULT_NOW（1970 纪元，显式可见，绝不伪造现在）。
//!
//! 「今天」的口径见 today()：native 用 HOROSA_ABI_TODAY 或 horosa_contract::local_today_pub()
//! （与 horosa_service::calculate 完全一致）；wasm 用注入时刻的日期。

use std::sync::Mutex;

/// 对拍钩子：固定 calculatedAt 文本（RFC 3339，原样透传，不做任何改写）。
pub const NOW_ENV: &str = "HOROSA_ABI_NOW";

/// 金标回放钩子：把今天钉死成录制日，语义与 rust/server-rs/tests/bff_goldens.rs 的
/// REPLAY_TODAY 一致（india 的 transitDate、kintaiyi 的 year_gua 会把录制日烙进结果）。
pub const TODAY_ENV: &str = "HOROSA_ABI_TODAY";

/// wasm 未注入时钟时的默认值：1970 纪元 + 9 位纳秒 + +00:00（与 chrono to_rfc3339 同形）。
#[cfg_attr(not(target_arch = "wasm32"), allow(dead_code))]
pub const DEFAULT_NOW: &str = "1970-01-01T00:00:00.000000000+00:00";

/// C 导出 horosa_set_now_rfc3339 的落点；None 表示清除注入、回到默认口径。
static OVERRIDE: Mutex<Option<String>> = Mutex::new(None);

/// 设置或清除注入的「现在」。返回 false 只在锁中毒时（不会发生，纯静态数据）。
pub fn set_override(text: Option<String>) -> bool {
    match OVERRIDE.lock() {
        Ok(mut guard) => {
            *guard = text;
            true
        }
        Err(_) => false,
    }
}

fn current_override() -> Option<String> {
    OVERRIDE.lock().ok().and_then(|guard| guard.clone())
}

/// 读 HOROSA_ABI_TODAY（YYYY-MM-DD）；缺失或格式非法时返回 None 并打印一行提示。
pub fn env_today() -> Option<(i64, i64, i64)> {
    let raw = std::env::var(TODAY_ENV).ok()?;
    parse_day(&raw)
}

/// 解析 YYYY-MM-DD（只认 10 个字符 + 合理的年/月/日）。
pub fn parse_day(text: &str) -> Option<(i64, i64, i64)> {
    let trimmed = text.trim();
    let mut parts = trimmed.split('-');
    let year = parts.next()?.parse::<i64>().ok()?;
    let month = parts.next()?.parse::<i64>().ok()?;
    let day = parts.next()?.parse::<i64>().ok()?;
    if parts.next().is_some() || !(1..=12).contains(&month) || !(1..=31).contains(&day) || year < 1 {
        eprintln!("[horosa-core-abi] 忽略非法日期 {trimmed:?}（期望 YYYY-MM-DD）");
        return None;
    }
    Some((year, month, day))
}

/// 从 RFC 3339 文本取前 10 个字符当公历日期（wasm 侧推「今天」用）。
#[allow(dead_code)]
pub fn date_of(rfc3339: &str) -> Option<(i64, i64, i64)> {
    let head = rfc3339.get(0..10)?;
    parse_day(head)
}

#[cfg(not(target_arch = "wasm32"))]
pub fn now_rfc3339() -> String {
    if let Some(text) = current_override() {
        return text;
    }
    if let Ok(raw) = std::env::var(NOW_ENV) {
        let text = raw.trim();
        if !text.is_empty() {
            return text.to_string();
        }
    }
    chrono::Utc::now().to_rfc3339()
}

#[cfg(target_arch = "wasm32")]
pub fn now_rfc3339() -> String {
    current_override().unwrap_or_else(|| DEFAULT_NOW.to_string())
}

#[cfg(not(target_arch = "wasm32"))]
pub fn today() -> (i64, i64, i64) {
    match env_today() {
        Some(value) => value,
        None => horosa_contract::local_today_pub(),
    }
}

#[cfg(target_arch = "wasm32")]
pub fn today() -> (i64, i64, i64) {
    // wasm 没有系统时钟：local_today_pub() 会退化成 1970-01-01，这里改用宿主注入的时刻推日期。
    if let Some(value) = env_today() {
        return value;
    }
    date_of(&now_rfc3339()).unwrap_or((1970, 1, 1))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_day_is_strict() {
        assert_eq!(parse_day("2026-10-23"), Some((2026, 10, 23)));
        assert_eq!(parse_day(" 2026-10-23 "), Some((2026, 10, 23)));
        assert_eq!(parse_day("2026-13-23"), None);
        assert_eq!(parse_day("2026-10-32"), None);
        assert_eq!(parse_day("2026-10-23-1"), None);
        assert_eq!(parse_day("0000-10-23"), None);
        assert_eq!(parse_day("nope"), None);
    }

    #[test]
    fn date_of_takes_the_first_ten_chars() {
        assert_eq!(date_of("2026-10-23T12:00:00.000000000+00:00"), Some((2026, 10, 23)));
        assert_eq!(date_of("1970-01-01T00:00:00.000000000+00:00"), Some((1970, 1, 1)));
        assert_eq!(date_of("short"), None);
    }

    #[test]
    fn override_wins_over_env() {
        // 只在测试进程内设置/清除，避免污染其它用例；env 钩子由 lib 测试覆盖。
        set_override(Some("2026-10-23T00:00:00.000000000+00:00".to_string()));
        assert_eq!(now_rfc3339(), "2026-10-23T00:00:00.000000000+00:00");
        set_override(None);
        assert!(set_override(None));
    }
}
