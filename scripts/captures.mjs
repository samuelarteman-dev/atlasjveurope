/**
 * Captures de contrôle dans captures/, depuis dist/index.html ouvert comme un fichier local.
 * Demande Playwright et Chromium sur la machine. Usage : npm run captures
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const page = new URL('../dist/index.html', import.meta.url).href;
mkdirSync('captures', { recursive: true });

const ecrans = { bureau: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const vues = {
  europe: '#/carte/8',
  habitants: '#/carte/8?bascule=2',
  zone: '#/carte/8/zone/nord',
  pays: '#/carte/8/pays/FI',
  'hors-ue': '#/carte/8/pays/GB',
  tableau: '#/carte/8?vue=tableau',
};

const navigateur = await chromium.launch();
for (const [ecran, viewport] of Object.entries(ecrans)) {
  const contexte = await navigateur.newContext({
    viewport,
    deviceScaleFactor: 2,
    hasTouch: ecran === 'mobile',
    isMobile: ecran === 'mobile',
  });
  for (const [vue, ancre] of Object.entries(vues)) {
    const onglet = await contexte.newPage();
    onglet.on('console', (m) => m.type() === 'error' && console.error(ecran, vue, m.text()));
    onglet.on('pageerror', (e) => console.error(ecran, vue, e.message));
    await onglet.goto(page + ancre);
    await onglet.waitForSelector('html[data-pret]');
    await onglet.waitForTimeout(350);
    await onglet.screenshot({ path: `captures/${ecran}-${vue}.png` });
    await onglet.screenshot({ path: `captures/${ecran}-${vue}-entier.png`, fullPage: true });
    const deborde = await onglet.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (deborde > 0) console.error(ecran, vue, `débordement horizontal de ${deborde} px`);
    await onglet.close();
  }
  await contexte.close();
}
await navigateur.close();
