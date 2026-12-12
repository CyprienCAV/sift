# <p align="center">

# &#x20; <img src="assets/logo.png" alt="Logo Sift" width="160" />

# </p>

# 

# <h1 align="center">Sift — Convertisseur de fichiers multi-formats</h1>

# 

# <p align="center">

# &#x20; <strong>Simple, léger, local et persistant.</strong><br />

# &#x20; Convertissez, compressez et regroupez vos fichiers par lots, tout en sauvegardant vos presets et fiches de contact en base SQLite.

# </p>

# 

# \---

# 

# \## 1. Identité \& Présentation du projet

# 

# \*\*Sift\*\* est une application web moderne permettant de convertir un ou plusieurs fichiers simultanément (images, documents texte/bureautique, fichiers de données) avec un \*\*filtrage intelligent des extensions\*\* : seuls les formats de sortie compatibles avec les fichiers déposés sont proposés.

# 

# \### Fonctionnalités principales

# \- \*\*Convertisseur multi-fichiers par lots\*\* : glisser-déposer (Drag \& Drop), détection des formats compatibles, réglage de la qualité/compression (10 % à 100 %), fusion d'images en un seul PDF et export automatique en archive `.zip`.

# \- \*\*Presets sauvegardés (CRUD complet)\*\* : création, lecture, modification et suppression de profils de conversion personnalisés persistés en base de données SQLite.

# \- \*\*Fiches Contact \& Demandes d'extensions (CRUD complet)\*\* : envoi de demandes, filtrage par statut (`nouveau`, `en\_cours`, `traite`), édition et suppression persistées en base SQLite.

# \- \*\*Interface moderne \& accessible\*\* : bascule instantanée \*\*Mode Clair / Mode Sombre\*\* (sans flash) et traduction complète \*\*FR / EN\*\*.

# \- \*\*Vision multi-supports (section Téléchargements)\*\* : présentation de la feuille de route vers les versions \*\*Sift Portable (Clé USB)\*\* et \*\*Sift Desktop ++ (PC)\*\*.

# 

# \### Aperçus de l'application

# 

# | Convertisseur \& Presets | Fiches Contact \& Suivi |

# | :---: | :---: |

# | !\[Convertisseur Sift](assets/screen-tool.png) | !\[Fiches Contact Sift](assets/screen-contact.png) |

# 

# \---

# 

# \## 2. Guide d'installation et de lancement

# 

# \### Prérequis

# \- \*\*Node.js\*\* version \*\*22.5+\*\* (testé avec Node.js `v26.14.0`, embarquant `node:sqlite` nativement sans compilation C++).

# \- \*\*Git\*\* (pour cloner le dépôt).

# 

# \### Étape 1 — Cloner le dépôt

# ```bash

# git clone \[https://github.com/CyprienCAV/sift.git](https://github.com/CyprienCAV/sift.git)

# cd sift

# ```

# 

# \### Étape 2 — Lancer le Backend (Terminal 1)

# ```bash

# cd backend

# cp .env.example .env

# npm install

# npm start

# ```

# \*(Sous Windows `cmd`, remplacez `cp .env.example .env` par `copy .env.example .env`, ou lancez directement `npm start` qui utilise les valeurs par défaut `PORT=3001` et `DATABASE\_URL=./data/app.db`.)\*

# 

# Vérification rapide : ouvrez `http://localhost:3001/api/health` → doit afficher `{"status":"ok","app":"Sift"}`.

# 

# \### Étape 3 — Lancer le Frontend (Terminal 2)

# Ouvrez un \*\*second terminal\*\* à la racine du projet :

# ```bash

# cd frontend

# cp .env.example .env

# npm install

# npm run dev

# ```

# Ouvrez ensuite votre navigateur sur \*\*`http://localhost:5173`\*\*.

# 

# \### Vérifier la persistance des données

