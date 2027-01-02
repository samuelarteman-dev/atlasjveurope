/**
 * Une planche = une configuration. Le moteur, le panneau, la légende, le tableau
 * et l'export lisent cette configuration et rien d'autre. Son vocabulaire est dans modele.ts.
 */
import { cartes, csv, pays, sources, type Carte, type ClasseLegende } from './donnees.ts';
import {
  borneBasse,
  chiffree,
  estAbsence,
  identifiant,
  parCategories,
  parSeuils,
  SANS_COULEUR,
  tableauPays,
  trouver,
  type Fabrique,
  type Mesure,
  type Planche,
  type Repere,
  type Signe,
  type Taille,
} from './modele.ts';
import { fabriquesPoints } from './planches-points.ts';
import { bascules, estNombre, lireNombre, nombre, t, valeur } from './textes.ts';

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
      id: identifiant(r.nom),
      iso: r.iso,
      isos: [r.iso],
      nom: r.nom,
      lon: Number(r.lon),
      lat: Number(r.lat),
      valeur: r.valeur,
      detail: pays.get(r.iso)!.nom,
      explication: r.explication,
      sources: [r.source],
      fiabilite: sources.get(r.source)!.fiabilite,
      marqueur: { classe: classer(r.valeur), forme: 'cercle' },
      etiquette: r.nom,
      part: null,
    }));

/** Les points régionaux prennent la couleur de leur classe : le signe, lui, reste vide. */
const signeRegion: Signe = { libelle: t('legende.points_regions'), region: true };

const fabriques: Record<number, Fabrique> = {
  ...fabriquesPoints,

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
        id: identifiant(v.ville),
        iso: v.iso,
        isos: [v.iso],
        nom: v.ville,
        lon: Number(v.lon),
        lat: Number(v.lat),
        valeur: t('unites.emplois', { nombre: nombre(v.emplois) }),
        detail: `${v.pays}, ${v.annee}`,
        explication: null,
        sources: [v.source],
        fiabilite: sources.get(v.source)!.fiabilite,
        marqueur: { classe: null },
        etiquette: v.ville,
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
          teinte: false,
          compter: couleurs.compter,
          signes: [],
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
          tableaux: [
            {
              fichier,
              titre: parPole,
              colonnes: ['ville', 'pays', 'emplois', 'annee'],
              tri: { colonne: 'emplois', croissant: false },
              reperes: poles,
            },
          ],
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
      mesures: [{ ...parCategories(carte), signes: [{ libelle: t('colonnes.concerne_par_projet_ue'), lisere: true }] }],
      chiffres: ['membre_ue', 'concerne_par_projet_ue'],
      colonnes: ['categorie', 'membre_ue', 'concerne_par_projet_ue', 'fiabilite'],
      regions: [],
      lisere: {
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
      mesures: [{ ...parCategories(carte), points: regions, signes: [signeRegion] }],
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
          ...parSeuils(champ, '', carte.legende),
          classe: (ligne) => trouver(carte.legende, ligne.niveau),
          detail: (ligne) => ligne.langue,
          points: regions,
          signes: [signeRegion],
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
    const { colonnes, ...reste } = fabrique(carte, lignes);
    p = { carte, lignes, ...reste };
    for (const m of p.mesures) if (!m.tableaux.length) m.tableaux = [tableauPays(carte, colonnes, m)];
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
    if (mesure.rang) return mesure.rang(ligne);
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
  const reperes = [...p.regions, ...(p.poles ?? []), ...(p.elements?.reperes ?? [])].flatMap((r) => r.sources);
  return [...new Set([...carte.sources, ...citees, ...reperes])].filter((id) => id !== 'aucune source mobilisée');
}
