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

##### Un plan sélectionné dans le tableau ou sur la carte est mis en avant dans les deux.

**Prérequis**

- Les plans « Chaufferie Hôpital de Valbois » et « Réseau de chaleur de Montclair », au statut projet, ont chacun un approvisionnement en plaquettes forestières.
- Aller sur la page « 🥊 Concurrence » du document Approbiom

**Actions**

1. Cocher le plan « Chaufferie Hôpital de Valbois » dans le tableau
2. Cliquer sur le pin de « Réseau de chaleur de Montclair » sur la carte
3. Survoler le pin de « Chaufferie Hôpital de Valbois »
4. Appuyer sur Échap

**Résultat attendu**

- sur la carte, le pin de « Chaufferie Hôpital de Valbois » est sélectionné et son étiquette affiche le nom du plan.
- seul le plan « Réseau de chaleur de Montclair » reste sélectionné, dans le tableau comme sur la carte.
- son étiquette apparaît.
- l'étiquette disparaît.

<!-- e2e-journeys:end -->
