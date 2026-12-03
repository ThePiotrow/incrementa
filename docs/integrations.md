# Intégrer Incrementa

- **UI.** Une seule `LocalSession` par partie ; `session.watch` relie un sélecteur au rendu et renvoie
  son désabonnement. Créer et fermer la session au niveau de l’écran racine, pas lors de chaque rendu.
  Le moteur n’importe pas de framework UI.
- **Navigateur.** Injecter `new BrowserGameRepository(window.localStorage)`. Le runtime n’accède
  jamais au DOM lui-même. Une seule instance est autorisée à écrire sur une même clé ; ni
  `localStorage` ni l’adaptateur mémoire ne donnent de coordination inter-onglets.
- **Node local.** `FileGameRepository` dans `tools/` est un exemple avec remplacement par renommage
  dans le même répertoire. Il refuse les clés comportant un chemin. Il ne garantit ni la
  durabilité après coupure de courant ni la coordination entre plusieurs processus.
- **Serveur faisant autorité.** `createAuthority` dans `tools/authority-example.mts` démontre
  une commande avec temps serveur, révision attendue et identifiant idempotent. L’hôte injecte
  un stockage transactionnel déjà limité à une sauvegarde autorisée ; il doit garantir une
  seule écriture du couple sauvegarde/reçus et diffuser uniquement les transitions non rejouées,
  après confirmation. L’authentification, le protocole HTTP de jeu, la base de production, la
  rétention des reçus et la validation de taille des requêtes restent à la charge de l’hôte.

L’[atelier](../examples/atelier/README.md) et le diagnostic CLI sont les points d’entrée de
référence. `pnpm inspector` lance un inspecteur visuel de l’atelier sur `http://127.0.0.1:4176`. Le serveur
ne fournit que le scénario d’exemple et des diagnostics en lecture seule. Un adaptateur
multi-écrivains et un serveur de jeu générique ne font pas partie de cette recette.
