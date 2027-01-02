# Mission

Construis un atlas politique interactif en dix cartes : « Qui contrôle le jeu vidéo en Europe ? ». Tout est en français. Le public est curieux mais pas spécialiste : il doit comprendre une carte en dix secondes, puis creuser s'il en a envie.

Les données, les textes et le fond de carte sont déjà dans ce dossier, vérifiés et sourcés. Ton travail, c'est le produit : navigation, cartes, lisibilité, plaisir de lecture. Ce n'est pas la recherche ni la rédaction.

Livrable final : un seul fichier `dist/index.html`, autonome, qui s'ouvre d'un double-clic et se dépose tel quel sur n'importe quel hébergement.

# Ce que contient le dossier

| Fichier | Rôle |
|---|---|
| `contenu/atlas.json` | Titre, introduction, parties, zones, et pour chaque carte : titre, chapeau, points à retenir, légende (libellé, couleur, motif), mode de lecture, méthode, limites, sources, texte par zone |
| `contenu/interface.json` | Tous les libellés de l'interface |
| `data/pays.csv` | Les 42 pays : code ISO, nom, zone, appartenance à l'UE, population, position de l'étiquette |
| `data/carte-XX-*.csv` | Une ligne par pays et par carte, avec une colonne `explication` prête à afficher |
| `data/carte-02-poles.csv` | Vingt pôles urbains |
| `data/carte-03-studios.csv` | 70 entreprises géolocalisées et leur propriétaire |
| `data/carte-04-mouvements.csv`, `carte-04-sondage.csv` | 28 déplacements de studios, et un sondage à présenter à part |
| `data/carte-07-cas.csv` | 24 cas d'interdiction ou de retrait |
| `data/carte-09-mobilisations.csv` | 38 dates clés |
| `data/regions.csv` | Focus régionaux des cartes 1, 6 et 10 (Flandre, Salzbourg, Catalogne, etc.) |
| `data/sources.csv` | Toutes les sources, avec adresse, date et fiabilité |
| `geo/europe.topojson` | Fond Natural Earth simplifié. Propriétés : `iso`, `nom`, `zone`, `role` (`atlas` ou `contexte`) |

Lis tous ces fichiers avant d'écrire la moindre ligne de code.

# Règles non négociables

**Données**
1. N'invente rien, ne complète rien, n'arrondis rien. Si une valeur te semble fausse, signale-la dans ta réponse et laisse le fichier intact.
2. Une donnée absente s'affiche toujours en toutes lettres (« Donnée absente », « Hors UE », « non communiqué »). Jamais de zéro, de vide ni de tiret à la place.
3. Chaque explication affiche sa fiabilité et ses sources, avec un lien cliquable.
4. Les frontières du fond de carte sont un choix éditorial. Ne change pas de fond, et affiche `avertissement_frontieres` dans le pied de page.

**Textes**
1. Affiche les textes fournis mot pour mot, espaces insécables comprises. Aucun texte en dur dans le code : tout vient de `contenu/` et de `data/`.
2. S'il manque un libellé, ajoute-le dans `interface.json` et liste tes ajouts à la fin de l'étape. Règles d'écriture : français courant et direct, guillemets « », pas de tiret cadratin, pas de participe présent, pas d'émoji, pas de jargon ni d'anglicisme.

# Socle technique

- Vite et TypeScript, sans framework d'interface.
- D3 en modules séparés (`d3-geo`, `d3-selection`, `d3-zoom`, `d3-transition`, `d3-force`, `d3-shape`) et `topojson-client`.
- Rendu en SVG : 42 pays, c'est léger, net à tout zoom et accessible au clavier.
- CSV, JSON et fond de carte importés à la compilation, puis `vite-plugin-singlefile` pour tout réunir dans un fichier. Polices comprises, en woff2.
- Aucun appel réseau à l'exécution, aucun traceur, aucun cookie.
- Un moteur de carte unique, piloté par une configuration par carte. Dix composants copiés-collés seraient un échec.

# Direction artistique

Référence : la grande carte murale de salle de classe, repensée pour l'écran. Franche, colorée, lisible de loin. Pas de fond noir fluo « gamer », pas de dégradés, pas d'effet verre, pas de grille de cartes arrondies toutes pareilles.

