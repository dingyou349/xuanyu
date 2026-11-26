//! Horosa workspace tasks (M0).
//!
//! Commands:
//! - `check-layers`   dependency direction guard for the Rust workspace
//! - `verify-goldens` run BFF goldens and verify the report (1168/1168 today)
//! - `versions`       print build/contract identity used by the service
//!
//! Generators (`gen-catalog`/`gen-assets-manifest`/`gen-openapi`) are M1/M2/M6
//! work; invoking them now fails explicitly instead of writing partial output.

use serde_json::Value;
use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};

fn main() -> ExitCode {
    let mut args = std::env::args().skip(1);
    match args.next().as_deref() {
        Some("check-layers") => check_layers(),
        Some("verify-goldens") => verify_goldens(args.collect()),
        Some("versions") => {
            print_versions();
            ExitCode::SUCCESS
        }
        Some(other @ ("gen-catalog" | "gen-assets-manifest" | "gen-openapi")) => {
            eprintln!("xtask {other}: not part of M0; scheduled for a later milestone");
            ExitCode::from(2)
        }
        Some(other) => {
            eprintln!("unknown xtask command: {other}");
            usage();
            ExitCode::from(2)
        }
        None => {
            usage();
            ExitCode::from(2)
        }
    }
}

fn usage() {
    eprintln!(
        "usage: cargo xtask <check-layers|verify-goldens [--kinds a,b] [--type A|B|C|D]|versions>\n\
         M1+: gen-catalog | gen-assets-manifest | gen-openapi"
    );
}

fn workspace_root() -> PathBuf {
    // CARGO_MANIFEST_DIR = <root>/rust/xtask
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(2)
        .expect("workspace root")
        .to_path_buf()
}

/// Dependency direction guard (design D11):
/// - `horosa-core` is L0 and must not depend on service/contract/shell or the
///   un-migrated leaf crates that still link Tauri.
/// - `horosa-server` must not depend on the Tauri shell.
/// - Everything else is reported for visibility; migration-era edges are warnings.
fn check_layers() -> ExitCode {
    let root = workspace_root();
    let output = Command::new("cargo")
        .args(["metadata", "--no-deps", "--format-version", "1", "--offline"])
        .current_dir(&root)
        .output();
    let output = match output {
        Ok(out) if out.status.success() => out,
        Ok(out) => {
            eprintln!(
                "check-layers: cargo metadata failed\n{}",
                String::from_utf8_lossy(&out.stderr)
            );
            return ExitCode::FAILURE;
        }
        Err(err) => {
            eprintln!("check-layers: cannot run cargo metadata: {err}");
            return ExitCode::FAILURE;
        }
    };
    let meta: Value = match serde_json::from_slice(&output.stdout) {
        Ok(value) => value,
        Err(err) => {
            eprintln!("check-layers: invalid cargo metadata JSON: {err}");
            return ExitCode::FAILURE;
        }
    };

    let packages = meta
        .get("packages")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut violations: Vec<String> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();

    for package in &packages {
        let name = package
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let deps = package
            .get("dependencies")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let dep_names: Vec<&str> = deps
            .iter()
            .filter_map(|dep| dep.get("name").and_then(Value::as_str))
            .collect();

        if name == "horosa-core" {
            for forbidden in [
                "horosa-ephe",
                "horosa-engine",
                "horosa-server",
                "horosa",
                "astrostudycn",
                "kinperchart",
                "kinwuzhao",
            ] {
                if dep_names.contains(&forbidden) {
                    violations.push(format!(
                        "horosa-core must stay L0 but depends on {forbidden}"
                    ));
                }
            }
        }

        if name == "horosa-ephe" {
            for forbidden in ["horosa-engine", "horosa-server", "horosa"] {
                if dep_names.contains(&forbidden) {
                    violations.push(format!(
                        "horosa-ephe must stay L0b but depends on {forbidden}"
                    ));
                }
            }
        }

        if matches!(name, "horosa-server" | "horosa-service") && dep_names.contains(&"horosa") {
            violations.push(format!("{name} must not depend on the Tauri shell (horosa)"));
        }
        if name == "horosa-service" && dep_names.contains(&"horosa-engine") {
            violations.push("horosa-service must not depend on horosa-engine".into());
        }

        // Cut from the shell in M1; keep these leaf crates shell-free.
        if matches!(name, "kinperchart" | "astrostudycn" | "kinwuzhao")
            && dep_names.contains(&"horosa")
        {
            violations.push(format!("{name} must not depend on the Tauri shell (horosa)"));
        }

        if name == "horosa-contract" {
            for forbidden in ["horosa-engine", "horosa-server", "horosa"] {
                if dep_names.contains(&forbidden) {
                    violations.push(format!("horosa-contract must not depend on {forbidden}"));
                }
            }
        }

        if name == "horosa-engine" && dep_names.contains(&"horosa") {
            warnings.push("migration-era edge horosa-engine -> horosa (cut in M1)".into());
        }
    }

    for warning in &warnings {
        println!("warn: {warning}");
    }
    if violations.is_empty() {
        println!(
            "check-layers: OK ({} workspace packages, {} migration warnings)",
            packages.len(),
            warnings.len()
        );
        ExitCode::SUCCESS
    } else {
        for violation in &violations {
            eprintln!("error: {violation}");
        }
        ExitCode::FAILURE
    }
}

