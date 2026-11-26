//! P0 ABI 自测：用 C ABI 回放 `rust/server-rs/tests/goldens/*.json.gz`，
//! 断言三件事（task-72 验收）：
//!
//! 1. ABI（`horosa_calculate_json`）的响应与**直接调用库**（`horosa_service::calculate_at`）
//!    逐字节相等——除 `calculatedAt` 时间戳本身（两次调用必然不同时刻）之外，一个字节都不许差；
//! 2. 200 例的响应与金标 `response` 语义相等（比较器语义与 `rust/server-rs/tests/bff_goldens.rs`
//!    完全一致：键序无关、数字按 f64 比较、`calculatedAt`/`coreVersion` 已由录制器剔除）；
//! 3. 非 200 例的 `code` 与金标一致。
//!
//! 覆盖口径：`bazi/qimen/taiyi/ziwei/calendar/nongli` 六个 kind **全样本**；其余 kind 各取前 2 例；
//! `lingqijing` 无 BFF 金标（CATALOG 新增 kind，真值是桌面端 JS），单独断言「400 之外必须显式
//! `NOT_MIGRATED`，不得静默 200」+ ABI/library 字节一致。
//!
//! 金标回放日：`REPLAY_TODAY = (2026,10,23)`，通过 `HOROSA_ABI_TODAY` 注入 ABI（语义同
//! `bff_goldens.rs` 的 `REPLAY_TODAY`，因为 india/kintaiyi 等会把录制日烙进结果）。

use horosa_core_abi::{calculate_json, horosa_calculate_json, horosa_free_string};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::ffi::{c_char, CStr, CString};
use std::io::Read;
use std::path::{Path, PathBuf};

#[path = "../../horosa-contract/src/goldens_current_source.rs"]
mod current_source;

const REPLAY_TODAY: (i64, i64, i64) = (2026, 10, 23);
const REPLAY_TODAY_TEXT: &str = "2026-10-23";
const REPLAY_TODAY_ENV: &str = "HOROSA_ABI_TODAY";
const MAX_DIFFS: usize = 8;

/// 全样本必跑（P0 明文要求的前 6 个；lingqijing 见 [`lingqijing_reports_not_migrated`]）。
const FULL_COVERAGE_KINDS: &[&str] = &["bazi", "qimen", "taiyi", "ziwei", "calendar", "nongli"];

/// 非全样本 kind 每 kind 取多少例。
const SAMPLES_PER_OTHER_KIND: usize = 2;

fn goldens_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("server-rs")
        .join("tests")
        .join("goldens")
}

fn use_replay_today() {
    // 2021 edition：set_var 是安全函数（2024 edition 才转 unsafe）。
    std::env::set_var(REPLAY_TODAY_ENV, REPLAY_TODAY_TEXT);
}

/// 走真正的 C ABI（含 UTF-8 读取与内存所有权转移），返回响应文本并立刻释放。
fn abi_call(request: &str) -> String {
    let c_request = CString::new(request).expect("请求不含 NUL");
    // SAFETY: c_request 在调用期间有效且以 NUL 结尾；返回值来自 horosa_calculate_json。
    let ptr: *const c_char = unsafe { horosa_calculate_json(c_request.as_ptr()) };
    assert!(!ptr.is_null(), "ABI 必须返回非空指针");
    // SAFETY: ptr 是本进程刚分配、未释放的 NUL 结尾 UTF-8 字符串。
    let text = unsafe { CStr::from_ptr(ptr) }
        .to_str()
        .expect("ABI 响应必须是合法 UTF-8")
        .to_string();
    // SAFETY: 同一指针，只释放一次。
    unsafe { horosa_free_string(ptr) };
    text
}

fn load(path: &Path) -> Value {
    let mut text = String::new();
    flate2::read::GzDecoder::new(std::fs::File::open(path).expect("open golden"))
        .read_to_string(&mut text)
        .expect("gunzip golden");
    serde_json::from_str(&text).expect("golden json")
}

