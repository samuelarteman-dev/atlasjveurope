/** Le sommaire : le titre, trois parties, dix mini-cartes, puis les 42 pays. */
import { h, insecable } from '../dom.ts';
import { atlas, pays } from '../donnees.ts';
import { planche } from '../planches.ts';
import { ecrire, ficheDe, SOMMAIRE, versCarte } from '../routeur.ts';
import { t } from '../textes.ts';
import { vignette } from './vignette.ts';

const feuille = (id: number): HTMLElement => {
  const p = planche(id)!;
  return h(
    'li',
    { class: 'feuille', style: `--accent:${p.carte.accent}` },
    h('span', { class: 'feuille-onglet', 'aria-hidden': 'true' }, String(id)),
    h('div', { class: 'feuille-carte' }, vignette(p)),
    h('h3', {}, h('a', { href: ecrire(versCarte(SOMMAIRE, id)) }, ...insecable(p.carte.titre))),
    h('p', { class: 'note' }, p.carte.sous_titre),
  );
};

export const sommaire = (): HTMLElement =>
  h(
    'div',
    { class: 'sommaire' },
    h(
      'header',
      { class: 'affiche' },
      h('h1', { tabindex: -1 }, atlas.titre),
      h('p', {}, atlas.introduction),
    ),
    ...atlas.parties.map((partie) =>
      h(
        'section',
        { class: 'partie' },
        h('h2', {}, partie.nom),
        h('ol', { class: `feuilles feuilles-${partie.cartes.length}` }, ...partie.cartes.map(feuille)),
      ),
    ),
    h(
      'section',
      { class: 'partie' },
      h('h2', {}, t('sommaire.pays')),
      h(
        'div',
        { class: 'index-pays' },
        ...atlas.zones.map((zone) =>
          h(
            'div',
            {},
            h('h3', {}, zone.nom),
            h('ul', {}, ...zone.pays.map((iso) => h('li', {}, h('a', { href: ecrire(ficheDe(iso)) }, pays.get(iso)!.nom)))),
          ),
        ),
      ),
    ),
  );
