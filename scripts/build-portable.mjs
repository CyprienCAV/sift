#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, '..');
const BACKEND_SRC_DIR = path.join(REPO_ROOT, 'backend');
const FRONTEND_SRC_DIR = path.join(REPO_ROOT, 'frontend');
const DIST_ROOT = path.join(REPO_ROOT, 'dist-portable');
const PORTABLE_DIR = path.join(DIST_ROOT, 'Sift-Portable');
const FINAL_ZIP_PATH = path.join(DIST_ROOT, 'Sift-Portable-win64.zip');

const WITH_NODE = process.argv.includes('--with-node');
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

function buildLauncherBat() {
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    '',
    'cd /d "%~dp0"',
    '',
    'set "NODE_BIN="',
    'if exist "%~dp0runtime\\node.exe" (',
    '    set "NODE_BIN=%~dp0runtime\\node.exe"',
    ') else (',
    '    where node >nul 2>&1',
    '    if %errorlevel%==0 (',
    '        set "NODE_BIN=node"',
    '    )',
    ')',
    '',
    'if "%NODE_BIN%"=="" (',
    '    echo.',
    '    echo [Sift Portable] Aucun runtime Node.js n\'a ete trouve.',
    '    echo Placez node.exe dans le dossier "runtime\\" ou installez Node.js 22.5+ sur cet ordinateur.',
    '    echo.',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    'set "SIFT_PORTABLE=1"',
    'echo Demarrage de Sift Portable...',
    '"%NODE_BIN%" "%~dp0backend\\src\\server.js" --open',
    'if errorlevel 1 (',
    '    echo.',
    '    echo [Sift Portable] Le serveur s\'est arrete avec une erreur.',
    '    pause',
    ')',
    'endlocal',
    '',
  ];
  return lines.join('\r\n');
}

