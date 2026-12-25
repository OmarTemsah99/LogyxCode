use std::collections::HashMap;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::storage_config::{StorageConfigState, DEFAULT_MCP_PORT};

pub const MCP_HTTP_REQUEST_EVENT: &str = "mcp:http-request";

const MAX_BODY_BYTES: usize = 4 * 1024 * 1024;
const MAX_HEADER_BYTES: usize = 32 * 1024;
const MAX_CONCURRENT_REQUESTS: usize = 32;
const BRIDGE_TIMEOUT: Duration = Duration::from_secs(30);
const SOCKET_IO_TIMEOUT: Duration = Duration::from_secs(10);
const MIN_ALLOWED_PORT: u16 = 1024;

static REQUEST_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct McpServerStatus {
    pub enabled: bool,
    pub running: bool,
    pub port: u16,
    pub endpoint: String,
    pub bridge_ready: bool,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpHttpRequestPayload {
    pub request_id: String,
    pub method: String,
    pub path: String,
    pub headers: Vec<(String, String)>,
    pub body: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpHttpResponsePayload {
    pub request_id: String,
    pub status: u16,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
    #[serde(default)]
    pub body: String,
}

pub trait McpRequestDispatcher: Send + Sync {
    fn dispatch(&self, req: McpHttpRequestPayload) -> Result<(), String>;
}

struct TauriMcpDispatcher {
    app_handle: AppHandle,
}

impl McpRequestDispatcher for TauriMcpDispatcher {
    fn dispatch(&self, req: McpHttpRequestPayload) -> Result<(), String> {
        self.app_handle
            .emit(MCP_HTTP_REQUEST_EVENT, &req)
            .map_err(|err| format!("Failed to emit {MCP_HTTP_REQUEST_EVENT}: {err}"))
    }
}

struct ActiveServer {
    bound_addr: SocketAddr,
    stop_flag: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

struct ServerConfig {
    enabled: bool,
    port: u16,
    last_error: Option<String>,
}

struct SharedBridgeState {
    dispatcher: Arc<dyn McpRequestDispatcher>,
    pending: Mutex<HashMap<String, mpsc::SyncSender<McpHttpResponsePayload>>>,
    bridge_ready: AtomicBool,
    in_flight: AtomicUsize,
}

struct InFlightGuard(Arc<SharedBridgeState>);

impl Drop for InFlightGuard {
    fn drop(&mut self) {
        self.0.in_flight.fetch_sub(1, Ordering::SeqCst);
    }
}

pub struct McpServerState {
    config: Mutex<ServerConfig>,
    active: Mutex<Option<ActiveServer>>,
    shared: Arc<SharedBridgeState>,
}

impl McpServerState {
    pub fn for_app_handle(app_handle: AppHandle) -> Self {
        Self::with_dispatcher(Arc::new(TauriMcpDispatcher { app_handle }))
    }

    pub fn with_dispatcher(dispatcher: Arc<dyn McpRequestDispatcher>) -> Self {
        Self {
            config: Mutex::new(ServerConfig {
                enabled: false,
                port: DEFAULT_MCP_PORT,
                last_error: None,
            }),
            active: Mutex::new(None),
            shared: Arc::new(SharedBridgeState {
                dispatcher,
                pending: Mutex::new(HashMap::new()),
                bridge_ready: AtomicBool::new(false),
                in_flight: AtomicUsize::new(0),
            }),
        }
    }

    pub fn set_bridge_ready(&self, ready: bool) -> Result<McpServerStatus, String> {
        self.shared.bridge_ready.store(ready, Ordering::SeqCst);
        self.status()
    }

    pub fn respond(&self, response: McpHttpResponsePayload) -> Result<bool, String> {
        let sender = {
            let mut pending = self
                .shared
                .pending
                .lock()
                .map_err(|_| "MCP pending response lock poisoned".to_string())?;
            pending.remove(&response.request_id)
        };
        let Some(tx) = sender else {
            return Ok(false);
        };
        Ok(tx.send(response).is_ok())
    }

    pub fn status(&self) -> Result<McpServerStatus, String> {
        let cfg = self
            .config
            .lock()
            .map_err(|_| "MCP config lock poisoned".to_string())?;
        let active = self
            .active
            .lock()
            .map_err(|_| "MCP active server lock poisoned".to_string())?;
        let (running, effective_port) = match active.as_ref() {
            Some(srv) => (true, srv.bound_addr.port()),
            None => (false, cfg.port),
        };
        Ok(McpServerStatus {
            enabled: cfg.enabled,
            running,
            port: effective_port,
            endpoint: format!("http://127.0.0.1:{effective_port}/mcp"),
            bridge_ready: self.shared.bridge_ready.load(Ordering::SeqCst),
            last_error: cfg.last_error.clone(),
        })
    }

    pub fn configure(
        &self,
        enabled: bool,
        port: u16,
    ) -> Result<McpServerStatus, String> {
        if port != 0 && port < MIN_ALLOWED_PORT {
            return Err("MCP port must be between 1024 and 65535.".to_string());
        }
        self.stop_active()?;
        {
            let mut cfg = self
                .config
                .lock()
                .map_err(|_| "MCP config lock poisoned".to_string())?;
            cfg.enabled = enabled;
            if port != 0 {
                cfg.port = port;
            }
            cfg.last_error = None;
        }

        if enabled {
            if let Err(err) = self.start_on_port(port) {
                if let Ok(mut cfg) = self.config.lock() {
                    cfg.last_error = Some(err);
                }
            }
        }

        self.status()
    }

    pub fn apply_initial_state(&self, enabled: bool, port: u16) {
        if let Ok(mut cfg) = self.config.lock() {
            cfg.enabled = enabled;
            cfg.port = port;
            cfg.last_error = None;
        }
        if enabled {
            if let Err(err) = self.start_on_port(port) {
                eprintln!("[mcp_server] failed to start on 127.0.0.1:{port}: {err}");
                if let Ok(mut cfg) = self.config.lock() {
                    cfg.last_error = Some(err);
                }
            }
        }
    }

    fn start_on_port(&self, port: u16) -> Result<SocketAddr, String> {
        let addr = SocketAddr::from(([127, 0, 0, 1], port));
        let listener = TcpListener::bind(addr)
            .map_err(|err| format!("Failed to bind local MCP server to {addr}: {err}"))?;
        let bound_addr = listener
            .local_addr()
            .map_err(|err| format!("Failed to read bound MCP address: {err}"))?;
        let stop_flag = Arc::new(AtomicBool::new(false));
        let stop_clone = Arc::clone(&stop_flag);
        let shared = Arc::clone(&self.shared);

        let handle = thread::Builder::new()
            .name("logyx-local-mcp".to_string())
            .spawn(move || accept_loop(listener, bound_addr.port(), stop_clone, shared))
            .map_err(|err| format!("Failed to spawn MCP server thread: {err}"))?;

        let mut active = self
            .active
            .lock()
            .map_err(|_| "MCP active server lock poisoned".to_string())?;
        *active = Some(ActiveServer {
            bound_addr,
            stop_flag,
            handle: Some(handle),
        });
        Ok(bound_addr)
    }

    pub fn stop_active(&self) -> Result<(), String> {
        let taken = {
            let mut active = self
                .active
                .lock()
                .map_err(|_| "MCP active server lock poisoned".to_string())?;
            active.take()
        };

        if let Some(mut srv) = taken {
            srv.stop_flag.store(true, Ordering::SeqCst);
            // Wake the blocking TcpListener::accept() call cleanly.
            let _ = TcpStream::connect_timeout(&srv.bound_addr, Duration::from_millis(250));
            if let Some(handle) = srv.handle.take() {
                let _ = handle.join();
            }
        }

        if let Ok(mut pending) = self.shared.pending.lock() {
            pending.clear();
        }
        Ok(())
    }
}

impl Drop for McpServerState {
    fn drop(&mut self) {
        let _ = self.stop_active();
    }
}

fn accept_loop(
    listener: TcpListener,
    bound_port: u16,
    stop_flag: Arc<AtomicBool>,
    shared: Arc<SharedBridgeState>,
) {
    for stream in listener.incoming() {
        if stop_flag.load(Ordering::SeqCst) {
            break;
        }
        let Ok(stream) = stream else {
            continue;
        };
        let current = shared.in_flight.fetch_add(1, Ordering::SeqCst);
        if current >= MAX_CONCURRENT_REQUESTS {
            shared.in_flight.fetch_sub(1, Ordering::SeqCst);
            let mut s = stream;
            let _ = write_json_rpc_error(
                &mut s,
                503,
                -32000,
                "Too many concurrent MCP requests",
                None,
                &[],
            );
            continue;
        }

        let shared_conn = Arc::clone(&shared);
        let _ = thread::Builder::new()
            .name("logyx-local-mcp-req".to_string())
            .spawn(move || {
                let _guard = InFlightGuard(Arc::clone(&shared_conn));
                handle_connection(stream, bound_port, &shared_conn);
            });
    }
}

fn handle_connection(mut stream: TcpStream, bound_port: u16, shared: &Arc<SharedBridgeState>) {
    let _ = stream.set_read_timeout(Some(SOCKET_IO_TIMEOUT));
    let _ = stream.set_write_timeout(Some(SOCKET_IO_TIMEOUT));

    let parsed = match parse_http_request(&stream) {
        Ok(req) => req,
        Err(ParseError::Empty) => return,
        Err(ParseError::TooLarge(msg)) => {
            let _ = write_json_rpc_error(&mut stream, 413, -32000, &msg, None, &[]);
            return;
        }
        Err(ParseError::BadRequest(msg)) => {
            let _ = write_json_rpc_error(&mut stream, 400, -32700, &msg, None, &[]);
            return;
        }
    };

    let host_header = find_header(&parsed.headers, "host");
    if !host_header.map(is_allowed_host).unwrap_or(false) {
        let _ = write_json_rpc_error(
            &mut stream,
            403,
            -32000,
            "Forbidden: Host header must be loopback (127.0.0.1, localhost, or [::1]).",
            None,
            &[],
        );
        return;
    }

    let origin_header = find_header(&parsed.headers, "origin").map(ToOwned::to_owned);
    if let Some(ref origin) = origin_header {
        if !is_allowed_origin(origin) {
            let _ = write_json_rpc_error(
                &mut stream,
                403,
                -32000,
                "Forbidden: Origin is not allowed on the local MCP endpoint.",
                None,
                &[],
            );
            return;
        }
    }

    let path_only = parsed.path.split('?').next().unwrap_or(&parsed.path);
    let cors_headers = build_cors_headers(origin_header.as_deref());

    if path_only == "/health" && parsed.method == "GET" {
        let body = serde_json::json!({
            "status": "ok",
            "mode": "desktop-local",
            "port": bound_port,
            "endpoint": format!("http://127.0.0.1:{bound_port}/mcp"),
            "bridgeReady": shared.bridge_ready.load(Ordering::SeqCst),
        })
        .to_string();
        let mut headers = cors_headers;
        headers.push(("content-type".to_string(), "application/json".to_string()));
        let _ = write_http_response(&mut stream, 200, &headers, &body);
        return;
    }

    if path_only != "/mcp" {
        let _ = write_json_rpc_error(&mut stream, 404, -32000, "Not found", None, &cors_headers);
        return;
    }

    if parsed.method == "OPTIONS" {
        let _ = write_http_response(&mut stream, 204, &cors_headers, "");
        return;
    }

    if parsed.method != "POST" && parsed.method != "GET" && parsed.method != "DELETE" {
        let mut headers = cors_headers;
        headers.push(("allow".to_string(), "POST, DELETE".to_string()));
        let _ = write_json_rpc_error(&mut stream, 405, -32000, "Method not allowed", None, &headers);
        return;
    }

    if !shared.bridge_ready.load(Ordering::SeqCst) {
        let _ = write_json_rpc_error(
            &mut stream,
            503,
            -32000,
            "LogyxCode Desktop MCP runtime is still starting up — retry shortly.",
            None,
            &cors_headers,
        );
        return;
    }

    let request_id = format!("mcp-req-{}", REQUEST_COUNTER.fetch_add(1, Ordering::Relaxed));
    let (tx, rx) = mpsc::sync_channel::<McpHttpResponsePayload>(1);
    {
        let Ok(mut pending) = shared.pending.lock() else {
            let _ = write_json_rpc_error(
                &mut stream,
                500,
                -32603,
                "Internal MCP lock error",
                None,
                &cors_headers,
            );
            return;
        };
        pending.insert(request_id.clone(), tx);
    }

    let payload = McpHttpRequestPayload {
        request_id: request_id.clone(),
        method: parsed.method,
        path: parsed.path,
        headers: parsed.headers,
        body: parsed.body,
    };

    if let Err(err) = shared.dispatcher.dispatch(payload) {
        if let Ok(mut pending) = shared.pending.lock() {
            pending.remove(&request_id);
        }
        let _ = write_json_rpc_error(&mut stream, 502, -32000, &err, None, &cors_headers);
        return;
    }

    match rx.recv_timeout(BRIDGE_TIMEOUT) {
        Ok(resp) => {
            let mut merged_headers = cors_headers;
            for (name, value) in resp.headers {
                let lower = name.trim().to_ascii_lowercase();
                if lower == "content-length"
                    || lower == "connection"
                    || lower == "transfer-encoding"
                    || lower.starts_with("access-control-")
                {
                    continue;
                }
                merged_headers.push((sanitize_header_token(&lower), sanitize_header_value(&value)));
            }
            let _ = write_http_response(&mut stream, resp.status, &merged_headers, &resp.body);
        }
        Err(_) => {
            if let Ok(mut pending) = shared.pending.lock() {
                pending.remove(&request_id);
            }
            let _ = write_json_rpc_error(
                &mut stream,
                504,
                -32000,
                "Desktop MCP bridge timed out waiting for response.",
                None,
                &cors_headers,
            );
        }
    }
}

struct ParsedHttpRequest {
    method: String,
    path: String,
    headers: Vec<(String, String)>,
    body: String,
}

enum ParseError {
    Empty,
    BadRequest(String),
    TooLarge(String),
}

fn parse_http_request(stream: &TcpStream) -> Result<ParsedHttpRequest, ParseError> {
    let mut reader = BufReader::new(stream);
    let mut header_bytes = 0usize;
    let mut request_line = String::new();
    let n = reader
        .read_line(&mut request_line)
        .map_err(|_| ParseError::Empty)?;
    if n == 0 {
        return Err(ParseError::Empty);
    }
    header_bytes += n;
    if header_bytes > MAX_HEADER_BYTES {
        return Err(ParseError::TooLarge("HTTP headers exceed maximum size".to_string()));
    }

    let parts: Vec<&str> = request_line.trim_end_matches(&['\r', '\n'][..]).split_whitespace().collect();
    if parts.len() < 2 {
        return Err(ParseError::BadRequest("Malformed HTTP request line".to_string()));
    }
    let method = parts[0].to_ascii_uppercase();
    let path = parts[1].to_string();

    let mut headers = Vec::new();
    loop {
        let mut line = String::new();
        let read = reader
            .read_line(&mut line)
            .map_err(|_| ParseError::BadRequest("Failed reading HTTP header".to_string()))?;
        if read == 0 {
            return Err(ParseError::BadRequest("Unexpected EOF in HTTP headers".to_string()));
        }
        header_bytes += read;
        if header_bytes > MAX_HEADER_BYTES {
            return Err(ParseError::TooLarge("HTTP headers exceed maximum size".to_string()));
        }
        let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
        if trimmed.is_empty() {
            break;
        }
        let Some((name, value)) = trimmed.split_once(':') else {
            return Err(ParseError::BadRequest("Malformed HTTP header line".to_string()));
        };
        headers.push((name.trim().to_ascii_lowercase(), value.trim().to_string()));
    }

    let is_chunked = find_header(&headers, "transfer-encoding")
        .map(|v| v.to_ascii_lowercase().contains("chunked"))
        .unwrap_or(false);

    let body_bytes = if is_chunked {
        read_chunked_body(&mut reader)?
    } else if let Some(len_str) = find_header(&headers, "content-length") {
        let len: usize = len_str
            .parse()
            .map_err(|_| ParseError::BadRequest("Invalid Content-Length header".to_string()))?;
        if len > MAX_BODY_BYTES {
            return Err(ParseError::TooLarge(format!(
                "Request body exceeds maximum size of {MAX_BODY_BYTES} bytes"
            )));
        }
        let mut buf = vec![0u8; len];
        reader
            .read_exact(&mut buf)
            .map_err(|_| ParseError::BadRequest("Incomplete HTTP request body".to_string()))?;
        buf
    } else {
        Vec::new()
    };

    let body = String::from_utf8(body_bytes)
        .map_err(|_| ParseError::BadRequest("Request body must be valid UTF-8".to_string()))?;

    Ok(ParsedHttpRequest {
        method,
        path,
        headers,
        body,
    })
}

fn read_chunked_body<R: BufRead>(reader: &mut R) -> Result<Vec<u8>, ParseError> {
    let mut out = Vec::new();
    loop {
        let mut size_line = String::new();
        let read = reader
            .read_line(&mut size_line)
            .map_err(|_| ParseError::BadRequest("Failed reading chunk size".to_string()))?;
        if read == 0 {
            return Err(ParseError::BadRequest("Unexpected EOF in chunked body".to_string()));
        }
        let hex_part = size_line
            .trim_end_matches(&['\r', '\n'][..])
            .split(';')
            .next()
            .unwrap_or("")
            .trim();
        let chunk_len = usize::from_str_radix(hex_part, 16)
            .map_err(|_| ParseError::BadRequest("Invalid chunk size".to_string()))?;
        if chunk_len == 0 {
            // Drain trailing headers until empty line.
            loop {
                let mut trailer = String::new();
                if reader.read_line(&mut trailer).unwrap_or(0) == 0 {
                    break;
                }
                if trailer.trim_end_matches(&['\r', '\n'][..]).is_empty() {
                    break;
                }
            }
            break;
        }
        if out.len().saturating_add(chunk_len) > MAX_BODY_BYTES {
            return Err(ParseError::TooLarge(format!(
                "Request body exceeds maximum size of {MAX_BODY_BYTES} bytes"
            )));
        }
        let start = out.len();
        out.resize(start + chunk_len, 0);
        reader
            .read_exact(&mut out[start..])
            .map_err(|_| ParseError::BadRequest("Incomplete chunk data".to_string()))?;
        let mut crlf = [0u8; 2];
        reader
            .read_exact(&mut crlf)
            .map_err(|_| ParseError::BadRequest("Missing CRLF after chunk".to_string()))?;
        if crlf != *b"\r\n" {
            return Err(ParseError::BadRequest("Invalid chunk terminator".to_string()));
        }
    }
    Ok(out)
}

fn find_header<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(name))
        .map(|(_, v)| v.as_str())
}

pub fn is_allowed_host(raw_host: &str) -> bool {
    let trimmed = raw_host.trim().to_ascii_lowercase();
    if trimmed.is_empty() {
        return false;
    }
    let host_part = if let Some(rest) = trimmed.strip_prefix('[') {
        let Some((inside, after)) = rest.split_once(']') else {
            return false;
        };
        if !after.is_empty() && !is_valid_port_suffix(after) {
            return false;
        }
        return inside == "::1";
    } else if let Some((h, port)) = trimmed.rsplit_once(':') {
        if !port.chars().all(|c| c.is_ascii_digit()) || port.is_empty() {
            return false;
        }
        h
    } else {
        trimmed.as_str()
    };
    host_part == "127.0.0.1" || host_part == "localhost"
}

fn is_valid_port_suffix(after: &str) -> bool {
    match after.strip_prefix(':') {
        Some(port) => !port.is_empty() && port.chars().all(|c| c.is_ascii_digit()),
        None => false,
    }
}

pub fn is_allowed_origin(raw_origin: &str) -> bool {
    let trimmed = raw_origin.trim().to_ascii_lowercase();
    const ALLOWED_PREFIXES: &[&str] = &[
        "http://localhost",
        "http://127.0.0.1",
        "http://[::1]",
        "tauri://localhost",
        "http://tauri.localhost",
    ];
    for prefix in ALLOWED_PREFIXES {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            if rest.is_empty() || rest.starts_with('/') {
                return true;
            }
            if let Some(after_colon) = rest.strip_prefix(':') {
                let port_part = after_colon.split('/').next().unwrap_or("");
                return !port_part.is_empty() && port_part.chars().all(|c| c.is_ascii_digit());
            }
            return false;
        }
    }
    false
}

