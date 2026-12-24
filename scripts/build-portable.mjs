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

function buildLauncherVbs() {
  const lines = [
    "' Sift Portable (USB) — Silent Windows Launcher (no permanent console window)",
    'Option Explicit',
    'Dim fso, shell, env, rootDir, nodeBin, serverJs, tempRoot, cmd',
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    'Set shell = CreateObject("WScript.Shell")',
    'rootDir = fso.GetParentFolderName(WScript.ScriptFullName)',
    'shell.CurrentDirectory = rootDir',
    '',
    'nodeBin = ""',
    'If fso.FileExists(rootDir & "\\runtime\\node.exe") Then',
    '  nodeBin = rootDir & "\\runtime\\node.exe"',
    'Else',
    '  If shell.Run("cmd.exe /c where node >nul 2>&1", 0, True) = 0 Then',
    '    nodeBin = "node"',
    '  End If',
    'End If',
    '',
    'If nodeBin = "" Then',
    '  MsgBox "Aucun moteur Node.js n\'a ete trouve." & vbCrLf & _',
    '         "Placez node.exe dans le dossier runtime\\ ou installez Node.js 24+." & vbCrLf & vbCrLf & _',
    '         "No Node.js runtime found. Place node.exe in runtime\\ or install Node.js 24+.", _',
    '         16, "Sift Portable"',
    '  WScript.Quit 1',
    'End If',
    '',
    'serverJs = rootDir & "\\backend\\src\\server.js"',
    'tempRoot = shell.ExpandEnvironmentStrings("%TEMP%") & "\\sift-work"',
    '',
    'Set env = shell.Environment("PROCESS")',
    'env("SIFT_PORTABLE") = "1"',
    'env("SIFT_PORTABLE_ROOT") = rootDir',
    'env("SIFT_TEMP_ROOT") = tempRoot',
    'env("SIFT_APP_WINDOW") = "1"',
    '',
    'cmd = """" & nodeBin & """ """ & serverJs & """ --open --app-window"',
    'shell.Run cmd, 0, False',
    '',
  ];
  return lines.join('\r\n');
}

function buildLauncherBat() {
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'setlocal',
    '',
    'set "ROOT=%~dp0"',
    'if "%ROOT:~-1%"=="\\" set "ROOT=%ROOT:~0,-1%"',
    '',
    'if exist "%ROOT%\\Lancer-Sift.vbs" (',
    '    where wscript.exe >nul 2>&1',
    '    if %errorlevel%==0 (',
    '        start "" wscript.exe //nologo "%ROOT%\\Lancer-Sift.vbs"',
    '        endlocal',
    '        exit /b 0',
    '    )',
    ')',
    '',
    'set "NODE_BIN="',
    'if exist "%ROOT%\\runtime\\node.exe" (',
    '    set "NODE_BIN=%ROOT%\\runtime\\node.exe"',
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
    '    echo Placez node.exe dans "runtime\\" ou installez Node.js 24+.',
    '    echo No Node.js runtime found. Place node.exe in "runtime\\" or install Node.js 24+.',
    '    echo.',
    '    pause',
    '    exit /b 1',
    ')',
    '',
    'set "SIFT_PORTABLE=1"',
    'set "SIFT_PORTABLE_ROOT=%ROOT%"',
    'set "SIFT_TEMP_ROOT=%TEMP%\\sift-work"',
    'set "SIFT_APP_WINDOW=1"',
    '',
    'where powershell.exe >nul 2>&1',
    'if %errorlevel%==0 (',
    '    powershell.exe -NoProfile -WindowStyle Hidden -Command "Start-Process -WindowStyle Hidden -WorkingDirectory $env:SIFT_PORTABLE_ROOT -FilePath $env:NODE_BIN -ArgumentList @((Join-Path $env:SIFT_PORTABLE_ROOT \'backend\\src\\server.js\'), \'--open\', \'--app-window\')"',
    ') else (',
    '    start "" /B "%NODE_BIN%" "%ROOT%\\backend\\src\\server.js" --open --app-window',
    ')',
    'endlocal',
    'exit /b 0',
    '',
  ];
  return lines.join('\r\n');
}

