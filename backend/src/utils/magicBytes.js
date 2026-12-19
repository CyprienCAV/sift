import fs from 'node:fs/promises';

const SIGNATURES = [
  {
    type: 'png',
    label: 'PNG',
    match: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  {
    type: 'jpg',
    label: 'JPEG',
    match: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  {
    type: 'pdf',
    label: 'PDF',
    match: (buf) =>
      buf.length >= 5 &&
      buf[0] === 0x25 &&
      buf[1] === 0x50 &&
      buf[2] === 0x44 &&
      buf[3] === 0x46 &&
      buf[4] === 0x2d,
  },
  {
    type: 'zip',
    label: 'ZIP/Office (OOXML)',
    match: (buf) =>
      buf.length >= 4 &&
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      ((buf[2] === 0x03 && buf[3] === 0x04) ||
        (buf[2] === 0x05 && buf[3] === 0x06) ||
        (buf[2] === 0x07 && buf[3] === 0x08)),
  },
  {
    type: 'bmp',
    label: 'BMP',
    match: (buf) => buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d,
  },
  {
    type: 'tiff',
    label: 'TIFF',
    match: (buf) =>
      buf.length >= 4 &&
      ((buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
        (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)),
  },
  {
    type: 'gif',
    label: 'GIF',
    match: (buf) =>
      buf.length >= 6 &&
      buf[0] === 0x47 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x38 &&
      (buf[4] === 0x37 || buf[4] === 0x39) &&
      buf[5] === 0x61,
  },
  {
    type: 'webp',
    label: 'WEBP',
    match: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  {
    type: 'wav',
    label: 'WAV (RIFF)',
    match: (buf) =>
      buf.length >= 12 &&
      (buf.subarray(0, 4).toString('ascii') === 'RIFF' ||
        buf.subarray(0, 4).toString('ascii') === 'RF64') &&
      buf.subarray(8, 12).toString('ascii') === 'WAVE',
  },
  {
    type: 'avi',
    label: 'AVI (RIFF)',
    match: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'AVI ',
  },
  {
    type: 'isobmff',
    label: 'MP4/MOV/M4A (ISO BMFF)',
    match: (buf) => buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp',
  },
  {
    type: 'quicktime',
    label: 'QuickTime (MOV)',
    match: (buf) => {
      if (buf.length < 8) return false;
      const atom = buf.subarray(4, 8).toString('ascii');
      return atom === 'moov' || atom === 'wide' || atom === 'mdat' || atom === 'free' || atom === 'pnot';
    },
  },
  {
    type: 'ebml',
    label: 'WebM/MKV (EBML)',
    match: (buf) =>
      buf.length >= 4 &&
      buf[0] === 0x1a &&
      buf[1] === 0x45 &&
      buf[2] === 0xdf &&
      buf[3] === 0xa3,
  },
  {
    type: 'ogg',
    label: 'OGG',
    match: (buf) => buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'OggS',
  },
  {
    type: 'flac',
    label: 'FLAC',
    match: (buf) => buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'fLaC',
  },
  {
    type: 'mp3',
    label: 'MP3',
    match: (buf) => {
      if (buf.length >= 3 && buf.subarray(0, 3).toString('ascii') === 'ID3') {
        return true;
      }
      // En-tête de trame MPEG Audio (ex: FF FB, FF FA, FF F3, FF F2) en excluant UTF-16 BOM (FF FE)
      return (
        buf.length >= 4 &&
        buf[0] === 0xff &&
        (buf[1] & 0xe0) === 0xe0 &&
        buf[1] !== 0xfe &&
        buf[1] !== 0xff &&
        (buf[1] & 0x18) !== 0x08 &&
        (buf[1] & 0x06) !== 0x00 &&
        (buf[2] & 0xf0) !== 0xf0 &&
        (buf[2] & 0x0c) !== 0x0c
      );
    },
  },
  {
    type: 'exe',
    label: 'Exécutable Windows (MZ)',
    match: (buf) => buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a,
  },
];

// Signatures attendues pour les formats binaires pris en charge
const EXPECTED_BINARY_SIGNATURES = {
  png: ['png'],
  jpg: ['jpg'],
  jpeg: ['jpg'],
  bmp: ['bmp'],
  tiff: ['tiff'],
  pdf: ['pdf'],
  docx: ['zip'],
  xlsx: ['zip'],
  mp4: ['isobmff'],
  m4a: ['isobmff'],
  mov: ['isobmff', 'quicktime'],
  webm: ['ebml'],
  mkv: ['ebml'],
  wav: ['wav'],
  avi: ['avi'],
  ogg: ['ogg'],
  flac: ['flac'],
  mp3: ['mp3'],
};

const TEXT_EXTENSIONS = new Set(['txt', 'md', 'html', 'json', 'csv', 'yaml', 'yml', 'xml']);

async function readHeaderBytes(filePath, byteCount = 16) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(byteCount);
    const { bytesRead } = await handle.read(buffer, 0, byteCount, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/**
 * Détecte le vrai type binaire d'un fichier via ses premiers octets (Magic Bytes).
 */
export async function detectFileSignature(filePath) {
  const header = await readHeaderBytes(filePath, 16);
  if (header.length === 0) {
    return { type: 'empty', label: 'fichier vide', header };
  }

  for (const sig of SIGNATURES) {
    if (sig.match(header)) {
      return { type: sig.type, label: sig.label, header };
    }
  }

  return { type: 'unknown', label: 'texte ou format non binaire', header };
}

/**
 * Valide que le contenu binaire (Magic Bytes) est cohérent avec l'extension déclarée.
 * Lève une erreur HTTP 400 claire en cas de fichier mal renommé ou corrompu.
 */
export async function validateFileSignature(filePath, declaredExt, originalName = 'fichier') {
  const detected = await detectFileSignature(filePath);
  const expectedTypes = EXPECTED_BINARY_SIGNATURES[declaredExt];

  if (expectedTypes) {
    if (detected.type === 'empty') {
      const err = new Error(
        `Le fichier "${originalName}" est vide et ne correspond pas au format .${declaredExt.toUpperCase()}.`,
      );
      err.status = 400;
      throw err;
    }

    if (!expectedTypes.includes(detected.type)) {
      const detail =
        detected.type !== 'unknown'
          ? `signature détectée : ${detected.label}`
          : 'en-tête binaire incompatible (fichier probablement mal renommé ou corrompu)';
      const err = new Error(
        `Le fichier "${originalName}" ne correspond pas au format .${declaredExt.toUpperCase()} (${detail}).`,
      );
      err.status = 400;
      throw err;
    }

    return detected;
  }

  // Empêche un fichier binaire renommé en .json / .csv / .xml / .txt de passer silencieusement
  if (TEXT_EXTENSIONS.has(declaredExt) && detected.type !== 'unknown' && detected.type !== 'empty') {
    const err = new Error(
      `Le fichier "${originalName}" semble être un fichier binaire (${detected.label}) et non un fichier .${declaredExt.toUpperCase()}.`,
    );
    err.status = 400;
    throw err;
  }

  return detected;
}
