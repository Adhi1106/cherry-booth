import { drawSprite, spriteCanvas, sprites } from './sprites.js';
import { filters, gradePhoto, mixPhoto } from './filters.js';
import { deleteStrip, listStrips, loadSession, saveSession, saveStrip } from './store.js';

const $ = id => document.getElementById(id);
const strip = $('strip-canvas');
const preview = $('last-photo');
const video = $('camera-video');
const livePreview = $('live-photo');
// All strip layout is in sheet units. The preview canvas is 1x; exports are photoScale x.
const sheet = { width: 600, height: 1350 };
const frame = { width: 548, height: 366, margin: 26, gap: 24 };
const photoScale = 2;
const sourceLimit = 1400;
const shotCount = 3;
const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

const poseIdeas = {
  Cute: [
    'Make a tiny finger heart!', 'Blow a kiss!', 'Cup your face like a flower!', 'Give us a little wink!',
    'Double peace signs!', 'Make a big heart above your head!', 'Do the sweetest little pout!',
  ],
  Sassy: [
    'Give your best side-eye!', 'Channel a magazine cover!', 'Raise one eyebrow!',
    'Look scandalized!', 'Serve a dramatic hair flip!', 'Give us an over-the-shoulder stare!',
    'Tilt your chin and smirk!',
  ],
  Goofy: [
    'Make the weirdest face you can!', 'Puff up your cheeks!', 'Pretend you’ve seen a ghost!',
    'Do the world’s worst wink!', 'Make a fake mustache with your finger!',
    'Give a wildly dramatic thumbs-up!', 'Try to make your nose disappear!',
  ],
  Chill: [
    'Rest your chin on your hand!', 'Look off into the distance!', 'Close your eyes and smile!',
    'Lean in like it’s a candid!', 'Do a slow little peace sign!', 'Give a soft half-smile!',
    'Drop your shoulders and look up!',
  ],
};

const papers = [
  { name: 'Vanilla', color: '#fffaf4', matte: '#f4e8e6' },
  { name: 'Strawberry', color: '#ffd6e9', matte: '#f4bfd8' },
  { name: 'Lavender', color: '#e8ddff', matte: '#dacef1' },
  { name: 'Buttercream', color: '#ffe9b1', matte: '#f4da9d' },
  { name: 'Mint', color: '#def3df', matte: '#c6e6c9' },
  { name: 'Cherry', color: '#9f2552', matte: '#c35278', ink: '#fff5f8' },
];

const stickerCollections = {
  Faves: [
    ['cherries', 'Cherries'], ['heart', 'Heart'], ['bow', 'Bow'], ['sparkles', 'Sparkles'],
    ['flower', 'Flower'], ['star', 'Star'], ['bunny', 'Bunny'],
  ],
  Treats: [
    ['strawberry', 'Strawberry'], ['cupcake', 'Cupcake'], ['donut', 'Donut'], ['icecream', 'Ice cream'],
    ['candy', 'Candy'], ['milk', 'Strawberry milk'], ['boba', 'Boba'],
  ],
  Critters: [
    ['kitten', 'Kitten'], ['frog', 'Frog'], ['duck', 'Duck'], ['bear', 'Bear'],
    ['chick', 'Chick'], ['puppy', 'Puppy'], ['ghost', 'Ghost'],
  ],
  Party: [
    ['crown', 'Crown'], ['balloon', 'Balloon'], ['butterfly', 'Butterfly'], ['rainbow', 'Rainbow'],
    ['moon', 'Moon'], ['music', 'Music note'], ['gift', 'Gift'],
  ],
};

const defaultStrengths = filters.map(option => option.strength);

// A photo is { source, canvas, crop, blob }: the uncropped original (capped at sourceLimit),
// the cropped frame at photoScale, the crop that links them, and a cached JPEG of the source.
let photos = [];
let draftPhotos = null;
let photoSource = null;
let takenAt = null;
let filter = filters[0];
let paper = papers[0];
let caption = '';
let showDate = true;
let stickers = [];
let selectedSticker = null;
let selectedFrame = null;
let stickerCount = 0;
let stripId = null;
let stream = null;
let cameraEpoch = 0;
let requesting = false;
let capturing = false;
let loading = false;
let uploadTarget = null;
let vibe = 'Mixed vibe';
let recentPoses = [];
let liveAnimation = null;
let liveDrawAt = 0;

for (const element of document.querySelectorAll('[data-icon]')) {
  element.append(spriteCanvas(element.dataset.icon));
}
$('site-icon').href = spriteCanvas('cherries').toDataURL();

function announce(id, message) {
  const element = $(id);
  element.textContent = message;
  element.hidden = !message;
}

function setPressed(buttons, selectedButton) {
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button === selectedButton));
  }
}

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function readTheme() {
  try {
    return localStorage.getItem('cherry-booth-theme') ?? 'auto';
  } catch {
    return 'auto';
  }
}

const scheme = matchMedia('(prefers-color-scheme: dark)');
const themeButtons = $('theme-switch').querySelectorAll('button');
let theme = readTheme();

function applyTheme() {
  document.documentElement.dataset.theme = theme === 'auto' ? (scheme.matches ? 'dark' : 'light') : theme;
  setPressed(themeButtons, Array.from(themeButtons).find(button => button.dataset.themeChoice === theme));
}

