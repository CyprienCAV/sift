import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { resolveRuntimeConfig } from '../src/config/env.js';
import { closeDatabase, initDatabase } from '../src/db/database.js';

describe('Sift Backend — System Routes & Portable USB Mode', () => {
  let tmpDir;
  let stdServer;
  let stdBaseUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sift-portable-test-'));
    initDatabase(path.join(tmpDir, 'standard.db'));

    const stdApp = createApp({
      isPortable: false,
      frontendDistDir: null,
      getRuntimeInfo: () => ({
        version: '2.0.0',
        mode: 'standard',
        port: stdServer?.address()?.port ?? 3001,
        dataDir: tmpDir,
        tempDir: path.join(tmpDir, 'tmp'),
        enginesDir: path.join(tmpDir, 'engines'),
      }),
    });

    await new Promise((resolve) => {
      stdServer = stdApp.listen(0, '127.0.0.1', () => {
        const { port } = stdServer.address();
        stdBaseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => stdServer.close(resolve));
    closeDatabase();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /api/system/info returns standard runtime metadata and POST /api/system/shutdown returns 403', async () => {
    const infoRes = await fetch(`${stdBaseUrl}/api/system/info`);
    assert.equal(infoRes.status, 200);
    const info = await infoRes.json();
    assert.equal(info.app, 'Sift');
    assert.equal(info.version, '2.0.0');
    assert.equal(info.mode, 'standard');
    assert.equal(typeof info.port, 'number');
    assert.ok(info.dataDir);
    assert.ok(info.tempDir);
    assert.ok(info.enginesDir);

    const shutdownRes = await fetch(`${stdBaseUrl}/api/system/shutdown`, { method: 'POST' });
    assert.equal(shutdownRes.status, 403);
    const body = await shutdownRes.json();
    assert.match(body.error, /portable/i);
  });

  it('resolveRuntimeConfig detects portable mode via SIFT_PORTABLE=1 or portable.flag and offloads temp dirs to os.tmpdir()', () => {
    const portableRoot = path.join(tmpDir, 'usb-drive');
    const distDir = path.join(portableRoot, 'frontend-dist');
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><h1>Sift USB</h1>');

    // Detection via SIFT_PORTABLE=1
    const envCfg = resolveRuntimeConfig({
      SIFT_PORTABLE: '1',
      SIFT_PORTABLE_ROOT: portableRoot,
    });
    assert.equal(envCfg.isPortable, true);
    assert.equal(envCfg.mode, 'portable');
    assert.equal(envCfg.databasePath, path.join(portableRoot, 'data', 'app.db'));
    assert.equal(envCfg.enginesDir, path.join(portableRoot, 'engines'));
    assert.equal(envCfg.frontendDistDir, distDir);
    assert.equal(envCfg.portableTempRoot, path.join(os.tmpdir(), 'sift-work'));
    assert.equal(envCfg.uploadsDir, path.join(os.tmpdir(), 'sift-work', 'uploads'));
    assert.equal(envCfg.tmpDir, path.join(os.tmpdir(), 'sift-work', 'tmp'));

    // Detection via portable.flag without SIFT_PORTABLE env var
    fs.writeFileSync(path.join(portableRoot, 'portable.flag'), 'portable\n');
    const flagCfg = resolveRuntimeConfig({
      SIFT_PORTABLE_ROOT: portableRoot,
    });
    assert.equal(flagCfg.isPortable, true);
    assert.equal(flagCfg.mode, 'portable');
    assert.equal(flagCfg.frontendDistDir, distDir);
  });

  it('portable mode serves static frontend-dist, SPA fallback, JSON 404 on /api/*, and triggers shutdown hook', async () => {
    const portableRoot = path.join(tmpDir, 'portable-app');
    const distDir = path.join(portableRoot, 'frontend-dist');
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><title>Sift Portable UI</title>');
    fs.writeFileSync(path.join(distDir, 'hello.txt'), 'static-asset-ok');

    let shutdownReason = null;
    let portableServer;
    const portableApp = createApp({
      isPortable: true,
      frontendDistDir: distDir,
      getRuntimeInfo: () => ({
        version: '2.0.0',
        mode: 'portable',
        port: portableServer?.address()?.port ?? 3001,
        dataDir: path.join(portableRoot, 'data'),
        tempDir: path.join(os.tmpdir(), 'sift-work'),
        enginesDir: path.join(portableRoot, 'engines'),
      }),
      onShutdown: (reason) => {
        shutdownReason = reason;
      },
    });

    const portableUrl = await new Promise((resolve) => {
      portableServer = portableApp.listen(0, '127.0.0.1', () => {
        resolve(`http://127.0.0.1:${portableServer.address().port}`);
      });
    });

    try {
      // Static root & asset
      const rootRes = await fetch(`${portableUrl}/`);
      assert.equal(rootRes.status, 200);
      assert.match(await rootRes.text(), /Sift Portable UI/);

      const assetRes = await fetch(`${portableUrl}/hello.txt`);
      assert.equal(assetRes.status, 200);
      assert.equal(await assetRes.text(), 'static-asset-ok');

      // SPA fallback on unknown non-API route
      const spaRes = await fetch(`${portableUrl}/some/client/route`);
      assert.equal(spaRes.status, 200);
      assert.match(await spaRes.text(), /Sift Portable UI/);

      // Unknown /api/* route must still return JSON 404 (not index.html)
      const api404 = await fetch(`${portableUrl}/api/nonexistent`);
      assert.equal(api404.status, 404);
      assert.deepEqual(await api404.json(), { error: 'Route API introuvable.' });

      // /api/system/info reports portable mode
      const info = await (await fetch(`${portableUrl}/api/system/info`)).json();
      assert.equal(info.mode, 'portable');
      assert.equal(info.tempDir, path.join(os.tmpdir(), 'sift-work'));

      // /api/system/shutdown returns 200 and fires callback
      const shutRes = await fetch(`${portableUrl}/api/system/shutdown`, { method: 'POST' });
      assert.equal(shutRes.status, 200);
      assert.deepEqual(await shutRes.json(), { status: 'shutting_down' });
      await new Promise((r) => setTimeout(r, 150));
      assert.equal(shutdownReason, 'api_shutdown');
    } finally {
      await new Promise((resolve) => portableServer.close(resolve));
    }
  });

  it('desktop mode allows Tauri origins, blocks external origins, and permits controlled shutdown', async () => {
    let shutdownReason = null;
    let desktopServer;
    const desktopApp = createApp({
      isPortable: false,
      mode: 'desktop',
      frontendDistDir: null,
      getRuntimeInfo: () => ({
        version: '3.0.0',
        mode: 'desktop',
        port: desktopServer?.address()?.port ?? 3001,
        dataDir: tmpDir,
        tempDir: path.join(os.tmpdir(), 'sift-work'),
        enginesDir: path.join(tmpDir, 'engines'),
      }),
      onShutdown: (reason) => {
        shutdownReason = reason;
      },
    });

    const desktopUrl = await new Promise((resolve) => {
      desktopServer = desktopApp.listen(0, '127.0.0.1', () => {
        resolve(`http://127.0.0.1:${desktopServer.address().port}`);
      });
    });

    try {
      // Allowed Tauri origins
      for (const origin of [
        'http://tauri.localhost',
        'https://tauri.localhost',
        'tauri://localhost',
        'http://127.0.0.1:5173',
        'http://localhost:5173',
      ]) {
        const res = await fetch(`${desktopUrl}/api/health`, {
          headers: { Origin: origin },
        });
        assert.equal(res.status, 200);
        assert.equal(
          res.headers.get('access-control-allow-origin'),
          origin,
          `Expected CORS allow for ${origin}`,
        );
      }

      // Disallowed external origin must not be reflected in desktop mode
      const blockedRes = await fetch(`${desktopUrl}/api/health`, {
        headers: { Origin: 'https://untrusted.example.com' },
      });
      assert.equal(blockedRes.status, 200);
      assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);

      // /api/system/info reports desktop mode
      const info = await (await fetch(`${desktopUrl}/api/system/info`)).json();
      assert.equal(info.mode, 'desktop');
      assert.equal(info.version, '3.0.0');

      // /api/system/shutdown is permitted in desktop mode
      const shutRes = await fetch(`${desktopUrl}/api/system/shutdown`, {
        method: 'POST',
        headers: { Origin: 'http://tauri.localhost' },
      });
      assert.equal(shutRes.status, 200);
      assert.equal(shutRes.headers.get('access-control-allow-origin'), 'http://tauri.localhost');
      assert.deepEqual(await shutRes.json(), { status: 'shutting_down' });
      await new Promise((r) => setTimeout(r, 150));
      assert.equal(shutdownReason, 'api_shutdown');
    } finally {
      await new Promise((resolve) => desktopServer.close(resolve));
    }
  });
});
