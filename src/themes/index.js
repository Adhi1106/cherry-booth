import { registerPack, spriteLabels } from '../sprites.js';
import autumn from './sprites/autumn.js';
import cherry from './sprites/cherry.js';
import cleangirl from './sprites/cleangirl.js';
import coquette from './sprites/coquette.js';
import cottagecore from './sprites/cottagecore.js';
import darkacademia from './sprites/darkacademia.js';
import film from './sprites/film.js';
import grunge from './sprites/grunge.js';
import kawaii from './sprites/kawaii.js';
import vaporwave from './sprites/vaporwave.js';
import winter from './sprites/winter.js';
import y2k from './sprites/y2k.js';

// An aesthetic sets a whole look in one tap: paper, filter and strength, photo effects,
// caption font, frame details and a matching sticker collection. Every part can still be
// changed on its own afterwards. Each part is looked up by name, so a saved strip that
// names something unknown falls back to the Cherry default.

// Caption fonts. `file` is fetched from /fonts/themes/ only when the font is first used.
// `scale` evens out fonts that run small or large at the same point size.
export const fonts = [
  { id: 'pixelify', name: 'Pixelify Sans', family: 'Pixelify', weight: 700, scale: 1 },
  { id: 'dm-sans', name: 'DM Sans', family: '"DM Sans"', weight: 700, scale: 0.9 },
  { id: 'parisienne', name: 'Parisienne', family: '"Booth Parisienne"', weight: 400, scale: 1.2, file: 'parisienne' },
  { id: 'audiowide', name: 'Audiowide', family: '"Booth Audiowide"', weight: 400, scale: 0.82, file: 'audiowide' },
  { id: 'courier-prime', name: 'Courier Prime', family: '"Booth Courier Prime"', weight: 700, scale: 0.9, file: 'courier-prime' },
  { id: 'caveat', name: 'Caveat', family: '"Booth Caveat"', weight: 700, scale: 1.25, file: 'caveat' },
  { id: 'im-fell-english', name: 'IM Fell English', family: '"Booth IM Fell English"', weight: 400, scale: 1, file: 'im-fell-english' },
  { id: 'fredoka', name: 'Fredoka', family: '"Booth Fredoka"', weight: 600, scale: 0.95, file: 'fredoka' },
  { id: 'permanent-marker', name: 'Permanent Marker', family: '"Booth Permanent Marker"', weight: 400, scale: 0.9, file: 'permanent-marker' },
  { id: 'orbitron', name: 'Orbitron', family: '"Booth Orbitron"', weight: 700, scale: 0.8, file: 'orbitron' },
  { id: 'jost', name: 'Jost', family: '"Booth Jost"', weight: 400, scale: 0.95, file: 'jost' },
  { id: 'amatic-sc', name: 'Amatic SC', family: '"Booth Amatic SC"', weight: 700, scale: 1.35, file: 'amatic-sc' },
  { id: 'berkshire-swash', name: 'Berkshire Swash', family: '"Booth Berkshire Swash"', weight: 400, scale: 1, file: 'berkshire-swash' },
];
export const findFont = id => fonts.find(font => font.id === id) ?? fonts[0];

// Papers that come with an aesthetic. `pattern` is drawn over the base colour.
export const themePapers = [
  { name: 'Blush lace', color: '#fde4ec', matte: '#f6cfdc', ink: '#9c4f6c' },
  { name: 'Chrome', color: '#d9dce6', matte: '#b4b9ca', ink: '#d81b82', pattern: { type: 'chrome' } },
  { name: 'Film black', color: '#171413', matte: '#2e2826', ink: '#f1e6d0', pattern: { type: 'speckle', color: '#ffffff', alpha: 0.05 } },
  { name: 'Gingham', color: '#fbf6e6', matte: '#dfe6c8', ink: '#4a6540', pattern: { type: 'check', color: '#a9c594', size: 34, alpha: 0.33 } },
  { name: 'Old leather', color: '#35261d', matte: '#574132', ink: '#e8d5ae', pattern: { type: 'speckle', color: '#000000', alpha: 0.12 } },
  { name: 'Candy dots', color: '#fff1f8', matte: '#d6f2ec', ink: '#7d5fb0', pattern: { type: 'dots', colors: ['#ffc7e0', '#c5ecff', '#fff0a8', '#cdf3d4', '#dccbff'], size: 46 } },
  { name: 'Photocopy', color: '#121212', matte: '#2c2c2c', ink: '#f2f0ea', pattern: { type: 'speckle', color: '#ffffff', alpha: 0.1 } },
  { name: 'Sunset', color: '#ff7eb6', matte: '#3a1c6e', ink: '#34115e', pattern: { type: 'sunset', colors: ['#2d1b69', '#b5179e', '#ff5fa8', '#ffb37a', '#ffe1a8'], grid: '#43f5e3' } },
  { name: 'Oat', color: '#f3ebe0', matte: '#e5d9c8', ink: '#75604f' },
  { name: 'Autumn plaid', color: '#f6e4c6', matte: '#e3c79b', ink: '#7a3a18', pattern: { type: 'check', color: '#c8642a', size: 48, alpha: 0.2 } },
  { name: 'Frost', color: '#e4f0fb', matte: '#c9dcf0', ink: '#24477a', pattern: { type: 'dots', colors: ['#ffffff'], size: 38 } },
];

