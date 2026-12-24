use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

use serde::Serialize;

const MAX_SAVE_FILE_BYTES: usize = 256 * 1024 * 1024; // 256 Mo

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedFileResult {
    pub saved_path: String,
    pub saved_name: String,
    pub dir_path: String,
}

fn has_parent_traversal(path: &Path) -> bool {
    path.components().any(|c| matches!(c, Component::ParentDir))
}

fn sanitize_filename(raw_name: &str) -> Result<String, String> {
    let trimmed = raw_name.trim();
    if trimmed.is_empty()
        || trimmed == "."
        || trimmed == ".."
        || trimmed.contains("..")
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains('\0')
    {
        return Err("Nom de fichier invalide ou chemin non autorisé.".to_string());
    }

    let cleaned: String = trimmed
        .chars()
        .map(|ch| {
            if ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
            {
                '_'
            } else {
                ch
            }
        })
        .collect();

    let cleaned = cleaned.trim_matches(|c| c == '.' || c == ' ').to_string();
    if cleaned.is_empty() {
        return Err("Nom de fichier vide après nettoyage.".to_string());
    }

    Ok(cleaned)
}

fn resolve_unique_file_path(dir: &Path, filename: &str) -> Result<(PathBuf, String), String> {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return Ok((candidate, filename.to_string()));
    }

    let path_obj = Path::new(filename);
    let stem = path_obj
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "fichier".to_string());
    let ext = path_obj
        .extension()
        .map(|e| e.to_string_lossy().into_owned())
        .filter(|e| !e.is_empty());

    for index in 1..=9999u32 {
        let next_name = match &ext {
            Some(ext_str) => format!("{stem} ({index}).{ext_str}"),
            None => format!("{stem} ({index})"),
        };
        let next_path = dir.join(&next_name);
        if !next_path.exists() {
            return Ok((next_path, next_name));
        }
    }

    Err("Impossible de trouver un nom de fichier disponible dans le dossier de sortie.".to_string())
}

fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let mut output = Vec::with_capacity((input.len() / 4) * 3);
    let mut buf: u32 = 0;
    let mut bits: u8 = 0;

    for byte in input.bytes() {
        if byte.is_ascii_whitespace() {
            continue;
        }
        if byte == b'=' {
            break;
        }
        let val = match byte {
            b'A'..=b'Z' => (byte - b'A') as u32,
            b'a'..=b'z' => (byte - b'a' + 26) as u32,
            b'0'..=b'9' => (byte - b'0' + 52) as u32,
            b'+' => 62,
            b'/' => 63,
            _ => return Err("Données binaires encodées invalides (base64).".to_string()),
        };

        buf = (buf << 6) | val;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            output.push(((buf >> bits) & 0xFF) as u8);
            if output.len() > MAX_SAVE_FILE_BYTES {
                return Err("Le fichier dépasse la taille maximale autorisée (256 Mo).".to_string());
            }
        }
    }

    Ok(output)
}

#[cfg(target_os = "windows")]
fn normalize_display_path(path: &Path) -> String {
    let raw = path.to_string_lossy();
    if let Some(unc) = raw.strip_prefix(r"\\?\UNC\") {
        return format!(r"\\{unc}");
    }
    if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        return stripped.to_string();
    }
    raw.into_owned()
}

