import './atlas.css';
import { h } from './dom.ts';
import { atlas, cartes, pays, zones, type Carte } from './donnees.ts';
import { exporterCsv, exporterPng } from './export.ts';
import { motifsCommuns } from './moteur/motifs.ts';
import type { Habillage } from './moteur/rendu.ts';
import type { Mesure, Planche, Repere } from './modele.ts';
import { planche } from './planches.ts';
import { chargerPolices } from './polices.ts';
import { aller, ecrire, lire, remplacer, vers, type Route } from './routeur.ts';
import { premierePhrase, t, valeur } from './textes.ts';
import { VueCarte } from './vues/carte.ts';
import { Frise } from './vues/frise.ts';
import { cerclesTemoins, legende } from './vues/legende.ts';
import { panneau } from './vues/panneau.ts';
import { recherche } from './vues/recherche.ts';
import { sondage } from './vues/sondage.ts';
import { tableaux } from './vues/tableau.ts';

const GRAND_ECRAN = '(min-width: 1000px)';

let route: Route = lire(location.hash);
/** Classe de légende isolée. Vaut pour la carte et la mesure en cours, pas pour l'adresse. */
let filtre: string | null = null;

// Ossature, posée une fois

const onglets = h('nav', { class: 'onglets', 'aria-label': t('navigation.cartes') });
const bandeau = h('header', { class: 'bandeau' });
const zoneLegende = h('div', { class: 'zone-legende' });
const zoneCarte = h('div', { class: 'zone-carte', id: 'zone-carte' });
const zoneFrise = h('div', { class: 'zone-frise' });
const zoneOutils = h('div', { class: 'outils' });
const zonePanneau = h('section', { class: 'panneau', 'aria-label': t('accessibilite.panneau') });
const annonce = h('p', { class: 'hors-ecran', role: 'status', 'aria-live': 'polite' });
const contenu = h(
  'div',
  { class: 'planche' },
  h('div', { class: 'colonne-carte' }, zoneLegende, zoneCarte, zoneFrise, zoneOutils),
  zonePanneau,
);

const vueCarte = new VueCarte({
  choisir: (iso, parClavier, repere) => {
    viser = parClavier ? 'titre' : 'panneau';
    aller(vers(route, { pays: iso, repere }));
  },
  revenirEurope: () => {
    if (route.pays || route.zone) aller(vers(route, {}));
  },
  infobulle(iso, repere) {
    const { p, mesure } = courante()!;
    const point = repere && mesure.points?.find((r) => r.id === repere);
    if (point) return { nom: point.nom, valeur: point.valeur, detail: point.detail, phrase: point.explication };
    const ligne = p.lignes.get(iso)!;
    return {
      nom: pays.get(iso)!.nom,
      valeur: mesure.valeur(ligne),
      detail: mesure.detail(ligne),
      phrase: premierePhrase(ligne.explication),
    };
  },
  nommer(iso) {
    const { p, mesure } = courante()!;
    return t('accessibilite.pays_carte', { pays: pays.get(iso)!.nom, valeur: mesure.valeur(p.lignes.get(iso)!) });
  },
  redimensionnee: (rayonMax) => dessinerTailles(rayonMax),
});

/** Où porter l'attention après le prochain changement d'adresse. */
let viser: 'panneau' | 'titre' | null = null;

function monter(): void {
  const titre = h('a', { class: 'titre-atlas', href: ecrire(lire('')) }, atlas.titre);
  const allerAuContenu = h(
    'button',
    { type: 'button', class: 'aller-au-contenu', onclick: () => zonePanneau.querySelector('h2')?.focus() },
    t('accessibilite.aller_au_contenu'),
  );
  document.querySelector('#atlas')!.replaceWith(
    allerAuContenu,
    motifsCommuns(),
    h(
      'div',
      { class: 'entete' },
      titre,
      recherche((iso) => {
        viser = 'panneau';
        aller(vers(route, { pays: iso }));
      }),
    ),
    onglets,
    h('main', {}, bandeau, contenu),
    h(
      'footer',
      { class: 'pied' },
      h('div', {}, h('h2', {}, t('pied.frontieres')), h('p', {}, atlas.avertissement_frontieres)),
      h('ul', {}, h('li', {}, t('pied.credit_fond')), h('li', {}, t('pied.credit_syndicats')), h('li', {}, t('panneau.donnees_du'))),
    ),
    annonce,
  );
}

