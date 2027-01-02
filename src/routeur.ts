/** Adresses : #/carte/8, #/carte/8/zone/nord, #/carte/8/pays/FI, avec ?bascule=2, ?vue=tableau, ?choix=tencent et ?repere=galice. */
import { cartes, pays, zones } from './donnees.ts';

export interface Route {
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

/** Le pilote ouvre la carte 8. Le sommaire prendra cette place à l'étape 4. */
const DEPART: Route = { carte: 8, zone: null, pays: null, bascule: 0, tableau: false, choix: null, repere: null };

export function lire(ancre: string): Route {
  const [chemin, requete = ''] = ancre.replace(/^#\/?/, '').split('?');
  const [page, numero, niveau, id] = chemin.split('/').map(decodeURIComponent);
  if (page !== 'carte' || !cartes.has(Number(numero))) return { ...DEPART };
  const options = new URLSearchParams(requete);
  const iso = id?.toUpperCase();
  return {
    carte: Number(numero),
    zone: niveau === 'zone' && zones.has(id) ? id : null,
    pays: niveau === 'pays' && pays.has(iso) ? iso : null,
    bascule: options.get('bascule') === '2' ? 1 : 0,
    tableau: options.get('vue') === 'tableau',
    choix: options.get('choix'),
    repere: niveau === 'pays' ? options.get('repere') : null,
  };
}

export function ecrire(r: Route): string {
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

export const aller = (r: Route): void => {
  location.hash = ecrire(r);
};
/** Change l'adresse sans créer d'étape dans l'historique. */
export const remplacer = (r: Route): void => location.replace(ecrire(r));
