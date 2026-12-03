# Nouvelle conception : tout ce qu’il reste à définir

Ouverture du chantier : **22 octobre 2026**. Les jeux et tests précédents sont dans
[l’archive](../../archive/2026-10-22-before-redesign/ARCHIVE.md). Le socle existant reste une
référence, sans obligation de compatibilité.

Cette liste définit les questions à résoudre. Une case non cochée signifie que le choix est
ouvert ; les possibilités citées ne sont pas des engagements d’implémentation.

## Exigences déjà exprimées

- Les changements incompatibles sont autorisés pour tous les éléments du framework.
- Les critiques doivent être justifiées par des cas concrets et accompagnées de solutions
  et d’exemples d’implémentation.
- L’écriture d’un jeu doit avoir une approche framework, avec découpage en fichiers,
  typage, abstractions et assemblage des dépendances.
- Les pistes 1 (déclarative) et 2 (classes/injection) doivent rester conservées dans l’historique.
- Les performances font partie des critères de conception ; aucun chiffre n’est promis sans mesure.

Le mélange **langage déclaratif + mécaniques métier** est le point de départ proposé pour
la discussion. La place de la réactivité, la syntaxe et les contrats restent à décider.

## Comment fermer une décision

Pour chaque identifiant ci-dessous, conserver : **problème → options → choix → justification →
exemple TypeScript → conséquences → vérification**. Inclure les coûts et les limites. Une décision
peut être réouverte si un nouveau cas concret contredit sa justification.

## 1. Périmètre et critères de réussite

- [ ] **D01 — Jeux ciblés.** Clickers, usines, idle, simulation de vie, population : lesquels doivent
  être naturels dès la première version, et lesquels relèvent d’extensions ?
- [ ] **D02 — Utilisateurs.** Auteur débutant, développeur TypeScript, créateur d’extensions : quelle
  expérience veut-on privilégier, avec quel niveau de complexité acceptable ?
- [ ] **D03 — Frontière du framework.** Moteur seul, mécaniques, sessions, persistance, bindings UI,
  serveur : que fournit chaque couche et que laisse-t-on à l’application ?
- [ ] **D04 — Première tranche.** Quel petit jeu neuf permettra de juger l’API, et quels exemples
  très courts vérifieront sa généralité avant de reconstruire une grande démonstration ?

## 2. Langage public et expérience d’écriture

- [ ] **D05 — Style principal.** Objets déclaratifs, fonctions, builders fluides, classes : quelle
  combinaison précise et quelle forme canonique dans la documentation ?
- [ ] **D06 — Vocabulaire.** Sens exact de modèle, champ, mécanique, module, action, commande,
  condition, effet, événement, activité, système et session ; quels termes fusionner ?
- [ ] **D07 — Source unique.** De quelles déclarations dérive-t-on types, valeurs initiales,
  validation, métadonnées et catalogue d’actions sans descriptions parallèles divergentes ?
- [ ] **D08 — Échappatoire TypeScript.** Comment écrire une formule ou mécanique particulière
  sans modifier le cœur, et quelles garanties cette échappatoire doit-elle déclarer ?
- [ ] **D09 — Identifiants et références.** Tokens typés ou chaînes, noms stables pour les
  sauvegardes, namespaces, collisions et diagnostics ; comment renommer un élément ?

## 3. Modules, autowiring et portée des objets

- [ ] **D10 — Composition.** Comment un module expose ses modèles, mécaniques, paramètres et
  dépendances ? Comment composer ou configurer plusieurs instances d’un même module ?
- [ ] **D11 — Résolution.** Dépendances explicites résolues automatiquement, imports/transitivité,
  cycles, dépendances optionnelles, remplacement et conflits : quelle politique ?
- [ ] **D12 — Portée.** Qu’est-ce qui appartient à la définition du jeu, à une partie, à une
  session ou à une transaction ? Comment éviter les états joueurs partagés et références périmées ?
- [ ] **D13 — Paquets d’extensions.** Quel contrat public permet à une mécanique externe de
  s’installer et de composer son état sans dépendre de fichiers internes ?

