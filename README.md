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