// Dessin, à chaque changement d'adresse

function courante(): { p: Planche; mesure: Mesure } | null {
  const p = planche(route.carte);
  return p && { p, mesure: p.mesures[route.bascule] ?? p.mesures[0] };
}

/** Le filtre propre à la carte, s'il existe vraiment. Le curseur des années part de la première. */
function choixActif(mesure: Mesure): string | null {
  const { choix, frise } = mesure;
  if (frise) {
    const annee = Number(route.choix);
    return String(annee >= frise.debut && annee <= frise.fin ? annee : frise.debut);
  }
  return choix?.options.some((o) => o.id === route.choix) ? route.choix : null;
}

function habillage(p: Planche, mesure: Mesure): Habillage {
  const zone = route.zone && zones.get(route.zone);
  const classe = (iso: string) => mesure.classe(p.lignes.get(iso)!);
  const choisi = choixActif(mesure);
  /** Un point suit sa propre classe, ou celle de son pays quand il n'en a pas. */
  const horsFiltre = ({ marqueur, iso }: Repere): boolean =>
    !!filtre && (marqueur.classe ?? (mesure.teinte ? classe(iso) : null))?.id !== filtre;
  const horsZone = ({ isos }: Repere): boolean => !!zone && !isos.some((iso) => zone.pays.includes(iso));
  return {
    teinte: mesure.teinte,
    classe,
    etiquette: (iso) => mesure.etiquette(p.lignes.get(iso)!),
    attenue: (iso) => (!!zone && !zone.pays.includes(iso)) || (mesure.teinte && !!filtre && classe(iso).id !== filtre),
    selection: route.pays,
    part: mesure.taille ? (iso) => mesure.taille!.part(p.lignes.get(iso)!) : undefined,
    points: mesure.points,
    pointAttenue: (point) =>
      horsZone(point) ||
      horsFiltre(point) ||
      (!!choisi && point.choix !== choisi) ||
      // Un pays choisi ne garde que ses flèches : trente courbes à la fois ne se suivent pas.
      (!!point.trajet && !!route.pays && !point.isos.includes(route.pays)),
    pointCache: mesure.frise ? (point) => Number(point.choix) > Number(choisi) : undefined,
    pointPale: mesure.frise ? 0.35 : 0.16,
    pointChoisi: route.repere,
    grille: mesure.grille,
    lisere: p.lisere?.isos,
  };
}

/** Les cercles de la légende ont l'échelle exacte de ceux de la carte. */
function dessinerTailles(rayonMax: number): void {
  const mesure = courante()?.mesure;
  const place = zoneLegende.querySelector('.legende-tailles');
  if (!mesure?.taille || !place) return;
  const rayon = mesure.points ? rayonMax * 0.8 : rayonMax;
  place.replaceChildren(h('p', {}, mesure.taille.titre), cerclesTemoins(mesure.taille, rayon));
}

function dessinerOnglets(): void {
  onglets.replaceChildren(
    ...atlas.cartes.map((c) =>
      h(
        'a',
        {
          // Le pays ou la zone choisis suivent le lecteur d'une carte à l'autre.
          href: ecrire({ ...route, carte: c.id, bascule: 0, choix: null, repere: null }),
          style: `--accent:${c.accent}`,
          'aria-current': c.id === route.carte ? 'page' : null,
          title: c.titre,
        },
        h('span', { class: 'onglet-numero' }, String(c.id)),
        h('span', { class: 'onglet-nom' }, t(`onglets.${c.id}`)),
      ),
    ),
  );
  const actif = onglets.querySelector<HTMLElement>('[aria-current]');
  if (actif && onglets.scrollWidth > onglets.clientWidth)
    onglets.scrollLeft = actif.offsetLeft - (onglets.clientWidth - actif.offsetWidth) / 2;
}

