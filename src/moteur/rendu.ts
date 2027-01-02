/**
 * Dessine l'Europe dans un SVG : fond, couleurs, trames, pastilles, étiquettes.
 * Ne connaît ni la souris, ni l'adresse, ni le panneau. Sert à l'écran et à l'export PNG.
 */
import { geoAzimuthalEqualArea, geoGraticule10, geoPath, type GeoProjection } from 'd3-geo';
import type { MultiPoint, Position } from 'geojson';
import { s } from '../dom.ts';
import { contourDe, listePays, pays, territoires, traits, type ClasseLegende } from '../donnees.ts';
import type { Repere } from '../modele.ts';
import { controle, courber } from './courber.ts';
import { ecarter } from './ecarter.ts';
import { encombrement, fleche, marqueur, pointe } from './formes.ts';
import { BLANC, ENCRE, jeuDeMotifs, mettreAEchelle, surFond, trame } from './motifs.ts';

const MER = '#DCEBF5';
const CONTEXTE = '#EEF2F6';
export const POLICE_TEXTE = "'Atkinson Hyperlegible', 'Bricolage Grotesque Variable', sans-serif";

/** Points que le cadre doit contenir : Islande, Portugal, cap Nord, Crète, Chypre, est de la Turquie. */
const CADRE: MultiPoint = {
  type: 'MultiPoint',
  coordinates: [
    [-24.6, 65.5],
    [-9.6, 38.7],
    [25.8, 71.3],
    [24.8, 34.7],
    [33, 34.3],
    [44.9, 39.7],
  ],
};

/** Décalage des pastilles par rapport au pays, en pixels : [grand écran, petit écran]. */
const PASTILLES: Record<string, [Position, Position]> = {
  LU: [
    [0, 0],
    [-8, -52],
  ],
  MT: [
    [0, 3],
    [-4, 6],
  ],
  CY: [
    [-34, 2],
    [-30, 4],
  ],
  ME: [
    [-27, 19],
    [-34, 42],
  ],
  XK: [
    [2, 0],
    [-10, 62],
  ],
};

/** En dessous de cette taille à l'écran, un petit pays passe par sa pastille. */
const TAILLE_PASTILLE = 30;

export interface Options {
  largeur: number;
  hauteur: number;
  /** Corps des étiquettes, en pixels. */
  corps: number;
  rayon: number;
  petitEcran: boolean;
  /** Multiplie traits et trames, pour l'export. */
  echelle: number;
  /** Une carte sans aucun nom : la vignette, dont le texte est à côté. */
  muette?: boolean;
}

export interface Transformation {
  k: number;
  x: number;
  y: number;
}

export interface Habillage {
  /** Faux : les pays restent blancs et la carte parle par ses points ou ses flèches. */
  teinte: boolean;
  classe(iso: string): ClasseLegende;
  etiquette(iso: string): string | null;
  /** Vrai si le pays passe au second plan. */
  attenue(iso: string): boolean;
  selection: string | null;
  /** Cercle proportionnel du pays : sa part de la plus grande valeur, en surface. */
  part?(iso: string): number | null;
  points?: Repere[];
  pointAttenue?(point: Repere): boolean;
  /** Opacité d'un point atténué. */
  pointPale?: number;
  /** Vrai si le point n'est pas encore là : sur le curseur des années, il est à venir. */
  pointCache?(point: Repere): boolean;
  /** Vrai si les points prennent leur nom sur la carte. */
  nommes?: boolean;
  /** Les points d'un pays se rangent en grille sur lui. */
  grille?: boolean;
  pointChoisi?: string | null;
  /** Pays entourés d'un liseré. */
  lisere?: ReadonlySet<string>;
}

/** Rayon du plus grand cercle proportionnel. La légende s'en sert aussi. */
export const rayonMaximal = (largeur: number, hauteur: number): number => Math.min(largeur, hauteur) * 0.055;

/** Un polygone découpé en bandes horizontales : chercher un point ne lit que les segments de sa bande. */
interface Anneaux {
  boite: [number, number, number, number];
  pas: number;
  /** Par bande, les segments à la suite : x1, y1, x2, y2. */
  bandes: number[][];
}
/** Un nom à écrire contre un point, un groupe de points ou une ville. */
interface Nomme {
  nom: string;
  /** Écrit sous le nom quand il y a la place. */
  chiffre: string | null;
  cx: number;
  cy: number;
  r: number;
  /** Au bord du cadre : le nom se met dessus ou dessous, décalé pour tenir. */
  auBord?: boolean;
}
interface Formes {
  trace: string;
  aire: number;
  polygones: Anneaux[];
  ancre: [number, number];
}
type Boite = [number, number, number, number];
interface Place {
  cx: number;
  cy: number;
  corps: number;
  lignes: string[];
  chiffre: boolean;
  boite: Boite;
  /** Part de l'étiquette posée sur son propre pays. */
  part: number;
}

const INTERLIGNE = 1.12;
/** Sur 32 points de contrôle, combien peuvent tomber chez un voisin. */
const DEBORD = 7;
const PARTOUT = 32;
/** Déplacements permis autour du point d'étiquette, du plus proche au plus lointain, en pixels. */
const grille = (xs: number[], ys: number[]): [number, number][] =>
  xs.flatMap((x) => ys.map((y): [number, number] => [x, y])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
const AUTOUR = grille([-24, -16, -8, 0, 8, 16, 24], [-24, -16, -8, 0, 8, 16, 24]);
/** Valeur convenue : les places se calculent d'après le contour du pays. */
const LISIERE: [number, number][] = [];
const AU_LARGE = grille([-48, -40, -32, -24, -12, 0, 12, 24, 32, 40, 48], [-16, -8, 0, 8, 16]);

const seCroisent = (a: Boite, b: Boite): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

function enBandes(anneaux: Position[][]): Anneaux {
  const xs = anneaux[0].map((p) => p[0]);
  const ys = anneaux[0].map((p) => p[1]);
  const boite: Boite = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const nombre = Math.min(300, Math.ceil(xs.length / 6));
  const pas = (boite[3] - boite[1]) / nombre || 1;
  const bandes: number[][] = Array.from({ length: nombre + 1 }, () => []);
  for (const a of anneaux)
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const [xi, yi] = a[i];
      const [xj, yj] = a[j];
      const fin = Math.min(nombre, Math.floor((Math.max(yi, yj) - boite[1]) / pas));
      for (let b = Math.max(0, Math.floor((Math.min(yi, yj) - boite[1]) / pas)); b <= fin; b++)
        bandes[b].push(xi, yi, xj, yj);
    }
  return { boite, pas, bandes };
}

