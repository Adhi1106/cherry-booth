import { filters } from './filters.js';
import { createHistory } from './history.js';
import { defaultLayout } from './layout.js';
import { papers } from './options.js';
import { drawCrop, shelvePhoto } from './photo.js';

export const defaultStrengths = filters.map(option => option.strength);

// How many photos that are no longer on the strip the undo history may keep alive.
export const shelvedPhotoLimit = 9;

export function blankState() {
  return {
    layout: defaultLayout, photos: [], stickers: [], strengths: [...defaultStrengths],
    paper: papers[0], filter: filters[0], caption: '', showDate: true,
    takenAt: null, photoSource: null, stripId: null,
  };
}

// The strip being edited. `strengths` lives on the filter options themselves.
export const state = blankState();
delete state.strengths;

// Things that describe the page rather than the strip, and are never saved or undone.
export const session = {
  draftPhotos: null, selectedSticker: null, selectedFrame: null, stickerCount: 0, nextStickerId: 1,
  stream: null, requesting: false, capturing: false, loading: false,
};

export const history = createHistory();
const hooks = { save() {}, changed() {} };

export function setStateHooks(next) {
  Object.assign(hooks, next);
}

export const isBusy = () => session.loading || session.capturing;
export const isBlank = () => !state.photos.length && !state.stickers.length && !state.caption;

export function snapshot() {
  return {
    ...state,
    photos: state.photos.map(photo => ({ photo, crop: { ...photo.crop } })),
    stickers: state.stickers.map(sticker => ({ ...sticker })),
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
  state.photos = photos.map(({ photo, crop }) => {
    photo.crop = { ...crop };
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
