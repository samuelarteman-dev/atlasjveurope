/**
 * npm run verifier : contrôle les données, puis ouvre l'atlas en mémoire et relit
 * tout ce qu'il affiche. Sort en erreur au premier lot de problèmes, avec leur liste.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { lireCsv, type Ligne } from '../src/csv.ts';

const racine = new URL('../', import.meta.url);
const lire = (chemin: string): string => readFileSync(new URL(chemin, racine), 'utf8');
const erreurs: string[] = [];
const exiger = (condition: unknown, message: string): void => {
  if (!condition) erreurs.push(message);
};

const atlas = JSON.parse(lire('contenu/atlas.json'));
const libelles = JSON.parse(lire('contenu/interface.json'));
const fond = JSON.parse(lire('geo/europe.topojson'));
const tables = new Map(
  readdirSync(new URL('data/', racine))
    .filter((f) => f.endsWith('.csv'))
    .map((f) => [f, lireCsv(lire(`data/${f}`))]),
);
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

// 3. Aucune cellule vide, aucune rangée bancale.
for (const [fichier, { colonnes, lignes }] of tables)
  lignes.forEach((l, i) => {
    exiger(Object.keys(l).length === colonnes.length, `${fichier}, ligne ${i + 2} : nombre de colonnes`);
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

if (erreurs.length) {
  console.error(erreurs.slice(0, 60).map((e) => `- ${e}`).join('\n'));
  console.error(`\n${erreurs.length} problème(s).`);
  process.exit(1);
}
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
  w.matchMedia = () => ({ matches: true, addEventListener() {} });
  w.ResizeObserver = class {
    observe() {}
  };
  const noms = ['window', 'document', 'location', 'history', 'matchMedia', 'ResizeObserver', 'Node', 'Element', 'SVGElement', 'HTMLElement', 'getComputedStyle', 'scrollY', 'innerWidth', 'innerHeight'];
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
  const attendu = (v: string, colonne: string): string => {
    if (!/^-?\d+(\.\d+)?$/.test(v)) return v;
    if (colonne === 'annee') return v;
    // « 4.0 » reste « 4,0 » : la précision du fichier fait partie de la donnée.
    const ecrit = Number(v).toLocaleString('fr-FR', { minimumFractionDigits: v.split('.')[1]?.length ?? 0 });
    const unite = /^pourcentage|_pct$/.test(colonne) ? '%' : /_meur$/.test(colonne) ? 'M€' : /_keur$/.test(colonne) ? 'k€' : '';
    return unite ? `${ecrit}\u00a0${unite}` : ecrit;
  };

  const permis = new Set(textes.map(([, t]) => t));
  for (const [, t] of textes) if (/\s;\s/.test(t)) for (const m of morceaux(t)) permis.add(m);
  for (const v of poles) permis.add(`${v.pays}, ${v.annee}`);
  // Les cercles témoins de la légende portent des chiffres ronds, qui ne sont dans aucun fichier.
  for (const id of planchesPretes)
    for (const m of planche(id)!.mesures) for (const temoin of m.taille?.temoins ?? []) permis.add(temoin.libelle);
  for (let n = 0; n <= 42; n++) permis.add(String(n));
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
      if (!n.parentElement!.closest('style, script, [role="status"]') && n.nodeValue!.trim()) affiches.add(n.nodeValue!);
    for (const e of document.querySelectorAll('[aria-label], [title], [placeholder]'))
      for (const a of ['aria-label', 'title', 'placeholder']) if (e.getAttribute(a)) affiches.add(e.getAttribute(a)!);
    releves += affiches.size;
    for (const texte of affiches) if (!connu(texte)) erreurs.push(`${ancre} : texte absent des fichiers « ${texte} »`);
    for (const texte of attendus) if (!affiches.has(texte)) erreurs.push(`${ancre} : il manque « ${texte} »`);
    exiger(w.location.hash === ancre, `${ancre} : adresse réécrite en ${w.location.hash}`);
  };

  for (const carte of atlas.cartes) {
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
}
