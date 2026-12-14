import { newCanvas } from './canvas.js';
import { tuning } from './grade-math.js';

const smoothstep = (low, high, value) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const fract = value => value - Math.floor(value);

// A soft copy of the picture, made by shrinking it and stretching it back.
function blurred(source) {
  const { width, height } = source;
  const small = newCanvas(Math.max(1, Math.round(width / 12)), Math.max(1, Math.round(height / 12)));
  const smallContext = small.getContext('2d');
  smallContext.imageSmoothingEnabled = true;
  smallContext.imageSmoothingQuality = 'high';
  smallContext.drawImage(source, 0, 0, small.width, small.height);
  const big = newCanvas(width, height);
  const bigContext = big.getContext('2d', { willReadFrequently: true });
  bigContext.imageSmoothingEnabled = true;
  bigContext.imageSmoothingQuality = 'high';
  bigContext.drawImage(small, 0, 0, width, height);
  return bigContext.getImageData(0, 0, width, height).data;
}

// The same steps as the shader in grade-gl.js, in the same order.
export function gradeCpu(source, target, look) {
  const { width, height } = source;
  const sourceContext = source.getContext('2d', { willReadFrequently: true });
  const image = sourceContext.getImageData(0, 0, width, height);
  const { data } = image;
  const soft = look.soft > 0 ? blurred(source) : null;
  const matrix = look.matrix && look.strength > 0 ? look.matrix : null;
  const aspect = width / height;
  const cell = tuning.grainCell;
  const [leakR, leakG, leakB] = tuning.leakColor;

  for (let y = 0, i = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1, i += 4) {
      const u = (x + 0.5) / width;
      let r = data[i] / 255;
      let g = data[i + 1] / 255;
      let b = data[i + 2] / 255;

      if (soft) {
        const br = soft[i] / 255;
        const bg = soft[i + 1] / 255;
        const bb = soft[i + 2] / 255;
        const edge = Math.abs((r * 0.299 + g * 0.587 + b * 0.114) - (br * 0.299 + bg * 0.587 + bb * 0.114));
        const mix = look.soft * tuning.softMix * (1 - smoothstep(tuning.softEdgeLow, tuning.softEdgeHigh, edge));
        r += (br - r) * mix + look.soft * tuning.softLift;
        g += (bg - g) * mix + look.soft * tuning.softLift;
        b += (bb - b) * mix + look.soft * tuning.softLift;
      }
      if (matrix) {
        const [mr, mg, mb] = matrix;
        const nr = mr[0] * r + mr[1] * g + mr[2] * b + mr[3] / 255;
        const ng = mg[0] * r + mg[1] * g + mg[2] * b + mg[3] / 255;
        const nb = mb[0] * r + mb[1] * g + mb[2] * b + mb[3] / 255;
        r += (Math.max(0, Math.min(1, nr)) - r) * look.strength;
        g += (Math.max(0, Math.min(1, ng)) - g) * look.strength;
        b += (Math.max(0, Math.min(1, nb)) - b) * look.strength;
      }
      if (look.leak) {
        const dx = (u - tuning.leakAt[0]) * aspect;
        const dy = v - tuning.leakAt[1];
        const glow = (1 - smoothstep(0, tuning.leakReach, Math.hypot(dx, dy))) * look.leak * tuning.leakMix;
        r += (1 - r) * leakR * glow;
        g += (1 - g) * leakG * glow;
        b += (1 - b) * leakB * glow;
      }
      if (look.vignette) {
        const distance = Math.hypot(u - 0.5, v - 0.5) * Math.SQRT2;
        const shade = 1 - look.vignette * tuning.vignetteMix * smoothstep(tuning.vignetteStart, 1, distance);
        r *= shade;
        g *= shade;
        b *= shade;
      }
      if (look.grain) {
        const cx = Math.floor(x / cell);
        const cy = Math.floor(y / cell);
        const noise = (fract(Math.sin(cx * 12.9898 + cy * 78.233) * 43758.5453) - 0.5) * look.grain * tuning.grainMix;
        r += noise;
        g += noise;
        b += noise;
      }
      data[i] = r * 255;
      data[i + 1] = g * 255;
      data[i + 2] = b * 255;
    }
  }
  if (target.width !== width || target.height !== height) {
    target.width = width;
    target.height = height;
  }
  target.getContext('2d').putImageData(image, 0, 0);
}
