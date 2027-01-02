/**
 * Une planche = une configuration. Le moteur, le panneau, la légende, le tableau
 * et l'export lisent cette configuration et rien d'autre.
 */
import { cartes, csv, pays, type Carte, type ClasseLegende } from './donnees.ts';
import type { Ligne } from './csv.ts';
import { bascules, estNombre, lireNombre, nombre, sansAccents, t, valeur } from './textes.ts';

/** Un point posé sur la carte : une région, un pôle urbain. */
export interface Repere {
  id: string;
  iso: string;
  nom: string;
  lon: number;
  lat: number;
  valeur: string;
  /** Deuxième ligne de l'infobulle. */
  detail: string | null;
  explication: string | null;
  source: string;
  classe: ClasseLegende | null;
  /** Grandeur montrée par la surface du cercle, rapportée au maximum. Sans elle, le point a une taille fixe. */
  part: number | null;
}

/** Cercles proportionnels : la surface, et non le rayon, suit la valeur. */
export interface Taille {
  titre: string;
  part(ligne: Ligne): number | null;
  /** Trois cercles témoins pour la légende. */
  temoins: { part: number; libelle: string }[];
}

export interface Mesure {
  /** Colonne du CSV qui donne la couleur. */
  champ: string;
  /** Colonne mise en avant et qui ordonne les listes. C'est le plus souvent la même. */
  principal: string;
  libelle: string;
  categories: boolean;
  /** Vide quand la vue ne colore pas les pays. */
  classes: ClasseLegende[];
  classe(ligne: Ligne): ClasseLegende;
  valeur(ligne: Ligne): string;
  detail(ligne: Ligne): string | null;
  /** Valeur courte, écrite sous le nom du pays. Nulle si le pays n'a pas de chiffre. */
  etiquette(ligne: Ligne): string | null;
  taille?: Taille;
  points?: Repere[];
  /** Un tableau d'autre chose que de pays : ici, de pôles. */
  tableau?: { fichier: string; colonnes: string[] };
}

export interface Planche {
  carte: Carte;
  lignes: Map<string, Ligne>;
  mesures: Mesure[];
  /** Colonnes reprises dans les chiffres clés de la fiche pays. */
  chiffres: string[];
  /** Colonnes qui contiennent une énumération, présentées chacune dans son bloc. */
  enumerations?: string[];
  /** Colonnes du tableau, après le nom du pays et la zone. */
  colonnes: string[];
  regions: Repere[];
  poles?: Repere[];
  lisere?: { libelle: string; isos: ReadonlySet<string> };
  /** Barre de 0 à 100 % avec un seuil marqué. */
  jauge?: { champ: string; seuil: number; libelle: string };
  avertissement?: string;
}

/** Ce que les fichiers écrivent quand il n'y a pas de valeur, et la classe de légende associée. */
const ABSENCES: Record<string, string> = { 'hors UE': 'hors_ue', 'donnée absente': 'absent' };

const estAbsence = (c: ClasseLegende): boolean => Object.values(ABSENCES).includes(c.id);

/** Borne basse d'une classe, lue dans son identifiant : « 375-479 » donne 375, « 480+ » donne 480. */
const borneBasse = (c: ClasseLegende): number => Number(/^\d+/.exec(c.id)?.[0]);

const chiffree = (champ: string) => (ligne: Ligne) => (estNombre(ligne[champ]) ? valeur(ligne[champ], champ) : null);

const trouver = (classes: ClasseLegende[], id: string): ClasseLegende => {
  const classe = classes.find((c) => c.id === id);
  if (!classe) throw new Error(`Aucune classe de légende « ${id} »`);
  return classe;
};

