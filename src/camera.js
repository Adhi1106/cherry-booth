import { $, announce } from './dom.js';
import { gradeInto, isNeutral, makeLook, paintPhoto } from './filters.js';
import { newCanvas } from './canvas.js';
import { drawPhoto } from './photo.js';
import { prefs, setPref } from './prefs.js';
import { session, state } from './state.js';
import { render } from './view.js';

const video = $('camera-video');
const preview = $('last-photo');
const livePreview = $('live-photo');

// Bumped whenever the camera is released, so cancelled or stale async work can tell.
let cameraEpoch = 0;
export const currentEpoch = () => cameraEpoch;

// Video inputs seen so far. Labels only appear once the camera has been allowed.
let devices = [];
// The front camera is shown and captured mirrored, like a mirror. A rear camera is not.
let mirrored = true;

let liveAnimation = null;
let liveDrawAt = 0;
const liveOriginal = newCanvas(livePreview.width, livePreview.height).getContext('2d', { willReadFrequently: true });

// The viewfinder shows the shape of the frame the next photo will fill.
function sizeViewfinder() {
  const slot = state.layout.slots[session.retakeIndex ?? Math.min(session.draftPhotos?.length ?? 0, state.layout.slots.length - 1)];
  const width = 548;
  const height = Math.round(width * slot.height / slot.width);
  if (livePreview.height === height) return;
  for (const canvas of [livePreview, preview, liveOriginal.canvas]) {
    canvas.width = width;
    canvas.height = height;
  }
  $('viewfinder').style.setProperty('--frame-ratio', `${slot.width} / ${slot.height}`);
}

function drawLivePreview(time) {
  if (video.videoWidth && time - liveDrawAt >= 38) {
    drawPhoto(liveOriginal, video, video.videoWidth, video.videoHeight, 0, mirrored);
    gradeInto(liveOriginal.canvas, livePreview, makeLook(state.filter, state.effects));
    liveDrawAt = time;
  }
  liveAnimation = requestAnimationFrame(drawLivePreview);
}

function stopLivePreview() {
  if (liveAnimation === null) return;
  cancelAnimationFrame(liveAnimation);
  liveAnimation = null;
}

// Shows the live camera, the latest photo or the curtains, whichever applies.
export function syncCamera() {
  const { stream, requesting } = session;
  const { filter } = state;
  sizeViewfinder();
  const last = state.photos.at(-1);
  const look = makeLook(filter, state.effects);
  const gradedLive = Boolean(stream) && !isNeutral(look);
  $('viewfinder').dataset.mode = stream ? 'live' : last ? 'photo' : 'standby';
  video.hidden = !stream;
  video.classList.toggle('graded-source', gradedLive);
  video.classList.toggle('unmirrored', !mirrored);
  video.setAttribute('aria-hidden', String(gradedLive));
  livePreview.hidden = !gradedLive;
  preview.hidden = Boolean(stream) || !last;

  if (gradedLive && liveAnimation === null) {
    liveAnimation = requestAnimationFrame(drawLivePreview);
  } else if (!gradedLive) {
    stopLivePreview();
  }
  if (!preview.hidden) paintPhoto(preview.getContext('2d'), last.canvas, 0, 0, look, preview.width, preview.height);

  $('camera-state').dataset.state = requesting ? 'busy' : stream ? 'live' : 'off';
  $('camera-state-text').textContent = requesting ? 'Connecting' : stream ? 'Camera on' : 'Camera off';
  $('stop-camera').hidden = !stream || session.capturing;

  const several = devices.length > 1;
  const idle = !session.capturing && !requesting;
  $('flip-camera').hidden = !several;
  $('flip-camera').disabled = !idle;
  $('camera-picker').hidden = !several;
  $('camera-device').disabled = !idle;
}

async function refreshDevices() {
  try {
    const found = await navigator.mediaDevices.enumerateDevices();
    devices = found.filter(device => device.kind === 'videoinput' && device.deviceId);
  } catch {
    devices = [];
  }
  const active = session.stream?.getVideoTracks()[0]?.getSettings().deviceId ?? prefs.deviceId;
  $('camera-device').replaceChildren(...devices.map((device, index) => {
    const option = document.createElement('option');
    option.value = device.deviceId;
    option.textContent = device.label || `Camera ${index + 1}`;
    option.selected = device.deviceId === active;
    return option;
  }));
}

