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
</p>

<p align="center">
  <strong>Simple, léger, local, portable sur clé USB et persistant.</strong><br />
  Convertissez, compressez, comparez et regroupez vos fichiers par lots (images, documents, PDF, données structurées, Audio & Vidéo), tout en suivant vos presets, votre historique SQLite et vos fiches de contact.
</p>

---

## 1. Identité & Présentation du projet

**Sift (v2.0 — Web & Portable Clé USB)** est une application moderne permettant de convertir et d'optimiser un ou plusieurs fichiers simultanément (images, documents texte/bureautique, PDF, données structurées et médias Audio/Vidéo) avec un **filtrage intelligent des extensions** : seuls les formats de sortie compatibles avec les fichiers déposés sont proposés.

### Fonctionnalités principales (v2.0)

- **Convertisseur multi-fichiers & formats enrichis** :
  - **Images** : `PNG`, `JPG`, `JPEG`, `BMP`, `TIFF` entre eux, génération d'icônes Windows/favicon **`.ICO`** en JavaScript pur, export **`PDF`** et mode **« Compresser sans convertir »** (`targetFormat: "same"`).
  - **Documents & PDF** : `TXT`, `MD`, `HTML`, `DOCX` → `TXT`, `HTML`, `PDF`, ainsi que la **prise en charge du `.PDF` en entrée** (compression/optimisation légère `useObjectStreams` et **fusion multi-PDF ou images + PDF** en un seul fichier).
  - **Données structurées** : conversion bidirectionnelle **`JSON` ↔ `CSV` ↔ `YAML` ↔ `XML` ↔ Excel `.XLSX`**.
  - **Audio & Vidéo modulaires (FFmpeg)** : conversion **Audio** (`MP3`, `WAV`, `OGG`, `FLAC`, `M4A`) et **Vidéo** (`MP4`, `WEBM`, `MOV`, `MKV`, `AVI` → `MP4`, `WEBM`, `MOV`, **`GIF` animé avec palette adaptative**, ou extraction audio `MP3`/`WAV`/`OGG`), plus compression `"same"` (débit audio / CRF vidéo), redimensionnement pair proportionnel et purge des métadonnées.
- **Édition Sift Portable — Clé USB (Windows x64)** : package autonome `Sift-Portable-win64.zip` embarquant son propre `runtime/node.exe`, serveur tout-en-un, port dynamique (`3001–3020`), déport temporaire dans `%TEMP%\sift-work`, base SQLite sur la clé (`data\app.db`) et **éjection sécurisée en 1 clic** (`Quitter (USB)`).
- **Gestionnaire de moteurs modulaires (`/engines`)** : téléchargement et installation de **FFmpeg en 1 clic** avec suivi de progression en direct, détection automatique du binaire portable ou système (`PATH`), déblocage instantané des formats sans redémarrage, et désinstallation en 1 clic pour libérer de l'espace sur la clé USB.
- **Miniatures & Comparateur visuel Avant / Après** : aperçu immédiat des images déposées et split-view interactif en temps réel (`POST /api/preview-compress`) affichant le poids avant/après, le gain exact en Ko/Mo et en `%`, ainsi que les dimensions finales.
- **Options avancées & sécurité** : redimensionnement proportionnel (`maxWidth` / `maxHeight`), **purge automatique des métadonnées EXIF / GPS / Tags** (`stripMetadata`), **renommage par lot** (`{name}`, `{date}`, `{index}`) avec aperçu en direct, et **vérification par Magic Bytes** (images, Office, PDF, Audio & Vidéo — rejet `400` des fichiers mal renommés ou corrompus).
- **Historique & Statistiques SQLite** : enregistrement automatique de chaque conversion, 3 cartes KPI (*Total conversions*, *Fichiers traités*, *Espace total économisé*), suppression unitaire et vidage complet.
- **Presets sauvegardés & Fiches Contact (CRUD complet)** : création, lecture, modification et suppression de profils de conversion (y compris le mode `"same"`) et de fiches de contact/demandes d'extensions (`nouveau`, `en_cours`, `traite`) persistés en SQLite.
- **Interface moderne & DevOps prêt pour la production** : Mode Clair / Sombre sans flash, traduction instantanée **FR / EN**, suite de tests d'intégration natifs (`node:test`), **Docker Compose** (reverse proxy Nginx), **CI GitHub Actions** et **packaging automatique Windows Release**.

### Aperçus de l'application

| Convertisseur & Presets | Fiches Contact & Suivi |
| :---: | :---: |
| ![Convertisseur Sift](assets/screen-tool.png) | ![Fiches Contact Sift](assets/screen-contact.png) |

---

## 2. Sift Portable — Clé USB (v2.0)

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

## 3. Guide d'installation et de lancement (Web / Dev)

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
1. Créez un nouveau **Preset**, une **Fiche Contact** ou lancez une conversion (visible dans **Historique**).
2. Arrêtez complètement le serveur backend (`Ctrl + C` dans le Terminal 1 ou `docker compose down`).
3. Relancez-le puis actualisez le navigateur (`F5`) : les données enregistrées dans SQLite sont toujours présentes.

