import os from 'node:os';
import { getSetting, isDatabaseInitialized, setSetting } from '../db/database.js';

export const VALID_PERFORMANCE_PROFILES = Object.freeze(['eco', 'normal', 'turbo']);

export function getCpuCount() {
  const detected =
    typeof os.availableParallelism === 'function'
      ? os.availableParallelism()
      : Array.isArray(os.cpus())
        ? os.cpus().length
        : 1;
  return Math.max(1, Number(detected) || 1);
}

/**
 * Calcule les paramètres effectifs (concurrence de lots & threads FFmpeg)
 * selon le profil choisi :
 * - eco    : concurrence 1, 1 thread FFmpeg (silencieux / batterie)
 * - normal : concurrence 2, moitié des cœurs CPU
 * - turbo  : concurrence = nombre de cœurs CPU, threads FFmpeg auto (0)
 */
export function computePerformanceConfig(profile = 'normal', cpuCount = getCpuCount()) {
  const safeCores = Math.max(1, Number(cpuCount) || 1);
  const normalized = VALID_PERFORMANCE_PROFILES.includes(profile) ? profile : 'normal';

  if (normalized === 'eco') {
    return {
      performanceProfile: 'eco',
      concurrency: 1,
      ffmpegThreads: 1,
      cpuCount: safeCores,
    };
  }

  if (normalized === 'turbo') {
    return {
      performanceProfile: 'turbo',
      concurrency: safeCores,
      ffmpegThreads: 0,
      cpuCount: safeCores,
    };
  }

  return {
    performanceProfile: 'normal',
    concurrency: 2,
    ffmpegThreads: Math.max(1, Math.floor(safeCores / 2)),
    cpuCount: safeCores,
  };
}

export function getCurrentPerformanceConfig() {
  let profile = 'normal';
  if (isDatabaseInitialized()) {
    try {
      profile = getSetting('performance_profile', 'normal') || 'normal';
    } catch {
      profile = 'normal';
    }
  }
  return computePerformanceConfig(profile);
}

export function updatePerformanceProfile(rawProfile) {
  const normalized = typeof rawProfile === 'string' ? rawProfile.trim().toLowerCase() : '';
  if (!VALID_PERFORMANCE_PROFILES.includes(normalized)) {
    const err = new Error(
      `Profil de performance invalide. Valeurs autorisées : ${VALID_PERFORMANCE_PROFILES.join(', ')}.`,
    );
    err.status = 400;
    throw err;
  }

  setSetting('performance_profile', normalized);
  return computePerformanceConfig(normalized);
}
