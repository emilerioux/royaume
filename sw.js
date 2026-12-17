const CACHE_NAME = "quete-chevalier-v20";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=20",
  "./js/palette.js?v=20",
  "./js/batiments.js?v=20",
  "./js/persos.js?v=20",
  "./js/chevalier.js?v=20",
  "./js/ennemis.js?v=20",
  "./js/sol.js?v=20",
  "./js/decor.js?v=20",
  "./js/base.js?v=20",
  "./contenu/cartes.js?v=20",
  "./contenu/objets.js?v=20",
  "./contenu/armes.js?v=20",
  "./contenu/competences.js?v=20",
  "./contenu/ennemis.js?v=20",
  "./contenu/boutique.js?v=20",
  "./contenu/personnages.js?v=20",
  "./contenu/quetes.js?v=20",
  "./contenu/histoire.js?v=20",
  "./contenu/talents.js?v=20",
  "./game.js?v=20",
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
