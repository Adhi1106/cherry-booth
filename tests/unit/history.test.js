import { describe, expect, it } from 'vitest';
import { createHistory } from '../../src/history.js';

function setup(options) {
  let time = 0;
  const history = createHistory({ ...options, now: () => time });
  let counter = 0;
  return { history, tick: ms => { time += ms; }, snap: () => ++counter };
}

describe('undo history', () => {
  it('folds rapid repeats with the same key into one step', () => {
    const { history, tick, snap } = setup();
    expect(history.record('caption', snap)).toBe(true);
    tick(300);
    expect(history.record('caption', snap)).toBe(false);
    tick(800);
    expect(history.record('caption', snap)).toBe(false);
    expect(history.length).toBe(1);
    expect(history.pop()).toBe(1);
  });

  it('starts a new step after a pause, a different key or an unkeyed change', () => {
    const { history, tick, snap } = setup();
    history.record('zoom', snap);
    tick(901);
    expect(history.record('zoom', snap)).toBe(true);
    expect(history.record('caption', snap)).toBe(true);
    expect(history.record(null, snap)).toBe(true);
    expect(history.record(null, snap)).toBe(true);
    expect(history.length).toBe(5);
  });

  it('does not fold into a step that was undone', () => {
    const { history, snap } = setup();
    history.record('zoom', snap);
    history.pop();
    expect(history.record('zoom', snap)).toBe(true);
  });

  it('keeps only the newest steps', () => {
    const { history, snap } = setup({ limit: 3 });
    for (let index = 0; index < 5; index += 1) history.record(null, snap);
    expect(history.length).toBe(3);
    expect(history.pop()).toBe(5);
    expect(history.pop()).toBe(4);
    expect(history.pop()).toBe(3);
    expect(history.pop()).toBeUndefined();
  });
});