function videoConstraints() {
  const size = { width: { ideal: 1920 }, height: { ideal: 1280 } };
  return prefs.deviceId
    ? { ...size, deviceId: { exact: prefs.deviceId } }
    : { ...size, facingMode: prefs.facing };
}

async function openStream() {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraints() });
  } catch (error) {
    // A remembered camera that has been unplugged: forget it and take whatever is there.
    if (!prefs.deviceId || !['OverconstrainedError', 'NotFoundError'].includes(error.name)) throw error;
    setPref('deviceId', null);
    return navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraints() });
  }
}

// Restarts the live view on another camera.
async function switchCamera(change) {
  if (session.capturing || session.requesting) return;
  change();
  const wasLive = Boolean(session.stream);
  releaseCamera();
  if (wasLive) await startCamera();
  else render();
}

export function initCameraControls() {
  $('flip-camera').addEventListener('click', async () => {
    const settings = session.stream?.getVideoTracks()[0]?.getSettings() ?? {};
    await switchCamera(() => {
      if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
        // A phone: ask for the other side by name.
        setPref('facing', settings.facingMode === 'user' ? 'environment' : 'user');
        setPref('deviceId', null);
      } else if (devices.length > 1) {
        // Webcams do not say which way they face, so step to the next one.
        const index = devices.findIndex(device => device.deviceId === (settings.deviceId ?? prefs.deviceId));
        setPref('deviceId', devices[(index + 1) % devices.length].deviceId);
      }
    });
    if (session.stream) {
      const label = session.stream.getVideoTracks()[0]?.label;
      announce('strip-message', label ? `Switched to ${label}.` : 'Switched camera.');
    }
    $('flip-camera').focus();
  });
  $('camera-device').addEventListener('change', async event => {
    const { value } = event.target;
    await switchCamera(() => setPref('deviceId', value));
    const label = devices.find(device => device.deviceId === value)?.label;
    if (session.stream) announce('strip-message', label ? `Switched to ${label}.` : 'Switched camera.');
    $('camera-device').focus();
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
    await refreshDevices();
    render();
  });
}

export function releaseCamera() {
  cameraEpoch += 1;
  session.requesting = false;
  session.capturing = false;
  session.retakeIndex = null;
  session.draftPhotos = null;
  const previous = session.stream;
  session.stream = null;
  stopLivePreview();
  for (const track of previous?.getTracks() ?? []) track.stop();
  video.srcObject = null;
  $('pose').hidden = true;
}

export async function startCamera() {
  announce('camera-message', '');
  if (!navigator.mediaDevices?.getUserMedia) {
    announce('camera-message', 'Camera access needs HTTPS or localhost. You can still add photos or try the demo.');
    return;
  }
  const epoch = ++cameraEpoch;
  session.requesting = true;
  render();
  try {
    const media = await openStream();
    if (epoch !== cameraEpoch) {
      for (const track of media.getTracks()) track.stop();
      return;
    }
    session.stream = media;
    const facing = media.getVideoTracks()[0]?.getSettings().facingMode;
    mirrored = facing ? facing !== 'environment' : prefs.deviceId ? true : prefs.facing !== 'environment';
    await refreshDevices();
    if (epoch !== cameraEpoch) return;
    for (const track of media.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (session.stream === media) {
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
    session.requesting = false;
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

// A still of what the camera shows now, flipped the same way as the preview, or null if it
// has stalled.
export function grabFrame(toSource) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return null;
  return toSource(video, video.videoWidth, video.videoHeight, { mirrored });
}

// A small copy of the live picture for a burst, drawn into `canvas` (or a new one).
export function grabBurstFrame(sizeFor, canvas = null) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return null;
  const size = sizeFor(video.videoWidth, video.videoHeight);
  const frame = canvas ?? newCanvas(size.width, size.height);
  if (frame.width !== size.width || frame.height !== size.height) {
    frame.width = size.width;
    frame.height = size.height;
  }
  const context = frame.getContext('2d');
  context.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? frame.width : 0, 0);
  context.drawImage(video, 0, 0, frame.width, frame.height);
  return frame;
}
