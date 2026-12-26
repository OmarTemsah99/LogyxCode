use std::fs;
use std::io::Read;
use std::sync::{mpsc, OnceLock};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use ureq::Agent;

use crate::blobs::{infer_content_type, sanitize_suggested_filename, BlobPutResult, BlobState};

const HTTP_TIMEOUT: Duration = Duration::from_secs(60);
const BLOB_HTTP_TIMEOUT: Duration = Duration::from_secs(60);
const MAX_RESPONSE_BYTES: usize = 16 * 1024 * 1024;
const MAX_BLOB_BYTES: usize = 50 * 1024 * 1024;
const ALLOWED_METHODS: &[&str] = &["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"];

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetHttpRequestArgs {
    pub url: String,
    pub method: String,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
    #[serde(default)]
    pub body: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NetHttpResponse {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetDownloadToBlobArgs {
    pub url: String,
    pub bucket: String,
    pub key: String,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
    #[serde(default)]
    pub content_type: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetUploadBlobArgs {
    pub url: String,
    pub bucket: String,
    pub key: String,
    #[serde(default)]
    pub method: Option<String>,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
    #[serde(default)]
    pub content_type: Option<String>,
}

fn validate_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("HTTP request URL is required.".to_string());
    }
    if trimmed
        .chars()
        .any(|ch| ch.is_control() || ch.is_whitespace())
    {
        return Err("HTTP request URL must not contain whitespace or control characters.".to_string());
    }
    let lower = trimmed.to_ascii_lowercase();
    if !lower.starts_with("http://") && !lower.starts_with("https://") {
        return Err(
            "Invalid URL scheme. Only http:// and https:// requests are allowed.".to_string(),
        );
    }
    Ok(trimmed.to_string())
}

fn validate_method(raw: &str) -> Result<String, String> {
    let normalized = raw.trim().to_ascii_uppercase();
    if !ALLOWED_METHODS.contains(&normalized.as_str()) {
        return Err(format!(
            "Unsupported HTTP method '{normalized}'. Allowed methods: {}.",
            ALLOWED_METHODS.join(", ")
        ));
    }
    Ok(normalized)
}

fn validate_header_pair(name: &str, value: &str) -> Result<(String, String), String> {
    let trimmed_name = name.trim();
    if trimmed_name.is_empty() {
        return Err("HTTP header name must not be empty.".to_string());
    }
    if trimmed_name.contains('\r')
        || trimmed_name.contains('\n')
        || value.contains('\r')
        || value.contains('\n')
    {
        return Err("HTTP headers must not contain CR/LF characters.".to_string());
    }
    Ok((trimmed_name.to_string(), value.to_string()))
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NetSaveUrlToDiskArgs {
    pub url: String,
    pub suggested_filename: String,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
}

static SHARED_HTTP_AGENT: OnceLock<Agent> = OnceLock::new();
static SHARED_BLOB_AGENT: OnceLock<Agent> = OnceLock::new();

fn shared_http_agent() -> &'static Agent {
    SHARED_HTTP_AGENT.get_or_init(build_agent)
}

fn shared_blob_agent() -> &'static Agent {
    SHARED_BLOB_AGENT.get_or_init(build_blob_agent)
}

fn build_agent() -> Agent {
    Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(HTTP_TIMEOUT))
        .build()
        .into()
}

fn build_blob_agent() -> Agent {
    Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(BLOB_HTTP_TIMEOUT))
        .build()
        .into()
}

fn read_capped_bytes(
    response_body: &mut ureq::Body,
    max_bytes: usize,
) -> Result<Vec<u8>, String> {
    let mut reader = response_body
        .as_reader()
        .take((max_bytes + 1) as u64);
    let mut bytes = Vec::new();
    reader
        .read_to_end(&mut bytes)
        .map_err(|err| format!("Failed reading HTTP response body: {err}"))?;
    if bytes.len() > max_bytes {
        return Err(format!(
            "HTTP response body exceeded maximum allowed size of {max_bytes} bytes."
        ));
    }
    Ok(bytes)
}

