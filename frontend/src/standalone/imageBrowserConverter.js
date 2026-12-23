/**
 * Convertisseur d'images 100 % navigateur (Canvas API + encodeurs BMP & ICO en JS pur).
 * Le ré-encodage via Canvas supprime naturellement les métadonnées EXIF / GPS.
 */

const CANVAS_MIME_BY_FORMAT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close?.(),
      };
    } catch {
      // Repli sur HTMLImageElement si createImageBitmap échoue sur un format donné
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({
        drawable: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        release: () => {},
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Image illisible ou corrompue : ${file.name}`));
    };
    img.src = url;
  });
}

function computeTargetDimensions(srcWidth, srcHeight, maxWidth, maxHeight) {
  const parsedMaxW = maxWidth ? Math.max(1, Number(maxWidth)) : null;
  const parsedMaxH = maxHeight ? Math.max(1, Number(maxHeight)) : null;
  const scaleW = parsedMaxW && srcWidth > parsedMaxW ? parsedMaxW / srcWidth : 1;
  const scaleH = parsedMaxH && srcHeight > parsedMaxH ? parsedMaxH / srcHeight : 1;
  const scale = Math.min(scaleW, scaleH, 1);

  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
    wasResized: scale < 1,
  };
}

function renderToCanvas(drawable, width, height, { flattenWhite = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte Canvas 2D indisponible dans ce navigateur.');
  }

  if (flattenWhite) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(drawable, 0, 0, width, height);
  return { canvas, ctx };
}

function canvasToBlob(canvas, mimeType, qualityRatio) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Impossible d'encoder l'image au format ${mimeType}.`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      qualityRatio,
    );
  });
}

/**
 * Encodeur BMP 24-bit non compressé en JavaScript pur (compatible avec tous les navigateurs).
 */
function encodeBmpBlob(imageData) {
  const { width, height, data } = imageData;
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER (14 octets)
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER (40 octets)
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // bottom-up
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(30, 0, true);
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true);
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  const bytes = new Uint8Array(buffer);
  for (let y = 0; y < height; y += 1) {
    const srcY = height - 1 - y;
    const dstRowOffset = 54 + y * rowSize;
    for (let x = 0; x < width; x += 1) {
      const srcIdx = (srcY * width + x) * 4;
      const dstIdx = dstRowOffset + x * 3;
      bytes[dstIdx] = data[srcIdx + 2]; // B
      bytes[dstIdx + 1] = data[srcIdx + 1]; // G
      bytes[dstIdx + 2] = data[srcIdx]; // R
    }
  }

  return new Blob([buffer], { type: 'image/bmp' });
}

/**
 * Encodeur .ICO multi-tailles (PNG embarqués) en JavaScript pur.
 */
async function encodeIcoBlob(drawable, srcWidth, srcHeight, maxWidth, maxHeight) {
  const defaultSizes = [16, 32, 48, 256];
  const cap = Math.min(256, Number(maxWidth) || 256, Number(maxHeight) || 256);
  let sizes = defaultSizes.filter((s) => s <= cap);
  if (sizes.length === 0) {
    sizes = [Math.max(16, cap)];
  }

  const frames = [];
  for (const size of sizes) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const scale = Math.min(size / srcWidth, size / srcHeight);
    const drawW = Math.max(1, Math.round(srcWidth * scale));
    const drawH = Math.max(1, Math.round(srcHeight * scale));
    const offsetX = Math.floor((size - drawW) / 2);
    const offsetY = Math.floor((size - drawH) / 2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(drawable, offsetX, offsetY, drawW, drawH);

    const pngBlob = await canvasToBlob(canvas, 'image/png', 1);
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    frames.push({ size, bytes: pngBytes });
  }

  const headerSize = 6;
  const dirSize = frames.length * 16;
  const totalBytes =
    headerSize + dirSize + frames.reduce((sum, f) => sum + f.bytes.length, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, frames.length, true);

  let offset = headerSize + dirSize;
  frames.forEach((frame, index) => {
    const base = headerSize + index * 16;
    const dimByte = frame.size >= 256 ? 0 : frame.size;
    view.setUint8(base, dimByte);
    view.setUint8(base + 1, dimByte);
    view.setUint8(base + 2, 0);
    view.setUint8(base + 3, 0);
    view.setUint16(base + 4, 1, true);
    view.setUint16(base + 6, 32, true);
    view.setUint32(base + 8, frame.bytes.length, true);
    view.setUint32(base + 12, offset, true);
    out.set(frame.bytes, offset);
    offset += frame.bytes.length;
  });

  return {
    blob: new Blob([out], { type: 'image/x-icon' }),
    size: cap,
  };
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error("Impossible d'encoder l'aperçu en Data URL."));
    reader.readAsDataURL(blob);
  });
}

