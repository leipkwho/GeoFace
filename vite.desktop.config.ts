import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

/**
 * Isolated production build config for the Tauri v2 Windows desktop installer.
 * Strictly bundles desktop.html -> dist-desktop/ without the Admin Console or API/DB docs.
 */
export default defineConfig({
  base: './',
  publicDir: false,
  define: {
    'import.meta.env.VITE_DESKTOP_ONLY': JSON.stringify('true'),
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': import.meta.dirname,
    },
  },
  build: {
    outDir: 'dist-desktop',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, 'desktop.html'),
    },
  },
});
