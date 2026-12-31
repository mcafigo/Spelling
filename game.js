'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const stage = $('#stage'), fx = $('#fx');
const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const shuffle = a => { a = [...a]; for (let i = a.length; i--;) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const again = (e, cls, ms) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); if (ms) setTimeout(() => e.classList.remove(cls), ms); };

// ---------------------------------------------------------------- saved state
const KEY = 'zoo-letters-1';
const state = { name: '', met: false, music: true, found: 0, word: 0, done: {} };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
// the letters of the name: a capital first, then small ones; anything that isn't a-z is left out
const plain = s => s.normalize('NFD').replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').replace(/[^a-zA-Z]/g, '').toLowerCase();
const nameLetters = () => [...plain(state.name)].slice(0, 12).map((c, i) => i ? c : c.toUpperCase());

// ------------------------------------------- stage: always landscape, any size
let W = 0, H = 0, turned = false;
function fit() {
  const iw = innerWidth, ih = innerHeight; turned = ih > iw;
  W = Math.max(iw, ih); H = Math.min(iw, ih);
  stage.style.setProperty('--w', W); stage.style.setProperty('--h', H);
  stage.style.transform = turned ? `translateX(${iw}px) rotate(90deg)` : 'none';
  const d = Math.min(devicePixelRatio || 1, 1.5); fx.width = W * d; fx.height = H * d; fx.d = d;
}
const pt = e => turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
function box(e) { const r = e.getBoundingClientRect(); return turned ? { x: r.top, y: innerWidth - r.right, w: r.height, h: r.width } : { x: r.left, y: r.top, w: r.width, h: r.height }; }
const put = (e, x, y, w, h) => { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = w + 'px'; e.style.height = h + 'px'; return e; };

const HOME = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M8 50L46 14Q50 10 54 14L92 50Q96 56 88 57H82V84Q82 90 76 90H62V68Q62 58 50 58Q38 58 38 68V90H24Q18 90 18 84V57H12Q4 56 8 50Z" fill="#2c7a3c"/></svg>';
const EAR = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 38H30L54 16V84L30 62H12Z" fill="#2c7a3c"/><path d="M66 36Q76 50 66 64M78 24Q98 50 78 76" fill="none" stroke="#2c7a3c" stroke-width="8" stroke-linecap="round"/></svg>';
const COG = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="25" fill="none" stroke="#2c7a3c" stroke-width="15"/>' + [0, 45, 90, 135].map(a => `<path d="M50 6V20M50 80V94" stroke="#2c7a3c" stroke-width="15" stroke-linecap="round" transform="rotate(${a} 50 50)"/>`).join('') + '</svg><i>Hold for grown-ups</i>';
const pic = n => { const i = new Image(); i.src = n + '.webp'; i.alt = ''; i.draggable = false; return i; };

// ------------------------------------------------------------------- letters
// GLYPH[ch] = [left, top, right, bottom] of the letter inside its square of the sheet, as fractions
const low = c => c.toLowerCase();
const sheetPos = c => { const i = low(c).charCodeAt(0) - 97; return `${i % 7 / 6 * 100}% ${(i / 7 | 0) / 3 * 100}%`; };
const sheet = c => `url(${c === low(c) ? 'letters-small' : 'letters-capital'}.webp)`;
function glyph(c, hole) {
  const e = el('div', 'gl ' + (hole ? 'hole' : 'lt')); e.ch = c;
  if (hole) { const i = el('i'); i.style.webkitMaskImage = i.style.maskImage = sheet(c); i.style.webkitMaskPosition = i.style.maskPosition = sheetPos(c); e.append(i); }
  else { e.style.backgroundImage = sheet(c); e.style.backgroundPosition = sheetPos(c); }
  return e;
}
// put a letter with its visible middle at (x, y), or on a baseline
function at(e, x, y, s, baseline) {
  const g = GLYPH[e.ch], mx = (g[0] + g[2]) / 2, my = baseline ? .7 : (g[1] + g[3]) / 2;
  e.style.setProperty('--s', s); e.style.left = x - mx * s * .8 + 'px'; e.style.top = y - my * s + 'px'; e.s = s; return e;
}
const gw = c => (GLYPH[c][2] - GLYPH[c][0]) * .8;

