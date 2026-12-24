use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_window_state::AppHandleExt;

const CONFIG_FILENAME: &str = "desktop-options.json";

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopOsConfig {
    #[serde(default = "default_true")]
    pub remember_window_state: bool,
    #[serde(default)]
    pub start_minimized: bool,
    #[serde(default)]
    pub mica_enabled: bool,
    #[serde(default = "default_true")]
    pub theme_dark: bool,
}

impl Default for DesktopOsConfig {
    fn default() -> Self {
        Self {
            remember_window_state: true,
            start_minimized: false,
            mica_enabled: false,
            theme_dark: true,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopOsConfigPatch {
    pub remember_window_state: Option<bool>,
    pub start_minimized: Option<bool>,
    pub mica_enabled: Option<bool>,
    pub theme_dark: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub is_windows_11: bool,
    pub mica_active: bool,
}

pub struct DesktopOsState {
    config: Mutex<DesktopOsConfig>,
    mica_active: AtomicBool,
}

impl DesktopOsState {
    pub fn new(config: DesktopOsConfig, mica_active: bool) -> Self {
        Self {
            config: Mutex::new(config),
            mica_active: AtomicBool::new(mica_active),
        }
    }

    pub fn snapshot(&self) -> DesktopOsConfig {
        match self.config.lock() {
            Ok(g) => g.clone(),
            Err(poisoned) => poisoned.into_inner().clone(),
        }
    }

    pub fn remember_window_state(&self) -> bool {
        self.snapshot().remember_window_state
    }

    pub fn is_mica_active(&self) -> bool {
        self.mica_active.load(Ordering::SeqCst)
    }

    pub fn update(&self, patch: DesktopOsConfigPatch) -> DesktopOsConfig {
        let mut guard = match self.config.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if let Some(v) = patch.remember_window_state {
            guard.remember_window_state = v;
        }
        if let Some(v) = patch.start_minimized {
            guard.start_minimized = v;
        }
        if let Some(v) = patch.mica_enabled {
            guard.mica_enabled = v;
        }
        if let Some(v) = patch.theme_dark {
            guard.theme_dark = v;
        }
        guard.clone()
    }
}

fn config_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(CONFIG_FILENAME))
}

pub fn load_config(app: &AppHandle) -> DesktopOsConfig {
    let Some(path) = config_file_path(app) else {
        return DesktopOsConfig::default();
    };
    let Ok(raw) = fs::read_to_string(&path) else {
        return DesktopOsConfig::default();
    };
    serde_json::from_str::<DesktopOsConfig>(&raw).unwrap_or_default()
}

pub fn save_config(app: &AppHandle, config: &DesktopOsConfig) -> Result<(), String> {
    let path = config_file_path(app)
        .ok_or_else(|| "Impossible de résoudre le dossier de configuration Sift.".to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Impossible de créer le dossier de configuration : {err}"))?;
    }
    let json = serde_json::to_string_pretty(config)
        .map_err(|err| format!("Échec de sérialisation des préférences système : {err}"))?;
    fs::write(&path, json)
        .map_err(|err| format!("Impossible d'enregistrer les préférences système : {err}"))
}

pub fn clear_default_window_state_file_before_plugin(app: &AppHandle) {
    if let Ok(config_dir) = app.path().app_config_dir() {
        let state_file = config_dir.join(".window-state.json");
        let _ = fs::remove_file(state_file);
    }
}

pub fn clear_saved_window_state_file(app: &AppHandle) {
    if let Ok(config_dir) = app.path().app_config_dir() {
        let state_file = config_dir.join(app.filename());
        let _ = fs::remove_file(state_file);
    }
}

#[cfg(target_os = "windows")]
pub fn is_windows_11() -> bool {
    use winreg::enums::HKEY_LOCAL_MACHINE;
    use winreg::RegKey;

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let Ok(key) = hklm.open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion") else {
        return false;
    };
    let Ok(build_str) = key.get_value::<String, _>("CurrentBuildNumber") else {
        return false;
    };
    build_str
        .trim()
        .parse::<u32>()
        .map(|build| build >= 22000)
        .unwrap_or(false)
}

#[cfg(not(target_os = "windows"))]
pub fn is_windows_11() -> bool {
    false
}

#[cfg(target_os = "windows")]
pub fn apply_window_mica(window: &tauri::WebviewWindow, dark: bool) -> bool {
    if !is_windows_11() {
        return false;
    }
    window_vibrancy::apply_mica(window, Some(dark)).is_ok()
}

#[cfg(not(target_os = "windows"))]
pub fn apply_window_mica(_window: &tauri::WebviewWindow, _dark: bool) -> bool {
    false
}

#[tauri::command]
pub fn get_platform_info(state: State<'_, DesktopOsState>) -> PlatformInfo {
    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        is_windows_11: is_windows_11(),
        mica_active: state.is_mica_active(),
    }
}

#[tauri::command]
pub fn get_desktop_os_config(state: State<'_, DesktopOsState>) -> DesktopOsConfig {
    state.snapshot()
}

#[tauri::command]
pub fn update_desktop_os_config(
    app: AppHandle,
    patch: DesktopOsConfigPatch,
    state: State<'_, DesktopOsState>,
) -> Result<DesktopOsConfig, String> {
    let previous = state.snapshot();
    let updated = state.update(patch);
    save_config(&app, &updated)?;

    if !updated.remember_window_state {
        clear_saved_window_state_file(&app);
    }

    // Si Mica est actif sur la fenêtre courante et que le thème change, met à jour la teinte Mica en direct
    if state.is_mica_active() && updated.theme_dark != previous.theme_dark {
        if let Some(window) = app.get_webview_window("main") {
            let _ = apply_window_mica(&window, updated.theme_dark);
        }
    }

    Ok(updated)
}
