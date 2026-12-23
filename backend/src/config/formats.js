/**
 * Source unique de vérité pour les catégories, extensions supportées,
 * compatibilités de conversion, moteurs modulaires et types MIME (Sift v2.0).
 */

export const BASE_CATEGORIES = {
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
};

export const MEDIA_CATEGORIES = {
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
};

export const CATEGORIES = {
  ...BASE_CATEGORIES,
  ...MEDIA_CATEGORIES,
};

export const BASE_COMPATIBILITY = {
  // Images -> autres formats image (recompression incluse), WebP, ICO Windows/favicon + PDF
  png: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'webp', 'ico', 'pdf'],
  jpg: ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'webp', 'ico', 'pdf'],
  jpeg: ['jpeg', 'jpg', 'png', 'bmp', 'tiff', 'webp', 'ico', 'pdf'],
  bmp: ['bmp', 'png', 'jpg', 'jpeg', 'tiff', 'webp', 'ico', 'pdf'],
  tiff: ['tiff', 'png', 'jpg', 'jpeg', 'bmp', 'webp', 'ico', 'pdf'],

  // Texte & Documents -> txt, html, pdf ; PDF en entrée -> fusion / optimisation PDF
  txt: ['html', 'pdf', 'txt'],
  md: ['txt', 'html', 'pdf'],
  html: ['txt', 'pdf', 'html'],
  docx: ['txt', 'html', 'pdf'],
  pdf: ['pdf'],

  // Données structurées -> json, csv, yaml, xml, xlsx
  json: ['csv', 'yaml', 'xml', 'xlsx', 'json'],
  csv: ['json', 'yaml', 'xml', 'xlsx', 'csv'],
  yaml: ['json', 'csv', 'xml', 'xlsx', 'yaml'],
  yml: ['json', 'csv', 'xml', 'xlsx', 'yaml'],
  xml: ['json', 'csv', 'yaml', 'xlsx', 'xml'],
  xlsx: ['csv', 'json', 'yaml', 'xml', 'xlsx'],
};

export const MEDIA_COMPATIBILITY = {
  // Audio <-> Audio (compression "same" incluse)
  mp3: ['mp3', 'wav', 'ogg', 'flac', 'm4a'],
  wav: ['wav', 'mp3', 'ogg', 'flac', 'm4a'],
  ogg: ['ogg', 'mp3', 'wav', 'flac', 'm4a'],
  flac: ['flac', 'mp3', 'wav', 'ogg', 'm4a'],
  m4a: ['m4a', 'mp3', 'wav', 'ogg', 'flac'],

  // Vidéo -> Vidéo, GIF animé ou extraction Audio (compression "same" incluse pour tous les formats)
  mp4: ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg'],
  webm: ['webm', 'mp4', 'mov', 'gif', 'mp3', 'wav', 'ogg'],
  mov: ['mov', 'mp4', 'webm', 'gif', 'mp3', 'wav', 'ogg'],
  mkv: ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg'],
  avi: ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg'],
};

export const FORMAT_COMPATIBILITY = {
  ...BASE_COMPATIBILITY,
  ...MEDIA_COMPATIBILITY,
};

export const BASE_SAME_FORMAT_INPUTS = ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'pdf'];
export const MEDIA_SAME_FORMAT_INPUTS = [
  'mp3',
  'wav',
  'ogg',
  'flac',
  'm4a',
  'mp4',
  'webm',
  'mov',
  'mkv',
  'avi',
];

export const SAME_FORMAT_SUPPORTED_INPUTS = [
  ...BASE_SAME_FORMAT_INPUTS,
  ...MEDIA_SAME_FORMAT_INPUTS,
];

export const MEDIA_INPUT_FORMATS = Array.from(
  new Set(Object.values(MEDIA_CATEGORIES).flatMap((cat) => cat.inputs)),
);

export const MEDIA_OUTPUT_FORMATS = Array.from(
  new Set(Object.values(MEDIA_CATEGORIES).flatMap((cat) => cat.outputs)),
);

export const ALL_INPUT_FORMATS = Object.keys(FORMAT_COMPATIBILITY);

export const ALL_OUTPUT_FORMATS = Array.from(
  new Set(Object.values(CATEGORIES).flatMap((cat) => cat.outputs)),
);

