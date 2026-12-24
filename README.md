<p align="center">
  <img src="assets/logo.png" alt="Logo Sift" width="160" />
</p>

<h1 align="center">Sift — Convertisseur de fichiers multi-formats</h1>

<p align="center">
  <a href="https://github.com/CyprienCAV/sift/actions/workflows/ci.yml">
    <img src="https://github.com/CyprienCAV/sift/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://github.com/CyprienCAV/sift/actions/workflows/release-portable.yml">
    <img src="https://github.com/CyprienCAV/sift/actions/workflows/release-portable.yml/badge.svg" alt="Release Sift Portable (Windows x64)" />
  </a>
  <a href="https://github.com/CyprienCAV/sift/actions/workflows/release-desktop.yml">
    <img src="https://github.com/CyprienCAV/sift/actions/workflows/release-desktop.yml/badge.svg" alt="Release Sift Desktop ++ (Windows x64)" />
  </a>
  <a href="https://github.com/CyprienCAV/sift/actions/workflows/deploy-pages.yml">
    <img src="https://github.com/CyprienCAV/sift/actions/workflows/deploy-pages.yml/badge.svg" alt="Deploy Sift Web (GitHub Pages)" />
  </a>
</p>

<p align="center">
  <strong>Tester Sift en ligne (100 % navigateur) :</strong>
  <a href="https://cypriencav.github.io/sift/">https://cypriencav.github.io/sift/</a>
</p>

<p align="center">
  <strong>Simple, léger, local, portable sur clé USB et natif sur Windows.</strong><br />
  Convertissez, compressez, comparez et automatisez vos fichiers par lots (images, documents, PDF, données structurées, Audio & Vidéo), tout en pilotant vos pipelines chaînés, dossiers surveillés, presets et historique SQLite.
</p>

---

## 1. Identité & Présentation du projet

**Sift (v3.1.0 — Web, Portable Clé USB & Desktop ++ Windows)** est une application moderne permettant de convertir, optimiser et automatiser le traitement d'un ou plusieurs fichiers simultanément (images, documents texte/bureautique, PDF, données structurées et médias Audio/Vidéo) avec un **filtrage intelligent des extensions** : seuls les formats de sortie compatibles avec les fichiers déposés sont proposés.

### Fonctionnalités principales (v3.1.0)

- **Convertisseur multi-fichiers & formats enrichis** :
  - **Images** : `PNG`, `JPG`, `JPEG`, `BMP`, `TIFF` entre eux, export **`WebP`** et génération d'icônes Windows/favicon **`.ICO`** en JavaScript pur, export **`PDF`** et mode **« Compresser sans convertir »** (`targetFormat: "same"`).
  - **Documents & PDF** : `TXT`, `MD`, `HTML`, `DOCX` → `TXT`, `HTML`, `PDF`, ainsi que la **prise en charge du `.PDF` en entrée** (compression/optimisation légère `useObjectStreams` et **fusion multi-PDF ou images + PDF** en un seul fichier).
  - **Données structurées** : conversion bidirectionnelle **`JSON` ↔ `CSV` ↔ `YAML` ↔ `XML` ↔ Excel `.XLSX`**.
  - **Audio & Vidéo modulaires (FFmpeg)** : conversion **Audio** (`MP3`, `WAV`, `OGG`, `FLAC`, `M4A`) et **Vidéo** (`MP4`, `WEBM`, `MOV`, `MKV`, `AVI` → `MP4`, `WEBM`, `MOV`, **`GIF` animé avec palette adaptative**, ou extraction audio `MP3`/`WAV`/`OGG`), plus compression `"same"` (débit audio / CRF vidéo), redimensionnement pair proportionnel et purge des métadonnées.