for (const button of themeButtons) {
  button.addEventListener('click', () => {
    theme = button.dataset.themeChoice;
    applyTheme();
    try {
      localStorage.setItem('cherry-booth-theme', theme);
    } catch {
      // The selected theme still applies for this visit.
    }
  });
}

scheme.addEventListener('change', applyTheme);
applyTheme();

function choose(items, count) {
  const pool = [...items];
  return Array.from({ length: count }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
}

function nextPoses() {
  const available = prompts => prompts.filter(prompt => !recentPoses.includes(prompt));
  recentPoses = vibe === 'Mixed vibe'
    ? choose(Object.values(poseIdeas), shotCount).map(prompts => choose(available(prompts), 1)[0])
    : choose(available(poseIdeas[vibe]), shotCount);
  return recentPoses;
}

for (const label of [...Object.keys(poseIdeas), 'Mixed vibe']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className = 'choice-chip';
  button.setAttribute('aria-pressed', String(label === vibe));
  button.addEventListener('click', () => {
    vibe = label;
    setPressed($('vibe-options').children, button);
  });
  $('vibe-options').append(button);
}

const filterThumbs = [];
filters.forEach((option, index) => {
  const button = document.createElement('button');
  const thumb = newCanvas(132, 76);
  button.type = 'button';
  button.className = 'filter-option';
  button.setAttribute('aria-pressed', String(index === 0));
  thumb.className = 'filter-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  filterThumbs.push(thumb);
  button.append(thumb, option.label);
  button.addEventListener('click', () => {
    checkpoint();
    filter = option;
    syncChoices();
    render();
  });
  $('filters').append(button);
});

function syncFilterControl() {
  const control = $('filter-strength');
  control.disabled = !filter.matrix;
  control.value = filter.strength;
  control.setAttribute('aria-valuetext', `${filter.strength}%`);
  $('filter-value').textContent = filter.matrix ? `${filter.strength}%` : 'Original';
}

$('filter-strength').addEventListener('input', event => {
  checkpoint('filter-strength');
  filter.strength = Number(event.target.value);
  syncFilterControl();
  updateView();
  renderStrip(strip);
});

papers.forEach((option, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'paper-swatch';
  button.setAttribute('aria-label', option.name);
  button.setAttribute('aria-pressed', String(index === 0));
  button.title = option.name;
  button.style.setProperty('--swatch', option.color);
  button.addEventListener('click', () => {
    checkpoint();
    paper = option;
    syncChoices();
    renderStrip(strip);
  });
  $('paper-colors').append(button);
});

// Puts the filter, paper, caption and date controls back in step with the state.
function syncChoices() {
  setPressed($('filters').children, $('filters').children[filters.indexOf(filter)]);
  setPressed($('paper-colors').children, $('paper-colors').children[papers.indexOf(paper)]);
  if ($('caption').value !== caption) $('caption').value = caption;
  $('show-date').checked = showDate;
  syncFilterControl();
}

function newCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function drawPhoto(context, source, sourceWidth, sourceHeight, offsetY = 0, mirrored = false) {
  const { width, height } = context.canvas;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  context.save();
  if (mirrored) {
    context.translate(width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(source, (sourceWidth - cropWidth) / 2, offsetY + (sourceHeight - cropHeight) / 2,
    cropWidth, cropHeight, 0, 0, width, height);
  context.restore();
}

// Copies an image, video frame or slice of one into a canvas no longer than sourceLimit.
function toSource(image, width, height, { offsetY = 0, mirrored = false } = {}) {
  const ratio = Math.min(1, sourceLimit / Math.max(width, height));
  const canvas = newCanvas(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  if (mirrored) {
    context.translate(canvas.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(image, 0, offsetY, width, height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Where the crop sits in the source. crop.x and crop.y run from -1 to 1 across the spare room.
function cropBox({ source, crop }) {
  const scale = Math.max(frame.width / source.width, frame.height / source.height) * crop.zoom;
  const width = frame.width / scale;
  const height = frame.height / scale;
  const slackX = source.width - width;
  const slackY = source.height - height;
  return { scale, width, height, slackX, slackY, x: slackX / 2 * (1 + crop.x), y: slackY / 2 * (1 + crop.y) };
}

const gradeCache = new WeakMap();

function drawCrop(photo) {
  const box = cropBox(photo);
  const context = photo.canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(photo.source, box.x, box.y, box.width, box.height, 0, 0, photo.canvas.width, photo.canvas.height);
  gradeCache.delete(photo.canvas);
}

function makePhoto(source, crop = null) {
  const photo = {
    source, blob: null, crop: { zoom: 1, x: 0, y: 0, ...crop },
    canvas: newCanvas(frame.width * photoScale, frame.height * photoScale),
  };
  drawCrop(photo);
  return photo;
}

function paintPhoto(context, canvas, x, y, look = filter, width = canvas.width, height = canvas.height) {
  let graded;
  if (look.matrix && look.strength > 0) {
    const cached = gradeCache.get(canvas);
    if (cached?.look === look) {
      graded = cached.canvas;
    } else {
      graded = cached?.canvas ?? newCanvas(canvas.width, canvas.height);
      gradePhoto(canvas.getContext('2d'), graded.getContext('2d'), look.matrix);
      gradeCache.set(canvas, { canvas: graded, look });
    }
  }
  mixPhoto(context, canvas, graded, look.strength, x, y, width, height);
}

const liveOriginal = newCanvas(frame.width, frame.height).getContext('2d', { willReadFrequently: true });
const liveGrade = newCanvas(frame.width, frame.height).getContext('2d');
const liveOutput = livePreview.getContext('2d');

function drawLivePreview(time) {
  if (video.videoWidth && time - liveDrawAt >= 38) {
    drawPhoto(liveOriginal, video, video.videoWidth, video.videoHeight, 0, true);
    gradePhoto(liveOriginal, liveGrade, filter.matrix);
    mixPhoto(liveOutput, liveOriginal.canvas, liveGrade.canvas, filter.strength);
    liveDrawAt = time;
  }
  liveAnimation = requestAnimationFrame(drawLivePreview);
}

function updateView() {
  const last = photos.at(-1);
  const gradedLive = Boolean(stream && filter.matrix && filter.strength > 0);
  $('viewfinder').dataset.mode = stream ? 'live' : last ? 'photo' : 'standby';
  video.hidden = !stream;
  video.classList.toggle('graded-source', gradedLive);
  video.setAttribute('aria-hidden', String(gradedLive));
  livePreview.hidden = !gradedLive;
  preview.hidden = Boolean(stream) || !last;

  if (gradedLive && liveAnimation === null) {
    liveAnimation = requestAnimationFrame(drawLivePreview);
  } else if (!gradedLive && liveAnimation !== null) {
    cancelAnimationFrame(liveAnimation);
    liveAnimation = null;
  }
  if (!preview.hidden) paintPhoto(preview.getContext('2d'), last.canvas, 0, 0, filter, frame.width, frame.height);
}

function renderStrip(canvas, exporting = false) {
  const context = canvas.getContext('2d');
  const stripPhotos = exporting ? photos : draftPhotos ?? photos;
  context.save();
  context.scale(canvas.width / sheet.width, canvas.height / sheet.height);
  context.imageSmoothingQuality = 'high';
  context.fillStyle = paper.color;
  context.fillRect(0, 0, sheet.width, sheet.height);

  for (let slot = 0; slot < shotCount; slot += 1) {
    const y = frame.margin + slot * (frame.height + frame.gap);
    if (stripPhotos[slot]) {
      paintPhoto(context, stripPhotos[slot].canvas, frame.margin, y, filter, frame.width, frame.height);
    } else {
      context.fillStyle = paper.matte;
      context.fillRect(frame.margin, y, frame.width, frame.height);
      if (!exporting) {
        context.save();
        context.globalAlpha = 0.37;
        context.strokeStyle = '#9e5e7f';
        context.lineWidth = 4;
        context.setLineDash([12, 10]);
        context.strokeRect(frame.margin + 11, y + 11, frame.width - 22, frame.height - 22);
        drawSprite(context, 'camera', sheet.width / 2 - 44, y + frame.height / 2 - 44, 88);
        context.restore();
      }
    }
  }

  drawSprite(context, 'cherries', 270, 1184, 60);
  context.fillStyle = paper.ink ?? '#843b61';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '700 47px Pixelify, monospace';
  context.fillText(caption.trim() || 'cherry booth', 300, 1272, 540);
  if (showDate && takenAt) {
    context.font = '700 27px "DM Sans", sans-serif';
    context.fillText(dateFormat.format(takenAt), 300, 1316, 540);
  }

  if (exporting) {
    for (const sticker of stickers) {
      context.save();
      context.translate(sticker.x, sticker.y);
      context.rotate(sticker.angle * Math.PI / 180);
      drawSprite(context, sticker.type, -sticker.size / 2, -sticker.size / 2, sticker.size);
      context.restore();
    }
  }
  context.restore();
}

// ---- Undo ----------------------------------------------------------------------------

const history = [];
let lastCheckpoint = { key: null, at: 0 };

function snapshot() {
  return {
    photos: photos.map(photo => ({ photo, crop: { ...photo.crop } })),
    stickers: stickers.map(({ type, label, x, y, size, angle, paletteButton }) =>
      ({ type, label, x, y, size, angle, paletteButton })),
    strengths: filters.map(option => option.strength),
    paper, filter, caption, showDate, takenAt, photoSource, stripId,
  };
}

// Call before changing the strip. Rapid repeats with the same key (a slider drag, typing)
// fold into one undo step.
function checkpoint(key = null) {
  scheduleSave();
  const now = performance.now();
  const repeat = key && key === lastCheckpoint.key && now - lastCheckpoint.at < 900;
  lastCheckpoint = { key, at: now };
  if (repeat) return;
  history.push(snapshot());
  if (history.length > 30) history.shift();
  $('undo').disabled = false;
}

function restore(state) {
  photos = state.photos.map(({ photo, crop }) => {
    photo.crop = { ...crop };
    drawCrop(photo);
    return photo;
  });
  for (const sticker of stickers) sticker.element.remove();
  stickers = [];
  selectSticker(null);
  for (const data of state.stickers) spawnSticker(data);
  filters.forEach((option, index) => { option.strength = state.strengths[index] ?? defaultStrengths[index]; });
  ({ paper, filter, caption, showDate, takenAt, photoSource, stripId } = state);
  selectedFrame = null;
  syncChoices();
  render();
}

function undo() {
  if (loading || capturing || !history.length) return;
  restore(history.pop());
  lastCheckpoint = { key: null, at: 0 };
  scheduleSave();
  announce('strip-message', 'Undid the last change.');
}

$('undo').addEventListener('click', undo);
document.addEventListener('keydown', event => {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
  if (event.target.closest?.('input[type="text"], dialog')) return;
  event.preventDefault();
  undo();
});

const isBlank = () => !photos.length && !stickers.length && !caption;

$('start-over').addEventListener('click', () => {
  checkpoint();
  restore({
    photos: [], stickers: [], strengths: defaultStrengths, paper: papers[0], filter: filters[0],
    caption: '', showDate: true, takenAt: null, photoSource: null, stripId: null,
  });
  stickerCount = 0;
  announce('strip-note', 'Fresh strip. Undo brings the last one back.');
  $('shutter').focus();
});

// ---- Stickers ------------------------------------------------------------------------

function placeSticker(sticker, x, y) {
  const radians = sticker.angle * Math.PI / 180;
  const half = sticker.size * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians))) / 2;
  sticker.x = clamp(x, half, sheet.width - half);
  sticker.y = clamp(y, half, sheet.height - half);
  const style = sticker.element.style;
  style.left = `${sticker.x / sheet.width * 100}%`;
  style.top = `${sticker.y / sheet.height * 100}%`;
  style.width = `${sticker.size / sheet.width * 100}%`;
  style.setProperty('--angle', `${sticker.angle}deg`);
}

function selectSticker(sticker) {
  if (selectedSticker) selectedSticker.element.setAttribute('aria-pressed', 'false');
  selectedSticker = sticker;
  $('sticker-controls').hidden = !sticker;
  $('sticker-hint').hidden = Boolean(sticker);
  if (sticker) {
    sticker.element.setAttribute('aria-pressed', 'true');
    syncStickerControls(sticker);
    if (selectedFrame !== null) selectFrame(null);
  }
}

function syncStickerControls(sticker) {
  $('sticker-size').value = sticker.size;
  $('sticker-size-value').textContent = `${sticker.size}%`;
  $('sticker-angle').value = sticker.angle;
  $('sticker-angle-value').textContent = `${sticker.angle}°`;
}

function removeSticker(sticker) {
  if (!sticker) return;
  checkpoint();
  sticker.element.remove();
  stickers = stickers.filter(item => item !== sticker);
  selectSticker(null);
  const focusTarget = sticker.paletteButton?.isConnected ? sticker.paletteButton :
    $('sticker-groups').querySelector('[aria-pressed="true"]');
  focusTarget?.focus();
  render();
}

// Puts a sticker on the strip without touching undo, selection or focus.
function spawnSticker({ type, label, x, y, size = 100, angle = 0, paletteButton = null }) {
  if (!sprites[type]) return null;
  const element = document.createElement('button');
  const sticker = { type, label, size, angle, element, paletteButton };
  element.type = 'button';
  element.className = 'strip-sticker';
  element.setAttribute('aria-label', `${label} sticker. Use arrow keys to move.`);
  element.setAttribute('aria-pressed', 'false');
  element.append(spriteCanvas(type));
  $('strip-stickers').append(element);
  placeSticker(sticker, x, y);
  stickers.push(sticker);

  let drag = null;
  element.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    selectSticker(sticker);
    element.focus({ preventScroll: true });
    const bounds = strip.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: sticker.x, startY: sticker.y, bounds, moved: false };
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved) checkpoint();
    drag.moved = true;
    placeSticker(sticker, drag.startX + (event.clientX - drag.x) * sheet.width / drag.bounds.width,
      drag.startY + (event.clientY - drag.y) * sheet.height / drag.bounds.height);
  });
  element.addEventListener('lostpointercapture', () => {
    if (drag?.moved) scheduleSave();
    drag = null;
  });
  element.addEventListener('click', () => selectSticker(sticker));
  element.addEventListener('keydown', event => {
    const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeSticker(sticker);
    } else if (vectors[event.key]) {
      event.preventDefault();
      const [dx, dy] = vectors[event.key];
      const step = event.shiftKey ? 5 : 22;
      checkpoint('sticker-nudge');
      selectSticker(sticker);
      placeSticker(sticker, sticker.x + dx * step, sticker.y + dy * step);
    }
  });
  return sticker;
}