function parSeuils(champ: string, libelle: string, classes: ClasseLegende[]): Mesure {
  const paliers = classes.filter((c) => !estAbsence(c)).sort((a, b) => borneBasse(b) - borneBasse(a));
  return {
    champ,
    principal: champ,
    libelle,
    categories: false,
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

function parCategories(carte: Carte): Mesure {
  const classe = (ligne: Ligne): ClasseLegende => trouver(carte.legende, ligne[carte.champ_couleur]);
  return {
    champ: carte.champ_couleur,
    principal: carte.champ_couleur,
    libelle: '',
    categories: true,
    classes: carte.legende,
    classe,
    valeur: (ligne) => classe(ligne).libelle,
    detail: () => null,
    etiquette: () => null,
  };
}

/** Classes de la deuxième vue : mêmes couleurs, bornes prises dans `seuils_alternatifs`. */
function classesAlternatives(carte: Carte, modeles: ClasseLegende[]): ClasseLegende[] {
  const bornes = carte.seuils_alternatifs ?? [];
  return modeles.map((modele, i) => {
    const min = bornes[i - 1];
    const max = bornes[i];
    const libelle =
      min === undefined
        ? t('bornes.moins_de', { max: nombre(max) })
        : max === undefined
          ? t('bornes.et_plus', { min: nombre(min) })
          : t('bornes.entre', { min: nombre(min), max: nombre(max - 1) });
    return { ...modele, id: max === undefined ? `${min}+` : `${min ?? 0}-${max - 1}`, libelle };
  });
}

/** Les régions de la carte. `classer` dit la couleur d'une région d'après sa valeur. */
const regionsDe = (carte: Carte, classer: (valeur: string) => ClasseLegende | null): Repere[] =>
  csv('regions.csv')
    .filter((r) => Number(r.carte) === carte.id)
    .map((r) => ({
      id: sansAccents(r.nom).replaceAll(' ', '-'),
      iso: r.iso,
      nom: r.nom,
      lon: Number(r.lon),
      lat: Number(r.lat),
      valeur: r.valeur,
      detail: pays.get(r.iso)!.nom,
      explication: r.explication,
      source: r.source,
      classe: classer(r.valeur),
      part: null,
    }));

/** Une vue qui ne colore pas les pays les laisse blancs, comme la terre du fond. */
const SANS_COULEUR: ClasseLegende = { id: '', libelle: '', couleur: '#FFFFFF', motif: 'plein', definition: '' };

type Fabrique = (carte: Carte, lignes: Map<string, Ligne>) => Omit<Planche, 'carte' | 'lignes'>;

const fabriques: Record<number, Fabrique> = {
  1(carte) {
    const aides = ['aide_culturelle', 'aide_recherche', 'aide_creation_studio'];
    return {
      mesures: [parCategories(carte)],
      enumerations: aides,
      chiffres: ['annee'],
      colonnes: ['categorie', ...aides, 'annee', 'fiabilite'],
      regions: regionsDe(carte, () => null),
    };
  },

  2(carte, lignes) {
    const [parPays, parPole] = bascules(2);
    const taille = carte.champ_taille!;
    const maximum = Math.max(...[...lignes.values()].map((l) => Number(l[taille])).filter((n) => n > 0));
    const fichier = 'carte-02-poles.csv';
    const villes = csv(fichier);
    const plusGrand = Math.max(...villes.map((v) => Number(v.emplois)));
    const poles = villes.map(
      (v): Repere => ({
        id: sansAccents(v.ville).replaceAll(' ', '-'),
        iso: v.iso,
        nom: v.ville,
        lon: Number(v.lon),
        lat: Number(v.lat),
        valeur: t('unites.emplois', { nombre: nombre(v.emplois) }),
        detail: `${v.pays}, ${v.annee}`,
        explication: null,
        source: v.source,
        classe: null,
        part: Number(v.emplois) / plusGrand,
      }),
    );
    const temoins = (valeurs: number[], max: number, champ: string): Taille['temoins'] =>
      valeurs.map((v) => ({ part: v / max, libelle: valeur(String(v), champ) }));
    const couleurs = parSeuils(carte.champ_couleur, parPays, carte.legende);
    return {
      mesures: [
        {
          ...couleurs,
          // Le cercle et le titre parlent du chiffre d'affaires ; la couleur, de ce que pèse un emploi.
          principal: taille,
          valeur: (ligne) => valeur(ligne[taille], taille),
          detail: (ligne) =>
            estNombre(ligne[carte.champ_couleur])
              ? t('unites.keur_par_emploi', { nombre: nombre(ligne[carte.champ_couleur]) })
              : null,
          etiquette: chiffree(taille),
          taille: {
            titre: t('legende.taille_ca'),
            part: (ligne) => (estNombre(ligne[taille]) ? Number(ligne[taille]) / maximum : null),
            temoins: temoins([4000, 1000, 100], maximum, taille),
          },
        },
        {
          champ: 'emplois',
          principal: 'emplois',
          libelle: parPole,
          categories: false,
          classes: [],
          classe: () => SANS_COULEUR,
          valeur: (ligne) =>
            estNombre(ligne.emplois)
              ? t('unites.emplois', { nombre: nombre(ligne.emplois) })
              : valeur(ligne.emplois, 'emplois'),
          detail: () => null,
          etiquette: () => null,
          taille: {
            titre: t('legende.taille_emplois'),
            part: () => null,
            temoins: temoins([9000, 5000, 2000], plusGrand, 'emplois'),
          },
          points: poles,
          tableau: { fichier, colonnes: ['ville', 'pays', 'emplois', 'annee'] },
        },
      ],
      chiffres: ['chiffre_affaires_meur', 'ca_par_emploi_keur', 'emplois', 'studios', 'annee'],
      colonnes: ['chiffre_affaires_meur', 'ca_par_emploi_keur', 'emplois', 'studios', 'annee', 'fiabilite'],
      regions: [],
      poles,
    };
  },

  5(carte, lignes) {
    return {
      mesures: [parCategories(carte)],
      chiffres: ['membre_ue', 'concerne_par_projet_ue'],
      colonnes: ['categorie', 'membre_ue', 'concerne_par_projet_ue', 'fiabilite'],
      regions: [],
      lisere: {
        libelle: t('colonnes.concerne_par_projet_ue'),
        isos: new Set([...lignes.values()].filter((l) => l.concerne_par_projet_ue === 'oui').map((l) => l.iso)),
      },
      avertissement: t('avertissements.carte_05'),
    };
  },

  6(carte) {
    // Les trois Länder appliquent une étiquette par la loi : PEGI pour deux d'entre eux, l'USK allemand pour le troisième.
    const classes: Record<string, string> = { PEGI: 'force_de_loi', USK: 'autre_systeme' };
    const regions = regionsDe(carte, (v) => trouver(carte.legende, classes[v]));
    return {
      mesures: [{ ...parCategories(carte), points: regions }],
      chiffres: ['systeme'],
      colonnes: ['categorie', 'systeme', 'fiabilite'],
      regions,
    };
  },

  8(carte) {
    const [enPourcentage, parHabitant] = bascules(8);
    const absentes = carte.legende.filter(estAbsence);
    // « Seuil manqué » n'a pas de sens par habitant : la classe sort de la légende.
    const couleurs = carte.legende.filter((c) => !estAbsence(c) && borneBasse(c) >= 100);
    const colonnes = ['signatures', 'seuil', 'pourcentage_seuil', 'signatures_100k_hab', 'seuil_atteint'];
    return {
      mesures: [
        parSeuils(carte.champ_couleur, enPourcentage, carte.legende),
        parSeuils(carte.champ_alternatif!, parHabitant, [...classesAlternatives(carte, couleurs), ...absentes]),
      ],
      chiffres: [...colonnes, 'population_2025'],
      colonnes: [...colonnes, 'fiabilite'],
      regions: [],
    };
  },

  10(carte) {
    const champ = carte.champ_couleur;
    // Les bornes sont écrites dans les libellés : « 2 à 4,9 % », « 5 à 11,9 % ». Le plancher part de zéro.
    const plancher = trouver(carte.legende, 'plancher');
    const paliers = ['bon', 'moyen', 'faible'].map((id) => trouver(carte.legende, id));
    const regions = regionsDe(
      carte,
      (v) => paliers.find((c) => lireNombre(v) >= lireNombre(c.libelle)) ?? plancher,
    );
    return {
      mesures: [
        {
          champ,
          principal: champ,
          libelle: '',
          categories: false,
          classes: carte.legende,
          classe: (ligne) => trouver(carte.legende, ligne.niveau),
          valeur: (ligne) => valeur(ligne[champ], champ),
          detail: (ligne) => ligne.langue,
          etiquette: chiffree(champ),
          points: regions,
        },
      ],
      chiffres: ['langue', 'jeux', 'part_pct', 'estimation_traductions_choisies'],
      colonnes: ['langue', 'jeux', 'part_pct', 'estimation_traductions_choisies', 'fiabilite'],
      regions,
      jauge: { champ, seuil: lireNombre(plancher.libelle), libelle: plancher.libelle },
    };
  },
};

export const planchesPretes: number[] = Object.keys(fabriques).map(Number);

const cache = new Map<number, Planche>();

export function planche(id: number): Planche | null {
  const carte = cartes.get(id);
  const fabrique = fabriques[id];
  if (!carte || !fabrique) return null;
  let p = cache.get(id);
  if (!p) {
    const lignes = new Map(csv(carte.fichier_pays).map((l) => [l.iso, l]));
    p = { carte, lignes, ...fabrique(carte, lignes) };
    cache.set(id, p);
  }
  return p;
}

/**
 * Ordonne des pays pour une liste. Des chiffres : du plus grand au plus petit, puis les absents.
 * Des catégories : dans l'ordre de la légende.
 */
export function ordonner(isos: string[], p: Planche, mesure: Mesure): string[] {
  const rang = (iso: string): number => {
    const ligne = p.lignes.get(iso)!;
    if (mesure.categories) return mesure.classes.indexOf(mesure.classe(ligne));
    const brut = ligne[mesure.principal];
    return estNombre(brut) ? -Number(brut) : Infinity;
  };
  return [...isos].sort((a, b) => (rang(a) === rang(b) ? 0 : rang(a) - rang(b)));
}

/** Les sources listées pour la carte, puis celles que seules ses fiches, ses régions ou ses points citent. */
export function sourcesDeLaPlanche(p: Planche): string[] {
  const { carte } = p;
  const citees = csv(carte.fichier_pays).flatMap((l) => l.sources.split('|'));
  const points = carte.fichier_points ? csv(carte.fichier_points).flatMap((l) => (l.sources ?? l.source).split('|')) : [];
  const reperes = [...p.regions, ...(p.poles ?? [])].map((r) => r.source);
  return [...new Set([...carte.sources, ...citees, ...points, ...reperes])].filter((id) => id !== 'aucune source mobilisée');
}
