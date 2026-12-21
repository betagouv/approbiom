# Widget Outil import Cartofob

## Contexte

Cartofob recense les installations biomasse. L'équipe métier veut les importer dans Approbiom de façon déterministe, en gardant la source de chaque ligne. L'outil est expérimental : on itère sur une copie neuve du document de Production.

La v1 remplit deux tables :

- `Installation` : une activité Cartofob (`ind_activite`) devient une installation ;
- `Consommation_Cartofob` : une ligne de `ind_conso_detail` devient une consommation, quel que soit son type de donnée. Seul le type 10 est une consommation réelle. La consommation est reliée à son installation par une formule Grist, qui compare sa colonne `Cartofob_Source` à la `Source` de l'installation.

La formule de la colonne `Installation` de `Consommation_Cartofob` est dans le document, pas dans le repo. Elle relit le JSON de `Cartofob_Source`, garde les clés `nom`, `date`, `num_site` et `num_activite` dans cet ordre, les réécrit en JSON compact et cherche l'installation qui a exactement cette `Source` :

```python
import json
if not $Cartofob_Source:
  return None
source = json.loads($Cartofob_Source)
cle = {cle: source[cle] for cle in ("nom", "date", "num_site", "num_activite")}
return Installation.lookupOne(Source=json.dumps(cle, separators=(",", ":"), ensure_ascii=False))
```

Changer le format de `Installation.Source` casse ce lien.

Les règles sont décrites dans le document Grist :

- `Cartofob_Correspondance` : comment chaque colonne Cartofob est exploitée ;
- `Cartofob_Activite_x_Usage_Type` : usage détaillé et type d'installation de chaque code d'activité Cartofob ;
- `Cartofob_Produit_x_Ressource` : ressource Approbiom de chaque produit consommé Cartofob ;
- `Cartofob_outil_import` : une ligne par version de l'outil, avec les décisions métier, les modifications de structure, les fichiers envoyés par Cartofob (colonne Document), la date de l'import et son compte-rendu.

## Fonctionnement du widget

Le widget lit la dernière ligne de `Cartofob_outil_import` et ses fichiers. Seuls `ind_site.xlsx`, `ind_activite.xlsx` et `ind_conso_detail.xlsx` sont utilisés, les autres sont ignorés. Un fichier ou une colonne manquante empêche l'import.

Il a quatre onglets :

- **Import** : la version, les fichiers reconnus et le bouton « Lancer l'import ». Après confirmation, le widget prépare toutes les installations et les consommations sans rien écrire. Une erreur bloquante (unité inconnue, code ou libellé de correspondance inconnu, capacité ou quantité illisible, site inconnu) arrête l'import, et le widget en donne le détail. Sinon, les installations, les consommations et le compte-rendu sont écrits en une seule action Grist : tout ou rien.
- **Règles métiers** : les tables de correspondance, en lecture seule, puis les décisions métier telles qu'écrites dans Grist.
- **Modifications de structure** : la liste tenue à la main dans `Cartofob_outil_import`.
- **Compte-rendu** : grisé tant que la version n'est pas importée, puis le compte-rendu écrit dans `Cartofob_outil_import`.

L'outil ne fait que créer des lignes : il ne modifie ni ne supprime jamais les données déjà présentes. Une version dont « Import fait le » est rempli ne peut pas être importée à nouveau. Le widget relit la version juste avant d'écrire : deux personnes qui lanceraient l'import exactement en même temps pourraient tout de même l'importer deux fois.

Le widget demande l'« Accès complet au document ».
