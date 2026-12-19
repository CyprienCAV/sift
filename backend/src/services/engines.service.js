import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { TMP_DIR, getEnginesDir } from '../config/env.js';

const execFileAsync = promisify(execFile);

export const SUPPORTED_ENGINE_IDS = Object.freeze(['ffmpeg']);

export const FFMPEG_UNLOCKED_FORMATS = Object.freeze([
  'mp4',
  'webm',
  'mov',
  'mkv',
  'avi',
  'gif',
  'mp3',
  'wav',
  'ogg',
  'flac',
  'm4a',
]);

const ENGINE_METADATA = {
  ffmpeg: {
    id: 'ffmpeg',
    name: 'FFmpeg',
    unlockedFormats: [...FFMPEG_UNLOCKED_FORMATS],
  },
};

const SYSTEM_PROBE_TTL_MS = 15_000;
let systemFfmpegCache = {
  checkedAt: 0,
  disabledFlag: null,
  result: null,
};

// État en mémoire des tâches d'installation (un seul job actif par moteur)
const engineJobs = new Map([
  [
    'ffmpeg',
    {
      status: 'idle', // 'idle' | 'downloading' | 'extracting' | 'ready' | 'error'
      progress: 0,
      error: null,
      activePromise: null,
    },
  ],
]);

function createEngineHttpError(status, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  if (extra.code) err.code = extra.code;
  if (extra.engine) err.engine = extra.engine;
  return err;
}

export function assertValidEngineId(rawId) {
  if (typeof rawId !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(rawId)) {
    throw createEngineHttpError(400, 'Identifiant de moteur invalide.');
  }
  if (!SUPPORTED_ENGINE_IDS.includes(rawId)) {
    throw createEngineHttpError(
      404,
      `Moteur "${rawId}" introuvable. Moteurs disponibles : ${SUPPORTED_ENGINE_IDS.join(', ')}.`,
    );
  }
  return rawId;
}

export function getFfmpegBinaryName(platform = process.platform) {
  return platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
}

export function getPortableFfmpegDir(enginesDir = getEnginesDir()) {
  return path.join(enginesDir, 'ffmpeg');
}

export function getPortableFfmpegPath(enginesDir = getEnginesDir(), platform = process.platform) {
  return path.join(getPortableFfmpegDir(enginesDir), getFfmpegBinaryName(platform));
}

export function parseFfmpegVersionOutput(stdout) {
  if (typeof stdout !== 'string' || !stdout.trim()) return null;
  const firstLine = stdout.split(/\r?\n/, 1)[0].trim();
  const match = firstLine.match(/ffmpeg\s+version\s+([^\s]+)/i);
  if (match && match[1]) {
    return match[1];
  }
  return firstLine.slice(0, 64);
}

async function probeBinaryVersion(binaryPath) {
  try {
    const { stdout } = await execFileAsync(binaryPath, ['-version'], {
      timeout: 5000,
      windowsHide: true,
      maxBuffer: 1024 * 256,
    });
    return {
      ok: true,
      version: parseFfmpegVersionOutput(stdout),
    };
  } catch {
    return {
      ok: false,
      version: null,
    };
  }
}

async function probeSystemFfmpeg() {
  const disabledFlag = process.env.SIFT_DISABLE_SYSTEM_FFMPEG || '';
  const now = Date.now();
  if (
    systemFfmpegCache.result !== null &&
    systemFfmpegCache.disabledFlag === disabledFlag &&
    now - systemFfmpegCache.checkedAt < SYSTEM_PROBE_TTL_MS
  ) {
    return systemFfmpegCache.result;
  }

  let result;
  if (disabledFlag === '1') {
    result = { installed: false, source: 'none', binaryPath: null, version: null, sizeBytes: null };
  } else {
    const binaryName = getFfmpegBinaryName();
    const probe = await probeBinaryVersion(binaryName);
    if (probe.ok) {
      result = {
        installed: true,
        source: 'system',
        binaryPath: binaryName,
        version: probe.version,
        sizeBytes: null,
      };
    } else {
      result = {
        installed: false,
        source: 'none',
        binaryPath: null,
        version: null,
        sizeBytes: null,
      };
    }
  }

  systemFfmpegCache = {
    checkedAt: now,
    disabledFlag,
    result,
  };
  return result;
}