- **Édition Sift Desktop ++ — Application Native Windows (Tauri v2)** : installeur utilisateur `Sift-Desktop-Setup.exe` (sans droits administrateur), backend Node.js 24 embarqué sans fenêtre console, **System Tray** en arrière-plan, **clic-droit Explorateur « Convertir avec Sift »** (registre utilisateur `HKCU`), sélecteur de dossiers natif, mémorisation fenêtre, Mica Windows 11 optionnel, notifications natives, **Pipelines chaînés**, **Dossiers surveillés** et **profils Éco / Normal / Turbo**.
- **Édition Sift Portable — Clé USB (Windows x64)** : package autonome `Sift-Portable-win64.zip` avec interface dédiée **PortableShell** (accent Ambre), onglet de stockage USB (espace libre / sauvegarde), runtime `runtime/node.exe` embarqué, port dynamique (`3001–3020`), déport temporaire dans `%TEMP%\sift-work`, base SQLite sur la clé (`data\app.db`) et **éjection sécurisée en 1 clic**.
- **Gestionnaire de moteurs modulaires (`/engines`)** : téléchargement et installation de **FFmpeg en 1 clic** avec suivi de progression en direct, détection automatique du binaire portable ou système (`PATH`), déblocage instantané des formats sans redémarrage, et désinstallation en 1 clic.
- **Miniatures & Comparateur visuel Avant / Après** : aperçu immédiat des images déposées et split-view interactif en temps réel (`POST /api/preview-compress`) affichant le poids avant/après, le gain exact en Ko/Mo et en `%`, ainsi que les dimensions finales.
- **Options avancées & sécurité** : redimensionnement proportionnel (`maxWidth` / `maxHeight`), **purge automatique des métadonnées EXIF / GPS / Tags** (`stripMetadata`), **renommage par lot** (`{name}`, `{date}`, `{index}`) avec aperçu en direct, et **vérification par Magic Bytes** (images, Office, PDF, Audio & Vidéo — rejet `400` des fichiers mal renommés ou corrompus).
- **Historique, Presets & Fiches Contact SQLite (CRUD complet)** : enregistrement automatique de chaque conversion avec 3 cartes KPI (*Total conversions*, *Fichiers traités*, *Espace total économisé*), profils sauvegardés (y compris `"same"`), et suivi des demandes d'extensions (`nouveau`, `en_cours`, `traite`).
- **Interface moderne & DevOps complet** : Mode Clair / Sombre sans flash, traduction instantanée **FR / EN** (avec support `?lang=fr` / `?lang=en` et page pont `/sift/en/`), suite de tests d'intégration natifs (`node:test`), **Docker Compose** (reverse proxy Nginx), **CI GitHub Actions** et **pipelines automatisés de Release Windows (Portable + Desktop ++)**.

### Aperçus de l'application (v3.1.0)

| Sift Desktop ++ (Windows) | Sift Portable (Clé USB) | Sift Web (GitHub Pages) |
| :---: | :---: | :---: |
| ![Sift Desktop ++](assets/screen-desktop.png) | ![Sift Portable USB](assets/screen-portable.png) | ![Sift Web](assets/screen-web.png) |

---

## 2. Sift Portable — Clé USB (v3.1.0)

Emportez Sift sur n'importe quelle clé USB Windows (64 bits), **sans aucune installation ni droits administrateur** : le runtime `Node.js 24` (`runtime\node.exe`) et l'interface web sont intégrés dans un seul dossier autonome.

### Téléchargement et démarrage rapide

