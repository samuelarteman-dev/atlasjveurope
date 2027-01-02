/** Les cartes à points et à flux : 3, 4, 7 et 9. */
import { csv, pays, sources, type Carte, type ClasseLegende } from './donnees.ts';
import type { Ligne } from './csv.ts';
import {
  identifiant,
  parCategories,
  SANS_COULEUR,
  tableauPays,
  trouver,
  type Choix,
  type Fabrique,
  type Mesure,
  type Repere,
  type Tableau,
} from './modele.ts';
import { accorder, bascules, dateLongue, estNombre, majuscule, nombre, t, valeur } from './textes.ts';

const paire = (nom: string, v: string): string => t('unites.paire', { nom, valeur: v });
const fiabiliteDe = (source: string): string => sources.get(source)!.fiabilite;

/** Une vue où les pays restent blancs : ce sont les points ou les flèches qui parlent. */
function surPoints(
  principal: string,
  compte: string,
  classes: ClasseLegende[],
  points: Repere[],
): Pick<Mesure, 'champ' | 'principal' | 'libelle' | 'categories' | 'teinte' | 'classes' | 'classe' | 'valeur' | 'detail' | 'etiquette' | 'compter' | 'enMots' | 'points'> {
  return {
    champ: principal,
    principal,
    libelle: '',
    categories: false,
    teinte: false,
    classes,
    classe: () => SANS_COULEUR,
    valeur: (ligne) => accorder(compte, Number(ligne[principal])),
    detail: () => null,
    etiquette: () => null,
    compter: (n) => accorder(compte, n),
    enMots: true,
    points,
  };
}

/** Les options d'un filtre, avec le nombre de points de chacune. */
function options(points: Repere[], nommer: (r: Repere) => string, trier: (a: Option, b: Option) => number): Choix['options'] {
  const vues = new Map<string, Option>();
  for (const r of points) {
    const o = vues.get(r.choix!) ?? { id: r.choix!, libelle: nommer(r), nombre: 0 };
    o.nombre++;
    vues.set(o.id, o);
  }
  return [...vues.values()].sort(trier);
}
type Option = Choix['options'][number];
const parNombre = (a: Option, b: Option): number => b.nombre - a.nombre || a.libelle.localeCompare(b.libelle, 'fr');

const tableauPoints = (carte: Carte, titre: string, colonnes: string[], tri: Tableau['tri'], reperes: Repere[]): Tableau => ({
  fichier: carte.fichier_points!,
  titre,
  colonnes,
  tri,
  reperes,
});
/** Sous le tableau des points, celui des pays. */
const parPays = (carte: Carte, colonnes: string[], mesure: Mesure | ReturnType<typeof surPoints>): Tableau => ({
  ...tableauPays(carte, colonnes, mesure),
  titre: t('tableau.par_pays'),
});

