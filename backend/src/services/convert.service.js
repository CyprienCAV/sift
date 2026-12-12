import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import { TMP_DIR } from '../config/env.js';
import {
  ALL_OUTPUT_FORMATS,
  OUTPUT_MIME_TYPES,
  getCategoryForInput,
  getCompatibleOutputs,
  isConversionSupported,
  normalizeExtension,
} from '../config/formats.js';
import { convertData } from './data.converter.js';
import { convertDocument } from './document.converter.js';
import { convertImage, convertImagesToPdf } from './image.converter.js';

export function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function parseBooleanField(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'oui'].includes(normalized)) return true;
  if (['false', '0', 'no', 'non'].includes(normalized)) return false;
  return defaultValue;
}

export function parseQualityField(value, defaultValue = 80) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 10 || parsed > 100) {
    throw createHttpError(400, 'Le paramètre "quality" doit être un entier entre 10 et 100.');
  }
  return parsed;
}

function sanitizeBaseName(originalName) {
  const rawName = path.parse(originalName || 'fichier').name;
  const cleaned = rawName
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\.+$/g, '')
    .trim();
  return cleaned || 'fichier';
}

function makeUniqueFilename(baseName, ext, usedNames) {
  let candidate = `${baseName}.${ext}`;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${baseName}-${counter}.${ext}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

async function createZipArchiveFile(convertedItems) {
  await fsp.mkdir(TMP_DIR, { recursive: true });
  const zipPath = path.join(TMP_DIR, `sift-${crypto.randomUUID()}.zip`);

  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = new ZipArchive({ zlib: { level: 9 } });

    let settled = false;
    const fail = (err) => {
      if (!settled) {
        settled = true;
        output.destroy();
        reject(err);
      }
    };

    output.on('close', () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    });

    output.on('error', fail);
    archive.on('error', fail);
    archive.on('warning', (err) => {
      if (err.code !== 'ENOENT') {
        fail(err);
      }
    });

    archive.pipe(output);

    for (const item of convertedItems) {
      archive.append(item.buffer, { name: item.filename });
    }

    archive.finalize();
  });

  return zipPath;
}

export async function cleanupPaths(pathsToRemove) {
  await Promise.all(
    pathsToRemove
      .filter(Boolean)
      .map((filePath) => fsp.rm(filePath, { force: true, recursive: true }).catch(() => {})),
  );
}

/**
 * Orchestre la conversion d'un ou plusieurs fichiers et prépare soit un buffer direct,
 * soit une archive .zip temporaire à streamer puis supprimer.
 */
export async function convertUploadedFiles({
  files,
  targetFormat,
  quality,
  asZip,
  mergePdf,
}) {
  if (!Array.isArray(files) || files.length === 0) {
    throw createHttpError(400, 'Aucun fichier fourni pour la conversion.');
  }

  const normalizedTarget = normalizeExtension(targetFormat);
  if (!normalizedTarget) {
    throw createHttpError(400, 'Le champ "targetFormat" est obligatoire.');
  }
  if (!ALL_OUTPUT_FORMATS.includes(normalizedTarget)) {
    throw createHttpError(
      400,
      `Format cible "${normalizedTarget}" non supporté. Formats disponibles : ${ALL_OUTPUT_FORMATS.join(', ')}.`,
    );
  }

  const parsedQuality = parseQualityField(quality, 80);
  const shouldZip = parseBooleanField(asZip, false);
  const shouldMergePdf = parseBooleanField(mergePdf, false);

  // Vérifie la compatibilité de chaque fichier avant de lancer les conversions
  const preparedFiles = files.map((file) => {
    const inputExt = normalizeExtension(path.extname(file.originalname));
    if (!inputExt) {
      throw createHttpError(400, `Le fichier "${file.originalname}" n'a pas d'extension reconnue.`);
    }

    const category = getCategoryForInput(inputExt);
    if (!category) {
      throw createHttpError(
        400,
        `L'extension ".${inputExt}" (${file.originalname}) n'est pas prise en charge par Sift.`,
      );
    }

    if (!isConversionSupported(inputExt, normalizedTarget)) {
      const compatible = getCompatibleOutputs(inputExt);
      throw createHttpError(
        400,
        `Conversion impossible de ".${inputExt}" vers ".${normalizedTarget}" pour "${file.originalname}". Formats compatibles : ${compatible.join(', ')}.`,
      );
    }

    return {
      ...file,
      inputExt,
      category,
    };
  });

  const allImages = preparedFiles.every((file) => file.category === 'image');

  // Cas spécial : fusion de plusieurs images en un seul PDF
  if (shouldMergePdf && normalizedTarget === 'pdf' && allImages) {
    const mergedBuffer = await convertImagesToPdf(
      preparedFiles.map((file) => file.path),
      parsedQuality,
    );

    const mergedItem = {
      filename: 'sift-merged.pdf',
      buffer: mergedBuffer,
      mimeType: OUTPUT_MIME_TYPES.pdf,
    };

    if (shouldZip) {
      const zipPath = await createZipArchiveFile([mergedItem]);
      return {
        type: 'file',
        filePath: zipPath,
        filename: 'sift-converted.zip',
        mimeType: OUTPUT_MIME_TYPES.zip,
        tempFiles: [zipPath],
      };
    }

    return {
      type: 'buffer',
      buffer: mergedItem.buffer,
      filename: mergedItem.filename,
      mimeType: mergedItem.mimeType,
      tempFiles: [],
    };
  }

  // Conversion individuelle de chaque fichier
  const usedNames = new Set();
  const convertedItems = [];

  for (const file of preparedFiles) {
    let buffer;
    if (file.category === 'image') {
      buffer = await convertImage(file.path, normalizedTarget, parsedQuality);
    } else if (file.category === 'document') {
      buffer = await convertDocument(
        file.path,
        file.inputExt,
        normalizedTarget,
        file.originalname,
      );
    } else if (file.category === 'data') {
      buffer = await convertData(file.path, file.inputExt, normalizedTarget);
    } else {
      throw createHttpError(400, `Catégorie non supportée : ${file.category}`);
    }

    const baseName = sanitizeBaseName(file.originalname);
    const filename = makeUniqueFilename(baseName, normalizedTarget, usedNames);

    convertedItems.push({
      filename,
      buffer,
      mimeType: OUTPUT_MIME_TYPES[normalizedTarget] || 'application/octet-stream',
    });
  }

  // Si plusieurs fichiers OU asZip=true -> regroupement dans un .zip
  if (convertedItems.length > 1 || shouldZip) {
    const zipPath = await createZipArchiveFile(convertedItems);
    return {
      type: 'file',
      filePath: zipPath,
      filename: 'sift-converted.zip',
      mimeType: OUTPUT_MIME_TYPES.zip,
      tempFiles: [zipPath],
    };
  }

  const single = convertedItems[0];
  return {
    type: 'buffer',
    buffer: single.buffer,
    filename: single.filename,
    mimeType: single.mimeType,
    tempFiles: [],
  };
}
