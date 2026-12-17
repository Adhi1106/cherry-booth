import { initAnalytics, track } from './analytics.js';
import { initAppearance } from './appearance.js';
import { initCameraControls, releaseCamera, startCamera, syncCamera } from './camera.js';
import { newCanvas } from './canvas.js';
import { capture, getVibe, setVibe } from './capture.js';
import { $, announce, setPressed } from './dom.js';
import { effectNames, filters, makeLook, paintPhoto, renderer } from './filters.js';
import { initGallery } from './gallery.js';
import { demoUrl, initImports } from './imports.js';
import { layouts } from './layout.js';
import { papers, poseIdeas } from './options.js';
import { initPersistence, restoreSession, syncExportButtons } from './persistence.js';
import { drawPhoto, loadImage } from './photo.js';
import { prefs, setPref } from './prefs.js';
import { initPhotoEdit, selectFrame, syncFrames } from './photo-edit.js';
import { renderStrip } from './renderer.js';
import { playShutter, primeSound } from './sound.js';
import { spriteCanvas } from './sprites.js';
import { goStep, initSteps, syncSteps } from './steps.js';
import { applyLayout, applyTheme, blankState, checkpoint, history, isBlank, isBusy, restore, session, setStateHooks, state, undo } from './state.js';
import { initDraw, setDrawTool, syncDraw } from './draw.js';
import { initGestures } from './gestures.js';
import { initStickers, kindOf, onItemSelected, selectSticker, showCollection, syncStickers } from './stickers.js';
import { initText, syncText } from './text.js';
import { loadFont } from './themes/fonts.js';
import { findFont, findFrame, fonts, frames, themes } from './themes/index.js';
import { onRender, render } from './view.js';

const strip = $('strip-canvas');

for (const element of document.querySelectorAll('[data-icon]')) {
  element.append(spriteCanvas(element.dataset.icon));
}
initAppearance();

// ---- Pose vibes ----------------------------------------------------------------------

for (const label of [...Object.keys(poseIdeas), 'Mixed vibe']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className = 'choice-chip';
  button.setAttribute('aria-pressed', String(label === getVibe()));
  button.addEventListener('click', () => {
    setVibe(label);
    setPressed($('vibe-options').children, button);
  });
  $('vibe-options').append(button);
}

// ---- Aesthetics ----------------------------------------------------------------------

const thumbLayout = layouts[0];
const themeButtons = themes.map(theme => {
  const button = document.createElement('button');
  const thumb = newCanvas(120, 270);
  thumb.setAttribute('aria-hidden', 'true');
  button.type = 'button';
  button.className = 'theme-option';
  button.dataset.theme = theme.id;
  button.append(thumb, theme.name);
  button.addEventListener('click', () => {
    if (isBusy()) return;
    checkpoint();
    applyTheme(theme);
    track('theme_chosen', { theme: theme.id });
    showCollection(theme.name);
    render();
    announce('strip-message', `${theme.name} look applied. Undo takes it off.`);
  });
  $('theme-options').append(button);
  return button;
});

// Each thumbnail is a real render of the look: its paper, frame, filter and two stickers.
function renderThemeThumbs(samples = []) {
  themes.forEach((theme, index) => {
    const filter = filters.find(option => option.label === theme.filter) ?? filters[0];
    const ids = Object.keys(theme.pack.sprites);
    renderStrip(themeButtons[index].firstChild, {
      layout: thumbLayout, photos: samples, plain: true, caption: '', showDate: false, takenAt: null,
      paper: papers.find(option => option.name === theme.paper) ?? papers[0],
      filter: { ...filter, strength: filter.matrix ? theme.strength : 0 }, effects: theme.effects,
      frame: findFrame(theme.frame), font: findFont(theme.font),
      stickers: [
        { type: `${theme.id}:${ids[0]}`, x: 120, y: 400, size: 170, angle: -10 },
        { type: `${theme.id}:${ids[1]}`, x: 480, y: 790, size: 170, angle: 10 },
      ],
    }, { exporting: true });
  });
}

for (const [select, options, apply] of [
  [$('caption-font'), fonts, option => { state.font = option; }],
  [$('frame-style'), frames, option => { state.frame = option; }],
]) {
  for (const option of options) select.add(new Option(option.name, option.id));
  select.addEventListener('change', () => {
    checkpoint();
    apply(options.find(option => option.id === select.value));
    render();
  });
}

let wantedFont = null;
function syncTheme() {
  themeButtons.forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.theme === state.theme));
    button.disabled = isBusy();
  });
  $('caption-font').value = state.font.id;
  $('frame-style').value = state.frame.id;
  // A theme font is fetched the first time it is needed, then the strip is drawn again.
  if (wantedFont !== state.font) {
    wantedFont = state.font;
    void loadFont(state.font).then(() => {
      if (wantedFont === state.font) render();
    });
  }
}

// ---- Layout --------------------------------------------------------------------------

