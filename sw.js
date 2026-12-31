// Keeps the app working without internet, and adds the two headers that let
// Whisper use more than one processor core (GitHub Pages cannot send them).
const CACHE = 'sermonizer-1';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/reference.js', 'js/audio.js', 'js/online.js', 'js/live.js',
  'js/recorder-worklet.js', 'js/listen-worker.js', 'data/kjv.json', 'data/bsb.json',
  'vendor/transformers.js', 'vendor/ort.wasm.min.mjs', 'vendor/ort-wasm-simd-threaded.mjs',
  'vendor/ort-wasm-simd-threaded.wasm', 'manifest.webmanifest', 'fonts/cormorant-garamond-latin-400-italic.woff2', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Only this app's old caches: the Whisper download lives in its own cache.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sermonizer-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function withHeaders(res) {
  if (!res || res.status === 0 || res.type === 'opaqueredirect') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const big = /\/(vendor|data)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(e.request, { ignoreSearch: true });
    if (big) { const hit = await saved(); if (hit) return withHeaders(hit); }
    try {
      // Always ask the server for the newest page and style, never a stale browser copy.
      const res = await fetch(big ? e.request : new Request(e.request.url, { cache: 'no-cache' }));
      if (res.ok) cache.put(e.request, res.clone());
      return withHeaders(res);
    } catch (err) {
      const hit = await saved();
      if (hit) return withHeaders(hit);
      throw err;
    }
  })());
});
