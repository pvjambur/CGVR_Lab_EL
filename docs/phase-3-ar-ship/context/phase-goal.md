# Phase 3 goal: on the phone, saved, shipped, demo-proof

By the end of this phase:
1. Layouts autosave in the browser and can be downloaded and opened as JSON; "Reset to sample" exists.
2. The AR tab on the laptop shows a QR code (at least 420 px). Scanning it opens `ar.html`, which rebuilds the same furnished house from the link with the same builders and models, shows it in a 3D preview, and offers "View in your space": tabletop 1:50 or life size.
3. Android Chrome with ARCore places it through WebXR. iPhone Safari opens it in AR Quick Look (model-viewer builds the USDZ on the fly).
4. Hosted fallback models (`/demo/house-mini.glb`, `/demo/house-full.glb`) work through `ar.html?demo=1` on any AR phone.
5. The app is installable (PWA) and live on Vercel; you deploy by pushing to GitHub.
6. Demo mode (`?demo=1`) walks the presenter through the 8 demo steps with a Next button that sets up each step.
7. `npm run smoke:p3` (production build) and `npm run smoke:prod -- <url>` (live site) both print `SMOKE: GREEN`.

## Quality bar
- Phone: the AR page loads in under 4 seconds on 4G; GLB under 5 MB.
- The house in AR matches the laptop: rooms, furniture positions, floors, doors.
- The QR code scans from 50 cm off a laptop screen.
