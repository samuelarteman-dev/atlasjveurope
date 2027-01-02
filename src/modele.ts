/** Le vocabulaire des planches : ce que le moteur, le panneau, la légende, le tableau et l'export savent lire. */
import type { Carte, ClasseLegende } from './donnees.ts';
import type { Ligne } from './csv.ts';
import type { Marqueur } from './moteur/formes.ts';
import { estNombre, sansAccents, t, valeur } from './textes.ts';

export interface Lieu {
  nom: string;
  lon: number;
  lat: number;
}

/** Un élément posé sur la carte : région, pôle, entreprise, cas, date clé ou déplacement. */
export interface Repere extends Lieu {
  id: string;
  /** Le pays qu'un clic ouvre. */
  iso: string;
  /** Les pays dont la fiche le cite. */
  isos: string[];
  marqueur: Marqueur;
  /** Le nom écrit sur la carte, s'il y en a un. Deux repères d'un même lieu peuvent partager le leur. */
  etiquette: string | null;
  /** Infobulle : à droite du nom, puis la ligne du dessous. */
  valeur: string;
  detail: string | null;
  /** Fiche du pays : l'état à droite du nom, puis les précisions à la suite. */
  etat?: string;
  precisions?: string[];
  explication: string | null;
  sources: string[];
  fiabilite: string;
  /** Grandeur montrée par la surface du cercle, rapportée au maximum. Sans elle, le point a une taille fixe. */
  part: number | null;
  /** Ce que lit le filtre de la carte : un propriétaire, une décennie, une année, une entreprise. */
  choix?: string;
  trajet?: Trajet;
}

/** Un déplacement, d'une ville à l'autre. */
export interface Trajet {
  depart: Lieu;
  arrivee: Lieu;
  /** La destination est loin du cadre : la flèche sort par le bord. */
  horsCadre: boolean;
  pointille: boolean;
  /** La source ne donne pas l'une des deux villes. */
  imprecis: boolean;
}

/** Cercles proportionnels : la surface, et non le rayon, suit la valeur. */
export interface Taille {
  titre: string;
  part(ligne: Ligne): number | null;
  /** Trois cercles témoins pour la légende. */
  temoins: { part: number; libelle: string }[];
}

/** Un signe de la légende qui n'est pas une classe. */
export interface Signe {
  libelle: string;
  marqueur?: Marqueur;
  fleche?: { evidee: boolean };
  /** Un point des années passées. */
  pale?: boolean;
  lisere?: boolean;
  region?: boolean;
}

/** Un filtre en plus de la légende. Exclusif : il remplace la classe isolée au lieu de s'y ajouter. */
export interface Choix {
  libelle: string;
  tous: string;
  options: { id: string; libelle: string; nombre: number }[];
  exclusif: boolean;
}

export interface Tableau {
  fichier: string;
  titre: string;
  colonnes: string[];
  tri: { colonne: string; croissant: boolean };
  /** Un repère par ligne du fichier, dans le même ordre. Sans eux, les lignes sont des pays. */
  reperes?: Repere[];
}

/** Un sondage en barres, à l'écart de la carte. */
export interface Sondage {
  series: { titre: string; lignes: { iso: string; nom: string; part: number | null; libelle: string }[] }[];
  source: string;
}

export interface Mesure {
  /** Colonne du CSV qui donne la couleur. */
  champ: string;
  /** Colonne mise en avant et qui ordonne les listes. C'est le plus souvent la même. */
  principal: string;
  libelle: string;
  categories: boolean;
  /** Les pays prennent la couleur de leur classe. Sinon ils restent blancs, et la légende parle des points. */
  teinte: boolean;
  /** Les classes de la légende. */
  classes: ClasseLegende[];
  classe(ligne: Ligne): ClasseLegende;
  valeur(ligne: Ligne): string;
  detail(ligne: Ligne): string | null;
  /** Valeur courte, écrite sous le nom du pays. Nulle si le pays n'a pas de chiffre. */
  etiquette(ligne: Ligne): string | null;
  /** La fiche du pays écrit sa valeur en mots, « 14 entreprises suivies », au lieu d'un chiffre et de son intitulé. */
  enMots?: boolean;
  /** Place d'un pays dans les listes, quand la colonne principale ne suffit pas. */
  rang?(ligne: Ligne): number;
  /** « 12 pays », « 17 entreprises » : ce que compte la légende. */
  compter(n: number): string;
  taille?: Taille;
  points?: Repere[];
  /** Les points d'un pays se rangent en grille sur lui au lieu de suivre leur ville. */
  grille?: boolean;
  signes: Signe[];
  choix?: Choix;
  /** Le curseur des années, et ce que dit le panneau pour chacune. */
  frise?: { debut: number; fin: number };
  sondage?: Sondage;
  tableaux: Tableau[];
}

