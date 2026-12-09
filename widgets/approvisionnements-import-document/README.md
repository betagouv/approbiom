# Widget Importer des approvisionnements depuis un document

## Contexte

### Rappel spécification métier

Un plan est lié à un ou plusieurs approvisionnements.
Un approvisionnement est lié à un plan, un fournisseur, une ressource, une provenance (un département ou un pays étranger) et un tonnage (le tonnage approvisionné).

Les porteurs de projet décrivent leur approvisionnement dans des documents, par exemple un document fourni par l'ADEME pour les appels à projet BCIB/BCIAT.

### Besoin principal

Les agents ont besoin de créer facilement et rapidement les approvisionnements d'un plan à partir du document BCIB/BCIAT qui y est joint.

Saisir ces approvisionnements à la main est fastidieux :

- Un plan peut avoir plusieurs dizaines d'approvisionnements.
- Chaque ligne du document se répartit sur plusieurs provenances, donc donne plusieurs approvisionnements.
- Les provenances sont écrites en texte libre (« Corrèze 40 %, Creuse 60 % ») et doivent être converties en départements ou en pays.

Ce widget extrait les lignes du document, les fait vérifier par l'agent, puis crée les approvisionnements correspondants.

La saisie manuelle, la consultation et la modification des approvisionnements d'un plan se font dans le widget `approvisionnements-saisie-manuelle`.

### Pourquoi les widgets natifs de Grist ne suffisent pas

- Grist ne sait pas lire un tableur joint en pièce jointe ni en extraire des lignes.
- La fonctionnalité est avancée : extraction d'un document, rapprochement avec les fournisseurs et les ressources connus, lecture des provenances, vérification ligne par ligne avant l'import.
- Sélectionner un plan avec le sélecteur natif est compliqué.
- On veut des données propres en entrée : un siret qui soit dans l'annuaire des entreprise, une ressource qui soit dans notre référentiel de ressources, une provenance non nulle... Le formulaire natif de Grist ne nous permet pas cette précision.

## Fonctionnalité du widget

### Objectif

Extraire et transformer les données d'un document (aujourd'hui BCIB/BCIAT) joint au plan sélectionné pour remplir la table Approvisionnement.

### Tests E2E

<!-- e2e-journeys:start -->
<!-- Generated from the *.e2e.ts files by `pnpm run test:e2e:docs`: do not edit by hand. -->

#### Widget Importer des approvisionnements depuis un document : affichage

##### Le widget s'affiche sur la page « Créer automatiquement ».

**Prérequis**

- Aller sur la page « Créer automatiquement » du document Approbiom

**Résultat attendu**

- le titre « Importer des approvisionnements depuis un document » apparaît.

#### Widget Importer des approvisionnements depuis un document

**Prérequis**

- Aller sur la page « Créer automatiquement » du document Approbiom

##### L'extraction des données d'un document Ademe valide fonctionne.

**Actions**

1. Sélectionner le plan "Chaufferie Hôpital de Valbois"
2. Sélectionner le document Ademe
3. Cliquer sur Extraire les données

**Résultat attendu**

- les données du document ont bien été extraites.

##### Le travail en cours d'extraction est sauvegardé même si on quitte la page.

**Actions**

1. Sélectionner le plan "Chaufferie Hôpital de Valbois"
2. Sélectionner le document Ademe
3. Cliquer sur Extraire les données
4. Activer l'interrupteur « Non vérifiée » de la première ligne
5. Rafraîchir la page
6. Sélectionner le plan "Chaufferie Hôpital de Valbois"
7. Sélectionner le document Ademe
8. Cliquer sur Reprendre la vérification

**Résultat attendu**

- l'onglet « Vérification et import » s'ouvre avec les données précédemment extraites et la ligne déjà vérifiée.

##### L'import des données extraites vers la table Approvisionnement fonctionne.

**Actions**

1. Sélectionner le plan "Chaufferie Hôpital de Valbois"
2. Sélectionner un document Ademe dont toutes les lignes sont reconnues
3. Cliquer sur Extraire les données
4. Activer l'interrupteur « Non vérifiée » de chaque ligne
5. Cliquer sur Importer les lignes, puis confirmer

**Résultat attendu**

- les données d'approvisionnements ont bien été ajoutées dans la table Approvisionnement.

##### L'hypothèse et le commentaire d'une provenance sont enregistrés dans la ligne.

**Actions**

1. Sélectionner le plan "Chaufferie Hôpital de Valbois"
2. Sélectionner un document Ademe dont toutes les lignes sont reconnues
3. Cliquer sur Extraire les données
4. Cliquer sur Voir/Modifier de la première ligne
5. Activer l'interrupteur « Hypothèse » de la première provenance
6. Cliquer sur Ajouter un commentaire de la première provenance, puis écrire le commentaire
7. Cliquer sur Modifier
8. Cliquer à nouveau sur Voir/Modifier de la première ligne

**Résultat attendu**

- la première provenance est toujours une hypothèse et son commentaire s'affiche ; la deuxième provenance n'a ni hypothèse ni commentaire.

##### L'hypothèse et le commentaire d'une provenance sont importés dans la table Approvisionnement.

**Actions**

1. Sélectionner le plan "Chaufferie Hôpital de Valbois"
2. Sélectionner un document Ademe dont toutes les lignes sont reconnues
3. Cliquer sur Extraire les données
4. Sur la première ligne, marquer la première provenance comme hypothèse, lui ajouter un commentaire, puis cliquer sur Modifier
5. Activer l'interrupteur « Non vérifiée » de la deuxième ligne
6. Cliquer sur Importer les lignes, puis confirmer

**Résultat attendu**

- seul l'approvisionnement de la première provenance est une hypothèse et porte le commentaire.

<!-- e2e-journeys:end -->
