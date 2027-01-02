/** Le panneau d'explications, à trois niveaux : Europe, zone, pays. */
import { h, icone } from '../dom.ts';
import { atlas, pays, sources, zones } from '../donnees.ts';
import type { Ligne } from '../csv.ts';
import { echantillon } from '../moteur/motifs.ts';
import { ordonner, sourcesDeLaPlanche, type Mesure, type Planche, type Repere } from '../planches.ts';
import { ecrire, vers, type Route } from '../routeur.ts';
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
  const zone = route.zone ?? (route.pays ? pays.get(route.pays)!.zone : null);
  const etapes = [
    { texte: t('navigation.fil_europe'), href: ecrire(vers(route, {})) },
    zone && { texte: zones.get(zone)!.nom, href: ecrire(vers(route, { zone })) },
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
    bloc(t('panneau.sources'), listeSources(sourcesDeLaPlanche(p))),
    h('p', { class: 'note' }, t('panneau.donnees_du')),
  );
}

const avertissement = (p: Planche): Node[] =>
  p.avertissement ? [h('p', { class: 'avertissement' }, p.avertissement)] : [];

/** Les pôles sont des villes : un clic mène à leur pays. */
function listePoles(poles: Repere[], route: Route): HTMLElement {
  return h(
    'ol',
    { class: 'liste-pays liste-poles' },
    ...poles.map((pole) =>
      h(
        'li',
        { class: pole.id === route.repere ? 'mis-en-avant' : null },
        h(
          'a',
          { href: ecrire(vers(route, { pays: pole.iso, repere: pole.id })) },
          h('span', {}, h('span', {}, pole.nom), h('span', { class: 'note' }, pole.detail)),
          h('span', { class: 'liste-valeur' }, pole.valeur),
        ),
      ),
    ),
  );
}

/** Les focus régionaux d'un pays. Fiabilité et source sont dites une fois quand les régions les partagent. */
function focusRegional(regions: Repere[], route: Route): Node[] {
  if (!regions.length) return [];
  const sourcesCitees = [...new Set(regions.map((r) => r.source))];
  return [
    h('h3', {}, t('panneau.focus_regional')),
    ...sourcesCitees.flatMap((source) => [
      h(
        'ul',
        { class: 'regions' },
        ...regions.filter((r) => r.source === source).map((r) =>
          h(
            'li',
            { class: r.id === route.repere ? 'mis-en-avant' : null, 'data-repere': r.id },
            h('h4', {}, r.classe && echantillon(r.classe, 18, 18), h('span', {}, r.nom), h('span', { class: 'region-valeur' }, r.valeur)),
            h('p', {}, r.explication),
          ),
        ),
      ),
      h('p', { class: 'note' }, t(`fiabilite.${sources.get(source)!.fiabilite}`)),
      listeSources([source]),
    ]),
  ];
}

function niveauEurope(p: Planche, mesure: Mesure, route: Route): Node[] {
  const { carte } = p;
  return [
    h('h2', { class: 'hors-ecran', tabindex: -1 }, t('navigation.fil_europe')),
    h('p', { class: 'chapeau' }, carte.chapeau),
    ...avertissement(p),
    h('h3', {}, t('panneau.a_retenir')),
    h('ul', { class: 'a-retenir' }, ...carte.a_retenir.map((point) => h('li', {}, point))),
    h('h3', {}, t('panneau.lecture')),
    h('p', {}, carte.lecture),
    ...(mesure.points && mesure.points === p.poles ? [h('h3', {}, mesure.libelle), listePoles(p.poles, route)] : []),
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
            { href: ecrire(vers(route, { zone: z.id })) },
            h('span', {}, z.nom),
            mesure.classes.length > 0 && h(
              'span',
              { class: 'bandelette', 'aria-hidden': 'true' },
              ...ordonner(z.pays, p, mesure).map((iso) => echantillon(mesure.classe(p.lignes.get(iso)!), 14, 18)),
            ),
          ),
        ),
      ),
    ),
  ];
}