export function resetEnginesCache() {
  systemFfmpegCache = {
    checkedAt: 0,
    disabledFlag: null,
    result: null,
  };
}

/**
 * Résout le binaire FFmpeg actif :
 * 1) <ENGINES_DIR>/ffmpeg/ffmpeg(.exe) (source: "portable")
 * 2) PATH système (source: "system", lecture seule)
 * 3) Absent (source: "none")
 */
export async function resolveFfmpegBinary(enginesDir = getEnginesDir()) {
  const portablePath = getPortableFfmpegPath(enginesDir);

  try {
    const stats = await fsp.stat(portablePath);
    if (stats.isFile()) {
      const probe = await probeBinaryVersion(portablePath);
      if (probe.ok) {
        return {
          installed: true,
          source: 'portable',
          binaryPath: portablePath,
          version: probe.version,
          sizeBytes: stats.size,
        };
      }
    }
  } catch {
    // Binaire portable absent — bascule vers la détection PATH système
  }

  return probeSystemFfmpeg();
}

export async function isEngineInstalled(id, enginesDir = getEnginesDir()) {
  const engineId = assertValidEngineId(id);
  if (engineId === 'ffmpeg') {
    const resolved = await resolveFfmpegBinary(enginesDir);
    return resolved.installed;
  }
  return false;
}

export async function getEngineStatus(id, enginesDir = getEnginesDir()) {
  const engineId = assertValidEngineId(id);
  const meta = ENGINE_METADATA[engineId];
  const job = engineJobs.get(engineId);
  const resolved = await resolveFfmpegBinary(enginesDir);

  let status = job.status;
  let progress = job.progress;
  let error = job.error;

  const isBusy = status === 'downloading' || status === 'extracting';
  if (!isBusy) {
    if (resolved.installed) {
      status = 'ready';
      progress = 100;
      error = null;
    } else if (status !== 'error') {
      status = 'idle';
      progress = 0;
      error = null;
    }
  }

  return {
    id: meta.id,
    name: meta.name,
    installed: resolved.installed,
    source: resolved.source,
    version: resolved.version,
    sizeBytes: resolved.sizeBytes,
    status,
    progress,
    error,
    unlockedFormats: [...meta.unlockedFormats],
    canUninstall: resolved.source === 'portable' && !isBusy,
  };
}

export async function listEngines(enginesDir = getEnginesDir()) {
  const results = [];
  for (const id of SUPPORTED_ENGINE_IDS) {
    results.push(await getEngineStatus(id, enginesDir));
  }
  return results;
}

function getFfmpegDownloadCandidates(platform = process.platform, arch = process.arch) {
  if (process.env.SIFT_FFMPEG_DOWNLOAD_URL) {
    const customUrl = process.env.SIFT_FFMPEG_DOWNLOAD_URL;
    return [
      {
        url: customUrl,
        archiveType: customUrl.endsWith('.tar.xz') ? 'tar.xz' : 'zip',
      },
    ];
  }

  if (platform === 'win32') {
    return [
      {
        url: 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip',
        archiveType: 'zip',
      },
      {
        url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip',
        archiveType: 'zip',
      },
    ];
  }

  if (platform === 'linux') {
    if (arch === 'arm64') {
      return [
        {
          url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linuxarm64-gpl.tar.xz',
          archiveType: 'tar.xz',
        },
      ];
    }
    return [
      {
        url: 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz',
        archiveType: 'tar.xz',
      },
    ];
  }

  throw new Error(
    `Le téléchargement automatique de FFmpeg est disponible sous Windows (x64) et Linux (x64/arm64). Sur ${platform}, installez FFmpeg via votre gestionnaire de paquets (ex: brew install ffmpeg) ou placez le binaire dans engines/ffmpeg/.`,
  );
}