function addSticker(type, label, paletteButton, copyOf = null) {
  checkpoint();
  const position = copyOf ? null : stickerCount++ % 9;
  const sticker = spawnSticker({
    type, label, paletteButton, size: copyOf?.size, angle: copyOf?.angle,
    x: copyOf ? copyOf.x + 32 : position % 2 ? 500 : 105,
    y: copyOf ? copyOf.y + 40 : 310 + position * 85,
  });
  selectSticker(sticker);
  sticker.element.focus({ preventScroll: true });
  render();
}

for (const [group, collection] of Object.entries(stickerCollections)) {
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'choice-chip';
  tab.textContent = group;
  tab.setAttribute('aria-pressed', String(group === 'Faves'));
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
  tab.addEventListener('click', () => {
    setPressed($('sticker-groups').children, tab);
    $('sticker-palette').replaceChildren(...options);
  });
  $('sticker-groups').append(tab);
  if (group === 'Faves') $('sticker-palette').append(...options);
}

function adjustSticker(key, change) {
  const sticker = selectedSticker;
  if (!sticker) return;
  checkpoint(key);
  change(sticker);
  placeSticker(sticker, sticker.x, sticker.y);
  syncStickerControls(sticker);
}

$('sticker-size').addEventListener('input', event =>
  adjustSticker('sticker-size', sticker => { sticker.size = Number(event.target.value); }));
