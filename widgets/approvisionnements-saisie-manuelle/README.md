# Widget Saisir des approvisionnements

## Contexte

### Rappel spécification métier

Un plan est lié à un ou plusieurs approvisionnements.
Un approvisionnement est lié à un plan, un fournisseur, une ressource, une provenance (un département ou un pays étranger) et un tonnage (le tonnage approvisionné).

### Besoin principal

Les agents ont besoin de créer, corriger et contrôler facilement les approvisionnements d'un plan choisi.

Cette saisie est fastidieuse pour plusieurs raisons :

- Un plan peut avoir plusieurs dizaines d'approvisionnements.
- Les données demandées (provenance, fournisseur, tonnage...) ne sont pas toujours connues des agents.
- On veut des données propres (par exemple, siret qui provient de l'annuaire des entreprises).

Ce widget permet de saisir les approvisionnements à la main, de les modifier, de repérer les doublons et de contrôler la répartition du tonnage du plan.

La création d'approvisionnements à partir d'un document (comme les documents de l'Ademe BCIB/BCIAT) se fait dans le widget `approvisionnements-import-document`.

### Pourquoi les widgets natifs de Grist ne suffisent pas

- Utiliser le widget "formulaire interne" dégrade l'expérience utilisateur.
    - Impossibilité de créer plusieurs approvisionnements à la fois.
    - L'utilisateur doit systématiquement sélectionner le plan auquel ils sont liés, au lieu de le faire une seule fois.
    - Sélectionner un plan avec le sélecteur est compliqué.
- La fonctionnalité à intégrer est avancée : repérage des doublons, contrôle de la répartition du tonnage par provenance et par fournisseur, création d'un fournisseur à partir de son SIRET.

## Fonctionnalité du widget

### Objectifs principaux

Créer, modifier, dupliquer, supprimer et consulter des lignes dans Approvisionnements à partir d'un plan sélectionné.

Aucune action de vérification supplémentaire en dehors de ce custom widget ne doit être nécessaire pour valider les données des approvisionnements d'un plan.

### Tests E2E

Les tests E2E sont à faire avec un utilisateur de Grist qui possède le rôle "éditeur".

<!-- e2e-journeys:start -->
<!-- Generated from the *.e2e.ts files by `pnpm run test:e2e:docs`: do not edit by hand. -->

#### Widget Saisir des approvisionnements : affichage

##### Le widget s'affiche sur la page « Créer manuellement ».

**Prérequis**

- Aller sur la page « Créer manuellement » du document Approbiom

**Résultat attendu**

- le titre « Saisir des approvisionnements » apparaît.

##### Le widget s'affiche sur la page « 5. Corrections > Approvisionnements ».

**Prérequis**

- Aller sur la page « 5. Corrections > Approvisionnements » du document Approbiom

**Résultat attendu**

- le titre « Saisir des approvisionnements » apparaît.

#### Widget Saisir des approvisionnements

**Prérequis**

- Aller sur la page « Créer manuellement » du document Approbiom

##### L'hypothèse et le commentaire d'un approvisionnement s'enregistrent et se modifient.

**Actions**

1. Sélectionner le plan "Réseau de chaleur de Montclair"
2. Cliquer sur « Ajouter des approvisionnements », puis remplir la ressource, le tonnage total et la provenance « 19 – Corrèze »
3. Activer l'interrupteur « Hypothèse », cliquer sur « Ajouter un commentaire », puis écrire un commentaire
4. Cliquer sur « Créer l'approvisionnement »
5. Cliquer sur « Modifier » sur la ligne créée, désactiver l'interrupteur « Hypothèse », puis cliquer sur « Enregistrer »

**Résultat attendu**

- la ligne affiche un badge « Hypothèse » ; dans Grist, « Hypothèse » est coché et le commentaire est enregistré.
- le badge « Hypothèse » disparaît et le commentaire est conservé.

##### Un approvisionnement saisi avec plusieurs provenances donne un approvisionnement par provenance, avec sa part du tonnage total.

**Actions**

1. Sélectionner le plan "Réseau de chaleur de Montclair"
2. Cliquer sur « Ajouter des approvisionnements », puis remplir la ressource et le tonnage total « 1000 »
3. Choisir la provenance « 19 – Corrèze » à 70 %, cliquer sur « Ajouter une provenance », vérifier qu'elle est proposée à 30 %, puis choisir « 87 – Haute-Vienne »
4. Cliquer sur « Créer les 2 approvisionnements »

**Résultat attendu**

- le tableau affiche un approvisionnement par provenance ; dans Grist, ils font 700 et 300 t MV/an.

<!-- e2e-journeys:end -->