fn build_cors_headers(origin: Option<&str>) -> Vec<(String, String)> {
    let mut headers = Vec::new();
    if let Some(o) = origin {
        if is_allowed_origin(o) {
            headers.push(("access-control-allow-origin".to_string(), sanitize_header_value(o)));
            headers.push(("vary".to_string(), "Origin".to_string()));
        }
    }
    headers.push((
        "access-control-allow-headers".to_string(),
        "authorization, content-type, accept, mcp-session-id, mcp-protocol-version".to_string(),
    ));
    headers.push((
        "access-control-allow-methods".to_string(),
        "POST, GET, DELETE, OPTIONS".to_string(),
    ));
    headers.push((
        "access-control-expose-headers".to_string(),
        "mcp-session-id".to_string(),
    ));
    headers
}

fn sanitize_header_token(value: &str) -> String {
    value
        .chars()
        .filter(|c| !matches!(c, '\r' | '\n' | ':'))
        .collect()
}

fn sanitize_header_value(value: &str) -> String {
    value.chars().filter(|c| !matches!(c, '\r' | '\n')).collect()
}

fn reason_phrase(status: u16) -> &'static str {
    match status {
        200 => "OK",
        202 => "Accepted",
        204 => "No Content",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        406 => "Not Acceptable",
        413 => "Payload Too Large",
        415 => "Unsupported Media Type",
        500 => "Internal Server Error",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        504 => "Gateway Timeout",
        _ => "OK",
    }
}

