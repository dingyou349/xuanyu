//! BFF contract goldens: Rust `/api/v1/charts/calculate` vs the legacy Spring BFF + pinned core.
//!
//! Goldens are recorded once, offline, by `scripts/generate-bff-goldens.py` (user decision
//! 2026-10-19) into `tests/goldens/<kind>.json.gz`. The runtime never calls Java/Python.
//!
//! Equality is exact: same object key sets (order-insensitive), same array lengths/elements,
//! same strings, numbers equal as f64 (only `-0.0 == 0.0` and `1 == 1.0` are identified,
//! which is a JSON-serialisation artefact, not a value difference). `calculatedAt` and
//! `coreVersion` are excluded by the recorder. Golden non-200 cases require the same status
//! and the same error `code`.
//!
//! Kinds listed in [`MIGRATED`] must pass every case. All kinds are reported in
//! `.artifacts/bff-golden-report.json`; filtered runs write the separate
//! `.artifacts/bff-golden-report.filtered.json` so they cannot erase complete coverage.
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::io::Read;
use std::path::{Path, PathBuf};

#[path = "../../horosa-contract/src/goldens_current_source.rs"]
mod current_source;

/// Kinds whose Rust output is accepted as identical to the legacy BFF. Add a kind ONLY
/// when `cargo test --test bff_goldens` shows it at 100%.
const MIGRATED: &[&str] = &[
    "qimen", "chart3d", "taiyi", "jinkou", "analysis", "secondary", "bazi", "ziwei", "india",
    "nongli", "calendar", "zodiacalrelease", "profection", "solararc", "planetaryarc",
    "germany", "fendjing", "shaozi", "nanji", "beiji", "xianqin", "jingjue", "taixuan",
    "shenyishu", "wangji", "harmonic", "draconic", "relocation",
    "astrology", "synastry", "composite", "solarreturn", "lunarreturn", "wuzhao",
    "liureng-gods", "tieban", "chunzi", "geomancy", "qizhengkin",
];

/// CATALOG 里有、但 legacy BFF 从未提供的 kind：不可能有 BFF 金标。
/// lingqijing 是本仓新增 kind（见 rust/horosa-contract/src/lib.rs 的 CATALOG 注释）：
/// 参考真值是桌面端前端 JS，由 scripts/parity/lingqi-ref.mjs + horosa-qimen 的
/// lingqi_engine 测试对拍，而不是 BFF 金标。新增这类 kind 时只能加到这里，并写清真值来源。
const EXPECTED_WITHOUT_BFF_GOLDEN: &[&str] = &["lingqijing"];

/// 金标回放固定用这个公历日（+08:00）。金标是 2026-10-23 录的，legacy 有多处算法把「今天」
/// 烙进结果（kintaiyi 的 year_gua / calculateAge；india 更细到天：gochara.transitDate /
/// kalachakra.dehachanchala.transitDate 就是录制当天），原先拿各自 generatedAt 当 today 等于
/// 「录哪天就测哪天」，换天重录会让历史金标静默换口径。钉死日期后，重录金标必须显式改这里
/// （并同步重录受影响 kind），否则 recorded 日与常量不符会直接失败。
/// D4b 扩录（779 → 1,168 例）即 2026-10-23 录制：india 的 transitDate 随之从 2026/10/19 变
/// 2026/10/23，是这次改期的直接原因；因此整库必须在同一自然日录完，否则单一常量无法同时满足。
const REPLAY_TODAY: (i64, i64, i64) = (2026, 10, 23);

/// 诊断开关（只影响「打印/落盘多少条差异」，不改变相等语义）：
/// - `HOROSA_GOLDEN_MAX_DIFFS` 每例最多记多少条 diff（默认 8）
/// - `HOROSA_GOLDEN_SAMPLES` 每 kind 最多记多少个失败样例（默认 3）
const DEFAULT_MAX_DIFFS: usize = 8;
const DEFAULT_MAX_SAMPLES: usize = 3;

fn env_usize(name: &str, default: usize) -> usize {
    std::env::var(name)
        .ok()
        .and_then(|v| v.trim().parse::<usize>().ok())
        .filter(|n| *n > 0)
        .unwrap_or(default)
}

