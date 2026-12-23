import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import { TMP_DIR } from '../config/env.js';
import {
  ALL_OUTPUT_FORMATS,
  CATEGORIES,
  OUTPUT_MIME_TYPES,
  getCategoryForInput,
  getCompatibleOutputs,
  getRequiredEngineForFormat,
  isConversionSupported,
  normalizeExtension,
  resolveTargetFormat,
} from '../config/formats.js';
import { validateFileSignature } from '../utils/magicBytes.js';
import { convertData } from './data.converter.js';
import { convertDocument } from './document.converter.js';
import { isEngineInstalled } from './engines.service.js';
import { convertImageWithDetails } from './image.converter.js';
import { convertMedia } from './media.converter.js';
import { mergeToSinglePdf, optimizePdf } from './pdf.converter.js';
import { getCurrentPerformanceConfig } from './performance.service.js';

export function createHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  if (extra.code) err.code = extra.code;
  if (extra.engine) err.engine = extra.engine;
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

export function parseOptionalDimension(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 16000) {
    throw createHttpError(
      400,
      `Le paramètre "${fieldName}" doit être un entier positif entre 1 et 16000.`,
    );
  }
  return parsed;
}

function sanitizeFilenameSegment(rawValue, fallback = 'fichier') {
  const cleaned = String(rawValue || '')
    .replace(/\.\.+/g, '_')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[._\s]+|[._\s]+$/g, '')
    .slice(0, 160)
    .trim();

  return cleaned || fallback;
}

function sanitizeBaseName(originalName) {
  const rawName = path.parse(originalName || 'fichier').name;
  return sanitizeFilenameSegment(rawName, 'fichier');
}

function formatCurrentDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Applique un motif de renommage optionnel ({name}, {date}, {index})
 * avec nettoyage strict contre toute tentative de path traversal.
 */
