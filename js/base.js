/* La Quête du Chevalier — socle commun.
   Le moteur (game.js) lit tout le contenu dans les registres ci-dessous.
   Les fichiers de contenu/ ne font qu'y AJOUTER des choses : une quête, une arme,
   un boss, une compétence, un personnage, une carte… sans toucher au moteur.
   Mode d'emploi : voir CONTENU.md. */
window.Royaume = (() => {
  "use strict";
  const R = {
    cartes: {},        // id -> { construire() -> carte }
    objets: {},        // id -> { nom, icone, desc }
    armes: {},         // id -> { nom, forme, degats, portee, cadence, ... }
    competences: {},   // id -> { nom, effet, recharge, niveau, ... }
    ennemis: {},       // id -> { pv, vitesse, comportement, boss?, phases?, ... }
    pnj: {},           // id -> { nom, ou, look, paroles, ... }
    quetes: {},        // id -> { nom, type, donneur, objectif, ... }
    ordreQuetes: [],
    evenements: [],    // { id, carte, zone, si, script }
    chapitres: {},     // n -> { titre, sous }
    boutique: [],      // articles de l'échoppe
    prologue: [],      // script joué au début d'une nouvelle partie
    branches: {},      // id -> { nom, icone, desc } (arbre de talents)
    talents: {},       // id -> { branche, nom, rangs, requis, bonus, special, competence }
    ordreTalents: [],
  };

  const need = (d, k, what) => { if (d[k] === undefined) throw new Error(what + " : « " + k + " » manquant"); };

  R.carte = (d) => { need(d, "id", "carte"); R.cartes[d.id] = d; };
  R.objet = (d) => { need(d, "id", "objet"); R.objets[d.id] = d; };
  R.arme = (d) => { need(d, "id", "arme"); R.armes[d.id] = d; };
  R.competence = (d) => { need(d, "id", "compétence"); R.competences[d.id] = d; };
  R.ennemi = (d) => { need(d, "id", "ennemi"); R.ennemis[d.id] = d; };
  R.personnage = (d) => { need(d, "id", "personnage"); R.pnj[d.id] = d; };
  R.quete = (d) => {
    need(d, "id", "quête"); need(d, "objectif", "quête " + d.id);
    R.quetes[d.id] = d; if (!R.ordreQuetes.includes(d.id)) R.ordreQuetes.push(d.id);
  };
  R.evenement = (d) => { need(d, "id", "événement"); R.evenements.push(d); };
  R.chapitre = (d) => { need(d, "n", "chapitre"); R.chapitres[d.n] = d; };
  R.article = (d) => { need(d, "id", "article"); R.boutique.push(d); };
  R.debut = (script) => { R.prologue = script; };
  R.branche = (d) => { need(d, "id", "branche"); R.branches[d.id] = d; };
  R.talent = (d) => {
    need(d, "id", "talent"); need(d, "branche", "talent " + d.id);
    R.talents[d.id] = Object.assign({ rangs: 1, requis: 0, bonus: {} }, d);
    if (!R.ordreTalents.includes(d.id)) R.ordreTalents.push(d.id);
  };

  // ---- outils pour dessiner les cartes en caractères (voir CONTENU.md pour la légende)
  function grid(w, h, fill) {
    const g = [];
    for (let y = 0; y < h; y++) g.push(new Array(w).fill(fill));
    return g;
  }
  const inb = (g, x, y) => y >= 0 && y < g.length && x >= 0 && x < g[0].length;
  function put(g, x, y, c) { if (inb(g, x, y)) g[y][x] = c; }
  function rect(g, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, c); }
  function border(g, c) {
    const w = g[0].length, h = g.length;
    for (let x = 0; x < w; x++) { put(g, x, 0, c); put(g, x, h - 1, c); }
    for (let y = 0; y < h; y++) { put(g, 0, y, c); put(g, w - 1, y, c); }
  }
  function hline(g, x1, x2, y, c) { for (let x = x1; x <= x2; x++) put(g, x, y, c); }
  function vline(g, y1, y2, x, c) { for (let y = y1; y <= y2; y++) put(g, x, y, c); }
  // dispersion déterministe (graine fixe) : la carte est la même à chaque partie
  function scatter(g, c, n, avoid, seed) {
    let s = seed || 1234567;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let tries = 0;
    while (n > 0 && tries < 600) {
      tries++;
      const x = 1 + ((rnd() * (g[0].length - 2)) | 0);
      const y = 1 + ((rnd() * (g.length - 2)) | 0);
      if (g[y][x] === "." && !(avoid && avoid(x, y))) { g[y][x] = c; n--; }
    }
  }
  R.grille = { grid, put, rect, border, hline, vline, scatter, inb };

  return R;
})();
