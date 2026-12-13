import fs from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { XMLBuilder, XMLParser, XMLValidator } from 'fast-xml-parser';
import { dump as yamlDump, load as yamlLoad } from 'js-yaml';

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

function deduplicateHeaders(rawHeaders) {
  const used = new Map();
  return rawHeaders.map((header, idx) => {
    const base = String(header ?? '').trim() || `column_${idx + 1}`;
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

function parseCsvToObjects(rawText) {
  const rows = parseCsvRows(rawText);
  if (rows.length === 0) {
    return [];
  }

  const headers = deduplicateHeaders(rows[0]);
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

/**
 * Déballe une enveloppe XML simple (ex: { root: { item: [...] } }) pour les exports tabulaires (CSV/XLSX).
 */
function unwrapTabularData(data) {
  let current = data;
  for (let depth = 0; depth < 2; depth += 1) {
    if (isPlainObject(current)) {
      const keys = Object.keys(current);
      if (keys.length === 1) {
        const inner = current[keys[0]];
        if (Array.isArray(inner) || isPlainObject(inner)) {
          current = inner;
          continue;
        }
      }
    }
    break;
  }
  return current;
}

function toTabularMatrix(rawData) {
  const data = unwrapTabularData(rawData);

  if (data === null || data === undefined) {
    return { headers: [], rows: [] };
  }

  if (Array.isArray(data)) {
    if (data.length === 0) {
      return { headers: [], rows: [] };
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

      const rows = data.map((item) => headers.map((header) => item[header] ?? ''));
      return { headers, rows };
    }

    if (data.every((item) => Array.isArray(item))) {
      const maxCols = Math.max(...data.map((row) => row.length));
      const headers = Array.from({ length: maxCols }, (_, i) => `column_${i + 1}`);
      return { headers, rows: data };
    }

    return {
      headers: ['value'],
      rows: data.map((item) => [item]),
    };
  }

  if (isPlainObject(data)) {
    const headers = Object.keys(data);
    const row = headers.map((key) => data[key] ?? '');
    return { headers, rows: [row] };
  }

  return { headers: ['value'], rows: [[data]] };
}

function serializeToCsv(data) {
  if (data === null || data === undefined) {
    return '';
  }

  // Cas spécial : tableau de tableaux sans en-têtes synthétiques
  if (Array.isArray(data) && data.length > 0 && data.every((item) => Array.isArray(item))) {
    return `${data.map((row) => row.map(escapeCsvCell).join(',')).join('\n')}\n`;
  }

  const { headers, rows } = toTabularMatrix(data);
  if (headers.length === 0) {
    return '';
  }

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

function sanitizeXmlKey(key) {
  const cleaned = String(key ?? 'field')
    .trim()
    .replace(/[^a-zA-Z0-9_.-]/g, '_');
  if (!cleaned || /^[0-9.-]/.test(cleaned)) {
    return `_${cleaned || 'field'}`;
  }
  return cleaned;
}

function sanitizeForXml(value) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForXml(item));
  }
  if (isPlainObject(value)) {
    const result = {};
    for (const [k, v] of Object.entries(value)) {
      const safeKey = k.startsWith('@_') ? `@_${sanitizeXmlKey(k.slice(2))}` : sanitizeXmlKey(k);
      result[safeKey] = sanitizeForXml(v);
    }
    return result;
  }
  return value === undefined ? '' : value;
}

function parseXmlContent(rawText) {
  const cleaned = stripBom(rawText).trim();
  if (!cleaned) {
    return {};
  }

  const validation = XMLValidator.validate(cleaned);
  if (validation !== true) {
    const errMsg = validation?.err?.msg || 'Syntaxe XML invalide';
    throw createBadInputError(`Fichier XML invalide : ${errMsg}`);
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    trimValues: true,
    parseTagValue: true,
  });

  const parsed = parser.parse(cleaned);
  if (isPlainObject(parsed) && Object.hasOwn(parsed, '?xml')) {
    const copy = { ...parsed };
    delete copy['?xml'];
    return copy;
  }
  return parsed;
}

function serializeToXml(data) {
  const sanitized = sanitizeForXml(data);
  let rootObj;

  if (Array.isArray(sanitized)) {
    rootObj = { root: { item: sanitized } };
  } else if (isPlainObject(sanitized)) {
    const keys = Object.keys(sanitized);
    rootObj = keys.length === 1 ? sanitized : { root: sanitized };
  } else {
    rootObj = { root: { value: sanitized ?? '' } };
  }

  const builder = new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    format: true,
    indentBy: '  ',
    suppressEmptyNode: false,
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n${builder.build(rootObj)}`;
}

function normalizeExcelCellValue(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text ?? '').join('');
    }
    if (Object.hasOwn(value, 'result')) {
      return normalizeExcelCellValue(value.result);
    }
    if (Object.hasOwn(value, 'text')) {
      return String(value.text ?? '');
    }
    if (Object.hasOwn(value, 'hyperlink')) {
      return String(value.hyperlink ?? '');
    }
    return JSON.stringify(value);
  }
  return value;
}

async function parseXlsxFile(inputPath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(inputPath);

  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount === 0) {
    return [];
  }

  const rawRows = [];
  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const values = [];
    for (let col = 1; col <= row.cellCount; col += 1) {
      values.push(normalizeExcelCellValue(row.getCell(col).value));
    }
    if (values.some((v) => String(v).trim() !== '')) {
      rawRows.push(values);
    }
  });

  if (rawRows.length === 0) {
    return [];
  }

  const headers = deduplicateHeaders(rawRows[0]);
  return rawRows.slice(1).map((row) => {
    const obj = {};
    for (let i = 0; i < headers.length; i += 1) {
      obj[headers[i]] = row[i] ?? '';
    }
    return obj;
  });
}

async function serializeToXlsx(data) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sift';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Data');
  const { headers, rows } = toTabularMatrix(data);

  if (headers.length > 0) {
    const headerRow = worksheet.addRow(headers);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' },
    };

    for (const row of rows) {
      worksheet.addRow(
        row.map((cell) => {
          if (cell === null || cell === undefined) return '';
          if (typeof cell === 'object') return JSON.stringify(cell);
          return cell;
        }),
      );
    }

    worksheet.columns.forEach((column, idx) => {
      const headerLen = String(headers[idx] ?? '').length;
      const maxCellLen = rows.reduce(
        (max, row) => Math.max(max, String(row[idx] ?? '').length),
        headerLen,
      );
      column.width = Math.min(45, Math.max(12, maxCellLen + 3));
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function createBadInputError(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

/**
 * Convertit des fichiers de données structurées (json, csv, yaml, yml, xml, xlsx)
 * vers json, csv, yaml, xml ou xlsx.
 */
export async function convertData(inputPath, inputExt, targetFormat) {
  let parsed;

  try {
    if (inputExt === 'xlsx') {
      parsed = await parseXlsxFile(inputPath);
    } else {
      const rawContent = await fs.readFile(inputPath, 'utf8');
      if (inputExt === 'json') {
        parsed = JSON.parse(stripBom(rawContent));
      } else if (inputExt === 'yaml' || inputExt === 'yml') {
        parsed = yamlLoad(stripBom(rawContent));
      } else if (inputExt === 'csv') {
        parsed = parseCsvToObjects(rawContent);
      } else if (inputExt === 'xml') {
        parsed = parseXmlContent(rawContent);
      } else {
        throw createBadInputError(`Format de données source non supporté : ${inputExt}`);
      }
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

  if (targetFormat === 'xml') {
    return Buffer.from(serializeToXml(parsed), 'utf8');
  }

  if (targetFormat === 'xlsx') {
    return serializeToXlsx(parsed);
  }

  throw createBadInputError(`Format de données cible non supporté : ${targetFormat}`);
}