function layoutThumb(layout) {
  const height = 116;
  const scale = height / layout.sheet.height;
  const canvas = newCanvas(Math.round(layout.sheet.width * scale), height);
  const context = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  context.fillStyle = '#fffaf4';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#68364f';
  context.lineWidth = 2;
  context.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);
  context.fillStyle = '#f77aa9';
  for (const slot of layout.slots) {
    context.fillRect(Math.round(slot.x * scale) + 1, Math.round(slot.y * scale) + 1,
      Math.round(slot.width * scale) - 1, Math.round(slot.height * scale) - 1);
  }
  return canvas;
}

const layoutButtons = layouts.map(layout => {
  const button = document.createElement('button');
  const count = layout.slots.length;
  button.type = 'button';
  button.className = 'layout-option';
  button.dataset.layout = layout.id;
  button.setAttribute('aria-label', `${layout.name}, ${count} ${count === 1 ? 'photo' : 'photos'}`);
  button.append(layoutThumb(layout), layout.name);
  button.addEventListener('click', () => {
    if (state.layout === layout || isBusy()) return;
    checkpoint();
    const dropped = applyLayout(layout);
    track('layout_chosen', { layout: layout.id });
    render();
    announce('strip-note', dropped
      ? `${layout.name} holds ${count} ${count === 1 ? 'photo' : 'photos'}, so ${dropped} came off. Undo brings ${dropped === 1 ? 'it' : 'them'} back.`
      : '');
    announce('strip-message', `Layout: ${layout.name}.`);
  });
  $('layout-options').append(button);
  return button;
});

function syncLayout() {
  const { layout } = state;
  const { sheet } = layout;
  if (strip.width !== sheet.width || strip.height !== sheet.height) {
    strip.width = sheet.width;
    strip.height = sheet.height;
  }
  const paperPreview = $('paper-preview');
  paperPreview.style.setProperty('--sheet-ratio', `${sheet.width} / ${sheet.height}`);
  paperPreview.style.setProperty('--preview-width', `${layout.preview}px`);
  layoutButtons.forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.layout === layout.id));
    button.disabled = isBusy();
  });
}

// ---- Timer and sound -----------------------------------------------------------------

for (const seconds of [3, 5, 10]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'choice-chip';
  button.textContent = `${seconds}s`;
  button.setAttribute('aria-label', `${seconds} second timer`);
  button.setAttribute('aria-pressed', String(seconds === prefs.timer));
  button.addEventListener('click', () => {
    setPref('timer', seconds);
    setPressed($('timer-options').querySelectorAll('button'), button);
  });
  $('timer-options').append(button);
}

function syncSound() {
  $('sound-toggle').setAttribute('aria-pressed', String(!prefs.muted));
  $('sound-icon').replaceChildren(spriteCanvas(prefs.muted ? 'mute' : 'sound'));
}

$('sound-toggle').addEventListener('click', () => {
  setPref('muted', !prefs.muted);
  syncSound();
  // Turning it on plays it once, so the choice can be heard.
  primeSound();
  playShutter();
  announce('strip-message', prefs.muted ? 'Shutter sound off.' : 'Shutter sound on.');
});
syncSound();

// ---- Filters, paper, caption ---------------------------------------------------------

const filterThumbs = filters.map((option, index) => {
  const button = document.createElement('button');
  const thumb = newCanvas(132, 76);
  button.type = 'button';
  button.className = 'filter-option';
  button.setAttribute('aria-pressed', String(index === 0));
  thumb.className = 'filter-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  button.append(thumb, option.label);
  button.addEventListener('click', () => {
    checkpoint();
    state.filter = option;
    render();
  });
  $('filters').append(button);
  return thumb;
});

async function renderFilterThumbs() {
  const sample = await loadImage(demoUrl);
  const height = Math.floor(sample.naturalHeight / 3);
  renderThemeThumbs([0, 1, 2].map(index => {
    const canvas = newCanvas(220, 147);
    canvas.getContext('2d', { willReadFrequently: true })
      .drawImage(sample, 0, index * height, sample.naturalWidth, height, 0, 0, 220, 147);
    return { canvas };
  }));
  const source = newCanvas(132, 76);
  drawPhoto(source.getContext('2d', { willReadFrequently: true }), sample, sample.naturalWidth, height);
  filterThumbs.forEach((thumb, index) => {
    paintPhoto(thumb.getContext('2d'), source, 0, 0, makeLook({ ...filters[index], strength: 100 }));
  });
}

$('filter-strength').addEventListener('input', event => {
  checkpoint('filter-strength');
  state.filter.strength = Number(event.target.value);
  render();
});

for (const name of effectNames) {
  $(`effect-${name}`).addEventListener('input', event => {
    checkpoint(`effect-${name}`);
    state.effects[name] = Number(event.target.value);
    render();
  });
}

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
    state.paper = option;
    render();
  });
  $('paper-colors').append(button);
});

$('caption').addEventListener('input', event => {
  checkpoint('caption');
  state.caption = event.target.value;
  render();
});
$('show-date').addEventListener('change', event => {
  checkpoint();
  state.showDate = event.target.checked;
  render();
});

