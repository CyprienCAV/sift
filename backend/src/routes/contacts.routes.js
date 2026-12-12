import { Router } from 'express';
import { getDb, toPlainRow, toPlainRows } from '../db/database.js';

const router = Router();

const VALID_STATUSES = ['nouveau', 'en_cours', 'traite'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

function validateNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// GET /api/contacts — Liste les contacts (filtre optionnel ?status=...)
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const { status } = req.query;

    if (status !== undefined && status !== '') {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({
          error: `Statut invalide. Valeurs autorisées : ${VALID_STATUSES.join(', ')}.`,
        });
      }
      const rows = db
        .prepare('SELECT * FROM contacts WHERE status = ? ORDER BY created_at DESC, id DESC')
        .all(status);
      return res.json(toPlainRows(rows));
    }

    const rows = db.prepare('SELECT * FROM contacts ORDER BY created_at DESC, id DESC').all();
    return res.json(toPlainRows(rows));
  } catch (err) {
    return next(err);
  }
});

// GET /api/contacts/:id — Récupère un contact par son ID
router.get('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const db = getDb();
    const row = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
    if (!row) {
      return res.status(404).json({ error: 'Contact introuvable.' });
    }

    return res.json(toPlainRow(row));
  } catch (err) {
    return next(err);
  }
});

// POST /api/contacts — Crée une fiche contact / demande d'extension
router.post('/', (req, res, next) => {
  try {
    const { name, email, subject, message, status } = req.body ?? {};
    const errors = [];

    if (!validateNonEmptyString(name)) {
      errors.push('Le champ "name" est obligatoire.');
    }
    if (!validateNonEmptyString(email) || !EMAIL_REGEX.test(email.trim())) {
      errors.push('Le champ "email" doit être une adresse email valide.');
    }
    if (!validateNonEmptyString(subject)) {
      errors.push('Le champ "subject" est obligatoire.');
    }
    if (!validateNonEmptyString(message)) {
      errors.push('Le champ "message" est obligatoire.');
    }

    const finalStatus = status === undefined || status === '' ? 'nouveau' : status;
    if (!VALID_STATUSES.includes(finalStatus)) {
      errors.push(`Le champ "status" doit être l'une des valeurs : ${VALID_STATUSES.join(', ')}.`);
    }

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const db = getDb();
    const result = db
      .prepare(
        `INSERT INTO contacts (name, email, subject, message, status)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(name.trim(), email.trim(), subject.trim(), message.trim(), finalStatus);

    const created = db
      .prepare('SELECT * FROM contacts WHERE id = ?')
      .get(Number(result.lastInsertRowid));

    return res.status(201).json(toPlainRow(created));
  } catch (err) {
    return next(err);
  }
});

// PUT /api/contacts/:id — Met à jour un contact (complet ou partiel, ex: changement de statut)
router.put('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const db = getDb();
    const existing = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Contact introuvable.' });
    }

    const body = req.body ?? {};
    const errors = [];

    const hasName = Object.hasOwn(body, 'name');
    const hasEmail = Object.hasOwn(body, 'email');
    const hasSubject = Object.hasOwn(body, 'subject');
    const hasMessage = Object.hasOwn(body, 'message');
    const hasStatus = Object.hasOwn(body, 'status');

    if (!hasName && !hasEmail && !hasSubject && !hasMessage && !hasStatus) {
      return res.status(400).json({ error: 'Aucun champ à mettre à jour.' });
    }

    if (hasName && !validateNonEmptyString(body.name)) {
      errors.push('Le champ "name" ne peut pas être vide.');
    }
    if (hasEmail && (!validateNonEmptyString(body.email) || !EMAIL_REGEX.test(body.email.trim()))) {
      errors.push('Le champ "email" doit être une adresse email valide.');
    }
    if (hasSubject && !validateNonEmptyString(body.subject)) {
      errors.push('Le champ "subject" ne peut pas être vide.');
    }
    if (hasMessage && !validateNonEmptyString(body.message)) {
      errors.push('Le champ "message" ne peut pas être vide.');
    }
    if (hasStatus && !VALID_STATUSES.includes(body.status)) {
      errors.push(`Le champ "status" doit être l'une des valeurs : ${VALID_STATUSES.join(', ')}.`);
    }

    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' '), details: errors });
    }

    const nextName = hasName ? body.name.trim() : existing.name;
    const nextEmail = hasEmail ? body.email.trim() : existing.email;
    const nextSubject = hasSubject ? body.subject.trim() : existing.subject;
    const nextMessage = hasMessage ? body.message.trim() : existing.message;
    const nextStatus = hasStatus ? body.status : existing.status;

    db.prepare(
      `UPDATE contacts
       SET name = ?, email = ?, subject = ?, message = ?, status = ?
       WHERE id = ?`,
    ).run(nextName, nextEmail, nextSubject, nextMessage, nextStatus, id);

    const updated = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
    return res.json(toPlainRow(updated));
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/contacts/:id — Supprime un contact
router.delete('/:id', (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Identifiant invalide.' });
    }

    const db = getDb();
    const result = db.prepare('DELETE FROM contacts WHERE id = ?').run(id);
    if (Number(result.changes) === 0) {
      return res.status(404).json({ error: 'Contact introuvable.' });
    }

    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

export default router;