fn read_capped_body(response_body: &mut ureq::Body) -> Result<String, String> {
    let bytes = read_capped_bytes(response_body, MAX_RESPONSE_BYTES)?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

pub fn execute_http_request(args: NetHttpRequestArgs) -> Result<NetHttpResponse, String> {
    let url = validate_url(&args.url)?;
    let method = validate_method(&args.method)?;
    let mut headers = Vec::with_capacity(args.headers.len());
    for (name, value) in &args.headers {
        headers.push(validate_header_pair(name, value)?);
    }

    let agent = shared_http_agent();
    let mut response = match method.as_str() {
        "GET" => {
            let mut req = agent.get(&url);
            for (name, value) in &headers {
                req = req.header(name, value);
            }
            req.call()
        }
        "HEAD" => {
            let mut req = agent.head(&url);
            for (name, value) in &headers {
                req = req.header(name, value);
            }
            req.call()
        }
        "POST" => {
            let mut req = agent.post(&url);
            for (name, value) in &headers {
                req = req.header(name, value);
            }
            match args.body.as_deref() {
                Some(payload) => req.send(payload),
                None => req.send_empty(),
            }
        }
        "PUT" => {
            let mut req = agent.put(&url);
            for (name, value) in &headers {
                req = req.header(name, value);
            }
            match args.body.as_deref() {
                Some(payload) => req.send(payload),
                None => req.send_empty(),
            }
        }
        "PATCH" => {
            let mut req = agent.patch(&url);
            for (name, value) in &headers {
                req = req.header(name, value);
            }
            match args.body.as_deref() {
                Some(payload) => req.send(payload),
                None => req.send_empty(),
            }
        }
        "DELETE" => match args.body.as_deref() {
            Some(payload) => {
                let mut req = agent.delete(&url).force_send_body();
                for (name, value) in &headers {
                    req = req.header(name, value);
                }
                req.send(payload)
            }
            None => {
                let mut req = agent.delete(&url);
                for (name, value) in &headers {
                    req = req.header(name, value);
                }
                req.call()
            }
        },
        other => return Err(format!("Unsupported HTTP method '{other}'.")),
    }
    .map_err(|err| format!("HTTP transport error: {err}"))?;

    let status = response.status().as_u16();
    let response_headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| {
            value
                .to_str()
                .ok()
                .map(|val| (name.as_str().to_ascii_lowercase(), val.to_string()))
        })
        .collect::<Vec<_>>();

    let body = if method == "HEAD" || matches!(status, 204 | 205 | 304) {
        String::new()
    } else {
        read_capped_body(response.body_mut())?
    };

    Ok(NetHttpResponse {
        status,
        headers: response_headers,
        body,
    })
}

pub fn execute_download_to_blob(
    blob_state: &BlobState,
    args: NetDownloadToBlobArgs,
) -> Result<BlobPutResult, String> {
    let url = validate_url(&args.url)?;
    let mut headers = Vec::with_capacity(args.headers.len());
    for (name, value) in &args.headers {
        headers.push(validate_header_pair(name, value)?);
    }

    let agent = shared_blob_agent();
    let mut req = agent.get(&url);
    for (name, value) in &headers {
        req = req.header(name, value);
    }
    let mut response = req
        .call()
        .map_err(|err| format!("HTTP blob download error: {err}"))?;

    let status = response.status().as_u16();
    if !(200..300).contains(&status) {
        return Err(format!("Failed to download blob (HTTP {status})."));
    }

    let response_ct = response
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .map(|raw| raw.split(';').next().unwrap_or(raw).trim().to_string())
        .filter(|s| !s.is_empty());
    let effective_ct = args
        .content_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .or(response_ct);

    let bytes = read_capped_bytes(response.body_mut(), MAX_BLOB_BYTES)?;
    let store = blob_state.read().map_err(|e| e.to_string())?;
    store
        .put(&args.bucket, &args.key, &bytes, effective_ct.as_deref())
        .map_err(|e| e.to_string())
}

