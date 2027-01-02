/** Point d'entrée unique vers contenu/, data/ et geo/. Tout est lu à la compilation. */
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Feature, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import atlasBrut from '../contenu/atlas.json';
import fondBrut from '../geo/europe.topojson?raw';
import { lireCsv, type Ligne } from './csv.ts';

export type Motif = 'plein' | 'rayures' | 'points' | 'hachures' | 'quadrillage';

export interface ClasseLegende {
  id: string;
  libelle: string;
  couleur: string;
  motif: string;
  definition: string;
}

export interface Carte {
  id: number;
  slug: string;
  partie: string;
  titre: string;
  sous_titre: string;
  chapeau: string;
  a_retenir: string[];
  type: string;
  champ_couleur: string;
  champ_alternatif?: string;
  champ_taille?: string;
  accent: string;
  legende: ClasseLegende[];
  lecture: string;
  methode: string;
  limites: string;
  sources: string[];
  seuils_alternatifs?: number[];
  fichier_pays: string;
  fichier_points?: string;
  zones: Record<string, string>;
}

export interface Zone {
  id: string;
  nom: string;
  pays: string[];
}

export interface Atlas {
  titre: string;
  sous_titre: string;
  date_donnees: string;
  introduction: string;
  parties: { nom: string; cartes: number[] }[];
  zones: Zone[];
  avertissement_frontieres: string;
  cartes: Carte[];
}

export const atlas = atlasBrut as unknown as Atlas;

const fichiers = import.meta.glob('../data/*.csv', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;

/** Le texte exact du fichier : c'est lui qui part dans l'export CSV. */
export const csvBrut = (nom: string): string => {
  const texte = fichiers[`../data/${nom}`];
  if (texte === undefined) throw new Error(`Fichier introuvable : data/${nom}`);
  return texte;
};
export const csv = (nom: string): Ligne[] => lireCsv(csvBrut(nom)).lignes;

export const listePays = csv('pays.csv');
export const pays = new Map(listePays.map((p) => [p.iso, p]));
export const sources = new Map(csv('sources.csv').map((s) => [s.id, s]));
export const zones = new Map(atlas.zones.map((z) => [z.id, z]));
export const cartes = new Map(atlas.cartes.map((c) => [c.id, c]));

interface ProprietesFond {
  iso: string;
  nom: string;
  zone: string;
  role: 'atlas' | 'contexte';
}
export type Territoire = Feature<Polygon | MultiPolygon, ProprietesFond>;

const fond = JSON.parse(fondBrut) as Topology<{ pays: GeometryCollection<ProprietesFond> }>;
export const territoires = feature(fond, fond.objects.pays).features as Territoire[];
/** Le contour d'un groupe de pays : ses côtes et ses frontières avec le reste, sans ses frontières internes. */
export const contourDe = (isos: ReadonlySet<string>): MultiLineString =>
  mesh(fond, fond.objects.pays, (a, b) => {
    const [x, y] = [a, b].map((g) => isos.has((g.properties as ProprietesFond).iso));
    return a === b ? x : x !== y;
  });
/** Côtes et frontières des pays de l'atlas, chaque trait une seule fois. */
export const traits: MultiLineString = mesh(
  fond,
  fond.objects.pays,
  (a, b) => [a, b].some((g) => (g.properties as ProprietesFond).role === 'atlas'),
);
