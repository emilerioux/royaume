/* Personnages — un seul « mannequin » pour tout le monde (PNJ et chevalier).

   Proportions réalistes (≈ 1 tête pour 4), 4 directions (face, dos, profil gauche/droite),
   marche avec foulée et balancement des bras, respiration, clignement des yeux.
   Lumière en haut à gauche ; ombres légèrement violettes, lumières légèrement dorées
   (rampes « décalées en teinte », comme dans les tutoriels de pixel art de Lospec).

   Chaque personnage est d'abord dessiné dans une petite image, puis recopié avec un
   CONTOUR sombre tout autour : il se détache toujours du décor, même sur l'herbe.

   look (contenu/personnages.js) :
     peau, cheveux, coiffure ("court" | "long" | "chignon" | "nattes" | "chauve"), barbe,
     haut, bas, robe, tablier, chapeau ("bonnet" | "capuche"), accessoire ("baton" | "hache" | "rouleau"),
     enfant, vieux, carrure (largeur d'épaules, 1 = normal ; défaut selon le personnage)
   Formes anguleuses et musclées : membres en polygones (biceps, avant-bras, cuisses,
   mollets), torse en V, mâchoire carrée, armure en plaques à facettes.
   chevalier : armure: true, cape, tabard, plume
   pose : { dir, w (phase de marche), gait 0..1, breathe -1..1, blink, look -1..1, busy 0..1,
            flash (éclair rouge), flow (cape au vent), t (temps) } */
