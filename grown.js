'use strict';
// The grown-ups' page: the name, voice recordings and a few settings.
const LETTERS = {
  a: 'a, as in ant', b: 'a short b, as in bat. Try not to say "buh"', c: 'a short c, as in cat', d: 'a short d, as in dog', e: 'e, as in elephant', f: 'ffff, as in fox', g: 'a short g, as in goat', h: 'a breathy h, as in hen', i: 'i, as in igloo',
  j: 'j, as in jam', k: 'the same sound as c, as in koala', l: 'llll, as in lion', m: 'mmmm, as in monkey', n: 'nnnn, as in net', o: 'o, as in octopus', p: 'a short p, as in pig', q: 'kw, as in queen', r: 'rrrr, as in robot', s: 'ssss, as in snake',
  t: 'a short t, as in tiger', u: 'u, as in umbrella', v: 'vvvv, as in van', w: 'w, as in wombat', x: 'ks, as in the end of fox', y: 'y, as in yak', z: 'zzzz, as in zebra',
};
const LINES = [['name', 'The name'], ['p:name', 'Can you make your name?'], ['p:find', 'Can you find the one that starts with…'], ['p:make', 'Can you make the word…'], ['p:yes', 'Yes!'], ['p:did', 'You did it!'], ['p:hooray', 'Hooray!'], ['p:well', 'Well done!'],
  ...Object.keys(CLIPS).filter(k => k.startsWith('w:')).map(k => [k, k.slice(2)])];
const ITEMS = [...Object.keys(LETTERS).map(c => ['l:' + c, c]), ...LINES];
const grown = $('#grown'), msg = $('#msg'), goB = $('#go');
let sel = 0, live = null;

ITEMS.forEach(([k, label], i) => {
  const b = el('button'); b.append(label, el('small')); b.dataset.i = i; b.type = 'button';
  b.onclick = () => { stopRec(); choose(i); if (Voice.has(k)) hear(); };
  (k[0] === 'l' ? $('#gl') : $('#gw')).append(b);
});
function paint() {
  $$('.grid button').forEach(b => { const i = +b.dataset.i, have = Voice.has(ITEMS[i][0]); b.classList.toggle('have', have); b.classList.toggle('sel', i === sel); b.lastChild.textContent = have ? 'Done' : 'Record'; });
  const [k, label] = ITEMS[sel], letter = k[0] === 'l', have = Voice.has(k);
  $('#big').textContent = letter ? label : '“ ”'; $('#big').className = letter ? '' : 'long';
  $('#what').textContent = letter ? 'Say the sound, not the letter name' : `Say: ${k === 'name' ? state.name || 'the name' : label}`;
  $('#tip').textContent = letter ? LETTERS[label] : k.startsWith('p:') && label.endsWith('…') ? 'The sound or word is added after it.' : '';
  goB.textContent = live ? 'Stop' : have ? 'Record again' : 'Record'; goB.classList.toggle('live', !!live);
  $('#hear').disabled = !!live; $('#wipeit').disabled = !have || !!live;
}
const choose = i => { sel = (i + ITEMS.length) % ITEMS.length; msg.textContent = ''; paint(); };
const hear = () => { Sound.unlock(); Voice.say(ITEMS[sel][0]); };