export function getExtension(filename) {
  const parts = String(filename || '').split('.');
  if (parts.length < 2) return '';
  return parts.pop().trim().toLowerCase();
}

/**
 * Convertit une image dans le navigateur (png, jpg, jpeg, webp, bmp, ico).
 * Renvoie `{ blob, width, height, mimeType, outputExt }`.
 */
export async function convertImageInBrowser(
  file,
  targetFormat,
  { quality = 80, maxWidth = null, maxHeight = null, stripMetadata = true } = {},
) {
  const inputExt = getExtension(file.name) || 'png';
  const resolvedExt = targetFormat === 'same' ? inputExt : String(targetFormat).toLowerCase();
  const normalizedQuality = Math.max(10, Math.min(100, Number(quality) || 80));

  const decoded = await decodeImageSource(file);
  try {
    const { width, height, wasResized } = computeTargetDimensions(
      decoded.width,
      decoded.height,
      maxWidth,
      maxHeight,
    );

    const sameFormatNoChange =
      !stripMetadata &&
      !wasResized &&
      normalizedQuality >= 100 &&
      (inputExt === resolvedExt ||
        (inputExt === 'jpeg' && resolvedExt === 'jpg') ||
        (inputExt === 'jpg' && resolvedExt === 'jpeg'));

    if (sameFormatNoChange) {
      return {
        blob: file,
        width,
        height,
        mimeType: file.type || CANVAS_MIME_BY_FORMAT[resolvedExt] || 'application/octet-stream',
        outputExt: resolvedExt,
      };
    }

    if (resolvedExt === 'ico') {
      const { blob, size } = await encodeIcoBlob(
        decoded.drawable,
        decoded.width,
        decoded.height,
        maxWidth,
        maxHeight,
      );
      return {
        blob,
        width: size,
        height: size,
        mimeType: 'image/x-icon',
        outputExt: 'ico',
      };
    }

    if (resolvedExt === 'bmp') {
      const { ctx } = renderToCanvas(decoded.drawable, width, height, { flattenWhite: true });
      const imageData = ctx.getImageData(0, 0, width, height);
      const blob = encodeBmpBlob(imageData);
      return {
        blob,
        width,
        height,
        mimeType: 'image/bmp',
        outputExt: 'bmp',
      };
    }

    const mimeType = CANVAS_MIME_BY_FORMAT[resolvedExt];
    if (!mimeType) {
      throw new Error(`Format image cible non supporté dans le navigateur : .${resolvedExt}`);
    }

    const flattenWhite = resolvedExt === 'jpg' || resolvedExt === 'jpeg';
    const { canvas } = renderToCanvas(decoded.drawable, width, height, { flattenWhite });
    const qualityRatio =
      resolvedExt === 'png' ? undefined : Math.max(0.1, Math.min(1, normalizedQuality / 100));

    const blob = await canvasToBlob(canvas, mimeType, qualityRatio);
    return {
      blob,
      width,
      height,
      mimeType: blob.type || mimeType,
      outputExt: resolvedExt,
    };
  } finally {
    decoded.release();
  }
}

/**
 * Produit les octets JPEG ou PNG optimisés d'une image pour intégration dans un PDF (`pdf-lib`).
 */
export async function renderImageBytesForPdf(
  file,
  { quality = 80, maxWidth = null, maxHeight = null } = {},
) {
  const target = Number(quality) >= 100 ? 'png' : 'jpg';
  const result = await convertImageInBrowser(file, target, {
    quality,
    maxWidth,
    maxHeight,
    stripMetadata: true,
  });
  return {
    bytes: new Uint8Array(await result.blob.arrayBuffer()),
    kind: target === 'png' ? 'png' : 'jpg',
    width: result.width,
    height: result.height,
  };
}

/**
 * Prévisualisation de compression en direct pour le comparateur Avant / Après.
 */
export async function previewImageCompressionInBrowser({
  file,
  quality = 80,
  targetFormat = 'same',
  maxWidth = null,
  maxHeight = null,
  stripMetadata = true,
}) {
  const converted = await convertImageInBrowser(file, targetFormat, {
    quality,
    maxWidth,
    maxHeight,
    stripMetadata,
  });

  const originalSize = file.size;
  const compressedSize = converted.blob.size;
  const savedBytes = originalSize - compressedSize;
  const savedPercent =
    originalSize > 0 ? Number(((savedBytes / originalSize) * 100).toFixed(1)) : 0;

  // Pour l'aperçu navigateur, les ICO sont déjà affichables via data:image/x-icon
  const previewDataUrl = await blobToDataUrl(converted.blob);

  return {
    originalSize,
    compressedSize,
    savedBytes,
    savedPercent,
    mimeType: converted.mimeType,
    width: converted.width,
    height: converted.height,
    previewDataUrl,
  };
}
