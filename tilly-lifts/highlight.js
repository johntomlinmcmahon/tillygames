/* Turns a finished report into a vertical MP4 for social posts: the lift plays, pauses for a second at each key moment,
   and a caption with an arrow points at what the analysis found. Everything happens on the phone. */
const Highlight = (() => {
  const W = 1080, H = 1920, FPS = 30, PAUSE = 1, LINGER = .85, SITE = 'tillygames.com/tilly-lifts';
  const COL = { fix: '#ff4058', watch: '#ffd23f', good: '#3ddc84' }, TAG = { fix: 'Fix this', watch: 'Work on this', good: 'Nailed it' };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = x => { x = clamp(x, 0, 1); return 1 - (1-x)**3; };

  /* Short captions: a reader has about two seconds. n: the numbers in the card's measurement. bad: the check found something to work on. */
  const CAP = {
    ahead: (n, bad, m) => !bad ? 'Shoulders start right over the bar' : m.includes('behind') ? `Shoulders start ~${n[0]} cm behind the bar` : `Shoulders start ~${n[0]} cm past the bar`,
    hips: (n, bad) => bad ? 'Hips shoot up before the chest' : 'Hips and chest rise together',
    over: (n, bad) => bad ? 'Shoulders fall behind the bar' : 'Shoulders stay over the bar',
    arms: (n, bad) => bad ? `Arms bend early: ${n[0]}°` : 'Long arms through the pull',
    close: (n, bad) => bad ? `Bar drifts ~${n[0]} cm from the hips` : 'Bar stays close',
    loop: (n, bad) => bad ? `Bar loops ~${n[0]} cm forward` : 'Tight bar path in the turnover',
    extend: (n, bad) => bad ? 'Pull is cut short' : 'Full extension',
    feet: (n, bad, m) => !bad ? 'Solid landing' : `Feet jump ~${n[0]} cm ${m.includes('forward') && !m.includes('back,') ? 'forward' : 'back'}`,
    frontshin: (n, bad, m) => !bad ? 'Front shin stacked' : m.includes('behind') ? `Front shin ${n[0]}° behind vertical` : `Front shin tips ${n[0]}° forward`,
    backknee: (n, bad) => bad ? `Back knee: ${n[0]}°` : 'Back knee soft and strong', splitlen: (n, bad) => bad ? null : 'Split length is spot on',
    dip: (n, bad) => bad ? `Dip is ${n[0]}% of height (aim ~11%)` : 'Dip depth is right', dipline: (n, bad, m) => bad ? `Bar moves ~${n[0]} cm ${m.includes('forward') ? 'forward' : 'back'} in the dip` : 'Dip goes straight down',
    width: (n, bad) => bad ? `Feet land wide: ${n[1]} to ${n[0]} cm` : 'Feet land the right width',
    dstart: (n, bad, m) => !bad ? 'Shoulders start in the right place' : m.includes('behind') ? `Shoulders start ~${n[0]} cm behind the bar` : `Shoulders start ~${n[0]} cm past the bar`,
    dmid: (n, bad, m) => bad ? `Bar starts ~${n[0]} cm ${m.includes('front') ? 'in front of' : 'behind'} mid-foot` : 'Bar starts over mid-foot',
    dpre: (n, bad) => bad ? `Hips come up ~${n[0]} cm before the bar moves` : 'Hips and bar leave together',
    dshoot: (n, bad) => bad ? 'Hips shoot up before the chest' : 'Hips and chest rise together', dpath: (n, bad) => bad ? `Bar swings ~${n[0]} cm forward` : 'Bar stays close',
    darms: (n, bad) => bad ? `Arms bend: ${n[0]}°` : 'Arms stay long', dlock: (n, bad) => bad ? 'Lockout isn’t finished' : 'Full lockout', dback: (n, bad) => bad ? `Leans back ~${n[0]}° at the top` : 'Finishes tall',
    sdepth: (n, bad) => bad ? `Hips stop ~${n[0]} cm above the knees` : 'Good depth', sshoot: (n, bad) => bad ? `Chest tips ${n[0]}° as the hips shoot up` : 'Hips and chest rise together',
    sbar: (n, bad, m) => bad ? `Bar drifts ~${n[0]} cm ${m.includes('forward') ? 'forward' : 'back'}` : 'Bar stays over the feet', sheels: (n, bad) => bad ? `Heels lift ~${n[0]} cm` : 'Heels stay down',
    sknees: (n, bad) => bad ? 'Knees cave in' : 'Knees track out', sshift: (n, bad) => bad ? `Hips shift ~${n[0]} cm to one side` : 'Hips stay centered', selb: (n, bad) => bad ? `Elbows drop ~${n[0]} cm` : 'Elbows stay high' };
  const caption = f => { const n = (f.measure || '').match(/\d+(\.\d+)?/g) || [], t = CAP[f.id]?.(n, f.verdict !== 'good', f.measure || ''); return (t && !t.includes('undefined') ? t : f.title).replace(/(\d) cm/g, '$1\u00a0cm'); };
  /* Which part of the picture the arrow points at. */
  const SPOT = { ahead: 'sh', over: 'sh', rack: 'sh', sup: 'sh', dstart: 'sh', dback: 'sh', jtorso: 'sh', hips: 'hip', start: 'hip', extend: 'hip', dpre: 'hip', dshoot: 'hip', dlock: 'hip', sdepth: 'hip', depth: 'hip', sshoot: 'hip', sshift: 'hip', same: 'hip', dipline: 'hip', dip: 'hip', arms: 'el', darms: 'el', elbows: 'el', selb: 'el', knees: 'kn', sknees: 'kn', slock: 'kn', jknees: 'kn', sheels: 'he', feet: 'an', width: 'an', splitlen: 'an', close: 'bar', loop: 'bar', overfoot: 'bar', dmid: 'bar', dpath: 'bar', sbar: 'bar' };

  /* The suggested moments: three to five, with at least one of each kind the report has (fix, work on, nailed). After that, faults in the report's order,
     then the best habits. Moments too close together in time would feel stuck, so the extra ones are spread out. */
  const MAX = 8, sure = (a, b) => !!a.close - !!b.close || !!a.rough - !!b.rough || b.weight - a.weight, inTime = (a, b) => a.key - b.key || (a.verdict === 'good') - (b.verdict === 'good');
  function moments(rep) { const T = rep.S.ts, all = rep.findings.filter(f => !f.near), of = v => all.filter(f => f.verdict === v), bad = all.filter(f => f.verdict !== 'good'), good = of('good').sort(sure), out = [];
    const clash = (f, gap) => out.some(o => Math.abs(T[o.key]-T[f.key]) < gap || caption(o) === caption(f)), take = (list, max, gap) => { for (const f of list) if (out.length < max && !out.includes(f) && !clash(f, gap)) out.push(f); };
    for (const list of [of('fix'), of('watch'), good]) if (list.length) out.push(list.find(f => !clash(f, .2)) || list.find(f => !clash(f, .06)) || list[0]);
    take(bad, good.length ? 4 : 5, .2); const seen = new Set(out.map(f => f.phase)), fresh = good.filter(f => !seen.has(f.phase) && seen.add(f.phase)); take(fresh, Math.min(5, Math.max(4, out.length)), .25); take(good, 3, .25); take(good, 3, .12); take(bad, 3, .06); return out.sort(inTime); }
  const strengths = rep => { const T = rep.S.ts, out = []; for (const gap of [.3, .12]) for (const f of rep.findings.filter(f => f.verdict === 'good' && !f.near).sort(sure)) if (out.length < 4 && !out.includes(f) && !out.some(o => Math.abs(T[o.key]-T[f.key]) < gap || caption(o) === caption(f))) out.push(f); return out.sort(inTime); };
  /* Everything that can be shown, in the order it happens in the lift. Close calls are neither a strength nor a fault, so they stay out. */
  const choices = rep => rep.findings.filter(f => !f.near).sort(inTime);

  /* Every picture of the finished video: which moment of the source it shows and what is on top of it. */
  function timeline(rep, M) { const T = rep.S.ts, end = T[rep.S.n-1], P = rep.phases, out = [], first = T[M[0].key], begin = Math.max(0, first - 1.7); let s = begin;
    const play = (to, v, o = {}) => { const n = Math.max(1, Math.round((to-s)/v*FPS)), a = s; for (let k = 1; k <= n; k++) out.push({ s: a + (to-a)*k/n, u: k/FPS, ...o }); s = to; };
    for (let k = Math.round((1.5-(first-begin))*FPS); k > 0; k--) out.push({ s: begin });
    play(first, 1);
    M.forEach((f, m) => { const next = M[m+1], long = next && T[next.key]-T[f.key] < .15 ? 1.5 : PAUSE;      // two moments on the same picture: give the first one time to be read
      for (let k = 0; k < long*FPS; k++) out.push({ s, m, hold: k/FPS });
      if (M[m+1]) { const to = T[M[m+1].key], g = to-s; play(to, g > 4 ? Math.min(2.5, g/3.5) : clamp(g/1.05, .2, 1), { after: m }); }
      else { const to = Math.min(end, Math.max(s+.5, Math.min(s+2.4, T[P.at(-1).i]+.5))); play(to, clamp((to-s)/1, .3, 1), { after: m }); } });
    for (let k = 0; k < 4.5*FPS; k++) out.push({ s, card: k/FPS }); return out; }      // long enough to read the invitation and the address

  /* ---------- MP4 file (H.264, one video track, ready to stream) ---------- */
  function mp4(chunks, desc, color, sound) { const enc = new TextEncoder(), flat = a => { const n = a.reduce((t, x) => t + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
    const u32 = (...v) => { const o = new Uint8Array(v.length*4), d = new DataView(o.buffer); v.forEach((x, i) => d.setUint32(i*4, x >>> 0)); return o; }, u16 = (...v) => { const o = new Uint8Array(v.length*2), d = new DataView(o.buffer); v.forEach((x, i) => d.setUint16(i*2, x)); return o; }, str = s => enc.encode(s), box = (t, ...b) => { const c = flat(b); return flat([u32(c.length+8), str(t), c]); };
    const N = chunks.length, dur = N*1000, scale = FPS*1000, mat = u32(65536,0,0,0,65536,0,0,0,0x40000000), AR = 48000, adur = sound ? sound.length*1024 : 0, keys = chunks.map((c, i) => c.key ? i+1 : 0).filter(Boolean), mixed = chunks.some((c, i) => c.n !== i);
    const avc1 = box('avc1', u32(0), u16(0, 1), u32(0,0,0,0), u16(W, H), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', desc), box('colr', str('nclx'), u16(...color), new Uint8Array([color[3] ? 128 : 0])));
    // one second of pictures, then one second of sound, and so on
    const runs = { v: [], a: [] }, parts = []; let size = 0, ai = 0; const put = (k, list) => { if (!list.length) return; runs[k].push({ n: list.length, at: size }); for (const d of list) { parts.push(d); size += d.length; } };
    for (let i = 0; i < N; i += FPS) { put('v', chunks.slice(i, i+FPS).map(c => c.data)); if (sound) { const to = i+FPS >= N ? sound.length : Math.min(sound.length, Math.round((i/FPS+1)*AR/1024)); put('a', sound.slice(ai, to)); ai = to; } }
    const stsc = q => box('stsc', u32(0, q.length, ...q.flatMap((c, i) => [i+1, c.n, 1]))), stco = (q, at) => box('stco', u32(0, q.length, ...q.map(c => at+c.at))), stsz = l => box('stsz', u32(0, 0, l.length, ...l.map(d => d.length)));
    const trak = (id, w, h, vol, scale, dur, real, type, name, info, ...table) => box('trak', box('tkhd', u32(3,0,0,id,0,real,0,0), u16(0,0,vol,0), mat, u32(w*65536, h*65536)), box('mdia', box('mdhd', u32(0,0,0,scale,dur), u16(0x55c4,0)), box('hdlr', u32(0,0), str(type), new Uint8Array(12), str(name+'\0')), box('minf', info, box('dinf', box('dref', u32(0,1), box('url ', u32(1)))), box('stbl', ...table))));
    const esds = () => box('esds', u32(0), new Uint8Array([3,25,0,2,0, 4,17,0x40,0x15,0,6,0,0,1,0xf4,0,0,1,0xb5,0x80, 5,2,0x11,0x88, 6,1,2])), mp4a = () => box('stsd', u32(0,1), box('mp4a', u32(0), u16(0,1), u32(0,0), u16(1,16,0,0), u32(AR*65536), esds()));
    const moov = at => box('moov', box('mvhd', u32(0,0,0,scale,dur,0x10000), u16(0x100,0), u32(0,0), mat, new Uint8Array(24), u32(sound ? 3 : 2)),
      trak(1, W, H, 0, scale, dur, dur, 'vide', 'Video', box('vmhd', u32(1), new Uint8Array(8)), box('stsd', u32(0,1), avc1), box('stts', u32(0,1,N,1000)), ...(mixed ? [box('ctts', u32(0x1000000, N, ...chunks.flatMap((c, i) => [1, (c.n-i)*1000])))] : []), box('stss', u32(0, keys.length, ...keys)), stsc(runs.v), stsz(chunks.map(c => c.data)), stco(runs.v, at)),
      ...(sound ? [trak(2, 0, 0, 0x100, AR, adur, Math.round(adur/AR*scale), 'soun', 'Sound', box('smhd', u32(0,0)), mp4a(), box('stts', u32(0,1,sound.length,1024)), stsc(runs.a), stsz(sound), stco(runs.a, at))] : []));
    const head = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41')), at = head.length + moov(0).length + 8; return new Blob([head, moov(at), u32(size+8), str('mdat'), ...parts], { type: 'video/mp4' }); }

  /* A sound track built from ready-made pieces: silence, with an effect dropped in as each pause begins. */
  function soundTrack(O, M) { const un = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)), quiet = un(HighlightSounds.silence), track = Array(Math.floor(O.length/FPS*48000/1024)).fill(quiet);
    O.forEach((o, n) => { if (o.hold !== 0) return; const at = Math.max(0, Math.round(n/FPS*48000/1024) - 1); HighlightSounds[M[o.m].verdict].forEach((p, k) => { if (at+k < track.length) track[at+k] = un(p); }); }); return track; }

  async function encoderConfig() { if (!('VideoEncoder' in window)) return null;
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42e02a', 'avc1.640032']) for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) { const c = { codec, width: W, height: H, framerate: FPS, bitrate: 9e6, hardwareAcceleration, avc: { format: 'avc' } }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch {} } return null; }

  /* ---------- picture ---------- */
  function scene(rep, clip, M) { const S = rep.S, asp = clip.aspect ?? clip.asp, cam = S.cam, tracks = S.plates?.tracks || [], p0 = S.plates?.i0 || 0, best = tracks.length && !S.plates.rides ? [...tracks].sort((a, b) => a.filter(q => q.lost).length - b.filter(q => q.lost).length)[0] : null;
    const barAt = (j, i) => { const q = best ? best[clamp(j-p0, 0, best.length-1)] : S.F[j].barImg; return cam ? Camera.map(Camera.inv(cam[i]), Camera.map(cam[j], q)) : q; };
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const a = Math.max(0, M[0].key-15), z = Math.min(S.n-1, Math.max(M.at(-1).key, rep.phases.at(-1).i)), grow = (x, y, r, s) => { x0 = Math.min(x0, x-r); x1 = Math.max(x1, x+r); y0 = Math.min(y0, y-s); y1 = Math.max(y1, y+s); };
    for (let i = a; i <= z; i++) { for (const k of [0,11,12,15,16,23,24,27,28,31,32]) grow(S.P[i][k].x, S.P[i][k].y, .01, k ? .01 : .06); for (const t of tracks) { const q = t[clamp(i-p0, 0, t.length-1)]; if (q && !q.lost) grow(q.x, q.y, q.b*q.r, q.b); } }
    x0 = Math.max(0, x0); x1 = Math.min(asp, x1); y0 = Math.max(0, y0); y1 = Math.min(1, y1);      // the lifter and the plates stay in shot, with room for captions
    const R = W/H; let h = Math.min(1, (y1-y0)*1.45), w = h*R; if (w < (x1-x0)*1.04) w = (x1-x0)*1.04; w = Math.min(w, asp); h = Math.min(1, w/R);
    const k = W/w, bx = clamp((x0+x1)/2 - w/2, 0, asp-w), by = clamp((y0+y1)/2 - h*.52, 0, 1-h), oy = (H-h*k)/2, X = p => [(p.x-bx)*k, (p.y-by)*k + oy];
    const spots = M.map(f => { const i = f.key, P = S.P[i], I = S.I, h = f.hl || [], name = f.id.startsWith('level') ? 'bar' : f.id.startsWith('lock') ? 'el' : SPOT[f.id] || 'hip'; if (f.id === 'frontshin') return X(P[h[0]]); if (f.id === 'backknee') return X(P[h[1]]); if (name === 'bar') return X(best && rep.view === 'side' ? barAt(i, i) : S.F[i].barImg); const j = I[name], other = h.find(q => q === j || q === (j % 2 ? j+1 : j-1)); return X(P[other ?? j]); });
    return { S, asp, k, bx, by, oy, h, X, spots, barAt, M, rep }; }

  /* Puts a caption where it covers the lifter least, inside the area Instagram's own buttons leave free. */
  function place(c, V, spot, text, ids) { const [tx, ty] = spot || [W/2, H/2]; let size = 104, lines; for (; size >= 72; size -= 8) { c.font = `700 ${size}px "Barlow Condensed",Impact,sans-serif`; const wrap = lim => { const a = []; let l = ''; for (const q of text.split(' ')) { if (l && c.measureText(l + ' ' + q).width > lim) { a.push(l); l = q; } else l = l ? l + ' ' + q : q; } a.push(l); return a; }; lines = wrap(600); for (let lim = 580; lim > 200; lim -= 20) { const a = wrap(lim); if (a.length > lines.length) break; lines = a; }      // even line lengths, no stray last word
      if (lines.length < 4 && Math.max(...lines.map(l => c.measureText(l).width)) <= 640) break; }
    size = Math.max(72, size); const w = Math.max(300, ...lines.map(l => c.measureText(l).width)) + 72, h = lines.length*size*.98 + 104, pts = [], heads = [];
    for (const [i, z] of ids) { const P = V.S.P[i], at = p => { const q = V.X(p); return [tx+(q[0]-tx)*z, ty+(q[1]-ty)*z]; };
    const seg = (a, b) => { const A = at(P[a]), B = at(P[b]); for (let q = 0; q <= 1; q += .2) pts.push([A[0]+(B[0]-A[0])*q, A[1]+(B[1]-A[1])*q, 46]); }; for (const [a, b] of [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]]) seg(a, b); const n = at(P[0]); pts.push([n[0], n[1]-20, 150]); if (z > 1) heads.push(n); for (const j of [15, 16]) pts.push([...at(P[j]), 70]); }
    if (spot) pts.push([tx, ty, 120]); const per = 1/ids.length;
    let top = null; for (let y = 210; y <= 1480-h; y += 40) for (let x = 44; x <= W-44-w; x += 40) { if (y > 900 && x+w > 960) continue; let hit = 0; for (const [px, py, r] of pts) { const dx = Math.max(x-px, 0, px-x-w), dy = Math.max(y-py, 0, py-y-h); if (dx*dx+dy*dy < r*r) hit += r > 140 ? 14*per : r > 100 ? 6 : per; }
      const cx = clamp(tx, x, x+w), cy = clamp(ty, y, y+h), d = Math.hypot(tx-cx, ty-cy); if (spot) for (const [px, py] of heads) for (let q = 0; q < .9; q += .1) if (Math.hypot(cx+(tx-cx)*q-px, cy+(ty-cy)*q-py) < 105) { hit += 5; break; }
      const s = hit*120 + (spot ? Math.abs(d-230)*.9 : Math.abs(y-300)*.2 + x*.2); if (!top || s < top.s) top = { s, x, y }; }
    return { ...top, w, h, size, lines, text }; }

  function draw(c, held, V, o, i, places) { const u = 1, hold = o.hold, M = V.M, m = o.m ?? o.after, f = M[m]; let z = 1; if (hold != null) z = 1 + .1*ease(hold/.35); else if (o.after != null) z = 1 + .1*(1-ease(o.u/.35));
    const sp = m != null ? V.spots[m] : [W/2, H/2], zoom = p => [sp[0] + (p[0]-sp[0])*z, sp[1] + (p[1]-sp[1])*z];
    c.setTransform(1,0,0,1,0,0); c.globalAlpha = 1; c.fillStyle = '#0b1020'; c.fillRect(0,0,W,H); c.drawImage(held, sp[0]-sp[0]*z, sp[1]-sp[1]*z, W*z, H*z); c.lineCap = c.lineJoin = 'round';
    const line = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, j) => j ? c.lineTo(...p) : c.moveTo(...p)); c.stroke(); };
    const s0 = V.rep.phases[0].i, trail = []; if (o.card == null) { for (let j = s0; j <= i; j++) trail.push(zoom(V.X(V.barAt(j, i)))); if (trail.length > 1) { line(trail, 13, 'rgba(8,14,32,.5)'); line(trail, 7, '#fff'); } }
    if (hold != null) { const col = COL[f.verdict], P = V.S.P[i], h = f.hl || []; if (f.id === 'dpre' && f.verdict !== 'good') { const cam = V.S.cam, j = V.S.I.hip, here = k => { const p = V.S.P[k][j]; return cam ? Camera.map(Camera.inv(cam[i]), Camera.map(cam[k], p)) : p; }; let low = i; for (let k = f.i0; k < i; k++) if (here(k).y > here(low).y) low = k;
        const A = zoom(V.X(here(low))), y = A[1], x = sp[0]-74, g = ease((hold-.1)/.3); c.setLineDash([16, 12]); line([[sp[0]-130, y], [sp[0]+30, y]], 6, '#fff'); c.setLineDash([]); if (y-sp[1] > 12) { const e = y+(sp[1]-y)*g; line([[x, y], [x, e]], 20, '#0b1020'); line([[x, y], [x, e]], 9, '#fff'); line([[x-24, e], [x+24, e]], 9, '#fff'); } }
      if (h.length > 1) { const q = h.map(j => zoom(V.X(P[j]))); line(q, 20, 'rgba(8,14,32,.55)'); line(q, 12, col); for (const p of q) { c.fillStyle = col; c.beginPath(); c.arc(p[0], p[1], 14, 0, 7); c.fill(); } } else if (f.kind === 'path' && trail.length > 1) line(trail.slice(Math.max(0, f.i0-s0)), 12, col); }
    if (m != null && (hold != null || o.u < LINGER)) { const col = COL[f.verdict], b = places[m], inn = hold != null ? ease(hold/.2) : 1, out = hold != null ? 1 : clamp((LINGER-o.u)/.2, 0, 1);
      if (hold != null) { const g = ease((hold-.08)/.25), from = [clamp(sp[0], b.x+40, b.x+b.w-40), clamp(sp[1], b.y+40, b.y+b.h-40)]; if (sp[1] < b.y) from[1] = b.y; else if (sp[1] > b.y+b.h) from[1] = b.y+b.h; else from[0] = sp[0] < b.x ? b.x : b.x+b.w;
        const dx = sp[0]-from[0], dy = sp[1]-from[1], d = Math.hypot(dx, dy) || 1, gap = 46, end = [from[0]+dx*(1-gap/d), from[1]+dy*(1-gap/d)], mid = [(from[0]+end[0])/2 - dy*.16, (from[1]+end[1])/2 + dx*.16];
        if (d > gap+30 && g > .02) { const q = t => [(1-t)**2*from[0] + 2*t*(1-t)*mid[0] + t*t*end[0], (1-t)**2*from[1] + 2*t*(1-t)*mid[1] + t*t*end[1]], pts = Array.from({ length: 25 }, (_, j) => q(j/24*g)), tip = pts.at(-1), ang = Math.atan2(tip[1]-pts[20][1], tip[0]-pts[20][0]), head = Math.min(54, d*.35), wing = s => [tip[0]-head*Math.cos(ang+s*.55), tip[1]-head*Math.sin(ang+s*.55)];
          for (const [w, k] of [[28, '#0b1020'], [15, col]]) { line(pts, w, k); line([wing(1), tip, wing(-1)], w, k); } }
        const r = 30 + 16*ease(hold/.6); c.strokeStyle = '#0b1020'; c.lineWidth = 14; c.beginPath(); c.arc(sp[0], sp[1], r, 0, 7); c.stroke(); c.strokeStyle = col; c.lineWidth = 8; c.stroke(); }
      c.save(); c.globalAlpha = out*inn; const k = .88 + .12*inn; c.translate(b.x+b.w/2, b.y+b.h/2); c.scale(k, k); c.translate(-b.w/2, -b.h/2); c.fillStyle = '#0b1020'; c.beginPath(); c.roundRect(0, 0, b.w, b.h, 18); c.fill(); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = col; c.font = '600 42px Barlow,system-ui,sans-serif'; c.fillText(TAG[f.verdict], 36, 60); c.fillStyle = '#fff'; c.font = `700 ${b.size}px "Barlow Condensed",Impact,sans-serif`; b.lines.forEach((l, j) => c.fillText(l, 36, 72 + b.size*(.84 + j*.98))); c.restore(); }
    return u; }

  // The credit, in the same place on every frame: a quiet "Made with", then the account name large. Captions end at 1480, and Instagram covers roughly the last 340 px.
  function mark(c) { const A = ['Made with', '500 42px Barlow,system-ui,sans-serif', '#fff'], B = ['@tillylift', '700 84px "Barlow Condensed",Impact,sans-serif', '#ffd23f'], gap = 18; c.save(); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    const w = [A, B].map(q => { c.font = q[1]; return c.measureText(q[0]).width; }); let x = (W-w[0]-gap-w[1])/2;
    for (const [k, q] of [A, B].entries()) { c.font = q[1]; c.shadowColor = 'rgba(0,0,0,.8)'; c.shadowBlur = 18; c.shadowOffsetY = 2; c.fillStyle = q[2]; c.fillText(q[0], x, 1562); x += w[k]+gap; } c.restore(); }
  function titles(c, V, o, n) { const r = V.rep, good = r.findings.filter(f => f.verdict === 'good').length, top = r.findings.find(f => f.verdict !== 'good' && V.M.includes(f));
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const a = o.card == null && o.m == null && o.after == null ? Math.min(ease(n/FPS/.3), clamp((1.4-n/FPS)/.25, 0, 1)) : 0;
    if (o.card == null) { if (a > 0) { const b = V.title; c.save(); c.globalAlpha = a; c.fillStyle = '#1146c4'; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 18); c.fill(); c.fillStyle = '#fff'; c.font = '500 42px Barlow,system-ui,sans-serif'; c.fillText('Technique check', b.x+36, b.y+64); c.font = `700 ${b.size}px "Barlow Condensed",Impact,sans-serif`; b.lines.forEach((l, j) => c.fillText(l, b.x+36, b.y + 76 + b.size*(.84 + j*.98))); c.restore(); } return; }
    /* The last screen speaks to whoever is watching: this lift's score, then what the app would do for theirs. Every claim must stay true of the live app.
       It runs in the browser, so it says "no download" and never mentions an app store. Parts arrive one after another and then hold still. */
    const all = top || good === r.findings.length, big = '"Barlow Condensed",Impact,sans-serif', body = 'Barlow,system-ui,sans-serif', part = (at, f) => { const p = ease(clamp((o.card-at)/.3, 0, 1)); if (p <= 0) return; c.save(); c.globalAlpha = p; c.translate(0, 26*(1-p)); f(); c.restore(); };
    c.save(); c.globalAlpha = .95*ease(o.card/.3); c.fillStyle = '#1146c4'; c.fillRect(0, 0, W, H); c.restore();
    part(.1, () => { c.fillStyle = '#fff'; c.font = `600 46px ${body}`; let t = r.name; while (c.measureText(t).width > W-160) t = t.slice(0, -2); c.fillText(t, 80, 330);
const n = all ? `${good}/${r.findings.length}` : String(V.M.length), words = all ? ['checks', 'look good'] : [V.M.length === 1 ? 'thing' : 'things', 'done well'];
      c.fillStyle = all ? '#ffd23f' : COL.good; c.font = `700 170px ${big}`; const w = c.measureText(n).width; c.fillText(n, 76, 490); c.fillStyle = '#fff'; c.font = `600 46px ${body}`; words.forEach((l, k) => c.fillText(l, 76+w+28, 436 + k*54)); });      // only strengths were picked, so the score stays out of it
    part(.45, () => { c.fillStyle = '#fff'; c.font = `700 156px ${big}`; (all ? ['What would', 'your lift score?'] : ['How good is', 'your lift?']).forEach((l, k) => c.fillText(l, 76, 690 + k*146)); });
    ['Snatch, clean, jerk, deadlift and squat', 'Film it on your phone, from any angle', 'See your bar path and bar speed', 'Know what to fix, and the drill to fix it'].forEach((l, k) => part(.8 + k*.18, () => { const y = 936 + k*70; c.strokeStyle = '#ffd23f'; c.lineWidth = 9; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(84, y-16); c.lineTo(98, y-2); c.lineTo(124, y-32); c.stroke(); c.fillStyle = '#fff'; c.font = `500 46px ${body}`; c.fillText(l, 150, y); }));
    part(1.5, () => { c.fillStyle = '#ffd23f'; c.beginPath(); c.roundRect(76, 1196, W-152, 214, 28); c.fill(); c.fillStyle = '#0b1020'; c.textAlign = 'center'; c.font = `700 84px ${big}`; c.fillText('Try it free. No download.', W/2, 1292); c.font = `600 50px ${body}`; c.fillText(SITE, W/2, 1368); }); }

  const canvas = () => Object.assign(document.createElement('canvas'), { width: W, height: H }), nap = ms => new Promise(r => setTimeout(r, ms));
  async function make({ file, clip, rep, pick, sound = false, alive = () => {}, on = () => {} }) { const cfg = await encoderConfig(); if (!cfg) throw new Error('noencoder'); const M = pick ? choices(rep).filter(f => pick.includes(f)) : moments(rep); if (!M.length) throw new Error('nothing');
    await Promise.all(['700 90px "Barlow Condensed"', '600 40px Barlow', '500 40px Barlow'].map(f => document.fonts.load(f).catch(() => {})));
    const O = timeline(rep, M), V = scene(rep, clip, M), T = clip.frames.map(f => f.t), base = T[0], out = canvas(), c = out.getContext('2d', { alpha: false }), chunks = []; let desc = null, color = [1, 1, 1, 0], err = null, n = 0;
    const enc = new VideoEncoder({ error: e => { err = e; }, output: (k, meta) => { const d = new Uint8Array(k.byteLength); k.copyTo(d); chunks.push({ data: d, key: k.type === 'key', n: Math.round(k.timestamp*FPS/1e6) }); const q = meta?.decoderConfig; if (q?.description && !desc) { desc = ArrayBuffer.isView(q.description) ? new Uint8Array(q.description.buffer, q.description.byteOffset, q.description.byteLength).slice() : new Uint8Array(q.description).slice(); const s = q.colorSpace || {}; color = [{ bt709: 1, bt470bg: 5, smpte170m: 6 }[s.primaries] || 1, { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }[s.transfer] || 1, { bt709: 1, bt470bg: 5, smpte170m: 6 }[s.matrix] || 1, s.fullRange ? 1 : 0]; } } }); enc.configure(cfg);
    const near = s => { let a = 0, b = T.length-1; s += base; while (a < b) { const q = (a+b) >> 1; if (T[q] < s-1e-4) a = q+1; else b = q; } return a && s-T[a-1] < T[a]-s ? a-1 : a; };
    const during = m => [[M[m].key, 1], [M[m].key, 1.1], ...O.filter((o, k) => o.after === m && o.u < LINGER && k % 4 === 0).map(o => [near(o.s), 1])], places = M.map((f, m) => place(c, V, V.spots[m], caption(f), during(m)));
    V.title = place(c, V, null, rep.name, O.slice(0, 1.4*FPS).filter((o, k) => k % 6 === 0).map(o => [near(o.s), 1]));
    const shoot = async held => { const o = O[n]; draw(c, held, V, o, near(o.s), places); titles(c, V, o, n); mark(c); const f = new VideoFrame(out, { timestamp: Math.round(n*1e6/FPS), duration: Math.round(1e6/FPS) }); enc.encode(f, { keyFrame: n % FPS === 0 }); f.close(); n++; while (enc.encodeQueueSize > 4) { alive(); if (err) throw err; await nap(3); } if (err) throw err; alive(); if (n % 6 === 0) { on(n/O.length); await nap(0); } };
    const lay = (q, paint) => { q.setTransform(1,0,0,1,0,0); q.fillStyle = '#0b1020'; q.fillRect(0,0,W,H); q.save(); q.beginPath(); q.rect(0, V.oy, W, V.h*V.k); q.clip(); q.translate(-V.bx*V.k, V.oy-V.by*V.k); paint(q, V.asp*V.k, V.k); q.restore(); };
    try { let done = false; const src = await FastVideo.open(file).catch(() => null);
      if (src) { const wait = [], pool = []; let last = null, ended = false, fail = null;      // full-quality frames straight from the original file
        const job = FastVideo.run(src, base+O[0].s-.1, base+O.at(-1).s+.06, { alive, ready: async () => { while (wait.length > 3 && !fail) { alive(); await nap(3); } if (fail) throw fail; }, onFrame: (t, f) => { const cv = pool.pop() || canvas(); lay(cv.getContext('2d', { alpha: false }), (q, w, h) => FastVideo.paint(q, f, src.rot, w, h)); wait.push({ t: t-base, cv }); } }).catch(e => { fail ??= e; }).finally(() => { ended = true; });
        try { while (n < O.length) { alive(); if (fail && !wait.length) throw fail; const s = O[n].s; while (wait.length && (!last || wait[0].t <= s+.004)) { if (last) pool.push(last.cv); last = wait.shift(); } if (last && (wait.length || ended)) await shoot(last.cv); else if (ended) throw new Error('noframes'); else await nap(3); } done = true; } catch (e) { fail ??= e; if (e.message === 'stop' || err || (n && e.message !== 'stall')) throw e; console.warn('using stored frames', e); } finally { fail ??= new Error('over'); await job; } }
      if (!done) { const held = canvas(), q = held.getContext('2d', { alpha: false }); let was = -1; while (n < O.length) { const i = near(O[n].s); if (i !== was) { await clip.ready(i); lay(q, (c, w, h) => clip.draw(c, i, 0, 0, w, h)); was = i; } await shoot(held); } }
      await enc.flush(); if (err) throw err; } finally { if (enc.state !== 'closed') enc.close(); }
    if (!desc || chunks.length !== O.length) throw new Error('encode'); return { file: new File([mp4(chunks, desc, color, sound ? soundTrack(O, M) : null)], 'tilly-lift-highlight.mp4', { type: 'video/mp4' }), seconds: O.length/FPS, moments: M.map(caption) }; }
  return { make, moments, strengths, choices, caption, TAG, MAX, supported: async () => !!(await encoderConfig()) };
})();
