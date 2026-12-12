import { Jimp, JimpMime } from 'jimp';
import { PDFDocument } from 'pdf-lib';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 24;

const FORMAT_TO_MIME = {
  png: JimpMime.png,
  jpg: JimpMime.jpeg,
  jpeg: JimpMime.jpeg,
  bmp: JimpMime.bmp,
  tiff: JimpMime.tiff,
};

function flattenOnWhite(image) {
  const canvas = new Jimp({
    width: image.width,
    height: image.height,
    color: 0xffffffff,
  });
  canvas.composite(image, 0, 0);
  return canvas;
}

async function readImageSafely(inputPath) {
  try {
    return await Jimp.read(inputPath);
  } catch (err) {
    const badFileError = new Error(`Image illisible ou corrompue : ${err.message}`);
    badFileError.status = 400;
    throw badFileError;
  }
}

/**
 * Convertit une image vers un autre format image (png, jpg, jpeg, bmp, tiff)
 * ou vers un fichier PDF (1 page).
 */
export async function convertImage(inputPath, targetFormat, quality = 80) {
  if (targetFormat === 'pdf') {
    return convertImagesToPdf([inputPath], quality);
  }

  const mime = FORMAT_TO_MIME[targetFormat];
  if (!mime) {
    const err = new Error(`Format image cible non supporté : ${targetFormat}`);
    err.status = 400;
    throw err;
  }

  const image = await readImageSafely(inputPath);

  if (targetFormat === 'jpg' || targetFormat === 'jpeg') {
    const flattened = flattenOnWhite(image);
    return flattened.getBuffer(JimpMime.jpeg, { quality });
  }

  if (targetFormat === 'bmp') {
    const flattened = flattenOnWhite(image);
    return flattened.getBuffer(JimpMime.bmp);
  }

  return image.getBuffer(mime);
}

/**
 * Convertit et fusionne une ou plusieurs images en un seul document PDF
 * (une image par page, orientée portrait ou paysage selon le ratio).
 */
export async function convertImagesToPdf(inputPaths, quality = 80) {
  const pdfDoc = await PDFDocument.create();

  for (const inputPath of inputPaths) {
    const image = await readImageSafely(inputPath);
    let embeddedImage;

    if (quality >= 100) {
      const pngBuffer = await image.getBuffer(JimpMime.png);
      embeddedImage = await pdfDoc.embedPng(pngBuffer);
    } else {
      const flattened = flattenOnWhite(image);
      const jpegBuffer = await flattened.getBuffer(JimpMime.jpeg, { quality });
      embeddedImage = await pdfDoc.embedJpg(jpegBuffer);
    }

    const isLandscape = image.width > image.height;
    const pageWidth = isLandscape ? A4_HEIGHT : A4_WIDTH;
    const pageHeight = isLandscape ? A4_WIDTH : A4_HEIGHT;
    const page = pdfDoc.addPage([pageWidth, pageHeight]);

    const maxWidth = pageWidth - PAGE_MARGIN * 2;
    const maxHeight = pageHeight - PAGE_MARGIN * 2;
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);

    const drawWidth = image.width * scale;
    const drawHeight = image.height * scale;
    const x = (pageWidth - drawWidth) / 2;
    const y = (pageHeight - drawHeight) / 2;

    page.drawImage(embeddedImage, {
      x,
      y,
      width: drawWidth,
      height: drawHeight,
    });
  }

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
