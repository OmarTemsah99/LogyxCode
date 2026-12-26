use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Arc, RwLock, RwLockReadGuard, RwLockWriteGuard};

use percent_encoding::{percent_decode_str, utf8_percent_encode, AsciiSet, NON_ALPHANUMERIC};
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use thiserror::Error;

const META_DIR_NAME: &str = ".meta";
const BLOB_SCHEME_PREFIX: &str = "logyx-blob://";
const WINDOWS_HTTP_PREFIX: &str = "http://logyx-blob.localhost/";
const WINDOWS_HTTPS_PREFIX: &str = "https://logyx-blob.localhost/";

const BLOB_SEGMENT_ENCODE_SET: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'~');

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Error)]
pub enum BlobError {
    #[error("Invalid blob path: {0}")]
    InvalidPath(String),
    #[error("Invalid content type: {0}")]
    InvalidContentType(String),
    #[error("Blob not found: {bucket}/{key}")]
    NotFound { bucket: String, key: String },
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Blob store lock poisoned")]
    LockPoisoned,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlobPutResult {
    pub bucket: String,
    pub key: String,
    pub size: usize,
    pub url: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlobDeleteResult {
    pub deleted: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BlobInfo {
    pub root_dir: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProtocolResponse {
    pub status: u16,
    pub content_type: String,
    pub body: Vec<u8>,
    pub content_range: Option<String>,
    pub accept_ranges: bool,
}

pub struct BlobStore {
    root_dir: PathBuf,
    canonical_root: PathBuf,
}

#[derive(Clone)]
pub struct BlobState(pub Arc<RwLock<BlobStore>>);

impl BlobState {
    pub fn new(store: BlobStore) -> Self {
        Self(Arc::new(RwLock::new(store)))
    }

    pub fn read(&self) -> Result<RwLockReadGuard<'_, BlobStore>, BlobError> {
        self.0.read().map_err(|_| BlobError::LockPoisoned)
    }

    pub fn write(&self) -> Result<RwLockWriteGuard<'_, BlobStore>, BlobError> {
        self.0.write().map_err(|_| BlobError::LockPoisoned)
    }

    pub fn swap(&self, new_store: BlobStore) -> Result<(), BlobError> {
        let mut guard = self.write()?;
        *guard = new_store;
        Ok(())
    }

    pub fn handle_uri_request(&self, uri: &str) -> ProtocolResponse {
        self.handle_uri_request_with_range(uri, None)
    }

    pub fn handle_uri_request_with_range(
        &self,
        uri: &str,
        range_header: Option<&str>,
    ) -> ProtocolResponse {
        match self.read() {
            Ok(store) => store.handle_uri_request_with_range(uri, range_header),
            Err(err) => ProtocolResponse {
                status: 503,
                content_type: "text/plain; charset=utf-8".to_owned(),
                body: err.to_string().into_bytes(),
                content_range: None,
                accept_ranges: false,
            },
        }
    }
}

impl BlobStore {
    pub fn open(root_dir: &Path) -> Result<Self, BlobError> {
        fs::create_dir_all(root_dir)?;
        let canonical_root = fs::canonicalize(root_dir)?;
        Ok(Self {
            root_dir: canonical_root.clone(),
            canonical_root,
        })
    }

    pub fn info(&self) -> BlobInfo {
        BlobInfo {
            root_dir: self.root_dir.to_string_lossy().into_owned(),
        }
    }

    pub fn put(
        &self,
        bucket: &str,
        key: &str,
        data: &[u8],
        content_type: Option<&str>,
    ) -> Result<BlobPutResult, BlobError> {
        let target = self.resolve_blob_path(bucket, key, true)?;
        let meta_path = self.resolve_meta_path(bucket, key, content_type.is_some())?;

        if let Some(raw_ct) = content_type {
            let trimmed = validate_content_type(raw_ct)?;
            write_atomic(&target, data)?;
            write_atomic(&meta_path, trimmed.as_bytes())?;
        } else {
            write_atomic(&target, data)?;
            remove_if_exists(&meta_path)?;
        }

        Ok(BlobPutResult {
            bucket: bucket.to_owned(),
            key: key.to_owned(),
            size: data.len(),
            url: build_blob_url(bucket, key),
        })
    }

    pub fn get(&self, bucket: &str, key: &str) -> Result<Vec<u8>, BlobError> {
        let target = self.resolve_blob_path(bucket, key, false)?;
        match fs::read(&target) {
            Ok(bytes) => Ok(bytes),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => Err(BlobError::NotFound {
                bucket: bucket.to_owned(),
                key: key.to_owned(),
            }),
            Err(err) => Err(BlobError::Io(err)),
        }
    }

    pub fn delete(&self, bucket: &str, keys: &[String]) -> Result<BlobDeleteResult, BlobError> {
        validate_bucket(bucket)?;
        let mut resolved = Vec::with_capacity(keys.len());
        for key in keys {
            let target = self.resolve_blob_path(bucket, key, false)?;
            let meta = self.resolve_meta_path(bucket, key, false)?;
            resolved.push((target, meta));
        }

        let mut deleted = 0usize;
        for (target, meta) in resolved {
            if remove_if_exists(&target)? {
                deleted += 1;
            }
            let _ = remove_if_exists(&meta)?;
        }

        Ok(BlobDeleteResult { deleted })
    }

    pub fn exists(&self, bucket: &str, key: &str) -> Result<bool, BlobError> {
        let target = self.resolve_blob_path(bucket, key, false)?;
        Ok(target.is_file())
    }

    pub fn handle_uri_request(&self, uri: &str) -> ProtocolResponse {
        self.handle_uri_request_with_range(uri, None)
    }

    pub fn handle_uri_request_with_range(
        &self,
        uri: &str,
        range_header: Option<&str>,
    ) -> ProtocolResponse {
        let (bucket, key) = match parse_blob_uri(uri) {
            Ok(parsed) => parsed,
            Err(err) => {
                return ProtocolResponse {
                    status: 400,
                    content_type: "text/plain; charset=utf-8".to_owned(),
                    body: err.to_string().into_bytes(),
                    content_range: None,
                    accept_ranges: false,
                };
            }
        };

        let body = match self.get(&bucket, &key) {
            Ok(bytes) => bytes,
            Err(BlobError::NotFound { .. }) => {
                return ProtocolResponse {
                    status: 404,
                    content_type: "text/plain; charset=utf-8".to_owned(),
                    body: b"Blob not found".to_vec(),
                    content_range: None,
                    accept_ranges: false,
                };
            }
            Err(BlobError::InvalidPath(msg)) => {
                return ProtocolResponse {
                    status: 400,
                    content_type: "text/plain; charset=utf-8".to_owned(),
                    body: msg.into_bytes(),
                    content_range: None,
                    accept_ranges: false,
                };
            }
            Err(err) => {
                return ProtocolResponse {
                    status: 500,
                    content_type: "text/plain; charset=utf-8".to_owned(),
                    body: err.to_string().into_bytes(),
                    content_range: None,
                    accept_ranges: false,
                };
            }
        };

        let content_type = self
            .read_content_type_sidecar(&bucket, &key)
            .unwrap_or_else(|| infer_content_type(&key).to_owned());

        let total = body.len();
        if let Some(range) = parse_byte_range(range_header, total) {
            match range {
                ByteRange::Range { start, end } => {
                    let slice = body[start..=end].to_vec();
                    return ProtocolResponse {
                        status: 206,
                        content_type,
                        body: slice,
                        content_range: Some(format!("bytes {start}-{end}/{total}")),
                        accept_ranges: true,
                    };
                }
                ByteRange::Unsatisfiable => {
                    return ProtocolResponse {
                        status: 416,
                        content_type: "text/plain; charset=utf-8".to_owned(),
                        body: Vec::new(),
                        content_range: Some(format!("bytes */{total}")),
                        accept_ranges: true,
                    };
                }
            }
        }

        ProtocolResponse {
            status: 200,
            content_type,
            body,
            content_range: None,
            accept_ranges: true,
        }
    }

    fn read_content_type_sidecar(&self, bucket: &str, key: &str) -> Option<String> {
        let meta_path = self.resolve_meta_path(bucket, key, false).ok()?;
        let raw = fs::read_to_string(meta_path).ok()?;
        validate_content_type(&raw).ok()
    }

    fn resolve_blob_path(
        &self,
        bucket: &str,
        key: &str,
        create_parents: bool,
    ) -> Result<PathBuf, BlobError> {
        validate_bucket(bucket)?;
        let segments = validate_key(key)?;
        let mut target = self.canonical_root.join(bucket);
        for seg in segments {
            target.push(seg);
        }
        self.verify_contained(target, create_parents)
    }

    fn resolve_meta_path(
        &self,
        bucket: &str,
        key: &str,
        create_parents: bool,
    ) -> Result<PathBuf, BlobError> {
        validate_bucket(bucket)?;
        let mut segments = validate_key(key)?;
        if let Some(last) = segments.last_mut() {
            last.push_str(".ctype");
        }
        let mut target = self.canonical_root.join(META_DIR_NAME).join(bucket);
        for seg in segments {
            target.push(seg);
        }
        self.verify_contained(target, create_parents)
    }

    fn verify_contained(&self, target: PathBuf, create_parents: bool) -> Result<PathBuf, BlobError> {
        if let Some(parent) = target.parent() {
            let mut probe = parent;
            while !probe.exists() {
                match probe.parent() {
                    Some(next) if !next.as_os_str().is_empty() => probe = next,
                    _ => break,
                }
            }
            if probe.exists() {
                let canonical_ancestor = fs::canonicalize(probe)?;
                if !canonical_ancestor.starts_with(&self.canonical_root) {
                    return Err(BlobError::InvalidPath(
                        "resolved directory escapes blob root".to_owned(),
                    ));
                }
            }
            if create_parents {
                fs::create_dir_all(parent)?;
                let canonical_parent = fs::canonicalize(parent)?;
                if !canonical_parent.starts_with(&self.canonical_root) {
                    return Err(BlobError::InvalidPath(
                        "resolved directory escapes blob root".to_owned(),
                    ));
                }
            }
        }
        if let Ok(meta) = target.symlink_metadata() {
            if meta.file_type().is_symlink() {
                let canonical_target = fs::canonicalize(&target).map_err(|_| {
                    BlobError::InvalidPath("resolved path escapes blob root".to_owned())
                })?;
                if !canonical_target.starts_with(&self.canonical_root) {
                    return Err(BlobError::InvalidPath(
                        "resolved path escapes blob root".to_owned(),
                    ));
                }
            }
        }
        if target.exists() {
            let canonical_target = fs::canonicalize(&target)?;
            if !canonical_target.starts_with(&self.canonical_root) {
                return Err(BlobError::InvalidPath(
                    "resolved path escapes blob root".to_owned(),
                ));
            }
        }
        Ok(target)
    }
}

pub fn build_blob_url(bucket: &str, key: &str) -> String {
    let encoded_key = key
        .split('/')
        .map(|seg| utf8_percent_encode(seg, BLOB_SEGMENT_ENCODE_SET).to_string())
        .collect::<Vec<_>>()
        .join("/");
    format!("logyx-blob://{bucket}/{encoded_key}")
}

pub fn parse_blob_uri(uri: &str) -> Result<(String, String), BlobError> {
    let without_fragment = uri.split('#').next().unwrap_or(uri);
    let clean = without_fragment
        .split('?')
        .next()
        .unwrap_or(without_fragment);

    let remainder = strip_blob_origin(clean).ok_or_else(|| {
        BlobError::InvalidPath(format!("unsupported blob URI scheme or origin: {clean}"))
    })?;

    let (raw_bucket, raw_key) = remainder.split_once('/').ok_or_else(|| {
        BlobError::InvalidPath("blob URI must include both bucket and key".to_owned())
    })?;

    let bucket = decode_segment(raw_bucket)?;
    validate_bucket(&bucket)?;

    if raw_key.is_empty() {
        return Err(BlobError::InvalidPath("blob key must not be empty".to_owned()));
    }
    if raw_key.starts_with('/') || raw_key.ends_with('/') {
        return Err(BlobError::InvalidPath(
            "blob key must not have leading or trailing slashes".to_owned(),
        ));
    }

    let mut decoded_segments = Vec::new();
    for raw_seg in raw_key.split('/') {
        let seg = decode_segment(raw_seg)?;
        validate_segment(&seg)?;
        decoded_segments.push(seg);
    }

    Ok((bucket, decoded_segments.join("/")))
}

fn strip_blob_origin(uri: &str) -> Option<&str> {
    let lower = uri.to_ascii_lowercase();
    if lower.starts_with(BLOB_SCHEME_PREFIX) {
        return Some(&uri[BLOB_SCHEME_PREFIX.len()..]);
    }
    if lower.starts_with(WINDOWS_HTTP_PREFIX) {
        return Some(&uri[WINDOWS_HTTP_PREFIX.len()..]);
    }
    if lower.starts_with(WINDOWS_HTTPS_PREFIX) {
        return Some(&uri[WINDOWS_HTTPS_PREFIX.len()..]);
    }
    None
}

fn decode_segment(raw: &str) -> Result<String, BlobError> {
    percent_decode_str(raw)
        .decode_utf8()
        .map(|cow| cow.into_owned())
        .map_err(|_| BlobError::InvalidPath("blob URI segment is not valid UTF-8".to_owned()))
}

pub fn validate_bucket(bucket: &str) -> Result<(), BlobError> {
    if bucket.is_empty() || bucket == "." || bucket == ".." {
        return Err(BlobError::InvalidPath("bucket name is invalid".to_owned()));
    }
    if bucket.starts_with('.') {
        return Err(BlobError::InvalidPath(
            "bucket name must not start with '.'".to_owned(),
        ));
    }
    if bucket.chars().any(|c| {
        c == '/' || c == '\\' || c == ':' || c == '\0' || c.is_control()
    }) {
        return Err(BlobError::InvalidPath(
            "bucket name contains forbidden characters".to_owned(),
        ));
    }
    Ok(())
}

pub fn validate_key(key: &str) -> Result<Vec<String>, BlobError> {
    if key.is_empty() {
        return Err(BlobError::InvalidPath("blob key must not be empty".to_owned()));
    }
    if key.starts_with('/') || key.ends_with('/') {
        return Err(BlobError::InvalidPath(
            "blob key must not start or end with '/'".to_owned(),
        ));
    }
    if key.contains('\\') || key.contains('\0') {
        return Err(BlobError::InvalidPath(
            "blob key contains forbidden characters".to_owned(),
        ));
    }

    let mut segments = Vec::new();
    for seg in key.split('/') {
        validate_segment(seg)?;
        segments.push(seg.to_owned());
    }
    Ok(segments)
}

fn validate_segment(seg: &str) -> Result<(), BlobError> {
    if seg.is_empty() {
        return Err(BlobError::InvalidPath(
            "blob key must not contain empty path segments".to_owned(),
        ));
    }
    if seg == "." || seg == ".." {
        return Err(BlobError::InvalidPath(
            "blob key must not contain path traversal segments".to_owned(),
        ));
    }
    if seg
        .chars()
        .any(|c| c == '/' || c == '\\' || c == '\0' || c.is_control())
    {
        return Err(BlobError::InvalidPath(
            "blob key segment contains forbidden characters".to_owned(),
        ));
    }
    Ok(())
}

fn validate_content_type(raw: &str) -> Result<String, BlobError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains(['\r', '\n', '\0']) {
        return Err(BlobError::InvalidContentType(
            "contentType must be non-empty without control characters".to_owned(),
        ));
    }
    Ok(trimmed.to_owned())
}

pub fn infer_content_type(key: &str) -> &'static str {
    let ext = Path::new(key)
        .extension()
        .and_then(|s| s.to_str())
        .map(str::to_ascii_lowercase);
    match ext.as_deref() {
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("avif") => "image/avif",
        Some("bmp") => "image/bmp",
        Some("svg") => "image/svg+xml",
        Some("ico") => "image/x-icon",
        Some("pdf") => "application/pdf",
        Some("txt" | "url") => "text/plain; charset=utf-8",
        Some("md") => "text/markdown; charset=utf-8",
        Some("html" | "htm") => "text/html; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("js" | "mjs") => "application/javascript; charset=utf-8",
        Some("json") => "application/json",
        Some("xml") => "application/xml",
        Some("csv") => "text/csv; charset=utf-8",
        Some("mp3") => "audio/mpeg",
        Some("wav") => "audio/wav",
        Some("m4a") => "audio/mp4",
        Some("ogg") => "audio/ogg",
        Some("ogv") => "video/ogg",
        Some("mp4") => "video/mp4",
        Some("m4v") => "video/x-m4v",
        Some("mov") => "video/quicktime",
        Some("mkv") => "video/x-matroska",
        Some("avi") => "video/x-msvideo",
        Some("webm") => "video/webm",
        Some("woff") => "font/woff",
        Some("woff2") => "font/woff2",
        Some("zip") => "application/zip",
        _ => "application/octet-stream",
    }
}

