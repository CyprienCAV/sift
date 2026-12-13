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

/**
 * Initialise la base SQLite native (node:sqlite), crée les dossiers,
 * les tables (contacts, presets, history) et insère les presets par défaut si nécessaire.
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
  `);

  seedDefaultPresets(db);

  dbInstance = db;
  return dbInstance;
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

export function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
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

export function closeDatabase() {
  if (dbInstance) {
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
