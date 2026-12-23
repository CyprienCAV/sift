mod backend;
mod context_menu;

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_dialog::DialogExt;

use crate::backend::BackendProcess;

const MAX_CLI_FILE_BYTES: u64 = 256 * 1024 * 1024; // 256 Mo

#[derive(Default)]
struct CliFileState {
    allowed: Mutex<HashSet<PathBuf>>,
    pending: Mutex<Vec<String>>,
}

impl CliFileState {
    fn register_args(&self, args: &[String], queue_pending: bool) -> Vec<String> {
        let mut allowed = match self.allowed.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        let mut pending = match self.pending.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };

        let mut added = Vec::new();
        for arg in args.iter().skip(1) {
            let trimmed = arg.trim();
            if trimmed.is_empty() || trimmed.starts_with('-') {
                continue;
            }
            let candidate = Path::new(trimmed);
            if !candidate.is_file() {
                continue;
            }
            if let Ok(canonical) = fs::canonicalize(candidate) {
                allowed.insert(canonical.clone());
                let path_str = canonical.to_string_lossy().into_owned();
                if queue_pending && !pending.contains(&path_str) {
                    pending.push(path_str.clone());
                }
                added.push(path_str);
            }
        }
        added
    }

    fn take_pending(&self) -> Vec<String> {
        let mut pending = match self.pending.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        std::mem::take(&mut *pending)
    }

    fn read_allowed_file(&self, path: &str) -> Result<CliFilePayload, String> {
        let canonical = fs::canonicalize(Path::new(path))
            .map_err(|_| "Fichier introuvable ou inaccessible.".to_string())?;

        let is_allowed = {
            let allowed = match self.allowed.lock() {
                Ok(g) => g,
                Err(poisoned) => poisoned.into_inner(),
            };
            allowed.contains(&canonical)
        };

        if !is_allowed {
            return Err(
                "Accès refusé : ce fichier n'a pas été transmis via les arguments CLI de Sift."
                    .to_string(),
            );
        }

        let metadata = fs::metadata(&canonical)
            .map_err(|err| format!("Impossible d'inspecter le fichier : {err}"))?;
        if metadata.len() > MAX_CLI_FILE_BYTES {
            return Err("Le fichier dépasse la taille maximale autorisée (256 Mo).".to_string());
        }

        let bytes =
            fs::read(&canonical).map_err(|err| format!("Impossible de lire le fichier : {err}"))?;
        let name = canonical
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "fichier".to_string());

        Ok(CliFilePayload {
            name,
            path: canonical.to_string_lossy().into_owned(),
            bytes,
        })
    }
}

#[derive(Default)]
struct AppLifecycleState {
    quitting: AtomicBool,
}

impl AppLifecycleState {
    fn is_quitting(&self) -> bool {
        self.quitting.load(Ordering::SeqCst)
    }