- **Surfaces** : mer `#DCEBF5`, terres `#FFFFFF`, pays de contexte `#EEF2F6`, encre `#14213D`. Thème clair uniquement.
- **Couleur par planche** : chaque carte a son `accent`. Il habille le bandeau de titre, l'onglet et les éléments actifs. Il ne code jamais une donnée.
- **Couleurs de données** : uniquement celles de la légende dans `atlas.json`. La palette a été testée pour le daltonisme. N'en ajoute aucune.
- **Motifs** : applique le champ `motif` (rayures, points, hachures) en plus de la couleur, et les formes indiquées pour les points. La couleur ne porte jamais l'information seule.
- **Typographie** : Bricolage Grotesque pour les titres et les grands numéros, Atkinson Hyperlegible pour le reste. Paquets `@fontsource`. Texte courant à 17 px minimum, 15 px pour les notes.
- **Signature** : dix onglets colorés façon intercalaires de classeur, toujours visibles, avec le numéro de chaque carte en très grand sur sa planche.
- **Mouvement** : 250 ms au changement de couleur ou de bascule, rien d'autre. Respecte `prefers-reduced-motion`.

# Structure

**Sommaire.** Titre, introduction, trois parties, dix vignettes. Chaque vignette est une vraie mini-carte colorée avec les données, pas une icône.

**Planche.** Une page par carte. Sur grand écran, la carte occupe environ deux tiers de la largeur, le panneau d'explications un tiers. La légende reste hors de la carte, sinon elle cache l'Islande.

**Panneau d'explications.** Trois niveaux, avec un fil d'Ariane du type « Europe › Pays nordiques › Finlande » :
1. *Europe* : chapeau, trois points à retenir, lecture de la carte, puis la liste des sept zones.
2. *Zone* : texte de la zone, liste de ses pays. Les autres pays pâlissent sur la carte.
3. *Pays* : explication, chiffres clés, éléments liés (studios, cas, mobilisations, mouvements), focus régionaux s'il y en a, fiabilité, sources.

Méthode, limites et sources de la carte sont toujours accessibles en bas du panneau, repliées par défaut.

**Fiche pays.** Depuis n'importe quel pays : « Ce pays en dix cartes », avec les dix explications à la suite et un lien vers chaque carte.

**Sources.** Une page qui liste tout `sources.csv`, filtrable par carte.

# Comportements communs

- **Survol** : infobulle avec le nom du pays, la valeur ou la catégorie, et la première phrase de l'explication. Au clic ou au toucher, le panneau s'ouvre sur le pays. Rien d'essentiel ne doit dépendre du survol.
- **Légende active** : un clic sur une classe isole les pays concernés et affiche leur nombre.
- **Recherche de pays** tolérante aux accents et à la casse.
- **Zoom et déplacement** bornés, avec boutons et bouton de recadrage. Sur mobile, un doigt fait défiler la page, deux doigts déplacent la carte.
- **Petits pays** : Malte, Luxembourg, Chypre, Monténégro et Kosovo reçoivent une pastille cliquable de 24 px minimum, de la couleur du pays, reliée par un trait si besoin.
- **Étiquettes** : noms des pays affichés selon la place disponible, à partir de `lat_etiquette` et `lon_etiquette`. Aucun chevauchement.
- **Adresse partageable** : `#/carte/8/pays/FI`, `#/carte/8/zone/nord`, `#/pays/FI`. Le bouton retour du navigateur fonctionne.
- **Tableau** : chaque carte a son équivalent en tableau triable, et un export CSV.
- **Export PNG** : carte, titre, légende, sources et date, en 1600 px de large, prêt pour un article ou LinkedIn.

# Projection

Lambert azimutale équivalente, centrée vers 13° E et 52° N : les surfaces restent honnêtes. Cadre de l'Islande à l'ouest de la Russie, et de Chypre au cap Nord. La Russie sort du cadre à l'est, c'est voulu.

# Particularités par carte

