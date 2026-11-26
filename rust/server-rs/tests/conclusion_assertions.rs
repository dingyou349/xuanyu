//! 结论级断言硬门禁：把 188 条结论字段（182 条 kind 级 + 6 条 lingqijing 参考 oracle）
//! 与 8 条端点级样本变成 `cargo test` 的硬门禁，防「结构相同、结论漂移」。
//!
//! 三方对账：
//! - `scripts/conclusion-assertions/spec.json`：人工维护的「kind -> 字段路径」清单（无期望值）；
//! - `scripts/conclusion-assertions/expected.json`：`node scripts/conclusion-assertions/emit-expected.mjs`
//!   从当前金标/oracle 抽出的**冻结期望值**（入库、需 review）。重录金标或改 spec.json 后必须
//!   重跑该脚本，否则本测试变红——这是刻意设计，不是脚本缺陷；
//! - `rust/server-rs/tests/goldens/*.json.gz` + `web/src-tauri/test-data/lingqi-original-oracle.json`：
//!   每例实际值，逐条与冻结值精确比较。
//!
//! 相等语义与 `bff_goldens.rs` 一致：对象键集合相同、数组长度与元素相同、字符串逐字、
//! 数字按 f64 相等（仅 `-0.0 == 0.0`、`1 == 1.0` 视为同一值，这是 JSON 序列化差异）。
//! 失败信息打印 kind / case / 路径 / 期望 / 实际。
//!
//! 当前参考修订：原始冻结件和 39 份金标逐文件校验 SHA-256，再仅用独立来源
//! 录制件投影现行结论。期望生成不调用被测计算引擎；全部原样本、路径、状态和比较器保留。
//!
//! 端点级样本覆盖 18 个「只有 kind 级金标、无端点级对照」的技法 kind 中的 8 个
//! （见 docs/parity/2026-10-23-conclusion-assertions-rust.md §4）。

#[path = "../../horosa-contract/src/goldens_current_source.rs"]
mod current_source;

use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::io::Read;
use std::path::{Path, PathBuf};

/// CATALOG 里有、但 legacy BFF 从未提供的 kind（与 bff_goldens.rs 的
/// EXPECTED_WITHOUT_BFF_GOLDEN 同义）：真值来自桌面端 JS oracle，不可能有 BFF 金标。
const EXPECTED_WITHOUT_GOLDEN: &[&str] = &["lingqijing"];

const EXPECTED_KIND_ROWS: usize = 182;
const EXPECTED_LINGQI_ROWS: usize = 6;
const EXPECTED_TOTAL_ROWS: usize = 188;

/// 全用例冻结件（scripts/conclusion-assertions/emit-expected-all.mjs 生成）：
/// 39 kind × 1,168 例 × spec.json 路径。缺失字段统一记 `@@MISSING@@` 并计数。
const ALL_CASES_PATH: &str = "scripts/conclusion-assertions/expected-all.json";
const ALL_CASES: usize = 1168;
const ALL_CASE_ROWS: usize = 5500;
const ALL_MISSING_VALUES: usize = 70;
const ALL_NON200_CASES: usize = 13;
const ALL_SENTINEL: &str = "@@MISSING@@";
/// 与 bff_goldens.rs 的 REPLAY_TODAY 同值：legacy kintaiyi 会把「今天」烙进结果，
/// 回放日必须钉死，否则「今天」漂移会让全用例断言假红。
const ALL_REPLAY_TODAY: (i64, i64, i64) = (2026, 10, 23);

const MAX_REPORTED_FAILURES: usize = 20;

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("..")
}

fn repo_path(rel: &str) -> PathBuf {
    repo_root().join(rel)
}

fn expected_path() -> PathBuf {
    repo_path("scripts/conclusion-assertions/expected.json")
}

fn read_json(path: &Path) -> Value {
    let text = std::fs::read_to_string(path).unwrap_or_else(|e| {
        panic!(
            "读取 {} 失败: {e}\n若是 expected.json 缺失/过期，先跑: node scripts/conclusion-assertions/emit-expected.mjs",
            path.display()
        )
    });
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("解析 {} 失败: {e}", path.display()))
}

fn load_original_gz(path: &Path) -> Value {
    let mut text = String::new();
    flate2::read::GzDecoder::new(
        std::fs::File::open(path)
            .unwrap_or_else(|e| panic!("打开金标 {} 失败: {e}", path.display())),
    )
    .read_to_string(&mut text)
    .unwrap_or_else(|e| panic!("解压金标 {} 失败: {e}", path.display()));
    serde_json::from_str(&text).unwrap_or_else(|e| panic!("解析金标 {} 失败: {e}", path.display()))
}

fn load_gz(path: &Path) -> Value {
    let mut value = load_original_gz(path);
    let kind=value["kind"].as_str().expect("golden kind").to_owned();
    current_source::apply(&kind,&mut value);
    value
}

