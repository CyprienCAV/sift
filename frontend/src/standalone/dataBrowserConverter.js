import * as yaml from 'js-yaml';
import { getExtension } from './imageBrowserConverter.js';

function detectCsvDelimiter(text) {
  const firstLine = String(text || '').split(/\r?\n/).find((line) => line.trim().length > 0) || '';
  const commas = (firstLine.match(/,/g) || []).length;
  const semicolons = (firstLine.match(/;/g) || []).length;
  return semicolons > commas ? ';' : ',';
}

function parseCsvRows(text, delimiter) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseCsvToRecords(text) {
  const trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) return [];

  const delimiter = detectCsvDelimiter(trimmed);
  const rows = parseCsvRows(trimmed, delimiter);
  if (rows.length === 0) return [];

  const headers = rows[0].map((h, idx) => h.trim() || `col_${idx + 1}`);
  if (rows.length === 1) {
    return [Object.fromEntries(headers.map((h) => [h, '']))];
  }

  return rows.slice(1).map((values) => {
    const obj = {};
    headers.forEach((header, idx) => {
      obj[header] = values[idx] !== undefined ? values[idx].trim() : '';
    });
    return obj;
  });
}

function escapeCsvCell(value, delimiter = ',') {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function normalizeToRecordArray(data) {
  if (Array.isArray(data)) {
    if (data.length === 0) return [];
    if (data.every((item) => item && typeof item === 'object' && !Array.isArray(item))) {
      return data;
    }
    return data.map((value, index) => ({ index, value }));
  }

  if (data && typeof data === 'object') {
    const keys = Object.keys(data);
    if (keys.length === 1 && Array.isArray(data[keys[0]])) {
      return normalizeToRecordArray(data[keys[0]]);
    }
    return [data];
  }

  return [{ value: data }];
}

function serializeToCsv(data) {
  const records = normalizeToRecordArray(data);
  if (records.length === 0) return '';

  const headerSet = new Set();
  for (const rec of records) {
    for (const key of Object.keys(rec)) {
      headerSet.add(key);
    }
  }
  const headers = Array.from(headerSet);
  const lines = [headers.map((h) => escapeCsvCell(h)).join(',')];

  for (const rec of records) {
    lines.push(headers.map((h) => escapeCsvCell(rec[h])).join(','));
  }

  return `${lines.join('\n')}\n`;
}

function coercePrimitive(text) {
  const trimmed = text.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}

function xmlNodeToJs(node) {
  const obj = {};
  if (node.attributes && node.attributes.length > 0) {
    for (const attr of Array.from(node.attributes)) {
      obj[`@${attr.name}`] = coercePrimitive(attr.value);
    }
  }

  const elementChildren = Array.from(node.childNodes).filter((child) => child.nodeType === 1);
  if (elementChildren.length === 0) {
    const text = (node.textContent || '').trim();
    if (Object.keys(obj).length === 0) {
      return text ? coercePrimitive(text) : '';
    }
    if (text) obj['#text'] = coercePrimitive(text);
    return obj;
  }

  for (const child of elementChildren) {
    const key = child.nodeName;
    const val = xmlNodeToJs(child);
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      if (!Array.isArray(obj[key])) {
        obj[key] = [obj[key]];
      }
      obj[key].push(val);
    } else {
      obj[key] = val;
    }
  }

  return obj;
}

function parseXmlText(text) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, 'application/xml');
  const errorNode = doc.querySelector('parsererror');
  if (errorNode) {
    throw new Error('Fichier XML invalide ou mal formé.');
  }
  const root = doc.documentElement;
  if (!root) return {};

  const parsedRoot = xmlNodeToJs(root);
  if (
    parsedRoot &&
    typeof parsedRoot === 'object' &&
    !Array.isArray(parsedRoot) &&
    Object.keys(parsedRoot).length === 1
  ) {
    const onlyKey = Object.keys(parsedRoot)[0];
    if (Array.isArray(parsedRoot[onlyKey])) {
      return parsedRoot[onlyKey];
    }
  }
  return { [root.nodeName]: parsedRoot };
}

