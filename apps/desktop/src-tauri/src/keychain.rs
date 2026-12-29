use std::collections::{BTreeMap, HashMap};
use std::fs::{self, OpenOptions};
use std::io::Write;
#[cfg(unix)]
use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use tauri::State;
use thiserror::Error;

pub const KEYCHAIN_SERVICE: &str = "dev.logyxcode.desktop";
pub const DEFAULT_MASTER_KEY_ACCOUNT: &str = "master-encryption-key";
pub const KEYSTORE_FILE_NAME: &str = "keystore.json";

const KEYSTORE_VERSION: u32 = 1;
static KEYSTORE_TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Error)]
pub enum KeychainError {
    #[error("Invalid keychain account: {0}")]
    InvalidAccount(String),
    #[error("Keychain backend error: {0}")]
    Backend(String),
    #[error("Keystore IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Keystore JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Stored master key is invalid: expected 64 hex characters")]
    InvalidMasterKey,
    #[error("Keychain mutex poisoned")]
    LockPoisoned,
}

pub trait KeychainBackend: Send + Sync {
    fn set(&self, service: &str, account: &str, secret: &str) -> Result<(), KeychainError>;
    fn get(&self, service: &str, account: &str) -> Result<Option<String>, KeychainError>;
    fn delete(&self, service: &str, account: &str) -> Result<bool, KeychainError>;
}

#[derive(Default)]
pub struct InMemoryKeychainBackend {
    entries: Mutex<HashMap<(String, String), String>>,
}

impl KeychainBackend for InMemoryKeychainBackend {
    fn set(&self, service: &str, account: &str, secret: &str) -> Result<(), KeychainError> {
        let mut map = self
            .entries
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        map.insert((service.to_owned(), account.to_owned()), secret.to_owned());
        Ok(())
    }

    fn get(&self, service: &str, account: &str) -> Result<Option<String>, KeychainError> {
        let map = self
            .entries
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        Ok(map
            .get(&(service.to_owned(), account.to_owned()))
            .cloned())
    }

