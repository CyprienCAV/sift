import fs from 'node:fs/promises';
import { PDFDocument, PDFName } from 'pdf-lib';
import { appendImageToPdfDocument } from './image.converter.js';

function stripPdfMetadata(pdfDoc) {
  pdfDoc.setTitle('');
  pdfDoc.setAuthor('');
  pdfDoc.setSubject('');
  pdfDoc.setKeywords([]);
  pdfDoc.setProducer('');
  pdfDoc.setCreator('');
  pdfDoc.catalog.delete(PDFName.of('Metadata'));
}

async function loadPdfSafely(inputPath) {
  try {
    const rawBytes = await fs.readFile(inputPath);
    return await PDFDocument.load(rawBytes, { ignoreEncryption: false });
  } catch (err) {
    const badPdfError = new Error(`Fichier PDF illisible, chiffré ou corrompu : ${err.message}`);
    badPdfError.status = 400;
    throw badPdfError;
  }
}

/**
 * Optimise / compresse légèrement un fichier PDF via pdf-lib
 * (useObjectStreams: true et suppression des métadonnées si stripMetadata=true).
 */
export async function optimizePdf(inputPath, { stripMetadata = true } = {}) {
  const pdfDoc = await loadPdfSafely(inputPath);

  if (stripMetadata) {
    stripPdfMetadata(pdfDoc);
  }

  const optimizedBytes = await pdfDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });
  return Buffer.from(optimizedBytes);
}

/**
 * Fusionne plusieurs fichiers PDF (et éventuellement des images) en un seul PDF optimisé.
 */
export async function mergeToSinglePdf(
  entries,
  { quality = 80, maxWidth = null, maxHeight = null, stripMetadata = true } = {},
) {
  const mergedDoc = await PDFDocument.create();

  for (const entry of entries) {
    if (entry.inputExt === 'pdf') {
      const sourcePdf = await loadPdfSafely(entry.path);
      const copiedPages = await mergedDoc.copyPages(sourcePdf, sourcePdf.getPageIndices());
      for (const page of copiedPages) {
        mergedDoc.addPage(page);
      }
    } else if (entry.category === 'image') {
      await appendImageToPdfDocument(mergedDoc, entry.path, {
        quality,
        maxWidth,
        maxHeight,
      });
    } else {
      const err = new Error(
        `La fusion PDF ne prend en charge que les fichiers PDF et images (reçu : .${entry.inputExt}).`,
      );
      err.status = 400;
      throw err;
    }
  }

  if (stripMetadata) {
    stripPdfMetadata(mergedDoc);
  }

  const pdfBytes = await mergedDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
  });
  return Buffer.from(pdfBytes);
}
