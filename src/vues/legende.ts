import { h, s } from '../dom.ts';
import { BLANC, echantillon, ENCRE } from '../moteur/motifs.ts';
import type { Mesure, Planche, Taille } from '../planches.ts';
import { t } from '../textes.ts';

/** Légende active : un clic sur une classe isole ses pays et affiche leur nombre. */
export function legende(p: Planche, mesure: Mesure, filtre: string | null, filtrer: (id: string | null) => void): HTMLElement[] {
  const classes = h(
    'ul',
    { class: 'legende', 'aria-label': t('legende.titre') },
    ...mesure.classes.map((classe) => {
      const actif = filtre === classe.id;
      const total = [...p.lignes.values()].filter((l) => mesure.classe(l).id === classe.id).length;
      return h(
        'li',
        { class: p.jauge && classe.libelle === p.jauge.libelle ? 'plancher' : null },
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(actif),
            'aria-label': t('accessibilite.legende_filtre', { libelle: classe.libelle }),
            'data-classe': classe.id,
            onclick: () => filtrer(actif ? null : classe.id),
          },
          echantillon(classe),
          h('span', { class: 'legende-libelle' }, classe.libelle),
          h('span', { class: 'legende-nombre' }, actif ? t('legende.nombre', { nombre: total }) : null),
        ),
      );
    }),
  );
  const reperes = p.regions.length && mesure.points ? [h('p', { class: 'legende-signe' }, signeRegion(), h('span', {}, t('legende.points_regions')))] : [];
  const lisere = p.lisere ? [h('p', { class: 'legende-signe' }, signeLisere(), h('span', {}, p.lisere.libelle))] : [];
  const tailles = mesure.taille ? [h('div', { class: 'legende-tailles' })] : [];
  return [...(mesure.classes.length ? [classes] : []), ...tailles, ...lisere, ...reperes];
}

const signe = (...formes: SVGElement[]): SVGSVGElement =>
  s('svg', { width: 30, height: 30, viewBox: '0 0 30 30', 'aria-hidden': 'true', focusable: 'false' }, ...formes);
const signeRegion = (): SVGSVGElement =>
  signe(s('circle', { cx: 15, cy: 15, r: 8, fill: BLANC, stroke: ENCRE, 'stroke-width': 1.6 }));
const signeLisere = (): SVGSVGElement =>
  signe(s('rect', { x: 2, y: 2, width: 26, height: 26, fill: BLANC, stroke: ENCRE, 'stroke-width': 3 }));

/** Trois cercles témoins, emboîtés, à la même échelle que la carte. */
export function cerclesTemoins(taille: Taille, rayonMax: number, corps = 15, police?: string): SVGSVGElement {
  const e = corps / 15;
  const rayon = (part: number): number => rayonMax * Math.sqrt(part);
  const grand = rayon(taille.temoins[0].part);
  // De bas en haut : chaque chiffre au niveau de son cercle, ou juste assez haut pour ne pas toucher le suivant.
  const niveaux: number[] = [];
  for (const { part } of taille.temoins.toReversed())
    niveaux.unshift(Math.min(-2 * rayon(part), (niveaux[0] ?? corps) - corps * 1.1));
  const bas = Math.max(2 * grand, -niveaux[0] + corps * 0.6) + 2 * e;
  const hauteur = bas + 2 * e;
  const texte = grand * 2 + 16 * e;
  return s(
    'svg',
    { width: texte + corps * 6, height: hauteur, class: 'temoins', role: 'img', 'aria-label': taille.titre },
    ...taille.temoins.flatMap(({ part, libelle }, i) => {
      const r = rayon(part);
      const y = bas + niveaux[i];
      return [
        s('circle', { cx: grand + 2 * e, cy: bas - r, r, fill: BLANC, 'fill-opacity': 0.6, stroke: ENCRE, 'stroke-width': 1.6 * e }),
        s('path', { d: `M${grand + 2 * e} ${bas - 2 * r}L${texte - 4 * e} ${y}`, stroke: ENCRE, 'stroke-width': e, fill: 'none' }),
        s('text', { x: texte, y: y + corps * 0.33, 'font-size': corps, fill: ENCRE, ...(police ? { 'font-family': police } : {}) }, libelle),
      ];
    }),
  );
}
