import { spawn } from 'node:child_process';
import fs from 'node:fs';
import {
  APP_VERSION,
  DATA_DIR,
  DATABASE_PATH,
  ENGINES_DIR,
  FRONTEND_DIST_DIR,
  IS_PORTABLE,
  PORT,
  PORTABLE_TEMP_ROOT,
  TEMP_DIR,
  TMP_DIR,
  UPLOADS_DIR,
} from './config/env.js';
import { closeDatabase, initDatabase } from './db/database.js';
import { createApp } from './app.js';

const PORTABLE_MAX_PORT = 3020;

function openInDefaultBrowser(url) {
  let command;
  let args;

  if (process.platform === 'win32') {
    command = 'cmd.exe';
    args = ['/c', 'start', '', url];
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
      // Ignore si l'environnement est headless (ex: CI / serveur sans navigateur)
    });
    child.unref();
  } catch {
    // Non bloquant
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
  const host = IS_PORTABLE ? '127.0.0.1' : undefined;
  const maxPort = IS_PORTABLE ? Math.max(startPort, PORTABLE_MAX_PORT) : startPort;

  for (let candidate = startPort; candidate <= maxPort; candidate += 1) {
    try {
      const server = await listenOnPort(app, candidate, host);
      return { server, port: candidate };
    } catch (err) {
      if (err?.code === 'EADDRINUSE' && IS_PORTABLE && candidate < maxPort) {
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
if (IS_PORTABLE) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(ENGINES_DIR, { recursive: true });
}

// Initialise SQLite (crée data/, les tables et les presets par défaut)
initDatabase(DATABASE_PATH);

let activePort = PORT;
let activeServer = null;
let isShuttingDown = false;

function shutdown(reason) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\nArrêt propre de Sift (${reason})...`);

  const finalize = () => {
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
  frontendDistDir: FRONTEND_DIST_DIR,
  getRuntimeInfo: () => ({
    version: APP_VERSION,
    mode: IS_PORTABLE ? 'portable' : 'standard',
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

const displayUrl = IS_PORTABLE
  ? `http://127.0.0.1:${activePort}`
  : `http://localhost:${activePort}`;

console.log(
  `Sift ${IS_PORTABLE ? 'Portable (USB)' : 'backend'} démarré sur ${displayUrl}`,
);
console.log(`Base de données SQLite : ${DATABASE_PATH}`);
if (IS_PORTABLE) {
  console.log(`Dossier temporaire hôte : ${PORTABLE_TEMP_ROOT}`);
  console.log(`Dossier moteurs : ${ENGINES_DIR}`);
  if (FRONTEND_DIST_DIR) {
    console.log(`Interface web servie depuis : ${FRONTEND_DIST_DIR}`);
  }
}

if (process.argv.includes('--open')) {
  openInDefaultBrowser(displayUrl);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
