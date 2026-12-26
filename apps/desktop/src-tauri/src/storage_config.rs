use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Mutex};

use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use thiserror::Error;

use crate::blobs::{BlobError, BlobState, BlobStore};
use crate::sqlite::{open_connection, SqliteError, SqliteState};
use crate::vault::{VaultManager, VaultStatus};

pub const STORAGE_CONFIG_FILE_NAME: &str = "storage-config.json";
pub const ENGINE_DIR_NAME: &str = ".logyx";
pub const SQLITE_FILE_NAME: &str = "logyxcode.sqlite";
pub const BLOBS_DIR_NAME: &str = "blobs";
pub const DEFAULT_MCP_PORT: u16 = 47321;

fn default_mcp_port() -> u16 {
    DEFAULT_MCP_PORT
}

const BLOB_TMP_PREFIX: &str = ".logyx-blob-tmp-";

static TMP_FILE_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Error)]
pub enum StorageConfigError {
    #[error("Invalid storage directory: {0}")]
    InvalidPath(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Failed to parse or serialize storage config: {0}")]
    Json(#[from] serde_json::Error),
    #[error("{0}")]
    Sqlite(#[from] SqliteError),
    #[error("{0}")]
    Blob(#[from] BlobError),
    #[error("Storage config lock poisoned")]
    LockPoisoned,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedStorageConfig {
    #[serde(default)]
    pub data_dir: Option<String>,
    #[serde(default)]
    pub vault_dir: Option<String>,
    #[serde(default)]
    pub workspace_mirror_enabled: bool,
    #[serde(default)]
    pub mcp_enabled: bool,
    #[serde(default = "default_mcp_port")]
    pub mcp_port: u16,
}

impl Default for PersistedStorageConfig {
    fn default() -> Self {
        Self {
            data_dir: None,
            vault_dir: None,
            workspace_mirror_enabled: false,
            mcp_enabled: false,
            mcp_port: DEFAULT_MCP_PORT,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageConfigSnapshot {
    pub data_dir: String,
    pub default_data_dir: String,
    pub is_custom_data_dir: bool,
    pub db_path: String,
    pub blobs_dir: String,
    pub vault_dir: Option<String>,
    pub workspace_mirror_enabled: bool,
    pub mcp_enabled: bool,
    pub mcp_port: u16,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EngineLayoutInfo {
    pub engine_dir: PathBuf,
    pub db_path: PathBuf,
    pub blobs_dir: PathBuf,
    pub had_existing_db: bool,
    pub migrated_legacy: bool,
}

pub fn engine_paths(data_dir: &Path) -> (PathBuf, PathBuf, PathBuf) {
    let engine_dir = data_dir.join(ENGINE_DIR_NAME);
    let db_path = engine_dir.join(SQLITE_FILE_NAME);
    let blobs_dir = engine_dir.join(BLOBS_DIR_NAME);
    (engine_dir, db_path, blobs_dir)
}

/// Ensures internal engine files (`logyxcode.sqlite` and `blobs/`) live inside `<data_dir>/.logyx/`.
/// Automatically migrates a pre-4D-2c root layout in place with WAL checkpointing and rollback.
pub fn ensure_engine_layout(data_dir: &Path) -> Result<EngineLayoutInfo, StorageConfigError> {
    fs::create_dir_all(data_dir)?;
    let (engine_dir, db_path, blobs_dir) = engine_paths(data_dir);
    let legacy_db = data_dir.join(SQLITE_FILE_NAME);
    let legacy_blobs = data_dir.join(BLOBS_DIR_NAME);

    if db_path.is_file() {
        if !blobs_dir.is_dir() && legacy_blobs.is_dir() {
            move_dir_with_fallback(&legacy_blobs, &blobs_dir)?;
        }
        fs::create_dir_all(&blobs_dir)?;
        return Ok(EngineLayoutInfo {
            engine_dir,
            db_path,
            blobs_dir,
            had_existing_db: true,
            migrated_legacy: false,
        });
    }

    if legacy_db.is_file() {
        let (legacy_conn, _) = open_connection(&legacy_db)?;
        let _ = legacy_conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        drop(legacy_conn);

        let mut rollback = MigrationRollback::default();
        let migrate_res = (|| -> Result<bool, StorageConfigError> {
            ensure_dir_tracked(&engine_dir, &mut rollback)?;
            copy_file_atomic(&legacy_db, &db_path)?;
            rollback.record_file(db_path.clone());

            let (verify_conn, _) = open_connection(&db_path)?;
            drop(verify_conn);

            let mut moved_legacy_blobs = false;
            if legacy_blobs.is_dir() && !blobs_dir.exists() {
                if fs::rename(&legacy_blobs, &blobs_dir).is_ok() {
                    moved_legacy_blobs = true;
                } else {
                    copy_dir_recursive(&legacy_blobs, &blobs_dir, &mut rollback)?;
                }
            } else {
                ensure_dir_tracked(&blobs_dir, &mut rollback)?;
            }
            Ok(moved_legacy_blobs)
        })();

        let moved_legacy_blobs = match migrate_res {
            Ok(moved) => moved,
            Err(err) => {
                rollback.cleanup();
                return Err(err);
            }
        };

        if !moved_legacy_blobs && legacy_blobs.is_dir() {
            let _ = fs::remove_dir_all(&legacy_blobs);
        }
        remove_file_if_exists(&legacy_db);
        remove_file_if_exists(&data_dir.join(format!("{SQLITE_FILE_NAME}-wal")));
        remove_file_if_exists(&data_dir.join(format!("{SQLITE_FILE_NAME}-shm")));

        return Ok(EngineLayoutInfo {
            engine_dir,
            db_path,
            blobs_dir,
            had_existing_db: true,
            migrated_legacy: true,
        });
    }

    fs::create_dir_all(&blobs_dir)?;
    Ok(EngineLayoutInfo {
        engine_dir,
        db_path,
        blobs_dir,
        had_existing_db: false,
        migrated_legacy: false,
    })
}

fn move_dir_with_fallback(src: &Path, dst: &Path) -> Result<(), StorageConfigError> {
    if let Some(parent) = dst.parent() {
        fs::create_dir_all(parent)?;
    }
    if fs::rename(src, dst).is_ok() {
        return Ok(());
    }
    let mut rollback = MigrationRollback::default();
    if let Err(err) = copy_dir_recursive(src, dst, &mut rollback) {
        rollback.cleanup();
        return Err(StorageConfigError::Io(err));
    }
    fs::remove_dir_all(src)?;
    Ok(())
}

fn remove_file_if_exists(path: &Path) {
    if let Err(err) = fs::remove_file(path) {
        if err.kind() != std::io::ErrorKind::NotFound {
            eprintln!(
                "[storage_config] failed to remove legacy file {}: {err}",
                path.display()
            );
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetDataDirResult {
    pub data_dir: String,
    pub default_data_dir: String,
    pub is_custom_data_dir: bool,
    pub db_path: String,
    pub blobs_dir: String,
    pub migrated_files: usize,
    pub opened_existing: bool,
}

pub struct StorageConfigState {
    config_path: PathBuf,
    default_data_dir: PathBuf,
    persisted: Mutex<PersistedStorageConfig>,
}

impl StorageConfigState {
    pub fn load(config_dir: &Path, default_data_dir: PathBuf) -> Result<Self, StorageConfigError> {
        let config_path = config_dir.join(STORAGE_CONFIG_FILE_NAME);
        let persisted = read_config_file(&config_path)?;
        Ok(Self {
            config_path,
            default_data_dir,
            persisted: Mutex::new(persisted),
        })
    }

    pub fn config_path(&self) -> &Path {
        &self.config_path
    }

    pub fn default_data_dir(&self) -> &Path {
        &self.default_data_dir
    }

    pub fn effective_data_dir(&self) -> Result<PathBuf, StorageConfigError> {
        let guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        Ok(effective_dir_from_config(&guard, &self.default_data_dir))
    }

    pub fn saved_vault_dir(&self) -> Result<Option<String>, StorageConfigError> {
        let guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        Ok(guard.vault_dir.clone())
    }

    pub fn workspace_mirror_enabled(&self) -> Result<bool, StorageConfigError> {
        let guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        Ok(guard.workspace_mirror_enabled)
    }

    pub fn set_workspace_mirror_enabled(&self, enabled: bool) -> Result<bool, StorageConfigError> {
        let mut guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        let mut next = guard.clone();
        next.workspace_mirror_enabled = enabled;
        write_config_file(&self.config_path, &next)?;
        *guard = next;
        Ok(enabled)
    }

    pub fn mcp_settings(&self) -> Result<(bool, u16), StorageConfigError> {
        let guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        let port = if guard.mcp_port >= 1024 {
            guard.mcp_port
        } else {
            DEFAULT_MCP_PORT
        };
        Ok((guard.mcp_enabled, port))
    }

    pub fn set_mcp_settings(
        &self,
        enabled: bool,
        port: u16,
    ) -> Result<(bool, u16), StorageConfigError> {
        if port < 1024 {
            return Err(StorageConfigError::InvalidPath(
                "MCP port must be between 1024 and 65535".to_owned(),
            ));
        }
        let mut guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        let mut next = guard.clone();
        next.mcp_enabled = enabled;
        next.mcp_port = port;
        write_config_file(&self.config_path, &next)?;
        *guard = next;
        Ok((enabled, port))
    }

    pub fn set_vault_dir(&self, vault_dir: Option<&str>) -> Result<(), StorageConfigError> {
        let mut guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        let mut next = guard.clone();
        next.vault_dir = vault_dir
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned);
        write_config_file(&self.config_path, &next)?;
        *guard = next;
        Ok(())
    }

    pub fn snapshot(
        &self,
        sqlite_state: &SqliteState,
        blob_state: &BlobState,
    ) -> Result<StorageConfigSnapshot, StorageConfigError> {
        let guard = self
            .persisted
            .lock()
            .map_err(|_| StorageConfigError::LockPoisoned)?;
        let data_dir = effective_dir_from_config(&guard, &self.default_data_dir);
        let is_custom_data_dir = is_custom_dir(&guard, &self.default_data_dir);
        let db_path = sqlite_state.current_path()?;
        let blobs_dir = blob_state.read()?.info().root_dir;

        Ok(StorageConfigSnapshot {
            data_dir: data_dir.to_string_lossy().into_owned(),
            default_data_dir: self.default_data_dir.to_string_lossy().into_owned(),
            is_custom_data_dir,
            db_path,
            blobs_dir,
            vault_dir: guard.vault_dir.clone(),
            workspace_mirror_enabled: guard.workspace_mirror_enabled,
            mcp_enabled: guard.mcp_enabled,
            mcp_port: if guard.mcp_port >= 1024 {
                guard.mcp_port
            } else {
                DEFAULT_MCP_PORT
            },
        })
    }
}

/// Validates target directory, checkpoints SQLite WAL, migrates DB + blobs if requested and target
/// has no existing DB, persists `storage-config.json`, and hot-swaps live SQLite & Blob roots.
/// Lock order is strictly `config_state.persisted` -> `sqlite_state.inner` -> `blob_state`.
pub fn apply_data_dir(
    config_state: &StorageConfigState,
    sqlite_state: &SqliteState,
    blob_state: &BlobState,
    new_data_dir: Option<&str>,
    migrate_existing: bool,
) -> Result<SetDataDirResult, StorageConfigError> {
    let mut persisted = config_state
        .persisted
        .lock()
        .map_err(|_| StorageConfigError::LockPoisoned)?;

    let current_dir = effective_dir_from_config(&persisted, &config_state.default_data_dir);
    let norm_current = normalize_path_for_compare(&current_dir);
    let norm_default = normalize_path_for_compare(&config_state.default_data_dir);

    let (target_dir, norm_target, next_data_dir_field) = resolve_target_dir(
        new_data_dir,
        &config_state.default_data_dir,
        &norm_current,
        &norm_default,
    )?;

    let mut next_config = persisted.clone();
    next_config.data_dir = next_data_dir_field;

    if norm_target == norm_current {
        if *persisted != next_config {
            write_config_file(&config_state.config_path, &next_config)?;
            *persisted = next_config.clone();
        }
        let db_path = sqlite_state.current_path()?;
        let blobs_dir = blob_state.read()?.info().root_dir;
        return Ok(SetDataDirResult {
            data_dir: current_dir.to_string_lossy().into_owned(),
            default_data_dir: config_state.default_data_dir.to_string_lossy().into_owned(),
            is_custom_data_dir: is_custom_dir(&next_config, &config_state.default_data_dir),
            db_path,
            blobs_dir,
            migrated_files: 0,
            opened_existing: false,
        });
    }

    let (migrated_files, opened_existing, new_db_path, new_blobs_dir) = sqlite_state
        .swap_with_checkpoint::<_, StorageConfigError, _>(|current_db_path| {
            let mut blob_guard = blob_state.write()?;
            let source_blobs_dir = PathBuf::from(blob_guard.info().root_dir);
            let source_db_path = PathBuf::from(current_db_path);

            let prepared = prepare_target_and_persist(
                &source_db_path,
                current_db_path == ":memory:",
                &source_blobs_dir,
                &target_dir,
                migrate_existing,
                &config_state.config_path,
                &next_config,
            )?;

            let new_blobs_dir = prepared.blob_store.info().root_dir;
            let new_db_path = prepared.db_path.clone();
            *blob_guard = prepared.blob_store;
            *persisted = next_config.clone();

            Ok((
                prepared.conn,
                prepared.db_path,
                (
                    prepared.migrated_files,
                    prepared.opened_existing,
                    new_db_path,
                    new_blobs_dir,
                ),
            ))
        })?;

    Ok(SetDataDirResult {
        data_dir: target_dir.to_string_lossy().into_owned(),
        default_data_dir: config_state.default_data_dir.to_string_lossy().into_owned(),
        is_custom_data_dir: is_custom_dir(&next_config, &config_state.default_data_dir),
        db_path: new_db_path,
        blobs_dir: new_blobs_dir,
        migrated_files,
        opened_existing,
    })
}

struct PreparedSwap {
    conn: Connection,
    db_path: String,
    blob_store: BlobStore,
    migrated_files: usize,
    opened_existing: bool,
}

#[derive(Default)]
struct MigrationRollback {
    created_files: Vec<PathBuf>,
    created_dirs: Vec<PathBuf>,
}

impl MigrationRollback {
    fn record_file(&mut self, path: PathBuf) {
        self.created_files.push(path);
    }

    fn record_dir(&mut self, path: PathBuf) {
        self.created_dirs.push(path);
    }

    fn cleanup(self) {
        for file in self.created_files.into_iter().rev() {
            let _ = fs::remove_file(&file);
        }
        for dir in self.created_dirs.into_iter().rev() {
            let _ = fs::remove_dir(&dir);
        }
    }
}

fn prepare_target_and_persist(
    source_db_path: &Path,
    source_is_in_memory: bool,
    source_blobs_dir: &Path,
    target_dir: &Path,
    migrate_existing: bool,
    config_path: &Path,
    next_config: &PersistedStorageConfig,
) -> Result<PreparedSwap, StorageConfigError> {
    let (target_engine_dir, target_db_path, target_blobs_dir) = engine_paths(target_dir);
    let legacy_target_db = target_dir.join(SQLITE_FILE_NAME);
    if !target_db_path.is_file() && legacy_target_db.is_file() {
        let _ = ensure_engine_layout(target_dir)?;
    }
    let opened_existing = target_db_path.is_file();

    let mut rollback = MigrationRollback::default();
    let result = (|| -> Result<PreparedSwap, StorageConfigError> {
        ensure_dir_tracked(target_dir, &mut rollback)?;
        ensure_dir_tracked(&target_engine_dir, &mut rollback)?;
        ensure_dir_tracked(&target_blobs_dir, &mut rollback)?;

        let mut migrated_files = 0usize;
        if !opened_existing && migrate_existing {
            if !source_is_in_memory && source_db_path.is_file() {
                copy_file_atomic(source_db_path, &target_db_path)?;
                rollback.record_file(target_db_path.clone());
                migrated_files += 1;
            }
            if source_blobs_dir.is_dir() && !paths_overlap(source_blobs_dir, &target_blobs_dir) {
                migrated_files +=
                    copy_dir_recursive(source_blobs_dir, &target_blobs_dir, &mut rollback)?;
            }
            if let Some(source_engine_dir) = source_blobs_dir.parent() {
                let source_plugins_dir = source_engine_dir.join("plugins");
                let target_plugins_dir = target_engine_dir.join("plugins");
                if source_plugins_dir.is_dir()
                    && !paths_overlap(&source_plugins_dir, &target_plugins_dir)
                {
                    migrated_files += copy_dir_recursive(
                        &source_plugins_dir,
                        &target_plugins_dir,
                        &mut rollback,
                    )?;
                }
            }
        }

        let created_empty_db = !target_db_path.exists();
        let (conn, db_path) = open_connection(&target_db_path)?;
        if created_empty_db {
            rollback.record_file(target_db_path.clone());
            rollback.record_file(target_engine_dir.join(format!("{SQLITE_FILE_NAME}-wal")));
            rollback.record_file(target_engine_dir.join(format!("{SQLITE_FILE_NAME}-shm")));
        }

        let blob_store = BlobStore::open(&target_blobs_dir)?;
        write_config_file(config_path, next_config)?;

        Ok(PreparedSwap {
            conn,
            db_path,
            blob_store,
            migrated_files,
            opened_existing,
        })
    })();

    match result {
        Ok(prepared) => Ok(prepared),
        Err(err) => {
            rollback.cleanup();
            Err(err)
        }
    }
}

fn resolve_target_dir(
    new_data_dir: Option<&str>,
    default_data_dir: &Path,
    norm_current: &Path,
    norm_default: &Path,
) -> Result<(PathBuf, PathBuf, Option<String>), StorageConfigError> {
    let Some(raw) = new_data_dir else {
        if is_strict_subdirectory(norm_default, norm_current) {
            return Err(StorageConfigError::InvalidPath(
                "cannot migrate data directory into its own subdirectory".to_owned(),
            ));
        }
        return Ok((
            default_data_dir.to_path_buf(),
            norm_default.to_path_buf(),
            None,
        ));
    };

    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err(StorageConfigError::InvalidPath(
            "newDataDir must be a non-empty absolute path".to_owned(),
        ));
    }

    let raw_path = Path::new(trimmed);
    if !raw_path.is_absolute() {
        return Err(StorageConfigError::InvalidPath(
            "newDataDir must be an absolute path".to_owned(),
        ));
    }

    let norm_target = normalize_path_for_compare(raw_path);
    if is_strict_subdirectory(&norm_target, norm_current) {
        return Err(StorageConfigError::InvalidPath(
            "cannot migrate data directory into its own subdirectory".to_owned(),
        ));
    }

    if norm_target == norm_default {
        return Ok((
            default_data_dir.to_path_buf(),
            norm_default.to_path_buf(),
            None,
        ));
    }

    let stored = norm_target.to_string_lossy().into_owned();
    Ok((norm_target.clone(), norm_target, Some(stored)))
}

fn effective_dir_from_config(config: &PersistedStorageConfig, default_data_dir: &Path) -> PathBuf {
    match config.data_dir.as_deref().map(str::trim) {
        Some(custom) if !custom.is_empty() => PathBuf::from(custom),
        _ => default_data_dir.to_path_buf(),
    }
}

fn is_custom_dir(config: &PersistedStorageConfig, default_data_dir: &Path) -> bool {
    let Some(custom) = config.data_dir.as_deref().map(str::trim) else {
        return false;
    };
    if custom.is_empty() {
        return false;
    }
    normalize_path_for_compare(Path::new(custom)) != normalize_path_for_compare(default_data_dir)
}

fn is_strict_subdirectory(candidate: &Path, base: &Path) -> bool {
    candidate != base && candidate.starts_with(base)
}

fn paths_overlap(a: &Path, b: &Path) -> bool {
    let na = normalize_path_for_compare(a);
    let nb = normalize_path_for_compare(b);
    na.starts_with(&nb) || nb.starts_with(&na)
}

/// Canonicalizes the deepest existing ancestor of `path` and lexically resolves the remaining
/// suffix so symlinked roots (e.g. `/var` vs `/private/var` on macOS) and not-yet-created
/// target directories compare reliably.
pub fn normalize_path_for_compare(path: &Path) -> PathBuf {
    let mut existing = path;
    let mut suffix: Vec<Component<'_>> = Vec::new();

    while !existing.exists() {
        let Some(parent) = existing.parent() else {
            break;
        };
        if let Some(last) = existing.components().next_back() {
            suffix.push(last);
        }
        existing = parent;
    }

    let mut normalized = if existing.exists() {
        fs::canonicalize(existing).unwrap_or_else(|_| existing.to_path_buf())
    } else {
        existing.to_path_buf()
    };

    for comp in suffix.into_iter().rev() {
        match comp {
            Component::CurDir => {}
            Component::ParentDir => {
                normalized.pop();
            }
            Component::Normal(part) => normalized.push(part),
            Component::RootDir | Component::Prefix(_) => {}
        }
    }

    if normalized.exists() {
        fs::canonicalize(&normalized).unwrap_or(normalized)
    } else {
        normalized
    }
}

fn ensure_dir_tracked(dir: &Path, rollback: &mut MigrationRollback) -> Result<(), std::io::Error> {
    if dir.is_dir() {
        return Ok(());
    }
    let mut missing = Vec::new();
    let mut cursor = dir;
    while !cursor.exists() {
        missing.push(cursor.to_path_buf());
        match cursor.parent() {
            Some(parent) => cursor = parent,
            None => break,
        }
    }
    fs::create_dir_all(dir)?;
    for created in missing.into_iter().rev() {
        rollback.record_dir(created);
    }
    Ok(())
}

fn copy_dir_recursive(
    src: &Path,
    dst: &Path,
    rollback: &mut MigrationRollback,
) -> Result<usize, std::io::Error> {
    ensure_dir_tracked(dst, rollback)?;
    let mut count = 0usize;

    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let name = entry.file_name();
        if name
            .to_str()
            .is_some_and(|s| s.starts_with(BLOB_TMP_PREFIX))
        {
            continue;
        }
        let src_path = entry.path();
        let dst_path = dst.join(&name);
        let file_type = entry.file_type()?;
        if file_type.is_dir() {
            count += copy_dir_recursive(&src_path, &dst_path, rollback)?;
        } else if file_type.is_file() {
            copy_file_atomic(&src_path, &dst_path)?;
            rollback.record_file(dst_path);
            count += 1;
        }
    }

    Ok(count)
}

fn copy_file_atomic(src: &Path, dst: &Path) -> Result<(), std::io::Error> {
    let parent = dst.parent().ok_or_else(|| {
        std::io::Error::new(
            std::io::ErrorKind::InvalidInput,
            "destination file has no parent directory",
        )
    })?;
    fs::create_dir_all(parent)?;
    let seq = TMP_FILE_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp_path = parent.join(format!(".logyx-migrate-tmp-{}-{seq}", std::process::id()));

    let res = (|| -> Result<(), std::io::Error> {
        let mut reader = fs::File::open(src)?;
        let mut writer = fs::File::create(&tmp_path)?;
        std::io::copy(&mut reader, &mut writer)?;
        writer.sync_all()?;
        drop(writer);
        drop(reader);
        fs::rename(&tmp_path, dst)?;
        Ok(())
    })();

    if let Err(err) = res {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }
    Ok(())
}

fn read_config_file(path: &Path) -> Result<PersistedStorageConfig, StorageConfigError> {
    if !path.is_file() {
        return Ok(PersistedStorageConfig::default());
    }
    let raw = fs::read_to_string(path)?;
    if raw.trim().is_empty() {
        return Ok(PersistedStorageConfig::default());
    }
    let config: PersistedStorageConfig = serde_json::from_str(&raw)?;
    Ok(config)
}

fn write_config_file(
    path: &Path,
    config: &PersistedStorageConfig,
) -> Result<(), StorageConfigError> {
    let parent = path.parent().ok_or_else(|| {
        StorageConfigError::InvalidPath("config path has no parent directory".to_owned())
    })?;
    fs::create_dir_all(parent)?;
    let bytes = serde_json::to_vec_pretty(config)?;
    let seq = TMP_FILE_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp_path = parent.join(format!(".logyx-config-tmp-{}-{seq}", std::process::id()));

    let write_res = (|| -> Result<(), std::io::Error> {
        let mut file = fs::File::create(&tmp_path)?;
        file.write_all(&bytes)?;
        file.sync_all()?;
        drop(file);
        fs::rename(&tmp_path, path)?;
        Ok(())
    })();

    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(StorageConfigError::Io(err));
    }
    Ok(())
}

#[tauri::command]
pub fn storage_get_config(
    config_state: State<'_, StorageConfigState>,
    sqlite_state: State<'_, SqliteState>,
    blob_state: State<'_, BlobState>,
) -> Result<StorageConfigSnapshot, String> {
    config_state
        .snapshot(&sqlite_state, &blob_state)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn storage_pick_directory(
    app: AppHandle,
    title: Option<String>,
    default_path: Option<String>,
) -> Result<Option<String>, String> {
    let mut dialog = app.dialog().file();
    if let Some(raw_title) = title.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        dialog = dialog.set_title(raw_title);
    }
    if let Some(raw_dir) = default_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let path = Path::new(raw_dir);
        if path.is_dir() {
            dialog = dialog.set_directory(path);
        }
    }

    let (tx, rx) = mpsc::channel();
    dialog.pick_folder(move |selected| {
        let _ = tx.send(selected);
    });

    let selected = tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|e| format!("Folder picker task failed: {e}"))?
        .map_err(|_| "Folder picker dialog closed unexpectedly".to_owned())?;

    match selected {
        Some(file_path) => file_path
            .into_path()
            .map(|p| Some(p.to_string_lossy().into_owned()))
            .map_err(|e| e.to_string()),
        None => Ok(None),
    }
}

#[tauri::command]
pub fn storage_set_data_dir(
    config_state: State<'_, StorageConfigState>,
    sqlite_state: State<'_, SqliteState>,
    blob_state: State<'_, BlobState>,
    vault_state: State<'_, VaultManager>,
    new_data_dir: Option<String>,
    migrate_existing: Option<bool>,
) -> Result<SetDataDirResult, String> {
    let result = apply_data_dir(
        &config_state,
        &sqlite_state,
        &blob_state,
        new_data_dir.as_deref(),
        migrate_existing.unwrap_or(true),
    )
    .map_err(|e| e.to_string())?;

    if config_state
        .workspace_mirror_enabled()
        .map_err(|e| e.to_string())?
    {
        vault_state
            .configure(Some(&result.data_dir))
            .map_err(|e| e.to_string())?;
    }

    Ok(result)
}

#[tauri::command]
pub fn storage_set_workspace_mirror(
    config_state: State<'_, StorageConfigState>,
    vault_state: State<'_, VaultManager>,
    enabled: bool,
) -> Result<VaultStatus, String> {
    config_state
        .set_workspace_mirror_enabled(enabled)
        .map_err(|e| e.to_string())?;

    if enabled {
        let effective = config_state
            .effective_data_dir()
            .map_err(|e| e.to_string())?;
        return vault_state
            .configure(Some(&effective.to_string_lossy()))
            .map_err(|e| e.to_string());
    }

    let fallback = config_state.saved_vault_dir().map_err(|e| e.to_string())?;
    let next_vault = fallback.filter(|dir| Path::new(dir).is_dir());
    vault_state
        .configure(next_vault.as_deref())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tempfile::TempDir;

    fn setup_fixture() -> (TempDir, StorageConfigState, SqliteState, BlobState) {
        let root = TempDir::new().expect("temp root");
        let config_dir = root.path().join("config");
        let default_data = root.path().join("default_data");
        let layout = ensure_engine_layout(&default_data).expect("ensure engine layout");

        let config_state =
            StorageConfigState::load(&config_dir, default_data).expect("load config");
        let sqlite_state = SqliteState::open(&layout.db_path).expect("open sqlite");
        let blob_store = BlobStore::open(&layout.blobs_dir).expect("open blobs");
        let blob_state = BlobState::new(blob_store);

        (root, config_state, sqlite_state, blob_state)
    }

    #[test]
    fn persists_and_reloads_storage_config_json() {
        let (root, config_state, sqlite_state, blob_state) = setup_fixture();
        let snap = config_state
            .snapshot(&sqlite_state, &blob_state)
            .expect("initial snapshot");
        assert!(!snap.is_custom_data_dir);
        assert_eq!(snap.vault_dir, None);
        assert!(!snap.workspace_mirror_enabled);

        let vault_path = root.path().join("vault");
        config_state
            .set_vault_dir(Some(&vault_path.to_string_lossy()))
            .expect("persist vault dir");
        config_state
            .set_workspace_mirror_enabled(true)
            .expect("enable mirror");

        let raw = fs::read_to_string(config_state.config_path()).expect("read config json");
        let parsed: serde_json::Value = serde_json::from_str(&raw).expect("parse json");
        assert_eq!(
            parsed,
            json!({
                "dataDir": null,
                "vaultDir": vault_path.to_string_lossy(),
                "workspaceMirrorEnabled": true,
                "mcpEnabled": false,
                "mcpPort": DEFAULT_MCP_PORT,
            })
        );

        let reloaded = StorageConfigState::load(
            &root.path().join("config"),
            root.path().join("default_data"),
        )
        .expect("reload config");
        assert_eq!(
            reloaded.saved_vault_dir().expect("saved vault"),
            Some(vault_path.to_string_lossy().into_owned())
        );
        assert!(reloaded
            .workspace_mirror_enabled()
            .expect("reload mirror enabled"));
    }

    #[test]
    fn migrates_legacy_root_sqlite_and_blobs_into_dot_logyx_with_wal_checkpoint() {
        let root = TempDir::new().expect("temp root");
        let data_dir = root.path().join("legacy_ws");
        fs::create_dir_all(&data_dir).expect("create legacy dir");

        let legacy_db_path = data_dir.join(SQLITE_FILE_NAME);
        let legacy_sqlite = SqliteState::open(&legacy_db_path).expect("open legacy db");
        legacy_sqlite
            .execute(
                "CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT NOT NULL);",
                vec![],
            )
            .expect("create notes");
        legacy_sqlite
            .execute(
                "INSERT INTO notes (id, body) VALUES (?, ?);",
                vec![json!("n1"), json!("Migrated from root")],
            )
            .expect("insert note");
        drop(legacy_sqlite);

        let legacy_blobs = BlobStore::open(&data_dir.join(BLOBS_DIR_NAME)).expect("legacy blobs");
        legacy_blobs
            .put("attachments", "a/pic.png", b"img-bytes", Some("image/png"))
            .expect("put legacy blob");
        drop(legacy_blobs);

        let layout = ensure_engine_layout(&data_dir).expect("migrate legacy layout");
        assert!(layout.had_existing_db);
        assert!(layout.migrated_legacy);
        assert_eq!(
            layout.db_path,
            data_dir.join(ENGINE_DIR_NAME).join(SQLITE_FILE_NAME)
        );
        assert_eq!(
            layout.blobs_dir,
            data_dir.join(ENGINE_DIR_NAME).join(BLOBS_DIR_NAME)
        );
        assert!(!legacy_db_path.exists());
        assert!(!data_dir.join(BLOBS_DIR_NAME).exists());

        let migrated_sqlite = SqliteState::open(&layout.db_path).expect("open migrated db");
        let rows = migrated_sqlite
            .query("SELECT body FROM notes WHERE id = ?;", vec![json!("n1")])
            .expect("query migrated row");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].get("body"), Some(&json!("Migrated from root")));

        let migrated_blobs = BlobStore::open(&layout.blobs_dir).expect("open migrated blobs");
        let img = migrated_blobs.handle_uri_request("logyx-blob://attachments/a/pic.png");
        assert_eq!(img.status, 200);
        assert_eq!(img.content_type, "image/png");
        assert_eq!(img.body, b"img-bytes");

        // Second call is a clean no-op.
        let second = ensure_engine_layout(&data_dir).expect("ensure idempotent");
        assert!(second.had_existing_db);
        assert!(!second.migrated_legacy);
    }

    #[test]
    fn migrates_wal_sqlite_and_nested_blobs_including_meta_and_resets_to_default() {
        let (root, config_state, sqlite_state, blob_state) = setup_fixture();

        sqlite_state
            .execute(
                "CREATE TABLE docs (id TEXT PRIMARY KEY, title TEXT NOT NULL);",
                vec![],
            )
            .expect("create docs");
        sqlite_state
            .execute(
                "INSERT INTO docs (id, title) VALUES (?, ?);",
                vec![json!("d1"), json!("WAL-persisted doc")],
            )
            .expect("insert doc");

        {
            let store = blob_state.read().expect("read blob state");
            store
                .put(
                    "attachments",
                    "nested/dir/image.png",
                    b"png-payload",
                    Some("image/png"),
                )
                .expect("put nested blob");
            store
                .put("notes", "readme.txt", b"hello-world", None)
                .expect("put plain blob");
        }

        // Write a temp file that must be skipped during migration.
        let tmp_blob = PathBuf::from(blob_state.read().expect("read").info().root_dir)
            .join(".logyx-blob-tmp-999-0");
        fs::write(&tmp_blob, b"partial").expect("write temp blob");

        let custom_dir = root.path().join("custom/workspace_data");
        let res = apply_data_dir(
            &config_state,
            &sqlite_state,
            &blob_state,
            Some(&custom_dir.to_string_lossy()),
            true,
        )
        .expect("migrate to custom dir");

        assert!(res.is_custom_data_dir);
        assert!(!res.opened_existing);
        // 1 sqlite DB + 2 blobs + 1 .meta content-type sidecar = 4 files
        assert_eq!(res.migrated_files, 4);

        let canonical_custom = fs::canonicalize(&custom_dir).expect("canonical custom");
        let expected_engine = canonical_custom.join(ENGINE_DIR_NAME);
        assert_eq!(PathBuf::from(&res.data_dir), canonical_custom);
        assert_eq!(
            PathBuf::from(&res.db_path),
            expected_engine.join(SQLITE_FILE_NAME)
        );
        assert_eq!(
            PathBuf::from(&res.blobs_dir),
            expected_engine.join(BLOBS_DIR_NAME)
        );
        assert!(!expected_engine
            .join(BLOBS_DIR_NAME)
            .join(".logyx-blob-tmp-999-0")
            .exists());

        // Live SQLite now points to custom dir and contains migrated rows.
        let rows = sqlite_state
            .query("SELECT title FROM docs WHERE id = ?;", vec![json!("d1")])
            .expect("query migrated docs");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].get("title"), Some(&json!("WAL-persisted doc")));

        // Live BlobState now serves migrated bytes AND sidecar content-type.
        let img = blob_state.handle_uri_request("logyx-blob://attachments/nested/dir/image.png");
        assert_eq!(img.status, 200);
        assert_eq!(img.content_type, "image/png");
        assert_eq!(img.body, b"png-payload");

        let txt = blob_state.handle_uri_request("logyx-blob://notes/readme.txt");
        assert_eq!(txt.status, 200);
        assert_eq!(txt.body, b"hello-world");

        // Reloading config picks up custom data dir.
        let reloaded = StorageConfigState::load(
            &root.path().join("config"),
            root.path().join("default_data"),
        )
        .expect("reload config");
        assert_eq!(
            reloaded.effective_data_dir().expect("effective dir"),
            canonical_custom
        );

        // Resetting newDataDir = None restores defaultDataDir and opens its existing DB.
        let reset = apply_data_dir(&config_state, &sqlite_state, &blob_state, None, true)
            .expect("reset to default");
        assert!(!reset.is_custom_data_dir);
        assert!(reset.opened_existing);
        assert_eq!(reset.migrated_files, 0);
        assert_eq!(reset.data_dir, reset.default_data_dir);
    }

    #[test]
    fn opens_existing_target_db_without_overwriting() {
        let (root, config_state, sqlite_state, blob_state) = setup_fixture();

        sqlite_state
            .execute("CREATE TABLE origin (v TEXT);", vec![])
            .expect("create origin");
        sqlite_state
            .execute("INSERT INTO origin (v) VALUES (?);", vec![json!("source")])
            .expect("insert source");

        let existing_dir = root.path().join("existing_data");
        let (_, existing_db_path, existing_blobs_dir) = engine_paths(&existing_dir);
        let existing_db = SqliteState::open(&existing_db_path).expect("create existing target db");
        existing_db
            .execute("CREATE TABLE target_only (v TEXT);", vec![])
            .expect("create target_only");
        existing_db
            .execute(
                "INSERT INTO target_only (v) VALUES (?);",
                vec![json!("preserved")],
            )
            .expect("insert preserved");
        drop(existing_db);

        let existing_blobs =
            BlobStore::open(&existing_blobs_dir).expect("open existing blobs");
        existing_blobs
            .put("bucket", "keep.txt", b"existing-blob", None)
            .expect("put existing blob");
        drop(existing_blobs);

        let res = apply_data_dir(
            &config_state,
            &sqlite_state,
            &blob_state,
            Some(&existing_dir.to_string_lossy()),
            true,
        )
        .expect("switch to existing dir");

        assert!(res.opened_existing);
        assert_eq!(res.migrated_files, 0);
        assert!(res.is_custom_data_dir);

        let rows = sqlite_state
            .query("SELECT v FROM target_only;", vec![])
            .expect("query preserved rows");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].get("v"), Some(&json!("preserved")));

        let blob = blob_state.handle_uri_request("logyx-blob://bucket/keep.txt");
        assert_eq!(blob.status, 200);
        assert_eq!(blob.body, b"existing-blob");
    }

