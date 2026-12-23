import { Router } from 'express';
import { PRESET_ALLOWED_FORMATS, normalizeExtension } from '../config/formats.js';
import { getDb, toPlainRow, toPlainRows } from '../db/database.js';
import {
  isWatcherRunning,
  stopWatcher,
  syncWatchFolder,
  validateWatchFolderPaths,
} from '../services/watchFolders.service.js';

const router = Router();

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

function parseOptionalWorkflowId(value) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) return Number.NaN;
  return id;
}

function serializeWatchFolder(row) {
  if (!row) return null;
  const plain = toPlainRow(row);
  return {
    ...plain,
    watching: isWatcherRunning(plain.id),
  };
}

function fetchWatchFolderWithWorkflow(db, id) {
  return db
    .prepare(
      `SELECT wf.*, w.name AS workflow_name
       FROM watch_folders wf
       LEFT JOIN workflows w ON w.id = wf.workflow_id
       WHERE wf.id = ?`,
    )
    .get(id);
}

// GET /api/watch-folders/logs — 50 derniers événements des dossiers surveillés
router.get('/logs', (req, res, next) => {
  try {
    const rawLimit = Number.parseInt(String(req.query.limit || '50'), 10);
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 200) : 50;

    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM watch_logs ORDER BY id DESC LIMIT ?')
      .all(limit);
    return res.json(toPlainRows(rows));
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/watch-folders/logs — Vide le journal des dossiers surveillés
router.delete('/logs', (_req, res, next) => {
  try {
    const db = getDb();
    const result = db.prepare('DELETE FROM watch_logs').run();
    return res.json({ cleared: true, deletedCount: Number(result.changes) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/watch-folders — Liste tous les dossiers surveillés
router.get('/', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT wf.*, w.name AS workflow_name
         FROM watch_folders wf
         LEFT JOIN workflows w ON w.id = wf.workflow_id
         ORDER BY wf.id DESC`,
      )
      .all();
    return res.json(rows.map(serializeWatchFolder));
  } catch (err) {
    return next(err);
  }
});

// POST /api/watch-folders — Crée un dossier surveillé et démarre le watcher si activé
router.post('/', (req, res, next) => {
  try {
    const body = req.body ?? {};
    const errors = [];

    if (typeof body.name !== 'string' || body.name.trim().length === 0) {
      errors.push('Le champ "name" est obligatoire.');
    }

    const workflowId = parseOptionalWorkflowId(body.workflow_id);
    if (Number.isNaN(workflowId)) {
      errors.push('Le champ "workflow_id" doit être un identifiant entier valide.');
    }

    const db = getDb();
    let linkedWorkflow = null;
    if (workflowId) {
      linkedWorkflow = db.prepare('SELECT * FROM workflows WHERE id = ?').get(workflowId);
      if (!linkedWorkflow) {
        errors.push(`Le pipeline référencé (id=${workflowId}) est introuvable.`);
      }
    }

    const rawTarget =
      body.target_format !== undefined
        ? body.target_format
        : linkedWorkflow
          ? linkedWorkflow.target_format
          : 'same';
    const normalizedTarget = normalizeExtension(rawTarget);
    if (!normalizedTarget || !PRESET_ALLOWED_FORMATS.includes(normalizedTarget)) {
      errors.push(
        `Le champ "target_format" doit être un format valide (${PRESET_ALLOWED_FORMATS.join(', ')}).`,
      );
    }

    const parsedQuality = parseQuality(body.quality, linkedWorkflow?.quality ?? 80);
    if (parsedQuality === null) {
      errors.push('Le champ "quality" doit être un entier entre 10 et 100.');
    }

    const stripMeta = parseBitFlag(body.strip_metadata, linkedWorkflow?.strip_metadata ?? 1);
    if (stripMeta === null) errors.push('Le champ "strip_metadata" est invalide.');

    const deleteSource = parseBitFlag(body.delete_source, 0);
    if (deleteSource === null) errors.push('Le champ "delete_source" est invalide.');

    const enabled = parseBitFlag(body.enabled, 1);
    if (enabled === null) errors.push('Le champ "enabled" est invalide.');

    if (body.rename_pattern !== undefined && typeof body.rename_pattern !== 'string') {
      errors.push('Le champ "rename_pattern" doit être une chaîne de caractères.');
    }

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    // Valide l'accessibilité des dossiers et bloque source_dir === output_dir
    const { sourceDir, outputDir } = validateWatchFolderPaths(body.source_dir, body.output_dir);

    const result = db
      .prepare(
        `INSERT INTO watch_folders (
          name, source_dir, output_dir, workflow_id, target_format,
          quality, strip_metadata, rename_pattern, delete_source, enabled
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        body.name.trim(),
        sourceDir,
        outputDir,
        workflowId,
        normalizedTarget,
        parsedQuality,
        stripMeta,
        typeof body.rename_pattern === 'string'
          ? body.rename_pattern.trim()
          : linkedWorkflow?.rename_pattern || '',
        deleteSource,
        enabled,
      );

    const createdId = Number(result.lastInsertRowid);
    syncWatchFolder(createdId);

    const created = fetchWatchFolderWithWorkflow(db, createdId);
    return res.status(201).json(serializeWatchFolder(created));
  } catch (err) {
    return next(err);
  }
});

// PUT /api/watch-folders/:id — Met à jour un dossier surveillé et synchronise le watcher
router.put('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });

    const db = getDb();
    const existing = db.prepare('SELECT * FROM watch_folders WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Dossier surveillé introuvable.' });

    const body = req.body ?? {};
    const errors = [];

    const nextName = Object.hasOwn(body, 'name')
      ? typeof body.name === 'string' && body.name.trim().length > 0
        ? body.name.trim()
        : (errors.push('Le champ "name" ne peut pas être vide.'), existing.name)
      : existing.name;

    let nextWorkflowId = existing.workflow_id;
    if (Object.hasOwn(body, 'workflow_id')) {
      const parsed = parseOptionalWorkflowId(body.workflow_id);
      if (Number.isNaN(parsed)) {
        errors.push('Le champ "workflow_id" est invalide.');
      } else if (parsed !== null) {
        const wf = db.prepare('SELECT id FROM workflows WHERE id = ?').get(parsed);
        if (!wf) errors.push(`Le pipeline référencé (id=${parsed}) est introuvable.`);
        else nextWorkflowId = parsed;
      } else {
        nextWorkflowId = null;
      }
    }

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

    let nextStripMeta = existing.strip_metadata;
    if (Object.hasOwn(body, 'strip_metadata')) {
      const parsed = parseBitFlag(body.strip_metadata, existing.strip_metadata);
      if (parsed === null) errors.push('Le champ "strip_metadata" est invalide.');
      else nextStripMeta = parsed;
    }

    let nextDeleteSource = existing.delete_source;
    if (Object.hasOwn(body, 'delete_source')) {
      const parsed = parseBitFlag(body.delete_source, existing.delete_source);
      if (parsed === null) errors.push('Le champ "delete_source" est invalide.');
      else nextDeleteSource = parsed;
    }

    let nextEnabled = existing.enabled;
    if (Object.hasOwn(body, 'enabled')) {
      const parsed = parseBitFlag(body.enabled, existing.enabled);
      if (parsed === null) errors.push('Le champ "enabled" est invalide.');
      else nextEnabled = parsed;
    }

    const nextRenamePattern = Object.hasOwn(body, 'rename_pattern')
      ? typeof body.rename_pattern === 'string'
        ? body.rename_pattern.trim()
        : (errors.push('Le champ "rename_pattern" doit être une chaîne.'), existing.rename_pattern)
      : existing.rename_pattern;

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const rawSource = Object.hasOwn(body, 'source_dir') ? body.source_dir : existing.source_dir;
    const rawOutput = Object.hasOwn(body, 'output_dir') ? body.output_dir : existing.output_dir;
    const { sourceDir, outputDir } = validateWatchFolderPaths(rawSource, rawOutput);

    db.prepare(
      `UPDATE watch_folders
       SET name = ?, source_dir = ?, output_dir = ?, workflow_id = ?,
           target_format = ?, quality = ?, strip_metadata = ?,
           rename_pattern = ?, delete_source = ?, enabled = ?
       WHERE id = ?`,
    ).run(
      nextName,
      sourceDir,
      outputDir,
      nextWorkflowId,
      nextFormat,
      nextQuality,
      nextStripMeta,
      nextRenamePattern,
      nextDeleteSource,
      nextEnabled,
      id,
    );

    syncWatchFolder(id);

    const updated = fetchWatchFolderWithWorkflow(db, id);
    return res.json(serializeWatchFolder(updated));
  } catch (err) {
    return next(err);
  }
});

// POST /api/watch-folders/:id/toggle — Active ou met en pause le watcher en direct
router.post('/:id/toggle', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });

    const db = getDb();
    const existing = db.prepare('SELECT * FROM watch_folders WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Dossier surveillé introuvable.' });

    const nextEnabled = Number(existing.enabled) === 1 ? 0 : 1;
    if (nextEnabled === 1) {
      validateWatchFolderPaths(existing.source_dir, existing.output_dir);
    }

    db.prepare('UPDATE watch_folders SET enabled = ? WHERE id = ?').run(nextEnabled, id);
    syncWatchFolder(id);

    const updated = fetchWatchFolderWithWorkflow(db, id);
    return res.json(serializeWatchFolder(updated));
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/watch-folders/:id — Arrête le watcher et supprime la configuration
router.delete('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Identifiant invalide.' });

    const db = getDb();
    stopWatcher(id);
    const result = db.prepare('DELETE FROM watch_folders WHERE id = ?').run(id);
    if (Number(result.changes) === 0) {
      return res.status(404).json({ error: 'Dossier surveillé introuvable.' });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

export default router;
