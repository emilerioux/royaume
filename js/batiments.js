/* Bâtiments du village — dessin détaillé, pré-rendu une fois dans une image en cache.

   Vue de dessus « trois-quarts » : le TOIT occupe le haut (pan arrière étroit, faîtage,
   grand pan avant), le MUR de façade le bas (fondation de pierre, porte, fenêtres).
   Lumière : soleil en haut à gauche -> faces gauches éclairées, ombre portée en bas à droite.

   Chaque genre de bâtiment (kind) a un style. On peut en créer un nouveau dans STYLES,
   ou ajuster un bâtiment précis dans contenu/cartes.js avec  style: { toit: "ardoise", ... }.
     toit    : "tuile" (terre cuite) | "chaume" | "ardoise" | "bardeau" (bois) | "mousse" (bardeau moussu)
     mur     : "colombage" | "pierre" | "planches" | "echoppe" (bas en planches + vitrine)
     enduit  : "creme" | "rose" | "ocre"   (couleur du crépi des murs à colombages)
     murH    : hauteur de la façade en pixels (défaut 28)
     croupe  : toit à 4 pans          lucarne : petite fenêtre dans le toit
     volets  : couleur des volets     jardiniere : bacs à fleurs sous les fenêtres
     cheminee: [{ x, w, four }]  (x < 0 = compté depuis la droite)
     enseigne: "pain" | "bourse"  auvent : couleur de la toile rayée   vitrine : grande fenêtre
     lierre, rosier, bois (tas de bûches), sacs (sacs de farine), sansGauche (pas de fenêtre à gauche)

   Les couleurs sont « naturelles » ; la palette limitée (js/palette.js) les ramène
   aux 16 couleurs choisies au moment du dessin. */