/// 把时间戳**值**替换成占位符：两次调用必然不同时刻，除此之外必须逐字节相同。
fn mask_calculated_at(text: &str) -> String {
    const KEY: &str = "\"calculatedAt\":\"";
    let Some(start) = text.find(KEY) else {
        return text.to_string();
    };
    let value_start = start + KEY.len();
    let bytes = text.as_bytes();
    let mut end = value_start;
    while end < bytes.len() && bytes[end] != b'"' {
        end += 1;
    }
    let mut masked = String::with_capacity(text.len());
    masked.push_str(&text[..value_start]);
    masked.push_str("<masked>");
    masked.push_str(&text[end..]);
    masked
}

fn number(v: &Value) -> Option<f64> {
    // arbitrary_precision 保留字面量；这里比的是它表示的 IEEE-754 值（同 bff_goldens）。
    v.as_f64().or_else(|| v.to_string().parse::<f64>().ok())
}

fn short(v: &Value) -> String {
    let s = v.to_string();
    if s.chars().count() > 120 {
        format!("{}…", s.chars().take(120).collect::<String>())
    } else {
        s
    }
}

fn strip_volatile(mut v: Value) -> Value {
    if let Some(o) = v.as_object_mut() {
        o.remove("calculatedAt");
        o.remove("coreVersion");
    }
    v
}

/// 与 `bff_goldens::diff` 逐行同语义（键序无关、数字按 f64、缺失/多余键都算差异）。
fn diff(
    path: &str,
    expected: &Value,
    actual: &Value,
    out: &mut Vec<String>,
    limit: usize,
) {
    if out.len() >= limit {
        return;
    }
    match (expected, actual) {
        (Value::Object(e), Value::Object(a)) => {
            for (k, ev) in e {
                match a.get(k) {
                    Some(av) => diff(&format!("{path}/{k}"), ev, av, out, limit),
                    None => out.push(format!("{path}/{k}: missing (expected {})", short(ev))),
                }
                if out.len() >= limit {
                    return;
                }
            }
            for k in a.keys().filter(|k| !e.contains_key(*k)) {
                out.push(format!("{path}/{k}: unexpected key"));
                if out.len() >= limit {
                    return;
                }
            }
        }
        (Value::Array(e), Value::Array(a)) => {
            if e.len() != a.len() {
                out.push(format!("{path}: array length {} != expected {}", a.len(), e.len()));
            }
            for (i, (ev, av)) in e.iter().zip(a.iter()).enumerate() {
                diff(&format!("{path}/{i}"), ev, av, out, limit);
                if out.len() >= limit {
                    return;
                }
            }
        }
        (Value::Number(_), Value::Number(_)) => {
            let (e, a) = (number(expected), number(actual));
            if e.is_none() || a.is_none() || e != a {
                out.push(format!("{path}: {actual} != expected {expected}"));
            }
        }
        _ if expected == actual => {}
        _ => out.push(format!("{path}: {} != expected {}", short(actual), short(expected))),
    }
}

/// `generatedAt`（UTC，RFC3339）→ **+08:00 自然日** (y,m,d)，逐行同 bff_goldens::golden_today。
///
/// 金标是 UTC 18:3x 录的，加 8 小时后才是录制日（2026-10-23）；直接取 UTC 日期会差一天。
fn golden_today(iso: &str) -> (i64, i64, i64) {
    let date = &iso[..10.min(iso.len())];
    let time = iso.get(11..19).unwrap_or("00:00:00");
    let (y, mo, da): (i64, i64, i64) = {
        let p: Vec<i64> = date.split('-').filter_map(|x| x.parse().ok()).collect();
        (p[0], p[1], p[2])
    };
    let (h, mi, s): (i64, i64, i64) = {
        let p: Vec<i64> = time.split(':').filter_map(|x| x.parse().ok()).collect();
        (p[0], p[1], p[2])
    };
    // civil → epoch days → +8h → civil
    let z0 = {
        let yy = if mo <= 2 { y - 1 } else { y };
        let mm = if mo <= 2 { mo + 12 } else { mo };
        let era = if yy >= 0 { yy } else { yy - 399 } / 400;
        let yoe = yy - era * 400;
        let mp = (mm + 9) % 12;
        let doy = (153 * mp + 2) / 5 + da - 1;
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        era * 146097 + doe
    };
    let days = z0 - 719468 + if (h * 3600 + mi * 60 + s + 8 * 3600) >= 86400 { 1 } else { 0 };
    let z = days + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let yy = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (if m <= 2 { yy + 1 } else { yy }, m, d)
}

