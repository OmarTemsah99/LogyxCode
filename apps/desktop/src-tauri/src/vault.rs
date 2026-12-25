use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use thiserror::Error;

use crate::storage_config::StorageConfigState;

pub const VAULT_FILE_CHANGED_EVENT: &str = "vault:file-changed";
const SELF_WRITE_SUPPRESSION_TTL: Duration = Duration::from_secs(3);
const MAX_SLUG_LEN: usize = 64;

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

        let watcher = start_watcher(
            canonical_dir.clone(),
            Arc::clone(&self.suppressed),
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
        let filename = note_filename(&input.title, &input.doc_id);
        let target = vault_dir.join(&filename);
        let content = serialize_note(input);

        let existing_matches = find_doc_files(&vault_dir, &input.doc_id)?;
        self.suppress_path(&target);
        for old_path in &existing_matches {
            if !same_path(old_path, &target) {
                self.suppress_path(old_path);
            }
        }

        write_atomic_temp(&target, content.as_bytes())?;
        self.suppress_path(&target);

        for old_path in existing_matches {
            if !same_path(&old_path, &target) {
                let _ = remove_if_exists(&old_path)?;
            }
        }

        Ok(VaultWriteResult {
            relative_path: to_relative_slash_path(&vault_dir, &target),
        })
    }

    pub fn delete_note(&self, doc_id: &str) -> Result<VaultDeleteResult, VaultError> {
        validate_doc_id(doc_id)?;
        let vault_dir = self.current_vault_dir()?;
        let matches = find_doc_files(&vault_dir, doc_id)?;
        let mut deleted = false;

        for path in matches {
            self.suppress_path(&path);
            if remove_if_exists(&path)? {
                deleted = true;
            }
        }

        Ok(VaultDeleteResult { deleted })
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
            records.push(VaultNoteRecord {
                doc_id: parsed.doc_id,
                project_id: parsed.project_id,
                folder_id: parsed.folder_id,
                title: parsed.title,
                markdown: parsed.markdown,
                relative_path: to_relative_slash_path(&vault_dir, &path),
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

fn start_watcher(
    vault_dir: PathBuf,
    suppressed: Arc<Mutex<HashMap<PathBuf, Instant>>>,
    event_sink: EventSink,
) -> Result<RecommendedWatcher, notify::Error> {
    let watched_root = vault_dir.clone();
    let mut watcher = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
        let Ok(event) = res else {
            return;
        };
        if !matches!(
            event.kind,
            EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_)
        ) {
            return;
        }
        for path in event.paths {
            handle_watched_path(&watched_root, &path, &suppressed, &event_sink);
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
        event_sink(VaultFileChangedEvent {
            path: path.to_string_lossy().into_owned(),
            relative_path,
            kind: VaultChangeKind::Delete,
            doc_id: extract_doc_id_from_path(path),
            project_id: None,
            folder_id: None,
            title: None,
            markdown: None,
        });
    }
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

fn find_doc_files(vault_dir: &Path, doc_id: &str) -> Result<Vec<PathBuf>, VaultError> {
    let suffix = format!("--{doc_id}.md");
    let mut all_md = Vec::new();
    collect_markdown_files(vault_dir, &mut all_md)?;
    Ok(all_md
        .into_iter()
        .filter(|path| {
            path.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|name| name.ends_with(&suffix))
        })
        .collect())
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
pub fn vault_write_note(
    state: State<'_, VaultManager>,
    doc_id: String,
    project_id: String,
    folder_id: Option<String>,
    title: String,
    markdown: String,
    updated_at: String,
) -> Result<VaultWriteResult, String> {
    state
        .write_note(&WriteNoteInput {
            doc_id,
            project_id,
            folder_id,
            title,
            markdown,
            updated_at,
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
