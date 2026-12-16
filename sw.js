const CACHE_NAME = "quete-chevalier-v18";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=17",
  "./js/palette.js?v=17",
  "./js/batiments.js?v=17",
  "./js/persos.js?v=17",
  "./js/ennemis.js?v=17",
  "./js/sol.js?v=17",
  "./js/decor.js?v=17",
  "./js/base.js?v=17",
  "./contenu/cartes.js?v=17",
  "./contenu/objets.js?v=17",
  "./contenu/armes.js?v=17",
  "./contenu/competences.js?v=17",
  "./contenu/ennemis.js?v=17",
  "./contenu/boutique.js?v=17",
  "./contenu/personnages.js?v=17",
  "./contenu/quetes.js?v=17",
  "./contenu/histoire.js?v=17",
  "./contenu/talents.js?v=17",
  "./game.js?v=17",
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