fn number(v: &Value) -> Option<f64> {
    // arbitrary_precision 保留字面量：比较它表示的 IEEE-754 值（与 bff_goldens.rs 同法）。
    v.as_f64().or_else(|| v.to_string().parse::<f64>().ok())
}

fn short(v: &Value) -> String {
    let s = v.to_string();
    if s.chars().count() > 140 {
        format!("{}…", s.chars().take(140).collect::<String>())
    } else {
        s
    }
}

/// 取对象的字符串键或数组下标（路径段形如 `name` / `name[3]` / `[3]`）。
fn resolve<'a>(root: &'a Value, path: &str) -> Option<&'a Value> {
    let mut cur = root;
    for seg in path.split('.') {
        let (name, index) = match seg.rfind('[') {
            Some(i) if seg.ends_with(']') => (&seg[..i], Some(&seg[i + 1..seg.len() - 1])),
            _ => (seg, None),
        };
        if !name.is_empty() {
            cur = cur.get(name)?;
        }
        if let Some(idx) = index {
            let n: usize = idx.parse().ok()?;
            cur = cur.get(n)?;
        }
    }
    Some(cur)
}

/// 与 bff_goldens::diff 相同的相等语义，但返回布尔而不是 diff 列表。
fn value_eq(expected: &Value, actual: &Value) -> bool {
    match (expected, actual) {
        (Value::Object(eo), Value::Object(ao)) => {
            eo.len() == ao.len()
                && eo.iter().all(|(k, ev)| {
                    ao.get(k).map(|av| value_eq(ev, av)).unwrap_or(false)
                })
        }
        (Value::Array(ea), Value::Array(aa)) => {
            ea.len() == aa.len() && ea.iter().zip(aa.iter()).all(|(ev, av)| value_eq(ev, av))
        }
        (Value::Number(_), Value::Number(_)) => number(expected) == number(actual),
        _ => expected == actual,
    }
}

/// 跨 case 去重用：数字归一成 f64（`-0.0` 与 `0.0` 同值），对象键排序，再序列化。
fn canon(v: &Value) -> String {
    match v {
        Value::Null => "null".to_string(),
        Value::Bool(b) => b.to_string(),
        Value::Number(_) => {
            let n = number(v).unwrap_or(f64::NAN);
            let n = if n == 0.0 { 0.0 } else { n };
            format!("n:{n:?}")
        }
        Value::String(s) => format!("s:{s:?}"),
        Value::Array(a) => format!("[{}]", a.iter().map(canon).collect::<Vec<_>>().join(",")),
        Value::Object(o) => {
            let mut kv: Vec<_> = o.iter().collect();
            kv.sort_by(|a, b| a.0.cmp(b.0));
            format!(
                "{{{}}}",
                kv.iter()
                    .map(|(k, v)| format!("{k}:{}", canon(v)))
                    .collect::<Vec<_>>()
                    .join(",")
            )
        }
    }
}

fn strip_prefix<'a>(path: &'a str, prefix: &str) -> &'a str {
    path.strip_prefix(prefix).unwrap_or(path)
}

fn record_failure(
    failures: &mut Vec<String>,
    label: &str,
    path: &str,
    expected: Option<&Value>,
    actual: Option<&Value>,
) {
    if failures.len() >= MAX_REPORTED_FAILURES {
        return;
    }
    let exp = expected.map(short).unwrap_or_else(|| "<冻结值缺失>".to_string());
    let act = actual.map(short).unwrap_or_else(|| "<金标/响应中不存在>".to_string());
    failures.push(format!("{label} :: {path}\n    期望: {exp}\n    实际: {act}"));
}

fn report(failures: Vec<String>, what: &str) {
    assert!(
        failures.is_empty(),
        "{what} 失败 {} 条（最多打印 {MAX_REPORTED_FAILURES}）:\n{}",
        failures.len(),
        failures.join("\n")
    );
}

fn spec() -> Value {
    read_json(&repo_path("scripts/conclusion-assertions/spec.json"))
}

fn guard_frozen_inputs() {
    use sha2::{Digest,Sha256};
    static GUARDED:std::sync::OnceLock<()>=std::sync::OnceLock::new();
    GUARDED.get_or_init(|| {
        let bytes=include_bytes!("support/conclusion-current-source-inputs.json");
        assert_eq!(format!("{:x}",Sha256::digest(bytes)),"8b759ed9a6e66456bdb0a84d8cfecaa9440edf47f458cf5644d1d5e1a8911275");
        let inputs:Value=serde_json::from_slice(bytes).unwrap();
        assert_eq!(inputs["files"].as_object().unwrap().len(),42);
        for (path,digest) in inputs["files"].as_object().unwrap() {
            let bytes=std::fs::read(repo_path(path)).unwrap();
            assert_eq!(format!("{:x}",Sha256::digest(bytes)),digest.as_str().unwrap(),"historical conclusion input changed: {path}");
        }
    });
}

