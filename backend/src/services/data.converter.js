import fs from 'node:fs/promises';
import { load as yamlLoad, dump as yamlDump } from 'js-yaml';

function stripBom(text) {
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
}

function detectCsvDelimiter(text) {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commaCount += 1;
      if (ch === ';') semicolonCount += 1;
    }
  }

  return semicolonCount > commaCount ? ';' : ',';
}

/**
 * Parseur CSV conforme RFC 4180 (gère les guillemets, échappements "" et retours à la ligne internes).
 */
function parseCsvRows(rawText) {
  const text = stripBom(rawText);
  if (!text.trim()) {
    return [];
  }

  const delimiter = detectCsvDelimiter(text);
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((row) => !(row.length === 1 && row[0].trim() === ''));
}

function parseCsvToObjects(rawText) {
  const rows = parseCsvRows(rawText);
  if (rows.length === 0) {
    return [];
  }

  const rawHeaders = rows[0].map((header, idx) => {
    const trimmed = header.trim();
    return trimmed || `column_${idx + 1}`;
  });

  // Assure l'unicité des noms de colonnes
  const used = new Map();
  const headers = rawHeaders.map((header) => {
    const count = used.get(header) ?? 0;
    used.set(header, count + 1);
    return count === 0 ? header : `${header}_${count + 1}`;
  });

  return rows.slice(1).map((row) => {
    const obj = {};
    for (let i = 0; i < headers.length; i += 1) {
      obj[headers[i]] = row[i] ?? '';
    }
    return obj;
  });
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function serializeToCsv(data) {
  if (data === null || data === undefined) {
    return '';
  }

  // Tableau d'objets (cas standard JSON/YAML -> CSV)
  if (Array.isArray(data)) {
    if (data.length === 0) {
      return '';
    }

    if (data.every((item) => isPlainObject(item))) {
      const headers = [];
      const headerSet = new Set();
      for (const item of data) {
        for (const key of Object.keys(item)) {
          if (!headerSet.has(key)) {
            headerSet.add(key);
            headers.push(key);
          }
        }
      }

      const lines = [headers.map(escapeCsvCell).join(',')];
      for (const item of data) {
        lines.push(headers.map((header) => escapeCsvCell(item[header])).join(','));
      }
      return `${lines.join('\n')}\n`;
    }

    if (data.every((item) => Array.isArray(item))) {
      return `${data.map((row) => row.map(escapeCsvCell).join(',')).join('\n')}\n`;
    }

    const lines = ['value', ...data.map((item) => escapeCsvCell(item))];
    return `${lines.join('\n')}\n`;
  }

  // Objet unique -> 1 ligne de données
  if (isPlainObject(data)) {
    const headers = Object.keys(data);
    const values = headers.map((key) => escapeCsvCell(data[key]));
    return `${headers.map(escapeCsvCell).join(',')}\n${values.join(',')}\n`;
  }

  // Valeur primitive
  return `value\n${escapeCsvCell(data)}\n`;
}

function createBadInputError(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

/**
 * Convertit des fichiers de données structurées (json, csv, yaml, yml)
 * vers json, csv ou yaml.
 */
export async function convertData(inputPath, inputExt, targetFormat) {
  const rawContent = await fs.readFile(inputPath, 'utf8');
  let parsed;

  try {
    if (inputExt === 'json') {
      parsed = JSON.parse(stripBom(rawContent));
    } else if (inputExt === 'yaml' || inputExt === 'yml') {
      parsed = yamlLoad(stripBom(rawContent));
    } else if (inputExt === 'csv') {
      parsed = parseCsvToObjects(rawContent);
    } else {
      throw createBadInputError(`Format de données source non supporté : ${inputExt}`);
    }
  } catch (err) {
    if (err.status) throw err;
    throw createBadInputError(`Fichier ${inputExt.toUpperCase()} invalide : ${err.message}`);
  }

  if (targetFormat === 'json') {
    return Buffer.from(`${JSON.stringify(parsed ?? null, null, 2)}\n`, 'utf8');
  }

  if (targetFormat === 'yaml') {
    return Buffer.from(
      yamlDump(parsed ?? null, {
        indent: 2,
        lineWidth: 120,
        noRefs: true,
      }),
      'utf8',
    );
  }

  if (targetFormat === 'csv') {
    return Buffer.from(serializeToCsv(parsed), 'utf8');
  }

  throw createBadInputError(`Format de données cible non supporté : ${targetFormat}`);
}
