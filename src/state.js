import { filters, noEffects } from './filters.js';
import { createHistory } from './history.js';
import { defaultLayout, moveStickers, moveStrokes } from './layout.js';
import { papers } from './options.js';
import { drawCrop, shelvePhoto } from './photo.js';
import { defaultTheme, findFont, findFrame } from './themes/index.js';

export const defaultStrengths = filters.map(option => option.strength);

// How many photos that are no longer on the strip the undo history may keep alive.
export const shelvedPhotoLimit = 9;

export function blankState() {
  return {
    layout: defaultLayout, photos: [], stickers: [], strokes: [], strengths: [...defaultStrengths],
    paper: papers[0], filter: filters[0], caption: '', showDate: true,
    theme: defaultTheme.id, font: findFont(), frame: findFrame(), effects: noEffects(),
    takenAt: null, photoSource: null, stripId: null,
  };
}

// The strip being edited. `strengths` lives on the filter options themselves.
export const state = blankState();
delete state.strengths;

// Things that describe the page rather than the strip, and are never saved or undone.
export const session = {
  draftPhotos: null, selectedSticker: null, selectedFrame: null, stickerCount: 0, nextStickerId: 1,
  drawTool: null, gesturing: false,
  stream: null, requesting: false, capturing: false, loading: false, retakeIndex: null,
};

export const history = createHistory();
const hooks = { save() {}, changed() {} };

export function setStateHooks(next) {
  Object.assign(hooks, next);
}

export const isBusy = () => session.loading || session.capturing;
export const isBlank = () => !state.photos.length && !state.stickers.length && !state.strokes.length && !state.caption;

export function snapshot() {
  return {
    ...state,
    photos: state.photos.map(photo => ({ photo, crop: { ...photo.crop } })),
    stickers: state.stickers.map(sticker => ({ ...sticker })),
    strokes: [...state.strokes],
    effects: { ...state.effects },
    strengths: filters.map(option => option.strength),
  };
}

// Old steps can pin every photo ever taken. Keep a bounded number of photos that are off the
// strip, and only their sources: the cropped copies are rebuilt if a step is restored.
function trimHistory() {
  const live = new Set([...state.photos, ...(session.draftPhotos ?? [])]);
  const shelved = () => {
    const found = new Set();
    for (const entry of history.entries) {
      for (const { photo } of entry.photos) if (!live.has(photo)) found.add(photo);
    }
    return found;
  };
  let held = shelved();
  while (held.size > shelvedPhotoLimit && history.length > 1) {
    history.dropOldest();
    held = shelved();
  }
  for (const photo of held) shelvePhoto(photo);
}

// Call before changing the strip.
export function checkpoint(key = null) {
  hooks.save();
  if (history.record(key, snapshot)) trimHistory();
  hooks.changed();
}

// Asks for an autosave after a change that needs no undo step of its own.
export function touch() {
  hooks.save();
}

export function nextStickerId() {
  return session.nextStickerId++;
}

// Replaces the whole strip with a snapshot. The caller renders afterwards.
export function restore(snap) {
  const { photos, stickers, strengths, ...rest } = snap;
  Object.assign(state, rest);
  state.effects = { ...noEffects(), ...rest.effects };
  state.strokes = [...(rest.strokes ?? [])];
  const { slots } = state.layout;
  state.photos = photos.slice(0, slots.length).map(({ photo, crop }, index) => {
    photo.crop = { ...crop };
    photo.frame = { width: slots[index].width, height: slots[index].height };
    drawCrop(photo);
    return photo;
  });
  state.stickers = stickers.map(sticker => ({ ...sticker, id: sticker.id ?? nextStickerId() }));
  filters.forEach((option, index) => { option.strength = strengths?.[index] ?? defaultStrengths[index]; });
  session.selectedFrame = null;
  session.selectedSticker = null;
}

export function undo() {
  if (isBusy() || !history.length) return false;
  restore(history.pop());
  hooks.save();
  hooks.changed();
  return true;
}

// Switches the sheet. Photos keep their order and crop and are re-cut for their new frames;
// ones beyond the new shot count leave the strip. Stickers keep their relative place.
export function applyLayout(layout) {
  const from = state.layout;
  if (from === layout) return 0;
  const dropped = Math.max(0, state.photos.length - layout.slots.length);
  state.stickers = moveStickers(state.stickers, from.sheet, layout.sheet);
  state.strokes = moveStrokes(state.strokes, from.sheet, layout.sheet);
  state.layout = layout;
  state.photos = state.photos.slice(0, layout.slots.length);
  state.photos.forEach((photo, index) => {
    const { width, height } = layout.slots[index];
    photo.frame = { width, height };
    drawCrop(photo);
  });
  session.selectedFrame = null;
  return dropped;
}

// Applies a whole aesthetic: paper, filter and strength, caption font and frame details.
// The caller takes the checkpoint, so this is one undo step.
export function applyTheme(theme) {
  state.theme = theme.id;
  state.paper = papers.find(option => option.name === theme.paper) ?? papers[0];
  state.filter = filters.find(option => option.label === theme.filter) ?? filters[0];
  if (state.filter.matrix) state.filter.strength = theme.strength;
  state.font = findFont(theme.font);
  state.frame = findFrame(theme.frame);
  state.effects = { ...noEffects(), ...theme.effects };
}
