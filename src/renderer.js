import { makeLook, paintPhoto } from './filters.js';
import { drawSprite, sprites } from './sprites.js';
import { clipSlot, paintDateStamp, paintFrameOver, paintFrameUnder, paintPaper } from './themes/decor.js';
import { findFont, findFrame } from './themes/index.js';

const dateFormat = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
export const formatDate = date => dateFormat.format(date);

export function drawSticker(context, sticker) {
  if (!sprites[sticker.type]) return;
  context.save();
  context.translate(sticker.x, sticker.y);
  context.rotate(sticker.angle * Math.PI / 180);
  drawSprite(context, sticker.type, -sticker.size / 2, -sticker.size / 2, sticker.size);
  context.restore();
}

// Draws the whole strip. The preview and the export share this path; only the hints inside
// empty frames are left out of an export.
export function renderStrip(canvas, model, { exporting = false } = {}) {
  const { layout, photos, paper, filter, caption, showDate, takenAt, stickers } = model;
  const frame = model.frame ?? findFrame();
  const font = model.font ?? findFont();
  const look = makeLook(filter, model.effects);
  const { sheet } = layout;
  const context = canvas.getContext('2d');
  context.save();
  context.scale(canvas.width / sheet.width, canvas.height / sheet.height);
  context.imageSmoothingQuality = 'high';
  paintPaper(context, sheet, paper);
  paintFrameUnder(context, layout, frame);

  layout.slots.forEach((slot, index) => {
    context.save();
    clipSlot(context, slot, frame);
    if (photos[index]) {
      paintPhoto(context, photos[index].canvas, slot.x, slot.y, look, slot.width, slot.height);
    } else {
      context.fillStyle = paper.matte;
      context.fillRect(slot.x, slot.y, slot.width, slot.height);
    }
    context.restore();
    if (photos[index] || exporting) return;
    context.save();
    context.globalAlpha = 0.37;
    context.strokeStyle = '#9e5e7f';
    context.lineWidth = 4;
    context.setLineDash([12, 10]);
    context.strokeRect(slot.x + 11, slot.y + 11, slot.width - 22, slot.height - 22);
    drawSprite(context, 'camera', slot.x + slot.width / 2 - 44, slot.y + slot.height / 2 - 44, 88);
    context.restore();
  });

  const { mark, caption: captionAt, date: dateAt } = layout;
  paintFrameOver(context, layout, frame);
  if (frame.mark) drawSprite(context, frame.mark, mark.x, mark.y, mark.size);
  if (!model.plain) {
    context.fillStyle = paper.ink ?? '#843b61';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `${font.weight} ${Math.round(captionAt.size * font.scale)}px ${font.family}, Pixelify, monospace`;
    context.fillText(caption.trim() || 'cherry booth', captionAt.x, captionAt.y, captionAt.maxWidth);
    const lastPhoto = Math.min(photos.length, layout.slots.length) - 1;
    if (showDate && takenAt && frame.dateStamp && lastPhoto >= 0) {
      paintDateStamp(context, layout.slots[lastPhoto], takenAt, frame.dateStamp, font.family);
    } else if (showDate && takenAt) {
      context.font = `700 ${dateAt.size}px "DM Sans", sans-serif`;
      context.fillText(formatDate(takenAt), dateAt.x, dateAt.y, dateAt.maxWidth);
    }
  }

  for (const sticker of stickers) drawSticker(context, sticker);
  context.restore();
}