## 4. Modèles, types de données et validation

- [ ] **D14 — État métier.** Modèles nommés, collections, instances, relations, création et
  suppression : que doit gérer le cœur et que peut exprimer une mécanique ?
- [ ] **D15 — Champs.** Entiers, booléens, enum, montants, jauges, probabilités, durées, références,
  listes et objets : quels types publics, valeurs par défaut et règles de nullabilité ?
- [ ] **D16 — Mutations.** Lecture et écriture par propriété, handle ou méthode ? Quelle politique
  explicite pour un dépassement : refuser, borner, emprunter, reporter ou recycler ?
- [ ] **D17 — Validation.** Contrôles à l’entrée, au chargement, à la mutation et au commit ;
  invariants croisés ; diagnostics ; validation complète ou incrémentale ; place interne de Zod.
- [ ] **D18 — Données dérivées.** Quelles informations sont sources, calculées ou mises en cache ?
  Comment éviter de sauvegarder plusieurs représentations contradictoires du même fait ?

## 5. Nombres et économie

- [ ] **D19 — Représentation.** Précision, grands nombres, arrondis, dépassement, sous-flux,
  conversions et éventuelles unités : quels contrats publics pour les valeurs économiques ?
- [ ] **D20 — Soldes et dettes.** Ressources non négatives, comptes signés ou passifs distincts :
  comment exprimer liquidités, crédit, intérêts, capacités et coûts sans ambiguïté ?
- [ ] **D21 — Modificateurs.** Addition, multiplication, remplacement, priorités et provenance ;
  ordre de combinaison et interaction avec les formules ; que peut expliquer l’inspecteur ?

## 6. Actions et transactions

- [ ] **D22 — Appel.** Actions typées, inférence des entrées et résultats, validation des appels
  non typés, disponibilité et motifs de refus : quelle API pour l’auteur et pour l’interface ?
- [ ] **D23 — Atomicité.** Brouillon isolé, visibilité des écritures pendant une action, calculs
  dérivés à jour, annulation complète, effets multiples et publication après commit.
- [ ] **D24 — Ordre et concurrence.** Commandes simultanées, avances au même instant, file locale,
  réessais et idempotence ; quelles responsabilités pour le moteur et pour le runtime ?
- [ ] **D25 — Effets externes.** Réseau, paiements, stockage et notifications : où les exécuter,
  comment traiter leurs échecs et quelles garanties ne pas attribuer aux événements du moteur ?

## 7. Conditions, effets et décisions

- [ ] **D26 — Conditions.** Prédicats structurés ou fonctions, compositions all/any/not,
  dépendances et fréquence d’évaluation ; comment expliquer une condition non satisfaite ?
- [ ] **D27 — Effets.** Opérations réutilisables, coûts, récompenses et sorties ; ordre, résultats,
  effets conditionnels et refus ; comment étendre les effets avec une classe ou une fonction ?
- [ ] **D28 — Décisions.** Déclenchement, choix possibles, réponse périmée, pause, expiration,
  réponse automatique, sauvegarde et métadonnées UI : quel état et quel contrat commun ?
- [ ] **D29 — Prévision.** Quelles conséquences/coûts peut-on annoncer avant exécution ? Comment
  distinguer une prévision exacte, une estimation et un effet aléatoire ou opaque ?

## 8. Temps, simulation et rattrapage

- [ ] **D30 — Horloges.** Temps observé et temps logique, origine, unité, vitesse, pause et
  multiples calendriers ; quelle portée a chaque pause ?
- [ ] **D31 — Échéances.** File, ordre déterministe à instant égal, dépendances causales,
  programmation/annulation et modifications du calendrier pendant un traitement.
- [ ] **D32 — Production continue.** Intégration, changements de taux, chaînes, capacités,
  consommation, cycles et seuils : quels cas sont supportés, refusés ou laissés aux extensions ?
- [ ] **D33 — Activités discrètes.** Durée, réservation des coûts, achèvement, interruption,
  reprise, file d’attente et répétition ; comment les coupler à une production continue ?