$('sticker-angle').addEventListener('input', event =>
  adjustSticker('sticker-angle', sticker => { sticker.angle = Number(event.target.value); }));
$('rotate-sticker').addEventListener('click', () => adjustSticker(null, sticker => {
  sticker.angle += 15;
  if (sticker.angle > 180) sticker.angle -= 360;
}));
$('duplicate-sticker').addEventListener('click', () => {
  const sticker = selectedSticker;
  if (sticker) addSticker(sticker.type, sticker.label, sticker.paletteButton, sticker);
});
$('remove-sticker').addEventListener('click', () => removeSticker(selectedSticker));
$('paper-preview').addEventListener('pointerdown', event => {
  if (event.target === strip || event.target.closest('.strip-frame')) selectSticker(null);
  if (event.target === strip) selectFrame(null);
});

// ---- Editor tabs ---------------------------------------------------------------------

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
function showTab(active) {
  for (const tab of tabs) {
    const selected = tab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !selected;
  }
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => showTab(tab));
  tab.addEventListener('keydown', event => {
    const next = {
      ArrowLeft: tabs.at(index - 1), ArrowRight: tabs[(index + 1) % tabs.length], Home: tabs[0], End: tabs.at(-1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    showTab(next);
    next.focus();
  });
});

// ---- Single photos: select, crop, retake, replace --------------------------------------