fn write_atomic(target: &Path, bytes: &[u8]) -> Result<(), BlobError> {
    let parent = target.parent().ok_or_else(|| {
        BlobError::InvalidPath("blob target path has no parent directory".to_owned())
    })?;
    let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp_path = parent.join(format!(".logyx-blob-tmp-{}-{seq}", std::process::id()));

    let write_res = (|| -> Result<(), std::io::Error> {
        let mut file = fs::File::create(&tmp_path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp_path, target)?;
        Ok(())
    })();

    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(BlobError::Io(err));
    }
    Ok(())
}

fn remove_if_exists(path: &Path) -> Result<bool, BlobError> {
    match fs::remove_file(path) {
        Ok(()) => Ok(true),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(err) => Err(BlobError::Io(err)),
    }
}

#[tauri::command]
pub fn blob_put(
    state: State<'_, BlobState>,
    bucket: String,
    key: String,
    data: Vec<u8>,
    content_type: Option<String>,
) -> Result<BlobPutResult, String> {
    let store = state.read().map_err(|e| e.to_string())?;
    store
        .put(&bucket, &key, &data, content_type.as_deref())
        .map_err(|e| e.to_string())
}

enum ByteRange {
    Range { start: usize, end: usize },
    Unsatisfiable,
}

fn parse_byte_range(range_header: Option<&str>, total_bytes: usize) -> Option<ByteRange> {
    let raw = range_header?.trim();
    let spec_list = raw.strip_prefix("bytes=")?;
    let spec = spec_list.split(',').next()?.trim();
    if total_bytes == 0 {
        return Some(ByteRange::Unsatisfiable);
    }
    let (raw_start, raw_end) = spec.split_once('-')?;
    if raw_start.is_empty() && raw_end.is_empty() {
        return Some(ByteRange::Unsatisfiable);
    }
    if raw_start.is_empty() {
        let suffix_len = raw_end.parse::<usize>().ok()?;
        if suffix_len == 0 {
            return Some(ByteRange::Unsatisfiable);
        }
        let start = total_bytes.saturating_sub(suffix_len);
        return Some(ByteRange::Range {
            start,
            end: total_bytes - 1,
        });
    }
    let start = raw_start.parse::<usize>().ok()?;
    if start >= total_bytes {
        return Some(ByteRange::Unsatisfiable);
    }
    let end = if raw_end.is_empty() {
        total_bytes - 1
    } else {
        raw_end.parse::<usize>().ok()?.min(total_bytes - 1)
    };
    if end < start {
        return Some(ByteRange::Unsatisfiable);
    }
    Some(ByteRange::Range { start, end })
}