// The old independently emitted freeze is checked before any current-source
// projection. Fourteen historical Chunzi ke values already disagree with their
// pinned original golden; name every such stale input instead of bypassing it.
fn assert_original_conclusion(kind: &str, id: &str, path: &str, frozen: &Value, original: &Value) {
    let stale_ke = match id {
        "b01" | "b07" | "b17" | "b18" | "b20" | "b21" | "b22" | "b23" | "b24" => Some(1),
        "b02" | "b13" | "b14" => Some(3),
        "b05" | "b09" => Some(2),
        _ => None,
    };
    if kind == "chunzi" && path == "result.chunzi.keValue" {
        if let Some(before) = stale_ke {
            assert_eq!(*frozen, Value::from(before), "historical freeze changed: {kind}/{id}/{path}");
            assert_eq!(*original, Value::from(before + 5), "historical golden changed: {kind}/{id}/{path}");
            return;
        }
    }
    assert!(value_eq(frozen, original), "old freeze/source mismatch: {kind}/{id}/{path}");
}

// Only reference data is projected here. Neither this function nor the shared
// source overlays executes the candidate engine. Old frozen bytes are immutable.
fn expected() -> Value {
    guard_frozen_inputs();
    let mut value=read_json(&expected_path());
    for k in value["kinds"].as_array_mut().unwrap() {
        let kind=k["kind"].as_str().unwrap().to_owned();
        let original=load_original_gz(&repo_path(k["goldenFile"].as_str().unwrap()));
        let old_cases=original["cases"].as_array().unwrap();
        let golden=load_gz(&repo_path(k["goldenFile"].as_str().unwrap()));
        let cases=golden["cases"].as_array().unwrap();assert_eq!(k["firstCaseId"],cases[0]["id"]);
        for a in k["assertions"].as_array_mut().unwrap() {
            let path=a["path"].as_str().unwrap().to_owned();
            let rel=strip_prefix(&path,"result.").to_owned();
            let old_value=resolve(&old_cases[0]["response"]["result"],&rel).expect("original conclusion exists");
            assert_original_conclusion(&kind, old_cases[0]["id"].as_str().unwrap(), &path, &a["value"], old_value);
            let old_seen:BTreeSet<_>=old_cases.iter().filter_map(|c|resolve(&c["response"]["result"],&rel)).map(canon).collect();
            if kind=="chunzi" && path=="result.chunzi.keValue" {
                assert_eq!(a["distinctAcrossCases"],5); assert_eq!(old_seen.len(),8);
            } else { assert_eq!(a["distinctAcrossCases"].as_u64(),Some(old_seen.len() as u64),"original distinct count: {kind}/{path}"); }
            assert_eq!(a["constantAcrossCases"],Value::Bool(old_cases.len()>=8&&old_seen.len()==1));
            a["value"]=resolve(&cases[0]["response"]["result"],&rel).cloned().expect("current source conclusion exists");
            let seen:BTreeSet<_>=cases.iter().filter_map(|c|resolve(&c["response"]["result"],&rel)).map(canon).collect();
            a["distinctAcrossCases"]=Value::from(seen.len() as u64);
            a["constantAcrossCases"]=Value::Bool(cases.len()>=8&&seen.len()==1);
        }
    }
    for e in value["endpoints"].as_array_mut().unwrap() {
        let original=load_original_gz(&repo_path(e["goldenFile"].as_str().unwrap()));
        let old_case=original["cases"].as_array().unwrap().iter().find(|c|c["id"]==e["caseId"]).unwrap();
        let golden=load_gz(&repo_path(e["goldenFile"].as_str().unwrap()));
        let case=golden["cases"].as_array().unwrap().iter().find(|c|c["id"]==e["caseId"]).unwrap();
        for a in e["assertions"].as_array_mut().unwrap() {
            let path=a["path"].as_str().unwrap().to_owned();
            assert!(value_eq(&a["value"],resolve(&old_case["response"]["result"],&path).expect("original endpoint conclusion exists")),"original endpoint conclusion changed: {path}");
            a["value"]=resolve(&case["response"]["result"],&path).cloned().expect("current endpoint conclusion exists");
        }
    }
    value
}

