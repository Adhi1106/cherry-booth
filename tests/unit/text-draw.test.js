import { describe, expect, it } from 'vitest';
import { createCanvas, near, pixel } from './helpers.js';
import { decodeState, encodeState } from '../../src/codec.js';
import { filters } from '../../src/filters.js';
import { layouts, moveStickers, moveStrokes, normalAngle, pinchChange, pinchState, placeItem } from '../../src/layout.js';
import { papers } from '../../src/options.js';
import { measureText, renderStrip } from '../../src/renderer.js';
import { blankState, checkpoint, history, restore, state, undo } from '../../src/state.js';
import { oldRecord } from './codec.test.js';

const layout = layouts[0];
const base = extra => ({
  layout, photos: [], paper: papers[0], filter: filters[0], caption: '', showDate: false, takenAt: null,
  stickers: [], strokes: [], plain: true, ...extra,
});
const draw = (model, scale = 1) => {
  const canvas = createCanvas(layout.sheet.width * scale, layout.sheet.height * scale);
  renderStrip(canvas, model, { exporting: true });
  return canvas;
};
const paper = [0xff, 0xfa, 0xf4, 255];
const line = { color: '#0000ff', width: 20, erase: false, points: [100, 1240, 500, 1240] };

describe('text and doodles', () => {
  it('draws a stroke, lets the eraser rub out only ink, and scales with the export', () => {
    const inked = draw(base({ strokes: [line] }));
    expect(near(pixel(inked, 300, 1240), [0, 0, 255, 255])).toBe(true);
    expect(near(pixel(inked, 300, 1270), paper)).toBe(true);

    const erased = draw(base({ strokes: [line, { color: '#000000', width: 40, erase: true, points: [300, 1200, 300, 1280] }] }));
    expect(near(pixel(erased, 300, 1240), paper)).toBe(true);
    expect(near(pixel(erased, 150, 1240), [0, 0, 255, 255])).toBe(true);

    const big = draw(base({ strokes: [line, { color: '#ff0000', width: 30, erase: false, points: [300, 600] }] }), 2);
    expect(near(pixel(big, 600, 2480), [0, 0, 255, 255])).toBe(true);
    expect(near(pixel(big, 600, 1200), [255, 0, 0, 255])).toBe(true);
  });

  it('draws text in its colour, where it was placed', () => {
    const item = { kind: 'text', text: 'MMMM', font: 'dm-sans', color: '#00aa00', x: 300, y: 1250, size: 120, angle: 0 };
    const canvas = draw(base({ stickers: [item] }));
    let green = 0;
    for (let x = 180; x < 420; x += 3) {
      const [r, g, b] = pixel(canvas, x, 1250);
      if (g > 120 && r < 90 && b < 90) green += 1;
    }
    expect(green).toBeGreaterThan(8);
    expect(near(pixel(canvas, 300, 900), [0xf4, 0xe8, 0xe6, 255])).toBe(true);
    const box = measureText(item);
    expect(box.width).toBeGreaterThan(box.height);
  });

  it('saves and reopens text and strokes, and ignores damaged ones', () => {
    const current = {
      ...blankState(),
      stickers: [
        { id: 4, kind: 'text', text: 'hi there', font: 'caveat', color: '#d83668', x: 200, y: 300, size: 80, angle: 12 },
        { id: 5, type: 'heart', label: 'Heart', x: 10, y: 20, size: 90, angle: 0 },
      ],
      strokes: [line],
    };
    const decoded = decodeState(structuredClone(encodeState(current, [])));
    expect(decoded.stickers).toEqual([
      { kind: 'text', text: 'hi there', font: 'caveat', color: '#d83668', x: 200, y: 300, size: 80, angle: 12 },
      { type: 'heart', label: 'Heart', x: 10, y: 20, size: 90, angle: 0 },
    ]);
    expect(decoded.strokes).toEqual([line]);

    const damaged = decodeState({
      stickers: [{ kind: 'text', text: '   ' }, { kind: 'text', text: 'ok', font: 'gone', color: 'red' }],
      strokes: [{ points: [1] }, { points: 'no' }, { points: [1, 2, 3, 4], color: 'javascript:1', width: 'x' }],
    });
    expect(damaged.stickers).toEqual([{ kind: 'text', text: 'ok', font: 'pixelify', color: '#50283d', x: 300, y: 300, angle: 0, size: 60 }]);
    expect(damaged.strokes).toEqual([{ color: '#50283d', width: 10, erase: false, points: [1, 2, 3, 4] }]);
    expect(decodeState(oldRecord()).strokes).toEqual([]);
  });

  it('undoes one stroke at a time', () => {
    while (history.length) history.pop();
    restore(blankState());
    for (const y of [100, 200, 300]) {
      checkpoint();
      state.strokes.push({ color: '#000000', width: 8, erase: false, points: [10, y, 90, y] });
    }
    expect(state.strokes).toHaveLength(3);
    undo();
    expect(state.strokes.map(stroke => stroke.points[1])).toEqual([100, 200]);
    undo();
    undo();
    expect(state.strokes).toEqual([]);
  });

  it('carries text and strokes to another layout', () => {
    const [strip3, , grid] = layouts;
    const moved = moveStrokes([line], strip3.sheet, grid.sheet)[0];
    expect(moved.points[0]).toBeCloseTo(100 * 1000 / 600, 5);
    expect(moved.points[1]).toBeCloseTo(1240 * 1250 / 1350, 5);
    const text = moveStickers([{ kind: 'text', text: 'x', x: 590, y: 1340, size: 200, angle: 0 }], strip3.sheet, layouts[3].sheet)[0];
    expect(text.size).toBe(200);
    expect(text.x).toBeLessThanOrEqual(800);
    expect(placeItem(strip3.sheet, { kind: 'text' }, -50, 9999)).toEqual({ x: 0, y: 1350 });
  });

  it('turns a pinch into a scale and a turn', () => {
    const start = pinchState({ x: 0, y: 0 }, { x: 100, y: 0 });
    const spread = pinchChange(start, pinchState({ x: -50, y: 0 }, { x: 150, y: 0 }));
    expect(spread.scale).toBeCloseTo(2, 5);
    expect(spread.turn).toBeCloseTo(0, 5);
    const turned = pinchChange(start, pinchState({ x: 0, y: 0 }, { x: 0, y: 100 }));
    expect(turned.scale).toBeCloseTo(1, 5);
    expect(turned.turn).toBeCloseTo(90, 5);
    const wrap = pinchChange(pinchState({ x: 0, y: 0 }, { x: -100, y: -1 }), pinchState({ x: 0, y: 0 }, { x: -100, y: 1 }));
    expect(Math.abs(wrap.turn)).toBeLessThan(5);
    expect(normalAngle(270)).toBe(-90);
    expect(normalAngle(-190)).toBe(170);
  });
});
