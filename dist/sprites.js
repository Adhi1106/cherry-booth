const colors = {
  o: '#68344e',
  r: '#d83668',
  p: '#f77aa9',
  a: '#f9a3c5',
  l: '#ffcfdf',
  w: '#fff6fa',
  g: '#518054',
  m: '#9ebf79',
  y: '#ffdb83',
  v: '#b992cf',
};

export const sprites = {
  cherries: [
    '.......ggm..', '......gmmmg.', '.....gg..gg.', '....g....g..',
    '...g.....g..', '..oooo..ooo.', '.opporoorpro', 'opwprorwprao',
    'oprraorrrrao', '.orrr.orrro.', '..oo...ooo..',
  ],
  heart: [
    '.ooo...ooo.', 'opppo.opppo', 'oplppopplpo', 'opppppppppo',
    '.orpppppro.', '..orpppro..', '...orrro...', '....oro....', '.....o.....',
  ],
  bow: [
    'oo.......oo', 'opo.....opo', 'oppo...oppo', 'oppaoooappo',
    'oppporopppo', 'oaaoooaoaao', '.oo.o.o.oo.', '...op.op...', '..ooo.ooo..',
  ],
  sparkles: [
    '....o.......', '....p.......', '...apa....o.', 'oopywypo..p.',
    '...apa..pwyp', '....p.....p.', '....o.....o.', '.........p..',
    '.p......pwp.', 'pyp......p..', '.p..........',
  ],
  flower: [
    '....ooo....', '...opwpo...', '.oooawaooo.', 'oppaoyoappo',
    'opwoyyyoapo', 'oaaoywyoawo', '.oooayaooo.', '...opapo...', '....ooo....',
  ],
  star: [
    '.....o.....', '....oyo....', '....oyo....', '.oooyyyooo.',
    'oyyywywyyyo', '.oyyyyyyyo.', '..oyayayo..', '..oyoooyo..', '..oo...oo..',
  ],
  bunny: [
    '..oo...oo..', '.owlo.olwo.', '.owlo.olwo.', '.owlo.olwo.',
    '.owwoowwwo.', 'owwwwwwwwwo', 'owowwwwowwo', 'opwwowwwwpo',
    'owwppppwwwo', '.owwwwwwwo.', '..ooooooo..',
  ],
  camera: [
    '...ooo.....', '...opoooo..', '.oooopoooo.', 'opppppppppo',
    'oppooopwppo', 'opoawoppppo', 'opoaopppppo', 'opppppppppo', '.ooooooooo.',
  ],
  help: [
    '..ooooo..', '.oo...oo.', 'oo.....oo', '......oo.', '....ooo..',
    '...oo....', '...oo....', '.........', '...oo....',
  ],
  play: [
    '.o.......', '.oo......', '.ooo.....', '.oyoo....', '.oyyoo...',
    '.oyyyoo..', '.oyyoo...', '.oyoo....', '.ooo.....', '.oo......', '.o.......',
  ],
  upload: [
    '.....o.....', '....ooo....', '...ooooo...', '..oo.o.oo..', '.....o.....',
    '.....o.....', '.....o.....', 'o.........o', 'o.........o', 'ooooooooooo',
  ],
  download: [
    '.....o.....', '.....o.....', '.....o.....', '..oo.o.oo..', '...ooooo...',
    '....ooo....', '.....o.....', 'o.........o', 'o.........o', 'ooooooooooo',
  ],
  print: [
    '...ooooo...', '...owwwo...', '...owwwo...', '.ooooooooo.',
    'owaaaaaaawo', 'owaaaaaaywo', 'owooooooowo', '.oowwwwwoo.',
    '..owooowo..', '..ooooooo..',
  ],
  strip: [
    '..ooooooo..', '..owwwwwo..', '..owpppwo..', '..owpppwo..',
    '..owwwwwo..', '..owpppwo..', '..owpppwo..', '..owwwwwo..',
    '..owpppwo..', '..owpppwo..', '..owwwwwo..', '..ooooooo..',
  ],
  paper: [
    '..oooooo...', '..owwwwwo..', '..owwwowoo.', '..owwwooo..',
    '..owwawwo..', '..owaaawo..', '..owwawwo..',
    '..owwwwwo..', '..ooooooo..',
  ],
  close: [
    'oo.....oo', '.oo...oo.', '..oo.oo..', '...ooo...', '....o....',
    '...ooo...', '..oo.oo..', '.oo...oo.', 'oo.....oo',
  ],
  rotate: [
    'ooo........', 'oooo.ooo...', 'oooooo..oo.', 'oooo.....oo',
    'oooo......o', 'oo.oo.....o', '..........o', '.oo......oo',
    '..oo....oo.', '....oooo...',
  ],
};

export function drawSprite(context, sprite, x, y, size) {
  const rows = sprites[sprite];
  const columns = Math.max(...rows.map(row => row.length));
  const unit = size / Math.max(rows.length, columns);
  const left = x + (size - columns * unit) / 2;
  const top = y + (size - rows.length * unit) / 2;

  rows.forEach((row, rowIndex) => {
    Array.from(row).forEach((pixel, columnIndex) => {
      if (colors[pixel]) {
        context.fillStyle = colors[pixel];
        const x0 = Math.round(left + columnIndex * unit);
        const y0 = Math.round(top + rowIndex * unit);
        const x1 = Math.round(left + (columnIndex + 1) * unit);
        const y1 = Math.round(top + (rowIndex + 1) * unit);
        context.fillRect(x0, y0, x1 - x0, y1 - y0);
      }
    });
  });
}

export function spriteCanvas(sprite) {
  const canvas = document.createElement('canvas');
  canvas.width = 36;
  canvas.height = 36;
  canvas.setAttribute('aria-hidden', 'true');
  drawSprite(canvas.getContext('2d'), sprite, 0, 0, canvas.width);
  return canvas;
}
