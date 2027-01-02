/**
 * Dessine l'Europe dans un SVG : fond, couleurs, trames, pastilles, étiquettes.
 * Ne connaît ni la souris, ni l'adresse, ni le panneau. Sert à l'écran et à l'export PNG.
 */
import { geoAzimuthalEqualArea, geoGraticule10, geoPath, type GeoProjection } from 'd3-geo';
import type { MultiPoint, Position } from 'geojson';
import { s } from '../dom.ts';
import { listePays, pays, territoires, traits, type ClasseLegende } from '../donnees.ts';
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
    [-26, -34],
  ],
  MT: [
    [0, 3],
    [-4, 4],
  ],
  CY: [
    [-34, 2],
    [-30, 4],
  ],
  ME: [
    [-27, 19],
    [-32, 46],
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
}

export interface Transformation {
  k: number;
  x: number;
  y: number;
}

export interface Habillage {
  classe(iso: string): ClasseLegende;
  etiquette(iso: string): string | null;
  /** Vrai si le pays passe au second plan. */
  attenue(iso: string): boolean;
  selection: string | null;
}

/** Un polygone découpé en bandes horizontales : chercher un point ne lit que les segments de sa bande. */
interface Anneaux {
  boite: [number, number, number, number];
  pas: number;
  /** Par bande, les segments à la suite : x1, y1, x2, y2. */
  bandes: number[][];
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
  private readonly contours = s('g', { class: 'contours', 'pointer-events': 'none' });
  private readonly calquePastilles = s('g', { class: 'pastilles' });
  private readonly calqueEtiquettes = s('g', { class: 'etiquettes', 'pointer-events': 'none' });

