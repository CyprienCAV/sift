import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Racine du dossier /backend (indépendant du répertoire d'exécution et compatible Windows)
export const BACKEND_ROOT = path.resolve(__dirname, '..', '..');
export const PROJECT_ROOT = path.resolve(BACKEND_ROOT, '..');
export const APP_VERSION = '2.0.0';

// Charge backend/.env s'il existe
dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });

function hasIndexHtml(dirPath) {
  return Boolean(dirPath && fs.existsSync(path.join(dirPath, 'index.html')));
}

/**
 * Résout dynamiquement la configuration runtime (mode standard vs mode portable USB).
 * Peut être appelée dans les tests avec des variables d'environnement personnalisées.
 */
export function resolveRuntimeConfig(env = process.env) {
  const portableRoot = env.SIFT_PORTABLE_ROOT
    ? path.resolve(env.SIFT_PORTABLE_ROOT)
    : PROJECT_ROOT;

  const hasPortableFlag =
    fs.existsSync(path.join(portableRoot, 'portable.flag')) ||
    fs.existsSync(path.join(BACKEND_ROOT, 'portable.flag'));

  const isPortable = env.SIFT_PORTABLE === '1' || hasPortableFlag;
  const port = Number.parseInt(env.PORT || '3001', 10) || 3001;

  let enginesDir;
  if (env.SIFT_ENGINES_DIR) {
    enginesDir = path.isAbsolute(env.SIFT_ENGINES_DIR)
      ? env.SIFT_ENGINES_DIR
      : path.resolve(isPortable ? portableRoot : BACKEND_ROOT, env.SIFT_ENGINES_DIR);
  } else {
    enginesDir = isPortable
      ? path.join(portableRoot, 'engines')
      : path.join(BACKEND_ROOT, 'engines');
  }

  let databasePath;
  let dataDir;
  let uploadsDir;
  let tmpDir;
  let portableTempRoot = null;

  if (isPortable) {
    dataDir = path.join(portableRoot, 'data');
    const rawDbUrl = env.DATABASE_URL;
    databasePath = rawDbUrl
      ? path.isAbsolute(rawDbUrl)
        ? rawDbUrl
        : path.resolve(portableRoot, rawDbUrl)
      : path.join(dataDir, 'app.db');
    dataDir = path.dirname(databasePath);

    // Déporte les fichiers temporaires sur le PC hôte pour préserver la mémoire flash de la clé USB
    portableTempRoot = env.SIFT_TEMP_ROOT
      ? path.resolve(env.SIFT_TEMP_ROOT)
      : path.join(os.tmpdir(), 'sift-work');
    uploadsDir = path.join(portableTempRoot, 'uploads');
    tmpDir = path.join(portableTempRoot, 'tmp');
  } else {
    const rawDbUrl = env.DATABASE_URL || './data/app.db';
    databasePath = path.isAbsolute(rawDbUrl)
      ? rawDbUrl
      : path.resolve(BACKEND_ROOT, rawDbUrl);
    dataDir = path.dirname(databasePath);
    uploadsDir = path.join(BACKEND_ROOT, 'uploads');
    tmpDir = path.join(BACKEND_ROOT, 'tmp');
  }

  // Résolution du dossier frontend-dist (uniquement servi s'il existe avec index.html)
  let frontendDistDir = null;
  if (env.SIFT_FRONTEND_DIST) {
    const explicitDist = path.isAbsolute(env.SIFT_FRONTEND_DIST)
      ? env.SIFT_FRONTEND_DIST
      : path.resolve(portableRoot, env.SIFT_FRONTEND_DIST);
    if (hasIndexHtml(explicitDist)) {
      frontendDistDir = explicitDist;
    }
  } else if (isPortable) {
    const rootCandidate = path.join(portableRoot, 'frontend-dist');
    const backendCandidate = path.join(BACKEND_ROOT, 'frontend-dist');
    if (hasIndexHtml(rootCandidate)) {
      frontendDistDir = rootCandidate;
    } else if (hasIndexHtml(backendCandidate)) {
      frontendDistDir = backendCandidate;
    }
  }

  return {
    appVersion: APP_VERSION,
    backendRoot: BACKEND_ROOT,
    portableRoot,
    isPortable,
    mode: isPortable ? 'portable' : 'standard',
    port,
    databasePath,
    dataDir,
    uploadsDir,
    tmpDir,
    tempDir: portableTempRoot || tmpDir,
    portableTempRoot,
    enginesDir,
    frontendDistDir,
  };
}

const runtimeConfig = resolveRuntimeConfig(process.env);

export const PORTABLE_ROOT = runtimeConfig.portableRoot;
export const IS_PORTABLE = runtimeConfig.isPortable;
export const RUNTIME_MODE = runtimeConfig.mode;
export const DATABASE_PATH = runtimeConfig.databasePath;
export const DATA_DIR = runtimeConfig.dataDir;
export const PORT = runtimeConfig.port;
export const UPLOADS_DIR = runtimeConfig.uploadsDir;
export const TMP_DIR = runtimeConfig.tmpDir;
export const TEMP_DIR = runtimeConfig.tempDir;
export const PORTABLE_TEMP_ROOT = runtimeConfig.portableTempRoot;
export const ENGINES_DIR = runtimeConfig.enginesDir;
export const FRONTEND_DIST_DIR = runtimeConfig.frontendDistDir;

/**
 * Retourne le dossier /engines actif en tenant compte d'une surcharge dynamique SIFT_ENGINES_DIR.
 */
export function getEnginesDir() {
  if (process.env.SIFT_ENGINES_DIR) {
    return path.isAbsolute(process.env.SIFT_ENGINES_DIR)
      ? process.env.SIFT_ENGINES_DIR
      : path.resolve(IS_PORTABLE ? PORTABLE_ROOT : BACKEND_ROOT, process.env.SIFT_ENGINES_DIR);
  }
  return ENGINES_DIR;
}
