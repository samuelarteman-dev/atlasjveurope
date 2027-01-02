import { h, icone } from '../dom.ts';
import { listePays, zones } from '../donnees.ts';
import { sansAccents, t } from '../textes.ts';

const index = listePays.map((p) => ({ iso: p.iso, nom: p.nom, zone: p.zone, cle: sansAccents(p.nom) }));

/** Sans accents ni casse. Les noms qui commencent par la saisie passent devant. */
export function chercher(saisie: string): typeof index {
  const q = sansAccents(saisie);
  if (!q) return [];
  const rang = (cle: string): number => (cle.startsWith(q) ? 0 : cle.includes(` ${q}`) ? 1 : cle.includes(q) ? 2 : 3);
  return index
    .map((p) => ({ p, r: rang(p.cle) }))
    .filter(({ r }) => r < 3)
    .sort((a, b) => a.r - b.r || a.p.nom.localeCompare(b.p.nom, 'fr'))
    .map(({ p }) => p)
    .slice(0, 7);
}

export function recherche(choisir: (iso: string) => void): HTMLElement {
  let resultats: typeof index = [];
  let actif = -1;
  const liste = h('ul', { id: 'recherche-liste', role: 'listbox', 'aria-label': t('recherche.etiquette'), hidden: true });
  const vide = h('p', { class: 'recherche-vide', role: 'status' });
  const champ = h('input', {
    id: 'recherche-champ',
    type: 'text',
    role: 'combobox',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: t('recherche.exemple'),
    'aria-controls': 'recherche-liste',
    'aria-expanded': 'false',
    'aria-autocomplete': 'list',
  });

  const fermer = (): void => {
    liste.hidden = true;
    vide.textContent = '';
    actif = -1;
    champ.setAttribute('aria-expanded', 'false');
    champ.removeAttribute('aria-activedescendant');
  };
  const valider = (iso: string): void => {
    champ.value = '';
    fermer();
    choisir(iso);
  };
  const marquer = (i: number): void => {
    actif = i;
    [...liste.children].forEach((li, j) => li.setAttribute('aria-selected', String(i === j)));
    if (i >= 0) champ.setAttribute('aria-activedescendant', liste.children[i].id);
    else champ.removeAttribute('aria-activedescendant');
  };
  const chercherEtMontrer = (): void => {
    resultats = chercher(champ.value);
    vide.textContent = champ.value.trim() && !resultats.length ? t('recherche.aucun_resultat') : '';
    liste.replaceChildren(
      ...resultats.map((p) =>
        h(
          'li',
          { id: `resultat-${p.iso}`, role: 'option', onpointerdown: (e) => e.preventDefault(), onclick: () => valider(p.iso) },
          h('strong', {}, p.nom),
          h('span', {}, zones.get(p.zone)!.nom),
        ),
      ),
    );
    liste.hidden = !resultats.length;
    champ.setAttribute('aria-expanded', String(!!resultats.length));
    marquer(resultats.length ? 0 : -1);
  };

  champ.addEventListener('input', chercherEtMontrer);
  champ.addEventListener('blur', fermer);
  champ.addEventListener('keydown', (e) => {
    const n = resultats.length;
    if (e.key === 'ArrowDown' && n) marquer((actif + 1) % n);
    else if (e.key === 'ArrowUp' && n) marquer((actif - 1 + n) % n);
    else if (e.key === 'Enter' && resultats[actif] && !liste.hidden) valider(resultats[actif].iso);
    else if (e.key === 'Escape') {
      champ.value = '';
      fermer();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });

  return h(
    'div',
    { class: 'recherche', role: 'search' },
    h('label', { for: 'recherche-champ' }, icone('loupe', 20), h('span', { class: 'hors-ecran' }, t('recherche.etiquette'))),
    champ,
    liste,
    vide,
  );
}
