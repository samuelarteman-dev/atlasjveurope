/** Le panneau d'explications, à trois niveaux : Europe, zone, pays. */
import { h, icone } from '../dom.ts';
import { atlas, pays, sources, zones } from '../donnees.ts';
import { echantillon } from '../moteur/motifs.ts';
import { sourcesDeLaPlanche, type Mesure, type Planche } from '../planches.ts';
import { ecrire, type Route } from '../routeur.ts';
import { estNombre, t, valeur } from '../textes.ts';

const SANS_SOURCE = 'aucune source mobilisée';

export function listeSources(ids: string[]): HTMLElement {
  return h(
    'ul',
    { class: 'sources' },
    ...ids.map((id) => {
      const source = sources.get(id);
      if (!source) return h('li', {}, id);
      return h(
        'li',
        {},
        h(
          'a',
          { href: source.url, target: '_blank', rel: 'noopener noreferrer' },
          h('span', {}, source.titre),
          icone('externe', 15),
          h('span', { class: 'hors-ecran' }, t('accessibilite.nouvel_onglet')),
        ),
        h('span', { class: 'source-details' }, h('span', {}, source.editeur), h('span', {}, source.date)),
      );
    }),
  );
}

function filAriane(route: Route): HTMLElement {
  const europe = { ...route, zone: null, pays: null };
  const zone = route.zone ?? (route.pays ? pays.get(route.pays)!.zone : null);
  const etapes = [
    { texte: t('navigation.fil_europe'), href: ecrire(europe) },
    zone && { texte: zones.get(zone)!.nom, href: ecrire({ ...europe, zone }) },
    route.pays && { texte: pays.get(route.pays)!.nom, href: ecrire(route) },
  ].filter((e) => !!e);
  return h(
    'nav',
    { class: 'fil', 'aria-label': t('accessibilite.fil') },
    h(
      'ol',
      {},
      ...etapes.map((e, i) =>
        h(
          'li',
          {},
          i > 0 && icone('chevron', 14),
          i === etapes.length - 1 ? h('span', { 'aria-current': 'location' }, e.texte) : h('a', { href: e.href }, e.texte),
        ),
      ),
    ),
  );
}

/** Méthode, limites et sources : toujours là, repliées. */
function coulisses(p: Planche): HTMLElement {
  const { carte } = p;
  const bloc = (titre: string, contenu: Node): HTMLElement =>
    h('details', {}, h('summary', {}, h('span', {}, titre), icone('plus', 18)), h('div', { class: 'details-corps' }, contenu));
  return h(
    'div',
    { class: 'coulisses' },
    bloc(t('panneau.methode'), h('p', {}, carte.methode)),
    bloc(t('panneau.limites'), h('p', {}, carte.limites)),
    bloc(t('panneau.sources'), listeSources(sourcesDeLaPlanche(carte))),
    h('p', { class: 'note' }, t('panneau.donnees_du')),
  );
}

function niveauEurope(p: Planche, mesure: Mesure, route: Route): Node[] {
  const { carte } = p;
  return [
    h('h2', { class: 'hors-ecran', tabindex: -1 }, t('navigation.fil_europe')),
    h('p', { class: 'chapeau' }, carte.chapeau),
    h('h3', {}, t('panneau.a_retenir')),
    h('ul', { class: 'a-retenir' }, ...carte.a_retenir.map((point) => h('li', {}, point))),
    h('h3', {}, t('panneau.lecture')),
    h('p', {}, carte.lecture),
    h('h3', {}, t('panneau.par_zone')),
    h('p', { class: 'note' }, t('panneau.invite')),
    h(
      'ul',
      { class: 'liste-zones' },
      ...atlas.zones.map((z) =>
        h(
          'li',
          {},
          h(
            'a',
            { href: ecrire({ ...route, pays: null, zone: z.id }) },
            h('span', {}, z.nom),
            h(
              'span',
              { class: 'bandelette', 'aria-hidden': 'true' },
              ...trier(z.pays, p, mesure).map((iso) => echantillon(mesure.classe(p.lignes.get(iso)!), 14, 18)),
            ),
          ),
        ),
      ),
    ),
  ];
}