/// 金标用例总数（39 kind × 各例，2026-10-23 扩样后）。
const GOLDEN_TOTAL: u64 = 1168;

/// 无 BFF 金标的 kind（40 kind 里的 lingqijing）：真值是桌面端前端 JS oracle，
/// 见 rust/server-rs/tests/bff_goldens.rs 的 EXPECTED_WITHOUT_BFF_GOLDEN。
/// 单技法门禁遇到它只能 SKIP，不能算失败（DoD G4 的 BLOCKED 白名单）。
const NO_BFF_GOLDEN: &[&str] = &["lingqijing"];

/// 类型 → kind 表。与 `docs/architecture/2026-10-23-type-migration-plan.md` §1 同源；
/// 该文 C 类清单漏了 `chart3d`（40 = 5 + 17 + 16 + 1 + chart3d），此处按 §2 分派表补回，
/// 否则 `--type C` 会少一个 kind、四类合起来凑不齐 40。
const KINDS_A: &[&str] = &["bazi", "ziwei", "liureng-gods", "nongli", "calendar"];
const KINDS_B: &[&str] = &[
    "qimen", "taiyi", "jinkou", "wangji", "wuzhao", "taixuan", "jingjue", "shenyishu", "geomancy",
    "shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "xianqin", "qizhengkin",
];
const KINDS_C: &[&str] = &[
    "astrology", "synastry", "composite", "analysis", "solarreturn", "lunarreturn", "harmonic",
    "draconic", "relocation", "germany", "india", "secondary", "profection", "solararc",
    "planetaryarc", "zodiacalrelease", "chart3d",
];
const KINDS_D: &[&str] = &["lingqijing"];

fn kinds_of_type(name: &str) -> Option<&'static [&'static str]> {
    match name {
        "A" | "a" => Some(KINDS_A),
        "B" | "b" => Some(KINDS_B),
        "C" | "c" => Some(KINDS_C),
        "D" | "d" => Some(KINDS_D),
        _ => None,
    }
}

/// `--kinds bazi,ziwei` 与 `--type A` 的解析结果：`None` = 不过滤（跑全部 40 kind）。
struct Selection {
    kinds: Option<Vec<String>>,
    label: String,
}

