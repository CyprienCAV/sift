import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Racine du dossier /backend (indépendant du répertoire d'exécution et compatible Windows)
export const BACKEND_ROOT = path.resolve(__dirname, '..', '..');

// Charge backend/.env s'il existe
dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });

const rawDbUrl = process.env.DATABASE_URL || './data/app.db';
export const DATABASE_PATH = path.isAbsolute(rawDbUrl)
  ? rawDbUrl
  : path.resolve(BACKEND_ROOT, rawDbUrl);

export const PORT = Number.parseInt(process.env.PORT || '3001', 10) || 3001;
export const UPLOADS_DIR = path.join(BACKEND_ROOT, 'uploads');
export const TMP_DIR = path.join(BACKEND_ROOT, 'tmp');
