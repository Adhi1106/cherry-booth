import { themeCollections, themePapers } from './themes/index.js';

export const poseIdeas = {
  Cute: [
    'Make a tiny finger heart!', 'Blow a kiss!', 'Cup your face like a flower!', 'Give us a little wink!',
    'Double peace signs!', 'Make a big heart above your head!', 'Do the sweetest little pout!',
  ],
  Sassy: [
    'Give your best side-eye!', 'Channel a magazine cover!', 'Raise one eyebrow!',
    'Look scandalized!', 'Serve a dramatic hair flip!', 'Give us an over-the-shoulder stare!',
    'Tilt your chin and smirk!',
  ],
  Goofy: [
    'Make the weirdest face you can!', 'Puff up your cheeks!', 'Pretend you’ve seen a ghost!',
    'Do the world’s worst wink!', 'Make a fake mustache with your finger!',
    'Give a wildly dramatic thumbs-up!', 'Try to make your nose disappear!',
  ],
  Chill: [
    'Rest your chin on your hand!', 'Look off into the distance!', 'Close your eyes and smile!',
    'Lean in like it’s a candid!', 'Do a slow little peace sign!', 'Give a soft half-smile!',
    'Drop your shoulders and look up!',
  ],
};

export const papers = [
  { name: 'Vanilla', color: '#fffaf4', matte: '#f4e8e6' },
  { name: 'Strawberry', color: '#ffd6e9', matte: '#f4bfd8' },
  { name: 'Lavender', color: '#e8ddff', matte: '#dacef1' },
  { name: 'Buttercream', color: '#ffe9b1', matte: '#f4da9d' },
  { name: 'Mint', color: '#def3df', matte: '#c6e6c9' },
  { name: 'Cherry', color: '#9f2552', matte: '#c35278', ink: '#fff5f8' },
  ...themePapers,
];

export const stickerCollections = {
  Faves: [
    ['cherries', 'Cherries'], ['heart', 'Heart'], ['bow', 'Bow'], ['sparkles', 'Sparkles'],
    ['flower', 'Flower'], ['star', 'Star'], ['bunny', 'Bunny'],
  ],
  Treats: [
    ['strawberry', 'Strawberry'], ['cupcake', 'Cupcake'], ['donut', 'Donut'], ['icecream', 'Ice cream'],
    ['candy', 'Candy'], ['milk', 'Strawberry milk'], ['boba', 'Boba'],
  ],
  Critters: [
    ['kitten', 'Kitten'], ['frog', 'Frog'], ['duck', 'Duck'], ['bear', 'Bear'],
    ['chick', 'Chick'], ['puppy', 'Puppy'], ['ghost', 'Ghost'],
  ],
  Party: [
    ['crown', 'Crown'], ['balloon', 'Balloon'], ['butterfly', 'Butterfly'], ['rainbow', 'Rainbow'],
    ['moon', 'Moon'], ['music', 'Music note'], ['gift', 'Gift'],
  ],
  ...themeCollections,
};

export function choose(items, count, random = Math.random) {
  const pool = [...items];
  return Array.from({ length: Math.min(count, pool.length) },
    () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
}

// Pose prompts for a run of shots, avoiding the ones used last time while enough remain.
export function pickPoses(vibe, count, recent = [], random = Math.random) {
  const fresh = prompts => {
    const unused = prompts.filter(prompt => !recent.includes(prompt));
    return unused.length ? unused : prompts;
  };
  const groups = Object.values(poseIdeas);
  if (vibe !== 'Mixed vibe' && poseIdeas[vibe]) {
    const unused = fresh(poseIdeas[vibe]);
    const pool = unused.length >= count ? unused : poseIdeas[vibe];
    const picked = choose(pool, count, random);
    while (picked.length < count) picked.push(...choose(pool, count - picked.length, random));
    return picked;
  }
  const picked = [];
  while (picked.length < count) {
    for (const prompts of choose(groups, Math.min(groups.length, count - picked.length), random)) {
      const options = fresh(prompts).filter(prompt => !picked.includes(prompt));
      picked.push(choose(options.length ? options : prompts, 1, random)[0]);
    }
  }
  return picked;
}
