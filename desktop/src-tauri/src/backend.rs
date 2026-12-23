use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

const HEALTH_TIMEOUT: Duration = Duration::from_secs(15);
const HEALTH_POLL_INTERVAL: Duration = Duration::from_millis(150);
const SHUTDOWN_WAIT_TIMEOUT: Duration = Duration::from_millis(2500);

#[cfg(target_os = "windows")]
const RUNTIME_NODE_FILENAME: &str = "node.exe";
#[cfg(not(target_os = "windows"))]
const RUNTIME_NODE_FILENAME: &str = "node";

pub struct BackendProcess {
    pub port: u16,
    pub api_url: String,
    child: Mutex<Option<Child>>,
}

impl BackendProcess {
    /// Réserve un port libre local, démarre le backend Node Sift en mode `SIFT_DESKTOP=1`
    /// et attend que `GET /api/health` réponde 200 OK.
    pub fn start(app: &AppHandle) -> Result<Self, String> {
        let port = reserve_local_port()?;
        let (node_bin, server_script, backend_cwd) = resolve_backend_paths(app)?;

        let mut cmd = Command::new(&node_bin);
        cmd.arg(&server_script)
            .current_dir(&backend_cwd)
            .env("SIFT_DESKTOP", "1")
            .env("PORT", port.to_string());

        if cfg!(debug_assertions) {
            cmd.stdout(Stdio::inherit()).stderr(Stdio::inherit());
        } else {
            cmd.stdout(Stdio::null()).stderr(Stdio::null());
        }

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            // CREATE_NO_WINDOW : évite l'apparition d'une fenêtre console noire sous Windows
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = cmd.spawn().map_err(|err| {
            format!(
                "Impossible de démarrer le moteur backend Node ({} {}) : {err}",
                node_bin.display(),
                server_script.display()
            )
        })?;

        if let Err(err) = wait_for_health(port, &mut child, HEALTH_TIMEOUT) {
            let _ = child.kill();
            let _ = child.wait();
            return Err(err);
        }

        let api_url = format!("http://127.0.0.1:{port}");
        Ok(Self {
            port,
            api_url,
            child: Mutex::new(Some(child)),
        })
    }

    /// Demande un arrêt propre via `POST /api/system/shutdown` (fermeture SQLite + Watch Folders),
    /// puis tue le processus enfant en dernier recours après délai.
    pub fn shutdown(&self) {
        let mut guard = match self.child.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };

        let Some(mut child) = guard.take() else {
            return;
        };

        let request = format!(
            "POST /api/system/shutdown HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
            self.port
        );
        let _ = send_http_request(self.port, request.as_bytes(), Duration::from_millis(800));

        let deadline = Instant::now() + SHUTDOWN_WAIT_TIMEOUT;
        while Instant::now() < deadline {
            match child.try_wait() {
                Ok(Some(_)) => return,
                Ok(None) => thread::sleep(Duration::from_millis(100)),
                Err(_) => break,
            }
        }

        let _ = child.kill();
        let _ = child.wait();
    }
}

impl Drop for BackendProcess {
    fn drop(&mut self) {
        self.shutdown();
    }
}

fn reserve_local_port() -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|err| format!("Impossible de réserver un port local : {err}"))?;
    let port = listener
        .local_addr()
        .map_err(|err| format!("Impossible de déterminer le port local : {err}"))?
        .port();
    drop(listener);
    Ok(port)
}

fn resolve_backend_paths(app: &AppHandle) -> Result<(PathBuf, PathBuf, PathBuf), String> {
    // 1. Mode production (ressources embarquées dans l'installeur Tauri)
    if let Ok(resource_dir) = app.path().resource_dir() {
        let script_candidates = [
            resource_dir
                .join("resources")
                .join("backend")
                .join("src")
                .join("server.js"),
            resource_dir.join("backend").join("src").join("server.js"),
        ];

        for script in script_candidates {
            if script.is_file() {
                let runtime_candidates = [
                    resource_dir
                        .join("resources")
                        .join("runtime")
                        .join(RUNTIME_NODE_FILENAME),
                    resource_dir.join("runtime").join(RUNTIME_NODE_FILENAME),
                ];

                let node_bin = normalize_windows_path(
                    runtime_candidates
                        .into_iter()
                        .find(|candidate| candidate.is_file())
                        .unwrap_or_else(resolve_fallback_node_bin),
                );

                let clean_script = normalize_windows_path(script);
                let backend_cwd = clean_script
                    .parent()
                    .and_then(|src_dir| src_dir.parent())
                    .map(PathBuf::from)
                    .unwrap_or_else(|| normalize_windows_path(resource_dir.clone()));

                return Ok((node_bin, clean_script, backend_cwd));
            }
        }
    }

    // 2. Mode développement (exécuté depuis le dépôt Git)
    let mut dev_candidates = vec![PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..")
        .join("backend")
        .join("src")
        .join("server.js")];

    if let Ok(cwd) = std::env::current_dir() {
        dev_candidates.push(cwd.join("backend").join("src").join("server.js"));
        dev_candidates.push(cwd.join("..").join("backend").join("src").join("server.js"));
        dev_candidates.push(
            cwd.join("..")
                .join("..")
                .join("backend")
                .join("src")
                .join("server.js"),
        );
    }

    for script in dev_candidates {
        if script.is_file() {
            let canonical_script = normalize_windows_path(script.canonicalize().unwrap_or(script));
            let backend_cwd = canonical_script
                .parent()
                .and_then(|src_dir| src_dir.parent())
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from("."));
            return Ok((resolve_fallback_node_bin(), canonical_script, backend_cwd));
        }
    }

    Err(
        "Script backend/src/server.js introuvable. Exécutez `node scripts/prepare-desktop-resources.mjs` avant de compiler Sift Desktop."
            .to_string(),
    )
}

#[cfg(target_os = "windows")]
fn normalize_windows_path(path: PathBuf) -> PathBuf {
    let raw = path.to_string_lossy();
    if let Some(unc) = raw.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{unc}"));
    }
    if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        return PathBuf::from(stripped);
    }
    path
}

#[cfg(not(target_os = "windows"))]
fn normalize_windows_path(path: PathBuf) -> PathBuf {
    path
}

fn resolve_fallback_node_bin() -> PathBuf {
    if let Ok(custom) = std::env::var("SIFT_NODE_BIN") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    PathBuf::from("node")
}

fn send_http_request(port: u16, request: &[u8], timeout: Duration) -> Result<String, String> {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = TcpStream::connect_timeout(&addr, timeout)
        .map_err(|err| format!("Connexion locale impossible : {err}"))?;
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(timeout));
    stream
        .write_all(request)
        .map_err(|err| format!("Échec d'envoi HTTP : {err}"))?;

    let mut buffer = String::new();
    let _ = stream.read_to_string(&mut buffer);
    Ok(buffer)
}

fn wait_for_health(port: u16, child: &mut Child, timeout: Duration) -> Result<(), String> {
    let deadline = Instant::now() + timeout;
    let request =
        format!("GET /api/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n");

    while Instant::now() < deadline {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!(
                "Le moteur backend Sift s'est arrêté prématurément (statut : {status})."
            ));
        }

        if let Ok(response) =
            send_http_request(port, request.as_bytes(), Duration::from_millis(300))
        {
            if response.starts_with("HTTP/1.1 200") || response.starts_with("HTTP/1.0 200") {
                return Ok(());
            }
        }

        thread::sleep(HEALTH_POLL_INTERVAL);
    }

    Err(format!(
        "Le moteur backend Sift n'a pas répondu sur http://127.0.0.1:{port}/api/health dans le délai imparti."
    ))
}
