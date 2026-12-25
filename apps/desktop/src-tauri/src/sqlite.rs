use std::fs;
use std::path::Path;
use std::sync::Mutex;

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::Serialize;
use serde_json::{Map as JsonMap, Number as JsonNumber, Value as JsonValue};
use tauri::State;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum SqliteError {
    #[error("SQLite error: {0}")]
    Db(#[from] rusqlite::Error),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Invalid SQLite parameter: {0}")]
    InvalidParam(String),
    #[error("SQLite mutex poisoned")]
    LockPoisoned,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteExecuteResult {
    pub changes: usize,
    pub last_insert_rowid: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteInfo {
    pub db_path: String,
    pub journal_mode: String,
    pub foreign_keys: bool,
}

pub struct SqliteState {
    db_path: String,
    conn: Mutex<Connection>,
}

impl SqliteState {
    pub fn open(path: &Path) -> Result<Self, SqliteError> {
        if let Some(parent) = path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)?;
            }
        }
        let conn = Connection::open(path)?;
        configure_connection(&conn, false)?;
        Ok(Self {
            db_path: path.to_string_lossy().into_owned(),
            conn: Mutex::new(conn),
        })
    }

    pub fn open_in_memory() -> Result<Self, SqliteError> {
        let conn = Connection::open_in_memory()?;
        configure_connection(&conn, true)?;
        Ok(Self {
            db_path: ":memory:".to_owned(),
            conn: Mutex::new(conn),
        })
    }

    pub fn query(
        &self,
        sql: &str,
        params: Vec<JsonValue>,
    ) -> Result<Vec<JsonMap<String, JsonValue>>, SqliteError> {
        let sql_params = convert_params(params)?;
        let conn = self.conn.lock().map_err(|_| SqliteError::LockPoisoned)?;
        let mut stmt = conn.prepare(sql)?;
        let column_names: Vec<String> = stmt
            .column_names()
            .into_iter()
            .map(ToOwned::to_owned)
            .collect();

        let rows = stmt.query_map(params_from_iter(sql_params), |row| {
            let mut map = JsonMap::with_capacity(column_names.len());
            for (idx, name) in column_names.iter().enumerate() {
                let value = row.get_ref(idx)?;
                map.insert(name.clone(), sql_ref_to_json(value));
            }
            Ok(map)
        })?;

        let mut results = Vec::new();
        for row in rows {
            results.push(row?);
        }
        Ok(results)
    }

    pub fn execute(
        &self,
        sql: &str,
        params: Vec<JsonValue>,
    ) -> Result<SqliteExecuteResult, SqliteError> {
        let sql_params = convert_params(params)?;
        let conn = self.conn.lock().map_err(|_| SqliteError::LockPoisoned)?;
        let changes = conn.execute(sql, params_from_iter(sql_params))?;
        let last_insert_rowid = conn.last_insert_rowid();
        Ok(SqliteExecuteResult {
            changes,
            last_insert_rowid,
        })
    }

    pub fn begin(&self) -> Result<(), SqliteError> {
        let conn = self.conn.lock().map_err(|_| SqliteError::LockPoisoned)?;
        conn.execute_batch("BEGIN IMMEDIATE;")?;
        Ok(())
    }

    pub fn commit(&self) -> Result<(), SqliteError> {
        let conn = self.conn.lock().map_err(|_| SqliteError::LockPoisoned)?;
        conn.execute_batch("COMMIT;")?;
        Ok(())
    }

    pub fn rollback(&self) -> Result<(), SqliteError> {
        let conn = self.conn.lock().map_err(|_| SqliteError::LockPoisoned)?;
        conn.execute_batch("ROLLBACK;")?;
        Ok(())
    }

    pub fn info(&self) -> Result<SqliteInfo, SqliteError> {
        let conn = self.conn.lock().map_err(|_| SqliteError::LockPoisoned)?;
        let journal_mode: String = conn.query_row("PRAGMA journal_mode;", [], |row| row.get(0))?;
        let foreign_keys_int: i64 =
            conn.query_row("PRAGMA foreign_keys;", [], |row| row.get(0))?;
        Ok(SqliteInfo {
            db_path: self.db_path.clone(),
            journal_mode,
            foreign_keys: foreign_keys_int != 0,
        })
    }
}

