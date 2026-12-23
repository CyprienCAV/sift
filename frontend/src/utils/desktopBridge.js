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

export async function getBackendInfo() {
  return invokeTauri('get_backend_info');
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
