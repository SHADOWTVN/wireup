// Vite: runs the app in development and builds it.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  .
  base: './',
  build: {
    
    sourcemap: false,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
