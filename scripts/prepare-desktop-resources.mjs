#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, '..');
const BACKEND_SRC_DIR = path.join(REPO_ROOT, 'backend');
const LOGO_MARK_SVG_PATH = path.join(REPO_ROOT, 'assets', 'logo-mark.svg');
const LOGO_PNG_PATH = path.join(REPO_ROOT, 'assets', 'logo.png');
const FRONTEND_LOGO_PNG_PATH = path.join(REPO_ROOT, 'frontend', 'public', 'logo.png');
const DESKTOP_TAURI_DIR = path.join(REPO_ROOT, 'desktop', 'src-tauri');
const RESOURCES_DIR = path.join(DESKTOP_TAURI_DIR, 'resources');
const ICONS_DIR = path.join(DESKTOP_TAURI_DIR, 'icons');

const WITH_NODE = process.argv.includes('--with-node');
const ICONS_ONLY = process.argv.includes('--icons-only');
const IS_WIN = process.platform === 'win32';
const NPM_BIN = IS_WIN ? 'npm.cmd' : 'npm';

function runCommand(command, args, { cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: env || process.env,
      stdio: 'inherit',
      shell: IS_WIN && command.toLowerCase().endsWith('.cmd'),
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Commande échouée (${command} ${args.join(' ')}) — code ${code}`));
      }
    });
  });
}

function loadJimp() {
  const backendPkg = path.join(BACKEND_SRC_DIR, 'package.json');
  const requireFromBackend = createRequire(backendPkg);
  return requireFromBackend('jimp');
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? clamp01((wx * vx + wy * vy) / lenSq) : 0;
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return Math.hypot(dx, dy);
}

/**
 * Distance analytique vers un arc de cercle défini dans l'espace SVG (y vers le bas),
 * parcouru de startDeg à endDeg dans le sens croissant si ccw=false, décroissant si ccw=true.
 */
function distToArc(px, py, cx, cy, r, startDeg, endDeg, decreasing) {
  let angle = (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
  if (angle < 0) angle += 360;

  let inside = false;
  if (decreasing) {
    // Exemple: 270 -> 180 -> 104
    inside = angle <= startDeg && angle >= endDeg;
  } else {
    // Exemple: 284 -> 360/0 -> 90
    if (startDeg > endDeg) {
      inside = angle >= startDeg || angle <= endDeg;
    } else {
      inside = angle >= startDeg && angle <= endDeg;
    }
  }

  if (inside) {
    return Math.abs(Math.hypot(px - cx, py - cy) - r);
  }

  const sRad = (startDeg * Math.PI) / 180;
  const eRad = (endDeg * Math.PI) / 180;
  const dStart = Math.hypot(px - (cx + r * Math.cos(sRad)), py - (cy + r * Math.sin(sRad)));
  const dEnd = Math.hypot(px - (cx + r * Math.cos(eRad)), py - (cy + r * Math.sin(eRad)));
  return Math.min(dStart, dEnd);
}

function sampleLinearGradient(px, py, x1, y1, x2, y2, stops) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? clamp01(((px - x1) * vx + (py - y1) * vy) / lenSq) : 0;

  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
      return [
        a.r + (b.r - a.r) * f,
        a.g + (b.g - a.g) * f,
        a.b + (b.b - a.b) * f,
        a.a + (b.a - a.a) * f,
      ];
    }
  }
  const last = stops[stops.length - 1];
  return [last.r, last.g, last.b, last.a];
}

function blendOver(dstR, dstG, dstB, dstA, srcR, srcG, srcB, srcA) {
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return [0, 0, 0, 0];
  const outR = (srcR * srcA + dstR * dstA * (1 - srcA)) / outA;
  const outG = (srcG * srcA + dstG * dstA * (1 - srcA)) / outA;
  const outB = (srcB * srcA + dstB * dstA * (1 - srcA)) / outA;
  return [outR, outG, outB, outA];
}

const LOWER_GRAD_STOPS = [
  { t: 0, r: 29, g: 78, b: 216, a: 1 },
  { t: 0.55, r: 37, g: 99, b: 235, a: 1 },
  { t: 1, r: 6, g: 182, b: 212, a: 1 },
];

const UPPER_GRAD_STOPS = [
  { t: 0, r: 34, g: 211, b: 238, a: 1 },
  { t: 0.52, r: 59, g: 130, b: 246, a: 1 },
  { t: 1, r: 37, g: 99, b: 235, a: 1 },
];

const SHADOW_GRAD_STOPS = [
  { t: 0, r: 9, g: 11, b: 16, a: 0 },
  { t: 0.55, r: 9, g: 11, b: 16, a: 0.28 },
  { t: 1, r: 9, g: 11, b: 16, a: 0 },
];

/**
 * Rastérise en JS pur (4x4 SSAA anti-aliasing) le monogramme Sift sur fond 100 % transparent.
 * Géométrie rigoureusement alignée sur assets/logo-mark.svg (viewBox 512x512).
 */
function renderTransparentMonogramImage(Jimp, size) {
  const image = new Jimp({ width: size, height: size, color: 0x00000000 });
  const data = image.bitmap.data;
  const scale = 512 / size;
  const halfStroke = 36;
  const shadowHalfStroke = 37;
  const aaWidth = Math.max(0.65, scale * 0.75);
  const subSamples = size <= 64 ? 4 : 3;
  const invSub = 1 / subSamples;
  const invCount = 1 / (subSamples * subSamples);

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < subSamples; sy += 1) {
        const y = (py + (sy + 0.5) * invSub) * scale;
        for (let sx = 0; sx < subSamples; sx += 1) {
          const x = (px + (sx + 0.5) * invSub) * scale;

          // Bounding-box early reject (garantit alpha === 0 sur tous les bords & coins)
          if (x < 96 || x > 416 || y < 64 || y > 448) {
            continue;
          }

          let r = 0;
          let g = 0;
          let b = 0;
          let a = 0;

          // 1. Ruban inférieur : M 206 243.5 L 321.97 272.46 A 66 66 0 0 1 306 402.5 L 138 402.5
          const dLower = Math.min(
            distToSegment(x, y, 206, 243.5, 321.97, 272.46),
            distToArc(x, y, 306, 336.5, 66, 284, 90, false),
            distToSegment(x, y, 306, 402.5, 138, 402.5),
          );
          const covLower = clamp01((halfStroke + aaWidth * 0.5 - dLower) / aaWidth);
          if (covLower > 0) {
            const [lr, lg, lb, la] = sampleLinearGradient(
              x,
              y,
              140,
              240,
              374,
              410,
              LOWER_GRAD_STOPS,
            );
            [r, g, b, a] = blendOver(r, g, b, a, lr, lg, lb, la * covLower);
          }

          // 2. Ombre douce de pli sous le ruban supérieur
          const dShadow = distToSegment(x, y, 212, 252, 312, 277);
          const covShadow = clamp01((shadowHalfStroke + aaWidth * 0.5 - dShadow) / aaWidth);
          if (covShadow > 0 && a > 0) {
            const [sr, sg, sb, sa] = sampleLinearGradient(
              x,
              y,
              215,
              244,
              322,
              274,
              SHADOW_GRAD_STOPS,
            );
            [r, g, b, a] = blendOver(r, g, b, a, sr, sg, sb, sa * covShadow * a);
          }

          // 3. Ruban supérieur : M 374 109.5 L 206 109.5 A 66 66 0 0 0 190.03 239.54 L 306 268.5
          const dUpper = Math.min(
            distToSegment(x, y, 374, 109.5, 206, 109.5),
            distToArc(x, y, 206, 175.5, 66, 270, 104, true),
            distToSegment(x, y, 190.03, 239.54, 306, 268.5),
          );
          const covUpper = clamp01((halfStroke + aaWidth * 0.5 - dUpper) / aaWidth);
          if (covUpper > 0) {
            const [ur, ug, ub, ua] = sampleLinearGradient(
              x,
              y,
              136,
              104,
              380,
              280,
              UPPER_GRAD_STOPS,
            );
            [r, g, b, a] = blendOver(r, g, b, a, ur, ug, ub, ua * covUpper);
          }

          accR += r * a;
          accG += g * a;
          accB += b * a;
          accA += a;
        }
      }

      const finalA = accA * invCount;
      if (finalA > 0) {
        const idx = (py * size + px) * 4;
        data[idx] = Math.round(accR / accA);
        data[idx + 1] = Math.round(accG / accA);
        data[idx + 2] = Math.round(accB / accA);
        data[idx + 3] = Math.round(clamp01(finalA) * 255);
      }
    }
  }

  return image;
}

function assertTransparentCorners(image, label) {
  const { width, height, data } = image.bitmap;
  const corners = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  for (const [cx, cy] of corners) {
    const alpha = data[(cy * width + cx) * 4 + 3];
    if (alpha !== 0) {
      throw new Error(
        `Coin non transparent détecté dans ${label} à (${cx},${cy}) : alpha=${alpha}`,
      );
    }
  }
}

async function renderSquarePng(Jimp, JimpMime, size, label) {
  const image = renderTransparentMonogramImage(Jimp, size);
  assertTransparentCorners(image, label || `${size}x${size}`);
  return image.getBuffer(JimpMime.png);
}

/**
 * Construit un fichier Windows .ico multi-tailles (PNG transparents embarqués) en JS pur.
 */
async function buildIcoBuffer(Jimp, JimpMime, sizes = [16, 32, 48, 64, 128, 256]) {
  const pngFrames = [];
  for (const size of sizes) {
    const pngBuffer = Buffer.from(
      await renderSquarePng(Jimp, JimpMime, size, `icon.ico@${size}px`),
    );
    pngFrames.push({ size, buffer: pngBuffer });
  }

  const headerSize = 6;
  const dirEntrySize = 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type = 1 (ICO)
  header.writeUInt16LE(pngFrames.length, 4);

  const directory = Buffer.alloc(dirEntrySize * pngFrames.length);
  let offset = headerSize + directory.length;

  pngFrames.forEach((frame, index) => {
    const base = index * dirEntrySize;
    const dimByte = frame.size >= 256 ? 0 : frame.size;
    directory.writeUInt8(dimByte, base + 0);
    directory.writeUInt8(dimByte, base + 1);
    directory.writeUInt8(0, base + 2);
    directory.writeUInt8(0, base + 3);
    directory.writeUInt16LE(1, base + 4);
    directory.writeUInt16LE(32, base + 6);
    directory.writeUInt32LE(frame.buffer.length, base + 8);
    directory.writeUInt32LE(offset, base + 12);
    offset += frame.buffer.length;
  });

  return Buffer.concat([header, directory, ...pngFrames.map((frame) => frame.buffer)]);
}

async function generateTauriIcons() {
  if (!fs.existsSync(LOGO_MARK_SVG_PATH)) {
    throw new Error(`Monogramme SVG source introuvable : ${LOGO_MARK_SVG_PATH}`);
  }

  console.log('\n[Icônes] Génération des icônes transparentes (monogramme Sift sans fond)...');
  const { Jimp, JimpMime } = loadJimp();
  await fsp.mkdir(ICONS_DIR, { recursive: true });
  await fsp.mkdir(path.dirname(LOGO_PNG_PATH), { recursive: true });
  await fsp.mkdir(path.dirname(FRONTEND_LOGO_PNG_PATH), { recursive: true });

  const master512 = Buffer.from(await renderSquarePng(Jimp, JimpMime, 512, 'icon.png'));
  await fsp.writeFile(LOGO_PNG_PATH, master512);
  await fsp.writeFile(FRONTEND_LOGO_PNG_PATH, master512);
  await fsp.writeFile(path.join(ICONS_DIR, 'icon.png'), master512);

  const pngTargets = [
    { filename: '32x32.png', size: 32 },
    { filename: '128x128.png', size: 128 },
    { filename: '128x128@2x.png', size: 256 },
  ];

  for (const target of pngTargets) {
    const buffer = Buffer.from(
      await renderSquarePng(Jimp, JimpMime, target.size, target.filename),
    );
    await fsp.writeFile(path.join(ICONS_DIR, target.filename), buffer);
  }

  const icoBuffer = await buildIcoBuffer(Jimp, JimpMime);
  await fsp.writeFile(path.join(ICONS_DIR, 'icon.ico'), icoBuffer);

  console.log(
    `-> Icônes 100 % transparentes générées dans ${path.relative(REPO_ROOT, ICONS_DIR)}, assets/logo.png et frontend/public/logo.png`,
  );
}

async function ensureNoResidualFiles(backendTarget) {
  const dirsToClean = [
    path.join(backendTarget, 'data'),
    path.join(backendTarget, 'uploads'),
    path.join(backendTarget, 'tmp'),
    path.join(backendTarget, 'engines'),
  ];

  for (const dir of dirsToClean) {
    if (fs.existsSync(dir)) {
      await fsp.rm(dir, { recursive: true, force: true });
    }
  }
}

async function prepareBackendResource() {
  console.log('\n[Backend] Copie propre du backend et installation des dépendances production...');
  await fsp.rm(RESOURCES_DIR, { recursive: true, force: true });
  const backendTarget = path.join(RESOURCES_DIR, 'backend');
  await fsp.mkdir(backendTarget, { recursive: true });

  await fsp.cp(path.join(BACKEND_SRC_DIR, 'src'), path.join(backendTarget, 'src'), {
    recursive: true,
  });
  await fsp.copyFile(
    path.join(BACKEND_SRC_DIR, 'package.json'),
    path.join(backendTarget, 'package.json'),
  );
  await fsp.copyFile(
    path.join(BACKEND_SRC_DIR, 'package-lock.json'),
    path.join(backendTarget, 'package-lock.json'),
  );
  if (fs.existsSync(path.join(BACKEND_SRC_DIR, '.env.example'))) {
    await fsp.copyFile(
      path.join(BACKEND_SRC_DIR, '.env.example'),
      path.join(backendTarget, '.env.example'),
    );
  }

  await runCommand(NPM_BIN, ['ci', '--omit=dev'], { cwd: backendTarget });
  await ensureNoResidualFiles(backendTarget);
  console.log(`-> Backend prêt dans ${path.relative(REPO_ROOT, backendTarget)}`);
}

async function resolveLatestNode24Win64() {
  console.log('-> Recherche de la dernière version officielle Node.js 24 (win-x64)...');
  const res = await fetch('https://nodejs.org/dist/index.json');
  if (!res.ok) {
    throw new Error(`Impossible de récupérer l'index Node.js (HTTP ${res.status})`);
  }

  const releases = await res.json();
  const match = releases.find(
    (rel) =>
      typeof rel.version === 'string' &&
      rel.version.startsWith('v24.') &&
      Array.isArray(rel.files) &&
      rel.files.includes('win-x64-zip'),
  );

  if (!match) {
    throw new Error('Aucune release Node.js v24 win-x64-zip trouvée dans index.json');
  }

  const version = match.version;
  const archiveName = `node-${version}-win-x64.zip`;
  return {
    version,
    archiveName,
    url: `https://nodejs.org/dist/${version}/${archiveName}`,
  };
}

