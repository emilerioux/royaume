/* Sol des cartes — pré-rendu UNE fois par carte dans une grande image (herbe, chemins,
   planchers, murs, eau, sol de grotte…). Le moteur n'a plus qu'à la recopier à chaque image
   et à dessiner par-dessus ce qui bouge (herbe au vent, eau, fleurs, potager).

   Comme le dessin n'est fait qu'une fois, on peut se permettre beaucoup de détails :
   brins d'herbe, taches de lumière, cailloux, bords de chemin où l'herbe déborde,
   planches avec veinures et clous, pierres jointées. */
(() => {
  "use strict";
  const T = 16;

  // rampes (sombre -> clair) ; la palette limitée les ramène à ses 16 couleurs
  const HERBE = ["#2c4a2a", "#4c6a30", "#647d34", "#7f9a3c", "#a8b84a"];
  const TERRE = ["#4a2e26", "#6e4a36", "#8a5e42", "#a87a56", "#c49a72"];
  const PLANCHER = ["#2e1c18", "#4a2e24", "#6a4430", "#82583c"];
  const GROTTE = ["#1e1822", "#2c2632", "#3c3442", "#4e4654"];
  const MUR = ["#2c2630", "#4a4250", "#6a6070", "#8a8090"];
  const EAU = ["#17434b", "#2a6470", "#4a8a94", "#9cc8c4"];
  const FLEURS = ["#f0e6d0", "#e6c860", "#d98aa0", "#c0a0d8"];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const pick = (r, a, lo, hi) => a[lo + Math.floor(r() * (hi - lo + 1))];

  const CHEMIN = new Set(["=", "x"]);
  const SANS_HERBE = new Set(["=", "x", "w", "#", "K", "^", "p"]);

  function peindre(g, m) {
    const r = rng(hash(m.id || "carte"));
    const W = m.w, H = m.h;
    const at = (x, y) => (m.g[y] && m.g[y][x]) || "";
    if (m.floor && m.interior) plancher(g, m, r);
    else if (m.floor) solGrotte(g, m, r);
    else herbe(g, m, r);

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = at(x, y), X = x * T, Y = y * T;
      if (CHEMIN.has(c)) terre(g, X, Y, r);
      else if (c === "w") eau(g, X, Y, r);
      else if (c === "p") potager(g, X, Y, r);
      else if (c === "F") { g.fillStyle = "rgba(60,36,28,.55)"; g.beginPath(); g.ellipse(X + 8, Y + 9, 7.5, 5, 0, 0, 7); g.fill(); }
    }
    // bords : l'herbe déborde sur la terre, ombre dans le creux du chemin
    if (!m.floor) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!CHEMIN.has(at(x, y))) continue;
      const X = x * T, Y = y * T;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const n = at(x + dx, y + dy);
        if (!n || SANS_HERBE.has(n)) continue;
        bordure(g, X, Y, dx, dy, r);
      }
      if (at(x, y) === "x") { g.fillStyle = "rgba(10,6,8,.65)"; g.beginPath(); g.ellipse(X + 8, Y + 8, 6, 5.5, 0, 0, 7); g.fill(); }
    }
    // tuiles « construites »
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = at(x, y), X = x * T, Y = y * T;
      if (c === "#" && m.zone === "grotte") rocher(g, m, x, y, r, "#");
      else if (c === "#") murInterieur(g, m, x, y, r);
      else if (c === "K") rocher(g, m, x, y, r, "K");
      else if (c === "^") seuil(g, m, X, Y);
      else if (c === "u") tapis(g, x, y, m);
      else if (c === "w") rive(g, m, x, y);
    }
  }

  // ---------------------------------------------------------------- herbe
  function herbe(g, m, r) {
    const Wp = m.w * T, Hp = m.h * T;
    g.fillStyle = HERBE[2]; g.fillRect(0, 0, Wp, Hp);
    // grandes taches d'ombre et de lumière (relief doux, pas de damier)
    const n = (m.w * m.h) / 3;
    for (let i = 0; i < n; i++) {
      const dark = r() < 0.5;
      g.fillStyle = dark ? "rgba(44,74,42,.16)" : "rgba(168,184,74,.12)";
      g.beginPath(); g.ellipse(r() * Wp, r() * Hp, 8 + r() * 22, 5 + r() * 12, r() * 3, 0, 7); g.fill();
    }
    // brins, trèfles, petites fleurs
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const X = x * T, Y = y * T;
      for (let i = 0; i < 16; i++) {
        const bx = X + r() * T, by = Y + r() * T, len = 1.4 + r() * 2.2;
        const k = r();
        g.strokeStyle = k < 0.55 ? HERBE[1] : HERBE[3];
        g.globalAlpha = k < 0.55 ? 0.55 : 0.35;
        g.lineWidth = 0.55; g.lineCap = "round";
        g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (r() - 0.5) * 1.2, by - len); g.stroke();
      }
      g.globalAlpha = 1;
      if (r() < 0.25) { // touffe de trèfle
        const cx = X + 3 + r() * 10, cy = Y + 3 + r() * 10;
        for (let j = 0; j < 3; j++) { g.fillStyle = j ? HERBE[3] : HERBE[1]; g.beginPath(); g.arc(cx + Math.cos(j * 2.1) * 0.9, cy + Math.sin(j * 2.1) * 0.9, 0.9, 0, 7); g.fill(); }
      }
      if (r() < 0.14) { // fleurette
        const cx = X + 2 + r() * 12, cy = Y + 2 + r() * 12;
        g.fillStyle = pick(r, FLEURS, 0, 3); g.beginPath(); g.arc(cx, cy, 0.8, 0, 7); g.fill();
        g.fillStyle = "#f4e08a"; g.fillRect(cx - 0.2, cy - 0.2, 0.4, 0.4);
      }
      if (r() < 0.06) { // caillou
        const cx = X + 2 + r() * 12, cy = Y + 2 + r() * 12;
        g.fillStyle = "rgba(30,20,30,.3)"; g.beginPath(); g.ellipse(cx + 0.4, cy + 0.5, 1.4, 0.8, 0, 0, 7); g.fill();
        g.fillStyle = "#8a8090"; g.beginPath(); g.ellipse(cx, cy, 1.3, 0.9, 0, 0, 7); g.fill();
        g.fillStyle = "#b0a8b4"; g.fillRect(cx - 0.7, cy - 0.6, 0.8, 0.4);
      }
    }
  }

  // ---------------------------------------------------------------- chemins de terre
  function terre(g, X, Y, r) {
    g.fillStyle = TERRE[2]; g.fillRect(X, Y, T, T);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = r() < 0.5 ? "rgba(110,74,54,.35)" : "rgba(196,154,114,.25)";
      g.beginPath(); g.ellipse(X + r() * T, Y + r() * T, 2 + r() * 4, 1 + r() * 2.5, r() * 3, 0, 7); g.fill();
    }
    // terre tassée : petites stries
    g.strokeStyle = "rgba(74,46,38,.25)"; g.lineWidth = 0.5;
    for (let i = 0; i < 3; i++) { const yy = Y + r() * T; g.beginPath(); g.moveTo(X + r() * 4, yy); g.lineTo(X + 6 + r() * 10, yy + (r() - 0.5)); g.stroke(); }
    // cailloux
    for (let i = 0; i < 3; i++) {
      if (r() < 0.35) continue;
      const cx = X + 1.5 + r() * 13, cy = Y + 1.5 + r() * 13, s = 0.5 + r() * 0.8;
      g.fillStyle = TERRE[0]; g.beginPath(); g.ellipse(cx + 0.3, cy + 0.4, 1.2 * s, 0.8 * s, 0, 0, 7); g.fill();
      g.fillStyle = r() < 0.5 ? TERRE[3] : "#9a909a"; g.beginPath(); g.ellipse(cx, cy, 1.1 * s, 0.75 * s, 0, 0, 7); g.fill();
      g.fillStyle = TERRE[4]; g.fillRect(cx - 0.6 * s, cy - 0.5 * s, 0.6 * s, 0.3);
    }
  }
  function bordure(g, X, Y, dx, dy, r) {
    // segment de bord (côté dx,dy de la tuile)
    const horiz = dy !== 0;
    const ex = dx > 0 ? X + T : X, ey = dy > 0 ? Y + T : Y;
    // ombre portée par l'herbe dans la terre (le bord haut/gauche est en contre-jour)
    g.fillStyle = "rgba(60,36,30,.35)";
    if (horiz) g.fillRect(X, dy < 0 ? Y : Y + T - 1.6, T, 1.6); else g.fillRect(dx < 0 ? X : X + T - 1.6, Y, 1.6, T);
    // l'herbe déborde : petites touffes arrondies
    for (let i = 0; i < 7; i++) {
      const t = (i + r() * 0.8) / 7 * T;
      const depth = 0.6 + r() * 2;
      const cx = horiz ? X + t : ex - dx * depth * 0.5;
      const cy = horiz ? ey - dy * depth * 0.5 : Y + t;
      g.fillStyle = HERBE[2]; g.beginPath(); g.ellipse(cx, cy, horiz ? 1.6 : depth, horiz ? depth : 1.6, 0, 0, 7); g.fill();
    }
    g.strokeStyle = HERBE[3]; g.lineWidth = 0.5; g.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const t = r() * T;
      const bx = horiz ? X + t : ex, by = horiz ? ey : Y + t;
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - dx * (1 + r() * 2) + (horiz ? (r() - 0.5) : 0), by - dy * (1 + r() * 2) - (horiz ? 0 : 1)); g.stroke();
    }
  }

  // ---------------------------------------------------------------- eau
  function eau(g, X, Y, r) {
    g.fillStyle = EAU[1]; g.fillRect(X, Y, T + 0.5, T + 0.5);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = r() < 0.6 ? "rgba(23,67,75,.35)" : "rgba(74,138,148,.3)";
      g.beginPath(); g.ellipse(X + r() * T, Y + r() * T, 3 + r() * 5, 1 + r() * 1.5, 0, 0, 7); g.fill();
    }
    // galets au fond
    for (let i = 0; i < 2; i++) {
      if (r() < 0.5) continue;
      g.fillStyle = "rgba(156,200,196,.18)"; g.beginPath(); g.ellipse(X + r() * T, Y + r() * T, 1.2, 0.8, 0, 0, 7); g.fill();
    }
  }

  // ---------------------------------------------------------------- potager (terre seulement)
  function potager(g, X, Y) {
    g.fillStyle = "#4a2e24"; g.fillRect(X, Y, T, T);
    for (const yy of [2, 10]) {
      g.fillStyle = "#6e4a36"; g.fillRect(X, Y + yy, T, 4);
      g.fillStyle = "rgba(196,154,114,.35)"; g.fillRect(X, Y + yy, T, 0.6);
      g.fillStyle = "rgba(30,16,14,.45)"; g.fillRect(X, Y + yy + 4, T, 1);
    }
  }

  // ---------------------------------------------------------------- intérieurs
  function plancher(g, m, r) {
    g.fillStyle = PLANCHER[1]; g.fillRect(0, 0, m.w * T, m.h * T);
    const ph = 4;
    for (let y = 0, row = 0; y < m.h * T; y += ph, row++) {
      let x = -((row * 7) % 13);
      while (x < m.w * T) {
        const len = 12 + r() * 14;
        const k = r();
        g.fillStyle = k < 0.12 ? PLANCHER[1] : k > 0.85 ? PLANCHER[3] : PLANCHER[2]; g.fillRect(x, y, len, ph);
        g.fillStyle = "rgba(255,220,170,.08)"; g.fillRect(x, y, len, 0.6);
        g.strokeStyle = "rgba(30,16,14,.25)"; g.lineWidth = 0.35;   // veinures
        g.beginPath(); g.moveTo(x + 1, y + 1.4 + r()); g.bezierCurveTo(x + len * 0.3, y + 1 + r() * 2, x + len * 0.6, y + 2 + r(), x + len - 1, y + 1.6 + r()); g.stroke();
        g.fillStyle = PLANCHER[0]; g.fillRect(x + len - 0.5, y, 0.5, ph);                   // joint
        g.fillStyle = "rgba(20,10,10,.5)"; g.fillRect(x + 1, y + 1.6, 0.5, 0.5); g.fillRect(x + len - 1.8, y + 1.6, 0.5, 0.5); // clous
        x += len;
      }
      g.fillStyle = PLANCHER[0]; g.fillRect(0, y + ph - 0.5, m.w * T, 0.5);
    }
    // usure au centre de la pièce, assombri sur les bords
    const cx = m.w * T / 2, cy = m.h * T / 2;
    const gr = g.createRadialGradient(cx, cy, 4, cx, cy, Math.max(m.w, m.h) * T * 0.6);
    gr.addColorStop(0, "rgba(255,220,170,.08)"); gr.addColorStop(1, "rgba(20,10,10,.35)");
    g.fillStyle = gr; g.fillRect(0, 0, m.w * T, m.h * T);
  }

  function murInterieur(g, m, x, y, r) {
    const X = x * T, Y = y * T;
    const at = (a, b) => (m.g[b] && m.g[b][a]) || "#";
    const bas = at(x, y + 1) !== "#";    // face visible du mur (au-dessus du sol)
    g.fillStyle = MUR[0]; g.fillRect(X, Y, T + 0.5, T + 0.5);
    if (bas) {
      // haut du mur (dessus) + face en pierres jointées
      g.fillStyle = MUR[2]; g.fillRect(X, Y, T + 0.5, 4);
      g.fillStyle = MUR[3]; g.fillRect(X, Y, T + 0.5, 0.8);
      for (let yy = Y + 4, row = 0; yy < Y + T; yy += 3, row++) {
        for (let xx = X - (row % 2) * 3; xx < X + T; xx += 6) {
          g.fillStyle = pick(r, MUR, 1, 2); g.fillRect(Math.max(X, xx) + 0.3, yy + 0.3, Math.min(5.4, X + T - Math.max(X, xx)), 2.4);
        }
      }
      g.fillStyle = "rgba(20,12,16,.45)"; g.fillRect(X, Y + T - 2, T + 0.5, 2);    // pied du mur
    } else {
      // dessus d'un mur épais : sombre, liseré clair côté pièce
      g.fillStyle = "#231c24"; g.fillRect(X, Y, T + 0.5, T + 0.5);
      g.fillStyle = MUR[1];
      if (at(x - 1, y) !== "#") g.fillRect(X, Y, 1.4, T + 0.5);
      if (at(x + 1, y) !== "#") g.fillRect(X + T - 1.4, Y, 1.4, T + 0.5);
      if (at(x, y - 1) !== "#") g.fillRect(X, Y, T + 0.5, 1.4);
    }
  }

  function seuil(g, m, X, Y) {
    g.fillStyle = "#1a1014"; g.fillRect(X, Y, T, T);
    g.fillStyle = PLANCHER[3]; g.fillRect(X + 1, Y, T - 2, 2);
    const gr = g.createLinearGradient(0, Y, 0, Y + T);
    gr.addColorStop(0, "rgba(255,200,130,.0)"); gr.addColorStop(1, "rgba(255,200,130,.35)");
    g.fillStyle = gr; g.fillRect(X + 2, Y + 2, T - 4, T - 2);
  }

  function tapis(g, x, y, m) {
    const X = x * T, Y = y * T;
    const at = (a, b) => (m.g[b] && m.g[b][a]) || "";
    const L = at(x - 1, y) !== "u", Rr = at(x + 1, y) !== "u", U = at(x, y - 1) !== "u", D = at(x, y + 1) !== "u";
    const x0 = X + (L ? 1 : 0), x1 = X + T - (Rr ? 1 : 0), y0 = Y + (U ? 1 : 0), y1 = Y + T - (D ? 1 : 0);
    g.fillStyle = "#6a2a30"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = "#8a3a3a"; g.fillRect(x0 + (L ? 1.5 : 0), y0 + (U ? 1.5 : 0), x1 - x0 - (L ? 1.5 : 0) - (Rr ? 1.5 : 0), y1 - y0 - (U ? 1.5 : 0) - (D ? 1.5 : 0));
    g.fillStyle = "#d8b45a";
    for (let i = 0; i < 4; i++) { g.save(); g.translate(X + 8, Y + 8); g.rotate(Math.PI / 4); g.fillRect(-2 + i * 0, -2, 4, 4); g.restore(); }
    g.fillStyle = "#8a3a3a"; g.save(); g.translate(X + 8, Y + 8); g.rotate(Math.PI / 4); g.fillRect(-1.2, -1.2, 2.4, 2.4); g.restore();
    g.strokeStyle = "rgba(240,220,170,.35)"; g.lineWidth = 0.4;
    if (L) { g.beginPath(); g.moveTo(x0 + 0.8, y0); g.lineTo(x0 + 0.8, y1); g.stroke(); }
    if (Rr) { g.beginPath(); g.moveTo(x1 - 0.8, y0); g.lineTo(x1 - 0.8, y1); g.stroke(); }
    if (U) { g.beginPath(); g.moveTo(x0, y0 + 0.8); g.lineTo(x1, y0 + 0.8); g.stroke(); }
    if (D) { g.beginPath(); g.moveTo(x0, y1 - 0.8); g.lineTo(x1, y1 - 0.8); g.stroke(); }
  }

  // ---------------------------------------------------------------- grotte
  function solGrotte(g, m, r) {
    g.fillStyle = GROTTE[1]; g.fillRect(0, 0, m.w * T, m.h * T);
    for (let i = 0; i < m.w * m.h * 0.8; i++) {
      g.fillStyle = r() < 0.5 ? "rgba(30,24,34,.5)" : "rgba(78,70,84,.35)";
      g.beginPath(); g.ellipse(r() * m.w * T, r() * m.h * T, 2 + r() * 6, 1 + r() * 3, r() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < m.w * m.h * 1.2; i++) {
      const cx = r() * m.w * T, cy = r() * m.h * T;
      g.fillStyle = GROTTE[0]; g.beginPath(); g.ellipse(cx + 0.3, cy + 0.4, 1, 0.6, 0, 0, 7); g.fill();
      g.fillStyle = GROTTE[3]; g.beginPath(); g.ellipse(cx, cy, 0.9, 0.55, 0, 0, 7); g.fill();
    }
    // flaques
    for (let i = 0; i < 4; i++) {
      const cx = r() * m.w * T, cy = r() * m.h * T;
      g.fillStyle = "rgba(40,60,80,.5)"; g.beginPath(); g.ellipse(cx, cy, 4 + r() * 5, 2 + r() * 2, 0, 0, 7); g.fill();
      g.fillStyle = "rgba(150,190,210,.25)"; g.fillRect(cx - 2, cy - 1, 2.5, 0.5);
    }
  }

  function rocher(g, m, x, y, r, ch) {
    const X = x * T, Y = y * T;
    const at = (a, b) => (m.g[b] && m.g[b][a]) || ch;
    const bas = at(x, y + 1) !== ch;
    g.fillStyle = "#16121a"; g.fillRect(X, Y, T + 0.5, T + 0.5);
    for (let i = 0; i < 4; i++) {
      const cx = X + 2 + r() * 12, cy = Y + 2 + r() * 10, rx = 3 + r() * 4, ry = 2.5 + r() * 3;
      const gr = g.createRadialGradient(cx - rx * 0.4, cy - ry * 0.5, 0.3, cx, cy, rx);
      gr.addColorStop(0, "#5a5264"); gr.addColorStop(0.6, "#3a3442"); gr.addColorStop(1, "#1e1822");
      g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, r(), 0, 7); g.fill();
    }
    if (bas) { g.fillStyle = "rgba(10,6,12,.6)"; g.fillRect(X, Y + T - 2.5, T + 0.5, 2.5); }
  }

  function rive(g, m, x, y) {
    const X = x * T, Y = y * T;
    const at = (a, b) => (m.g[b] && m.g[b][a]) || "w";
    if (at(x, y - 1) !== "w") {
      // berge du haut : la terre surplombe l'eau et y projette son ombre
      g.fillStyle = "rgba(10,20,30,.5)"; g.fillRect(X, Y, T + 0.5, 3.5);
      g.fillStyle = TERRE[1]; g.fillRect(X, Y, T + 0.5, 1.6);
      for (let i = 0; i < 6; i++) { g.fillStyle = HERBE[2]; g.beginPath(); g.ellipse(X + i * 3 + 1, Y + 0.6, 1.8, 1.4, 0, 0, 7); g.fill(); }
    }
    if (at(x, y + 1) !== "w") {
      g.fillStyle = "rgba(156,200,196,.55)"; g.fillRect(X, Y + T - 2, T + 0.5, 0.7);   // écume
      g.fillStyle = TERRE[3]; g.fillRect(X, Y + T - 1.2, T + 0.5, 1.2);
      for (let i = 0; i < 6; i++) { g.fillStyle = HERBE[2]; g.beginPath(); g.ellipse(X + i * 3 + 1.5, Y + T + 0.2, 1.8, 1.2, 0, 0, 7); g.fill(); }
    }
    if (at(x - 1, y) !== "w") { g.fillStyle = "rgba(10,20,30,.3)"; g.fillRect(X, Y, 1.5, T); }
    if (at(x + 1, y) !== "w") { g.fillStyle = "rgba(156,200,196,.5)"; g.fillRect(X + T - 1, Y, 1, T); }
  }

  // ---------------------------------------------------------------- cache
  const cache = new Map();
  function image(m, dpr) {
    const key = (window.Palette ? Palette.version : 0) + "@" + dpr;
    const c = cache.get(m);
    if (c && c.key === key) return c;
    const cv = document.createElement("canvas");
    cv.width = Math.ceil(m.w * T * dpr); cv.height = Math.ceil(m.h * T * dpr);
    const g = cv.getContext("2d");
    if (window.Palette) Palette.brancher(g);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    peindre(g, m);
    const out = { key, cv, w: m.w * T, h: m.h * T };
    cache.set(m, out);
    return out;
  }

  window.Sol = { image, HERBE, TERRE };
})();
