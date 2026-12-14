import { $, announce, setPressed } from './dom.js';
import { clamp } from './layout.js';
import { checkpoint, isBusy, session, state, touch } from './state.js';
import { colorRow, inkColors } from './text.js';
import { queueRender, render } from './view.js';

// The doodle pen and eraser. While a tool is picked, a layer over the strip takes the
// pointer; every stroke is one undo step. Arrow keys and Space draw without a pointer.
const pad = $('strip-draw');
const strip = $('strip-canvas');
const pen = { color: inkColors[3][0], width: 10 };
let markColor = () => {};
let active = null;
const cursor = { x: null, y: null, down: false };

function toSheet(event) {
  const bounds = strip.getBoundingClientRect();
  const { sheet } = state.layout;
  return [
    clamp((event.clientX - bounds.left) * sheet.width / bounds.width, 0, sheet.width),
    clamp((event.clientY - bounds.top) * sheet.height / bounds.height, 0, sheet.height),
  ];
}

function beginStroke(x, y) {
  checkpoint();
  const erase = session.drawTool === 'eraser';
  const stroke = { color: pen.color, width: erase ? Math.max(pen.width * 2, 16) : pen.width, erase, points: [x, y] };
  state.strokes.push(stroke);
  return stroke;
}

function extend(stroke, x, y) {
  const { points } = stroke;
  if (Math.hypot(x - points.at(-2), y - points.at(-1)) < 1.5) return;
  points.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
}

export function setDrawTool(tool) {
  session.drawTool = tool;
  if (tool) {
    session.selectedSticker = null;
    session.selectedFrame = null;
  }
  cursor.down = false;
  render();
}

export function syncDraw() {
  const tool = isBusy() ? null : session.drawTool;
  pad.hidden = !tool;
  pad.dataset.tool = tool ?? '';
  setPressed([$('pen-tool'), $('eraser-tool')], tool === 'pen' ? $('pen-tool') : tool === 'eraser' ? $('eraser-tool') : null);
  $('clear-drawing').disabled = !state.strokes.length;
  $('pen-width-value').textContent = String(pen.width);
  $('draw-hint').textContent = tool
    ? 'Draw on your strip. Each stroke is one undo step. With a keyboard: focus the strip, move with the arrow keys and press Space to put the pen down or lift it.'
    : 'Pick the pen or the eraser, then draw on your strip.';
  const marker = $('draw-cursor');
  marker.hidden = !tool || cursor.x === null;
  if (!marker.hidden) {
    const { sheet } = state.layout;
    marker.style.left = `${cursor.x / sheet.width * 100}%`;
    marker.style.top = `${cursor.y / sheet.height * 100}%`;
    marker.dataset.down = String(cursor.down);
  }
}

export function initDraw() {
  for (const [id, tool] of [['pen-tool', 'pen'], ['eraser-tool', 'eraser']]) {
    $(id).addEventListener('click', () => {
      setDrawTool(session.drawTool === tool ? null : tool);
      announce('strip-message', session.drawTool ? `${tool === 'pen' ? 'Pen' : 'Eraser'} on.` : 'Drawing off.');
    });
  }
  markColor = colorRow($('pen-colors'), 'pen colour', value => {
    pen.color = value;
    markColor(value);
  });
  markColor(pen.color);
  $('pen-width').addEventListener('input', event => {
    pen.width = Number(event.target.value);
    $('pen-width-value').textContent = String(pen.width);
  });
  $('clear-drawing').addEventListener('click', () => {
    if (!state.strokes.length) return;
    checkpoint();
    state.strokes = [];
    render();
    announce('strip-message', 'Drawing cleared. Undo brings it back.');
  });

  pad.addEventListener('pointerdown', event => {
    if (event.button !== 0 || active || !session.drawTool) return;
    event.preventDefault();
    pad.setPointerCapture(event.pointerId);
    active = { id: event.pointerId, stroke: beginStroke(...toSheet(event)) };
    queueRender();
  });
  pad.addEventListener('pointermove', event => {
    if (active?.id !== event.pointerId) return;
    for (const step of event.getCoalescedEvents?.() ?? [event]) extend(active.stroke, ...toSheet(step));
    queueRender();
  });
  const finish = event => {
    if (active?.id !== event.pointerId) return;
    active = null;
    touch();
    render();
  };
  pad.addEventListener('pointerup', finish);
  pad.addEventListener('pointercancel', finish);
  pad.addEventListener('lostpointercapture', finish);

  let keyStroke = null;
  pad.addEventListener('keydown', event => {
    const vectors = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const { sheet } = state.layout;
    if (cursor.x === null) Object.assign(cursor, { x: sheet.width / 2, y: sheet.height / 2 });
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      cursor.down = !cursor.down;
      keyStroke = cursor.down ? beginStroke(cursor.x, cursor.y) : null;
      if (!cursor.down) touch();
      announce('strip-message', cursor.down ? 'Pen down.' : 'Pen up.');
      render();
    } else if (vectors[event.key]) {
      event.preventDefault();
      const step = event.shiftKey ? 4 : 16;
      cursor.x = clamp(cursor.x + vectors[event.key][0] * step, 0, sheet.width);
      cursor.y = clamp(cursor.y + vectors[event.key][1] * step, 0, sheet.height);
      if (cursor.down && keyStroke) extend(keyStroke, cursor.x, cursor.y);
      render();
    } else if (event.key === 'Escape' && cursor.down) {
      cursor.down = false;
      keyStroke = null;
      render();
    }
  });
  pad.addEventListener('blur', () => {
    cursor.down = false;
    keyStroke = null;
  });
}
