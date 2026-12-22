// Junta toda la app en un solo archivo que se abre con doble clic: AnalizarPoomsae.html
import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['js/app.js'], bundle: true, format: 'iife', charset: 'utf8', write: false });
const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = await readFile('css/styles.css', 'utf8');
const swap = (html, from, to) => {
  if (!html.includes(from)) throw new Error(`No encuentro ${from} en index.html`);
  return html.replace(from, () => to);
};
let html = await readFile('index.html', 'utf8');
html = swap(html, '<link rel="stylesheet" href="css/styles.css" />', `<style>\n${css}</style>`);
html = swap(html, '<script type="module" src="js/app.js"></script>', `<script>\n${js}</script>`);
html = swap(html, '<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Archivo generado con "npm run build". No lo edites: cambia index.html, css/ o js/. -->');
await writeFile('AnalizarPoomsae.html', html);
