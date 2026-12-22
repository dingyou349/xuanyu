//! Safe, idempotent MCP & Skill installer for Claude Code, Claude Desktop, Codex, and Antigravity.
//!
//! Guarantees:
//! - Creates a timestamped `.bak` backup before modifying any existing config file.
//! - JSON configs: handles missing or 0-byte files safely; refuses to overwrite malformed non-empty JSON.
//! - Codex TOML config: edits ONLY `[mcp_servers.xuanyu]` and `[mcp_servers.xuanyu.*]` sections,
//!   preserving all comments, formatting, and complex sections verbatim.
//! - Uses atomic temp-file + rename writes and supports `--dry-run` and `--uninstall`.

use std::fs;
use std::path::{Path, PathBuf};

use chrono::Local;
use serde::Serialize;
use serde_json::{json, Map, Value};

pub const EMBEDDED_SKILL_MD: &str = include_str!("../../../skills/xuanyu-astrology/SKILL.md");
pub const SERVER_KEY: &str = "xuanyu";
pub const SKILL_DIR_NAME: &str = "xuanyu-astrology";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClientTarget {
    ClaudeCode,
    ClaudeDesktop,
    Codex,
    Antigravity,
}

impl ClientTarget {
    pub fn all() -> Vec<Self> {
        vec![
            Self::ClaudeCode,
            Self::ClaudeDesktop,
            Self::Codex,
            Self::Antigravity,
        ]
    }

    pub fn parse_list(raw: &str) -> Result<Vec<Self>, String> {
        let mut out = Vec::new();
        for token in raw.split(',').map(str::trim).filter(|s| !s.is_empty()) {
            match token.to_ascii_lowercase().as_str() {
                "all" => return Ok(Self::all()),
                "claude-code" | "claudecode" | "claude_code" => push_unique(&mut out, Self::ClaudeCode),
                "claude-desktop" | "claudedesktop" | "claude_desktop" => push_unique(&mut out, Self::ClaudeDesktop),
                "claude" => {
                    push_unique(&mut out, Self::ClaudeCode);
                    push_unique(&mut out, Self::ClaudeDesktop);
                }
                "codex" => push_unique(&mut out, Self::Codex),
                "antigravity" | "agy" | "gemini" => push_unique(&mut out, Self::Antigravity),
                other => {
                    return Err(format!(
                        "未知目标客户端 `{other}`，支持：all, claude-code, claude-desktop, codex, antigravity"
                    ));
                }
            }
        }
        if out.is_empty() {
            return Err("未指定任何目标客户端".to_owned());
        }
        Ok(out)
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::ClaudeCode => "Claude Code",
            Self::ClaudeDesktop => "Claude Desktop",
            Self::Codex => "Codex",
            Self::Antigravity => "Antigravity",
        }
    }
}

fn push_unique<T: PartialEq>(list: &mut Vec<T>, item: T) {
    if !list.contains(&item) {
        list.push(item);
    }
}

#[derive(Debug, Clone)]
pub struct ClientPaths {
    pub claude_code_config: PathBuf,
    pub claude_code_skill: PathBuf,
    pub claude_desktop_config: PathBuf,
    pub codex_config: PathBuf,
    pub codex_skill: PathBuf,
    pub agents_shared_skill: PathBuf,
    pub antigravity_config: PathBuf,
    pub antigravity_skill: PathBuf,
}

impl ClientPaths {
    pub fn from_roots(home: &Path, appdata: Option<&Path>) -> Self {
        let claude_desktop_config = if let Some(roaming) = appdata {
            roaming.join("Claude").join("claude_desktop_config.json")
        } else {
            #[cfg(target_os = "macos")]
            {
                home.join("Library")
                    .join("Application Support")
                    .join("Claude")
                    .join("claude_desktop_config.json")
            }
            #[cfg(not(target_os = "macos"))]
            {
                home.join(".config")
                    .join("Claude")
                    .join("claude_desktop_config.json")
            }
        };

        Self {
            claude_code_config: home.join(".claude.json"),
            claude_code_skill: home.join(".claude").join("skills").join(SKILL_DIR_NAME).join("SKILL.md"),
            claude_desktop_config,
            codex_config: home.join(".codex").join("config.toml"),
            codex_skill: home.join(".codex").join("skills").join(SKILL_DIR_NAME).join("SKILL.md"),
            agents_shared_skill: home.join(".agents").join("skills").join(SKILL_DIR_NAME).join("SKILL.md"),
            antigravity_config: home.join(".gemini").join("config").join("mcp_config.json"),
            antigravity_skill: home
                .join(".gemini")
                .join("config")
                .join("skills")
                .join(SKILL_DIR_NAME)
                .join("SKILL.md"),
        }
    }

