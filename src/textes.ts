/** Libellés de l'interface et mise en forme des valeurs. Aucun texte en dur ailleurs. */
import libelles from '../contenu/interface.json';

type Variables = Record<string, string | number>;

export function t(chemin: string, variables: Variables = {}): string {
  let noeud: unknown = libelles;
  for (const cle of chemin.split('.')) noeud = (noeud as Record<string, unknown> | undefined)?.[cle];
  if (typeof noeud !== 'string') throw new Error(`Libellé absent de interface.json : ${chemin}`);
  return noeud.replace(/\{(\w+)\}/g, (_, nom: string) => String(variables[nom] ?? `{${nom}}`));
}

export const bascules = (carte: number): string[] => {
  const cle = `carte_${String(carte).padStart(2, '0')}`;
  return (libelles.bascules as Record<string, string[]>)[cle] ?? [];
};

const ESPACE_MILLIERS = '\u202f';
export const estNombre = (v: string): boolean => /^-?\d+(\.\d+)?$/.test(v);

/** 54538 devient 54 538 et 4.0 devient 4,0 : les chiffres du fichier, tous, sans arrondi. */
export function nombre(v: string | number): string {
  const [entier, decimales] = String(v).split('.');
  const groupe = entier.replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE_MILLIERS);
  return decimales === undefined ? groupe : `${groupe},${decimales}`;
}

const MENTIONS: Record<string, string> = { 'hors UE': 'etats.hors_ue', 'donnée absente': 'etats.donnee_absente' };
/** Les colonnes dont les nombres sont des dates et pas des quantités. */
const ANNEES = new Set(['annee', 'depuis', 'date', 'fin']);

/** L'unité se lit dans le nom de la colonne. */
const unite = (colonne: string): string | null =>
  colonne.startsWith('pourcentage') || colonne.endsWith('_pct')
    ? 'unites.pourcent'
    : colonne.endsWith('_meur')
      ? 'unites.meur'
      : colonne.endsWith('_keur')
        ? 'unites.keur'
        : null;

/** Une cellule telle qu'on la montre : une absence s'écrit en toutes lettres. */
export function valeur(v: string, colonne = ''): string {
  if (MENTIONS[v]) return t(MENTIONS[v]);
  if (colonne === 'date') return dateLongue(v);
  if (!estNombre(v) || ANNEES.has(colonne)) return v;
  const u = unite(colonne);
  return u ? t(u, { nombre: nombre(v) }) : nombre(v);
}

/** « 1 cas recensé », « 9 cas recensés », « Aucun cas recensé ». */
export function accorder(chemin: string, n: number): string {
  const formes = chemin.split('.').reduce((noeud: unknown, cle) => (noeud as Record<string, unknown>)?.[cle], libelles) as object;
  return t(`${chemin}.${n === 0 && 'zero' in formes ? 'zero' : n < 2 ? 'un' : 'plusieurs'}`, { nombre: nombre(n) });
}

export const majuscule = (v: string): string => v.charAt(0).toUpperCase() + v.slice(1);

const mois = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' });
/** 2023-10-01 devient 1er octobre 2023, et 2026-12 devient décembre 2026. Une année seule ou une mention reste telle quelle. */
export function dateLongue(date: string): string {
  const [, annee, , jour] = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(date) ?? [];
  if (!annee) return date;
  const moisAnnee = `${mois.format(new Date(date))} ${annee}`;
  return jour ? `${jour === '01' ? '1er' : Number(jour)}\u00a0${moisAnnee}` : moisAnnee;
}

/** L'intitulé d'une colonne. Deux fichiers peuvent donner deux sens au même nom. */
export function intitule(colonne: string, fichier = ''): string {
  const propres = (libelles.colonnes_propres as Record<string, Record<string, string>>)[fichier.replace(/\.csv$/, '')];
  return propres?.[colonne] ?? t(`colonnes.${colonne}`);
}

/** Première phrase d'un texte, sans se faire piéger par les sigles ni les initiales. */
export function premierePhrase(texte: string): string {
  const fin = /(?:[a-zà-ÿœ]{2}|[\d)%€»])[\s\u00a0\u202f]?[.!?…](?=\s+[«A-ZÀ-Ý\d])/u.exec(texte);
  return fin ? texte.slice(0, fin.index + fin[0].length) : texte;
}

/** « 29,1 % » dans un texte vaut 29.1. */
export const lireNombre = (texte: string): number => Number(/\d+(?:,\d+)?/.exec(texte)?.[0].replace(',', '.'));

export const sansAccents = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