fn configure_connection(conn: &Connection, is_in_memory: bool) -> Result<(), SqliteError> {
    conn.execute_batch("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;")?;
    if let Err(err) = conn.query_row("PRAGMA journal_mode = WAL;", [], |row| {
        row.get::<_, String>(0)
    }) {
        if !is_in_memory {
            return Err(SqliteError::Db(err));
        }
    }
    Ok(())
}

fn convert_params(params: Vec<JsonValue>) -> Result<Vec<SqlValue>, SqliteError> {
    params.into_iter().map(json_to_sql).collect()
}

pub fn json_to_sql(value: JsonValue) -> Result<SqlValue, SqliteError> {
    match value {
        JsonValue::Null => Ok(SqlValue::Null),
        JsonValue::Bool(b) => Ok(SqlValue::Integer(i64::from(b))),
        JsonValue::Number(num) => json_number_to_sql(num),
        JsonValue::String(s) => Ok(SqlValue::Text(s)),
        JsonValue::Array(items) => json_array_to_blob(items),
        JsonValue::Object(_) => Err(SqliteError::InvalidParam(
            "object values are not supported as SQLite parameters".to_owned(),
        )),
    }
}

fn json_number_to_sql(num: JsonNumber) -> Result<SqlValue, SqliteError> {
    if let Some(i) = num.as_i64() {
        return Ok(SqlValue::Integer(i));
    }
    if let Some(u) = num.as_u64() {
        let i = i64::try_from(u).map_err(|_| {
            SqliteError::InvalidParam(format!("integer {u} exceeds SQLite signed 64-bit range"))
        })?;
        return Ok(SqlValue::Integer(i));
    }
    if let Some(f) = num.as_f64() {
        if !f.is_finite() {
            return Err(SqliteError::InvalidParam(
                "non-finite floating point value is not supported".to_owned(),
            ));
        }
        return Ok(SqlValue::Real(f));
    }
    Err(SqliteError::InvalidParam(
        "number could not be converted to SQLite value".to_owned(),
    ))
}

fn json_array_to_blob(items: Vec<JsonValue>) -> Result<SqlValue, SqliteError> {
    let mut bytes = Vec::with_capacity(items.len());
    for item in items {
        let raw = item.as_u64().ok_or_else(|| {
            SqliteError::InvalidParam("BLOB array elements must be integers in 0..=255".to_owned())
        })?;
        let byte = u8::try_from(raw).map_err(|_| {
            SqliteError::InvalidParam(format!("BLOB byte value {raw} is outside 0..=255"))
        })?;
        bytes.push(byte);
    }
    Ok(SqlValue::Blob(bytes))
}

pub fn sql_ref_to_json(value: ValueRef<'_>) -> JsonValue {
    match value {
        ValueRef::Null => JsonValue::Null,
        ValueRef::Integer(i) => JsonValue::Number(i.into()),
        ValueRef::Real(f) => JsonNumber::from_f64(f)
            .map(JsonValue::Number)
            .unwrap_or(JsonValue::Null),
        ValueRef::Text(bytes) => JsonValue::String(String::from_utf8_lossy(bytes).into_owned()),
        ValueRef::Blob(bytes) => {
            JsonValue::Array(bytes.iter().map(|b| JsonValue::Number((*b).into())).collect())
        }
    }
}

