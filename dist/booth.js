import { drawSprite, spriteCanvas } from './sprites.js';

const $ = id => document.getElementById(id);
const strip = $('strip-canvas');
const preview = $('last-photo');
const video = $('camera-video');
const frame = { width: 548, height: 366, margin: 26, gap: 24 };
const poses = ['Blow a kiss!', 'Look scandalized!', 'Make it a magazine cover!'];
const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

const filters = [
  { label: 'Color', css: 'none' },
  { label: 'B&W', css: 'grayscale(1) contrast(1.12)' },
  { label: 'Blush', css: 'sepia(.20) saturate(1.18) hue-rotate(337deg) brightness(1.10)' },
  { label: 'Sepia', css: 'sepia(.85) contrast(.88) brightness(1.08)' },
  { label: 'Lavender', css: 'hue-rotate(310deg) saturate(.78) brightness(1.08)' },
  { label: 'Pop', css: 'saturate(1.55) contrast(1.16)' },
];

const papers = [
  { name: 'Vanilla', color: '#fffaf4', matte: '#f4e8e6' },
  { name: 'Strawberry', color: '#ffd6e9', matte: '#f4bfd8' },
  { name: 'Lavender', color: '#e8ddff', matte: '#dacef1' },
  { name: 'Buttercream', color: '#ffe9b1', matte: '#f4da9d' },
  { name: 'Mint', color: '#def3df', matte: '#c6e6c9' },
  { name: 'Cherry', color: '#9f2552', matte: '#c35278', ink: '#fff5f8' },
];

const stickerTypes = [
  ['cherries', 'Cherries'], ['heart', 'Heart'], ['bow', 'Bow'],
  ['sparkles', 'Sparkles'], ['flower', 'Flower'], ['star', 'Star'], ['bunny', 'Bunny'],
];

let photos = [];
let draftPhotos = null;
let photoSource = null;
let takenAt = null;
let filter = filters[0];
let paper = papers[0];
let stickers = [];
let selectedSticker = null;
let stickerCount = 0;
let stream = null;
let cameraEpoch = 0;
let requesting = false;
let loading = false;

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

filters.forEach((option, index) => {
  const button = document.createElement('button');
  const thumb = document.createElement('span');
  button.type = 'button';
  button.className = 'filter-option';
  button.setAttribute('aria-pressed', String(index === 0));
  thumb.className = 'filter-thumb';
  thumb.style.filter = option.css;
  button.append(thumb, option.label);
  button.addEventListener('click', () => {
    filter = option;
    setPressed($('filters').children, button);
    render();
  });
  $('filters').append(button);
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
    paper = option;
    setPressed($('paper-colors').children, button);
    renderStrip(strip);
  });
  $('paper-colors').append(button);
});

function newCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function makePhoto(source, sourceWidth, sourceHeight, offsetY = 0, mirrored = false) {
  const photo = newCanvas(frame.width, frame.height);
  const context = photo.getContext('2d');
  const scale = Math.max(photo.width / sourceWidth, photo.height / sourceHeight);
  const cropWidth = photo.width / scale;
  const cropHeight = photo.height / scale;
  if (mirrored) {
    context.translate(photo.width, 0);
    context.scale(-1, 1);
  }
  context.drawImage(source, (sourceWidth - cropWidth) / 2, offsetY + (sourceHeight - cropHeight) / 2,
    cropWidth, cropHeight, 0, 0, photo.width, photo.height);
  return photo;
}

function paintPhoto(context, photo, x, y) {
  context.save();
  if ('filter' in context) {
    context.filter = filter.css;
    context.drawImage(photo, x, y);
  } else {
    // Older browsers need pixel processing for canvas filters.
    context.drawImage(fallbackPhoto(photo), x, y);
  }
  context.restore();
}

const fallbackCache = new WeakMap();

