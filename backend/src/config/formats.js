/**
 * Source unique de vérité pour les catégories, extensions supportées,
 * compatibilités de conversion et types MIME (Sift v1.5).
 */

export const CATEGORIES = {
  image: {
    id: 'image',
    label: 'Images',
    inputs: ['png', 'jpg', 'jpeg', 'bmp', 'tiff'],
    outputs: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'ico', 'pdf'],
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

export const FORMAT_COMPATIBILITY = {
  // Images -> autres formats image (recompression incluse), ICO Windows/favicon + PDF
  png: ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'ico', 'pdf'],
  jpg: ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'ico', 'pdf'],
  jpeg: ['jpeg', 'jpg', 'png', 'bmp', 'tiff', 'ico', 'pdf'],
  bmp: ['bmp', 'png', 'jpg', 'jpeg', 'tiff', 'ico', 'pdf'],
  tiff: ['tiff', 'png', 'jpg', 'jpeg', 'bmp', 'ico', 'pdf'],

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

export const SAME_FORMAT_SUPPORTED_INPUTS = ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'pdf'];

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
    const resolved = resolveTargetFormat(normInput, normTarget);
    return getCompatibleOutputs(normInput).includes(resolved);
  }

  const compatible = getCompatibleOutputs(normInput);
  return compatible.includes(normTarget);
}

export function getFormatsPayload() {
  return {
    categories: CATEGORIES,
    conversions: FORMAT_COMPATIBILITY,
    capabilities: {
      sameFormatCompression: SAME_FORMAT_SUPPORTED_INPUTS,
      pdfMergeInputs: ['pdf', 'png', 'jpg', 'jpeg', 'bmp', 'tiff'],
      renameVariables: ['{name}', '{date}', '{index}'],
      imageOptions: ['quality', 'maxWidth', 'maxHeight', 'stripMetadata'],
    },
  };
}
