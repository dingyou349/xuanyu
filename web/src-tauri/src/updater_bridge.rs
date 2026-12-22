//! Tauri commands bridging the in-app "Software Update" settings UI to the
//! Windows incremental updater (with safe fallback responses on non-Windows targets).

use serde_json::Value;

#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
mod desktop_win {
    use serde_json::Value;

    use crate::windows_updater;

    pub fn get_state(app: &tauri::AppHandle) -> Result<Value, String> {
        serde_json::to_value(windows_updater::get_state_snapshot(app)).map_err(|e| e.to_string())
    }

    pub fn set_preferences(
        app: &tauri::AppHandle,
        auto_check: Option<bool>,
        source_mode: Option<String>,
        custom_feed_url: Option<String>,
    ) -> Result<Value, String> {
        let snap = windows_updater::update_preferences(
            app,
            auto_check,
            source_mode,
            custom_feed_url,
        )?;
        serde_json::to_value(snap).map_err(|e| e.to_string())
    }

    pub fn check_now(app: &tauri::AppHandle) -> Result<Value, String> {
        let snap = windows_updater::check_now(app)?;
        serde_json::to_value(snap).map_err(|e| e.to_string())
    }

    pub fn download_and_stage(app: &tauri::AppHandle) -> Result<Value, String> {
        let snap = windows_updater::download_and_stage(app)?;
        serde_json::to_value(snap).map_err(|e| e.to_string())
    }

    pub fn install_staged(app: &tauri::AppHandle) -> Result<Value, String> {
        windows_updater::install_staged(app)?;
        Ok(serde_json::json!({ "started": true }))
    }
}

#[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
fn unsupported_state(app: &tauri::AppHandle) -> Value {
    serde_json::json!({
        "supported": false,
        "platform": std::env::consts::OS,
        "configured": false,
        "installedViaNsis": false,
        "currentVersion": app.package_info().version.to_string(),
        "phase": "idle",
        "primaryFeedUrl": "https://github.com/dingyou349/xuanyu/releases/latest/download/windows-x64-latest.json",
        "mirrorFeedUrls": [],
        "preferences": {
            "autoCheck": true,
            "sourceMode": "auto",
            "customFeedUrl": "",
            "lastCheckedAt": null
        },
        "available": null,
        "progress": null,
        "error": null
    })
}

#[tauri::command]
pub fn updater_get_state(app: tauri::AppHandle) -> Result<Value, String> {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        desktop_win::get_state(&app)
    }
    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    {
        Ok(unsupported_state(&app))
    }
}

#[tauri::command]
pub fn updater_set_preferences(
    app: tauri::AppHandle,
    auto_check: Option<bool>,
    source_mode: Option<String>,
    custom_feed_url: Option<String>,
) -> Result<Value, String> {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        desktop_win::set_preferences(&app, auto_check, source_mode, custom_feed_url)
    }
    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    {
        let _ = (auto_check, source_mode, custom_feed_url);
        Ok(unsupported_state(&app))
    }
}

#[tauri::command]
pub async fn updater_check_now(app: tauri::AppHandle) -> Result<Value, String> {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || desktop_win::check_now(&app))
            .await
            .map_err(|e| format!("检查更新任务异常：{e}"))?
    }
    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    {
        Ok(unsupported_state(&app))
    }
}

#[tauri::command]
pub async fn updater_download_and_stage(app: tauri::AppHandle) -> Result<Value, String> {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || desktop_win::download_and_stage(&app))
            .await
            .map_err(|e| format!("下载更新任务异常：{e}"))?
    }
    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    {
        let _ = app;
        Err("当前平台暂不支持桌面增量更新。".to_string())
    }
}

#[tauri::command]
pub fn updater_install_staged(app: tauri::AppHandle) -> Result<Value, String> {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        desktop_win::install_staged(&app)
    }
    #[cfg(not(all(target_os = "windows", target_arch = "x86_64")))]
    {
        let _ = app;
        Err("当前平台暂不支持桌面增量更新。".to_string())
    }
}
