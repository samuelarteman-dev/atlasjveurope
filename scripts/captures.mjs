/**
 * Captures de contrôle dans captures/, depuis dist/index.html ouvert comme un fichier local.
 * Demande Playwright et Chromium sur la machine.
 * Usage : npm run captures, ou node scripts/captures.mjs 2 10 pour ces cartes seulement. 0 : sommaire, fiches et sources.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const page = new URL('../dist/index.html', import.meta.url).href;
mkdirSync('captures', { recursive: true });

const ecrans = { bureau: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const parCarte = {
  0: { sommaire: '#/', 'pays-FI': '#/pays/FI', 'pays-GB': '#/pays/GB', 'pays-MT': '#/pays/MT', sources: '#/sources', 'sources-4': '#/sources?carte=4' },
  1: { europe: '', zone: '/zone/nord', pays: '/pays/BE', tableau: '?vue=tableau' },
  2: { europe: '', poles: '?bascule=2', zone: '/zone/sud', pays: '/pays/CY', 'pays-poles': '/pays/PL?bascule=2', tableau: '?vue=tableau' },
  3: { europe: '', tencent: '?choix=tencent', zone: '/zone/nord', pays: '/pays/SE?repere=dice', tableau: '?vue=tableau' },
  4: { europe: '', playrix: '?choix=playrix', sondage: '?bascule=2', pays: '/pays/CY', zone: '/zone/balkans', tableau: '?vue=tableau' },
  5: { europe: '', zone: '/zone/ouest', pays: '/pays/BE', tableau: '?vue=tableau' },
  6: { europe: '', zone: '/zone/centre', pays: '/pays/AT', tableau: '?vue=tableau' },
  7: { europe: '', decennie: '?choix=2000', zone: '/zone/iles', pays: '/pays/RU', tableau: '?vue=tableau' },
  8: { europe: '', habitants: '?bascule=2', zone: '/zone/nord', pays: '/pays/FI', 'hors-ue': '/pays/GB', tableau: '?vue=tableau' },
  9: { europe: '', annee: '?bascule=2&choix=2024', zone: '/zone/ouest', pays: '/pays/FR', tableau: '?vue=tableau' },
  10: { europe: '', zone: '/zone/balkans', pays: '/pays/ES?repere=galice', absent: '/pays/ME', tableau: '?vue=tableau' },
};
const voulues = process.argv.slice(2);
const travaux = Object.keys(ecrans).flatMap((ecran) =>
  Object.entries(parCarte)
    .filter(([carte]) => !voulues.length || voulues.includes(carte))
    .flatMap(([carte, vues]) => Object.entries(vues).map(([vue, fin]) => ({ ecran, carte, vue, fin }))),
);

const navigateur = await chromium.launch();
const contextes = {};
for (const [ecran, viewport] of Object.entries(ecrans))
  contextes[ecran] = await navigateur.newContext({
    viewport,
    deviceScaleFactor: 2,
    hasTouch: ecran === 'mobile',
    isMobile: ecran === 'mobile',
  });

async function capturer({ ecran, carte, vue, fin }) {
  const nom = `${carte.padStart(2, '0')}-${ecran}-${vue}`;
  const onglet = await contextes[ecran].newPage();
  onglet.on('console', (m) => m.type() === 'error' && console.error(nom, m.text()));
  onglet.on('pageerror', (e) => console.error(nom, e.message));
  await onglet.goto(page + (fin.startsWith('#') ? fin : `#/carte/${carte}${fin}`));
  await onglet.waitForSelector('html[data-pret]', { timeout: 8000 });
  // Les mini-cartes arrivent une par une, après la page.
  await onglet.waitForFunction(() => [...document.querySelectorAll('.mini-carte')].every((v) => v.querySelector('.pays')), null, { timeout: 8000 });
  await onglet.waitForTimeout(350);
  await onglet.screenshot({ path: `captures/${nom}.png` });
  await onglet.screenshot({ path: `captures/${nom}-entier.png`, fullPage: true });
  const deborde = await onglet.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (deborde > 0) console.error(nom, `débordement horizontal de ${deborde} px`);
  await onglet.close();
}
await Promise.all(
  [0, 1, 2].map(async () => {
    for (let travail = travaux.shift(); travail; travail = travaux.shift()) await capturer(travail);
  }),
);
await navigateur.close();
