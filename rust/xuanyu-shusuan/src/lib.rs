//! 数算（邵子/河洛/参评/正传/大定/六亲）原生 Rust 引擎。
//!
//! 这些模块原先位于 Tauri 壳 `web/src-tauri/src/shusuan_*.rs`，逐字迁移至此
//! （算法未改），并由桌面壳 `pub use` 保留旧 `crate::shusuan_*` 路径。
//! `chart_rpc` 与 Tauri `chart_rpc` 的对应分支同形同义；HTTP 服务
//! `/api/v1/chart-rpc` 也调用同一函数，避免两套路由各自漂移。

use serde_json::{json, Value};

pub mod metaphysics_engine;
pub mod shusuan_canping;
pub mod shusuan_heluo;
pub mod shusuan_heluo_birth;
pub mod shusuan_heluo_judgement;
pub mod shusuan_heluo_solar_term;
pub mod shusuan_shaozi_foundations;
pub mod shusuan_shaozi_natal;
pub mod shusuan_zhengchuan_dading;
pub mod shusuan_zhengchuan_liuqin;

/// Actions served by this crate. The Tauri `chart_rpc` shell delegates exactly
/// these to [`chart_rpc`]; the service endpoint only accepts these actions.
pub fn supports_chart_rpc(action: &str) -> bool {
    matches!(
        action,
        "shusuan/canping"
            | "shusuan/canping-liunian-series"
            | "shusuan/heluo-from-birth"
            | "shusuan/heluo-birth-pillars"
            | "shusuan/heluo-select-period"
            | "shusuan/heluo-solar-term"
            | "shusuan/heluo-judgement"
            | "shusuan/heluo-gua-text"
            | "shusuan/heluo-natal"
            | "shusuan/zhengchuan-liuqin"
            | "shusuan/zhengchuan-dading"
            | "shusuan/zhengchuan-shaozi-natal"
            | "shusuan/shaozi-natal"
            | "shusuan/shaozi-foundations"
            | "bazi/flow-gods"
    )
}