function buildReadmeUsbTxt() {
  const lines = [
    '============================================================',
    '  SIFT PORTABLE (USB) — Outil de poche hors-ligne (FR / EN)',
    '============================================================',
    '',
    '[FR] DEMARRAGE RAPIDE (Windows — zero installation)',
    '  1. Copiez tout le dossier "Sift-Portable" sur votre cle USB.',
    '  2. Double-cliquez sur "Lancer-Sift.vbs" (ou "Lancer-Sift.bat").',
    '     Aucune fenetre de console ne reste ouverte.',
    '  3. Sift s\'ouvre dans une fenetre dediee (Edge/Chrome) ou dans',
    '     votre navigateur par defaut.',
    '',
    '[FR] STOCKAGE & AUDIO / VIDEO',
    '  - Vos presets, reglages et historique sont enregistres dans : ./data',
    '  - Les fichiers temporaires passent par %TEMP%\\sift-work (PC hote)',
    '    pour preserver la memoire flash de la cle USB.',
    '  - Module Audio & Video (FFmpeg) : activable a la demande dans',
    '    l\'onglet "Cle USB" -> "Gerer FFmpeg" (stocke dans ./engines).',
    '',
    '[FR] EJECTION SECURISEE',
    '  - Avant de retirer votre cle USB, cliquez sur "Ejecter USB"',
    '    en haut a droite (ou Ctrl+K -> "Quitter & ejecter (USB)").',
    '  - Attendez l\'ecran vert de confirmation avant de debrancher.',
    '',
    '------------------------------------------------------------',
    '',
    '[EN] QUICK START (Windows — zero install)',
    '  1. Copy the entire "Sift-Portable" folder to your USB drive.',
    '  2. Double-click "Lancer-Sift.vbs" (or "Lancer-Sift.bat").',
    '     No permanent black console window stays open.',
    '  3. Sift opens in a dedicated app window (Edge/Chrome) or your',
    '     default web browser.',
    '',
    '[EN] STORAGE & AUDIO / VIDEO',
    '  - Presets, settings, and history are saved inside: ./data',
    '  - Temporary working files use %TEMP%\\sift-work on the host PC',
    '    to reduce wear on your USB flash drive.',
    '  - Audio & Video (FFmpeg): install on demand from the "USB Drive"',
    '    tab -> "Manage FFmpeg" (stored in ./engines).',
    '',
    '[EN] SAFE EJECTION',
    '  - Before unplugging your USB drive, click "Eject USB" in the',
    '    top-right corner (or press Ctrl+K -> "Quit & eject (USB)").',
    '  - Wait for the green confirmation screen before ejecting.',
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
  const innerEntry = `node-${version}-win-x64/node.exe`;
  await fsp.mkdir(path.dirname(destNodeExePath), { recursive: true });

  if (IS_WIN) {
    // Extraction ciblée via .NET ZipFile : extrait UNIQUEMENT node.exe sans décompresser toute l'archive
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
      await runCommand('unzip', ['-o', '-j', zipPath, innerEntry, '-d', path.dirname(destNodeExePath)]);
    } catch {
      // Fallback Python standard library si unzip n'est pas installé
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

async function ensureNoResidualFiles(portableDir) {
  const dirsToClean = [
    path.join(portableDir, 'data'),
    path.join(portableDir, 'backend', 'data'),
    path.join(portableDir, 'backend', 'uploads'),
    path.join(portableDir, 'backend', 'tmp'),
  ];

  for (const dir of dirsToClean) {
    if (!fs.existsSync(dir)) continue;
    const entries = await fsp.readdir(dir);
    for (const entry of entries) {
      if (/\.(db|db-wal|db-shm)$/i.test(entry) || dir.endsWith('uploads') || dir.endsWith('tmp')) {
        await fsp.rm(path.join(dir, entry), { recursive: true, force: true });
      }
    }
  }
}

async function createPortableZipArchive(sourceDir, zipOutputPath) {
  console.log(`-> Création de l'archive finale ${path.relative(REPO_ROOT, zipOutputPath)}...`);
  const archiverCandidates = [
    path.join(sourceDir, 'backend', 'node_modules', 'archiver', 'index.js'),
    path.join(BACKEND_SRC_DIR, 'node_modules', 'archiver', 'index.js'),
  ];
  const archiverPath = archiverCandidates.find((candidate) => fs.existsSync(candidate));

  if (archiverPath) {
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
    await runCommand(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Compress-Archive -Path $env:SIFT_SRC_DIR -DestinationPath $env:SIFT_ZIP_OUT -Force',
      ],
      {
        env: {
          ...process.env,
          SIFT_SRC_DIR: sourceDir,
          SIFT_ZIP_OUT: zipOutputPath,
        },
      },
    );
    return;
  }

  throw new Error("Module 'archiver' introuvable dans backend/node_modules pour créer l'archive ZIP.");
}

async function main() {
  console.log('=== Assemblage de Sift Portable (USB) ===');

  // 1. Nettoie et prépare dist-portable/Sift-Portable/
  await fsp.rm(DIST_ROOT, { recursive: true, force: true });
  await fsp.mkdir(PORTABLE_DIR, { recursive: true });

  // 2. Build du frontend standard (VITE_API_URL="", sans VITE_STANDALONE)
  console.log('\n[1/4] Build production du frontend standard (VITE_API_URL="", sans VITE_STANDALONE)...');
  if (!fs.existsSync(path.join(FRONTEND_SRC_DIR, 'node_modules'))) {
    await runCommand(NPM_BIN, ['ci'], { cwd: FRONTEND_SRC_DIR });
  }
  const frontendBuildEnv = { ...process.env, VITE_API_URL: '' };
  delete frontendBuildEnv.VITE_STANDALONE;
  delete frontendBuildEnv.VITE_BASE_PATH;
  await runCommand(NPM_BIN, ['run', 'build'], {
    cwd: FRONTEND_SRC_DIR,
    env: frontendBuildEnv,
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

  // 4. Création des fichiers et dossiers portables (portable.flag, data/, engines/, icon.ico, LISEZ-MOI.txt, Lancer-Sift.vbs/.bat)
  console.log(
    '\n[3/4] Création de portable.flag, dossiers USB, icon.ico, LISEZ-MOI.txt et lanceurs silencieux...',
  );
  await fsp.mkdir(path.join(PORTABLE_DIR, 'data'), { recursive: true });
  await fsp.mkdir(path.join(PORTABLE_DIR, 'engines'), { recursive: true });

  // Génère / rafraîchit icon.ico transparent depuis assets/logo-mark.svg
  const prepareIconsScript = path.join(REPO_ROOT, 'scripts', 'prepare-desktop-resources.mjs');
  const generatedIcoPath = path.join(REPO_ROOT, 'desktop', 'src-tauri', 'icons', 'icon.ico');
  await runCommand(process.execPath, [prepareIconsScript, '--icons-only'], { cwd: REPO_ROOT });
  if (!fs.existsSync(generatedIcoPath)) {
    throw new Error('icon.ico transparent introuvable après génération.');
  }
  await fsp.copyFile(generatedIcoPath, path.join(PORTABLE_DIR, 'icon.ico'));

  await fsp.writeFile(
    path.join(PORTABLE_DIR, 'portable.flag'),
    'Sift Portable USB Mode Marker\n',
    'utf8',
  );
  await fsp.writeFile(
    path.join(PORTABLE_DIR, 'LISEZ-MOI.txt'),
    buildReadmeUsbTxt(),
    'utf8',
  );
  await fsp.writeFile(
    path.join(PORTABLE_DIR, 'Lancer-Sift.vbs'),
    buildLauncherVbs(),
    'utf8',
  );
  await fsp.writeFile(
    path.join(PORTABLE_DIR, 'Lancer-Sift.bat'),
    buildLauncherBat(),
    'utf8',
  );

  // Garantit qu'aucun fichier résiduel de test (.db, uploads, tmp) ne se glisse dans le pack USB
  await ensureNoResidualFiles(PORTABLE_DIR);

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
    const zipStat = await fsp.stat(FINAL_ZIP_PATH);
    const sizeMb = (zipStat.size / (1024 * 1024)).toFixed(1);
    console.log(`\nArchive prête : ${FINAL_ZIP_PATH} (${sizeMb} Mo)`);
  } else {
    console.log('\n[4/4] Mode standard (sans --with-node) : runtime embarqué ignoré.');
  }

  console.log(`\nSift Portable assemblé avec succès dans : ${PORTABLE_DIR}`);
}

main().catch((err) => {
  console.error('\n[Erreur build-portable]', err.message || err);
  process.exit(1);
});
