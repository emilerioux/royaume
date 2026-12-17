/* Chevalier — mouvement et animation (v18, refait de zéro).

   Le moteur (game.js) garde la main sur les collisions, les dégâts et les entrées ; ce fichier
   décide COMMENT le chevalier bouge et de quoi il a l'air :

   • Mouvement avec élan : il accélère, freine en glissant un peu, et un demi-tour coûte un
     instant. Le joystick est analogique : poussé un peu = il marche, à fond = il court.
   • Cycle de marche / course réaliste : chaque pied reste PLANTÉ au sol pendant l'appui
     (la phase avance avec la distance parcourue, donc les pieds ne glissent jamais), puis se
     lève et passe devant. La course a une phase de vol (les deux pieds en l'air), un rebond
     plus fort, des bras pliés qui pompent, et le corps penché en avant.
   • Corps : rebond (haut au milieu de l'appui en marchant, bas en courant), hanches qui se
     balancent, penché selon l'accélération (en avant pour démarrer, en arrière pour freiner),
     respiration et regard qui traîne au repos ; après un long moment, il plante son épée.
   • L'épée est TENUE dans la main droite : chaque coup est décrit en 3D autour de l'épaule
     (avant / côté / hauteur), puis projeté dans la vue de 3/4 — la lame raccourcit quand
     elle pointe vers toi, passe devant ou derrière le corps selon sa profondeur, et le
     coude se plie tout seul (cinématique inverse dans js/persos.js).
   • Combo de 3 coups : taille → revers → coup final (estoc à l'épée, coup par-dessus la
     tête à la hache et au marteau, trois estocs à la lance). Préparation → frappe →
     accompagnement → retour, comme un vrai geste.
   • Réactions : recul quand il est touché, chute en deux temps à la mort.

   Repère local d'un geste : f = devant, r = côté de la main droite, z = vers le haut. */
