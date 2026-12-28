<h1 align="center">🏠 NestBoard</h1>
<p align="center"><strong>Les courses et les frigos de la maison, sur téléphone et ordinateur.</strong></p>
<p align="center">React 19 · TypeScript · React Router 7 · Vite 7 · Tailwind CSS 4 · daisyUI 5</p>

**[Guide du foyer](docs/guide-utilisateur.md)** · [API FastAPI](https://github.com/KingMax7711/HomeIntranet_Python_API/tree/dev) · [Notes de version](app/releases/README.md) · [Déploiement](https://github.com/KingMax7711/HomeIntranet_Python_API/blob/dev/DEPLOYMENT.md)

Ce dépôt contient l’interface de NestBoard. L’application interroge une API commune aux membres du foyer. Le serveur React Router rend les pages et le navigateur prend en charge les interactions, la synchronisation et la génération des exports. Cette documentation suit la branche `dev`. La version installée peut être antérieure.

## Que peut-on faire dans NestBoard ?

| Espace | Parcours | Route principale |
| --- | --- | --- |
| Accueil et maison | Inscription, connexion, création, invitation, départ et raccourcis du foyer | `/register`, `/login`, `/` |
| Catalogues | Magasins, catégories, sélection du catalogue de départ, produits et récurrences par maison | `/shopping_malls`, `/shopping_category`, `/shopping_products`, `/shopping_recurrences` |
| Courses | Préparation, import texte et E.Leclerc, tri, suivi partagé, historique, export texte et PDF | `/shopping_home`, `/shopping_import`, `/shopping_sort`, `/shopping_in_progress`, `/shopping_history/:id` |
| Frigo | Rangement des achats, ajout manuel, emplacements, lots, consommation, pertes, rachats et inventaire PDF | `/fridge_home` |
| Notifications | Cloche, historique, liens contextuels, point frigo et push par appareil | `/notifications` |
| Paramètres | Profil, sécurité, installation, préférences et appareils | `/settings` |
| Nouveautés | Historique et découverte interactive mémorisée par compte | `/whats_new` |

La route `/task_home` correspond à un espace en préparation. Le [guide utilisateur](docs/guide-utilisateur.md) explique les parcours disponibles et les opérations partagées.

## Démarrage local sous Windows

### 1. Préparer les deux dépôts

Pour une nouvelle installation de développement, ouvre PowerShell dans un dossier de travail vide. Si les dépôts sont déjà présents, conserve les copies de travail et vérifie leurs branches respectives.

```powershell
git clone --branch dev https://github.com/KingMax7711/HomeIntranet_Python_API.git
git clone --branch dev https://github.com/KingMax7711/HomeIntranet_React_App.git
Set-Location HomeIntranet_React_App
node --version
npm.cmd --version
```

Utilise Node.js 22.18 ou Node.js 24 avec npm. L’image Docker utilise Node 24. Prépare PostgreSQL et l’API dans un deuxième terminal en suivant le [README backend](https://github.com/KingMax7711/HomeIntranet_Python_API/blob/dev/README.md).

### 2. Préparer HTTPS

[Vite](vite.config.ts) attend deux fichiers dans le dossier **parent** du dépôt, à côté des deux projets. Utilise un certificat de développement reconnu par les appareils de test pour `localhost` et, si nécessaire, pour l’adresse IP locale du PC. Garde la clé privée sur le PC, en dehors de Git.

```text
dossier-de-travail/
├── certs/
│   ├── dev-cert.pem
│   └── dev-key.pem
├── HomeIntranet_Python_API/
└── HomeIntranet_React_App/
```

Si tu utilises déjà une autorité de développement locale avec `mkcert`, tu peux émettre un certificat depuis le dépôt frontend. Crée le dossier `certs` s’il manque. Choisis des noms de sortie libres et ajoute l’adresse LAN aux noms couverts si nécessaire.

```powershell
if (!(Test-Path ../certs)) { New-Item -ItemType Directory ../certs }
if (!(Test-Path ../certs/dev-key.pem) -and !(Test-Path ../certs/dev-cert.pem)) {
    mkcert -key-file ../certs/dev-key.pem -cert-file ../certs/dev-cert.pem localhost 127.0.0.1 ::1
}
```

### 3. Installer et lancer

```powershell
npm.cmd ci
if (!(Test-Path -LiteralPath .env)) { Copy-Item .env.example .env }
```

Vérifie la cible dans ton fichier local avant de lancer Vite. Le modèle [.env.example](.env.example) utilise `VITE_API_URL=https://localhost:8000`. L’API directe utilise `API_ROOT_PATH=` et `FRONTEND_ORIGINS=https://localhost:5173`. Vite ne relaie pas les requêtes vers l’API.

```powershell
npm.cmd run dev
```

Ouvre **https://localhost:5173**. Vérifie que **https://localhost:8000/health** renvoie `ok` pour `status` et `db_health`. Crée un compte de développement puis une maison. Recharge la page pour vérifier le renouvellement de session.

### Depuis un téléphone

Vite écoute déjà sur le réseau. Sur un réseau privé de confiance, utilise l’adresse LAN du PC pour les deux services. Exemple avec l’adresse fictive `192.168.1.25` à remplacer partout.

| Emplacement | Valeur |
| --- | --- |
| Barre d’adresse du téléphone | `https://192.168.1.25:5173` |
| Frontend, `VITE_API_URL` | `https://192.168.1.25:8000` |
| Backend, `FRONTEND_ORIGINS` | `https://localhost:5173,https://192.168.1.25:5173` |
| Uvicorn, `--host` | `192.168.1.25` |

Ouvre aussi l’interface sur le PC avec l’adresse LAN pour garder la même adresse d’hôte que l’API. Vérifie la confiance HTTPS sur chaque appareil et limite l’accès au réseau privé. Redémarre les deux serveurs après changement. Sur le téléphone, `localhost` désigne le téléphone lui-même.

## Fonctionnement et configuration

- [Routes](app/routes.ts) et [composants](app/components) organisent l’interface. Les [stores Zustand](app/stores) partagent l’état entre vues. Les [outils](app/tools) regroupent notamment la recherche et l’import.
- Le [client Axios](app/api/apiClient.tsx) joint les identifiants de session et gère le renouvellement. Le jeton d’accès accompagne les requêtes protégées. Le cookie HttpOnly est géré par le navigateur. Les autorisations et l’appartenance à la maison sont contrôlées par l’API.
- Le [manifeste](public/manifest.webmanifest) et le [service worker](public/sw.js) permettent l’installation et la réception des push. Aucun cache applicatif hors ligne n’est prévu. Les notifications internes fonctionnent aussi lorsque Web Push est désactivé.
- Le profil `/users/me` fournit `app_version`. `VITE_REACT_APP_VERSION` sert uniquement de repli visuel avec une ancienne API. Les variables `VITE_*` sont publiques. Ne jamais y placer de secret.
- Pour préparer **Quoi de neuf ?**, rédige le brouillon dans [next.ts](app/releases/next.ts). Suis la [procédure de publication](app/releases/README.md) pour figer la date et faire correspondre la version publiée à `APP_VERSION`. Le brouillon reste en aperçu pendant le développement.

## Tests et compilation

Depuis le dépôt frontend, arrête Vite avant la génération des types sous Windows pour éviter deux écritures concurrentes dans `.react-router/types`.

```powershell
node --test tests/*.test.cjs
npm.cmd run typecheck
npm.cmd run build
```

`npm.cmd run start` sert la dernière compilation sur le port 3000 par défaut. Pour tester les cookies Secure et les push, conserve un accès HTTPS. Un test de bout en bout utile consiste à créer deux comptes dans une même maison de test, ajouter un produit, terminer la liste depuis le second appareil, le ranger puis vérifier le stock et les deux exports. Contrôle aussi qu’un compte d’une autre maison ne voit rien de ce parcours.

## Docker et mise en ligne

Le [Dockerfile](Dockerfile) installe les dépendances à partir du verrou npm, compile l’application puis livre le serveur et ses dépendances d’exécution. Dans l’infrastructure NestBoard, le reverse proxy distribue `/api` au backend et le reste au frontend.

Créer ou vérifier `.env.production` avec **`VITE_API_URL=/api` avant le build**. Vite intègre la valeur à la compilation. Modifier seulement l’environnement du conteneur en cours d’exécution laisse l’ancien bundle en place.

```powershell
docker build -t nestboard-frontend:local .
```

Cette commande construit uniquement une image locale. Pour la production, suivre le [guide de déploiement commun](https://github.com/KingMax7711/HomeIntranet_Python_API/blob/dev/DEPLOYMENT.md).

## Dépannage

| Symptôme | Vérification |
| --- | --- |
| Vite ne trouve pas les fichiers PEM | Vérifier les deux chemins relatifs à la racine du dépôt. |
| Connexion perdue au rechargement | Contrôler HTTPS, le nom d’hôte commun, l’origine exacte avec son port et le cookie de renouvellement. |
| Erreur CORS ou API inaccessible | Ouvrir `/health` directement, contrôler `VITE_API_URL` et `FRONTEND_ORIGINS` puis redémarrer les processus concernés. |
| Erreur `ENOTEMPTY` dans `.react-router/types` | Arrêter les processus concurrents, relancer le typage puis le serveur de développement. |
| Le push reste indisponible | Vérifier le contexte HTTPS, l’installation mobile, les permissions et la [configuration Web Push](https://github.com/KingMax7711/HomeIntranet_Python_API/blob/dev/docs/web-push.md). |

## Contribuer

Vérifie l’état Git avant de travailler. Crée une branche dédiée depuis `dev` et propose une PR vers `dev`. `main` correspond à la production. Garde les fichiers locaux, certificats et secrets hors du dépôt. Pour un changement d’interface, vérifie le clavier, les écrans étroits et les états de chargement, de liste vide et d’erreur.