async function downloadFile(url, destinationPath) {
  console.log(`-> Téléchargement de ${url}...`);
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`Échec du téléchargement (${res.status}) : ${url}`);
  }
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(destinationPath));
}

async function extractNodeExeFromZip(zipPath, version, destNodeExePath) {
  const innerEntry = `node-${version}-win-x64/node.exe`;
  await fsp.mkdir(path.dirname(destNodeExePath), { recursive: true });

  if (IS_WIN) {
    const psScript = [
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      '$zip = [System.IO.Compression.ZipFile]::OpenRead($env:SIFT_ZIP_SRC)',
      'try {',
      '  $entry = $zip.GetEntry($env:SIFT_ZIP_ENTRY)',
      '  if (-not $entry) {',
      '    $entry = $zip.Entries | Where-Object { $_.Name -ieq "node.exe" } | Select-Object -First 1',
      '  }',
      '  if (-not $entry) { throw "node.exe introuvable dans l archive officielle Node.js." }',
      '  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $env:SIFT_DEST_EXE, $true)',
      '} finally {',
      '  $zip.Dispose()',
      '}',
    ].join('; ');

    await runCommand('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      env: {
        ...process.env,
        SIFT_ZIP_SRC: zipPath,
        SIFT_ZIP_ENTRY: innerEntry,
        SIFT_DEST_EXE: destNodeExePath,
      },
    });
  } else {
    try {
      await runCommand('unzip', [
        '-o',
        '-j',
        zipPath,
        innerEntry,
        '-d',
        path.dirname(destNodeExePath),
      ]);
    } catch {
      const pyScript = [
        'import os, zipfile, shutil',
        'with zipfile.ZipFile(os.environ["SIFT_ZIP_SRC"]) as z:',
        '    with z.open(os.environ["SIFT_ZIP_ENTRY"]) as src, open(os.environ["SIFT_DEST_EXE"], "wb") as dst:',
        '        shutil.copyfileobj(src, dst)',
      ].join('\n');

      await runCommand('python3', ['-c', pyScript], {
        env: {
          ...process.env,
          SIFT_ZIP_SRC: zipPath,
          SIFT_ZIP_ENTRY: innerEntry,
          SIFT_DEST_EXE: destNodeExePath,
        },
      });
    }
  }

  const stat = await fsp.stat(destNodeExePath);
  if (!stat.isFile() || stat.size === 0) {
    throw new Error("L'extraction de node.exe a produit un fichier vide ou invalide.");
  }
}

