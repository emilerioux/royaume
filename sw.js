const CACHE_NAME = "quete-chevalier-v19";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=19",
  "./js/palette.js?v=19",
  "./js/batiments.js?v=19",
  "./js/persos.js?v=19",
  "./js/chevalier.js?v=19",
  "./js/ennemis.js?v=19",
  "./js/sol.js?v=19",
  "./js/decor.js?v=19",
  "./js/base.js?v=19",
  "./contenu/cartes.js?v=19",
  "./contenu/objets.js?v=19",
  "./contenu/armes.js?v=19",
  "./contenu/competences.js?v=19",
  "./contenu/ennemis.js?v=19",
  "./contenu/boutique.js?v=19",
  "./contenu/personnages.js?v=19",
  "./contenu/quetes.js?v=19",
  "./contenu/histoire.js?v=19",
  "./contenu/talents.js?v=19",
  "./game.js?v=19",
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
