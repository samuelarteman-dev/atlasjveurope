/** Exports : l'image PNG en 1600 px de large, et le CSV d'origine. */
import { s } from './dom.ts';
import { atlas, csvBrut, sources } from './donnees.ts';
import { BLANC, ENCRE, jeuDeMotifs, trame } from './moteur/motifs.ts';
import { POLICE_TEXTE, rayonMaximal, Rendu, type Habillage } from './moteur/rendu.ts';
import { sourcesDeLaPlanche, type Mesure, type Planche } from './planches.ts';
import { cerclesTemoins } from './vues/legende.ts';
import { feuillePolices } from './polices.ts';
import { t } from './textes.ts';

const LARGEUR = 1600;
const MARGE = 60;
const POLICE_TITRE = "'Bricolage Grotesque Variable', sans-serif";

const nomImage = (p: Planche, mesure: Mesure): string =>
  `atlas-jeu-video-carte-${String(p.carte.id).padStart(2, '0')}-${p.carte.slug}${mesure === p.mesures[0] ? '' : '-vue-2'}.png`;

function telecharger(contenu: Blob, nom: string): void {
  const url = URL.createObjectURL(contenu);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Le fichier d'origine, précédé d'une marque UTF-8 pour que les tableurs lisent les accents. */
export function exporterCsv(p: Planche, mesure: Mesure): void {
  const fichier = mesure.tableau?.fichier ?? p.carte.fichier_pays;
  telecharger(new Blob(['\ufeff', csvBrut(fichier)], { type: 'text/csv;charset=utf-8' }), `atlas-jeu-video-${fichier}`);
}

function couperEnLignes(texte: string, police: string, largeur: number): string[] {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = police;
  const lignes = [''];
  for (const mot of texte.split(' ')) {
    const essai = lignes.at(-1) ? `${lignes.at(-1)} ${mot}` : mot;
    if (ctx.measureText(essai).width <= largeur) lignes[lignes.length - 1] = essai;
    else lignes.push(mot);
  }
  return lignes;
}

const mesurer = (texte: string, police: string): number => {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = police;
  return ctx.measureText(texte).width;
};

export function composerImage(p: Planche, mesure: Mesure, habillage: Habillage): SVGSVGElement {
  const { carte } = p;
  const svg = s('svg', { xmlns: 'http://www.w3.org/2000/svg', width: LARGEUR });
  svg.append(s('style', {}, feuillePolices), s('defs', {}, ...jeuDeMotifs('commun', 1.7)));
  const blocs: SVGElement[] = [];
  const ecrire = (x: number, y: number, corps: number, texte: string, attributs: Record<string, string | number> = {}): void => {
    blocs.push(s('text', { x, y, 'font-family': POLICE_TEXTE, 'font-size': corps, fill: ENCRE, ...attributs }, texte));
  };

  // Bandeau
  const numero = String(carte.id);
  const policeNumero = `800 300px ${POLICE_TITRE}`;
  const xTitre = MARGE + mesurer(numero, policeNumero) + 50;
  const titre = couperEnLignes(carte.titre, `800 76px ${POLICE_TITRE}`, LARGEUR - xTitre - MARGE);
  const hautBandeau = Math.max(250, 130 + titre.length * 82);
  blocs.push(s('rect', { width: LARGEUR, height: hautBandeau, fill: carte.accent }));
  ecrire(MARGE - 8, hautBandeau - 20, 300, numero, { 'font-family': POLICE_TITRE, 'font-weight': 800, fill: BLANC });
  titre.forEach((l, i) =>
    ecrire(xTitre, 108 + i * 82, 76, l, { 'font-family': POLICE_TITRE, 'font-weight': 800, fill: BLANC }),
  );
  ecrire(xTitre, 108 + titre.length * 82 - 24, 34, carte.sous_titre, { fill: BLANC });

  // Carte, toujours cadrée sur l'Europe entière
  const hautCarte = 1230;
  const rendu = new Rendu(s('svg', { x: 0, y: hautBandeau, width: LARGEUR, height: hautCarte }));
  rendu.dimensionner({ largeur: LARGEUR, hauteur: hautCarte, corps: 23, rayon: 19, petitEcran: false, echelle: 1.7 });
  rendu.habiller(habillage);
  blocs.push(rendu.svg);

  // Légende
  let y = hautBandeau + hautCarte + 62;
  if (mesure.libelle) ecrire(MARGE, y, 30, mesure.libelle, { 'font-weight': 700 });
  else y -= 48;
  y += 30;
  let x = MARGE;
  for (const classe of mesure.classes) {
    const largeur = 54 + mesurer(classe.libelle, `400 26px ${POLICE_TEXTE}`) + 44;
    if (x + largeur - 44 > LARGEUR - MARGE) {
      x = MARGE;
      y += 52;
    }
    const motif = trame(classe, 'commun');
    blocs.push(s('rect', { x, y, width: 40, height: 34, fill: classe.couleur }));
    if (motif) blocs.push(s('rect', { x, y, width: 40, height: 34, fill: motif }));
    ecrire(x + 54, y + 26, 26, classe.libelle);
    x += largeur;
  }
  if (mesure.classes.length) y += 52;
  x = MARGE;
  const signe = (forme: SVGElement, libelle: string): void => {
    blocs.push(forme);
    ecrire(x + 54, y + 26, 26, libelle);
    x += 54 + mesurer(libelle, `400 26px ${POLICE_TEXTE}`) + 44;
  };
  if (p.lisere)
    signe(s('rect', { x: x + 2, y: y + 2, width: 36, height: 30, fill: BLANC, stroke: ENCRE, 'stroke-width': 5 }), p.lisere.libelle);
  if (p.regions.length && mesure.points)
    signe(s('circle', { cx: x + 20, cy: y + 17, r: 13.6, fill: BLANC, stroke: ENCRE, 'stroke-width': 2.7 }), t('legende.points_regions'));
  if (x > MARGE) y += 52;
  if (mesure.taille) {
    const temoins = cerclesTemoins(mesure.taille, rayonMaximal(LARGEUR, hautCarte) * (mesure.points ? 0.8 : 1), 26, POLICE_TEXTE);
    temoins.setAttribute('x', String(MARGE));
    temoins.setAttribute('y', String(y + 4));
    blocs.push(temoins);
    ecrire(MARGE + Number(temoins.getAttribute('width')) + 20, y + Number(temoins.getAttribute('height')) / 2 + 10, 26, mesure.taille.titre, { 'font-weight': 700 });
    y += Number(temoins.getAttribute('height')) + 22;
  }
  if (p.avertissement) {
    ecrire(MARGE, y + 26, 26, p.avertissement, { 'font-weight': 700 });
    y += 52;
  }

  // Sources, date, origine
  y += 40;
  blocs.push(s('path', { d: `M${MARGE} ${y - 32}H${LARGEUR - MARGE}`, stroke: ENCRE, 'stroke-width': 3 }));
  const liste = sourcesDeLaPlanche(p)
    .map((id) => sources.get(id)!)
    .map((source) => `${source.titre}, ${source.editeur}`)
    .join(' ; ');
  for (const l of couperEnLignes(t('export.sources', { liste }), `400 22px ${POLICE_TEXTE}`, LARGEUR - 2 * MARGE)) {
    ecrire(MARGE, (y += 30) - 24, 22, l);
  }
  y += 24;
  ecrire(MARGE, y, 22, `${t('panneau.donnees_du')}. ${t('pied.credit_fond')}.`);
  ecrire(LARGEUR - MARGE, y, 26, atlas.titre, {
    'font-family': POLICE_TITRE,
    'font-weight': 800,
    'text-anchor': 'end',
  });

  const hauteur = y + 44;
  svg.setAttribute('height', String(hauteur));
  svg.setAttribute('viewBox', `0 0 ${LARGEUR} ${hauteur}`);
  svg.append(s('rect', { width: LARGEUR, height: hauteur, fill: BLANC }), ...blocs);
  return svg;
}

export async function exporterPng(p: Planche, mesure: Mesure, habillage: Habillage): Promise<void> {
  const svg = composerImage(p, mesure, habillage);
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' }),
  );
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const toile = document.createElement('canvas');
    toile.width = LARGEUR;
    toile.height = Number(svg.getAttribute('height'));
    const ctx = toile.getContext('2d')!;
    // Safari charge les polices d'un SVG après le premier dessin : on dessine deux fois.
    ctx.drawImage(image, 0, 0);
    await new Promise((fin) => setTimeout(fin, 60));
    ctx.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>((fin) => toile.toBlob(fin, 'image/png'));
    if (blob) telecharger(blob, nomImage(p, mesure));
  } finally {
    URL.revokeObjectURL(url);
  }
}