// Puts the filter, paper, caption and date controls back in step with the state.
function syncChoices() {
  const { filter, paper, caption, showDate } = state;
  setPressed($('filters').children, $('filters').children[filters.indexOf(filter)]);
  setPressed($('paper-colors').children, $('paper-colors').children[papers.indexOf(paper)]);
  if ($('caption').value !== caption) $('caption').value = caption;
  $('show-date').checked = showDate;
  const control = $('filter-strength');
  control.disabled = !filter.matrix;
  control.value = filter.strength;
  control.setAttribute('aria-valuetext', `${filter.strength}%`);
  $('filter-value').textContent = filter.matrix ? `${filter.strength}%` : 'Original';
  for (const name of effectNames) {
    const amount = state.effects[name];
    $(`effect-${name}`).value = amount;
    $(`effect-${name}`).setAttribute('aria-valuetext', amount ? `${amount}%` : 'Off');
    $(`effect-${name}-value`).textContent = amount ? `${amount}%` : 'Off';
  }
}

// ---- Editor tabs ---------------------------------------------------------------------

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
function showTab(active) {
  for (const tab of tabs) {
    const selected = tab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !selected;
  }
  // The pen only holds the strip while its own tab is open.
  if (active !== $('draw-tab') && session.drawTool) setDrawTool(null);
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

// ---- Undo and start over -------------------------------------------------------------

function syncHistory() {
  $('undo').disabled = isBusy() || !history.length;
  $('start-over').disabled = isBusy() || isBlank();
}

function runUndo() {
  if (!undo()) return;
  render();
  announce('strip-message', 'Undid the last change.');
}

$('undo').addEventListener('click', runUndo);
document.addEventListener('keydown', event => {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
  if (event.target.closest?.('input[type="text"], dialog')) return;
  event.preventDefault();
  runUndo();
});

$('start-over').addEventListener('click', () => {
  checkpoint();
  restore({ ...blankState(), layout: state.layout });
  session.stickerCount = 0;
  render();
  announce('strip-note', 'Fresh strip. Undo brings the last one back.');
  goStep(2);
  $('shutter').focus();
});

// ---- Booth buttons -------------------------------------------------------------------

function syncBooth() {
  const { requesting, capturing, stream, loading, draftPhotos } = session;
  const total = state.layout.slots.length;
  const busy = isBusy();
  $('shutter-label').textContent = capturing ? 'Cancel capture' : requesting ? 'Cancel'
    : stream ? `Take ${total} ${total === 1 ? 'photo' : 'photos'}` : 'Start camera';
  $('shutter').disabled = loading;
  $('demo').disabled = busy;
  $('upload').disabled = busy;
  for (const button of $('vibe-options').children) button.disabled = capturing;
  for (const button of $('timer-options').querySelectorAll('button')) button.disabled = capturing;
  $('upload-label').textContent = state.photoSource === 'upload' && state.photos.length === total
    ? 'Replace photos' : 'Add photos';
  $('shot-total').textContent = `${(draftPhotos ?? state.photos).length} / ${total} photos`;
}

$('shutter').addEventListener('click', () => {
  if (session.requesting || session.capturing) {
    releaseCamera();
    announce('camera-message', 'Capture canceled.');
    render();
  } else if (session.stream) {
    primeSound();
    void capture();
  } else {
    primeSound();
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

$('paper-preview').addEventListener('pointerdown', event => {
  if (event.target === strip || event.target.closest('.strip-frame')) {
    if (session.selectedSticker !== null) selectSticker(null);
  }
  if (event.target === strip && session.selectedFrame !== null) selectFrame(null);
});
$('open-help').addEventListener('click', () => $('help-dialog').showModal());

// ---- Start ---------------------------------------------------------------------------

initSteps();
initCameraControls();
initStickers();
initText();
initDraw();
initGestures();
onItemSelected(item => showTab($(kindOf(item) === 'text' ? 'text-tab' : 'stickers-tab')));
initPhotoEdit({ showPhotos: () => showTab($('photos-tab')) });
initImports();
initPersistence();
initGallery();
setStateHooks({ changed: syncHistory });

onRender(() => {
  if (session.selectedFrame !== null && !state.photos[session.selectedFrame]) session.selectedFrame = null;
});
onRender(syncSteps);
onRender(syncLayout);
onRender(syncTheme);
onRender(syncChoices);
onRender(syncCamera);
onRender(syncBooth);
onRender(syncExportButtons);
onRender(syncHistory);
onRender(syncFrames);
onRender(syncStickers);
onRender(syncText);
onRender(syncDraw);
onRender(() => renderStrip(strip, { ...state, photos: session.draftPhotos ?? state.photos }));
// Says which path graded the photos, for support and tests.
onRender(() => { document.documentElement.dataset.renderer = renderer; });

renderThemeThumbs();
render();
void renderFilterThumbs().catch(() => {
  // The labels and effects still work when the sample image is unavailable.
});
void document.fonts.ready.then(render);
void restoreSession();
initAnalytics();

// Offline support. Only the built site ships a service worker.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // The booth works without it, just not offline.
    });
  });
}
