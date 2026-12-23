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
const LOGO_SRC_PATH = path.join(REPO_ROOT, 'assets', 'logo.png');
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

function renderSquarePng(Jimp, JimpMime, sourceImage, size) {
  const squareCanvas = new Jimp({ width: size, height: size, color: 0x00000000 });
  const clone = sourceImage.clone();
  clone.scaleToFit({ w: size, h: size });
  const offsetX = Math.floor((size - clone.width) / 2);
  const offsetY = Math.floor((size - clone.height) / 2);
  squareCanvas.composite(clone, offsetX, offsetY);
  return squareCanvas.getBuffer(JimpMime.png);
}

/**
 * Construit un fichier Windows .ico multi-tailles (PNG embarqués) en JS pur.
 */
async function buildIcoBuffer(Jimp, JimpMime, sourceImage, sizes = [16, 32, 48, 64, 128, 256]) {
  const pngFrames = [];
  for (const size of sizes) {
    const pngBuffer = Buffer.from(await renderSquarePng(Jimp, JimpMime, sourceImage, size));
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
  if (!fs.existsSync(LOGO_SRC_PATH)) {
    throw new Error(`Logo source introuvable : ${LOGO_SRC_PATH}`);
  }

  console.log('\n[Icônes] Génération des icônes Tauri depuis assets/logo.png...');
  const { Jimp, JimpMime } = loadJimp();
  const sourceImage = await Jimp.read(LOGO_SRC_PATH);
  await fsp.mkdir(ICONS_DIR, { recursive: true });

  const pngTargets = [
    { filename: '32x32.png', size: 32 },
    { filename: '128x128.png', size: 128 },
    { filename: '128x128@2x.png', size: 256 },
    { filename: 'icon.png', size: 512 },
  ];

  for (const target of pngTargets) {
    const buffer = Buffer.from(await renderSquarePng(Jimp, JimpMime, sourceImage, target.size));
    await fsp.writeFile(path.join(ICONS_DIR, target.filename), buffer);
  }

  const icoBuffer = await buildIcoBuffer(Jimp, JimpMime, sourceImage);
  await fsp.writeFile(path.join(ICONS_DIR, 'icon.ico'), icoBuffer);

  console.log(`-> Icônes générées dans ${path.relative(REPO_ROOT, ICONS_DIR)}`);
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