#[tauri::command]
pub fn sqlite_query(
    state: State<'_, SqliteState>,
    sql: String,
    params: Option<Vec<JsonValue>>,
) -> Result<Vec<JsonMap<String, JsonValue>>, String> {
    state
        .query(&sql, params.unwrap_or_default())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sqlite_execute(
    state: State<'_, SqliteState>,
    sql: String,
    params: Option<Vec<JsonValue>>,
) -> Result<SqliteExecuteResult, String> {
    state
        .execute(&sql, params.unwrap_or_default())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sqlite_begin(state: State<'_, SqliteState>) -> Result<(), String> {
    state.begin().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sqlite_commit(state: State<'_, SqliteState>) -> Result<(), String> {
    state.commit().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sqlite_rollback(state: State<'_, SqliteState>) -> Result<(), String> {
    state.rollback().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn sqlite_info(state: State<'_, SqliteState>) -> Result<SqliteInfo, String> {
    state.info().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tempfile::TempDir;

    #[test]
    fn opens_file_db_with_wal_and_foreign_keys() {
        let dir = TempDir::new().expect("temp dir");
        let db_path = dir.path().join("nested/test.sqlite");
        let state = SqliteState::open(&db_path).expect("open sqlite");

        let info = state.info().expect("sqlite info");
        assert_eq!(info.journal_mode.to_lowercase(), "wal");
        assert!(info.foreign_keys);
        assert_eq!(info.db_path, db_path.to_string_lossy());
    }

    #[test]
    fn opens_in_memory_db_cleanly() {
        let state = SqliteState::open_in_memory().expect("open in-memory");
        let info = state.info().expect("sqlite info");
        assert_eq!(info.db_path, ":memory:");
        assert_eq!(info.journal_mode.to_lowercase(), "memory");
        assert!(info.foreign_keys);
    }

    #[test]
    fn enforces_foreign_keys() {
        let state = SqliteState::open_in_memory().expect("open in-memory");
        state
            .execute("CREATE TABLE parent (id TEXT PRIMARY KEY);", vec![])
            .expect("create parent");
        state
            .execute(
                "CREATE TABLE child (id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES parent(id) ON DELETE CASCADE);",
                vec![],
            )
            .expect("create child");

        let err = state
            .execute(
                "INSERT INTO child (id, parent_id) VALUES (?, ?);",
                vec![json!("c1"), json!("missing")],
            )
            .expect_err("FK violation expected");
        assert!(err.to_string().contains("FOREIGN KEY"));

        state
            .execute("INSERT INTO parent (id) VALUES (?);", vec![json!("p1")])
            .expect("insert parent");
        let inserted = state
            .execute(
                "INSERT INTO child (id, parent_id) VALUES (?, ?);",
                vec![json!("c1"), json!("p1")],
            )
            .expect("insert child");
        assert_eq!(inserted.changes, 1);
    }

    #[test]
    fn supports_fts5_virtual_table_search() {
        let state = SqliteState::open_in_memory().expect("open in-memory");
        state
            .execute(
                "CREATE VIRTUAL TABLE docs_fts USING fts5(doc_id UNINDEXED, title, body);",
                vec![],
            )
            .expect("create fts5 table");
        state
            .execute(
                "INSERT INTO docs_fts (doc_id, title, body) VALUES (?, ?, ?);",
                vec![
                    json!("doc_1"),
                    json!("Architecture"),
                    json!("Hexagonal local-first SQLite kernel"),
                ],
            )
            .expect("insert doc 1");
        state
            .execute(
                "INSERT INTO docs_fts (doc_id, title, body) VALUES (?, ?, ?);",
                vec![
                    json!("doc_2"),
                    json!("Sync"),
                    json!("Bidirectional delta replication"),
                ],
            )
            .expect("insert doc 2");

        let rows = state
            .query(
                "SELECT doc_id, title FROM docs_fts WHERE docs_fts MATCH ? ORDER BY rank;",
                vec![json!("hexagonal")],
            )
            .expect("query fts5");
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].get("doc_id"), Some(&json!("doc_1")));
    }

    #[test]
    fn supports_transactions_and_nested_savepoints() {
        let state = SqliteState::open_in_memory().expect("open in-memory");
        state
            .execute(
                "CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);",
                vec![],
            )
            .expect("create table");

        state.begin().expect("begin rollback tx");
        let first = state
            .execute("INSERT INTO items (name) VALUES (?);", vec![json!("temp")])
            .expect("insert temp");
        assert_eq!(first.changes, 1);
        assert_eq!(first.last_insert_rowid, 1);
        state.rollback().expect("rollback tx");

        let after_rollback = state
            .query("SELECT * FROM items;", vec![])
            .expect("select after rollback");
        assert!(after_rollback.is_empty());

        state.begin().expect("begin outer tx");
        state
            .execute("INSERT INTO items (name) VALUES (?);", vec![json!("outer")])
            .expect("insert outer");

        state.execute("SAVEPOINT sp_1;", vec![]).expect("savepoint");
        state
            .execute(
                "INSERT INTO items (name) VALUES (?);",
                vec![json!("aborted_inner")],
            )
            .expect("insert inner");
        state
            .execute("ROLLBACK TO SAVEPOINT sp_1;", vec![])
            .expect("rollback savepoint");
        state
            .execute("RELEASE SAVEPOINT sp_1;", vec![])
            .expect("release savepoint");

        state.execute("SAVEPOINT sp_2;", vec![]).expect("savepoint 2");
        state
            .execute(
                "INSERT INTO items (name) VALUES (?);",
                vec![json!("kept_inner")],
            )
            .expect("insert kept inner");
        state
            .execute("RELEASE SAVEPOINT sp_2;", vec![])
            .expect("release savepoint 2");
        state.commit().expect("commit outer tx");

        let rows = state
            .query("SELECT name FROM items ORDER BY id ASC;", vec![])
            .expect("select committed");
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].get("name"), Some(&json!("outer")));
        assert_eq!(rows[1].get("name"), Some(&json!("kept_inner")));
    }

    #[test]
    fn roundtrips_all_supported_param_and_value_types() {
        let state = SqliteState::open_in_memory().expect("open in-memory");
        state
            .execute(
                "CREATE TABLE typed (id INTEGER PRIMARY KEY, n NULL, b INTEGER, i INTEGER, r REAL, t TEXT, bl BLOB);",
                vec![],
            )
            .expect("create typed");

        state
            .execute(
                "INSERT INTO typed (id, n, b, i, r, t, bl) VALUES (?, ?, ?, ?, ?, ?, ?);",
                vec![
                    json!(1),
                    JsonValue::Null,
                    json!(true),
                    json!(-42_i64),
                    json!(3.25_f64),
                    json!("hello 🌍"),
                    json!([0, 127, 255]),
                ],
            )
            .expect("insert row");

        let rows = state
            .query("SELECT n, b, i, r, t, bl FROM typed WHERE id = ?;", vec![json!(1)])
            .expect("query row");
        assert_eq!(rows.len(), 1);
        let row = &rows[0];
        assert_eq!(row.get("n"), Some(&JsonValue::Null));
        assert_eq!(row.get("b"), Some(&json!(1)));
        assert_eq!(row.get("i"), Some(&json!(-42)));
        assert_eq!(row.get("r"), Some(&json!(3.25)));
        assert_eq!(row.get("t"), Some(&json!("hello 🌍")));
        assert_eq!(row.get("bl"), Some(&json!([0, 127, 255])));

        let bad_blob = state.execute(
            "INSERT INTO typed (id, bl) VALUES (?, ?);",
            vec![json!(2), json!([0, 256])],
        );
        assert!(matches!(bad_blob, Err(SqliteError::InvalidParam(_))));

        let bad_obj = state.execute(
            "INSERT INTO typed (id, t) VALUES (?, ?);",
            vec![json!(3), json!({ "nope": true })],
        );
        assert!(matches!(bad_obj, Err(SqliteError::InvalidParam(_))));
    }

    #[test]
    fn serializes_camel_case_response_structs() {
        let exec = serde_json::to_value(SqliteExecuteResult {
            changes: 2,
            last_insert_rowid: 9,
        })
        .expect("serialize exec");
        assert_eq!(exec, json!({ "changes": 2, "lastInsertRowid": 9 }));

        let info = serde_json::to_value(SqliteInfo {
            db_path: "/tmp/db.sqlite".to_owned(),
            journal_mode: "wal".to_owned(),
            foreign_keys: true,
        })
        .expect("serialize info");
        assert_eq!(
            info,
            json!({
                "dbPath": "/tmp/db.sqlite",
                "journalMode": "wal",
                "foreignKeys": true
            })
        );
    }
}
