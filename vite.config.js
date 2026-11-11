import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  plugins: mode === 'https' ? [tailwindcss(), basicSsl()] : [tailwindcss()],
  // Suppress Lit (model-viewer) dev-mode console warnings in all build modes.
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: 'index.html',
        ar: 'ar.html',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
}));
