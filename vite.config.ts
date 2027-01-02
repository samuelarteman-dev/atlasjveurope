import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const lire = (chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));

/** Les seuls textes présents dans index.html viennent aussi de contenu/. */
const textesDeLaPage = (): Plugin => ({
  name: 'atlas-textes',
  transformIndexHtml(html) {
    const atlas = lire('./contenu/atlas.json');
    const libelles = lire('./contenu/interface.json');
    return html
      .replaceAll('%TITRE%', atlas.titre)
      .replaceAll('%DESCRIPTION%', atlas.introduction)
      .replaceAll('%SANS_JAVASCRIPT%', libelles.accessibilite.sans_javascript);
  },
});

export default defineConfig({
  base: './',
  plugins: [textesDeLaPage(), viteSingleFile({ removeViteModuleLoader: true })],
  build: { target: 'es2022', assetsInlineLimit: 100_000_000, cssCodeSplit: false },
});
