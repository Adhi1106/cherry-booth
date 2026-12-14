import { $, announce } from './dom.js';
import { gradePhoto, mixPhoto, paintPhoto } from './filters.js';
import { newCanvas } from './canvas.js';
import { drawPhoto } from './photo.js';
import { session, state } from './state.js';
import { render } from './view.js';

const video = $('camera-video');
const preview = $('last-photo');
const livePreview = $('live-photo');

// Bumped whenever the camera is released, so cancelled or stale async work can tell.
let cameraEpoch = 0;
export const currentEpoch = () => cameraEpoch;

let liveAnimation = null;
let liveDrawAt = 0;
const liveOriginal = newCanvas(livePreview.width, livePreview.height).getContext('2d', { willReadFrequently: true });
const liveGrade = newCanvas(livePreview.width, livePreview.height).getContext('2d');
const liveOutput = livePreview.getContext('2d');

function drawLivePreview(time) {
  if (video.videoWidth && time - liveDrawAt >= 38) {
    drawPhoto(liveOriginal, video, video.videoWidth, video.videoHeight, 0, true);
    gradePhoto(liveOriginal, liveGrade, state.filter.matrix);
    mixPhoto(liveOutput, liveOriginal.canvas, liveGrade.canvas, state.filter.strength);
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
  const last = state.photos.at(-1);
  const gradedLive = Boolean(stream && filter.matrix && filter.strength > 0);
  $('viewfinder').dataset.mode = stream ? 'live' : last ? 'photo' : 'standby';
  video.hidden = !stream;
  video.classList.toggle('graded-source', gradedLive);
  video.setAttribute('aria-hidden', String(gradedLive));
  livePreview.hidden = !gradedLive;
  preview.hidden = Boolean(stream) || !last;

  if (gradedLive && liveAnimation === null) {
    liveAnimation = requestAnimationFrame(drawLivePreview);
  } else if (!gradedLive) {
    stopLivePreview();
  }
  if (!preview.hidden) paintPhoto(preview.getContext('2d'), last.canvas, 0, 0, filter, preview.width, preview.height);

  $('camera-state').dataset.state = requesting ? 'busy' : stream ? 'live' : 'off';
  $('camera-state-text').textContent = requesting ? 'Connecting' : stream ? 'Camera on' : 'Camera off';
  $('stop-camera').hidden = !stream || session.capturing;
}

export function releaseCamera() {
  cameraEpoch += 1;
  session.requesting = false;
  session.capturing = false;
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
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1280 } },
    });
    if (epoch !== cameraEpoch) {
      for (const track of media.getTracks()) track.stop();
      return;
    }
    session.stream = media;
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

// A still of what the camera shows now, mirrored like the preview, or null if it has stalled.
export function grabFrame(toSource) {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return null;
  return toSource(video, video.videoWidth, video.videoHeight, { mirrored: true });
}