function dansAnneaux({ boite, pas, bandes }: Anneaux, x: number, y: number): boolean {
  if (x < boite[0] || x > boite[2] || y < boite[1] || y > boite[3]) return false;
  const bande = bandes[Math.min(bandes.length - 1, Math.floor((y - boite[1]) / pas))];
  let dedans = false;
  for (let i = 0; i < bande.length; i += 4) {
    const yi = bande[i + 1];
    const yj = bande[i + 3];
    if (yi > y !== yj > y && x < ((bande[i + 2] - bande[i]) * (y - yi)) / (yj - yi) + bande[i]) dedans = !dedans;
  }
  return dedans;
}

let toile: CanvasRenderingContext2D | null | undefined;
function largeurTexte(texte: string, corps: number, gras: boolean): number {
  toile ??= document.createElement('canvas').getContext('2d');
  if (!toile) return texte.length * corps * 0.56;
  toile.font = `${gras ? 700 : 400} ${corps}px ${POLICE_TEXTE}`;
  return toile.measureText(texte).width;
}

/** L'Europe projetée dans un cadre : la même pour toutes les cartes de cette taille. */
interface Fond {
  chemin(trait: Parameters<ReturnType<typeof geoPath>>[0]): string | null;
  projeter(lon: number, lat: number): [number, number];
  graticule: string;
  limites: string;
  contexte: Map<string, string>;
  formes: Map<string, Formes>;
  /** Du plus grand pays au plus petit. */
  ordre: string[];
}
const fonds = new Map<string, Fond>();

/** Projeter douze mille points prend du temps : les derniers cadres servis restent en mémoire. */
function fondPour({ largeur, hauteur, echelle }: Options): Fond {
  const cle = `${largeur}|${hauteur}|${echelle}`;
  const connu = fonds.get(cle);
  if (connu) return connu;
  const marge = 10 * echelle;
  const projection: GeoProjection = geoAzimuthalEqualArea()
    .rotate([-13, -52])
    .fitExtent(
      [
        [marge, marge],
        [largeur - marge, hauteur - marge],
      ],
      CADRE,
    );
  const chemin = geoPath(projection).digits(1);
  const contexte = new Map<string, string>();
  const formes = new Map<string, Formes>();
  for (const t of territoires) {
    const { iso, role } = t.properties;
    const trace = chemin(t) ?? '';
    if (role === 'contexte') {
      contexte.set(iso, trace);
      continue;
    }
    const g = t.geometry;
    const polygones = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((poly) =>
      enBandes(poly.map((a) => a.map((p) => projection(p as [number, number]) as Position))),
    );
    const p = pays.get(iso)!;
    formes.set(iso, { trace, aire: chemin.area(t), polygones, ancre: projection([Number(p.lon_etiquette), Number(p.lat_etiquette)])! });
  }
  const fond: Fond = {
    chemin,
    projeter: (lon, lat) => projection([lon, lat])!,
    graticule: chemin(geoGraticule10()) ?? '',
    limites: chemin(traits) ?? '',
    contexte,
    formes,
    ordre: [...formes].sort((a, b) => b[1].aire - a[1].aire).map(([iso]) => iso),
  };
  if (fonds.size >= 4) fonds.delete(fonds.keys().next().value!);
  fonds.set(cle, fond);
  return fond;
}

/** La courbure des flèches, calculée une fois pour chaque taille de carte. */
const courbures = new Map<string, number[]>();

let compteur = 0;

export class Rendu {
  readonly svg: SVGSVGElement;
  private readonly id = `carte${++compteur}`;
  private readonly monde = s('g', { class: 'monde' });
  private readonly motifsMonde = jeuDeMotifs(`${this.id}-monde`);
  private readonly motifsFixes = jeuDeMotifs(`${this.id}-fixe`);
  private readonly fondMer = s('rect', { class: 'mer', width: '100%', height: '100%', fill: MER });
  private readonly graticule = s('path', { fill: 'none', stroke: BLANC, 'stroke-opacity': 0.75 });
  private readonly contexte = s('g', { class: 'contexte' });
  private readonly calquePays = s('g', { class: 'calque-pays' });
  private readonly limites = s('path', { fill: 'none', stroke: ENCRE, 'stroke-opacity': 0.62, 'stroke-linejoin': 'round' });
  private readonly lisere = s('path', { fill: 'none', stroke: ENCRE, 'stroke-linejoin': 'round', 'pointer-events': 'none' });
  private readonly contours = s('g', { class: 'contours', 'pointer-events': 'none' });
  private readonly calqueCercles = s('g', { class: 'cercles' });
  private readonly calqueFlux = s('g', { class: 'les-flux' });
  private readonly calquePoints = s('g', { class: 'points' });
  private readonly calquePastilles = s('g', { class: 'pastilles' });
  private readonly calqueEtiquettes = s('g', { class: 'etiquettes', 'pointer-events': 'none' });

  readonly groupes = new Map<string, SVGGElement>();
  private formes: ReadonlyMap<string, Formes> = new Map();
  /** Le pays où se trouve le focus du clavier. */
  private auFocus: string | null = null;
  private readonly survolables = new Map<string, { casse: SVGPathElement; trait: SVGPathElement }>();
  private ordre: string[] = [];
  /** Les cercles proportionnels affichés, au repère de l'écran. */
  private readonly cercles = new Map<string, { cx: number; cy: number; r: number }>();
  /** La grille de pictogrammes de chaque pays : centre, demi-largeur, demi-hauteur. */
  private readonly blocs = new Map<string, { cx: number; cy: number; l: number; h: number }>();
  /** L'écartement des points ne dépend que du zoom : se déplacer ne le recalcule pas. */
  private ecarts: { cle: string; places: [number, number][] } = { cle: '', places: [] };
  private chemin: Fond['chemin'] = () => null;
  private options!: Options;
  private habillage: Habillage | null = null;
  private projeter: (lon: number, lat: number) => [number, number] = () => [0, 0];
  transformation: Transformation = { k: 1, x: 0, y: 0 };

  constructor(svg: SVGSVGElement = s('svg')) {
    this.svg = svg;
    for (const t of territoires.filter((t) => t.properties.role === 'contexte'))
      this.contexte.append(s('path', { 'data-iso': t.properties.iso, fill: CONTEXTE }));
    for (const { iso } of listePays) {
      const groupe = s(
        'g',
        { class: 'pays', 'data-iso': iso },
        s('path', { class: 'terre', fill: BLANC }),
        s('g', { class: 'teinte' }, s('path', { class: 'aplat', fill: BLANC }), s('path', { class: 'trame', fill: 'none' })),
      );
      this.groupes.set(iso, groupe);
      this.calquePays.append(groupe);
    }
    // Trois contours au plus : le survol, le focus du clavier, la sélection.
    for (const role of ['survol', 'focus', 'selection']) {
      const casse = s('path', { class: `casse casse-${role}`, fill: 'none', stroke: BLANC, 'stroke-linejoin': 'round' });
      const trait = s('path', { class: `contour contour-${role}`, fill: 'none', stroke: ENCRE, 'stroke-linejoin': 'round' });
      this.survolables.set(role, { casse, trait });
      this.contours.append(casse, trait);
    }
    this.monde.append(this.graticule, this.contexte, this.calquePays, this.limites, this.lisere, this.contours);
    svg.append(
      s('defs', {}, ...this.motifsMonde, ...this.motifsFixes),
      this.fondMer,
      this.monde,
      this.calqueCercles,
      this.calquePastilles,
      this.calqueFlux,
      this.calquePoints,
      this.calqueEtiquettes,
    );
  }

