import { startCamera } from './camera.js';
import { capture } from './capture.js';
import { $ } from './dom.js';
import { pickReplacement } from './imports.js';
import { panCrop } from './layout.js';
import { drawCrop } from './photo.js';
import { primeSound } from './sound.js';
import { checkpoint, isBusy, session, state } from './state.js';
import { queueRender, render } from './view.js';

// Single photos: select, crop, retake, replace.
const strip = $('strip-canvas');
let frameButtons = [];
let pickerButtons = [];
let showPhotosTab = () => {};

export function selectFrame(index) {
  session.selectedFrame = index;
  if (index !== null) session.selectedSticker = null;
  render();
}

// Moves the picture inside its frame by a distance given in sheet units.
function panPhoto(photo, from, dx, dy) {
  Object.assign(photo.crop, panCrop(photo.source, photo.crop, photo.frame, from, dx, dy));
  drawCrop(photo);
  queueRender();
}

function buildFrame(index) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'strip-frame';
  button.hidden = true;
  button.setAttribute('aria-label', `Photo ${index + 1}. Select to adjust, then use arrow keys to move it.`);

  let drag = null;
  button.addEventListener('pointerdown', event => {
    const photo = state.photos[index];
    if (event.button !== 0 || !photo) return;
    const wasSelected = session.selectedFrame === index;
    selectFrame(index);
    // The first touch only selects, so a swipe over the strip can still scroll the page.
    if (event.pointerType === 'touch' && !wasSelected) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, from: { ...photo.crop },
      ratio: state.layout.sheet.width / strip.getBoundingClientRect().width, moved: false };
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove', event => {
    const photo = state.photos[index];
    if (drag?.id !== event.pointerId || !photo || session.gesturing) return;
    if (!drag.moved) checkpoint();
    drag.moved = true;
    panPhoto(photo, drag.from, (event.clientX - drag.x) * drag.ratio, (event.clientY - drag.y) * drag.ratio);
  });
  button.addEventListener('lostpointercapture', () => { drag = null; });
  button.addEventListener('click', () => {
    selectFrame(index);
    showPhotosTab();
  });
  button.addEventListener('keydown', event => {
    const photo = state.photos[index];
    const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (!vectors[event.key] || !photo) return;
    event.preventDefault();
    const [dx, dy] = vectors[event.key];
    const step = event.shiftKey ? 6 : 24;
    checkpoint('photo-nudge');
    if (session.selectedFrame !== index) selectFrame(index);
    panPhoto(photo, { ...photo.crop }, dx * step, dy * step);
  });
  return button;
}

function buildPicker(index) {
  const pick = document.createElement('button');
  pick.type = 'button';
  pick.className = 'choice-chip';
  pick.textContent = `Photo ${index + 1}`;
  pick.addEventListener('click', () => selectFrame(session.selectedFrame === index ? null : index));
  return pick;
}

// One frame button and one picker chip per slot of the current layout.
function buildSlots() {
  const { slots } = state.layout;
  if (frameButtons.length === slots.length) return;
  frameButtons = slots.map((_, index) => buildFrame(index));
  pickerButtons = slots.map((_, index) => buildPicker(index));
  $('strip-frames').replaceChildren(...frameButtons);
  $('photo-picker').replaceChildren(...pickerButtons);
}

export function syncFrames() {
  buildSlots();
  const { sheet, slots } = state.layout;
  const busy = isBusy();
  const { photos } = state;
  const photo = session.selectedFrame === null ? null : photos[session.selectedFrame];
  frameButtons.forEach((button, index) => {
    const slot = slots[index];
    button.style.left = `${slot.x / sheet.width * 100}%`;
    button.style.top = `${slot.y / sheet.height * 100}%`;
    button.style.width = `${slot.width / sheet.width * 100}%`;
    button.style.height = `${slot.height / sheet.height * 100}%`;
    button.hidden = !photos[index] || session.capturing;
    button.setAttribute('aria-pressed', String(index === session.selectedFrame));
  });
  pickerButtons.forEach((button, index) => {
    button.disabled = !photos[index] || busy;
    button.setAttribute('aria-pressed', String(index === session.selectedFrame));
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
  $('retake-photo').disabled = busy || session.requesting;
  $('replace-photo').disabled = busy;
}

export function initPhotoEdit({ showPhotos }) {
  showPhotosTab = showPhotos;
  $('photo-zoom').addEventListener('input', event => {
    const photo = state.photos[session.selectedFrame];
    if (!photo) return;
    checkpoint('photo-zoom');
    photo.crop.zoom = Number(event.target.value) / 100;
    drawCrop(photo);
    queueRender();
  });
  $('reset-crop').addEventListener('click', () => {
    const photo = state.photos[session.selectedFrame];
    if (!photo) return;
    checkpoint();
    photo.crop = { zoom: 1, x: 0, y: 0 };
    drawCrop(photo);
    render();
    $('photo-zoom').focus();
  });
  $('retake-photo').addEventListener('click', async () => {
    const index = session.selectedFrame;
    if (index === null || session.capturing || session.requesting) return;
    $('viewfinder').scrollIntoView({ block: 'center', behavior: 'smooth' });
    // The shutter doubles as Cancel during a retake, so that is where focus belongs.
    $('shutter').focus({ preventScroll: true });
    primeSound();
    if (!session.stream) await startCamera();
    if (session.stream && !session.requesting && !session.capturing && state.photos[index]) void capture(index);
  });
  $('replace-photo').addEventListener('click', () => {
    if (session.selectedFrame !== null) pickReplacement(session.selectedFrame);
  });
}