    #[test]
    fn rejects_empty_non_absolute_and_self_nested_paths_without_mutating_state() {
        let (root, config_state, sqlite_state, blob_state) = setup_fixture();
        let original_db = sqlite_state.current_path().expect("orig db");
        let original_blobs = blob_state.read().expect("orig blobs").info().root_dir;

        assert!(apply_data_dir(&config_state, &sqlite_state, &blob_state, Some(""), true).is_err());
        assert!(
            apply_data_dir(&config_state, &sqlite_state, &blob_state, Some("   "), true).is_err()
        );
        assert!(apply_data_dir(
            &config_state,
            &sqlite_state,
            &blob_state,
            Some("relative/path"),
            true
        )
        .is_err());

        let nested = root.path().join("default_data/sub/nested");
        assert!(apply_data_dir(
            &config_state,
            &sqlite_state,
            &blob_state,
            Some(&nested.to_string_lossy()),
            true
        )
        .is_err());

        // Failed migration onto a file blocker must not mutate live state or persist config.
        let blocker = root.path().join("not_a_dir");
        fs::write(&blocker, b"file").expect("write blocker");
        assert!(apply_data_dir(
            &config_state,
            &sqlite_state,
            &blob_state,
            Some(&blocker.to_string_lossy()),
            true
        )
        .is_err());

        assert_eq!(sqlite_state.current_path().expect("db unchanged"), original_db);
        assert_eq!(
            blob_state.read().expect("blobs unchanged").info().root_dir,
            original_blobs
        );
        assert!(!config_state.config_path().exists());
    }