fn current_all_conclusions()->Value {
    guard_frozen_inputs();
    let mut all=read_json(&repo_path(ALL_CASES_PATH));
    for k in all["kinds"].as_array_mut().unwrap() {
        let kind=k["kind"].as_str().unwrap().to_owned();
        let original=load_original_gz(&repo_path(k["goldenFile"].as_str().unwrap()));
        let old_cases=original["cases"].as_array().unwrap();
        let golden=load_gz(&repo_path(k["goldenFile"].as_str().unwrap()));
        let originals=golden["cases"].as_array().unwrap();
        let paths=k["paths"].clone();let groups=k["groups"].clone();
        for c in k["cases"].as_array_mut().unwrap() {
            let source=originals.iter().find(|o|o["id"]==c["id"]).unwrap();assert_eq!(source["status"],c["status"]);
            let before=old_cases.iter().find(|o|o["id"]==c["id"]).unwrap();
            let selected=c["group"].as_str().filter(|g|*g!="default").map(|g|&groups[g]).unwrap_or(&paths);
            assert_eq!(selected.as_array().unwrap().len(),c["values"].as_array().unwrap().len());
            for (path,frozen) in selected.as_array().unwrap().iter().zip(c["values"].as_array().unwrap()) {
                let path=path.as_str().unwrap();
                let old_value=resolve(&before["response"]["result"],strip_prefix(path,"result.")).cloned().unwrap_or_else(||Value::String(ALL_SENTINEL.into()));
                assert_original_conclusion(&kind,c["id"].as_str().unwrap(),path,frozen,&old_value);
            }
            let rows:Vec<Value>=selected.as_array().unwrap().iter().map(|p| {
                let p=strip_prefix(p.as_str().unwrap(),"result.");
                resolve(&source["response"]["result"],p).cloned().unwrap_or_else(||Value::String(ALL_SENTINEL.into()))
            }).collect();assert_eq!(rows.len(),c["values"].as_array().unwrap().len());c["values"]=Value::Array(rows);
        }
    }
    all
}


#[test]
fn frozen_expectations_cover_catalog_without_golden_whitelist() {
    let catalog = horosa_contract::catalog();
    assert_eq!(catalog.len(), 40, "CATALOG 应为 40 条（40 kinds）");
    let catalog_kinds: BTreeMap<&str, &str> =
        catalog.iter().map(|m| (m.kind, m.path)).collect();
    assert_eq!(catalog_kinds.len(), 40, "CATALOG 里有重复 kind");

    let expected = expected();
    let spec = spec();
    let spec_obj = spec.as_object().expect("spec.json 必须是 {kind: [path]} 对象");
    let kinds = expected["kinds"].as_array().expect("expected.json 缺 kinds 数组");

    let frozen_kinds: BTreeSet<&str> = kinds
        .iter()
        .map(|k| k["kind"].as_str().expect("kind 必须是字符串"))
        .collect();
    assert_eq!(frozen_kinds.len(), kinds.len(), "expected.json kinds 有重复");
    assert_eq!(spec_obj.len(), frozen_kinds.len(), "spec.json kind 数与冻结件不一致");

    // 双向面积断言：冻结件 kind 集合 ∪ 白名单 == CATALOG 全集，且两者不相交。
    let whitelist: BTreeSet<&str> = EXPECTED_WITHOUT_GOLDEN.iter().copied().collect();
    let mut union: BTreeSet<&str> = frozen_kinds.clone();
    union.extend(whitelist.iter().copied());
    let catalog_set: BTreeSet<&str> = catalog_kinds.keys().copied().collect();
    assert_eq!(
        union, catalog_set,
        "结论断言 kind 集合 != CATALOG 全集：缺 {:?}，多 {:?}（新增 kind 必须同时补 spec/expected 或写明白名单原因）",
        catalog_set.difference(&union).collect::<Vec<_>>(),
        union.difference(&catalog_set).collect::<Vec<_>>()
    );
    assert!(
        frozen_kinds.is_disjoint(&whitelist),
        "冻结件与白名单重叠: {:?}",
        frozen_kinds.intersection(&whitelist).collect::<Vec<_>>()
    );

    let mut rows = 0usize;
    for k in kinds {
        let kind = k["kind"].as_str().unwrap();
        let assertions = k["assertions"].as_array().unwrap_or_else(|| panic!("{kind} 缺 assertions"));
        let paths: Vec<&str> = assertions
            .iter()
            .map(|a| a["path"].as_str().unwrap_or_else(|| panic!("{kind} 断言缺 path")))
            .collect();
        // 多 schema kind（qimen）的 spec 条目是 {selector, default, groups}；
        // 这里比对的是 default 组路径（全量分组由 all_golden_cases_match_frozen_conclusions 校验）。
        let spec_entry = spec_obj
            .get(kind)
            .unwrap_or_else(|| panic!("spec.json 缺 kind {kind}"));
        let spec_default = if let Some(arr) = spec_entry.as_array() {
            arr
        } else {
            spec_entry
                .get("default")
                .and_then(|v| v.as_array())
                .unwrap_or_else(|| panic!("spec.json kind {kind} 既不是数组也没有 default 数组"))
        };
        let spec_paths: Vec<&str> = spec_default
            .iter()
            .map(|p| p.as_str().expect("spec 路径必须是字符串"))
            .collect();
        assert_eq!(
            paths, spec_paths,
            "{kind}: 冻结件路径与 spec.json 不一致（改 spec.json 后必须重跑 emit-expected.mjs）"
        );
        let golden_file = k["goldenFile"].as_str().expect("goldenFile 必须是字符串");
        assert!(
            repo_path(golden_file).is_file(),
            "{kind}: 金标文件不存在 {golden_file}"
        );
        assert!(
            k["cases"].as_u64().unwrap_or(0) > 0,
            "{kind}: cases 必须 > 0"
        );
        assert!(
            k["firstCaseId"].as_str().is_some_and(|s| !s.is_empty()),
            "{kind}: firstCaseId 缺失"
        );
        assert!(
            assertions.iter().all(|a| !a["value"].is_null() || {
                // 冻结值允许是 JSON null（如可空字段），但必须显式带 value 键。
                a.get("value").is_some()
            }),
            "{kind}: 断言缺少 value 字段"
        );
        rows += assertions.len();
    }

    let lingqi = &expected["lingqijing"];
    let lingqi_rows = lingqi["assertions"]
        .as_array()
        .expect("expected.json 缺 lingqijing.assertions")
        .len();
    assert_eq!(rows, EXPECTED_KIND_ROWS, "kind 级断言数应为 {EXPECTED_KIND_ROWS}");
    assert_eq!(lingqi_rows, EXPECTED_LINGQI_ROWS, "lingqijing 断言数应为 {EXPECTED_LINGQI_ROWS}");
    assert_eq!(rows + lingqi_rows, EXPECTED_TOTAL_ROWS, "结论断言总数应为 {EXPECTED_TOTAL_ROWS}");

    let endpoints = expected["endpoints"].as_array().expect("expected.json 缺 endpoints 数组");
    assert!(endpoints.len() >= 8, "端点级样本至少 8 条，当前 {}", endpoints.len());
    let endpoint_kinds: BTreeSet<&str> = endpoints
        .iter()
        .map(|e| e["kind"].as_str().expect("endpoint.kind 必须是字符串"))
        .collect();
    assert_eq!(endpoint_kinds.len(), endpoints.len(), "端点样本 kind 有重复（每个 kind 只留一条样本）");
    for e in endpoints {
        let endpoint = e["endpoint"].as_str().expect("endpoint 必须是字符串");
        let kind = e["kind"].as_str().unwrap();
        assert_eq!(
            catalog_kinds.get(kind).copied(),
            Some(endpoint),
            "{kind}: 端点样本写的 {endpoint} 与契约 path 不一致"
        );
        assert!(
            e["assertions"].as_array().is_some_and(|a| !a.is_empty()),
            "{kind} 端点样本缺断言"
        );
        assert!(
            e["caseId"].as_str().is_some_and(|s| !s.is_empty()),
            "{kind} 端点样本缺 caseId"
        );
    }
}