export const fabriquesPoints: Record<number, Fabrique> = {
  3(carte) {
    const points = csv(carte.fichier_points!).map((l): Repere => {
      const etat = { contrôle: 'controle', minoritaire: 'part_minoritaire', 'cession en cours': 'cession', fermé: 'ferme' }[l.relation];
      const libelle = etat ? t(`etats.${etat}`) : majuscule(l.relation);
      const depuis = t('unites.depuis', { annee: l.depuis });
      return {
        id: identifiant(l.studio),
        iso: l.iso,
        isos: [l.iso],
        nom: l.studio,
        lon: Number(l.lon),
        lat: Number(l.lat),
        marqueur: {
          classe: trouver(carte.legende, l.origine),
          contour: l.relation === 'minoritaire',
          marque: l.relation === 'cession en cours' ? 'cession' : l.relation === 'fermé' ? 'ferme' : undefined,
        },
        etiquette: l.studio,
        valeur: l.proprietaire,
        detail: `${libelle}, ${l.ville}`,
        etat: libelle,
        precisions: [l.proprietaire, l.ville, depuis],
        explication: l.note,
        sources: [l.source],
        fiabilite: l.fiabilite,
        part: null,
        choix: identifiant(l.proprietaire),
      };
    });
    const colonnes = ['studios_suivis', 'dont_controle_hors_europe'];
    const titre = t('colonnes.studios_suivis');
    const vue = surPoints('studios_suivis', 'comptes.entreprises', carte.legende, points);
    return {
      mesures: [
        {
          ...vue,
          signes: [
            { libelle: t('etats.controle'), marqueur: { classe: null } },
            { libelle: t('etats.part_minoritaire'), marqueur: { classe: null, contour: true } },
            { libelle: t('etats.cession'), marqueur: { classe: null, marque: 'cession' } },
            { libelle: t('etats.ferme'), marqueur: { classe: null, marque: 'ferme' } },
          ],
          choix: {
            libelle: t('colonnes.proprietaire'),
            tous: t('filtres.tous'),
            options: options(points, (r) => r.valeur, parNombre),
            exclusif: true,
          },
          tableaux: [
            tableauPoints(
              carte,
              titre,
              ['studio', 'proprietaire', 'origine_libelle', 'relation', 'depuis', 'ville', 'pays', 'note', 'fiabilite'],
              { colonne: 'studio', croissant: true },
              points,
            ),
            parPays(carte, [...colonnes, 'fiabilite'], vue),
          ],
        },
      ],
      chiffres: colonnes,
      colonnes,
      regions: [],
      elements: { titre, reperes: points },
    };
  },

  4(carte) {
    const [mouvements, sondage] = bascules(4);
    const points = csv(carte.fichier_points!).map((l): Repere => {
      const avant = l.avant_2022 === 'oui';
      // Le Kazakhstan, l'Arménie et la Géorgie n'ont pas de fiche dans l'atlas : le clic mène alors au pays de départ.
      const connus = [l.iso_arrivee, l.iso_depart].filter((iso) => pays.has(iso));
      const trajet = t('unites.trajet', { depart: l.ville_depart, arrivee: l.ville_arrivee });
      return {
        id: identifiant(l.entreprise, l.ville_arrivee),
        iso: connus[0],
        isos: connus,
        nom: l.entreprise,
        lon: Number(l.lon_arrivee),
        lat: Number(l.lat_arrivee),
        marqueur: { classe: trouver(carte.legende, avant ? 'avant_2022' : l.origine) },
        etiquette: null,
        valeur: l.annee,
        detail: trajet,
        etat: l.annee,
        precisions: [
          trajet,
          majuscule(l.type),
          paire(t('colonnes.effectif'), estNombre(l.effectif) ? nombre(l.effectif) : l.effectif),
        ],
        explication: l.note,
        sources: [l.source],
        fiabilite: l.fiabilite,
        part: null,
        choix: identifiant(l.entreprise),
        trajet: {
          depart: { nom: l.ville_depart, lon: Number(l.lon_depart), lat: Number(l.lat_depart) },
          arrivee: { nom: l.ville_arrivee, lon: Number(l.lon_arrivee), lat: Number(l.lat_arrivee) },
          horsCadre: l.hors_cadre === 'oui',
          pointille: avant,
          imprecis: /non précisées?\b/.test(l.note),
        },
      };
    });
    const colonnes = ['mouvements_arrivee', 'mouvements_depart'];
    const total = (l: Ligne): number => Number(l.mouvements_arrivee) + Number(l.mouvements_depart);
    const commun = {
      ...surPoints('mouvements_arrivee', 'comptes.mouvements', carte.legende, points),
      valeur: (l: Ligne): string =>
        Number(l.mouvements_arrivee)
          ? accorder('comptes.arrivees', Number(l.mouvements_arrivee))
          : Number(l.mouvements_depart)
            ? accorder('comptes.departs', Number(l.mouvements_depart))
            : majuscule(l.role),
      rang: (l: Ligne): number => -total(l),
    };
    const fichierSondage = 'carte-04-sondage.csv';
    const reponses = csv(fichierSondage);
    const series = ['part_deja_partis_pct', 'part_sur_le_depart_pct'];
    return {
      mesures: [
        {
          ...commun,
          libelle: mouvements,
          signes: [{ libelle: t('legende.ville_imprecise'), fleche: { evidee: true } }],
          choix: {
            libelle: t('colonnes.entreprise'),
            tous: t('filtres.toutes'),
            options: options(points, (r) => r.nom, (a, b) => a.libelle.localeCompare(b.libelle, 'fr')),
            exclusif: true,
          },
          tableaux: [
            tableauPoints(
              carte,
              mouvements,
              ['entreprise', 'ville_depart', 'ville_arrivee', 'annee', 'type', 'effectif', 'note', 'fiabilite'],
              { colonne: 'entreprise', croissant: true },
              points,
            ),
            parPays(carte, ['role', ...colonnes, 'fiabilite'], commun),
          ],
        },
        {
          ...commun,
          libelle: sondage,
          classes: [],
          points: undefined,
          signes: [],
          sondage: {
            source: reponses[0].source,
            series: series.map((c) => ({
              titre: t(`colonnes.${c}`),
              lignes: reponses.map((l) => ({
                iso: l.iso,
                nom: l.pays,
                part: estNombre(l[c]) ? Number(l[c]) : null,
                libelle: valeur(l[c], c),
              })),
            })),
          },
          tableaux: [
            { fichier: fichierSondage, titre: sondage, colonnes: ['pays', ...series], tri: { colonne: series[0], croissant: false } },
          ],
        },
      ],
      chiffres: ['role', ...colonnes],
      colonnes,
      regions: [],
      elements: { titre: mouvements, reperes: points },
    };
  },

  7(carte) {
    const points = csv(carte.fichier_points!).map((l): Repere => {
      const classe = trouver(carte.legende, l.motif);
      const retrait = l.statut === 'retrait volontaire';
      // « non levé » et « sans objet » répéteraient le statut. Une année ou une précision, elles, s'écrivent.
      const fin = estNombre(l.fin) ? t('unites.leve_en', { annee: l.fin }) : l.fin.startsWith('levé') ? majuscule(l.fin) : null;
      const statut = majuscule(l.statut);
      const centre = pays.get(l.iso)!;
      return {
        id: identifiant(l.jeu, l.iso),
        iso: l.iso,
        isos: [l.iso],
        nom: l.jeu,
        lon: Number(centre.lon_etiquette),
        lat: Number(centre.lat_etiquette),
        marqueur: { classe, contour: !l.statut.startsWith('en vigueur'), marque: retrait ? 'drapeau' : undefined },
        etiquette: null,
        valeur: l.annee,
        detail: [l.pays, classe.libelle, statut].join(' · '),
        etat: l.annee,
        precisions: [statut, ...(fin && fin !== statut ? [fin] : []), classe.libelle, majuscule(l.decideur)],
        explication: l.note,
        sources: l.sources.split('|'),
        fiabilite: l.fiabilite,
        part: null,
        choix: `${l.annee.slice(0, 3)}0`,
      };
    });
    const colonnes = ['cas_recenses', 'dont_en_vigueur', 'motif_principal'];
    const titre = t('colonnes.cas_recenses');
    const vue = surPoints('cas_recenses', 'comptes.cas', carte.legende, points);
    return {
      mesures: [
        {
          ...vue,
          grille: true,
          signes: [
            { libelle: t('etats.en_vigueur'), marqueur: { classe: null } },
            { libelle: t('etats.leve_ou_jamais'), marqueur: { classe: null, contour: true } },
            { libelle: t('etats.retrait'), marqueur: { classe: null, contour: true, marque: 'drapeau' } },
          ],
          choix: {
            libelle: t('filtres.decennie'),
            tous: t('filtres.toutes'),
            options: options(points, (r) => t('filtres.annees', { annee: r.choix! }), (a, b) => Number(a.id) - Number(b.id)),
            exclusif: false,
          },
          tableaux: [
            tableauPoints(
              carte,
              titre,
              ['jeu', 'pays', 'annee', 'fin', 'motif', 'statut', 'decideur', 'note', 'fiabilite'],
              { colonne: 'annee', croissant: true },
              points,
            ),
            parPays(carte, [...colonnes, 'fiabilite'], vue),
          ],
        },
      ],
      chiffres: colonnes,
      colonnes,
      regions: [],
      elements: { titre, reperes: points },
    };
  },

  9(carte) {
    const [toutes, annees] = bascules(9);
    const formes: Record<string, string> = {
      syndicat: 'cercle',
      grève: 'triangle',
      accord: 'carré',
      manifestation: 'losange',
      campagne: 'hexagone',
      'lettre ouverte': 'étoile',
    };
    const points = csv(carte.fichier_points!).map((l): Repere => {
      const capitale = l.position.startsWith('capitale par défaut');
      const date = dateLongue(l.date);
      const participants = estNombre(l.participants)
        ? t('unites.participants', { nombre: nombre(l.participants) })
        : paire(t('colonnes.participants'), l.participants);
      return {
        id: l.date,
        iso: l.iso,
        isos: [l.iso],
        nom: l.titre,
        lon: Number(l.lon),
        lat: Number(l.lat),
        marqueur: { classe: null, forme: formes[l.type], contour: capitale },
        etiquette: l.ville,
        valeur: '',
        detail: `${date}, ${l.ville}`,
        precisions: [date, majuscule(l.type), l.ville, participants, ...(capitale ? [majuscule(l.position)] : [])],
        explication: null,
        sources: [l.source],
        fiabilite: fiabiliteDe(l.source),
        part: null,
        choix: l.date.slice(0, 4),
      };
    });
    const ans = points.map((r) => Number(r.choix));
    const colonnes = ['actions_recensees', 'dont_greves', 'suppressions_de_postes_recensees_depuis_2022'];
    const titre = t('panneau.dates_cles');
    const couleurs = parCategories(carte);
    const signes = [
      ...Object.entries(formes).map(([type, forme]) => ({ libelle: majuscule(type), marqueur: { classe: null, forme } })),
      { libelle: t('legende.capitale'), marqueur: { classe: null, contour: true } },
    ];
    const vue: Mesure = {
      ...couleurs,
      libelle: toutes,
      points,
      signes,
      tableaux: [
        tableauPoints(carte, titre, ['titre', 'date', 'type', 'ville', 'pays', 'position', 'participants'], { colonne: 'date', croissant: false }, points),
        parPays(carte, ['categorie', ...colonnes, 'fiabilite'], couleurs),
      ],
    };
    return {
      mesures: [
        vue,
        {
          ...vue,
          libelle: annees,
          signes: [...signes, { libelle: t('legende.annees_passees'), marqueur: { classe: null }, pale: true }],
          frise: { debut: Math.min(...ans), fin: Math.max(...ans) },
        },
      ],
      chiffres: colonnes,
      colonnes,
      regions: [],
      elements: { titre, reperes: points },
    };
  },
};
