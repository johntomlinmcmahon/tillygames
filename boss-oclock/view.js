// Draws the game. Every frame the whole scene is listed again with put(), so there is no scene to keep in step with the rules.
// It keeps its own picture of the world from snapshots and events, which are the same for the host and for friends.
const VIEW = (() => {
  const T3 = window.THREE, D = DATA, TAU = SIM.TAU, clamp = SIM.clamp, HALF = D.HALF, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let ren, cam, scene, sun, hemi, ground, map, numMat, barMat, mat, ghostMat, softMat, W = 800, H = 600, ratio = 1, quality = 2, slow = 0, frames = 0, world = -1, deco = [], shake = 0, zoom = 1, now = 0;
  const V = { foes: new Map(), pals: new Map(), drops: new Map(), shots: new Map(), quests: new Map(), clock: 0, me: -1, g: null, p: [], onEvent() { } };
  const crowds = new Map(), M = new T3.Matrix4(), Q = new T3.Quaternion(), E = new T3.Euler(), P3 = new T3.Vector3(), S3 = new T3.Vector3(), WHITE = new T3.Color(1, 1, 1), col = new T3.Color();

  // ---- drawing lots of the same thing at once ----
  const crowd = key => {
    let c = crowds.get(key); if (c) return c; const soft = key[0] === '~', g = soft ? SOFT[key.slice(1)]() : ART.shape(key).clone(); c = { key, g, max: 0, n: 0, mesh: null, soft, ghosty: key.startsWith('foe:ghost') || key.startsWith('boss:ghost') };
    c.grow = max => { const old = c.mesh; c.max = max; const m = new T3.InstancedMesh(c.g, key === '~num' ? numMat : key === '~bar' ? barMat : soft ? softMat : c.ghosty ? ghostMat : mat, max); m.frustumCulled = false; m.castShadow = !soft && !c.ghosty && key !== 'bit'; m.receiveShadow = !soft && !key.startsWith('i:'); m.instanceColor = new T3.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); c.ph = new T3.InstancedBufferAttribute(new Float32Array(max), 1); if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); c.ph.array.set(c.last.array); scene.remove(old); old.dispose(); } c.g.setAttribute('ph', c.ph); c.last = c.ph; c.mesh = m; if (soft) m.renderOrder = key === '~num' ? 9 : key === '~bar' ? 8 : 2; scene.add(m); };
    c.grow(8); crowds.set(key, c); return c;
  };
  const SOFT = {
    bar: () => new T3.PlaneGeometry(1, 1), num: () => new T3.PlaneGeometry(.62, 1),
    disc: () => { const g = new T3.CircleGeometry(1, 20); g.rotateX(-Math.PI / 2); return g; }, ring: () => { const g = new T3.RingGeometry(.86, 1, 28); g.rotateX(-Math.PI / 2); return g; }, arc: () => { const g = new T3.RingGeometry(.42, 1, 18, 1, Math.PI / 2 - 1.25, 2.5); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); return g; }, line: () => { const g = new T3.RingGeometry(.975, 1, 48); g.rotateX(-Math.PI / 2); return g; }, spin: () => { const g = new T3.RingGeometry(.35, 1, 28); g.rotateX(-Math.PI / 2); return g; }, ball: () => new T3.BoxGeometry(1, 1, 1), beam: () => { const g = new T3.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); return g; }, tile: () => { const g = new T3.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; },
  };
  const put = (key, x, y, z, ry = 0, s = 1, c = WHITE, ph = 0, rx = 0, rz = 0, sy = s) => { const k = crowd(key); if (k.n >= k.max) k.grow(k.max * 2); E.set(rx, ry, rz, 'YXZ'); M.compose(P3.set(x, y, z), Q.setFromEuler(E), S3.set(s, sy, s)); k.mesh.setMatrixAt(k.n, M); k.mesh.setColorAt(k.n, c); k.ph.array[k.n++] = ph; };
  const flush = () => { for (const c of crowds.values()) { c.mesh.count = c.n; c.mesh.visible = c.n > 0; if (c.n) { c.mesh.instanceMatrix.needsUpdate = c.mesh.instanceColor.needsUpdate = c.ph.needsUpdate = true; } c.n = 0; } };

  // ---- little bits flying about ----
  const bits = [], fx = [], nums = [], tint = {}; const T = q => tint[q] || (tint[q] = new T3.Color(q));
  const burst = (x, y, z, cs, n = 10, pow = 1, size = 1) => { if (calm) n = Math.min(n, 3); if (quality < 1) n >>= 1; for (let i = 0; i < n && bits.length < 420; i++) { const a = Math.random() * TAU, s = (.8 + Math.random() * 2.2) * pow; bits.push({ x, y: y + Math.random() * .4, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 2 + Math.random() * 3.4 * pow, c: T(cs[i % cs.length]), l: .4 + Math.random() * .4, s: size * (.7 + Math.random() * .8) }); } };
  const TINTS = [['#9ad86c', '#c8f0a0', '#ffffff'], ['#a8e0ff', '#ffffff', '#7ab8e8'], ['#ffb060', '#ff7a3c', '#ffe0a0']], BOOM = [['#ff7a24', '#ffc83c', '#fff2a8'], ['#ff9a3c', '#6a6a78', '#fff2a8'], ['#dff8ff', '#9cdcff', '#ffffff'], ['#a0a3ae', '#ced1da', '#8a6a4a']];

  // ---- the land ----
  const SKY = ['#9ad4f0', '#cfe6f6', '#5a2f30'], GROUND = [['#6fae45', '#79ba4c', '#66a33f'], ['#e4f0f8', '#eef7fc', '#d6e8f4'], ['#5c4a4a', '#665250', '#524040']], SIDE = ['#8a6242', '#9fc4dc', '#46302e'];
  const setWorld = i => {
    if (i === world) return; world = i; scene.background = ART.C(SKY[i]); scene.fog = new T3.Fog(SKY[i], 26, 46); hemi.color.set(['#eef6ff', '#f4f9ff', '#ffd8c0'][i]); hemi.groundColor.set(['#7a8a5a', '#a8c0d8', '#6a3a34'][i]); hemi.intensity = [.66, .7, .7][i]; sun.color.set(['#fff0d0', '#ffffff', '#ffc49a'][i]); sun.intensity = [.55, .42, .5][i];
    let sd = 9 + i; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647, N = HALF + 13, pos = [], nor = [], uv = [], cl = [], ix = [], L = V.land = SIM.land(i), cg = GROUND[i].map(ART.C), wet = ['#3f9be8', '#a8e4ff', '#ff7a24'].map(ART.C)[i], high = new Map(), c2 = ART.C(SIDE[i]); deco = []; for (const [k, x, y, a, z] of L.items) deco.push([k, x, 0, y, a, z]);
    const h = (x, y) => { const d = Math.max(Math.abs(x), Math.abs(y)) - HALF; if (d < 1) return L.pond(x, y) ? -.22 : 0; const k = x + ',' + y; if (!high.has(k)) high.set(k, d < 2 ? .5 : Math.min(3.5, .5 * Math.round(d * .7 + r() * 2.2))); return high.get(k); };
    const quad = (vs, n, c, u) => { const b = pos.length / 3; vs.forEach((v, k) => { pos.push(...v); nor.push(...n); uv.push(u[k][0], u[k][1]); cl.push(c.r, c.g, c.b); }); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }, U = v => [[0, v], [0, 0], [1, 0], [1, v]];
    for (let x = -N; x <= N; x++) for (let y = -N; y <= N; y++) {
      const t = h(x, y), a = x - .5, b = y - .5, lava = i === 2 && t > .5 && r() < .13, pond = t < 0; quad([[a, t, b], [a, t, b + 1], [a + 1, t, b + 1], [a + 1, t, b]], [0, 1, 0], pond ? wet : lava ? T('#ff8a30') : cg[(r() * 3) | 0], U(1));
      for (const [dx, dy, vs] of [[0, 1, q => [[a, t, b + 1], [a, q, b + 1], [a + 1, q, b + 1], [a + 1, t, b + 1]]], [1, 0, q => [[a + 1, t, b + 1], [a + 1, q, b + 1], [a + 1, q, b], [a + 1, t, b]]], [-1, 0, q => [[a, t, b], [a, q, b], [a, q, b + 1], [a, t, b + 1]]]]) { const q = h(x + dx, y + dy); if (q < t) quad(vs(q), [dx, 0, dy], c2, U(t - q)); }
      if (t > 0 && r() < .1 && !lava && !(y > HALF && y < HALF + 7)) deco.push(['land:tree' + i, x, t, y, r() * 6.3, .8 + r() * .5]); else if (t > 0 && r() < .09) deco.push(['land:bush' + i, x, t, y, r() * 6.3, 1]); else if (!t && r() < .035 && !L.solid(x, y)) deco.push(['land:bit' + i, x + r() * .6 - .3, 0, y + r() * .6 - .3, r() * 6.3, 1]);
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T3.Float32BufferAttribute(cl, 3)); g.setIndex(ix);
    if (ground) { scene.remove(ground); ground.geometry.dispose(); } ground = new T3.Mesh(g, new T3.MeshLambertMaterial({ map, vertexColors: true })); ground.receiveShadow = true; scene.add(ground);
  };

  // ---- keeping up with the game ----
  const TIER = V.TIER = ['#ffffff', '#8af05a', '#ffb02c', '#ff5a8a'];      // easy, harder, hardest
  V.info = i => {
    if ('s' in i) V.stats = i.s;
    if (i.g) { const was = V.g; V.g = i.g; setWorld(i.g[2]); if (!was || was[0] !== i.g[0]) { if (i.g[0] === 'lobby') { V.shots.clear(); V.foes.clear(); fx.length = 0; } if (i.g[0] === 'lobby') { V.drops.clear(); } } }
    if (i.p) { V.p = i.p; const ids = new Set(i.p.map(p => p.i)); for (const k of V.pals.keys()) if (!ids.has(k)) V.pals.delete(k); for (const p of i.p) { let q = V.pals.get(p.i); if (!q) V.pals.set(p.i, q = { x: 0, y: 0, tx: 0, ty: 0, f: 0, mv: 0, ph: 0, sw: 0, hop: 0 }); q.d = p; } }
    if (i.q) { const seen = new Set(); for (const [id, k, x, y, pr, gx, gy, parts, by, z] of i.q) { seen.add(id); let q = V.quests.get(id); if (!q) V.quests.set(id, q = { id, k: D.QUE[k], x, y, sh: 0, age: 0, ps: parts.map(t => ({ x: t[0], y: t[1] })) }); Object.assign(q, { tx: x, ty: y, pr, gx, gy, parts, by, z }); } for (const k of V.quests.keys()) if (!seen.has(k)) V.quests.delete(k); }
  };
  V.solid = (x, y) => !!V.land && (V.land.solid(x, y) || x === -4 && y === -3 && V.p.some(p => p.st > 0));
  V.snap = s => {
    if (Math.abs(s.c - V.clock) > .25) V.clock = s.c; else V.clock += (s.c - V.clock) * .1; V.t = s.t; for (const [id, x, y, f, mv, iv] of s.p) { const q = V.pals.get(id); if (!q) continue; if (Math.hypot(x - q.tx, y - q.ty) > 4) { q.x = x; q.y = y; } q.tx = x; q.ty = y; q.iv = iv; if (id !== V.me) { q.tf = f; q.mv = mv; } }
    const seen = new Set(); for (const [id, tz, x, y, fl] of s.e) { const t = (tz & 15) % D.FOE.length; seen.add(id); let e = V.foes.get(id); if (!e || e.t !== t) V.foes.set(id, e = { t, x, y, f: 0, ph: Math.random() * 6, age: 0 }); e.tx = x; e.ty = y; e.fl = fl; e.z = tz >> 4; if (fl & 1) e.hit = .1; } for (const [k] of V.foes) if (!seen.has(k)) V.foes.delete(k);
  };
  const pal = id => { const q = V.pals.get(id); return q && { x: q.x, y: q.y }; };
  V.event = a => {
    const [t, ...v] = a;
    if (t === 's') { const [id, k, own, x, y, vx, vy, life, sc, back] = v; V.shots.set(id, { k, own, x, y, vx, vy, life, sc, back, t: 0 }); } else if (t === 'x') V.shots.delete(v[0]);
    else if (t === 'd') V.drops.set(v[0], { k: D.PUPS[v[1]], x: v[2], y: v[3], big: v[4], t: 0 }); else if (t === 'g') { const d = V.drops.get(v[0]); if (d) { d.to = v[1]; d.g = 0; } } else if (t === 'all') { for (const d of V.drops.values()) if (d.to == null) { d.to = V.me; d.g = -Math.random() * .4; } V.shots.clear(); }
    else if (t === 'k') { burst(v[0], .5, v[1], TINTS[Math.max(0, world)], v[2] > 1 ? 50 : 8, v[2] > 1 ? 2 : 1, v[2] > 1 ? 2 : 1); if (v[2] > 1) shake = .5; }
    else if (t === 'e') { const [x, y, r, k] = v; fx.push({ k: 'boom', x, y, r, c: BOOM[k][1], t: 0, d: .28 }); burst(x, .4, y, BOOM[k], 7 + r * 5 | 0, .7 + r * .35, 1.3); if (r > 1.7) shake = Math.max(shake, .12); }
    else if (t === 'z') { fx.push({ k: 'zap', x: v[0], y: v[1], c: v[2] ? '#9cecff' : '#ffe860', t: 0, d: .2, s: Math.random() }); burst(v[0], .3, v[1], ['#fff6b0', v[2] ? '#9cecff' : '#ffe03c'], 5, .8); }
    else if (t === 'a') fx.push({ k: 'arc', own: v[0], a: v[1], h: v[2], r: v[3], c: v[4] ? '#ff9a3c' : '#ffffff', t: 0, d: v[4] ? .3 : .2, fire: v[4] }); else if (t === 'm') fx.push({ k: 'fall', x0: v[0], y0: v[1], x: v[2], y: v[3], t: 0, d: v[4], r: v[5], m: v[6] });
    else if (t === 'h') { const q = V.pals.get(v[0]); if (q) burst(q.x, .8, q.y, ['#ff6a7a', '#ffffff'], 8, 1); if (v[0] === V.me) shake = .22; } else if (t === 'r') { const q = V.pals.get(v[0]); if (q) { fx.push({ k: 'boom', x: q.x, y: q.y, r: 3, c: '#fff6b0', t: 0, d: .4 }); burst(q.x, .8, q.y, ['#ffe86a', '#ffffff', '#8af05a'], 30, 1.6); } }
    else if (t === 'u') { const q = V.pals.get(v[0]); if (q) { fx.push({ k: 'boom', x: q.x, y: q.y, r: 3.4, c: '#ffd84c', t: 0, d: .6 }); burst(q.x, 1, q.y, ['#ffd84c', '#ff8adf', '#8af0ff', '#ffffff'], 50, 2, 1.3); } }
    else if (t === '+') { const q = V.pals.get(v[0]); if (q) for (let i = 0; i < 3; i++) fx.push({ k: 'rise', x: q.x + Math.random() - .5, y: q.y + Math.random() - .5, key: 'i:heart', t: -i * .12, d: .8 }); }
    else if (t === '#') { if (nums.length < 90 && Math.abs(v[0] - (V.cx || 0)) < 14 && Math.abs(v[1] - (V.cy || 0)) < 12) nums.push({ x: v[0] + Math.random() * .5 - .25, z: v[1], y: [0, 1, 1.7, 3][v[3]] || 1, n: String(v[2]), t: 0, dot: v[4], s: Math.min(1.25, .52 + Math.log10(1 + v[2]) * .2) }); }
    else if (t === 'G') { const q = V.pals.get(v[0]); if (q) { fx.push({ k: 'boom', x: q.x, y: q.y, r: v[1] === 1 ? 9 : 3, c: ['#ffe07a', '#9cecff', '#ffe07a', '#ffd23c', '#ff8aa8'][v[1]] || '#ffffff', t: 0, d: .6 }); burst(q.x, 1, q.y, ['#ffd84c', '#ff8adf', '#8af0ff'], 26, 1.6); for (let i = 0; i < 4; i++) fx.push({ k: 'rise', x: q.x + Math.random() - .5, y: q.y + Math.random() - .5, key: ['i:magnet', 'w:blizzard', 'i:xp', 'i:coin', 'i:heart'][v[1]] || 'i:xp', t: -i * .12, d: 1 }); } }
    else if (t === 'b') { const q = V.pals.get(v[0]); if (q) { burst(q.x, .9, q.y, ['#8af05a', '#ffffff'], 12, 1.1); fx.push({ k: 'rise', x: q.x, y: q.y, key: 'i:clover', t: 0, d: .8 }); } }
    else if (t === 'D') burst(v[0], .5, v[1], ['#ffe86a', '#ffffff'], 10, 1); else if (t === 'Y') { fx.push({ k: 'chest', x: v[0], y: v[1], t: 0, d: 2.6, z: v[2] }); fx.push({ k: 'boom', x: v[0], y: v[1], r: 4.5, c: '#ffd84c', t: 0, d: .7 }); burst(v[0], 1, v[1], ['#ffd84c', '#ff8adf', '#8af0ff', '#ffffff'], 60, 2, 1.4); }
    V.onEvent(a);
  };

  // ---- one frame ----
  const RING = ['#4fb4ff', '#ff6ab0', '#ffd23c', '#8af05a']; V.RING = RING; const F = new T3.Color(), SHOTR = ['arrow', 'fireball', 'snow', 'boomer', 'kaboomer', 'flake', 'starshot', 'swordshot', 'seed'], shape = (q, k) => F.set(q).multiplyScalar(k);
  const heroAt = (q, dt) => {
    const d = q.d, key = 'hero:' + D.HEROES[d.h].key; q.hop = .02;
    let y = q.hop; q.ph += dt * (q.mv ? 13 : 0); if (!q.mv) q.ph += (Math.round(q.ph / Math.PI) * Math.PI - q.ph) * Math.min(1, dt * 10); if (q.mv) y += Math.abs(Math.sin(q.ph)) * .06;
    for (let i = 0; i < 2; i++) put('~ring', q.x, q.hop + .03 + i * .012, q.y, 0, .56, T(RING[d.i]));
    if (d.d) { const k = 1 - d.rv; put(key, q.x, .35 + Math.sin(now * 2.4) * .12, q.y, now * .6, .85, WHITE, .6, .25, 0); put('~ball', q.x, 1 + Math.sin(now * 2.4) * .12, q.y, now * .4, 1.75, T('#bfe8ff')); put('~ring', q.x, .06, q.y, 0, 1.7, T('#ffffff')); if (d.rv > 0) put('~disc', q.x, .05, q.y, 0, 1.7 * d.rv, T('#8af05a')); return; }
    const blink = q.iv && !calm && Math.sin(now * 26) > .2; put(key, q.x, y, q.y, q.f, 1, blink ? shape('#ffffff', 1.7) : WHITE, q.ph, q.mv ? .06 : 0); if (d.st >= D.STATUE.step) put('crown:' + D.statueTier(d.st), q.x, y + 1.2, q.y, q.f, .8); if (d.sh > 0) put('~ball', q.x, y + .75, q.y, now, 1.35, T('#6ab0ff'));
    for (const [w, l] of d.w) { const k = D.WEP[w], o = SIM.spin(k, l, d.a || 1); if (o) for (let i = 0; i < o.n; i++) { const a = V.clock * o.v + i / o.n * TAU; put('spin:' + k, q.x + Math.sin(a) * o.r, .6, q.y + Math.cos(a) * o.r, now * 9 + i, 1); } }
  };
  const statue = (h, n, x, z) => { const t = D.statueTier(n), H = V.view === 'title' ? .35 + Math.min(.5, n * .03) : Math.min(2.6, .5 + n * .07); put('ped:' + t, x, 0, z, 0, 1.25, WHITE, 0, 0, 0, H); put('statue:' + D.HEROES[h].key + ':' + t, x, H, z, 0, 1.15, WHITE, .5); if (t > 2 && !calm && Math.random() < .08) bits.push({ x: x + Math.random() * 1.4 - .7, y: H + Math.random() * 1.4, z: z + .5, vx: 0, vz: 0, vy: 1.6, c: T('#fff6c8'), l: .5, s: .8 }); };
  V.frame = (dt, mine) => {
    now += dt; frames++; const paused = V.paused; if (!paused) V.clock += dt; const k = Math.min(1, dt * 16);
    const me = V.pals.get(V.me); if (me && mine) { me.x = mine.x; me.y = mine.y; me.mv = mine.mv; me.tf = mine.f; }
    for (const [id, q] of V.pals) { if (id !== V.me) { q.x += (q.tx - q.x) * k; q.y += (q.ty - q.y) * k; } if (q.tf != null) { let df = ((q.tf - q.f) % TAU + TAU * 1.5) % TAU - Math.PI; q.f += df * Math.min(1, dt * 14); } }
    const X0 = V.cx || 0, Y0 = V.cy || 0, wide = 13 * Math.max(.75, W / H / 1.5) + 3; for (const d of deco) if (Math.abs(d[1] - X0) < wide + Math.max(0, Y0 - d[3]) * .5 && d[3] > Y0 - 17 && d[3] < Y0 + 9) put(d[0], d[1], d[2], d[3], d[4], d[5]);
    if (V.land && V.view !== 'title') for (const [x, y] of V.land.soups) if (Math.abs(x - X0) < wide && Math.abs(y - Y0) < 16) { put('~line', x, .03, y, 0, 2.4, T('#ff8aa8')); put('i:heart', x, 2.2 + Math.sin(now * 3) * .12, y, Math.sin(now * 1.5) * .5, 1.15); if (!calm && Math.random() < dt * 4) bits.push({ x: x + Math.random() * .5 - .25, y: 1, z: y, vx: 0, vz: 0, vy: 2.6, c: T('#ffc0d0'), l: .5, s: .9 }); }
    for (const [, q] of V.pals) if (q.d) heroAt(q, dt);
    // the best statue among the players stands by the start, and on the title screen
    let top = null; for (const p of V.p) if (p.st > 0 && (!top || p.st > top.st)) top = p; if (V.view === 'title') top = V.mystatue; if (top) statue(top.h, top.st, V.view === 'title' ? (W / H < .8 ? 1.75 : 3.1) : -4, V.view === 'title' ? (W / H < .8 ? -1.6 : -2.6) : -3);
    // quests
    for (const q of V.quests.values()) {
      const kq = Math.min(1, dt * 8); q.x += (q.tx - q.x) * kq; q.y += (q.ty - q.y) * kq; q.sh += (q.pr - q.sh) * kq; q.age += dt; q.parts.forEach((t, i) => { const o = q.ps[i] || (q.ps[i] = { x: t[0], y: t[1] }); o.mv = Math.hypot(t[0] - o.x, t[1] - o.y); if (o.mv > .05) o.f = Math.atan2(t[0] - o.x, t[1] - o.y); o.x += (t[0] - o.x) * kq; o.y += (t[1] - o.y) * kq; });
      const pop = Math.min(1, q.age * 3), ring = (x, y, r, c) => { put('~ring', x, .04, y, 0, r * pop, T('#ffffff')); if (q.sh > .01) put('~disc', x, .05, y, 0, r * q.sh, T(c)); }, light = (x, y) => { if (Math.hypot(x - X0, y - Y0) > 3.5) put('~beam', x, 0, y, now * .5, .7, T(TIER[q.z]), 0, 0, 0, 12); }, bob = Math.sin(now * 3) * .12;
      for (let i = 0; i < q.z; i++) put('i:xp', q.x + (i - (q.z - 1) / 2) * .62, { circle: 2.5, nest: 2.9, champ: 3.6, cart: 1.9, gold: 2, ducks: 2.4 }[q.k] || 1.7, q.y, Math.sin(now * 2) * .4, .6, T('#ffffff'), -.5);
      if (q.k === 'circle') { ring(q.x, q.y, 2.5, '#ff7ae0'); put('~disc', q.x, .03, q.y, 0, 2.5 * pop, T('#ff7ae0')); put('q:gem', q.x, 1.3 + bob, q.y, now * 1.5, 1.1 * pop); light(q.x, q.y, '#ff9af0'); }
      if (q.k === 'cart') { put('q:goal', q.gx, 0, q.gy, 0, 1); ring(q.x, q.y, 1.9, '#ffd83c'); const a = Math.atan2(q.gx - q.x, q.gy - q.y), D2 = Math.hypot(q.gx - q.x, q.gy - q.y); for (let i = 1; i < D2; i += 1.1) put('~disc', q.x + Math.sin(a) * i, .04, q.y + Math.cos(a) * i, 0, .16 + .06 * Math.sin(now * 6 - i * 1.4), T('#ffffff')); put('q:cart', q.x, Math.hypot(q.tx - q.x, q.ty - q.y) > .02 ? Math.abs(Math.sin(now * 14)) * .06 : 0, q.y, a, pop); light(q.x, q.y, '#ffe07a'); }
      if (q.k === 'pads') { q.parts.forEach(t => put('q:pad' + (t[2] ? 1 : 0), t[0], t[2] ? -.03 : .02, t[1], 0, .92 * pop)); put('q:chest', q.x, .02, q.y, 0, .95 * pop + Math.sin(now * 5) * .02); light(q.x, q.y, '#a8ff8a'); }
      if (q.k === 'ducks') { put('q:home', q.x, 0, q.y, 0, 1.15 * pop); put('~ring', q.x, .04, q.y, 0, 2.6, T('#ffe07a')); light(q.x, q.y, '#ffe86a'); q.parts.forEach((t, i) => { const o = q.ps[i]; if (t[2] === -2) { const a = i / q.parts.length * TAU; put('q:duck', q.x + Math.sin(a) * 1.5, .1 + Math.abs(Math.sin(now * 5 + i)) * .12, q.y + Math.cos(a) * 1.5, a, .8); return; } put('q:duck', o.x, Math.abs(Math.sin(now * (o.mv > .05 ? 12 : 3) + i)) * .1, o.y, o.mv > .05 ? o.f || 0 : Math.sin(now + i) * .8, .85 * pop); if (t[2] === -1) { put('~ring', o.x, .04, o.y, 0, .8 + Math.sin(now * 4) * .1, T('#ffe86a')); light(o.x, o.y, '#ffe86a'); } }); }
      if (q.k === 'champ') put('~ring', q.x, .05, q.y, now, 2.2, T(TIER[q.z]));
      if (q.e || q.k === 'gold' || q.k === 'nest' || q.k === 'champ') { const nest = q.k !== 'gold'; light(q.x, q.y, nest ? '#c89af0' : '#ffd83c'); const w = nest ? 2 : 1.2, y = q.k === 'champ' ? 2.7 : nest ? 1.9 : 1.25; if (q.sh > .01) { put('~bar', q.x, y, q.y, 0, w, T('#1c1233'), 0, -.98, 0, .24); const f = 1 - q.sh; put('~bar', q.x - w * (1 - f) / 2 * .95, y + .02, q.y + .02, 0, w * f * .95, T('#ff5a6a'), 0, -.98, 0, .15); } }
    }
    // monsters
    for (const e of V.foes.values()) {
      const dx = e.tx - e.x, dy = e.ty - e.y; e.x += dx * k; e.y += dy * k; e.age += dt; const v = Math.hypot(dx, dy); if (v > .02) { const df = ((Math.atan2(dx, dy) - e.f) % TAU + TAU * 1.5) % TAU - Math.PI; e.f += df * Math.min(1, dt * 7); }
      const n = D.FOE[e.t], fr = e.fl & 4, boss = e.fl & 16, s = (e.fl & 128 ? 1.15 : D.SIZES[e.z] || 1) * Math.min(1, .2 + e.age * 4); if (!fr) e.ph += dt * (n === 'bat' ? 16 : boss ? 6 : 10); e.hit = Math.max(0, (e.hit || 0) - dt);
      if (n === 'nest') e.f = 0; let y = n === 'bat' ? .25 + Math.sin(e.ph * .3) * .1 : n === 'ghost' ? .15 + Math.sin(e.ph * .3) * .12 : 0, sy = s; if (n === 'slime' && !fr) { const h = Math.abs(Math.sin(e.ph * .5)); y = h * .28 * s; sy = s * (.82 + h * .3); } let wob = fr ? 0 : n === 'nest' ? Math.sin(now * 3) * .02 : Math.sin(e.ph) * .07; if (e.fl & 64) wob = Math.sin(now * 50) * .12;
      const c = e.hit > 0 ? shape('#ffffff', boss ? 1.5 : 2.6) : e.fl & 32 ? shape('#ff9a9a', 1.3 + Math.sin(now * 12) * .2) : fr ? shape('#8fd8ff', 1.3) : e.fl & 8 ? shape('#ffd0b0', 1.12) : e.fl & 2 ? shape('#c0dcff', 1.05) : WHITE; put((boss ? 'boss:' : 'foe:') + n + ':' + (e.fl & 128 ? 3 : world), e.x, y, e.y, e.f, s, c, e.ph, 0, wob, sy); if (e.fl & 128 && Math.random() < dt * 9) bits.push({ x: e.x, y: .8, z: e.y, vx: 0, vz: 0, vy: 2, c: T('#fff2a8'), l: .5, s: 1 }); if (quality < 2) put('~disc', e.x, .02, e.y, 0, .4 * s, T('#000000')); if (e.fl & 8 && Math.random() < dt * 8 && bits.length < 300) bits.push({ x: e.x, y: .6 * s, z: e.y, vx: 0, vz: 0, vy: 2.4, c: T('#ffb03c'), l: .4, s: 1 });
    }
    // stars and blocks on the ground
    for (const [id, d] of V.drops) { d.t += dt; if (d.to == null && (Math.abs(d.x - X0) > wide || Math.abs(d.y - Y0) > 16)) continue; let x = d.x, y = (d.k === 'gift' ? .55 : .32) + Math.sin(now * 3 + id) * .07, z = d.y, s = (d.k === 'gift' ? .95 : d.big ? .62 : d.k === 'xp' ? .42 : .5) * Math.min(1, d.t * 5); if (d.to != null) { d.g += dt; const q = V.pals.get(d.to), h = Math.max(0, d.g / .22); if (!q || h >= 1) { V.drops.delete(id); V.onEvent(['got', d.k, d.to]); continue; } x += (q.x - x) * h * h; z += (q.y - z) * h * h; y += Math.sin(h * Math.PI) * .7; } put('i:' + d.k, x, y, z, now * 2.4 + id, s); }
    // things in the air
    for (const [id, s] of V.shots) { if (!paused && !SIM.fly(s, s.own < 0 ? null : pal(s.own), dt)) { V.shots.delete(id); continue; } const n = SHOTR[s.k], spin = s.back || n === 'starshot'; put('shot:' + n, s.x, .62, s.y, spin ? now * 16 : Math.atan2(s.vx, s.vy), s.sc * (n === 'flake' || n === 'kaboomer' ? .85 : 1), WHITE, 0, n === 'snow' ? now * 8 : 0); if ((n === 'fireball' || n === 'kaboomer') && Math.random() < dt * 30 && quality > 0) bits.push({ x: s.x, y: .6, z: s.y, vx: 0, vz: 0, vy: 1, c: T('#ffb03c'), l: .3, s: 1.1 }); }
    for (let i = fx.length; i--;) {
      const f = fx[i]; f.t += dt; const h = f.t / f.d; if (h >= 1) { fx.splice(i, 1); continue; } if (h < 0) continue;
      if (f.k === 'boom') { put('~disc', f.x, .08, f.y, 0, f.r * (.4 + h * .7), T(f.c)); put('~ring', f.x, .1, f.y, 0, f.r * (.5 + h * .7), T('#ffffff')); }
      if (f.k === 'arc') { const q = V.pals.get(f.own); if (!q) continue; if (f.h > 3) put('~spin', q.x, .55, q.y, now * 10, f.r * Math.min(1, .5 + h), T(f.c)); else put('~arc', q.x, .55, q.y, f.a + (.5 - h) * 1.2, f.r, T(f.c)); for (let j = 0; j < (f.h > 3 ? 2 : 1); j++) { const a = f.h > 3 ? f.a + h * TAU + j * Math.PI : f.a + (.5 - h) * 2.4; put(f.fire ? 'shot:swordshot' : 'shot:swordshot', q.x + Math.sin(a) * f.r * .62, .62, q.y + Math.cos(a) * f.r * .62, a, 1, f.fire ? shape('#ffa040', 1.5) : WHITE); } if (f.fire && quality > 0) burst(q.x + Math.sin(now * 40) * f.r * .8, .5, q.y + Math.cos(now * 40) * f.r * .8, BOOM[0], 1, .4, 1.4); }
      if (f.k === 'fall') { put('~disc', f.x, .05, f.y, 0, f.r * h, T('#ff7a5a')); put('~ring', f.x, .06, f.y, 0, f.r, T('#ffffff')); const y = f.m ? 9 * (1 - h) + .3 : .5 + Math.sin(h * Math.PI) * 2.4; put(f.m ? 'shot:fireball' : 'w:bomb', f.x0 + (f.x - f.x0) * h, y, f.y0 + (f.y - f.y0) * h, now * 5, f.m ? 1.5 : .75, WHITE, 0, now * 6); }
      if (f.k === 'zap') { let x = 0, z = 0; for (let j = 0; j < 6; j++) { const nx = j === 5 ? 0 : Math.sin(f.s * 40 + j * 9) * .4, nz = Math.cos(f.s * 70 + j * 7) * .2; put('~beam', f.x + (x + nx) / 2, j * .95, f.y + z, 0, .2 + .1 * (1 - h), T(j % 2 ? '#ffffff' : f.c), 0, 0, (nx - x) * -.8, 1.05); x = nx; z = nz; } put('~disc', f.x, .06, f.y, 0, .7 * (1 - h), T(f.c)); }
      if (f.k === 'chest') { const z = h < .12 ? h / .12 : h > .85 ? (1 - h) / .15 : 1; put('q:chest', f.x, .5 + Math.abs(Math.sin(h * 14)) * .5 * (1 - h), f.y, now * 2, [1, 1.2, 1.7, 2.3][f.z || 1] * z); }
      if (f.k === 'rise') put(f.key, f.x, .8 + h * 1.6, f.y, now * 3, .5 * Math.sin(Math.min(1, h * 1.2) * Math.PI) + .05);
    }
    for (let i = bits.length; i--;) { const p = bits[i]; p.l -= dt; if (p.l <= 0) { bits[i] = bits[bits.length - 1]; bits.pop(); continue; } p.vy -= 10 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y = Math.max(.06, p.y + p.vy * dt); put('bit', p.x, p.y, p.z, 0, Math.min(1, p.l * 4) * p.s, p.c); }
    // how hard each hit was
    for (let i = nums.length; i--;) { const q = nums[i]; q.t += dt; const h = q.t / .75; if (h >= 1) { nums[i] = nums[nums.length - 1]; nums.pop(); continue; } const z = q.s * (h < .15 ? .6 + h * 4 : h > .7 ? (1 - h) / .3 : 1.2 - Math.min(.2, (h - .15) * 1.2)), up = q.y + .3 + h * 1.1, c = q.dot ? T('#ffab4c') : q.n.length > 2 ? T('#ffd83c') : WHITE; for (let k = 0; k < q.n.length; k++) put('~num', q.x + (k - (q.n.length - 1) / 2) * .47 * z, up, q.z, 0, z, c, +q.n[k], -.96); }
    // the camera follows my hero
    const t = me || { x: 0, y: 0 }, tall = W / H < .8, want = (V.view === 'title' ? .42 : 1.1) * (tall ? 1.16 : W / H < 1.2 ? 1.08 : 1); zoom += (want - zoom) * Math.min(1, dt * 4); const kk = Math.min(1, dt * 9); V.cx = V.cx == null || Math.abs(t.x - V.cx) > 9 ? t.x : V.cx + (t.x - V.cx) * kk; V.cy = V.cy == null || Math.abs(t.y - V.cy) > 9 ? t.y : V.cy + (t.y - V.cy) * kk;
    shake = Math.max(0, shake - dt); const sh = calm ? 0 : shake * .5, sx = (Math.random() - .5) * sh, sz = (Math.random() - .5) * sh, title = V.view === 'title', low = title ? 4.4 : 13.2 * zoom, bk = title ? 6.6 : 9 * zoom, off = title ? V.shift || 0 : 0; cam.position.set(V.cx + sx + off, low, V.cy + bk + sz); cam.lookAt(V.cx + sx + off, title ? 1 + (V.lift || 0) : 0, V.cy + sz + (title ? 0 : .2)); sun.position.set(V.cx - 7, 15, V.cy + 7); sun.target.position.set(V.cx, 0, V.cy);
    if (mine === undefined) return; flush(); if (V.blind) return; ren.render(scene, cam); V.calls = ren.info.render.calls; V.tris = ren.info.render.triangles;
    if (V.measure !== false && !document.hidden) { slow += (dt > .03 ? 1 : dt < .02 ? -.4 : .1); slow = clamp(slow, 0, 90); if (slow >= 90 && quality > 0) { quality--; slow = 0; tune(); } }
  };
  const tune = () => { const k = quality > 1 ? Math.min(ratio, 2) : quality ? Math.min(ratio, 1.2) : .75; ren.setPixelRatio(1); ren.setSize(Math.round(W * k), Math.round(H * k), false); cam.aspect = W / H; cam.updateProjectionMatrix(); if (ren.shadowMap.enabled !== quality > 1) { ren.shadowMap.enabled = quality > 1; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } };
  V.size = (w, h, r) => { W = w; H = h; ratio = r; if (ren) tune(); };
  V.pick = (x, y) => { const v = new T3.Vector3(x / W * 2 - 1, 1 - y / H * 2, .5).unproject(cam).sub(cam.position); if (v.y > -.01) return null; const k = -cam.position.y / v.y; return [cam.position.x + v.x * k, cam.position.z + v.z * k]; };
  // where a spot on the ground is on the screen
  V.where = (x, y, up = 0) => { const v = new T3.Vector3(x, up, y).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z < 1]; };
  V.start = canvas => {
    try { ren = new T3.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
    ren.outputEncoding = T3.LinearEncoding; ren.shadowMap.enabled = true; ren.shadowMap.type = T3.PCFShadowMap; cam = new T3.PerspectiveCamera(42, 1, .5, 90); scene = new T3.Scene(); map = ART.grain(); mat = ART.stuff(map); ghostMat = ART.stuff(map, { transparent: true, opacity: .78 }); softMat = new T3.MeshBasicMaterial({ transparent: true, opacity: .34, depthWrite: false, side: T3.DoubleSide });
    hemi = new T3.HemisphereLight('#ffffff', '#666666', .66); sun = new T3.DirectionalLight('#fff0d0', .55); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .03; scene.add(hemi, sun, sun.target);
    const c = document.createElement('canvas'); c.width = 640; c.height = 104; const t = new T3.CanvasTexture(c), g = c.getContext('2d'), ink = () => { g.clearRect(0, 0, 640, 104); g.font = '84px Lilita, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; for (let i = 0; i < 10; i++) { g.lineWidth = 15; g.strokeStyle = '#1c1233'; g.strokeText(i, i * 64 + 32, 55); g.fillStyle = '#fff'; g.fillText(i, i * 64 + 32, 55); } t.needsUpdate = true; }; ink(); if (document.fonts) document.fonts.load('84px Lilita').then(ink).catch(() => { });
    numMat = new T3.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false }); numMat.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float ph;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvUv.x = (uv.x + ph) / 10.;'); }; barMat = new T3.MeshBasicMaterial({ depthTest: false, transparent: true, fog: false });
    setWorld(0); return true;
  };
  // ---- pictures for buttons, made from the same models ----
  const shots = new Map(); let ss, sm, sc, rt;
  V.icon = key => {
    if (shots.has(key)) return shots.get(key); const N = 144; if (!ss) { ss = new T3.Scene(); const d = new T3.DirectionalLight('#ffffff', .62); d.position.set(-2, 4, 5); ss.add(d, new T3.HemisphereLight('#ffffff', '#8a8a98', .62)); sm = ART.stuff(map); sc = new T3.OrthographicCamera(-1, 1, 1, -1, .1, 30); rt = new T3.WebGLRenderTarget(N, N); }
    const g = ART.shape(key), m = new T3.Mesh(g, sm), flat = /^(w|i):/.test(key), hold = new T3.Group(); m.rotation.set(0, 0, /^w:(sword|blaze|orbit|ring|bow)$|^i:(fight|hammer|key)$/.test(key) ? -.7 : 0); hold.add(m); hold.rotation.set(flat ? .18 : .5, flat ? -.32 : -.6, 0); ss.add(hold); hold.updateMatrixWorld(true); const b = new T3.Box3().setFromObject(m, true), c = b.getCenter(new T3.Vector3()), z = b.getSize(new T3.Vector3()), r = Math.max(z.x, z.y) / 2 * 1.06; Object.assign(sc, { left: -r, right: r, top: r, bottom: -r }); sc.position.set(c.x, c.y, 12); sc.updateProjectionMatrix();
    const was = ren.shadowMap.enabled; ren.shadowMap.enabled = false; ren.setRenderTarget(rt); ren.setClearColor(0, 0); ren.clear(); ren.render(ss, sc); const px = new Uint8Array(N * N * 4); ren.readRenderTargetPixels(rt, 0, 0, N, N, px); ren.setRenderTarget(null); ren.shadowMap.enabled = was; ss.remove(hold);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), im = x.createImageData(N, N); for (let y = 0; y < N; y++) im.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4); x.putImageData(im, 0, 0); const u = cv.toDataURL(); shots.set(key, u); return u;
  };
  V.setWorld = setWorld; V.burst = burst; V.quality = v => { if (v != null) { quality = v; tune(); } return quality; };
  return V;
})();
