import './atlas.css';
import { h, icone, insecable } from './dom.ts';
import { atlas, cartes, pays, zones, type Carte } from './donnees.ts';
import { exporterCsv, exporterPng } from './export.ts';
import { choixActif, habillage } from './habillage.ts';
import { motifsCommuns } from './moteur/motifs.ts';
import type { Mesure, Planche } from './modele.ts';
import { planche } from './planches.ts';
import { chargerPolices } from './polices.ts';
import { aller, ecrire, ficheDe, lire, remplacer, SOMMAIRE, sourcesDe, vers, versCarte, type Route } from './routeur.ts';
import { premierePhrase, t, valeur } from './textes.ts';
import { bibliographie } from './vues/bibliographie.ts';
import { VueCarte } from './vues/carte.ts';
import { fichePays } from './vues/fiche.ts';
import { Frise } from './vues/frise.ts';
import { cerclesTemoins, legende } from './vues/legende.ts';
import { panneau } from './vues/panneau.ts';
import { recherche } from './vues/recherche.ts';
import { sommaire } from './vues/sommaire.ts';
import { sondage } from './vues/sondage.ts';
import { tableaux } from './vues/tableau.ts';

const GRAND_ECRAN = '(min-width: 1000px)';

let route: Route = lire(location.hash);
/** Classe de légende isolée. Vaut pour la carte et la mesure en cours, pas pour l'adresse. */
let filtre: string | null = null;

// Ossature, posée une fois

const titreAtlas = h('a', { class: 'titre-atlas', href: ecrire(SOMMAIRE) });
const lienSommaire = h('a', { href: ecrire(SOMMAIRE) }, t('navigation.sommaire'));
const lienSources = h('a', { class: 'lien-sources', href: ecrire(sourcesDe()) }, t('panneau.sources'));
/** Les dix intercalaires restent en place d'une page à l'autre : seule leur adresse change. */
const intercalaires = atlas.cartes.map((c) =>
  h(
    'a',
    { style: `--accent:${c.accent}`, title: c.titre },
    h('span', { class: 'onglet-numero' }, String(c.id)),
    h('span', { class: 'onglet-nom' }, t(`onglets.${c.id}`)),
  ),
);
const onglets = h('nav', { class: 'onglets', 'aria-label': t('navigation.cartes') }, ...intercalaires);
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
const voisines = h('nav', { class: 'voisines', 'aria-label': t('navigation.voisines') });
const pagePlanche = h('div', {}, bandeau, contenu, voisines);
const contenuPrincipal = h('main', {});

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
  const allerAuContenu = h(
    'button',
    {
      type: 'button',
      class: 'aller-au-contenu',
      onclick: () => (route.page === 'carte' ? zonePanneau.querySelector('h2') : contenuPrincipal.querySelector('h1'))?.focus(),
    },
    t('accessibilite.aller_au_contenu'),
  );
  document.querySelector('#atlas')!.replaceWith(
    allerAuContenu,
    motifsCommuns(),
    h(
      'header',
      { class: 'entete' },
      titreAtlas,
      h('div', { class: 'entete-outils' },
        h('nav', { class: 'entete-pages', 'aria-label': t('navigation.pages') }, lienSommaire, lienSources),
        // Sur une planche, la recherche garde la carte. Ailleurs, elle ouvre la fiche du pays.
        recherche((iso) => {
          viser = 'panneau';
          aller(route.page === 'carte' ? vers(route, { pays: iso }) : ficheDe(iso));
        }),
      ),
    ),
    onglets,
    contenuPrincipal,
    h(
      'footer',
      { class: 'pied' },
      h('div', {}, h('h2', {}, t('pied.frontieres')), h('p', {}, atlas.avertissement_frontieres)),
      h(
        'ul',
        {},
        h('li', {}, t('pied.credit_fond')),
        h('li', {}, t('pied.credit_syndicats')),
        h('li', {}, t('panneau.donnees_du')),
        h('li', {}, h('a', { href: ecrire(sourcesDe()) }, t('sources.toutes'))),
      ),
    ),
    annonce,
  );
}

// Dessin, à chaque changement d'adresse

function courante(): { p: Planche; mesure: Mesure } | null {
  const p = route.page === 'carte' ? planche(route.carte) : null;
  return p && { p, mesure: p.mesures[route.bascule] ?? p.mesures[0] };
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
  atlas.cartes.forEach((c, i) => {
    const actif = route.page === 'carte' && c.id === route.carte;
    intercalaires[i].href = ecrire(versCarte(route, c.id));
    if (actif) intercalaires[i].setAttribute('aria-current', 'page');
    else intercalaires[i].removeAttribute('aria-current');
  });
  for (const [lien, page] of [[lienSommaire, 'sommaire'], [lienSources, 'sources']] as const)
    if (route.page === page) lien.setAttribute('aria-current', 'page');
    else lien.removeAttribute('aria-current');
  // Le sommaire porte déjà le titre en grand.
  titreAtlas.textContent = route.page === 'sommaire' ? atlas.sous_titre : atlas.titre;
  const actif = onglets.querySelector<HTMLElement>('[aria-current]');
  if (actif && onglets.scrollWidth > onglets.clientWidth)
    onglets.scrollLeft = actif.offsetLeft - (onglets.clientWidth - actif.offsetWidth) / 2;
}

