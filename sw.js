const CACHE_NAME = "quete-chevalier-v14";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=14",
  "./js/base.js?v=14",
  "./contenu/cartes.js?v=14",
  "./contenu/objets.js?v=14",
  "./contenu/armes.js?v=14",
  "./contenu/competences.js?v=14",
  "./contenu/ennemis.js?v=14",
  "./contenu/boutique.js?v=14",
  "./contenu/personnages.js?v=14",
  "./contenu/quetes.js?v=14",
  "./contenu/histoire.js?v=14",
  "./game.js?v=14",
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
