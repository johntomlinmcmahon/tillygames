// Gildhollow rules: pure game logic with no drawing, no page and no network.
// Everything here also runs in Node, which is how the balance is tested.
const RULES = (() => {
  const W = 23, H = 17, LAST = 50;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---- seeded random -------------------------------------------------
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  // How strong things are on floor f. Monsters and gear both follow this curve.
  const S = f => 1 + 0.2 * f + 0.0045 * f * f;

  // ---- places and monsters -------------------------------------------
  const BIOMES = [
    { name: 'Moss Cellars', floor: '#6b5a48', floor2: '#5f5040', face: '#9a7f63', face2: '#7d6650', top: '#33262a', deco: '#7f9a4a' },
    { name: 'Glowcap Warrens', floor: '#4c5470', floor2: '#434a64', face: '#7680a8', face2: '#5d6688', top: '#23253a', deco: '#62d6c4' },
    { name: 'Drowned Halls', floor: '#3f6a6c', floor2: '#375f61', face: '#69a19c', face2: '#50827f', top: '#17302f', deco: '#b9e3d2' },
    { name: 'Ember Vaults', floor: '#70413a', floor2: '#643832', face: '#a8604c', face2: '#87493b', top: '#331616', deco: '#ff8a4c' },
    { name: 'Hollow Court', floor: '#7a7086', floor2: '#6e6479', face: '#b3a7bb', face2: '#8f8399', top: '#2f2639', deco: '#efe3c8' },
  ];
  const biomeOf = f => clamp(Math.floor((f - 1) / 10), 0, 4);
  // hp / atk / def / speed multipliers; weak: the element that hurts most
  const M = (name, art, col, hp, atk, def, spd, weak, trait) => ({ name, art, col, hp, atk, def, spd, weak, trait });
  const MONSTERS = [
    [M('Cellar slime', 'slime', ['#7fb04a', '#4d7a35', '#c3e07c'], 1, .8, .5, .8, 'ember'), M('Gutter bat', 'bat', ['#8a6a86', '#573f5c', '#c9a6bf'], .7, .75, .4, 1.5, 'spark', 'swift'), M('Puffcap', 'mush', ['#c8553d', '#8d8068', '#f0e2c0'], 1.3, .9, .6, .7, 'ember'), M('Bone clerk', 'skel', ['#d8cdb4', '#8f836c', '#f1e8d2'], .95, 1.15, .7, .9, 'spark')],
    [M('Webwright', 'spider', ['#6a5a9c', '#40366a', '#a99ae0'], .8, 1.05, .5, 1.25, 'ember', 'swift'), M('Sporeling', 'mush', ['#3fb8a8', '#6d7a8a', '#d5efe6'], 1.3, .85, .6, .8, 'ember'), M('Tunnel beetle', 'beetle', ['#4f7fb8', '#2c4a78', '#9cc6ee'], .9, .95, 1.25, .8, 'frost', 'armored'), M('Lantern eye', 'eye', ['#b86aa8', '#74406e', '#f0b8e0'], 1, 1.2, .5, .9, 'spark')],
    [M('Drowned guard', 'skel', ['#9fc4b4', '#56786e', '#d8efe2'], 1.05, 1.1, .8, .9, 'spark'), M('Reef crab', 'crab', ['#e0705a', '#9a4238', '#ffb59a'], .95, .9, 1.35, .8, 'spark', 'armored'), M('Weeping ghost', 'ghost', ['#a9d8e4', '#6496a8', '#e6fbff'], .8, 1.1, .4, 1, 'ember', 'ghostly'), M('Silt cobra', 'snake', ['#8aa84a', '#54702f', '#d6e68c'], .85, 1.2, .5, 1.25, 'frost', 'swift')],
    [M('Cinder imp', 'imp', ['#e2563a', '#8f2c26', '#ffa866'], .8, 1.2, .5, 1.3, 'frost', 'swift'), M('Magma slime', 'slime', ['#f08a3c', '#b0442a', '#ffdc7a'], 1.35, .9, .6, .8, 'frost'), M('Coal beetle', 'beetle', ['#5a4a4a', '#2e2426', '#ff8a4c'], 1, .95, 1.4, .8, 'frost', 'armored'), M('Ash wraith', 'reaper', ['#7a6a72', '#453a44', '#d6c4c8'], .85, 1.25, .5, 1, 'spark', 'ghostly')],
    [M('Empty knight', 'knight', ['#a9a2b8', '#645c76', '#e8e2f4'], 1.1, 1.1, 1.3, .9, 'spark', 'armored'), M('Court wraith', 'reaper', ['#8a5a9c', '#4e3062', '#dcb4ec'], .9, 1.25, .5, 1.05, 'ember', 'ghostly'), M('Gilt eye', 'eye', ['#c9a64a', '#80642a', '#fff0b0'], 1.05, 1.3, .6, .9, 'frost'), M('Pale serpent', 'snake', ['#d9d2c0', '#968c78', '#ffffff'], .9, 1.2, .6, 1.35, 'ember', 'swift')],
  ];
  const BOSSES = [
    M('Old Mother Moss', 'mush', ['#7fa045', '#6d6a48', '#efe6bd'], 3.6, 1.05, .8, .8, 'ember'),
    M('The Broodqueen', 'spider', ['#a8427a', '#5e2348', '#f08cc0'], 3.6, 1.15, .7, 1.15, 'ember'),
    M('Captain Nine Fathoms', 'knight', ['#4f9a98', '#28595c', '#b8f0e2'], 3.8, 1.15, 1.1, .9, 'spark'),
    M('The Stoker', 'golem', ['#b0503a', '#662822', '#ffb060'], 4.2, 1.2, 1.2, .75, 'frost'),
    M('The Gilded Worm', 'drake', ['#e0b640', '#8f6620', '#fff2a8'], 4.4, 1.2, 1.1, 1, 'spark'),
  ];
  const makeMon = (t, f, boss) => { const ease = Math.min(1, .5 + f * .07); return {       // the first few floors are gentler
    ...t, boss: !!boss,
    max: Math.round(38 * Math.pow(S(f), 1.08) * ease * t.hp), atk: Math.round(22 * Math.pow(S(f), 1.08) * ease * t.atk), def: Math.round(3.3 * S(f) * t.def),
    xp: Math.round((7 + 2.6 * f) * (boss ? 6 : .7 + t.hp * .3)), gold: Math.round((3 + .75 * f) * (boss ? 10 : 1)),
  }; };

  // ---- gear ----------------------------------------------------------
  const SLOTS = ['weapon', 'shield', 'armor', 'helm', 'gloves', 'boots', 'amulet', 'ring'];
  // A new material every five floors. Everything of one material shares its strength, so a better material is always a real step up.
  const TIER = ['Rusty', 'Copper', 'Iron', 'Glowsteel', 'Runed', 'Coral', 'Tidesilver', 'Coalforged', 'Emberglass', 'Marble', 'Courtly'];
  const RARITY = ['Common', 'Fine', 'Rare'];
  const tierOf = f => clamp(1 + Math.floor((f - 1) / 5), 1, 10), grade = t => t ? S(5 * t - 2) : 1;
  // ---- heroes ---------------------------------------------------------
  // Three kinds of hero, three abilities each. Abilities arrive by themselves at the levels in `at`; there is nothing to choose or spend.
  // cd: seconds before it is ready again. Only the wizard uses mana.
  const KIT = {
    tank: { name: 'Tank', col: '#5a9bdc', art: 'shield', say: 'Tank. Big and tough. Keeps friends safe.', ab: [
      { id: 'guard', at: 1, cd: 10, name: 'Shield up', tip: 'Blocks most of the damage for 4 seconds' },
      { id: 'heart', at: 4, cd: 18, name: 'Big heart', tip: 'Heals you and friends close by' },
      { id: 'slam', at: 10, cd: 13, name: 'Slam', tip: 'A huge hit. The monster sees stars and stops for a moment' }] },
    sin: { name: 'Assassin', col: '#e5563a', art: 'dagger', say: 'Assassin. Super fast, with big surprise hits.', ab: [
      { id: 'stab', at: 1, cd: 7, name: 'Sneak hit', tip: 'One giant hit' },
      { id: 'dodge', at: 4, cd: 12, name: 'Dodge', tip: 'Nothing can hit you for 3 seconds' },
      { id: 'flurry', at: 10, cd: 14, name: 'Flurry', tip: 'Lots of hits, very fast' }] },
    wiz: { name: 'Wizard', col: '#a86ce0', art: 'staff', say: 'Wizard. Throws magic, but gets hurt easily.', ab: [
      { id: 'fire', at: 1, cd: 1.3, mana: 1, name: 'Fireball', tip: 'Throws a ball of fire' },
      { id: 'ice', at: 4, cd: 9, mana: 1.3, name: 'Freeze', tip: 'Hurts the monster and freezes it for 3 seconds' },
      { id: 'light', at: 10, cd: 9, mana: 1.6, name: 'Healing light', tip: 'Heals you and friends close by' }] },
  };
  const CLASSES = Object.keys(KIT), kit = P => KIT[P.cls] || KIT.tank, MASTER = 20;
  const abilities = P => kit(P).ab.filter(a => P.lvl >= a.at), cooldown = (P, a) => a.cd * (P.lvl >= MASTER ? .75 : 1), manaCost = (P, a) => a.mana ? Math.round((6 + .5 * P.lvl) * a.mana) : 0;

  // What each hero wears. The numbers are shares of the material's strength; spd, crit and reg are flat.
  // tank: health and defense. sin: attack, speed and critical hits. wiz: magic, mana and how fast mana comes back.
  const MAKE = {
    tank: { weapon: { atk: 3.5 }, shield: { def: 1.15 }, armor: { def: 1.15, hp: 4.6 }, helm: { def: .55, hp: 2.4 }, gloves: { atk: .55, def: .25 }, boots: { def: .45, hp: 1.3 }, amulet: { hp: 3, atk: .3 }, ring: { atk: .8, def: .2 } },
    sin: { weapon: { atk: 2.9, spd: 5 }, shield: { atk: .7, crit: 4 }, armor: { def: .85, hp: 3, spd: 3 }, helm: { def: .35, hp: 1.3, crit: 3 }, gloves: { atk: .7, crit: 3 }, boots: { def: .3, spd: 8 }, amulet: { hp: 1.4, crit: 4 }, ring: { atk: .7, spd: 4 } },
    wiz: { weapon: { mag: 3.4 }, shield: { mag: .7, reg: .5 }, armor: { def: .75, hp: 2.8, mp: 1.6 }, helm: { hp: 1.3, mp: 1.8, reg: .4 }, gloves: { mag: .7, mp: .8 }, boots: { def: .35, hp: 1, reg: .4 }, amulet: { mag: .7, mp: 1.6 }, ring: { mag: .9 } },
  };
  const NOUN = {
    tank: { weapon: ['sword', 'mace'], shield: ['shield', 'buckler'], armor: ['plate', 'mail'], helm: ['helm', 'visor'], gloves: ['gauntlets'], boots: ['greaves'], amulet: ['medal'], ring: ['band'] },
    sin: { weapon: ['dagger', 'blade'], shield: ['throwing knives'], armor: ['leathers', 'vest'], helm: ['mask'], gloves: ['grips'], boots: ['sneakers', 'boots'], amulet: ['fang'], ring: ['ring'] },
    wiz: { weapon: ['staff', 'wand'], shield: ['orb'], armor: ['robe'], helm: ['hat'], gloves: ['gloves'], boots: ['slippers'], amulet: ['charm'], ring: ['ring'] },
  };
  const ART = { tank: {}, sin: { weapon: 'dagger', shield: 'knives', armor: 'leather', helm: 'mask' }, wiz: { weapon: 'staff', shield: 'orb', armor: 'robe', helm: 'hat' } };
  const STATS = { atk: 'Attack', mag: 'Magic', def: 'Defense', hp: 'Health', spd: 'Speed', crit: 'Critical', mp: 'Mana', reg: 'Mana flow' };
  const FLAT = { spd: 1, crit: 1, reg: 1 }, rnd = v => Math.max(1, Math.round(v)), tenth = v => Math.round(v * 10) / 10;
  const gearStats = (cls, slot, s, t) => { const st = {}, m = MAKE[cls][slot]; for (const k in m) st[k] = k === 'reg' ? tenth(m[k] * (.6 + t * .12)) : FLAT[k] ? Math.round(m[k] * (.8 + t * .06)) : rnd(m[k] * s); return st; };
  const EXTRA = { tank: ['hp', 'def', 'atk'], sin: ['atk', 'spd', 'crit'], wiz: ['mag', 'reg', 'mp'] };
  const POOL = { tank: [['thorns', 15], ['block', 4]], sin: [['crit', 6], ['leech', 3]], wiz: [['regen', .6], ['spell', 10]] }, ANY = [['gold', 15], ['xp', 6], ['brew', 20]];
  // o: { cls, slot, rar, tier } fix parts of the result
  const makeGear = (f, r, o = {}) => {
    const cls = o.cls || 'tank', slot = o.slot || pick(r, SLOTS), x = r(), rar = o.rar ?? (x < .15 ? 2 : x < .45 ? 1 : 0), t = o.tier || clamp(tierOf(f) + (r() < .15 ? 1 : 0), 1, 10), s = grade(t) * [1, 1.12, 1.26][rar];
    const noun = pick(r, NOUN[cls][slot]), st = gearStats(cls, slot, s, t); if (rar) { const k = pick(r, EXTRA[cls]); st[k] = tenth((st[k] || 0) + (k === 'reg' ? .4 : k === 'crit' ? 3 : k === 'spd' ? 5 : rnd(({ hp: 2, mp: 1.2, mag: .45 }[k] || .35) * s))); }
    const it = { cls, slot, art: noun === 'mace' ? 'mace' : ART[cls][slot] || slot, t, rar, name: TIER[t] + ' ' + noun, st, val: Math.round(9 * grade(t) * [1, 1.6, 2.6][rar]), runes: 0 };
    if (rar === 2) { const p = pick(r, r() < .7 ? POOL[cls] : ANY); it.pk = p[0]; it.pv = p[1]; } return it;
  };
  const starter = cls => ({ cls, slot: 'weapon', art: ART[cls].weapon || 'weapon', t: 0, rar: 0, name: 'Rusty ' + NOUN[cls].weapon[0], st: cls === 'wiz' ? { mag: 3 } : { atk: 3 }, val: 4, runes: 0 });
  // Gilded relics: the only gear that leaves the cave with you. A relic takes the shape of whoever holds it, so every hero can use every one.
  const PERKS = { crit: v => `${v}% more critical hits`, leech: v => `Heals you for ${v}% of the damage you deal`, thorns: v => `Hurts monsters back for ${v}% of their hit`, block: v => `Takes ${v}% less damage`, regen: v => `${v} more mana every second`, spell: v => `Spells hit ${v}% harder`, gold: v => `${v}% more gold`, xp: v => `${v}% more experience`, brew: v => `Potions heal ${v}% more` };
  const RELICS = [
    ['cap', 'Lamplighter’s Cap', 'helm', 2, 'gold', 20], ['needle', 'Magpie’s Needle', 'weapon', 3, 'crit', 12], ['board', 'Baker’s Breadboard', 'shield', 4, 'brew', 25], ['bees', 'Beekeeper’s Coat', 'armor', 6, 'thorns', 20], ['debt', 'Debtor’s Band', 'ring', 8, 'xp', 10],
    ['mitts', 'Gravedigger’s Mitts', 'gloves', 5, 'gold', 25], ['post', 'Postman’s Boots', 'boots', 9, 'xp', 8],
    ['spore', 'Spore Crown', 'helm', 12, 'mpk', 4], ['glow', 'Glowworm Ring', 'ring', 13, 'spark', 25], ['choir', 'Choirblade', 'weapon', 14, 'leech', 6], ['web', 'Webbed Buckler', 'shield', 16, 'thorns', 25], ['moth', 'Moth-Eaten Regalia', 'armor', 18, 'mpk', 6],
    ['weaver', 'Weaver’s Gloves', 'gloves', 17, 'crit', 10], ['locket', 'Drowned Locket', 'amulet', 27, 'mpk', 7], ['mole', 'Mole’s Whisker', 'amulet', 7, 'brew', 25],
    ['oar', 'Frostbitten Oar', 'weapon', 22, 'frost', 35], ['tide', 'Tide Ring', 'ring', 23, 'leech', 4], ['barn', 'Barnacle Helm', 'helm', 24, 'thorns', 20], ['anchor', 'Anchor Stock', 'shield', 26, 'brew', 40], ['diver', 'Diver’s Plate', 'armor', 28, 'xp', 12],
    ['cinder', 'Cinder Loop', 'ring', 32, 'ember', 35], ['tongs', 'Stoker’s Tongs', 'weapon', 33, 'ember', 40], ['oven', 'Oven Door', 'shield', 34, 'thorns', 35], ['soot', 'Soot Mask', 'helm', 36, 'crit', 12], ['kiln', 'Kilnskin', 'armor', 38, 'leech', 6],
    ['walk', 'Cinder Walkers', 'boots', 37, 'ember', 30], ['hands', 'Hands of Nobody', 'gloves', 48, 'leech', 6], ['throat', 'Courtier’s Throat', 'amulet', 42, 'spark', 35],
    ['word', 'The Last Word', 'weapon', 43, 'crit', 25], ['empty', 'Empty Crown', 'helm', 44, 'mpk', 10], ['quiet', 'Quiet Mantle', 'armor', 46, 'leech', 8], ['mirror', 'Mirror of Nobody', 'shield', 47, 'thorns', 50], ['tooth', 'Worm’s Tooth', 'ring', 50, 'crit', 20],
  ].map(([id, name, slot, f, pk, pv], i) => ({ id, name, slot, f, i, own: ['gold', 'xp', 'brew'].includes(pk) ? [pk, pv] : null }));
  const relicPerk = (a, cls) => { if (a.own) return a.own; const f = a.f; return { tank: [['thorns', Math.round(15 + f * .6)], ['block', Math.round(4 + f * .08)]], sin: [['crit', Math.round(6 + f * .16)], ['leech', Math.round(3 + f * .07)]], wiz: [['regen', tenth(.5 + f * .03)], ['spell', Math.round(10 + f * .4)]] }[cls][a.i % 2]; };
  const makeRelic = (id, cls = 'tank') => { const a = RELICS.find(x => x.id === id); if (!a) return null; const [pk, pv] = relicPerk(a, cls); return { cls, slot: a.slot, art: ART[cls][a.slot] || a.slot, name: a.name, st: gearStats(cls, a.slot, S(a.f) * 1.3, tierOf(a.f) + 1), relic: a.id, gilt: 1, pk, pv, val: Math.round(40 * S(a.f)), runes: 0, lv: 0 }; };
  // The same piece, made for another hero.
  const reforge = (it, cls) => { if (it.cls === cls) return it; const n = it.relic ? makeRelic(it.relic, cls) : it.t ? makeGear(1, rng(hash(it.name + it.val)), { cls, slot: it.slot, tier: it.t, rar: it.rar || 0 }) : it.slot === 'weapon' ? starter(cls) : makeGear(1, () => .5, { cls, slot: it.slot, tier: 1, rar: 0 }); if (it.gilt) n.gilt = 1; for (let i = 0; i < Math.min(MAXRUNE, it.runes || 0); i++) boost(n); if (it.gilt) for (let i = 0; i < (it.lv || 0); i++) temper(n); return n; };
  // Tempering: what gold is for. Each level brings a gilded piece up to the strength of gear found four floors deeper, for good,
  // so a favourite never has to be thrown away. The price follows the depth it reaches.
  const MAXLV = 10, homeFloor = it => { const a = it.relic && RELICS.find(a => a.id === it.relic); return a ? a.f : 5 * (it.t || 1) - 2; };
  const temperCost = it => Math.round(38 * S(homeFloor(it) + 4 * ((it.lv || 0) + 1)));
  const temper = it => { if (!it.gilt || (it.lv || 0) >= MAXLV) return; const f = homeFloor(it), up = S(f + 4 * ((it.lv || 0) + 1)) / S(f + 4 * (it.lv || 0)); it.lv = (it.lv || 0) + 1; for (const k in it.st) it.st[k] = FLAT[k] ? tenth(it.st[k] + (k === 'reg' ? .1 : 1)) : Math.max(it.st[k] + 1, Math.round(it.st[k] * up)); };
  // Prefer relics from around this depth that you do not own yet.
  const rollRelic = (f, owned, r, cls) => {
    const near = RELICS.filter(a => a.f <= f + 4 && a.f >= f - 14), fresh = near.filter(a => !owned[a.id]);
    return makeRelic(pick(r, fresh.length ? fresh : near.length ? near : RELICS.slice(0, 3)).id, cls);
  };
  const SUPPLY = {
    hp: { name: 'Red potion', art: 'potion', col: '#e0503f', cost: 18, tip: 'Restores 45% of your health' },
    mp: { name: 'Blue potion', art: 'potion', col: '#4c8fe0', cost: 18, tip: 'Restores 60% of your mana' },
    wing: { name: 'Homeward wings', art: 'wings', col: '#f3e6d2', cost: 70, tip: 'Leaves the cave at once, keeping what you earned' },
    stone: { name: 'Power stone', art: 'rune', col: '#ffe45c', cost: 75, tip: 'Makes a piece you are wearing stronger' },
  };
  // Power stones work by themselves: the worn piece with the fewest goes first.
  const MAXRUNE = 3, boost = it => { it.runes = (it.runes || 0) + 1; for (const k in it.st) it.st[k] = FLAT[k] ? tenth(it.st[k] + (k === 'reg' ? .2 : 2)) : Math.max(it.st[k] + 1, Math.round(it.st[k] * 1.14)); };
  const stoneTarget = P => SLOTS.map(s => P.eq[s]).filter(i => i && (i.runes || 0) < MAXRUNE).sort((a, b) => (a.runes || 0) - (b.runes || 0))[0] || null;
  const costOf = (k, f) => Math.round(1.4 * SUPPLY[k].cost * (k === 'wing' ? .6 + f * .06 : .6 + S(f) * .4));

  // ---- the explorer ---------------------------------------------------
  const newProfile = () => ({ v: 1, t: 0, cls: null, name: '', look: 0, lvl: 1, xp: 0, gold: 60, gem: { atk: 0, def: 0, hp: 0 }, eq: Object.fromEntries(SLOTS.map(s => [s, null])), bag: [], con: { hp: 3 }, arts: {}, met: {}, boss: {}, cp: 0, best: 0, won: 0, trips: 0, life: 0 });
  const xpNeed = l => Math.round(16 * Math.pow(l, 1.55) + 10);
  const perk = (P, k) => SLOTS.reduce((n, s) => n + (P.eq[s] && P.eq[s].pk === k ? P.eq[s].pv : 0), 0);
  const stats = P => {
    const L = P.lvl, c = P.cls || 'tank', K = { tank: { hp: 1.25, def: 1.2, pow: 1.05, spd: 0, crit: 5 }, sin: { hp: .95, def: 1, pow: 1, spd: 14, crit: 14 }, wiz: { hp: 1, def: .95, pow: 1.36, spd: 0, crit: 5 } }[c];
    const s = { hp: (62 + 9 * L) * K.hp + P.gem.hp * 6, mp: c === 'wiz' ? 34 + 4.5 * L : 0, def: (3 + .9 * L) * K.def + P.gem.def, pow: (8 + 1.7 * L) * K.pow + P.gem.atk, spd: K.spd, crit: K.crit, reg: c === 'wiz' ? 2 + .1 * L : 0 }, main = c === 'wiz' ? 'mag' : 'atk';
    for (const k of SLOTS) { const it = P.eq[k]; if (it) for (const a in it.st) { const q = a === 'atk' || a === 'mag' ? 'pow' : a; if (q !== 'pow' || a === main) s[q] += it.st[a]; } }
    s.crit = Math.min(65, s.crit + perk(P, 'crit')); s.reg = tenth(s.reg + perk(P, 'regen')); s.block = Math.min(40, perk(P, 'block')); s.leech = perk(P, 'leech'); s.thorns = perk(P, 'thorns'); s.spell = 1 + perk(P, 'spell') / 100; s.cls = c; if (c !== 'wiz') s.mp = s.reg = 0;
    for (const k of ['hp', 'mp', 'def', 'pow', 'spd', 'crit']) s[k] = Math.round(s[k]); return s;
  };
  const hit = (atk, def, r) => Math.max(1, Math.round(Math.max(atk * .12, atk - def * .7) * (.75 + r() * .5)));
  const HEAVY = .08;      // chance that a monster lands a heavy blow, for 1.75 times the damage
  const monHit = (m, s, r) => { const big = r() < HEAVY; return { n: Math.max(1, Math.round(hit(m.atk, s.def, r) * (big ? 1.75 : 1) * (1 - s.block / 100))), big }; };
  // Magic slips past half of a monster's armor and hits ghosts in full. Blades do neither.
  const playerHit = (s, m, r) => { if (s.cls === 'wiz') return hit(s.pow * .8 * s.spell, m.def * .5, r); let d = hit(s.pow, m.def, r); if (m.trait === 'ghostly') d = Math.max(1, Math.round(d * .6)); return d; };
  // How hard one use of an ability hits; flurry is this many times each of FLURRY blows.
  const FLURRY = 6, abilityHit = (s, m, id, r) => { const k = { stab: 3.4, flurry: .75, slam: 2.6, fire: 2.1, ice: 1.7 }[id] || 0; return Math.max(1, Math.round(hit(s.pow * (s.cls === 'wiz' ? s.spell : 1), m.def * (s.cls === 'wiz' ? .5 : 1), r) * k)); };
  const healOf = (s, id) => Math.round(id === 'heart' ? s.hp * .28 : s.hp * .2 + s.pow * .5), GUARD = .3;      // guard lets this share of a hit through
  const pPeriod = s => 640 / (1 + s.spd / 100), mPeriod = m => 820 / m.spd;
  // ---- playing together ----
  // n is how many explorers are on the floor. More of them means tougher monsters and heavier blows, and bosses grow the most.
  const PARTY = { hp: .8, boss: 1, atk: .08, share: .3 };
  const partyMax = (m, n) => Math.round(m.max * (1 + (m.boss ? PARTY.boss : PARTY.hp) * (n - 1)));
  const partyAtk = (m, n) => n > 1 ? { ...m, atk: m.atk * (1 + PARTY.atk * (n - 1)) } : m;
  // With k explorers in the same fight, the chance that a swing lands on you.
  // A tank in the fight draws more of them, and everyone else fewer.
  const landsOn = (k, me, guarded) => k < 2 ? 1 : Math.min(1, Math.pow(k, -PARTY.share) * (me === 'tank' ? 1.2 : guarded ? .75 : 1));
  // Rough cost of a fight with plain strikes. Players never see this number, only the vague word from threat().
  const forecast = (P, s, m, left) => {
    const avg = () => .5, d = playerHit(s, m, avg) * (1 + s.crit / 100) * 1.35, n = Math.ceil(Math.max(1, left) / d);
    return { hits: n, loss: Math.floor(n * pPeriod(s) / mPeriod(m)) * hit(m.atk, s.def, avg) };
  };
  // A gut feeling, and only about kinds of monster you have beaten before. It compares with full health on purpose:
  // whether you can take one right now is for the player to judge.
  const THREAT = ['Weak', 'Fair', 'Tough', 'Deadly'];
  const threat = (P, s, m, n = 1) => { if (m.boss || !P.met[m.name]) return -1; const k = forecast(P, s, partyAtk(m, n), partyMax(m, n) / n).loss * landsOn(n) / s.hp; return k < .15 ? 0 : k < .38 ? 1 : k < .75 ? 2 : 3; };
  // Bosses open the way in order: each one beaten moves your starting floor down by ten.
  const checkpoint = P => { let c = P.cp; while (c < 40 && P.boss[c + 10]) c += 10; return c; };
  const addXp = (P, n) => { n = Math.round(n * (1 + perk(P, 'xp') / 100)); P.xp += n; P.life += n; let up = 0; while (P.xp >= xpNeed(P.lvl)) { P.xp -= xpNeed(P.lvl); P.lvl++; up++; } return up; };
  const goldGain = (P, n) => Math.round(n * (1 + perk(P, 'gold') / 100));
  const drinkAmount = (P, s, k) => Math.round((k === 'hp' ? s.hp * .45 : s.mp * .6) * (1 + perk(P, 'brew') / 100));
  const manaPerWin = P => 3 + Math.floor(P.lvl / 4);
  // One number for "how good is this for me": what the green arrow is made of. Speed, critical hits and mana flow are worth more
  // the stronger the hero already is.
  const power = (it, P) => { const s = it.st, K = 12 + 3 * P.lvl, w = { tank: { atk: 1, def: 2.3, hp: .5 }, sin: { atk: 1.3, def: 1.2, hp: .32, spd: .011 * K, crit: .013 * K }, wiz: { mag: 1.3, def: 1.2, hp: .32, mp: .2, reg: .1 * K } }[P.cls || 'tank']; let n = 0; for (const k in s) n += s[k] * (w[k] || 0); return n + (it.pk ? K * .1 : 0); };
  // 3 to -3: how many arrows, up or down, against what is worn now.
  const verdict = (it, P) => { const o = P.eq[it.slot]; if (o === it) return 0; if (!o) return 3; const k = power(it, P) / Math.max(.1, power(o, P)) - 1; return k > .5 ? 3 : k > .18 ? 2 : k > .005 ? 1 : k < -.35 ? -3 : k < -.12 ? -2 : -1; };

  // The slot this explorer most needs: empty first, then whatever has fallen furthest behind this depth.
  const wants = (P, f, r) => { const g = grade(tierOf(f)), w = SLOTS.map(s => { const it = P.eq[s]; if (!it) return 6; const q = power(it, P) / power(makeGear(f, () => .5, { cls: P.cls, slot: s, rar: 0, tier: tierOf(f) }), P); return q < .7 ? 5 : q < .95 ? 3 : q < 1.15 ? .8 : .15; }); let x = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((x -= w[i]) <= 0) return SLOTS[i]; return SLOTS[0]; };
  // Gear chosen for the person opening the chest. If it would not beat what they wear, it comes out rarer, then a tier better.
  const goodGear = (P, f, r, min = 0) => {
    for (let tries = 0; tries < 6; tries++) {
      const slot = wants(P, f, r);
      for (const o of [min ? { rar: min } : {}, { rar: 2 }, { rar: 2, tier: clamp(tierOf(f) + 1, 1, 10) }]) { const it = makeGear(f, r, { cls: P.cls, slot, ...o }); if (!P.eq[slot] || power(it, P) > power(P.eq[slot], P)) return it; }
    }
    return null;                 // everything worn is already better: the chest holds a rune instead
  };
  const gearOrRune = (P, f, r, min) => { const it = goodGear(P, f, r, min); return it ? { gear: it } : { con: 'stone' }; };
  // What a chest holds: { gear } or { con }. Chests are few, so none of them holds a lone draught: those drop from monsters.
  // needWing: this trip has gone a long time without any wings, so the next ordinary chest holds some.
  const WING_WAIT = 4;
  const openChest = (f, kind, P, r, needWing) => {
    if (kind === 'gilded') return { gear: rollRelic(f, P.arts, r, P.cls) };
    if (kind === 'rich') return gearOrRune(P, f + 3, r, 2);
    if (needWing) return { con: 'wing' };
    const x = r(); if (x < .12 && (P.con.wing || 0) < 2) return { con: 'wing' };
    if (x > .88) return { con: 'stone' };
    return gearOrRune(P, f, r);
  };
  const monDrop = (P, r) => { const x = r(); return x < .11 ? 'hp' : x < .17 && P.cls === 'wiz' ? 'mp' : null; };

  // ---- floors ---------------------------------------------------------
  // tiles: 0 wall, 1 floor, 2 cracked wall. Same code + floor = same map for everyone.
  const makeFloor = (code, f) => {
    for (let k = 0; k < 40; k++) { const m = tryFloor(rng(hash(code + ':' + f + ':' + k)), f); if (m) return m; }
    throw new Error('no floor');
  };
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const tryFloor = (r, f) => {
    const t = new Uint8Array(W * H), at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : t[y * W + x], rooms = [];
    const boss = f % 10 === 0, ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    for (let i = 0; i < 60 && rooms.length < 9; i++) {
      const w = ri(3, 6), h = ri(3, 4), x = ri(1, W - w - 1), y = ri(2, H - h - 1);
      if (rooms.some(o => x <= o.x + o.w + 1 && o.x <= x + w + 1 && y <= o.y + o.h + 1 && o.y <= y + h + 1)) continue;
      rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
      for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) t[b * W + a] = 1;
    }
    if (rooms.length < 5) return null;
    const dig = (a, b) => { let x = a.cx, y = a.cy; const hFirst = r() < .5; const go = (h) => { if (h) while (x !== b.cx) { x += Math.sign(b.cx - x); t[y * W + x] = 1; } else while (y !== b.cy) { y += Math.sign(b.cy - y); t[y * W + x] = 1; } }; go(hFirst); go(!hFirst); };
    const inn = [rooms[0]], out = rooms.slice(1);
    while (out.length) { let best = null; for (const a of inn) for (const b of out) { const d = Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy); if (!best || d < best.d) best = { a, b, d }; } dig(best.a, best.b); inn.push(best.b); out.splice(out.indexOf(best.b), 1); }
    if (r() < .7) dig(pick(r, rooms), pick(r, rooms));
    const start = pick(r, rooms), others = rooms.filter(o => o !== start), end = pick(r, others);
    const used = new Set(), key = (x, y) => y * W + x, objs = [], mons = [];
    const S0 = { x: start.cx, y: start.cy }; used.add(key(S0.x, S0.y)); for (const [a, b] of D4) used.add(key(S0.x + a, S0.y + b));
    const add = (type, x, y, o) => { used.add(key(x, y)); objs.push({ type, x, y, ...o }); };
    const free = list => { for (let i = 0; i < 60; i++) { const o = pick(r, list), x = ri(o.x, o.x + o.w - 1), y = ri(o.y, o.y + o.h - 1); if (!used.has(key(x, y))) return { x, y }; } return null; };
    add('stairs', end.cx, end.cy);
    // a monster never stands where it would share a tile with loot; narrow passages come first
    const chokes = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (at(x, y) && !used.has(key(x, y))) { const l = at(x - 1, y), R = at(x + 1, y), u = at(x, y - 1), d = at(x, y + 1); if (((l && R && !u && !d) || (u && d && !l && !R)) && Math.abs(x - S0.x) + Math.abs(y - S0.y) > 3) chokes.push({ x, y }); }
    const table = MONSTERS[biomeOf(f)], putMon = (p, T, b) => { used.add(key(p.x, p.y)); mons.push({ ...makeMon(T, f, b), x: p.x, y: p.y, i: mons.length }); };
    if (boss) { const side = D4.map(([a, b]) => ({ x: end.cx + a, y: end.cy + b })).find(p => at(p.x, p.y) && !used.has(key(p.x, p.y))); if (!side) return null; putMon(side, BOSSES[f / 10 - 1], true); }
    const n = boss ? 4 : Math.min(11, 6 + Math.floor(f / 9) + ri(0, 1));
    for (let i = 0; i < n; i++) {
      let p = null; if (i % 2 === 0 && chokes.length) { p = chokes.splice(Math.floor(r() * chokes.length), 1)[0]; if (used.has(key(p.x, p.y)) || mons.some(m => Math.abs(m.x - p.x) + Math.abs(m.y - p.y) < 3)) p = null; }
      p = p || free(others); if (p) putMon(p, pick(r, table));
    }
    const drop = (type, c, list, o) => { for (let i = 0; i < c; i++) { const p = free(list); if (p) add(type, p.x, p.y, typeof o === 'function' ? o() : o); } };
    drop('chest', ri(1, 2), others, { kind: 'plain' });
    drop('maybe', 1, others);                       // becomes a gilded chest if this explorer is lucky
    drop('gem', ri(1, 2), others, () => ({ gem: pick(r, ['atk', 'def', 'mag', 'hp']) }));
    drop('coins', ri(1, 3), rooms, () => ({ n: Math.round((5 + 1.1 * f) * (.7 + r() * .6)) }));
    if (r() < .45) drop('well', 1, others);
    if (f % 5 === 3) drop('shop', 1, [start, ...others]);
    // a hidden nook behind a cracked wall
    if (r() < .5) { const c = []; for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) for (const [a, b] of D4) { const X = x + a, Y = y + b; if (!at(x, y) && at(x - a, y - b) && !at(X, Y) && X > 0 && Y > 0 && X < W - 1 && Y < H - 1 && D4.every(([p, q]) => !at(X + p, Y + q)) && D4.filter(([p, q]) => at(x + p, y + q)).length === 1) c.push([x, y, X, Y]); } if (c.length) { const [x, y, X, Y] = pick(r, c); t[key(x, y)] = 2; t[key(X, Y)] = 1; add('chest', X, Y, { kind: 'rich' }); } }
    objs.forEach((o, i) => o.i = i);
    return { f, t, rooms, objs, mons, start: S0, boss };
  };
  const luckyChest = (code, f, P) => rng(hash(code + f + P.name + P.trips))() < .15 + (P.trips <= 1 && f === 2 ? 1 : 0);

  const fixItem = it => { if (it && it.t == null) { it.t = Math.max(0, TIER.indexOf(String(it.name).split(' ')[0])); it.rar = it.good ? 1 : 0; } return it; };
  // Settles a character into a hero: at the start, or for one saved before heroes existed. Everything owned is remade to fit.
  const become = (P, cls) => { P.cls = cls; for (const s of SLOTS) if (P.eq[s]) P.eq[s] = reforge(fixItem(P.eq[s]), cls); P.bag = P.bag.map(i => reforge(fixItem(i), cls)); if (!P.eq.weapon) P.eq.weapon = starter(cls); P.gem.atk = (P.gem.atk || 0) + (P.gem.mag || 0); delete P.gem.mag; delete P.sk; delete P.sp; for (const k of ['iron', 'moon', 'wind']) { if (P.con[k]) P.con.stone = (P.con.stone || 0) + P.con[k]; delete P.con[k]; } return P; };
  // How an explorer looks to others: weapon kind, then the material of each visible piece ('-' none, 'g' gilded).
  const LOOK = ['weapon', 'shield', 'armor', 'helm', 'gloves', 'boots', 'amulet'];
  const lookOf = P => { const w = P.eq.weapon; return (w ? { staff: 't', mace: 'm', dagger: 'd' }[w.art] || 's' : '-') + LOOK.map(s => { const i = P.eq[s]; return !i ? '-' : i.gilt ? 'g' : (i.t || 0).toString(36); }).join(''); };

  // ---- leaving ---------------------------------------------------------
  const keepOnEscape = P => {
    const left = [...P.bag.filter(i => !i.gilt), ...SLOTS.map(s => P.eq[s]).filter(i => i && !i.gilt)];
    P.bag = P.bag.filter(i => i.gilt); for (const s of SLOTS) if (P.eq[s] && !P.eq[s].gilt) P.eq[s] = null;
    if (!P.eq.weapon) P.eq.weapon = starter(P.cls);
    P.con = {}; const scrap = left.reduce((n, i) => n + (i.t ? Math.round(i.val / 4) : 0), 0); P.gold += scrap; return { left: left.filter(i => i.t).length, scrap };
  };
  return { W, H, LAST, S, clamp, hash, rng, pick, BIOMES, biomeOf, MONSTERS, BOSSES, SLOTS, STATS, makeGear, RARITY, TIER, tierOf, grade, fixItem, lookOf, MAXLV, temperCost, temper, monDrop, goodGear, PERKS, RELICS, makeRelic, rollRelic, KIT, CLASSES, kit, MASTER, abilities, cooldown, manaCost, ART, starter, reforge, become, relicPerk, boost, stoneTarget, SUPPLY, MAXRUNE, costOf, newProfile, xpNeed, perk, stats, hit, playerHit, abilityHit, FLURRY, healOf, GUARD, pPeriod, mPeriod, forecast, monHit, PARTY, partyMax, partyAtk, landsOn, THREAT, threat, checkpoint, WING_WAIT, addXp, goldGain, drinkAmount, manaPerWin, power, verdict, openChest, makeFloor, luckyChest, keepOnEscape, D4 };
})();
if (typeof module !== 'undefined') module.exports = RULES;