// cut the quiet off both ends and even out the loudness
function tidy(buf) {
  const d = buf.getChannelData(0), r = buf.sampleRate, n = r * .01 | 0, lv = []; let top = 0;
  for (let i = 0; i + n <= d.length; i += n) { let s = 0; for (let j = 0; j < n; j++) s += d[i + j] ** 2; lv.push(Math.sqrt(s / n)); }
  const loud = Math.max(...lv, 0); if (loud < .004) return null;
  const from = lv.findIndex(v => v > loud * .08), to = lv.findLastIndex(v => v > loud * .06);
  const a = Math.max(0, (from - 3) * n), b = Math.min(d.length, (to + 7) * n), pcm = new Int16Array(b - a), f = r * .012 | 0;
  for (let i = a; i < b; i++) top = Math.max(top, Math.abs(d[i]));
  for (let i = a; i < b; i++) pcm[i - a] = d[i] / top * .9 * 32767 * Math.min(1, (i - a) / f, (b - i) / f);
  return pcm;
}
function stopRec() { if (live) live.stop(); }
async function record() {
  Sound.unlock(); Voice.stop(); msg.textContent = ''; const me = live = { off: false, stop() { this.off = true; } }; paint(); Sound.musicOn(false);
  const key = ITEMS[sel][0], i = sel; let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mr = new MediaRecorder(stream), bits = []; mr.ondataavailable = e => bits.push(e.data);
    const ended = new Promise(r => { mr.onstop = r; }), an = Sound.ac.createAnalyser(); Sound.ac.createMediaStreamSource(stream).connect(an); an.fftSize = 1024;
    const w = new Float32Array(1024); mr.start(); goB.textContent = 'Listening… tap to stop';
    // stop by itself once the voice has gone quiet, or after five seconds
    await new Promise(r => {
      const t0 = performance.now(); let spoke = 0, floor = 1, quiet = 0;
      const t = setInterval(() => {
        an.getFloatTimeDomainData(w); const v = Math.sqrt(w.reduce((a, x) => a + x * x, 0) / 1024), age = performance.now() - t0;
        if (age < 250) floor = Math.min(floor, v); if (v > Math.max(.02, floor * 4)) { spoke = 1; quiet = 0; } else if (spoke) quiet += 50;
        if (me.off || quiet > 650 || age > 5000) { clearInterval(t); r(); }
      }, 50);
    });
    mr.stop(); await ended; stream.getTracks().forEach(t => t.stop()); stream = null;
    const buf = await Sound.ac.decodeAudioData(await new Blob(bits, { type: mr.mimeType }).arrayBuffer()), pcm = tidy(buf);
    if (!pcm) msg.textContent = "I couldn't hear anything. Try again, a little closer.";
    else { await Voice.put(key, pcm, buf.sampleRate); if (sel === i) Voice.say(key); }
  } catch (e) {
    msg.textContent = e.name === 'NotAllowedError' ? "The microphone is blocked here. Allow it for this site in the browser's settings, then try again." : e.name === 'NotFoundError' ? 'No microphone was found on this device.' : !navigator.mediaDevices ? 'Recording needs the game to be opened from its https web address.' : e.message === 'store' ? "This browser won't let the game keep recordings. Private browsing does that." : "That recording didn't work. Please try again.";
  }
  stream?.getTracks().forEach(t => t.stop()); live = null; Sound.musicOn(state.music); paint();
}
goB.onclick = () => live ? stopRec() : record();
$('#hear').onclick = hear;
$('#wipeit').onclick = async () => { await Voice.drop(ITEMS[sel][0]); paint(); };
$('#nxt').onclick = () => { stopRec(); choose(sel + 1); };

// ------------------------------------------------- copy to another device
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
$('#save').onclick = async () => {
  const clips = await Voice.all(); if (!clips.length) { msg.textContent = 'There are no recordings to save yet.'; return; }
  const data = JSON.stringify({ zoo: 1, clips: clips.map(c => ({ key: c.key, rate: c.rate, pcm: b64(new Uint8Array(c.pcm.buffer, c.pcm.byteOffset, c.pcm.byteLength)) })) }), blob = new Blob([data], { type: 'application/json' });
  const dl = window.claude?.use ? await window.claude.use('downloads') : null;
  if (dl) { try { await dl.save({ filename: 'zoo-letters-voice.json', data: blob }); } catch (e) {} return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'zoo-letters-voice.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
};
$('#load').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (d.zoo !== 1) throw 0; let n = 0;
    for (const c of d.clips) if (ITEMS.some(i => i[0] === c.key)) { await Voice.put(c.key, new Int16Array(Uint8Array.from(atob(c.pcm), x => x.charCodeAt(0)).buffer), c.rate); n++; }
    msg.textContent = `${n} recordings added.`;
  } catch (x) { msg.textContent = "That file isn't a set of recordings from this game."; }
  paint(); msg.scrollIntoView({ block: 'center' });
};

// ------------------------------------------------------- open, close, settings
function openGrown(first) {
  Voice.stop(); clearTimeout(idleT); Sound.music(null); $('#hello').hidden = first !== true; $('#nm').value = state.name; $('#mus').checked = state.music; grown.hidden = false; grown.scrollTop = 0; paint();
}
$('#nm').oninput = e => {
  state.name = e.target.value.trim(); save(); const n = nameLetters();
  $('#nmnote').textContent = state.name && !n.length ? 'Please use the letters a to z.' : 'The name and your recordings stay on this device.'; paint();
};
$('#nm').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('#mus').onchange = e => { state.music = e.target.checked; save(); Sound.musicOn(state.music); };
$('#easy').onclick = () => { state.found = 0; state.word = 0; state.done = {}; save(); $('#easy').textContent = 'Done. Back to the easiest.'; setTimeout(() => { $('#easy').textContent = 'Start from the easiest again'; }, 2500); };
$('#done').onclick = () => { stopRec(); document.activeElement?.blur(); grown.hidden = true; Sound.unlock(); Sound.music('calm'); fit(); show('home'); };
