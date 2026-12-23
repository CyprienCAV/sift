export const IS_STANDALONE = import.meta.env.VITE_STANDALONE === '1';

let standaloneApiPromise = null;
function loadStandaloneApi() {
  if (!standaloneApiPromise) {
    standaloneApiPromise = import('../standalone/standaloneApi.js').then(
      (mod) => mod.standaloneApi,
    );
  }
  return standaloneApiPromise;
}

export function getApiBaseUrl() {
  if (
    typeof window !== 'undefined' &&
    typeof window.__SIFT_API_URL__ === 'string' &&
    window.__SIFT_API_URL__.trim().length > 0
  ) {
    return window.__SIFT_API_URL__.trim().replace(/\/+$/, '');
  }
  const rawApiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';
  return rawApiUrl.replace(/\/+$/, '');
}

export const API_BASE_URL = getApiBaseUrl();

export const FALLBACK_FORMATS = {
  categories: {
    image: {
      id: 'image',
      label: 'Images',
      inputs: ['png', 'jpg', 'jpeg', 'bmp', 'tiff'],
      outputs: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'webp', 'ico', 'pdf'],
    },
    document: {
      id: 'document',
      label: 'Texte & Documents',
      inputs: ['txt', 'md', 'html', 'docx', 'pdf'],
      outputs: ['txt', 'html', 'pdf'],
    },
    data: {
      id: 'data',
      label: 'Données',
      inputs: ['json', 'csv', 'yaml', 'yml', 'xml', 'xlsx'],
      outputs: ['json', 'csv', 'yaml', 'xml', 'xlsx'],
    },
  },
  conversions: {
    png: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'webp', 'ico', 'pdf'],
    jpg: ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'webp', 'ico', 'pdf'],
    jpeg: ['jpeg', 'jpg', 'png', 'bmp', 'tiff', 'webp', 'ico', 'pdf'],
    bmp: ['bmp', 'png', 'jpg', 'jpeg', 'tiff', 'webp', 'ico', 'pdf'],
    tiff: ['tiff', 'png', 'jpg', 'jpeg', 'bmp', 'webp', 'ico', 'pdf'],
    txt: ['html', 'pdf', 'txt'],
    md: ['txt', 'html', 'pdf'],
    html: ['txt', 'pdf', 'html'],
    docx: ['txt', 'html', 'pdf'],
    pdf: ['pdf'],
    json: ['csv', 'yaml', 'xml', 'xlsx', 'json'],
    csv: ['json', 'yaml', 'xml', 'xlsx', 'csv'],
    yaml: ['json', 'csv', 'xml', 'xlsx', 'yaml'],
    yml: ['json', 'csv', 'xml', 'xlsx', 'yaml'],
    xml: ['json', 'csv', 'yaml', 'xlsx', 'xml'],
    xlsx: ['csv', 'json', 'yaml', 'xml', 'xlsx'],
  },
  capabilities: {
    sameFormatCompression: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'pdf'],
    pdfMergeInputs: ['pdf', 'png', 'jpg', 'jpeg', 'bmp', 'tiff'],
    renameVariables: ['{name}', '{date}', '{index}'],
    imageOptions: ['quality', 'maxWidth', 'maxHeight', 'stripMetadata'],
    mediaOptions: ['quality', 'maxWidth', 'maxHeight', 'stripMetadata'],
  },
  lockedFormats: {
    audio: {
      id: 'audio',
      label: 'Audio',
      inputs: ['mp3', 'wav', 'ogg', 'flac', 'm4a'],
      outputs: ['mp3', 'wav', 'ogg', 'flac', 'm4a'],
      requiredEngine: 'ffmpeg',
    },
    video: {
      id: 'video',
      label: 'Vidéo',
      inputs: ['mp4', 'webm', 'mov', 'mkv', 'avi'],
      outputs: ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg'],
      requiredEngine: 'ffmpeg',
    },
  },
  requiredEngines: {
    ffmpeg: {
      installed: false,
      categories: ['audio', 'video'],
      inputs: ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'mp4', 'webm', 'mov', 'mkv', 'avi'],
      outputs: ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'mp4', 'webm', 'mov', 'gif'],
    },
  },
};

