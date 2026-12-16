//! Original service responses recorded by generate-backend-xuanshi-events-oracle.py.
//! The fixture covers live read-only resources, filtering, pagination and related data.

use xuanyu_core::xuanshi::handle_xuanshi_rpc;
use serde_json::Value;

#[test]
fn events_map_graph_timeline_and_facets_match_original_service() {
    let fixture: Value =
        serde_json::from_str(include_str!("fixtures/xuanshi-events-original.json"))
            .expect("valid original-source fixture");
    for case in fixture["cases"].as_array().expect("oracle cases") {
        let name = case["name"].as_str().unwrap();
        let action = case["action"].as_str().unwrap();
        let started = std::time::Instant::now();
        let actual = handle_xuanshi_rpc(action, &case["payload"])
            .unwrap_or_else(|error| panic!("{name}: {error}"));
        if std::env::var_os("XUANYU_XUANSHI_PROFILE").is_some() {
            eprintln!("{name}: {:?}", started.elapsed());
        }
        assert_eq!(actual, case["expected"], "original-source case {name}");
    }
}

/// The service must reject abusive text before opening any database or doing
/// a search, including for endpoints that do not themselves consume `q`.
#[test]
fn oversized_search_terms_fail_before_database_access() {
    const CHILD: &str = "XUANYU_XUANSHI_QUERY_LIMIT_CHILD";
    if std::env::var_os(CHILD).is_some() {
        let actions = [
            "summary",
            "events",
            "event",
            "map",
            "persons_graph",
            "timeline",
            "facets",
            "events_meta",
            "celestial",
            "celestial_event",
            "microchronology",
            "decade_omens",
            "celestial_term_profile",
            "figures",
            "figure",
            "techniques",
            "technique",
            "celestial_terms",
            "celestial_term",
            "dynasties",
            "dynasty",
            "stories",
            "story",
            "channels",
            "search",
            "daily",
        ];
        let huge = serde_json::json!({"q": "x".repeat(8 * 1024 * 1024)});
        let start = std::time::Instant::now();
        for action in actions {
            let error = handle_xuanshi_rpc(action, &huge).unwrap_err();
            assert!(error.contains("检索参数"), "{action}: {error}");
        }
        assert!(
            start.elapsed() < std::time::Duration::from_secs(5),
            "large inputs were not rejected promptly"
        );

        for request in [
            serde_json::json!({"q": "汉".repeat(513)}),
            serde_json::json!({"query": "x".repeat(513)}),
            serde_json::json!({"keyword": "x".repeat(513)}),
            serde_json::json!({"search_text": "x".repeat(513)}),
            serde_json::json!({"q_any": vec!["汉"; 33]}),
            serde_json::json!({"q_any": ["汉".repeat(201)]}),
            serde_json::json!({"q_any": vec!["汉".repeat(100); 21]}),
            serde_json::json!({"q_any": [{"query": "nested"}]}),
            serde_json::json!({"q_any": "not-an-array"}),
            serde_json::json!({"q": ["not-a-string"]}),
        ] {
            let error = handle_xuanshi_rpc("events", &request).unwrap_err();
            assert!(error.contains("检索参数"), "{request}: {error}");
        }
        // Exactly 512 Unicode scalars and 2,048 q_any scalars are accepted;
        // the configured missing database must then be the reason for failure.
        for request in [
            serde_json::json!({"q":"汉".repeat(512)}),
            serde_json::json!({"q_any":vec!["汉".repeat(64); 32]}),
        ] {
            let error = handle_xuanshi_rpc("events", &request).unwrap_err();
            assert!(
                error.contains("数据库未找到"),
                "valid Unicode query was rejected: {error}"
            );
        }
        return;
    }
    let missing = unique_test_path("query-limits");
    assert!(!missing.exists());
    let output = std::process::Command::new(std::env::current_exe().unwrap())
        .args([
            "--exact",
            "oversized_search_terms_fail_before_database_access",
        ])
        .env(CHILD, "1")
        .env("XUANYU_XUANSHI_DATA_DIR", &missing)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "child failed: {}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(!missing.exists());
}

fn unique_test_path(tag: &str) -> std::path::PathBuf {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    std::env::temp_dir().join(format!(
        "xuanyu-xuanshi-{tag}-{}-{stamp}",
        std::process::id()
    ))
}

