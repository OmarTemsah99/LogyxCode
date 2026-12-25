use std::io::Read;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use ureq::Agent;

const HTTP_TIMEOUT: Duration = Duration::from_secs(30);
const MAX_RESPONSE_BYTES: usize = 16 * 1024 * 1024;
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

fn build_agent() -> Agent {
    Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(HTTP_TIMEOUT))
        .build()
        .into()
}

fn read_capped_body(response_body: &mut ureq::Body) -> Result<String, String> {
    let mut reader = response_body
        .as_reader()
        .take((MAX_RESPONSE_BYTES + 1) as u64);
    let mut bytes = Vec::new();
    reader
        .read_to_end(&mut bytes)
        .map_err(|err| format!("Failed reading HTTP response body: {err}"))?;
    if bytes.len() > MAX_RESPONSE_BYTES {
        return Err(format!(
            "HTTP response body exceeded maximum allowed size of {MAX_RESPONSE_BYTES} bytes."
        ));
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

pub fn execute_http_request(args: NetHttpRequestArgs) -> Result<NetHttpResponse, String> {
    let url = validate_url(&args.url)?;
    let method = validate_method(&args.method)?;
    let mut headers = Vec::with_capacity(args.headers.len());
    for (name, value) in &args.headers {
        headers.push(validate_header_pair(name, value)?);
    }

    let agent = build_agent();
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
}
