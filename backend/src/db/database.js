import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATABASE_PATH } from '../config/env.js';

let dbInstance = null;

const DEFAULT_PRESETS = [
  {
    name: 'Web Léger (JPG 75%)',
    target_format: 'jpg',
    quality: 75,
    as_zip: 0,
    description: 'Optimise et compresse vos images en JPG (qualité 75%) pour le web.',
  },
  {
    name: 'Archive Document (PDF)',
    target_format: 'pdf',
    quality: 90,
    as_zip: 1,
    description: 'Convertit vos fichiers en PDF haute qualité et les regroupe dans une archive ZIP.',
  },
];

const DEFAULT_WORKFLOWS = [
  {
    name: 'Pack Web Ultra-Léger',
    description:
      'Redimensionne vos images (max 1920px), supprime les métadonnées EXIF, renomme par lot et exporte en WebP compressé dans une archive ZIP.',
    target_format: 'webp',
    quality: 80,
    max_width: 1920,
    max_height: null,
    strip_metadata: 1,
    rename_pattern: '{date}_{name}_{index}',
    merge_pdf: 0,
    as_zip: 1,
  },
  {
    name: 'Dossier Admin PDF',
    description:
      'Fusionne vos images et documents PDF en un seul fichier PDF propre sans métadonnées, daté automatiquement.',
    target_format: 'pdf',
    quality: 85,
    max_width: null,
    max_height: null,
    strip_metadata: 1,
    rename_pattern: 'dossier_{date}',
    merge_pdf: 1,
    as_zip: 0,
  },
];

/**
 * Initialise la base SQLite native (node:sqlite), crée les dossiers,
 * les tables (contacts, presets, history, app_settings, workflows, watch_folders, watch_logs)
 * et insère les données par défaut si nécessaire.
 */
export function initDatabase(dbPath = DATABASE_PATH) {
  if (dbInstance) {
    return dbInstance;
  }

  const dataDir = path.dirname(dbPath);
  fs.mkdirSync(dataDir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'nouveau' CHECK (status IN ('nouveau', 'en_cours', 'traite')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS presets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      target_format TEXT NOT NULL,
      quality INTEGER NOT NULL DEFAULT 80 CHECK (quality >= 10 AND quality <= 100),
      as_zip INTEGER NOT NULL DEFAULT 0 CHECK (as_zip IN (0, 1)),
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_count INTEGER NOT NULL CHECK (file_count >= 1),
      source_formats TEXT NOT NULL,
      target_format TEXT NOT NULL,
      original_size INTEGER NOT NULL DEFAULT 0,
      output_size INTEGER NOT NULL DEFAULT 0,
      saved_bytes INTEGER NOT NULL DEFAULT 0,
      as_zip INTEGER NOT NULL DEFAULT 0 CHECK (as_zip IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workflows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      target_format TEXT NOT NULL,
      quality INTEGER NOT NULL DEFAULT 80 CHECK (quality >= 10 AND quality <= 100),
      max_width INTEGER DEFAULT NULL,
      max_height INTEGER DEFAULT NULL,
      strip_metadata INTEGER NOT NULL DEFAULT 1 CHECK (strip_metadata IN (0, 1)),
      rename_pattern TEXT NOT NULL DEFAULT '',
      merge_pdf INTEGER NOT NULL DEFAULT 0 CHECK (merge_pdf IN (0, 1)),
      as_zip INTEGER NOT NULL DEFAULT 0 CHECK (as_zip IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS watch_folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      source_dir TEXT NOT NULL,
      output_dir TEXT NOT NULL,
      workflow_id INTEGER DEFAULT NULL REFERENCES workflows(id) ON DELETE SET NULL,
      target_format TEXT NOT NULL DEFAULT 'same',
      quality INTEGER NOT NULL DEFAULT 80 CHECK (quality >= 10 AND quality <= 100),
      strip_metadata INTEGER NOT NULL DEFAULT 1 CHECK (strip_metadata IN (0, 1)),
      rename_pattern TEXT NOT NULL DEFAULT '',
      delete_source INTEGER NOT NULL DEFAULT 0 CHECK (delete_source IN (0, 1)),
      enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
      processed_count INTEGER NOT NULL DEFAULT 0,
      last_run_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS watch_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      watch_folder_id INTEGER DEFAULT NULL REFERENCES watch_folders(id) ON DELETE SET NULL,
      folder_name TEXT NOT NULL,
      source_file TEXT NOT NULL,
      output_file TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('success', 'error')),
      message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedDefaultSettings(db);
  seedDefaultPresets(db);
  seedDefaultWorkflows(db);

  dbInstance = db;
  return dbInstance;
}

function seedDefaultSettings(db) {
  db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value, updated_at)
     VALUES ('performance_profile', 'normal', datetime('now'))`,
  ).run();
}

function seedDefaultPresets(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM presets').get();
  const count = Number(row?.count ?? 0);

  if (count === 0) {
    const insertStmt = db.prepare(`
      INSERT INTO presets (name, target_format, quality, as_zip, description)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const preset of DEFAULT_PRESETS) {
      insertStmt.run(
        preset.name,
        preset.target_format,
        preset.quality,
        preset.as_zip,
        preset.description,
      );
    }
  }
}

