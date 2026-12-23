import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  getCategoryForInput,
  isConversionSupported,
  normalizeExtension,
} from '../config/formats.js';
import {
  getDb,
  isDatabaseInitialized,
  recordConversionHistory,
  recordWatchLog,
} from '../db/database.js';
import { cleanupPaths, convertUploadedFiles } from './convert.service.js';

const DEFAULT_DEBOUNCE_MS = 700;

const IGNORED_TEMP_EXTENSIONS = new Set([
  'tmp',
  'part',
  'crdownload',
  'download',
  'partial',
  'swp',
  'swo',
  'lock',
  'bak',
]);

// Map<watchFolderId, { watcher: fs.FSWatcher, sourceDir: string, timers: Map<string, NodeJS.Timeout>, processing: Set<string> }>
const activeWatchers = new Map();

function getDebounceMs() {
  const custom = Number.parseInt(process.env.SIFT_WATCH_DEBOUNCE_MS || '', 10);
  if (Number.isInteger(custom) && custom >= 50 && custom <= 10_000) {
    return custom;
  }
  return DEFAULT_DEBOUNCE_MS;
}

export function areWatchersDisabled() {
  return process.env.SIFT_DISABLE_WATCHERS === '1';
}

function normalizePathForCompare(dirPath) {
  const resolved = path.resolve(dirPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Valide source_dir et output_dir :
 * - refuse les chemins vides
 * - interdit source_dir === output_dir (prévention des boucles infinies)
 * - vérifie que les dossiers existent ou peuvent être créés et sont accessibles en lecture/écriture
 */
export function validateWatchFolderPaths(rawSourceDir, rawOutputDir) {
  if (typeof rawSourceDir !== 'string' || rawSourceDir.trim().length === 0) {
    const err = new Error('Le champ "source_dir" est obligatoire.');
    err.status = 400;
    throw err;
  }

  if (typeof rawOutputDir !== 'string' || rawOutputDir.trim().length === 0) {
    const err = new Error('Le champ "output_dir" est obligatoire.');
    err.status = 400;
    throw err;
  }

  const sourceDir = path.resolve(rawSourceDir.trim());
  const outputDir = path.resolve(rawOutputDir.trim());

  if (normalizePathForCompare(sourceDir) === normalizePathForCompare(outputDir)) {
    const err = new Error(
      'Le dossier de destination ne peut pas être identique au dossier source (risque de boucle infinie). Choisissez un sous-dossier dédié ou un autre répertoire.',
    );
    err.status = 400;
    throw err;
  }

  try {
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.accessSync(sourceDir, fs.constants.R_OK | fs.constants.W_OK);
  } catch (accessErr) {
    const err = new Error(
      `Dossier source inaccessible ou impossible à créer ("${sourceDir}") : ${accessErr.message}`,
    );
    err.status = 400;
    throw err;
  }

  try {
    fs.mkdirSync(outputDir, { recursive: true });
    fs.accessSync(outputDir, fs.constants.R_OK | fs.constants.W_OK);
  } catch (accessErr) {
    const err = new Error(
      `Dossier de destination inaccessible ou impossible à créer ("${outputDir}") : ${accessErr.message}`,
    );
    err.status = 400;
    throw err;
  }

  return { sourceDir, outputDir };
}

export function shouldIgnoreWatchFilename(filename) {
  if (typeof filename !== 'string' || filename.trim().length === 0) return true;
  const base = path.basename(filename);
  if (!base || base.startsWith('.') || base.startsWith('~$')) return true;

  const ext = normalizeExtension(path.extname(base));
  if (!ext || IGNORED_TEMP_EXTENSIONS.has(ext)) return true;

  return false;
}

async function resolveUniqueOutputPath(outputDir, desiredFilename) {
  await fsp.mkdir(outputDir, { recursive: true });
  const parsed = path.parse(desiredFilename);
  let candidate = path.join(outputDir, desiredFilename);
  let counter = 2;

  while (fs.existsSync(candidate)) {
    candidate = path.join(outputDir, `${parsed.name}-${counter}${parsed.ext}`);
    counter += 1;
  }

  return candidate;
}

async function processWatchedFile(watchFolderId, fileName) {
  if (!isDatabaseInitialized()) return;

  const entry = activeWatchers.get(watchFolderId);
  if (!entry) return;

  const fullPath = path.join(entry.sourceDir, fileName);
  if (entry.processing.has(fullPath)) return;
  entry.processing.add(fullPath);

  let tempFilesToClean = [];
  let folderName = `Watcher #${watchFolderId}`;

  try {
    const db = getDb();
    const folder = db.prepare('SELECT * FROM watch_folders WHERE id = ?').get(watchFolderId);
    if (!folder || Number(folder.enabled) !== 1) return;
    folderName = folder.name;

    let stats;
    try {
      stats = await fsp.stat(fullPath);
    } catch {
      // Fichier déjà déplacé ou supprimé avant fin du debounce
      return;
    }

    // Ignore les sous-dossiers et les fichiers vides en cours de création
    if (!stats.isFile() || stats.size === 0) return;

    const inputExt = normalizeExtension(path.extname(fileName));
    if (!inputExt || !getCategoryForInput(inputExt)) {
      return;
    }

    let workflow = null;
    if (folder.workflow_id) {
      workflow = db.prepare('SELECT * FROM workflows WHERE id = ?').get(folder.workflow_id);
    }

    const effectiveOptions = workflow
      ? {
          targetFormat: workflow.target_format,
          quality: workflow.quality,
          maxWidth: workflow.max_width,
          maxHeight: workflow.max_height,
          stripMetadata: Boolean(workflow.strip_metadata),
          renamePattern: workflow.rename_pattern || '',
          mergePdf: Boolean(workflow.merge_pdf),
          asZip: Boolean(workflow.as_zip),
        }
      : {
          targetFormat: folder.target_format || 'same',
          quality: folder.quality ?? 80,
          maxWidth: null,
          maxHeight: null,
          stripMetadata: Boolean(folder.strip_metadata),
          renamePattern: folder.rename_pattern || '',
          mergePdf: false,
          asZip: false,
        };

    if (!isConversionSupported(inputExt, effectiveOptions.targetFormat)) {
      return;
    }

    const result = await convertUploadedFiles({
      files: [
        {
          path: fullPath,
          originalname: fileName,
          size: stats.size,
        },
      ],
      ...effectiveOptions,
    });

    if (Array.isArray(result.tempFiles)) {
      tempFilesToClean = [...result.tempFiles];
    }

    const outputPath = await resolveUniqueOutputPath(folder.output_dir, result.filename);
    if (result.type === 'file' && result.filePath) {
      await fsp.copyFile(result.filePath, outputPath);
    } else if (result.buffer) {
      await fsp.writeFile(outputPath, result.buffer);
    } else {
      throw new Error('Résultat de conversion vide.');
    }

    if (result.historyMeta) {
      try {
        recordConversionHistory(result.historyMeta);
      } catch (historyErr) {
        console.error('[Sift Watch History Warning]', historyErr);
      }
    }

    db.prepare(
      `UPDATE watch_folders
       SET processed_count = processed_count + 1,
           last_run_at = datetime('now')
       WHERE id = ?`,
    ).run(watchFolderId);

    const outputFileName = path.basename(outputPath);
    recordWatchLog({
      watchFolderId,
      folderName: folder.name,
      sourceFile: fileName,
      outputFile: outputFileName,
      status: 'success',
      message: `Converti automatiquement vers ${outputFileName}`,
    });

    if (Number(folder.delete_source) === 1) {
      await fsp.rm(fullPath, { force: true }).catch(() => {});
    }
  } catch (err) {
    if (isDatabaseInitialized()) {
      try {
        recordWatchLog({
          watchFolderId,
          folderName,
          sourceFile: fileName,
          outputFile: '',
          status: 'error',
          message: err?.message || 'Erreur lors de la conversion automatique.',
        });
      } catch {
        // Ignore si la base est déjà fermée
      }
    }
  } finally {
    entry.processing.delete(fullPath);
    if (tempFilesToClean.length > 0) {
      await cleanupPaths(tempFilesToClean);
    }
  }
}

export function isWatcherRunning(watchFolderId) {
  return activeWatchers.has(Number(watchFolderId));
}

export function stopWatcher(watchFolderId) {
  const id = Number(watchFolderId);
  const existing = activeWatchers.get(id);
  if (!existing) return false;

  for (const timer of existing.timers.values()) {
    clearTimeout(timer);
  }
  existing.timers.clear();

  try {
    existing.watcher.close();
  } catch {
    // Ignore déjà fermé
  }

  activeWatchers.delete(id);
  return true;
}

export function startWatcher(folderRow) {
  if (!folderRow || Number(folderRow.enabled) !== 1 || areWatchersDisabled()) {
    return false;
  }

  const id = Number(folderRow.id);
  stopWatcher(id);

  const sourceDir = path.resolve(folderRow.source_dir);
  fs.mkdirSync(sourceDir, { recursive: true });
  fs.mkdirSync(path.resolve(folderRow.output_dir), { recursive: true });

  const timers = new Map();
  const processing = new Set();

  const watcher = fs.watch(sourceDir, { persistent: false }, (_eventType, rawFilename) => {
    const fileName = rawFilename ? String(rawFilename) : '';
    if (shouldIgnoreWatchFilename(fileName)) return;

    const safeName = path.basename(fileName);
    const prevTimer = timers.get(safeName);
    if (prevTimer) {
      clearTimeout(prevTimer);
    }

    const nextTimer = setTimeout(() => {
      timers.delete(safeName);
      void processWatchedFile(id, safeName);
    }, getDebounceMs());
    nextTimer.unref?.();

    timers.set(safeName, nextTimer);
  });

  watcher.on('error', (watchErr) => {
    console.error(`[Sift Watch Folder #${id}] Erreur fs.watch :`, watchErr.message);
    stopWatcher(id);
  });

  activeWatchers.set(id, {
    watcher,
    sourceDir,
    timers,
    processing,
  });

  return true;
}

export function syncWatchFolder(watchFolderId) {
  const id = Number(watchFolderId);
  if (!isDatabaseInitialized()) {
    stopWatcher(id);
    return false;
  }

  const db = getDb();
  const folder = db.prepare('SELECT * FROM watch_folders WHERE id = ?').get(id);
  if (!folder || Number(folder.enabled) !== 1) {
    stopWatcher(id);
    return false;
  }

  return startWatcher(folder);
}

export function startActiveWatchers() {
  if (areWatchersDisabled() || !isDatabaseInitialized()) {
    return 0;
  }

  const db = getDb();
  const rows = db.prepare('SELECT * FROM watch_folders WHERE enabled = 1 ORDER BY id ASC').all();
  let started = 0;

  for (const row of rows) {
    try {
      if (startWatcher(row)) {
        started += 1;
      }
    } catch (err) {
      console.error(`[Sift Watch Folder #${row.id}] Impossible de démarrer :`, err.message);
    }
  }

  return started;
}

export function stopAllWatchers() {
  const ids = Array.from(activeWatchers.keys());
  for (const id of ids) {
    stopWatcher(id);
  }
  return ids.length;
}