pub fn execute_upload_blob(
    blob_state: &BlobState,
    args: NetUploadBlobArgs,
) -> Result<NetHttpResponse, String> {
    let url = validate_url(&args.url)?;
    let method = args
        .method
        .as_deref()
        .map(|m| m.trim().to_ascii_uppercase())
        .unwrap_or_else(|| "PUT".to_string());
    if method != "PUT" && method != "POST" {
        return Err(format!(
            "Unsupported blob upload method '{method}'. Only PUT and POST are allowed."
        ));
    }

    let mut headers = Vec::with_capacity(args.headers.len());
    let mut has_content_type = false;
    for (name, value) in &args.headers {
        let pair = validate_header_pair(name, value)?;
        if pair.0.eq_ignore_ascii_case("content-type") {
            has_content_type = true;
        }
        headers.push(pair);
    }

    let bytes = {
        let store = blob_state.read().map_err(|e| e.to_string())?;
        store
            .get(&args.bucket, &args.key)
            .map_err(|e| e.to_string())?
    };

    let effective_ct = args
        .content_type
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| infer_content_type(&args.key));
    if !has_content_type {
        headers.push(("Content-Type".to_string(), effective_ct.to_string()));
    }

    let agent = shared_blob_agent();
    let mut response = match method.as_str() {
        "POST" => {
            let mut req = agent.post(&url);
            for (name, value) in &headers {
                req = req.header(name, value);
            }
            req.send(bytes.as_slice())
        }
        _ => {
            let mut req = agent.put(&url);
            for (name, value) in &headers {
                req = req.header(name, value);
            }
            req.send(bytes.as_slice())
        }
    }
    .map_err(|err| format!("HTTP blob upload error: {err}"))?;

    let status = response.status().as_u16();
    let response_headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| {
            value
                .to_str()
                .ok()
                .map(|val| (name.as_str().to_ascii_lowercase(), val.to_string()))
        })
        .collect::<Vec<_>>();
    let body = if matches!(status, 204 | 205 | 304) {
        String::new()
    } else {
        read_capped_body(response.body_mut())?
    };

    Ok(NetHttpResponse {
        status,
        headers: response_headers,
        body,
    })
}

#[tauri::command]
pub async fn net_http_request(
    url: String,
    method: String,
    headers: Option<Vec<(String, String)>>,
    body: Option<String>,
) -> Result<NetHttpResponse, String> {
    let args = NetHttpRequestArgs {
        url,
        method,
        headers: headers.unwrap_or_default(),
        body,
    };
    tauri::async_runtime::spawn_blocking(move || execute_http_request(args))
        .await
        .map_err(|err| format!("HTTP task join error: {err}"))?
}

#[tauri::command]
pub async fn net_download_to_blob(
    blob_state: State<'_, BlobState>,
    url: String,
    bucket: String,
    key: String,
    headers: Option<Vec<(String, String)>>,
    content_type: Option<String>,
) -> Result<BlobPutResult, String> {
    let state = blob_state.inner().clone();
    let args = NetDownloadToBlobArgs {
        url,
        bucket,
        key,
        headers: headers.unwrap_or_default(),
        content_type,
    };
    tauri::async_runtime::spawn_blocking(move || execute_download_to_blob(&state, args))
        .await
        .map_err(|err| format!("HTTP download task join error: {err}"))?
}

