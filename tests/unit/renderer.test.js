import { describe, expect, it } from 'vitest';
import { createCanvas, near, pixel, solid } from './helpers.js';
import { filters } from '../../src/filters.js';
import { layouts, photoScale } from '../../src/layout.js';
import { papers } from '../../src/options.js';
import { makePhoto } from '../../src/photo.js';
import { renderStrip } from '../../src/renderer.js';

const layout = layouts[0];
const base = () => ({
  layout, photos: [], paper: papers[0], filter: filters[0], caption: '', showDate: true, takenAt: null, stickers: [],
});
const centre = slot => [slot.x + slot.width / 2, slot.y + slot.height / 2];

function draw(model, scale = 1, exporting = false) {
  const canvas = createCanvas(layout.sheet.width * scale, layout.sheet.height * scale);
  renderStrip(canvas, model, { exporting });
  return canvas;
}

describe('strip renderer', () => {
  it('fills the paper and mattes empty frames', () => {
    const canvas = draw({ ...base(), paper: papers[4] });
    expect(near(pixel(canvas, 3, 3), [0xde, 0xf3, 0xdf, 255])).toBe(true);
    expect(near(pixel(canvas, 30, 30), [0xc6, 0xe6, 0xc9, 255])).toBe(true);
  });

  it('draws each photo in its own slot', () => {
    const colors = ['#ff0000', '#00ff00', '#0000ff'];
    const photos = layout.slots.map((slot, index) => makePhoto(solid(600, 400, colors[index]), slot));
    const canvas = draw({ ...base(), photos });
    expect(near(pixel(canvas, ...centre(layout.slots[0])), [255, 0, 0, 255])).toBe(true);
    expect(near(pixel(canvas, ...centre(layout.slots[1])), [0, 255, 0, 255])).toBe(true);
    expect(near(pixel(canvas, ...centre(layout.slots[2])), [0, 0, 255, 255])).toBe(true);
    // The gap between frames is still paper.
    expect(near(pixel(canvas, 300, 404), [0xff, 0xfa, 0xf4, 255])).toBe(true);
  });

  it('applies the chosen filter at its strength', () => {
    const photos = [makePhoto(solid(600, 400, '#ff0000'), layout.slots[0])];
    const mono = draw({ ...base(), photos, filter: { ...filters[1], strength: 100 } });
    const [r, g, b] = pixel(mono, ...centre(layout.slots[0]));
    expect(r).toBe(g);
    expect(g).toBe(b);
    const half = draw({ ...base(), photos, filter: { ...filters[1], strength: 50 } });
    const [hr, hg] = pixel(half, ...centre(layout.slots[0]));
    expect(hr).toBeGreaterThan(hg);
    expect(hg).toBeGreaterThan(0);
  });

  it('draws stickers the same way in the preview and the export', () => {
    const stickers = [{ type: 'heart', label: 'Heart', x: 300, y: 600, size: 110, angle: 0 }];
    const paperOnly = draw(base());
    const preview = draw({ ...base(), stickers });
    const exported = draw({ ...base(), stickers }, photoScale, true);
    expect(pixel(preview, 300, 600)).not.toEqual(pixel(paperOnly, 300, 600));
    expect(near(pixel(exported, 300 * photoScale, 600 * photoScale), pixel(preview, 300, 600))).toBe(true);
  });

  it('exports at twice the sheet size without the empty-frame hints', () => {
    const preview = draw(base());
    const exported = draw(base(), photoScale, true);
    expect(exported.width).toBe(1200);
    expect(exported.height).toBe(2700);
    const [x, y] = [layout.slots[0].x + 11, layout.slots[0].y + 11];
    expect(near(pixel(exported, x * photoScale, y * photoScale), [0xf4, 0xe8, 0xe6, 255])).toBe(true);
    expect(near(pixel(preview, x, y), [0xf4, 0xe8, 0xe6, 255])).toBe(false);
  });

  it.each(layouts.map(item => [item.id, item]))('draws every slot of the %s layout at 2x', (_, item) => {
    const photos = item.slots.map(slot => makePhoto(solid(800, 800, '#00ff00'), slot));
    const canvas = createCanvas(item.sheet.width * photoScale, item.sheet.height * photoScale);
    renderStrip(canvas, { ...base(), layout: item, photos }, { exporting: true });
    for (const slot of item.slots) {
      const [x, y] = centre(slot);
      expect(near(pixel(canvas, x * photoScale, y * photoScale), [0, 255, 0, 255])).toBe(true);
      expect(near(pixel(canvas, (slot.x + 2) * photoScale, (slot.y + 2) * photoScale), [0, 255, 0, 255])).toBe(true);
      expect(near(pixel(canvas, (slot.x + slot.width - 2) * photoScale, (slot.y + slot.height - 2) * photoScale), [0, 255, 0, 255])).toBe(true);
    }
    expect(near(pixel(canvas, 4, 4), [0xff, 0xfa, 0xf4, 255])).toBe(true);
  });

  it('ignores stickers it has no sprite for', () => {
    expect(() => draw({ ...base(), stickers: [{ type: 'nope', x: 10, y: 10, size: 50, angle: 0 }] })).not.toThrow();
  });
});