/// Native `chart_rpc` for the 数算 family and bazi flow-gods.
///
/// The branches below are copied verbatim from the Tauri shell dispatcher:
/// same payload fallbacks, same validation, same envelope and completeness
/// flags. `action` is generic so both the desktop shell (`String`) and the
/// HTTP handler (`&str`) can call it without conversions.
pub fn chart_rpc(action: impl AsRef<str>, payload: Option<Value>) -> Result<Value, String> {
    let action = action.as_ref();
    let p = payload.unwrap_or(Value::Null);
    match action {
        "shusuan/canping" => {
            let params = p.get("params").unwrap_or(&p);
            let result = shusuan_canping::calculate_chart(params)?;
            Ok(json!({"ResultCode":0,"Result":result}))
        }
        "shusuan/canping-liunian-series" => {
            let params = p.get("params").unwrap_or(&p);
            let result = shusuan_canping::calculate_series_chart(params)?;
            Ok(json!({"ResultCode":0,"Result":result}))
        }
        "shusuan/heluo-from-birth" => {
            let params=p.get("params").unwrap_or(&p);
            let result=shusuan_heluo_birth::calculate(params)?;
            Ok(json!({"ResultCode":0,"Result":result}))
        }
        "shusuan/heluo-birth-pillars" => {
            let params=p.get("params").unwrap_or(&p);
            let result=shusuan_heluo_birth::derive(params)?;
            Ok(json!({"ResultCode":0,"Result":result}))
        }
        "shusuan/heluo-select-period" => {
            let params=p.get("params").unwrap_or(&p);
            let native=shusuan_heluo::calculate_selected(params)?;
            let texts=shusuan_heluo::selected_original_texts(&native["selected"])?;
            Ok(json!({"ResultCode":0,"Result":{
                "reading":native["reading"],"daYun":native["daYun"],
                "selected":native["selected"],"texts":texts,
                "completeShusuanReportAvailable":false
            }}))
        }
        "shusuan/heluo-solar-term" => {
            let params=p.get("params").unwrap_or(&p);
            let result=shusuan_heluo_solar_term::from_params(params)?;
            Ok(json!({"ResultCode":0,"Result":{
                "solarTerm":result,"completeShusuanReportAvailable":false
            }}))
        }
        "shusuan/heluo-judgement" => {
            // Recompute natal chart in Rust, never trust client-provided calculated data.
            let params=p.get("params").unwrap_or(&p);
            let native=shusuan_heluo::calculate_with_dynamics(params)?;
            let ages=&native["daYun"];
            let indices=[0usize,3usize,6usize];
            let segments=indices.iter().map(|i|ages["all"][*i]["lines"].clone())
                .collect::<Vec<_>>();
            // Explicit hgOverride wins. Otherwise compute actual solar-term
            // quartile and four-立 土用 from birth-local date and zone.
            let solar_term=if params.get("date").and_then(Value::as_str).is_some() {
                Some(shusuan_heluo_solar_term::from_params(params)?)
            } else {None};
            let hg_override=if let Some(user_hg)=params.get("hgOverride") {
                user_hg.clone()
            } else if let Some(ref st)=solar_term {
                json!({"hg":st["hg"],"fh":st["fh"]})
            } else {Value::Null};
            let request=json!({
                "chart":native["reading"],
                "fourPillars":params["fourPillars"],
                "monthZhi":params["monthZhi"],
                "override":hg_override,
                "opts":params.get("judgementOptions").unwrap_or(&json!({})),
                "birthYear":params["birthYear"],
                "jiOpts":params.get("jiNianOptions").unwrap_or(&json!({})),
                "segments":segments
            });
            let judgement=shusuan_heluo_judgement::calculate(&request)?;
            Ok(json!({"ResultCode":0,"Result":{
                "judgement":judgement,"solarTerm":solar_term,
                "completeShusuanReportAvailable":false
            }}))
        }
        "shusuan/heluo-gua-text" => {
            let name=p.get("name").and_then(Value::as_str)
               .ok_or("河洛卦辞查询必须提供原版卦名 name")?;
            let text=shusuan_heluo::gua_info(name)
               .ok_or_else(||format!("河洛理数原版不存在卦辞：{name}"))?;
            Ok(json!({"ResultCode":0,"Result":text}))
        }
        "shusuan/heluo-natal" => {
            let params=p.get("params").unwrap_or(&p);
            let full=shusuan_heluo::calculate_with_dynamics(params)?;
            Ok(json!({"ResultCode":0,"Result":{
                "reading":full["reading"],"daYun":full["daYun"],
                "years":full["years"],"months":full["months"],"days":full["days"],
                "completeShusuanReportAvailable":false
            }}))
        }
        // Exact StarQue native deterministic 大定神数 core;
        // not the complete 神数正传 multi-branch report.
        "shusuan/zhengchuan-liuqin" => {
            let params=p.get("params").unwrap_or(&p);
            let native=shusuan_zhengchuan_liuqin::calculate(params)?;
            Ok(json!({"ResultCode":0,"Result":native,
                "completeShusuanReportAvailable":false}))
        }
        "shusuan/zhengchuan-dading" => {
            let params=p.get("params").unwrap_or(&p);
            let native=shusuan_zhengchuan_dading::calculate(params)?;
            Ok(json!({"ResultCode":0,"Result":native,
                "completeShusuanReportAvailable":false}))
        }
        "shusuan/zhengchuan-shaozi-natal" | "shusuan/shaozi-natal" => {
            let params=p.get("params").unwrap_or(&p);
            let reading=shusuan_shaozi_natal::calculate(params)?;
            let verses=shusuan_shaozi_natal::verse_details(&reading);
            Ok(json!({"ResultCode":0,"Result":{
                "reading":reading,"verses":verses,
                "completeShusuanReportAvailable":false
            }}))
        }
        "shusuan/shaozi-foundations" => {
            let params=p.get("params").unwrap_or(&p);
            let result=shusuan_shaozi_foundations::calculate(params)?;
            Ok(json!({"ResultCode":0,"Result":result,
                "completeShusuanReportAvailable":false}))
        }
        "bazi/flow-gods" => {
            let params = p.get("params").unwrap_or(&p);
            let four=params.get("fourColumns").ok_or("八字流神煞缺少原始四柱")?;
            let gan=params.get("gan").and_then(Value::as_str).unwrap_or("");
            let zhi=params.get("zhi").and_then(Value::as_str).unwrap_or("");
            if !["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"].contains(&gan)
                || !["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"].contains(&zhi) {
                return Err("八字流神煞的干支不合法".into());
            }
            for key in ["year","month","day","time"] {
                if four[key]["stem"]["cell"].as_str().unwrap_or("").is_empty()
                    || four[key]["branch"]["cell"].as_str().unwrap_or("").is_empty() {
                    return Err("八字流神煞原始四柱不完整".into());
                }
            }
            Ok(json!({"ResultCode":0,
               "Result":xuanyu_bazi::bazi_ui::build_flow_gods(four,gan,zhi),
               "engine":"rust-bazi-original-ui"}))
        }
        other => Err(format!("Unsupported shusuan chart_rpc action: {other}")),
    }
}