function fallbackPhoto(photo) {
  if (filter === filters[0]) return photo;
  const variants = fallbackCache.get(photo) ?? new Map();
  if (variants.has(filter)) return variants.get(filter);
  const result = newCanvas(photo.width, photo.height);
  const ctx = result.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(photo, 0, 0);
  const pixels = ctx.getImageData(0, 0, photo.width, photo.height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const red = data[i];
    const green = data[i + 1];
    const blue = data[i + 2];
    const gray = red * 0.2126 + green * 0.7152 + blue * 0.0722;
    switch (filter.label) {
      case 'B&W':
        data[i] = data[i + 1] = data[i + 2] = (gray - 128) * 1.12 + 128;
        break;
      case 'Blush':
        data[i] = red * 1.09 + 10;
        data[i + 1] = green * 1.07;
        data[i + 2] = blue * 1.1 + 7;
        break;
      case 'Sepia':
        data[i] = red * .41 + green * .64 + blue * .16;
        data[i + 1] = red * .30 + green * .64 + blue * .14;
        data[i + 2] = red * .23 + green * .45 + blue * .24;
        break;
      case 'Lavender':
        data[i] = red * .84 + blue * .23;
        data[i + 1] = green * 1.06;
        data[i + 2] = blue * .81 + red * .30;
        break;
      case 'Pop':
        data[i] = (red - gray) * 1.55 + (gray - 128) * 1.16 + 128;
        data[i + 1] = (green - gray) * 1.55 + (gray - 128) * 1.16 + 128;
        data[i + 2] = (blue - gray) * 1.55 + (gray - 128) * 1.16 + 128;
        break;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  variants.set(filter, result);
  fallbackCache.set(photo, variants);
  return result;
}

function renderStrip(canvas, exporting = false) {
  const context = canvas.getContext('2d');
  const stripPhotos = exporting ? photos : draftPhotos ?? photos;
  context.fillStyle = paper.color;
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let slot = 0; slot < poses.length; slot += 1) {
    const y = frame.margin + slot * (frame.height + frame.gap);
    if (stripPhotos[slot]) {
      paintPhoto(context, stripPhotos[slot], frame.margin, y);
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
        drawSprite(context, 'camera', canvas.width / 2 - 44, y + frame.height / 2 - 44, 88);
        context.restore();
      }
    }
  }

  const label = $('caption').value.trim() || 'cherry booth';
  const showDate = $('show-date').checked && takenAt;
  drawSprite(context, 'cherries', 270, 1184, 60);
  context.fillStyle = paper.ink ?? '#843b61';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '700 47px Pixelify, monospace';
  context.fillText(label, 300, 1272, 540);
  if (showDate) {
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
}

function placeSticker(sticker, x, y) {
  const radians = sticker.angle * Math.PI / 180;
  const half = sticker.size * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians))) / 2;
  sticker.x = Math.max(half, Math.min(strip.width - half, x));
  sticker.y = Math.max(half, Math.min(strip.height - half, y));
  const style = sticker.element.style;
  style.left = `${sticker.x / strip.width * 100}%`;
  style.top = `${sticker.y / strip.height * 100}%`;
  style.width = `${sticker.size / strip.width * 100}%`;
  style.setProperty('--angle', `${sticker.angle}deg`);
}

function selectSticker(sticker) {
  if (selectedSticker) selectedSticker.element.setAttribute('aria-pressed', 'false');
  selectedSticker = sticker;
  $('sticker-controls').hidden = !sticker;
  $('sticker-hint').hidden = Boolean(sticker);
  if (sticker) {
    sticker.element.setAttribute('aria-pressed', 'true');
    $('sticker-size').value = sticker.size;
  }
}

function removeSticker(sticker) {
  if (!sticker) return;
  sticker.element.remove();
  stickers = stickers.filter(item => item !== sticker);
  selectSticker(null);
  sticker.paletteButton.focus();
}