    pub fn detect() -> Result<Self, String> {
        let home = std::env::var_os("USERPROFILE")
            .or_else(|| std::env::var_os("HOME"))
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
            .ok_or("无法确定当前用户主目录（USERPROFILE/HOME）")?;
        let appdata = std::env::var_os("APPDATA")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from);
        Ok(Self::from_roots(&home, appdata.as_deref()))
    }
}

#[derive(Debug, Clone)]
pub struct InstallOptions {
    pub targets: Vec<ClientTarget>,
    pub command_path: PathBuf,
    pub server_args: Vec<String>,
    pub read_only: bool,
    pub dry_run: bool,
    pub uninstall: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActionReport {
    pub client: String,
    pub kind: String,
    pub path: PathBuf,
    pub status: String,
    pub backup: Option<PathBuf>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientInspection {
    pub id: String,
    pub name: String,
    pub supports_skill: bool,
    pub detected: bool,
    pub config_path: String,
    pub config_exists: bool,
    pub config_valid: bool,
    pub config_error: Option<String>,
    pub mcp_registered: bool,
    pub registered_command: Option<String>,
    pub registered_args: Vec<String>,
    pub command_exists: bool,
    pub read_only_enabled: bool,
    pub isolated_data_dir: bool,
    pub skill_path: Option<String>,
    pub skill_installed: bool,
    pub skill_up_to_date: bool,
    pub needs_sync: bool,
    pub issues: Vec<String>,
}

pub fn clean_command_path(path: &Path) -> String {
    let raw = path.to_string_lossy();
    #[cfg(target_os = "windows")]
    {
        if let Some(stripped) = raw.strip_prefix(r"\\?\") {
            return stripped.to_owned();
        }
    }
    raw.into_owned()
}

pub fn build_server_args(
    read_only: bool,
    data_dir: Option<&Path>,
    resources_dir: Option<&Path>,
) -> Vec<String> {
    let mut args = vec!["serve".to_owned()];
    if read_only {
        args.push("--read-only".to_owned());
    }
    if let Some(d) = data_dir {
        args.push("--data-dir".to_owned());
        args.push(clean_command_path(d));
    }
    if let Some(r) = resources_dir {
        args.push("--resources-dir".to_owned());
        args.push(clean_command_path(r));
    }
    args
}

pub fn run_install(paths: &ClientPaths, opts: &InstallOptions) -> Result<Vec<ActionReport>, String> {
    let command = clean_command_path(&opts.command_path);
    let mut reports = Vec::new();

    for &target in &opts.targets {
        match target {
            ClientTarget::ClaudeCode => {
                let entry = json!({
                    "type": "stdio",
                    "command": command,
                    "args": opts.server_args
                });
                reports.push(apply_json_mcp(
                    target.display_name(),
                    &paths.claude_code_config,
                    entry,
                    opts.dry_run,
                    opts.uninstall,
                )?);
                reports.push(apply_skill_file(
                    target.display_name(),
                    &paths.claude_code_skill,
                    opts.dry_run,
                    opts.uninstall,
                )?);
            }
            ClientTarget::ClaudeDesktop => {
                let entry = json!({
                    "command": command,
                    "args": opts.server_args
                });
                reports.push(apply_json_mcp(
                    target.display_name(),
                    &paths.claude_desktop_config,
                    entry,
                    opts.dry_run,
                    opts.uninstall,
                )?);
            }
            ClientTarget::Codex => {
                reports.push(apply_codex_toml(
                    &paths.codex_config,
                    &command,
                    &opts.server_args,
                    opts.dry_run,
                    opts.uninstall,
                )?);
                reports.push(apply_skill_file(
                    "Codex",
                    &paths.codex_skill,
                    opts.dry_run,
                    opts.uninstall,
                )?);
                if paths
                    .agents_shared_skill
                    .parent()
                    .and_then(Path::parent)
                    .is_some_and(Path::exists)
                    || opts.uninstall
                {
                    reports.push(apply_skill_file(
                        "Shared Agents (~/.agents)",
                        &paths.agents_shared_skill,
                        opts.dry_run,
                        opts.uninstall,
                    )?);
                }
            }
            ClientTarget::Antigravity => {
                let entry = json!({
                    "command": command,
                    "args": opts.server_args
                });
                reports.push(apply_json_mcp(
                    target.display_name(),
                    &paths.antigravity_config,
                    entry,
                    opts.dry_run,
                    opts.uninstall,
                )?);
                reports.push(apply_skill_file(
                    target.display_name(),
                    &paths.antigravity_skill,
                    opts.dry_run,
                    opts.uninstall,
                )?);
            }
        }
    }
    Ok(reports)
}

fn backup_file(path: &Path) -> Result<Option<PathBuf>, String> {
    if !path.is_file() {
        return Ok(None);
    }
    let stamp = Local::now().format("%Y%m%d-%H%M%S");
    let fname = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("config");
    let backup_path = path.with_file_name(format!("{fname}.xuanyu-{stamp}.bak"));
    fs::copy(path, &backup_path).map_err(|e| {
        format!(
            "备份配置文件失败（{} -> {}）：{e}",
            path.display(),
            backup_path.display()
        )
    })?;
    Ok(Some(backup_path))
}

fn atomic_write(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("无法创建目录 {}: {e}", parent.display()))?;
    }
    let tmp = path.with_file_name(format!(
        ".{}.xuanyu-{}.tmp",
        path.file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("cfg"),
        uuid::Uuid::new_v4().simple()
    ));
    fs::write(&tmp, content.as_bytes())
        .map_err(|e| format!("写入临时文件 {} 失败: {e}", tmp.display()))?;
    if let Err(err) = fs::rename(&tmp, path) {
        // On Windows rename over existing file may need fallback copy+remove.
        if let Err(copy_err) = fs::copy(&tmp, path) {
            let _ = fs::remove_file(&tmp);
            return Err(format!(
                "替换目标文件 {} 失败（rename: {err}; copy: {copy_err}）",
                path.display()
            ));
        }
        let _ = fs::remove_file(&tmp);
    }
    Ok(())
}