(() => {
  "use strict";
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeOut = (t) => 1 - (1 - t) * (1 - t) * (1 - t);
  const easeIn = (t) => t * t;
  const approche = (v, c, k, dt) => v + (c - v) * (1 - Math.exp(-k * dt));
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const lerpAng = (a, b, t) => a + angDiff(a, b) * t;

  // vitesses en px par image (60 images/s)
  const VIT = { lent: 0.32, marche: 0.62, course: 1.22 };
  const SOL = 0.6;                    // écrasement du sol dans la vue de 3/4
  const ANG = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  function etat() {
    return {
      vx: 0, vy: 0, v: 0, faceA: Math.PI / 2, dir: "down", phase: 0, gait: 0, course: 0,
      lean: 0, pvx: 0, pvy: 0, idleT: 0, regard: 0, regardC: 0, regardT: 140, sway: 0,
      hurtT: 99, hurtA: 0, step: 0, atkA: Math.PI / 2, debut: null, trail: [], mortT: -1, mortS: 1,
      dernierBras: null,
    };
  }

  // ------------------------------------------------------------------ direction affichée
  // 4 vues (face, dos, profils) choisies depuis l'angle continu, avec hystérésis
  // (sinon la vue clignote quand on avance pile en diagonale)
  function vueDe(a, prev) {
    if (prev && Math.abs(angDiff(ANG[prev], a)) < Math.PI / 4 + 0.22) return prev;
    let best = "down", bd = 9;
    for (const k in ANG) { const d = Math.abs(angDiff(ANG[k], a)); if (d < bd) { bd = d; best = k; } }
    return best;
  }

  // ------------------------------------------------------------------ mouvement
  // o : { vitesse (multiplicateur), lent (0..1, pendant un coup), bloque }
  // renvoie le déplacement voulu pour cette image (game.js le passe aux collisions)
  function deplacer(an, mx, my, o, dt) {
    const m = Math.min(1, Math.hypot(mx, my));
    let cible = 0;
    if (m > 0.05 && !o.bloque) {
      cible = m < 0.55 ? lerp(VIT.lent, VIT.marche, m / 0.55) : lerp(VIT.marche, VIT.course, (m - 0.55) / 0.45);
      cible *= (o.vitesse || 1) * (o.lent != null ? o.lent : 1);
    }
    const tx = m > 0.05 ? (mx / m) * cible : 0, ty = m > 0.05 ? (my / m) * cible : 0;
    // démarrer : vif ; s'arrêter : petite glissade ; faire demi-tour : un poil plus long
    const dot = an.vx * tx + an.vy * ty;
    const k = cible < 0.01 ? 0.2 : dot < -0.05 ? 0.15 : 0.26;
    an.pvx = an.vx; an.pvy = an.vy;
    an.vx = approche(an.vx, tx, k, dt); an.vy = approche(an.vy, ty, k, dt);
    if (Math.abs(an.vx) < 0.004) an.vx = 0;
    if (Math.abs(an.vy) < 0.004) an.vy = 0;
    return { dx: an.vx * dt, dy: an.vy * dt };
  }
  // une impulsion (fente d'un coup, recul quand on est touché)
  function pousser(an, x, y) { an.vx += x; an.vy += y; }
  // le mur arrête net : on recale la vitesse sur ce qui a vraiment bougé
  function bloquer(an, rdx, rdy, dx, dy, dt) {
    if (Math.abs(dx) > 0.01 && Math.abs(rdx) < Math.abs(dx) * 0.5) an.vx = rdx / dt;
    if (Math.abs(dy) > 0.01 && Math.abs(rdy) < Math.abs(dy) * 0.5) an.vy = rdy / dt;
  }

  // ------------------------------------------------------------------ horloge de l'animation
  // rdx, rdy : déplacement réel de l'image ; o : { viser (angle imposé), occupe, pousse }
  function animer(an, rdx, rdy, dt, o) {
    const dist = Math.hypot(rdx, rdy);
    an.v = approche(an.v, dist / Math.max(dt, 0.001), 0.45, dt);
    const vit = Math.hypot(an.vx, an.vy);
    // orientation : vers la visée (un coup) ou vers là où il va ; on tourne, on ne « saute » pas
    if (o.viser != null) an.faceA = lerpAng(an.faceA, o.viser, 1 - Math.exp(-0.7 * dt));
    else if (vit > 0.1) an.faceA = lerpAng(an.faceA, Math.atan2(an.vy, an.vx), 1 - Math.exp(-0.32 * dt));
    an.dir = vueDe(an.faceA, an.dir);
    // allure : 0 = immobile, 1 = en mouvement ; course : 0 = marche, 1 = course
    an.gait = approche(an.gait, an.v > 0.07 ? 1 : 0, an.v > 0.07 ? 0.3 : 0.2, dt);
    an.course = approche(an.course, clamp((an.v - VIT.marche) / (VIT.course - VIT.marche), 0, 1), 0.14, dt);
    // la phase avance avec la DISTANCE : longueur d'un cycle = 2 × amplitude / part d'appui
    const A = lerp(3.3, 4.6, an.course), duty = lerp(0.6, 0.38, an.course);
    const D = (2 * A) / duty;
    const adv = Math.max(dist, o.pousse && an.gait > 0.5 ? 0.3 * dt : 0);
    if (an.gait > 0.02) an.phase = (an.phase + adv / D) % 1;
    else an.phase = approche(an.phase, an.phase < 0.5 ? 0 : 1, 0.2, dt) % 1;
    // penché : accélération le long du regard + vitesse de course
    const fx = Math.cos(an.faceA), fy = Math.sin(an.faceA);
    const acc = ((an.vx - an.pvx) * fx + (an.vy - an.pvy) * fy) / Math.max(dt, 0.001);
    const cl = an.course * an.gait * 1.3 + clamp(acc * 9, -1.8, 1.4);
    an.lean = approche(an.lean, cl, 0.22, dt);
    // repos : regard qui traîne, poids qui passe d'une jambe à l'autre
    if (an.v < 0.05 && !o.occupe) an.idleT += dt; else an.idleT = 0;
    an.regardT -= dt;
    if (an.regardT <= 0) {
      an.regardT = 90 + Math.random() * 160;
      an.regardC = an.idleT > 60 ? (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5) : 0;
    }
    an.regard = approche(an.regard, an.idleT > 40 ? an.regardC : 0, 0.08, dt);
    an.hurtT += dt;
    if (an.mortT >= 0) an.mortT += dt;
    for (let i = an.trail.length - 1; i >= 0; i--) if ((an.trail[i].age += dt) > 12) an.trail.splice(i, 1);
  }

  // ------------------------------------------------------------------ gestes d'attaque
  // Une clé : main (angle autour de l'épaule th, allonge R, hauteur z) + lame (angle tb, élévation eb).
  const K = (t, th, R, z, tb, eb, e) => ({ t, th, R, z, tb, eb, e });
  const GESTES = {
    // taille et revers : grand arc d'un côté à l'autre, bras tendu loin du corps
    taille: { cles: [K(0.2, 1.75, 4.6, -0.4, 2.55, 0.35, "out"), K(0.42, 0, 6.9, -2.0, 0, -0.04, "in"), K(0.62, -1.7, 5.8, -2.8, -2.4, -0.25, "out")], actif: [0.27, 0.58], fente: 0.7, pied: 2.2 },
    revers: { cles: [K(0.18, -1.8, 4.8, -0.9, -2.6, 0.28, "out"), K(0.4, 0.1, 6.9, -1.9, 0.1, 0, "in"), K(0.6, 1.75, 5.6, -2.5, 2.4, -0.2, "out")], actif: [0.24, 0.56], fente: 0.7, pied: 2 },
    estoc: { cles: [K(0.32, 0.45, -1.2, -1.4, 0.08, 0.05, "out"), K(0.46, 0, 6.9, -1.8, 0, -0.28, "in"), K(0.72, 0, 6.3, -2.1, 0, -0.32, "out")], actif: [0.38, 0.66], fente: 1.9, pied: 3.4 },
    estocG: { cles: [K(0.26, 0.6, 0.2, -1.6, 0.25, 0.05, "out"), K(0.42, 0.18, 6.6, -1.7, 0.18, -0.02, "in"), K(0.64, 0.18, 6, -2, 0.18, -0.06, "out")], actif: [0.32, 0.6], fente: 1.2, pied: 2.6 },
    estocD: { cles: [K(0.26, -0.3, 0.2, -1.6, -0.2, 0.05, "out"), K(0.42, -0.15, 6.6, -1.7, -0.15, -0.02, "in"), K(0.64, -0.15, 6, -2, -0.15, -0.06, "out")], actif: [0.32, 0.6], fente: 1.2, pied: 2.6 },
    dessus: { cles: [K(0.36, 0.25, 0.6, 3.6, 0.1, 2.45, "out"), K(0.52, 0, 5.6, -3.2, 0, -0.95, "in"), K(0.76, 0, 5.2, -3.4, 0, -1.0, "out")], actif: [0.44, 0.7], fente: 1.3, pied: 2.8, deuxMains: true, impact: 0.52 },
  };
  // combo : 3 coups selon la forme de l'arme ; le 3e est plus long et plus fort
  const COMBOS = {
    epee: ["taille", "revers", "estoc"],
    hache: ["taille", "revers", "dessus"],
    marteau: ["taille", "revers", "dessus"],
    lance: ["estocG", "estocD", "estoc"],
  };
  function geste(forme, step) { return GESTES[(COMBOS[forme] || COMBOS.epee)[(step - 1) % 3]]; }
  // durée d'un coup (images) : cadence de l'arme ; le 3e coup prend 40 % de plus
  function duree(cadence, step) { return Math.round(cadence * (step === 3 ? 1.95 : 1.45)); }
  function actif(forme, step, p) { const g = geste(forme, step); return p >= g.actif[0] && p <= g.actif[1]; }

  // ------------------------------------------------------------------ poses du bras armé (hors coup)
  // main : [devant, côté, hauteur] par rapport à l'épaule droite ; lame : angle + élévation
  function porte(an, t, rengaine) {
    const c = an.course * an.gait, g = an.gait;
    const legR = jambe(an, 1).x;                       // le bras droit balance avec la jambe gauche
    const swing = -legR * lerp(0.55, 0.35, c);
    // arme rangée dans le dos (game.js) : bras droit libre, il balance comme le gauche
    if (rengaine) return { main: [swing * 1.3, lerp(0.5, 0.9, c), lerp(-6.2, -3.4, c)], tb: 0, eb: -1.2, repos: 0 };
    const repos = smooth(clamp((an.idleT - 420) / 50, 0, 1));   // ~7 s sans bouger : il plante l'épée
    // au repos : lame le long de la jambe ; en marchant : pointe basse vers l'arrière ;
    // en courant : lame couchée qui traîne derrière, poing qui pompe
    let main = [lerp(lerp(0.9, 1.1, g), 0.6, c) + swing, lerp(0.9, 0.8, c), lerp(-5.7, -4.0, c) + Math.sin(t * 0.05) * 0.15 * (1 - g)];
    let tb = lerp(lerp(0.3, 2.3, g), 2.8, c), eb = lerp(lerp(-1.25, -1.05, g), -0.75, c);
    if (repos > 0) {
      main = [lerp(main[0], 2.6, repos), lerp(main[1], -1.6, repos), lerp(main[2], -3.2, repos)];
      tb = lerpAng(tb, 0, repos); eb = lerp(eb, -1.5, repos);
    }
    return { main, tb, eb, repos };
  }
  function polaire(k) { return { main: [k.R * Math.cos(k.th), k.R * Math.sin(k.th), k.z], tb: k.tb, eb: k.eb }; }
  function melange(a, b, t) {
    return { main: [lerp(a.main[0], b.main[0], t), lerp(a.main[1], b.main[1], t), lerp(a.main[2], b.main[2], t)], tb: lerpAng(a.tb, b.tb, t), eb: lerp(a.eb, b.eb, t) };
  }
  // position du bras pendant un coup (p = 0..1)
  function brasCoup(an, forme, step, p, repos) {
    const G = geste(forme, step), cl = G.cles;
    const depart = an.debut || repos;
    if (p < cl[0].t) {
      const k = cl[0].e === "in" ? easeIn(p / cl[0].t) : easeOut(p / cl[0].t);
      return melange(depart, polaire(cl[0]), k);
    }
    for (let i = 1; i < cl.length; i++) {
      if (p < cl[i].t) {
        const u = (p - cl[i - 1].t) / (cl[i].t - cl[i - 1].t);
        const k = cl[i].e === "in" ? Math.pow(u, 1.6) : easeOut(u);
        return melange(polaire(cl[i - 1]), polaire(cl[i]), k);
      }
    }
    const last = cl[cl.length - 1];
    return melange(polaire(last), repos, smooth((p - last.t) / (1 - last.t)));
  }
  // poids du coup dans la pose (0 au repos, 1 pendant la frappe) — pour les jambes et le penché
  function engagement(forme, step, p) {
    const cl = geste(forme, step).cles;
    if (p < cl[1].t) return smooth(p / cl[1].t);
    const last = cl[cl.length - 1].t;
    return p < last ? 1 : 1 - smooth((p - last) / (1 - last));
  }

  // ------------------------------------------------------------------ jambes
  // i = -1 jambe droite, +1 jambe gauche (repère du chevalier) ; renvoie avance (f) + levée
  function jambe(an, i) {
    const A = lerp(3.3, 4.6, an.course) * an.gait, duty = lerp(0.6, 0.38, an.course);
    const u = (an.phase + (i > 0 ? 0.5 : 0)) % 1;
    let x, lift;
    if (u < duty) { const k = u / duty; x = A * (1 - 2 * k); lift = 0; }
    else {
      const k = (u - duty) / (1 - duty);
      x = -A + 2 * A * smooth(k);
      lift = Math.sin(Math.PI * k) * lerp(1.4, 2.8, an.course) * an.gait;
    }
    return { x, lift };
  }

  // ------------------------------------------------------------------ projection 3/4
  // (f, r, z) dans le repère d'un regard d'angle a → décalage écran
  function proj(v, a) {
    const c = Math.cos(a), s = Math.sin(a);
    const gx = v[0] * c - v[1] * s, gy = v[0] * s + v[1] * c;
    return [gx, gy * SOL - v[2], gy];             // [x écran, y écran, profondeur vers la caméra]
  }
  function lame3(tb, eb) { return [Math.cos(eb) * Math.cos(tb), Math.cos(eb) * Math.sin(tb), Math.sin(eb)]; }
  // bras à deux os en 3D : épaule à l'origine, main H, « pôle » = côté où le coude doit aller
  const BRAS1 = 3.5, BRAS2 = 3.6;
  function bras3(H, pole) {
    let d = Math.hypot(H[0], H[1], H[2]);
    const max = BRAS1 + BRAS2 - 0.05;
    if (d > max) { H = H.map((v) => (v * max) / d); d = max; }
    if (d < 0.6) { H = [0.6, 0, 0]; d = 0.6; }
    const u = H.map((v) => v / d);
    const ca = clamp((BRAS1 * BRAS1 + d * d - BRAS2 * BRAS2) / (2 * BRAS1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const pd = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2];
    let w = [pole[0] - pd * u[0], pole[1] - pd * u[1], pole[2] - pd * u[2]];
    const wl = Math.hypot(w[0], w[1], w[2]) || 1;
    w = w.map((v) => v / wl);
    return { H, E: [BRAS1 * (ca * u[0] + sa * w[0]), BRAS1 * (ca * u[1] + sa * w[1]), BRAS1 * (ca * u[2] + sa * w[2])] };
  }

  // ------------------------------------------------------------------ la pose complète
  // p = player de game.js (attack, atkLen, step, attackA, spin, dash, iframe…), forme = forme de l'arme
  function pose(p, forme, t) {
    const an = p.an;
    const dir = an.dir, s = dir === "left" ? -1 : dir === "right" ? 1 : 0, back = dir === "up";
    const aVue = ANG[dir];
    // côté du corps de chaque main dans le dessin (js/persos.js : i = -1 / +1)
    const iDroite = dir === "down" ? -1 : dir === "up" ? 1 : dir === "right" ? 1 : -1;
    const iGauche = -iDroite;

    // --- jambes : cycle de marche / course
    const jd = jambe(an, -1), jg = jambe(an, 1);
    let pieds = {}, lean = an.lean, bob, sway, tete = [0, 0];
    const c = an.course, g = an.gait;
    const ph = an.phase, duty = lerp(0.6, 0.38, c);
    const bobMarche = -0.55 * Math.cos(2 * TAU * (ph - duty / 2));
    const bobCourse = 1.15 * Math.cos(2 * TAU * (ph - duty / 2)) - 0.4;
    const souffle = Math.sin(t * 0.055);
    bob = lerp(bobMarche, bobCourse, c) * g + souffle * 0.28 * (1 - g);
    sway = -0.45 * Math.cos(TAU * (ph - duty / 2)) * g * (1 - c * 0.5);
    // repos : le poids passe lentement d'une jambe à l'autre
    sway += Math.sin(t * 0.012) * 0.35 * (1 - g);
    const pied3 = (leg, side) => {                       // avance f → écran, selon la vue
      const v = proj([leg.x, 0, 0], aVue);
      return { dx: s ? v[0] : 0, dy: s ? 0 : v[1], lift: leg.lift, side };
    };
    let pd = pied3(jd, -1), pg = pied3(jg, 1);

    // --- bras armé : porté, ou en plein coup
    const repos = porte(an, t, p.rengaine);
    let arm = repos, aCoup = aVue, eng = 0, G = null, pAtk = 0, bouclier = 0, charge = 0;
    if (p.attack > 0 && p.atkLen) {
      pAtk = 1 - p.attack / p.atkLen;
      G = geste(forme, p.step || 1);
      arm = brasCoup(an, forme, p.step || 1, pAtk, repos);
      aCoup = p.attackA;
      eng = engagement(forme, p.step || 1, pAtk);
      // posture de combat : pied gauche devant, pied droit derrière, fente au coup final
      const av = G.pied * eng;
      const st = (x, leg) => ({ x: lerp(leg.x, x, eng), lift: leg.lift * (1 - eng) });
      pd = pied3(st(-av * 0.8, jd), -1); pg = pied3(st(av, jg), 1);
      const cl = G.cles;
      const fente = pAtk < cl[0].t ? -0.6 * (pAtk / cl[0].t) : pAtk < cl[1].t ? lerp(-0.6, 1.6, (pAtk - cl[0].t) / (cl[1].t - cl[0].t)) : 1.6;
      lean = lerp(lean, fente * (G.fente > 1 ? 1.3 : 1), eng);
      bob = lerp(bob, 0.5 + (G.pied > 3 ? 0.7 : 0), eng);
    } else if (p.spin > 0) {
      // tourbillon : la lame fait 2 tours, bras tendu
      const k = 1 - p.spin / 24;
      arm = { main: [5.4 * Math.cos(k * TAU * 1.1), 5.4 * Math.sin(k * TAU * 1.1), -2], tb: k * TAU * 1.1, eb: -0.05 };
      aCoup = aVue; bob = 0.8; eng = 1;
    } else if (p.roul > 0) {
      // roulade : roulé en boule, genoux remontés, bras serrés contre le corps
      lean = 2.4; bob = 2.2;
      arm = { main: [1.2, 1.2, -3.6], tb: Math.PI * 0.75, eb: -0.6 };
      pd = pied3({ x: 1.6, lift: 2.6 }, -1); pg = pied3({ x: 2.4, lift: 2.2 }, 1);
    } else if (p.dash > 0) {
      // ruée : penché à fond, épée tenue en arrière, grande foulée figée
      lean = 2.6; bob = 0.6;
      arm = { main: [-2.2, 1.6, -3.4], tb: Math.PI - 0.35, eb: -0.2 };
      pd = pied3({ x: -4.4, lift: 0.4 }, -1); pg = pied3({ x: 4.2, lift: 1.4 }, 1);
    } else if (p.bash > 0) {
      // coup de bouclier : l'épaule gauche part devant, l'épée reste armée en arrière
      const k = 1 - p.bash / 20;
      bouclier = k < 0.3 ? smooth(k / 0.3) : 1 - smooth((k - 0.3) / 0.7);
      aCoup = p.bashA; eng = bouclier;
      lean = lerp(lean, 2.1, bouclier); bob = lerp(bob, 0.7, bouclier);
      arm = melange(repos, { main: [-1.2, 2.3, -4.4], tb: Math.PI * 0.82, eb: -0.5 }, bouclier);
      const st = (x, leg) => ({ x: lerp(leg.x, x, bouclier), lift: leg.lift * (1 - bouclier) });
      pd = pied3(st(-3.2, jd), -1); pg = pied3(st(3.4, jg), 1);
    } else if (p.charge > 0) {
      // attaque chargée : épée armée en arrière, bas sur les jambes ; prête = elle tremble un peu
      charge = smooth(clamp(p.charge / 14, 0, 1));
      const plein = p.charge >= 36, tr = plein ? Math.sin(t * 0.9) * 0.12 : 0;
      arm = melange(repos, { main: [-1.9, 2.5, -2.4 + tr], tb: Math.PI - 0.5, eb: 0.38 }, charge);
      lean = lerp(lean, -0.4, charge); bob = lerp(bob, 1.0, charge);
      const st = (x, leg) => ({ x: lerp(leg.x, x, charge), lift: leg.lift * (1 - charge * 0.6) });
      pd = pied3(st(-2.6, jd), -1); pg = pied3(st(2.8, jg), 1);
    }
    if (!(p.attack > 0)) an.debut = null;

    // --- bras libre (gauche) : balance avec la jambe droite ; poings qui pompent en courant
    const swingL = -jd.x * lerp(0.75, 0.55, c);
    let libre = [swingL, -lerp(0.4, 0.9, c), lerp(-6.2, -3.4, c)];
    if (eng > 0) {
      if (G && G.deuxMains && pAtk > 0.12) {
        // deux mains sur le manche (hache, marteau)
        const L = lame3(arm.tb, arm.eb);
        libre = [arm.main[0] + L[0] * 1.8, arm.main[1] - 1.6 + L[1] * 1.8, arm.main[2] + L[2] * 1.8];
      } else libre = [lerp(libre[0], -2.2, eng), lerp(libre[1], -2.6, eng), lerp(libre[2], -4, eng)];   // contrepoids
    }
    if (bouclier > 0) libre = [lerp(libre[0], 5.2, bouclier), lerp(libre[1], -1.1, bouclier), lerp(libre[2], -3.4, bouclier)];
    if (p.roul > 0) libre = [2.2, 1.6, -3.4];
    if (charge > 0) libre = [lerp(libre[0], 2.2, charge), lerp(libre[1], -2.8, charge), lerp(libre[2], -4.2, charge)];   // bras gauche tendu devant, pour viser
    if (repos.repos > 0 && eng === 0 && !(p.spin > 0) && !(p.dash > 0)) {
      // épée plantée : main gauche posée sur le pommeau, à côté de la droite
      libre = [lerp(libre[0], 2.5, repos.repos), lerp(libre[1], 1.4, repos.repos), lerp(libre[2], -3.0, repos.repos)];
    }

    // --- coup reçu : recul, buste en arrière, bras écartés
    const h = an.hurtT < 18 ? 1 - smooth(an.hurtT / 18) : 0;
    if (h > 0) {
      lean = lerp(lean, -2.2, h); bob = lerp(bob, 0.8, h);
      tete = [-(s || 0) * 0.6 * h, -0.4 * h];
      libre = [lerp(libre[0], -1.5, h), lerp(libre[1], -3.2, h), lerp(libre[2], -2, h)];
    }
    // --- regard (repos)
    if (an.regard) tete = [tete[0] + (s ? 0 : an.regard * 0.6), tete[1]];

    // --- mort : il tombe à genoux, puis s'effondre
    let chute = 0;
    if (an.mortT >= 0) {
      const k1 = smooth(clamp(an.mortT / 18, 0, 1)), k2 = easeIn(clamp((an.mortT - 24) / 16, 0, 1));
      bob = lerp(bob, 3.4, k1); lean = lerp(lean, 1.6, k1);
      pd = { dx: (s || 0) * 1.2, dy: 0, lift: 0 }; pg = { dx: -(s || 0) * 1.8, dy: s ? 0 : 1.2, lift: 0 };
      libre = [1.5, -1.5, -5.2];
      arm = { main: [2.2, 1.2, -5.4], tb: 0.4, eb: -1.2 };
      chute = k2;
    }

    // --- bras en 3D (coude placé par cinématique inverse, plié vers le bas et l'arrière), puis projetés
    const aMain = eng > 0 || p.spin > 0 ? aCoup : aVue;
    // de dos, une lame un peu baissée disparaîtrait derrière le chevalier : on la relève
    if (eng > 0 && Math.sin(aMain) < -0.4 && arm.eb < 0 && arm.eb > -0.7) arm = { main: arm.main, tb: arm.tb, eb: -arm.eb };
    // vers la caméra (ou dos à elle), une lame tendue droit devant serait vue de face, toute courte :
    // on l'incline vers le sol (ou vers le ciel) pour qu'elle garde sa longueur à l'écran
    if (eng > 0 && !(p.spin > 0)) {
      const v = Math.sin(aMain), f = Math.cos(arm.tb);
      arm = { main: arm.main, tb: arm.tb, eb: arm.eb - 0.65 * v * f * f * eng };
    }
    const bd = bras3(arm.main, [-0.5, 0.7, -1]), bg = bras3(libre, [-0.5, -0.7, -1]);
    arm.main = bd.H;                                   // main ramenée à portée de bras
    const md = proj(bd.H, aMain), me = proj(bd.E, aMain), mg = proj(bg.H, bouclier > 0 ? aCoup : aVue), eg = proj(bg.E, bouclier > 0 ? aCoup : aVue);
    const mains = {};
    mains[iDroite] = [md[0], md[1], me[0], me[1]];
    mains[iGauche] = [mg[0], mg[1], eg[0], eg[1]];
    const pieds2 = {};
    pieds2[iDroite] = pd; pieds2[iGauche] = pg;
    if (!s) { pieds2[iDroite] = pd; pieds2[iGauche] = pg; }

    // --- la lame à l'écran : direction, raccourci, devant ou derrière le corps
    const L3 = lame3(arm.tb, arm.eb);
    const lp = proj(L3, aMain);
    const len2 = Math.hypot(lp[0], lp[1]);
    const milieu = proj([arm.main[0] + L3[0] * 5, arm.main[1] + L3[1] * 5, 0], aMain);
    const prof = milieu[2] + (dir === "up" ? -1.5 : 0);
    // en vue de profil, la main droite est du côté caméra quand il regarde à droite
    let devant = s ? (dir === "right" ? prof > -2.2 : prof > 2.2) : dir === "up" ? prof > 1.2 : prof > -2.4;
    // pendant la frappe, la lame passe DEVANT lui (sauf de dos) : sinon elle disparaît en plein coup
    if (G && dir !== "up" && pAtk >= G.cles[0].t && pAtk <= G.cles[G.cles.length - 1].t + 0.08) devant = true;

    return {
      dir,
      persos: {
        dir, w: an.phase * TAU, gait: g, breathe: souffle * (1 - g), t,
        flow: g * (2.2 + c * 2) + Math.sin(t * 0.18) * (0.7 + g),
        rig: { bob, sway, lean, tete, pieds: pieds2, mains },
      },
      arme: { main: iDroite, ang: Math.atan2(lp[1], lp[0]), court: clamp(len2, 0.3, 1), devant, actif: G ? actif(forme, p.step || 1, pAtk) : false, p: pAtk, G },
      chute, chuteS: an.mortS, bouclier, charge,
    };
  }

  // à appeler au début de chaque coup : mémorise la pose de départ (pour enchaîner sans saccade)
  function nouveauCoup(p, forme, t) {
    const an = p.an;
    if (p.attack > 0 && p.atkLen) an.debut = brasCoup(an, forme, p.step || 1, 1 - p.attack / p.atkLen, porte(an, t));
    // arme dans le dos : le coup part de l'épaule (il dégaine en frappant)
    else if (p.rengaine) an.debut = { main: [-1.2, 1.6, -0.6], tb: Math.PI * 0.9, eb: 1.1 };
    else an.debut = porte(an, t);
  }

  window.Chevalier = { etat, deplacer, pousser, bloquer, animer, pose, nouveauCoup, geste, duree, actif, vueDe, VIT, ANG };
})();
