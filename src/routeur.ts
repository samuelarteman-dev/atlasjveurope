/**
 * Adresses : #/ pour le sommaire, #/carte/8, #/carte/8/zone/nord et #/carte/8/pays/FI pour les planches,
 * avec ?bascule=2, ?vue=tableau, ?choix=tencent et ?repere=galice. Puis #/pays/FI et #/sources?carte=8.
 */
import { cartes, pays, zones } from './donnees.ts';

export type Page = 'sommaire' | 'carte' | 'pays' | 'sources';

export interface Route {
  page: Page;
  /** Le numéro de la planche, ou celui du filtre des sources. 0 quand aucune carte n'est en jeu. */
  carte: number;
  zone: string | null;
  pays: string | null;
  /** Rang de la mesure affichée, à partir de 0. */
  bascule: number;
  tableau: boolean;
  /** Le filtre propre à la carte : un propriétaire, une entreprise, une décennie, une année. */
  choix: string | null;
  /** Une région ou un pôle mis en avant dans la fiche du pays. */
  repere: string | null;
}

export const SOMMAIRE: Route = { page: 'sommaire', carte: 0, zone: null, pays: null, bascule: 0, tableau: false, choix: null, repere: null };

export const ficheDe = (iso: string): Route => ({ ...SOMMAIRE, page: 'pays', pays: iso });
export const sourcesDe = (carte = 0): Route => ({ ...SOMMAIRE, page: 'sources', carte });

/** Une adresse inconnue mène au sommaire. */
export function lire(ancre: string): Route {
  const [chemin, requete = ''] = ancre.replace(/^#\/?/, '').split('?');
  const [page, ...suite] = chemin.split('/');
  const options = new URLSearchParams(requete);
  const codePays = (id = ''): string | null => (pays.has(id.toUpperCase()) ? id.toUpperCase() : null);
  if (page === 'pays') {
    const iso = codePays(suite[0]);
    return iso ? ficheDe(iso) : SOMMAIRE;
  }
  if (page === 'sources') return sourcesDe(cartes.has(Number(options.get('carte'))) ? Number(options.get('carte')) : 0);
  const [numero, niveau, id] = suite;
  if (page !== 'carte' || !cartes.has(Number(numero))) return SOMMAIRE;
  return {
    page,
    carte: Number(numero),
    zone: niveau === 'zone' && zones.has(id) ? id : null,
    pays: niveau === 'pays' ? codePays(id) : null,
    bascule: options.get('bascule') === '2' ? 1 : 0,
    tableau: options.get('vue') === 'tableau',
    choix: options.get('choix'),
    repere: niveau === 'pays' ? options.get('repere') : null,
  };
}

export function ecrire(r: Route): string {
  if (r.page === 'sommaire') return '#/';
  if (r.page === 'pays') return `#/pays/${r.pays}`;
  if (r.page === 'sources') return `#/sources${r.carte ? `?carte=${r.carte}` : ''}`;
  const niveau = r.pays ? `/pays/${r.pays}` : r.zone ? `/zone/${r.zone}` : '';
  const options = [r.bascule ? 'bascule=2' : '', r.tableau ? 'vue=tableau' : '', r.choix ? `choix=${r.choix}` : '', r.pays && r.repere ? `repere=${r.repere}` : ''].filter(Boolean).join('&');
  return `#/carte/${r.carte}${niveau}${options ? `?${options}` : ''}`;
}

/** Change de niveau sans changer de carte ni de vue. Un repère ne survit pas au changement de pays. */
export const vers = (r: Route, cible: { zone?: string; pays?: string; repere?: string }): Route => ({
  ...r,
  zone: cible.zone ?? null,
  pays: cible.pays ?? null,
  repere: cible.repere ?? null,
});

/** Une autre planche, avec le même pays ou la même zone : le choix suit le lecteur d'une carte à l'autre. */
export const versCarte = (r: Route, carte: number): Route => ({ ...r, page: 'carte', carte, bascule: 0, choix: null, repere: null });

export const aller = (r: Route): void => {
  location.hash = ecrire(r);
};
/** Change l'adresse sans créer d'étape dans l'historique. */
export const remplacer = (r: Route): void => location.replace(ecrire(r));