fn apply_json_mcp(
    client: &str,
    path: &Path,
    entry: Value,
    dry_run: bool,
    uninstall: bool,
) -> Result<ActionReport, String> {
    let mut root: Map<String, Value> = if path.is_file() {
        let raw = fs::read_to_string(path)
            .map_err(|e| format!("读取 {} 失败: {e}", path.display()))?;
        if raw.trim().is_empty() {
            Map::new()
        } else {
            let parsed: Value = serde_json::from_str(&raw).map_err(|e| {
                format!(
                    "{} 不是合法 JSON，已拒绝覆写以保护原配置: {e}",
                    path.display()
                )
            })?;
            parsed.as_object().cloned().ok_or_else(|| {
                format!("{} 顶层不是 JSON 对象，已拒绝覆写", path.display())
            })?
        }
    } else if uninstall {
        return Ok(ActionReport {
            client: client.to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: "跳过（文件不存在）".to_owned(),
            backup: None,
        });
    } else {
        Map::new()
    };

    if uninstall {
        let removed = root
            .get_mut("mcpServers")
            .and_then(Value::as_object_mut)
            .and_then(|servers| servers.remove(SERVER_KEY))
            .is_some();
        if !removed {
            return Ok(ActionReport {
                client: client.to_owned(),
                kind: "MCP".to_owned(),
                path: path.to_path_buf(),
                status: "跳过（未发现 xuanyu 条目）".to_owned(),
                backup: None,
            });
        }
        if dry_run {
            return Ok(ActionReport {
                client: client.to_owned(),
                kind: "MCP".to_owned(),
                path: path.to_path_buf(),
                status: "[dry-run] 将移除 mcpServers.xuanyu".to_owned(),
                backup: None,
            });
        }
        let backup = backup_file(path)?;
        let out = serde_json::to_string_pretty(&Value::Object(root))
            .map_err(|e| format!("序列化 JSON 失败: {e}"))?
            + "\n";
        atomic_write(path, &out)?;
        return Ok(ActionReport {
            client: client.to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: "已移除 mcpServers.xuanyu".to_owned(),
            backup,
        });
    }

    let servers_val = root
        .entry("mcpServers".to_owned())
        .or_insert_with(|| Value::Object(Map::new()));
    let servers = servers_val.as_object_mut().ok_or_else(|| {
        format!(
            "{} 中的 `mcpServers` 不是 JSON 对象，已拒绝修改",
            path.display()
        )
    })?;

    if servers.get(SERVER_KEY) == Some(&entry) {
        return Ok(ActionReport {
            client: client.to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: if dry_run {
                "[dry-run] 已是最新配置，无需修改".to_owned()
            } else {
                "已是最新配置（无变更）".to_owned()
            },
            backup: None,
        });
    }

    servers.insert(SERVER_KEY.to_owned(), entry);
    if dry_run {
        return Ok(ActionReport {
            client: client.to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: "[dry-run] 将写入/更新 mcpServers.xuanyu".to_owned(),
            backup: None,
        });
    }

    let backup = backup_file(path)?;
    let out = serde_json::to_string_pretty(&Value::Object(root))
        .map_err(|e| format!("序列化 JSON 失败: {e}"))?
        + "\n";
    atomic_write(path, &out)?;

    Ok(ActionReport {
        client: client.to_owned(),
        kind: "MCP".to_owned(),
        path: path.to_path_buf(),
        status: "已写入 mcpServers.xuanyu".to_owned(),
        backup,
    })
}