/** En bas de planche : tourner la page, avec le même pays. Avant la première carte et après la dernière, le sommaire. */
function dessinerVoisines(carte: Carte): void {
  const lien = (pas: -1 | 1): HTMLElement => {
    const voisine = cartes.get(carte.id + pas);
    return h(
      'a',
      { class: pas < 0 ? 'precedente' : 'suivante', href: ecrire(voisine ? versCarte(route, voisine.id) : SOMMAIRE), style: voisine ? `--accent:${voisine.accent}` : null },
      icone('chevron', 26),
      voisine && h('span', { class: 'voisine-numero', 'aria-hidden': 'true' }, String(voisine.id)),
      h(
        'span',
        { class: 'voisine-titre' },
        voisine && h('span', {}, t(pas < 0 ? 'navigation.carte_precedente' : 'navigation.carte_suivante')),
        h('strong', {}, ...insecable(voisine?.titre ?? t('navigation.sommaire'))),
      ),
    );
  };
  voisines.replaceChildren(lien(-1), lien(1));
}

function dessinerBandeau(carte: Carte, p: Planche | null, mesure: Mesure | null): void {
  bandeau.replaceChildren(
    h('span', { class: 'bandeau-numero', 'aria-hidden': 'true' }, String(carte.id)),
    h(
      'div',
      { class: 'bandeau-titres' },
      h('p', { class: 'bandeau-partie' }, carte.partie),
      h('h1', { tabindex: -1 }, ...insecable(carte.titre)),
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

function refocaliser(): void {
  if (rendreFocus) document.querySelector<HTMLElement>(rendreFocus)?.focus({ preventScroll: true });
  rendreFocus = null;
}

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
      { type: 'button', class: 'bouton', onclick: () => void exporterPng(p, mesure, habillage(p, mesure, route, filtre), precision(mesure)) },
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
  frise.vue.montrer(Number(choixActif(mesure, route)));
}

const classeDuPays = (p: Planche, mesure: Mesure, iso: string): string => mesure.classe(p.lignes.get(iso)!).id;

/** Ce que l'image exportée doit dire du filtre en cours : « Propriétaire : Tencent », « Année : 2024 ». */
function precision(mesure: Mesure): string | null {
  const choisi = choixActif(mesure, route);
  if (!choisi) return null;
  const { choix } = mesure;
  return choix
    ? t('unites.paire', { nom: choix.libelle, valeur: choix.options.find((o) => o.id === choisi)!.libelle })
    : t('unites.paire', { nom: t('filtres.annee'), valeur: choisi });
}

/** Combien d'éléments d'une classe la carte montre : des pays, ou les points que le menu laisse passer. */
function compterClasse(p: Planche, mesure: Mesure, id: string): number {
  if (mesure.teinte) return [...p.lignes.values()].filter((l) => mesure.classe(l).id === id).length;
  const choisi = choixActif(mesure, route);
  return mesure.points!.filter((r) => r.marqueur.classe?.id === id && (!choisi || r.choix === choisi)).length;
}

function dessinerPlanche(avecPanneau = true): void {
  const carte = cartes.get(route.carte)!;
  const actuelle = courante();
  dessinerBandeau(carte, actuelle?.p ?? null, actuelle?.mesure ?? null);
  dessinerVoisines(carte);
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
    ...legende(p, mesure, filtre, choixActif(mesure, route), {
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
  const tenue = habillage(p, mesure, route, filtre);
  if (route.tableau)
    // Le tableau suit les filtres de la carte, pas le niveau de lecture : changer de zone n'y retire rien.
    zoneCarte.replaceChildren(
      tableaux(p, mesure, route, (iso, repere) => {
        const choisi = mesure.frise ? null : choixActif(mesure, route);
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
    zonePanneau.replaceChildren(...panneau(p, mesure, { ...route, choix: choixActif(mesure, route) }, () => bandeau.scrollIntoView({ block: 'start' })));
  refocaliser();
}

/** Le sommaire ne dépend de rien : ses dix cartes ne se dessinent qu'une fois. */
let pageSommaire: HTMLElement | null = null;

function dessinerPage(): HTMLElement {
  if (route.page === 'sommaire') return (pageSommaire ??= sommaire());
  if (route.page === 'pays') return fichePays(route.pays!);
  if (route.page === 'sources')
    return bibliographie(route, (r) => {
      rendreFocus = '.bibliographie select';
      remplacer(r);
    });
  dessinerPlanche();
  return pagePlanche;
}

/** Le titre de la page, tel qu'il s'écrit dans l'onglet du navigateur. */
function titreDePage(): string[] {
  const nom = route.pays && pays.get(route.pays)!.nom;
  const { page } = route;
  if (page === 'sommaire') return [atlas.sous_titre];
  if (page === 'sources') return [t('panneau.sources')];
  return page === 'pays' ? [t('fiche_pays.titre', { pays: nom! })] : [...(nom ? [nom] : []), cartes.get(route.carte)!.titre];
}

function dessiner(): void {
  // Hors des planches, aucun accent : l'encre tient la barre.
  const accent = route.page === 'carte' ? cartes.get(route.carte)!.accent : null;
  if (accent) document.documentElement.style.setProperty('--accent', accent);
  else document.documentElement.style.removeProperty('--accent');
  document.title = [...titreDePage(), atlas.titre].join(' · ');
  dessinerOnglets();
  if (route.page !== 'carte') {
    frise?.vue.arreter();
    vueCarte.cacherInfobulle();
  }
  // La planche entre dans la page avant son dessin : la carte a besoin de sa taille.
  if (route.page === 'carte' && !pagePlanche.isConnected) contenuPrincipal.replaceChildren(pagePlanche);
  const page = dessinerPage();
  if (page !== contenuPrincipal.firstChild) contenuPrincipal.replaceChildren(page);
  refocaliser();
}

/** Ramène le haut du panneau à l'écran s'il en est sorti. */
function montrerPanneau(): void {
  const haut = zonePanneau.getBoundingClientRect().top;
  const limite = onglets.getBoundingClientRect().bottom;
  const auLarge = matchMedia(GRAND_ECRAN).matches;
  if (haut < limite - 1 && auLarge) zonePanneau.scrollIntoView({ block: 'start' });
  else if (!auLarge && (haut < limite || haut > innerHeight * 0.55)) zonePanneau.scrollIntoView({ block: 'start' });
}

/** La dernière adresse dessinée : le navigateur prévient deux fois, par popstate puis par hashchange. */
let dessinee = '';

function suivreAdresse(): void {
  if (location.hash === dessinee) return;
  dessinee = location.hash;
  const avant = route;
  const dansLePanneau = zonePanneau.contains(document.activeElement);
  route = lire(location.hash);
  if (route.carte !== avant.carte || route.bascule !== avant.bascule) filtre = null;
  // Un retour en arrière peut ramener un propriétaire : il prend la place de la classe isolée.
  else if (route.choix && route.choix !== avant.choix && courante()?.mesure.choix?.exclusif) filtre = null;
  // Ouvrir une fiche ou changer de vue arrête la lecture des années.
  if (frise?.vue.enLecture && (route.pays !== avant.pays || route.zone !== avant.zone)) frise.vue.arreter();
  dessiner();

  // Une autre page : on la prend en haut. En marche arrière, le navigateur retrouve ensuite la hauteur quittée.
  const autrePage = route.page !== avant.page || (route.page === 'pays' && route.pays !== avant.pays);
  if (autrePage || (route.page === 'carte' && route.carte !== avant.carte)) {
    if (autrePage) scrollTo(0, 0);
    else if (scrollY > bandeau.offsetTop) bandeau.scrollIntoView({ block: 'start' });
    annonce.textContent = titreDePage().join(' · ');
    // Le lien suivi a disparu avec sa page : la lecture reprend au titre de la nouvelle.
    if (!document.activeElement || document.activeElement === document.body)
      contenuPrincipal.querySelector('h1')?.focus({ preventScroll: true });
    viser = null;
    return;
  }
  if (route.page !== 'carte') return;
  const change = route.pays !== avant.pays || route.zone !== avant.zone || route.repere !== avant.repere;
  if (change) {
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

// popstate passe avant que le navigateur remette la page à sa hauteur : elle est donc déjà dessinée. hashchange assure le reste.
addEventListener('popstate', suivreAdresse);
addEventListener('hashchange', suivreAdresse);
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || route.page !== 'carte') return;
  if (filtre) {
    filtre = null;
    dessinerPlanche(false);
  } else if (route.pays || route.zone) aller(vers(route, {}));
});

await chargerPolices();
monter();
if (location.hash !== ecrire(route)) history.replaceState(null, '', ecrire(route));
dessinee = location.hash;
dessiner();
document.documentElement.dataset.pret = '';