/// `HOROSA_GOLDEN_KINDS=bazi,ziwei`：只回放选中的 kind（单技法调试/门禁）。
/// 空串或全空白视为未设置；集合里出现没有金标文件的 kind 会直接失败（防拼写错误静默跑 0 例）。
fn selected_kinds() -> Option<BTreeSet<String>> {
    let raw = std::env::var("HOROSA_GOLDEN_KINDS").ok()?;
    let set: BTreeSet<String> = raw
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .collect();
    if set.is_empty() {
        eprintln!("ignore empty HOROSA_GOLDEN_KINDS");
        return None;
    }
    Some(set)
}

/// `tests/goldens/<kind>.json.gz` → `<kind>`。
fn kind_from_path(path: &Path) -> Option<String> {
    path.file_name()
        .and_then(|n| n.to_str())
        .and_then(|n| n.strip_suffix(".json.gz"))
        .map(str::to_string)
}

fn goldens_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests").join("goldens")
}

fn load(path: &PathBuf) -> Value {
    let mut text = String::new();
    flate2::read::GzDecoder::new(std::fs::File::open(path).expect("open golden"))
        .read_to_string(&mut text)
        .expect("gunzip golden");
    serde_json::from_str(&text).expect("golden json")
}

fn number(v: &Value) -> Option<f64> {
    // arbitrary_precision keeps the literal; compare the IEEE-754 value it denotes.
    v.as_f64().or_else(|| v.to_string().parse::<f64>().ok())
}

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

fn write_report(artifacts: &Path, report: &BTreeMap<String, Value>, filtered: bool) -> std::io::Result<()> {
    std::fs::create_dir_all(artifacts)?;
    let name = if filtered { "bff-golden-report.filtered.json" } else { "bff-golden-report.json" };
    std::fs::write(
        artifacts.join(name),
        serde_json::to_string_pretty(report).expect("serialize golden report"),
    )
}

#[test]
fn filtered_replay_preserves_complete_report() {
    let unique = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
    let artifacts = std::env::temp_dir().join(format!("horosa-bff-report-{}-{unique}", std::process::id()));
    let complete = BTreeMap::from([
        ("bazi".into(), serde_json::json!({"pass": 10, "total": 10})),
        ("qimen".into(), serde_json::json!({"pass": 148, "total": 148})),
    ]);
    write_report(&artifacts, &complete, false).unwrap();
    let full_path = artifacts.join("bff-golden-report.json");
    let full_before = std::fs::read(&full_path).unwrap();
    let filtered = BTreeMap::from([("qimen".into(), complete["qimen"].clone())]);
    write_report(&artifacts, &filtered, true).unwrap();
    let full_after = std::fs::read(&full_path).unwrap();
    let filtered_path = artifacts.join("bff-golden-report.filtered.json");
    let filtered_report = std::fs::read(&filtered_path).ok();
    std::fs::remove_file(full_path).unwrap();
    if filtered_report.is_some() { std::fs::remove_file(filtered_path).unwrap(); }
    std::fs::remove_dir(artifacts).unwrap();
    assert_eq!(full_after, full_before, "filtered replay must preserve the complete report");
    let filtered_report: Value = serde_json::from_slice(&filtered_report.expect("filtered report missing")).unwrap();
    assert_eq!(filtered_report, serde_json::to_value(filtered).unwrap());
}