fn toml_quote(s: &str) -> String {
    serde_json::to_string(s).unwrap_or_else(|_| format!("\"{s}\""))
}

fn format_codex_section(command: &str, args: &[String]) -> String {
    let args_toml: Vec<String> = args.iter().map(|a| toml_quote(a)).collect();
    format!(
        "[mcp_servers.{SERVER_KEY}]\ncommand = {}\nargs = [{}]\nenabled = true\n",
        toml_quote(command),
        args_toml.join(", ")
    )
}

/// Remove `[mcp_servers.xuanyu]` and any `[mcp_servers.xuanyu.*]` sections while
/// keeping every other line and comment in `config.toml` byte-for-byte intact.
pub fn strip_codex_xuanyu_sections(raw: &str) -> (String, bool) {
    let mut kept = Vec::new();
    let mut skipping = false;
    let mut removed_any = false;
    let header_exact = format!("[mcp_servers.{SERVER_KEY}]");
    let header_prefix = format!("[mcp_servers.{SERVER_KEY}.");

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') && !trimmed.starts_with("[[") {
            if trimmed == header_exact || trimmed.starts_with(&header_prefix) {
                skipping = true;
                removed_any = true;
                continue;
            } else {
                skipping = false;
            }
        }
        if !skipping {
            kept.push(line);
        }
    }

    // Trim excess trailing blank lines introduced when stripping the last section.
    while kept.last().is_some_and(|l| l.trim().is_empty()) {
        kept.pop();
    }
    let mut out = kept.join("\n");
    if !out.is_empty() {
        out.push('\n');
    }
    (out, removed_any)
}

