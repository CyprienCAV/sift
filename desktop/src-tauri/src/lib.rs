mod backend;
mod context_menu;
mod files_os;
mod os_config;

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_window_state::{AppHandleExt, StateFlags, WindowExt};

use crate::backend::BackendProcess;
use crate::os_config::DesktopOsState;

const MAX_CLI_FILE_BYTES: u64 = 256 * 1024 * 1024; // 256 Mo

fn window_state_flags() -> StateFlags {
    // Exclut VISIBLE / DECORATIONS / FULLSCREEN pour éviter de restaurer une fenêtre
    // invisible/minimisée ou de casser le mode sans bordures (frameless).
    StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
}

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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AutostartStatus {
    supported: bool,
    enabled: bool,
    start_minimized: bool,
}

fn ensure_window_on_screen(window: &tauri::WebviewWindow) {
    if window.is_minimized().unwrap_or(false) {
        let _ = window.unminimize();
    }

    let Ok(monitors) = window.available_monitors() else {
        return;
    };
    if monitors.is_empty() {
        return;
    }

    let (Ok(pos), Ok(size)) = (window.outer_position(), window.outer_size()) else {
        return;
    };

    let center_x = pos.x + (size.width as i32) / 2;
    let center_y = pos.y + (size.height as i32) / 2;

    let visible_on_any_monitor = monitors.iter().any(|monitor| {
        let m_pos = monitor.position();
        let m_size = monitor.size();
        let min_x = m_pos.x;
        let max_x = m_pos.x + (m_size.width as i32);
        let min_y = m_pos.y;
        let max_y = m_pos.y + (m_size.height as i32);
        center_x >= min_x && center_x <= max_x && center_y >= min_y && center_y <= max_y
    });

    if !visible_on_any_monitor {
        let _ = window.center();
    }
}

