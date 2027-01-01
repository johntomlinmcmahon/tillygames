/* Reads frames straight out of an MP4 or MOV file with the phone's own video decoder (WebCodecs), much faster than playing it.
   Anything unusual (odd container, codec the phone can't decode this way) returns null and the page falls back to playback. */
const FastVideo = (() => {
  const u32 = (d, o) => d.getUint32(o), s4 = (d, o) => String.fromCharCode(d.getUint8(o), d.getUint8(o+1), d.getUint8(o+2), d.getUint8(o+3));
  const read = async (f, a, b) => new DataView(await f.slice(a, b).arrayBuffer());
  function* boxes(d, a, b) { while (a + 8 <= b) { let n = u32(d, a), h = 8; if (n === 1) { n = u32(d, a+8)*2**32 + u32(d, a+12); h = 16; } else if (n === 0) n = b - a; if (n < h) return; yield { t: s4(d, a+4), a: a+h, b: Math.min(b, a+n) }; a += n; } }
  const kid = (d, p, ...path) => { let c = p; for (const t of path) { c = [...boxes(d, c.a, c.b)].find(x => x.t === t); if (!c) return null; } return c; };
  async function moov(f) { let o = 0; while (o + 8 <= f.size) { const d = await read(f, o, Math.min(f.size, o+16)); let n = u32(d, 0), t = s4(d, 4); if (n === 1) n = u32(d, 8)*2**32 + u32(d, 12); else if (n === 0) n = f.size - o; if (t === 'moov') return n < 4e7 ? read(f, o, o+n) : null; if (n < 8) return null; o += n; } return null; }
  function hevc(d, c, tag) { const B = i => d.getUint8(c.a+i), sp = B(1) >> 6, tier = (B(1) >> 5) & 1, prof = B(1) & 31; let comp = u32(d, c.a+2), r = 0; for (let i = 0; i < 32; i++) { r = (r << 1 | comp & 1) >>> 0; comp >>>= 1; }
    let s = `${tag}.${['', 'A', 'B', 'C'][sp]}${prof}.${r.toString(16).toUpperCase()}.${tier ? 'H' : 'L'}${B(12)}`; const k = []; for (let i = 6; i < 12; i++) k.push(B(i)); while (k.length && !k.at(-1)) k.pop(); return s + k.map(x => '.' + x.toString(16).toUpperCase()).join(''); }
  async function open(file) { try {
    if (!('VideoDecoder' in window)) return null; const d = await moov(file); if (!d) return null; const root = { a: 8, b: d.byteLength }, movieScale = (() => { const m = kid(d, root, 'mvhd'); return u32(d, m.a + (d.getUint8(m.a) ? 20 : 12)); })();
    for (const tr of boxes(d, root.a, root.b)) { if (tr.t !== 'trak') continue; const h = kid(d, tr, 'mdia', 'hdlr'); if (!h || s4(d, h.a+8) !== 'vide') continue;
      const tk = kid(d, tr, 'tkhd'), mo = tk.a + (d.getUint8(tk.a) ? 52 : 40), m = [0, 4, 12, 16].map(o => d.getInt32(mo+o)/65536), rot = (Math.round(Math.atan2(m[1], m[0])*2/Math.PI)*90 + 360) % 360;
      const md = kid(d, tr, 'mdia', 'mdhd'), scale = u32(d, md.a + (d.getUint8(md.a) ? 20 : 12)), st = kid(d, tr, 'mdia', 'minf', 'stbl'), g = t => kid(d, st, t), sd = g('stsd'), e = [...boxes(d, sd.a+8, sd.b)][0];
      const inner = { a: e.a+78, b: e.b }, cfg = [...boxes(d, inner.a, inner.b)].find(x => x.t === 'avcC' || x.t === 'hvcC'); if (!cfg) return null; const hx = i => d.getUint8(cfg.a+i).toString(16).padStart(2, '0');
      const codec = cfg.t === 'avcC' ? `avc1.${hx(1)}${hx(2)}${hx(3)}` : hevc(d, cfg, e.t === 'hev1' ? 'hev1' : 'hvc1'), config = { codec, codedWidth: d.getUint16(e.a+24), codedHeight: d.getUint16(e.a+26), description: new Uint8Array(d.buffer, cfg.a, cfg.b-cfg.a).slice(), optimizeForLatency: false };
      let sup = await VideoDecoder.isConfigSupported({ ...config, hardwareAcceleration: 'prefer-hardware' }).catch(() => null); if (sup?.supported) config.hardwareAcceleration = 'prefer-hardware'; else { sup = await VideoDecoder.isConfigSupported(config).catch(() => null); if (!sup?.supported) return null; }
      const sz = g('stsz'), n = u32(d, sz.a+8), one = u32(d, sz.a+4); if (!n) return null; const S = Array.from({ length: n }, (_, i) => ({ n: one || u32(d, sz.a+12+4*i), key: false }));
      const co = g('stco') || g('co64'), wide = co.t === 'co64', nc = u32(d, co.a+4), sc = g('stsc'), ns = u32(d, sc.a+4); let i = 0, r = 0; for (let c = 1; c <= nc; c++) { while (r+1 < ns && u32(d, sc.a+8+12*(r+1)) <= c) r++; let o = wide ? u32(d, co.a+8+8*(c-1))*2**32 + u32(d, co.a+12+8*(c-1)) : u32(d, co.a+8+4*(c-1)); for (let k = u32(d, sc.a+12+12*r); k > 0 && i < n; k--) { S[i].o = o; o += S[i].n; i++; } }
      if (i < n) return null; const ts = g('stts'); let t = 0; i = 0; for (let k = 0, q = u32(d, ts.a+4); k < q; k++) { const c = u32(d, ts.a+8+8*k), dt = u32(d, ts.a+12+8*k); for (let z = 0; z < c && i < n; z++) { S[i].d = t; S[i].t = t; t += dt; i++; } }
      const ct = g('ctts'); if (ct) { i = 0; for (let k = 0, q = u32(d, ct.a+4); k < q; k++) { const c = u32(d, ct.a+8+8*k), off = d.getInt32(ct.a+12+8*k); for (let z = 0; z < c && i < n; z++) S[i++].t += off; } }
      const ss = g('stss'); if (ss) for (let k = 0, q = u32(d, ss.a+4); k < q; k++) { const j = u32(d, ss.a+8+4*k)-1; if (S[j]) S[j].key = true; } else S.forEach(x => { x.key = true; });
      const el = kid(d, tr, 'edts', 'elst'); let shift = 0; if (el) { const v1 = d.getUint8(el.a), ne = u32(d, el.a+4); let lead = 0, o = el.a+8; for (let k = 0; k < ne; k++, o += v1 ? 20 : 12) { const dur = v1 ? u32(d, o+4) : u32(d, o), mt = v1 ? (d.getInt32(o+8) < 0 ? -1 : u32(d, o+12)) : d.getInt32(o+4); if (mt < 0) lead += dur/movieScale; else { shift = mt/scale - lead; break; } } }
      for (const x of S) { x.t = x.t/scale - shift; } return { file, S, config, rot }; }
    return null; } catch (e) { console.warn('fast read unavailable', e); return null; } }
  /* Calls onFrame(time, VideoFrame) in order for a <= time <= b. keys: only the self-contained frames (about one a second). ready(): resolves when the page can take more. */
  // Some phones' decoders go quiet without reporting an error. Six seconds with nothing out (while the page is showing and not busy itself) counts as stalled.
  async function run(V, a, b, { keys, onFrame, alive, ready }) { const S = V.S; let i0 = 0, i1 = 0; for (let i = 0; i < S.length; i++) { if (S[i].key && S[i].t <= a + 1e-3) i0 = i; if (S[i].t <= b + 1e-3) i1 = i; }
    let err = null, idle = 0, busy = false, fed = 0, got = 0, giveUp; const quiet = new Promise((_, j) => { giveUp = j; }); quiet.catch(() => {}); const watch = setInterval(() => { if (!document.hidden && !busy && ++idle >= 24) { err ??= new Error('stall'); giveUp(err); } }, 250);
    const dec = new VideoDecoder({ output: f => { idle = 0; got++; try { const t = f.timestamp/1e6; if (t >= a-.002 && t <= b+.002) onFrame(t, f); } catch (e) { err = e; } finally { f.close(); } }, error: e => { err = e; } });
    try { dec.configure(V.config); let i = i0; while (i <= i1) { let j = i+1; if (!keys) while (j <= i1 && !S[j].key && j-i < 60) j++; else while (j < S.length && !S[j].key) j++; const use = keys ? [S[i]] : S.slice(i, j), lo = Math.min(...use.map(x => x.o)), hi = Math.max(...use.map(x => x.o+x.n)), buf = new Uint8Array(await V.file.slice(lo, hi).arrayBuffer());
        for (const x of use) { alive(); if (err) throw err; while (dec.decodeQueueSize > 6) { await new Promise(r => setTimeout(r, 2)); alive(); if (err) throw err; } busy = true; await ready?.(); busy = false; idle = 0; fed++; dec.decode(new EncodedVideoChunk({ type: x.key ? 'key' : 'delta', timestamp: Math.round(x.t*1e6), data: buf.subarray(x.o-lo, x.o-lo+x.n) })); }
        i = j; }
      await Promise.race([dec.flush(), quiet]).catch(e => { if (e.message !== 'stall' || got < fed) throw e; err = null; }); if (err) throw err; } finally { clearInterval(watch); if (dec.state !== 'closed') dec.close(); } }
  const paint = (c, f, rot, W, H) => { c.save(); c.translate(W/2, H/2); c.rotate(rot*Math.PI/180); const q = rot % 180 ? [H, W] : [W, H]; c.drawImage(f, -q[0]/2, -q[1]/2, q[0], q[1]); c.restore(); };
  // The same video without the phone's decoder chip, for when that chip stalls. Null if the browser can't.
  async function soft(V) { const config = { ...V.config, hardwareAcceleration: 'prefer-software' }; return V.soft ? null : (await VideoDecoder.isConfigSupported(config).catch(() => null))?.supported ? { ...V, config, soft: true } : null; }
  return { open, run, soft, paint };
})();
