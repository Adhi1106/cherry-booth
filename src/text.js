import { $, setPressed } from './dom.js';
import { itemLimits, stickerSpot } from './layout.js';
import { checkpoint, nextStickerId, session, state } from './state.js';
import { adjustSticker, handleFor, kindOf, moveSticker, removeSticker, selectedSticker, selectSticker } from './stickers.js';
import { loadFont } from './themes/fonts.js';
import { findFont, fonts } from './themes/index.js';
import { render } from './view.js';

// Free text on the strip. A line of text is an item like a sticker: it shares the same
// handles, dragging, keys, undo and saving, and adds words, a font and a colour.
export const inkColors = [
  ['#50283d', 'Plum'], ['#ffffff', 'White'], ['#111111', 'Black'], ['#d83668', 'Cherry red'],
  ['#f77aa9', 'Pink'], ['#ffdb83', 'Butter yellow'], ['#2bb5a6', 'Teal'], ['#3f7fc0', 'Blue'],
];

// A row of colour buttons plus a free colour picker. Returns a function that marks the current one.
export function colorRow(container, name, onPick) {
  const buttons = inkColors.map(([value, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'paper-swatch';
    button.title = label;
    button.dataset.color = value;
    button.setAttribute('aria-label', `${label} ${name}`);
    button.setAttribute('aria-pressed', 'false');
    button.style.setProperty('--swatch', value);
    button.addEventListener('click', () => onPick(value));
    return button;
  });
  const custom = document.createElement('input');
  custom.type = 'color';
  custom.className = 'color-input';
  custom.setAttribute('aria-label', `Custom ${name}`);
  custom.addEventListener('input', () => onPick(custom.value));
  container.append(...buttons, custom);
  return value => {
    setPressed(buttons, buttons.find(button => button.dataset.color === value.toLowerCase()));
    custom.value = value;
  };
}

const selectedText = () => {
  const item = selectedSticker();
  return item && kindOf(item) === 'text' ? item : null;
};

let markColor = () => {};
const wantedFonts = new Set();

export function syncText() {
  const item = selectedText();
  $('text-controls').hidden = !item;
  $('text-hint').hidden = Boolean(item);
  if (item) {
    if ($('text-value').value !== item.text) $('text-value').value = item.text;
    $('text-font').value = item.font;
    $('text-size').value = item.size;
    $('text-size-value').textContent = String(Math.round(item.size));
    $('text-angle').value = item.angle;
    $('text-angle-value').textContent = `${item.angle}°`;
    markColor(item.color);
  }
  // Fetch any font a line of text needs, then draw again once it has arrived.
  for (const sticker of state.stickers) {
    if (kindOf(sticker) !== 'text' || wantedFonts.has(sticker.font)) continue;
    wantedFonts.add(sticker.font);
    void loadFont(findFont(sticker.font)).then(loaded => {
      if (loaded) render();
      else wantedFonts.delete(sticker.font);
    });
  }
}

function addText(copyOf = null) {
  checkpoint();
  const spot = copyOf ? { x: copyOf.x + 24, y: copyOf.y + 48 }
    : { x: state.layout.sheet.width / 2, y: stickerSpot(state.layout.sheet, session.stickerCount++).y };
  const item = {
    id: nextStickerId(), kind: 'text', text: copyOf?.text ?? 'hello!', font: copyOf?.font ?? state.font.id,
    color: copyOf?.color ?? inkColors[0][0], size: copyOf?.size ?? 64, angle: copyOf?.angle ?? 0, x: 0, y: 0,
  };
  moveSticker(item, spot.x, spot.y);
  state.stickers.push(item);
  selectSticker(item);
  return item;
}

export function initText() {
  for (const font of fonts) $('text-font').add(new Option(font.name, font.id));
  const [min, max] = itemLimits.text;
  $('text-size').min = min;
  $('text-size').max = max;

  $('add-text').addEventListener('click', () => {
    addText();
    $('text-value').focus();
    $('text-value').select();
  });
  $('text-value').addEventListener('input', event => {
    const value = event.target.value;
    // An empty line cannot be seen or picked up again, so keep a placeholder until words arrive.
    adjustSticker('text-value', item => { item.text = value.trim() ? value : ' '; });
  });
  $('text-font').addEventListener('change', event =>
    adjustSticker(null, item => { item.font = event.target.value; }));
  $('text-size').addEventListener('input', event =>
    adjustSticker('text-size', item => { item.size = Number(event.target.value); }));
  $('text-angle').addEventListener('input', event =>
    adjustSticker('text-angle', item => { item.angle = Number(event.target.value); }));
  markColor = colorRow($('text-colors'), 'text', value =>
    adjustSticker('text-color', item => { item.color = value; }));
  $('duplicate-text').addEventListener('click', () => {
    const item = selectedText();
    if (!item) return;
    const copy = addText(item);
    handleFor(copy.id)?.focus({ preventScroll: true });
  });
  $('remove-text').addEventListener('click', () => removeSticker(selectedText()));
}
