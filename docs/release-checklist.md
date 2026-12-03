# Préparer une distribution d’Incrementa

Les cinq paquets restent **privés**, et le dépôt n’est pas publié par les commandes ci-dessous.

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm verify:pack
pnpm bench
```

- Vérifier les deux LTS prises en charge (Node 22 et 24).
- `verify:pack` construit cinq archives temporaires, vérifie leurs exports et résout les
  dépendances internes vers ces mêmes archives. Un consommateur hors du workspace installe
  et vérifie les types et les imports publics. `--offline` dépend du cache des dépendances publiques.
- `bench` mesure la médiane de cinq passages après échauffement : 5 000 échéances déjà triées et
  une heure de production de 100 producteurs. La génération du contenu ne fait pas partie
  des mesures ; ces chiffres ne promettent pas un temps maximum sur les appareils des joueurs.
- Avant publication : choisir une licence et confirmer les droits sur les sources, réserver
  ou confirmer le contrôle du scope npm, vérifier les paramètres de provenance et d’accès,
  documenter les compatibilités de sauvegarde, puis valider explicitement le tag et la version.
  Le registre public a renvoyé 404 pour les cinq noms `@incrementa/*` le 3 décembre 2026.
  Cela ne prouve ni la disponibilité du scope ni la possibilité d’y publier ; aucun compte
  n’a été utilisé et aucun nom n’a été réservé.
- Publier les bibliothèques selon leurs dépendances : cœur avant moteur et décorateurs, moteur
  avant mécaniques et runtime local. Ne pas inclure les anciens jeux ni les sauvegardes.