function dessinerBandeau(carte: Carte, p: Planche | null, mesure: Mesure | null): void {
  bandeau.replaceChildren(
    h('span', { class: 'bandeau-numero', 'aria-hidden': 'true' }, String(carte.id)),
    h(
      'div',
      { class: 'bandeau-titres' },
      h('p', { class: 'bandeau-partie' }, carte.partie),
      h('h1', {}, carte.titre),
      h('p', { class: 'bandeau-sous-titre' }, carte.sous_titre),
    ),
  );
  if (!p || !mesure) return;
  bandeau.append(
    h(
      'div',
      { class: 'bandeau-vues' },
      p.mesures.length > 1 &&
        h(
          'div',
          { class: 'bascule', role: 'group', 'aria-label': t('legende.mesure') },
          ...p.mesures.map((m, i) =>
            h(
              'button',
              {
                type: 'button',
                'aria-pressed': String(m === mesure),
                onclick: () => {
                  rendreFocus = `.bascule button:nth-child(${i + 1})`;
                  remplacer({ ...route, bascule: i, choix: null });
                },
              },
              m.libelle,
            ),
          ),
        ),
      h(
        'button',
        {
          type: 'button',
          class: 'bouton-vue',
          onclick: () => {
            rendreFocus = '.bouton-vue';
            remplacer({ ...route, tableau: !route.tableau });
          },
        },
        t(route.tableau ? 'outils.voir_carte' : 'outils.voir_tableau'),
      ),
    ),
  );
}

/** Le bouton à refocaliser quand le clic a redessiné sa zone. */
let rendreFocus: string | null = null;

async function copier(texte: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texte);
  } catch {
    // Ouvert d'un double-clic, le fichier n'a pas toujours accès au presse-papiers moderne.
    const champ = h('textarea', { class: 'hors-ecran' });
    champ.value = texte;
    document.body.append(champ);
    champ.select();
    document.execCommand('copy');
    champ.remove();
  }
}

function dessinerOutils(p: Planche, mesure: Mesure): void {
  const lien = h('button', { type: 'button', class: 'bouton' }, t('outils.copier_lien'));
  lien.addEventListener('click', async () => {
    await copier(location.href);
    lien.textContent = t('outils.lien_copie');
    annonce.textContent = t('outils.lien_copie');
    setTimeout(() => (lien.textContent = t('outils.copier_lien')), 2000);
  });
  zoneOutils.replaceChildren(
    h(
      'button',
      { type: 'button', class: 'bouton', onclick: () => void exporterPng(p, mesure, habillage(p, mesure), precision(mesure)) },
      t('outils.telecharger_png'),
    ),
    ...mesure.tableaux.map(({ fichier }, i) =>
      h(
        'button',
        { type: 'button', class: 'bouton', onclick: () => exporterCsv(fichier) },
        t(i ? 'outils.telecharger_csv_pays' : 'outils.telecharger_csv'),
      ),
    ),
    lien,
  );
}

/** Le curseur reste en place quand l'année change : le redessiner couperait le geste en cours. */
let frise: { mesure: Mesure; vue: Frise } | null = null;

function dessinerFrise(mesure: Mesure | null): void {
  if (!mesure?.frise || route.tableau) {
    frise?.vue.arreter();
    frise = null;
    zoneFrise.replaceChildren();
    return;
  }
  if (frise?.mesure !== mesure) {
    frise = {
      mesure,
      vue: new Frise(mesure.frise, mesure.points!, (annee) => remplacer({ ...route, choix: String(annee) })),
    };
    zoneFrise.replaceChildren(frise.vue.element);
  }
  frise.vue.montrer(Number(choixActif(mesure)));
}