  dimensionner(options: Options): void {
    this.options = options;
    const { largeur, hauteur, echelle } = options;
    const fond = fondPour(options);
    this.svg.setAttribute('viewBox', `0 0 ${largeur} ${hauteur}`);
    this.chemin = fond.chemin;
    this.projeter = fond.projeter;
    this.formes = fond.formes;
    this.ordre = fond.ordre;
    this.graticule.setAttribute('d', fond.graticule);
    this.graticule.setAttribute('stroke-width', String(echelle));
    this.limites.setAttribute('d', fond.limites);
    this.limites.setAttribute('stroke-width', String(0.8 * echelle));
    for (const c of this.contexte.children) c.setAttribute('d', fond.contexte.get((c as SVGPathElement).dataset.iso!)!);
    for (const [iso, { trace }] of fond.formes)
      for (const c of this.groupes.get(iso)!.querySelectorAll('path')) c.setAttribute('d', trace);
    mettreAEchelle(this.motifsFixes, echelle);
    // Le fond a changé d'échelle : un contour déjà tracé garderait l'ancienne. La sélection, elle, se redessine avec l'habillage.
    this.entourer('survol', null);
    this.entourer('focus', this.auFocus);
    this.appliquerTransformation(this.transformation);
  }

  /** Le cadrage qui montre un pays avec ses voisins. Ce qui sort du cadre, comme l'est de la Russie, ne compte pas. */
  cadrerSur(iso: string): Transformation {
    const { largeur, hauteur } = this.options;
    const boites = this.formes
      .get(iso)!
      .polygones.map(({ boite: [x0, y0, x1, y1] }): Boite => [Math.max(0, x0), Math.max(0, y0), Math.min(largeur, x1), Math.min(hauteur, y1)])
      .filter(([x0, y0, x1, y1]) => x1 > x0 && y1 > y0);
    const [x0, y0] = [0, 1].map((i) => Math.min(...boites.map((b) => b[i])));
    const [x1, y1] = [2, 3].map((i) => Math.max(...boites.map((b) => b[i])));
    const k = Math.min(5, Math.max(1, 0.55 * Math.min(largeur / (x1 - x0), hauteur / (y1 - y0))));
    const borner = (centre: number, taille: number): number => Math.min(0, Math.max(taille - taille * k, taille / 2 - centre * k));
    return { k, x: borner((x0 + x1) / 2, largeur), y: borner((y0 + y1) / 2, hauteur) };
  }

  habiller(habillage: Habillage): void {
    this.habillage = habillage;
    this.ecarts.cle = '';
    for (const [iso, groupe] of this.groupes) {
      const classe = habillage.classe(iso);
      const [aplat, motif] = groupe.querySelectorAll<SVGPathElement>('.teinte path');
      const attenue = habillage.attenue(iso);
      aplat.style.fill = attenue && !habillage.teinte ? CONTEXTE : classe.couleur;
      const remplissage = trame(classe, `${this.id}-monde`);
      if (remplissage) motif.style.fill = remplissage;
      motif.style.opacity = remplissage ? '1' : '0';
      groupe.querySelector<SVGGElement>('.teinte')!.style.opacity = attenue && habillage.teinte ? '0.16' : '1';
    }
    this.entourer('selection', habillage.selection);
    this.lisere.setAttribute('d', habillage.lisere ? (this.chemin(contourDe(habillage.lisere)) ?? '') : '');
    this.lisere.setAttribute('stroke-width', String(2.6 * this.options.echelle));
    this.poserTextes();
  }

  /** Contour d'un pays pour le survol, le focus ou la sélection. */
  entourer(role: 'survol' | 'focus' | 'selection', iso: string | null): void {
    if (role === 'focus') this.auFocus = iso;
    const { casse, trait } = this.survolables.get(role)!;
    const d = iso ? this.formes.get(iso)!.trace : '';
    const e = this.options.echelle;
    const [largeurCasse, largeurTrait] = { survol: [0, 2], focus: [8, 4], selection: [6, 3] }[role];
    casse.setAttribute('d', largeurCasse ? d : '');
    casse.setAttribute('stroke-width', String(largeurCasse * e));
    trait.setAttribute('d', d);
    trait.setAttribute('stroke-width', String(largeurTrait * e));
    for (const p of this.svg.querySelectorAll<SVGGElement>('.pastille, .cercle'))
      p.classList.toggle(`pastille-${role}`, p.dataset.iso === iso);
  }

  appliquerTransformation(t: Transformation): void {
    this.transformation = t;
    this.monde.setAttribute('transform', `translate(${t.x} ${t.y}) scale(${t.k})`);
    mettreAEchelle(this.motifsMonde, this.options.echelle / t.k);
    this.poserTextes();
  }

  /** Position d'un pays à l'écran, dans le repère du SVG. */
  position(iso: string): [number, number] {
    const { k, x, y } = this.transformation;
    const [ax, ay] = this.formes.get(iso)!.ancre;
    return [ax * k + x, ay * k + y];
  }

  /** Le pays sous un point du fond, et d'abord celui qu'on attend. */
  private paysEn(x: number, y: number, attendu: string): string | null {
    if (this.formes.get(attendu)!.polygones.some((p) => dansAnneaux(p, x, y))) return attendu;
    for (const [iso, { polygones }] of this.formes) if (polygones.some((p) => dansAnneaux(p, x, y))) return iso;
    return null;
  }

  private poserTextes(): void {
    if (!this.habillage || !this.options) return;
    const posees: Boite[] = [];
    this.poserCercles(posees);
    this.poserPastilles(posees);
    const villes = this.poserFlux(posees);
    const points = this.habillage.grille ? this.rangerPoints(posees) : this.poserPoints(posees);
    if (this.options.muette) return;
    const pays: SVGElement[] = [];
    const reperes: SVGElement[] = [];
    // Quand la carte parle de villes, leurs noms passent avant ceux des pays.
    const villesDabord = villes.length > 0 || !!this.habillage.points?.some((p) => p.part !== null);
    const noms = [...villes, ...points];
    if (villesDabord) this.nommerPoints(noms, posees, reperes);
    this.poserEtiquettes(posees, pays);
    if (!villesDabord) this.nommerPoints(noms, posees, reperes);
    this.calqueEtiquettes.replaceChildren(...pays, ...reperes);
  }

