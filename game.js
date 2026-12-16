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
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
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
  const SOLID = new Set(["T", "#", "H", "R", "w", "S", "o", "C", "K", "f", "t", "b", "k", "v", "h", "c", "y", "l", "r", "n", "L"]);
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
  const xpPour = (n) => 30 + (n - 1) * 25;

  // ---------------------------------------------------------------- état
  let state = "title"; // title | play | dialogue | menu | shop | over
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
  };
  let quest = {};   // id -> { state: locked|available|active|ready|done, progress }
  let world = freshWorld();
  let enemies = [];
  let pickups = [];
  let shopBought = {};
  let curNpcs = [];       // PNJ présents sur la carte (recalculé à chaque image)
  const fx = [];          // particules, nombres flottants, anneaux…
  let ambient = [];       // oiseaux, papillons, lucioles
  let shake = 0, hitStop = 0;

  const input = { mx: 0, my: 0, attack: false, interact: false, skill: false };
  let atkHeld = false; // bouton ⚔️ maintenu -> attaques enchaînées
  let hurtFx = 0;      // minuteur du flash rouge quand on encaisse
  let leftHanded = false;
  try { leftHanded = localStorage.getItem("quete-lefty") === "1"; } catch (e) {}

  // ---------------------------------------------------------------- sauvegarde
  function freshWorld() {
    return { flags: {}, vus: {}, coffres: {}, ramasse: {}, heure: "jour", chapitre: 1, kills: {} };
  }
  function freshQuests() {
    const q = {};
    for (const id of R.ordreQuetes) q[id] = { state: "locked", progress: 0 };
    return q;
  }
  function save() {
    if (state === "title") return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        mapId,
        player: {
          x: player.x, y: player.y, dir: player.dir,
          hp: player.hp, maxHp: player.maxHp, gold: player.gold,
          level: player.level, xp: player.xp, force: player.force,
          arme: player.arme, armes: player.armes, comps: player.comps, comp: player.comp,
          bag: player.bag,
        },
        quest, world, shopBought,
      }));
    } catch (e) {}
  }
  function hasSave() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
  }
  function resetPlayer() {
    Object.assign(player, {
      dir: "down", hp: 3, maxHp: 3, gold: 0, level: 1, xp: 0, force: 0,
      arme: "bois", armes: { bois: 0 }, comps: [], comp: null, cd: 0, bag: [],
      iframe: 0, attack: 0, spin: 0, dash: 0, kb: { x: 0, y: 0 }, moving: false,
    });
  }
  function loadGame() {
    let d;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { d = null; }
    if (!d) return newGame();
    resetPlayer();
    const p = d.player || {};
    Object.assign(player, {
      dir: p.dir || "down", hp: p.hp || 3, maxHp: p.maxHp || 3, gold: p.gold || 0,
      level: p.level || 1, xp: p.xp || 0, force: p.force || 0,
      arme: R.armes[p.arme] ? p.arme : "bois", armes: p.armes || { bois: 0 },
      comps: p.comps || [], comp: p.comp || null, bag: p.bag || [],
    });
    quest = Object.assign(freshQuests(), d.quest || {});
    world = Object.assign(freshWorld(), d.world || {});
    shopBought = d.shopBought || {};
    const id = MAPS[d.mapId] ? d.mapId : "village";
    enterMap(id, (p.x || 0) / TILE - 0.5, (p.y || 0) / TILE - 0.5);
    refreshQuests();
    startPlay();
  }
  function newGame() {
    resetPlayer();
    quest = freshQuests();
    world = freshWorld();
    shopBought = {};
    state = "play";
    enterMap("village", MAPS.village.spawn.x, MAPS.village.spawn.y);
    refreshQuests();
    startPlay();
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
    player.attack = 0; player.spin = 0; player.dash = 0;
    footDust.length = 0;
    fx.length = 0;
    enemies = [];
    for (const e of map.enemies) {
      const def = R.ennemis[e.type];
      if (!def) continue;
      if (def.unique && world.flags[def.unique]) continue;
      if (e.si && !e.si(S)) continue;
      enemies.push(makeEnemy(e.type, e.x * TILE + TILE / 2, e.y * TILE + TILE / 2));
    }
    pickups = [];
    curNpcs = npcsHere();
    spawnAmbient();
    updateCamera(true);
    save();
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
    if (!silent) toast("Objet reçu : " + objNom(it));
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
    let d = w.degats + player.force;
    for (let i = 0; i < lv; i++) d += (w.ameliorations && w.ameliorations[i] && w.ameliorations[i].degats) || 0;
    return d;
  }
  function gainXp(n) {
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
    player.hp = player.maxHp;
    const opts = [
      { t: "❤️  +1 cœur maximum", faire: () => addMaxHp(1) },
      { t: "⚔️  +1 force (tous tes coups font plus mal)", faire: () => { player.force++; toast("Force : " + player.force); updateHud(); } },
    ];
    const next = Object.values(R.competences)
      .filter((c) => c.niveau && c.niveau <= player.level && !player.comps.includes(c.id))
      .sort((a, b) => a.niveau - b.niveau)[0];
    if (next) opts.push({ t: next.icone + "  Apprendre « " + next.nom + " »", faire: () => learnSkill(next.id) });
    runScript([
      { n: "", t: "Niveau " + player.level + " ! Tes cœurs se remplissent, tes bras se raffermissent." },
      { n: "", q: "Niveau " + player.level + " — choisis ce que tu améliores :", choix: opts },
    ]);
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
        save();
      });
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
    // 2) une quête à donner (principales d'abord)
    const offer = list
      .filter((qid) => R.quetes[qid].donneur === id && Q(qid).state === "available")
      .sort((a, b) => (R.quetes[a].type === "secondaire") - (R.quetes[b].type === "secondaire"))[0];
    if (offer) {
      runScript([...(R.quetes[offer].offre || []), { faire: () => acceptQuest(offer) }], name);
      return;
    }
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
  const bossEl = document.getElementById("bossbar");
  function updateHud() {
    let h = "";
    for (let i = 0; i < player.maxHp; i++) h += heartSVG(i < player.hp ? "full" : "empty");
    heartsEl.innerHTML = h;
    goldNEl.textContent = player.gold;
    lvlNEl.textContent = "Nv " + player.level;
    xpFillEl.style.transform = "scaleX(" + Math.min(1, player.xp / xpPour(player.level)).toFixed(3) + ")";
    // compétence active sur le bouton ✦
    const c = R.competences[player.comp];
    btnC.hidden = !c;
    if (c) { btnC.querySelector(".ci").textContent = c.icone; btnC.setAttribute("aria-label", c.nom); }
    // suivi de quête : principales d'abord
    let track = "";
    const order = R.ordreQuetes.slice().sort((a, b) => (R.quetes[a].type === "secondaire") - (R.quetes[b].type === "secondaire"));
    for (const id of order) {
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
  }
  // recharge du bouton ✦ + barre du boss (chaque image)
  let lastCdTxt = "";
  function updateLiveHud() {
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
  function questLine(id) {
    const q = R.quetes[id], st = Q(id), o = q.objectif;
    let s = "";
    if (st.state === "available") s = '<span class="prog">Disponible — va voir ' + esc(pnjNom(q.donneur)) + "</span>";
    else if (st.state === "active") s = '<span class="prog">' + esc(q.suivi || "En cours") + (o.tuer ? " : " + st.progress + "/" + o.n : "") + "</span>";
    else if (st.state === "ready") s = '<span class="prog">Objectif atteint — va voir ' + esc(pnjNom(rendreA(q))) + "</span>";
    else if (st.state === "done") s = '<span class="done">✔ Terminée</span>';
    const first = q.resume || (q.offre || []).find((l) => typeof l === "string") || "";
    return '<div class="q' + (st.state === "done" ? " is-done" : "") + '"><div class="qn">' + esc(q.nom) + '</div><div class="qd">' + esc(first) + '</div><div class="qs">' + s + "</div></div>";
  }
  function renderMenu() {
    // stats
    document.getElementById("menu-stats").innerHTML =
      '<span><b>Nv ' + player.level + '</b> · ' + player.xp + "/" + xpPour(player.level) + ' XP</span>' +
      '<span>❤️ ' + player.maxHp + '</span><span>⚔️ ' + weaponDmg() + ' dégâts</span><span>💪 Force ' + player.force + "</span>";
    // quêtes
    const qbox = document.getElementById("menu-quests");
    let main = "", side = "";
    for (const id of R.ordreQuetes) {
      if (Q(id).state === "locked") continue;
      if (R.quetes[id].type === "secondaire") side += questLine(id); else main += questLine(id);
    }
    qbox.innerHTML = (main || '<div class="empty">Aucune quête principale.</div>') +
      (side ? '<div class="qsub">Quêtes secondaires</div>' + side : "");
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
    menuEl.hidden = false;
  }
  document.getElementById("btn-resume").addEventListener("click", () => { menuEl.hidden = true; state = "play"; });
  document.getElementById("btn-quit").addEventListener("click", () => {
    menuEl.hidden = true; save(); showTitle();
  });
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
  document.getElementById("btn-lefty").addEventListener("click", () => {
    leftHanded = !leftHanded;
    try { localStorage.setItem("quete-lefty", leftHanded ? "1" : "0"); } catch (e) {}
    applyLefty();
  });
  applyLefty();

  // ---------------------------------------------------------------- écran-titre / game over
  const titleEl = document.getElementById("title");
  const overEl = document.getElementById("over");
  const hudEl = document.getElementById("hud");
  const padEl = document.getElementById("pad");
  function saveSummary() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!d) return null;
      const name = (MAPS[d.mapId] && MAPS[d.mapId].name) || "En chemin";
      const gold = (d.player && d.player.gold) || 0;
      let q = 0;
      for (const id in (d.quest || {})) { const st = d.quest[id].state; if (st === "active" || st === "ready") q++; }
      const qt = q === 0 ? "aucune quête en cours" : q === 1 ? "1 quête" : q + " quêtes";
      return name + " · " + gold + " or · " + qt;
    } catch (e) { return null; }
  }
  function showTitle() {
    state = "title";
    titleEl.hidden = false;
    hudEl.hidden = true;
    padEl.hidden = true;
    const has = hasSave();
    document.getElementById("btn-continue").hidden = !has;
    const csub = document.getElementById("continue-sub");
    const sum = has ? saveSummary() : null;
    if (sum) { csub.textContent = sum; csub.hidden = false; } else csub.hidden = true;
    // relance la séquence d'apparition
    titleEl.classList.remove("animate");
    void titleEl.offsetWidth;
    titleEl.classList.add("animate");
  }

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
  document.getElementById("btn-new").addEventListener("click", () => fadeTo(newGame));
  document.getElementById("btn-continue").addEventListener("click", () => fadeTo(loadGame));
  document.getElementById("btn-revive").addEventListener("click", () => fadeTo(() => {
    overEl.hidden = true;
    player.hp = player.maxHp;
    player.iframe = 60;
    enterMap("village", MAPS.village.spawn.x, MAPS.village.spawn.y);
    startPlay();
  }));
  function gameOver() {
    state = "over";
    dlgEl.hidden = true; menuEl.hidden = true; shopEl.hidden = true; bossEl.hidden = true;
    document.getElementById("over-sub").textContent =
      "Tu gardes ton or (" + player.gold + ") et tes quêtes. Repose-toi et repars.";
    overEl.hidden = false;
  }

  // ---------------------------------------------------------------- entrées
  // joystick
  let stickId = null, stickBase = { x: 0, y: 0 }, stickLast = null;
  const stickEl = document.getElementById("stick");
  const knobEl = document.getElementById("knob");
  function stickStart(id, x, y) {
    stickId = id;
    stickBase = { x, y };
    stickLast = { x, y };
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
    const R = 46;
    const cl = Math.min(len, R);
    const nx = (dx / len), ny = (dy / len);
    knobEl.style.transform = `translate(${nx * cl}px, ${ny * cl}px)`;
    const mag = cl / R;
    if (mag < 0.12) { input.mx = 0; input.my = 0; }          // zone morte réduite
    else {
      const tier = mag < 0.62 ? 0.58 : 1;                    // marche / course, deux paliers
      input.mx = nx * tier; input.my = ny * tier;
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
    const w = window.innerWidth;
    // le doigt qui tenait le joystick n'est plus sur l'écran ? (touchend parfois
    // manqué sur iOS après un changement de pièce) -> on libère pour qu'un nouvel
    // appui reprenne la main tout de suite
    if (stickId !== null && !Array.prototype.some.call(e.touches, (t) => t.identifier === stickId)) stickEnd();
    for (const t of e.changedTouches) {
      // le joystick ne naît que du côté marche (gauche, ou droite en mode gaucher)
      const inZone = leftHanded ? t.clientX > w * 0.4 : t.clientX < w * 0.6;
      if (stickId === null && inZone) stickStart(t.identifier, t.clientX, t.clientY);
    }
  }, { passive: true });
  cv.addEventListener("touchmove", (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === stickId) stickMove(t.clientX, t.clientY);
  }, { passive: false });
  const endTouch = (e) => { for (const t of e.changedTouches) if (t.identifier === stickId) stickEnd(); };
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
  function pressAction(kind) {
    if (state === "dialogue") { advanceDialogue(); return; }
    if (state !== "play") return;
    if (kind === "attack") input.attack = true;
    if (kind === "interact") input.interact = true;
    if (kind === "skill") input.skill = true;
  }

  // clavier (test / desktop)
  const keys = {};
  addEventListener("keydown", (e) => {
    keys[e.key.toLowerCase()] = true;
    const k = e.key.toLowerCase();
    if (state === "dialogue" && scr && scr.mode === "choice" && k >= "1" && k <= "9") { choose(+k - 1); return; }
    if (state === "dialogue" && (k === " " || k === "enter" || k === "e" || k === "j")) { e.preventDefault(); advanceDialogue(); return; }
    if (state === "title" && (k === "enter" || k === " ")) { fadeTo(hasSave() ? loadGame : newGame); return; }
    if (state === "over" && (k === "enter" || k === " ")) { document.getElementById("btn-revive").click(); return; }
    if (state === "play") {
      if (k === "j" || k === " ") { e.preventDefault(); input.attack = true; }
      if (k === "e" || k === "f") input.interact = true;
      if (k === "k" || k === "shift") input.skill = true;
      if (k === "m" || k === "escape" || k === "tab") { e.preventDefault(); openMenu(); }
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
  function update(dt) {
    time += dt;
    if (hurtFx > 0) hurtFx -= dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 0.5);
    if (state !== "title") { updateFx(dt); updateAmbient(dt); curNpcs = npcsHere(); updateLiveHud(); }
    for (const n of curNpcs) if (n.def._look > 0) n.def._look -= dt;
    if (trans) { updateTransition(dt); return; }
    if (state === "dialogue") {
      updateScript(dt);
      updateCamera(false, dt);
      input.attack = input.interact = input.skill = false; atkHeld = false;
      return;
    }
    if (state !== "play") { input.attack = input.interact = input.skill = false; atkHeld = false; return; }
    if (hitStop > 0) { hitStop -= dt; return; }   // micro-arrêt à l'impact : les coups ont du poids
    keyboardMove();

    // événements scénarisés (contenu/histoire.js)
    if (checkEvents()) return;

    if (input.interact) { input.interact = false; tryInteract(); return; }
    if (player.cd > 0) player.cd = Math.max(0, player.cd - dt);
    if (input.skill) { input.skill = false; useSkill(); }

    // attaque (le bouton maintenu enchaîne les coups à la cadence de l'arme)
    const W = curWeapon();
    if (atkHeld) input.attack = true;
    if (input.attack && player.attack <= 0 && player.spin <= 0 && player.dash <= 0) {
      const ax = input.mx, ay = input.my;
      if (ax * ax + ay * ay > 0.04) {
        player.attackDir = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? "right" : "left") : (ay > 0 ? "down" : "up");
        player.dir = player.attackDir;
      } else {
        player.attackDir = player.dir;
      }
      player.atkLen = W.cadence;
      player.attack = W.cadence;
      player.swing++;
      player.smashed = false;
    }
    input.attack = false;
    if (player.attack > 0) {
      player.attack = Math.max(0, player.attack - dt);
      // le marteau frappe le sol : secousse + onde de poussière au moment de l'impact
      if (W.forme === "marteau" && !player.smashed && 1 - player.attack / player.atkLen > 0.55) {
        player.smashed = true; shake = Math.max(shake, 4);
        const d = DIRV[player.attackDir];
        burst(player.x + d.x * 15, player.y + d.y * 15 + 3, "impact");
      }
    }
    if (player.spin > 0) {
      player.spin = Math.max(0, player.spin - dt);
      player.dir = ["down", "left", "up", "right"][(((24 - player.spin) / 3) | 0) % 4];
    }

    // déplacement joueur
    const sp = 1.15;
    let mvx = input.mx, mvy = input.my;
    const busy = (player.attack > 0 && 1 - player.attack / player.atkLen < 0.2) || player.dash > 0;
    player.moving = (mvx * mvx + mvy * mvy) > 0.02 && !busy;
    if (player.moving) {
      if (player.spin <= 0) {
        if (Math.abs(mvx) > Math.abs(mvy)) player.dir = mvx > 0 ? "right" : "left";
        else player.dir = mvy > 0 ? "down" : "up";
      }
      player.anim += dt * (0.1 + 0.09 * Math.min(1, Math.hypot(mvx, mvy)));
    }
    player.gait += ((player.moving ? 1 : 0) - player.gait) * Math.min(1, 0.28 * dt);
    if (!player.moving && player.gait < 0.02) { player.gait = 0; player.anim = 0; }
    if (Math.abs(player.kb.x) > 0.1 || Math.abs(player.kb.y) > 0.1) {
      moveEntity(player, player.kb.x * dt, player.kb.y * dt, 5, 4);
      const decay = Math.pow(0.8, dt);
      player.kb.x *= decay; player.kb.y *= decay;
    }
    if (player.dash > 0) {
      player.dash = Math.max(0, player.dash - dt);
      moveEntity(player, player.dashDir.x * 3.4 * dt, player.dashDir.y * 3.4 * dt, 5, 4);
      if (((time | 0) & 1) === 0) fx.push({ kind: "ghost", x: player.x, y: player.y, dir: player.dir, life: 12, max: 12 });
    } else if (player.moving) {
      const slow = player.attack > 0 ? 0.55 : 1;
      moveEntity(player, mvx * sp * slow * dt, mvy * sp * slow * dt, 5, 4);
    }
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
    tourbillon() { player.spin = 24; player.swing++; shake = Math.max(shake, 2); burst(player.x, player.y, "souffle"); },
    ruee() {
      const m = Math.hypot(input.mx, input.my);
      player.dashDir = m > 0.2 ? { x: input.mx / m, y: input.my / m } : { ...DIRV[player.dir] };
      player.dash = 15; player.swing++;
      player.iframe = Math.max(player.iframe, 22);
    },
    souffle() {
      if (player.hp >= player.maxHp) { toast("Tu es déjà en pleine forme."); return false; }
      player.hp = Math.min(player.maxHp, player.hp + 1); updateHud();
      burst(player.x, player.y, "heal");
    },
    cri() {
      for (const e of enemies) if (!e.dead && Math.hypot(e.x - player.x, e.y - player.y) < 80) { e.stun = 150; e.ch.st = "idle"; }
      burst(player.x, player.y, "cri"); shake = Math.max(shake, 4);
    },
  };
  function useSkill() {
    const c = R.competences[player.comp];
    if (!c || player.cd > 0 || player.attack > 0 || player.spin > 0 || player.dash > 0) return;
    const fn = EFFETS[c.effet];
    if (!fn || fn(c) === false) return;
    player.cd = c.recharge; player.cdMax = c.recharge;
  }

  // ---------------------------------------------------------------- ennemis
  function attackBoxes() {
    const boxes = [];
    const W = curWeapon();
    if (player.attack > 0) {
      const p = 1 - player.attack / player.atkLen;
      const active = W.forme === "marteau" ? (p > 0.5 && p < 0.78) : (p > 0.15 && p < 0.85);
      if (active) {
        const d = DIRV[player.attackDir];
        if (W.forme === "lance") {
          boxes.push({ x: player.x + d.x * 10, y: player.y + d.y * 10, r: W.portee });
          boxes.push({ x: player.x + d.x * 24, y: player.y + d.y * 24, r: W.portee });
        } else {
          const off = W.forme === "marteau" ? 14 : 11;
          boxes.push({ x: player.x + d.x * off, y: player.y + d.y * off, r: W.portee });
        }
      }
    }
    if (player.spin > 0 && player.spin < 21) boxes.push({ x: player.x, y: player.y, r: 24, round: true });
    if (player.dash > 0) boxes.push({ x: player.x, y: player.y, r: 12, round: true });
    return boxes;
  }

  function hitEnemy(e, b) {
    const W = curWeapon();
    let dmg = weaponDmg();
    if (b.round) { const c = R.competences[player.comp]; dmg = Math.max(1, dmg + ((c && c.degats) || 0) - 1); }
    e.hp -= dmg;
    e.flash = 10;
    let nx, ny;
    if (b.round) { const a = Math.atan2(e.y - player.y, e.x - player.x); nx = Math.cos(a); ny = Math.sin(a); }
    else { const d = DIRV[player.attackDir]; nx = d.x; ny = d.y; }
    const k = W.recul * (e.def.boss ? 0.3 : 1) * (e.ch.st === "dash" ? 0 : 1);
    e.kb.x = nx * k; e.kb.y = ny * k;
    floatText(e.x, e.y - e.r - 6, String(dmg), e.def.boss ? "#ffd27a" : "#fff4d6");
    sparks(e.x - nx * e.r * 0.6, e.y - ny * e.r * 0.6, Math.atan2(ny, nx));
    hitStop = W.forme === "marteau" ? 5 : W.forme === "hache" ? 3.5 : 2.2;
    shake = Math.max(shake, W.forme === "marteau" ? 4 : W.forme === "hache" ? 2.6 : 1.4);
    if (e.hp <= 0) killEnemy(e);
  }

  // comportement « charge » : se met en position, tremble, puis fonce tout droit ; sonné s'il percute un mur
  function chargeAI(e, dx, dy, dist, dt) {
    const c = e.ch;
    c.t -= dt;
    if (c.st === "idle") {
      if (dist > 1) moveEntity(e, (dx / dist) * e.speed * 0.55 * dt, (dy / dist) * e.speed * 0.55 * dt, e.r - 1, e.r - 1);
      if (c.t <= 0 && dist < 130) { c.st = "windup"; c.t = 44; }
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

  function updateEnemies(dt) {
    const boxes = attackBoxes();
    for (const e of enemies) {
      if (e.dead) continue;
      // phases de boss
      const ph = e.def.phases || [];
      for (let i = e.phase + 1; i < ph.length; i++) {
        if (e.hp / e.maxHp > ph[i].sous) break;
        e.phase = i;
        if (ph[i].comportement) { e.comportement = ph[i].comportement; e.ch = { st: "idle", t: 50, vx: 0, vy: 0 }; }
        if (ph[i].vitesse) e.speed = ph[i].vitesse;
        if (ph[i].message) toast(ph[i].message);
        shake = Math.max(shake, 5); burst(e.x, e.y, "rage");
      }
      if (e.flash > 0) e.flash -= dt;
      if (e.stun > 0) e.stun -= dt;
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
      } else {
        let vx = 0, vy = 0;
        if (dist < e.aggro) { vx = dx / dist; vy = dy / dist; e.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"); }
        else {
          if (e.wanderT <= 0) {
            e.wanderT = 40 + Math.random() * 60;
            const a = Math.random() * Math.PI * 2;
            e.wander = Math.random() < 0.4 ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) };
          }
          vx = e.wander.x; vy = e.wander.y;
        }
        moveEntity(e, vx * e.speed * dt, vy * e.speed * dt, e.r - 1, e.r - 1);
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
        player.hp -= e.dmg + (e.ch.st === "dash" ? 1 : 0);
        player.iframe = 50;
        hurtFx = 20;
        shake = Math.max(shake, 3);
        player.kb.x = (-dx / dist) * (e.ch.st === "dash" ? 4 : 1.8); player.kb.y = (-dy / dist) * (e.ch.st === "dash" ? 4 : 1.8);
        if (e.ch.st === "dash") { e.ch.st = "idle"; e.ch.t = 70; }
        updateHud();
        for (let c = Math.max(0, player.hp); c < before; c++) {
          const hh = heartsEl.children[c];
          if (hh) { hh.classList.remove("hit"); void hh.offsetWidth; hh.classList.add("hit"); }
        }
        if (player.hp <= 0) { player.hp = 0; updateHud(); gameOver(); return; }
      }
    }
    enemies = enemies.filter((e) => !e.dead || e.deadT-- > 0);
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true; e.deadT = 10;
    burst(e.x, e.y, e.def.boss ? "bossmort" : e.dessin === "slime" ? "slimemort" : "mort");
    world.kills[e.type] = (world.kills[e.type] || 0) + 1;
    if (e.def.unique) world.flags[e.def.unique] = true;
    for (const it of e.def.butin || []) pickups.push({ kind: "item", item: it, x: e.x, y: e.y, t: 0 });
    const [lo, hi] = e.gold;
    const g = lo + ((Math.random() * (hi - lo + 1)) | 0);
    for (let i = 0; i < g; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.2;
      pickups.push({ kind: "coin", x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 0, vz: 1.6 + Math.random(), t: 0, v: 1 });
    }
    if (Math.random() < 0.22 && player.hp < player.maxHp) pickups.push({ kind: "heart", x: e.x, y: e.y, t: 0 });
    if (e.def.boss) { shake = 9; hitStop = 12; }
    onEnemyKilled(e.type);
    if (e.def.surMort) e.def.surMort(S);
    save();
    if (e.def.xp) gainXp(e.def.xp);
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
        if (p.kind === "coin") { player.gold += p.v || 1; fx.push({ kind: "glint", x: p.x, y: p.y, life: 10, max: 10 }); }
        else if (p.kind === "heart") { player.hp = Math.min(player.maxHp, player.hp + 1); burst(player.x, player.y, "heal"); }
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
  function resize() {
    const r = cv.getBoundingClientRect();
    VIEW_W = 240;
    VIEW_H = Math.max(280, Math.min(470, Math.round(240 * r.height / Math.max(1, r.width))));
    cv.width = Math.round(VIEW_W * DPR);
    cv.height = Math.round(VIEW_H * DPR);
    ctx.imageSmoothingEnabled = true;
    updateCamera(true);
  }
  addEventListener("resize", resize);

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

  function drawTile(c, sx, sy) {
    // positions sous-pixel (pas d'arrondi) — le +1 px de recouvrement évite les coutures entre tuiles
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y, T1 = TILE + 1;
    if (map.floor) {
      ctx.fillStyle = ((sx + sy) & 1) ? COL.floor : COL.floor2;
      ctx.fillRect(X, Y, T1, T1);
      if (((sx * 13 + sy * 7) % 6) === 0) { ctx.fillStyle = "rgba(20,16,12,.35)"; ctx.beginPath(); ctx.ellipse(X + 8, Y + 9, 6, 4, 0, 0, 7); ctx.fill(); }
    } else {
      ctx.fillStyle = ((sx + sy) & 1) ? COL.grass : COL.grass2;
      ctx.fillRect(X, Y, T1, T1);
      const m = (sx * 13 + sy * 7) % 11;
      if (m === 0 || m === 4) { ctx.fillStyle = "rgba(52,64,32,.2)"; ctx.beginPath(); ctx.ellipse(X + 6 + (m & 3), Y + 8, 11, 6, 0, 0, 7); ctx.fill(); }
      else if (m === 7) { ctx.fillStyle = "rgba(150,165,95,.14)"; ctx.beginPath(); ctx.ellipse(X + 9, Y + 7, 9, 5, 0, 0, 7); ctx.fill(); }
      if (c === "." && ((sx * 7 + sy * 11) % 6) === 0) { blade(X + 5, Y + 13, 4, sx + sy, true); blade(X + 10, Y + 14, 5, sx * 2, false); }
    }
    switch (c) {
      case "=":
      case "x":
        ctx.fillStyle = COL.path2; ctx.fillRect(X, Y, T1, T1);
        ctx.fillStyle = COL.path; ctx.fillRect(X, Y + 2, T1, TILE - 5);
        ctx.fillStyle = "rgba(226,196,140,.16)"; ctx.fillRect(X, Y + 5, TILE, 4);
        ctx.fillStyle = COL.pathDark;
        if ((sx + sy) % 3 === 0) { ctx.beginPath(); ctx.arc(X + 4, Y + 6, 1.4, 0, 7); ctx.fill(); }
        if ((sx * 2 + sy) % 4 === 0) { ctx.beginPath(); ctx.arc(X + 11, Y + 11, 1.6, 0, 7); ctx.fill(); }
        if (c === "x") { ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.beginPath(); ctx.ellipse(X + 8, Y + 8, 6, 6, 0, 0, 7); ctx.fill(); }
        break;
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
      case "w": {
        const o = Math.sin((time * 0.04) + (sx + sy)) * 1.6;
        ctx.fillStyle = COL.water; ctx.fillRect(X, Y, T1, T1);
        ctx.fillStyle = COL.water2; ctx.fillRect(X, Y, T1, 4);
        ctx.strokeStyle = "rgba(205,216,207,.4)"; ctx.lineWidth = 1; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(X + 2 + o, Y + 5); ctx.lineTo(X + 8 + o, Y + 5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X + 7 - o, Y + 11); ctx.lineTo(X + 13 - o, Y + 11); ctx.stroke();
        break;
      }
      case "#":
        ctx.fillStyle = COL.wallDark; ctx.fillRect(X, Y, T1, T1);
        ctx.fillStyle = COL.wall; ctx.fillRect(X, Y, T1, TILE - 4);
        ctx.fillStyle = COL.wallTop; ctx.fillRect(X, Y, T1, 3);
        ctx.strokeStyle = "rgba(20,18,14,.22)"; ctx.beginPath(); ctx.moveTo(X + 8, Y + 3); ctx.lineTo(X + 8, Y + TILE); ctx.stroke();
        break;
      case "^":
        if (map.floor) { ctx.fillStyle = COL.floorDark; ctx.fillRect(X, Y, TILE, TILE); }
        ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.beginPath(); ctx.ellipse(X + 8, Y + 8, 6, 6, 0, 0, 7); ctx.fill();
        ctx.save(); ctx.globalCompositeOperation = "screen";
        { const g = ctx.createRadialGradient(X + 8, Y + 8, 0, X + 8, Y + 8, 9); g.addColorStop(0, "rgba(255,180,110,.3)"); g.addColorStop(1, "rgba(255,180,110,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X + 8, Y + 8, 9, 0, 7); ctx.fill(); }
        ctx.restore();
        break;
      case "K":
        ctx.fillStyle = "#242028"; ctx.fillRect(X, Y, T1, T1);
        ctx.fillStyle = "#38343c"; ctx.fillRect(X, Y, T1, TILE - 4);
        ctx.fillStyle = "#4c4850"; ctx.fillRect(X, Y, T1, 2);
        break;
      case "u": // tapis (teinte textile, jamais rouge sang)
        ctx.fillStyle = "#4c5460"; roundRectP(X + 0.5, Y + 0.5, TILE, TILE, 3); ctx.fill();
        ctx.fillStyle = "rgba(224,210,180,.20)";
        ctx.fillRect(X + 2, Y + 2, TILE - 3, 1.2); ctx.fillRect(X + 2, Y + TILE - 3, TILE - 3, 1.2);
        ctx.fillStyle = "rgba(200,140,90,.20)"; ctx.fillRect(X + TILE / 2 - 0.6, Y + 2, 1.2, TILE - 4);
        break;
      case "p": { // potager : sillons de terre + choux et fanes de carottes
        ctx.fillStyle = "#5e4630"; ctx.fillRect(X, Y, T1, T1);
        ctx.fillStyle = "#6f553a";
        ctx.fillRect(X, Y + 2, T1, 4); ctx.fillRect(X, Y + 10, T1, 4);
        ctx.fillStyle = "rgba(40,28,16,.35)"; ctx.fillRect(X, Y + 6, T1, 1); ctx.fillRect(X, Y + 14, T1, 1);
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
        ctx.fillStyle = "rgba(70,52,34,.55)"; ctx.beginPath(); ctx.ellipse(X + 8, Y + 9, 7.5, 5, 0, 0, 7); ctx.fill();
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

  // --------- bâtiment complet (mur crépi + colombages, toit, cheminée qui fume, fenêtres éclairées)
  const ROOFS = {
    bakery:   ["#c39a58", "#7a5626", "#eddaa6"],
    manor:    ["#8a5f7c", "#4a2f45", "#caa9bf"],
    cottage:  ["#b0704a", "#743b28", "#e0b48a"],
    cottage2: ["#9a7050", "#5a3826", "#d6b088"],
    shop:     ["#6f8a6a", "#3e5440", "#b6c9ae"],
  };
  function drawBuilding(b) {
    const X = b.x * TILE - cam.x, Y = b.y * TILE - cam.y;
    const W = b.w * TILE, H = b.h * TILE;
    const tall = b.kind === "manor";
    const roofH = tall ? 21 : 13;
    const [rMid, rDark, rRim] = ROOFS[b.kind] || ROOFS.cottage;

    castShadow(b.x * TILE + W / 2, b.y * TILE + H + 3, W * 0.52, 8);

    // --- corps
    ctx.fillStyle = "#5f4a37";
    roundRectP(X, Y + roofH - 7, W, H - roofH + 8, 3); ctx.fill();
    ctx.fillStyle = lgV(X, Y + roofH, Y + H, "#d0c3a8", "#a4917a");
    roundRectP(X + 1.5, Y + roofH - 5, W - 3, H - roofH + 4, 2); ctx.fill();
    // colombages
    ctx.strokeStyle = "rgba(58,40,26,.45)"; ctx.lineWidth = 1.5;
    for (let i = 1; i < b.w; i++) { ctx.beginPath(); ctx.moveTo(X + i * TILE, Y + roofH - 3); ctx.lineTo(X + i * TILE, Y + H - 1); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(X + 2, Y + H - TILE + 1); ctx.lineTo(X + W - 2, Y + H - TILE + 1); ctx.stroke();

    // --- fenêtres éclairées à l'aube
    const glow = 0.42 + 0.18 * Math.sin(time * 0.05 + b.x);
    const cols = b.w >= 4 ? [0.55, b.w - 1.55] : [b.w / 2 - 0.5];
    for (const wc of cols) {
      const fx = X + wc * TILE + 3, fy = Y + roofH + 3;
      ctx.save(); ctx.globalCompositeOperation = "screen";
      const gg = ctx.createRadialGradient(fx + 4, fy + 4, 0, fx + 4, fy + 4, 13);
      gg.addColorStop(0, "rgba(255,196,110," + glow + ")"); gg.addColorStop(1, "rgba(255,196,110,0)");
      ctx.fillStyle = gg; ctx.fillRect(fx - 7, fy - 7, 22, 22); ctx.restore();
      ctx.fillStyle = "#2f2114"; roundRectP(fx - 1, fy - 1, 10, 11, 2); ctx.fill();
      ctx.fillStyle = "rgba(255,214,150,.92)"; roundRectP(fx, fy, 8, 9, 1.5); ctx.fill();
      ctx.strokeStyle = "rgba(40,28,16,.7)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(fx + 4, fy); ctx.lineTo(fx + 4, fy + 9); ctx.moveTo(fx, fy + 4.5); ctx.lineTo(fx + 8, fy + 4.5); ctx.stroke();
    }

    // --- porte
    const dxp = X + (b.door.x - b.x) * TILE, dyp = Y + H - TILE - 1;
    ctx.fillStyle = "#3a2616";
    ctx.beginPath();
    ctx.moveTo(dxp + 3, dyp + TILE + 1); ctx.lineTo(dxp + 3, dyp + 5);
    ctx.arc(dxp + 8, dyp + 5, 5, Math.PI, 0); ctx.lineTo(dxp + 13, dyp + TILE + 1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#5a3f26"; ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(dxp + 4, dyp + 4 + i * 4); ctx.lineTo(dxp + 12, dyp + 4 + i * 4); ctx.stroke(); }
    ctx.fillStyle = "#e8c878"; ctx.beginPath(); ctx.arc(dxp + 11, dyp + 9, 0.9, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(150,140,120,.5)"; roundRectP(dxp + 1, dyp + TILE, 14, 3, 1); ctx.fill();

    // --- toit
    if (tall) {
      ctx.fillStyle = rDark;
      ctx.beginPath(); ctx.moveTo(X - 5, Y + roofH); ctx.lineTo(X + W / 2, Y - 7); ctx.lineTo(X + W + 5, Y + roofH); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lgV(X, Y - 4, Y + roofH, rRim, rMid);
      ctx.beginPath(); ctx.moveTo(X - 2, Y + roofH - 2); ctx.lineTo(X + W / 2, Y - 3); ctx.lineTo(X + W + 2, Y + roofH - 2); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = rDark; roundRectP(X - 4, Y - 3, W + 8, roofH + 3, 3); ctx.fill();
      ctx.fillStyle = lgV(X, Y - 3, Y + roofH, rRim, rMid); roundRectP(X - 3, Y - 2, W + 6, roofH, 3); ctx.fill();
    }
    ctx.fillStyle = rRim; ctx.fillRect(X - 3, Y - (tall ? 3 : 2), W + 6, 1.6);
    ctx.strokeStyle = "rgba(40,24,16,.16)"; ctx.lineWidth = 1;
    for (let r = 5; r < roofH; r += 4.5) { ctx.beginPath(); ctx.moveTo(X - 2, Y + r); ctx.lineTo(X + W + 2, Y + r); ctx.stroke(); }

    // --- cheminée + fumée
    const chx = X + W - 11, chy = Y + (tall ? 1 : -3);
    ctx.fillStyle = "#544435"; ctx.fillRect(chx, chy, 6, 11);
    ctx.fillStyle = "#6a5848"; ctx.fillRect(chx, chy, 6, 2);
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 4; i++) {
      const t2 = (time * 0.4 + i * 22) % 88;
      const sy = chy - t2 * 0.55, sxx = chx + 3 + Math.sin((t2 + i * 30) * 0.06) * 5;
      const a = Math.max(0, 0.15 * (1 - t2 / 88));
      ctx.fillStyle = "rgba(224,218,208," + a + ")";
      ctx.beginPath(); ctx.arc(sxx, sy, 2.4 + t2 * 0.06, 0, 7); ctx.fill();
    }
    ctx.restore();

    // --- enseigne bois pour l'échoppe / la boulangerie
    if (b.kind === "shop" || b.kind === "bakery") {
      const sgx = dxp + 21, sgy = dyp - 3;
      ctx.strokeStyle = "#3a2a18"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(sgx, dyp - 9); ctx.lineTo(sgx, sgy + 9); ctx.stroke();
      ctx.fillStyle = lgV(sgx, sgy, sgy + 9, "#8a6a3e", "#5c3c22");
      roundRectP(sgx - 10, sgy, 10, 9, 1.5); ctx.fill();
      ctx.fillStyle = b.kind === "shop" ? "#e0b34a" : "#ecd6a2";
      ctx.font = "700 6px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(b.kind === "shop" ? "$" : "P", sgx - 5, sgy + 5);
      ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
    }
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
    // éclair rouge quand on encaisse : 2 pulses, le chevalier reste visible
    const ifr = player.iframe;
    const hurtTint = (ifr > 44 || (ifr <= 39 && ifr > 34));

    const d = player.dir;
    const g = player.gait;                                  // 0..1 (marche enclenchée)
    const idle = g < 0.12;
    const wc = player.anim * 1.25;                          // phase de foulée
    const swing = Math.sin(wc) * g;                         // -1..1 * gait
    const bounce = Math.abs(Math.sin(wc)) * g;              // 0..1 (2 rebonds/cycle)
    const breathe = (idle && player.attack <= 0) ? Math.sin(time * 0.06) : 0;
    const atk = player.attack;
    const dv = DIRV[player.attackDir];

    // coup d'épée : préparation (recul, courte) -> frappe -> suivi
    let atkP = 0, lunge = 0;
    if (atk > 0) {
      atkP = 1 - atk / player.atkLen;
      lunge = atkP < 0.12 ? -atkP * 4
        : atkP < 0.6 ? -0.5 + (atkP - 0.12) / 0.48 * 5
        : 4.5 - (atkP - 0.6) / 0.4 * 3;
    }

    const x = px(player.x) + (atk > 0 ? dv.x * lunge * 0.6 : 0);
    const y = py(player.y) + (atk > 0 ? dv.y * lunge * 0.6 : 0);

    castShadow(player.x, player.y + 5, 9, 4);

    // ---- poussière sous les pieds (un souffle par pas)
    if (g > 0.35 && state === "play") {
      const sign = swing >= 0 ? 1 : -1;
      if (sign !== lastStepSign) {
        lastStepSign = sign;
        const tx = Math.floor(player.x / TILE), ty = Math.floor(player.y / TILE);
        const dirt = map.g[ty] && (map.g[ty][tx] === "=" || map.g[ty][tx] === "x");
        footDust.push({ wx: player.x - 2 + Math.random() * 4, wy: player.y + 5, t: 0, life: 20, dirt: !!dirt });
      }
    }
    for (let i = footDust.length - 1; i >= 0; i--) {
      const p = footDust[i]; p.t++;
      if (p.t >= p.life) { footDust.splice(i, 1); continue; }
      const k = p.t / p.life, r = 1.4 + k * 3.8;
      ctx.fillStyle = (p.dirt ? "rgba(196,174,136," : "rgba(150,166,110,") + (0.3 * (1 - k)) + ")";
      ctx.beginPath(); ctx.ellipse(px(p.wx), py(p.wy) - k * 3, r, r * 0.5, 0, 0, 7); ctx.fill();
    }

    // ---- repère : roulis + léger penché dans la direction
    ctx.save();
    const pvx = x, pvy = y + 6;
    ctx.translate(pvx, pvy);
    const lean = (d === "left" ? -0.05 : d === "right" ? 0.05 : d === "up" ? -0.02 : 0.02) * g;
    ctx.rotate(swing * 0.05 + lean);
    ctx.translate(-pvx, -pvy);

    const bob = idle ? breathe * 0.5 : -bounce * 1.8;
    const yy = y + bob;
    const sideAxis = (d === "left" || d === "right");
    const backX = { left: 1, right: -1, up: 0, down: 0 }[d];
    const backYd = { up: 1, down: -1, left: 0, right: 0 }[d];

    // ---- jambes (grande foulée)
    ctx.fillStyle = "#41372a";
    if (sideAxis) {
      const f = swing * 3.3, b = -swing * 3.3;
      ctx.save(); ctx.translate(x + f, y + 3 - Math.max(0, swing) * 1.6); roundRectP(-1.6, 0, 3.2, 6, 1.4); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(x + b, y + 3 - Math.max(0, -swing) * 1.6); roundRectP(-1.6, 0, 3.2, 6, 1.4); ctx.fill(); ctx.restore();
    } else {
      const l1 = swing * 2.7, l2 = -swing * 2.7;
      ctx.save(); ctx.translate(x - 3 + swing * 0.6, y + 3 + l1); roundRectP(-1.5, 0, 3, 6, 1.4); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(x + 3 + swing * 0.6, y + 3 + l2); roundRectP(-1.5, 0, 3, 6, 1.4); ctx.fill(); ctx.restore();
    }

    // ---- cape qui flotte
    const flow = (g * 3.6) + Math.sin(time * 0.18 + wc) * (0.7 + g * 1.4);
    if (d !== "down" || g > 0.1) {
      ctx.fillStyle = "#7c3d38";
      const cbx = x + backX * flow, cby = yy + 7 + Math.max(0, backYd) * flow;
      ctx.beginPath();
      ctx.moveTo(x - 4, yy - 6);
      ctx.quadraticCurveTo(x - 7 + backX * 2, yy + 1, cbx - 3, cby);
      ctx.lineTo(cbx + 3, cby);
      ctx.quadraticCurveTo(x + 7 + backX * 2, yy + 1, x + 4, yy - 6);
      ctx.closePath(); ctx.fill();
    }

    // ---- torse + plastron
    ctx.fillStyle = lgH(x - 5, x + 5, yy, "#4c72a6", "#33578f", "#22406c");
    roundRectP(x - 5, yy - 6, 10, 11, 3); ctx.fill();
    ctx.fillStyle = COL.woodDark; ctx.fillRect(x - 5, yy + 1, 10, 1.5);
    ctx.fillStyle = lgH(x - 4, x + 4, yy, COL.steelLit, COL.steel, COL.steelDark);
    ctx.beginPath(); ctx.moveTo(x - 4, yy - 6); ctx.lineTo(x + 4, yy - 6); ctx.lineTo(x + 3, yy - 1); ctx.lineTo(x, yy + 1); ctx.lineTo(x - 3, yy - 1); ctx.closePath(); ctx.fill();

    // ---- épaules qui balancent (opposition aux jambes)
    const shR = swing * 1.4;
    orb(x - 5, yy - 6 - shR, 2.4, COL.steelLit, COL.steel, COL.steelDark);
    orb(x + 5, yy - 6 + shR, 2.4, COL.steelLit, COL.steel, COL.steelDark);

    // ---- tête : visage lisible selon la direction du regard
    const hx = x - swing * 0.6;
    const hy = yy - 10.5;
    const HR = 3.7;

    // panache, derrière la tête, penché à l'opposé du regard
    const plLean = d === "left" ? 1.6 : d === "right" ? -1.6 : 0;
    const plx = hx + 1 - backX * g * 2 + Math.sin(time * 0.2 + wc) * (0.7 + g * 1.4) + swing * 1.1 + plLean;
    ctx.fillStyle = lgV(hx, hy - 8, hy - 1, "#c85742", "#7c2f26");
    ctx.beginPath();
    ctx.moveTo(hx - 1.4, hy - 3.4);
    ctx.quadraticCurveTo(plx + 4, hy - 9, plx, hy + 0.5);
    ctx.quadraticCurveTo(hx + 1.3, hy - 1.8, hx - 1.4, hy - 3.4);
    ctx.fill();

    if (d === "up") {
      // dos du heaume : acier plein, gorgerin, aucun visage
      orb(hx, hy - 0.2, HR + 0.2, COL.steelLit, COL.steel, COL.steelDark);
      ctx.strokeStyle = "rgba(40,44,50,.55)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(hx - HR + 0.4, hy - 0.6); ctx.quadraticCurveTo(hx, hy + 0.8, hx + HR - 0.4, hy - 0.6); ctx.stroke();
      ctx.fillStyle = COL.steelLit;
      ctx.beginPath(); ctx.arc(hx - 1.7, hy - 1.7, 0.5, 0, 7); ctx.arc(hx + 1.7, hy - 1.7, 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = "#5a5f66";
      ctx.beginPath(); ctx.ellipse(hx, hy + HR - 0.6, HR - 0.6, 1.7, 0, 0, Math.PI); ctx.fill();
    } else {
      const s2 = d === "left" ? -1 : d === "right" ? 1 : 0;
      // visage (peau)
      orb(hx, hy, HR, "#f5d3a7", COL.skin, "#a97e52");
      // nez qui dépasse (profil)
      if (s2) {
        ctx.fillStyle = "#eabd8b";
        ctx.beginPath();
        ctx.moveTo(hx + s2 * (HR - 1), hy - 0.2);
        ctx.lineTo(hx + s2 * (HR + 1.3), hy + 0.9);
        ctx.lineTo(hx + s2 * (HR - 1), hy + 2);
        ctx.closePath(); ctx.fill();
      }
      // calotte du heaume (haut de la tête seulement -> le visage reste dégagé)
      ctx.fillStyle = lgV(hx, hy - HR, hy, COL.steelLit, COL.steel, COL.steelDark);
      ctx.beginPath();
      ctx.arc(hx, hy, HR, Math.PI, 0);
      ctx.lineTo(hx + HR, hy - 0.4);
      ctx.lineTo(hx - HR, hy - 0.4);
      ctx.closePath(); ctx.fill();
      if (s2) orb(hx - s2 * 1.8, hy + 0.2, HR * 0.78, COL.steelLit, COL.steel, COL.steelDark); // arrière du crâne
      else { ctx.fillStyle = COL.steel; ctx.fillRect(hx - 0.7, hy - 0.5, 1.4, 2.7); } // protège-nez
      // ombre du rebord sur le front
      ctx.fillStyle = "rgba(48,32,16,.3)";
      ctx.fillRect(hx - HR + 0.5, hy - 0.5, HR * 2 - 1, 0.9);
      // yeux
      ctx.fillStyle = "#20140c";
      if (s2) ctx.fillRect(hx + s2 * 1.15 - 0.6, hy + 0.15, 1.2, 1.6);
      else { ctx.fillRect(hx - 2.1, hy + 0.25, 1.2, 1.6); ctx.fillRect(hx + 0.9, hy + 0.25, 1.2, 1.6); }
      // reflets
      ctx.fillStyle = "rgba(255,255,255,.6)";
      if (s2) ctx.fillRect(hx + s2 * 1.15 - 0.5, hy + 0.3, 0.45, 0.45);
      else { ctx.fillRect(hx - 2, hy + 0.4, 0.5, 0.5); ctx.fillRect(hx + 1, hy + 0.4, 0.5, 0.5); }
      // bouche
      ctx.strokeStyle = "rgba(95,55,38,.45)"; ctx.lineWidth = 0.7;
      ctx.beginPath();
      if (s2) { ctx.moveTo(hx + s2 * 0.5, hy + 2.6); ctx.lineTo(hx + s2 * 2, hy + 2.2); }
      else { ctx.moveTo(hx - 1, hy + 2.9); ctx.lineTo(hx + 1, hy + 2.9); }
      ctx.stroke();
    }

    // ---- rim light
    ctx.strokeStyle = "rgba(255,224,165,.5)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x - 1, yy - 2, 7, -2.5, -0.5); ctx.stroke();

    // ---- arme (dessin selon la forme : épée, hache, lance, marteau)
    const W = curWeapon();
    const [cLit, cMid, cDark] = W.couleurs || [COL.steelLit, COL.steel, COL.steelDark];
    const len = W.lame || 12;
    if (player.spin > 0) {
      // tourbillon : la lame fait un tour complet, traînée circulaire
      const k = 1 - player.spin / 24;
      const ang = -Math.PI / 2 + k * Math.PI * 2.2;
      ctx.strokeStyle = "rgba(255,248,224," + (0.5 * Math.sin(k * Math.PI)) + ")";
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(x, yy, len + 3, ang - 2.4, ang); ctx.stroke();
      ctx.save(); ctx.translate(x, yy); ctx.rotate(ang);
      drawWeaponShape(W, len, cLit, cMid, cDark);
      ctx.restore();
    } else if (atk > 0) {
      const baseAng = Math.atan2(dv.y, dv.x);
      const hxp = x + dv.x * 3, hyp = yy + dv.y * 3 - 1;
      if (W.forme === "lance") {
        // estoc : recul, puis la lance jaillit droit devant
        const ext = atkP < 0.2 ? -3 * (atkP / 0.2) : atkP < 0.5 ? -3 + (atkP - 0.2) / 0.3 * 14 : 11 - (atkP - 0.5) / 0.5 * 11;
        if (atkP > 0.25 && atkP < 0.7) {
          ctx.strokeStyle = "rgba(255,248,224,.35)"; ctx.lineWidth = 1.2;
          for (const o of [-3, 3]) { ctx.beginPath(); ctx.moveTo(hxp - dv.y * o, hyp + dv.x * o); ctx.lineTo(hxp + dv.x * (len + ext) - dv.y * o, hyp + dv.y * (len + ext) + dv.x * o); ctx.stroke(); }
        }
        ctx.save(); ctx.translate(hxp + dv.x * (ext - 6), hyp + dv.y * (ext - 6)); ctx.rotate(baseAng);
        drawWeaponShape(W, len, cLit, cMid, cDark);
        ctx.restore();
      } else {
        const heavy = W.forme === "marteau";
        const a0 = heavy ? -3.1 : W.forme === "hache" ? -2.6 : -2.3;
        const a1 = heavy ? 0.25 : W.forme === "hache" ? 1.4 : 1.15;
        // le marteau monte lentement puis s'abat d'un coup
        const e2 = heavy ? (atkP < 0.5 ? 0 : Math.min(1, ((atkP - 0.5) / 0.22) ** 2)) : 0;
        const sweep = heavy
          ? (atkP < 0.5 ? a0 + 0.3 - atkP * 0.6 : a0 + (a1 - a0) * e2)
          : atkP < 0.12 ? a0 - atkP * 1.2
          : atkP < 0.64 ? a0 + (atkP - 0.12) / 0.52 * (a1 - a0)
          : a1 + (atkP - 0.64) * 0.6;
        const trailOn = heavy ? (atkP > 0.5 && atkP < 0.85) : (atkP > 0.14 && atkP < 0.8);
        if (trailOn) {
          const a = heavy ? 0.6 * (1 - (atkP - 0.5) / 0.35) : 0.55 * (1 - Math.abs(atkP - 0.5) * 2);
          ctx.strokeStyle = "rgba(255,248,224," + Math.max(0, a) + ")";
          ctx.lineWidth = heavy ? 4 : W.forme === "hache" ? 3.4 : 2.6;
          ctx.beginPath(); ctx.arc(hxp, hyp, len, baseAng + a0, baseAng + sweep, false); ctx.stroke();
        }
        ctx.save(); ctx.translate(hxp, hyp); ctx.rotate(baseAng + sweep);
        drawWeaponShape(W, len, cLit, cMid, cDark);
        ctx.restore();
      }
    } else {
      // arme portée au repos
      const sb = bounce * 1.4;
      ctx.save();
      const sx2 = (d === "left" ? x - 5 : x + 5);
      ctx.translate(sx2, yy - 2 + sb);
      ctx.rotate(swing * 0.12 + (d === "left" ? 0.16 : -0.16) + Math.PI / 2);
      const carry = W.forme === "lance" ? len * 0.75 : W.forme === "epee" ? 9 : len * 0.7;
      ctx.translate(-3, 0);
      drawWeaponShape(W, carry, cLit, cMid, cDark, true);
      ctx.restore();
    }

    // ---- éclair rouge d'encaissement (par-dessus, translucide -> le perso reste visible)
    if (hurtTint) {
      ctx.fillStyle = "rgba(255,64,50,0.5)";
      roundRectP(x - 6, yy - 8, 12, 17, 5); ctx.fill();
      ctx.beginPath(); ctx.arc(hx, hy - 0.5, HR + 1, 0, 7); ctx.fill();
      ctx.fillRect(x - 5, y + 2, 4, 8); ctx.fillRect(x + 1, y + 2, 4, 8);
    }

    ctx.restore(); // roulis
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

  // arme dessinée le long de l'axe +x, la main du chevalier à l'origine
  function drawWeaponShape(W, len, lit, mid, dark, resting) {
    const gc = W.garde || "#b98f45";
    if (W.forme === "epee") {
      ctx.fillStyle = lgH(0, len, 0, lit, mid, dark);
      ctx.beginPath();
      ctx.moveTo(0, -1.6); ctx.lineTo(len - 2, -1.6); ctx.lineTo(len + 0.5, 0); ctx.lineTo(len - 2, 1.6); ctx.lineTo(0, 1.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(1, -1.2, len - 4, 0.7);
      ctx.fillStyle = gc; roundRectP(-2, -2.6, 3.2, 5.2, 1.2); ctx.fill();
      ctx.fillStyle = "#4a3320"; roundRectP(-5, -1, 3.4, 2, 0.8); ctx.fill();
    } else if (W.forme === "hache") {
      ctx.fillStyle = lgH(-3, len, 0, "#8a6a3e", gc, "#3a2616");
      roundRectP(-3, -1, len + 3, 2, 1); ctx.fill();
      const hx = len - 5;
      ctx.fillStyle = lgV(0, -7, 2, lit, mid, dark);
      ctx.beginPath();
      ctx.moveTo(hx, -1); ctx.lineTo(hx - 1.5, -6.5); ctx.quadraticCurveTo(hx + 3.5, -8.5, hx + 7, -5.5); ctx.lineTo(hx + 4.5, -1); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(hx - 1.2, -6.3); ctx.quadraticCurveTo(hx + 3.5, -8.2, hx + 6.6, -5.6); ctx.stroke();
    } else if (W.forme === "lance") {
      ctx.fillStyle = lgV(0, -1, 1, "#9a7448", gc, "#3a2616");
      roundRectP(-4, -0.9, len, 1.8, 0.8); ctx.fill();
      ctx.fillStyle = lgH(len - 4, len + 6, 0, lit, mid, dark);
      ctx.beginPath(); ctx.moveTo(len - 4, -2.4); ctx.lineTo(len + 6, 0); ctx.lineTo(len - 4, 2.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#7c3d38"; ctx.fillRect(len - 6, -1.6, 2, 3.2);
    } else if (W.forme === "marteau") {
      ctx.fillStyle = lgV(0, -1, 1, "#9a7448", gc, "#3a2616");
      roundRectP(-3, -1, len, 2, 1); ctx.fill();
      ctx.fillStyle = lgH(len - 6, len + 2, 0, lit, mid, dark);
      roundRectP(len - 6, -5, 8, 10, 1.6); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(len - 5, -4.4, 1.4, 8.8);
      ctx.strokeStyle = "rgba(20,16,12,.5)"; ctx.lineWidth = 0.8; ctx.strokeRect(len - 6, -1.2, 8, 2.4);
    }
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
    if (e.dessin === "slime") {
      const wob = Math.sin(time * 0.1 + e.x) * 1.2;
      if (hit) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(x, y, 8, 6.5 - wob * 0.3, 0, 0, 7); ctx.fill(); }
      else {
        const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y + 1, 9);
        g.addColorStop(0, "rgba(160,220,150,.95)"); g.addColorStop(0.55, "rgba(95,175,90,.94)"); g.addColorStop(1, "rgba(45,110,50,.96)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 8, 6.5 - wob * 0.3, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "rgba(30,70,30,.35)"; ctx.beginPath(); ctx.arc(x + 3, y + 2.5, 1.6, 0, 7); ctx.arc(x - 1, y + 3.5, 0.9, 0, 7); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.beginPath(); ctx.ellipse(x - 3, y - 2.5, 2.4, 1.5, -0.5, 0, 7); ctx.fill();
        ctx.strokeStyle = "rgba(255,232,170,.35)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y + 1, 7.4, 0.3, 2.6); ctx.stroke();
      }
      ctx.fillStyle = "#0f2410"; ctx.beginPath(); ctx.arc(x - 2.6, y, 1.1, 0, 7); ctx.arc(x + 2.6, y, 1.1, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x - 3, y - 0.5, 0.5, 0, 7); ctx.fill();
    } else if (e.dessin === "loup") {
      const lit = hit ? "#fff" : "#9a9ea6", mid = hit ? "#fff" : "#6b6f78", dk = hit ? "#fff" : "#43464e";
      const left = e.dir === "left";
      const run = Math.sin(time * 0.35 + e.x) * (Math.hypot(e.kb.x, e.kb.y) > 0.1 ? 0 : 1.6);
      // pattes
      ctx.fillStyle = dk;
      for (const [lx, ph] of [[-5, 0], [-2, Math.PI], [2, 0], [5, Math.PI]]) ctx.fillRect(x + lx - 0.8, y + 3 + Math.sin(time * 0.35 + ph) * 0.8, 1.6, 4);
      // queue
      ctx.strokeStyle = mid; ctx.lineWidth = 2.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x + (left ? 6 : -6), y - 1); ctx.quadraticCurveTo(x + (left ? 10 : -10), y - 4 + run, x + (left ? 12 : -12), y - 1 + run); ctx.stroke();
      ctx.fillStyle = lgV(x, y - 4, y + 5, lit, mid, dk);
      roundRectP(x - 7, y - 4, 14, 9, 4); ctx.fill();
      const hx = left ? x - 7 : x + 3;
      orb(hx + (left ? -1 : 1), y - 3, 3.2, lit, mid, dk);
      ctx.fillStyle = mid;
      ctx.beginPath(); ctx.moveTo(hx + (left ? -2 : 0), y - 6); ctx.lineTo(hx + (left ? 0 : 2), y - 9); ctx.lineTo(hx + (left ? 2 : 4), y - 6); ctx.fill();
      ctx.fillStyle = dk; ctx.beginPath(); ctx.ellipse(hx + (left ? -4.5 : 6.5), y - 2.4, 2, 1.4, 0, 0, 7); ctx.fill();   // museau
      ctx.fillStyle = "rgba(210,214,220,.6)"; ctx.fillRect(x - 5, y + 2, 10, 2);
      ctx.fillStyle = "#f2c14e"; ctx.beginPath(); ctx.arc(hx + (left ? -1 : 3), y - 3.4, 0.9, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,224,165,.4)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y - 1, 7, -2.4, -0.6); ctx.stroke();
    } else if (e.dessin === "brute") {
      const lit = hit ? "#fff" : "#88a55e", mid = hit ? "#fff" : "#5e7a3e", dk = hit ? "#fff" : "#3c5228";
      const br = Math.sin(time * 0.08) * 0.8;
      // cape rouge d'Aldric, en lambeaux
      ctx.fillStyle = hit ? "#fff" : "#7c2f28";
      ctx.beginPath(); ctx.moveTo(x - 10, y - 8);
      for (let i = 0; i <= 6; i++) ctx.lineTo(x - 11 + i * 3.7, y + 8 + ((i & 1) ? 3 : 0) + Math.sin(time * 0.15 + i) * 0.8);
      ctx.lineTo(x + 10, y - 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lgV(x, y - 8, y + 6, lit, mid, dk);
      roundRectP(x - 9, y - 8 + br, 18, 14, 5); ctx.fill();
      orb(x - 8, y - 6 + br, 3.5, lit, mid, dk); orb(x + 8, y - 6 + br, 3.5, lit, mid, dk);
      ctx.fillStyle = "#4a3722"; ctx.fillRect(x - 9, y + 3, 18, 3);
      // cornes + défenses
      ctx.fillStyle = "#e8dcc0";
      ctx.beginPath(); ctx.moveTo(x - 5, y - 8 + br); ctx.lineTo(x - 8, y - 14 + br); ctx.lineTo(x - 3, y - 9 + br); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + 5, y - 8 + br); ctx.lineTo(x + 8, y - 14 + br); ctx.lineTo(x + 3, y - 9 + br); ctx.fill();
      ctx.fillRect(x - 3.5, y - 0.5, 1.4, 2.4); ctx.fillRect(x + 2.1, y - 0.5, 1.4, 2.4);
      const eyeC = e.comportement === "charge" ? "#ff5a3a" : "#1a120a";
      ctx.fillStyle = eyeC; ctx.beginPath(); ctx.arc(x - 3, y - 3 + br, 1.3, 0, 7); ctx.arc(x + 3, y - 3 + br, 1.3, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(255,224,165,.4)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x - 1, y - 3, 10, -2.5, -0.5); ctx.stroke();
    }
    // petite barre de vie (ennemis normaux blessés ; les boss ont la grande barre)
    if (!e.def.boss && e.hp < e.maxHp) {
      ctx.fillStyle = "rgba(0,0,0,.45)"; roundRectP(x - 7, y - e.r - 7, 14, 2.4, 1.2); ctx.fill();
      ctx.fillStyle = "#e0b14a"; roundRectP(x - 7, y - e.r - 7, 14 * Math.max(0, e.hp) / e.maxHp, 2.4, 1.2); ctx.fill();
    }
    // sonné : étoiles qui tournent
    if (e.stun > 0) {
      for (let i = 0; i < 3; i++) {
        const a = time * 0.12 + i * 2.1;
        drawStar(x + Math.cos(a) * 7, y - e.r - 5 + Math.sin(a) * 2.2, 1.8, "#ffe08a");
      }
    }
  }
  function drawStar(x, y, r, c) {
    ctx.fillStyle = c; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i & 1 ? r * 0.4 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }

  // le chevalier de ronces (apparition)
  function drawRonces(n) {
    const x = px(n.x * TILE + TILE / 2), y = py(n.y * TILE + TILE / 2);
    n.def._t = (n.def._t || 0) + 1;
    const a = Math.min(1, n.def._t / 60);
    ctx.save(); ctx.globalAlpha = a;
    castShadow(n.x * TILE + 8, n.y * TILE + 14, 11, 5);
    // corps : branches noueuses
    ctx.lineCap = "round";
    const sway = Math.sin(time * 0.04) * 0.6;
    const bran = (x0, y0, x1, y1, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + sway, (y0 + y1) / 2 - 1, x1, y1); ctx.stroke(); };
    ctx.strokeStyle = "#1c1712";
    bran(x - 3, y + 8, x - 2, y - 8, 3); bran(x + 3, y + 8, x + 2, y - 8, 3);
    bran(x - 2, y - 6, x - 9, y + 2, 2); bran(x + 2, y - 6, x + 10, y - 1, 2);
    bran(x + 10, y - 1, x + 13, y - 6, 1.2); bran(x - 9, y + 2, x - 12, y - 1, 1.2);
    ctx.fillStyle = "#231c15"; roundRectP(x - 5, y - 10, 10, 12, 3); ctx.fill();
    // heaume d'écorce + couronne d'épines
    orb(x, y - 13, 4.6, "#3a2e22", "#241c14", "#120d09");
    ctx.strokeStyle = "#2c241b"; ctx.lineWidth = 1;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(x + i * 1.3, y - 16); ctx.lineTo(x + i * 2, y - 20 - (i & 1) * 2); ctx.stroke(); }
    // épines
    ctx.fillStyle = "#3a2e22";
    for (let i = 0; i < 7; i++) {
      const tx = x - 5 + (i * 37 % 10), ty = y - 9 + (i * 23 % 16);
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + (i & 1 ? 3 : -3), ty - 1.5); ctx.lineTo(tx, ty + 1.5); ctx.fill();
    }
    // yeux-braises
    const fl = 0.75 + 0.25 * Math.sin(time * 0.3);
    ctx.save(); ctx.globalCompositeOperation = "screen";
    const g = ctx.createRadialGradient(x, y - 13, 0, x, y - 13, 10);
    g.addColorStop(0, "rgba(255,140,40," + 0.55 * fl + ")"); g.addColorStop(1, "rgba(255,140,40,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 13, 10, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = "rgba(255,170,60," + fl + ")";
    ctx.beginPath(); ctx.ellipse(x - 1.7, y - 13, 1.1, 0.7, 0, 0, 7); ctx.ellipse(x + 1.7, y - 13, 1.1, 0.7, 0, 0, 7); ctx.fill();
    ctx.restore();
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

    castShadow(wx, wy + 4, 8 * sc, 4 * sc);
    ctx.save();
    ctx.translate(x, y0 + 8); ctx.scale(sc, sc); ctx.translate(-x, -(y0 + 8));
    const y = y0 + (L.vieux ? 1 : 0);
    const stoop = L.vieux ? 1.2 : 0;

    // jambes / robe
    if (L.robe) {
      ctx.fillStyle = lgH(x - 5, x + 5, y, L.bas || "#4a3a2a", shade(L.bas || "#4a3a2a", -0.25));
      ctx.beginPath(); ctx.moveTo(x - 4, y - 1); ctx.lineTo(x + 4, y - 1); ctx.lineTo(x + 5.5, y + 8); ctx.lineTo(x - 5.5, y + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#2e241a"; ctx.fillRect(x - 3, y + 7.5, 2.4, 1.5); ctx.fillRect(x + 0.6, y + 7.5, 2.4, 1.5);
    } else {
      ctx.fillStyle = L.bas || "#41372a";
      roundRectP(x - 3.4, y + 2, 3, 6, 1.2); ctx.fill(); roundRectP(x + 0.4, y + 2, 3, 6, 1.2); ctx.fill();
      ctx.fillStyle = "#2a2018"; ctx.fillRect(x - 3.6, y + 7, 3.4, 1.6); ctx.fillRect(x + 0.2, y + 7, 3.4, 1.6);
    }
    // nattes / cheveux longs derrière le corps
    if (L.coiffure === "long") { ctx.fillStyle = L.cheveux; roundRectP(x - 4.2, y - 12 + stoop, 8.4, 10, 3); ctx.fill(); }
    // torse
    const top = L.haut || "#6b8f6b";
    ctx.fillStyle = lgH(x - 4.5, x + 4.5, y, shade(top, 0.18), top, shade(top, -0.3));
    roundRectP(x - 4.5, y - 6 + breathe * 0.3 + stoop, 9, 9.5, 3); ctx.fill();
    if (L.tablier) {
      ctx.fillStyle = L.tablier; roundRectP(x - 3, y - 3 + stoop, 6, 9, 1.5); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(x - 3, y - 0.5 + stoop, 6, 0.8);
    } else {
      ctx.fillStyle = "rgba(40,28,16,.55)"; ctx.fillRect(x - 4.5, y + 0.8 + stoop, 9, 1.3);   // ceinture
      ctx.fillStyle = "#c9a25a"; ctx.fillRect(x - 0.8, y + 0.7 + stoop, 1.6, 1.5);
    }
    // bras
    const armSw = Math.sin(time * 0.05 + ph) * 0.4;
    ctx.fillStyle = shade(top, -0.12);
    roundRectP(x - 6, y - 5 + stoop + armSw, 2.4, 7, 1.2); ctx.fill();
    ctx.save(); ctx.translate(x + 4.8, y - 4.5 + stoop); ctx.rotate(-busy * 1.6);
    roundRectP(-1.2, 0, 2.4, 7, 1.2); ctx.fill();
    ctx.fillStyle = L.peau || COL.skin; ctx.beginPath(); ctx.arc(0, 7, 1.3, 0, 7); ctx.fill();
    drawProp(L.accessoire, busy);
    ctx.restore();
    ctx.fillStyle = L.peau || COL.skin; ctx.beginPath(); ctx.arc(x - 4.8, y + 2.2 + stoop + armSw, 1.3, 0, 7); ctx.fill();

    // tête
    const hx = x + look * 0.7, hy = y - 10 + breathe * 0.2 + stoop * 1.6;
    orb(hx, hy, 3.4, shade(L.peau || COL.skin, 0.15), L.peau || COL.skin, shade(L.peau || COL.skin, -0.3));
    // cheveux
    ctx.fillStyle = L.cheveux || "#3a2a18";
    const c = L.coiffure || "court";
    if (c === "chauve") {
      ctx.fillRect(hx - 3.4, hy - 1, 1.2, 2.6); ctx.fillRect(hx + 2.2, hy - 1, 1.2, 2.6);
    } else {
      ctx.beginPath(); ctx.arc(hx, hy - 0.4, 3.6, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(hx + 3.6, hy + 0.2); ctx.quadraticCurveTo(hx, hy - 2.4, hx - 3.6, hy + 0.2); ctx.fill();
      if (c === "chignon") { ctx.beginPath(); ctx.arc(hx, hy - 4.2, 1.9, 0, 7); ctx.fill(); }
      if (c === "nattes") {
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx + s * 3.8, hy + 2.4, 1.2, 2.8, s * 0.2, 0, 7); ctx.fill(); }
        ctx.fillStyle = "#e8dcc0"; ctx.fillRect(hx - 4.4, hy + 4.4, 1.4, 1); ctx.fillRect(hx + 3, hy + 4.4, 1.4, 1);
      }
      if (c === "long") { ctx.fillRect(hx - 3.6, hy - 0.4, 1.4, 4.5); ctx.fillRect(hx + 2.2, hy - 0.4, 1.4, 4.5); }
    }
    // barbe
    if (L.barbe) {
      ctx.fillStyle = L.barbe;
      ctx.beginPath(); ctx.moveTo(hx - 3, hy + 0.8); ctx.quadraticCurveTo(hx, hy + (L.vieux ? 7.5 : 5.2), hx + 3, hy + 0.8); ctx.quadraticCurveTo(hx, hy + 2.6, hx - 3, hy + 0.8); ctx.fill();
    }
    // chapeau
    if (L.chapeau === "bonnet") {
      ctx.fillStyle = shade(top, -0.2);
      ctx.beginPath(); ctx.ellipse(hx, hy - 2.6, 4, 2.2, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(hx - 4, hy - 2.8, 8, 1.2);
    }
    // yeux (suivent le regard)
    ctx.fillStyle = "#20140c";
    if (blink) { ctx.fillRect(hx - 2 + look * 0.6, hy + 0.2, 1.2, 0.5); ctx.fillRect(hx + 0.9 + look * 0.6, hy + 0.2, 1.2, 0.5); }
    else { ctx.fillRect(hx - 2 + look * 0.6, hy - 0.4, 1.1, 1.5); ctx.fillRect(hx + 0.9 + look * 0.6, hy - 0.4, 1.1, 1.5); }
    ctx.fillStyle = "rgba(210,110,90,.28)";
    ctx.beginPath(); ctx.arc(hx - 2.2, hy + 1.6, 0.9, 0, 7); ctx.arc(hx + 2.2, hy + 1.6, 0.9, 0, 7); ctx.fill();
    // lumière de bord
    ctx.strokeStyle = "rgba(255,226,170,.35)"; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(hx - 0.6, hy - 0.6, 3.6, -2.6, -1.1); ctx.stroke();
    ctx.restore();

    // marqueur de quête
    const mark = npcMark(n);
    if (mark) {
      const b = Math.sin(time * 0.12) * 1.5;
      const my = y0 - 19 * sc + b;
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
  // objet tenu en main (repère local : la main est en (0, 7))
  function drawProp(kind, busy) {
    if (kind === "baton") {
      ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 1.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0.5, -3); ctx.lineTo(1, 15); ctx.stroke();
      ctx.fillStyle = "#8a6a3e"; ctx.beginPath(); ctx.arc(0.5, -3.5, 1.6, 0, 7); ctx.fill();
    } else if (kind === "hache") {
      ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 1.5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -3); ctx.stroke();
      ctx.fillStyle = lgV(0, -6, 0, "#dfe3e8", "#8b929c");
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(5, -6, 5.5, -1); ctx.lineTo(0, -1); ctx.closePath(); ctx.fill();
    } else if (kind === "rouleau") {
      ctx.fillStyle = "#c9a26a"; roundRectP(-3.5, 6, 7, 2.2, 1); ctx.fill();
      ctx.fillStyle = "#8a6a3e"; ctx.fillRect(-5, 6.6, 1.5, 1); ctx.fillRect(3.5, 6.6, 1.5, 1);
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

  function drawTree(sx, sy) {
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    const sway = Math.sin(time * 0.028 + sx) * 1.4;
    castShadow(sx * TILE + 8, sy * TILE + 15, 15, 6);
    // tronc
    ctx.fillStyle = lgH(X + 5, X + 11, Y, "#7a5a38", COL.trunk, COL.trunkDark);
    ctx.beginPath();
    ctx.moveTo(X + 5, Y + 15); ctx.quadraticCurveTo(X + 6, Y + 7, X + 7 + sway * 0.3, Y + 2);
    ctx.lineTo(X + 10 + sway * 0.3, Y + 2); ctx.quadraticCurveTo(X + 11, Y + 8, X + 12, Y + 15); ctx.closePath(); ctx.fill();
    // canopée
    const cx = X + 8 + sway, cy = Y + 1;
    orb(cx - 5, cy, 7, "#7f9a48", COL.tree, COL.treeDark);
    orb(cx + 5, cy - 1, 6.5, "#7f9a48", COL.tree, COL.treeDark);
    orb(cx, cy - 6, 6, "#8aa552", COL.tree2, COL.treeDark);
    ctx.fillStyle = "rgba(28,42,18,.35)"; ctx.beginPath(); ctx.arc(cx + 4, cy + 3, 4, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(200,222,140,.5)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx - 2, cy - 4, 9, -2.5, -0.4); ctx.stroke();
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
    // margelle
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.68); ctx.translate(-cx, -cy);
    orb(cx, cy, 15, "#bdb49c", COL.stone, COL.stoneDark);
    ctx.fillStyle = "#231f1a"; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 7); ctx.fill();
    ctx.fillStyle = lgV(cx, cy - 8, cy + 10, "#3a372f", "#0e0d0b"); ctx.beginPath(); ctx.arc(cx, cy, 8.5, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(90,150,170,.5)"; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 5, 3, 0, 0, 7); ctx.fill();
    ctx.restore();
    // poteaux + toit
    ctx.fillStyle = lgH(X + 3, X + 7, Y, "#7a5a38", COL.wood, COL.woodDark); ctx.fillRect(X + 3, Y - 6, 4, TILE * 2 - 10);
    ctx.fillStyle = lgH(X + TILE * 2 - 7, X + TILE * 2 - 3, Y, "#7a5a38", COL.wood, COL.woodDark); ctx.fillRect(X + TILE * 2 - 7, Y - 6, 4, TILE * 2 - 10);
    ctx.fillStyle = lgV(cx, Y - 13, Y - 2, COL.roofRim, COL.roof, COL.roofDark);
    ctx.beginPath();
    ctx.moveTo(X - 3, Y - 3); ctx.quadraticCurveTo(cx, Y - 15, X + TILE * 2 + 3, Y - 3);
    ctx.quadraticCurveTo(cx, Y - 7, X - 3, Y - 3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,230,195,.4)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X - 1, Y - 3.5); ctx.quadraticCurveTo(cx, Y - 13, X + TILE * 2 + 1, Y - 3.5); ctx.stroke();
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
    const X = sx * TILE - cam.x, Y = sy * TILE - cam.y;
    castShadow(sx * TILE + 8, sy * TILE + 14, 10, 4);
    ctx.fillStyle = lgV(X, Y + 2, Y + 15, "#e3c77a", "#c9a24e", "#8f6e2e");
    roundRectP(X + 0.5, Y + 2, 15, 13, 4); ctx.fill();
    ctx.strokeStyle = "rgba(120,90,30,.45)"; ctx.lineWidth = 0.7;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(X + 2 + i * 2.3, Y + 4); ctx.lineTo(X + 3 + i * 2.2, Y + 13); ctx.stroke(); }
    ctx.fillStyle = "#7a4a2a"; ctx.fillRect(X + 4, Y + 2, 1.5, 13); ctx.fillRect(X + 10.5, Y + 2, 1.5, 13);
    ctx.strokeStyle = "rgba(255,240,190,.5)"; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(X + 2, Y + 3.5); ctx.lineTo(X + 14, Y + 3.5); ctx.stroke();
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
        }
      }
    if (map.buildings) for (const b of map.buildings) {
      if ((b.x + b.w) * TILE < cam.x - 8 || b.x * TILE > cam.x + VIEW_W + 8) continue;
      list.push({ y: (b.y + b.h) * TILE, d: () => drawBuilding(b) });
      const roofH = b.kind === "manor" ? 21 : 13;
      const cols = b.w >= 4 ? [0.55, b.w - 1.55] : [b.w / 2 - 0.5];
      for (const wc of cols) lights.push({ x: b.x * TILE + wc * TILE + 7 - cam.x, y: b.y * TILE + roofH + 8 - cam.y, r: 34, a: 0.85, warm: "255,196,110" });
    }
    for (const s of map.sol) {
      if (world.ramasse[s.id] || (s.si && !s.si(S))) continue;
      list.push({ y: (s.y + 1) * TILE, d: () => drawGroundItem(s) });
    }
    for (const n of curNpcs) {
      list.push({ y: n.y * TILE + TILE, d: () => drawNpc(n) });
      if (n.def.dessin === "ronces") lights.push({ x: (n.x + 0.5) * TILE - cam.x, y: n.y * TILE - 5 - cam.y, r: 26, a: 0.7, warm: "255,130,40" });
    }
    for (const e of enemies) if (!e.dead) list.push({ y: e.y, d: () => drawEnemy(e) });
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
  function frame(now) {
    let dt = (now - last) / 16.667;
    last = now;
    if (dt > 3) dt = 3;
    update(dt);
    if (state === "title") renderTitle();
    else render();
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
      get script() { return scr && { mode: scr.mode, left: scr.queue.length }; },
      S, newGame, loadGame,
      move(x, y) { input.mx = x; input.my = y; },
      stop() { input.mx = 0; input.my = 0; },
      attack() { input.attack = true; },
      interact() { input.interact = true; },
      skill() { input.skill = true; },
      face(d) { player.dir = d; },
      teleport(id, tx, ty) { enterMap(id, tx, ty); },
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
