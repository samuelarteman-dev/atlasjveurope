import { h, s } from '../dom.ts';
import type { ClasseLegende } from '../donnees.ts';
import { echantillonFleche, echantillonPoint, estForme } from '../moteur/formes.ts';
import { BLANC, echantillon, ENCRE } from '../moteur/motifs.ts';
import type { Choix, Mesure, Planche, Repere, Signe, Taille } from '../modele.ts';
import { t } from '../textes.ts';

/** L'échantillon d'une classe : une couleur tramée pour un pays, une forme pour un point, une flèche pour un déplacement. */
export const dessinClasse = (classe: ClasseLegende, cote?: number): SVGSVGElement =>
  estForme(classe.motif)
    ? echantillonPoint({ classe }, cote)
    : classe.motif.startsWith('trait')
      ? echantillonFleche(classe, { pointille: classe.motif.includes('pointillé') }, cote, cote)
      : echantillon(classe);

/** Le même signe que sur la carte, à côté du nom : point ou flèche, plein ou creux. */
export const dessinRepere = ({ marqueur, trajet }: Repere, cote: number): SVGSVGElement =>
  trajet
    ? echantillonFleche(marqueur.classe, { pointille: trajet.pointille, evidee: trajet.imprecis }, cote, cote)
    : echantillonPoint(marqueur, cote);

const signe = (...formes: SVGElement[]): SVGSVGElement =>
  s('svg', { width: 30, height: 30, viewBox: '0 0 30 30', 'aria-hidden': 'true', focusable: 'false' }, ...formes);

export function dessinSigne(signal: Signe): SVGSVGElement {
  if (signal.fleche) return echantillonFleche(null, signal.fleche);
  if (signal.lisere) return signe(s('rect', { x: 2, y: 2, width: 26, height: 26, fill: BLANC, stroke: ENCRE, 'stroke-width': 3 }));
  if (signal.region) return signe(s('circle', { cx: 15, cy: 15, r: 8, fill: BLANC, stroke: ENCRE, 'stroke-width': 1.6 }));
  const dessin = echantillonPoint(signal.marqueur!);
  if (signal.pale) dessin.setAttribute('opacity', '0.35');
  return dessin;
}

interface Gestes {
  filtrer(id: string | null): void;
  choisir(id: string | null): void;
  /** Combien d'éléments de cette classe la carte montre. */
  compter(classe: ClasseLegende): number;
}

/** Légende active : un clic sur une classe l'isole et affiche son nombre. Le menu ajoute le filtre propre à la carte. */
export function legende(p: Planche, mesure: Mesure, filtre: string | null, choisi: string | null, gestes: Gestes): HTMLElement[] {
  const classes = h(
    'ul',
    { class: 'legende', 'aria-label': t('legende.titre') },
    ...mesure.classes.map((classe) => {
      const actif = filtre === classe.id;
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
            onclick: () => gestes.filtrer(actif ? null : classe.id),
          },
          dessinClasse(classe),
          h('span', { class: 'legende-libelle' }, classe.libelle),
          h('span', { class: 'legende-nombre' }, actif ? mesure.compter(gestes.compter(classe)) : null),
        ),
      );
    }),
  );
  return [
    h(
      'div',
      { class: 'legende-corps' },
      mesure.choix && menu(mesure.choix, choisi, gestes.choisir),
      mesure.classes.length > 0 && classes,
      mesure.taille && h('div', { class: 'legende-tailles' }),
    ),
    ...(mesure.signes.length
      ? [
          h(
            'ul',
            { class: 'legende-signes' },
            ...mesure.signes.map((signal) => h('li', { class: 'legende-signe' }, dessinSigne(signal), h('span', {}, signal.libelle))),
          ),
        ]
      : []),
  ];
}

function menu(choix: Choix, choisi: string | null, choisir: (id: string | null) => void): HTMLElement {
  const liste = h(
    'select',
    { class: choisi ? 'actif' : null },
    h('option', { value: '' }, choix.tous),
    ...choix.options.map((o) =>
      h('option', { value: o.id, selected: o.id === choisi }, t('filtres.option', { nom: o.libelle, nombre: o.nombre })),
    ),
  );
  liste.addEventListener('change', () => choisir(liste.value || null));
  return h('label', { class: 'menu' }, h('span', {}, choix.libelle), liste);
}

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