  private poserCercles(posees: Boite[]): void {
    const { largeur, hauteur, echelle: e } = this.options;
    const h = this.habillage!;
    const maximum = rayonMaximal(largeur, hauteur);
    const elements: SVGGElement[] = [];
    this.cercles.clear();
    const mesures = listePays.map(({ iso }) => ({ iso, part: h.part?.(iso) ?? null })).filter((c) => c.part !== null);
    for (const { iso, part } of mesures.sort((a, b) => b.part! - a.part!)) {
      const r = maximum * Math.sqrt(part!);
      const [x, y] = this.position(iso);
      // Au bord du cadre (Chypre), le cercle se décale juste assez pour rester entier. Même décalage à tous les zooms.
      const [ax, ay] = this.formes.get(iso)!.ancre;
      const bord = r + 5 * e;
      const cx = x + Math.min(Math.max(ax, bord), largeur - bord) - ax;
      const cy = y + Math.min(Math.max(ay, bord), hauteur - bord) - ay;
      const minuscule = r < 4 * e;
      elements.push(
        s(
          'g',
          { class: 'cercle', 'data-iso': iso, 'aria-hidden': 'true', opacity: h.attenue(iso) ? 0.16 : 1 },
          // Le filet blanc déborde toujours du contour : sans lui, le cercle d'un pays foncé et sélectionné se perdrait.
          !minuscule && s('circle', { class: 'filet', cx, cy, r: r + (h.selection === iso ? 3.4 : 1.6) * e, fill: BLANC }),
          s('circle', {
            class: minuscule ? null : 'bord',
            cx,
            cy,
            r,
            fill: minuscule ? ENCRE : h.classe(iso).couleur,
            ...(minuscule ? {} : { stroke: ENCRE, 'stroke-width': (h.selection === iso ? 4 : 1.8) * e }),
          }),
        ),
      );
      this.cercles.set(iso, { cx, cy, r });
      posees.push([cx - r, cy - r, cx + r, cy + r]);
    }
    this.calqueCercles.replaceChildren(...elements);
  }

  /** Régions, pôles, entreprises, dates. Ils s'écartent les uns des autres, et un trait fin les relie à leur vraie place. */
  private poserPoints(posees: Boite[]): Nomme[] {
    const { largeur, hauteur, petitEcran, echelle: e } = this.options;
    const h = this.habillage!;
    const { k, x, y } = this.transformation;
    const maximum = rayonMaximal(largeur, hauteur) * 0.8;
    const visibles = (h.points ?? []).filter((p) => !p.trajet);
    const nombreux = visibles.length > 30;
    const fixe = (petitEcran ? (nombreux ? 4.8 : 7) : nombreux ? 7.4 : 8) * e;
    const points = visibles.map((point) => {
      const [px, py] = this.projeter(point.lon, point.lat);
      const r = point.part === null ? fixe : maximum * Math.sqrt(point.part);
      return { point, px: px * k + x, py: py * k + y, r, large: point.part === null ? encombrement(point.marqueur, r) : r };
    });
    // Plusieurs points dans une ville : elle garde sa place au milieu, et les points se rangent autour.
    const lieux = new Map<string, { x: number; y: number; n: number }>();
    for (const { point, px, py } of points) {
      const cle = `${point.lon},${point.lat}`;
      const lieu = lieux.get(cle) ?? { x: px, y: py, n: 0 };
      lieu.n++;
      lieux.set(cle, lieu);
    }
    const villes = [...lieux.values()].filter((v) => v.n > 1).map((v) => ({ x: v.x, y: v.y, r: 2 * e, fixe: true }));
    // Une pastille blanche n'est qu'un bout de pays : un point peut s'y poser.
    const pastilles = !h.teinte
      ? []
      : [...this.calquePastilles.querySelectorAll('.bord')].map((c) => ({
          x: Number(c.getAttribute('cx')),
          y: Number(c.getAttribute('cy')),
          r: this.options.rayon,
          fixe: true,
        }));
    const cle = String(k);
    if (this.ecarts.cle !== cle) {
      const places = ecarter([...points.map(({ px, py, large }) => ({ x: px, y: py, r: large })), ...pastilles, ...villes], (nombreux ? 1 : 1.5) * e);
      this.ecarts = { cle, places: points.map(({ px, py }, i) => [places[i][0] - px, places[i][1] - py]) };
    }
    const traits: SVGElement[] = [];
    const elements: SVGGElement[] = [];
    const groupes = new Map<string, Nomme[]>();
    points.forEach(({ point, px, py, r, large }, i) => {
      if (h.pointCache?.(point)) return;
      const [cx, cy] = [px + this.ecarts.places[i][0], py + this.ecarts.places[i][1]];
      const attenue = h.pointAttenue?.(point);
      const opacity = attenue ? (h.pointPale ?? 0.16) : 1;
      const choisi = h.pointChoisi === point.id;
      if (Math.hypot(cx - px, cy - py) > 3 * e)
        traits.push(
          s('path', { d: `M${px} ${py}L${cx} ${cy}`, stroke: ENCRE, 'stroke-width': 1.2 * e, opacity }),
          s('circle', { cx: px, cy: py, r: 2.2 * e, fill: ENCRE, opacity }),
        );
      elements.push(
        s(
          'g',
          { class: 'point', 'data-iso': point.iso, 'data-repere': point.id, 'aria-hidden': 'true', opacity },
          // La zone sensible déborde du point : 24 px au moins, sauf dans une foule.
          s('circle', { cx, cy, r: nombreux ? Math.max(large, 9 * e) : Math.max(r, 12 * e), fill: 'transparent' }),
          ...(point.part === null
            ? marqueur(point.marqueur, cx, cy, r, e, `${this.id}-fixe`, choisi)
            : [
                s('circle', { cx, cy, r: r + 1.4 * e, fill: BLANC }),
                s('circle', { cx, cy, r, fill: ENCRE, 'fill-opacity': 0.84 }),
                s('circle', { class: 'bord', cx, cy, r, fill: 'none', stroke: ENCRE, 'stroke-width': (choisi ? 4 : 1.6) * e }),
              ]),
        ),
      );
      posees.push([cx - large, cy - large, cx + large, cy + large]);
      if (attenue || !point.etiquette || h.nommes === false) return;
      const chiffre = point.part === null ? point.valeur : /^[\d\u202f]+/.exec(point.valeur)![0];
      const ici = `${point.etiquette}|${point.lon},${point.lat}`;
      groupes.set(ici, [...(groupes.get(ici) ?? []), { nom: point.etiquette, chiffre: nombreux ? null : chiffre, cx, cy, r: nombreux ? large : r }]);
    });
    this.calquePoints.replaceChildren(...traits, ...elements);
    // Dix dates à Paris ne font qu'un nom, contre le groupe entier.
    return [...groupes.values()].map((g) => {
      if (g.length === 1) return g[0];
      const [cx, cy] = [g.reduce((t, p) => t + p.cx, 0) / g.length, g.reduce((t, p) => t + p.cy, 0) / g.length];
      return { ...g[0], cx, cy, r: Math.max(...g.map((p) => Math.hypot(p.cx - cx, p.cy - cy) + p.r)) };
    });
  }