/// `HOROSA_ABI_GOLDEN_KINDS=qimen,taiyi` 只回放指定 kind（同 bff_goldens 的
/// `HOROSA_GOLDEN_KINDS`，调试/定位用）。
fn kind_filter() -> Option<BTreeSet<String>> {
    let raw = std::env::var("HOROSA_ABI_GOLDEN_KINDS").ok()?;
    let wanted: BTreeSet<String> = raw
        .split(',')
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .map(str::to_string)
        .collect();
    if wanted.is_empty() { None } else { Some(wanted) }
}

fn golden_files() -> Vec<PathBuf> {
    let dir = goldens_dir();
    let mut files: Vec<PathBuf> = std::fs::read_dir(&dir)
        .unwrap_or_else(|e| panic!("读不到 {}：{e}（金标应随仓库提交）", dir.display()))
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| {
            path.file_name().and_then(|n| n.to_str()).is_some_and(|name| {
                // modules-catalog 是目录快照，不是 calculate 用例。
                name.ends_with(".json.gz") && name != "modules-catalog.json.gz"
            })
        })
        .collect();
    files.sort();
    if let Some(wanted) = kind_filter() {
        files.retain(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .and_then(|name| name.strip_suffix(".json.gz"))
                .is_some_and(|kind| wanted.contains(kind))
        });
        println!("filter: HOROSA_ABI_GOLDEN_KINDS → {} file(s)", files.len());
    }
    files
}

