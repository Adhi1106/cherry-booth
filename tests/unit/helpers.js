import { createCanvas } from '@napi-rs/canvas';
import { setCanvasFactory } from '../../src/canvas.js';

setCanvasFactory(createCanvas);

export function solid(width, height, color) {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);
  return canvas;
}

export function pixel(canvas, x, y) {
  return Array.from(canvas.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data);
}

export const near = (actual, expected, tolerance = 3) =>
  actual.length === expected.length && actual.every((value, index) => Math.abs(value - expected[index]) <= tolerance);

export { createCanvas };