  readonly groupes = new Map<string, SVGGElement>();
  private readonly formes = new Map<string, Formes>();
  private readonly survolables = new Map<string, { casse: SVGPathElement; trait: SVGPathElement }>();
  private ordre: string[] = [];
  private options!: Options;
  private habillage: Habillage | null = null;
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
    this.monde.append(this.graticule, this.contexte, this.calquePays, this.limites, this.contours);
    svg.append(
      s('defs', {}, ...this.motifsMonde, ...this.motifsFixes),
      this.fondMer,
      this.monde,
      this.calquePastilles,
      this.calqueEtiquettes,
    );
  }

  dimensionner(options: Options): void {
    this.options = options;
    const { largeur, hauteur, echelle } = options;
    this.svg.setAttribute('viewBox', `0 0 ${largeur} ${hauteur}`);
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
    this.graticule.setAttribute('d', chemin(geoGraticule10()) ?? '');
    this.graticule.setAttribute('stroke-width', String(echelle));
    this.limites.setAttribute('d', chemin(traits) ?? '');
    this.limites.setAttribute('stroke-width', String(0.8 * echelle));

    for (const t of territoires) {
      const { iso, role } = t.properties;
      const trace = chemin(t) ?? '';
      if (role === 'contexte') {
        this.contexte.querySelector(`[data-iso="${iso}"]`)?.setAttribute('d', trace);
        continue;
      }
      const g = t.geometry;
      const polygones = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((poly) =>
        enBandes(poly.map((a) => a.map((p) => projection(p as [number, number]) as Position))),
      );
      const p = pays.get(iso)!;
      const ancre = projection([Number(p.lon_etiquette), Number(p.lat_etiquette)])!;
      this.formes.set(iso, { trace, aire: chemin.area(t), polygones, ancre });
      for (const c of this.groupes.get(iso)!.querySelectorAll('path')) c.setAttribute('d', trace);
    }
    this.ordre = [...this.formes].sort((a, b) => b[1].aire - a[1].aire).map(([iso]) => iso);
    mettreAEchelle(this.motifsFixes, echelle);
    this.appliquerTransformation(this.transformation);
  }

  habiller(habillage: Habillage): void {
    this.habillage = habillage;
    for (const [iso, groupe] of this.groupes) {
      const classe = habillage.classe(iso);
      const [aplat, motif] = groupe.querySelectorAll<SVGPathElement>('.teinte path');
      aplat.style.fill = classe.couleur;
      const remplissage = trame(classe, `${this.id}-monde`);
      if (remplissage) motif.style.fill = remplissage;
      motif.style.opacity = remplissage ? '1' : '0';
      groupe.querySelector<SVGGElement>('.teinte')!.style.opacity = habillage.attenue(iso) ? '0.16' : '1';
    }
    this.entourer('selection', habillage.selection);
    this.poserTextes();
  }

  /** Contour d'un pays pour le survol, le focus ou la sélection. */
  entourer(role: 'survol' | 'focus' | 'selection', iso: string | null): void {
    const { casse, trait } = this.survolables.get(role)!;
    const d = iso ? this.formes.get(iso)!.trace : '';
    const e = this.options.echelle;
    const [largeurCasse, largeurTrait] = { survol: [0, 2], focus: [8, 4], selection: [6, 3] }[role];
    casse.setAttribute('d', largeurCasse ? d : '');
    casse.setAttribute('stroke-width', String(largeurCasse * e));
    trait.setAttribute('d', d);
    trait.setAttribute('stroke-width', String(largeurTrait * e));
    for (const p of this.calquePastilles.querySelectorAll<SVGGElement>('.pastille'))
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
    this.poserPastilles(posees);
    this.poserEtiquettes(posees);
  }

  private poserPastilles(posees: Boite[]): void {
    const { rayon, petitEcran, echelle } = this.options;
    const h = this.habillage!;
    const { k } = this.transformation;
    const elements: SVGGElement[] = [];
    for (const [iso, decalages] of Object.entries(PASTILLES)) {
      if (Math.sqrt(this.formes.get(iso)!.aire) * k >= TAILLE_PASTILLE * echelle) continue;
      const [px, py] = this.position(iso);
      const [dx, dy] = decalages[petitEcran ? 1 : 0];
      const [cx, cy] = [px + dx * echelle, py + dy * echelle];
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
          opacity: h.attenue(iso) ? 0.4 : 1,
        },
        distance > rayon && s('path', { d: `M${px} ${py}L${cx} ${cy}`, stroke: ENCRE, 'stroke-width': 1.5 * echelle }),
        distance > rayon && s('circle', { cx: px, cy: py, r: 2.5 * echelle, fill: ENCRE }),
        s('circle', { cx, cy, r: rayon, fill: BLANC }),
        s(
          'g',
          { opacity: h.attenue(iso) ? 0.16 : 1 },
          s('circle', { cx, cy, r: rayon, fill: classe.couleur }),
          motif && s('circle', { cx, cy, r: rayon, fill: motif }),
        ),
        s('circle', {
          class: 'bord',
          cx,
          cy,
          r: rayon,
          fill: 'none',
          stroke: ENCRE,
          'stroke-width': (choisi ? 4 : 1.5) * echelle,
        }),
      );
      posees.push([cx - rayon, cy - rayon, cx + rayon, cy + rayon]);
      elements.push(g);
    }
    this.calquePastilles.replaceChildren(...elements);
  }

  private poserEtiquettes(posees: Boite[]): void {
    const { largeur, hauteur } = this.options;
    const h = this.habillage!;
    const elements: SVGTextElement[] = [];
    const ordre = h.selection ? [h.selection, ...this.ordre.filter((i) => i !== h.selection)] : this.ordre;
    for (const iso of ordre) {
      if (h.attenue(iso)) continue;
      const [x, y] = this.position(iso);
      if (x < -50 || y < -50 || x > largeur + 50 || y > hauteur + 50) continue;
      const place = this.placer(iso, posees);
      if (!place) continue;
      elements.push(this.ecrireEtiquette(iso, place));
      posees.push(place.boite);
    }
    this.calqueEtiquettes.replaceChildren(...elements);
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
    const [ax, ay] = this.position(iso);
    const noms = coupures ? [[nom], coupures] : [[nom]];
    const variantes = [
      ...(chiffre ? noms.map((n) => ({ lignes: [...n, chiffre], chiffre: true })) : []),
      ...noms.map((lignes) => ({ lignes, chiffre: false })),
    ];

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
        const essais = pastille
          ? [
              [r + l / 2, 0],
              [-r - l / 2, 0],
              [0, r + ht / 2],
            ].map(([dx, dy]) => [Number(pastille.getAttribute('cx')) + dx, Number(pastille.getAttribute('cy')) + dy])
          : pas.map(([dx, dy]) => [ax + dx * e, ay + dy * e]);
        for (const [cx, cy] of essais) {
          const boite: Boite = [cx - l / 2 - 2 * e, cy - ht / 2 - e, cx + l / 2 + 2 * e, cy + ht / 2 + e];
          if (boite[0] < 3 || boite[1] < 3 || boite[2] > largeur - 3 || boite[3] > hauteur - 3) continue;
          if (posees.some((b) => seCroisent(b, boite))) continue;
          const part = this.partChezSoi(iso, boite, pastille ? 0 : mini, pastille ? 0 : debord);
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
      // Le pays choisi garde toujours son nom.
      (iso === this.habillage!.selection ? essayer(petit, 0.1, AUTOUR, PARTOUT) : null)
    );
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

  private ecrireEtiquette(iso: string, { cx, corps, lignes, chiffre, boite, part }: Place): SVGTextElement {
    const e = this.options.echelle;
    const classe = this.habillage!.classe(iso);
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
            'font-weight': chiffre && i === lignes.length - 1 ? 400 : 700,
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
