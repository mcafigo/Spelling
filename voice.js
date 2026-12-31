'use strict';
// What the game says. Your recordings win; otherwise the ready-made clip in voice.mp3 plays.
const Voice = (() => {
  const mine = new Map(); // key -> AudioBuffer
  let made = null, token = 0, db = null;

  // ---- recordings live in this browser's own store and never leave the device
  const open = new Promise(ok => {
    try {
      const r = indexedDB.open('zoo-letters', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('clips');
      r.onsuccess = () => ok(db = r.result); r.onerror = r.onblocked = () => ok(null);
    } catch (e) { ok(null); }
  });
  const tx = (mode, f) => open.then(d => d && new Promise((ok, no) => { const t = d.transaction('clips', mode), q = f(t.objectStore('clips')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }));
  const toBuf = c => { const b = new AudioBuffer({ length: c.pcm.length, sampleRate: c.rate, numberOfChannels: 1 }), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = c.pcm[i] / 32767; return b; };
  async function loadMine() {
    try { const keys = await tx('readonly', s => s.getAllKeys()), vals = await tx('readonly', s => s.getAll()); (keys || []).forEach((k, i) => mine.set(k, toBuf(vals[i]))); } catch (e) {}
  }
  async function put(key, pcm, rate) {
    if (!await open) throw Error('store'); // say so rather than lose a recording quietly
    await tx('readwrite', s => s.put({ pcm, rate }, key)); mine.set(key, toBuf({ pcm, rate }));
    try { navigator.storage?.persist?.(); } catch (e) {}
  }
  async function drop(key) { await tx('readwrite', s => s.delete(key)); mine.delete(key); }
  const all = async () => { const k = await tx('readonly', s => s.getAllKeys()), v = await tx('readonly', s => s.getAll()); return (k || []).map((key, i) => ({ key, ...v[i] })); };

  // ---- playing
  let raw = null;
  const setMade = ab => { raw = ab; };
  async function ready() { if (raw && Sound.ac) { const r = raw; raw = null; try { made = await Sound.ac.decodeAudioData(r); } catch (e) {} } }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function speak(text) { // only for a name nobody has recorded
    return new Promise(done => {
      const S = window.speechSynthesis; if (!S || !window.SpeechSynthesisUtterance) return done();
      try {
        const u = new SpeechSynthesisUtterance(text), v = S.getVoices().filter(v => /^en/i.test(v.lang));
        u.voice = v.find(x => /AU/.test(x.lang)) || v.find(x => /GB/.test(x.lang)) || v[0] || null; u.lang = u.voice ? u.voice.lang : 'en-AU'; u.rate = .85;
        u.onend = u.onerror = done; setTimeout(done, 2500); S.speak(u);
      } catch (e) { done(); }
    });
  }
  async function one(key) {
    if (mine.has(key)) return Sound.clip(mine.get(key));
    if (key === 'name') return speak(typeof state === 'object' ? state.name : '');
    if (!made) await ready();
    const c = CLIPS[key]; if (made && c) return Sound.clip(made, c[0] - .03, c[1] + .08);
  }
  function stop() { token++; Sound.hush(); try { window.speechSynthesis?.cancel(); } catch (e) {} }
  // items: clip keys, pauses in ms, or functions to call at that moment. Resolves true if it got to the end.
  async function say(...items) {
    stop(); const t = token;
    for (const i of items) {
      if (typeof i === 'number') await wait(i); else if (typeof i === 'function') i(); else await one(i);
      if (t !== token) return false;
    }
    return true;
  }
  // a line exists as one whole sentence; if you recorded any part of it, it is put together from the parts instead
  const line = (whole, ...bits) => !CLIPS[whole] || bits.some(b => mine.has(b)) ? bits : [whole];
  return { say, line, stop, put, drop, all, loadMine, setMade, ready, has: k => mine.has(k), get count() { return mine.size; } };
})();