function addSticker(type, label, paletteButton) {
  const element = document.createElement('button');
  const sticker = { type, size: 100, angle: 0, element, paletteButton };
  element.type = 'button';
  element.className = 'strip-sticker';
  element.setAttribute('aria-label', `${label} sticker. Use arrow keys to move.`);
  element.append(spriteCanvas(type));
  $('strip-stickers').append(element);
  const position = stickerCount++ % 9;
  placeSticker(sticker, position % 2 ? 500 : 105, 310 + position * 85);
  stickers.push(sticker);
  selectSticker(sticker);
  element.focus({ preventScroll: true });

  let drag = null;
  element.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    selectSticker(sticker);
    element.focus({ preventScroll: true });
    const bounds = strip.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: sticker.x, startY: sticker.y, bounds };
    element.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    placeSticker(sticker, drag.startX + (event.clientX - drag.x) * strip.width / drag.bounds.width,
      drag.startY + (event.clientY - drag.y) * strip.height / drag.bounds.height);
  });
  element.addEventListener('lostpointercapture', () => { drag = null; });
  element.addEventListener('click', () => selectSticker(sticker));
  element.addEventListener('keydown', event => {
    const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeSticker(sticker);
    } else if (vectors[event.key]) {
      event.preventDefault();
      const [x, y] = vectors[event.key];
      const step = event.shiftKey ? 5 : 22;
      selectSticker(sticker);
      placeSticker(sticker, sticker.x + x * step, sticker.y + y * step);
    }
  });
}

for (const [type, label] of stickerTypes) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sticker-option';
  button.title = label;
  button.setAttribute('aria-label', `Add ${label.toLowerCase()} sticker`);
  button.append(spriteCanvas(type));
  button.addEventListener('click', () => addSticker(type, label, button));
  $('sticker-palette').append(button);
}

$('sticker-size').addEventListener('input', event => {
  const sticker = selectedSticker;
  if (!sticker) return;
  sticker.size = Number(event.target.value);
  placeSticker(sticker, sticker.x, sticker.y);
});
$('rotate-sticker').addEventListener('click', () => {
  const sticker = selectedSticker;
  if (!sticker) return;
  sticker.angle = (sticker.angle + 15) % 360;
  placeSticker(sticker, sticker.x, sticker.y);
});
$('remove-sticker').addEventListener('click', () => removeSticker(selectedSticker));
$('strip-stickers').parentElement.addEventListener('pointerdown', event => {
  if (event.target === strip) selectSticker(null);
});

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
function showTab(active) {
  for (const tab of tabs) {
    const selected = tab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !selected;
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => showTab(tab));
  tab.addEventListener('keydown', event => {
    const next = { ArrowLeft: tabs.find(item => item !== tab), ArrowRight: tabs.find(item => item !== tab),
      Home: tabs[0], End: tabs.at(-1) }[event.key];
    if (!next) return;
    event.preventDefault();
    showTab(next);
    next.focus();
  });
}

$('caption').addEventListener('input', () => renderStrip(strip));
$('show-date').addEventListener('change', () => renderStrip(strip));
$('open-help').addEventListener('click', () => $('help-dialog').showModal());

function render() {
  const visiblePhotos = draftPhotos ?? photos;
  const last = photos.at(-1);
  const view = $('viewfinder');
  view.dataset.mode = stream ? 'live' : last ? 'photo' : 'standby';
  video.hidden = !stream;
  video.style.filter = filter.css;
  preview.hidden = Boolean(stream) || !last;
  if (!preview.hidden) paintPhoto(preview.getContext('2d'), last, 0, 0);
  $('camera-state').dataset.state = requesting ? 'busy' : stream ? 'live' : 'off';
  $('camera-state-text').textContent = requesting ? 'Connecting' : stream ? 'Camera on' : 'Camera off';
  $('shutter-label').textContent = draftPhotos ? 'Cancel capture' : requesting ? 'Cancel' : stream ? 'Take 3 photos' : 'Start camera';
  $('stop-camera').hidden = !stream || Boolean(draftPhotos);
  $('shutter').disabled = loading;
  $('demo').disabled = loading || Boolean(draftPhotos);
  $('upload').disabled = loading || Boolean(draftPhotos);
  $('upload-label').textContent = photoSource === 'upload' && photos.length === poses.length ? 'Replace photos' : 'Add photos';
  $('shot-total').textContent = `${visiblePhotos.length} / ${poses.length} photos`;
  $('save-strip').disabled = !photos.length || Boolean(draftPhotos);
  $('print-strip').disabled = !photos.length || Boolean(draftPhotos);
  renderStrip(strip);
}