(() => {
  "use strict";

  // ---------------------------------------------------------------- couleurs décalées en teinte
  const memo = {};
  function rgb(hex) {
    if (hex[0] === "r") { const m = hex.match(/[\d.]+/g); return [+m[0], +m[1], +m[2]]; }
    const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  // k > 0 : vers une lumière chaude ; k < 0 : vers une ombre froide (violette)
  function ton(hex, k) {
    const key = hex + k;
    if (memo[key]) return memo[key];
    const c = rgb(hex);
    const t = k > 0 ? [255, 240, 200] : [52, 30, 50];
    const a = Math.abs(k);
    const o = c.map((v, i) => Math.round(v + (t[i] - v) * a));
    return (memo[key] = "#" + o.map((v) => v.toString(16).padStart(2, "0")).join(""));
  }

  // ---------------------------------------------------------------- petites formes
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function lin(g, x0, y0, x1, y1, cols) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c));
    return gr;
  }
  function boule(g, cx, cy, rx, ry, base) {
    const gr = g.createRadialGradient(cx - rx * 0.4, cy - ry * 0.45, 0.2, cx, cy, Math.max(rx, ry) * 1.1);
    gr.addColorStop(0, ton(base, 0.22)); gr.addColorStop(0.55, base); gr.addColorStop(1, ton(base, -0.35));
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill();
  }
  function trait(g, col, w, pts) {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  }

  function poly(g, col, pts) {
    g.fillStyle = col; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.fill();
  }
  // Ombres et reflets en transparence : la teinte du tissu reste la même (pas de
  // couleur intermédiaire que la palette enverrait vers une teinte étrangère).
  const OMBRE = "rgba(31,14,28,.34)", REFLET = "rgba(255,240,200,.22)", TRAIT = "rgba(31,14,28,.4)";
  // Membre « musclé » : un polygone à arêtes droites qui s'élargit (le muscle) à `bosse`
  // de sa longueur puis s'affine vers l'articulation. wa / wm / wb = demi-largeurs
  // au départ, au muscle, à l'arrivée. Ombre franche du côté droit/bas (lumière en haut
  // à gauche), reflet sur le haut du muscle du côté éclairé.
  function membre(g, ax, ay, bx, by, wa, wm, wb, col, bosse) {
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / l, uy = (by - ay) / l;
    ax -= ux * 0.3; ay -= uy * 0.3; bx += ux * 0.3; by += uy * 0.3;   // chevauche l'articulation
    let nx = -uy, ny = ux;
    if (nx < -1e-6 || (Math.abs(nx) < 1e-6 && ny < 0)) { nx = -nx; ny = -ny; }   // n → côté ombre
    const k = bosse || 0.4, mx = ax + (bx - ax) * k, my = ay + (by - ay) * k;
    const P = (x, y, d) => [x + nx * d, y + ny * d];
    poly(g, col, [P(ax, ay, wa), P(mx, my, wm), P(bx, by, wb), P(bx, by, -wb), P(mx, my, -wm), P(ax, ay, -wa)]);
    poly(g, OMBRE, [P(ax, ay, wa), P(mx, my, wm), P(bx, by, wb), P(bx, by, wb * 0.2), P(mx, my, wm * 0.12), P(ax, ay, wa * 0.25)]);
    poly(g, REFLET, [P(ax, ay, -wa), P(mx, my, -wm), P(mx, my, -wm * 0.5), P(ax, ay, -wa * 0.45)]);
  }

  const ACIER = "#9aa3ad", MAILLE = "#7d838c", CUIR = "#5a3e28", BOTTE = "#3a2a1e";

  // ---------------------------------------------------------------- jambes
  function botte(g, b, fx, fy, s) {
    if (s) {
      poly(g, b, [[fx - s * 1.2, fy - 3.4], [fx + s * 0.9, fy - 3.4], [fx + s * 1.1, fy - 1.8], [fx + s * 2.5, fy - 1.2], [fx + s * 2.7, fy], [fx - s * 1.4, fy]]);
      const x0 = Math.min(fx - s * 1.2, fx + s * 0.9);
      g.fillStyle = ton(b, 0.3); g.fillRect(x0, fy - 3.4, 2.1, 0.6);
      g.fillStyle = ton(b, -0.4); g.fillRect(Math.min(fx - s * 1.4, fx + s * 2.7), fy - 0.5, 4.1, 0.5);
    } else {
      poly(g, b, [[fx - 1.15, fy - 3.4], [fx + 1.15, fy - 3.4], [fx + 1.45, fy - 0.9], [fx + 1.3, fy], [fx - 1.3, fy], [fx - 1.45, fy - 0.9]]);
      g.fillStyle = ton(b, 0.3); g.fillRect(fx - 1.15, fy - 3.4, 2.3, 0.6);
      g.fillStyle = ton(b, 0.18); g.fillRect(fx - 1.2, fy - 2.6, 0.55, 1.9);
      g.fillStyle = ton(b, -0.4); g.fillRect(fx - 1.3, fy - 0.5, 2.6, 0.5);
    }
  }

  // Cinématique inverse à deux os : de l'articulation (ax, ay) vers la cible (tx, ty),
  // os de longueurs l1 puis l2 ; (bx, by) = côté vers lequel le coude / genou doit plier.
  // Renvoie [coudeX, coudeY, boutX, boutY] (le bout reste sur la droite vers la cible si trop loin).
  function ik(ax, ay, tx, ty, l1, l2, bx, by) {
    const dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy) || 0.001;
    const dd = Math.min(d, l1 + l2 - 0.02), ux = dx / d, uy = dy / d;
    const ca = Math.max(-1, Math.min(1, (l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd)));
    const a = Math.acos(ca);
    let best = null, bs = -1e9;
    for (const sg of [-1, 1]) {
      const c = Math.cos(a * sg), sn = Math.sin(a * sg);
      const ex = ax + l1 * (ux * c - uy * sn), ey = ay + l1 * (ux * sn + uy * c);
      const sc = (ex - (ax + tx) / 2) * bx + (ey - (ay + ty) / 2) * by;
      if (sc > bs) { bs = sc; best = [ex, ey]; }
    }
    return [best[0], best[1], ax + ux * dd, ay + uy * dd];
  }

  function jambes(g, L, P, A) {
    const { s, gait, w, hipY } = A;
    const K = L.armure;
    const leg = K ? MAILLE : (L.bas || "#4a3a2a");
    const boot = K ? "#5d646e" : BOTTE;
    const parJambe = (i, far) => {
      let fx, lift, fyo = 0, hx = s ? i * 0.5 : i * 1.55;
      const pd = A.rig && A.rig.pieds && A.rig.pieds[i];
      if (pd) {                                              // pose imposée (js/chevalier.js)
        fx = (s ? 0 : i * 1.75) + pd.dx; lift = pd.lift; fyo = pd.dy || 0;
        hx += A.rig.sway || 0;
      } else if (s) { fx = i * Math.sin(w) * 3.2 * gait; lift = Math.max(0, i * Math.cos(w)) * 1.4 * gait; }
      else { fx = i * 1.75 + Math.sin(w) * 0.35 * gait; lift = Math.max(0, Math.sin(w + (i > 0 ? Math.PI : 0))) * 1.7 * gait; }
      const fy = -lift + fyo, ay = fy - 2.8;               // pied, cheville
      const c = far ? ton(leg, -0.25) : leg;
      // genou : légèrement plié vers l'avant de profil, plus plié quand le pied se lève
      let kx = (hx + fx) / 2 + (s ? s * (0.5 + lift * 0.8) : i * 0.15);
      let ky = (hipY + ay) / 2 - lift * 0.3;
      if (pd && s) { const k = ik(hx, hipY, fx, ay, 2.95, 2.95, s, -0.2); kx = k[0]; ky = k[1]; }   // genou plié vers l'avant
      membre(g, hx, hipY, kx, ky, 1.65, 1.6, 1.05, c, 0.35);         // cuisse (quadriceps)
      membre(g, kx, ky, fx, ay, 1.05, 1.25, 0.72, c, 0.3);           // mollet
      if (K) { // jambière d'acier + genouillère anguleuse
        const st = far ? ton(ACIER, -0.3) : ACIER;
        membre(g, kx, ky + 0.5, fx, ay + 0.4, 1.15, 1.32, 0.95, st, 0.32);
        const cx = kx + (s ? s * 0.3 : 0);
        const kp = [[cx - 1.35, ky - 0.4], [cx, ky - 1.5], [cx + 1.35, ky - 0.4], [cx + 0.95, ky + 1], [cx - 0.95, ky + 1]];
        poly(g, st, kp); poly(g, REFLET, kp);
        poly(g, ton(st, -0.3), [[cx, ky - 0.3], [cx + 1.35, ky - 0.4], [cx + 0.95, ky + 1], [cx, ky + 1]]);
        g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(cx - 0.9, ky - 0.6, 0.9, 0.35);
      }
      botte(g, far ? ton(boot, -0.25) : boot, fx, fy, s);
    };
    if (s) { parJambe(-1, true); parJambe(1, false); }
    else if (A.rig && A.rig.pieds && (A.rig.pieds[-1].dy || 0) > (A.rig.pieds[1].dy || 0)) { parJambe(1, false); parJambe(-1, false); }
    else { parJambe(-1, false); parJambe(1, false); }
  }

  function robe(g, L, P, A) {
    const { s, sw, hipY, gait, w } = A;
    const c = L.bas || "#4a3a2a";
    // pieds qui dépassent quand on marche
    for (const i of [-1, 1]) {
      const lift = Math.max(0, Math.sin(w + (i > 0 ? Math.PI : 0))) * 1.2 * gait;
      const fx = s ? i * Math.sin(w) * 2 * gait : i * 1.6;
      const tx = fx + s * 0.5, y = -lift;
      poly(g, BOTTE, [[tx - 1.2, y - 1.9], [tx + 1.2, y - 1.9], [tx + 1.45 + s * 0.6, y], [tx - 1.45 + s * 0.6, y]]);
    }
    const hw = s ? 4.2 : 5.2, hem = -1.2;
    const off = sw * 0.9;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(-3.6, hipY - 1.5); g.lineTo(3.6, hipY - 1.5);
    g.quadraticCurveTo(hw - 0.5, hipY + 3, hw + off, hem);
    g.quadraticCurveTo(off, hem + 0.8, -hw + off, hem);
    g.quadraticCurveTo(-hw + 0.5, hipY + 3, -3.6, hipY - 1.5);
    g.fill();
    g.save(); g.clip();
    g.fillStyle = REFLET; g.fillRect(-hw - 2, hipY - 2, hw * 0.8, 12);
    g.fillStyle = OMBRE; g.fillRect(hw * 0.3, hipY - 2, hw + 2, 12);
    g.restore();
    // plis
    g.strokeStyle = ton(c, -0.3); g.lineWidth = 0.5;
    for (const x of [-2.2, 0.4, 2.6]) { g.beginPath(); g.moveTo(x * 0.7, hipY + 1); g.lineTo(x + off * 0.8, hem); g.stroke(); }
    g.fillStyle = ton(c, -0.35); g.fillRect(-hw + off, hem - 0.6, hw * 2, 0.7);
  }

  // ---------------------------------------------------------------- torse
  function torse(g, L, P, A) {
    const { s, back, hipY, shY, half, waist, musc } = A;
    const K = L.armure;
    const c = K ? MAILLE : (L.haut || "#6b8f6b");
    const cx = s ? s * 0.3 : 0;
    // Silhouette en V, toute en lignes droites : trapèzes → pointe d'épaule → aisselle →
    // taille étroite → hanches. De profil : poitrine bombée vers l'avant, dos droit.
    const pts = s ? [
      [cx - s * 2.7, shY + 0.4], [cx + s * 1.3, shY - 0.5], [cx + s * 3.3, shY + 2.3], [cx + s * 2.9, shY + 5.2],
      [cx + s * 2.3, hipY - 1], [cx + s * 2.9, hipY + 2.6], [cx - s * 3.1, hipY + 2.6], [cx - s * 2.4, hipY - 1.4], [cx - s * 3.2, shY + 3],
    ] : [
      [cx - 1.8, shY - 0.5], [cx - half + 0.9, shY], [cx - half, shY + 1.4], [cx - half + 0.8, shY + 4.4],
      [cx - waist, hipY - 1.2], [cx - waist - 0.6, hipY + 2.6], [cx, hipY + 3.2],
      [cx + waist + 0.6, hipY + 2.6], [cx + waist, hipY - 1.2], [cx + half - 0.8, shY + 4.4],
      [cx + half, shY + 1.4], [cx + half - 0.9, shY], [cx + 1.8, shY - 0.5],
    ];
    const chemin = () => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
    const W = s ? 3.3 : half;
    g.fillStyle = c; chemin(); g.fill();
    g.save(); chemin(); g.clip();
    // facettes : côté éclairé / côté ombre en transparence (la teinte reste celle du tissu)
    g.fillStyle = REFLET; g.fillRect(cx - W - 1, shY - 2, W * 0.75, hipY - shY + 6);
    g.fillStyle = OMBRE; g.fillRect(cx + W * 0.3, shY - 2, W, hipY - shY + 6);
    const ligne = (col, lw, seg) => { g.strokeStyle = col; g.lineWidth = lw; g.lineCap = "butt"; g.beginPath(); for (const p of seg) { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); } g.stroke(); };
    if (K) { // anneaux de la cotte de mailles
      g.fillStyle = ton(MAILLE, 0.35);
      for (let y = shY + 1; y < hipY + 2.5; y += 1.1) for (let x = cx - W + 0.6 + ((y * 2) % 1.1); x < cx + W - 0.4; x += 1.1) g.fillRect(x, y, 0.4, 0.4);
    } else if (musc && !s && !back) {
      // pectoraux : plaque claire, arête sombre dessous, sillon du sternum
      poly(g, REFLET, [[cx - half + 1.2, shY + 1.1], [cx - 0.5, shY + 1.5], [cx - 0.5, shY + 3.8], [cx - half + 1.5, shY + 3.1]]);
      ligne(TRAIT, 0.45, [[cx - half + 1.4, shY + 3.2, cx - 0.4, shY + 4.1, cx + 0.4, shY + 4.1, cx + half - 1.4, shY + 3.2], [cx, shY + 1.4, cx, shY + 4.4]]);
      // dorsaux qui descendent vers la taille
      ligne(TRAIT, 0.4, [[cx - half + 1, shY + 4.6, cx - waist + 0.5, hipY - 1.6], [cx + half - 1, shY + 4.6, cx + waist - 0.5, hipY - 1.6]]);
    } else if (musc && back) {
      // colonne + omoplates
      ligne(TRAIT, 0.45, [[cx, shY + 1, cx, hipY - 1.5], [cx - 0.8, shY + 3.8, cx - half + 1.6, shY + 2.3], [cx + 0.8, shY + 3.8, cx + half - 1.6, shY + 2.3]]);
      poly(g, REFLET, [[cx - half + 1.3, shY + 1], [cx - 0.6, shY + 1.2], [cx - 0.9, shY + 3.6], [cx - half + 1.7, shY + 2.2]]);
    } else if (musc && s) {
      ligne(TRAIT, 0.45, [[cx + s * 3.1, shY + 4.6, cx + s * 1.2, shY + 4.2]]);
      poly(g, REFLET, [[cx + s * 1.2, shY + 0.2], [cx + s * 3, shY + 2.3], [cx + s * 2.7, shY + 3.8], [cx + s * 1, shY + 3.6]]);
    }
    g.restore();
    if (K) {
      // tabard : épouse les épaules, se resserre à la taille, puis s'évase
      const tc = L.tabard || "#2f4f8a";
      const tw = s ? 2.4 : 3.6, tm = s ? 2.1 : 2.9;
      g.fillStyle = lin(g, cx - tw, 0, cx + tw, 0, [ton(tc, 0.18), tc, ton(tc, -0.35)]);
      g.beginPath(); g.moveTo(cx - tw, shY + 0.3); g.lineTo(cx + tw, shY + 0.3); g.lineTo(cx + tm, hipY - 1.2); g.lineTo(cx + tm + 0.6, hipY + 3.8);
      g.lineTo(cx, hipY + 3.2); g.lineTo(cx - tm - 0.6, hipY + 3.8); g.lineTo(cx - tm, hipY - 1.2); g.closePath(); g.fill();
      g.strokeStyle = "#d4a84a"; g.lineWidth = 0.4;
      g.beginPath(); g.moveTo(cx - tm + 0.1, hipY + 3.4); g.lineTo(cx, hipY + 2.9); g.lineTo(cx + tm - 0.1, hipY + 3.4); g.stroke();
      if (!back && !s) { // emblème : l'épée dans la pierre
        poly(g, "#c8c2b4", [[cx - 1.7, shY + 5.7], [cx - 1.1, shY + 4.8], [cx + 1.1, shY + 4.8], [cx + 1.7, shY + 5.7]]);
        g.fillStyle = "#eef0f2"; g.fillRect(cx - 0.25, shY + 1.4, 0.5, 4);
        g.fillStyle = "#e0b450"; g.fillRect(cx - 1.1, shY + 2.4, 2.2, 0.5); g.fillRect(cx - 0.3, shY + 1.2, 0.6, 0.6);
      }
    } else {
      if (!musc) { // plis du vêtement
        g.strokeStyle = ton(c, -0.22); g.lineWidth = 0.45;
        g.beginPath(); g.moveTo(cx - 1.6, shY + 3); g.lineTo(cx - 1.3, hipY - 1.5); g.lineTo(cx - 1.8, hipY + 2); g.stroke();
        if (!s) { g.beginPath(); g.moveTo(cx + 1.8, shY + 3.5); g.lineTo(cx + 1.4, hipY - 1.5); g.lineTo(cx + 2, hipY + 2); g.stroke(); }
      }
      if (!back) { // encolure
        g.fillStyle = ton(L.peau || "#d7a978", -0.1);
        g.beginPath(); g.moveTo(cx - 1.4 + s * 0.8, shY); g.lineTo(cx + 1.4 + s * 0.8, shY); g.lineTo(cx + s * 0.8, shY + 1.8); g.closePath(); g.fill();
      }
    }
    // tablier
    if (L.tablier && !back) {
      const tc = L.tablier;
      if (s) { g.fillStyle = ton(tc, -0.1); g.fillRect(cx + s * 1.2 - 0.8, shY + 3, 1.8, hipY - shY + 1.5); }
      else {
        g.fillStyle = lin(g, -3, 0, 3, 0, [ton(tc, 0.15), tc, ton(tc, -0.25)]);
        rr(g, -2.9, shY + 2.6, 5.8, hipY - shY + 1.8, 1); g.fill();
        g.strokeStyle = ton(tc, -0.2); g.lineWidth = 0.4;
        g.beginPath(); g.moveTo(-2.4, shY + 2.8); g.lineTo(-3.4, shY + 0.3); g.moveTo(2.4, shY + 2.8); g.lineTo(3.4, shY + 0.3); g.stroke();
        g.fillStyle = ton(tc, -0.18); g.fillRect(-1.8, hipY - 1.2, 3.6, 2.2);   // poche
      }
    }
    // ceinture
    const bw = s ? 2.6 : waist + 0.35;
    g.fillStyle = CUIR; g.fillRect(cx - bw, hipY - 1.3, bw * 2, 1.2);
    g.fillStyle = ton(CUIR, 0.3); g.fillRect(cx - bw, hipY - 1.3, bw * 2, 0.35);
    if (!back) { g.fillStyle = "#d8b45a"; g.fillRect(cx + s * 1.5 - 0.6, hipY - 1.4, 1.2, 1.4); }
    if (!back && !K && !L.tablier) { g.fillStyle = "#6a4a2a"; rr(g, cx - bw + 0.4 - s, hipY - 0.2, 1.8, 2.2, 0.6); g.fill(); } // bourse
  }

  // ---------------------------------------------------------------- bras
  function bras(g, L, P, A, i, far) {
    const { s, sw, shY, busy, half, musc } = A;
    const K = L.armure;
    const c = K ? MAILLE : ton(L.haut || "#6b8f6b", -0.06);
    const col = far ? ton(c, -0.28) : c;
    const sk = L.peau || "#d7a978";
    let sx, sy = shY + 1.2, ex, ey, hx, hy;
    if (s) {
      const a = (far ? 1 : -1) * Math.sin(A.w) * 0.6 * A.gait;
      sx = s * 0.4 + (far ? -s * 0.8 : 0);
      ex = sx + Math.sin(a) * 3; ey = sy + Math.cos(a) * 3.4;
      hx = sx + Math.sin(a * 1.3) * 6; hy = sy + Math.cos(a * 1.3) * 6.6;
    } else {
      const swing = i * sw * 0.9;
      sx = i * (half - 0.9); ex = i * (half - 0.1); ey = sy + 3.3; hx = i * (half + 0.1); hy = sy + 6.6 + swing;
    }
    // bras levé (bûcheron qui fend du bois)
    if (busy && i === 1 && !far) { ex = sx + 2.2; ey = sy - 1.5; hx = sx + 2.6; hy = sy - 4.5 + (1 - busy) * 6; }
    // main placée par la pose (js/chevalier.js) : le coude se plie tout seul
    const cible = A.rig && A.rig.mains && A.rig.mains[i];
    if (cible && cible.length >= 4) {                 // main + coude déjà placés (en 3D, projetés)
      hx = sx + cible[0]; hy = sy + cible[1]; ex = sx + cible[2]; ey = sy + cible[3];
    } else if (cible) {
      const k = ik(sx, sy, sx + cible[0], sy + cible[1], 3.5, 3.6, s ? -s * 0.8 : i, s ? 0.6 : 0.5);
      ex = k[0]; ey = k[1]; hx = k[2]; hy = k[3];
    }
    const m = musc || K ? 1 : 0.82;
    membre(g, sx, sy, ex, ey, 1.4 * m, 1.45 * m, 0.95 * m, col, 0.42);   // deltoïde + biceps
    if (K) {
      const st = far ? ton(ACIER, -0.3) : ACIER;
      membre(g, ex, ey, hx, hy - 0.9, 1.1, 1.28, 0.85, st, 0.3);         // canon d'avant-bras
      const cb = [[ex - 1, ey - 0.2], [ex, ey - 1.1], [ex + 1, ey - 0.2], [ex, ey + 0.9]];
      poly(g, st, cb); poly(g, REFLET, cb); poly(g, OMBRE, [[ex, ey - 1.1], [ex + 1, ey - 0.2], [ex, ey + 0.9]]); // cubitière
      const gc = far ? ton("#4a4f57", -0.3) : "#4a4f57";
      g.fillStyle = gc; rr(g, hx - 1.2, hy - 1.4, 2.4, 2.5, 0.5); g.fill();  // gantelet
      g.fillStyle = ton(gc, 0.35); g.fillRect(hx - 1.1, hy - 1.3, 2.2, 0.5);
    } else {
      // avant-bras : manche retroussée (bras nus, musclés) ou manche longue
      const fc = musc ? (far ? ton(sk, -0.28) : sk) : col;
      membre(g, ex, ey, hx, hy - 0.9, 1.0 * m, 1.18 * m, 0.7 * m, fc, 0.3);
      if (musc) { const dx = (hx - ex) * 0.12, dy = (hy - ey) * 0.12; membre(g, ex - dx, ey - dy, ex + dx, ey + dy, 1.15, 1.2, 1.1, ton(col, 0.08), 0.5); }
      const hc = far ? ton(sk, -0.3) : sk;
      g.fillStyle = hc; rr(g, hx - 1.05, hy - 1.3, 2.1, 2.2, 0.45); g.fill();   // poing
      g.fillStyle = ton(hc, -0.3); g.fillRect(hx - 1.05, hy + 0.4, 2.1, 0.5);
    }
    A.main = A.main || {};
    A.main[i] = [hx, hy];
  }

  // spalières : deux plaques d'acier anguleuses empilées par épaule
  function epaulieres(g, L, A) {
    const { s, shY, half } = A;
    const plaque = (p, base) => {
      g.fillStyle = lin(g, 0, p[0][1], 0, p[2][1], [ton(base, 0.4), base, ton(base, -0.42)]);
      g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); g.fill();
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 0.35; g.lineCap = "butt";
      g.beginPath(); g.moveTo(p[0][0], p[0][1] + 0.2); g.lineTo(p[1][0], p[1][1] + 0.2); g.stroke();
    };
    if (s) {
      const x = s * 0.4;
      plaque([[x - 2.4, shY + 1.6], [x + 2.4, shY + 1.6], [x + 2.6, shY + 3.1], [x - 2.6, shY + 3.1]], ton(ACIER, -0.08));
      plaque([[x - 2.2, shY - 0.5], [x + 2.2, shY - 0.5], [x + 2.8, shY + 1.9], [x - 2.8, shY + 1.9]], ACIER);
    } else for (const i of [-1, 1]) {
      const b = i > 0 ? ton(ACIER, -0.12) : ACIER;
      plaque([[i * (half - 1.4), shY + 1.3], [i * (half + 1.4), shY + 1.6], [i * (half + 1.7), shY + 3.1], [i * (half - 0.8), shY + 2.9]], ton(b, -0.08));
      plaque([[i * (half - 2.7), shY - 0.7], [i * (half + 0.4), shY - 0.3], [i * (half + 1.6), shY + 1.8], [i * (half - 1.9), shY + 1.5]], b);
      g.fillStyle = "#e8edf2"; g.fillRect(i * (half - 0.4) - 0.25, shY + 0.3, 0.5, 0.5);   // rivet
    }
  }

  // ---------------------------------------------------------------- objets tenus
  function accessoire(g, L, A) {
    const k = L.accessoire;
    if (!k || !A.main) return;
    const [hx, hy] = A.main[1] || A.main[-1];
    if (k === "baton") {
      trait(g, "#5a3e24", 1.3, [[hx + 0.3, hy - 9], [hx + 0.6, -0.2]]);
      trait(g, "#7a5a36", 0.5, [[hx, hy - 9], [hx + 0.3, hy + 4]]);
      g.fillStyle = "#6a4a2a"; g.beginPath(); g.ellipse(hx + 0.2, hy - 9.6, 1.6, 1.2, 0.3, 0, 7); g.fill();
    } else if (k === "hache") {
      const up = A.busy > 0.05;
      const tx = hx + (up ? 0.5 : 0.4), ty = up ? hy - 8 : hy + 7;
      trait(g, "#5e4128", 1.2, [[hx, hy + (up ? 2 : -2)], [tx, ty]]);
      g.fillStyle = lin(g, tx, ty - 2, tx + 4, ty, ["#e3e7ec", "#8e959e"]);
      g.beginPath(); g.moveTo(tx, ty - 1.6); g.quadraticCurveTo(tx + 4.4, ty - 3, tx + 4.4, ty + 0.6); g.lineTo(tx, ty + 0.8); g.closePath(); g.fill();
    } else if (k === "rouleau") {
      const [lx, ly] = A.main[-1] || [hx - 6, hy];
      g.fillStyle = "#c9a26a"; rr(g, Math.min(lx, hx) - 0.5, (ly + hy) / 2 - 1.1, Math.abs(hx - lx) + 1, 2.2, 1); g.fill();
      g.fillStyle = ton("#c9a26a", 0.3); g.fillRect(Math.min(lx, hx), (ly + hy) / 2 - 1, Math.abs(hx - lx), 0.5);
    }
  }

  // ---------------------------------------------------------------- tête
  function cheveuxDerriere(g, L, A) {
    if (L.armure) return;
    const c = L.cheveux || "#3a2a18";
    if (L.coiffure === "long") {
      g.fillStyle = lin(g, 0, A.hy - 2, 0, A.shY + 6, [c, ton(c, -0.3)]);
      const x = A.hx - A.s * 1.2;
      rr(g, x - 3.6, A.hy - 1, 7.2, A.shY + 6 - A.hy, 2.6); g.fill();
    }
    if (L.coiffure === "nattes" && (A.s || A.back)) {
      for (const i of A.s ? [-A.s] : [-1, 1]) {
        g.fillStyle = c; rr(g, A.hx + i * 2.6 - 0.9, A.hy + 1, 1.8, 5.5, 0.9); g.fill();
      }
    }
  }

  function tete(g, L, P, A) {
    const { s, back, hx, hy } = A;
    const K = L.armure;
    const sk = L.peau || "#d7a978";
    const hc = L.cheveux || "#3a2a18";
    // cou (plus épais chez les costauds)
    const nw = A.musc ? 3 : 2.3;
    g.fillStyle = ton(sk, -0.25); g.fillRect(hx - nw / 2 - s * 0.3, hy + 2.4, nw, A.shY - hy - 1.8);
    if (K) { // camail de mailles autour du cou
      g.fillStyle = MAILLE; g.beginPath(); g.ellipse(hx, A.shY - 0.2, 3.8, 2, 0, 0, 7); g.fill();
      g.fillStyle = ton(MAILLE, 0.3);
      for (let x = -3; x <= 3; x += 1.1) g.fillRect(hx + x, A.shY - 0.6, 0.4, 0.4);
    }
    // oreilles
    if (!K) {
      g.fillStyle = ton(sk, -0.12);
      if (s) { g.beginPath(); g.ellipse(hx - s * 0.6, hy + 0.5, 0.8, 1.1, 0, 0, 7); g.fill(); }
      else { for (const i of [-1, 1]) { g.beginPath(); g.ellipse(hx + i * 3.3, hy + 0.5, 0.7, 1.1, 0, 0, 7); g.fill(); } }
    }
    crane(g, A, sk, !A.musc && !K);

    if (!back) visage(g, L, P, A);

    if (K) heaume(g, L, P, A);
    else coiffure(g, L, A, hc);

    if (L.barbe && !back) barbe(g, L, A);
    if (L.chapeau && !K) chapeau(g, L, A);
  }

  // Crâne arrondi en haut, mais mâchoire anguleuse (coins + menton carré) ; plus doux
  // pour les femmes, les enfants et les aînés.
  function crane(g, A, sk, doux) {
    const { s, hx, hy } = A;
    const jw = doux ? 2.8 : 3.1, jy = doux ? 1.5 : 1.9, cw = doux ? 1 : 1.4, cy = doux ? 3.4 : 3.7;
    const gr = g.createRadialGradient(hx - 1.3, hy - 1.7, 0.2, hx, hy, 4.4);
    gr.addColorStop(0, ton(sk, 0.2)); gr.addColorStop(0.55, sk); gr.addColorStop(1, ton(sk, -0.32));
    g.fillStyle = gr; g.beginPath();
    if (s) {
      g.moveTo(hx - s * 3.3, hy + 0.4);
      g.quadraticCurveTo(hx - s * 3.6, hy - 3.9, hx + s * 0.2, hy - 3.9);
      g.quadraticCurveTo(hx + s * 2.8, hy - 3.8, hx + s * 3, hy - 1.2);
      g.lineTo(hx + s * 3.1, hy + 1.8);
      g.lineTo(hx + s * (doux ? 2.4 : 2.8), hy + cy);
      g.lineTo(hx + s * 1.1, hy + cy);
      g.lineTo(hx - s * 0.7, hy + (doux ? 2.4 : 2.7));   // angle de la mâchoire
      g.lineTo(hx - s * 2.3, hy + 2);
    } else {
      g.moveTo(hx - 3.3, hy + 0.2);
      g.quadraticCurveTo(hx - 3.5, hy - 3.9, hx, hy - 3.9);
      g.quadraticCurveTo(hx + 3.5, hy - 3.9, hx + 3.3, hy + 0.2);
      g.lineTo(hx + jw, hy + jy); g.lineTo(hx + cw, hy + cy);
      g.lineTo(hx - cw, hy + cy); g.lineTo(hx - jw, hy + jy);
    }
    g.closePath(); g.fill();
    if (A.back) return;
    if (s) { // ombre sous la pommette et le long de la mâchoire
      poly(g, ton(sk, -0.24), [[hx + s * 1.6, hy + 1.3], [hx + s * 2.8, hy + cy - 0.4], [hx + s * 1.1, hy + cy], [hx - s * 0.7, hy + (doux ? 2.4 : 2.7)], [hx - s * 0.2, hy + 1.9]]);
    } else {
      poly(g, ton(sk, -0.22), [[hx + 3.3, hy + 0.2], [hx + jw, hy + jy], [hx + cw, hy + cy], [hx + 0.2, hy + cy], [hx + cw - 0.1, hy + cy - 0.55], [hx + jw - 0.55, hy + jy - 0.2], [hx + 2.7, hy + 0.2]]);
      if (!doux) { g.fillStyle = ton(sk, -0.18); g.fillRect(hx - 2.6, hy + 1.6, 0.9, 0.35); g.fillRect(hx + 1.7, hy + 1.6, 0.9, 0.35); } // pommettes
    }
  }

  function visage(g, L, P, A) {
    const { s, hx, hy } = A;
    const sk = L.peau || "#d7a978";
    const lk = s ? 0 : (P.look || 0) * 0.6;
    const eyeC = "#1e1418";
    if (s) {
      // nez de profil
      g.fillStyle = sk;
      g.beginPath(); g.moveTo(hx + s * 2.9, hy - 0.4); g.lineTo(hx + s * 4, hy + 1.2); g.lineTo(hx + s * 3, hy + 1.6); g.closePath(); g.fill();
      g.fillStyle = ton(sk, -0.3); g.fillRect(hx + s * 2.6 - 0.4, hy + 1.5, 0.8, 0.4);
      // œil
      g.fillStyle = eyeC;
      if (P.blink) g.fillRect(hx + s * 1.5 - 0.5, hy + 0.3, 1, 0.4);
      else { g.fillRect(hx + s * 1.5 - 0.45, hy - 0.3, 0.9, 1.3); g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(hx + s * 1.5 - 0.1, hy - 0.2, 0.35, 0.35); }
      g.fillStyle = ton(L.cheveux || "#3a2a18", -0.1); g.fillRect(hx + s * 1.5 - 0.8, hy - 1.1, 1.6, 0.45);
      g.fillStyle = ton(sk, -0.45); g.fillRect(hx + s * 2.2 - 0.5, hy + 2.5, 1, 0.35);
    } else {
      for (const i of [-1, 1]) {
        const ex = hx + i * 1.35 + lk;
        g.fillStyle = eyeC;
        if (P.blink) g.fillRect(ex - 0.5, hy + 0.5, 1, 0.4);
        else { g.fillRect(ex - 0.45, hy - 0.1, 0.9, 1.3); g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(ex - 0.3, hy, 0.35, 0.35); }
        g.fillStyle = ton(L.cheveux || "#3a2a18", -0.1); g.fillRect(ex - 0.8, hy - 1, 1.6, 0.42);   // sourcil
      }
      g.fillStyle = ton(sk, -0.22); g.beginPath(); g.ellipse(hx + lk + 0.3, hy + 1.6, 0.55, 0.4, 0, 0, 7); g.fill(); // nez
      g.fillStyle = ton(sk, -0.45); g.fillRect(hx + lk - 0.7, hy + 2.5, 1.4, 0.35);                              // bouche
      if (!A.musc && !L.armure) { // joues rosées (pas chez les costauds)
        g.fillStyle = "rgba(214,110,96,.25)";
        g.beginPath(); g.arc(hx - 2, hy + 1.6, 0.8, 0, 7); g.arc(hx + 2, hy + 1.6, 0.8, 0, 7); g.fill();
      }
    }
  }

  function coiffure(g, L, A, c) {
    const { s, back, hx, hy } = A;
    const k = L.coiffure || "court";
    const fill = (f) => { g.fillStyle = lin(g, hx - 3, hy - 4, hx + 3, hy + 2, [ton(c, 0.25), c, ton(c, -0.3)]); f(); g.fill(); };
    if (k === "chauve") {
      g.fillStyle = c;
      if (s) rr(g, hx - s * 3.3 - 0.4, hy - 0.4, 2.6, 2.6, 1);
      else if (back) rr(g, hx - 3.4, hy - 0.2, 6.8, 2.6, 1.2);
      else { rr(g, hx - 3.5, hy - 0.8, 1.3, 2.6, 0.6); g.fill(); rr(g, hx + 2.2, hy - 0.8, 1.3, 2.6, 0.6); }
      g.fill();
      g.fillStyle = "rgba(255,245,220,.45)"; g.beginPath(); g.ellipse(hx - 1, hy - 2.4, 1.2, 0.6, -0.4, 0, 7); g.fill();
      return;
    }
    if (back) {
      fill(() => { g.beginPath(); g.ellipse(hx, hy - 0.3, 3.55, 3.7, 0, Math.PI * 0.98, Math.PI * 2.02); g.lineTo(hx + 3.4, hy + 2.2); g.quadraticCurveTo(hx, hy + 3.4, hx - 3.4, hy + 2.2); g.closePath(); });
    } else if (s) {
      fill(() => { g.beginPath(); g.moveTo(hx + s * 2.8, hy - 1.2); g.quadraticCurveTo(hx + s * 2, hy - 4.4, hx - s * 1.2, hy - 3.9); g.quadraticCurveTo(hx - s * 4.1, hy - 2.6, hx - s * 3.4, hy + 2.6); g.lineTo(hx - s * 0.6, hy + 2); g.lineTo(hx - s * 0.2, hy - 0.8); g.quadraticCurveTo(hx + s * 1.4, hy - 1.6, hx + s * 2.8, hy - 1.2); g.closePath(); });
    } else {
      fill(() => { g.beginPath(); g.moveTo(hx - 3.5, hy + 1); g.quadraticCurveTo(hx - 3.9, hy - 4.2, hx, hy - 4); g.quadraticCurveTo(hx + 3.9, hy - 4.2, hx + 3.5, hy + 1); g.lineTo(hx + 2.7, hy - 0.6); g.quadraticCurveTo(hx + 1.2, hy - 2.2, hx - 0.4, hy - 1.4); g.quadraticCurveTo(hx - 2, hy - 2, hx - 2.7, hy - 0.6); g.closePath(); });
    }
    // mèches
    g.strokeStyle = ton(c, 0.3); g.lineWidth = 0.35;
    g.beginPath(); g.moveTo(hx - 1.5, hy - 3.4); g.quadraticCurveTo(hx - 0.5, hy - 2.6, hx - 0.8, hy - 1.6); g.moveTo(hx + 0.8, hy - 3.6); g.quadraticCurveTo(hx + 1.8, hy - 2.8, hx + 1.6, hy - 1.8); g.stroke();
    if (k === "long" && !back) {
      g.fillStyle = c;
      if (s) rr(g, hx - s * 2.6 - 1, hy - 0.5, 2, 5.5, 1);
      else { rr(g, hx - 3.9, hy - 1, 1.5, 5.5, 0.8); g.fill(); rr(g, hx + 2.4, hy - 1, 1.5, 5.5, 0.8); }
      g.fill();
    }
    if (k === "chignon") { boule(g, hx - s * 1.6, hy - 3.6 + (back ? 1.6 : 0), 1.8, 1.6, c); }
    if (k === "nattes" && !back && !s) {
      for (const i of [-1, 1]) {
        g.fillStyle = c; rr(g, hx + i * 3.4 - 0.9, hy, 1.8, 5.5, 0.9); g.fill();
        g.fillStyle = ton(c, -0.3); for (let y = hy + 1; y < hy + 5; y += 1.2) g.fillRect(hx + i * 3.4 - 0.9, y, 1.8, 0.35);
        g.fillStyle = "#e8dcc0"; g.fillRect(hx + i * 3.4 - 0.7, hy + 5.2, 1.4, 0.7);
      }
    }
  }

  function barbe(g, L, A) {
    const { s, hx, hy } = A;
    const c = L.barbe, long = L.vieux ? 3.4 : 1.4;
    g.fillStyle = lin(g, 0, hy, 0, hy + 3 + long, [c, ton(c, -0.25)]);
    if (s) {
      g.beginPath(); g.moveTo(hx - s * 0.6, hy + 0.6); g.quadraticCurveTo(hx + s * 3, hy + 1.6, hx + s * 2.6, hy + 2.3);
      g.quadraticCurveTo(hx + s * 1.6, hy + 3.5 + long, hx - s * 0.2, hy + 2.8 + long * 0.6); g.closePath(); g.fill();
    } else {
      g.beginPath(); g.moveTo(hx - 3.2, hy + 0.4); g.quadraticCurveTo(hx - 2.8, hy + 3.4 + long, hx, hy + 3.6 + long);
      g.quadraticCurveTo(hx + 2.8, hy + 3.4 + long, hx + 3.2, hy + 0.4); g.lineTo(hx + 2.2, hy + 1.6);
      g.quadraticCurveTo(hx, hy + 2.4, hx - 2.2, hy + 1.6); g.closePath(); g.fill();
      // moustache + bouche dans la barbe
      g.beginPath(); g.ellipse(hx - 0.9, hy + 2, 1.2, 0.55, 0.2, 0, 7); g.ellipse(hx + 0.9, hy + 2, 1.2, 0.55, -0.2, 0, 7); g.fill();
      g.strokeStyle = ton(c, 0.35); g.lineWidth = 0.3;
      g.beginPath(); g.moveTo(hx - 1, hy + 3.2); g.lineTo(hx - 0.8, hy + 2.6 + long); g.moveTo(hx + 1, hy + 3.2); g.lineTo(hx + 0.8, hy + 2.6 + long); g.stroke();
    }
  }

  function chapeau(g, L, A) {
    const { s, hx, hy } = A;
    const c = L.chapeau === "capuche" ? ton(L.haut || "#5a4a3a", -0.1) : ton(L.haut || "#5a4a3a", -0.2);
    if (L.chapeau === "bonnet") {
      g.fillStyle = lin(g, hx - 3, 0, hx + 3, 0, [ton(c, 0.2), c, ton(c, -0.3)]);
      g.beginPath(); g.ellipse(hx - s * 0.4, hy - 2.2, 3.8, 2.4, 0, Math.PI, 0); g.fill();
      g.beginPath(); g.moveTo(hx - s * 0.4 - 1, hy - 4.4); g.quadraticCurveTo(hx - s * 3, hy - 5.4, hx - s * 3.6 - 0.5, hy - 3.4); g.lineTo(hx - s * 0.4 + 1, hy - 3.8); g.fill();
      g.fillStyle = ton(c, 0.3); rr(g, hx - 3.9 - s * 0.4, hy - 2.6, 7.8, 1.2, 0.6); g.fill();
    } else if (L.chapeau === "capuche") {
      g.fillStyle = c; g.beginPath(); g.ellipse(hx, hy - 0.5, 4.2, 4.4, 0, Math.PI * 0.85, Math.PI * 2.15); g.fill();
    }
  }

  function heaume(g, L, P, A) {
    const { s, back, hx, hy } = A;
    // plumet (derrière, ondule)
    const pc = L.plume || "#b8402e";
    const sway = Math.sin((P.t || 0) * 0.2) * 0.8 + (P.flow || 0) * 0.5;
    const tipx = hx - (s || 0) * (3.2 + sway) + (s ? 0 : sway), tipy = hy - 7.5;
    g.fillStyle = lin(g, 0, tipy, 0, hy - 3, [ton(pc, 0.2), pc, ton(pc, -0.3)]);
    g.beginPath(); g.moveTo(hx - 0.6, hy - 4.6); g.quadraticCurveTo(hx + (s ? -s : 1) * 0.6, tipy - 1, tipx, tipy);
    g.quadraticCurveTo(tipx + (s ? s * 0.4 : 1.6), tipy + 3, hx + 0.8, hy - 4.4); g.fill();
    // bassinet à arête : sommet en pointe, flancs droits, couvre-joues obliques
    const pk = s ? -s * 0.3 : 0;
    g.fillStyle = lin(g, hx - 4, hy - 4, hx + 4, hy + 2, ["#e8edf2", ACIER, "#4e555e"]);
    const out = s
      ? [[hx + s * 3.3, hy - 0.6], [hx + s * 2.7, hy - 3.2], [hx + pk, hy - 5.3], [hx - s * 3.3, hy - 3.1], [hx - s * 4.1, hy + 0.4], [hx - s * 3.9, hy + 3.6], [hx + s * 0.9, hy + 3.7], [hx + s * 0.6, hy - 0.1]]
      : back
        ? [[hx - 3.9, hy + 3.4], [hx - 4.1, hy - 0.4], [hx - 3.4, hy - 3.2], [hx, hy - 5.3], [hx + 3.4, hy - 3.2], [hx + 4.1, hy - 0.4], [hx + 3.9, hy + 3.4], [hx, hy + 3.9]]
        : [[hx - 3.9, hy + 3.5], [hx - 4.1, hy - 0.4], [hx - 3.4, hy - 3.2], [hx, hy - 5.3], [hx + 3.4, hy - 3.2], [hx + 4.1, hy - 0.4], [hx + 3.9, hy + 3.5],
           [hx + 2.3, hy + 3.7], [hx + 2.4, hy - 0.2], [hx - 2.4, hy - 0.2], [hx - 2.3, hy + 3.7]];
    g.beginPath(); g.moveTo(out[0][0], out[0][1]); for (let i = 1; i < out.length; i++) g.lineTo(out[i][0], out[i][1]); g.closePath(); g.fill();
    // moitié droite dans l'ombre (facettes nettes plutôt qu'un dégradé rond)
    if (!s) poly(g, "rgba(40,30,50,.28)", [[hx, hy - 5.3], [hx + 3.4, hy - 3.2], [hx + 4.1, hy - 0.4], [hx + 3.9, hy + 3.5], [hx + 2.3, hy + 3.7], [hx + 2.4, hy - 0.4], [hx + 0.3, hy - 0.4]]);
    else poly(g, "rgba(40,30,50,.28)", [[hx + pk, hy - 5.3], [hx - s * 3.3, hy - 3.1], [hx - s * 4.1, hy + 0.4], [hx - s * 3.9, hy + 3.6], [hx - s * 1.4, hy + 3.7], [hx - s * 1.2, hy - 2]]);
    // arête du sommet + rebord + rivets
    g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 0.4; g.lineCap = "butt";
    g.beginPath(); g.moveTo(hx + pk - 0.2, hy - 5); g.lineTo(hx - (s ? s * 3 : 3.2), hy - 3); g.lineTo(hx - (s ? s * 3.7 : 3.8), hy - 0.6); g.stroke();
    if (!back) {
      g.fillStyle = "#4e555e"; g.fillRect(hx - 4 + (s > 0 ? 3.6 : 0), hy - 0.7, s ? 4.3 : 8, 0.5);
      if (!s) { g.fillStyle = ton(ACIER, 0.15); g.fillRect(hx - 0.45, hy - 0.7, 0.9, 2.9); g.fillStyle = "#4e555e"; g.fillRect(hx + 0.15, hy - 0.3, 0.3, 2.5); } // nasal
      g.fillStyle = "#e8edf2";
      for (const x of s ? [-s * 2.6] : [-3.2, 3.2]) g.fillRect(hx + x - 0.3, hy + 1.4, 0.6, 0.6);
    }
  }

  // ---------------------------------------------------------------- cape
  function cape(g, L, P, A, devant) {
    if (!L.armure) return;
    const { s, back, shY } = A;
    const c = L.cape || "#8a2c2a";
    const flow = P.flow || 0;
    const ondule = Math.sin((P.t || 0) * 0.18 + (P.w || 0)) * (0.5 + flow * 0.4);
    if (s && !devant) {
      const bx = -s * (2.4 + flow * 1.4);
      g.fillStyle = lin(g, 0, shY, 0, -2, [c, ton(c, -0.35)]);
      g.beginPath(); g.moveTo(-s * 0.4, shY); g.quadraticCurveTo(bx - s * 0.6, shY + 6, bx - s * 1.2 + ondule, -2.5);
      g.lineTo(bx + s * 2.4 + ondule, -1.6); g.quadraticCurveTo(-s * 0.2, shY + 7, s * 1.4, shY + 0.4); g.closePath(); g.fill();
    } else if (!s && back === devant) {
      const t = A.half - 0.6, w = A.half + 0.9 + flow * 0.6, bottom = -2 + (back ? 0 : -1.5);
      g.fillStyle = lin(g, -w, 0, w, 0, [ton(c, 0.12), c, ton(c, -0.38)]);
      g.beginPath(); g.moveTo(-t, shY - 0.2); g.lineTo(t, shY - 0.2);
      g.quadraticCurveTo(w + 0.2, shY + 6, w + ondule, bottom);
      g.quadraticCurveTo(ondule * 0.5, bottom + 1.2, -w + ondule, bottom);
      g.quadraticCurveTo(-w - 0.2, shY + 6, -t, shY - 0.2); g.fill();
      if (back) { // plis
        g.strokeStyle = ton(c, -0.3); g.lineWidth = 0.5;
        for (const x of [-2.4, 0.2, 2.6]) { g.beginPath(); g.moveTo(x * 0.5, shY + 1); g.quadraticCurveTo(x, shY + 6, x * 1.2 + ondule, bottom + 0.4); g.stroke(); }
      }
    }
  }

  // ---------------------------------------------------------------- assemblage
  function corps(g, L, P) {
    const d = P.dir || "down";
    const s = d === "left" ? -1 : d === "right" ? 1 : 0;
    const back = d === "up";
    const gait = P.gait || 0, w = P.w || 0;
    const sw = Math.sin(w) * gait;
    const bounce = Math.abs(Math.sin(w)) * gait;
    const stoop = L.vieux ? 1 : 0;
    const R = P.rig || null;                 // pose complète imposée (chevalier, js/chevalier.js)
    const by = R ? R.bob || 0 : -bounce * 1 + (P.breathe || 0) * 0.25;
    const A = {
      s, back, gait, w, sw, busy: P.busy || 0, rig: R,
      hipY: -8.2 + by * 0.4, shY: -16 + by + stoop,
      // carrure : demi-largeur des épaules (le chevalier est le plus large)
      musc: !L.robe && !L.enfant && !L.vieux,
      half: 4.6 * (L.carrure || (L.armure ? 1.12 : L.enfant ? 0.9 : L.robe ? 0.92 : L.vieux ? 0.98 : 1.06)),
      waist: L.robe || L.enfant ? 2.9 : 3.1,
    };
    A.hx = (s ? s * 0.5 : 0) + (stoop ? s * 0.8 : 0) - sw * 0.25;
    A.hy = -20.6 + by + stoop * 1.5;
    if (R) {
      A.hipY = -8.2 + by;                    // les hanches suivent le rebond : les genoux plient
      if (R.tete) { A.hx += R.tete[0]; A.hy += R.tete[1]; }
    }
    // haut du corps : décalé (balancement des hanches) et penché (cisaillement autour des hanches)
    const pen = R && s ? -(R.lean || 0) * s / 7.8 : 0;
    const dyH = R && !s ? (R.lean || 0) * (back ? -0.3 : 0.3) : 0;
    A.xf = { c: pen, sway: R ? R.sway || 0 : 0, dy: dyH, hipY: A.hipY };
    const haut = (f) => {
      if (!R) { f(); return; }
      g.save(); g.translate(A.xf.sway, dyH);
      if (pen) g.transform(1, 0, pen, 1, -pen * A.hipY, 0);
      f(); g.restore();
    };

    haut(() => { cape(g, L, P, A, false); cheveuxDerriere(g, L, A); if (s) bras(g, L, P, A, -1, true); });
    if (L.robe) robe(g, L, P, A); else jambes(g, L, P, A);
    haut(() => {
      torse(g, L, P, A);
      if (s) bras(g, L, P, A, 1, false);
      else { bras(g, L, P, A, -1, false); bras(g, L, P, A, 1, false); }
      if (L.armure) epaulieres(g, L, A);
      cape(g, L, P, A, true);
      accessoire(g, L, A);
      tete(g, L, P, A);
    });
    return A;
  }
  // point du haut du corps (repère du dessin) → position réelle après balancement / penché
  function transformer(A, p) {
    const X = A.xf;
    return [p[0] + X.sway + X.c * (p[1] - X.hipY), p[1] + X.dy];
  }

  // ---------------------------------------------------------------- rendu avec contour
  const OX = 26, OY = 40, SW = 52, SH = 50;
  const spr = document.createElement("canvas"), sil = document.createElement("canvas");
  const sg = spr.getContext("2d"), lg = sil.getContext("2d");
  if (window.Palette) { Palette.brancher(sg); Palette.brancher(lg); }
  let dprCur = 0;
  const CONTOUR = "#1f0e1c";
  const OFFS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]];

  // dessine le personnage, pieds au sol en (x, y) dans le repère courant de ctx
  function dessiner(ctx, x, y, look, pose, dpr) {
    const info = preparer(look, pose, dpr, x, y);
    poser(ctx, x, y, pose);
    return info;
  }
  // en deux temps (le chevalier glisse son épée devant OU derrière le corps) :
  // preparer() peint dans l'image cachée et renvoie les repères (mains…), poser() la recopie.
  let scCur = 1;
  function preparer(look, pose, dpr, x, y) {
    if (dpr !== dprCur) {
      dprCur = dpr;
      spr.width = sil.width = Math.ceil(SW * dpr); spr.height = sil.height = Math.ceil(SH * dpr);
    }
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, spr.width, spr.height);
    const sc = scCur = look.enfant ? 0.8 : 1;
    sg.setTransform(dpr * sc, 0, 0, dpr * sc, OX * dpr, OY * dpr);
    const A = corps(sg, look, pose);
    // silhouette (pour le contour et l'éclair)
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = "source-over";
    lg.clearRect(0, 0, sil.width, sil.height); lg.drawImage(spr, 0, 0);
    lg.globalCompositeOperation = "source-in"; lg.fillStyle = CONTOUR; lg.fillRect(0, 0, sil.width, sil.height);
    lg.globalCompositeOperation = "source-over";
    // positions utiles pour l'appelant (en coordonnées écran)
    const mains = {};
    if (A.main) for (const k in A.main) { const p = transformer(A, A.main[k]); mains[k] = { x: x + p[0] * sc, y: y + p[1] * sc }; }
    const tt = transformer(A, [A.hx, A.hy]);
    return { tete: { x: x + tt[0] * sc, y: y + tt[1] * sc }, epaule: y + A.shY * sc, main: A.main, mains };
  }
  function poser(ctx, x, y, pose) {
    const t = 0.42;
    ctx.save();
    ctx.globalAlpha = 0.85;
    for (const [ox, oy] of OFFS) ctx.drawImage(sil, x - OX + ox * t, y - OY + oy * t, SW, SH);
    ctx.globalAlpha = 1;
    ctx.drawImage(spr, x - OX, y - OY, SW, SH);
    if (pose.flash) {
      lg.globalCompositeOperation = "source-in"; lg.fillStyle = "#ff4032"; lg.fillRect(0, 0, sil.width, sil.height);
      lg.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.55; ctx.drawImage(sil, x - OX, y - OY, SW, SH);
    }
    ctx.restore();
  }

  // membre / poly / OMBRE / REFLET / TRAIT : réutilisés par js/ennemis.js (même style)
  window.Persos = { dessiner, preparer, poser, ton, membre, poly, OMBRE, REFLET, TRAIT, ik };
})();
