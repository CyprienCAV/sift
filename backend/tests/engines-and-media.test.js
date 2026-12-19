import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { promisify } from 'node:util';
import { createApp } from '../src/app.js';
import { closeDatabase, initDatabase } from '../src/db/database.js';
import {
  getPortableFfmpegDir,
  getPortableFfmpegPath,
  resetEnginesCache,
} from '../src/services/engines.service.js';
import {
  buildFfmpegArgs,
  buildGifFilterGraph,
  buildVideoScaleFilter,
  computeAudioBitrateKbps,
  computeVideoCrf,
} from '../src/services/media.converter.js';
import { detectFileSignature, validateFileSignature } from '../src/utils/magicBytes.js';

const execFileAsync = promisify(execFile);

async function postMultipart(baseUrl, endpoint, fileEntries, fields = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, String(v));
  }
  for (const entry of fileEntries) {
    const blob = new Blob([entry.buffer], { type: entry.type || 'application/octet-stream' });
    form.append('files', blob, entry.filename);
  }
  const res = await fetch(`${baseUrl}${endpoint}`, { method: 'POST', body: form });
  const arrayBuf = await res.arrayBuffer();
  return {
    status: res.status,
    headers: res.headers,
    buffer: Buffer.from(arrayBuf),
  };
}

function createFakeMp4HeaderBuffer() {
  // Valid ISO BMFF ftyp box: size(20) + 'ftyp' + 'isom' + minor(0) + 'isom'
  const buf = Buffer.alloc(24);
  buf.writeUInt32BE(20, 0);
  buf.write('ftypisom', 4, 'ascii');
  buf.writeUInt32BE(0, 12);
  buf.write('isommp42', 16, 'ascii');
  return buf;
}