async function downloadFileWithProgress(url, destinationPath, onProgress) {
  const response = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'Sift-Portable-Engine-Manager/2.0' },
  });

  if (!response.ok || !response.body) {
    throw new Error(`Échec du téléchargement HTTP ${response.status} depuis ${url}`);
  }

  const totalBytes = Number(response.headers.get('content-length') || 0);
  let downloadedBytes = 0;

  const writeStream = fs.createWriteStream(destinationPath);
  try {
    for await (const chunk of response.body) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (!writeStream.write(buf)) {
        await new Promise((resolve) => writeStream.once('drain', resolve));
      }
      downloadedBytes += buf.length;
      if (totalBytes > 0) {
        const pct = Math.min(85, Math.max(5, Math.round(5 + (downloadedBytes / totalBytes) * 80)));
        onProgress(pct);
      } else {
        // Progression progressive estimée si Content-Length est absent
        const estimated = Math.min(80, 10 + Math.round(downloadedBytes / (1024 * 1024)));
        onProgress(estimated);
      }
    }

    await new Promise((resolve, reject) => {
      writeStream.end((err) => (err ? reject(err) : resolve()));
    });
  } catch (err) {
    writeStream.destroy();
    throw err;
  }
}

async function findFileRecursive(rootDir, targetFileName) {
  const entries = await fsp.readdir(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(rootDir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === targetFileName.toLowerCase()) {
      return fullPath;
    }
    if (entry.isDirectory()) {
      const nested = await findFileRecursive(fullPath, targetFileName);
      if (nested) return nested;
    }
  }
  return null;
}

async function extractFfmpegBinary(archivePath, archiveType, destFilePath, workDir) {
  const binaryName = getFfmpegBinaryName();
  const extractDir = path.join(workDir, 'extracted');
  await fsp.mkdir(extractDir, { recursive: true });
  await fsp.mkdir(path.dirname(destFilePath), { recursive: true });

  if (archiveType === 'tar.xz') {
    try {
      await execFileAsync(
        'tar',
        ['-xJf', archivePath, '-C', extractDir, '--wildcards', '*/bin/ffmpeg'],
        {
          timeout: 180_000,
          windowsHide: true,
        },
      );
    } catch {
      // Certains tar minimalistes ne supportent pas --wildcards : extraction complète puis filtrage
      await execFileAsync('tar', ['-xJf', archivePath, '-C', extractDir], {
        timeout: 180_000,
        windowsHide: true,
      });
    }

    const found = await findFileRecursive(extractDir, binaryName);
    if (!found) {
      throw new Error(`Binaire "${binaryName}" introuvable dans l'archive FFmpeg téléchargée.`);
    }
    await fsp.copyFile(found, destFilePath);
    await fsp.chmod(destFilePath, 0o755);
    return;
  }

  if (process.platform === 'win32') {
    // Extraction ciblée en .NET (System.IO.Compression) : extrait UNIQUEMENT ffmpeg.exe sans décompresser le reste
    const psScript = [
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      '$zip = [System.IO.Compression.ZipFile]::OpenRead($env:SIFT_ZIP_SRC)',
      'try {',
      '  $entry = $zip.Entries | Where-Object { $_.Name -ieq "ffmpeg.exe" } | Select-Object -First 1',
      '  if (-not $entry) { throw "ffmpeg.exe introuvable dans l archive ZIP." }',
      '  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $env:SIFT_BIN_DEST, $true)',
      '} finally {',
      '  $zip.Dispose()',
      '}',
    ].join('; ');

    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      {
        timeout: 180_000,
        windowsHide: true,
        env: {
          ...process.env,
          SIFT_ZIP_SRC: archivePath,
          SIFT_BIN_DEST: destFilePath,
        },
      },
    );
    return;
  }

  // Fallback Unix pour archive .zip (ex: URL personnalisée)
  await execFileAsync('unzip', ['-o', archivePath, '-d', extractDir], {
    timeout: 180_000,
    windowsHide: true,
  });
  const found = await findFileRecursive(extractDir, binaryName);
  if (!found) {
    throw new Error(`Binaire "${binaryName}" introuvable dans l'archive ZIP téléchargée.`);
  }
  await fsp.copyFile(found, destFilePath);
  await fsp.chmod(destFilePath, 0o755);
}

