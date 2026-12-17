const CACHE_NAME = "quete-chevalier-v21";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=21",
  "./js/palette.js?v=21",
  "./js/sons.js?v=21",
  "./js/batiments.js?v=21",
  "./js/persos.js?v=21",
  "./js/chevalier.js?v=21",
  "./js/ennemis.js?v=21",
  "./js/sol.js?v=21",
  "./js/decor.js?v=21",
  "./js/base.js?v=21",
  "./contenu/cartes.js?v=21",
  "./contenu/objets.js?v=21",
  "./contenu/armes.js?v=21",
  "./contenu/competences.js?v=21",
  "./contenu/ennemis.js?v=21",
  "./contenu/boutique.js?v=21",
  "./contenu/personnages.js?v=21",
  "./contenu/quetes.js?v=21",
  "./contenu/histoire.js?v=21",
  "./contenu/talents.js?v=21",
  "./game.js?v=21",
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
