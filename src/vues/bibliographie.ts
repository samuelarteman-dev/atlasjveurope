/** Toutes les sources de l'atlas, et les cartes qui s'en servent. */
import type { Ligne } from '../csv.ts';
import { h } from '../dom.ts';
import { atlas, cartes, sources } from '../donnees.ts';
import { planche, sourcesDeLaPlanche } from '../planches.ts';
import { ecrire, sourcesDe, SOMMAIRE, versCarte, type Route } from '../routeur.ts';
import { accorder, dateLongue, t } from '../textes.ts';
import { lienSource } from './panneau.ts';

/** Le fond de carte sert aux dix planches sans qu'aucune ait à le citer. */
const estFond = (source: Ligne): boolean => source.nature.startsWith('fond de carte');

let index: Map<string, number[]> | undefined;
/** Pour chaque source, les numéros des cartes qui la citent. */
function cartesParSource(): Map<string, number[]> {
  index ??= new Map(
    [...sources.values()].map((source) => [
      source.id,
      atlas.cartes.filter((c) => estFond(source) || sourcesDeLaPlanche(planche(c.id)!).includes(source.id)).map((c) => c.id),
    ]),
  );
  return index;
}

const ligneSource = (source: Ligne, numeros: number[]): HTMLElement =>
  h(
    'li',
    {},
    h(
      'div',
      { class: 'source-titre' },
      lienSource(source),
      h(
        'p',
        { class: 'source-details' },
        h('span', {}, source.editeur),
        h('span', {}, dateLongue(source.date)),
        h('span', {}, source.nature),
      ),
    ),
    h('p', { class: `source-fiabilite fiabilite fiabilite-${source.fiabilite}` }, t('fiabilite.courte', { niveau: source.fiabilite })),
    estFond(source)
      ? h('p', { class: 'source-cartes' }, t('navigation.cartes'))
      : h(
          'div',
          { class: 'source-cartes' },
          h('span', {}, accorder('sources.citee_par', numeros.length)),
          h(
            'ul',
            {},
            ...numeros.map((id) => {
              const { accent, titre } = cartes.get(id)!;
              return h(
                'li',
                {},
                h(
                  'a',
                  { href: ecrire(versCarte(SOMMAIRE, id)), style: `--accent:${accent}`, title: titre, 'aria-label': t('sources.carte', { numero: id, titre }) },
                  String(id),
                ),
              );
            }),
          ),
        ),
  );

/** `filtrer` reçoit la nouvelle adresse : la page garde son curseur dans le menu. */
export function bibliographie(route: Route, filtrer: (r: Route) => void): HTMLElement {
  const parSource = cartesParSource();
  const nombreDe = (carte: number): number => [...parSource.values()].filter((ids) => ids.includes(carte)).length;
  const retenues = [...sources.values()].filter((s) => !route.carte || parSource.get(s.id)!.includes(route.carte));
  const menu = h(
    'select',
    { class: route.carte ? 'actif' : null },
    h('option', { value: 0 }, t('sources.toutes_les_cartes')),
    ...atlas.cartes.map((c) =>
      h(
        'option',
        { value: c.id, selected: c.id === route.carte },
        t('filtres.option', { nom: t('sources.carte', { numero: c.id, titre: c.titre }), nombre: nombreDe(c.id) }),
      ),
    ),
  );
  menu.addEventListener('change', () => filtrer(sourcesDe(Number(menu.value))));
  return h(
    'div',
    { class: 'bibliographie', style: route.carte ? `--accent:${cartes.get(route.carte)!.accent}` : null },
    h(
      'header',
      { class: 'titre-page' },
      h('h1', { tabindex: -1 }, t('panneau.sources')),
      h('p', { class: 'titre-page-faits' }, h('span', {}, t('sources.nombre', { nombre: retenues.length })), h('span', {}, t('panneau.donnees_du'))),
    ),
    h('div', { class: 'partie' },
      h('label', { class: 'menu' }, h('span', {}, t('sources.filtre')), menu),
      h('ul', { class: 'toutes-les-sources' }, ...retenues.map((s) => ligneSource(s, parSource.get(s.id)!))),
    ),
  );
}