let renderQueued = false;
function queueRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function selectFrame(index) {
  selectedFrame = index;
  if (index !== null) selectSticker(null);
  syncFrames();
}

// Moves the picture inside its frame by a distance given in sheet units.
function panPhoto(photo, from, dx, dy) {
  const box = cropBox(photo);
  const shift = (start, distance, slack) =>
    slack > 0.5 ? clamp(start - distance / box.scale / (slack / 2), -1, 1) : 0;
  photo.crop.x = shift(from.x, dx, box.slackX);
  photo.crop.y = shift(from.y, dy, box.slackY);
  drawCrop(photo);
  queueRender();
}

const frameButtons = [];
const pickerButtons = [];
for (let index = 0; index < shotCount; index += 1) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'strip-frame';
  button.hidden = true;
  button.setAttribute('aria-label', `Photo ${index + 1}. Select to adjust, then use arrow keys to move it.`);
  button.style.top = `${(frame.margin + index * (frame.height + frame.gap)) / sheet.height * 100}%`;
  frameButtons.push(button);
  $('strip-frames').append(button);

  let drag = null;
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !photos[index]) return;
    const wasSelected = selectedFrame === index;
    selectFrame(index);
    // The first touch only selects, so a swipe over the strip can still scroll the page.
    if (event.pointerType === 'touch' && !wasSelected) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: { ...photos[index].crop },
      ratio: sheet.width / strip.getBoundingClientRect().width, moved: false };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId || !photos[index]) return;
    if (!drag.moved) checkpoint();
    drag.moved = true;
    panPhoto(photos[index], drag.from, (event.clientX - drag.x) * drag.ratio, (event.clientY - drag.y) * drag.ratio);
  });
  button.addEventListener('lostpointercapture', () => { drag = null; });
  button.addEventListener('click', () => {
    selectFrame(index);
    showTab($('photos-tab'));
  });
  button.addEventListener('keydown', event => {
    const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (!vectors[event.key] || !photos[index]) return;
    event.preventDefault();
    const [dx, dy] = vectors[event.key];
    const step = event.shiftKey ? 6 : 24;
    checkpoint('photo-nudge');
    if (selectedFrame !== index) selectFrame(index);
    panPhoto(photos[index], { ...photos[index].crop }, dx * step, dy * step);
  });

  const pick = document.createElement('button');
  pick.type = 'button';
  pick.className = 'choice-chip';
  pick.textContent = `Photo ${index + 1}`;
  pick.addEventListener('click', () => selectFrame(selectedFrame === index ? null : index));
  pickerButtons.push(pick);
  $('photo-picker').append(pick);
}

function syncFrames() {
  const busy = loading || capturing;
  const photo = selectedFrame === null ? null : photos[selectedFrame];
  frameButtons.forEach((button, index) => {
    button.hidden = !photos[index] || capturing;
    button.setAttribute('aria-pressed', String(index === selectedFrame));
  });
  pickerButtons.forEach((button, index) => {
    button.disabled = !photos[index] || busy;
    button.setAttribute('aria-pressed', String(index === selectedFrame));
  });
  $('photo-tools').hidden = !photo;
  $('photo-hint').hidden = Boolean(photo);
  $('photo-hint').textContent = photos.length
    ? 'Pick a photo to zoom, move, retake or replace.'
    : 'Take or add photos first, then pick one to adjust.';
  if (photo) {
    const zoom = Math.round(photo.crop.zoom * 100);
    $('photo-zoom').value = zoom;
    $('photo-zoom-value').textContent = `${zoom}%`;
    const { zoom: scale, x, y } = photo.crop;
    $('reset-crop').disabled = busy || (scale === 1 && x === 0 && y === 0);
  }
  $('retake-photo').disabled = busy || requesting;
  $('replace-photo').disabled = busy;
}

