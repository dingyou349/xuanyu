//! CLI entrypoint for `xuanyu-mcp`.
//!
//! Commands:
//!   xuanyu-mcp [serve] [--read-only] [--data-dir <dir>] [--resources-dir <dir>]
//!   xuanyu-mcp tools [--json] [--read-only]
//!   xuanyu-mcp call <tool_name> [--json '<obj>' | --file <path> | --stdin] [--pretty] [--read-only]
//!   xuanyu-mcp doctor [--json] [--read-only] [--data-dir <dir>] [--resources-dir <dir>]
//!   xuanyu-mcp install --target <all|claude-code|claude-desktop|codex|antigravity> [--read-only] [--dry-run] [--uninstall]

use std::env;
use std::fs;
use std::io::{self, Read};
use std::path::PathBuf;
use std::process::ExitCode;

use serde_json::{json, Value};

use xuanyu_mcp::doctor;
use xuanyu_mcp::installer::{self, ClientPaths, ClientTarget, InstallOptions};
use xuanyu_mcp::paths::{self, PathOverrides};
use xuanyu_mcp::protocol::{self, ServerContext};
use xuanyu_mcp::tools;

fn print_help() {
    eprintln!(
        "xuanyu-mcp {} — 玄语本地离线排盘与古籍 MCP 服务 & CLI\n\n\
         用法:\n\
           xuanyu-mcp [serve] [--read-only] [--data-dir <dir>] [--resources-dir <dir>]\n\
           xuanyu-mcp tools [--json] [--read-only]\n\
           xuanyu-mcp call <tool_name> [--json '<payload>' | --file <path> | --stdin] [--pretty] [--read-only]\n\
           xuanyu-mcp doctor [--json] [--read-only] [--data-dir <dir>] [--resources-dir <dir>]\n\
           xuanyu-mcp install --target <all|claude-code|claude-desktop|codex|antigravity> [--read-only] [--dry-run] [--uninstall]\n\
           xuanyu-mcp --version | --help",
        env!("CARGO_PKG_VERSION")
    );
}

#[derive(Default)]
struct ParsedArgs {
    command: String,
    positional: Vec<String>,
    read_only: bool,
    json_out: bool,
    pretty: bool,
    dry_run: bool,
    uninstall: bool,
    stdin_payload: bool,
    json_payload: Option<String>,
    file_payload: Option<PathBuf>,
    target: Option<String>,
    data_dir: Option<PathBuf>,
    resources_dir: Option<PathBuf>,
}

fn parse_cli(argv: &[String]) -> Result<ParsedArgs, String> {
    let mut parsed = ParsedArgs::default();
    let mut i = 0;

    if let Some(first) = argv.first() {
        if !first.starts_with('-') {
            parsed.command = first.clone();
            i = 1;
        }
    }
    if parsed.command.is_empty() {
        parsed.command = "serve".to_owned();
    }

    while i < argv.len() {
        let arg = &argv[i];
        match arg.as_str() {
            "-h" | "--help" => {
                parsed.command = "help".to_owned();
                return Ok(parsed);
            }
            "-V" | "--version" => {
                parsed.command = "version".to_owned();
                return Ok(parsed);
            }
            "--read-only" => parsed.read_only = true,
            "--json" => {
                // In `call` command, `--json <payload>` takes a value; in `doctor`/`tools` it's a flag.
                if parsed.command == "call" {
                    i += 1;
                    let val = argv
                        .get(i)
                        .ok_or("--json 需要提供 JSON 对象字符串参数")?;
                    parsed.json_payload = Some(val.clone());
                } else {
                    parsed.json_out = true;
                }
            }
            "--pretty" => parsed.pretty = true,
            "--dry-run" => parsed.dry_run = true,
            "--uninstall" => parsed.uninstall = true,
            "--stdin" => parsed.stdin_payload = true,
            "--file" => {
                i += 1;
                let val = argv.get(i).ok_or("--file 需要指定文件路径")?;
                parsed.file_payload = Some(PathBuf::from(val));
            }
            "--target" => {
                i += 1;
                let val = argv.get(i).ok_or("--target 需要指定客户端名称")?;
                parsed.target = Some(val.clone());
            }
            "--data-dir" => {
                i += 1;
                let val = argv.get(i).ok_or("--data-dir 需要指定目录路径")?;
                parsed.data_dir = Some(PathBuf::from(val));
            }
            "--resources-dir" => {
                i += 1;
                let val = argv.get(i).ok_or("--resources-dir 需要指定目录路径")?;
                parsed.resources_dir = Some(PathBuf::from(val));
            }
            other if other.starts_with('-') => {
                return Err(format!("未知参数 `{other}`，可运行 `xuanyu-mcp --help` 查看用法"));
            }
            other => parsed.positional.push(other.to_owned()),
        }
        i += 1;
    }

    Ok(parsed)
}

