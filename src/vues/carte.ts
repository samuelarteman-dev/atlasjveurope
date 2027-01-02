/** La carte à l'écran : survol, clic, clavier, zoom. Le dessin lui-même est dans moteur/rendu.ts. */
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type D3ZoomEvent } from 'd3-zoom';
import { h, icone, s } from '../dom.ts';
import { listePays, pays } from '../donnees.ts';
import { Rendu, rayonMaximal, type Habillage } from '../moteur/rendu.ts';
import { t } from '../textes.ts';

export interface ContenuInfobulle {
  nom: string;
  valeur: string;
  detail: string | null;
  phrase: string | null;
}

export interface Gestes {
  choisir(iso: string, parClavier: boolean, repere?: string): void;
  revenirEurope(): void;
  infobulle(iso: string, repere?: string): ContenuInfobulle;
  /** Nom accessible du pays : « Finlande : 553 % ». */
  nommer(iso: string): string;
  /** La carte a changé de taille : la légende des cercles suit. */
  redimensionnee(rayonMax: number): void;
}

const PETIT_ECRAN = 640;

export class VueCarte {
  readonly element: HTMLElement;
  readonly boutons: HTMLElement;
  private readonly cadre = h('div', { class: 'carte-cadre' });
  private readonly svg = s('svg', {
    class: 'carte-svg',
    role: 'group',
    'aria-labelledby': 'carte-titre',
    'aria-describedby': 'carte-description carte-mode-emploi',
  });
  private readonly rendu = new Rendu(this.svg);
  private readonly infobulle = h('div', { class: 'infobulle', 'aria-hidden': 'true', hidden: true });
  private readonly zoomeur = zoom<SVGSVGElement, unknown>();
  private readonly titre = h('p', { id: 'carte-titre', class: 'hors-ecran' });
  private readonly description = h('div', { id: 'carte-description', class: 'hors-ecran' });
  private habillage: Habillage | null = null;
  private actif = listePays[0].iso;
  private taille = [0, 0];
  private readonly gestes: Gestes;

  constructor(gestes: Gestes) {
    this.gestes = gestes;
    this.element = h(
      'div',
      { class: 'carte' },
      this.titre,
      this.description,
      h('p', { id: 'carte-mode-emploi', class: 'hors-ecran' }, t('accessibilite.mode_emploi_carte')),
      this.cadre,
    );
    this.boutons = h(
      'div',
      { class: 'carte-boutons' },
      this.bouton('plus', 'outils.zoom_plus', () => this.zoomer(1.6)),
      this.bouton('moins', 'outils.zoom_moins', () => this.zoomer(1 / 1.6)),
      this.bouton('recadrer', 'outils.zoom_reset', () => this.recadrer()),
    );
    this.cadre.append(this.svg, this.boutons, h('p', { class: 'note geste' }, t('outils.geste_mobile')));
    document.body.append(this.infobulle);
    this.brancherZoom();
    this.brancherPointeur();
    this.brancherClavier();
    new ResizeObserver(() => this.ajuster()).observe(this.cadre);
  }

  private bouton(image: 'plus' | 'moins' | 'recadrer', libelle: string, action: () => void): HTMLButtonElement {
    return h('button', { type: 'button', 'aria-label': t(libelle), title: t(libelle), onclick: action }, icone(image));
  }

  decrire(titre: string, points: string[]): void {
    this.titre.textContent = titre;
    this.description.replaceChildren(...points.map((p) => h('p', {}, p)));
  }

  habiller(habillage: Habillage): void {
    this.habillage = habillage;
    if (!this.ajuster()) this.rendu.habiller(habillage);
    for (const [iso, g] of this.rendu.groupes) {
      g.setAttribute('role', 'button');
      g.setAttribute('aria-label', this.gestes.nommer(iso));
      g.setAttribute('aria-pressed', String(iso === habillage.selection));
    }
    if (habillage.selection) {
      this.actif = habillage.selection;
      this.garderVisible(habillage.selection);
    }
    this.majTabulation();
    this.cacherInfobulle();
  }

