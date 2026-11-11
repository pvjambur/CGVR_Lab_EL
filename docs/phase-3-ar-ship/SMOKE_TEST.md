# Phase 3 smoke test (final gate)

## Automated
```bash
npm test
npm run smoke:p3                                   # builds, serves the production build locally, runs ALL checks
npm run smoke:prod -- https://planwalk-xxxx.vercel.app   # same checks against the live site (after you push)
```
| Check | Passes when |
|---|---|
| all p0, p1, p2 checks | still pass on the production build (regression) |
| p3-share-and-ar-page | share URL under 2000 characters; the AR page loads the house in model-viewer; phone-size screenshot |
| p3-ar-bad-link | `ar.html#L=garbage` shows the `[data-error]` card |
| p3-glb-export | tabletop and life-size GLBs export under 5 MB |
| p3-autosave-reload | moving an item survives a reload |
| p3-demo-mode | `[data-demo-card]` appears and 8 Next presses run without console errors |
| p3-pwa-manifest | manifest served with name PlanWalk and 3 icons (production only) |

## Manual (15 minutes, you, with your phone)
1. Push, wait for Vercel, open the production URL on the laptop. AR tab: no localhost warning.
2. Scan the QR with the Android phone. The 3D preview shows the furnished house. Tap "View in your space", point at a table: the house appears at 1:50. Pinch and drag. Switch to Life size.
3. Open `/ar.html?demo=1` on the phone: the hosted model also works.
4. On the laptop: install the app from Chrome's address bar (install icon). It opens standalone.
5. Run through `context/demo-script.md` once end to end with `?demo=1`, timing it (target 5 minutes).
6. Record the backup screen video (laptop) and a phone video of AR.
7. Commit and push the final state.