function buildOutputBaseName(originalName, renamePattern, index, dateStr) {
  const cleanOriginalBase = sanitizeBaseName(originalName);

  if (typeof renamePattern !== 'string' || renamePattern.trim().length === 0) {
    return cleanOriginalBase;
  }

  const expanded = renamePattern
    .trim()
    .replaceAll('{name}', cleanOriginalBase)
    .replaceAll('{date}', dateStr)
    .replaceAll('{index}', String(index + 1));

  return sanitizeFilenameSegment(expanded, cleanOriginalBase);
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
 * soit une archive .zip temporaire à streamer puis supprimer, ainsi que les métadonnées d'historique.
 */
export async function convertUploadedFiles({
  files,
  targetFormat,
  quality,
  asZip,
  mergePdf,
  maxWidth,
  maxHeight,
  stripMetadata,
  renamePattern,
}) {
  if (!Array.isArray(files) || files.length === 0) {
    throw createHttpError(400, 'Aucun fichier fourni pour la conversion.');
  }

  const normalizedTarget = normalizeExtension(targetFormat);
  if (!normalizedTarget) {
    throw createHttpError(400, 'Le champ "targetFormat" est obligatoire.');
  }
  if (normalizedTarget !== 'same' && !ALL_OUTPUT_FORMATS.includes(normalizedTarget)) {
    throw createHttpError(
      400,
      `Format cible "${normalizedTarget}" non supporté. Formats disponibles : ${ALL_OUTPUT_FORMATS.join(', ')}, same.`,
    );
  }

  const parsedQuality = parseQualityField(quality, 80);
  const shouldZip = parseBooleanField(asZip, false);
  const shouldMergePdf = parseBooleanField(mergePdf, false);
  const parsedMaxWidth = parseOptionalDimension(maxWidth, 'maxWidth');
  const parsedMaxHeight = parseOptionalDimension(maxHeight, 'maxHeight');
  const shouldStripMetadata = parseBooleanField(stripMetadata, true);
  const dateStr = formatCurrentDate();

  let ffmpegAvailable = null;
  const ensureFfmpegAvailable = async () => {
    if (ffmpegAvailable === null) {
      ffmpegAvailable = await isEngineInstalled('ffmpeg');
    }
    if (!ffmpegAvailable) {
      throw createHttpError(
        400,
        'Le module FFmpeg est requis pour convertir les fichiers Audio et Vidéo. Installez-le en 1 clic depuis le gestionnaire de moteurs.',
        { code: 'ENGINE_REQUIRED', engine: 'ffmpeg' },
      );
    }
  };

  if (getRequiredEngineForFormat(normalizedTarget) === 'ffmpeg') {
    await ensureFfmpegAvailable();
  }

  // Vérifie l'extension, la disponibilité moteur, la compatibilité ET la signature binaire (Magic Bytes)
  const preparedFiles = [];
  for (const file of files) {
    const inputExt = normalizeExtension(path.extname(file.originalname));
    if (!inputExt) {
      throw createHttpError(400, `Le fichier "${file.originalname}" n'a pas d'extension reconnue.`);
    }

    if (getRequiredEngineForFormat(inputExt) === 'ffmpeg') {
      await ensureFfmpegAvailable();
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

    await validateFileSignature(file.path, inputExt, file.originalname);

    const effectiveTarget = resolveTargetFormat(inputExt, normalizedTarget);
    preparedFiles.push({
      ...file,
      inputExt,
      category,
      effectiveTarget,
    });
  }

  const originalSize = preparedFiles.reduce((sum, file) => sum + Number(file.size || 0), 0);
  const sourceFormats = Array.from(new Set(preparedFiles.map((file) => file.inputExt))).join(',');

  const allMergeableForPdf = preparedFiles.every(
    (file) => file.category === 'image' || file.inputExt === 'pdf',
  );

  // Cas spécial : fusion de plusieurs images et/ou PDF en un seul PDF optimisé
  if (
    shouldMergePdf &&
    allMergeableForPdf &&
    preparedFiles.every((file) => file.effectiveTarget === 'pdf')
  ) {
    const mergedBuffer = await mergeToSinglePdf(preparedFiles, {
      quality: parsedQuality,
      maxWidth: parsedMaxWidth,
      maxHeight: parsedMaxHeight,
      stripMetadata: shouldStripMetadata,
    });

    const mergedBase =
      typeof renamePattern === 'string' && renamePattern.trim().length > 0
        ? buildOutputBaseName(preparedFiles[0].originalname, renamePattern, 0, dateStr)
        : 'sift-merged';

    const mergedItem = {
      filename: `${mergedBase}.pdf`,
      buffer: mergedBuffer,
      mimeType: OUTPUT_MIME_TYPES.pdf,
    };

    if (shouldZip) {
      const zipPath = await createZipArchiveFile([mergedItem]);
      const zipStats = await fsp.stat(zipPath);
      return {
        type: 'file',
        filePath: zipPath,
        filename: 'sift-converted.zip',
        mimeType: OUTPUT_MIME_TYPES.zip,
        tempFiles: [zipPath],
        historyMeta: {
          fileCount: preparedFiles.length,
          sourceFormats,
          targetFormat: normalizedTarget,
          originalSize,
          outputSize: zipStats.size,
          asZip: true,
        },
      };
    }

    return {
      type: 'buffer',
      buffer: mergedItem.buffer,
      filename: mergedItem.filename,
      mimeType: mergedItem.mimeType,
      tempFiles: [],
      historyMeta: {
        fileCount: preparedFiles.length,
        sourceFormats,
        targetFormat: normalizedTarget,
        originalSize,
        outputSize: mergedItem.buffer.length,
        asZip: false,
      },
    };
  }

  // Conversion individuelle de chaque fichier avec concurrence bornée selon le profil de performance
  const perf = getCurrentPerformanceConfig();
  const workerCount = Math.max(1, Math.min(perf.concurrency, preparedFiles.length));
  const rawBuffers = new Array(preparedFiles.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < preparedFiles.length) {
      const idx = nextIndex;
      nextIndex += 1;
      const file = preparedFiles[idx];
      const target = file.effectiveTarget;

      if (file.inputExt === 'pdf') {
        rawBuffers[idx] = await optimizePdf(file.path, { stripMetadata: shouldStripMetadata });
      } else if (file.category === 'image') {
        const result = await convertImageWithDetails(file.path, target, {
          inputExt: file.inputExt,
          quality: parsedQuality,
          maxWidth: parsedMaxWidth,
          maxHeight: parsedMaxHeight,
          stripMetadata: shouldStripMetadata,
        });
        rawBuffers[idx] = result.buffer;
      } else if (file.category === 'document') {
        rawBuffers[idx] = await convertDocument(file.path, file.inputExt, target, file.originalname);
      } else if (file.category === 'data') {
        rawBuffers[idx] = await convertData(file.path, file.inputExt, target);
      } else if (file.category === 'audio' || file.category === 'video') {
        rawBuffers[idx] = await convertMedia(file.path, target, {
          quality: parsedQuality,
          maxWidth: parsedMaxWidth,
          maxHeight: parsedMaxHeight,
          stripMetadata: shouldStripMetadata,
          threads: perf.ffmpegThreads,
        });
      } else {
        throw createHttpError(400, `Catégorie non supportée : ${file.category}`);
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  const usedNames = new Set();
  const convertedItems = preparedFiles.map((file, i) => {
    const target = file.effectiveTarget;
    const baseName = buildOutputBaseName(file.originalname, renamePattern, i, dateStr);
    const filename = makeUniqueFilename(baseName, target, usedNames);

    return {
      filename,
      buffer: rawBuffers[i],
      mimeType: OUTPUT_MIME_TYPES[target] || 'application/octet-stream',
    };
  });

  // Si plusieurs fichiers OU asZip=true -> regroupement dans un .zip
  if (convertedItems.length > 1 || shouldZip) {
    const zipPath = await createZipArchiveFile(convertedItems);
    const zipStats = await fsp.stat(zipPath);
    return {
      type: 'file',
      filePath: zipPath,
      filename: 'sift-converted.zip',
      mimeType: OUTPUT_MIME_TYPES.zip,
      tempFiles: [zipPath],
      historyMeta: {
        fileCount: preparedFiles.length,
        sourceFormats,
        targetFormat: normalizedTarget,
        originalSize,
        outputSize: zipStats.size,
        asZip: true,
      },
    };
  }

  const single = convertedItems[0];
  return {
    type: 'buffer',
    buffer: single.buffer,
    filename: single.filename,
    mimeType: single.mimeType,
    tempFiles: [],
    historyMeta: {
      fileCount: preparedFiles.length,
      sourceFormats,
      targetFormat: normalizedTarget,
      originalSize,
      outputSize: single.buffer.length,
      asZip: false,
    },
  };
}

/**
 * Prévisualise la compression / conversion d'une image unique pour un comparateur Avant/Après.
 */
export async function previewImageCompression({
  file,
  quality,
  targetFormat = 'same',
  maxWidth,
  maxHeight,
  stripMetadata,
}) {
  if (!file) {
    throw createHttpError(400, 'Aucune image fournie pour la prévisualisation.');
  }

  const inputExt = normalizeExtension(path.extname(file.originalname));
  if (!CATEGORIES.image.inputs.includes(inputExt)) {
    throw createHttpError(
      400,
      `La prévisualisation de compression n'accepte que les images (${CATEGORIES.image.inputs.join(', ')}).`,
    );
  }

  await validateFileSignature(file.path, inputExt, file.originalname);

  const normalizedTarget = normalizeExtension(targetFormat || 'same');
  const effectiveTarget = resolveTargetFormat(inputExt, normalizedTarget);
  const allowedPreviewOutputs = CATEGORIES.image.outputs.filter((fmt) => fmt !== 'pdf');

  if (!allowedPreviewOutputs.includes(effectiveTarget)) {
    throw createHttpError(
      400,
      `Format cible de prévisualisation invalide : "${targetFormat}". Formats autorisés : ${allowedPreviewOutputs.join(', ')}, same.`,
    );
  }

  const parsedQuality = parseQualityField(quality, 80);
  const parsedMaxWidth = parseOptionalDimension(maxWidth, 'maxWidth');
  const parsedMaxHeight = parseOptionalDimension(maxHeight, 'maxHeight');
  const shouldStripMetadata = parseBooleanField(stripMetadata, true);

  const { buffer, width, height, mimeType } = await convertImageWithDetails(
    file.path,
    effectiveTarget,
    {
      inputExt,
      quality: parsedQuality,
      maxWidth: parsedMaxWidth,
      maxHeight: parsedMaxHeight,
      stripMetadata: shouldStripMetadata,
    },
  );

  const originalSize = Number(file.size || 0);
  const compressedSize = buffer.length;
  const savedBytes = originalSize - compressedSize;
  const savedPercent =
    originalSize > 0 ? Number(((savedBytes / originalSize) * 100).toFixed(1)) : 0;

  return {
    originalSize,
    compressedSize,
    savedBytes,
    savedPercent,
    mimeType,
    targetFormat: effectiveTarget,
    width,
    height,
    previewDataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
  };
}
