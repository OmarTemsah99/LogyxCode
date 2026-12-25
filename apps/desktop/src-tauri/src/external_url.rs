use std::process::{Command, Stdio};

pub const MAX_EXTERNAL_URL_LEN: usize = 2048;

pub fn validate_external_url(url: &str) -> Result<(), String> {
    if url.len() > MAX_EXTERNAL_URL_LEN {
        return Err(format!(
            "External URL exceeds maximum length of {MAX_EXTERNAL_URL_LEN} bytes"
        ));
    }
    let Some(rest) = url.strip_prefix("https://") else {
        return Err("External URL must start with 'https://'".to_owned());
    };
    for ch in url.chars() {
        if ch.is_ascii_whitespace() || ch.is_control() {
            return Err("External URL must not contain whitespace or control characters".to_owned());
        }
        if matches!(
            ch,
            '"' | '\'' | '`' | '$' | ';' | '|' | '&' | '<' | '>' | '\n' | '\r' | '\0'
        ) {
            return Err(format!("External URL contains disallowed character '{ch}'"));
        }
    }
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    let host = authority.split('@').next_back().unwrap_or("");
    if host.is_empty() || host.starts_with(':') {
        return Err("External URL must include a non-empty host".to_owned());
    }
    Ok(())
}

fn build_open_command(url: &str) -> Command {
    #[cfg(target_os = "macos")]
    {
        let mut cmd = Command::new("open");
        cmd.arg(url);
        cmd
    }
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("cmd");
        cmd.args(["/C", "start", "", url]);
        cmd
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let mut cmd = Command::new("xdg-open");
        cmd.arg(url);
        cmd
    }
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    validate_external_url(&url)?;
    let mut cmd = build_open_command(&url);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map(|_| ())
        .map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_valid_https_urls() {
        assert!(validate_external_url("https://logyxcode.dev/docs/plugins").is_ok());
        assert!(validate_external_url("https://logyxcode.dev/docs/mcp#setup").is_ok());
        let max_len_url = format!(
            "https://logyxcode.dev/{}",
            "a".repeat(MAX_EXTERNAL_URL_LEN - "https://logyxcode.dev/".len())
        );
        assert_eq!(max_len_url.len(), MAX_EXTERNAL_URL_LEN);
        assert!(validate_external_url(&max_len_url).is_ok());
    }

    #[test]
    fn rejects_disallowed_schemes_hosts_and_lengths() {
        assert!(validate_external_url("http://logyxcode.dev").is_err());
        assert!(validate_external_url("file:///etc/passwd").is_err());
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("https://").is_err());
        assert!(validate_external_url("https:///docs").is_err());
        assert!(validate_external_url("https://?q=1").is_err());
        assert!(validate_external_url("https://#frag").is_err());
        assert!(validate_external_url("https://:443/docs").is_err());
        assert!(validate_external_url("https://user@/docs").is_err());

        let too_long = format!(
            "https://logyxcode.dev/{}",
            "a".repeat(MAX_EXTERNAL_URL_LEN - "https://logyxcode.dev/".len() + 1)
        );
        assert_eq!(too_long.len(), MAX_EXTERNAL_URL_LEN + 1);
        assert!(validate_external_url(&too_long).is_err());
    }

    #[test]
    fn rejects_whitespace_control_chars_and_shell_metacharacters() {
        let bad_urls = [
            "https://logyxcode.dev/docs plugins",
            "https://logyxcode.dev/docs\tplugins",
            "https://logyxcode.dev/docs\nplugins",
            "https://logyxcode.dev/docs\rplugins",
            "https://logyxcode.dev/docs\0plugins",
            "https://logyxcode.dev/docs\x07plugins",
            "https://logyxcode.dev/docs\"plugins",
            "https://logyxcode.dev/docs'plugins",
            "https://logyxcode.dev/docs`id`",
            "https://logyxcode.dev/$HOME",
            "https://logyxcode.dev/;ls",
            "https://logyxcode.dev/|cat",
            "https://logyxcode.dev/?a=1&b=2",
            "https://logyxcode.dev/<script>",
        ];
        for url in bad_urls {
            assert!(
                validate_external_url(url).is_err(),
                "expected rejection for {url:?}"
            );
        }
    }
}