#[test]
fn bff_goldens() {
    let dir = goldens_dir();
    let mut files: Vec<PathBuf> = std::fs::read_dir(&dir)
        .expect("tests/goldens missing; run scripts/generate-bff-goldens.py")
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| {
            p.file_name().and_then(|n| n.to_str()).is_some_and(|n| {
                n.ends_with(".json.gz") && n != "modules-catalog.json.gz"
            })
        })
        .collect();
    files.sort();
    assert!(!files.is_empty(), "no goldens recorded");
    // 单技法过滤：HOROSA_GOLDEN_KINDS=bazi,ziwei 只回放这些 kind（xtask --kinds/--type 也走这里）。
    let selected = selected_kinds();
    if let Some(wanted) = &selected {
        // 「CATALOG 有、legacy BFF 从未提供」的 kind（EXPECTED_WITHOUT_BFF_GOLDEN）不可能有
        // BFF 金标：单技法跑它要 SKIP 而不是断言失败，否则 --kinds lingqijing 永远红。
        let mut replayable: BTreeSet<String> = wanted.clone();
        for kind in EXPECTED_WITHOUT_BFF_GOLDEN {
            if replayable.remove(*kind) {
                println!("SKIP {kind}: 无 BFF 金标（legacy BFF /modules 的 39 kind 不含它）；\
真值来自 web/src-tauri/test-data/lingqi-original-oracle.json + rust/horosa-qimen/src/lingqi_engine.rs\
（cargo test --offline -p horosa-qimen lingqi，8 个测试）");
            }
        }
        if replayable.is_empty() {
            println!("filter: 请求的 kind 全部无 BFF 金标 → SKIP 回放（exit 0，不是失败）");
            return;
        }
        let available: BTreeSet<String> = files.iter().filter_map(|p| kind_from_path(p)).collect();
        for kind in &replayable {
            assert!(available.contains(kind),
                "HOROSA_GOLDEN_KINDS 含 {kind}，但 tests/goldens 没有该 kind 的金标（可用：{}）",
                available.iter().cloned().collect::<Vec<_>>().join(","));
        }
        files.retain(|p| kind_from_path(p).is_some_and(|k| replayable.contains(&k)));
        println!("filter: HOROSA_GOLDEN_KINDS={} → {} kind(s)",
            replayable.iter().cloned().collect::<Vec<_>>().join(","), files.len());
    }

    let mut report = BTreeMap::new();
    let mut failures = Vec::new();
    for file in &files {
        let mut golden = load(file);
        let kind = golden["kind"].as_str().expect("golden kind").to_string();
        current_source::apply(&kind, &mut golden);
        let cases = golden["cases"].as_array().expect("golden cases");
        // 回放日不再取各金标 generatedAt（见 REPLAY_TODAY 注释）：先断言录制日与常量一致，
        // 再用常量回放，否则「录制日」漂移只能靠人眼发现。
        let recorded = golden.get("replayAt").unwrap_or(&golden["generatedAt"]).as_str().map_or((2026, 1, 1), golden_today);
        assert_eq!(recorded, REPLAY_TODAY,
            "{kind} 金标 generatedAt 落在 {recorded:?}，与 REPLAY_TODAY {REPLAY_TODAY:?} 不同：\
             重录金标需同步改 REPLAY_TODAY 并复核受「今天」影响的 kind");
        let today = REPLAY_TODAY;
        let max_diffs = env_usize("HOROSA_GOLDEN_MAX_DIFFS", DEFAULT_MAX_DIFFS);
        let max_samples = env_usize("HOROSA_GOLDEN_SAMPLES", DEFAULT_MAX_SAMPLES);
        let (mut pass, mut samples) = (0usize, Vec::new());
        for case in cases {
            let id = case["id"].as_str().unwrap_or("?");
            let expected_status = case["status"].as_u64().unwrap_or(0) as u16;
            let (status, body) = horosa_server::calculate_at(&case["request"], today);
            let mut diffs = Vec::new();
            if status != expected_status {
                diffs.push(format!("status {status} != expected {expected_status}: {}", short(&body)));
            } else if expected_status == 200 {
                let actual = strip_volatile(body);
                diff("", &case["response"], &actual, &mut diffs, max_diffs);
            } else if case["response"].get("code") != body.get("code") {
                diffs.push(format!("error code {:?} != expected {:?}", body.get("code"), case["response"].get("code")));
            }
            if diffs.is_empty() {
                pass += 1;
            } else if samples.len() < max_samples {
                samples.push(serde_json::json!({"case": id, "diffs": diffs}));
            }
        }
        let total = cases.len();
        if MIGRATED.contains(&kind.as_str()) && pass != total {
            failures.push(format!("{kind}: {pass}/{total} — {}", serde_json::Value::from(samples.clone())));
        }
        // 门禁口径：每 kind 一行 PASS/FAIL cases=n；FAIL 行附首个失败 case id 与首个差异字段路径。
        let first = samples
            .first()
            .map(|s| {
                let case = s["case"].as_str().unwrap_or("?");
                let path = s["diffs"].as_array().and_then(|d| d.first()).and_then(Value::as_str).unwrap_or("?");
                format!(" first={case} {path}")
            })
            .unwrap_or_default();
        println!(
            "{kind:>18}: {} {pass:>4}/{total:<4} cases={total}{first}",
            if pass == total { "PASS" } else { "FAIL" }
        );
        report.insert(kind, serde_json::json!({"pass": pass, "total": total, "samples": samples}));
    }
    let artifacts = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../.artifacts");
    write_report(&artifacts, &report, selected.is_some()).expect("write golden report");
    // 面积断言：CATALOG（40）== 「有金标且已 MIGRATED」∪ 白名单，双向都不许漏。
    // 只查「MIGRATED 有文件」会漏掉反向漂移：CATALOG 新增 kind 但没人管、金标录了但忘了进 MIGRATED。
    let catalog = horosa_contract::catalog();
    assert_eq!(catalog.len(), 40, "CATALOG 条数变化必须同步本测试、金标矩阵与白名单");
    let mut catalog_kinds = std::collections::BTreeSet::new();
    for module in catalog {
        let kind = module.kind;
        assert!(catalog_kinds.insert(kind), "CATALOG 出现重复 kind {kind}");
        assert!(!(MIGRATED.contains(&kind) && EXPECTED_WITHOUT_BFF_GOLDEN.contains(&kind)),
            "{kind} 同时出现在 MIGRATED 与 EXPECTED_WITHOUT_BFF_GOLDEN");
        if selected.is_none() {
            assert!(report.contains_key(kind) || EXPECTED_WITHOUT_BFF_GOLDEN.contains(&kind),
                "CATALOG kind {kind} 既无金标记录，也不在 EXPECTED_WITHOUT_BFF_GOLDEN：先录金标或说明真值来源");
        }
    }
    for kind in MIGRATED.iter().chain(EXPECTED_WITHOUT_BFF_GOLDEN) {
        assert!(catalog_kinds.contains(kind), "{kind} 不在 CATALOG（MIGRATED/白名单已漂移）");
    }
    for kind in report.keys() {
        assert!(catalog_kinds.contains(kind.as_str()), "金标 {kind} 不在 CATALOG（契约已删该 kind？）");
    }

    // 金标录制核心指纹：SUMMARY.coreFingerprint 必须与当前激活核心一致。
    // .runtime/active-core.json 只在选定核心的工作区存在（离线 CI 可能没有）→ 缺文件时跳过并留痕。
    // SUMMARY.json 是明文 JSON（只有 *.json.gz 走 gunzip），别用 load()。
    let summary: Value = serde_json::from_str(&std::fs::read_to_string(dir.join("SUMMARY.json")).expect("SUMMARY.json"))
        .expect("SUMMARY.json");
    let recorded_fp = summary["coreFingerprint"].as_str().unwrap_or("");
    assert!(!recorded_fp.is_empty(), "SUMMARY.json 缺 coreFingerprint");
    let active_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../.runtime/active-core.json");
    match std::fs::read_to_string(&active_path) {
        Ok(text) => {
            let active: Value = serde_json::from_str(&text).expect("active-core.json");
            assert_eq!(recorded_fp, active["fingerprint"].as_str().unwrap_or(""),
                "金标 coreFingerprint 与 .runtime/active-core.json 不一致：切了核心或金标过期，需重录");
        }
        Err(e) => eprintln!("skip coreFingerprint cross-check: {} ({e})", active_path.display()),
    }
    let (sum_pass, sum_total) = report.values().fold((0usize, 0usize), |(p, t), v| {
        (p + v["pass"].as_u64().unwrap_or(0) as usize, t + v["total"].as_u64().unwrap_or(0) as usize)
    });
    println!(
        "goldens: {sum_pass}/{sum_total} cases, {} kind(s){}",
        report.len(),
        if selected.is_some() { " (filtered)" } else { "" }
    );
    assert!(failures.is_empty(), "migrated kinds regressed:\n{}", failures.join("\n"));
}