#[cfg(not(target_os = "windows"))]
fn normalize_display_path(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

#[tauri::command]
pub fn save_converted_file(
    dir_path: String,
    file_name: String,
    bytes_base64: String,
) -> Result<SavedFileResult, String> {
    let trimmed_dir = dir_path.trim();
    if trimmed_dir.is_empty() {
        return Err("Le dossier de destination est vide.".to_string());
    }

    let dir = PathBuf::from(trimmed_dir);
    if has_parent_traversal(&dir) {
        return Err("Chemin de dossier non autorisé.".to_string());
    }

    let clean_name = sanitize_filename(&file_name)?;
    fs::create_dir_all(&dir)
        .map_err(|err| format!("Impossible d'accéder ou créer le dossier de sortie : {err}"))?;
    let canonical_dir = fs::canonicalize(&dir)
        .map_err(|err| format!("Impossible de résoudre le dossier de sortie : {err}"))?;
    if !canonical_dir.is_dir() {
        return Err("Le chemin indiqué n'est pas un dossier valide.".to_string());
    }

    let bytes = decode_base64(&bytes_base64)?;
    let (final_path, final_name) = resolve_unique_file_path(&canonical_dir, &clean_name)?;

    if final_path.parent() != Some(canonical_dir.as_path()) {
        return Err("Chemin cible hors du dossier de destination autorisé.".to_string());
    }

    fs::write(&final_path, &bytes)
        .map_err(|err| format!("Impossible d'enregistrer le fichier converti : {err}"))?;

    Ok(SavedFileResult {
        saved_path: normalize_display_path(&final_path),
        saved_name: final_name,
        dir_path: normalize_display_path(&canonical_dir),
    })
}

#[tauri::command]
pub fn open_folder(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Aucun dossier spécifié.".to_string());
    }

    let candidate = PathBuf::from(trimmed);
    if has_parent_traversal(&candidate) {
        return Err("Chemin de dossier non autorisé.".to_string());
    }

    let target = if candidate.is_file() {
        candidate
            .parent()
            .map(PathBuf::from)
            .unwrap_or_else(|| candidate.clone())
    } else {
        candidate
    };

    let canonical = fs::canonicalize(&target)
        .map_err(|_| "Le dossier demandé est introuvable ou inaccessible.".to_string())?;
    if !canonical.is_dir() {
        return Err("Le chemin indiqué n'est pas un dossier.".to_string());
    }

    let display = normalize_display_path(&canonical);

    #[cfg(target_os = "windows")]
    {
        Command::new("explorer.exe")
            .arg(&display)
            .spawn()
            .map_err(|err| format!("Impossible d'ouvrir l'Explorateur Windows : {err}"))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&display)
            .spawn()
            .map_err(|err| format!("Impossible d'ouvrir le dossier : {err}"))?;
        return Ok(());
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(&display)
            .spawn()
            .map_err(|err| format!("Impossible d'ouvrir le dossier : {err}"))?;
        Ok(())
    }
}

#[tauri::command]
pub fn reveal_in_explorer(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Aucun fichier spécifié.".to_string());
    }

    let candidate = PathBuf::from(trimmed);
    if has_parent_traversal(&candidate) {
        return Err("Chemin non autorisé.".to_string());
    }

    let canonical = fs::canonicalize(&candidate)
        .map_err(|_| "Le fichier ou dossier demandé est introuvable.".to_string())?;
    let display = normalize_display_path(&canonical);

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;

        if canonical.is_file() {
            let safe_arg = display.replace('"', "");
            Command::new("explorer.exe")
                .raw_arg(format!("/select,\"{safe_arg}\""))
                .spawn()
                .map_err(|err| {
                    format!("Impossible de révéler le fichier dans l'Explorateur : {err}")
                })?;
        } else {
            Command::new("explorer.exe")
                .arg(&display)
                .spawn()
                .map_err(|err| format!("Impossible d'ouvrir l'Explorateur Windows : {err}"))?;
        }
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("-R")
            .arg(&display)
            .spawn()
            .map_err(|err| format!("Impossible de révéler le fichier : {err}"))?;
        return Ok(());
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        let dir = if canonical.is_file() {
            canonical
                .parent()
                .map(normalize_display_path)
                .unwrap_or(display)
        } else {
            display
        };
        Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|err| format!("Impossible d'ouvrir le dossier : {err}"))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_valid_base64_and_rejects_invalid() {
        assert_eq!(decode_base64("SGVsbG8=").unwrap(), b"Hello");
        assert_eq!(decode_base64("U2lmdA==").unwrap(), b"Sift");
        assert_eq!(decode_base64("U2lmdA").unwrap(), b"Sift");
        assert!(decode_base64("@@@invalid@@@").is_err());
    }

    #[test]
    fn blocks_path_traversal_and_sanitizes_filenames() {
        assert!(sanitize_filename("../evil.png").is_err());
        assert!(sanitize_filename("dir/photo.png").is_err());
        assert!(sanitize_filename(r"dir\photo.png").is_err());
        assert!(sanitize_filename("..").is_err());
        assert!(sanitize_filename("   ").is_err());
        assert_eq!(sanitize_filename("photo:1*.webp").unwrap(), "photo_1_.webp");
        assert!(has_parent_traversal(Path::new("/tmp/../etc")));
        assert!(!has_parent_traversal(Path::new("/tmp/sift-out")));
    }

    #[test]
    fn resolves_unique_collision_names() {
        let dir = std::env::temp_dir().join("sift_files_os_collision_test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        let (p0, n0) = resolve_unique_file_path(&dir, "photo.webp").unwrap();
        assert_eq!(n0, "photo.webp");
        fs::write(&p0, b"1").unwrap();

        let (p1, n1) = resolve_unique_file_path(&dir, "photo.webp").unwrap();
        assert_eq!(n1, "photo (1).webp");
        fs::write(&p1, b"2").unwrap();

        let (_p2, n2) = resolve_unique_file_path(&dir, "photo.webp").unwrap();
        assert_eq!(n2, "photo (2).webp");

        let _ = fs::remove_dir_all(&dir);
    }
}
