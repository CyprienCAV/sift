import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { Jimp, JimpMime, rgbaToInt } from 'jimp';
import { createApp } from '../src/app.js';
import { resolveRuntimeConfig } from '../src/config/env.js';
import { closeDatabase, initDatabase } from '../src/db/database.js';
import { buildFfmpegArgs } from '../src/services/media.converter.js';
import {
  shouldIgnoreWatchFilename,
  stopAllWatchers,
} from '../src/services/watchFolders.service.js';

async function createSamplePngBuffer(width = 160, height = 80) {
  const img = new Jimp({ width, height, color: 0xffffffff });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      img.setPixelColor(rgbaToInt((x * 3) & 255, (y * 5) & 255, 200, 255), x, y);
    }
  }
  return Buffer.from(await img.getBuffer(JimpMime.png));
}

async function postMultipart(baseUrl, endpoint, fileEntries) {
  const form = new FormData();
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

async function waitForCondition(predicate, timeoutMs = 4000, intervalMs = 80) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await predicate();
    if (value) return value;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return null;
}

describe('Sift Backend v3.0 — Desktop Mode, Performance Profiles, Workflows & Watch Folders', () => {
  let tmpDir;
  let server;
  let baseUrl;
  let prevDebounceEnv;
  let prevDisableWatchersEnv;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sift-automation-test-'));
    prevDebounceEnv = process.env.SIFT_WATCH_DEBOUNCE_MS;
    prevDisableWatchersEnv = process.env.SIFT_DISABLE_WATCHERS;
    process.env.SIFT_WATCH_DEBOUNCE_MS = '120';
    delete process.env.SIFT_DISABLE_WATCHERS;

    initDatabase(path.join(tmpDir, 'automation.db'));

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    stopAllWatchers();
    await new Promise((resolve) => server.close(resolve));
    closeDatabase();
    if (prevDebounceEnv === undefined) delete process.env.SIFT_WATCH_DEBOUNCE_MS;
    else process.env.SIFT_WATCH_DEBOUNCE_MS = prevDebounceEnv;
    if (prevDisableWatchersEnv === undefined) delete process.env.SIFT_DISABLE_WATCHERS;
    else process.env.SIFT_DISABLE_WATCHERS = prevDisableWatchersEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('resolveRuntimeConfig detects SIFT_DESKTOP=1 with dedicated user data & engines dirs', () => {
    const customDesktopRoot = path.join(tmpDir, 'desktop-user-data');
    const customCfg = resolveRuntimeConfig({
      SIFT_DESKTOP: '1',
      SIFT_DATA_DIR: customDesktopRoot,
    });
    assert.equal(customCfg.mode, 'desktop');
    assert.equal(customCfg.isDesktop, true);
    assert.equal(customCfg.appVersion, '3.1.0');
    assert.equal(customCfg.databasePath, path.join(customDesktopRoot, 'data', 'app.db'));
    assert.equal(customCfg.enginesDir, path.join(customDesktopRoot, 'engines'));

    const winCfg = resolveRuntimeConfig(
      { SIFT_DESKTOP: '1', APPDATA: 'C:\\Users\\Demo\\AppData\\Roaming' },
      'win32',
    );
    assert.equal(winCfg.mode, 'desktop');
    assert.match(winCfg.databasePath, /Sift[\\/]data[\\/]app\.db$/);
    assert.match(winCfg.enginesDir, /Sift[\\/]engines$/);
  });

  it('GET/PUT /api/system/settings manages eco/normal/turbo profiles and rejects invalid values', async () => {
    const infoRes = await fetch(`${baseUrl}/api/system/info`);
    assert.equal(infoRes.status, 200);
    const info = await infoRes.json();
    assert.equal(info.version, '3.1.0');
    assert.equal(info.performanceProfile, 'normal');
    assert.ok(info.cpuCount >= 1);

    // Default settings -> normal
    const initialRes = await fetch(`${baseUrl}/api/system/settings`);
    assert.equal(initialRes.status, 200);
    const initial = await initialRes.json();
    assert.equal(initial.performanceProfile, 'normal');
    assert.equal(initial.concurrency, 2);
    assert.equal(initial.ffmpegThreads, Math.max(1, Math.floor(initial.cpuCount / 2)));

    // Switch to eco
    const ecoRes = await fetch(`${baseUrl}/api/system/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ performanceProfile: 'eco' }),
    });
    assert.equal(ecoRes.status, 200);
    const eco = await ecoRes.json();
    assert.equal(eco.performanceProfile, 'eco');
    assert.equal(eco.concurrency, 1);
    assert.equal(eco.ffmpegThreads, 1);

    // Switch to turbo
    const turboRes = await fetch(`${baseUrl}/api/system/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ performanceProfile: 'turbo' }),
    });
    assert.equal(turboRes.status, 200);
    const turbo = await turboRes.json();
    assert.equal(turbo.performanceProfile, 'turbo');
    assert.equal(turbo.concurrency, turbo.cpuCount);
    assert.equal(turbo.ffmpegThreads, 0);

    // FFmpeg -threads argument builder check
    const ecoArgs = buildFfmpegArgs({
      inputPath: '/in/clip.mp4',
      outputPath: '/out/clip.mp4',
      targetFormat: 'mp4',
      threads: eco.ffmpegThreads,
    });
    assert.equal(ecoArgs[ecoArgs.indexOf('-threads') + 1], '1');

    const turboArgs = buildFfmpegArgs({
      inputPath: '/in/clip.mp4',
      outputPath: '/out/clip.mp4',
      targetFormat: 'mp4',
      threads: turbo.ffmpegThreads,
    });
    assert.equal(turboArgs[turboArgs.indexOf('-threads') + 1], '0');

    // Invalid profile -> 400
    const badRes = await fetch(`${baseUrl}/api/system/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ performanceProfile: 'ludicrous' }),
    });
    assert.equal(badRes.status, 400);

    // Restore normal
    await fetch(`${baseUrl}/api/system/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ performanceProfile: 'normal' }),
    });
  });

  it('supports full CRUD on /api/workflows and executes chained pipelines via POST /api/workflows/:id/run', async () => {
    // 1. Seeded defaults present
    const listRes = await fetch(`${baseUrl}/api/workflows`);
    assert.equal(listRes.status, 200);
    const defaults = await listRes.json();
    assert.equal(defaults.length, 2);
    const webPack = defaults.find((wf) => wf.name === 'Pack Web Ultra-Léger');
    const adminPdf = defaults.find((wf) => wf.name === 'Dossier Admin PDF');
    assert.ok(webPack);
    assert.equal(webPack.target_format, 'webp');
    assert.equal(webPack.max_width, 1920);
    assert.equal(webPack.as_zip, 1);
    assert.ok(adminPdf);
    assert.equal(adminPdf.target_format, 'pdf');
    assert.equal(adminPdf.merge_pdf, 1);

    // 2. Run seeded Pack Web Ultra-Léger on a PNG image -> produces ZIP containing WebP
    const samplePng = await createSamplePngBuffer(200, 100);
    const runWebPack = await postMultipart(baseUrl, `/api/workflows/${webPack.id}/run`, [
      { filename: 'hero.png', buffer: samplePng, type: 'image/png' },
    ]);
    assert.equal(runWebPack.status, 200);
    assert.match(runWebPack.headers.get('content-type') || '', /application\/zip/);
    // ZIP magic bytes PK\x03\x04
    assert.equal(runWebPack.buffer[0], 0x50);
    assert.equal(runWebPack.buffer[1], 0x4b);

    // 3. Create custom workflow, update it, execute it, verify history, then delete
    const createRes = await fetch(`${baseUrl}/api/workflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Export CSV Daté',
        description: 'Convertit JSON en CSV daté',
        target_format: 'csv',
        quality: 80,
        strip_metadata: 1,
        rename_pattern: 'export_{name}_{index}',
        merge_pdf: 0,
        as_zip: 0,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.target_format, 'csv');

    const updateRes = await fetch(`${baseUrl}/api/workflows/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rename_pattern: 'clean_{name}_{index}' }),
    });
    assert.equal(updateRes.status, 200);
    assert.equal((await updateRes.json()).rename_pattern, 'clean_{name}_{index}');

    const jsonSample = Buffer.from(JSON.stringify([{ produit: 'Sift', version: 3 }]), 'utf8');
    const runCustom = await postMultipart(baseUrl, `/api/workflows/${created.id}/run`, [
      { filename: 'catalogue.json', buffer: jsonSample, type: 'application/json' },
    ]);
    assert.equal(runCustom.status, 200);
    assert.match(runCustom.headers.get('content-disposition') || '', /clean_catalogue_1\.csv/);
    assert.match(runCustom.buffer.toString('utf8'), /produit,version\nSift,3/);

    // History recorded
    const history = await (await fetch(`${baseUrl}/api/history`)).json();
    assert.ok(history.length >= 2);

    // Delete custom workflow
    const delRes = await fetch(`${baseUrl}/api/workflows/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/workflows/${created.id}`)).status, 404);
  });

  it('validates /api/watch-folders loop protection and automatically converts dropped files with live SQLite logs', async () => {
    const sourceDir = path.join(tmpDir, 'watch-in');
    const outputDir = path.join(tmpDir, 'watch-out');
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.mkdirSync(outputDir, { recursive: true });

    // Ignore helper check
    assert.equal(shouldIgnoreWatchFilename('.DS_Store'), true);
    assert.equal(shouldIgnoreWatchFilename('download.crdownload'), true);
    assert.equal(shouldIgnoreWatchFilename('report.tmp'), true);
    assert.equal(shouldIgnoreWatchFilename('clients.json'), false);

    // 1. Reject identical source_dir === output_dir (infinite loop protection)
    const loopRes = await fetch(`${baseUrl}/api/watch-folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Boucle interdite',
        source_dir: sourceDir,
        output_dir: sourceDir,
        target_format: 'csv',
      }),
    });
    assert.equal(loopRes.status, 400);
    const loopErr = await loopRes.json();
    assert.match(loopErr.error, /boucle|identique/i);

    // 2. Create real active watch folder (JSON -> CSV)
    const createRes = await fetch(`${baseUrl}/api/watch-folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Inbox JSON vers CSV',
        source_dir: sourceDir,
        output_dir: outputDir,
        target_format: 'csv',
        quality: 80,
        strip_metadata: 1,
        rename_pattern: 'auto_{name}',
        delete_source: 0,
        enabled: 1,
      }),
    });
    assert.equal(createRes.status, 201);
    const folder = await createRes.json();
    assert.equal(folder.enabled, 1);
    assert.equal(folder.watching, true);

    // 3. Drop an ignored temp file + a real JSON file into sourceDir
    fs.writeFileSync(path.join(sourceDir, 'partial.tmp'), 'temporary', 'utf8');
    fs.writeFileSync(
      path.join(sourceDir, 'orders.json'),
      JSON.stringify([
        { id: 1, item: 'Clavier' },
        { id: 2, item: 'Souris' },
      ]),
      'utf8',
    );

    // Wait for debounced background watcher to write auto_orders.csv
    const expectedOutputPath = path.join(outputDir, 'auto_orders.csv');
    const convertedExists = await waitForCondition(() => fs.existsSync(expectedOutputPath), 4000);
    assert.ok(convertedExists, `Expected ${expectedOutputPath} to be created automatically`);

    const csvContent = fs.readFileSync(expectedOutputPath, 'utf8');
    assert.match(csvContent, /id,item\n1,Clavier\n2,Souris/);
    // Source preserved because delete_source === 0
    assert.equal(fs.existsSync(path.join(sourceDir, 'orders.json')), true);

    // 4. Verify watch folder counter & live logs
    const foldersList = await (await fetch(`${baseUrl}/api/watch-folders`)).json();
    const updatedFolder = foldersList.find((item) => item.id === folder.id);
    assert.ok(updatedFolder.processed_count >= 1);
    assert.ok(updatedFolder.last_run_at);

    const logs = await (await fetch(`${baseUrl}/api/watch-folders/logs`)).json();
    const successLog = logs.find(
      (log) => log.watch_folder_id === folder.id && log.source_file === 'orders.json',
    );
    assert.ok(successLog, 'Expected watch_logs entry for orders.json');
    assert.equal(successLog.status, 'success');
    assert.equal(successLog.output_file, 'auto_orders.csv');

    // 5. Toggle pause -> resume
    const pauseRes = await fetch(`${baseUrl}/api/watch-folders/${folder.id}/toggle`, {
      method: 'POST',
    });
    assert.equal(pauseRes.status, 200);
    const paused = await pauseRes.json();
    assert.equal(paused.enabled, 0);
    assert.equal(paused.watching, false);

    const resumeRes = await fetch(`${baseUrl}/api/watch-folders/${folder.id}/toggle`, {
      method: 'POST',
    });
    assert.equal(resumeRes.status, 200);
    const resumed = await resumeRes.json();
    assert.equal(resumed.enabled, 1);
    assert.equal(resumed.watching, true);

    // 6. Clear logs & delete watch folder cleanly
    const clearLogsRes = await fetch(`${baseUrl}/api/watch-folders/logs`, { method: 'DELETE' });
    assert.equal(clearLogsRes.status, 200);
    const remainingLogs = await (await fetch(`${baseUrl}/api/watch-folders/logs`)).json();
    assert.equal(remainingLogs.length, 0);

    const delFolderRes = await fetch(`${baseUrl}/api/watch-folders/${folder.id}`, {
      method: 'DELETE',
    });
    assert.equal(delFolderRes.status, 200);
  });
});
