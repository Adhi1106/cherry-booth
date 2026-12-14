import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { createCanvas, pixel, solid } from './helpers.js';
import { decodeState, encodeState } from '../../src/codec.js';
import { filters } from '../../src/filters.js';
import { layouts } from '../../src/layout.js';
import { papers, stickerCollections } from '../../src/options.js';
import { makePhoto } from '../../src/photo.js';
import { renderStrip } from '../../src/renderer.js';
import { sprites } from '../../src/sprites.js';
import { applyTheme, blankState, checkpoint, history, restore, state, undo } from '../../src/state.js';
import { findFont, findFrame, fonts, frames, themes } from '../../src/themes/index.js';
import { oldRecord } from './codec.test.js';

const wanted = ['Cherry', 'Coquette', 'Y2K', 'Film', 'Cottagecore', 'Dark academia', 'Kawaii', 'Grunge',
  'Vaporwave', 'Clean girl', 'Cosy autumn', 'Winter sparkle'];

beforeEach(() => {
  while (history.length) history.pop();
  restore(blankState());
});

describe('aesthetic themes', () => {
  it('ships every aesthetic with Cherry as the default', () => {
    expect(themes.map(theme => theme.name)).toEqual(wanted);
    expect(blankState().theme).toBe('cherry');
  });

  it.each(themes.map(theme => [theme.name, theme]))('%s has its own set of at least seven well-formed stickers', (_, theme) => {
    const collection = stickerCollections[theme.name];
    expect(collection.length).toBeGreaterThanOrEqual(7);
    for (const [type, label] of collection) {
      expect(type.startsWith(`${theme.id}:`)).toBe(true);
      expect(label.length).toBeGreaterThan(1);
      const rows = sprites[type];
      expect(new Set(rows.map(row => row.length)).size).toBe(1);
      for (const character of rows.join('')) {
        if (character !== '.') expect(theme.pack.palette[character], `${type} uses "${character}"`).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });

  it.each(themes.map(theme => [theme.name, theme]))('%s points at a real paper, filter, font and frame', (_, theme) => {
    expect(papers.some(paper => paper.name === theme.paper)).toBe(true);
    expect(filters.some(filter => filter.label === theme.filter)).toBe(true);
    expect(fonts.some(font => font.id === theme.font)).toBe(true);
    expect(frames.some(frame => frame.id === theme.frame)).toBe(true);
    const mark = findFrame(theme.frame).mark;
    if (mark) expect(sprites[mark]).toBeDefined();
  });

  it('self-hosts every theme font as WOFF2 with its licence', () => {
    for (const font of fonts.filter(item => item.file)) {
      expect(existsSync(`public/fonts/themes/${font.file}.woff2`), font.file).toBe(true);
      expect(existsSync(`public/fonts/themes/${font.file}-LICENSE.txt`), font.file).toBe(true);
    }
  });

  it('gives every aesthetic a different look on the strip', () => {
    const photos = layouts[0].slots.map(slot => makePhoto(solid(600, 400, '#b06070'), slot));
    const seen = new Set();
    for (const theme of themes) {
      const filter = filters.find(option => option.label === theme.filter);
      for (const layout of layouts) {
        const canvas = createCanvas(layout.sheet.width / 4, layout.sheet.height / 4);
        const fitted = layout === layouts[0] ? photos : [];
        renderStrip(canvas, {
          layout, photos: fitted, paper: papers.find(paper => paper.name === theme.paper),
          filter: { ...filter, strength: theme.strength }, frame: findFrame(theme.frame), font: findFont(theme.font),
          caption: 'hi', showDate: true, takenAt: new Date(2026, 0, 2), stickers: [],
        }, { exporting: true });
        if (layout === layouts[0]) {
          seen.add(JSON.stringify([pixel(canvas, 1, 150), pixel(canvas, 75, 50), pixel(canvas, 75, 99), pixel(canvas, 7, 7), pixel(canvas, 20, 320)]));
        }
      }
    }
    expect(seen.size).toBe(themes.length);
  }, 30_000);

  it('applies a whole look as one undo step and leaves each part changeable', () => {
    const film = themes.find(theme => theme.id === 'film');
    state.caption = 'keep me';
    checkpoint();
    applyTheme(film);
    expect(state.theme).toBe('film');
    expect(state.paper.name).toBe('Film black');
    expect(state.filter.label).toBe('Sepia');
    expect(state.filter.strength).toBe(35);
    expect(state.font.id).toBe('courier-prime');
    expect(state.frame.id).toBe('film');
    expect(state.caption).toBe('keep me');

    checkpoint();
    state.paper = papers[1];
    expect(state.frame.id).toBe('film');
    undo();
    expect(state.paper.name).toBe('Film black');
    undo();
    expect(state.theme).toBe('cherry');
    expect(state.paper).toBe(papers[0]);
    expect(state.filter).toBe(filters[0]);
    expect(filters.find(filter => filter.label === 'Sepia').strength).toBe(100);
    expect(state.font.id).toBe('pixelify');
    expect(state.frame.id).toBe('cherry');
  });

  it('saves the look and opens older records with the Cherry defaults', () => {
    applyTheme(themes.find(theme => theme.id === 'grunge'));
    const decoded = decodeState(structuredClone(encodeState(state, [])));
    expect(decoded.theme).toBe('grunge');
    expect(decoded.font.id).toBe('permanent-marker');
    expect(decoded.frame.id).toBe('grunge');
    expect(decoded.paper.name).toBe('Photocopy');

    const old = decodeState(oldRecord());
    expect(old.theme).toBe('cherry');
    expect(old.font.id).toBe('pixelify');
    expect(old.frame.id).toBe('cherry');
    expect(decodeState({ theme: 'gone', font: 'gone', frame: 'gone' })).toMatchObject({ theme: 'cherry' });
  });
});
