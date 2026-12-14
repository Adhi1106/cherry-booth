// A small GIF89a encoder: one shared 256-colour palette (median cut), light ordered dithering
// and LZW. Everything here is plain arrays, so it runs the same in a browser and in tests.

const paletteSize = 256;

// Picks up to 256 colours that cover the given RGBA frames. Returns them as r,g,b triples.
export function buildPalette(frames, maxSamples = 60000) {
  const total = frames.reduce((sum, frame) => sum + frame.length / 4, 0);
  const step = Math.max(1, Math.ceil(total / maxSamples));
  const samples = [];
  for (const frame of frames) {
    for (let index = 0; index < frame.length; index += 4 * step) {
      samples.push((frame[index] << 16) | (frame[index + 1] << 8) | frame[index + 2]);
    }
  }
  const channel = (color, axis) => (color >> (16 - axis * 8)) & 255;
  const measure = colors => {
    const min = [255, 255, 255];
    const max = [0, 0, 0];
    for (const color of colors) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = channel(color, axis);
        if (value < min[axis]) min[axis] = value;
        if (value > max[axis]) max[axis] = value;
      }
    }
    const ranges = max.map((value, axis) => value - min[axis]);
    const axis = ranges.indexOf(Math.max(...ranges));
    return { colors, axis, range: ranges[axis] };
  };

  const boxes = [measure(samples)];
  while (boxes.length < paletteSize) {
    // Split the box with the widest spread of colour, weighted a little by how full it is.
    let pick = -1;
    let best = 0;
    boxes.forEach((box, index) => {
      const score = box.range * Math.sqrt(box.colors.length);
      if (box.colors.length > 1 && box.range > 0 && score > best) {
        best = score;
        pick = index;
      }
    });
    if (pick < 0) break;
    const { colors, axis } = boxes[pick];
    colors.sort((a, b) => channel(a, axis) - channel(b, axis));
    const middle = colors.length >> 1;
    boxes.splice(pick, 1, measure(colors.slice(0, middle)), measure(colors.slice(middle)));
  }

  const palette = new Uint8Array(paletteSize * 3);
  boxes.forEach((box, index) => {
    const sum = [0, 0, 0];
    for (const color of box.colors) for (let axis = 0; axis < 3; axis += 1) sum[axis] += channel(color, axis);
    const count = Math.max(1, box.colors.length);
    for (let axis = 0; axis < 3; axis += 1) palette[index * 3 + axis] = Math.round(sum[axis] / count);
  });
  return { palette, count: Math.max(1, boxes.length) };
}

// Returns a function that maps an r,g,b colour to its nearest palette entry, remembering
// answers per 15-bit colour.
export function nearestColor({ palette, count }) {
  const cache = new Int16Array(32768).fill(-1);
  return (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (cache[key] >= 0) return cache[key];
    let best = 0;
    let distance = Infinity;
    for (let index = 0; index < count; index += 1) {
      const dr = palette[index * 3] - r;
      const dg = palette[index * 3 + 1] - g;
      const db = palette[index * 3 + 2] - b;
      const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (d < distance) {
        distance = d;
        best = index;
      }
    }
    cache[key] = best;
    return best;
  };
}

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// Turns an RGBA frame into palette indices. A little ordered dither hides banding in skin
// and paper gradients without shimmering between frames.
export function indexFrame(rgba, width, nearest, dither = 8) {
  const pixels = new Uint8Array(rgba.length / 4);
  for (let index = 0; index < pixels.length; index += 1) {
    const x = index % width;
    const y = (index / width) | 0;
    const nudge = dither ? (bayer[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * dither : 0;
    const at = index * 4;
    const fix = value => (value + nudge < 0 ? 0 : value + nudge > 255 ? 255 : value + nudge) | 0;
    pixels[index] = nearest(fix(rgba[at]), fix(rgba[at + 1]), fix(rgba[at + 2]));
  }
  return pixels;
}

// GIF's variable-width LZW, packed into sub-blocks of up to 255 bytes.
export function lzw(pixels, minCodeSize = 8) {
  const out = [];
  let block = [];
  let buffer = 0;
  let bits = 0;
  const write = (code, size) => {
    buffer |= code << bits;
    bits += size;
    while (bits >= 8) {
      block.push(buffer & 255);
      buffer >>>= 8;
      bits -= 8;
      if (block.length === 255) {
        out.push(255, ...block);
        block = [];
      }
    }
  };
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  let table = new Map();
  let next = end + 1;
  let size = minCodeSize + 1;
  write(clear, size);
  let prefix = pixels[0];
  for (let index = 1; index < pixels.length; index += 1) {
    const byte = pixels[index];
    const key = (prefix << 8) | byte;
    const found = table.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    write(prefix, size);
    if (next === 4096) {
      write(clear, size);
      table = new Map();
      next = end + 1;
      size = minCodeSize + 1;
    } else {
      if (next === 1 << size) size += 1;
      table.set(key, next);
      next += 1;
    }
    prefix = byte;
  }
  write(prefix, size);
  write(end, size);
  if (bits > 0) block.push(buffer & 255);
  if (block.length) out.push(block.length, ...block);
  out.push(0);
  return out;
}

// Builds a looping GIF from indexed frames that share one palette. `delay` is in milliseconds.
export function encodeGif({ width, height, frames, palette, delay = 100 }) {
  const bytes = [];
  const word = value => bytes.push(value & 255, (value >> 8) & 255);
  bytes.push(...[...'GIF89a'].map(letter => letter.charCodeAt(0)));
  word(width);
  word(height);
  bytes.push(0xf7, 0, 0);
  const table = new Uint8Array(paletteSize * 3);
  table.set(palette.subarray(0, paletteSize * 3));
  const parts = [Uint8Array.from(bytes), table];
  // Loop forever.
  parts.push(Uint8Array.from([0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(letter => letter.charCodeAt(0)), 3, 1, 0, 0, 0]));
  const ticks = Math.max(2, Math.round(delay / 10));
  for (const pixels of frames) {
    parts.push(Uint8Array.from([
      0x21, 0xf9, 4, 0, ticks & 255, ticks >> 8, 0, 0,
      0x2c, 0, 0, 0, 0, width & 255, width >> 8, height & 255, height >> 8, 0,
      8,
    ]));
    parts.push(Uint8Array.from(lzw(pixels, 8)));
  }
  parts.push(Uint8Array.from([0x3b]));
  const gif = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    gif.set(part, offset);
    offset += part.length;
  }
  return gif;
}
