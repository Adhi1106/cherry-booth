import { canvasBlob, newCanvas } from './canvas.js';
import { decodeState, encodeState } from './codec.js';
import { $, announce } from './dom.js';
import { photoScale } from './layout.js';
import { photoFromBlob } from './photo.js';
import { renderStrip } from './renderer.js';
import { loadFont } from './themes/fonts.js';
import { findFont } from './themes/index.js';
import { isBlank, isBusy, restore, session, setStateHooks, state } from './state.js';
import { loadSession, saveSession, saveStrip } from './store.js';
import { render } from './view.js';

// Autosave, export, share and print. Everything stays on this device.

export async function serialize() {
  const saved = await Promise.all(state.photos.map(async photo => {
    photo.blob ??= await canvasBlob(photo.source, 'image/jpeg', 0.92);
    return { blob: photo.blob, crop: { ...photo.crop } };
  }));
  return encodeState(state, saved.filter(entry => entry.blob));
}

// Rebuilds the editor from a saved session or gallery record of any age.
export async function loadState(data) {
  const decoded = decodeState(data);
  const { slots } = decoded.layout;
  const loaded = await Promise.allSettled(decoded.photos.slice(0, slots.length).map(async (entry, index) => {
    const photo = await photoFromBlob(entry.blob, slots[index], entry.crop);
    photo.blob = entry.blob;
    return photo;
  }));
  restore({
    ...decoded,
    photos: loaded.flatMap(result =>
      (result.status === 'fulfilled' ? [{ photo: result.value, crop: result.value.crop }] : [])),
  });
  render();
}

let saveTimer = null;
export function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await saveSession(await serialize());
    } catch {
      // Private windows and full disks can refuse storage. The booth still works without it.
    }
  }, 700);
}

export async function restoreSession() {
  try {
    const data = await loadSession();
    if (!data || !isBlank() || isBusy()) return;
    await loadState(data);
    if (state.photos.length) announce('strip-note', 'Picked up where you left off.');
  } catch {
    // Start with an empty strip.
  }
}

export async function exportStrip() {
  const textFonts = state.stickers.filter(item => item.kind === 'text').map(item => findFont(item.font));
  await Promise.all([state.font, ...textFonts].map(loadFont));
  await document.fonts.ready;
  const { sheet } = state.layout;
  const output = newCanvas(sheet.width * photoScale, sheet.height * photoScale);
  renderStrip(output, state, { exporting: true });
  return output;
}

async function exportBlob() {
  const blob = await canvasBlob(await exportStrip(), 'image/png');
  if (!blob) announce('strip-note', 'The strip couldn’t be saved. Please try again.');
  return blob;
}

export function downloadBlob(blob, name = 'cherry-booth-strip.png') {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Keeps a copy in My strips. Saving the same strip again updates its copy.
async function remember(blob, done) {
  try {
    const record = { savedAt: Date.now(), image: blob, state: await serialize() };
    if (state.stripId !== null) record.id = state.stripId;
    state.stripId = await saveStrip(record);
    scheduleSave();
    announce('strip-note', `${done} A copy is in My strips.`);
  } catch {
    announce('strip-note', done);
  }
}

function canShareFiles() {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([''], 'strip.png', { type: 'image/png' })] }));
  } catch {
    return false;
  }
}

export function syncExportButtons() {
  for (const id of ['save-strip', 'share-strip', 'print-strip']) {
    $(id).disabled = !state.photos.length || session.capturing;
  }
}

export function initPersistence() {
  setStateHooks({ save: scheduleSave });

  $('save-strip').addEventListener('click', async () => {
    const blob = await exportBlob();
    if (!blob) return;
    downloadBlob(blob);
    await remember(blob, 'Saved.');
  });

  $('share-strip').hidden = !canShareFiles();
  $('share-strip').addEventListener('click', async () => {
    const blob = await exportBlob();
    if (!blob) return;
    const file = new File([blob], 'cherry-booth-strip.png', { type: 'image/png' });
    try {
      await navigator.share({ files: [file], title: 'Cherry Booth' });
      await remember(blob, 'Shared.');
    } catch (error) {
      if (error.name !== 'AbortError') announce('strip-note', 'Sharing didn’t open here. Save the strip instead.');
    }
  });

  $('print-strip').addEventListener('click', async () => {
    const output = await exportStrip();
    const image = $('print-image');
    const { print } = state.layout;
    image.style.setProperty('--print-width', `${print.width}in`);
    image.style.setProperty('--print-height', `${print.height}in`);
    image.src = output.toDataURL('image/png');
    await image.decode();
    window.print();
  });
}
