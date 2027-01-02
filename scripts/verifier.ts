/**
 * npm run verifier : contrôle les données, puis ouvre l'atlas en mémoire et relit
 * tout ce qu'il affiche. Sort en erreur au premier lot de problèmes, avec leur liste.
 * « npm run verifier -- 3 9 » ne relit que ces cartes-là, pour aller vite en cours de route.
 * Le 0 désigne le reste : sommaire, fiches pays et sources.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { lireCsv, type Ligne } from '../src/csv.ts';

const racine = new URL('../', import.meta.url);
const seulement = process.argv.slice(2).map(Number);
const erreurs: string[] = [];
const exiger = (condition: unknown, message: string): void => {
  if (!condition) erreurs.push(message);
};
function arreterSiErreurs(): void {
  if (!erreurs.length) return;
  console.error(erreurs.slice(0, 60).map((e) => `- ${e}`).join('\n'));
  console.error(`\n${erreurs.length} problème(s).`);
  process.exit(1);
}

// 0. Les fichiers se lisent : bon encodage, bonne ponctuation, autant de cellules que de colonnes.
function lire(chemin: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(new URL(chemin, racine)));
  } catch {
    erreurs.push(`${chemin} : accents illisibles, enregistre le fichier en UTF-8`);
    return '';
  }
}
function lireJson(chemin: string): any {
  const texte = lire(chemin);
  try {
    return texte && JSON.parse(texte);
  } catch (e) {
    const ligne = /line (\d+)/.exec(String(e))?.[1];
    erreurs.push(`${chemin}${ligne ? `, vers la ligne ${ligne}` : ''} : virgule ou guillemet en trop, ou manquant`);
  }
}

const atlas = lireJson('contenu/atlas.json');
const libelles = lireJson('contenu/interface.json');
const fond = lireJson('geo/europe.topojson');
const tables = new Map(
  readdirSync(new URL('data/', racine))
    .filter((f) => f.endsWith('.csv'))
    .map((f) => [f, lireCsv(lire(`data/${f}`))]),
);
for (const [fichier, { colonnes, tailles }] of tables) {
  if (colonnes.length === 1) exiger(!colonnes[0].includes(';'), `data/${fichier} : colonnes séparées par des points-virgules, il faut des virgules`);
  tailles.forEach((n, i) =>
    exiger(
      n === colonnes.length,
      `data/${fichier}, ligne ${i + 2} : ${n} cellules au lieu de ${colonnes.length}. Un texte qui contient une virgule se met entre guillemets droits`,
    ),
  );
}
// Le reste n'aurait pas de sens sur un fichier mal lu.
arreterSiErreurs();

const lignes = (fichier: string): Ligne[] => tables.get(fichier)?.lignes ?? [];
const pays = lignes('pays.csv');
const SANS_SOURCE = 'aucune source mobilisée';

// 1. Les dix fichiers pays ont exactement les codes de pays.csv, et les mêmes noms.
const codes = pays.map((p) => p.iso);
exiger(codes.length === 42 && new Set(codes).size === 42, `pays.csv : 42 codes attendus, ${codes.length} lus`);
for (const carte of atlas.cartes) {
  const table = lignes(carte.fichier_pays);
  const vus = table.map((l) => l.iso);
  for (const iso of codes) {
    const n = vus.filter((v) => v === iso).length;
    exiger(n === 1, `${carte.fichier_pays} : ${iso} présent ${n} fois`);
  }
  for (const l of table) {
    const fiche = pays.find((p) => p.iso === l.iso);
    exiger(fiche, `${carte.fichier_pays} : code inconnu ${l.iso}`);
    exiger(!fiche || fiche.nom === l.pays, `${carte.fichier_pays} : ${l.iso} s'appelle « ${l.pays} », pas « ${fiche?.nom} »`);
  }
}

// 2. Chaque pays existe dans le fond de carte, et dans sa zone.
const formes = new Map(fond.objects.pays.geometries.map((g: any) => [g.properties.iso, g.properties]));
for (const p of pays) {
  exiger(formes.has(p.iso), `Fond de carte : ${p.iso} (${p.nom}) introuvable`);
  const zone = atlas.zones.find((z: any) => z.id === p.zone);
  exiger(zone?.pays.includes(p.iso), `Zones : ${p.iso} absent de « ${p.zone} » dans atlas.json`);
}

// 3. Aucune cellule vide.
for (const [fichier, { colonnes, lignes }] of tables)
  lignes.forEach((l, i) => {
    for (const c of colonnes) exiger(l[c].trim() !== '', `${fichier}, ligne ${i + 2} : cellule « ${c} » vide`);
  });

// 4. Chaque catégorie ou valeur a sa classe de légende.
const ABSENCES: Record<string, string> = { 'hors UE': 'hors_ue', 'donnée absente': 'absent' };
/** La carte 10 écrit un pourcentage dans la cellule et range la classe dans la colonne « niveau ». */
const COLONNE_DE_CLASSE: Record<number, string> = { 10: 'niveau' };
function classesPour(valeur: string, ids: string[]): string[] {
  if (ids.includes(valeur)) return [valeur];
  if (ABSENCES[valeur]) return ids.filter((id) => id === ABSENCES[valeur]);
  const n = Number(valeur);
  if (Number.isNaN(n)) return [];
  const bornes = ids
    .map((id) => /^(\d+)(?:-(\d+)|\+)$/.exec(id))
    .filter((m) => m !== null)
    .map((m) => ({ id: m[0], min: Number(m[1]) }))
    .sort((a, b) => b.min - a.min);
  return bornes.filter((b) => n >= b.min).slice(0, 1).map((b) => b.id);
}
for (const carte of atlas.cartes) {
  const ids = carte.legende.map((c: any) => c.id);
  const colonne = COLONNE_DE_CLASSE[carte.id] ?? carte.champ_couleur;
  const fichier = tables.get(carte.fichier_pays)?.colonnes.includes(colonne) ? carte.fichier_pays : carte.fichier_points;
  exiger(tables.get(fichier)?.colonnes.includes(colonne), `Carte ${carte.id} : colonne « ${colonne} » introuvable`);
  for (const l of lignes(fichier))
    exiger(classesPour(l[colonne], ids).length === 1, `Carte ${carte.id} : « ${l[colonne]} » n'a pas de classe de légende`);
}

