# Incrementa

Framework TypeScript pour jeux incrémentaux, en phase de refonte.

Les jeux et tests de l’itération précédente ont été archivés le **22 octobre 2026**.
La refonte avance par contrats testés, avec un petit consommateur de référence.

- [Décisions à prendre pour la nouvelle version](docs/redesign/decisions.md)
- [Pistes d’API explorées](docs/authoring-ideas.md)
- [Atelier de référence et diagnostic CLI](examples/atelier/README.md)
- [Catalogue jouable : stocks, recettes, recherche, loot, prestige, automatisation et saisons](docs/catalogue.md)
- [Intégrations UI, stockage et serveur](docs/integrations.md)
- [Guide de revue de la refonte](docs/revue.md)
- [Vérifier la distribution locale](docs/release-checklist.md)
- [Archive récupérable de l’itération précédente](archive/2026-10-22-before-redesign/ARCHIVE.md)

## État du dépôt

`packages/` conserve le socle existant comme référence. Son organisation et ses API peuvent
être ajoutées, supprimées, renommées, fusionnées ou remplacées si la justification est concrète.
La documentation technique existante décrit ce socle ; elle ne constitue pas la spécification
de la prochaine version.

Les anciens jeux, démonstrations et tests restent archivés. L’atelier actif est un scénario
minimal : il sert à éprouver les imports publics, pas à définir le contenu d’un futur jeu.

## Vérifier le socle conservé

Node 24.23.0 LTS (version de développement dans `.nvmrc`) et pnpm 12.26.0.
Le workspace reste compatible avec Node 22. L’installateur `npx get-pnpm` nécessite Node 22.13 ou une version ultérieure.

Avec nvm : `nvm install && nvm use`.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm verify
```

`pnpm test` compile et exécute les tests de comportement via `node:test`.
`pnpm verify` compile, vérifie les types et exécute cette même suite.
Les tests importent les paquets par leurs exports publics et couvrent notamment les longues
absences et les reculs d’horloge. Les anciens scénarios de jeu restent archivés.

Le workspace ne comprend que `packages/*`. L’archive contient les sources courantes, y compris
les modifications non commitées, les configurations précédentes et un manifeste de vérification.

## Méthode de conception

Chaque choix important doit préciser le problème, les options, les conséquences, un exemple
d’utilisation et la manière de le vérifier. Les changements incompatibles sont autorisés.
Le mélange du langage déclaratif et des mécaniques métier est une hypothèse à explorer ;
la réactivité et les autres pistes restent des possibilités à évaluer.
