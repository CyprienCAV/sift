import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { TMP_DIR } from '../config/env.js';
import { MEDIA_CATEGORIES } from '../config/formats.js';
import { resolveFfmpegBinary } from './engines.service.js';
import { getCurrentPerformanceConfig } from './performance.service.js';

const execFileAsync = promisify(execFile);

const AUDIO_ONLY_FORMATS = new Set(MEDIA_CATEGORIES.audio.outputs);

function clampQuality(quality) {
  const num = Number(quality);
  if (!Number.isFinite(num)) return 80;
  return Math.min(100, Math.max(10, Math.round(num)));
}

/**
 * Calcule un bitrate audio cohérent (64k..320k par paliers de 16k) depuis quality (10..100).
 */
export function computeAudioBitrateKbps(quality = 80) {
  const q = clampQuality(quality);
  const raw = 64 + ((q - 10) / 90) * 256;
  return Math.round(raw / 16) * 16;
}

/**
 * Calcule un CRF H.264 (38..18) ou VP9 (45..22) depuis quality (10..100).
 * Plus quality est élevé, plus le CRF est bas (meilleure qualité).
 */
export function computeVideoCrf(quality = 80, codec = 'h264') {
  const q = clampQuality(quality);
  const ratio = (q - 10) / 90;
  if (codec === 'vp9') {
    return Math.round(45 - ratio * 23);
  }
  return Math.round(38 - ratio * 20);
}

/**
 * Construit un filtre FFmpeg `scale` proportionnel avec dimensions paires (requis par H.264/VP9),
 * sans jamais agrandir la vidéo au-delà de sa résolution native.
 */
export function buildVideoScaleFilter(maxWidth = null, maxHeight = null) {
  const hasW = Number.isInteger(maxWidth) && maxWidth > 0;
  const hasH = Number.isInteger(maxHeight) && maxHeight > 0;

  if (hasW && hasH) {
    return `scale='min(iw,${maxWidth})':'min(ih,${maxHeight})':force_original_aspect_ratio=decrease:force_divisible_by=2`;
  }
  if (hasW) {
    return `scale='min(iw,${maxWidth})':-2`;
  }
  if (hasH) {
    return `scale=-2:'min(ih,${maxHeight})'`;
  }
  return null;
}

/**
 * Construit le filtre GIF haute qualité avec palette adaptative (palettegen / paletteuse).
 */
export function buildGifFilterGraph(maxWidth = null, maxHeight = null, quality = 80) {
  const q = clampQuality(quality);
  const fps = q >= 75 ? 15 : q >= 45 ? 12 : 8;
  const hasW = Number.isInteger(maxWidth) && maxWidth > 0;
  const hasH = Number.isInteger(maxHeight) && maxHeight > 0;

  let scaleExpr;
  if (hasW && hasH) {
    scaleExpr = `scale='min(iw,${maxWidth})':'min(ih,${maxHeight})':force_original_aspect_ratio=decrease:flags=lanczos`;
  } else if (hasW) {
    scaleExpr = `scale='min(iw,${maxWidth})':-1:flags=lanczos`;
  } else if (hasH) {
    scaleExpr = `scale=-1:'min(ih,${maxHeight})':flags=lanczos`;
  } else {
    scaleExpr = `scale='min(iw,640)':-1:flags=lanczos`;
  }

  return `fps=${fps},${scaleExpr},split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=5`;
}

/**
 * Construit la liste d'arguments FFmpeg (fonction pure, facilement testable sans exécution binaire).
 */