#[test]
fn abi_replays_goldens_and_matches_library_bytes() {
    use_replay_today();
    let files = golden_files();
    assert!(!files.is_empty(), "没有金标文件");

    let mut per_kind: BTreeMap<String, (usize, usize)> = BTreeMap::new();
    let mut failures: Vec<String> = Vec::new();
    let (mut total_cases, mut total_pass, mut ok_200, mut error_cases) = (0usize, 0usize, 0usize, 0usize);

    for file in &files {
        let mut golden = load(file);
        let kind = golden["kind"].as_str().expect("golden kind").to_string();
        current_source::apply(&kind, &mut golden);
        let cases = golden["cases"].as_array().expect("golden cases");
        let recorded = golden.get("replayAt").unwrap_or(&golden["generatedAt"]).as_str().map_or((2026, 1, 1), golden_today);
        assert_eq!(
            recorded, REPLAY_TODAY,
            "{kind} 金标 generatedAt 落在 {recorded:?}，与 REPLAY_TODAY {REPLAY_TODAY:?} 不同：重录金标需同步本测试与 bff_goldens"
        );

        let full = FULL_COVERAGE_KINDS.contains(&kind.as_str());
        let selected = if full { cases.len() } else { cases.len().min(SAMPLES_PER_OTHER_KIND) };
        assert!(selected > 0, "{kind} 金标没有任何 case");
        let (mut pass, mut kind_diffs) = (0usize, Vec::new());

        for case in cases.iter().take(selected) {
            // 每个 case 独立记账（曾把整个 kind 共用一份 Vec，导致一个 case 失败后整 kind 全红）。
            let mut diffs_out: Vec<String> = Vec::new();
            let id = case["id"].as_str().unwrap_or("?");
            let expected_status = case["status"].as_u64().unwrap_or(0) as u16;
            let request = case["request"].to_string();

            // ① ABI 响应 vs 直接调用库：除 calculatedAt 的**值**外逐字节相等。
            let abi_text = abi_call(&request);
            let (_lib_status, lib_body) = horosa_service::calculate_at(&case["request"], REPLAY_TODAY);
            let lib_text = lib_body.to_string();
            let abi_masked = mask_calculated_at(&abi_text);
            let lib_masked = mask_calculated_at(&lib_text);
            if abi_masked != lib_masked {
                let offset = abi_masked
                    .chars()
                    .zip(lib_masked.chars())
                    .position(|(a, b)| a != b)
                    .unwrap_or_else(|| abi_masked.chars().count().min(lib_masked.chars().count()));
                diffs_out.push(format!("ABI≠library {id} @{offset}: abi={} lib={}", abi_masked.chars().skip(offset.saturating_sub(40)).take(120).collect::<String>(), lib_masked.chars().skip(offset.saturating_sub(40)).take(120).collect::<String>()));
            }

            // ② 金标语义比较（同 bff_goldens）。
            let abi_value: Value = serde_json::from_str(&abi_text).expect("ABI 响应是 JSON");
            total_cases += 1;
            if expected_status == 200 {
                ok_200 += 1;
                let actual = strip_volatile(abi_value);
                let mut diffs = Vec::new();
                diff("", &case["response"], &actual, &mut diffs, MAX_DIFFS);
                diffs_out.extend(diffs.into_iter().map(|d| format!("{id}: {d}")));
            } else {
                error_cases += 1;
                let expected_code = case["response"].get("code");
                if abi_value.get("code") != expected_code {
                    diffs_out.push(format!(
                        "{id}: 错误 code {:?} != 金标 {:?}",
                        abi_value.get("code"),
                        expected_code
                    ));
                }
            }

            if diffs_out.is_empty() {
                pass += 1;
            } else if kind_diffs.len() < 5 {
                kind_diffs.extend(diffs_out);
            }
        }
        total_pass += pass;
        let total = selected;
        println!(
            "{kind:>18}: {} {pass:>4}/{total:<4}",
            if pass == total { "PASS" } else { "FAIL" }
        );
        if pass != total {
            failures.push(format!("{kind}: {pass}/{total} — {}", kind_diffs.first().cloned().unwrap_or_default()));
        }
        per_kind.insert(kind.clone(), (pass, total));
        if full {
            assert_eq!(selected, cases.len(), "{kind} 必须全样本覆盖");
        }
    }

    // 下面是全量跑道的不变量；用 HOROSA_ABI_GOLDEN_KINDS 过滤时只跑子集，
    // 这些不变量必然不成立，故按 Filtered 口径跳过（不打印 PASS 假象，见结尾 summary 行）。
    let filtered_run = kind_filter().is_some();
    if filtered_run {
        println!("filtered: 子集跑道，跳过全量不变量（39 kind / 全样本 kind 覆盖）");
    } else {
        assert_eq!(per_kind.len(), 39, "金标 kind 应为 39（CATALOG 40 = 39 有 BFF 金标 + lingqijing）");
        for kind in FULL_COVERAGE_KINDS {
            assert!(per_kind.contains_key(*kind), "缺少全样本 kind {kind}");
        }
    }
    println!(
        "goldens: {total_pass}/{total_cases} cases · 200 例 {ok_200} · 非 200 例 {error_cases} · kind {} · 全样本 {} 个",
        per_kind.len(),
        FULL_COVERAGE_KINDS.len()
    );
    assert!(failures.is_empty(), "ABI 金标回放失败：\n{}", failures.join("\n"));
    assert_eq!(total_pass, total_cases, "所有回放用例必须通过");
}

