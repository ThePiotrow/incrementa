# Atelier : consommateur de référence

Depuis la racine : `pnpm example`. Aucun paquet supplémentaire ni ancien jeu à réactiver.

Le contenu de départ est déclaré en TypeScript avec `satisfies GameContent`. Le scénario achète
un extracteur pour 10 pièces et démarre deux fontes à huit secondes, pour six unités de minerai
chacune. L’atelier est fermé pendant les deux fins de cuisson. Après 32 secondes simulées,
il affiche deux lingots et quatre unités de minerai. L’horloge est contrôlée et la recette est
exécutée par `pnpm verify`.

Commandes de diagnostic, sans modifier la partie :

```sh
pnpm inspect status
pnpm inspect production extractor
pnpm inspect action producer.buy '{"producerId":"extractor","quantity":1}'
pnpm inspect --game mon-jeu.json status ma-sauvegarde.json
```

Sans `--game`, le diagnostic utilise le contenu de l’atelier. Avec `--game`, le fichier doit être
une définition JSON du catalogue standard. Le diagnostic ne charge pas de code d’extension.
Un éventuel fichier de sauvegarde est validé, mais jamais réécrit ni avancé jusqu’à l’heure actuelle.