function createMinimalWavBuffer() {
  // 44-byte PCM WAV header + 100ms of silence (8000 Hz, 8-bit mono)
  const dataSize = 800;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(8000, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  buf.fill(128, 44);
  return buf;
}

function installFakePortableFfmpeg(enginesDir) {
  const ffmpegDir = getPortableFfmpegDir(enginesDir);
  const ffmpegPath = getPortableFfmpegPath(enginesDir);
  fs.mkdirSync(ffmpegDir, { recursive: true });

  // Script léger simulant -version et écrivant des octets de sortie dans le dernier argument
  const script = [
    '#!/bin/sh',
    'if [ "$1" = "-version" ]; then',
    '  echo "ffmpeg version 7.1-mock Copyright (c) 2000-2026 Sift Mock"',
    '  exit 0',
    'fi',
    'out=""',
    'for arg in "$@"; do out="$arg"; done',
    'printf "ID3\\003\\000\\000\\000\\000\\000\\000MOCK_FFMPEG_OUTPUT" > "$out"',
    'exit 0',
    '',
  ].join('\n');

  fs.writeFileSync(ffmpegPath, script, { mode: 0o755 });
  fs.chmodSync(ffmpegPath, 0o755);
  return ffmpegPath;
}

async function hasRealSystemFfmpeg() {
  try {
    const bin = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
    await execFileAsync(bin, ['-version'], { timeout: 3000, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

describe('Sift Backend — Modular Engines (/api/engines) & FFmpeg Audio/Video Converter', () => {
  let tmpDir;
  let enginesDir;
  let server;
  let baseUrl;
  let prevEnginesEnv;
  let prevDisableSystemEnv;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sift-engines-test-'));
    enginesDir = path.join(tmpDir, 'engines');
    fs.mkdirSync(enginesDir, { recursive: true });

    prevEnginesEnv = process.env.SIFT_ENGINES_DIR;
    prevDisableSystemEnv = process.env.SIFT_DISABLE_SYSTEM_FFMPEG;
    process.env.SIFT_ENGINES_DIR = enginesDir;
    process.env.SIFT_DISABLE_SYSTEM_FFMPEG = '1';
    resetEnginesCache();

    initDatabase(path.join(tmpDir, 'engines-test.db'));

    const app = createApp({ enginesDir });
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeDatabase();
    if (prevEnginesEnv === undefined) {
      delete process.env.SIFT_ENGINES_DIR;
    } else {
      process.env.SIFT_ENGINES_DIR = prevEnginesEnv;
    }
    if (prevDisableSystemEnv === undefined) {
      delete process.env.SIFT_DISABLE_SYSTEM_FFMPEG;
    } else {
      process.env.SIFT_DISABLE_SYSTEM_FFMPEG = prevDisableSystemEnv;
    }
    resetEnginesCache();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /api/engines reports ffmpeg as not installed and rejects unknown/invalid engine IDs', async () => {
    const res = await fetch(`${baseUrl}/api/engines`);
    assert.equal(res.status, 200);
    const engines = await res.json();
    assert.ok(Array.isArray(engines));
    const ffmpeg = engines.find((e) => e.id === 'ffmpeg');
    assert.ok(ffmpeg);
    assert.equal(ffmpeg.installed, false);
    assert.equal(ffmpeg.source, 'none');
    assert.equal(ffmpeg.status, 'idle');
    assert.equal(ffmpeg.progress, 0);
    assert.equal(ffmpeg.canUninstall, false);
    assert.ok(ffmpeg.unlockedFormats.includes('mp4'));
    assert.ok(ffmpeg.unlockedFormats.includes('mp3'));

    // Unknown engine ID -> 404
    const unknownInstall = await fetch(`${baseUrl}/api/engines/imagemagick/install`, {
      method: 'POST',
    });
    assert.equal(unknownInstall.status, 404);

    const unknownDelete = await fetch(`${baseUrl}/api/engines/imagemagick`, {
      method: 'DELETE',
    });
    assert.equal(unknownDelete.status, 404);

    // Invalid engine ID format -> 400
    const badId = await fetch(`${baseUrl}/api/engines/bad$id/install`, { method: 'POST' });
    assert.equal(badId.status, 400);

    // Deleting ffmpeg when not installed -> 404
    const missingDelete = await fetch(`${baseUrl}/api/engines/ffmpeg`, { method: 'DELETE' });
    assert.equal(missingDelete.status, 404);
  });

  it('GET /api/formats locks audio/video when FFmpeg is absent and POST /api/convert returns 400 ENGINE_REQUIRED', async () => {
    const formatsRes = await fetch(`${baseUrl}/api/formats`);
    assert.equal(formatsRes.status, 200);
    const formats = await formatsRes.json();

    assert.equal(formats.categories.audio, undefined);
    assert.equal(formats.categories.video, undefined);
    assert.ok(formats.lockedFormats.audio);
    assert.ok(formats.lockedFormats.video);
    assert.equal(formats.requiredEngines.ffmpeg.installed, false);
    assert.ok(formats.requiredEngines.ffmpeg.inputs.includes('mp4'));
    assert.ok(formats.requiredEngines.ffmpeg.inputs.includes('mp3'));

    // Attempting media conversion without FFmpeg returns 400 with code ENGINE_REQUIRED
    const convertRes = await postMultipart(
      baseUrl,
      '/api/convert',
      [{ filename: 'clip.mp4', buffer: createFakeMp4HeaderBuffer() }],
      { targetFormat: 'mp3' },
    );
    assert.equal(convertRes.status, 400);
    const body = JSON.parse(convertRes.buffer.toString('utf8'));
    assert.equal(body.code, 'ENGINE_REQUIRED');
    assert.equal(body.engine, 'ffmpeg');
  });

  it('builds exact FFmpeg arguments for quality, even scaling, stripMetadata, GIF palette, and MP3 extraction', () => {
    // Audio bitrate & video CRF scaling
    assert.equal(computeAudioBitrateKbps(10), 64);
    assert.equal(computeAudioBitrateKbps(100), 320);
    assert.ok(computeVideoCrf(100, 'h264') < computeVideoCrf(10, 'h264'));
    assert.ok(computeVideoCrf(100, 'vp9') < computeVideoCrf(10, 'vp9'));

    // Proportional even scale filters
    assert.equal(buildVideoScaleFilter(1280, null), "scale='min(iw,1280)':-2");
    assert.equal(buildVideoScaleFilter(null, 720), "scale=-2:'min(ih,720)'");
    assert.match(buildVideoScaleFilter(1280, 720), /force_divisible_by=2/);

    // Video -> MP4 with quality, maxWidth, stripMetadata=true
    const mp4Args = buildFfmpegArgs({
      inputPath: '/in/demo.mov',
      outputPath: '/out/demo.mp4',
      targetFormat: 'mp4',
      quality: 75,
      maxWidth: 1280,
      maxHeight: null,
      stripMetadata: true,
    });
    assert.ok(mp4Args.includes('-map_metadata') && mp4Args.includes('-1'));
    assert.ok(mp4Args.includes('-vf') && mp4Args.includes("scale='min(iw,1280)':-2"));
    assert.ok(mp4Args.includes('libx264'));
    assert.ok(mp4Args.includes('-crf'));
    assert.ok(mp4Args.includes('yuv420p'));
    assert.equal(mp4Args.at(-1), '/out/demo.mp4');

    // Video -> GIF with palettegen/paletteuse & no audio
    const gifGraph = buildGifFilterGraph(480, null, 80);
    assert.match(gifGraph, /palettegen/);
    assert.match(gifGraph, /paletteuse/);
    const gifArgs = buildFfmpegArgs({
      inputPath: '/in/demo.mp4',
      outputPath: '/out/demo.gif',
      targetFormat: 'gif',
      quality: 80,
      maxWidth: 480,
      stripMetadata: false,
    });
    assert.ok(!gifArgs.includes('-map_metadata'));
    assert.ok(gifArgs.includes('-an'));
    assert.ok(gifArgs.includes('-loop'));

    // Video -> MP3 audio extraction
    const mp3Args = buildFfmpegArgs({
      inputPath: '/in/demo.mp4',
      outputPath: '/out/demo.mp3',
      targetFormat: 'mp3',
      quality: 90,
      stripMetadata: true,
    });
    assert.ok(mp3Args.includes('-vn'));
    assert.ok(mp3Args.includes('libmp3lame'));
    assert.ok(mp3Args.includes('-b:a'));
    assert.ok(mp3Args.includes('-map_metadata'));
  });

  it('detects audio/video Magic Bytes accurately without false positives', async () => {
    const samples = [
      { name: 'video.mp4', ext: 'mp4', buf: createFakeMp4HeaderBuffer(), expected: 'isobmff' },
      { name: 'audio.wav', ext: 'wav', buf: createMinimalWavBuffer(), expected: 'wav' },
      { name: 'video.webm', ext: 'webm', buf: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42]), expected: 'ebml' },
      { name: 'video.avi', ext: 'avi', buf: Buffer.from('RIFF\x24\x00\x00\x00AVI LIST', 'latin1'), expected: 'avi' },
      { name: 'audio.ogg', ext: 'ogg', buf: Buffer.from('OggS\x00\x02\x00\x00\x00\x00', 'latin1'), expected: 'ogg' },
      { name: 'audio.flac', ext: 'flac', buf: Buffer.from('fLaC\x00\x00\x00\x22\x10\x00', 'latin1'), expected: 'flac' },
      { name: 'id3.mp3', ext: 'mp3', buf: Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x00', 'latin1'), expected: 'mp3' },
      { name: 'raw.mp3', ext: 'mp3', buf: Buffer.from([0xff, 0xfb, 0x90, 0x64, 0x00, 0x00]), expected: 'mp3' },
    ];

    for (const sample of samples) {
      const filePath = path.join(tmpDir, sample.name);
      fs.writeFileSync(filePath, sample.buf);
      const sig = await detectFileSignature(filePath);
      assert.equal(sig.type, sample.expected, `Signature mismatch for ${sample.name}`);
      await validateFileSignature(filePath, sample.ext, sample.name);
    }

    // Plain text renamed to .mp4 must be rejected with HTTP 400
    const badMp4Path = path.join(tmpDir, 'fake.mp4');
    fs.writeFileSync(badMp4Path, 'not a real mp4 file', 'utf8');
    await assert.rejects(
      () => validateFileSignature(badMp4Path, 'mp4', 'fake.mp4'),
      (err) => err.status === 400 && /\.MP4/i.test(err.message),
    );
  });

  it(
    'dynamically unlocks audio/video formats with a portable mock FFmpeg binary, converts, and re-locks on uninstall',
    { skip: process.platform === 'win32' },
    async () => {
      installFakePortableFfmpeg(enginesDir);

      // 1. /api/engines now detects portable FFmpeg immediately
      const enginesRes = await fetch(`${baseUrl}/api/engines`);
      assert.equal(enginesRes.status, 200);
      const engines = await enginesRes.json();
      const ffmpeg = engines.find((e) => e.id === 'ffmpeg');
      assert.equal(ffmpeg.installed, true);
      assert.equal(ffmpeg.source, 'portable');
      assert.equal(ffmpeg.version, '7.1-mock');
      assert.equal(ffmpeg.status, 'ready');
      assert.equal(ffmpeg.canUninstall, true);
      assert.ok(ffmpeg.sizeBytes > 0);

      // 2. /api/formats dynamically unlocks audio & video
      const formatsRes = await fetch(`${baseUrl}/api/formats`);
      assert.equal(formatsRes.status, 200);
      const formats = await formatsRes.json();
      assert.ok(formats.categories.audio);
      assert.ok(formats.categories.video);
      assert.ok(formats.conversions.mp4.includes('mp3'));
      assert.ok(formats.conversions.mp4.includes('gif'));
      assert.ok(formats.capabilities.sameFormatCompression.includes('mp4'));
      assert.ok(formats.capabilities.sameFormatCompression.includes('mp3'));
      assert.deepEqual(formats.lockedFormats, {});
      assert.equal(formats.requiredEngines.ffmpeg.installed, true);

      // 3. POST /api/convert converts MP4 -> MP3 through portable mock FFmpeg
      const convRes = await postMultipart(
        baseUrl,
        '/api/convert',
        [{ filename: 'demo.mp4', buffer: createFakeMp4HeaderBuffer() }],
        { targetFormat: 'mp3', quality: 85 },
      );
      assert.equal(convRes.status, 200);
      assert.match(convRes.headers.get('content-disposition') || '', /demo\.mp3/);
      assert.match(convRes.buffer.toString('latin1'), /MOCK_FFMPEG_OUTPUT/);

      // 4. DELETE /api/engines/ffmpeg removes portable binary & re-locks formats
      const delRes = await fetch(`${baseUrl}/api/engines/ffmpeg`, { method: 'DELETE' });
      assert.equal(delRes.status, 200);
      const delBody = await delRes.json();
      assert.equal(delBody.uninstalled, true);
      assert.equal(delBody.engine.installed, false);

      const relockedFormats = await (await fetch(`${baseUrl}/api/formats`)).json();
      assert.equal(relockedFormats.categories.audio, undefined);
      assert.equal(relockedFormats.categories.video, undefined);
      assert.equal(relockedFormats.requiredEngines.ffmpeg.installed, false);
    },
  );

  it('runs a real end-to-end audio conversion when a system FFmpeg binary is available', async (t) => {
    const realAvailable = await hasRealSystemFfmpeg();
    if (!realAvailable) {
      t.skip('No real system ffmpeg installed on this runner');
      return;
    }

    process.env.SIFT_DISABLE_SYSTEM_FFMPEG = '0';
    resetEnginesCache();
    try {
      const convRes = await postMultipart(
        baseUrl,
        '/api/convert',
        [{ filename: 'tone.wav', buffer: createMinimalWavBuffer() }],
        { targetFormat: 'mp3', quality: 75 },
      );
      assert.equal(convRes.status, 200);
      assert.ok(convRes.buffer.length > 100);
    } finally {
      process.env.SIFT_DISABLE_SYSTEM_FFMPEG = '1';
      resetEnginesCache();
    }
  });
});