  /** Les cas d'un pays, rangés en petite grille sur son point d'étiquette. */
  private rangerPoints(posees: Boite[]): Nomme[] {
    const { petitEcran, echelle: e } = this.options;
    const h = this.habillage!;
    const r = (petitEcran ? 5 : 8) * e;
    const pas = r * (petitEcran ? 2.7 : 2.9);
    const elements: SVGGElement[] = [];
    this.blocs.clear();
    for (const iso of new Set(h.points?.map((p) => p.iso))) {
      const points = h.points!.filter((p) => p.iso === iso);
      const colonnes = Math.ceil(Math.sqrt(points.length));
      const rangs = Math.ceil(points.length / colonnes);
      const [cx, cy] = this.position(iso);
      // Un drapeau dépasse en haut de sa forme : les rangs s'écartent pour lui faire de la place.
      const aDrapeau = (p: Repere): boolean => p.marqueur.marque === 'drapeau';
      const ecart = pas * (points.some(aDrapeau) ? 1.28 : 1);
      points.forEach((point, i) => {
        const rang = Math.floor(i / colonnes);
        const dansLeRang = Math.min(colonnes, points.length - rang * colonnes);
        const [px, py] = [cx + ((i % colonnes) - (dansLeRang - 1) / 2) * pas, cy + (rang - (rangs - 1) / 2) * ecart];
        elements.push(
          s(
            'g',
            { class: 'point', 'data-iso': iso, 'data-repere': point.id, 'aria-hidden': 'true', opacity: h.pointAttenue?.(point) ? 0.16 : 1 },
            s('rect', { x: px - pas / 2, y: py - pas / 2, width: pas, height: pas, fill: 'transparent' }),
            ...marqueur(point.marqueur, px, py, r, e, `${this.id}-fixe`, h.pointChoisi === point.id),
          ),
        );
      });
      const bloc = { cx, cy, l: ((colonnes - 1) * pas) / 2 + r * 1.3, h: ((rangs - 1) * ecart) / 2 + r * (points.slice(0, colonnes).some(aDrapeau) ? 2.4 : 1.3) };
      this.blocs.set(iso, bloc);
      posees.push([cx - bloc.l, cy - bloc.h, cx + bloc.l, cy + bloc.h]);
    }
    this.calquePoints.replaceChildren(...elements);
    return [];
  }

  /** Une flèche courbe par déplacement. Rend les villes à nommer. */
  private poserFlux(posees: Boite[]): Nomme[] {
    const { largeur, hauteur, petitEcran, echelle: e } = this.options;
    const h = this.habillage!;
    const { k, x, y } = this.transformation;
    const flux = (h.points ?? []).filter((p) => p.trajet);
    const ecran = (lieu: { lon: number; lat: number }): [number, number] => {
      const [px, py] = this.projeter(lieu.lon, lieu.lat);
      return [px * k + x, py * k + y];
    };
    const elements: SVGGElement[] = [];
    const villes = new Map<string, Nomme & { attenue: boolean }>();
    const taille = (petitEcran ? 7.5 : 10) * e;
    /** Une flèche hors cadre vise la vraie ville et s'arrête au bord. */
    const auBord = ([x0, y0]: [number, number], [x1, y1]: [number, number]): [number, number] => {
      const bord = 12 * e;
      const limites = [(largeur - bord - x0) / (x1 - x0), (bord - x0) / (x1 - x0), (hauteur - bord - y0) / (y1 - y0), (bord - y0) / (y1 - y0)];
      const part = Math.min(1, ...limites.filter((f) => f > 0));
      return [x0 + (x1 - x0) * part, y0 + (y1 - y0) * part];
    };
    const cle = `${largeur}|${hauteur}|${e}`;
    if (flux.length && !courbures.has(cle)) {
      const arcs = flux.map(({ trajet }) => {
        const [depart, arrivee] = [trajet!.depart, trajet!.arrivee].map((l) => this.projeter(l.lon, l.lat));
        return { depart, arrivee: trajet!.horsCadre ? auBord(depart, arrivee) : arrivee, sort: trajet!.horsCadre };
      });
      // Calculé à l'échelle de l'écran : l'image exportée a donc les mêmes courbes.
      const reduire = ([a, b]: [number, number]): [number, number] => [a / e, b / e];
      courbures.set(
        cle,
        courber(arcs.map((a) => ({ ...a, depart: reduire(a.depart), arrivee: reduire(a.arrivee) })), largeur / e, hauteur / e),
      );
    }
    flux.forEach((point, i) => {
      const { depart, arrivee, horsCadre, pointille, imprecis } = point.trajet!;
      const [x0, y0] = ecran(depart);
      const [x1, y1] = horsCadre ? auBord([x0, y0], ecran(arrivee)) : ecran(arrivee);
      const attenue = !!h.pointAttenue?.(point);
      const d = Math.hypot(x1 - x0, y1 - y0) || 1;
      const [mx, my] = controle([x0, y0], [x1, y1], courbures.get(cle)![i]);
      const angle = Math.atan2(y1 - my, x1 - mx);
      const recul = horsCadre ? 0 : 5 * e;
      const [tx, ty] = [x1 - Math.cos(angle) * recul, y1 - Math.sin(angle) * recul];
      const [fx, fy] = [tx - Math.cos(angle) * taille * 0.9, ty - Math.sin(angle) * taille * 0.9];
      const depuis = Math.min(1, (5 * e) / d);
      const trace = `M${(x0 + (mx - x0) * depuis).toFixed(1)} ${(y0 + (my - y0) * depuis).toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${fx.toFixed(1)} ${fy.toFixed(1)}`;
      const choisi = h.pointChoisi === point.id;
      elements.push(
        s(
          'g',
          {
            class: `flux${choisi ? ' choisi' : ''}`,
            'data-iso': point.iso,
            'data-repere': point.id,
            'data-groupe': point.choix!,
            'aria-hidden': 'true',
            opacity: attenue ? 0.12 : 1,
          },
          ...fleche(trace, pointe(tx, ty, angle, taille), point.marqueur.classe!.couleur, { pointille, evidee: imprecis }, petitEcran ? e * 0.8 : e),
          s('path', { class: 'prise', d: trace, fill: 'none', stroke: 'transparent', 'stroke-width': 12 * e }),
        ),
      );
      posees.push([tx - 5 * e, ty - 5 * e, tx + 5 * e, ty + 5 * e]);
      for (const [lieu, cx, cy, sort] of [[depart, x0, y0, false], [arrivee, x1, y1, horsCadre]] as const) {
        // Chaque sortie porte le nom de sa destination, même si deux flèches vont au même endroit.
        const ici = sort ? point.id : lieu.nom;
        const deja = villes.get(ici);
        villes.set(ici, { nom: lieu.nom, chiffre: null, cx, cy, r: (sort ? 5 : 3.2) * e, auBord: sort, attenue: attenue && (deja?.attenue ?? true) });
      }
    });
    // Les flèches estompées dessous, les autres dessus.
    elements.sort((a, b) => Number(a.getAttribute('opacity')) - Number(b.getAttribute('opacity')));
    const points = [...villes.values()].filter((v) => !v.auBord);
    this.calqueFlux.replaceChildren(
      ...elements,
      ...points.map(({ cx, cy, r, attenue }) =>
        s('circle', { class: 'ville', cx, cy, r, fill: ENCRE, stroke: BLANC, 'stroke-width': 1.4 * e, opacity: attenue ? 0.16 : 1 }),
      ),
    );
    for (const { cx, cy, r } of points) posees.push([cx - r, cy - r, cx + r, cy + r]);
    return [...villes.values()].filter((v) => !v.attenue);
  }

