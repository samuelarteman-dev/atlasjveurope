/** Les points de la carte : une forme par classe, pleine ou en contour, et ses marques. Même dessin sur la carte, dans la légende et à l'export. */
import { s } from '../dom.ts';
import type { ClasseLegende } from '../donnees.ts';
import { BLANC, ENCRE, trame } from './motifs.ts';

export interface Marqueur {
  /** Sans classe, le point est à l'encre. */
  classe: ClasseLegende | null;
  /** Par défaut, celle que la légende donne à la classe. */
  forme?: string;
  contour?: boolean;
  marque?: 'cession' | 'ferme' | 'drapeau';
}

type Point = [number, number];
const regulier = (n: number, rayon: number, tour = -90): Point[] =>
  Array.from({ length: n }, (_, i): Point => {
    const a = ((tour + (i * 360) / n) * Math.PI) / 180;
    return [Math.cos(a) * rayon, Math.sin(a) * rayon];
  });
const etoile = regulier(10, 1).map(([x, y], i): Point => (i % 2 ? [x * 0.62, y * 0.62] : [x * 1.36, y * 1.36]));
/** Une croix en diagonale : elle ne se confond pas avec un plus de zoom. */
const croix = ((): Point[] => {
  const [a, b] = [0.42, 1.2];
  const plus: Point[] = [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]];
  return plus.map(([x, y]): Point => [(x - y) * Math.SQRT1_2, (x + y) * Math.SQRT1_2]);
})();

/** Sommets pour un rayon de 1. Les tailles sont réglées pour que toutes les formes pèsent autant à l'œil. */
const SOMMETS: Record<string, Point[]> = {
  carré: [[-0.88, -0.88], [0.88, -0.88], [0.88, 0.88], [-0.88, 0.88]],
  losange: regulier(4, 1.24),
  triangle: regulier(3, 1.34).map(([x, y]): Point => [x, y + 0.2]),
  étoile: etoile,
  croix,
  hexagone: regulier(6, 1.08),
};
export const estForme = (motif: string): boolean => motif === 'cercle' || motif in SOMMETS;

export function tracer(forme: string, cx: number, cy: number, r: number): string {
  const sommets = SOMMETS[forme];
  if (!sommets) return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  return `M${sommets.map(([x, y]) => `${(cx + x * r).toFixed(2)} ${(cy + y * r).toFixed(2)}`).join('L')}Z`;
}

/** Rayon d'encombrement, marques comprises. */
export const encombrement = ({ marque }: Marqueur, r: number): number => r * (marque === 'cession' ? 1.6 : marque ? 1.35 : 1.1);

export function marqueur(m: Marqueur, cx: number, cy: number, r: number, e = 1, prefixe = 'commun', choisi = false): SVGElement[] {
  const couleur = m.classe?.couleur ?? ENCRE;
  const forme = m.forme ?? (m.classe && estForme(m.classe.motif) ? m.classe.motif : 'cercle');
  const d = tracer(forme, cx, cy, r);
  const trait = (attributs: Record<string, string | number>): SVGElement =>
    s('path', { d, fill: 'none', 'stroke-linejoin': 'round', ...attributs });
  const motif = m.classe && trame(m.classe, prefixe);
  const bord = (choisi ? 3.4 : 1.3) * e;
  const elements: SVGElement[] = [trait({ stroke: BLANC, 'stroke-width': bord + 3.2 * e, fill: BLANC })];
  if (m.contour)
    // Trois traits superposés : l'encre déborde de chaque côté de la couleur, et l'intérieur reste blanc.
    elements.push(
      trait({ class: 'bord', stroke: ENCRE, 'stroke-width': (m.classe ? (choisi ? 6.4 : 4.6) : choisi ? 4 : 2.4) * e, fill: BLANC }),
      ...(m.classe ? [trait({ stroke: couleur, 'stroke-width': 2.7 * e })] : []),
    );
  else
    elements.push(
      trait({ fill: couleur }),
      ...(motif ? [trait({ fill: motif })] : []),
      trait({ class: 'bord', stroke: ENCRE, 'stroke-width': bord }),
    );
  const ligne = (trace: string, attributs: Record<string, string | number> = {}): SVGElement[] => [
    s('path', { d: trace, fill: 'none', stroke: BLANC, 'stroke-width': 4.6 * e, 'stroke-linecap': 'round' }),
    s('path', { d: trace, fill: 'none', stroke: ENCRE, 'stroke-width': 2 * e, ...attributs }),
  ];
  if (m.marque === 'cession') {
    const anneau = tracer('cercle', cx, cy, r * 1.55);
    elements.unshift(
      s('path', { d: anneau, fill: BLANC, stroke: BLANC, 'stroke-width': 4 * e }),
      s('path', { d: anneau, fill: 'none', stroke: ENCRE, 'stroke-width': 1.8 * e, 'stroke-dasharray': `${3 * e} ${2.4 * e}` }),
    );
  }
  if (m.marque === 'ferme') {
    const b = r * 1.3;
    elements.push(...ligne(`M${cx - b} ${cy + b}L${cx + b} ${cy - b}`));
  }
  if (m.marque === 'drapeau') {
    // Un petit drapeau d'encre, planté sur l'épaule de la forme.
    const [x, pied, haut] = [cx + r * 0.72, cy - r * 0.55, cy - r * 2.15];
    const fanion = `M${x} ${haut}L${x + r * 1.1} ${haut + r * 0.48}L${x} ${haut + r * 0.96}Z`;
    elements.push(
      s('path', { d: `M${x} ${pied}V${haut}${fanion.slice(fanion.indexOf('L'))}`, fill: BLANC, stroke: BLANC, 'stroke-width': 3.6 * e, 'stroke-linejoin': 'round' }),
      s('path', { d: `M${x} ${pied}V${haut}`, fill: 'none', stroke: ENCRE, 'stroke-width': 1.7 * e }),
      s('path', { d: fanion, fill: ENCRE }),
    );
  }
  return elements;
}