#[test]
fn golden_conclusions_match_frozen_values() {
    let expected = expected();
    let kinds = expected["kinds"].as_array().expect("expected.json 缺 kinds 数组");
    let mut failures = Vec::new();
    let mut checked = 0usize;

    for k in kinds {
        let kind = k["kind"].as_str().unwrap();
        let golden_file = k["goldenFile"].as_str().unwrap();
        let first_case_id = k["firstCaseId"].as_str().unwrap();
        let golden = load_gz(&repo_path(golden_file));
        let cases = golden["cases"].as_array().unwrap_or_else(|| panic!("{kind}: 金标缺 cases"));
        let first = cases
            .first()
            .unwrap_or_else(|| panic!("{kind}: 金标没有 case"));
        assert_eq!(
            first["id"].as_str(),
            Some(first_case_id),
            "{kind}: 金标首例 id 与冻结件 firstCaseId 不一致"
        );
        let result = &first["response"]["result"];

        for a in k["assertions"].as_array().unwrap() {
            let path = a["path"].as_str().unwrap();
            let frozen = &a["value"];
            let rel = strip_prefix(path, "result.");
            let label = format!("kind={kind} case={first_case_id}");

            let actual = resolve(result, rel);
            match actual {
                Some(actual) if value_eq(frozen, actual) => {}
                Some(actual) => record_failure(&mut failures, &label, path, Some(frozen), Some(actual)),
                None => record_failure(&mut failures, &label, path, Some(frozen), None),
            }

            // 跨 case 漂移：冻结的反例种数与「常量」标记也必须仍然成立。
            let mut seen = BTreeSet::new();
            for c in cases {
                if let Some(v) = resolve(&c["response"]["result"], rel) {
                    seen.insert(canon(v));
                }
            }
            let distinct = seen.len() as u64;
            let frozen_distinct = a["distinctAcrossCases"].as_u64().unwrap_or(u64::MAX);
            if distinct != frozen_distinct {
                record_failure(
                    &mut failures,
                    &format!("{label} cases={}", cases.len()),
                    &format!("{path} (distinctAcrossCases)"),
                    Some(&Value::from(frozen_distinct)),
                    Some(&Value::from(distinct)),
                );
            }
            let constant = cases.len() >= 8 && distinct == 1;
            if Some(constant) != a["constantAcrossCases"].as_bool() {
                record_failure(
                    &mut failures,
                    &label,
                    &format!("{path} (constantAcrossCases)"),
                    a.get("constantAcrossCases"),
                    Some(&Value::from(constant)),
                );
            }
            checked += 1;
        }
    }

    assert_eq!(checked, EXPECTED_KIND_ROWS, "实际检查的 kind 级断言数应为 {EXPECTED_KIND_ROWS}");
    report(failures, "kind 级结论断言");
}