(() => {
  "use strict";
  const T = 16;
  const PX = 12, PT = 30, PB = 9;   // marges de l'image (débord du toit, cheminées, ombre portée)

  const STYLES = {
    bakery:   { toit: "tuile", mur: "colombage", enduit: "ocre", volets: "#5f7a4e", jardiniere: true,
                cheminee: [{ x: -17, w: 10, four: true }], enseigne: "pain", sacs: true },
    manor:    { toit: "ardoise", mur: "pierre", murH: 38, croupe: true, lucarne: true, volets: "#3f4d66",
                lierre: true, cheminee: [{ x: 8, w: 7 }, { x: -15, w: 7 }] },
    cottage:  { toit: "chaume", mur: "colombage", enduit: "rose", volets: "#6c8ca6", jardiniere: true,
                rosier: true, cheminee: [{ x: -15, w: 7 }] },
    shop:     { toit: "bardeau", mur: "echoppe", enduit: "creme", volets: "#8a4636", auvent: "#9c3b30",
                enseigne: "bourse", vitrine: true, cheminee: [{ x: 7, w: 7 }] },
    cottage2: { toit: "mousse", mur: "planches", volets: "#5e6c48", bois: true, sansGauche: true,
                cheminee: [{ x: -15, w: 7 }] },
  };

  // ---------------------------------------------------------------- rampes de couleurs (sombre -> clair)
  const TOITS = {
    tuile:   ["#4e2420", "#74362a", "#9c4c36", "#bf6a48", "#d99470"],
    chaume:  ["#4e3a22", "#735a32", "#9c8048", "#c2a764", "#dfc78c"],
    ardoise: ["#23252f", "#363a48", "#4f5566", "#6d7686", "#949fab"],
    bardeau: ["#33261b", "#4f3b29", "#6f553a", "#8e704c", "#ad8f66"],
    mousse:  ["#2f261d", "#4a3b2b", "#66533a", "#82704f", "#a08c68"],
  };
  const ENDUIT = {
    creme: ["#7f705a", "#a8987c", "#cbbd9e", "#e2d7bc"],
    rose:  ["#86685e", "#b18e80", "#d3b2a0", "#e8d0c0"],
    ocre:  ["#866a48", "#b0905e", "#d0b07a", "#e4cc9a"],
  };
  const BOIS = ["#2a1f17", "#433123", "#5f4631", "#7a5c40"];
  const PLANCHE = ["#3a2b1e", "#57412e", "#73583e", "#8c7050"];
  const PIERRE = ["#47423f", "#67615a", "#8a8379", "#ada496", "#c9c0b0"];
  const PIERRE_CHAUDE = ["#4a4038", "#6a5e50", "#8c7f6c", "#ab9d86", "#c8bba2"];
  const BRIQUE = ["#4a241e", "#6e3628", "#8e4a34", "#a8604a"];
  const VERRE = ["#1f2630", "#33404e", "#6f8496"];
  const VERT = ["#2f4026", "#4a6234", "#6d8742", "#93a65a"];
  const FLEURS = ["#d9846a", "#e6c860", "#c98ab8", "#f0e6d0", "#c2504a"];
  const FER = "#26262b";

  // ---------------------------------------------------------------- outils
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function grad(g, x0, y0, x1, y1, stops) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
  }
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  const pick = (r, ramp, lo, hi) => ramp[lo + Math.floor(r() * (hi - lo + 1))];

  // ---------------------------------------------------------------- plan (géométrie partagée avec le moteur)
  function style(b) { return Object.assign({}, STYLES[b.kind] || STYLES.cottage, b.style || {}); }

  function plan(b) {
    if (b._plan) return b._plan;
    const st = style(b);
    const W = b.w * T, H = b.h * T;
    const murH = st.murH || 28;
    const yMur = H - murH;
    const eave = yMur + 3;
    const top = -7;
    const ridge = Math.round(top + (eave - top) * (st.croupe ? 0.3 : 0.34));
    const dx = (b.door.x - b.x) * T;
    const pierre = st.mur === "pierre";
    const door = pierre ? { x: dx, y: H - 21, w: 16, h: 21 } : { x: dx + 2, y: H - 18, w: 12, h: 18 };
    const wy = pierre ? H - 30 : yMur + 8;
    const wh = pierre ? 15 : 11;
    const wins = [];
    const spans = [[4, door.x - 4, "g"], [door.x + door.w + 4, W - 4, "d"]];
    for (const [a, z, cote] of spans) {
      const span = z - a;
      if (span < 9 || (cote === "g" && st.sansGauche)) continue;
      const vit = st.vitrine && cote === "d";
      const w = vit ? Math.min(24, span - 4) : Math.min(10, span - 1);
      wins.push({ x: Math.round(a + (span - w) / 2), y: wy, w, h: wh, vitrine: vit, volets: !vit && span >= w + 10 });
    }
    const chem = (st.cheminee || []).map((c) => {
      const x = c.x < 0 ? W + c.x : c.x;
      const y = top - (c.four ? 9 : 7);
      return { x, y, w: c.w, bas: ridge + 5, four: !!c.four };
    });
    return (b._plan = { st, W, H, murH, yMur, eave, top, ridge, door, wins, chem });
  }

  // ---------------------------------------------------------------- murs
  function fondation(g, P, r) {
    const y0 = P.H - 5;
    g.fillStyle = PIERRE[0]; g.fillRect(0, y0, P.W, 5);
    for (let y = y0, row = 0; y < P.H - 0.5; y += 2.5, row++) {
      for (let x = row % 2 ? -2 : 0; x < P.W;) {
        const w = 3 + r() * 4;
        g.fillStyle = pick(r, PIERRE, 1, 3); rr(g, x + 0.35, y + 0.35, w - 0.7, 2.1, 0.8); g.fill();
        g.fillStyle = "rgba(255,245,225,.22)"; g.fillRect(x + 0.6, y + 0.4, w - 1.4, 0.5);
        x += w;
      }
    }
    g.fillStyle = "rgba(255,240,215,.25)"; g.fillRect(0, y0, P.W, 0.7);
    // touffes de mousse au pied du mur
    for (let i = 0; i < P.W / 9; i++) {
      const x = r() * P.W;
      g.fillStyle = pick(r, VERT, 1, 2); g.beginPath(); g.ellipse(x, P.H - 0.6, 1.4 + r() * 1.5, 0.9, 0, 0, 7); g.fill();
    }
  }

  function poutre(g, x, y, w, h) {
    g.fillStyle = BOIS[2]; g.fillRect(x, y, w, h);
    g.fillStyle = BOIS[3]; if (w < h) g.fillRect(x, y, 0.7, h); else g.fillRect(x, y, w, 0.7);
    g.fillStyle = BOIS[0]; if (w < h) g.fillRect(x + w - 0.6, y, 0.6, h); else g.fillRect(x, y + h - 0.6, w, 0.6);
  }
  function contreFiche(g, x0, y0, x1, y1) {
    g.lineCap = "butt";
    g.strokeStyle = BOIS[0]; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = BOIS[2]; g.lineWidth = 1.9; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }

  // zones libres de la façade (entre poteaux d'angle, porte et fenêtres + volets)
  function zonesLibres(P) {
    const occ = [[P.door.x - 2, P.door.x + P.door.w + 2]];
    for (const w of P.wins) { const v = w.volets ? 5 : 1.5; occ.push([w.x - v, w.x + w.w + v]); }
    occ.sort((a, b) => a[0] - b[0]);
    const libres = [];
    let x = 3;
    for (const [a, z] of occ) { if (a - x >= 4) libres.push([x, a]); x = Math.max(x, z); }
    if (P.W - 3 - x >= 4) libres.push([x, P.W - 3]);
    return libres;
  }

  function crepi(g, P, r, E, y0, y1) {
    g.fillStyle = grad(g, 0, y0, 0, y1, [E[3], E[2], E[1]]); g.fillRect(0, y0, P.W, y1 - y0);
    g.fillStyle = grad(g, 0, 0, P.W, 0, ["rgba(255,248,230,.14)", "rgba(255,248,230,0)", "rgba(40,24,24,.12)"]);
    g.fillRect(0, y0, P.W, y1 - y0);
    for (let i = 0; i < P.W * 1.4; i++) {
      g.fillStyle = r() < 0.5 ? "rgba(255,250,236,.3)" : "rgba(70,50,40,.18)";
      g.fillRect(r() * P.W, y0 + r() * (y1 - y0), 0.7, 0.7);
    }
    // crépi tombé : on voit les briques
    for (let k = 0; k < 2; k++) {
      const cx = 6 + r() * (P.W - 12), cy = y0 + 6 + r() * (y1 - y0 - 10);
      g.save(); g.beginPath(); g.ellipse(cx, cy, 3.4, 2.2, r() - 0.5, 0, 7); g.clip();
      g.fillStyle = E[0]; g.fillRect(cx - 5, cy - 4, 10, 8);
      for (let yy = cy - 3; yy < cy + 3; yy += 1.6) for (let xx = cx - 5 + ((yy * 2) % 2); xx < cx + 5; xx += 2.6) {
        g.fillStyle = pick(r, BRIQUE, 1, 3); g.fillRect(xx, yy, 2.2, 1.2);
      }
      g.restore();
      g.strokeStyle = "rgba(255,248,230,.35)"; g.lineWidth = 0.5; g.beginPath(); g.ellipse(cx + 0.3, cy + 0.3, 3.5, 2.3, 0, 0, 7); g.stroke();
    }
  }

  function murColombage(g, P, r, st, echoppe) {
    const E = ENDUIT[st.enduit] || ENDUIT.creme;
    crepi(g, P, r, E, P.yMur, P.H - 5);
    // bas en planches (échoppe)
    if (echoppe) {
      const y0 = P.H - 13;
      for (let y = y0; y < P.H - 5; y += 2) {
        g.fillStyle = pick(r, PLANCHE, 1, 3); g.fillRect(0, y, P.W, 2);
        g.fillStyle = PLANCHE[0]; g.fillRect(0, y + 1.6, P.W, 0.4);
      }
      poutre(g, 0, y0 - 1.6, P.W, 1.8);
    }
    // colombages : sablière basse, linteau continu, poteaux d'angle, montants + écharpes
    const lint = P.wins.length ? P.wins[0].y - 3 : P.yMur + 6;
    poutre(g, 0, P.H - 7.5, P.W, 2.5);
    poutre(g, 0, lint, P.W, 1.8);
    poutre(g, 0, P.yMur + 2, P.W, 2);
    poutre(g, 0, P.yMur, 3, P.H - 5 - P.yMur);
    poutre(g, P.W - 3, P.yMur, 3, P.H - 5 - P.yMur);
    let alt = 0;
    for (const [a, z] of zonesLibres(P)) {
      poutre(g, a, P.yMur, 1.8, P.H - 5 - P.yMur); poutre(g, z - 1.8, P.yMur, 1.8, P.H - 5 - P.yMur);
      if (z - a > 7) {
        const yb = P.H - 7.5, yt = lint + 1.8;
        if (alt++ % 2) contreFiche(g, a + 1.8, yt, z - 1.8, yb); else contreFiche(g, a + 1.8, yb, z - 1.8, yt);
        // petit panneau au-dessus du linteau
        if (lint - P.yMur > 6) contreFiche(g, a + 1.8, lint, z - 1.8, P.yMur + 4);
      }
    }
    // salissures au pied du mur
    g.fillStyle = grad(g, 0, P.H - 14, 0, P.H - 5, ["rgba(60,44,30,0)", "rgba(60,44,30,.22)"]);
    g.fillRect(3, P.H - 14, P.W - 6, 9);
    fondation(g, P, r);
  }

  function murPierre(g, P, r) {
    const S = PIERRE_CHAUDE;
    g.fillStyle = S[0]; g.fillRect(0, P.yMur, P.W, P.H - P.yMur);
    for (let y = P.yMur, row = 0; y < P.H - 5; y += 4.5, row++) {
      for (let x = row % 2 ? -4 : 0; x < P.W;) {
        const w = 6 + r() * 6;
        g.fillStyle = pick(r, S, 1, 3); g.fillRect(x + 0.4, y + 0.4, w - 0.8, 3.7);
        g.fillStyle = "rgba(255,246,226,.25)"; g.fillRect(x + 0.4, y + 0.4, w - 0.8, 0.6);
        g.fillStyle = "rgba(30,22,18,.25)"; g.fillRect(x + 0.4, y + 3.5, w - 0.8, 0.6);
        if (r() < 0.12) { g.fillStyle = "rgba(30,22,18,.3)"; g.fillRect(x + 1 + r() * (w - 3), y + 1, 0.5, 2.4); } // fissure
        x += w;
      }
    }
    // chaînes d'angle (pierres plus claires, alternées)
    for (let y = P.yMur, k = 0; y < P.H - 5; y += 4.5, k++) {
      for (const [x, w] of [[0, k % 2 ? 7 : 4], [P.W - (k % 2 ? 4 : 7), k % 2 ? 4 : 7]]) {
        g.fillStyle = S[4]; g.fillRect(x + 0.3, y + 0.4, w - 0.6, 3.7);
        g.fillStyle = "rgba(30,22,18,.25)"; g.fillRect(x + 0.3, y + 3.5, w - 0.6, 0.6);
      }
    }
    // bandeau (corniche) au-dessus des fenêtres
    const yb = (P.wins[0] ? P.wins[0].y : P.H - 30) - 5;
    g.fillStyle = S[4]; g.fillRect(0, yb, P.W, 1.6);
    g.fillStyle = "rgba(24,18,16,.35)"; g.fillRect(0, yb + 1.6, P.W, 1);
    g.fillStyle = grad(g, 0, P.H - 12, 0, P.H - 5, ["rgba(50,40,30,0)", "rgba(50,40,30,.25)"]); g.fillRect(0, P.H - 12, P.W, 7);
    fondation(g, P, r);
  }

  function murPlanches(g, P, r) {
    for (let x = 0; x < P.W; x += 3.6) {
      g.fillStyle = pick(r, PLANCHE, 1, 3); g.fillRect(x, P.yMur, 3.6, P.H - 5 - P.yMur);
      g.fillStyle = "rgba(255,240,215,.12)"; g.fillRect(x, P.yMur, 0.6, P.H - 5 - P.yMur);
      g.fillStyle = PLANCHE[0]; g.fillRect(x + 3.1, P.yMur, 0.5, P.H - 5 - P.yMur);
      if (r() < 0.35) { g.fillStyle = PLANCHE[0]; g.beginPath(); g.ellipse(x + 1.8, P.yMur + 6 + r() * (P.murH - 14), 0.7, 0.5, 0, 0, 7); g.fill(); }
    }
    poutre(g, 0, P.yMur + 2, P.W, 1.8);
    poutre(g, 0, P.H - 8, P.W, 1.8);
    poutre(g, 0, P.yMur, 2.4, P.H - 5 - P.yMur); poutre(g, P.W - 2.4, P.yMur, 2.4, P.H - 5 - P.yMur);
    // bas grisé par l'humidité
    g.fillStyle = grad(g, 0, P.H - 16, 0, P.H - 5, ["rgba(60,70,60,0)", "rgba(60,70,60,.28)"]); g.fillRect(0, P.H - 16, P.W, 11);
    fondation(g, P, r);
  }

  // ---------------------------------------------------------------- ouvertures
  function volet(g, x, y, w, h, coul, r) {
    g.fillStyle = BOIS[0]; g.fillRect(x - 0.3, y - 0.3, w + 0.6, h + 0.6);
    g.fillStyle = coul; g.fillRect(x, y, w, h);
    g.fillStyle = "rgba(255,245,225,.18)"; g.fillRect(x, y, 0.6, h);
    g.fillStyle = "rgba(20,14,12,.35)";
    for (let i = 1; i < 3; i++) g.fillRect(x + (w * i) / 3 - 0.2, y, 0.4, h);
    // traverse en Z
    g.strokeStyle = "rgba(20,14,12,.4)"; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x + w, y + 2); g.moveTo(x, y + h - 2); g.lineTo(x + w, y + h - 2); g.moveTo(x, y + h - 2); g.lineTo(x + w, y + 2); g.stroke();
    if (r() < 0.5) { g.fillStyle = "rgba(255,245,225,.18)"; g.fillRect(x + 0.6, y + h * 0.6, w - 1, 0.6); } // peinture écaillée
  }

  function vitreJour(g, w, rideaux) {
    g.fillStyle = grad(g, 0, w.y, 0, w.y + w.h, [VERRE[1], VERRE[0]]); g.fillRect(w.x, w.y, w.w, w.h);
    if (rideaux) {
      g.fillStyle = "rgba(214,200,170,.75)";
      poly(g, [[w.x, w.y], [w.x + w.w * 0.34, w.y], [w.x, w.y + w.h * 0.8]]); g.fill();
      poly(g, [[w.x + w.w, w.y], [w.x + w.w * 0.66, w.y], [w.x + w.w, w.y + w.h * 0.8]]); g.fill();
    }
    g.save(); g.beginPath(); g.rect(w.x, w.y, w.w, w.h); g.clip();
    g.fillStyle = "rgba(210,226,236,.22)";
    poly(g, [[w.x + 1, w.y + w.h], [w.x + 4, w.y + w.h], [w.x + w.w, w.y + 2], [w.x + w.w, w.y - 1]]); g.fill();
    g.restore();
  }
  function meneaux(g, w) {
    g.fillStyle = BOIS[1];
    if (w.vitrine) { for (let i = 1; i < 3; i++) g.fillRect(w.x + (w.w * i) / 3 - 0.5, w.y, 1, w.h); g.fillRect(w.x, w.y + w.h * 0.45, w.w, 0.8); }
    else { g.fillRect(w.x + w.w / 2 - 0.5, w.y, 1, w.h); g.fillRect(w.x, w.y + w.h / 2 - 0.4, w.w, 0.8); }
  }

  function fenetre(g, P, w, st, r) {
    if (w.volets) { volet(g, w.x - 5, w.y - 0.5, 4, w.h + 1, st.volets, r); volet(g, w.x + w.w + 1, w.y - 0.5, 4, w.h + 1, st.volets, r); }
    const pierre = st.mur === "pierre";
    // encadrement
    g.fillStyle = pierre ? PIERRE_CHAUDE[4] : BOIS[0];
    g.fillRect(w.x - 1.3, w.y - 1.3, w.w + 2.6, w.h + 2.6);
    if (pierre) { // linteau de pierre en arc surbaissé + clé
      g.fillStyle = PIERRE_CHAUDE[3]; g.fillRect(w.x - 2, w.y - 3.4, w.w + 4, 2.4);
      g.fillStyle = PIERRE_CHAUDE[4]; g.fillRect(w.x + w.w / 2 - 1.2, w.y - 3.8, 2.4, 3);
      g.fillStyle = "rgba(24,18,16,.35)"; g.fillRect(w.x - 2, w.y - 1.1, w.w + 4, 0.5);
    }
    if (w.vitrine) { // étal visible derrière la vitre
      g.fillStyle = "#3a2c22"; g.fillRect(w.x, w.y, w.w, w.h);
      g.fillStyle = BOIS[2]; g.fillRect(w.x, w.y + w.h * 0.45, w.w, 1);
      for (let i = 0; i < w.w - 2; i += 2.4) {
        const k = r();
        g.fillStyle = k < 0.35 ? "#b8403a" : k < 0.6 ? "#d8a858" : k < 0.8 ? "#6f8fa0" : "#9a7a4a";
        g.beginPath(); g.arc(w.x + 1.6 + i, w.y + w.h * 0.45 - 1.1, 1.1, 0, 7); g.fill();
        g.fillStyle = r() < 0.5 ? "#c9a46a" : "#8a5a3a"; g.fillRect(w.x + 1 + i, w.y + w.h - 3.2, 2, 2.4);
      }
      g.fillStyle = "rgba(210,226,236,.16)";
      poly(g, [[w.x + 2, w.y + w.h], [w.x + 7, w.y + w.h], [w.x + 16, w.y], [w.x + 11, w.y]]); g.fill();
    } else vitreJour(g, w, true);
    meneaux(g, w);
    // appui
    g.fillStyle = pierre ? PIERRE_CHAUDE[4] : PIERRE[3]; g.fillRect(w.x - 2.2, w.y + w.h + 1, w.w + 4.4, 1.8);
    g.fillStyle = "rgba(24,18,16,.35)"; g.fillRect(w.x - 2.2, w.y + w.h + 2.8, w.w + 4.4, 0.8);
    if (st.jardiniere && !w.vitrine) {
      const by = w.y + w.h + 2.6;
      g.fillStyle = BOIS[1]; g.fillRect(w.x - 1.6, by, w.w + 3.2, 3);
      g.fillStyle = BOIS[3]; g.fillRect(w.x - 1.6, by, w.w + 3.2, 0.6);
      for (let i = 0; i < w.w + 2; i += 1.3) {
        g.fillStyle = pick(r, VERT, 1, 3); g.beginPath(); g.arc(w.x - 0.8 + i, by - 0.3 + r() * 0.8, 0.9, 0, 7); g.fill();
      }
      for (let i = 0; i < w.w; i += 1.8) { g.fillStyle = pick(r, FLEURS, 0, 4); g.beginPath(); g.arc(w.x + 0.2 + i + r(), by - 1.2 + r(), 0.75, 0, 7); g.fill(); }
      // feuilles qui retombent
      for (let i = 0; i < 4; i++) { g.fillStyle = pick(r, VERT, 1, 2); g.beginPath(); g.ellipse(w.x + r() * w.w, by + 3 + r() * 1.5, 0.8, 1.3, 0, 0, 7); g.fill(); }
    }
  }

  function porte(g, P, st, r) {
    const d = P.door;
    const pierre = st.mur === "pierre";
    const arc = pierre || st.toit === "chaume";
    if (pierre) {
      // encadrement en voussoirs
      g.fillStyle = PIERRE_CHAUDE[0]; g.beginPath(); g.moveTo(d.x - 3, P.H); g.lineTo(d.x - 3, d.y + 8); g.arc(d.x + d.w / 2, d.y + 8, d.w / 2 + 3, Math.PI, 0); g.lineTo(d.x + d.w + 3, P.H); g.fill();
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI + (i / 8) * Math.PI, R = d.w / 2 + 1.6;
        g.fillStyle = i % 2 ? PIERRE_CHAUDE[3] : PIERRE_CHAUDE[4];
        g.beginPath(); g.arc(d.x + d.w / 2 + Math.cos(a) * R, d.y + 8 + Math.sin(a) * R, 1.6, 0, 7); g.fill();
      }
      for (let y = d.y + 8; y < P.H - 1; y += 3.4) { g.fillStyle = PIERRE_CHAUDE[(y | 0) % 2 ? 3 : 4]; g.fillRect(d.x - 3, y, 2.6, 3); g.fillRect(d.x + d.w + 0.4, y, 2.6, 3); }
    } else {
      g.fillStyle = BOIS[0]; g.fillRect(d.x - 1.6, d.y - 1.6, d.w + 3.2, d.h + 1.6);
      if (!arc) poutre(g, d.x - 3, d.y - 3, d.w + 6, 2.2);
    }
    // vantail(aux)
    g.save();
    g.beginPath();
    if (arc) { g.moveTo(d.x, P.H); g.lineTo(d.x, d.y + d.w / 2); g.arc(d.x + d.w / 2, d.y + d.w / 2, d.w / 2, Math.PI, 0); g.lineTo(d.x + d.w, P.H); }
    else g.rect(d.x, d.y, d.w, d.h);
    g.closePath(); g.clip();
    const n = pierre ? 6 : 4, bw = d.w / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = pick(r, PLANCHE, 1, 3); g.fillRect(d.x + i * bw, d.y - 2, bw, d.h + 2);
      g.fillStyle = PLANCHE[0]; g.fillRect(d.x + i * bw + bw - 0.5, d.y - 2, 0.5, d.h + 2);
    }
    if (pierre) { g.fillStyle = BOIS[0]; g.fillRect(d.x + d.w / 2 - 0.5, d.y, 1, d.h); }
    // pentures de fer + clous
    g.fillStyle = FER;
    for (const yy of [d.y + d.h * 0.32, d.y + d.h * 0.74]) {
      g.fillRect(d.x, yy, d.w, 1.1);
      for (let x = d.x + 1.2; x < d.x + d.w; x += 2.6) { g.fillStyle = "#5a5a60"; g.fillRect(x, yy + 0.2, 0.6, 0.6); g.fillStyle = FER; }
    }
    // ombre du renfoncement
    g.fillStyle = grad(g, 0, d.y - 2, 0, d.y + 5, ["rgba(16,10,8,.55)", "rgba(16,10,8,0)"]); g.fillRect(d.x, d.y - 2, d.w, 7);
    g.fillStyle = "rgba(16,10,8,.3)"; g.fillRect(d.x, d.y, 1.2, d.h);
    g.restore();
    // poignée (anneau)
    g.strokeStyle = "#c8a85a"; g.lineWidth = 0.7;
    const hx = pierre ? d.x + d.w / 2 + 2.4 : d.x + d.w - 2.6;
    g.beginPath(); g.arc(hx, d.y + d.h * 0.55, 1, 0, 7); g.stroke();
    if (pierre) { g.beginPath(); g.arc(d.x + d.w / 2 - 2.4, d.y + d.h * 0.55, 1, 0, 7); g.stroke(); }
    // marche de pierre
    g.fillStyle = PIERRE[3]; rr(g, d.x - 2.5, P.H - 1.6, d.w + 5, 3, 1); g.fill();
    g.fillStyle = PIERRE[4]; g.fillRect(d.x - 2, P.H - 1.6, d.w + 4, 0.7);
    g.fillStyle = "rgba(24,18,16,.35)"; g.fillRect(d.x - 2, P.H + 1.4, d.w + 4, 0.6);
  }

  // ---------------------------------------------------------------- décors de façade
  function enseigne(g, P, st) {
    const d = P.door, x = d.x - 3, y = P.yMur + 3, w = d.w + 6, h = 6;
    g.fillStyle = BOIS[0]; rr(g, x - 0.5, y - 0.5, w + 1, h + 1, 1.2); g.fill();
    g.fillStyle = grad(g, 0, y, 0, y + h, [PLANCHE[3], PLANCHE[2]]); rr(g, x, y, w, h, 1); g.fill();
    g.fillStyle = "rgba(255,240,215,.25)"; g.fillRect(x + 1, y + 0.4, w - 2, 0.5);
    const cx = x + w / 2, cy = y + h / 2;
    if (st.enseigne === "pain") {
      g.fillStyle = "#e4b45e"; g.beginPath(); g.ellipse(cx, cy, 4.6, 2, 0, 0, 7); g.fill();
      g.fillStyle = "#a86a2c"; g.beginPath(); g.ellipse(cx, cy + 0.7, 4.6, 1.3, 0, 0, Math.PI); g.fill();
      g.strokeStyle = "#8a4e22"; g.lineWidth = 0.6;
      for (const o of [-2, 0, 2]) { g.beginPath(); g.moveTo(cx + o - 0.8, cy - 1); g.lineTo(cx + o + 0.8, cy + 0.6); g.stroke(); }
    } else {
      g.fillStyle = "#c8a46a"; g.beginPath(); g.moveTo(cx - 2.5, cy + 2.3); g.quadraticCurveTo(cx - 3.8, cy - 0.5, cx - 1, cy - 1.6); g.lineTo(cx + 1, cy - 1.6); g.quadraticCurveTo(cx + 3.8, cy - 0.5, cx + 2.5, cy + 2.3); g.closePath(); g.fill();
      g.fillStyle = "#7a5a32"; g.fillRect(cx - 1.4, cy - 2.2, 2.8, 0.8);
      g.fillStyle = "#f0d070"; g.beginPath(); g.arc(cx + 4.4, cy + 1, 1.3, 0, 7); g.fill();
      g.fillStyle = "#f0d070"; g.beginPath(); g.arc(cx - 4.4, cy + 1.3, 1.1, 0, 7); g.fill();
    }
  }

  function auvent(g, P, w, coul) {
    const x = w.x - 3, y = w.y - 5, ww = w.w + 6, h = 6;
    // ombre sur la vitrine
    g.fillStyle = "rgba(20,14,14,.35)"; g.fillRect(w.x - 1, w.y - 1, w.w + 2, 3);
    // supports
    g.strokeStyle = FER; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(x + 0.5, y + h); g.lineTo(x + 0.5, y + h + 3); g.moveTo(x + ww - 0.5, y + h); g.lineTo(x + ww - 0.5, y + h + 3); g.stroke();
    const n = 7, sw = ww / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? "#e8dcc0" : coul;
      g.fillRect(x + i * sw, y, sw + 0.1, h);
      g.beginPath(); g.arc(x + i * sw + sw / 2, y + h, sw / 2, 0, Math.PI); g.fill();
    }
    g.fillStyle = grad(g, 0, y, 0, y + h, ["rgba(255,245,225,.2)", "rgba(20,14,14,.18)"]); g.fillRect(x, y, ww, h);
    g.fillStyle = "rgba(20,14,14,.4)"; g.fillRect(x, y, ww, 0.8);
  }

  function lierre(g, P, r, x0, x1, haut) {
    for (let i = 0; i < 130; i++) {
      const t = Math.pow(r(), 0.8);                 // plus dense en bas
      const y = P.H - 4 - t * (P.H - 4 - (P.yMur + haut));
      const spread = (x1 - x0) * (1 - t * 0.6);
      const x = x0 + r() * spread;
      g.fillStyle = pick(r, VERT, 0, 3);
      g.beginPath(); g.ellipse(x, y, 1.1, 0.8, r() * 3, 0, 7); g.fill();
    }
  }

  function rosier(g, P, r) {
    lierre(g, P, r, 0, 8, 6);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = r() < 0.6 ? "#d06a78" : "#f0c8c8";
      g.beginPath(); g.arc(r() * 7.5, P.yMur + 8 + r() * (P.murH - 12), 0.8, 0, 7); g.fill();
    }
  }

  function tasDeBois(g, P, r) {
    const x0 = 3.5, x1 = P.door.x - 3, yb = P.H - 2;
    g.fillStyle = "rgba(20,14,12,.35)"; g.fillRect(x0 - 0.5, yb - 9.5, x1 - x0 + 1, 10);
    for (let row = 0; row < 3; row++) {
      for (let x = x0 + (row % 2) * 1.4 + 1.4; x < x1 - 1; x += 2.8) {
        const y = yb - 1.6 - row * 2.6;
        g.fillStyle = pick(r, PLANCHE, 1, 2); g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill();
        g.fillStyle = "#c8a878"; g.beginPath(); g.arc(x - 0.2, y - 0.2, 0.9, 0, 7); g.fill();
        g.fillStyle = "rgba(90,60,30,.6)"; g.beginPath(); g.arc(x - 0.2, y - 0.2, 0.35, 0, 7); g.fill();
      }
    }
    // petit appentis au-dessus du bois
    g.fillStyle = BOIS[1]; g.fillRect(x0 - 1, yb - 10.5, x1 - x0 + 2, 1.6);
    g.fillStyle = BOIS[3]; g.fillRect(x0 - 1, yb - 10.5, x1 - x0 + 2, 0.5);
  }

  function sacs(g, P) {
    const x = P.door.x + P.door.w + 2.5, y = P.H - 1;
    for (const [ox, s] of [[0, 1], [3.4, 0.85]]) {
      g.fillStyle = "rgba(20,14,12,.3)"; g.beginPath(); g.ellipse(x + ox + 1.6, y + 0.4, 2.2 * s, 0.8, 0, 0, 7); g.fill();
      g.fillStyle = "#e2d6b8"; rr(g, x + ox, y - 5 * s, 3.2 * s, 5 * s, 1.2); g.fill();
      g.fillStyle = "#b8a888"; g.fillRect(x + ox + 0.2, y - 4.2 * s, 2.8 * s, 0.6);
      g.fillStyle = "rgba(255,255,255,.3)"; g.fillRect(x + ox + 0.4, y - 4.8 * s, 0.6, 3.6 * s);
    }
  }

  // ---------------------------------------------------------------- toits
  // matériaux : remplissent le rectangle (x0..x1, y0..y1), à utiliser sous un clip
  function matiere(g, kind, x0, x1, y0, y1, r, serre) {
    const C = TOITS[kind];
    g.fillStyle = C[2]; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (kind === "tuile") {
      const rh = serre ? 3.6 : 5.2, tw = 3.6;
      for (let y = y1 - rh, row = 0; y > y0 - rh; y -= rh, row++) {
        const off = 0;   // tuiles romaines : les canaux restent alignés d'un rang à l'autre
        for (let x = x0 - 2 * tw + off, i = 0; x < x1; x += tw, i++) {
          const canal = i % 2 === 1;
          const k = r();
          g.fillStyle = canal ? C[1] : k < 0.07 ? C[1] : k > 0.92 ? C[3] : C[2];
          g.fillRect(x, y, tw + 0.05, rh);
          if (!canal) { g.fillStyle = k > 0.86 ? C[4] : C[3]; g.fillRect(x + 0.4, y + 0.3, 0.8, rh - 0.8); g.fillStyle = C[1]; g.fillRect(x + tw - 0.6, y, 0.6, rh); }
          else { g.fillStyle = C[0]; g.fillRect(x + tw / 2 - 0.3, y + 0.4, 0.6, rh - 0.6); }
        }
        g.fillStyle = "rgba(30,10,10,.45)"; g.fillRect(x0, y + rh - 0.6, x1 - x0, 0.7);   // ombre du rang du dessus
        g.fillStyle = "rgba(255,225,190,.2)"; g.fillRect(x0, y, x1 - x0, 0.45);          // lèvre de la tuile
      }
    } else if (kind === "ardoise") {
      const rh = serre ? 2.8 : 3.6;
      for (let y = y1 - rh, row = 0; y > y0 - rh; y -= rh, row++) {
        for (let x = x0 - 6 + (row % 2) * 2.6; x < x1;) {
          const w = 4.4 + r() * 1.6;
          g.fillStyle = pick(r, C, 1, 3); g.fillRect(x + 0.25, y, w - 0.5, rh);
          if (r() < 0.25) { g.fillStyle = "rgba(200,215,230,.22)"; g.fillRect(x + 0.5, y + 0.4, w - 1.5, 0.5); }
          x += w;
        }
        g.fillStyle = C[0]; g.fillRect(x0, y + rh - 0.6, x1 - x0, 0.7);
      }
    } else if (kind === "bardeau" || kind === "mousse") {
      const rh = serre ? 2.8 : 3.7;
      for (let y = y1 - rh, row = 0; y > y0 - rh; y -= rh, row++) {
        for (let x = x0 - 6 + (row % 2) * 1.8; x < x1;) {
          const w = 2.6 + r() * 3.2;
          const k = r();
          g.fillStyle = k < 0.02 ? C[0] : k < 0.09 ? C[1] : k > 0.94 ? C[3] : C[2];
          g.fillRect(x + 0.3, y, w - 0.6, rh + 0.3 + (r() < 0.2 ? 0.6 : 0));
          g.fillStyle = "rgba(255,235,200,.14)"; g.fillRect(x + 0.3, y, 0.6, rh);
          x += w;
        }
        g.fillStyle = "rgba(20,12,8,.5)"; g.fillRect(x0, y + rh - 0.5, x1 - x0, 0.7);
      }
      if (kind === "mousse") {
        for (let i = 0; i < (x1 - x0) * (y1 - y0) / 140; i++) {
          // plaques de mousse, plus fréquentes vers l'égout du toit (bas) et sur les bords
          const edge = r() < 0.35;
          const cx = edge ? (r() < 0.5 ? x0 + 2 + r() * 6 : x1 - 2 - r() * 6) : x0 + r() * (x1 - x0);
          const cy = y0 + Math.pow(r(), 0.4) * (y1 - y0);
          const sx = 3 + r() * 4, sy = 1.6 + r() * 1.6;
          g.fillStyle = "rgba(47,64,38,.55)"; g.beginPath(); g.ellipse(cx, cy, sx, sy, 0, 0, 7); g.fill();
          const n = 8 + (r() * 8 | 0);
          for (let j = 0; j < n; j++) {
            const a = r() * 7, d = Math.sqrt(r());
            g.fillStyle = pick(r, VERT, 1, 3);
            g.beginPath(); g.arc(cx + Math.cos(a) * sx * d * 0.9, cy + Math.sin(a) * sy * d * 0.9 - 0.3, 0.5 + r() * 0.7, 0, 7); g.fill();
          }
        }
      }
    } else if (kind === "chaume") {
      const rh = serre ? 3.8 : 5.4;
      for (let y = y1 - rh, row = 0; y > y0 - rh; y -= rh, row++) {
        g.fillStyle = grad(g, 0, y, 0, y + rh, [C[3], C[2], C[1]]); g.fillRect(x0, y, x1 - x0, rh);
        g.lineWidth = 0.5;
        for (let x = x0; x < x1; x += 0.8) {
          const len = rh * (0.5 + r() * 0.6), yy = y + r() * (rh - len * 0.7);
          const k = r();
          g.strokeStyle = k < 0.45 ? "rgba(78,58,34,.45)" : k < 0.85 ? "rgba(220,196,140,.35)" : "rgba(240,224,180,.45)";
          g.beginPath(); g.moveTo(x, yy); g.lineTo(x + (r() - 0.5) * 0.6, yy + len); g.stroke();
        }
        // bord festonné de la couche
        g.fillStyle = "rgba(40,26,12,.4)";
        for (let x = x0 - 2; x < x1; x += 3) { g.beginPath(); g.ellipse(x + r(), y + rh, 1.8, 0.75, 0, 0, Math.PI); g.fill(); }
        g.fillStyle = "rgba(255,240,200,.18)"; g.fillRect(x0, y, x1 - x0, 0.6);
      }
    }
  }

  function faitage(g, kind, x0, x1, y, r) {
    const C = TOITS[kind];
    if (kind === "tuile") {
      g.fillStyle = "rgba(30,10,10,.45)"; g.fillRect(x0, y + 1.3, x1 - x0, 1.2);
      for (let x = x0; x < x1; x += 3.4) {
        g.fillStyle = r() < 0.2 ? C[1] : C[2]; g.beginPath(); g.ellipse(x + 1.7, y, 1.9, 1.6, 0, 0, 7); g.fill();
        g.fillStyle = C[4]; g.fillRect(x + 0.8, y - 1, 1.6, 0.6);
      }
    } else if (kind === "ardoise") {
      g.fillStyle = "rgba(10,10,20,.45)"; g.fillRect(x0, y + 1, x1 - x0, 1.2);
      g.fillStyle = "#4a4e58"; rr(g, x0, y - 1.2, x1 - x0, 2.4, 1.2); g.fill();
      g.fillStyle = "#8a92a0"; g.fillRect(x0 + 1, y - 1, x1 - x0 - 2, 0.6);
    } else if (kind === "chaume") {
      g.fillStyle = "rgba(40,26,12,.45)"; g.fillRect(x0, y + 2.4, x1 - x0, 1.4);
      g.fillStyle = grad(g, 0, y - 2.6, 0, y + 2.6, [C[3], C[2], C[1]]); rr(g, x0, y - 2.6, x1 - x0, 5.2, 2.4); g.fill();
      g.strokeStyle = "rgba(60,40,20,.35)"; g.lineWidth = 0.5;
      g.beginPath();
      for (let x = x0 + 1; x < x1 - 1; x += 2.4) { g.moveTo(x, y + 1.6); g.lineTo(x + 1.2, y - 1.4); g.lineTo(x + 2.4, y + 1.6); }
      g.stroke();
      g.fillStyle = "rgba(255,240,200,.25)"; g.fillRect(x0 + 2, y - 2.4, x1 - x0 - 4, 0.6);
    } else {
      g.fillStyle = "rgba(20,12,8,.45)"; g.fillRect(x0, y + 1, x1 - x0, 1.2);
      poutre(g, x0, y - 1.2, x1 - x0, 2.4);
    }
  }

  function toit(g, P, r) {
    const st = P.st, kind = st.toit, C = TOITS[kind] || TOITS.tuile;
    const L = -5, R = P.W + 5, top = P.top, rid = P.ridge, ev = P.eave;
    const rond = kind === "chaume" ? 5 : 1.5;
    // ombre portée du débord de toit sur la façade
    g.fillStyle = grad(g, 0, ev - 1, 0, ev + 7, ["rgba(18,12,14,.6)", "rgba(18,12,14,0)"]);
    g.fillRect(0, ev - 1, P.W, 8);

    if (st.croupe) {
      const xa = 20, xb = P.W - 20;
      const planes = [
        { pts: [[L + 4, top], [R - 4, top], [xb, rid], [xa, rid]], ov: "rgba(255,244,222,.16)" },               // arrière
        { pts: [[L + 4, top], [xa, rid], [L, ev]], ov: "rgba(255,244,222,.10)" },                                // gauche
        { pts: [[R - 4, top], [R, ev], [xb, rid]], ov: "rgba(20,14,22,.28)" },                                    // droite
        { pts: [[xa, rid], [xb, rid], [R, ev], [L, ev]], ov: null },                                               // avant
      ];
      for (const pl of planes) {
        g.save(); poly(g, pl.pts); g.clip();
        matiere(g, kind, L, R, pl === planes[0] ? top : top, ev + 1, r, pl === planes[0]);
        if (pl.ov) { g.fillStyle = pl.ov; g.fillRect(L, top, R - L, ev - top + 2); }
        else { g.fillStyle = grad(g, 0, rid, 0, ev, ["rgba(255,240,220,.06)", "rgba(20,14,22,.2)"]); g.fillRect(L, rid, R - L, ev - rid); }
        g.restore();
      }
      // arêtiers (lignes de croupe)
      g.lineCap = "round";
      for (const [a, b] of [[[L + 4, top], [xa, rid]], [[R - 4, top], [xb, rid]], [[xa, rid], [L, ev]], [[xb, rid], [R, ev]]]) {
        g.strokeStyle = "#3e424e"; g.lineWidth = 2; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        g.strokeStyle = "#7e8694"; g.lineWidth = 0.6; g.beginPath(); g.moveTo(a[0] - 0.4, a[1] - 0.4); g.lineTo(b[0] - 0.4, b[1] - 0.4); g.stroke();
      }
      faitage(g, kind, xa, xb, rid, r);
    } else {
      // pan arrière (raccourci, plus éclairé)
      g.save(); rr(g, L + 1, top, R - L - 2, rid - top + 2, rond); g.clip();
      matiere(g, kind, L, R, top, rid + 2, r, true);
      g.fillStyle = "rgba(255,244,222,.16)"; g.fillRect(L, top, R - L, rid - top + 2);
      g.restore();
      // pan avant
      g.save(); rr(g, L, rid, R - L, ev - rid + 1, rond); g.clip();
      matiere(g, kind, L, R, rid, ev + 1, r, false);
      g.fillStyle = grad(g, 0, rid, 0, ev, ["rgba(255,240,220,.08)", "rgba(20,14,22,.22)"]); g.fillRect(L, rid, R - L, ev - rid + 1);
      g.fillStyle = grad(g, L, 0, R, 0, ["rgba(255,240,220,.10)", "rgba(255,240,220,0)", "rgba(20,14,22,.16)"]); g.fillRect(L, rid, R - L, ev - rid + 1);
      g.restore();
      // rives (planches de bout de toit)
      if (kind !== "chaume") {
        for (const x of [L, R - 1.6]) { poutre(g, x, top + 1, 1.6, ev - top); }
      }
      faitage(g, kind, L + 2, R - 2, rid, r);
    }
    // épaisseur du bord du toit (égout)
    if (kind === "chaume") {
      g.fillStyle = C[1]; rr(g, L, ev - 2, R - L, 3.6, 1.8); g.fill();
      g.strokeStyle = C[3]; g.lineWidth = 0.5;
      for (let x = L + 1; x < R - 1; x += 0.9) { g.beginPath(); g.moveTo(x, ev - 1.6); g.lineTo(x + (r() - 0.5) * 0.5, ev + 1 + r() * 0.9); g.stroke(); }
      g.fillStyle = "rgba(30,20,10,.5)"; g.fillRect(L + 2, ev + 1.4, R - L - 4, 0.8);
    } else {
      g.fillStyle = BOIS[0]; g.fillRect(L, ev - 0.2, R - L, 1.6);
      g.fillStyle = C[3]; g.fillRect(L, ev - 0.8, R - L, 0.6);
    }
    // contour sombre du toit (lisibilité de la silhouette)
    g.strokeStyle = "rgba(24,16,18,.55)"; g.lineWidth = 0.8;
    if (st.croupe) { poly(g, [[L + 4, top], [R - 4, top], [R, ev + 1.4], [L, ev + 1.4]]); g.stroke(); }
    else { rr(g, L, top, R - L, ev - top + 1.4, rond); g.stroke(); }
    // lucarne
    if (st.lucarne) {
      const cx = P.W / 2, ly = rid + 4, lw = 12, lh = 9;
      g.fillStyle = "rgba(20,14,22,.35)"; g.fillRect(cx - lw / 2 + 2, ly + 2, lw, lh);
      g.fillStyle = PIERRE_CHAUDE[3]; g.fillRect(cx - lw / 2, ly + 3, lw, lh - 3);
      const w = { x: cx - 3, y: ly + 4.4, w: 6, h: 5.5 };
      g.fillStyle = PIERRE_CHAUDE[4]; g.fillRect(w.x - 1, w.y - 1, w.w + 2, w.h + 1.6);
      vitreJour(g, w, false); meneaux(g, w);
      g.fillStyle = C[1]; poly(g, [[cx - lw / 2 - 1.5, ly + 3.6], [cx, ly - 2], [cx + lw / 2 + 1.5, ly + 3.6]]); g.fill();
      g.fillStyle = C[3]; poly(g, [[cx - lw / 2 - 1.5, ly + 3.6], [cx, ly - 2], [cx, ly - 0.6], [cx - lw / 2 + 0.5, ly + 3.6]]); g.fill();
      g.strokeStyle = "#3e424e"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx - lw / 2 - 1.5, ly + 3.6); g.lineTo(cx, ly - 2); g.lineTo(cx + lw / 2 + 1.5, ly + 3.6); g.stroke();
      P.lucarne = w;
    }
  }

  function cheminee(g, P, c, r) {
    const h = c.bas - c.y;
    // ombre portée sur le toit (vers le bas-droite)
    g.fillStyle = "rgba(18,12,16,.3)"; poly(g, [[c.x + c.w, c.y + 2], [c.x + c.w + 4, c.y + 5], [c.x + c.w + 4, c.bas + 3], [c.x + 2, c.bas + 3], [c.x, c.bas]]); g.fill();
    const ramp = c.four ? BRIQUE : PIERRE;
    g.fillStyle = ramp[0]; g.fillRect(c.x, c.y, c.w, h);
    for (let y = c.y + 2, row = 0; y < c.bas; y += c.four ? 1.6 : 2.4, row++) {
      for (let x = c.x + (row % 2 ? -1 : 0); x < c.x + c.w; x += c.four ? 2.6 : 3.4) {
        g.fillStyle = pick(r, ramp, 1, 3);
        g.fillRect(Math.max(c.x, x) + 0.25, y + 0.25, Math.min(c.four ? 2.1 : 2.9, c.x + c.w - Math.max(c.x, x) - 0.25), (c.four ? 1.6 : 2.4) - 0.5);
      }
    }
    g.fillStyle = "rgba(255,240,220,.18)"; g.fillRect(c.x, c.y, 0.8, h);
    g.fillStyle = "rgba(18,12,16,.3)"; g.fillRect(c.x + c.w - 1, c.y, 1, h);
    // couronnement + conduit (suie)
    g.fillStyle = PIERRE[3]; g.fillRect(c.x - 1, c.y - 0.6, c.w + 2, 2.4);
    g.fillStyle = PIERRE[4]; g.fillRect(c.x - 1, c.y - 0.6, c.w + 2, 0.6);
    g.fillStyle = "#16100e"; g.fillRect(c.x + 1, c.y - 0.2, c.w - 2, 1.4);
    g.fillStyle = "rgba(20,16,14,.4)"; g.fillRect(c.x, c.y + 1.8, c.w, 2);
  }

  // ---------------------------------------------------------------- assemblage + cache
  function peindre(g, b) {
    const P = plan(b), st = P.st;
    const r = rng((b.x * 73856093) ^ (b.y * 19349663) ^ 0x5bd1e995);
    // ombre portée au sol (vers le bas-droite) + ombre de contact
    for (const [o, a] of [[0, 0.1], [1.5, 0.1], [3, 0.08]]) {
      g.fillStyle = "rgba(22,26,34," + a + ")";
      rr(g, 5 - o, P.top + 10 - o, P.W + 2 + o * 2, P.H - P.top - 4 + o * 2, 5 + o); g.fill();
    }
    g.fillStyle = "rgba(16,18,24,.32)"; rr(g, -2, P.H - 3, P.W + 5, 5, 2.5); g.fill();

    g.save(); g.beginPath(); g.rect(0, P.yMur - 2, P.W, P.H - P.yMur + 2); g.clip();
    if (st.mur === "pierre") murPierre(g, P, r);
    else if (st.mur === "planches") murPlanches(g, P, r);
    else murColombage(g, P, r, st, st.mur === "echoppe");
    g.restore();

    if (st.lierre) { lierre(g, P, r, 0, 12, 4); lierre(g, P, r, P.W - 6, P.W, 14); }
    for (const w of P.wins) fenetre(g, P, w, st, r);
    if (st.mur === "pierre") { // oculus au-dessus de la porte
      const cx = P.door.x + P.door.w / 2, cy = P.yMur + 8;
      g.fillStyle = PIERRE_CHAUDE[4]; g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill();
      g.fillStyle = VERRE[1]; g.beginPath(); g.arc(cx, cy, 2.8, 0, 7); g.fill();
      g.fillStyle = BOIS[1]; g.fillRect(cx - 0.4, cy - 2.8, 0.8, 5.6); g.fillRect(cx - 2.8, cy - 0.4, 5.6, 0.8);
      P.oculus = { x: cx, y: cy, r: 2.8 };
    }
    porte(g, P, st, r);
    if (st.rosier) rosier(g, P, r);
    if (st.bois) tasDeBois(g, P, r);
    if (st.sacs) sacs(g, P);
    if (st.auvent) for (const w of P.wins) if (w.vitrine) auvent(g, P, w, st.auvent);
    toit(g, P, r);
    if (st.enseigne) enseigne(g, P, st);
    for (const c of P.chem) cheminee(g, P, c, r);
  }

  const cache = new Map();
  function image(b, dpr) {
    const key = (window.Palette ? Palette.version : 0) + "@" + dpr;
    const c = cache.get(b);
    if (c && c.key === key) return c;
    const P = plan(b);
    const cv = document.createElement("canvas");
    cv.width = Math.ceil((P.W + PX * 2) * dpr);
    cv.height = Math.ceil((P.H + PT + PB) * dpr);
    const g = cv.getContext("2d");
    if (window.Palette) Palette.brancher(g);
    g.setTransform(dpr, 0, 0, dpr, PX * dpr, PT * dpr);
    peindre(g, b);
    const out = { key, cv, ox: -PX, oy: -PT, w: P.W + PX * 2, h: P.H + PT + PB };
    cache.set(b, out);
    return out;
  }

  window.Batiments = { STYLES, plan, image, meneaux, VERRE };
})();
