import { burstCrop, burstIndex, pingPong } from './burst.js';
import { newCanvas } from './canvas.js';
import { delay } from './dom.js';
import { buildPalette, encodeGif, indexFrame, nearestColor } from './gif.js';
import { loadImage } from './photo.js';
import { renderStrip } from './renderer.js';
import { state } from './state.js';

// Looping animations of the strip, made from the bursts recorded with each shot. Sizes are
// kept modest on purpose: a video is at most 960 pixels long, a GIF 540.
export const motion = { fps: 10, videoSide: 960, gifSide: 540, loops: 2 };

export function motionSize(sheet, side) {
  const scale = side / Math.max(sheet.width, sheet.height);
  const even = value => Math.max(2, Math.round(value * scale / 2) * 2);
  return { width: even(sheet.width), height: even(sheet.height) };
}

const videoTypes = {
  mp4: ['video/mp4;codecs=avc1.42E01E', 'video/mp4'],
  webm: ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'],
};

function videoType(kind) {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  return videoTypes[kind].find(type => MediaRecorder.isTypeSupported(type)) ?? null;
}

// What this browser can make. GIF is encoded here, so it is always on the list.
export function motionFormats() {
  return [
    { id: 'mp4', label: 'MP4 video', extension: 'mp4', type: videoType('mp4') },
    { id: 'webm', label: 'WebM video', extension: 'webm', type: videoType('webm') },
    { id: 'gif', label: 'GIF', extension: 'gif', type: 'image/gif' },
  ].filter(format => format.type);
}

export const hasMotion = () => state.photos.some(photo => photo.burst);

// Cuts a photo's burst into frames cropped and sized for its slot.
async function burstFrames(photo, slot, pixelsPerUnit) {
  const url = URL.createObjectURL(photo.burst.blob);
  try {
    const sheet = await loadImage(url);
    const box = burstCrop(photo);
    return Array.from({ length: photo.burst.count }, (_, index) => {
      const canvas = newCanvas(Math.round(slot.width * pixelsPerUnit), Math.round(slot.height * pixelsPerUnit));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.imageSmoothingQuality = 'high';
      context.drawImage(sheet, index * photo.burst.width + box.x, box.y, box.width, box.height, 0, 0, canvas.width, canvas.height);
      return canvas;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Draws each distinct frame of the animated strip once, and says in what order to play them.
async function stripFrames(side) {
  const { layout } = state;
  const size = motionSize(layout.sheet, side);
  const pixelsPerUnit = size.width / layout.sheet.width;
  const photos = state.photos.slice(0, layout.slots.length);
  const bursts = await Promise.all(photos.map((photo, index) =>
    (photo.burst ? burstFrames(photo, layout.slots[index], pixelsPerUnit).catch(() => null) : null)));
  const total = Math.max(1, ...bursts.map(frames => frames?.length ?? 0));
  const canvases = [];
  for (let step = 0; step < total; step += 1) {
    const canvas = newCanvas(size.width, size.height);
    renderStrip(canvas, {
      ...state,
      photos: photos.map((photo, index) =>
        (bursts[index] ? { canvas: bursts[index][burstIndex(bursts[index].length, step, total)] } : photo)),
    }, { exporting: true });
    canvases.push(canvas);
    await delay(0);
  }
  return { ...size, canvases, order: pingPong(total) };
}

async function makeGif() {
  const { width, height, canvases, order } = await stripFrames(motion.gifSide);
  const pixels = canvases.map(canvas => canvas.getContext('2d').getImageData(0, 0, width, height).data);
  const colors = buildPalette(pixels);
  const nearest = nearestColor(colors);
  const indexed = [];
  for (const frame of pixels) {
    indexed.push(indexFrame(frame, width, nearest));
    await delay(0);
  }
  const gif = encodeGif({ width, height, palette: colors.palette, delay: 1000 / motion.fps, frames: order.map(index => indexed[index]) });
  return new Blob([gif], { type: 'image/gif' });
}

// Plays the frames onto a canvas in real time while MediaRecorder films it.
async function makeVideo(type) {
  const { width, height, canvases, order } = await stripFrames(motion.videoSide);
  const stage = newCanvas(width, height);
  const context = stage.getContext('2d');
  context.drawImage(canvases[order[0]], 0, 0);
  const stream = stage.captureStream(motion.fps * 3);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2_500_000 });
  const chunks = [];
  recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
  const finished = new Promise((resolve, reject) => {
    recorder.addEventListener('stop', resolve, { once: true });
    recorder.addEventListener('error', event => reject(event.error ?? new Error('Recording failed')), { once: true });
  });
  recorder.start();
  try {
    for (let loop = 0; loop < motion.loops; loop += 1) {
      for (const index of order) {
        context.drawImage(canvases[index], 0, 0);
        await delay(1000 / motion.fps);
      }
    }
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
  }
  await finished;
  for (const track of stream.getTracks()) track.stop();
  if (!chunks.length) throw new Error('Nothing was recorded');
  return new Blob(chunks, { type: type.split(';')[0] });
}

export const makeMotion = format => (format.id === 'gif' ? makeGif() : makeVideo(format.type));