function releaseCamera() {
  cameraEpoch += 1;
  requesting = false;
  draftPhotos = null;
  const previous = stream;
  stream = null;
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
      audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 854 } },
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
  photos = newPhotos;
  photoSource = source;
  takenAt = new Date();
  selectSticker(null);
  announce('camera-message', '');
  render();
  playAnimation($('print-tray'), 'is-printing');
  announce('strip-message', `${photos.length} of 3 photos ready to decorate.`);
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function capture() {
  const epoch = cameraEpoch;
  draftPhotos = [];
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
    draftPhotos.push(makePhoto(video, video.videoWidth, video.videoHeight, 0, true));
    playAnimation($('flash'), 'is-flashing');
    render();
  }
  const completed = draftPhotos;
  releaseCamera();
  commitPhotos(completed, 'camera');
}

$('shutter').addEventListener('click', () => {
  if (requesting || draftPhotos) {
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

function loadImage(url) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

$('demo').addEventListener('click', async () => {
  releaseCamera();
  loading = true;
  announce('camera-message', '');
  render();
  try {
    const sample = await loadImage('assets/demo-poses.webp');
    const height = Math.floor(sample.naturalHeight / poses.length);
    const demoPhotos = poses.map((_, index) => makePhoto(sample, sample.naturalWidth, height, index * height));
    commitPhotos(demoPhotos, 'demo');
  } catch {
    announce('camera-message', 'The demo photos couldn’t load. Try again or add your own.');
  } finally {
    loading = false;
    render();
  }
});

$('upload').addEventListener('click', () => $('photo-files').click());
$('photo-files').addEventListener('change', async event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  if (!files.length || loading || draftPhotos) return;
  releaseCamera();
  loading = true;
  announce('camera-message', '');
  render();

  const existing = photoSource === 'upload' && photos.length < poses.length ? photos : [];
  const selected = files.slice(0, poses.length - existing.length);
  const decoded = await Promise.allSettled(selected.map(async file => {
    const url = URL.createObjectURL(file);
    try {
      const source = await loadImage(url);
      return makePhoto(source, source.naturalWidth, source.naturalHeight);
    } finally {
      URL.revokeObjectURL(url);
    }
  }));
  const imported = decoded.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  loading = false;
  if (imported.length) commitPhotos([...existing, ...imported], 'upload');
  if (imported.length < selected.length) {
    announce('camera-message', 'Some photos couldn’t open. Try a JPG, PNG, or WebP image.');
  } else if (selected.length < files.length) {
    announce('camera-message', 'Each strip has room for three photos.');
  }
  render();
});

async function exportStrip() {
  await document.fonts.ready;
  const output = newCanvas(strip.width, strip.height);
  renderStrip(output, true);
  return output;
}

$('save-strip').addEventListener('click', async () => {
  const output = await exportStrip();
  output.toBlob(blob => {
    if (!blob) {
      announce('strip-message', 'The strip couldn’t be saved. Please try again.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cherry-booth-strip.png';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, 'image/png');
});

$('print-strip').addEventListener('click', async () => {
  const output = await exportStrip();
  const image = $('print-image');
  image.src = output.toDataURL('image/png');
  await image.decode();
  window.print();
});

render();
void document.fonts.ready.then(() => renderStrip(strip));
