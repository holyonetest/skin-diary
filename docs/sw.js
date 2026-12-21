const assets=["/192.png","/512.png","/apple.png","/flower.svg","/index.html","/manifest.webmanifest","/peony.webp","/assets/index-8VeT8fc0.css","/assets/index-vbkfS_g9.js","/assets/lora-cyrillic-wght-normal-UWPuZLjM.woff2","/assets/lora-latin-wght-normal-BiLcIKcI.woff2","/assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2","/assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2"], version="diary-e7549c8cb7756ab1";
const scope = new URL(self.registration.scope).pathname
const cachePrefix = scope === '/' ? 'diary-' : 'diary-pages-' + scope + '-'
const cacheName = cachePrefix + version
const scopedAssets = assets.map(path => scope + path.slice(1))
self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(scopedAssets))
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(cachePrefix) && (scope !== '/' || !key.startsWith('diary-pages-')) && key !== cacheName) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== location.origin || e.request.method !== 'GET' || url.search) return
  const path = url.pathname === scope ? scope + 'index.html' : url.pathname
  if (scopedAssets.includes(path))
    e.respondWith(caches.open(cacheName).then(async (c) => (await c.match(path)) || fetch(e.request)))
})
