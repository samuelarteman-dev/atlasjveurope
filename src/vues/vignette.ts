/** Une mini-carte : le même dessin que la planche, avec les mêmes données, sans noms ni gestes. */
import { s } from '../dom.ts';
import { habillage } from '../habillage.ts';
import { Rendu, type Options } from '../moteur/rendu.ts';
import type { Planche } from '../modele.ts';
import { SOMMAIRE } from '../routeur.ts';

/** Dessinée en grand, affichée en petit : les traits et les trames s'affinent avec la carte. */
const CADRES: Record<'europe' | 'pays', Options> = {
  europe: { largeur: 660, hauteur: 590, corps: 14, rayon: 11, petitEcran: false, echelle: 1.1, muette: true },
  pays: { largeur: 440, hauteur: 340, corps: 14, rayon: 11, petitEcran: false, echelle: 1, muette: true },
};

/** La page s'affiche d'abord, puis ses cartes une par une : elle répond tout de suite, même sur un vieux téléphone. */
const file: (() => void)[] = [];

function dessinerSuivante(): void {
  file.shift()?.();
  if (file.length) setTimeout(dessinerSuivante);
}

function plusTard(dessin: () => void): void {
  if (file.push(dessin) === 1) requestAnimationFrame(() => setTimeout(dessinerSuivante));
}

/** Toute l'Europe, ou un pays entouré de ses voisins. Décorative : le texte dit la même chose à côté. */
export function vignette(p: Planche, iso: string | null = null): SVGSVGElement {
  const cadre = CADRES[iso ? 'pays' : 'europe'];
  const svg = s('svg', { class: 'mini-carte', viewBox: `0 0 ${cadre.largeur} ${cadre.hauteur}`, 'aria-hidden': 'true', focusable: 'false' });
  plusTard(() => {
    // Le lecteur est déjà passé à un autre pays.
    if (iso && !svg.isConnected) return;
    const rendu = new Rendu(svg);
    rendu.dimensionner(cadre);
    if (iso) rendu.appliquerTransformation(rendu.cadrerSur(iso));
    rendu.habiller(habillage(p, p.mesures[0], { ...SOMMAIRE, pays: iso }));
  });
  return svg;
}
