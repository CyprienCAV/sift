import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import ExcelJS from 'exceljs';
import { Jimp, JimpMime, rgbaToInt } from 'jimp';
import { PDFDocument } from 'pdf-lib';
import { createApp } from '../src/app.js';
import { closeDatabase, initDatabase } from '../src/db/database.js';

async function createSampleImageBuffer(width, height, mime, quality) {
  const img = new Jimp({ width, height, color: 0xffffffff });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      img.setPixelColor(
        rgbaToInt((x * 13 + y * 5) & 255, (y * 19 + x * 3) & 255, ((x ^ y) * 7) & 255, 255),
        x,
        y,
      );
    }
  }
  return Buffer.from(await img.getBuffer(mime, quality ? { quality } : undefined));
}

function injectFakeExifApp1(jpegBuffer) {
  const payload = Buffer.from('Exif\0\0GPS_SECRET_TEST_DATA', 'ascii');
  const app1Header = Buffer.alloc(4);
  app1Header[0] = 0xff;
  app1Header[1] = 0xe1;
  app1Header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([jpegBuffer.subarray(0, 2), app1Header, payload, jpegBuffer.subarray(2)]);
}

async function createSamplePdf(pageCount, title = '') {
  const doc = await PDFDocument.create();
  if (title) {
    doc.setTitle(title);
    doc.setAuthor('Sift Test Suite');
  }
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([300, 300]);
  }
  return Buffer.from(await doc.save());
}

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

