import { prefs } from './prefs.js';

// The shutter sound is synthesised: two short bursts of filtered noise, like a leaf shutter
// opening and closing. There are no audio files.
let audio = null;

// Browsers only let sound start from a tap or key press, so call this from one.
export function primeSound() {
  if (prefs.muted) return;
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
  } catch {
    audio = null;
  }
}

function burst(at, length, frequency, gain) {
  const frames = Math.ceil(audio.sampleRate * length);
  const buffer = audio.createBuffer(1, frames, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < frames; index += 1) {
    samples[index] = (Math.random() * 2 - 1) * (1 - index / frames) ** 2;
  }
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const volume = audio.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 0.9;
  volume.gain.value = gain;
  source.connect(filter).connect(volume).connect(audio.destination);
  source.start(at);
}

export function playShutter() {
  if (prefs.muted || !audio || audio.state !== 'running') return false;
  const now = audio.currentTime;
  burst(now, 0.035, 3200, 0.5);
  burst(now + 0.07, 0.06, 1700, 0.4);
  return true;
}