// Frame details: borders, corner shapes and decoration. `id` is what gets saved.
// `mark` is the little picture above the caption.
export const frames = [
  { id: 'cherry', name: 'Classic', mark: 'cherries' },
  { id: 'coquette', name: 'Lace and bows', mark: 'coquette:bow', radius: 20, photoBorder: { color: '#fffafc', width: 7 }, scallop: '#fffafc' },
  { id: 'y2k', name: 'Chrome bubble', mark: 'y2k:star', radius: 34, photoBorder: { color: '#ff3fa4', width: 6 }, sheetBorder: { color: '#8f96ab', width: 6, inset: 8, radius: 16 }, corners: 'y2k:star' },
  { id: 'film', name: 'Film strip', mark: 'film:canister', sprockets: '#f1e6d0', dateStamp: '#ff9d3c', photoBorder: { color: '#3a3230', width: 2 } },
  { id: 'cottagecore', name: 'Stitched', mark: 'cottagecore:daisy', radius: 10, photoBorder: { color: '#fffdf4', width: 8 }, stitch: '#6f8f5c' },
  { id: 'darkacademia', name: 'Gilt', mark: 'darkacademia:candle', photoBorder: { color: '#c19a55', width: 3 }, sheetBorder: { color: '#c19a55', width: 2, inset: 10, radius: 0, double: 6 } },
  { id: 'kawaii', name: 'Bubbly', mark: 'kawaii:star', radius: 44, photoBorder: { color: '#ffffff', width: 9 }, footerRow: ['kawaii:cloud', 'kawaii:heart'] },
  { id: 'grunge', name: 'Torn and taped', mark: 'grunge:star', photoBorder: { color: '#f2f0ea', width: 5 }, torn: '#f2f0ea', tape: 'rgba(233, 226, 200, 0.82)' },
  { id: 'vaporwave', name: 'Neon', mark: 'vaporwave:sun', photoBorder: { color: '#43f5e3', width: 5 }, glow: '#ff4fd8' },
  { id: 'cleangirl', name: 'Hairline', mark: null, photoBorder: { color: '#a8917c', width: 1.5 }, sheetBorder: { color: '#a8917c', width: 1.5, inset: 12, radius: 0 } },
  { id: 'autumn', name: 'Cosy', mark: 'autumn:leaf', radius: 12, photoBorder: { color: '#fff6e2', width: 8 }, stitch: '#a5491c', corners: 'autumn:leaf' },
  { id: 'winter', name: 'Sparkle', mark: 'winter:snowflake', radius: 16, photoBorder: { color: '#ffffff', width: 8 }, corners: 'winter:twinkle' },
];
export const findFrame = id => frames.find(frame => frame.id === id) ?? frames[0];

const packs = { cherry, coquette, y2k, film, cottagecore, darkacademia, kawaii, grunge, vaporwave, cleangirl, autumn, winter };

const theme = (id, name, paper, filter, strength, font, effects = {}) =>
  ({ id, name, paper, filter, strength, font, frame: id, effects, pack: packs[id] });

export const themes = [
  theme('cherry', 'Cherry', 'Vanilla', 'Color', 0, 'pixelify'),
  theme('coquette', 'Coquette', 'Blush lace', 'Blush', 45, 'parisienne', { soft: 45, vignette: 12 }),
  theme('y2k', 'Y2K', 'Chrome', 'Pop', 55, 'audiowide', { leak: 25 }),
  theme('film', 'Film', 'Film black', 'Sepia', 35, 'courier-prime', { grain: 55, vignette: 40, leak: 35 }),
  theme('cottagecore', 'Cottagecore', 'Gingham', 'Sepia', 22, 'caveat', { soft: 25, grain: 12 }),
  theme('darkacademia', 'Dark academia', 'Old leather', 'Sepia', 80, 'im-fell-english', { vignette: 55, grain: 25 }),
  theme('kawaii', 'Kawaii', 'Candy dots', 'Blush', 30, 'fredoka', { soft: 35 }),
  theme('grunge', 'Grunge', 'Photocopy', 'B&W', 100, 'permanent-marker', { grain: 80, vignette: 35 }),
  theme('vaporwave', 'Vaporwave', 'Sunset', 'Lavender', 70, 'orbitron', { leak: 45 }),
  theme('cleangirl', 'Clean girl', 'Oat', 'Sepia', 10, 'jost', { soft: 20 }),
  theme('autumn', 'Cosy autumn', 'Autumn plaid', 'Sepia', 42, 'amatic-sc', { vignette: 25, grain: 15 }),
  theme('winter', 'Winter sparkle', 'Frost', 'Lavender', 22, 'berkshire-swash', { soft: 20 }),
];
export const defaultTheme = themes[0];
export const findTheme = id => themes.find(item => item.id === id) ?? null;

// Sticker collections that belong to the aesthetics, in the same shape as the built-in ones.
export const themeCollections = {};
for (const item of themes) {
  registerPack(item.id, item.pack);
  themeCollections[item.name] = Object.keys(item.pack.sprites).map(id => [`${item.id}:${id}`, spriteLabels[`${item.id}:${id}`]]);
}
