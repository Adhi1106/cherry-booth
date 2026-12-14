// All strip geometry is in sheet units. The preview canvas is 1x; exports are photoScale x.
export const photoScale = 2;
export const sourceLimit = 1400;

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function column(count, { x, y, width, height, gap }) {
  return Array.from({ length: count }, (_, index) => ({ x, y: y + index * (height + gap), width, height }));
}

function grid(columns, rows, { x, y, width, height, gap }) {
  return Array.from({ length: columns * rows }, (_, index) => ({
    x: x + (index % columns) * (width + gap), y: y + Math.floor(index / columns) * (height + gap), width, height,
  }));
}

// A layout says how big the sheet is, where each photo goes, where the footer mark, caption
// and date sit, how wide the preview is drawn on screen (CSS px) and how big it prints (inches).
// Shot count is the number of slots.
export const layouts = [
  {
    id: 'strip3',
    name: '3-photo strip',
    sheet: { width: 600, height: 1350 },
    slots: column(3, { x: 26, y: 26, width: 548, height: 366, gap: 24 }),
    mark: { x: 270, y: 1184, size: 60 },
    caption: { x: 300, y: 1272, size: 47, maxWidth: 540 },
    date: { x: 300, y: 1316, size: 27, maxWidth: 540 },
    preview: 163,
    print: { width: 2, height: 4.5 },
  },
  {
    id: 'strip4',
    name: '4-photo strip',
    sheet: { width: 600, height: 1800 },
    slots: column(4, { x: 26, y: 26, width: 548, height: 384, gap: 22 }),
    mark: { x: 273, y: 1640, size: 54 },
    caption: { x: 300, y: 1724, size: 47, maxWidth: 540 },
    date: { x: 300, y: 1768, size: 27, maxWidth: 540 },
    preview: 140,
    print: { width: 2, height: 6 },
  },
  {
    id: 'grid4',
    name: '2 × 2 grid',
    sheet: { width: 1000, height: 1250 },
    slots: grid(2, 2, { x: 28, y: 28, width: 460, height: 506, gap: 24 }),
    mark: { x: 470, y: 1076, size: 60 },
    caption: { x: 500, y: 1166, size: 50, maxWidth: 920 },
    date: { x: 500, y: 1214, size: 28, maxWidth: 920 },
    preview: 250,
    print: { width: 4, height: 5 },
  },
  {
    id: 'polaroid',
    name: 'Single polaroid',
    sheet: { width: 800, height: 960 },
    slots: [{ x: 44, y: 44, width: 712, height: 712 }],
    mark: { x: 374, y: 766, size: 52 },
    caption: { x: 400, y: 856, size: 52, maxWidth: 700 },
    date: { x: 400, y: 912, size: 28, maxWidth: 700 },
    preview: 250,
    print: { width: 3.5, height: 4.2 },
  },
  {
    id: 'story',
    name: '9:16 story',
    sheet: { width: 720, height: 1280 },
    slots: column(2, { x: 28, y: 28, width: 664, height: 516, gap: 20 }),
    mark: { x: 331, y: 1090, size: 58 },
    caption: { x: 360, y: 1180, size: 50, maxWidth: 650 },
    date: { x: 360, y: 1230, size: 28, maxWidth: 650 },
    preview: 200,
    print: { width: 2.25, height: 4 },
  },
];

export const defaultLayout = layouts[0];
export const findLayout = id => layouts.find(layout => layout.id === id) ?? defaultLayout;

// The size a source is stored at: no side longer than the limit, never upscaled.
export function sourceSize(width, height, limit = sourceLimit) {
  const ratio = Math.min(1, limit / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

// The centred part of a source that covers a target of another shape.
export function coverRect(sourceWidth, sourceHeight, width, height) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  return { x: (sourceWidth - cropWidth) / 2, y: (sourceHeight - cropHeight) / 2, width: cropWidth, height: cropHeight };
}

// Where the crop sits in the source. crop.x and crop.y run from -1 to 1 across the spare room.
export function cropBox(source, crop, frame) {
  const scale = Math.max(frame.width / source.width, frame.height / source.height) * crop.zoom;
  const width = frame.width / scale;
  const height = frame.height / scale;
  const slackX = source.width - width;
  const slackY = source.height - height;
  return { scale, width, height, slackX, slackY, x: slackX / 2 * (1 + crop.x), y: slackY / 2 * (1 + crop.y) };
}

// The crop position after dragging the picture by a distance given in sheet units.
export function panCrop(source, crop, frame, from, dx, dy) {
  const box = cropBox(source, crop, frame);
  const shift = (start, distance, slack) =>
    slack > 0.5 ? clamp(start - distance / box.scale / (slack / 2), -1, 1) : 0;
  return { x: shift(from.x, dx, box.slackX), y: shift(from.y, dy, box.slackY) };
}

// Keeps a rotated square item wholly on the sheet.
export function clampToSheet(sheet, { size, angle }, x, y) {
  const radians = angle * Math.PI / 180;
  const half = size * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians))) / 2;
  return { x: clamp(x, half, sheet.width - half), y: clamp(y, half, sheet.height - half) };
}

// Where the nth freshly added sticker lands: down the two sides of the sheet in turn.
export function stickerSpot(sheet, position) {
  return {
    x: sheet.width * (position % 2 ? 0.833 : 0.175),
    y: sheet.height * (0.23 + (position % 9) * 0.063),
  };
}

// Keeps an item on the sheet: all of a sticker, and at least the middle of a line of text.
export function placeItem(sheet, item, x, y) {
  if (item.kind === 'text') return { x: clamp(x, 0, sheet.width), y: clamp(y, 0, sheet.height) };
  return clampToSheet(sheet, item, x, y);
}

export const itemLimits = { sticker: [45, 240], text: [20, 220] };

// Carries stickers and text from one sheet to another, keeping their relative place and
// keeping them on the new sheet.
export function moveStickers(stickers, from, to) {
  return stickers.map(sticker => {
    const size = sticker.kind === 'text' ? sticker.size
      : Math.min(sticker.size, Math.floor(Math.min(to.width, to.height) * 0.6));
    const moved = { ...sticker, size };
    return { ...moved, ...placeItem(to, moved, sticker.x * to.width / from.width, sticker.y * to.height / from.height) };
  });
}

// Doodle strokes follow the sheet the same way.
export function moveStrokes(strokes, from, to) {
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  return strokes.map(stroke => ({
    ...stroke,
    width: Math.max(1, stroke.width * Math.min(scaleX, scaleY)),
    points: stroke.points.map((value, index) => value * (index % 2 ? scaleY : scaleX)),
  }));
}

// The distance and direction between two touch points, and what a pinch has done since
// it started: how much it has spread and how far it has turned (degrees).
export function pinchState(a, b) {
  return { distance: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
}

export function pinchChange(start, now) {
  let turn = now.angle - start.angle;
  if (turn > 180) turn -= 360;
  if (turn < -180) turn += 360;
  return { scale: start.distance > 0 ? now.distance / start.distance : 1, turn };
}

export function normalAngle(angle) {
  let value = Math.round(angle) % 360;
  if (value > 180) value -= 360;
  if (value < -180) value += 360;
  return value;
}
