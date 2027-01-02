/** Écarte des cercles qui se marchent dessus, sans hasard : deux dessins de la même carte sont identiques. */
import { forceCollide, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';

export interface Cercle {
  x: number;
  y: number;
  r: number;
  /** Un cercle fixe repousse les autres et ne bouge pas. */
  fixe?: boolean;
}
type Noeud = SimulationNodeDatum & { r: number; ax: number; ay: number };

export function ecarter(cercles: Cercle[], marge: number): [number, number][] {
  const noeuds: Noeud[] = cercles.map(({ x, y, r, fixe }) => ({ x, y, r, ax: x, ay: y, ...(fixe ? { fx: x, fy: y } : {}) }));
  forceSimulation(noeuds)
    .force('x', forceX<Noeud>((n) => n.ax).strength(0.12))
    .force('y', forceY<Noeud>((n) => n.ay).strength(0.12))
    .force('chocs', forceCollide<Noeud>((n) => n.r + marge).strength(1).iterations(6))
    .stop()
    .tick(120);
  return noeuds.map((n) => [n.x!, n.y!]);
}
