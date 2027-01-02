/** Polices intégrées au fichier : woff2 seulement, et les seuls alphabets utiles. */
import atk400 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff2?inline';
import atk700 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff2?inline';
import atkExt400 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-ext-400-normal.woff2?inline';
import atkExt700 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-ext-700-normal.woff2?inline';
import bricolage from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?inline';
import bricolageExt from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-ext-wght-normal.woff2?inline';

const LATIN_ETENDU = 'U+0100-0130,U+0132-0151,U+0154-017F,U+0218-021B';
const face = (famille: string, graisse: string, url: string, plage?: string): string =>
  `@font-face{font-family:'${famille}';font-style:normal;font-weight:${graisse};src:url(${url}) format('woff2')${plage ? `;unicode-range:${plage}` : ''}}`;

/** La même feuille sert à la page et à l'image exportée. */
export const feuillePolices = [
  face('Atkinson Hyperlegible', '400', atk400),
  face('Atkinson Hyperlegible', '700', atk700),
  face('Atkinson Hyperlegible', '400', atkExt400, LATIN_ETENDU),
  face('Atkinson Hyperlegible', '700', atkExt700, LATIN_ETENDU),
  face('Bricolage Grotesque Variable', '200 800', bricolage),
  face('Bricolage Grotesque Variable', '200 800', bricolageExt, LATIN_ETENDU),
].join('\n');

export async function chargerPolices(): Promise<void> {
  const feuille = document.createElement('style');
  feuille.textContent = feuillePolices;
  document.head.append(feuille);
  // Les étiquettes se placent selon leur largeur : il faut les vraies polices avant de dessiner.
  await Promise.all(
    ["400 16px 'Atkinson Hyperlegible'", "700 16px 'Atkinson Hyperlegible'", "800 16px 'Bricolage Grotesque Variable'"].map(
      (p) => document.fonts?.load(p),
    ),
  );
}
