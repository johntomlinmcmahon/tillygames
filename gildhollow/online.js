// Rooms without a game server. One player's browser is the hub: it holds the room code with the PeerJS broker and
// passes messages between everyone. If the hub leaves, another player's browser takes the code over and the room carries on.
// The number in PFX changes when old and new versions could not share a cave.
// Tests can point window.GILD_PEER_CFG at a local broker.
const Online = (() => {
  const PFX = 'gildhollow5-', MAX = 8, GRACE = 8000, LET = 'BCDFGHJKLMNPRSTVWXZ', CHANNEL = /^(camp|cave-[a-z]{4})$/, CODE = /^[BCDFGHJKLMNPRSTVWXZ]{5}$/;
  const rand = n => crypto.getRandomValues(new Uint8Array(n)), id = Array.from(rand(8), b => b.toString(16).padStart(2, '0')).join(''), cfg = () => window.GILD_PEER_CFG || {};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const chans = new Map(), conn = new Set(); let code = '', up = false, link = null, closing = false, looping = false, heard = 0;

  // ---- the hub: runs only in the hosting player's browser ----
  const makeHub = () => {
    const members = new Map(), rooms = new Map();        // id -> {send, timer, chans} and channel -> Map(id -> state)
    const cast = (ch, o, not) => { const c = rooms.get(ch); if (c) for (const p of c.keys()) { const m = p !== not && members.get(p); if (m && m.send) m.send(o); } };
    const quit = (p, ch) => { const c = rooms.get(ch); if (!c || !c.delete(p)) return; members.get(p)?.chans.delete(ch); c.size ? cast(ch, { t: 'x', ch, peer: p }) : rooms.delete(ch); };
    const drop = p => { const m = members.get(p); if (!m) return; clearTimeout(m.timer); [...m.chans].forEach(ch => quit(p, ch)); members.delete(p); };
    return {
      attach(send, shut) {
        let me = null, who = '', budget = 120, last = Date.now();
        return {
          recv(m) {
            const now = Date.now(); budget = Math.min(120, budget + (now - last) * .06); last = now; if (--budget < 0 || !m || typeof m !== 'object') return;
            if (m.t === 'ping') return send({ t: 'pong' });
            if (!me) {
              if (m.t !== 'hello' || !/^[0-9a-f]{16}$/.test(m.id)) return shut(); const old = members.get(m.id);
              if (!old && members.size >= MAX) { send({ t: 'no', why: 'full' }); return setTimeout(shut, 500); }
              who = m.id; if (old) { clearTimeout(old.timer); me = old; me.send = send; } else members.set(who, me = { send, timer: 0, chans: new Set() }); return send({ t: 'hi' });
            }
            if (me.send !== send) return; if (m.t === 'bye') { drop(who); return shut(); } if (!CHANNEL.test(m.ch)) return; if (m.t === 'un') return quit(who, m.ch);
            if (m.t !== 'p' || !m.d || typeof m.d !== 'object' || Array.isArray(m.d) || JSON.stringify(m.d).length > 8000) return;
            let c = rooms.get(m.ch); if (!c) rooms.set(m.ch, c = new Map()); if (!c.has(who)) { if (me.chans.size >= 3) return; me.chans.add(m.ch); }
            if (m.all) send({ t: 's', ch: m.ch, peers: [...c].filter(([p]) => p !== who) }); c.set(who, m.d); cast(m.ch, { t: 'p', ch: m.ch, peer: who, d: m.d }, who);
          },
          closed() { if (me && me.send === send) { me.send = null; me.timer = setTimeout(() => drop(who), GRACE); } },
        };
      },
    };
  };

  // ---- this player's end ----
  const put = o => { if (up && link) link.send(o); };
  const state = v => { if (up === v) return; up = v; conn.forEach(f => f(v)); };
  const channel = name => {
    if (chans.has(name)) return chans.get(name); const others = new Map(), subs = new Set(); let mine = {}, soon = 0;
    const list = () => [{ peer: id, sameTab: true, kind: 'viewer', presence: mine }, ...[...others].map(([peer, presence]) => ({ peer, sameTab: false, kind: 'viewer', presence }))];
    const c = {
      fire() { if (!soon) soon = setTimeout(() => { soon = 0; const peers = list(); subs.forEach(f => f({ peers })); }, 0); },
      set(all) { others.clear(); for (const [p, d] of all) if (d && typeof d === 'object') others.set(p, d); c.fire(); }, one(p, d) { d && typeof d === 'object' ? others.set(p, d) : others.delete(p); c.fire(); }, hello() { put({ t: 'p', ch: name, d: mine, all: 1 }); },
      peers: list, connected: () => up, async presence(patch) { mine = { ...mine, ...patch }; for (const k in mine) if (mine[k] === null) delete mine[k]; put({ t: 'p', ch: name, d: mine }); c.fire(); },
      onPeers(f) { subs.add(f); c.fire(); return () => subs.delete(f); }, onConnection(f) { conn.add(f); f(up); return () => conn.delete(f); },
      async leave() { put({ t: 'un', ch: name }); subs.clear(); chans.delete(name); },
    };
    chans.set(name, c); c.hello(); return c;
  };
  const got = m => {
    if (!m || typeof m !== 'object') return; heard = Date.now(); const c = chans.get(m.ch); if (!c) return;
    // after the hub changes, players come back one by one, so keep the ones we knew until they return or time out
    if (m.t === 's' && Array.isArray(m.peers)) { if (c.keep) for (const e of m.peers) c.one(e[0], e[1]); else c.set(m.peers); } if (m.t === 'p') { c.back?.add(m.peer); c.one(m.peer, m.d); } if (m.t === 'x') c.one(m.peer, null);
    if (m.t === 's' && c.keep) m.peers.forEach(e => c.back.add(e[0]));
  };
  const ready = l => { link = l; heard = Date.now(); const again = chans.size > 0; for (const c of chans.values()) if (again) { c.keep = 1; c.back = new Set(); clearTimeout(c.late); c.late = setTimeout(() => { for (const p of c.peers()) if (!p.sameTab && !c.back.has(p.peer)) c.one(p.peer, null); c.keep = 0; c.back = null; }, 15000); } state(true); chans.forEach(c => c.hello()); };
  const lost = l => { if (link !== l) return; link = null; state(false); if (!closing) recover(); };

  const claim = c => new Promise((yes, no) => {      // become the hub for a code nobody holds
    const peer = new Peer(PFX + c, cfg()), hub = makeHub(); let ok = false, l = null; const slow = setTimeout(() => fail('off'), 9000);
    const fail = why => { clearTimeout(slow); peer.destroy(); if (!ok) no(why); else if (l) { me.closed(); lost(l); } };
    const me = hub.attach(m => queueMicrotask(() => { if (l && link === l && m.t !== 'hi') got(m); }), () => { });
    peer.on('open', () => { if (ok) return; ok = true; clearTimeout(slow); l = { hub: true, send: m => me.recv(JSON.parse(JSON.stringify(m))), close: () => peer.destroy() }; me.recv({ t: 'hello', id }); yes(l); });
    peer.on('error', e => { if (!ok) fail(e.type === 'unavailable-id' ? 'taken' : 'off'); else if (e.type === 'unavailable-id') fail(); });      // someone took over while we were asleep
    peer.on('disconnected', () => { if (ok && !peer.destroyed && !closing) setTimeout(() => { if (!peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch (e) { } }, 1500); });
    peer.on('connection', c2 => { const m = hub.attach(o => { if (c2.open) c2.send(o); }, () => c2.close()); c2.on('data', d => m.recv(d)); c2.on('close', m.closed); c2.on('error', m.closed); });
  });
  const reach = c => new Promise((yes, no) => {      // join the hub that holds a code
    const peer = new Peer(cfg()); let done = false, l = null, beat = 0; const slow = setTimeout(() => fail('off'), 10000);
    const fail = why => { clearTimeout(slow); clearInterval(beat); peer.destroy(); if (!done) { done = true; no(why); } else if (l) lost(l); };
    peer.on('error', e => { if (e.type === 'peer-unavailable') fail('none'); else if (!done) fail('off'); });
    peer.on('open', () => {
      if (l) return; const k = peer.connect(PFX + c, { reliable: true, serialization: 'json' }); l = { send: m => { if (k.open) k.send(m); }, close: () => peer.destroy() };
      k.on('open', () => k.send({ t: 'hello', id })); k.on('close', () => fail('off')); k.on('error', () => fail('off'));
      k.on('data', m => { if (!m) return; if (m.t === 'hi' && !done) { done = true; clearTimeout(slow); heard = Date.now(); beat = setInterval(() => { if (Date.now() - heard > 14000) return fail('off'); l.send({ t: 'ping' }); }, 4000); yes(l); } else if (m.t === 'no') fail(String(m.why)); else if (link === l) got(m); });
    });
  });
  const recover = async () => { if (looping) return; looping = true; for (let n = 0; !link && !closing; n++) { try { await wait(n ? 1200 + Math.random() * 1500 : 200 + Math.random() * 1200); ready(await reach(code)); } catch (e) { if (e === 'none') try { ready(await claim(code)); } catch (x) { } } } looping = false; };

  addEventListener('pagehide', () => { closing = true; if (link) { put({ t: 'bye' }); link.close(); link = null; up = false; } });
  addEventListener('pageshow', e => { if (e.persisted && code) { closing = false; recover(); } });
  const was = c => { try { return sessionStorage.getItem('gildhollow-room') === c; } catch (e) { return false; } }, note = c => { code = c; try { sessionStorage.setItem('gildhollow-room', c); } catch (e) { } return c; };
  return {
    async host() { if (!window.Peer) throw 'off'; for (let i = 0; ; i++) { const c = Array.from(rand(5), b => LET[b % LET.length]).join(''); try { const l = await claim(c); note(c); ready(l); return c; } catch (e) { if (e !== 'taken' || i > 4) throw e; } } },
    async join(c) { if (!window.Peer) throw 'off'; if (!CODE.test(c)) throw 'none'; let l; try { l = await reach(c); } catch (e) { if (e !== 'none' || !was(c)) throw e; try { l = await claim(c); } catch (x) { l = await reach(c); } } note(c); ready(l); return c; },
    get code() { return code; }, get hub() { return !!(link && link.hub); }, link: () => location.href.split(/[?#]/)[0] + '?room=' + code,
    room() { if (!code) return null; const c = channel('camp'); c.join = async n => channel(n); return c; },
  };
})();
