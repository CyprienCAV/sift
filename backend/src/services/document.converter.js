import fs from 'node:fs/promises';
import path from 'node:path';
import { marked } from 'marked';
import mammoth from 'mammoth';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 50;

const HTML_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  euro: '€',
  copy: '©',
  reg: '®',
  trade: '™',
  bull: '•',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  ccedil: 'ç',
  ugrave: 'ù',
  ucirc: 'û',
  uuml: 'ü',
  ocirc: 'ô',
  ouml: 'ö',
  icirc: 'î',
  iuml: 'ï',
  oelig: 'œ',
  Eacute: 'É',
  Egrave: 'È',
  Ecirc: 'Ê',
  Agrave: 'À',
  Acirc: 'Â',
  Ccedil: 'Ç',
  Ugrave: 'Ù',
  Ocirc: 'Ô',
  OElig: 'Œ',
};

const UNICODE_REPLACEMENTS = new Map([
  ['\u00A0', ' '],
  ['\u202F', ' '],
  ['\u2009', ' '],
  ['\u200B', ''],
  ['\uFEFF', ''],
  ['\r', ''],
  ['\t', '    '],
  ['→', '->'],
  ['←', '<-'],
  ['⇒', '=>'],
  ['⇐', '<='],
  ['≤', '<='],
  ['≥', '>='],
  ['≠', '!='],
  ['✓', '[x]'],
  ['✔', '[x]'],
  ['✗', '[ ]'],
  ['✘', '[ ]'],
  ['●', '•'],
  ['◦', '-'],
  ['▪', '-'],
]);

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function decodeHtmlEntities(input) {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return HTML_ENTITIES[entity] ?? match;
  });
}

function stripNonContentHtml(html) {
  let content = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  const bodyMatch = content.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    content = bodyMatch[1];
  }

  return content;
}

