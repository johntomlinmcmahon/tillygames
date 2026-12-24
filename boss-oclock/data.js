// Boss O'Clock (first called Fort Friends; save data and room ids keep that name so coins and rooms still work): everything that can be tuned. Lists are sent between players by position, so only ever add to the end.
const DATA = (() => {
  const WORLDS = [
    { key: 'meadow', say: 'Sunny meadow', hp: 1, spd: 1, pool: [['slime'], ['slime', 'bat'], ['slime', 'bat', 'mush'], ['slime', 'mush', 'crab'], ['slime', 'mush'], ['bat', 'crab', 'mush'], ['slime', 'crab', 'beetle'], ['bat', 'mush', 'spider'], ['crab', 'beetle', 'spider'], ['slime', 'bat', 'mush']], boss: ['slime', 'bat', 'crab', 'spider', 'mush'] },
    { key: 'snow', say: 'Snowy land', hp: 1.7, spd: 1.07, pool: [['slime', 'crab'], ['slime', 'ghost'], ['crab', 'ghost', 'bat'], ['slime', 'beetle'], ['ghost', 'bat'], ['crab', 'spider', 'ghost'], ['beetle', 'bat'], ['imp', 'slime', 'crab'], ['spider', 'ghost', 'imp'], ['slime', 'crab', 'bat']], boss: ['crab', 'slime', 'beetle', 'imp', 'ghost'] },
    { key: 'lava', say: 'Lava mountain', hp: 2.5, spd: 1.13, pool: [['slime', 'spider'], ['mush', 'bat'], ['imp', 'spider'], ['beetle', 'bat', 'slime'], ['spider', 'slime'], ['imp', 'crab', 'ghost'], ['beetle', 'spider'], ['imp', 'ghost', 'bat'], ['beetle', 'imp', 'spider'], ['slime', 'spider', 'bat']], boss: ['spider', 'mush', 'imp', 'ghost', 'beetle'] },
  ];
  const FOES = {           // hp, speed, size, stars dropped
    slime: { hp: 10, spd: 1.25, r: .42, xp: 1 }, bat: { hp: 7, spd: 1.9, r: .36, xp: 1, fly: 1 }, mush: { hp: 22, spd: 1.05, r: .45, xp: 2 }, crab: { hp: 16, spd: 1.55, r: .45, xp: 2 },
    beetle: { hp: 48, spd: .85, r: .52, xp: 4 }, ghost: { hp: 18, spd: 1.25, r: .42, xp: 2, thru: 1 }, spider: { hp: 15, spd: 2.15, r: .45, xp: 2 }, imp: { hp: 18, spd: 1.1, r: .4, xp: 3, shoot: 1 }, nest: { hp: 60, spd: 0, r: 1, xp: 8 },
  };
  const FOE = Object.keys(FOES);
  // Eight weapons sit in a ring. Two neighbours that both reach the top level fuse into one super weapon.
  const WEAPONS = {
    sword: { say: 'Sword' }, fire: { say: 'Fire ball' }, bomb: { say: 'Bomb' }, boom: { say: 'Boomerang' }, ice: { say: 'Snow ball' }, zap: { say: 'Lightning' }, orbit: { say: 'Spinning axes' }, bow: { say: 'Bow and arrow' },
    blaze: { say: 'Fire sword!', of: ['sword', 'fire'] }, volcano: { say: 'Volcano!', of: ['fire', 'bomb'] }, kaboom: { say: 'Boom boom boomerang!', of: ['bomb', 'boom'] }, blizzard: { say: 'Ice flyers!', of: ['boom', 'ice'] },
    storm: { say: 'Ice storm!', of: ['ice', 'zap'] }, ring: { say: 'Lightning ring!', of: ['zap', 'orbit'] }, stars: { say: 'Star wheel!', of: ['orbit', 'bow'] }, swords: { say: 'Flying swords!', of: ['bow', 'sword'] },
  };
  const WEP = Object.keys(WEAPONS), BASE = WEP.slice(0, 8), SUPER = WEP.slice(8);
  const fuse = (a, b) => SUPER.find(s => WEAPONS[s].of.includes(a) && WEAPONS[s].of.includes(b) && a !== b);
  const GEAR = { boots: 'Faster feet', heart: 'More hearts', magnet: 'Star magnet', glove: 'Faster weapons', muscle: 'Stronger weapons', big: 'Bigger weapons' }, GEA = Object.keys(GEAR);
  const HEROES = [
    { key: 'fox', say: 'Fox. Starts with a sword', w: 'sword', cost: 0 }, { key: 'bunny', say: 'Bunny. Starts with a bow', w: 'bow', cost: 0 }, { key: 'penguin', say: 'Penguin. Starts with snow balls', w: 'ice', cost: 0 }, { key: 'dragon', say: 'Dragon. Starts with fire', w: 'fire', cost: 0 },
    { key: 'cat', say: 'Cat. Starts with spinning axes', w: 'orbit', cost: 40 }, { key: 'frog', say: 'Frog. Starts with a boomerang', w: 'boom', cost: 40 }, { key: 'robot', say: 'Robot. Starts with lightning', w: 'zap', cost: 60 }, { key: 'bear', say: 'Bear. Starts with bombs', w: 'bomb', cost: 60 },
  ];
  // Bought with coins between games and kept forever.
  const META = {
    dmg: { n: 5, c: 12, say: 'Stronger weapons' }, hp: { n: 3, c: 15, say: 'More hearts' }, spd: { n: 3, c: 12, say: 'Run faster' }, cd: { n: 3, c: 18, say: 'Weapons go faster' }, mag: { n: 3, c: 10, say: 'Star magnet' }, life: { n: 2, c: 30, say: 'Extra try' },
    chest: { n: 2, c: 30, say: 'Better treasure chests' }, card: { n: 1, c: 60, say: 'One more present to pick from' }, coin: { n: 3, c: 20, say: 'More coins' }, start: { n: 2, c: 35, say: 'Start with a better weapon' },
  };
  const MET = Object.keys(META), metaCost = (k, l) => Math.round(META[k].c * (1 + l * .9));
  // Quests come three at a time, and finishing one brings three new ones. One star is safe with a small reward; three stars is
  // dangerous with a big one. Super weapons cost gems, and only two and three star quests give gems.
  const QUESTS = {
    circle: { say: 'Stand in the magic circle! More friends make it faster.', icon: 'q:gem' }, ducks: { say: 'Find the lost ducklings and bring them home!', icon: 'q:duck' }, cart: { say: 'Stand by the cart to push it! More friends push faster.', icon: 'q:cart' },
    pads: { say: 'Light up all the buttons at the same time!', icon: 'q:pad1' }, gold: { say: 'Catch the golden slime!', icon: 'foe:slime:3' }, nest: { say: 'Break the monster nest!', icon: 'foe:nest:0' }, champ: { say: 'Beat the monster champion!', icon: 'boss:mush:0', min: 2 },
  }, QUE = Object.keys(QUESTS), TIERS = [null, { up: 2, gems: 0, coins: 2, far: [9, 13] }, { up: 4, gems: 1, coins: 5, far: [13, 18] }, { up: 7, gems: 2, coins: 12, far: [17, 23] }], FUSE = 2;
  const PUPS = ['xp', 'coin', 'food', 'gift'];      // things lying on the ground
  return { WORLDS, FOES, FOE, WEAPONS, WEP, BASE, SUPER, fuse, GEAR, GEA, HEROES, META, MET, metaCost, QUESTS, QUE, PUPS, HALF: 45, SLOTS: 4, MAXP: 4, TIERS, FUSE, END: 300, STAGE: 30, SIZES: [1, 1.7, 2.3, 3, 4], WMAX: 8, GMAX: 5 };
})();
if (typeof module !== 'undefined') module.exports = DATA;
