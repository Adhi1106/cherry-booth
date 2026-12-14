# Cherry Booth

A pixel-art photobooth that runs in the browser. Photos stay on the device.

```bash
npm install
npm run dev        # local server
npm run check      # lint, unit tests, build, Playwright flows
```

- `src/` — vanilla JS modules, no UI framework. `main.js` wires the page together.
- `public/` — fonts (WOFF2, with licences), images, icons, manifest.
- `build/sw-template.js` — service worker; `vite.config.js` fills in the file list and a
  content hash on every build, so each deploy replaces the cache.
- `tests/unit` — Vitest. `tests/e2e` — Playwright against the production build, with
  Chromium's fake camera.
- `npm run images` regenerates the icons and the social preview image.

Vercel runs `npm ci && npm run build` and serves `dist/`, which is not committed.

## Analytics

`src/analytics.js` reports anonymous events (capture started and finished, layout and theme
chosen, strip saved, shared and printed, animation exported) through Vercel Web Analytics.
It is off until Web Analytics is enabled for the project in the Vercel dashboard; with it
off the script is simply absent and the app behaves the same. Custom events need a Vercel
plan that includes them. Event data is limited to fixed layout, theme and format names, and
page views are sent without query or fragment.
