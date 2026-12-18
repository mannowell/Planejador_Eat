/* Service worker do Planejador Alimentar.
   Cache do app shell próprio + bibliotecas CDN (Font Awesome/Chart.js/
   Tesseract), para a app abrir offline depois da primeira visita.
   APIs (TheMealDB, Spoonacular, MyMemory) NUNCA são cacheadas: sem rede,
   as receitas simplesmente não carregam e os dados locais continuam a
   funcionar. Os dados do utilizador vivem no localStorage, fora daqui. */
const CACHE = "planejador-eat-shell-v1";
const SHELL = [
  ".", "index.html", "styles.css", "utils.js", "app.js", "pwa.js",
  "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png",
  "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
];
const CDN_HOSTS = ["cdnjs.cloudflare.com", "cdn.jsdelivr.net"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET") return;
  if (url.origin !== self.location.origin && !CDN_HOSTS.includes(url.hostname)) return;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() => caches.match("index.html")));
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request)
        .then((response) => {
          if (response.ok || response.type === "opaque") {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
