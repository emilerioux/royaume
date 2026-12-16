const CACHE_NAME = "quete-chevalier-v15";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=15",
  "./js/palette.js?v=15",
  "./js/batiments.js?v=15",
  "./js/persos.js?v=15",
  "./js/sol.js?v=15",
  "./js/decor.js?v=15",
  "./js/base.js?v=15",
  "./contenu/cartes.js?v=15",
  "./contenu/objets.js?v=15",
  "./contenu/armes.js?v=15",
  "./contenu/competences.js?v=15",
  "./contenu/ennemis.js?v=15",
  "./contenu/boutique.js?v=15",
  "./contenu/personnages.js?v=15",
  "./contenu/quetes.js?v=15",
  "./contenu/histoire.js?v=15",
  "./game.js?v=15",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-180.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  e.respondWith(caches.match(e.request).then((cached) => cached || fetch(e.request)));
});
