/** Choisit la courbure de chaque flèche pour qu'elles ne se superposent pas. Sans hasard : même carte, mêmes courbes. */
type Point = [number, number];
export interface Arc {
  depart: Point;
  arrivee: Point;
  /** Une flèche qui sort du cadre reste presque droite. */
  sort: boolean;
}

const CHOIX = [0.2, -0.2, 0.34, -0.34, 0.08, -0.08, 0.5, -0.5];
const PAS = 22;
/** Distance sous laquelle deux flèches se gênent, en pixels. */
const GENE = 15;

/** Point de contrôle de la courbe, décalé de côté d'une part de sa longueur. */
export const controle = ([x0, y0]: Point, [x1, y1]: Point, courbure: number): Point => [
  (x0 + x1) / 2 - (y1 - y0) * courbure,
  (y0 + y1) / 2 + (x1 - x0) * courbure,
];

function jalons({ depart, arrivee }: Arc, courbure: number): Point[] {
  const [mx, my] = controle(depart, arrivee, courbure);
  return Array.from({ length: PAS }, (_, i): Point => {
    const f = (i + 1) / (PAS + 0.5);
    const [a, b, c] = [(1 - f) ** 2, 2 * f * (1 - f), f * f];
    return [a * depart[0] + b * mx + c * arrivee[0], a * depart[1] + b * my + c * arrivee[1]];
  });
}

export function courber(arcs: Arc[], largeur: number, hauteur: number): number[] {
  const longueur = ({ depart, arrivee }: Arc): number => Math.hypot(arrivee[0] - depart[0], arrivee[1] - depart[1]);
  const ordre = arcs.map((_, i) => i).sort((a, b) => longueur(arcs[b]) - longueur(arcs[a]));
  const traces: Point[][] = [];
  const choisies: number[] = [];
  const cout = (i: number, courbure: number, jalonnes: Point[]): number => {
    const arc = arcs[i];
    let total = Math.abs(courbure) * 14;
    for (const [x, y] of jalonnes) if (x < 8 || y < 8 || x > largeur - 8 || y > hauteur - 8) total += 12;
    for (let j = 0; j < arcs.length; j++) {
      if (j === i || !traces[j]) continue;
      for (const [x, y] of jalonnes) {
        // Deux flèches d'une même ville se touchent forcément au départ.
        if (Math.hypot(x - arc.depart[0], y - arc.depart[1]) < 34) continue;
        let proche = GENE;
        for (const [u, v] of traces[j]) proche = Math.min(proche, Math.hypot(x - u, y - v));
        total += (GENE - proche) / GENE;
      }
    }
    return total;
  };
  // Un premier placement, des plus longues aux plus courtes, puis deux tours pour reprendre chacune au milieu des autres.
  for (let tour = 0; tour < 3; tour++)
    for (const i of ordre) {
      let meilleur = Infinity;
      for (const courbure of arcs[i].sort ? [0.07, -0.07] : CHOIX) {
        const jalonnes = jalons(arcs[i], courbure);
        const c = cout(i, courbure, jalonnes);
        if (c < meilleur) {
          meilleur = c;
          choisies[i] = courbure;
        }
      }
      traces[i] = jalons(arcs[i], choisies[i]);
    }
  return choisies;
}
