/* Plate tracking. Finds the end-on or angled discs on the bar and follows them. Pure functions on greyscale frames.
   A full-size plate is 45 cm across. Seen from any side its image is an ellipse whose HEIGHT is still the full 45 cm;
   only its width shrinks, by the cosine of the camera angle. So height gives scale and width/height is known in advance. */
const Plates = (() => {
  if (typeof Camera === 'undefined') globalThis.Camera = require('./camera.js');
  const NA = 56, COS = Array.from({ length: NA }, (_, i) => Math.cos(i/NA*2*Math.PI)), SIN = Array.from({ length: NA }, (_, i) => Math.sin(i/NA*2*Math.PI));
  function grad(g, W, H, boxes) { const X = new Float32Array(W*H), Y = new Float32Array(W*H);      // Scharr-like, contrast-normalised so dark plates on dark floors still count
    for (const [x0, y0, x1, y1] of boxes || [[0, 0, W, H]]) for (let y = Math.max(1, y0|0); y < Math.min(H-1, y1); y++) for (let x = Math.max(1, x0|0); x < Math.min(W-1, x1); x++) { const i = y*W+x; if (X[i] || Y[i]) continue;
      const gx = (g[i-W+1]+2*g[i+1]+g[i+W+1]) - (g[i-W-1]+2*g[i-1]+g[i+W-1]), gy = (g[i+W-1]+2*g[i+W]+g[i+W+1]) - (g[i-W-1]+2*g[i-W]+g[i-W+1]);
      const m = Math.sqrt(gx*gx + gy*gy), k = m < 10 ? 0 : 1/(m+45); X[i] = gx*k; Y[i] = gy*k; }
    return { X, Y, W, H, g }; }
  // How well an ellipse outline sits on edges that run along it. Dark inside / light outside or the reverse, but it must agree around the rim.
  // len: half the length of a stack of plates along the bar. A stack is an oval pulled out sideways: as tall as one plate, but wider. One plain oval around it would come out too tall.
  function rim(G, cx, cy, b, r, phi = 0, len = 0) { const a = Math.max(b*r, 2), cp = Math.cos(phi), sp = Math.sin(phi); let pos = 0, neg = 0, n = 0;
    for (let i = 0; i < NA; i++) { const u = a*COS[i] + (COS[i] > 0 ? len : -len), w = b*SIN[i], x = cx + u*cp - w*sp, y = cy + u*sp + w*cp; if (x < 1 || y < 1 || x > G.W-2 || y > G.H-2) continue;
      const p = COS[i]/a, q = SIN[i]/b, m = Math.sqrt(p*p + q*q), nx = (p*cp - q*sp)/m, ny = (p*sp + q*cp)/m; const j = Math.round(y)*G.W + Math.round(x), d = G.X[j]*nx + G.Y[j]*ny; n++; if (d > 0) pos += d; else neg -= d; }
    return n < NA*.55 ? 0 : (Math.max(pos, neg) - .35*Math.min(pos, neg)) / n; }
  function patch(G, cx, cy, b, r) { const o = new Float32Array(15*15); let s = 0; for (let j = 0; j < 15; j++) for (let i = 0; i < 15; i++) { const x = Math.round(cx + (i-7)/7*b*r*1.15), y = Math.round(cy + (j-7)/7*b*1.15); o[j*15+i] = x<0||y<0||x>=G.W||y>=G.H ? NaN : G.g[y*G.W+x]; if (o[j*15+i] === o[j*15+i]) s++; }
    let m = 0; for (const v of o) if (v === v) m += v/s; let q = 0; for (let i = 0; i < 225; i++) if (o[i] === o[i]) { o[i] -= m; q += o[i]**2; } q = Math.sqrt(q)+1e-6; for (let i = 0; i < 225; i++) o[i] = o[i] === o[i] ? o[i]/q : 0; return o; }
  const ncc = (a, b) => { let s = 0; for (let i = 0; i < 225; i++) s += a[i]*b[i]; return s; };

  /* hands: [{l:{x,y}, r:{x,y}}] px; rad: expected plate radius px from body size; c: |cos| of camera angle; k0: frame where the bar rests or is held still */
  /* Edge-on plates (camera in front or behind) are upright slabs, not ellipses: look for two straight sides, then the ends where they stop. */
  function slab(G, h, rad) { const mx = (h.l.x+h.r.x)/2, my = (h.l.y+h.r.y)/2, hw = Math.abs(h.r.x-h.l.x)/2, out = [], at = (x, y) => x < 1 || y < 1 || x > G.W-2 || y > G.H-2 ? 0 : G.X[Math.round(y)*G.W+Math.round(x)];
    for (const e of [-1, 1]) { let best = { s: 0 }; for (let t = Math.max(hw+3, rad*1.3); t < rad*4.6; t++) for (let w = 3; w < rad*.8; w++) for (let dy = -rad*.6; dy <= rad*.6; dy += 3) { let a = 0, b = 0; for (let q = -7; q <= 7; q++) { a += at(mx+e*t-w, my+dy+q/7*rad*.75); b += at(mx+e*t+w, my+dy+q/7*rad*.75); } if (a*b >= 0) continue; const s = Math.min(Math.abs(a), Math.abs(b))/15 - .003*Math.abs(dy)/rad; if (s > best.s) best = { s, x: mx+e*t, y: my+dy, w, sg: Math.sign(a) }; }
      if (best.s < .25) continue; const side = y => (at(best.x-best.w, y) + at(best.x-best.w+1, y) + at(best.x-best.w-1, y) - at(best.x+best.w, y) - at(best.x+best.w-1, y) - at(best.x+best.w+1, y))*best.sg/2;
      const run = d => { let k = 0, miss = 0, end = 0; while (k < rad*2) { k++; if (side(best.y+d*k) > .18) { end = k; miss = 0; } else if (k > rad*.45 && ++miss > 4) break; } return end; }; const u = run(-1), v = run(1), b = (u+v)/2;
      if (b > rad*.6 && b < rad*1.6) out.push({ s: best.s, x: best.x, y: best.y + (v-u)/2, b, r: Math.max(.12, best.w/b), end: e, slab: true }); }
    return out; }
  const slabFit = (G, x, y, b, r) => { const w = b*r; let a = 0, c = 0; for (let q = -7; q <= 7; q++) { const Y = Math.round(y+q/7*b*.85), l = Math.round(x-w), m = Math.round(x+w); if (Y < 1 || l < 1 || m > G.W-2 || Y > G.H-2) continue; a += G.X[Y*G.W+l]; c += G.X[Y*G.W+m]; }
    let t = 0, u = 0, n = 0; for (let k = -2; k <= 2; k++) { const X = Math.round(x+k/3*w), T = Math.round(y-b), B = Math.round(y+b); if (X < 1 || X > G.W-2 || T < 1 || B > G.H-2) continue; t += G.Y[T*G.W+X]; u += G.Y[B*G.W+X]; n++; }
    return a*c >= 0 ? 0 : Math.min(Math.abs(a), Math.abs(c))/15*.75 + (n && t*u < 0 ? Math.min(Math.abs(t), Math.abs(u))/n*.5 : 0); };
  const fit = (G, p, x, y, b, r, phi) => p.slab ? slabFit(G, x, y, b, r) : rim(G, x, y, b, r, phi);

  /* Near side-on: one plate faces the camera. A camera above or below the bar shifts it well away from the hands, so search all around them. */
  function disc(G, h, rad, c) { const mx = (h.l.x+h.r.x)/2, my = (h.l.y+h.r.y)/2, all = [], d = Math.max(3, rad*.07); for (let b = rad*.93; b <= rad*1.9; b *= 1.07) for (let dx = -rad*2.4; dx <= rad*2.4; dx += d) for (let dy = -rad*2.4; dy <= rad*2.4; dy += d) { const x = mx+dx, y = my+dy; if (x < b*.4 || x > G.W-b*.4 || y > G.H-b*.5) continue; const q = rim(G, x, y, b, .95); if (q > .25) all.push({ s: q, x, y, b }); }
    all.sort((p, q) => q.s - p.s); const top = []; for (const p of all.slice(0, 400)) if (top.length < 8 && !top.some(t => Math.hypot(t.x-p.x, t.y-p.y) < rad*.15 && Math.abs(t.b/p.b-1) < .1)) top.push(p);
    for (const p of top) { p.r = .97; climb(G, p, 3); p.lip = Math.max(...[.84, .87, .9, .93].map(k => rim(G, p.x, p.y, p.b*k, p.r))); }      // a real plate has a second ring just inside its edge
    top.sort((p, q) => q.s + .4*q.lip - p.s - .4*p.lip); return top.slice(0, 3).map(p => ({ ...p, end: 0 })); }
  function climb(G, p, st) { for (let k = st; k > .4; k /= 2) for (let it = 0; it < 12; it++) { let up = false; for (const [dx, dy, db, dr] of [[k,0,0,0],[-k,0,0,0],[0,k,0,0],[0,-k,0,0],[0,0,k,0],[0,0,-k,0],[0,k/2,k/2,0],[0,-k/2,k/2,0],[0,k/2,-k/2,0],[0,-k/2,-k/2,0],[0,0,0,.02],[0,0,0,-.02]]) { const r = Math.max(.82, Math.min(1, p.r+dr)), s = rim(G, p.x+dx, p.y+dy, p.b+db, r); if (s > p.s + 1e-4) { p.s = s; p.x += dx; p.y += dy; p.b += db; p.r = r; up = true; } } if (!up) break; } return p; }
  function find(G, h, rad, c, rides) { if (c < .3) return slab(G, h, rad); if (c > .87) return disc(G, h, rad, c); const mx = (h.l.x+h.r.x)/2, my = (h.l.y+h.r.y)/2, out = []; let ux = h.r.x-h.l.x, uy = h.r.y-h.l.y; const L = Math.hypot(ux, uy);
    const ends = c > .93 ? [0] : [-1, 1]; if (L > 4) { ux /= L; uy /= L; } else { ux = 1; uy = 0; } if (ux < 0) { ux = -ux; uy = -uy; } if (Math.abs(uy) > .8) uy = Math.sign(uy)*.8; const phi = L > 15 ? Math.atan2(uy, ux) : 0;      // plates tilt in the picture with the bar
    for (const e of ends) { const all = []; const reach = rad*4.6*Math.sqrt(Math.max(0, 1-c*c)) + rad*.7, r0 = Math.max(.16, c);
      for (let b = rad*.62; b <= rad*1.7; b *= 1.06) for (const r of e ? [r0*.84, r0, r0*1.2, r0*1.45].filter(r => r < 1.02) : [r0*.86, r0, Math.min(1, r0*1.14)]) for (let t = e ? Math.max(rad*.35, L*.55, rad*(rides ? 1.2 : 1.7)*Math.sqrt(Math.max(0, 1-c*c))) : -rad*.8;/* plates are always outside the hands, and at least 60 cm out along the bar */  t <= reach; t += 2.5) for (let v = -rad*.7; v <= rad*.7; v += 2.5) {
        const cx = mx + (e || 1)*t*ux, cy = my + (e || 1)*t*uy + v, q = rim(G, cx, cy, b, r, phi) * (1 - .12*Math.abs(Math.log(b/rad))); if (q > .15) all.push({ s: q, x: cx, y: cy, b, r }); }
      all.sort((p, q) => q.s - p.s); const tops = []; for (const p of all.slice(0, 1500)) if (tops.length < (e ? 5 : 1) && !tops.some(t => Math.hypot(t.x-p.x, t.y-p.y) < rad*.3 && Math.abs(Math.log(t.b/p.b)) < .12)) tops.push(p);
      for (let best of tops) { let z = best; for (let b = z.b*.94; b <= z.b*1.06; b += .7) for (let r = z.r*.92; r <= Math.min(1, z.r*1.08); r += z.r*.04) for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) { const q = rim(G, z.x+dx, z.y+dy, b, r, phi); if (q > best.s) best = { s: q, x: z.x+dx, y: z.y+dy, b, r }; }
        out.push({ ...best, end: e, phi }); } }
    return out; }

  const move = (p, from, to) => from.cam && to.cam ? Camera.map(Camera.inv(to.cam), Camera.map(from.cam, p)) : p;
  const near = (G, p, q, b, e = p.end ? 2 : 6) => { let m = 0; for (let dx = -e; dx <= e; dx += 2) for (let dy = -e; dy <= e; dy += 2) m = Math.max(m, fit(G, p, q.x+dx, q.y+dy, b, p.r, p.phi || 0)); return m; };
  /* Several still frames before lift-off vote for each plate. In a squat (rides) the frames are from the way down, and a plate has to have moved with the shoulders,
     more if it is nearer the camera and so looks bigger. */
  function init(items, rad, c, rides) { const mid = it => ({ x: (it.h.l.x+it.h.r.x)/2, y: (it.h.l.y+it.h.r.y)/2 }), spot = (p, it) => { const q = move(p, p.at, it); if (!rides) return q; const a = move(mid(p.at), p.at, it), b = mid(it), k = p.b/rad; return { x: q.x + (b.x-a.x)*k, y: q.y + (b.y-a.y)*k }; };
    const cand = []; for (const it of items) for (const p of find(it.G, it.h, rad, c, rides)) cand.push({ ...p, at: it });
    const ends = [...new Set(cand.map(p => p.end))], out = []; for (const p of cand) p.s = items.reduce((a, it) => a + near(it.G, p, spot(p, it), p.b, rides ? 6 : undefined), 0) / items.length;
    // Both ends sit equally far from the grip, so in the picture each plate's size is in proportion to its distance from the hands. A pair that breaks this has locked onto the wrong edge.
    const far = p => Math.hypot(p.x-(p.at.h.l.x+p.at.h.r.x)/2, p.y-(p.at.h.l.y+p.at.h.r.y)/2); let pair = null;
    // A plate is 22.5 cm from hub to rim and sits roughly 75 cm out along the bar, so its size must also suit its distance.
    for (const p of cand) p.u = p.end && !p.slab ? p.s - .5*Math.min(1, Math.max(0, Math.abs(Math.log(p.b/far(p)/(.3/Math.sqrt(Math.max(.25, 1-c*c))))) - .3)) : p.s;
    if (ends.length > 1 && cand.every(p => !p.slab)) { let m = -9; for (const p of cand) if (p.end < 0) for (const q of cand) if (q.end > 0) { const v = p.u + q.u - .6*Math.min(1, Math.max(0, Math.abs(Math.log(p.b/far(p)*far(q)/q.b)) - .1)); if (v > m) { m = v; pair = [p, q]; } } }
    for (const e of ends) { let top = pair ? pair[e < 0 ? 0 : 1] : null; if (!top) for (const p of cand.filter(p => p.end === e)) if (!top || p.u > top.u) top = p;
      // bumper plates have a lip inside the edge: step out to the largest ring that still fits in every frame
      if (top && (!top.end || rides && !top.slab)) { let out = null; for (let k = 1.04; k < (rides ? 1.5 : 1.24); k += .015) { const v = items.reduce((a, it) => a + near(it.G, top, spot(top, it), top.b*k, rides ? 6 : undefined), 0)/items.length; if (v > top.s*.9 && (!out || v > out.v || k > out.k + .06)) out = { k, v }; } if (out) { const it = top.at, z = climb(it.G, { ...top, b: top.b*out.k, s: 0 }, 2); if (z.b > top.b*1.02) top = { ...top, x: z.x, y: z.y, b: z.b, r: z.r }; } }
      if (top && rides) { const it = items.at(-1), q = spot(top, it); let m = { s: -1 }; for (let dx = -8; dx <= 8; dx++) for (let dy = -8; dy <= 8; dy++) { const s = fit(it.G, top, q.x+dx, q.y+dy, top.b, top.r, top.phi || 0) - .002*Math.hypot(dx, dy); if (s > m.s) m = { s, x: q.x+dx, y: q.y+dy }; } top = { ...top, x: m.x, y: m.y, at: it }; }      // the bar is moving: start from where the plate is now
      if (top && top.s > (top.slab ? .22 : top.end ? .34 : .29)) out.push(top); }
    return out; }
  /* One step. st: {x,y,b,r,vx,vy,b0,r0,tpl,lost}. dh: how the hands moved since the last frame. phi: tilt of the bar in the image. */
  function step(G, st, dh, phi) { const L = st.lost, reach = Math.min(st.b0*.8, 8 + 2.2*L + .35*Math.hypot(st.vx, st.vy)), d = reach > 18 ? 3 : 2, starts = [[st.x+st.vx, st.y+st.vy]];
    if (dh && Math.hypot(dh.x-st.vx, dh.y-st.vy) > 4 && Math.hypot(dh.x, dh.y) < st.b0*1.2) starts.push([st.x+dh.x, st.y+dh.y]);
    const list = [], fs = L ? [.94, 1, 1.06] : [.97, 1, 1.03], rs = L ? [.88, 1, 1.12] : [1]; for (const [sx, sy] of starts) for (let dx = -reach; dx <= reach; dx += d) for (let dy = -reach; dy <= reach; dy += d) for (const f of fs) for (const rf of rs) {
      const b = Math.max(st.b0*.75, Math.min(st.b0*1.45, st.b*f)), rr = clampR(st, st.r*rf), x = sx+dx, y = sy+dy, far = Math.hypot(dx, dy)/(reach+4); list.push({ x, y, b, r: rr, q: fit(G, st, x, y, b, rr, phi) - .08*far*far - .4*Math.abs(Math.log(b/st.b)) }); }
    list.sort((a, b) => b.q - a.q); let best = null; for (const p of list.slice(0, 14)) { p.n = ncc(st.tpl, patch(G, p.x, p.y, p.b, p.r)); p.t = p.q + .5*p.n; if (!best || p.t > best.t) best = p; }
    const z = { ...best }; best.rq = -1; for (const rf of [.95, 1, 1.05]) for (const f of [.98, 1, 1.02]) for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) { const rr = clampR(st, z.r*rf), q = fit(G, st, z.x+dx, z.y+dy, z.b*f, rr, phi); if (q > best.rq) { best.rq = q; best.x = z.x+dx; best.y = z.y+dy; best.r = rr; best.b = z.b*f; } }
    const conf = best.rq + .5*best.n, ok = best.rq > .3 && conf > .5 || best.rq > .22 && best.n > .75;
    if (!ok) return { ...st, x: st.x + (dh ? dh.x : st.vx*.8), y: st.y + (dh ? dh.y : st.vy*.8), vx: dh ? dh.x : st.vx*.8, vy: dh ? dh.y : st.vy*.8, lost: L+1, conf };
    const nx = best.x - st.x, ny = best.y - st.y, now = patch(G, best.x, best.y, best.b, best.r), k = best.rq > .45 ? .1 : .03, tpl = st.tpl.map((v, i) => v*(1-k) + now[i]*k);
    return { ...st, x: best.x, y: best.y, b: st.b*.6 + best.b*.4, r: st.r*.6 + best.r*.4, vx: L ? 0 : nx, vy: L ? 0 : ny, tpl, lost: 0, conf }; }
  const clampR = (st, r) => Math.max(st.r0*.7, Math.min(1, st.r0*1.3, r));
  const begin = (G, p) => ({ ...p, vx: 0, vy: 0, b0: p.b, r0: p.r, tpl: patch(G, p.x, p.y, p.b, p.r), lost: 0, conf: 1 });
  /* The rim of the plate's face in this frame: the largest full ring that fits about as well as the best one (the tread behind it only shows on one side). o = half-height, q = how clear it is. */
  function outer(G, st, phi) { const sc = []; for (let k = .88; k <= 1.26; k += .015) { let m = 0; for (let dx = -1.5; dx <= 1.5; dx += 1.5) for (let dy = -1.5; dy <= 1.5; dy += 1.5) m = Math.max(m, fit(G, st, st.x+dx, st.y+dy, st.b*k, st.r, phi)); sc.push(m); }
    const top = Math.max(...sc); let i = sc.length-1; while (i > 0 && !(sc[i] >= top*.88 && sc[i] >= (sc[i+1] ?? 0) && sc[i] >= sc[i-1])) i--; if (i <= 0) return { o: st.b, q: 0 };
    const l = sc[i-1], c = sc[i], n = sc[i+1] ?? 0, f = l+n-2*c < 0 ? .5*(l-n)/(l+n-2*c) : 0; return { o: st.b*(.88 + .015*(i+Math.max(-.5, Math.min(.5, f)))), q: c }; }
  /* Is a heel really up? The body tracker's heel point creeps up as the ankle bends, even in a flat shoe, so look at the shoe itself.
     sole() keeps a small grey cut-out around each heel; rise() finds how far the picture of the heel has moved up since another frame. Units: px.  */
  function sole(g, W, H, x, y, rad) { const u = Math.min(45, rad), w = Math.round(u*.85), up = Math.round(u), dn = Math.round(u*.6), X = Math.round(x), Y = Math.round(y), o = { x: X-w, y: Y-up, w: 2*w+1, h: up+dn+1, u, seen: new Map() }; o.g = new Uint8Array(o.w*o.h);
    for (let j = 0, k = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) o.g[k++] = g[Math.max(0, Math.min(H-1, o.y+j))*W + Math.max(0, Math.min(W-1, o.x+i))]; return o; }
  function bit(o, x, y, hx, hy) { const a = x-hx-o.x, b = y-hy-o.y, w = 2*hx+1, h = 2*hy+1; if (a < 0 || b < 0 || a+w > o.w || b+h > o.h) return null; const q = new Float32Array(((w+1)>>1)*((h+1)>>1)); let k = 0, m = 0; for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) m += q[k++] = o.g[(b+j)*o.w+a+i];
    m /= k; let s = 0; for (let i = 0; i < k; i++) { q[i] -= m; s += q[i]*q[i]; } s = Math.sqrt(s) + 1e-6; for (let i = 0; i < k; i++) q[i] /= s; return q; }
  /* was, now: cut-outs; q: the heel in the first, z: where that spot is in the second once the phone's own movement is removed. n = how alike they look (1 = identical). */
  function rise(was, now, q, z, key) { const id = key + ':' + Math.round(q.x) + ',' + Math.round(q.y), old = now.seen.get(id); if (old) return old; const u = was.u, hx = Math.round(u*.42), hy = Math.round(u*.3), X = Math.round(z.x), Y = Math.round(z.y), T = bit(was, Math.round(q.x), Math.round(q.y), hx, hy); let m = { n: 0, up: 0 };
    if (T) for (let dy = -Math.round(u*.5); dy <= u*.15; dy++) for (let dx = -Math.round(u*.25); dx <= u*.25; dx++) { const P = bit(now, X+dx, Y+dy, hx, hy); if (!P) continue; let n = 0; for (let i = 0; i < T.length; i++) n += T[i]*P[i]; if (n > m.n) m = { n, up: -dy }; }
    now.seen.set(id, m); return m; }
  /* Height of a plate that may be one of several pushed together: try stacks of every length that fill the outline being followed. */
  function stack(G, st, phi) { const half = st.b*st.r; let m = { s: 0 }; for (let k = .74; k <= 1.06; k += .02) for (let l = 0; l <= .56; l += .07) for (const g of [.94, 1, 1.06]) { const b = st.b*k, len = half*l, r = (half*g - len)/b; if (r < .3 || r > 1) continue; for (let dx = -2; dx <= 2; dx += 2) for (let dy = -3; dy <= 3; dy += 1.5) { const s = rim(G, st.x+dx, st.y+dy, b, r, phi, len); if (s > m.s) m = { s, b, r, len }; } } return { o: m.b ?? st.b, q: m.s }; }
  /* Frame by frame, so tips can appear while the rest of the lift is still being read. Feed frames in order from 0.
     hand: {l:{x,y}, r:{x,y}, f:[heel, heel]}, body: [x0,y0,x1,y1], in image-height units. g = null means nothing moved since the last frame.
     Returns {cam, tr}: how the phone had moved, and each plate (from the last still frame on). feet: a cut-out around each heel. */
  // (A stack takes longer to fit and its size hardly changes, so in a squat it is measured every third frame.)
  function follower({ W, H, plan }) { const seeCam = Camera.follower(W, H), i0 = plan.still.at(-1), items = [], norm = m => ({ a: m.a, b: m.b, x: m.x/H, y: m.y/H }); let st = [], prev = null, i = -1, out = null;
    const edge = (G, s, phi) => { if (s.lost) return { o: s.b/H, q: 0 }; const e = !plan.rides || s.slab ? outer(G, s, phi) : i % 3 ? { o: s.b, q: 0 } : stack(G, s, phi); return { o: e.o/H, q: e.q }; }, give = (s, phi, e) => ({ x: s.x/H, y: s.y/H, b: s.b/H, r: s.r, phi, lost: s.lost, ...e });
    return (g, hand, body) => { i++; const h = { l: { x: hand.l.x*H, y: hand.l.y*H }, r: { x: hand.r.x*H, y: hand.r.y*H } }, a = { x: (h.l.x+h.r.x)/2, y: (h.l.y+h.r.y)/2 }, z = prev || a; prev = a;
      if (!g && out && !(i <= i0 && plan.still.includes(i))) return out; if (!g) throw new Error('need frame ' + i); const feet = hand.f ? hand.f.map(q => sole(g, W, H, q.x*H, q.y*H, plan.rad*H)) : null;
      const p = H*.05, bb = [body[0]*H-p, body[1]*H-p, body[2]*H+p, body[3]*H+p], q0 = plan.rad*H*2.6, near0 = [a.x-q0, a.y-q0, a.x+q0, a.y+q0];
      if (i <= i0) { const cam = seeCam(g, [bb, near0]); if (plan.still.includes(i)) items.push({ G: grad(g, W, H), h, cam }); let tr = null;
        if (i === i0) { const last = items.at(-1); st = init(items, plan.rad*H, plan.c, plan.rides).map(p => begin(last.G, { ...p, ...move(p, p.at, last) })); tr = st.map(s => give(s, s.phi || 0, edge(last.G, s, s.phi || 0))); items.length = 0; }
        return out = { cam: norm(cam), tr, feet }; }
      const bx = st.map(s => { const q = s.b*2.1 + Math.min(60, 3*s.lost) + 20; return [s.x-q, s.y-q, s.x+q, s.y+q]; }); let phi = 0;
      if (plan.c < .95) { const [p, q] = st.length > 1 ? [st[0], st[1]] : [h.l, h.r]; let dx = q.x-p.x, dy = q.y-p.y; if (dx < 0) { dx = -dx; dy = -dy; } if (dx > 15) phi = Math.max(-.8, Math.min(.8, Math.atan2(dy, dx))); }
      const cam = seeCam(g, [bb, ...(st.length ? st.map(s => [s.x-s.b*1.15, s.y-s.b*1.15, s.x+s.b*1.15, s.y+s.b*1.15]) : [near0])]), G = grad(g, W, H, bx), dh = { x: a.x-z.x, y: a.y-z.y };
      st = st.map(s => step(G, s, dh, phi)); return out = { cam: norm(cam), tr: st.map(s => give(s, phi, edge(G, s, phi))), feet }; }; }
  async function follow({ W, H, n, plan, gray, onp }) { const f = follower({ W, H, plan }), i0 = plan.still.at(-1), cam = [], feet = []; let tracks = null; for (let i = 0; i < n; i++) { const o = f(await gray(i), plan.hands[i], plan.body[i]); cam.push(o.cam); feet.push(o.feet); if (o.tr) { tracks ??= o.tr.map(() => []); o.tr.forEach((q, k) => tracks[k].push(q)); } onp?.(i/n); } return { cam, i0, tracks: tracks || [], rides: plan.rides, feet: feet[0] ? feet : undefined }; }
  const toGray = (d, n) => { const g = new Uint8Array(n); for (let q = 0, z = 0; q < n; q++, z += 4) g[q] = (d[z]*77 + d[z+1]*150 + d[z+2]*29) >> 8; return g; };
  /* The same follower in a background thread (or in the page if threads aren't available). push(blob|null, hand, body) -> promise of {cam, tr}. */
  const SRC = `let f,c,W,H;onmessage=async e=>{const m=e.data;try{if(m.init){({W,H}=m.init);f=Plates.follower(m.init);c=new OffscreenCanvas(W,H).getContext('2d',{willReadFrequently:true});postMessage({up:1});return}
    let g=null;if(m.blob){const im=await createImageBitmap(m.blob);c.drawImage(im,0,0,W,H);im.close();g=Plates.toGray(c.getImageData(0,0,W,H).data,W*H)}postMessage({id:m.id,out:f(g,m.hand,m.body)})}catch(x){postMessage({id:m.id,err:String(x&&x.message||x)})}};`;
  let source; const load = () => source ??= Promise.all(['camera.js', 'plates.js'].map(u => fetch(u + (window.BUILD ? '?v=' + BUILD : '')).then(r => { if (!r.ok) throw 0; return r.text(); }))).then(t => t.join('\n')).catch(() => null);
  async function background(opts) { const txt = await load(); if (txt && window.Worker && window.OffscreenCanvas) { const w = new Worker(URL.createObjectURL(new Blob([txt, '\n', SRC], { type: 'text/javascript' }))), wait = new Map(); let id = 0;
      const ok = await new Promise(r => { const t = setTimeout(() => r(false), 4000); w.onmessage = e => { clearTimeout(t); r(!!e.data.up); }; w.onerror = () => { clearTimeout(t); r(false); }; w.postMessage({ init: opts }); });
      if (ok) { let order = Promise.resolve(); w.onmessage = e => { const q = wait.get(e.data.id); wait.delete(e.data.id); if (q) e.data.err ? q[1](new Error(e.data.err)) : q[0](e.data.out); };
        return { thread: true, push: (blob, hand, body) => order = order.then(() => new Promise((r, j) => { wait.set(++id, [r, j]); w.postMessage({ id, blob, hand, body }); })), close: () => w.terminate() }; } w.terminate(); }
    const f = follower(opts), cv = document.createElement('canvas'); cv.width = opts.W; cv.height = opts.H; const c = cv.getContext('2d', { willReadFrequently: true });
    let order = Promise.resolve(); return { thread: false, close() {}, push: (blob, hand, body) => order = order.then(async () => { let g = null; if (blob) { const im = await createImageBitmap(blob); c.drawImage(im, 0, 0, opts.W, opts.H); im.close(); g = toGray(c.getImageData(0, 0, opts.W, opts.H).data, opts.W*opts.H); } return f(g, hand, body); }) }; }
  return { follower, background, toGray, load, follow, grad, rim, patch, ncc, find, init, begin, step, sole, rise };
})();
if (typeof module !== 'undefined') module.exports = Plates;
