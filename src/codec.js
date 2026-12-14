import { readBurst } from './burst.js';
import { effectNames, filters } from './filters.js';
import { findLayout } from './layout.js';
import { papers } from './options.js';
import { defaultTheme, findFont, findFrame, findTheme } from './themes/index.js';

const defaultStrengths = filters.map(option => option.strength);

// The saved form of a strip. Photos are stored as { blob, crop, burst } entries.
export function encodeState(state, photos) {
  return {
    version: 2,
    layout: state.layout.id,
    theme: state.theme, font: state.font.id, frame: state.frame.id,
    photos,
    stickers: state.stickers.map(({ id: _id, ...item }) => ({ ...item })),
    strokes: state.strokes.map(stroke => ({ ...stroke, points: [...stroke.points] })),
    strengths: filters.map(option => option.strength),
    effects: { ...state.effects },
    paper: state.paper.name, filter: state.filter.label, caption: state.caption, showDate: state.showDate,
    takenAt: state.takenAt, photoSource: state.photoSource, stripId: state.stripId,
  };
}

const number = (value, fallback) => (Number.isFinite(value) ? value : fallback);
const color = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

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
      burst: readBurst(entry.burst),
    })),
    stickers: (data.stickers ?? []).flatMap(item => {
      const place = { x: number(item?.x, 300), y: number(item?.y, 300), angle: number(item?.angle, 0) };
      if (item?.kind === 'text' && typeof item.text === 'string' && item.text.trim()) {
        return [{
          kind: 'text', text: item.text.slice(0, 60), font: findFont(item.font).id,
          color: color(item.color, '#50283d'), ...place, size: number(item.size, 60),
        }];
      }
      return item?.type ? [{ type: item.type, label: item.label ?? item.type, ...place, size: number(item.size, 100) }] : [];
    }),
    strokes: (data.strokes ?? []).flatMap(stroke => {
      const points = Array.isArray(stroke?.points) ? stroke.points.filter(Number.isFinite) : [];
      if (points.length < 2 || points.length % 2) return [];
      return [{ color: color(stroke.color, '#50283d'), width: number(stroke.width, 10), erase: stroke.erase === true, points }];
    }),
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
