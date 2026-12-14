# Widget Concurrence

## Fonctionnalité du widget

Le widget est sur la page « 🥊 Concurrence » du document Approbiom.

### Tests E2E

<!-- e2e-journeys:start -->
<!-- Generated from the *.e2e.ts files by `pnpm run test:e2e:docs`: do not edit by hand. -->

#### Widget Concurrence

##### Le widget s'affiche sur la page « 🥊 Concurrence ».

**Prérequis**

- Aller sur la page « 🥊 Concurrence » du document Approbiom

**Résultat attendu**

- le titre « Concurrence et conflits d'usages potentiels entre projets » apparaît.

##### Un seul plan est sélectionné à la fois, dans le tableau ou sur la carte, et mis en avant dans les deux.

**Prérequis**

- Les plans « Chaufferie Hôpital de Valbois » et « Réseau de chaleur de Montclair », au statut projet, ont chacun un approvisionnement en plaquettes forestières.
- Aller sur la page « 🥊 Concurrence » du document Approbiom

**Actions**

1. Cocher le bouton radio du plan « Chaufferie Hôpital de Valbois » dans le tableau
2. Cliquer sur la ligne du plan « Réseau de chaleur de Montclair », ailleurs que sur son nom
3. Appuyer sur Échap
4. Cliquer sur le pin de « Chaufferie Hôpital de Valbois » sur la carte, puis éloigner la souris de la carte
5. Cliquer à nouveau sur le pin de « Chaufferie Hôpital de Valbois »
6. Survoler le pin de « Réseau de chaleur de Montclair »
7. Appuyer sur Échap

**Résultat attendu**

- son bouton radio est coché et, sur la carte, le pin de « Chaufferie Hôpital de Valbois » passe en rose.
- seul le plan « Réseau de chaleur de Montclair » est sélectionné, dans le tableau comme sur la carte.
- plus aucun plan n'est sélectionné.
- le pin est enfoncé et les lignes de « Chaufferie Hôpital de Valbois » sont mises en avant dans le tableau, sans que son bouton radio soit coché.
- le pin n'est plus enfoncé.
- son étiquette apparaît.
- l'étiquette disparaît.

<!-- e2e-journeys:end -->
