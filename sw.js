/* Service Worker: macht den Essensplaner offline nutzbar.
   Strategie: erst das Netz fragen (damit Updates sofort ankommen),
   bei fehlendem/langsamem Netz die zuletzt gespeicherte Version nehmen. */
"use strict";

const CACHE = "essensplaner-v31";
const CORE = [
  "./",
  "index.html",
  "style.css",
  "aisles.js",
  "prices.js",
  "fonts/figtree.woff2",
  "allergens.js",
  "vegetarisch.js",
  "library.js",
  "zutaten.js",
  "reste.js",
  "vorrat.js",
  "angebote.js",
  "picker.js",
  "app.js",
  "sync.js",
  "manifest.webmanifest",
  "data/recipes.json",
  "kuechen/afrikanisch.webp", "kuechen/amerikanisch.webp", "kuechen/asiatisch.webp", "kuechen/deutsch.webp", "kuechen/franzoesisch.webp", "kuechen/indisch.webp", "kuechen/italienisch.webp", "kuechen/latein.webp", "kuechen/mexikanisch.webp", "kuechen/mittelmeer.webp", "kuechen/orientalisch.webp", "kuechen/sonstige.webp",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/favicon-32.png",
];
const TIMEOUT_MS = 4000;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheKey(request) {
  // Abfrage-Parameter ignorieren, damit z.B. "./?source=pwa" die Startseite findet
  const url = new URL(request.url);
  url.search = "";
  return url.href;
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Rezeptbilder usw. direkt laden

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = cacheKey(req);
    // no-cache: immer beim Server (Revalidierung) nachfragen, nicht den HTTP-Cache des Browsers nehmen
    const network = fetch(req.url, { cache: "no-cache" }).then(res => {
      if (res && res.ok && res.type === "basic") cache.put(key, res.clone());
      return res;
    });
    network.catch(() => {}); // Fehler wird unten behandelt
    // Offline/langsam: nach TIMEOUT_MS auf den Cache ausweichen, falls vorhanden
    const timeout = new Promise(resolve => setTimeout(resolve, TIMEOUT_MS));
    try {
      const res = await Promise.race([network, timeout.then(() => null)]);
      if (res) return res;
      const cached = await cache.match(key);
      return cached || await network;
    } catch (e) {
      const cached = await cache.match(key) || (req.mode === "navigate" ? await cache.match(new URL("./", self.location).href) : null);
      if (cached) return cached;
      throw e;
    }
  })());
});