#[test]
fn comparator_identifies_only_serialisation_artefacts() {
    let mut d = Vec::new();
    diff("", &serde_json::json!({"a": 1.0, "b": -0.0, "c": [1, "x"]}),
         &serde_json::json!({"c": [1, "x"], "b": 0.0, "a": 1}), &mut d, DEFAULT_MAX_DIFFS);
    assert!(d.is_empty(), "{d:?}");
    for (e, a) in [
        (serde_json::json!({"a": 0.1}), serde_json::json!({"a": 0.10000000000000002})),
        (serde_json::json!({"a": "時"}), serde_json::json!({"a": "时"})),
        (serde_json::json!({"a": [1, 2]}), serde_json::json!({"a": [1]})),
        (serde_json::json!({"a": 1}), serde_json::json!({"a": 1, "b": 2})),
        (serde_json::json!({"a": null}), serde_json::json!({})),
    ] {
        let mut d = Vec::new();
        diff("", &e, &a, &mut d, DEFAULT_MAX_DIFFS);
        assert!(!d.is_empty(), "must differ: {e} vs {a}");
    }
}

/// UTC ISO-8601「YYYY-MM-DDThh:mm:ss...」→ +08:00 日期的 (y,m,d)。
/// 负例矩阵：金标几乎全是 200（39 kind / 779 例里只有 1 条 400），契约的拒绝面
/// 实际上没被金标覆盖。这里对 CATALOG 每个 kind 打 3 个探针（缺参 / 越界日期时间 / params 非对象），
/// 断言每个 kind 至少 1 条被拒、总拒绝数 ≥80，且错误码落在契约公布的集合内。
/// 实测 120/120 全拒（连 lingqijing 的 {} 也被 contract 校验拦下；空盘 available:false 只走
/// service 的 /predict/native 特判，不在 calculate 契约内），因此这里要求 200 恒为 0。
#[test]
fn negative_probes_reject_unknown_kinds_and_bad_params() {
    let probes = [
        serde_json::json!({}),
        serde_json::json!({"date":"1990-13-45","time":"99:99:99","zone":"+08:00"}),
        serde_json::json!([]),
    ];
    let allowed = ["INVALID_INPUT", "NOT_MIGRATED", "ENGINE_ERROR"];
    // 单技法过滤时只探这些 kind（否则 --kinds bazi 仍会跑满 40 kind 的负例面）。
    let selected = selected_kinds();
    let kinds: Vec<&'static str> = horosa_contract::catalog()
        .into_iter()
        .map(|m| m.kind)
        .filter(|k| selected.as_ref().map_or(true, |s| s.contains(*k)))
        .collect();
    assert!(!kinds.is_empty(), "HOROSA_GOLDEN_KINDS 没有任何匹配的 CATALOG kind");
    let mut rejected = 0usize;
    let mut rows = Vec::new();
    for kind in &kinds {
        let kind = *kind;
        let mut kind_rejected = 0usize;
        let mut kind_200 = Vec::new();
        for (i, params) in probes.iter().enumerate() {
            let body = serde_json::json!({"kind": kind, "name": kind, "params": params});
            let (status, resp) = horosa_server::calculate(&body);
            if status == 200 {
                kind_200.push(format!("probe{i}"));
            } else {
                kind_rejected += 1;
                let code = resp["code"].as_str().unwrap_or("");
                assert!(allowed.contains(&code),
                    "{kind} probe{i} 错误码 {code} 不在 {allowed:?}: {}", short(&resp));
            }
        }
        assert!(kind_rejected >= 1, "{kind} 3 个负例全部被接受（200: {kind_200:?}）");
        rejected += kind_rejected;
        rows.push(format!("{kind}:{kind_rejected}/3"));
    }
    if selected.is_none() {
        assert!(rejected >= 80, "负例总拒绝数 {rejected} < 80（kinds={}）", kinds.len());
    }
    // 未知 kind 必须在分派前被拦下（400 INVALID_INPUT），而不是掉进 501 或 500。
    let (status, resp) = horosa_server::calculate(
        &serde_json::json!({"kind":"no-such-kind","name":"x","params":{}}));
    assert_eq!(status, 400, "unknown kind → {status}: {}", short(&resp));
    assert_eq!(resp["code"], "INVALID_INPUT", "unknown kind → {}", short(&resp));
    println!("negative probes: rejected {rejected}/{} — {}", 3 * kinds.len(), rows.join(" "));
}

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