$('photo-zoom').addEventListener('input', event => {
  const photo = photos[selectedFrame];
  if (!photo) return;
  checkpoint('photo-zoom');
  photo.crop.zoom = Number(event.target.value) / 100;
  drawCrop(photo);
  queueRender();
});
$('reset-crop').addEventListener('click', () => {
  const photo = photos[selectedFrame];
  if (!photo) return;
  checkpoint();
  photo.crop = { zoom: 1, x: 0, y: 0 };
  drawCrop(photo);
  render();
  $('photo-zoom').focus();
});
$('retake-photo').addEventListener('click', async () => {
  const index = selectedFrame;
  if (index === null || capturing || requesting) return;
  $('viewfinder').scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (!stream) await startCamera();
  if (stream && !requesting && !capturing && photos[index]) void capture(index);
});
$('replace-photo').addEventListener('click', () => {
  if (selectedFrame === null) return;
  uploadTarget = selectedFrame;
  $('photo-files').multiple = false;
  $('photo-files').click();
});

$('caption').addEventListener('input', event => {
  checkpoint('caption');
  caption = event.target.value;
  render();
});
$('show-date').addEventListener('change', event => {
  checkpoint();
  showDate = event.target.checked;
  renderStrip(strip);
});
$('open-help').addEventListener('click', () => $('help-dialog').showModal());

function render() {
  const visiblePhotos = draftPhotos ?? photos;
  const busy = loading || capturing;
  if (selectedFrame !== null && !photos[selectedFrame]) selectedFrame = null;
  updateView();
  $('camera-state').dataset.state = requesting ? 'busy' : stream ? 'live' : 'off';
  $('camera-state-text').textContent = requesting ? 'Connecting' : stream ? 'Camera on' : 'Camera off';
  $('shutter-label').textContent = capturing ? 'Cancel capture' : requesting ? 'Cancel' : stream ? 'Take 3 photos' : 'Start camera';
  $('stop-camera').hidden = !stream || capturing;
  $('shutter').disabled = loading;
  $('demo').disabled = busy;
  $('upload').disabled = busy;
  for (const button of $('vibe-options').children) button.disabled = capturing;
  $('upload-label').textContent = photoSource === 'upload' && photos.length === shotCount ? 'Replace photos' : 'Add photos';
  $('shot-total').textContent = `${visiblePhotos.length} / ${shotCount} photos`;
  for (const id of ['save-strip', 'share-strip', 'print-strip']) $(id).disabled = !photos.length || capturing;
  $('undo').disabled = busy || !history.length;
  $('start-over').disabled = busy || isBlank();
  syncFrames();
  renderStrip(strip);
}

// ---- Camera --------------------------------------------------------------------------

function releaseCamera() {
  cameraEpoch += 1;
  requesting = false;
  capturing = false;
  draftPhotos = null;
  const previous = stream;
  stream = null;
  if (liveAnimation !== null) {
    cancelAnimationFrame(liveAnimation);
    liveAnimation = null;
  }
  for (const track of previous?.getTracks() ?? []) track.stop();
  video.srcObject = null;
  $('pose').hidden = true;
}

async function startCamera() {
  announce('camera-message', '');
  if (!navigator.mediaDevices?.getUserMedia) {
    announce('camera-message', 'Camera access needs HTTPS or localhost. You can still add photos or try the demo.');
    return;
  }
  const epoch = ++cameraEpoch;
  requesting = true;
  render();
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1280 } },
    });
    if (epoch !== cameraEpoch) {
      for (const track of media.getTracks()) track.stop();
      return;
    }
    stream = media;
    for (const track of media.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (stream === media) {
          releaseCamera();
          announce('camera-message', 'The camera disconnected. Start it again when it’s ready.');
          render();
        }
      }, { once: true });
    }
    video.srcObject = media;
    render();
    await video.play();
    if (epoch !== cameraEpoch) return;
    requesting = false;
    render();
  } catch (error) {
    if (epoch !== cameraEpoch) return;
    releaseCamera();
    const message = error.name === 'NotAllowedError'
      ? 'Allow camera access in your browser, or add photos from your device.'
      : 'Couldn’t open the camera. Try adding photos or using the demo.';
    announce('camera-message', message);
    render();
  }
}

function playAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

function commitPhotos(newPhotos, source) {
  checkpoint();
  photos = newPhotos;
  photoSource = source;
  takenAt = new Date();
  stripId = null;
  selectedFrame = null;
  selectSticker(null);
  announce('camera-message', '');
  announce('strip-note', '');
  render();
  playAnimation($('print-tray'), 'is-printing');
  announce('strip-message', `${photos.length} of 3 photos ready to decorate.`);
}