---

## 4. Architecture & Explication du code

### Arborescence du dépôt
```text
sift/
├── .github/workflows/
│   ├── ci.yml                   # CI GitHub Actions (tests backend, lint/build frontend, Docker)
│   └── release-portable.yml     # Build Windows, smoke-test, SHA-256 & GitHub Release Sift-Portable-win64.zip
├── assets/                      # Logo officiel (logo.png) et captures d'écran de l'application
├── backend/                     # API REST Express, moteur de conversion v2.0 et base SQLite
│   ├── data/                    # Base de données locale app.db (créée au lancement, ignorée par Git)
│   ├── src/
│   │   ├── config/              # Configuration standard/portable (env.js) et formats dynamiques (formats.js)
│   │   ├── db/                  # Initialisation SQLite native (node:sqlite) : contacts, presets, history
│   │   ├── routes/              # Routes REST : health, system, engines, formats/convert/preview, presets, contacts, history
│   │   ├── services/            # Convertisseurs (images/ICO, docs, PDF, XML/XLSX, FFmpeg média, moteurs, ZIP)
│   │   └── utils/               # Validation des signatures binaires (magicBytes.js)
│   ├── tests/                   # Tests d'intégration natifs Node.js (CRUD, conversions, portable, moteurs)
│   ├── Dockerfile               # Image production node:24-slim + HEALTHCHECK
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json             # Dépendances 100 % JavaScript pur (sans node-gyp)
├── frontend/                    # Interface React 19 + Vite + Tailwind CSS v4
│   ├── public/logo.png          # Logo servi par l'application web
│   ├── src/
│   │   ├── api/                 # Client HTTP centralisé (client.js) compatible dev local, Nginx & mode USB
│   │   ├── components/          # Navbar, Hero, Converter, CompareSliderModal, EnginesModal, Presets, History, Downloads, Contacts, Footer
│   │   ├── context/             # Gestion du thème Clair/Sombre et de la langue FR/EN
│   │   └── i18n/                # Dictionnaire de traduction complet FR/EN
│   ├── Dockerfile               # Build multi-stage (node:24-slim -> nginx:alpine)
│   ├── nginx.conf               # Serveur statique SPA + reverse proxy /api/ vers backend:3001
│   ├── .dockerignore
│   ├── .env.example
│   └── package.json
├── scripts/
│   └── build-portable.mjs       # Assembleur autonome Sift-Portable/ + --with-node (Sift-Portable-win64.zip)
├── docker-compose.yml           # Orchestration backend (volume sift_data) + frontend sur port 8080
├── .gitignore                   # Exclusion des dépendances, secrets (.env), dist-portable/, engines/ et temporaires
└── README.md                    # Documentation complète du projet
```

### Structure de la base de données SQLite (`backend/data/app.db`)
La base est créée automatiquement au démarrage via le module natif `node:sqlite` (`DatabaseSync`) avec trois tables persistantes :
- **`contacts`** : `id`, `name`, `email`, `subject`, `message`, `status` (`nouveau` | `en_cours` | `traite`), `created_at`.
- **`presets`** : `id`, `name`, `target_format` (formats de sortie ou `same`), `quality` (10 à 100), `as_zip` (0 ou 1), `description`, `created_at` (pré-remplie avec 2 presets par défaut si la table est vide).
- **`history`** : `id`, `file_count`, `source_formats`, `target_format`, `original_size`, `output_size`, `saved_bytes`, `as_zip`, `created_at`.

### Communication Frontend ↔ Backend
Le frontend React communique avec le backend Express via `fetch` (`frontend/src/api/client.js`), en direct sur `http://localhost:3001` en dev local, via le reverse proxy Nginx `/api` sous Docker, ou en mono-origine depuis Express en mode Portable USB :
- `GET /api/health` : contrôle de disponibilité du serveur.
- `GET /api/system/info` & `POST /api/system/shutdown` : détection du mode (`standard` | `portable`) et arrêt sécurisé avec purge `%TEMP%\sift-work` (mode portable uniquement).
- `GET /api/engines`, `POST /api/engines/:id/install` (`202`), `DELETE /api/engines/:id` : gestion du module portable FFmpeg (`/engines`).
- `GET /api/formats` : matrice des formats autorisés, capacités et déblocage dynamique Audio/Vidéo selon la présence de FFmpeg.
- `POST /api/convert` : conversion/compression multi-fichiers (`FormData` : `files`, `targetFormat`, `quality`, `asZip`, `mergePdf`, `maxWidth`, `maxHeight`, `stripMetadata`, `renamePattern`) avec validation Magic Bytes et retour direct ou archive `.zip`.
- `POST /api/preview-compress` : prévisualisation JSON en direct pour le comparateur Avant / Après (`originalSize`, `compressedSize`, `savedBytes`, `savedPercent`, `width`, `height`, `previewDataUrl`).
- `GET / POST / PUT /:id / DELETE /:id` sur **`/api/presets`** et **`/api/contacts`**.
- `GET /api/history`, `GET /api/history/stats`, `DELETE /api/history/:id` et `DELETE /api/history`.

