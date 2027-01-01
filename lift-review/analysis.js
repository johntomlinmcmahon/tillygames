/* Lift analysis. Pure functions: pose landmarks in, phases + findings out. No DOM.
   Landmarks use the 33-point BlazePose order, normalised 0..1. All thresholds are coaching heuristics: tune them in T. */
const Lift = (() => {
  const T = {
    hipsShoot: [5, 10], shouldersBehind: [2, 6], armBend: [155, 142], barGap: [22, 30], loop: [8, 14],
    kneeExt: [160, 150], hipExt: [165, 154], jumpFwd: [4, 10], jumpBack: [10, 20], lockout: [163, 150],
    overFoot: [10, 16], frontTorso: [64, 54], elbowDrop: [12, 20], dip: [8.5, 13.5], dipDrift: [4, 7.5],
    jerkTorso: [80, 72], tilt: [3, 6], kneeCave: [0.85, 0.7], stance: [25, 32], shin: [5, 15], shinBack: [14, 26], backKnee: [114, 170], split: [0.36, 0.66], hipStart: [0.06, 0.66], armLean: [10, 20], armBehind: 5
  };
  // Where each tip comes from. A tip with no entry says so on its card.
  const CA = 'Greg Everett, Catalyst Athletics', cat = (n, t) => [CA, 'https://www.catalystathletics.com/article/' + n + '/' + t + '/'], SRC = {
    ahead: [CA, 'https://catalystathletics.com/video/1757/Shoulder-Position-in-Snatch-Clean-Start/'], behindbar: [CA, 'https://catalystathletics.com/video/1628/Starting-Position-Over-not-Behind/'],
    start: cat(1902, 'Jumping-Forward-in-the-Snatch-or-Clean-Error-Correction'), feetF: cat(1902, 'Jumping-Forward-in-the-Snatch-or-Clean-Error-Correction'), feetB: cat(2041, 'Jumping-Backward-in-the-Snatch-Clean-When-How-to-Fix-It'),
    hips: cat(2215, 'Fix-the-Hips-Shooting-Up-in-the-Snatch-Clean'), over: cat(1746, 'Snatch-and-Clean-Extension-Be-Patient'), extend: cat(1746, 'Snatch-and-Clean-Extension-Be-Patient'), arms: cat(1904, 'Arm-Bend-in-the-Snatch-Clean-Its-Still-Not-the-Solution-to-'),
    close: cat(2076, 'Keeping-the-Bar-Close-The-3-Biggest-Mistakes-Youre-Making'), loop: cat(2082, 'A-Vertical-Bar-Path-in-the-Turnover-is-Too-Far-Forward'), rack: cat(2091, 'The-Clean-Dont-Just-Fall-Down-Turn-It-Over'), elbows: cat(2091, 'The-Clean-Dont-Just-Fall-Down-Turn-It-Over'),
    depth: cat(135, 'Proper-Foot-Position-in-the-Squat'), width: ['Jim Schmitz, U.S. Olympic team coach', 'https://ironmind.com/articles/jim-schmitz-on-the-lifts/Jumping-the-Feet-Too-Wide/'], knees: ['Greg Everett, Performance Menu', 'https://performancemenu.com/article/980/Greg-Everett'],
    dip: ['Dresdin Archibald, Breaking Muscle', 'https://breakingmuscle.com/the-fundamental-aspects-of-the-dip-perfecting-your-jerk/'], dipline: [CA, 'https://www.catalystathletics.com/video/1547/Fix-Your-Forward-Dip-In-The-Jerk'], jtorso: cat(1977, 'Improving-Your-Footwork-in-the-Split-Jerk'),
    frontshin: cat(2050, 'The-Effects-of-Knee-Position-in-the-Split-Jerk'), backknee: cat(2050, 'The-Effects-of-Knee-Position-in-the-Split-Jerk'), splitlen: cat(2050, 'The-Effects-of-Knee-Position-in-the-Split-Jerk'),
    lock: ['IWF press-out rule, SportsEdTV', 'https://sportsedtv.com/blog/press-out-what-the-rules-say-what-the-jury-says/'] };
  /* Which fault tends to cause which, from the sources above. Only used between faults that were both found in this lift. */
  const LEADS = { start: ['hips', 'feetF'], ahead: ['feetF'], hips: ['over', 'arms', 'close', 'extend', 'feetF'], over: ['arms', 'close', 'extend', 'feetF', 'feetB'], arms: ['loop', 'elbows'], close: ['loop', 'elbows', 'feetF'], loop: ['elbows', 'feetF'],
    width: ['extend', 'knees', 'depth'], elbows: ['rack'], dipdeep: ['dipline'], dipshallow: ['splitlen', 'frontshin', 'jtorso', 'lock'], dipline: ['splitlen', 'frontshin', 'jtorso', 'lock'], splitlen: ['frontshin'], backknee: ['jtorso'] };
  const keyOf = f => f.key2 || (f.id.startsWith('lock') ? 'lock' : f.id);
  function link(out) { const bad = out.filter(f => f.verdict !== 'good'), sev = f => f.weight * (f.verdict === 'fix' ? 2 : 1); for (const f of bad) { f.causes = []; f.leads = []; }
    for (const a of bad) for (const b of bad) if (a !== b && (LEADS[keyOf(a)] || []).includes(keyOf(b)) && (a.phase[0] === 'j' || a.phase === 'dip') === (b.phase[0] === 'j' || b.phase === 'dip')) { a.leads.push(b.id); b.causes.push(a.id); }
    const find = id => bad.find(f => f.id === id), reach = (f, seen = new Set()) => { for (const id of f.leads) if (!seen.has(id) && id !== f.id) { seen.add(id); reach(find(id), seen); } return seen; };
    for (const f of bad) f.all = [...reach(f)]; const roots = bad.filter(f => !f.causes.length), score = f => sev(f) + .6*f.all.reduce((t, id) => t + sev(find(id)), 0); let top = null; for (const f of roots) if (!top || score(f) > score(top)) top = f;
    for (const f of bad) { const c = f.causes.map(find).sort((x, y) => score(y) - score(x))[0]; if (c) f.from = c.title; if (f.all.length) f.behind = f.leads.map(id => find(id).title); delete f.causes; delete f.leads; }
    return top; }
  const R = Math.round, deg = r => r * 180 / Math.PI;
  const ang = (a, b, c) => { const u = [a.x - b.x, a.y - b.y], v = [c.x - b.x, c.y - b.y];
    return deg(Math.acos(Math.max(-1, Math.min(1, (u[0]*v[0] + u[1]*v[1]) / (Math.hypot(...u) * Math.hypot(...v) + 1e-9))))); };
  const ang3 = (a, b, c) => { const u = [a.x-b.x, a.y-b.y, a.z-b.z], v = [c.x-b.x, c.y-b.y, c.z-b.z]; return deg(Math.acos(Math.max(-1, Math.min(1, (u[0]*v[0]+u[1]*v[1]+u[2]*v[2]) / (Math.hypot(...u)*Math.hypot(...v) + 1e-9))))); };
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]; };
  const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);

  function smooth(vals, ts, sig) {
    const med = vals.map((v, i) => pct([vals[Math.max(0, i-1)], v, vals[Math.min(vals.length-1, i+1)]], .5));
    return med.map((_, i) => { let s = 0, w = 0;
      for (let j = i; j >= 0 && ts[i] - ts[j] < 3*sig; j--) { const k = Math.exp(-(((ts[i]-ts[j])/sig)**2)/2); s += med[j]*k; w += k; }
      for (let j = i+1; j < med.length && ts[j] - ts[i] < 3*sig; j++) { const k = Math.exp(-(((ts[i]-ts[j])/sig)**2)/2); s += med[j]*k; w += k; }
      return s / w; });
  }

  /* frames: [{t, lm:[{x,y,v}], w:[{x,y,z}]}]. lm = image points 0..1, w = the model's 3D points in metres (hip-centred, y down, z away from camera).
     Any camera angle: find which way the lifter faces, then rebuild a side view.
     - Left/right pairs are averaged, which cancels sideways offset (hands are wide, hips are narrow).
     - What is left in the image is forward distance x cos(angle), so divide it back out.
     - The 3D points fill in depth. The two are weighted by how much each can see from this angle. */
  const SI = 1.5, SW = 6;                                    // cm of noise: image tracking, 3D depth
  const USED = new Set([0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]);
  function track(frames, n, ts, src, axes, sig) {
    const P = Array.from({ length: n }, () => []);
    for (let k = 0; k < 33; k++) { let good = []; frames.forEach((f, i) => { if (f.lm && (f.lm[k].v ?? 1) > .25) good.push(i); });
      if (good.length < n * .3) { good = []; frames.forEach((f, i) => { if (f.lm) good.push(i); }); }
      for (const ax of axes) { let g = 0; const raw = [];
        for (let i = 0; i < n; i++) { while (g < good.length - 1 && good[g+1] <= i) g++;
          const a = good[g], b = good[Math.min(g+1, good.length-1)], m = (i <= a || a === b) ? 0 : (i - a) / (b - a);
          raw.push(frames[a][src][k][ax] * (1-m) + frames[b][src][k][ax] * m); }
        const q = USED.has(k) ? smooth(raw, ts, sig) : raw; for (let i = 0; i < n; i++) (P[i][k] ??= {})[ax] = q[i]; } }
    return P;
  }
  const shift = (m, p) => ({ x: m.a*p.x - m.b*p.y + m.x, y: m.b*p.x + m.a*p.y + m.y });
  const unshift = m => { const d = m.a*m.a + m.b*m.b, a = m.a/d, b = -m.b/d; return { a, b, x: -(a*m.x - b*m.y), y: -(b*m.x + a*m.y) }; }, join = (m, n) => ({ a: m.a*n.a - m.b*n.b, b: m.b*n.a + m.a*n.b, ...shift(m, n) });
  function prepare(frames, aspect, found) {
    const n = frames.length, ts = frames.map(f => f.t);
    if (n < 12 || frames.filter(f => f.lm).length < n * .5) throw new Error('nolifter');
    const P0 = track(frames, n, ts, 'lm', ['x', 'y'], .035); P0.forEach(p => p.forEach(q => { q.x *= aspect; }));
    // raw = where things are in each picture (for drawing). P = as if the phone had been on a tripod (for measuring).
    const raw = P0, base = found?.cam?.[found.i0], back = base && unshift(base), cam = base ? found.cam.map(m => join(back, m)) : null,      // level everything to the frame where the bar leaves the floor
      P = cam ? raw.map((p, i) => p.map(q => shift(cam[i], q))) : raw;
    const Q = track(frames, n, ts, 'w', ['x', 'y', 'z'], .06);
    const vis = k => mean(frames.filter(f => f.lm).map(f => f.lm[k].v ?? 1));
    const L = mean([11,13,15,23,25,27].map(vis)), Rr = mean([12,14,16,24,26,28].map(vis));
    const o = L >= Rr ? 0 : 1, d = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, (a.z ?? 0)-(b.z ?? 0));
    const I = { sh: 11+o, el: 13+o, wr: 15+o, hip: 23+o, kn: 25+o, an: 27+o, he: 29+o, to: 31+o };
    // facing direction: perpendicular to the hip and shoulder lines, averaged over the clip
    let fx = 0, fz = 0; for (const q of Q) { const lx = q[11].x-q[12].x + 1.5*(q[23].x-q[24].x), lz = q[11].z-q[12].z + 1.5*(q[23].z-q[24].z), m = Math.hypot(lx, lz) + 1e-6; fx += lz/m; fz -= lx/m; }
    const fm = Math.hypot(fx, fz) + 1e-6, c = fx/fm, sn = fz/fm;            // c: across the image, sn: + away from camera, - toward it
    const off = Math.round(deg(Math.asin(Math.min(1, Math.abs(sn)))));       // 0 = exact side view, 90 = exact front or back
    const view = off < 20 ? 'side' : off > 70 ? (sn < 0 ? 'front' : 'back') : (sn < 0 ? 'front corner' : 'back corner');
    const segOf = (p) => d(p[I.an], p[I.kn]) + d(p[I.kn], p[I.hip]) + d(p[I.hip], p[I.sh]);
    // body length: only from frames where the near plate isn't covering the shoulder or ankle (guessed joints stretch it)
    const cover = found?.tracks.length ? [...found.tracks].sort((a, b) => b[0].b - a[0].b)[0] : null, open = P.filter((_, i) => { const t = cover?.[i-found.i0]; if (!cover) return true; if (!t || t.lost > 3) return i >= found.i0; return [I.sh, I.hip, I.an].every(k => Math.hypot(raw[i][k].x-t.x, raw[i][k].y-t.y) > t.b); });
    const usable = open.length > 7 ? open : P, seg = pct(usable.map(segOf), .85), mid = (i, ax) => (P[i][15][ax] + P[i][16][ax]) / 2;
    const plates = found?.tracks.length ? { ...found, tracks: found.tracks.map(tr => tr.map((q, j) => { const m = cam?.[found.i0+j]; return m ? { ...q, ...shift(m, q), b: q.b*Math.hypot(m.a, m.b), o: q.o*Math.hypot(m.a, m.b) } : q; })) } : null;
    const tall = usable.filter(p => segOf(p) > seg*.96), stand = [I.an, I.kn, I.hip, I.sh].map(k => pct(tall.map(p => p[k].y), .5));
    const ruler = plates ? plateScale(plates, seg, i => mid(i, 'y'), stand, c, aspect) : null;
    const cm = ruler ? ruler.cm : 170 * .779 / seg, height = cm * seg / .779, cw = height * .779 / pct(Q.map(segOf), .5);   // shank + thigh + trunk is about 78% of height
    const mix = Math.max(0, Math.min(1, (Math.abs(sn) - .08) / .2)) / 2;     // near side alone when exactly side-on, both sides otherwise
    const pair = (p, k, ax) => { const near = k, far = k % 2 ? k + 1 : k - 1; return p[near][ax]*(1-mix) + p[far][ax]*mix; };
    const ground = pct(P.map(p => pair(p, I.to, 'y')), .8), wi = c*c/SI**2, ww = 1/SW**2, sigma = 1/Math.sqrt(wi + ww);
    const foot0 = pct(P.map(p => pair(p, I.an, 'x')), .5), seeFeet = Math.abs(c) > .35;
    const F = P.map((p, i) => { const q = Q[i], g = {}, ax = pair(p, I.an, 'x'), A = seeFeet ? (ax - foot0)*cm/c : 0;
      for (const k in I) { const ri = (pair(p, I[k], 'x') - ax)*cm;
        const rw = ((pair(q, I[k], 'x') - pair(q, I.an, 'x'))*c + (pair(q, I[k], 'z') - pair(q, I.an, 'z'))*sn)*cw;
        g[k] = { x: A + (ri*c/SI**2 + rw*ww)/(wi + ww), y: (ground - pair(p, I[k], 'y'))*cm }; }
      g.bar = g.wr; g.nose = { x: 0, y: (ground - p[0].y)*cm }; g.t = ts[i];
      g.knee = ang(g.hip, g.kn, g.an); g.hipA = ang(g.sh, g.hip, g.kn);
      // a straight arm looks straight from anywhere; trust the arm that is less end-on to the camera
      const arm = [0, 1].map(e => ({ a: ang(p[11+e], p[13+e], p[15+e]), w: (d(p[11+e], p[13+e]) + d(p[13+e], p[15+e]))**2 * (e === o ? 1 : 2*mix*.8) + 1e-9 }));
      g.elbow = (arm[0].a*arm[0].w + arm[1].a*arm[1].w) / (arm[0].w + arm[1].w);
      const a3 = Math.max(ang3(q[11], q[13], q[15]), ang3(q[12], q[14], q[16])), k3 = sn*sn*.7; g.elbow = g.elbow*(1-k3) + a3*k3;   // from the front, a bend points at the camera: use depth
      g.torso = deg(Math.atan2(g.sh.y - g.hip.y, g.sh.x - g.hip.x)); if (g.torso < -90) g.torso += 360;    // 90 = upright, less = leaning forward
      const split = (q[27].x-q[28].x)*c + (q[27].z-q[28].z)*sn; g.split = Math.abs(split)*cw;
      const side = (a, b) => Math.abs((q[a].x-q[b].x)*sn - (q[a].z-q[b].z)*c); g.stance = side(27, 28)*cw; g.kneeW = side(25, 26) / (side(27, 28) + 1e-6);
      const leg = o => { const pt = k => { const ri = (p[k].x - p[27+o].x)*cm, rw = ((q[k].x-q[27+o].x)*c + (q[k].z-q[27+o].z)*sn)*cw; return { x: (ri*c/SI**2 + rw*ww)/(wi + ww), y: (ground - p[k].y)*cm }; }, h = pt(23+o), k = pt(25+o), a = pt(27+o);
        return { shin: deg(Math.atan2(k.x-a.x, k.y-a.y)), knee: (ang(h, k, a) + ang3(q[23+o], q[25+o], q[27+o]))/2, at: ((q[27+o].x-(q[27].x+q[28].x)/2)*c + (q[27+o].z-(q[27].z+q[28].z)/2)*sn)*cw, hip: -h.x }; }; g.legs = [leg(0), leg(1)];
      g.barImg = { x: pair(raw[i], I.wr, 'x'), y: pair(raw[i], I.wr, 'y') }; return g; });
    if (ruler) { ruler.big = found.tracks[ruler.k]; }
    if (ruler) barFromPlates(F, ts, plates, ruler, c);
    F.forEach((g, i) => { const a = F[Math.max(0, i-1)], b = F[Math.min(n-1, i+1)]; g.vy = (b.bar.y - a.bar.y) / Math.max(1e-3, b.t - a.t) / 100; });
    return { P: raw, F, I, ts, n, ruler, cam, plates: ruler ? found : null, hides: (i, k) => { const t = ruler?.big?.[i-found.i0]; if (!t || t.lost > 3) return false; const p = raw[i][k]; return ((p.x-t.x)/(t.b*Math.max(t.r, .1)))**2 + ((p.y-t.y)/t.b)**2 < 1; }, height, view, off, sigma, seeFeet, seeWidth: Math.abs(sn) > .6, c, cm, ground, aspect, conf: Math.max(L, Rr) };
  }

  /* Plates are the ruler: 45 cm across. plates: {i0, tracks:[[{x,y,b,r,phi,lost}]]}, in the same units as the image points.
     Two plates: the body stands midway between them, so average their cm-per-unit. One plate: it sits nearer or farther than the body;
     the hands and the plate rise by the same real distance, so the ratio of their rises in the image corrects for that. */
  const PLATE = 45;
  // One size curve for the whole lift. Distance to the plate changes smoothly with its height, so 1/size is a straight line in y; clear frames count most.
  function plateSize(tr) { const D = tr.filter(q => !q.lost && q.q > .15); if (D.length < 8) { const m = pct(tr.filter(q => !q.lost).map(q => q.o), .5) || tr[0].b; return () => m; }
    let w = D.map(q => q.q**3), al = 0, be = 0; const my = mean(D.map(q => q.y)), top = Math.max(...D.map(q => q.y)), low = Math.min(...D.map(q => q.y)), flat = 1e-3;
    for (let it = 0; it < 25; it++) { let W = 0, a = 0, c = 0, d = 0; D.forEach((q, i) => { W += w[i]; a += w[i]/q.o; c += w[i]*q.y; }); a /= W; c /= W; let n = 0; D.forEach((q, i) => { n += w[i]*(q.y-c)*(1/q.o-a); d += w[i]*(q.y-c)**2; }); be = n/(d + W*flat); al = a - be*c;
      w = D.map(q => { const e = (q.o*(al+be*q.y) - 1)/.03; return q.q**3/(1+e*e)**1.5; }); }
    return q => 1/(al + be*Math.max(low, Math.min(top, q.y))); }
  function plateScale(pl, seg, handY, stand, c, aspect) { const T = pl.tracks.map((tr, k) => { const size = plateSize(tr); return { tr, k, size, cm: PLATE/2/size(tr[0]), good: tr.filter(q => !q.lost).length / tr.length }; }).filter(t => t.good > .05);
    if (!T.length) return null; let cm;
    // The plate grows and shrinks as it moves nearer or farther, so convert each small move at the size it had right then.
    for (const t of T) { const sz = t.tr.map(q => q.lost ? null : t.size(q)); let y = 0, x = 0, last = 0; t.pos = t.tr.map((q, j) => { if (!j) return { x: 0, y: 0 }; if (sz[j] == null) return null; const u = PLATE/2/((sz[j]+sz[last])/2); y += (t.tr[last].y-q.y)*u; x += (q.x-t.tr[last].x)*u; last = j; return { x, y }; }); }
    // A phone held high or low is nearer to some heights than others. The hands and the plate are always at the same real height, so they link
    // any height on the body to the plate's size at that height. Average the scale over the standing body, ankle to shoulder.
    const body = []; for (let k = 0; k < 3; k++) for (const m of [.25, .75]) body.push(stand[k]*(1-m) + stand[k+1]*m);
    const link = T.map(t => { const D = []; t.pos.forEach((q, j) => { if (q && q.y < 85) D.push([handY(pl.i0+j), t.tr[j].y]); }); const mh = mean(D.map(d => d[0])), mp = mean(D.map(d => d[1])); let a = 0, b = 0; for (const [h, p] of D) { a += (h-mh)*(p-mp); b += (h-mh)**2; } const span = Math.max(...D.map(d => d[0])) - Math.min(...D.map(d => d[0])); return { t, be: span > .06 ? Math.max(.6, Math.min(1.7, a/b)) : 1, mh, mp }; });
    const scaleAt = y => { const u = link.map(l => ({ l, u: PLATE/2/l.t.size({ y: l.mp + l.be*(y-l.mh) }) })); return u.length > 1 ? mean(u.map(q => q.u)) : u[0].u*u[0].l.be; };
    if (T.length > 1) cm = mean(body.map(scaleAt));
    else { // One plate: its size gives its distance (a phone's main lens sees about 0.75 x the long side per unit distance), and the lifter's midline is
      // about 72 cm further along the bar. The rise of the hands against the plate is a noisier second opinion; it takes over if they clash (a zoomed lens).
      const l = link[0], s0 = l.t.size({ y: l.mp + l.be*(stand[2]-l.mh) }), D = .75*Math.max(1, aspect)*PLATE/(2*s0), geo = 1 + 72*Math.abs(c)/D;
      cm = PLATE/2/s0 * (Math.abs(Math.log(geo/l.be)) > .35 ? l.be : geo**.75 * l.be**.25); }
    const h = cm * seg / .779, big = [...T].sort((p, q) => p.cm - q.cm)[0]; return h > 132 && h < 218 ? { cm, T, k: big.k } : null; }      // outside that, these aren't full-size plates
  function barFromPlates(F, ts, pl, ruler, c) { const n = F.length, i0 = pl.i0, h0 = { ...F[i0].bar }, res = [];
    for (const t of ruler.T) { const e = F.map((g, i) => { if (i < i0) return { x: 0, y: 0 }; const q = t.pos[i-i0]; if (!q) return null; return { y: q.y - (g.bar.y-h0.y), x: Math.abs(c) > .5 ? q.x/c - (g.bar.x-h0.x) : 0 }; });
      const idx = e.map((q, i) => q ? i : -1).filter(i => i >= 0); let k = 0; res.push({ w: t.good, e: e.map((q, i) => { if (q) return q; while (k < idx.length-1 && idx[k+1] < i) k++; const a = idx[k], b = idx[Math.min(k+1, idx.length-1)], m = b > a ? Math.min(1, (i-a)/(b-a)) : 0; return { x: e[a].x*(1-m)+e[b].x*m, y: e[a].y*(1-m)+e[b].y*m }; }) }); }
    const W = res.reduce((a, q) => a + q.w, 0), xs = [], ys = []; for (let i = 0; i < n; i++) { xs.push(F[i].wr.x + res.reduce((a, q) => a + q.e[i].x*q.w, 0)/W); ys.push(F[i].wr.y + res.reduce((a, q) => a + q.e[i].y*q.w, 0)/W); }
    const X = smooth(xs, ts, .025), Y = smooth(ys, ts, .025); F.forEach((g, i) => { g.bar = { x: X[i], y: Y[i] }; }); }

  const at = (S, t) => { let i = 0; while (i < S.n - 1 && S.ts[i] < t) i++; return i; };
  const arg = (S, a, b, f) => { a = Math.max(0, a); b = Math.min(S.n - 1, b); let m = a; for (let i = a; i <= b; i++) if (f(S.F[i]) > f(S.F[m])) m = i; return m; };

  // A pull: the hands go from below the hips to chest height or higher in under a second.
  function pullPeak(S) {
    const F = S.F, back = pct(F.map(g => Math.hypot(g.sh.x-g.hip.x, g.sh.y-g.hip.y)), .6);      // trunk length, so bending over doesn't look like a high bar
    for (let i = 1; i < S.n; i++) { const g = F[i], hipY = Math.min(g.hip.y, pct(F.map(x => x.hip.y), .8));
      if (!(F[i-1].bar.y <= hipY && g.bar.y > hipY)) continue;
      const w = at(S, S.ts[i] + .8), hi = arg(S, i, w, x => x.bar.y - x.sh.y); if (F[hi].bar.y < F[hi].sh.y - .35*back || F[hi].sh.y - F[hi].hip.y < .75*back) continue;
      return arg(S, at(S, S.ts[i] - .25), at(S, S.ts[i] + .3), x => x.vy); }
    return -1;
  }
  const isUp = g => g.bar.y > g.nose.y + 12;
  function overhead(S, a, b) { for (let i = Math.max(0,a); i <= Math.min(S.n-1,b); i++) if (isUp(S.F[i])) return i; return -1; }

  function detect(S) {
    const v = pullPeak(S), F = S.F;
    if (v < 0) { const i = overhead(S, 0, S.n-1); if (i > 0 && !isUp(F[0])) return 'jerk'; throw new Error('nolift'); }
    const u = overhead(S, v, at(S, S.ts[v] + .75));
    if (u >= 0) return 'snatch';
    return overhead(S, at(S, S.ts[v] + .75), S.n - 1) >= 0 ? 'cj' : 'clean';
  }

  function pull(S) {
    const F = S.F; let v = pullPeak(S); if (v < 0) v = arg(S, 0, S.n - 1, g => g.vy);
    const w = at(S, S.ts[v] - 2), base = Math.min(...F.slice(w, v+1).map(g => g.bar.y));
    let L = v; while (L > w && F[L].bar.y > base + 2.5) L--;
    let K = L; while (K < v && F[K].bar.y < F[K].kn.y) K++;
    let P = K; while (P < v && F[P].bar.y < F[P].kn.y + .62 * (F[P].hip.y - F[P].kn.y)) P++;
    const E = arg(S, P, at(S, S.ts[v] + .22), g => g.knee + g.hipA);
    const C = arg(S, E, at(S, S.ts[E] + 1.3), g => -g.hip.y);
    const tall = pct(F.map(g => g.hip.y), .92); let U = C; while (U < S.n - 1 && F[U].hip.y < tall * .96) U++;
    const top = arg(S, E, C, g => g.bar.y);
    return { L, K, P, E, C, U, top, v };
  }
  function jerk(S, from) {
    const F = S.F; const v = arg(S, from, S.n - 1, g => (g.bar.y > g.sh.y - 18 ? g.vy : -9));
    const b = Math.max(from, at(S, S.ts[v] - .75)), D = arg(S, b, v, g => -g.hip.y);
    const tall = Math.max(...F.slice(b, D+1).map(g => g.hip.y));
    let S0 = D; while (S0 > b && F[S0].hip.y < tall - 1.5) S0--;
    const E = arg(S, D, at(S, S.ts[v] + .15), g => g.hip.y);
    const C = arg(S, Math.min(E+1, S.n-1), at(S, S.ts[E] + .7), g => -g.hip.y);
    let U = C; while (U < S.n - 1 && F[U].hip.y < tall * .97) U++;
    return { S0, D, E, C, U, v };
  }

  const grade = (x, [w0, f0], up, tol = 0) => { const w = up ? w0 - tol : w0 + tol, f = up ? f0 - tol : f0 + tol; return up ? (x >= w ? 'good' : x >= f ? 'watch' : 'fix') : (x <= w ? 'good' : x <= f ? 'watch' : 'fix'); };

  /* First look, before the plates are known: which lift, when the bar is still, and where to look for plates. */
  function plan(frames, aspect) { const S = prepare(frames, aspect), lift = detect(S), i1 = lift === 'jerk' ? jerk(S, 0).S0 : pull(S).L, still = [];
    for (let k = 0; k < 6; k++) { const i = at(S, Math.max(S.ts[0], S.ts[i1] - .75 + k*.14)); if (i <= i1 && !still.includes(i)) still.push(i); }
    const ready = lift === 'jerk' ? S.ts[jerk(S, 0).v] + .8 : S.ts[pull(S).v] + .2;
    const settled = lift === 'jerk' ? S.ts[jerk(S, 0).v] + .8 : S.ts[pull(S).v] + .85;
    return { lift, S, ready, settled, still: still.length ? still : [i1], c: Math.abs(S.c), rad: PLATE/2/S.cm, body: S.P.map(p => [Math.min(...p.map(q => q.x)), Math.min(...p.map(q => q.y)), Math.max(...p.map(q => q.x)), Math.max(...p.map(q => q.y))]), hands: S.P.map(p => ({ l: { x: p[15].x, y: p[15].y }, r: { x: p[16].x, y: p[16].y } })) }; }

  function analyze(frames, aspect, opt = {}) {
    const S = prepare(frames, aspect, opt.found), F = S.F, I = S.I;
    const lift = opt.lift || detect(S), tx = (S.sigma - SI)*1.2, td = (S.sigma - SI)*2;   // tx, td: extra room (cm, degrees) when the angle hides depth
    const phases = [], out = [];
    const ph = (id, name, i, note) => phases.push({ id, name, i, t: S.ts[i], note });
    const hiddenAt = [], NEED = { elbows: [I.sh, I.el], rack: [I.sh], jtorso: [I.sh], arms: [I.sh, I.el], extend: [I.hip, I.kn], depth: [I.hip, I.kn], lockcatch: [I.el], lockjcatch: [I.el], hips: [I.sh, I.hip], over: [I.sh], ahead: [I.sh] };
    const due = {}; let pullDue = null, jerkDue = null;
    const add = o => { if ((o.need || NEED[o.id] || []).some(k => S.hides(o.key, k))) { hiddenAt.push(o.id); return; } if (o.id === 'feet' && !S.seeFeet) return; if (o.id === 'feet' && X.feetHidden) { hiddenAt.push('feet'); return; } o.rough = S.sigma > 2.6 && ['ahead','hips','over','close','loop','feet','overfoot','dipline','rack','jtorso','extend'].includes(o.id); o.i0 = Math.max(0, at(S, S.ts[o.key] - (o.pre ?? .5))); o.i1 = Math.min(S.n-1, at(S, S.ts[o.key] + (o.post ?? .35)));
      Object.assign(o, o[o.verdict] || o.watch || {}); if (o.verdict === 'fix' && !o.fix) Object.assign(o, o.watch); delete o.good; delete o.watch; delete o.fix; const D = o.phase[0] === 'j' || o.phase === 'dip' ? jerkDue : pullDue; o.due = D?.[o.id] ?? D?.rest ?? 0; out.push(o); };
    const arm = [I.sh, I.el, I.wr], leg = [I.hip, I.kn, I.an], hipJ = [I.sh, I.hip, I.kn], back = [I.sh, I.hip];
    const front = S.off > 80; const X = {};

    if (lift !== 'jerk') {
      const p = pull(S), sn = lift === 'snatch', pre = lift === 'cj' ? 'Clean: ' : '';
      const { L, K, P, E, C, U, top, v } = p; X.pull = p; { const t0 = S.ts[v] + .35; let up = C; while (up < S.n-1 && !(F[up].hip.y > F[C].hip.y + 5 && S.ts[up] > S.ts[C] + .15)) up++;      // standing back up proves that was the bottom
        const tc = Math.min(S.ts[E] + 1.35, up < S.n-1 && C > E ? Math.max(S.ts[up], S.ts[v] + .85) : Infinity); pullDue = { hips: t0, over: t0, arms: t0, extend: Math.max(t0, S.ts[E] + .25), lockcatch: Math.max(tc, S.ts[C] + .75), rest: tc }; Object.assign(due, { name: S.ts[v] + .85, setup: t0, knee: t0, power: t0, ext: t0, catch: tc, stand: Math.max(tc, S.ts[U] + .1) }); }
      ph('setup', pre + 'Start', L, 'Bar leaves the floor'); ph('knee', pre + 'Bar at knee', K, 'End of first pull');
      ph('power', pre + 'Power position', P, 'Bar at upper thigh'); ph('ext', pre + 'Full extension', E, 'Top of second pull');
      ph('catch', pre + (sn ? 'Bottom of catch' : 'Front rack catch'), C, 'Lowest point under the bar'); ph('stand', pre + 'Recovery', U, 'Standing');
      X.peak = F[v].vy; X.barTop = F[top].bar.y; X.drop = F[top].bar.y - F[C].bar.y;
      X.hang = F[L].bar.y > F[L].kn.y + 2; if (X.hang) phases.splice(1, 1);
      {
        const shoot = F[L].torso - F[K].torso;
        const hs = (F[L].hip.y - F[L].kn.y) / Math.max(5, F[L].sh.y - F[L].kn.y), lowHip = hs < T.hipStart[0];
        // Shoulder over the bar as it leaves the floor: how far the line from bar to shoulder leans from vertical (middle of the last frames before lift-off).
        const mid = a => a.sort((x, y) => x - y)[a.length >> 1], last = F.slice(Math.max(0, L-4), L+1), fwd = mid(last.map(g => g.sh.x - g.bar.x)), lean = mid(last.map(g => Math.atan2(g.sh.x - g.bar.x, Math.max(10, g.sh.y - g.bar.y)) * 180/Math.PI));
        const leanV = lean >= 0 ? grade(lean, T.armLean, false, td) : lean < -T.armBehind - td ? 'watch' : 'good', legsOk = hs >= T.hipStart[0] && hs <= T.hipStart[1], seen = !S.hides(L, I.sh);
        if (!X.hang) add({ id: 'ahead', key2: lean < 0 ? 'behindbar' : 'ahead', phase: 'setup', key: L, pre: .35, post: .35, weight: 7, verdict: leanV, hl: [I.sh, I.wr], kind: 'overbar',
          measure: `At lift-off: shoulder about ${R(Math.abs(fwd))} cm ${fwd >= 0 ? 'in front of' : 'behind'} the bar, arms ${R(Math.abs(lean))}° from vertical`,
          good: { title: 'Shoulders start over the bar', saw: 'Your arms hang close to straight down as the bar leaves the floor.', why: 'You start balanced, and your legs and back share the work.', cue: 'Shoulders over, push the floor.', drill: 'Reinforce it: hold your start position for 2 seconds before each warm-up rep.' },
          watch: lean < 0 ? { title: 'Shoulders start behind the bar', saw: 'Your shoulders are behind the bar as it leaves the floor.', why: 'That usually puts your weight on your heels, and you have to swing forward before you can lift well.', cue: 'Chest over the bar, whole foot down.', drill: 'Lift-offs from a 2-second hold with the shoulders over the bar, 4 sets of 3, light.' }
            : { title: 'Shoulders start too far over the bar', saw: 'Your shoulders are well in front of the bar as it leaves the floor, so your arms slant instead of hanging straight down.', why: 'Your back takes on work your legs should do, and your weight can drift forward. Hips set too high or knees held back often cause it. Long legs can make some lean normal.', cue: 'Knees over the bar, chest up, arms straight down.', drill: 'Lift-offs from a 2-second hold with the arms vertical, 4 sets of 3, light.' } });
        if (!X.hang && !(legsOk && seen && leanV !== 'good')) add({ id: 'start', phase: 'setup', key: L, pre: .35, post: .35, weight: 5, need: [I.hip, I.kn], verdict: hs >= T.hipStart[0] && hs <= T.hipStart[1] ? 'good' : 'watch', hl: leg, kind: 'angle', deg: F[L].knee,
          measure: `At lift-off: knees ${R(F[L].knee)}°, hips ${R(Math.abs(F[L].hip.y - F[L].kn.y))} cm ${F[L].hip.y >= F[L].kn.y ? 'above' : 'below'} the knees`,
          good: { title: 'Strong leg position off the floor', saw: 'Your hips sit above your knees and below your shoulders as the bar leaves the floor.', why: 'Your legs can push from here without your back having to take over.', cue: 'Push the floor away.', drill: 'Reinforce it: hold your start position for 2 seconds before each warm-up rep.' },
          watch: lowHip ? { title: 'Hips start too low', saw: 'Your hips are level with or below your knees as the bar leaves the floor.', why: 'The hips have to rise before the bar can move, which shifts you forward.', cue: 'Hips up until your shins load.', drill: 'Lift-offs: pull to just below the knee and pause, 4 sets of 3.' }
            : { title: 'Hips start too high', saw: 'Your legs are already nearly straight as the bar leaves the floor.', why: 'Your back does the work your legs should be doing.', cue: 'Sit in and feel your legs.', drill: 'Lift-offs from a 2-second hold in the start position, 4 sets of 3.' } });
        if (!X.hang) add({ id: 'hips', phase: 'knee', key: K, pre: S.ts[K]-S.ts[L]+.15, post: .1, weight: 9, verdict: grade(shoot, T.hipsShoot, false, td), hl: back, kind: 'line',
          measure: `Back angle ${R(F[L].torso)}° at the floor, ${R(F[K].torso)}° at the knee`,
          good: { title: 'Hips and shoulders rise together', saw: 'Your hips don’t shoot up ahead of your chest. Your back never tips over as the bar comes to the knee.', why: 'That keeps you balanced over the foot and saves your back for the second pull.', cue: 'Keep pushing the floor away.', drill: 'Reinforce it: a 2-second pause at the knee on your warm-up sets.' },
          watch: { title: 'Hips rise ahead of the shoulders', saw: 'Your hips come up faster than your chest off the floor, so your back tips toward horizontal by the time the bar reaches the knee.', why: 'The legs straighten too early and the back has to finish the lift. The bar tends to swing forward later.', cue: 'Chest and hips leave together.', drill: 'Pulls to the knee with a 3-second pause, 4 sets of 3 at 70–80%.' } });
        const beh = F[K].bar.x - F[K].sh.x;
        if (!X.hang) add({ id: 'over', phase: 'knee', key: K, weight: 6, verdict: grade(beh, T.shouldersBehind, false, tx), hl: [I.sh, I.wr], kind: 'line',
          measure: beh > 0 ? `Shoulder about ${R(beh)} cm behind the bar at the knee` : `Shoulder about ${R(-beh)} cm in front of the bar at the knee`,
          good: { title: 'Shoulders stay over the bar', saw: 'As the bar passes your knee, your shoulders are still over or in front of it.', why: 'Staying over loads the hamstrings and gives you room to accelerate.', cue: 'Stay over, be patient.', drill: 'Reinforce it: hang lifts from just below the knee.' },
          watch: { title: 'You open up before the bar reaches the thigh', saw: 'Your shoulders are already behind the bar as it passes the knee.', why: 'Opening early uses up your hip drive before the bar is in position to receive it.', cue: 'Shoulders over the bar until it touches the thigh.', drill: 'Segment pulls: pause at the knee and mid-thigh, 4 sets of 2.' } });
        const ai = arg(S, L, Math.max(L, at(S, S.ts[E] - .04)), g => S.hides(F.indexOf(g), I.el) ? -999 : -g.elbow), ab = F[ai].elbow;
        add({ id: 'arms', phase: 'power', key: ai, pre: .45, post: .2, weight: 8, verdict: grade(ab, T.armBend, true, td), hl: arm, kind: 'angle', deg: ab,
          measure: `Smallest elbow angle before extension: ${R(ab)}°`,
          good: { title: 'Long arms through the pull', saw: 'Your arms stay straight until the legs and hips have finished.', why: 'Straight arms pass all of your leg drive into the bar.', cue: 'Arms are ropes.', drill: 'Reinforce it: snatch- or clean-grip pulls with a shrug and no arm bend.' },
          watch: { title: 'Arms bend before the legs finish', saw: `Your elbows start to pull at ${S.ts[ai].toFixed(2)} s, before your hips and knees are straight.`, why: 'Bent arms absorb leg drive like a spring, and usually cost you bar height and speed under the bar.', cue: 'Legs first, arms last.', drill: 'Pull plus lift complex: 1 straight-arm pull, then 1 full lift, 5 sets at 65–75%.' } });
        let H = P; while (H < E && F[H].bar.y < F[H].hip.y - 6) H++;   // judge once the bar is at hip-crease height
        const gi = arg(S, H, E, g => g.bar.x - g.hip.x), gap = F[gi].bar.x - F[gi].hip.x;
        add({ id: 'close', phase: 'power', key: gi, weight: 7, verdict: grade(gap, T.barGap, false, tx), hl: [I.hip, I.wr], kind: 'line',
          measure: `Bar about ${R(gap)} cm in front of the hip joint at its widest`,
          good: { title: 'Bar stays close through the second pull', saw: 'The bar travels up near your thigh into extension.', why: 'A close bar keeps the combined weight over your foot, so force goes up.', cue: 'Brush the thigh, don’t bang it.', drill: 'Reinforce it: tall-position lifts from the hip, light.' },
          watch: { title: 'Bar drifts away from the thigh', saw: 'There is daylight between your body and the bar during the second pull.', why: 'The further the bar is from you, the more it pulls you onto your toes.', cue: 'Sweep the bar in with your lats.', drill: 'Hang lifts from the knee, thinking “bar to me”, 5 sets of 3 at 60–70%.' } });
        const le = sn ? C : Math.min(top, at(S, S.ts[E] + .16)), li = arg(S, E, le, g => g.bar.x), loop = F[li].bar.x - F[E].bar.x;   // in a clean, stop before the elbows turn over
        add({ id: 'loop', phase: 'catch', key: li, pre: .35, post: .35, weight: 7, verdict: grade(loop, T.loop, false, tx), hl: [I.wr], kind: 'path',
          measure: `Bar moves about ${R(loop)} cm forward after extension`,
          good: { title: 'Bar path stays tight in the turnover', saw: 'After extension the bar goes up rather than out in front.', why: 'A small loop means you can pull straight under it.', cue: 'Elbows high and outside.', drill: 'Reinforce it: muscle ' + (sn ? 'snatches' : 'cleans') + ' in the warm-up.' },
          watch: { title: 'Bar loops out in front', saw: 'The bar swings forward after your hips finish, so you have to chase it.', why: 'This often comes from hitting the bar out with the hips instead of driving up through the floor.', cue: 'Drive up, not through.', drill: 'No-foot ' + (sn ? 'snatches' : 'cleans') + ' at 60–70%, 5 sets of 2.' } });
        const kv = grade(F[E].knee, T.kneeExt, true, td), hv = grade(F[E].hipA, T.hipExt, true, td), ord = ['good', 'watch', 'fix'];
        add({ id: 'extend', phase: 'ext', key: E, weight: 8, verdict: ord[Math.max(ord.indexOf(kv), ord.indexOf(hv))], hl: hv === 'good' && kv !== 'good' ? leg : hipJ, kind: 'angle', deg: hv === 'good' && kv !== 'good' ? F[E].knee : F[E].hipA,
          measure: `At the top: hips ${R(F[E].hipA)}°, knees ${R(F[E].knee)}°`,
          good: { title: 'You finish the pull', saw: 'Hips and knees both reach full extension before you go under.', why: 'This is where the bar gets its height. You are using all of it.', cue: 'Stand tall, then move fast.', drill: 'Reinforce it: high pulls, 3 sets of 3 after your main lifts.' },
          watch: { title: 'You cut the pull short', saw: 'You start dropping under before your hips and knees are fully straight.', why: 'Unfinished extension leaves bar height behind and often puts the bar in front of you.', cue: 'Finish with your legs, be patient at the top.', drill: 'High-hang lifts with a clear finish, 5 sets of 2 at 65–75%.' } });
        // feet stay planted until extension: average the frames where a plate isn't covering them
        const seenFoot = []; for (let i = L; i < Math.max(L+1, at(S, S.ts[E] - .12)); i++) if (!S.hides(i, I.an) && !S.hides(i, I.he) && !S.hides(i, I.to)) seenFoot.push(F[i].an.x); X.feetHidden = seenFoot.length < 2 || S.hides(C, I.an);
        const jump = X.feetHidden ? 0 : F[C].an.x - pct(seenFoot, .5);
        const barBack = F[L].bar.x - F[C].bar.x, tidy = gap <= T.barGap[0] + tx && loop <= T.loop[0] + tx, along = jump < 0 && tidy && barBack > -jump - 7 - tx && barBack < -jump + 12 + tx;      // feet and bar travel back together, bar close
        add({ id: 'feet', key2: jump > 0 ? 'feetF' : 'feetB', phase: 'catch', key: C, pre: .55, weight: 6, verdict: jump >= 0 ? grade(jump, T.jumpFwd, false, tx) : along ? 'good' : grade(-jump, [T.jumpFwd[0]+2, T.jumpBack[1]], false, tx), hl: [I.he, I.to], kind: 'line',
          measure: Math.abs(jump) < 1.5 ? 'Feet land where they started' : `Feet land about ${R(Math.abs(jump))} cm ${jump > 0 ? 'forward' : 'back'}${jump < -4 ? `, bar about ${R(Math.abs(barBack))} cm ${barBack >= 0 ? 'back' : 'forward'}` : ''}`,
          good: jump < -4 ? { title: 'You move back with the bar', saw: 'Your feet land behind where they started, and the bar travels back with you.', why: 'A backward jump is fine when feet and bar move together and you land in balance.', cue: 'Land balanced, whole foot.', drill: 'Check it: chalk your start line and see that the distance is the same on every rep.' } : { title: 'Feet land in place', saw: 'You land on the same line you pulled from.', why: 'That is a good sign your balance was right through the pull.', cue: 'Quick feet, flat landing.', drill: 'Reinforce it: chalk your foot line and check it after each single.' },
          watch: jump > 0 ? { title: 'You jump forward to meet the bar', saw: 'Your feet land ahead of where they started.', why: 'The bar got in front of you during the pull, and you are chasing it.', cue: 'Push through the whole foot for longer.', drill: 'Lifts with a pause at the knee, heels heavy, 5 sets of 2 at 70%.' }
            : { title: 'You jump back without the bar', saw: 'Your feet land behind where they started, and the bar doesn’t come back with you by the same amount.', why: 'That leaves the bar in front of you. It often comes from opening the hips early or pulling with the weight on your heels.', cue: 'Balance over the whole foot.', drill: 'Segment pulls with a pause at mid-thigh, then the full lift, 5 sets of 1+1 at 70%.' } });
        const below = F[C].kn.y - F[C].hip.y, power = below < -12; X.power = power;
        add({ id: 'depth', phase: 'catch', key: C, weight: 3, verdict: below > -4 || power ? 'good' : 'watch', hl: leg, kind: 'angle',
          measure: below > 0 ? `Hips about ${R(below)} cm below the knee` : `Hips about ${R(-below)} cm above the knee`,
          good: power ? { title: 'Clean power catch', saw: 'You receive the bar well above parallel, so this is a power ' + (sn ? 'snatch' : 'clean') + '. The bar was high enough that you didn’t need depth.', why: 'It shows you have height to spare. The full lift would let you use it on heavier weights.', cue: 'Meet the bar, stay tight.', drill: 'Build on it: ride the same weight down into a full ' + (sn ? 'overhead' : 'front') + ' squat, 4 sets of 2.' } : { title: 'You sit in and use full depth', saw: 'You receive the bar and ride it down with the hip at or below the knee.', why: 'Depth lets you lift weights you can’t pull as high.', cue: 'Meet the bar, then sit.', drill: 'Reinforce it: pause 2 seconds in the bottom.' },
          watch: { title: 'High catch', saw: 'You receive the bar above parallel. It is close to a full lift, but you stop short.', why: 'If this was meant to be a full lift, you are missing the depth that lets you go heavier.', cue: 'Pull yourself down.', drill: (sn ? 'Snatch balance' : 'Tall cleans') + ', 4 sets of 3, light and fast.' } });
        if (sn) {
          const mid = (F[C].he.x + F[C].to.x) / 2, off = F[C].bar.x - mid;
          add({ id: 'overfoot', phase: 'catch', key: C, weight: 7, verdict: grade(Math.abs(off), T.overFoot, false, tx), hl: [I.wr], kind: 'plumb',
            measure: `Bar about ${R(Math.abs(off))} cm ${off >= 0 ? 'in front of' : 'behind'} mid-foot`,
            good: { title: 'Bar is stacked over your foot', saw: 'In the bottom, the bar sits close to the line of your mid-foot.', why: 'Stacked weight is held by your skeleton, so it stays up.', cue: 'Reach up and hold.', drill: 'Reinforce it: overhead squats with a 3-second pause.' },
            watch: { title: 'Bar isn’t over your base', saw: `The bar is ${off >= 0 ? 'in front of' : 'behind'} your mid-foot in the bottom.`, why: 'You have to fight for balance, and heavy lifts will be lost in this direction.', cue: off >= 0 ? 'Punch up and slightly back.' : 'Chest up, bar over the back of the neck.', drill: 'Snatch balance with a pause, 4 sets of 3.' } });
        } else {
          add({ id: 'rack', phase: 'catch', key: C, weight: 7, verdict: grade(F[C].torso, T.frontTorso, true, td), hl: back, kind: 'line',
            measure: `Trunk ${R(F[C].torso)}° from horizontal in the bottom`,
            good: { title: 'Upright in the front rack', saw: 'Your trunk stays tall in the bottom of the clean.', why: 'The bar rests on your shoulders and your legs can stand it up.', cue: 'Elbows up, chest proud.', drill: 'Reinforce it: front squats with a 2-second pause.' },
            watch: { title: 'Chest falls in the catch', saw: 'Your trunk leans forward in the bottom.', why: 'The bar wants to roll off the shoulders and your back takes the load.', cue: 'Elbows through and up as you land.', drill: 'Front squat plus clean complex, 1+1, 5 sets at 70–80%.' } });
          const ed = F[C].sh.y - F[C].el.y;
          add({ id: 'elbows', phase: 'catch', key: C, weight: 6, verdict: grade(ed, T.elbowDrop), hl: arm, kind: 'angle',
            measure: ed > 0 ? `Elbow about ${R(ed)} cm below the shoulder` : 'Elbow level with the shoulder or higher',
            good: { title: 'Fast, high elbows', saw: 'Your elbows get through and stay near shoulder height.', why: 'High elbows make the shelf the bar sits on.', cue: 'Elbows to the wall in front.', drill: 'Reinforce it: rack stretches before you clean.' },
            watch: { title: 'Elbows are low in the rack', saw: 'Your elbows point down as you receive the bar.', why: 'The bar sits in the hands instead of on the shoulders, which strains the wrists.', cue: 'Whip the elbows.', drill: 'Tall cleans, 4 sets of 3 with an empty or light bar.' } });
        }
      }
      frontChecks(p.C, 'catch');
      if (sn) lock(C, 'catch');
    }

    if (lift === 'jerk' || lift === 'cj') {
      const j = jerk(S, X.pull ? X.pull.U : 0), pre = lift === 'cj' ? 'Jerk: ' : ''; X.jerk = j; { const t0 = S.ts[j.v] + .5, tc = S.ts[j.E] + .8; jerkDue = { dip: t0, dipline: t0, lockjcatch: S.ts[j.C] + .8, rest: Math.max(tc, S.ts[j.C] + .5) }; Object.assign(due, { jstart: t0, dip: t0, jext: tc, jcatch: tc, jstand: Infinity }); } const { S0, D, E, C, U } = j;
      ph('jstart', pre + 'Start', S0, 'Before the dip'); ph('dip', pre + 'Bottom of dip', D, 'Change of direction'); ph('jext', pre + 'Drive', E, 'Legs finish');
      ph('jcatch', pre + 'Receive', C, 'Lowest point under the bar'); ph('jstand', pre + 'Recovery', U, 'Feet together');
      if (!X.peak) X.peak = F[j.v].vy;
      const top0 = k => Math.max(...F.slice(Math.max(0, S0-6), S0+2).map(g => g[k].y)), drop = k => top0(k) - Math.min(...F.slice(Math.max(0, D-2), D+3).map(g => g[k].y)), dep = (S.ruler ? (drop('hip') + drop('bar'))/2 : drop('hip')) / S.height * 100, dv = dep >= T.dip[0] && dep <= T.dip[1] ? 'good' : dep < T.dip[0]-2 || dep > T.dip[1]+3 ? 'fix' : 'watch';
      add({ id: 'dip', key2: dep < T.dip[0] ? 'dipshallow' : 'dipdeep', phase: 'dip', key: D, pre: .4, post: .3, weight: 7, verdict: dv, hl: leg, kind: 'angle',
        measure: `Dip is about ${dep.toFixed(0)}% of your height`,
        good: { title: 'Good dip depth', saw: 'You dip deep enough to load the legs, and turn it around quickly.', why: 'Research on elite lifters puts the best depth near 11% of height.', cue: 'Smooth down, violent up.', drill: 'Reinforce it: jerk dips with a 2-second hold.' },
        watch: dep < T.dip[0] ? { title: 'Dip is shallow', saw: 'You change direction before the legs are loaded.', why: 'A short dip gives you less push on the bar, so the arms have to help.', cue: 'Knees out, sit straight down a little further.', drill: 'Pause jerks: hold the dip 2 seconds, 5 sets of 2 at 65–75%.' }
          : { title: 'Dip is too deep', saw: 'You sink a long way before driving.', why: 'It is hard to reverse a deep dip fast, and the bar’s bend is wasted.', cue: 'Short and sharp.', drill: 'Dip and drive to a target: set pins or a band at the right depth.' } });
      {
        const dr = F[D].bar.x - F[S0].bar.x;
        add({ id: 'dipline', phase: 'dip', key: D, pre: .4, post: .25, weight: 9, verdict: grade(dr, T.dipDrift, false, tx), hl: back, kind: 'line',
          measure: `Bar moves about ${R(Math.abs(dr))} cm ${dr >= 0 ? 'forward' : 'back'} in the dip`,
          good: { title: 'Dip goes straight down', saw: 'Your trunk stays vertical and the bar goes down and up on one line.', why: 'A vertical dip sends the bar straight up over your base.', cue: 'Slide down a wall.', drill: 'Reinforce it: dip and drive with your back near an upright.' },
          watch: { title: 'You tip forward in the dip', saw: 'Your chest and the bar move forward as you dip.', why: 'The drive then sends the bar in front, and you have to chase it with the front foot.', cue: 'Weight in the heels, chest tall.', drill: 'Tempo jerk dips, 3 seconds down, 4 sets of 4.' } });
        add({ id: 'jtorso', phase: 'jcatch', key: C, weight: 6, verdict: grade(90 - Math.abs(90 - F[C].torso), T.jerkTorso, true, td), hl: back, kind: 'line',
          measure: `Trunk ${R(Math.abs(90 - F[C].torso))}° off vertical when you receive`,
          good: { title: 'Hips are under the bar', saw: 'Your trunk is upright as you receive the jerk.', why: 'Shoulders over hips is the strongest place to hold weight overhead.', cue: 'Drop straight between your feet.', drill: 'Reinforce it: overhead split-squat holds.' },
          watch: { title: 'Trunk leans as you receive', saw: 'Your hips aren’t directly under your shoulders in the catch.', why: 'A leaning trunk leaves the bar in front of or behind your base.', cue: 'Hips under, ribs down.', drill: 'Tall jerks, 4 sets of 3, landing with a vertical trunk.' } });
      }
      // leg position, read over the third of a second after landing so one blurred frame can't decide it
      const hold = F.slice(C, at(S, S.ts[C] + .35) + 1), med = f => pct(hold.map(f), .5), span = med(g => Math.abs(g.legs[0].at - g.legs[1].at)) / S.height; X.split = span > .17;
      if (X.split) { const fr = med(g => g.legs[0].at - g.legs[1].at) > 0 ? 0 : 1, bk = 1 - fr, shin = med(g => g.legs[fr].shin), bend = med(g => g.legs[bk].knee), ids = o => [23+o, 25+o, 27+o], rear = shin < 0;
        add({ id: 'frontshin', phase: 'jcatch', key: C, pre: .35, post: .5, weight: 8, need: [25+fr, 27+fr], verdict: rear ? grade(-shin, T.shinBack, false, td) : grade(shin, T.shin, false, td), hl: [25+fr, 27+fr], kind: 'shin',
          measure: `Front shin ${R(Math.abs(shin))}° ${Math.abs(shin) < 3 ? 'from vertical' : rear ? 'behind vertical' : 'forward of vertical'}`,
          good: { title: 'Front shin is upright', saw: 'In the split, your front knee stays stacked over your foot.', why: 'An upright shin pushes straight up into the bar and keeps strain off the knee.', cue: 'Knee over the ankle.', drill: 'Reinforce it: presses in the split, pausing 2 seconds to check the shin.' },
          watch: rear ? { title: 'Front foot reaches too far', saw: 'Your front shin leans back, with the foot well ahead of the knee.', why: 'You end up behind the bar, and it is hard to push back up from there.', cue: 'Step down, not out.', drill: 'Split jerks to chalked foot marks, 5 sets of 2 at 60–70%.' }
            : { title: 'Front knee gets ahead of the ankle', saw: 'Your front shin tips forward in the split, so the knee sits in front of the ankle instead of above it.', why: 'The front leg gets weaker and less stable as the knee moves forward. Aim for the knee above the ankle or just behind it.', cue: 'Kick the heel out under the knee.', drill: 'Jerk balance: start in a short split, dip, drive and step the front foot out, 4 sets of 3, light.' } });
        add({ id: 'backknee', phase: 'jcatch', key: C, pre: .35, post: .5, weight: 5, need: [25+bk, 27+bk], verdict: bend >= T.backKnee[0] - td && bend <= T.backKnee[1] + td ? 'good' : 'watch', hl: ids(bk), kind: 'angle', deg: bend, measure: `Back knee ${R(bend)}°`,
          good: { title: 'Back knee is soft', saw: 'Your back leg has a slight bend as you receive the jerk.', why: 'A soft back knee lets your hips drop straight down and shares the load between both legs.', cue: 'Back heel up, knee soft.', drill: 'Reinforce it: split-stance holds with the bar overhead, 3 sets of 10 seconds.' },
          watch: bend > 140 ? { title: 'Back leg is nearly straight', saw: 'Your back knee is almost locked as you receive the jerk.', why: 'A straight back leg tips the hips and pushes you forward onto the front foot.', cue: 'Soften the back knee.', drill: 'Split jerk behind the neck with a 2-second pause in the split, 4 sets of 3, light.' }
            : { title: 'Back knee drops too low', saw: 'Your back knee bends a long way as you receive the jerk.', why: 'The weight sinks onto the back leg and the recovery gets slow.', cue: 'Push the floor apart.', drill: 'Split-stance holds, 3 sets of 10 seconds, with both legs pushing evenly.' } });
        const short = span < T.split[0]; add({ id: 'splitlen', phase: 'jcatch', key: C, pre: .35, post: .5, weight: 6, need: [27, 28], verdict: span >= T.split[0] && span <= T.split[1] ? 'good' : 'watch', hl: [27, 28], kind: 'line', measure: `Feet about ${R(span*S.height)} cm apart front to back, ${R(span*100)}% of your height`,
          good: { title: 'Good split length', saw: 'Your feet land far enough apart to get your hips under the bar.', why: 'This length gives you room to go lower without losing balance.', cue: 'Same split every rep.', drill: 'Reinforce it: chalk your footprints and land on them.' },
          watch: short ? { title: 'Split is short', saw: 'Your feet land close together front to back.', why: 'A short split keeps you high, so the bar has to be driven further, and it pushes the front knee forward.', cue: 'Split longer, hips straight down.', drill: 'Footwork drill: split to chalked marks without weight, 3 sets of 5, then with the bar.' }
            : { title: 'Split is very long', saw: 'Your feet land a long way apart.', why: 'It takes longer to get there and is hard to stand up from.', cue: 'Quick feet, shorter step.', drill: 'Split to chalked marks, 3 sets of 5, moving faster each set.' } });
      } else { const kn = med(g => g.knee); add({ id: 'jknees', phase: 'jcatch', key: C, weight: 5, need: [I.hip, I.kn], verdict: kn <= 166 + td ? 'good' : 'watch', hl: leg, kind: 'angle', deg: kn, measure: `Knees ${R(kn)}° when you receive the bar`,
          good: { title: 'You catch the jerk on bent knees', saw: 'You drop under the bar and receive it with your knees bent.', why: 'Bent knees absorb the bar and mean you didn’t have to drive it as high.', cue: 'Punch and sit.', drill: 'Reinforce it: push jerk with a 2-second pause in the catch.' },
          watch: { title: 'You land on straight legs', saw: 'Your knees are almost straight as you receive the bar.', why: 'The bar had to be driven all the way up, so heavier weights will finish as a press.', cue: 'Drop under it.', drill: 'Tall jerks, 4 sets of 3, light.' } }); }
      frontChecks(C, 'jcatch');
      lock(C, 'jcatch');
    }

    function lock(i, phase) {
      const e = F[i].elbow, later = Math.max(...F.slice(i, at(S, S.ts[i] + .7) + 1).map(g => g.elbow)), press = e < T.lockout[0] && later - e > 10;
      add({ id: 'lock' + phase, phase, key: i, pre: .3, post: .5, weight: 8, verdict: grade(e, T.lockout, true, td), hl: arm, kind: 'angle', deg: e, measure: `Elbow ${R(e)}° when you receive the bar`,
        good: { title: 'Solid lockout', saw: 'Your arms are straight as you receive the bar.', why: 'Locked arms are strong, and there is no press-out for a referee to call.', cue: 'Punch and hold.', drill: 'Reinforce it: hold every overhead rep for 2 seconds.' },
        watch: { title: press ? 'You press the bar out' : 'Arms are soft overhead', saw: press ? 'You receive on bent elbows, then straighten them under load.' : 'Your elbows don’t fully lock.', why: 'In competition a press-out is a no-lift, and soft arms fail first when it gets heavy.', cue: 'Punch up as your feet land.', drill: phase === 'jcatch' ? 'Tall jerks and jerk supports, 4 sets of 3.' : 'Drop snatches, 4 sets of 3, landing on locked arms.' } });
    }
    function frontChecks(i, phase) {
      const p = S.P[i], tl = Math.abs(deg(Math.atan2(p[15].y - p[16].y, Math.abs(p[15].x - p[16].x))));
      if (front) add({ id: 'level' + phase, phase, key: i, weight: 7, verdict: grade(tl, T.tilt), hl: [15, 16], kind: 'line', measure: `Bar tilts about ${tl.toFixed(0)}°`,
        good: { title: 'Bar is level', saw: 'Both hands arrive at the same height.', why: 'An even bar means both sides are doing the same work.', cue: 'Even push, even punch.', drill: 'Reinforce it: film a set from the front every few weeks.' },
        watch: { title: 'Bar is tilted', saw: 'One hand is higher than the other as you receive.', why: 'It usually starts with an uneven grip, foot position or push.', cue: 'Check your grip against the rings, then push evenly.', drill: 'Pause lifts at the knee, filmed from the front, 4 sets of 2.' } });
      if (phase === 'catch' && S.off > 25) { const s0 = F[X.pull.L].stance, s1 = F[i].stance, wide = s1 / S.height * 100;
        add({ id: 'width', phase, key: i, pre: .6, weight: 6, verdict: grade(wide, T.stance), hl: [I.an, I.an % 2 ? I.an+1 : I.an-1], kind: 'line', measure: `Feet about ${R(s1)} cm apart at the ankles, from ${R(s0)} cm at the start`,
          good: { title: 'Feet land in a squat stance', saw: 'Your feet move out only as far as you need.', why: 'You can sit straight down from here and stand the weight up.', cue: 'Hip width to squat width.', drill: 'Reinforce it: mark your landing with chalk.' },
          watch: { title: 'Feet land wide', saw: 'You jump your feet out wide to get under the bar, a little past a typical squat stance.', why: 'A wide landing blocks depth and pulls the knees inside the feet, so it stops working as the bar gets heavier.', cue: 'Land in your squat stance.', drill: 'Three-part drill: one rep from the thigh without moving your feet, one from the knee, one from the floor, landing in a chalk outline. 5 sets, light.' } }); }
      const kw = F[i].kneeW;
      if (phase === 'catch' && S.seeWidth && !X.power) add({ id: 'knees', phase, key: i, post: .8, weight: 7, verdict: grade(kw, T.kneeCave, true), hl: [25, 26], kind: 'line', measure: `Knees are ${R(kw*100)}% of ankle width`,
        good: { title: 'Knees track out', saw: 'Your knees stay in line with your feet in the bottom.', why: 'That makes room for your hips and keeps the drive strong.', cue: 'Knees over toes.', drill: 'Reinforce it: paused front squats.' },
        watch: { title: 'Knees cave in', saw: 'Your knees move inside your feet.', why: 'You lose drive out of the bottom, and it is worth cleaning up before loads rise.', cue: 'Spread the floor.', drill: 'Tempo front squats with a light band above the knees, 4 sets of 5.' } });
    }

    for (const f of out) f.src = SRC[keyOf(f)] || SRC[f.id] || null;
    const root = link(out), rank = { fix: 0, watch: 1, good: 2 };
    out.sort((a, b) => rank[a.verdict] - rank[b.verdict] || b.weight - a.weight);
    if (root) { out.splice(out.indexOf(root), 1); out.unshift(root); }      // the likely cause comes first
    const seenI = new Set(), ph2 = phases.sort((a, b) => a.i - b.i).filter(p => !seenI.has(p.id) && seenI.add(p.id));
    const warn = [];
    if (S.conf < .6) warn.push('Parts of your body were hard to see. Plates or people may be in the way.');
    const from = { side: 'the side', front: 'the front', back: 'behind', 'front corner': 'a front corner', 'back corner': 'a back corner' }[S.view];
    warn.push(`Filmed from ${from}` + (S.view === 'side' ? '.' : S.sigma > 2.6 ? '. Forward and back distances are harder to see from here, so treat those notes as estimates.' : '. Measurements are corrected for that angle.') + (S.ruler ? ' Distances are scaled from the plates (45 cm).' : ' I couldn’t get a reliable size from full-size plates, so distances assume an average-height lifter.') + (S.seeFeet ? '' : ' How far the feet jump forward or back can’t be measured from here.'));
    const moved = S.cam ? Math.max(...S.cam.map(m => { const q = shift(m, { x: aspect/2, y: .5 }); return Math.hypot(q.x-aspect/2, q.y-.5); })) : 0; if (moved > .025) warn.push('The phone moved while filming, so I corrected for that.');
    if (hiddenAt.length) { const w = { start: 'start position', ahead: 'shoulder position at the start', frontshin: 'front shin', backknee: 'back knee', splitlen: 'split length', jknees: 'knee bend in the jerk', elbows: 'elbow height', rack: 'trunk position in the rack', jtorso: 'trunk position in the jerk', arms: 'arm bend', extend: 'full extension', depth: 'catch depth', lockcatch: 'lockout', lockjcatch: 'lockout', hips: 'back angle', over: 'shoulder position', feet: 'foot movement' }; warn.push('A plate hid the joints for: ' + [...new Set(hiddenAt.map(k => w[k]))].join(', ') + '. I left those out.'); }
    const fps = (S.n - 1) / (S.ts[S.n-1] - S.ts[0]); if (fps < 22) warn.push('Few frames per second in this clip, so fast moments are approximate.');
    const w1 = (X.hang ? 'hang ' : '') + (X.power ? 'power ' : ''), w2 = X.split ? 'split jerk' : 'jerk';
    const nm = lift === 'snatch' ? w1 + 'snatch' : lift === 'clean' ? w1 + 'clean' : lift === 'jerk' ? w2 : w1 + 'clean and ' + w2;
    return { lift, name: nm[0].toUpperCase() + nm.slice(1), view: S.view, phases: ph2, findings: out, S, stats: X, warn, due };
  }
  return { analyze, plan, prepare, detect, plateSize, T };
})();
if (typeof module !== 'undefined') module.exports = Lift;
