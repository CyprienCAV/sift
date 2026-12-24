import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import {
  APP_VERSION,
  DATA_DIR,
  FRONTEND_DIST_DIR,
  IS_PORTABLE,
  PORT,
  RUNTIME_MODE,
  TEMP_DIR,
  getEnginesDir,
} from './config/env.js';
import contactsRoutes from './routes/contacts.routes.js';
import convertRoutes from './routes/convert.routes.js';
import enginesRoutes from './routes/engines.routes.js';
import healthRoutes from './routes/health.routes.js';
import historyRoutes from './routes/history.routes.js';
import presetsRoutes from './routes/presets.routes.js';
import { createSystemRouter } from './routes/system.routes.js';
import watchFoldersRoutes from './routes/watchFolders.routes.js';
import workflowsRoutes from './routes/workflows.routes.js';

export function isAllowedDesktopOrigin(origin) {
  if (!origin) return true;
  return (
    origin === 'http://tauri.localhost' ||
    origin === 'https://tauri.localhost' ||
    origin === 'tauri://localhost' ||
    /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)
  );
}

export function createApp(options = {}) {
  const app = express();

  const isPortable = options.isPortable ?? IS_PORTABLE;
  const runtimeMode = options.mode || (isPortable ? 'portable' : RUNTIME_MODE);
  const frontendDistDir =
    options.frontendDistDir !== undefined ? options.frontendDistDir : FRONTEND_DIST_DIR;

  const getRuntimeInfo =
    options.getRuntimeInfo ||
    (() => ({
      version: APP_VERSION,
      mode: runtimeMode,
      port: typeof options.getPort === 'function' ? options.getPort() : PORT,
      dataDir: options.dataDir || DATA_DIR,
      dataDirLabel: runtimeMode === 'desktop' ? 'AppData/Sift/data' : './data',
      tempDir: options.tempDir || TEMP_DIR,
      tempDirMode: runtimeMode === 'portable' || runtimeMode === 'desktop' ? 'host_temp' : 'local',
      enginesDir: options.enginesDir || getEnginesDir(),
    }));

  const corsOriginOption =
    runtimeMode === 'desktop'
      ? (origin, callback) => callback(null, isAllowedDesktopOrigin(origin))
      : true;

  app.use(
    cors({
      origin: corsOriginOption,
      exposedHeaders: ['Content-Disposition'],
    }),
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', healthRoutes);
  app.use('/api/contacts', contactsRoutes);
  app.use('/api/presets', presetsRoutes);
  app.use('/api/workflows', workflowsRoutes);
  app.use('/api/watch-folders', watchFoldersRoutes);
  app.use('/api/history', historyRoutes);
  app.use('/api/engines', enginesRoutes);
  app.use(
    '/api/system',
    createSystemRouter({
      getRuntimeInfo,
      onShutdown: options.onShutdown,
    }),
  );
  app.use('/api', convertRoutes);

  // Garantit une réponse JSON 404 pour toute route /api/* inconnue (même si le frontend statique est servi)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  // Mode tout-en-un (Portable USB) : sert directement le build React + fallback SPA
  if (frontendDistDir && fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
    app.use(express.static(frontendDistDir));
    app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(frontendDistDir, 'index.html'));
    });
  }

  // Route 404 par défaut (hors frontend statique)
  app.use((_req, res) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  // Gestionnaire d'erreurs centralisé
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      const messages = {
        LIMIT_FILE_SIZE: 'Un fichier dépasse la taille maximale autorisée (50 Mo).',
        LIMIT_FILE_COUNT: 'Trop de fichiers envoyés en une seule requête (maximum 50).',
        LIMIT_UNEXPECTED_FILE: 'Champ de fichier inattendu.',
      };
      return res.status(400).json({
        error: messages[err.code] || `Erreur d'upload : ${err.message}`,
      });
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Corps JSON malformé.' });
    }

    const status = Number.isInteger(err?.status) ? err.status : 500;
    if (status >= 500) {
      console.error('[Sift Backend Error]', err);
    }

    const payload = {
      error: status >= 500 ? 'Erreur interne du serveur.' : err.message,
    };
    if (status < 500 && err?.code) {
      payload.code = err.code;
    }
    if (status < 500 && err?.engine) {
      payload.engine = err.engine;
    }

    return res.status(status).json(payload);
  });

  return app;
}
