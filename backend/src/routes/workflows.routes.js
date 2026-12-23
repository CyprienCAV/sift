import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { UPLOADS_DIR } from '../config/env.js';
import { PRESET_ALLOWED_FORMATS, normalizeExtension } from '../config/formats.js';
import { getDb, recordConversionHistory, toPlainRow, toPlainRows } from '../db/database.js';
import { cleanupPaths, convertUploadedFiles } from '../services/convert.service.js';

const router = Router();

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    files: 50,
    fileSize: 50 * 1024 * 1024,
  },
});

function buildContentDisposition(filename) {
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

function parseBitFlag(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (value === 0 || value === false || value === '0' || value === 'false') return 0;
  if (value === 1 || value === true || value === '1' || value === 'true') return 1;
  return null;
}

function parseQuality(value, defaultValue = 80) {
  if (value === undefined) return defaultValue;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 10 || num > 100) return null;
  return num;
}

function parseNullableDim(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 16000) return Number.NaN;
  return num;
}

// GET /api/workflows — Liste tous les pipelines chaînés
router.get('/', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM workflows ORDER BY updated_at DESC, id DESC').all();
    return res.json(toPlainRows(rows));
  } catch (err) {
    return next(err);
  }
});

// GET /api/workflows/:id — Récupère un pipeline par ID
router.get('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });

    const db = getDb();
    const row = db.prepare('SELECT * FROM workflows WHERE id = ?').get(id);
    if (!row) return res.status(404).json({ error: 'Pipeline introuvable.' });

    return res.json(toPlainRow(row));
  } catch (err) {
    return next(err);
  }
});