function sanitizeXmlTag(name, fallback = 'item') {
  const cleaned = String(name || '')
    .replace(/^[^A-Za-z_]+/, '')
    .replace(/[^A-Za-z0-9_.-]/g, '_');
  return cleaned || fallback;
}

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function jsToXmlNode(tagName, value, indent = 0) {
  const pad = '  '.repeat(indent);
  const safeTag = sanitizeXmlTag(tagName);

  if (value === null || value === undefined) {
    return `${pad}<${safeTag} />`;
  }

  if (Array.isArray(value)) {
    const itemTag = safeTag.endsWith('s') && safeTag.length > 1 ? safeTag.slice(0, -1) : 'item';
    const children = value.map((entry) => jsToXmlNode(itemTag, entry, indent + 1)).join('\n');
    return `${pad}<${safeTag}>\n${children}\n${pad}</${safeTag}>`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) return `${pad}<${safeTag} />`;
    const children = entries
      .map(([k, v]) => jsToXmlNode(k.replace(/^@/, ''), v, indent + 1))
      .join('\n');
    return `${pad}<${safeTag}>\n${children}\n${pad}</${safeTag}>`;
  }

  return `${pad}<${safeTag}>${escapeXml(value)}</${safeTag}>`;
}

function serializeToXml(data) {
  if (Array.isArray(data)) {
    const items = data.map((entry) => jsToXmlNode('item', entry, 1)).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<items>\n${items}\n</items>\n`;
  }

  if (data && typeof data === 'object') {
    const keys = Object.keys(data);
    if (keys.length === 1) {
      return `<?xml version="1.0" encoding="UTF-8"?>\n${jsToXmlNode(keys[0], data[keys[0]], 0)}\n`;
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n${jsToXmlNode('root', data, 0)}\n`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n${jsToXmlNode('root', data, 0)}\n`;
}

function parseDataInput(text, ext) {
  if (ext === 'json') {
    try {
      return JSON.parse(text);
    } catch (err) {
      throw new Error(`Fichier JSON invalide : ${err.message}`);
    }
  }
  if (ext === 'csv') {
    return parseCsvToRecords(text);
  }
  if (ext === 'yaml' || ext === 'yml') {
    try {
      return yaml.load(text);
    } catch (err) {
      throw new Error(`Fichier YAML invalide : ${err.message}`);
    }
  }
  if (ext === 'xml') {
    return parseXmlText(text);
  }
  throw new Error(`Format de données source non supporté : .${ext}`);
}

/**
 * Convertit des données structurées (json, csv, yaml, yml, xml) 100 % dans le navigateur.
 */
export async function convertDataInBrowser(file, targetFormat) {
  const inputExt = getExtension(file.name);
  const rawTarget = targetFormat === 'same' ? inputExt : String(targetFormat).toLowerCase();
  const resolvedExt = rawTarget === 'yml' ? 'yaml' : rawTarget;

  const text = await file.text();
  const parsed = parseDataInput(text, inputExt);

  if (resolvedExt === 'json') {
    const out = `${JSON.stringify(parsed, null, 2)}\n`;
    return {
      blob: new Blob([out], { type: 'application/json;charset=utf-8' }),
      outputExt: 'json',
      mimeType: 'application/json;charset=utf-8',
    };
  }

  if (resolvedExt === 'csv') {
    const out = serializeToCsv(parsed);
    return {
      blob: new Blob([out], { type: 'text/csv;charset=utf-8' }),
      outputExt: 'csv',
      mimeType: 'text/csv;charset=utf-8',
    };
  }

  if (resolvedExt === 'yaml') {
    const out = yaml.dump(parsed, { noRefs: true, lineWidth: 120 });
    return {
      blob: new Blob([out], { type: 'application/x-yaml;charset=utf-8' }),
      outputExt: 'yaml',
      mimeType: 'application/x-yaml;charset=utf-8',
    };
  }

  if (resolvedExt === 'xml') {
    const out = serializeToXml(parsed);
    return {
      blob: new Blob([out], { type: 'application/xml;charset=utf-8' }),
      outputExt: 'xml',
      mimeType: 'application/xml;charset=utf-8',
    };
  }

  throw new Error(`Format de données cible non supporté : .${resolvedExt}`);
}