    #[test]
    fn serializes_camel_case_ipc_payloads() {
        let snap = serde_json::to_value(StorageConfigSnapshot {
            data_dir: "/a".to_owned(),
            default_data_dir: "/b".to_owned(),
            is_custom_data_dir: true,
            db_path: "/a/.logyx/logyxcode.sqlite".to_owned(),
            blobs_dir: "/a/.logyx/blobs".to_owned(),
            vault_dir: Some("/v".to_owned()),
            workspace_mirror_enabled: true,
            mcp_enabled: true,
            mcp_port: 47321,
        })
        .expect("serialize snapshot");
        assert_eq!(
            snap,
            json!({
                "dataDir": "/a",
                "defaultDataDir": "/b",
                "isCustomDataDir": true,
                "dbPath": "/a/.logyx/logyxcode.sqlite",
                "blobsDir": "/a/.logyx/blobs",
                "vaultDir": "/v",
                "workspaceMirrorEnabled": true,
                "mcpEnabled": true,
                "mcpPort": 47321,
            })
        );

        let set_res = serde_json::to_value(SetDataDirResult {
            data_dir: "/a".to_owned(),
            default_data_dir: "/b".to_owned(),
            is_custom_data_dir: true,
            db_path: "/a/logyxcode.sqlite".to_owned(),
            blobs_dir: "/a/blobs".to_owned(),
            migrated_files: 3,
            opened_existing: false,
        })
        .expect("serialize set result");
        assert_eq!(
            set_res,
            json!({
                "dataDir": "/a",
                "defaultDataDir": "/b",
                "isCustomDataDir": true,
                "dbPath": "/a/logyxcode.sqlite",
                "blobsDir": "/a/blobs",
                "migratedFiles": 3,
                "openedExisting": false,
            })
        );
    }

