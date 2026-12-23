const assets=["/192.png","/512.png","/apple.png","/cover.webp","/dawn.webp","/dusk.webp","/flower.svg","/index.html","/katya-192.png","/katya-512.png","/katya.png","/manifest.webmanifest","/peony-bud.webp","/peony-evening.webp","/peony-half.webp","/peony-morning.webp","/peony-open.webp","/peony.webp","/petals.webp","/pouch.webp","/vanity-pouch.webp","/vase.webp","/assets/index-B482Cydh.js","/assets/index-Bs1f99wT.css","/assets/labelReader-XmLFN9UQ.js","/assets/lora-cyrillic-wght-italic-BWw7-oF9.woff2","/assets/lora-cyrillic-wght-normal-UWPuZLjM.woff2","/assets/lora-latin-wght-italic-DBI-iqMr.woff2","/assets/lora-latin-wght-normal-BiLcIKcI.woff2","/assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2","/assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2","/assets/tesseract-core-lstm.wasm-DhgzXyTR.js","/assets/worker.min-32WLk7pY.js","/ocr/eng.traineddata.gz","/ocr/rus.traineddata.gz","/products/P01.webp","/products/P02.webp","/products/P03.webp","/products/P04.webp","/products/P05.webp","/products/P06.webp","/products/P07.webp","/products/P08.webp","/products/P09.webp","/products/P10.webp","/products/P11.webp","/products/P12.webp","/products/P13.webp","/products/P14.webp","/products/P15.webp","/products/P16.webp","/products/P17.webp","/products/P18.webp"], version="diary-cc0d80dd9b732c35";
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
  if (url.origin !== location.origin || e.request.method !== 'GET') return
  const path = url.pathname === scope ? scope + 'index.html' : url.pathname
  if (url.search && path !== scope + 'index.html') return
  if (scopedAssets.includes(path))
    e.respondWith(caches.open(cacheName).then(async (c) => (await c.match(path)) || fetch(e.request)))
})
