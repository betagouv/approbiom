# Widget Outil import Cartofob

## Contexte

Cartofob recense les installations biomasse. L'équipe métier veut les importer dans Approbiom de façon déterministe, en gardant la source de chaque ligne. L'outil est expérimental : on itère sur une copie neuve du document de Production.

La v1 ne remplit que la table `Installation` : une activité Cartofob (`ind_activite`) devient une installation. Les règles sont décrites dans le document Grist :

- `Cartofob_Correspondance` : comment chaque colonne Cartofob est exploitée ;
- `Cartofob_Activite_x_Usage_Type` : usage détaillé et type d'installation de chaque code d'activité Cartofob ;
- `Cartofob_outil_import` : une ligne par version de l'outil, avec les décisions métier, les modifications de structure, les fichiers envoyés par Cartofob (colonne Document), la date de l'import et son compte-rendu.

## Fonctionnement du widget

Le widget lit la dernière ligne de `Cartofob_outil_import` et ses fichiers. Seuls `ind_site.xlsx` et `ind_activite.xlsx` sont utilisés, les autres sont ignorés. Un fichier ou une colonne manquante empêche l'import.

Il a quatre onglets :

- **Import** : la version, les fichiers reconnus et le bouton « Lancer l'import ». Après confirmation, le widget prépare toutes les installations sans rien écrire. Une erreur bloquante (unité autre que MW ou kTB, code ou libellé de correspondance inconnu, capacité illisible, site inconnu) arrête l'import, et le widget en donne le détail. Sinon, les installations et le compte-rendu sont écrits en une seule action Grist : tout ou rien.
- **Règles métiers** : les deux tables de correspondance, en lecture seule, puis les décisions métier telles qu'écrites dans Grist.
- **Modifications de structure** : la liste tenue à la main dans `Cartofob_outil_import`.
- **Compte-rendu** : grisé tant que la version n'est pas importée, puis le compte-rendu écrit dans `Cartofob_outil_import`.

L'outil ne fait que créer des lignes : il ne modifie ni ne supprime jamais les données déjà présentes. Une version dont « Import fait le » est rempli ne peut pas être importée à nouveau. Le widget relit la version juste avant d'écrire : deux personnes qui lanceraient l'import exactement en même temps pourraient tout de même l'importer deux fois.

Le widget demande l'« Accès complet au document ».
