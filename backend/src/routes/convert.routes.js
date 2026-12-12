import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { UPLOADS_DIR } from '../config/env.js';
import { getFormatsPayload } from '../config/formats.js';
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
    fileSize: 50 * 1024 * 1024, // 50 Mo par fichier
  },
});

function buildContentDisposition(filename) {
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

// GET /api/formats — Catégories et extensions de sortie compatibles par extension d'entrée
router.get('/formats', (_req, res) => {
  res.json(getFormatsPayload());
});

// POST /api/convert — Conversion simple ou multi-fichiers (+ ZIP automatique ou optionnel)
router.post('/convert', upload.any(), async (req, res, next) => {
  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  const filesToCleanup = uploadedFiles.map((file) => file.path);

  let cleanupScheduled = false;
  const runCleanupOnce = () => {
    if (cleanupScheduled) return;
    cleanupScheduled = true;
    void cleanupPaths(filesToCleanup);
  };

  try {
    const { targetFormat, quality, asZip, mergePdf } = req.body ?? {};

    const result = await convertUploadedFiles({
      files: uploadedFiles,
      targetFormat,
      quality,
      asZip,
      mergePdf,
    });

    if (Array.isArray(result.tempFiles)) {
      filesToCleanup.push(...result.tempFiles);
    }

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', buildContentDisposition(result.filename));

    if (result.type === 'file') {
      const stats = await fs.promises.stat(result.filePath);
      res.setHeader('Content-Length', String(stats.size));

      const stream = fs.createReadStream(result.filePath);
      stream.on('close', runCleanupOnce);
      res.on('close', () => {
        if (!stream.destroyed) {
          stream.destroy();
        }
      });
      stream.on('error', (streamErr) => {
        if (!stream.destroyed) {
          stream.destroy();
        }
        if (!res.headersSent) {
          next(streamErr);
        } else {
          res.destroy(streamErr);
        }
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
