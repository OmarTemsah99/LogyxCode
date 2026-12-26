use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use notify::event::{AccessKind, AccessMode};
use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use thiserror::Error;

use crate::blobs::BlobState;
use crate::storage_config::StorageConfigState;

pub const VAULT_FILE_CHANGED_EVENT: &str = "vault:file-changed";
const SELF_WRITE_SUPPRESSION_TTL: Duration = Duration::from_secs(3);
const MAX_SLUG_LEN: usize = 64;
const MAX_SEGMENT_LEN: usize = 96;

static VAULT_TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Error)]
pub enum VaultError {
    #[error("Vault directory is not configured")]
    NotConfigured,
    #[error("Invalid vault input: {0}")]
    InvalidInput(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Watcher error: {0}")]
    Watch(#[from] notify::Error),
    #[error("Vault mutex poisoned")]
    LockPoisoned,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub vault_dir: Option<String>,
    pub watching: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultWriteResult {
    pub relative_path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultDeleteResult {
    pub deleted: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultAssetResult {
    pub relative_path: String,
    pub bytes: usize,
    pub skipped: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultPruneResult {
    pub removed_notes: usize,
    pub removed_assets: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultNoteRecord {
    pub doc_id: Option<String>,
    pub project_id: Option<String>,
    pub folder_id: Option<String>,
    pub title: String,
    pub markdown: String,
    pub relative_path: String,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum VaultChangeKind {
    Upsert,
    Delete,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultFileChangedEvent {
    pub path: String,
    pub relative_path: String,
    pub kind: VaultChangeKind,
    pub doc_id: Option<String>,
    pub project_id: Option<String>,
    pub folder_id: Option<String>,
    pub title: Option<String>,
    pub markdown: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WriteNoteInput {
    pub doc_id: String,
    pub project_id: String,
    pub folder_id: Option<String>,
    pub title: String,
    pub markdown: String,
    pub updated_at: String,
    pub relative_dir: Option<String>,
    pub file_stem: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedNote {
    pub doc_id: Option<String>,
    pub project_id: Option<String>,
    pub folder_id: Option<String>,
    pub title: String,
    pub markdown: String,
    pub updated_at: Option<String>,
}

type EventSink = Arc<dyn Fn(VaultFileChangedEvent) + Send + Sync>;

struct VaultInner {
    vault_dir: Option<PathBuf>,
    watcher: Option<RecommendedWatcher>,
}

pub struct VaultManager {
    inner: Mutex<VaultInner>,
    suppressed: Arc<Mutex<HashMap<PathBuf, Instant>>>,
    path_to_doc_id: Arc<Mutex<HashMap<String, String>>>,
    event_sink: EventSink,
}

impl VaultManager {
    pub fn new(event_sink: EventSink) -> Self {
        Self {
            inner: Mutex::new(VaultInner {
                vault_dir: None,
                watcher: None,
            }),
            suppressed: Arc::new(Mutex::new(HashMap::new())),
            path_to_doc_id: Arc::new(Mutex::new(HashMap::new())),
            event_sink,
        }
    }

    pub fn for_app_handle(app_handle: AppHandle) -> Self {
        let sink: EventSink = Arc::new(move |event| {
            let _ = app_handle.emit(VAULT_FILE_CHANGED_EVENT, &event);
        });
        Self::new(sink)
    }

    pub fn configure(&self, vault_dir: Option<&str>) -> Result<VaultStatus, VaultError> {
        let mut inner = self.inner.lock().map_err(|_| VaultError::LockPoisoned)?;
        // Drop any previous watcher before switching directories.
        inner.watcher = None;
        if let Ok(mut index) = self.path_to_doc_id.lock() {
            index.clear();
        }

        let Some(raw_dir) = vault_dir else {
            inner.vault_dir = None;
            return Ok(VaultStatus {
                vault_dir: None,
                watching: false,
            });
        };

        let trimmed = raw_dir.trim();
        if trimmed.is_empty() || trimmed.contains('\0') {
            return Err(VaultError::InvalidInput(
                "vaultDir must be a valid non-empty directory path".to_owned(),
            ));
        }

        let dir_path = PathBuf::from(trimmed);
        fs::create_dir_all(&dir_path)?;
        let canonical_dir = fs::canonicalize(&dir_path)?;
        seed_path_index(&canonical_dir, &self.path_to_doc_id)?;

        let watcher = start_watcher(
            canonical_dir.clone(),
            Arc::clone(&self.suppressed),
            Arc::clone(&self.path_to_doc_id),
            Arc::clone(&self.event_sink),
        )?;

        inner.vault_dir = Some(canonical_dir.clone());
        inner.watcher = Some(watcher);

        Ok(VaultStatus {
            vault_dir: Some(canonical_dir.to_string_lossy().into_owned()),
            watching: true,
        })
    }

    pub fn status(&self) -> Result<VaultStatus, VaultError> {
        let inner = self.inner.lock().map_err(|_| VaultError::LockPoisoned)?;
        Ok(VaultStatus {
            vault_dir: inner
                .vault_dir
                .as_ref()
                .map(|p| p.to_string_lossy().into_owned()),
            watching: inner.watcher.is_some(),
        })
    }

    pub fn write_note(&self, input: &WriteNoteInput) -> Result<VaultWriteResult, VaultError> {
        validate_doc_id(&input.doc_id)?;
        let vault_dir = self.current_vault_dir()?;
        let (target, relative_path) = resolve_note_target(&vault_dir, input)?;
        let content = serialize_note(input);

        let existing_matches = find_doc_files(&vault_dir, &input.doc_id)?;
        if existing_matches.len() == 1
            && same_path(&existing_matches[0], &target)
            && fs::read(&target).ok().as_deref() == Some(content.as_bytes())
        {
            record_path_doc_id(&self.path_to_doc_id, &relative_path, &input.doc_id);
            return Ok(VaultWriteResult { relative_path });
        }

        self.suppress_path(&target);
        for old_path in &existing_matches {
            if !same_path(old_path, &target) {
                self.suppress_path(old_path);
            }
        }

        write_atomic_temp(&target, content.as_bytes())?;
        self.suppress_path(&target);
        record_path_doc_id(&self.path_to_doc_id, &relative_path, &input.doc_id);

        for old_path in existing_matches {
            if !same_path(&old_path, &target) {
                let old_rel = to_relative_slash_path(&vault_dir, &old_path);
                let _ = remove_if_exists(&old_path)?;
                remove_tracked_doc_id(&self.path_to_doc_id, &old_rel);
                if let Some(parent) = old_path.parent() {
                    prune_empty_parents(parent, &vault_dir);
                }
            }
        }

        Ok(VaultWriteResult { relative_path })
    }

    pub fn delete_note(&self, doc_id: &str) -> Result<VaultDeleteResult, VaultError> {
        validate_doc_id(doc_id)?;
        let vault_dir = self.current_vault_dir()?;
        let matches = find_doc_files(&vault_dir, doc_id)?;
        let mut deleted = false;

        for path in matches {
            let rel = to_relative_slash_path(&vault_dir, &path);
            self.suppress_path(&path);
            if remove_if_exists(&path)? {
                deleted = true;
            }
            remove_tracked_doc_id(&self.path_to_doc_id, &rel);
            if let Some(parent) = path.parent() {
                prune_empty_parents(parent, &vault_dir);
            }
        }

        Ok(VaultDeleteResult { deleted })
    }

    pub fn mirror_asset(
        &self,
        blob_state: &BlobState,
        bucket: &str,
        key: &str,
        relative_path: &str,
    ) -> Result<VaultAssetResult, VaultError> {
        let vault_dir = self.current_vault_dir()?;
        let (target, clean_rel) = validate_and_join_asset_path(&vault_dir, relative_path)?;
        let bytes = blob_state
            .read()
            .map_err(|_| VaultError::LockPoisoned)?
            .get(bucket, key)
            .map_err(|e| VaultError::InvalidInput(e.to_string()))?;

        if target.is_file() && fs::read(&target).ok().as_deref() == Some(bytes.as_slice()) {
            return Ok(VaultAssetResult {
                relative_path: clean_rel,
                bytes: bytes.len(),
                skipped: true,
            });
        }

        self.suppress_path(&target);
        write_atomic_temp(&target, &bytes)?;
        self.suppress_path(&target);

        Ok(VaultAssetResult {
            relative_path: clean_rel,
            bytes: bytes.len(),
            skipped: false,
        })
    }

    pub fn delete_asset(&self, relative_path: &str) -> Result<VaultDeleteResult, VaultError> {
        let vault_dir = self.current_vault_dir()?;
        let (target, _) = validate_and_join_asset_path(&vault_dir, relative_path)?;
        self.suppress_path(&target);
        let deleted = remove_if_exists(&target)?;
        if let Some(parent) = target.parent() {
            prune_empty_parents(parent, &vault_dir);
        }
        Ok(VaultDeleteResult { deleted })
    }

    pub fn prune_stale(&self, keep_relative_paths: &[String]) -> Result<VaultPruneResult, VaultError> {
        let vault_dir = self.current_vault_dir()?;
        let keep_set: HashSet<String> = keep_relative_paths
            .iter()
            .map(|p| normalize_rel_key(p))
            .collect();

        let mut all_files = Vec::new();
        collect_visible_files(&vault_dir, &mut all_files)?;

        let mut removed_notes = 0usize;
        let mut removed_assets = 0usize;

        for path in all_files {
            let rel = to_relative_slash_path(&vault_dir, &path);
            if keep_set.contains(&normalize_rel_key(&rel)) {
                continue;
            }
            let is_md = path
                .extension()
                .and_then(|s| s.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("md"));
            if is_md {
                let is_managed = extract_doc_id_from_path(&path).is_some()
                    || fs::read_to_string(&path)
                        .ok()
                        .and_then(|raw| parse_note_markdown(&raw, &path).doc_id)
                        .is_some();
                if is_managed {
                    self.suppress_path(&path);
                    if remove_if_exists(&path)? {
                        removed_notes += 1;
                    }
                    remove_tracked_doc_id(&self.path_to_doc_id, &rel);
                    if let Some(parent) = path.parent() {
                        prune_empty_parents(parent, &vault_dir);
                    }
                }
                continue;
            }

            let in_assets_dir = rel.split('/').any(|seg| seg == "assets");
            if in_assets_dir {
                self.suppress_path(&path);
                if remove_if_exists(&path)? {
                    removed_assets += 1;
                }
                if let Some(parent) = path.parent() {
                    prune_empty_parents(parent, &vault_dir);
                }
            }
        }

        Ok(VaultPruneResult {
            removed_notes,
            removed_assets,
        })
    }

    pub fn scan_notes(&self) -> Result<Vec<VaultNoteRecord>, VaultError> {
        let vault_dir = self.current_vault_dir()?;
        let mut files = Vec::new();
        collect_markdown_files(&vault_dir, &mut files)?;

        let mut records = Vec::with_capacity(files.len());
        for path in files {
            let raw = match fs::read_to_string(&path) {
                Ok(text) => text,
                Err(err) if err.kind() == std::io::ErrorKind::NotFound => continue,
                Err(err) => return Err(VaultError::Io(err)),
            };
            let parsed = parse_note_markdown(&raw, &path);
            let relative_path = to_relative_slash_path(&vault_dir, &path);
            if let Some(doc_id) = &parsed.doc_id {
                record_path_doc_id(&self.path_to_doc_id, &relative_path, doc_id);
            }
            records.push(VaultNoteRecord {
                doc_id: parsed.doc_id,
                project_id: parsed.project_id,
                folder_id: parsed.folder_id,
                title: parsed.title,
                markdown: parsed.markdown,
                relative_path,
                updated_at: parsed.updated_at,
            });
        }

        records.sort_by(|a, b| a.relative_path.cmp(&b.relative_path));
        Ok(records)
    }

    fn current_vault_dir(&self) -> Result<PathBuf, VaultError> {
        let inner = self.inner.lock().map_err(|_| VaultError::LockPoisoned)?;
        inner.vault_dir.clone().ok_or(VaultError::NotConfigured)
    }

    fn suppress_path(&self, path: &Path) {
        let Ok(mut map) = self.suppressed.lock() else {
            return;
        };
        let deadline = Instant::now() + SELF_WRITE_SUPPRESSION_TTL;
        map.retain(|_, exp| *exp > Instant::now());
        map.insert(normalize_for_match(path), deadline);
    }
}

fn seed_path_index(
    vault_dir: &Path,
    path_to_doc_id: &Mutex<HashMap<String, String>>,
) -> Result<(), VaultError> {
    let mut files = Vec::new();
    collect_markdown_files(vault_dir, &mut files)?;
    for path in files {
        let Ok(raw) = fs::read_to_string(&path) else {
            continue;
        };
        let parsed = parse_note_markdown(&raw, &path);
        if let Some(doc_id) = parsed.doc_id {
            let rel = to_relative_slash_path(vault_dir, &path);
            record_path_doc_id(path_to_doc_id, &rel, &doc_id);
        }
    }
    Ok(())
}

fn normalize_rel_key(relative_path: &str) -> String {
    relative_path
        .replace('\\', "/")
        .trim_matches('/')
        .to_lowercase()
}

fn record_path_doc_id(
    path_to_doc_id: &Mutex<HashMap<String, String>>,
    relative_path: &str,
    doc_id: &str,
) {
    if let Ok(mut map) = path_to_doc_id.lock() {
        map.insert(normalize_rel_key(relative_path), doc_id.to_owned());
    }
}

fn remove_tracked_doc_id(
    path_to_doc_id: &Mutex<HashMap<String, String>>,
    relative_path: &str,
) -> Option<String> {
    path_to_doc_id
        .lock()
        .ok()
        .and_then(|mut map| map.remove(&normalize_rel_key(relative_path)))
}

fn start_watcher(
    vault_dir: PathBuf,
    suppressed: Arc<Mutex<HashMap<PathBuf, Instant>>>,
    path_to_doc_id: Arc<Mutex<HashMap<String, String>>>,
    event_sink: EventSink,
) -> Result<RecommendedWatcher, notify::Error> {
    let watched_root = vault_dir.clone();
    let mut watcher = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
        let Ok(event) = res else {
            return;
        };
        if !matches!(
            event.kind,
            EventKind::Create(_)
                | EventKind::Modify(_)
                | EventKind::Remove(_)
                | EventKind::Access(AccessKind::Close(AccessMode::Write))
        ) {
            return;
        }
        let is_dir_event = matches!(event.kind, EventKind::Create(_) | EventKind::Modify(_));
        for path in event.paths {
            if is_dir_event && is_visible_directory(&watched_root, &path) {
                let mut nested = Vec::new();
                if collect_markdown_files(&path, &mut nested).is_ok() {
                    for md_path in nested {
                        handle_watched_path(
                            &watched_root,
                            &md_path,
                            &suppressed,
                            &path_to_doc_id,
                            &event_sink,
                        );
                    }
                }
                continue;
            }
            handle_watched_path(&watched_root, &path, &suppressed, &path_to_doc_id, &event_sink);
        }
    })?;

    let _ = watcher.configure(Config::default().with_poll_interval(Duration::from_millis(100)));
    watcher.watch(&vault_dir, RecursiveMode::Recursive)?;
    Ok(watcher)
}

fn handle_watched_path(
    vault_dir: &Path,
    path: &Path,
    suppressed: &Mutex<HashMap<PathBuf, Instant>>,
    path_to_doc_id: &Mutex<HashMap<String, String>>,
    event_sink: &EventSink,
) {
    if !is_visible_markdown_file(vault_dir, path) {
        return;
    }
    if is_path_suppressed(suppressed, path) {
        return;
    }

    let relative_path = to_relative_slash_path(vault_dir, path);
    if path.is_file() {
        let Ok(raw) = fs::read_to_string(path) else {
            return;
        };
        let parsed = parse_note_markdown(&raw, path);
        if let Some(doc_id) = &parsed.doc_id {
            record_path_doc_id(path_to_doc_id, &relative_path, doc_id);
        }
        event_sink(VaultFileChangedEvent {
            path: path.to_string_lossy().into_owned(),
            relative_path,
            kind: VaultChangeKind::Upsert,
            doc_id: parsed.doc_id,
            project_id: parsed.project_id,
            folder_id: parsed.folder_id,
            title: Some(parsed.title),
            markdown: Some(parsed.markdown),
        });
        return;
    }

    if !path.exists() {
        let doc_id = extract_doc_id_from_path(path)
            .or_else(|| remove_tracked_doc_id(path_to_doc_id, &relative_path));
        event_sink(VaultFileChangedEvent {
            path: path.to_string_lossy().into_owned(),
            relative_path,
            kind: VaultChangeKind::Delete,
            doc_id,
            project_id: None,
            folder_id: None,
            title: None,
            markdown: None,
        });
    }
}

fn is_visible_directory(vault_dir: &Path, path: &Path) -> bool {
    if !path.is_dir() {
        return false;
    }
    let rel = path.strip_prefix(vault_dir).unwrap_or(path);
    !rel.components().any(|comp| {
        comp.as_os_str()
            .to_str()
            .is_some_and(|name| name.starts_with('.'))
    })
}

fn is_visible_markdown_file(vault_dir: &Path, path: &Path) -> bool {
    let ext_ok = path
        .extension()
        .and_then(|s| s.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md"));
    if !ext_ok {
        return false;
    }
    let rel = path.strip_prefix(vault_dir).unwrap_or(path);
    !rel.components().any(|comp| {
        comp.as_os_str()
            .to_str()
            .is_some_and(|name| name.starts_with('.'))
    })
}

fn is_path_suppressed(suppressed: &Mutex<HashMap<PathBuf, Instant>>, path: &Path) -> bool {
    let Ok(mut map) = suppressed.lock() else {
        return false;
    };
    let now = Instant::now();
    map.retain(|_, exp| *exp > now);
    let key = normalize_for_match(path);
    map.get(&key).is_some_and(|exp| *exp > now)
}

fn normalize_for_match(path: &Path) -> PathBuf {
    fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

fn same_path(a: &Path, b: &Path) -> bool {
    normalize_for_match(a) == normalize_for_match(b)
}

pub fn validate_doc_id(doc_id: &str) -> Result<(), VaultError> {
    if doc_id.trim().is_empty()
        || doc_id.contains("..")
        || doc_id
            .chars()
            .any(|c| c == '/' || c == '\\' || c == '\0' || c.is_control())
    {
        return Err(VaultError::InvalidInput(
            "docId contains invalid path characters".to_owned(),
        ));
    }
    Ok(())
}

pub fn slugify_title(title: &str) -> String {
    let mut slug = String::new();
    let mut last_dash = false;
    for ch in title.chars() {
        if ch.is_ascii_alphanumeric() {
            slug.push(ch.to_ascii_lowercase());
            last_dash = false;
        } else if !slug.is_empty() && !last_dash {
            slug.push('-');
            last_dash = true;
        }
    }
    let trimmed = slug.trim_matches('-');
    let capped = if trimmed.len() > MAX_SLUG_LEN {
        trimmed[..MAX_SLUG_LEN].trim_end_matches('-')
    } else {
        trimmed
    };
    if capped.is_empty() {
        "untitled".to_owned()
    } else {
        capped.to_owned()
    }
}

pub fn note_filename(title: &str, doc_id: &str) -> String {
    format!("{}--{doc_id}.md", slugify_title(title))
}

pub fn extract_doc_id_from_path(path: &Path) -> Option<String> {
    let stem = path.file_stem()?.to_str()?;
    let (_, doc_id) = stem.rsplit_once("--")?;
    if doc_id.is_empty() {
        None
    } else {
        Some(doc_id.to_owned())
    }
}

pub fn serialize_note(input: &WriteNoteInput) -> String {
    let doc_id = yaml_string(&input.doc_id);
    let project_id = yaml_string(&input.project_id);
    let folder_id = match &input.folder_id {
        Some(fid) => yaml_string(fid),
        None => "null".to_owned(),
    };
    let title = yaml_string(&input.title);
    let updated_at = yaml_string(&input.updated_at);
    format!(
        "---\ndocId: {doc_id}\nprojectId: {project_id}\nfolderId: {folder_id}\ntitle: {title}\nupdatedAt: {updated_at}\n---\n{}",
        input.markdown
    )
}

fn yaml_string(value: &str) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "\"\"".to_owned())
}

pub fn parse_note_markdown(raw: &str, path: &Path) -> ParsedNote {
    let normalized = raw.replace("\r\n", "\n");
    if let Some((frontmatter, body)) = split_frontmatter(&normalized) {
        let mut fields = HashMap::new();
        for line in frontmatter.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') {
                continue;
            }
            if let Some((k, v)) = trimmed.split_once(':') {
                fields.insert(k.trim().to_owned(), parse_yaml_scalar(v.trim()));
            }
        }
        let doc_id = fields
            .remove("docId")
            .flatten()
            .or_else(|| extract_doc_id_from_path(path));
        let project_id = fields.remove("projectId").flatten();
        let folder_id = fields.remove("folderId").flatten();
        let title = fields
            .remove("title")
            .flatten()
            .unwrap_or_else(|| derive_fallback_title(body, path));
        let updated_at = fields.remove("updatedAt").flatten();

        return ParsedNote {
            doc_id,
            project_id,
            folder_id,
            title,
            markdown: body.to_owned(),
            updated_at,
        };
    }

    ParsedNote {
        doc_id: extract_doc_id_from_path(path),
        project_id: None,
        folder_id: None,
        title: derive_fallback_title(&normalized, path),
        markdown: normalized,
        updated_at: None,
    }
}

fn split_frontmatter(input: &str) -> Option<(&str, &str)> {
    let rest = input.strip_prefix("---\n")?;
    if let Some(after_empty) = rest.strip_prefix("---\n") {
        return Some(("", after_empty));
    }
    let idx = rest.find("\n---")?;
    let fm = &rest[..idx];
    let after_marker = &rest[idx + 4..];
    if after_marker.is_empty() {
        return Some((fm, ""));
    }
    let body = after_marker.strip_prefix('\n')?;
    Some((fm, body))
}

fn parse_yaml_scalar(raw: &str) -> Option<String> {
    if raw.is_empty() || raw == "null" || raw == "~" {
        return None;
    }
    if raw.starts_with('"') && raw.ends_with('"') && raw.len() >= 2 {
        if let Ok(decoded) = serde_json::from_str::<String>(raw) {
            return Some(decoded);
        }
    }
    if raw.starts_with('\'') && raw.ends_with('\'') && raw.len() >= 2 {
        return Some(raw[1..raw.len() - 1].replace("''", "'"));
    }
    Some(raw.to_owned())
}

fn derive_fallback_title(body: &str, path: &Path) -> String {
    for line in body.lines() {
        if let Some(heading) = line.strip_prefix("# ") {
            let trimmed = heading.trim();
            if !trimmed.is_empty() {
                return trimmed.to_owned();
            }
        }
    }
    path.file_stem()
        .and_then(|s| s.to_str())
        .map(|stem| stem.rsplit_once("--").map_or(stem, |(slug, _)| slug))
        .filter(|s| !s.is_empty())
        .unwrap_or("Untitled")
        .to_owned()
}

pub fn sanitize_path_segment(raw: &str) -> String {
    let mut cleaned = String::new();
    let mut last_space = false;
    for ch in raw.chars() {
        if matches!(
            ch,
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0'
        ) || ch.is_control()
        {
            if !cleaned.is_empty() && !last_space {
                cleaned.push(' ');
                last_space = true;
            }
            continue;
        }
        if ch.is_whitespace() {
            if !cleaned.is_empty() && !last_space {
                cleaned.push(' ');
                last_space = true;
            }
            continue;
        }
        cleaned.push(ch);
        last_space = false;
    }

    let trimmed = cleaned.trim_matches(|c: char| c == '.' || c.is_whitespace());
    if trimmed.is_empty()
        || trimmed == "."
        || trimmed == ".."
        || raw.trim().eq_ignore_ascii_case(".logyx")
    {
        return "Untitled".to_owned();
    }

    let capped: String = trimmed.chars().take(MAX_SEGMENT_LEN).collect();
    let capped = capped
        .trim_end_matches(|c: char| c == '.' || c.is_whitespace())
        .to_owned();
    if capped.is_empty() {
        return "Untitled".to_owned();
    }

    let stem_upper = capped
        .split('.')
        .next()
        .unwrap_or(&capped)
        .to_ascii_uppercase();
    let is_windows_reserved = matches!(
        stem_upper.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    );
    if is_windows_reserved {
        format!("{capped}_")
    } else {
        capped
    }
}

fn validate_and_join_relative_dir(vault_dir: &Path, relative_dir: &str) -> Result<PathBuf, VaultError> {
    let mut current = vault_dir.to_path_buf();
    for raw_seg in relative_dir.split(['/', '\\']) {
        let trimmed = raw_seg.trim();
        if trimmed.is_empty() {
            continue;
        }
        if trimmed == "." || trimmed == ".." || trimmed.starts_with('.') {
            return Err(VaultError::InvalidInput(
                "relativeDir cannot contain '.', '..', or hidden dot-prefixed segments".to_owned(),
            ));
        }
        current.push(sanitize_path_segment(trimmed));
    }
    if !current.starts_with(vault_dir) {
        return Err(VaultError::InvalidInput(
            "relativeDir escapes vault root".to_owned(),
        ));
    }
    Ok(current)
}

fn validate_and_join_asset_path(
    vault_dir: &Path,
    relative_path: &str,
) -> Result<(PathBuf, String), VaultError> {
    let raw_parts: Vec<&str> = relative_path
        .split(['/', '\\'])
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect();
    if raw_parts.len() < 2 {
        return Err(VaultError::InvalidInput(
            "asset relativePath must include at least a directory and filename".to_owned(),
        ));
    }

    let mut clean_parts = Vec::with_capacity(raw_parts.len());
    let mut target = vault_dir.to_path_buf();
    for (idx, part) in raw_parts.iter().enumerate() {
        if *part == "." || *part == ".." || part.starts_with('.') {
            return Err(VaultError::InvalidInput(
                "asset relativePath cannot contain '.', '..', or hidden dot-prefixed segments"
                    .to_owned(),
            ));
        }
        let clean = if idx == raw_parts.len() - 1 {
            sanitize_filename_keep_ext(part)
        } else {
            sanitize_path_segment(part)
        };
        target.push(&clean);
        clean_parts.push(clean);
    }

    if !target.starts_with(vault_dir) {
        return Err(VaultError::InvalidInput(
            "asset relativePath escapes vault root".to_owned(),
        ));
    }
    Ok((target, clean_parts.join("/")))
}

fn sanitize_filename_keep_ext(raw: &str) -> String {
    if let Some((stem, ext)) = raw.rsplit_once('.') {
        let clean_ext: String = ext
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .take(16)
            .collect();
        if !stem.is_empty() && !clean_ext.is_empty() {
            return format!("{}.{}", sanitize_path_segment(stem), clean_ext);
        }
    }
    sanitize_path_segment(raw)
}

fn short_doc_suffix(doc_id: &str) -> String {
    let alnum: String = doc_id.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    if alnum.len() > 6 {
        alnum[alnum.len() - 6..].to_owned()
    } else if !alnum.is_empty() {
        alnum
    } else {
        "note".to_owned()
    }
}

fn resolve_note_target(
    vault_dir: &Path,
    input: &WriteNoteInput,
) -> Result<(PathBuf, String), VaultError> {
    if input.relative_dir.is_none() && input.file_stem.is_none() {
        let filename = note_filename(&input.title, &input.doc_id);
        let target = vault_dir.join(&filename);
        let rel = to_relative_slash_path(vault_dir, &target);
        return Ok((target, rel));
    }

    let dir = match input.relative_dir.as_deref() {
        Some(rel) if !rel.trim().is_empty() => validate_and_join_relative_dir(vault_dir, rel)?,
        _ => vault_dir.to_path_buf(),
    };
    let stem = sanitize_path_segment(input.file_stem.as_deref().unwrap_or(&input.title));
    let mut candidate = dir.join(format!("{stem}.md"));

    if candidate.is_file() {
        let existing_owner = fs::read_to_string(&candidate)
            .ok()
            .and_then(|raw| parse_note_markdown(&raw, &candidate).doc_id);
        if existing_owner
            .as_deref()
            .is_some_and(|other| other != input.doc_id)
        {
            candidate = dir.join(format!("{stem} ({}).md", short_doc_suffix(&input.doc_id)));
        }
    }

    let rel = to_relative_slash_path(vault_dir, &candidate);
    Ok((candidate, rel))
}

fn prune_empty_parents(mut dir: &Path, stop_at: &Path) {
    while dir != stop_at && dir.starts_with(stop_at) {
        if dir
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|name| name.starts_with('.'))
        {
            break;
        }
        let Ok(mut entries) = fs::read_dir(dir) else {
            break;
        };
        if entries.next().is_some() {
            break;
        }
        if fs::remove_dir(dir).is_err() {
            break;
        }
        let Some(parent) = dir.parent() else {
            break;
        };
        dir = parent;
    }
}

fn find_doc_files(vault_dir: &Path, doc_id: &str) -> Result<Vec<PathBuf>, VaultError> {
    let suffix = format!("--{doc_id}.md");
    let mut all_md = Vec::new();
    collect_markdown_files(vault_dir, &mut all_md)?;
    let mut matches = Vec::new();
    for path in all_md {
        let by_suffix = path
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|name| name.ends_with(&suffix));
        if by_suffix {
            matches.push(path);
            continue;
        }
        let by_frontmatter = fs::read_to_string(&path)
            .ok()
            .and_then(|raw| parse_note_markdown(&raw, &path).doc_id)
            .is_some_and(|id| id == doc_id);
        if by_frontmatter {
            matches.push(path);
        }
    }
    Ok(matches)
}

fn collect_visible_files(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), VaultError> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let name = entry.file_name();
        if name.to_str().is_some_and(|s| s.starts_with('.')) {
            continue;
        }
        let file_type = entry.file_type()?;
        if file_type.is_dir() {
            collect_visible_files(&path, out)?;
        } else if file_type.is_file() {
            out.push(path);
        }
    }
    Ok(())
}

fn collect_markdown_files(dir: &Path, out: &mut Vec<PathBuf>) -> Result<(), VaultError> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let name = entry.file_name();
        if name.to_str().is_some_and(|s| s.starts_with('.')) {
            continue;
        }
        let file_type = entry.file_type()?;
        if file_type.is_dir() {
            collect_markdown_files(&path, out)?;
        } else if file_type.is_file()
            && path
                .extension()
                .and_then(|s| s.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("md"))
        {
            out.push(path);
        }
    }
    Ok(())
}

fn to_relative_slash_path(root: &Path, path: &Path) -> String {
    let rel = path.strip_prefix(root).unwrap_or(path);
    rel.components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("/")
}

fn write_atomic_temp(target: &Path, bytes: &[u8]) -> Result<(), VaultError> {
    let parent = target
        .parent()
        .ok_or_else(|| VaultError::InvalidInput("note target has no parent dir".to_owned()))?;
    fs::create_dir_all(parent)?;
    let seq = VAULT_TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp_path = parent.join(format!(".logyx-vault-tmp-{}-{seq}", std::process::id()));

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
        return Err(VaultError::Io(err));
    }
    Ok(())
}