# 1\. Créez un nouveau \*\*Preset\*\* ou une nouvelle \*\*Fiche Contact\*\* depuis l'interface.

# 2\. Arrêtez complètement le serveur backend (`Ctrl + C` dans le Terminal 1).

# 3\. Relancez-le avec `npm start` puis actualisez le navigateur (`F5`) : les données enregistrées dans `backend/data/app.db` sont toujours présentes.

# 

# \---

# 

# \## 3. Architecture \& Explication du code

# 

# \### Arborescence du dépôt

# ```text

# sift/

# ├── assets/                   # Logo officiel (logo.png) et captures d'écran de l'application

# ├── backend/                  # API REST Express, moteur de conversion et base de données SQLite

# │   ├── data/                 # Fichier de base de données locale app.db (créé au lancement, ignoré par Git)

# │   ├── src/

# │   │   ├── config/           # Configuration (.env) et matrice des formats compatibles (formats.js)

# │   │   ├── db/               # Initialisation SQLite native (node:sqlite) et seeding initial

# │   │   ├── routes/           # Routes REST : health, formats/convert, contacts, presets

# │   │   └── services/         # Convertisseurs dédiés (images, documents, données, archive ZIP)

# │   ├── .env.example          # Modèle des variables d'environnement (sans secrets)

# │   └── package.json          # Dépendances 100 % JavaScript pur (sans node-gyp)

# ├── frontend/                 # Interface utilisateur React 19 + Vite + Tailwind CSS v4

# │   ├── public/logo.png       # Copie du logo servie par l'application web

# │   ├── src/

# │   │   ├── api/              # Client HTTP centralisé (client.js) vers l'API backend

# │   │   ├── components/       # Navbar, Hero, Convertisseur, Presets, Téléchargements, Contacts, Footer

# │   │   ├── context/          # Gestion du thème Clair/Sombre et de la langue FR/EN

# │   │   └── i18n/             # Dictionnaire de traduction complet

# │   ├── .env.example          # URL de l'API backend (VITE\_API\_URL)

# │   └── package.json

# ├── .gitignore                # Exclusion des dépendances, secrets (.env) et fichiers temporaires

# └── README.md                 # Documentation complète du projet

# ```

# 

# \### Structure de la base de données SQLite (`backend/data/app.db`)

# La base est créée automatiquement au démarrage via le module natif `node:sqlite` (`DatabaseSync`) avec deux tables persistantes :

# \- \*\*`contacts`\*\* : `id`, `name`, `email`, `subject`, `message`, `status` (`nouveau` | `en\_cours` | `traite`), `created\_at`.

# \- \*\*`presets`\*\* : `id`, `name`, `target\_format`, `quality` (10 à 100), `as\_zip` (0 ou 1), `description`, `created\_at` (pré-remplie avec 2 presets par défaut si la table est vide).

# 

# \### Communication Frontend ↔ Backend

# Le frontend React communique avec le backend Express via requêtes HTTP/JSON (`fetch` dans `frontend/src/api/client.js`) avec CORS activé :

# \- `GET /api/health` : contrôle de disponibilité du serveur.

# \- `GET /api/formats` : récupération de la matrice des formats autorisés par catégorie.

# \- `POST /api/convert` : envoi multi-fichiers (`FormData`) et retour du fichier converti ou d'une archive `.zip`.

# \- `GET / POST / PUT /:id / DELETE /:id` sur \*\*`/api/presets`\*\* et \*\*`/api/contacts`\*\* : opérations CRUD complètes sur SQLite.

# 

# \---

# 

# \## 4. Organisation \& Étapes réalisées sur GitHub

# 

# Bien que réalisé en autonomie (solo), le projet applique rigoureusement le workflow collaboratif DevOps demandé :

# \- \*\*Pilotage par GitHub Issues (4 tickets)\*\* :

# &#x20; - `#1` — Mise en place de l'API backend, BDD SQLite et CRUD persistant

