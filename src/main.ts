import './atlas.css';
import { h } from './dom.ts';
import { atlas, cartes, pays, zones, type Carte } from './donnees.ts';
import { exporterCsv, exporterPng } from './export.ts';
import { motifsCommuns } from './moteur/motifs.ts';
import type { Habillage } from './moteur/rendu.ts';
import { planche, type Mesure, type Planche } from './planches.ts';
import { chargerPolices } from './polices.ts';
import { aller, ecrire, lire, remplacer, vers, type Route } from './routeur.ts';
import { premierePhrase, t, valeur } from './textes.ts';
import { VueCarte } from './vues/carte.ts';
import { cerclesTemoins, legende } from './vues/legende.ts';
import { panneau } from './vues/panneau.ts';
import { recherche } from './vues/recherche.ts';
import { tableau } from './vues/tableau.ts';

const GRAND_ECRAN = '(min-width: 1000px)';

let route: Route = lire(location.hash);
/** Classe de légende isolée. Vaut pour la carte et la mesure en cours, pas pour l'adresse. */
let filtre: string | null = null;

// Ossature, posée une fois

const onglets = h('nav', { class: 'onglets', 'aria-label': t('navigation.cartes') });
const bandeau = h('header', { class: 'bandeau' });
const zoneLegende = h('div', { class: 'zone-legende' });
const zoneCarte = h('div', { class: 'zone-carte', id: 'zone-carte' });
const zoneOutils = h('div', { class: 'outils' });
const zonePanneau = h('section', { class: 'panneau', 'aria-label': t('accessibilite.panneau') });
const annonce = h('p', { class: 'hors-ecran', role: 'status', 'aria-live': 'polite' });
const contenu = h(
  'div',
  { class: 'planche' },
  h('div', { class: 'colonne-carte' }, zoneLegende, zoneCarte, zoneOutils),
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

function habillage(p: Planche, mesure: Mesure): Habillage {
  const zone = route.zone && zones.get(route.zone);
  const classe = (iso: string) => mesure.classe(p.lignes.get(iso)!);
  return {
    classe,
    etiquette: (iso) => mesure.etiquette(p.lignes.get(iso)!),
    attenue: (iso) => (!!zone && !zone.pays.includes(iso)) || (!!filtre && classe(iso).id !== filtre),
    selection: route.pays,
    part: mesure.taille ? (iso) => mesure.taille!.part(p.lignes.get(iso)!) : undefined,
    points: mesure.points,
    pointAttenue: (point) => (!!zone && !zone.pays.includes(point.iso)) || (!!filtre && point.classe?.id !== filtre),
    pointChoisi: route.repere,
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
          href: ecrire({ ...route, carte: c.id, bascule: 0, repere: null }),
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
                  remplacer({ ...route, bascule: i });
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
      { type: 'button', class: 'bouton', onclick: () => void exporterPng(p, mesure, habillage(p, mesure)) },
      t('outils.telecharger_png'),
    ),
    h('button', { type: 'button', class: 'bouton', onclick: () => exporterCsv(p, mesure) }, t('outils.telecharger_csv')),
    lien,
  );
}

function dessinerPlanche(avecPanneau = true): void {
  const carte = cartes.get(route.carte)!;
  const actuelle = courante();
  document.documentElement.style.setProperty('--accent', carte.accent);
  document.title = [route.pays && pays.get(route.pays)!.nom, carte.titre, atlas.titre].filter(Boolean).join(' · ');
  dessinerOnglets();
  dessinerBandeau(carte, actuelle?.p ?? null, actuelle?.mesure ?? null);
  contenu.classList.toggle('en-preparation', !actuelle);

  if (!actuelle) {
    zonePanneau.replaceChildren(
      h('h2', { tabindex: -1 }, t('etats.en_preparation')),
      h('p', { class: 'chapeau' }, carte.chapeau),
    );
    return;
  }

  const { p, mesure } = actuelle;
  zoneLegende.replaceChildren(
    ...legende(p, mesure, filtre, (id) => {
      const classe = mesure.classes.find((c) => c.id === (id ?? filtre))!;
      filtre = id;
      rendreFocus = `.legende [data-classe="${classe.id}"]`;
      dessinerPlanche(false);
      const nombre = [...p.lignes.values()].filter((l) => mesure.classe(l).id === classe.id).length;
      annonce.textContent = id ? t('legende.nombre', { nombre }) : t('navigation.fil_europe');
    }),
  );
  if (route.tableau) zoneCarte.replaceChildren(tableau(p, mesure, route));
  else {
    if (vueCarte.element.parentNode !== zoneCarte) zoneCarte.replaceChildren(vueCarte.element);
    vueCarte.decrire(t('accessibilite.carte', { titre: carte.titre }), carte.a_retenir);
    vueCarte.habiller(habillage(p, mesure));
    dessinerTailles(vueCarte.rayonMax);
  }
  contenu.classList.toggle('vue-tableau', route.tableau);
  dessinerOutils(p, mesure);
  // Isoler une classe ne change rien au panneau : on n'y touche pas, il garde ses volets ouverts.
  if (avecPanneau)
    zonePanneau.replaceChildren(...panneau(p, mesure, route, () => bandeau.scrollIntoView({ block: 'start' })));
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
    zonePanneau.querySelector('.regions .mis-en-avant')?.scrollIntoView({ block: 'nearest' });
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