const classeDuPays = (p: Planche, mesure: Mesure, iso: string): string => mesure.classe(p.lignes.get(iso)!).id;

/** Ce que l'image exportée doit dire du filtre en cours : « Propriétaire : Tencent », « Année : 2024 ». */
function precision(mesure: Mesure): string | null {
  const choisi = choixActif(mesure);
  if (!choisi) return null;
  const { choix } = mesure;
  return choix
    ? t('unites.paire', { nom: choix.libelle, valeur: choix.options.find((o) => o.id === choisi)!.libelle })
    : t('unites.paire', { nom: t('filtres.annee'), valeur: choisi });
}

/** Combien d'éléments d'une classe la carte montre : des pays, ou les points que le menu laisse passer. */
function compterClasse(p: Planche, mesure: Mesure, id: string): number {
  if (mesure.teinte) return [...p.lignes.values()].filter((l) => mesure.classe(l).id === id).length;
  const choisi = choixActif(mesure);
  return mesure.points!.filter((r) => r.marqueur.classe?.id === id && (!choisi || r.choix === choisi)).length;
}

function dessinerPlanche(avecPanneau = true): void {
  const carte = cartes.get(route.carte)!;
  const actuelle = courante();
  document.documentElement.style.setProperty('--accent', carte.accent);
  document.title = [route.pays && pays.get(route.pays)!.nom, carte.titre, atlas.titre].filter(Boolean).join(' · ');
  dessinerOnglets();
  dessinerBandeau(carte, actuelle?.p ?? null, actuelle?.mesure ?? null);
  contenu.classList.toggle('en-preparation', !actuelle);
  contenu.classList.toggle('sans-legende', !!actuelle?.mesure.sondage);
  contenu.classList.toggle('avec-menu', !!actuelle?.mesure.choix);
  contenu.classList.toggle('avec-frise', !!actuelle?.mesure.frise && !route.tableau);
  dessinerFrise(actuelle?.mesure ?? null);

  if (!actuelle) {
    zonePanneau.replaceChildren(
      h('h2', { tabindex: -1 }, t('etats.en_preparation')),
      h('p', { class: 'chapeau' }, carte.chapeau),
    );
    return;
  }

  const { p, mesure } = actuelle;
  zoneLegende.replaceChildren(
    ...legende(p, mesure, filtre, choixActif(mesure), {
      compter: (classe) => compterClasse(p, mesure, classe.id),
      filtrer(id) {
        rendreFocus = `.legende [data-classe="${id ?? filtre}"]`;
        filtre = id;
        // Un propriétaire n'a qu'une origine : isoler une origine remplace donc le propriétaire choisi.
        if (id && mesure.choix?.exclusif && route.choix) remplacer({ ...route, choix: null });
        else dessinerPlanche(false);
        annonce.textContent = id ? mesure.compter(compterClasse(p, mesure, id)) : t('navigation.fil_europe');
      },
      choisir(id) {
        rendreFocus = '.menu select';
        if (mesure.choix!.exclusif) filtre = null;
        remplacer({ ...route, choix: id });
        annonce.textContent = mesure.compter(mesure.points!.filter((r) => !id || r.choix === id).length);
      },
    }),
  );
  const tenue = habillage(p, mesure);
  if (route.tableau)
    // Le tableau suit les filtres de la carte, pas le niveau de lecture : changer de zone n'y retire rien.
    zoneCarte.replaceChildren(
      tableaux(p, mesure, route, (iso, repere) => {
        const choisi = mesure.frise ? null : choixActif(mesure);
        if (repere) return (!choisi || repere.choix === choisi) && (!filtre || (repere.marqueur.classe?.id ?? classeDuPays(p, mesure, repere.iso)) === filtre);
        return !filtre || !mesure.teinte || classeDuPays(p, mesure, iso) === filtre;
      }),
    );
  else if (mesure.sondage) zoneCarte.replaceChildren(sondage(p, mesure, route.pays));
  else {
    if (vueCarte.element.parentNode !== zoneCarte) zoneCarte.replaceChildren(vueCarte.element);
    vueCarte.decrire(t('accessibilite.carte', { titre: carte.titre }), carte.a_retenir);
    vueCarte.habiller(tenue);
    dessinerTailles(vueCarte.rayonMax);
  }
  contenu.classList.toggle('vue-tableau', route.tableau);
  dessinerOutils(p, mesure);
  // Isoler une classe ne change rien au panneau : on n'y touche pas, il garde ses volets ouverts.
  if (avecPanneau)
    zonePanneau.replaceChildren(...panneau(p, mesure, { ...route, choix: choixActif(mesure) }, () => bandeau.scrollIntoView({ block: 'start' })));
  if (rendreFocus) document.querySelector<HTMLElement>(rendreFocus)?.focus({ preventScroll: true });
  rendreFocus = null;
}

