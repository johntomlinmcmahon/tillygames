// The whole game with no drawing in it. The host's browser runs this 30 times a second; tests run it in Node.
// x and y are ground positions, one unit is one block. Nothing here knows about screens or the network.
const SIM = (() => {
  const D = typeof DATA !== 'undefined' ? DATA : require('./data.js'), { HALF } = D;
  const R = Math.random, TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, hyp = Math.hypot, pick = a => a[R() * a.length | 0];
  const cell = v => Math.round(v), ck = (x, y) => (x + 60) * 121 + y + 60, N = (s, l) => +s[l - 1], grow = (l, k) => 1 + k * (l - 1);

  // The map of a world. It is made from a fixed recipe, so every player's browser builds the same one.
  const lands = {}, land = w => {
    if (lands[w]) return lands[w]; let sd = 4242 + w * 977; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647, solid = new Set(), pond = new Set(), items = [], soups = [], put = (key, x, y, o = {}) => { items.push([key, x, y, o.a == null ? r() * 6.3 : o.a, o.s || 1]); if (o.solid !== 0) solid.add(ck(x, y)); };
    const free = (x, y, k) => { for (let i = x - k; i <= x + k; i++) for (let j = y - k; j <= y + k; j++) if (solid.has(ck(i, j)) || Math.abs(i) > HALF - 1 || Math.abs(j) > HALF - 1) return false; return hyp(x, y) > 5 + k; };
    // one feature in each square of a loose grid keeps the whole map interesting
    const sq = []; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i || j) sq.push([i, j]); let n = 0;
    for (const [i, j] of sq) {
      const x = Math.round(i * 10 + r() * 5 - 2.5), y = Math.round(j * 10 + r() * 5 - 2.5), t = n++ % 9; if (!free(x, y, 1)) continue;
      if (t === 0 || t === 5) { const c = 5 + (r() * 5 | 0); for (let k = 0; k < c * 3; k++) { const a = x + Math.round(r() * 8 - 4), b = y + Math.round(r() * 8 - 4); if (free(a, b, 1)) put('land:tree' + w, a, b, { s: .8 + r() * .5 }); } }
      else if (t === 1 || t === 6) { const R = 1.4 + r() * 1.7, S = 1.2 + r() * .9; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) if ((a / S / R) ** 2 + (b / R) ** 2 < 1 && free(x + a, y + b, 0)) { solid.add(ck(x + a, y + b)); pond.add(ck(x + a, y + b)); } }
      else if (t === 2 || t === 7) { for (let k = 0; k < 6; k++) { const a = x + Math.round(r() * 7 - 3.5), b = y + Math.round(r() * 7 - 3.5); if (free(a, b, 1)) put('land:rock' + w, a, b, { s: .9 + r() * .5 }); } }
      else if (t === 3) { const L = 2 + (r() * 2 | 0), h = r() < .5; if (free(x, y, 0)) put('b:tower:1:1', x, y, { a: 0 }); for (let k = 1; k <= L; k++) { const a = h ? x + k : x, b = h ? y : y + k; if (free(a, b, 0) || solid.has(ck(h ? a - 1 : a, h ? b : b - 1))) put('b:wall:1:1', a, b, { a: 0 }); } if (free(x + (h ? -3 : 3), y + (h ? 3 : -3), 0)) put('b:wall:1:1', x + (h ? -3 : 3), y + (h ? 3 : -3), { a: 0 }); }
      else if (t === 4) { put('b:soup:0:1', x, y, { a: 0 }); soups.push([x, y]); for (const [a, b] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) items.push(['land:bit' + w, x + a, y + b, r() * 6, 1.3]); }
      else for (let k = 0; k < 9; k++) items.push(['land:' + (k < 3 ? 'bush' : 'bit') + w, x + r() * 7 - 3.5, y + r() * 7 - 3.5, r() * 6.3, 1.2]);
    }
    return lands[w] = { items, soups, pond: (x, y) => pond.has(ck(x, y)), solid: (x, y) => solid.has(ck(x, y)) };
  };
  // ---- shared by the host and by every player's own screen ----
  // Pushes a round thing out of solid squares, so it slides along them.
  const bump = (p, solidAt, r) => {
    for (let i = cell(p.x) - 1; i <= cell(p.x) + 1; i++) for (let j = cell(p.y) - 1; j <= cell(p.y) + 1; j++) if (solidAt(i, j)) {
      const nx = clamp(p.x, i - .42, i + .42), ny = clamp(p.y, j - .42, j + .42), ex = p.x - nx, ey = p.y - ny, d = hyp(ex, ey);
      if (d < r) { if (d > .001) { p.x = nx + ex / d * r; p.y = ny + ey / d * r; } else { const ax = p.x - i, ay = p.y - j; Math.abs(ax) > Math.abs(ay) ? p.x = i + (ax < 0 ? -.43 - r : .43 + r) : p.y = j + (ay < 0 ? -.43 - r : .43 + r); } }
    }
  };
  const walk = (p, dx, dy, dt, spd, solidAt) => {
    const l = hyp(dx, dy); if (l > .08) { const k = Math.min(1, l) * spd * dt / l; p.x += dx * k; p.y += dy * k; p.f = Math.atan2(dx, dy); }
    if (solidAt) bump(p, solidAt, .3); p.x = clamp(p.x, -HALF, HALF); p.y = clamp(p.y, -HALF, HALF); return l > .08;
  };
  // A flying thing. Boomerangs slow down, turn and come home. Returns false when it is finished.
  const fly = (s, own, dt) => {
    s.t += dt; if (s.t > s.life) return false;
    if (s.back) { const h = s.life * .3; if (s.t < h) { const k = 1 - s.t / h; s.x += s.vx * k * dt; s.y += s.vy * k * dt; } else { if (!own) return false; const a = own.x - s.x, b = own.y - s.y, d = hyp(a, b), v = Math.min(13, (s.t - h) * 26); if (d < .5) return false; s.x += a / d * v * dt; s.y += b / d * v * dt; } }
    else { s.x += s.vx * dt; s.y += s.vy * dt; }
    return Math.abs(s.x) < HALF + 5 && Math.abs(s.y) < HALF + 5;
  };
  const SHOTS = ['arrow', 'fireball', 'snow', 'boomer', 'kaboomer', 'flake', 'starshot', 'swordshot', 'seed'];
  // Where spinning things are, worked out from the clock so nobody has to send it.
  const spin = (k, l, area) => k === 'orbit' ? { n: N('22334455', l), r: (1.5 + l * .04) * area, v: 3.4, dmg: 8 * grow(l, .17) } : k === 'ring' ? { n: N('66677788', l), r: 2.2 * area, v: 4, dmg: 42 * grow(l, .15) } : k === 'stars' ? { n: N('45566778', l), r: 1.7 * area, v: 3.6, dmg: 34 * grow(l, .15) } : null;
  const speedOf = p => 4.1 * (1 + .09 * (p.g.boots || 0) + .05 * (p.meta.spd || 0)), areaOf = p => 1 + .1 * (p.g.big || 0) + .05 * (p.meta.area || 0);

  const create = () => {
    const S = { ph: 'lobby', after: '', wave: 0, world: 0, t: 0, xp: 0, need: 5, lvl: 1, lives: 0, clock: 0, P: [], E: [], Q: [], shots: [], drops: [], late: [], ev: [], gone: new Map(), boss: null, wait: 0, won: false, kills: 0, freeze: 0 };
    let eid = 1, sid = 1, did = 1, qid = 1, bank = 0, horde = 0, mids = 0, qwait = 0, hard = 0, qlast = '', first = true;
    const ev = (...a) => S.ev.push(a), up = () => S.P.filter(p => !p.down), n = () => Math.max(1, S.P.length), W = () => D.WORLDS[S.world], L = () => land(S.world), solidAt = (x, y) => land(S.world).solid(x, y) || x === -4 && y === -3 && S.P.some(p => p.statue > 0);
    const crowd = () => 1 + .55 * (n() - 1), mins = () => S.t / 20, stage = () => Math.min(9, S.t / D.STAGE | 0), pool = () => W().pool[stage()], tough = () => (1 + .2 * mins() + .107 * mins() ** 2) * W().hp * (1 + .5 * (n() - 1));

    // ---- players ----
    const kit = p => { Object.assign(p, { hp: 0, sh: 0, inv: 2, down: false, rev: 0, w: [], g: {}, offer: null, owed: 0, tick: 0, got: 0, soup: 0, gems: 0, dealt: {} }); p.mh = 5 + (p.meta.hp || 0); p.hp = p.mh; p.sh = p.meta.shield || 0; p.rg = 0; p.w.push({ k: D.HEROES[p.hero].w, l: 1 + (p.meta.start || 0), t: .5 }); };
    const place = p => { const a = p.id / D.MAXP * TAU + .8; p.x = Math.sin(a) * 1.6; p.y = Math.cos(a) * 1.6; p.f = 0; p.home = [(p.home ? p.home[0] : 0) + 1, p.x, p.y]; };
    S.join = (uid, hero, meta, statue) => {
      const old = S.gone.get(uid) || S.P.find(p => p.uid === uid); if (old) { S.gone.delete(uid); if (!S.P.includes(old)) { old.id = [0, 1, 2, 3].find(i => !S.P.some(p => p.id === i)); S.P.push(old); } return old; }
      if (S.P.length >= D.MAXP) return null; const p = { uid, id: [0, 1, 2, 3].find(i => !S.P.some(q => q.id === i)), hero, meta: meta || {}, statue: statue | 0, mv: 0 }; place(p); kit(p); const f = up()[0]; S.P.push(p);
      if (S.ph !== 'lobby') { for (let i = 1; i < S.lvl; i++) { const o = offers(p); if (o.length) take(p, pick(o)); } if (f) { p.x = f.x; p.y = f.y; p.home = [p.home[0] + 1, p.x, p.y]; } }
      return p;
    };
    S.leave = uid => { const i = S.P.findIndex(p => p.uid === uid); if (i < 0) return; const p = S.P[i]; S.P.splice(i, 1); p.offer = null; S.Q.forEach(q => q.parts.forEach(t => { if (t[2] === p.id) t[2] = -1; })); if (S.ph !== 'lobby') S.gone.set(uid, p); if (S.ph === 'pick') settle(); };
    const clear = () => Object.assign(S, { E: [], Q: [], shots: [], drops: [], late: [], boss: null, wave: 0, t: 0, hold: 0, final: false, lost: 0 });
    S.begin = world => { clear(); Object.assign(S, { ph: 'fight', world, xp: 0, need: 5, lvl: 1, won: false, kills: 0, clock: 0 }); qwait = 2; qlast = ''; first = true; hard = 1; bank = 3; horde = 35; mids = 0; S.gone.clear(); S.P.forEach(p => { kit(p); place(p); }); S.lives = (n() > 1 ? 1 : 2) + Math.max(0, ...S.P.map(p => p.meta.life || 0)); for (let i = 0; i < 22; i++) gift(); ev('n', 'start', 0); };
    S.lobby = () => { clear(); S.ph = 'lobby'; S.gone.clear(); S.P.forEach(p => { kit(p); place(p); }); };

    // ---- five minutes of more and stronger monsters, a boss every minute, then the final boss ----
    // monsters arrive just outside the view of somebody
    const edge = () => { const p = pick(up().length ? up() : S.P); for (let i = 0; p && i < 12; i++) { const a = R() * TAU, x = p.x + Math.sin(a) * 12.5, y = p.y + Math.cos(a) * 12.5; if (Math.abs(x) < HALF && Math.abs(y) < HALF && !solidAt(cell(x), cell(y))) return [x, y]; } return p ? [clamp(p.x + (p.x > 0 ? -12 : 12), -HALF, HALF), p.y] : [0, 12]; };
    // size: 0 normal, 1 big, 2 champion, 3 boss, 4 the final boss
    const spawn = (k, o = {}) => {
      let { x, y } = o; if (x == null) [x, y] = edge(); const f = D.FOES[k], z = o.z != null ? o.z : S.t > 70 && !o.q && R() < .04 ? 1 : 0, hp = o.hp || f.hp * tough() * (z ? 3.5 : 1);
      const e = { id: eid = eid % 60000 + 1, k, x, y, z, hp, mh: hp, spd: f.spd * W().spd * [1, .85, 1.1, 1.35, 1.45][z] * (z < 2 ? .9 + R() * .2 : 1) * (1 + Math.min(.4, mins() * .025)), r: f.r * D.SIZES[z], xp: f.xp * (z ? 5 : 1), fly: f.fly, thru: f.thru, shoot: f.shoot, boss: z > 1, big: z === 1, q: o.q, gold: o.gold, slow: 0, burn: 0, bd: 0, frz: 0, hit: 0, kx: 0, ky: 0, cd: 2 + R() * 2, act: '', at: 0, orb: 0, dn: 0, dt: 0, sx: x, sy: y, st: .6, side: 0 }; S.E.push(e); return e;
    };
    const gang = (m, x, y, wide) => { for (let i = 0; i < m && S.E.length < 190; i++) spawn(pick(pool()), x == null ? {} : { x: clamp(x + (R() - .5) * wide, -HALF, HALF), y: clamp(y + (R() - .5) * wide, -HALF, HALF) }); };
    const flow = dt => {
      const was = S.t; S.t += dt; if ((was / 60 | 0) < (S.t / 60 | 0) && !S.final) { S.P.forEach(p => coins(p, 5 + S.world * 2)); }
      bank = Math.min(9, bank + dt * (.7 + mins() * .29) * crowd()); while (bank >= 1 && S.E.length < 175) { bank--; spawn(pick(pool())); }
      if (S.t > horde) { horde += 25; const [x, y] = edge(); gang((6 + mins() * 1.3) * crowd() | 0, x, y, 6); }
      if (!S.final && mids < 4 && S.t >= 60 * (mids + 1)) { const e = spawn(W().boss[mids], { z: 3, hp: [70, 120, 170, 200][mids] * tough() * (1 + .2 * (n() - 1)) }); S.boss = e.id; ev('n', 'boss', mids++); }
      if (!S.final && S.t >= D.END) { S.final = true; S.B0 = S.t; for (const e of S.E) ev('k', e.x, e.y, e.r); S.E = []; S.Q = []; const hp = S.BOSS * W().hp * (1 + .75 * (n() - 1)), e = spawn(W().boss[4], { z: 4, hp }); S.boss = e.id; bank = 0; ev('n', 'final', 0); }
    };
    S.BOSS = 26000;
    const over = () => { S.ph = 'over'; ev('n', 'over', 0); }, coins = (p, c) => { c = Math.max(1, Math.round(c * (1 + .2 * (p.meta.coin || 0)) / (1 + .22 * (n() - 1))));      // teams finish more quests, so each pays a little less
      p.got += c; ev('c', p.id, c); };

    // ---- presents ----
    const fusable = p => { if (p.gems < D.FUSE) return []; const L = p.w.filter(w => w.l === D.WMAX && D.BASE.includes(w.k)).map(w => w.k), out = []; for (const a of L) for (const b of L) { const s = a < b && D.fuse(a, b); if (s && !p.w.some(w => w.k === s)) out.push(s); } return out; };
    const offers = p => {
      const has = Object.fromEntries(p.w.map(w => [w.k, w.l])), bag = []; for (const w of p.w) if (w.l < D.WMAX) bag.push([['w', w.k, w.l + 1], 3.4]);
      if (p.w.length < D.SLOTS) { const friends = D.BASE.filter(b => !has[b] && p.w.some(w => D.fuse(w.k, b))); for (const b of D.BASE) if (!has[b]) bag.push([['w', b, 1], friends.includes(b) ? 2.4 : p.w.length > 2 ? 0 : .7]); }
      for (const g of D.GEA) { const l = p.g[g] || 0; if (l < D.GMAX) bag.push([['g', g, l + 1], g === 'heart' ? 1.1 : .8]); }
      const out = fusable(p).slice(0, 2).map(s => ['w', s, 1]), want = 3 + (p.meta.card || 0); while (out.length < want && bag.length) { let t = 0; for (const b of bag) t += b[1]; if (!t) break; t *= R(); let i = 0; while (i < bag.length - 1 && (t -= bag[i][1]) > 0) i++; out.push(bag.splice(i, 1)[0][0]); }
      if (!out.length) out.push(['h', 'food', 1], ['h', 'coin', 1]); return out;
    };
    const take = (p, [t, k, l]) => {
      if (t === 'w') { const s = D.WEAPONS[k]; if (s.of && l === 1) { p.gems -= D.FUSE; p.w = p.w.filter(w => !s.of.includes(w.k)); p.w.push({ k, l: 1, t: .3 }); ev('u', p.id, k); } else { const w = p.w.find(q => q.k === k); if (w) w.l = l; else p.w.push({ k, l: 1, t: .3 }); } }
      else if (t === 'g') { p.g[k] = l; if (k === 'heart') { p.mh++; p.hp = Math.min(p.mh, p.hp + 2); } } else if (k === 'food') p.hp = p.mh; else coins(p, 5);
    };
    const settle = () => {
      if (S.ph !== 'pick') return; for (const p of S.P) if (!p.offer && p.owed > 0) { p.owed--; p.offer = offers(p); S.wait = 20; }
      if (S.P.some(p => p.offer)) return; S.ph = S.after; if (S.ph === 'fight') { S.freeze = .35; S.P.forEach(p => { p.inv = Math.max(p.inv, 1); }); }
    };
    const gain = (k, m = 1, p) => {
      if (k === 'xp') { S.xp += m; while (S.xp >= S.need) { S.xp -= S.need; S.lvl++; S.need = Math.round((4 + S.lvl * 2.6 + S.lvl * S.lvl * .3) * crowd()); S.P.forEach(q => q.owed++); } }
      else if (k === 'food') S.P.forEach(q => { if (!q.down) q.hp = Math.min(q.mh, q.hp + 1); }); else if (k === 'coin') S.P.forEach(q => coins(q, m));
      else if (k === 'gift') { const t = R() * 5 | 0; ev('G', p ? p.id : 0, t); if (t === 0) S.drops.forEach(d => { if (d.k === 'xp' && !d.to && p) { d.to = p; d.v = .22; ev('g', d.id, p.id); } }); if (t === 1) S.E.forEach(e => { if (!e.q) e.frz = e.boss ? 1.5 : 4; }); if (t === 2) gain('xp', Math.ceil(S.need * .7)); if (t === 3) gain('coin', 4); if (t === 4) { gain('food'); gain('food'); } if (t === 0 && !S.drops.some(d => d.k === 'xp')) gain('xp', Math.ceil(S.need * .4)); }
    };
    const drop = (k, x, y, m = 1, wide = .7) => { if (k === 'xp' && S.drops.length > 150) { const o = S.drops.find(d => d.k === 'xp' && !d.to); if (o) { o.n += m; return; } } const d = { id: did = did % 60000 + 1, k, n: m, x: clamp(x + (R() - .5) * wide, -HALF, HALF), y: clamp(y + (R() - .5) * wide, -HALF, HALF), to: null }; S.drops.push(d); ev('d', d.id, D.PUPS.indexOf(k), d.x, d.y, m > 3 ? 1 : 0); };
    const clearAt = (x, y, k) => { if (Math.abs(x) > HALF - k - 1 || Math.abs(y) > HALF - k - 1) return false; for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) if (solidAt(cell(x) + i, cell(y) + j)) return false; return true; };
    const gift = () => { for (let i = 0; i < 20; i++) { const x = (R() * 2 - 1) * (HALF - 2), y = (R() * 2 - 1) * (HALF - 2); if (hyp(x, y) > 9 && clearAt(x, y, 0) && !S.drops.some(d => d.k === 'gift' && hyp(d.x - x, d.y - y) < 9)) return drop('gift', x, y, 1, 0); } };

    // ---- quests ----
    const inside = (q, r, x = q.x, y = q.y) => up().filter(p => hyp(p.x - x, p.y - y) < r);
    const spot = (lo, hi, k, dir) => { const p = pick(up().length ? up() : S.P); for (let i = 0; i < 90; i++) { const a = i < 40 && dir != null ? dir + (R() - .5) * 1.6 : R() * TAU, d = lo + R() * (hi - lo), x = p.x + Math.sin(a) * d, y = p.y + Math.cos(a) * d; if (clearAt(x, y, k) && S.Q.every(q => hyp(q.x - x, q.y - y) > 12) && L().soups.every(s => hyp(s[0] - x, s[1] - y) > 5)) return [cell(x), cell(y)]; } return null; };
    const quest = (k, z = 1, dir) => {
      const at = spot(...D.TIERS[z].far, 2, dir); if (!at) return false; const q = { id: qid = qid % 9999 + 1, k, z, x: at[0], y: at[1], gx: 0, gy: 0, pr: 0, parts: [], by: new Set(), am: 0, hot: 0 };
      if (k === 'ducks') { for (let i = 0; i < [0, 2, 3, 4][z]; i++) for (let t = 0; t < 40; t++) { const a = R() * TAU, d = [0, 5, 6, 8][z] + R() * 3, x = q.x + Math.sin(a) * d, y = q.y + Math.cos(a) * d; if (clearAt(x, y, 0)) { q.parts.push([x, y, -1]); break; } } if (q.parts.length < 2) return false; }
      if (k === 'pads') for (let i = 0, m = [0, 3, 4, 6][z], d = [0, 2.6, 3, 3.6][z]; i < m; i++) { const a = i / m * TAU, x = q.x + Math.sin(a) * d, y = q.y + Math.cos(a) * d; if (!clearAt(x, y, 0)) return false; q.parts.push([x, y, 0]); }
      if (k === 'cart') { let ok = false; for (let t = 0; t < 60 && !ok; t++) { const a = R() * TAU, d = [0, 6, 9, 13][z] + R() * 2, gx = q.x + Math.sin(a) * d, gy = q.y + Math.cos(a) * d; ok = clearAt(gx, gy, 1); for (let s = 0; ok && s < d; s++) if (!clearAt(q.x + Math.sin(a) * s, q.y + Math.cos(a) * s, 0)) ok = false; if (ok) { q.gx = gx; q.gy = gy; q.x0 = q.x; q.y0 = q.y; q.len = d; } } if (!ok) return false; }
      if (k === 'gold') q.e = spawn('slime', { x: q.x, y: q.y, q: q.id, gold: z, z: 0, hp: [0, 26, 60, 110][z] * tough() }); if (k === 'nest') q.e = spawn('nest', { x: q.x, y: q.y, q: q.id, z: 0, hp: [0, 45, 100, 190][z] * tough() }); if (k === 'champ') { const c = W().pool[9].concat(W().boss); q.e = spawn(pick(c), { x: q.x, y: q.y, q: q.id, z: z === 3 ? 3 : 2, hp: [0, 0, 110, 210][z] * tough() }); }
      S.Q.push(q); return true;
    };
    S.quest = quest;
    // Three new quests. Three star ones take turns: after finishing one, the next batch has none.
    const batch = () => {
      const z = hard > 0 ? (R() < .55 ? [1, 2, 2] : [1, 1, 2]) : R() < .75 ? [1, 2, 3] : [1, 1, 2]; if (first) { first = false; z[1] = 1; z[2] = 2; } hard--; const dir = R() * TAU, used = new Set([qlast]);
      z.forEach((t, i) => { for (let g = 0; g < 14; g++) { const c = D.QUE.filter(k => !used.has(k) && t >= (D.QUESTS[k].min || 1)), k = pick(c); if (quest(k, t, dir + i * TAU / 3)) { used.add(k); return; } } }); for (let g = 0; g < 60 && !S.Q.some(q => q.z === 1); g++) quest(pick(['circle', 'gold', 'nest', 'pads']), 1); ev('q', S.Q.map(q => [D.QUE.indexOf(q.k), q.z]));
    };
    // Treasure for everybody: free weapon levels, and one more when friends did it together.
    const treasure = q => {
      const T = D.TIERS[q.z], team = q.by.size > 1, x = q.x, y = q.y; for (const p of S.P) {
        const got = []; p.gems += T.gems; for (let i = 0; i < Math.min(3, T.gems); i++) got.push(['x', 'gem', 1]); for (let i = T.up + (team ? 1 : 0) + (q.z > 1 && R() < .3 * (p.meta.chest || 0) ? 1 : 0); i--;) { const f = fusable(p); if (f.length) { take(p, ['w', f[0], 1]); got.push(['w', f[0], 1]); continue; } const c = pick(p.w.filter(w => w.l < D.WMAX)), o = c ? ['w', c.k, c.l + 1] : null; if (o) { take(p, o); got.push(o); } else { coins(p, 1); got.push(['h', 'coin', 1]); } }
        coins(p, T.coins + (team ? 2 : 0)); if (!p.down) p.hp = Math.min(p.mh, p.hp + q.z); ev('T', p.id, team ? 1 : 0, got, q.z); }
      for (let i = 0; i < 4 + q.z * 5; i++) drop('xp', x, y, 1 + (mins() * .5 | 0), 4); ev('Y', x, y, q.z); S.hold = 2;      // time to enjoy it before the next present
      if (q.z === 3) hard = 1; qlast = q.k;
    };
    const quests = dt => {
      for (const q of S.Q.slice()) {
        let done = false, busy = false; const who = r => { const L = inside(q, r); L.forEach(p => q.by.add(p.id)); return L.length; };
        if (q.k === 'circle') { const c = who(2.5); busy = c > 0; q.pr = c ? q.pr + dt * (c === 1 ? 1 : c === 2 ? 2 : 3) / [0, 5, 8, 12][q.z] : Math.max(0, q.pr - dt * .04); done = q.pr >= 1; }
        if (q.k === 'cart') { const c = who(1.9); busy = c > 0; if (c) { q.pr = Math.min(1, q.pr + dt * (1 + c * .6) / q.len); q.x = q.x0 + (q.gx - q.x0) * q.pr; q.y = q.y0 + (q.gy - q.y0) * q.pr; } done = q.pr >= 1; }
        if (q.k === 'pads') { for (const t of q.parts) { if (up().some(p => hyp(p.x - t[0], p.y - t[1]) < .85 && q.by.add(p.id))) t[2] = [0, 6.5, 6.5, 8][q.z]; else t[2] = Math.max(0, t[2] - dt); } const c = q.parts.filter(t => t[2] > 0).length; busy = c > 0; q.pr = c / q.parts.length; done = q.pr >= 1; }
        if (q.k === 'ducks') { for (const t of q.parts) { if (t[2] === -2) continue; if (t[2] === -1) { const p = inside(q, 1.4, t[0], t[1])[0]; if (p) { t[2] = p.id; q.by.add(p.id); ev('D', t[0], t[1]); } continue; } const p = S.P.find(a => a.id === t[2]); busy = true; if (!p || p.down) { t[2] = -1; continue; } if (hyp(t[0] - q.x, t[1] - q.y) < 2.6) { t[2] = -2; ev('D', q.x, q.y); continue; } const gap = .9 + q.parts.filter(o => o[2] === t[2] && o !== t && q.parts.indexOf(o) < q.parts.indexOf(t)).length * .7, d = hyp(p.x - t[0], p.y - t[1]); if (d > gap) { const v = Math.min(d - gap, dt * (d > 5 ? 9 : 5)); t[0] += (p.x - t[0]) / d * v; t[1] += (p.y - t[1]) / d * v; } } const c = q.parts.filter(t => t[2] === -2).length; q.pr = c / q.parts.length; done = q.pr >= 1; }
        if (q.e) { q.x = q.e.x; q.y = q.e.y; q.pr = 1 - Math.max(0, q.e.hp) / q.e.mh; busy = q.pr > 0 && inside(q, 9).length > 0; if (busy) who(9); done = q.e.hp <= 0; }
        // the braver the quest, the more monsters rush in to stop it
        if (busy && !done && q.z > 1 && (q.am -= dt) <= 0) { q.am = [0, 0, 6, 5][q.z]; const p = pick(inside(q, 12)) || up()[0]; if (p) { const a = R() * TAU, x = p.x + Math.sin(a) * 9, y = p.y + Math.cos(a) * 9; gang(([0, 0, 4, 8][q.z] + mins() * [0, 0, .5, 1][q.z]) * crowd() | 0, x, y, 5); if (q.z === 3 && q.hot++ % 2 === 0) spawn(pick(pool()), { x, y, z: 1 }); } }
        if (done && S.Q.includes(q)) {       // the others go away, unless a friend is busy with one right now
          treasure(q); const keep = o => o !== q && S.P.some(p => !p.down && !q.by.has(p.id) && (hyp(p.x - o.x, p.y - o.y) < 4 || o.parts.some(t => o.k === 'ducks' && t[2] === p.id))); S.E = S.E.filter(e => !e.q || S.Q.some(o => o.id === e.q && keep(o))); S.Q = S.Q.filter(keep); qwait = 1.5; return;
        }
      }
      if (!S.Q.length && !S.final && S.t < D.END - 6 && (qwait -= dt) <= 0) { batch(); qwait = 1; }
    };

    // ---- hurting things ----
    const hurt = (e, dmg, o = {}) => {
      if (e.hp <= 0) return; if (e.z === 4 && !o.sup) dmg *= .45; e.dn += Math.min(dmg, 99999); if (src) src.p.dealt[src.k] = (src.p.dealt[src.k] || 0) + Math.min(dmg, e.hp); if (o.dot) e.dk = 1; e.hp -= dmg; e.hit = 2; if (o.slow) e.slow = Math.max(e.slow, o.slow); if (o.frz) e.frz = Math.max(e.frz, e.boss || e.q ? o.frz * .15 : o.frz); if (o.burn) { e.burn = 3; e.bs = src; e.bd = Math.max(e.bd, o.burn); }
      if (o.kx != null && !e.boss && !e.q) { const l = hyp(o.kx, o.ky) || 1, k = (o.kn || 3) / (e.big ? 2.5 : 1); e.kx = o.kx / l * k; e.ky = o.ky / l * k; }
      if (e.hp > 0) return; tell(e); S.kills++; ev('k', e.x, e.y, e.r);
      if (e.z === 4) { S.won = true; S.P.forEach(p => { p.down = false; coins(p, 40 * (1 + S.world * .5)); }); S.ph = 'win'; ev('n', 'win', 0); return; } if (e.q) return;
      if (e.boss) { for (let i = 0; i < 12; i++) drop('xp', e.x, e.y, 3, 4); for (let i = 0; i < 6; i++) drop('coin', e.x, e.y, 2, 4); drop('gift', e.x, e.y); drop('food', e.x, e.y); return; }
      drop('xp', e.x, e.y, e.xp); const r = R(); if (R() > .985) drop('food', e.x, e.y); else if (r > 1 - .02 / crowd()) drop('coin', e.x, e.y);
    };
    const tell = e => { if (e.dn >= .5) ev('#', e.x, e.y, Math.round(e.dn), e.boss || e.k === 'nest' ? 3 : e.z ? 2 : 1, e.dk || 0); e.dn = 0; e.dk = 0; e.dt = .13; };        // damage to show, gathered up so a fast weapon makes one number and not five
    const blast = (x, y, r, dmg, o = {}, kind = 0) => { ev('e', x, y, r, kind); for (const e of S.E) if (hyp(e.x - x, e.y - y) < r + e.r) hurt(e, dmg, { kx: e.x - x, ky: e.y - y, kn: 4, ...o }); };
    const near = (x, y, r, skip) => { let b = null, bd = r; for (const e of S.E) if (e.hp > 0 && e !== skip) { const d = hyp(e.x - x, e.y - y) - e.r; if (d < bd) { bd = d; b = e; } } return b; };
    const shot = (kind, own, x, y, a, v, life, o) => { const s = { id: sid = sid % 60000 + 1, k: SHOTS.indexOf(kind), own, x, y, vx: Math.sin(a) * v, vy: Math.cos(a) * v, life, t: 0, r: .3, sc: 1, pierce: 0, hits: new Set(), sup, src, ...o }; S.shots.push(s); ev('s', s.id, s.k, own ? own.id : -1, x, y, s.vx, s.vy, life, s.sc, s.back ? 1 : 0); return s; };
    const ouch = (p, m = 1) => {
      if (p.down || p.inv > 0 || S.ph !== 'fight') return; if (R() < .07 * (p.meta.dodge || 0)) { p.inv = .8; ev('b', p.id); return; } p.inv = 1.3; ev('h', p.id); if (p.sh > 0) { p.sh--; return; } p.hp -= m; if (p.hp > 0) return;
      p.hp = 0; p.down = true; p.rev = 0; ev('f', p.id); if (!up().length) S.lost = 1.6;
    };
    const rise = (p, hp) => { p.down = false; p.rev = 0; p.hp = Math.min(p.mh, hp); p.inv = 3; ev('r', p.id); for (const e of S.E) { const a = e.x - p.x, b = e.y - p.y, d = hyp(a, b) || 1; if (d < 4 && !e.boss && !e.q) { e.kx = a / d * 12; e.ky = b / d * 12; e.frz = 1; } } };

    // ---- weapons: eight levels each, and every level does something you can see ----
    let src = null;      // who and which weapon is doing the damage right now, for the end screen
    let sup = false; const fire = (p, w) => {      // sup: this damage comes from a super weapon, which gets through the final boss's armor
      const l = w.l, A = areaOf(p), dm = v => v * p.dm, aim = near(p.x, p.y, 8.5), to = e => Math.atan2(e.x - p.x, e.y - p.y), a = aim ? to(aim) : p.f, c = s => N(s, l), u = grow(l, .2), U = grow(l, .15);
      const many = (k, c, spread, v, life, o) => { for (let i = 0; i < c; i++) shot(k, p, p.x, p.y, a + (i - (c - 1) / 2) * spread, v, life, { ...o }); };
      const swing = (ang, half, r, dmg, o, kind) => { ev('a', p.id, ang, half, r, kind); for (const e of S.E) { const dx = e.x - p.x, dy = e.y - p.y; if (hyp(dx, dy) < r + e.r && Math.abs(((Math.atan2(dx, dy) - ang) % TAU + TAU * 1.5) % TAU - Math.PI) <= half + .25) hurt(e, dm(dmg), { kx: dx, ky: dy, kn: 5, sup, ...o }); } };
      const strike = (c, r, dmg, o, kind) => { const T = S.E.filter(e => e.hp > 0 && hyp(e.x - p.x, e.y - p.y) < r); for (let i = 0; i < c && T.length; i++) { const e = T.splice(R() * T.length | 0, 1)[0]; ev('z', e.x, e.y, kind); hurt(e, dm(dmg), { ...o, sup }); } };
      switch (w.k) {
        case 'sword': { const r = (1.95 + l * .09) * A; if (!near(p.x, p.y, r + .7)) return .15; swing(a, 1.25, r, 12 * u, {}, 0); if (l > 3) swing(a + Math.PI, 1.25, r, 12 * u, {}, 0); return l > 6 ? .75 : .95; }
        case 'bow': if (!aim) return .2; many('arrow', c('11223345'), .16, 12, .85, { dmg: dm(11 * grow(l, .14)), pierce: c('01112233'), r: .3 }); return .8;
        case 'fire': if (!aim) return .2; many('fireball', c('11122233'), .5, 8, 1.1, { dmg: dm(14 * u), ex: (1.25 + l * .09) * A, burn: dm(3 * u), r: .35, sc: 1 + l * .05 }); return 1.5;
        case 'ice': if (!aim) return .2; many('snow', c('12233445'), .28, 9, 1, { dmg: dm(10 * grow(l, .14)), pierce: c('11112223'), slow: 2.2, r: .35 }); return 1.05;
        case 'boom': if (!aim) return .2; many('boomer', c('11222334'), .7, 11, 2.6, { dmg: dm(10 * u), pierce: 99, back: 1, r: .5 * A, sc: A }); return 1.7;
        case 'zap': if (!near(p.x, p.y, 7)) return .2; strike(c('22334567'), 7.5, 15 * u, {}, 0); return 1.4;
        case 'bomb': { if (!aim) return .2; for (let i = 0; i < c('11122233'); i++) { const e = i ? pick(S.E) : aim, k = Math.min(1, 6 / (hyp(e.x - p.x, e.y - p.y) || 1)), x = p.x + (e.x - p.x) * k, y = p.y + (e.y - p.y) * k, r = (1.85 + l * .09) * A; S.late.push({ t: .75, x, y, r, dmg: dm(26 * u), kind: 1, src }); ev('m', p.x, p.y, x, y, .75, r, 0); } return 2.3; }
        case 'orbit': case 'ring': return 9;
        case 'blaze': { const r = (2.8 + l * .1) * A; if (!near(p.x, p.y, r + .5)) return .15; swing(a, Math.PI, r, 72 * U, { burn: dm(16 * U) }, 1); return .8; }
        case 'volcano': { const T = S.E.filter(e => hyp(e.x - p.x, e.y - p.y) < 9); if (!T.length) return .2; for (let i = 0; i < c('44556677'); i++) { const e = pick(T); S.late.push({ t: .5 + i * .1, x: e.x, y: e.y, r: 1.7 * A, dmg: dm(62 * U), burn: dm(10 * U), kind: 0, sup, src }); ev('m', e.x + 3, e.y - 3, e.x, e.y, .5 + i * .1, 1.7 * A, 1); } return 1.1; }
        case 'kaboom': if (!aim) return .2; many('kaboomer', c('33445566'), .55, 12, 2.8, { dmg: dm(30 * U), pierce: 99, back: 1, r: .6 * A, sc: 1.3 * A, pop: 1.2 * A }); return 1.5;
        case 'blizzard': if (!aim) return .2; many('flake', c('44556677'), .5, 12, 2.8, { dmg: dm(48 * U), pierce: 99, back: 1, r: .75 * A, sc: 1.4 * A, frz: 1, slow: 3 }); return 1.4;
        case 'storm': if (!near(p.x, p.y, 8)) return .2; strike(7 + l, 8.5, 46 * U, { slow: 2.5, frz: .4 }, 1); return .85;
        case 'stars': if (!aim) return .2; for (let i = 0, m = 9 + l; i < m; i++) shot('starshot', p, p.x, p.y, a + i / m * TAU, 10, .8, { dmg: dm(38 * U), pierce: 1, r: .35 }); return .95;
        case 'swords': if (!aim) return .2; many('swordshot', c('55566778'), .2, 14, .8, { dmg: dm(50 * U), pierce: 99, r: .45 * A, sc: A }); return .75;
      } return 1;
    };
    const land1 = (s, e) => {       // a shot touches a monster
      s.hits.add(e.id); const o = { sup: s.sup, slow: s.slow, frz: s.frz, burn: s.burn, kx: s.vx, ky: s.vy, kn: s.kn };
      if (s.ex) blast(s.x, s.y, s.ex, s.dmg, { slow: s.slow, burn: s.burn, kn: 3, sup: s.sup }, 0); else { hurt(e, s.dmg, s.back ? { ...o, kx: null } : o); if (s.pop) blast(e.x, e.y, s.pop, s.dmg, { sup: s.sup }, 1); }
      return s.pierce-- <= 0;
    };
    S.act = (p, a) => {
      if (!p || !Array.isArray(a)) return; const [t, v] = a;
      if (t === 'pick' && S.ph === 'pick' && p.offer) { const o = p.offer[v | 0]; if (!o) return; take(p, o); p.offer = null; settle(); }
    };

    // ---- one tick ----
    S.step = dt => {
      S.clock += dt; if (S.ph === 'pick') { if (n() > 1 && (S.wait -= dt) <= 0) { S.P.forEach(p => { if (p.offer) { take(p, p.offer[0]); p.offer = null; } }); settle(); } return; }
      if (S.ph !== 'fight') return; if (S.freeze > 0) { S.freeze -= dt; return; }
      const alive = up(); flow(dt);
      quests(dt);
      // heroes
      for (const p of S.P) {
        p.inv = Math.max(0, p.inv - dt); p.dm = (1 + .12 * (p.g.muscle || 0)) * (1 + .08 * (p.meta.dmg || 0));
        if (p.down) { let help = 0; for (const q of alive) if (hyp(q.x - p.x, q.y - p.y) < 1.9) help++; p.rev = help ? p.rev + dt * help / 2.2 : p.rev + dt / 18; if (p.rev >= 1) rise(p, Math.ceil(p.mh / 2)); continue; }
        if (L().soups.some(s => hyp(s[0] - p.x, s[1] - p.y) < 2.75)) { p.soup += dt; if (p.soup > 2.2 / (1 + .35 * (p.meta.soup || 0))) { p.soup = 0; if (p.hp < p.mh) { p.hp++; ev('+', p.id); } else if (p.sh < 1) { p.sh++; ev('+', p.id); } } } else p.soup = 1;
        if (p.meta.regen && p.hp < p.mh && (p.rg += dt) > [0, 45, 32, 22][p.meta.regen]) { p.rg = 0; p.hp++; ev('+', p.id); }
        const quick = (1 + .09 * (p.g.glove || 0)) * (1 + .05 * (p.meta.cd || 0)); for (const w of p.w) if ((w.t -= dt * quick) <= 0) { sup = D.SUPER.includes(w.k); src = { p, k: w.k }; w.t = fire(p, w); sup = false; src = null; }
        p.tick -= dt; if (p.tick <= 0) { p.tick = .1; for (const w of p.w) { const o = spin(w.k, w.l, areaOf(p)); if (!o) continue; src = { p, k: w.k }; for (let i = 0; i < o.n; i++) { const a = S.clock * o.v + i / o.n * TAU, x = p.x + Math.sin(a) * o.r, y = p.y + Math.cos(a) * o.r; for (const e of S.E) if (e.orb < S.clock && hyp(e.x - x, e.y - y) < e.r + .42) { e.orb = S.clock + .4; hurt(e, o.dmg * p.dm, { kx: e.x - p.x, ky: e.y - p.y, kn: 4, sup: w.k !== 'orbit' }); if (w.k === 'ring') { const z = near(e.x, e.y, 3, e); if (z) { ev('z', z.x, z.y, 0); hurt(z, o.dmg * p.dm, { sup: 1 }); } } } } } }
      }
      src = null;
      // things in the air
      for (let i = S.shots.length; i--;) {
        const s = S.shots[i]; src = s.src; let end = !fly(s, s.own && !s.own.down ? s.own : null, dt), gone = false;
        if (!end && s.foe) { for (const p of alive) if (hyp(p.x - s.x, p.y - s.y) < .55) { ouch(p); gone = true; } if (!gone && solidAt(cell(s.x), cell(s.y))) gone = true; }
        else if (!end) { if (s.back && !s.turned && s.t > s.life * .3) { s.turned = true; s.hits.clear(); } for (const e of S.E) if (e.hp > 0 && !s.hits.has(e.id) && hyp(e.x - s.x, e.y - s.y) < e.r + s.r) { if (land1(s, e)) { gone = true; break; } } }
        if (end && s.ex) blast(s.x, s.y, s.ex, s.dmg, { burn: s.burn }, 0); if (gone) ev('x', s.id); if (end || gone) S.shots.splice(i, 1);
      }
      src = null; for (let i = S.late.length; i--;) { const m = S.late[i]; src = m.src; if ((m.t -= dt) <= 0) { S.late.splice(i, 1); blast(m.x, m.y, m.r, m.dmg, { burn: m.burn, kn: 6, sup: m.sup }, m.kind); } }
      src = null;
      // monsters
      const buckets = new Map(); for (const e of S.E) { const k = ck(cell(e.x), cell(e.y)), l = buckets.get(k); l ? l.push(e) : buckets.set(k, [e]); }
      for (const e of S.E) {
        if (e.hit) e.hit--; if (e.burn > 0) { e.burn -= dt; e.bt = (e.bt || 0) + dt; if (e.bt > .5) { e.bt = 0; src = e.bs; hurt(e, e.bd * .5, { dot: 1 }); src = null; } } if (e.hp <= 0) continue; if ((e.dt -= dt) <= 0 && e.dn) tell(e);
        e.x += e.kx * dt; e.y += e.ky * dt; e.kx *= Math.max(0, 1 - 9 * dt); e.ky *= Math.max(0, 1 - 9 * dt); if (e.frz > 0) { e.frz -= dt; continue; } e.slow = Math.max(0, e.slow - dt);
        let t = null, td = 1e9; for (const p of alive) { const d = hyp(p.x - e.x, p.y - e.y); if (d < td) { td = d; t = p; } } if (!t) { t = S.P[0]; if (!t) continue; td = hyp(t.x - e.x, t.y - e.y); }
        if (e.k === 'nest') { e.cd -= dt; if (td < 11 && e.cd <= 0 && S.E.length < 150) { e.cd = 2.6; for (let i = 0; i < 1 + (n() > 1 ? 1 : 0); i++) spawn(pick(pool()), { x: e.x + R() * 2 - 1, y: e.y + 1.2 }); } if (!t.down && td < 1.3) ouch(t); continue; }
        if (e.q && !e.gold && td > 11) continue; if (!e.q && td > 17) { [e.x, e.y] = edge(); continue; }       // left far behind: come back in near somebody
        let ax = (t.x - e.x) / (td || 1), ay = (t.y - e.y) / (td || 1), v = e.spd * (e.slow > 0 ? .5 : 1); if (!alive.length) v *= -.5;
        if (e.gold) {       // the golden slime hops away, and stops now and then to catch its breath
          e.cd -= dt; if (e.cd < -1.3) e.cd = 2.6; v = td < 7 && e.cd > 0 ? [0, 3.1, 3.5, 3.8][e.gold] * (e.slow > 0 ? .7 : 1) : 0; ax = -ax - e.x / HALF * .9; ay = -ay - e.y / HALF * .9; const l = hyp(ax, ay) || 1; ax /= l; ay /= l;
        } else if (e.boss) {       // a big shake first, then a rush, a few helpers, or a ring of seeds
          const last = e.z === 4, rage = last && S.t - S.B0 > 60; if (last) { e.hp = Math.min(e.mh, e.hp + e.mh * (rage ? .016 + (S.t - S.B0 - 60) * .0006 : .008) * dt); if (rage) v *= 1.7; if (rage && !e.rage) { e.rage = 1; ev('n', 'rage', 0); } }
          e.cd -= dt; if (e.act === 'wind') { v = 0; if ((e.at -= dt) <= 0) { e.act = 'rush'; e.at = .75; e.rx = ax; e.ry = ay; } } else if (e.act === 'rush') { ax = e.rx; ay = e.ry; v = 7.5; if ((e.at -= dt) <= 0) e.act = ''; } else if (e.cd <= 0) { e.cd = last ? (rage ? 2.2 : 3.4) : 5; const m = e.alt = ((e.alt || 0) + 1) % (last ? 3 : 2); if (m === 1) { e.act = 'wind'; e.at = last ? .8 : 1; ev('w', e.id); } else if (m === 0) { gang(3 + n() + (last ? 5 : 0), e.x, e.y, 4); ev('e', e.x, e.y, 2, 3); } else { const c = 12, o = R() * TAU; for (let i = 0; i < c; i++) shot('seed', null, e.x, e.y, o + i / c * TAU, 4, 3, { foe: 1 }); } }
        } else if (e.shoot) { e.cd -= dt; if (td < 6.5) { if (td < 5) v *= .1; if (e.cd <= 0) { e.cd = 3.4; shot('seed', null, e.x, e.y, Math.atan2(ax, ay), 3.4, 3, { foe: 1 }); } } }
        for (const q of buckets.get(ck(cell(e.x), cell(e.y))) || []) if (q !== e) { const a = e.x - q.x, b = e.y - q.y, d = hyp(a, b), m = (e.r + q.r) * .85; if (d < m && d > .001) { const k = (m - d) / m * 2.2 * dt * (q.boss ? 2 : 1); e.x += a / d * k; e.y += b / d * k; } }
        if (e.side) { const k = e.side; [ax, ay] = [ax * .2 - ay * k, ay * .2 + ax * k]; } e.x += ax * v * dt; e.y += ay * v * dt;
        if (!e.fly && !e.thru && !e.boss) { bump(e, solidAt, Math.min(.45, e.r)); if ((e.st -= dt) <= 0) { const m = hyp(e.x - e.sx, e.y - e.sy); e.side = e.side ? 0 : m < v * .25 && td > 1.4 && v > .3 ? (R() < .5 ? 1 : -1) : 0; e.st = e.side ? 1 : .6; e.sx = e.x; e.sy = e.y; } }       // stuck behind something: step sideways for a moment
        e.x = clamp(e.x, -HALF - 1, HALF + 1); e.y = clamp(e.y, -HALF - 1, HALF + 1); if (!e.gold && !t.down && td < e.r * .9 + .3) ouch(t, e.z > 2 || e.z && S.t > 150 ? 2 : 1);
      }
      S.E = S.E.filter(e => e.hp > 0);
      // pick things up
      for (let i = S.drops.length; i--;) { const d = S.drops[i]; if (!d) continue; if (!d.to) { let bd = 99; for (const p of alive) { const q = hyp(p.x - d.x, p.y - d.y), r = d.k === 'gift' ? 1.2 : 1.7 * (1 + .35 * (p.g.magnet || 0) + .2 * (p.meta.mag || 0)); if (q < r && q < bd) { bd = q; d.to = p; d.v = .22; } } if (d.to) ev('g', d.id, d.to.id); } else if ((d.v -= dt) <= 0) { S.drops.splice(i, 1); gain(d.k, d.k === 'xp' ? d.n * (1 + .08 * (d.to.meta.xp || 0)) : d.n, d.to); } }
      // everyone in a bubble at once
      if (S.lost > 0 && !up().length) { if ((S.lost -= dt) <= 0) { if (S.lives > 0) { S.lives--; S.P.forEach(p => rise(p, Math.ceil(p.mh * .6))); } else return over(); } }
      if (S.ph === 'win') return;
      if (S.hold > 0) S.hold -= dt; else if (S.P.some(p => p.owed > 0)) { S.after = 'fight'; S.ph = 'pick'; settle(); }
    };

    // ---- what everyone else needs to know ----
    const r1 = v => Math.round(v * 10) / 10;
    S.info = () => { const b = S.boss && S.E.find(e => e.id === S.boss); return {
      g: [S.ph, Math.min(15, mins() | 0), S.world, Math.floor(S.xp), S.need, S.lives, b ? Math.ceil(b.hp / b.mh * 50) / 50 : -1, S.ph === 'pick' && n() > 1 ? Math.ceil(S.wait) : 0, S.won ? 1 : 0, S.kills, S.lvl, S.final ? 1 : 0],
      p: S.P.map(p => ({ i: p.id, u: p.uid, h: p.hero, hp: p.hp, mh: p.mh, sh: p.sh, d: p.down ? 1 : 0, rv: r1(p.rev), w: p.w.map(w => [D.WEP.indexOf(w.k), w.l]), g: p.g, at: p.home, o: p.offer, c: p.got, j: p.gems, a: areaOf(p), st: p.statue })),
      q: S.Q.map(q => [q.id, D.QUE.indexOf(q.k), r1(q.x), r1(q.y), Math.round(q.pr * 40) / 40, r1(q.gx), r1(q.gy), q.parts.map(t => [r1(t[0]), r1(t[1]), q.k === 'pads' ? (t[2] > 0 ? 1 : 0) : t[2]]), q.by.size, q.z]),
      s: S.ph === 'win' || S.ph === 'over' ? [...S.P, ...S.gone.values()].map(p => [p.id, p.hero, p.uid, Object.entries(p.dealt).map(([k, v]) => [D.WEP.indexOf(k), Math.round(v)]).filter(w => w[1] > 0).sort((a, b) => b[1] - a[1])]) : 0,
    }; };
    S.snap = () => ({ t: S.t, c: S.clock, p: S.P.map(p => [p.id, p.x, p.y, p.f, p.mv, p.inv > 0 ? 1 : 0]), e: S.E.map(e => [e.id, D.FOE.indexOf(e.k) | e.z << 4, e.x, e.y, (e.hit ? 1 : 0) | (e.slow > 0 ? 2 : 0) | (e.frz > 0 ? 4 : 0) | (e.burn > 0 ? 8 : 0) | (e.boss ? 16 : 0) | (e.rage ? 32 : 0) | (e.act === 'wind' ? 64 : 0) | (e.gold ? 128 : 0)]) });
    return S;
  };
  return { create, walk, fly, spin, speedOf, areaOf, land, SHOTS, TAU, clamp };
})();
if (typeof module !== 'undefined') module.exports = SIM;
