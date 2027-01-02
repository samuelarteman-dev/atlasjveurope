/** Le panneau d'explications, à trois niveaux : Europe, zone, pays. */
import { h, icone } from '../dom.ts';
import { atlas, pays, sources, zones } from '../donnees.ts';
import type { Ligne } from '../csv.ts';
import { echantillon } from '../moteur/motifs.ts';
import { ecrireCellule, type Mesure, type Planche, type Repere } from '../modele.ts';
import { ordonner, sourcesDeLaPlanche } from '../planches.ts';
import { dessinRepere } from './legende.ts';
import { ecrire, ficheDe, sourcesDe, vers, type Route } from '../routeur.ts';
import { accorder, dateLongue, estNombre, t, valeur } from '../textes.ts';

const SANS_SOURCE = 'aucune source mobilisée';

/** Le titre d'une source, avec son lien. */
export const lienSource = (source: Ligne): HTMLElement =>
  h(
    'a',
    { href: source.url, target: '_blank', rel: 'noopener noreferrer' },
    h('span', {}, source.titre),
    icone('externe', 15),
    h('span', { class: 'hors-ecran' }, t('accessibilite.nouvel_onglet')),
  );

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
        lienSource(source),
        h('span', { class: 'source-details' }, h('span', {}, source.editeur), h('span', {}, dateLongue(source.date))),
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
    bloc(t('panneau.sources'), h('div', {}, listeSources(sourcesDeLaPlanche(p)), h('a', { class: 'vers-sources', href: ecrire(sourcesDe(carte.id)) }, t('sources.toutes')))),
    h('p', { class: 'note' }, t('panneau.donnees_du')),
  );
}

export const avertissement = (p: Planche): Node[] =>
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
  const sourcesCitees = [...new Set(regions.flatMap((r) => r.sources))];
  return [
    h('h3', {}, t('panneau.focus_regional')),
    ...sourcesCitees.flatMap((source) => [
      h(
        'ul',
        { class: 'regions' },
        ...regions.filter((r) => r.sources.includes(source)).map((r) =>
          h(
            'li',
            { class: r.id === route.repere ? 'mis-en-avant' : null, 'data-repere': r.id },
            h('h4', {}, r.marqueur.classe && echantillon(r.marqueur.classe, 18, 18), h('span', {}, r.nom), h('span', { class: 'region-valeur' }, r.valeur)),
            h('p', {}, r.explication),
          ),
        ),
      ),
      h('p', { class: 'note' }, t(`fiabilite.${sources.get(source)!.fiabilite}`)),
      listeSources([source]),
    ]),
  ];
}

/** Entreprises, cas, dates ou déplacements d'un pays, chacun avec sa source. */
function listeElements({ titre, reperes }: NonNullable<Planche['elements']>, route: Route): Node[] {
  const siens = reperes.filter((r) => r.isos.includes(route.pays!));
  if (!siens.length) return [];
  return [
    h('h3', {}, titre),
    h(
      'ul',
      { class: 'elements' },
      ...siens.map((r) =>
        h(
          'li',
          { class: r.id === route.repere ? 'mis-en-avant' : null, 'data-repere': r.id },
          dessinRepere(r, 28),
          h('h4', {}, h('span', {}, r.nom), r.etat && h('span', { class: 'element-etat' }, r.etat)),
          h('p', { class: 'element-precisions' }, ...r.precisions!.map((v) => h('span', {}, v))),
          r.explication && h('p', {}, r.explication),
          h(
            'p',
            { class: 'element-source note' },
            ...r.sources.map((id) => {
              const source = sources.get(id)!;
              return h(
                'a',
                { href: source.url, target: '_blank', rel: 'noopener noreferrer' },
                h('span', {}, source.titre),
                h('span', { class: 'hors-ecran' }, t('accessibilite.nouvel_onglet')),
              );
            }),
            h('span', {}, t('fiabilite.courte', { niveau: r.fiabilite })),
          ),
        ),
      ),
    ),
  ];
}

/** Ce que garde le filtre de la carte : les entreprises d'un propriétaire, les cas d'une décennie, les dates d'une année. */
function selection(mesure: Mesure, route: Route): Node[] {
  const option = mesure.choix?.options.find((o) => o.id === route.choix);
  if (!option && !(mesure.frise && route.choix)) return [];
  const gardes = mesure.points!.filter((r) => r.choix === route.choix);
  const compte = mesure.frise ? accorder('comptes.dates', gardes.length) : mesure.compter(gardes.length);
  return [
    h('h3', {}, t('unites.paire', { nom: option?.libelle ?? route.choix!, valeur: compte })),
    h(
      'ul',
      { class: 'liste-pays liste-elements' },
      ...gardes.map((r) =>
        h(
          'li',
          {},
          h(
            'a',
            { href: ecrire(vers(route, { pays: r.iso, repere: r.id })) },
            dessinRepere(r, 28),
            h('span', {}, h('span', {}, r.nom), h('span', { class: 'note' }, r.detail)),
            r.etat && !r.detail?.startsWith(r.etat) && h('span', { class: 'liste-valeur' }, r.etat),
          ),
        ),
      ),
    ),
  ];
}

