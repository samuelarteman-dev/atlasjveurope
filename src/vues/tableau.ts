import { h, icone } from '../dom.ts';
import { csv, listePays, pays, zones } from '../donnees.ts';
import type { Ligne } from '../csv.ts';
import { echantillon } from '../moteur/motifs.ts';
import type { Mesure, Planche } from '../planches.ts';
import { ecrire, vers, type Route } from '../routeur.ts';
import { estNombre, t, valeur } from '../textes.ts';

interface Tri {
  colonne: string;
  croissant: boolean;
}
/** Le tri survit au changement de pays, et chaque tableau garde le sien. */
const tris = new Map<string, Tri>();

export function tableau(p: Planche, mesure: Mesure, route: Route): HTMLElement {
  const special = mesure.tableau;
  const rangees: Ligne[] = special ? csv(special.fichier) : listePays.map(({ iso }) => p.lignes.get(iso)!);
  const colonnes = special?.colonnes ?? ['pays', 'zone', ...p.colonnes];
  const cle = special?.fichier ?? p.carte.fichier_pays;
  const depart: Tri = { colonne: mesure.categories ? 'categorie' : mesure.principal, croissant: mesure.categories };

  const estChiffree = (c: string): boolean => c !== 'annee' && rangees.some((l) => estNombre(l[c] ?? ''));
  const estLongue = (c: string): boolean => rangees.some((l) => contenu(l, c).length > 24);
  const contenu = (ligne: Ligne, c: string): string => {
    if (c === 'pays') return pays.get(ligne.iso)!.nom;
    if (c === 'zone') return zones.get(pays.get(ligne.iso)!.zone)!.nom;
    return c === 'categorie' ? mesure.classe(ligne).libelle : ligne[c];
  };
  const rang = (ligne: Ligne): number => mesure.classes.indexOf(mesure.classe(ligne));
  const longues = new Set(colonnes.filter((c) => c !== 'zone' && !estChiffree(c) && estLongue(c)));
  const corps = h('tbody');
  const entetes = new Map<string, HTMLElement>();

  const comparer = (a: Ligne, b: Ligne, { colonne, croissant }: Tri): number => {
    const sens = croissant ? 1 : -1;
    if (colonne === 'categorie') return sens * (rang(a) - rang(b)) || contenu(a, 'pays').localeCompare(contenu(b, 'pays'), 'fr');
    const [x, y] = [contenu(a, colonne), contenu(b, colonne)];
    const [nx, ny] = [estNombre(x), estNombre(y)];
    // Les absences restent en bas, quel que soit le sens du tri.
    if (estChiffree(colonne) && nx !== ny) return nx ? -1 : 1;
    return nx && ny ? sens * (Number(x) - Number(y)) : sens * x.localeCompare(y, 'fr');
  };

  const remplir = (): void => {
    const tri = tris.get(cle) ?? depart;
    for (const [c, th] of entetes) {
      const actif = c === tri.colonne;
      th.setAttribute('aria-sort', actif ? (tri.croissant ? 'ascending' : 'descending') : 'none');
      th.querySelector('.icone')!.replaceWith(icone(actif ? (tri.croissant ? 'croissant' : 'decroissant') : 'tri', 16));
    }
    corps.replaceChildren(
      ...[...rangees]
        .sort((a, b) => comparer(a, b, tri))
        .map((ligne) =>
          h(
            'tr',
            { class: ligne.iso === route.pays ? 'choisi' : null },
            ...colonnes.map((c, i) =>
              i === 0
                ? h(
                    'th',
                    { scope: 'row' },
                    h(
                      'a',
                      { href: ecrire(vers(route, { pays: ligne.iso })) },
                      mesure.classes.length > 0 && echantillon(mesure.classe(ligne), 16, 22),
                      h('span', {}, contenu(ligne, c)),
                    ),
                  )
                : h(
                    'td',
                    { class: estChiffree(c) ? 'chiffre' : longues.has(c) ? 'long' : null },
                    valeur(contenu(ligne, c), c),
                  ),
            ),
          ),
        ),
    );
  };

  const tete = h(
    'tr',
    {},
    ...colonnes.map((c) => {
      const libelle = t(`colonnes.${c}`);
      const th = h(
        'th',
        { scope: 'col', class: estChiffree(c) ? 'chiffre' : null },
        h(
          'button',
          {
            type: 'button',
            title: t('outils.trier', { colonne: libelle }),
            onclick: () => {
              const avant = tris.get(cle) ?? depart;
              tris.set(cle, { colonne: c, croissant: avant.colonne === c ? !avant.croissant : !estChiffree(c) });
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
  const titre = special ? mesure.libelle : p.carte.sous_titre;
  return h(
    'div',
    { class: 'tableau', tabindex: 0, role: 'region', 'aria-label': titre },
    h('table', {}, h('caption', {}, titre), h('thead', {}, tete), corps),
  );
}
