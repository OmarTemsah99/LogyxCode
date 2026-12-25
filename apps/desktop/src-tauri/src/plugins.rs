use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::State;
use thiserror::Error;

use crate::storage_config::{engine_paths, StorageConfigState};

pub const PLUGINS_DIR_NAME: &str = "plugins";
pub const PLUGINS_STATE_FILE_NAME: &str = "plugins-state.json";
pub const MANIFEST_FILE_NAME: &str = "manifest.json";
pub const MAX_MANIFEST_BYTES: usize = 64 * 1024;
pub const MAX_ENTRY_BYTES: usize = 2 * 1024 * 1024;

static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Error)]
pub enum PluginStoreError {
    #[error("Invalid plugin id: {0}")]
    InvalidPluginId(String),
    #[error("Invalid plugin manifest: {0}")]
    InvalidManifest(String),
    #[error("Invalid plugin entry path: {0}")]
    InvalidEntryPath(String),
    #[error("Plugin '{0}' is not installed")]
    NotFound(String),
    #[error("Plugin payload exceeds size limit: {0}")]
    PayloadTooLarge(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Storage config error: {0}")]
    Storage(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginManifestRaw {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub author: String,
    pub category: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub homepage: Option<String>,
    #[serde(default)]
    pub permissions: Vec<String>,
    pub entry: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub commands: Option<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub queries: Option<serde_json::Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ui_contributions: Option<serde_json::Value>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemovedUnsafeNoticeRecord {
    pub plugin_id: String,
    pub plugin_name: String,
    pub version: String,
    pub advisory_id: String,
    pub reason: String,
    pub removed_at: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PersistedPluginStateFile {
    #[serde(default)]
    pub plugins: BTreeMap<String, PersistedPluginRecord>,
    #[serde(default)]
    pub removed_unsafe: Vec<RemovedUnsafeNoticeRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedPluginRecord {
    pub enabled: bool,
    #[serde(default)]
    pub approved_permissions: Vec<String>,
    #[serde(default)]
    pub unverified_risk_accepted: bool,
    pub installed_at: String,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledPluginRecord {
    pub id: String,
    pub manifest: PluginManifestRaw,
    pub enabled: bool,
    pub approved_permissions: Vec<String>,
    #[serde(default)]
    pub unverified_risk_accepted: bool,
    pub needs_reapproval: bool,
    pub installed_at: String,
    pub source: String,
    pub plugin_dir: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginEntryPayload {
    pub id: String,
    pub manifest: PluginManifestRaw,
    pub entry_code: String,
    pub enabled: bool,
    pub approved_permissions: Vec<String>,
    #[serde(default)]
    pub unverified_risk_accepted: bool,
    pub needs_reapproval: bool,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InspectedPluginFolder {
    pub manifest: PluginManifestRaw,
    pub entry_path: String,
    pub entry_size_bytes: u64,
    pub already_installed: bool,
}

pub fn plugins_root_dir(data_dir: &Path) -> PathBuf {
    let (engine_dir, _, _) = engine_paths(data_dir);
    engine_dir.join(PLUGINS_DIR_NAME)
}

fn state_file_path(root: &Path) -> PathBuf {
    root.join(PLUGINS_STATE_FILE_NAME)
}

fn now_iso_approx() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}")
}

pub fn validate_plugin_id(id: &str) -> Result<(), PluginStoreError> {
    if id.len() < 3 || id.len() > 64 {
        return Err(PluginStoreError::InvalidPluginId(
            "must be between 3 and 64 characters".to_owned(),
        ));
    }
    if id.contains("..") {
        return Err(PluginStoreError::InvalidPluginId(
            "must not contain '..'".to_owned(),
        ));
    }
    if id.starts_with("core.") || id.starts_with("logyx.core.") {
        return Err(PluginStoreError::InvalidPluginId(
            "reserved core.* prefix is not allowed".to_owned(),
        ));
    }
    let bytes = id.as_bytes();
    let first = bytes[0];
    if !(first.is_ascii_lowercase() || first.is_ascii_digit()) {
        return Err(PluginStoreError::InvalidPluginId(
            "must start with a lowercase letter or digit".to_owned(),
        ));
    }
    for &b in bytes {
        if !(b.is_ascii_lowercase()
            || b.is_ascii_digit()
            || b == b'.'
            || b == b'_'
            || b == b'-')
        {
            return Err(PluginStoreError::InvalidPluginId(format!(
                "contains disallowed character '{}'",
                b as char
            )));
        }
    }
    Ok(())
}

pub fn validate_entry_rel_path(entry: &str) -> Result<PathBuf, PluginStoreError> {
    if entry.is_empty() || entry.contains('\0') || entry.contains('\\') || entry.starts_with('/') {
        return Err(PluginStoreError::InvalidEntryPath(entry.to_owned()));
    }
    let stripped = entry.strip_prefix("./").unwrap_or(entry);
    if stripped.is_empty() {
        return Err(PluginStoreError::InvalidEntryPath(entry.to_owned()));
    }
    let rel = PathBuf::from(stripped);
    for comp in rel.components() {
        match comp {
            Component::Normal(_) => {}
            _ => return Err(PluginStoreError::InvalidEntryPath(entry.to_owned())),
        }
    }
    let ext = rel.extension().and_then(|e| e.to_str()).unwrap_or("");
    if ext != "js" && ext != "mjs" {
        return Err(PluginStoreError::InvalidEntryPath(
            "entry file must end in .js or .mjs".to_owned(),
        ));
    }
    Ok(rel)
}

fn dedupe_permissions(perms: &[String]) -> Vec<String> {
    let mut seen = BTreeSet::new();
    let mut out = Vec::new();
    for p in perms {
        if seen.insert(p.clone()) {
            out.push(p.clone());
        }
    }
    out
}

fn validate_manifest_struct(manifest: &mut PluginManifestRaw) -> Result<(), PluginStoreError> {
    validate_plugin_id(&manifest.id)?;
    if manifest.name.trim().is_empty() || manifest.name.len() > 80 {
        return Err(PluginStoreError::InvalidManifest(
            "name must be 1-80 characters".to_owned(),
        ));
    }
    if manifest.version.trim().is_empty() {
        return Err(PluginStoreError::InvalidManifest(
            "version is required".to_owned(),
        ));
    }
    if manifest.description.trim().is_empty() || manifest.description.len() > 280 {
        return Err(PluginStoreError::InvalidManifest(
            "description must be 1-280 characters".to_owned(),
        ));
    }
    if manifest.author.trim().is_empty() || manifest.author.len() > 80 {
        return Err(PluginStoreError::InvalidManifest(
            "author must be 1-80 characters".to_owned(),
        ));
    }
    let _ = validate_entry_rel_path(&manifest.entry)?;
    manifest.permissions = dedupe_permissions(&manifest.permissions);
    Ok(())
}

fn parse_manifest_json(raw: &str) -> Result<PluginManifestRaw, PluginStoreError> {
    if raw.len() > MAX_MANIFEST_BYTES {
        return Err(PluginStoreError::PayloadTooLarge(
            "manifest.json exceeds 64 KiB".to_owned(),
        ));
    }
    let mut manifest: PluginManifestRaw = serde_json::from_str(raw)?;
    validate_manifest_struct(&mut manifest)?;
    Ok(manifest)
}

fn resolve_contained_file(base_dir: &Path, rel_path: &Path) -> Result<PathBuf, PluginStoreError> {
    let canonical_base = fs::canonicalize(base_dir)?;
    let joined = canonical_base.join(rel_path);
    let canonical_target = fs::canonicalize(&joined)?;
    if !canonical_target.starts_with(&canonical_base) {
        return Err(PluginStoreError::InvalidEntryPath(
            "entry path escapes plugin directory".to_owned(),
        ));
    }
    if !canonical_target.is_file() {
        return Err(PluginStoreError::InvalidEntryPath(
            "entry target is not a regular file".to_owned(),
        ));
    }
    Ok(canonical_target)
}

fn write_file_atomic(target: &Path, bytes: &[u8]) -> Result<(), PluginStoreError> {
    let parent = target
        .parent()
        .ok_or_else(|| PluginStoreError::InvalidEntryPath("missing parent dir".to_owned()))?;
    fs::create_dir_all(parent)?;
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let file_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("plugin-file");
    let tmp_path = parent.join(format!(".{file_name}.tmp-{}-{seq}", std::process::id()));
    let mut file = fs::File::create(&tmp_path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    fs::rename(&tmp_path, target)?;
    Ok(())
}

fn load_state(root: &Path) -> Result<PersistedPluginStateFile, PluginStoreError> {
    let path = state_file_path(root);
    if !path.is_file() {
        return Ok(PersistedPluginStateFile::default());
    }
    let raw = fs::read_to_string(&path)?;
    Ok(serde_json::from_str(&raw)?)
}

fn save_state(root: &Path, state: &PersistedPluginStateFile) -> Result<(), PluginStoreError> {
    fs::create_dir_all(root)?;
    let json = serde_json::to_vec_pretty(state)?;
    write_file_atomic(&state_file_path(root), &json)
}

fn has_unapproved_permissions(declared: &[String], approved: &[String]) -> bool {
    let approved_set: BTreeSet<&str> = approved.iter().map(String::as_str).collect();
    declared.iter().any(|cap| !approved_set.contains(cap.as_str()))
}

fn normalize_source(source: &str) -> String {
    match source {
        "marketplace" => "marketplace".to_owned(),
        _ => "local".to_owned(),
    }
}

fn build_record_from_dir(
    plugin_dir: &Path,
    persisted: Option<&PersistedPluginRecord>,
) -> Result<InstalledPluginRecord, PluginStoreError> {
    let manifest_path = plugin_dir.join(MANIFEST_FILE_NAME);
    let raw_manifest = fs::read_to_string(&manifest_path)?;
    let manifest = parse_manifest_json(&raw_manifest)?;
    let entry_rel = validate_entry_rel_path(&manifest.entry)?;
    let _ = resolve_contained_file(plugin_dir, &entry_rel)?;

    let approved = persisted
        .map(|p| dedupe_permissions(&p.approved_permissions))
        .unwrap_or_default();
    let unverified_risk_accepted = persisted.map(|p| p.unverified_risk_accepted).unwrap_or(false);
    let needs_reapproval = has_unapproved_permissions(&manifest.permissions, &approved);
    let enabled = !needs_reapproval && persisted.map(|p| p.enabled).unwrap_or(false);
    let installed_at = persisted
        .map(|p| p.installed_at.clone())
        .unwrap_or_else(now_iso_approx);
    let source = persisted
        .map(|p| normalize_source(&p.source))
        .unwrap_or_else(|| "local".to_owned());

    Ok(InstalledPluginRecord {
        id: manifest.id.clone(),
        manifest,
        enabled,
        approved_permissions: approved,
        unverified_risk_accepted,
        needs_reapproval,
        installed_at,
        source,
        plugin_dir: plugin_dir.to_string_lossy().into_owned(),
    })
}

pub fn list_installed_in_dir(root: &Path) -> Result<Vec<InstalledPluginRecord>, PluginStoreError> {
    if !root.is_dir() {
        return Ok(Vec::new());
    }
    let state = load_state(root)?;
    let mut records = Vec::new();
    for entry in fs::read_dir(root)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let manifest_path = path.join(MANIFEST_FILE_NAME);
        if !manifest_path.is_file() {
            continue;
        }
        let dir_name = entry.file_name().to_string_lossy().into_owned();
        if validate_plugin_id(&dir_name).is_err() {
            continue;
        }
        let persisted = state.plugins.get(&dir_name);
        if let Ok(record) = build_record_from_dir(&path, persisted) {
            if record.id == dir_name {
                records.push(record);
            }
        }
    }
    records.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(records)
}

pub fn read_entry_in_dir(
    root: &Path,
    plugin_id: &str,
) -> Result<PluginEntryPayload, PluginStoreError> {
    validate_plugin_id(plugin_id)?;
    let plugin_dir = root.join(plugin_id);
    if !plugin_dir.is_dir() {
        return Err(PluginStoreError::NotFound(plugin_id.to_owned()));
    }
    let state = load_state(root)?;
    let record = build_record_from_dir(&plugin_dir, state.plugins.get(plugin_id))?;
    if record.id != plugin_id {
        return Err(PluginStoreError::InvalidManifest(
            "directory name does not match manifest id".to_owned(),
        ));
    }
    let entry_rel = validate_entry_rel_path(&record.manifest.entry)?;
    let entry_path = resolve_contained_file(&plugin_dir, &entry_rel)?;
    let meta = fs::metadata(&entry_path)?;
    if meta.len() > MAX_ENTRY_BYTES as u64 {
        return Err(PluginStoreError::PayloadTooLarge(
            "plugin entry exceeds 2 MiB".to_owned(),
        ));
    }
    let entry_code = fs::read_to_string(&entry_path)?;
    Ok(PluginEntryPayload {
        id: record.id,
        manifest: record.manifest,
        entry_code,
        enabled: record.enabled,
        approved_permissions: record.approved_permissions,
        unverified_risk_accepted: record.unverified_risk_accepted,
        needs_reapproval: record.needs_reapproval,
        source: record.source,
    })
}

pub fn install_bundle_in_dir(
    root: &Path,
    manifest_json: &str,
    entry_code: &str,
    source: &str,
    approved_permissions: Vec<String>,
    enable_after_install: bool,
    unverified_risk_accepted: Option<bool>,
) -> Result<InstalledPluginRecord, PluginStoreError> {
    if entry_code.len() > MAX_ENTRY_BYTES {
        return Err(PluginStoreError::PayloadTooLarge(
            "entry code exceeds 2 MiB".to_owned(),
        ));
    }
    let manifest = parse_manifest_json(manifest_json)?;
    let entry_rel = validate_entry_rel_path(&manifest.entry)?;
    let approved = dedupe_permissions(&approved_permissions);
    if has_unapproved_permissions(&manifest.permissions, &approved) {
        return Err(PluginStoreError::InvalidManifest(
            "all declared permissions must be approved before install".to_owned(),
        ));
    }

    fs::create_dir_all(root)?;
    let plugin_dir = root.join(&manifest.id);
    fs::create_dir_all(&plugin_dir)?;

    let normalized_manifest_json = serde_json::to_vec_pretty(&manifest)?;
    write_file_atomic(&plugin_dir.join(MANIFEST_FILE_NAME), &normalized_manifest_json)?;
    write_file_atomic(&plugin_dir.join(&entry_rel), entry_code.as_bytes())?;

    let mut state = load_state(root)?;
    let record = PersistedPluginRecord {
        enabled: enable_after_install,
        approved_permissions: approved,
        unverified_risk_accepted: unverified_risk_accepted.unwrap_or(false),
        installed_at: now_iso_approx(),
        source: normalize_source(source),
    };
    state.plugins.insert(manifest.id.clone(), record.clone());
    save_state(root, &state)?;

    build_record_from_dir(&plugin_dir, Some(&record))
}

pub fn inspect_folder_in_dir(
    root: &Path,
    folder_path: &str,
) -> Result<InspectedPluginFolder, PluginStoreError> {
    let source_dir = PathBuf::from(folder_path);
    if !source_dir.is_dir() {
        return Err(PluginStoreError::InvalidEntryPath(
            "selected folder does not exist".to_owned(),
        ));
    }
    let manifest_raw = fs::read_to_string(source_dir.join(MANIFEST_FILE_NAME))?;
    let manifest = parse_manifest_json(&manifest_raw)?;
    let entry_rel = validate_entry_rel_path(&manifest.entry)?;
    let entry_path = resolve_contained_file(&source_dir, &entry_rel)?;
    let meta = fs::metadata(&entry_path)?;
    if meta.len() > MAX_ENTRY_BYTES as u64 {
        return Err(PluginStoreError::PayloadTooLarge(
            "plugin entry exceeds 2 MiB".to_owned(),
        ));
    }
    let already_installed = root.join(&manifest.id).is_dir();
    Ok(InspectedPluginFolder {
        manifest,
        entry_path: entry_path.to_string_lossy().into_owned(),
        entry_size_bytes: meta.len(),
        already_installed,
    })
}

pub fn install_from_folder_in_dir(
    root: &Path,
    folder_path: &str,
    approved_permissions: Vec<String>,
    enable_after_install: bool,
    unverified_risk_accepted: Option<bool>,
) -> Result<InstalledPluginRecord, PluginStoreError> {
    let inspected = inspect_folder_in_dir(root, folder_path)?;
    let source_dir = PathBuf::from(folder_path);
    let manifest_json = fs::read_to_string(source_dir.join(MANIFEST_FILE_NAME))?;
    let entry_code = fs::read_to_string(&inspected.entry_path)?;
    install_bundle_in_dir(
        root,
        &manifest_json,
        &entry_code,
        "local",
        approved_permissions,
        enable_after_install,
        unverified_risk_accepted,
    )
}

pub fn set_enabled_in_dir(
    root: &Path,
    plugin_id: &str,
    enabled: bool,
    approved_permissions: Option<Vec<String>>,
    unverified_risk_accepted: Option<bool>,
) -> Result<InstalledPluginRecord, PluginStoreError> {
    validate_plugin_id(plugin_id)?;
    let plugin_dir = root.join(plugin_id);
    if !plugin_dir.is_dir() {
        return Err(PluginStoreError::NotFound(plugin_id.to_owned()));
    }
    let manifest_raw = fs::read_to_string(plugin_dir.join(MANIFEST_FILE_NAME))?;
    let manifest = parse_manifest_json(&manifest_raw)?;

    let mut state = load_state(root)?;
    let mut persisted = state.plugins.get(plugin_id).cloned().unwrap_or_else(|| {
        PersistedPluginRecord {
            enabled: false,
            approved_permissions: Vec::new(),
            unverified_risk_accepted: false,
            installed_at: now_iso_approx(),
            source: "local".to_owned(),
        }
    });
    if let Some(perms) = approved_permissions {
        persisted.approved_permissions = dedupe_permissions(&perms);
    }
    if let Some(accepted) = unverified_risk_accepted {
        persisted.unverified_risk_accepted = accepted;
    }
    if enabled && has_unapproved_permissions(&manifest.permissions, &persisted.approved_permissions) {
        return Err(PluginStoreError::InvalidManifest(
            "plugin permissions changed and require re-approval".to_owned(),
        ));
    }
    persisted.enabled = enabled;
    state.plugins.insert(plugin_id.to_owned(), persisted.clone());
    save_state(root, &state)?;

    build_record_from_dir(&plugin_dir, Some(&persisted))
}

pub fn uninstall_in_dir(root: &Path, plugin_id: &str) -> Result<bool, PluginStoreError> {
    validate_plugin_id(plugin_id)?;
    let plugin_dir = root.join(plugin_id);
    let existed = plugin_dir.is_dir();
    if existed {
        fs::remove_dir_all(&plugin_dir)?;
    }
    let mut state = load_state(root)?;
    let removed_state = state.plugins.remove(plugin_id).is_some();
    if removed_state || existed {
        save_state(root, &state)?;
    }
    Ok(existed || removed_state)
}

pub fn purge_unsafe_in_dir(
    root: &Path,
    plugin_id: &str,
    plugin_name: &str,
    version: &str,
    advisory_id: &str,
    reason: &str,
) -> Result<bool, PluginStoreError> {
    validate_plugin_id(plugin_id)?;
    let plugin_dir = root.join(plugin_id);
    let existed = plugin_dir.is_dir();
    if existed {
        fs::remove_dir_all(&plugin_dir)?;
    }
    let mut state = load_state(root)?;
    let removed_state = state.plugins.remove(plugin_id).is_some();
    let notice = RemovedUnsafeNoticeRecord {
        plugin_id: plugin_id.to_owned(),
        plugin_name: plugin_name.to_owned(),
        version: version.to_owned(),
        advisory_id: advisory_id.to_owned(),
        reason: reason.to_owned(),
        removed_at: now_iso_approx(),
    };
    let prev_len = state.removed_unsafe.len();
    state.removed_unsafe.retain(|n| n.plugin_id != plugin_id);
    let notice_added = state.removed_unsafe.len() == prev_len;
    state.removed_unsafe.push(notice);
    save_state(root, &state)?;
    Ok(existed || removed_state || notice_added)
}

pub fn list_removed_unsafe_in_dir(
    root: &Path,
) -> Result<Vec<RemovedUnsafeNoticeRecord>, PluginStoreError> {
    if !root.is_dir() {
        return Ok(Vec::new());
    }
    let state = load_state(root)?;
    Ok(state.removed_unsafe)
}

pub fn dismiss_removed_notice_in_dir(
    root: &Path,
    plugin_id: &str,
) -> Result<bool, PluginStoreError> {
    validate_plugin_id(plugin_id)?;
    let mut state = load_state(root)?;
    let prev_len = state.removed_unsafe.len();
    state.removed_unsafe.retain(|n| n.plugin_id != plugin_id);
    let removed = state.removed_unsafe.len() != prev_len;
    if removed {
        save_state(root, &state)?;
    }
    Ok(removed)
}

fn resolve_root(storage_config: &State<'_, StorageConfigState>) -> Result<PathBuf, String> {
    let data_dir = storage_config
        .effective_data_dir()
        .map_err(|err| err.to_string())?;
    Ok(plugins_root_dir(&data_dir))
}

#[tauri::command]
pub fn plugins_list_installed(
    storage_config: State<'_, StorageConfigState>,
) -> Result<Vec<InstalledPluginRecord>, String> {
    let root = resolve_root(&storage_config)?;
    list_installed_in_dir(&root).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_read_entry(
    storage_config: State<'_, StorageConfigState>,
    plugin_id: String,
) -> Result<PluginEntryPayload, String> {
    let root = resolve_root(&storage_config)?;
    read_entry_in_dir(&root, &plugin_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_install_bundle(
    storage_config: State<'_, StorageConfigState>,
    manifest_json: String,
    entry_code: String,
    source: String,
    approved_permissions: Vec<String>,
    enable_after_install: bool,
    unverified_risk_accepted: Option<bool>,
) -> Result<InstalledPluginRecord, String> {
    let root = resolve_root(&storage_config)?;
    install_bundle_in_dir(
        &root,
        &manifest_json,
        &entry_code,
        &source,
        approved_permissions,
        enable_after_install,
        unverified_risk_accepted,
    )
    .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_inspect_folder(
    storage_config: State<'_, StorageConfigState>,
    folder_path: String,
) -> Result<InspectedPluginFolder, String> {
    let root = resolve_root(&storage_config)?;
    inspect_folder_in_dir(&root, &folder_path).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_install_from_folder(
    storage_config: State<'_, StorageConfigState>,
    folder_path: String,
    approved_permissions: Vec<String>,
    enable_after_install: bool,
    unverified_risk_accepted: Option<bool>,
) -> Result<InstalledPluginRecord, String> {
    let root = resolve_root(&storage_config)?;
    install_from_folder_in_dir(
        &root,
        &folder_path,
        approved_permissions,
        enable_after_install,
        unverified_risk_accepted,
    )
    .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_set_enabled(
    storage_config: State<'_, StorageConfigState>,
    plugin_id: String,
    enabled: bool,
    approved_permissions: Option<Vec<String>>,
    unverified_risk_accepted: Option<bool>,
) -> Result<InstalledPluginRecord, String> {
    let root = resolve_root(&storage_config)?;
    set_enabled_in_dir(
        &root,
        &plugin_id,
        enabled,
        approved_permissions,
        unverified_risk_accepted,
    )
    .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_uninstall(
    storage_config: State<'_, StorageConfigState>,
    plugin_id: String,
) -> Result<bool, String> {
    let root = resolve_root(&storage_config)?;
    uninstall_in_dir(&root, &plugin_id).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_purge_unsafe(
    storage_config: State<'_, StorageConfigState>,
    plugin_id: String,
    plugin_name: String,
    version: String,
    advisory_id: String,
    reason: String,
) -> Result<bool, String> {
    let root = resolve_root(&storage_config)?;
    purge_unsafe_in_dir(&root, &plugin_id, &plugin_name, &version, &advisory_id, &reason)
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_list_removed_unsafe(
    storage_config: State<'_, StorageConfigState>,
) -> Result<Vec<RemovedUnsafeNoticeRecord>, String> {
    let root = resolve_root(&storage_config)?;
    list_removed_unsafe_in_dir(&root).map_err(|err| err.to_string())
}

#[tauri::command]
pub fn plugins_dismiss_removed_notice(
    storage_config: State<'_, StorageConfigState>,
    plugin_id: String,
) -> Result<bool, String> {
    let root = resolve_root(&storage_config)?;
    dismiss_removed_notice_in_dir(&root, &plugin_id).map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("logyx-plugins-{label}-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn sample_manifest_json(id: &str, perms: &[&str], entry: &str) -> String {
        serde_json::json!({
            "id": id,
            "name": "Sample Plugin",
            "version": "1.0.0",
            "description": "Test plugin",
            "author": "LogyxCode",
            "category": "productivity",
            "permissions": perms,
            "entry": entry
        })
        .to_string()
    }

    #[test]
    fn installs_lists_reads_toggles_and_uninstalls_bundle() {
        let root = temp_dir("lifecycle");
        let manifest = sample_manifest_json("community.demo", &["storage", "hooks"], "./entry.js");
        let entry = "export default () => ({ id: 'community.demo', name: 'Sample Plugin', version: '1.0.0', permissions: ['storage', 'hooks'], setup() {} });";

        let installed = install_bundle_in_dir(
            &root,
            &manifest,
            entry,
            "marketplace",
            vec!["storage".to_owned(), "hooks".to_owned()],
            true,
            None,
        )
        .expect("install bundle");
        assert!(installed.enabled);
        assert!(!installed.needs_reapproval);
        assert!(!installed.unverified_risk_accepted);
        assert_eq!(installed.source, "marketplace");

        let list = list_installed_in_dir(&root).expect("list");
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].id, "community.demo");
        assert!(!list[0].unverified_risk_accepted);

        let payload = read_entry_in_dir(&root, "community.demo").expect("read");
        assert_eq!(payload.entry_code, entry);
        assert!(!payload.unverified_risk_accepted);

        let disabled =
            set_enabled_in_dir(&root, "community.demo", false, None, None).expect("disable");
        assert!(!disabled.enabled);

        assert!(uninstall_in_dir(&root, "community.demo").expect("uninstall"));
        assert!(list_installed_in_dir(&root).expect("list empty").is_empty());

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn rejects_core_ids_traversal_and_symlinks() {
        assert!(validate_plugin_id("core.documents").is_err());
        assert!(validate_plugin_id("logyx.core.sync").is_err());
        assert!(validate_plugin_id("bad..id").is_err());
        assert!(validate_entry_rel_path("../escape.js").is_err());
        assert!(validate_entry_rel_path("/abs/entry.js").is_err());
        assert!(validate_entry_rel_path("entry.ts").is_err());

        #[cfg(unix)]
        {
            let root = temp_dir("symlink");
            let outside = temp_dir("outside");
            let secret = outside.join("secret.js");
            fs::write(&secret, "export default {};").unwrap();
            let plugin_dir = root.join("community.sym");
            fs::create_dir_all(&plugin_dir).unwrap();
            fs::write(
                plugin_dir.join(MANIFEST_FILE_NAME),
                sample_manifest_json("community.sym", &[], "./entry.js"),
            )
            .unwrap();
            std::os::unix::fs::symlink(&secret, plugin_dir.join("entry.js")).unwrap();
            assert!(read_entry_in_dir(&root, "community.sym").is_err());
            let _ = fs::remove_dir_all(root);
            let _ = fs::remove_dir_all(outside);
        }
    }

    #[test]
    fn inspects_and_installs_from_folder_and_forces_reapproval_on_drift() {
        let root = temp_dir("folder-root");
        let src = temp_dir("folder-src");
        fs::write(
            src.join(MANIFEST_FILE_NAME),
            sample_manifest_json("community.local-tool", &["storage"], "./entry.js"),
        )
        .unwrap();
        fs::write(src.join("entry.js"), "export default {};").unwrap();

        let inspected = inspect_folder_in_dir(&root, &src.to_string_lossy()).expect("inspect");
        assert!(!inspected.already_installed);

        let installed = install_from_folder_in_dir(
            &root,
            &src.to_string_lossy(),
            vec!["storage".to_owned()],
            true,
            Some(true),
        )
        .expect("install from folder");
        assert!(installed.enabled);
        assert!(installed.unverified_risk_accepted);

        // Simulate manifest escalation on disk.
        fs::write(
            root.join("community.local-tool").join(MANIFEST_FILE_NAME),
            sample_manifest_json(
                "community.local-tool",
                &["storage", "crypto"],
                "./entry.js",
            ),
        )
        .unwrap();
        let listed = list_installed_in_dir(&root).expect("list drifted");
        assert!(listed[0].needs_reapproval);
        assert!(!listed[0].enabled);
        assert!(listed[0].unverified_risk_accepted);

        assert!(set_enabled_in_dir(&root, "community.local-tool", true, None, None).is_err());
        let reapproved = set_enabled_in_dir(
            &root,
            "community.local-tool",
            true,
            Some(vec!["storage".to_owned(), "crypto".to_owned()]),
            None,
        )
        .expect("reapprove");
        assert!(reapproved.enabled);
        assert!(!reapproved.needs_reapproval);
        assert!(reapproved.unverified_risk_accepted);

        let cleared = set_enabled_in_dir(
            &root,
            "community.local-tool",
            true,
            None,
            Some(false),
        )
        .expect("clear risk acceptance");
        assert!(!cleared.unverified_risk_accepted);

        let _ = fs::remove_dir_all(root);
        let _ = fs::remove_dir_all(src);
    }

    #[test]
    fn preserves_ui_contributions_and_unverified_risk_on_install() {
        let root = temp_dir("ui-contrib");
        let ui_contributions = serde_json::json!([
            { "slot": "kanban-header", "label": "Sprint Health", "action": "sprint.summary" }
        ]);
        let manifest = serde_json::json!({
            "id": "community.ui-demo",
            "name": "UI Demo",
            "version": "1.2.0",
            "description": "Tests uiContributions preservation",
            "author": "LogyxCode",
            "category": "productivity",
            "permissions": ["storage"],
            "entry": "./entry.js",
            "uiContributions": ui_contributions
        })
        .to_string();

        let installed = install_bundle_in_dir(
            &root,
            &manifest,
            "export default {};",
            "marketplace",
            vec!["storage".to_owned()],
            true,
            Some(true),
        )
        .expect("install with uiContributions");
        assert_eq!(installed.manifest.ui_contributions, Some(ui_contributions.clone()));
        assert!(installed.unverified_risk_accepted);

        let payload = read_entry_in_dir(&root, "community.ui-demo").expect("read entry");
        assert_eq!(payload.manifest.ui_contributions, Some(ui_contributions.clone()));
        assert!(payload.unverified_risk_accepted);

        let disk_manifest: serde_json::Value = serde_json::from_str(
            &fs::read_to_string(root.join("community.ui-demo").join(MANIFEST_FILE_NAME))
                .expect("read manifest.json"),
        )
        .expect("parse manifest.json");
        assert_eq!(disk_manifest.get("uiContributions"), Some(&ui_contributions));

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn purges_lists_replaces_and_dismisses_unsafe_plugin_notices() {
        let root = temp_dir("purge-unsafe");
        assert!(list_removed_unsafe_in_dir(&root).expect("empty list").is_empty());
        assert!(purge_unsafe_in_dir(
            &root,
            "core.documents",
            "Core",
            "1.0.0",
            "ADV-0",
            "invalid",
        )
        .is_err());
        assert!(dismiss_removed_notice_in_dir(&root, "bad..id").is_err());

        let manifest = sample_manifest_json("community.bad", &["storage"], "./entry.js");
        install_bundle_in_dir(
            &root,
            &manifest,
            "export default {};",
            "marketplace",
            vec!["storage".to_owned()],
            true,
            Some(true),
        )
        .expect("install bad plugin");
        assert!(root.join("community.bad").is_dir());

        let purged = purge_unsafe_in_dir(
            &root,
            "community.bad",
            "Bad Plugin",
            "1.0.0",
            "ADV-2026-001",
            "Exfiltrates workspace data",
        )
        .expect("purge installed");
        assert!(purged);
        assert!(!root.join("community.bad").exists());
        assert!(list_installed_in_dir(&root).expect("list after purge").is_empty());

        let notices = list_removed_unsafe_in_dir(&root).expect("list notices");
        assert_eq!(notices.len(), 1);
        assert_eq!(notices[0].plugin_id, "community.bad");
        assert_eq!(notices[0].plugin_name, "Bad Plugin");
        assert_eq!(notices[0].version, "1.0.0");
        assert_eq!(notices[0].advisory_id, "ADV-2026-001");
        assert_eq!(notices[0].reason, "Exfiltrates workspace data");
        assert!(!notices[0].removed_at.is_empty());

        let replaced = purge_unsafe_in_dir(
            &root,
            "community.bad",
            "Bad Plugin",
            "1.0.1",
            "ADV-2026-002",
            "Updated advisory reason",
        )
        .expect("replace existing notice");
        assert!(!replaced);
        let notices_after = list_removed_unsafe_in_dir(&root).expect("list replaced");
        assert_eq!(notices_after.len(), 1);
        assert_eq!(notices_after[0].version, "1.0.1");
        assert_eq!(notices_after[0].advisory_id, "ADV-2026-002");
        assert_eq!(notices_after[0].reason, "Updated advisory reason");

        let added_without_install = purge_unsafe_in_dir(
            &root,
            "community.ghost",
            "Ghost Plugin",
            "0.1.0",
            "ADV-2026-003",
            "Blocked advisory",
        )
        .expect("purge ghost");
        assert!(added_without_install);
        assert_eq!(list_removed_unsafe_in_dir(&root).expect("list two").len(), 2);

        assert!(dismiss_removed_notice_in_dir(&root, "community.bad").expect("dismiss"));
        assert!(!dismiss_removed_notice_in_dir(&root, "community.bad").expect("dismiss twice"));
        let remaining = list_removed_unsafe_in_dir(&root).expect("list remaining");
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].plugin_id, "community.ghost");

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn omits_none_optional_manifest_fields_when_serializing_legacy_manifest() {
        let legacy_raw = serde_json::json!({
            "id": "community.legacy-manifest",
            "name": "Legacy Manifest",
            "version": "1.0.0",
            "description": "Manifest without optional fields",
            "author": "LogyxCode",
            "category": "utilities",
            "permissions": ["storage"],
            "entry": "./entry.js"
        })
        .to_string();

        let parsed = parse_manifest_json(&legacy_raw).expect("parse legacy manifest");
        assert_eq!(parsed.homepage, None);
        assert_eq!(parsed.commands, None);
        assert_eq!(parsed.queries, None);
        assert_eq!(parsed.ui_contributions, None);

        let serialized = serde_json::to_value(&parsed).expect("serialize legacy manifest");
        let obj = serialized.as_object().expect("manifest json object");
        assert!(!obj.contains_key("homepage"));
        assert!(!obj.contains_key("commands"));
        assert!(!obj.contains_key("queries"));
        assert!(!obj.contains_key("uiContributions"));
    }
}
