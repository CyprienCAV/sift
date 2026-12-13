import { Router } from 'express';
import { getDb, toPlainRows } from '../db/database.js';

const router = Router();

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

// GET /api/history/stats — Statistiques globales des conversions
router.get('/stats', (_req, res, next) => {
  try {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT
          COUNT(*) AS totalConversions,
          COALESCE(SUM(file_count), 0) AS totalFiles,
          COALESCE(SUM(original_size), 0) AS totalOriginalBytes,
          COALESCE(SUM(output_size), 0) AS totalOutputBytes,
          COALESCE(SUM(saved_bytes), 0) AS totalSavedBytes
        FROM history`,
      )
      .get();

    return res.json({
      totalConversions: Number(row?.totalConversions ?? 0),
      totalFiles: Number(row?.totalFiles ?? 0),
      totalOriginalBytes: Number(row?.totalOriginalBytes ?? 0),
      totalOutputBytes: Number(row?.totalOutputBytes ?? 0),
      totalSavedBytes: Number(row?.totalSavedBytes ?? 0),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/history — Liste triée du plus récent au plus ancien (limite 50 par défaut)
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    let limit = 50;
    if (req.query.limit !== undefined && req.query.limit !== '') {
      const parsed = Number(req.query.limit);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
        return res.status(400).json({
          error: 'Le paramètre "limit" doit être un entier entre 1 et 200.',
        });
      }
      limit = parsed;
    }

    const rows = db
      .prepare('SELECT * FROM history ORDER BY created_at DESC, id DESC LIMIT ?')
      .all(limit);

    return res.json(toPlainRows(rows));
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/history/:id — Supprime une entrée spécifique de l'historique
router.delete('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const db = getDb();
    const result = db.prepare('DELETE FROM history WHERE id = ?').run(id);
    if (Number(result.changes) === 0) {
      return res.status(404).json({ error: "Entrée d'historique introuvable." });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/history — Vide tout l'historique
router.delete('/', (_req, res, next) => {
  try {
    const db = getDb();
    const result = db.prepare('DELETE FROM history').run();
    return res.json({
      cleared: true,
      deletedCount: Number(result.changes ?? 0),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
