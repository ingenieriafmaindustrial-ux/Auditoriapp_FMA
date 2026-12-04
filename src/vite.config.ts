import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

// Versión de la app: número en package.json (se sube en cada publicación) + marca de compilación única.
// Las novedades de cada versión se escriben en novedades.json (la primera entrada es la actual).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };
const BUILD = new Date().toISOString().slice(0, 16).replace('T', ' ');
const ID_BUILD = `${pkg.version}+${Date.now().toString(36)}`;

/** Publica /version.json: la app lo consulta para saber si hay una versión nueva en Netlify. */
function versionJson(): Plugin {
  return {
    name: 'fma-version-json',
    apply: 'build',
    generateBundle() {
      let cambios: string[] = [];
      try {
        const nov = JSON.parse(readFileSync(new URL('./novedades.json', import.meta.url), 'utf-8')) as { version: string; cambios: string[] }[];
        cambios = nov.find((n) => n.version === pkg.version)?.cambios ?? [];
      } catch { /* sin novedades */ }
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, id: ID_BUILD, build: BUILD, cambios }) });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), versionJson()],
  // Versión visible en la app y en el registro de errores
  define: { __APP_BUILD__: JSON.stringify(BUILD), __APP_VERSION__: JSON.stringify(pkg.version), __APP_ID_BUILD__: JSON.stringify(ID_BUILD) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          docx: ['docx'],
          react: ['react', 'react-dom', 'react-router-dom'],
        },
      },
    },
  },
});
