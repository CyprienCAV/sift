import fs from 'node:fs/promises';
import { Jimp, JimpMime } from 'jimp';
import { PDFDocument, PDFName } from 'pdf-lib';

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
 * Redimensionne proportionnellement sans déformation et sans agrandir les petites images.
 */
function resizeProportionally(image, maxWidth, maxHeight) {
  const scaleW = maxWidth && image.width > maxWidth ? maxWidth / image.width : 1;
  const scaleH = maxHeight && image.height > maxHeight ? maxHeight / image.height : 1;
  const scale = Math.min(scaleW, scaleH);

  if (scale < 1) {
    const nextWidth = Math.max(1, Math.round(image.width * scale));
    const nextHeight = Math.max(1, Math.round(image.height * scale));
    image.resize({ w: nextWidth, h: nextHeight });
    return true;
  }

  return false;
}

/**
 * Génère un fichier .ico Windows/favicon multi-résolutions (PNG embarqués) en JavaScript pur.
 * Format binaire ICO : en-tête 6 octets + entrées répertoire 16 octets + payloads PNG.
 */
async function encodeIcoBuffer(sourceImage, maxWidth, maxHeight) {
  const defaultSizes = [16, 32, 48, 256];
  const maxDimensionCap = Math.min(
    256,
    maxWidth || 256,
    maxHeight || 256,
  );

  let sizes = defaultSizes.filter((size) => size <= maxDimensionCap);
  if (sizes.length === 0) {
    sizes = [Math.max(16, maxDimensionCap)];
  }

  const pngFrames = [];
  for (const size of sizes) {
    const squareCanvas = new Jimp({ width: size, height: size, color: 0x00000000 });
    const clone = sourceImage.clone();
    clone.scaleToFit({ w: size, h: size });

    const offsetX = Math.floor((size - clone.width) / 2);
    const offsetY = Math.floor((size - clone.height) / 2);
    squareCanvas.composite(clone, offsetX, offsetY);

    const pngBuffer = await squareCanvas.getBuffer(JimpMime.png);
    pngFrames.push({ size, buffer: Buffer.from(pngBuffer) });
  }

  const headerSize = 6;
  const dirEntrySize = 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved = 0
  header.writeUInt16LE(1, 2); // Type = 1 (ICO)
  header.writeUInt16LE(pngFrames.length, 4); // Image count

  const directory = Buffer.alloc(dirEntrySize * pngFrames.length);
  let offset = headerSize + directory.length;

  pngFrames.forEach((frame, index) => {
    const base = index * dirEntrySize;
    const dimByte = frame.size >= 256 ? 0 : frame.size;
    directory.writeUInt8(dimByte, base + 0); // Width (0 = 256)
    directory.writeUInt8(dimByte, base + 1); // Height (0 = 256)
    directory.writeUInt8(0, base + 2); // Color palette count
    directory.writeUInt8(0, base + 3); // Reserved
    directory.writeUInt16LE(1, base + 4); // Color planes
    directory.writeUInt16LE(32, base + 6); // Bits per pixel
    directory.writeUInt32LE(frame.buffer.length, base + 8); // Payload byte size
    directory.writeUInt32LE(offset, base + 12); // Offset from start of file
    offset += frame.buffer.length;
  });

  return Buffer.concat([header, directory, ...pngFrames.map((frame) => frame.buffer)]);
}

/**
 * Convertit une image vers un autre format (png, jpg, jpeg, bmp, tiff, ico, pdf)
 * avec support du redimensionnement proportionnel (maxWidth/maxHeight),
 * de la compression (quality) et de la suppression des métadonnées EXIF/GPS (stripMetadata).
 */
