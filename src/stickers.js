import { $, setPressed } from './dom.js';
import { clampToSheet, stickerSpot } from './layout.js';
import { stickerCollections } from './options.js';
import { spriteCanvas, sprites } from './sprites.js';
import { checkpoint, nextStickerId, session, state, touch } from './state.js';
import { queueRender, render } from './view.js';

// Stickers are drawn on the strip canvas. Each one also has an invisible button laid over
// it, which is what gets focus, pointer drags and key presses.
const handles = new Map();
const paletteButtons = new Map();
const strip = $('strip-canvas');

const findSticker = id => state.stickers.find(sticker => sticker.id === id) ?? null;
export const selectedSticker = () => findSticker(session.selectedSticker);

export function selectSticker(sticker) {
  session.selectedSticker = sticker?.id ?? null;
  if (sticker) session.selectedFrame = null;
  render();
}

function moveSticker(sticker, x, y) {
  Object.assign(sticker, clampToSheet(state.layout.sheet, sticker, x, y));
}

function removeSticker(sticker) {
  if (!sticker) return;
  checkpoint();
  state.stickers = state.stickers.filter(item => item !== sticker);
  session.selectedSticker = null;
  const paletteButton = paletteButtons.get(sticker.id);
  const focusTarget = paletteButton?.isConnected ? paletteButton :
    $('sticker-groups').querySelector('[aria-pressed="true"]');
  focusTarget?.focus();
  render();
}

function createHandle(id) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'strip-sticker';
  element.dataset.stickerId = id;

  let drag = null;
  element.addEventListener('pointerdown', event => {
    const sticker = findSticker(id);
    if (event.button !== 0 || !sticker) return;
    selectSticker(sticker);
    element.focus({ preventScroll: true });
    const bounds = strip.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: sticker.x, startY: sticker.y, bounds, moved: false };
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', event => {
    const sticker = findSticker(id);
    if (drag?.id !== event.pointerId || !sticker) return;
    if (!drag.moved) checkpoint();
    drag.moved = true;
    const { sheet } = state.layout;
    moveSticker(sticker, drag.startX + (event.clientX - drag.x) * sheet.width / drag.bounds.width,
      drag.startY + (event.clientY - drag.y) * sheet.height / drag.bounds.height);
    queueRender();
  });
  element.addEventListener('lostpointercapture', () => {
    if (drag?.moved) touch();
    drag = null;
  });
  element.addEventListener('click', () => selectSticker(findSticker(id)));
  element.addEventListener('keydown', event => {
    const sticker = findSticker(id);
    if (!sticker) return;
    const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeSticker(sticker);
    } else if (vectors[event.key]) {
      event.preventDefault();
      const [dx, dy] = vectors[event.key];
      const step = event.shiftKey ? 5 : 22;
      checkpoint('sticker-nudge');
      moveSticker(sticker, sticker.x + dx * step, sticker.y + dy * step);
      selectSticker(sticker);
    }
  });
  return element;
}

// Brings the handles and the sticker controls in line with the state.
export function syncStickers() {
  const layer = $('strip-stickers');
  const { sheet } = state.layout;
  const live = new Set(state.stickers.map(sticker => sticker.id));
  for (const [id, element] of handles) {
    if (live.has(id)) continue;
    element.remove();
    handles.delete(id);
    paletteButtons.delete(id);
  }
  state.stickers.forEach((sticker, index) => {
    let element = handles.get(sticker.id);
    if (!element) {
      element = createHandle(sticker.id);
      handles.set(sticker.id, element);
    }
    if (layer.children[index] !== element) layer.insertBefore(element, layer.children[index] ?? null);
    element.setAttribute('aria-label', `${sticker.label} sticker. Use arrow keys to move.`);
    element.setAttribute('aria-pressed', String(sticker.id === session.selectedSticker));
    element.style.left = `${sticker.x / sheet.width * 100}%`;
    element.style.top = `${sticker.y / sheet.height * 100}%`;
    element.style.width = `${sticker.size / sheet.width * 100}%`;
    element.style.setProperty('--angle', `${sticker.angle}deg`);
  });

  const selected = selectedSticker();
  if (!selected) session.selectedSticker = null;
  $('sticker-controls').hidden = !selected;
  $('sticker-hint').hidden = Boolean(selected);
  if (selected) {
    $('sticker-size').value = selected.size;
    $('sticker-size-value').textContent = `${selected.size}%`;
    $('sticker-angle').value = selected.angle;
    $('sticker-angle-value').textContent = `${selected.angle}°`;
  }
}

function addSticker(type, label, paletteButton, copyOf = null) {
  if (!sprites[type]) return;
  checkpoint();
  const spot = copyOf ? { x: copyOf.x + 32, y: copyOf.y + 40 } : stickerSpot(state.layout.sheet, session.stickerCount++);
  const sticker = { id: nextStickerId(), type, label, size: copyOf?.size ?? 100, angle: copyOf?.angle ?? 0, x: 0, y: 0 };
  moveSticker(sticker, spot.x, spot.y);
  state.stickers.push(sticker);
  if (paletteButton) paletteButtons.set(sticker.id, paletteButton);
  selectSticker(sticker);
  handles.get(sticker.id)?.focus({ preventScroll: true });
}

function adjustSticker(key, change) {
  const sticker = selectedSticker();
  if (!sticker) return;
  checkpoint(key);
  change(sticker);
  moveSticker(sticker, sticker.x, sticker.y);
  render();
}

const collectionTabs = new Map();

// Shows one sticker collection in the palette.
export function showCollection(name) {
  const entry = collectionTabs.get(name);
  if (!entry) return;
  setPressed($('sticker-groups').children, entry.tab);
  $('sticker-palette').replaceChildren(...entry.options);
  const groups = $('sticker-groups');
  groups.scrollLeft = Math.max(0, entry.tab.offsetLeft - groups.offsetLeft - 8);
}

export function initStickers() {
  for (const [group, collection] of Object.entries(stickerCollections)) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'choice-chip';
    tab.textContent = group;
    tab.setAttribute('aria-pressed', 'false');
    const options = collection.map(([type, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sticker-option';
      button.title = label;
      button.setAttribute('aria-label', `Add ${label.toLowerCase()} sticker`);
      button.append(spriteCanvas(type));
      button.addEventListener('click', () => addSticker(type, label, button));
      return button;
    });
    collectionTabs.set(group, { tab, options });
    tab.addEventListener('click', () => showCollection(group));
    $('sticker-groups').append(tab);
  }
  showCollection('Faves');

  $('sticker-size').addEventListener('input', event =>
    adjustSticker('sticker-size', sticker => { sticker.size = Number(event.target.value); }));
  $('sticker-angle').addEventListener('input', event =>
    adjustSticker('sticker-angle', sticker => { sticker.angle = Number(event.target.value); }));
  $('rotate-sticker').addEventListener('click', () => adjustSticker(null, sticker => {
    sticker.angle += 15;
    if (sticker.angle > 180) sticker.angle -= 360;
  }));
  $('duplicate-sticker').addEventListener('click', () => {
    const sticker = selectedSticker();
    if (sticker) addSticker(sticker.type, sticker.label, paletteButtons.get(sticker.id), sticker);
  });
  $('remove-sticker').addEventListener('click', () => removeSticker(selectedSticker()));
}