// POST /api/workflows — Crée un pipeline chaîné
router.post('/', (req, res, next) => {
  try {
    const body = req.body ?? {};
    const errors = [];

    if (typeof body.name !== 'string' || body.name.trim().length === 0) {
      errors.push('Le champ "name" est obligatoire.');
    }

    const normalizedFormat = normalizeExtension(body.target_format);
    if (!normalizedFormat || !PRESET_ALLOWED_FORMATS.includes(normalizedFormat)) {
      errors.push(
        `Le champ "target_format" doit être un format valide (${PRESET_ALLOWED_FORMATS.join(', ')}).`,
      );
    }

    const parsedQuality = parseQuality(body.quality, 80);
    if (parsedQuality === null) {
      errors.push('Le champ "quality" doit être un entier entre 10 et 100.');
    }

    const parsedMaxWidth = parseNullableDim(body.max_width);
    if (Number.isNaN(parsedMaxWidth)) {
      errors.push('Le champ "max_width" doit être un entier positif entre 1 et 16000.');
    }

    const parsedMaxHeight = parseNullableDim(body.max_height);
    if (Number.isNaN(parsedMaxHeight)) {
      errors.push('Le champ "max_height" doit être un entier positif entre 1 et 16000.');
    }

    const stripMeta = parseBitFlag(body.strip_metadata, 1);
    if (stripMeta === null) errors.push('Le champ "strip_metadata" doit être 0/1 ou booléen.');

    const mergePdf = parseBitFlag(body.merge_pdf, 0);
    if (mergePdf === null) errors.push('Le champ "merge_pdf" doit être 0/1 ou booléen.');

    const asZip = parseBitFlag(body.as_zip, 0);
    if (asZip === null) errors.push('Le champ "as_zip" doit être 0/1 ou booléen.');

    if (body.description !== undefined && typeof body.description !== 'string') {
      errors.push('Le champ "description" doit être une chaîne de caractères.');
    }

    if (body.rename_pattern !== undefined && typeof body.rename_pattern !== 'string') {
      errors.push('Le champ "rename_pattern" doit être une chaîne de caractères.');
    }

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const db = getDb();
    const result = db
      .prepare(
        `INSERT INTO workflows (
          name, description, target_format, quality, max_width, max_height,
          strip_metadata, rename_pattern, merge_pdf, as_zip
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        body.name.trim(),
        typeof body.description === 'string' ? body.description.trim() : '',
        normalizedFormat,
        parsedQuality,
        parsedMaxWidth,
        parsedMaxHeight,
        stripMeta,
        typeof body.rename_pattern === 'string' ? body.rename_pattern.trim() : '',
        mergePdf,
        asZip,
      );

    const created = db
      .prepare('SELECT * FROM workflows WHERE id = ?')
      .get(Number(result.lastInsertRowid));
    return res.status(201).json(toPlainRow(created));
  } catch (err) {
    return next(err);
  }
});

// PUT /api/workflows/:id — Met à jour un pipeline existant
router.put('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });

    const db = getDb();
    const existing = db.prepare('SELECT * FROM workflows WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Pipeline introuvable.' });

    const body = req.body ?? {};
    const errors = [];

    const nextName = Object.hasOwn(body, 'name')
      ? typeof body.name === 'string' && body.name.trim().length > 0
        ? body.name.trim()
        : (errors.push('Le champ "name" ne peut pas être vide.'), existing.name)
      : existing.name;

    let nextFormat = existing.target_format;
    if (Object.hasOwn(body, 'target_format')) {
      const normalized = normalizeExtension(body.target_format);
      if (!normalized || !PRESET_ALLOWED_FORMATS.includes(normalized)) {
        errors.push(`Format cible invalide (${PRESET_ALLOWED_FORMATS.join(', ')}).`);
      } else {
        nextFormat = normalized;
      }
    }

    let nextQuality = existing.quality;
    if (Object.hasOwn(body, 'quality')) {
      const parsed = parseQuality(body.quality);
      if (parsed === null) errors.push('Le champ "quality" doit être un entier entre 10 et 100.');
      else nextQuality = parsed;
    }

    let nextMaxWidth = existing.max_width;
    if (Object.hasOwn(body, 'max_width')) {
      const parsed = parseNullableDim(body.max_width);
      if (Number.isNaN(parsed)) errors.push('Le champ "max_width" est invalide.');
      else nextMaxWidth = parsed;
    }

    let nextMaxHeight = existing.max_height;
    if (Object.hasOwn(body, 'max_height')) {
      const parsed = parseNullableDim(body.max_height);
      if (Number.isNaN(parsed)) errors.push('Le champ "max_height" est invalide.');
      else nextMaxHeight = parsed;
    }

    let nextStripMeta = existing.strip_metadata;
    if (Object.hasOwn(body, 'strip_metadata')) {
      const parsed = parseBitFlag(body.strip_metadata, existing.strip_metadata);
      if (parsed === null) errors.push('Le champ "strip_metadata" est invalide.');
      else nextStripMeta = parsed;
    }

    let nextMergePdf = existing.merge_pdf;
    if (Object.hasOwn(body, 'merge_pdf')) {
      const parsed = parseBitFlag(body.merge_pdf, existing.merge_pdf);
      if (parsed === null) errors.push('Le champ "merge_pdf" est invalide.');
      else nextMergePdf = parsed;
    }

    let nextAsZip = existing.as_zip;
    if (Object.hasOwn(body, 'as_zip')) {
      const parsed = parseBitFlag(body.as_zip, existing.as_zip);
      if (parsed === null) errors.push('Le champ "as_zip" est invalide.');
      else nextAsZip = parsed;
    }

    const nextDescription = Object.hasOwn(body, 'description')
      ? typeof body.description === 'string'
        ? body.description.trim()
        : (errors.push('Le champ "description" doit être une chaîne.'), existing.description)
      : existing.description;

    const nextRenamePattern = Object.hasOwn(body, 'rename_pattern')
      ? typeof body.rename_pattern === 'string'
        ? body.rename_pattern.trim()
        : (errors.push('Le champ "rename_pattern" doit être une chaîne.'), existing.rename_pattern)
      : existing.rename_pattern;

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    db.prepare(
      `UPDATE workflows
       SET name = ?, description = ?, target_format = ?, quality = ?,
           max_width = ?, max_height = ?, strip_metadata = ?,
           rename_pattern = ?, merge_pdf = ?, as_zip = ?,
           updated_at = datetime('now')
       WHERE id = ?`,
    ).run(
      nextName,
      nextDescription,
      nextFormat,
      nextQuality,
      nextMaxWidth,
      nextMaxHeight,
      nextStripMeta,
      nextRenamePattern,
      nextMergePdf,
      nextAsZip,
      id,
    );

    const updated = db.prepare('SELECT * FROM workflows WHERE id = ?').get(id);
    return res.json(toPlainRow(updated));
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/workflows/:id — Supprime un pipeline
router.delete('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });

    const db = getDb();
    const result = db.prepare('DELETE FROM workflows WHERE id = ?').run(id);
    if (Number(result.changes) === 0) {
      return res.status(404).json({ error: 'Pipeline introuvable.' });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

// POST /api/workflows/:id/run — Exécute toute la chaîne d'options du pipeline sur un lot de fichiers
router.post('/:id/run', upload.any(), async (req, res, next) => {
  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  const filesToCleanup = uploadedFiles.map((file) => file.path);

  let cleanupScheduled = false;
  const runCleanupOnce = () => {
    if (cleanupScheduled) return;
    cleanupScheduled = true;
    void cleanupPaths(filesToCleanup);
  };

  try {
    const id = parseId(req.params.id);
    if (!id) {
      runCleanupOnce();
      return res.status(400).json({ error: 'Identifiant de pipeline invalide.' });
    }

    const db = getDb();
    const workflow = db.prepare('SELECT * FROM workflows WHERE id = ?').get(id);
    if (!workflow) {
      runCleanupOnce();
      return res.status(404).json({ error: 'Pipeline introuvable.' });
    }

    const result = await convertUploadedFiles({
      files: uploadedFiles,
      targetFormat: workflow.target_format,
      quality: workflow.quality,
      maxWidth: workflow.max_width,
      maxHeight: workflow.max_height,
      stripMetadata: Boolean(workflow.strip_metadata),
      renamePattern: workflow.rename_pattern,
      mergePdf: Boolean(workflow.merge_pdf),
      asZip: Boolean(workflow.as_zip),
    });

    if (Array.isArray(result.tempFiles)) {
      filesToCleanup.push(...result.tempFiles);
    }

    if (result.historyMeta) {
      try {
        recordConversionHistory(result.historyMeta);
      } catch (historyErr) {
        console.error('[Sift History Warning]', historyErr);
      }
    }

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', buildContentDisposition(result.filename));

    if (result.type === 'file') {
      const stats = await fs.promises.stat(result.filePath);
      res.setHeader('Content-Length', String(stats.size));

      const stream = fs.createReadStream(result.filePath);
      stream.on('close', runCleanupOnce);
      res.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
      stream.on('error', (streamErr) => {
        if (!stream.destroyed) stream.destroy();
        if (!res.headersSent) next(streamErr);
        else res.destroy(streamErr);
      });
      stream.pipe(res);
      return;
    }

    res.on('finish', runCleanupOnce);
    res.on('close', runCleanupOnce);
    res.setHeader('Content-Length', String(result.buffer.length));
    res.send(result.buffer);
  } catch (err) {
    runCleanupOnce();
    next(err);
  }
});

export default router;
