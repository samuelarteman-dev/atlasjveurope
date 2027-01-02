/** Lecture d'un CSV (RFC 4180). Aucune valeur n'est convertie ni nettoyée. */
export type Ligne = Record<string, string>;

export function lireCsv(texte: string): { colonnes: string[]; lignes: Ligne[] } {
  const rangees: string[][] = [];
  let rangee: string[] = [];
  let cellule = '';
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') {
        cellule += '"';
        i++;
      } else if (c === '"') entreGuillemets = false;
      else cellule += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === ',') {
      rangee.push(cellule);
      cellule = '';
    } else if (c === '\n') {
      rangee.push(cellule.replace(/\r$/, ''));
      rangees.push(rangee);
      rangee = [];
      cellule = '';
    } else cellule += c;
  }
  if (cellule !== '' || rangee.length) {
    rangee.push(cellule);
    rangees.push(rangee);
  }
  const colonnes = rangees.shift() ?? [];
  const lignes = rangees.map((r) => Object.fromEntries(colonnes.map((c, i) => [c, r[i] ?? ''])));
  return { colonnes, lignes };
}
