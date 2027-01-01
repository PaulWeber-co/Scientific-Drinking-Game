import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Eigener Build für den Prototyp „Pegel 2.0". Er teilt sich mit der
 * veröffentlichten App nur die Werkzeuge und `src/lib/haptics.ts` – nichts
 * davon landet in `dist/`, im Service Worker oder auf GitHub Pages.
 *
 *   npm run dev:v2     http://localhost:5174/v2.html
 *   npm run build:v2   dist-v2/v2.html
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5174, open: '/v2.html' },
  build: {
    outDir: 'dist-v2',
    target: 'es2020',
    // Schriften wandern als Data-URI ins CSS: `npm run build:v2` erzeugt am
    // Ende eine einzige HTML-Datei, die man verschicken kann.
    assetsInlineLimit: 400_000,
    rollupOptions: { input: 'v2.html', output: { inlineDynamicImports: true } },
  },
});
