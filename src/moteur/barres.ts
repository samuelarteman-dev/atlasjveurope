/** Un sondage en barres : une série par bloc, la même échelle partout, chaque valeur écrite au bout de sa barre. */
import { s } from '../dom.ts';
import type { Sondage } from '../modele.ts';
import { ENCRE } from './motifs.ts';
import { POLICE_TEXTE } from './rendu.ts';

const POLICE_TITRE = "'Bricolage Grotesque Variable', sans-serif";

export function barres({ series }: Sondage, largeur: number, choisi: string | null, e = 1): SVGSVGElement {
  const colonnes = largeur >= 590 * e ? series.length : 1;
  const ecart = 44 * e;
  const bloc = (largeur - ecart * (colonnes - 1)) / colonnes;
  const [corps, rang, tete, nom, chiffre] = [17 * e, 46 * e, 62 * e, 104 * e, 122 * e];
  const maximum = Math.max(...series.flatMap((serie) => serie.lignes.map((l) => l.part ?? 0)));
  const hautBloc = tete + series[0].lignes.length * rang;
  const hauteur = Math.ceil(series.length / colonnes) * (hautBloc + ecart) - ecart + 4 * e;
  const texte = (x: number, y: number, contenu: string, attributs: Record<string, string | number> = {}): SVGElement =>
    s('text', { x, y, 'font-family': POLICE_TEXTE, 'font-size': corps, fill: ENCRE, ...attributs }, contenu);
  return s(
    'svg',
    { class: 'barres', width: largeur, height: hauteur, viewBox: `0 0 ${largeur} ${hauteur}`, role: 'img', 'aria-label': series.map((v) => v.titre).join(', ') },
    ...series.flatMap(({ titre, lignes }, i) => {
      const x = (i % colonnes) * (bloc + ecart);
      const y = Math.floor(i / colonnes) * (hautBloc + ecart);
      const depart = x + nom;
      // Le titre tient sur deux lignes, coupé au milieu de ses mots.
      const mots = titre.split(' ');
      const milieu = Math.ceil(mots.length / 2);
      const moities = [mots.slice(0, milieu).join(' '), mots.slice(milieu).join(' ')];
      return [
        ...moities.map((t, n) => texte(x, y + (18 + n * 23) * e, t, { 'font-family': POLICE_TITRE, 'font-weight': 800, 'font-size': 20 * e })),
        ...lignes.flatMap(({ iso, nom: pays, part, libelle }, n) => {
          const haut = y + tete + n * rang;
          const milieuRang = haut + rang / 2 + corps * 0.34;
          const gras = { 'font-weight': iso === choisi ? 700 : 400 };
          const longueur = part === null ? 0 : (part / maximum) * (bloc - nom - chiffre * 0.55);
          return [
            texte(depart - 12 * e, milieuRang, pays, { 'text-anchor': 'end', ...gras }),
            part !== null && s('rect', { x: depart, y: haut + 9 * e, width: longueur, height: rang - 18 * e, fill: ENCRE }),
            texte(depart + longueur + 9 * e, milieuRang, libelle, { 'font-weight': part === null ? 400 : 700 }),
          ];
        }),
        s('path', { d: `M${depart} ${y + tete}V${y + hautBloc}`, stroke: ENCRE, 'stroke-width': 2 * e }),
      ];
    }),
  );
}