  /** Redessine si la taille du cadre a changé. */
  ajuster(): boolean {
    // Rangée pendant qu'on lit une autre page, la carte n'a plus de taille : elle garde la sienne.
    if (!this.cadre.isConnected) return false;
    const largeur = Math.round(this.cadre.clientWidth) || 900;
    const hauteur = Math.round(this.cadre.clientHeight) || 620;
    if (largeur === this.taille[0] && hauteur === this.taille[1]) return false;
    if (!this.habillage) return false;
    this.taille = [largeur, hauteur];
    const petitEcran = largeur < PETIT_ECRAN;
    this.rendu.dimensionner({ largeur, hauteur, corps: petitEcran ? 12 : 14, rayon: 12, petitEcran, echelle: 1 });
    this.zoomeur
      .extent([
        [0, 0],
        [largeur, hauteur],
      ])
      .translateExtent([
        [0, 0],
        [largeur, hauteur],
      ]);
    this.recadrer();
    this.rendu.habiller(this.habillage);
    this.gestes.redimensionnee(this.rayonMax);
    return true;
  }

  get rayonMax(): number {
    return rayonMaximal(...(this.taille as [number, number]));
  }

  // Zoom

  private brancherZoom(): void {
    const tactile = (e: Event): e is TouchEvent => e.type.startsWith('touch');
    this.zoomeur
      .scaleExtent([1, 12])
      // Un doigt ou la molette seule font défiler la page. Deux doigts, ou Ctrl et molette, agissent sur la carte.
      .filter((e: Event) => {
        if (tactile(e)) return e.touches.length >= 2;
        if (e.type === 'wheel') return (e as WheelEvent).ctrlKey || (e as WheelEvent).metaKey;
        return e.type !== 'dblclick' && (e as MouseEvent).button === 0;
      })
      .on('zoom', (e: D3ZoomEvent<SVGSVGElement, unknown>) => {
        this.rendu.appliquerTransformation(e.transform);
        this.boutons.classList.toggle('au-large', e.transform.k <= 1);
        this.svg.classList.toggle('zoomee', e.transform.k > 1);
        this.cacherInfobulle();
      });
    select(this.svg).call(this.zoomeur).on('dblclick.zoom', null);
  }

  private zoomer(facteur: number): void {
    const centre = this.habillage?.selection ? this.rendu.position(this.habillage.selection) : undefined;
    select(this.svg).call(this.zoomeur.scaleBy, facteur, centre);
  }

  private recadrer(): void {
    select(this.svg).call(this.zoomeur.transform, zoomIdentity);
  }

  /** Après une recherche, un pays choisi hors du cadre zoomé revient au centre. */
  private garderVisible(iso: string): void {
    const [x, y] = this.rendu.position(iso);
    const [l, ht] = this.taille;
    if (this.rendu.transformation.k > 1 && (x < 20 || y < 20 || x > l - 20 || y > ht - 20)) {
      const { k, x: tx, y: ty } = this.rendu.transformation;
      select(this.svg).call(this.zoomeur.translateTo, (x - tx) / k, (y - ty) / k);
    }
  }

  // Souris et doigt

  private sous(cible: EventTarget | null): DOMStringMap {
    return (cible as Element | null)?.closest?.<SVGElement>('.pays, .pastille, .cercle, .point, .flux')?.dataset ?? {};
  }
  private paysSous(cible: EventTarget | null): string | null {
    return this.sous(cible).iso ?? null;
  }