# &#x20; - `#2` — Moteur de conversion multi-fichiers, compression et export ZIP

# &#x20; - `#3` — Interface web moderne (4 sections, thèmes, langues) et liaison API

# &#x20; - `#4` — Logo, captures d'écran et documentation complète (`README.md`)

# \- \*\*Séparation stricte des branches\*\* :

# &#x20; - `main` : branche de référence stable, mise à jour uniquement via Pull Requests.

# &#x20; - `back` : développements isolés du dossier `/backend` et du `.gitignore`.

# &#x20; - `front` : développements isolés de `/frontend`, `/assets` et `README.md`.

# \- \*\*Commits conventionnels \& Pull Requests\*\* : livraisons découpées en commits réguliers et explicites (`chore(back): ...`, `feat(back): ...`, `assets(front): ...`, `feat(front): ...`, `docs: ...`), intégrées dans `main` par Pull Requests reliant et fermant automatiquement chaque Issue (`Closes #1`, `Closes #2`, `Closes #3`, `Closes #4`).

# \- \*\*Sécurité \& portabilité\*\* : aucun secret ni fichier `.env` versionné ; présence des modèles `.env.example` dans `/backend` et `/frontend`.

# 

# \---

# 

# \## 5. Retour d'expérience sur l'utilisation de l'IA

# 

# \### Méthodologie adoptée

# L'IA (Antigravity + assistant de cadrage) a été utilisée comme accélérateur de développement tout en gardant un contrôle strict sur l'architecture DevOps : découpage préalable en 2 périmètres étanches (`/backend` puis `/frontend`), imposition du schéma SQLite et des contrats d'API avant génération, puis vérification manuelle de chaque étape en local (tests HTTP, conversion réelle et test de persistance après redémarrage).

# 

# \### Deux exemples de prompts utiles

# 1\. \*\*Cadrage technique du backend sans friction Windows :\*\*

# &#x20;  > \*« Nous sommes sur la branche Git "back". Travaille uniquement dans `/backend` et crée `.gitignore`. Utilise Express + `node:sqlite` natif de Node.js (persistance dans `backend/data/app.db`) et uniquement des librairies JavaScript pures sans compilation native `node-gyp` (`multer`, `jimp`, `pdf-lib`, `archiver`, `marked`, `mammoth`, `js-yaml`). Crée le CRUD complet `/api/contacts` et `/api/presets` ainsi que `/api/formats` et `/api/convert`. »\*

# 2\. \*\*Alignement strict Front/Back avant génération de l'interface :\*\*

# &#x20;  > \*« Nous sommes sur la branche Git "front". Travaille uniquement dans `/frontend`. Étape obligatoire avant de coder : lis d'abord `/backend/src/routes/` et `/backend/src/config/formats.js` pour utiliser exactement les mêmes URLs d'API, noms de champs `FormData` et structure JSON renvoyée par `GET /api/formats`. »\*

# 

# \### Difficultés / ajustements rencontrés et corrigés

# 1\. \*\*Lancement local et différence de scripts (`npm start` vs `npm run dev`) :\*\* après la génération dans l'environnement cloud, le test local sur Windows a d'abord renvoyé une connexion refusée sur `localhost:3001` (le serveur s'était arrêté en fin de test cloud), puis une erreur `Missing script: "start"` côté frontend car Vite utilise `npm run dev` alors que le backend utilise `npm start`. L'exécution séparée dans deux terminaux dédiés et la documentation explicite des deux commandes dans ce README ont permis de fiabiliser la reproductibilité.

# 2\. \*\*Ajustements visuels et ergonomiques post-génération :\*\* lors de la revue de l'interface générée, trois défauts ont été corrigés manuellement/itérativement : le cadrage du logo Sift dans la barre de navigation et le pied de page, l'alignement du ruban des formats dans la section Hero et la précision du surlignage actif de la navigation au défilement (\*scroll-spy\*).