async function runFfmpegInstallJob(enginesDir) {
  const job = engineJobs.get('ffmpeg');
  const tempRoot = fs.existsSync(TMP_DIR) ? TMP_DIR : os.tmpdir();
  const workDir = path.join(tempRoot, `sift-ffmpeg-${crypto.randomUUID()}`);

  try {
    await fsp.mkdir(workDir, { recursive: true });
    const candidates = getFfmpegDownloadCandidates();
    let downloadedCandidate = null;
    let archivePath = null;
    let lastError = null;

    for (const candidate of candidates) {
      const ext = candidate.archiveType === 'tar.xz' ? 'tar.xz' : 'zip';
      archivePath = path.join(workDir, `ffmpeg-download.${ext}`);
      try {
        job.status = 'downloading';
        job.progress = 5;
        job.error = null;
        await downloadFileWithProgress(candidate.url, archivePath, (pct) => {
          job.progress = pct;
        });
        downloadedCandidate = candidate;
        break;
      } catch (err) {
        lastError = err;
        await fsp.rm(archivePath, { force: true }).catch(() => {});
      }
    }

    if (!downloadedCandidate || !archivePath) {
      throw lastError || new Error('Impossible de télécharger FFmpeg.');
    }

    job.status = 'extracting';
    job.progress = 88;

    const destPath = getPortableFfmpegPath(enginesDir);
    await extractFfmpegBinary(archivePath, downloadedCandidate.archiveType, destPath, workDir);

    job.progress = 96;
    const probe = await probeBinaryVersion(destPath);
    if (!probe.ok) {
      await fsp.rm(getPortableFfmpegDir(enginesDir), { recursive: true, force: true }).catch(() => {});
      throw new Error("Le binaire FFmpeg extrait n'a pas pu être exécuté sur ce système.");
    }

    resetEnginesCache();
    job.status = 'ready';
    job.progress = 100;
    job.error = null;
  } catch (err) {
    job.status = 'error';
    job.progress = 0;
    job.error = err?.message || "Erreur inconnue lors de l'installation de FFmpeg.";
  } finally {
    job.activePromise = null;
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Démarre l'installation asynchrone d'un moteur dans <ENGINES_DIR>/<id>/ (retour immédiat 202).
 */
export async function startEngineInstall(id, enginesDir = getEnginesDir()) {
  const engineId = assertValidEngineId(id);
  const job = engineJobs.get(engineId);

  if (job.activePromise) {
    return getEngineStatus(engineId, enginesDir);
  }

  job.status = 'downloading';
  job.progress = 1;
  job.error = null;
  job.activePromise = runFfmpegInstallJob(enginesDir);

  return getEngineStatus(engineId, enginesDir);
}

/**
 * Supprime le moteur portable de <ENGINES_DIR>/<id>/ pour libérer de l'espace sur la clé USB.
 */
export async function uninstallEngine(id, enginesDir = getEnginesDir()) {
  const engineId = assertValidEngineId(id);
  const job = engineJobs.get(engineId);

  if (job.activePromise) {
    throw createEngineHttpError(
      409,
      "Une installation est actuellement en cours pour ce moteur. Patientez avant de le désinstaller.",
    );
  }

  const portableDir = getPortableFfmpegDir(enginesDir);
  const portablePath = getPortableFfmpegPath(enginesDir);
  const hasPortableInstall = fs.existsSync(portablePath) || fs.existsSync(portableDir);

  if (hasPortableInstall) {
    await fsp.rm(portableDir, { recursive: true, force: true });
    job.status = 'idle';
    job.progress = 0;
    job.error = null;
    resetEnginesCache();

    return {
      uninstalled: true,
      id: engineId,
      engine: await getEngineStatus(engineId, enginesDir),
    };
  }

  const resolved = await resolveFfmpegBinary(enginesDir);
  if (resolved.source === 'system') {
    throw createEngineHttpError(
      400,
      "FFmpeg est détecté depuis le PATH système de cet ordinateur et ne peut pas être désinstallé par Sift. Seuls les moteurs portables installés dans /engines peuvent être supprimés.",
      { code: 'SYSTEM_ENGINE_READONLY', engine: engineId },
    );
  }

  throw createEngineHttpError(404, `Le moteur "${engineId}" n'est pas installé dans /engines.`);
}
