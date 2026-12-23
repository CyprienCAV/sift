use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextMenuStatus {
    pub supported: bool,
    pub enabled: bool,
}

#[cfg(target_os = "windows")]
mod platform {
    use std::io::ErrorKind;

    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    use super::ContextMenuStatus;

    const SHELL_KEY_PATH: &str = r"Software\Classes\*\shell\SiftConvert";
    const SHELL_COMMAND_PATH: &str = r"Software\Classes\*\shell\SiftConvert\command";
    const MENU_LABEL: &str = "Convertir avec Sift";

    pub fn get_status() -> ContextMenuStatus {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let enabled = hkcu.open_subkey(SHELL_COMMAND_PATH).is_ok();
        ContextMenuStatus {
            supported: true,
            enabled,
        }
    }

    pub fn set_enabled(enabled: bool) -> Result<ContextMenuStatus, String> {
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);

        if enabled {
            let exe_path = std::env::current_exe()
                .map_err(|err| format!("Impossible de localiser l'exécutable Sift : {err}"))?;
            let exe_raw = exe_path.to_string_lossy();
            let exe_clean = exe_raw.strip_prefix(r"\\?\").unwrap_or(&exe_raw);

            let (shell_key, _) = hkcu.create_subkey(SHELL_KEY_PATH).map_err(|err| {
                format!("Impossible de créer la clé registre HKCU du menu contextuel : {err}")
            })?;
            shell_key.set_value("", &MENU_LABEL).map_err(|err| {
                format!("Impossible d'écrire le libellé du menu contextuel : {err}")
            })?;
            shell_key
                .set_value("Icon", &format!("\"{exe_clean}\",0"))
                .map_err(|err| format!("Impossible d'écrire l'icône du menu contextuel : {err}"))?;

            let (command_key, _) = shell_key.create_subkey("command").map_err(|err| {
                format!("Impossible de créer la sous-clé command du menu contextuel : {err}")
            })?;
            command_key
                .set_value("", &format!("\"{exe_clean}\" \"%1\""))
                .map_err(|err| {
                    format!("Impossible d'écrire la commande du menu contextuel : {err}")
                })?;

            Ok(ContextMenuStatus {
                supported: true,
                enabled: true,
            })
        } else {
            match hkcu.delete_subkey_all(SHELL_KEY_PATH) {
                Ok(()) => Ok(ContextMenuStatus {
                    supported: true,
                    enabled: false,
                }),
                Err(err) if err.kind() == ErrorKind::NotFound => Ok(ContextMenuStatus {
                    supported: true,
                    enabled: false,
                }),
                Err(err) => Err(format!(
                    "Impossible de supprimer l'entrée du menu contextuel Windows : {err}"
                )),
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::ContextMenuStatus;

    pub fn get_status() -> ContextMenuStatus {
        ContextMenuStatus {
            supported: false,
            enabled: false,
        }
    }

    pub fn set_enabled(_enabled: bool) -> Result<ContextMenuStatus, String> {
        Ok(ContextMenuStatus {
            supported: false,
            enabled: false,
        })
    }
}

#[tauri::command]
pub fn get_context_menu_status() -> ContextMenuStatus {
    platform::get_status()
}

#[tauri::command]
pub fn set_context_menu_enabled(enabled: bool) -> Result<ContextMenuStatus, String> {
    platform::set_enabled(enabled)
}