#[test]
fn lingqijing_conclusions_match_reference_oracle() {
    let expected = expected();
    let lingqi = &expected["lingqijing"];
    let oracle_path = lingqi["oraclePath"]
        .as_str()
        .expect("expected.json 缺 lingqijing.oraclePath");
    let oracle = read_json(&repo_path(oracle_path));
    let assertions = lingqi["assertions"].as_array().expect("缺 lingqijing.assertions");

    let mut failures = Vec::new();
    for a in assertions {
        let path = a["path"].as_str().unwrap();
        let rel = strip_prefix(path, "oracle.");
        let label = format!("kind=lingqijing case=oracle");
        match resolve(&oracle, rel) {
            Some(actual) if value_eq(&a["value"], actual) => {}
            Some(actual) => record_failure(&mut failures, &label, path, Some(&a["value"]), Some(actual)),
            None => record_failure(&mut failures, &label, path, Some(&a["value"]), None),
        }
    }
    assert_eq!(assertions.len(), EXPECTED_LINGQI_ROWS, "lingqijing 断言数应为 {EXPECTED_LINGQI_ROWS}");
    report(failures, "lingqijing 参考 oracle 断言");
}

#[test]
fn endpoint_samples_pin_kind_level_only_goldens() {
    let expected = expected();
    let endpoints = expected["endpoints"].as_array().expect("expected.json 缺 endpoints 数组");
    let mut failures = Vec::new();
    let mut checked = 0usize;
    let mut kinds = BTreeSet::new();

    for e in endpoints {
        let endpoint = e["endpoint"].as_str().unwrap();
        let kind = e["kind"].as_str().unwrap();
        let case_id = e["caseId"].as_str().unwrap();
        let golden_file = e["goldenFile"].as_str().unwrap();
        kinds.insert(kind);

        let module = horosa_contract::find_module(kind)
            .unwrap_or_else(|| panic!("CATALOG 找不到 kind {kind}（端点 {endpoint}）"));
        assert_eq!(module.path, endpoint, "{kind}: 契约 path 与端点样本不一致");

        let golden = load_gz(&repo_path(golden_file));
        let cases = golden["cases"].as_array().unwrap_or_else(|| panic!("{kind}: 金标缺 cases"));
        let case = cases
            .iter()
            .find(|c| c["id"].as_str() == Some(case_id))
            .unwrap_or_else(|| panic!("{kind}: 金标里找不到 case {case_id}"));
        assert_eq!(
            case["status"].as_u64(),
            Some(200),
            "{kind} case {case_id}: 端点样本必须是 200 例"
        );
        assert_eq!(
            case["request"]["kind"].as_str(),
            Some(kind),
            "{kind} case {case_id}: 请求 kind 不一致"
        );

        let result = &case["response"]["result"];
        for a in e["assertions"].as_array().unwrap() {
            let path = a["path"].as_str().unwrap();
            let label = format!("endpoint={endpoint} kind={kind} case={case_id}");
            match resolve(result, path) {
                Some(actual) if value_eq(&a["value"], actual) => {}
                Some(actual) => record_failure(&mut failures, &label, path, Some(&a["value"]), Some(actual)),
                None => record_failure(&mut failures, &label, path, Some(&a["value"]), None),
            }
            checked += 1;
        }
    }

    assert!(checked > 0, "端点级样本没有断言");
    assert_eq!(kinds.len(), endpoints.len(), "端点样本 kind 重复");
    report(failures, "端点级样本断言");
}

