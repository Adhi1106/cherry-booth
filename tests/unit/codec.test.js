import { describe, expect, it } from 'vitest';
import './helpers.js';
import { decodeState, encodeState } from '../../src/codec.js';
import { filters } from '../../src/filters.js';
import { defaultLayout } from '../../src/layout.js';
import { papers } from '../../src/options.js';
import { blankState } from '../../src/state.js';

// The exact shape written by the first released version (database v1, no version field).
export const oldRecord = () => ({
  photos: [
    { blob: new Blob(['a'], { type: 'image/jpeg' }), crop: { zoom: 1.4, x: 0.25, y: -0.5 } },
    { blob: new Blob(['b'], { type: 'image/jpeg' }), crop: { zoom: 1, x: 0, y: 0 } },
    { blob: new Blob(['c'], { type: 'image/jpeg' }), crop: { zoom: 1, x: 0, y: 0 } },
  ],
  stickers: [{ type: 'heart', label: 'Heart', x: 105, y: 310, size: 120, angle: 15 }],
  strengths: [0, 80, 100, 100, 100, 100],
  paper: 'Mint', filter: 'B&W', caption: 'hello', showDate: false,
  takenAt: new Date('2026-05-04T10:00:00Z'), photoSource: 'camera', stripId: 7,
});

describe('saved strips', () => {
  it('opens a record written by the first version', () => {
    const decoded = decodeState(oldRecord());
    expect(decoded.layout).toBe(defaultLayout);
    expect(decoded.photos).toHaveLength(3);
    expect(decoded.photos[0].crop).toEqual({ zoom: 1.4, x: 0.25, y: -0.5 });
    expect(decoded.stickers).toEqual([{ type: 'heart', label: 'Heart', x: 105, y: 310, size: 120, angle: 15 }]);
    expect(decoded.strengths).toEqual([0, 80, 100, 100, 100, 100]);
    expect(decoded.paper.name).toBe('Mint');
    expect(decoded.filter.label).toBe('B&W');
    expect(decoded.caption).toBe('hello');
    expect(decoded.showDate).toBe(false);
    expect(decoded.takenAt.toISOString()).toBe('2026-05-04T10:00:00.000Z');
    expect(decoded.stripId).toBe(7);
  });

  it('fills defaults for an empty or damaged record', () => {
    const decoded = decodeState({ photos: [null, { crop: {} }], stickers: [{}, { type: 'star', x: 'bad' }], paper: 'Gone' });
    expect(decoded.photos).toEqual([]);
    expect(decoded.stickers).toEqual([{ type: 'star', label: 'star', x: 300, y: 300, size: 100, angle: 0 }]);
    expect(decoded.paper).toBe(papers[0]);
    expect(decoded.filter).toBe(filters[0]);
    expect(decoded.showDate).toBe(true);
    expect(decoded.takenAt).toBeNull();
    expect(decodeState(undefined).caption).toBe('');
  });

  it('round-trips the current state', () => {
    const state = {
      ...blankState(), paper: papers[2], filter: filters[3], caption: 'round trip', showDate: false,
      takenAt: new Date('2026-12-01T00:00:00Z'), photoSource: 'upload', stripId: 3,
      stickers: [{ id: 9, type: 'bow', label: 'Bow', x: 10, y: 20, size: 90, angle: -30 }],
    };
    const photos = [{ blob: new Blob(['x']), crop: { zoom: 2, x: 1, y: -1 } }];
    const decoded = decodeState(structuredClone(encodeState(state, photos)));
    expect(decoded.layout).toBe(state.layout);
    expect(decoded.paper).toBe(state.paper);
    expect(decoded.filter).toBe(state.filter);
    expect(decoded.caption).toBe('round trip');
    expect(decoded.showDate).toBe(false);
    expect(decoded.takenAt).toEqual(state.takenAt);
    expect(decoded.photoSource).toBe('upload');
    expect(decoded.stripId).toBe(3);
    expect(decoded.photos[0].crop).toEqual({ zoom: 2, x: 1, y: -1 });
    expect(decoded.stickers).toEqual([{ type: 'bow', label: 'Bow', x: 10, y: 20, size: 90, angle: -30 }]);
    expect(decodeState(encodeState(state, photos))).toEqual(decodeState(encodeState({ ...state, ...decoded }, photos)));
  });
});
