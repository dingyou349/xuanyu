//! Self-diagnostics (`xuanyu-mcp doctor`) verifying offline assets, engines, storage, and client status.

use serde_json::{json, Value};

use crate::installer::{self, ClientPaths};
use crate::protocol::ServerContext;

pub async fn run_doctor(ctx: &ServerContext) -> Value {
    let ephe_ok = ctx.paths.ephe_dir.is_some();

    let dianji_check = tokio::task::spawn_blocking(|| {
        xuanyu_core::dianji::handle_dianji_rpc("catalog", &json!({})).map(|v| {
            v.get("books")
                .and_then(Value::as_array)
                .map(Vec::len)
                .unwrap_or(0)
        })
    })
    .await
    .map_err(|e| format!("join error: {e}"))
    .and_then(|r| r);

    let xuanshi_check = tokio::task::spawn_blocking(|| {
        xuanyu_core::xuanshi::handle_xuanshi_rpc("summary", &json!({})).map(|v| {
            json!({
                "figures": v["editorial"]["figures_total"],
                "histories": v["event_facets"]["histories"].as_array().map(Vec::len).unwrap_or(0),
                "health": v["health"]
            })
        })
    })
    .await
    .map_err(|e| format!("join error: {e}"))
    .and_then(|r| r);

    let bazi_smoke = tokio::task::spawn_blocking(|| {
        let req = json!({
            "kind": "bazi",
            "name": "doctor-smoke",
            "params": {
                "date": "1990-01-01",
                "time": "12:00:00",
                "zone": "+08:00",
                "latitude": 39.9042,
                "longitude": 116.4074,
                "gender": "male",
                "hsys": 0,
                "zodiacal": 0
            }
        });
        let (status, body) = xuanyu_service::calculate(&req);
        if status == 200 {
            let year = body["result"]["bazi"]["fourColumns"]["year"]["ganzi"]
                .as_str()
                .unwrap_or("")
                .to_owned();
            let day = body["result"]["bazi"]["fourColumns"]["day"]["ganzi"]
                .as_str()
                .unwrap_or("")
                .to_owned();
            Ok(json!({ "ok": true, "yearGanZi": year, "dayGanZi": day }))
        } else {
            Err(format!("HTTP {status}: {}", body["message"]))
        }
    })
    .await
    .map_err(|e| format!("join error: {e}"))
    .and_then(|r| r);

    let storage_info = match &ctx.storage {
        Some(store) => {
            let ok = store.integrity_ok().await;
            let archives = store
                .list_archives(&xuanyu_service::storage::archives::ArchiveListQuery {
                    limit: 1,
                    offset: 0,
                    ..Default::default()
                })
                .await
                .map(|(_, total)| total)
                .unwrap_or(-1);
            let profiles = store.list_profiles().await.map(|v| v.len()).unwrap_or(0);
            json!({
                "ok": ok,
                "path": ctx.paths.archive_db.display().to_string(),
                "archivesCount": archives,
                "profilesCount": profiles,
                "readOnly": ctx.read_only
            })
        }
        None => json!({
            "ok": false,
            "path": ctx.paths.archive_db.display().to_string(),
            "readOnly": ctx.read_only
        }),
    };

    let astrodata_info = match &ctx.paths.astrodata_path {
        Some(p) => {
            let bytes = std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
            json!({
                "ok": true,
                "source": p.display().to_string(),
                "bytes": bytes,
                "cacheDir": ctx.paths.cache_dir.display().to_string()
            })
        }
        None => json!({ "ok": false }),
    };

    let clients = ClientPaths::detect()
        .map(|p| installer::inspect_client_registration(&p))
        .unwrap_or_else(|e| json!({ "error": e }));

    let exe = std::env::current_exe()
        .ok()
        .map(|p| installer::clean_command_path(&p))
        .unwrap_or_default();

    json!({
        "version": env!("CARGO_PKG_VERSION"),
        "protocolVersion": crate::protocol::PROTOCOL_VERSION,
        "executable": exe,
        "readOnly": ctx.read_only,
        "toolCount": crate::tools::list_tool_definitions(ctx.read_only).as_array().map(Vec::len).unwrap_or(0),
        "assets": {
            "ephemeris": {
                "ok": ephe_ok,
                "path": ctx.paths.ephe_dir.as_ref().map(|p| p.display().to_string())
            },
            "dianji": match dianji_check {
                Ok(books) => json!({
                    "ok": true,
                    "books": books,
                    "path": ctx.paths.dianji_dir.as_ref().map(|p| p.display().to_string())
                }),
                Err(e) => json!({ "ok": false, "error": e })
            },
            "xuanshi": match xuanshi_check {
                Ok(info) => json!({
                    "ok": true,
                    "summary": info,
                    "path": ctx.paths.xuanshi_dir.as_ref().map(|p| p.display().to_string())
                }),
                Err(e) => json!({ "ok": false, "error": e })
            },
            "astrodata": astrodata_info,
            "archiveStorage": storage_info
        },
        "engineSelfTest": match bazi_smoke {
            Ok(v) => v,
            Err(e) => json!({ "ok": false, "error": e })
        },
        "clients": clients
    })
}