    #[test]
    fn persists_mcp_settings_with_legacy_defaults() {
        let root = tempfile::tempdir().expect("tempdir");
        let cfg_dir = root.path().join("cfg");
        let data_dir = root.path().join("data");
        fs::create_dir_all(&cfg_dir).expect("create cfg dir");

        // Legacy file without mcpEnabled / mcpPort should default safely to false / 47321.
        fs::write(
            cfg_dir.join(STORAGE_CONFIG_FILE_NAME),
            r#"{"workspaceMirrorEnabled":true}"#,
        )
        .expect("write legacy config");

        let state = StorageConfigState::load(&cfg_dir, data_dir.clone()).expect("load legacy");
        assert_eq!(state.mcp_settings().expect("defaults"), (false, DEFAULT_MCP_PORT));

        assert!(state.set_mcp_settings(true, 80).is_err());
        assert_eq!(
            state.set_mcp_settings(true, 48123).expect("persist mcp settings"),
            (true, 48123)
        );

        let reloaded = StorageConfigState::load(&cfg_dir, data_dir).expect("reload");
        assert_eq!(reloaded.mcp_settings().expect("reloaded settings"), (true, 48123));
        assert!(reloaded.workspace_mirror_enabled().expect("mirror preserved"));
    }

    #[test]
    fn migrates_plugins_dir_on_data_dir_change() {
        let root = tempfile::tempdir().expect("tempdir");
        let cfg_dir = root.path().join("cfg");
        let default_data = root.path().join("default_data");
        let layout = ensure_engine_layout(&default_data).expect("ensure layout");
        let sqlite_state = SqliteState::open(&layout.db_path).expect("open sqlite");
        let blob_state = BlobState::new(BlobStore::open(&layout.blobs_dir).expect("open blobs"));
        let config_state = StorageConfigState::load(&cfg_dir, default_data.clone()).expect("load");

        let plugin_dir = layout.engine_dir.join("plugins").join("community.demo");
        fs::create_dir_all(&plugin_dir).expect("mkdir plugin");
        fs::write(plugin_dir.join("manifest.json"), r#"{"id":"community.demo"}"#)
            .expect("write manifest");
        fs::write(plugin_dir.join("entry.js"), "export default {};").expect("write entry");

        let custom_dir = root.path().join("custom_data");
        let _ = apply_data_dir(
            &config_state,
            &sqlite_state,
            &blob_state,
            Some(&custom_dir.to_string_lossy()),
            true,
        )
        .expect("migrate data dir");

        let migrated_plugin = custom_dir
            .join(ENGINE_DIR_NAME)
            .join("plugins")
            .join("community.demo");
        assert!(migrated_plugin.join("manifest.json").is_file());
        assert!(migrated_plugin.join("entry.js").is_file());
    }
}