async function createApiError(res) {
  let message = `Erreur HTTP ${res.status}`;
  let code = null;
  let engine = null;

  try {
    const data = await res.json();
    if (data?.error) message = data.error;
    if (data?.code) code = data.code;
    if (data?.engine) engine = data.engine;
  } catch {
    // Ignore non-JSON bodies
  }

  const err = new Error(message);
  err.status = res.status;
  if (code) err.code = code;
  if (engine) err.engine = engine;
  return err;
}

async function requestJson(path, options = {}) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    throw await createApiError(res);
  }

  return res.json();
}

export function extractFilenameFromDisposition(header, fallbackName) {
  if (!header) return fallbackName;

  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // Fallback to ASCII filename below
    }
  }

  const asciiMatch = header.match(/filename="([^"]+)"/i) || header.match(/filename=([^;]+)/i);
  if (asciiMatch?.[1]) {
    return asciiMatch[1].trim();
  }

  return fallbackName;
}

const httpApi = {
  // Santé serveur & informations système (standard vs portable USB vs desktop)
  getHealth: () => requestJson('/api/health'),
  getSystemInfo: () => requestJson('/api/system/info'),
  shutdownPortableServer: () =>
    requestJson('/api/system/shutdown', {
      method: 'POST',
    }),

  // Moteurs modulaires (/engines)
  getEngines: () => requestJson('/api/engines'),
  installEngine: (id) =>
    requestJson(`/api/engines/${encodeURIComponent(id)}/install`, {
      method: 'POST',
    }),
  uninstallEngine: (id) =>
    requestJson(`/api/engines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  // Formats supportés, matrice de compatibilité et capacités dynamiques v2.0
  getFormats: () => requestJson('/api/formats'),

  // Conversion multi-fichiers v1.5 (renvoie { blob, filename })
  async convertFiles({
    files,
    targetFormat,
    quality,
    asZip,
    mergePdf,
    maxWidth,
    maxHeight,
    stripMetadata = true,
    renamePattern = '',
  }) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    formData.append('targetFormat', targetFormat);
    formData.append('quality', String(quality));
    formData.append('asZip', asZip ? 'true' : 'false');
    formData.append('mergePdf', mergePdf ? 'true' : 'false');
    formData.append('stripMetadata', stripMetadata ? 'true' : 'false');

    if (maxWidth !== undefined && maxWidth !== null && String(maxWidth).trim() !== '') {
      formData.append('maxWidth', String(maxWidth).trim());
    }
    if (maxHeight !== undefined && maxHeight !== null && String(maxHeight).trim() !== '') {
      formData.append('maxHeight', String(maxHeight).trim());
    }
    if (typeof renamePattern === 'string' && renamePattern.trim().length > 0) {
      formData.append('renamePattern', renamePattern.trim());
    }

    const res = await fetch(`${getApiBaseUrl()}/api/convert`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      throw await createApiError(res);
    }

    const blob = await res.blob();
    const isMergedPdf = mergePdf && (targetFormat === 'pdf' || targetFormat === 'same');
    const isZipResponse = asZip || (files.length > 1 && !isMergedPdf);
    const firstFile = files[0];
    const firstBase = firstFile?.name?.replace(/\.[^.]+$/, '') || 'sift-output';
    const firstExt = firstFile?.name?.split('.').pop()?.toLowerCase() || 'bin';
    const resolvedExt = targetFormat === 'same' ? firstExt : targetFormat;
    const fallbackName = isZipResponse
      ? 'sift-converted.zip'
      : isMergedPdf
        ? 'sift-merged.pdf'
        : `${firstBase}.${resolvedExt}`;

    const filename = extractFilenameFromDisposition(
      res.headers.get('Content-Disposition'),
      fallbackName,
    );

    return { blob, filename };
  },

  // Prévisualisation compression Avant / Après pour 1 image
  async previewCompress({
    file,
    quality = 80,
    targetFormat = 'same',
    maxWidth,
    maxHeight,
    stripMetadata = true,
    signal,
  }) {
    const formData = new FormData();
    formData.append('files', file);
    formData.append('quality', String(quality));
    formData.append('targetFormat', targetFormat || 'same');
    formData.append('stripMetadata', stripMetadata ? 'true' : 'false');

    if (maxWidth !== undefined && maxWidth !== null && String(maxWidth).trim() !== '') {
      formData.append('maxWidth', String(maxWidth).trim());
    }
    if (maxHeight !== undefined && maxHeight !== null && String(maxHeight).trim() !== '') {
      formData.append('maxHeight', String(maxHeight).trim());
    }

    const res = await fetch(`${getApiBaseUrl()}/api/preview-compress`, {
      method: 'POST',
      body: formData,
      signal,
    });

    if (!res.ok) {
      throw await createApiError(res);
    }

    return res.json();
  },

  // CRUD Presets
  getPresets: () => requestJson('/api/presets'),
  createPreset: (payload) =>
    requestJson('/api/presets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePreset: (id, payload) =>
    requestJson(`/api/presets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePreset: (id) =>
    requestJson(`/api/presets/${id}`, {
      method: 'DELETE',
    }),

  // CRUD Contacts
  getContacts: (status) => {
    const query = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson(`/api/contacts${query}`);
  },
  createContact: (payload) =>
    requestJson('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateContact: (id, payload) =>
    requestJson(`/api/contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteContact: (id) =>
    requestJson(`/api/contacts/${id}`, {
      method: 'DELETE',
    }),

  // Historique & Statistiques SQLite
  getHistory: (limit = 50) => requestJson(`/api/history?limit=${encodeURIComponent(limit)}`),
  getHistoryStats: () => requestJson('/api/history/stats'),
  deleteHistoryEntry: (id) =>
    requestJson(`/api/history/${id}`, {
      method: 'DELETE',
    }),
  clearHistory: () =>
    requestJson('/api/history', {
      method: 'DELETE',
    }),

  // Profils de performance (Éco / Normal / Turbo)
  getSystemSettings: () => requestJson('/api/system/settings'),
  updateSystemSettings: (payload) =>
    requestJson('/api/system/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Pipelines chaînés (Workflows)
  getWorkflows: () => requestJson('/api/workflows'),
  createWorkflow: (payload) =>
    requestJson('/api/workflows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWorkflow: (id, payload) =>
    requestJson(`/api/workflows/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteWorkflow: (id) =>
    requestJson(`/api/workflows/${id}`, {
      method: 'DELETE',
    }),
  async runWorkflow(id, files) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }

    const res = await fetch(`${getApiBaseUrl()}/api/workflows/${encodeURIComponent(id)}/run`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      throw await createApiError(res);
    }

    const blob = await res.blob();
    const filename = extractFilenameFromDisposition(
      res.headers.get('Content-Disposition'),
      'sift-workflow-output',
    );
    return { blob, filename };
  },

  // Dossiers surveillés (Watch Folders) & Journal
  getWatchFolders: () => requestJson('/api/watch-folders'),
  createWatchFolder: (payload) =>
    requestJson('/api/watch-folders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWatchFolder: (id, payload) =>
    requestJson(`/api/watch-folders/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  toggleWatchFolder: (id) =>
    requestJson(`/api/watch-folders/${id}/toggle`, {
      method: 'POST',
    }),
  deleteWatchFolder: (id) =>
    requestJson(`/api/watch-folders/${id}`, {
      method: 'DELETE',
    }),
  getWatchLogs: (limit = 50) =>
    requestJson(`/api/watch-folders/logs?limit=${encodeURIComponent(limit)}`),
  clearWatchLogs: () =>
    requestJson('/api/watch-folders/logs', {
      method: 'DELETE',
    }),
};

export const api = IS_STANDALONE
  ? Object.fromEntries(
      Object.keys(httpApi).map((methodName) => [
        methodName,
        async (...args) => {
          const standalone = await loadStandaloneApi();
          return standalone[methodName](...args);
        },
      ]),
    )
  : httpApi;
