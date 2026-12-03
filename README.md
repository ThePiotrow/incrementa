# Incrementa

Framework TypeScript pour jeux incrémentaux, en phase de refonte.

Les jeux et tests de l’itération précédente ont été archivés le **22 octobre 2026**.
L’objectif est de définir la prochaine architecture avant de construire de nouveaux exemples.

- [Décisions à prendre pour la nouvelle version](docs/redesign/decisions.md)
- [Pistes d’API explorées](docs/authoring-ideas.md)
- [Archive récupérable de l’itération précédente](archive/2026-10-22-before-redesign/ARCHIVE.md)

## État du dépôt

`packages/` conserve le socle existant comme référence. Son organisation et ses API peuvent
être ajoutées, supprimées, renommées, fusionnées ou remplacées si la justification est concrète.
La documentation technique existante décrit ce socle ; elle ne constitue pas la spécification
de la prochaine version.

Les anciens jeux, démonstrations et tests ne font plus partie du workspace actif. Il n’y a
actuellement **aucun jeu ni aucune suite de tests actifs**. Les résultats historiques ne valent
pas validation de la nouvelle architecture, qui reste à définir.

## Vérifier le socle conservé

Node 22+ et pnpm 11.9.0 :

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm verify
```

À ce stade, `verify` compile et vérifie les types des bibliothèques conservées. Cette commande
n’exécute aucun test de comportement. Les commandes `test`, `life`, `garden`, `example`,
`scenario` et `scenarios` ont été retirées avec l’archivage des anciens jeux et tests.

Le workspace ne comprend que `packages/*`. L’archive contient les sources courantes, y compris
les modifications non commitées, les configurations précédentes et un manifeste de vérification.

## Méthode de conception

Chaque choix important doit préciser le problème, les options, les conséquences, un exemple
d’utilisation et la manière de le vérifier. Les changements incompatibles sont autorisés.
Le mélange du langage déclaratif et des mécaniques métier est une hypothèse à explorer ;
la réactivité et les autres pistes restent des possibilités à évaluer.
