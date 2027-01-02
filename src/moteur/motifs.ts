/** Les motifs doublent la couleur : chaque carte doit rester lisible en niveaux de gris. */
import { s } from '../dom.ts';
import type { ClasseLegende, Motif } from '../donnees.ts';

export const ENCRE = '#14213D';
export const BLANC = '#FFFFFF';

function luminance(hex: string): number {
  const [r, v, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}
const contraste = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** L'encre ou le blanc, selon ce qui se lit le mieux sur ce fond. */
export const surFond = (couleur: string): string => (contraste(couleur, ENCRE) >= contraste(couleur, BLANC) ? ENCRE : BLANC);

const AVEC_TRAME: readonly string[] = ['rayures', 'points', 'hachures', 'quadrillage'] satisfies Motif[];

const trace = (motif: string, couleur: string): { cote: number; angle: number; formes: SVGElement[] } => {
  switch (motif) {
    case 'rayures':
      return { cote: 9, angle: 45, formes: [s('rect', { width: 3.6, height: 9, fill: couleur, opacity: 0.5 })] };
    case 'points':
      return {
        cote: 9,
        angle: 0,
        formes: [
          s('circle', { cx: 2.25, cy: 2.25, r: 1.5, fill: couleur, opacity: 0.75 }),
          s('circle', { cx: 6.75, cy: 6.75, r: 1.5, fill: couleur, opacity: 0.75 }),
        ],
      };
    case 'quadrillage':
      return {
        cote: 8,
        angle: 0,
        formes: [s('path', { d: 'M0 .7H8M.7 0V8', stroke: couleur, 'stroke-width': 1.4, opacity: 0.7, fill: 'none' })],
      };
    default:
      return { cote: 5, angle: -45, formes: [s('rect', { width: 1, height: 5, fill: couleur, opacity: 0.32 })] };
  }
};

/** Un jeu complet de trames, à placer dans le <defs> d'un SVG. */
export function jeuDeMotifs(prefixe: string, echelle = 1): SVGPatternElement[] {
  return AVEC_TRAME.flatMap((motif) =>
    [ENCRE, BLANC].map((couleur) => {
      const { cote, angle, formes } = trace(motif, couleur);
      return s(
        'pattern',
        {
          id: `${prefixe}-${motif}-${couleur === ENCRE ? 'encre' : 'blanc'}`,
          width: cote,
          height: cote,
          patternUnits: 'userSpaceOnUse',
          'data-angle': angle,
          patternTransform: `scale(${echelle}) rotate(${angle})`,
        },
        ...formes,
      );
    }),
  );
}

export function mettreAEchelle(motifs: Iterable<SVGPatternElement>, echelle: number): void {
  for (const m of motifs) m.setAttribute('patternTransform', `scale(${echelle}) rotate(${m.dataset.angle})`);
}

/** Remplissage de la trame pour une classe, ou null si elle est pleine. */
export const trame = (classe: ClasseLegende, prefixe: string): string | null =>
  AVEC_TRAME.includes(classe.motif)
    ? `url(#${prefixe}-${classe.motif}-${surFond(classe.couleur) === ENCRE ? 'encre' : 'blanc'})`
    : null;

/** Trames partagées par la légende, le panneau et le tableau. */
export const motifsCommuns = (): SVGSVGElement =>
  s('svg', { width: 0, height: 0, class: 'motifs-communs', 'aria-hidden': 'true' }, s('defs', {}, ...jeuDeMotifs('commun')));

/** Petit échantillon de légende : couleur et trame, jamais la couleur seule. */
export function echantillon(classe: ClasseLegende, largeur = 22, hauteur = 22): SVGSVGElement {
  const motif = trame(classe, 'commun');
  return s(
    'svg',
    { class: 'echantillon', width: largeur, height: hauteur, 'aria-hidden': 'true', focusable: 'false' },
    s('rect', { width: '100%', height: '100%', fill: classe.couleur }),
    motif && s('rect', { width: '100%', height: '100%', fill: motif }),
  );
}
