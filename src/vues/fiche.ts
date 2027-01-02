/** « Finlande en dix cartes » : les dix explications d'un pays à la suite, chacune avec sa carte cadrée sur lui. */
import { h, insecable } from '../dom.ts';
import { atlas, pays } from '../donnees.ts';
import { planche } from '../planches.ts';
import { ecrire, ficheDe, versCarte } from '../routeur.ts';
import { nombre, t } from '../textes.ts';
import { avertissement, fiabilite, sourcesDeLaLigne, valeurCle } from './panneau.ts';
import { vignette } from './vignette.ts';

function chapitre(id: number, iso: string): HTMLElement {
  const p = planche(id)!;
  const ligne = p.lignes.get(iso)!;
  const href = ecrire(versCarte(ficheDe(iso), id));
  return h(
    'li',
    { class: 'chapitre', style: `--accent:${p.carte.accent}` },
    h('div', { class: 'chapitre-carte' }, vignette(p, iso)),
    h(
      'div',
      { class: 'chapitre-texte' },
      h('h3', {}, h('span', { class: 'chapitre-numero', 'aria-hidden': 'true' }, String(id)), h('a', { href }, ...insecable(p.carte.titre))),
      h('p', { class: 'note' }, p.carte.sous_titre),
      valeurCle(p.mesures[0], ligne),
      h('p', { class: 'explication' }, ligne.explication),
      ...avertissement(p),
    ),
    h(
      'div',
      { class: 'chapitre-preuves' },
      fiabilite(ligne),
      sourcesDeLaLigne(ligne),
      h('a', { class: 'bouton', href }, h('span', {}, t('outils.voir_carte')), h('span', { class: 'hors-ecran' }, p.carte.titre)),
    ),
  );
}

export function fichePays(iso: string): HTMLElement {
  const fiche = pays.get(iso)!;
  return h(
    'div',
    { class: 'fiche-pays' },
    h(
      'header',
      { class: 'titre-page' },
      h('h1', { tabindex: -1 }, t('fiche_pays.titre', { pays: fiche.nom })),
      h(
        'p',
        { class: 'titre-page-faits' },
        h('span', {}, fiche.zone_nom),
        h('span', {}, t('fiche_pays.population', { nombre: nombre(fiche.population_2025) })),
        h('span', {}, t(fiche.membre_ue === 'oui' ? 'fiche_pays.membre_ue' : 'fiche_pays.hors_ue')),
      ),
    ),
    ...atlas.parties.map((partie) =>
      h('section', { class: 'partie' }, h('h2', {}, partie.nom), h('ol', {}, ...partie.cartes.map((id) => chapitre(id, iso)))),
    ),
  );
}
