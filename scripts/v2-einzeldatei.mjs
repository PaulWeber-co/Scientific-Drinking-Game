// Packt den v2-Build in eine einzige HTML-Datei: Skript und Styles wandern
// hinein, Schriften stecken schon als Data-URI im CSS. So lässt sich der
// Prototyp verschicken oder irgendwo hochladen, ohne dass Pfade brechen.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist-v2';
let html = readFileSync(join(dir, 'v2.html'), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, file) =>
  `<style>${readFileSync(join(dir, file), 'utf8')}</style>`,
);
let script = '';
html = html.replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/, (_, file) => {
  script = readFileSync(join(dir, file), 'utf8').replaceAll('</script', '<\\/script');
  return '';
});
if (!script) throw new Error('Kein Skript gefunden – hat sich die Ausgabe von Vite geändert?');
html = html.replace('</body>', () => `<script type="module">${script}</script>\n</body>`);

const out = join(dir, 'pegel-2.html');
writeFileSync(out, html);
console.log(`${out}  ${Math.round(html.length / 1024)} KB`);
