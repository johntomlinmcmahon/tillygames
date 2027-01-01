/* Body tracking: MediaPipe Tasks Vision 1.5.0 (Apache-2.0), pose model on the CPU so it doesn't depend on the phone's graphics driver.
   Runs in a background thread so video reading, plate tracking and the page itself carry on at the same time; falls back to the page if it can't.
   Everything is hosted beside this page and read once, with progress. */
const PoseTracker = (() => {
  const CDN = new URL('lib/', location.href).href, MEM = 'https://mem.invalid/engine.wasm';
  const FILES = { wasm: ['pose/vision_wasm_internal.wasm', 13793926], model: ['pose/pose_full.task', 9397614] };
  let job;
  async function read(path, tick) {
    const r = await fetch(path); if (!r.ok) throw new Error('tracker');
    const rd = r.body?.getReader(); if (!rd) { const b = await r.arrayBuffer(); tick(b.byteLength); return new Uint8Array(b); }
    const parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); tick(value.length); }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  // Shared by both homes: builds the tracker, returns detect(image, msSinceLast).
  async function engine(g, CDN, MEM, wasm, model) { const lib = await import(CDN + 'vision_bundle.mjs'), f0 = g.fetch.bind(g);
    g.fetch = (u, o) => String(u && u.url || u) === MEM ? Promise.resolve(new Response(wasm, { headers: { 'content-type': 'application/wasm' } })) : f0(u, o);
    const p = await lib.PoseLandmarker.createFromOptions({ wasmLoaderPath: CDN + 'vision_wasm_internal.js', wasmBinaryPath: MEM }, { baseOptions: { modelAssetBuffer: model, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
    // detect.fresh(): forget everything seen so far. The tracker carries memory from picture to picture, so without this the last video would colour the next one.
    let clock = 0; const fresh = async () => { await p.setOptions({ runningMode: 'VIDEO' }); clock = 0; return null; }; return Object.assign((img, dt) => { clock += Math.max(1, Math.round(dt || 33)); const r = p.detectForVideo(img, clock), l = r.landmarks[0]; return l ? { lm: l.map(q => ({ x: q.x, y: q.y, v: q.visibility })), w: r.worldLandmarks[0].map(q => ({ x: q.x, y: q.y, z: q.z })) } : null; }, { fresh }); }
  const SRC = `const engine=${engine};let d,line=Promise.resolve();onmessage=e=>{line=line.then(()=>work(e.data))};async function work(m){try{if(m.wasm){d=await engine(self,m.CDN,m.MEM,m.wasm,m.model);postMessage({up:1});return}if(!m.blob){await d.fresh();postMessage({id:m.id,out:null,ms:0});return}const im=await createImageBitmap(m.blob),t=performance.now(),out=d(im,m.dt);im.close();postMessage({id:m.id,out,ms:performance.now()-t})}catch(x){postMessage({id:m.id,err:String(x&&x.message||x)})}};`;
  async function boot(onp) {
    const total = FILES.wasm[1] + FILES.model[1]; let got = 0; const tick = d => { got += d; onp(Math.min(1, got / total)); };
    const [wasm, model] = await Promise.all([read(FILES.wasm[0], tick), read(FILES.model[0], tick)]);
    if (window.Worker && window.OffscreenCanvas) { const w = new Worker(URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' })));
      const ok = await new Promise(r => { const t = setTimeout(() => r(false), 15000), end = v => { clearTimeout(t); r(v); }; w.onmessage = e => { if (e.data.err) console.warn('tracker thread', e.data.err); end(!!e.data.up); }; w.onerror = e => { console.warn('tracker thread', e.message); end(false); }; w.postMessage({ CDN, MEM, wasm, model }); });
      if (ok) { const wait = new Map(); let id = 0, idle = 0, page = null; w.onmessage = e => { idle = 0; const q = wait.get(e.data.id); wait.delete(e.data.id); if (q) e.data.err ? q[1](new Error(e.data.err)) : q[0]({ out: e.data.out, ms: e.data.ms }); };
        // A phone can shut a background thread down without a word. After 20 seconds of silence, carry on in the page with the frames it still owes.
        const rescue = () => { console.warn('tracker thread stalled'); w.terminate(); page = inPage(); let chain = Promise.resolve(); for (const [r, j, blob, dt] of wait.values()) chain = chain.then(() => page).then(d => d(blob, dt)).then(r, j); wait.clear(); };
        setInterval(() => { if (page || !wait.size) idle = 0; else if (!document.hidden && ++idle >= 40) rescue(); }, 500);
        return { thread: true, detect: (blob, dt) => page ? page.then(d => d(blob, dt)) : new Promise((r, j) => { wait.set(++id, [r, j, blob, dt]); w.postMessage({ id, blob, dt }); }) }; }
      w.terminate(); }
    return { thread: false, detect: await inPage() };
    async function inPage() { const d = await engine(window, CDN, MEM, wasm, model).catch(e => { job = null; console.error(e); throw new Error('tracker'); }); let line = Promise.resolve(); return (blob, dt) => line = line.catch(() => {}).then(async () => { await new Promise(r => setTimeout(r)); if (!blob) return { out: await d.fresh(), ms: 0 }; const im = await createImageBitmap(blob), t = performance.now(), out = d(im, dt); im.close(); return { out, ms: performance.now()-t }; }); }
  }
  return { load(onp) { return job ??= boot(onp).catch(e => { job = null; console.error(e); throw new Error('tracker'); }); } };
})();
