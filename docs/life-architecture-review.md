> Référence du socle précédent. Les jeux et tests associés sont dans [l’archive](../archive/2026-10-22-before-redesign/ARCHIVE.md). La nouvelle conception est suivie dans [la liste de décisions](redesign/decisions.md).

# Incrementa : critique à partir d’une simulation de vie

## Verdict et périmètre

Incrementa sait déjà exécuter des actions transactionnelles sur un état personnalisé. En revanche,
ses mécaniques standard et ses exemples d’écriture donnent beaucoup de place aux producteurs
continus. Une simulation de vie met au jour trois besoins différents : une chronologie discrète,
des décisions bloquantes et du hasard rejouable.

Cette implémentation ajoute un scénario jouable et testé, et deux primitives publiques dans
`@incrementa/core` : calendrier logique et RNG sérialisable. Les calculs de démographie, de famille,
de carrière et de finances sont des règles originales du scénario. Ils ne prétendent pas reproduire
la totalité de 1in8b ni valider ses données. Le bundle analysé n’est pas une dépendance.

Les changements incompatibles étaient autorisés. Aucun n’était nécessaire pour les problèmes
effectivement rencontrés : les contrats génériques existants permettent d’introduire ces solutions.
Préserver une API n’est pas un objectif absolu ; la remplacer sans gain concret ne l’est pas davantage.

## 1. Critique : confondre temps observé et temps de jeu rend les pauses incorrectes

**Cas concret.** Une vie atteint l’école à 6 secondes. Le joueur revient une heure plus tard et doit
encore choisir. Si l’âge est calculé depuis `state.time`, l’absence fait vieillir le personnage pendant
une décision bloquante. Si un système force `state.time` à rester à 6000, le moteur le remet à la cible
et les actions/runtime ne respectent plus leur contrat de temps.

**Solution implémentée.** Le calendrier logique possède son propre temps et sa propre pause.
Le moteur garde la responsabilité du temps observé. La pause consomme le temps observé sans créer
de dette de simulation. Les deux notions sont explicites, et le code n’utilise aucun `Date.now()`
dans le moteur ou dans les règles de vie.

```ts
// Dans le système qui coordonne la vie :
advanceTimeline(state.timeline, target - state.time, entry => {
  // L’état est un brouillon transactionnel ; le calendrier est déjà à l’échéance.
  if (entry.value === 'year') completeYear(state, definition, events);
  else lifeEvent(state, definition, events);
});

// À l’âge d’une décision :
state.pending = { id: 'school', at: state.timeline.time };
state.timeline.paused = true;

// Après validation de la réponse :
state.pending = null;
state.timeline.paused = false;
```

**Limite explicite.** Cela suspend ce calendrier, pas tous les systèmes enregistrés dans le moteur.
Un jardin indépendant pourrait continuer à produire pendant une décision de vie. Les mécaniques
qui doivent être suspendues ensemble doivent partager ce coordinateur. Une pause globale implicite
aurait des conséquences indésirables sur ce cas de composition.

## 2. Critique : des systèmes exécutés en série ne constituent pas un ordonnanceur global

**Cas concret.** À la même échéance, les finances prélèvent des frais universitaires, les études se
terminent et le risque de décès est évalué. Avancer séparément trois systèmes jusqu’à la cible peut
appliquer un diplôme rétroactivement aux revenus ou produire des événements après un décès.

**Solution implémentée.** Un coordinateur commun avance jusqu’aux échéances réelles. Dans la vie,
le règlement de l’année écoulée précède le nouvel âge, les changements de carrière, la mortalité et
l’ouverture éventuelle d’une décision. Le décès supprime les échéances futures. L’ordre n’est pas
déduit accidentellement de l’ordre d’enregistrement des modules.

```ts
const timeline = createTimeline<'event' | 'year'>();
schedule(timeline, yearMs / 2, 'event');
schedule(timeline, yearMs, 'year');
advanceTimeline(timeline, elapsed, entry => handleBoundary(entry));
```

À échéance égale, la séquence d’insertion départage les entrées, y compris celles ajoutées par un
handler à l’instant courant. Une limite de traitements protège contre une boucle de réinscription
à délai nul. Dans `GameEngine`, son dépassement annule l’ensemble du brouillon, tirages inclus.

**Alternative écartée.** Généraliser immédiatement un ordonnanceur couplant n’importe quel système
continu et discret. Un tel ordonnanceur doit définir priorités, réservations, simultanéité et
conditions de réveil. Les besoins présents prouvent l’utilité d’une file logique, pas encore celle
d’un protocole universel. Le calendrier n’est donc pas présenté comme une solution automatique aux
cycles de production, à la contention ou aux seuils continus.

## 3. Critique : une source aléatoire extérieure peut casser l’atomicité

**Cas concret.** Une action tire un événement puis échoue à une validation. Le moteur annule son
état, mais une fermeture mutable `rng()` a déjà avancé. Réessayer ne produit plus le même résultat.
`Math.random()` empêche en outre de reprendre précisément une sauvegarde.

**Solution implémentée.** L’identité du générateur et son curseur appartiennent à l’état JSON.
Chaque tirage modifie le brouillon, et non une fermeture partagée.

```ts
const random = seedRandom('une-vie');
const country = weightedRandom(random, countries.map(value => ({
  value, weight: value.birthWeight,
})));
const survives = !randomChance(random, annualMortality);
// Sauvegarder random conserve algorithm, seed et cursor.
```