1. Téléchargez la dernière archive **[`Sift-Portable-win64.zip`](https://github.com/CyprienCAV/sift/releases/latest/download/Sift-Portable-win64.zip)** depuis la page [GitHub Releases](https://github.com/CyprienCAV/sift/releases) *(une empreinte de vérification `Sift-Portable-win64.zip.sha256` est publiée à côté de chaque release)*.
2. Décompressez l'archive et copiez le dossier `Sift-Portable/` sur votre clé USB.
3. Double-cliquez sur **`Lancer-Sift.bat`** : Sift démarre automatiquement son serveur local tout-en-un sur le premier port libre (`3001–3020`) et ouvre votre navigateur.

### Activer l'Audio & la Vidéo en 1 clic (FFmpeg)

Pour garder le pack USB ultra-léger par défaut, le moteur **FFmpeg** est modulaire :
- Cliquez sur le bouton **« Moteurs »** dans la barre de navigation (ou déposez directement un fichier `.mp4` / `.mp3` pour afficher l'invitation).
- Cliquez sur **« Installer FFmpeg (1 clic) »** : Sift télécharge le binaire statique dans `engines\ffmpeg\`, supprime l'archive temporaire et débloque immédiatement les formats Audio & Vidéo sans recharger la page.
- Vous pouvez désinstaller FFmpeg à tout moment depuis la même fenêtre pour libérer de l'espace sur la clé USB.

### Éjection sécurisée de la clé USB

- Vos presets, fiches contact et historique sont persistés sur la clé dans `data\app.db`, tandis que les fichiers temporaires de conversion sont déportés dans `%TEMP%\sift-work` sur le PC hôte pour préserver la mémoire flash de la clé.
- Avant de retirer votre clé USB, cliquez sur le bouton **« Quitter (USB) »** dans la barre de navigation : Sift ferme proprement la base SQLite, purge `%TEMP%\sift-work`, arrête le serveur et confirme que la clé peut être éjectée en toute sécurité.

### Construire le pack Portable soi-même en local

```bash
# Assemblage complet avec Node.js 24 win-x64 embarqué + génération de dist-portable/Sift-Portable-win64.zip
node scripts/build-portable.mjs --with-node

# Assemblage léger (réutilise le Node.js du système si runtime/node.exe est absent)
node scripts/build-portable.mjs
```

---

## 3. Sift Desktop ++ — Application Windows (v3.1.0)

**Sift Desktop ++** encapsule l'interface React et le moteur Node.js 24 dans une application native **Tauri v2** légère, rapide et intégrée à Windows (64 bits).

### Installation rapide (sans droits administrateur)

1. Téléchargez le dernier installeur **[`Sift-Desktop-Setup.exe`](https://github.com/CyprienCAV/sift/releases/latest/download/Sift-Desktop-Setup.exe)** depuis [GitHub Releases](https://github.com/CyprienCAV/sift/releases) *(empreinte `Sift-Desktop-Setup.exe.sha256` fournie sur chaque release)*.
2. Lancez l'installeur NSIS : l'installation s'effectue dans l'espace utilisateur courant (`currentUser`, aucune élévation UAC requise) et embarque son propre moteur Node.js 24 silencieux (`CREATE_NO_WINDOW`).
3. Vos données persistantes (base SQLite `app.db` et moteurs `/engines`) sont stockées proprement dans `%APPDATA%\Sift`.

> **Note SmartScreen & intégrité `.sha256` :** Les builds Windows (`Sift-Desktop-Setup.exe` et `Sift-Portable-win64.zip`) sont compilés publiquement via GitHub Actions sans certificat commercial payant. Au premier lancement, Windows SmartScreen peut afficher un avertissement standard (*« Informations complémentaires » → « Exécuter quand même »*). Vous pouvez vérifier l'intégrité du fichier avec `certutil -hashfile <fichier> SHA256` en comparant au fichier `.sha256` associé à la release.

### System Tray & fonctionnement en arrière-plan

- **Fermeture discrète** : cliquer sur la croix de la fenêtre réduit Sift dans la **zone de notification (System Tray)** afin de laisser vos **Dossiers surveillés** actifs en arrière-plan.
- **Contrôle rapide** : un clic gauche sur l'icône Sift dans le tray restaure la fenêtre ; le menu clic droit propose **Ouvrir Sift** et **Quitter Sift** (arrêt complet et propre de SQLite, des *Watch Folders* et du moteur local).

### Clic-droit Explorateur Windows (« Convertir avec Sift »)

- Ouvrez la section **Automatisation**, puis activez le commutateur **« Menu contextuel "Convertir avec Sift" »** dans l'encart **Intégration Windows**.
- L'inscription s'effectue uniquement dans le registre utilisateur `HKCU\Software\Classes\*\shell\SiftConvert` (sans droits admin).
- Un clic droit sur n'importe quel fichier dans l'Explorateur Windows ouvre ou met au premier plan l'instance unique de Sift et charge immédiatement le fichier dans la file du convertisseur.

### Automatisation & profils de performance

- **Profils Éco / Normal / Turbo** : réglez en un clic la concurrence par lot et le nombre de threads FFmpeg (`Éco` = 1 fichier / 1 thread, `Normal` = 2 fichiers / moitié des cœurs, `Turbo` = tous les cœurs / threads auto).
- **Pipelines chaînés (Workflows)** : créez des chaînes réutilisables (format cible, qualité, redimensionnement, purge EXIF, motif de renommage, fusion PDF / ZIP) exécutables sur tout un lot en un clic.
- **Dossiers surveillés (Watch Folders)** : choisissez vos dossiers source et sortie avec le **sélecteur natif Windows** (« Parcourir… »), associez un pipeline ou un format direct, activez/mettez en pause en un clic et suivez le **Journal en direct** (protection anti-boucle et conservation des sources par défaut).

### Construire l'installeur Windows localement

Prérequis : **Node.js 24**, **Rust (stable)** et **Visual Studio C++ Build Tools** (WebView2).

```bash
# 1. Préparer les icônes, le backend production et le runtime Node.js 24 win-x64
node scripts/prepare-desktop-resources.mjs --with-node

# 2. Compiler l'interface web + l'application native Tauri v2 (installeur NSIS)
cd desktop
npm install
npm run build
```

L'installeur est généré dans `desktop/src-tauri/target/release/bundle/nsis/Sift_3.1.0_x64-setup.exe`.

---

## 4. Guide d'installation et de lancement (Web / Dev)

### Option A — Lancement rapide en 1 commande avec Docker (Recommandé)

Prérequis : **Docker** et **Docker Compose**.

```bash
git clone https://github.com/CyprienCAV/sift.git
cd sift
docker compose up --build
```

Ouvrez ensuite **`http://localhost:8080`** dans votre navigateur :
- Le frontend React est servi par **Nginx** sur le port `8080`.
- Toutes les requêtes `/api/*` sont automatiquement redirigées vers le conteneur `backend:3001` (zéro souci CORS, uploads jusqu'à 50 Mo).
- La base SQLite est persistée dans le volume Docker nommé `sift_data` (`/app/data/app.db`).

Pour arrêter la stack : `docker compose down` (ajoutez `-v` uniquement pour réinitialiser le volume SQLite).

---

### Option B — Lancement local (développement Node.js)

#### Prérequis
- **Node.js** version **22.5+** (recommandé : Node.js `24` / `26`, embarquant `node:sqlite` nativement sans compilation C++).
- **Git** (pour cloner le dépôt).

#### Étape 1 — Cloner le dépôt
```bash
git clone https://github.com/CyprienCAV/sift.git
cd sift
```

#### Étape 2 — Lancer le Backend (Terminal 1)
```bash
cd backend
cp .env.example .env
npm install
npm start
```
*(Sous Windows `cmd`, remplacez `cp .env.example .env` par `copy .env.example .env`, ou lancez directement `npm start` qui utilise par défaut `PORT=3001` et `DATABASE_URL=./data/app.db`.)*

Vérification rapide : ouvrez `http://localhost:3001/api/health` → doit afficher `{"status":"ok","app":"Sift"}`.

#### Exécuter la suite de tests automatisés du Backend
```bash
cd backend
npm test
```
La suite utilise le runner natif `node:test` sur un port éphémère (`0`), un dossier `/engines` temporaire et une base SQLite dédiée (sans jamais modifier `backend/data/app.db`).

#### Étape 3 — Lancer le Frontend (Terminal 2)
Ouvrez un **second terminal** à la racine du projet :
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Ouvrez ensuite votre navigateur sur **`http://localhost:5173`**.

### Vérifier la persistance des données
1. Créez un nouveau **Preset**, un **Pipeline**, une **Fiche Contact** ou lancez une conversion (visible dans **Historique**).
2. Arrêtez complètement le serveur backend (`Ctrl + C` dans le Terminal 1 ou `docker compose down`).
3. Relancez-le puis actualisez le navigateur (`F5`) : les données enregistrées dans SQLite sont toujours présentes.

---

## 5. Architecture & Explication du code

### Arborescence du dépôt
```text
sift/
├── .github/workflows/
│   ├── ci.yml                     # CI GitHub Actions (tests backend, lint/build frontend, Docker)
│   ├── deploy-pages.yml           # Déploiement continu GitHub Pages (mode autonome 100 % navigateur)
│   ├── release-portable.yml       # Build Windows, smoke-test, SHA-256 & GitHub Release Sift-Portable-win64.zip
│   └── release-desktop.yml        # Build Tauri v2 Windows NSIS, SHA-256 & GitHub Release Sift-Desktop-Setup.exe
├── assets/                        # Logo officiel (logo.png) et captures d'écran de l'application
├── backend/                       # API REST Express, moteur de conversion v3.1.0 et base SQLite
│   ├── data/                      # Base de données locale app.db (créée au lancement, ignorée par Git)
│   ├── src/
│   │   ├── config/                # Configuration standard/portable/desktop (env.js) et formats dynamiques (formats.js)
│   │   ├── db/                    # Initialisation SQLite native (node:sqlite) : contacts, presets, history, settings, workflows, watch_folders/logs
│   │   ├── routes/                # Routes REST : health, system, engines, formats/convert/preview, presets, contacts, history, workflows, watch-folders
│   │   ├── services/              # Convertisseurs (images/WebP/ICO, docs, PDF, XML/XLSX, FFmpeg média), moteurs, Watch Folders, ZIP
│   │   └── utils/                 # Validation des signatures binaires (magicBytes.js)
│   ├── tests/                     # Tests d'intégration natifs Node.js (CRUD, conversions, portable/desktop, moteurs, automatisation)
│   ├── Dockerfile                 # Image production node:24-slim + HEALTHCHECK
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json               # Dépendances 100 % JavaScript pur (sans node-gyp)
├── desktop/                       # Application native Tauri v2 (Sift Desktop ++)
│   ├── package.json               # Scripts @tauri-apps/cli et préparation des ressources
│   └── src-tauri/
│       ├── capabilities/          # Permissions Tauri v2 (default.json : core + dialog)
│       ├── icons/                 # Icônes multi-tailles PNG et icon.ico générées depuis assets/logo.png
│       ├── src/
│       │   ├── backend.rs         # Superviseur du backend Node embarqué (port libre, CREATE_NO_WINDOW, healthcheck, shutdown)
│       │   ├── context_menu.rs    # Menu contextuel Explorateur Windows HKCU sans droits admin
│       │   ├── lib.rs             # System Tray, single-instance, liste blanche CLI, sélecteur de dossier natif
│       │   └── main.rs            # Point d'entrée Windows GUI
│       ├── build.rs
│       ├── Cargo.toml
│       └── tauri.conf.json        # Configuration Tauri v2 + installeur NSIS currentUser
├── frontend/                      # Interface React 19 + Vite + Tailwind CSS v4
│   ├── public/logo.png            # Logo servi par l'application web
│   ├── src/
│   │   ├── api/                   # Client HTTP centralisé (client.js) compatible dev local, Nginx, USB & Tauri Desktop
│   │   ├── components/            # Navbar, Hero, Converter, CompareSliderModal, EnginesModal, AutomationSection, Presets, History, Downloads, Contacts, Footer
│   │   ├── context/               # Gestion du thème Clair/Sombre et de la langue FR/EN
│   │   ├── i18n/                  # Dictionnaire de traduction complet FR/EN
│   │   ├── standalone/            # Moteur 100 % navigateur (Canvas/BMP/ICO, pdf-lib, marked, js-yaml, jszip, localStorage)
│   │   └── utils/                 # Bridge IPC Tauri v2 avec fallback navigateur sûr (desktopBridge.js)
│   ├── Dockerfile                 # Build multi-stage (node:24-slim -> nginx:alpine)
│   ├── nginx.conf                 # Serveur statique SPA + reverse proxy /api/ vers backend:3001
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json
├── scripts/
│   ├── build-portable.mjs         # Assembleur autonome Sift-Portable/ + --with-node (Sift-Portable-win64.zip)
│   └── prepare-desktop-resources.mjs # Générateur d'icônes + ressources backend/runtime pour Tauri v2
├── docker-compose.yml             # Orchestration backend (volume sift_data) + frontend sur port 8080
├── .gitignore                     # Exclusion des dépendances, secrets (.env), dist-*, target/, resources/, engines/ et temporaires
└── README.md                      # Documentation complète du projet
```

### Structure de la base de données SQLite (`app.db`)
La base est créée automatiquement au démarrage via le module natif `node:sqlite` (`DatabaseSync`) avec sept tables persistantes :
- **`contacts`** : `id`, `name`, `email`, `subject`, `message`, `status` (`nouveau` | `en_cours` | `traite`), `created_at`.
- **`presets`** : `id`, `name`, `target_format` (formats de sortie ou `same`), `quality` (10 à 100), `as_zip` (0 ou 1), `description`, `created_at` (pré-remplie avec 2 presets par défaut si la table est vide).
- **`history`** : `id`, `file_count`, `source_formats`, `target_format`, `original_size`, `output_size`, `saved_bytes`, `as_zip`, `created_at`.
- **`app_settings`** : `key`, `value`, `updated_at` (persistance du profil de performance `eco` | `normal` | `turbo`).
- **`workflows`** : `id`, `name`, `description`, `target_format`, `quality`, `max_width`, `max_height`, `strip_metadata`, `rename_pattern`, `merge_pdf`, `as_zip`, `created_at`, `updated_at` (2 pipelines prêts à l'emploi créés au premier démarrage).
- **`watch_folders`** : `id`, `name`, `source_dir`, `output_dir`, `workflow_id`, `target_format`, `quality`, `strip_metadata`, `rename_pattern`, `delete_source`, `enabled`, `processed_count`, `last_run_at`, `created_at`.
- **`watch_logs`** : `id`, `watch_folder_id`, `folder_name`, `source_file`, `output_file`, `status` (`success` | `error`), `message`, `created_at`.

### Communication Frontend ↔ Backend
Le frontend React communique avec le backend Express via `fetch` (`frontend/src/api/client.js`), en direct sur `http://localhost:3001` en dev local, via le reverse proxy Nginx `/api` sous Docker, en mono-origine depuis Express en mode Portable USB, ou via `window.__SIFT_API_URL__` injecté dynamiquement par Tauri v2 en mode Desktop ++ :
- `GET /api/health` : contrôle de disponibilité du serveur.
- `GET /api/system/info`, `GET / PUT /api/system/settings`, `POST /api/system/shutdown` : détection du mode (`standard` | `portable` | `desktop`), gestion des profils de performance (`eco` / `normal` / `turbo`) et arrêt contrôlé (modes `portable` et `desktop` uniquement).
- `GET /api/engines`, `POST /api/engines/:id/install` (`202`), `DELETE /api/engines/:id` : gestion du module portable FFmpeg (`/engines`).
- `GET /api/formats` : matrice des formats autorisés, capacités et déblocage dynamique Audio/Vidéo selon la présence de FFmpeg.
- `POST /api/convert` : conversion/compression multi-fichiers (`FormData` : `files`, `targetFormat`, `quality`, `asZip`, `mergePdf`, `maxWidth`, `maxHeight`, `stripMetadata`, `renamePattern`) avec validation Magic Bytes et retour direct ou archive `.zip`.
- `POST /api/preview-compress` : prévisualisation JSON en direct pour le comparateur Avant / Après (`originalSize`, `compressedSize`, `savedBytes`, `savedPercent`, `width`, `height`, `previewDataUrl`).
- `GET / POST / PUT /:id / DELETE /:id` sur **`/api/presets`**, **`/api/contacts`** et **`/api/workflows`** (+ `POST /api/workflows/:id/run` pour exécuter un pipeline chaîné sur un lot de fichiers).
- `GET / POST / PUT /:id / DELETE /:id` sur **`/api/watch-folders`**, `POST /api/watch-folders/:id/toggle`, `GET / DELETE /api/watch-folders/logs`.
- `GET /api/history`, `GET /api/history/stats`, `DELETE /api/history/:id` et `DELETE /api/history`.

---

## 6. Feuille de route & Étapes réalisées sur GitHub

### Feuille de route du projet
- [x] **v1.0 — Sift Web Core** : API Express + SQLite natif (`node:sqlite`), convertisseur multi-formats & ZIP, interface React/Tailwind, thèmes Clair/Sombre, FR/EN, CRUD Presets & Contacts.
- [x] **v1.5 — Sift Web Max & DevOps** : ICO, XML, XLSX, PDF (fusion + optimisation), compression sans conversion (`same`), comparateur Avant/Après en direct, purge EXIF, renommage par lot, validation Magic Bytes, Historique SQLite & KPIs, tests `node:test`, Docker Compose et CI GitHub Actions.
- [x] **v2.0 — Sift Portable (Clé USB) & Moteurs Modulaires** : mode portable autonome (`Lancer-Sift.bat` + Node.js 24 embarqué), déport `%TEMP%`, port dynamique, éjection sécurisée, gestionnaire `/engines` FFmpeg 1 clic (Audio/Vidéo) et workflow `release-portable.yml` (`Sift-Portable-win64.zip`).
- [x] **v3.0 — Sift Desktop ++ (Windows Tauri v2)** : profils de performance Éco/Normal/Turbo, Pipelines chaînés (`Workflows`), Dossiers surveillés (`Watch Folders`) avec journal SQLite, shell natif Tauri v2 (superviseur Node silencieux, System Tray, instance unique, clic-droit Explorateur `HKCU`, sélecteur de dossier natif) et workflow `release-desktop.yml` (`Sift-Desktop-Setup.exe`).
- [x] **v3.1.0 — Shell Portable USB, Options OS Natives & Finitions Release** : coquille dédiée **PortableShell** (accent Ambre + onglet stockage USB + lanceur silencieux), options Windows natives (mémorisation fenêtre, Mica Windows 11, notifications, dossier de sortie par défaut), support `?lang=fr|en` + page pont `/sift/en/`, et visuels OpenGraph / Social Preview.

### Organisation Git & DevOps
Bien que réalisé en autonomie (solo), le projet applique rigoureusement le workflow collaboratif DevOps :
- **Pilotage par GitHub Issues** (`#1` Backend/SQLite, `#2` Moteur de conversion, `#3` Frontend, `#4` Branding & Docs) et jalons par version (`v1.0` → `v3.1.0`).
- **Séparation stricte des branches & sprints** :
  - `main` : branche de référence stable, mise à jour uniquement via Pull Requests.
  - `back` & `front` : développements v1.0 isolés par périmètre.
  - `feat/web-engine-pro`, `feat/web-ui-pro`, `feat/devops-ci-docker` : Sprints v1.5.
  - `feat/portable-core`, `feat/modular-engines`, `ops/portable-release-ci` : Sprints v2.0.
  - `feat/desktop-automation`, `feat/desktop-tauri-shell`, `ops/desktop-release-ci` : Sprints v3.0 (automatisation, shell natif Tauri v2, workflow Windows `release-desktop.yml` et documentation finale).
  - `polish/desktop-micro-craft`, `feat/desktop-os-options`, `refactor/portable-usb-v31`, `chore/release-v3.1.0-prep` : Préparation release v3.1.0.
- **Commits conventionnels & Pull Requests** : livraisons découpées en commits explicites (`chore(...)`, `feat(...)`, `test(...)`, `build(...)`, `ops(...)`, `ci: ...`, `docs(...)`), validées automatiquement par la CI.
- **Sécurité & portabilité** : aucun secret ni fichier `.env` versionné ; présence des modèles `.env.example` dans `/backend` et `/frontend`.

---

## 7. Retour d'expérience sur l'utilisation de l'IA

### Méthodologie adoptée
L'IA (Antigravity + assistant de cadrage) a été utilisée comme accélérateur de développement tout en gardant un contrôle strict sur l'architecture DevOps : découpage préalable en périmètres étanches (`/backend`, `/frontend`, `/desktop`, puis DevOps & Packaging Windows), imposition du schéma SQLite et des contrats d'API avant génération, puis vérification systématique en local (tests automatisés, tests navigateur en direct et validation Docker/Portable/Tauri).

### Deux exemples de prompts utiles
1. **Cadrage technique du backend sans friction Windows :**
   > *« Nous sommes sur la branche Git "back". Travaille uniquement dans `/backend` et crée `.gitignore`. Utilise Express + `node:sqlite` natif de Node.js (persistance dans `backend/data/app.db`) et uniquement des librairies JavaScript pures sans compilation native `node-gyp` (`multer`, `jimp`, `pdf-lib`, `archiver`, `marked`, `mammoth`, `js-yaml`). Crée le CRUD complet `/api/contacts` et `/api/presets` ainsi que `/api/formats` et `/api/convert`. »*
2. **Alignement strict Front/Back avant génération de l'interface :**
   > *« Nous sommes sur la branche Git "front". Travaille uniquement dans `/frontend`. Étape obligatoire avant de coder : lis d'abord `/backend/src/routes/` et `/backend/src/config/formats.js` pour utiliser exactement les mêmes URLs d'API, noms de champs `FormData` et structure JSON renvoyée par `GET /api/formats`. »*

### Difficultés / ajustements rencontrés et corrigés
1. **Lancement local et différence de scripts (`npm start` vs `npm run dev`) :** après la génération dans l'environnement cloud, le test local sur Windows a d'abord renvoyé une connexion refusée sur `localhost:3001`, puis une erreur `Missing script: "start"` côté frontend car Vite utilise `npm run dev` alors que le backend utilise `npm start`. L'ajout de `docker compose up --build`, du mode tout-en-un Portable (`Lancer-Sift.bat`), de l'installeur natif Tauri v2 (`Sift-Desktop-Setup.exe`) et de la documentation explicite a rendu le démarrage reproductible en une action.
2. **Ajustements visuels et ergonomiques post-génération :** lors des revues en direct dans le navigateur et des audits pré-compilation Windows, plusieurs détails ont été affinés : cadrage du logo Sift dans la barre de navigation et le pied de page, alignement de la barre de navigation sur une ligne, prévention de la sélection de texte pendant le glissement du comparateur Avant/Après, support de `VITE_API_URL=""` via `??` pour Nginx et le mode Portable, ainsi que la normalisation des chemins verbatim Windows (`\\?\`) dans le superviseur Rust Tauri v2.
