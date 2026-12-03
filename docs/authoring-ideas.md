# Pistes pour l’API d’écriture d’Incrementa

Les syntaxes de ce document sont des propositions de conception, pas des API disponibles.
Les changements incompatibles sont autorisés, à condition de justifier leur utilité par des
cas concrets, leurs conséquences et des exemples d’implémentation. Aucune piste n’est encore
choisie comme architecture définitive.

## 1. Langage déclaratif TypeScript — piste conservée

Décrire les modèles, actions et modules avec `model()`, `action()` et `module()`.
Les déclarations servent de source commune pour les types, valeurs initiales, validations
et métadonnées. Les dépendances sont des références explicites, résolues automatiquement
pour la partie et le brouillon de transaction courants.

```ts
const Focus = enumeration('balance', 'study', 'work', 'health', 'social');
const Character = model('character', {
  age: integer().minimum(0).initial(0),
  health: gauge({ minimum: 0, maximum: 100, initial: 80 }),
  focus: Focus.initial('balance'),
});
const ChangeFocus = action('life.changeFocus', {
  uses: { character: Character },
  input: { focus: Focus },
  run({ character }, { focus }) { character.focus = focus; },
});
const Life = module('life', { models: [Character], actions: [ChangeFocus] });
```

Atouts : inférence, assemblage visible, peu de mécanismes implicites. Risques : produire un
simple habillage de Zod ou un langage trop vaste. Les invariants croisés doivent rester
explicites. Zod peut être un détail interne ; le langage public doit exprimer des concepts
du jeu, pas imposer un outil de validation particulier.

## 2. Classes, décorateurs et injection — piste conservée

Écrire les objets métier et leurs méthodes dans des classes. Les décorateurs décrivent
les champs persistants et les rôles des classes ; des modules enregistrent les éléments.

```ts
@Model('character')
class Character {
  @Integer({ minimum: 0 }) age = 0;
  @Gauge({ minimum: 0, maximum: 100 }) health = 80;
  birthday() { this.age++; }
  recover(points: number) { this.health += points; }
}

@Action('character.recover')
class Recover {
  constructor(@Inject(Character) private readonly character: Character) {}
  execute() { this.character.recover(5); }
}
```

Atouts : encapsulation et comportements métier nommés. Risques : résolution difficile à
inspecter, cycle de vie des instances, références périmées et confusion entre objet vivant
et état sauvegardé. L’injection doit cibler le brouillon de la bonne partie, sans singleton
mutable partagé. Les sauvegardes restent du JSON validé. Les types TypeScript effacés ne
suffisent pas à l’injection : les références ou tokens existent à l’exécution. La syntaxe
des décorateurs, notamment des paramètres, nécessiterait un choix de compilation explicite :
elle n’est pas une promesse de compatibilité avec les décorateurs standard actuellement utilisés.

## 3. Entités, composants et systèmes — nouvelle piste à discuter

Le modèle central devient une collection d’entités identifiées. Chaque entité possède des
composants de données ; les systèmes sélectionnent les entités ayant les capacités requises.
La différence avec la piste 1 est structurelle : multiplicité, identité et ajout/retrait de
capacités font partie du modèle de données du framework, au lieu de dépendre de collections
et de boucles définies par chaque jeu.

```ts
const Age = component('age', { years: integer().minimum(0).initial(0) });
const Health = component('health', {
  value: gauge({ minimum: 0, maximum: 100, initial: 80 }),
});
const Alive = tag('alive');
const Person = archetype('person', [Age, Health, Alive]);

const Aging = system('aging', {
  query: { age: Age, health: Health, alive: Alive },
  every: { years: 1 },
  run({ age, health }) {
    age.years++;
    if (age.years > 60) health.value--;
  },
});
```

Cas concret : personnage, parents et enfants peuvent partager le vieillissement. Une personne
peut recevoir un composant Employment et perdre le marqueur Alive. Les liens familiaux sont des
références d’entités validées, pas des instances de classes ou des chaînes sans contrôle.

Limites et solutions nécessaires :

- Une requête n’établit pas l’ordre causal des systèmes. Le calendrier commun doit définir
  l’ordre aux échéances identiques et les dépendances entre vieillissement, finances et décès.
- Les requêtes et tirages doivent suivre un ordre stable des identifiants, conservé après
  sauvegarde/reprise, pour garantir la reproductibilité.
- L’ajout/retrait de composants pendant une boucle doit avoir une politique explicite,
  par exemple une liste de modifications appliquée à la fin de la phase.
- La suppression d’entités exige une politique pour les références restantes. Un marqueur
  de décès peut conserver l’identité et l’histoire sans supprimer les liens familiaux.
- Un stockage simple par identifiant suffit pour éprouver l’ergonomie ; les optimisations
  de requêtes et de mémoire ne sont pas un prérequis à cette piste.

Cette approche est attractive pour une population ou un monde composé de nombreux objets.
Pour un jeu principalement constitué de compteurs globaux, elle peut ajouter une couche inutile.
Les déclarations de composants pourraient reprendre le langage de champs de la piste 1 ; cela
ne dispense pas de choisir si le monde d’entités doit être le modèle central ou une mécanique optionnelle.

## 4. Mécaniques et règles métier — piste discutée

Des déclarations de décisions, activités, coûts et conséquences apporteraient ensemble leur
état, leurs validations, leurs commandes et leurs métadonnées UI. La proposition seule a été
peu convaincante ; son mélange avec la piste déclarative a ensuite été proposé pour discussion.

## 5. Valeurs réactives — piste détaillée

Déclarer des sources persistantes, des calculs purs dépendants de ces sources et des commandes
transactionnelles. Le framework suit les dépendances et publie les modifications. Le suivi
des dépendances ne remplace pas un calendrier ni l’intégration correcte de la production passée.

## Mélange 1 + 4 — hypothèse de travail à définir

Les modèles et modules déclaratifs décrivent les données et leurs dépendances ; des mécaniques
composables décrivent décisions, activités et autres règles métier. La place de la réactivité
reste ouverte. La syntaxe et les contrats ne sont pas encore acceptés comme architecture finale.

Les anciens jeux et tests ont été archivés le 22 octobre 2026. Le nouveau chantier est cadré
par [la liste des décisions](redesign/decisions.md). Les pistes 1 et 2 restent conservées ; les
pistes explorées et les préférences exprimées ne doivent pas être confondues avec des choix fermés.
