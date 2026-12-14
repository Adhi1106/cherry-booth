import { newCanvas } from './canvas.js';

const mono = [.245, .815, .082, -18];

export const filters = [
  { label: 'Color', strength: 0 },
  { label: 'B&W', strength: 100, matrix: [mono, mono, mono] },
  { label: 'Blush', strength: 100, matrix: [
    [1.02, .10, .04, 14],
    [.05, .72, .12, 3],
    [.12, .10, .76, 25],
  ] },
  { label: 'Sepia', strength: 100, matrix: [
    [.41, .70, .10, 12],
    [.30, .58, .10, 5],
    [.19, .42, .12, 0],
  ] },
  { label: 'Lavender', strength: 100, matrix: [
    [.63, .31, .12, 12],
    [.05, .77, .10, 2],
    [.20, .26, .65, 28],
  ] },
  { label: 'Pop', strength: 100, matrix: [
    [1.43, -.30, -.06, -5],
    [-.12, 1.23, -.05, -5],
    [-.12, -.40, 1.59, -5],
  ] },
];

export function gradePhoto(source, target, matrix) {
  const [r, g, b] = matrix;
  const rgba = source.getImageData(0, 0, source.canvas.width, source.canvas.height);
  const { data } = rgba;

  for (let i = 0; i < data.length; i += 4) {
    const red = data[i];
    const green = data[i + 1];
    const blue = data[i + 2];
    data[i] = r[0] * red + r[1] * green + r[2] * blue + r[3];
    data[i + 1] = g[0] * red + g[1] * green + g[2] * blue + g[3];
    data[i + 2] = b[0] * red + b[1] * green + b[2] * blue + b[3];
  }

  target.putImageData(rgba, 0, 0);
}

export function mixPhoto(context, original, graded, strength, x = 0, y = 0,
  width = original.width, height = original.height) {
  context.drawImage(original, x, y, width, height);
  if (graded && strength > 0) {
    context.save();
    context.globalAlpha = strength / 100;
    context.drawImage(graded, x, y, width, height);
    context.restore();
  }
}

const gradeCache = new WeakMap();

export function forgetGrade(canvas) {
  gradeCache.delete(canvas);
}

// Draws a photo with a colour look. The graded copy is cached until the photo or look changes.
export function paintPhoto(context, canvas, x, y, look, width = canvas.width, height = canvas.height) {
  let graded;
  if (look.matrix && look.strength > 0) {
    const cached = gradeCache.get(canvas);
    if (cached?.look === look) {
      graded = cached.canvas;
    } else {
      graded = cached?.canvas ?? newCanvas(canvas.width, canvas.height);
      gradePhoto(canvas.getContext('2d'), graded.getContext('2d'), look.matrix);
      gradeCache.set(canvas, { canvas: graded, look });
    }
  }
  mixPhoto(context, canvas, graded, look.strength, x, y, width, height);
}