function replacePhoto(index, photo) {
  checkpoint();
  photos = photos.map((existing, slot) => slot === index ? photo : existing);
  selectFrame(index);
  render();
  announce('strip-message', `Photo ${index + 1} replaced.`);
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Takes all three photos, or just the one at retakeIndex.
async function capture(retakeIndex = null) {
  const epoch = cameraEpoch;
  const single = retakeIndex !== null;
  const poses = nextPoses().slice(0, single ? 1 : shotCount);
  const shots = [];
  capturing = true;
  draftPhotos = single ? null : shots;
  $('pose').hidden = false;
  render();
  for (const prompt of poses) {
    $('pose-prompt').textContent = prompt;
    announce('strip-message', prompt);
    for (let count = 3; count > 0; count -= 1) {
      $('pose-count').textContent = count;
      await delay(1000);
      if (epoch !== cameraEpoch) return;
    }
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) {
      releaseCamera();
      announce('camera-message', 'The camera paused during capture. Start it again to retry.');
      render();
      return;
    }
    shots.push(makePhoto(toSource(video, video.videoWidth, video.videoHeight, { mirrored: true })));
    playAnimation($('flash'), 'is-flashing');
    render();
  }
  releaseCamera();
  if (single) {
    replacePhoto(retakeIndex, shots[0]);
  } else {
    commitPhotos(shots, 'camera');
  }
}

$('shutter').addEventListener('click', () => {
  if (requesting || capturing) {
    releaseCamera();
    announce('camera-message', 'Capture canceled.');
    render();
  } else if (stream) {
    void capture();
  } else {
    void startCamera();
  }
});
$('stop-camera').addEventListener('click', () => {
  releaseCamera();
  render();
  $('shutter').focus();
});
window.addEventListener('pagehide', releaseCamera);
window.addEventListener('pageshow', render);

// ---- Demo and uploads ----------------------------------------------------------------

function loadImage(url) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

async function photoFromBlob(blob, crop = null) {
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadImage(url);
    return makePhoto(toSource(image, image.naturalWidth, image.naturalHeight), crop);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function renderFilterThumbs() {
  const sample = await loadImage('assets/demo-poses.webp');
  const source = newCanvas(132, 76);
  drawPhoto(source.getContext('2d', { willReadFrequently: true }), sample, sample.naturalWidth,
    Math.floor(sample.naturalHeight / shotCount));
  filterThumbs.forEach((thumb, index) => {
    paintPhoto(thumb.getContext('2d'), source, 0, 0, filters[index]);
  });
}

$('demo').addEventListener('click', async () => {
  releaseCamera();
  loading = true;
  announce('camera-message', '');
  render();
  try {
    const sample = await loadImage('assets/demo-poses.webp');
    const height = Math.floor(sample.naturalHeight / shotCount);
    const demoPhotos = Array.from({ length: shotCount }, (_, index) =>
      makePhoto(toSource(sample, sample.naturalWidth, height, { offsetY: index * height })));
    commitPhotos(demoPhotos, 'demo');
  } catch {
    announce('camera-message', 'The demo photos couldn’t load. Try again or add your own.');
  } finally {
    loading = false;
    render();
  }
});

$('upload').addEventListener('click', () => {
  uploadTarget = null;
  $('photo-files').multiple = true;
  $('photo-files').click();
});
$('photo-files').addEventListener('change', async event => {
  const files = Array.from(event.target.files);
  const target = uploadTarget;
  event.target.value = '';
  uploadTarget = null;
  if (!files.length || loading || capturing) return;
  releaseCamera();
  loading = true;
  announce('camera-message', '');
  render();

  const replacing = target !== null && Boolean(photos[target]);
  const existing = !replacing && photoSource === 'upload' && photos.length < shotCount ? photos : [];
  const selected = files.slice(0, replacing ? 1 : shotCount - existing.length);
  const decoded = await Promise.allSettled(selected.map(file => photoFromBlob(file)));
  const imported = decoded.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  loading = false;
  if (imported.length && replacing) {
    replacePhoto(target, imported[0]);
  } else if (imported.length) {
    commitPhotos([...existing, ...imported], 'upload');
  }
  if (imported.length < selected.length) {
    announce('camera-message', 'Some photos couldn’t open. Try a JPG, PNG, or WebP image.');
  } else if (selected.length < files.length) {
    announce('camera-message', 'Each strip has room for three photos.');
  }
  render();
});

// ---- Autosave and the strip gallery (this browser only) ---------------------------------

const canvasBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));

async function serialize() {
  const current = photos;
  const saved = await Promise.all(current.map(async photo => {
    photo.blob ??= await canvasBlob(photo.source, 'image/jpeg', 0.92);
    return { blob: photo.blob, crop: { ...photo.crop } };
  }));
  return {
    photos: saved.filter(entry => entry.blob),
    stickers: stickers.map(({ type, label, x, y, size, angle }) => ({ type, label, x, y, size, angle })),
    strengths: filters.map(option => option.strength),
    paper: paper.name, filter: filter.label, caption, showDate, takenAt, photoSource, stripId,
  };
}