    fn delete(&self, service: &str, account: &str) -> Result<bool, KeychainError> {
        let mut map = self
            .entries
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        Ok(map
            .remove(&(service.to_owned(), account.to_owned()))
            .is_some())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedKeystore {
    #[serde(default = "default_keystore_version")]
    version: u32,
    #[serde(default)]
    entries: BTreeMap<String, BTreeMap<String, String>>,
}

fn default_keystore_version() -> u32 {
    KEYSTORE_VERSION
}

impl Default for PersistedKeystore {
    fn default() -> Self {
        Self {
            version: KEYSTORE_VERSION,
            entries: BTreeMap::new(),
        }
    }
}

pub struct FileKeychainBackend {
    path: PathBuf,
    entries: Mutex<BTreeMap<String, BTreeMap<String, String>>>,
}

impl FileKeychainBackend {
    pub fn open(path: PathBuf) -> Result<Self, KeychainError> {
        let entries = if path.is_file() {
            let raw = fs::read_to_string(&path)?;
            if raw.trim().is_empty() {
                BTreeMap::new()
            } else {
                let parsed: PersistedKeystore = serde_json::from_str(&raw)?;
                parsed.entries
            }
        } else {
            BTreeMap::new()
        };
        Ok(Self {
            path,
            entries: Mutex::new(entries),
        })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    fn persist(&self, entries: &BTreeMap<String, BTreeMap<String, String>>) -> Result<(), KeychainError> {
        let parent = self.path.parent().ok_or_else(|| {
            KeychainError::Backend("keystore path has no parent directory".to_owned())
        })?;
        fs::create_dir_all(parent)?;

        let payload = PersistedKeystore {
            version: KEYSTORE_VERSION,
            entries: entries.clone(),
        };
        let bytes = serde_json::to_vec_pretty(&payload)?;
        let seq = KEYSTORE_TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let tmp_path = parent.join(format!(".logyx-keystore-tmp-{}-{seq}", std::process::id()));

        let write_res = (|| -> Result<(), std::io::Error> {
            let mut opts = OpenOptions::new();
            opts.write(true).create_new(true);
            #[cfg(unix)]
            opts.mode(0o600);
            let mut file = opts.open(&tmp_path)?;
            file.write_all(&bytes)?;
            #[cfg(unix)]
            fs::set_permissions(&tmp_path, fs::Permissions::from_mode(0o600))?;
            file.sync_all()?;
            drop(file);
            fs::rename(&tmp_path, &self.path)?;
            Ok(())
        })();

        if let Err(err) = write_res {
            let _ = fs::remove_file(&tmp_path);
            return Err(KeychainError::Io(err));
        }
        Ok(())
    }
}

impl KeychainBackend for FileKeychainBackend {
    fn set(&self, service: &str, account: &str, secret: &str) -> Result<(), KeychainError> {
        let mut guard = self
            .entries
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        let mut next = guard.clone();
        next.entry(service.to_owned())
            .or_default()
            .insert(account.to_owned(), secret.to_owned());
        self.persist(&next)?;
        *guard = next;
        Ok(())
    }

    fn get(&self, service: &str, account: &str) -> Result<Option<String>, KeychainError> {
        let guard = self
            .entries
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        Ok(guard
            .get(service)
            .and_then(|accounts| accounts.get(account))
            .cloned())
    }

    fn delete(&self, service: &str, account: &str) -> Result<bool, KeychainError> {
        let mut guard = self
            .entries
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        let exists = guard
            .get(service)
            .is_some_and(|accounts| accounts.contains_key(account));
        if !exists {
            return Ok(false);
        }
        let mut next = guard.clone();
        if let Some(accounts) = next.get_mut(service) {
            accounts.remove(account);
            if accounts.is_empty() {
                next.remove(service);
            }
        }
        self.persist(&next)?;
        *guard = next;
        Ok(true)
    }
}

#[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
pub struct OsKeychainBackend;

#[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
impl KeychainBackend for OsKeychainBackend {
    fn set(&self, service: &str, account: &str, secret: &str) -> Result<(), KeychainError> {
        let entry = keyring::Entry::new(service, account)
            .map_err(|e| KeychainError::Backend(e.to_string()))?;
        entry
            .set_password(secret)
            .map_err(|e| KeychainError::Backend(e.to_string()))
    }

    fn get(&self, service: &str, account: &str) -> Result<Option<String>, KeychainError> {
        let entry = keyring::Entry::new(service, account)
            .map_err(|e| KeychainError::Backend(e.to_string()))?;
        match entry.get_password() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(err) => Err(KeychainError::Backend(err.to_string())),
        }
    }

    fn delete(&self, service: &str, account: &str) -> Result<bool, KeychainError> {
        let entry = keyring::Entry::new(service, account)
            .map_err(|e| KeychainError::Backend(e.to_string()))?;
        match entry.delete_credential() {
            Ok(()) => Ok(true),
            Err(keyring::Error::NoEntry) => Ok(false),
            Err(err) => Err(KeychainError::Backend(err.to_string())),
        }
    }
}

struct KeychainInner {
    service: String,
    backend: Box<dyn KeychainBackend>,
    cache: Mutex<HashMap<String, Option<String>>>,
    legacy_migrator: Option<Box<dyn KeychainBackend>>,
    legacy_migrated: Mutex<bool>,
    master_key_lock: Mutex<()>,
}

#[derive(Clone)]
pub struct KeychainState {
    inner: Arc<KeychainInner>,
}

impl KeychainState {
    pub fn new(service: impl Into<String>, backend: Box<dyn KeychainBackend>) -> Self {
        Self {
            inner: Arc::new(KeychainInner {
                service: service.into(),
                backend,
                cache: Mutex::new(HashMap::new()),
                legacy_migrator: None,
                legacy_migrated: Mutex::new(false),
                master_key_lock: Mutex::new(()),
            }),
        }
    }

    pub fn in_memory(service: impl Into<String>) -> Self {
        Self::new(service, Box::new(InMemoryKeychainBackend::default()))
    }

    pub fn file(service: impl Into<String>, path: PathBuf) -> Result<Self, KeychainError> {
        let backend = FileKeychainBackend::open(path)?;
        Ok(Self::new(service, Box::new(backend)))
    }

    pub fn with_legacy_migrator(mut self, legacy: Box<dyn KeychainBackend>) -> Self {
        if let Some(inner) = Arc::get_mut(&mut self.inner) {
            inner.legacy_migrator = Some(legacy);
        }
        self
    }

    pub fn from_env(service: impl Into<String>) -> Self {
        if std::env::var("LOGYX_KEYCHAIN_BACKEND").as_deref() == Ok("memory") {
            return Self::in_memory(service);
        }
        #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
        {
            Self::new(service, Box::new(OsKeychainBackend))
        }
        #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
        {
            Self::in_memory(service)
        }
    }

    pub fn from_env_with_dir(
        service: impl Into<String>,
        config_dir: &Path,
        has_existing_db: bool,
    ) -> Result<Self, KeychainError> {
        let _ = has_existing_db;
        match std::env::var("LOGYX_KEYCHAIN_BACKEND").as_deref() {
            Ok("memory") => return Ok(Self::in_memory(service)),
            Ok("file") => return Self::file(service, config_dir.join(KEYSTORE_FILE_NAME)),
            Ok("os") => {
                #[cfg(any(target_os = "macos", target_os = "windows", target_os = "linux"))]
                {
                    return Ok(Self::new(service, Box::new(OsKeychainBackend)));
                }
                #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
                {
                    return Ok(Self::in_memory(service));
                }
            }
            _ => {}
        }

        #[cfg(target_os = "windows")]
        {
            Ok(Self::new(service, Box::new(OsKeychainBackend)))
        }

        #[cfg(not(target_os = "windows"))]
        {
            let keystore_path = config_dir.join(KEYSTORE_FILE_NAME);
            #[cfg(target_os = "macos")]
            let needs_legacy_migration = !keystore_path.is_file() && has_existing_db;
            #[allow(unused_mut)]
            let mut state = Self::file(service, keystore_path)?;
            #[cfg(target_os = "macos")]
            if needs_legacy_migration {
                state = state.with_legacy_migrator(Box::new(OsKeychainBackend));
            }
            Ok(state)
        }
    }

    pub fn set(&self, account: &str, secret: &str) -> Result<(), KeychainError> {
        validate_account(account)?;
        let res = self
            .inner
            .backend
            .set(&self.inner.service, account, secret);
        let mut cache = self
            .inner
            .cache
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        if res.is_ok() {
            cache.insert(account.to_owned(), Some(secret.to_owned()));
        } else {
            cache.remove(account);
        }
        res
    }

    pub fn get(&self, account: &str) -> Result<Option<String>, KeychainError> {
        validate_account(account)?;
        {
            let cache = self
                .inner
                .cache
                .lock()
                .map_err(|_| KeychainError::LockPoisoned)?;
            if let Some(cached) = cache.get(account) {
                return Ok(cached.clone());
            }
        }
        let fetched = self.inner.backend.get(&self.inner.service, account)?;
        let mut cache = self
            .inner
            .cache
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        cache.insert(account.to_owned(), fetched.clone());
        Ok(fetched)
    }

    pub fn delete(&self, account: &str) -> Result<bool, KeychainError> {
        validate_account(account)?;
        let res = self.inner.backend.delete(&self.inner.service, account);
        let mut cache = self
            .inner
            .cache
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        if res.is_ok() {
            cache.insert(account.to_owned(), None);
        } else {
            cache.remove(account);
        }
        res
    }

    pub fn get_or_create_master_key(&self, account: Option<&str>) -> Result<String, KeychainError> {
        let resolved_account = account.unwrap_or(DEFAULT_MASTER_KEY_ACCOUNT);
        validate_account(resolved_account)?;

        let _guard = self
            .inner
            .master_key_lock
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;

        if let Some(existing) = self.get(resolved_account)? {
            if !is_valid_master_key_hex(&existing) {
                return Err(KeychainError::InvalidMasterKey);
            }
            return Ok(existing.to_ascii_lowercase());
        }

        if resolved_account == DEFAULT_MASTER_KEY_ACCOUNT {
            if let Some(migrated_key) = self.try_migrate_legacy_master_key(resolved_account)? {
                return Ok(migrated_key);
            }
        }

        let generated = generate_master_key_hex();
        self.set(resolved_account, &generated)?;
        Ok(generated)
    }

    fn try_migrate_legacy_master_key(
        &self,
        account: &str,
    ) -> Result<Option<String>, KeychainError> {
        let Some(ref legacy) = self.inner.legacy_migrator else {
            return Ok(None);
        };
        let mut migrated = self
            .inner
            .legacy_migrated
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;
        if *migrated {
            return Ok(None);
        }
        *migrated = true;
        drop(migrated);

        match legacy.get(&self.inner.service, account) {
            Ok(Some(existing)) => {
                if !is_valid_master_key_hex(&existing) {
                    return Err(KeychainError::InvalidMasterKey);
                }
                let normalized = existing.to_ascii_lowercase();
                self.set(account, &normalized)?;
                Ok(Some(normalized))
            }
            Ok(None) => Ok(None),
            Err(err) => Err(KeychainError::Backend(format!(
                "Allow macOS Keychain access once to migrate your existing local encryption key into the passwordless keystore: {err}"
            ))),
        }
    }
}

fn validate_account(account: &str) -> Result<(), KeychainError> {
    if account.trim().is_empty() || account.contains('\0') {
        return Err(KeychainError::InvalidAccount(
            "account must be non-empty without null bytes".to_owned(),
        ));
    }
    Ok(())
}

fn is_valid_master_key_hex(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|b| b.is_ascii_hexdigit())
}

fn generate_master_key_hex() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

#[tauri::command]
pub async fn keychain_set(
    state: State<'_, KeychainState>,
    account: String,
    secret: String,
) -> Result<(), String> {
    let keychain = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        keychain.set(&account, &secret).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Keychain task failed: {e}"))?
}

#[tauri::command]
pub async fn keychain_get(
    state: State<'_, KeychainState>,
    account: String,
) -> Result<Option<String>, String> {
    let keychain = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        keychain.get(&account).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Keychain task failed: {e}"))?
}

#[tauri::command]
pub async fn keychain_delete(
    state: State<'_, KeychainState>,
    account: String,
) -> Result<bool, String> {
    let keychain = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        keychain.delete(&account).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Keychain task failed: {e}"))?
}

#[tauri::command]
pub async fn keychain_get_or_create_master_key(
    state: State<'_, KeychainState>,
    account: Option<String>,
) -> Result<String, String> {
    let keychain = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        keychain
            .get_or_create_master_key(account.as_deref())
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("Keychain task failed: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn set_get_delete_roundtrip_with_in_memory_backend() {
        let state = KeychainState::in_memory(KEYCHAIN_SERVICE);
        assert_eq!(state.get("auth-token").expect("get missing"), None);
        assert!(!state.delete("auth-token").expect("delete missing"));

        state
            .set("auth-token", "secret-123")
            .expect("set auth token");
        assert_eq!(
            state.get("auth-token").expect("get existing"),
            Some("secret-123".to_owned())
        );

        assert!(state.delete("auth-token").expect("delete existing"));
        assert_eq!(state.get("auth-token").expect("get deleted"), None);
    }

    #[test]
    fn generates_and_persists_32_byte_hex_master_key() {
        let state = KeychainState::in_memory(KEYCHAIN_SERVICE);
        let first = state
            .get_or_create_master_key(None)
            .expect("create master key");
        assert_eq!(first.len(), 64);
        assert!(first
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)));

