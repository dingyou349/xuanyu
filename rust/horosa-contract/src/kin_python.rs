//! Python kin 系（wangji / wuzhao / taixuan / jingjue / shenyishu / geomancy）
//!
//! 负责 kind：wangji, wuzhao, taixuan, jingjue, shenyishu, geomancy
//! 每个 kind 的验收：`cargo test --offline <kind>`（金标 = rust/server-rs/tests/goldens/<kind>.json.gz）
//! 实现完成后把 `has_legacy` 之外的接线交给 Lead（本文件不动 mod.rs 的 dispatch）。
//!
//! ## ⚠ 口径铁律（本批最易踩错处）：**「节气边界」逐 kind 不同，禁止抽象成统一规则**
//!
//! 同一时刻 `1984-02-04 23:30`（立春 1984 交节 23:19，+08，已过 11 分钟）在**不同 kind 的金标**里
//! 给出**相反**的年/月柱；另 `1955-12-22 23:59`（冬至当日、已过节）用于二次校验。三段规律：
//!
//! | 边界口径 | kind | 铁证 | 本仓实现 |
//! |---|---|---|---|
//! | **3.12 权威定气瞬时**（含历史纪年、日界、时区） | `taixuan` | `webtaixuansrv._ganzhi_payload` | `kin_civil_calendar::extreme_pillars` |
//! | **sxtwl 交节时刻** | `shenyishu` | b03 金标 = **甲子/丙寅** | `horosa_bazi::bazi_lunar::compute_ui_calendar`（after23/lateZi 缺省 1/1） |
//! | **`jieqi.jq()` 交节时刻** | `wangji` | b03 金标 `solarTerm` = **立春**（23:19 后）；b12 `solarTerm` = **冬至** | 第 ③ 步：`traditional_solar_terms::compute_solar_terms` + 「最近一次已过交节」选名（Lead 批准，不移植 `ecliptic_lon`/`sta`/`iteration`） |
//!
//! 即：`taixuan` 与 `shenyishu`/`wangji` **相反**，后两者同侧。
//! 新增 kind 时**必须逐 kind 用金标反证边界口径**，不得复用另一 kind 的结论；
//! 也不得为了对齐某个 kind 去改共享层（`web/src-tauri`）或按金标微调判定阈值。
//!
//! **字段级推论（同一陷阱的字段版本）：同一响应内可以并存多套干支/口径，按字段各自溯源，禁止统一。**
//! 铁证：`wangji` 的 b01（输入 `1990-01-01`）里 `raw.日期` = **1989-01-01**、`raw.干支` 首柱 = **戊辰**
//! （`wanji_four_gua` 的 ward-year：`lmonth==12 && month==1 → year-=1`，再走 sxtwl），
//! 而同一响应的 `fullText` 写「**己巳**年 丙子月 丙寅日」（`display_pan` 用**原始年** 1990-01-01 走同一个
//! `gangzhi()`；差一岁即由 ward-year 造成，**不是** cnlunar 另一套实现）。
//! ⇒ 两边**分别按各自源码移植**；`wangji` 的单测必须同时硬断言这两条并存
//! （`raw.日期=="1989-01-01 12:00"` + `raw.干支[0]=="戊辰"` + `fullText` 含「己巳年」），
//! 只对一条就说明被误统一了。
//!
//! ### 函数级溯源表（`wangji` 同一响应内的两套干支；`geomancy`/`wuzhao` 遇同类问题可直接对照）
//!
//! | 函数 | 干支/历法来源 | 边界口径 | 落点字段 |
//! |---|---|---|---|
//! | `wanji_four_gua()`（`wanji.py:588-726`） | **ward-year**（`lmonth==12 && month==1 → year-=1`）+ **sxtwl** `fromSolar` | 交节时刻 | `raw.日期` / `raw.干支` / `raw.會運世` / 九卦 |
//! | `display_pan()`（`wanji.py:734-819`） | **同一个 `gangzhi()`，但传「原始年」**（`:757` 取 gz 在 `:765` 的 `year-=1` **之前**） | 交节时刻 | `fullText` |
//! | `jq()`（`jieqi.py:480-556`） | pyephem `ecliptic_lon`+`iteration` | 交节时刻 | `solarTerm` |
//! | `lunar_date_d()`（`jieqi.py:655-684`） | sxtwl `fromSolar(...).getLunarYear/Month/Day` | — | `lunarDate` |
//! | `_build_sections()`（`webwangjisrv.py`） | 只取上述 `raw`/`solarTerm`/`lunarDate` | — | `sections` / `snapshot` |
//!
//! 即：**同一 kind 内 `raw` 与 `fullText` 是两套独立干支**，不是同一值的两种写法。
//!
//! ## 数据表
//!
//! 16 卦 / 各 README / cnlunar 节气压缩表 / 皇极经世典籍等，以 `const` 内联在本文件，
//! 由脚本从旧核心源码机械抽取（逐字；注释标 provenance）；不得按金标倒推。
//!
//! ## 2026-10-23 切出记录
//!
//! 本文件原含 jingjue / taixuan / shenyishu / wangji 四个 kind 的移植代码，已按「B 类一技法一文件」
//! 迁到 `kinds/b-vendor-python/<kind>.rs`（金标测试随实现一并迁移）。本模块现在只保留跨 kind 共享件：
//! CPython MT19937 等价实现 `PyRandom`（`seed_int` / `sample_one`），供 jingjue / taixuan 的 `_cast` 使用。
//!
//! 原「## 数据表」列的内联 const（16 卦 / README / 节气表 / 经世典籍）随所属 kind 一并迁走，
//! 现落在对应 `kinds/b-vendor-python/<kind>.rs`。
//!
//! TODO(命名): 跨 kind 共享件 `jj_row` / `jj_build_snapshot` / `tx_*` 命名待统一为
//! `py_kin_common::*`，需与 28 处调用点同批改（2026-10-23 决定：本批不改，避免回归风险）。

