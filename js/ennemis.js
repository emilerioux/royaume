/* Ennemis — slime, loup, brute de la grotte, chevalier de ronces.

   Même style que js/persos.js : formes anguleuses et musclées, membres en polygones
   (Persos.membre), ombres et reflets en transparence (OMBRE / REFLET) pour que la palette
   (js/palette.js) ne pousse pas les teintes vers une couleur étrangère, et contour sombre
   obtenu en recopiant la silhouette décalée tout autour.

   Les couleurs de base sont prises directement dans NA16 (aucun dégradé entre deux teintes).
   Lumière en haut à gauche. De profil, le dessin est fait vers la droite puis retourné.

   Ennemis.dessiner(ctx, x, y, e, o) : e = ennemi de game.js (dessin, dir, comportement, ch…),
     o = { t: temps, dpr, hit: éclair blanc, menace: le joueur est repéré }.
     (x, y) = centre de l'ennemi à l'écran. Renvoie le y écran du haut de la tête.
   Ennemis.ronces(ctx, x, y, o) : le chevalier de ronces, pieds en (x, y) ; o.alpha pour l'apparition. */
(() => {
  "use strict";
  const { membre, poly, OMBRE, REFLET, TRAIT } = Persos;

  // NA16
  const NOIR = "#1f0e1c", PRUNE = "#3e2137", MAUVE = "#584563", GRIS = "#8c8fae",
    BRUN = "#9a6348", PECHE = "#d79b7d", CREME = "#f5edba", LIME = "#c0c741",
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
  // membre de a à b ; far = du côté éloigné (plus sombre)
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
  // bord déchiqueté (cape, pagne) : points de x0 à x1 autour de y, dents alternées
  function dents(x0, x1, y, n, h, t, ph) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n;
      pts.push([x + Math.sin(t * 0.13 + i * 1.7 + ph) * 0.5, y + ((i & 1) ? h : 0) + Math.sin(t * 0.09 + i) * 0.4]);
    }
    return pts;
  }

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

  // mouvement réel de l'ennemi → foulée (g 0..1) et phase de marche, sans toucher au moteur
  function suivre(e, T) {
    let m = e._anim;
    if (!m) m = e._anim = { x: e.x, y: e.y, t: T, ph: (e.x * 0.37 + e.y * 0.11) % 6.28, g: 0 };
    const dt = T - m.t;
    if (dt > 0 && dt < 30) {
      const v = Math.min(1, Math.hypot(e.x - m.x, e.y - m.y) / dt / 0.35);
      m.g += (v - m.g) * Math.min(1, dt * 0.18);
      m.ph += dt * (0.05 + m.g * 0.3);
    } else if (dt >= 30) m.g = 0;
    m.x = e.x; m.y = e.y; m.t = T;
    return m;
  }
  const cote = (d) => (d === "left" ? -1 : d === "right" ? 1 : 0);

  // ================================================================= SLIME
  // Goutte à facettes, comme une gemme molle : dôme anguleux, pointe qui ondule,
  // facette citron en haut, noyau sombre, petites bulles, regard mauvais.
  function slime(g, e, o) {
    const T = o.t, m = e._anim;
    const sq = Math.sin(T * 0.1 + m.ph);
    const w = 6.6 + sq * 0.45, h = 8.4 - sq * 0.65;
    const tip = [w * 0.16 + Math.sin(T * 0.07 + m.ph) * 0.6, -h - 1.9 + sq * 0.3];
    const P = [
      [-w * 0.94, 0], [-w, -h * 0.2], [-w * 0.86, -h * 0.56], [-w * 0.5, -h * 0.87], [-w * 0.08, -h], tip,
      [w * 0.42, -h * 0.9], [w * 0.84, -h * 0.6], [w, -h * 0.2], [w * 0.94, 0],
    ];
    // flaque qui coule à la base
    poly(g, OLIVE, [[-w * 0.9, -0.8], [-w - 1.5, 0.3], [-w * 0.3, 0.4]]);
    poly(g, OLIVE, [[w * 0.5, -0.8], [w + 1.2, 0.2], [w * 0.1, 0.4]]);
    poly(g, OLIVE, P);
    // facettes : éclairée (haut-gauche), citron (sommet), ombre (bas-droite), base sombre
    poly(g, REFLET, [P[1], P[2], P[3], P[4], [-w * 0.05, -h * 0.58], [-w * 0.58, -h * 0.26]]);
    poly(g, "rgba(192,199,65,.6)", [P[3], P[4], tip, [w * 0.2, -h * 0.74], [-w * 0.3, -h * 0.66]]);
    poly(g, OMBRE, [P[6], P[7], P[8], P[9], [-w * 0.1, 0], [w * 0.34, -h * 0.3], [w * 0.32, -h * 0.68]]);
    poly(g, "rgba(31,14,28,.22)", [P[0], P[1], [-w * 0.5, -h * 0.12], [w * 0.5, -h * 0.12], P[8], P[9]]);
    // noyau et bulles vus à travers la gelée
    poly(g, "rgba(31,14,28,.2)", [[w * 0.3, -h * 0.5], [w * 0.52, -h * 0.34], [w * 0.36, -h * 0.14], [w * 0.14, -h * 0.3]]);
    g.fillStyle = "rgba(245,237,186,.45)";
    g.fillRect(w * 0.5, -h * 0.5, 0.7, 0.7); g.fillRect(-w * 0.2, -h * 0.2, 0.5, 0.5); g.fillRect(w * 0.2, -h * 0.82, 0.45, 0.45);
    // éclat
    poly(g, BLANC, [[-w * 0.66, -h * 0.58], [-w * 0.46, -h * 0.8], [-w * 0.32, -h * 0.76], [-w * 0.52, -h * 0.54]]);
    g.fillStyle = BLANC; g.fillRect(-w * 0.24, -h * 0.92, 0.7, 0.7);
    // visage (rien de dos)
    if (e.dir !== "up") {
      const fx = cote(e.dir) * 1.7, ey = -h * 0.46;
      const blink = ((T + m.ph * 50) % 220) < 6;
      for (const i of [-1, 1]) {
        const ex = fx + i * 2.3;
        if (blink) { g.fillStyle = NOIR; g.fillRect(ex - 1, ey + 0.2, 2, 0.5); continue; }
        // œil en biseau : coin intérieur plus bas (l'air mauvais)
        poly(g, NOIR, [[ex - i * 1.05, ey - 1.3], [ex + i * 1.05, ey - 0.4], [ex + i * 0.9, ey + 1], [ex - i * 0.9, ey + 1]]);
        g.fillStyle = CREME; g.fillRect(ex - i * 0.6 - 0.25, ey - 0.6, 0.5, 0.5);
      }
      poly(g, NOIR, [[fx - 1.5, -h * 0.2], [fx + 1.5, -h * 0.2], [fx + 0.7, -h * 0.06], [fx - 0.7, -h * 0.06]]);
      poly(g, CREME, [[fx + 0.4, -h * 0.2], [fx + 1.0, -h * 0.2], [fx + 0.7, -h * 0.11]]);
    }
    return -h - 2.2;
  }

  // ================================================================= LOUP
  function loupProfil(g, e, o) {
    const T = o.t, m = e._anim, k = m.g, ph = m.ph;
    const by = -Math.abs(Math.sin(ph)) * 0.8 * k + Math.sin(T * 0.07 + ph) * 0.15 * (1 - k);
    const B = (pts) => pts.map((p) => [p[0], p[1] + by]);
    // pattes : foulée de galop (avant et arrière décalés), pied levé pendant le retour
    const patte = (avant, off, far) => {
      const a = ph + off, sw = Math.sin(a) * k, lift = Math.max(0, -Math.cos(a)) * 1.7 * k;
      const c = far ? MAUVE : GRIS;
      if (avant) {
        const S = [4.6, -6.6 + by], px = 5 + sw * 3.2;
        const el = [4.4 + sw * 0.6, -3.7 - lift * 0.5 + by * 0.5], wr = [px + 0.3 + lift * 0.4, -1.4 - lift];
        mem(g, S, el, 1.9, 2, 1.05, c, 0.4, false);
        mem(g, el, wr, 0.95, 0.85, 0.7, c, 0.3, false);
        poly(g, c, [[wr[0] - 0.8, wr[1]], [wr[0] + 0.7, wr[1]], [px + 1.6, -lift], [px - 0.8, -lift]]);
      } else {
        const H = [-5.4, -6.4 + by], px = -5.6 + sw * 3.4;
        const kn = [-4 + sw * 1.2, -4 - lift * 0.3 + by * 0.6], hk = [px - 1.3, -2.4 - lift];
        mem(g, H, kn, 2.4, 2.5, 1.2, c, 0.42, false);
        mem(g, kn, hk, 1.1, 1, 0.65, c, 0.4, false);
        mem(g, hk, [px, -0.9 - lift], 0.65, 0.65, 0.6, c, 0.5, false);
        poly(g, c, [[px - 0.8, -1.2 - lift], [px + 0.6, -1.2 - lift], [px + 1.5, -lift], [px - 0.8, -lift]]);
      }
    };
    patte(false, Math.PI * 1.25, true); patte(true, Math.PI * 0.3, true);
    // queue : en arrière quand il court, pendante au repos
    const wv = Math.sin(T * 0.09 + ph) * (0.6 + k * 0.6);
    const tx = -10.6 - k * 2.6, ty = -3.4 - k * 4 + wv;
    const queue = [[-7.4, -8.6 + by], [-9.8, -8.4 + by + wv * 0.3], [tx, ty], [-9.6, -5.8 + by + wv * 0.4], [-7.8, -6.4 + by]];
    poly(g, GRIS, queue); poly(g, OMBRE, [queue[2], queue[3], queue[4], [-8.6, -7.2 + by]]);
    poly(g, "rgba(245,237,186,.5)", [[tx, ty], [tx + 1.6, ty - 0.6 + k * 0.3], [tx + 1.3, ty + 0.9]]);
    // oreille du fond
    poly(g, MAUVE, B([[6.3, -12.2], [6.5, -15], [7.8, -12.5]]));
    // corps : poitrail profond, ventre rentré, croupe
    const corps = B([[-8.3, -7.6], [-6.4, -9], [-1.5, -8.6], [2.6, -9.7], [5.4, -10.8], [7.3, -9.5], [7.6, -6.8], [6.3, -4.2],
      [3.4, -4.7], [0, -5.7], [-3.4, -5.5], [-6.6, -4.6], [-8.5, -5.8]]);
    poly(g, GRIS, corps);
    poly(g, REFLET, B([[-8.3, -7.6], [-6.4, -9], [-1.5, -8.6], [2.6, -9.7], [5.4, -10.8], [5.6, -9.2], [2.4, -8.1], [-1.5, -7.5], [-6.2, -7.7]]));
    poly(g, OMBRE, B([[7.6, -6.8], [6.3, -4.2], [3.4, -4.7], [0, -5.7], [-3.4, -5.5], [-6.6, -4.6], [-8.5, -5.8], [-6, -6.3], [-2, -6.7], [2.5, -6.1], [5.6, -6.4]]));
    trait(g, TRAIT, 0.4, B([[-0.8, -7.2], [0.4, -5.9]])); trait(g, TRAIT, 0.4, B([[1.2, -7.4], [2.4, -6]]));   // côtes
    // pattes du devant (côté proche) + cuisse arrière musclée
    patte(false, 0, false); patte(true, Math.PI * 1.05, false);
    poly(g, REFLET, B([[-7.6, -7.4], [-5.2, -7.8], [-3.8, -6.2], [-6.2, -5.6]]));
    // crinière en pointes le long du dos et de la nuque
    poly(g, MAUVE, B([[-4.2, -8.7], [-2.8, -9.9], [-1.8, -8.9], [-0.2, -10.4], [0.9, -9.3], [2.3, -11], [3.3, -9.9], [4.5, -11.8], [5.5, -10.7],
      [6.6, -11.5], [7.2, -9.6], [5, -8.6], [2, -8.3], [-1.5, -8]]));
    // collerette claire sur le poitrail
    poly(g, "rgba(245,237,186,.38)", B([[7.3, -9.2], [7.7, -6.8], [6.4, -4.5], [6.1, -5.8], [5.2, -5.3], [5.8, -7.2], [5, -7.6]]));
    // tête (légère oscillation), museau long, mâchoire
    const hb = Math.sin(ph * 2) * 0.35 * k;
    const H = (pts) => pts.map((p) => [p[0], p[1] + by + hb]);
    const snarl = o.menace;
    poly(g, GRIS, H([[5.5, -11.3], [6.8, -12.7], [8.6, -12.7], [9.8, -11.7], [12.6, -10.5], [13.3, -9.7], [12.9, -8.9],
      [10.4, -8.5], [9, -7.6], [7.2, -7.8], [5.9, -9]]));
    poly(g, REFLET, H([[6.8, -12.7], [8.6, -12.7], [9.8, -11.7], [12.6, -10.5], [12.3, -10.1], [9.6, -11], [7.4, -11.6]]));
    poly(g, OMBRE, H([[9, -7.6], [7.2, -7.8], [5.9, -9], [7.6, -9.5], [10.3, -8.8]]));
    poly(g, "rgba(245,237,186,.4)", H([[8.4, -9.4], [7, -7.9], [7.9, -8.5], [7.2, -7.1], [8.8, -8.2]]));   // joue
    if (snarl) { // gueule ouverte, crocs
      poly(g, NOIR, H([[12.9, -8.9], [10.2, -8.6], [10.8, -7.7], [12.3, -8.1]]));
      poly(g, CREME, H([[12.2, -8.9], [12.5, -8.9], [12.3, -8.2]])); poly(g, CREME, H([[10.9, -8.7], [11.2, -8.7], [11, -8.1]]));
    } else trait(g, NOIR, 0.35, H([[12.9, -8.95], [10.4, -8.6]]));
    poly(g, NOIR, H([[12.7, -10.4], [13.5, -9.9], [13.3, -9.3], [12.6, -9.5]]));          // truffe
    poly(g, snarl ? ORANGE : LIME, H([[9.1, -11.2], [10.6, -11], [10.2, -10.4], [9.2, -10.6]]));   // œil
    g.fillStyle = NOIR; const pe = H([[9.75, -10.95]])[0]; g.fillRect(pe[0], pe[1], 0.5, 0.5);
    trait(g, TRAIT, 0.45, H([[8.7, -11.8], [10.8, -11.25]]));                               // arcade
    // oreille proche
    poly(g, GRIS, H([[6.9, -12.3], [7.9, -15.4], [8.9, -12.4]]));
    poly(g, OMBRE, H([[7.5, -12.6], [7.9, -14.5], [8.3, -12.6]]));
    return -15.8;
  }

  // de face (il vient vers toi) ou de dos (il s'en va)
  function loupFace(g, e, o, dos) {
    const T = o.t, m = e._anim, k = m.g, ph = m.ph;
    const by = -Math.abs(Math.sin(ph)) * 0.7 * k + Math.sin(T * 0.07 + ph) * 0.15 * (1 - k);
    const lift = (i) => Math.max(0, Math.sin(ph + (i > 0 ? Math.PI : 0))) * 1.5 * k;
    // pattes arrière qui dépassent sur les côtés
    for (const i of [-1, 1]) {
      const l = lift(-i);
      mem(g, [i * 3.6, -6 + by], [i * 4.4, -0.8 - l], 2, 1.4, 0.75, dos ? GRIS : MAUVE, 0.35, false);
      poly(g, dos ? GRIS : MAUVE, [[i * 4.4 - 0.9, -1.2 - l], [i * 4.4 + 0.9, -1.2 - l], [i * 4.4 + 1, -l], [i * 4.4 - 1, -l]]);
    }
    if (dos) { // croupe, queue relevée, tête et oreilles au-delà
      poly(g, MAUVE, [[-2.4, -12.4 + by], [-3.2, -15.2 + by], [-1.2, -12.8 + by]]); poly(g, MAUVE, [[2.4, -12.4 + by], [3.2, -15.2 + by], [1.2, -12.8 + by]]);
      poly(g, GRIS, [[-3, -9.6 + by], [-2.6, -13 + by], [0, -13.8 + by], [2.6, -13 + by], [3, -9.6 + by]]);
      const r = [[-4.6, -8.6 + by], [-3.8, -10.4 + by], [3.8, -10.4 + by], [4.6, -8.6 + by], [4.2, -4.2 + by], [0, -3.6 + by], [-4.2, -4.2 + by]];
      poly(g, GRIS, r); poly(g, OMBRE, [r[2], r[3], r[4], r[5], [0.6, -9.6 + by]]); poly(g, REFLET, [r[0], r[1], [-0.6, -10 + by], [-1.4, -6 + by], [-3.8, -5.4 + by]]);
      poly(g, MAUVE, [[-3, -10.3 + by], [-1.6, -11.6 + by], [0, -10.4 + by], [1.6, -11.6 + by], [3, -10.3 + by], [0, -9 + by]]);
      trait(g, MAUVE, 1.2, [[0, -10 + by], [0, -6.6 + by]]);                                                   // échine
      // queue relevée, plus sombre que le dos pour s'en détacher
      const wv = Math.sin(T * 0.12 + ph) * 1.2;
      const q = [[-1.3, -7.4 + by], [1.3, -7.4 + by], [2 + wv, -12 + by], [1 + wv * 1.2, -16.4 + by], [-0.8 + wv, -14.6 + by], [-1.6 + wv * 0.5, -11 + by]];
      poly(g, MAUVE, q); poly(g, REFLET, [q[0], q[5], q[4], [0 + wv * 0.6, -12 + by]]);
      poly(g, "rgba(245,237,186,.6)", [q[3], q[4], [0.4 + wv, -14.6 + by], [1.6 + wv, -14.8 + by]]);
      return -17;
    }
    // poitrail et épaules
    const ch = [[-4.8, -9.8 + by], [4.8, -9.8 + by], [5.2, -6.6 + by], [3.4, -3.8 + by], [-3.4, -3.8 + by], [-5.2, -6.6 + by]];
    poly(g, GRIS, ch); poly(g, REFLET, [ch[0], [-0.4, -9.8 + by], [-1, -4 + by], ch[4], ch[5]]); poly(g, OMBRE, [[1.4, -9.8 + by], ch[1], ch[2], ch[3], [1.2, -3.8 + by]]);
    poly(g, "rgba(245,237,186,.4)", [[-2.6, -8.6 + by], [2.6, -8.6 + by], [1.6, -4.4 + by], [0.6, -5.6 + by], [0, -3.8 + by], [-0.6, -5.6 + by], [-1.6, -4.4 + by]]);
    // pattes avant
    for (const i of [-1, 1]) {
      const l = lift(i), sh = [i * 2.5, -6.4 + by], el = [i * 2.7, -3.4 - l * 0.5], ft = [i * 2.5, -1.2 - l];
      mem(g, sh, el, 1.8, 1.8, 1, GRIS, 0.35, false); mem(g, el, ft, 1, 0.9, 0.75, GRIS, 0.35, false);
      poly(g, GRIS, [[ft[0] - 1, ft[1]], [ft[0] + 1, ft[1]], [ft[0] + 1.2, -l], [ft[0] - 1.2, -l]]);
      g.fillStyle = TRAIT; g.fillRect(ft[0] - 0.15, -l - 0.9, 0.3, 0.8);
    }
    // tête
    const hy = -11.6 + by + Math.sin(ph * 2) * 0.3 * k;
    for (const i of [-1, 1]) {
      poly(g, GRIS, [[i * 1.6, hy - 2.6], [i * 3.4, hy - 6.2], [i * 3.9, hy - 1.8]]);
      poly(g, OMBRE, [[i * 2.2, hy - 2.6], [i * 3.3, hy - 5.2], [i * 3.4, hy - 2.2]]);
    }
    const tete = [[-3.6, hy - 2.2], [-1.6, hy - 3.4], [1.6, hy - 3.4], [3.6, hy - 2.2], [4.2, hy + 0.6], [2, hy + 2.4], [-2, hy + 2.4], [-4.2, hy + 0.6]];
    poly(g, GRIS, tete);
    poly(g, REFLET, [tete[0], tete[1], [0, hy - 3.4], [-0.4, hy - 0.6], [-3.2, hy - 0.2]]);
    poly(g, OMBRE, [[1.4, hy - 0.4], tete[3], tete[4], tete[5]]);
    poly(g, MAUVE, [[-1.2, hy - 3.4], [0, hy - 1], [1.2, hy - 3.4]]);                                         // front sombre
    for (const i of [-1, 1]) poly(g, "rgba(245,237,186,.4)", [[i * 3.8, hy], [i * 5.2, hy + 1.4], [i * 3.8, hy + 1.2], [i * 4.4, hy + 2.6], [i * 2.4, hy + 2]]);   // joues
    const mz = [[-1.6, hy + 0.2], [1.6, hy + 0.2], [1.3, hy + 3.6], [-1.3, hy + 3.6]];
    poly(g, GRIS, mz); poly(g, REFLET, [mz[0], [0, hy + 0.2], [0, hy + 3.6], mz[3]]); poly(g, OMBRE, [[0.6, hy + 2.8], [1.3, hy + 3.6], [-1.3, hy + 3.6]]);
    poly(g, NOIR, [[-0.9, hy + 2.6], [0.9, hy + 2.6], [0.6, hy + 3.4], [-0.6, hy + 3.4]]);                 // truffe
    if (o.menace) { poly(g, NOIR, [[-1.1, hy + 3.8], [1.1, hy + 3.8], [0.7, hy + 4.6], [-0.7, hy + 4.6]]); g.fillStyle = CREME; g.fillRect(-0.9, hy + 3.8, 0.35, 0.6); g.fillRect(0.55, hy + 3.8, 0.35, 0.6); }
    for (const i of [-1, 1]) {
      poly(g, o.menace ? ORANGE : LIME, [[i * 0.9, hy - 0.6], [i * 2.6, hy - 1.1], [i * 2.4, hy - 0.1], [i * 1.1, hy + 0.1]]);
      g.fillStyle = NOIR; g.fillRect(i * 1.7 - 0.25, hy - 0.8, 0.5, 0.6);
    }
    return hy - 6.6;
  }

  // ================================================================= BRUTE
  const PEAU = OLIVE, CUIR = BRUN, CAPE = ROUGE, FER = GRIS, OS = CREME;

  function brute(g, e, o) {
    const T = o.t, m = e._anim, k = m.g, ph = m.ph;
    const s = cote(e.dir), dos = e.dir === "up";
    const ch = e.ch && e.ch.st;
    const fonce = ch === "windup" || ch === "dash" ? 1 : 0;      // tête baissée, cornes en avant
    const rage = e.comportement === "charge";
    const br = Math.sin(T * 0.08) * 0.5;
    const bob = -Math.abs(Math.sin(ph)) * 0.9 * k;
    const crouch = fonce * 1.6;
    const A = { T, k, ph, br, fonce, rage, hipY: -10.4 + bob + crouch * 0.6, shY: -23 + br * 0.5 + bob + crouch };
    if (s) { g.save(); g.scale(s, 1); const h = bruteProfil(g, A); g.restore(); return h; }
    return bruteFace(g, A, dos);
  }

  function cornes(g, hx, hy, i, sc) {
    const c = [[hx + i * 2, hy - 2.9], [hx + i * 3.8, hy - 2.5], [hx + i * 6.6 * sc, hy - 4.4], [hx + i * 7.6 * sc, hy - 9.4], [hx + i * 5.4 * sc, hy - 6], [hx + i * 2.6, hy - 4.6]];
    poly(g, OS, c);
    poly(g, OMBRE, [c[1], c[2], [hx + i * 6.4 * sc, hy - 6.6], [hx + i * 4.4 * sc, hy - 4.4]]);
    for (let j = 1; j <= 3; j++) {  // anneaux de la corne
      const t = j / 4.2;
      trait(g, TRAIT, 0.35, [[hx + i * (2.3 + 3.6 * t * sc), hy - 3.6 - 2.6 * t], [hx + i * (3.6 + 3.4 * t * sc), hy - 2.6 - 2.4 * t]]);
    }
  }

  function bruteFace(g, A, dos) {
    const { T, k, ph, hipY, shY, fonce, rage } = A;
    const half = 10.2, waist = 5.8;
    // cape d'Aldric en lambeaux (derrière, sauf de dos)
    const cape = (devant) => {
      const top = shY + 0.6, w = devant ? 10.6 : 11.6, bas = devant ? -1.8 : -1.2;
      const pts = [[-7.6, top], [7.6, top], [w, shY + 8], ...dents(w + 0.4, -w - 0.4, bas, 9, -2.2, T, 0), [-w, shY + 8]];
      poly(g, CAPE, pts);
      poly(g, OMBRE, [[1.5, top], [7.6, top], [w, shY + 8], [w + 0.4, bas], [2, bas]]);
      if (devant) for (const x of [-6.4, -2.2, 2.4, 6.6]) trait(g, TRAIT, 0.45, [[x * 0.7, top + 2], [x, bas - 1.4]]);
      g.fillStyle = REFLET; g.fillRect(-7, top, 5, 1);
    };
    if (!dos) cape(false);
    // jambes courtes et massives, pieds nus griffus
    for (const i of [-1, 1]) {
      const l = Math.max(0, Math.sin(ph + (i > 0 ? Math.PI : 0))) * 1.8 * k;
      const hp = [i * 3.6, hipY], fx = i * 4.6, ay = -2.2 - l;
      const kn = [i * (4.8 + A.fonce * 0.6), (hipY + ay) / 2 - l * 0.3];
      mem(g, hp, kn, 2.7, 3, 2, PEAU, 0.36, false);
      mem(g, kn, [fx, ay], 2, 2.3, 1.5, PEAU, 0.3, false);
      poly(g, PEAU, [[fx - 2, ay - 0.4], [fx + 2, ay - 0.4], [fx + 2.8, -l], [fx - 2.8, -l]]);
      poly(g, OMBRE, [[fx + 0.4, ay - 0.4], [fx + 2, ay - 0.4], [fx + 2.8, -l], [fx + 0.4, -l]]);
      if (!dos) for (const c of [-1.8, 0, 1.8]) poly(g, OS, [[fx + c - 0.45, -l - 0.3], [fx + c + 0.45, -l - 0.3], [fx + c, -l + 0.6]]);
    }
    // pagne de cuir + ceinture
    const pg = [[-6.2, hipY - 0.4], [6.2, hipY - 0.4], [6.8, hipY + 3.4], ...dents(6.4, -6.4, hipY + 5.4, 6, 1.2, T, 2), [-6.8, hipY + 3.4]];
    poly(g, CUIR, pg); poly(g, OMBRE, [[1, hipY - 0.4], pg[1], pg[2], [6.4, hipY + 5.4], [1, hipY + 5.4]]);
    // torse en V
    const tp = [[-3, shY - 1.6], [-half + 1.6, shY - 0.2], [-half, shY + 2], [-half + 1.4, shY + 6], [-waist, hipY - 1.6], [-waist - 0.4, hipY + 0.4],
      [waist + 0.4, hipY + 0.4], [waist, hipY - 1.6], [half - 1.4, shY + 6], [half, shY + 2], [half - 1.6, shY - 0.2], [3, shY - 1.6]];
    poly(g, PEAU, tp);
    g.save(); g.beginPath(); g.moveTo(tp[0][0], tp[0][1]); for (const p of tp) g.lineTo(p[0], p[1]); g.closePath(); g.clip();
    g.fillStyle = REFLET; g.fillRect(-half - 1, shY - 2, half * 0.75, hipY - shY + 4);
    g.fillStyle = OMBRE; g.fillRect(half * 0.28, shY - 2, half + 1, hipY - shY + 4);
    if (!dos) {
      poly(g, REFLET, [[-half + 1.8, shY + 1.4], [-0.6, shY + 1.8], [-0.6, shY + 5.4], [-half + 2.2, shY + 4.6]]);       // pectoral éclairé
      trait(g, TRAIT, 0.5, [[-half + 2, shY + 4.8], [-0.5, shY + 6], [0.5, shY + 6], [half - 2, shY + 4.8]]);
      trait(g, TRAIT, 0.45, [[0, shY + 1.6], [0, hipY - 2]]);
      for (let j = 0; j < 3; j++) { const y = shY + 8 + j * 2.2; trait(g, TRAIT, 0.4, [[-3.2, y], [-0.6, y + 0.3]]); trait(g, TRAIT, 0.4, [[0.6, y + 0.3], [3.2, y]]); }
      trait(g, "rgba(245,237,186,.4)", 0.5, [[-5, shY + 3], [1.8, shY + 8.6]]);   // vieille cicatrice
    } else {
      trait(g, TRAIT, 0.5, [[0, shY + 1], [0, hipY - 1.6]]);
      trait(g, TRAIT, 0.45, [[-1, shY + 5.4], [-half + 2.2, shY + 3]]); trait(g, TRAIT, 0.45, [[1, shY + 5.4], [half - 2.2, shY + 3]]);
    }
    g.restore();
    // trapèzes énormes : la tête s'enfonce dans les épaules
    poly(g, PEAU, [[-2.8, shY - 3.6], [2.8, shY - 3.6], [7, shY - 0.4], [-7, shY - 0.4]]);
    poly(g, OMBRE, [[0.8, shY - 3.6], [2.8, shY - 3.6], [7, shY - 0.4], [1.4, shY - 0.4]]);
    // baudrier : de l'épaulière à la hanche
    if (!dos) { poly(g, PRUNE, [[-7.6, shY + 0.6], [-6, shY - 0.2], [waist + 0.4, hipY - 2.4], [waist - 1.4, hipY - 1.4]]); }
    // ceinture
    g.fillStyle = PRUNE; g.fillRect(-waist - 0.6, hipY - 2.2, (waist + 0.6) * 2, 1.8);
    g.fillStyle = REFLET; g.fillRect(-waist - 0.6, hipY - 2.2, (waist + 0.6) * 2, 0.4);
    if (!dos) { poly(g, OS, [[-1.2, hipY - 2.6], [1.2, hipY - 2.6], [1, hipY - 0.2], [-1, hipY - 0.2]]); g.fillStyle = NOIR; g.fillRect(-0.7, hipY - 1.9, 0.5, 0.5); g.fillRect(0.2, hipY - 1.9, 0.5, 0.5); }
    // bras (poings énormes, brassards cloutés)
    for (const i of [-1, 1]) {
      const swing = Math.sin(ph + (i > 0 ? 0 : Math.PI)) * 1.4 * k;
      const sh = [i * (half - 1.6), shY + 1.6];
      const el = [i * (half + 1.5), shY + 7.2 + swing * 0.3];
      const hd = fonce ? [i * (half - 0.6), shY + 12] : [i * (half + 1.3), shY + 12.8 + swing];
      mem(g, sh, el, 3, 3.3, 2.1, PEAU, 0.42, false);
      mem(g, el, hd, 2.2, 2.7, 1.8, PEAU, 0.3, false);
      const b0 = [el[0] + (hd[0] - el[0]) * 0.35, el[1] + (hd[1] - el[1]) * 0.35], b1 = [el[0] + (hd[0] - el[0]) * 0.82, el[1] + (hd[1] - el[1]) * 0.82];
      mem(g, b0, b1, 2.6, 2.7, 2.4, FER, 0.5, false);
      epine(g, b0[0] + i * 2.2, (b0[1] + b1[1]) / 2, i > 0 ? 0 : Math.PI, 1.8, 0.55, FER);
      const f = [[hd[0] - 2.2, hd[1] - 0.6], [hd[0] + 2.2, hd[1] - 0.6], [hd[0] + 2.5, hd[1] + 2], [hd[0] + 1.6, hd[1] + 3], [hd[0] - 1.6, hd[1] + 3], [hd[0] - 2.5, hd[1] + 2]];
      poly(g, PEAU, f); poly(g, OMBRE, [[hd[0] + 0.4, hd[1] - 0.6], f[1], f[2], f[3], [hd[0] + 0.4, hd[1] + 3]]);
      if (!dos) for (const c of [-1.2, 0, 1.2]) trait(g, TRAIT, 0.3, [[hd[0] + c, hd[1] + 1.6], [hd[0] + c, hd[1] + 2.9]]);
    }
    // épaulière cloutée (une seule : l'épaule gauche)
    {
      const x = -(half - 1.2), y = shY + 0.4;
      const p1 = [[x - 3.6, y + 0.4], [x - 1, y - 2.2], [x + 2.6, y - 1.4], [x + 3.2, y + 1.4], [x - 0.2, y + 3]];
      poly(g, FER, p1); poly(g, REFLET, [p1[0], p1[1], p1[2], [x, y + 0.2]]); poly(g, OMBRE, [[x, y + 0.6], p1[2], p1[3], p1[4]]);
      epine(g, x - 1.2, y - 1.6, -Math.PI * 0.62, 2.8, 0.7, FER); epine(g, x + 1.4, y - 1.2, -Math.PI * 0.42, 2.4, 0.6, FER);
      g.fillStyle = CREME; g.fillRect(x - 2.2, y + 0.6, 0.5, 0.5); g.fillRect(x + 1.6, y + 0.8, 0.5, 0.5);
    }
    if (dos) cape(true);
    // tête : petite, mâchoire large, front bas
    const hx = 0, hy = shY - 4 + fonce * 2.2 + A.br * 0.2;
    for (const i of [-1, 1]) poly(g, PEAU, [[hx + i * 3.6, hy - 0.4], [hx + i * 6.2, hy - 1.6], [hx + i * 3.9, hy + 1.2]]);   // oreilles pointues
    const tt = [[-3, hy - 3.6], [3, hy - 3.6], [3.8, hy - 1.4], [4.3, hy + 1.6], [3.1, hy + 3.5], [-3.1, hy + 3.5], [-4.3, hy + 1.6], [-3.8, hy - 1.4]];
    poly(g, PEAU, tt);
    poly(g, REFLET, [tt[0], [0, hy - 3.6], [-0.4, hy - 1.2], tt[7]]);
    poly(g, OMBRE, [[1.2, hy - 1.2], tt[2], tt[3], tt[4], [1.2, hy + 3.5]]);
    if (!dos) {
      poly(g, OMBRE, [[-3.6, hy - 1.4], [3.6, hy - 1.4], [3.2, hy - 0.2], [-3.2, hy - 0.2]]);                 // arcade lourde
      trait(g, "rgba(157,48,59,.7)", 0.7, [[-3.4, hy + 0.2], [3.4, hy + 0.2]]);                              // peinture de guerre
      const yc = rage ? ROSE : ORANGE;
      for (const i of [-1, 1]) {
        poly(g, yc, [[hx + i * 0.6, hy - 0.4], [hx + i * 2.4, hy - 0.8], [hx + i * 2.2, hy + 0.3], [hx + i * 0.8, hy + 0.3]]);
        if (rage) { g.fillStyle = CREME; g.fillRect(hx + i * 1.5 - 0.2, hy - 0.4, 0.4, 0.4); }
      }
      poly(g, OMBRE, [[-1.1, hy + 0.6], [1.1, hy + 0.6], [1.4, hy + 1.6], [-1.4, hy + 1.6]]);                // nez épaté
      trait(g, NOIR, 0.45, [[-2.4, hy + 2.3], [2.4, hy + 2.3]]);                                            // mâchoire inférieure
      for (const i of [-1, 1]) poly(g, OS, [[i * 1.6, hy + 2.5], [i * 2.4, hy + 2.5], [i * 2.1, hy + 0.5]]); // défenses
    }
    for (const i of [-1, 1]) cornes(g, hx, hy, i, 1);
    return hy - 9.8;
  }

  function bruteProfil(g, A) {
    const { T, k, ph, hipY, shY, fonce, rage } = A;
    // cape qui flotte en arrière
    const fl = k * 2.4 + fonce * 2;
    const cp = [[-3, shY + 0.2], [1.2, shY - 0.6], [-1.6, shY + 8], ...dents(-2.6, -10.6 - fl, -1.4 - fl * 0.6, 6, -2, T, 1), [-8.8 - fl, shY + 6]];
    poly(g, CAPE, cp); poly(g, OMBRE, [cp[0], [-1.6, shY + 8], [-2.6, -1.4], [-5, -1.4], [-5.4, shY + 4]]);
    // membres du fond
    const jambe = (i, far) => {
      const a = ph + (i > 0 ? 0 : Math.PI), sw = Math.sin(a) * k, l = Math.max(0, -Math.cos(a)) * 1.8 * k;
      const fx = 0.6 + sw * 4.2, ay = -2.2 - l, kn = [1.8 + sw * 2 + fonce * 1.2, (hipY + ay) / 2 - l * 0.4];
      mem(g, [0, hipY], kn, 2.8, 3, 2, PEAU, 0.36, far);
      mem(g, kn, [fx, ay], 2, 2.3, 1.5, PEAU, 0.3, far);
      poly(g, PEAU, [[fx - 2, ay - 0.4], [fx + 1.6, ay - 0.4], [fx + 3.8, -l], [fx - 2.2, -l]]);
      if (far) poly(g, LOIN, [[fx - 2, ay - 0.4], [fx + 1.6, ay - 0.4], [fx + 3.8, -l], [fx - 2.2, -l]]);
      poly(g, OS, [[fx + 3.2, -l - 0.6], [fx + 4.4, -l], [fx + 3, -l]]);
    };
    const bras = (i, far) => {
      const a = (far ? 1 : -1) * Math.sin(ph) * 0.55 * k + fonce * 0.5;
      const sh = [0.6, shY + 2], el = [sh[0] + Math.sin(a) * 3.6, sh[1] + Math.cos(a) * 5.4];
      const hd = [sh[0] + Math.sin(a * 1.5 + fonce * 0.3) * 7.4, sh[1] + Math.cos(a * 1.5) * 10.6];
      mem(g, sh, el, 3, 3.3, 2.1, PEAU, 0.42, far);
      mem(g, el, hd, 2.2, 2.7, 1.8, PEAU, 0.3, far);
      const b0 = [el[0] + (hd[0] - el[0]) * 0.35, el[1] + (hd[1] - el[1]) * 0.35], b1 = [el[0] + (hd[0] - el[0]) * 0.82, el[1] + (hd[1] - el[1]) * 0.82];
      mem(g, b0, b1, 2.6, 2.7, 2.4, FER, 0.5, far);
      const f = [[hd[0] - 2.2, hd[1] - 0.6], [hd[0] + 2.2, hd[1] - 0.6], [hd[0] + 2.6, hd[1] + 2.2], [hd[0] + 1.4, hd[1] + 3], [hd[0] - 1.8, hd[1] + 2.8]];
      poly(g, PEAU, f); poly(g, far ? LOIN : OMBRE, f);
    };
    bras(-1, true); jambe(-1, true);
    jambe(1, false);
    // pagne
    const pg = [[-4.2, hipY - 0.4], [4.6, hipY - 0.4], [5.4, hipY + 3.6], ...dents(4.8, -4.4, hipY + 5.4, 5, 1.2, T, 2)];
    poly(g, CUIR, pg); poly(g, OMBRE, [[-4.2, hipY - 0.4], [-1, hipY - 0.4], [-1, hipY + 5.4], [-4.4, hipY + 5.4]]);
    // torse de profil : poitrine bombée, dos voûté
    const tp = [[-3.6, shY - 1], [1.6, shY - 1.8], [5.8, shY + 1.4], [6.2, shY + 6], [4.4, hipY - 2.4], [5, hipY + 0.4], [-3.8, hipY + 0.4], [-3.4, hipY - 2], [-5, shY + 4], [-5.4, shY + 1]];
    poly(g, PEAU, tp);
    poly(g, REFLET, [tp[1], tp[2], [5.6, shY + 4.6], [1.6, shY + 4], [-1, shY + 0.4]]);
    poly(g, OMBRE, [[-3.4, hipY - 2], [-5, shY + 4], [-5.4, shY + 1], [-3.6, shY + 3], [-1.6, hipY - 2]]);
    trait(g, TRAIT, 0.5, [[6, shY + 6], [2.6, shY + 5.4]]);
    for (let j = 0; j < 3; j++) trait(g, TRAIT, 0.4, [[4.4, shY + 8.2 + j * 2.1], [2.6, shY + 8.4 + j * 2.1]]);
    poly(g, PEAU, [[-5.2, shY + 1], [-1.4, shY - 3.8], [2.6, shY - 2.6], [2.2, shY]]);                           // bosse des trapèzes
    poly(g, OMBRE, [[-5.2, shY + 1], [-1.4, shY - 3.8], [-0.6, shY - 1.4]]);
    g.fillStyle = PRUNE; g.fillRect(-4, hipY - 2.2, 9.4, 1.8); g.fillStyle = REFLET; g.fillRect(-4, hipY - 2.2, 9.4, 0.4);
    // tête projetée en avant (encore plus quand il charge)
    const hx = 2.4 + fonce * 1.8, hy = shY - 3 + fonce * 2.6 + A.br * 0.2;
    poly(g, PEAU, [[hx - 1.6, hy], [hx - 4, hy - 1.4], [hx - 2, hy + 1.4]]);                                   // oreille
    const tt = [[hx - 2.8, hy - 3.4], [hx + 2, hy - 3.6], [hx + 3.4, hy - 1.4], [hx + 3.1, hy - 0.5], [hx + 3.9, hy + 0.9], [hx + 3.3, hy + 1.5],
      [hx + 4.1, hy + 2.4], [hx + 3.5, hy + 3.7], [hx - 1.4, hy + 3.5], [hx - 3.2, hy + 1]];
    poly(g, PEAU, tt);
    poly(g, REFLET, [tt[0], tt[1], tt[2], [hx + 1, hy - 1.6], [hx - 2.4, hy - 1.4]]);
    poly(g, OMBRE, [[hx - 1.4, hy + 3.5], [hx + 3.5, hy + 3.7], [hx + 3.9, hy + 2.6], [hx, hy + 1.8], [hx - 3.2, hy + 1]]);
    poly(g, OMBRE, [[hx + 0.6, hy - 1.5], [hx + 3.4, hy - 1.4], [hx + 3.1, hy - 0.4], [hx + 0.8, hy - 0.4]]);   // arcade
    trait(g, "rgba(157,48,59,.7)", 0.7, [[hx - 0.4, hy + 0.1], [hx + 3, hy + 0.1]]);
    poly(g, rage ? ROSE : ORANGE, [[hx + 1.6, hy - 0.5], [hx + 2.9, hy - 0.7], [hx + 2.7, hy + 0.2], [hx + 1.7, hy + 0.2]]);
    trait(g, NOIR, 0.4, [[hx + 3.6, hy + 2.3], [hx + 1.4, hy + 2.4]]);
    poly(g, OS, [[hx + 3.3, hy + 2.6], [hx + 3.9, hy + 2.4], [hx + 3.9, hy + 0.2]]);                         // défense
    const cn = [[hx - 1.8, hy - 3.2], [hx + 0.9, hy - 3.6], [hx + 1.6, hy - 6], [hx + 3.8 + fonce * 1.2, hy - 8.6 + fonce * 1.2], [hx - 0.2, hy - 7], [hx - 1.8, hy - 5]];
    poly(g, OS, cn); poly(g, OMBRE, [cn[0], [hx - 0.4, hy - 3.4], [hx - 0.6, hy - 6.4], cn[4], cn[5]]);
    for (let j = 1; j <= 2; j++) trait(g, TRAIT, 0.35, [[hx - 1.4 + j * 0.8, hy - 3.6 - j * 1.4], [hx + 0.4 + j * 0.9, hy - 3.8 - j * 1.1]]);
    bras(1, false);
    return hy - 9;
  }

  // ================================================================= CHEVALIER DE RONCES
  // Écorce et ronces : jambes en fagots de branches avec racines, armure d'écorce fendue
  // (braise qui luit dans la fente), heaume d'écorce couronné d'épines, cape de feuilles,
  // vieille épée envahie de lierre.
  function ronces(ctx, x, y, o) {
    const T = o.t;
    const sway = Math.sin(T * 0.04) * 0.6;
    const fl = 0.75 + 0.25 * Math.sin(T * 0.3);
    const top = rendu(ctx, x, y, o.dpr, o, (g) => {
      const shY = -20.6, hipY = -10.6, hx = sway * 0.4, hy = -25.4;
      // cape de feuilles mortes, déchiquetée
      const cp = [[-6.4, shY], [6.4, shY], [9.6, -8], ...dents(10.2, -10.2, -3, 10, -2.4, T * 0.6, 0), [-9.6, -8]];
      poly(g, SAPIN, cp);
      poly(g, OMBRE, [[1, shY], cp[1], cp[2], [10.2, -3], [1.4, -3.8]]);
      for (let i = 0; i < 9; i++) {  // feuilles accrochées
        const lx = -8 + (i * 37 % 17), ly = shY + 3 + (i * 23 % 15);
        poly(g, i % 3 ? OLIVE : BRUN, [[lx, ly - 1], [lx + 0.9, ly], [lx, ly + 1], [lx - 0.9, ly]]);
      }
      // jambes : fagots de branches + racines au sol
      for (const i of [-1, 1]) {
        const hp = [i * 2.6, hipY], kn = [i * 3.3, -5.8], an = [i * 3, -1.6];
        mem(g, hp, kn, 1.9, 2.1, 1.4, PRUNE, 0.35, false);
        mem(g, kn, an, 1.4, 1.7, 1.1, PRUNE, 0.3, false);
        trait(g, MAUVE, 0.35, [[i * 2, hipY + 0.6], [i * 3.6, -4.8], [i * 2.6, -1.8]]);                         // fibres
        poly(g, MAUVE, [[an[0] - 1.3, -1.8], [an[0] + 1.3, -1.8], [an[0] + i * 3.8, 0.2], [an[0] + i * 1.4, -0.3], [an[0], 0.4], [an[0] - i * 1.2, -0.2], [an[0] - i * 2.4, 0.3]]);
        poly(g, OMBRE, [[an[0], -1.8], [an[0] + 1.3, -1.8], [an[0] + (i > 0 ? 3.8 : 1.4), 0.2], [an[0], 0.4]]);
        trait(g, OLIVE, 0.5, [[hp[0] - 1.6, hipY + 1], [hp[0] + 1.8, hipY + 2.6]]); trait(g, OLIVE, 0.5, [[kn[0] - 1.4, kn[1] + 0.4], [kn[0] + 1.4, kn[1] + 1.8]]); // lierre
        epine(g, kn[0] + i * 1.4, kn[1] - 1, i > 0 ? -0.4 : Math.PI + 0.4, 1.6, 0.45);
        epine(g, i * 3.4, -3, i > 0 ? 0.2 : Math.PI - 0.2, 1.3, 0.4);
      }
      // torse d'écorce en V, plaques séparées par des fentes
      const tp = [[-2.4, shY - 1.6], [-7.4, shY - 0.6], [-8, shY + 1.4], [-6.6, shY + 5.2], [-4, hipY - 0.8], [-4.4, hipY + 1.2], [4.4, hipY + 1.2],
        [4, hipY - 0.8], [6.6, shY + 5.2], [8, shY + 1.4], [7.4, shY - 0.6], [2.4, shY - 1.6]];
      poly(g, MAUVE, tp);
      g.save(); g.beginPath(); g.moveTo(tp[0][0], tp[0][1]); for (const p of tp) g.lineTo(p[0], p[1]); g.closePath(); g.clip();
      g.fillStyle = REFLET; g.fillRect(-9, shY - 2, 6.4, 14); g.fillStyle = OMBRE; g.fillRect(2.4, shY - 2, 7, 14);
      for (const [a, b] of [[[-5.6, shY + 1], [-4.6, shY + 6.4]], [[-3, shY + 2], [-2.6, hipY]], [[3.4, shY + 1.4], [2.8, hipY + 0.6]], [[5.8, shY + 2.2], [4.6, shY + 7]]])
        trait(g, PRUNE, 0.55, [a, [(a[0] + b[0]) / 2 + 0.4, (a[1] + b[1]) / 2], b]);                                 // sillons
      trait(g, OLIVE, 0.6, [[-7.6, shY + 1], [7.4, hipY - 1.2]]);                                                     // lierre en écharpe
      g.restore();
      // fente de braise au milieu du torse
      const fente = [[-0.8, shY + 1.2], [0.6, shY + 3.2], [-0.4, shY + 5], [0.8, shY + 7], [0, hipY - 0.4]];
      trait(g, PRUNE, 1.1, fente);
      g.globalAlpha = fl; trait(g, ORANGE, 0.55, fente); trait(g, CREME, 0.2, fente.slice(1, 4)); g.globalAlpha = 1;
      // bras-branches, doigts en brindilles
      for (const i of [-1, 1]) {
        const sh = [i * 6.4, shY + 1], el = [i * 8.6, shY + 6.4], hd = [i * 8.4 + (i > 0 ? 0 : sway * 0.6), shY + 11.6];
        mem(g, sh, el, 1.7, 1.8, 1.2, PRUNE, 0.4, false);
        mem(g, el, hd, 1.2, 1.4, 0.9, PRUNE, 0.3, false);
        trait(g, OLIVE, 0.5, [[el[0] - 1.2, el[1] + 0.6], [el[0] + 1.2, el[1] + 2]]);
        epine(g, el[0] + i * 1.2, el[1] - 0.6, i > 0 ? -0.3 : Math.PI + 0.3, 1.6, 0.45);
        epine(g, sh[0] + i * 1.3, sh[1] + 3.6, i > 0 ? 0.3 : Math.PI - 0.3, 1.3, 0.4);
        if (i < 0) for (const d of [-0.8, 0, 0.8]) trait(g, MAUVE, 0.4, [hd, [hd[0] + d * 1.2, hd[1] + 2], [hd[0] + d * 1.6, hd[1] + 3.2]]);
      }
      // épée rouillée tenue pointe en bas, envahie de lierre
      {
        const ex = 8.4, ey = shY + 11.6;
        const lame = [[ex - 0.75, ey + 2], [ex + 0.75, ey + 2], [ex + 0.6, -1.6], [ex, 0.3], [ex - 0.6, -1.6]];
        poly(g, GRIS, lame); poly(g, REFLET, [lame[0], [ex, ey + 2], [ex, 0.3], lame[4]]); poly(g, OMBRE, [[ex + 0.15, ey + 2], lame[1], lame[2], lame[3]]);
        for (let j = 0; j < 3; j++) trait(g, OLIVE, 0.45, [[ex - 0.8, ey + 3.6 + j * 2.6], [ex + 0.8, ey + 4.6 + j * 2.6]]);
        poly(g, PRUNE, [[ex - 2.6, ey + 0.8], [ex + 2.6, ey + 0.8], [ex + 2.2, ey + 1.8], [ex - 2.2, ey + 1.8]]);       // garde
        for (const d of [-0.9, 0, 0.9]) trait(g, MAUVE, 0.45, [[ex - 0.4, ey - 0.8], [ex + d + 0.2, ey + 0.6]]);       // doigts serrés
        poly(g, MAUVE, [[ex - 0.6, ey - 2.6], [ex + 0.6, ey - 2.6], [ex + 0.4, ey - 1.4], [ex - 0.4, ey - 1.4]]);     // pommeau
      }
      // épaulières : nœuds de bois hérissés
      for (const i of [-1, 1]) {
        const x0 = i * 6.4, y0 = shY + 0.2;
        const p = [[x0 - i * 3, y0 + 0.4], [x0 - i * 1.4, y0 - 2], [x0 + i * 2, y0 - 1.6], [x0 + i * 3.4, y0 + 1.2], [x0 + i * 0.6, y0 + 2.8]];
        poly(g, MAUVE, p); poly(g, i < 0 ? REFLET : OMBRE, [p[0], p[1], [x0, y0]]); poly(g, OMBRE, [[x0, y0 + 0.4], p[2], p[3], p[4]]);
        epine(g, x0 - i * 0.6, y0 - 1.8, -Math.PI / 2 + i * 0.5, 2.6, 0.6);
        epine(g, x0 + i * 2.4, y0 - 0.8, -Math.PI / 2 + i * 1.1, 2.2, 0.55);
      }
      // heaume d'écorce
      const he = [[hx - 3.9, hy + 3.6], [hx - 4.1, hy - 0.4], [hx - 3.4, hy - 3.2], [hx, hy - 5], [hx + 3.4, hy - 3.2], [hx + 4.1, hy - 0.4], [hx + 3.9, hy + 3.6], [hx, hy + 4.4]];
      // couronne d'épines (derrière le haut du heaume)
      for (let i = -3; i <= 3; i++) {
        const bx = hx + i * 1.25, byy = hy - 4.4 + Math.abs(i) * 0.5;
        epine(g, bx, byy, -Math.PI / 2 + i * 0.28, 3 + ((i + 3) % 2) * 1.6, 0.6);
      }
      poly(g, MAUVE, he);
      poly(g, REFLET, [he[1], he[2], he[3], [hx - 0.4, hy - 1], [hx - 3, hy - 0.4]]);
      poly(g, OMBRE, [[hx + 0.4, hy - 4.6], he[4], he[5], he[6], he[7], [hx + 0.6, hy + 1]]);
      for (const d of [-2.2, 1, 2.8]) trait(g, PRUNE, 0.4, [[hx + d, hy - 3.4 + Math.abs(d) * 0.3], [hx + d - 0.3, hy - 1]]);   // écorce
      trait(g, OLIVE, 0.7, [[hx - 3.8, hy - 2.2], [hx, hy - 3], [hx + 3.8, hy - 2.2]]);                             // bandeau de lierre
      poly(g, NOIR, [[hx - 3, hy - 0.4], [hx + 3, hy - 0.4], [hx + 2.8, hy + 1], [hx - 2.8, hy + 1]]);              // fente de la visière
      poly(g, MAUVE, [[hx - 0.4, hy - 0.6], [hx + 0.4, hy - 0.6], [hx + 0.3, hy + 2.8], [hx - 0.3, hy + 2.8]]);     // nasal
      g.globalAlpha = fl;
      for (const i of [-1, 1]) { poly(g, ORANGE, [[hx + i * 0.8, hy - 0.1], [hx + i * 2.5, hy - 0.2], [hx + i * 2.3, hy + 0.7], [hx + i * 1, hy + 0.7]]); g.fillStyle = CREME; g.fillRect(hx + i * 1.6 - 0.25, hy + 0.05, 0.5, 0.4); }
      g.globalAlpha = 1;
      return hy - 9.6;
    });
    // lueur des braises (yeux + fente), par-dessus
    ctx.save(); ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    for (const [gx, gy, r, a] of [[x + sway * 0.4, y - 25.2, 9, 0.5], [x, y - 15.5, 7, 0.32]]) {
      const gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      gr.addColorStop(0, "rgba(255,140,40," + a * fl + ")"); gr.addColorStop(1, "rgba(255,140,40,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(gx, gy, r, 0, 7); ctx.fill();
    }
    ctx.restore();
    return top;
  }

  // ================================================================= entrée
  const PIEDS = { slime: 5, loup: 6.5, brute: 6.5 };   // décalage centre → pieds

  function dessiner(ctx, x, y, e, o) {
    suivre(e, o.t);
    const d = e.dessin;
    const loup = (g) => {
      const s = cote(e.dir);
      if (!s) return loupFace(g, e, o, e.dir === "up");
      g.save(); g.scale(s, 1); const h = loupProfil(g, e, o); g.restore(); return h;
    };
    const peindre = d === "loup" ? loup : d === "brute" ? (g) => brute(g, e, o) : (g) => slime(g, e, o);
    return rendu(ctx, x, y + (PIEDS[d] || 5), o.dpr, { hit: o.hit, epais: d === "brute" ? 0.5 : 0.45 }, peindre);
  }

  window.Ennemis = { dessiner, ronces };
})();
