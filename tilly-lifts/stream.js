/* Runs the whole analysis as a stream. Reading, body tracking and plate tracking overlap, each in its own thread,
   and the page gets an updated report every few frames, so a tip can be shown as soon as it is settled.
   RULE: the same video must always give the same report. Work overlaps, but no choice may depend on how fast anything finished:
   which frames are tracked, when the plan is made and what the plate tracker is given are all fixed by frame number alone. page-tests/det.py checks this. */
const LiftStream = (() => {
  const GAP = 1/31, wait = ms => new Promise(r => setTimeout(r, ms));
  const once = (el, ok, ms = 8000) => new Promise((r, j) => { const t = setTimeout(() => { off(); j(new Error('timeout')); }, ms), y = () => { off(); r(); }, n = () => { off(); j(new Error('decode')); }, off = () => { clearTimeout(t); el.removeEventListener(ok, y); el.removeEventListener('error', n); }; el.addEventListener(ok, y); el.addEventListener('error', n); });
  async function seek(v, t) { if (!isFinite(v.duration)) throw new Error('decode');      // the player has no video open
    t = Math.max(0, Math.min(t, v.duration-.02)); if (Math.abs(v.currentTime-t) < .001) return; const p = once(v, 'seeked'); v.currentTime = t; await p; }
  async function reopen(v) { const u = v.src || v.dataset.src; const p = once(v, 'loadeddata', 10000); v.src = u; v.load(); await p; }
  /* Plan B for reading: step through the clip at fixed times. Playing it is quicker but drops different frames each time, so that is only the last resort. */
  async function playThrough(v, a, b, rate, gap, alive, onFrame) { let last = -1, stuck = false, k = 0;
    for (let tries = 0; ;) { try { for (let t; (t = a + k*gap) <= b; k++) { alive(); await seek(v, t); last = t; onFrame(t, v); } return; }
      catch (e) { if (e.message === 'stop') throw e; console.warn('stepping failed at', (a + k*gap).toFixed(2), e.message); if (tries++ < 3) { await wait(300*tries); await reopen(v).catch(() => {}); continue; } if (!v.requestVideoFrameCallback) throw e; break; } }      // phones sometimes take the player away for a moment: open the file again and carry on from the same frame
    { v.playbackRate = rate; await new Promise((res, rej) => { let beat = performance.now(), end = false; const fin = (f, x) => { if (end) return; end = true; clearInterval(w); v.pause(); f(x); };
        const w = setInterval(() => { try { alive(); } catch (e) { return fin(rej, e); } if (v.ended) fin(res); else if (performance.now()-beat > 4000) { stuck = true; fin(res); } }, 200);
        const cb = (_, m) => { if (end) return; beat = performance.now(); const t = m.mediaTime; if (t >= a-.02 && (last < 0 || t-last >= gap*.8)) { last = t; onFrame(t, v); } if (t >= b) fin(res); else v.requestVideoFrameCallback(cb); };
        v.requestVideoFrameCallback(cb); v.play().catch(() => { stuck = true; fin(res); }); }); v.playbackRate = 1; }
    if (stuck) for (let t = last < 0 ? a : last+gap; t <= b; t += gap) { alive(); await seek(v, t); onFrame(t, v); await wait(0); } }

  /* A camera cut: most of the picture changes at once and nothing lines up any more. Panning with the lifter changes a lot too, but still lines up. */
  function cut(p, q) { const n = p.length; let d = 0, mp = 0, mq = 0; for (let i = 0; i < n; i++) { d += Math.abs(p[i]-q[i]) > 25; mp += p[i]/n; mq += q[i]/n; } if (d < n*.5) return false; let c = 0, x = 0, y = 0; for (let i = 0; i < n; i++) { const u = p[i]-mp, v = q[i]-mq; c += u*v; x += u*u; y += v*v; } return c/Math.sqrt(x*y+1e-9) < .3; }
  /* The part where the hands get above mid-trunk, plus the pull before it. Walking in and out is dropped. Never across a camera cut: clips joined together are separate lifts. */
  function trim(co, a, b) { const part = [0]; for (let i = 1; i < co.length; i++) part[i] = part[i-1] + cut(co[i-1].small, co[i].small); const m = (l, i, j) => (l[i].y+l[j].y)/2, up = co.map((f, i) => ({ ...f, i })).filter(f => f.lm && m(f.lm,15,16) < m(f.lm,23,24) - .55*(m(f.lm,23,24)-m(f.lm,11,12))); if (!up.length) return null;
    let g = [up[0]], best = g; for (let i = 1; i < up.length; i++) { if (up[i].t-up[i-1].t > 4 || part[up[i].i] !== part[up[i-1].i]) g = []; g.push(up[i]); if (g.length > best.length) best = g; }
    if (best.at(-1).t-best[0].t < 1.1) return null;      // hands went up for a moment only (fixing hair, reaching for a rack): not enough to tell which part is the lift
    const k = part[best[0].i], mine = co.filter((_, i) => part[i] === k), lo = k ? mine[0].t : a, hi = k < part.at(-1) ? mine.at(-1).t : b, before = co[best[0].i-1]?.t ?? a, after = co[best.at(-1).i+1]?.t ?? b; const r = [Math.max(lo, before-2.6), Math.min(hi, after+.4)]; r.joined = part.at(-1) > 0; return r; }

  async function run({ file, video, a, b, pose, alive, on, joined = false }) {
    const outside = alive; let dead = false; alive = () => { outside(); if (dead) throw new Error('stop'); };      // once this run is over, its reader stops too
    const vw = video.videoWidth || video.dataset.w*1, vh = video.videoHeight || video.dataset.h*1, s = Math.min(1, 720/Math.max(vw, vh)), W = Math.round(vw*s), H = Math.round(vh*s), asp = W/H, time = { start: performance.now() };
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { alpha: false, willReadFrequently: true }), tw = Math.round(W/8), th = Math.round(H/8), tc = Object.assign(document.createElement('canvas'), { width: tw, height: th }).getContext('2d', { willReadFrequently: true });
    let V = await FastVideo.open(file); Plates.load(); let jobs = 0;
    // The preview holds one of the phone's few video decoders. Hand it back while the fast reader works, and restore it afterwards.
    const url = video.src || video.dataset.src; Object.assign(video.dataset, { src: url, w: vw, h: vh }); if (V) { video.removeAttribute('src'); video.load(); }
    const tiny = () => { tc.drawImage(cv, 0, 0, tw, th); return Plates.toGray(tc.getImageData(0, 0, tw, th).data, tw*th); };
    const snap = (t, src) => { V && src !== video ? FastVideo.paint(c, src, V.rot, W, H) : c.drawImage(src, 0, 0, W, H); jobs++; return { t, blob: picture() }; };
    const picture = () => { const p = new Promise((r, j) => cv.toBlob(x => { jobs--; x ? r(x) : j(new Error('memory')); }, 'image/jpeg', .82)); p.catch(() => {}); return p; };      // no picture back means the phone is out of memory
    const ready = async () => { while (jobs > 6) { await wait(3); alive(); } };
    const read = async (a, b, { keys, rate, gap }, onFrame) => { let last = -1; const take = (t, src) => { if (last >= 0 && t-last < gap*.8) return; last = t; onFrame(t, src); };
      /* Edited and shared clips can have a frame missing, and a strict decoder then refuses everything up to the next self-contained frame.
         Try once more (phones also fail for a moment), then carry on from that next frame. What has been read is never thrown away. */
      let from = a, fails = 0; while (V) { const was = last; try { await FastVideo.run(V, Math.max(from, last < 0 ? a : last+gap*.8), b, { keys, alive, ready, onFrame: take }); if (last >= 0) return; }
        catch (e) { if (e.message === 'stop' || e.message === 'memory') throw e; console.warn('fast read failed after', last.toFixed(2), e.message); if (e.message !== 'stall') { fails = last > was ? 1 : fails+1; await wait(400); alive();
            if (fails === 1) continue;
            if (last >= 0 && fails < 5) { const k = V.S.find(x => x.key && x.t > Math.max(from, last) + 1e-3), t = k ? k.t : b; lost.push([last, Math.min(t, b)]); if (t >= b) return; from = t; continue; } } }
        V = await FastVideo.soft(V); fails = 0; }
      try { if (!video.getAttribute('src')) await reopen(video); await playThrough(video, last < 0 ? a : last+gap, b, rate, gap, alive, take); }
      catch (e) { if (e.message === 'stop' || e.message === 'memory' || last < a+2) throw e; console.warn('reading stopped early at', last.toFixed(2), e.message); lost.push([last, b]); } };
    let lost = [];

    /* 1. Find the lift. Self-contained frames come about once a second and cost almost nothing to read. */
    const clock = t => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2, '0')}`;
    // on.check(id, text): reported only when the app has actually seen it, and corrected if the whole lift shows otherwise
    let said = ''; const first = l => l === 'jerk' ? 'Jerk from the shoulders detected' : l.includes('squat') ? 'First squat rep seen' : l === 'deadlift' ? 'Bar lifted off the floor' : 'Pull detected';
    if (b-a > 6) { on.status('Finding the lift', .02); await pose.detect(null); const look = async keys => { const co = []; await read(a, b, { keys, rate: 4, gap: keys ? .25 : .3 }, (t, src) => { const f = snap(t, src); f.small = tiny(); co.push(f); }); if (keys && V && co.some((f, i) => i && (f.t-co[i-1].t > 1.6 || cut(co[i-1].small, f.small)))) return null;      // too far apart, or a camera cut that needs pinning down
        for (let i = 0; i < co.length; i++) { alive(); co[i].lm = (await pose.detect(await co[i].blob, i ? (co[i].t-co[i-1].t)*1000 : 33)).out?.lm; on.status('Finding the lift', .02+.1*i/co.length); } return trim(co, a, b); };
      const r = (V && await look(true).catch(e => { if (e.message === 'stop') throw e; return null; })) || await look(false); joined ||= !!r?.joined; [a, b] = r || [a, Math.min(b, a+40)]; on.check('find', r ? `Lift found between ${clock(a)} and ${clock(b)}` : 'Checking your whole clip'); } else on.check('find', 'Using the part you picked');
    await pose.detect(null); time.found = performance.now();      // so picking the part by hand and letting the app find it start the tracker the same way

    /* 2. Read the lift. Runs alongside everything below. */
    const fs = [], lm = [], w = [], held = [], gap = Math.max(GAP, (b-a)/420), expect = Math.max(1, Math.round((b-a)/Math.max(gap, 1/30))); let ended = false, broke = null, cutAt = 0;
    const reading = read(a, b, { rate: .8, gap }, (t, src) => { if (cutAt) return; const f = snap(t, src); f.small = tiny();
      // Second guard against joined clips (a part picked by hand, or a cut the first look missed): stop at the cut, or start over after it if it comes too early to hold a lift.
      if (fs.length && cut(fs.at(-1).small, f.small)) { cutAt = t; if (t-a < 2.5 && b-t > 1.5) broke = Object.assign(new Error('cut'), { at: t }); return; }
      fs.push(f); }).catch(e => { broke = e; }).finally(() => { if (cutAt) { b = cutAt; joined = true; } ended = true; time.read = performance.now(); });
    const moved = (i, j) => { const p = fs[i].small, q = fs[j].small; let n = 0; for (let k = 0; k < p.length; k++) if (Math.abs(p[k]-q[k]) > 12) n++; return n > p.length*.002; };

    // Still = nothing changes in the picture, or hands and hips have barely moved against the feet lately (works when the phone itself is moving).
    const spot = i => { const l = lm[i]; if (!l) return null; const f = (l[27].y+l[28].y)/2, g = (l[27].x+l[28].x)/2; return [[15,16],[23,24],[11,12]].map(([p, q]) => [((l[p].x+l[q].x)/2-g)*asp, (l[p].y+l[q].y)/2-f]); };
    const resting = k => { if (k < 6) return false; let j = k; while (j > 0 && fs[k].t-fs[j].t < .16) j--; const A = spot(k), B = spot(j); if (!A || !B) return false; const dt = fs[k].t-fs[j].t; return dt > .12 && A.every((p, k) => Math.hypot(p[0]-B[k][0], p[1]-B[k][1])/dt < .05); };
    /* 3. Track the body: every frame while something moves, every 4th while the lifter is still. Two frames may be in the works at once, so each choice looks at the last-but-one frame sent, which is always back by then. */
    let sent = -1, prior = -1, done = -1, flying = 0, spent = 0, count = 0, poke = () => {}; const nudge = () => new Promise(r => { poke = r; setTimeout(r, 30); });
    const fill = (p, k) => { for (let q = p+1; q < k; q++) { const m = (q-p)/(k-p), mix = (A, B, z) => A && B ? A.map((o, j) => z ? { x: o.x+(B[j].x-o.x)*m, y: o.y+(B[j].y-o.y)*m, z: o.z+(B[j].z-o.z)*m } : { x: o.x+(B[j].x-o.x)*m, y: o.y+(B[j].y-o.y)*m, v: Math.min(o.v, B[j].v) }) : null; lm[q] = mix(lm[p], lm[k]); w[q] = mix(w[p], w[k], true); } };
    const tracking = (async () => { let chain = Promise.resolve(); for (;;) { alive(); if (broke) throw broke; if (flying > 1) { await nudge(); continue; }
        const rest = resting(prior); let i = -1, calm = true; for (let j = sent+1; j < fs.length; j++) { const go = sent < 0 || j-sent >= 4 || (ended && j === fs.length-1); calm = sent >= 0 && (rest || !moved(sent, j)); if (go || !calm) { i = j; break; } }
        if (i < 0) { if (ended && sent >= fs.length-1) break; await nudge(); continue; }
        const from = sent, quiet = sent >= 0 && (rest || !moved(sent, i)); for (let q = from+1; q <= i; q++) held[q] = quiet && (q < i || !rest); prior = from; sent = i; flying++;
        const got = pose.detect(await fs[i].blob, from < 0 ? 33 : (fs[i].t-fs[from].t)*1000);
        chain = chain.then(() => got).then(({ out, ms }) => { lm[i] = out?.lm ?? null; w[i] = out?.w ?? null; if (from >= 0) fill(from, i); done = i; flying--; spent += ms; count++; poke(); wake(); }); chain.catch(e => { broke = e; poke(); wake(); }); }
      await chain; time.pose = performance.now(); })();

    /* 4. Follow the plates and work out tips on everything seen so far. */
    let wake = () => {}; const news = () => new Promise(r => { wake = r; setTimeout(r, 60); }), frames = n => Array.from({ length: n }, (_, i) => ({ t: fs[i].t-fs[0].t, lm: lm[i], w: w[i] }));
    let over = false, fault = null; tracking.then(() => { over = true; wake(); }, e => { fault = e; over = true; wake(); });
    let bg = null, plan = null, pushed = 0, cam = [], feet = [], tracks = null, lastPlan = 0, lastN = 0, rep = null, S = null, sN = 0, plateFault = false;
    const clip = { frames: fs, W, H, asp }; on.clip(clip);
    let mark = '', quiet = 0, plateQuiet = 0, plateMark = -1, tick = performance.now();      // nothing may wait forever: count the time without progress while the page is showing
    try { for (;;) { alive(); if (fault) throw fault; const all = over && ended, n = all ? fs.length : done+1;
        { const t = performance.now(), dt = document.hidden ? 0 : Math.min(250, t-tick), m = [fs.length, done, cam.length, pushed, over, ended].join(); tick = t; quiet = m === mark ? quiet+dt : 0; mark = m; if (quiet > 60000) throw new Error('stall');
          plateQuiet = pushed > cam.length && cam.length === plateMark ? plateQuiet+dt : 0; plateMark = cam.length; if (plateQuiet > 15000 && !plateFault) { console.warn('plates stalled'); plateFault = true; } }
        if (all && n < 12 && !plan) throw new Error(n ? 'nolifter' : 'stall');
        const now = n ? fs[n-1].t-fs[0].t : 0, past = rep && now > (rep.due.catch ?? 0); on.status(!plan ? 'Watching for the bar to move' : plan.lift === 'jerk' || rep?.lift === 'cj' ? 'Checking the jerk' : Lift.STRENGTH.has(rep?.lift || plan.lift) ? 'Checking your reps' : !past ? 'Checking the pull and catch' : rep.lift === 'snatch' ? 'Checking the recovery' : 'Checking what comes after the clean', .12+.86*Math.min(1, Math.max(0, done)/expect));
        if (!plan) { const span = k => fs[k-1].t-fs[0].t, look = k => { let p = null; try { p = Lift.plan(frames(k), asp); } catch (e) { if (k === n && all) throw e; } return p; };
          for (let k = lastPlan ? lastPlan+5 : 12; !plan && k <= n; k += 5) { lastPlan = k; if (span(k) <= 1) continue; let p = null; try { p = Lift.plan(frames(k), asp); } catch { } if (p && p.ready <= span(k)) { plan = p; sN = k; } }      // at 12, 17, 22... frames, however many have arrived
          if (!plan && all) { plan = look(n); sN = n; } if (!plan) { await news(); continue; }
          { const p = plan; S = p.S; time.plan = performance.now(); said = p.lift; on.check('pull', first(said)); on.check('view', `Filmed from ${({ side: 'the side', front: 'the front', back: 'behind' })[S.view] || 'a ' + S.view}`); bg = await Plates.background({ W, H, plan: { still: p.still, c: p.c, rad: p.rad, rides: p.rides } }); } }
        // Hand positions are smoothed over later frames too, so they're worked out in steps of six frames and never from "whatever is in so far".
        for (let more = true; more;) { const upto = all && sN === n ? n : sN-4; while (pushed < upto && !plateFault) { const i = pushed++, p = S.P[i], X = p.map(q => q.x), Y = p.map(q => q.y), still = held[i] && !plan.still.includes(i) && i !== 0;
          bg.push(still ? null : await fs[i].blob, { l: { x: p[plan.grip[0]].x, y: p[plan.grip[0]].y }, r: { x: p[plan.grip[1]].x, y: p[plan.grip[1]].y }, f: [29, 30].map(k => ({ x: p[k].x, y: p[k].y })) }, [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]).then(o => { cam.push(o.cam); feet.push(o.feet); if (o.tr) { if (!tracks) on.check('plates', o.tr.length > 1 ? 'Both plates found' : o.tr.length ? 'One plate found' : 'No plates found, using her hands instead'.replace('her', 'your')); tracks ??= o.tr.map(() => []); o.tr.forEach((q, k) => tracks[k].push(q)); } wake(); }, e => { console.warn('plates', e); plateFault = true; wake(); }); }
          const k = sN+6 <= n ? sN+6 : all ? n : sN; more = k > sN; if (more) { S = Lift.prepare(frames(k), asp); sN = k; } }
        const m = plateFault ? n : Math.min(cam.length, n), finish = all && (plateFault || cam.length >= n);
        if (finish || (m-lastN >= 6 && m > plan.still.at(-1)+12)) { lastN = m; const found = plateFault ? null : { cam: cam.slice(0, m), feet: feet.slice(0, m), hpx: H, rides: plan.rides, i0: plan.still.at(-1), tracks: (tracks || []).map(t => t.slice(0, m-plan.still.at(-1))) };
          let lift = null; try { lift = Lift.detect(Lift.prepare(frames(m), asp)); } catch { if (finish) lift = plan.lift; }
          if (lift) try { const r = Lift.analyze(frames(m), asp, { found, lift }); rep = r; if (first(lift) !== first(said)) { said = lift; on.check('pull', first(said)); } } catch (e) { if (finish) throw e; }
          if (finish && tracks?.length && !rep.S.ruler) on.check('plates', 'Plates weren’t clear enough to measure from');
          if (finish) { time.end = performance.now(); { const m = lost.filter(([p, q]) => q-p > .3 && p < b+1 && q > a).sort((p, q) => p[0]-q[0])[0]; if (m) rep.warn.unshift(`I couldn’t read all of this video. It may be damaged from about ${clock(m[0])} to ${clock(Math.ceil(m[1]))}, so I skipped that part.`);
            if (joined) rep.warn.unshift(`The picture changes completely partway through this video, as if two clips were joined. I only checked ${clock(a)} to ${clock(b)}. To check another lift, trim to just that part.`); } rep.time = { total: (time.end-time.start)/1000, find: (time.found-time.start)/1000, read: (time.read-time.found)/1000, pose: (time.pose-time.found)/1000, each: spent/count, tracked: count, frames: n, fast: !!V, threads: pose.thread && bg.thread }; on.done(rep); return rep; }
          if (rep) on.update(rep, fs[m-1].t-fs[0].t); }
        await news(); }
    } finally { bg?.close(); over = dead = true; } }
  return { run: async o => { const v = o.video, u = v.src; let from = o.a; try { for (let n = 0; ; n++) try { return await run({ ...o, a: from, joined: n > 0 }); } catch (e) { if (e.message !== 'cut' || n > 5) throw e; from = e.at; } } finally { if (!v.getAttribute('src') || v.error) { v.src = u; v.load(); v.addEventListener('loadedmetadata', () => { v.currentTime = o.a + .05; }, { once: true }); } } } };
})();