function niveauEurope(p: Planche, mesure: Mesure, route: Route): Node[] {
  const { carte } = p;
  return [
    h('h2', { class: 'hors-ecran', tabindex: -1 }, t('navigation.fil_europe')),
    h('p', { class: 'chapeau' }, carte.chapeau),
    ...avertissement(p),
    ...selection(mesure, route),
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
            mesure.teinte && h(
              'span',
              { class: 'bandelette', 'aria-hidden': 'true' },
              ...ordonner(z.pays, p, mesure).map((iso) => echantillon(mesure.classe(p.lignes.get(iso)!), 14, 18)),
            ),
            !mesure.teinte && mesure.points && p.elements && h('span', { class: 'note' }, mesure.compter(dansLaZone(p.elements.reperes, z.pays))),
          ),
        ),
      ),
    ),
  ];
}

const dansLaZone = (reperes: Repere[], isos: string[]): number =>
  reperes.filter((r) => r.isos.some((iso) => isos.includes(iso))).length;

function niveauZone(p: Planche, mesure: Mesure, route: Route): Node[] {
  const zone = zones.get(route.zone!)!;
  return [
    h('h2', { tabindex: -1 }, zone.nom),
    h('p', { class: 'explication' }, p.carte.zones[zone.id]),
    ...avertissement(p),
    h(
      'ul',
      { class: `liste-pays${mesure.categories || mesure.enMots ? ' liste-categories' : ''}` },
      ...ordonner(zone.pays, p, mesure).map((iso) => {
        const ligne = p.lignes.get(iso)!;
        return h(
          'li',
          {},
          h(
            'a',
            { href: ecrire(vers(route, { pays: iso })) },
            mesure.teinte && echantillon(mesure.classe(ligne)),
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

/** La réponse de la carte pour un pays, en grand : sa classe, et son chiffre quand il y en a un. */
export function valeurCle(mesure: Mesure, ligne: Ligne): HTMLElement {
  const classe = mesure.classe(ligne);
  // L'unité en toutes lettres est déjà dite par l'intitulé, à côté.
  const grand = mesure.categories ? classe.libelle : mesure.enMots ? mesure.valeur(ligne) : valeur(ligne[mesure.principal], mesure.principal);
  // Sous le grand chiffre : sa précision, ou le nom de sa classe s'il dit autre chose.
  const precision = mesure.detail(ligne) ?? (classe.libelle === grand ? null : classe.libelle);
  return h(
    'div',
    { class: 'valeur-cle' },
    mesure.teinte && echantillon(classe, 30, 44),
    h('strong', { class: /^\d/.test(grand) && !mesure.enMots ? null : 'en-mots' }, grand),
    !mesure.categories && !mesure.enMots &&
      h('span', {}, h('span', {}, t(`colonnes.${mesure.principal}`)), precision && h('span', { class: 'note' }, precision)),
  );
}

export const fiabilite = (ligne: Ligne): HTMLElement =>
  h('p', { class: `fiabilite fiabilite-${ligne.fiabilite.replace(' ', '-')}` }, t(`fiabilite.${ligne.fiabilite}`));

export function sourcesDeLaLigne(ligne: Ligne): HTMLElement {
  const ids = ligne.sources.split('|');
  return ids.length === 1 && ids[0] === SANS_SOURCE ? h('p', {}, SANS_SOURCE) : listeSources(ids);
}

function niveauPays(p: Planche, mesure: Mesure, route: Route): Node[] {
  const fiche = pays.get(route.pays!)!;
  const ligne = p.lignes.get(fiche.iso)!;
  const regions = p.regions.filter((r) => r.iso === fiche.iso);
  const poles = (p.poles ?? []).filter((r) => r.iso === fiche.iso);
  const rangee = (colonne: string, brut: string): HTMLElement[] => [
    h('dt', {}, t(`colonnes.${colonne}`)),
    h('dd', {}, ecrireCellule(p.carte, colonne, brut)),
  ];
  return [
    h('h2', { tabindex: -1 }, fiche.nom),
    valeurCle(mesure, ligne),
    ...jauge(p, ligne),
    h('p', { class: 'explication' }, ligne.explication),
    ...avertissement(p),
    h('a', { class: 'bouton vers-la-fiche', href: ecrire(ficheDe(fiche.iso)) }, t('fiche_pays.ouvrir')),
    ...(p.enumerations ?? []).flatMap((c) => [
      h('h3', {}, t(`colonnes.${c}`)),
      h('ul', { class: 'enumeration' }, ...ligne[c].split(/\s;\s/).map((v) => h('li', {}, valeur(v)))),
    ]),
    h('h3', {}, t('panneau.chiffres_cles')),
    h('dl', { class: 'chiffres' }, ...p.chiffres.flatMap((c) => rangee(c, ligne[c] ?? fiche[c]))),
    ...(p.elements ? listeElements(p.elements, route) : []),
    ...focusRegional(regions, route),
    ...(poles.length ? [h('h3', {}, t('panneau.poles')), listePoles(poles, route)] : []),
    h('h3', {}, t('fiabilite.titre')),
    fiabilite(ligne),
    h('h3', {}, t('panneau.sources')),
    sourcesDeLaLigne(ligne),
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

