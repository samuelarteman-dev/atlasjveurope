# Qui contrôle le jeu vidéo en Europe ?

L’atlas tient dans un seul fichier : `dist/index.html`. Un double-clic l’ouvre, sans connexion. Pour le mettre en ligne, dépose ce fichier tel quel chez ton hébergeur.

## Préparer l’ordinateur, une seule fois

Installe [Node.js](https://nodejs.org), version 22.18 ou plus récente. Ouvre ensuite un terminal dans ce dossier :

```bash
npm ci
```

## Où se trouve quoi

| Tu veux changer | Ouvre |
|---|---|
| Un titre, un chapeau, un texte de zone, une méthode, une légende | `contenu/atlas.json` |
| Un bouton ou un mot de l’interface | `contenu/interface.json` |
| L’explication ou le chiffre d’un pays | `data/carte-XX-….csv`, une ligne par pays |
| Une entreprise, un cas, une date, un déplacement | `data/carte-03-studios.csv`, `07-cas`, `09-mobilisations`, `04-mouvements` |
| Une région | `data/regions.csv` |
| Une source | `data/sources.csv` |

Utilise un éditeur de texte, pas Excel : il change l’encodage et le séparateur des CSV.

## Modifier un texte

Remplace les mots, garde la ponctuation du fichier autour. Dans un CSV, un texte qui contient une virgule reste entre guillemets droits. Dans les textes eux-mêmes : guillemets « », jamais de tiret cadratin.

## Modifier une valeur

Change la cellule : couleur, cercle, tableau et vignette suivent. Trois précautions :

- **L’explication ne suit pas.** Si elle cite l’ancien chiffre, corrige-la aussi. Même chose pour les colonnes calculées : sur la carte 8, `pourcentage_seuil` dépend de `signatures` et de `seuil`.
- **Les décimales prennent un point** (`95.8`), sans espace ni unité. L’atlas affiche « 95,8 % » tout seul.
- **Une cellule ne reste jamais vide.** Écris `donnée absente`, `hors UE` ou `non communiqué`, comme les lignes voisines.

Une nouvelle source s’ajoute d’abord dans `sources.csv`. Son identifiant se met ensuite dans la colonne `sources`, avec `|` entre deux identifiants.

## Modifier une couleur

Tout est dans `contenu/atlas.json`, au format `#1a2b3c`. Pour chaque carte, `accent` colore le bandeau et l’onglet, et chaque classe de `legende` a sa `couleur` et son `motif` : `plein`, `rayures`, `points`, `hachures` ou `quadrillage`. La palette fournie a été testée pour le daltonisme. Si tu la changes, garde des motifs différents et regarde la carte en gris.

## Voir, vérifier, recompiler

Pour suivre tes changements en direct dans le navigateur :

```bash
npm run dev
```

Pour tout vérifier et fabriquer le nouveau `dist/index.html`, en une minute environ :

```bash
npm run build
```

Si quelque chose cloche, la commande s’arrête, nomme le fichier et la ligne, et laisse l’ancien atlas intact. Pour relire une seule carte, par exemple la 8 :

```bash
npm run verifier -- 8
```

Le vérificateur compare l’affichage aux fichiers. Il ne sait pas si un chiffre est vrai : ça, c’est ton métier.
