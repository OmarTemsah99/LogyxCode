use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::UpdaterExt;

pub const UPDATER_PROGRESS_EVENT: &str = "updater:download-progress";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateInfo {
    pub current_version: String,
    pub update_available: bool,
    pub version: Option<String>,
    pub date: Option<String>,
    pub body: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdaterProgressEvent {
    pub stage: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: Option<u8>,
}

pub fn compute_progress_percent(downloaded: u64, total: Option<u64>) -> Option<u8> {
    let total_bytes = total?;
    if total_bytes == 0 {
        return None;
    }
    let pct = ((u128::from(downloaded) * 100) / u128::from(total_bytes)).min(100);
    Some(pct as u8)
}

#[tauri::command]
pub fn updater_current_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
pub async fn updater_check(app: AppHandle) -> Result<AppUpdateInfo, String> {
    let current_version = app.package_info().version.to_string();
    let updater = app.updater().map_err(|err| err.to_string())?;
    match updater.check().await.map_err(|err| err.to_string())? {
        Some(update) => Ok(AppUpdateInfo {
            current_version,
            update_available: true,
            version: Some(update.version),
            date: update.date.map(|d| d.to_string()),
            body: update.body,
        }),
        None => Ok(AppUpdateInfo {
            current_version,
            update_available: false,
            version: None,
            date: None,
            body: None,
        }),
    }
}

#[tauri::command]
pub async fn updater_install_and_relaunch(app: AppHandle) -> Result<bool, String> {
    let updater = app.updater().map_err(|err| err.to_string())?;
    let Some(update) = updater.check().await.map_err(|err| err.to_string())? else {
        return Ok(false);
    };

    let downloaded = Arc::new(AtomicU64::new(0));
    let downloaded_for_progress = Arc::clone(&downloaded);
    let app_for_progress = app.clone();
    let app_for_finish = app.clone();

    update
        .download_and_install(
            move |chunk_length, content_length| {
                let total_downloaded =
                    downloaded_for_progress.fetch_add(chunk_length as u64, Ordering::Relaxed)
                        + chunk_length as u64;
                let _ = app_for_progress.emit(
                    UPDATER_PROGRESS_EVENT,
                    UpdaterProgressEvent {
                        stage: "downloading".to_owned(),
                        downloaded_bytes: total_downloaded,
                        total_bytes: content_length,
                        percent: compute_progress_percent(total_downloaded, content_length),
                    },
                );
            },
            move || {
                let _ = app_for_finish.emit(
                    UPDATER_PROGRESS_EVENT,
                    UpdaterProgressEvent {
                        stage: "installing".to_owned(),
                        downloaded_bytes: downloaded.load(Ordering::Relaxed),
                        total_bytes: None,
                        percent: Some(100),
                    },
                );
            },
        )
        .await
        .map_err(|err| err.to_string())?;

    let _ = app.emit(
        UPDATER_PROGRESS_EVENT,
        UpdaterProgressEvent {
            stage: "restarting".to_owned(),
            downloaded_bytes: 0,
            total_bytes: None,
            percent: Some(100),
        },
    );

    app.restart();
    #[allow(unreachable_code)]
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn computes_progress_percent_safely() {
        assert_eq!(compute_progress_percent(50, None), None);
        assert_eq!(compute_progress_percent(50, Some(0)), None);
        assert_eq!(compute_progress_percent(0, Some(100)), Some(0));
        assert_eq!(compute_progress_percent(50, Some(100)), Some(50));
        assert_eq!(compute_progress_percent(100, Some(100)), Some(100));
        assert_eq!(compute_progress_percent(250, Some(100)), Some(100));
        assert_eq!(compute_progress_percent(u64::MAX, Some(u64::MAX)), Some(100));
    }

    #[test]
    fn serializes_updater_payloads_camel_case() {
        let info = serde_json::to_value(AppUpdateInfo {
            current_version: "0.1.0".to_owned(),
            update_available: true,
            version: Some("0.2.0".to_owned()),
            date: Some("2026-12-27T00:00:00Z".to_owned()),
            body: Some("Release notes".to_owned()),
        })
        .expect("serialize AppUpdateInfo");
        assert_eq!(
            info,
            json!({
                "currentVersion": "0.1.0",
                "updateAvailable": true,
                "version": "0.2.0",
                "date": "2026-12-27T00:00:00Z",
                "body": "Release notes"
            })
        );

        let evt = serde_json::to_value(UpdaterProgressEvent {
            stage: "downloading".to_owned(),
            downloaded_bytes: 512,
            total_bytes: Some(1024),
            percent: Some(50),
        })
        .expect("serialize UpdaterProgressEvent");
        assert_eq!(
            evt,
            json!({
                "stage": "downloading",
                "downloadedBytes": 512,
                "totalBytes": 1024,
                "percent": 50
            })
        );
    }
}