function niveauZone(p: Planche, mesure: Mesure, route: Route): Node[] {
  const zone = zones.get(route.zone!)!;
  return [
    h('h2', { tabindex: -1 }, zone.nom),
    h('p', { class: 'explication' }, p.carte.zones[zone.id]),
    ...avertissement(p),
    h(
      'ul',
      { class: `liste-pays${mesure.categories ? ' liste-categories' : ''}` },
      ...ordonner(zone.pays, p, mesure).map((iso) => {
        const ligne = p.lignes.get(iso)!;
        return h(
          'li',
          {},
          h(
            'a',
            { href: ecrire(vers(route, { pays: iso })) },
            mesure.classes.length > 0 && echantillon(mesure.classe(ligne)),
            h('span', {}, h('span', {}, pays.get(iso)!.nom), h('span', { class: 'note' }, mesure.detail(ligne))),
            h('span', { class: 'liste-valeur' }, mesure.valeur(ligne)),
          ),
        );
      }),
    ),
  ];
}

/** Une barre de 0 à 100 %, et le plancher marqué dessus. */
function jauge(p: Planche, ligne: Ligne): Node[] {
  if (!p.jauge || !estNombre(ligne[p.jauge.champ])) return [];
  return [
    h(
      'div',
      { class: 'jauge', 'aria-hidden': 'true' },
      h('span', { class: 'jauge-barre', style: `width:${ligne[p.jauge.champ]}%` }),
      h('span', { class: 'jauge-seuil', style: `left:${p.jauge.seuil}%` }),
    ),
    h('p', { class: 'note jauge-note' }, t('legende.seuil_plancher', { seuil: valeur(String(p.jauge.seuil), p.jauge.champ) })),
  ];
}

function niveauPays(p: Planche, mesure: Mesure, route: Route): Node[] {
  const fiche = pays.get(route.pays!)!;
  const ligne = p.lignes.get(fiche.iso)!;
  const classe = mesure.classe(ligne);
  // L'unité en toutes lettres est déjà dite par l'intitulé, à côté.
  const grand = mesure.categories ? classe.libelle : valeur(ligne[mesure.principal], mesure.principal);
  // Sous le grand chiffre : sa précision, ou le nom de sa classe s'il dit autre chose.
  const precision = mesure.detail(ligne) ?? (classe.libelle === grand ? null : classe.libelle);
  const regions = p.regions.filter((r) => r.iso === fiche.iso);
  const poles = (p.poles ?? []).filter((r) => r.iso === fiche.iso);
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
      mesure.classes.length > 0 && echantillon(classe, 30, 44),
      h('strong', { class: /^\d/.test(grand) ? null : 'en-mots' }, grand),
      !mesure.categories &&
        h('span', {}, h('span', {}, t(`colonnes.${mesure.principal}`)), precision && h('span', { class: 'note' }, precision)),
    ),
    ...jauge(p, ligne),
    h('p', { class: 'explication' }, ligne.explication),
    ...avertissement(p),
    ...(p.enumerations ?? []).flatMap((c) => [
      h('h3', {}, t(`colonnes.${c}`)),
      h('ul', { class: 'enumeration' }, ...ligne[c].split(/\s;\s/).map((v) => h('li', {}, valeur(v)))),
    ]),
    h('h3', {}, t('panneau.chiffres_cles')),
    h('dl', { class: 'chiffres' }, ...p.chiffres.flatMap((c) => rangee(c, ligne[c] ?? fiche[c]))),
    ...focusRegional(regions, route),
    ...(poles.length ? [h('h3', {}, t('panneau.poles')), listePoles(poles, route)] : []),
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
      ? [h('a', { class: 'bouton retour', href: ecrire(vers(route, {})) }, t('navigation.retour_europe'))]
      : []),
    coulisses(p),
  ];
}