// Rebuilds the editor from a saved session or gallery record.
async function loadState(data) {
  const loaded = await Promise.allSettled((data.photos ?? []).map(async entry => {
    const photo = await photoFromBlob(entry.blob, entry.crop);
    photo.blob = entry.blob;
    return photo;
  }));
  restore({
    photos: loaded.flatMap(result => result.status === 'fulfilled' ? [{ photo: result.value, crop: result.value.crop }] : []),
    stickers: data.stickers ?? [],
    strengths: data.strengths ?? defaultStrengths,
    paper: papers.find(option => option.name === data.paper) ?? papers[0],
    filter: filters.find(option => option.label === data.filter) ?? filters[0],
    caption: data.caption ?? '',
    showDate: data.showDate ?? true,
    takenAt: data.takenAt ?? null,
    photoSource: data.photoSource ?? null,
    stripId: data.stripId ?? null,
  });
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await saveSession(await serialize());
    } catch {
      // Private windows and full disks can refuse storage. The booth still works without it.
    }
  }, 700);
}

async function restoreSession() {
  try {
    const data = await loadSession();
    if (!data || !isBlank() || capturing || loading) return;
    await loadState(data);
    if (photos.length) announce('strip-note', 'Picked up where you left off.');
  } catch {
    // Start with an empty strip.
  }
}

async function exportStrip() {
  await document.fonts.ready;
  const output = newCanvas(sheet.width * photoScale, sheet.height * photoScale);
  renderStrip(output, true);
  return output;
}

async function exportBlob() {
  const blob = await canvasBlob(await exportStrip(), 'image/png');
  if (!blob) announce('strip-note', 'The strip couldn’t be saved. Please try again.');
  return blob;
}

function downloadBlob(blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'cherry-booth-strip.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Keeps a copy in My strips. Saving the same strip again updates its copy.
async function remember(blob, done) {
  try {
    const record = { savedAt: Date.now(), image: blob, state: await serialize() };
    if (stripId !== null) record.id = stripId;
    stripId = await saveStrip(record);
    scheduleSave();
    announce('strip-note', `${done} A copy is in My strips.`);
  } catch {
    announce('strip-note', done);
  }
}

$('save-strip').addEventListener('click', async () => {
  const blob = await exportBlob();
  if (!blob) return;
  downloadBlob(blob);
  await remember(blob, 'Saved.');
});

const shareProbe = new File([''], 'strip.png', { type: 'image/png' });
$('share-strip').hidden = !navigator.canShare?.({ files: [shareProbe] });
$('share-strip').addEventListener('click', async () => {
  const blob = await exportBlob();
  if (!blob) return;
  try {
    await navigator.share({ files: [new File([blob], 'cherry-booth-strip.png', { type: 'image/png' })], title: 'Cherry Booth' });
    await remember(blob, 'Shared.');
  } catch (error) {
    if (error.name !== 'AbortError') announce('strip-note', 'Sharing didn’t open here. Save the strip instead.');
  }
});

$('print-strip').addEventListener('click', async () => {
  const output = await exportStrip();
  const image = $('print-image');
  image.src = output.toDataURL('image/png');
  await image.decode();
  window.print();
});

let galleryUrls = [];
function clearGalleryUrls() {
  for (const url of galleryUrls) URL.revokeObjectURL(url);
  galleryUrls = [];
}

function galleryButton(label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'choice-chip';
  button.textContent = label;
  button.addEventListener('click', () => action(button));
  return button;
}

async function fillGallery() {
  let records = [];
  try {
    records = await listStrips();
  } catch {
    // Shown as an empty gallery.
  }
  records.sort((a, b) => b.savedAt - a.savedAt);
  clearGalleryUrls();
  $('gallery-empty').hidden = records.length > 0;
  $('gallery-grid').replaceChildren(...records.map(record => {
    const item = document.createElement('li');
    const image = new Image();
    const saved = dateFormat.format(record.savedAt);
    const url = URL.createObjectURL(record.image);
    galleryUrls.push(url);
    image.src = url;
    image.alt = `Photo strip saved ${saved}`;
    const date = document.createElement('span');
    date.className = 'gallery-date';
    date.textContent = saved;
    const actions = document.createElement('div');
    actions.className = 'gallery-actions';
    actions.append(
      galleryButton('Edit', async () => {
        releaseCamera();
        checkpoint();
        try {
          await loadState({ ...record.state, stripId: record.id });
          scheduleSave();
          announce('strip-note', 'Opened from My strips.');
        } catch {
          announce('strip-note', 'That strip couldn’t be opened.');
        }
        $('gallery-dialog').close();
      }),
      galleryButton('Download', () => downloadBlob(record.image)),
      galleryButton('Delete', async button => {
        if (button.dataset.armed !== 'true') {
          button.dataset.armed = 'true';
          button.textContent = 'Delete for good?';
          setTimeout(() => {
            button.dataset.armed = 'false';
            button.textContent = 'Delete';
          }, 4000);
          return;
        }
        try {
          await deleteStrip(record.id);
          if (stripId === record.id) {
            stripId = null;
            scheduleSave();
          }
        } catch {
          // The list below shows whatever is still stored.
        }
        await fillGallery();
      }),
    );
    item.append(image, date, actions);
    return item;
  }));
}

$('open-gallery').addEventListener('click', async () => {
  await fillGallery();
  $('gallery-dialog').showModal();
});
$('gallery-dialog').addEventListener('close', () => {
  $('gallery-grid').replaceChildren();
  clearGalleryUrls();
});

render();
syncFilterControl();
void renderFilterThumbs().catch(() => {
  // The labels and effects still work when the sample image is unavailable.
});
void document.fonts.ready.then(() => renderStrip(strip));
void restoreSession();
