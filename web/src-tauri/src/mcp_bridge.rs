//! Desktop Tauri commands for one-click AI client MCP & Skill configuration,
//! uninstallation, and full environment diagnostics.

#[cfg(any(target_os = "android", target_os = "ios"))]
use serde_json::json;
use serde_json::Value;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod desktop {
    use std::path::{Path, PathBuf};

    use serde_json::{json, Value};
    use tauri::Manager;
    use tauri_plugin_opener::OpenerExt;
    use xuanyu_mcp::doctor;
    use xuanyu_mcp::installer::{
        self, ClientPaths, ClientTarget, InstallOptions,
    };
    use xuanyu_mcp::paths::{self, PathOverrides};
    use xuanyu_mcp::protocol::ServerContext;

    use crate::portless_storage::NativeStorage;

    const MCP_BINARY_NAME: &str = if cfg!(target_os = "windows") {
        "xuanyu-mcp.exe"
    } else {
        "xuanyu-mcp"
    };

    /// Locate the bundled or workspace-built `xuanyu-mcp` executable.
    fn resolve_mcp_binary(app: &tauri::AppHandle) -> Option<PathBuf> {
        let mut candidates: Vec<PathBuf> = Vec::new();
        if let Ok(res_dir) = app.path().resource_dir() {
            candidates.push(res_dir.join("bin").join(MCP_BINARY_NAME));
            candidates.push(res_dir.join(MCP_BINARY_NAME));
            if let Some(parent) = res_dir.parent() {
                candidates.push(parent.join(MCP_BINARY_NAME));
                candidates.push(parent.join("bin").join(MCP_BINARY_NAME));
            }
        }
        if let Ok(exe) = std::env::current_exe() {
            if let Some(exe_dir) = exe.parent() {
                candidates.push(exe_dir.join(MCP_BINARY_NAME));
                candidates.push(exe_dir.join("bin").join(MCP_BINARY_NAME));
                candidates.push(exe_dir.join("resources").join("bin").join(MCP_BINARY_NAME));
            }
        }
        // Development workspace fallbacks (release preferred over debug)
        if let Some(ws) = paths::find_workspace_root() {
            candidates.push(ws.join("target").join("release").join(MCP_BINARY_NAME));
            candidates.push(ws.join("target").join("debug").join(MCP_BINARY_NAME));
        }
        candidates.into_iter().find(|p| p.is_file())
    }

    fn resolve_resources_root(app: &tauri::AppHandle) -> Option<PathBuf> {
        if let Ok(res_dir) = app.path().resource_dir() {
            if res_dir.join("ephe").is_dir() {
                return Some(res_dir);
            }
        }
        None
    }

    fn effective_data_dir(storage: &NativeStorage, isolate_data: bool) -> PathBuf {
        let base = storage.data_dir();
        if isolate_data {
            base.join("mcp-data")
        } else {
            base
        }
    }

    fn build_expected_args(
        app: &tauri::AppHandle,
        storage: &NativeStorage,
        read_only: bool,
        isolate_data: bool,
    ) -> Vec<String> {
        let data_override = isolate_data.then(|| effective_data_dir(storage, true));
        // Only pass --resources-dir when the resource dir isn't the binary's own parent.
        let res_override = resolve_resources_root(app);
        let bin = resolve_mcp_binary(app);
        let pass_res = match (&bin, &res_override) {
            (Some(b), Some(r)) => {
                let same_parent = b.parent().is_some_and(|p| p == r);
                let in_bin_subdir = b
                    .parent()
                    .and_then(Path::parent)
                    .is_some_and(|p| p == r);
                if same_parent || in_bin_subdir {
                    None
                } else {
                    Some(r.as_path())
                }
            }
            _ => None,
        };
        installer::build_server_args(read_only, data_override.as_deref(), pass_res)
    }

    pub fn build_status_payload(
        app: &tauri::AppHandle,
        storage: &NativeStorage,
        read_only: bool,
        isolate_data: bool,
    ) -> Result<Value, String> {
        let client_paths = ClientPaths::detect()?;
        let binary = resolve_mcp_binary(app);
        let expected_args = build_expected_args(app, storage, read_only, isolate_data);
        let clients = installer::inspect_client_details(
            &client_paths,
            binary.as_deref(),
            Some(&expected_args),
        );

        let snippets = binary
            .as_deref()
            .map(|b| installer::build_manual_snippets(b, &expected_args))
            .unwrap_or_else(|| json!({ "json": "", "toml": "" }));

        let configured_count = clients.iter().filter(|c| c.mcp_registered).count();
        let detected_count = clients.iter().filter(|c| c.detected).count();
        let needs_attention_count = clients
            .iter()
            .filter(|c| !c.config_valid || c.needs_sync || !c.issues.is_empty())
            .count();

        let shared_dir = storage.data_dir();
        let isolated_dir = shared_dir.join("mcp-data");

        Ok(json!({
            "supported": true,
            "binaryReady": binary.is_some(),
            "binaryPath": binary.as_deref().map(installer::clean_command_path),
            "version": env!("CARGO_PKG_VERSION"),
            "toolCount": xuanyu_mcp::tools::list_tool_definitions(read_only)
                .as_array()
                .map(Vec::len)
                .unwrap_or(19),
            "readOnly": read_only,
            "isolateData": isolate_data,
            "sharedDataDir": installer::clean_command_path(&shared_dir),
            "isolatedDataDir": installer::clean_command_path(&isolated_dir),
            "summary": {
                "total": clients.len(),
                "detected": detected_count,
                "configured": configured_count,
                "needsAttention": needs_attention_count
            },
            "clients": clients,
            "snippets": snippets
        }))
    }

    pub async fn run_check(
        app: &tauri::AppHandle,
        storage: &NativeStorage,
        read_only: bool,
        isolate_data: bool,
    ) -> Result<Value, String> {
        let status = build_status_payload(app, storage, read_only, isolate_data)?;
        let res_root = resolve_resources_root(app);
        let data_dir = effective_data_dir(storage, isolate_data);
        let overrides = PathOverrides {
            resources_dir: res_root,
            data_dir: Some(data_dir.clone()),
            ..Default::default()
        };
        let resolved = paths::resolve_paths(&overrides);
        let store_opt = if isolate_data {
            xuanyu_service::storage::Storage::open_at(resolved.archive_db.clone())
                .await
                .ok()
        } else {
            storage.storage().await.ok()
        };
        let ctx = ServerContext::with_storage(resolved, store_opt, read_only);
        let mut diag = doctor::run_doctor(&ctx).await;
        if let Some(obj) = diag.as_object_mut() {
            if let Some(bin) = status.get("binaryPath").cloned() {
                obj.insert("executable".into(), bin);
            }
            obj.insert("binaryReady".into(), status["binaryReady"].clone());
        }
        let tools_summary: Vec<Value> = xuanyu_mcp::tools::list_tool_definitions(read_only)
            .as_array()
            .map(|arr| {
                arr.iter()
                    .map(|t| {
                        json!({
                            "name": t["name"],
                            "readOnly": t["annotations"]["readOnlyHint"].as_bool().unwrap_or(true),
                            "description": t["description"]
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();

        Ok(json!({
            "checkedAt": chrono::Utc::now().to_rfc3339(),
            "status": status,
            "diagnostics": diag,
            "tools": tools_summary
        }))
    }

    pub fn apply(
        app: &tauri::AppHandle,
        storage: &NativeStorage,
        targets: Vec<String>,
        action: String,
        read_only: bool,
        isolate_data: bool,
        dry_run: bool,
    ) -> Result<Value, String> {
        let uninstall = match action.trim().to_ascii_lowercase().as_str() {
            "install" | "sync" | "configure" => false,
            "uninstall" | "remove" => true,
            other => return Err(format!("不支持的操作类型：{other}")),
        };
        let target_raw = if targets.is_empty() {
            "all".to_owned()
        } else {
            targets.join(",")
        };
        let parsed_targets = ClientTarget::parse_list(&target_raw)?;
        let client_paths = ClientPaths::detect()?;

        let binary = match resolve_mcp_binary(app) {
            Some(b) => b,
            None if uninstall => PathBuf::from(MCP_BINARY_NAME),
            None => {
                return Err(
                    "未找到内置的玄语扩展服务程序（xuanyu-mcp.exe），请重新安装玄语桌面版后再试。"
                        .to_owned(),
                );
            }
        };

        let server_args = build_expected_args(app, storage, read_only, isolate_data);
        let opts = InstallOptions {
            targets: parsed_targets,
            command_path: binary,
            server_args,
            read_only,
            dry_run,
            uninstall,
        };
        let reports = installer::run_install(&client_paths, &opts)?;
        let updated_status = build_status_payload(app, storage, read_only, isolate_data)?;

        Ok(json!({
            "action": if uninstall { "uninstall" } else { "install" },
            "dryRun": dry_run,
            "reports": reports,
            "status": updated_status
        }))
    }

    pub fn open_config_dir(app: &tauri::AppHandle, target_id: String) -> Result<Value, String> {
        let client_paths = ClientPaths::detect()?;
        let config_path: PathBuf = match target_id.trim().to_ascii_lowercase().as_str() {
            "claude-code" => client_paths.claude_code_config,
            "claude-desktop" => client_paths.claude_desktop_config,
            "codex" => client_paths.codex_config,
            "antigravity" => client_paths.antigravity_config,
            _ => return Err("只能打开受支持的 AI 客户端配置目录。".to_owned()),
        };

        if config_path.is_file() {
            app.opener()
                .reveal_item_in_dir(&config_path)
                .map_err(|e| format!("无法在文件管理器中定位该配置：{e}"))?;
            return Ok(json!({ "opened": config_path.display().to_string() }));
        }
        if let Some(parent) = config_path.parent() {
            if parent.is_dir() {
                app.opener()
                    .open_path(parent.to_string_lossy().into_owned(), None::<&str>)
                    .map_err(|e| format!("无法打开配置目录：{e}"))?;
                return Ok(json!({ "opened": parent.display().to_string() }));
            }
        }
        Err("该客户端尚未生成配置文件或配置目录，请先点击一键配置。".to_owned())
    }
}

#[tauri::command]
pub async fn mcp_get_status(
    app: tauri::AppHandle,
    storage: tauri::State<'_, crate::portless_storage::NativeStorage>,
    read_only: Option<bool>,
    isolate_data: Option<bool>,
) -> Result<Value, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        desktop::build_status_payload(
            &app,
            storage.inner(),
            read_only.unwrap_or(false),
            isolate_data.unwrap_or(false),
        )
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, storage, read_only, isolate_data);
        Ok(json!({ "supported": false }))
    }
}

#[tauri::command]
pub async fn mcp_check_config(
    app: tauri::AppHandle,
    storage: tauri::State<'_, crate::portless_storage::NativeStorage>,
    read_only: Option<bool>,
    isolate_data: Option<bool>,
) -> Result<Value, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        desktop::run_check(
            &app,
            storage.inner(),
            read_only.unwrap_or(false),
            isolate_data.unwrap_or(false),
        )
        .await
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, storage, read_only, isolate_data);
        Err("移动版暂不支持本机桌面 AI 客户端配置检查。".to_owned())
    }
}

#[tauri::command]
pub async fn mcp_apply_config(
    app: tauri::AppHandle,
    storage: tauri::State<'_, crate::portless_storage::NativeStorage>,
    targets: Vec<String>,
    action: String,
    read_only: Option<bool>,
    isolate_data: Option<bool>,
    dry_run: Option<bool>,
) -> Result<Value, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        desktop::apply(
            &app,
            storage.inner(),
            targets,
            action,
            read_only.unwrap_or(false),
            isolate_data.unwrap_or(false),
            dry_run.unwrap_or(false),
        )
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, storage, targets, action, read_only, isolate_data, dry_run);
        Err("移动版暂不支持自动配置本机桌面 AI 客户端。".to_owned())
    }
}

#[tauri::command]
pub async fn mcp_open_config_dir(
    app: tauri::AppHandle,
    target_id: String,
) -> Result<Value, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        desktop::open_config_dir(&app, target_id)
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, target_id);
        Err("移动版暂不支持打开桌面配置目录。".to_owned())
    }
}
