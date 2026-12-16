/* Décor — arbres (feuillus et sapins), dessinés en détail dans des images en cache.
   Le moteur n'anime que le balancement du feuillage au vent.
   Lumière en haut à gauche, ombre portée vers le bas à droite. */
(() => {
  "use strict";
  const T = 16;
  const FEUILLE = ["#1c3424", "#2c4a2a", "#46642e", "#647d34", "#8aa040", "#b8c060"];
  const SAPIN = ["#0f2a2a", "#1a3a34", "#2e5a44", "#4a7a50", "#7aa060"];
  const ECORCE = ["#2a1c18", "#4a3024", "#6a4834", "#8a6448"];
  const FRUIT = ["#9d303b", "#d26471"];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function radial(g, cx, cy, r, cols) {
    const gr = g.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.1, cx, cy, r * 1.05);
    cols.forEach((c, i) => gr.addColorStop(i / (cols.length - 1), c));
    return gr;
  }

  // ---------------------------------------------------------------- feuillu
  // repère : (0,0) = pied du tronc au sol
  function tronc(g, r, h) {
    g.fillStyle = "rgba(20,24,30,.28)"; g.beginPath(); g.ellipse(5, 0.5, 13, 4, 0, 0, 7); g.fill();     // ombre portée
    const gr = g.createLinearGradient(-3, 0, 3, 0);
    gr.addColorStop(0, ECORCE[3]); gr.addColorStop(0.45, ECORCE[2]); gr.addColorStop(1, ECORCE[0]);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-4.2, 0.6); g.quadraticCurveTo(-2.2, -1, -2, -4); g.lineTo(-1.6, -h);
    g.lineTo(1.6, -h); g.lineTo(2, -4); g.quadraticCurveTo(2.4, -1, 4.6, 0.6);
    g.quadraticCurveTo(0, -0.6, -4.2, 0.6); g.fill();
    // écorce
    g.strokeStyle = "rgba(30,18,16,.5)"; g.lineWidth = 0.4;
    for (let i = 0; i < 4; i++) { const x = -1.4 + i * 0.9; g.beginPath(); g.moveTo(x, -1); g.lineTo(x + (r() - 0.5) * 0.6, -h + 1); g.stroke(); }
    // racines
    g.fillStyle = ECORCE[1];
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 3.6, 0.2, 1.6, 0.7, s * 0.3, 0, 7); g.fill(); }
    // mousse au pied
    g.fillStyle = FEUILLE[3]; g.beginPath(); g.ellipse(-2.2, -0.6, 1.4, 0.6, 0, 0, 7); g.fill();
  }

  function feuillage(g, r, R, fruits) {
    const cy = -R - 9;
    // amas de touffes en dôme
    const tufts = [];
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2 + r() * 0.4;
      const d = R * (0.45 + r() * 0.35);
      tufts.push({ x: Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.82, r: R * (0.42 + r() * 0.18) });
    }
    tufts.push({ x: 0, y: cy, r: R * 0.6 });
    // 1) silhouette sombre
    g.fillStyle = FEUILLE[0];
    for (const t of tufts) { g.beginPath(); g.arc(t.x + 0.6, t.y + 0.8, t.r, 0, 7); g.fill(); }
    // 2) touffes modelées, du fond vers l'avant (les plus basses devant)
    tufts.sort((a, b) => a.y - b.y);
    for (const t of tufts) {
      const gr = g.createRadialGradient(t.x - t.r * 0.45, t.y - t.r * 0.5, t.r * 0.1, t.x, t.y, t.r * 1.05);
      gr.addColorStop(0, FEUILLE[4]); gr.addColorStop(0.3, FEUILLE[3]); gr.addColorStop(0.7, FEUILLE[2]); gr.addColorStop(1, FEUILLE[1]);
      g.fillStyle = gr;
      g.beginPath(); g.arc(t.x, t.y, t.r, 0, 7); g.fill();
      // bord inférieur de la touffe dans l'ombre
      g.strokeStyle = "rgba(28,52,36,.5)"; g.lineWidth = 0.6;
      g.beginPath(); g.arc(t.x, t.y, t.r - 0.3, 0.3, Math.PI - 0.3); g.stroke();
    }
    // 3) feuilles : petites ellipses, claires côté soleil, sombres côté ombre
    for (let i = 0; i < R * R * 1.1; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 1.05;
      const x = Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.85;
      const lit = -x - (y - cy) * 1.2 + (r() - 0.5) * R;   // éclairage haut-gauche
      g.fillStyle = lit > R * 0.9 ? FEUILLE[5] : lit > R * 0.2 ? FEUILLE[4] : lit > -R * 0.5 ? FEUILLE[3] : FEUILLE[1];
      g.globalAlpha = lit > R * 0.2 ? 0.75 : 0.6;
      g.beginPath(); g.ellipse(x, y, 0.95, 0.6, r() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    // 4) trous sombres dans le feuillage + une branche visible
    for (let i = 0; i < 3; i++) {
      const x = (r() - 0.3) * R * 0.9, y = cy + (r() - 0.2) * R * 0.7;
      g.fillStyle = "rgba(16,30,22,.55)"; g.beginPath(); g.ellipse(x, y, 1.6 + r(), 1 + r() * 0.6, r(), 0, 7); g.fill();
    }
    g.strokeStyle = ECORCE[1]; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(0.4, cy + R * 0.7); g.quadraticCurveTo(1.6, cy + R * 0.4, 2.8, cy + R * 0.25); g.stroke();
    // 5) fruits
    if (fruits) for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 0.85;
      const x = Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;
      g.fillStyle = FRUIT[0]; g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill();
      g.fillStyle = FRUIT[1]; g.fillRect(x - 0.5, y - 0.6, 0.45, 0.45);
    }
    // 6) liseré de lumière en haut à gauche
    g.strokeStyle = "rgba(230,240,170,.35)"; g.lineWidth = 0.8;
    g.beginPath(); g.arc(-0.5, cy - 0.5, R * 0.98, Math.PI * 1.05, Math.PI * 1.55); g.stroke();
  }

  // ---------------------------------------------------------------- sapin
  function sapin(g, r, R) {
    g.fillStyle = "rgba(20,24,30,.28)"; g.beginPath(); g.ellipse(5, 0.5, R * 0.9, 3.5, 0, 0, 7); g.fill();
    g.fillStyle = ECORCE[1]; g.fillRect(-1.3, -5, 2.6, 5.4);
    const H = R * 2.6, etages = 5;
    for (let i = 0; i < etages; i++) {
      const k = i / (etages - 1);               // 0 = bas, 1 = haut
      const w = R * (1.05 - k * 0.7), yb = -3 - k * (H - 6), yt = yb - H * 0.36;
      // étage : triangle aux bords dentelés
      g.fillStyle = SAPIN[0];
      g.beginPath(); g.moveTo(0, yt); g.lineTo(w + 0.6, yb + 0.8); g.lineTo(-w + 0.6, yb + 0.8); g.closePath(); g.fill();
      const gr = g.createLinearGradient(-w, 0, w, 0);
      gr.addColorStop(0, SAPIN[3]); gr.addColorStop(0.5, SAPIN[2]); gr.addColorStop(1, SAPIN[1]);
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, yt);
      const n = 6;
      for (let j = 0; j <= n; j++) { const x = w - (2 * w * j) / n; g.lineTo(x, yb + (j % 2 ? -0.6 : 0.6)); }
      g.closePath(); g.fill();
      // aiguilles claires côté soleil
      g.strokeStyle = SAPIN[4]; g.lineWidth = 0.45;
      for (let j = 0; j < 6; j++) {
        const x = -w * (0.2 + r() * 0.7), y = yb - r() * (yb - yt) * 0.6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - 1.2, y + 1); g.stroke();
      }
      g.fillStyle = "rgba(10,20,20,.35)"; g.fillRect(-w, yb - 0.2, w * 2, 0.8);
    }
  }

  // ---------------------------------------------------------------- cache des variantes
  const PAD = 22, HAUT = 46, BAS = 6, LARG = PAD * 2;
  const cache = new Map();
  function variante(kind, n, dpr) {
    const key = kind + n + "@" + dpr + "@" + (window.Palette ? Palette.version : 0);
    let v = cache.get(key);
    if (v) return v;
    const mk = () => {
      const cv = document.createElement("canvas");
      cv.width = Math.ceil(LARG * dpr); cv.height = Math.ceil((HAUT + BAS) * dpr);
      const g = cv.getContext("2d"); if (window.Palette) Palette.brancher(g);
      g.setTransform(dpr, 0, 0, dpr, PAD * dpr, HAUT * dpr);
      return { cv, g };
    };
    const r = rng(n * 9973 + (kind === "sapin" ? 7 : 1));
    const base = mk(), haut = mk();
    if (kind === "sapin") sapin(haut.g, r, 8 + r() * 2.5);
    else {
      const R = 9.5 + r() * 3;
      tronc(base.g, r, 10);
      feuillage(haut.g, r, R, kind === "fruitier");
    }
    v = { base: base.cv, haut: haut.cv };
    cache.set(key, v);
    return v;
  }

  // dessine un arbre dont le pied est en (x, y) (coordonnées écran du repère de jeu)
  function arbre(ctx, x, y, graine, vent, dpr, kind) {
    const v = variante(kind || "feuillu", graine % 6, dpr);
    ctx.drawImage(v.base, x - PAD, y - HAUT, LARG, HAUT + BAS);
    if (vent) {
      // le haut du feuillage bouge plus que le bas : léger cisaillement
      ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -vent * 0.035, 1, 0, 0); ctx.translate(-x, -y);
      ctx.drawImage(v.haut, x - PAD, y - HAUT, LARG, HAUT + BAS);
      ctx.restore();
    } else ctx.drawImage(v.haut, x - PAD, y - HAUT, LARG, HAUT + BAS);
  }

  window.Decor = { arbre };
})();
