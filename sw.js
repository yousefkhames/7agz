const CACHE = '7agz-v3';
importScripts('assets/kit-theme.js');
const customLogo = self.KitTheme.logoPath();
const FILES = ['fonts/fonts.css','fonts/Cairo-arabic.woff2','fonts/Cairo-latin.woff2','./', 'index.html', 'styles.css', 'core.js', 'i18n.js', 'app.js', 'assets/logo.svg', 'assets/yk-logo.svg', 'assets/favicon.svg', 'assets/kit-theme.js', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then(async (c) => {
  await c.addAll(FILES);
  if (customLogo) { try { await c.add(customLogo); } catch { /* optional logo */ } }
}).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^7agz-v\d+$/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const url = new URL(e.request.url);
  if (![...FILES, ...(customLogo ? [customLogo] : [])].some((file) => new URL(file, self.registration.scope).pathname === url.pathname)) return;
  const request = new Request(url.origin + url.pathname);
  e.respondWith((async () => {
    const cached = async () => (await caches.open(CACHE)).match(request);
    try {
      const response = await fetch(e.request);
      if (response.ok) {
        try { await (await caches.open(CACHE)).put(request, response.clone()); } catch { /* cache unavailable */ }
        return response;
      }
      return response.status >= 500 ? (await cached()) || response : response;
    } catch {
      return (await cached()) || new Response('Offline', { status: 503 });
    }
  })());
});
