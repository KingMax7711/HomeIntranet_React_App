# Notes de version de NestBoard

Le profil authentifié fournit `app_version` à partir de `APP_VERSION`. Le footer utilise la session existante. Avec une ancienne API qui omet ce champ, `VITE_REACT_APP_VERSION` reste un recours pour l’affichage uniquement.

## Préparer une publication

1. Rédiger les textes en français dans `next.ts`. Un brouillon ne porte ni numéro ni date. Conserver des identifiants stables pour chaque changement.
2. Choisir l’importance éditoriale. `major` prévoit le tour de découverte, `minor` un encart et `patch` l’historique seul. L’importance ne découle pas du numéro. Les entrées avec `discovery` définissent les étapes dans leur ordre d’affichage.
3. Quand la date et le numéro sont décidés, copier le contenu dans un module indépendant nommé d’après la version. Remplacer le type `ReleaseContent` par `Release`, renommer la constante et ajouter `version` au format X.Y.Z et `date` au format AAAA-MM-JJ. Ne jamais importer le brouillon depuis une publication.
4. Importer la constante dans `index.ts` et l’ajouter en tête de `published` (ordre décroissant). Vérifier les destinations dans `catalog.ts`, puis exécuter `node --test tests/releases.test.cjs` et `npm run typecheck`.
5. Livrer le frontend qui contient les notes et utiliser le même numéro dans `APP_VERSION` côté API. Aucune variable supplémentaire à renseigner dans le frontend.

### Version 1.2.0 du 28 décembre 2026

La fiche [Des courses au frigo](1.2.0.ts) figure en tête du [catalogue](index.ts). Elle contient 19 changements, dont le nouvel import E.Leclerc, les invitations à usage unique et la reconnexion. La visite conserve les étapes `shared-fridge`, `push` et `shopping-export`. La date correspond au jour prévu pour la sortie. Si la livraison est décalée, ajuster la date de la fiche avant la fusion.

Pour tester la visite réelle sur la branche de release, utiliser une API de test avec `APP_VERSION=1.2.0` et ouvrir une nouvelle session. Un compte ayant vu `preview` peut encore découvrir la 1.2.0. Si l’API annonce toujours la 1.1.3, cette version reste affichée et les nouveautés de la 1.2.0 restent masquées.

Après archivage, laisser `nextRelease` à `null` dans [next.ts](next.ts) jusqu’au prochain brouillon.

Depuis la racine du frontend sous PowerShell, contrôler la présence de la fiche dans le catalogue publié.

```powershell
$env:NESTBOARD_RELEASE = "1.2.0"
try {
    node --test tests/releases.test.cjs
    if ($LASTEXITCODE) { throw "Publication à vérifier" }
} finally {
    Remove-Item Env:NESTBOARD_RELEASE
}
```

Ce contrôle échoue si la fiche manque au catalogue. Garder la variable de test hors des fichiers d’environnement. Vérifier ensuite le build de production avec un compte neuf. Attendre le tour à l’accueil, les 19 changements et les cinq fiches précédentes dans l’historique.

## Aperçu et historique

Lorsqu’un brouillon existe, sur le serveur de développement, la page protégée `/whats_new` prévisualise `next.ts` avec le badge « Aperçu » et affiche toutes les versions stables archivées. L’accueil de développement permet de tester l’ouverture automatique avec cette même clé `preview`. Une progression déjà enregistrée empêche une nouvelle ouverture automatique. Le build de production exclut le brouillon.

Les cinq premières fiches reprennent les changements entre les tags stables du frontend, de `v1.0.0` à `v1.1.3`. Les dates correspondent aux commits de ces tags, pas nécessairement au jour de déploiement sur le VPS.

## Lecture

Appeler `releaseNotes(user?.app_version)` avec la valeur du serveur. Seule la version stable exacte peut alimenter l’annonce. Le préfixe v est accepté. Les versions antérieures sont triées par numéro décroissant. Une version stable sans fiche peut afficher l’historique antérieur, sans annoncer une version de remplacement. Une préversion ou une version indéterminée ne sélectionne aucune fiche.

Les textes et les illustrations sont des contenus éditoriaux publics. Ne jamais y intégrer de données personnelles, de HTML à interpréter ou de lien fourni par un utilisateur. Les destinations sont les clés de la table des routes internes.

## Découverte interactive

Le bouton de la page ouvre un tour si la version contient des entrées avec `discovery`. Sans étape, il mène directement aux changements. La propriété facultative `demo` choisit un exemple interactif parmi `stock`, `reminder` et `export`. Les exemples utilisent des données fictives. Seuls les boutons de copie et de téléchargement exportent le texte d’exemple, sur demande.

Les flèches du clavier et un balayage horizontal sur l’illustration changent d’étape. « Plus tard », la croix, Échap et un clic sur le fond mettent la découverte en pause sur cette page. La reprise conserve les essais tant que la page reste montée. Terminer le tour réinitialise les essais et réaffiche tous les changements.

## Suivi par compte

Pour chaque version consultée, le frontend initialise le suivi par `PUT /users/me/discovery/{version}` avec `status: "seen"`. Cette opération idempotente renvoie la progression existante. Le `GET` consulte cette progression sans enregistrer de visite. L’API accepte uniquement la version stable active. Le brouillon utilise la clé réservée `preview`, autorisée uniquement sur une API locale de développement.

Chaque étape enregistre son identifiant `id` avec le statut `paused`, ou `null` pour le sommaire. Garder ces identifiants stables, même si les étapes sont réordonnées. Chaque changement transmet la dernière révision connue. En cas de conflit, le client relit le choix enregistré sans acquitter la notification. Il retente une fois une fin de visite explicitement demandée, puis propose un nouvel essai. Une visite terminée reste terminée, même après une relecture. Le retour sur l’onglet actualise la progression hors visite active.

Seule l’étape est restaurée après rechargement. Les manipulations des exemples restent en mémoire sur la page. Une panne de synchronisation laisse le tour accessible et propose un nouvel essai. Les modifications non synchronisées peuvent être perdues si la page est fermée hors ligne.

## Déclenchement et cloche

Le menu signale les versions majeures et mineures non consultées. Pour une visite en pause, la pastille reste visible avec « À reprendre » jusqu’à la fin du parcours. Les correctifs et les versions sans fiche restent silencieux.

L’ouverture automatique est réservée à l’accueil sans redirection, après vérification des courses et avant toute interaction. Un formulaire, une fenêtre ouverte, une page masquée, une navigation ou des courses en cours la reportent. Sur une version majeure, le client demande à l’API de réserver la première ouverture pour le compte. « Plus tard » laisse la reprise manuelle dans le menu. Sur une version mineure, fermer l’encart enregistre la consultation.

La réservation et la notification interne partagent une transaction. La cloche étant liée au foyer, seuls les comptes rattachés à une maison reçoivent cette annonce personnelle. Elle ne déclenche aucun push. Ouvrir les notes ou terminer le tour la marque comme lue. Un lien vers une ancienne version ouvre son entrée dans l’historique si elle est encore disponible.

Le serveur de développement utilise la clé réservée au brouillon `preview`. Pour tester la première ouverture, utiliser un compte de développement n’ayant encore jamais consulté le brouillon. Une visite terminée peut aussi être rejouée manuellement depuis la page.
