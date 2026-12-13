//! Local HTTP API so external tools (e.g. an MCP server) can call any Tauri command.
//!
//! Listens on 127.0.0.1 only and requires a bearer token that is regenerated on every
//! launch and written to `<app_data_dir>/local_api.json`.
//!
//! Requests are forwarded to the main webview, which calls `window.__TAURI__.core.invoke`
//! and sends the result back through `local_api_reply`. That way every command the UI can
//! call is reachable without per-command glue code, and new upstream commands work as is.
//!
//! Routes:
//!   GET  /health                      -> {"ok":true,"version":"..."}
//!   POST /invoke {"cmd","args","timeoutSecs"} -> {"ok":true,"result":...} | {"ok":false,"error":...}

use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;

const PORT: u16 = 30200;
const MAX_REQUEST_BYTES: usize = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_SECS: u64 = 120;
// ponytail: hard cap so a lost reply can't pin a pending entry forever; raise if an update needs longer
const MAX_TIMEOUT_SECS: u64 = 3 * 60 * 60;

type Reply = Result<Value, Value>;

static NEXT_ID: AtomicU64 = AtomicU64::new(1);

lazy_static::lazy_static! {
    static ref PENDING: Mutex<HashMap<u64, oneshot::Sender<Reply>>> = Mutex::new(HashMap::new());
}

/// Called by the webview with the outcome of a forwarded invoke.
#[tauri::command]
pub fn local_api_reply(id: u64, ok: bool, value: Value) {
    if let Some(tx) = PENDING.lock().unwrap_or_else(|e| e.into_inner()).remove(&id) {
        let _ = tx.send(if ok { Ok(value) } else { Err(value) });
    }
}

pub fn start(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        if let Err(e) = serve(app).await {
            eprintln!("⚠️ [LocalApi] disabled: {}", e);
        }
    });
}

async fn serve(app: AppHandle) -> Result<(), String> {
    let token = new_token()?;
    let listener = TcpListener::bind(("127.0.0.1", PORT))
        .await
        .map_err(|e| format!("cannot bind 127.0.0.1:{}: {}", PORT, e))?;

    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let info = json!({ "url": format!("http://127.0.0.1:{}", PORT), "token": token, "pid": std::process::id() });
    std::fs::write(dir.join("local_api.json"), info.to_string()).map_err(|e| e.to_string())?;
    println!("🔌 [LocalApi] listening on 127.0.0.1:{}", PORT);

    loop {
        let (stream, _) = match listener.accept().await {
            Ok(s) => s,
            Err(e) => {
                eprintln!("⚠️ [LocalApi] accept failed: {}", e);
                continue;
            }
        };
        let app = app.clone();
        let token = token.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = handle(stream, &app, &token).await {
                eprintln!("⚠️ [LocalApi] request failed: {}", e);
            }
        });
    }
}

fn new_token() -> Result<String, String> {
    use ring::rand::SecureRandom;
    let mut bytes = [0u8; 32];
    ring::rand::SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| "cannot generate token".to_string())?;
    Ok(hex::encode(bytes))
}

struct Request {
    method: String,
    path: String,
    auth: Option<String>,
    body: Vec<u8>,
}

async fn read_request(stream: &mut TcpStream) -> Result<Request, String> {
    let mut buf = Vec::new();
    let mut chunk = [0u8; 8192];
    let header_end = loop {
        let n = stream.read(&mut chunk).await.map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("connection closed".into());
        }
        buf.extend_from_slice(&chunk[..n]);
        if let Some(pos) = buf.windows(4).position(|w| w == b"\r\n\r\n") {
            break pos + 4;
        }
        if buf.len() > MAX_REQUEST_BYTES {
            return Err("headers too large".into());
        }
    };

    let head = String::from_utf8_lossy(&buf[..header_end]).to_string();
    let mut lines = head.lines();
    let mut first = lines.next().unwrap_or_default().split_whitespace();
    let method = first.next().unwrap_or_default().to_string();
    let path = first.next().unwrap_or_default().to_string();

    let mut content_length = 0usize;
    let mut auth = None;
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            let v = v.trim();
            match k.trim().to_ascii_lowercase().as_str() {
                "content-length" => content_length = v.parse().map_err(|_| "bad content-length")?,
                "authorization" => auth = v.strip_prefix("Bearer ").map(str::to_string),
                _ => {}
            }
        }
    }
    if content_length > MAX_REQUEST_BYTES {
        return Err("body too large".into());
    }

    let mut body = buf[header_end..].to_vec();
    while body.len() < content_length {
        let n = stream.read(&mut chunk).await.map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("connection closed".into());
        }
        body.extend_from_slice(&chunk[..n]);
    }
    body.truncate(content_length);
    Ok(Request { method, path, auth, body })
}

