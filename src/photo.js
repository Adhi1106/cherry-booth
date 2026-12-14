import { newCanvas } from './canvas.js';
import { coverRect, cropBox, photoScale, sourceSize } from './layout.js';
import { forgetGrade } from './filters.js';

// A photo is { source, canvas, crop, blob, frame, burst }: the uncropped original (capped at
// sourceLimit), the cropped frame at photoScale, the crop that links them, a cached JPEG of
// the source, and the slot size the crop was drawn for.

export function drawPhoto(context, source, sourceWidth, sourceHeight, offsetY = 0, mirrored = false) {
  const { width, height } = context.canvas;
  const cover = coverRect(sourceWidth, sourceHeight, width, height);
  context.save();
  if (mirrored) {
    context.translate(width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(source, cover.x, offsetY + cover.y, cover.width, cover.height, 0, 0, width, height);
  context.restore();
}

// Copies an image, video frame or slice of one into a canvas no longer than sourceLimit.
export function toSource(image, width, height, { offsetY = 0, mirrored = false } = {}) {
  const size = sourceSize(width, height);
  const canvas = newCanvas(size.width, size.height);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  if (mirrored) {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(image, 0, offsetY, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function drawCrop(photo) {
  const { frame } = photo;
  const width = frame.width * photoScale;
  const height = frame.height * photoScale;
  if (!photo.canvas || photo.canvas.width !== width || photo.canvas.height !== height) {
    photo.canvas = newCanvas(width, height);
  }
  const box = cropBox(photo.source, photo.crop, frame);
  const context = photo.canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(photo.source, box.x, box.y, box.width, box.height, 0, 0, width, height);
  forgetGrade(photo.canvas);
}

export function makePhoto(source, frame, crop = null) {
  const photo = {
    source, blob: null, burst: null, canvas: null, crop: { zoom: 1, x: 0, y: 0, ...crop },
    frame: { width: frame.width, height: frame.height },
  };
  drawCrop(photo);
  return photo;
}

// Frees the cropped copy of a photo that is only kept for undo. drawCrop rebuilds it.
export function shelvePhoto(photo) {
  if (!photo.canvas) return;
  forgetGrade(photo.canvas);
  photo.canvas.width = 0;
  photo.canvas.height = 0;
  photo.canvas = null;
}

export function loadImage(url) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

export async function photoFromBlob(blob, frame, crop = null) {
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadImage(url);
    return makePhoto(toSource(image, image.naturalWidth, image.naturalHeight), frame, crop);
  } finally {
    URL.revokeObjectURL(url);
  }
}