#[tauri::command]
pub async fn net_upload_blob(
    blob_state: State<'_, BlobState>,
    url: String,
    bucket: String,
    key: String,
    method: Option<String>,
    headers: Option<Vec<(String, String)>>,
    content_type: Option<String>,
) -> Result<NetHttpResponse, String> {
    let state = blob_state.inner().clone();
    let args = NetUploadBlobArgs {
        url,
        bucket,
        key,
        method,
        headers: headers.unwrap_or_default(),
        content_type,
    };
    tauri::async_runtime::spawn_blocking(move || execute_upload_blob(&state, args))
        .await
        .map_err(|err| format!("HTTP upload task join error: {err}"))?
}

fn download_url_bytes(url: &str, headers: &[(String, String)]) -> Result<Vec<u8>, String> {
    let agent = shared_blob_agent();
    let mut req = agent.get(url);
    for (name, value) in headers {
        req = req.header(name, value);
    }
    let mut response = req
        .call()
        .map_err(|err| format!("HTTP file download error: {err}"))?;
    let status = response.status().as_u16();
    if !(200..300).contains(&status) {
        return Err(format!("Failed to download file (HTTP {status})."));
    }
    read_capped_bytes(response.body_mut(), MAX_BLOB_BYTES)
}

#[tauri::command]
pub async fn net_save_url_to_disk(
    app: AppHandle,
    args: NetSaveUrlToDiskArgs,
) -> Result<Option<String>, String> {
    let url = validate_url(&args.url)?;
    let mut headers = Vec::with_capacity(args.headers.len());
    for (name, value) in &args.headers {
        headers.push(validate_header_pair(name, value)?);
    }
    let safe_name = sanitize_suggested_filename(&args.suggested_filename);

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
        let bytes = download_url_bytes(&url, &headers)?;
        fs::write(&dest_path, &bytes).map_err(|e| format!("Failed to save file: {e}"))?;
        Ok(Some(dest_path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|err| format!("File save task join error: {err}"))?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;
    use std::thread;

    fn spawn_single_response_server(
        status_line: &'static str,
        extra_headers: &'static [(&'static str, &'static str)],
        response_body: &'static str,
        echo_request: bool,
    ) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind loopback listener");
        let addr = listener.local_addr().expect("listener local addr");

        thread::spawn(move || {
            let (mut stream, _) = listener.accept().expect("accept loopback connection");
            let mut reader = BufReader::new(stream.try_clone().expect("clone stream"));
            let mut req_line = String::new();
            reader.read_line(&mut req_line).expect("read request line");

            let mut content_length = 0usize;
            let mut auth_header = String::new();
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).expect("read header line");
                let trimmed = line.trim_end_matches(['\r', '\n']);
                if trimmed.is_empty() {
                    break;
                }
                if let Some((name, val)) = trimmed.split_once(':') {
                    if name.eq_ignore_ascii_case("content-length") {
                        content_length = val.trim().parse::<usize>().unwrap_or(0);
                    } else if name.eq_ignore_ascii_case("authorization") {
                        auth_header = val.trim().to_string();
                    }
                }
            }

            let mut req_body = vec![0u8; content_length];
            if content_length > 0 {
                reader.read_exact(&mut req_body).expect("read request body");
            }
            let body_out = if echo_request {
                serde_json::json!({
                    "requestLine": req_line.trim(),
                    "authorization": auth_header,
                    "body": String::from_utf8_lossy(&req_body),
                })
                .to_string()
            } else {
                response_body.to_string()
            };

            write!(stream, "HTTP/1.1 {status_line}\r\n").expect("write status");
            for (k, v) in extra_headers {
                write!(stream, "{k}: {v}\r\n").expect("write header");
            }
            write!(
                stream,
                "Content-Length: {}\r\nConnection: close\r\n\r\n{body_out}",
                body_out.len()
            )
            .expect("write response");
            stream.flush().expect("flush response");
        });

        format!("http://{addr}")
    }

    #[test]
    fn post_json_echoes_headers_body_and_preserves_set_auth_token() {
        let base_url = spawn_single_response_server(
            "200 OK",
            &[
                ("Content-Type", "application/json"),
                ("Set-Auth-Token", "tok_test_123"),
            ],
            "",
            true,
        );

        let res = execute_http_request(NetHttpRequestArgs {
            url: format!("{base_url}/graphql"),
            method: "POST".to_string(),
            headers: vec![
                ("Content-Type".to_string(), "application/json".to_string()),
                ("Authorization".to_string(), "Bearer lyx_live_abc".to_string()),
            ],
            body: Some(r#"{"query":"{ me { id } }"}"#.to_string()),
        })
        .expect("POST request should succeed");

        assert_eq!(res.status, 200);
        assert!(res
            .headers
            .iter()
            .any(|(k, v)| k == "set-auth-token" && v == "tok_test_123"));
        let parsed: serde_json::Value =
            serde_json::from_str(&res.body).expect("parse echoed JSON");
        assert_eq!(parsed["requestLine"], "POST /graphql HTTP/1.1");
        assert_eq!(parsed["authorization"], "Bearer lyx_live_abc");
        assert_eq!(parsed["body"], r#"{"query":"{ me { id } }"}"#);
    }

    #[test]
    fn non_2xx_status_returns_ok_response() {
        let base_url = spawn_single_response_server(
            "401 Unauthorized",
            &[("Content-Type", "application/json")],
            r#"{"message":"Invalid API key"}"#,
            false,
        );

        let res = execute_http_request(NetHttpRequestArgs {
            url: format!("{base_url}/graphql"),
            method: "POST".to_string(),
            headers: vec![("Content-Type".to_string(), "application/json".to_string())],
            body: Some("{}".to_string()),
        })
        .expect("401 should pass through as Ok(NetHttpResponse)");

        assert_eq!(res.status, 401);
        assert_eq!(res.body, r#"{"message":"Invalid API key"}"#);
    }

    #[test]
    fn rejects_non_http_schemes() {
        for bad_url in ["file:///etc/passwd", "ftp://example.com/data", ""] {
            let err = execute_http_request(NetHttpRequestArgs {
                url: bad_url.to_string(),
                method: "GET".to_string(),
                headers: vec![],
                body: None,
            })
            .expect_err("scheme should be rejected");
            assert!(!err.is_empty());
        }
    }

    #[test]
    fn rejects_unsupported_http_methods() {
        let err = execute_http_request(NetHttpRequestArgs {
            url: "http://127.0.0.1:1/test".to_string(),
            method: "TRACE".to_string(),
            headers: vec![],
            body: None,
        })
        .expect_err("TRACE method should be rejected");
        assert!(err.contains("Unsupported HTTP method"));
    }

    #[test]
    fn binary_download_and_upload_blob_roundtrip_non_utf8_bytes() {
        use crate::blobs::BlobStore;
        use std::sync::{Arc, Mutex};
        use tempfile::TempDir;

        let dir = TempDir::new().expect("temp dir");
        let store = BlobStore::open(dir.path()).expect("open store");
        let blob_state = BlobState::new(store);

        let png_bytes: Vec<u8> = vec![0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0xFF, 0x00, 0xFE];

        let dl_listener = TcpListener::bind("127.0.0.1:0").expect("bind dl listener");
        let dl_addr = dl_listener.local_addr().expect("dl addr");
        let dl_payload = png_bytes.clone();
        thread::spawn(move || {
            let (mut stream, _) = dl_listener.accept().expect("accept dl");
            let mut reader = BufReader::new(stream.try_clone().expect("clone dl"));
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).expect("read dl hdr");
                if line.trim_end_matches(['\r', '\n']).is_empty() {
                    break;
                }
            }
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Type: image/png; charset=binary\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                dl_payload.len()
            )
            .expect("write dl head");
            stream.write_all(&dl_payload).expect("write dl body");
            stream.flush().expect("flush dl");
        });

        let put = execute_download_to_blob(
            &blob_state,
            NetDownloadToBlobArgs {
                url: format!("http://{dl_addr}/image.png"),
                bucket: "attachments".to_string(),
                key: "u_1/binary.png".to_string(),
                headers: vec![],
                content_type: None,
            },
        )
        .expect("download binary blob should succeed");
        assert_eq!(put.size, png_bytes.len());
        assert_eq!(
            blob_state.read().expect("read store").get("attachments", "u_1/binary.png").expect("get bytes"),
            png_bytes
        );
        assert_eq!(
            blob_state.handle_uri_request(&put.url).content_type,
            "image/png"
        );

        let received = Arc::new(Mutex::new((String::new(), Vec::<u8>::new())));
        let received_clone = Arc::clone(&received);
        let ul_listener = TcpListener::bind("127.0.0.1:0").expect("bind ul listener");
        let ul_addr = ul_listener.local_addr().expect("ul addr");
        thread::spawn(move || {
            let (mut stream, _) = ul_listener.accept().expect("accept ul");
            let mut reader = BufReader::new(stream.try_clone().expect("clone ul"));
            let mut content_length = 0usize;
            let mut ct = String::new();
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).expect("read ul hdr");
                let trimmed = line.trim_end_matches(['\r', '\n']);
                if trimmed.is_empty() {
                    break;
                }
                if let Some((k, v)) = trimmed.split_once(':') {
                    if k.eq_ignore_ascii_case("content-length") {
                        content_length = v.trim().parse().unwrap_or(0);
                    } else if k.eq_ignore_ascii_case("content-type") {
                        ct = v.trim().to_string();
                    }
                }
            }
            let mut body = vec![0u8; content_length];
            reader.read_exact(&mut body).expect("read ul body");
            *received_clone.lock().expect("lock received") = (ct, body);
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok"
            )
            .expect("write ul res");
            stream.flush().expect("flush ul");
        });

        let ul_res = execute_upload_blob(
            &blob_state,
            NetUploadBlobArgs {
                url: format!("http://{ul_addr}/upload"),
                bucket: "attachments".to_string(),
                key: "u_1/binary.png".to_string(),
                method: Some("PUT".to_string()),
                headers: vec![],
                content_type: Some("image/png".to_string()),
            },
        )
        .expect("upload binary blob should succeed");
        assert_eq!(ul_res.status, 200);
        let (ul_ct, ul_bytes) = received.lock().expect("lock").clone();
        assert_eq!(ul_ct, "image/png");
        assert_eq!(ul_bytes, png_bytes);

        let err_listener = TcpListener::bind("127.0.0.1:0").expect("bind err");
        let err_addr = err_listener.local_addr().expect("err addr");
        thread::spawn(move || {
            let (mut stream, _) = err_listener.accept().expect("accept err");
            let mut reader = BufReader::new(stream.try_clone().expect("clone err"));
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).expect("read err hdr");
                if line.trim_end_matches(['\r', '\n']).is_empty() {
                    break;
                }
            }
            write!(
                stream,
                "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            )
            .expect("write 404");
        });
        assert!(execute_download_to_blob(
            &blob_state,
            NetDownloadToBlobArgs {
                url: format!("http://{err_addr}/missing.png"),
                bucket: "attachments".to_string(),
                key: "u_1/missing.png".to_string(),
                headers: vec![],
                content_type: None,
            },
        )
        .is_err());

        assert!(execute_download_to_blob(
            &blob_state,
            NetDownloadToBlobArgs {
                url: "file:///etc/passwd".to_string(),
                bucket: "attachments".to_string(),
                key: "u_1/bad.png".to_string(),
                headers: vec![],
                content_type: None,
            },
        )
        .is_err());
        assert!(execute_upload_blob(
            &blob_state,
            NetUploadBlobArgs {
                url: "ftp://example.com/upload".to_string(),
                bucket: "attachments".to_string(),
                key: "u_1/binary.png".to_string(),
                method: None,
                headers: vec![],
                content_type: None,
            },
        )
        .is_err());
    }
}