---

## 5. Organisation & Étapes réalisées sur GitHub

Bien que réalisé en autonomie (solo), le projet applique rigoureusement le workflow collaboratif DevOps :
- **Pilotage par GitHub Issues** :
  - `#1` — Mise en place de l'API backend, BDD SQLite et CRUD persistant
  - `#2` — Moteur de conversion multi-fichiers, compression et export ZIP
  - `#3` — Interface web moderne (sections, thèmes, langues) et liaison API
  - `#4` — Logo, captures d'écran et documentation complète (`README.md`)
- **Séparation stricte des branches & sprints** :
  - `main` : branche de référence stable, mise à jour uniquement via Pull Requests.
  - `back` & `front` : développements v1.0 isolés par périmètre.
  - `feat/web-engine-pro`, `feat/web-ui-pro`, `feat/devops-ci-docker` : Sprints v1.5 (ICO/XML/XLSX/PDF, Magic Bytes, EXIF, comparateur Avant/Après, Historique SQLite, tests `node:test`, Docker & CI).
  - `feat/portable-core` : Sprint 1 v2.0 (mode Portable USB, déport `%TEMP%`, port dynamique, arrêt sécurisé et script `build-portable.mjs`).
  - `feat/modular-engines` : Sprint 2 v2.0 (gestionnaire `/engines`, installation 1 clic FFmpeg et conversion Audio/Vidéo).
  - `ops/portable-release-ci` : Sprint 3 v2.0 (workflow Windows `release-portable.yml`, smoke test, SHA-256, lien direct de téléchargement v2.0 et documentation finale).
- **Commits conventionnels & Pull Requests** : livraisons découpées en commits explicites (`chore(...)`, `feat(...)`, `test(...)`, `build(...)`, `ops(...)`, `ci: ...`, `docs(...)`), validées automatiquement par la CI.
- **Sécurité & portabilité** : aucun secret ni fichier `.env` versionné ; présence des modèles `.env.example` dans `/backend` et `/frontend`.

---

## 6. Retour d'expérience sur l'utilisation de l'IA

### Méthodologie adoptée
L'IA (Antigravity + assistant de cadrage) a été utilisée comme accélérateur de développement tout en gardant un contrôle strict sur l'architecture DevOps : découpage préalable en périmètres étanches (`/backend`, `/frontend`, puis DevOps & Packaging Portable), imposition du schéma SQLite et des contrats d'API avant génération, puis vérification systématique en local (tests automatisés, tests navigateur en direct et validation Docker/Portable).

### Deux exemples de prompts utiles
1. **Cadrage technique du backend sans friction Windows :**
   > *« Nous sommes sur la branche Git "back". Travaille uniquement dans `/backend` et crée `.gitignore`. Utilise Express + `node:sqlite` natif de Node.js (persistance dans `backend/data/app.db`) et uniquement des librairies JavaScript pures sans compilation native `node-gyp` (`multer`, `jimp`, `pdf-lib`, `archiver`, `marked`, `mammoth`, `js-yaml`). Crée le CRUD complet `/api/contacts` et `/api/presets` ainsi que `/api/formats` et `/api/convert`. »*
2. **Alignement strict Front/Back avant génération de l'interface :**
   > *« Nous sommes sur la branche Git "front". Travaille uniquement dans `/frontend`. Étape obligatoire avant de coder : lis d'abord `/backend/src/routes/` et `/backend/src/config/formats.js` pour utiliser exactement les mêmes URLs d'API, noms de champs `FormData` et structure JSON renvoyée par `GET /api/formats`. »*

### Difficultés / ajustements rencontrés et corrigés
1. **Lancement local et différence de scripts (`npm start` vs `npm run dev`) :** après la génération dans l'environnement cloud, le test local sur Windows a d'abord renvoyé une connexion refusée sur `localhost:3001`, puis une erreur `Missing script: "start"` côté frontend car Vite utilise `npm run dev` alors que le backend utilise `npm start`. L'ajout de `docker compose up --build`, du mode tout-en-un Portable (`Lancer-Sift.bat`) et de la documentation explicite a rendu le démarrage reproductible en une action.
2. **Ajustements visuels et ergonomiques post-génération :** lors des revues en direct dans le navigateur, plusieurs détails ont été affinés : cadrage du logo Sift dans la barre de navigation et le pied de page, alignement du ruban des formats et de la barre de navigation sur une ligne, précision du scroll-spy, prévention de la sélection de texte pendant le glissement du comparateur Avant/Après, alignement du badge de statut dans la modale Moteurs et support de `VITE_API_URL=""` via `??` pour Nginx et le mode Portable USB.
