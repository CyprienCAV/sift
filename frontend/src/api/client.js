const rawApiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001';
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '');

export const FALLBACK_FORMATS = {
  categories: {
    image: {
      id: 'image',
      label: 'Images',
      inputs: ['png', 'jpg', 'jpeg', 'bmp', 'tiff'],
      outputs: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'pdf'],
    },
    document: {
      id: 'document',
      label: 'Texte & Documents',
      inputs: ['txt', 'md', 'html', 'docx'],
      outputs: ['txt', 'html', 'pdf'],
    },
    data: {
      id: 'data',
      label: 'Données',
      inputs: ['json', 'csv', 'yaml', 'yml'],
      outputs: ['json', 'csv', 'yaml'],
    },
  },
  conversions: {
    png: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'pdf'],
    jpg: ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'pdf'],
    jpeg: ['jpeg', 'jpg', 'png', 'bmp', 'tiff', 'pdf'],
    bmp: ['bmp', 'png', 'jpg', 'jpeg', 'tiff', 'pdf'],
    tiff: ['tiff', 'png', 'jpg', 'jpeg', 'bmp', 'pdf'],
    txt: ['html', 'pdf', 'txt'],
    md: ['txt', 'html', 'pdf'],
    html: ['txt', 'pdf', 'html'],
    docx: ['txt', 'html', 'pdf'],
    json: ['csv', 'yaml', 'json'],
    csv: ['json', 'yaml', 'csv'],
    yaml: ['json', 'csv', 'yaml'],
    yml: ['json', 'csv', 'yaml'],
  },
};

async function parseErrorResponse(res) {
  try {
    const data = await res.json();
    if (data?.error) return data.error;
  } catch {
    // Ignore non-JSON bodies
  }
  return `Erreur HTTP ${res.status}`;
}

async function requestJson(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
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

export const api = {
  // Santé serveur
  getHealth: () => requestJson('/api/health'),

  // Formats supportés et matrice de compatibilité
  getFormats: () => requestJson('/api/formats'),

  // Conversion multi-fichiers (renvoie { blob, filename })
  async convertFiles({ files, targetFormat, quality, asZip, mergePdf }) {
    const formData = new FormData();
    for (const file of files) {
      formData.append('files', file);
    }
    formData.append('targetFormat', targetFormat);
    formData.append('quality', String(quality));
    formData.append('asZip', asZip ? 'true' : 'false');
    formData.append('mergePdf', mergePdf ? 'true' : 'false');

    const res = await fetch(`${API_BASE_URL}/api/convert`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      throw new Error(await parseErrorResponse(res));
    }

    const blob = await res.blob();
    const isZipResponse =
      asZip || (files.length > 1 && !(mergePdf && targetFormat === 'pdf'));
    const firstBase = files[0]?.name?.replace(/\.[^.]+$/, '') || 'sift-output';
    const fallbackName = isZipResponse
      ? 'sift-converted.zip'
      : mergePdf && targetFormat === 'pdf'
        ? 'sift-merged.pdf'
        : `${firstBase}.${targetFormat}`;

    const filename = extractFilenameFromDisposition(
      res.headers.get('Content-Disposition'),
      fallbackName,
    );

    return { blob, filename };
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
};