fn apply_codex_toml(
    path: &Path,
    command: &str,
    args: &[String],
    dry_run: bool,
    uninstall: bool,
) -> Result<ActionReport, String> {
    let existing = if path.is_file() {
        fs::read_to_string(path).map_err(|e| format!("读取 {} 失败: {e}", path.display()))?
    } else if uninstall {
        return Ok(ActionReport {
            client: "Codex".to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: "跳过（config.toml 不存在）".to_owned(),
            backup: None,
        });
    } else {
        String::new()
    };

    let (stripped, had_section) = strip_codex_xuanyu_sections(&existing);

    if uninstall {
        if !had_section {
            return Ok(ActionReport {
                client: "Codex".to_owned(),
                kind: "MCP".to_owned(),
                path: path.to_path_buf(),
                status: "跳过（未发现 [mcp_servers.xuanyu]）".to_owned(),
                backup: None,
            });
        }
        if dry_run {
            return Ok(ActionReport {
                client: "Codex".to_owned(),
                kind: "MCP".to_owned(),
                path: path.to_path_buf(),
                status: "[dry-run] 将移除 [mcp_servers.xuanyu]".to_owned(),
                backup: None,
            });
        }
        let backup = backup_file(path)?;
        atomic_write(path, &stripped)?;
        return Ok(ActionReport {
            client: "Codex".to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: "已移除 [mcp_servers.xuanyu]".to_owned(),
            backup,
        });
    }

    let section = format_codex_section(command, args);
    let updated = if stripped.is_empty() {
        section
    } else {
        format!("{stripped}\n{section}")
    };

    if normalize_newlines(&existing) == normalize_newlines(&updated) {
        return Ok(ActionReport {
            client: "Codex".to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: if dry_run {
                "[dry-run] 已是最新配置，无需修改".to_owned()
            } else {
                "已是最新配置（无变更）".to_owned()
            },
            backup: None,
        });
    }

    if dry_run {
        return Ok(ActionReport {
            client: "Codex".to_owned(),
            kind: "MCP".to_owned(),
            path: path.to_path_buf(),
            status: "[dry-run] 将写入/更新 [mcp_servers.xuanyu]".to_owned(),
            backup: None,
        });
    }

    let backup = backup_file(path)?;
    atomic_write(path, &updated)?;
    Ok(ActionReport {
        client: "Codex".to_owned(),
        kind: "MCP".to_owned(),
        path: path.to_path_buf(),
        status: "已写入 [mcp_servers.xuanyu]".to_owned(),
        backup,
    })
}

fn normalize_newlines(s: &str) -> String {
    s.replace("\r\n", "\n")
}

fn apply_skill_file(
    client: &str,
    path: &Path,
    dry_run: bool,
    uninstall: bool,
) -> Result<ActionReport, String> {
    if uninstall {
        if !path.is_file() {
            return Ok(ActionReport {
                client: client.to_owned(),
                kind: "Skill".to_owned(),
                path: path.to_path_buf(),
                status: "跳过（Skill 文件不存在）".to_owned(),
                backup: None,
            });
        }
        if dry_run {
            return Ok(ActionReport {
                client: client.to_owned(),
                kind: "Skill".to_owned(),
                path: path.to_path_buf(),
                status: "[dry-run] 将删除 xuanyu-astrology/SKILL.md".to_owned(),
                backup: None,
            });
        }
        fs::remove_file(path).map_err(|e| format!("删除 {} 失败: {e}", path.display()))?;
        if let Some(dir) = path.parent() {
            let _ = fs::remove_dir(dir);
        }
        return Ok(ActionReport {
            client: client.to_owned(),
            kind: "Skill".to_owned(),
            path: path.to_path_buf(),
            status: "已移除 xuanyu-astrology/SKILL.md".to_owned(),
            backup: None,
        });
    }

    if path.is_file()
        && fs::read_to_string(path)
            .ok()
            .is_some_and(|cur| normalize_newlines(&cur) == normalize_newlines(EMBEDDED_SKILL_MD))
    {
        return Ok(ActionReport {
            client: client.to_owned(),
            kind: "Skill".to_owned(),
            path: path.to_path_buf(),
            status: if dry_run {
                "[dry-run] Skill 已是最新版本".to_owned()
            } else {
                "Skill 已是最新版本（无变更）".to_owned()
            },
            backup: None,
        });
    }

    if dry_run {
        return Ok(ActionReport {
            client: client.to_owned(),
            kind: "Skill".to_owned(),
            path: path.to_path_buf(),
            status: "[dry-run] 将写入 xuanyu-astrology/SKILL.md".to_owned(),
            backup: None,
        });
    }

    atomic_write(path, EMBEDDED_SKILL_MD)?;
    Ok(ActionReport {
        client: client.to_owned(),
        kind: "Skill".to_owned(),
        path: path.to_path_buf(),
        status: "已写入 xuanyu-astrology/SKILL.md".to_owned(),
        backup: None,
    })
}

fn parse_codex_xuanyu_entry(raw: &str) -> (bool, Option<String>, Vec<String>) {
    let header_exact = format!("[mcp_servers.{SERVER_KEY}]");
    let mut in_section = false;
    let mut found = false;
    let mut command: Option<String> = None;
    let mut args: Vec<String> = Vec::new();

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if trimmed.starts_with('[') && trimmed.ends_with(']') && !trimmed.starts_with("[[") {
            if trimmed == header_exact {
                in_section = true;
                found = true;
                continue;
            } else if in_section {
                break;
            }
        }
        if !in_section {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim();
            let val = v.trim();
            if key == "command" {
                if let Ok(parsed) = serde_json::from_str::<String>(val) {
                    command = Some(parsed);
                } else {
                    command = Some(val.trim_matches(&['"', '\''][..]).to_owned());
                }
            } else if key == "args" {
                if let Ok(parsed) = serde_json::from_str::<Vec<String>>(val) {
                    args = parsed;
                }
            }
        }
    }
    (found, command, args)
}

