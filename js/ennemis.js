/* Ennemis — slime, loup, brute de la grotte, chevalier de ronces.

   Même style que js/persos.js : formes anguleuses et musclées, membres en polygones
   (Persos.membre), ombres et reflets en transparence (OMBRE / REFLET) pour que la palette
   (js/palette.js) ne pousse pas les teintes vers une couleur étrangère, et contour sombre
   obtenu en recopiant la silhouette décalée tout autour.

   Les couleurs de base sont prises directement dans NA16 (aucun dégradé entre deux teintes).
   Lumière en haut à gauche. De profil, le dessin est fait vers la droite puis retourné.

   Animations (purement visuelles, le moteur ne change pas) :
     - marche / galop / bonds calés sur le déplacement réel de l'ennemi ;
     - respiration, queue, grognement au repos ;
     - ATTAQUE quand le chevalier est à portée : préparation → coup → retour.
       slime : il s'écrase puis bondit gueule ouverte · loup : morsure en avant, pattes griffues
       brute : massue levée au-dessus de la tête puis abattue (onde de choc au sol).

   Ennemis.dessiner(ctx, x, y, e, o) : e = ennemi de game.js (dessin, dir, comportement, ch…),
     o = { t: temps, dpr, hit: éclair blanc, menace: le joueur est repéré,
           dist / dx / dy : distance et direction (unitaire) vers le joueur }.
     (x, y) = centre de l'ennemi à l'écran. Renvoie le y écran du haut de la tête.
   Ennemis.ronces(ctx, x, y, o) : le chevalier de ronces, pieds en (x, y) ; o.alpha pour l'apparition. */
