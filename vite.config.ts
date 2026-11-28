// Vite: runs the app in development (`npm run dev`) and builds it (`npm run build`).
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Relative paths in the built page, so it works from any folder, such as a
  // GitHub Pages project site (https://USERNAME.github.io/wireup/).
  base: './',
  build: {
    // No source maps in the published site.
    sourcemap: false,
  },
  server: {
    // Saved circuits belong to the exact address WireUp runs at, so always use
    // the same port. If 5173 is busy (WireUp is already running elsewhere),
    // stop with an error instead of quietly moving to another port, where
    // the saves would seem to be missing.
    port: 5173,
    strictPort: true,
  },
});