/// Each child has its own data directory, so no test mutates another request's
/// environment. SQL NULL remains different from a missing required column.
#[test]
fn incomplete_event_and_map_schemas_fail_closed_but_null_fields_are_valid() {
    const CHILD: &str = "XUANYU_XUANSHI_SCHEMA_CHILD";
    if let Ok(scenario) = std::env::var(CHILD) {
        if scenario == "valid" {
            let events = handle_xuanshi_rpc("events", &serde_json::json!({})).unwrap();
            assert_eq!(events["total"], 1);
            assert_eq!(events["items"][0]["original_text"], "");
            assert_eq!(events["items"][0]["paragraph_no"], Value::Null);
            assert_eq!(events["items"][0]["techniques"], "");
            let searched = handle_xuanshi_rpc("search", &serde_json::json!({"q":"歷法"})).unwrap();
            assert_eq!(searched[0]["event_id"], "E1");
            let alternative = handle_xuanshi_rpc(
                "events",
                &serde_json::json!({"q":"not found","q_any":["历法"]}),
            )
            .unwrap();
            assert_eq!(alternative["total"], 1);
            assert_eq!(
                handle_xuanshi_rpc("timeline", &serde_json::json!({})).unwrap()["classified"],
                1
            );
            assert_eq!(
                handle_xuanshi_rpc("map", &serde_json::json!({})).unwrap()["points"][0]
                    ["by_history"],
                serde_json::json!({})
            );
        } else if scenario == "map" {
            let error = handle_xuanshi_rpc("map", &serde_json::json!({})).unwrap_err();
            assert!(error.contains("by_history_json"), "{error}");
        } else {
            let missing_column = if scenario == "empty" {
                "original_text"
            } else {
                &scenario
            };
            for action in [
                "events",
                "event",
                "timeline",
                "facets",
                "events_meta",
                "search",
            ] {
                let payload = serde_json::json!({"id":"E1", "q":"历法"});
                let error = handle_xuanshi_rpc(action, &payload).unwrap_err();
                assert!(error.contains(missing_column), "{action}: {error}");
            }
        }
        return;
    }

    const EVENT_COLUMNS: &[&str] = &[
        "event_id",
        "tradition",
        "corpus",
        "genre",
        "history",
        "volume_no",
        "citation",
        "title",
        "period",
        "region",
        "dynasty",
        "operators",
        "targets",
        "techniques",
        "trigger",
        "procedure",
        "outcome",
        "evidence",
        "original_text",
        "version_risk",
        "reliability_note",
        "cross_ref",
        "paragraph_no",
    ];
    for scenario in [
        "valid",
        "original_text",
        "evidence",
        "paragraph_no",
        "empty",
        "map",
    ] {
        let root = unique_test_path(scenario);
        std::fs::create_dir(&root).unwrap();
        let public = root.join("public_data.sqlite");
        let editorial = root.join("editorial.sqlite");
        {
            let conn = rusqlite::Connection::open(&public).unwrap();
            let missing_column = if scenario == "empty" {
                "original_text"
            } else {
                scenario
            };
            let columns = EVENT_COLUMNS
                .iter()
                .filter(|name| **name != missing_column)
                .map(|name| format!("{name} TEXT"))
                .collect::<Vec<_>>()
                .join(",");
            conn.execute_batch(&format!("CREATE TABLE xuanxue_event ({columns});"))
                .unwrap();
            if scenario != "empty" {
                conn.execute_batch("INSERT INTO xuanxue_event (event_id,tradition,history,volume_no,title,period,dynasty) VALUES ('E1','正史','史記','1','历法','唐','唐');").unwrap();
            }
            let map_columns = if scenario == "map" {
                "modern TEXT,lng REAL,lat REAL,count INTEGER,ancient_names_json TEXT,by_period_json TEXT"
            } else {
                "modern TEXT,lng REAL,lat REAL,count INTEGER,ancient_names_json TEXT,by_period_json TEXT,by_history_json TEXT"
            };
            conn.execute_batch(&format!("CREATE TABLE map_point ({map_columns}); INSERT INTO map_point (modern,lng,lat,count) VALUES ('长安',1,2,1);")).unwrap();
        }
        {
            let conn = rusqlite::Connection::open(&editorial).unwrap();
            conn.execute_batch("CREATE TABLE translation (source_ref TEXT, modern_text TEXT, annotation TEXT, source_kind TEXT, status TEXT);").unwrap();
        }
        let output = std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "incomplete_event_and_map_schemas_fail_closed_but_null_fields_are_valid",
            ])
            .env(CHILD, scenario)
            .env("XUANYU_XUANSHI_DATA_DIR", &root)
            .output()
            .unwrap();
        // Remove only the two files and directory created by this test, even
        // when the child reports a failure.
        std::fs::remove_file(public).unwrap();
        std::fs::remove_file(editorial).unwrap();
        std::fs::remove_dir(root).unwrap();
        assert!(
            output.status.success(),
            "{scenario}: {}\n{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
    }
}
