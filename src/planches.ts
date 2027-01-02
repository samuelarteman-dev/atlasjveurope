/**
 * Une planche = une configuration. Le moteur, le panneau, la légende, le tableau
 * et l'export lisent cette configuration et rien d'autre.
 */
import { cartes, csv, type Carte, type ClasseLegende } from './donnees.ts';
import type { Ligne } from './csv.ts';
import { bascules, estNombre, nombre, t, valeur } from './textes.ts';

export interface Mesure {
  /** Colonne du CSV qui donne la couleur. */
  champ: string;
  libelle: string;
  classes: ClasseLegende[];
  classe(ligne: Ligne): ClasseLegende;
  valeur(ligne: Ligne): string;
  /** Valeur courte, écrite sous le nom du pays. Nulle si le pays n'a pas de chiffre. */
  etiquette(ligne: Ligne): string | null;
}

export interface Planche {
  carte: Carte;
  lignes: Map<string, Ligne>;
  mesures: Mesure[];
  /** Colonnes reprises dans les chiffres clés de la fiche pays. */
  chiffres: string[];
  /** Colonnes du tableau, après le nom du pays et la zone. */
  colonnes: string[];
}

/** Ce que les fichiers écrivent quand il n'y a pas de valeur, et la classe de légende associée. */
const ABSENCES: Record<string, string> = { 'hors UE': 'hors_ue', 'donnée absente': 'absent' };

const estAbsence = (c: ClasseLegende): boolean => Object.values(ABSENCES).includes(c.id);

/** Borne basse d'une classe, lue dans son identifiant : « 375-479 » donne 375, « 480+ » donne 480. */
const borneBasse = (c: ClasseLegende): number => Number(/^\d+/.exec(c.id)?.[0]);

function parSeuils(champ: string, libelle: string, classes: ClasseLegende[]): Mesure {
  const paliers = classes.filter((c) => !estAbsence(c)).sort((a, b) => borneBasse(b) - borneBasse(a));
  return {
    champ,
    libelle,
    classes,
    classe(ligne) {
      const v = ligne[champ];
      const trouvee = estNombre(v)
        ? paliers.find((c) => Number(v) >= borneBasse(c))
        : classes.find((c) => c.id === ABSENCES[v]);
      if (!trouvee) throw new Error(`Aucune classe de légende pour ${champ} = ${v}`);
      return trouvee;
    },
    valeur: (ligne) => valeur(ligne[champ], champ),
    etiquette: (ligne) => (estNombre(ligne[champ]) ? valeur(ligne[champ], champ) : null),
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

const fabriques: Record<number, (carte: Carte) => Omit<Planche, 'carte' | 'lignes'>> = {
  8(carte) {
    const [enPourcentage, parHabitant] = bascules(8);
    const absentes = carte.legende.filter(estAbsence);
    // « Seuil manqué » n'a pas de sens par habitant : la classe sort de la légende.
    const couleurs = carte.legende.filter((c) => !estAbsence(c) && borneBasse(c) >= 100);
    return {
      mesures: [
        parSeuils(carte.champ_couleur, enPourcentage, carte.legende),
        parSeuils(carte.champ_alternatif!, parHabitant, [...classesAlternatives(carte, couleurs), ...absentes]),
      ],
      chiffres: ['signatures', 'seuil', 'pourcentage_seuil', 'signatures_100k_hab', 'seuil_atteint'],
      colonnes: ['signatures', 'seuil', 'pourcentage_seuil', 'signatures_100k_hab', 'seuil_atteint', 'fiabilite'],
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
    p = { carte, lignes: new Map(csv(carte.fichier_pays).map((l) => [l.iso, l])), ...fabrique(carte) };
    cache.set(id, p);
  }
  return p;
}

/** Les sources listées pour la carte, puis celles que seules ses fiches pays citent. */
export function sourcesDeLaPlanche(carte: Carte): string[] {
  const citees = csv(carte.fichier_pays).flatMap((l) => l.sources.split('|'));
  const points = carte.fichier_points ? csv(carte.fichier_points).flatMap((l) => (l.sources ?? l.source).split('|')) : [];
  return [...new Set([...carte.sources, ...citees, ...points])].filter((id) => id !== 'aucune source mobilisée');
}
