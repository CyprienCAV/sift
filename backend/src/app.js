import cors from 'cors';
import express from 'express';
import multer from 'multer';
import contactsRoutes from './routes/contacts.routes.js';
import convertRoutes from './routes/convert.routes.js';
import healthRoutes from './routes/health.routes.js';
import historyRoutes from './routes/history.routes.js';
import presetsRoutes from './routes/presets.routes.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: true,
      exposedHeaders: ['Content-Disposition'],
    }),
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api', healthRoutes);
  app.use('/api/contacts', contactsRoutes);
  app.use('/api/presets', presetsRoutes);
  app.use('/api/history', historyRoutes);
  app.use('/api', convertRoutes);

  // Route 404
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

    return res.status(status).json({
      error: status >= 500 ? 'Erreur interne du serveur.' : err.message,
    });
  });

  return app;
}
