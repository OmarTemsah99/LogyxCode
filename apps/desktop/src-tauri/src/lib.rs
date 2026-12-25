pub mod blobs;
pub mod keychain;
pub mod sqlite;
pub mod vault;

use std::sync::Arc;

use tauri::http::{header, Response};
use tauri::Manager;

use blobs::{BlobState, BlobStore};
use keychain::{KeychainState, KEYCHAIN_SERVICE};
use sqlite::SqliteState;
use vault::VaultManager;

pub fn run() {
    tauri::Builder::default()
        .register_uri_scheme_protocol("logyx-blob", |ctx, request| {
            let uri = request.uri().to_string();
            let Some(blob_state) = ctx.app_handle().try_state::<BlobState>() else {
                return build_http_response(
                    503,
                    "text/plain; charset=utf-8",
                    b"Blob store not initialized".to_vec(),
                );
            };
            let res = blob_state.0.handle_uri_request(&uri);
            build_http_response(res.status, &res.content_type, res.body)
        })
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let sqlite_state = SqliteState::open(&data_dir.join("logyxcode.sqlite"))?;
            let blob_store = BlobStore::open(&data_dir.join("blobs"))?;
            let keychain_state = KeychainState::from_env(KEYCHAIN_SERVICE);
            let vault_manager = VaultManager::for_app_handle(app.handle().clone());

            app.manage(sqlite_state);
            app.manage(BlobState(Arc::new(blob_store)));
            app.manage(keychain_state);
            app.manage(vault_manager);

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
            keychain::keychain_set,
            keychain::keychain_get,
            keychain::keychain_delete,
            keychain::keychain_get_or_create_master_key,
            vault::vault_configure,
            vault::vault_status,
            vault::vault_write_note,
            vault::vault_delete_note,
            vault::vault_scan_notes,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LogyxCode desktop application");
}

fn build_http_response(status: u16, content_type: &str, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "private, no-cache")
        .body(body)
        .unwrap_or_else(|_| {
            Response::builder()
                .status(500)
                .body(b"Failed to build response".to_vec())
                .expect("fallback HTTP 500 response")
        })
}
