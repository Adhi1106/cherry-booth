import { effectNames, filters } from './filters.js';
import { findLayout } from './layout.js';
import { papers } from './options.js';
import { defaultTheme, findFont, findFrame, findTheme } from './themes/index.js';

const defaultStrengths = filters.map(option => option.strength);

// The saved form of a strip. Photos are stored as { blob, crop } entries.
export function encodeState(state, photos) {
  return {
    version: 2,
    layout: state.layout.id,
    theme: state.theme, font: state.font.id, frame: state.frame.id,
    photos,
    stickers: state.stickers.map(({ type, label, x, y, size, angle }) => ({ type, label, x, y, size, angle })),
    strengths: filters.map(option => option.strength),
    effects: { ...state.effects },
    paper: state.paper.name, filter: state.filter.label, caption: state.caption, showDate: state.showDate,
    takenAt: state.takenAt, photoSource: state.photoSource, stripId: state.stripId,
  };
}

const number = (value, fallback) => (Number.isFinite(value) ? value : fallback);

// Reads a saved record of any age and fills in whatever it predates.
export function decodeState(data = {}) {
  return {
    layout: findLayout(data.layout),
    theme: findTheme(data.theme)?.id ?? defaultTheme.id,
    font: findFont(data.font),
    frame: findFrame(data.frame),
    photos: (data.photos ?? []).filter(entry => entry?.blob).map(entry => ({
      blob: entry.blob,
      crop: { zoom: number(entry.crop?.zoom, 1), x: number(entry.crop?.x, 0), y: number(entry.crop?.y, 0) },
    })),
    stickers: (data.stickers ?? []).filter(sticker => sticker?.type).map(sticker => ({
      type: sticker.type, label: sticker.label ?? sticker.type,
      x: number(sticker.x, 300), y: number(sticker.y, 300),
      size: number(sticker.size, 100), angle: number(sticker.angle, 0),
    })),
    strengths: filters.map((_, index) => number(data.strengths?.[index], defaultStrengths[index])),
    effects: Object.fromEntries(effectNames.map(name =>
      [name, Math.max(0, Math.min(100, number(data.effects?.[name], 0)))])),
    paper: papers.find(option => option.name === data.paper) ?? papers[0],
    filter: filters.find(option => option.label === data.filter) ?? filters[0],
    caption: typeof data.caption === 'string' ? data.caption : '',
    showDate: data.showDate ?? true,
    takenAt: data.takenAt ? new Date(data.takenAt) : null,
    photoSource: data.photoSource ?? null,
    stripId: data.stripId ?? null,
  };
}