  /** Au survol d'une flèche, toutes celles de la même entreprise ressortent. */
  mettreEnValeur(groupe: string | null): void {
    this.calqueFlux.classList.toggle('survole', !!groupe);
    for (const g of this.calqueFlux.querySelectorAll<SVGGElement>('.flux')) g.classList.toggle('vif', g.dataset.groupe === groupe);
  }

  /** Le nom se colle à son point, à droite si possible. Il peut passer sur un voisin, jamais sur un autre texte. */
  private nommerPoints(noms: Nomme[], posees: Boite[], elements: SVGElement[]): void {
    const { largeur, hauteur, corps: grand, echelle: e } = this.options;
    const corps = grand - 2 * e;
    const classe = { couleur: BLANC, motif: '' } as ClasseLegende;
    const sansPlace: Nomme[] = [];
    for (const repere of noms) {
      const { nom, chiffre, cx, cy, r, auBord } = repere;
      if (cx < 0 || cy < 0 || cx > largeur || cy > hauteur) continue;
      let place: Place | null = null;
      for (const lignes of chiffre ? [[nom, chiffre], [nom]] : [[nom]]) {
        const l = Math.max(...lignes.map((texte) => largeurTexte(texte, corps, false)));
        const ht = lignes.length * corps * INTERLIGNE;
        const d = r + 4 * e;
        const serre = Math.min(Math.max(cx, l / 2 + 8 * e), largeur - l / 2 - 8 * e);
        for (const [x, y] of auBord ? [[serre, cy - d - ht / 2], [serre, cy + d + ht / 2]] : [
          [cx + d + l / 2, cy],
          [cx - d - l / 2, cy],
          [cx, cy + d + ht / 2],
          [cx, cy - d - ht / 2],
          ...[1, -1].flatMap((sx) => [1, -1].map((sy) => [cx + sx * (r * 0.72 + l / 2 + 2 * e), cy + sy * (r * 0.72 + ht / 2)])),
        ]) {
          const boite: Boite = [x - l / 2 - 2 * e, y - ht / 2 - e, x + l / 2 + 2 * e, y + ht / 2 + e];
          if (boite[0] < 3 || boite[1] < 3 || boite[2] > largeur - 3 || boite[3] > hauteur - 3) continue;
          if (posees.some((b) => seCroisent(b, boite))) continue;
          place = { cx: x, cy: y, corps, lignes, chiffre: lignes.length > 1, boite, part: 0 };
          break;
        }
        if (place) break;
      }
      if (!place) {
        sansPlace.push(repere);
        continue;
      }
      posees.push(place.boite);
      elements.push(this.ecrireEtiquette(classe, place));
    }
    // Au-delà de trente noms, les traits de rappel feraient une toile d'araignée : le zoom dégage la place.
    if (noms.length > 30) return;
    for (const { nom, cx, cy, r } of sansPlace) {
      const loin = this.auLoin(nom, corps, false, cx, cy, r, posees);
      if (!loin) continue;
      const { place, trait } = loin;
      posees.push(place.boite);
      elements.push(...this.relier(trait), this.ecrireEtiquette(classe, place));
    }
  }

  private relier(d: string): SVGElement[] {
    const e = this.options.echelle;
    return [
      s('path', { d, stroke: BLANC, 'stroke-width': 3.5 * e }),
      s('path', { d, stroke: ENCRE, 'stroke-width': 1.2 * e }),
    ];
  }

