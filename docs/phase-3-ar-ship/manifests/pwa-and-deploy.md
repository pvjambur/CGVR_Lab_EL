# PWA and deploy (use exactly)

## Icons
Copy `docs/phase-3-ar-ship/manifests/icons/*` to `public/icons/`. Add to `index.html` and `ar.html`:
```html
<link rel="icon" href="/icons/icon-192.png" type="image/png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta name="theme-color" content="#12151b">
```

## vite-plugin-pwa (in vite.config.js)
```js
import { VitePWA } from 'vite-plugin-pwa';
VitePWA({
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
    start_url: '/',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,png,json,webmanifest,glb}'],
    maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
    navigateFallbackDenylist: [/^\/ar\.html/]
  }
})
```

## Deployment: you push, Vercel builds
Claude Code never deploys. You connected Vercel to the GitHub repo in SETUP_GUIDE step 8, so:
1. Claude Code finishes a prompt with HANDOVER.
2. You run the suggested commit, then `git push`.
3. Vercel builds `main` and publishes to your production URL in about a minute (watch it on vercel.com or in the GitHub commit status).
4. Tell Claude Code the URL; it runs `npm run smoke:prod -- <url>` against production.

The QR code uses `location.origin`, so it points at production automatically when the app is opened from the Vercel URL.

## LAN fallback (no internet on demo day)
`npm run dev:https` serves over HTTPS on the laptop's LAN IP with a self-signed certificate. Phone and laptop on the same hotspot; open `https://<laptop-ip>:5173/ar.html?demo=1` on the phone and accept the warning. WebXR may refuse on a self-signed origin on some phones; the recorded video is the last fallback.