fn parse_selection(args: &[String]) -> Result<Selection, String> {
    let mut list: Option<Vec<String>> = None;
    let mut type_filter: Option<String> = None;
    let mut index = 0;
    while index < args.len() {
        let flag = args[index].as_str();
        let value = args.get(index + 1).ok_or_else(|| format!("{flag} 需要参数"))?;
        match flag {
            "--kinds" => {
                let parsed: Vec<String> = value
                    .split(',')
                    .map(|item| item.trim().to_string())
                    .filter(|item| !item.is_empty())
                    .collect();
                if parsed.is_empty() {
                    return Err("--kinds 不能为空".into());
                }
                list = Some(parsed);
            }
            "--type" => {
                if kinds_of_type(value).is_none() {
                    return Err(format!("未知类型 {value}（只认 A/B/C/D）"));
                }
                type_filter = Some(value.to_uppercase());
            }
            other => return Err(format!("未知参数 {other}")),
        }
        index += 2;
    }
    match (list, type_filter) {
        (Some(_), Some(_)) => Err("--kinds 与 --type 只能二选一".into()),
        (Some(kinds), None) => {
            let label = format!("--kinds {}", kinds.join(","));
            Ok(Selection { kinds: Some(kinds), label })
        }
        (None, Some(name)) => {
            let kinds: Vec<String> = kinds_of_type(&name)
                .expect("validated above")
                .iter()
                .map(|kind| (*kind).to_string())
                .collect();
            let label = format!("--type {name}（{} kind）", kinds.len());
            Ok(Selection { kinds: Some(kinds), label })
        }
        (None, None) => Ok(Selection { kinds: None, label: "全部".into() }),
    }
}