fn write_json_rpc_error(
    stream: &mut TcpStream,
    status: u16,
    code: i32,
    message: &str,
    id: Option<serde_json::Value>,
    extra_headers: &[(String, String)],
) -> io::Result<()> {
    let body = serde_json::json!({
        "jsonrpc": "2.0",
        "error": { "code": code, "message": message },
        "id": id.unwrap_or(serde_json::Value::Null),
    })
    .to_string();
    let mut headers = extra_headers.to_vec();
    headers.push(("content-type".to_string(), "application/json".to_string()));
    write_http_response(stream, status, &headers, &body)
}

fn write_http_response(
    stream: &mut TcpStream,
    status: u16,
    headers: &[(String, String)],
    body: &str,
) -> io::Result<()> {
    let mut out = format!(
        "HTTP/1.1 {} {}\r\nContent-Length: {}\r\nConnection: close\r\n",
        status,
        reason_phrase(status),
        body.len()
    );
    for (name, value) in headers {
        out.push_str(name);
        out.push_str(": ");
        out.push_str(value);
        out.push_str("\r\n");
    }
    out.push_str("\r\n");
    out.push_str(body);
    stream.write_all(out.as_bytes())?;
    stream.flush()
}

#[tauri::command]
pub fn mcp_status(state: State<'_, McpServerState>) -> Result<McpServerStatus, String> {
    state.status()
}

