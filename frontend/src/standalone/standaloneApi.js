import JSZip from 'jszip';
import { convertDataInBrowser } from './dataBrowserConverter.js';
import {
  convertDocumentInBrowser,
  mergeFilesToSinglePdfInBrowser,
} from './documentBrowserConverter.js';
import {
  convertImageInBrowser,
  getExtension,
  previewImageCompressionInBrowser,
} from './imageBrowserConverter.js';
import {
  clearHistory,
  createContact,
  createPreset,
  createWorkflow,
  deleteContact,
  deleteHistoryEntry,
  deletePreset,
  deleteWorkflow,
  getHistoryStats,
  getStoredPerformanceSettings,
  getWorkflowById,
  listContacts,
  listHistory,
  listPresets,
  listWorkflows,
  recordHistoryEntry,
  savePerformanceSettings,
  updateContact,
  updatePreset,
  updateWorkflow,
} from './standaloneStorage.js';

const IMAGE_INPUTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);
const DOCUMENT_INPUTS = new Set(['txt', 'md', 'html', 'pdf']);
const DATA_INPUTS = new Set(['json', 'csv', 'yaml', 'yml', 'xml']);
const LOCKED_FFMPEG_INPUTS = new Set([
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
]);
const PDF_MERGE_INPUTS = new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp', 'bmp']);

export const STANDALONE_FORMATS = {
  categories: {
    image: {
      id: 'image',
      label: 'Images',
      inputs: ['png', 'jpg', 'jpeg', 'webp', 'bmp'],
      outputs: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'ico', 'pdf'],
    },
    document: {
      id: 'document',
      label: 'Texte & Documents',
      inputs: ['txt', 'md', 'html', 'pdf'],
      outputs: ['txt', 'html', 'pdf'],
    },
    data: {
      id: 'data',
      label: 'Données',
      inputs: ['json', 'csv', 'yaml', 'yml', 'xml'],
      outputs: ['json', 'csv', 'yaml', 'xml'],
    },
  },
  conversions: {
    png: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'ico', 'pdf'],
    jpg: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'ico', 'pdf'],
    jpeg: ['jpeg', 'jpg', 'png', 'webp', 'bmp', 'ico', 'pdf'],
    webp: ['webp', 'png', 'jpg', 'jpeg', 'bmp', 'ico', 'pdf'],
    bmp: ['bmp', 'png', 'jpg', 'jpeg', 'webp', 'ico', 'pdf'],
    txt: ['html', 'pdf', 'txt'],
    md: ['txt', 'html', 'pdf'],
    html: ['txt', 'pdf', 'html'],
    pdf: ['pdf'],
    json: ['csv', 'yaml', 'xml', 'json'],
    csv: ['json', 'yaml', 'xml', 'csv'],
    yaml: ['json', 'csv', 'xml', 'yaml'],
    yml: ['json', 'csv', 'xml', 'yaml'],
    xml: ['json', 'csv', 'yaml', 'xml'],
  },
  capabilities: {
    sameFormatCompression: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'pdf'],
    pdfMergeInputs: ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'bmp'],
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

function formatTodayDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function sanitizeSegment(rawValue, fallback = 'sift-output') {
  const withoutControl = Array.from(String(rawValue || ''))
    .map((ch) => (ch.codePointAt(0) < 32 ? '_' : ch))
    .join('');

  const cleaned = withoutControl
    .replace(/\.\.+/g, '_')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[._\s]+|[._\s]+$/g, '')
    .slice(0, 120)
    .trim();

  return cleaned || fallback;
}

function buildOutputFilename(originalFilename, outputExt, renamePattern, index) {
  const baseName = sanitizeSegment(
    String(originalFilename || 'fichier').replace(/\.[^.]+$/, ''),
    'fichier',
  );
  const ext = String(outputExt || 'bin').toLowerCase();

  if (typeof renamePattern === 'string' && renamePattern.trim().length > 0) {
    const expanded = renamePattern
      .trim()
      .replaceAll('{name}', baseName)
      .replaceAll('{date}', formatTodayDate())
      .replaceAll('{index}', String(index));
    return `${sanitizeSegment(expanded, baseName)}.${ext}`;
  }

  return `${baseName}.${ext}`;
}