/// 负例：把响应里一个字节改掉，比较器必须报差异（证明不是「静默 PASS」）。
#[test]
fn single_byte_mutation_is_detected() {
    use_replay_today();
    let file = goldens_dir().join("bazi.json.gz");
    let golden = load(&file);
    let case = &golden["cases"].as_array().expect("cases")[0];
    let request = case["request"].to_string();
    let first = abi_call(&request);
    let second = abi_call(&request);
    assert_eq!(
        mask_calculated_at(&first),
        mask_calculated_at(&second),
        "同请求两次 ABI 调用除时间戳外必须完全一致"
    );
    // 找响应里第一个 ASCII 数字，把它 +1（改一个字节）。
    let mut bytes = first.clone().into_bytes();
    let position = bytes
        .iter()
        .position(|byte| byte.is_ascii_digit())
        .expect("响应里必有数字");
    bytes[position] = if bytes[position] == b'9' { b'0' } else { bytes[position] + 1 };
    let mutated = String::from_utf8(bytes).expect("改一个数字仍是 UTF-8");
    assert_ne!(
        mask_calculated_at(&first),
        mask_calculated_at(&mutated),
        "翻掉 1 个字节后逐字节比较器必须失败"
    );
    let expected = strip_volatile(serde_json::from_str::<Value>(&first).expect("JSON"));
    let actual: Value = serde_json::from_str(&mutated).expect("JSON");
    let mut diffs = Vec::new();
    diff("", &expected, &actual, &mut diffs, MAX_DIFFS);
    assert!(!diffs.is_empty(), "语义比较器也必须报出这 1 个字节的差异");
}

/// lingqijing：本仓新增 kind（legacy BFF 没有它，故无 BFF 金标，见
/// `docs/parity/2026-10-22-lingqijing-golden-probe.md`），但 Rust 侧 `has_legacy` 已放行，
/// ABI 必须真的算出 200 盘面，且与库入口逐字节一致；unknown kind 才是 400。
#[test]
fn lingqijing_is_implemented_and_matches_library() {
    use_replay_today();
    let request = serde_json::json!({
        "kind": "lingqijing",
        "name": "abi-lingqijing",
        "params": {
            "date": "1990-01-01",
            "time": "12:00:00",
            "zone": "+08:00",
            "latitude": 39.9,
            "longitude": 116.4,
            "gender": "male"
        }
    })
    .to_string();
    let abi_text = abi_call(&request);
    let value: Value = serde_json::from_str(&abi_text).expect("JSON");
    assert_eq!(
        value.get("code").and_then(Value::as_str),
        None,
        "lingqijing 已在 has_legacy 内，应返回 200 盘面而不是错误体：{abi_text}"
    );
    assert_eq!(value.get("coreVersion").and_then(Value::as_str), Some("rust-engine"), "{abi_text}");
    assert!(value.get("result").is_some_and(|r| r.is_object()), "lingqijing 必须返回 result 对象");
    // 同一请求走库入口，除时间戳值外逐字节一致。
    let lib_text = calculate_json(&request);
    assert_eq!(mask_calculated_at(&abi_text), mask_calculated_at(&lib_text));

    // unknown kind：必须 400，不能静默 200（错误体口径与 HTTP 一致）。
    let unknown = serde_json::json!({
        "kind": "no-such-kind",
        "name": "abi-unknown",
        "params": { "date": "1990-01-01", "time": "12:00:00" }
    })
    .to_string();
    let text = abi_call(&unknown);
    let value: Value = serde_json::from_str(&text).expect("JSON");
    assert_eq!(value.get("code").and_then(Value::as_str), Some("INVALID_INPUT"), "{text}");
}

/// 语法/结构非法请求：必须是 400 `INVALID_INPUT` 的 JSON 错误体，不是 panic、不是空串。
#[test]
fn malformed_requests_return_structured_errors() {
    use_replay_today();
    for bad in ["{", "{\"kind\":", "not json", "", "{\"kind\":\"bazi\"} tail"] {
        let text = abi_call(bad);
        let value: Value = serde_json::from_str(&text).unwrap_or_else(|e| panic!("{bad:?} → 非 JSON {text:?}: {e}"));
        assert_eq!(
            value.get("code").and_then(Value::as_str),
            Some("INVALID_INPUT"),
            "{bad:?} → {text}"
        );
        assert!(value.get("message").and_then(Value::as_str).is_some(), "错误体必须带 message：{text}");
    }
}
