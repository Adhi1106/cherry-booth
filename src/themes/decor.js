import { drawSprite } from '../sprites.js';

// Paper patterns and frame decoration. Everything here is drawn in sheet units and is
// deterministic, so the preview and the export always match.

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(value ^ (value >>> 15), value | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function roundedRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

const patterns = {
  check(context, { width, height }, { color, size, alpha }) {
    context.fillStyle = color;
    context.globalAlpha = alpha;
    for (let x = 0; x < width; x += size * 2) context.fillRect(x, 0, size, height);
    for (let y = 0; y < height; y += size * 2) context.fillRect(0, y, width, size);
  },
  dots(context, { width, height }, { colors, size }) {
    let index = 0;
    for (let y = size / 2, row = 0; y < height; y += size, row += 1) {
      for (let x = (row % 2 ? size : size / 2); x < width; x += size) {
        context.fillStyle = colors[index++ % colors.length];
        context.beginPath();
        context.arc(x, y, size * 0.13, 0, Math.PI * 2);
        context.fill();
      }
    }
  },
  speckle(context, { width, height }, { color, alpha }) {
    const random = seeded(width * 31 + height);
    context.fillStyle = color;
    const count = Math.round(width * height / 260);
    for (let index = 0; index < count; index += 1) {
      context.globalAlpha = alpha * (0.4 + random() * 1.6);
      const size = 1 + Math.floor(random() * 3);
      context.fillRect(random() * width, random() * height, size, size);
    }
  },
  chrome(context, { width, height }) {
    const gradient = context.createLinearGradient(0, 0, width, height);
    for (const [stop, color] of [[0, '#f4f5fa'], [0.22, '#bfc4d4'], [0.45, '#eef0f6'], [0.62, '#a9afc3'], [0.82, '#e6e8f1'], [1, '#c5c9d8']]) {
      gradient.addColorStop(stop, color);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  },
  sunset(context, { width, height }, { colors, grid }) {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = grid;
    context.globalAlpha = 0.22;
    context.lineWidth = 2;
    context.beginPath();
    for (let x = 0; x <= width; x += 60) {
      context.moveTo(x, 0);
      context.lineTo(x, height * 0.62);
    }
    for (let y = 0; y <= height * 0.62; y += 60) {
      context.moveTo(0, y);
      context.lineTo(width, y);
    }
    context.stroke();
  },
};

export function paintPaper(context, sheet, paper) {
  context.fillStyle = paper.color;
  context.fillRect(0, 0, sheet.width, sheet.height);
  if (!paper.pattern) return;
  context.save();
  patterns[paper.pattern.type]?.(context, sheet, paper.pattern);
  context.restore();
}

// Clips to a slot's shape. Call inside save()/restore().
export function clipSlot(context, slot, frame) {
  if (!frame.radius) return;
  roundedRect(context, slot.x, slot.y, slot.width, slot.height, frame.radius);
  context.clip();
}

function sheetBorder(context, { width, height }, { color, width: line, inset, radius, double }) {
  context.strokeStyle = color;
  context.lineWidth = line;
  for (const gap of double ? [inset, inset + double] : [inset]) {
    roundedRect(context, gap, gap, width - gap * 2, height - gap * 2, radius);
    context.stroke();
  }
}

function scallops(context, { width, height }, color) {
  context.fillStyle = color;
  const radius = 11;
  const edge = (length, place) => {
    const count = Math.round(length / (radius * 2));
    const step = length / count;
    for (let index = 0; index < count; index += 1) place(step * (index + 0.5));
  };
  const dot = (x, y) => {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  };
  edge(width, x => { dot(x, 0); dot(x, height); });
  edge(height, y => { dot(0, y); dot(width, y); });
}

function sprockets(context, { width, height }, color) {
  context.fillStyle = color;
  const hole = { width: 12, height: 17 };
  const count = Math.floor(height / 44);
  const step = height / count;
  for (let index = 0; index < count; index += 1) {
    const y = step * (index + 0.5) - hole.height / 2;
    for (const x of [7, width - 7 - hole.width]) {
      roundedRect(context, x, y, hole.width, hole.height, 3);
      context.fill();
    }
  }
}

function stitches(context, { width, height }, color) {
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.setLineDash([12, 9]);
  context.lineCap = 'round';
  roundedRect(context, 12, 12, width - 24, height - 24, 10);
  context.stroke();
}

// A ragged strip of another colour along the top and bottom, as if the sheet was torn.
function tornEdges(context, { width, height }, color) {
  const random = seeded(width + height * 7);
  context.fillStyle = color;
  for (const [edge, direction] of [[0, 1], [height, -1]]) {
    context.beginPath();
    context.moveTo(0, edge);
    for (let x = 0; x <= width; x += 9) context.lineTo(x, edge + direction * (3 + random() * 11));
    context.lineTo(width, edge);
    context.closePath();
    context.fill();
  }
}

function tape(context, slots, color) {
  const random = seeded(slots.length * 97);
  context.fillStyle = color;
  for (const slot of slots) {
    for (const [x, y, turn] of [[slot.x + 46, slot.y + 2, -0.5], [slot.x + slot.width - 46, slot.y + slot.height - 2, -0.42]]) {
      context.save();
      context.translate(x, y);
      context.rotate(turn + (random() - 0.5) * 0.3);
      context.fillRect(-48, -13, 96, 26);
      context.restore();
    }
  }
}

function cornerSprites(context, { width, height }, sprite) {
  const size = 46;
  for (const [x, y] of [[4, 4], [width - size - 4, 4], [4, height - size - 4], [width - size - 4, height - size - 4]]) {
    drawSprite(context, sprite, x, y, size);
  }
}

// Decoration that sits on the paper, under the photos.
export function paintFrameUnder(context, layout, frame) {
  const { sheet } = layout;
  context.save();
  if (frame.scallop) scallops(context, sheet, frame.scallop);
  if (frame.sprockets) sprockets(context, sheet, frame.sprockets);
  if (frame.stitch) stitches(context, sheet, frame.stitch);
  if (frame.sheetBorder) sheetBorder(context, sheet, frame.sheetBorder);
  if (frame.torn) tornEdges(context, sheet, frame.torn);
  context.restore();
}

// Decoration that sits over the photos: their borders, tape, corner pieces, footer row.
export function paintFrameOver(context, layout, frame) {
  const { sheet, slots, mark } = layout;
  context.save();
  if (frame.photoBorder) {
    const { color, width } = frame.photoBorder;
    context.strokeStyle = color;
    context.lineWidth = width;
    if (frame.glow) {
      context.shadowColor = frame.glow;
      context.shadowBlur = 14;
    }
    for (const slot of slots) {
      roundedRect(context, slot.x + width / 2, slot.y + width / 2, slot.width - width, slot.height - width,
        Math.max(0, (frame.radius ?? 0) - width / 2));
      context.stroke();
    }
    context.shadowBlur = 0;
  }
  if (frame.tape) tape(context, slots, frame.tape);
  if (frame.corners) cornerSprites(context, sheet, frame.corners);
  if (frame.footerRow) {
    const size = mark.size * 0.8;
    const y = mark.y + mark.size * 0.1;
    frame.footerRow.forEach((sprite, index) => {
      const offset = (index ? 1 : -1) * mark.size * 1.5;
      drawSprite(context, sprite, mark.x + mark.size / 2 + offset - size / 2, y, size);
    });
  }
  context.restore();
}

// The film look prints the date into the corner of the last photo, like a camera's date back.
export function paintDateStamp(context, slot, date, color, fontFamily) {
  const two = value => String(value).padStart(2, '0');
  const text = `'${two(date.getFullYear() % 100)} ${two(date.getMonth() + 1)} ${two(date.getDate())}`;
  context.save();
  context.font = `700 ${Math.round(slot.height * 0.09)}px ${fontFamily}, monospace`;
  context.textAlign = 'right';
  context.textBaseline = 'alphabetic';
  context.shadowColor = color;
  context.shadowBlur = 8;
  context.fillStyle = color;
  context.fillText(text, slot.x + slot.width - 18, slot.y + slot.height - 16);
  context.restore();
}
