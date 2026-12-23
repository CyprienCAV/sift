import { Router } from 'express';
import { APP_VERSION } from '../config/env.js';
import {
  getCurrentPerformanceConfig,
  updatePerformanceProfile,
} from '../services/performance.service.js';

/**
 * Routes système : informations d'exécution (/api/system/info),
 * profils de performance (/api/system/settings)
 * et arrêt sécurisé réservé au mode portable USB (/api/system/shutdown).
 */
export function createSystemRouter({ getRuntimeInfo, onShutdown } = {}) {
  const router = Router();

  router.get('/info', (_req, res) => {
    const info = typeof getRuntimeInfo === 'function' ? getRuntimeInfo() : {};
    const perf = getCurrentPerformanceConfig();
    res.json({
      app: 'Sift',
      version: info.version || APP_VERSION,
      mode: info.mode || 'standard',
      port: info.port ?? 3001,
      dataDir: info.dataDir || '',
      tempDir: info.tempDir || '',
      enginesDir: info.enginesDir || '',
      performanceProfile: perf.performanceProfile,
      cpuCount: perf.cpuCount,
    });
  });

  router.get('/settings', (_req, res, next) => {
    try {
      res.json(getCurrentPerformanceConfig());
    } catch (err) {
      next(err);
    }
  });

  router.put('/settings', (req, res, next) => {
    try {
      const { performanceProfile } = req.body ?? {};
      const updated = updatePerformanceProfile(performanceProfile);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/shutdown', (_req, res) => {
    const info = typeof getRuntimeInfo === 'function' ? getRuntimeInfo() : {};
    if (info.mode !== 'portable' && info.mode !== 'desktop') {
      return res.status(403).json({
        error: "L'arrêt du serveur via API est réservé aux modes portable USB et Desktop.",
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