        let second = state
            .get_or_create_master_key(Some(DEFAULT_MASTER_KEY_ACCOUNT))
            .expect("reuse master key");
        assert_eq!(first, second);

        let custom = state
            .get_or_create_master_key(Some("workspace-key-2"))
            .expect("create custom key");
        assert_eq!(custom.len(), 64);
        assert_ne!(custom, first);
    }

    #[test]
    fn rejects_invalid_account_and_corrupted_master_key() {
        let state = KeychainState::in_memory(KEYCHAIN_SERVICE);
        assert!(matches!(
            state.set("   ", "secret"),
            Err(KeychainError::InvalidAccount(_))
        ));
        assert!(matches!(
            state.get("bad\0account"),
            Err(KeychainError::InvalidAccount(_))
        ));

        state
            .set(DEFAULT_MASTER_KEY_ACCOUNT, "not-hex")
            .expect("seed corrupted key");
        assert!(matches!(
            state.get_or_create_master_key(None),
            Err(KeychainError::InvalidMasterKey)
        ));
    }

    #[test]
    fn file_backend_persists_with_0600_and_reloads() {
        let dir = tempfile::TempDir::new().expect("temp dir");
        let keystore_path = dir.path().join(KEYSTORE_FILE_NAME);

        let backend = FileKeychainBackend::open(keystore_path.clone()).expect("open keystore");
        assert!(!keystore_path.exists());
        assert_eq!(backend.get(KEYCHAIN_SERVICE, "token").expect("get empty"), None);

        backend
            .set(KEYCHAIN_SERVICE, "token", "secret-value")
            .expect("set token");
        assert!(keystore_path.is_file());

        #[cfg(unix)]
        {
            let mode = fs::metadata(&keystore_path)
                .expect("metadata")
                .permissions()
                .mode()
                & 0o777;
            assert_eq!(mode, 0o600);
        }

        let reloaded = FileKeychainBackend::open(keystore_path.clone()).expect("reload keystore");
        assert_eq!(
            reloaded.get(KEYCHAIN_SERVICE, "token").expect("get reloaded"),
            Some("secret-value".to_owned())
        );

        assert!(reloaded.delete(KEYCHAIN_SERVICE, "token").expect("delete token"));
        let after_delete =
            FileKeychainBackend::open(keystore_path).expect("reload after delete");
        assert_eq!(
            after_delete
                .get(KEYCHAIN_SERVICE, "token")
                .expect("get deleted"),
            None
        );
    }

    struct CountingLegacyBackend {
        secret: Option<String>,
        calls: std::sync::Arc<std::sync::atomic::AtomicUsize>,
    }

    impl KeychainBackend for CountingLegacyBackend {
        fn set(&self, _service: &str, _account: &str, _secret: &str) -> Result<(), KeychainError> {
            Err(KeychainError::Backend("legacy backend is read-only".to_owned()))
        }

        fn get(&self, _service: &str, _account: &str) -> Result<Option<String>, KeychainError> {
            self.calls.fetch_add(1, Ordering::SeqCst);
            Ok(self.secret.clone())
        }

        fn delete(&self, _service: &str, _account: &str) -> Result<bool, KeychainError> {
            Ok(false)
        }
    }

    #[test]
    fn migrates_existing_master_key_once_from_legacy_backend_to_file() {
        let dir = tempfile::TempDir::new().expect("temp dir");
        let keystore_path = dir.path().join(KEYSTORE_FILE_NAME);
        let legacy_key = "0123456789ABCDEF0123456789abcdef0123456789abcdef0123456789abcdef";
        let calls = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));

        let state = KeychainState::file(KEYCHAIN_SERVICE, keystore_path.clone())
            .expect("open file state")
            .with_legacy_migrator(Box::new(CountingLegacyBackend {
                secret: Some(legacy_key.to_owned()),
                calls: calls.clone(),
            }));

        let migrated = state
            .get_or_create_master_key(None)
            .expect("migrate master key");
        assert_eq!(migrated, legacy_key.to_ascii_lowercase());
        assert_eq!(calls.load(Ordering::SeqCst), 1);

        let reloaded_calls = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let reloaded = KeychainState::file(KEYCHAIN_SERVICE, keystore_path)
            .expect("reload file state")
            .with_legacy_migrator(Box::new(CountingLegacyBackend {
                secret: None,
                calls: reloaded_calls.clone(),
            }));
        assert_eq!(
            reloaded.get_or_create_master_key(None).expect("reuse migrated key"),
            legacy_key.to_ascii_lowercase()
        );
        assert_eq!(reloaded_calls.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn skips_legacy_backend_when_key_already_in_file_backend() {
        let dir = tempfile::TempDir::new().expect("temp dir");
        let keystore_path = dir.path().join(KEYSTORE_FILE_NAME);
        let existing_key = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        let calls = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));

        let seed = KeychainState::file(KEYCHAIN_SERVICE, keystore_path.clone())
            .expect("open seed state");
        seed.set(DEFAULT_MASTER_KEY_ACCOUNT, existing_key)
            .expect("seed existing key");

        let state = KeychainState::file(KEYCHAIN_SERVICE, keystore_path)
            .expect("open state")
            .with_legacy_migrator(Box::new(CountingLegacyBackend {
                secret: Some("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb".to_owned()),
                calls: calls.clone(),
            }));

        assert_eq!(
            state.get_or_create_master_key(None).expect("read existing key"),
            existing_key
        );
        assert_eq!(calls.load(Ordering::SeqCst), 0);
    }

    struct CountingReadWriteBackend {
        entries: Mutex<HashMap<(String, String), String>>,
        get_calls: std::sync::Arc<std::sync::atomic::AtomicUsize>,
    }

    impl KeychainBackend for CountingReadWriteBackend {
        fn set(&self, service: &str, account: &str, secret: &str) -> Result<(), KeychainError> {
            let mut map = self
                .entries
                .lock()
                .map_err(|_| KeychainError::LockPoisoned)?;
            map.insert((service.to_owned(), account.to_owned()), secret.to_owned());
            Ok(())
        }

        fn get(&self, service: &str, account: &str) -> Result<Option<String>, KeychainError> {
            self.get_calls.fetch_add(1, Ordering::SeqCst);
            let map = self
                .entries
                .lock()
                .map_err(|_| KeychainError::LockPoisoned)?;
            Ok(map.get(&(service.to_owned(), account.to_owned())).cloned())
        }

        fn delete(&self, service: &str, account: &str) -> Result<bool, KeychainError> {
            let mut map = self
                .entries
                .lock()
                .map_err(|_| KeychainError::LockPoisoned)?;
            Ok(map
                .remove(&(service.to_owned(), account.to_owned()))
                .is_some())
        }
    }

    #[test]
    fn caches_reads_in_memory_and_updates_on_set_and_delete() {
        let get_calls = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let mut seeded = HashMap::new();
        seeded.insert(
            (KEYCHAIN_SERVICE.to_owned(), "sync-token".to_owned()),
            "tok_v1".to_owned(),
        );
        let state = KeychainState::new(
            KEYCHAIN_SERVICE,
            Box::new(CountingReadWriteBackend {
                entries: Mutex::new(seeded),
                get_calls: get_calls.clone(),
            }),
        );

        for _ in 0..10 {
            assert_eq!(state.get("sync-token").expect("get cached"), Some("tok_v1".to_owned()));
        }
        assert_eq!(get_calls.load(Ordering::SeqCst), 1);

        state.set("sync-token", "tok_v2").expect("set updated");
        assert_eq!(state.get("sync-token").expect("get updated"), Some("tok_v2".to_owned()));
        assert_eq!(get_calls.load(Ordering::SeqCst), 1);

        assert!(state.delete("sync-token").expect("delete token"));
        assert_eq!(state.get("sync-token").expect("get deleted"), None);
        assert_eq!(get_calls.load(Ordering::SeqCst), 1);

        let mk1 = state.get_or_create_master_key(None).expect("create master key");
        let mk2 = state.get_or_create_master_key(None).expect("reuse cached master key");
        assert_eq!(mk1, mk2);
        assert_eq!(get_calls.load(Ordering::SeqCst), 2);
    }
}
