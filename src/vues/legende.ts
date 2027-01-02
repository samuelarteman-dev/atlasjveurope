import { h } from '../dom.ts';
import { echantillon } from '../moteur/motifs.ts';
import type { Mesure, Planche } from '../planches.ts';
import { t } from '../textes.ts';

/** Légende active : un clic sur une classe isole ses pays et affiche leur nombre. */
export function legende(p: Planche, mesure: Mesure, filtre: string | null, filtrer: (id: string | null) => void): HTMLElement {
  return h(
    'ul',
    { class: 'legende', 'aria-label': t('legende.titre') },
    ...mesure.classes.map((classe) => {
      const actif = filtre === classe.id;
      const total = [...p.lignes.values()].filter((l) => mesure.classe(l).id === classe.id).length;
      return h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(actif),
            'aria-label': t('accessibilite.legende_filtre', { libelle: classe.libelle }),
            'data-classe': classe.id,
            onclick: () => filtrer(actif ? null : classe.id),
          },
          echantillon(classe),
          h('span', { class: 'legende-libelle' }, classe.libelle),
          h('span', { class: 'legende-nombre' }, actif ? t('legende.nombre', { nombre: total }) : null),
        ),
      );
    }),
  );
}