Le mapping de la graine et l’algorithme `mulberry32-v1` sont versionnés et documentés dans le code.
Un test fixe les sorties entières connues pour la graine numérique 1. Le scénario refuse un état
dont la graine ne correspond pas à sa définition. Les aides vérifient leurs paramètres avant de
consommer le flux ; les probabilités 0 et 1 consomment elles aussi un tirage, selon un contrat explicite.

**Limites.** Il s’agit d’un PRNG de jeu avec au plus 2^32 tirages, pas d’un générateur cryptographique.
Les helpers suivent les poids et la résolution du flux 32 bits ; ils ne constituent pas un outil
statistique d’échantillonnage à précision arbitraire. Un serveur autoritaire devrait choisir les graines,
contrôler le temps et persister transactionnellement les commandes. Le PRNG ne fournit aucune autorité.

## 4. Critique : tout représenter comme une ressource déforme les règles métier

**Cas concret.** La santé est bornée à 100, une dette n’est pas un solde disponible, et une relation
parent-enfant n’est pas un producteur. Étendre les ressources standard pour accepter arbitrairement
des valeurs négatives rendrait moins claires les garanties d’achat et de production existantes.

**Solution implémentée.** Utiliser directement le moteur générique avec un modèle de domaine strict :

```ts
type Finances = { cash: string; debt: string };
function settle(state: Finances, flow: string): void {
  const net = quantity(state.cash).sub(state.debt).add(flow);
  state.cash = net.compare('0') >= 0 ? net.toString() : '0';
  state.debt = net.compare('0') < 0 ? quantity('0').sub(net).toString() : '0';
}
```

La validation interdit de conserver simultanément des liquidités positives et une dette positive :
les règles de ce jeu remboursent d’abord la dette. Les jauges sont des entiers 0–100. La famille
possède des identités et des dates de naissance. La monnaie utilise `Quantity`, y compris ses taux ;
les probabilités et les calculs de santé utilisent des nombres bornés.

**Conséquence pour le framework.** `@incrementa/mechanics` doit être présenté comme une bibliothèque
optionnelle de mécaniques incrémentales, et `GameEngine` comme le socle indépendant. C’est déjà vrai
dans le code ; le scénario et les liens de documentation en apportent une démonstration concrète.
On ne crée pas un second moteur et on n’affaiblit pas les invariants des ressources standard.

## 5. Critique : valider uniquement les types ne protège pas la cohérence d’une sauvegarde

**Cas concret.** Un état peut contenir des nombres valides tout en annonçant 12 ans avec un calendrier
de 6 ans, une décision universitaire à 3 ans, une queue désordonnée ou un personnage mort qui continue
à recevoir des revenus. Un `z.object()` sans règles croisées ne détecterait pas ces incohérences.

**Solution implémentée.** Deux niveaux : schémas stricts de forme et validations métier de chronologie.

```ts
validateTimeline(state.timeline);
if (state.age !== Math.floor(state.timeline.time / definition.yearMs)) fail('age disagrees');
if (state.timeline.paused !== (state.phase === 'dead' || state.pending !== null)) fail('invalid pause');
// Le vrai codec vérifie aussi les échéances exactes, la famille et le journal.
```

Le codec ne reconstruit pas silencieusement un calendrier manquant et ne réinitialise pas une vie
incompatible. Une version future devra fournir une migration explicite ou un refus compréhensible.
Ce contrôle de cohérence n’est pas un dispositif anti-triche : un utilisateur peut fabriquer un état
local cohérent mais fictif. L’historique est limité à 5000 entrées dans cette tranche verticale ; une
édition plus longue demanderait une politique d’archivage, pas une validation toujours plus coûteuse.

## 6. Critique : les événements techniques ne remplacent pas l’historique métier

**Cas concret.** `DomainEvent.data` contient uniquement des chaînes et les événements retournés par
une transition ne sont pas conservés automatiquement. En faire le seul journal ferait disparaître
la trajectoire au rechargement et mélangerait notifications et persistance.

**Solution implémentée.** Chaque fait ajoute une entrée structurée au journal sauvegardé et produit
une notification `DomainEvent`. L’UI lit le premier, les consommateurs peuvent observer la seconde.

```ts
state.journal.push({ at: state.timeline.time, age: state.age, type, text, amount });
events.push({ type, data: { at: String(state.timeline.time), age: String(state.age), text } });
```

On pourrait rendre les événements génériques et typer leurs payloads dans une évolution ultérieure,
mais cela ne dispenserait pas d’un journal explicite ni ne créerait un event store durable. La
solution actuelle est implémentée sans prétendre avoir réalisé ces deux chantiers distincts.

## Validation et bilan de compatibilité

- `tests/timeline-random.test.mjs` : égalités d’échéances, réinscription, pause, reprise JSON,
  limites, annulation transactionnelle et vecteur RNG.
- `tests/life.test.mjs` : avancées découpées, reprise pendant un choix, branches scolaires,
  dette/remboursement, famille, retraite, décès, commandes invalides et cohérence des sauvegardes.
- `pnpm scenario life` : une vie complète, avec sauvegarde/relecture à chaque transition.
- `pnpm life` : interface locale utilisant exactement le même moteur et la même sauvegarde de session.
- `pnpm verify` : compilation, types, tests, consommation des paquets et scénarios existants.

Les ajouts publics sont additifs ; aucun ancien format de sauvegarde n’est modifié. La vie introduit
son propre schéma version 1. Les exemples de loot et d’événement existants gardent leur comportement :
les migrer ici aurait augmenté le périmètre et changé leurs contrats de hasard sans nécessité.
Le calendrier et le RNG communs sont désormais disponibles pour une migration explicite et testée.
