# Écrire une action dans un petit jeu

Pour un jeu utilisant les mécaniques standard, choisissez une déclaration TypeScript
comme source commune du nom, du schéma et du traitement. Avec `actionFor` et
`createGameWithActions`, aucune table d’identifiants à recopier.

```ts
import { actionFor, defineOutputs } from '@incrementa/core';
import { amountSchema, createGameWithActions, resourceOutput } from '@incrementa/mechanics';
import type { GameDefinition, GameState } from '@incrementa/mechanics';

const action = actionFor<GameState, GameDefinition>();
const rewards = defineOutputs<GameState, GameDefinition>()({
  coins: resourceOutput({ resourceId: 'coins' }),
});
const collect = action({
  id: 'quest.collect',
  input: amountSchema,
  run(context, amount) {
    rewards.for(context).coins(amount);
    return [];
  },
});
const game = createGameWithActions({
  id: 'quest', rulesVersion: '1',
  resources: [{ id: 'coins', initialAmount: '0' }],
}, [collect]);
const result = game.dispatch(game.createState(), 'quest.collect', '25');
```

Changer l’identifiant ou le type du schéma change les appels autorisés à la compilation.
Utilisez des identifiants littéraux et conservez le type de la collection des actions
(un tableau littéral, un tuple `as const` ou un tableau de types précis) pour empêcher
un élargissement à des identifiants arbitraires. Le traitement reçoit la sortie validée
du parseur. Avec un schéma Zod à transformation, l’appel utilise son type d’entrée
et le traitement son type de sortie ; avec un simple objet `parse`, la forme retournée
est prise comme forme d’appel typée. Une vérification TypeScript n’évite jamais la
validation d’une entrée externe : utilisez `dispatchUnknown` pour ces appels.

L’option `check` peut renvoyer `denied(code, message)` pour un refus métier.
Le moteur vérifie `availability` sur l’état avancé à l’heure de la commande,
avant de permettre `execute`, même pour un objet `RegisteredAction` écrit à la main.
Cette vérification reçoit une copie gelée de l’état et de l’entrée. Si elle refuse,
l’avance et l’action ne sont pas publiées. Les actions construites avec le helper
vérifient également leur propre précondition lorsqu’elles sont appelées directement.
Les parseurs et contrôles doivent rester purs : ils peuvent être exécutés plus d’une fois.

Vous pouvez toujours assembler des modules séparés via les options de création.
Les décorateurs standard restent facultatifs : `decoratedModule(instance)` ne
réfléchit pas les types des méthodes. Cette voie historique utilise un catalogue
explicite lorsqu’on veut typer les actions personnalisées ; elle n’offre pas
l’inférence du chemin ci-dessus. Une classe métier peut aussi servir de
collaborateur d’un `run` de la déclaration typée sans décorateur.
