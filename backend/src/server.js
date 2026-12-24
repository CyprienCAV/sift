import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_VERSION,
  DATA_DIR,
  DATABASE_PATH,
  ENGINES_DIR,
  FRONTEND_DIST_DIR,
  IS_DESKTOP,
  IS_PORTABLE,
  PORT,
  PORTABLE_TEMP_ROOT,
  RUNTIME_MODE,
  TEMP_DIR,
  TMP_DIR,
  UPLOADS_DIR,
} from './config/env.js';
import { closeDatabase, initDatabase } from './db/database.js';
import { startActiveWatchers, stopAllWatchers } from './services/watchFolders.service.js';
import { createApp } from './app.js';

const PORTABLE_MAX_PORT = 3020;

function findWindowsAppBrowser() {
  if (process.platform !== 'win32') return null;
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const localAppData = process.env.LOCALAPPDATA || '';

  const candidates = [
    path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  if (localAppData) {
    candidates.push(
      path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    );
  }

  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

function openInDefaultBrowser(url, { preferAppWindow = false } = {}) {
  let command;
  let args;

  if (process.platform === 'win32') {
    const appBrowser = preferAppWindow ? findWindowsAppBrowser() : null;
    if (appBrowser) {
      command = appBrowser;
      args = [`--app=${url}`, '--window-size=1280,780', '--no-first-run'];
    } else {
      command = 'cmd.exe';
      args = ['/c', 'start', '', url];
    }
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  try {
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.on('error', () => {
      if (preferAppWindow && process.platform === 'win32' && command !== 'cmd.exe') {
        openInDefaultBrowser(url, { preferAppWindow: false });
      }
    });
    child.unref();
  } catch {
    if (preferAppWindow && process.platform === 'win32' && command !== 'cmd.exe') {
      openInDefaultBrowser(url, { preferAppWindow: false });
    }
  }
}

function listenOnPort(app, port, host) {
  return new Promise((resolve, reject) => {
    const server = host ? app.listen(port, host) : app.listen(port);
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server);
    };
    server.once('error', onError);
    server.once('listening', onListening);
  });
}

async function startServerWithFallback(app, startPort) {
  const useLocalFallback = IS_PORTABLE || IS_DESKTOP;
  const host = useLocalFallback ? '127.0.0.1' : undefined;
  const maxPort = useLocalFallback ? Math.max(startPort, PORTABLE_MAX_PORT) : startPort;

  for (let candidate = startPort; candidate <= maxPort; candidate += 1) {
    try {
      const server = await listenOnPort(app, candidate, host);
      return { server, port: candidate };
    } catch (err) {
      if (err?.code === 'EADDRINUSE' && useLocalFallback && candidate < maxPort) {
        console.warn(`Port ${candidate} déjà occupé, tentative sur le port ${candidate + 1}...`);
        continue;
      }
      throw err;
    }
  }

  throw new Error(`Aucun port disponible entre ${startPort} et ${maxPort}.`);
}

function cleanupPortableTemp() {
  if (!IS_PORTABLE || !PORTABLE_TEMP_ROOT) return;
  try {
    fs.rmSync(PORTABLE_TEMP_ROOT, { recursive: true, force: true });
  } catch {
    // Non bloquant lors de l'arrêt
  }
}

// Crée automatiquement les dossiers de travail nécessaires
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });
if (IS_PORTABLE || IS_DESKTOP) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(ENGINES_DIR, { recursive: true });
}

// Initialise SQLite (crée data/, les tables, paramètres et modèles par défaut)
initDatabase(DATABASE_PATH);

// Démarre automatiquement les Watch Folders actifs (sauf si SIFT_DISABLE_WATCHERS=1)
const startedWatchers = startActiveWatchers();

let activePort = PORT;
let activeServer = null;
let isShuttingDown = false;
let hasFinalized = false;

function shutdown(reason) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\nArrêt propre de Sift (${reason})...`);

  stopAllWatchers();

  const finalize = () => {
    if (hasFinalized) return;
    hasFinalized = true;
    closeDatabase();
    cleanupPortableTemp();
    process.exit(0);
  };

  if (activeServer) {
    activeServer.close(finalize);
    activeServer.closeAllConnections?.();
    // Sécurité : garantit la sortie même si une connexion reste ouverte
    setTimeout(finalize, 2000).unref();
  } else {
    finalize();
  }
}

const app = createApp({
  isPortable: IS_PORTABLE,
  mode: RUNTIME_MODE,
  frontendDistDir: FRONTEND_DIST_DIR,
  getRuntimeInfo: () => ({
    version: APP_VERSION,
    mode: RUNTIME_MODE,
    port: activePort,
    dataDir: DATA_DIR,
    tempDir: TEMP_DIR,
    enginesDir: ENGINES_DIR,
  }),
  onShutdown: shutdown,
});

const { server, port } = await startServerWithFallback(app, PORT);
activeServer = server;
activePort = port;

const displayUrl =
  IS_PORTABLE || IS_DESKTOP
    ? `http://127.0.0.1:${activePort}`
    : `http://localhost:${activePort}`;

const modeLabel = IS_PORTABLE
  ? 'Portable (USB)'
  : IS_DESKTOP
    ? 'Desktop ++'
    : 'backend';

console.log(`Sift ${modeLabel} v${APP_VERSION} démarré sur ${displayUrl}`);
console.log(`Base de données SQLite : ${DATABASE_PATH}`);
if (startedWatchers > 0) {
  console.log(`Dossiers surveillés actifs : ${startedWatchers}`);
}
if (IS_PORTABLE || IS_DESKTOP) {
  console.log(`Dossier temporaire hôte : ${TEMP_DIR}`);
  console.log(`Dossier moteurs : ${ENGINES_DIR}`);
  if (FRONTEND_DIST_DIR) {
    console.log(`Interface web servie depuis : ${FRONTEND_DIST_DIR}`);
  }
}

if (process.argv.includes('--open')) {
  const preferAppWindow =
    IS_PORTABLE || process.argv.includes('--app-window') || process.env.SIFT_APP_WINDOW === '1';
  openInDefaultBrowser(displayUrl, { preferAppWindow });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