// Les couleurs s'écrivent toutes pareil, et le blanc se lit sur chaque « accent ».
const contrasteDuBlanc = (hexa: string): number => {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(hexa.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * v + 0.0722 * b + 0.05);
};
for (const carte of atlas.cartes) {
  for (const { id, couleur } of [{ id: 'accent', couleur: carte.accent }, ...carte.legende])
    exiger(/^#[0-9a-f]{6}$/i.test(couleur), `atlas.json, carte ${carte.id} : la couleur de « ${id} » s'écrit comme #1a2b3c, pas « ${couleur} »`);
  exiger(contrasteDuBlanc(carte.accent) >= 4.5, `atlas.json, carte ${carte.id} : accent ${carte.accent} trop clair, le titre blanc ne s'y lit pas`);
}

// 5. Chaque identifiant de source existe.
const sources = new Set(lignes('sources.csv').map((s) => s.id));
for (const carte of atlas.cartes)
  for (const id of carte.sources) exiger(sources.has(id), `atlas.json, carte ${carte.id} : source inconnue « ${id} »`);
for (const [fichier, { lignes }] of tables)
  if (fichier !== 'sources.csv')
    lignes.forEach((l, i) => {
      for (const id of (l.sources ?? l.source ?? SANS_SOURCE).split('|'))
        exiger(id === SANS_SOURCE || sources.has(id), `${fichier}, ligne ${i + 2} : source inconnue « ${id} »`);
    });

// 6. Typographie : ni tiret cadratin, ni guillemets droits.
const chaines = (noeud: unknown, chemin: string): [string, string][] =>
  typeof noeud === 'string'
    ? [[chemin, noeud]]
    : noeud && typeof noeud === 'object'
      ? Object.entries(noeud).flatMap(([cle, v]) => chaines(v, `${chemin}.${cle}`))
      : [];
const textes = [
  ...chaines(atlas, 'atlas.json'),
  ...chaines(libelles, 'interface.json'),
  ...[...tables].flatMap(([f, { lignes }]) => lignes.flatMap((l, i) => chaines(l, `${f}, ligne ${i + 2}`))),
];
for (const [ou, texte] of textes) exiger(!/[—"]/.test(texte), `${ou} : tiret cadratin ou guillemet droit`);

// 7. Ce qui s'affiche est ce qui est écrit dans les fichiers.
// Sur des données fausses, l'atlas ne s'ouvrirait même pas : on s'arrête aux points 1 à 6.
const { ecrans, releves } = erreurs.length ? { ecrans: 0, releves: 0 } : await relireAtlas();

arreterSiErreurs();
console.log(
  `Tout est bon : ${tables.size} fichiers, ${textes.length} textes, ${ecrans} écrans relus, ${releves} textes affichés comparés.`,
);
process.exit(0);

async function relireAtlas(): Promise<{ ecrans: number; releves: number }> {
  const { window } = new JSDOM('<!doctype html><html lang="fr"><body><div id="atlas"></div></body></html>', {
    url: 'http://localhost/',
    pretendToBeVisual: true,
  });
  // Ce que jsdom n'a pas : mise en page, toile, polices.
  const w = window as any;
  w.HTMLCanvasElement.prototype.getContext = () => ({ measureText: (s: string) => ({ width: s.length * 7 }) });
  w.Element.prototype.scrollIntoView = () => {};
  w.scrollTo = () => {};
  w.matchMedia = () => ({ matches: true, addEventListener() {} });
  w.ResizeObserver = class {
    observe() {}
  };
  const noms = ['window', 'document', 'location', 'history', 'matchMedia', 'ResizeObserver', 'Node', 'Element', 'SVGElement', 'HTMLElement', 'getComputedStyle', 'scrollY', 'scrollTo', 'requestAnimationFrame', 'innerWidth', 'innerHeight'];
  for (const nom of noms) Object.defineProperty(globalThis, nom, { value: w[nom], configurable: true, writable: true });
  (globalThis as any).addEventListener = w.addEventListener.bind(w);
  const document = w.document as Document;

  const serveur = await createServer({
    root: racine.pathname,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  const { planche, planchesPretes } = (await serveur.ssrLoadModule('/src/planches.ts')) as typeof import('../src/planches.ts');
  const { nombre } = (await serveur.ssrLoadModule('/src/textes.ts')) as typeof import('../src/textes.ts');
  await serveur.ssrLoadModule('/src/main.ts');

  const regions = lignes('regions.csv');
  const poles = lignes('carte-02-poles.csv');
  /** Une énumération du fichier, découpée à ses points-virgules. */
  const morceaux = (v: string): string[] => v.split(/\s;\s/);
  /** Ce que le fichier dit, mis en forme ici sans passer par le code de l'atlas. */
  const majuscule = (v: string): string => v[0].toUpperCase() + v.slice(1);
  const dateEcrite = (v: string): string => {
    if (!/^\d{4}-\d{2}/.test(v)) return v;
    const [an, mois, jour] = v.split('-').map(Number);
    const moisAnnee = `${new Date(an, mois - 1, 1).toLocaleDateString('fr-FR', { month: 'long' })} ${an}`;
    return jour ? `${jour === 1 ? '1er' : jour}\u00a0${moisAnnee}` : moisAnnee;
  };
  const motif = (id: string): string => atlas.cartes[6].legende.find((c: any) => c.id === id)?.libelle ?? id;
  const ETATS_DES_STUDIOS: Record<string, string> = {
    contrôle: libelles.etats.controle,
    minoritaire: libelles.etats.part_minoritaire,
    'cession en cours': libelles.etats.cession,
    fermé: libelles.etats.ferme,
    indépendant: 'Indépendant',
  };
  const attendu = (v: string, colonne: string): string => {
    if (colonne === 'motif_principal') return motif(v);
    if (!/^-?\d+(\.\d+)?$/.test(v)) return v;
    if (colonne === 'annee') return v;
    // « 4.0 » reste « 4,0 » : la précision du fichier fait partie de la donnée.
    const ecrit = Number(v).toLocaleString('fr-FR', { minimumFractionDigits: v.split('.')[1]?.length ?? 0 });
    const unite = /^pourcentage|_pct$/.test(colonne) ? '%' : /_meur$/.test(colonne) ? 'M€' : /_keur$/.test(colonne) ? 'k€' : '';
    return unite ? `${ecrit}\u00a0${unite}` : ecrit;
  };

  const permis = new Set(textes.map(([, t]) => t));
  // Une valeur de fichier prend une majuscule quand elle ouvre une ligne : « équipes », « retrait volontaire ».
  for (const [ou, t] of textes) if (ou.startsWith('carte-')) permis.add(majuscule(t));
  for (const l of lignes('sources.csv')) permis.add(dateEcrite(l.date));
  for (const l of lignes('carte-09-mobilisations.csv')) permis.add(dateEcrite(l.date)).add(`${dateEcrite(l.date)}, ${l.ville}`);
  for (const l of lignes('carte-03-studios.csv')) permis.add(`${ETATS_DES_STUDIOS[l.relation]}, ${l.ville}`);
  for (const l of lignes('carte-07-cas.csv')) permis.add(`${l.pays} · ${motif(l.motif)} · ${majuscule(l.statut)}`).add(`${l.annee.slice(0, 3)}0`);
  for (let annee = 1985; annee <= 2026; annee++) permis.add(String(annee));
  // Les deux titres du sondage tiennent sur deux lignes, et le dessin les porte ensemble pour les lecteurs d'écran.
  const titresSondage = [libelles.colonnes.part_deja_partis_pct, libelles.colonnes.part_sur_le_depart_pct] as string[];
  permis.add(titresSondage.join(', '));
  for (const titre of titresSondage) for (const m of titre.matchAll(/ /g)) permis.add(titre.slice(0, m.index)).add(titre.slice(m.index + 1));
  for (const [, t] of textes) if (/\s;\s/.test(t)) for (const m of morceaux(t)) permis.add(m);
  for (const v of poles) permis.add(`${v.pays}, ${v.annee}`);
  // Les cercles témoins de la légende portent des chiffres ronds, qui ne sont dans aucun fichier.
  for (const id of planchesPretes)
    for (const m of planche(id)!.mesures) for (const temoin of m.taille?.temoins ?? []) permis.add(temoin.libelle);
  for (let n = 0; n <= 70; n++) permis.add(String(n));
  for (const [, t] of textes)
    if (/^-?\d+(\.\d+)?$/.test(t)) permis.add(nombre(t)).add(libelles.unites.pourcent.replace('{nombre}', nombre(t)));
  for (const carte of atlas.cartes)
    for (const n of carte.seuils_alternatifs ?? []) permis.add(nombre(n)).add(nombre(n - 1));
  // Un nom de pays peut tenir sur deux lignes d'étiquette.
  for (const p of pays) for (const bout of p.nom.split(/(?<=-)| /)) permis.add(bout);
  for (const p of pays) for (const m of p.nom.matchAll(/[ -]/g)) {
    permis.add(p.nom.slice(0, m.index + (m[0] === '-' ? 1 : 0)));
    permis.add(p.nom.slice(m.index + 1));
  }
  const gabarits = textes
    .filter(([ou, t]) => ou.startsWith('interface.json') && t.includes('{'))
    // Au plus court puis au plus long : « Irlande : UE : pas de règle » se coupe au premier deux-points.
    .flatMap(([, t]) => ['(.+?)', '(.+)'].map((trou) => new RegExp(`^${t.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, trou)}$`, 'u')));
  const connu = (texte: string): boolean =>
    permis.has(texte) ||
    gabarits.some((g) => {
      const m = g.exec(texte);
      return !!m && m.slice(1).every((v) => permis.has(v) || v.split(/ /).every((bout) => permis.has(bout)) || connuSansGabarit(v));
    });
  const connuSansGabarit = (v: string): boolean => gabarits.some((g) => g.exec(v)?.slice(1).every((x) => permis.has(x)));

  let ecrans = 0;
  let releves = 0;
  const visiter = async (ancre: string, attendus: string[]): Promise<void> => {
    w.location.hash = ancre;
    await new Promise((fin) => setTimeout(fin, 0));
    ecrans++;
    const affiches = new Set<string>();
    const marcheur = document.createTreeWalker(document.body, 4);
    for (let n = marcheur.nextNode(); n; n = marcheur.nextNode())
      if (!n.parentElement!.closest('style, script, [role="status"]') && n.nodeValue!.trim()) {
        // « existe-t-elle » est tenu d'un seul bloc dans son titre : c'est le titre entier qui se compare.
        const hote = n.parentElement!.classList.contains('insecable') ? n.parentElement!.parentElement! : n.parentElement!;
        affiches.add(hote.querySelector('.insecable') ? hote.textContent! : n.nodeValue!);
      }
    for (const e of document.querySelectorAll('[aria-label], [title], [placeholder]'))
      for (const a of ['aria-label', 'title', 'placeholder']) if (e.getAttribute(a)) affiches.add(e.getAttribute(a)!);
    releves += affiches.size;
    for (const texte of affiches) if (!connu(texte)) erreurs.push(`${ancre} : texte absent des fichiers « ${texte} »`);
    for (const texte of attendus) if (!affiches.has(texte)) erreurs.push(`${ancre} : il manque « ${texte} »`);
    exiger(w.location.hash === ancre, `${ancre} : adresse réécrite en ${w.location.hash}`);
  };

  /** Une ligne du fichier de points, et ce que l'atlas doit en dire dans la fiche du pays. */
  interface Element {
    iso: string[];
    nom: string;
    dits: string[];
    sources: string[];
    choix: string;
    contour?: boolean;
    marque?: string;
    pointille?: boolean;
    creuse?: boolean;
  }
  const fiabilite = (id: string): string => lignes('sources.csv').find((s) => s.id === id)!.fiabilite;
  const paire = (nom: string, valeur: string): string => libelles.unites.paire.replace('{nom}', nom).replace('{valeur}', valeur);
  const courte = (niveau: string): string => libelles.fiabilite.courte.replace('{niveau}', niveau);
  const ELEMENTS: Record<number, () => Element[]> = {
    3: () =>
      lignes('carte-03-studios.csv').map((l) => ({
        iso: [l.iso],
        nom: l.studio,
        dits: [ETATS_DES_STUDIOS[l.relation], l.proprietaire, l.ville, libelles.unites.depuis.replace('{annee}', l.depuis), l.note, courte(l.fiabilite)],
        sources: [l.source],
        choix: l.proprietaire,
        contour: l.relation === 'minoritaire',
        marque: l.relation === 'cession en cours' ? 'cession' : l.relation === 'fermé' ? 'ferme' : undefined,
      })),
    4: () =>
      lignes('carte-04-mouvements.csv').map((l) => ({
        iso: [l.iso_depart, l.iso_arrivee],
        nom: l.entreprise,
        dits: [l.annee, `${l.ville_depart} vers ${l.ville_arrivee}`, majuscule(l.type), paire(libelles.colonnes.effectif, attendu(l.effectif, '')), l.note, courte(l.fiabilite)],
        sources: [l.source],
        choix: l.entreprise,
        pointille: l.avant_2022 === 'oui',
        creuse: /non précisées?\b/.test(l.note),
      })),
    7: () =>
      lignes('carte-07-cas.csv').map((l) => ({
        iso: [l.iso],
        nom: l.jeu,
        dits: [l.annee, majuscule(l.statut), motif(l.motif), majuscule(l.decideur), l.note, courte(l.fiabilite), ...(/^\d+$/.test(l.fin) ? [libelles.unites.leve_en.replace('{annee}', l.fin)] : [])],
        sources: l.sources.split('|'),
        choix: `${l.annee.slice(0, 3)}0`,
        contour: !l.statut.startsWith('en vigueur'),
        marque: l.statut === 'retrait volontaire' ? 'drapeau' : undefined,
      })),
    9: () =>
      lignes('carte-09-mobilisations.csv').map((l) => ({
        iso: [l.iso],
        nom: l.titre,
        dits: [
          dateEcrite(l.date),
          majuscule(l.type),
          l.ville,
          /^\d+$/.test(l.participants) ? libelles.unites.participants.replace('{nombre}', attendu(l.participants, '')) : paire(libelles.colonnes.participants, l.participants),
          courte(fiabilite(l.source)),
          ...(l.position.startsWith('capitale') ? [majuscule(l.position)] : []),
        ],
        sources: [l.source],
        choix: l.date.slice(0, 4),
        contour: l.position.startsWith('capitale par défaut'),
      })),
  };
  const adresseDe = (id: string): string => lignes('sources.csv').find((s) => s.id === id)!.url;
  const compter = (selecteur: string): number => document.querySelectorAll(selecteur).length;

  if (!seulement.length || seulement.includes(0)) await relireLesPages();

  for (const carte of atlas.cartes) {
    if (seulement.length && !seulement.includes(carte.id)) continue;
    const tronc = [atlas.titre, atlas.avertissement_frontieres, carte.titre, carte.sous_titre, carte.partie];
    const base = `#/carte/${carte.id}`;
    if (!planchesPretes.includes(carte.id)) {
      await visiter(base, [...tronc, carte.chapeau]);
      continue;
    }
    const legende = carte.legende.map((c: any) => c.libelle);
    const avertissement: string | undefined = libelles.avertissements[`carte_${String(carte.id).padStart(2, '0')}`];
    exiger(!avertissement || carte.limites.includes(avertissement), `Carte ${carte.id} : l'avertissement ne reprend pas « limites »`);
    const fond = [...tronc, carte.methode, carte.limites, ...(avertissement ? [avertissement] : [])];
    const p = planche(carte.id)!;
    await visiter(base, [...fond, ...legende, carte.chapeau, carte.lecture, ...carte.a_retenir, ...atlas.zones.map((z: any) => z.nom)]);
    if (p.mesures.length > 1) await visiter(`${base}?bascule=2`, fond);
    if (p.poles) {
      const villes = poles.flatMap((v) => [v.ville, `${v.pays}, ${v.annee}`, libelles.unites.emplois.replace('{nombre}', attendu(v.emplois, ''))]);
      exiger(document.querySelectorAll('.liste-poles li').length === poles.length, `Carte ${carte.id} : ${poles.length} pôles attendus dans la liste`);
      for (const v of villes) exiger(document.querySelector('.liste-poles')?.textContent!.includes(v), `Carte ${carte.id}, pôles : il manque « ${v} »`);
      await visiter(`${base}?bascule=2&vue=tableau`, [...fond, ...poles.map((v) => v.ville)]);
    }
    const elements = ELEMENTS[carte.id]?.() ?? [];
    if (elements.length) {
      // Chaque ligne du fichier est sur la carte, avec le bon signe.
      await visiter(base, []);
      const dessines = [...document.querySelectorAll<SVGGElement>('.zone-carte .point, .zone-carte .flux')];
      exiger(dessines.length === elements.length, `Carte ${carte.id} : ${elements.length} éléments attendus sur la carte, ${dessines.length} dessinés`);
      const points = p.mesures[0].points!;
      if (points.length !== elements.length) {
        // La suite compare ligne à ligne : avec une ligne de moins, elle ne dirait que des bêtises.
        erreurs.push(`Carte ${carte.id} : ${elements.length} lignes dans le fichier, ${points.length} dans l'atlas`);
        continue;
      }
      elements.forEach((e, i) => {
        const r = points[i];
        const ou = `Carte ${carte.id}, « ${e.nom} »`;
        if (!r) return exiger(false, `${ou} : absent de la carte`);
        exiger(r.nom === e.nom, `${ou} : l'ordre des points ne suit pas le fichier`);
        exiger(new Set(points.map((q) => q.id)).size === points.length, `${ou} : deux points ont le même identifiant`);
        exiger(!!r.marqueur.contour === !!e.contour, `${ou} : plein et contour inversés`);
        exiger(r.marqueur.marque === e.marque, `${ou} : marque « ${r.marqueur.marque} », attendu « ${e.marque} »`);
        const trait = dessines.find((d) => d.dataset.repere === r.id)?.querySelector('.trait-flux');
        if (trait) exiger(trait.hasAttribute('stroke-dasharray') === !!e.pointille, `${ou} : pointillé faux`);
        // La pointe est le dernier tracé : blanche quand la source ne donne pas la ville.
        if (trait) exiger((trait.nextElementSibling!.getAttribute('fill') === '#FFFFFF') === e.creuse, `${ou} : pointe creuse ou pleine, l'inverse du fichier`);
        exiger(!trait === (e.pointille === undefined), `${ou} : flèche attendue`);
      });
      if (carte.id === 9)
        exiger(new Set(points.map((r, i) => `${r.marqueur.forme}|${lignes('carte-09-mobilisations.csv')[i].type}`)).size === 6, 'Carte 9 : une forme par type');
      // Chaque filtre garde exactement les lignes du fichier qui lui correspondent.
      const filtres = new Map<string, string[]>();
      elements.forEach((e, i) => filtres.set(points[i].choix!, [...(filtres.get(points[i].choix!) ?? []), e.nom]));
      const { choix, frise } = p.mesures.find((m) => m.choix || m.frise)!;
      exiger(filtres.size === new Set(elements.map((e) => e.choix)).size, `Carte ${carte.id} : filtres confondus`);
      if (choix) exiger(choix.options.length === filtres.size, `Carte ${carte.id} : ${filtres.size} filtres attendus`);
      const valeurs = frise ? Array.from({ length: frise.fin - frise.debut + 1 }, (_, i) => String(frise.debut + i)) : [...filtres.keys()];
      if (frise) exiger(frise.debut === 1985 && frise.fin === 2026, 'Carte 9 : le curseur va de 1985 à 2026');
      for (const v of valeurs) {
        const gardes = filtres.get(v) ?? [];
        await visiter(`${base}?${frise ? 'bascule=2&' : ''}choix=${v}`, [...tronc, ...gardes]);
        exiger(compter('.liste-elements li') === gardes.length, `Carte ${carte.id}, filtre ${v} : ${gardes.length} éléments attendus dans la liste`);
        const visibles = frise ? elements.filter((e) => Number(e.choix) <= Number(v)).length : elements.length;
        exiger(compter('.zone-carte .point, .zone-carte .flux') === visibles, `Carte ${carte.id}, filtre ${v} : ${visibles} éléments attendus sur la carte`);
        const nets = [...document.querySelectorAll('.zone-carte .point, .zone-carte .flux')].filter((d) => Number(d.getAttribute('opacity') ?? 1) === 1).length;
        exiger(nets === gardes.length, `Carte ${carte.id}, filtre ${v} : ${gardes.length} éléments mis en avant attendus, ${nets} trouvés`);
      }
      await visiter(`${base}?vue=tableau`, [...fond, ...elements.map((e) => e.nom)]);
      exiger(compter('.tableau table') === 2, `Carte ${carte.id} : deux tableaux attendus`);
      exiger(compter('.tableau table:first-of-type tbody tr') === elements.length, `Carte ${carte.id} : tableau des points incomplet`);
    }
    if (carte.id === 4) {
      const reponses = lignes('carte-04-sondage.csv');
      await visiter(`${base}?bascule=2`, [...fond, ...reponses.map((l) => l.pays)]);
      const barres = [...document.querySelectorAll('.barres rect')].map((r) => Number(r.getAttribute('width')));
      const parts = ['part_deja_partis_pct', 'part_sur_le_depart_pct'].flatMap((c) => reponses.map((l) => Number(l[c])).filter((n) => !Number.isNaN(n)));
      exiger(barres.length === parts.length, `Sondage : ${parts.length} barres attendues, ${barres.length} dessinées`);
      parts.forEach((n, i) => exiger(Math.abs(barres[i] / barres[0] - n / parts[0]) < 1e-6, `Sondage : la barre ${i + 1} ne suit pas sa valeur`));
      const dits = [...document.querySelectorAll('.barres text')].map((e) => e.textContent);
      for (const l of reponses) for (const c of ['part_deja_partis_pct', 'part_sur_le_depart_pct']) exiger(dits.includes(attendu(l[c], c)), `Sondage : il manque « ${attendu(l[c], c)} » pour ${l.pays}`);
      exiger(document.querySelector(`.sondage a[href="${adresseDe(reponses[0].source)}"]`), 'Sondage : source manquante');
      await visiter(`${base}?bascule=2&vue=tableau`, [...fond, ...reponses.map((l) => l.pays)]);
    }
    if (carte.champ_taille) {
      // La surface suit la valeur : la part du plus grand cercle est le rapport exact des chiffres.
      const chiffres = lignes(carte.fichier_pays).map((l) => Number(l[carte.champ_taille])).filter((n) => n > 0);
      for (const l of lignes(carte.fichier_pays)) {
        const part = p.mesures[0].taille!.part(l);
        const juste = Number(l[carte.champ_taille]) / Math.max(...chiffres);
        exiger(Number.isNaN(juste) ? part === null : Math.abs(part! - juste) < 1e-9, `Carte ${carte.id} : cercle faux pour ${l.pays}`);
      }
    }
    await visiter(`${base}?vue=tableau`, [...fond, ...pays.map((p) => p.nom)]);
    for (const zone of atlas.zones)
      await visiter(`${base}/zone/${zone.id}`, [
        ...fond,
        carte.zones[zone.id],
        ...pays.filter((p) => p.zone === zone.id).map((p) => p.nom),
      ]);
    for (const l of lignes(carte.fichier_pays)) {
      const cites = lignes('sources.csv').filter((s) => l.sources.split('|').includes(s.id));
      await visiter(`${base}/pays/${l.iso}`, [
        ...fond,
        l.pays,
        l.explication,
        libelles.fiabilite[l.fiabilite],
        ...regions.filter((r) => Number(r.carte) === carte.id && r.iso === l.iso).flatMap((r) => [r.nom, r.valeur, r.explication]),
        ...cites.map((s) => s.titre),
      ]);
      const lus = [...document.querySelectorAll('.chiffres dd')].map((dd) => dd.textContent);
      p.chiffres.forEach((c, i) => {
        const dit = attendu(l[c] ?? pays.find((f) => f.iso === l.iso)![c], c);
        // Une absence s'écrit avec une majuscule, comme dans la légende.
        exiger(lus[i] === dit || lus[i] === majuscule(dit), `${base}/pays/${l.iso} : « ${c} » affiche ${lus[i]}, le fichier dit ${dit}`);
      });
      const blocs = [...document.querySelectorAll('.enumeration')].map((ul) => [...ul.children].map((li) => li.textContent!.toLowerCase()));
      (p.enumerations ?? []).forEach((c, i) =>
        exiger(
          blocs[i]?.join('|') === morceaux(l[c]).join('|').toLowerCase(),
          `${base}/pays/${l.iso} : « ${c} » affiche ${blocs[i]}, le fichier dit ${l[c]}`,
        ),
      );
      // Les studios, mouvements, cas et dates du pays : tous là, avec leurs mots, leur source et leur fiabilité.
      const siens = elements.filter((e) => e.iso.includes(l.iso));
      const fiches = [...document.querySelectorAll('.elements li')];
      exiger(fiches.length === siens.length, `${base}/pays/${l.iso} : ${siens.length} éléments liés attendus, ${fiches.length} affichés`);
      siens.forEach((e, i) => {
        const dits = [...(fiches[i]?.querySelectorAll('h4 span, p, p > span') ?? [])].map((n) => n.textContent);
        for (const v of [e.nom, ...e.dits]) exiger(dits.includes(v), `${base}/pays/${l.iso}, « ${e.nom} » : il manque « ${v} »`);
        if (e.creuse !== undefined) exiger((fiches[i]?.querySelector('svg')?.lastElementChild!.getAttribute('fill') === '#FFFFFF') === e.creuse, `${base}/pays/${l.iso}, « ${e.nom} » : la flèche de la fiche n'est pas celle de la carte`);
        for (const id of e.sources) exiger(fiches[i]?.querySelector(`a[href="${adresseDe(id)}"]`), `${base}/pays/${l.iso}, « ${e.nom} » : source ${id} manquante`);
      });
      for (const r of regions.filter((r) => Number(r.carte) === carte.id && r.iso === l.iso)) {
        const source = lignes('sources.csv').find((s) => s.id === r.source)!;
        exiger(
          document.querySelector(`.regions + .note + .sources a[href="${source.url}"]`),
          `${base}/pays/${l.iso} : source manquante pour ${r.nom}`,
        );
      }
      for (const s of cites)
        exiger(document.querySelector(`.panneau > .sources a[href="${s.url}"]`), `${base}/pays/${l.iso} : lien manquant vers ${s.id}`);
    }
  }
  await serveur.close();
  return { ecrans, releves };

  /** Les mini-cartes se dessinent une par une après la page : on attend la dernière. */
  async function attendreVignettes(): Promise<SVGSVGElement[]> {
    const svgs = [...document.querySelectorAll<SVGSVGElement>('.mini-carte')];
    for (let essai = 0; essai < 400 && svgs.some((v) => !v.querySelector('.pays')); essai++) await new Promise((fin) => setTimeout(fin, 25));
    return svgs;
  }

  /** Une mini-carte montre les données : chaque pays a la couleur de sa classe, et chaque ligne du fichier de points est là. */
  function controlerVignette(svg: SVGSVGElement, carte: any, ou: string): void {
    const ids = carte.legende.map((c: any) => c.id);
    const colonne = COLONNE_DE_CLASSE[carte.id] ?? carte.champ_couleur;
    const coloree = tables.get(carte.fichier_pays)!.colonnes.includes(colonne);
    const rvb = (hexa: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hexa.slice(i, i + 2), 16)).join(', ')})`;
    for (const l of lignes(carte.fichier_pays)) {
      const couleur = coloree ? carte.legende.find((c: any) => c.id === classesPour(l[colonne], ids)[0]).couleur : '#FFFFFF';
      const dessinee = svg.querySelector<SVGElement>(`.pays[data-iso="${l.iso}"] .aplat`)?.style.getPropertyValue('fill') ?? 'absente';
      exiger([couleur.toLowerCase(), rvb(couleur)].includes(dessinee.toLowerCase()), `${ou} : ${l.pays} est en ${dessinee}, la légende dit ${couleur}`);
    }
    const attendus = ELEMENTS[carte.id]?.().length ?? regions.filter((r) => Number(r.carte) === carte.id && carte.id !== 1).length;
    exiger(svg.querySelectorAll('.point, .flux').length === attendus, `${ou} : ${attendus} points attendus, ${svg.querySelectorAll('.point, .flux').length} dessinés`);
    exiger(!svg.querySelector('text'), `${ou} : une vignette ne porte aucun nom`);
  }

  /** Le sommaire, les 42 fiches et les sources. */
  async function relireLesPages(): Promise<void> {
    const pied = [atlas.titre, atlas.avertissement_frontieres];
    const liens = (racine: ParentNode, selecteur: string): string[] => [...racine.querySelectorAll(selecteur)].map((a) => a.getAttribute('href')!);

    await visiter('#/', [
      ...pied,
      atlas.sous_titre,
      atlas.introduction,
      ...atlas.parties.map((p: any) => p.nom),
      ...atlas.cartes.flatMap((c: any) => [c.titre, c.sous_titre]),
      ...atlas.zones.map((z: any) => z.nom),
      ...pays.map((p) => p.nom),
    ]);
    const vignettes = await attendreVignettes();
    exiger(vignettes.length === 10, `Sommaire : 10 vignettes attendues, ${vignettes.length} trouvées`);
    atlas.cartes.forEach((c: any, i: number) => vignettes[i] && controlerVignette(vignettes[i], c, `Sommaire, vignette ${c.id}`));
    exiger(liens(document, '.feuille a').join() === atlas.cartes.map((c: any) => `#/carte/${c.id}`).join(), 'Sommaire : liens des vignettes');
    exiger(liens(document, '.index-pays a').sort().join() === codes.map((iso) => `#/pays/${iso}`).sort().join(), 'Sommaire : un lien par pays attendu');

    /** Ce que la fiche met en grand, pour les cartes qui ont un chiffre ou une catégorie par pays. */
    const PRINCIPAL: Record<number, string> = { 2: 'chiffre_affaires_meur', 8: 'pourcentage_seuil', 10: 'part_pct' };
    for (const fiche of pays) {
      const ou = `#/pays/${fiche.iso}`;
      await visiter(ou, [
        ...pied,
        libelles.fiche_pays.titre.replace('{pays}', fiche.nom),
        fiche.zone_nom,
        libelles.fiche_pays.population.replace('{nombre}', attendu(fiche.population_2025, '')),
        fiche.membre_ue === 'oui' ? libelles.fiche_pays.membre_ue : libelles.fiche_pays.hors_ue,
      ]);
      const chapitres = [...document.querySelectorAll('.chapitre')];
      exiger(chapitres.length === 10, `${ou} : 10 cartes attendues, ${chapitres.length} trouvées`);
      atlas.cartes.forEach((carte: any, i: number) => {
        const chapitre = chapitres[i];
        if (!chapitre) return;
        const la = `${ou}, carte ${carte.id}`;
        const l = lignes(carte.fichier_pays).find((l) => l.iso === fiche.iso)!;
        const lu = (selecteur: string): string => chapitre.querySelector(selecteur)?.textContent ?? '';
        exiger(lu('h3 a') === carte.titre, `${la} : titre « ${lu('h3 a')} »`);
        exiger(lu('.explication') === l.explication, `${la} : l'explication n'est pas celle du fichier`);
        exiger(lu('.fiabilite') === libelles.fiabilite[l.fiabilite], `${la} : fiabilité « ${lu('.fiabilite')} »`);
        exiger(liens(chapitre, '.bouton').join() === `#/carte/${carte.id}/pays/${fiche.iso}`, `${la} : lien vers la carte`);
        const grand = PRINCIPAL[carte.id] ? majuscule(attendu(l[PRINCIPAL[carte.id]], PRINCIPAL[carte.id])) : carte.legende.find((c: any) => c.id === l[carte.champ_couleur])?.libelle;
        exiger(!grand || lu('.valeur-cle strong') === grand, `${la} : « ${lu('.valeur-cle strong')} » en grand, le fichier dit « ${grand} »`);
        const adresses = l.sources === SANS_SOURCE ? [] : l.sources.split('|').map(adresseDe);
        exiger(liens(chapitre, '.sources a').join() === adresses.join(), `${la} : sources différentes du fichier`);
        exiger(adresses.length || chapitre.textContent!.includes(SANS_SOURCE), `${la} : l'absence de source n'est pas dite`);
        const mention: string | undefined = libelles.avertissements[`carte_${String(carte.id).padStart(2, '0')}`];
        exiger(!mention || lu('.avertissement') === mention, `${la} : avertissement absent`);
      });
      // Dessiner 420 mini-cartes prendrait des minutes : un grand pays, un minuscule et le plus à l'est suffisent.
      if (['FR', 'MT', 'RU'].includes(fiche.iso)) {
        const cartes = await attendreVignettes();
        atlas.cartes.forEach((c: any, i: number) => cartes[i] && controlerVignette(cartes[i], c, `${ou}, vignette ${c.id}`));
      }
    }

    /** Les sources d'une carte, relues dans tous les fichiers qui la concernent. */
    const citees = (carte: any): Set<string> => {
      const prefixe = `carte-${String(carte.id).padStart(2, '0')}-`;
      const siennes = [...tables].filter(([f]) => f.startsWith(prefixe)).flatMap(([, { lignes }]) => lignes);
      const locales = regions.filter((r) => Number(r.carte) === carte.id);
      return new Set([...carte.sources, ...[...siennes, ...locales].flatMap((l) => (l.sources ?? l.source).split('|'))]);
    };
    const toutes = lignes('sources.csv');
    const estFond = (source: Ligne): boolean => source.nature.startsWith('fond de carte');
    for (const carte of [null, ...atlas.cartes]) {
      const ids = carte && citees(carte);
      const retenues = toutes.filter((l) => !ids || ids.has(l.id) || estFond(l));
      const ou = `#/sources${carte ? `?carte=${carte.id}` : ''}`;
      await visiter(ou, [...pied, libelles.panneau.sources, libelles.sources.nombre.replace('{nombre}', retenues.length)]);
      const rangees = [...document.querySelectorAll('.toutes-les-sources > li')];
      exiger(rangees.length === retenues.length, `${ou} : ${retenues.length} sources attendues, ${rangees.length} affichées`);
      retenues.forEach((l, i) => {
        const dits = [...(rangees[i]?.querySelectorAll('a > span:first-child, .source-details > span, .source-fiabilite') ?? [])].map((n) => n.textContent);
        const voulus = [l.titre, l.editeur, dateEcrite(l.date), l.nature, courte(l.fiabilite)];
        exiger(dits.join('|') === voulus.join('|'), `${ou} : « ${dits.join(' | ')} » au lieu de « ${voulus.join(' | ')} »`);
        exiger(rangees[i]?.querySelector('a')?.getAttribute('href') === l.url, `${ou}, ${l.id} : adresse différente du fichier`);
        const numeros = atlas.cartes.filter((c: any) => citees(c).has(l.id)).map((c: any) => `#/carte/${c.id}`);
        exiger(numeros.length || estFond(l), `sources.csv : ${l.id} ne sert à aucune carte`);
        exiger(rangees[i] && liens(rangees[i], '.source-cartes a').join() === numeros.join(), `${ou}, ${l.id} : cartes affichées différentes des fichiers`);
      });
    }
  }
}
