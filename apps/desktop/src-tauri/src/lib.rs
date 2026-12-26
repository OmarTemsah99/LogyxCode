pub mod blobs;
pub mod external_url;
pub mod http_client;
pub mod keychain;
pub mod mcp_server;
pub mod plugins;
pub mod sqlite;
pub mod storage_config;
pub mod updater;
pub mod vault;

use std::path::Path;

use tauri::http::{header, Response};
use tauri::Manager;

use blobs::{BlobState, BlobStore};
use keychain::{KeychainState, KEYCHAIN_SERVICE};
use mcp_server::McpServerState;
use sqlite::SqliteState;
use storage_config::StorageConfigState;
use vault::VaultManager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .register_uri_scheme_protocol("logyx-blob", |ctx, request| {
            let uri = request.uri().to_string();
            let range_header = request
                .headers()
                .get(header::RANGE)
                .and_then(|v| v.to_str().ok())
                .map(str::to_owned);
            let Some(blob_state) = ctx.app_handle().try_state::<BlobState>() else {
                return build_http_response(
                    503,
                    "text/plain; charset=utf-8",
                    b"Blob store not initialized".to_vec(),
                    None,
                    false,
                );
            };
            let res = blob_state.handle_uri_request_with_range(&uri, range_header.as_deref());
            build_http_response(
                res.status,
                &res.content_type,
                res.body,
                res.content_range.as_deref(),
                res.accept_ranges,
            )
        })
        .setup(|app| {
            let config_dir = app.path().app_config_dir()?;
            let default_data_dir = app.path().app_data_dir()?;
            let storage_config = StorageConfigState::load(&config_dir, default_data_dir)?;
            let effective_data_dir = storage_config.effective_data_dir()?;

            let layout = storage_config::ensure_engine_layout(&effective_data_dir)?;
            let sqlite_state = SqliteState::open(&layout.db_path)?;
            let blob_store = BlobStore::open(&layout.blobs_dir)?;
            let keychain_state = KeychainState::from_env_with_dir(
                KEYCHAIN_SERVICE,
                &config_dir,
                layout.had_existing_db,
            )?;
            let vault_manager = VaultManager::for_app_handle(app.handle().clone());
            let mcp_state = McpServerState::for_app_handle(app.handle().clone());
            let (mcp_enabled, mcp_port) = storage_config.mcp_settings()?;
            mcp_state.apply_initial_state(mcp_enabled, mcp_port);

            if storage_config.workspace_mirror_enabled()? {
                if let Err(err) =
                    vault_manager.configure(Some(&effective_data_dir.to_string_lossy()))
                {
                    eprintln!(
                        "[storage_config] failed to restore workspace mirror watcher for {}: {err}",
                        effective_data_dir.display()
                    );
                }
            } else if let Some(saved_vault_dir) = storage_config.saved_vault_dir()? {
                if Path::new(&saved_vault_dir).is_dir() {
                    if let Err(err) = vault_manager.configure(Some(&saved_vault_dir)) {
                        eprintln!(
                            "[storage_config] failed to restore vault watcher for {saved_vault_dir}: {err}"
                        );
                    }
                }
            }

            app.manage(storage_config);
            app.manage(sqlite_state);
            app.manage(BlobState::new(blob_store));
            app.manage(keychain_state);
            app.manage(vault_manager);
            app.manage(mcp_state);

            if let Some(window) = app.get_webview_window("main") {
                if let Some(icon) = app.default_window_icon().cloned() {
                    let _ = window.set_icon(icon);
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            sqlite::sqlite_query,
            sqlite::sqlite_execute,
            sqlite::sqlite_begin,
            sqlite::sqlite_commit,
            sqlite::sqlite_rollback,
            sqlite::sqlite_info,
            blobs::blob_put,
            blobs::blob_get,
            blobs::blob_delete,
            blobs::blob_exists,
            blobs::blob_info,
            blobs::blob_save_to_disk,
            keychain::keychain_set,
            keychain::keychain_get,
            keychain::keychain_delete,
            keychain::keychain_get_or_create_master_key,
            vault::vault_configure,
            vault::vault_status,
            vault::vault_write_note,
            vault::vault_delete_note,
            vault::vault_mirror_asset,
            vault::vault_delete_asset,
            vault::vault_prune_stale,
            vault::vault_scan_notes,
            storage_config::storage_get_config,
            storage_config::storage_pick_directory,
            storage_config::storage_set_data_dir,
            storage_config::storage_set_workspace_mirror,
            http_client::net_http_request,
            http_client::net_download_to_blob,
            http_client::net_upload_blob,
            http_client::net_save_url_to_disk,
            mcp_server::mcp_status,
            mcp_server::mcp_configure,
            mcp_server::mcp_http_respond,
            mcp_server::mcp_set_bridge_ready,
            plugins::plugins_list_installed,
            plugins::plugins_read_entry,
            plugins::plugins_install_bundle,
            plugins::plugins_inspect_folder,
            plugins::plugins_install_from_folder,
            plugins::plugins_set_enabled,
            plugins::plugins_uninstall,
            plugins::plugins_purge_unsafe,
            plugins::plugins_list_removed_unsafe,
            plugins::plugins_dismiss_removed_notice,
            external_url::open_external_url,
            updater::updater_current_version,
            updater::updater_check,
            updater::updater_install_and_relaunch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LogyxCode desktop application");
}

fn build_http_response(
    status: u16,
    content_type: &str,
    body: Vec<u8>,
    content_range: Option<&str>,
    accept_ranges: bool,
) -> Response<Vec<u8>> {
    let mut builder = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "private, no-cache")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header("Cross-Origin-Resource-Policy", "cross-origin")
        .header(
            header::ACCESS_CONTROL_EXPOSE_HEADERS,
            "Content-Range, Accept-Ranges, Content-Length",
        );
    if accept_ranges {
        builder = builder.header(header::ACCEPT_RANGES, "bytes");
    }
    if let Some(range) = content_range {
        builder = builder.header(header::CONTENT_RANGE, range);
    }
    builder.body(body).unwrap_or_else(|_| {
        Response::builder()
            .status(500)
            .body(b"Failed to build response".to_vec())
            .expect("fallback HTTP 500 response")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blob_protocol_response_includes_cors_header() {
        let res = build_http_response(200, "image/png", vec![1, 2, 3], None, true);
        assert_eq!(
            res.headers()
                .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
                .and_then(|v| v.to_str().ok()),
            Some("*")
        );
        assert_eq!(
            res.headers()
                .get("Cross-Origin-Resource-Policy")
                .and_then(|v| v.to_str().ok()),
            Some("cross-origin")
        );
        assert_eq!(
            res.headers()
                .get(header::ACCEPT_RANGES)
                .and_then(|v| v.to_str().ok()),
            Some("bytes")
        );
        assert_eq!(
            res.headers()
                .get(header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok()),
            Some("image/png")
        );
    }
}