/** Une flèche de légende, droite. Pleine ou en pointillé, pointe pleine ou évidée. */
export function fleche(d: string, pointe: string, couleur: string, { pointille = false, evidee = false }, e = 1): SVGElement[] {
  return [
    s('path', { d, fill: 'none', stroke: BLANC, 'stroke-width': 5.4 * e, 'stroke-linecap': 'round' }),
    s('path', { d: pointe, fill: BLANC, stroke: BLANC, 'stroke-width': 4 * e, 'stroke-linejoin': 'round' }),
    s('path', { class: 'trait-flux', d, fill: 'none', stroke: couleur, 'stroke-width': 2.4 * e, ...(pointille ? { 'stroke-dasharray': `${6 * e} ${4.5 * e}` } : {}) }),
    s('path', { d: pointe, fill: evidee ? BLANC : couleur, stroke: couleur, 'stroke-width': 1.8 * e, 'stroke-linejoin': 'round' }),
  ];
}

/** Triangle de pointe, au bout (x, y), dans la direction de l'angle. */
export function pointe(x: number, y: number, angle: number, taille: number): string {
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  const [bx, by] = [x - ux * taille, y - uy * taille];
  const a = taille * 0.48;
  return `M${x.toFixed(2)} ${y.toFixed(2)}L${(bx - uy * a).toFixed(2)} ${(by + ux * a).toFixed(2)}L${(bx + uy * a).toFixed(2)} ${(by - ux * a).toFixed(2)}Z`;
}

const pictogramme = (largeur: number, hauteur: number, formes: SVGElement[], classe = 'echantillon echantillon-forme'): SVGSVGElement =>
  s('svg', { class: classe, width: largeur, height: hauteur, viewBox: `0 0 ${largeur} ${hauteur}`, 'aria-hidden': 'true', focusable: 'false' }, ...formes);

/** Un point seul, pour la légende, le panneau et le tableau. */
export const echantillonPoint = (m: Marqueur, cote = 30): SVGSVGElement =>
  pictogramme(cote, cote, marqueur(m, cote * (m.marque === 'drapeau' ? 0.4 : 0.5), cote * (m.marque === 'drapeau' ? 0.66 : 0.5), cote * (m.marque ? 0.25 : 0.31), Math.max(0.8, cote / 30)));

export const echantillonFleche = (classe: ClasseLegende | null, options: { pointille?: boolean; evidee?: boolean }, largeur = 30, hauteur = 30): SVGSVGElement =>
  pictogramme(
    largeur,
    hauteur,
    fleche(`M1 ${hauteur / 2}H${largeur - 11}`, pointe(largeur - 1.5, hauteur / 2, 0, 11), classe?.couleur ?? ENCRE, options),
  );
