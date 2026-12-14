import { newCanvas } from './canvas.js';
import { gradeCpu } from './grade-cpu.js';
import { createGlGrader } from './grade-gl.js';

const mono = [.245, .815, .082, -18];

// Colour looks are 3x4 matrices over 0..255 channels: three weights and an offset per row.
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

// Effects layered on top of the colour look, each 0..100.
export const effectNames = ['grain', 'vignette', 'leak', 'soft'];
export const noEffects = () => ({ grain: 0, vignette: 0, leak: 0, soft: 0 });

// Everything the grader needs for one photo, as plain numbers.
export function makeLook(filter, effects = {}) {
  const amount = name => Math.max(0, Math.min(100, Number(effects[name]) || 0)) / 100;
  return {
    matrix: filter.matrix ?? null,
    strength: filter.matrix ? Math.max(0, Math.min(100, filter.strength)) / 100 : 0,
    grain: amount('grain'), vignette: amount('vignette'), leak: amount('leak'), soft: amount('soft'),
  };
}

export const isNeutral = look =>
  (!look.matrix || look.strength === 0) && !look.grain && !look.vignette && !look.leak && !look.soft;

const lookKey = look => JSON.stringify([look.matrix && look.strength ? [look.matrix, look.strength] : 0,
  look.grain, look.vignette, look.leak, look.soft]);

// WebGL does the grading where it can. The CPU path gives the same look without it.
let gl;
let glFailed = false;
export let renderer = 'cpu';

export function gradeInto(source, target, look) {
  if (!glFailed) {
    try {
      gl ??= createGlGrader();
      if (gl && gl.grade(source, target, look)) {
        renderer = 'webgl';
        return;
      }
    } catch {
      // Fall through to the CPU.
    }
    glFailed = !gl || gl.lost();
    if (glFailed) gl = null;
  }
  renderer = 'cpu';
  gradeCpu(source, target, look);
}

const gradeCache = new WeakMap();

export function forgetGrade(canvas) {
  gradeCache.delete(canvas);
}

// Draws a photo with its look. The graded copy is cached until the photo or the look changes,
// and the preview and the export both draw from that same copy.
export function paintPhoto(context, canvas, x, y, look, width = canvas.width, height = canvas.height) {
  if (isNeutral(look)) {
    context.drawImage(canvas, x, y, width, height);
    return;
  }
  const key = lookKey(look);
  let cached = gradeCache.get(canvas);
  if (cached?.key !== key) {
    const graded = cached?.canvas ?? newCanvas(canvas.width, canvas.height);
    gradeInto(canvas, graded, look);
    cached = { canvas: graded, key };
    gradeCache.set(canvas, cached);
  }
  context.drawImage(cached.canvas, x, y, width, height);
}
