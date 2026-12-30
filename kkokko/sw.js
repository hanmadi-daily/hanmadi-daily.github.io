const CACHE = 'kkokko-20261230b';
const PRECACHE = ['./', './index.html', './kk.css', './kk-standalone.css', './kk.js', './kk-news.js', './kk-history.js', './kk-math.js', './kk-math-quiz.js', './kk-history-quiz.js', './kk-crossword.js', './kk-game.js', './kk-page.js', './entries.json', './game.json', './news.json', './history.json', './math.json', './math_quiz.json', './history_quiz.json', './data/crossword.json'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith('kkokko-') && key !== CACHE).map(key => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

// 한마디 sw.js 와 같은 방식: 네트워크 먼저, 실패하면 이 캐시에서.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch (err) {
      const hit = await cache.match(request);
      if (hit) return hit;
      if (request.mode === 'navigate') {
        const home = (await cache.match('./index.html')) || (await cache.match('./'));
        if (home) return home;
      }
      throw err;
    }
  })());
});
