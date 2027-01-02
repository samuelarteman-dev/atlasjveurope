import { h, icone } from '../dom.ts';
import { listePays, pays, zones } from '../donnees.ts';
import type { Ligne } from '../csv.ts';
import { echantillon } from '../moteur/motifs.ts';
import type { Mesure, Planche } from '../planches.ts';
import { ecrire, type Route } from '../routeur.ts';
import { estNombre, t, valeur } from '../textes.ts';

interface Tri {
  colonne: string;
  croissant: boolean;
}
/** Le tri survit au changement de pays ou de mesure. */
const tris = new Map<number, Tri>();

export function tableau(p: Planche, mesure: Mesure, route: Route): HTMLElement {
  const colonnes = ['pays', 'zone', ...p.colonnes];
  const estChiffree = (c: string): boolean => [...p.lignes.values()].some((l) => estNombre(l[c] ?? ''));
  const contenu = (ligne: Ligne, c: string): string =>
    c === 'pays' ? pays.get(ligne.iso)!.nom : c === 'zone' ? zones.get(pays.get(ligne.iso)!.zone)!.nom : ligne[c];
  const corps = h('tbody');
  const entetes = new Map<string, HTMLElement>();

  const remplir = (): void => {
    const tri = tris.get(p.carte.id) ?? { colonne: mesure.champ, croissant: false };
    for (const [c, th] of entetes) {
      const actif = c === tri.colonne;
      th.setAttribute('aria-sort', actif ? (tri.croissant ? 'ascending' : 'descending') : 'none');
      th.querySelector('.icone')!.replaceWith(icone(actif ? (tri.croissant ? 'croissant' : 'decroissant') : 'tri', 16));
    }
    const sens = tri.croissant ? 1 : -1;
    const lignes = listePays.map(({ iso }) => p.lignes.get(iso)!);
    lignes.sort((a, b) => {
      const [x, y] = [contenu(a, tri.colonne), contenu(b, tri.colonne)];
      const [nx, ny] = [estNombre(x), estNombre(y)];
      // Les absences restent en bas, quel que soit le sens du tri.
      if (estChiffree(tri.colonne) && nx !== ny) return nx ? -1 : 1;
      return nx && ny ? sens * (Number(x) - Number(y)) : sens * x.localeCompare(y, 'fr');
    });
    corps.replaceChildren(
      ...lignes.map((ligne) =>
        h(
          'tr',
          { class: ligne.iso === route.pays ? 'choisi' : null },
          ...colonnes.map((c) =>
            c === 'pays'
              ? h(
                  'th',
                  { scope: 'row' },
                  h(
                    'a',
                    { href: ecrire({ ...route, zone: null, pays: ligne.iso }) },
                    echantillon(mesure.classe(ligne), 16, 22),
                    h('span', {}, contenu(ligne, c)),
                  ),
                )
              : h('td', { class: estChiffree(c) ? 'chiffre' : null }, valeur(contenu(ligne, c), c)),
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
              const avant = tris.get(p.carte.id) ?? { colonne: mesure.champ, croissant: false };
              tris.set(p.carte.id, {
                colonne: c,
                croissant: avant.colonne === c ? !avant.croissant : !estChiffree(c),
              });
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
  return h(
    'div',
    { class: 'tableau', tabindex: 0, role: 'region', 'aria-label': p.carte.sous_titre },
    h('table', {}, h('caption', {}, p.carte.sous_titre), h('thead', {}, tete), corps),
  );
}
