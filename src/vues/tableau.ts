import { h, icone } from '../dom.ts';
import { csv, pays, zones } from '../donnees.ts';
import type { Ligne } from '../csv.ts';
import { echantillon } from '../moteur/motifs.ts';
import { ecrireCellule, type Mesure, type Planche, type Repere, type Tableau } from '../modele.ts';
import { ecrire, vers, type Route } from '../routeur.ts';
import { estNombre, intitule, t } from '../textes.ts';
import { dessinRepere } from './legende.ts';

/** Le tri survit au changement de pays, et chaque tableau garde le sien. */
const tris = new Map<string, Tableau['tri']>();
/** Des nombres qui sont des années : ils se trient, mais ne s'alignent pas comme des quantités. */
const ANNEES = new Set(['annee', 'depuis', 'fin']);

interface Rangee {
  ligne: Ligne;
  repere?: Repere;
}

/** Les tableaux d'une vue, l'un sous l'autre : ce que montre la carte, puis les pays s'ils n'y sont pas déjà. */
export function tableaux(p: Planche, mesure: Mesure, route: Route, garder: (iso: string, repere?: Repere) => boolean): HTMLElement {
  const plusieurs = mesure.tableaux.length > 1;
  return h(
    'div',
    { class: 'tableau', tabindex: 0, role: 'region', 'aria-label': mesure.tableaux[0].titre },
    ...mesure.tableaux.flatMap((tableau) => [
      plusieurs && h('h2', {}, tableau.titre),
      table(p, mesure, route, tableau, garder),
    ]),
  );
}

function table(p: Planche, mesure: Mesure, route: Route, tableau: Tableau, garder: (iso: string, repere?: Repere) => boolean): HTMLElement {
  const { fichier, titre, colonnes, tri: depart, reperes } = tableau;
  const toutes = csv(fichier).map((ligne, i): Rangee => ({ ligne, repere: reperes?.[i] }));
  const rangees = toutes.filter(({ ligne, repere }) => garder(ligne.iso, repere));

  const estChiffree = (c: string): boolean => !ANNEES.has(c) && toutes.some(({ ligne }) => estNombre(ligne[c] ?? ''));
  const contenu = (ligne: Ligne, c: string): string => {
    if (c === 'zone') return zones.get(pays.get(ligne.iso)!.zone)!.nom;
    // Le fichier des entreprises ne donne que le code du pays.
    if (c === 'pays') return ligne.pays ?? pays.get(ligne.iso)!.nom;
    return c === 'categorie' ? mesure.classe(ligne).libelle : ligne[c];
  };
  const ecrit = (ligne: Ligne, c: string): string => ecrireCellule(p.carte, c, contenu(ligne, c));
  const estLongue = (c: string): boolean => toutes.some(({ ligne }) => ecrit(ligne, c).length > 24);
  const rang = (ligne: Ligne): number => mesure.classes.indexOf(mesure.classe(ligne));
  const longues = new Set(colonnes.filter((c) => c !== 'zone' && !estChiffree(c) && estLongue(c)));
  const corps = h('tbody');
  const entetes = new Map<string, HTMLElement>();

  const comparer = (a: Ligne, b: Ligne, { colonne, croissant }: Tableau['tri']): number => {
    const sens = croissant ? 1 : -1;
    const egalite = ecrit(a, colonnes[0]).localeCompare(ecrit(b, colonnes[0]), 'fr');
    if (colonne === 'categorie') return sens * (rang(a) - rang(b)) || egalite;
    const [x, y] = [contenu(a, colonne), contenu(b, colonne)];
    const [nx, ny] = [estNombre(x), estNombre(y)];
    // Les absences restent en bas, quel que soit le sens du tri.
    if (estChiffree(colonne) && nx !== ny) return nx ? -1 : 1;
    return (nx && ny ? sens * (Number(x) - Number(y)) : sens * x.localeCompare(y, 'fr')) || egalite;
  };

  const premiere = ({ ligne, repere }: Rangee): HTMLElement => {
    const iso = repere?.iso ?? ligne.iso;
    const texte = h('span', {}, ecrit(ligne, colonnes[0]));
    const dessin = repere
      ? repere.part === null && dessinRepere(repere, 24)
      : mesure.teinte && echantillon(mesure.classe(ligne), 16, 22);
    return h(
      'th',
      { scope: 'row', class: longues.has(colonnes[0]) ? 'long' : null },
      // Trois pays du sondage sont hors de l'atlas : ils n'ont pas de fiche à ouvrir.
      pays.has(iso)
        ? h('a', { href: ecrire(vers(route, { pays: iso, repere: repere?.id })) }, dessin, texte)
        : h('span', { class: 'sans-fiche' }, texte),
    );
  };

  const remplir = (): void => {
    const tri = tris.get(fichier) ?? depart;
    for (const [c, th] of entetes) {
      const actif = c === tri.colonne;
      th.setAttribute('aria-sort', actif ? (tri.croissant ? 'ascending' : 'descending') : 'none');
      th.querySelector('.icone')!.replaceWith(icone(actif ? (tri.croissant ? 'croissant' : 'decroissant') : 'tri', 16));
    }
    corps.replaceChildren(
      ...[...rangees]
        .sort((a, b) => comparer(a.ligne, b.ligne, tri))
        .map((rangee) =>
          h(
            'tr',
            { class: rangee.repere ? (rangee.repere.id === route.repere ? 'choisi' : null) : rangee.ligne.iso === route.pays ? 'choisi' : null },
            premiere(rangee),
            ...colonnes
              .slice(1)
              .map((c) => h('td', { class: estChiffree(c) ? 'chiffre' : longues.has(c) ? 'long' : null }, ecrit(rangee.ligne, c))),
          ),
        ),
    );
    if (!rangees.length) corps.append(h('tr', {}, h('td', { colspan: colonnes.length }, t('filtres.aucun'))));
  };

  const tete = h(
    'tr',
    {},
    ...colonnes.map((c) => {
      const libelle = intitule(c, fichier);
      const th = h(
        'th',
        { scope: 'col', class: estChiffree(c) ? 'chiffre' : null },
        h(
          'button',
          {
            type: 'button',
            title: t('outils.trier', { colonne: libelle }),
            onclick: () => {
              const avant = tris.get(fichier) ?? depart;
              tris.set(fichier, { colonne: c, croissant: avant.colonne === c ? !avant.croissant : !estChiffree(c) });
              remplir();
            },
          },
          h('span', {}, libelle),
          icone('tri', 16),
        ),
      );
      entetes.set(c, th);
      return th;
    }),
  );
  remplir();
  return h('table', {}, h('caption', {}, titre), h('thead', {}, tete), corps);
}