export interface Planche {
  carte: Carte;
  lignes: Map<string, Ligne>;
  mesures: Mesure[];
  /** Colonnes reprises dans les chiffres clés de la fiche pays. */
  chiffres: string[];
  /** Colonnes qui contiennent une énumération, présentées chacune dans son bloc. */
  enumerations?: string[];
  regions: Repere[];
  poles?: Repere[];
  /** Entreprises, cas, dates ou déplacements, repris dans la fiche de leur pays. */
  elements?: { titre: string; reperes: Repere[] };
  lisere?: { isos: ReadonlySet<string> };
  /** Barre de 0 à 100 % avec un seuil marqué. */
  jauge?: { champ: string; seuil: number; libelle: string };
  avertissement?: string;
}

/** Ce que les fichiers écrivent quand il n'y a pas de valeur, et la classe de légende associée. */
const ABSENCES: Record<string, string> = { 'hors UE': 'hors_ue', 'donnée absente': 'absent' };

export const estAbsence = (c: ClasseLegende): boolean => Object.values(ABSENCES).includes(c.id);

/** Borne basse d'une classe, lue dans son identifiant : « 375-479 » donne 375, « 480+ » donne 480. */
export const borneBasse = (c: ClasseLegende): number => Number(/^\d+/.exec(c.id)?.[0]);

export const chiffree = (champ: string) => (ligne: Ligne) => (estNombre(ligne[champ]) ? valeur(ligne[champ], champ) : null);

export const trouver = (classes: ClasseLegende[], id: string): ClasseLegende => {
  const classe = classes.find((c) => c.id === id);
  if (!classe) throw new Error(`Aucune classe de légende « ${id} »`);
  return classe;
};

/** Une cellule telle qu'on la lit : un motif d'interdiction prend le nom que lui donne la légende. */
export const ecrireCellule = (carte: Carte, colonne: string, v: string): string =>
  (/^motif/.test(colonne) && carte.legende.find((c) => c.id === v)?.libelle) || valeur(v, colonne);

/** Le tableau des pays d'une carte. */
export const tableauPays = (carte: Carte, colonnes: string[], mesure: Pick<Mesure, 'categories' | 'principal'>): Tableau => ({
  fichier: carte.fichier_pays,
  titre: carte.sous_titre,
  colonnes: ['pays', 'zone', ...colonnes],
  tri: { colonne: mesure.categories ? 'categorie' : mesure.principal, croissant: mesure.categories },
});

/** Une vue qui ne colore pas les pays les laisse blancs, comme la terre du fond. */
export const SANS_COULEUR: ClasseLegende = { id: '', libelle: '', couleur: '#FFFFFF', motif: 'plein', definition: '' };

export const identifiant = (...noms: string[]): string => sansAccents(noms.join(' ')).replaceAll(' ', '-');

const compterPays = (nombre: number): string => t('legende.nombre', { nombre });

export function parSeuils(champ: string, libelle: string, classes: ClasseLegende[]): Mesure {
  const paliers = classes.filter((c) => !estAbsence(c)).sort((a, b) => borneBasse(b) - borneBasse(a));
  return {
    champ,
    principal: champ,
    libelle,
    categories: false,
    teinte: true,
    compter: compterPays,
    signes: [],
    tableaux: [],
    classes,
    classe(ligne) {
      const v = ligne[champ];
      const palier = estNombre(v) ? paliers.find((c) => Number(v) >= borneBasse(c)) : undefined;
      return palier ?? trouver(classes, ABSENCES[v] ?? v);
    },
    valeur: (ligne) => valeur(ligne[champ], champ),
    detail: () => null,
    etiquette: chiffree(champ),
  };
}

export function parCategories(carte: Carte): Mesure {
  const classe = (ligne: Ligne): ClasseLegende => trouver(carte.legende, ligne[carte.champ_couleur]);
  return {
    champ: carte.champ_couleur,
    principal: carte.champ_couleur,
    libelle: '',
    categories: true,
    teinte: true,
    compter: compterPays,
    signes: [],
    tableaux: [],
    classes: carte.legende,
    classe,
    valeur: (ligne) => classe(ligne).libelle,
    detail: () => null,
    etiquette: () => null,
  };
}

/** Ce qu'une planche ajoute à sa carte. `colonnes` : celles du tableau des pays, après le nom et la zone. */
export type Fabrique = (
  carte: Carte,
  lignes: Map<string, Ligne>,
) => Omit<Planche, 'carte' | 'lignes'> & { colonnes: string[] };