- [ ] **D34 — Absence.** Durée maximale, arrêt aux décisions, traitement de l’excédent, agrégation
  éventuelle, budgets de calcul et interruption/reprise d’un rattrapage trop long.
- [ ] **D35 — Garanties temporelles.** Quand une avance globale et plusieurs avances doivent-elles
  être équivalentes ? Quelles exceptions produit sont volontaires et documentées ?

## 9. Hasard et reproductibilité

- [ ] **D36 — Flux.** Algorithme, version, graines, sous-flux, ordre et consommation des tirages ;
  identité des flux entre parties et migrations.
- [ ] **D37 — Rollback et reprise.** Où conserver les curseurs et résultats ? Comment un échec,
  une sauvegarde ou le découpage du temps affectent-ils le hasard ?
- [ ] **D38 — Autorité.** Quelle confiance accorder au hasard et au temps locaux, et que doit
  fournir un runtime serveur pour des résultats autoritaires ?

## 10. Calculs dérivés et réactivité

- [ ] **D39 — Place de la réactivité.** API centrale, couche optionnelle ou seulement observation
  UI ? Quels problèmes concrets justifient son coût et sa complexité ?
- [ ] **D40 — Dépendances.** Références déclarées, lectures suivies ou mélange ; branches
  conditionnelles, collections et coûts de suivi ; comportement lors d’un changement de graphe.
- [ ] **D41 — Évaluation.** Calcul immédiat ou paresseux, invalidation, cache, égalité, cycles,
  erreurs et lecture des résultats à l’intérieur d’une transaction.
- [ ] **D42 — Pureté.** Effets interdits dans les calculs, contrôle du hasard et du temps,
  distinction calcul/réaction et politique concernant les cascades de modifications.

## 11. Mécaniques réutilisables

- [ ] **D43 — Contrat de mécanique.** Comment une mécanique apporte-t-elle état, validation,
  actions, calendrier et métadonnées sans couplage aux détails internes du moteur ?
- [ ] **D44 — Premier catalogue.** Achats, production, progression/recherche, activités,
  décisions, inventaire, équipements et reset : lesquels sont nécessaires à la première tranche ?
- [ ] **D45 — Extension et personnalisation.** Paramétrer, combiner, spécialiser ou remplacer une
  mécanique ; versions et collisions ; exemple d’une mécanique créée hors du dépôt.
- [ ] **D46 — Reset et conservation.** Comment chaque mécanique participe à un prestige/reset,
  choisit les faits conservés et respecte l’ordre commun sans laisser de références invalides ?

## 12. Événements, historique et inspection

- [ ] **D47 — Événements.** Payloads typés, ordre, faits de domaine ou notifications ; contrat
  d’observation et distinction avec un journal durable ou un système event-sourced.
- [ ] **D48 — Historique.** Ce qui doit être sauvegardé, taille, pagination, archivage, accès
  à une ancienne trajectoire et coût d’un long journal pendant une petite modification.
- [ ] **D49 — Inspecteur.** Expliquer modèles enregistrés, dépendances résolues, formules,
  contributions, conditions de refus, échéances et mutations d’une transaction.

## 13. Sauvegardes et versions

- [ ] **D50 — Format.** Identités, versions du format/schéma/règles, sérialisation des champs,
  références, calendriers et RNG ; données exclues comme les caches et callbacks.
- [ ] **D51 — Migrations.** Renommage de modèles/champs/actions, changements de règles,
  incompatibilités et stratégie de refus sans perte silencieuse de données.
- [ ] **D52 — Stockage.** Contrat d’adaptateur, sauvegarde manuelle/automatique, erreurs,
  garanties de commit et reprise après écriture refusée.
- [ ] **D53 — Propriétaires multiples.** Plusieurs onglets, sessions ou appareils ; coordination,
  conflits, révisions et responsabilité d’un runtime autoritaire.

## 14. Runtime et intégration UI

- [ ] **D54 — Sessions.** API d’ouverture/fermeture, cadence de simulation, observation,
  sauvegarde et politique de suspension de l’affichage.
