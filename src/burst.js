import { canvasBlob, newCanvas } from './canvas.js';
import { cropBox, sourceSize } from './layout.js';

// A burst is a handful of small frames from the second before a shot, kept as one JPEG
// sheet (frames side by side) so that it costs about a hundred kilobytes, not megabytes.
// photo.burst is { blob, count, width, height } or null.
export const burstLimits = { frames: 8, side: 320, interval: 110 };

export const burstFrameSize = (width, height) => sourceSize(width, height, burstLimits.side);

// Forward then back again, so the loop has no jump: 0 1 2 3 2 1.
export function pingPong(count) {
  const forward = Array.from({ length: count }, (_, index) => index);
  return count > 2 ? [...forward, ...forward.slice(1, -1).reverse()] : forward;
}

// Which burst frame a photo shows at step `index` of `total`. Short bursts hold their first
// frame, so every photo lands on its still at the same moment.
export const burstIndex = (count, index, total) => Math.max(0, index - (total - count));

// The part of one burst frame that the photo's crop shows, in burst-frame pixels.
export function burstCrop(photo) {
  const box = cropBox(photo.source, photo.crop, photo.frame);
  const ratio = photo.burst.width / photo.source.width;
  return { x: box.x * ratio, y: box.y * ratio, width: box.width * ratio, height: box.height * ratio };
}

// Joins small frames, oldest first, and the final still into a burst.
export async function packBurst(frames, still) {
  const size = burstFrameSize(still.width, still.height);
  const sheet = newCanvas(size.width * (frames.length + 1), size.height);
  const context = sheet.getContext('2d');
  frames.forEach((frame, index) => context.drawImage(frame, index * size.width, 0, size.width, size.height));
  context.drawImage(still, frames.length * size.width, 0, size.width, size.height);
  const blob = await canvasBlob(sheet, 'image/jpeg', 0.82);
  sheet.width = 0;
  sheet.height = 0;
  return blob ? { blob, count: frames.length + 1, ...size } : null;
}

// A saved burst, checked. Anything odd is dropped rather than trusted.
export function readBurst(burst) {
  const whole = value => Number.isInteger(value) && value > 0;
  if (!burst?.blob || !whole(burst.count) || !whole(burst.width) || !whole(burst.height)) return null;
  if (burst.count > 24 || burst.width > 640 || burst.height > 640) return null;
  return { blob: burst.blob, count: burst.count, width: burst.width, height: burst.height };
}
