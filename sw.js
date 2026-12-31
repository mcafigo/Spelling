// keeps the game playable offline; change V whenever any file changes
const V='zoo-1',F=["./", "index.html", "game.css", "data.js", "sound.js", "voice.js", "game.js", "grown.js", "manifest.webmanifest", "quicksand.woff2", "voice.mp3", "icon-192.png", "icon-512.png", "a-ant.webp", "a-bat.webp", "a-bug.webp", "a-bunny.webp", "a-cat.webp", "a-dog.webp", "a-elephant.webp", "a-fox.webp", "a-giraffe.webp", "a-hen.webp", "a-koala.webp", "a-lion.webp", "a-monkey.webp", "a-penguin.webp", "a-pig.webp", "a-snake.webp", "a-tiger.webp", "a-van.webp", "a-zebra.webp", "bg_meadow.jpg", "board.webp", "flower.webp", "gate.webp", "heart.webp", "letters-capital.webp", "letters-small.webp", "ring.webp", "star.webp"];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
// only tidy up this game's own old copies: other games share the same web address
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('zoo-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  e.respondWith(caches.open(V).then(async c=>{const hit=await c.match(e.request,{ignoreSearch:true});if(hit)return hit;const r=await fetch(e.request);if(r.ok&&r.status===200)c.put(e.request,r.clone());return r}));
});