function buildReadmeUsbTxt() {
  const lines = [
    '============================================================',
    '  SIFT PORTABLE v2.0 — Edition Cle USB (100 % hors-ligne)',
    '============================================================',
    '',
    'DEMARRAGE RAPIDE (Windows) :',
    '  1. Copiez tout le dossier "Sift-Portable" sur votre cle USB.',
    '  2. Double-cliquez sur "Lancer-Sift.bat".',
    '  3. Votre navigateur s\'ouvre automatiquement sur Sift.',
    '     (Si le port 3001 est deja occupe, Sift choisit automatiquement',
    '      un port libre entre 3001 et 3020.)',
    '',
    'STOCKAGE & RESPECT DE VOTRE CLE USB :',
    '  - Vos presets, fiches contact et historique sont sauvegardes',
    '    sur la cle USB dans le dossier : data\\app.db',
    '  - Les fichiers temporaires de conversion sont ecrits dans le',
    '    dossier temporaire du PC hote (%TEMP%\\sift-work) afin de',
    '    preserver la memoire flash de la cle et accelerer les conversions.',
    '  - Le dossier "engines\\" est reserve aux moteurs modulaires.',
    '',
    'EJECTION SECURISEE :',
    '  - Avant de retirer votre cle USB, cliquez sur le bouton',
    '    "Quitter (USB)" dans la barre de navigation de Sift.',
    '  - Sift ferme proprement la base SQLite, purge %TEMP%\\sift-work',
    '    et affiche un ecran confirmant que la cle peut etre ejectee.',
    '',
  ];
  return lines.join('\r\n');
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
  const extractTempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'sift-node-extract-'));
  try {
    const innerEntry = `node-${version}-win-x64/node.exe`;
    await fsp.mkdir(path.dirname(destNodeExePath), { recursive: true });

    if (IS_WIN) {
      await runCommand('powershell.exe', [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Path "${zipPath}" -DestinationPath "${extractTempDir}" -Force`,
      ]);
      await fsp.copyFile(path.join(extractTempDir, innerEntry), destNodeExePath);
    } else {
      try {
        await runCommand('unzip', ['-o', '-j', zipPath, innerEntry, '-d', path.dirname(destNodeExePath)]);
      } catch {
        // Fallback Python standard library si unzip n'est pas installé
        await runCommand('python3', [
          '-c',
          `import zipfile, shutil; z = zipfile.ZipFile(${JSON.stringify(zipPath)}); shutil.copyfileobj(z.open(${JSON.stringify(innerEntry)}), open(${JSON.stringify(destNodeExePath)}, 'wb'))`,
        ]);
      }
    }
  } finally {
    await fsp.rm(extractTempDir, { recursive: true, force: true });
  }
}

async function createPortableZipArchive(sourceDir, zipOutputPath) {
  console.log(`-> Création de l'archive finale ${path.relative(REPO_ROOT, zipOutputPath)}...`);
  const archiverPath = path.join(BACKEND_SRC_DIR, 'node_modules', 'archiver', 'index.js');

  if (fs.existsSync(archiverPath)) {
    const { ZipArchive } = await import(pathToFileURL(archiverPath).href);
    await new Promise((resolve, reject) => {
      const output = fs.createWriteStream(zipOutputPath);
      const archive = new ZipArchive({ zlib: { level: 9 } });

      output.on('close', resolve);
      output.on('error', reject);
      archive.on('error', reject);

      archive.pipe(output);
      archive.directory(sourceDir, path.basename(sourceDir));
      archive.finalize();
    });
    return;
  }

  if (IS_WIN) {
    await runCommand('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path "${sourceDir}" -DestinationPath "${zipOutputPath}" -Force`,
    ]);
    return;
  }

  throw new Error("Module 'archiver' introuvable dans backend/node_modules pour créer l'archive ZIP.");
}

async function main() {
  console.log('=== Assemblage de Sift Portable (USB) ===');

  // 1. Nettoie et prépare dist-portable/Sift-Portable/
  await fsp.rm(DIST_ROOT, { recursive: true, force: true });
  await fsp.mkdir(PORTABLE_DIR, { recursive: true });

  // 2. Build du frontend avec VITE_API_URL="" (appels relatifs /api/... sur le même serveur Express)
  console.log('\n[1/4] Build production du frontend (VITE_API_URL="")...');
  if (!fs.existsSync(path.join(FRONTEND_SRC_DIR, 'node_modules'))) {
    await runCommand(NPM_BIN, ['ci'], { cwd: FRONTEND_SRC_DIR });
  }
  await runCommand(NPM_BIN, ['run', 'build'], {
    cwd: FRONTEND_SRC_DIR,
    env: { ...process.env, VITE_API_URL: '' },
  });

  const frontendDistTarget = path.join(PORTABLE_DIR, 'frontend-dist');
  await fsp.cp(path.join(FRONTEND_SRC_DIR, 'dist'), frontendDistTarget, { recursive: true });

  // 3. Copie du backend + installation des dépendances de production uniquement
  console.log('\n[2/4] Copie du backend & installation des dépendances de production...');
  const backendTarget = path.join(PORTABLE_DIR, 'backend');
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

  // 4. Création des fichiers et dossiers portables (portable.flag, data/, engines/, README-USB.txt, Lancer-Sift.bat)
  console.log('\n[3/4] Création de portable.flag, dossiers USB, README-USB.txt et Lancer-Sift.bat...');
  await fsp.mkdir(path.join(PORTABLE_DIR, 'data'), { recursive: true });
  await fsp.mkdir(path.join(PORTABLE_DIR, 'engines'), { recursive: true });
  await fsp.writeFile(
    path.join(PORTABLE_DIR, 'portable.flag'),
    'Sift Portable USB Mode Marker\n',
    'utf8',
  );
  await fsp.writeFile(
    path.join(PORTABLE_DIR, 'README-USB.txt'),
    buildReadmeUsbTxt(),
    'utf8',
  );
  await fsp.writeFile(
    path.join(PORTABLE_DIR, 'Lancer-Sift.bat'),
    buildLauncherBat(),
    'utf8',
  );

  // 5. Option --with-node : embarque Node.js 24 Windows x64 + génère Sift-Portable-win64.zip
  if (WITH_NODE) {
    console.log('\n[4/4] Mode --with-node : intégration de Node.js 24 win-x64 & packaging ZIP...');
    const { version, archiveName, url } = await resolveLatestNode24Win64();
    const tempZip = path.join(os.tmpdir(), `sift-${archiveName}`);
    try {
      await downloadFile(url, tempZip);
      await extractNodeExeFromZip(
        tempZip,
        version,
        path.join(PORTABLE_DIR, 'runtime', 'node.exe'),
      );
      console.log(`-> node.exe (${version}) extrait dans runtime/node.exe`);
    } finally {
      await fsp.rm(tempZip, { force: true });
    }

    await createPortableZipArchive(PORTABLE_DIR, FINAL_ZIP_PATH);
    console.log(`\nArchive prête : ${FINAL_ZIP_PATH}`);
  } else {
    console.log('\n[4/4] Mode standard (sans --with-node) : runtime embarqué ignoré.');
  }

  console.log(`\nSift Portable assemblé avec succès dans : ${PORTABLE_DIR}`);
}

main().catch((err) => {
  console.error('\n[Erreur build-portable]', err.message || err);
  process.exit(1);
});
