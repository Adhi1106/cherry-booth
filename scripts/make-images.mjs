// Draws the app icons and the social preview image into public/. Run with `npm run images`
// after changing the look; the results are committed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import { setCanvasFactory } from '../src/canvas.js';
import { filters } from '../src/filters.js';
import { defaultLayout } from '../src/layout.js';
import { papers } from '../src/options.js';
import { makePhoto, toSource } from '../src/photo.js';
import { renderStrip } from '../src/renderer.js';
import { drawSprite } from '../src/sprites.js';

setCanvasFactory(createCanvas);
GlobalFonts.registerFromPath('public/fonts/pixelify-sans.woff2', 'Pixelify');
GlobalFonts.registerFromPath('public/fonts/dm-sans.woff2', 'DM Sans');
mkdirSync('public/icons', { recursive: true });

function icon(size, padding, name) {
  const canvas = createCanvas(size, size);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffd6e9';
  context.fillRect(0, 0, size, size);
  const inner = Math.round(size * (1 - padding * 2) / 12) * 12;
  drawSprite(context, 'cherries', (size - inner) / 2, (size - inner) / 2, inner);
  writeFileSync(`public/icons/${name}.png`, canvas.toBuffer('image/png'));
}

icon(192, 0.14, 'icon-192');
icon(512, 0.14, 'icon-512');
icon(512, 0.24, 'icon-maskable-512');
icon(180, 0.16, 'apple-touch-icon');

function dots(context, width, height) {
  context.fillStyle = '#fff1f6';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#eec2d6';
  for (let y = 12; y < height; y += 24) {
    for (let x = 12; x < width; x += 24) context.fillRect(x, y, 3, 3);
  }
}

const demo = await loadImage('public/images/demo-poses.webp');
const shot = Math.floor(demo.height / 3);
const photos = defaultLayout.slots.map((slot, index) =>
  makePhoto(toSource(demo, demo.width, shot, { offsetY: index * shot }), slot));
const strip = createCanvas(600, 1350);
renderStrip(strip, {
  layout: defaultLayout, photos, paper: papers[1], filter: filters[0], caption: 'best day ever',
  showDate: false, takenAt: null,
  stickers: [
    { type: 'heart', x: 92, y: 392, size: 120, angle: -12 },
    { type: 'sparkles', x: 520, y: 70, size: 110, angle: 8 },
    { type: 'bow', x: 505, y: 790, size: 130, angle: 10 },
    { type: 'star', x: 88, y: 1120, size: 96, angle: -8 },
  ],
}, { exporting: true });

const og = createCanvas(1200, 630);
const context = og.getContext('2d');
dots(context, 1200, 630);
context.save();
context.translate(250, 322);
context.rotate(-5 * Math.PI / 180);
context.fillStyle = '#e9bad0';
context.fillRect(-118 + 10, -268 + 12, 240, 540);
context.drawImage(strip, -120, -270, 240, 540);
context.strokeStyle = '#68364f';
context.lineWidth = 3;
context.strokeRect(-120, -270, 240, 540);
context.restore();

drawSprite(context, 'cherries', 470, 150, 108);
context.textBaseline = 'alphabetic';
context.font = '700 84px Pixelify';
context.fillStyle = '#ffb7d4';
context.fillText('cherry booth', 595, 238);
context.fillStyle = '#50283d';
context.fillText('cherry', 590, 233);
context.fillStyle = '#a62358';
context.fillText('booth', 590 + context.measureText('cherry ').width, 233);
context.fillStyle = '#805268';
context.font = '600 40px "DM Sans"';
context.fillText('A pixel photobooth in your browser.', 474, 340);
context.fillText('Snap, decorate, print.', 474, 394);
['heart', 'bow', 'star', 'flower', 'bunny', 'sparkles'].forEach((name, index) => {
  drawSprite(context, name, 474 + index * 108, 452, 84);
});
writeFileSync('public/og.png', og.toBuffer('image/png'));
console.log('Wrote icons and og.png');
