import { newCanvas } from './canvas.js';

const baseColors = {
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
  b: '#89badf',
  c: '#ac6e52',
  t: '#ffe0aa',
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
  copy: [
    '...ooooooo.', '...owwwwwo.', '.ooooooowo.', '.owwwwowoo.',
    '.owwwwowwo.', '.owwwwoooo.', '.owwwwo....', '.owwwwo....',
    '.oooooo....',
  ],
  undo: [
    '...o.......', '..oo.......', '.ooooooo...', 'ooooooooo..', '.oooo..ooo.',
    '..oo....oo.', '...o....oo.', '.......ooo.', '....ooooo..', '....oooo...',
  ],
  share: [
    '.......oo..', '......oooo.', '....oo.oo..', '..oo.......', 'oooo.......',
    'oooo.......', '..oo.......', '....oo.oo..', '......oooo.', '.......oo..',
  ],
  text: [
    'ooooooooo', 'ooooooooo', 'o..ooo..o', '...ooo...', '...ooo...',
    '...ooo...', '...ooo...', '...ooo...', '..ooooo..',
  ],
  pen: [
    '.......oo.', '......oooo', '.....ooooo', '....ooooo.', '...ooooo..',
    '..ooooo...', '.ooooo....', 'o.ooo.....', 'oo.o......', 'ooo.......',
  ],
  sound: [
    '....o......', '...oo..o...', 'oooo.o..o..', 'oooo..o.o..',
    'oooo..o.o..', 'oooo.o..o..', '...oo..o...', '....o......',
  ],
  mute: [
    '....o......', '...oo......', 'oooo..o...o', 'oooo...o.o.',
    'oooo....o..', 'oooo...o.o.', '...oo.o...o', '....o......',
  ],
  timer: [
    '..ooooo..', '.o..o..o.', 'o...o...o', 'o...o...o', 'o...ooo.o',
    'o.......o', 'o.......o', '.o.....o.', '..ooooo..',
  ],
  flip: [
    '....ooooo..', '..oo....o.o', '.o......ooo', 'o........o.', 'o..........',
    '..........o', '.o........o', 'ooo......o.', 'o.o....oo..', '..ooooo....',
  ],
  strawberry: [
    '....ggg....', '.gg.gmg.gg.', 'ogmggmggmgo', 'orrrrrrrrro',
    'opryrryrpro', 'orppryrrrro', '.orrrryrro.', '.orryrrrro.',
    '..orrrrro..', '...ooooo...',
  ],
  cupcake: [
    '....oro....', '....oro....', '..oopoo....', '.opppppo...',
    'opwpppppo..', 'opppappppo.', '.ooooooooo.', '.ocycycyo..',
    '..ocycyo...', '..oooooo...',
  ],
  donut: [
    '..ooooooo..', '.oppappppo.', 'opwppppwppo', 'oppaoooppao',
    'oppo...oppo', 'oppo...oppo', 'opppooopppo', 'ocaappappco',
    '.occccccco.', '..ooooooo..',
  ],
  icecream: [
    '...ooooo...', '..opppppo..', '.opwpppppo.', '.opppppaoo.',
    '...oytyo...', '...otcyo...', '....oyoto..', '....otco...',
    '.....oyo...', '.....oo....',
  ],
  candy: [
    'o.........o', 'oaoooooooao', 'oapopppopao', '.oopwppoo.',
    'oapopppopao', 'oaoooooooao', 'o.........o',
  ],
  milk: [
    '...oooooo..', '..owwwwooo.', '..ooooooao.', '..owwwwopo.', '..owppwopo.',
    '..owppwopo.', '..owwwwopo.', '..ollllopo.', '..oppppooo.', '..oooooo...',
  ],
  boba: [
    '......ooo..', '.....ov....', '..ooovooo..', '.owwwwwwwo.',
    '..occccco..', '..otctcto..', '..otootoo..', '...otcto...', '...ooooo...',
  ],
  kitten: [
    '.oo.....oo.', '.opo...opo.', '.ocoooooco.', 'occccccccco',
    'ocotccotcco', 'ocotccotcco', 'opcctoccppo', 'occtttttcco',
    '.occccccco.', '..ooooooo..',
  ],
  frog: [
    '.ooo...ooo.', 'omwoo.oowmo', 'omowooowomo', 'ommmmmmmmmo',
    'ompmmmmmpmo', 'ommmooommmo', '.ommmmmmmo.',
    '..ooooooo..',
  ],
  duck: [
    '..oooo.....', '.oyyyyo....', '.oyoyyoco..', '.oyyyyccco.', '..oyyooo...',
    '.oyyyyyyoo.', 'oytyyyyyyyo', 'oyttyyyyyyo', '.ooooooooo.',
  ],
  bear: [
    '.ooo...ooo.', 'occco.occco', 'occoooocco', '.occccccco.',
    'occoccoccoo', 'ocpctttcpoo', 'occctotccoo', '.occccccco.', '..ooooooo..',
  ],
  chick: [
    '....oo.....', '...oyyo....', '..oyyyyo...', '.oyyyyyyo..', '.oyoyoyyo..',
    'ooyycyyyoo.', 'oyyyyyyyyyo', '.oyyyyyyyo.', '..ooooooo..',
  ],
  puppy: [
    'ooo.....ooo', 'occooooocco', 'occotttocco', 'occooooccco',
    'octottotcco', '.otttotcto.', '.otttpoto..', '..ooooooo..',
  ],
  ghost: [
    '...ooooo...', '..owwwwwo..', '.owwwwwwwo.', '.owowwowwo.', 'owwpwwpwwwo',
    'owwwwowwwwo', 'owwwwwwwwwo', 'owowwowwowo', 'oo.oo.oo.oo',
  ],
  crown: [
    'o....o....o', 'oyo.oyo.oyo', 'oyoooyoooyo', 'oyypyyypyyo',
    '.oyyyyyyyo.', '.oytytytyo.', '.ooooooooo.',
  ],
  balloon: [
    '...ooooo...', '..opppppo..', '.opwpppppo.', '.opwpppppo.', '.opppppppo.',
    '..orpppro..', '...ooooo...', '....oro....', '.......o...', '.....oo....',
  ],
  butterfly: [
    'oo.......oo', 'opoo...oopo', 'opppooopppo', 'ovpppopppvo',
    '.ovppopvvo.', '..ovvovvo..', '.ovvpopvvo.', '.ovvo.ovvo.', '..oo...oo..',
  ],
  rainbow: [
    '...ooooo...', '..orrrrro..', '.oryyyyyro.', 'orymmmmmyro', 'orymbbbmyro',
    'orymbobmyro', 'orymo.omyro', '.oooo.oooo.',
  ],
  moon: [
    '....ooooo..', '...oyyyoo..', '..oyyyo....', '.oyyyo.....', '.oyyyo.....',
    '.oyyyyo....', '.oyyyyyoooo', '..oyyyyyyyo', '...oyyyyyo.', '....ooooo..',
  ],
  music: [
    '......oooo.', '.....ovvvo.', '.....ovooo.', '.....oo..o.', '.....o...o.',
    '.....o...o.', '..oooo.ooo.', '.ovvovovvo.', '.oooo.ooo..',
  ],
  gift: [
    '..ooo.ooo..', '..opooopo..', '...opopo...', '.ooooooooo.',
    '.oyyypyyyo.', '.ooooooooo.', '..orrprro..', '..orrprro..',
    '..ooooooo..',
  ],
};

// Theme packs bring their own colours. Their sprites are named "<pack>:<id>".
const palettes = {};
export const spriteLabels = {};

export function registerPack(prefix, pack) {
  for (const [id, { label, rows }] of Object.entries(pack.sprites)) {
    const key = `${prefix}:${id}`;
    sprites[key] = rows;
    palettes[key] = pack.palette;
    spriteLabels[key] = label;
  }
}

export function drawSprite(context, sprite, x, y, size) {
  const rows = sprites[sprite];
  if (!rows) return;
  const colors = palettes[sprite] ?? baseColors;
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
  const canvas = newCanvas(36, 36);
  canvas.setAttribute('aria-hidden', 'true');
  drawSprite(canvas.getContext('2d'), sprite, 0, 0, canvas.width);
  return canvas;
}