fn remove_if_exists(path: &Path) -> Result<bool, VaultError> {
    match fs::remove_file(path) {
        Ok(()) => Ok(true),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(err) => Err(VaultError::Io(err)),
    }
}

#[tauri::command]
pub fn vault_configure(
    state: State<'_, VaultManager>,
    config_state: State<'_, StorageConfigState>,
    vault_dir: Option<String>,
) -> Result<VaultStatus, String> {
    let status = state
        .configure(vault_dir.as_deref())
        .map_err(|e| e.to_string())?;
    config_state
        .set_vault_dir(status.vault_dir.as_deref())
        .map_err(|e| e.to_string())?;
    Ok(status)
}

#[tauri::command]
pub fn vault_status(state: State<'_, VaultManager>) -> Result<VaultStatus, String> {
    state.status().map_err(|e| e.to_string())
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn vault_write_note(
    state: State<'_, VaultManager>,
    doc_id: String,
    project_id: String,
    folder_id: Option<String>,
    title: String,
    markdown: String,
    updated_at: String,
    relative_dir: Option<String>,
    file_stem: Option<String>,
) -> Result<VaultWriteResult, String> {
    state
        .write_note(&WriteNoteInput {
            doc_id,
            project_id,
            folder_id,
            title,
            markdown,
            updated_at,
            relative_dir,
            file_stem,
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn vault_delete_note(
    state: State<'_, VaultManager>,
    doc_id: String,
) -> Result<VaultDeleteResult, String> {
    state.delete_note(&doc_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn vault_mirror_asset(
    state: State<'_, VaultManager>,
    blob_state: State<'_, BlobState>,
    bucket: String,
    key: String,
    relative_path: String,
) -> Result<VaultAssetResult, String> {
    state
        .mirror_asset(&blob_state, &bucket, &key, &relative_path)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn vault_delete_asset(
    state: State<'_, VaultManager>,
    relative_path: String,
) -> Result<VaultDeleteResult, String> {
    state.delete_asset(&relative_path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn vault_prune_stale(
    state: State<'_, VaultManager>,
    keep_relative_paths: Vec<String>,
) -> Result<VaultPruneResult, String> {
    state
        .prune_stale(&keep_relative_paths)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn vault_scan_notes(state: State<'_, VaultManager>) -> Result<Vec<VaultNoteRecord>, String> {
    state.scan_notes().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc;
    use std::thread;
    use tempfile::TempDir;

    #[test]
    fn frontmatter_roundtrip_preserves_special_chars_and_null_folder() {
        let input = WriteNoteInput {
            doc_id: "doc_abc123".to_owned(),
            project_id: "proj_1".to_owned(),
            folder_id: None,
            title: "Design: \"Hexagonal\" v2 #draft".to_owned(),
            markdown: "# Heading\n\nBody with --- divider\nand unicode 🚀\n".to_owned(),
            updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
            relative_dir: None,
            file_stem: None,
        };

        let serialized = serialize_note(&input);
        let parsed = parse_note_markdown(&serialized, Path::new("design--doc_abc123.md"));
        assert_eq!(parsed.doc_id.as_deref(), Some("doc_abc123"));
        assert_eq!(parsed.project_id.as_deref(), Some("proj_1"));
        assert_eq!(parsed.folder_id, None);
        assert_eq!(parsed.title, input.title);
        assert_eq!(parsed.markdown, input.markdown);
        assert_eq!(parsed.updated_at.as_deref(), Some("2026-12-25T12:00:00.000Z"));
    }

    #[test]
    fn write_rename_cleanup_scan_and_delete_notes() {
        let dir = TempDir::new().expect("temp dir");
        let events: EventSink = Arc::new(|_| {});
        let manager = VaultManager::new(events);

        let status = manager
            .configure(Some(&dir.path().to_string_lossy()))
            .expect("configure vault");
        assert!(status.watching);
        assert!(status.vault_dir.is_some());

        let first = manager
            .write_note(&WriteNoteInput {
                doc_id: "doc_42".to_owned(),
                project_id: "proj_9".to_owned(),
                folder_id: Some("folder_1".to_owned()),
                title: "Initial Title!".to_owned(),
                markdown: "First body".to_owned(),
                updated_at: "2026-12-25T10:00:00.000Z".to_owned(),
                relative_dir: None,
                file_stem: None,
            })
            .expect("write initial note");
        assert_eq!(first.relative_path, "initial-title--doc_42.md");

        let renamed = manager
            .write_note(&WriteNoteInput {
                doc_id: "doc_42".to_owned(),
                project_id: "proj_9".to_owned(),
                folder_id: Some("folder_2".to_owned()),
                title: "Renamed Note".to_owned(),
                markdown: "Updated body".to_owned(),
                updated_at: "2026-12-25T11:00:00.000Z".to_owned(),
                relative_dir: None,
                file_stem: None,
            })
            .expect("write renamed note");
        assert_eq!(renamed.relative_path, "renamed-note--doc_42.md");
        assert!(!dir.path().join("initial-title--doc_42.md").exists());
        assert!(dir.path().join("renamed-note--doc_42.md").exists());

        let scanned = manager.scan_notes().expect("scan notes");
        assert_eq!(scanned.len(), 1);
        assert_eq!(scanned[0].doc_id.as_deref(), Some("doc_42"));
        assert_eq!(scanned[0].folder_id.as_deref(), Some("folder_2"));
        assert_eq!(scanned[0].title, "Renamed Note");
        assert_eq!(scanned[0].markdown, "Updated body");

        let deleted = manager.delete_note("doc_42").expect("delete note");
        assert!(deleted.deleted);
        assert!(manager.scan_notes().expect("scan empty").is_empty());

        let stopped = manager.configure(None).expect("unconfigure vault");
        assert!(!stopped.watching);
        assert_eq!(stopped.vault_dir, None);
    }

    #[test]
    fn watcher_suppresses_self_writes_and_emits_external_upsert_and_delete() {
        let dir = TempDir::new().expect("temp dir");
        let (tx, rx) = mpsc::channel::<VaultFileChangedEvent>();
        let tx = Arc::new(Mutex::new(tx));
        let sink: EventSink = Arc::new(move |event| {
            if let Ok(sender) = tx.lock() {
                let _ = sender.send(event);
            }
        });

        let manager = VaultManager::new(sink);
        manager
            .configure(Some(&dir.path().to_string_lossy()))
            .expect("configure watcher");

        // Give OS watcher (FSEvents on macOS) a brief window to initialize.
        thread::sleep(Duration::from_millis(250));

        // Self-write must be suppressed.
        manager
            .write_note(&WriteNoteInput {
                doc_id: "self_1".to_owned(),
                project_id: "proj_1".to_owned(),
                folder_id: None,
                title: "Self Written".to_owned(),
                markdown: "Ignore me".to_owned(),
                updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
                relative_dir: None,
                file_stem: None,
            })
            .expect("self write");

        assert!(
            rx.recv_timeout(Duration::from_millis(500)).is_err(),
            "self-write should not emit vault:file-changed"
        );

        // External file create/update should emit upsert.
        let external_path = dir.path().join("external-note--ext_99.md");
        let external_content = serialize_note(&WriteNoteInput {
            doc_id: "ext_99".to_owned(),
            project_id: "proj_ext".to_owned(),
            folder_id: None,
            title: "External Note".to_owned(),
            markdown: "Edited outside app".to_owned(),
            updated_at: "2026-12-25T12:05:00.000Z".to_owned(),
            relative_dir: None,
            file_stem: None,
        });
        fs::write(&external_path, external_content).expect("write external file");

        let upsert = wait_for_event(&rx, |ev| {
            ev.kind == VaultChangeKind::Upsert && ev.doc_id.as_deref() == Some("ext_99")
        });
        assert_eq!(upsert.relative_path, "external-note--ext_99.md");
        assert_eq!(upsert.title.as_deref(), Some("External Note"));
        assert_eq!(upsert.markdown.as_deref(), Some("Edited outside app"));

        // External delete should emit delete.
        fs::remove_file(&external_path).expect("delete external file");
        let deleted = wait_for_event(&rx, |ev| {
            ev.kind == VaultChangeKind::Delete && ev.doc_id.as_deref() == Some("ext_99")
        });
        assert_eq!(deleted.relative_path, "external-note--ext_99.md");
    }

    #[test]
    fn writes_hierarchical_obsidian_notes_handles_collisions_and_prunes_empty_dirs() {
        let dir = TempDir::new().expect("temp dir");
        let manager = VaultManager::new(Arc::new(|_| {}));
        manager
            .configure(Some(&dir.path().to_string_lossy()))
            .expect("configure vault");

        let note_a = manager
            .write_note(&WriteNoteInput {
                doc_id: "doc_aaa111".to_owned(),
                project_id: "p1".to_owned(),
                folder_id: Some("f1".to_owned()),
                title: "README".to_owned(),
                markdown: "First".to_owned(),
                updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
                relative_dir: Some("LogyxCode/Docs".to_owned()),
                file_stem: Some("README".to_owned()),
            })
            .expect("write note A");
        assert_eq!(note_a.relative_path, "LogyxCode/Docs/README.md");

        let note_b = manager
            .write_note(&WriteNoteInput {
                doc_id: "doc_bbb222".to_owned(),
                project_id: "p1".to_owned(),
                folder_id: Some("f1".to_owned()),
                title: "README".to_owned(),
                markdown: "Second".to_owned(),
                updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
                relative_dir: Some("LogyxCode/Docs".to_owned()),
                file_stem: Some("README".to_owned()),
            })
            .expect("write colliding note B");
        assert_eq!(
            note_b.relative_path,
            "LogyxCode/Docs/README (bbb222).md"
        );

        // Moving note A removes its old file and updates path cleanly.
        let moved_a = manager
            .write_note(&WriteNoteInput {
                doc_id: "doc_aaa111".to_owned(),
                project_id: "p1".to_owned(),
                folder_id: None,
                title: "Guide".to_owned(),
                markdown: "Moved".to_owned(),
                updated_at: "2026-12-25T12:05:00.000Z".to_owned(),
                relative_dir: Some("LogyxCode".to_owned()),
                file_stem: Some("Guide".to_owned()),
            })
            .expect("move note A");
        assert_eq!(moved_a.relative_path, "LogyxCode/Guide.md");
        assert!(!dir.path().join("LogyxCode/Docs/README.md").exists());

        // Deleting note B also prunes the now-empty Docs directory.
        assert!(manager.delete_note("doc_bbb222").expect("delete B").deleted);
        assert!(!dir.path().join("LogyxCode/Docs").exists());
        assert!(dir.path().join("LogyxCode/Guide.md").exists());
    }

    #[test]
    fn watcher_tracks_clean_filename_delete_via_path_to_doc_id() {
        let dir = TempDir::new().expect("temp dir");
        let (tx, rx) = mpsc::channel::<VaultFileChangedEvent>();
        let tx = Arc::new(Mutex::new(tx));
        let sink: EventSink = Arc::new(move |event| {
            if let Ok(sender) = tx.lock() {
                let _ = sender.send(event);
            }
        });

        let manager = VaultManager::new(sink);
        manager
            .configure(Some(&dir.path().to_string_lossy()))
            .expect("configure watcher");
        thread::sleep(Duration::from_millis(250));

        // Write an external clean-named file with frontmatter docId (no --id suffix).
        let clean_dir = dir.path().join("Project Alpha");
        fs::create_dir_all(&clean_dir).expect("create dir");
        thread::sleep(Duration::from_millis(150));
        let clean_file = clean_dir.join("Roadmap.md");
        let content = serialize_note(&WriteNoteInput {
            doc_id: "doc_clean_77".to_owned(),
            project_id: "p1".to_owned(),
            folder_id: None,
            title: "Roadmap".to_owned(),
            markdown: "Initial".to_owned(),
            updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
            relative_dir: Some("Project Alpha".to_owned()),
            file_stem: Some("Roadmap".to_owned()),
        });
        fs::write(&clean_file, content).expect("write clean file");

        let upsert = wait_for_event(&rx, |ev| {
            ev.kind == VaultChangeKind::Upsert && ev.doc_id.as_deref() == Some("doc_clean_77")
        });
        assert_eq!(upsert.relative_path, "Project Alpha/Roadmap.md");

        thread::sleep(Duration::from_millis(150));
        fs::remove_file(&clean_file).expect("delete clean file");
        let deleted = wait_for_event(&rx, |ev| {
            ev.kind == VaultChangeKind::Delete && ev.relative_path == "Project Alpha/Roadmap.md"
        });
        assert_eq!(deleted.doc_id.as_deref(), Some("doc_clean_77"));
    }

    #[test]
    fn mirrors_blobs_to_assets_skips_identical_and_prunes_stale_without_touching_dot_logyx_or_unmanaged_files() {
        use crate::blobs::BlobStore;

        let dir = TempDir::new().expect("temp dir");
        let engine_dir = dir.path().join(".logyx");
        let blobs_dir = engine_dir.join("blobs");
        let blob_store = BlobStore::open(&blobs_dir).expect("open blob store");
        blob_store
            .put("attachments", "u1/logo.png", b"png-1", Some("image/png"))
            .expect("put logo");
        blob_store
            .put("attachments", "u1/old.png", b"png-old", Some("image/png"))
            .expect("put old");
        let blob_state = BlobState::new(blob_store);

        let unmanaged_md = dir.path().join("Personal Scratch.md");
        fs::write(&unmanaged_md, "# Just a user note").expect("write unmanaged");

        let manager = VaultManager::new(Arc::new(|_| {}));
        manager
            .configure(Some(&dir.path().to_string_lossy()))
            .expect("configure vault");

        let first = manager
            .mirror_asset(&blob_state, "attachments", "u1/logo.png", "My Proj/assets/logo.png")
            .expect("mirror logo");
        assert!(!first.skipped);
        assert_eq!(first.bytes, 5);
        assert_eq!(first.relative_path, "My Proj/assets/logo.png");

        let second = manager
            .mirror_asset(&blob_state, "attachments", "u1/logo.png", "My Proj/assets/logo.png")
            .expect("mirror identical");
        assert!(second.skipped);

        manager
            .mirror_asset(&blob_state, "attachments", "u1/old.png", "My Proj/assets/old.png")
            .expect("mirror old");
        manager
            .write_note(&WriteNoteInput {
                doc_id: "doc_keep".to_owned(),
                project_id: "p1".to_owned(),
                folder_id: None,
                title: "Keep".to_owned(),
                markdown: "Keep".to_owned(),
                updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
                relative_dir: Some("My Proj".to_owned()),
                file_stem: Some("Keep".to_owned()),
            })
            .expect("write keep note");
        manager
            .write_note(&WriteNoteInput {
                doc_id: "doc_stale".to_owned(),
                project_id: "p1".to_owned(),
                folder_id: None,
                title: "Stale".to_owned(),
                markdown: "Stale".to_owned(),
                updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
                relative_dir: Some("My Proj".to_owned()),
                file_stem: Some("Stale".to_owned()),
            })
            .expect("write stale note");

        let pruned = manager
            .prune_stale(&[
                "My Proj/Keep.md".to_owned(),
                "My Proj/assets/logo.png".to_owned(),
            ])
            .expect("prune stale");
        assert_eq!(pruned.removed_notes, 1);
        assert_eq!(pruned.removed_assets, 1);
        assert!(dir.path().join("My Proj/Keep.md").exists());
        assert!(dir.path().join("My Proj/assets/logo.png").exists());
        assert!(!dir.path().join("My Proj/Stale.md").exists());
        assert!(!dir.path().join("My Proj/assets/old.png").exists());
        assert!(unmanaged_md.exists());
        assert!(blobs_dir.exists());

        assert!(
            manager
                .delete_asset("My Proj/assets/logo.png")
                .expect("delete asset")
                .deleted
        );
        assert!(!dir.path().join("My Proj/assets").exists());
    }

    #[test]
    fn write_note_skips_rewriting_identical_file_in_place() {
        let dir = TempDir::new().expect("temp dir");
        let manager = VaultManager::new(Arc::new(|_| {}));
        manager
            .configure(Some(&dir.path().to_string_lossy()))
            .expect("configure vault");

        let input = WriteNoteInput {
            doc_id: "doc_same".to_owned(),
            project_id: "p1".to_owned(),
            folder_id: None,
            title: "Unchanged".to_owned(),
            markdown: "Hello world".to_owned(),
            updated_at: "2026-12-25T12:00:00.000Z".to_owned(),
            relative_dir: Some("My Proj".to_owned()),
            file_stem: Some("Unchanged".to_owned()),
        };

        let first = manager.write_note(&input).expect("first write");
        assert_eq!(first.relative_path, "My Proj/Unchanged.md");
        let target = dir.path().join("My Proj/Unchanged.md");
        let before_meta = fs::metadata(&target).expect("metadata before");
        let before_bytes = fs::read(&target).expect("bytes before");

        let second = manager.write_note(&input).expect("second write");
        assert_eq!(second.relative_path, "My Proj/Unchanged.md");
        let after_meta = fs::metadata(&target).expect("metadata after");
        let after_bytes = fs::read(&target).expect("bytes after");

        assert_eq!(before_bytes, after_bytes);
        assert_eq!(before_meta.modified().ok(), after_meta.modified().ok());
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;
            assert_eq!(before_meta.ino(), after_meta.ino());
        }
    }

    fn wait_for_event<F>(
        rx: &mpsc::Receiver<VaultFileChangedEvent>,
        predicate: F,
    ) -> VaultFileChangedEvent
    where
        F: Fn(&VaultFileChangedEvent) -> bool,
    {
        let deadline = Instant::now() + Duration::from_secs(5);
        while Instant::now() < deadline {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if let Ok(event) = rx.recv_timeout(remaining) {
                if predicate(&event) {
                    return event;
                }
            }
        }
        panic!("timed out waiting for expected vault:file-changed event");
    }
}
