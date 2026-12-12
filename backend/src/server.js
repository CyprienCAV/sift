import fs from 'node:fs';
import { DATABASE_PATH, PORT, TMP_DIR, UPLOADS_DIR } from './config/env.js';
import { closeDatabase, initDatabase } from './db/database.js';
import { createApp } from './app.js';

// Crée automatiquement les dossiers de travail nécessaires
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

// Initialise SQLite (crée data/, les tables et les presets par défaut)
initDatabase(DATABASE_PATH);

const app = createApp();

const server = app.listen(PORT, () => {
  console.log(`Sift backend démarré sur http://localhost:${PORT}`);
  console.log(`Base de données SQLite : ${DATABASE_PATH}`);
});

function shutdown(signal) {
  console.log(`\nArrêt du serveur (${signal})...`);
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