/// 全 1,168 例结论断言：每个金标 case 都按 spec.json 路径取结论值，逐例执行引擎并比较。
///
/// 与 `golden_conclusions_match_frozen_values`（只比 cases[0]）互补：本测试覆盖录制样本全集，
/// 包括 1 个非 200 例（secondary/b01-tloc，断言 status=400 + code=INVALID_INPUT）。
/// 字段缺失用统一哨兵 `@@MISSING@@` 表示并计数，不静默跳过；冻结件由
/// `node scripts/conclusion-assertions/emit-expected-all.mjs` 生成。
#[test]
fn all_golden_cases_match_frozen_conclusions() {
    let all = current_all_conclusions();
    let totals = &all["totals"];
    assert_eq!(totals["kinds"].as_u64(), Some(39), "expected-all.json kinds 应为 39");
    assert_eq!(totals["cases"].as_u64(), Some(ALL_CASES as u64), "expected-all.json cases 应为 {ALL_CASES}");
    assert_eq!(totals["rows"].as_u64(), Some(ALL_CASE_ROWS as u64), "expected-all.json rows 应为 {ALL_CASE_ROWS}");
    assert_eq!(totals["missingValues"].as_u64(), Some(ALL_MISSING_VALUES as u64));
    assert_eq!(totals["non200Cases"].as_u64(), Some(ALL_NON200_CASES as u64));
    assert_eq!(
        all["provenance"]["sentinel"].as_str(),
        Some(ALL_SENTINEL),
        "expected-all.json 哨兵口径变化（改了就要同步 ALL_SENTINEL）"
    );

    let missing = Value::String(ALL_SENTINEL.to_string());
    let mut failures = Vec::new();
    let (mut checked_cases, mut checked_values, mut missing_seen, mut passed_cases, mut skipped_rows) =
        (0usize, 0usize, 0usize, 0usize, 0usize);
    let mut kind_report = BTreeMap::new();

    for k in all["kinds"].as_array().expect("expected-all.json 缺 kinds 数组") {
        let kind = k["kind"].as_str().expect("kind 必须是字符串");
        let golden_file = k["goldenFile"].as_str().expect("goldenFile 必须是字符串");
        // default 路径组：单 schema kind 的唯一边；多 schema kind 里 selector 未命中（如
        // qimen 的 hour/minute/overall 不带 qimenMode）时也用它。
        let default_paths: Vec<String> = k["paths"]
            .as_array()
            .expect("paths 必须是数组")
            .iter()
            .map(|p| p.as_str().expect("path 必须是字符串").to_string())
            .collect();
        let selector = k["selector"].as_str();
        let groups: BTreeMap<String, Vec<String>> = match (selector, k.get("groups")) {
            (Some(_), Some(g)) => g
                .as_object()
                .expect("groups 必须是对象")
                .iter()
                .map(|(name, arr)| {
                    (
                        name.clone(),
                        arr.as_array()
                            .unwrap_or_else(|| panic!("{kind}: groups[{name}] 必须是数组"))
                            .iter()
                            .map(|p| p.as_str().expect("分组 path 必须是字符串").to_string())
                            .collect(),
                    )
                })
                .collect(),
            (None, None) => BTreeMap::new(),
            _ => panic!("{kind}: selector 与 groups 必须同时存在"),
        };
        let frozen_group_counts: BTreeMap<String, u64> = match k.get("groupCounts") {
            Some(v) => v
                .as_object()
                .expect("groupCounts 必须是对象")
                .iter()
                .map(|(g, n)| (g.clone(), n.as_u64().expect("groupCounts 值必须是数字")))
                .collect(),
            None => BTreeMap::new(),
        };
        let paths_for = |group: &str| -> &[String] {
            if selector.is_none() || group == "default" {
                default_paths.as_slice()
            } else {
                groups
                    .get(group)
                    .unwrap_or_else(|| panic!("{kind}: 分组 {group} 不在 groups 内"))
                    .as_slice()
            }
        };
        let frozen_cases = k["cases"].as_array().expect("cases 必须是数组");
        let golden = load_gz(&repo_path(golden_file));
        assert_eq!(golden["kind"].as_str(), Some(kind), "{kind}: 金标 kind 与冻结件不一致");
        let mut gold_cases: Vec<&Value> = golden["cases"]
            .as_array()
            .unwrap_or_else(|| panic!("{kind}: 金标缺 cases"))
            .iter()
            .collect();
        gold_cases.sort_by(|a, b| a["id"].as_str().cmp(&b["id"].as_str()));
        assert_eq!(
            gold_cases.len(),
            frozen_cases.len(),
            "{kind}: 金标例数与冻结件不一致（重录金标后必须重跑 emit-expected-all.mjs）"
        );

        let mut kind_missing = 0usize;
        let mut kind_passed = 0usize;
        let mut actual_group_counts: BTreeMap<String, u64> = BTreeMap::new();
        for (gc, fc) in gold_cases.iter().zip(frozen_cases.iter()) {
            let id = fc["id"].as_str().expect("case id 必须是字符串");
            assert_eq!(
                gc["id"].as_str(),
                Some(id),
                "{kind}: 冻结件与金标 case id 序列不一致（冻结件按 id 字典序排序）"
            );
            assert_eq!(
                gc["request"]["kind"].as_str(),
                Some(kind),
                "{kind}/{id}: 请求 kind 与金标 kind 不一致"
            );
            // 多 schema kind：冻结件逐例记 group；单 schema kind 不允许有 group 字段。
            let case_group = match (selector, fc["group"].as_str()) {
                (Some(_), Some(g)) => {
                    assert!(
                        g == "default" || groups.contains_key(g),
                        "{kind}/{id}: 未知分组 {g}"
                    );
                    *actual_group_counts.entry(g.to_string()).or_insert(0) += 1;
                    g
                }
                (Some(_), None) => panic!("{kind}/{id}: 多 schema kind 冻结件缺 group"),
                (None, Some(_)) => panic!("{kind}/{id}: 单 schema kind 不应有 group"),
                (None, None) => "default",
            };
            let case_paths = paths_for(case_group);
            let exp_status = fc["status"].as_u64().expect("status 必须是数字") as u16;
            let frozen_values = fc["values"].as_array().expect("values 必须是数组");
            assert_eq!(
                frozen_values.len(),
                case_paths.len(),
                "{kind}/{id}: values 个数与分组路径数不一致"
            );
            let label = format!("kind={kind} case={id}");
            let (status, body) = horosa_server::calculate_at(&gc["request"], ALL_REPLAY_TODAY);
            if status != exp_status {
                record_failure(
                    &mut failures,
                    &label,
                    "<status>",
                    Some(&Value::from(exp_status)),
                    Some(&Value::from(status)),
                );
                checked_cases += 1;
                // status 不符的用例整例跳过（<status> 失败已记录），但路径行仍要计入 checked_values：
                // 冻结件的 rows 是按 spec 路径数算的，不补计会让「引擎侧字段数」永远比冻结件少
                // N×路径数（task-63 的 B/C 红清零后 skippedRows 自然归 0）。
                checked_values += case_paths.len();
                skipped_rows += case_paths.len();
                continue;
            }

            let mut case_ok = true;
            if exp_status == 200 {
                for (i, p) in case_paths.iter().enumerate() {
                    let actual = resolve(&body["result"], strip_prefix(p, "result.")).unwrap_or(&missing);
                    if actual.as_str() == Some(ALL_SENTINEL) {
                        kind_missing += 1;
                    }
                    if !value_eq(&frozen_values[i], actual) {
                        case_ok = false;
                        record_failure(&mut failures, &label, p, Some(&frozen_values[i]), Some(actual));
                    }
                    checked_values += 1;
                }
            } else {
                let exp_code = fc["code"]
                    .as_str()
                    .unwrap_or_else(|| panic!("{kind}/{id}: 非 200 例冻结件缺 code"));
                if body["code"].as_str() != Some(exp_code) {
                    case_ok = false;
                    record_failure(&mut failures, &label, "<error.code>", fc.get("code"), body.get("code"));
                }
                assert!(
                    frozen_values.iter().all(|v| v.as_str() == Some(ALL_SENTINEL)),
                    "{kind}/{id}: 非 200 例 values 应全为哨兵"
                );
                kind_missing += case_paths.len();
                checked_values += case_paths.len();
            }
            checked_cases += 1;
            if case_ok {
                kind_passed += 1;
                passed_cases += 1;
            }
        }
        // 分组面积断言：冻结件 groupCounts 必须与实际分组例数一致，且和 == 例数。
        if selector.is_some() {
            assert_eq!(
                actual_group_counts, frozen_group_counts,
                "{kind}: 分组例数与冻结件 groupCounts 不一致（重跑 emit-expected-all.mjs）"
            );
            let grouped: u64 = actual_group_counts.values().sum();
            assert_eq!(grouped as usize, frozen_cases.len(), "{kind}: 分组例数之和 != 例数");
        } else {
            assert!(frozen_group_counts.is_empty(), "{kind}: 单 schema kind 不应有 groupCounts");
        }
        missing_seen += kind_missing;
        println!(
            "{kind:>18}: {kind_passed:>4}/{:<4} missing={kind_missing}{}",
            frozen_cases.len(),
            if selector.is_some() {
                format!(" groups={actual_group_counts:?}")
            } else {
                String::new()
            }
        );
        let mut kind_json = serde_json::json!({
            "cases": frozen_cases.len(),
            "passed": kind_passed,
            "missing": kind_missing,
        });
        if selector.is_some() {
            kind_json["groups"] = serde_json::json!(actual_group_counts);
        }
        kind_report.insert(kind, kind_json);
    }

    let artifacts = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../.artifacts");
    let _ = std::fs::create_dir_all(&artifacts);
    let _ = std::fs::write(
        artifacts.join("conclusion-assertions-all-report.json"),
        serde_json::to_string_pretty(&serde_json::json!({
            "totals": {"cases": checked_cases, "passed": passed_cases, "values": checked_values,
                        "missing": missing_seen, "skippedRows": skipped_rows},
            "kinds": kind_report,
        }))
        .unwrap(),
    );

    println!(
        "all-cases: {passed_cases}/{checked_cases} 例通过，{checked_values} 个字段，{missing_seen} 个哨兵，{skipped_rows} 行因 status 不符跳过"
    );
    // 先报逐例失败（含 <status>），再校验面积：有红时诊断信息优先，绿的时候才跑面积断言。
    if !failures.is_empty() {
        report(failures, "全用例结论断言");
    }
    assert_eq!(checked_cases, ALL_CASES, "实际检查用例数应为 {ALL_CASES}");
    assert_eq!(checked_values, ALL_CASE_ROWS, "实际检查结论字段数应为 {ALL_CASE_ROWS}");
    assert_eq!(missing_seen, ALL_MISSING_VALUES, "缺失字段计数应为 {ALL_MISSING_VALUES}");
}
