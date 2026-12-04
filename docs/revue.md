# Incrementa · Revue de la refonte

Cette branche permet de relire la refonte. Les imports restent sous `@incrementa` ; aucun
paquet n’est publié sur npm et aucune licence open source n’a été ajoutée.

## Démarrage rapide

Sur cette branche, utiliser Node 24.23.0 LTS (`.nvmrc`) et pnpm 12.26.0. Si nvm est
installé : `nvm install && nvm use`.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm example
pnpm inspector
```

L’exemple doit afficher deux lingots, quatre unités de minerai et deux cuissons achevées hors
session à 32 secondes simulées. L’inspecteur s’ouvre sur **http://127.0.0.1:4176**. Il est en lecture
seule ; tester `recipe.start` à l’état initial doit expliquer pourquoi le minerai manque.

Pour diagnostiquer sans navigateur :

```sh
pnpm inspect production extractor
pnpm inspect action recipe.start '{"recipeId":"smelt"}'
pnpm verify:pack
```

La dernière commande fabrique cinq archives temporaires, puis installe et compile un consommateur
neuf hors du workspace. Elle ne contacte pas npm pour publier. Elle peut télécharger les
dépendances publiques ; `pnpm verify:pack --offline` fonctionne quand elles sont en cache.

## Relire le diff

Comparer le commit de référence `6f3133b` à la branche de revue. La base contient la
refonte antérieure ; les commits suivants isolent les changements à relire.

Ordre de revue conseillé :

1. **Reprise et atomicité** : `packages/core/src/timeline.ts`, `packages/runtime-local/` et
   `tests/current/runtime.test.mjs`. Un recul d’horloge ne rejoue pas le temps déjà compté ;
   une file préexistante peut dépasser l’ancien plafond. Le travail créé pendant un rattrapage
   reste borné, et l’avance est synchrone. Les événements observés ne sont pas un journal durable.
2. **Contrat auteur** : `docs/authoring-actions.md`, `packages/engine/src/index.ts` et
   `tests/current/actions.test.mjs`. Vérifier le refus d’une action avant la mutation et
   le chemin recommandé qui déduit les entrées des schémas enregistrés.
3. **Mécaniques jouables** : `docs/catalogue.md`, `tests/current/catalogue.test.mjs` et
   `examples/atelier/`. Comparer les stocks et les événements après un saut ou des avances
   fractionnées avec sauvegarde. Les saisons sont locales et ponctuelles.
4. **Intégrations** : `docs/integrations.md` et `tests/current/tooling.test.mjs`. L’exemple
   serveur démontre révision et idempotence ; il ne fournit pas d’authentification,
   de base de données ni d’API de jeu à exposer.

Si une publication devient souhaitée plus tard, la licence et le contrôle du scope npm restent
deux décisions séparées. Aucune réservation de nom ni publication n’a été effectuée.
