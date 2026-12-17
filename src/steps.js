import { $, announce } from './dom.js';
import { session, state } from './state.js';

// On a phone the booth is three steps, one on screen at a time: Style, Photos, Decorate.
// A wide screen shows everything at once and these steps only mark where the work is.
const phone = matchMedia('(max-width: 780px)');
const names = { 1: 'Style', 2: 'Photos', 3: 'Decorate' };
const headings = { 1: 'setup-title', 2: 'camera-title', 3: 'strip-title' };
const buttons = Array.from($('steps').querySelectorAll('.step'));

let step = 1;
let photoCount = 0;
let wasCapturing = false;

export const currentStep = () => step;

// `byUser` moves focus and announces the step; automatic moves stay quiet.
export function goStep(next, { byUser = false } = {}) {
  step = next;
  document.body.dataset.step = String(step);
  for (const button of buttons) {
    if (Number(button.dataset.step) === step) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  if (!phone.matches) return;
  const top = document.querySelector('.studio').getBoundingClientRect().top + window.scrollY - $('steps').offsetHeight - 14;
  if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
  if (!byUser) return;
  const heading = $(headings[step]);
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  announce('strip-message', `Step ${step} of 3: ${names[step]}.`);
}

// Follows the work: the camera view while photos are being taken, the strip once they land.
export function syncSteps() {
  const busy = session.capturing || session.requesting;
  const count = state.photos.length;
  if (busy && step !== 2) goStep(2);
  else if (!busy && count && (!photoCount || wasCapturing) && step !== 3) goStep(3);
  photoCount = count;
  wasCapturing = session.capturing;
}

export function initSteps() {
  for (const button of buttons) {
    button.addEventListener('click', () => goStep(Number(button.dataset.step), { byUser: true }));
  }
  for (const button of document.querySelectorAll('[data-go-step]')) {
    button.addEventListener('click', () => goStep(Number(button.dataset.goStep), { byUser: true }));
  }
  // Pose ideas and sound are folded away on a phone and always open on a wide screen.
  const fold = () => { $('camera-more').open = !phone.matches; };
  phone.addEventListener('change', fold);
  fold();
  goStep(1);
}