/** Ramène le haut du panneau à l'écran s'il en est sorti. */
function montrerPanneau(): void {
  const haut = zonePanneau.getBoundingClientRect().top;
  const limite = onglets.getBoundingClientRect().bottom;
  const auLarge = matchMedia(GRAND_ECRAN).matches;
  if (haut < limite - 1 && auLarge) zonePanneau.scrollIntoView({ block: 'start' });
  else if (!auLarge && (haut < limite || haut > innerHeight * 0.55)) zonePanneau.scrollIntoView({ block: 'start' });
}

function suivreAdresse(): void {
  const avant = route;
  const dansLePanneau = zonePanneau.contains(document.activeElement);
  route = lire(location.hash);
  if (route.carte !== avant.carte || route.bascule !== avant.bascule) filtre = null;
  // Un retour en arrière peut ramener un propriétaire : il prend la place de la classe isolée.
  else if (route.choix && route.choix !== avant.choix && courante()?.mesure.choix?.exclusif) filtre = null;
  // Ouvrir une fiche ou changer de vue arrête la lecture des années.
  if (frise?.vue.enLecture && (route.pays !== avant.pays || route.zone !== avant.zone)) frise.vue.arreter();
  dessinerPlanche();

  const change = route.pays !== avant.pays || route.zone !== avant.zone || route.repere !== avant.repere;
  if (route.carte !== avant.carte) {
    if (scrollY > bandeau.offsetTop) bandeau.scrollIntoView({ block: 'start' });
    annonce.textContent = cartes.get(route.carte)!.titre;
  } else if (change) {
    if (route.pays) {
      const actuelle = courante();
      annonce.textContent = t('accessibilite.pays_selectionne', { pays: pays.get(route.pays)!.nom });
      if (actuelle) annonce.append(' ', valeur(actuelle.mesure.valeur(actuelle.p.lignes.get(route.pays)!)));
    } else annonce.textContent = route.zone ? zones.get(route.zone)!.nom : t('navigation.fil_europe');
    if (viser || dansLePanneau) montrerPanneau();
    zonePanneau.querySelector('.regions .mis-en-avant, .elements .mis-en-avant')?.scrollIntoView({ block: 'nearest' });
    // Au clavier, la lecture reprend au titre du panneau.
    if (viser === 'titre' || dansLePanneau) zonePanneau.querySelector('h2')?.focus({ preventScroll: true });
  }
  viser = null;
}

addEventListener('hashchange', suivreAdresse);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (filtre) {
    filtre = null;
    dessinerPlanche(false);
  } else if (route.pays || route.zone) aller(vers(route, {}));
});

await chargerPolices();
monter();
if (location.hash !== ecrire(route)) history.replaceState(null, '', ecrire(route));
dessinerPlanche();
document.documentElement.dataset.pret = '';

