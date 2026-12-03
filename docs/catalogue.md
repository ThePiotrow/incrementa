# Catalogue mécanique actif (V1)

Le paquet `@incrementa/mechanics` fournit deux entrées. `createGame` conserve le jeu standard (achat, production, nœuds, équipement). `createCatalogueGame(content, catalogue)` accepte la même définition, plus une configuration opt-in, validée et un état portant `extension`. Ce n’est ni un langage de formules ni une récupération implicite des anciens exemples archivés.

## Stocks

```ts
{ id: 'acier', initialAmount: '0', stock: { capacity: '100', overflow: 'clip' } }
```

Sans `stock`, l’ancien comportement sans plafond reste valable. Avec un stock, le solde de départ et les états chargés ne peuvent pas dépasser le plafond. La politique transactionnelle s’applique aux crédits par récompense, recette et loot : `clip` (par défaut) compte séparément le montant accepté et jeté, `reject` refuse l’effet si le montant ne tient pas. Une limite par sortie peut resserrer un plafond, jamais l’augmenter. Les sorties qui dépassent leur limite après baisse d’une capacité dynamique refusent sans effacer le stock.

La **production passive clippe toujours**, même sur un stock transactionnel `reject`. Atteindre la capacité hors connexion ne bloque donc pas avance, rattrapage ou action de dépense ultérieure. Le taux de production n’est pas rerouté vers un autre stock. La prise en compte du plafond aux frontières ne modélise ni une consommation en flux, ni un déclenchement au moment précis du remplissage. Les actions maison doivent employer `resourceOutput` ou `creditResource` pour bénéficier de cette politique ; la validation finale rejette néanmoins un état standard avec stock hors limites.

## Catalogue

| Mécanique | Appel | Sémantique |
|---|---|---|
| Recette | `recipe.start { recipeId }` | Débite les coûts une seule fois à la réservation. Planifie une échéance positive, à la milliseconde. L’achèvement crédite toutes les sorties ou aucune. |
| Recette bloquée au terme | `recipe.claim { jobId }` | Si une sortie transactionnelle refuse, le travail reste réservé et signalé comme bloqué ; l’horloge continue. Une réclamation réessaie sans redébiter, après libération des stocks. Pas d’annulation ni de remboursement en V1. |
| Loot | `loot.open { tableId }` | Un tirage pondéré par achat, ressource ou instance de collectible. Graine/curseur et compteur d’instances font partie de la partie. Un refus rejette ensemble coût, tirage et mutation ; pas de source de hasard autoritaire. |
| Recherche | `research.levelUp { researchId }` | Niveaux successifs (coûts et bonus cumulatifs), pas de durée ni d’exclusions. Le bonus modifie les intervalles suivants et figure dans `explainCatalogueProduction`. |
| Prestige | `prestige.perform {}` | Seuil au-dessus du stock initial, récompense sur une ressource distincte et conservée. Remet les autres ressources, producteurs, nœuds, équipements et recherches à l’état initial. Conserve objets, RNG et compteurs. Refuse si des recettes subsistent ou si la récompense ne tient pas entièrement. |

Le coordinateur avance la production jusqu’à chaque échéance, applique les achèvements dans l’ordre d’enregistrement à date égale puis produit jusqu’à la cible. Une commande à cette date vient **après** ces achèvements. En V1, l’heure logique suit l’heure de simulation de la partie et ne propose pas de pause ou de changement de vitesse. Comparer les stocks, niveaux, travaux et événements lors de rattrapages fractionnés ; le numéro de révision est volontairement lié au nombre de transactions. Les nombres restent arrondis selon le contrat décimal du cœur.

## Achats automatiques et saisons ponctuelles

- `autobuyers: [{ id, producerId, firstAttemptAtMs, intervalMs, maxAttempts, quantity? }]` programme des achats avec **la même disponibilité, les mêmes ressources et le même coût géométrique** qu’un achat manuel. Maximum 16 règles, 500 essais par règle (8 000 tentatives sur la durée totale de la partie), puis `autobuyer.completed`. Une tentative refusée compte aussi et publie le motif ; pas de boucle au même instant ni de réactivation après prestige. À échéance commune, l’ordre est celui de la déclaration. Le premier délai et la cadence sont strictement positifs.
- `seasons: [{ id, startAtMs, endAtMs, modifiers }]` décrit jusqu’à 64 fenêtres **non superposées**, aux bornes exprimées en millisecondes après l’époque de création de la partie, enregistrée dans sa sauvegarde. Une saison qui commence à 0 est déjà active à la création ; pas d’événement `started` artificiel dans le premier rattrapage. La plage est `[startAtMs, endAtMs)`. Pas de répétition, calendrier civil, réseau ni saison serveur.
- À la même date : production de l’intervalle écoulé avec les anciens bonus, **fin de saison → début de saison → recettes en ordre d’inscription → achats automatiques en ordre de déclaration → commande manuelle**. Le nouveau bonus s’applique à l’intervalle suivant. Les événements terminaux ne se répètent pas au chargement ni à un autre rattrapage. Les essais et saisons ne sont pas remis à zéro par le prestige.

L’état persistant du catalogue inclut désormais son époque et le compteur de tentatives de chaque règle. Les sauvegardes expérimentales antérieures à ces champs ne sont pas migrées : versionner `rulesVersion` en modifiant le schéma ou les règles.

## Hors périmètre

Ni cycles de production, ni recettes à entrées continues, ni annulation/réservation remboursable, ni migration de sauvegarde ou synchronisation serveur.

Les tests du catalogue utilisent les imports ESM publics : `node --test tests/current/catalogue.test.mjs` après compilation.
