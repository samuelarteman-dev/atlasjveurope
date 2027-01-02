/** Le curseur des années : lecture, année en grand, et une barre par année qui a des dates. */
import { h, icone } from '../dom.ts';
import type { Repere } from '../modele.ts';
import { accorder, t } from '../textes.ts';

const PAUSE_PLEINE = 1700;
const PAUSE_VIDE = 130;

export class Frise {
  readonly element: HTMLElement;
  private readonly bouton = h('button', { type: 'button', class: 'frise-lecture' });
  private readonly grand = h('strong', { class: 'frise-annee' });
  private readonly compte = h('span', { class: 'note' });
  private readonly curseur: HTMLInputElement;
  private readonly barres: HTMLElement[];
  private readonly parAnnee: Map<number, number>;
  private minuteur: ReturnType<typeof setTimeout> | undefined;
  private readonly debut: number;
  private readonly fin: number;
  private readonly changer: (annee: number) => void;

  constructor({ debut, fin }: { debut: number; fin: number }, points: Repere[], changer: (annee: number) => void) {
    [this.debut, this.fin, this.changer] = [debut, fin, changer];
    this.parAnnee = new Map();
    for (const p of points) this.parAnnee.set(Number(p.choix), (this.parAnnee.get(Number(p.choix)) ?? 0) + 1);
    const plus = Math.max(...this.parAnnee.values());
    this.curseur = h('input', { type: 'range', min: debut, max: fin, step: 1, 'aria-label': t('filtres.annee') });
    this.curseur.addEventListener('input', () => {
      this.arreter();
      changer(Number(this.curseur.value));
    });
    this.barres = [...this.parAnnee].map(([annee, n]) =>
      h('span', { 'data-annee': annee, style: `--place:${(annee - debut) / (fin - debut)};--part:${n / plus}` }),
    );
    this.bouton.addEventListener('click', () => (this.minuteur === undefined ? this.lire() : this.arreter()));
    this.element = h(
      'div',
      { class: 'frise' },
      this.bouton,
      h('div', { class: 'frise-dit' }, this.grand, this.compte),
      h('div', { class: 'frise-piste' }, h('div', { class: 'frise-barres', 'aria-hidden': 'true' }, ...this.barres), this.curseur),
      h('div', { class: 'frise-bornes note', 'aria-hidden': 'true' }, h('span', {}, String(debut)), h('span', {}, String(fin))),
    );
    this.habillerBouton();
  }

  get enLecture(): boolean {
    return this.minuteur !== undefined;
  }

  montrer(annee: number): void {
    const dit = accorder('comptes.dates', this.parAnnee.get(annee) ?? 0);
    this.curseur.value = String(annee);
    this.curseur.setAttribute('aria-valuetext', t('unites.paire', { nom: annee, valeur: dit }));
    this.grand.textContent = String(annee);
    this.compte.textContent = dit;
    for (const b of this.barres) b.classList.toggle('passee', Number(b.dataset.annee) <= annee);
  }

  /** Les années vides défilent vite, les autres laissent le temps de lire. */
  private lire(): void {
    const depart = Number(this.curseur.value);
    const avancer = (annee: number): void => {
      this.changer(annee);
      this.minuteur = annee >= this.fin ? undefined : setTimeout(() => avancer(annee + 1), this.parAnnee.has(annee) ? PAUSE_PLEINE : PAUSE_VIDE);
      if (annee >= this.fin) this.habillerBouton();
    };
    avancer(depart >= this.fin ? this.debut : depart);
    this.habillerBouton();
  }

  arreter(): void {
    clearTimeout(this.minuteur);
    this.minuteur = undefined;
    this.habillerBouton();
  }

  private habillerBouton(): void {
    const libelle = t(this.enLecture ? 'outils.pause' : 'outils.lecture');
    this.bouton.replaceChildren(icone(this.enLecture ? 'pause' : 'lecture', 22));
    this.bouton.setAttribute('aria-label', libelle);
    this.bouton.title = libelle;
  }
}
