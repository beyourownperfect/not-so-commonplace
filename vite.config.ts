import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base so GitHub Pages works under any repo subpath (/<repo-name>/)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          pdfjs: ['pdfjs-dist'],
          motion: ['framer-motion'],
          vendor: ['react', 'react-dom', 'dexie', 'zod', 'zustand', 'jszip', 'd3-force'],
        },
      },
    },
  },
});