fn main() -> ExitCode {
    let argv: Vec<String> = env::args().skip(1).collect();
    let parsed = match parse_cli(&argv) {
        Ok(p) => p,
        Err(msg) => {
            eprintln!("错误：{msg}");
            return ExitCode::from(2);
        }
    };

    match parsed.command.as_str() {
        "help" => {
            print_help();
            return ExitCode::SUCCESS;
        }
        "version" => {
            println!("xuanyu-mcp {}", env!("CARGO_PKG_VERSION"));
            return ExitCode::SUCCESS;
        }
        "install" => return run_install_cmd(&parsed),
        "uninstall" => {
            let mut p = parsed;
            p.uninstall = true;
            return run_install_cmd(&p);
        }
        _ => {}
    }

    let overrides = PathOverrides {
        resources_dir: parsed.resources_dir.clone(),
        data_dir: parsed.data_dir.clone(),
        ..Default::default()
    };
    let resolved = paths::resolve_paths(&overrides);
    if let Err(err) = paths::apply_process_environment(&resolved) {
        eprintln!("[xuanyu-mcp] 初始化环境失败：{err}");
        return ExitCode::FAILURE;
    }

    let runtime = match tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
    {
        Ok(rt) => rt,
        Err(err) => {
            eprintln!("[xuanyu-mcp] 启动异步运行时失败：{err}");
            return ExitCode::FAILURE;
        }
    };

    runtime.block_on(async move {
        match parsed.command.as_str() {
            "serve" => {
                let ctx = ServerContext::initialize(resolved, parsed.read_only).await;
                if let Err(err) = protocol::serve_stdio(ctx).await {
                    eprintln!("[xuanyu-mcp] 服务异常退出：{err}");
                    ExitCode::FAILURE
                } else {
                    ExitCode::SUCCESS
                }
            }
            "tools" => {
                let list = tools::list_tool_definitions(parsed.read_only);
                if parsed.json_out {
                    println!(
                        "{}",
                        serde_json::to_string_pretty(&list).unwrap_or_else(|_| list.to_string())
                    );
                } else if let Some(arr) = list.as_array() {
                    println!("玄语 MCP 工具清单（共 {} 个）：", arr.len());
                    for item in arr {
                        let name = item["name"].as_str().unwrap_or("");
                        let ro = item["annotations"]["readOnlyHint"].as_bool().unwrap_or(true);
                        let desc = item["description"].as_str().unwrap_or("");
                        let short: String = desc.chars().take(52).collect();
                        println!("  - {:24} [{}] {}", name, if ro { "只读" } else { "写入" }, short);
                    }
                }
                ExitCode::SUCCESS
            }
            "call" => run_call_cmd(resolved, &parsed).await,
            "doctor" => {
                let ctx = ServerContext::initialize(resolved, parsed.read_only).await;
                let report = doctor::run_doctor(&ctx).await;
                if parsed.json_out {
                    println!(
                        "{}",
                        serde_json::to_string_pretty(&report)
                            .unwrap_or_else(|_| report.to_string())
                    );
                } else {
                    print_doctor_human(&report);
                }
                ExitCode::SUCCESS
            }
            other => {
                eprintln!("未知子命令 `{other}`，可运行 `xuanyu-mcp --help` 查看用法");
                ExitCode::from(2)
            }
        }
    })
}

async fn run_call_cmd(resolved: paths::ResolvedPaths, parsed: &ParsedArgs) -> ExitCode {
    let Some(tool_name) = parsed.positional.first() else {
        eprintln!("错误：请指定工具名称，例如 `xuanyu-mcp call chart_list_techniques`");
        return ExitCode::from(2);
    };

    let raw_payload = if let Some(ref s) = parsed.json_payload {
        s.clone()
    } else if let Some(ref f) = parsed.file_payload {
        match fs::read_to_string(f) {
            Ok(s) => s,
            Err(e) => {
                eprintln!("错误：读取参数文件 {} 失败：{e}", f.display());
                return ExitCode::from(2);
            }
        }
    } else if parsed.stdin_payload {
        let mut buf = String::new();
        if let Err(e) = io::stdin().read_to_string(&mut buf) {
            eprintln!("错误：读取 stdin 失败：{e}");
            return ExitCode::from(2);
        }
        buf
    } else {
        "{}".to_owned()
    };

    let args: Value = match serde_json::from_str::<Value>(&raw_payload) {
        Ok(v) if v.is_object() => v,
        Ok(_) => {
            eprintln!("错误：调用参数必须是 JSON 对象");
            return ExitCode::from(2);
        }
        Err(e) => {
            eprintln!("错误：解析 JSON 参数失败：{e}");
            return ExitCode::from(2);
        }
    };

    let ctx = ServerContext::initialize(resolved, parsed.read_only).await;
    match tools::call_tool_raw(&ctx, tool_name, args).await {
        Ok(value) => {
            let out = if parsed.pretty {
                serde_json::to_string_pretty(&value)
            } else {
                serde_json::to_string(&value)
            }
            .unwrap_or_else(|_| value.to_string());
            println!("{out}");
            ExitCode::SUCCESS
        }
        Err(err) => {
            eprintln!("{}", json!({ "error": err }));
            ExitCode::FAILURE
        }
    }
}

