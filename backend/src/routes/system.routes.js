import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { APP_VERSION, getEnginesDir } from '../config/env.js';
import { resolveFfmpegBinary } from '../services/engines.service.js';
import {
  getCurrentPerformanceConfig,
  updatePerformanceProfile,
} from '../services/performance.service.js';

async function resolveDiskSpace(targetDir) {
  let candidate = targetDir ? path.resolve(targetDir) : process.cwd();
  for (let depth = 0; depth < 6; depth += 1) {
    if (fs.existsSync(candidate)) {
      break;
    }
    const parent = path.dirname(candidate);
    if (parent === candidate) break;
    candidate = parent;
  }

  try {
    const stats = await fsp.statfs(candidate);
    const bsize = Number(stats?.bsize);
    const bavail = Number(stats?.bavail);
    const blocks = Number(stats?.blocks);
    if (!Number.isFinite(bsize) || bsize <= 0) {
      return { freeDiskBytes: null, totalDiskBytes: null };
    }
    return {
      freeDiskBytes: Number.isFinite(bavail) && bavail >= 0 ? Math.round(bavail * bsize) : null,
      totalDiskBytes: Number.isFinite(blocks) && blocks >= 0 ? Math.round(blocks * bsize) : null,
    };
  } catch {
    return { freeDiskBytes: null, totalDiskBytes: null };
  }
}

function resolveDataDirLabel(mode, info) {
  if (typeof info.dataDirLabel === 'string' && info.dataDirLabel.trim()) {
    return info.dataDirLabel.trim();
  }
  if (mode === 'portable') return './data';
  if (mode === 'desktop') return 'AppData/Sift/data';
  return './data';
}

function resolveTempDirMode(mode, info) {
  if (typeof info.tempDirMode === 'string' && info.tempDirMode.trim()) {
    return info.tempDirMode.trim();
  }
  if (mode === 'portable' || mode === 'desktop') return 'host_temp';
  return 'local';
}

/**
 * Routes système : informations d'exécution (/api/system/info),
 * profils de performance (/api/system/settings)
 * et arrêt sécurisé réservé au mode portable USB (/api/system/shutdown).
 */
export function createSystemRouter({ getRuntimeInfo, onShutdown } = {}) {
  const router = Router();

  router.get('/info', async (_req, res) => {
    const info = typeof getRuntimeInfo === 'function' ? getRuntimeInfo() : {};
    const perf = getCurrentPerformanceConfig();
    const mode = info.mode || 'standard';
    const dataDir = info.dataDir || '';
    const tempDir = info.tempDir || '';
    const enginesDir = info.enginesDir || getEnginesDir();

    const [{ freeDiskBytes, totalDiskBytes }, ffmpegInfo] = await Promise.all([
      resolveDiskSpace(dataDir || process.cwd()),
      typeof info.ffmpegInstalled === 'boolean'
        ? Promise.resolve({ installed: info.ffmpegInstalled })
        : resolveFfmpegBinary(enginesDir).catch(() => ({ installed: false })),
    ]);

    res.json({
      app: 'Sift',
      version: info.version || APP_VERSION,
      mode,
      port: info.port ?? 3001,
      dataDir,
      dataDirLabel: resolveDataDirLabel(mode, info),
      tempDir,
      tempDirMode: resolveTempDirMode(mode, info),
      enginesDir,
      ffmpegInstalled: Boolean(ffmpegInfo?.installed),
      freeDiskBytes,
      totalDiskBytes,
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