(() => {
  "use strict";
  const { membre, poly, OMBRE, REFLET, TRAIT } = Persos;

  // NA16
  const NOIR = "#1f0e1c", PRUNE = "#3e2137", MAUVE = "#584563", GRIS = "#8c8fae",
    BRUN = "#9a6348", CREME = "#f5edba", LIME = "#c0c741",
    OLIVE = "#647d34", ORANGE = "#e4943a", ROUGE = "#9d303b", ROSE = "#d26471",
    SAPIN = "#17434b";
  const LOIN = "rgba(31,14,28,.3)";          // assombrit un membre du côté éloigné
  const BLANC = "rgba(255,250,225,.8)";      // éclat (reflet spéculaire)

  // ---------------------------------------------------------------- petites formes
  function trait(g, col, w, pts) {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  }
  function mem(g, a, b, wa, wm, wb, col, k, far) {
    membre(g, a[0], a[1], b[0], b[1], wa, wm, wb, col, k);
    if (far) membre(g, a[0], a[1], b[0], b[1], wa, wm, wb, LOIN, k);
  }
  // épine : petit triangle qui part de (x, y) dans la direction a
  function epine(g, x, y, a, l, w, col) {
    const ux = Math.cos(a), uy = Math.sin(a), nx = -uy * w, ny = ux * w;
    poly(g, col || BRUN, [[x + nx, y + ny], [x + ux * l, y + uy * l], [x - nx, y - ny]]);
    poly(g, "rgba(245,237,186,.55)", [[x + ux * l * 0.6, y + uy * l * 0.6], [x + ux * l, y + uy * l], [x + ux * l * 0.6 - nx * 0.4, y + uy * l * 0.6 - ny * 0.4]]);
  }
  // croc : triangle crème, pointe vers (dx, dy)
  function croc(g, x, y, l, w, dy) { poly(g, CREME, [[x - w, y], [x + w, y], [x, y + l * dy]]); }
  // bord déchiqueté (cape, pagne) : points de x0 à x1 autour de y, dents alternées
  function dents(x0, x1, y, n, h, t, ph) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n;
      pts.push([x + Math.sin(t * 0.13 + i * 1.7 + ph) * 0.5, y + ((i & 1) ? h : 0) + Math.sin(t * 0.09 + i) * 0.4]);
    }
    return pts;
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const doux = (t) => t * t * (3 - 2 * t);
  const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const tourne = (p, c, a) => { const s = Math.sin(a), co = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * co - y * s, c[1] + x * s + y * co]; };

  // ---------------------------------------------------------------- rendu avec contour
  const OX = 40, OY = 58, SW = 80, SH = 70;
  const spr = document.createElement("canvas"), sil = document.createElement("canvas");
  const sg = spr.getContext("2d"), lg = sil.getContext("2d");
  if (window.Palette) { Palette.brancher(sg); Palette.brancher(lg); }
  let dprCur = 0;
  const OFFS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]];

  // peindre(g) dessine avec les pieds en (0, 0) et renvoie le y (local) du haut de la tête
  function rendu(ctx, x, y, dpr, o, peindre) {
    if (dpr !== dprCur) {
      dprCur = dpr;
      spr.width = sil.width = Math.ceil(SW * dpr); spr.height = sil.height = Math.ceil(SH * dpr);
    }
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, spr.width, spr.height);
    sg.setTransform(dpr, 0, 0, dpr, OX * dpr, OY * dpr);
    const haut = peindre(sg);
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = "source-over";
    lg.clearRect(0, 0, sil.width, sil.height); lg.drawImage(spr, 0, 0);
    lg.globalCompositeOperation = "source-in"; lg.fillStyle = NOIR; lg.fillRect(0, 0, sil.width, sil.height);
    lg.globalCompositeOperation = "source-over";
    const t = o.epais || 0.45, a0 = o.alpha === undefined ? 1 : o.alpha;
    ctx.save();
    ctx.globalAlpha = a0 * 0.85;
    for (const [ox, oy] of OFFS) ctx.drawImage(sil, x - OX + ox * t, y - OY + oy * t, SW, SH);
    ctx.globalAlpha = a0;
    ctx.drawImage(spr, x - OX, y - OY, SW, SH);
    if (o.hit) { // touché : la silhouette entière vire au blanc
      lg.globalCompositeOperation = "source-in"; lg.fillStyle = "#ffffff"; lg.fillRect(0, 0, sil.width, sil.height);
      lg.globalCompositeOperation = "source-over";
      ctx.globalAlpha = a0 * 0.85; ctx.drawImage(sil, x - OX, y - OY, SW, SH);
    }
    ctx.restore();
    return y + haut;
  }

  // lueur additive (yeux, braises) dessinée par-dessus le sprite
  function lueur(ctx, x, y, r, rgb, a) {
    ctx.save(); ctx.globalCompositeOperation = "screen";
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(" + rgb + "," + a + ")"); gr.addColorStop(1, "rgba(" + rgb + ",0)");
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
  }

  // ---------------------------------------------------------------- état d'animation
  // mouvement réel de l'ennemi → foulée (g 0..1) et phase de marche, sans toucher au moteur
  function suivre(e, T) {
    let m = e._anim;
    if (!m) m = e._anim = { x: e.x, y: e.y, t: T, ph: (e.x * 0.37 + e.y * 0.11) % 6.28, g: 0, atk: 0, atkD: 1, cd: 20, ax: 0, ay: 1 };
    const dt = T - m.t;
    m.dt = dt > 0 && dt < 30 ? dt : 0;
    if (m.dt) {
      const v = Math.min(1, Math.hypot(e.x - m.x, e.y - m.y) / dt / 0.35);
      m.g += (v - m.g) * Math.min(1, dt * 0.18);
      m.ph += dt * (0.05 + m.g * 0.3);
    } else if (dt >= 30) m.g = 0;
    m.x = e.x; m.y = e.y; m.t = T;
    return m;
  }
  // attaque : se déclenche quand le joueur est à portée, puis temps de recharge
  function attaque(e, m, o, portee, duree) {
    if (m.atk > 0) m.atk = Math.max(0, m.atk - m.dt);
    else {
      if (m.cd > 0) m.cd -= m.dt;
      const kb = e.kb ? Math.abs(e.kb.x) + Math.abs(e.kb.y) : 0;
      const charge = e.ch && (e.ch.st === "windup" || e.ch.st === "dash");
      if (!(e.stun > 0) && !charge && kb < 0.3 && o.dist !== undefined && o.dist < portee && m.cd <= 0) {
        m.atk = m.atkD = duree; m.cd = 26 + Math.random() * 40; m.ax = o.dx || 0; m.ay = o.dy || 0;
      }
    }
    m.c = courbe(m.atk > 0 ? 1 - m.atk / m.atkD : 0);
    return m.c;
  }
  // progression d'un coup → recul (av < 0), élan (av = 1), préparation et frappe (0..1)
  function courbe(p) {
    if (p <= 0) return { av: 0, prep: 0, coup: 0, p: 0 };
    if (p < 0.4) { const t = p / 0.4; return { av: -0.3 * Math.sin(t * Math.PI / 2), prep: doux(t), coup: 0, p }; }
    if (p < 0.55) { const t = (p - 0.4) / 0.15; return { av: -0.3 + 1.3 * t, prep: 1 - t, coup: t, p }; }
    if (p < 0.75) return { av: 1, prep: 0, coup: 1, p };
    const t = (p - 0.75) / 0.25; return { av: 1 - doux(t), prep: 0, coup: 1 - doux(t), p };
  }
  const cote = (d) => (d === "left" ? -1 : d === "right" ? 1 : 0);

  // ================================================================= SLIME
  // Goutte à facettes hérissée, sourcils froncés, yeux de braise, gueule pleine de crocs.
  // Il avance par petits bonds ; pour attaquer il s'écrase puis bondit sur toi.
  function slime(g, e, o) {
    const T = o.t, m = e._anim, c = m.c;
    const sq = Math.sin(T * 0.1 + m.ph);
    const hop = Math.abs(Math.sin(m.ph * 1.15)) * m.g;           // bonds en se déplaçant
    const saut = c.coup * (1 - Math.max(0, c.p - 0.6) * 2.2);    // en l'air pendant le coup
    const lift = hop * 2.4 + Math.max(0, saut) * 6;
    // écrasé avant le saut, étiré en l'air, aplati quand on le frappe
    const ecrase = c.prep * 0.32 + (o.hit ? 0.16 : 0) - Math.max(0, saut) * 0.25 - hop * 0.1;
    const w = (6.6 + sq * 0.45) * (1 + ecrase * 0.7), h = (8.4 - sq * 0.65) * (1 - ecrase);
    const y0 = -lift;
    const tip = [w * 0.16 + Math.sin(T * 0.07 + m.ph) * 0.6, y0 - h - 1.9 + sq * 0.3];
    const P = [
      [-w * 0.94, y0], [-w, y0 - h * 0.2], [-w * 0.86, y0 - h * 0.56], [-w * 0.62, y0 - h * 0.78], [-w * 0.72, y0 - h - 0.6], [-w * 0.36, y0 - h * 0.9],
      [-w * 0.08, y0 - h], tip, [w * 0.42, y0 - h * 0.9], [w * 0.56, y0 - h - 0.4], [w * 0.66, y0 - h * 0.74],
      [w * 0.84, y0 - h * 0.6], [w, y0 - h * 0.2], [w * 0.94, y0],
    ];
    // flaque qui coule à la base (restée au sol pendant le bond)
    if (lift < 1) { poly(g, OLIVE, [[-w * 0.9, -0.8], [-w - 1.5, 0.3], [-w * 0.3, 0.4]]); poly(g, OLIVE, [[w * 0.5, -0.8], [w + 1.2, 0.2], [w * 0.1, 0.4]]); }
    else poly(g, OLIVE, [[-w * 0.3, y0 - 0.2], [w * 0.3, y0 - 0.2], [w * 0.05, y0 + 1.6 + lift * 0.15]]);   // goutte qui pend
    poly(g, OLIVE, P);
    poly(g, REFLET, [P[1], P[2], P[3], P[5], P[6], [-w * 0.05, y0 - h * 0.58], [-w * 0.58, y0 - h * 0.26]]);
    poly(g, "rgba(192,199,65,.6)", [P[5], P[6], tip, [w * 0.2, y0 - h * 0.74], [-w * 0.3, y0 - h * 0.66]]);
    poly(g, "rgba(192,199,65,.45)", [P[3], P[4], P[5]]);
    poly(g, OMBRE, [P[8], P[9], P[10], P[11], P[12], P[13], [-w * 0.1, y0], [w * 0.34, y0 - h * 0.3], [w * 0.32, y0 - h * 0.68]]);
    poly(g, "rgba(31,14,28,.22)", [P[0], P[1], [-w * 0.5, y0 - h * 0.12], [w * 0.5, y0 - h * 0.12], P[12], P[13]]);
    // noyau (un vieux os avalé) et bulles vus à travers la gelée
    poly(g, "rgba(31,14,28,.22)", [[w * 0.28, y0 - h * 0.52], [w * 0.56, y0 - h * 0.36], [w * 0.4, y0 - h * 0.12], [w * 0.12, y0 - h * 0.28]]);
    trait(g, "rgba(245,237,186,.35)", 0.5, [[w * 0.22, y0 - h * 0.42], [w * 0.5, y0 - h * 0.24]]);
    g.fillStyle = "rgba(245,237,186,.45)";
    g.fillRect(w * 0.5, y0 - h * 0.56, 0.7, 0.7); g.fillRect(-w * 0.2, y0 - h * 0.2, 0.5, 0.5); g.fillRect(w * 0.2, y0 - h * 0.84, 0.45, 0.45);
    poly(g, BLANC, [[-w * 0.66, y0 - h * 0.58], [-w * 0.46, y0 - h * 0.8], [-w * 0.32, y0 - h * 0.76], [-w * 0.52, y0 - h * 0.54]]);
    if (e.dir === "up") return y0 - h - 2.4;
    // visage : sourcils en V, yeux de braise, gueule à crocs (grande ouverte quand il bondit)
    const fx = cote(e.dir) * 1.7, ey = y0 - h * 0.48;
    const blink = !o.menace && ((T + m.ph * 50) % 220) < 6;
    for (const i of [-1, 1]) {
      const ex = fx + i * 2.3;
      trait(g, NOIR, 0.8, [[ex + i * 1.5, ey - 2.1], [ex - i * 1.3, ey - 0.7]]);
      if (blink) { g.fillStyle = NOIR; g.fillRect(ex - 1, ey + 0.2, 2, 0.5); continue; }
      poly(g, NOIR, [[ex + i * 1.15, ey - 1.15], [ex - i * 1.15, ey - 0.1], [ex - i * 0.95, ey + 1], [ex + i * 0.95, ey + 1]]);
      g.fillStyle = ORANGE; g.fillRect(ex - i * 0.25 - 0.4, ey - 0.05, 0.8, 0.8);
      g.fillStyle = CREME; g.fillRect(ex - i * 0.25 - 0.15, ey + 0.1, 0.3, 0.3);
    }
    const j = Math.max(o.menace ? 0.3 + Math.sin(T * 0.8) * 0.05 : 0.12, c.coup, c.prep * 0.4);
    const my = y0 - h * 0.2 - j * 0.6, mb = my + 0.6 + j * 2.4;
    poly(g, NOIR, [[fx - 2.7, my - 0.3], [fx, my + 0.2], [fx + 2.7, my - 0.3], [fx + 1.9, mb], [fx - 1.9, mb]]);
    if (j > 0.25) poly(g, "rgba(210,100,113,.6)", [[fx - 1.2, mb - 0.2], [fx + 1.2, mb - 0.2], [fx, mb - 0.2 - j * 0.9]]);   // langue
    for (const [x, l] of [[-1.9, 1.2], [-0.7, 0.8], [0.7, 0.8], [1.9, 1.2]]) croc(g, fx + x, my - 0.1, Math.min(l, 0.5 + j * 1.2), 0.38, 1);
    if (j > 0.35) for (const x of [-1.2, 1.2]) croc(g, fx + x, mb, 0.8, 0.32, -1);
    return y0 - h - 2.4;
  }

  // ================================================================= LOUP
  // Loup noir-violet, crinière hérissée, yeux de braise, babines retroussées en permanence.
  // Attaque : il recule, puis plonge en avant mâchoire grande ouverte, pattes griffues tendues.
  const POIL = MAUVE, POIL2 = PRUNE, CRIN = PRUNE, CLAIR = "rgba(140,143,174,.55)";

  function loupProfil(g, e, o) {
    const T = o.t, m = e._anim, k = m.g, ph = m.ph, c = m.c;
    const by = -Math.abs(Math.sin(ph)) * 0.8 * k + Math.sin(T * 0.07 + ph) * 0.15 * (1 - k) + c.prep * 0.9 - c.coup * 0.6;
    const B = (pts) => pts.map((p) => [p[0], p[1] + by]);
    const patte = (avant, off, far) => {
      const a = ph + off, sw = Math.sin(a) * k, lift = Math.max(0, -Math.cos(a)) * 1.7 * k;
      const col = far ? POIL2 : POIL;
      if (avant) {
        const reach = c.coup * 3.4 - c.prep * 1, up = c.coup * 2.2;
        const S = [4.6, -6.6 + by], px = 5 + sw * 3.2 + reach;
        const el = [4.4 + sw * 0.6 + reach * 0.4, -3.7 - lift * 0.5 + by * 0.5 - up * 0.6], wr = [px + 0.3 + lift * 0.4, -1.4 - lift - up];
        mem(g, S, el, 1.9, 2, 1.05, col, 0.4, false);
        mem(g, el, wr, 0.95, 0.85, 0.7, col, 0.3, false);
        const fy = -lift - up;
        poly(g, col, [[wr[0] - 0.8, wr[1]], [wr[0] + 0.7, wr[1]], [px + 1.6, fy], [px - 0.8, fy]]);
        for (const d of [0.2, 0.9]) poly(g, CREME, [[px + d, fy - 0.3], [px + d + 0.4, fy - 0.3], [px + d + 0.9, fy + 0.4]]);   // griffes
      } else {
        const H = [-5.4, -6.4 + by], px = -5.6 + sw * 3.4 - c.prep * 1.2;
        const kn = [-4 + sw * 1.2, -4 - lift * 0.3 + by * 0.6], hk = [px - 1.3, -2.4 - lift];
        mem(g, H, kn, 2.4, 2.5, 1.2, col, 0.42, false);
        mem(g, kn, hk, 1.1, 1, 0.65, col, 0.4, false);
        mem(g, hk, [px, -0.9 - lift], 0.65, 0.65, 0.6, col, 0.5, false);
        poly(g, col, [[px - 0.8, -1.2 - lift], [px + 0.6, -1.2 - lift], [px + 1.5, -lift], [px - 0.8, -lift]]);
      }
    };
    patte(false, Math.PI * 1.25, true); patte(true, Math.PI * 0.3, true);
    // queue : basse et raide quand il menace, en arrière quand il court
    const wv = Math.sin(T * 0.09 + ph) * (0.6 + k * 0.6) * (o.menace ? 0.4 : 1);
    const tx = -10.6 - k * 2.6, ty = -3.4 - k * 4 + wv + (o.menace ? -1.4 : 0);
    const queue = [[-7.4, -8.6 + by], [-9.8, -9 + by + wv * 0.3], [-10.4, -8 + by], [tx, ty], [-9.6, -5.8 + by + wv * 0.4], [-7.8, -6.4 + by]];
    poly(g, POIL, queue); poly(g, OMBRE, [queue[3], queue[4], queue[5], [-8.6, -7.2 + by]]);
    poly(g, CRIN, [[-8, -8.6 + by], [-9.8, -9 + by + wv * 0.3], [-10.4, -8 + by], [-9, -7.6 + by]]);
    poly(g, "rgba(140,143,174,.7)", [[tx, ty], [tx + 1.6, ty - 0.6 + k * 0.3], [tx + 1.3, ty + 0.9]]);
    // oreille du fond
    const hb = Math.sin(ph * 2) * 0.35 * k + (o.menace ? 0 : Math.sin(T * 0.03 + ph) * 0.3);
    const hx = c.coup * 1.4 - c.prep * 0.6, hy = by + hb + c.prep * 0.8 - c.coup * 0.5;
    const H = (pts) => pts.map((p) => [p[0] + hx, p[1] + hy]);
    poly(g, POIL2, H([[6.2, -12], [6, -14.8], [7.6, -12.4]]));
    // corps : poitrail profond, ventre rentré, croupe
    const corps = B([[-8.3, -7.6], [-6.4, -9], [-1.5, -8.6], [2.6, -9.7], [5.4, -10.8], [7.3, -9.5], [7.6, -6.8], [6.3, -4.2],
      [3.4, -4.7], [0, -5.7], [-3.4, -5.5], [-6.6, -4.6], [-8.5, -5.8]]);
    poly(g, POIL, corps);
    poly(g, REFLET, B([[-8.3, -7.6], [-6.4, -9], [-1.5, -8.6], [2.6, -9.7], [5.4, -10.8], [5.6, -9.2], [2.4, -8.1], [-1.5, -7.5], [-6.2, -7.7]]));
    poly(g, OMBRE, B([[7.6, -6.8], [6.3, -4.2], [3.4, -4.7], [0, -5.7], [-3.4, -5.5], [-6.6, -4.6], [-8.5, -5.8], [-6, -6.3], [-2, -6.7], [2.5, -6.1], [5.6, -6.4]]));
    trait(g, TRAIT, 0.45, B([[-0.8, -7.2], [0.4, -5.9]])); trait(g, TRAIT, 0.45, B([[1.2, -7.4], [2.4, -6]]));   // côtes
    patte(false, 0, false); patte(true, Math.PI * 1.05, false);
    poly(g, REFLET, B([[-7.6, -7.4], [-5.2, -7.8], [-3.8, -6.2], [-6.2, -5.6]]));
    // crinière hérissée (encore plus quand il menace)
    const hz = o.menace ? 1.5 : 1;
    const crete = [[-4.2, -8.7], [-2.8, -8.7 - 1.2 * hz], [-1.8, -8.9], [-0.2, -8.9 - 1.5 * hz], [0.9, -9.3], [2.3, -9.3 - 1.7 * hz], [3.3, -9.9],
      [4.5, -9.9 - 1.9 * hz], [5.5, -10.7], [6.6, -10.7 - 1.4 * hz], [7.2, -9.6], [5, -8.6], [2, -8.3], [-1.5, -8]];
    poly(g, CRIN, B(crete));
    poly(g, CLAIR, B([[7.3, -9.2], [7.7, -6.8], [6.4, -4.5], [6.1, -5.8], [5.2, -5.3], [5.8, -7.2], [5, -7.6]]));   // collerette
    // tête : crâne + mâchoire inférieure qui s'ouvre (grognement, morsure)
    const j = Math.max(o.menace ? 0.22 + Math.sin(T * 0.9) * 0.04 : 0.06, c.coup, c.prep * 0.3);
    const piv = [9.2, -8.5], ang = j * 0.6;
    const machoire = H([[8.8, -8.6], [12.5, -8.8], [12.2, -8.1], [9.6, -7.5], [8.4, -7.8]].map((p) => tourne(p, piv, ang)));
    poly(g, NOIR, H([[9.2, -8.7], [12.9, -8.95], ...[[12.4, -8.6], [9.4, -8.2]].map((p) => tourne(p, piv, ang))]));   // gueule
    if (j > 0.2) poly(g, "rgba(210,100,113,.7)", H([[9.6, -8.4], ...[[11.6, -8.4], [10.2, -8]].map((p) => tourne(p, piv, ang))]));   // langue
    poly(g, POIL, machoire); poly(g, OMBRE, machoire);
    for (const x of [11.9, 10.4]) { const p = H([tourne([x, -8.6], piv, ang)])[0]; poly(g, CREME, [[p[0] - 0.3, p[1]], [p[0] + 0.3, p[1]], [p[0], p[1] - 0.6 - j]]); }
    const crane = H([[5.5, -11.3], [6.8, -12.7], [8.6, -12.7], [9.8, -11.7], [12.6, -10.5], [13.3, -9.7], [12.9, -8.95],
      [9.2, -8.7], [7.2, -7.8], [5.9, -9]]);
    poly(g, POIL, crane);
    poly(g, REFLET, H([[6.8, -12.7], [8.6, -12.7], [9.8, -11.7], [12.6, -10.5], [12.3, -10.1], [9.6, -11], [7.4, -11.6]]));
    poly(g, OMBRE, H([[9.2, -8.7], [7.2, -7.8], [5.9, -9], [7.6, -9.5]]));
    poly(g, CLAIR, H([[8.4, -9.4], [7, -7.9], [7.9, -8.5], [7.2, -7.1], [8.8, -8.4]]));                              // joue
    trait(g, TRAIT, 0.35, H([[12.6, -9.4], [11.6, -10.1], [10.8, -10]]));                                           // babine retroussée
    for (const x of [12.3, 10.9]) croc(g, ...H([[x, -8.95]])[0], 0.7 + j * 0.8, 0.28, 1);                         // crocs du haut
    poly(g, NOIR, H([[12.7, -10.4], [13.5, -9.9], [13.3, -9.3], [12.6, -9.5]]));                                    // truffe
    poly(g, NOIR, H([[8.9, -11.4], [10.8, -11.1], [10.4, -10.3], [9, -10.5]]));                                      // orbite
    poly(g, ORANGE, H([[9.3, -11.1], [10.5, -10.95], [10.2, -10.5], [9.3, -10.6]]));                                 // œil de braise
    g.fillStyle = CREME; const pe = H([[9.9, -10.95]])[0]; g.fillRect(pe[0], pe[1], 0.4, 0.4);
    trait(g, NOIR, 0.55, H([[8.5, -12], [10.9, -11.1]]));                                                           // arcade froncée
    trait(g, "rgba(245,237,186,.45)", 0.35, H([[9.4, -12.3], [10.6, -9.9]]));                                        // vieille balafre
    // oreille proche, couchée en arrière quand il attaque
    const oc = [7.9 - c.coup * 1.2 - (o.menace ? 0.5 : 0), -15.4 + c.coup * 1.4];
    poly(g, POIL, H([[6.9, -12.3], oc, [8.9, -12.4]]));
    poly(g, "rgba(210,100,113,.45)", H([[7.5, -12.6], [oc[0] + 0.1, oc[1] + 1.2], [8.3, -12.6]]));
    m.oeil = [9.9 + hx, -10.8 + hy];
    return -16 + Math.min(0, hy);
  }

  // de face (il vient vers toi) ou de dos (il s'en va)
  function loupFace(g, e, o, dos) {
    const T = o.t, m = e._anim, k = m.g, ph = m.ph, c = m.c;
    const by = -Math.abs(Math.sin(ph)) * 0.7 * k + Math.sin(T * 0.07 + ph) * 0.15 * (1 - k) + c.prep * 0.8 - c.coup * 0.4;
    const lift = (i) => Math.max(0, Math.sin(ph + (i > 0 ? Math.PI : 0))) * 1.5 * k;
    for (const i of [-1, 1]) {   // pattes arrière qui dépassent sur les côtés
      const l = lift(-i), col = dos ? POIL : POIL2;
      mem(g, [i * 3.6, -6 + by], [i * 4.4, -0.8 - l], 2, 1.4, 0.75, col, 0.35, false);
      poly(g, col, [[i * 4.4 - 0.9, -1.2 - l], [i * 4.4 + 0.9, -1.2 - l], [i * 4.4 + 1, -l], [i * 4.4 - 1, -l]]);
    }
    if (dos) { // croupe, queue, tête et oreilles au-delà
      poly(g, POIL2, [[-2.4, -12.4 + by], [-3.2, -15.2 + by], [-1.2, -12.8 + by]]); poly(g, POIL2, [[2.4, -12.4 + by], [3.2, -15.2 + by], [1.2, -12.8 + by]]);
      poly(g, POIL, [[-3, -9.6 + by], [-2.6, -13 + by], [0, -13.8 + by], [2.6, -13 + by], [3, -9.6 + by]]);
      const r = [[-4.6, -8.6 + by], [-3.8, -10.4 + by], [3.8, -10.4 + by], [4.6, -8.6 + by], [4.2, -4.2 + by], [0, -3.6 + by], [-4.2, -4.2 + by]];
      poly(g, POIL, r); poly(g, OMBRE, [r[2], r[3], r[4], r[5], [0.6, -9.6 + by]]); poly(g, REFLET, [r[0], r[1], [-0.6, -10 + by], [-1.4, -6 + by], [-3.8, -5.4 + by]]);
      const hz = o.menace ? 1.6 : 1;
      poly(g, CRIN, [[-3, -10.3 + by], [-2.2, -10.4 - 1.2 * hz + by], [-1.2, -10.6 + by], [0, -10.4 - 1.6 * hz + by], [1.2, -10.6 + by], [2.2, -10.4 - 1.2 * hz + by], [3, -10.3 + by], [0, -9 + by]]);
      trait(g, CRIN, 1.2, [[0, -10 + by], [0, -6.6 + by]]);
      const wv = Math.sin(T * 0.12 + ph) * 1.2 * (o.menace ? 0.3 : 1);
      const q = [[-1.3, -7.4 + by], [1.3, -7.4 + by], [2 + wv, -12 + by], [1 + wv * 1.2, -16.4 + by], [-0.8 + wv, -14.6 + by], [-1.6 + wv * 0.5, -11 + by]];
      poly(g, POIL2, q); poly(g, REFLET, [q[0], q[5], q[4], [0 + wv * 0.6, -12 + by]]);
      poly(g, "rgba(140,143,174,.7)", [q[3], q[4], [0.4 + wv, -14.6 + by], [1.6 + wv, -14.8 + by]]);
      return -17;
    }
    const ch = [[-4.8, -9.8 + by], [4.8, -9.8 + by], [5.2, -6.6 + by], [3.4, -3.8 + by], [-3.4, -3.8 + by], [-5.2, -6.6 + by]];
    poly(g, POIL, ch); poly(g, REFLET, [ch[0], [-0.4, -9.8 + by], [-1, -4 + by], ch[4], ch[5]]); poly(g, OMBRE, [[1.4, -9.8 + by], ch[1], ch[2], ch[3], [1.2, -3.8 + by]]);
    poly(g, CLAIR, [[-2.6, -8.6 + by], [2.6, -8.6 + by], [1.6, -4.4 + by], [0.6, -5.6 + by], [0, -3.8 + by], [-0.6, -5.6 + by], [-1.6, -4.4 + by]]);
    // pattes avant (une se lève, griffes dehors, pendant l'attaque)
    for (const i of [-1, 1]) {
      const up = i > 0 ? c.coup * 2.6 : 0;
      const l = lift(i) + up, sh = [i * 2.5, -6.4 + by], el = [i * (2.7 + up * 0.3), -3.4 - l * 0.5], ft = [i * (2.5 + up * 0.4), -1.2 - l];
      mem(g, sh, el, 1.8, 1.8, 1, POIL, 0.35, false); mem(g, el, ft, 1, 0.9, 0.75, POIL, 0.35, false);
      poly(g, POIL, [[ft[0] - 1, ft[1]], [ft[0] + 1, ft[1]], [ft[0] + 1.2, -l], [ft[0] - 1.2, -l]]);
      for (const d of [-0.7, 0, 0.7]) croc(g, ft[0] + d, -l - 0.2, 0.7, 0.2, 1);   // griffes
    }
    // tête (plonge en avant pendant la morsure)
    const hy = -11.6 + by + Math.sin(ph * 2) * 0.3 * k + c.coup * 1.6 + c.prep * 0.6;
    const hz = o.menace ? 1.3 : 1;
    for (const i of [-1, 1]) {   // oreilles, couchées pendant l'attaque
      const tip = [i * (3.4 + c.coup * 1.2), hy - 6.2 * hz + c.coup * 2.4];
      poly(g, POIL, [[i * 1.6, hy - 2.6], tip, [i * 3.9, hy - 1.8]]);
      poly(g, "rgba(210,100,113,.45)", [[i * 2.2, hy - 2.6], [tip[0] - i * 0.2, tip[1] + 1.2], [i * 3.4, hy - 2.2]]);
    }
    const tete = [[-3.6, hy - 2.2], [-1.6, hy - 3.4], [1.6, hy - 3.4], [3.6, hy - 2.2], [4.2, hy + 0.6], [2, hy + 2.4], [-2, hy + 2.4], [-4.2, hy + 0.6]];
    poly(g, POIL, tete);
    poly(g, REFLET, [tete[0], tete[1], [0, hy - 3.4], [-0.4, hy - 0.6], [-3.2, hy - 0.2]]);
    poly(g, OMBRE, [[1.4, hy - 0.4], tete[3], tete[4], tete[5]]);
    poly(g, CRIN, [[-1.4, hy - 3.4], [0, hy - 0.8], [1.4, hy - 3.4]]);
    for (const i of [-1, 1]) poly(g, CLAIR, [[i * 3.8, hy], [i * 5.4, hy + 1.4], [i * 3.8, hy + 1.2], [i * 4.6, hy + 2.8], [i * 2.4, hy + 2]]);   // joues hérissées
    // museau + gueule
    const j = Math.max(o.menace ? 0.25 + Math.sin(T * 0.9) * 0.05 : 0.05, c.coup, c.prep * 0.3);
    const mb = hy + 3.6 + j * 2.4;
    poly(g, NOIR, [[-1.5, hy + 3.2], [1.5, hy + 3.2], [1.1, mb], [-1.1, mb]]);
    if (j > 0.2) poly(g, "rgba(210,100,113,.7)", [[-0.7, mb - 0.2], [0.7, mb - 0.2], [0, mb - 0.4 - j]]);
    poly(g, POIL, [[-1.3, mb - 0.4], [1.3, mb - 0.4], [1, mb + 0.6], [-1, mb + 0.6]]);                          // mâchoire inférieure
    const mz = [[-1.6, hy + 0.2], [1.6, hy + 0.2], [1.5, hy + 3.4], [-1.5, hy + 3.4]];
    poly(g, POIL, mz); poly(g, REFLET, [mz[0], [0, hy + 0.2], [0, hy + 3.4], mz[3]]);
    for (const x of [-1, 1]) croc(g, x, hy + 3.3, 0.7 + j * 1.2, 0.28, 1);
    if (j > 0.3) for (const x of [-0.8, 0.8]) croc(g, x, mb - 0.4, 0.9, 0.26, -1);
    poly(g, NOIR, [[-0.9, hy + 2.4], [0.9, hy + 2.4], [0.6, hy + 3.1], [-0.6, hy + 3.1]]);                     // truffe
    for (const i of [-1, 1]) {   // yeux de braise sous l'arcade froncée
      poly(g, NOIR, [[i * 0.7, hy - 0.4], [i * 2.8, hy - 1.4], [i * 2.6, hy + 0.3], [i * 0.9, hy + 0.4]]);
      poly(g, ORANGE, [[i * 1, hy - 0.2], [i * 2.4, hy - 0.9], [i * 2.3, hy + 0.1], [i * 1.1, hy + 0.2]]);
      g.fillStyle = CREME; g.fillRect(i * 1.6 - 0.2, hy - 0.4, 0.4, 0.4);
      trait(g, NOIR, 0.55, [[i * 3, hy - 2], [i * 0.5, hy - 0.8]]);
    }
    m.oeil = [0, hy - 0.2];
    return hy - 6.6;
  }

  // ================================================================= BRUTE
  // Colosse à cornes, massue cloutée. Au repos il traîne sa massue ; quand il te voit il
  // la pose sur l'épaule et rugit ; à portée il la lève au-dessus de sa tête et l'abat.
  const PEAU = OLIVE, CUIR = BRUN, CAPE = ROUGE, FER = GRIS, OS = CREME;

  function brute(g, e, o) {
    const T = o.t, m = e._anim, k = m.g, ph = m.ph;
    const s = cote(e.dir), dos = e.dir === "up";
    const ch = e.ch && e.ch.st;
    const fonce = ch === "windup" || ch === "dash" ? 1 : 0;      // tête baissée, cornes en avant
    const rage = e.comportement === "charge";
    const br = Math.sin(T * 0.08) * (o.menace ? 0.9 : 0.6);      // il souffle fort quand il te voit
    const bob = -Math.abs(Math.sin(ph)) * 0.9 * k;
    const c = m.c;
    const crouch = fonce * 1.6 + c.coup * 1.4 - c.prep * 0.6;
    const A = { T, k, ph, br, fonce, rage, c, menace: o.menace, m,
      hipY: -10.4 + bob + crouch * 0.6, shY: -23 + br * 0.5 + bob + crouch };
    if (s) { g.save(); g.scale(s, 1); const h = bruteProfil(g, A); g.restore(); return h; }
    return bruteFace(g, A, dos);
  }

  // massue : manche de bois, grosse tête cerclée de fer et cloutée. h = main, d = direction
  function massue(g, h, d, L) {
    const [ux, uy] = unit(d), nx = -uy, ny = ux;
    const P = (t, w) => [h[0] + ux * t + nx * w, h[1] + uy * t + ny * w];
    poly(g, CUIR, [P(-2.2, 0.65), P(4, 0.8), P(4, -0.8), P(-2.2, -0.65)]);
    poly(g, OMBRE, [P(-2.2, 0.65), P(4, 0.8), P(4, 0), P(-2.2, 0)]);
    for (const [t, w] of [[L * 0.55, 2.3], [L * 0.85, 2.3]]) {   // clous
      const a = Math.atan2(ny, nx);
      epine(g, ...P(t, w), a, 1.7, 0.5, FER); epine(g, ...P(t, -w), a + Math.PI, 1.7, 0.5, FER);
    }
    const tete = [P(3.6, 1.1), P(L * 0.55, 2.3), P(L - 0.6, 2.5), P(L, 1.4), P(L, -1.4), P(L - 0.6, -2.5), P(L * 0.55, -2.3), P(3.6, -1.1)];
    poly(g, CUIR, tete);
    poly(g, OMBRE, [P(3.6, 0.1), P(L, 0.1), P(L, 1.4), P(L - 0.6, 2.5), P(L * 0.55, 2.3), P(3.6, 1.1)]);
    poly(g, REFLET, [P(3.6, -1.1), P(L * 0.55, -2.3), P(L - 0.6, -2.5), P(L - 0.6, -1.6), P(3.6, -0.5)]);
    trait(g, TRAIT, 0.35, [P(5, 0.4), P(L - 1.2, 0.9)]);
    poly(g, FER, [P(4.3, 1.5), P(5.4, 1.7), P(5.4, -1.7), P(4.3, -1.5)]);                                       // cerclage
    poly(g, FER, [P(L - 1.6, 2.6), P(L - 0.8, 2.6), P(L - 0.8, -2.6), P(L - 1.6, -2.6)]);
    g.fillStyle = CREME; g.fillRect(...P(4.8, -1.3), 0.45, 0.45);
    epine(g, ...P(L, 0), Math.atan2(uy, ux), 1.5, 0.5, FER);
    return P(L + 1, 0);
  }

  // pose du bras armé (de face : i = 1 ; de profil : bras proche) selon l'état
  function poseArme(A, P) {
    const { c, menace } = A;
    let el, hd, d;
    const base = P.base, epaule = P.epaule, haut = P.haut, frappe = P.frappe;
    const repos = menace ? epaule : base;
    if (c.p <= 0) return repos;
    const lerp = (a, b, t) => ({ el: mix(a.el, b.el, t), hd: mix(a.hd, b.hd, t), d: mix(a.d, b.d, t) });
    if (c.p < 0.4) return lerp(repos, haut, doux(c.p / 0.4));
    if (c.p < 0.55) return lerp(haut, frappe, (c.p - 0.4) / 0.15);
    if (c.p < 0.8) return frappe;
    return lerp(frappe, repos, doux((c.p - 0.8) / 0.2));
  }

  function cornes(g, hx, hy, i, sc) {
    const c = [[hx + i * 2, hy - 2.9], [hx + i * 3.8, hy - 2.5], [hx + i * 6.6 * sc, hy - 4.4], [hx + i * 7.6 * sc, hy - 9.4], [hx + i * 5.4 * sc, hy - 6], [hx + i * 2.6, hy - 4.6]];
    poly(g, OS, c);
    poly(g, OMBRE, [c[1], c[2], [hx + i * 6.4 * sc, hy - 6.6], [hx + i * 4.4 * sc, hy - 4.4]]);
    for (let j = 1; j <= 3; j++) {
      const t = j / 4.2;
      trait(g, TRAIT, 0.35, [[hx + i * (2.3 + 3.6 * t * sc), hy - 3.6 - 2.6 * t], [hx + i * (3.6 + 3.4 * t * sc), hy - 2.6 - 2.4 * t]]);
    }
    poly(g, "rgba(31,14,28,.45)", [[hx + i * 7.6 * sc, hy - 9.4], [hx + i * 6.9 * sc, hy - 7.6], [hx + i * 7.4 * sc, hy - 7.9]]);   // pointe noircie
  }

  function poing(g, hd, dos, far) {
    const f = [[hd[0] - 2.2, hd[1] - 0.6], [hd[0] + 2.2, hd[1] - 0.6], [hd[0] + 2.5, hd[1] + 2], [hd[0] + 1.6, hd[1] + 3], [hd[0] - 1.6, hd[1] + 3], [hd[0] - 2.5, hd[1] + 2]];
    poly(g, PEAU, f); poly(g, far ? LOIN : OMBRE, [[hd[0] + 0.4, hd[1] - 0.6], f[1], f[2], f[3], [hd[0] + 0.4, hd[1] + 3]]);
    if (!dos) for (const c of [-1.2, 0, 1.2]) trait(g, TRAIT, 0.3, [[hd[0] + c, hd[1] + 1.6], [hd[0] + c, hd[1] + 2.9]]);
  }
  function brassard(g, el, hd, i, far) {
    const b0 = mix(el, hd, 0.35), b1 = mix(el, hd, 0.82);
    mem(g, b0, b1, 2.6, 2.7, 2.4, FER, 0.5, far);
    const mm = mix(b0, b1, 0.5), u = unit([hd[0] - el[0], hd[1] - el[1]]);
    epine(g, mm[0] - u[1] * 2.3 * i, mm[1] + u[0] * 2.3 * i, Math.atan2(u[0] * i, -u[1] * i), 1.8, 0.55, FER);
  }

  function bruteFace(g, A, dos) {
    const { T, k, ph, hipY, shY, fonce, rage, c } = A;
    const half = 10.2, waist = 5.8;
    const cape = (devant) => {
      const top = shY + 0.6, w = devant ? 10.6 : 11.6, bas = devant ? -1.8 : -1.2;
      const pts = [[-7.6, top], [7.6, top], [w, shY + 8], ...dents(w + 0.4, -w - 0.4, bas, 9, -2.2, T, 0), [-w, shY + 8]];
      poly(g, CAPE, pts);
      poly(g, OMBRE, [[1.5, top], [7.6, top], [w, shY + 8], [w + 0.4, bas], [2, bas]]);
      if (devant) for (const x of [-6.4, -2.2, 2.4, 6.6]) trait(g, TRAIT, 0.45, [[x * 0.7, top + 2], [x, bas - 1.4]]);
      g.fillStyle = REFLET; g.fillRect(-7, top, 5, 1);
    };
    if (!dos) cape(false);
    // massue levée derrière la tête : dessinée avant le corps
    const P = {
      base: { el: [half + 1.5, shY + 7.2], hd: [half + 1.3, shY + 12.8], d: [0.32, 1] },
      epaule: { el: [half + 2.4, shY + 5.6], hd: [half - 0.4, shY + 2.4], d: [0.5, -1] },
      haut: { el: [half + 0.4, shY - 3], hd: [half - 3.4, shY - 7.8], d: [0.12, -1] },
      frappe: { el: [half - 0.6, shY + 6.4], hd: [half - 4.6, shY + 10.4], d: [-0.3, 1] },
    };
    const arme = poseArme(A, P);
    const derriere = arme.d[1] < 0;
    // jambes courtes et massives, pieds nus griffus
    for (const i of [-1, 1]) {
      const l = Math.max(0, Math.sin(ph + (i > 0 ? Math.PI : 0))) * 1.8 * k;
      const hp = [i * 3.6, hipY], fx = i * (4.6 + c.coup * 0.8), ay = -2.2 - l;
      const kn = [i * (4.8 + fonce * 0.6 + c.coup * 1.2), (hipY + ay) / 2 - l * 0.3];
      mem(g, hp, kn, 2.7, 3, 2, PEAU, 0.36, false);
      mem(g, kn, [fx, ay], 2, 2.3, 1.5, PEAU, 0.3, false);
      poly(g, PEAU, [[fx - 2, ay - 0.4], [fx + 2, ay - 0.4], [fx + 2.8, -l], [fx - 2.8, -l]]);
      poly(g, OMBRE, [[fx + 0.4, ay - 0.4], [fx + 2, ay - 0.4], [fx + 2.8, -l], [fx + 0.4, -l]]);
      if (!dos) for (const cl of [-1.8, 0, 1.8]) poly(g, OS, [[fx + cl - 0.45, -l - 0.3], [fx + cl + 0.45, -l - 0.3], [fx + cl, -l + 0.6]]);
    }
    const pg = [[-6.2, hipY - 0.4], [6.2, hipY - 0.4], [6.8, hipY + 3.4], ...dents(6.4, -6.4, hipY + 5.4, 6, 1.2, T, 2), [-6.8, hipY + 3.4]];
    poly(g, CUIR, pg); poly(g, OMBRE, [[1, hipY - 0.4], pg[1], pg[2], [6.4, hipY + 5.4], [1, hipY + 5.4]]);
    if (derriere) massue(g, arme.hd, arme.d, 11);
    // torse en V
    const tp = [[-3, shY - 1.6], [-half + 1.6, shY - 0.2], [-half, shY + 2], [-half + 1.4, shY + 6], [-waist, hipY - 1.6], [-waist - 0.4, hipY + 0.4],
      [waist + 0.4, hipY + 0.4], [waist, hipY - 1.6], [half - 1.4, shY + 6], [half, shY + 2], [half - 1.6, shY - 0.2], [3, shY - 1.6]];
    poly(g, PEAU, tp);
    g.save(); g.beginPath(); g.moveTo(tp[0][0], tp[0][1]); for (const p of tp) g.lineTo(p[0], p[1]); g.closePath(); g.clip();
    g.fillStyle = REFLET; g.fillRect(-half - 1, shY - 2, half * 0.75, hipY - shY + 4);
    g.fillStyle = OMBRE; g.fillRect(half * 0.28, shY - 2, half + 1, hipY - shY + 4);
    if (!dos) {
      poly(g, REFLET, [[-half + 1.8, shY + 1.4], [-0.6, shY + 1.8], [-0.6, shY + 5.4], [-half + 2.2, shY + 4.6]]);
      trait(g, TRAIT, 0.5, [[-half + 2, shY + 4.8], [-0.5, shY + 6], [0.5, shY + 6], [half - 2, shY + 4.8]]);
      trait(g, TRAIT, 0.45, [[0, shY + 1.6], [0, hipY - 2]]);
      for (let j = 0; j < 3; j++) { const y = shY + 8 + j * 2.2; trait(g, TRAIT, 0.4, [[-3.2, y], [-0.6, y + 0.3]]); trait(g, TRAIT, 0.4, [[0.6, y + 0.3], [3.2, y]]); }
      trait(g, "rgba(245,237,186,.4)", 0.5, [[-5, shY + 3], [1.8, shY + 8.6]]);
      trait(g, "rgba(245,237,186,.4)", 0.45, [[2.6, shY + 2.2], [5.6, shY + 4.6]]);
    } else {
      trait(g, TRAIT, 0.5, [[0, shY + 1], [0, hipY - 1.6]]);
      trait(g, TRAIT, 0.45, [[-1, shY + 5.4], [-half + 2.2, shY + 3]]); trait(g, TRAIT, 0.45, [[1, shY + 5.4], [half - 2.2, shY + 3]]);
    }
    g.restore();
    poly(g, PEAU, [[-2.8, shY - 3.6], [2.8, shY - 3.6], [7, shY - 0.4], [-7, shY - 0.4]]);
    poly(g, OMBRE, [[0.8, shY - 3.6], [2.8, shY - 3.6], [7, shY - 0.4], [1.4, shY - 0.4]]);
    if (!dos) poly(g, PRUNE, [[-7.6, shY + 0.6], [-6, shY - 0.2], [waist + 0.4, hipY - 2.4], [waist - 1.4, hipY - 1.4]]);
    g.fillStyle = PRUNE; g.fillRect(-waist - 0.6, hipY - 2.2, (waist + 0.6) * 2, 1.8);
    g.fillStyle = REFLET; g.fillRect(-waist - 0.6, hipY - 2.2, (waist + 0.6) * 2, 0.4);
    if (!dos) { poly(g, OS, [[-1.2, hipY - 2.6], [1.2, hipY - 2.6], [1, hipY - 0.2], [-1, hipY - 0.2]]); g.fillStyle = NOIR; g.fillRect(-0.7, hipY - 1.9, 0.5, 0.5); g.fillRect(0.2, hipY - 1.9, 0.5, 0.5); }
    // bras libre (poing serré) puis bras armé
    {
      const i = -1, swing = Math.sin(ph + Math.PI) * 1.4 * k;
      const sh = [i * (half - 1.6), shY + 1.6], el = [i * (half + 1.5), shY + 7.2 + swing * 0.3];
      const hd = fonce || c.coup > 0.5 ? [i * (half - 0.6), shY + 11.4] : [i * (half + 1.3), shY + 12.8 + swing];
      mem(g, sh, el, 3, 3.3, 2.1, PEAU, 0.42, false); mem(g, el, hd, 2.2, 2.7, 1.8, PEAU, 0.3, false);
      brassard(g, el, hd, i, false); poing(g, hd, dos, false);
    }
    {
      const sh = [half - 1.6, shY + 1.6];
      const sw = arme === P.base ? Math.sin(ph) * 1.4 * k : 0;
      const el = [arme.el[0], arme.el[1] + sw * 0.3], hd = [arme.hd[0], arme.hd[1] + sw];
      mem(g, sh, el, 3, 3.3, 2.1, PEAU, 0.42, false); mem(g, el, hd, 2.2, 2.7, 1.8, PEAU, 0.3, false);
      brassard(g, el, hd, 1, false);
      if (!derriere) A.m.impact = massue(g, hd, arme.d, 11);
      poing(g, hd, dos, false);
    }
    // épaulière cloutée (épaule gauche)
    {
      const x = -(half - 1.2), y = shY + 0.4;
      const p1 = [[x - 3.6, y + 0.4], [x - 1, y - 2.2], [x + 2.6, y - 1.4], [x + 3.2, y + 1.4], [x - 0.2, y + 3]];
      poly(g, FER, p1); poly(g, REFLET, [p1[0], p1[1], p1[2], [x, y + 0.2]]); poly(g, OMBRE, [[x, y + 0.6], p1[2], p1[3], p1[4]]);
      epine(g, x - 1.2, y - 1.6, -Math.PI * 0.62, 2.8, 0.7, FER); epine(g, x + 1.4, y - 1.2, -Math.PI * 0.42, 2.4, 0.6, FER);
      g.fillStyle = CREME; g.fillRect(x - 2.2, y + 0.6, 0.5, 0.5); g.fillRect(x + 1.6, y + 0.8, 0.5, 0.5);
    }
    if (dos) cape(true);
    // tête
    const hx = 0, hy = shY - 4 + fonce * 2.2 + A.br * 0.2 + c.coup * 1;
    for (const i of [-1, 1]) poly(g, PEAU, [[hx + i * 3.6, hy - 0.4], [hx + i * 6.2, hy - 1.6], [hx + i * 3.9, hy + 1.2]]);
    const tt = [[-3, hy - 3.6], [3, hy - 3.6], [3.8, hy - 1.4], [4.3, hy + 1.6], [3.1, hy + 3.5], [-3.1, hy + 3.5], [-4.3, hy + 1.6], [-3.8, hy - 1.4]];
    poly(g, PEAU, tt);
    poly(g, REFLET, [tt[0], [0, hy - 3.6], [-0.4, hy - 1.2], tt[7]]);
    poly(g, OMBRE, [[1.2, hy - 1.2], tt[2], tt[3], tt[4], [1.2, hy + 3.5]]);
    if (!dos) {
      trait(g, "rgba(157,48,59,.75)", 0.8, [[-3.6, hy + 0.3], [3.6, hy + 0.3]]);                                     // peinture de guerre
      const yc = rage ? ROSE : ORANGE;
      for (const i of [-1, 1]) {
        poly(g, NOIR, [[hx + i * 0.5, hy - 0.2], [hx + i * 2.8, hy - 1.2], [hx + i * 2.6, hy + 0.6], [hx + i * 0.7, hy + 0.6]]);
        poly(g, yc, [[hx + i * 0.8, hy], [hx + i * 2.4, hy - 0.7], [hx + i * 2.2, hy + 0.4], [hx + i * 0.9, hy + 0.4]]);
        g.fillStyle = CREME; g.fillRect(hx + i * 1.5 - 0.2, hy - 0.2, 0.4, 0.4);
        poly(g, PEAU, [[hx + i * 0.2, hy - 0.6], [hx + i * 3.9, hy - 2.4], [hx + i * 3.8, hy - 1.3], [hx + i * 0.4, hy + 0.1]]);   // sourcil en V
        poly(g, OMBRE, [[hx + i * 0.2, hy - 0.6], [hx + i * 3.9, hy - 2.4], [hx + i * 3.8, hy - 1.3], [hx + i * 0.4, hy + 0.1]]);
      }
      trait(g, TRAIT, 0.4, [[-0.5, hy - 2.6], [-0.2, hy - 1.2]]); trait(g, TRAIT, 0.4, [[0.5, hy - 2.6], [0.2, hy - 1.2]]);   // front plissé
      poly(g, OMBRE, [[-1.1, hy + 0.8], [1.1, hy + 0.8], [1.4, hy + 1.7], [-1.4, hy + 1.7]]);
      // gueule : grogne, rugit quand il te voit, hurle en frappant
      const j = Math.max(A.menace ? 0.45 + Math.sin(T * 0.25) * 0.15 : 0.1, c.prep * 0.8, c.coup);
      const mt = hy + 2, mb = hy + 2.3 + j * 1.8;
      poly(g, NOIR, [[-2.4, mt], [2.4, mt], [1.9, mb], [-1.9, mb]]);
      if (j > 0.3) { g.fillStyle = CREME; for (const x of [-1.6, -0.6, 0.4, 1.4]) g.fillRect(x, mt, 0.5, 0.45); }
      for (const i of [-1, 1]) poly(g, OS, [[i * 1.5, mb + 0.3], [i * 2.4, mb + 0.3], [i * 2.2, mb - 2.2]]);       // défenses
    }
    for (const i of [-1, 1]) cornes(g, hx, hy, i, 1);
    A.m.oeil = [0, hy];
    return Math.min(hy - 9.8, derriere ? arme.hd[1] - 12 : 0);
  }

  function bruteProfil(g, A) {
    const { T, k, ph, hipY, shY, fonce, rage, c } = A;
    const fl = k * 2.4 + fonce * 2;
    const cp = [[-3, shY + 0.2], [1.2, shY - 0.6], [-1.6, shY + 8], ...dents(-2.6, -10.6 - fl, -1.4 - fl * 0.6, 6, -2, T, 1), [-8.8 - fl, shY + 6]];
    poly(g, CAPE, cp); poly(g, OMBRE, [cp[0], [-1.6, shY + 8], [-2.6, -1.4], [-5, -1.4], [-5.4, shY + 4]]);
    const P = {
      base: { el: [3, shY + 7.2], hd: [4.6, shY + 12.4], d: [0.55, 1] },
      epaule: { el: [4.4, shY + 5.4], hd: [3, shY + 1.4], d: [-0.7, -1] },
      haut: { el: [-0.4, shY - 3.6], hd: [-2.4, shY - 8.2], d: [-1, -0.45] },
      frappe: { el: [4.8, shY + 4.8], hd: [8, shY + 8], d: [0.45, 1] },
    };
    const arme = poseArme(A, P);
    const jambe = (i, far) => {
      const a = ph + (i > 0 ? 0 : Math.PI), sw = Math.sin(a) * k, l = Math.max(0, -Math.cos(a)) * 1.8 * k;
      const fx = 0.6 + sw * 4.2 + (i > 0 ? c.coup * 2.4 : -c.coup * 1), ay = -2.2 - l, kn = [1.8 + sw * 2 + fonce * 1.2 + c.coup * 1.2, (hipY + ay) / 2 - l * 0.4];
      mem(g, [0, hipY], kn, 2.8, 3, 2, PEAU, 0.36, far);
      mem(g, kn, [fx, ay], 2, 2.3, 1.5, PEAU, 0.3, far);
      poly(g, PEAU, [[fx - 2, ay - 0.4], [fx + 1.6, ay - 0.4], [fx + 3.8, -l], [fx - 2.2, -l]]);
      if (far) poly(g, LOIN, [[fx - 2, ay - 0.4], [fx + 1.6, ay - 0.4], [fx + 3.8, -l], [fx - 2.2, -l]]);
      poly(g, OS, [[fx + 3.2, -l - 0.6], [fx + 4.4, -l], [fx + 3, -l]]);
    };
    // bras du fond (poing serré)
    {
      const a = Math.sin(ph) * 0.55 * k + fonce * 0.5;
      const sh = [0.6, shY + 2], el = [sh[0] + Math.sin(a) * 3.6, sh[1] + Math.cos(a) * 5.4], hd = [sh[0] + Math.sin(a * 1.5) * 7.4, sh[1] + Math.cos(a * 1.5) * 10.6];
      mem(g, sh, el, 3, 3.3, 2.1, PEAU, 0.42, true); mem(g, el, hd, 2.2, 2.7, 1.8, PEAU, 0.3, true);
      brassard(g, el, hd, -1, true); poing(g, hd, true, true);
    }
    jambe(-1, true);
    const derriere = arme.d[0] < -0.3;
    if (derriere) massue(g, arme.hd, arme.d, 11);
    jambe(1, false);
    const pg = [[-4.2, hipY - 0.4], [4.6, hipY - 0.4], [5.4, hipY + 3.6], ...dents(4.8, -4.4, hipY + 5.4, 5, 1.2, T, 2)];
    poly(g, CUIR, pg); poly(g, OMBRE, [[-4.2, hipY - 0.4], [-1, hipY - 0.4], [-1, hipY + 5.4], [-4.4, hipY + 5.4]]);
    const tp = [[-3.6, shY - 1], [1.6, shY - 1.8], [5.8, shY + 1.4], [6.2, shY + 6], [4.4, hipY - 2.4], [5, hipY + 0.4], [-3.8, hipY + 0.4], [-3.4, hipY - 2], [-5, shY + 4], [-5.4, shY + 1]];
    poly(g, PEAU, tp);
    poly(g, REFLET, [tp[1], tp[2], [5.6, shY + 4.6], [1.6, shY + 4], [-1, shY + 0.4]]);
    poly(g, OMBRE, [[-3.4, hipY - 2], [-5, shY + 4], [-5.4, shY + 1], [-3.6, shY + 3], [-1.6, hipY - 2]]);
    trait(g, TRAIT, 0.5, [[6, shY + 6], [2.6, shY + 5.4]]);
    for (let j = 0; j < 3; j++) trait(g, TRAIT, 0.4, [[4.4, shY + 8.2 + j * 2.1], [2.6, shY + 8.4 + j * 2.1]]);
    poly(g, PEAU, [[-5.2, shY + 1], [-1.4, shY - 3.8], [2.6, shY - 2.6], [2.2, shY]]);
    poly(g, OMBRE, [[-5.2, shY + 1], [-1.4, shY - 3.8], [-0.6, shY - 1.4]]);
    g.fillStyle = PRUNE; g.fillRect(-4, hipY - 2.2, 9.4, 1.8); g.fillStyle = REFLET; g.fillRect(-4, hipY - 2.2, 9.4, 0.4);
    // tête projetée en avant
    const hx = 2.4 + fonce * 1.8 + c.coup * 1, hy = shY - 3 + fonce * 2.6 + A.br * 0.2 + c.coup * 1;
    poly(g, PEAU, [[hx - 1.6, hy], [hx - 4, hy - 1.4], [hx - 2, hy + 1.4]]);
    const j = Math.max(A.menace ? 0.45 + Math.sin(T * 0.25) * 0.15 : 0.1, c.prep * 0.8, c.coup);
    const jaw = [[hx + 3.5, hy + 1.6 + j * 1.4], [hx + 4.1, hy + 2.6 + j * 1.6], [hx + 3.5, hy + 3.7 + j * 1.2], [hx - 1.4, hy + 3.5], [hx - 3.2, hy + 1]];
    const tt = [[hx - 2.8, hy - 3.4], [hx + 2, hy - 3.6], [hx + 3.4, hy - 1.4], [hx + 3.1, hy - 0.5], [hx + 3.9, hy + 0.9], [hx + 3.3, hy + 1.5], ...jaw];
    poly(g, PEAU, tt);
    if (j > 0.2) { poly(g, NOIR, [[hx + 3.3, hy + 1.5], [hx + 0.6, hy + 1.8], [hx + 3.5, hy + 1.6 + j * 1.4]]); g.fillStyle = CREME; g.fillRect(hx + 2.2, hy + 1.6, 0.5, 0.4); }
    poly(g, REFLET, [tt[0], tt[1], tt[2], [hx + 1, hy - 1.6], [hx - 2.4, hy - 1.4]]);
    poly(g, OMBRE, [[hx - 1.4, hy + 3.5], jaw[2], jaw[1], [hx, hy + 2.2], [hx - 3.2, hy + 1]]);
    poly(g, OMBRE, [[hx + 0.4, hy - 1.9], [hx + 3.6, hy - 1.1], [hx + 3.1, hy - 0.2], [hx + 0.8, hy - 0.6]]);       // arcade froncée
    trait(g, "rgba(157,48,59,.75)", 0.8, [[hx - 0.4, hy + 0.2], [hx + 3, hy + 0.2]]);
    poly(g, NOIR, [[hx + 1.4, hy - 0.5], [hx + 3, hy - 0.9], [hx + 2.8, hy + 0.4], [hx + 1.5, hy + 0.4]]);
    poly(g, rage ? ROSE : ORANGE, [[hx + 1.7, hy - 0.3], [hx + 2.8, hy - 0.6], [hx + 2.6, hy + 0.2], [hx + 1.8, hy + 0.2]]);
    g.fillStyle = CREME; g.fillRect(hx + 2.1, hy - 0.2, 0.35, 0.35);
    poly(g, OS, [[jaw[0][0] - 0.3, jaw[0][1] + 0.3], [jaw[0][0] + 0.4, jaw[0][1] + 0.2], [jaw[0][0] + 0.4, jaw[0][1] - 2.2]]);   // défense
    const cn = [[hx - 1.8, hy - 3.2], [hx + 0.9, hy - 3.6], [hx + 1.6, hy - 6], [hx + 3.8 + fonce * 1.2, hy - 8.6 + fonce * 1.2], [hx - 0.2, hy - 7], [hx - 1.8, hy - 5]];
    poly(g, OS, cn); poly(g, OMBRE, [cn[0], [hx - 0.4, hy - 3.4], [hx - 0.6, hy - 6.4], cn[4], cn[5]]);
    for (let q = 1; q <= 2; q++) trait(g, TRAIT, 0.35, [[hx - 1.4 + q * 0.8, hy - 3.6 - q * 1.4], [hx + 0.4 + q * 0.9, hy - 3.8 - q * 1.1]]);
    // bras proche, armé
    {
      const sh = [0.6, shY + 2];
      const sw = arme === P.base ? Math.sin(ph + Math.PI) * 0.8 * k : 0;
      const el = [arme.el[0] + sw, arme.el[1]], hd = [arme.hd[0] + sw * 1.6, arme.hd[1]];
      mem(g, sh, el, 3, 3.3, 2.1, PEAU, 0.42, false); mem(g, el, hd, 2.2, 2.7, 1.8, PEAU, 0.3, false);
      brassard(g, el, hd, 1, false);
      if (!derriere) A.m.impact = massue(g, hd, arme.d, 11);
      poing(g, hd, false, false);
    }
    A.m.oeil = [hx + 2.2, hy];
    return Math.min(hy - 9, derriere ? arme.hd[1] - 9 : 0);
  }

  // onde de choc quand la massue touche le sol
  function choc(ctx, x, y, m, s) {
    const c = m.c;
    if (!(c.p > 0.53 && c.p < 0.85) || !m.impact) return;
    const t = (c.p - 0.53) / 0.32;
    const ix = x + m.impact[0] * (s || 1), iy = y - 0.5;
    ctx.save();
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = "rgba(245,237,186,.9)"; ctx.lineWidth = 1.2 * (1 - t) + 0.3;
    ctx.beginPath(); ctx.ellipse(ix, iy, 3 + t * 13, 1.2 + t * 4.5, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = "rgba(154,99,72,.9)";
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + (i / 5) * Math.PI, r = 3 + t * 10;
      ctx.fillRect(ix + Math.cos(a) * r, iy + Math.sin(a) * r * 0.6 - t * (3 + i % 3) * (1 - t) * 3, 1.1, 1.1);
    }
    ctx.restore();
  }

  // ================================================================= CHEVALIER DE RONCES
  function ronces(ctx, x, y, o) {
    const T = o.t;
    const sway = Math.sin(T * 0.04) * 0.6;
    const fl = 0.75 + 0.25 * Math.sin(T * 0.3);
    const lean = Math.sin(T * 0.025) * 0.5;                    // il se penche lentement vers toi
    const top = rendu(ctx, x, y, o.dpr, o, (g) => {
      const shY = -20.6 + lean * 0.4, hipY = -10.6, hx = sway * 0.4, hy = -25.6 + lean * 0.8;
      const cp = [[-6.4, shY], [6.4, shY], [9.6, -8], ...dents(10.2, -10.2, -3, 10, -2.4, T * 0.6, 0), [-9.6, -8]];
      poly(g, SAPIN, cp);
      poly(g, OMBRE, [[1, shY], cp[1], cp[2], [10.2, -3], [1.4, -3.8]]);
      for (let i = 0; i < 9; i++) {
        const lx = -8 + (i * 37 % 17), ly = shY + 3 + (i * 23 % 15);
        poly(g, i % 3 ? OLIVE : BRUN, [[lx, ly - 1], [lx + 0.9, ly], [lx, ly + 1], [lx - 0.9, ly]]);
      }
      for (const i of [-1, 1]) {
        const hp = [i * 2.6, hipY], kn = [i * 3.3, -5.8], an = [i * 3, -1.6];
        mem(g, hp, kn, 1.9, 2.1, 1.4, PRUNE, 0.35, false);
        mem(g, kn, an, 1.4, 1.7, 1.1, PRUNE, 0.3, false);
        trait(g, MAUVE, 0.35, [[i * 2, hipY + 0.6], [i * 3.6, -4.8], [i * 2.6, -1.8]]);
        poly(g, MAUVE, [[an[0] - 1.3, -1.8], [an[0] + 1.3, -1.8], [an[0] + i * 3.8, 0.2], [an[0] + i * 1.4, -0.3], [an[0], 0.4], [an[0] - i * 1.2, -0.2], [an[0] - i * 2.4, 0.3]]);
        poly(g, OMBRE, [[an[0], -1.8], [an[0] + 1.3, -1.8], [an[0] + (i > 0 ? 3.8 : 1.4), 0.2], [an[0], 0.4]]);
        trait(g, OLIVE, 0.5, [[hp[0] - 1.6, hipY + 1], [hp[0] + 1.8, hipY + 2.6]]); trait(g, OLIVE, 0.5, [[kn[0] - 1.4, kn[1] + 0.4], [kn[0] + 1.4, kn[1] + 1.8]]);
        epine(g, kn[0] + i * 1.4, kn[1] - 1, i > 0 ? -0.4 : Math.PI + 0.4, 2, 0.5);
        epine(g, i * 3.4, -3, i > 0 ? 0.2 : Math.PI - 0.2, 1.6, 0.45);
        epine(g, hp[0] + i * 1.6, hipY + 2, i > 0 ? -0.2 : Math.PI + 0.2, 1.8, 0.45);
      }
      const tp = [[-2.4, shY - 1.6], [-7.4, shY - 0.6], [-8, shY + 1.4], [-6.6, shY + 5.2], [-4, hipY - 0.8], [-4.4, hipY + 1.2], [4.4, hipY + 1.2],
        [4, hipY - 0.8], [6.6, shY + 5.2], [8, shY + 1.4], [7.4, shY - 0.6], [2.4, shY - 1.6]];
      poly(g, MAUVE, tp);
      g.save(); g.beginPath(); g.moveTo(tp[0][0], tp[0][1]); for (const p of tp) g.lineTo(p[0], p[1]); g.closePath(); g.clip();
      g.fillStyle = REFLET; g.fillRect(-9, shY - 2, 6.4, 14); g.fillStyle = OMBRE; g.fillRect(2.4, shY - 2, 7, 14);
      for (const [a, b] of [[[-5.6, shY + 1], [-4.6, shY + 6.4]], [[-3, shY + 2], [-2.6, hipY]], [[3.4, shY + 1.4], [2.8, hipY + 0.6]], [[5.8, shY + 2.2], [4.6, shY + 7]]])
        trait(g, PRUNE, 0.55, [a, [(a[0] + b[0]) / 2 + 0.4, (a[1] + b[1]) / 2], b]);
      trait(g, OLIVE, 0.6, [[-7.6, shY + 1], [7.4, hipY - 1.2]]);
      g.restore();
      const fente = [[-0.8, shY + 1.2], [0.6, shY + 3.2], [-0.4, shY + 5], [0.8, shY + 7], [0, hipY - 0.4]];
      trait(g, PRUNE, 1.1, fente);
      g.globalAlpha = fl; trait(g, ORANGE, 0.55, fente); trait(g, CREME, 0.2, fente.slice(1, 4)); g.globalAlpha = 1;
      // bras-branches ; la main gauche (brindilles) se crispe et se détend
      const crispe = (Math.sin(T * 0.05) + 1) / 2;
      for (const i of [-1, 1]) {
        const sh = [i * 6.4, shY + 1], el = [i * 8.6, shY + 6.4], hd = [i * 8.4 + (i > 0 ? 0 : sway * 0.6), shY + 11.6];
        mem(g, sh, el, 1.7, 1.8, 1.2, PRUNE, 0.4, false);
        mem(g, el, hd, 1.2, 1.4, 0.9, PRUNE, 0.3, false);
        trait(g, OLIVE, 0.5, [[el[0] - 1.2, el[1] + 0.6], [el[0] + 1.2, el[1] + 2]]);
        epine(g, el[0] + i * 1.2, el[1] - 0.6, i > 0 ? -0.3 : Math.PI + 0.3, 2, 0.5);
        epine(g, sh[0] + i * 1.3, sh[1] + 3.6, i > 0 ? 0.3 : Math.PI - 0.3, 1.6, 0.45);
        if (i < 0) for (const d of [-0.8, 0, 0.8]) {
          const f1 = [hd[0] + d * 1.2 * (1 - crispe * 0.5), hd[1] + 2 - crispe * 0.4], f2 = [hd[0] + d * (1.8 - crispe * 1.4) + crispe * 0.6, hd[1] + 3.4 - crispe * 0.8];
          trait(g, MAUVE, 0.4, [hd, f1, f2]); poly(g, CREME, [[f2[0] - 0.2, f2[1]], [f2[0] + 0.2, f2[1]], [f2[0], f2[1] + 0.6]]);
        }
      }
      // épée rouillée, plus grande, envahie de lierre
      {
        const ex = 8.4, ey = shY + 11.6;
        const lame = [[ex - 0.85, ey + 2], [ex + 0.85, ey + 2], [ex + 0.7, -1.6], [ex, 0.4], [ex - 0.7, -1.6]];
        poly(g, GRIS, lame); poly(g, REFLET, [lame[0], [ex, ey + 2], [ex, 0.4], lame[4]]); poly(g, OMBRE, [[ex + 0.15, ey + 2], lame[1], lame[2], lame[3]]);
        g.fillStyle = "rgba(154,99,72,.6)"; g.fillRect(ex - 0.6, ey + 5, 1, 0.8); g.fillRect(ex - 0.2, ey + 8.4, 0.8, 0.7);   // rouille
        for (let j = 0; j < 3; j++) trait(g, OLIVE, 0.45, [[ex - 0.9, ey + 3.6 + j * 2.6], [ex + 0.9, ey + 4.6 + j * 2.6]]);
        poly(g, PRUNE, [[ex - 2.8, ey + 0.8], [ex + 2.8, ey + 0.8], [ex + 2.2, ey + 1.8], [ex - 2.2, ey + 1.8]]);
        epine(g, ex - 2.8, ey + 1.2, Math.PI + 0.3, 1.4, 0.4); epine(g, ex + 2.8, ey + 1.2, -0.3, 1.4, 0.4);
        for (const d of [-0.9, 0, 0.9]) trait(g, MAUVE, 0.45, [[ex - 0.4, ey - 0.8], [ex + d + 0.2, ey + 0.6]]);
        poly(g, MAUVE, [[ex - 0.6, ey - 2.6], [ex + 0.6, ey - 2.6], [ex + 0.4, ey - 1.4], [ex - 0.4, ey - 1.4]]);
      }
      for (const i of [-1, 1]) {
        const x0 = i * 6.4, y0 = shY + 0.2;
        const p = [[x0 - i * 3, y0 + 0.4], [x0 - i * 1.4, y0 - 2], [x0 + i * 2, y0 - 1.6], [x0 + i * 3.4, y0 + 1.2], [x0 + i * 0.6, y0 + 2.8]];
        poly(g, MAUVE, p); poly(g, i < 0 ? REFLET : OMBRE, [p[0], p[1], [x0, y0]]); poly(g, OMBRE, [[x0, y0 + 0.4], p[2], p[3], p[4]]);
        epine(g, x0 - i * 0.6, y0 - 1.8, -Math.PI / 2 + i * 0.5, 3.4, 0.7);
        epine(g, x0 + i * 2.4, y0 - 0.8, -Math.PI / 2 + i * 1.1, 2.8, 0.6);
        epine(g, x0 + i * 3.2, y0 + 1.2, i > 0 ? -0.1 : Math.PI + 0.1, 2.2, 0.5);
      }
      const he = [[hx - 3.9, hy + 3.6], [hx - 4.1, hy - 0.4], [hx - 3.4, hy - 3.2], [hx, hy - 5], [hx + 3.4, hy - 3.2], [hx + 4.1, hy - 0.4], [hx + 3.9, hy + 3.6], [hx, hy + 4.4]];
      for (let i = -3; i <= 3; i++) {   // couronne d'épines, longue et irrégulière
        const bx = hx + i * 1.25, byy = hy - 4.4 + Math.abs(i) * 0.5;
        epine(g, bx, byy, -Math.PI / 2 + i * 0.3, 3.6 + ((i + 3) % 2) * 2.2 + (i === 0 ? 1 : 0), 0.65);
      }
      poly(g, MAUVE, he);
      poly(g, REFLET, [he[1], he[2], he[3], [hx - 0.4, hy - 1], [hx - 3, hy - 0.4]]);
      poly(g, OMBRE, [[hx + 0.4, hy - 4.6], he[4], he[5], he[6], he[7], [hx + 0.6, hy + 1]]);
      for (const d of [-2.2, 1, 2.8]) trait(g, PRUNE, 0.4, [[hx + d, hy - 3.4 + Math.abs(d) * 0.3], [hx + d - 0.3, hy - 1]]);
      trait(g, OLIVE, 0.7, [[hx - 3.8, hy - 2.2], [hx, hy - 3], [hx + 3.8, hy - 2.2]]);
      // visière en V (regard mauvais), yeux de braise
      poly(g, NOIR, [[hx - 3.2, hy - 1], [hx, hy + 0.2], [hx + 3.2, hy - 1], [hx + 3, hy + 1.2], [hx, hy + 1.6], [hx - 3, hy + 1.2]]);
      poly(g, MAUVE, [[hx - 0.4, hy + 0.1], [hx + 0.4, hy + 0.1], [hx + 0.3, hy + 3], [hx - 0.3, hy + 3]]);
      g.globalAlpha = fl;
      for (const i of [-1, 1]) {
        poly(g, ORANGE, [[hx + i * 0.7, hy + 0.3], [hx + i * 2.6, hy - 0.5], [hx + i * 2.5, hy + 0.9], [hx + i * 0.9, hy + 1.1]]);
        g.fillStyle = CREME; g.fillRect(hx + i * 1.7 - 0.25, hy + 0.2, 0.5, 0.45);
      }
      g.globalAlpha = 1;
      return hy - 11;
    });
    // lueur des braises (yeux + fente) et étincelles qui montent
    const a0 = o.alpha === undefined ? 1 : o.alpha;
    ctx.save(); ctx.globalAlpha = a0;
    lueur(ctx, x + sway * 0.4, y - 25.2 + lean * 0.8, 9, "255,140,40", 0.55 * fl);
    lueur(ctx, x, y - 15.5, 7, "255,140,40", 0.35 * fl);
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 5; i++) {
      const p = (T * 0.012 + i * 0.21) % 1;
      const ex = x + Math.sin(T * 0.05 + i * 2.3) * (2 + p * 3), ey = y - 14 - p * 18;
      ctx.fillStyle = "rgba(255,170,60," + (0.9 * (1 - p)) + ")";
      ctx.fillRect(ex - 0.4, ey - 0.4, 0.8, 0.8);
    }
    ctx.restore();
    return top;
  }

  // ================================================================= entrée
  const PIEDS = { slime: 5, loup: 6.5, brute: 6.5 };     // décalage centre → pieds
  const COUP = { slime: [26, 52, 7], loup: [30, 44, 6], brute: [36, 66, 2.5] };   // portée, durée, élan

  function dessiner(ctx, x, y, e, o) {
    const m = suivre(e, o.t);
    const d = PIEDS[e.dessin] ? e.dessin : "slime";
    const [portee, duree, elan] = COUP[d];
    const c = attaque(e, m, o, portee + e.r, duree);
    // élan vers le joueur pendant le coup
    const lx = m.ax * c.av * elan, ly = m.ay * c.av * elan * 0.7;
    const s = cote(e.dir);
    const loup = (g) => {
      if (!s) return loupFace(g, e, o, e.dir === "up");
      g.save(); g.scale(s, 1); const h = loupProfil(g, e, o); g.restore(); return h;
    };
    const peindre = d === "loup" ? loup : d === "brute" ? (g) => brute(g, e, o) : (g) => slime(g, e, o);
    m.impact = null;
    const px = x + lx, py = y + ly + PIEDS[d];
    const top = rendu(ctx, px, py, o.dpr, { hit: o.hit, alpha: o.alpha, epais: d === "brute" ? 0.5 : 0.45 }, peindre);
    // yeux qui luisent quand il te voit
    if (m.oeil && o.menace && e.dir !== "up") {
      const ox = m.oeil[0] * (s || 1);
      lueur(ctx, px + ox, py + m.oeil[1], d === "brute" ? 5 : 3.2, e.comportement === "charge" ? "255,70,60" : "255,140,40", 0.45);
    }
    if (d === "brute") choc(ctx, px, py, m, s);
    return top;
  }

  window.Ennemis = { dessiner, ronces };
})();
