import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const nm = (p: string) => path.resolve(here, 'node_modules', p);

// The site reuses the app's pure logic from ../src/core (sync, encryption, re-sort, graph).
// Their bare imports must resolve from web/node_modules, not the app's.
export default defineConfig({
  // GitHub Pages serves the site under the repository name; CI passes it so a rename just works
  base: process.env.PAGES_BASE ?? '/idea_bucket/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: '@core', replacement: path.resolve(here, '../src/core') },
      { find: /^zod$/, replacement: nm('zod') },
      { find: /^@noble\/ciphers\/(.*)$/, replacement: `${nm('@noble/ciphers')}/$1` },
    ],
  },
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022', sourcemap: false },
});