  private brancherPointeur(): void {
    this.svg.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const iso = this.paysSous(e.target);
      const { groupe } = this.sous(e.target);
      this.rendu.entourer('survol', groupe ? null : iso);
      this.rendu.mettreEnValeur(groupe ?? null);
      if (iso && !e.buttons) this.montrerInfobulle(iso, e.clientX, e.clientY, this.sous(e.target).repere);
      else this.cacherInfobulle();
    });
    this.svg.addEventListener('pointerleave', () => {
      this.rendu.mettreEnValeur(null);
      this.rendu.entourer('survol', null);
      this.cacherInfobulle();
    });
    // d3-zoom avale le clic qui termine un déplacement : ici, c'est toujours un vrai clic.
    this.svg.addEventListener('click', (e) => {
      const iso = this.paysSous(e.target);
      this.rendu.entourer('focus', null);
      if (iso) this.gestes.choisir(iso, false, this.sous(e.target).repere);
      else this.gestes.revenirEurope();
    });
  }

  private montrerInfobulle(iso: string, x: number, y: number, repere?: string): void {
    const cle = repere ?? iso;
    if (this.infobulle.dataset.cle !== cle || this.infobulle.hidden) {
      const { nom, valeur, detail, phrase } = this.gestes.infobulle(iso, repere);
      this.infobulle.dataset.cle = cle;
      this.infobulle.replaceChildren(
        h('strong', { class: 'infobulle-nom' }, nom),
        h('span', { class: 'infobulle-valeur' }, valeur),
        ...(detail ? [h('span', { class: 'infobulle-detail' }, detail)] : []),
        ...(phrase ? [h('p', {}, phrase)] : []),
      );
      this.infobulle.hidden = false;
    }
    const { offsetWidth: l, offsetHeight: ht } = this.infobulle;
    const gauche = x + 18 + l > innerWidth - 8 ? x - l - 18 : x + 18;
    const haut = Math.min(Math.max(8, y + 18), innerHeight - ht - 8);
    this.infobulle.style.transform = `translate(${Math.max(8, gauche)}px, ${haut}px)`;
  }

  cacherInfobulle(): void {
    this.infobulle.hidden = true;
  }

  // Clavier : un seul arrêt de tabulation, puis les flèches vont au pays voisin.

  private majTabulation(): void {
    for (const [iso, g] of this.rendu.groupes) g.setAttribute('tabindex', iso === this.actif ? '0' : '-1');
  }

  private brancherClavier(): void {
    const directions: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    this.svg.addEventListener('keydown', (e) => {
      const iso = this.paysSous(e.target);
      if (!iso) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.gestes.choisir(iso, true);
      } else if (directions[e.key]) {
        e.preventDefault();
        const voisin = this.voisin(iso, directions[e.key]);
        if (voisin) this.viser(voisin);
      }
    });
    // Posés sur le cadre et pas sur le SVG : Chrome rendrait le SVG lui-même focalisable.
    this.cadre.addEventListener('focusin', (e) => {
      const iso = this.paysSous(e.target);
      const auClavier = iso && this.rendu.groupes.get(iso)!.matches(':focus-visible');
      this.rendu.entourer('focus', auClavier ? iso : null);
      if (!auClavier) return;
      const [x, y] = this.rendu.position(iso);
      const boite = this.svg.getBoundingClientRect();
      this.montrerInfobulle(iso, boite.left + x, boite.top + y);
    });
    this.cadre.addEventListener('focusout', () => {
      this.rendu.entourer('focus', null);
      this.cacherInfobulle();
    });
  }

  private viser(iso: string): void {
    this.actif = iso;
    this.majTabulation();
    this.garderVisible(iso);
    this.rendu.groupes.get(iso)!.focus({ preventScroll: true });
  }

  /** Le pays le plus proche dans la direction demandée, avec une pénalité pour l'écart latéral. */
  private voisin(depuis: string, [dx, dy]: [number, number]): string | null {
    const [x0, y0] = this.rendu.position(depuis);
    let meilleur: string | null = null;
    let score = Infinity;
    for (const iso of pays.keys()) {
      if (iso === depuis) continue;
      const [x, y] = this.rendu.position(iso);
      const avance = (x - x0) * dx + (y - y0) * dy;
      const ecart = Math.abs((x - x0) * dy) + Math.abs((y - y0) * dx);
      if (avance <= 0 || ecart > avance * 1.6) continue;
      if (avance + ecart * 1.5 < score) {
        score = avance + ecart * 1.5;
        meilleur = iso;
      }
    }
    return meilleur;
  }
}
