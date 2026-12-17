import { track } from './analytics.js';
import { burstFrameSize, burstLimits, packBurst } from './burst.js';
import { currentEpoch, grabBurstFrame, grabFrame, releaseCamera } from './camera.js';
import { $, announce, delay, playAnimation } from './dom.js';
import { pickPoses } from './options.js';
import { makePhoto, toSource } from './photo.js';
import { prefs } from './prefs.js';
import { playShutter } from './sound.js';
import { checkpoint, session, state } from './state.js';
import { goStep } from './steps.js';
import { render } from './view.js';

let vibe = 'Mixed vibe';
let recentPoses = [];

export const getVibe = () => vibe;
export function setVibe(next) {
  vibe = next;
}

// Puts a fresh set of photos on the strip.
export function commitPhotos(newPhotos, source) {
  checkpoint();
  state.photos = newPhotos;
  state.photoSource = source;
  state.takenAt = new Date();
  state.stripId = null;
  session.selectedFrame = null;
  session.selectedSticker = null;
  announce('camera-message', '');
  announce('strip-note', '');
  render();
  playAnimation($('print-tray'), 'is-printing');
  goStep(3);
  announce('strip-message', `${state.photos.length} of ${state.layout.slots.length} photos ready to decorate.`);
}

export function replacePhoto(index, photo) {
  checkpoint();
  state.photos = state.photos.map((existing, slot) => (slot === index ? photo : existing));
  session.selectedFrame = index;
  session.selectedSticker = null;
  render();
  goStep(3);
  announce('strip-message', `Photo ${index + 1} replaced.`);
}

// Keeps the last few small frames from the camera while a countdown runs.
function watchBurst() {
  let frames = [];
  const timer = setInterval(() => {
    const spare = frames.length >= burstLimits.frames - 1 ? frames.shift() : null;
    const frame = grabBurstFrame(burstFrameSize, spare);
    if (frame) frames.push(frame);
  }, burstLimits.interval);
  return {
    restart() { frames = []; },
    take() {
      const taken = frames;
      frames = [];
      return taken;
    },
    stop() { clearInterval(timer); },
  };
}

// Takes a photo for every frame, or just the one at retakeIndex.
export async function capture(retakeIndex = null) {
  const epoch = currentEpoch();
  const single = retakeIndex !== null;
  const { slots } = state.layout;
  recentPoses = pickPoses(vibe, slots.length, recentPoses);
  const poses = recentPoses.slice(0, single ? 1 : slots.length);
  const shots = [];
  session.capturing = true;
  track('capture_started', { layout: state.layout.id, theme: state.theme });
  session.retakeIndex = retakeIndex;
  session.draftPhotos = single ? null : shots;
  $('pose').hidden = false;
  render();
  const burst = watchBurst();
  try {
    for (const prompt of poses) {
      $('pose-prompt').textContent = prompt;
      announce('strip-message', prompt);
      burst.restart();
      for (let count = prefs.timer; count > 0; count -= 1) {
        $('pose-count').textContent = count;
        await delay(1000);
        if (epoch !== currentEpoch()) return;
      }
      const source = grabFrame(toSource);
      if (!source) {
        releaseCamera();
        announce('camera-message', 'The camera paused during capture. Start it again to retry.');
        render();
        return;
      }
      const photo = makePhoto(source, slots[single ? retakeIndex : shots.length]);
      shots.push(photo);
      playShutter();
      playAnimation($('flash'), 'is-flashing');
      render();
      // The burst is a bonus: a photo without one is still a photo.
      photo.burst = await packBurst(burst.take(), source).catch(() => null);
      if (epoch !== currentEpoch()) return;
    }
  } finally {
    burst.stop();
  }
  releaseCamera();
  track('capture_finished', { layout: state.layout.id, theme: state.theme });
  if (single) {
    // The strip can change under a retake only through this flow, but never trust an index.
    if (state.photos[retakeIndex]) replacePhoto(retakeIndex, shots[0]);
    else render();
  } else {
    commitPhotos(shots, 'camera');
  }
}