describe('Sift Backend — Conversions, Magic Bytes, Preview & History', () => {
  let tmpDir;
  let server;
  let baseUrl;
  let pngBuffer;
  let exifJpgBuffer;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sift-convert-test-'));
    initDatabase(path.join(tmpDir, 'test.db'));

    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    pngBuffer = await createSampleImageBuffer(200, 100, JimpMime.png);
    const rawJpg = await createSampleImageBuffer(200, 100, JimpMime.jpeg, 98);
    exifJpgBuffer = injectFakeExifApp1(rawJpg);
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeDatabase();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('converts JSON <-> CSV / XML / XLSX cleanly', async () => {
    const sampleJson = Buffer.from(
      JSON.stringify([
        { nom: 'Alice', score: 95 },
        { nom: 'Bob', score: 88 },
      ]),
      'utf8',
    );

    // JSON -> CSV
    const csvRes = await postMultipart(baseUrl, '/api/convert', [{ filename: 'data.json', buffer: sampleJson }], {
      targetFormat: 'csv',
    });
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.buffer.toString('utf8'), /nom,score\nAlice,95\nBob,88/);

    // JSON -> XML -> CSV
    const xmlRes = await postMultipart(baseUrl, '/api/convert', [{ filename: 'data.json', buffer: sampleJson }], {
      targetFormat: 'xml',
    });
    assert.equal(xmlRes.status, 200);
    assert.match(xmlRes.buffer.toString('utf8'), /<\?xml version="1\.0" encoding="UTF-8"\?>/);

    const xmlToCsv = await postMultipart(
      baseUrl,
      '/api/convert',
      [{ filename: 'data.xml', buffer: xmlRes.buffer }],
      { targetFormat: 'csv' },
    );
    assert.equal(xmlToCsv.status, 200);
    assert.match(xmlToCsv.buffer.toString('utf8'), /Alice,95/);

    // JSON -> XLSX -> JSON
    const xlsxRes = await postMultipart(baseUrl, '/api/convert', [{ filename: 'data.json', buffer: sampleJson }], {
      targetFormat: 'xlsx',
    });
    assert.equal(xlsxRes.status, 200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxRes.buffer);
    assert.equal(wb.worksheets[0].rowCount, 3);

    const xlsxToJson = await postMultipart(
      baseUrl,
      '/api/convert',
      [{ filename: 'data.xlsx', buffer: xlsxRes.buffer }],
      { targetFormat: 'json' },
    );
    assert.equal(xlsxToJson.status, 200);
    const parsed = JSON.parse(xlsxToJson.buffer.toString('utf8'));
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].nom, 'Alice');
  });

  it('converts image -> ICO, compresses with targetFormat="same" + resize + EXIF strip + renamePattern', async () => {
    // PNG -> ICO
    const icoRes = await postMultipart(baseUrl, '/api/convert', [{ filename: 'logo.png', buffer: pngBuffer }], {
      targetFormat: 'ico',
    });
    assert.equal(icoRes.status, 200);
    assert.equal(icoRes.buffer.readUInt16LE(0), 0);
    assert.equal(icoRes.buffer.readUInt16LE(2), 1);
    assert.equal(icoRes.buffer.readUInt16LE(4), 4);

    // JPEG compression with "same", maxWidth, stripMetadata, and renamePattern
    const today = new Date().toISOString().slice(0, 10);
    const jpgRes = await postMultipart(baseUrl, '/api/convert', [{ filename: 'photo.jpg', buffer: exifJpgBuffer }], {
      targetFormat: 'same',
      quality: 35,
      maxWidth: 80,
      stripMetadata: 'true',
      renamePattern: '{date}_{name}_{index}',
    });
    assert.equal(jpgRes.status, 200);
    assert.match(jpgRes.headers.get('content-disposition') || '', new RegExp(`${today}_photo_1\\.jpg`));
    assert.ok(jpgRes.buffer.length < exifJpgBuffer.length);
    assert.ok(!jpgRes.buffer.includes(Buffer.from('GPS_SECRET_TEST_DATA')));

    const resized = await Jimp.fromBuffer(jpgRes.buffer);
    assert.equal(resized.width, 80);
    assert.equal(resized.height, 40);
  });

  it('merges multiple PDFs into a single PDF and strips metadata', async () => {
    const pdf1 = await createSamplePdf(1, 'Doc 1');
    const pdf2 = await createSamplePdf(2, 'Doc 2');

    const mergeRes = await postMultipart(
      baseUrl,
      '/api/convert',
      [
        { filename: 'part1.pdf', buffer: pdf1 },
        { filename: 'part2.pdf', buffer: pdf2 },
      ],
      { targetFormat: 'pdf', mergePdf: 'true', stripMetadata: 'true' },
    );
    assert.equal(mergeRes.status, 200);

    const mergedDoc = await PDFDocument.load(mergeRes.buffer);
    assert.equal(mergedDoc.getPageCount(), 3);
    assert.equal(mergedDoc.getTitle() || '', '');
  });

  it('rejects misnamed files with HTTP 400 via Magic Bytes check', async () => {
    const fakePng = await postMultipart(
      baseUrl,
      '/api/convert',
      [{ filename: 'fake.png', buffer: Buffer.from('plain text masquerading as png', 'utf8') }],
      { targetFormat: 'jpg' },
    );
    assert.equal(fakePng.status, 400);
    const body = JSON.parse(fakePng.buffer.toString('utf8'));
    assert.match(body.error, /\.PNG/i);
  });

  it('POST /api/preview-compress returns savedPercent, dimensions, and previewDataUrl', async () => {
    const res = await postMultipart(
      baseUrl,
      '/api/preview-compress',
      [{ filename: 'sample.jpg', buffer: exifJpgBuffer }],
      { quality: 35, targetFormat: 'same', maxWidth: 100 },
    );
    assert.equal(res.status, 200);

    const preview = JSON.parse(res.buffer.toString('utf8'));
    assert.equal(preview.originalSize, exifJpgBuffer.length);
    assert.ok(preview.compressedSize > 0 && preview.compressedSize < preview.originalSize);
    assert.ok(preview.savedPercent > 0);
    assert.equal(preview.width, 100);
    assert.equal(preview.height, 50);
    assert.equal(preview.mimeType, 'image/jpeg');
    assert.ok(preview.previewDataUrl.startsWith('data:image/jpeg;base64,'));
  });

  it('records conversions in /api/history, computes /api/history/stats, and supports deletion', async () => {
    const historyRes = await fetch(`${baseUrl}/api/history`);
    assert.equal(historyRes.status, 200);
    const rows = await historyRes.json();
    assert.ok(rows.length >= 6, `Expected at least 6 recorded conversions, got ${rows.length}`);

    const statsRes = await fetch(`${baseUrl}/api/history/stats`);
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.totalConversions, rows.length);
    assert.ok(stats.totalFiles >= rows.length);
    assert.equal(stats.totalSavedBytes, stats.totalOriginalBytes - stats.totalOutputBytes);

    // Delete a single entry
    const targetId = rows[0].id;
    const delOne = await fetch(`${baseUrl}/api/history/${targetId}`, { method: 'DELETE' });
    assert.equal(delOne.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/history/${targetId}`, { method: 'DELETE' })).status, 404);

    // Clear all entries
    const delAll = await fetch(`${baseUrl}/api/history`, { method: 'DELETE' });
    assert.equal(delAll.status, 200);

    const statsAfterClear = await (await fetch(`${baseUrl}/api/history/stats`)).json();
    assert.equal(statsAfterClear.totalConversions, 0);
    assert.equal(statsAfterClear.totalFiles, 0);
    assert.equal(statsAfterClear.totalSavedBytes, 0);
  });
});
