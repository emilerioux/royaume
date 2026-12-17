/* La Quête du Chevalier — RPG médiéval en vue de dessus, hors ligne.
   Ce fichier est le MOTEUR (déplacement, combat, rendu, dialogues, sauvegarde).
   Toute l'histoire — cartes, quêtes, PNJ, armes, compétences, ennemis, boss — vit
   dans contenu/*.js. Pour ajouter du contenu, voir CONTENU.md. */
(() => {
  "use strict";

  // ---------------------------------------------------------------- constantes
  const TILE = 16;
  const SAVE_KEY = "quete-chevalier-v2";   // v2 : refonte de l'histoire (les sauvegardes v1 ne sont plus lues)
  const cv = document.getElementById("c");
  const ctx = cv.getContext("2d");
  if (window.Palette) Palette.brancher(ctx);   // palette limitée (js/palette.js)
  // résolution réelle : 1 unité de jeu = autant de pixels physiques qu'à l'écran (net sur téléphone)
  let DPR = Math.min(window.devicePixelRatio || 1, 2);
  let DPR_MAX = 3.5;   // abaissé automatiquement si l'appareil n'arrive pas à suivre
  let VIEW_W = 240, VIEW_H = 400;
  ctx.imageSmoothingEnabled = true;

  // grain de toile (pré-rendu une fois)
  const grainCv = document.createElement("canvas");
  grainCv.width = grainCv.height = 96;
  (() => {
    const g = grainCv.getContext("2d");
    const im = g.createImageData(96, 96);
    for (let i = 0; i < im.data.length; i += 4) {
      const v = 118 + Math.random() * 80;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  })();

  // ambiance : fondu village doré (nord) <-> forêt fraîche (sud) sur la carte continue,
  // + réglages fixes pour la grotte et les intérieurs.
  const AMB = { village: [255, 214, 150, 0.10], foret: [110, 140, 105, 0.145] };
  const ZONE = {
    grotte: { tint: "rgba(20,26,44,0.44)", vig: 0.58, torch: true },
    interieur: { tint: "rgba(58,40,22,0.16)", vig: 0.50, hearth: true },
  };

  // Palette « À ciel ouvert » : terreuse, désaturée, lumière chaude / ombres froides
  const COL = {
    grass: "#77854a", grass2: "#748249", grassDark: "#586a35", grassRim: "#aebf7a",
    flower: "#e6dcc0",
    path: "#ab8e63", path2: "#a2855b", pathDark: "#6f5a3c",
    water: "#3f606a", water2: "#7fa6a6", waterRim: "#cdd8cf",
    floor: "#4a4236", floor2: "#413a30", floorDark: "#2a251d",
    wallTop: "#a8a294", wall: "#7c7768", wallDark: "#4e4a40",
    wood: "#7a5a38", woodDark: "#4a3722",
    roof: "#b0704a", roofDark: "#6f3c26", roofRim: "#e0b48a",
    tree: "#57713a", tree2: "#5c7534", treeDark: "#3a5020", treeRim: "#b8c979",
    trunk: "#5f4529", trunkDark: "#3a2a19",
    stone: "#a9a08a", stoneDark: "#5c564b",
    steel: "#9aa0a6", steelDark: "#45484e", steelLit: "#c8cdd2",
    skin: "#d7a978",
    shadow: "rgba(26,30,38,0.24)",
  };

  // ---------------------------------------------------------------- contenu (dossier contenu/)
  // Tout ce qui est « histoire » vit dans contenu/*.js et passe par window.Royaume :
  // le moteur ne connaît aucune quête, aucun PNJ, aucune arme en dur.
  const R = window.Royaume;
  const SOLID = new Set(["T", "#", "H", "R", "w", "S", "o", "C", "K", "f", "t", "b", "k", "v", "h", "c", "y", "l", "r", "n", "L", "*"]);
  const isSolidChar = (c) => SOLID.has(c);
  const MAPS = {};
  for (const id in R.cartes) {
    const m = R.cartes[id].construire();
    m.w = m.g[0].length; m.h = m.g.length;
    m.signs = m.signs || {}; m.transitions = m.transitions || [];
    m.enemies = m.enemies || []; m.wells = m.wells || []; m.sol = m.sol || [];
    MAPS[id] = m;
  }
  const objNom = (id) => (R.objets[id] && R.objets[id].nom) || id;
  const pnjNom = (id) => (R.pnj[id] && R.pnj[id].nom) || id;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const val = (v) => (typeof v === "function" ? v(S) : v);
  // expérience nécessaire pour passer du niveau n au niveau n+1
  // Total cumulé : Nv 2 = 100, Nv 3 = 260, Nv 4 = 480, Nv 5 = 760, Nv 6 = 1100, Nv 8 = 1960.
  // Repère : fin du chapitre 1 ≈ 500 XP (Nv 4), fin du chapitre 2 ≈ 1300 XP (Nv 6).
  const xpPour = (n) => 100 + (n - 1) * 60;

  // ---------------------------------------------------------------- état
  let state = "title"; // title | play | dialogue | menu | shop | over | talents | quetes
  let mapId = "village";
  let map = MAPS.village;
  let cam = { x: 0, y: 0 };
  let time = 0;

  const player = {
    x: 0, y: 0, dir: "down", moving: false, anim: 0, gait: 0,
    hp: 3, maxHp: 3, gold: 0,
    level: 1, xp: 0, force: 0,
    arme: "bois", armes: { bois: 0 },      // id de l'arme -> niveau d'amélioration
    comps: [], comp: null, cd: 0, cdMax: 1, // compétences apprises, active, recharge
    bag: [], iframe: 0, kb: { x: 0, y: 0 },
    attack: 0, atkLen: 12, attackDir: "down", swing: 0, smashed: false,
    spin: 0, dash: 0, dashDir: { x: 0, y: 1 },
    points: 0, talents: {}, rempartUse: false,   // arbre de talents (contenu/talents.js)
  };
  let quest = {};   // id -> { state: locked|available|active|ready|done, progress }
  let world = freshWorld();
  let enemies = [];
  let pickups = [];
  let shopBought = {};
  let curNpcs = [];       // PNJ présents sur la carte (recalculé à chaque image)
  const fx = [];          // particules, nombres flottants, anneaux…
  // progression : niveaux en attente d'affichage, dernier coup reçu, récupération, enchaînements
  const lvlQueue = [];
  let lastHurt = -1e9, regenT = 0, comboN = 0, comboT = -1e9;

  // ---------------------------------------------------------------- talents (contenu/talents.js)
  const rang = (id) => player.talents[id] || 0;
  function bonus(k) {
    let s = 0;
    for (const id in player.talents) { const t = R.talents[id]; if (t && t.bonus && t.bonus[k]) s += t.bonus[k] * player.talents[id]; }
    return s;
  }
  function aSpecial(sp) {
    for (const id in player.talents) { const t = R.talents[id]; if (t && t.special === sp && player.talents[id] > 0) return true; }
    return false;
  }
  function pointsBranche(b) {
    let n = 0;
    for (const id in player.talents) if (R.talents[id] && R.talents[id].branche === b) n += player.talents[id];
    return n;
  }
  const talentDebloque = (t) => pointsBranche(t.branche) >= (t.requis || 0);
  const peutApprendre = (id) => { const t = R.talents[id]; return !!t && player.points > 0 && rang(id) < t.rangs && talentDebloque(t); };
  function apprendreTalent(id) {
    if (!peutApprendre(id)) return false;
    const t = R.talents[id];
    player.talents[id] = rang(id) + 1;
    player.points--;
    if (t.bonus && t.bonus.coeurs) { player.maxHp += t.bonus.coeurs; player.hp = Math.min(player.maxHp, player.hp + t.bonus.coeurs); }
    if (t.competence && !player.comps.includes(t.competence)) { player.comps.push(t.competence); if (!player.comp) player.comp = t.competence; }
    updateHud(); save();
    return true;
  }

  // ---------------------------------------------------------------- bestiaire : paliers par type d'ennemi
  const PALIERS = [{ n: 10, xp: 20 }, { n: 25, xp: 40, degat: 1 }, { n: 50, xp: 80, degat: 1 }];
  function bonusBestiaire(type) {
    const k = (world.kills && world.kills[type]) || 0;
    let d = 0; for (const p of PALIERS) if (p.degat && k >= p.n) d += p.degat;
    return d;
  }
  let ambient = [];       // oiseaux, papillons, lucioles
  let shake = 0, hitStop = 0;

  const input = { mx: 0, my: 0, attack: false, interact: false, skill: false, roll: null, arme: false };
  let atkHeld = false; // bouton ⚔️ maintenu -> attaques enchaînées
  let hurtFx = 0;      // minuteur du flash rouge quand on encaisse
  let leftHanded = false;
  try { leftHanded = localStorage.getItem("quete-lefty") === "1"; } catch (e) {}

  // ---------------------------------------------------------------- parties (3 emplacements)
  // Chaque emplacement a sa clé : SAVE_KEY-1, -2, -3. La partie en cours garde ses options
  // (nom, difficulté, une seule vie, couleurs du chevalier) et son temps de jeu.
  const SLOTS = 3;
  const slotKey = (n) => SAVE_KEY + "-" + n;
  // couleurs proposées, prises dans la palette NA16 pour qu'elles restent fidèles
  const COULEURS = {
    cape:   [["#9d303b", "Pourpre"], ["#17434b", "Nuit"], ["#647d34", "Forêt"], ["#70377f", "Améthyste"], ["#9a6348", "Rouille"], ["#3e2137", "Corbeau"]],
    tabard: [["#34859d", "Azur"], ["#9d303b", "Écarlate"], ["#647d34", "Mousse"], ["#70377f", "Royal"], ["#e4943a", "Ocre"], ["#f5edba", "Ivoire"]],
    plume:  [["#b8402e", "Rouge"], ["#f5edba", "Blanc"], ["#e4943a", "Orange"], ["#c0c741", "Or"], ["#7ec4c1", "Ciel"], ["#70377f", "Violet"]],
  };
  const NOMS_COUL = { cape: "Cape", tabard: "Tabard", plume: "Plumet" };
  const DIFFS = {
    facile:    { nom: "Facile", coeurs: 5, coup: 0, coeurChance: 0.4, or: 1.5, desc: "5 cœurs au départ, plus de cœurs et d'or laissés par les ennemis." },
    normal:    { nom: "Normal", coeurs: 3, coup: 0, coeurChance: 0.22, or: 1, desc: "L'aventure telle qu'elle a été pensée." },
    difficile: { nom: "Difficile", coeurs: 3, coup: 0.5, coeurChance: 0.1, or: 1, desc: "Les ennemis frappent plus fort et les cœurs sont rares." },
  };
  const KNIGHT_BASE = { armure: true, peau: "#e2b48a", cheveux: "#5a3a22", cape: "#9d303b", tabard: "#34859d", plume: "#b8402e" };
  function partieParDefaut(slot) {
    return { slot, nom: "Partie " + slot, diff: "normal", uneVie: false,
      couleurs: { cape: KNIGHT_BASE.cape, tabard: KNIGHT_BASE.tabard, plume: KNIGHT_BASE.plume },
      temps: 0, date: Date.now(), cree: Date.now() };
  }
  let partie = null;
  let lookChevalier = Object.assign({}, KNIGHT_BASE);
  function majLook() { lookChevalier = Object.assign({}, KNIGHT_BASE, partie ? partie.couleurs : {}); }
  const diff = () => DIFFS[(partie && partie.diff) || "normal"] || DIFFS.normal;

  function lireSlot(n) {
    try { const d = JSON.parse(localStorage.getItem(slotKey(n))); return d && d.player ? d : null; } catch (e) { return null; }
  }
  function dernierSlot() {
    let best = 0, bd = -1;
    for (let n = 1; n <= SLOTS; n++) { const d = lireSlot(n); if (d) { const t = (d.partie && d.partie.date) || 0; if (t > bd) { bd = t; best = n; } } }
    return best;
  }
  function slotLibre() { for (let n = 1; n <= SLOTS; n++) if (!lireSlot(n)) return n; return 0; }
  function effacerSlot(n) { try { localStorage.removeItem(slotKey(n)); } catch (e) {} }
  // l'ancienne sauvegarde unique (avant les emplacements) devient la partie 1
  (function migrer() {
    try {
      const old = localStorage.getItem(SAVE_KEY);
      if (!old) return;
      if (!localStorage.getItem(slotKey(1))) {
        const d = JSON.parse(old);
        if (d && d.player) { d.partie = partieParDefaut(1); localStorage.setItem(slotKey(1), JSON.stringify(d)); }
      }
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {}
  })();

  // ---------------------------------------------------------------- sauvegarde
  function freshWorld() {
    return { flags: {}, vus: {}, coffres: {}, ramasse: {}, heure: "jour", chapitre: 1, kills: {}, lieux: {}, feu: null };
  }
  function freshQuests() {
    const q = {};
    for (const id of R.ordreQuetes) q[id] = { state: "locked", progress: 0 };
    return q;
  }
  function save() {
    if (state === "title" || !partie || partie.morte) return false;
    partie.date = Date.now();
    try {
      localStorage.setItem(slotKey(partie.slot), JSON.stringify({
        partie: { nom: partie.nom, diff: partie.diff, uneVie: partie.uneVie, couleurs: partie.couleurs,
          temps: Math.round(partie.temps), date: partie.date, cree: partie.cree },
        mapId,
        player: {
          x: player.x, y: player.y, dir: player.dir,
          hp: player.hp, maxHp: player.maxHp, gold: player.gold,
          level: player.level, xp: player.xp, force: player.force,
          arme: player.arme, armes: player.armes, comps: player.comps, comp: player.comp,
          bag: player.bag, points: player.points, talents: player.talents, rempartUse: player.rempartUse,
        },
        quest, world, shopBought,
      }));
      return true;
    } catch (e) { return false; }
  }
  function hasSave() { return dernierSlot() > 0; }
  function resetPlayer() {
    Object.assign(player, {
      dir: "down", hp: 3, maxHp: 3, gold: 0, level: 1, xp: 0, force: 0,
      arme: "bois", armes: { bois: 0 }, comps: [], comp: null, cd: 0, bag: [],
      iframe: 0, attack: 0, spin: 0, dash: 0, kb: { x: 0, y: 0 }, moving: false,
      points: 0, talents: {}, rempartUse: false,
      an: Chevalier.etat(), step: 0, attackA: Math.PI / 2, atkBuf: 0, atkFin: -99,   // animation (js/chevalier.js)
      charge: 0, spinFort: false, bash: 0, bashCd: 0, bashA: 0, courant: false,       // attaque chargée, coup de bouclier, attaque en courant
      roul: 0, roulCd: 0, roulDir: { x: 0, y: 1 },                                     // roulade d'esquive
    });
    lvlQueue.length = 0; lastHurt = -1e9; regenT = 0; comboN = 0;
  }
  function loadGame(n) {
    n = n || dernierSlot();
    const d = n ? lireSlot(n) : null;
    if (!d) return newGame();
    partie = Object.assign(partieParDefaut(n), d.partie || {}, { slot: n, morte: false });
    partie.couleurs = Object.assign(partieParDefaut(n).couleurs, partie.couleurs || {});
    majLook();
    resetPlayer();
    const p = d.player || {};
    Object.assign(player, {
      dir: p.dir || "down", hp: p.hp || 3, maxHp: p.maxHp || 3, gold: p.gold || 0,
      level: p.level || 1, xp: p.xp || 0, force: p.force || 0,
      arme: R.armes[p.arme] ? p.arme : "bois", armes: p.armes || { bois: 0 },
      comps: p.comps || [], comp: p.comp || null, bag: p.bag || [],
      points: p.points || 0, talents: p.talents || {}, rempartUse: !!p.rempartUse,
    });
    quest = Object.assign(freshQuests(), d.quest || {});
    world = Object.assign(freshWorld(), d.world || {});
    shopBought = d.shopBought || {};
    const id = MAPS[d.mapId] ? d.mapId : "village";
    enterMap(id, (p.x || 0) / TILE - 0.5, (p.y || 0) / TILE - 0.5);
    refreshQuests();
    startPlay();
  }
  // opts : { slot, nom, diff, uneVie, couleurs } (tout est optionnel)
  function newGame(opts) {
    opts = opts || {};
    const slot = opts.slot || slotLibre() || 1;
    partie = Object.assign(partieParDefaut(slot), opts, { slot, temps: 0, date: Date.now(), cree: Date.now(), morte: false });
    partie.couleurs = Object.assign(partieParDefaut(slot).couleurs, opts.couleurs || {});
    if (!DIFFS[partie.diff]) partie.diff = "normal";
    majLook();
    resetPlayer();
    player.maxHp = player.hp = diff().coeurs;
    quest = freshQuests();
    world = freshWorld();
    world.lieux["carte:village"] = true;
    shopBought = {};
    state = "play";
    enterMap("village", MAPS.village.spawn.x, MAPS.village.spawn.y);
    refreshQuests();
    startPlay();
    save();                                   // l'emplacement est pris dès le départ
    runScript(R.prologue, "", showFirstHint);
  }
  function showFirstHint() {
    try {
      if (localStorage.getItem("quete-tuto")) return;
      localStorage.setItem("quete-tuto", "1");
    } catch (e) {}
    const fh = document.getElementById("firsthint");
    if (!fh) return;
    fh.hidden = false;
    setTimeout(() => { fh.hidden = true; }, 3600);
  }

  // ---------------------------------------------------------------- cartes : entrée
  function enterMap(id, tx, ty) {
    // un objet d'histoire lâché (clé du boss…) ne doit jamais se perdre en quittant la carte
    for (const p of pickups) if (p.kind === "item" && !p.got) giveItem(p.item);
    mapId = id;
    map = MAPS[id];
    player.x = Math.max(TILE, Math.min((map.w - 1.5) * TILE, tx * TILE + TILE / 2));
    player.y = Math.max(TILE, Math.min((map.h - 1.5) * TILE, ty * TILE + TILE / 2));
    player.kb.x = player.kb.y = 0;
    player.attack = 0; player.spin = 0; player.dash = 0; player.bash = 0; player.charge = 0; player.spinFort = false; player.roul = 0;
    if (player.an) { player.an.dir = player.dir; player.an.faceA = Chevalier.ANG[player.dir] || Math.PI / 2; player.an.trail.length = 0; player.an.mortT = -1; player.an.hurtT = 99; }
    footDust.length = 0;
    fx.length = 0;
    enemies = [];
    for (const e of map.enemies) {
      const def = R.ennemis[e.type];
      if (!def) continue;
      if (def.unique && world.flags[def.unique]) continue;
      if (e.si && !e.si(S)) continue;
      const en = makeEnemy(e.type, e.x * TILE + TILE / 2, e.y * TILE + TILE / 2);
      if (!def.boss && !def.unique && def.elite !== false && Math.random() < CHANCE_ELITE) rendreElite(en);
      enemies.push(en);
    }
    pickups = [];
    curNpcs = npcsHere();
    spawnAmbient();
    updateCamera(true);
    if (state !== "title") decouvrir("carte:" + id, map.name, map.decouverteXp != null ? map.decouverteXp : map.interior ? 3 : 12);
    save();
  }
  // lieux découverts : une fois par partie, un peu d'XP (cartes entières + coins nommés : map.lieux)
  function decouvrir(id, nom, xp) {
    if (!world.lieux || world.lieux[id]) return;
    world.lieux[id] = true;
    if (!xp) return;
    toast("📍 " + nom + " · +" + xp + " XP");
    gainXp(xp);
  }
  let lieuxT = 0;
  function verifierLieux(dt) {
    if (!map.lieux || (lieuxT += dt) < 10) return;
    lieuxT = 0;
    const tx = player.x / TILE, ty = player.y / TILE;
    for (const l of map.lieux) if (tx >= l.x0 && tx < l.x1 + 1 && ty >= l.y0 && ty < l.y1 + 1) decouvrir("lieu:" + l.id, l.nom, l.xp);
  }
  // récupération hors combat : ½ cœur de temps en temps, plus vite avec le niveau et le talent Second vent
  function regenHorsCombat(dt) {
    if (player.hp <= 0 || player.hp >= player.maxHp) { regenT = 0; return; }
    let danger = time - lastHurt < 480;
    if (!danger) for (const e of enemies) if (!e.dead && Math.hypot(e.x - player.x, e.y - player.y) < Math.max(80, e.aggro)) { danger = true; break; }
    if (danger) { regenT = 0; return; }
    regenT += dt;
    const periode = Math.max(180, 600 - (player.level - 1) * 24) / (1 + bonus("regen"));
    if (regenT >= periode) {
      regenT = 0;
      player.hp = Math.min(player.maxHp, player.hp + 0.5);
      floatText(player.x, player.y - 24, "+½ ❤", "#ff9fb0");
      updateHud();
    }
  }

  // une version « élite » : plus coriace, frappe un peu plus fort, rapporte bien plus
  const CHANCE_ELITE = 0.12;
  function rendreElite(e) {
    e.elite = true;
    e.hp = e.maxHp = Math.ceil(e.maxHp * 2.5);
    e.dmg += 0.5;
    e.gold = [e.gold[0] * 2, e.gold[1] * 2 + 1];
    e.aggro *= 1.15;
  }
  function makeEnemy(type, x, y) {
    const d = R.ennemis[type];
    return {
      type, def: d, x, y, hp: d.pv, maxHp: d.pv,
      speed: d.vitesse, r: d.rayon, dmg: d.degats, aggro: d.aggro, gold: d.or || [0, 0],
      dessin: d.dessin || type, comportement: d.comportement || "poursuite", phase: -1,
      dir: "down", flash: 0, kb: { x: 0, y: 0 }, stun: 0, lastSwing: -1,
      wander: { x: 0, y: 0 }, wanderT: 0,
      ch: { st: "idle", t: 90, vx: 0, vy: 0 },   // état de la charge (boss)
    };
  }

  // ---------------------------------------------------------------- collision
  function solidAt(px, py) {
    const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
    return isSolidChar(map.g[ty][tx]);
  }
  function moveEntity(ent, dx, dy, halfW, halfH) {
    if (dx) {
      const nx = ent.x + dx;
      const side = dx > 0 ? nx + halfW : nx - halfW;
      if (!solidAt(side, ent.y - halfH + 1) && !solidAt(side, ent.y + halfH - 1) && !solidAt(side, ent.y)) ent.x = nx;
    }
    if (dy) {
      const ny = ent.y + dy;
      const side = dy > 0 ? ny + halfH : ny - halfH;
      if (!solidAt(ent.x - halfW + 1, side) && !solidAt(ent.x + halfW - 1, side) && !solidAt(ent.x, side)) ent.y = ny;
    }
  }

  // ---------------------------------------------------------------- scripts : dialogues, choix, scènes
  // Un script est une liste d'étapes (voir CONTENU.md) :
  //   "texte"                      réplique du personnage qui parle
  //   { n: "Pia", t: "texte" }     réplique d'un autre (n: "" = narration)
  //   { q: "question", choix: [{ t, si?, faire?, puis: [script] }] }
  //   { faire: (S) => … }          action (donner un objet, poser un drapeau…)
  //   { si: (S) => …, alors: [..], sinon: [..] }
  //   { attendre: 40 }  { fondu: (S) => … }  { titre: "Chapitre 2", sous: "…" }
  const dlgEl = document.getElementById("dialogue");
  const dlgName = document.getElementById("dlg-name");
  const dlgText = document.getElementById("dlg-text");
  const dlgHint = document.getElementById("dlg-hint");
  const dlgChoices = document.getElementById("dlg-choices");
  const cardEl = document.getElementById("card");
  let scr = null;   // { queue, name, cb, mode, wait, cardT, opts }
  let typeFull = "", typeI = 0;

  function runScript(steps, name, cb) {
    if (!steps || !steps.length) { if (cb) cb(); return; }
    if (scr) {                       // déjà un script en cours : on s'insère juste après l'étape actuelle
      scr.queue.unshift(...steps);
      if (cb) scr.queue.splice(steps.length, 0, { faire: cb });
      return;
    }
    scr = { queue: steps.slice(), name: name || "", cb: cb || null, mode: "", wait: 0, cardT: 0, opts: [] };
    state = "dialogue";
    atkHeld = false;
    nextStep();
  }
  function showLine(name, text) {
    scr.mode = "line";
    dlgEl.hidden = false; dlgChoices.hidden = true; dlgHint.hidden = false;
    dlgEl.classList.toggle("narration", !name);
    dlgName.textContent = name;
    typeFull = text; typeI = REDUCED ? text.length : 0;
    dlgText.textContent = text.slice(0, typeI);
  }
  function advanceDialogue() {
    if (!scr) return;
    if (scr.mode === "line") {
      if (typeI < typeFull.length) { typeI = typeFull.length; dlgText.textContent = typeFull; return; }
      nextStep();
    } else if (scr.mode === "card" && scr.cardT > 45) {
      cardEl.hidden = true; nextStep();
    }
  }
  function nextStep() {
    while (scr && scr.queue.length) {
      const st = scr.queue.shift();
      if (st == null) continue;
      if (typeof st === "string") { showLine(scr.name, st); return; }
      if (typeof st === "function") { st(S); continue; }
      if (st.faire) { st.faire(S); continue; }
      if (st.si) { const br = st.si(S) ? st.alors : st.sinon; if (br) scr.queue.unshift(...br); continue; }
      if (st.choix) { showChoices(st); return; }
      if (st.t !== undefined) { showLine(st.n !== undefined ? st.n : scr.name, st.t); return; }
      if (st.attendre) { dlgEl.hidden = true; scr.mode = "wait"; scr.wait = st.attendre; return; }
      if (st.fondu) { doFondu(st.fondu); return; }
      if (st.titre) { showCard(st.titre, st.sous); return; }
      if (st.dit) { scr.queue.unshift(...st.dit); continue; }
    }
    if (scr) endScript();
  }
  function endScript() {
    dlgEl.hidden = true; dlgChoices.hidden = true;
    const cb = scr.cb; scr = null;
    if (state === "dialogue") state = "play";
    refreshQuests(); updateHud(); save();
    if (cb) cb();
  }
  function showChoices(st) {
    scr.mode = "choice";
    dlgEl.hidden = false; dlgHint.hidden = true;
    dlgEl.classList.toggle("narration", !st.n);
    dlgName.textContent = st.n || "";
    dlgText.textContent = st.q || "";
    dlgChoices.innerHTML = "";
    dlgChoices.hidden = false;
    scr.opts = st.choix.filter((c) => !c.si || c.si(S));
    scr.opts.forEach((c, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "choice";
      b.innerHTML = '<span class="ck">' + (i + 1) + "</span><span>" + esc(c.t) + "</span>";
      b.addEventListener("click", (e) => { e.stopPropagation(); choose(i); });
      dlgChoices.appendChild(b);
    });
  }
  function choose(i) {
    if (!scr || scr.mode !== "choice" || !scr.opts[i]) return;
    const c = scr.opts[i];
    dlgChoices.hidden = true;
    scr.mode = "";
    if (c.puis) scr.queue.unshift(...c.puis);
    if (c.faire) c.faire(S);
    nextStep();
  }
  function showCard(t, s) {
    scr.mode = "card"; scr.cardT = 0;
    dlgEl.hidden = true;
    cardEl.querySelector(".ct").textContent = t;
    cardEl.querySelector(".cs").textContent = s || "";
    cardEl.hidden = false;
    cardEl.classList.remove("on"); void cardEl.offsetWidth; cardEl.classList.add("on");
  }
  function doFondu(fn) {
    scr.mode = "fade";
    dlgEl.hidden = true;
    if (REDUCED) { fn(S); curNpcs = npcsHere(); spawnAmbient(); nextStep(); return; }
    fadeEl.classList.add("on");
    setTimeout(() => {
      fn(S); curNpcs = npcsHere(); spawnAmbient(); updateCamera(true);
      setTimeout(() => {
        fadeEl.classList.remove("on");
        setTimeout(() => { if (scr && scr.mode === "fade") nextStep(); }, 320);
      }, 420);
    }, 360);
  }
  function updateScript(dt) {
    if (!scr) { state = "play"; return; }
    if (scr.mode === "line" && typeI < typeFull.length) {
      typeI = Math.min(typeFull.length, typeI + dt * 1.8);
      dlgText.textContent = typeFull.slice(0, typeI | 0);
    } else if (scr.mode === "wait") {
      scr.wait -= dt; if (scr.wait <= 0) nextStep();
    } else if (scr.mode === "card") {
      scr.cardT += dt; if (scr.cardT > 240) { cardEl.hidden = true; nextStep(); }
    }
  }
  // compat : ancien appel
  function startDialogue(name, lines, cb) { runScript(lines, name, cb); }

  // ---------------------------------------------------------------- toasts
  const toastsEl = document.getElementById("toasts");
  function toast(msg) {
    const d = document.createElement("div");
    d.className = "toast";
    d.textContent = msg;
    toastsEl.appendChild(d);
    setTimeout(() => d.remove(), 2100);
  }

  // ---------------------------------------------------------------- sac, or, progression
  function hasItem(it) { return player.bag.includes(it); }
  function giveItem(it, silent) {
    if (!hasItem(it)) player.bag.push(it);
    if (!silent) { toast("Objet reçu : " + objNom(it)); Sons.jouer("objet"); }
    refreshQuests();
    save();
  }
  function removeItem(it) {
    const i = player.bag.indexOf(it);
    if (i >= 0) player.bag.splice(i, 1);
  }
  function gainGold(n) { player.gold += n; toast("+" + n + " or"); updateHud(); }
  function addMaxHp(n) {
    player.maxHp += n; player.hp = player.maxHp;
    toast("Cœur maximal +" + n); updateHud();
  }
  function giveWeapon(id) {
    const w = R.armes[id]; if (!w) return;
    if (player.armes[id] === undefined) player.armes[id] = 0;
    player.arme = id;
    toast("Nouvelle arme : " + w.nom);
    Sons.jouer("objet");
    updateHud(); save();
  }
  function learnSkill(id) {
    const c = R.competences[id]; if (!c) return;
    if (player.comps.includes(id)) { toast("Tu maîtrises déjà : " + c.nom); return; }
    player.comps.push(id);
    if (!player.comp) player.comp = id;
    toast("Compétence : " + c.nom + " (bouton ✦)");
    burst(player.x, player.y, "level");
    updateHud(); save();
  }
  const curWeapon = () => R.armes[player.arme] || R.armes.bois;
  function weaponDmg() {
    const w = curWeapon(), lv = player.armes[player.arme] || 0;
    let d = w.degats + player.force + bonus("force");
    for (let i = 0; i < lv; i++) d += (w.ameliorations && w.ameliorations[i] && w.ameliorations[i].degats) || 0;
    return d;
  }
  function gainXp(n) {
    n = Math.max(1, Math.round(n * (1 + bonus("xp"))));
    player.xp += n;
    floatText(player.x, player.y - 22, "+" + n + " XP", "#d8eca8");
    while (player.xp >= xpPour(player.level)) {
      player.xp -= xpPour(player.level);
      player.level++;
      levelUp();
    }
    updateHud(); save();
  }
  function levelUp() {
    burst(player.x, player.y, "level");
    Sons.jouer("niveau");
    player.hp = player.maxHp;
    player.points++;
    lvlQueue.push(player.level);
  }

  // ---------------------------------------------------------------- quêtes (contenu/quetes.js)
  const Q = (id) => quest[id] || (quest[id] = { state: "locked", progress: 0 });
  const rendreA = (q) => q.rendre || q.donneur;
  function objectifAtteint(id) {
    const o = R.quetes[id].objectif, st = Q(id);
    if (o.tuer) return st.progress >= o.n;
    if (o.trouver) return hasItem(o.trouver);
    if (o.drapeau) return !!world.flags[o.drapeau];
    return false;               // livrer / parler : validés en parlant au PNJ
  }
  function refreshQuests() {
    for (const id of R.ordreQuetes) {
      const q = R.quetes[id], st = Q(id);
      if (st.state === "locked" && (!q.dispo || q.dispo(S))) st.state = "available";
      if (st.state === "active" && objectifAtteint(id)) {
        st.state = "ready";
        if (rendreA(q)) toast("Objectif atteint : va voir " + pnjNom(rendreA(q)));
        else completeQuest(id);
      }
    }
  }
  function acceptQuest(id) {
    const q = R.quetes[id], st = Q(id);
    if (st.state === "active" || st.state === "done") return;
    st.state = "active"; st.progress = 0;
    toast((q.type === "secondaire" ? "Quête secondaire : " : "Quête : ") + q.nom);
    if (q.donneObjet) giveItem(q.donneObjet);
    if (q.surAccepte) q.surAccepte(S);
    refreshQuests(); updateHud(); save();
  }
  function completeQuest(id) {
    const q = R.quetes[id], st = Q(id);
    if (st.state === "done") return;
    st.state = "done";
    if (world.suivie === id) world.suivie = null;
    const o = q.objectif;
    if (o.livrer) removeItem(o.livrer);
    if (o.trouver && !q.garderObjet) removeItem(o.trouver);
    toast("Quête terminée : " + q.nom);
    const r = q.recompense || {};
    if (r.or) gainGold(r.or);
    if (r.objet) giveItem(r.objet);
    if (r.arme) giveWeapon(r.arme);
    if (r.competence) learnSkill(r.competence);
    if (r.coeur) addMaxHp(r.coeur);
    if (q.surFin) q.surFin(S);
    refreshQuests(); updateHud(); save();
    if (r.xp) gainXp(r.xp);     // en dernier : peut ouvrir le choix de montée de niveau
  }
  function onEnemyKilled(type) {
    for (const id of R.ordreQuetes) {
      const q = R.quetes[id], st = Q(id);
      if (st.state === "active" && q.objectif.tuer === type) {
        st.progress++;
        if (st.progress < q.objectif.n) toast((R.ennemis[type] ? R.ennemis[type].nom : type) + " " + st.progress + "/" + q.objectif.n);
      }
    }
    refreshQuests();
    updateHud();
  }

  // ---------------------------------------------------------------- S : ce que les scripts peuvent faire
  const S = {
    flag: (k) => !!world.flags[k],
    set: (k, v) => { world.flags[k] = v === undefined ? true : v; refreshQuests(); save(); },
    quete: (id) => Q(id).state,
    commencer: (id) => acceptQuest(id),
    terminer: (id) => completeQuest(id),
    a: (it) => hasItem(it),
    donner: (it) => giveItem(it),
    retirer: (it) => removeItem(it),
    or: (n) => gainGold(n),
    xp: (n) => gainXp(n),
    arme: (id) => giveWeapon(id),
    aArme: (id) => player.armes[id] !== undefined,
    competence: (id) => learnSkill(id),
    soigner: () => { player.hp = player.maxHp; updateHud(); },
    coeurMax: (n) => addMaxHp(n),
    niveau: () => player.level,
    heure: (h) => { if (h === undefined) return world.heure; world.heure = h; save(); },
    chapitre: (n) => { if (n === undefined) return world.chapitre; world.chapitre = n; save(); },
    tues: (t) => world.kills[t] || 0,
    jouer: (steps, name) => runScript(steps, name),
    toast: (m) => toast(m),
    aller: (carte, x, y) => enterMap(carte, x, y),
    effet: (kind, tx, ty) => burst(tx * TILE + TILE / 2, ty * TILE + TILE / 2, kind),
    secousse: (n) => { shake = Math.max(shake, n || 4); },
  };

  // ---------------------------------------------------------------- interaction
  const DIRV = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  function facingTile() {
    const d = DIRV[player.dir];
    return {
      x: Math.floor((player.x + d.x * TILE) / TILE),
      y: Math.floor((player.y + d.y * TILE) / TILE),
    };
  }
  function npcsHere() {
    const out = [];
    for (const id in R.pnj) {
      const p = R.pnj[id];
      const w = p.ou ? p.ou(S) : null;
      if (w && w.carte === mapId) out.push({ id, def: p, x: w.x, y: w.y });
    }
    return out;
  }
  function chestOpen(sx, sy) {
    const ch = map.coffres && map.coffres[sx + "," + sy];
    return !!(ch && world.coffres[ch.id]);
  }

  function tryInteract() {
    let npc = null, best = 24 * 24;
    for (const n of curNpcs) {
      if (n.def.muet) continue;
      const nx = n.x * TILE + TILE / 2, ny = n.y * TILE + TILE / 2;
      const d = (nx - player.x) ** 2 + (ny - player.y) ** 2;
      if (d < best) { best = d; npc = n; }
    }
    if (npc) { talkTo(npc); return; }

    const feu = feuProche();
    if (feu) { feuDeCamp(feu.x, feu.y); return; }
    const ft = facingTile();
    const key = ft.x + "," + ft.y;
    if (map.signs[key]) { runScript(map.signs[key], map.interior ? "" : "Panneau"); return; }
    if (map.wells.includes(key)) {
      runScript([{ n: "", t: "L'eau du puits est fraîche et claire." }, { n: "", t: "Tu bois longuement… te voilà revigoré." }], "", () => {
        player.hp = player.maxHp; updateHud(); burst(player.x, player.y, "heal");
      });
      return;
    }
    const ch = map.coffres && map.coffres[key];
    if (ch) {
      if (world.coffres[ch.id]) { runScript([{ n: "", t: "Le coffre est vide." }]); return; }
      if (ch.besoin && !hasItem(ch.besoin)) { runScript((ch.ferme || ["Il est fermé à clé."]).map((t) => ({ n: "", t }))); return; }
      runScript((ch.ouvre || ["Le coffre s'ouvre."]).map((t) => ({ n: "", t })), "", () => {
        world.coffres[ch.id] = true;
        if (ch.besoin) removeItem(ch.besoin);
        burst((ft.x + 0.5) * TILE, (ft.y + 0.5) * TILE, "ramasse");
        for (const o of ch.objets || []) giveItem(o);
        if (ch.or) gainGold(ch.or);
        gainXp(ch.xp != null ? ch.xp : 10);
        save();
      });
      return;
    }
    return false;                 // rien à portée : le bouton ✋ donne un coup de bouclier
  }

  // ---------------------------------------------------------------- feux de camp (caractère « * » sur la carte)
  function feuProche() {
    const tx = Math.floor(player.x / TILE), ty = Math.floor(player.y / TILE);
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
      if (map.g[y] && map.g[y][x] === "*" && Math.hypot((x + 0.5) * TILE - player.x, (y + 0.5) * TILE - player.y) < 24) return { x, y };
    }
    return null;
  }
  function feuDeCamp(fx0, fy0) {
    let choix = null;
    const pts = player.points;
    runScript([
      { n: "", t: "Les braises crépitent. Tu t'assois un moment près du feu." },
      { n: "", q: "Que fais-tu ?", choix: [
        { t: "🔥 Se reposer (cœurs remplis, partie sauvegardée)", faire: () => { choix = "repos"; } },
        { t: "🌟 Talents" + (pts ? " — " + pts + " point" + (pts > 1 ? "s" : "") + " à placer" : ""), faire: () => { choix = "talents"; } },
        { t: "Repartir", faire: () => { choix = null; } },
      ] },
    ], "", () => {
      if (choix === "talents") ouvrirTalents();
      if (choix === "repos") fadeTo(() => {
        player.hp = player.maxHp; player.rempartUse = false;
        world.feu = { carte: mapId, x: fx0, y: fy0 + 1 };
        enterMap(mapId, fx0, fy0 + 1);             // les ennemis de la carte reviennent
        player.dir = "up";
        updateHud(); save();
        burst(player.x, player.y, "heal");
        toast("🔥 Reposé · partie sauvegardée");
      });
    });
  }
  function drawFeu(tx, ty) {
    const x = px((tx + 0.5) * TILE), y = py((ty + 0.5) * TILE) + 2;
    for (let i = 0; i < 8; i++) {                 // cercle de pierres
      const a = i / 8 * Math.PI * 2, sx = x + Math.cos(a) * 6.3, sy = y + Math.sin(a) * 3.5;
      ctx.fillStyle = i % 2 ? "#8a8379" : "#67615a";
      ctx.beginPath(); ctx.ellipse(sx, sy, 2.1, 1.6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,240,220,.22)"; ctx.fillRect(sx - 1, sy - 1.3, 1.2, 0.6);
    }
    ctx.fillStyle = "#3a2418"; ctx.beginPath(); ctx.ellipse(x, y, 4.6, 2.4, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(x, y);                // bûches croisées
    for (const r of [-0.5, 0.5]) {
      ctx.save(); ctx.rotate(r);
      ctx.fillStyle = "#5a3e28"; ctx.fillRect(-5, -1.1, 10, 2.2);
      ctx.fillStyle = "#7a5636"; ctx.fillRect(-5, -1.1, 10, 0.7);
      ctx.fillStyle = "#c9a06a"; ctx.beginPath(); ctx.ellipse(-5, 0, 0.7, 1.1, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    const t = time * 0.18;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(x, y - 3, 0, x, y - 3, 15);
    g.addColorStop(0, "rgba(255,170,80,.32)"); g.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 3, 15, 0, 7); ctx.fill();
    ctx.restore();
    const flamme = (w, h, col, ph) => {
      const fl = Math.sin(t * 1.7 + ph) * 0.7, hh = h * (0.85 + 0.15 * Math.sin(t * 2.3 + ph * 2));
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - w, y - 0.5);
      ctx.quadraticCurveTo(x - w * 0.9, y - hh * 0.55, x + fl, y - hh);
      ctx.quadraticCurveTo(x + w * 0.9, y - hh * 0.55, x + w, y - 0.5); ctx.closePath(); ctx.fill();
    };
    flamme(3.6, 10, "#e4943a", 0); flamme(2.5, 7.5, "#f5c060", 1.3); flamme(1.3, 4.5, "#fff0c0", 2.1);
    for (let i = 0; i < 3; i++) {                  // étincelles
      const k = (time * 0.012 + i * 0.33) % 1;
      ctx.fillStyle = "rgba(255,200,120," + (1 - k).toFixed(2) + ")";
      ctx.fillRect(x + Math.sin(i * 2.1 + time * 0.05) * 3, y - 7 - k * 16, 0.8, 0.8);
    }
  }

  function questsFor(npcId) {
    return R.ordreQuetes.filter((id) => { const q = R.quetes[id]; return q.donneur === npcId || rendreA(q) === npcId; });
  }
  // marqueur au-dessus d'un PNJ : "?" à rendre, "!" à prendre (principale / secondaire), "$" boutique
  function npcMark(n) {
    let mark = null;
    for (const id of questsFor(n.id)) {
      const q = R.quetes[id], st = Q(id), o = q.objectif;
      if (rendreA(q) === n.id && (st.state === "ready" || (st.state === "active" && o.livrer && o.a === n.id && hasItem(o.livrer)))) return "?";
      if (q.donneur === n.id && st.state === "available") mark = mark === "!" ? "!" : (q.type === "secondaire" ? "i" : "!");
    }
    if (!mark && n.def.boutique) mark = "$";
    return mark;
  }
  function talkTo(n) {
    const id = n.id, def = n.def, name = def.nom;
    n.def._look = 90;   // le PNJ te regarde un moment
    for (const qid of R.ordreQuetes) {
      const st = Q(qid), o = R.quetes[qid].objectif;
      if (st.state !== "active") continue;
      if (o.livrer && o.a === id && hasItem(o.livrer)) st.state = "ready";
      if (o.parler === id) st.state = "ready";
    }
    const list = questsFor(id);
    // 1) une quête à rendre ici
    for (const qid of list) {
      const q = R.quetes[qid];
      if (rendreA(q) === id && Q(qid).state === "ready") {
        runScript([...(q.fin || []), { faire: () => completeQuest(qid) }, ...(q.apres || [])], name);
        return;
      }
    }
    // 2) une quête à donner (principales d'abord) : on l'accepte, ou on la garde pour plus tard.
    //    Remise à plus tard, elle reste « À prendre » (📜) ; le PNJ la repropose en une phrase.
    const offres = list
      .filter((qid) => R.quetes[qid].donneur === id && Q(qid).state === "available")
      .sort((a, b) => (R.quetes[a].type === "secondaire") - (R.quetes[b].type === "secondaire"));
    const neuve = offres.find((qid) => !world.flags["_tard_" + qid]);
    const offer = neuve || offres[0];
    if (offer) {
      const q = R.quetes[offer];
      const diffQ = ((q.resume || "").match(/^(★+[^—]*?)\s*—/) || [])[1];
      let continuer = false;
      runScript([
        ...(neuve ? (q.offre || []) : (q.rappel || ["Alors ? Tu t'en charges ?"])),
        { q: "Accepter « " + q.nom + " »" + (diffQ ? " (" + diffQ + ")" : "") + " ?", choix: [
          { t: "Accepter", faire: () => { delete world.flags["_tard_" + offer]; world.suivie = offer; acceptQuest(offer); } },
          { t: "Plus tard", faire: () => { world.flags["_tard_" + offer] = true; continuer = !neuve; save(); },
            puis: neuve ? (q.refus || ["Pas de souci. Reviens me voir quand tu veux."]) : [] },
        ] },
      ], name, () => { if (continuer) parlerSansOffre(n); });
      return;
    }
    parlerSansOffre(n);
  }
  // la suite d'une conversation quand il n'y a pas de quête à proposer
  function parlerSansOffre(n) {
    const id = n.id, def = n.def, name = def.nom;
    const list = questsFor(id);
    // 3) une quête en cours donnée par ce PNJ
    for (const qid of list) {
      const q = R.quetes[qid];
      if (q.donneur === id && Q(qid).state === "active" && q.encours) {
        if (def.boutique) { openShop(def, typeof q.encours[0] === "string" ? q.encours[0] : ""); return; }
        runScript(q.encours, name);
        return;
      }
    }
    // 4) boutique
    if (def.boutique) { openShop(def); return; }
    // 5) paroles selon l'histoire
    for (const p of def.paroles || []) {
      if (p.si && !p.si(S)) continue;
      if (p.une && world.flags["_dit_" + p.une]) continue;
      if (p.une) world.flags["_dit_" + p.une] = true;
      runScript(p.dit, name);
      return;
    }
    runScript(["…"], name);
  }

  // ---------------------------------------------------------------- échoppe (contenu/boutique.js)
  const shopEl = document.getElementById("shop");
  function openShop(def, line) {
    if (state !== "play") return;
    state = "shop";
    const acc = line || (def && def.accueil ? def.accueil[(Math.random() * def.accueil.length) | 0] : "");
    document.getElementById("shop-greet").textContent = acc ? "« " + acc + " »" : "";
    renderShop();
    shopEl.hidden = false;
  }
  function shopRow(icon, name, desc, price, disabled, note, onBuy) {
    const b = document.createElement("button");
    b.className = "buy"; b.type = "button";
    b.disabled = disabled;
    b.innerHTML = `<span class="bi">${icon}</span><span class="bt"><b>${esc(name)}${note ? " <i>" + esc(note) + "</i>" : ""}</b><span>${esc(desc)}</span></span><span class="bp">${price} or</span>`;
    b.addEventListener("click", onBuy);
    return b;
  }
  function renderShop() {
    document.getElementById("shop-gold").textContent = "Bourse : " + player.gold + " or";
    const box = document.getElementById("shop-items");
    box.innerHTML = "";
    for (const it of R.boutique) {
      if (it.dispo && !it.dispo(S)) continue;
      const price = val(it.prix), n = shopBought[it.id] || 0;
      const maxed = it.max && n >= it.max;
      box.appendChild(shopRow(it.icone, it.nom, val(it.desc) || "", price, maxed || player.gold < price, maxed ? "(épuisé)" : "", () => {
        if (player.gold < price || maxed) return;
        player.gold -= price;
        shopBought[it.id] = n + 1;
        if (it.acheter) it.acheter(S);
        toast("Acheté : " + it.nom);
        updateHud(); renderShop(); save();
      }));
    }
    // forge : amélioration de l'arme en main
    const w = curWeapon(), lv = player.armes[player.arme] || 0;
    const up = w.ameliorations && w.ameliorations[lv];
    if (up) {
      const h = document.createElement("div"); h.className = "shop-sub"; h.textContent = "Forge";
      box.appendChild(h);
      box.appendChild(shopRow("⚒️", "Affûter : " + w.nom + " +" + (lv + 1), "+" + up.degats + " dégât" + (up.degats > 1 ? "s" : "") + " pour cette arme.", up.prix, player.gold < up.prix, "", () => {
        if (player.gold < up.prix) return;
        player.gold -= up.prix;
        player.armes[player.arme] = lv + 1;
        toast(w.nom + " +" + (lv + 1));
        updateHud(); renderShop(); save();
      }));
    }
  }
  document.getElementById("btn-shop-close").addEventListener("click", () => { shopEl.hidden = true; state = "play"; });

  // ---------------------------------------------------------------- HUD
  const heartsEl = document.getElementById("hearts");
  const goldNEl = document.getElementById("gold-n");
  const trackerEl = document.getElementById("tracker");
  const questBtn = document.getElementById("quest-btn");
  function heartSVG(kind) {
    const fill = kind === "full" ? "#e8455f" : kind === "half" ? "#e8455f" : "#3a2a18";
    const clip = kind === "half" ? '<clipPath id="h"><rect x="0" y="0" width="12" height="24"/></clipPath>' : "";
    const path = '<path d="M12 21C12 21 3 14.5 3 8.5C3 5.5 5.2 3.5 7.7 3.5C9.4 3.5 11 4.6 12 6C13 4.6 14.6 3.5 16.3 3.5C18.8 3.5 21 5.5 21 8.5C21 14.5 12 21 12 21Z"';
    const base = `<svg class="heart" viewBox="0 0 24 24">${clip}${path} fill="#2a1a10" stroke="#1a0f08" stroke-width="1.5"/>`;
    if (kind === "empty") return base + "</svg>";
    if (kind === "half") return base + `${path} fill="${fill}" clip-path="url(#h)"/></svg>`;
    return base + `${path} fill="${fill}"/></svg>`;
  }
  const lvlNEl = document.getElementById("lvl-n");
  const xpFillEl = document.getElementById("xp-fill");
  const btnC = document.getElementById("btn-c");
  const btnAEl = document.getElementById("btn-a");
  const btnWEl = document.getElementById("btn-w");
  const bossEl = document.getElementById("bossbar");
  function updateHud() {
    let h = "";
    for (let i = 0; i < player.maxHp; i++) h += heartSVG(player.hp >= i + 1 ? "full" : player.hp >= i + 0.5 ? "half" : "empty");
    document.getElementById("menu-btn").classList.toggle("pts", player.points > 0);
    heartsEl.innerHTML = h;
    goldNEl.textContent = player.gold;
    lvlNEl.textContent = "Nv " + player.level;
    xpFillEl.style.transform = "scaleX(" + Math.min(1, player.xp / xpPour(player.level)).toFixed(3) + ")";
    // compétence active sur le bouton ✦
    const c = R.competences[player.comp];
    btnC.hidden = !c;
    if (c) { btnC.querySelector(".ci").textContent = c.icone; btnC.setAttribute("aria-label", c.nom); }
    // bouton rapide d'arme : seulement quand il y a au moins deux sortes d'armes
    const armesR = armesRapides();
    btnWEl.hidden = armesR.length < 2;
    if (!btnWEl.hidden) { const w = curWeapon(); btnWEl.querySelector(".wi").textContent = w.icone; btnWEl.setAttribute("aria-label", "Arme : " + w.nom + " (toucher pour changer)"); }
    // suivi de quête : celle choisie dans 📜, sinon automatique (principales d'abord)
    let track = "";
    const suivie = queteSuivie();
    const order = suivie ? [suivie] : world.suivie === "aucune" ? []
      : R.ordreQuetes.slice().sort((a, b) => (R.quetes[a].type === "secondaire") - (R.quetes[b].type === "secondaire"));
    if (suivie && Q(suivie).state === "available") track = esc(R.quetes[suivie].nom) + " — <b>va voir " + esc(pnjNom(R.quetes[suivie].donneur)) + "</b>";
    else for (const id of order) {
      const q = R.quetes[id], st = Q(id);
      if (st.state === "ready") { track = esc(q.nom) + " — <b>va voir " + esc(pnjNom(rendreA(q))) + "</b>"; break; }
      if (st.state === "active") {
        const o = q.objectif;
        track = esc(q.nom) + " — <b>" + esc(q.suivi || "en cours") + (o.tuer ? " " + st.progress + "/" + o.n : "") + "</b>";
        break;
      }
    }
    if (track) { trackerEl.innerHTML = track; trackerEl.hidden = false; }
    else trackerEl.hidden = true;
    // pastille sur 📜 : une quête nouvelle à prendre, ou une quête à rendre, pas encore vue
    const vues = world.qVues || {};
    questBtn.classList.toggle("nouv", R.ordreQuetes.some((id) => { const e = Q(id).state; return (e === "available" || e === "ready") && vues[id] !== e; }));
  }
  // recharge du bouton ✦ + barre du boss (chaque image)
  let lastCdTxt = "", lastChTxt = "";
  function updateLiveHud() {
    // jauge de charge autour de ⚔️ : se remplit quand on tient le bouton, brille une fois pleine
    const ch = state === "play" ? Math.min(1, player.charge / CHARGE) : 0;
    const chTxt = ch > 0.12 ? (ch * 360).toFixed(0) : "0";
    if (chTxt !== lastChTxt) {
      btnAEl.style.setProperty("--ch", chTxt + "deg");
      btnAEl.classList.toggle("charge", ch > 0.12); btnAEl.classList.toggle("pret", ch >= 1);
      lastChTxt = chTxt;
    }
    const k = player.cd > 0 ? player.cd / (player.cdMax || 1) : 0;
    const txt = (k * 360).toFixed(0);
    if (txt !== lastCdTxt) { btnC.style.setProperty("--cd", txt + "deg"); btnC.classList.toggle("cooling", k > 0); lastCdTxt = txt; }
    let boss = null;
    for (const e of enemies) if (!e.dead && e.def.boss && (Math.hypot(e.x - player.x, e.y - player.y) < e.aggro * 1.2 || e.hp < e.maxHp)) boss = e;
    hudEl.classList.toggle("boss", !!boss);   // pendant un combat de boss, la barre remplace le suivi de quête
    if (boss) {
      if (bossEl.hidden) { bossEl.hidden = false; bossEl.querySelector(".bn").textContent = boss.def.nom; }
      bossEl.querySelector(".bf").style.transform = "scaleX(" + Math.max(0, boss.hp / boss.maxHp).toFixed(3) + ")";
    } else if (!bossEl.hidden) bossEl.hidden = true;
  }

  // ---------------------------------------------------------------- menu / journal
  const menuEl = document.getElementById("menu");
  function renderMenu() {
    // stats
    document.getElementById("menu-stats").innerHTML =
      '<span><b>Nv ' + player.level + '</b> · ' + player.xp + "/" + xpPour(player.level) + ' XP</span>' +
      '<span>❤️ ' + player.maxHp + '</span><span>⚔️ ' + weaponDmg() + ' dégâts</span><span>💪 Force ' + player.force + "</span>";
    // équipement
    const gear = document.getElementById("menu-gear");
    gear.innerHTML = "";
    const wrapW = document.createElement("div"); wrapW.className = "gear-row";
    for (const id in player.armes) {
      const w = R.armes[id]; if (!w) continue;
      const b = document.createElement("button");
      b.type = "button"; b.className = "gear" + (player.arme === id ? " on" : "");
      const lv = player.armes[id];
      b.innerHTML = '<span class="gi">' + w.icone + '</span><span class="gt"><b>' + esc(w.nom) + (lv ? " +" + lv : "") + "</b><span>" + esc(w.desc || "") + "</span></span>";
      b.addEventListener("click", () => { player.arme = id; updateHud(); renderMenu(); save(); });
      wrapW.appendChild(b);
    }
    gear.appendChild(wrapW);
    const hs = document.createElement("div"); hs.className = "qsub"; hs.textContent = "Compétences (bouton ✦)";
    gear.appendChild(hs);
    if (!player.comps.length) {
      const e = document.createElement("div"); e.className = "empty"; e.textContent = "Aucune pour l'instant. Monte de niveau ou aide les bonnes personnes.";
      gear.appendChild(e);
    }
    for (const id of player.comps) {
      const c = R.competences[id]; if (!c) continue;
      const b = document.createElement("button");
      b.type = "button"; b.className = "gear" + (player.comp === id ? " on" : "");
      b.innerHTML = '<span class="gi">' + c.icone + '</span><span class="gt"><b>' + esc(c.nom) + "</b><span>" + esc(c.desc) + "</span></span>";
      b.addEventListener("click", () => { player.comp = id; player.cd = 0; updateHud(); renderMenu(); save(); });
      gear.appendChild(b);
    }
    // sac
    const bag = document.getElementById("menu-bag");
    bag.innerHTML = player.bag.length
      ? player.bag.map((i) => { const o = R.objets[i] || {}; return '<div class="it"><span>' + (o.icone || "•") + '</span><span><b>' + esc(objNom(i)) + "</b>" + (o.desc ? "<i>" + esc(o.desc) + "</i>" : "") + "</span></div>"; }).join("")
      : '<div class="empty">Ton sac est vide.</div>';
  }
  function openMenu() {
    if (state !== "play") return;
    state = "menu";
    renderMenu();
    renderMenuPartie();
    renderBestiaire();
    const tb = document.getElementById("btn-talents");
    tb.querySelector("b").textContent = player.points ? player.points + " à placer" : "";
    tb.classList.toggle("pts", player.points > 0);
    menuEl.hidden = false;
  }
  document.getElementById("btn-resume").addEventListener("click", () => { menuEl.hidden = true; state = "play"; });
  document.getElementById("btn-quit").addEventListener("click", () => {
    menuEl.hidden = true; save(); fadeTo(showTitle);
  });
  // sauvegarde à la main (en plus de l'automatique)
  const saveBtn = document.getElementById("btn-save");
  let saveBtnT = 0;
  saveBtn.addEventListener("click", () => {
    const ok = save();
    saveBtn.textContent = ok ? "Sauvegardé ✓" : "Échec…";
    saveBtn.classList.toggle("done", ok);
    renderMenuPartie();
    clearTimeout(saveBtnT);
    saveBtnT = setTimeout(() => { saveBtn.textContent = "Sauvegarder"; saveBtn.classList.remove("done"); }, 1600);
  });
  document.getElementById("btn-talents").addEventListener("click", () => { menuEl.hidden = true; ouvrirTalents(); });
  document.getElementById("btn-quetes").addEventListener("click", () => { menuEl.hidden = true; state = "play"; ouvrirQuetes(); });
  function renderBestiaire() {
    const el = document.getElementById("menu-best");
    const types = Object.keys(world.kills || {}).filter((t) => R.ennemis[t] && !R.ennemis[t].boss);
    if (!types.length) { el.innerHTML = '<div class="empty">Aucun ennemi vaincu pour l\'instant.</div>'; return; }
    el.innerHTML = types.map((t) => {
      const k = world.kills[t], d = R.ennemis[t], next = PALIERS.find((p) => k < p.n);
      const b = bonusBestiaire(t);
      const pf = (d.faible || []).map((f) => ICONES[f] + " " + NOMS_FORME[f]).join(", "), rs = (d.resiste || []).map((f) => ICONES[f] + " " + NOMS_FORME[f]).join(", ");
      const fiche = [pf && "Faible : " + pf, rs && "Résiste : " + rs, d.agile && "Esquive les armes lentes"].filter(Boolean).join(" · ");
      return '<div class="best"><b>' + esc(d.nom || t) + "</b><span>" + k + " vaincu" + (k > 1 ? "s" : "") +
        (b ? " · +" + b + " dégât" + (b > 1 ? "s" : "") + " contre eux" : "") + "</span>" + (fiche ? '<span class="bf">' + esc(fiche) + "</span>" : "") +
        (next ? '<span class="bn">Prochain palier : ' + next.n + " (+" + next.xp + " XP" + (next.degat ? ", +1 dégât" : "") + ")</span>" : '<span class="bn">Maîtrisé ✓</span>') +
        '<span class="bar"><i style="transform:scaleX(' + (next ? Math.min(1, k / next.n) : 1).toFixed(3) + ')"></i></span></div>';
    }).join("");
  }
  function renderMenuPartie() {
    const el = document.getElementById("menu-partie");
    if (!partie) { el.textContent = ""; return; }
    el.textContent = partie.nom + " · " + diff().nom + (partie.uneVie ? " · une seule vie" : "") + " · " + fmtTemps(partie.temps);
  }
  document.getElementById("menu-btn").addEventListener("click", () => {
    if (state === "play") openMenu();
  });
  // mode gaucher
  function applyLefty() {
    document.getElementById("game").classList.toggle("lefty", leftHanded);
    const b = document.getElementById("btn-lefty");
    b.setAttribute("aria-pressed", leftHanded ? "true" : "false");
    b.querySelector("b").textContent = leftHanded ? "Oui" : "Non";
  }
  // palette limitée (js/palette.js) : le bouton fait défiler les palettes + « Naturelles »
  const palBtn = document.getElementById("btn-pal");
  function palLabel() {
    const p = window.Palette && Palette.liste[Palette.id];
    palBtn.querySelector("b").textContent = p ? p.nom + " (16)" : "Naturelles";
  }
  if (window.Palette) {
    palLabel();
    palBtn.addEventListener("click", () => {
      const ids = Object.keys(Palette.liste).concat(["aucune"]);
      Palette.choisir(ids[(ids.indexOf(Palette.id) + 1) % ids.length]);
      palLabel();
    });
  } else palBtn.hidden = true;
  document.getElementById("btn-lefty").addEventListener("click", () => {
    leftHanded = !leftHanded;
    try { localStorage.setItem("quete-lefty", leftHanded ? "1" : "0"); } catch (e) {}
    applyLefty();
  });
  applyLefty();
  // sons et musique (js/sons.js)
  for (const cle of ["sons", "musique"]) {
    const b = document.getElementById("btn-" + cle);
    const maj = () => { const on = !!Sons.reglages[cle]; b.setAttribute("aria-pressed", on ? "true" : "false"); b.querySelector("b").textContent = on ? "Oui" : "Non"; };
    b.addEventListener("click", () => { Sons.regler(cle, !Sons.reglages[cle]); maj(); });
    maj();
  }

  // ---------------------------------------------------------------- montée de niveau
  const lvlEl = document.getElementById("lvlup");
  function afficherNiveau() {
    const n = lvlQueue.length, lv = lvlQueue[n - 1];
    lvlQueue.length = 0;
    state = "lvlup";
    lvlEl.querySelector(".ln").textContent = lv;
    lvlEl.querySelector(".lp").textContent = "+" + n + " point" + (n > 1 ? "s" : "") + " de talent · cœurs remplis";
    lvlEl.hidden = false;
    lvlEl.classList.remove("on"); void lvlEl.offsetWidth; lvlEl.classList.add("on");
  }
  document.getElementById("lvl-go").addEventListener("click", () => { lvlEl.hidden = true; ouvrirTalents(); });
  document.getElementById("lvl-later").addEventListener("click", () => { lvlEl.hidden = true; state = "play"; updateHud(); });

  // ---------------------------------------------------------------- arbre de talents
  const talentsEl = document.getElementById("talents");
  let brancheActive = null;
  const pct = (v) => Math.round(v * 100) + " %";
  const fmtCoeurs = (v) => String(v).replace(".", ",");
  function ouvrirTalents() {
    state = "talents";
    brancheActive = null;
    renderTalents();
    talentsEl._onClose = () => { state = "play"; updateHud(); };
    ouvrirPanneau(talentsEl);
  }
  // ---------------------------------------------------------------- panneau des quêtes (bouton 📜)
  // Toutes les quêtes débloquées : Histoire / Secondaires, « En cours », « À prendre », « Terminées ».
  // Toucher une quête la fait suivre (affichée en haut de l'écran) ; la toucher encore arrête.
  const quetesEl = document.getElementById("quetes");
  let ongletQuetes = "principale";
  const ENCOURS = ["available", "active", "ready"];
  function queteSuivie() {
    const id = world.suivie;
    return id && id !== "aucune" && R.quetes[id] && ENCOURS.includes(Q(id).state) ? id : null;
  }
  function lieuPnj(pnjId) {
    const p = R.pnj[pnjId], w = p && p.ou ? p.ou(S) : null;
    return w && MAPS[w.carte] ? MAPS[w.carte].name : "";
  }
  function etapeQuete(id) {
    const q = R.quetes[id], st = Q(id), o = q.objectif;
    const voir = (pid) => "Va voir " + pnjNom(pid) + (lieuPnj(pid) ? " (" + lieuPnj(pid) + ")" : "");
    if (st.state === "available") return voir(q.donneur);
    if (st.state === "ready") return "Objectif atteint — v" + voir(rendreA(q)).slice(1);
    if (st.state === "active") return (q.suivi || "En cours") + (o.tuer ? " : " + st.progress + "/" + o.n : "");
    return "Terminée";
  }
  function ouvrirQuetes() {
    if (state !== "play") return;
    state = "quetes";
    const ids = R.ordreQuetes.filter((id) => ENCOURS.includes(Q(id).state));
    // s'ouvre sur l'onglet qui a du neuf, sinon sur la quête suivie, sinon sur l'histoire
    const vues = world.qVues || {};
    const neuf = ids.find((id) => (Q(id).state === "available" || Q(id).state === "ready") && vues[id] !== Q(id).state);
    const ref = neuf || queteSuivie();
    ongletQuetes = ref ? R.quetes[ref].type || "principale" : "principale";
    renderQuetes();
    world.qVues = {};
    for (const id of R.ordreQuetes) world.qVues[id] = Q(id).state;
    quetesEl._onClose = () => { state = "play"; updateHud(); save(); };
    ouvrirPanneau(quetesEl);
  }
  function renderQuetes() {
    const vues = world.qVues || {};
    const tabs = document.getElementById("qt-tabs");
    const compte = (t) => R.ordreQuetes.filter((id) => (R.quetes[id].type || "principale") === t && ENCOURS.includes(Q(id).state)).length;
    tabs.innerHTML = "";
    for (const [t, nom] of [["principale", "Histoire"], ["secondaire", "Secondaires"]]) {
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(ongletQuetes === t));
      b.innerHTML = esc(nom) + (compte(t) ? ' <i class="qt-n">' + compte(t) + "</i>" : "");
      b.addEventListener("click", () => { ongletQuetes = t; renderQuetes(); });
      tabs.appendChild(b);
    }
    const liste = document.getElementById("qt-list");
    liste.innerHTML = "";
    const ids = R.ordreQuetes.filter((id) => (R.quetes[id].type || "principale") === ongletQuetes && Q(id).state !== "locked");
    const suivie = queteSuivie();
    const groupes = [
      ["En cours", ids.filter((id) => Q(id).state === "active" || Q(id).state === "ready")],
      ["À prendre", ids.filter((id) => Q(id).state === "available")],
      ["Terminées", ids.filter((id) => Q(id).state === "done")],
    ];
    if (!ids.length) {
      liste.innerHTML = '<p class="qt-vide">' + (ongletQuetes === "principale" ? "Aucune quête d'histoire pour l'instant." : "Aucune quête secondaire pour l'instant. Parle aux gens du village !") + "</p>";
      return;
    }
    for (const [titre, g] of groupes) {
      if (!g.length) continue;
      const h = document.createElement("h3"); h.className = "qt-h"; h.textContent = titre + " · " + g.length;
      liste.appendChild(h);
      for (const id of g) {
        const q = R.quetes[id], st = Q(id), fini = st.state === "done";
        const c = document.createElement(fini ? "div" : "button");
        c.className = "qc" + (fini ? " fini" : "") + (id === suivie ? " suivie" : "") + (st.state === "ready" ? " prete" : "");
        if (!fini) { c.type = "button"; c.setAttribute("aria-pressed", String(id === suivie)); }
        const nouveau = !fini && (st.state === "available" || st.state === "ready") && vues[id] !== st.state;
        c.innerHTML =
          '<span class="qc-t"><b>' + esc(q.nom) + "</b>" + (nouveau ? '<i class="qc-nouv">Nouveau</i>' : "") +
          (id === suivie ? '<i class="qc-suivie">Suivie</i>' : "") + "</span>" +
          '<span class="qc-d">' + esc(q.resume || "") + "</span>" +
          '<span class="qc-e">' + (fini ? "✔ " : st.state === "ready" ? "➜ " : "◆ ") + esc(etapeQuete(id)) + "</span>" +
          (fini ? "" : '<span class="qc-a">' + (id === suivie ? "Toucher pour ne plus la suivre" : "Toucher pour la suivre") + "</span>");
        if (!fini) c.addEventListener("click", () => {
          world.suivie = id === queteSuivie() ? "aucune" : id;
          toast(world.suivie === "aucune" ? "Plus aucune quête suivie" : "Quête suivie : " + q.nom);
          renderQuetes(); updateHud(); save();
        });
        liste.appendChild(c);
      }
    }
  }
  questBtn.addEventListener("click", () => ouvrirQuetes());
  trackerEl.addEventListener("click", () => ouvrirQuetes());

  function renderTalents(gagne) {
    const ids = Object.keys(R.branches);
    if (!brancheActive) brancheActive = ids.find((b) => R.ordreTalents.some((id) => R.talents[id].branche === b && peutApprendre(id))) || ids[0];
    const pts = player.points;
    document.getElementById("tal-pts").innerHTML = pts
      ? "<b>" + pts + "</b> point" + (pts > 1 ? "s" : "") + " à placer"
      : "Aucun point à placer — monte de niveau pour en gagner";
    const fiche = ["Nv " + player.level, "❤️ " + fmtCoeurs(player.maxHp) + " cœurs", "⚔️ " + weaponDmg() + " dégâts"];
    if (bonus("parade")) fiche.push("🛡️ Parade " + pct(Math.min(0.5, bonus("parade"))));
    if (bonus("crit")) fiche.push("🎯 Coup juste " + pct(bonus("crit")));
    if (bonus("vitesse")) fiche.push("👢 Vitesse +" + pct(bonus("vitesse")));
    if (bonus("xp")) fiche.push("📜 XP +" + pct(bonus("xp")));
    document.getElementById("tal-fiche").innerHTML = fiche.map((f) => "<span>" + f + "</span>").join("");
    const tabs = document.getElementById("tal-tabs");
    tabs.innerHTML = "";
    for (const b of ids) {
      const B = R.branches[b], n = pointsBranche(b);
      const dispo = R.ordreTalents.some((id) => R.talents[id].branche === b && peutApprendre(id));
      const bt = document.createElement("button");
      bt.type = "button"; bt.setAttribute("role", "tab"); bt.setAttribute("aria-checked", b === brancheActive ? "true" : "false");
      bt.innerHTML = B.icone + " " + esc(B.nom) + (n ? " <i>" + n + "</i>" : "") + (dispo ? '<em class="dot"></em>' : "");
      bt.addEventListener("click", () => { brancheActive = b; renderTalents(); });
      tabs.appendChild(bt);
    }
    const B = R.branches[brancheActive];
    document.getElementById("tal-desc").textContent = B.desc || "";
    const list = document.getElementById("tal-list");
    list.innerHTML = "";
    for (const id of R.ordreTalents) {
      const t = R.talents[id];
      if (t.branche !== brancheActive) continue;
      const r = rang(id), plein = r >= t.rangs, ok = peutApprendre(id), ouvert = talentDebloque(t);
      const b = document.createElement("button");
      b.type = "button"; b.dataset.id = id;
      b.className = "tal" + (plein ? " plein" : ok ? " dispo" : !ouvert ? " verrou" : "") + (gagne === id ? " gagne" : "");
      let pips = "";
      for (let i = 0; i < t.rangs; i++) pips += '<i class="' + (i < r ? "on" : "") + '"></i>';
      b.innerHTML = '<span class="ti">' + (ouvert ? t.icone : "🔒") + "</span>" +
        '<span class="tt"><b>' + esc(t.nom) + '</b><span class="pips">' + pips + "</span>" +
        '<span class="td">' + esc(t.desc) + "</span>" +
        (!ouvert ? '<span class="tr">Il faut ' + t.requis + " point" + (t.requis > 1 ? "s" : "") + " en " + esc(B.nom) + " (" + pointsBranche(brancheActive) + "/" + t.requis + ")</span>" : "") +
        "</span>" + '<span class="tb">' + (plein ? "✓" : ok ? "+" : "") + "</span>";
      b.disabled = !ok;
      b.addEventListener("click", () => {
        if (!apprendreTalent(id)) return;
        burst(player.x, player.y, "level");
        if (t.competence) toast("Compétence : " + ((R.competences[t.competence] || {}).nom || t.competence) + " (bouton ✦)");
        renderTalents(id);
      });
      list.appendChild(b);
    }
  }

  // ---------------------------------------------------------------- écran-titre / game over
  const titleEl = document.getElementById("title");
  const overEl = document.getElementById("over");
  const hudEl = document.getElementById("hud");
  const padEl = document.getElementById("pad");
  function fmtTemps(s) {
    s = Math.max(0, Math.round(s || 0));
    if (s < 60) return "< 1\u00a0min";
    const m = Math.floor(s / 60);
    if (m < 60) return m + "\u00a0min";
    return Math.floor(m / 60) + "\u00a0h\u00a0" + String(m % 60).padStart(2, "0");
  }
  function fmtDate(t) {
    if (!t) return "";
    const d = new Date(t), now = new Date();
    const jour = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const ecart = Math.round((jour(now) - jour(d)) / 86400000);
    const h = d.getHours() + "\u00a0h\u00a0" + String(d.getMinutes()).padStart(2, "0");
    if (ecart === 0) return "aujourd'hui, " + h;
    if (ecart === 1) return "hier, " + h;
    const mois = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    return d.getDate() + " " + mois[d.getMonth()] + (d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : "");
  }
  function lieuDe(d) { return (MAPS[d.mapId] && MAPS[d.mapId].name) || "En chemin"; }

  function showTitle() {
    state = "title";
    partie = null;
    titleEl.hidden = false;
    hudEl.hidden = true;
    padEl.hidden = true;
    overEl.hidden = true;
    fermerPanneaux(true);
    const last = dernierSlot();
    document.getElementById("btn-continue").hidden = !last;
    document.getElementById("btn-parties").hidden = !last;
    document.getElementById("btn-new").hidden = !!last;
    const csub = document.getElementById("continue-sub");
    const d = last ? lireSlot(last) : null;
    if (d) {
      const P = d.partie || {};
      csub.textContent = (P.nom || "Partie " + last) + " · " + lieuDe(d) + " · Nv " + ((d.player && d.player.level) || 1);
      csub.hidden = false;
    } else csub.hidden = true;
    // relance la séquence d'apparition
    titleEl.classList.remove("animate");
    void titleEl.offsetWidth;
    titleEl.classList.add("animate");
  }

  // ---- panneaux « Parties » et « Nouvelle partie » : ils glissent depuis la droite
  // et repartent par la droite (même chemin à l'aller et au retour)
  const slotsEl = document.getElementById("slots");
  const setupEl = document.getElementById("setup");
  const panneaux = [];                       // pile des panneaux ouverts
  function ouvrirPanneau(el) {
    if (panneaux.includes(el)) return;
    const sous = panneaux[panneaux.length - 1];
    if (sous) sous.classList.add("sous");
    panneaux.push(el);
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add("open");
  }
  function fermerPanneau() {
    const el = panneaux.pop();
    if (!el) return;
    if (el._onClose) { const f = el._onClose; el._onClose = null; f(); }
    const sous = panneaux[panneaux.length - 1];
    if (sous) sous.classList.remove("sous");
    el.classList.remove("open");
    setTimeout(() => { if (!el.classList.contains("open")) el.hidden = true; }, REDUCED ? 0 : 340);
  }
  function fermerPanneaux(net) {
    while (panneaux.length) {
      const el = panneaux.pop();
      el._onClose = null;
      el.classList.remove("open", "sous");
      if (net) el.hidden = true; else setTimeout(() => { if (!el.classList.contains("open")) el.hidden = true; }, 340);
    }
  }
  for (const b of document.querySelectorAll("[data-back]")) b.addEventListener("click", fermerPanneau);

  // petit chevalier dessiné dans un canvas (cartes de sauvegarde, aperçu des options)
  function dessinerChevalier(cv, couleurs, dir, k, pose) {
    const c = cv.getContext("2d");
    if (!cv._pal && window.Palette) { Palette.brancher(c); cv._pal = true; }
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    const W = w / k, H = h / k;
    c.fillStyle = "rgba(10,6,4,.35)";
    c.beginPath(); c.ellipse(W / 2, H - 3, 5.5, 1.8, 0, 0, 7); c.fill();
    Persos.dessiner(c, W / 2, H - 3, Object.assign({}, KNIGHT_BASE, couleurs), Object.assign({ dir }, pose || {}), k * dpr);
  }

  // ---- liste des 3 emplacements
  const slotList = document.getElementById("slot-list");
  function renderSlots() {
    slotList.innerHTML = "";
    for (let n = 1; n <= SLOTS; n++) {
      const d = lireSlot(n);
      const card = document.createElement("div");
      card.className = "slot" + (d ? "" : " vide");
      if (!d) {
        card.innerHTML = '<button type="button" class="slot-new"><span class="plus">+</span><span><b>Nouvelle partie</b><i>Emplacement ' + n + "</i></span></button>";
        card.querySelector("button").addEventListener("click", () => ouvrirSetup(n));
      } else {
        const P = Object.assign(partieParDefaut(n), d.partie || {});
        const p = d.player || {};
        const ch = (d.world && d.world.chapitre) || 1;
        const arme = R.armes[p.arme] || R.armes.bois;
        const D = DIFFS[P.diff] || DIFFS.normal;
        card.innerHTML =
          '<button type="button" class="slot-go">' +
            '<canvas class="slot-cv" aria-hidden="true"></canvas>' +
            '<span class="slot-t">' +
              '<span class="slot-nom"><b>' + esc(P.nom) + '</b><em class="badge d-' + P.diff + '">' + D.nom + "</em>" + (P.uneVie ? '<em class="badge vie">1 vie</em>' : "") + "</span>" +
              '<span class="slot-lieu">' + esc(lieuDe(d)) + " · Chapitre " + ch + "</span>" +
              '<span class="slot-stats"><span>❤️ ' + (p.hp || 0) + "/" + (p.maxHp || 3) + "</span><span>Nv " + (p.level || 1) + '</span><span class="or">◆ ' + (p.gold || 0) + "</span><span>" + (arme ? arme.icone : "") + "</span></span>" +
              '<span class="slot-date">' + fmtTemps(P.temps) + " de jeu · " + fmtDate(P.date) + "</span>" +
            "</span>" +
          "</button>" +
          '<button type="button" class="slot-del" aria-label="Effacer la partie ' + esc(P.nom) + '">🗑</button>' +
          '<div class="slot-conf" hidden><span>Effacer « ' + esc(P.nom) + ' » ?</span><button type="button" class="c-non">Annuler</button><button type="button" class="c-oui">Effacer</button></div>';
        card.querySelector(".slot-go").addEventListener("click", () => fadeTo(() => { fermerPanneaux(true); loadGame(n); }));
        const conf = card.querySelector(".slot-conf");
        card.querySelector(".slot-del").addEventListener("click", () => { conf.hidden = false; card.classList.add("confirm"); });
        conf.querySelector(".c-non").addEventListener("click", () => { conf.hidden = true; card.classList.remove("confirm"); });
        conf.querySelector(".c-oui").addEventListener("click", () => {
          effacerSlot(n);
          renderSlots();
          if (!dernierSlot()) { fermerPanneau(); showTitle(); }
        });
        requestAnimationFrame(() => dessinerChevalier(card.querySelector(".slot-cv"), P.couleurs, "down", 2.1, { breathe: 0 }));
      }
      slotList.appendChild(card);
    }
  }
  function ouvrirSlots() { renderSlots(); ouvrirPanneau(slotsEl); }

  // ---- options de la nouvelle partie
  const cfg = { slot: 1, nom: "", diff: "normal", uneVie: false, couleurs: {} };
  const nomEl = document.getElementById("setup-nom");
  const setupCv = document.getElementById("setup-cv");
  const diffBox = document.getElementById("setup-diff");
  const coulBox = document.getElementById("setup-coul");
  const vieBtn = document.getElementById("setup-vie");
  for (const id of Object.keys(DIFFS)) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.d = id; b.setAttribute("role", "radio"); b.textContent = DIFFS[id].nom;
    b.addEventListener("click", () => { cfg.diff = id; majSetup(); });
    diffBox.appendChild(b);
  }
  for (const part of Object.keys(COULEURS)) {
    const row = document.createElement("div");
    row.className = "coul";
    row.innerHTML = '<span class="cl">' + NOMS_COUL[part] + "</span>";
    const sw = document.createElement("div");
    sw.className = "sws"; sw.setAttribute("role", "radiogroup"); sw.setAttribute("aria-label", NOMS_COUL[part]);
    for (const [hex, nom] of COULEURS[part]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "swc"; b.dataset.p = part; b.dataset.c = hex;
      b.setAttribute("role", "radio"); b.setAttribute("aria-label", nom); b.title = nom;
      b.style.setProperty("--c", window.Palette ? Palette.snap(hex) : hex);
      b.addEventListener("click", () => { cfg.couleurs[part] = hex; setupTour = 0; majSetup(); });
      sw.appendChild(b);
    }
    row.appendChild(sw);
    coulBox.appendChild(row);
  }
  vieBtn.addEventListener("click", () => { cfg.uneVie = !cfg.uneVie; majSetup(); });
  nomEl.addEventListener("input", () => { cfg.nom = nomEl.value; });
  function majSetup() {
    for (const b of diffBox.children) b.setAttribute("aria-checked", b.dataset.d === cfg.diff ? "true" : "false");
    document.getElementById("setup-diff-d").textContent = DIFFS[cfg.diff].desc;
    for (const b of coulBox.querySelectorAll(".swc")) b.setAttribute("aria-checked", cfg.couleurs[b.dataset.p] === b.dataset.c ? "true" : "false");
    vieBtn.setAttribute("aria-checked", cfg.uneVie ? "true" : "false");
  }
  function ouvrirSetup(slot) {
    const P = partieParDefaut(slot);
    Object.assign(cfg, { slot, nom: "", diff: "normal", uneVie: false, couleurs: Object.assign({}, P.couleurs) });
    nomEl.value = ""; nomEl.placeholder = P.nom;
    setupTour = 0;
    majSetup();
    ouvrirPanneau(setupEl);
  }
  // l'aperçu tourne sur lui-même : face, gauche, dos, droite
  let setupTour = 0;
  const TOUR = ["down", "left", "up", "right"];
  function dessinerApercu(dt) {
    if (setupEl.hidden) return;
    setupTour += dt;
    const dir = TOUR[Math.floor(setupTour / 75) % 4];
    dessinerChevalier(setupCv, cfg.couleurs, dir, 3.6, { breathe: Math.sin(time * 0.06), t: time });
  }
  document.getElementById("setup-go").addEventListener("click", () => {
    const opts = { slot: cfg.slot, nom: (cfg.nom || "").trim() || "Partie " + cfg.slot, diff: cfg.diff, uneVie: cfg.uneVie, couleurs: Object.assign({}, cfg.couleurs) };
    fadeTo(() => { fermerPanneaux(true); newGame(opts); });
  });

  const fadeEl = document.getElementById("fade");
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function fadeTo(fn) {
    if (REDUCED) { fn(); return; }
    fadeEl.classList.add("on");
    setTimeout(() => { fn(); requestAnimationFrame(() => fadeEl.classList.remove("on")); }, 340);
  }

  // ---- transition « volet iris » pour entrer/sortir d'un lieu fermé (grotte, maison, échoppe)
  let trans = null;                 // { phase:"in"|"out", t, dur, fn, cx, cy }
  function irisEase(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function irisTo(fn) {
    if (REDUCED || trans) { if (!trans) fn(); return; }
    trans = { phase: "in", t: 0, dur: 14, fn, cx: px(player.x), cy: py(player.y) };
  }
  function updateTransition(dt) {
    input.mx = input.my = 0; input.attack = input.interact = input.skill = false; atkHeld = false;
    trans.t += dt;
    if (trans.t < trans.dur) return;
    if (trans.phase === "in") {
      const fn = trans.fn; trans.fn = null;
      if (fn) fn();
      trans.phase = "out"; trans.t = 0;
      trans.cx = px(player.x); trans.cy = py(player.y);
    } else {
      trans = null;
      refreshStick();   // le doigt encore posé : on reprend le déplacement sans le re-bouger
    }
  }
  function drawIris() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const maxR = Math.hypot(VIEW_W, VIEW_H) * 0.62;
    const k = Math.max(0, Math.min(1, trans.t / trans.dur));
    const r = Math.max(0, trans.phase === "in" ? maxR * (1 - irisEase(k)) : maxR * irisEase(k));
    ctx.fillStyle = "#0a0908";
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.arc(trans.cx, trans.cy, r, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
    if (r > 1) {
      ctx.strokeStyle = "rgba(0,0,0,.55)"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(trans.cx, trans.cy, r + 2.5, 0, Math.PI * 2); ctx.stroke();
    }
  }
  function startPlay() {
    titleEl.hidden = true;
    overEl.hidden = true;
    hudEl.hidden = false;
    padEl.hidden = false;
    state = "play";
    updateHud();
  }
  document.getElementById("btn-new").addEventListener("click", () => ouvrirSetup(slotLibre() || 1));
  document.getElementById("btn-parties").addEventListener("click", ouvrirSlots);
  document.getElementById("btn-continue").addEventListener("click", () => fadeTo(() => loadGame(dernierSlot())));
  document.getElementById("btn-revive").addEventListener("click", () => fadeTo(() => {
    overEl.hidden = true;
    if (partie && partie.morte) { showTitle(); return; }   // une seule vie : retour au titre
    player.hp = player.maxHp;
    player.iframe = 60;
    const f = world.feu;
    if (f && MAPS[f.carte]) enterMap(f.carte, f.x, f.y);
    else enterMap("village", MAPS.village.spawn.x, MAPS.village.spawn.y);
    startPlay();
  }));
  // chute du chevalier (js/chevalier.js) avant l'écran « Tu es tombé »
  function mourir(dx) {
    state = "mort";
    player.attack = 0; player.spin = 0; player.dash = 0; player.atkBuf = 0;
    player.an.mortT = 0; player.an.mortS = dx > 0 ? -1 : 1;
    player.an.vx = player.an.vy = 0;
    player.iframe = 999;                     // plus aucun coup pendant la chute
    hitStop = 8; shake = Math.max(shake, 5);
  }
  function gameOver() {
    state = "over";
    dlgEl.hidden = true; menuEl.hidden = true; shopEl.hidden = true; bossEl.hidden = true;
    const morte = !!(partie && partie.uneVie);
    if (morte) { effacerSlot(partie.slot); partie.morte = true; }
    document.getElementById("over-t").textContent = morte ? "Ta légende s'achève…" : "Tu es tombé…";
    document.getElementById("over-sub").textContent = morte
      ? "Partie à une seule vie : « " + partie.nom + " » est effacée. Tu avais atteint le niveau " + player.level + "."
      : "Tu gardes ton or (" + player.gold + ") et tes quêtes. Repose-toi et repars.";
    document.getElementById("btn-revive").textContent = morte ? "Retour au titre" : (world.feu ? "Se relever au feu de camp" : "Se relever au village");
    overEl.hidden = false;
  }

  // ---------------------------------------------------------------- entrées
  // joystick
  let stickId = null, stickBase = { x: 0, y: 0 }, stickLast = null;
  // roulade : un coup de pouce rapide (glissé puis lâché en moins de ~¼ s) au lieu de tenir le joystick
  let stickT0 = 0, flick = { d: 0, x: 0, y: 1 };
  let FLICK_MS = 230; const FLICK_PX = 28;
  const stickEl = document.getElementById("stick");
  const knobEl = document.getElementById("knob");
  function stickStart(id, x, y) {
    stickId = id;
    stickBase = { x, y };
    stickLast = { x, y };
    stickT0 = performance.now(); flick = { d: 0, x: 0, y: 1 };
    stickEl.style.left = x - 59 + "px";
    stickEl.style.top = y - 59 + "px";
    stickEl.classList.add("on");
  }
  // ré-applique la dernière position du doigt (après un changement de carte, le
  // déplacement reprend sans qu'on ait à re-bouger le pouce)
  function refreshStick() { if (stickId !== null && stickLast) stickMove(stickLast.x, stickLast.y); }
  function stickMove(x, y) {
    stickLast = { x, y };
    let dx = x - stickBase.x, dy = y - stickBase.y;
    const len = Math.hypot(dx, dy) || 1;
    if (len > flick.d) flick = { d: len, x: dx / len, y: dy / len };
    const R = 46;
    const cl = Math.min(len, R);
    const nx = (dx / len), ny = (dy / len);
    knobEl.style.transform = `translate(${nx * cl}px, ${ny * cl}px)`;
    const mag = cl / R;
    if (mag < 0.12) { input.mx = 0; input.my = 0; }          // zone morte réduite
    else {
      // analogique : un peu poussé = il marche, aux trois quarts et plus = il court
      const k = Math.min(1, (mag - 0.12) / 0.62);
      input.mx = nx * k; input.my = ny * k;
    }
  }
  function stickEnd() {
    stickId = null;
    stickLast = null;
    input.mx = 0; input.my = 0;
    knobEl.style.transform = "translate(0,0)";
    stickEl.classList.remove("on");
  }
  cv.addEventListener("touchstart", (e) => {
    if (state !== "play") return;
    const w = cv.clientWidth;
    // le doigt qui tenait le joystick n'est plus sur l'écran ? (touchend parfois
    // manqué sur iOS après un changement de pièce) -> on libère pour qu'un nouvel
    // appui reprenne la main tout de suite
    if (stickId !== null && !Array.prototype.some.call(e.touches, (t) => t.identifier === stickId)) stickEnd();
    for (const t of e.changedTouches) {
      // le joystick ne naît que du côté marche (gauche, ou droite en mode gaucher)
      const p = local(t);
      const inZone = leftHanded ? p.x > w * 0.4 : p.x < w * 0.6;
      if (stickId === null && inZone) stickStart(t.identifier, p.x, p.y);
      // un doigt du côté des boutons qui rate ⚔️ de peu frappe quand même (et peut être tenu pour charger)
      else if (!inZone && atkTouch === null) { atkTouch = t.identifier; atkHeld = true; pressAction("attack"); }
    }
  }, { passive: true });
  cv.addEventListener("touchmove", (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === stickId) { const p = local(t); stickMove(p.x, p.y); }
  }, { passive: false });
  let atkTouch = null;
  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        if (e.type === "touchend" && performance.now() - stickT0 < FLICK_MS && flick.d > FLICK_PX && state === "play") input.roll = { x: flick.x, y: flick.y };
        stickEnd();
      }
      if (t.identifier === atkTouch) { atkTouch = null; atkHeld = false; }
    }
  };
  cv.addEventListener("touchend", endTouch);
  cv.addEventListener("touchcancel", endTouch);
  // tap sur le canvas = avancer dialogue
  cv.addEventListener("pointerdown", () => { if (state === "dialogue") advanceDialogue(); });

  const btnA = document.getElementById("btn-a");
  const btnB = document.getElementById("btn-b");
  // Boutons : on écoute directement touchstart/touchend (fiable en multi-touch sur iOS,
  // contrairement à pointerdown qui rate le 2e doigt quand le joystick est tenu).
  function bindBtn(el, kind, onHold) {
    el.addEventListener("touchstart", (e) => {
      e.preventDefault(); e.stopPropagation();
      if (onHold) onHold(true);
      pressAction(kind);
    }, { passive: false });
    const up = (e) => { if (e.cancelable) e.preventDefault(); if (onHold) onHold(false); };
    el.addEventListener("touchend", up, { passive: false });
    el.addEventListener("touchcancel", up);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    // souris (bureau) — le preventDefault du touchstart supprime le mousedown synthétique sur mobile
    el.addEventListener("mousedown", (e) => { e.preventDefault(); if (onHold) onHold(true); pressAction(kind); });
    el.addEventListener("mouseup", () => { if (onHold) onHold(false); });
    el.addEventListener("mouseleave", () => { if (onHold) onHold(false); });
  }
  bindBtn(btnA, "attack", (v) => { atkHeld = v; });
  bindBtn(btnB, "interact");
  bindBtn(document.getElementById("btn-c"), "skill");
  const btnW = document.getElementById("btn-w");
  bindBtn(btnW, "arme");
  function pressAction(kind) {
    if (state === "dialogue") { advanceDialogue(); return; }
    if (state !== "play") return;
    if (kind === "attack") input.attack = true;
    if (kind === "interact") input.interact = true;
    if (kind === "skill") input.skill = true;
    if (kind === "arme") input.arme = true;
  }

  // clavier (test / desktop)
  const keys = {};
  addEventListener("keydown", (e) => {
    if (e.target && e.target.tagName === "INPUT") { if (e.key === "Enter") e.target.blur(); return; }
    keys[e.key.toLowerCase()] = true;
    const k = e.key.toLowerCase();
    if (state === "title" && panneaux.length) { if (k === "escape") fermerPanneau(); return; }
    if (state === "dialogue" && scr && scr.mode === "choice" && k >= "1" && k <= "9") { choose(+k - 1); return; }
    if (state === "dialogue" && (k === " " || k === "enter" || k === "e" || k === "j")) { e.preventDefault(); advanceDialogue(); return; }
    if (state === "title" && (k === "enter" || k === " ")) { e.preventDefault(); document.getElementById(hasSave() ? "btn-continue" : "btn-new").click(); return; }
    if (state === "over" && (k === "enter" || k === " ")) { document.getElementById("btn-revive").click(); return; }
    if (state === "lvlup" && (k === "enter" || k === " ")) { e.preventDefault(); document.getElementById("lvl-go").click(); return; }
    if (state === "lvlup" && k === "escape") { document.getElementById("lvl-later").click(); return; }
    if ((state === "talents" || state === "quetes") && (k === "escape" || k === "m" || (state === "quetes" && k === "l"))) { fermerPanneau(); return; }
    if (state === "play") {
      if (k === "j" || k === " ") { e.preventDefault(); input.attack = true; }
      if (k === "e" || k === "f") input.interact = true;
      if (k === "k" || k === "shift") input.skill = true;
      if (k === "c") { const m = Math.hypot(input.mx, input.my); input.roll = m > 0.2 ? { x: input.mx / m, y: input.my / m } : { x: Math.cos(player.an.faceA), y: Math.sin(player.an.faceA) }; }
      if (k === "x") input.arme = true;
      if (k === "m" || k === "escape" || k === "tab") { e.preventDefault(); openMenu(); }
      if (k === "l") ouvrirQuetes();
    } else if (state === "menu" && (k === "m" || k === "escape")) {
      menuEl.hidden = true; state = "play";
    } else if (state === "shop" && k === "escape") {
      shopEl.hidden = true; state = "play";
    }
  });
  addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
  function keyboardMove() {
    let x = 0, y = 0;
    if (keys["arrowleft"] || keys["a"] || keys["q"]) x -= 1;
    if (keys["arrowright"] || keys["d"]) x += 1;
    if (keys["arrowup"] || keys["w"] || keys["z"]) y -= 1;
    if (keys["arrowdown"] || keys["s"]) y += 1;
    if (x || y) { const l = Math.hypot(x, y); input.mx = x / l; input.my = y / l; }
  }

  // ---------------------------------------------------------------- boucle : update
  // musique : calme au village et en forêt, combat dès qu'une bête te prend en chasse (avec 4 s de battement)
  let combatT = 0;
  function majMusique(dt) {
    if (state === "title") { Sons.musique("calme"); return; }
    let combat = false, boss = false;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (e.ia || d < e.aggro * (e.firstHit ? 1.4 : 1)) { combat = true; if (e.def.boss) boss = true; }
    }
    if (combat) combatT = 240; else if (combatT > 0) combatT -= dt;
    Sons.musique(boss ? "boss" : combatT > 0 ? "combat" : "calme");
  }
  function update(dt) {
    time += dt;
    majMusique(dt);
    if (hurtFx > 0) hurtFx -= dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 0.5);
    if (state !== "title") { updateFx(dt); updateAmbient(dt); curNpcs = npcsHere(); updateLiveHud(); }
    for (const n of curNpcs) if (n.def._look > 0) n.def._look -= dt;
    if (trans) { updateTransition(dt); return; }
    if (state === "dialogue") {
      updateScript(dt);
      updateCamera(false, dt);
      input.attack = input.interact = input.skill = false; atkHeld = false;
      if (player.an) { player.an.vx = player.an.vy = 0; player.attack = 0; Chevalier.animer(player.an, 0, 0, dt, {}); }
      return;
    }
    if (hitStop > 0) { hitStop -= dt; return; }   // micro-arrêt à l'impact : les coups ont du poids
    if (state === "mort") {                          // il tombe, puis l'écran de fin
      Chevalier.animer(player.an, 0, 0, dt, { occupe: true });
      updateEnemies(dt);
      if (player.an.mortT > 80) gameOver();
      return;
    }
    if (state !== "play") {
      input.attack = input.interact = input.skill = false; input.roll = null; input.arme = false; atkHeld = false;
      // hors jeu (dialogue, menu…) : le chevalier s'arrête en douceur, les pieds se reposent
      if (player.an && state !== "title") { player.an.vx = player.an.vy = 0; player.attack = 0; player.charge = 0; player.roul = 0; Chevalier.animer(player.an, 0, 0, dt, {}); }
      return;
    }
    keyboardMove();

    // événements scénarisés (contenu/histoire.js)
    if (checkEvents()) return;

    if (lvlQueue.length && !trans) { afficherNiveau(); return; }
    verifierLieux(dt);
    regenHorsCombat(dt);
    majIconeB(dt);
    if (input.interact) {                                // ✋ : parler / fouiller… sinon coup de bouclier
      input.interact = false;
      if (tryInteract() !== false) return;
      coupBouclier();
    }
    if (player.cd > 0) player.cd = Math.max(0, player.cd - dt);
    if (input.skill) { input.skill = false; useSkill(); }
    if (input.arme) { input.arme = false; changerArme(); }
    if (player.roulCd > 0) player.roulCd -= dt;
    if (input.roll) { const r = input.roll; input.roll = null; roulade(r.x, r.y); }

    // attaque : combo de 3 coups (js/chevalier.js) ; le bouton maintenu enchaîne les coups
    const W = curWeapon();
    const an = player.an;
    // appui retenu jusqu'à ce que le coup en cours soit fini : un appui pendant un coup ne se perd plus
    if (input.attack) player.atkBuf = Math.max(12, (player.attack || 0) + 8);
    input.attack = false;
    if (player.atkBuf > 0) player.atkBuf -= dt;
    {
      const G0 = player.attack > 0 ? Chevalier.geste(W.forme, player.step) : null;
      const p0 = player.attack > 0 ? 1 - player.attack / player.atkLen : 1;
      const libre = player.spin <= 0 && player.dash <= 0 && player.bash <= 0 && player.roul <= 0 && an.mortT < 0 &&
        (player.attack <= 0 || p0 >= G0.cles[G0.cles.length - 1].t);   // on peut enchaîner dès l'accompagnement fini
      if (player.atkBuf > 0 && libre) {
        player.atkBuf = 0;
        const suite = player.attack > 0 || time - player.atkFin < 16;
        // attaque en courant : lancé à pleine course, il part direct sur le coup final, en ruée
        const courant = !suite && an.course > 0.55 && an.gait > 0.6;
        const step = courant ? 3 : suite && player.step > 0 && player.step < 3 ? player.step + 1 : 1;
        player.courant = courant;
        let a = an.faceA;
        if (input.mx * input.mx + input.my * input.my > 0.04) a = Math.atan2(input.my, input.mx);
        a = viserEnnemi(a);
        Chevalier.nouveauCoup(player, W.forme, time);
        player.step = step;
        player.attackA = a;
        player.attackDir = Chevalier.vueDe(a, null);
        player.atkLen = Math.max(6, Chevalier.duree(W.cadence * (1 + bonus("cadence")), step));
        player.attack = player.atkLen;
        player.swing++;
        Sons.jouer("coup", { forme: W.forme, step });
        esquives(W);
        player.smashed = false; player.fente = false;
      }
    }
    if (player.attack > 0) {
      player.attack = Math.max(0, player.attack - dt);
      const G = Chevalier.geste(W.forme, player.step), p = 1 - player.attack / player.atkLen;
      const ux = Math.cos(player.attackA), uy = Math.sin(player.attackA);
      // la fente : un pas en avant au moment où le coup part
      if (!player.fente && p >= G.cles[0].t) {
        player.fente = true;
        const f = G.fente * (player.courant ? 1.9 : 0.6);
        Chevalier.pousser(an, ux * f, uy * f);
        if (player.courant) { burst(player.x - ux * 4, player.y + 3, "elan"); player.iframe = Math.max(player.iframe, 10); }
      }
      // coup par-dessus la tête (hache, marteau) : la lame frappe le sol
      if (G.impact && !player.smashed && p > G.impact) {
        player.smashed = true; shake = Math.max(shake, W.forme === "marteau" ? 5 : 3);
        burst(player.x + ux * 15, player.y + uy * 15 + 3, "impact");
      }
      if (player.attack <= 0) player.atkFin = time;
    }
    // attaque chargée : ⚔️ tenu (une fois le coup fini) → l'épée s'arme ; relâché chargé → grand tourbillon
    const tenu = atkHeld || keys["j"] || keys[" "];
    if (tenu && player.attack <= 0 && player.spin <= 0 && player.dash <= 0 && player.bash <= 0 && player.roul <= 0 && player.atkBuf <= 0 && an.mortT < 0) {
      const avant = player.charge;
      player.charge += dt;
      if (avant < CHARGE && player.charge >= CHARGE) { burst(player.x, player.y - 4, "charge"); shake = Math.max(shake, 1.2); Sons.jouer("pret"); }
    } else if (!tenu) {
      if (player.charge >= CHARGE) coupCharge();
      player.charge = 0;
    }
    if (player.bashCd > 0) player.bashCd -= dt;
    if (player.bash > 0) player.bash = Math.max(0, player.bash - dt);
    if (player.spin > 0) {
      player.spin = Math.max(0, player.spin - dt);
      if (player.spin <= 0) player.spinFort = false;
      player.dir = ["down", "left", "up", "right"][(((24 - player.spin) / 3) | 0) % 4];
    }

    // déplacement : élan, marche / course, demi-tour (js/chevalier.js)
    const mvx = input.mx, mvy = input.my;
    const enCoup = player.attack > 0;
    const vo = Chevalier.deplacer(an, mvx, mvy, { vitesse: 1 + bonus("vitesse"), lent: enCoup ? 0.3 : player.charge > 0 ? 0.45 : player.bash > 0 ? 0.2 : 1, bloque: player.dash > 0 || player.roul > 0 || an.mortT >= 0 }, dt);
    const x0 = player.x, y0 = player.y;
    if (player.roul > 0) {
      // roulade : part vite, ralentit en se relevant ; il en sort avec un peu d'élan
      const k = player.roul / ROUL;
      player.roul = Math.max(0, player.roul - dt);
      const v = 3.3 * (0.3 + 0.7 * k);
      moveEntity(player, player.roulDir.x * v * dt, player.roulDir.y * v * dt, 5, 4);
      an.faceA = Math.atan2(player.roulDir.y, player.roulDir.x);
      an.vx = player.roulDir.x * 0.9; an.vy = player.roulDir.y * 0.9;
      if (((time | 0) % 4) === 0) burst(player.x - player.roulDir.x * 3, player.y + 4, "poussiere1");
      if (player.roul <= 0) burst(player.x, player.y + 4, "elan");
    } else if (player.dash > 0) {
      player.dash = Math.max(0, player.dash - dt);
      moveEntity(player, player.dashDir.x * 3.4 * dt, player.dashDir.y * 3.4 * dt, 5, 4);
      an.faceA = Math.atan2(player.dashDir.y, player.dashDir.x);
      an.vx = player.dashDir.x * 1.2; an.vy = player.dashDir.y * 1.2;     // sort de la ruée avec de l'élan
      if (((time | 0) & 1) === 0) fx.push({ kind: "ghost", x: player.x, y: player.y, dir: player.dir, life: 12, max: 12 });
    } else {
      moveEntity(player, vo.dx, vo.dy, 5, 4);
      Chevalier.bloquer(an, player.x - x0, player.y - y0, vo.dx, vo.dy, dt);
    }
    const rdx = player.x - x0, rdy = player.y - y0;
    if (Math.abs(player.kb.x) > 0.1 || Math.abs(player.kb.y) > 0.1) {
      moveEntity(player, player.kb.x * dt, player.kb.y * dt, 5, 4);
      const decay = Math.pow(0.8, dt);
      player.kb.x *= decay; player.kb.y *= decay;
    }
    Chevalier.animer(an, rdx, rdy, dt, {
      viser: enCoup ? player.attackA : player.bash > 0 ? player.bashA : null,
      occupe: enCoup || player.spin > 0 || player.dash > 0 || player.bash > 0 || player.charge > 0 || player.roul > 0,
      pousse: mvx * mvx + mvy * mvy > 0.02,
    });
    if (player.spin > 0) an.dir = player.dir;
    else player.dir = an.dir;
    player.moving = an.gait > 0.5;
    if (player.iframe > 0) player.iframe = Math.max(0, player.iframe - dt);

    // transitions de carte : volet iris qui se ferme puis se rouvre
    const ptx = Math.floor(player.x / TILE), pty = Math.floor(player.y / TILE);
    for (const tr of map.transitions) {
      if (tr.x === ptx && tr.y === pty) {
        const to = tr.to, dx = tr.tx, dy = tr.ty;
        irisTo(() => enterMap(to, dx, dy));
        return;
      }
    }

    // objets posés au sol
    for (const s of map.sol) {
      if (world.ramasse[s.id] || (s.si && !s.si(S))) continue;
      if (Math.hypot(player.x - (s.x + 0.5) * TILE, player.y - (s.y + 0.5) * TILE) < 12) {
        world.ramasse[s.id] = true;
        burst((s.x + 0.5) * TILE, (s.y + 0.5) * TILE, "ramasse");
        giveItem(s.objet);
      }
    }

    updateEnemies(dt);
    updatePickups(dt);
    updateCamera(false, dt);
  }

  function checkEvents() {
    const tx = player.x / TILE, ty = player.y / TILE;
    for (const ev of R.evenements) {
      if (world.vus[ev.id]) continue;
      if (ev.carte && ev.carte !== mapId) continue;
      if (ev.zone) {
        const z = ev.zone;
        if (tx < z.x || tx >= z.x + z.w || ty < z.y || ty >= z.y + z.h) continue;
      }
      if (ev.si && !ev.si(S)) continue;
      world.vus[ev.id] = true;
      save();
      player.moving = false; player.gait = 0;
      runScript(ev.script, ev.nom || "");
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- compétences (contenu/competences.js)
  // Chaque `effet` d'une compétence correspond à une fonction ici.
  const EFFETS = {
    tourbillon() { player.spin = 24; player.swing++; shake = Math.max(shake, 2); burst(player.x, player.y, "souffle"); Sons.jouer("tourbillon"); },
    ruee() {
      const m = Math.hypot(input.mx, input.my);
      player.dashDir = m > 0.2 ? { x: input.mx / m, y: input.my / m } : { ...DIRV[player.dir] };
      player.dash = 15; player.swing++;
      player.iframe = Math.max(player.iframe, 22);
      Sons.jouer("ruee");
    },
    souffle() {
      if (player.hp >= player.maxHp) { toast("Tu es déjà en pleine forme."); return false; }
      player.hp = Math.min(player.maxHp, player.hp + 1); updateHud();
      burst(player.x, player.y, "heal");
    },
    cri() {
      for (const e of enemies) if (!e.dead && Math.hypot(e.x - player.x, e.y - player.y) < 80) { e.stun = 150; e.ch.st = "idle"; }
      burst(player.x, player.y, "cri"); shake = Math.max(shake, 4); Sons.jouer("rage");
    },
  };
  // ---------------------------------------------------------------- coups spéciaux
  const CHARGE = 36;          // images à tenir ⚔️ (après le coup) pour charger
  const BASH = 20;            // durée du coup de bouclier
  const LAME_ECHELLE = 0.85;  // taille réaliste : l'épée va de la hanche au sol, le marteau reste plus petit que le torse
  // couleur de la traînée selon l'arme (r,g,b)
  const TRAINEE = { epee: "250,244,226", hache: "255,196,130", lance: "200,232,250", marteau: "255,214,160" };
  const ROUL = 18;            // durée de la roulade
  const PARADE = 11;          // fenêtre de parade : les premières images du coup de bouclier
  const ICONES = { epee: "🗡️", hache: "🪓", lance: "🔱", marteau: "🔨" };
  const NOMS_FORME = { epee: "épée", hache: "hache", lance: "lance", marteau: "marteau" };
  function coupCharge() {
    player.spin = 24; player.spinFort = true; player.swing++;
    player.iframe = Math.max(player.iframe, 16);
    shake = Math.max(shake, 3.2); hitStop = 2;
    burst(player.x, player.y, "tourbillon");
    Sons.jouer("tourbillon", { fort: true });
  }
  // roulade d'esquive : invulnérable le temps de rouler ; annule le coup en cours (on peut s'en sortir à tout moment)
  function roulade(dx, dy) {
    if (player.roul > 0 || player.roulCd > 0 || player.spin > 0 || player.dash > 0 || player.bash > 0 || player.an.mortT >= 0) return;
    const m = Math.hypot(dx, dy) || 1;
    player.roulDir = { x: dx / m, y: dy / m };
    player.roul = ROUL; player.roulCd = ROUL + 10;
    player.iframe = Math.max(player.iframe, 15);
    if (player.attack > 0) { player.attack = 0; player.atkFin = time; }
    player.charge = 0; player.atkBuf = 0;
    burst(player.x, player.y + 4, "elan");
    Sons.jouer("roulade");
  }
  // armes qu'on fait défiler avec le bouton rapide : la meilleure de chaque sorte (épée, hache…)
  function armesRapides() {
    const best = {};
    for (const id in player.armes) {
      const w = R.armes[id]; if (!w) continue;
      const v = w.degats + (player.armes[id] || 0) * 0.9;
      if (!best[w.forme] || v > best[w.forme].v) best[w.forme] = { id, v };
    }
    return Object.keys(best).map((k) => best[k].id);
  }
  function changerArme() {
    const L = armesRapides();
    if (L.length < 2 || player.attack > 0 || player.spin > 0) return;
    const cur = R.armes[player.arme], i = L.findIndex((id) => R.armes[id].forme === (cur && cur.forme));
    player.arme = L[(i + 1) % L.length];
    player.charge = 0;
    const w = curWeapon();
    floatText(player.x, player.y - 24, w.icone + " " + w.nom, "#f0e2c0");
    Sons.jouer("arme");
    updateHud(); save();
  }
  // points faibles des ennemis (contenu/ennemis.js : faible / resiste / agile)
  function efficacite(e, forme) {
    const d = e.def;
    if (d.faible && d.faible.includes(forme)) return "faible";
    if (d.resiste && d.resiste.includes(forme)) return "resiste";
    return "";
  }
  // une bête agile esquive les armes lentes (hache, marteau) si elle voit le coup venir
  function esquives(W) {
    if (W.cadence < 16) return;
    for (const e of enemies) {
      if (e.dead || !e.def.agile || e.stun > 0 || e.desequilibre > 0 || (e.ia && e.ia.mode === "assaut")) continue;
      if ((e.esqCd || 0) > time) continue;
      const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy) || 1;
      if (d > W.portee + e.r + 16) continue;
      e.esqCd = time + 90;
      if (Math.random() > 0.5) continue;
      const side = Math.random() < 0.5 ? -1 : 1;
      e.kb.x = (dx / d) * 3.2 - (dy / d) * side * 2.2; e.kb.y = (dy / d) * 3.2 + (dx / d) * side * 2.2;
      e.esquive = time;
      floatText(e.x, e.y - e.r - 8, "Esquive !", "#cfd6e0");
      Sons.jouer("esquive");
      aide("agile", "Les loups sautent de côté quand ils voient venir une arme lente. Une épée est plus vive.");
    }
  }
  // petits conseils de combat, une seule fois par partie
  function aide(id, txt) {
    world.aides = world.aides || {};
    if (world.aides[id]) return;
    world.aides[id] = true;
    toast(txt);
  }
  // parade réussie : l'ennemi est déséquilibré, le prochain coup est un « Contre ! » à double dégâts
  function parer(e) {
    const nx = e.x - player.x, ny = e.y - player.y, d = Math.hypot(nx, ny) || 1;
    e.stun = Math.max(e.stun, e.def.boss ? 55 : 110);
    e.desequilibre = e.def.boss ? 70 : 130;
    e.kb.x = (nx / d) * (e.def.boss ? 2 : 4.5); e.kb.y = (ny / d) * (e.def.boss ? 2 : 4.5);
    if (e.ch.st === "dash" || e.ch.st === "windup") { e.ch.st = "stun"; e.ch.t = e.def.boss ? 55 : 80; }
    finAssaut(e);
    e.flash = 8; e.hitT = 0; e.hitA = Math.atan2(ny, nx);
    e.lastSwing = player.swing;
    player.iframe = Math.max(player.iframe, 24);
    player.bashCd = 0;
    hitStop = 7; shake = Math.max(shake, 3.5);
    const mx = (player.x + e.x) / 2, my = (player.y + e.y) / 2;
    burst(mx, my - 4, "parade");
    sparks(mx, my - 4, Math.atan2(ny, nx));
    floatText(player.x, player.y - 24, "Parade !", "#ffe08a");
    Sons.jouer("parade");
  }
  // ✋ devient 🛡️ quand il n'y a personne à qui parler ni rien à fouiller
  let iconeB = "", iconeT = 0;
  function majIconeB(dt) {
    if ((iconeT -= dt) > 0) return;
    iconeT = 8;
    let proche = !!feuProche();
    for (const n of curNpcs) {
      if (proche) break;
      if (n.def.muet) continue;
      if ((n.x * TILE + TILE / 2 - player.x) ** 2 + (n.y * TILE + TILE / 2 - player.y) ** 2 < 24 * 24) proche = true;
    }
    if (!proche) {
      const ft = facingTile(), key = ft.x + "," + ft.y;
      proche = !!(map.signs[key] || map.wells.includes(key) || (map.coffres && map.coffres[key]));
    }
    const ic = proche ? "✋" : "🛡️";
    if (ic !== iconeB) { iconeB = ic; btnB.textContent = ic; btnB.setAttribute("aria-label", proche ? "Parler / fouiller" : "Coup de bouclier"); }
  }
  function coupBouclier() {
    if (player.bashCd > 0 || player.bash > 0 || player.attack > 0 || player.spin > 0 || player.dash > 0 || player.roul > 0 || player.an.mortT >= 0) return;
    let a = player.an.faceA;
    if (input.mx * input.mx + input.my * input.my > 0.04) a = Math.atan2(input.my, input.mx);
    a = viserEnnemi(a);
    player.bashA = a; player.bash = BASH; player.bashCd = 42; player.swing++;
    player.charge = 0;
    Sons.jouer("bouclier");
    Chevalier.pousser(player.an, Math.cos(a) * 1.4, Math.sin(a) * 1.4);
  }
  function useSkill() {
    const c = R.competences[player.comp];
    if (!c || player.cd > 0 || player.attack > 0 || player.spin > 0 || player.dash > 0 || player.roul > 0) return;
    const fn = EFFETS[c.effet];
    if (!fn || fn(c) === false) return;
    player.cd = player.cdMax = Math.round(c.recharge * Math.max(0.3, 1 + bonus("recharge")));
  }

  // ---------------------------------------------------------------- ennemis
  // visée assistée : un ennemi proche, à peu près devant, attire le coup (pratique au doigt)
  function viserEnnemi(a) {
    let best = null, bs = 1e9;
    for (const e of enemies) {
      if (e.dead) continue;
      const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
      if (d > 30 + e.r) continue;
      let da = Math.atan2(dy, dx) - a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 0.95) continue;
      const sc = d + Math.abs(da) * 18;
      if (sc < bs) { bs = sc; best = a + da; }
    }
    return best == null ? a : best;
  }
  function attackBoxes() {
    const boxes = [];
    const W = curWeapon();
    if (player.attack > 0) {
      const p = 1 - player.attack / player.atkLen;
      // la zone ne touche que pendant la frappe du geste (js/chevalier.js), dans la direction exacte du coup
      if (Chevalier.actif(W.forme, player.step, p)) {
        const d = { x: Math.cos(player.attackA), y: Math.sin(player.attackA) };
        const G = Chevalier.geste(W.forme, player.step);
        if (W.forme === "lance" || G === Chevalier.geste("epee", 3)) {
          const loin = W.forme === "lance" ? 24 : 20;
          boxes.push({ x: player.x + d.x * 10, y: player.y + d.y * 10, r: W.portee });
          boxes.push({ x: player.x + d.x * loin, y: player.y + d.y * loin, r: W.forme === "lance" ? W.portee : W.portee * 0.7 });
        } else {
          const off = W.forme === "marteau" ? 14 : 11;
          boxes.push({ x: player.x + d.x * off, y: player.y + d.y * off, r: W.portee });
        }
      }
    }
    if (player.spin > 0 && player.spin < 21) boxes.push({ x: player.x, y: player.y, r: player.spinFort ? 34 : 24, round: true, fort: player.spinFort });
    if (player.bash > BASH * 0.35 && player.bash < BASH * 0.8) {
      const d = { x: Math.cos(player.bashA), y: Math.sin(player.bashA) };
      boxes.push({ x: player.x + d.x * 10, y: player.y + d.y * 10, r: 12, bouclier: true });
    }
    if (player.dash > 0) boxes.push({ x: player.x, y: player.y, r: 12, round: true });
    return boxes;
  }

  function hitEnemy(e, b) {
    const W = curWeapon();
    // le bouclier arrive pendant que la bête attaque : parade
    const attaque = (e.ia && (e.ia.mode === "assaut" || (e.ia.mode === "prep" && e.ia.t < 8))) || e.ch.st === "dash";
    if (b.bouclier && attaque) { parer(e); return; }
    let dmg = weaponDmg();
    if (b.fort) dmg = dmg * 2;
    else if (b.round) { const c = R.competences[player.comp]; dmg = Math.max(1, dmg + ((c && c.degats) || 0) - 1); }
    if (b.bouclier) dmg = 1;
    const final = !b.round && !b.bouclier && player.step === 3;            // 3e coup du combo : plus fort, repousse plus loin
    if (final) dmg = Math.ceil(dmg * 1.5);
    dmg += bonusBestiaire(e.type);
    // la bonne arme contre la bonne bête (contenu/ennemis.js)
    const eff = b.bouclier ? "" : efficacite(e, W.forme);
    if (eff === "faible") dmg = Math.ceil(dmg * 1.6);
    if (eff === "resiste") dmg = Math.max(1, Math.round(dmg * 0.6));
    // après une parade : contre à double dégâts
    const contre = e.desequilibre > 0 && !b.bouclier;
    if (contre) { dmg *= 2; e.desequilibre = 0; }
    const crit = Math.random() < bonus("crit");
    if (crit) dmg *= 2;
    if (!e.firstHit) e.firstHit = time;      // début du combat contre cet ennemi (pour « sans une égratignure »)
    e.hp -= dmg;
    e.flash = 10;
    let nx, ny;
    if (b.round) { const a = Math.atan2(e.y - player.y, e.x - player.x); nx = Math.cos(a); ny = Math.sin(a); }
    else if (b.bouclier) { nx = Math.cos(player.bashA); ny = Math.sin(player.bashA); }
    else { nx = Math.cos(player.attackA); ny = Math.sin(player.attackA); }
    const lanceArrete = W.forme === "lance" && !b.round && !b.bouclier && e.ch.st === "dash";   // la lance arrête net une charge
    if (lanceArrete) { e.ch.st = "stun"; e.ch.t = 60; e.stun = Math.max(e.stun, 60); floatText(e.x, e.y - e.r - 14, "Arrêté !", "#c8e8fa"); }
    const k = W.recul * (e.def.boss ? 0.3 : 1) * (e.ch.st === "dash" && !b.bouclier ? 0 : 1) * (final ? 1.6 : 1) * (b.fort ? 1.8 : 1) * (b.bouclier ? 2.2 : 1) * (eff === "resiste" ? 0.5 : 1) * (contre ? 1.6 : 1);
    if (b.bouclier) burst(e.x - nx * e.r * 0.5, e.y - ny * e.r * 0.5, "bouclier");
    if (b.bouclier && !e.def.boss) { e.stun = Math.max(e.stun, 55); if (e.ch.st === "dash" || e.ch.st === "windup") { e.ch.st = "idle"; e.ch.t = 60; } }
    e.hitT = 0; e.hitA = Math.atan2(ny, nx);                  // réaction au coup (drawEnemy)
    finAssaut(e);
    e.kb.x = nx * k; e.kb.y = ny * k;
    floatText(e.x, e.y - e.r - 6, crit ? dmg + "!" : String(dmg), eff === "resiste" ? "#b8bcc4" : crit || contre ? "#ffb347" : e.def.boss ? "#ffd27a" : "#fff4d6");
    if (contre) floatText(e.x, e.y - e.r - 15, "Contre !", "#ffb347");
    else if (eff === "faible") floatText(e.x, e.y - e.r - 15, "Efficace !", "#d8eca8");
    else if (eff === "resiste") {
      floatText(e.x, e.y - e.r - 15, "Ça glisse…", "#b8bcc4");
      const f = e.def.faible && e.def.faible[0], aLa = f && armesRapides().some((id) => R.armes[id].forme === f);
      aide("resiste:" + e.type, e.def.nom + " : ton " + NOMS_FORME[W.forme] + " glisse dessus. " +
        (!f ? "Essaie une autre arme." : aLa ? "Change d'arme : touche " + ICONES[W.forme] + " près des boutons pour prendre ta " + NOMS_FORME[f] + "." : "Il faudrait une " + NOMS_FORME[f] + "…"));
    }
    Sons.jouer("touche", { dessin: e.dessin, forme: b.bouclier ? "marteau" : W.forme, fort: final || b.fort, glisse: eff === "resiste", efficace: eff === "faible", contre });
    sparks(e.x - nx * e.r * 0.6, e.y - ny * e.r * 0.6, Math.atan2(ny, nx));
    hitStop = (W.forme === "marteau" ? 5 : W.forme === "hache" ? 3.5 : 2.2) + (final ? 2.5 : 0) + (contre ? 4 : 0) - (eff === "resiste" ? 1.2 : 0);
    shake = Math.max(shake, (W.forme === "marteau" ? 4 : W.forme === "hache" ? 2.6 : 1.4) + (final ? 1.4 : 0));
    if (e.hp <= 0) killEnemy(e);
  }

  // comportement « charge » : se met en position, tremble, puis fonce tout droit ; sonné s'il percute un mur
  function chargeAI(e, dx, dy, dist, dt) {
    const c = e.ch;
    c.t -= dt;
    if (c.st === "idle") {
      if (dist > 1) moveEntity(e, (dx / dist) * e.speed * 0.55 * dt, (dy / dist) * e.speed * 0.55 * dt, e.r - 1, e.r - 1);
      if (c.t <= 0 && dist < 130) { c.st = "windup"; c.t = 44; Sons.jouer("grogne", { boss: e.def.boss }); }
    } else if (c.st === "windup") {
      if (c.t > 16 && dist > 1) { c.vx = dx / dist; c.vy = dy / dist; }   // vise… puis se fige
      if (c.t <= 0) { c.st = "dash"; c.t = 36; }
    } else if (c.st === "dash") {
      const ox = e.x, oy = e.y;
      moveEntity(e, c.vx * 3 * dt, c.vy * 3 * dt, e.r - 1, e.r - 1);
      if (((time | 0) % 3) === 0) burst(e.x, e.y + e.r * 0.6, "poussiere1");
      if (Math.hypot(e.x - ox, e.y - oy) < 0.6 * dt) {       // mur !
        c.st = "stun"; c.t = 80; e.stun = 80;
        shake = Math.max(shake, 6);
        burst(e.x + c.vx * e.r, e.y + c.vy * e.r, "impact");
      } else if (c.t <= 0) { c.st = "idle"; c.t = 70; }
    } else if (c.st === "stun") {
      if (c.t <= 0) { c.st = "idle"; c.t = 60; }
    }
    if (c.st !== "dash") e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
  }

  // ---- meute : les bêtes rôdent en cercle autour du chevalier et attaquent chacune leur tour.
  // rode → (jeton libre) prep (se tasse, vise) → assaut (bondit) → recul (s'éloigne en te fixant) → rode
  const MEUTE = {
    // anneau : distance où elles rôdent ; lance : distance max pour bondir ; prep ≈ 40 % du geste dessiné (js/ennemis.js)
    slime: { anneau: 30, lance: 34, assaut: 3, prep: 20, duree: 34, max: 2 },
    loup: { anneau: 40, lance: 54, assaut: 2.1, prep: 17, duree: 40, max: 1 },
  };
  let meuteCd = 0;
  const enMeute = (e) => !e.def.boss && e.comportement !== "charge" && MEUTE[e.dessin];
  const faceVers = (e, dx, dy) => { e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"); };
  // le slime avance par petits bonds : la vitesse pulse au lieu d'être constante
  function pas(e, dt) {
    if (e.dessin !== "slime") return 1;
    e.hopPh = (e.hopPh || Math.random() * 6) + dt * 0.11;
    return Math.max(0, Math.sin(e.hopPh)) * 1.9;
  }
  function meuteAI(e, M, dx, dy, dist, dt, jetons) {
    const ia = e.ia || (e.ia = { mode: "rode", t: 0, attente: 20 + Math.random() * 60, cote: Math.random() < 0.5 ? -1 : 1, vx: 0, vy: 0 });
    const ux = dx / dist, uy = dy / dist;                    // vers le joueur
    ia.t -= dt;
    let vx = 0, vy = 0, v = e.speed;
    if (ia.mode === "rode") {
      ia.attente -= dt;
      if (ia.t <= 0) { ia.t = 70 + Math.random() * 90; if (Math.random() < 0.35) ia.cote *= -1; }
      // rapproche / éloigne jusqu'à l'anneau, et tourne autour
      const ecart = Math.max(-1, Math.min(1, (dist - M.anneau) / 14));
      const tour = 0.75 * Math.max(0, 1 - Math.abs(dist - M.anneau) / 40);
      vx = ux * ecart - uy * ia.cote * tour; vy = uy * ecart + ux * ia.cote * tour;
      const n = Math.hypot(vx, vy); if (n > 1) { vx /= n; vy /= n; }
      v *= dist > M.anneau + 24 || dist < M.anneau * 0.6 ? 1 : 0.7;
      if (ia.attente <= 0 && dist < M.lance && meuteCd <= 0 && jetons[e.dessin] < M.max && state === "play") {
        ia.mode = "prep"; ia.t = M.prep; jetons[e.dessin]++; meuteCd = 40;
        Sons.jouer("grogne", { dessin: e.dessin });
      }
    } else if (ia.mode === "prep") {                          // se tasse en te fixant… (signal pour esquiver)
      ia.vx = ux; ia.vy = uy;
      vx = -ux * 0.25; vy = -uy * 0.25;
      if (e._anim && e._anim.atk <= 0) e._anim.cd = 0;        // le dessin de l'attaque part maintenant (drawEnemy)
      if (ia.t <= 0) { ia.mode = "assaut"; ia.t = M.duree; }
    } else if (ia.mode === "assaut") {                         // …puis bondit, en corrigeant à peine sa visée
      ia.vx += (ux - ia.vx) * 0.04 * dt; ia.vy += (uy - ia.vy) * 0.04 * dt;
      const n = Math.hypot(ia.vx, ia.vy) || 1;
      vx = ia.vx / n; vy = ia.vy / n; v *= M.assaut;
      if (ia.t <= 0) { ia.mode = "recul"; ia.t = 60; }
    } else {                                                  // recul : s'éloigne à reculons
      vx = -ux; vy = -uy; v *= 0.95;
      if (ia.t <= 0 || dist > M.anneau - 4) { ia.mode = "rode"; ia.attente = 50 + Math.random() * 80; ia.t = 0; }
    }
    if (ia.mode !== "assaut") v *= pas(e, dt);
    moveEntity(e, vx * v * dt, vy * v * dt, e.r - 1, e.r - 1);
    faceVers(e, dx, dy);
  }
  // écarte les bêtes trop proches les unes des autres (une meute, pas un tas)
  function separer(dt) {
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i]; if (a.dead) continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j]; if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + b.r + 3;
        if (d >= min) continue;
        const p = Math.min(1.2, (min - d) * 0.25) * dt, nx = dx / d, ny = dy / d;
        const wa = a.def.boss ? 0.15 : 1, wb = b.def.boss ? 0.15 : 1;
        moveEntity(a, -nx * p * wa, -ny * p * wa, a.r - 1, a.r - 1);
        moveEntity(b, nx * p * wb, ny * p * wb, b.r - 1, b.r - 1);
      }
    }
  }
  function finAssaut(e) { if (e.ia && (e.ia.mode === "assaut" || e.ia.mode === "prep")) { e.ia.mode = "recul"; e.ia.t = 60; } }

  function updateEnemies(dt) {
    const boxes = attackBoxes();
    if (meuteCd > 0) meuteCd -= dt;
    const jetons = { slime: 0, loup: 0 };
    for (const e of enemies) if (!e.dead && e.ia && (e.ia.mode === "prep" || e.ia.mode === "assaut")) jetons[e.dessin]++;
    separer(dt);
    for (const e of enemies) {
      if (e.dead) {                                        // le corps glisse encore sous le coup, puis l'animation de mort
        e.mortT = (e.mortT || 0) + dt;
        if (Math.abs(e.kb.x) + Math.abs(e.kb.y) > 0.05) {
          moveEntity(e, e.kb.x * dt, e.kb.y * dt, e.r - 1, e.r - 1);
          const dk = Math.pow(0.8, dt); e.kb.x *= dk; e.kb.y *= dk;
        }
        continue;
      }
      if (e.hitT !== undefined) e.hitT += dt;
      // phases de boss
      const ph = e.def.phases || [];
      for (let i = e.phase + 1; i < ph.length; i++) {
        if (e.hp / e.maxHp > ph[i].sous) break;
        e.phase = i;
        if (ph[i].comportement) { e.comportement = ph[i].comportement; e.ch = { st: "idle", t: 50, vx: 0, vy: 0 }; }
        if (ph[i].vitesse) e.speed = ph[i].vitesse;
        if (ph[i].message) toast(ph[i].message);
        shake = Math.max(shake, 5); burst(e.x, e.y, "rage"); Sons.jouer("rage");
      }
      if (e.flash > 0) e.flash -= dt;
      if (e.stun > 0) e.stun -= dt;
      if (e.desequilibre > 0) e.desequilibre -= dt;
      e.wanderT -= dt;
      const dx = player.x - e.x, dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      if (Math.abs(e.kb.x) > 0.1 || Math.abs(e.kb.y) > 0.1) {
        moveEntity(e, e.kb.x * dt, e.kb.y * dt, e.r - 1, e.r - 1);
        const decay = Math.pow(0.78, dt);
        e.kb.x *= decay; e.kb.y *= decay;
      } else if (e.stun > 0) {
        // sonné : ne bouge pas
      } else if (e.comportement === "charge" && dist < e.aggro) {
        chargeAI(e, dx, dy, dist, dt);
      } else if (enMeute(e) && (dist < e.aggro || (e.ia && dist < e.aggro * 1.6))) {
        meuteAI(e, MEUTE[e.dessin], dx, dy, dist, dt, jetons);
      } else {
        let vx = 0, vy = 0;
        if (e.ia) e.ia = null;                                // perdu de vue : la meute se défait
        if (dist < e.aggro) { vx = dx / dist; vy = dy / dist; faceVers(e, dx, dy); }
        else {
          if (e.wanderT <= 0) {
            e.wanderT = 40 + Math.random() * 60;
            const a = Math.random() * Math.PI * 2;
            e.wander = Math.random() < 0.4 ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) };
          }
          vx = e.wander.x; vy = e.wander.y;
          if (vx || vy) faceVers(e, vx, vy);
        }
        const k = e.speed * pas(e, dt) * (dist < e.aggro ? 1 : 0.6);
        moveEntity(e, vx * k * dt, vy * k * dt, e.r - 1, e.r - 1);
      }
      // sur la carte continue, les bêtes ne remontent pas dans le village
      const nLim = (map.forestY || 0) * TILE;
      if (nLim && e.y < nLim + e.r) e.y = nLim + e.r;

      // touché par une attaque ? (un seul coup par geste)
      if (e.lastSwing !== player.swing) {
        for (const b of boxes) {
          if (Math.hypot(e.x - b.x, e.y - b.y) < b.r + e.r) { e.lastSwing = player.swing; hitEnemy(e, b); break; }
        }
      }
      if (e.dead) continue;
      // contact avec le joueur
      if (e.flash <= 0 && e.stun <= 0 && player.iframe <= 0 && player.dash <= 0 && dist < e.r + 5) {
        const before = player.hp;
        let coup = e.dmg + (e.ch.st === "dash" ? 0.5 : 0) + diff().coup;
        // 🛡️ levé juste avant le choc, tourné vers la bête : parade
        if (player.bash > BASH - PARADE) {
          let da = Math.atan2(-dy, -dx) - player.bashA; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) < 1.8) { parer(e); continue; }
        }
        if (Math.random() < Math.min(0.5, bonus("parade"))) {     // parade : le coup ne passe pas
          player.iframe = 30;
          player.kb.x = (-dx / dist) * 1.4; player.kb.y = (-dy / dist) * 1.4;
          floatText(player.x, player.y - 22, "Paré !", "#cfe4ff");
          sparks((player.x + e.x) / 2, (player.y + e.y) / 2, Math.atan2(dy, dx));
          if (e.ch.st === "dash") { e.ch.st = "idle"; e.ch.t = 70; }
          finAssaut(e);
          continue;
        }
        if (coup >= 1.5 && aSpecial("peauDure")) coup -= 0.5;
        player.hp -= coup;
        player.an.hurtT = 0; player.attack = 0; player.atkBuf = 0;    // le coup reçu interrompt le geste
        lastHurt = time; regenT = 0;
        player.iframe = 50;
        hurtFx = 20;
        Sons.jouer("aie");
        shake = Math.max(shake, 3);
        player.kb.x = (-dx / dist) * (e.ch.st === "dash" ? 4 : 1.8); player.kb.y = (-dy / dist) * (e.ch.st === "dash" ? 4 : 1.8);
        if (e.ch.st === "dash") { e.ch.st = "idle"; e.ch.t = 70; }
        finAssaut(e);
        updateHud();
        if (player.hp <= 0 && aSpecial("rempart") && !player.rempartUse) {   // dernier rempart
          player.hp = 0.5; player.rempartUse = true; player.iframe = 90;
          floatText(player.x, player.y - 26, "Dernier rempart !", "#ffd27a");
          burst(player.x, player.y, "level"); updateHud();
        }
        for (let c = Math.floor(Math.max(0, player.hp)); c < Math.ceil(before); c++) {
          const hh = heartsEl.children[c];
          if (hh) { hh.classList.remove("hit"); void hh.offsetWidth; hh.classList.add("hit"); }
        }
        if (player.hp <= 0) { player.hp = 0; updateHud(); mourir(dx); return; }
      }
    }
    enemies = enemies.filter((e) => !e.dead || e.mortT < e.deadT);
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true; e.mortT = 0; e.deadT = e.def.boss ? 90 : 48;     // le corps reste le temps de l'animation (drawEnemyMort)
    if (e.ia) e.ia = null;
    // il tombe loin du coup ; le loup vu de face/dos se tourne de profil pour que sa chute se lise
    const ca = Math.cos(e.hitA || 0);
    e.chute = ca >= 0 ? 1 : -1;
    if (e.dessin === "loup" && (e.dir === "up" || e.dir === "down")) e.dir = ca >= 0 ? "left" : "right";
    burst(e.x, e.y, e.def.boss ? "bossmort" : e.dessin === "slime" ? "slimemort" : "mort");
    Sons.jouer("mort", { boss: e.def.boss });
    world.kills[e.type] = (world.kills[e.type] || 0) + 1;
    if (e.def.unique) world.flags[e.def.unique] = true;
    for (const it of e.def.butin || []) pickups.push({ kind: "item", item: it, x: e.x, y: e.y, t: 0 });
    const [lo, hi] = e.gold;
    const g = Math.round((lo + ((Math.random() * (hi - lo + 1)) | 0)) * diff().or);
    for (let i = 0; i < g; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.2;
      pickups.push({ kind: "coin", x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 0, vz: 1.6 + Math.random(), t: 0, v: 1 });
    }
    if (Math.random() < diff().coeurChance * (e.elite ? 2 : 1) && player.hp < player.maxHp) pickups.push({ kind: "heart", x: e.x, y: e.y, t: 0 });
    if (e.def.boss) { shake = 9; hitStop = 12; }
    onEnemyKilled(e.type);
    if (e.def.surMort) e.def.surMort(S);
    save();
    xpCombat(e);
  }
  function xpCombat(e) {
    if (Math.random() < bonus("volDeVie") && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + 0.5); floatText(player.x, player.y - 30, "+½ ❤", "#ff9fb0"); updateHud();
    }
    // enchaînement : les ennemis abattus à moins de 3 s d'écart
    comboN = time - comboT < 180 ? comboN + 1 : 1;
    comboT = time;
    if (!e.def.xp) return;
    let xp = e.def.xp * (e.elite ? 3 : 1);
    if (comboN > 1) { xp += Math.min(10, 2 * (comboN - 1)); floatText(e.x, e.y - e.r - 16, "Enchaînement ×" + comboN, "#ffe08a"); }
    const parfait = e.firstHit && lastHurt < e.firstHit;
    if (parfait) {
      const b = Math.round(xp * 0.5);
      xp += b;
      if (b >= 3) floatText(e.x, e.y - e.r - 24, "Sans une égratignure !", "#bff0a8");
    }
    gainXp(xp);
    // bestiaire
    if (!e.def.boss) {
      const k = world.kills[e.type] || 0, nom = e.def.nom || e.type;
      for (const p of PALIERS) if (k === p.n) {
        toast("Bestiaire : " + p.n + " × " + nom + (p.degat ? " — +1 dégât contre eux" : ""));
        gainXp(p.xp);
      }
    }
  }

  function updatePickups(dt) {
    for (const p of pickups) {
      if (p.got) continue;
      p.t += dt;
      if (p.vz !== undefined) {             // pièces qui jaillissent puis rebondissent
        p.z += p.vz * dt; p.vz -= 0.22 * dt;
        if (p.z <= 0) { p.z = 0; p.vz = Math.abs(p.vz) > 0.5 ? -p.vz * 0.4 : 0; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.9, dt); p.vy *= Math.pow(0.9, dt);
      }
      const dx = player.x - p.x, dy = player.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 34 && p.kind === "coin" && p.t > 16) { p.x += dx / d * 2.1 * dt; p.y += dy / d * 2.1 * dt; }
      if (d < 9 && (p.kind !== "coin" || p.t > 12)) {
        p.got = true;
        if (p.kind === "coin") { player.gold += p.v || 1; fx.push({ kind: "glint", x: p.x, y: p.y, life: 10, max: 10 }); Sons.jouer("piece"); }
        else if (p.kind === "heart") { player.hp = Math.min(player.maxHp, player.hp + 1); burst(player.x, player.y, "heal"); Sons.jouer("coeur"); }
        else if (p.kind === "item") { giveItem(p.item); burst(p.x, p.y, "ramasse"); }
        updateHud();
        if (p.kind !== "item") save();
      }
    }
    pickups = pickups.filter((p) => !p.got);
  }

  // ---------------------------------------------------------------- caméra
  function updateCamera(snap, dt) {
    const vw = VIEW_W, vh = VIEW_H;
    let tx = player.x - vw / 2, ty = player.y - vh / 2;
    const maxX = Math.max(0, map.w * TILE - vw);
    const maxY = Math.max(0, map.h * TILE - vh);
    tx = Math.max(0, Math.min(maxX, tx));
    ty = Math.max(0, Math.min(maxY, ty));
    if (map.w * TILE < vw) tx = (map.w * TILE - vw) / 2;
    if (map.h * TILE < vh) ty = (map.h * TILE - vh) / 2;
    if (snap) { cam.x = tx; cam.y = ty; return; }
    // suivi souple, indépendant du framerate
    const k = 1 - Math.pow(0.78, dt || 1);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    // évite le sur-lissage résiduel (sinon micro-dérive infinie)
    if (Math.abs(tx - cam.x) < 0.06) cam.x = tx;
    if (Math.abs(ty - cam.y) < 0.06) cam.y = ty;
  }

  // ---------------------------------------------------------------- rendu
  // ---- le jeu reste vertical même si on penche le téléphone ----
  // iOS ignore « orientation: portrait » du manifest : quand le téléphone passe en
  // paysage, on contre-tourne toute la page pour qu'elle reste collée au téléphone.
  let tourne = 0; // 0, -90 ou 90 : rotation CSS appliquée au <body>
  function angleEcran() {
    if (typeof window.orientation === "number") return window.orientation; // iOS
    const a = screen.orientation && screen.orientation.angle;
    return a === 270 ? -90 : (a || 0);
  }
  function orienter() {
    const W = window.innerWidth, H = window.innerHeight;
    const tel = W > H && H < 520 && matchMedia("(pointer: coarse)").matches;
    const ang = angleEcran();
    const t = !tel ? 0 : (ang === -90 ? 90 : -90);
    const html = document.documentElement, s = html.style;
    tourne = t;
    html.classList.toggle("tourne", !!t);
    if (!t) { for (const k of ["--rw", "--rh", "--rt", "--vw", "--sa-t", "--sa-r", "--sa-b", "--sa-l"]) s.removeProperty(k); return; }
    s.setProperty("--rw", H + "px");
    s.setProperty("--rh", W + "px");
    s.setProperty("--vw", H / 100 + "px"); // 1vw du contenu = 1 % de sa largeur (la hauteur de l'écran)
    s.setProperty("--rt", t === -90 ? `translateY(${H}px) rotate(-90deg)` : `translateX(${W}px) rotate(90deg)`);
    // l'encoche change de côté par rapport au contenu tourné
    const env = (c) => `env(safe-area-inset-${c})`;
    const m = t === -90 ? { t: "left", r: "top", b: "right", l: "bottom" } : { t: "right", r: "bottom", b: "left", l: "top" };
    for (const k in m) s.setProperty("--sa-" + k, env(m[k]));
  }
  // coordonnées d'un doigt (écran) → coordonnées dans la page tournée
  function local(t) {
    if (tourne === -90) return { x: window.innerHeight - t.clientY, y: t.clientX };
    if (tourne === 90) return { x: t.clientY, y: window.innerWidth - t.clientX };
    return { x: t.clientX, y: t.clientY };
  }

  function resize() {
    orienter();
    // taille AVANT rotation (getBoundingClientRect donnerait la boîte tournée)
    const r = { width: cv.clientWidth, height: cv.clientHeight };
    if (r.width < 2 || r.height < 2) return; // mise en page en transition : on garde l'ancienne taille
    // La vue garde TOUJOURS les proportions réelles de l'écran (sinon tout s'étire).
    // Écran haut → on voit plus loin en haut/bas ; écran large → plus loin sur les côtés ;
    // au-delà des bornes, on zoome au lieu de déformer.
    const a = r.height / r.width;
    let w = 240, h = 240 * a;
    if (h < 280) { h = 280; w = 280 / a; } // paysage : plus de côté
    if (w > 440) { w = 440; h = 440 * a; } // très large : on zoome
    if (h > 540) { h = 540; w = 540 / a; } // très haut : on zoome
    VIEW_W = Math.round(w);
    VIEW_H = Math.round(h);
    DPR = Math.max(1, Math.min(DPR_MAX, Math.min(window.devicePixelRatio || 1, 2) * r.width / VIEW_W));
    cv.width = Math.round(VIEW_W * DPR);
    cv.height = Math.round(VIEW_H * DPR);
    ctx.imageSmoothingEnabled = true;
    updateCamera(true);
  }
  addEventListener("resize", resize);
  addEventListener("orientationchange", () => setTimeout(resize, 120));
  // filet : si la taille réelle du canevas change sans événement « resize » (iPhone, panneaux…)
  if (window.ResizeObserver) {
    let dernier = "";
    new ResizeObserver(() => {
      const cle = window.innerWidth + "x" + window.innerHeight + "/" + cv.clientWidth + "x" + cv.clientHeight;
      if (cle !== dernier) { dernier = cle; resize(); }
    }).observe(cv);
  }

  // positions écran en sous-pixel (lissage) — la caméra est arrondie une seule fois par image
  function px(v) { return v - cam.x; }
  function py(v) { return v - cam.y; }

  // -------- helpers de rendu « peint »
  function lgV(x, y0, y1, a, b, c) {
    const g = ctx.createLinearGradient(x, y0, x, y1);
    g.addColorStop(0, a); if (c) { g.addColorStop(0.5, b); g.addColorStop(1, c); } else g.addColorStop(1, b);
    return g;
  }
  function lgH(x0, x1, y, a, b, c) {
    const g = ctx.createLinearGradient(x0, y, x1, y);
    g.addColorStop(0, a); if (c) { g.addColorStop(0.5, b); g.addColorStop(1, c); } else g.addColorStop(1, b);
    return g;
  }
  function orb(cx, cy, r, lit, mid, dark) {
    const g = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.42, r * 0.08, cx, cy, r * 1.06);
    g.addColorStop(0, lit); g.addColorStop(0.55, mid); g.addColorStop(1, dark);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  }
  // soleil en haut-gauche -> ombre projetée vers le bas-droite
  function castShadow(wx, wy, len, wid) {
    const x = wx - cam.x + len * 0.4, y = wy - cam.y + wid * 0.5;
    ctx.save();
    ctx.translate(x, y); ctx.scale(1, 0.4);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, len);
    g.addColorStop(0, "rgba(24,28,36,.26)"); g.addColorStop(0.6, "rgba(24,28,36,.1)"); g.addColorStop(1, "rgba(24,28,36,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, len, 0, 7); ctx.fill();
    ctx.restore();
  }
  function blade(bx, by, h, ph, lit) {
    const s = Math.sin(time * 0.05 + ph) * (0.6 + h * 0.1);
    ctx.strokeStyle = lit ? "rgba(160,180,110,.55)" : "rgba(74,92,45,.5)";
    ctx.lineWidth = 0.8; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + s * 0.5, by - h * 0.6, bx + s, by - h); ctx.stroke();
  }

  // ce qui BOUGE sur le sol (le reste est pré-rendu une fois par js/sol.js)
  function drawTile(c, sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    if (!map.floor && c === "." && ((sx * 7 + sy * 11) % 6) === 0) { blade(X + 5, Y + 13, 4, sx + sy, true); blade(X + 10, Y + 14, 5, sx * 2, false); }
    switch (c) {
      case ",":
        ctx.fillStyle = COL.grassRim; blade(X + 4, Y + 13, 5, sx, true); blade(X + 12, Y + 12, 5, sy, true);
        for (const f of [[5, 6], [11, 10], [8, 13]]) {
          ctx.save(); ctx.globalCompositeOperation = "screen";
          const g = ctx.createRadialGradient(X + f[0], Y + f[1], 0, X + f[0], Y + f[1], 4);
          g.addColorStop(0, "rgba(255,244,210,.5)"); g.addColorStop(1, "rgba(255,244,210,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X + f[0], Y + f[1], 4, 0, 7); ctx.fill(); ctx.restore();
          ctx.fillStyle = COL.flower; ctx.beginPath(); ctx.arc(X + f[0], Y + f[1], 1.3, 0, 7); ctx.fill();
        }
        break;
      case "~":
        for (let i = 0; i < 4; i++) blade(X + 2 + i * 4, Y + 15, 8 + (i % 2) * 3, sx * 3 + i, i % 2 === 0);
        break;
      case "w": { // courant : rides qui glissent + reflets qui scintillent
        const fl = (time * 0.25 + sy * 5) % 16;
        ctx.strokeStyle = "rgba(156,200,196,.28)"; ctx.lineWidth = 0.6; ctx.lineCap = "round";
        for (const [oy, ph] of [[6, 0], [11, 7]]) {
          const xx = X + ((fl + ph + sx * 3) % 16) - 3;
          ctx.beginPath(); ctx.moveTo(xx, Y + oy); ctx.quadraticCurveTo(xx + 2.5, Y + oy - 0.8, xx + 5, Y + oy); ctx.stroke();
        }
        const tw = Math.sin(time * 0.09 + sx * 2.3 + sy * 1.7);
        if (tw > 0.75) { ctx.fillStyle = "rgba(240,250,240," + (tw - 0.75) * 3 + ")"; ctx.fillRect(X + 4 + ((sx * 5) % 8), Y + 4 + ((sy * 3) % 7), 1, 0.6); }
        break;
      }
      case "p": { // potager : sillons de terre + choux et fanes de carottes
        const v = (sx * 5 + sy * 3) % 4;
        for (const [cx, cy, kind] of [[4, 4, v & 1], [12, 4, (v + 1) & 1], [8, 12, (v >> 1) & 1]]) {
          const sw = Math.sin(time * 0.04 + sx + cx) * 0.5;
          if (kind) {           // chou
            orb(X + cx, Y + cy, 3, "#b6cf8a", "#7a9a4e", "#4a6a2e");
            ctx.strokeStyle = "rgba(60,90,40,.6)"; ctx.lineWidth = 0.6;
            ctx.beginPath(); ctx.arc(X + cx, Y + cy, 1.6, 0, 7); ctx.stroke();
          } else {              // carotte : fanes
            ctx.strokeStyle = "#6f9a44"; ctx.lineWidth = 1; ctx.lineCap = "round";
            for (const o of [-1.5, 0, 1.5]) { ctx.beginPath(); ctx.moveTo(X + cx, Y + cy + 2); ctx.quadraticCurveTo(X + cx + o, Y + cy - 1, X + cx + o * 1.6 + sw, Y + cy - 3); ctx.stroke(); }
            ctx.fillStyle = "#d97a30"; ctx.beginPath(); ctx.arc(X + cx, Y + cy + 2.2, 1.2, 0, 7); ctx.fill();
          }
        }
        break;
      }
      case "F": { // massif de fleurs
        const pal = ["#e8b4a0", "#e6d07a", "#c9a0d8", "#f0ead8", "#e0866a"];
        for (let i = 0; i < 7; i++) {
          const fx2 = X + 3 + ((i * 37 + sx * 11) % 10), fy2 = Y + 5 + ((i * 23 + sy * 7) % 7);
          const sw = Math.sin(time * 0.05 + i + sx) * 0.6;
          ctx.strokeStyle = "#5e7a38"; ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(fx2, fy2 + 3); ctx.lineTo(fx2 + sw, fy2); ctx.stroke();
          ctx.fillStyle = pal[(i + sx + sy) % pal.length];
          ctx.beginPath(); ctx.arc(fx2 + sw, fy2, 1.4, 0, 7); ctx.fill();
          ctx.fillStyle = "rgba(255,240,180,.8)"; ctx.fillRect(fx2 + sw - 0.3, fy2 - 0.3, 0.6, 0.6);
        }
        break;
      }
      case "m": { // champignons (luminescents dans la grotte)
        const cave = map.zone === "grotte";
        for (const [cx, cy, s] of [[5, 10, 1], [9, 12, 0.8], [11, 8, 0.65]]) {
          ctx.fillStyle = "#e8dcc4"; ctx.fillRect(X + cx - 0.6 * s, Y + cy - 1, 1.2 * s, 3 * s);
          ctx.fillStyle = cave ? "#5ad8c8" : "#b4573e";
          ctx.beginPath(); ctx.ellipse(X + cx, Y + cy - 1, 2.6 * s, 1.8 * s, 0, Math.PI, 0); ctx.fill();
          ctx.fillStyle = cave ? "rgba(220,255,250,.8)" : "rgba(255,240,220,.85)";
          ctx.beginPath(); ctx.arc(X + cx - 0.8 * s, Y + cy - 2 * s, 0.5 * s, 0, 7); ctx.fill();
        }
        break;
      }
    }
  }

  // --------- bâtiments : image détaillée pré-rendue (js/batiments.js) + parties vivantes
  const LUEUR = { jour: 0, aube: 0.3, soir: 0.75, nuit: 1 };
  function drawBuilding(b) {
    const P = Batiments.plan(b);
    const im = Batiments.image(b, DPR);
    const X = b.x * TILE - cam.x, Y = b.y * TILE - cam.y;
    ctx.drawImage(im.cv, X + im.ox, Y + im.oy, im.w, im.h);

    // fenêtres : vitre sombre le jour, lueur chaude le soir et la nuit
    const k = LUEUR[world.heure] || 0;
    if (k > 0) {
      const fl = 0.88 + 0.12 * Math.sin(time * 0.07 + b.x * 3);
      ctx.save(); ctx.translate(X, Y);
      for (const w of P.wins.concat(P.lucarne ? [P.lucarne] : [])) {
        ctx.globalAlpha = k * fl;
        ctx.fillStyle = lgV(0, w.y, w.y + w.h, "#ffe4a8", "#f0a050");
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.globalAlpha = 1;
        Batiments.meneaux(ctx, w);
      }
      if (P.oculus) { ctx.globalAlpha = k * fl; ctx.fillStyle = "#ffd890"; ctx.beginPath(); ctx.arc(P.oculus.x, P.oculus.y, P.oculus.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.restore();
    }

    // cheminées : fumée (et rougeoiement du four à pain)
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (const c of P.chem) {
      const cx = X + c.x + c.w / 2, cy = Y + c.y;
      if (c.four) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 7);
        g.addColorStop(0, "rgba(255,150,70," + (0.28 + 0.08 * Math.sin(time * 0.11)) + ")"); g.addColorStop(1, "rgba(255,150,70,0)");
        ctx.fillStyle = g; ctx.fillRect(cx - 7, cy - 7, 14, 14);
      }
      const n = c.four ? 6 : 4;
      for (let i = 0; i < n; i++) {
        const t2 = (time * 0.4 + i * (88 / n) + c.x * 7) % 88;
        const sy = cy - t2 * 0.55, sxx = cx + Math.sin((t2 + i * 30) * 0.06) * 5 + t2 * 0.12;
        const a = Math.max(0, (c.four ? 0.2 : 0.15) * (1 - t2 / 88));
        ctx.fillStyle = "rgba(224,218,208," + a + ")";
        ctx.beginPath(); ctx.arc(sxx, sy, 2.2 + t2 * 0.07, 0, 7); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTable(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 13, 9, 4);
    ctx.fillStyle = "#3a2a18"; ctx.fillRect(X + 2, Y + 9, 2, 6); ctx.fillRect(X + TILE - 4, Y + 9, 2, 6);
    ctx.fillStyle = lgV(X, Y + 3, Y + 11, "#8a6a3e", "#5c3c22");
    roundRectP(X + 1, Y + 3, TILE - 2, 7, 2); ctx.fill();
    ctx.fillStyle = "rgba(255,224,170,.16)"; ctx.fillRect(X + 1, Y + 3, TILE - 2, 2);
  }
  function drawBed(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 14, 9, 4);
    ctx.fillStyle = "#4a3722"; ctx.fillRect(X + 2, Y + TILE - 3, 2, 3); ctx.fillRect(X + TILE - 4, Y + TILE - 3, 2, 3);
    ctx.fillStyle = "#5a4126"; roundRectP(X + 1, Y + 2, TILE - 2, TILE - 4, 2); ctx.fill();
    ctx.fillStyle = "#f2ead6"; roundRectP(X + 2.5, Y + 3, TILE - 6, 4, 1.5); ctx.fill();          // oreiller
    ctx.fillStyle = "#7c3d38"; roundRectP(X + 1.5, Y + 8, TILE - 3, TILE - 11, 2); ctx.fill();     // couverture
  }
  function drawShelf(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    ctx.fillStyle = "#4a3722"; ctx.fillRect(X + 1, Y - 1, TILE - 2, TILE + 1);
    ctx.fillStyle = "#5f4529"; ctx.fillRect(X + 1, Y - 1, TILE - 2, 1.5);
    const pal = ["#7c3d38", "#3c5a7a", "#5e7a3e", "#8a6a3e"];
    for (let r = 0; r < 3; r++) {
      const ry = Y + 3 + r * 4;
      ctx.fillStyle = "#2e2013"; ctx.fillRect(X + 1, ry, TILE - 2, 1);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = pal[(r + i) & 3]; ctx.fillRect(X + 2 + i * 3, ry - 2.6, 2.2, 2.6); }
    }
  }
  function drawBarrel(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 13, 7, 3);
    ctx.fillStyle = lgH(X + 3, X + TILE - 3, Y, "#8a6a3e", "#5c3c22");
    roundRectP(X + 3, Y + 2, TILE - 6, TILE - 3, 3); ctx.fill();
    ctx.strokeStyle = "rgba(40,28,16,.6)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X + 3, Y + 6); ctx.lineTo(X + TILE - 3, Y + 6); ctx.moveTo(X + 3, Y + 11); ctx.lineTo(X + TILE - 3, Y + 11); ctx.stroke();
    ctx.fillStyle = "rgba(255,224,170,.14)"; ctx.fillRect(X + 4.5, Y + 2, 2, TILE - 3);
  }
  function drawHearth(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    ctx.fillStyle = COL.stoneDark; roundRectP(X, Y, TILE, TILE, 2); ctx.fill();
    ctx.fillStyle = COL.stone; ctx.fillRect(X + 1, Y + 1, TILE - 2, 3);
    ctx.fillStyle = "#160f08"; roundRectP(X + 3, Y + 4, TILE - 6, TILE - 5, 2); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = "screen";
    const fl = 0.65 + 0.3 * Math.sin(time * 0.3 + sx);
    const g = ctx.createRadialGradient(X + 8, Y + 10, 0, X + 8, Y + 10, 11);
    g.addColorStop(0, "rgba(255,182,92," + fl + ")"); g.addColorStop(0.5, "rgba(255,120,50,.3)"); g.addColorStop(1, "rgba(255,120,50,0)");
    ctx.fillStyle = g; ctx.fillRect(X - 5, Y - 5, TILE + 10, TILE + 10);
    ctx.restore();
    ctx.fillStyle = "#ffb347";
    for (let i = 0; i < 3; i++) {
      const fx = X + 5 + i * 3, h = 4 + Math.sin(time * 0.4 + i * 2) * 2 + (i % 2) * 2;
      ctx.beginPath(); ctx.moveTo(fx, Y + 13); ctx.quadraticCurveTo(fx + 1, Y + 13 - h, fx + 2, Y + 13); ctx.fill();
    }
  }

  const footDust = [];
  let lastStepSign = 0;

  function drawKnight() {
    const an = player.an;
    // une scène a tourné le chevalier (S.tourner, __game.face…) : la pose suit
    if (player.dir !== an.dir && an.mortT < 0) { an.dir = player.dir; an.faceA = Chevalier.ANG[player.dir]; }
    // éclair rouge quand on encaisse : 2 pulses, le chevalier reste visible
    const ifr = player.iframe;
    const hurtTint = an.mortT < 0 && ifr < 100 && (ifr > 44 || (ifr <= 39 && ifr > 34));
    const W = curWeapon();
    // l'arme n'est en main que pendant le combat ; sinon elle est rangée dans le dos
    const enMain = player.attack > 0 || player.spin > 0 || player.charge > 0 || player.dash > 0 || an.mortT >= 0 || time - player.atkFin < 70;
    player.rengaine = !enMain;
    const P = Chevalier.pose(player, W.forme, time);
    const x = px(player.x), y = py(player.y);

    castShadow(player.x, player.y + 5, 9 + P.chute * 4, 4);

    // ---- poussière : un petit nuage à chaque pied qui se pose
    const pied = an.phase < 0.5 ? 0 : 1;
    if (pied !== lastStepSign) {
      lastStepSign = pied;
      if (an.gait > 0.4 && state === "play") {
        const tx = Math.floor(player.x / TILE), ty = Math.floor(player.y / TILE);
        const dirt = map.g[ty] && (map.g[ty][tx] === "=" || map.g[ty][tx] === "x");
        const n = an.course > 0.5 ? 2 : 1;
        for (let i = 0; i < n; i++) footDust.push({ wx: player.x - 2 + Math.random() * 4 - an.vx * 3, wy: player.y + 5, t: 0, life: 18 + an.course * 8, dirt: !!dirt, big: an.course });
      }
    }
    for (let i = footDust.length - 1; i >= 0; i--) {
      const p = footDust[i]; p.t++;
      if (p.t >= p.life) { footDust.splice(i, 1); continue; }
      const k = p.t / p.life, r = 1.4 + k * (3.8 + (p.big || 0) * 2);
      ctx.fillStyle = (p.dirt ? "rgba(196,174,136," : "rgba(150,166,110,") + (0.3 * (1 - k)) + ")";
      ctx.beginPath(); ctx.ellipse(px(p.wx), py(p.wy) - k * 3, r, r * 0.5, 0, 0, 7); ctx.fill();
    }

    // ---- traînée de la lame (ruban qui s'estompe)
    const tr = an.trail;
    const TC = player.spinFort ? "255,226,150" : TRAINEE[W.forme] || TRAINEE.epee;
    if (tr.length > 1) drawCroissant(tr, TC);

    // ---- corps (js/persos.js) et épée, devant ou derrière selon sa profondeur
    ctx.save();
    if (P.chute) {                                  // il s'effondre sur le côté
      ctx.translate(x, y + 9); ctx.rotate(P.chuteS * P.chute * 1.42); ctx.translate(-x, -(y + 9));
    }
    if (player.roul > 0) {
      // roulade : un tour complet sur le côté (de profil), ramassé et écrasé (de face / de dos)
      const k = 1 - player.roul / ROUL, e = 1 - (1 - k) * (1 - k), rd = player.roulDir;
      const cote = Math.abs(rd.x) > 0.4, haut = Math.sin(Math.PI * k);
      const cx = x, cy = y - 1;                     // pivot au milieu du corps : il tourne sur lui-même
      ctx.translate(cx, cy - haut * 2);
      if (cote) ctx.rotate(e * Math.PI * 2 * Math.sign(rd.x));
      // roulé en boule : le corps se tasse le long de sa hauteur (de profil), plonge et s'écrase (de face / de dos)
      if (cote) ctx.scale(1 - haut * 0.08, 1 - haut * 0.4);
      else ctx.scale(1 + haut * 0.16, 1 - haut * 0.45);
      ctx.translate(-cx, -cy);
    }
    const pose = P.persos;
    pose.flash = hurtTint;
    const info = Persos.preparer(lookChevalier, pose, DPR, x, y + 9);
    const m = info.mains[P.arme.main] || { x, y };
    const mg = P.bouclier > 0 ? info.mains[-P.arme.main] : null;
    if (mg && an.dir === "up") drawBouclier(mg);
    if (enMain && !P.arme.devant) drawArme(m);
    if (!enMain && an.dir !== "up") drawDos(info);
    Persos.poser(ctx, x, y + 9, pose);
    if (enMain && P.arme.devant) drawArme(m);
    if (!enMain && an.dir === "up") drawDos(info);
    if (mg && an.dir !== "up") drawBouclier(mg);
    ctx.restore();
    return info;

    function drawArme(m) {
      const [cLit, cMid, cDark] = W.couleurs || [COL.steelLit, COL.steel, COL.steelDark];
      const len = (W.lame || 12) * LAME_ECHELLE * P.arme.court;
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(P.arme.ang);
      dessinerArmeContour(W, len, cLit, cMid, cDark, !P.arme.actif);
      ctx.restore();
      const ux = Math.cos(P.arme.ang), uy = Math.sin(P.arme.ang);
      // épée qui se charge : la pointe s'allume, puis pulse une fois prête
      if (player.charge > 0 && state === "play") {
        const plein = player.charge >= CHARGE, k = Math.min(1, player.charge / CHARGE);
        const tx = m.x + ux * len, ty = m.y + uy * len;
        const r = 3 + k * 5 + (plein ? Math.sin(time * 0.4) * 1.5 : 0);
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(tx, ty, 0.5, tx, ty, r);
        g.addColorStop(0, "rgba(255,244,200," + (0.35 + 0.5 * k).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,200,90,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, r, 0, 7); ctx.fill();
        ctx.restore();
        if (plein && ((time | 0) % 5 === 0)) fx.push({ kind: "star", x: tx + cam.x + (Math.random() - 0.5) * 6, y: ty + cam.y + 4 + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 0.4, vy: -0.4 - Math.random() * 0.4, life: 22, max: 22, c: "#ffe08a" });
      }
      // mémorise la lame pendant tout le geste (pour la traînée en arc)
      const G = P.arme.G, cl = G && G.cles;
      const enGeste = cl && P.arme.p >= cl[0].t - 0.04 && P.arme.p <= cl[cl.length - 1].t + 0.04;
      if ((enGeste || player.spin > 0) && state === "play") {
        const last = tr[tr.length - 1];
        const base = W.forme === "hache" || W.forme === "marteau" ? 0.45 : 0.18;
        const tip = { tx: m.x + ux * (len + 1.5) + cam.x, ty: m.y + uy * (len + 1.5) + cam.y, bx: m.x + ux * len * base + cam.x, by: m.y + uy * len * base + cam.y, pvx: player.x, pvy: player.y - 1, age: 0 };
        if (!last || Math.hypot(last.tx - tip.tx, last.ty - tip.ty) > 0.5) { tr.push(tip); if (tr.length > 20) tr.shift(); }
      }
    }
    // arme rangée dans le dos : l'épée et la lance pointe en bas (poignée au-dessus de l'épaule),
    // la hache et le marteau tête en haut (la tête dépasse derrière l'épaule)
    function drawDos(info) {
      const [cLit, cMid, cDark] = W.couleurs || [COL.steelLit, COL.steel, COL.steelDark];
      // la rondache, sous l'arme (sauf quand il s'en sert)
      if (!(P.bouclier > 0)) {
        const d0 = an.dir, sp = d0 === "left" ? 1 : d0 === "right" ? -1 : 0;
        const bx = info.tete.x + sp * 3.6, by = info.epaule + 4.2;
        if (sp) drawRondache(bx, by, 1.7, 5.2, false);
        else drawRondache(bx, by, 5.4, 5.4, d0 === "up");
      }
      const len = (W.lame || 12) * LAME_ECHELLE;
      const cx = info.tete.x, ep = info.epaule;
      const d = an.dir, cote = d === "down" ? 1 : d === "up" ? -1 : d === "right" ? -1 : 1;   // côté de la poignée
      const lourd = W.forme === "hache" || W.forme === "marteau";
      const prof = d === "left" || d === "right";
      let gx, gy, ang;
      if (!lourd && W.forme !== "lance") {          // épée : poignée au-dessus de l'épaule, fourreau en travers du dos
        gx = cx + cote * (prof ? 2.4 : 3.8); gy = ep - 3.4; ang = Math.PI / 2 + cote * (prof ? 0.35 : 0.75);
      } else if (W.forme === "lance") {             // lance : pointe en haut, au-dessus de la tête
        gx = cx - cote * (prof ? 0.6 : 1); gy = ep + 10; ang = -Math.PI / 2 - cote * (prof ? 0.12 : 0.22);
      } else {                                      // hache, marteau : tête en haut, derrière l'épaule
        gx = cx - cote * (prof ? 0.8 : 1.5); gy = ep + 7; ang = -Math.PI / 2 - cote * (prof ? 0.16 : 0.28);
      }
      ctx.save(); ctx.translate(gx, gy); ctx.rotate(ang);
      if (W.forme === "epee") {                    // fourreau de cuir, seules la garde et la poignée dépassent
        const f = (c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(1.2, -1.9); ctx.lineTo(len - 1.5, -1.6); ctx.quadraticCurveTo(len + 0.6, 0, len - 1.5, 1.6); ctx.lineTo(1.2, 1.9); ctx.closePath(); ctx.fill(); };
        ctx.save(); ctx.scale(1, 1.25); f("rgba(31,14,28,.55)"); ctx.restore();
        f("#5a3a26");
        ctx.fillStyle = "rgba(255,230,190,.18)"; ctx.fillRect(2, -1.3, len - 5, 0.6);
        ctx.fillStyle = "#b98f45"; ctx.fillRect(len - 3.2, -1.7, 1.6, 3.4); ctx.fillRect(1.2, -2, 1.4, 4);
        ctx.save(); ctx.beginPath(); ctx.rect(-6, -4, 7.4, 8); ctx.clip();
        dessinerArmeContour(W, len, cLit, cMid, cDark, true);
        ctx.restore();
      } else dessinerArmeContour(W, len, cLit, cMid, cDark, true);

      ctx.restore();
    }
    function drawBouclier(h) {
      // la rondache sortie du dos, poussée devant au bras gauche
      const k = P.bouclier, a = player.bashA;
      const cx = h.x + Math.cos(a) * 2.2 * k, cy = h.y + Math.sin(a) * 1.4 * k;
      const r = 4.2 + 1.2 * k, face = Math.abs(Math.sin(a));
      drawRondache(cx, cy, r * (0.38 + 0.62 * face), r, an.dir !== "up");
    }
  }
  // rondache : bois cerclé de fer, deux quartiers aux couleurs du tabard, bosse de fer au centre
  // (devant = face peinte ; sinon le revers : planches et sangle)
  function drawRondache(cx, cy, rx, ry, devant) {
    const tab = (lookChevalier && lookChevalier.tabard) || "#34859d";
    const ell = (k) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, Math.PI * 2); };
    ctx.fillStyle = "rgba(31,14,28,.6)"; ctx.beginPath(); ctx.ellipse(cx, cy, rx + 0.5, ry + 0.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#6f7883"; ell(1); ctx.fill();                                   // cercle de fer
    ctx.fillStyle = "#8a5a34"; ell(0.82); ctx.fill();                               // bois
    if (devant) {
      ctx.save(); ell(0.82); ctx.clip();
      ctx.fillStyle = tab;                                                          // quartiers peints
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - rx, cy - ry); ctx.lineTo(cx, cy - ry); ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - rx, cy - ry, rx, ry); ctx.fillRect(cx, cy, rx, ry);
      ctx.fillStyle = "rgba(31,14,28,.18)"; ctx.fillRect(cx - rx, cy, rx * 2, ry);    // ombre du bas
      ctx.restore();
      ctx.fillStyle = "#c9c2b8"; ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(0.6, rx * 0.26), ry * 0.26, 0, 0, 7); ctx.fill();   // bosse
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(cx - rx * 0.12, cy - ry * 0.16, Math.max(0.4, rx * 0.12), ry * 0.1);
    } else {
      ctx.strokeStyle = "rgba(31,14,28,.3)"; ctx.lineWidth = 0.4;                   // planches
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(cx + i * rx * 0.32, cy - ry * 0.75); ctx.lineTo(cx + i * rx * 0.32, cy + ry * 0.75); ctx.stroke(); }
      ctx.fillStyle = "#4a3320"; ctx.fillRect(cx - rx * 0.8, cy - 0.5, rx * 1.6, 1);   // sangle
    }
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.ellipse(cx - rx * 0.3, cy - ry * 0.55, rx * 0.35, ry * 0.14, -0.3, 0, 7); ctx.fill();
  }
  // traînée : un croissant lisse autour du buste, qui s'estompe vers la queue
  function drawCroissant(tr, TC) {
    const SOLP = 0.6, n = tr.length;
    const pts = [];
    let prev = null;
    for (const t of tr) {
      const dx = t.tx - t.pvx, dy = (t.ty - t.pvy) / SOLP;
      let a = Math.atan2(dy, dx);
      if (prev) { while (a - prev.a > Math.PI) a -= Math.PI * 2; while (a - prev.a < -Math.PI) a += Math.PI * 2; }
      const ri = Math.hypot(t.bx - t.pvx, (t.by - t.pvy) / SOLP);
      prev = { a, r: Math.hypot(dx, dy), ri: Math.min(ri, Math.hypot(dx, dy) * 0.62), age: t.age };
      pts.push(prev);
    }
    const last = tr[n - 1], cx = px(last.pvx), cy = py(last.pvy);
    const P2 = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * SOLP];
    const SUB = 5, tot = (n - 1) * SUB;
    for (let i = 0; i < n - 1; i++) {
      const A = pts[i], B = pts[i + 1];
      for (let j = 0; j < SUB; j++) {
        const u0 = j / SUB, u1 = (j + 1) / SUB;
        const a0 = A.a + (B.a - A.a) * u0, a1 = A.a + (B.a - A.a) * u1;
        const r0 = A.r + (B.r - A.r) * u0, r1 = A.r + (B.r - A.r) * u1;
        const q0 = A.ri + (B.ri - A.ri) * u0, q1 = A.ri + (B.ri - A.ri) * u1;
        const idx = i * SUB + j + 1;
        const age = A.age + (B.age - A.age) * u1;
        const k = Math.max(0, 1 - age / 12) * Math.pow(idx / tot, 1.3);
        if (k <= 0.01) continue;
        const o0 = P2(a0, r0), o1 = P2(a1, r1), i0 = P2(a0, q0), i1 = P2(a1, q1);
        ctx.fillStyle = "rgba(" + TC + "," + (0.55 * k).toFixed(3) + ")";
        ctx.beginPath(); ctx.moveTo(i0[0], i0[1]); ctx.lineTo(o0[0], o0[1]); ctx.lineTo(o1[0], o1[1]); ctx.lineTo(i1[0], i1[1]); ctx.closePath(); ctx.fill();
        // bord extérieur : un fil vif
        ctx.strokeStyle = "rgba(255,252,240," + (0.9 * k).toFixed(3) + ")"; ctx.lineWidth = 0.5 + 0.9 * k; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(o0[0], o0[1]); ctx.lineTo(o1[0], o1[1]); ctx.stroke();
      }
    }
  }
  function roundRectP(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // arme + contour fin et discret (même finesse que le contour des personnages)
  function dessinerArmeContour(W, len, lit, mid, dark, resting) {
    for (const [ox, oy] of [[0.45, 0], [-0.45, 0], [0, 0.4], [0, -0.4]]) {
      ctx.save(); ctx.translate(ox, oy); drawWeaponShape(W, len, lit, mid, dark, resting, true); ctx.restore();
    }
    drawWeaponShape(W, len, lit, mid, dark, resting);
  }
  // arme dessinée le long de l'axe +x, la main du chevalier à l'origine
  function drawWeaponShape(W, len, lit, mid, dark, resting, silh) {
    // silh : même forme, tout en sombre (sert de contour)
    const SIL = "rgba(31,14,28,.5)";
    const C = silh ? () => SIL : (c) => c;
    const H = silh ? () => SIL : lgH, V = silh ? () => SIL : lgV;
    const gc = C(W.garde || "#b98f45");
    if (W.forme === "epee") {
      // vraie lame d'acier : fine, biseau clair / sombre, gouttière, garde en croix, fusée gainée, pommeau
      const L = len, w0 = 1.25, w1 = 0.85;
      ctx.fillStyle = C(mid);
      ctx.beginPath(); ctx.moveTo(0.3, -w0); ctx.lineTo(L - 2.4, -w1); ctx.lineTo(L + 0.6, 0); ctx.lineTo(L - 2.4, w1); ctx.lineTo(0.3, w0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C(lit);                                         // biseau du haut, éclairé
      ctx.beginPath(); ctx.moveTo(0.3, -w0); ctx.lineTo(L - 2.4, -w1); ctx.lineTo(L + 0.6, 0); ctx.lineTo(0.3, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C(dark);                                        // biseau du bas, dans l'ombre
      ctx.beginPath(); ctx.moveTo(0.3, w0); ctx.lineTo(L - 2.4, w1); ctx.lineTo(L + 0.6, 0); ctx.lineTo(0.3, 0.35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C("rgba(60,66,80,.55)"); ctx.fillRect(0.8, -0.18, L * 0.62, 0.36);   // gouttière
      ctx.fillStyle = C("rgba(255,255,255,.75)"); ctx.fillRect(L * 0.18, -w0 * 0.72, L * 0.38, 0.32);   // reflet
      ctx.fillStyle = gc;                                             // garde en croix
      roundRectP(-0.9, -3.4, 1.3, 6.8, 0.6); ctx.fill();
      ctx.fillStyle = C("rgba(255,255,255,.35)"); ctx.fillRect(-0.7, -3.1, 0.4, 6.2);
      ctx.fillStyle = C("#3a2616"); roundRectP(-4.2, -0.8, 3.4, 1.6, 0.6); ctx.fill();   // fusée
      ctx.fillStyle = C("rgba(255,230,190,.25)"); for (let i = 0; i < 3; i++) ctx.fillRect(-3.9 + i * 1.05, -0.8, 0.35, 1.6);
      ctx.fillStyle = gc; ctx.beginPath(); ctx.arc(-4.9, 0, 1.05, 0, 7); ctx.fill();      // pommeau
    } else if (W.forme === "hache") {
      ctx.fillStyle = H(-3, len, 0, "#8a6a3e", gc, "#3a2616");
      roundRectP(-3, -1, len + 3, 2, 1); ctx.fill();
      const hx = len - 5;
      ctx.fillStyle = V(0, -7, 2, lit, mid, dark);
      ctx.beginPath();
      ctx.moveTo(hx, -1); ctx.lineTo(hx - 1, -5.2); ctx.quadraticCurveTo(hx + 2.8, -6.8, hx + 5.6, -4.4); ctx.lineTo(hx + 3.6, -1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = C("rgba(255,255,255,.55)"); ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(hx - 0.8, -5); ctx.quadraticCurveTo(hx + 2.8, -6.6, hx + 5.2, -4.5); ctx.stroke();
    } else if (W.forme === "lance") {
      ctx.fillStyle = V(0, -1, 1, "#9a7448", gc, "#3a2616");
      roundRectP(-4, -0.9, len, 1.8, 0.8); ctx.fill();
      ctx.fillStyle = H(len - 4, len + 6, 0, lit, mid, dark);
      ctx.beginPath(); ctx.moveTo(len - 4, -2.4); ctx.lineTo(len + 6, 0); ctx.lineTo(len - 4, 2.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = C("#7c3d38"); ctx.fillRect(len - 6, -1.6, 2, 3.2);
    } else if (W.forme === "marteau") {
      ctx.fillStyle = V(0, -1, 1, "#9a7448", gc, "#3a2616");
      roundRectP(-3, -1, len, 2, 1); ctx.fill();
      ctx.fillStyle = H(len - 4.5, len + 1.5, 0, lit, mid, dark);
      roundRectP(len - 4.5, -3.6, 6, 7.2, 1.2); ctx.fill();
      ctx.fillStyle = C("rgba(255,255,255,.25)"); ctx.fillRect(len - 3.8, -3.1, 1.1, 6.2);
      ctx.strokeStyle = C("rgba(20,16,12,.5)"); ctx.lineWidth = 0.6; ctx.strokeRect(len - 4.5, -0.9, 6, 1.8);
    }
  }

  function couronne(x, y) {
    const b = Math.sin(time * 0.08) * 0.6;
    ctx.fillStyle = "#1f0e1c";
    ctx.beginPath(); ctx.moveTo(x - 3.6, y + 1.6 + b); ctx.lineTo(x - 3.6, y - 2 + b); ctx.lineTo(x - 1.6, y - 0.4 + b); ctx.lineTo(x, y - 3 + b);
    ctx.lineTo(x + 1.6, y - 0.4 + b); ctx.lineTo(x + 3.6, y - 2 + b); ctx.lineTo(x + 3.6, y + 1.6 + b); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e4b43a";
    ctx.beginPath(); ctx.moveTo(x - 2.8, y + 1 + b); ctx.lineTo(x - 2.8, y - 1 + b); ctx.lineTo(x - 1.4, y + 0.2 + b); ctx.lineTo(x, y - 2 + b);
    ctx.lineTo(x + 1.4, y + 0.2 + b); ctx.lineTo(x + 2.8, y - 1 + b); ctx.lineTo(x + 2.8, y + 1 + b); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff0c0"; ctx.fillRect(x - 2.6, y + 0.1 + b, 2, 0.5);
  }
  function drawEnemy(e) {
    const shakeX = e.ch.st === "windup" ? Math.sin(time * 2.1) * 1.2 : 0;
    const x = px(e.x) + shakeX, y = py(e.y);
    castShadow(e.x, e.y + 3, e.r + 1, e.r * 0.5);
    const hit = e.flash > 0 && ((e.flash | 0) & 1);
    // préparation d'une charge : halo rouge qui grossit
    if (e.ch.st === "windup") {
      const k = 1 - e.ch.t / 44;
      ctx.save(); ctx.globalCompositeOperation = "screen";
      const g = ctx.createRadialGradient(x, y, 2, x, y, e.r * 2.6);
      g.addColorStop(0, "rgba(255,80,50," + (0.25 + k * 0.4) + ")"); g.addColorStop(1, "rgba(255,80,50,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, e.r * 2.6, 0, 7); ctx.fill(); ctx.restore();
    }
    if (e.ch.st === "dash") {
      ctx.strokeStyle = "rgba(255,240,210,.45)"; ctx.lineWidth = 1.2;
      for (let i = -1; i <= 1; i++) {
        const ox = -e.ch.vy * i * 6, oy = e.ch.vx * i * 6;
        ctx.beginPath(); ctx.moveTo(x - e.ch.vx * 12 + ox, y - e.ch.vy * 12 + oy); ctx.lineTo(x - e.ch.vx * 26 + ox, y - e.ch.vy * 26 + oy); ctx.stroke();
      }
    }
    if (e.elite) {                              // élite : halo doré qui pulse
      const k = 0.5 + 0.5 * Math.sin(time * 0.12), cy = y - e.r * 0.6;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(x, cy, 1, x, cy, e.r * 2.4);
      g.addColorStop(0, "rgba(255,210,110," + (0.2 + 0.12 * k).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,190,80,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, e.r * 2.4, 0, 7); ctx.fill(); ctx.restore();
    }
    // dessin : js/ennemis.js (renvoie le haut de la tête, pour la barre de vie et les étoiles)
    const vx = player.x - e.x, vy = player.y - e.y, dist = Math.hypot(vx, vy) || 1;
    const R = reaction(e), pied = y + e.r * 0.9;
    if (R) { ctx.save(); ctx.translate(x, pied); ctx.rotate(R.rot); ctx.scale(R.sx, R.sy); ctx.translate(-x, -pied); }
    // en meute, le geste d'attaque dessiné suit l'IA (il part à la préparation), pas la distance
    const dAtk = e.ia ? (e.ia.mode === "prep" ? 0 : 999) : dist;
    let top = Ennemis.dessiner(ctx, x, y, e, {
      t: time, dpr: DPR, hit,
      menace: dist < e.aggro, dist: dAtk, dx: vx / dist, dy: vy / dist,   // pour viser l'attaque
    });
    if (R) { ctx.restore(); if (typeof top === "number") top = pied + (top - pied) * R.sy; }
    if (e.elite) couronne(x, (typeof top === "number" ? top : y - e.r * 2) - 3);
    // petite barre de vie (ennemis normaux blessés ; les boss ont la grande barre)
    if (!e.def.boss && e.hp < e.maxHp) {
      ctx.fillStyle = "rgba(0,0,0,.45)"; roundRectP(x - 7, top - 4.5, 14, 2.4, 1.2); ctx.fill();
      ctx.fillStyle = "#e0b14a"; roundRectP(x - 7, top - 4.5, 14 * Math.max(0, e.hp) / e.maxHp, 2.4, 1.2); ctx.fill();
    }
    // sonné : étoiles qui tournent
    if (e.stun > 0) {
      for (let i = 0; i < 3; i++) {
        const a = time * 0.12 + i * 2.1;
        drawStar(x + Math.cos(a) * 7, top - 2.5 + Math.sin(a) * 2.2, 1.8, "#ffe08a");
      }
    }
  }
  // réaction au coup : le corps s'écrase et bascule loin du coup, puis revient en oscillant (ressort amorti)
  function reaction(e) {
    if (e.hitT === undefined || e.hitT > 34) return null;
    const t = e.hitT, ca = Math.cos(e.hitA), sa = Math.sin(e.hitA);
    const lourd = e.def.boss ? 0.45 : 1;
    const ecrase = Math.exp(-t * 0.3) * 0.24 * lourd;
    return {
      rot: Math.exp(-t * 0.15) * Math.cos(t * 0.4) * 0.34 * ca * lourd,
      sx: 1 + ecrase * (0.55 + 0.45 * Math.abs(sa)), sy: 1 - ecrase,
    };
  }
  // mort animée : le slime s'écrase en flaque, le loup bascule sur le flanc, la brute tombe à genoux puis s'effondre
  function drawEnemyMort(e) {
    const t = e.mortT || 0, D = e.deadT || 48;
    const x = px(e.x), y = py(e.y), pied = y + e.r * 0.9;
    const fondu = e.def.boss ? 30 : 16;
    const a = 1 - Math.max(0, Math.min(1, (t - (D - fondu)) / fondu));
    const s = e.chute || 1;
    const doux = (u) => u * u * (3 - 2 * u);
    ctx.save();
    ctx.globalAlpha = a;
    let rot = 0, sx = 1, sy = 1, dy = 0;
    if (e.dessin === "slime") {
      const k = doux(Math.min(1, t / 14));
      // flaque qui s'étale puis sèche
      ctx.fillStyle = "rgba(100,125,52," + (0.55 * a).toFixed(3) + ")";
      ctx.beginPath(); ctx.ellipse(x, pied - 0.5, e.r * (0.6 + 1.3 * k), e.r * (0.25 + 0.45 * k), 0, 0, 7); ctx.fill();
      sx = 1 + 0.9 * k; sy = Math.max(0.12, 1 - 0.85 * k) + Math.sin(Math.min(1, t / 14) * Math.PI) * 0.18;
    } else if (e.def.boss) {
      castShadow(e.x, e.y + 3, e.r + 1, e.r * 0.5);
      const g = doux(Math.min(1, t / 20));                    // à genoux, tremblant
      const c = Math.max(0, Math.min(1, (t - 26) / 16));      // puis s'effondre
      const cc = c * c;
      sy = 1 - 0.14 * g;
      rot = s * (cc * 1.42 - (c >= 1 ? Math.sin(Math.min(1, (t - 42) / 10) * Math.PI) * 0.1 : 0));
      if (t < 26) rot += Math.sin(t * 1.7) * 0.03 * g;
      if (c >= 1 && !e.choc) { e.choc = true; shake = Math.max(shake, 5); burst(e.x + s * e.r * 1.6, e.y + 2, "poussiere1"); }
    } else {
      castShadow(e.x, e.y + 3, e.r + 1, e.r * 0.5);
      const c = Math.min(1, t / 13), cc = c * c;              // bascule de plus en plus vite…
      const rebond = c >= 1 ? Math.sin(Math.min(1, (t - 13) / 8) * Math.PI) * 0.16 : 0;   // …et rebondit au sol
      rot = s * (cc * 1.45 - rebond);
      dy = cc * 1.5;
    }
    ctx.translate(x, pied + dy); ctx.rotate(rot); ctx.scale(sx, sy); ctx.translate(-x, -pied);
    Ennemis.dessiner(ctx, x, y, e, { t: time, dpr: DPR, hit: t < 3, menace: false, dist: 999, dx: 0, dy: 0, alpha: a });
    ctx.restore();
  }
  function drawStar(x, y, r, c) {
    ctx.fillStyle = c; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i & 1 ? r * 0.4 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }

  // le chevalier de ronces (apparition) — dessin : js/ennemis.js
  function drawRonces(n) {
    const x = px(n.x * TILE + TILE / 2), y = py(n.y * TILE + TILE / 2);
    n.def._t = (n.def._t || 0) + 1;
    const a = Math.min(1, n.def._t / 60);
    ctx.save(); ctx.globalAlpha = a;
    castShadow(n.x * TILE + 8, n.y * TILE + 14, 11, 5);
    ctx.restore();
    Ennemis.ronces(ctx, x, y + 8.5, { t: time, dpr: DPR, alpha: a });
  }

  // ---- PNJ : silhouette construite d'après `look` (contenu/personnages.js)
  function drawNpc(n) {
    if (n.def.dessin === "ronces") { drawRonces(n); return; }
    const L = n.def.look || {};
    const wx = n.x * TILE + TILE / 2, wy = n.y * TILE + TILE / 2;
    const x = px(wx), y0 = py(wy);
    const sc = L.enfant ? 0.78 : 1;
    // il regarde vers toi quand tu es proche (ou juste après une discussion)
    const pdx = player.x - wx, pdy = player.y - wy, pd = Math.hypot(pdx, pdy);
    let look = 0;
    if (pd < 48 || n.def._look > 0) look = Math.max(-1, Math.min(1, pdx / 14));
    const ph = (n.x * 7 + n.y * 3) % 10;
    const breathe = Math.sin(time * 0.05 + ph) * 0.5;
    const blink = ((time + ph * 40) % 260) < 7;
    // geste propre au métier (hache levée, etc.) quand on ne lui parle pas
    const busy = L.accessoire === "hache" && pd > 40 ? Math.max(0, Math.sin(time * 0.06 + ph)) : 0;

    castShadow(wx, wy + 5, 8 * sc, 4 * sc);
    // se tourne vers toi quand tu approches
    let dir = "down";
    if (pd < 48 || n.def._look > 0) dir = Math.abs(pdx) > Math.abs(pdy) * 1.2 ? (pdx < 0 ? "left" : "right") : (pdy < -6 ? "up" : "down");
    Persos.dessiner(ctx, x, y0 + 8.5, L, { dir, breathe: Math.sin(time * 0.05 + ph), blink, look, busy: dir === "down" ? busy : 0, t: time }, DPR);

    // marqueur de quête
    const mark = npcMark(n);
    if (mark) {
      const b = Math.sin(time * 0.12) * 1.5;
      const my = y0 - 25 * sc + b;
      const col = mark === "$" ? "#a7d189" : mark === "i" ? "#9fc4e8" : "#f2c14e";
      ctx.save(); ctx.globalCompositeOperation = "screen";
      const g = ctx.createRadialGradient(x, my, 0, x, my, 8);
      g.addColorStop(0, mark === "i" ? "rgba(160,200,240,.45)" : "rgba(255,220,150,.5)"); g.addColorStop(1, "rgba(255,220,150,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, my, 8, 0, 7); ctx.fill(); ctx.restore();
      ctx.fillStyle = "rgba(30,20,10,.55)";
      ctx.font = "800 9px ui-rounded, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const ch = mark === "i" ? "!" : mark;
      ctx.fillText(ch, x + 0.5, my + 0.8);
      ctx.fillStyle = col; ctx.fillText(ch, x, my);
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    }
  }
  // éclaircit (+) ou assombrit (−) une couleur #rrggbb
  const shadeCache = {};
  function shade(hex, k) {
    const key = hex + k;
    if (shadeCache[key]) return shadeCache[key];
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    if (k > 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
    else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
    return (shadeCache[key] = "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")");
  }

  // arbres : feuillus, fruitiers au village, sapins dans la forêt (js/decor.js)
  function drawTree(sx, sy) {
    const h = ((sx * 73856093) ^ (sy * 19349663)) >>> 0;
    const foret = map.forestY && sy > map.forestY + 1;
    const kind = foret && h % 3 === 0 ? "sapin" : !foret && h % 5 === 0 ? "fruitier" : "feuillu";
    const vent = Math.sin(time * 0.028 + sx * 0.7 + sy * 0.3) * 1.4;
    Decor.arbre(ctx, sx * TILE + 8 - cam.x + ((h >> 4) % 3 - 1), sy * TILE + 14 - cam.y, h >> 8, vent, DPR, kind);
  }

  function drawChest(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 13, 9, 4);
    ctx.fillStyle = lgV(X, Y + 5, Y + 13, "#7a5a34", "#4a3320");
    ctx.fillRect(X + 2, Y + 5, 12, 8);
    ctx.fillStyle = lgV(X, Y + (chestOpen(sx, sy) ? 1 : 3), Y + 8, "#8a6a3e", "#5c3c22");
    ctx.fillRect(X + 2, Y + (chestOpen(sx, sy) ? 1 : 3), 12, chestOpen(sx, sy) ? 3 : 4);
    ctx.save(); ctx.globalCompositeOperation = "screen";
    const g = ctx.createRadialGradient(X + 8, Y + 8, 0, X + 8, Y + 8, 6);
    g.addColorStop(0, "rgba(240,200,120,.4)"); g.addColorStop(1, "rgba(240,200,120,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X + 8, Y + 8, 6, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = chestOpen(sx, sy) ? "#1c1710" : "#e0b34a";
    if (chestOpen(sx, sy)) ctx.fillRect(X + 4, Y + 5, 8, 4);
    else { ctx.fillRect(X + 7, Y + 7, 2, 3); ctx.fillStyle = "#fff6d8"; ctx.fillRect(X + 7, Y + 7, 1, 1); }
  }

  function drawSign(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 14, 7, 3);
    ctx.fillStyle = lgH(X + 6, X + 10, Y, "#8a6a3e", COL.woodDark, "#2e2013");
    ctx.fillRect(X + 7, Y + 6, 2, 9);
    ctx.fillStyle = lgV(X, Y + 2, Y + 9, "#8a6a3e", COL.wood, COL.woodDark);
    ctx.fillRect(X + 2, Y + 2, 12, 7);
    ctx.strokeStyle = "rgba(30,20,12,.4)"; ctx.strokeRect(X + 2.5, Y + 2.5, 11, 6);
    ctx.strokeStyle = "rgba(255,230,190,.25)"; ctx.beginPath(); ctx.moveTo(X + 3, Y + 3.5); ctx.lineTo(X + 13, Y + 3.5); ctx.stroke();
  }

  // puits complet (2x2) depuis sa case supérieure-gauche
  function drawWell(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y, cx = X + TILE, cy = Y + TILE;
    castShadow(sx * TILE + TILE, sy * TILE + TILE + 8, 18, 7);
    // margelle en pierres maçonnées
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.68);
    ctx.fillStyle = "#47423f"; ctx.beginPath(); ctx.arc(0, 1.5, 15.5, 0, 7); ctx.fill();
    for (let i = 0; i < 14; i++) {
      const a0 = (i / 14) * Math.PI * 2, a1 = a0 + (Math.PI * 2) / 14 - 0.06;
      ctx.fillStyle = ["#8a8379", "#ada496", "#67615a"][(i * 7) % 3];
      ctx.beginPath(); ctx.arc(0, 0, 15, a0, a1); ctx.arc(0, 0, 10.4, a1, a0, true); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,245,225,.25)"; ctx.beginPath(); ctx.arc(0, 0, 14.6, a0, a1); ctx.arc(0, 0, 14, a1, a0, true); ctx.closePath(); ctx.fill();
    }
    // mousse sur la margelle
    ctx.fillStyle = "#4c6a30"; ctx.beginPath(); ctx.ellipse(-11, 6, 3.5, 2, 0.4, 0, 7); ctx.fill();
    // puits : intérieur sombre + reflet d'eau
    ctx.fillStyle = lgV(0, -10, 10, "#0e0a0e", "#2a2430"); ctx.beginPath(); ctx.arc(0, 0, 10.2, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(40,90,110,.7)"; ctx.beginPath(); ctx.ellipse(0, 3, 6, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(190,230,230," + (0.35 + 0.15 * Math.sin(time * 0.05)) + ")"; ctx.fillRect(-3, 2, 3, 0.8);
    ctx.restore();
    // poteaux, treuil, corde et seau
    for (const px2 of [X + 3, X + TILE * 2 - 7]) {
      ctx.fillStyle = lgH(px2, px2 + 4, Y, "#8a6448", "#6a4834", "#2a1c18"); ctx.fillRect(px2, Y - 6, 4, TILE * 2 - 10);
      ctx.fillStyle = "rgba(20,12,10,.4)"; ctx.fillRect(px2, Y + 6, 4, 1);
    }
    ctx.fillStyle = lgV(0, Y - 1, Y + 2, "#8a6448", "#4a3024"); ctx.fillRect(X + 5, Y - 0.5, TILE * 2 - 10, 2.4);
    ctx.strokeStyle = "#c8b48a"; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(cx + 2, Y + 1.5); ctx.lineTo(cx + 2, Y + 9); ctx.stroke();
    ctx.fillStyle = "#6a4834"; roundRectP(cx - 0.2, Y + 8.5, 4.4, 3.4, 0.8); ctx.fill();
    ctx.fillStyle = "#26262b"; ctx.fillRect(cx - 0.2, Y + 9.4, 4.4, 0.6);
    // petit toit en bardeaux
    ctx.fillStyle = "#33261b";
    ctx.beginPath(); ctx.moveTo(X - 4, Y - 2); ctx.lineTo(cx, Y - 15); ctx.lineTo(X + TILE * 2 + 4, Y - 2); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.moveTo(X - 3, Y - 3); ctx.lineTo(cx, Y - 14); ctx.lineTo(X + TILE * 2 + 3, Y - 3); ctx.closePath(); ctx.clip();
    for (let r = 0; r < 5; r++) {
      const yy = Y - 14 + r * 2.4;
      for (let i = -9; i < 9; i++) {
        ctx.fillStyle = ["#6f553a", "#8e704c", "#4f3b29"][(i + r * 2 + 9) % 3];
        ctx.fillRect(cx + i * 2.6 + (r % 2) * 1.3, yy, 2.3, 2.5);
      }
      ctx.fillStyle = "rgba(20,12,8,.45)"; ctx.fillRect(X - 4, yy + 2.1, TILE * 2 + 8, 0.5);
    }
    ctx.fillStyle = lgH(X - 4, X + TILE * 2 + 4, 0, "rgba(255,240,210,.15)", "rgba(20,14,22,.25)"); ctx.fillRect(X - 4, Y - 16, TILE * 2 + 8, 16);
    ctx.restore();
    ctx.strokeStyle = "#2a1c18"; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(X - 3.5, Y - 2.5); ctx.lineTo(cx, Y - 14.6); ctx.lineTo(X + TILE * 2 + 3.5, Y - 2.5); ctx.stroke();
  }


  function drawPickup(p) {
    const x = px(p.x), y = py(p.y) - (p.z !== undefined ? p.z + 1 : Math.min(4, p.t * 0.4)) + (p.kind === "item" ? Math.sin(time * 0.1) * 1.5 : 0);
    if (p.z !== undefined) { ctx.fillStyle = "rgba(24,28,36,.22)"; ctx.beginPath(); ctx.ellipse(px(p.x), py(p.y) + 2, 2.6, 1, 0, 0, 7); ctx.fill(); }
    ctx.save(); ctx.globalCompositeOperation = "screen";
    const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
    g.addColorStop(0, p.kind === "heart" ? "rgba(255,120,140,.4)" : "rgba(255,225,150,.45)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill();
    ctx.restore();
    if (p.kind === "coin") {
      orb(x, y, 3, "#ffe9b0", "#f2c14e", "#b98a2f");
      ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.beginPath(); ctx.arc(x - 1, y - 1, 0.8, 0, 7); ctx.fill();
    } else if (p.kind === "heart") {
      orb(x - 2, y - 1, 2.4, "#ff9aa8", "#e8455f", "#a5293c");
      orb(x + 2, y - 1, 2.4, "#ff9aa8", "#e8455f", "#a5293c");
      ctx.fillStyle = "#c33448"; ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.beginPath(); ctx.arc(x - 2.5, y - 1.6, 0.7, 0, 7); ctx.fill();
    } else if (p.kind === "key" || (p.kind === "item" && p.item === "cle")) {
      ctx.fillStyle = lgV(x, y - 4, y + 3, "#f2e0a0", "#b58f45");
      ctx.fillRect(x - 1, y - 4, 2, 7); ctx.fillRect(x - 3, y - 4, 6, 2); ctx.fillRect(x + 1, y + 1, 3, 2);
      ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.fillRect(x - 2, y - 3.5, 1, 1);
    } else if (p.kind === "item") {
      drawStar(x, y, 4, "#ffe9a8");
    }
  }

  // ---------------------------------------------------------------- décor : accessoires solides
  function drawFence(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    const at = (x, y) => map.g[y] && map.g[y][x];
    const isF = (x, y) => at(x, y) === "f";
    ctx.fillStyle = "#6f5232";
    if (isF(sx + 1, sy)) { ctx.fillRect(X + 8, Y + 5, 9, 1.8); ctx.fillRect(X + 8, Y + 9.5, 9, 1.8); }
    if (isF(sx - 1, sy)) { ctx.fillRect(X - 1, Y + 5, 9, 1.8); ctx.fillRect(X - 1, Y + 9.5, 9, 1.8); }
    if (isF(sx, sy + 1)) { ctx.fillRect(X + 6, Y + 8, 1.6, 9); ctx.fillRect(X + 9, Y + 8, 1.6, 9); }
    ctx.fillStyle = "rgba(255,226,172,.18)";
    if (isF(sx + 1, sy) || isF(sx - 1, sy)) ctx.fillRect(X, Y + 5, TILE, 0.6);
    castShadow(sx * TILE + 8, sy * TILE + 13, 5, 2);
    ctx.fillStyle = lgH(X + 6, X + 10, Y, "#9a7a4e", "#6f5232", "#43311e");
    roundRectP(X + 6.3, Y + 2.5, 3.4, 11, 1); ctx.fill();
    ctx.fillStyle = "#b59466"; ctx.fillRect(X + 6.3, Y + 2.5, 3.4, 1.2);
  }
  function drawCrate(sx, sy, glow) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 14, 9, 4);
    ctx.fillStyle = "#4a3420"; roundRectP(X + 1.5, Y + 2.5, 13, 12, 1.5); ctx.fill();
    ctx.fillStyle = lgV(X, Y + 3, Y + 14, "#a07a4a", "#7a5a34");
    roundRectP(X + 2.5, Y + 3.5, 11, 10, 1); ctx.fill();
    ctx.strokeStyle = "rgba(50,34,20,.6)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X + 2.5, Y + 7); ctx.lineTo(X + 13.5, Y + 7); ctx.moveTo(X + 2.5, Y + 10.5); ctx.lineTo(X + 13.5, Y + 10.5); ctx.stroke();
    ctx.strokeStyle = "#5a4026"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(X + 3, Y + 4); ctx.lineTo(X + 13, Y + 13); ctx.stroke();
    ctx.fillStyle = "rgba(255,230,180,.22)"; ctx.fillRect(X + 2.5, Y + 3.5, 11, 1);
    if (glow) {
      ctx.save(); ctx.globalCompositeOperation = "screen";
      const a = 0.3 + 0.2 * Math.sin(time * 0.1);
      const g = ctx.createRadialGradient(X + 8, Y + 8, 0, X + 8, Y + 8, 14);
      g.addColorStop(0, "rgba(255,226,150," + a + ")"); g.addColorStop(1, "rgba(255,226,150,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X + 8, Y + 8, 14, 0, 7); ctx.fill(); ctx.restore();
      if (((time / 20) | 0) % 3 === 0) drawStar(X + 12, Y + 3, 1.6, "rgba(255,246,210,.9)");
    }
  }
  function drawHay(sx, sy) {
    // botte de foin ronde, vue de trois-quarts : face coupée en spirale + paille sur le dessus
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 9, sy * TILE + 14, 10, 4);
    ctx.fillStyle = lgV(X, Y + 1, Y + 15, "#e3c77a", "#c9a24e", "#8f6e2e");
    roundRectP(X + 0.5, Y + 1.5, 15, 13.5, 5); ctx.fill();
    ctx.strokeStyle = "rgba(110,80,30,.5)"; ctx.lineWidth = 0.45;
    for (let i = 0; i < 14; i++) {
      const x0 = X + 1.5 + ((i * 37) % 13), y0 = Y + 3 + ((i * 23) % 9);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 1.6, y0 + 0.5); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,240,190,.55)"; ctx.lineWidth = 0.5;
    for (let i = 0; i < 9; i++) {
      const x0 = X + 2 + ((i * 29) % 11), y0 = Y + 2.5 + ((i * 13) % 4);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + 1.8, y0 - 0.4); ctx.stroke();
    }
    // ficelles
    ctx.fillStyle = "#6e4a36"; ctx.fillRect(X + 4.5, Y + 1.8, 1, 13); ctx.fillRect(X + 10.5, Y + 1.8, 1, 13);
    // brins qui dépassent en bas
    ctx.strokeStyle = "#c9a24e"; ctx.lineWidth = 0.5;
    for (const o of [2, 5, 9, 13]) { ctx.beginPath(); ctx.moveTo(X + o, Y + 14.5); ctx.lineTo(X + o + 0.8, Y + 16); ctx.stroke(); }
  }
  function drawLantern(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 14, 5, 2);
    ctx.fillStyle = lgH(X + 6, X + 10, Y, "#6a5440", "#3e3024", "#241a12");
    ctx.fillRect(X + 7, Y - 10, 2, 24);
    ctx.fillRect(X + 7, Y - 10, 7, 1.6);
    ctx.fillStyle = "#2a2018"; ctx.fillRect(X + 5.5, Y + 12, 5, 2);
    const night = world.heure === "nuit" || world.heure === "soir";
    const fl = 0.85 + 0.15 * Math.sin(time * 0.25 + sx);
    ctx.fillStyle = "#241a12"; roundRectP(X + 10.5, Y - 8.5, 5, 7, 1.2); ctx.fill();
    ctx.fillStyle = night ? "rgba(255,206,120," + fl + ")" : "rgba(240,214,160,.55)";
    roundRectP(X + 11.3, Y - 7.4, 3.4, 4.8, 0.8); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = "screen";
    const r = night ? 16 : 7;
    const g = ctx.createRadialGradient(X + 13, Y - 5, 0, X + 13, Y - 5, r);
    g.addColorStop(0, "rgba(255,190,100," + (night ? 0.55 * fl : 0.18) + ")"); g.addColorStop(1, "rgba(255,190,100,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X + 13, Y - 5, r, 0, 7); ctx.fill(); ctx.restore();
  }
  function drawRock(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    const cave = map.zone === "grotte";
    castShadow(sx * TILE + 8, sy * TILE + 13, 9, 4);
    ctx.save(); ctx.translate(X + 8, Y + 10); ctx.scale(1, 0.78);
    orb(0, 0, 7, cave ? "#7c7686" : "#c2bba6", cave ? "#55505e" : "#948c78", cave ? "#2c2934" : "#5c564b");
    ctx.restore();
    orb(X + 12, Y + 11, 3, cave ? "#6c6676" : "#b0a894", cave ? "#4a4652" : "#857d6b", cave ? "#2c2934" : "#4f4a40");
    if (!cave) { ctx.fillStyle = "rgba(108,132,64,.55)"; ctx.beginPath(); ctx.ellipse(X + 6, Y + 5.5, 4, 1.8, -0.2, 0, 7); ctx.fill(); }
    ctx.strokeStyle = "rgba(255,240,210,.25)"; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(X + 8, Y + 10, 6, -2.6, -1.2); ctx.stroke();
  }
  function drawStump(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 14, 8, 3);
    ctx.fillStyle = "#4a3422";
    for (const a of [0.3, 1.5, 2.6]) { ctx.beginPath(); ctx.ellipse(X + 8 + Math.cos(a) * 6, Y + 11 + Math.sin(a) * 2.5, 2.6, 1.3, a, 0, 7); ctx.fill(); }
    ctx.fillStyle = lgH(X + 3, X + 13, Y, "#7a5a38", "#5f4529", "#3a2a19");
    roundRectP(X + 3, Y + 5, 10, 8, 2); ctx.fill();
    ctx.fillStyle = "#c9a874"; ctx.beginPath(); ctx.ellipse(X + 8, Y + 5.5, 5, 2.4, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(110,80,44,.7)"; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.ellipse(X + 8, Y + 5.5, 3.2, 1.5, 0, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(X + 8, Y + 5.5, 1.4, 0.6, 0, 0, 7); ctx.stroke();
  }
  function drawLogs(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 14, 10, 4);
    const log = (cx, cy) => {
      ctx.fillStyle = lgV(cx, cy - 3, cy + 3, "#8a6a42", "#5f4529", "#3a2a19");
      roundRectP(cx - 7, cy - 3, 12, 6, 2.5); ctx.fill();
      ctx.fillStyle = "#d1b07c"; ctx.beginPath(); ctx.ellipse(cx + 5, cy, 2.2, 3, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(110,80,44,.7)"; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.ellipse(cx + 5, cy, 1.1, 1.6, 0, 0, 7); ctx.stroke();
    };
    log(X + 6, Y + 12); log(X + 11, Y + 12); log(X + 8.5, Y + 7);
  }
  function drawGroundItem(s) {
    if (s.objet === "caisse") { drawCrate(s.x, s.y, true); return; }
    const X = (s.x + 0.5) * TILE - cam.x, Y = (s.y + 0.5) * TILE - cam.y - 2 + Math.sin(time * 0.1) * 1.5;
    drawStar(X, Y, 4, "#ffe9a8");
  }

  // ---------------------------------------------------------------- guirlandes des noces
  const FLAGS = ["#b8604c", "#d9b25a", "#6f8f9a", "#e6dcc4", "#8a6a9a"];
  function drawGuirlandes() {
    for (const [x1, y1, x2, y2] of map.guirlandes || []) {
      const ax = x1 * TILE - cam.x, ay = y1 * TILE - cam.y, bx = x2 * TILE - cam.x, by = y2 * TILE - cam.y;
      if (Math.max(ax, bx) < -10 || Math.min(ax, bx) > VIEW_W + 10 || Math.max(ay, by) < -30 || Math.min(ay, by) > VIEW_H + 10) continue;
      const len = Math.hypot(bx - ax, by - ay);
      const sw = Math.sin(time * 0.03 + x1) * 1.4;
      const cx = (ax + bx) / 2 + sw, cy = (ay + by) / 2 + 12 + len * 0.05 + sw;
      const P = (t) => ({ x: (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cx + t * t * bx, y: (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cy + t * t * by });
      ctx.strokeStyle = "rgba(58,42,28,.8)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, bx, by); ctx.stroke();
      const n = Math.max(3, Math.floor(len / 7));
      for (let i = 1; i < n; i++) {
        const t = i / n, p = P(t), q = P(Math.min(1, t + 0.02));
        const ang = Math.atan2(q.y - p.y, q.x - p.x) + Math.sin(time * 0.06 + i) * 0.12;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
        ctx.fillStyle = FLAGS[(i + (x1 | 0)) % FLAGS.length];
        ctx.globalAlpha = 0.82;
        ctx.beginPath(); ctx.moveTo(-2.2, 0); ctx.lineTo(2.2, 0); ctx.lineTo(0, 5); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1; ctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------- vie ambiante : oiseaux, papillons, lucioles, feuilles
  function freeTile(test) {
    for (let k = 0; k < 60; k++) {
      const x = 1 + ((Math.random() * (map.w - 2)) | 0), y = 1 + ((Math.random() * (map.h - 2)) | 0);
      const c = map.g[y][x];
      if ((c === "." || c === "," || c === "=") && (!test || test(x, y))) return { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
    }
    return null;
  }
  function spawnAmbient() {
    ambient = [];
    if (map.zone !== "exterieur") return;
    const night = world.heure === "nuit";
    const fy = map.forestY || 0;
    if (map.birds && !night) {
      for (let i = 0; i < 8; i++) {
        const p = freeTile((x, y) => y < fy - 1);
        if (p) ambient.push({ k: "bird", x: p.x, y: p.y, z: 0, vx: 0, vy: 0, st: "sol", t: Math.random() * 90, face: Math.random() < 0.5 ? -1 : 1, col: i % 3 });
      }
    }
    if (!night) {
      const flowers = [];
      for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.g[y][x] === "F" || map.g[y][x] === ",") flowers.push({ x, y });
      for (let i = 0; i < 6 && flowers.length; i++) {
        const f = flowers[(Math.random() * flowers.length) | 0];
        ambient.push({ k: "pap", hx: (f.x + 0.5) * TILE, hy: (f.y + 0.5) * TILE, x: 0, y: 0, t: Math.random() * 500, c: ["#e8d9a8", "#e0a46a", "#b9c8e8"][i % 3] });
      }
    }
    const nLuc = night ? 26 : 14;
    for (let i = 0; i < nLuc; i++) {
      const p = freeTile((x, y) => night || y > fy + 1);
      if (p) ambient.push({ k: "luc", x: p.x, y: p.y, t: Math.random() * 600, vx: 0, vy: 0 });
    }
  }
  function updateAmbient(dt) {
    for (const a of ambient) {
      a.t += dt;
      if (a.k === "bird") {
        const d = Math.hypot(a.x - player.x, a.y - player.y);
        if (a.st === "sol") {
          if (a.t > 50 + (a.col * 13)) { a.t = Math.random() * 30; if (Math.random() < 0.5) { a.x += (Math.random() - 0.5) * 6; a.y += (Math.random() - 0.5) * 4; a.face = Math.random() < 0.5 ? -1 : 1; } }
          if (d < 40 || (player.attack > 0 && d < 70)) {
            a.st = "vol"; a.t = 0;
            const ang = Math.atan2(a.y - player.y, a.x - player.x) + (Math.random() - 0.5);
            a.vx = Math.cos(ang) * (1.2 + Math.random() * 0.6); a.vy = Math.sin(ang) * 0.6 - 0.5;
            a.face = a.vx > 0 ? 1 : -1;
          }
        } else if (a.st === "vol") {
          a.x += a.vx * dt; a.y += a.vy * dt; a.z += 0.9 * dt;
          if (a.z > 150) { a.st = "parti"; a.t = 0; }
        } else if (a.st === "parti" && a.t > 400) {
          const p = freeTile((x, y) => y < (map.forestY || 99) - 1 && Math.hypot((x + 0.5) * TILE - player.x, (y + 0.5) * TILE - player.y) > 110);
          if (p) { a.x = p.x; a.y = p.y; a.z = 0; a.st = "sol"; a.t = 0; }
        }
      } else if (a.k === "pap") {
        a.x = a.hx + Math.sin(a.t * 0.013) * 14 + Math.sin(a.t * 0.041) * 4;
        a.y = a.hy + Math.cos(a.t * 0.017) * 9;
      } else if (a.k === "luc") {
        a.vx += (Math.random() - 0.5) * 0.02 * dt; a.vy += (Math.random() - 0.5) * 0.02 * dt;
        a.vx *= 0.98; a.vy *= 0.98;
        a.x += a.vx * dt; a.y += a.vy * dt;
      }
    }
    // feuilles qui tombent sous les arbres
    if (map.zone === "exterieur" && cam.y + VIEW_H * 0.5 > (map.forestY || 99) * TILE - 40 && Math.random() < 0.05 * dt) {
      fx.push({ kind: "leaf", x: cam.x + Math.random() * VIEW_W, y: cam.y - 6, vx: 0.15 + Math.random() * 0.2, vy: 0.28 + Math.random() * 0.2,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.08, life: 420, max: 420, c: ["#a8923e", "#8a7a3a", "#c49a4a", "#7a8a3e"][(Math.random() * 4) | 0] });
    }
  }
  function drawBird(a) {
    const x = px(a.x), y = py(a.y) - a.z;
    if (a.z < 60) { ctx.fillStyle = "rgba(24,28,36," + (0.22 * (1 - a.z / 60)) + ")"; ctx.beginPath(); ctx.ellipse(px(a.x) + a.z * 0.2, py(a.y) + 2, 2.6, 1, 0, 0, 7); ctx.fill(); }
    const body = ["#6a5040", "#5a5a62", "#7a6248"][a.col], belly = ["#c9a67a", "#b0b4b8", "#d8b88a"][a.col];
    ctx.save(); ctx.translate(x, y); ctx.scale(a.face, 1);
    if (a.st === "sol") {
      const peck = (a.t % 50) < 8 ? 1.2 : 0;
      ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 2.8, 1.9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = belly; ctx.beginPath(); ctx.ellipse(0.4, 0.6, 1.8, 1.1, 0, 0, 7); ctx.fill();
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(2.4, -1.2 + peck, 1.3, 0, 7); ctx.fill();
      ctx.fillStyle = "#d9963a"; ctx.fillRect(3.5, -1.2 + peck, 1.2, 0.6);
      ctx.fillStyle = body; ctx.fillRect(-4, -0.8, 1.8, 0.9);
    } else {
      const fl = Math.sin(a.t * 0.9) * 3;
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(-1, 0); ctx.lineTo(-3, -fl); ctx.lineTo(1.4, -0.3); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 1.3, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(2.4, -0.5, 1.1, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function drawAmbientAir() {
    for (const a of ambient) {
      if (a.k === "bird" && a.st === "vol") drawBird(a);
      else if (a.k === "pap") {
        const x = px(a.x), y = py(a.y) - 6 - Math.sin(a.t * 0.05) * 2;
        const w = Math.abs(Math.sin(a.t * 0.4)) * 2.2 + 0.4;
        ctx.fillStyle = a.c;
        ctx.beginPath(); ctx.ellipse(x - 1.2, y, w, 1.6, 0.3, 0, 7); ctx.ellipse(x + 1.2, y, w, 1.6, -0.3, 0, 7); ctx.fill();
        ctx.fillStyle = "#3a2a18"; ctx.fillRect(x - 0.3, y - 1.2, 0.6, 2.4);
      } else if (a.k === "luc") {
        const k = 0.5 + 0.5 * Math.sin(a.t * 0.05);
        const x = px(a.x), y = py(a.y) - 8;
        if (x < -10 || x > VIEW_W + 10 || y < -10 || y > VIEW_H + 10) continue;
        ctx.save(); ctx.globalCompositeOperation = "screen";
        const g = ctx.createRadialGradient(x, y, 0, x, y, 6);
        g.addColorStop(0, "rgba(230,255,150," + 0.55 * k + ")"); g.addColorStop(1, "rgba(230,255,150,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
        ctx.fillStyle = "rgba(250,255,200," + (0.4 + 0.6 * k) + ")"; ctx.beginPath(); ctx.arc(x, y, 0.8, 0, 7); ctx.fill();
        ctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------- effets : particules, anneaux, nombres
  function burst(x, y, kind) {
    const R2 = Math.random;
    const puff = (n, c, sp, r) => { for (let i = 0; i < n; i++) { const a = R2() * 6.28, v = R2() * sp; fx.push({ kind: "puff", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 0.15, r: r * (0.6 + R2() * 0.6), life: 26 + R2() * 14, max: 40, c }); } };
    const stars = (n, c, up) => { for (let i = 0; i < n; i++) { const a = R2() * 6.28, v = 0.4 + R2() * 1.2; fx.push({ kind: "star", x: x + Math.cos(a) * 4, y: y - 4 + Math.sin(a) * 4, vx: Math.cos(a) * v * 0.6, vy: -up * (0.5 + R2()) + Math.sin(a) * 0.3, life: 30 + R2() * 25, max: 55, c }); } };
    const ring = (c, r1, w, life) => fx.push({ kind: "ring", x, y, r: 2, vr: r1 / life, life, max: life, c, w });
    switch (kind) {
      case "mort": puff(7, "205,200,190", 1.1, 4); stars(3, "#fff4d6", 0.5); break;
      case "slimemort":
        puff(4, "170,220,150", 0.9, 4);
        for (let i = 0; i < 9; i++) { const a = R2() * 6.28, v = 0.5 + R2() * 1.3; fx.push({ kind: "goo", x, y, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: 1 + R2() * 1.5, life: 60, max: 60 }); }
        break;
      case "bossmort": puff(18, "190,180,165", 1.8, 7); ring("255,230,170", 60, 3, 30); ring("255,255,255", 34, 2, 20); stars(16, "#ffd27a", 1.2); break;
      case "level": ring("255,214,120", 42, 2.5, 28); ring("255,250,230", 26, 1.5, 22); stars(20, "#ffe08a", 1.4); break;
      case "heal": stars(12, "#a8f0a0", 1); ring("170,240,160", 18, 1.5, 18); break;
      case "ramasse": ring("255,250,230", 16, 1.5, 16); stars(10, "#ffe9a8", 0.9); break;
      case "rage": ring("255,90,60", 40, 3, 26); puff(6, "120,60,40", 1, 5); break;
      case "cri": ring("240,236,220", 80, 3, 30); ring("240,236,220", 50, 2, 22); break;
      case "souffle": ring("255,250,235", 26, 2, 14); break;
      case "impact": ring("200,180,140", 22, 2, 16); puff(8, "170,150,120", 1.3, 4); break;
      case "charge": ring("255,226,140", 16, 1.5, 12); stars(8, "#ffe08a", 0.8); break;
      case "tourbillon": ring("255,240,200", 38, 2.5, 16); ring("255,214,120", 24, 1.5, 12); puff(6, "190,170,130", 1.4, 4); break;
      case "elan": puff(5, "180,160,125", 0.9, 3.5); break;
      case "bouclier": ring("230,230,240", 14, 1.5, 10); stars(5, "#f4f0e0", 0.4); break;
      case "parade": ring("255,236,170", 30, 2.5, 16); ring("255,255,255", 18, 1.6, 12); stars(10, "#ffe08a", 0.9); break;
      case "poussiere1": puff(1, "180,160,125", 0.4, 3); break;
      case "feuilles":
        for (let i = 0; i < 30; i++) { const a = R2() * 6.28, v = 0.5 + R2() * 2; fx.push({ kind: "leaf", x: x + (R2() - 0.5) * 10, y: y - 8 + (R2() - 0.5) * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.5, rot: R2() * 6, vr: (R2() - 0.5) * 0.3, life: 90 + R2() * 60, max: 150, c: ["#4a3a22", "#6a5a2a", "#3a2e1e", "#7a6a3a"][i % 4] }); }
        break;
    }
  }
  function sparks(x, y, ang) {
    for (let i = 0; i < 6; i++) {
      const a = ang + Math.PI + (Math.random() - 0.5) * 1.8, v = 1.4 + Math.random() * 1.8;
      fx.push({ kind: "spark", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 10 + Math.random() * 6, max: 16 });
    }
    fx.push({ kind: "ring", x, y, r: 1, vr: 1.2, life: 8, max: 8, c: "255,250,230", w: 1.5 });
  }
  function floatText(x, y, txt, c) { fx.push({ kind: "text", x, y, vy: -0.55, life: 46, max: 46, txt, c }); }
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.life -= dt;
      if (p.life <= 0) { fx.splice(i, 1); continue; }
      if (p.kind === "ring") p.r += p.vr * dt;
      else if (p.kind === "goo") { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 0.18 * dt; if (p.z < 0) { p.z = 0; p.vx *= 0.5; p.vy *= 0.5; p.vz = 0; } }
      else if (p.kind === "leaf") { p.x += (p.vx + Math.sin(p.life * 0.05) * 0.3) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.vx *= 0.99; p.vy = p.vy * 0.98 + 0.006 * dt; }
      else if (p.kind === "text") { p.y += p.vy * dt; p.vy *= 0.96; }
      else if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; if (p.kind === "star") p.vy -= 0.01 * dt; }
    }
  }
  function drawFxWorld() {
    for (const p of fx) {
      const k = p.life / p.max, x = px(p.x), y = py(p.y);
      switch (p.kind) {
        case "puff": ctx.fillStyle = "rgba(" + p.c + "," + (0.42 * k) + ")"; ctx.beginPath(); ctx.arc(x, y, p.r * (1.6 - k * 0.6), 0, 7); ctx.fill(); break;
        case "spark":
          ctx.strokeStyle = "rgba(255,244,200," + k + ")"; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * 2.2, y - p.vy * 2.2); ctx.stroke(); break;
        case "ring": ctx.strokeStyle = "rgba(" + p.c + "," + (0.7 * k) + ")"; ctx.lineWidth = p.w * k + 0.3; ctx.beginPath(); ctx.ellipse(x, y, p.r, p.r * 0.62, 0, 0, 7); ctx.stroke(); break;
        case "star": drawStar(x, y, 1.6 * (0.5 + k), p.c); break;
        case "goo": ctx.fillStyle = "rgba(110,190,100," + Math.min(1, k * 1.6) + ")"; ctx.beginPath(); ctx.ellipse(x, y - p.z, 1.6, p.z > 0 ? 1.6 : 0.9, 0, 0, 7); ctx.fill(); break;
        case "glint": drawStar(x, y - (1 - k) * 6, 2.2 * k + 0.4, "rgba(255,236,160," + k + ")"); break;
        case "leaf":
          ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, k * 4);
          ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, 2.2, 1, 0, 0, 7); ctx.fill(); ctx.restore(); break;
        case "ghost":
          ctx.fillStyle = "rgba(170,200,255," + (0.35 * k) + ")";
          roundRectP(x - 5, y - 8, 10, 15, 4); ctx.fill(); ctx.beginPath(); ctx.arc(x, y - 10, 3.8, 0, 7); ctx.fill(); break;
      }
    }
  }
  function drawFxText() {
    ctx.font = "800 8px ui-rounded, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const p of fx) {
      if (p.kind !== "text") continue;
      const k = p.life / p.max, x = px(p.x), y = py(p.y);
      const pop = k > 0.85 ? 1 + (k - 0.85) * 3 : 1;
      ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, k * 2.5);
      ctx.lineWidth = 2.4; ctx.strokeStyle = "rgba(30,20,10,.8)"; ctx.strokeText(p.txt, 0, 0);
      ctx.fillStyle = p.c; ctx.fillText(p.txt, 0, 0);
      ctx.restore();
    }
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  // ---------------------------------------------------------------- lumière : heure du jour, nuit
  const HEURE = {
    aube: { tint: "rgba(255,190,150,0.10)" },
    jour: null,
    soir: { tint: "rgba(120,60,70,0.20)", dark: "rgba(30,20,40,0.30)" },
    nuit: { tint: "rgba(30,44,90,0.16)", dark: "rgba(6,10,28,0.70)" },
  };
  const nightCv = document.createElement("canvas");
  const nctx = nightCv.getContext("2d");
  if (window.Palette) Palette.brancher(nctx);
  function drawDarkness(lights, color) {
    if (nightCv.width !== cv.width || nightCv.height !== cv.height) { nightCv.width = cv.width; nightCv.height = cv.height; }
    nctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    nctx.globalCompositeOperation = "source-over";
    nctx.clearRect(0, 0, VIEW_W, VIEW_H);
    nctx.fillStyle = color; nctx.fillRect(0, 0, VIEW_W, VIEW_H);
    nctx.globalCompositeOperation = "destination-out";
    for (const L of lights) {
      const g = nctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      g.addColorStop(0, "rgba(0,0,0," + L.a + ")"); g.addColorStop(0.55, "rgba(0,0,0," + L.a * 0.55 + ")"); g.addColorStop(1, "rgba(0,0,0,0)");
      nctx.fillStyle = g; nctx.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    }
    ctx.drawImage(nightCv, 0, 0, VIEW_W, VIEW_H);
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (const L of lights) {
      if (!L.warm) continue;
      const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r * 0.7);
      g.addColorStop(0, "rgba(" + L.warm + "," + 0.32 * L.a + ")"); g.addColorStop(1, "rgba(" + L.warm + ",0)");
      ctx.fillStyle = g; ctx.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    }
    ctx.restore();
  }

  // fondu d'ambiance selon la position : village doré au nord -> forêt fraîche au sud
  function ambiance() {
    if (map.zone === "grotte") return ZONE.grotte;
    if (map.interior) return ZONE.interieur;
    const fy = (map.forestY || 21) * TILE;
    const f = Math.max(0, Math.min(1, (player.y - fy + 70) / 150));
    const a = AMB.village, b = AMB.foret;
    const m = a.map((v, i) => v + (b[i] - v) * f);
    return {
      tint: "rgba(" + (m[0] | 0) + "," + (m[1] | 0) + "," + (m[2] | 0) + "," + m[3].toFixed(3) + ")",
      vig: 0.30 + 0.06 * f, shafts: world.heure === "jour" || world.heure === "aube", outside: true,
    };
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // secousse d'écran (décale la caméra le temps de l'image)
    const shX = shake > 0.05 ? (Math.random() - 0.5) * shake * 1.4 : 0;
    const shY = shake > 0.05 ? (Math.random() - 0.5) * shake * 1.4 : 0;
    cam.x += shX; cam.y += shY;
    const Z = ambiance();
    ctx.fillStyle = map.interior ? "#211812" : map.floor ? "#191410" : "#20281a";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
    const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
    const x1 = Math.min(map.w - 1, Math.ceil((cam.x + VIEW_W) / TILE) + 1);
    const y1 = Math.min(map.h - 1, Math.ceil((cam.y + VIEW_H) / TILE) + 1);

    const sol = Sol.image(map, DPR);
    ctx.drawImage(sol.cv, -cam.x, -cam.y, sol.w, sol.h);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const c = map.g[y][x];
        if (c !== "H" && c !== "R") drawTile(c, x, y);
      }
    for (const a of ambient) if (a.k === "bird" && a.st === "sol") drawBird(a);

    const lights = [];
    const list = [];
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const c = map.g[y][x];
        const baseY = y * TILE + TILE;
        switch (c) {
          case "T": list.push({ y: baseY - 6, d: () => drawTree(x, y) }); break;
          case "S": list.push({ y: baseY, d: () => drawSign(x, y) }); break;
          case "o": {
            const topLeft = map.g[y][x - 1] !== "o" && (!map.g[y - 1] || map.g[y - 1][x] !== "o");
            if (topLeft) list.push({ y: baseY + TILE, d: () => drawWell(x, y) });
            break;
          }
          case "C": list.push({ y: baseY, d: () => drawChest(x, y) }); break;
          case "t": list.push({ y: baseY, d: () => drawTable(x, y) }); break;
          case "b": list.push({ y: baseY, d: () => drawBed(x, y) }); break;
          case "k": list.push({ y: baseY - 2, d: () => drawShelf(x, y) }); break;
          case "v": list.push({ y: baseY, d: () => drawBarrel(x, y) }); break;
          case "h": list.push({ y: y * TILE + 5, d: () => drawHearth(x, y) }); lights.push({ x: (x + 0.5) * TILE - cam.x, y: (y + 0.8) * TILE - cam.y, r: 90, a: 0.9, warm: "255,170,90" }); break;
          case "f": list.push({ y: baseY - 3, d: () => drawFence(x, y) }); break;
          case "c": list.push({ y: baseY, d: () => drawCrate(x, y) }); break;
          case "y": list.push({ y: baseY, d: () => drawHay(x, y) }); break;
          case "l": list.push({ y: baseY - 2, d: () => drawLantern(x, y) }); lights.push({ x: x * TILE + 13 - cam.x, y: y * TILE - 5 - cam.y, r: 64, a: 1, warm: "255,190,110" }); break;
          case "r": list.push({ y: baseY - 3, d: () => drawRock(x, y) }); break;
          case "n": list.push({ y: baseY - 3, d: () => drawStump(x, y) }); break;
          case "L": list.push({ y: baseY - 2, d: () => drawLogs(x, y) }); break;
          case "*": list.push({ y: baseY - 2, d: () => drawFeu(x, y) }); lights.push({ x: (x + 0.5) * TILE - cam.x, y: (y + 0.4) * TILE - cam.y, r: 84, a: 1, warm: "255,160,80" }); break;
        }
      }
    if (map.buildings) for (const b of map.buildings) {
      if ((b.x + b.w) * TILE < cam.x - 8 || b.x * TILE > cam.x + VIEW_W + 8) continue;
      list.push({ y: (b.y + b.h) * TILE, d: () => drawBuilding(b) });
      for (const w of Batiments.plan(b).wins) lights.push({ x: b.x * TILE + w.x + w.w / 2 - cam.x, y: b.y * TILE + w.y + w.h / 2 + 4 - cam.y, r: 30 + w.w, a: 0.85, warm: "255,196,110" });
    }
    for (const s of map.sol) {
      if (world.ramasse[s.id] || (s.si && !s.si(S))) continue;
      list.push({ y: (s.y + 1) * TILE, d: () => drawGroundItem(s) });
    }
    for (const n of curNpcs) {
      list.push({ y: n.y * TILE + TILE, d: () => drawNpc(n) });
      if (n.def.dessin === "ronces") lights.push({ x: (n.x + 0.5) * TILE - cam.x, y: n.y * TILE - 5 - cam.y, r: 26, a: 0.7, warm: "255,130,40" });
    }
    for (const e of enemies) list.push({ y: e.y, d: () => (e.dead ? drawEnemyMort(e) : drawEnemy(e)) });
    for (const p of pickups) list.push({ y: p.y, d: () => drawPickup(p) });
    list.push({ y: player.y, d: drawKnight });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.d();

    drawGuirlandes();
    drawFxWorld();
    drawAmbientAir();

    // ---- ambiance
    ctx.fillStyle = Z.tint; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const H = Z.outside ? HEURE[world.heure] : null;
    if (H && H.tint) { ctx.fillStyle = H.tint; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
    if (H && H.dark) {
      lights.push({ x: px(player.x), y: py(player.y), r: 58, a: 0.75 });
      for (const a of ambient) if (a.k === "luc") lights.push({ x: px(a.x), y: py(a.y) - 8, r: 12, a: 0.5 });
      drawDarkness(lights, H.dark);
    }
    if (Z.torch && state !== "title") {
      const gx = px(player.x), gy = py(player.y);
      const g = ctx.createRadialGradient(gx, gy, 6, gx, gy, 95);
      g.addColorStop(0, "rgba(255,170,90,.4)"); g.addColorStop(0.5, "rgba(255,150,80,.14)"); g.addColorStop(1, "rgba(255,150,80,0)");
      ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H); ctx.restore();
    }
    if (Z.hearth && map.hearthPos && state !== "title") {
      const hx2 = (map.hearthPos[0] + 0.5) * TILE - cam.x, hy2 = (map.hearthPos[1] + 0.8) * TILE - cam.y;
      const fl = 0.30 + 0.05 * Math.sin(time * 0.13);
      const g = ctx.createRadialGradient(hx2, hy2, 6, hx2, hy2, 165);
      g.addColorStop(0, "rgba(255,168,88," + fl + ")"); g.addColorStop(0.5, "rgba(255,150,80,.09)"); g.addColorStop(1, "rgba(255,150,80,0)");
      ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H); ctx.restore();
    }
    if (map.zone === "grotte") {
      // champignons luminescents
      ctx.save(); ctx.globalCompositeOperation = "screen";
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (map.g[y][x] === "m") {
        const gx = (x + 0.5) * TILE - cam.x, gy = (y + 0.6) * TILE - cam.y, k = 0.7 + 0.3 * Math.sin(time * 0.04 + x);
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 22);
        g.addColorStop(0, "rgba(90,220,200," + 0.35 * k + ")"); g.addColorStop(1, "rgba(90,220,200,0)");
        ctx.fillStyle = g; ctx.fillRect(gx - 22, gy - 22, 44, 44);
      }
      ctx.restore();
    }
    if (Z.shafts) {
      ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.fillStyle = "rgba(255,224,160,.045)";
      for (let i = 0; i < 3; i++) {
        const ox = VIEW_W * (0.0 + i * 0.17) + Math.sin(time * 0.004 + i) * 6;
        ctx.beginPath(); ctx.moveTo(ox, -10); ctx.lineTo(ox + VIEW_W * 0.08, -10);
        ctx.lineTo(ox + VIEW_W * 0.44, VIEW_H + 10); ctx.lineTo(ox + VIEW_W * 0.28, VIEW_H + 10); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 7; i++) {
      const mx = ((i * 97.3 + time * 0.3) % (VIEW_W + 20)) - 10;
      const my = ((i * 61.7 + Math.sin(time * 0.02 + i) * 6) % VIEW_H + VIEW_H) % VIEW_H;
      ctx.fillStyle = "rgba(255,238,200," + (0.07 + 0.1 * Math.abs(Math.sin(time * 0.03 + i))) + ")";
      ctx.beginPath(); ctx.arc(mx, my, 0.7, 0, 7); ctx.fill();
    }
    ctx.restore();
    const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H * 0.46, VIEW_H * 0.34, VIEW_W / 2, VIEW_H * 0.55, VIEW_H * 0.98);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(12,10,7," + Z.vig + ")");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (hurtFx > 0) {
      const a = Math.min(1, hurtFx / 20) * 0.62;
      const rg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.16, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.7);
      rg.addColorStop(0, "rgba(205,25,25,0)"); rg.addColorStop(0.7, "rgba(205,25,25," + a * 0.35 + ")"); rg.addColorStop(1, "rgba(200,15,15," + a + ")");
      ctx.fillStyle = rg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    ctx.save(); ctx.globalAlpha = 0.045; ctx.globalCompositeOperation = "overlay";
    for (let gy = 0; gy < VIEW_H; gy += 96) for (let gx = 0; gx < VIEW_W; gx += 96) ctx.drawImage(grainCv, gx, gy);
    ctx.restore();

    drawFxText();

    // ---- étiquette du lieu quand on s'approche d'une entrée
    if (state === "play" || state === "dialogue") {
      const spots = [];
      for (const b of (map.buildings || [])) spots.push({ dx: b.door.x + 0.5, dy: b.door.y + 0.5, tx: b.door.x + 0.5, ty: b.door.y - 1.4, name: b.name });
      for (const p of (map.portals || [])) spots.push({ dx: p.x, dy: p.y, tx: p.x, ty: p.y - 1.6, name: p.name });
      for (const s of spots) {
        const dd = Math.hypot(player.x - s.dx * TILE, player.y - s.dy * TILE);
        if (dd > 54) continue;
        const a = Math.max(0, Math.min(1, (54 - dd) / 20));
        drawPlaque(s.tx * TILE - cam.x, Math.max(10, s.ty * TILE - cam.y), s.name, a);
      }
    }
    cam.x -= shX; cam.y -= shY;
  }

  function drawPlaque(cx, cy, text, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "600 8px ui-rounded, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const w = ctx.measureText(text).width + 12, h = 13, x = cx - w / 2, y = cy - h;
    ctx.fillStyle = "rgba(0,0,0,.3)"; roundRectP(x + 1, y + 2, w, h, 3); ctx.fill();
    ctx.fillStyle = "#2c2013"; roundRectP(x, y, w, h, 3); ctx.fill();
    ctx.fillStyle = "#7a5a38"; roundRectP(x + 1, y + 1, w - 2, h - 2, 2.5); ctx.fill();
    ctx.fillStyle = "rgba(255,226,172,.14)"; ctx.fillRect(x + 2, y + 1.5, w - 4, 2);
    ctx.fillStyle = "#f4e4c2"; ctx.fillText(text, cx, y + h / 2 + 0.5);
    ctx.fillStyle = "#2c2013";
    ctx.beginPath(); ctx.moveTo(cx - 2.5, y + h - 0.5); ctx.lineTo(cx + 2.5, y + h - 0.5); ctx.lineTo(cx, y + h + 3); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  // ---------------------------------------------------------------- scène de l'écran-titre
  function renderTitle() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const W = VIEW_W, H = VIEW_H, t = time, hz = H * 0.56;
    // ciel d'aube
    let g = ctx.createLinearGradient(0, 0, 0, hz + 8);
    g.addColorStop(0, "#f0d59a"); g.addColorStop(0.55, "#e4ab63"); g.addColorStop(1, "#d68f56");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, hz + 8);
    // sol
    g = ctx.createLinearGradient(0, hz, 0, H);
    g.addColorStop(0, "#6f7c45"); g.addColorStop(1, "#3f4c2b");
    ctx.fillStyle = g; ctx.fillRect(0, hz, W, H - hz);
    // halo de soleil
    const sx = W * 0.5, sy = H * 0.32;
    g = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.85);
    g.addColorStop(0, "rgba(255,247,222,.8)"); g.addColorStop(.28, "rgba(255,230,180,.3)"); g.addColorStop(1, "rgba(255,230,180,0)");
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    // montagnes fondues
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const mLayers = [
      { y: hz - H * .16, a: .38, c: "#9aa39c", amp: .06, step: .30 },
      { y: hz - H * .09, a: .5, c: "#828d81", amp: .08, step: .24 },
      { y: hz - H * .02, a: .62, c: "#6f7a6c", amp: .095, step: .20 },
    ];
    for (const L of mLayers) {
      ctx.fillStyle = L.c; ctx.globalAlpha = L.a;
      ctx.beginPath(); ctx.moveTo(-20, hz + 6);
      let x = -20, py = L.y;
      while (x < W + 40) {
        const nx = x + W * L.step * (0.7 + rnd() * 0.6);
        const ny = L.y - rnd() * H * L.amp;
        ctx.quadraticCurveTo((x + nx) / 2, Math.min(py, ny) - H * L.amp * 0.4, nx, ny);
        x = nx; py = ny;
      }
      ctx.lineTo(W + 40, hz + 6); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // château au loin (silhouette)
    ctx.save();
    ctx.translate(W * 0.62, hz - 2);
    ctx.fillStyle = "rgba(44,34,24,.82)";
    ctx.fillRect(-16, -14, 12, 14);
    ctx.fillRect(-4, -22, 12, 22);
    ctx.fillRect(8, -12, 9, 12);
    for (const cx of [-16, -12, -8, -4, 0, 4, 8, 13]) ctx.fillRect(cx, (cx >= -4 && cx <= 4) ? -25 : -17, 3, 4);
    ctx.strokeStyle = "rgba(44,34,24,.82)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(2, -22); ctx.lineTo(2, -30); ctx.stroke();
    ctx.fillStyle = "rgba(140,58,52,.9)";
    ctx.beginPath(); ctx.moveTo(2, -29); ctx.lineTo(11, -26); ctx.lineTo(2, -23); ctx.closePath(); ctx.fill();
    ctx.restore();
    // voile de brume sur l'horizon
    g = ctx.createLinearGradient(0, hz - H * .07, 0, hz + H * .05);
    g.addColorStop(0, "rgba(232,214,180,0)"); g.addColorStop(1, "rgba(232,214,180,.55)");
    ctx.fillStyle = g; ctx.fillRect(0, hz - H * .07, W, H * .12);
    // nuages qui dérivent
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 3; i++) {
      const cw = 46 + i * 16;
      const cx = ((i * 150 + t * (0.1 + i * 0.03)) % (W + cw + 80)) - cw - 40;
      const cy = H * (0.1 + i * 0.06);
      ctx.fillStyle = "rgba(255,244,222,.11)";
      ctx.beginPath(); ctx.ellipse(cx, cy, cw, cw * 0.26, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + cw * 0.4, cy + 3, cw * 0.5, cw * 0.18, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
    // colline de premier plan + herbes
    g = ctx.createLinearGradient(0, H * 0.74, 0, H);
    g.addColorStop(0, "#48532e"); g.addColorStop(1, "#2c3419");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-4, H + 4);
    ctx.quadraticCurveTo(W * 0.3, H * 0.78, W * 0.55, H * 0.82);
    ctx.quadraticCurveTo(W * 0.8, H * 0.86, W + 4, H * 0.8);
    ctx.lineTo(W + 4, H + 4); ctx.closePath(); ctx.fill();
    ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const gx = (i / 25) * (W + 20) - 10;
      const base = H * 0.82 + Math.sin(i * 1.7) * 6 + (i % 3) * 3;
      const len = 6 + (i % 4) * 3;
      const sway = Math.sin(t * 0.05 + i * 0.6) * 2.2;
      ctx.strokeStyle = i % 2 ? "rgba(150,168,96,.55)" : "rgba(90,110,58,.6)";
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(gx, base);
      ctx.quadraticCurveTo(gx + sway * 0.5, base - len * 0.6, gx + sway, base - len);
      ctx.stroke();
    }
    // rais de lumière
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.fillStyle = "rgba(255,226,160,.05)";
    for (let i = 0; i < 3; i++) {
      const ox = W * (0.06 + i * 0.16);
      ctx.beginPath(); ctx.moveTo(ox, -8); ctx.lineTo(ox + W * 0.07, -8);
      ctx.lineTo(ox + W * 0.4, H + 8); ctx.lineTo(ox + W * 0.26, H + 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // poussières
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 10; i++) {
      const mx = ((i * 89.3 + t * 0.25) % (W + 20)) - 10;
      const my = H - ((i * 53.7 + t * 0.35) % H);
      ctx.fillStyle = "rgba(255,240,205," + (0.1 + 0.14 * Math.abs(Math.sin(t * 0.03 + i))) + ")";
      ctx.beginPath(); ctx.arc(mx, my, 0.8, 0, 7); ctx.fill();
    }
    ctx.restore();
    // vignette
    const vg = ctx.createRadialGradient(W / 2, H * 0.44, H * 0.34, W / 2, H * 0.5, H * 0.98);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(10,8,5,.42)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  // ---------------------------------------------------------------- boucle
  let last = performance.now();
  // qualité adaptative : si l'appareil peine (moins de ~45 images/s), on baisse la résolution
  let perfN = 0, perfSum = 0;
  function surveillePerf(ms) {
    if (state !== "play" || document.hidden || ms > 200 || DPR_MAX <= 1.5) return;
    perfSum += ms; perfN++;
    if (perfN >= 120) {
      const moy = perfSum / perfN; perfN = 0; perfSum = 0;
      if (moy > 22) { DPR_MAX = Math.max(1.5, Math.min(DPR, DPR_MAX) - 0.75); resize(); }
    }
  }
  function frame(now) {
    const last0 = last;
    surveillePerf(now - last);
    let dt = (now - last) / 16.667;
    last = now;
    if (dt > 3) dt = 3;
    update(dt);
    if (state === "title") { renderTitle(); dessinerApercu(dt); }
    else render();
    if (partie && !partie.morte && state !== "title" && state !== "over") partie.temps += Math.min(now - last0, 250) / 1000;
    if (trans) drawIris();
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- démarrage
  resize();
  showTitle();
  requestAnimationFrame(frame);

  if ("serviceWorker" in navigator && location.hash !== "#debug") {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  // ---------------------------------------------------------------- hook de test (#debug)
  if (location.hash === "#debug") {
    window.__game = {
      get state() { return state; },
      get mapId() { return mapId; },
      get player() { return player; },
      get quest() { return quest; },
      get world() { return world; },
      get enemies() { return enemies; },
      get pickups() { return pickups; },
      get npcs() { return curNpcs.map((n) => n.id); },
      get cam() { return cam; },
      get viewW() { return VIEW_W; },
      get script() { return scr && { mode: scr.mode, left: scr.queue.length }; },
      S, newGame, loadGame,
      move(x, y) { input.mx = x; input.my = y; },
      stop() { input.mx = 0; input.my = 0; },
      attack() { input.attack = true; },
      interact() { input.interact = true; },
      skill() { input.skill = true; },
      face(d) { player.dir = d; if (player.an) { player.an.dir = d; player.an.faceA = Chevalier.ANG[d] || player.an.faceA; } },
      teleport(id, tx, ty) { enterMap(id, tx, ty); },
      set flickMs(v) { FLICK_MS = v; },
      skip() { // termine le script en cours (choix : prend le 1er)
        let guard = 0;
        while (scr && guard++ < 400) {
          if (scr.mode === "choice") choose(0);
          else if (scr.mode === "card") { cardEl.hidden = true; nextStep(); }
          else if (scr.mode === "wait") nextStep();
          else if (scr.mode === "fade") return "fade";
          else { typeI = typeFull.length; nextStep(); }
        }
        return state;
      },
      choose,
      spawn(type, dx, dy) { const e = makeEnemy(type, player.x + dx, player.y + dy); enemies.push(e); return e; },
      killNearest() {
        let b = null, bd = 1e9;
        for (const e of enemies) if (!e.dead) { const d = (e.x - player.x) ** 2 + (e.y - player.y) ** 2; if (d < bd) { bd = d; b = e; } }
        if (b) { b.hp = 0; killEnemy(b); }
        return b && b.type;
      },
      addGold(n) { player.gold += n; updateHud(); },
      giveWeapon, learnSkill, gainXp,
      openMenu, openShop: () => openShop(R.pnj.odon),
    };
  }
})();
