import { releaseCamera } from './camera.js';
import { commitPhotos, replacePhoto } from './capture.js';
import { $, announce } from './dom.js';
import { loadImage, makePhoto, photoFromBlob, toSource } from './photo.js';
import { isBusy, session, state } from './state.js';
import { render } from './view.js';

export const demoUrl = `${import.meta.env.BASE_URL}images/demo-poses.webp`;
let uploadTarget = null;

async function loadDemo() {
  releaseCamera();
  session.loading = true;
  announce('camera-message', '');
  render();
  try {
    const sample = await loadImage(demoUrl);
    const { slots } = state.layout;
    const height = Math.floor(sample.naturalHeight / 3);
    const demoPhotos = slots.map((slot, index) =>
      makePhoto(toSource(sample, sample.naturalWidth, height, { offsetY: (index % 3) * height }), slot));
    commitPhotos(demoPhotos, 'demo');
  } catch {
    announce('camera-message', 'The demo photos couldn’t load. Try again or add your own.');
  } finally {
    session.loading = false;
    render();
  }
}

// Opens the file picker to replace the photo in one frame.
export function pickReplacement(index) {
  uploadTarget = index;
  $('photo-files').multiple = false;
  $('photo-files').click();
}

async function importFiles(files, target) {
  if (!files.length || isBusy()) return;
  releaseCamera();
  session.loading = true;
  announce('camera-message', '');
  render();

  const { slots } = state.layout;
  const replacing = target !== null && Boolean(state.photos[target]);
  const existing = !replacing && state.photoSource === 'upload' && state.photos.length < slots.length ? state.photos : [];
  const selected = files.slice(0, replacing ? 1 : slots.length - existing.length);
  const decoded = await Promise.allSettled(selected.map((file, index) =>
    photoFromBlob(file, slots[replacing ? target : existing.length + index])));
  const imported = decoded.flatMap(result => (result.status === 'fulfilled' ? [result.value] : []));
  session.loading = false;
  // The strip may have changed while the files were decoding (undo is blocked, but be safe).
  if (imported.length && replacing && state.photos[target]) {
    replacePhoto(target, imported[0]);
  } else if (imported.length && !replacing) {
    commitPhotos([...existing, ...imported], 'upload');
  }
  if (imported.length < selected.length) {
    announce('camera-message', replacing
      ? 'That photo couldn’t open. Try a JPG, PNG, or WebP image.'
      : 'Some photos couldn’t open. Try a JPG, PNG, or WebP image.');
  } else if (selected.length < files.length) {
    announce('camera-message', `Each strip has room for ${slots.length} photos.`);
  }
  render();
}

export function initImports() {
  $('demo').addEventListener('click', loadDemo);
  $('upload').addEventListener('click', () => {
    uploadTarget = null;
    $('photo-files').multiple = true;
    $('photo-files').click();
  });
  $('photo-files').addEventListener('change', event => {
    const files = Array.from(event.target.files);
    const target = uploadTarget;
    event.target.value = '';
    uploadTarget = null;
    void importFiles(files, target);
  });
  // Closing the picker without choosing must not leave the next upload aimed at one frame.
  $('photo-files').addEventListener('cancel', () => { uploadTarget = null; });
}