export const PRESET_ALLOWED_FORMATS = [...ALL_OUTPUT_FORMATS, 'same'];

export const OUTPUT_MIME_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  bmp: 'image/bmp',
  tiff: 'image/tiff',
  webp: 'image/webp',
  ico: 'image/x-icon',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  html: 'text/html; charset=utf-8',
  json: 'application/json; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  yaml: 'application/yaml; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  gif: 'image/gif',
};

export function normalizeExtension(ext) {
  if (typeof ext !== 'string') return '';
  return ext.trim().toLowerCase().replace(/^\.+/, '');
}

export function getCategoryForInput(ext) {
  const normalized = normalizeExtension(ext);
  for (const category of Object.values(CATEGORIES)) {
    if (category.inputs.includes(normalized)) {
      return category.id;
    }
  }
  return null;
}

export function getRequiredEngineForFormat(ext) {
  const normalized = normalizeExtension(ext);
  if (MEDIA_INPUT_FORMATS.includes(normalized) || MEDIA_OUTPUT_FORMATS.includes(normalized)) {
    return 'ffmpeg';
  }
  return null;
}

export function isMediaFormat(ext) {
  return getRequiredEngineForFormat(ext) === 'ffmpeg';
}

export function getCompatibleOutputs(inputExt) {
  const normalized = normalizeExtension(inputExt);
  return FORMAT_COMPATIBILITY[normalized] ?? [];
}

/**
 * Résout le format cible effectif pour une extension donnée (gère targetFormat === "same").
 */
export function resolveTargetFormat(inputExt, targetExt) {
  const normInput = normalizeExtension(inputExt);
  const normTarget = normalizeExtension(targetExt);

  if (normTarget === 'same') {
    if (normInput === 'yml') return 'yaml';
    return normInput;
  }

  return normTarget;
}

export function isConversionSupported(inputExt, targetExt) {
  const normInput = normalizeExtension(inputExt);
  const normTarget = normalizeExtension(targetExt);

  if (normTarget === 'same') {
    if (SAME_FORMAT_SUPPORTED_INPUTS.includes(normInput)) {
      return true;
    }
    const resolved = resolveTargetFormat(normInput, normTarget);
    return getCompatibleOutputs(normInput).includes(resolved);
  }

  const compatible = getCompatibleOutputs(normInput);
  return compatible.includes(normTarget);
}

/**
 * Construit le payload de GET /api/formats en débloquant dynamiquement
 * les catégories Audio et Vidéo lorsque FFmpeg est installé.
 */
export function getFormatsPayload({ ffmpegInstalled = false } = {}) {
  const activeCategories = ffmpegInstalled
    ? { ...BASE_CATEGORIES, ...MEDIA_CATEGORIES }
    : { ...BASE_CATEGORIES };

  const activeConversions = ffmpegInstalled
    ? { ...BASE_COMPATIBILITY, ...MEDIA_COMPATIBILITY }
    : { ...BASE_COMPATIBILITY };

  const sameFormatCompression = ffmpegInstalled
    ? [...BASE_SAME_FORMAT_INPUTS, ...MEDIA_SAME_FORMAT_INPUTS]
    : [...BASE_SAME_FORMAT_INPUTS];

  const lockedFormats = ffmpegInstalled
    ? {}
    : {
        audio: { ...MEDIA_CATEGORIES.audio },
        video: { ...MEDIA_CATEGORIES.video },
      };

  return {
    categories: activeCategories,
    conversions: activeConversions,
    capabilities: {
      sameFormatCompression,
      pdfMergeInputs: ['pdf', 'png', 'jpg', 'jpeg', 'bmp', 'tiff'],
      renameVariables: ['{name}', '{date}', '{index}'],
      imageOptions: ['quality', 'maxWidth', 'maxHeight', 'stripMetadata'],
      mediaOptions: ['quality', 'maxWidth', 'maxHeight', 'stripMetadata'],
    },
    lockedFormats,
    requiredEngines: {
      ffmpeg: {
        installed: Boolean(ffmpegInstalled),
        categories: ['audio', 'video'],
        inputs: [...MEDIA_INPUT_FORMATS],
        outputs: [...MEDIA_OUTPUT_FORMATS],
      },
    },
  };
}