// write letters centred in a box; returns each one's middle x, the size and the baseline
function lay(chars, x, y, w, h, gap = .07, max = 9e9) {
  const units = chars.reduce((a, c) => a + gw(c), 0) + gap * (chars.length - 1);
  const top = Math.min(...chars.map(c => GLYPH[c][1])), bot = Math.max(...chars.map(c => GLYPH[c][3]));
  const s = Math.min(w / units, h / (bot - top), max), base = y + h / 2 + (.7 - (top + bot) / 2) * s;
  let cx = x + (w - units * s) / 2; const xs = chars.map(c => { const m = cx + gw(c) * s / 2; cx += (gw(c) + gap) * s; return m; });
  return { xs, s, base };
}

// ----------------------------------------------------------- floating sparkles
const PIC = {}; ['star', 'flower', 'heart'].forEach(n => { PIC[n] = pic(n); });
const COL = ['#fff', '#ffd84f', '#ff8fc0', '#bff2ff', '#c9f58a'];
let parts = [], dirty = false, last = 0;
function burst(x, y, n = 16, power = 1) {
  if (parts.length > 260) parts.splice(0, 60);
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = rnd(.15, .62) * H * power; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .1 * H, r: rnd(.014, .036) * H, a: rnd(0, 6), va: rnd(-2, 2), life: rnd(.9, 1.8), t: 0, pic: Math.random() < .5 ? pick(['star', 'flower', 'heart']) : '', col: pick(COL) }); }
}
const burstAt = (e, n, p) => { const b = box(e); burst(b.x + b.w / 2, b.y + b.h / 2, n, p); };
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (!parts.length && !dirty) return;
  const c = fx.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fx.width, fx.height); c.scale(fx.d, fx.d);
  parts = parts.filter(p => (p.t += dt) < p.life); dirty = parts.length > 0;
  for (const p of parts) {
    const k = Math.exp(-1.6 * dt); p.vx *= k; p.vy = p.vy * k + .35 * H * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
    const f = p.t / p.life, r = p.r * Math.min(1, p.t * 9) * (f > .6 ? (1 - f) / .4 : 1); if (r < .5) continue;
    c.save(); c.translate(p.x, p.y); c.rotate(p.pic ? p.a : Math.sin(p.a) * .3);
    if (p.pic) { if (PIC[p.pic].naturalWidth) c.drawImage(PIC[p.pic], -r, -r, r * 2, r * 2); }
    else { const q = r * .16; c.fillStyle = p.col; c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(q, -q, r, 0); c.quadraticCurveTo(q, q, 0, r); c.quadraticCurveTo(-q, q, -r, 0); c.quadraticCurveTo(-q, -q, 0, -r); c.fill(); }
    c.restore();
  }
}

// small hands press, slide and let go anywhere, so act on touch, not on click
function tap(e, f) {
  e.addEventListener('pointerdown', ev => { ev.stopPropagation(); f(ev); });
  e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); f(ev); } });
}
function animal(n, h, x, base) { // stands with its feet on `base`, centred on x
  const [aw, ah] = SIZE[n], e = el('button', 'an'); e.append(pic('a-' + n)); e.setAttribute('aria-label', n); e.n = n;
  return put(e, x - h * aw / ah / 2, base - h, h * aw / ah, h);
}
const homeButton = s => { const b = el('button', 'round hm', HOME); b.setAttribute('aria-label', 'Home'); tap(b, () => { Sound.tap(); go('home'); }); s.append(b); return b; };
function sayButton(s, f, css) { const b = el('button', 'round say', EAR); b.setAttribute('aria-label', 'Hear it again'); b.style.cssText = css; tap(b, f); s.append(b); return b; }