#[tauri::command]
pub async fn blob_get(
    state: State<'_, BlobState>,
    bucket: String,
    key: String,
) -> Result<Vec<u8>, String> {
    let blob_state = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let store = blob_state.read().map_err(|e| e.to_string())?;
        store.get(&bucket, &key).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Blob read task failed: {e}"))?
}

#[tauri::command]
pub fn blob_delete(
    state: State<'_, BlobState>,
    bucket: String,
    keys: Vec<String>,
) -> Result<BlobDeleteResult, String> {
    let store = state.read().map_err(|e| e.to_string())?;
    store.delete(&bucket, &keys).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn blob_exists(
    state: State<'_, BlobState>,
    bucket: String,
    key: String,
) -> Result<bool, String> {
    let store = state.read().map_err(|e| e.to_string())?;
    store.exists(&bucket, &key).map_err(|e| e.to_string())
}

pub(crate) fn sanitize_suggested_filename(raw: &str) -> String {
    let normalized = raw.replace('\\', "/");
    let base = normalized.rsplit('/').next().unwrap_or("");
    let cleaned: String = base
        .chars()
        .filter(|c| !c.is_control() && !matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*'))
        .collect();
    let trimmed = cleaned.trim().trim_start_matches('.');
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        "attachment".to_owned()
    } else {
        trimmed.to_owned()
    }
}

#[tauri::command]
pub fn blob_info(state: State<'_, BlobState>) -> Result<BlobInfo, String> {
    let store = state.read().map_err(|e| e.to_string())?;
    Ok(store.info())
}

#[tauri::command]
pub async fn blob_save_to_disk(
    app: AppHandle,
    state: State<'_, BlobState>,
    bucket: String,
    key: String,
    suggested_filename: String,
) -> Result<Option<String>, String> {
    let blob_state = state.inner().clone();
    let bytes = tauri::async_runtime::spawn_blocking(move || {
        let store = blob_state.read().map_err(|e| e.to_string())?;
        store.get(&bucket, &key).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Blob read task failed: {e}"))??;

    let safe_name = sanitize_suggested_filename(&suggested_filename);
    let (tx, rx) = mpsc::channel();
    app.dialog()
        .file()
        .set_file_name(&safe_name)
        .save_file(move |selected| {
            let _ = tx.send(selected);
        });

    let selected = tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|e| format!("Save file dialog task failed: {e}"))?
        .map_err(|_| "Save file dialog closed unexpectedly".to_owned())?;

    let Some(file_path) = selected else {
        return Ok(None);
    };
    let dest_path = file_path.into_path().map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        fs::write(&dest_path, &bytes).map_err(|e| format!("Failed to save file: {e}"))?;
        Ok(Some(dest_path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| format!("Blob save task failed: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn put_get_exists_delete_roundtrip_and_url_encoding() {
        let dir = TempDir::new().expect("temp dir");
        let store = BlobStore::open(dir.path()).expect("open store");
        let data = b"png-bytes".to_vec();

        let put = store
            .put("attachments", "docs/my image (1).png", &data, None)
            .expect("put blob");
        assert_eq!(put.bucket, "attachments");
        assert_eq!(put.key, "docs/my image (1).png");
        assert_eq!(put.size, data.len());
        assert_eq!(
            put.url,
            "logyx-blob://attachments/docs/my%20image%20%281%29.png"
        );

        assert!(store
            .exists("attachments", "docs/my image (1).png")
            .expect("exists"));
        assert_eq!(
            store
                .get("attachments", "docs/my image (1).png")
                .expect("get"),
            data
        );

        let res = store.handle_uri_request(&put.url);
        assert_eq!(res.status, 200);
        assert_eq!(res.content_type, "image/png");
        assert_eq!(res.body, data);

        let deleted = store
            .delete(
                "attachments",
                &[
                    "docs/my image (1).png".to_owned(),
                    "docs/missing.png".to_owned(),
                ],
            )
            .expect("delete");
        assert_eq!(deleted.deleted, 1);
        assert!(!store
            .exists("attachments", "docs/my image (1).png")
            .expect("exists after delete"));
    }

    #[test]
    fn supports_custom_content_type_sidecar_and_clears_on_overwrite() {
        let dir = TempDir::new().expect("temp dir");
        let store = BlobStore::open(dir.path()).expect("open store");

        store
            .put("assets", "file.bin", b"hello", Some("application/x-custom"))
            .expect("put with content type");
        let res = store.handle_uri_request("logyx-blob://assets/file.bin");
        assert_eq!(res.status, 200);
        assert_eq!(res.content_type, "application/x-custom");

        store
            .put("assets", "file.bin", b"world", None)
            .expect("overwrite without content type");
        let res2 = store.handle_uri_request("logyx-blob://assets/file.bin");
        assert_eq!(res2.status, 200);
        assert_eq!(res2.content_type, "application/octet-stream");
        assert_eq!(res2.body, b"world");
    }

    #[test]
    fn supports_windows_webview2_localhost_uri_and_404() {
        let dir = TempDir::new().expect("temp dir");
        let store = BlobStore::open(dir.path()).expect("open store");
        store
            .put("media", "folder/diagram.svg", b"<svg/>", None)
            .expect("put svg");

        let ok = store.handle_uri_request("http://logyx-blob.localhost/media/folder/diagram.svg?v=1#top");
        assert_eq!(ok.status, 200);
        assert_eq!(ok.content_type, "image/svg+xml");
        assert_eq!(ok.body, b"<svg/>");

        let missing = store.handle_uri_request("http://logyx-blob.localhost/media/nope.png");
        assert_eq!(missing.status, 404);
    }

    #[test]
    fn rejects_path_traversal_and_malformed_uris_with_400() {
        let dir = TempDir::new().expect("temp dir");
        let store = BlobStore::open(dir.path()).expect("open store");

        let bad_uris = [
            "logyx-blob://bucket/../secret.txt",
            "logyx-blob://bucket/%2e%2e/secret.txt",
            "logyx-blob://bucket/a%2fb.txt",
            "logyx-blob://bucket/a%5cb.txt",
            "logyx-blob://bucket/a//b.txt",
            "logyx-blob://bucket/a%00b.txt",
            "logyx-blob://bucket/",
            "logyx-blob://.meta/bucket/file.ctype",
            "http://logyx-blob.localhost/../secret.txt",
            "http://evil.localhost/bucket/file.txt",
        ];

        for uri in bad_uris {
            let res = store.handle_uri_request(uri);
            assert_eq!(res.status, 400, "expected 400 for URI {uri}");
        }

        assert!(store.put("bucket", "/leading.txt", b"x", None).is_err());
        assert!(store.put("bucket", "a\\b.txt", b"x", None).is_err());
        assert!(store.put("bucket", "a/../b.txt", b"x", None).is_err());
        assert!(store.put("../escape", "file.txt", b"x", None).is_err());
        assert!(store.put(".meta", "file.txt", b"x", None).is_err());
    }

    #[test]
    fn infers_mime_types_by_extension() {
        assert_eq!(infer_content_type("photo.JPG"), "image/jpeg");
        assert_eq!(infer_content_type("hero.avif"), "image/avif");
        assert_eq!(infer_content_type("bitmap.bmp"), "image/bmp");
        assert_eq!(infer_content_type("doc.pdf"), "application/pdf");
        assert_eq!(infer_content_type("notes.md"), "text/markdown; charset=utf-8");
        assert_eq!(infer_content_type("link.url"), "text/plain; charset=utf-8");
        assert_eq!(infer_content_type("data.json"), "application/json");
        assert_eq!(infer_content_type("clip.mov"), "video/quicktime");
        assert_eq!(infer_content_type("clip.m4v"), "video/x-m4v");
        assert_eq!(infer_content_type("clip.mkv"), "video/x-matroska");
        assert_eq!(infer_content_type("clip.avi"), "video/x-msvideo");
        assert_eq!(infer_content_type("clip.ogv"), "video/ogg");
        assert_eq!(infer_content_type("voice.m4a"), "audio/mp4");
        assert_eq!(infer_content_type("noext"), "application/octet-stream");
    }

    #[cfg(unix)]
    #[test]
    fn rejects_symlink_escaping_root_dir() {
        let dir = TempDir::new().expect("temp dir");
        let outside = TempDir::new().expect("outside dir");
        let secret_file = outside.path().join("secret.txt");
        fs::write(&secret_file, b"top-secret").expect("write secret");

        let store = BlobStore::open(dir.path()).expect("open store");
        let bucket_dir = dir.path().join("docs");
        fs::create_dir_all(&bucket_dir).expect("create bucket dir");
        std::os::unix::fs::symlink(&secret_file, bucket_dir.join("link.txt"))
            .expect("create symlink");

        let res = store.handle_uri_request("logyx-blob://docs/link.txt");
        assert_eq!(res.status, 400);
    }

    #[cfg(unix)]
    #[test]
    fn rejects_nested_dir_creation_through_escaping_symlink() {
        let dir = TempDir::new().expect("temp dir");
        let outside = TempDir::new().expect("outside dir");
        let store = BlobStore::open(dir.path()).expect("open store");
        std::os::unix::fs::symlink(outside.path(), dir.path().join("docs"))
            .expect("create symlink");

        let err = store
            .put("docs", "nested/deep/file.txt", b"x", None)
            .expect_err("must reject escaping parent symlink before create_dir_all");
        assert!(matches!(err, BlobError::InvalidPath(_)));
        assert!(!outside.path().join("nested").exists());
    }

    #[cfg(unix)]
    #[test]
    fn rejects_dangling_symlink_target() {
        let dir = TempDir::new().expect("temp dir");
        let outside = TempDir::new().expect("outside dir");
        let store = BlobStore::open(dir.path()).expect("open store");
        let bucket_dir = dir.path().join("docs");
        fs::create_dir_all(&bucket_dir).expect("create bucket dir");
        std::os::unix::fs::symlink(
            outside.path().join("missing.txt"),
            bucket_dir.join("dangle.txt"),
        )
        .expect("create dangling symlink");

        let err = store
            .put("docs", "dangle.txt", b"x", None)
            .expect_err("must reject dangling symlink target");
        assert!(matches!(err, BlobError::InvalidPath(_)));
    }

    #[test]
    fn swaps_live_blob_state_root_atomically() {
        let dir_a = TempDir::new().expect("dir a");
        let dir_b = TempDir::new().expect("dir b");

        let store_a = BlobStore::open(dir_a.path()).expect("open store a");
        store_a
            .put("media", "hello.txt", b"from-a", Some("text/plain"))
            .expect("put a");

        let state = BlobState::new(store_a);
        assert_eq!(
            state.handle_uri_request("logyx-blob://media/hello.txt").body,
            b"from-a"
        );

        let store_b = BlobStore::open(dir_b.path()).expect("open store b");
        store_b
            .put("media", "hello.txt", b"from-b", Some("text/plain"))
            .expect("put b");
        state.swap(store_b).expect("swap store");

        let info = state.read().expect("read state").info();
        assert_eq!(
            PathBuf::from(info.root_dir),
            fs::canonicalize(dir_b.path()).expect("canonical dir b")
        );
        let res = state.handle_uri_request("logyx-blob://media/hello.txt");
        assert_eq!(res.status, 200);
        assert_eq!(res.content_type, "text/plain");
        assert_eq!(res.body, b"from-b");
    }

    #[test]
    fn sanitizes_suggested_filenames_for_save_dialog() {
        assert_eq!(sanitize_suggested_filename("report.pdf"), "report.pdf");
        assert_eq!(
            sanitize_suggested_filename("../../dir/my:file*?.png"),
            "myfile.png"
        );
        assert_eq!(
            sanitize_suggested_filename("C:\\Users\\test\\shot.jpg"),
            "shot.jpg"
        );
        assert_eq!(sanitize_suggested_filename(".."), "attachment");
        assert_eq!(sanitize_suggested_filename(".hidden"), "hidden");
        assert_eq!(sanitize_suggested_filename("   \r\n "), "attachment");
    }

    #[test]
    fn supports_byte_range_responses_for_media_seeking() {
        let dir = TempDir::new().expect("temp dir");
        let store = BlobStore::open(dir.path()).expect("open store");
        store
            .put("media", "clip.mp4", b"0123456789", Some("video/mp4"))
            .expect("put clip");

        let full = store.handle_uri_request("logyx-blob://media/clip.mp4");
        assert_eq!(full.status, 200);
        assert!(full.accept_ranges);
        assert_eq!(full.content_range, None);
        assert_eq!(full.body, b"0123456789");

        let partial = store.handle_uri_request_with_range(
            "logyx-blob://media/clip.mp4",
            Some("bytes=2-5"),
        );
        assert_eq!(partial.status, 206);
        assert!(partial.accept_ranges);
        assert_eq!(partial.content_range.as_deref(), Some("bytes 2-5/10"));
        assert_eq!(partial.body, b"2345");

        let open_end = store.handle_uri_request_with_range(
            "logyx-blob://media/clip.mp4",
            Some("bytes=7-"),
        );
        assert_eq!(open_end.status, 206);
        assert_eq!(open_end.content_range.as_deref(), Some("bytes 7-9/10"));
        assert_eq!(open_end.body, b"789");

        let suffix = store.handle_uri_request_with_range(
            "logyx-blob://media/clip.mp4",
            Some("bytes=-3"),
        );
        assert_eq!(suffix.status, 206);
        assert_eq!(suffix.content_range.as_deref(), Some("bytes 7-9/10"));
        assert_eq!(suffix.body, b"789");

        let bad = store.handle_uri_request_with_range(
            "logyx-blob://media/clip.mp4",
            Some("bytes=20-25"),
        );
        assert_eq!(bad.status, 416);
        assert_eq!(bad.content_range.as_deref(), Some("bytes */10"));
        assert!(bad.body.is_empty());
    }
}
