//! End-to-end integration tests for `xuanyu-mcp` (protocol, tools, read-only guard,
//! celebrity cache extraction, isolated SQLite archives, and multi-client installer).

use std::fs;
use std::io::Cursor;

use serde_json::{json, Value};
use tempfile::tempdir;

use xuanyu_mcp::installer::{
    build_server_args, inspect_client_registration, run_install, ClientPaths, ClientTarget,
    InstallOptions,
};
use xuanyu_mcp::paths::{apply_process_environment, resolve_paths, PathOverrides};
use xuanyu_mcp::protocol::{dispatch_message, read_frame, write_frame, Framing, ServerContext};

async fn isolated_context(read_only: bool) -> (tempfile::TempDir, ServerContext) {
    let dir = tempdir().expect("tempdir");
    let overrides = PathOverrides {
        data_dir: Some(dir.path().join("data")),
        ..Default::default()
    };
    let mut paths = resolve_paths(&overrides);
    paths.cache_dir = dir.path().join("cache");
    apply_process_environment(&paths).expect("apply env");
    let storage = xuanyu_service::storage::Storage::open_at(paths.archive_db.clone())
        .await
        .expect("open temp sqlite");
    let ctx = ServerContext::with_storage(paths, Some(storage), read_only);
    (dir, ctx)
}

