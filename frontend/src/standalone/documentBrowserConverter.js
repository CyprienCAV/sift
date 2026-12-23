import { marked } from 'marked';
import { PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib';
import { getExtension, renderImageBytesForPdf } from './imageBrowserConverter.js';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const IMAGE_MARGIN = 24;
const TEXT_MARGIN = 48;
const FONT_SIZE = 11;
const LINE_HEIGHT = 16;

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function wrapHtmlDocument(title, bodyHtml) {
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; max-width: 780px; margin: 40px auto; padding: 0 20px; color: #0f172a; }
    pre { background: #f8fafc; padding: 14px; border-radius: 8px; overflow-x: auto; border: 1px solid #e2e8f0; }
    code { font-family: ui-monospace, SFMono-Regular, monospace; }
    blockquote { border-left: 3px solid #2563eb; margin: 16px 0; padding-left: 14px; color: #475569; }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function htmlToPlainText(htmlString) {
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlString, 'text/html');
    const styleAndScripts = doc.querySelectorAll('script, style');
    styleAndScripts.forEach((node) => node.remove());
    return (doc.body?.textContent || '').replace(/\r\n/g, '\n').trim();
  }
  return String(htmlString || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/(p|div|h[1-6]|li|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();
}

/**
 * Normalise le texte pour l'encodage WinAnsi utilisé par les polices PDF standard (Helvetica).
 */
function sanitizeForWinAnsi(text) {
  const normalized = String(text || '')
    .replaceAll('\r\n', '\n')
    .replaceAll('\r', '\n')
    .replaceAll('\t', '  ')
    .replaceAll('œ', 'oe')
    .replaceAll('Œ', 'OE')
    .replaceAll('—', '-')
    .replaceAll('–', '-')
    .replaceAll('…', '...')
    .replaceAll('‘', "'")
    .replaceAll('’', "'")
    .replaceAll('“', '"')
    .replaceAll('”', '"')
    .replaceAll('\u00a0', ' ');

  return Array.from(normalized)
    .map((ch) => {
      const code = ch.codePointAt(0);
      if (code === 0x0a || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
        return ch;
      }
      return '?';
    })
    .join('');
}

function stripPdfMetadata(pdfDoc) {
  pdfDoc.setTitle('');
  pdfDoc.setAuthor('');
  pdfDoc.setSubject('');
  pdfDoc.setKeywords([]);
  pdfDoc.setProducer('');
  pdfDoc.setCreator('');
  pdfDoc.catalog.delete(PDFName.of('Metadata'));
}

async function createPdfFromPlainText(text, { stripMetadata = true } = {}) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const safeText = sanitizeForWinAnsi(text);
  const maxWidth = A4_WIDTH - TEXT_MARGIN * 2;

  const lines = [];
  for (const rawLine of safeText.split('\n')) {
    if (!rawLine.trim()) {
      lines.push('');
      continue;
    }

    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, FONT_SIZE) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }

  let page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  let cursorY = A4_HEIGHT - TEXT_MARGIN;

  for (const line of lines) {
    if (cursorY < TEXT_MARGIN) {
      page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
      cursorY = A4_HEIGHT - TEXT_MARGIN;
    }
    if (line.length > 0) {
      page.drawText(line, {
        x: TEXT_MARGIN,
        y: cursorY,
        size: FONT_SIZE,
        font,
        color: rgb(0.06, 0.09, 0.16),
      });
    }
    cursorY -= LINE_HEIGHT;
  }

  if (stripMetadata) {
    stripPdfMetadata(pdfDoc);
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

async function appendImageFileToPdf(pdfDoc, file, options) {
  const rendered = await renderImageBytesForPdf(file, options);
  const embedded =
    rendered.kind === 'png'
      ? await pdfDoc.embedPng(rendered.bytes)
      : await pdfDoc.embedJpg(rendered.bytes);

  const isLandscape = rendered.width > rendered.height;
  const pageWidth = isLandscape ? A4_HEIGHT : A4_WIDTH;
  const pageHeight = isLandscape ? A4_WIDTH : A4_HEIGHT;
  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const availW = pageWidth - IMAGE_MARGIN * 2;
  const availH = pageHeight - IMAGE_MARGIN * 2;
  const scale = Math.min(availW / rendered.width, availH / rendered.height, 1);

  const drawW = rendered.width * scale;
  const drawH = rendered.height * scale;
  page.drawImage(embedded, {
    x: (pageWidth - drawW) / 2,
    y: (pageHeight - drawH) / 2,
    width: drawW,
    height: drawH,
  });
}

async function appendPdfFileToPdf(targetDoc, file) {
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  let srcDoc;
  try {
    srcDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
  } catch (err) {
    throw new Error(`Fichier PDF illisible (${file.name}) : ${err.message}`);
  }
  const indices = srcDoc.getPageIndices();
  const copiedPages = await targetDoc.copyPages(srcDoc, indices);
  for (const page of copiedPages) {
    targetDoc.addPage(page);
  }
}

/**
 * Fusionne plusieurs images et/ou fichiers PDF en un seul PDF optimisé dans le navigateur.
 */
export async function mergeFilesToSinglePdfInBrowser(
  files,
  { quality = 80, maxWidth = null, maxHeight = null, stripMetadata = true } = {},
) {
  const mergedDoc = await PDFDocument.create();

  for (const file of files) {
    const ext = getExtension(file.name);
    if (ext === 'pdf') {
      await appendPdfFileToPdf(mergedDoc, file);
    } else if (IMAGE_EXTENSIONS.has(ext)) {
      await appendImageFileToPdf(mergedDoc, file, { quality, maxWidth, maxHeight });
    } else {
      throw new Error(`Le fichier "${file.name}" ne peut pas être fusionné dans un PDF.`);
    }
  }

  if (stripMetadata) {
    stripPdfMetadata(mergedDoc);
  }

  const pdfBytes = await mergedDoc.save({ useObjectStreams: true });
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

/**
 * Convertit un document (txt, md, html, pdf) ou une image vers txt, html ou pdf.
 */
export async function convertDocumentInBrowser(
  file,
  targetFormat,
  { quality = 80, maxWidth = null, maxHeight = null, stripMetadata = true } = {},
) {
  const inputExt = getExtension(file.name);
  const resolvedExt = targetFormat === 'same' ? inputExt : String(targetFormat).toLowerCase();

  // Image unique -> PDF
  if (IMAGE_EXTENSIONS.has(inputExt) && resolvedExt === 'pdf') {
    const blob = await mergeFilesToSinglePdfInBrowser([file], {
      quality,
      maxWidth,
      maxHeight,
      stripMetadata,
    });
    return { blob, outputExt: 'pdf', mimeType: 'application/pdf' };
  }

  // PDF -> PDF (optimisation + purge métadonnées)
  if (inputExt === 'pdf') {
    if (resolvedExt !== 'pdf') {
      throw new Error('En mode navigateur, les fichiers PDF peuvent être optimisés ou fusionnés en PDF.');
    }
    const blob = await mergeFilesToSinglePdfInBrowser([file], {
      quality,
      maxWidth,
      maxHeight,
      stripMetadata,
    });
    return { blob, outputExt: 'pdf', mimeType: 'application/pdf' };
  }

  const rawText = await file.text();
  const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Document Sift';

  let plainText = rawText;
  let htmlBody = '';

  if (inputExt === 'md') {
    htmlBody = String(marked.parse(rawText));
    plainText = htmlToPlainText(htmlBody);
  } else if (inputExt === 'html') {
    htmlBody = rawText;
    plainText = htmlToPlainText(rawText);
  } else {
    // txt
    plainText = rawText;
    htmlBody = `<pre>${escapeHtml(rawText)}</pre>`;
  }

  if (resolvedExt === 'txt') {
    return {
      blob: new Blob([plainText], { type: 'text/plain;charset=utf-8' }),
      outputExt: 'txt',
      mimeType: 'text/plain;charset=utf-8',
    };
  }

  if (resolvedExt === 'html') {
    const fullHtml =
      inputExt === 'html' && /<html[\s>]/i.test(rawText)
        ? rawText
        : wrapHtmlDocument(baseTitle, htmlBody);
    return {
      blob: new Blob([fullHtml], { type: 'text/html;charset=utf-8' }),
      outputExt: 'html',
      mimeType: 'text/html;charset=utf-8',
    };
  }

  if (resolvedExt === 'pdf') {
    const blob = await createPdfFromPlainText(plainText, { stripMetadata });
    return {
      blob,
      outputExt: 'pdf',
      mimeType: 'application/pdf',
    };
  }

  throw new Error(`Format document cible non supporté : .${resolvedExt}`);
}
