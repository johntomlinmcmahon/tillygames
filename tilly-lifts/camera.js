/* Handheld phones move. Match patches of background (never the lifter or plates) to a reference frame and
   solve for shift, turn and zoom, so every measurement is made as if the phone had been on a tripod. */
const Camera = (() => {
  const ID = { a: 1, b: 0, x: 0, y: 0 };                                   // p' = (a -b; b a) p + (x, y)
  const map = (m, p) => ({ x: m.a*p.x - m.b*p.y + m.x, y: m.b*p.x + m.a*p.y + m.y });
  const inv = m => { const d = m.a*m.a + m.b*m.b, a = m.a/d, b = -m.b/d; return { a, b, x: -(a*m.x - b*m.y), y: -(b*m.x + a*m.y) }; };
  const mul = (m, n) => ({ a: m.a*n.a - m.b*n.b, b: m.b*n.a + m.a*n.b, ...map(m, n) });          // m after n
  const half = (g, W, H) => { const w = W >> 1, h = H >> 1, o = new Uint8Array(w*h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2*y*W + 2*x; o[y*w+x] = (g[i]+g[i+1]+g[i+W]+g[i+W+1]) >> 2; } return { g: o, w, h }; };
  const R = 5, inBox = (x, y, bs) => bs.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
  function points(I, boxes) { const out = []; for (let gy = 0; gy < 20; gy++) for (let gx = 0; gx < 12; gx++) { let best = null; const x0 = 12 + gx*(I.w-24)/12, y0 = 12 + gy*(I.h-24)/20;
      for (let y = y0|0; y < y0+(I.h-24)/20; y += 3) for (let x = x0|0; x < x0+(I.w-24)/12; x += 3) { if (inBox(x, y, boxes)) continue; let xx = 0, yy = 0, xy = 0;
        for (let v = -R; v <= R; v += 2) for (let u = -R; u <= R; u += 2) { const i = (y+v)*I.w+x+u, dx = I.g[i+1]-I.g[i-1], dy = I.g[i+I.w]-I.g[i-I.w]; xx += dx*dx; yy += dy*dy; xy += dx*dy; }
        const e = (xx+yy)/2 - Math.sqrt(((xx-yy)/2)**2 + xy*xy); if (e > 900 && (!best || e > best.e)) best = { x, y, e }; } if (best) out.push(best); }
    return out.sort((a, b) => b.e - a.e).slice(0, 90); }
  function match(K, I, p, q) { let best = 1e9, bx = 0, by = 0; const S = 5, cost = (dx, dy) => { const X = Math.round(q.x)+dx, Y = Math.round(q.y)+dy; if (X < R+1 || Y < R+1 || X > I.w-R-2 || Y > I.h-R-2) return 1e9; let s = 0, ma = 0, mb = 0, n = 0; for (let v = -R; v <= R; v += 2) for (let u = -R; u <= R; u += 2) { ma += K.g[(p.y+v)*K.w+p.x+u]; mb += I.g[(Y+v)*I.w+X+u]; n++; } const d = (ma-mb)/n; for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) s += Math.abs(K.g[(p.y+v)*K.w+p.x+u] - I.g[(Y+v)*I.w+X+u] - d); return s; };
    for (let dy = -S; dy <= S; dy++) for (let dx = -S; dx <= S; dx++) { const c = cost(dx, dy); if (c < best) { best = c; bx = dx; by = dy; } }
    if (best > 121*14 || Math.abs(bx) === S || Math.abs(by) === S) return null; const f = (l, c, r) => Math.abs(l+r-2*c) < 1 ? 0 : Math.max(-.5, Math.min(.5, (l-r)/(2*(l+r-2*c))));
    return { x: Math.round(q.x)+bx+f(cost(bx-1, by), best, cost(bx+1, by)), y: Math.round(q.y)+by+f(cost(bx, by-1), best, cost(bx, by+1)) }; }
  function solve(P) { let w = P.map(() => 1), m = null; for (let it = 0; it < 12; it++) { let W = 0, ax = 0, ay = 0, bx = 0, by = 0; P.forEach(([p, q], i) => { W += w[i]; ax += w[i]*p.x; ay += w[i]*p.y; bx += w[i]*q.x; by += w[i]*q.y; }); ax /= W; ay /= W; bx /= W; by /= W;
      let c = 0, s = 0, d = 1e-6; P.forEach(([p, q], i) => { const x = p.x-ax, y = p.y-ay, u = q.x-bx, v = q.y-by; c += w[i]*(x*u+y*v); s += w[i]*(x*v-y*u); d += w[i]*(x*x+y*y); }); m = { a: c/d, b: s/d }; m.x = bx - m.a*ax + m.b*ay; m.y = by - m.b*ax - m.a*ay;
      w = P.map(([p, q]) => { const z = map(m, p), e = Math.hypot(z.x-q.x, z.y-q.y); return 1/(1 + (e/(it < 4 ? 2 : .7))**2)**2; }); }
    return { m, n: P.filter(([p, q]) => { const z = map(m, p); return Math.hypot(z.x-q.x, z.y-q.y) < 1.2; }).length }; }
  /* Feed frames in order. Returns the transform from this frame to frame 0, in pixels. */
  function follower(W, H) { let key = null, pts = [], toRef = ID, last = ID, lost = 0;
    const setKey = (I, boxes, m) => { key = I; pts = points(I, boxes); toRef = m; last = ID; };
    return (g, boxes) => { const I = half(g, W, H), hb = boxes.map(b => b.map(v => v/2)); if (!key) { setKey(I, hb, ID); return ID; }
      const pr = []; for (const p of pts) { const q = match(key, I, p, map(last, p)); if (q && !inBox(q.x, q.y, hb)) pr.push([p, q]); }
      if (pr.length < 8) { lost++; const m = mul(toRef, inv(last)); setKey(I, hb, m); return full(m); }
      const s = solve(pr); if (s.n < 7 || s.n < pr.length*.3 || Math.abs(Math.hypot(s.m.a, s.m.b)-1) > .25) { const m = mul(toRef, inv(last)); setKey(I, hb, m); return full(m); }
      last = s.m; const m = mul(toRef, inv(last)); if (s.n < pts.length*.45 || Math.hypot(last.x, last.y) > I.w*.15) setKey(I, hb, m); return full(m); }; }
  const full = m => ({ a: m.a, b: m.b, x: m.x*2, y: m.y*2 });
  return { ID, map, inv, mul, follower };
})();
if (typeof module !== 'undefined') module.exports = Camera;
