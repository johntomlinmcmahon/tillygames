// Rooms without a game server, the same way Gildhollow and Derby Smash do it: the host's browser holds the room code with
// the PeerJS broker, runs the game, and tells friends what happens. Codes are four pictures, so nobody has to read or spell.
// Tests can point window.FORT_PEER_CFG at a local broker.
const NET = (() => {
  const PFX = 'fortfriends1-', PICS = { A: '🍎', B: '🐝', C: '🐱', D: '🐶', E: '🥚', F: '🐟', G: '🍇', H: '🏠', K: '🔑', M: '🌙', P: '🐷', R: '🚀', S: '⭐', T: '🌳', U: '☂️', W: '🐳' }, LET = Object.keys(PICS), LEN = 4;
  const NAMES = { A: 'Apple', B: 'Bee', C: 'Cat', D: 'Dog', E: 'Egg', F: 'Fish', G: 'Grapes', H: 'House', K: 'Key', M: 'Moon', P: 'Pig', R: 'Rocket', S: 'Star', T: 'Tree', U: 'Umbrella', W: 'Whale' };
  const rand = n => crypto.getRandomValues(new Uint8Array(n)), cfg = () => window.FORT_PEER_CFG || {}, wait = ms => new Promise(r => setTimeout(r, ms));
  // the same id comes back after a refresh, so a player gets their hero back
  const uid = (() => { let u = ''; try { u = sessionStorage.getItem('fortfriends-id') || ''; } catch (e) { } if (!/^[0-9a-f]{16}$/.test(u)) { u = Array.from(rand(8), b => b.toString(16).padStart(2, '0')).join(''); try { sessionStorage.setItem('fortfriends-id', u); } catch (e) { } } return u; })();
  const api = { uid, PICS, LET, LEN, NAMES, code: '', role: '', onHello() { }, onMsg() { }, onSnap() { }, onGone() { }, onLink() { }, onLost() { } };
  let peer = null, link = null, hello = null, closing = false, heard = 0, beat = 0, tries = 0; const pals = new Map();
  // Positions go down a second lane that never waits for lost messages. If a browser can't open it, they share the main one.
  const lane = (c, got) => { try { const d = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 }); d.binaryType = 'arraybuffer'; d.onmessage = e => got(e.data); return d; } catch (e) { return null; } };
  const quick = (o, data) => { const d = o.fast; if (d && d.readyState === 'open') { if (d.bufferedAmount < 60000) d.send(data); return true; } return false; };

  // ---- snapshots, packed small: 8 bytes for each monster ----
  let seq = 0; const pack = s => {
    const b = new ArrayBuffer(12 + s.p.length * 8 + s.e.length * 8), v = new DataView(b); let o = 0; const i16 = n => { v.setInt16(o, Math.round(n * 100)); o += 2; }, u8 = n => { v.setUint8(o++, n); };
    v.setUint16(o, seq = seq + 1 & 65535); o += 2; v.setUint16(o, Math.min(65535, s.t * 10)); o += 2; v.setFloat32(o, s.c); o += 4; u8(s.p.length); u8(0); v.setUint16(o, s.e.length); o += 2;
    for (const [id, x, y, f, mv, iv] of s.p) { u8(id); i16(x); i16(y); i16(f); u8(mv | iv << 1); } for (const [id, t, x, y, fl] of s.e) { v.setUint16(o, id); o += 2; u8(t); i16(x); i16(y); u8(fl); } return b;
  };
  const unpack = b => {
    const v = new DataView(b); let o = 12; const i16 = () => { const n = v.getInt16(o) / 100; o += 2; return n; }, u8 = () => v.getUint8(o++), s = { q: v.getUint16(0), t: v.getUint16(2) / 10, c: v.getFloat32(4), p: [], e: [] }, np = Math.min(4, v.getUint8(8)), ne = v.getUint16(10);
    for (let i = 0; i < np; i++) { const id = u8(), x = i16(), y = i16(), f = i16(), m = u8(); s.p.push([id, x, y, f, m & 1, m >> 1]); } for (let i = 0; i < ne; i++) { const id = v.getUint16(o); o += 2; const t = u8(); s.e.push([id, t, i16(), i16(), u8()]); } return s;
  };
  let lastq = -1; const snapIn = b => { let s; try { s = unpack(b); } catch (e) { return; } if (lastq >= 0 && ((s.q - lastq) & 65535) > 32768) return; lastq = s.q; heard = Date.now(); api.onSnap(s); };
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), un64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)).buffer;

  // ---- hosting ----
  const claim = code => new Promise((yes, no) => {
    const p = new Peer(PFX + code, cfg()); let ok = false; const slow = setTimeout(() => { p.destroy(); no('off'); }, 9000);
    p.on('open', () => { if (!ok) { ok = true; clearTimeout(slow); yes(p); } }); p.on('error', e => { if (!ok) { clearTimeout(slow); p.destroy(); no(e.type === 'unavailable-id' ? 'taken' : 'off'); } });
    p.on('disconnected', () => { if (ok) setTimeout(() => { if (!p.destroyed && p.disconnected && !closing) try { p.reconnect(); } catch (e) { } }, 1500); });
    p.on('connection', c => {
      const o = { c, fast: null, uid: null, budget: 200, last: Date.now(), heard: Date.now() }; const ok2 = () => { const n = Date.now(); o.budget = Math.min(200, o.budget + (n - o.last) * .08); o.last = n; return --o.budget > 0; };
      const inn = m => { if (!ok2() || !m || typeof m !== 'object') return; o.heard = Date.now(); if (m.t === 'ping') return c.send({ t: 'pong' }); if (!o.uid) { if (m.t !== 'hello' || !/^[0-9a-f]{16}$/.test(m.uid) || m.uid === uid) return c.close(); const old = pals.get(m.uid); if (old) { old.uid = null; old.c.close(); } o.uid = m.uid; pals.set(m.uid, o); if (!api.onHello(m.uid, m)) { pals.delete(m.uid); o.uid = null; c.send({ t: 'no' }); setTimeout(() => c.close(), 500); } return; } api.onMsg(o.uid, m); };
      const gone = () => { if (o.uid && pals.get(o.uid) === o) { pals.delete(o.uid); api.onGone(o.uid); } o.uid = null; };
      c.on('open', () => { o.fast = lane(c, d => { if (typeof d === 'string') try { inn(JSON.parse(d)); } catch (e) { } }); }); c.on('data', inn); c.on('close', gone); c.on('error', gone); o.gone = gone;
    });
  });
  setInterval(() => { for (const o of pals.values()) if (Date.now() - o.heard > 15000) { o.c.close(); o.gone(); } }, 4000);
  api.host = async () => { api.leave(); closing = false; if (!window.Peer) throw 'off'; for (let i = 0; ; i++) { const code = Array.from(rand(LEN), b => LET[b & 15]).join(''); try { peer = await claim(code); api.code = code; api.role = 'host'; return code; } catch (e) { if (e !== 'taken' || i > 4) throw e; } } };
  api.all = m => { for (const o of pals.values()) if (o.c.open) o.c.send(m); }; api.to = (u, m) => { const o = pals.get(u); if (o && o.c.open) o.c.send(m); }; api.drop = u => { const o = pals.get(u); if (o) o.c.close(); };
  api.snap = s => { if (!pals.size) return; const b = pack(s); let t = null; for (const o of pals.values()) if (!quick(o, b) && o.c.open) o.c.send({ t: 'S', b: t || (t = b64(b)) }); };
  Object.defineProperty(api, 'count', { get: () => pals.size });

  // ---- joining ----
  const reach = code => new Promise((yes, no) => {
    const p = new Peer(cfg()); let done = false, c = null; const o = { p, fast: null }; const end = why => { clearTimeout(slow); p.destroy(); if (!done) { done = true; no(why); } else if (link === o) { link = null; lost(); } }, slow = setTimeout(() => end('off'), 11000);
    p.on('error', e => { if (e.type === 'peer-unavailable') end('none'); else if (!done) end('off'); });
    p.on('open', () => { if (c) return; c = o.c = p.connect(PFX + code, { reliable: true, serialization: 'json' }); c.on('open', () => { o.fast = lane(c, d => { if (d instanceof ArrayBuffer && link === o) snapIn(d); }); c.send({ t: 'hello', uid, ...hello() }); }); c.on('close', () => end('off')); c.on('error', () => end('off')); c.on('data', m => { if (!m) return; heard = Date.now(); if (m.t === 'hi' && !done) { done = true; clearTimeout(slow); link = o; lastq = -1; yes(m); } else if (m.t === 'no') end('full'); else if (m.t === 'S') snapIn(un64(m.b)); else if (link === o && m.t !== 'pong') api.onMsg(null, m); }); });
    o.end = end;
  });
  const lost = async () => { clearInterval(beat); if (closing) return; api.onLink(false); for (tries = 0; tries < 6 && !closing; tries++) { await wait(700 + tries * 900); if (closing) return; try { const m = await reach(api.code); start(); api.onLink(true, m); return; } catch (e) { if (e === 'full') break; } } if (!closing) { api.role = ''; api.onLost(); } };
  const start = () => { clearInterval(beat); beat = setInterval(() => { if (!link) return; if (Date.now() - heard > 12000) return link.end('off'); if (link.c.open) link.c.send({ t: 'ping' }); }, 3000); };
  api.join = async (code, h) => { api.leave(); closing = false; if (!window.Peer) throw 'off'; hello = h; const m = await reach(code); api.code = code; api.role = 'guest'; start(); return m; };
  api.send = m => { if (link && link.c.open) link.c.send(m); }; api.move = m => { if (link && !quick(link, JSON.stringify(m)) && link.c.open) link.c.send(m); };
  api.quiet = () => api.role === 'guest' ? Date.now() - heard : 0; api.linked = () => !!link;
  api.leave = () => { closing = true; clearInterval(beat); for (const o of pals.values()) { o.uid = null; o.c.close(); } pals.clear(); if (link) { const l = link; link = null; l.p.destroy(); } if (peer) { peer.destroy(); peer = null; } api.role = ''; api.code = ''; lastq = -1; };
  api.link = () => location.href.split(/[?#]/)[0] + '?room=' + api.code; api.pack = pack; api.unpack = unpack; addEventListener('pagehide', () => { closing = true; if (link) link.p.destroy(); if (peer) peer.destroy(); }); addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  return api;
})();
