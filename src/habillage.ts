/** Ce que le moteur doit dessiner pour une planche, une mesure et une adresse. Sert aux planches, aux vignettes et à l'export. */
import { zones } from './donnees.ts';
import type { Mesure, Planche, Repere } from './modele.ts';
import type { Habillage } from './moteur/rendu.ts';
import type { Route } from './routeur.ts';

/** Le filtre propre à la carte, s'il existe vraiment. Le curseur des années part de la première. */
export function choixActif(mesure: Mesure, route: Route): string | null {
  const { choix, frise } = mesure;
  if (frise) {
    const annee = Number(route.choix);
    return String(annee >= frise.debut && annee <= frise.fin ? annee : frise.debut);
  }
  return choix?.options.some((o) => o.id === route.choix) ? route.choix : null;
}

/** `filtre` : la classe de légende isolée, s'il y en a une. */
export function habillage(p: Planche, mesure: Mesure, route: Route, filtre: string | null = null): Habillage {
  const zone = route.zone && zones.get(route.zone);
  const classe = (iso: string) => mesure.classe(p.lignes.get(iso)!);
  const choisi = choixActif(mesure, route);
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
