import { describe, expect, it } from 'vitest';
import { clampToSheet, coverRect, cropBox, layouts, panCrop, sourceSize } from '../../src/layout.js';

const frame = { width: 548, height: 366 };

describe('crop maths', () => {
  it('centres a full-zoom crop and fills the frame shape', () => {
    const box = cropBox({ width: 1400, height: 933 }, { zoom: 1, x: 0, y: 0 }, frame);
    expect(box.width / box.height).toBeCloseTo(frame.width / frame.height, 5);
    expect(box.x).toBeCloseTo((1400 - box.width) / 2, 5);
    expect(box.y).toBeCloseTo((933 - box.height) / 2, 5);
    expect(Math.min(box.slackX, box.slackY)).toBeCloseTo(0, 0);
  });

  it('shrinks the crop as zoom grows and keeps it inside the source', () => {
    const source = { width: 1000, height: 1000 };
    for (const zoom of [1, 1.5, 3]) {
      for (const x of [-1, 0, 1]) {
        for (const y of [-1, 0, 1]) {
          const box = cropBox(source, { zoom, x, y }, frame);
          expect(box.width).toBeCloseTo(1000 / zoom, 5);
          expect(box.x).toBeGreaterThanOrEqual(-1e-9);
          expect(box.y).toBeGreaterThanOrEqual(-1e-9);
          expect(box.x + box.width).toBeLessThanOrEqual(1000 + 1e-9);
          expect(box.y + box.height).toBeLessThanOrEqual(1000 + 1e-9);
        }
      }
    }
  });

  it('pans against the drag, clamps at the edges and ignores an axis with no room', () => {
    const source = { width: 1000, height: 1000 };
    const crop = { zoom: 1, x: 0, y: 0 };
    const moved = panCrop(source, crop, frame, { x: 0, y: 0 }, 0, 40);
    expect(moved.x).toBe(0);
    expect(moved.y).toBeLessThan(0);
    expect(panCrop(source, crop, frame, { x: 0, y: 0 }, 0, 99999).y).toBe(-1);
    expect(panCrop(source, crop, frame, { x: 0, y: 0 }, 0, -99999).y).toBe(1);
  });

  it('moves the picture by the dragged distance in sheet units', () => {
    const source = { width: 1096, height: 1464 };
    const crop = { zoom: 1, x: 0, y: 0 };
    const before = cropBox(source, crop, frame);
    const next = { ...crop, ...panCrop(source, crop, frame, crop, 0, 50) };
    const after = cropBox(source, next, frame);
    expect((before.y - after.y) * after.scale).toBeCloseTo(50, 5);
  });

  it('covers a target from the middle of a source', () => {
    expect(coverRect(400, 200, 100, 100)).toEqual({ x: 100, y: 0, width: 200, height: 200 });
  });

  it('caps a source at the limit without upscaling', () => {
    expect(sourceSize(2800, 1400)).toEqual({ width: 1400, height: 700 });
    expect(sourceSize(640, 480)).toEqual({ width: 640, height: 480 });
    expect(sourceSize(5000, 1).height).toBe(1);
  });
});

describe('layout geometry', () => {
  it.each(layouts.map(layout => [layout.id, layout]))('%s keeps every slot on the sheet without overlap', (_, layout) => {
    const { sheet, slots } = layout;
    expect(slots.length).toBeGreaterThan(0);
    slots.forEach((slot, index) => {
      expect(slot.x).toBeGreaterThanOrEqual(0);
      expect(slot.y).toBeGreaterThanOrEqual(0);
      expect(slot.x + slot.width).toBeLessThanOrEqual(sheet.width);
      expect(slot.y + slot.height).toBeLessThanOrEqual(sheet.height);
      for (const other of slots.slice(index + 1)) {
        const apart = slot.x + slot.width <= other.x || other.x + other.width <= slot.x
          || slot.y + slot.height <= other.y || other.y + other.height <= slot.y;
        expect(apart).toBe(true);
      }
    });
    for (const text of [layout.caption, layout.date]) {
      expect(text.y).toBeLessThan(sheet.height);
      expect(text.x).toBeLessThan(sheet.width);
    }
    expect(layout.print.width / layout.print.height).toBeCloseTo(sheet.width / sheet.height, 2);
  });

  it('keeps the original strip exactly as it was', () => {
    const strip = layouts.find(layout => layout.id === 'strip3');
    expect(strip.sheet).toEqual({ width: 600, height: 1350 });
    expect(strip.slots).toEqual([
      { x: 26, y: 26, width: 548, height: 366 },
      { x: 26, y: 416, width: 548, height: 366 },
      { x: 26, y: 806, width: 548, height: 366 },
    ]);
  });

  it('keeps rotated stickers on the sheet', () => {
    const sheet = { width: 600, height: 1350 };
    expect(clampToSheet(sheet, { size: 100, angle: 0 }, -50, 5000)).toEqual({ x: 50, y: 1300 });
    const turned = clampToSheet(sheet, { size: 100, angle: 45 }, 0, 0);
    expect(turned.x).toBeCloseTo(100 * Math.SQRT2 / 2, 5);
  });
});