export async function convertImageWithDetails(
  inputPath,
  targetFormat,
  {
    inputExt = '',
    quality = 80,
    maxWidth = null,
    maxHeight = null,
    stripMetadata = true,
  } = {},
) {
  if (targetFormat === 'pdf') {
    const buffer = await convertImagesToPdf([inputPath], {
      quality,
      maxWidth,
      maxHeight,
      stripMetadata,
    });
    return { buffer, width: null, height: null, mimeType: 'application/pdf' };
  }

  const image = await readImageSafely(inputPath);
  const wasResized = resizeProportionally(image, maxWidth, maxHeight);
  const outWidth = image.width;
  const outHeight = image.height;

  // Si l'utilisateur demande explicitement de conserver les métadonnées sans aucune transformation
  const normalizedIn = inputExt === 'jpeg' ? 'jpg' : inputExt;
  const normalizedOut = targetFormat === 'jpeg' ? 'jpg' : targetFormat;
  if (!stripMetadata && !wasResized && normalizedIn && normalizedIn === normalizedOut && quality >= 100) {
    const rawBuffer = await fs.readFile(inputPath);
    return {
      buffer: rawBuffer,
      width: outWidth,
      height: outHeight,
      mimeType: FORMAT_TO_MIME[targetFormat] || 'application/octet-stream',
    };
  }

  if (targetFormat === 'ico') {
    const buffer = await encodeIcoBuffer(image, maxWidth, maxHeight);
    const icoSize = Math.min(256, maxWidth || 256, maxHeight || 256);
    return {
      buffer,
      width: icoSize,
      height: icoSize,
      mimeType: 'image/x-icon',
    };
  }

  const mime = FORMAT_TO_MIME[targetFormat];
  if (!mime) {
    const err = new Error(`Format image cible non supporté : ${targetFormat}`);
    err.status = 400;
    throw err;
  }

  // Le ré-encodage via Jimp génère un flux propre sans métadonnées EXIF/IPTC/GPS
  if (targetFormat === 'jpg' || targetFormat === 'jpeg') {
    const flattened = flattenOnWhite(image);
    const buffer = Buffer.from(await flattened.getBuffer(JimpMime.jpeg, { quality }));
    return { buffer, width: outWidth, height: outHeight, mimeType: 'image/jpeg' };
  }

  if (targetFormat === 'bmp') {
    const flattened = flattenOnWhite(image);
    const buffer = Buffer.from(await flattened.getBuffer(JimpMime.bmp));
    return { buffer, width: outWidth, height: outHeight, mimeType: 'image/bmp' };
  }

  const buffer = Buffer.from(await image.getBuffer(mime));
  return { buffer, width: outWidth, height: outHeight, mimeType: mime };
}

export async function convertImage(inputPath, targetFormat, qualityOrOptions = 80) {
  const options =
    typeof qualityOrOptions === 'number'
      ? { quality: qualityOrOptions }
      : qualityOrOptions;
  const { buffer } = await convertImageWithDetails(inputPath, targetFormat, options);
  return buffer;
}

/**
 * Ajoute une image sur une nouvelle page d'un PDFDocument existant.
 */
export async function appendImageToPdfDocument(
  pdfDoc,
  inputPath,
  { quality = 80, maxWidth = null, maxHeight = null } = {},
) {
  const image = await readImageSafely(inputPath);
  resizeProportionally(image, maxWidth, maxHeight);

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

  const maxW = pageWidth - PAGE_MARGIN * 2;
  const maxH = pageHeight - PAGE_MARGIN * 2;
  const scale = Math.min(maxW / image.width, maxH / image.height, 1);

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

/**
 * Convertit et fusionne une ou plusieurs images en un seul document PDF
 * (une image par page, orientée portrait ou paysage selon le ratio).
 */
export async function convertImagesToPdf(inputPaths, qualityOrOptions = 80) {
  const options =
    typeof qualityOrOptions === 'number'
      ? { quality: qualityOrOptions }
      : qualityOrOptions;
  const { quality = 80, maxWidth = null, maxHeight = null, stripMetadata = true } = options;

  const pdfDoc = await PDFDocument.create();

  for (const inputPath of inputPaths) {
    await appendImageToPdfDocument(pdfDoc, inputPath, { quality, maxWidth, maxHeight });
  }

  if (stripMetadata) {
    pdfDoc.setTitle('');
    pdfDoc.setAuthor('');
    pdfDoc.setSubject('');
    pdfDoc.setKeywords([]);
    pdfDoc.setProducer('');
    pdfDoc.setCreator('');
    pdfDoc.catalog.delete(PDFName.of('Metadata'));
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  return Buffer.from(pdfBytes);
}