    fn mark_quitting(&self) {
        self.quitting.store(true, Ordering::SeqCst);
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BackendInfo {
    api_url: String,
    port: u16,
    mode: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct CliFilePayload {
    name: String,
    path: String,
    bytes: Vec<u8>,
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn shutdown_and_exit(app: &AppHandle) {
    if let Some(lifecycle) = app.try_state::<AppLifecycleState>() {
        lifecycle.mark_quitting();
    }
    if let Some(backend) = app.try_state::<BackendProcess>() {
        backend.shutdown();
    }
    app.exit(0);
}

#[tauri::command]
fn get_backend_info(backend: State<'_, BackendProcess>) -> BackendInfo {
    BackendInfo {
        api_url: backend.api_url.clone(),
        port: backend.port,
        mode: "desktop".to_string(),
    }
}

#[tauri::command]
fn get_pending_cli_files(cli_state: State<'_, CliFileState>) -> Vec<String> {
    cli_state.take_pending()
}

#[tauri::command]
fn read_cli_file(
    path: String,
    cli_state: State<'_, CliFileState>,
) -> Result<CliFilePayload, String> {
    cli_state.read_allowed_file(&path)
}

#[tauri::command]
async fn pick_folder(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    app.dialog().file().pick_folder(move |folder| {
        let resolved = folder.and_then(|fp| {
            fp.into_path()
                .ok()
                .map(|p| p.to_string_lossy().into_owned())
        });
        let _ = tx.send(resolved);
    });

    tauri::async_runtime::spawn_blocking(move || rx.recv().ok().flatten())
        .await
        .map_err(|err| format!("Échec du sélecteur de dossier natif : {err}"))
}

#[tauri::command]
fn hide_to_tray(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window
            .hide()
            .map_err(|err| format!("Impossible de réduire la fenêtre dans le tray : {err}"))?;
    }
    Ok(())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    shutdown_and_exit(&app);
}

pub fn run() {
    let app =
        tauri::Builder::default()
            .manage(CliFileState::default())
            .manage(AppLifecycleState::default())
            .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
                let added = app
                    .try_state::<CliFileState>()
                    .map(|state| state.register_args(&argv, false))
                    .unwrap_or_default();
                focus_main_window(app);
                if !added.is_empty() {
                    let _ = app.emit("sift://open-files", &added);
                }
            }))
            .plugin(tauri_plugin_dialog::init())
            .invoke_handler(tauri::generate_handler![
                get_backend_info,
                get_pending_cli_files,
                read_cli_file,
                context_menu::get_context_menu_status,
                context_menu::set_context_menu_enabled,
                pick_folder,
                hide_to_tray,
                quit_app,
            ])
            .setup(|app| {
                // Enregistre les fichiers éventuellement passés au lancement (clic-droit Windows)
                let initial_args: Vec<String> = std::env::args().collect();
                app.state::<CliFileState>()
                    .register_args(&initial_args, true);

                // Démarre le backend Node embarqué sur un port local dédié
                let backend = BackendProcess::start(app.handle())
                    .map_err(|err| Box::<dyn std::error::Error>::from(err))?;
                let api_url_json = serde_json::to_string(&backend.api_url)?;
                let init_script = format!(
                    "window.__SIFT_API_URL__ = {api_url_json}; window.__SIFT_DESKTOP__ = true;"
                );
                app.manage(backend);

                // Crée la fenêtre principale sans bordures depuis tauri.conf.json avec injection de l'URL backend
                let window_config =
                    app.config().app.windows.first().cloned().ok_or(
                        "Configuration de fenêtre 'main' introuvable dans tauri.conf.json",
                    )?;
                let window = WebviewWindowBuilder::from_config(app, &window_config)?
                    .initialization_script(&init_script)
                    .build()?;

                // Fermer la fenêtre réduit dans la zone de notification pour maintenir les Watch Folders actifs
                let app_handle = app.handle().clone();
                window.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        let is_quitting = app_handle
                            .try_state::<AppLifecycleState>()
                            .map(|s| s.is_quitting())
                            .unwrap_or(false);
                        if !is_quitting {
                            api.prevent_close();
                            if let Some(win) = app_handle.get_webview_window("main") {
                                let _ = win.hide();
                            }
                        }
                    }
                });

                // Zone de notification (System Tray)
                let open_item = MenuItem::with_id(app, "open", "Ouvrir Sift", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(app, "quit", "Quitter Sift", true, None::<&str>)?;
                let tray_menu = Menu::with_items(app, &[&open_item, &quit_item])?;

                let mut tray_builder = TrayIconBuilder::with_id("sift-tray")
                    .menu(&tray_menu)
                    .tooltip("Sift — Desktop ++")
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "open" => focus_main_window(app),
                        "quit" => shutdown_and_exit(app),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            focus_main_window(tray.app_handle());
                        }
                    });

                if let Some(icon) = app.default_window_icon().cloned() {
                    tray_builder = tray_builder.icon(icon);
                }

                tray_builder.build(app)?;

                Ok(())
            })
            .build(tauri::generate_context!())
            .expect("Erreur lors de l'initialisation de Sift Desktop ++");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(backend) = app_handle.try_state::<BackendProcess>() {
                backend.shutdown();
            }
        }
    });
}