async function bundleNodeRuntime() {
  console.log('\n[Runtime] Téléchargement de Node.js 24 win-x64 (--with-node)...');
  const { version, archiveName, url } = await resolveLatestNode24Win64();
  const tempZip = path.join(os.tmpdir(), `sift-desktop-${archiveName}`);
  const destExe = path.join(RESOURCES_DIR, 'runtime', 'node.exe');

  try {
    await downloadFile(url, tempZip);
    await extractNodeExeFromZip(tempZip, version, destExe);
    console.log(`-> node.exe (${version}) extrait dans ${path.relative(REPO_ROOT, destExe)}`);
  } finally {
    await fsp.rm(tempZip, { force: true });
  }
}

async function main() {
  console.log('=== Préparation des ressources Sift Desktop ++ (Tauri v2) ===');

  if (!fs.existsSync(path.join(BACKEND_SRC_DIR, 'node_modules'))) {
    console.log('-> Installation initiale des dépendances backend pour la génération des icônes...');
    await runCommand(NPM_BIN, ['ci'], { cwd: BACKEND_SRC_DIR });
  }

  await generateTauriIcons();

  if (ICONS_ONLY) {
    console.log('\nMode --icons-only terminé.');
    return;
  }

  await prepareBackendResource();

  if (WITH_NODE) {
    await bundleNodeRuntime();
  } else {
    console.log('\n[Runtime] Mode standard (sans --with-node) : runtime embarqué ignoré.');
  }

  console.log(`\nRessources Desktop prêtes dans : ${path.relative(REPO_ROOT, RESOURCES_DIR)}`);
}

main().catch((err) => {
  console.error('\n[Erreur prepare-desktop-resources]', err.message || err);
  process.exit(1);
});