fn check_skill_status(path: &Path) -> (bool, bool) {
    if !path.is_file() {
        return (false, false);
    }
    let up_to_date = fs::read_to_string(path)
        .ok()
        .is_some_and(|cur| normalize_newlines(&cur) == normalize_newlines(EMBEDDED_SKILL_MD));
    (true, up_to_date)
}

fn same_executable_path(a: &str, b: &str) -> bool {
    let norm = |s: &str| {
        let cleaned = s.trim().strip_prefix(r"\\?\").unwrap_or(s.trim());
        #[cfg(target_os = "windows")]
        {
            cleaned.replace('/', "\\").to_ascii_lowercase()
        }
        #[cfg(not(target_os = "windows"))]
        {
            cleaned.to_owned()
        }
    };
    norm(a) == norm(b)
}

fn inspect_json_client(
    id: &str,
    name: &str,
    config_path: &Path,
    detect_paths: &[&Path],
    skill_path: Option<&Path>,
    expected_command: Option<&str>,
    expected_args: Option<&[String]>,
) -> ClientInspection {
    let config_exists = config_path.is_file();
    let detected = config_exists || detect_paths.iter().any(|p| p.exists());
    let mut config_valid = true;
    let mut config_error: Option<String> = None;
    let mut mcp_registered = false;
    let mut registered_command: Option<String> = None;
    let mut registered_args: Vec<String> = Vec::new();
    let mut issues: Vec<String> = Vec::new();

    if config_exists {
        match fs::read_to_string(config_path) {
            Ok(raw) if raw.trim().is_empty() => {}
            Ok(raw) => match serde_json::from_str::<Value>(&raw) {
                Ok(Value::Object(root)) => {
                    if let Some(entry) = root
                        .get("mcpServers")
                        .and_then(Value::as_object)
                        .and_then(|m| m.get(SERVER_KEY))
                    {
                        mcp_registered = true;
                        registered_command = entry
                            .get("command")
                            .and_then(Value::as_str)
                            .map(str::to_owned);
                        registered_args = entry
                            .get("args")
                            .and_then(Value::as_array)
                            .map(|arr| {
                                arr.iter()
                                    .filter_map(Value::as_str)
                                    .map(str::to_owned)
                                    .collect()
                            })
                            .unwrap_or_default();
                    }
                }
                Ok(_) => {
                    config_valid = false;
                    let msg = "配置文件顶层结构异常，已自动保护不覆盖".to_owned();
                    issues.push(msg.clone());
                    config_error = Some(msg);
                }
                Err(e) => {
                    config_valid = false;
                    let msg = format!("配置文件格式有误，无法解析：{e}");
                    issues.push(msg.clone());
                    config_error = Some(msg);
                }
            },
            Err(e) => {
                config_valid = false;
                let msg = format!("无法读取配置文件：{e}");
                issues.push(msg.clone());
                config_error = Some(msg);
            }
        }
    }

    let command_exists = registered_command
        .as_deref()
        .is_some_and(|cmd| Path::new(cmd).is_file());
    if mcp_registered && !command_exists {
        issues.push("已登记的玄语服务程序路径不存在或已被移动，建议点“重新同步”修复".to_owned());
    }

    let (skill_installed, skill_up_to_date) = match skill_path {
        Some(sp) => check_skill_status(sp),
        None => (false, true),
    };
    if let Some(_) = skill_path {
        if mcp_registered && !skill_installed {
            issues.push("尚未安装配套使用规范（Skill），建议同步补齐".to_owned());
        } else if skill_installed && !skill_up_to_date {
            issues.push("配套使用规范（Skill）存在新版本，可一键更新".to_owned());
        }
    }

    let mut needs_sync = false;
    if mcp_registered {
        if !command_exists {
            needs_sync = true;
        }
        if let (Some(reg_cmd), Some(exp_cmd)) = (registered_command.as_deref(), expected_command) {
            if !same_executable_path(reg_cmd, exp_cmd) {
                needs_sync = true;
                issues.push("当前配置指向其他位置的服务程序，建议同步至本客户端内置版本".to_owned());
            }
        }
        if let Some(exp_args) = expected_args {
            if registered_args != exp_args {
                needs_sync = true;
            }
        }
        if skill_path.is_some() && (!skill_installed || !skill_up_to_date) {
            needs_sync = true;
        }
    }

    let read_only_enabled = registered_args.iter().any(|a| a == "--read-only");
    let isolated_data_dir = registered_args
        .windows(2)
        .any(|w| w[0] == "--data-dir" && w[1].to_ascii_lowercase().contains("mcp-data"));

    ClientInspection {
        id: id.to_owned(),
        name: name.to_owned(),
        supports_skill: skill_path.is_some(),
        detected,
        config_path: config_path.display().to_string(),
        config_exists,
        config_valid,
        config_error,
        mcp_registered,
        registered_command,
        registered_args,
        command_exists,
        read_only_enabled,
        isolated_data_dir,
        skill_path: skill_path.map(|p| p.display().to_string()),
        skill_installed,
        skill_up_to_date,
        needs_sync,
        issues,
    }
}

/// Produce rich per-client diagnostics for GUI inspection & drift detection.
pub fn inspect_client_details(
    paths: &ClientPaths,
    expected_command: Option<&Path>,
    expected_args: Option<&[String]>,
) -> Vec<ClientInspection> {
    let exp_cmd_str = expected_command.map(clean_command_path);
    let exp_cmd = exp_cmd_str.as_deref();

    let claude_code_dir = paths.claude_code_skill.parent().and_then(Path::parent).and_then(Path::parent);
    let claude_code = inspect_json_client(
        "claude-code",
        "Claude Code",
        &paths.claude_code_config,
        &claude_code_dir.into_iter().collect::<Vec<_>>(),
        Some(&paths.claude_code_skill),
        exp_cmd,
        expected_args,
    );

    let claude_desktop_dir = paths.claude_desktop_config.parent();
    let claude_desktop = inspect_json_client(
        "claude-desktop",
        "Claude Desktop",
        &paths.claude_desktop_config,
        &claude_desktop_dir.into_iter().collect::<Vec<_>>(),
        None,
        exp_cmd,
        expected_args,
    );

    // Codex TOML inspection
    let codex_dir = paths.codex_config.parent();
    let codex_exists = paths.codex_config.is_file();
    let codex_detected = codex_exists || codex_dir.is_some_and(Path::exists);
    let mut codex_valid = true;
    let mut codex_error: Option<String> = None;
    let mut codex_reg = false;
    let mut codex_cmd: Option<String> = None;
    let mut codex_args: Vec<String> = Vec::new();
    let mut codex_issues: Vec<String> = Vec::new();
    if codex_exists {
        match fs::read_to_string(&paths.codex_config) {
            Ok(raw) => {
                let (found, cmd, args) = parse_codex_xuanyu_entry(&raw);
                codex_reg = found;
                codex_cmd = cmd;
                codex_args = args;
            }
            Err(e) => {
                codex_valid = false;
                let msg = format!("无法读取 Codex 配置文件：{e}");
                codex_issues.push(msg.clone());
                codex_error = Some(msg);
            }
        }
    }
    let codex_cmd_exists = codex_cmd.as_deref().is_some_and(|c| Path::new(c).is_file());
    if codex_reg && !codex_cmd_exists {
        codex_issues.push("已登记的玄语服务程序路径不存在或已被移动，建议重新同步".to_owned());
    }
    let (codex_sk_primary, codex_sk_primary_ok) = check_skill_status(&paths.codex_skill);
    let (codex_sk_shared, codex_sk_shared_ok) = check_skill_status(&paths.agents_shared_skill);
    let codex_skill_installed = codex_sk_primary || codex_sk_shared;
    let codex_skill_up_to_date =
        (codex_sk_primary && codex_sk_primary_ok) || (!codex_sk_primary && codex_sk_shared && codex_sk_shared_ok);
    if codex_reg && !codex_skill_installed {
        codex_issues.push("尚未安装配套使用规范（Skill），建议同步补齐".to_owned());
    } else if codex_skill_installed && !codex_skill_up_to_date {
        codex_issues.push("配套使用规范（Skill）存在新版本，可一键更新".to_owned());
    }
    let mut codex_needs_sync = false;
    if codex_reg {
        if !codex_cmd_exists {
            codex_needs_sync = true;
        }
        if let (Some(reg_cmd), Some(ec)) = (codex_cmd.as_deref(), exp_cmd) {
            if !same_executable_path(reg_cmd, ec) {
                codex_needs_sync = true;
                codex_issues.push("当前配置指向其他位置的服务程序，建议同步至本客户端内置版本".to_owned());
            }
        }
        if let Some(ea) = expected_args {
            if codex_args != ea {
                codex_needs_sync = true;
            }
        }
        if !codex_skill_installed || !codex_skill_up_to_date {
            codex_needs_sync = true;
        }
    }
    let codex_ro = codex_args.iter().any(|a| a == "--read-only");
    let codex_iso = codex_args
        .windows(2)
        .any(|w| w[0] == "--data-dir" && w[1].to_ascii_lowercase().contains("mcp-data"));

    let codex = ClientInspection {
        id: "codex".to_owned(),
        name: "Codex".to_owned(),
        supports_skill: true,
        detected: codex_detected,
        config_path: paths.codex_config.display().to_string(),
        config_exists: codex_exists,
        config_valid: codex_valid,
        config_error: codex_error,
        mcp_registered: codex_reg,
        registered_command: codex_cmd,
        registered_args: codex_args,
        command_exists: codex_cmd_exists,
        read_only_enabled: codex_ro,
        isolated_data_dir: codex_iso,
        skill_path: Some(paths.codex_skill.display().to_string()),
        skill_installed: codex_skill_installed,
        skill_up_to_date: codex_skill_up_to_date,
        needs_sync: codex_needs_sync,
        issues: codex_issues,
    };

    let agy_dir = paths.antigravity_config.parent();
    let antigravity = inspect_json_client(
        "antigravity",
        "Antigravity",
        &paths.antigravity_config,
        &agy_dir.into_iter().collect::<Vec<_>>(),
        Some(&paths.antigravity_skill),
        exp_cmd,
        expected_args,
    );

    vec![claude_code, claude_desktop, codex, antigravity]
}

/// Build ready-to-copy JSON & TOML snippets for other MCP-compatible clients (Cursor, Windsurf, etc.).
pub fn build_manual_snippets(command_path: &Path, server_args: &[String]) -> Value {
    let cmd = clean_command_path(command_path);
    let json_snippet = serde_json::to_string_pretty(&json!({
        "mcpServers": {
            SERVER_KEY: {
                "command": cmd,
                "args": server_args
            }
        }
    }))
    .unwrap_or_default();
    let toml_snippet = format_codex_section(&cmd, server_args);
    json!({
        "json": json_snippet,
        "toml": toml_snippet
    })
}

/// Inspect whether `xuanyu` MCP & Skill are currently registered in each detected client.
pub fn inspect_client_registration(paths: &ClientPaths) -> Value {
    let check_json = |p: &Path| -> bool {
        fs::read_to_string(p)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| v.get("mcpServers")?.get(SERVER_KEY).cloned())
            .is_some()
    };
    let codex_registered = fs::read_to_string(&paths.codex_config)
        .ok()
        .is_some_and(|s| strip_codex_xuanyu_sections(&s).1);

    json!({
        "claudeCode": {
            "mcpConfig": paths.claude_code_config.display().to_string(),
            "mcpRegistered": check_json(&paths.claude_code_config),
            "skillInstalled": paths.claude_code_skill.is_file()
        },
        "claudeDesktop": {
            "mcpConfig": paths.claude_desktop_config.display().to_string(),
            "mcpRegistered": check_json(&paths.claude_desktop_config)
        },
        "codex": {
            "mcpConfig": paths.codex_config.display().to_string(),
            "mcpRegistered": codex_registered,
            "skillInstalled": paths.codex_skill.is_file() || paths.agents_shared_skill.is_file()
        },
        "antigravity": {
            "mcpConfig": paths.antigravity_config.display().to_string(),
            "mcpRegistered": check_json(&paths.antigravity_config),
            "skillInstalled": paths.antigravity_skill.is_file()
        }
    })
}
