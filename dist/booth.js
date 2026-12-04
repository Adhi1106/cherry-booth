import { drawSprite, spriteCanvas } from './sprites.js';
import { filters, gradePhoto, mixPhoto } from './filters.js';

const $ = id => document.getElementById(id);
const strip = $('strip-canvas');
const preview = $('last-photo');
const video = $('camera-video');
const livePreview = $('live-photo');
const frame = { width: 548, height: 366, margin: 26, gap: 24 };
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
    filter = option;
    setPressed($('filters').children, button);
    syncFilterControl();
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

function makePhoto(source, sourceWidth, sourceHeight, offsetY = 0, mirrored = false) {
  const photo = newCanvas(frame.width, frame.height);
  const context = photo.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#fff';
  context.fillRect(0, 0, photo.width, photo.height);
  drawPhoto(context, source, sourceWidth, sourceHeight, offsetY, mirrored);
  return photo;
}

const gradeCache = new WeakMap();

function paintPhoto(context, photo, x, y, look = filter) {
  let graded;
  if (look.matrix && look.strength > 0) {
    const cached = gradeCache.get(photo);
    if (cached?.look === look) {
      graded = cached.canvas;
    } else {
      graded = cached?.canvas ?? newCanvas(photo.width, photo.height);
      gradePhoto(photo.getContext('2d'), graded.getContext('2d'), look.matrix);
      gradeCache.set(photo, { canvas: graded, look });
    }
  }
  mixPhoto(context, photo, graded, look.strength, x, y);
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
  if (!preview.hidden) paintPhoto(preview.getContext('2d'), last, 0, 0);
}

function renderStrip(canvas, exporting = false) {
  const context = canvas.getContext('2d');
  const stripPhotos = exporting ? photos : draftPhotos ?? photos;
  context.fillStyle = paper.color;
  context.fillRect(0, 0, canvas.width, canvas.height);

  for (let slot = 0; slot < shotCount; slot += 1) {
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
    syncStickerControls(sticker);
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
  sticker.element.remove();
  stickers = stickers.filter(item => item !== sticker);
  selectSticker(null);
  const focusTarget = sticker.paletteButton.isConnected ? sticker.paletteButton :
    $('sticker-groups').querySelector('[aria-pressed="true"]');
  focusTarget?.focus();
}

function addSticker(type, label, paletteButton, copyOf = null) {
  const element = document.createElement('button');
  const sticker = {
    type, label, size: copyOf?.size ?? 100, angle: copyOf?.angle ?? 0, element, paletteButton,
  };
  element.type = 'button';
  element.className = 'strip-sticker';
  element.setAttribute('aria-label', `${label} sticker. Use arrow keys to move.`);
  element.append(spriteCanvas(type));
  $('strip-stickers').append(element);
  if (copyOf) {
    placeSticker(sticker, copyOf.x + 32, copyOf.y + 40);
  } else {
    const position = stickerCount++ % 9;
    placeSticker(sticker, position % 2 ? 500 : 105, 310 + position * 85);
  }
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

$('sticker-size').addEventListener('input', event => {
  const sticker = selectedSticker;
  if (!sticker) return;
  sticker.size = Number(event.target.value);
  placeSticker(sticker, sticker.x, sticker.y);
  syncStickerControls(sticker);
});
$('sticker-angle').addEventListener('input', event => {
  const sticker = selectedSticker;
  if (!sticker) return;
  sticker.angle = Number(event.target.value);
  placeSticker(sticker, sticker.x, sticker.y);
  syncStickerControls(sticker);
});
$('rotate-sticker').addEventListener('click', () => {
  const sticker = selectedSticker;
  if (!sticker) return;
  sticker.angle += 15;
  if (sticker.angle > 180) sticker.angle -= 360;
  placeSticker(sticker, sticker.x, sticker.y);
  syncStickerControls(sticker);
});
$('duplicate-sticker').addEventListener('click', () => {
  const sticker = selectedSticker;
  if (sticker) addSticker(sticker.type, sticker.label, sticker.paletteButton, sticker);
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
  updateView();
  $('camera-state').dataset.state = requesting ? 'busy' : stream ? 'live' : 'off';
  $('camera-state-text').textContent = requesting ? 'Connecting' : stream ? 'Camera on' : 'Camera off';
  $('shutter-label').textContent = draftPhotos ? 'Cancel capture' : requesting ? 'Cancel' : stream ? 'Take 3 photos' : 'Start camera';
  $('stop-camera').hidden = !stream || Boolean(draftPhotos);
  $('shutter').disabled = loading;
  $('demo').disabled = loading || Boolean(draftPhotos);
  $('upload').disabled = loading || Boolean(draftPhotos);
  for (const button of $('vibe-options').children) button.disabled = Boolean(draftPhotos);
  $('upload-label').textContent = photoSource === 'upload' && photos.length === shotCount ? 'Replace photos' : 'Add photos';
  $('shot-total').textContent = `${visiblePhotos.length} / ${shotCount} photos`;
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
  const poses = nextPoses();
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
      makePhoto(sample, sample.naturalWidth, height, index * height));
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

  const existing = photoSource === 'upload' && photos.length < shotCount ? photos : [];
  const selected = files.slice(0, shotCount - existing.length);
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
syncFilterControl();
void renderFilterThumbs().catch(() => {
  // The labels and effects still work when the sample image is unavailable.
});
void document.fonts.ready.then(() => renderStrip(strip));