  /** Quand tout est pris autour d'un point, son nom va un peu plus loin, en mer de préférence, au bout d'un trait. */
  private auLoin(
    nom: string,
    corps: number,
    gras: boolean,
    cx: number,
    cy: number,
    r: number,
    posees: Boite[],
  ): { place: Place; trait: string } | null {
    const { largeur, hauteur, echelle: e } = this.options;
    const { k, x, y } = this.transformation;
    const l = largeurTexte(nom, corps, gras);
    const ht = corps * INTERLIGNE;
    let choix: { place: Place; trait: string; cout: number } | null = null;
    // Sur un téléphone, un long trait embrouille plus qu'il n'aide : le zoom ou un doigt donneront le nom.
    for (const recul of this.options.petitEcran ? [16, 26, 36] : [16, 26, 38, 52, 68])
      for (let a = 0; a < 24; a++) {
        const [ux, uy] = [Math.cos((a * Math.PI) / 12), Math.sin((a * Math.PI) / 12)];
        const [dx, dy] = [cx + ux * r, cy + uy * r];
        const [fx, fy] = [cx + ux * (r + recul * e), cy + uy * (r + recul * e)];
        // Le trait touche le bord du nom, du côté du point.
        const [tx, ty] = [fx + (ux * l) / 2 + Math.sign(ux) * 2 * e, fy + (uy * ht) / 2];
        const boite: Boite = [tx - l / 2 - 2 * e, ty - ht / 2 - e, tx + l / 2 + 2 * e, ty + ht / 2 + e];
        if (boite[0] < 3 || boite[1] < 3 || boite[2] > largeur - 3 || boite[3] > hauteur - 3) continue;
        if (posees.some((b) => seCroisent(b, boite))) continue;
        const passe = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].every((f) => {
          const [px, py] = [dx + (fx - dx) * f, dy + (fy - dy) * f];
          return !posees.some((b) => b[0] < px && px < b[2] && b[1] < py && py < b[3] && !(b[0] < cx && cx < b[2] && b[1] < cy && cy < b[3]));
        });
        if (!passe) continue;
        const aTerre = [-0.5, 0, 0.5].filter((f) => this.paysEn((tx + f * l - x) / k, (ty - y) / k, 'FR')).length;
        const cout = recul + aTerre * 9;
        if (!choix || cout < choix.cout)
          choix = {
            place: { cx: tx, cy: ty, corps, lignes: [nom], chiffre: false, boite, part: 0 },
            trait: `M${dx} ${dy}L${fx} ${fy}`,
            cout,
          };
      }
    return choix;
  }

  private poserPastilles(posees: Boite[]): void {
    const { largeur, hauteur, rayon, petitEcran, echelle } = this.options;
    const h = this.habillage!;
    const { k } = this.transformation;
    const elements: SVGGElement[] = [];
    // Sur une carte blanche, un bord d'encre se lirait comme un point vide : la pastille n'est qu'un bout de terre agrandi.
    // Sur une vignette, où rien ne se clique, seul le pays choisi garde la sienne.
    const pastilles = Object.entries(PASTILLES).filter(([iso]) => h.teinte || !this.options.muette || iso === h.selection);
    for (const [iso, decalages] of pastilles) {
      if (Math.sqrt(this.formes.get(iso)!.aire) * k >= TAILLE_PASTILLE * echelle) continue;
      // Un grand cercle proportionnel se clique aussi bien qu'une pastille.
      if ((this.cercles.get(iso)?.r ?? 0) >= rayon) continue;
      const [px, py] = this.position(iso);
      const [dx, dy] = decalages[petitEcran ? 1 : 0];
      // Carte basse : Malte rentre dans le cadre. Même décalage à tous les zooms, comme pour les cercles.
      const [ax, ay] = this.formes.get(iso)!.ancre;
      const bord = rayon + 4 * echelle;
      const dans = (v: number, max: number): number => Math.min(Math.max(v, bord), max - bord);
      const cx = px - ax + dans(ax + dx * echelle, largeur);
      const cy = py - ay + dans(ay + dy * echelle, hauteur);
      const distance = Math.hypot(cx - px, cy - py);
      const classe = h.classe(iso);
      const motif = trame(classe, `${this.id}-fixe`);
      const choisi = h.selection === iso;
      const g = s(
        'g',
        {
          class: `pastille${choisi ? ' pastille-selection' : ''}`,
          'data-iso': iso,
          'aria-hidden': 'true',
          opacity: h.attenue(iso) && h.teinte ? 0.4 : 1,
        },
        distance > rayon && s('path', { d: `M${px} ${py}L${cx} ${cy}`, stroke: ENCRE, 'stroke-width': 1.5 * echelle }),
        distance > rayon && s('circle', { cx: px, cy: py, r: 2.5 * echelle, fill: ENCRE }),
        s('circle', { cx, cy, r: rayon, fill: BLANC }),
        s(
          'g',
          { opacity: h.attenue(iso) && h.teinte ? 0.16 : 1 },
          s('circle', { cx, cy, r: rayon, fill: h.teinte ? classe.couleur : h.attenue(iso) ? CONTEXTE : BLANC }),
          motif && s('circle', { cx, cy, r: rayon, fill: motif }),
        ),
        s('circle', {
          class: 'bord',
          cx,
          cy,
          r: rayon,
          fill: 'none',
          stroke: ENCRE,
          'stroke-width': (choisi ? 4 : h.lisere?.has(iso) ? 3 : h.teinte ? 1.5 : 1) * echelle,
          ...(h.teinte || choisi ? {} : { 'stroke-opacity': 0.5 }),
        }),
      );
      posees.push([cx - rayon, cy - rayon, cx + rayon, cy + rayon]);
      elements.push(g);
    }
    this.calquePastilles.replaceChildren(...elements);
  }

  private poserEtiquettes(posees: Boite[], elements: SVGElement[]): void {
    const { largeur, hauteur, corps, echelle: e } = this.options;
    const h = this.habillage!;
    const ordre = h.selection ? [h.selection, ...this.ordre.filter((i) => i !== h.selection)] : this.ordre;
    const effectifs = new Map<string, number>();
    for (const { iso } of listePays) effectifs.set(h.classe(iso).id, (effectifs.get(h.classe(iso).id) ?? 0) + 1);
    const seuls: string[] = [];
    for (const iso of ordre) {
      if (h.attenue(iso)) continue;
      const [x, y] = this.position(iso);
      if (x < -50 || y < -50 || x > largeur + 50 || y > hauteur + 50) continue;
      const place = this.placer(iso, posees);
      if (!place) {
        if (effectifs.get(h.classe(iso).id) === 1) seuls.push(iso);
        continue;
      }
      elements.push(this.ecrireEtiquette(h.classe(iso), place));
      posees.push(place.boite);
    }
    // Un pays seul dans sa couleur se cherche sur la carte : il a toujours son nom, au besoin au bout d'un trait.
    for (const iso of seuls) {
      const pastille = this.calquePastilles.querySelector(`[data-iso="${iso}"] .bord`);
      const [cx, cy] = pastille ? ['cx', 'cy'].map((a) => Number(pastille.getAttribute(a))) : this.position(iso);
      const loin = this.auLoin(pays.get(iso)!.nom, corps - 2 * e, true, cx, cy, pastille ? this.options.rayon : 0, posees);
      if (!loin) continue;
      posees.push(loin.place.boite);
      elements.push(...this.relier(loin.trait), this.ecrireEtiquette({ ...h.classe(iso), motif: 'points' }, loin.place));
    }
  }

  /**
   * Cherche la meilleure place d'un nom : entier dans son pays, sinon à cheval sur la côte.
   * Elle peut mordre d'un rien sur un voisin, jamais sur une autre étiquette. Sans place, pas d'étiquette.
   */
  private placer(iso: string, posees: Boite[]): Place | null {
    const { echelle: e, largeur, hauteur, rayon } = this.options;
    const nom = pays.get(iso)!.nom;
    const chiffre = this.habillage!.etiquette(iso);
    const coupures = couper(nom);
    const pastille = this.calquePastilles.querySelector(`[data-iso="${iso}"] .bord`);
    const cercle = this.cercles.get(iso);
    const bloc = this.habillage!.grille ? this.blocs.get(iso) : undefined;
    const accroche = cercle ? { ...cercle, l: cercle.r, h: cercle.r } : bloc;
    const [ax, ay] = this.position(iso);
    const noms = coupures ? [[nom], coupures] : [[nom]];
    const variantes = [
      ...(chiffre ? noms.map((n) => ({ lignes: [...n, chiffre], chiffre: true })) : []),
      ...noms.map((lignes) => ({ lignes, chiffre: false })),
    ];

    if (cercle) {
      for (const { lignes, chiffre } of variantes)
        for (const corps of [this.options.corps, this.options.corps - 2 * e]) {
          const l = Math.max(...lignes.map((t, i) => largeurTexte(t, corps, !(chiffre && i === lignes.length - 1))));
          const ht = lignes.length * corps * INTERLIGNE;
          // Sur une seule ligne, le nom toucherait le bord.
          if (Math.hypot(l / 2, ht / 2) > cercle.r + (lignes.length > 1 ? e : -4 * e)) continue;
          const { cx, cy } = cercle;
          // Un cercle à moitié sorti du cadre ne porte pas un nom coupé.
          if (cx - l / 2 < 3 || cx + l / 2 > largeur - 3 || cy - ht / 2 < 3 || cy + ht / 2 > hauteur - 3) continue;
          return { cx, cy, corps, lignes, chiffre, boite: [cx - l / 2, cy - ht / 2 - e, cx + l / 2, cy + ht / 2 + e], part: 1 };
        }
    }

    const essayer = (
      corps: number,
      mini: number,
      pas: readonly (readonly [number, number])[],
      debord = 0,
    ): Place | null => {
      // En dernier recours, la forme la plus compacte d'abord.
      for (const { lignes, chiffre } of debord === PARTOUT ? variantes.toReversed() : variantes) {
        const l = Math.max(...lignes.map((t, i) => largeurTexte(t, corps, !(chiffre && i === lignes.length - 1))));
        const ht = lignes.length * corps * INTERLIGNE;
        const r = rayon + 5 * e;
        const essais = accroche
          ? [
              [0, accroche.h + ht / 2],
              [0, -accroche.h - ht / 2],
              [accroche.l + l / 2, 0],
              [-accroche.l - l / 2, 0],
            ].map(([dx, dy]) => [accroche.cx + dx + Math.sign(dx) * 4 * e, accroche.cy + dy + Math.sign(dy) * (bloc ? 2 : 4) * e])
          : pastille
          ? [
              [r + l / 2, 0],
              [-r - l / 2, 0],
              [0, r + ht / 2],
            ].map(([dx, dy]) => [Number(pastille.getAttribute('cx')) + dx, Number(pastille.getAttribute('cy')) + dy])
          : pas === LISIERE
          ? this.enLisiere(iso, l, ht)
          : pas.map(([dx, dy]) => [ax + dx * e, ay + dy * e]);
        for (const [cx, cy] of essais) {
          const boite: Boite = [cx - l / 2 - 2 * e, cy - ht / 2 - e, cx + l / 2 + 2 * e, cy + ht / 2 + e];
          if (boite[0] < 3 || boite[1] < 3 || boite[2] > largeur - 3 || boite[3] > hauteur - 3) continue;
          if (posees.some((b) => seCroisent(b, boite))) continue;
          // Un nom accroché à un cercle peut flotter en mer.
          const part = this.partChezSoi(iso, boite, pastille || accroche ? 0 : mini, pastille ? 0 : debord);
          if (part !== null) return { cx, cy, corps, lignes, chiffre, boite, part };
        }
      }
      return null;
    };

    const { corps } = this.options;
    const petit = corps - 2 * e;
    return (
      essayer(corps, 1, AUTOUR) ??
      essayer(petit, 1, AUTOUR) ??
      essayer(petit, 0.75, AUTOUR, DEBORD) ??
      essayer(corps, 0.45, AUTOUR) ??
      essayer(petit, 0.1, AU_LARGE) ??
      // Une grille de cas sans nom de pays ne dirait rien.
      (bloc ? essayer(petit, 0, AUTOUR, PARTOUT) : null) ??
      // Le pays choisi garde toujours son nom : juste à côté, pour ne pas cacher sa couleur, ou dessus faute de place.
      (iso === this.habillage!.selection
        ? (essayer(petit, 0, LISIERE, PARTOUT) ?? essayer(petit, 0.1, AUTOUR, PARTOUT))
        : null)
    );
  }

  /** Les places contre le bord d'un petit pays, de la plus maritime à la plus terrestre. */
  private enLisiere(iso: string, l: number, ht: number): number[][] {
    const { k, x, y } = this.transformation;
    const e = this.options.echelle;
    const { boite } = this.formes.get(iso)!.polygones.reduce((a, b) => (b.bandes.length > a.bandes.length ? b : a));
    const [x0, y0, x1, y1] = [boite[0] * k + x, boite[1] * k + y, boite[2] * k + x, boite[3] * k + y];
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const [dx, dy] = [(x1 - x0 + l) / 2 + 5 * e, (y1 - y0 + ht) / 2 + 3 * e];
    const terre = ([cx, cy]: number[]): number => {
      let n = 0;
      for (let i = -2; i <= 2; i++)
        for (let j = -1; j <= 1; j++) if (this.paysEn((cx + (i * l) / 4 - x) / k, (cy + (j * ht) / 2 - y) / k, iso)) n++;
      return n;
    };
    return [-1, 0, 1]
      .flatMap((i) => [-1, 0, 1].map((j) => [mx + i * dx, my + j * dy]))
      .filter(([cx, cy]) => cx !== mx || cy !== my)
      .map((place) => ({ place, n: terre(place) }))
      // Posé sur un voisin, le nom mentirait.
      .filter(({ n }) => n < 8)
      .sort((a, b) => a.n - b.n)
      .map(({ place }) => place);
  }

  /** Part de la boîte posée sur le pays, le reste étant en mer. Nulle sous le minimum, ou si elle déborde trop chez un voisin. */
  private partChezSoi(iso: string, [x0, y0, x1, y1]: Boite, mini: number, debord: number): number | null {
    const { k, x, y } = this.transformation;
    let dedans = 0;
    let dehors = 0;
    let voisins = 0;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) {
        const la = this.paysEn((x0 + ((x1 - x0) * i) / 7 - x) / k, (y0 + ((y1 - y0) * j) / 3 - y) / k, iso);
        if (la === iso) dedans++;
        else if (++dehors > 32 * (1 - mini) || (la && ++voisins > debord)) return null;
      }
    return dedans / 32;
  }

  private ecrireEtiquette(classe: ClasseLegende, { cx, corps, lignes, chiffre, boite, part }: Place): SVGTextElement {
    const e = this.options.echelle;
    const surAplat = part === 1 && classe.motif === 'plein';
    return s(
      'text',
      {
        'font-family': POLICE_TEXTE,
        'font-size': corps,
        'text-anchor': 'middle',
        fill: surAplat ? surFond(classe.couleur) : ENCRE,
        ...(surAplat ? {} : { stroke: BLANC, 'stroke-width': 3.5 * e, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }),
      },
      ...lignes.map((t, i) =>
        s(
          'tspan',
          {
            x: cx,
            y: boite[1] + e + corps * INTERLIGNE * (i + 0.8),
            'font-weight': (chiffre && i === lignes.length - 1) || !classe.motif ? 400 : 700,
          },
          t,
        ),
      ),
    );
  }
}

/** Coupe un nom long en deux lignes : « Bosnie- / Herzégovine », « Macédoine / du Nord ». */
function couper(nom: string): [string, string] | null {
  const m = /^(.{4,}?)([ -])(.{3,})$/.exec(nom);
  return m ? [m[2] === '-' ? `${m[1]}-` : m[1], m[3]] : null;
}
