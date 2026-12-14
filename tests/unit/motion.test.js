import { describe, expect, it } from 'vitest';
import { burstCrop, burstFrameSize, burstIndex, burstLimits, pingPong, readBurst } from '../../src/burst.js';
import { decodeState } from '../../src/codec.js';
import { buildPalette, encodeGif, indexFrame, lzw, nearestColor } from '../../src/gif.js';

// Reads the sub-blocks of GIF LZW data back into palette indices.
function unlzw(bytes, minCodeSize = 8) {
  const data = [];
  for (let at = 0; bytes[at]; at += bytes[at] + 1) data.push(...bytes.slice(at + 1, at + 1 + bytes[at]));
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  let size = minCodeSize + 1;
  let table = [];
  const reset = () => {
    table = Array.from({ length: end + 1 }, (_, index) => (index < clear ? [index] : []));
    size = minCodeSize + 1;
  };
  reset();
  const out = [];
  let buffer = 0;
  let bits = 0;
  let previous = null;
  for (const byte of data) {
    buffer |= byte << bits;
    bits += 8;
    while (bits >= size) {
      const code = buffer & ((1 << size) - 1);
      buffer >>>= size;
      bits -= size;
      if (code === clear) {
        reset();
        previous = null;
        continue;
      }
      if (code === end) return out;
      const entry = code < table.length ? table[code] : [...previous, previous[0]];
      out.push(...entry);
      if (previous && table.length < 4096) table.push([...previous, entry[0]]);
      if (table.length === 1 << size && size < 12) size += 1;
      previous = entry;
    }
  }
  return out;
}

describe('gif encoder', () => {
  it('round-trips pixels through LZW, including a dictionary reset', () => {
    let seed = 7;
    const noisy = Uint8Array.from({ length: 30000 }, () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % 256;
    });
    const flat = new Uint8Array(5000).fill(9);
    const striped = Uint8Array.from({ length: 4000 }, (_, index) => (index >> 3) % 5);
    for (const pixels of [noisy, flat, striped, Uint8Array.of(3)]) {
      expect(unlzw(lzw(pixels))).toEqual(Array.from(pixels));
    }
  });

  it('keeps exact colours when there are few, and maps others to the nearest', () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);
    const colors = buildPalette([rgba]);
    expect(colors.count).toBe(4);
    const nearest = nearestColor(colors);
    const indexed = indexFrame(rgba, 2, nearest, 0);
    expect(new Set(indexed).size).toBe(4);
    const at = nearest(250, 8, 8);
    expect(Array.from(colors.palette.slice(at * 3, at * 3 + 3))).toEqual([255, 0, 0]);
  });

  it('never makes more than 256 colours', () => {
    const rgba = new Uint8ClampedArray(4 * 4096);
    for (let index = 0; index < 4096; index += 1) rgba.set([index % 256, (index * 7) % 256, (index * 13) % 256, 255], index * 4);
    const colors = buildPalette([rgba]);
    expect(colors.count).toBe(256);
    expect(colors.palette.length).toBe(768);
  });

  it('writes a looping GIF with every frame', () => {
    const palette = new Uint8Array(768);
    palette.set([255, 0, 0, 0, 0, 255]);
    const frames = [new Uint8Array(12).fill(0), new Uint8Array(12).fill(1), new Uint8Array(12).fill(0)];
    const gif = encodeGif({ width: 4, height: 3, palette, frames, delay: 100 });
    const text = String.fromCharCode(...gif);
    expect(text.slice(0, 6)).toBe('GIF89a');
    expect(gif[6] | (gif[7] << 8)).toBe(4);
    expect(gif[8] | (gif[9] << 8)).toBe(3);
    expect(text).toContain('NETSCAPE2.0');
    expect(gif.at(-1)).toBe(0x3b);
    // One graphic control block with a 10/100 s delay per frame.
    let controls = 0;
    for (let at = 0; at < gif.length - 5; at += 1) {
      if (gif[at] === 0x21 && gif[at + 1] === 0xf9 && gif[at + 2] === 4 && gif[at + 4] === 10) controls += 1;
    }
    expect(controls).toBe(3);
  });
});

describe('bursts', () => {
  it('plays forward then back without repeating the ends', () => {
    expect(pingPong(4)).toEqual([0, 1, 2, 3, 2, 1]);
    expect(pingPong(2)).toEqual([0, 1]);
    expect(pingPong(1)).toEqual([0]);
  });

  it('lines short bursts up so every photo ends on its still', () => {
    expect([0, 1, 2, 3, 4].map(step => burstIndex(3, step, 5))).toEqual([0, 0, 0, 1, 2]);
    expect(burstIndex(5, 4, 5)).toBe(4);
  });

  it('keeps burst frames small', () => {
    expect(burstFrameSize(1920, 1080)).toEqual({ width: 320, height: 180 });
    expect(burstFrameSize(720, 1280)).toEqual({ width: 180, height: 320 });
    expect(burstLimits.frames).toBeLessThanOrEqual(8);
  });

  it('crops a burst frame the same way as the photo', () => {
    const photo = {
      source: { width: 1280, height: 960 }, crop: { zoom: 2, x: 1, y: -1 }, frame: { width: 500, height: 375 },
      burst: { width: 320, height: 240 },
    };
    expect(burstCrop(photo)).toEqual({ x: 160, y: 0, width: 160, height: 120 });
  });

  it('drops malformed saved bursts and keeps good ones', () => {
    const blob = new Blob(['x']);
    expect(readBurst({ blob, count: 8, width: 320, height: 240 })).toEqual({ blob, count: 8, width: 320, height: 240 });
    expect(readBurst(undefined)).toBeNull();
    expect(readBurst({ blob, count: 0, width: 320, height: 240 })).toBeNull();
    expect(readBurst({ blob, count: 8, width: 99999, height: 240 })).toBeNull();
    expect(readBurst({ count: 8, width: 320, height: 240 })).toBeNull();
  });

  it('opens records saved before bursts existed', () => {
    const blob = new Blob(['x']);
    const decoded = decodeState({ photos: [{ blob, crop: { zoom: 1, x: 0, y: 0 } }, { blob, burst: { blob, count: 3, width: 320, height: 240 } }] });
    expect(decoded.photos[0].burst).toBeNull();
    expect(decoded.photos[1].burst.count).toBe(3);
  });
});
