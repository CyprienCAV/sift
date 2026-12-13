import { Router } from 'express';
import { PRESET_ALLOWED_FORMATS, normalizeExtension } from '../config/formats.js';
import { getDb, toPlainRow, toPlainRows } from '../db/database.js';

const router = Router();

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

function parseQuality(rawQuality) {
  const value = Number(rawQuality);
  if (!Number.isInteger(value) || value < 10 || value > 100) {
    return null;
  }
  return value;
}

function parseAsZip(rawAsZip) {
  if (rawAsZip === 0 || rawAsZip === false || rawAsZip === '0' || rawAsZip === 'false') {
    return 0;
  }
  if (rawAsZip === 1 || rawAsZip === true || rawAsZip === '1' || rawAsZip === 'true') {
    return 1;
  }
  return null;
}

// GET /api/presets — Liste tous les profils de conversion
router.get('/', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM presets ORDER BY created_at DESC, id DESC').all();
    return res.json(toPlainRows(rows));
  } catch (err) {
    return next(err);
  }
});

// GET /api/presets/:id — Récupère un preset par son ID
router.get('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const db = getDb();
    const row = db.prepare('SELECT * FROM presets WHERE id = ?').get(id);
    if (!row) {
      return res.status(404).json({ error: 'Preset introuvable.' });
    }

    return res.json(toPlainRow(row));
  } catch (err) {
    return next(err);
  }
});

// POST /api/presets — Crée un nouveau preset
router.post('/', (req, res, next) => {
  try {
    const { name, target_format, quality, as_zip, description } = req.body ?? {};
    const errors = [];

    if (typeof name !== 'string' || name.trim().length === 0) {
      errors.push('Le champ "name" est obligatoire.');
    }

    const normalizedFormat = normalizeExtension(target_format);
    if (!normalizedFormat || !PRESET_ALLOWED_FORMATS.includes(normalizedFormat)) {
      errors.push(
        `Le champ "target_format" doit être un format de sortie valide (${PRESET_ALLOWED_FORMATS.join(', ')}).`,
      );
    }

    const parsedQuality = quality === undefined ? 80 : parseQuality(quality);
    if (parsedQuality === null) {
      errors.push('Le champ "quality" doit être un entier entre 10 et 100.');
    }

    const parsedAsZip = as_zip === undefined ? 0 : parseAsZip(as_zip);
    if (parsedAsZip === null) {
      errors.push('Le champ "as_zip" doit être 0 ou 1 (ou booléen).');
    }

    if (description !== undefined && typeof description !== 'string') {
      errors.push('Le champ "description" doit être une chaîne de caractères.');
    }

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const db = getDb();
    const result = db
      .prepare(
        `INSERT INTO presets (name, target_format, quality, as_zip, description)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        name.trim(),
        normalizedFormat,
        parsedQuality,
        parsedAsZip,
        typeof description === 'string' ? description.trim() : '',
      );

    const created = db
      .prepare('SELECT * FROM presets WHERE id = ?')
      .get(Number(result.lastInsertRowid));

    return res.status(201).json(toPlainRow(created));
  } catch (err) {
    return next(err);
  }
});

// PUT /api/presets/:id — Met à jour un preset existant (complet ou partiel)
router.put('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const db = getDb();
    const existing = db.prepare('SELECT * FROM presets WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Preset introuvable.' });
    }

    const body = req.body ?? {};
    const errors = [];

    const hasName = Object.hasOwn(body, 'name');
    const hasFormat = Object.hasOwn(body, 'target_format');
    const hasQuality = Object.hasOwn(body, 'quality');
    const hasAsZip = Object.hasOwn(body, 'as_zip');
    const hasDescription = Object.hasOwn(body, 'description');

    if (!hasName && !hasFormat && !hasQuality && !hasAsZip && !hasDescription) {
      return res.status(400).json({ error: 'Aucun champ à mettre à jour.' });
    }

    let nextName = existing.name;
    if (hasName) {
      if (typeof body.name !== 'string' || body.name.trim().length === 0) {
        errors.push('Le champ "name" ne peut pas être vide.');
      } else {
        nextName = body.name.trim();
      }
    }

    let nextFormat = existing.target_format;
    if (hasFormat) {
      const normalized = normalizeExtension(body.target_format);
      if (!normalized || !PRESET_ALLOWED_FORMATS.includes(normalized)) {
        errors.push(
          `Le champ "target_format" doit être un format de sortie valide (${PRESET_ALLOWED_FORMATS.join(', ')}).`,
        );
      } else {
        nextFormat = normalized;
      }
    }

    let nextQuality = existing.quality;
    if (hasQuality) {
      const parsed = parseQuality(body.quality);
      if (parsed === null) {
        errors.push('Le champ "quality" doit être un entier entre 10 et 100.');
      } else {
        nextQuality = parsed;
      }
    }

    let nextAsZip = existing.as_zip;
    if (hasAsZip) {
      const parsed = parseAsZip(body.as_zip);
      if (parsed === null) {
        errors.push('Le champ "as_zip" doit être 0 ou 1 (ou booléen).');
      } else {
        nextAsZip = parsed;
      }
    }

    let nextDescription = existing.description;
    if (hasDescription) {
      if (typeof body.description !== 'string') {
        errors.push('Le champ "description" doit être une chaîne de caractères.');
      } else {
        nextDescription = body.description.trim();
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    db.prepare(
      `UPDATE presets
       SET name = ?, target_format = ?, quality = ?, as_zip = ?, description = ?
       WHERE id = ?`,
    ).run(nextName, nextFormat, nextQuality, nextAsZip, nextDescription, id);

    const updated = db.prepare('SELECT * FROM presets WHERE id = ?').get(id);
    return res.json(toPlainRow(updated));
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/presets/:id — Supprime un preset
router.delete('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const db = getDb();
    const result = db.prepare('DELETE FROM presets WHERE id = ?').run(id);
    if (Number(result.changes) === 0) {
      return res.status(404).json({ error: 'Preset introuvable.' });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

export default router;
