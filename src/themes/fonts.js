import { fonts } from './index.js';

// Theme fonts are self-hosted WOFF2 files fetched the first time a strip uses them.
const loading = new Map();

export function loadFont(font) {
  if (!font.file) return Promise.resolve(true);
  if (!loading.has(font.id)) {
    const face = new FontFace(font.family.replaceAll('"', ''), `url("/fonts/themes/${font.file}.woff2") format("woff2")`,
      { weight: String(font.weight), display: 'swap' });
    loading.set(font.id, face.load().then(loaded => {
      document.fonts.add(loaded);
      return true;
    }).catch(() => {
      // Offline before first use, say. The caption falls back to the pixel font; try again later.
      loading.delete(font.id);
      return false;
    }));
  }
  return loading.get(font.id);
}

export const isFontLoading = font => Boolean(font.file) && !loading.has(font.id);
export { fonts };
