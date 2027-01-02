/** La vue du sondage : à la place de la carte, et jamais mélangée aux flèches. */
import { h } from '../dom.ts';
import type { Mesure, Planche } from '../modele.ts';
import { barres } from '../moteur/barres.ts';
import { sources } from '../donnees.ts';
import { t } from '../textes.ts';
import { listeSources } from './panneau.ts';

export function sondage(p: Planche, mesure: Mesure, choisi: string | null): HTMLElement {
  const cadre = h('div', { class: 'sondage-barres' });
  let largeur = 0;
  const dessiner = (): void => {
    const l = Math.round(cadre.clientWidth) || 800;
    if (l === largeur) return;
    largeur = l;
    cadre.replaceChildren(barres(mesure.sondage!, l, choisi));
  };
  new ResizeObserver(dessiner).observe(cadre);
  dessiner();
  const { source } = mesure.sondage!;
  return h(
    'section',
    { class: 'sondage' },
    h('h2', {}, mesure.libelle),
    cadre,
    h('h3', {}, t('panneau.methode')),
    h('p', {}, p.carte.methode),
    h('p', { class: 'note' }, t(`fiabilite.${sources.get(source)!.fiabilite}`)),
    listeSources([source]),
  );
}
