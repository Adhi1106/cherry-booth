import { describe, expect, it } from 'vitest';
import { createCanvas, near, pixel, solid } from './helpers.js';
import { decodeState } from '../../src/codec.js';
import { filters, gradeInto, isNeutral, makeLook, noEffects, paintPhoto } from '../../src/filters.js';
import { oldRecord } from './codec.test.js';

const grade = (source, effects, filter = filters[0]) => {
  const target = createCanvas(source.width, source.height);
  gradeInto(source, target, makeLook(filter, effects));
  return target;
};

describe('photo effects (CPU path)', () => {
  it('treats no filter and no effects as neutral and draws the photo untouched', () => {
    expect(isNeutral(makeLook(filters[0], noEffects()))).toBe(true);
    expect(isNeutral(makeLook({ ...filters[1], strength: 0 }, {}))).toBe(true);
    expect(isNeutral(makeLook(filters[0], { grain: 1 }))).toBe(false);
    const output = createCanvas(40, 40);
    paintPhoto(output.getContext('2d'), solid(40, 40, '#336699'), 0, 0, makeLook(filters[0]));
    expect(pixel(output, 20, 20)).toEqual([0x33, 0x66, 0x99, 255]);
  });

  it('keeps the six colour looks as they were', () => {
    const red = solid(8, 8, '#ff0000');
    const expected = { 'B&W': [44, 44, 44], Blush: [255, 16, 56], Sepia: [117, 82, 48], Lavender: [173, 15, 79], Pop: [255, 0, 0] };
    for (const filter of filters.slice(1)) {
      const [r, g, b] = pixel(grade(red, {}, filter), 4, 4);
      expect(near([r, g, b], expected[filter.label], 2), filter.label).toBe(true);
    }
  });

  it('darkens the corners but not the centre with a vignette', () => {
    const out = grade(solid(200, 120, '#808080'), { vignette: 100 });
    expect(near(pixel(out, 100, 60), [128, 128, 128, 255], 1)).toBe(true);
    expect(pixel(out, 2, 2)[0]).toBeLessThan(60);
    expect(pixel(grade(solid(200, 120, '#808080'), { vignette: 30 }), 2, 2)[0]).toBeGreaterThan(pixel(out, 2, 2)[0]);
  });

  it('warms the top-left corner with a light leak', () => {
    const out = grade(solid(200, 120, '#404040'), { leak: 100 });
    const [r, g, b] = pixel(out, 10, 10);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    expect(r).toBeGreaterThan(150);
    expect(near(pixel(out, 198, 118), [64, 64, 64, 255], 2)).toBe(true);
  });

  it('adds even, repeatable grain', () => {
    const source = solid(120, 120, '#808080');
    const out = grade(source, { grain: 100 });
    const values = [];
    for (let y = 1; y < 120; y += 4) for (let x = 1; x < 120; x += 4) values.push(pixel(out, x, y)[0]);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(Math.abs(mean - 128)).toBeLessThan(5);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(40);
    expect(pixel(grade(source, { grain: 100 }), 33, 33)).toEqual(pixel(out, 33, 33));
  });

  it('smooths fine texture but keeps strong edges with soft skin', () => {
    const source = createCanvas(120, 120);
    const context = source.getContext('2d');
    for (let y = 0; y < 120; y += 1) {
      for (let x = 0; x < 120; x += 1) {
        const base = x < 60 ? 200 : 40;
        const value = base + ((x + y) % 2 ? 6 : -6);
        context.fillStyle = `rgb(${value}, ${value}, ${value})`;
        context.fillRect(x, y, 1, 1);
      }
    }
    const out = grade(source, { soft: 100 });
    const before = Math.abs(pixel(source, 20, 20)[0] - pixel(source, 21, 20)[0]);
    const after = Math.abs(pixel(out, 20, 20)[0] - pixel(out, 21, 20)[0]);
    expect(after).toBeLessThan(before / 2);
    expect(pixel(out, 30, 60)[0] - pixel(out, 90, 60)[0]).toBeGreaterThan(120);
  });

  it('opens older records with every effect off', () => {
    expect(decodeState(oldRecord()).effects).toEqual(noEffects());
    expect(decodeState({ effects: { grain: 250, soft: 'x', leak: 40 } }).effects)
      .toEqual({ grain: 100, vignette: 0, leak: 40, soft: 0 });
  });
});