use serde_json::Value;
use unicode_properties::{GeneralCategory, UnicodeGeneralCategory};

// ══════════════════════════════════════════════════════════════════════════
// CPython `random.Random` 位级等价（MT19937 + getrandbits + sample(k=1)）
//
// provenance: CPython 3.11 `Lib/random.py`（`seed` 整数分支 / `_randbelow_with_getrandbits`
// / `sample` 的 `n<=setsize` 分支）+ `Modules/_randommodule.c`（`random_seed` 取
// `abs(int)` 的小端字节作 key、`init_by_array`、`init_genrand`、`genrand_uint32`）。
// 旧核心 `_cast()` 用 `random.seed(seed)` + `random.sample(range(a,b),1)`，必须逐位复刻。
// ══════════════════════════════════════════════════════════════════════════
pub use horosa_core::cast_random::PyRandom;

fn decimal_digit(ch: char) -> Option<char> {
    if ch.is_ascii_digit() {
        return Some(ch);
    }
    if ch.general_category() != GeneralCategory::DecimalNumber {
        return None;
    }
    // Unicode decimal digits are ordered zero through nine. Adjacent
    // alphabets (such as mathematical styles) restart at each multiple of ten.
    let preceding = (0..u32::from(ch))
        .rev()
        .map_while(char::from_u32)
        .take_while(|ch| ch.general_category() == GeneralCategory::DecimalNumber)
        .count();
    Some(char::from(b'0' + (preceding % 10) as u8))
}

/// Python's `int(value)` accepts booleans, numbers and signed decimal strings
/// with Unicode decimal digits and embedded underscores.
pub(crate) fn integer_or(value: Option<&Value>, default: i64) -> i64 {
    match value {
        Some(Value::Bool(flag)) => {
            if *flag {
                1
            } else {
                0
            }
        }
        Some(Value::Number(number)) => number
            .as_i64()
            .or_else(|| number.as_f64().filter(|n| n.is_finite()).map(|n| n as i64))
            .unwrap_or(default),
        Some(Value::String(text)) => {
            let text = text.trim();
            let (negative, digits) = if let Some(rest) = text.strip_prefix('-') {
                (true, rest)
            } else if let Some(rest) = text.strip_prefix('+') {
                (false, rest)
            } else {
                (false, text)
            };
            let mut normalized = String::with_capacity(text.len());
            if negative {
                normalized.push('-');
            }
            let mut needs_digit = true;
            for ch in digits.chars() {
                if ch == '_' && !needs_digit {
                    needs_digit = true;
                    continue;
                }
                let Some(digit) = decimal_digit(ch) else {
                    return default;
                };
                normalized.push(digit);
                needs_digit = false;
            }
            if needs_digit {
                return default;
            }
            normalized
                .parse::<i64>()
                .unwrap_or(if negative { i64::MIN } else { i64::MAX })
        }
        _ => default,
    }
}