- [ ] **D55 — Accès UI.** Snapshots, sélecteurs, handles ou Proxy ; abonnements, égalité,
  événements de commit et interdiction de modifier l’état hors commande.
- [ ] **D56 — Métadonnées.** Labels, localisation, formats, aide et disponibilité : ce que le
  moteur expose sans imposer une bibliothèque visuelle ou une interface générée particulière.
- [ ] **D57 — Environnements.** Navigateur, Node, worker et serveur ; dépendances acceptables,
  intégration avec différents frameworks UI et absence d’accès implicite aux globals du navigateur.

## 15. Performances et budgets

- [ ] **D58 — Mesures.** Quels appareils/environnements et quelles tailles de jeu représentent
  le besoin ? Fixer ensuite les objectifs de latence, mémoire et rattrapage.
- [ ] **D59 — Préparation.** Ce qui est résolu au démarrage : références, validateurs, index,
  catalogues d’actions et dépendances ; coût de démarrage et partage entre parties.
- [ ] **D60 — État et transactions.** Copie complète ou branches modifiées ; allocations,
  gel de données, validation incrémentale et coût des garanties de rollback.
- [ ] **D61 — Complexité.** Comment le coût évolue-t-il avec champs, règles, abonnés, instances,
  événements et journal ? Où éviter balayages complets et traitements par unité possédée ?
- [ ] **D62 — Protocole de benchmark.** Jeux comparables, état/journal croissants, commandes,
  rattrapage, médiane/percentiles, mémoire et seuils de régression ; distinguer mesures et hypothèses.

## 16. Erreurs, qualité et nouvelle stratégie de tests

- [ ] **D63 — Erreurs.** Refus métier, données invalides, erreurs auteur et panne de stockage :
  catégories, chemins, codes, messages et politique de reprise.
- [ ] **D64 — Contrats à tester.** Validation, atomicité, isolation multi-parties, ordre,
  déterminisme, sauvegardes et composition ; quels résultats observables constituent la vérité ?
- [ ] **D65 — Tests temporels et aléatoires.** Horloges injectées, vecteurs fixes, partitions,
  changements simultanés, plafonds de traitement et cas limites sans attendre le temps réel.
- [ ] **D66 — Validation de l’API.** Exemples TypeScript qui compilent et contre-exemples rejetés,
  utilisation depuis un paquet externe et nouvelles mécaniques écrites sans imports internes.
- [ ] **D67 — Démonstrations et automatisation.** Quels nouveaux jeux, tests UI et commandes de
  vérification établiront les garanties ? Quand réintroduire une suite active et une CI ?

## 17. Organisation, distribution et documentation

- [ ] **D68 — Paquets.** Rôles et dépendances : conserver, fusionner ou remplacer core, engine,
  mechanics, decorators et runtime-local selon les contrats choisis.
- [ ] **D69 — Publication.** Versions, licence, nom des paquets, formats/modules, poids,
  dépendances internes et engagement de compatibilité ; aucune publication automatique à ce stade.
- [ ] **D70 — Documentation.** Parcours débutant, exemples canoniques, référence, création
  d’extensions, limites et décisions justifiées ; cohérence des exemples avec l’API réelle.

## Ordre de travail proposé

1. Fermer le périmètre et écrire quelques exemples de l’expérience auteur souhaitée : D01–D09.
2. Définir état, dépendances, valeurs et transactions : D10–D25.
3. Définir règles, temps, hasard et place des calculs réactifs : D26–D42.
4. Fixer le contrat d’extension et construire une première mécanique : D43–D49.
5. Éprouver sauvegarde et runtime avec une petite tranche neuve : D50–D57.
6. Mesurer, tester les contrats, puis stabiliser l’organisation : D58–D70.

Les questions de performance, de persistance et de validation doivent être prises en compte
dès les premières décisions ; cet ordre ne signifie pas qu’elles peuvent attendre la fin.
La liste sert à cadrer la discussion, pas à lancer simultanément tous ces chantiers.