/** Du plus grand au plus petit, puis les pays sans valeur, dans l'ordre du fichier. */
function trier(isos: string[], p: Planche, mesure: Mesure): string[] {
  const v = (iso: string): number => {
    const brut = p.lignes.get(iso)![mesure.champ];
    return estNombre(brut) ? Number(brut) : -Infinity;
  };
  return [...isos].sort((a, b) => (v(a) === v(b) ? 0 : v(b) - v(a)));
}

function niveauZone(p: Planche, mesure: Mesure, route: Route): Node[] {
  const zone = zones.get(route.zone!)!;
  return [
    h('h2', { tabindex: -1 }, zone.nom),
    h('p', { class: 'explication' }, p.carte.zones[zone.id]),
    h(
      'ul',
      { class: 'liste-pays' },
      ...trier(zone.pays, p, mesure).map((iso) => {
        const ligne = p.lignes.get(iso)!;
        return h(
          'li',
          {},
          h(
            'a',
            { href: ecrire({ ...route, zone: null, pays: iso }) },
            echantillon(mesure.classe(ligne)),
            h('span', {}, pays.get(iso)!.nom),
            h('span', { class: 'liste-valeur' }, mesure.valeur(ligne)),
          ),
        );
      }),
    ),
  ];
}

function niveauPays(p: Planche, mesure: Mesure, route: Route): Node[] {
  const fiche = pays.get(route.pays!)!;
  const ligne = p.lignes.get(fiche.iso)!;
  const classe = mesure.classe(ligne);
  const chiffree = estNombre(ligne[mesure.champ]);
  const rangee = (colonne: string, brut: string): HTMLElement[] => [
    h('dt', {}, t(`colonnes.${colonne}`)),
    h('dd', {}, valeur(brut, colonne)),
  ];
  const ids = ligne.sources.split('|');
  return [
    h('h2', { tabindex: -1 }, fiche.nom),
    h(
      'div',
      { class: 'valeur-cle' },
      echantillon(classe, 30, 44),
      h('strong', {}, mesure.valeur(ligne)),
      h('span', {}, h('span', {}, t(`colonnes.${mesure.champ}`)), chiffree && h('span', { class: 'note' }, classe.libelle)),
    ),
    h('p', { class: 'explication' }, ligne.explication),
    h('h3', {}, t('panneau.chiffres_cles')),
    h(
      'dl',
      { class: 'chiffres' },
      ...p.chiffres.flatMap((c) => rangee(c, ligne[c])),
      ...rangee('population_2025', fiche.population_2025),
    ),
    h('h3', {}, t('fiabilite.titre')),
    h('p', { class: `fiabilite fiabilite-${ligne.fiabilite.replace(' ', '-')}` }, t(`fiabilite.${ligne.fiabilite}`)),
    h('h3', {}, t('panneau.sources')),
    ids.length === 1 && ids[0] === SANS_SOURCE ? h('p', {}, SANS_SOURCE) : listeSources(ids),
  ];
}

export function panneau(p: Planche, mesure: Mesure, route: Route, remonter: () => void): Node[] {
  const profond = !!(route.pays || route.zone);
  const contenu = route.pays
    ? niveauPays(p, mesure, route)
    : route.zone
      ? niveauZone(p, mesure, route)
      : niveauEurope(p, mesure, route);
  return [
    h(
      'div',
      { class: 'panneau-tete' },
      filAriane(route),
      profond && h('button', { type: 'button', class: 'bouton vers-la-carte', onclick: remonter }, t('outils.voir_carte')),
    ),
    ...contenu,
    ...(profond
      ? [h('a', { class: 'bouton retour', href: ecrire({ ...route, zone: null, pays: null }) }, t('navigation.retour_europe'))]
      : []),
    coulisses(p),
  ];
}