#[tokio::test]
async fn mcp_protocol_lifecycle_and_framing() {
    let (_tmp, ctx) = isolated_context(false).await;

    // 1. Initialize & version negotiation
    let init_req = json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": { "protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": { "name": "test", "version": "1" } }
    });
    let init_resp = dispatch_message(&ctx, &init_req.to_string())
        .await
        .expect("init response");
    assert_eq!(init_resp["result"]["protocolVersion"], "2025-03-26");
    assert_eq!(init_resp["result"]["serverInfo"]["name"], "xuanyu-mcp");

    // 2. Notification produces no response
    let notif = json!({ "jsonrpc": "2.0", "method": "notifications/initialized" });
    assert!(dispatch_message(&ctx, &notif.to_string()).await.is_none());

    // 3. Ping
    let ping = dispatch_message(&ctx, r#"{"jsonrpc":"2.0","id":"p1","method":"ping"}"#)
        .await
        .unwrap();
    assert_eq!(ping["result"], json!({}));

    // 4. tools/list has all 19 tools with standard annotations
    let list = dispatch_message(&ctx, r#"{"jsonrpc":"2.0","id":2,"method":"tools/list"}"#)
        .await
        .unwrap();
    let tools = list["result"]["tools"].as_array().expect("tools array");
    assert_eq!(tools.len(), 19);
    for tool in tools {
        let name = tool["name"].as_str().unwrap();
        let ann = &tool["annotations"];
        assert!(ann.is_object(), "missing annotations for {name}");
        assert_eq!(ann["destructiveHint"], json!(false), "{name} must never be destructive");
        assert_eq!(ann["openWorldHint"], json!(false));
        if name == "archive_save" {
            assert_eq!(ann["readOnlyHint"], json!(false));
        } else {
            assert_eq!(ann["readOnlyHint"], json!(true));
        }
    }

    // 5. resources/list & prompts/list
    let rlist = dispatch_message(&ctx, r#"{"jsonrpc":"2.0","id":3,"method":"resources/list"}"#)
        .await
        .unwrap();
    assert_eq!(rlist["result"]["resources"].as_array().unwrap().len(), 4);

    let plist = dispatch_message(&ctx, r#"{"jsonrpc":"2.0","id":4,"method":"prompts/list"}"#)
        .await
        .unwrap();
    assert_eq!(plist["result"]["prompts"].as_array().unwrap().len(), 5);

    // 6. Framing round-trip for both NDJSON and Content-Length
    let mut buf = Vec::new();
    write_frame(&mut buf, &ping, Framing::LineDelimited).unwrap();
    let mut cur = Cursor::new(buf);
    let (decoded, mode) = read_frame(&mut cur).unwrap().unwrap();
    assert_eq!(mode, Framing::LineDelimited);
    assert_eq!(serde_json::from_str::<Value>(&decoded).unwrap(), ping);

    let mut cl_buf = Vec::new();
    write_frame(&mut cl_buf, &ping, Framing::ContentLength).unwrap();
    let mut cl_cur = Cursor::new(cl_buf);
    let (decoded_cl, mode_cl) = read_frame(&mut cl_cur).unwrap().unwrap();
    assert_eq!(mode_cl, Framing::ContentLength);
    assert_eq!(serde_json::from_str::<Value>(&decoded_cl).unwrap(), ping);

    // 7. Error codes
    let parse_err = dispatch_message(&ctx, "{bad json").await.unwrap();
    assert_eq!(parse_err["error"]["code"], json!(-32700));
    let unknown_method = dispatch_message(&ctx, r#"{"jsonrpc":"2.0","id":9,"method":"foo/bar"}"#)
        .await
        .unwrap();
    assert_eq!(unknown_method["error"]["code"], json!(-32601));
}

#[tokio::test]
async fn real_offline_tools_bazi_ziwei_calendar_dianji_xuanshi_celebrity() {
    let (_tmp, ctx) = isolated_context(false).await;

    // 1. Bazi compact vs full pillar parity
    let bazi_args = json!({
        "kind": "bazi",
        "date": "1990-01-01",
        "time": "12:00",
        "gender": "男",
        "detail": "compact"
    });
    let bazi_compact = xuanyu_mcp::tools::call_tool_raw(&ctx, "chart_calculate", bazi_args)
        .await
        .expect("bazi compact");
    let bazi_full = xuanyu_mcp::tools::call_tool_raw(
        &ctx,
        "chart_calculate",
        json!({ "kind": "bazi", "date": "1990-01-01", "time": "12:00:00", "gender": "male", "detail": "full" }),
    )
    .await
    .expect("bazi full");
    assert_eq!(
        bazi_compact["result"]["fourColumns"]["year"]["ganzi"],
        bazi_full["result"]["bazi"]["fourColumns"]["year"]["ganzi"]
    );
    assert_eq!(
        bazi_compact["result"]["fourColumns"]["day"]["ganzi"],
        bazi_full["result"]["bazi"]["fourColumns"]["day"]["ganzi"]
    );

    // 2. Batch calculation (bazi + ziwei + astrology)
    let batch = xuanyu_mcp::tools::call_tool_raw(
        &ctx,
        "chart_calculate_batch",
        json!({ "kinds": ["bazi", "ziwei", "astrology"], "date": "1990-05-18", "time": "10:30", "gender": "female" }),
    )
    .await
    .expect("batch");
    assert_eq!(batch["batchCount"], json!(3));
    assert!(batch["charts"]["bazi"]["result"].is_object());
    assert!(batch["charts"]["ziwei"]["result"].is_object());
    assert!(batch["charts"]["astrology"]["result"].is_object());

    // 3. Native predict endpoint (liuyao/pan)
    let liuyao = xuanyu_mcp::tools::call_tool_raw(
        &ctx,
        "chart_predict_native",
        json!({ "endpoint": "liuyao/pan", "params": { "yaos": [1, 1, 1, 0, 0, 0], "moving": [0], "dayGan": "甲" } }),
    )
    .await
    .expect("liuyao");
    assert_eq!(liuyao["response"]["ResultCode"], json!(0));

    // 4. Calendar & 24 solar terms
    let jieqi = xuanyu_mcp::tools::call_tool_raw(&ctx, "calendar_jieqi", json!({ "year": 2026 }))
        .await
        .expect("jieqi 2026");
    assert!(jieqi.is_object());

    // 5. DianJi search & chapter pagination
    let dj_cat = xuanyu_mcp::tools::call_tool_raw(&ctx, "dianji_catalog", json!({ "limit": 5 }))
        .await
        .expect("dianji catalog");
    assert!(dj_cat["totalBooks"].as_u64().unwrap_or(0) >= 100);
    let first_id = dj_cat["books"][0]["id"].as_str().unwrap().to_owned();
    let dj_ch = xuanyu_mcp::tools::call_tool_raw(
        &ctx,
        "dianji_chapter",
        json!({ "id": first_id, "idx": 0, "max_chars": 300 }),
    )
    .await
    .expect("dianji chapter");
    assert!(dj_ch.is_object());

    // 6. XuanShi summary & search
    let xs = xuanyu_mcp::tools::call_tool_raw(&ctx, "xuanshi_search", json!({ "q": "诸葛亮", "limit": 3 }))
        .await
        .expect("xuanshi search");
    assert!(xs["count"].as_u64().unwrap_or(0) >= 1);

    // 7. Celebrity search & lazy gz extraction
    if ctx.paths.astrodata_path.is_some() {
        let celeb = xuanyu_mcp::tools::call_tool_raw(
            &ctx,
            "celebrity_search",
            json!({ "query": "Einstein", "limit": 3 }),
        )
        .await
        .expect("celebrity search");
        assert!(celeb["attribution"]
            .as_str()
            .unwrap()
            .contains("Astro-Databank"));
        assert!(celeb["total"].as_i64().unwrap_or(0) >= 1);
    }
}

#[tokio::test]
async fn archive_save_and_read_only_guard_work_on_isolated_db() {
    let (_tmp, ctx_rw) = isolated_context(false).await;

    let saved = xuanyu_mcp::tools::call_tool_raw(
        &ctx_rw,
        "archive_save",
        json!({
            "name": "测试命主·八字",
            "kind": "bazi",
            "date": "1992-08-15",
            "time": "08:30",
            "gender": "女",
            "notes": "MCP 集成测试",
            "tags": ["测试"]
        }),
    )
    .await
    .expect("save archive");
    assert_eq!(saved["saved"], json!(true));
    let id = saved["id"].as_str().expect("saved uuid").to_owned();

    let listed = xuanyu_mcp::tools::call_tool_raw(&ctx_rw, "archive_list", json!({ "search": "测试命主" }))
        .await
        .expect("list archive");
    assert_eq!(listed["total"], json!(1));

    let fetched = xuanyu_mcp::tools::call_tool_raw(&ctx_rw, "archive_get", json!({ "id": id }))
        .await
        .expect("get archive");
    assert_eq!(fetched["name"], json!("测试命主·八字"));

    // Read-only context must refuse archive_save while still allowing reads
    let ctx_ro = ServerContext::with_storage(
        (*ctx_rw.paths).clone(),
        ctx_rw.storage.clone(),
        true,
    );
    let denied = xuanyu_mcp::tools::call_tool_raw(
        &ctx_ro,
        "archive_save",
        json!({ "name": "应被拦截", "kind": "bazi", "date": "1992-08-15" }),
    )
    .await;
    assert!(denied.is_err());
    assert!(denied.unwrap_err().contains("--read-only"));

    let still_readable = xuanyu_mcp::tools::call_tool_raw(&ctx_ro, "archive_list", json!({}))
        .await
        .expect("read-only can list");
    assert_eq!(still_readable["total"], json!(1));
}

#[test]
fn installer_preserves_existing_configs_handles_empty_json_and_roundtrips_codex_toml() {
    let tmp = tempdir().expect("tempdir");
    let home = tmp.path().join("home");
    let appdata = tmp.path().join("appdata");
    let paths = ClientPaths::from_roots(&home, Some(&appdata));

    // Seed realistic pre-existing configs:
    // 1. Claude Code with an existing unrelated MCP server
    fs::create_dir_all(&home).unwrap();
    fs::write(
        &paths.claude_code_config,
        r#"{"numStartups": 9, "mcpServers": {"other": {"command": "other.exe"}}}"#,
    )
    .unwrap();
    // 2. Antigravity with a 0-byte empty file (matching real machine observation)
    fs::create_dir_all(paths.antigravity_config.parent().unwrap()).unwrap();
    fs::write(&paths.antigravity_config, "").unwrap();
    // 3. Codex config.toml with comments and complex Windows quoted hook sections
    fs::create_dir_all(paths.codex_config.parent().unwrap()).unwrap();
    let original_toml = "# user comment\n[mcp_servers.node_repl]\ncommand = \"node\"\n\n[hooks.state.'C:\\Users\\mi\\.codex\\hooks.json:session_start:0:0']\nenabled = true\n";
    fs::write(&paths.codex_config, original_toml).unwrap();
    // 4. Shared ~/.agents/skills dir exists
    fs::create_dir_all(paths.agents_shared_skill.parent().unwrap().parent().unwrap()).unwrap();

    let exe = home.join("bin").join("xuanyu-mcp.exe");
    let opts = InstallOptions {
        targets: ClientTarget::all(),
        command_path: exe.clone(),
        server_args: build_server_args(false, None, None),
        read_only: false,
        dry_run: true,
        uninstall: false,
    };

    // Dry-run must not modify any file
    let dry_reports = run_install(&paths, &opts).expect("dry run");
    assert!(!dry_reports.is_empty());
    assert_eq!(fs::read_to_string(&paths.antigravity_config).unwrap(), "");
    assert_eq!(fs::read_to_string(&paths.codex_config).unwrap(), original_toml);

    // Real install
    let install_opts = InstallOptions { dry_run: false, ..opts.clone() };
    let reports = run_install(&paths, &install_opts).expect("install");
    assert!(reports.iter().any(|r| r.backup.is_some()));

    // Verify existing Claude Code entries untouched and xuanyu added
    let cc: Value = serde_json::from_str(&fs::read_to_string(&paths.claude_code_config).unwrap()).unwrap();
    assert_eq!(cc["numStartups"], json!(9));
    assert_eq!(cc["mcpServers"]["other"]["command"], json!("other.exe"));
    assert_eq!(cc["mcpServers"]["xuanyu"]["args"], json!(["serve"]));

    // Verify Antigravity initialized cleanly from 0-byte file
    let ag: Value = serde_json::from_str(&fs::read_to_string(&paths.antigravity_config).unwrap()).unwrap();
    assert_eq!(ag["mcpServers"]["xuanyu"]["args"], json!(["serve"]));
    assert!(paths.antigravity_skill.is_file());
    assert!(paths.claude_code_skill.is_file());
    assert!(paths.codex_skill.is_file());
    assert!(paths.agents_shared_skill.is_file());

    // Verify Codex TOML preserved comments & complex hook section verbatim
    let toml_after = fs::read_to_string(&paths.codex_config).unwrap();
    assert!(toml_after.contains("# user comment"));
    assert!(toml_after.contains("[mcp_servers.node_repl]"));
    assert!(toml_after.contains("[hooks.state.'C:\\Users\\mi\\.codex\\hooks.json:session_start:0:0']"));
    assert!(toml_after.contains("[mcp_servers.xuanyu]"));

    let status = inspect_client_registration(&paths);
    assert_eq!(status["claudeCode"]["mcpRegistered"], json!(true));
    assert_eq!(status["claudeDesktop"]["mcpRegistered"], json!(true));
    assert_eq!(status["codex"]["mcpRegistered"], json!(true));
    assert_eq!(status["antigravity"]["mcpRegistered"], json!(true));

    // Uninstall restores Codex TOML cleanly and removes skills + xuanyu entries only
    let uninstall_opts = InstallOptions { dry_run: false, uninstall: true, ..opts };
    run_install(&paths, &uninstall_opts).expect("uninstall");
    let toml_restored = fs::read_to_string(&paths.codex_config).unwrap();
    assert_eq!(toml_restored, original_toml);
    let cc_after: Value = serde_json::from_str(&fs::read_to_string(&paths.claude_code_config).unwrap()).unwrap();
    assert_eq!(cc_after["mcpServers"]["other"]["command"], json!("other.exe"));
    assert!(cc_after["mcpServers"].get("xuanyu").is_none());
    assert!(!paths.antigravity_skill.exists());
    assert!(!paths.claude_code_skill.exists());

    // Malformed non-empty JSON must be rejected without overwriting
    fs::write(&paths.antigravity_config, "{not valid json").unwrap();
    let bad = run_install(
        &paths,
        &InstallOptions {
            targets: vec![ClientTarget::Antigravity],
            ..install_opts
        },
    );
    assert!(bad.is_err());
    assert_eq!(fs::read_to_string(&paths.antigravity_config).unwrap(), "{not valid json");

    // Inspect client details detects malformed JSON, path drift, read-only flags, and snippets
    fs::write(&paths.antigravity_config, "{not valid json").unwrap();
    let other_exe = home.join("bin").join("moved-xuanyu-mcp.exe");
    fs::create_dir_all(other_exe.parent().unwrap()).unwrap();
    fs::write(&other_exe, b"stub").unwrap();
    let ro_args = build_server_args(true, Some(&home.join("mcp-data")), None);
    run_install(
        &paths,
        &InstallOptions {
            targets: vec![ClientTarget::ClaudeCode, ClientTarget::Codex],
            command_path: other_exe.clone(),
            server_args: ro_args.clone(),
            read_only: true,
            dry_run: false,
            uninstall: false,
        },
    )
    .expect("install with read-only & isolated data dir");

    let details = xuanyu_mcp::installer::inspect_client_details(
        &paths,
        Some(&exe),
        Some(&build_server_args(false, None, None)),
    );
    assert_eq!(details.len(), 4);
    let ag_info = details.iter().find(|d| d.id == "antigravity").unwrap();
    assert!(!ag_info.config_valid);
    assert!(ag_info.config_error.is_some());

    let cc_info = details.iter().find(|d| d.id == "claude-code").unwrap();
    assert!(cc_info.mcp_registered);
    assert!(cc_info.command_exists);
    assert!(cc_info.read_only_enabled);
    assert!(cc_info.isolated_data_dir);
    assert!(cc_info.needs_sync, "drift against expected exe & args must set needs_sync");

    let cx_info = details.iter().find(|d| d.id == "codex").unwrap();
    assert!(cx_info.mcp_registered);
    assert!(cx_info.read_only_enabled);
    assert!(cx_info.isolated_data_dir);
    assert!(cx_info.skill_installed && cx_info.skill_up_to_date);

    let snippets = xuanyu_mcp::installer::build_manual_snippets(&other_exe, &ro_args);
    assert!(snippets["json"].as_str().unwrap().contains("mcpServers"));
    assert!(snippets["toml"].as_str().unwrap().contains("[mcp_servers.xuanyu]"));
}
