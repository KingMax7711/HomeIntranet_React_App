# NestBoard — Frontend

## Règles à chaque session

- Répondre en français. Si le dossier parent est l’espace HomeIntranet et contient un AGENTS.md, le lire aussi. Les demandes explicites de l’utilisateur priment sur ces conventions.
- NestBoard tourne déjà sur un VPS Docker avec des données réelles. Préserver les parcours existants, les données et la compatibilité entre versions. Aucun accès au VPS, déploiement, changement de secrets ou manipulation de production sans demande explicite. Ne jamais exposer de secrets, de certificats privés ni le contenu des fichiers .env.
- Avant toute modification, exécuter `git status -sb`, `git branch --show-current` et `git log -5 --oneline` dans chaque dépôt concerné. Préserver les changements locaux. Vérifier la branche et sa base, même après une interruption. Le frigo a été commencé sur `features/4-fridge-integration` dans les deux dépôts. Vérifier son état actuel avant de la réutiliser.
- `main` correspond à la production, `dev` à l’intégration. Travailler sur une branche dédiée issue de `dev` pour les fonctionnalités et corrections ordinaires, de `main` pour les correctifs urgents de production. Aucun développement direct sur main ou dev sauf demande explicite. Aucun commit, push ou merge sans demande explicite. Pas de force push, de nettoyage destructif ni d’écrasement du travail local.
- Vérifier les hypothèses du code existant. Reproduire les problèmes quand c’est possible, limiter les changements au besoin, ajouter des tests de régression adaptés et distinguer les défauts préexistants. Signaler les risques connexes sans élargir silencieusement le chantier.
- Avant de lancer un service ou un test connecté, vérifier la cible effective et isoler les données de développement. Ne jamais réinitialiser une base ni supprimer un volume Docker pour débloquer un test.
- Terminer par une revue du diff et du statut Git. Résumer les fichiers touchés, les vérifications, leurs résultats, les limites, les risques et les éventuelles étapes de déploiement.

## Architecture et conventions

- React 19, React Router 7, TypeScript, Vite, Tailwind CSS, DaisyUI, Lucide, Axios et Zustand. Vérifier package.json et conserver le gestionnaire npm et son lockfile. Respecter le style existant et éviter les refontes ou mises à niveau sans rapport.
- Consulter `app/routes.ts`, les pages dans `app/routes/protected`, les composants du domaine dans `app/components` et les contrats dans `app/types`. Respecter les alias existants. Réutiliser `app/api/apiClient.tsx` et `app/stores/auth.ts` pour les sessions et les appels authentifiés.
- Préserver la synchronisation des courses dans `app/stores/shopping_list.ts` avec ETag, If-None-Match et réponses 304. Éviter les requêtes redondantes. Si plusieurs écrans partagent le stock, envisager un store frigo en suivant les conventions existantes.
- Comparer les types avec les schémas FastAPI réels. Éviter les conversions en any, les identifiants inventés et la duplication de la normalisation. Distinguer une valeur absente d’un effacement explicite. Pour un champ date contrôlé, utiliser une chaîne vide quand la date est nulle.
- Ne pas embarquer de secret dans le bundle. Les contrôles d’interface complètent les autorisations serveur. Afficher des erreurs utiles en français sans détails techniques sensibles. Prévoir chargement, erreur, liste vide, perte de connexion et nouvelle tentative sans double envoi.

## Frigo et courses

- Points d’entrée principaux dans `app/routes/protected/fridge/fridge_home.tsx`, `app/components/fridge_components`, `app/routes/protected/shopping/shopping_in_progress.tsx` et les cartes de l’accueil. Vérifier le branchement des composants avant d’en créer de nouveaux.
- Faciliter l’usage mobile pendant les courses et le rangement. Garder les dates facultatives, les quantités ajustables et le choix de destination. Une présence en stock ne prouve pas qu’un achat a déjà été importé. Le serveur doit arbitrer les quantités restantes.
- Pour toute évolution, tester les actions tactiles, les modales au clavier, les libellés accessibles, les petits écrans et le bureau. Vérifier les dates calendaires autour de minuit et des changements d’heure. Ne pas dépendre uniquement de la couleur pour signaler une échéance.

## Vérifications depuis ce dépôt

- Lire les scripts de package.json. Utiliser `npm run typecheck` (génération des types React Router puis tsc) et `npm run build` selon le changement. Vérifier la configuration de build avant de l’utiliser. Ne pas modifier les sorties générées à la main.
- Pour un contrôle interactif, vérifier d’abord que l’URL API cible le développement, puis utiliser `npm run dev`. Exécuter les tests disponibles. Si aucun test automatisé ne couvre le changement, documenter le parcours vérifié et les cas restant à tester.
- Lors de la reprise initiale, tsc signalait une date nullable dans `FormImportFromShoppingList.tsx`. Recontrôler ce constat avant de l’attribuer à un nouveau changement.