async fn respond(stream: &mut TcpStream, status: &str, body: Value) -> Result<(), String> {
    let body = body.to_string();
    let res = format!(
        "HTTP/1.1 {}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        status,
        body.len(),
        body
    );
    stream.write_all(res.as_bytes()).await.map_err(|e| e.to_string())
}

async fn handle(mut stream: TcpStream, app: &AppHandle, token: &str) -> Result<(), String> {
    let req = match read_request(&mut stream).await {
        Ok(r) => r,
        Err(e) => return respond(&mut stream, "400 Bad Request", json!({ "ok": false, "error": e })).await,
    };

    // Browsers can reach 127.0.0.1 too; the token is what keeps random pages out.
    if req.auth.as_deref() != Some(token) {
        return respond(&mut stream, "401 Unauthorized", json!({ "ok": false, "error": "missing or wrong bearer token" })).await;
    }

    match (req.method.as_str(), req.path.as_str()) {
        ("GET", "/health") => {
            let version = app.package_info().version.to_string();
            respond(&mut stream, "200 OK", json!({ "ok": true, "version": version })).await
        }
        ("POST", "/invoke") => {
            let (status, body) = invoke(app, &req.body).await;
            respond(&mut stream, status, body).await
        }
        _ => respond(&mut stream, "404 Not Found", json!({ "ok": false, "error": "unknown route" })).await,
    }
}

async fn invoke(app: &AppHandle, body: &[u8]) -> (&'static str, Value) {
    let req: Value = match serde_json::from_slice(body) {
        Ok(v) => v,
        Err(e) => return ("400 Bad Request", json!({ "ok": false, "error": format!("invalid JSON: {}", e) })),
    };
    let Some(cmd) = req.get("cmd").and_then(Value::as_str) else {
        return ("400 Bad Request", json!({ "ok": false, "error": "missing \"cmd\"" }));
    };
    let args = req.get("args").cloned().unwrap_or_else(|| json!({}));
    if !args.is_object() {
        return ("400 Bad Request", json!({ "ok": false, "error": "\"args\" must be an object" }));
    }
    let timeout = req
        .get("timeoutSecs")
        .and_then(Value::as_u64)
        .unwrap_or(DEFAULT_TIMEOUT_SECS)
        .min(MAX_TIMEOUT_SECS);

    let Some(window) = app.get_webview_window("main") else {
        return ("503 Service Unavailable", json!({ "ok": false, "error": "main window is not available" }));
    };

    let id = NEXT_ID.fetch_add(1, Ordering::Relaxed);
    let (tx, rx) = oneshot::channel();
    PENDING.lock().unwrap_or_else(|e| e.into_inner()).insert(id, tx);

    // cmd and args are serialized as JSON, which makes them safe JS literals.
    let script = format!(
        "(() => {{ const c = window.__TAURI__.core; \
           const r = (ok, v) => c.invoke('local_api_reply', {{ id: {id}, ok, value: v === undefined ? null : v }}); \
           c.invoke({cmd}, {args}).then(v => r(true, v), e => r(false, e instanceof Error ? e.message : e)); }})()",
        id = id,
        cmd = Value::from(cmd),
        args = args,
    );
    if let Err(e) = window.eval(&script) {
        PENDING.lock().unwrap_or_else(|e| e.into_inner()).remove(&id);
        return ("500 Internal Server Error", json!({ "ok": false, "error": e.to_string() }));
    }

    match tokio::time::timeout(Duration::from_secs(timeout), rx).await {
        Ok(Ok(Ok(result))) => ("200 OK", json!({ "ok": true, "result": result })),
        Ok(Ok(Err(error))) => ("200 OK", json!({ "ok": false, "error": error })),
        Ok(Err(_)) => ("500 Internal Server Error", json!({ "ok": false, "error": "reply channel dropped" })),
        Err(_) => {
            PENDING.lock().unwrap_or_else(|e| e.into_inner()).remove(&id);
            ("504 Gateway Timeout", json!({ "ok": false, "error": format!("no reply after {}s", timeout) }))
        }
    }
}
