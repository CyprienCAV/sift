import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { closeDatabase, initDatabase } from '../src/db/database.js';

describe('Sift Backend — Health, Formats & SQLite CRUD', () => {
  let tmpDir;
  let dbPath;
  let server;
  let baseUrl;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sift-crud-test-'));
    dbPath = path.join(tmpDir, 'test.db');
    initDatabase(dbPath);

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
    await new Promise((resolve) => server.close(resolve));
    closeDatabase();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /api/health returns ok and app name Sift', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok', app: 'Sift' });
  });

  it('GET /api/formats exposes v1.5 formats (ico, xml, xlsx, pdf) and same-format capability', async () => {
    const res = await fetch(`${baseUrl}/api/formats`);
    assert.equal(res.status, 200);

    const data = await res.json();
    assert.ok(data.categories.image.outputs.includes('ico'));
    assert.ok(data.categories.document.inputs.includes('pdf'));
    assert.deepEqual(data.conversions.pdf, ['pdf']);
    assert.ok(data.categories.data.inputs.includes('xml'));
    assert.ok(data.categories.data.inputs.includes('xlsx'));
    assert.ok(data.categories.data.outputs.includes('xml'));
    assert.ok(data.categories.data.outputs.includes('xlsx'));
    assert.ok(Array.isArray(data.capabilities?.sameFormatCompression));
    assert.ok(data.capabilities.sameFormatCompression.includes('jpg'));
    assert.ok(data.capabilities.sameFormatCompression.includes('pdf'));
  });

  it('supports full CRUD lifecycle on /api/presets including ico & same formats', async () => {
    // Seeded defaults
    const initialRes = await fetch(`${baseUrl}/api/presets`);
    assert.equal(initialRes.status, 200);
    const initialPresets = await initialRes.json();
    assert.equal(initialPresets.length, 2);

    // Create preset with "same" format
    const createRes = await fetch(`${baseUrl}/api/presets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Compression sans conversion',
        target_format: 'same',
        quality: 70,
        as_zip: 1,
        description: 'Optimise sans changer de format',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.target_format, 'same');
    assert.equal(created.quality, 70);
    assert.equal(created.as_zip, 1);

    // Update preset to "ico"
    const updateRes = await fetch(`${baseUrl}/api/presets/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_format: 'ico', quality: 95, as_zip: 0 }),
    });
    assert.equal(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.equal(updated.target_format, 'ico');
    assert.equal(updated.quality, 95);
    assert.equal(updated.as_zip, 0);

    // Validation rejection on out-of-range quality
    const invalidRes = await fetch(`${baseUrl}/api/presets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Invalid', target_format: 'jpg', quality: 5 }),
    });
    assert.equal(invalidRes.status, 400);

    // Delete & verify 404
    const deleteRes = await fetch(`${baseUrl}/api/presets/${created.id}`, { method: 'DELETE' });
    assert.equal(deleteRes.status, 200);
    const missingRes = await fetch(`${baseUrl}/api/presets/${created.id}`);
    assert.equal(missingRes.status, 404);
  });

  it('supports full CRUD lifecycle on /api/contacts with status filtering', async () => {
    const createRes = await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Camille Laurent',
        email: 'camille@example.com',
        subject: 'Support AVIF',
        message: 'Merci d’ajouter le support AVIF.',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.status, 'nouveau');

    // Filter by status=nouveau
    const filteredNew = await (await fetch(`${baseUrl}/api/contacts?status=nouveau`)).json();
    assert.ok(filteredNew.some((c) => c.id === created.id));

    // Update status -> en_cours -> traite
    const put1 = await fetch(`${baseUrl}/api/contacts/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'en_cours' }),
    });
    assert.equal(put1.status, 200);
    assert.equal((await put1.json()).status, 'en_cours');

    const put2 = await fetch(`${baseUrl}/api/contacts/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'traite', subject: 'Support AVIF (planifié)' }),
    });
    assert.equal(put2.status, 200);
    const updated = await put2.json();
    assert.equal(updated.status, 'traite');
    assert.equal(updated.subject, 'Support AVIF (planifié)');

    // Reject invalid status
    const badStatus = await fetch(`${baseUrl}/api/contacts/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'archive' }),
    });
    assert.equal(badStatus.status, 400);

    // Delete & verify 404
    const delRes = await fetch(`${baseUrl}/api/contacts/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/contacts/${created.id}`)).status, 404);
  });

  it('persists data across SQLite close and reopen without duplicating default presets', async () => {
    const createRes = await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Persistence Check',
        email: 'persist@example.com',
        subject: 'SQLite',
        message: 'Survives restart',
      }),
    });
    assert.equal(createRes.status, 201);
    const savedContact = await createRes.json();

    // Simulate backend restart against the same SQLite file
    closeDatabase();
    initDatabase(dbPath);

    const contacts = await (await fetch(`${baseUrl}/api/contacts`)).json();
    assert.ok(contacts.some((c) => c.id === savedContact.id && c.subject === 'SQLite'));

    const presets = await (await fetch(`${baseUrl}/api/presets`)).json();
    assert.equal(presets.length, 2, 'Default presets must not be duplicated on reopen');
  });
});
