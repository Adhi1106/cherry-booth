import { releaseCamera } from './camera.js';
import { $, announce } from './dom.js';
import { downloadBlob, loadState, scheduleSave } from './persistence.js';
import { formatDate } from './renderer.js';
import { checkpoint, state } from './state.js';
import { deleteStrip, listStrips } from './store.js';

// My strips: saved copies kept in this browser.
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
    const saved = formatDate(record.savedAt);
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
          if (state.stripId === record.id) {
            state.stripId = null;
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

export function initGallery() {
  $('open-gallery').addEventListener('click', async () => {
    await fillGallery();
    $('gallery-dialog').showModal();
  });
  $('gallery-dialog').addEventListener('close', () => {
    $('gallery-grid').replaceChildren();
    clearGalleryUrls();
  });
}
