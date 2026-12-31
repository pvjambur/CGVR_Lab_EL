import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pwa = VitePWA({
  registerType: 'autoUpdate',
  devOptions: { enabled: false },
  includeAssets: ['icons/*.png', 'samples/*', 'models/*', 'demo/*.glb'],
  manifest: {
    name: 'PlanWalk',
    short_name: 'PlanWalk',
    description: 'Walk through a floor plan, furnish it, test furniture fit, view it in AR.',
    theme_color: '#12151b',
    background_color: '#f6f3ee',
    display: 'standalone',
    start_url: '/?app',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,png,json,webmanifest,glb,woff2}'],
    maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
    navigateFallbackDenylist: [/^\/ar\.html/],
  },
});

export default defineConfig(({ mode }) => ({
  // GROQ_API_KEY (the name set in Vercel) is passed to the browser alongside VITE_ vars.
  envPrefix: ['VITE_', 'GROQ_'],
  plugins: mode === 'https' ? [tailwindcss(), basicSsl(), pwa] : [tailwindcss(), pwa],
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
