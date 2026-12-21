import { Router } from 'express';
import {
  listEngines,
  startEngineInstall,
  uninstallEngine,
} from '../services/engines.service.js';

const router = Router();

// GET /api/engines — Liste les moteurs modulaires et leur statut détaillé
router.get('/', async (_req, res, next) => {
  try {
    const engines = await listEngines();
    res.json(engines);
  } catch (err) {
    next(err);
  }
});

// POST /api/engines/:id/install — Lance le téléchargement et l'installation en arrière-plan (202 Accepted)
router.post('/:id/install', async (req, res, next) => {
  try {
    const engine = await startEngineInstall(req.params.id);
    res.status(202).json({
      status: engine.status,
      engine,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/engines/:id — Supprime un moteur portable installé dans /engines
router.delete('/:id', async (req, res, next) => {
  try {
    const result = await uninstallEngine(req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
