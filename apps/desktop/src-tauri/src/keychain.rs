use std::collections::HashMap;
use std::sync::Mutex;

use rand::rngs::OsRng;
use rand::RngCore;
use tauri::State;
use thiserror::Error;

pub const KEYCHAIN_SERVICE: &str = "dev.logyxcode.desktop";
pub const DEFAULT_MASTER_KEY_ACCOUNT: &str = "master-encryption-key";

#[derive(Debug, Error)]
pub enum KeychainError {
    #[error("Invalid keychain account: {0}")]
    InvalidAccount(String),
    #[error("Keychain backend error: {0}")]
    Backend(String),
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

pub struct KeychainState {
    service: String,
    backend: Box<dyn KeychainBackend>,
    master_key_lock: Mutex<()>,
}

impl KeychainState {
    pub fn new(service: impl Into<String>, backend: Box<dyn KeychainBackend>) -> Self {
        Self {
            service: service.into(),
            backend,
            master_key_lock: Mutex::new(()),
        }
    }

    pub fn in_memory(service: impl Into<String>) -> Self {
        Self::new(service, Box::new(InMemoryKeychainBackend::default()))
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

    pub fn set(&self, account: &str, secret: &str) -> Result<(), KeychainError> {
        validate_account(account)?;
        self.backend.set(&self.service, account, secret)
    }

    pub fn get(&self, account: &str) -> Result<Option<String>, KeychainError> {
        validate_account(account)?;
        self.backend.get(&self.service, account)
    }

    pub fn delete(&self, account: &str) -> Result<bool, KeychainError> {
        validate_account(account)?;
        self.backend.delete(&self.service, account)
    }

    pub fn get_or_create_master_key(&self, account: Option<&str>) -> Result<String, KeychainError> {
        let resolved_account = account.unwrap_or(DEFAULT_MASTER_KEY_ACCOUNT);
        validate_account(resolved_account)?;

        let _guard = self
            .master_key_lock
            .lock()
            .map_err(|_| KeychainError::LockPoisoned)?;

        if let Some(existing) = self.backend.get(&self.service, resolved_account)? {
            if !is_valid_master_key_hex(&existing) {
                return Err(KeychainError::InvalidMasterKey);
            }
            return Ok(existing.to_ascii_lowercase());
        }

        let generated = generate_master_key_hex();
        self.backend
            .set(&self.service, resolved_account, &generated)?;
        Ok(generated)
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
pub fn keychain_set(
    state: State<'_, KeychainState>,
    account: String,
    secret: String,
) -> Result<(), String> {
    state.set(&account, &secret).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn keychain_get(
    state: State<'_, KeychainState>,
    account: String,
) -> Result<Option<String>, String> {
    state.get(&account).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn keychain_delete(
    state: State<'_, KeychainState>,
    account: String,
) -> Result<bool, String> {
    state.delete(&account).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn keychain_get_or_create_master_key(
    state: State<'_, KeychainState>,
    account: Option<String>,
) -> Result<String, String> {
    state
        .get_or_create_master_key(account.as_deref())
        .map_err(|e| e.to_string())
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
}
