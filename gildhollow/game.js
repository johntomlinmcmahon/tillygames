// Gildhollow: drawing, input, fights and menus. Rules live in rules.js, multiplayer and saves in net.js.
{
  const G = RULES, $ = id => document.getElementById(id), cv = $('cv'), g = cv.getContext('2d');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, uid = () => Math.random().toString(36).slice(2, 10), W = G.W, H = G.H;
  let P = G.newProfile(), R = null;        // P: the explorer. R: the current trip, or null in camp
  let map = null, layer = null, fog = null, rock = null, st = null, F = null, path = [], held = null, stepAt = 0, view = { x: 0, y: 0 }, me = { x: 0, y: 0, lx: 0, ly: 0, lt: 0 };
  let allies = new Map(), dmg = {}, mine = {}, floats = [], people = [], online = false, hudDirty = true, panel = null, hover = null, say = null, gifts = [], acks = [], fx = null, loot = null, sound = true, startFloor = 1, playing = false, bubbles = new Map(), shake = 0;

  // ---- sound ----------------------------------------------------------
  let ac = null;
  const beep = (f, d = .08, type = 'square', v = .035, to = f, at = 0) => { if (!sound || !ac) return; const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d); a.gain.setValueAtTime(v, t); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a).connect(ac.destination); o.start(t); o.stop(t + d); };
  const SFX = { step: () => beep(90, .04, 'triangle', .03, 60), hit: () => beep(220, .06, 'square', .03, 110), hurt: () => beep(130, .1, 'sawtooth', .03, 60), loot: () => [523, 659, 784].forEach((f, i) => beep(f, .09, 'square', .025, f, i * .06)), gilt: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, .16, 'square', .03, f, i * .09)), cast: () => beep(400, .22, 'sawtooth', .03, 1400), down: () => beep(300, .3, 'triangle', .05, 90), level: () => [392, 523, 659, 784].forEach((f, i) => beep(f, .13, 'triangle', .06, f, i * .1)), die: () => [300, 240, 180, 110].forEach((f, i) => beep(f, .25, 'sawtooth', .03, f * .8, i * .2)) };
  addEventListener('pointerdown', () => { if (!ac) try { ac = new AudioContext(); } catch (e) { } if (ac && ac.state === 'suspended') ac.resume().catch(() => { }); }, true);

  // ---- small helpers ----------------------------------------------------
  const log = (t, cls = '') => { const p = document.createElement('p'); p.textContent = t; if (cls) p.className = cls; $('log').append(p); while ($('log').children.length > 5) $('log').firstChild.remove(); setTimeout(() => p.remove(), cls === 'gilt' ? 8000 : 4800); };
  const icon = (c, z = 2) => { const s = document.createElement('canvas'); s.width = c.width; s.height = c.height; s.className = c.smooth ? 'i s' : 'i'; if (c.smooth) z *= .24; s.style.width = c.width * z + 'px'; s.style.height = c.height * z + 'px'; s.getContext('2d').drawImage(c, 0, 0); return s; };
  const icons = []; const ico = (c, z = 2) => { icons.push([c, z]); return `<i data-ico="${icons.length - 1}"></i>`; };
  const paint = (el, html) => { icons.length = 0; el.innerHTML = html(); el.querySelectorAll('[data-ico]').forEach(e => e.replaceWith(icon(...icons[e.dataset.ico]))); };
  const recalc = () => { st = G.stats(P); if (R) { R.hp = Math.min(R.hp, st.hp); R.mp = Math.min(R.mp, st.mp); } hudDirty = true; };
  const save = () => { if (playing) Save.put(P, R); };
  const con = k => P.con[k] || 0;
  const float = (x, y, t, c) => floats.push({ x, y, t, c, at: performance.now() });
  const statText = s => Object.keys(G.STATS).filter(k => s[k]).map(k => `+${s[k]} ${G.STATS[k].toLowerCase()}`).join(', ');
  const itemTip = it => esc(statText(it.st)) + (it.runes ? ` · ${it.runes} power ${it.runes > 1 ? 'stones' : 'stone'}` : '') + (it.pk ? `<br><span class="gt">${esc(G.PERKS[it.pk](it.pv))}</span>` : '');
  // Signs instead of words, wherever a sign will do: the youngest players cannot read yet.
  const sg = (n, z = 1.6) => ico(SPRITES.sign(n), z), WORSE = 'Not as good', arrows = (v, z = 1.5) => v ? `<span class="arr" role="img" aria-label="${v > 0 ? 'Better' : 'Not as good'}">${sg(v > 0 ? 'up' : 'down', z).repeat(1) + Array.from({ length: Math.abs(v) - 1 }, () => sg(v > 0 ? 'up' : 'down', z)).join('')}</span>` : '';
  // Reading aloud, with the voice the device already has.
  let voice = false; try { voice = localStorage.getItem('gildhollow-voice') === '1'; } catch (e) { }
  const aloud = (t, force) => { if (!(voice || force) || !window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = .95; speechSynthesis.speak(u); } catch (e) { } };
  const setVoice = v => { voice = v; try { localStorage.setItem('gildhollow-voice', v ? '1' : '0'); } catch (e) { } if (v) aloud('Reading aloud is on'); else try { speechSynthesis.cancel(); } catch (e) { } const b = $('voice'); b.setAttribute('aria-pressed', v); };
  const cds = {}, buff = { guard: 0, dodge: 0, flurry: 0, ft: 0 }; let zaps = [];
  const aSup = k => (k === 'wing' ? '' : 'a ') + G.SUPPLY[k].name.toLowerCase();
  const relicCount = () => Object.keys(P.arts).length;

  // ---- telling the others ------------------------------------------------
  const tellCamp = () => { if (playing) Net.lobby({ n: P.name, k: P.look, l: P.lvl, a: relicCount(), e: G.lookOf(P), cl: P.cls, c: R && R.listed ? R.code : '', f: R ? R.f : 0, s: say }); };
  const seenHex = () => { let s = ''; for (let i = 0; i < W * H; i += 4) s += ((R.seen[i] | 0) | (R.seen[i + 1] | 0) << 1 | (R.seen[i + 2] | 0) << 2 | (R.seen[i + 3] | 0) << 3).toString(16); return s; };
  const tell = () => { if (R) Net.cave({ c: R.code, n: P.name, k: P.look, l: P.lvl, e: G.lookOf(P), cl: P.cls, bf: buff.guard > 0 ? 1 : buff.dodge > 0 ? 2 : 0, f: R.f, x: R.x, y: R.y, hp: Math.ceil(R.hp), mh: st.hp, dn: R.dn ? 1 : 0, b: Object.keys(R.dead).map(Number).sort((a, b) => b - a).slice(0, 4).map(f => [f, R.dead[f]]), sv: seenHex(), ft: F ? F.m.i : null, dm: mine, s: say, gift: gifts, ack: acks.slice(-6), fx }); };
  const onFloor = () => [...allies.values()].filter(a => a.f === R.f);
  const speak = t => { t = t.trim().slice(0, 90); if (!t) return; say = [t, Date.now()]; bubbles.set('me', { t, at: performance.now() }); tellCamp(); tell(); };
  const hear = (id, s, name, first) => { const b = bubbles.get(id); if (!s || (b && b.stamp === s[1])) return; bubbles.set(id, { t: s[0], stamp: s[1], at: first ? -1e9 : performance.now() }); if (!first && s[0]) log(`${name}: ${s[0]}`); };

  Net.onState = v => { online = v; if (['enter', 'say', 'invite'].includes(panel)) renderPanel(); hudDirty = true; };
  Net.onLobby = list => { const ids = new Set(people.map(p => p.id)); people = list; for (const p of list) if (!p.me && !R) hear('L' + p.id, p.s, p.n, !ids.has(p.id)); hudDirty = true; if (panel === 'enter' || panel === 'invite') renderPanel(); };
  Net.onCave = list => {
    if (!R) return; const live = new Set(list.map(a => a.id)), my = Net.myId();
    for (const [id, a] of allies) if (!live.has(id)) { allies.delete(id); log(`${a.n} left the cave`); gifts = gifts.filter(x => { if (x.to !== id) return true; giveBack(x); return false; }); }
    for (const a of list) {
      const old = allies.get(a.id), jump = !old || old.f !== a.f; a.px = jump ? a.x : old.px; a.py = jump ? a.y : old.py; allies.set(a.id, a);
      if (!old) { log(`${a.n} is in the cave, on floor ${a.f}`); SFX.loot(); } else if (old.f !== a.f) log(`${a.n} went down to floor ${a.f}`); else if (a.dn && !old.dn && a.f === R.f) { log(`${a.n} is down! Walk onto them to help`, 'bad'); SFX.down(); }
      hear(a.id, a.s, a.n, !old);
      for (const [f, bits] of a.b) if (f <= R.f + 60) R.dead[f] = (R.dead[f] | 0) | bits;
      if (a.f === R.f) {
        if (a.sv) for (let i = 0; i < a.sv.length; i++) { const n = parseInt(a.sv[i], 16); for (let b = 0; b < 4; b++) if (n >> b & 1 && i * 4 + b < W * H && !R.seen[i * 4 + b]) { R.seen[i * 4 + b] = 1; fog = null; } }
        for (const m in a.dm) { dmg[m] = dmg[m] || {}; if (a.dm[m] > (dmg[m][a.id] || 0)) { const T = map.mons[m], by = a.dm[m] - (dmg[m][a.id] || 0); dmg[m][a.id] = a.dm[m]; if (T && old) { float(T.x, T.y, by, '#bfe9ff'); if (a.cl === 'wiz') zaps.push({ x: a.x, y: a.y, tx: T.x, ty: T.y, col: '#ff9a3c', big: by > T.max * .15 }); } } }
      }
      for (const x of a.gift) if (x.id && x.to === my && !acks.includes(x.id)) { acks.push(x.id); if (x.it) { take(x.it, `${a.n} gave you`); } else if (x.con) { P.con[x.con] = con(x.con) + 1; log(`${a.n} gave you ${aSup(x.con)}`); } SFX.loot(); hudDirty = true; save(); }
      if (gifts.length) gifts = gifts.filter(x => !a.ack.includes(x.id));
      const e = a.fx; if (e && e.id && old && (!old.fx || old.fx.id !== e.id)) {
        if (e.k === 'revive' && e.to === my && R.dn) { R.dn = 0; R.hp = Math.round(st.hp * .4); log(`${a.n} got you back on your feet`); SFX.level(); }
        if (e.k === 'stun' && F && e.f === R.f && F.m.i === e.x) F.stun = Math.max(F.stun || 0, Math.min(3000, e.n));
        if (e.k === 'mend' && e.f === R.f && !R.dn && Math.abs(e.x - R.x) + Math.abs(e.y - R.y) <= 3) { R.hp = Math.min(st.hp, R.hp + e.n); float(R.x, R.y, '+' + e.n, '#8ff0ad'); }
      }
    }
    settle(); checkKill(); hudDirty = true; tell(); if (panel === 'bag') renderPanel();
  };
  // Gold gear that is handed over also leaves the "as you were" copy, so falling later cannot duplicate it.
  const unsnap = it => { if (!it.gilt) return; const o = JSON.parse(R.snap), i = o.bag.findIndex(b => b.name === it.name); if (i >= 0) o.bag.splice(i, 1); else { const s = G.SLOTS.find(s => o.eq[s] && o.eq[s].name === it.name); if (!s) return; o.eq[s] = null; } R.snap = JSON.stringify(o); };
  const giveBack = x => { if (x.it) P.bag.push(x.it); else P.con[x.con] = con(x.con) + 1; };

  // ---- floors ---------------------------------------------------------
  const isDead = m => !!((R.dead[R.f] | 0) >> m.i & 1);
  const monAt = (x, y) => map.mons.find(m => m.x === x && m.y === y && !isDead(m));
  const objAt = (x, y) => map.objs.find(o => o.x === x && o.y === y && !R.got.includes(o.i));
  const cell = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : map.t[y * W + x];
  const see = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H && !R.seen[y * W + x]) { R.seen[y * W + x] = 1; fog = null; } };
  const reveal = () => { for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) < 4) see(R.x + x, R.y + y); const o = map.rooms.find(o => R.x >= o.x && R.y >= o.y && R.x < o.x + o.w && R.y < o.y + o.h); if (o) for (let y = o.y - 2; y <= o.y + o.h; y++) for (let x = o.x - 1; x <= o.x + o.w; x++) see(x, y); };
  const loadFloor = fresh => {
    map = G.makeFloor(R.code, R.f); F = null; path = []; dmg = {}; mine = {}; floats = []; hover = null; loot = null;
    const lucky = G.luckyChest(R.code, R.f, P) || R.lucky === R.f; for (const o of map.objs) if (o.type === 'maybe') { if (lucky) { o.type = 'chest'; o.kind = 'gilded'; } else o.type = 'none'; }
    if (lucky) R.lucky = R.f;              // fixed once seen, so learning a skill later cannot make it vanish
    if (fresh) { R.x = map.start.x; R.y = map.start.y; R.seen = new Array(W * H).fill(0); R.got = []; R.stood = 0; R.crack = 0; }
    if (R.crack) for (let i = 0; i < W * H; i++) if (map.t[i] === 2) map.t[i] = 1;
    me.x = R.x; me.y = R.y; view.x = R.x; view.y = R.y; layer = null; fog = null; reveal(); settle(true); recalc(); tell(); tellCamp(); save();
  };
  const sealed = () => !!(map && map.boss && !isDead(map.mons[0]));
  const goDown = () => {
    if (R.dn || F || sealed()) return; if (R.f >= G.LAST) return leave('won');
    R.f++; R.hp = Math.min(st.hp, R.hp + st.hp * .1); SFX.down(); loadFloor(true); const b = G.BIOMES[G.biomeOf(R.f)].name;
    log(R.f % 10 === 1 ? `Floor ${R.f}. You have reached the ${b}.${P.boss[R.f - 1] && G.checkpoint(P) >= R.f - 1 ? ' Fly out alive and you can start here next time.' : ''}` : `Floor ${R.f}`); if (map.boss) log(`${map.mons[0].name} guards the stairs`, 'bad');
  };
  // Monsters beaten by someone else still pay you half.
  // late: it was already dead when you got here, so the stairs are open but the boss does not count as yours.
  const settle = late => {
    const f = R.f, news = (R.dead[f] | 0) & ~(R.cred[f] | 0); if (!news) return; R.cred[f] = (R.cred[f] | 0) | news; if (map.boss && news & 1) layer = null; let xp = 0, gold = 0, n = 0;
    for (const m of map.mons) if (news >> m.i & 1) {
      const fought = mine[m.i] || (F && F.m === m); if (F && F.m === m) F = null; delete mine[m.i];
      if (fought) { won(m); } else { xp += m.xp / 2; gold += m.gold / 2; n++; if (m.boss && !late) bossLoot(m); }
    }
    if (n) { gold = G.goldGain(P, gold); P.gold += gold; log(`Your share of ${n} ${n > 1 ? 'fights' : 'fight'}: ${Math.round(xp)} experience, ${gold} gold`); gain(xp); }
    save(); hudDirty = true;
  };
  const won = m => { P.met[m.name] = 1; const gold = G.goldGain(P, m.gold); P.gold += gold; R.kills++; const dr = m.boss ? null : G.monDrop(P, Math.random); if (dr) { P.con[dr] = con(dr) + 1; log(`It dropped ${aSup(dr)}`); } R.mp = Math.min(st.mp, R.mp + G.manaPerWin(P)); float(m.x, m.y, `+${gold} gold`, '#f2c94c'); if (m.boss) bossLoot(m); gain(m.xp); beep(160, .15, 'square', .03, 60); };
  const bossLoot = m => { P.boss[R.f] = 1; layer = null; log(`${m.name} is beaten. The stairs are open.`, 'gilt'); take(G.rollRelic(R.f, P.arts, Math.random, P.cls)); P.con.wing = con('wing') + 1; log('You also find homeward wings'); SFX.gilt(); };
  const gain = xp => { const up = G.addXp(P, xp); if (up) { recalc(); if (!R.dn) { R.hp = st.hp; R.mp = st.mp; } const ab = G.kit(P).ab.find(a => a.at > P.lvl - up && a.at <= P.lvl), master = P.lvl >= G.MASTER && P.lvl - up < G.MASTER; log(`Level ${P.lvl}! ${master ? 'Your powers now come back faster' : 'You feel stronger'}`, 'gilt'); SFX.level(); tellCamp(); if (ab) { loot = { ab, at: performance.now(), steps: -4, id: uid() }; SFX.gilt(); aloud(`Level ${P.lvl}! New power: ${ab.name}. ${ab.tip}.`); } else aloud(`Level ${P.lvl}!`); } };
  const RCOL = ['#f9ecdb', '#7fb8f0', '#cf92fa'], rcol = it => it.gilt ? '#f2c94c' : RCOL[it.rar || 0];
  const take = (it, how = 'You found') => {
    it = G.reforge(it, P.cls); if (it.relic) P.arts[it.relic] = 1; const old = P.eq[it.slot], put = !old || (it.slot === 'weapon' && old.t === 0 && !old.gilt && G.power(it, P) > G.power(old, P)), v = G.verdict(it, P);
    if (put) P.eq[it.slot] = it; else P.bag.push(it); loot = { it, put, old, how, v: put ? 3 : v, at: performance.now(), steps: 0, id: uid() }; aloud(put ? `${it.name}! You put it on.` : v > 0 ? `${it.name}. This one is better!` : `${it.name}. ${WORSE}.`);
    log(`${how} ${it.gilt ? '' : it.name.match(/^[aeiou]/i) ? 'an ' : 'a '}${it.name}`, it.gilt ? 'gilt' : ''); recalc(); tell(); if (!R) tellCamp();
  };
  // Power stones go straight into the piece that needs one most.
  const useStone = () => { const it = G.stoneTarget(P); if (!it) { const n = 40 + 6 * (R ? R.f : 1); P.gold += n; log(`Everything you wear is at full power, so the stone becomes ${n} gold`); return; } const old = { st: { ...it.st } }; G.boost(it); loot = { it, put: true, stone: true, old, how: '', v: 1, at: performance.now(), steps: 0, id: uid() }; log(`A power stone! Your ${it.name} is stronger`, 'gilt'); aloud(`Power stone! Your ${it.name} is stronger.`); SFX.gilt(); recalc(); tell(); };
  // The changes that matter to this hero, as signs with numbers.
  const MINE = { tank: ['atk', 'def', 'hp'], sin: ['atk', 'spd', 'crit', 'def', 'hp'], wiz: ['mag', 'reg', 'mp', 'def', 'hp'] };
  const chips = (it, old) => `<span class="chips2">${MINE[P.cls].map(k => { const n = Math.round(((it.st[k] || 0) - (old && old.st[k] || 0)) * 10) / 10; return n ? `<span class="${n > 0 ? 'up' : 'dn'}" aria-label="${G.STATS[k]} ${n > 0 ? 'up' : 'down'} ${Math.abs(n)}">${sg(k, 1.15)}${n > 0 ? '+' : ''}${n}</span>` : ''; }).join('')}</span>`;
  const diffs = (it, old) => { const a = []; for (const k of Object.keys(G.STATS)) { const n = (it.st[k] || 0) - (old && old.st[k] || 0); if (n) a.push(`<span class="${n > 0 ? 'up' : 'dn'}">${n > 0 ? '+' : ''}${n} ${G.STATS[k].toLowerCase()}</span>`); } return a.join(', ') || 'no change'; };

  // ---- walking ----------------------------------------------------------
  const blocked = (x, y, tx, ty) => { const t = cell(x, y); if (!R.seen[y * W + x] || !t) return true; if (x === tx && y === ty) return false; return t === 2 || !!monAt(x, y); };
  const route = (tx, ty) => {
    const from = new Map([[R.y * W + R.x, null]]), q = [[R.x, R.y]]; let best = null;
    for (let i = 0; i < q.length; i++) { const [x, y] = q[i], d = Math.abs(x - tx) + Math.abs(y - ty) + i * 1e-5; if (!best || d < best.d) best = { x, y, d }; if (x === tx && y === ty) break; for (const [a, b] of G.D4) { const X = x + a, Y = y + b, k = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || from.has(k) || blocked(X, Y, tx, ty)) continue; from.set(k, [x, y]); q.push([X, Y]); } }
    const out = []; for (let c = [best.x, best.y]; c; c = from.get(c[1] * W + c[0])) out.unshift(c); out.shift(); return out;
  };
  const step = (x, y, last) => {
    if (R.dn || F || panel) return;
    const t = cell(x, y); if (!t) return; const m = monAt(x, y);
    if (m) { path = []; return bump(m); }
    if (t === 2) { map.t[y * W + x] = 1; R.crack = 1; layer = null; log('The wall crumbles. There is a hidden nook behind it.'); SFX.loot(); shake = 6; path = []; for (const [a, b] of G.D4) { see(x + a, y + b); see(x + 2 * a, y + 2 * b); } save(); return; }
    R.x = x; R.y = y; if (loot && ++loot.steps > 3) loot = null; SFX.step(); reveal();
    const a = onFloor().find(a => a.dn && a.x === x && a.y === y); if (a) { fx = { id: uid(), k: 'revive', to: a.id, f: R.f, x, y, n: 0 }; log(`You help ${a.n} up`); SFX.level(); }
    const o = objAt(x, y); if (o) touch(o, last); hudDirty = true; tell();
  };
  const touch = (o, last) => {
    const got = () => { R.got.push(o.i); save(); };
    if (o.type === 'chest') { got(); R.dry = con('wing') ? 0 : (R.dry || 0) + 1; const l = G.openChest(R.f, o.kind, P, Math.random, R.dry >= G.WING_WAIT); if (l.con === 'wing') R.dry = 0; if (l.gear) { take(l.gear); l.gear.gilt ? SFX.gilt() : SFX.loot(); } if (l.con === 'stone') useStone(); else if (l.con) { P.con[l.con] = con(l.con) + 1; aloud(l.con === 'wing' ? 'You found wings! Now you can fly home.' : 'A potion!'); log(`You found ${aSup(l.con)}`); SFX.loot(); } }
    if (o.type === 'coins') { got(); const n = G.goldGain(P, o.n); P.gold += n; float(o.x, o.y, `+${n} gold`, '#f2c94c'); beep(900, .07, 'square', .02, 1300); }
    if (o.type === 'gem') { got(); P.gem[o.gem === 'mag' ? 'atk' : o.gem]++; const old = st.hp; recalc(); if (o.gem === 'hp') R.hp += st.hp - old; float(o.x, o.y, { atk: '+1 power', mag: '+1 power', def: '+1 defense', hp: '+6 health' }[o.gem], '#fff'); SFX.loot(); }
    if (o.type === 'well' && (R.hp < st.hp * .9 || (st.mp && R.mp < st.mp * .7))) { got(); R.hp = Math.min(st.hp, R.hp + st.hp / 2); R.mp = Math.min(st.mp, R.mp + st.mp / 2); log('Cold, clean water. You feel much better.'); SFX.level(); }
    if (o.type === 'shop' && last) open('shop');
  };

  // ---- fighting -----------------------------------------------------------
  // Difficulty follows how many of you are on this floor right now, so it changes the moment someone arrives or leaves.
  const crowd = () => 1 + (R ? onFloor().length : 0), capOf = m => G.partyMax(m, crowd()), foe = m => G.partyAtk(m, crowd());
  const leftOf = m => { let n = capOf(m) - (mine[m.i] || 0); const d = dmg[m.i]; if (d) for (const k in d) n -= d[k]; return n; };
  const bump = m => fight(m);
  // Running costs you a free blow. Whatever you did to the monster stays done. Bosses do not let you go.
  const run = () => { if (!F || F.m.boss || R.dn) return; const m = F.m; F = null; held = null; path = []; const h = G.monHit(foe(m), st, Math.random); m.lt = performance.now(); m.lx = R.x - m.x; m.ly = R.y - m.y; hurt(m, h); if (R && !R.dn) { log(`You break away from the ${m.name.toLowerCase()}`); tell(); } hudDirty = true; };
  const hurt = (m, h) => { R.hp -= h.n; hudDirty = true; float(R.x, R.y, '-' + h.n + (h.big ? '!' : ''), h.big ? '#ff6a5a' : '#ff9d8c'); SFX.hurt(); if (h.big || h.n > st.hp * .2) shake = 6; if (R.hp <= 0) fall(m); };
  const fight = m => { if (F || R.dn || Math.abs(m.x - R.x) + Math.abs(m.y - R.y) !== 1) return; F = { m, tp: 300, tm: 0, stun: 0 }; path = []; hudDirty = true; tell(); };
  const strike = (m, n, c, big) => { n = Math.min(n, Math.max(0, leftOf(m))); if (!n) return; mine[m.i] = (mine[m.i] || 0) + n; float(m.x, m.y, n + (big ? '!' : ''), c); tell(); };
  const checkKill = () => { if (!R || !map) return; let k = 0; for (const m of map.mons) if (!isDead(m) && (mine[m.i] || dmg[m.i]) && leftOf(m) <= 0) { R.dead[R.f] = (R.dead[R.f] | 0) | 1 << m.i; k = 1; } if (k) { settle(); tell(); } };
  const lunge = (dx, dy) => { me.lx = dx; me.ly = dy; me.lt = performance.now(); };
  const fightTick = dt => {
    const m = F.m; F.tp += dt; if (F.stun > 0) F.stun -= dt; else F.tm += dt;
    const land = (n, big, col) => { strike(m, n, big ? '#ffe45c' : col || '#fff', big); if (st.leech) R.hp = Math.min(st.hp, R.hp + n * st.leech / 100); checkKill(); return !!F; }, zap = big => { if (P.cls === 'wiz') zaps.push({ x: R.x, y: R.y, tx: m.x, ty: m.y, col: big || '#c07af0', big: !!big }); else lunge(m.x - R.x, m.y - R.y); }, luck = n => Math.random() * 100 < st.crit ? [n * 2, true] : [n, false];
    if (buff.flurry > 0 && (buff.ft -= dt) <= 0) { buff.ft = 170; buff.flurry--; zap(); SFX.hit(); if (!land(...luck(G.abilityHit(st, m, 'flurry', Math.random)), '#ff9d8c')) return; }
    if (F.tp >= G.pPeriod(st)) { F.tp = 0; zap(); SFX.hit(); if (!land(...luck(G.playerHit(st, m, Math.random)))) return; }
    if (F.tm >= G.mPeriod(m)) {
      const pals = onFloor().filter(a => a.ft === m.i && !a.dn), n = 1 + pals.length; F.tm = 0; m.lt = performance.now(); m.lx = R.x - m.x; m.ly = R.y - m.y;
      if (n > 1 && Math.random() > G.landsOn(n, P.cls, pals.some(a => a.cl === 'tank'))) return;       // it swung at a friend instead
      if (buff.dodge > 0) { float(R.x, R.y, 'Miss!', '#ffffff'); beep(700, .06, 'triangle', .04, 1200); return; }
      const h = G.monHit(foe(m), st, Math.random); if (buff.guard > 0) { h.n = Math.max(1, Math.round(h.n * G.GUARD)); h.big = false; beep(240, .08, 'square', .03, 240); } hurt(m, h); if (!R || R.dn || !F) return;
      if (st.thorns) strike(m, Math.round(h.n * st.thorns / 100), '#c4f5cc'); checkKill(); tell();
    }
  };
  const fall = m => { R.hp = 0; F = null; R.by = m.name; if (onFloor().some(a => !a.dn)) { R.dn = Date.now() + 30000; SFX.down(); hudDirty = true; closePanel(); tell(); } else die(); };
  // Can this ability be used right now? The answer drives the glow on its button.
  const can = a => R && !R.dn && !(cds[a.id] > 0) && R.mp >= G.manaCost(P, a) && (a.id === 'heart' || a.id === 'light' ? R.hp < st.hp || onFloor().some(p => p.hp < p.mh) : !!F);
  const cast = id => {
    const a = G.abilities(P).find(a => a.id === id); if (!a || !can(a)) return; const m = F && F.m; R.mp -= G.manaCost(P, a); cds[id] = G.cooldown(P, a) * 1000; hudDirty = true;
    const boom = (n, col, big) => { m.fl = [col, performance.now()]; if (P.cls === 'wiz') zaps.push({ x: R.x, y: R.y, tx: m.x, ty: m.y, col, big: true }); else lunge(m.x - R.x, m.y - R.y); strike(m, n, col, big); if (st.leech) R.hp = Math.min(st.hp, R.hp + n * st.leech / 100); }, stun = ms => { ms = m.boss ? ms / 2 : ms; F.stun = ms; fx = { id: uid(), k: 'stun', to: '', n: Math.round(ms), f: R.f, x: m.i, y: 0 }; }, hit = () => G.abilityHit(st, m, id, Math.random);
    if (id === 'guard') { buff.guard = 4000; beep(180, .25, 'square', .04, 360); }
    if (id === 'dodge') { buff.dodge = 3000; beep(500, .2, 'triangle', .05, 1100); }
    if (id === 'flurry') { buff.flurry = G.FLURRY; buff.ft = 0; }
    if (id === 'heart' || id === 'light') { const n = G.healOf(st, id); R.hp = Math.min(st.hp, R.hp + n); float(R.x, R.y, '+' + n, '#8ff0ad'); fx = { id: uid(), k: 'mend', to: '', n, f: R.f, x: R.x, y: R.y }; SFX.level(); }
    if (id === 'slam') { boom(hit(), '#ffc873', true); stun(2500); shake = 9; beep(90, .3, 'sawtooth', .06, 40); }
    if (id === 'stab') { boom(hit(), '#ff8f80', true); SFX.hit(); shake = 4; }
    if (id === 'fire') { boom(hit(), '#ff9a3c'); SFX.cast(); }
    if (id === 'ice') { boom(hit(), '#8fd8ff'); stun(3000); SFX.cast(); }
    tell(); checkKill();
  };
  const drink = k => { if (!R || R.dn || !con(k)) return; const full = k === 'hp' ? R.hp >= st.hp : R.mp >= st.mp; if (full) return log(k === 'hp' ? 'You are already at full health' : 'Your mana is already full'); P.con[k]--; const n = G.drinkAmount(P, st, k); if (k === 'hp') R.hp = Math.min(st.hp, R.hp + n); else R.mp = Math.min(st.mp, R.mp + n); float(R.x, R.y, '+' + n, k === 'hp' ? '#8ff0ad' : '#a8d3ff'); beep(300, .2, 'sine', .06, 700); hudDirty = true; tell(); save(); };

  // ---- starting and ending a trip -------------------------------------------
  const newCode = () => { let s = ''; for (let i = 0; i < 4; i++) s += 'BCDFGHJKLMNPRSTVWXZ'[Math.floor(Math.random() * 19)]; return s; };
  const enter = (code, f, show) => {
    const snap = JSON.stringify(P); R = null; P.trips++; delete P.con.wing; const kit = con('hp') < 2; P.con.hp = Math.max(2, con('hp'));
    R = { gen: 3, code, f, start: f, x: 0, y: 0, hp: 1e9, mp: 1e9, seen: [], got: [], dead: {}, cred: {}, snap, listed: show, kills: 0, dn: 0, lvl: P.lvl, gold: P.gold };
    allies = new Map(); gifts = []; acks = []; fx = null; closePanel(); recalc(); Net.enter(code); loadFloor(true); log(`Floor ${f}`); if (kit) log('The camp packs you two red draughts'); log('You have no way out yet. Find homeward wings in a chest.'); for (const k in cds) delete cds[k]; buff.guard = buff.dodge = buff.flurry = 0; log('Tap or use the arrow keys to walk'); cv.focus({ preventScroll: true });
  };
  let summary = null;
  const endTrip = () => { Net.leave(); R = null; F = null; map = null; allies = new Map(); mine = {}; dmg = {}; path = []; recalc(); tellCamp(); save(); open('end'); hudDirty = true; };
  const leave = why => {
    const f = R.f; for (const x of gifts) giveBack(x); gifts = [];
    P.best = Math.max(P.best, f); P.cp = G.checkpoint(P); if (why === 'won') P.won++;
    const kept = [...P.bag, ...Object.values(P.eq)].filter(i => i && i.gilt), before = migrate(JSON.parse(R.snap)), was = [...before.bag, ...Object.values(before.eq)].filter(i => i && i.gilt).map(i => i.name);
    const { left, scrap } = G.keepOnEscape(P); summary = { ok: true, won: why === 'won', f, lv: P.lvl - before.lvl, gold: P.gold - before.gold, gems: Object.keys(P.gem).reduce((n, k) => n + P.gem[k] - before.gem[k], 0), kills: R.kills, news: kept.filter(i => !was.includes(i.name)), left, scrap };
    why === 'won' ? SFX.gilt() : SFX.cast(); endTrip();
  };
  const migrate = p => { p.met = p.met || {}; p.boss = p.boss || {}; for (let b = 10; b <= p.cp; b += 10) p.boss[b] = 1; for (const k of G.SLOTS) p.eq[k] = G.fixItem(p.eq[k] || null); (p.bag || []).forEach(G.fixItem); if (p.cls == null && P.cls && p !== P) G.become(p, P.cls); else if (p.cls) G.become(p, p.cls); return p; };      // saves from before bosses were tracked
  const die = () => { const f = R.f, by = R.by, kills = R.kills, trips = P.trips, old = JSON.parse(R.snap); summary = { ok: false, f, by, kills, lv: P.lvl - old.lvl, gold: Math.max(0, P.gold - old.gold) }; const met = P.met; P = migrate(old); P.met = met; P.trips = trips; SFX.die(); endTrip(); };

  // ---- menus -----------------------------------------------------------------
  const head = (t, sub = '', close = true) => `<header><h2>${t}</h2>${close ? '<button data-a="close">Close</button>' : ''}</header>${sub ? `<p class="sub">${sub}</p>` : ''}`;
  const supplyRow = (k, btns, extra = '') => { const s = G.SUPPLY[k]; return `<div class="it">${ico(G2.supply(s))}<div><b>${s.name}</b>${con(k) ? ` ×${con(k)}` : ''}<small>${s.tip}${extra}</small></div><div class="bs">${btns}</div></div>`; };
  const G2 = SPRITES;
  const itemRow = (it, btns, cmp) => `<div class="it ${it.gilt ? 'gilt' : 'rar' + (it.rar || 0)}">${ico(G2.item(it), 2.4)}${cmp ? arrows(G.verdict(it, P)) : ''}<div><b>${esc(it.name)}${it.lv ? ` +${it.lv}` : ''}</b>${cmp ? chips(it, P.eq[it.slot]) : chips(it)}<small>${it.gilt ? 'Gilded' : G.RARITY[it.rar || 0]}${it.runes ? `, ${it.runes} power ${it.runes > 1 ? 'stones' : 'stone'}` : ''}${it.pk ? `. <span class="gt">${esc(G.PERKS[it.pk](it.pv))}</span>` : ''}</small></div><div class="bs">${btns}</div></div>`;
  let pending = null;   // a rune, gift or gilding waiting for its target
  const shopStock = () => { const f = R ? R.f : P.cp + 1, r = G.rng(G.hash((R ? R.code + R.f : 'camp') + P.name + P.trips)); return { f, gear: [0, 1, 2].map(i => G.makeGear(f + 2, r, { cls: P.cls, ...(i ? {} : { rar: 1 + (r() < .4) }) })), sup: ['hp', ...(P.cls === 'wiz' ? ['mp'] : []), ...(R ? ['wing', 'stone'] : [])] }; };
  const PANELS = {
    invite() {
      if (!Online.code) return head('Play with friends', 'Open a room and you get a code to share. Everyone who joins meets you at this camp.') + '<button class="go" data-a="host">Host a room</button><p id="ierr" role="alert"></p>';
      return head('Invite friends', 'They open this page and type the code, or just follow the link. Up to 8 can play.') + `<div class="code" aria-label="Room code ${[...Online.code].join(' ')}">${Online.code}</div><div class="chips"><button class="go" data-a="copy" data-v="link">Copy the link</button><button data-a="copy" data-v="code">Copy the code</button></div><label for="ilink" class="off">Invite link</label><input id="ilink" type="text" readonly value="${esc(Online.link())}">
      <h3>${people.length < 2 ? 'Waiting for someone to join' : 'In this room'}</h3><div class="list">${people.map(p => `<div class="it">${ico(man(p.k, p.e))}<div><b>${esc(p.n)}${p.me ? ' (you)' : ''}</b><small>${p.cl ? G.KIT[p.cl].name + ', level' : 'Level'} ${p.l}, ${p.f ? 'in the cave on floor ' + p.f : 'at camp'}</small></div></div>`).join('')}</div><button data-a="part">Leave the room</button>`;
    },
    enter() {
      const caves = {}; for (const p of people) if (!p.me && p.c) (caves[p.c] = caves[p.c] || []).push(p); const fl = []; for (let f = 1; f <= P.cp + 1; f += 10) fl.push(f); if (!fl.includes(startFloor)) startFloor = fl.at(-1);
      return head('Enter the cave') + `<h3>Open caves</h3><div class="list">${Object.entries(caves).map(([c, ps]) => { const f = Math.min(...ps.map(p => p.f)); return `<div class="it">${ico(man(ps[0].k, ps[0].e))}<div><b>${ps.map(p => esc(p.n)).join(', ')}</b><small>On floor ${f}${f > P.lvl * 1.3 + 8 ? '. Deep for your level, so stay close to them' : ''}${f > P.cp + 10 ? '. Your own starting floor only moves down for bosses you help beat, in order' : ''}</small></div><div class="bs"><button class="go" data-a="join" data-v="${esc(c)}" data-f="${f}">Join</button></div></div>`; }).join('') || `<p class="sub">${online ? 'Nobody is down there yet. Start one and the others in your room can join you.' : 'You are playing alone. To bring friends, go back and choose Invite.'}</p>`}</div>
      <h3>Start your own</h3>${fl.length > 1 ? `<div class="chips" role="group" aria-label="Starting floor">${fl.map(f => `<button data-a="sf" data-v="${f}" aria-pressed="${f === startFloor}">Floor ${f}</button>`).join('')}</div>` : ''}
<button class="go" data-a="new">Start a new cave</button>`;
    },
    bag() {
      const pals = R ? [...allies.values()] : [], act = (it, i) => `<button class="${G.verdict(it, P) > 0 ? 'go' : ''}" data-a="wear" data-v="${i}">Wear</button>${pals.length ? `<button data-a="give" data-v="${i}">Give</button>` : ''}`;
      if (pending && pending.k === 'give') return head('Give it to whom?', '', false) + `<div class="list">${pals.map(a => `<div class="it">${ico(man(a.k, a.e))}<div><b>${esc(a.n)}</b><small>Level ${a.l}, floor ${a.f}</small></div><div class="bs"><button class="go" data-a="to" data-v="${esc(a.id)}">Give</button></div></div>`).join('')}</div><button data-a="cancel">Keep it</button>`;
      const sup = Object.keys(G.SUPPLY).filter(k => con(k)), K = G.kit(P), big = [['hp', R ? `${Math.ceil(R.hp)}/${st.hp}` : st.hp], [P.cls === 'wiz' ? 'mag' : 'atk', st.pow], ['def', st.def], ...(P.cls === 'wiz' ? [['mp', st.mp], ['reg', st.reg]] : [['spd', '+' + st.spd + '%'], ['crit', st.crit + '%']])];
      return head('Bag') + `<div class="doll">${ico(man(P.look, G.lookOf(P)), 4)}<div><h3>${sg(P.cls)} ${esc(P.name)}</h3><p class="sub">${K.name}, level ${P.lvl}</p>${bestOnes().length ? `<button class="go wide" data-a="best">${sg('up')} Wear the best</button>` : ''}</div></div><div class="nums">${big.map(([k, v]) => `<div>${sg(k)}<b>${v}</b>${G.STATS[k]}</div>`).join('')}</div>
        <div class="two"><div class="list"><h3>Wearing</h3>${G.SLOTS.map(s => P.eq[s] ? itemRow(P.eq[s], '') : `<div class="it none">${ico(G2.item({ slot: s, art: G.ART[P.cls][s] || s }), 2.4)}<div><small>Nothing yet</small></div></div>`).join('')}</div>
        <div class="list"><h3>Carrying</h3>${P.bag.map((it, i) => ({ it, i })).sort((a, b) => G.power(b.it, P) - G.power(a.it, P)).map(({ it, i }) => itemRow(it, act(it, i), true)).join('')}${sup.map(k => supplyRow(k, (R && (k === 'hp' || k === 'mp') ? `<button data-a="drink" data-v="${k}">Drink</button>` : '') + (pals.length ? `<button data-a="givec" data-v="${k}">Give</button>` : ''))).join('')}${!P.bag.length && !sup.length ? '<p class="sub">Nothing yet. Look for chests.</p>' : ''}</div></div>`;
    },
    powers() { const K = G.kit(P); return head(`${K.name} powers`, voice ? 'Tap a picture to hear about it.' : '') + `<div class="powers">${K.ab.map(a => { const on = P.lvl >= a.at; return `<button class="pw ${on ? 'on' : ''}" data-a="hear" data-v="${a.id}">${sg(a.id, 4)}<b>${a.name}</b><small>${a.tip}. Ready every ${Math.round(G.cooldown(P, a) * 10) / 10} seconds${a.mana ? `, uses ${G.manaCost(P, a)} mana` : ''}</small>${on ? '' : `<span class="lock">Level ${a.at}</span>`}</button>`; }).join('')}</div><p class="sub">At level ${G.MASTER}, every power comes back faster.</p>`; },
    shop() {
      const s = shopStock(), key = R ? 'f' + R.f : 'camp' + P.trips; P.buys = P.buys && P.buys.key === key ? P.buys : { key, g: [] };
      return head(R ? 'A trader, all the way down here' : 'Camp trader', `You have <b class="gt">${P.gold} gold</b>. ${R ? 'Here you get full price for gear. The camp only pays scrap for it later.' : 'Supplies and ordinary gear last for one trip.'}`) + `<div class="two"><div class="list"><h3>For sale</h3>${s.sup.map(k => { const c = G.costOf(k, s.f, P); return supplyRow(k, `<button class="go" data-a="buy" data-v="${k}" ${P.gold < c ? 'disabled' : ''}>${c} gold</button>`); }).join('')}${s.gear.map((it, i) => { const c = Math.round(it.val * 3); return P.buys.g.includes(i) ? '' : itemRow(it, `<button class="go" data-a="buyg" data-v="${i}" ${P.gold < c ? 'disabled' : ''}>${c} gold</button>`, true); }).join('')}</div>
      <div class="list"><h3>Sell</h3>${P.bag.map((it, i) => itemRow(it, `<button data-a="sell" data-v="${i}">${Math.round(it.val / 3)} gold</button>`, true)).join('') || '<p class="sub">Your bag has no gear to sell.</p>'}${P.bag.filter(i => !i.gilt).length > 1 ? '<button data-a="sellall">Sell all ordinary gear</button>' : ''}${(gs => gs.length ? `<h3>Temper gilded gear</h3><p class="sub">Makes a piece as strong as gear found four floors deeper, for good.</p>${gs.map(([v, it]) => itemRow(it, it.lv >= G.MAXLV ? 'Finished' : `<button class="go" data-a="temper" data-v="${v}" ${P.gold < G.temperCost(it) ? 'disabled' : ''}>${G.temperCost(it)} gold</button>`)).join('')}` : '')([...G.SLOTS.map(v => [v, P.eq[v]]), ...P.bag.map((it, i) => [i, it])].filter(([, it]) => it && it.gilt))}</div></div>`;
    },
    relics() { return head('Relics', `${relicCount()} of ${G.RELICS.length} brought back to camp. Bosses always carry one, and so do gilded chests.`) + `<div class="relics">${G.RELICS.map(a => { const h = P.arts[a.id]; return `<div class="${h ? '' : 'no'}">${ico(G2.item({ slot: a.slot, art: G.ART[P.cls][a.slot] || a.slot, gilt: 1 }), 3)}${h ? `<b class="gt">${esc(a.name)}</b><span>${esc((([k, v]) => G.PERKS[k](v))(G.relicPerk(a, P.cls)))}</span>` : `<span>Found around floor ${a.f}</span>`}</div>`; }).join('')}</div>`; },
    say() { return head('Say something', online ? '' : 'Nobody else is connected right now, so only you will see this.') + `<div class="chips">${PHRASES.map(t => `<button data-a="phrase" data-v="${t}">${t}</button>`).join('')}</div>` + (TYPED_CHAT ? `<form data-f="say" style="display:flex;gap:8px"><label for="line" style="position:absolute;opacity:0;pointer-events:none">Message</label><input id="line" type="text" maxlength="90" autocomplete="off" placeholder="Or type a message"><button class="go">Say it</button></form>` : ''); },
    wings() { const g1 = [...P.bag, ...Object.values(P.eq)].filter(i => i && i.gilt), l = [...P.bag, ...Object.values(P.eq)].filter(i => i && !i.gilt).length; return head('Fly out of the cave?', '', false) + `<div class="two"><div class="it"><div><b>You keep</b><small>Your levels, ${P.gold} gold, every stat gem, and ${g1.length ? g1.map(i => `<span class="gt">${esc(i.name)}</span>`).join(', ') : 'no gilded gear yet'}</small></div></div><div class="it"><div><b>You give up</b><small>${l} ordinary ${l === 1 ? 'piece' : 'pieces'} of gear, sold for scrap, and all supplies</small></div></div></div><button class="go" data-a="fly">Fly out</button><button data-a="close">Stay a while</button>`; },
    help() {
      return head('How to play') + `<div class="list">${[['Walk', 'Tap where you want to go, or use the arrow keys or W A S D.'], ['Fight', 'Walk into a monster and you trade blows until one of you falls. You can run, but it gets a free hit on you. Bosses never let you run.'], ['Faces', 'A new kind of monster shows a question mark. Beat one and you see a face: green is easy, yellow is fair, orange is tough and a skull is very dangerous.'], ['Powers', 'Each hero has three. The big picture buttons glow when a power is ready. Tap one to use it. The second comes at level 4 and the third at level 10.'], ['Gear up', 'You have eight places for gear, and chests favor what you need most. Green arrows up mean it is better for you, red arrows down mean it is worse. Gold gear is yours to keep, and the trader can make it stronger.'], ['Get out alive', 'You go in with no way out. Homeward wings turn up in chests, bosses carry them, and traders in the cave sell them. Use a pair to leave. You keep levels, gold, gems and gilded gear. Fall in the cave and you lose everything from that trip.'], ['Go together', 'Everyone in a cave shares the same floors and monsters. Monsters are tougher the more of you share a floor, so stick together and fight side by side. Each of you opens your own chests, and you can see what everyone is wearing. If a friend falls, walk onto them within 30 seconds.'], ['Beat the boss', 'Every tenth floor has one, and the stairs stay locked until it falls. Beat it and fly out alive, and you can start below it next time.'], ['Look closely', 'Some walls are cracked. Walk into them.'], ...(matchMedia('(hover:hover) and (pointer:fine)').matches ? [['Keys', 'The small square on a button shows the key that presses it. The same key that opens a window closes it again.']] : [])].map(([a, b]) => `<div class="it"><div><b>${a}</b><small>${b}</small></div></div>`).join('')}</div><button data-a="swap">Change character</button><button data-a="voice">Reading aloud is ${voice ? 'on' : 'off'}</button>${Blocks.on ? `<button data-a="gfx">Graphics: ${flat ? 'flat pixels' : 'blocks'}</button>` : ''}<button data-a="sound">Sound is ${sound ? 'on' : 'off'}</button>${R ? '<button data-a="quit">Give up this trip and lose what you found</button>' : ''}`;
    },
    quit() { return head('Give up this trip?', 'You go back to camp as you were before you entered.', false) + '<button data-a="quit2">Give up</button><button class="go" data-a="close">Keep going</button>'; },
    end() {
      const s = summary; if (!s) return head('Back at camp'); const n = (a, b) => `<div><b>${a}</b>${b}</div>`;
      return head(s.won ? 'You beat Gildhollow' : s.ok ? 'Safely out' : 'You fell on floor ' + s.f, s.won ? 'The Gilded Worm is dead and you walked out into daylight.' : s.ok ? '' : `${esc(s.by || 'The dark')} got the better of you. You wake at camp as you were before this trip.`, false) + `<div class="nums">${n(s.f, 'floor reached')}${n(s.kills, 'monsters beaten')}${n((s.ok ? '+' : '') + s.lv, s.ok ? 'levels gained' : 'levels lost')}${n((s.ok && s.gold >= 0 ? '+' : '') + s.gold, s.ok ? (s.gold < 0 ? 'gold, after spending' : 'gold gained') : 'gold lost')}${s.ok ? n('+' + s.gems, 'gems') : ''}</div>${s.ok ? (s.news.length ? `<div class="list">${s.news.map(i => itemRow(i, '')).join('')}</div>` : '<p>No gilded gear this time.</p>') + (s.left ? `<p class="sub">The camp bought your ${s.left} ordinary ${s.left > 1 ? 'pieces' : 'piece'} of gear as scrap for ${s.scrap} gold.</p>` : '') : '<p>What you learned about the monsters stays with you.</p>'}<button class="go" data-a="close">Back to camp</button>`;
    },
  };
  // ---- keys -------------------------------------------------------------------------
  // Every button carries its key in data-key. The style sheet draws it, and the key handler presses
  // whichever visible button carries the key, so what a button shows is always what works.
  const KEY = { hp: '4', mp: '5', down: 'Space', run: 'R', wearloot: 'E', join: 'J', giveup: 'G', best: 'E', new: 'Space', host: 'Space', fly: 'Space', sellall: 'A', part: 'X', cancel: 'Esc', quit: 'Q', quit2: 'Y', swap: 'C', voice: 'V', gfx: 'G', sound: 'S' };
  const OPENS = { bag: 'B', powers: 'P', shop: 'T', relics: 'R', invite: 'F', wings: 'F', say: 'C', help: 'H', enter: 'Space' };
  const setKey = (b, k) => { b.dataset.key = k; b.setAttribute('aria-keyshortcuts', k === 'Esc' ? 'Escape' : k); };
  const label = root => {
    const used = new Set([root.id === 'panel' && panel !== 'enter' && OPENS[panel]]), rest = [];
    for (const b of root.querySelectorAll('button[data-a]')) {
      const { a, v } = b.dataset, k = a === 'cast' ? String(G.kit(P).ab.findIndex(x => x.id === v) + 1) : a === 'open' ? OPENS[v] : a === 'copy' ? (v === 'link' ? 'L' : 'C') : a === 'close' ? (b.classList.contains('go') ? 'Space' : 'Esc') : KEY[a];
      if (k && !used.has(k)) { used.add(k); setKey(b, k); } else if (root.id === 'panel') rest.push(b);
    }
    const free = [...'1234567890QWERTYUPASDFGHJKLZXCVBNM'].filter(k => !used.has(k)); rest.forEach((b, i) => { if (free[i]) setKey(b, free[i]); });
  };
  const labelTitle = () => {
    let n = 0; for (const g of ['chars', 'heroes']) if (!$(g).hidden) for (const b of $(g).children) setKey(b, String(++n));
    [...$('looks').children].forEach((b, i) => setKey(b, 'QWERTYUI'[i])); for (const [id, k] of [['host', 'H'], ['join', 'J'], ['solo', 'P'], ['voice', 'V'], ['delgo', 'Del']]) setKey($(id), k);
  };
  const keyName = e => e.key === ' ' || e.key === 'Enter' ? 'Space' : e.key === 'Escape' ? 'Esc' : e.key === 'Delete' ? 'Del' : e.key === '?' ? 'H' : (/^(?:Digit|Numpad)([0-9])$/.exec(e.code) || [])[1] || (e.key.length === 1 ? e.key.toUpperCase() : '');
  const byKey = k => { for (const root of !playing ? [$('title')] : panel ? [$('panel')] : [$('card'), $('acts')]) { const b = [...root.querySelectorAll('[data-key]')].find(b => b.dataset.key === k && b.offsetParent); if (b) return b; } return null; };
  const renderPanel = () => { if (!panel) return; const p = $('panel'), y = p.scrollTop, keep = document.activeElement && p.contains(document.activeElement) ? [document.activeElement.dataset.a, document.activeElement.dataset.v] : null; paint(p, PANELS[panel]); label(p); p.scrollTop = y; if (keep && keep[0]) { const b = [...p.querySelectorAll('button')].find(b => b.dataset.a === keep[0] && b.dataset.v === keep[1]); (b && !b.disabled ? b : p).focus({ preventScroll: true }); } };
  const open = n => { panel = n; pending = null; path = []; held = null; $('veil').hidden = false; renderPanel(); $('panel').scrollTop = 0; ($('line') || $('panel')).focus({ preventScroll: true }); };
  const closePanel = () => { panel = null; pending = null; $('veil').hidden = true; hudDirty = true; };
  const bestOnes = () => G.SLOTS.map(s => P.bag.filter(i => i.slot === s && G.verdict(i, P) > 0).sort((a, b) => G.power(b, P) - G.power(a, P))[0]).filter(Boolean);
  const itemBy = v => G.SLOTS.includes(v) ? P.eq[v] : P.bag[+v];
  const ACT = {
    close() { closePanel(); cv.focus({ preventScroll: true }); }, cancel() { pending = null; }, sf: v => { startFloor = +v; }, new() { enter(newCode(), startFloor, true); },
    join(v, b) { enter(v, G.clamp(+b.dataset.f, 1, G.LAST), true); },
    wear(v) { const it = P.bag[+v]; if (!it) return; P.bag.splice(+v, 1); const o = P.eq[it.slot]; P.eq[it.slot] = it; if (o) P.bag.push(o); recalc(); tell(); tellCamp(); save(); beep(500, .06); },
    wearloot() { const i = loot ? P.bag.indexOf(loot.it) : -1; loot = null; if (i >= 0) ACT.wear(i); },
    give(v) { pending = { k: 'give', i: +v }; }, givec(v) { pending = { k: 'give', con: v }; },
    to(v) { if (gifts.length >= 3) { log('Wait for your last gifts to arrive'); pending = null; return; } const x = { id: uid(), to: v }; if (pending.con) { if (!con(pending.con)) return; P.con[pending.con]--; x.con = pending.con; } else { x.it = P.bag.splice(pending.i, 1)[0]; if (!x.it) return; unsnap(x.it); } gifts.push(x); pending = null; log('Handed over'); hudDirty = true; tell(); save(); },
    drink(v) { drink(v); }, hear(v) { const a = G.kit(P).ab.find(a => a.id === v); if (a) { aloud(`${a.name}. ${a.tip}.${P.lvl < a.at ? ` You get this at level ${a.at}.` : ''}`, true); beep(600, .06); } }, voice() { setVoice(!voice); },
    best() { for (const it of bestOnes()) { const i = P.bag.indexOf(it), o = P.eq[it.slot]; if (i < 0 || (o && G.power(o, P) >= G.power(it, P))) continue; P.bag.splice(i, 1); P.eq[it.slot] = it; if (o) P.bag.push(o); } loot = null; recalc(); tell(); tellCamp(); save(); SFX.gilt(); aloud('Wearing the best!'); },
    buy(v) { const c = G.costOf(v, shopStock().f, P); if (P.gold < c || (v === 'stone' && !G.stoneTarget(P))) return; P.gold -= c; if (v === 'stone') useStone(); else P.con[v] = con(v) + 1; hudDirty = true; save(); beep(800, .06); },
    buyg(v) { const it = shopStock().gear[+v], c = Math.round(it.val * 3); if (P.gold < c || P.buys.g.includes(+v)) return; P.gold -= c; P.buys.g.push(+v); take(it, 'You bought'); save(); },
    temper(v) { const it = itemBy(v), c = it && G.temperCost(it); if (!it || !it.gilt || it.lv >= G.MAXLV || P.gold < c) return; P.gold -= c; G.temper(it); recalc(); save(); SFX.gilt(); },
    sell(v) { const it = P.bag[+v]; if (!it) return; P.bag.splice(+v, 1); P.gold += Math.round(it.val / 3); hudDirty = true; save(); beep(900, .06); },
    sellall() { for (const i of P.bag) if (!i.gilt) P.gold += Math.round(i.val / 3); P.bag = P.bag.filter(i => i.gilt); hudDirty = true; save(); beep(900, .06); },
    phrase(v) { speak(v); closePanel(); }, fly() { if (R && !R.dn && con('wing')) leave('wings'); else closePanel(); }, sound() { sound = !sound; }, quit() { open('quit'); }, quit2() { R.by = 'Your own good sense'; die(); },
    async host(v, b) { b.disabled = true; b.textContent = 'Opening a room'; try { await Online.host(); inRoom(); Net.start(); tellCamp(); } catch (e) { if (panel === 'invite') $('ierr').textContent = WHY[e] || WHY.off; b.disabled = false; b.textContent = 'Try again'; return; } hudDirty = true; if (panel === 'invite') renderPanel(); },
    copy(v) { const t = v === 'link' ? Online.link() : Online.code; setTimeout(() => { const b = document.querySelector(`#panel [data-a=copy][data-v=${v}]`), ok = () => { if (b) b.textContent = 'Copied'; }; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(ok, () => { const i = $('ilink'); if (i) { i.value = t; i.select(); try { if (document.execCommand('copy')) ok(); } catch (e) { } } }); }); },
    gfx() { flat = !flat; try { localStorage.setItem('gildhollow-flat', flat ? '1' : '0'); } catch (e) { } layer = fog = sky = null; actKey = cardKey = ''; size(); },
    swap() { save(); location.reload(); }, part() { location.href = location.pathname; },
    open: v => open(v), down: () => goDown(), run, giveup() { die(); }, cast, hp: () => drink('hp'), mp: () => drink('mp'),
  };
  $('app').addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (e.target === $('veil') && panel !== 'end') return ACT.close(); if (!b || b.disabled) return; const was = panel; ACT[b.dataset.a](b.dataset.v, b); hudDirty = true; if (panel && panel === was) renderPanel(); });
  $('panel').addEventListener('submit', e => { e.preventDefault(); const k = e.target.dataset.f; if (k === 'say') { speak($('line').value); closePanel(); cv.focus({ preventScroll: true }); } });

  // ---- heads-up display ----------------------------------------------------------
  let actKey = '', cardKey = '', partyKey = '';
  const hud = () => {
    hudDirty = false; $('me').hidden = !playing; $('place').hidden = !playing; if (!playing) return;
    $('nm').textContent = `${P.name}, level ${P.lvl}`; $('gp').innerHTML = `<span class="gt">${P.gold}g</span>`; $('mpb').parentNode.hidden = P.cls !== 'wiz';
    const hp = R ? Math.max(0, Math.ceil(R.hp)) : st.hp, mp = R ? Math.floor(R.mp) : st.mp; $('hpb').style.transform = `scaleX(${hp / st.hp})`; $('hpt').textContent = `${hp} / ${st.hp}`; $('mpb').style.transform = `scaleX(${st.mp ? mp / st.mp : 0})`; $('mpt').textContent = `${mp} / ${st.mp}`; $('xpb').style.transform = `scaleX(${P.xp / G.xpNeed(P.lvl)})`;
    $('place').innerHTML = R ? `Floor ${R.f}<small>${G.BIOMES[G.biomeOf(R.f)].name}${crowd() > 1 ? `<br>Tougher for ${crowd()}` : ''}${Online.code ? `<br>Room ${Online.code}${online ? '' : '<br>Reconnecting'}` : ''}</small>` : `Camp<small>${Online.code ? `Room ${Online.code}<br>${online ? Math.max(1, people.length) + (people.length > 1 ? ' players' : ' player') : 'Reconnecting'}` : 'Playing alone'}${P.best ? `<br>Deepest floor ${P.best}` : ''}</small>`;
    const pk = R ? [...allies.values()].map(a => `<div><u><span>${esc(a.n)}</span><span>${a.dn ? 'Down!' : 'F' + a.f}</span></u><div class="bar hp"><i style="transform:scaleX(${G.clamp(a.hp / a.mh, 0, 1)})"></i></div></div>`).join('') : ''; if (pk !== partyKey) $('party').innerHTML = partyKey = pk;
    const better = bestOnes().length, tool = (v, n, label, cls = '') => `<button class="tool ${cls}" data-a="open" data-v="${v}">${sg(n, 1.7)}<small>${label}</small></button>`, sb = k => `<button class="tool pot" data-a="${k}" ${con(k) ? '' : 'disabled'} aria-label="Drink ${G.SUPPLY[k].name.toLowerCase()}, ${con(k)} left">${ico(G2.supply(G.SUPPLY[k]), 2)}<small>${con(k)}</small></button>`;
    const html = R ? R.dn ? () => '<button data-a="giveup">Give up</button>' : () => `${stairsHere() ? `<button class="go down" data-a="down" aria-label="${R.f >= G.LAST ? 'Walk out into daylight' : 'Go down'}">${sg('go', 2.2)}<span class="w">${R.f >= G.LAST ? 'Walk out into daylight' : 'Go down'}</span></button><i class="brk"></i>` : ''}${G.kit(P).ab.map(a => P.lvl >= a.at ? `<button class="ab ${can(a) ? 'hot' : ''}" data-a="cast" data-v="${a.id}" aria-label="${a.name}">${sg(a.id, 2.9)}<i class="cd"></i><small>${a.name}</small></button>` : `<button class="ab lk" data-a="open" data-v="powers" aria-label="${a.name}, at level ${a.at}">${sg(a.id, 2.9)}<small>Level ${a.at}</small></button>`).join('')}${sb('hp')}${P.cls === 'wiz' ? sb('mp') : ''}<button class="tool" data-a="open" data-v="wings" ${con('wing') ? '' : 'disabled'} aria-label="Homeward wings, ${con('wing')} left">${ico(G2.supply(G.SUPPLY.wing), 1.9)}<small>${con('wing')}</small></button>${tool('bag', 'bag', 'Bag', better ? 'dot' : '')}${tool('say', 'talk', 'Say')}<button class="tool" data-a="open" data-v="help" aria-label="Help"><b>?</b><small>Help</small></button>`
      : () => `${(d => d ? `<button class="go down" data-a="join" data-v="${esc(d.c)}" data-f="${d.f}">${ico(man(d.k, d.e), 1.6)}<span>Join ${esc(d.n)}, floor ${d.f}</span></button>` : '')(people.find(p => !p.me && p.c))}<button class="go down" data-a="open" data-v="enter">${sg('cavern', 2.2)}<span>Enter the cave</span></button><i class="brk"></i>${tool('bag', 'bag', 'Bag', better ? 'dot' : '')}${tool('powers', P.cls, 'Powers')}${tool('shop', 'shop', 'Trader')}${tool('relics', 'relic', 'Relics')}${tool('invite', 'heart', 'Friends')}${tool('say', 'talk', 'Say')}<button class="tool" data-a="open" data-v="help" aria-label="Help"><b>?</b><small>Help</small></button>`;
    const k = html(); icons.length = 0; if (k.replace(/data-ico="\d+"/g, '') !== actKey) { const a = document.activeElement, v = $('acts').contains(a) ? [a.dataset.a, a.dataset.v] : null; paint($('acts'), html); label($('acts')); actKey = k.replace(/data-ico="\d+"/g, ''); if (v) { const b = [...$('acts').children].find(b => b.dataset.a === v[0] && b.dataset.v === v[1]); if (b && !b.disabled) b.focus(); else cv.focus({ preventScroll: true }); } }
    card();
  };
  const stairsHere = () => { const o = R && map.objs.find(o => o.type === 'stairs'); return o && o.x === R.x && o.y === R.y && !F && !sealed(); };
  const FACE = ['happy', 'plain', 'angry', 'skull'], TCOL = ['#c8f09a', '#ffe08a', '#ffb070', '#ff8f80'];
  const TRAIT = { swift: 'Fast', armored: 'Thick shell, shrugs off strikes', ghostly: 'Blades pass through, magic does not' };
  const card = () => {
    let m = null, mode = ''; if (R && !R.dn) { if (F) { m = F.m; mode = 'f'; } else if (loot) mode = 'l'; else if (hover && !isDead(hover)) { m = hover; mode = 'h'; } }
    const seal = R && map && !F && sealed() && map.objs.some(o => o.type === 'stairs' && o.x === R.x && o.y === R.y);
    if (loot && performance.now() - loot.at > 12000) loot = null; const key = R && R.dn ? 'dn' : mode === 'l' && loot ? 'l' + loot.id : m ? mode + m.i + R.f + G.threat(P, st, m, crowd()) + (P.met[m.name] || 0) : seal ? 'seal' : ''; $('card').hidden = !key; $('card').classList.toggle('loot', mode === 'l');
    if (key !== cardKey) {
      cardKey = key; if (mode === 'l' && loot && loot.ab) { const a = loot.ab; $('card').style.setProperty('--rar', G.kit(P).col); paint($('card'), () => `${sg(a.id, 4)}<div><h3>New power: ${a.name}</h3><p>${a.tip}</p></div>`); } else if (mode === 'l' && loot) { const { it, put, old, v, stone } = loot; $('card').style.setProperty('--rar', rcol(it)); paint($('card'), () => `${ico(G2.item(it), 3.4)}${arrows(v, 2)}<div><h3>${esc(it.name)}</h3>${chips(it, old)}<p>${stone ? 'Stronger!' : put ? 'You put it on' : v > 0 ? 'Better!' : WORSE}${it.pk ? `<br><b>${esc(G.PERKS[it.pk](it.pv))}</b>` : ''}</p></div>${put ? '' : v > 0 ? `<button class="go big" data-a="wearloot" aria-label="Wear it">${sg('yes', 2)}<small>Wear</small></button>` : ''}`); } else if (key === 'dn') $('card').innerHTML = '<div><h3>You are down<span id="dnt"></span></h3><p>A friend can walk onto you to help you up.</p></div>'; else if (key === 'seal') $('card').innerHTML = `<div><h3>The stairs are sealed</h3><p>${esc(map.mons[0].name)} has to fall first.</p></div>`;
      else if (key) { const k = G.threat(P, st, m, crowd()), met = P.met[m.name]; paint($('card'), () => `${ico(beast(m), 3)}<div><h3>${esc(m.name)}<span id="ft"></span></h3><div class="bar foe" role="img" aria-label="Its health"><i id="fb"></i></div><p>${met ? `${k >= 0 ? `${sg(FACE[k], 1.1)} <b style="color:${TCOL[k]}">${G.THREAT[k]}</b>` : ''}${m.trait ? '. ' + TRAIT[m.trait] : ''}` : m.boss ? 'You have never faced this before.' : 'You have never fought one of these.'}</p></div>${mode === 'f' && !m.boss ? `<button class="big" data-a="run" aria-label="Run away">${sg('run', 2)}<small>Run</small></button>` : ''}`); }
    }
    label($('card'));
    if (m) { const l = Math.max(0, leftOf(m)); $('fb').style.transform = `scaleX(${Math.min(1, l / capOf(m))})`; const n = onFloor().filter(a => a.ft === m.i).map(a => a.n); $('ft').textContent = n.length ? `with ${n.join(', ')}` : ''; }
    if (key === 'dn') $('dnt').textContent = Math.max(0, Math.ceil((R.dn - Date.now()) / 1000)) + 's';
  };

  // ---- drawing the cave --------------------------------------------------------
  let cw = 0, ch = 0, dpr = 1, Z = 3, sky = null;
  const size = () => { dpr = Math.min(3, devicePixelRatio || 1); const b = cv.getBoundingClientRect(); cw = cv.width = Math.max(1, Math.round(b.width * dpr)); ch = cv.height = Math.max(1, Math.round(b.height * dpr)); Z = Math.max(2, Math.round(Math.min(cw / (12.5 * 16), ch / (11 * 16)))); sky = null; Blocks.size(cw, ch, dpr); $('gl').style.visibility = three() ? '' : 'hidden'; };
  const buildLayer = () => {
    layer = document.createElement('canvas'); layer.width = W * 16; layer.height = H * 16; const c = layer.getContext('2d'), B = G.BIOMES[G.biomeOf(R.f)], r = G.rng(G.hash(R.code + R.f + 'look')); c.fillStyle = B.top; c.fillRect(0, 0, W * 16, H * 16);
    const p = (x, y, w, h, q) => { c.fillStyle = q; c.fillRect(x, y, w, h); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x * 16, Y = y * 16, t = cell(x, y), a = r(), b = r(), d = r();
      if (t === 1) { p(X, Y, 16, 16, (x + y) & 1 ? B.floor : B.floor2); if (a < .5) p(X + Math.floor(b * 12), Y + Math.floor(d * 12), 3, 1, B.floor2), p(X + Math.floor(d * 13), Y + Math.floor(a * 26), 2, 1, B.floor); if (a > .9) { const q = X + 3 + Math.floor(b * 8), z = Y + 5 + Math.floor(d * 7); p(q, z, 1, 3, B.deco); p(q + 2, z + 1, 1, 2, B.deco); p(q - 2, z + 2, 1, 1, B.deco); } if (cell(x, y - 1) !== 1) p(X, Y, 16, 3, '#00000040'); if (cell(x - 1, y) !== 1) p(X, Y, 2, 16, '#00000025'); }
      else if (cell(x, y + 1) === 1) { p(X, Y, 16, 16, B.face); p(X, Y, 16, 2, B.deco + '66'); for (let k = 0; k < 3; k++) { p(X, Y + 5 + k * 5, 16, 1, B.face2); p(X + (k & 1 ? 4 : 11), Y + 1 + k * 5, 1, 4, B.face2); } p(X, Y + 13, 16, 3, B.face2); if (a < .18) p(X + 4, Y, 2, 5 + b * 5, B.deco), p(X + 9, Y, 1, 3 + d * 6, B.deco); }
      else { let n = 0; for (const [i, j] of G.D4) if (cell(x + i, y + j) === 1) n++; if (n) { for (const [i, j] of G.D4) if (cell(x + i, y + j) === 1) p(X + (i > 0 ? 14 : 0), Y + (j > 0 ? 14 : 0), i ? 2 : 16, j ? 2 : 16, B.face2); } }
      if (t === 2) { const q = '#00000090'; [[7, 2], [8, 3], [8, 4], [7, 5], [6, 6], [7, 7], [8, 8], [9, 9], [8, 10], [7, 11], [5, 6], [10, 8], [11, 7], [4, 5]].forEach(([i, j]) => p(X + i, Y + j, 1, 1, q)); }
    }
    const s = map.objs.find(o => o.type === 'stairs'), X = s.x * 16, Y = s.y * 16; p(X, Y, 16, 16, B.face2); for (let k = 0; k < 4; k++) { p(X + 1 + k, Y + 1 + k * 4, 14 - k * 2, 3, ['#d9c6b0', '#a8927e', '#6e5a50', '#2a1a1e'][k]); p(X + 1 + k, Y + 4 + k * 4, 14 - k * 2, 1, '#1c1216'); }
    if (sealed()) { p(X, Y, 16, 16, '#1c121699'); for (let k = 0; k < 4; k++) { p(X + 1 + k * 4, Y, 2, 16, '#aeb6c4'); p(X + 2 + k * 4, Y, 1, 16, '#76809a'); } p(X, Y + 3, 16, 2, '#aeb6c4'); p(X, Y + 11, 16, 2, '#aeb6c4'); p(X + 5, Y + 5, 6, 6, '#e8b93c'); p(X + 7, Y + 7, 2, 3, '#1c1216'); }
  };
  const buildFog = () => { fog = document.createElement('canvas'); fog.width = W + 2; fog.height = H + 2; const c = fog.getContext('2d'), d = c.createImageData(W + 2, H + 2); for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) { const i = ((y + 1) * (W + 2) + x + 1) * 4, s = x >= 0 && y >= 0 && x < W && y < H && R.seen[y * W + x]; d.data[i] = 24; d.data[i + 1] = 11; d.data[i + 2] = 17; d.data[i + 3] = s ? 0 : 255; } c.putImageData(d, 0, 0);
    // chips of rock in the dark, so the unexplored cave reads as stone and not as nothing
    const M = 12; rock = document.createElement('canvas'); rock.width = (W + 2 * M) * 16; rock.height = (H + 2 * M) * 16; const k = rock.getContext('2d'), r = G.rng(G.hash(R.code + R.f)), B = G.BIOMES[G.biomeOf(R.f)];
    for (let y = -M; y < H + M; y++) for (let x = -M; x < W + M; x++) { const a = r(), b = r(), q = r(), e = r(); let near = false; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (x + i >= 0 && y + j >= 0 && x + i < W && y + j < H && R.seen[(y + j) * W + x + i]) near = true; if (near) continue; const X = (x + M) * 16, Y = (y + M) * 16; k.fillStyle = B.face2; k.globalAlpha = .13 + e * .1; k.fillRect(X + (a * 9 | 0), Y + (b * 13 | 0), 5 + (q * 5 | 0), 1); k.fillRect(X + (a * 9 | 0) - 1, Y + (b * 13 | 0) + 1, 1, 2 + (e * 3 | 0)); if (q > .5) k.fillRect(X + (q * 14 | 0), Y + (e * 14 | 0), 2, 1); if (a > .93) { k.fillStyle = B.deco; k.globalAlpha = .5; k.fillRect(X + 7, Y + 8, 1, 1); k.fillRect(X + 10, Y + 6, 1, 1); } }
    rock.M = M; };
  const spr = (s, x, y, o = {}) => { const z = Z * (o.z || 1), w = s.width * z, h = s.height * z; g.drawImage(s, Math.round(x - w / 2), Math.round(y - h), w, h); };
  const text = (t, x, y, c, px = 14, al = 'center') => { g.font = `${Math.round(px * 1.3) * dpr}px "Jersey 20",sans-serif`; g.textAlign = al; g.lineWidth = 4 * dpr; g.lineJoin = 'round'; g.strokeStyle = '#0b0c10'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
  const bubble = (t, x, y) => { g.font = `${20 * dpr}px "Jersey 20",sans-serif`; const words = t.split(' '), ls = ['']; for (const w of words) { if (g.measureText(ls.at(-1) + ' ' + w).width > 180 * dpr && ls.at(-1)) ls.push(w); else ls[ls.length - 1] += (ls.at(-1) ? ' ' : '') + w; } const w = Math.min(cw - 20, Math.max(...ls.map(l => g.measureText(l).width)) + 18 * dpr), h = (ls.length * 18 + 10) * dpr; x = G.clamp(x, w / 2 + 6, cw - w / 2 - 6); y = Math.max(y, h + 6); g.fillStyle = '#0b0c10'; g.fillRect(x - w / 2 - 2 * dpr, y - h - 2 * dpr, w + 4 * dpr, h + 4 * dpr); g.fillStyle = '#f9ecdb'; g.fillRect(x - w / 2, y - h, w, h); g.fillRect(x - 4 * dpr, y, 8 * dpr, 5 * dpr); g.fillStyle = '#2a141d'; g.textAlign = 'center'; ls.forEach((l, i) => g.fillText(l, x, y - h + (18 + i * 18) * dpr)); };
  const hop = (e, t) => { const k = e.lt ? (t - e.lt) / 170 : 1; const v = k < 1 ? Math.sin(k * Math.PI) * .38 : 0; return [(e.lx || 0) * v, (e.ly || 0) * v]; };
  // ---- the same cave in blocks ----
  // blocks.js draws the world; this side says what is in it, then writes names, numbers and bars on top.
  let flat = false; try { flat = localStorage.getItem('gildhollow-flat') === '1'; } catch (e) { }
  const three = () => Blocks.on && !flat, man = (k, e) => three() ? Blocks.portrait('hero', k, e || 's0------') : G2.hero(k, e), beast = m => three() ? Blocks.portrait('mon', m.art, m.col) : G2.get(m.art, m.col);
  let sparkAt = 0, busyFor = '', busyCells = null;
  const swing = (a, t) => { const m = a.ft != null && map.mons[a.ft], k = m && !calm ? Math.max(0, Math.sin(t / 95)) : 0; return m ? { ox: (m.x - a.x) * k * .3, oy: (m.y - a.y) * k * .3, hit: k, dx: m.x - a.x, dy: m.y - a.y } : { ox: 0, oy: 0, hit: 0, dx: a.x - a.px, dy: a.y - a.py }; };
  const drawBlocks = t => {
    const vis = o => R.seen[o.y * W + o.x], key = R.code + R.f + '/' + R.start, sh = shake > .3 && !calm ? (Math.random() - .5) * shake * .05 : 0; shake *= .85; if (busyFor !== key) { busyFor = key; busyCells = new Set([...map.objs, ...map.mons].map(o => o.y * W + o.x)); }
    const mons = map.mons.filter(m => !isDead(m) && vis(m)).map(m => { const [ox, oy] = hop(m, t), foe = F && F.m === m ? R : onFloor().find(a => a.ft === m.i && !a.dn); return { m, i: m.i, art: m.art, col: m.col, boss: m.boss, spd: m.spd, x: m.x, y: m.y, ox, oy, hit: Math.min(1, Math.hypot(ox, oy) / .38), dx: foe ? foe.x - m.x : 0, dy: foe ? foe.y - m.y : 0, fight: !!foe, flash: F && F.m === m && F.stun > 0 && !(m.fl && t - m.fl[1] < 200) ? ['#3fa8e0', .75] : m.fl && t - m.fl[1] < 260 ? [m.fl[0], .9 * (1 - (t - m.fl[1]) / 260)] : null }; });
    const [ox, oy] = hop(me, t), mx = R.x - me.x, my = R.y - me.y, pals = onFloor(), men = [{ id: 'me', look: P.look, e: G.lookOf(P), x: me.x, y: me.y, ox, oy, hit: Math.min(1, Math.hypot(ox, oy) / .38), dx: F ? F.m.x - R.x : Math.abs(mx) > .05 ? mx : 0, dy: F ? F.m.y - R.y : Math.abs(my) > .05 ? my : 0, walk: Math.abs(mx) + Math.abs(my) > .05, down: !!R.dn, aura: buff.guard > 0 ? '#4c8fe0' : buff.dodge > 0 ? '#d8dcea' : null }, ...pals.map((a, i) => ({ id: a.id, look: a.k, e: a.e || 's0------', x: a.px, y: a.py, ...swing(a, t), walk: Math.abs(a.x - a.px) + Math.abs(a.y - a.py) > .05, down: a.dn, seed: i + 1, aura: [null, '#4c8fe0', '#d8dcea'][a.bf] }))];
    const objs = map.objs.filter(o => o.type !== 'none' && o.type !== 'stairs').map(o => ({ ...o, got: R.got.includes(o.i) })).filter(o => !o.got || o.type === 'chest' || o.type === 'well'), sparks = floats.filter(f => f.at > sparkAt && /^-?\d/.test(f.t)); sparkAt = t;
    Blocks.cave({ key, biome: G.biomeOf(R.f), tiles: Array.from(map.t), seen: R.seen, busy: busyCells, stairs: map.objs.find(o => o.type === 'stairs'), sealed: sealed(), nose: false, objs, mons, men, view, goal: path.length ? path.at(-1) : null, shake: sh, sparks, zaps: zaps.splice(0), loot: loot && t - loot.at < 1600 ? { key: loot.id, icon: loot.ab ? SPRITES.sign(loot.ab.id) : G2.item(loot.it), age: Math.max(0, t - loot.at), life: 1600, col: loot.ab ? G.kit(P).col : rcol(loot.it) } : null }, t);
    g.clearRect(0, 0, cw, ch); const at = Blocks.at;
    for (const { m, ox, oy, i } of mons) { const top = Blocks.tall(m.art, m.boss), [x, y] = at(m.x + ox, m.y + oy, top), u = Blocks.unit(m.x, m.y), l = leftOf(m); if (l < capOf(m)) { g.fillStyle = '#0b0c10'; g.fillRect(x - u * .42, y - 3 * dpr, u * .84, 8 * dpr); g.fillStyle = '#e5484d'; g.fillRect(x - u * .42 + dpr, y - 2 * dpr, (u * .84 - 2 * dpr) * Math.min(1, Math.max(0, l / capOf(m))), 6 * dpr); } if (!F || F.m !== m) { const k = G.threat(P, st, m, crowd()); if (k < 0) text('?', x, y - 7 * dpr, '#ffffff', 19); else { const q = SPRITES.sign(FACE[k]), z = Math.max(1, Math.round(1.5 * dpr)); g.imageSmoothingEnabled = false; g.drawImage(q, Math.round(x - q.width * z / 2), Math.round(y - 5 * dpr - q.height * z), q.width * z, q.height * z); } } }
    for (const a of pals) { const [x, y] = at(a.px, a.py, 1.75); a.sx = x; a.sy = y; text(a.n, x, y, a.dn ? '#ff9d8c' : '#c8f5b4', 13); }
    floats = floats.filter(f => t - f.at < 900); for (const f of floats) { const k = (t - f.at) / 900, [x, y] = at(f.x, f.y, 1 + k * .9); g.globalAlpha = 1 - k * k; text(f.t, x, y, f.c, 19); g.globalAlpha = 1; }
    for (const a of pals) { const b = bubbles.get(a.id); if (b && t - b.at < 5500) bubble(b.t, a.sx, a.sy - 18 * dpr); } const b = bubbles.get('me'); if (b && t - b.at < 5500) { const [x, y] = at(me.x, me.y, 1.6); bubble(b.t, x, y); }
  };
  const blockCamp = t => {
    const all = playing ? [{ id: 'me', n: P.name, k: P.look, me: 1, e: G.lookOf(P) }, ...people.filter(p => !p.me && !p.f).slice(0, 11).map(p => ({ ...p, id: 'L' + p.id }))] : [], men = all.map((p, i) => { const s = i % 2 ? 1 : -1, n = i >> 1, gap = Math.min(1.35, 3.6 / Math.ceil(all.length / 2)); return { p, id: p.id, look: p.k, e: p.e || 's0------', x: s * (1.55 + n * gap), y: 5.3 - (n % 2) * 1.1 + (n > 1 ? .5 : 0), rest: -s * .35, hit: 0, seed: i * 2 }; });
    Blocks.camp({ men }, t); g.clearRect(0, 0, cw, ch); for (const h of men) { const [x, y] = Blocks.at(h.x, h.y, 1.72); text(`${h.p.n}${h.p.me ? ' (you)' : ''}`, x, y, h.p.me ? '#ffffff' : '#d9ffc8', 14); const b = bubbles.get(h.p.id); if (b && t - b.at < 5500) bubble(b.t, x, y - 18 * dpr); }
  };
  const drawCave = t => {
    if (three()) return drawBlocks(t); zaps.length = 0; if (!layer) buildLayer(); if (!fog) buildFog(); const T = 16 * Z, sh = shake > .3 && !calm ? (Math.random() - .5) * shake * Z : 0; shake *= .85;
    const ox = Math.round(cw / 2 - (view.x + .5) * T + sh), oy = Math.round(ch * .48 - (view.y + .5) * T), sx = x => ox + (x + .5) * T, sy = y => oy + (y + 1) * T; me.ox = ox; me.oy = oy; g.imageSmoothingEnabled = false; g.fillStyle = '#180b11'; g.fillRect(0, 0, cw, ch); g.drawImage(layer, ox, oy, W * T, H * T);
    const bob = (i, s = 420) => calm ? 0 : Math.round(Math.sin(t / s + i * 1.7)) * Z * .5, vis = o => R.seen[o.y * W + o.x], shadow = (x, y, w = .6) => { g.fillStyle = '#00000055'; g.beginPath(); g.ellipse(sx(x), sy(y) - 1.5 * Z, T * w / 2, T * .13, 0, 0, 7); g.fill(); };
    const list = [];
    for (const o of map.objs) { if (o.type === 'none' || o.type === 'stairs') continue; const got = R.got.includes(o.i); if (got && o.type !== 'chest' && o.type !== 'well') continue; if (!vis(o)) continue; list.push([o.y, () => { shadow(o.x, o.y, .8); const y = sy(o.y) - Z; if (o.type === 'chest') { const c = o.kind === 'gilded' ? { d: '#e8b93c', b: '#8f6620', c: '#fff2a8', y: '#c94f4f' } : { b: '#573320', c: '#b07a4e' }; spr(G2.get(got ? 'open' : 'chest', undefined, c), sx(o.x), y); if (o.kind === 'gilded' && !got) spark(sx(o.x), y - 8 * Z, t); } if (o.type === 'gem') spr(G2.get('gem', G2.GEM[o.gem === 'mag' ? 'atk' : o.gem]), sx(o.x), y + bob(o.i) - Z, { z: .75 }); if (o.type === 'coins') spr(G2.get('coins', ['#e8b93c', '#b98a24', '#fff2a8'], { b: '#8f6620' }), sx(o.x), y, { z: .8 }); if (o.type === 'well') { g.globalAlpha = got ? .5 : 1; spr(G2.get('well', got ? ['#76809a', '#59627a', '#8a94ae'] : ['#5ac8e8', '#2f86b0', '#d6f6ff']), sx(o.x), y); g.globalAlpha = 1; } if (o.type === 'shop') spr(G2.get('stall', ['#8dab46', '#546b28', '#cbe388']), sx(o.x), y, { z: 1.15 }); }]); }
    for (const m of map.mons) { if (isDead(m) || !vis(m)) continue; list.push([m.y, () => { const [a, b] = hop(m, t), s = G2.get(m.art, m.col), z = m.boss ? 1.6 : 1, x = sx(m.x + a), y = sy(m.y + b) - Z; shadow(m.x, m.y, m.boss ? 1.1 : .75); spr(s, x, y + bob(m.i, 300 / m.spd), { z }); if (m.fl && t - m.fl[1] < 260) { g.globalAlpha = .75 * (1 - (t - m.fl[1]) / 260); g.fillStyle = m.fl[0]; g.beginPath(); g.arc(x, y - T * .45, T * .75, 0, 7); g.fill(); g.globalAlpha = 1; } const l = leftOf(m), top = y - s.height * z * Z - 4 * dpr; if (l < capOf(m)) { g.fillStyle = '#0b0c10'; g.fillRect(x - T * .42, top - 2 * dpr, T * .84, 6 * dpr); g.fillStyle = '#e06aa0'; g.fillRect(x - T * .42 + dpr, top - dpr, (T * .84 - 2 * dpr) * Math.min(1, Math.max(0, l / capOf(m))), 4 * dpr); } if (!F || F.m !== m) { const k = G.threat(P, st, m, crowd()); text(k < 0 ? '?' : G.THREAT[k], x, top - 5 * dpr, k < 0 ? '#f9ecdb' : TCOL[k], k < 0 ? 17 : 13); } }]); }
    for (const a of onFloor()) list.push([a.y + .01, () => { const s = G2.hero(a.k, a.e), T2 = a.ft != null && map.mons[a.ft] ? map.mons[a.ft] : null, k = T2 && !calm ? Math.max(0, Math.sin(t / 95)) * .3 : 0, x = sx(a.px + (T2 ? (T2.x - a.x) * k : 0)), y = sy(a.py + (T2 ? (T2.y - a.y) * k : 0)) - Z; shadow(a.px, a.py); if (a.dn) { g.save(); g.translate(x, y - 5 * Z); g.rotate(Math.PI / 2); g.globalAlpha = .8; g.drawImage(s, -13 * Z, -11 * Z, s.width * Z, s.height * Z); g.restore(); } else { spr(s, x, y); lantern(x, y, a.e); } text(a.n, x, y + 13 * dpr, a.dn ? '#ff9d8c' : '#bff5ea', 13); a.sx = x; a.sy = y; }]);
    list.push([R.y + .02, () => { const [a, b] = hop(me, t), s = G2.hero(P.look, G.lookOf(P)), x = sx(me.x + a), y = sy(me.y + b) - Z; shadow(me.x, me.y); if (R.dn) { g.save(); g.translate(x, y - 5 * Z); g.rotate(Math.PI / 2); g.drawImage(s, -13 * Z, -11 * Z, s.width * Z, s.height * Z); g.restore(); } else { const walk = Math.abs(me.x - R.x) + Math.abs(me.y - R.y) > .05 && !calm ? Math.abs(Math.sin(t / 60)) * Z : 0; spr(s, x, y - walk); lantern(x, y - walk, G.lookOf(P)); } }]);
    list.sort((a, b) => a[0] - b[0]).forEach(l => l[1]());
    if (path.length) { const [x, y] = path.at(-1); g.strokeStyle = '#58d6be'; g.lineWidth = Z; g.strokeRect(ox + x * T + 2 * Z, oy + y * T + 2 * Z, T - 4 * Z, T - 4 * Z); }
    g.imageSmoothingEnabled = true; g.drawImage(fog, ox - T, oy - T, (W + 2) * T, (H + 2) * T); g.imageSmoothingEnabled = false; g.drawImage(rock, ox - rock.M * T, oy - rock.M * T, (W + 2 * rock.M) * T, (H + 2 * rock.M) * T);
    const lx = sx(me.x), ly = sy(me.y) - T / 2, q = g.createRadialGradient(lx, ly, T * 2, lx, ly, T * 8); q.addColorStop(0, '#180b1100'); q.addColorStop(1, '#180b1185'); g.fillStyle = q; g.fillRect(0, 0, cw, ch);
    if (loot && loot.it && t - loot.at < 1600) { const k = Math.min(1, (t - loot.at) / 260), y = sy(me.y) - T * (1.1 + .35 * k), c = rcol(loot.it); g.globalAlpha = Math.min(1, (1600 - (t - loot.at)) / 300); if (!calm) { g.fillStyle = c; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t / 900; g.globalAlpha *= .97; g.beginPath(); g.moveTo(sx(me.x), y - T * .4); g.lineTo(sx(me.x) + Math.cos(a) * T * .95 * k, y - T * .4 + Math.sin(a) * T * .95 * k); g.lineTo(sx(me.x) + Math.cos(a + .22) * T * .95 * k, y - T * .4 + Math.sin(a + .22) * T * .95 * k); g.fill(); } } spr(G2.item(loot.it), sx(me.x), y); g.globalAlpha = 1; }
    floats = floats.filter(f => t - f.at < 900); for (const f of floats) { const k = (t - f.at) / 900; g.globalAlpha = 1 - k * k; text(f.t, sx(f.x), sy(f.y) - T * (.7 + k * .9), f.c, 19); g.globalAlpha = 1; }
    for (const a of onFloor()) { const b = bubbles.get(a.id); if (b && t - b.at < 5500 && a.sx) bubble(b.t, a.sx, a.sy - 20 * Z); } const b = bubbles.get('me'); if (b && t - b.at < 5500) bubble(b.t, lx, ly - T * .8);
  };
  const lantern = (x, y, e) => { const both = e && e[2] !== '-', dx = both ? -1 : -8; g.fillStyle = '#ffdf8a4d'; g.beginPath(); g.arc(x + (dx + .5) * Z, y - 4.5 * Z, 4 * Z, 0, 7); g.fill(); if (both) { g.fillStyle = '#ffe28a'; g.fillRect(x + dx * Z, y - 5 * Z, 2 * Z, 2 * Z); return; } g.fillStyle = '#1c1216'; g.fillRect(x + (dx - 1) * Z, y - 7 * Z, 3 * Z, 5 * Z); g.fillStyle = '#ffe28a'; g.fillRect(x + (dx - .5) * Z, y - 6 * Z, 2 * Z, 3 * Z); };
  const spark = (x, y, t) => { if (calm) return; for (let i = 0; i < 4; i++) { const k = (t / 900 + i / 4) % 1; g.globalAlpha = 1 - k; g.fillStyle = '#fff2a8'; g.fillRect(x + Math.sin(i * 2.4) * 8 * Z, y - k * 8 * Z, Z, Z); } g.globalAlpha = 1; };

  // ---- drawing the camp ------------------------------------------------------------
  const buildSky = () => {
    const s = sky = document.createElement('canvas'); s.width = cw; s.height = ch; const c = s.getContext('2d'), U = Math.min(cw, ch * 1.25) / 100, X = cw / 2, gy = ch * .66; const poly = (q, pts) => { c.fillStyle = q; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(X + x * U, gy + y * U) : c.moveTo(X + x * U, gy + y * U)); c.fill(); }, E = cw / U / 2 + 2;
    let q = c.createLinearGradient(0, 0, 0, gy); q.addColorStop(0, '#4a2145'); q.addColorStop(.55, '#b34a5e'); q.addColorStop(1, '#f5a673'); c.fillStyle = q; c.fillRect(0, 0, cw, ch); const r = G.rng(7); c.fillStyle = '#ffe9cf'; for (let i = 0; i < 60; i++) { c.globalAlpha = .2 + r() * .6; c.fillRect(r() * cw, r() * gy * .5, Z * .7, Z * .7); } c.globalAlpha = 1;
    c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(X + Math.min(50 * U, cw * .36), gy - 34 * U, 6 * U, 0, 7); c.fill();
    const ridge = (col, base, amp, seed) => { const R1 = G.rng(seed), p = [[-E, 2]]; for (let x = -E; x <= E; x += 7) p.push([x, -base - R1() * amp]); p.push([E, -base], [E, 2]); poly(col, p); }; ridge('#c9606a', 17, 10, 3); ridge('#93405a', 10, 11, 9);
    // the hill with the cave in it
    poly('#5b2a42', [[-46, 2], [-40, -14], [-33, -20], [-29, -33], [-19, -41], [-9, -50], [2, -53], [12, -46], [21, -42], [29, -29], [36, -22], [43, -9], [48, 2]]); poly('#7a3a50', [[-46, 2], [-40, -14], [-33, -20], [-29, -33], [-19, -41], [-9, -50], [-13, -36], [-21, -29], [-23, -16], [-32, -8], [-34, 2]]); poly('#8f4a58', [[-29, -33], [-19, -41], [-9, -50], [-13, -40], [-20, -35]]); poly('#451d34', [[21, -42], [29, -29], [36, -22], [43, -9], [48, 2], [30, 2], [27, -12], [20, -22]]);
    const arch = (w, h, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(X - w * U, gy + 2 * U); c.lineTo(X - w * U, gy - h * .5 * U); c.bezierCurveTo(X - w * U, gy - h * 1.15 * U, X + w * U, gy - h * 1.15 * U, X + w * U, gy - h * .5 * U); c.lineTo(X + w * U, gy + 2 * U); c.fill(); }; arch(17, 31, '#331428'); arch(14.5, 28, '#1f0b18'); q = c.createRadialGradient(X, gy - 3 * U, 0, X, gy - 3 * U, 20 * U); q.addColorStop(0, '#58d6be'); q.addColorStop(.35, '#2b7f7c'); q.addColorStop(1, '#1f0b1800'); arch(13, 26, q); [[-9, 9], [-3, 13], [4, 11], [9, 7]].forEach(([x, h]) => poly('#1f0b18', [[x - 2, -27], [x + 2, -27], [x, -27 + h]]));
    q = c.createLinearGradient(0, gy, 0, ch); q.addColorStop(0, '#6b3444'); q.addColorStop(1, '#3a1a27'); c.fillStyle = q; c.fillRect(0, gy, cw, ch - gy); poly('#94525a', [[-12, 0], [12, 0], [30, 60], [-30, 60]]); poly('#a8646a', [[-6, 0], [6, 0], [16, 60], [-16, 60]]);
    const tent = (x, y, w, a, b) => { poly('#2a101c66', [[x - w * .6, y + 1], [x + w * .8, y + 1], [x + w * .5, y + 3], [x - w * .4, y + 3]]); poly(a, [[x - w / 2, y], [x, y - w * .72], [x + w / 2, y]]); poly(b, [[x, y - w * .72], [x + w / 2, y], [x + w * .12, y]]); poly('#1f0b18', [[x - w * .13, y], [x - w * .01, y - w * .4], [x + w * .1, y]]); poly('#f9ecdb', [[x - .4, y - w * .72 - 3], [x + .4, y - w * .72 - 3], [x + .4, y - w * .7], [x - .4, y - w * .7]]); poly('#58d6be', [[x + .4, y - w * .72 - 3], [x + 4, y - w * .72 - 2], [x + .4, y - w * .72 - 1]]); }; tent(-34, 7, 18, '#e0634f', '#a83f3a'); tent(35, 6, 17, '#e8b06a', '#b0703f'); if (E > 60) { tent(-58, 13, 22, '#4f9a94', '#2f6a6a'); tent(60, 12, 21, '#c9586a', '#8b3a52'); }
    for (const x of [-20, 20]) { poly('#1f0b18', [[x - .5, 3], [x + .5, 3], [x + .5, -9], [x - .5, -9]]); }
    sky.U = U; sky.gy = gy;
  };
  const drawCamp = t => {
    if (three()) return blockCamp(t); if (!sky) buildSky(); g.imageSmoothingEnabled = false; g.drawImage(sky, 0, 0); const U = sky.U, X = cw / 2, gy = sky.gy, fl = calm ? .5 : .5 + .3 * Math.sin(t / 130) + .2 * Math.sin(t / 47), glow = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c.slice(0, 7) + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const x of [-20, 20]) { glow(X + x * U, gy - 10 * U, (8 + fl * 2) * U, '#ffc46a88'); g.fillStyle = '#ffe7a0'; g.beginPath(); g.ellipse(X + x * U, gy - 10.5 * U, 1 * U, (1.6 + fl * .7) * U, 0, 0, 7); g.fill(); }
    if (!calm) for (let i = 0; i < 12; i++) { const k = (t / 5200 + i / 12) % 1; g.globalAlpha = Math.sin(k * Math.PI) * .9; g.fillStyle = '#a8f5e6'; g.fillRect(X + Math.sin(i * 2.1 + k * 3) * 13 * U, gy - k * 24 * U, Z * .6, Z * .6); } g.globalAlpha = 1;
    if (!playing) return;
    const fx1 = X, fy = gy + (ch - gy) * .32, z = Math.max(2, Math.round(Z * .85)), oldZ = Z; Z = z; glow(fx1, fy, (22 + fl * 3) * U, '#ff9a4c77');
    const all = [{ id: 'me', n: P.name, k: P.look, l: P.lvl, me: 1, e: G.lookOf(P) }, ...people.filter(p => !p.me && !p.f).slice(0, 11).map(p => ({ ...p, id: 'L' + p.id }))], gap = Math.min(24 * z, cw * .44 / Math.ceil(all.length / 2)), pos = all.map((p, i) => { const side = i % 2 ? 1 : -1, n = i >> 1; return { p, x: fx1 + side * (gap * .85 + n * gap), y: fy + (12 - (n % 2) * 11) * z }; });
    const items = pos.map(o => [o.y, () => { g.fillStyle = '#00000050'; g.beginPath(); g.ellipse(o.x, o.y - z, 7 * z, 2.2 * z, 0, 0, 7); g.fill(); spr(G2.hero(o.p.k, o.p.e), o.x, o.y); text(`${o.p.n}${o.p.me ? ' (you)' : ''}`, o.x, o.y + 14 * dpr, o.p.me ? '#fff' : '#bff5ea', 14); }]);
    items.push([fy, () => { g.fillStyle = '#2a101c'; g.fillRect(fx1 - 8 * z, fy - 2 * z, 16 * z, 3 * z); g.fillStyle = '#8a5a3a'; g.fillRect(fx1 - 7 * z, fy - 3 * z, 14 * z, 2 * z); [['#e5563a', 6, 12], ['#ff9a3c', 4, 9], ['#ffe28a', 2, 5]].forEach(([c, w, h], i) => { const s = calm ? 0 : Math.sin(t / 90 + i * 2) * z; g.fillStyle = c; g.beginPath(); g.moveTo(fx1 - w * z, fy - 3 * z); g.quadraticCurveTo(fx1 - w * z, fy - h * .7 * z, fx1 + s, fy - (h + fl * 3) * z); g.quadraticCurveTo(fx1 + w * z, fy - h * .7 * z, fx1 + w * z, fy - 3 * z); g.fill(); }); }]);
    items.sort((a, b) => a[0] - b[0]).forEach(i => i[1]()); for (const o of pos) { const b = bubbles.get(o.p.id); if (b && t - b.at < 5500) bubble(b.t, o.x, o.y - 20 * z); } Z = oldZ;
  };

  // ---- the loop ------------------------------------------------------------------
  let prev = 0;
  const frame = t => {
    requestAnimationFrame(frame); const dt = Math.min(100, t - prev || 16); prev = t;
    if (R && map) {
      const still = panel && F && !onFloor().some(a => a.ft === F.m.i); if (!still) { for (const k in cds) if (cds[k] > 0 && (cds[k] -= dt) <= 0) hudDirty = true; for (const k of ['guard', 'dodge']) if (buff[k] > 0 && (buff[k] -= dt) <= 0) tell(); if (!F) buff.flurry = 0; if (st.reg && R.mp < st.mp && !R.dn) { const w = Math.floor(R.mp); R.mp = Math.min(st.mp, R.mp + st.reg * dt / 1000); if (Math.floor(R.mp) !== w) hudDirty = true; } } const alone = !onFloor().some(a => F && a.ft === F.m.i);
      if (R.dn) { hudDirty = true; if (Date.now() > R.dn) die(); }
      else if (F) { if (!(panel && alone)) fightTick(dt); hudDirty = true; }
      else if (!panel && t >= stepAt) { if (held) { const x = R.x + held[0], y = R.y + held[1]; path = []; if (cell(x, y)) { stepAt = t + 125; step(x, y, true); if (F) held = null; } } else if (path.length) { stepAt = t + 105; const [x, y] = path.shift(); step(x, y, !path.length); } }
    }
    if (R && map) {
      const k = 1 - Math.pow(.0000008, dt / 1000), c = 1 - Math.pow(.004, dt / 1000); me.x += (R.x - me.x) * k; me.y += (R.y - me.y) * k; view.x += (me.x - view.x) * c; view.y += (me.y - view.y) * c; for (const a of allies.values()) { a.px += (a.x - a.px) * k; a.py += (a.y - a.py) * k; } drawCave(t);
      document.querySelectorAll('#acts .cd').forEach(e => { const v = e.parentNode.dataset.v; const a = G.kit(P).ab.find(a => a.id === v); e.style.transform = `scaleY(${a && cds[v] > 0 ? cds[v] / (G.cooldown(P, a) * 1000) : 0})`; });
    } else drawCamp(t);
    if (hudDirty) hud();
  };

  // ---- input --------------------------------------------------------------------------
  const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  let tabbing = false, ate = false; const tabs = on => { tabbing = on; $('app').classList.toggle('tab', on); }; addEventListener('pointerdown', () => tabs(false), true);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const el = e.target, typing = /INPUT|TEXTAREA/.test(el.tagName) && !el.readOnly, k = keyName(e);
    if (e.key === 'Tab') { tabs(true); if (playing && panel) { const f = [...$('panel').querySelectorAll('button:not(:disabled),input')]; if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } return; }
    if (typing) { if (k === 'Esc') { if (playing && panel) ACT.close(); else el.blur(); } return; }
    if (playing && R && !panel) { const d = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (d) { e.preventDefault(); if (e.repeat && !held) return; held = d; return; } }
    if (k === 'Space' && tabbing && el.tagName === 'BUTTON') return; // someone moving about with Tab presses the button they are on
    const b = k && byKey(k); if (b) { e.preventDefault(); ate = k === 'Space'; if (!e.repeat && !b.disabled) b.click(); return; }
    if (k === 'Space' && el.tagName === 'BUTTON') { e.preventDefault(); ate = true; return; }
    if (playing && panel && !e.repeat && (k === 'Esc' || k === OPENS[panel])) { e.preventDefault(); ate = k === 'Space'; ACT.close(); }
  });
  addEventListener('keyup', e => { if (e.key === ' ' && ate) { ate = false; e.preventDefault(); } });
  addEventListener('keyup', e => { const d = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (d && held === d) held = null; }); addEventListener('blur', () => { held = null; });
  const cellAt = e => { const b = cv.getBoundingClientRect(), T = 16 * Z; if (three()) { const tall = map.mons.filter(m => !isDead(m) && R.seen[m.y * W + m.x]).map(m => [m.x, m.y, m.boss ? .9 : .5]); for (let i = 0; i < W * H; i++) if (map.t[i] === 2 && R.seen[i]) tall.push([i % W, i / W | 0, .7]); return Blocks.pick((e.clientX - b.left) * dpr, (e.clientY - b.top) * dpr, tall); } return [Math.floor(((e.clientX - b.left) * dpr - me.ox) / T), Math.floor(((e.clientY - b.top) * dpr - me.oy) / T)]; };
  cv.addEventListener('pointerdown', e => { if (!R || panel || F || R.dn || !map) return; const [x, y] = cellAt(e); hudDirty = true; path = route(x, y); });
  cv.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !R || !map) return; const [x, y] = cellAt(e), m = x >= 0 && y >= 0 && x < W && y < H && R.seen[y * W + x] ? monAt(x, y) : null; if ((m || null) !== hover) { hover = m || null; hudDirty = true; } });
  cv.addEventListener('pointerleave', () => { hover = null; hudDirty = true; });
  new ResizeObserver(size).observe(cv);

  // ---- opening the page --------------------------------------------------------------------
  const looks = () => { paint($('looks'), () => SPRITES.LOOKS.map((l, i) => `<button type="button" data-look="${i}" aria-pressed="${i === P.look}" aria-label="Cloak ${i + 1}">${ico(man(i, '--------'), 1.7)}</button>`).join('')); };
  $('looks').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (b) { P.look = +b.dataset.look; looks(); heroes(); labelTitle(); $('looks').children[P.look].focus(); } });
  const WHY = { none: 'There is no room with that code. Check it with your friend, or host your own.', full: 'That room is full. Rooms hold 8 players.', off: 'Could not connect. Some school and work networks block this. Try again, or play alone for now.' };
  const inRoom = () => { try { history.replaceState(null, '', Online.link()); } catch (e) { } };
  let busy = false;
  const setOut = async how => {
    if (busy || playing) return; const code = $('rc').value.toUpperCase().replace(/[^A-Z]/g, ''), err = t => { $('err').hidden = !t; $('err').textContent = t || ''; }; err('');
    if (how === 'join' && code.length !== 5) { err('Room codes are five letters.'); return $('rc').focus(); }
    if (!P.cls) { if (!pickCls) { err('Pick a hero first.'); $('heroes').classList.add('nudge'); aloud('Pick your hero!'); return; } G.become(P, pickCls); }
    P.name = $('name').value.trim().slice(0, 14) || P.name || G.pick(Math.random, ['Bramble', 'Wick', 'Tansy', 'Cobb', 'Marrow', 'Juniper', 'Pike', 'Sorrel']);
    if (how !== 'solo') { busy = true; $('who').setAttribute('aria-busy', 'true'); const b = $(how), w = b.textContent; b.textContent = 'Connecting';  try { await (how === 'host' ? Online.host() : Online.join(code)); inRoom(); Net.start(); } catch (e) { err(WHY[e] || WHY.off); return; } finally { busy = false; b.textContent = w; $('who').removeAttribute('aria-busy'); } }
    begin(); if (how === 'host' && !R) open('invite');
  };
  $('who').addEventListener('submit', e => { e.preventDefault(); setOut($('rc').value.trim() ? 'join' : 'host'); }); $('host').addEventListener('click', e => { e.preventDefault(); setOut('host'); });
  $('join').addEventListener('click', () => setOut('join')); $('solo').addEventListener('click', () => setOut('solo')); $('rc').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setOut('join'); } });
  const begin = () => {
    migrate(P); if (!R) delete P.con.wing;
    playing = true; Save.use(slot); $('title').hidden = true; st = G.stats(P);
    if (R) { const r = R; Net.enter(r.code); allies = new Map(); if (r.dn) { r.by = r.by || 'The dark'; loadFloor(false); die(); } else { const same = r.gen === 3; if (!same) { r.gen = 3; r.dead = {}; r.cred = {}; } loadFloor(!same); log(`Back on floor ${r.f}`); } } else if (!P.trips) open('help');
    tellCamp(); hudDirty = true; save();
  };
  // ---- choosing a hero, by picture ----
  let pickCls = null; const SHOW = { tank: 's2222222', sin: 'd5777--7', wiz: 't4-444-4' };
  const heroes = () => { $('heroes').hidden = !!P.cls; $('heroq').hidden = !!P.cls; paint($('heroes'), () => G.CLASSES.map(c => `<button type="button" data-cls="${c}" aria-pressed="${c === pickCls}">${ico(man(P.look, SHOW[c]), 3)}<b>${sg(c, 1.2)}${G.KIT[c].name}</b></button>`).join('')); $('heror').textContent = pickCls && !P.cls ? G.KIT[pickCls].say : ''; };
  $('heroes').addEventListener('click', e => { const b = e.target.closest('[data-cls]'); if (!b || P.cls) return; pickCls = b.dataset.cls; $('heroes').classList.remove('nudge'); $('err').hidden = true; heroes(); labelTitle(); $('heroes').querySelector('[aria-pressed=true]').focus(); aloud(G.KIT[pickCls].say); });
  $('voice').addEventListener('click', () => setVoice(!voice));
  // ---- choosing a character: one for your own trips, another for trips with friends ----
  let slot = 0, sure = false;
  const choose = i => {
    slot = i; sure = false; const got = Save.read(i); P = Object.assign(G.newProfile(), got ? got.P : { look: Math.floor(Math.random() * 8) }); R = got ? got.R || null : null; st = G.stats(P);
    $('name').value = P.name; $('trip').hidden = !R; if (R) $('trip').textContent = `${P.name} has a trip under way on floor ${R.f}. It carries on however you play.`;
    const all = Save.all(), used = all.filter(Boolean).length, free = all.findIndex(d => !d), had = $('chars').contains(document.activeElement); $('chars').hidden = !used; $('del').hidden = !got; $('delgo').textContent = 'Delete this character'; $('delgo').className = '';
    paint($('chars'), () => all.map((d, n) => d ? `<button type="button" data-slot="${n}" aria-pressed="${n === i}">${ico(man(d.P.look, G.lookOf(d.P.cls ? migrate(d.P) : { eq: d.P.eq })), 1.7)}<span>${esc(d.P.name)}<small>${d.P.cls ? G.KIT[d.P.cls].name + ' ' : 'Level '}${d.P.lvl}${d.R ? `, floor ${d.R.f}` : ''}</small></span></button>` : n === free ? `<button type="button" data-slot="${n}" aria-pressed="${n === i}"><span>New character<small>Starts at level 1</small></span></button>` : '').join(''));
    pickCls = null; looks(); heroes(); labelTitle(); if (had) $('chars').querySelector('[aria-pressed=true]').focus();
  };
  $('chars').addEventListener('click', e => { const b = e.target.closest('[data-slot]'); if (b && !busy) { const n = +b.dataset.slot; choose(n); if (!Save.read(n) && e.detail) $('name').focus(); } });
  $('delgo').addEventListener('click', () => { if (busy) return; if (!sure) { sure = true; $('delgo').textContent = `Really delete ${P.name}, level ${P.lvl}? Tap again`; $('delgo').className = 'sure'; return; } Save.remove(slot); const n = Save.all().findIndex(Boolean); choose(Math.max(0, n)); });
  const start = () => {
    Blocks.start($('gl')); size(); paint($('voice'), () => sg('sound', 1.8)); $('voice').setAttribute('aria-pressed', voice); $('voice').hidden = !window.speechSynthesis; const all = Save.all(), l = Save.last(); choose(all[l] ? l : Math.max(0, all.findIndex(Boolean))); requestAnimationFrame(frame);
    const c = (new URLSearchParams(location.search).get('room') || '').toUpperCase(); if (/^[A-Z]{5}$/.test(c)) { $('rc').value = c; $('join').className = 'go'; $('host').className = ''; }
  };
  if (window.__test) window.__test.api = { get P() { return P; }, get R() { return R; }, get F() { return F; }, get map() { return map; }, get st() { return st; }, get allies() { return allies; }, get panel() { return panel; }, get gifts() { return gifts; }, leftOf, isDead, route, set path(p) { path = p; }, get path() { return path; }, enter, goDown, recalc, open, closePanel, take, monAt, tell, ACT };
  start();
}