#[tauri::command]
pub fn mcp_configure(
    enabled: bool,
    port: Option<u16>,
    storage: State<'_, StorageConfigState>,
    state: State<'_, McpServerState>,
) -> Result<McpServerStatus, String> {
    let (_, current_port) = storage.mcp_settings().map_err(|err| err.to_string())?;
    let next_port = port.unwrap_or(current_port);
    if next_port < MIN_ALLOWED_PORT {
        return Err("MCP port must be between 1024 and 65535.".to_string());
    }
    // Persist settings outside the TCP accept/join lock, then restart the loopback server.
    storage
        .set_mcp_settings(enabled, next_port)
        .map_err(|err| err.to_string())?;
    state.configure(enabled, next_port)
}

#[tauri::command]
pub fn mcp_http_respond(
    response: McpHttpResponsePayload,
    state: State<'_, McpServerState>,
) -> Result<bool, String> {
    state.respond(response)
}

#[tauri::command]
pub fn mcp_set_bridge_ready(
    ready: bool,
    state: State<'_, McpServerState>,
) -> Result<McpServerStatus, String> {
    state.set_bridge_ready(ready)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct TestDispatcher {
        requests: Mutex<Vec<McpHttpRequestPayload>>,
        handler: Box<dyn Fn(McpHttpRequestPayload) -> McpHttpResponsePayload + Send + Sync>,
        state: Mutex<Option<Arc<McpServerState>>>,
    }

    impl TestDispatcher {
        fn new(
            handler: impl Fn(McpHttpRequestPayload) -> McpHttpResponsePayload + Send + Sync + 'static,
        ) -> Arc<Self> {
            Arc::new(Self {
                requests: Mutex::new(Vec::new()),
                handler: Box::new(handler),
                state: Mutex::new(None),
            })
        }

        fn attach(&self, state: Arc<McpServerState>) {
            *self.state.lock().expect("attach lock") = Some(state);
        }
    }

    impl McpRequestDispatcher for TestDispatcher {
        fn dispatch(&self, req: McpHttpRequestPayload) -> Result<(), String> {
            self.requests.lock().expect("requests lock").push(req.clone());
            let resp = (self.handler)(req);
            let state = self
                .state
                .lock()
                .expect("state lock")
                .clone()
                .expect("state attached");
            let _ = state.respond(resp);
            Ok(())
        }
    }

    fn send_raw_http(port: u16, raw: &str) -> String {
        let mut stream =
            TcpStream::connect(("127.0.0.1", port)).expect("connect to loopback MCP server");
        stream.write_all(raw.as_bytes()).expect("write request");
        stream.flush().expect("flush request");
        let mut buf = String::new();
        stream.read_to_string(&mut buf).expect("read response");
        buf
    }

    #[test]
    fn validates_host_and_origin_headers() {
        assert!(is_allowed_host("127.0.0.1:47321"));
        assert!(is_allowed_host("localhost"));
        assert!(is_allowed_host("LOCALHOST:3000"));
        assert!(is_allowed_host("[::1]:47321"));
        assert!(!is_allowed_host("evil.com"));
        assert!(!is_allowed_host("127.0.0.1.evil.com"));
        assert!(!is_allowed_host("localhost:abc"));

        assert!(is_allowed_origin("http://localhost:3001"));
        assert!(is_allowed_origin("http://127.0.0.1:47321"));
        assert!(is_allowed_origin("http://[::1]:47321"));
        assert!(is_allowed_origin("tauri://localhost"));
        assert!(is_allowed_origin("http://tauri.localhost"));
        assert!(!is_allowed_origin("https://evil.com"));
        assert!(!is_allowed_origin("http://localhost.evil.com"));
    }

    #[test]
    fn serves_health_dispatches_mcp_and_handles_chunked_bodies() {
        let dispatcher = TestDispatcher::new(|req| McpHttpResponsePayload {
            request_id: req.request_id,
            status: 200,
            headers: vec![
                ("content-type".to_string(), "application/json".to_string()),
                ("mcp-session-id".to_string(), "sess-123".to_string()),
            ],
            body: serde_json::json!({
                "echoMethod": req.method,
                "echoBody": req.body,
            })
            .to_string(),
        });
        let state = Arc::new(McpServerState::with_dispatcher(dispatcher.clone()));
        dispatcher.attach(Arc::clone(&state));
        state.set_bridge_ready(true).expect("set bridge ready");

        let addr = state.start_on_port(0).expect("bind ephemeral port");
        let port = addr.port();

        let health = send_raw_http(
            port,
            &format!("GET /health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n"),
        );
        assert!(health.starts_with("HTTP/1.1 200 OK"));
        assert!(health.contains("\"mode\":\"desktop-local\""));
        assert!(health.contains("\"bridgeReady\":true"));

        let body = r#"{"jsonrpc":"2.0","id":1,"method":"ping"}"#;
        let mcp_res = send_raw_http(
            port,
            &format!(
                "POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nOrigin: http://localhost:3001\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
                body.len(),
                body
            ),
        );
        assert!(mcp_res.starts_with("HTTP/1.1 200 OK"));
        assert!(mcp_res.contains("mcp-session-id: sess-123"));
        assert!(mcp_res.contains("access-control-allow-origin: http://localhost:3001"));
        assert!(mcp_res.contains("ping"));

        let chunk_payload = r#"{"jsonrpc":"2.0","id":2,"method":"tools/list"}"#;
        let chunk_hex = format!("{:x}", chunk_payload.len());
        let chunk_res = send_raw_http(
            port,
            &format!(
                "POST /mcp HTTP/1.1\r\nHost: localhost:{port}\r\nTransfer-Encoding: chunked\r\nContent-Type: application/json\r\n\r\n{chunk_hex}\r\n{chunk_payload}\r\n0\r\n\r\n"
            ),
        );
        assert!(chunk_res.starts_with("HTTP/1.1 200 OK"));
        assert!(chunk_res.contains("tools/list"));

        state.stop_active().expect("stop active");
    }

    #[test]
    fn rejects_rebinding_oversized_body_and_unready_bridge() {
        let dispatcher = TestDispatcher::new(|req| McpHttpResponsePayload {
            request_id: req.request_id,
            status: 200,
            headers: vec![],
            body: "{}".to_string(),
        });
        let state = Arc::new(McpServerState::with_dispatcher(dispatcher.clone()));
        dispatcher.attach(Arc::clone(&state));

        let addr = state.start_on_port(0).expect("bind ephemeral port");
        let port = addr.port();

        let bad_host = send_raw_http(port, "GET /health HTTP/1.1\r\nHost: evil.com\r\n\r\n");
        assert!(bad_host.starts_with("HTTP/1.1 403 Forbidden"));

        let bad_origin = send_raw_http(
            port,
            &format!("POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nOrigin: https://evil.com\r\nContent-Length: 2\r\n\r\n{{}}"),
        );
        assert!(bad_origin.starts_with("HTTP/1.1 403 Forbidden"));

        let unready = send_raw_http(
            port,
            &format!("POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Length: 2\r\n\r\n{{}}"),
        );
        assert!(unready.starts_with("HTTP/1.1 503 Service Unavailable"));

        let oversized = send_raw_http(
            port,
            &format!(
                "POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Length: {}\r\n\r\n",
                MAX_BODY_BYTES + 1
            ),
        );
        assert!(oversized.starts_with("HTTP/1.1 413 Payload Too Large"));

        state.stop_active().expect("stop active");
    }

    #[test]
    fn restarts_cleanly_on_new_port() {
        let dispatcher = TestDispatcher::new(|req| McpHttpResponsePayload {
            request_id: req.request_id,
            status: 200,
            headers: vec![],
            body: "{}".to_string(),
        });
        let state = Arc::new(McpServerState::with_dispatcher(dispatcher.clone()));
        dispatcher.attach(Arc::clone(&state));

        let first = state.start_on_port(0).expect("first bind");
        let second = {
            state.stop_active().expect("stop first");
            state.start_on_port(0).expect("second bind")
        };
        assert_eq!(second.ip(), SocketAddr::from(([127, 0, 0, 1], 0)).ip());
        assert!(first.port() > 0 && second.port() > 0);
        let res = send_raw_http(
            second.port(),
            &format!("GET /health HTTP/1.1\r\nHost: 127.0.0.1:{}\r\n\r\n", second.port()),
        );
        assert!(res.starts_with("HTTP/1.1 200 OK"));
        state.stop_active().expect("stop second");
    }
}