export function buildFfmpegArgs({
  inputPath,
  outputPath,
  targetFormat,
  quality = 80,
  maxWidth = null,
  maxHeight = null,
  stripMetadata = true,
  threads = null,
}) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputPath];
  const q = clampQuality(quality);
  const audioBitrate = computeAudioBitrateKbps(q);

  if (Number.isInteger(threads) && threads >= 0) {
    args.push('-threads', String(threads));
  }

  if (stripMetadata !== false) {
    args.push('-map_metadata', '-1');
  }

  if (AUDIO_ONLY_FORMATS.has(targetFormat)) {
    // Suppression de toute piste vidéo ou pochette intégrée pour les sorties audio pures
    args.push('-vn');

    if (targetFormat === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', `${audioBitrate}k`);
    } else if (targetFormat === 'wav') {
      args.push('-c:a', 'pcm_s16le');
    } else if (targetFormat === 'ogg') {
      args.push('-c:a', 'libvorbis', '-b:a', `${audioBitrate}k`);
    } else if (targetFormat === 'flac') {
      args.push('-c:a', 'flac');
    } else if (targetFormat === 'm4a') {
      args.push('-c:a', 'aac', '-b:a', `${audioBitrate}k`);
    }

    args.push(outputPath);
    return args;
  }

  if (targetFormat === 'gif') {
    const gifGraph = buildGifFilterGraph(maxWidth, maxHeight, q);
    args.push('-an', '-vf', gifGraph, '-loop', '0', outputPath);
    return args;
  }

  // Sorties vidéo : mp4, webm, mov, mkv, avi
  const scaleFilter = buildVideoScaleFilter(maxWidth, maxHeight);
  if (scaleFilter) {
    args.push('-vf', scaleFilter);
  }

  if (targetFormat === 'webm') {
    const vp9Crf = computeVideoCrf(q, 'vp9');
    args.push(
      '-c:v',
      'libvpx-vp9',
      '-b:v',
      '0',
      '-crf',
      String(vp9Crf),
      '-c:a',
      'libopus',
      '-b:a',
      `${Math.min(192, audioBitrate)}k`,
    );
  } else if (targetFormat === 'avi') {
    const mpeg4Q = Math.round(15 - ((q - 10) / 90) * 13);
    args.push(
      '-c:v',
      'mpeg4',
      '-qscale:v',
      String(mpeg4Q),
      '-c:a',
      'libmp3lame',
      '-b:a',
      `${audioBitrate}k`,
    );
  } else {
    // mp4, mov, mkv
    const h264Crf = computeVideoCrf(q, 'h264');
    args.push(
      '-c:v',
      'libx264',
      '-crf',
      String(h264Crf),
      '-preset',
      'medium',
      '-pix_fmt',
      'yuv420p',
    );
    if (targetFormat === 'mp4' || targetFormat === 'mov') {
      args.push('-movflags', '+faststart');
    }
    args.push('-c:a', 'aac', '-b:a', `${audioBitrate}k`);
  }

  args.push(outputPath);
  return args;
}

/**
 * Exécute la conversion Audio/Vidéo via le binaire FFmpeg résolu (execFile sans shell).
 */
export async function convertMedia(
  inputPath,
  targetFormat,
  { quality = 80, maxWidth = null, maxHeight = null, stripMetadata = true, threads = null } = {},
) {
  const resolved = await resolveFfmpegBinary();
  if (!resolved.installed || !resolved.binaryPath) {
    const err = new Error(
      'Le module FFmpeg est requis pour convertir les fichiers Audio et Vidéo. Installez-le depuis le gestionnaire de moteurs.',
    );
    err.status = 400;
    err.code = 'ENGINE_REQUIRED';
    err.engine = 'ffmpeg';
    throw err;
  }

  await fsp.mkdir(TMP_DIR, { recursive: true });
  const outputPath = path.join(TMP_DIR, `sift-media-${crypto.randomUUID()}.${targetFormat}`);

  const effectiveThreads =
    Number.isInteger(threads) && threads >= 0
      ? threads
      : getCurrentPerformanceConfig().ffmpegThreads;

  const args = buildFfmpegArgs({
    inputPath,
    outputPath,
    targetFormat,
    quality,
    maxWidth,
    maxHeight,
    stripMetadata,
    threads: effectiveThreads,
  });

  try {
    await execFileAsync(resolved.binaryPath, args, {
      timeout: 300_000,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    });

    return await fsp.readFile(outputPath);
  } catch (err) {
    const stderr = typeof err?.stderr === 'string' ? err.stderr.trim() : '';
    const detail = stderr ? stderr.split(/\r?\n/).slice(-2).join(' ').slice(0, 240) : err.message;
    const convErr = new Error(`Échec de la conversion FFmpeg vers .${targetFormat} : ${detail}`);
    convErr.status = 400;
    throw convErr;
  } finally {
    await fsp.rm(outputPath, { force: true }).catch(() => {});
  }
}