// each scene gets a fresh number; anything still running from an old one stops
let scene = '', busy = false, run = 0;
const later = (f, ms) => { const r = run; setTimeout(() => r === run && f(), ms); };
let idleT; // if nothing happens for a while, ask again, twice at most
function idle(f, n = 2) { clearTimeout(idleT); const r = run; if (n) idleT = setTimeout(() => { if (r === run && !document.hidden && $('#grown').hidden) { f(); idle(f, n - 1); } }, 11000); }

// -------------------------------------------------------------- spelling board
// Used by the name and the words: letters in a tray, holes in a wooden sign.
class Speller {
  constructor(root, chars, o) {
    Object.assign(this, { root, chars, o, misses: 0, left: chars.length });
    const [bx, by, bw, bh] = o.board; this.board = put(el('div', 'board'), bx, by, bw, bh); this.board.append(pic('board')); root.append(this.board);
    // the planks fill this part of the board picture
    const fx_ = bx + bw * .12, fw = bw * .76, fy = by + bh * .155, fh = bh * .50, L = lay(chars, fx_, fy, fw, fh);
    this.s = L.s; this.base = L.base;
    this.slots = chars.map((c, i) => {
      const h = at(glyph(c, true), L.xs[i], L.base, L.s, true); root.append(h); const w = gw(c) * L.s;
      const b = put(el('div', 'blank'), L.xs[i] - w / 2 - H * .01, L.base - .47 * L.s, w + H * .02, .5 * L.s); if (o.blank) { h.hidden = true; root.append(b); }
      return { c, x: L.xs[i], y: L.base - .23 * L.s, w, hole: h, blank: b, done: null };
    });
    let mix = shuffle([...chars, ...(o.extra || [])]); for (let k = 0; k < 9 && mix.length > 1 && mix.join() === chars.join(); k++) mix = shuffle(mix);
    const n = mix.length, pad = H * .018, th = Math.min(H * .205, H * .98 - o.trayTop - pad * 2), tw = Math.min(H * .21, (o.trayMax - pad * (n + 1)) / n);
    const full = n * tw + (n + 1) * pad, tx = Math.min(Math.max(o.trayMid - full / 2, H * .02), W - full - H * .02);
    this.tray = put(el('div', 'tray'), tx, o.trayTop, full, th + pad * 2); root.append(this.tray);
    this.tiles = mix.map(c => {
      const t = el('button', 'tile'); t.style.width = tw + 'px'; t.style.height = th + 'px'; t.setAttribute('aria-label', 'Letter ' + c);
      const g = GLYPH[c]; t.append(at(glyph(c), tw / 2, th / 2, Math.min(th * 1.75, tw * .86 / gw(c), th * .88 / (g[3] - g[1]))));
      const T = { c, t, used: false }; t.addEventListener('pointerdown', e => this.grab(e, T)); t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.fly(T); } });
      this.tray.append(t); return T;
    });
    Speller.now = this;
  }
  open(c) { return this.slots.filter(s => !s.done && s.c === c); }
  grab(e, T) {
    e.preventDefault(); if (this.d || T.used || this.over) return;
    try { e.target.releasePointerCapture(e.pointerId); } catch (x) {}
    const p = pt(e), g = glyph(T.c); g.classList.add('drag'); this.root.append(g); T.t.classList.add('used');
    this.d = { id: e.pointerId, T, g, p, p0: p, far: 0 }; this.follow(); Sound.pop(); Voice.say('l:' + low(T.c)); this.o.touched?.();
  }
  follow() { const { g, p } = this.d; at(g, p.x, p.y - H * .05, Math.max(this.s, H * .3)); }
  move(e) { const d = this.d; if (!d || d.id !== e.pointerId) return; d.p = pt(e); d.far = Math.max(d.far, Math.hypot(d.p.x - d.p0.x, d.p.y - d.p0.y)); this.follow(); }
  up(e) {
    const d = this.d; if (!d || d.id !== e.pointerId) return; this.d = null;
    const x = d.p.x, y = d.p.y - H * .05, dist = s => Math.hypot(s.x - x, (s.y - y) * .8), free = this.slots.filter(s => !s.done).sort((a, b) => dist(a) - dist(b));
    const mine = free.find(s => s.c === d.T.c), near = mine && dist(mine) < Math.max(mine.w * .75, H * .2) && (free[0] === mine || dist(mine) < mine.w * .6);
    if (near && e.type !== 'pointercancel') return this.snap(d.T, d.g, mine);
    const b = box(d.T.t), back = d.g.animate([{ transform: 'none' }, { transform: `translate(${b.x + b.w / 2 - x}px,${b.y + b.h / 2 - y}px) scale(.6)` }], { duration: 260, easing: 'ease-out' });
    back.onfinish = () => { d.g.remove(); d.T.t.classList.remove('used'); };
    if (d.far > H * .06) { this.misses++; Sound.off(); }
    if (mine) this.hint(mine); // show her where it goes
  }
  hint(s) { s.hole.hidden = false; s.blank.remove(); again(s.hole, 'glow', 2600); }
  fly(T) { const s = this.open(T.c)[0]; if (T.used || this.over || !s) return; T.t.classList.add('used'); const g = glyph(T.c); this.root.append(g); this.snap(T, g, s); }
  snap(T, g, s) {
    T.used = true; T.t.disabled = true; s.done = g; s.hole.hidden = true; s.blank.remove(); g.classList.remove('drag'); at(g, s.x, this.base, this.s, true); again(g, 'plop', 360);
    burst(s.x, s.y, 14, .7); Sound.pop(); Sound.sparkle(); const word = !--this.left;
    if (word) this.over = true;
    Voice.say('l:' + low(T.c), 250).then(() => { if (word && Speller.now === this) this.finish(); });
  }
  async finish() {
    const r = run; this.tray.classList.add('away');
    for (const s of this.slots) { again(s.done, 'boing', 560); if (!await Voice.say('l:' + low(s.c), 120) || r !== run) { if (r !== run) return; } }
    this.slots.forEach((s, i) => setTimeout(() => again(s.done, 'boing', 560), i * 70)); this.o.done(this);
  }
  layoutGone() { if (this.d) { this.d.g.remove(); this.d = null; } }
}
addEventListener('pointermove', e => Speller.now?.move(e)); addEventListener('pointerup', e => Speller.now?.up(e)); addEventListener('pointercancel', e => Speller.now?.up(e));

