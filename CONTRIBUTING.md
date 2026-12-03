# Contribuer pendant la refonte

Commencer par [la liste de décisions](docs/redesign/decisions.md). Les anciennes applications,
tests et configurations sont consultables dans [l’archive](archive/2026-10-22-before-redesign/ARCHIVE.md).
Le socle présent sous `packages/` reste disponible comme référence.

## Liberté de modification

Tous les éléments existants peuvent être ajoutés, supprimés, fusionnés ou renommés, y compris
avec des changements incompatibles. Justifier un changement avec :

1. Le problème concret et un exemple de jeu qui le révèle.
2. Les options étudiées, leurs avantages et leurs coûts.
3. La solution et un exemple de code utilisateur.
4. Ses conséquences sur l’exécution, les sauvegardes et la composition.
5. Des critères de validation fonctionnels et, lorsque pertinent, des mesures de performance.

Une proposition dans la liste n’est pas une décision acceptée. Documenter les choix retenus
avant de les traiter comme des contraintes pour les autres composants.

## Vérifications actuelles

```sh
pnpm install --frozen-lockfile
pnpm verify
```

La commande `pnpm verify` compile les paquets, vérifie leurs types et exécute les tests dans
`tests/current/`. Pour n’exécuter que la suite de comportement, lancer `pnpm test` (qui
compile aussi les paquets). Les tests historiques restent dans l’archive.

Tester les contrats via les exports publics, avec une horloge et des graines explicites.
Un test TODO de régression exprime le résultat souhaité sans faire échouer la suite ;
retirer le marqueur TODO quand le correctif est livré.

## Précautions de travail

- Conserver l’archive récupérable et distinguer références historiques et spécifications nouvelles.
- Préserver les modifications locales qui ne relèvent pas du chantier en cours.
- Séparer les mesures de performance des objectifs encore non mesurés.
- Décrire les frontières de confiance et de persistance ; un type TypeScript ne valide pas une donnée externe.
- Garder l’identité des parties et la portée des transactions explicites dans les exemples d’autowiring.
- Évaluer le langage sur des cas concrets ; une syntaxe proposée n’est pas une API déjà implémentée.
