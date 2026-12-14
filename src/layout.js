// All strip geometry is in sheet units. The preview canvas is 1x; exports are photoScale x.
export const photoScale = 2;
export const sourceLimit = 1400;

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function column(count, { x, y, width, height, gap }) {
  return Array.from({ length: count }, (_, index) => ({ x, y: y + index * (height + gap), width, height }));
}

export const layouts = [
  {
    id: 'strip3',
    name: '3-photo strip',
    sheet: { width: 600, height: 1350 },
    slots: column(3, { x: 26, y: 26, width: 548, height: 366, gap: 24 }),
    mark: { x: 270, y: 1184, size: 60 },
    caption: { x: 300, y: 1272, size: 47, maxWidth: 540 },
    date: { x: 300, y: 1316, size: 27, maxWidth: 540 },
    print: { width: 2, height: 4.5 },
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