function htmlToPlainText(html) {
  const cleaned = stripNonContentHtml(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|pre|section|article|header|footer)>/gi, '\n\n')
    .replace(/<\/(td|th)>/gi, '\t')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(cleaned)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function wrapHtmlDocument(bodyHtml, title = 'Document Sift') {
  const safeTitle = escapeHtml(title);
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.6;
      color: #1f2937;
      max-width: 820px;
      margin: 2rem auto;
      padding: 0 1.25rem;
    }
    pre, code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: #f3f4f6;
      border-radius: 4px;
    }
    code { padding: 0.15rem 0.35rem; }
    pre { padding: 1rem; overflow-x: auto; }
    pre code { padding: 0; background: transparent; }
    blockquote {
      border-left: 4px solid #d1d5db;
      margin-left: 0;
      padding-left: 1rem;
      color: #4b5563;
    }
    table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
    th, td { border: 1px solid #d1d5db; padding: 0.5rem 0.75rem; text-align: left; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>
`;
}

function textToHtmlBody(plainText) {
  const normalized = plainText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '  <p></p>';
  }

  return normalized
    .split(/\n{2,}/)
    .map((paragraph) => `  <p>${escapeHtml(paragraph).replace(/\n/g, '<br>\n')}</p>`)
    .join('\n');
}

function htmlToPdfBlocks(html) {
  const content = stripNonContentHtml(html);
  const blocks = [];
  const blockRegex = /<(h[1-6]|p|li|pre|blockquote|tr)\b[^>]*>([\s\S]*?)<\/\1>/gi;

  let match;
  while ((match = blockRegex.exec(content)) !== null) {
    const tag = match[1].toLowerCase();
    const inner = match[2]
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(td|th)>/gi, ' | ')
      .replace(/<[^>]+>/g, '');
    const text = decodeHtmlEntities(inner)
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, tag === 'pre' ? (m) => m : ' ')
      .trim();

    if (!text) continue;

    if (tag === 'h1') {
      blocks.push({ type: 'h1', text });
    } else if (tag === 'h2') {
      blocks.push({ type: 'h2', text });
    } else if (tag.startsWith('h')) {
      blocks.push({ type: 'h3', text });
    } else if (tag === 'li') {
      blocks.push({ type: 'li', text: `• ${text}` });
    } else if (tag === 'pre') {
      blocks.push({ type: 'code', text });
    } else {
      blocks.push({ type: 'p', text });
    }
  }

  if (blocks.length === 0) {
    const fallback = htmlToPlainText(html);
    return plainTextToPdfBlocks(fallback);
  }

  return blocks;
}

function plainTextToPdfBlocks(plainText) {
  const normalized = plainText.replace(/\r\n/g, '\n');
  if (!normalized.trim()) {
    return [{ type: 'p', text: '' }];
  }

  return normalized.split(/\n{2,}/).map((paragraph) => ({
    type: 'p',
    text: paragraph.trim(),
  }));
}

function createWinAnsiSanitizer(font) {
  const charCache = new Map();

  return function sanitize(text) {
    let preNormalized = '';
    for (const ch of text) {
      const mapped = UNICODE_REPLACEMENTS.get(ch);
      preNormalized += mapped !== undefined ? mapped : ch;
    }

    let safe = '';
    for (const ch of preNormalized) {
      const code = ch.codePointAt(0);
      if (code === 10 || (code >= 32 && code <= 126)) {
        safe += ch;
        continue;
      }

      if (charCache.has(ch)) {
        safe += charCache.get(ch);
        continue;
      }

      let replacement = '?';
      try {
        font.encodeText(ch);
        replacement = ch;
      } catch {
        replacement = '?';
      }
      charCache.set(ch, replacement);
      safe += replacement;
    }

    return safe;
  };
}

function wrapLineToWidth(text, font, fontSize, maxWidth) {
  if (!text) return [''];

  const words = text.split(' ');
  const lines = [];
  let currentLine = '';

  const pushLongToken = (token) => {
    let chunk = '';
    for (const ch of token) {
      const candidate = chunk + ch;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        chunk = candidate;
      } else {
        if (chunk) lines.push(chunk);
        chunk = ch;
      }
    }
    return chunk;
  };

  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) {
        lines.push(currentLine);
      }
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        currentLine = word;
      } else {
        currentLine = pushLongToken(word);
      }
    }
  }

  if (currentLine || lines.length === 0) {
    lines.push(currentLine);
  }

  return lines;
}

async function renderBlocksToPdf(blocks) {
  const pdfDoc = await PDFDocument.create();
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const monoFont = await pdfDoc.embedFont(StandardFonts.Courier);

  const sanitize = createWinAnsiSanitizer(regularFont);
  const contentWidth = A4_WIDTH - PAGE_MARGIN * 2;

  let page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  let cursorY = A4_HEIGHT - PAGE_MARGIN;

  const ensureSpace = (neededHeight) => {
    if (cursorY - neededHeight < PAGE_MARGIN) {
      page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
      cursorY = A4_HEIGHT - PAGE_MARGIN;
    }
  };

  const styles = {
    h1: { font: boldFont, size: 18, lineHeight: 24, spaceBefore: 8, spaceAfter: 10, indent: 0, color: rgb(0.08, 0.08, 0.12) },
    h2: { font: boldFont, size: 15, lineHeight: 20, spaceBefore: 6, spaceAfter: 8, indent: 0, color: rgb(0.1, 0.1, 0.15) },
    h3: { font: boldFont, size: 13, lineHeight: 18, spaceBefore: 4, spaceAfter: 6, indent: 0, color: rgb(0.12, 0.12, 0.18) },
    li: { font: regularFont, size: 11, lineHeight: 16, spaceBefore: 0, spaceAfter: 4, indent: 12, color: rgb(0.12, 0.12, 0.12) },
    code: { font: monoFont, size: 9.5, lineHeight: 14, spaceBefore: 2, spaceAfter: 8, indent: 10, color: rgb(0.15, 0.15, 0.2) },
    p: { font: regularFont, size: 11, lineHeight: 16, spaceBefore: 0, spaceAfter: 8, indent: 0, color: rgb(0.12, 0.12, 0.12) },
  };

  for (const block of blocks) {
    const style = styles[block.type] ?? styles.p;
    const safeText = sanitize(block.text ?? '');
    const paragraphs = safeText.split('\n');

    if (cursorY < A4_HEIGHT - PAGE_MARGIN && style.spaceBefore > 0) {
      cursorY -= style.spaceBefore;
    }

    for (const rawLine of paragraphs) {
      const wrapped = wrapLineToWidth(
        rawLine,
        style.font,
        style.size,
        contentWidth - style.indent,
      );

      for (const line of wrapped) {
        ensureSpace(style.lineHeight);
        if (line.length > 0) {
          page.drawText(line, {
            x: PAGE_MARGIN + style.indent,
            y: cursorY - style.size,
            size: style.size,
            font: style.font,
            color: style.color,
          });
        }
        cursorY -= style.lineHeight;
      }
    }

    cursorY -= style.spaceAfter;
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

/**
 * Convertit un document (txt, md, html, docx) vers txt, html ou pdf.
 */
export async function convertDocument(inputPath, inputExt, targetFormat, originalName = 'document') {
  const title = path.parse(originalName).name || 'Document Sift';

  if (inputExt === 'docx') {
    try {
      if (targetFormat === 'txt') {
        const { value } = await mammoth.extractRawText({ path: inputPath });
        return Buffer.from(value ?? '', 'utf8');
      }

      const { value: bodyHtml } = await mammoth.convertToHtml({ path: inputPath });
      if (targetFormat === 'html') {
        return Buffer.from(wrapHtmlDocument(bodyHtml ?? '', title), 'utf8');
      }

      if (targetFormat === 'pdf') {
        const blocks = bodyHtml && bodyHtml.trim()
          ? htmlToPdfBlocks(bodyHtml)
          : plainTextToPdfBlocks((await mammoth.extractRawText({ path: inputPath })).value ?? '');
        return renderBlocksToPdf(blocks);
      }
    } catch (err) {
      const badDocxError = new Error(`Fichier DOCX illisible ou corrompu : ${err.message}`);
      badDocxError.status = 400;
      throw badDocxError;
    }
  }

  const rawContent = await fs.readFile(inputPath, 'utf8');

  if (inputExt === 'txt') {
    if (targetFormat === 'txt') {
      return Buffer.from(rawContent, 'utf8');
    }
    if (targetFormat === 'html') {
      return Buffer.from(wrapHtmlDocument(textToHtmlBody(rawContent), title), 'utf8');
    }
    if (targetFormat === 'pdf') {
      return renderBlocksToPdf(plainTextToPdfBlocks(rawContent));
    }
  }

  if (inputExt === 'md') {
    const renderedHtml = marked.parse(rawContent, { async: false });
    if (targetFormat === 'html') {
      return Buffer.from(wrapHtmlDocument(renderedHtml, title), 'utf8');
    }
    if (targetFormat === 'txt') {
      return Buffer.from(htmlToPlainText(renderedHtml), 'utf8');
    }
    if (targetFormat === 'pdf') {
      return renderBlocksToPdf(htmlToPdfBlocks(renderedHtml));
    }
  }

  if (inputExt === 'html') {
    if (targetFormat === 'html') {
      return Buffer.from(rawContent, 'utf8');
    }
    if (targetFormat === 'txt') {
      return Buffer.from(htmlToPlainText(rawContent), 'utf8');
    }
    if (targetFormat === 'pdf') {
      return renderBlocksToPdf(htmlToPdfBlocks(rawContent));
    }
  }

  throw new Error(`Conversion document non supportée : ${inputExt} -> ${targetFormat}`);
}