fn verify_goldens(args: Vec<String>) -> ExitCode {
    let root = workspace_root();
    let selection = match parse_selection(&args) {
        Ok(selection) => selection,
        Err(err) => {
            eprintln!("verify-goldens: {err}");
            return ExitCode::from(2);
        }
    };
    let filtered = selection.kinds.is_some();
    // 无 BFF 金标的 kind：单技法跑它要 SKIP（exit 0），不能当成「0 例」失败。
    // 与 rust/server-rs/tests/bff_goldens.rs 的 EXPECTED_WITHOUT_BFF_GOLDEN 同一份名单。
    let replayable: Option<Vec<String>> = selection.kinds.as_ref().map(|kinds| {
        let mut out = Vec::new();
        for kind in kinds {
            if NO_BFF_GOLDEN.contains(&kind.as_str()) {
                println!(
                    "verify-goldens: SKIP {kind}（无 BFF 金标；真值来自 \
web/src-tauri/test-data/lingqi-original-oracle.json + rust/horosa-qimen/src/lingqi_engine.rs）"
                );
            } else {
                out.push(kind.clone());
            }
        }
        out
    });
    if let Some(kinds) = &replayable {
        if kinds.is_empty() {
            println!(
                "verify-goldens: 0/0（{} kind，{}）— 全部是无 BFF 金标的 kind，SKIP 回放（exit 0）",
                selection.kinds.as_ref().map_or(0, |k| k.len()),
                selection.label
            );
            return ExitCode::SUCCESS;
        }
    }
    let manifest = root.join("rust/server-rs/Cargo.toml");
    println!(
        "verify-goldens: {} 开始跑 bff_goldens（首次编译 3–5 min；{GOLDEN_TOTAL} 例全量约 3 min）",
        selection.label
    );
    let mut command = Command::new("cargo");
    command
        .args([
            "test",
            "--offline",
            "--manifest-path",
            manifest.to_str().expect("utf-8 manifest path"),
            "--test",
            "bff_goldens",
        ])
        .current_dir(&root);
    if let Some(kinds) = &replayable {
        // bff_goldens 只回放这些 kind，并写入独立的 filtered 报告。
        // replayable 已剔除无 BFF 金标的 kind（全被剔除时上面已提前 SKIP 返回）。
        command.env("HOROSA_GOLDEN_KINDS", kinds.join(","));
    } else {
        // 全量入口不能继承调用者遗留的单技法过滤器。
        command.env_remove("HOROSA_GOLDEN_KINDS");
    }
    let test_ok = match command.status() {
        Ok(status) => {
            if !status.success() {
                eprintln!("verify-goldens: cargo test 退出 {status}（继续读报告定位失败 kind）");
            }
            status.success()
        }
        Err(err) => {
            eprintln!("verify-goldens: cannot run cargo test: {err}");
            return ExitCode::FAILURE;
        }
    };

    let report_name = if replayable.is_some() { "bff-golden-report.filtered.json" } else { "bff-golden-report.json" };
    let report_path = root.join(".artifacts").join(report_name);
    let report: Value = match std::fs::read_to_string(&report_path)
        .map_err(|err| err.to_string())
        .and_then(|raw| serde_json::from_str(&raw).map_err(|err| err.to_string()))
    {
        Ok(value) => value,
        Err(err) => {
            eprintln!(
                "verify-goldens: cannot read {}: {err}",
                report_path.display()
            );
            return ExitCode::FAILURE;
        }
    };

    let mut pass = 0_u64;
    let mut total = 0_u64;
    let mut kinds_checked = 0_u64;
    let mut failures = Vec::new();
    let mut rows: Vec<(String, u64, u64)> = Vec::new();
    if let Value::Object(kinds) = &report {
        for (kind, stats) in kinds {
            let kind_pass = stats.get("pass").and_then(Value::as_u64).unwrap_or(0);
            let kind_total = stats.get("total").and_then(Value::as_u64).unwrap_or(0);
            pass += kind_pass;
            total += kind_total;
            kinds_checked += 1;
            rows.push((kind.clone(), kind_pass, kind_total));
            if kind_pass < kind_total {
                failures.push(format!("{kind} {kind_pass}/{kind_total}"));
            }
        }
    }
    // 每 kind 一行：单技法跑时这是唯一的可读结论（渠道 A3/DoD）。
    rows.sort_by(|left, right| left.0.cmp(&right.0));
    for (kind, kind_pass, kind_total) in &rows {
        let verdict = if kind_pass == kind_total { "PASS" } else { "FAIL" };
        println!("  {kind:<16} {verdict}  {kind_pass}/{kind_total}  cases={kind_total}");
    }

    println!("verify-goldens: {pass}/{total}（{kinds_checked} kind，{}）", selection.label);
    for failure in &failures {
        println!("  pending: {failure}");
    }

    if !filtered && total != GOLDEN_TOTAL {
        eprintln!("verify-goldens: expected {GOLDEN_TOTAL} golden cases, found {total}");
        return ExitCode::FAILURE;
    }
    if filtered && total == 0 {
        eprintln!("verify-goldens: 过滤后没有跑到任何用例（检查 --kinds/--type 的 kind 名）");
        return ExitCode::FAILURE;
    }
    if !failures.is_empty() || !test_ok {
        for failure in failures {
            eprintln!("verify-goldens: pending kind: {failure}");
        }
        return ExitCode::FAILURE;
    }
    if filtered {
        println!("verify-goldens: {} 全绿（过滤跑，跳过 {GOLDEN_TOTAL} 例总数校验）", selection.label);
    } else {
        // 40 kind = 39 个 legacy BFF 金标 + lingqijing（真值来自桌面端 JS oracle，
        // 见 rust/server-rs/tests/bff_goldens.rs 的 EXPECTED_WITHOUT_BFF_GOLDEN）。
        println!("verify-goldens: all 40 kinds covered (39 BFF goldens + lingqijing JS oracle)");
    }
    ExitCode::SUCCESS
}

fn print_versions() {
    let git_sha = Command::new("git")
        .args(["rev-parse", "--short", "HEAD"])
        .output()
        .ok()
        .filter(|out| out.status.success())
        .map(|out| String::from_utf8_lossy(&out.stdout).trim().to_string())
        .unwrap_or_else(|| "unknown".into());
    println!("apiVersion      v1");
    println!("contractVersion 1");
    println!("engineVersion   {}+{git_sha}", env!("CARGO_PKG_VERSION"));
    // 真实值取 rust/horosa-service/src/version.rs 的 SCHEMA_VERSION；它是服务契约常量，
    // 不是 SQLite 迁移号。M3 已落地 SQLite 存储（rust/horosa-service/migrations/0001_core.sql），
    // 旧注释 "no SQLite in M0" 不再成立。
    println!("schemaVersion   0 (version.rs 契约常量仍为 0；非 SQLite 迁移号，迁移见 0001_core.sql)");
}