function dedupeFilename(filename, usedNames) {
  const lower = filename.toLowerCase();
  if (!usedNames.has(lower)) {
    usedNames.add(lower);
    return filename;
  }

  const dotIdx = filename.lastIndexOf('.');
  const stem = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const ext = dotIdx > 0 ? filename.slice(dotIdx) : '';
  let counter = 2;
  let candidate = `${stem}_${counter}${ext}`;
  while (usedNames.has(candidate.toLowerCase())) {
    counter += 1;
    candidate = `${stem}_${counter}${ext}`;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

async function mapWithConcurrency(items, concurrency, worker) {
  const limit = Math.max(1, Math.min(items.length || 1, Number(concurrency) || 2));
  const results = new Array(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}

async function convertSingleFile(file, targetFormat, options) {
  const ext = getExtension(file.name);
  if (LOCKED_FFMPEG_INPUTS.has(ext)) {
    const err = new Error(
      'Les conversions Audio/Vidéo (FFmpeg) nécessitent Sift Portable (Clé USB) ou Sift Desktop ++.',
    );
    err.status = 400;
    err.code = 'ENGINE_REQUIRED';
    err.engine = 'ffmpeg';
    throw err;
  }

  const normalizedTarget = String(targetFormat || '').toLowerCase();

  if (IMAGE_INPUTS.has(ext)) {
    if (normalizedTarget === 'pdf') {
      return convertDocumentInBrowser(file, 'pdf', options);
    }
    return convertImageInBrowser(file, normalizedTarget, options);
  }

  if (DOCUMENT_INPUTS.has(ext)) {
    return convertDocumentInBrowser(file, normalizedTarget, options);
  }

  if (DATA_INPUTS.has(ext)) {
    return convertDataInBrowser(file, normalizedTarget);
  }

  const err = new Error(`Extension .${ext || '?'} non prise en charge dans le navigateur.`);
  err.status = 400;
  throw err;
}

async function convertFilesInBrowser({
  files,
  targetFormat,
  quality = 80,
  asZip = false,
  mergePdf = false,
  maxWidth = null,
  maxHeight = null,
  stripMetadata = true,
  renamePattern = '',
}) {
  const inputFiles = Array.from(files || []);
  if (inputFiles.length === 0) {
    throw new Error('Aucun fichier fourni pour la conversion.');
  }

  const normalizedTarget = String(targetFormat || '').trim().toLowerCase();
  const sourceExts = inputFiles.map((f) => getExtension(f.name) || 'bin');
  const totalOriginalBytes = inputFiles.reduce((sum, f) => sum + (f.size || 0), 0);

  for (const ext of sourceExts) {
    if (LOCKED_FFMPEG_INPUTS.has(ext)) {
      const err = new Error(
        'Les conversions Audio/Vidéo (FFmpeg) nécessitent Sift Portable (Clé USB) ou Sift Desktop ++.',
      );
      err.status = 400;
      err.code = 'ENGINE_REQUIRED';
      err.engine = 'ffmpeg';
      throw err;
    }
  }

  const canMergePdf =
    Boolean(mergePdf) &&
    inputFiles.length > 1 &&
    sourceExts.every((ext) => PDF_MERGE_INPUTS.has(ext)) &&
    (normalizedTarget === 'pdf' ||
      (normalizedTarget === 'same' && sourceExts.every((ext) => ext === 'pdf')));

  if (canMergePdf) {
    const mergedBlob = await mergeFilesToSinglePdfInBrowser(inputFiles, {
      quality,
      maxWidth,
      maxHeight,
      stripMetadata,
    });
    const mergedFilename = buildOutputFilename(
      renamePattern ? inputFiles[0].name : 'sift-merged.pdf',
      'pdf',
      renamePattern,
      1,
    );

    if (asZip) {
      const zip = new JSZip();
      zip.file(mergedFilename, mergedBlob);
      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });
      recordHistoryEntry({
        fileCount: inputFiles.length,
        sourceFormats: sourceExts,
        targetFormat: 'pdf',
        originalSize: totalOriginalBytes,
        outputSize: zipBlob.size,
        asZip: true,
      });
      return { blob: zipBlob, filename: 'sift-converted.zip' };
    }

    recordHistoryEntry({
      fileCount: inputFiles.length,
      sourceFormats: sourceExts,
      targetFormat: 'pdf',
      originalSize: totalOriginalBytes,
      outputSize: mergedBlob.size,
      asZip: false,
    });
    return { blob: mergedBlob, filename: mergedFilename };
  }

  const { concurrency } = getStoredPerformanceSettings();
  const convertedItems = await mapWithConcurrency(inputFiles, concurrency, async (file, idx) => {
    const res = await convertSingleFile(file, normalizedTarget, {
      quality,
      maxWidth,
      maxHeight,
      stripMetadata,
    });
    return {
      blob: res.blob,
      outputExt: res.outputExt,
      originalName: file.name,
      index: idx + 1,
    };
  });

  const shouldZip = Boolean(asZip) || convertedItems.length > 1;

  if (shouldZip) {
    const zip = new JSZip();
    const usedNames = new Set();

    for (const item of convertedItems) {
      const desiredName = buildOutputFilename(
        item.originalName,
        item.outputExt,
        renamePattern,
        item.index,
      );
      const uniqueName = dedupeFilename(desiredName, usedNames);
      zip.file(uniqueName, item.blob);
    }

    const zipBlob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    recordHistoryEntry({
      fileCount: inputFiles.length,
      sourceFormats: sourceExts,
      targetFormat: normalizedTarget,
      originalSize: totalOriginalBytes,
      outputSize: zipBlob.size,
      asZip: true,
    });

    return { blob: zipBlob, filename: 'sift-converted.zip' };
  }

  const single = convertedItems[0];
  const finalName = buildOutputFilename(
    single.originalName,
    single.outputExt,
    renamePattern,
    1,
  );

  recordHistoryEntry({
    fileCount: 1,
    sourceFormats: sourceExts,
    targetFormat: normalizedTarget === 'same' ? single.outputExt : normalizedTarget,
    originalSize: totalOriginalBytes,
    outputSize: single.blob.size,
    asZip: false,
  });

  return { blob: single.blob, filename: finalName };
}

export const standaloneApi = {
  async getHealth() {
    return { status: 'ok', app: 'Sift', mode: 'web-standalone' };
  },

  async getSystemInfo() {
    const perf = getStoredPerformanceSettings();
    return {
      app: 'Sift',
      version: '3.0.0',
      mode: 'web-standalone',
      cpuCount: perf.cpuCount,
      performanceProfile: perf.performanceProfile,
    };
  },

  async shutdownPortableServer() {
    const err = new Error("L'arrêt serveur n'est pas applicable en mode Web autonome.");
    err.status = 403;
    throw err;
  },

  async getEngines() {
    return [
      {
        id: 'ffmpeg',
        name: 'FFmpeg',
        installed: false,
        source: 'none',
        version: null,
        sizeBytes: null,
        status: 'idle',
        progress: 0,
        error: null,
        canUninstall: false,
        browserUnsupported: true,
        unlockedFormats: ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg', 'flac', 'm4a'],
      },
    ];
  },

  async installEngine() {
    const err = new Error(
      'FFmpeg fonctionne uniquement en local sur Windows avec Sift Portable (Clé USB) ou Sift Desktop ++.',
    );
    err.status = 400;
    throw err;
  },

  async uninstallEngine() {
    const err = new Error('Aucun moteur portable installé en mode Web autonome.');
    err.status = 400;
    throw err;
  },

  async getFormats() {
    return STANDALONE_FORMATS;
  },

  convertFiles: convertFilesInBrowser,

  async previewCompress({
    file,
    quality = 80,
    targetFormat = 'same',
    maxWidth = null,
    maxHeight = null,
    stripMetadata = true,
  }) {
    return previewImageCompressionInBrowser({
      file,
      quality,
      targetFormat,
      maxWidth,
      maxHeight,
      stripMetadata,
    });
  },

  // Presets CRUD (localStorage)
  async getPresets() {
    return listPresets();
  },
  async createPreset(payload) {
    return createPreset(payload);
  },
  async updatePreset(id, payload) {
    return updatePreset(id, payload);
  },
  async deletePreset(id) {
    return deletePreset(id);
  },

  // Contacts CRUD (localStorage)
  async getContacts(status) {
    return listContacts(status);
  },
  async createContact(payload) {
    return createContact(payload);
  },
  async updateContact(id, payload) {
    return updateContact(id, payload);
  },
  async deleteContact(id) {
    return deleteContact(id);
  },

  // History & Stats (localStorage)
  async getHistory(limit = 50) {
    return listHistory(limit);
  },
  async getHistoryStats() {
    return getHistoryStats();
  },
  async deleteHistoryEntry(id) {
    return deleteHistoryEntry(id);
  },
  async clearHistory() {
    return clearHistory();
  },

  // Performance Settings (localStorage)
  async getSystemSettings() {
    return getStoredPerformanceSettings();
  },
  async updateSystemSettings(payload) {
    return savePerformanceSettings(payload?.performanceProfile);
  },

  // Chained Pipelines / Workflows (localStorage + browser execution)
  async getWorkflows() {
    return listWorkflows();
  },
  async createWorkflow(payload) {
    return createWorkflow(payload);
  },
  async updateWorkflow(id, payload) {
    return updateWorkflow(id, payload);
  },
  async deleteWorkflow(id) {
    return deleteWorkflow(id);
  },
  async runWorkflow(id, files) {
    const workflow = getWorkflowById(id);
    if (!workflow) {
      const err = new Error('Pipeline introuvable.');
      err.status = 404;
      throw err;
    }

    return convertFilesInBrowser({
      files,
      targetFormat: workflow.target_format,
      quality: workflow.quality,
      asZip: Boolean(workflow.as_zip),
      mergePdf: Boolean(workflow.merge_pdf),
      maxWidth: workflow.max_width,
      maxHeight: workflow.max_height,
      stripMetadata: Boolean(workflow.strip_metadata),
      renamePattern: workflow.rename_pattern || '',
    });
  },

  // Watch Folders (Desktop/USB uniquement — no-op propre sans erreur réseau)
  async getWatchFolders() {
    return [];
  },
  async createWatchFolder() {
    throw new Error('Les dossiers surveillés nécessitent Sift Desktop ++ ou Sift Portable.');
  },
  async updateWatchFolder() {
    throw new Error('Les dossiers surveillés nécessitent Sift Desktop ++ ou Sift Portable.');
  },
  async toggleWatchFolder() {
    throw new Error('Les dossiers surveillés nécessitent Sift Desktop ++ ou Sift Portable.');
  },
  async deleteWatchFolder() {
    throw new Error('Les dossiers surveillés nécessitent Sift Desktop ++ ou Sift Portable.');
  },
  async getWatchLogs() {
    return [];
  },
  async clearWatchLogs() {
    return { cleared: true };
  },
};