const scenes = {};
// ---------------------------------------------------------------------- home
scenes.home = root => {
  const w = Math.min(W * .325, H * .66), signs = [...root.querySelectorAll('.sign')], my = nameLetters();
  signs.forEach((s, i) => {
    s.replaceChildren(); s.classList.remove('go'); put(s, W * [.18, .5, .82][i] - w / 2, H * (i === 1 ? .15 : .12), w, w * 1.16); s.classList.add('ring');
    const f = el('div', 'face'); f.style.background = `radial-gradient(circle at 40% 25%,#fff,${['#ffd9a0', '#bfe8ff', '#ffd0e2'][i]} 85%)`; s.append(f, pic('ring'));
    const write = (ch, x, y, ww, hh) => { const L = lay(ch, x * w, y * w, ww * w, hh * w, .05); ch.forEach((c, k) => s.append(at(glyph(c), L.xs[k], L.base, L.s, true))); };
    const inner = (n, x, y, h) => { const p = pic('a-' + n), [aw, ah] = SIZE[n]; p.className = 'in'; put(p, x * w, y * w, h * w * aw / ah, h * w); s.append(p); };
    if (i === 0) write(my.length ? my : ['a', 'b', 'c'], .22, .24, .56, .32);
    if (i === 1) { inner('monkey', .19, .25, .44); write(['m'], .60, .20, .2, .2); }
    if (i === 2) { write(['v', 'a', 'n'], .27, .15, .46, .2); inner('van', .23, .37, .38); }
  });
  root.querySelectorAll('.an').forEach(a => a.remove());
  for (const [n, h, x] of [['lion', .30, .34], [pick(Object.keys(SIZE).filter(n => n !== 'lion' && alive(n))), .27, .66]]) { const a = animal(n, H * h, W * x, H * .97); tap(a, () => { again(a, 'hop', 620); poke(n); burstAt(a, 8, .5); Voice.say('w:' + n); }); root.append(a); }
};
// ------------------------------------------------------------------- her name
scenes.name = (root, fresh) => {
  root.replaceChildren(); homeButton(root); const chars = nameLetters(), long = chars.length > 6;
  const bh = H * .665, bw = Math.min(bh * 1.692 * (long ? 1.35 : 1.1), W * (long ? .74 : .69)), bx = W - bw - W * .008;
  const lion = animal('lion', Math.min(H * .61, (bx + W * .04) * 1.2), 0, H * .95); lion.style.left = W * .012 + 'px'; root.append(lion);
  tap(lion, () => { again(lion, 'hop', 620); Sound.giggle(); burstAt(lion, 8, .5); });
  const ask = () => Voice.say('p:name'), mid = bx + bw / 2;
  sayButton(root, () => { Sound.tap(); Voice.say('p:name', 200, 'name'); }, `left:calc(var(--u)*3 + max(56px,var(--u)*13) + var(--u)*2.5);top:calc(var(--u)*3)`);
  new Speller(root, chars, {
    board: [bx, H * .015, bw, bh], trayTop: H * .715, trayMid: long ? W * .5 : mid, trayMax: long ? W * .96 : bw, touched: () => idle(ask),
    done: async sp => {
      clearTimeout(idleT); lion.classList.add('yay'); Sound.whoosh(); sp.slots.forEach(s => burst(s.x, s.y, 16)); const r = run;
      await Voice.say('name', 200, pick(['p:hooray', 'p:did', 'p:well'])); if (r !== run) return;
      later(() => lion.classList.remove('yay'), 1600); later(() => show('name'), 4200);
    },
  });
  if (fresh) { later(ask, 500); idle(ask); }
};
// ------------------------------------------------------------------ sound hunt
// The first letters are the ones she knows, then the ones in her name.
const order = () => [...new Set([...'va', ...plain(state.name), ...'mslptzfdcbhkergnjowiuyq'])];
const TARGET = {
  a: ['ant', 'apple'], b: ['bat', 'bug', 'bunny', 'bus', 'bed', 'boat', 'box', 'bear', 'banana'], c: ['cat', 'cow', 'cup'], d: ['dog', 'duck', 'digger'], e: ['elephant', 'egg'],
  f: ['fox', 'fish'], g: ['goat'], h: ['hen', 'hat', 'helicopter'], i: ['igloo'], j: ['jam', 'jet'], k: ['koala', 'kangaroo', 'key'], l: ['lion', 'log', 'lemon'], m: ['monkey', 'mop', 'map'],
  n: ['net', 'nest'], o: ['octopus'], p: ['penguin', 'pig', 'pan', 'pen'], q: ['queen'], r: ['rat', 'robot', 'rocket'], s: ['snake', 'sun', 'sock'], t: ['tiger', 'tent', 'tub'], u: ['umbrella'],
  v: ['van', 'vase'], w: ['web', 'wombat'], y: ['yak'], z: ['zebra'],
}; // giraffe, train, tractor and drum start with trickier sounds, so they only ever appear as other choices
// other first sounds a child could fairly give a picture (mug for cup, plane for jet), so it is never the wrong answer to them
const ALSO = {
  bunny: 'r', bug: 'il', ant: 'bi', hen: 'cb', dog: 'p', cat: 'k', koala: 'cb', giraffe: 'gj', penguin: 'b', monkey: 'ac', van: 'cb', cow: 'kmb', cup: 'kmt', digger: 'bet', boat: 'sy', jet: 'pa', helicopter: 'c',
  rocket: 's', jam: 'sr', pan: 'f', box: 'cp', web: 'sc', log: 'wt', net: 'b', pen: 'b', tub: 'b', umbrella: 'b', nest: 'be', lemon: 'f', vase: 'f', mop: 'b', fish: 'cn', goat: 'b', yak: 'bc', rat: 'm', bear: 't', octopus: 's',
  wombat: 'b', kangaroo: 'crw', key: 'cg', queen: 'cklpe', train: 'cj', tractor: 'cj', drum: 'j', igloo: 'hs', egg: 'c',
};
const THINGS = 'van apple bus bed boat box banana cup digger egg hat helicopter igloo jam jet key log lemon mop map net nest pan pen robot rocket sun sock tent tub umbrella vase web train tractor drum'.split(' ');
const alive = n => !THINGS.includes(n), VEHICLES = ['van', 'bus', 'jet', 'train', 'digger', 'tractor', 'helicopter', 'boat'];
const poke = n => alive(n) ? Sound.giggle() : Sound.pop();
const starts = (n, c) => n[0] === c || (ALSO[n] || '').includes(c);
let hunted = '';
const known = () => order().filter(c => TARGET[c]).slice(0, 3 + (state.found / 3 | 0));
scenes.hunt = (root, fresh, keep) => {
  root.replaceChildren(); homeButton(root);
  const pool = known(), c = keep?.c || pick(pool.filter(x => x !== hunted)); hunted = c;
  const right = keep?.right || pick(TARGET[c]), total = state.found < 6 ? 3 : 4;
  const names = keep?.names || shuffle([right, ...shuffle(Object.keys(SIZE).filter(n => !starts(n, c))).slice(0, total - 1)]);
  scenes.hunt.keep = { c, right, names };
  const w = Math.min(W * .3, H * .56), sign = put(el('div', 'ring sign'), W * .115, H * .06, w, w * 1.16), f = el('div', 'face'); f.style.background = 'radial-gradient(circle at 40% 25%,#fff,#ffe3a3 85%)'; sign.append(f, pic('ring'));
  const L = lay([c], w * .27, w * .2, w * .46, w * .42); const big = at(glyph(c), L.xs[0], L.base, L.s, true); sign.append(big); root.append(sign);
  const prompt = ['p:find', 60, 'l:' + c], ask = () => { again(big, 'boing', 560); return Voice.say(...prompt); };
  tap(sign, () => { Sound.tap(); ask(); });
  sayButton(root, () => { Sound.tap(); ask(); }, `left:${W * .115 + w * .76}px;top:${H * .06 + w * .62}px`);
  const spots = total === 3 ? [[.64, .56, .44], [.34, .965, .45], [.80, .965, .47]] : [[.555, .53, .43], [.83, .54, .42], [.36, .965, .43], [.72, .965, .45]];
  // keep the back row on the grass: the scenery is cropped on long, thin phones
  spots.forEach(s => { if (s[1] < .8) s[1] = .5 + (s[1] - .47) * Math.max(1, W / H / 1.6); });
  let over = false, wrong = 0;
  const all = names.map((n, i) => {
    let [x, y, h] = spots[i]; const [aw, ah] = SIZE[n]; h = Math.min(H * h * (n === 'giraffe' ? 1.12 : VEHICLES.includes(n) ? .82 : alive(n) ? 1 : .88), W * .25 * ah / aw);
    const a = animal(n, h, W * x, H * y); a.classList.add('in'); a.style.animationDelay = i * .12 + 's'; a.style.zIndex = y > .8 ? 4 : 2; root.append(a); setTimeout(() => { a.classList.remove('in'); a.style.animationDelay = ''; }, 1100);
    tap(a, async () => {
      if (over) { again(a, 'hop', 620); return; }
      if (n === right) {
        over = true; clearTimeout(idleT); all.forEach(o => o.classList.remove('look')); a.classList.add('yay'); a.style.zIndex = 6; Sound.whoosh(); burstAt(a, 40); state.found++; save(); const r = run;
        await Voice.say('l:' + c, 120, 'w:' + n, 200, pick(['p:yes', 'p:hooray', 'p:did', 'p:well'])); if (r !== run) return;
        later(() => show('hunt'), 1100);
      } else {
        wrong++; again(a, 'no', 520); Sound.off(); idle(ask);
        if (wrong > 1) all.find(o => o.n === right).classList.add('look'); // help after two tries
        Voice.say(...Voice.line('t:' + n, 'w:' + n), 350, ...prompt);
      }
    });
    return a;
  });
  if (fresh) { later(ask, 700); idle(ask); }
};
// ---------------------------------------------------------------- build a word
// sounded-out words only; the four-letter ones come last
const WORDS = 'van cat bus pig sun dog cup hen hat fox bed bat jam bug net rat box pan jet log tub map pen mop web tent nest drum'.split(' ');
scenes.word = (root, fresh, keep) => {
  root.replaceChildren(); homeButton(root);
  const word = WORDS[state.word % WORDS.length], times = Math.max(state.done[word] || 0, state.word / 8 | 0); // gets harder as more words are made
  const extra = keep?.extra || (times ? shuffle([...'mstlpfdbo'].filter(c => !word.includes(c))).slice(0, times > 2 ? 2 : 1) : []); scenes.word.keep = { extra };
  const gW = Math.min(W * .47, H * .80), gH = gW * 700 / 900, gx = W * .015, gb = H * .90; // the gate
  const h = VEHICLES.includes(word) ? gW * .80 * SIZE[word][1] / SIZE[word][0] : Math.min(gH * 1.06, gW * .86 * SIZE[word][1] / SIZE[word][0]), lift = alive(word) || ['van', 'bus', 'sun', 'cup', 'web'].includes(word) ? 0 : Math.max(0, Math.min(gH * .46, gH * 1.35 - h, gb - gH * .07 - h - H * .04)), // hold flatter things up, so the gate doesn't hide them
    a = animal(word, h, gx + gW / 2, gb - gH * .07 - lift); if (lift) a.classList.add('up'); root.append(a);
  const gate = put(el('div', 'gate'), gx, gb - gH, gW, gH); gate.append(pic('gate')); root.append(gate);
  tap(a, () => { again(a, 'hop', 620); poke(word); });
  const bh = Math.min(H * .50, W * .47 / 1.692 * 1.12), bw = Math.min(W * .485, bh * 1.692 * 1.2), bx = W - bw - W * .012, by = H * .17;
  const ask = () => { again(ear, 'talk', 2600); return Voice.say(...Voice.line('m:' + word, 'p:make', 'w:' + word)); };
  const ear = sayButton(root, () => { Sound.tap(); ask(); }, 'right:calc(var(--u)*3);top:calc(var(--u)*3)');
  new Speller(root, [...word], {
    board: [bx, by, bw, bh], trayTop: H * .715, trayMid: bx + bw / 2, trayMax: bw * 1.02, extra, blank: times > 3, touched: () => idle(ask),
    done: async () => {
      clearTimeout(idleT); const r = run; state.done[word] = (state.done[word] || 0) + 1; state.word++; save();
      Sound.rise(); gate.classList.add('open'); a.classList.add('out'); if (word !== 'jet') a.classList.remove('up'); await Voice.say('w:' + word, 250); if (r !== run) return;
      const b = { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight }, rides = word === 'van' || word === 'bus', leaves = rides || word === 'jet', k = leaves ? 1.12 : 1.18;
      put(a, b.x + W * .04, b.y + b.h - b.h * k + H * .05 + (word === 'jet' ? 0 : lift), b.w * k, b.h * k); a.classList.add('yay'); burstAt(a, 50); Sound.whoosh();
      if (rides) { // friends jump on the roof, then off they go
        a.classList.remove('yay'); const vw = b.w * k, vh = b.h * k;
        [['giraffe', .30, 1.02], ['lion', .50, .78], ['monkey', .74, .72]].forEach(([n, x, hh], i) => { const p = pic('a-' + n), ph = vh * hh * (word === 'bus' ? .72 : 1); p.className = 'rider'; p.style.cssText = `height:${ph}px;width:${ph * SIZE[n][0] / SIZE[n][1]}px;left:${x * vw}px;top:${word === 'bus' ? .06 * vh - ph * .66 : -vh * (n === 'giraffe' ? .50 : .36)}px;transform:translateX(-50%);z-index:0`; a.prepend(p); p.animate([{ opacity: 0, translate: `0 ${-H * .3}px` }, { opacity: 1, translate: '0 0' }], { duration: 450, delay: 150 + i * 200, easing: 'cubic-bezier(.4,0,.6,1.4)', fill: 'backwards' }); later(Sound.pop, 550 + i * 200); });
      }
      await Voice.say(pick(['p:yes', 'p:hooray', 'p:did', 'p:well']), leaves ? 1100 : 900); if (r !== run) return;
      if (leaves) { Sound.jingle(); a.classList.remove('yay'); a.classList.add('drive'); void a.offsetWidth; a.style.left = -a.offsetWidth * 1.4 + 'px'; if (word === 'jet') a.style.top = -a.offsetHeight * .6 + 'px'; }
      later(() => show('word'), leaves ? 2500 : 1100);
    },
  });
  if (fresh) { later(ask, 700); idle(ask); }
};