1. **Aides** : la fiche pays présente trois lignes séparées : production, recherche, création de studio.
2. **Économie** : cercles proportionnels en surface (rayon en racine carrée), placés au point d'étiquette, sur un fond coloré par chiffre d'affaires par emploi. Bascule vers les vingt pôles. Un pays sans chiffre d'affaires n'a pas de cercle, et la fiche dit pourquoi.
3. **Propriétaires** : jusqu'à six entreprises dans une même ville. Écarte les points avec `d3-force` et garde un trait fin vers la ville réelle. Plein : contrôle. Contour : part minoritaire. Filtre par origine et par propriétaire. « Cession en cours » et « fermé » ont leur propre marque.
4. **Exode** : flèches courbes, pointillées avant 2022, mises en valeur par entreprise au survol. Les destinations `hors_cadre` sortent par le bord avec leur nom. L'épaisseur est constante, car aucun effectif par destination n'est connu. Le sondage s'affiche en barres dans une vue séparée, avec sa méthode.
5. **Loot boxes** : liseré autour des pays concernés par le projet européen, en plus de la couleur. Affiche clairement que ce n'est pas un avis juridique.
6. **Âge** : points régionaux pour Vienne, la Carinthie et Salzbourg, visibles sans zoomer.
7. **Interdictions** : pictogrammes rangés en petite grille dans chaque pays. Plein : en vigueur. Contour : levé ou jamais appliqué. Drapeau : retrait par l'éditeur. Filtre par motif et par décennie.
8. **Stop Killing Games** : bascule entre pourcentage du seuil et signatures pour 100 000 habitants, avec les bornes de `seuils_alternatifs`. Sur la deuxième vue, la classe « Seuil manqué » disparaît de la légende.
9. **Syndicats** : curseur temporel de 1985 à 2026, avec lecture automatique à l'arrêt par défaut. Les lignes « capitale par défaut » portent une marque discrète et une note.
10. **Langues** : marque visuellement le plancher de 2 %. Points régionaux cliquables pour le catalan, le basque, le gallois et les autres.

# Accessibilité et mobile

- Navigation complète au clavier : onglets, zones, pays, légende, tableau. Focus bien visible.
- Contrastes AA. Textes alternatifs pour chaque carte, à partir du titre et des points à retenir.
- Cibles tactiles de 44 px, sauf les pastilles de petits pays (24 px, avec la recherche et la liste des zones comme solution de repli).
- À 390 px de large : carte en haut, panneau dessous, onglets à défilement horizontal, aucun débordement de la page.

# Méthode de travail

Avance par étapes. Aux étapes marquées « arrêt », montre le résultat et attends mon accord.

0. **Lecture.** Lis les fichiers, lance les contrôles ci-dessous, puis donne-moi un plan de quinze lignes maximum et la liste des anomalies. **Arrêt.**
1. **Pilote.** Socle technique, moteur de carte, et la carte 8 terminée de bout en bout : panneau à trois niveaux, légende, recherche, tableau, adresse, export, mobile. **Arrêt.**
2. **Cartes à couleurs.** Cartes 1, 2, 5, 6 et 10.
3. **Cartes à points et à flux.** Cartes 3, 4, 7 et 9. **Arrêt.**
4. **Ensemble.** Sommaire, fiche pays, page des sources, transitions entre planches.
5. **Recette.** Passe la liste ci-dessous et corrige. **Arrêt.**

À chaque étape, prends des captures avec Playwright en 1440 × 900 et en 390 × 844. Regarde-les vraiment : chevauchements, textes coupés, pays illisibles, légende mal placée. Corrige avant de me montrer quoi que ce soit.

# Contrôles automatiques

Écris `npm run verifier`, qui échoue si :
- un des dix fichiers pays n'a pas exactement les 42 codes de `pays.csv` ;
- un pays de `pays.csv` n'existe pas dans le fond de carte ;
- une cellule est vide ;
- une catégorie ou une valeur n'a pas de classe dans la légende ;
- un identifiant de source n'existe pas dans `sources.csv` ;
- un texte affiché diffère du fichier d'origine ;
- un texte contient un tiret cadratin ou des guillemets droits.

# L'atlas est terminé quand

- [ ] `dist/index.html` s'ouvre d'un double-clic, sans connexion, sans erreur dans la console.
- [ ] Les 420 explications par pays et les 70 textes de zone sont accessibles.
- [ ] `npm run verifier` et la compilation passent sans erreur.
- [ ] Un pays choisi sur une carte le reste quand on change de carte.
- [ ] Chaque carte se lit en niveaux de gris.
- [ ] Chaque carte s'utilise au clavier et sur un téléphone.
- [ ] Un `LISEZMOI.md` d'une page explique comment modifier un texte, une valeur ou une couleur, puis recompiler.

Commence par l'étape 0.