fn run_install_cmd(parsed: &ParsedArgs) -> ExitCode {
    let targets_raw = parsed.target.as_deref().unwrap_or("all");
    let targets = match ClientTarget::parse_list(targets_raw) {
        Ok(t) => t,
        Err(e) => {
            eprintln!("错误：{e}");
            return ExitCode::from(2);
        }
    };
    let client_paths = match ClientPaths::detect() {
        Ok(p) => p,
        Err(e) => {
            eprintln!("错误：{e}");
            return ExitCode::FAILURE;
        }
    };
    let exe_path = match env::current_exe() {
        Ok(p) => p,
        Err(e) => {
            eprintln!("错误：无法定位当前可执行文件路径：{e}");
            return ExitCode::FAILURE;
        }
    };

    let server_args = installer::build_server_args(
        parsed.read_only,
        parsed.data_dir.as_deref(),
        parsed.resources_dir.as_deref(),
    );
    let opts = InstallOptions {
        targets,
        command_path: exe_path,
        server_args,
        read_only: parsed.read_only,
        dry_run: parsed.dry_run,
        uninstall: parsed.uninstall,
    };

    match installer::run_install(&client_paths, &opts) {
        Ok(reports) => {
            for r in reports {
                print!("[{}] ({}) {} -> {}", r.client, r.kind, r.path.display(), r.status);
                if let Some(bak) = r.backup {
                    print!(" (备份: {})", bak.display());
                }
                println!();
            }
            ExitCode::SUCCESS
        }
        Err(err) => {
            eprintln!("错误：{err}");
            ExitCode::FAILURE
        }
    }
}

fn print_doctor_human(report: &Value) {
    println!("=== 玄语 MCP 本地环境诊断 (v{}) ===", report["version"].as_str().unwrap_or(""));
    println!("可执行文件 : {}", report["executable"].as_str().unwrap_or(""));
    println!("协议版本   : {}", report["protocolVersion"].as_str().unwrap_or(""));
    println!("已注册工具 : {} 个 (只读模式: {})", report["toolCount"], report["readOnly"]);
    println!(
        "瑞士星历   : {} ({})",
        if report["assets"]["ephemeris"]["ok"].as_bool().unwrap_or(false) { "就绪" } else { "缺失" },
        report["assets"]["ephemeris"]["path"].as_str().unwrap_or("-")
    );
    println!(
        "术数典籍馆 : {} ({} 部书, {})",
        if report["assets"]["dianji"]["ok"].as_bool().unwrap_or(false) { "就绪" } else { "缺失" },
        report["assets"]["dianji"]["books"],
        report["assets"]["dianji"]["path"].as_str().unwrap_or("-")
    );
    println!(
        "中国玄学史 : {} ({} 人物 / {} 史书, {})",
        if report["assets"]["xuanshi"]["ok"].as_bool().unwrap_or(false) { "就绪" } else { "缺失" },
        report["assets"]["xuanshi"]["summary"]["figures"],
        report["assets"]["xuanshi"]["summary"]["histories"],
        report["assets"]["xuanshi"]["path"].as_str().unwrap_or("-")
    );
    println!(
        "名人档案库 : {} ({})",
        if report["assets"]["astrodata"]["ok"].as_bool().unwrap_or(false) { "就绪" } else { "缺失" },
        report["assets"]["astrodata"]["source"].as_str().unwrap_or("-")
    );
    println!(
        "本地档案库 : {} ({} 条档案 / {} 条生辰资料, {})",
        if report["assets"]["archiveStorage"]["ok"].as_bool().unwrap_or(false) { "就绪" } else { "不可用" },
        report["assets"]["archiveStorage"]["archivesCount"],
        report["assets"]["archiveStorage"]["profilesCount"],
        report["assets"]["archiveStorage"]["path"].as_str().unwrap_or("-")
    );
    println!(
        "八字内核验 : {} (1990-01-01 12:00 年柱={}, 日柱={})",
        if report["engineSelfTest"]["ok"].as_bool().unwrap_or(false) { "通过" } else { "失败" },
        report["engineSelfTest"]["yearGanZi"].as_str().unwrap_or("-"),
        report["engineSelfTest"]["dayGanZi"].as_str().unwrap_or("-")
    );
    println!("客户端注册 :");
    for (label, key) in [
        ("Claude Code   ", "claudeCode"),
        ("Claude Desktop", "claudeDesktop"),
        ("Codex         ", "codex"),
        ("Antigravity   ", "antigravity"),
    ] {
        let c = &report["clients"][key];
        let mcp = c["mcpRegistered"].as_bool().unwrap_or(false);
        let sk = c.get("skillInstalled").and_then(Value::as_bool);
        match sk {
            Some(s) => println!("  - {label}: MCP={}  Skill={}", if mcp { "已接入" } else { "未接入" }, if s { "已安装" } else { "未安装" }),
            None => println!("  - {label}: MCP={}", if mcp { "已接入" } else { "未接入" }),
        }
    }
}
