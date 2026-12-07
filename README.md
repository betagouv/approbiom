# Approbiom - Système national d’enregistrement et d’instruction des plans d’approvisionnement biomasse

Approbiom est un service qui facilite la production d’avis solides, traçables et comparables sur les plans d'approvisionnement biomasse.

Voir : https://beta.gouv.fr/startups/base-de-donnees-plan-d-appro-biomasse.html

Ce répertoire contient plusieurs custom widgets Grist utilisés dans le Grist d'Approbiom.

## Pré-requis

- **Node.js `^20.19.0 || >=22.12.0`** — version exigée par Vite 8. Le projet est
  développé sous Node 24, version fixée dans `.nvmrc` : avec nvm, un
  `nvm use` à la racine sélectionne la bonne version. Vérifier avec `node -v`.
- **pnpm `>=10`** — vérifier avec `pnpm -v`. Installation :
  `corepack enable pnpm`, ou voir https://pnpm.io/installation.

npm et yarn ne sont pas supportés : seul `pnpm-lock.yaml` est versionné.

## Guide d'installation

Lancer :

```bash
pnpm install
```

## Guide de développement

### Mise en place de l'environnement de développement

L'environnement de développement lance en local, avec Docker, la même image Grist que Grist.gouv (`lasuite/grist`).

Pré-requis : installer Docker ou Docker Desktop.

1. Créer le fichier `.env` à la racine à partir du modèle, puis l'adapter :

```bash
cp .env.example .env
```

2. Lancer Grist et le serveur de widgets :

```bash
pnpm run dev
```

3. Servir uniquement les widgets du repository :

```bash
pnpm run dev:vite
```

4. Dans Grist, importer le document de production (fichier `.grist` téléchargé depuis Grist.gouv), puis ajouter une vue personnalisée, choisir « URL personnalisée » et coller l'URL Vite du widget (par exemple `http://localhost:5173/accueil/`).

Pour arrêter l'environnement :

```bash
pnpm run dev:docker:down
```

### Tests E2E

Les tests E2E (Playwright) tournent contre un Grist Docker dédié, sur le port 8485, séparé de celui de développement. La configuration est dans `.env.e2e`.

1. Récupérer le modèle de document `e2e/template-approbiom.grist`, qui n'est pas versionné (voir [e2e/README.md](e2e/README.md)).

2. Lancer le Grist E2E :

```bash
pnpm run test:e2e:up
```

3. Lancer les tests (Playwright démarre lui-même le serveur Vite) :

```bash
pnpm run test:e2e
```

4. Arrêter le Grist E2E :

```bash
pnpm run test:e2e:down
```

### Création d'un nouveau widget

Pour créer un nouveau widget "mon-widget" :

1. Créer le dossier "mon-widget" dans le dossier `widgets`
2. Dans le dossier `mon-widget`, créer un fichier `index.html`. Si le widget lit ou écrit dans Grist, mettre le script de l'API Plugin de Grist.

```tsx
<script src="https://docs.getgrist.com/grist-plugin-api.js"></script>
```

3. Rajouter le widget à la liste des widgets disponibles : à la racine du projet, dans le fichier `index.html`, ajouter le lien vers le nouveau widget "mon-widget".
4. Initialiser le widget : dans le dossier `mon-widget/src`, créer les fichiers `main.tsx` qui appelle le composant `App.tsx`.
5. Pour communiquer avec Grist, on utilise l'API Plugin de Grist. Charger les données dans un fichier `mon-widget/src/load-mon-widget.ts`, qui exporte une fonction `loadMonWidget(ports)`. Dans `App.tsx`, l'appeler via le hook `useAsyncState` et afficher le résultat avec le composant `AsyncGate`.

### Utiliser le DSFR

Pour importer la couche de style du DSFR et le reset commun à tous les widgets : dans le fichier `mon-widget/src/main.tsx`, rajouter les lignes d'import suivantes :

```tsx
import '@gouvfr/dsfr/dist/core/core.main.min.css'
import '@shared/react/base.css'
```

### Référentiels géographiques

Les widgets placent communes, départements et pays sur leurs cartes à partir de fichiers JSON embarqués dans `shared/infrastructure/referentiel-geo/`, sans appel réseau :

| Fichier                      | Contenu                       | Sources                                                                                    |
| ---------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| `communes.json`              | centre de chaque commune      | table `INSEE_Commune` du document Grist (export CSV) + centres de https://geo.api.gouv.fr/ |
| `departements-contours.json` | contour de chaque département | Géoplateforme de l'IGN (Admin Express COG Carto)                                           |
| `countries-contours.json`    | contour de chaque pays        | geoBoundaries                                                                              |

Ils se régénèrent à la main, puis se commitent :

```bash
pnpm generate:referentiels communes --csv "chemin/vers/INSEE_Commune.csv" --source "Grist Approbiom, table INSEE_Commune (COG 2025)"
```

**Attention à tenir à jour le référentiel des communes entre Grist et le dépôt.**

## Guide de déploiement

Les widgets Grist sont hébergés sur GitHub Pages et accessibles via les URLs suivantes

- **Production** : https://betagouv.github.io/approbiom/prod/
- **Staging** : https://betagouv.github.io/approbiom/staging/

Les fichiers servis se trouvent dans les dossiers "staging" et "prod" du dossier "dist".
On peut retrouver ces dossiers sur la branche "gh-pages".

Le déploiement de "staging" est automatique et s'effectue dès qu'un commit est fusionné sur la branche "main".
Le déploiement de "prod" est manuellement déclenché par la GitHub Action CD Pipeline. Cette action promouvoit la prod, c'est-à-dire qu'elle copie le contenu du dossier staging vers le dossier prod.

Pour améliorer le processus de déploiement continu, il reste à implémenter une GitHub Action dédiée au rollback de l'environnement de production.
