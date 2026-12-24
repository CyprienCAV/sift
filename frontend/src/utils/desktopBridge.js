/**
 * Bridge léger et sans dépendance vers l'environnement natif Tauri v2 (Sift Desktop ++).
 * Toutes les fonctions deviennent des no-op sûrs lorsque Sift tourne dans un navigateur classique,
 * Docker ou l'édition USB Portable.
 */

export function hasTauriRuntime() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.__TAURI_INTERNALS__);
}

export function isTauriDesktop() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.__TAURI_INTERNALS__ || window.__SIFT_DESKTOP__);
}

export function isMicaActive() {
  if (typeof window === 'undefined') return false;
  return window.__SIFT_MICA_ACTIVE__ === true;
}

function getTauriInternals() {
  if (typeof window === 'undefined') return null;
  const internals = window.__TAURI_INTERNALS__;
  if (!internals || typeof internals.invoke !== 'function') return null;
  return internals;
}

async function invokeTauri(command, args = undefined) {
  const internals = getTauriInternals();
  if (!internals) return null;
  return internals.invoke(command, args);
}

function uint8ArrayToBase64(bytes) {
  const chunkSize = 0x8000;
  const chunks = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

export async function getBackendInfo() {
  return invokeTauri('get_backend_info');
}

export async function getPlatformInfo() {
  const info = await invokeTauri('get_platform_info');
  if (!info || typeof info !== 'object') {
    return {
      os: 'web',
      isWindows11: false,
      micaActive: false,
    };
  }
  return {
    os: String(info.os || 'unknown'),
    isWindows11: Boolean(info.isWindows11),
    micaActive: Boolean(info.micaActive),
  };
}

export async function getDesktopOsConfig() {
  const cfg = await invokeTauri('get_desktop_os_config');
  if (!cfg || typeof cfg !== 'object') {
    return null;
  }
  return {
    rememberWindowState: cfg.rememberWindowState !== false,
    startMinimized: Boolean(cfg.startMinimized),
    micaEnabled: Boolean(cfg.micaEnabled),
    themeDark: cfg.themeDark !== false,
  };
}

export async function updateDesktopOsConfig(patch) {
  if (!patch || typeof patch !== 'object') return null;
  return invokeTauri('update_desktop_os_config', { patch });
}

export async function getContextMenuStatus() {
  const status = await invokeTauri('get_context_menu_status');
  if (!status || typeof status !== 'object') {
    return { supported: false, enabled: false };
  }
  return {
    supported: Boolean(status.supported),
    enabled: Boolean(status.enabled),
  };
}

export async function setContextMenuEnabled(enabled) {
  const status = await invokeTauri('set_context_menu_enabled', { enabled: Boolean(enabled) });
  if (!status || typeof status !== 'object') {
    return { supported: false, enabled: false };
  }
  return {
    supported: Boolean(status.supported),
    enabled: Boolean(status.enabled),
  };
}

export async function getAutostartStatus() {
  const status = await invokeTauri('get_autostart_status');
  if (!status || typeof status !== 'object') {
    return { supported: false, enabled: false, startMinimized: false };
  }
  return {
    supported: Boolean(status.supported),
    enabled: Boolean(status.enabled),
    startMinimized: Boolean(status.startMinimized),
  };
}

export async function setAutostartEnabled(enabled, startMinimized = undefined) {
  const payload = { enabled: Boolean(enabled) };
  if (typeof startMinimized === 'boolean') {
    payload.startMinimized = startMinimized;
  }
  const status = await invokeTauri('set_autostart_enabled', payload);
  if (!status || typeof status !== 'object') {
    return { supported: false, enabled: false, startMinimized: false };
  }
  return {
    supported: Boolean(status.supported),
    enabled: Boolean(status.enabled),
    startMinimized: Boolean(status.startMinimized),
  };
}

/**
 * Envoie une notification toast native Windows (Tauri v2).
 * Vérifie silencieusement la permission si exposée et échoue sans bloquer hors Tauri.
 */
export async function notifyNative({ title = 'Sift', body = '', onlyWhenBackground = true } = {}) {
  const internals = getTauriInternals();
  if (!internals || !body || !String(body).trim()) return false;

  try {
    const granted = await internals
      .invoke('plugin:notification|is_permission_granted')
      .catch(() => true);
    if (granted === false) {
      const requested = await internals
        .invoke('plugin:notification|request_permission')
        .catch(() => 'denied');
      if (requested !== 'granted') return false;
    }
  } catch {
    // Sur Windows desktop les notifications sont autorisées par défaut
  }

  try {
    const sent = await internals.invoke('notify_native', {
      title: String(title || 'Sift'),
      body: String(body),
      onlyWhenBackground: Boolean(onlyWhenBackground),
    });
    return Boolean(sent);
  } catch {
    return false;
  }
}

export async function saveConvertedFile(dirPath, fileName, blobOrBytes) {
  if (!hasTauriRuntime() || typeof dirPath !== 'string' || !dirPath.trim()) {
    return null;
  }
  let bytes;
  if (blobOrBytes instanceof Uint8Array) {
    bytes = blobOrBytes;
  } else if (blobOrBytes && typeof blobOrBytes.arrayBuffer === 'function') {
    const buffer = await blobOrBytes.arrayBuffer();
    bytes = new Uint8Array(buffer);
  } else {
    throw new Error('Contenu binaire invalide pour la sauvegarde locale.');
  }

  const bytesBase64 = uint8ArrayToBase64(bytes);
  return invokeTauri('save_converted_file', {
    dirPath: dirPath.trim(),
    fileName: String(fileName || 'sift-output'),
    bytesBase64,
  });
}

export async function openFolder(path) {
  if (!hasTauriRuntime() || typeof path !== 'string' || !path.trim()) return false;
  await invokeTauri('open_folder', { path: path.trim() });
  return true;
}

export async function revealInExplorer(path) {
  if (!hasTauriRuntime() || typeof path !== 'string' || !path.trim()) return false;
  await invokeTauri('reveal_in_explorer', { path: path.trim() });
  return true;
}

export async function pickFolder() {
  const selected = await invokeTauri('pick_folder');
  return typeof selected === 'string' && selected.trim() ? selected : null;
}

export async function getPendingCliFiles() {
  const files = await invokeTauri('get_pending_cli_files');
  return Array.isArray(files) ? files : [];
}

export async function readCliFile(path) {
  if (typeof path !== 'string' || !path.trim()) return null;
  return invokeTauri('read_cli_file', { path });
}

export async function hideToTray() {
  return invokeTauri('hide_to_tray');
}

export async function quitApp() {
  return invokeTauri('quit_app');
}

/**
 * Écoute l'événement Tauri `sift://open-files` émis lorsqu'un fichier est ouvert
 * via le clic-droit Windows ou une deuxième instance.
 * Renvoie une fonction de nettoyage (unlisten).
 */
export function onOpenFiles(callback) {
  const internals = getTauriInternals();
  if (!internals || typeof internals.transformCallback !== 'function') {
    return () => {};
  }

  let disposed = false;
  let eventId = null;

  const handlerId = internals.transformCallback((event) => {
    if (disposed) return;
    const payload = event?.payload;
    if (Array.isArray(payload) && payload.length > 0) {
      callback(payload);
    }
  });

  internals
    .invoke('plugin:event|listen', {
      event: 'sift://open-files',
      target: { kind: 'Any' },
      handler: handlerId,
    })
    .then((id) => {
      if (disposed) {
        internals
          .invoke('plugin:event|unlisten', { event: 'sift://open-files', eventId: id })
          .catch(() => {});
      } else {
        eventId = id;
      }
    })
    .catch(() => {
      // Ignore hors contexte Tauri ou si le plugin d'événements n'est pas disponible
    });

  return () => {
    disposed = true;
    if (eventId !== null) {
      internals
        .invoke('plugin:event|unlisten', { event: 'sift://open-files', eventId })
        .catch(() => {});
    }
  };
}