fn save_window_state_if_enabled(app: &AppHandle) {
    let should_remember = app
        .try_state::<DesktopOsState>()
        .map(|s| s.remember_window_state())
        .unwrap_or(true);

    if !should_remember {
        os_config::clear_saved_window_state_file(app);
        return;
    }

    if let Some(window) = app.get_webview_window("main") {
        let is_minimized = window.is_minimized().unwrap_or(false);
        let is_visible = window.is_visible().unwrap_or(false);
        if is_visible && !is_minimized {
            let _ = app.save_window_state(window_state_flags());
        }
    }
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        ensure_window_on_screen(&window);
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn shutdown_and_exit(app: &AppHandle) {
    save_window_state_if_enabled(app);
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
    save_window_state_if_enabled(&app);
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

#[tauri::command]
#[cfg_attr(not(target_os = "windows"), allow(unused_variables))]
fn get_autostart_status(app: AppHandle, os_state: State<'_, DesktopOsState>) -> AutostartStatus {
    #[cfg(target_os = "windows")]
    {
        use tauri_plugin_autostart::ManagerExt;

        let enabled = app.autolaunch().is_enabled().unwrap_or(false);
        let start_minimized = os_state.snapshot().start_minimized;
        AutostartStatus {
            supported: true,
            enabled,
            start_minimized,
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        AutostartStatus {
            supported: false,
            enabled: false,
            start_minimized: false,
        }
    }
}

#[tauri::command]
#[cfg_attr(not(target_os = "windows"), allow(unused_variables))]
fn set_autostart_enabled(
    app: AppHandle,
    enabled: bool,
    start_minimized: Option<bool>,
    os_state: State<'_, DesktopOsState>,
) -> Result<AutostartStatus, String> {
    #[cfg(target_os = "windows")]
    {
        use tauri_plugin_autostart::ManagerExt;

        let manager = app.autolaunch();
        if enabled {
            manager
                .enable()
                .map_err(|err| format!("Impossible d'activer le lancement au démarrage : {err}"))?;
        } else {
            manager.disable().map_err(|err| {
                format!("Impossible de désactiver le lancement au démarrage : {err}")
            })?;
        }

        let updated_cfg = if let Some(minimized) = start_minimized {
            let cfg = os_state.update(os_config::DesktopOsConfigPatch {
                remember_window_state: None,
                start_minimized: Some(minimized),
                mica_enabled: None,
                theme_dark: None,
            });
            let _ = os_config::save_config(&app, &cfg);
            cfg
        } else {
            os_state.snapshot()
        };

        let actual_enabled = manager.is_enabled().unwrap_or(enabled);
        Ok(AutostartStatus {
            supported: true,
            enabled: actual_enabled,
            start_minimized: updated_cfg.start_minimized,
        })
    }

    #[cfg(not(target_os = "windows"))]
    {
        Ok(AutostartStatus {
            supported: false,
            enabled: false,
            start_minimized: false,
        })
    }
}

#[tauri::command]
fn notify_native(
    app: AppHandle,
    title: String,
    body: String,
    only_when_background: Option<bool>,
) -> Result<bool, String> {
    if only_when_background.unwrap_or(true) {
        if let Some(window) = app.get_webview_window("main") {
            let visible = window.is_visible().unwrap_or(false);
            let focused = window.is_focused().unwrap_or(false);
            let minimized = window.is_minimized().unwrap_or(false);
            if visible && focused && !minimized {
                return Ok(false);
            }
        }
    }

    let safe_title = if title.trim().is_empty() {
        "Sift".to_string()
    } else {
        title.trim().to_string()
    };
    let safe_body = body.trim().to_string();
    if safe_body.is_empty() {
        return Ok(false);
    }

    match app
        .notification()
        .builder()
        .title(&safe_title)
        .body(&safe_body)
        .show()
    {
        Ok(()) => Ok(true),
        Err(err) => Err(format!(
            "Impossible d'afficher la notification système : {err}"
        )),
    }
}

pub fn run() {
    let app = tauri::Builder::default()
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
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .invoke_handler(tauri::generate_handler![
            get_backend_info,
            get_pending_cli_files,
            read_cli_file,
            context_menu::get_context_menu_status,
            context_menu::set_context_menu_enabled,
            os_config::get_platform_info,
            os_config::get_desktop_os_config,
            os_config::update_desktop_os_config,
            files_os::save_converted_file,
            files_os::open_folder,
            files_os::reveal_in_explorer,
            get_autostart_status,
            set_autostart_enabled,
            notify_native,
            pick_folder,
            hide_to_tray,
            quit_app,
        ])
        .setup(|app| {
            // 1. Charge la config native AVANT création de la fenêtre (Mica, mémorisation, démarrage réduit)
            let initial_config = os_config::load_config(app.handle());
            if !initial_config.remember_window_state {
                os_config::clear_default_window_state_file_before_plugin(app.handle());
            }

            // 2. Initialise la mémorisation de fenêtre (taille, position, maximisé uniquement)
            app.handle().plugin(
                tauri_plugin_window_state::Builder::default()
                    .with_state_flags(window_state_flags())
                    .build(),
            )?;

            if !initial_config.remember_window_state {
                os_config::clear_saved_window_state_file(app.handle());
            }

            // 3. Enregistre les fichiers passés en CLI (clic-droit Windows) et détecte le lancement réduit
            let initial_args: Vec<String> = std::env::args().collect();
            let initial_cli_files = app
                .state::<CliFileState>()
                .register_args(&initial_args, true);
            let has_cli_files = !initial_cli_files.is_empty();
            let launched_minimized = initial_args.iter().any(|arg| arg == "--minimized")
                || (initial_args.iter().any(|arg| arg == "--autostart")
                    && initial_config.start_minimized);
            let should_show_window = has_cli_files || !launched_minimized;

            // 4. Démarre le backend Node embarqué sur un port local dédié
            let backend = BackendProcess::start(app.handle())
                .map_err(|err| Box::<dyn std::error::Error>::from(err))?;
            let api_url_json = serde_json::to_string(&backend.api_url)?;
            let wants_mica = initial_config.mica_enabled && os_config::is_windows_11();
            let init_script = format!(
                "window.__SIFT_API_URL__ = {api_url_json}; window.__SIFT_DESKTOP__ = true; window.__SIFT_MICA_ACTIVE__ = {wants_mica};"
            );
            app.manage(backend);

            // 5. Crée la fenêtre principale cachée d'abord (zéro flash avant restauration / Mica)
            let window_config = app
                .config()
                .app
                .windows
                .first()
                .cloned()
                .ok_or("Configuration de fenêtre 'main' introuvable dans tauri.conf.json")?;
            #[cfg_attr(not(target_os = "windows"), allow(unused_mut))]
            let mut builder = WebviewWindowBuilder::from_config(app, &window_config)?
                .visible(false)
                .initialization_script(&init_script);

            #[cfg(target_os = "windows")]
            if wants_mica {
                builder = builder.transparent(true);
            }

            let window = builder.build()?;

            let mica_active =
                wants_mica && os_config::apply_window_mica(&window, initial_config.theme_dark);
            app.manage(DesktopOsState::new(initial_config.clone(), mica_active));

            // 6. Restaure taille/position si activé et garantit que la fenêtre reste sur un écran actif
            if initial_config.remember_window_state {
                let _ = window.restore_state(window_state_flags());
                ensure_window_on_screen(&window);
            }

            if should_show_window {
                let _ = window.show();
                let _ = window.set_focus();
            }

            // 7. Fermer la fenêtre réduit dans la zone de notification pour maintenir les Watch Folders actifs
            let app_handle = app.handle().clone();
            window.on_window_event(move |event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let is_quitting = app_handle
                        .try_state::<AppLifecycleState>()
                        .map(|s| s.is_quitting())
                        .unwrap_or(false);
                    if !is_quitting {
                        save_window_state_if_enabled(&app_handle);
                        api.prevent_close();
                        if let Some(win) = app_handle.get_webview_window("main") {
                            let _ = win.hide();
                        }
                    }
                }
            });

            // 8. Zone de notification (System Tray)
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
            save_window_state_if_enabled(app_handle);
            if let Some(backend) = app_handle.try_state::<BackendProcess>() {
                backend.shutdown();
            }
        }
    });
}
