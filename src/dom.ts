type Attribut = string | number | boolean | null | undefined | EventListener;
type Enfant = Node | string | null | undefined | false | Enfant[];

const SVG = 'http://www.w3.org/2000/svg';

function garnir<E extends Element>(el: E, attributs: Record<string, Attribut>, enfants: Enfant[]): E {
  for (const [nom, v] of Object.entries(attributs)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(nom.replace(/^on/, ''), v);
    else el.setAttribute(nom, v === true ? '' : String(v));
  }
  for (const e of enfants.flat(Infinity as 1) as (Node | string | null | undefined | false)[])
    if (e !== null && e !== undefined && e !== false) el.append(e);
  return el;
}

export const h = <K extends keyof HTMLElementTagNameMap>(
  balise: K,
  attributs: Record<string, Attribut> = {},
  ...enfants: Enfant[]
): HTMLElementTagNameMap[K] => garnir(document.createElement(balise), attributs, enfants);

export const s = <K extends keyof SVGElementTagNameMap>(
  balise: K,
  attributs: Record<string, Attribut> = {},
  ...enfants: Enfant[]
): SVGElementTagNameMap[K] => garnir(document.createElementNS(SVG, balise), attributs, enfants);

/** Un titre dont « existe-t-elle » ne se coupe pas en fin de ligne. */
export const insecable = (texte: string): (Node | string)[] =>
  texte.split(/(\p{L}+-t-\p{L}+)/u).filter(Boolean).map((bout, i) => (i % 2 ? h('span', { class: 'insecable' }, bout) : bout));

/** Pictogrammes au trait, 24 × 24, décoratifs : le libellé est toujours à côté ou en aria-label. */
const TRACES = {
  plus: 'M12 5v14M5 12h14',
  moins: 'M5 12h14',
  recadrer: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  loupe: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21',
  croix: 'M6 6l12 12M18 6 6 18',
  tri: 'M8 10l4-5 4 5M8 14l4 5 4-5',
  croissant: 'M6 15l6-7 6 7',
  decroissant: 'M6 9l6 7 6-7',
  externe: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  chevron: 'M9 6l6 6-6 6',
  lecture: 'M8 5v14l11-7Z',
  pause: 'M8 5v14M16 5v14',
} as const;

export const icone = (nom: keyof typeof TRACES, taille = 20): SVGSVGElement =>
  s(
    'svg',
    { viewBox: '0 0 24 24', width: taille, height: taille, class: 'icone', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: TRACES[nom], fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'square' }),
  );
