import { $ } from './dom.js';
import { clamp, itemLimits, normalAngle, pinchChange, pinchState } from './layout.js';
import { drawCrop } from './photo.js';
import { checkpoint, session, state, touch } from './state.js';
import { kindOf, selectedSticker } from './stickers.js';
import { queueRender, render } from './view.js';

// Two fingers on the strip resize and turn the selected sticker or text, or zoom the
// selected photo. The sliders do the same job without touch.
export function initGestures() {
  const area = $('paper-preview');
  const touches = new Map();
  let gesture = null;
  // What was selected when the first finger landed. That finger often lands on a frame beside
  // the sticker and would otherwise change the selection before the second one arrives.
  let held = null;

  const points = () => Array.from(touches.values()).slice(0, 2);

  function begin() {
    if (held && (held.sticker !== null || held.frame !== null)) {
      session.selectedSticker = state.stickers.some(sticker => sticker.id === held.sticker) ? held.sticker : null;
      session.selectedFrame = session.selectedSticker === null ? held.frame : null;
    }
    const item = selectedSticker();
    const photo = session.selectedFrame === null ? null : state.photos[session.selectedFrame];
    if ((!item && !photo) || session.drawTool) return;
    checkpoint();
    session.gesturing = true;
    gesture = { start: pinchState(...points()), item, photo, size: item?.size, angle: item?.angle, zoom: photo?.crop.zoom };
  }

  function end() {
    if (!gesture) return;
    gesture = null;
    session.gesturing = false;
    touch();
    render();
  }

  area.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    if (!touches.size) held = { sticker: session.selectedSticker, frame: session.selectedFrame };
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touches.size === 2 && !gesture) {
      begin();
      // The second finger is part of the pinch, not a tap on whatever lies under it.
      if (gesture) event.stopPropagation();
    }
  }, true);

  area.addEventListener('pointermove', event => {
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!gesture || touches.size < 2) return;
    const { scale, turn } = pinchChange(gesture.start, pinchState(...points()));
    if (gesture.item) {
      const [min, max] = itemLimits[kindOf(gesture.item)];
      gesture.item.size = Math.round(clamp(gesture.size * scale, min, max));
      gesture.item.angle = normalAngle(gesture.angle + turn);
    } else {
      gesture.photo.crop.zoom = Math.round(clamp(gesture.zoom * scale, 1, 3) * 100) / 100;
      drawCrop(gesture.photo);
    }
    queueRender();
  }, true);

  const release = event => {
    if (!touches.delete(event.pointerId)) return;
    if (touches.size < 2) end();
  };
  area.addEventListener('pointerup', release, true);
  area.addEventListener('pointercancel', release, true);
}
