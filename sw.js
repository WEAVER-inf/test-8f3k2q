/* WEAVOID service worker v1.2: network-first for the app page (new versions show up at once when online),
   cache-first for static assets, cached Weaver library. Model weights are cached by WebLLM itself. */
const C = 'weavoid-v8-0-0-beta3';
const CORE = ['./index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './menu_v.png', './menu_fx.png'];
/* 3.2: the map's background thread; optional (a site without it still installs, the page then draws the map itself) */
const OPT = ['./world.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))).then(() => Promise.all(OPT.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('weavoid-v') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });
const root = new URL('./', self.location);
const page = new URL('index.html', root);
const staticPaths = new Set(CORE.slice(1).concat(OPT).map((f) => new URL(f, root).pathname));

self.addEventListener('fetch', (e) => {
  const request = e.request;
  if (request.method !== 'GET') return;
  const u = new URL(request.url);
  const local = u.origin === root.origin;
  const isPage = local && (u.pathname === root.pathname || u.pathname === page.pathname);
  const library = u.origin === 'https://cdn.jsdelivr.net';
  if (!isPage && !library && !(local && staticPaths.has(u.pathname))) return;
  // Keep the worker alive for writes, without making the page wait for the full cache copy.
  let write;
  const response = (async () => {
    const cache = await caches.open(library ? 'weavoid-lib' : C).catch(() => null);
    const key = isPage ? page.href : (library ? request : new URL(u.pathname, root).href);
    const saved = () => cache ? cache.match(key).catch(() => null) : null;
    if (!isPage) {
      const hit = await saved();
      if (hit) return hit;
    }
    let res;
    try {
      res = isPage ? await fetch(request, { cache: 'no-store' }) : await fetch(request);
    } catch (error) {
      const hit = await saved();
      if (hit) return hit;
      throw error;
    }
    if (isPage && !res.ok) return (await saved()) || res;
    if (cache && res.status === 200 && !res.redirected &&
        (!isPage || (res.headers.get('content-type') || '').includes('text/html'))) {
      write = cache.put(key, res.clone()).catch(() => {});
    }
    return res;
  })();
  e.respondWith(response);
  e.waitUntil(response.then(() => write, () => {}));
});
