import { beforeEach, describe, expect, it } from 'vitest';
import { solid } from './helpers.js';
import { filters } from '../../src/filters.js';
import { defaultLayout } from '../../src/layout.js';
import { papers } from '../../src/options.js';
import { makePhoto } from '../../src/photo.js';
import { blankState, checkpoint, history, restore, shelvedPhotoLimit, snapshot, state, undo } from '../../src/state.js';

const frame = defaultLayout.slots[0];
const photo = () => makePhoto(solid(300, 200, '#888'), frame);

beforeEach(() => {
  while (history.length) history.pop();
  restore(blankState());
});

describe('editor state', () => {
  it('restores a snapshot exactly, including crops, stickers and filter strengths', () => {
    const first = photo();
    state.photos = [first];
    state.stickers = [{ id: 1, type: 'heart', label: 'Heart', x: 50, y: 60, size: 100, angle: 0 }];
    state.caption = 'before';
    state.paper = papers[3];
    filters[1].strength = 40;
    const saved = snapshot();

    first.crop.zoom = 2;
    state.stickers[0].x = 400;
    state.stickers.push({ id: 2, type: 'bow', label: 'Bow', x: 1, y: 1, size: 50, angle: 0 });
    state.caption = 'after';
    state.paper = papers[0];
    filters[1].strength = 90;
    state.photos = [];

    restore(saved);
    expect(state.photos).toEqual([first]);
    expect(first.crop.zoom).toBe(1);
    expect(state.stickers).toEqual([{ id: 1, type: 'heart', label: 'Heart', x: 50, y: 60, size: 100, angle: 0 }]);
    expect(state.caption).toBe('before');
    expect(state.paper).toBe(papers[3]);
    expect(filters[1].strength).toBe(40);
  });

  it('undoes one checkpoint at a time', () => {
    checkpoint();
    state.caption = 'one';
    checkpoint();
    state.caption = 'two';
    expect(undo()).toBe(true);
    expect(state.caption).toBe('one');
    expect(undo()).toBe(true);
    expect(state.caption).toBe('');
    expect(undo()).toBe(false);
  });

  it('bounds the photos that undo keeps alive and frees their cropped copies', () => {
    const all = [];
    for (let round = 0; round < 12; round += 1) {
      checkpoint();
      state.photos = [photo(), photo(), photo()];
      all.push(...state.photos);
    }
    checkpoint();
    const held = new Set(history.entries.flatMap(entry => entry.photos.map(item => item.photo))
      .filter(item => !state.photos.includes(item)));
    expect(held.size).toBeLessThanOrEqual(shelvedPhotoLimit);
    for (const item of held) expect(item.canvas).toBeNull();
    for (const item of state.photos) expect(item.canvas).not.toBeNull();

    // A shelved photo comes back whole.
    while (history.length > 1) history.pop();
    expect(undo()).toBe(true);
    for (const item of state.photos) {
      expect(item.canvas.width).toBe(frame.width * 2);
    }
  });
});