// ------------------------------------------------------------ moving around
function show(n, keep) {
  run++; Voice.stop(); clearTimeout(idleT); Speller.now?.layoutGone(); Speller.now = null; scene = n;
  $$('.scene').forEach(s => s.classList.toggle('on', s.id === n)); scenes[n]($('#' + n), !keep, keep);
}
function go(n, wait = 0) {
  if (busy) return; busy = true;
  setTimeout(() => { $('#wipe').classList.add('on'); setTimeout(() => { show(n); $('#wipe').classList.remove('on'); busy = false; }, 300); }, wait);
}
$$('.sign[data-go]').forEach(s => tap(s, () => {
  if (busy) return; again(s, 'go', 520); Sound.whoosh(); burstAt(s, 26);
  if (s.dataset.go === 'name' && !nameLetters().length) return setTimeout(openGrown, 450);
  go(s.dataset.go, 420);
}));
// the cog needs a long press, so small fingers don't open it
const cog = $('#cog'); cog.innerHTML = COG; let holdT = 0;
const letGo = () => { if (!holdT) return; clearInterval(holdT); holdT = 0; cog.style.setProperty('--p', 0); };
cog.addEventListener('pointerdown', e => { e.stopPropagation(); letGo(); const t0 = performance.now(); again(cog, 'tip', 2500); holdT = setInterval(() => { const p = (performance.now() - t0) / 11; cog.style.setProperty('--p', Math.min(100, p)); if (p >= 100) { letGo(); openGrown(); } }, 30); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(k => cog.addEventListener(k, letGo));
cog.addEventListener('keydown', e => { if (e.key === 'Enter') openGrown(); });

function relayout() { const w = W, h = H; fit(); if (scene && (w !== W || h !== H) && !(Speller.now && Speller.now.over)) show(scene, scenes[scene].keep || true); }
let rT; addEventListener('resize', () => { if (!$('#grown').hidden) return; clearTimeout(rT); rT = setTimeout(relayout, 120); });
document.addEventListener('visibilitychange', () => { Voice.stop(); Sound.pause(document.hidden); });
document.addEventListener('contextmenu', e => e.preventDefault());

// ---------------------------------------------------------------- start-up
fit(); requestAnimationFrame(frame);
(async () => {
  const bar = $('#bar i'); let n = 0; const files = [...FILES, 'voice.mp3'];
  const step = () => { bar.style.width = 4 + 96 * ++n / files.length + '%'; };
  window.keepPics = await Promise.all(files.map(async f => {
    try {
      if (f.endsWith('.mp3')) { Voice.setMade(await (await fetch(f)).arrayBuffer()); return; }
      const i = new Image(); i.src = f; await i.decode(); return i;
    } catch (e) { console.warn('could not load ' + f); } finally { step(); }
  }));
  await Voice.loadMine(); show('home'); $('#start').classList.add('ready');
})();
tap($('#play'), () => {
  Sound.unlock(); Sound.musicOn(state.music); Sound.music('calm'); Voice.ready(); setTimeout(Sound.sparkle, 80); $('#start').classList.add('gone');
  if (!state.met) { state.met = true; save(); setTimeout(() => openGrown(true), 500); }
});
try { if (window.top === window && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
