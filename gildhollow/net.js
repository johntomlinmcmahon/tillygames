// Multiplayer. The room only passes messages on: every explorer publishes their own state, and everyone merges what they hear.
// All shared facts only ever grow (monsters slain, tiles seen, damage dealt), so messages may arrive late, twice or never
// and everyone still ends up with the same cave.
const PHRASES = ['Over here!', 'Help me with this one', 'Going down', 'Wait for me', 'I need a draught', 'Well fought', 'Thank you', 'Time to fly out'];
const Net = (() => {
  const R = RULES, num = (v, a, b, d = 0) => typeof v === 'number' && isFinite(v) ? R.clamp(v, a, b) : d, int = (v, a, b, d) => Math.round(num(v, a, b, d)), str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').slice(0, n) : '';
  let lobby = null, cave = null, own = false, code = null, off = null, lastCave = '', mine = {}, timer = 0;
  const api = { onLobby() { }, onCave() { }, onState() { } };
  const say = v => Array.isArray(v) && (TYPED_CHAT || PHRASES.includes(v[0])) ? [str(v[0], 90), num(v[1], 0, 1e14)] : null;
  // Everything another player sends is treated as untrusted and forced into shape here.
  const item = o => {
    if (!o || typeof o !== 'object' || !R.SLOTS.includes(o.slot)) return null;
    const st = {}, cls = R.CLASSES.includes(o.cls) ? o.cls : 'tank'; for (const k in R.STATS) if (o.st && o.st[k]) st[k] = Math.round(num(o.st[k], 0, 3000) * 10) / 10;
    if (o.relic) { const a = R.makeRelic(str(o.relic, 12), cls); return a && { ...a, st: { ...a.st, ...st }, runes: int(o.runes, 0, R.MAXRUNE), lv: int(o.lv, 0, R.MAXLV) }; }
    const pk = R.PERKS[o.pk] ? { pk: o.pk, pv: int(o.pv, 0, 50) } : {};
    return { cls, slot: o.slot, art: o.slot === 'weapon' && o.art === 'mace' ? 'mace' : R.ART[cls][o.slot] || o.slot, t: int(o.t, 0, 10), rar: int(o.rar, 0, 2), lv: int(o.lv, 0, R.MAXLV), name: str(o.name, 40) || 'Odd thing', st, gilt: o.gilt ? 1 : 0, val: int(o.val, 0, 3000), runes: int(o.runes, 0, R.MAXRUNE), ...pk };
  };
  const readG = p => { const g = p.presence.g; if (!g || typeof g !== 'object') return null; return { id: p.peer, me: p.sameTab, n: str(g.n, 14) || 'Someone', k: int(g.k, 0, 7), l: int(g.l, 1, 999, 1), a: int(g.a, 0, 99), e: str(g.e, 8), cl: R.CLASSES.includes(g.cl) ? g.cl : null, c: str(g.c, 12), f: int(g.f, 0, R.LAST), s: say(g.s) }; };
  const readC = p => {
    const v = p.presence.cv; if (!v || typeof v !== 'object' || v.c !== code) return null;
    const dm = {}; if (v.dm && typeof v.dm === 'object') for (const k of Object.keys(v.dm).slice(0, 14)) dm[int(+k, 0, 20)] = int(v.dm[k], 0, 1e6);
    return {
      id: p.peer, n: str(v.n, 14) || 'Someone', k: int(v.k, 0, 7), e: str(v.e, 8), cl: R.CLASSES.includes(v.cl) ? v.cl : null, bf: int(v.bf, 0, 2), l: int(v.l, 1, 999, 1), f: int(v.f, 1, R.LAST, 1), x: int(v.x, 0, R.W - 1), y: int(v.y, 0, R.H - 1), hp: num(v.hp, 0, 1e5), mh: num(v.mh, 1, 1e5, 1), dn: !!v.dn,
      b: (Array.isArray(v.b) ? v.b : []).slice(0, 4).filter(Array.isArray).map(e => [int(e[0], 1, R.LAST, 1), int(e[1], 0, 65535)]), sv: /^[0-9a-f]{1,110}$/.test(v.sv) ? v.sv : '', ft: v.ft == null ? null : int(v.ft, 0, 20), dm, s: say(v.s),
      gift: (Array.isArray(v.gift) ? v.gift : []).slice(0, 3).filter(g => g && typeof g === 'object').map(g => ({ id: str(g.id, 16), to: str(g.to, 60), it: item(g.it), con: Object.hasOwn(R.SUPPLY, g.con) ? g.con : null })),
      ack: (Array.isArray(v.ack) ? v.ack : []).slice(-8).map(a => str(a, 16)), fx: v.fx && typeof v.fx === 'object' ? { id: str(v.fx.id, 16), k: str(v.fx.k, 8), to: str(v.fx.to, 60), n: int(v.fx.n, 0, 2000), f: int(v.fx.f, 1, R.LAST, 1), x: int(v.fx.x, 0, 99), y: int(v.fx.y, 0, 99) } : null,
    };
  };
  const src = () => own ? cave : lobby;
  const pumpCave = () => { if (code) api.onCave((src() ? src().peers() : []).filter(p => !p.sameTab && p.kind !== 'agent').map(readC).filter(Boolean)); };
  api.start = async () => {
    lobby = Online.room();
    if (!lobby) return api.onState(false);
    const dead = () => { lobby = null; cave = null; api.onState(false); api.onLobby([]); if (code) api.onCave([]); };
    lobby.onPeers(ch => { api.onLobby(ch.peers.filter(p => p.kind !== 'agent').map(readG).filter(Boolean)); if (!own) pumpCave(); }, dead);
    lobby.onConnection(on => api.onState(on), dead);
    if (mine.g) lobby.presence({ g: mine.g }).catch(() => { });
    if (code) api.enter(code);
  };
  api.lobby = g => { mine.g = g; if (lobby) lobby.presence({ g }).catch(() => { }); };
  api.enter = async c => {
    code = c; lastCave = ''; own = false; if (!lobby) return;
    try { const r = await lobby.join('cave-' + c.toLowerCase()); if (code !== c) return r.leave(); cave = r; own = true; off = r.onPeers(pumpCave, () => { own = false; }); lastCave = ''; api.cave(mine.cv); }
    catch (e) { own = false; }              // no private rooms here: share the camp's channel instead
    pumpCave();
  };
  api.leave = () => { code = null; mine.cv = null; if (off) off(); off = null; if (own && cave) cave.leave().catch(() => { }); else if (lobby) lobby.presence({ cv: null }).catch(() => { }); own = false; cave = null; };
  api.cave = v => { mine.cv = v; if (timer || !v) return; timer = setTimeout(() => { timer = 0; const s = src(), j = JSON.stringify(mine.cv); if (!s || !code || !mine.cv || j === lastCave) return; lastCave = j; s.presence({ cv: mine.cv }).catch(() => { lastCave = ''; }); }, 60); };
  api.myId = () => { const m = lobby && lobby.peers().find(p => p.sameTab); return m ? m.peer : ''; };
  api.live = () => !!lobby && lobby.connected();
  api.item = item;
  return api;
})();

// Saved games stay in this browser. Each character has a slot of its own; the first keeps the original key, so older saves carry on.
const Save = (() => {
  const SLOTS = 4, key = i => 'gildhollow-save' + (i ? '-' + (i + 1) : ''); let slot = 0;
  const read = i => { try { const d = JSON.parse(localStorage.getItem(key(i))); return d && d.P && d.P.v ? d : null; } catch (e) { return null; } };
  return {
    all: () => Array.from({ length: SLOTS }, (_, i) => read(i)), read,
    last() { try { const n = +localStorage.getItem('gildhollow-last'); return n >= 0 && n < SLOTS ? n | 0 : 0; } catch (e) { return 0; } },
    use(i) { slot = i; try { localStorage.setItem('gildhollow-last', i); } catch (e) { } },
    remove(i) { try { localStorage.removeItem(key(i)); } catch (e) { } },
    put(P, R) { P.t = Date.now(); try { localStorage.setItem(key(slot), JSON.stringify({ P, R })); } catch (e) { } },
  };
})();