function seedDefaultWorkflows(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM workflows').get();
  const count = Number(row?.count ?? 0);

  if (count === 0) {
    const insertStmt = db.prepare(`
      INSERT INTO workflows (
        name, description, target_format, quality, max_width, max_height,
        strip_metadata, rename_pattern, merge_pdf, as_zip
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const wf of DEFAULT_WORKFLOWS) {
      insertStmt.run(
        wf.name,
        wf.description,
        wf.target_format,
        wf.quality,
        wf.max_width,
        wf.max_height,
        wf.strip_metadata,
        wf.rename_pattern,
        wf.merge_pdf,
        wf.as_zip,
      );
    }
  }
}

export function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

export function isDatabaseInitialized() {
  return Boolean(dbInstance);
}

export function getSetting(key, fallback = null) {
  const db = getDb();
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  const db = getDb();
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET
       value = excluded.value,
       updated_at = datetime('now')`,
  ).run(key, String(value));
  return String(value);
}

export function recordConversionHistory({
  fileCount,
  sourceFormats,
  targetFormat,
  originalSize,
  outputSize,
  asZip,
}) {
  const db = getDb();
  const safeOriginal = Math.max(0, Math.round(Number(originalSize) || 0));
  const safeOutput = Math.max(0, Math.round(Number(outputSize) || 0));
  const savedBytes = safeOriginal - safeOutput;

  const result = db
    .prepare(
      `INSERT INTO history (
        file_count, source_formats, target_format,
        original_size, output_size, saved_bytes, as_zip
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      Math.max(1, Number(fileCount) || 1),
      String(sourceFormats || ''),
      String(targetFormat || ''),
      safeOriginal,
      safeOutput,
      savedBytes,
      asZip ? 1 : 0,
    );

  return Number(result.lastInsertRowid);
}

export function recordWatchLog({
  watchFolderId = null,
  folderName,
  sourceFile,
  outputFile = '',
  status,
  message = '',
}) {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO watch_logs (
        watch_folder_id, folder_name, source_file, output_file, status, message
      ) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      watchFolderId ?? null,
      String(folderName || ''),
      String(sourceFile || ''),
      String(outputFile || ''),
      status === 'error' ? 'error' : 'success',
      String(message || ''),
    );

  return Number(result.lastInsertRowid);
}

export function closeDatabase() {
  if (dbInstance) {
    try {
      dbInstance.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // Ignore checkpoint errors (e.g., read-only or in-memory databases)
    }
    dbInstance.close();
    dbInstance = null;
  }
}

/**
 * Convertit une ligne SQLite (prototype null dans node:sqlite) en objet JS standard.
 */
export function toPlainRow(row) {
  return row ? { ...row } : null;
}

export function toPlainRows(rows) {
  return Array.isArray(rows) ? rows.map((row) => ({ ...row })) : [];
}
