import { Router } from 'express';

/**
 * Routes système : informations d'exécution (/api/system/info)
 * et arrêt sécurisé réservé au mode portable USB (/api/system/shutdown).
 */
export function createSystemRouter({ getRuntimeInfo, onShutdown } = {}) {
  const router = Router();

  router.get('/info', (_req, res) => {
    const info = typeof getRuntimeInfo === 'function' ? getRuntimeInfo() : {};
    res.json({
      app: 'Sift',
      version: info.version || '2.0.0',
      mode: info.mode || 'standard',
      port: info.port ?? 3001,
      dataDir: info.dataDir || '',
      tempDir: info.tempDir || '',
      enginesDir: info.enginesDir || '',
    });
  });

  router.post('/shutdown', (_req, res) => {
    const info = typeof getRuntimeInfo === 'function' ? getRuntimeInfo() : {};
    if (info.mode !== 'portable') {
      return res.status(403).json({
        error: "L'arrêt du serveur via API est réservé au mode portable USB.",
      });
    }

    res.on('finish', () => {
      if (typeof onShutdown === 'function') {
        setTimeout(() => onShutdown('api_shutdown'), 80);
      }
    });

    return res.json({ status: 'shutting_down' });
  });

  return router;
}
