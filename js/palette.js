/* Palette limitée — toutes les couleurs dessinées sur le canevas sont ramenées
   à la couleur la plus proche d'une palette de 16 couleurs (palettes de Lospec.com).

   Le code de dessin garde ses couleurs « naturelles » (#hex, rgba(...)) : la palette
   s'applique au moment où la couleur est donnée au canevas (fillStyle, strokeStyle,
   shadowColor, addColorStop). La transparence (alpha) est conservée.
   La distance entre couleurs est mesurée en OKLab (perceptuelle), pas en RGB brut.

   Ajouter une palette : copier les 16 codes depuis lospec.com/palette-list/<nom>
   (bouton « HEX ») dans LISTE ci-dessous. Changer de palette : menu ⚙︎ du jeu,
   ou ?pal=<id> dans l'adresse (pal=aucune pour les couleurs d'origine). */
(() => {
  "use strict";

  const LISTE = {
    "lost-century": {
      nom: "Lost Century", auteur: "CopheeMoth",
      hex: ["d1b187", "c77b58", "ae5d40", "79444a", "4b3d44", "ba9158", "927441", "4d4539",
            "77743b", "b3a555", "d2c9a5", "8caba1", "4b726e", "574852", "847875", "ab9b8e"],
      // rampes choisies à la main (couleur du code -> n° de la palette), le reste = couleur la plus proche
      rampes: {
        // sol, arbres
        "#77854a": 8, "#748249": 8, "#586a35": 12, "#aebf7a": 9, "#e6dcc0": 10,
        "#ab8e63": 5, "#a2855b": 6, "#6f5a3c": 7,
        "#57713a": 12, "#5c7534": 12, "#3a5020": 4, "#b8c979": 11, "#5f4529": 7, "#3a2a19": 4,
        // toits : tuile, chaume, ardoise, bardeau, bardeau moussu
        "#4e2420": 4, "#74362a": 3, "#9c4c36": 2, "#bf6a48": 1, "#d99470": 0,
        "#4e3a22": 7, "#735a32": 6, "#9c8048": 5, "#c2a764": 0, "#dfc78c": 10,
        "#23252f": 4, "#363a48": 4, "#4f5566": 13, "#6d7686": 14, "#949fab": 15,
        "#33261b": 4, "#4f3b29": 7, "#6f553a": 6, "#8e704c": 5, "#ad8f66": 0,
        "#2f261d": 4, "#4a3b2b": 7, "#66533a": 13, "#82704f": 14, "#a08c68": 15,
        // murs : crépis, bois, planches, pierre, brique, verre, verdure
        "#7f705a": 14, "#a8987c": 15, "#cbbd9e": 10, "#e2d7bc": 10,
        "#86685e": 14, "#b18e80": 15, "#d3b2a0": 0, "#e8d0c0": 10,
        "#866a48": 6, "#b0905e": 5, "#d0b07a": 0, "#e4cc9a": 10,
        "#2a1f17": 4, "#433123": 4, "#5f4631": 7, "#7a5c40": 6,
        "#3a2b1e": 4, "#57412e": 7, "#73583e": 6, "#8c7050": 5,
        "#47423f": 4, "#67615a": 13, "#8a8379": 14, "#ada496": 15, "#c9c0b0": 10,
        "#4a4038": 7, "#6a5e50": 14, "#8c7f6c": 15, "#ab9d86": 0, "#c8bba2": 10,
        "#4a241e": 4, "#6e3628": 3, "#8e4a34": 2, "#a8604a": 1,
        "#1f2630": 4, "#33404e": 13, "#6f8496": 11,
        "#2f4026": 12, "#4a6234": 8, "#6d8742": 8, "#93a65a": 9,
        "#3f4d66": 12, "#6c8ca6": 11, "#8a4636": 3, "#5e6c48": 8, "#5f7a4e": 12, "#9c3b30": 2,
        "#ffe4a8": 0, "#f0a050": 5, "#ffd890": 0,
        "#e2e2e2": 10, "#ececec": 10, "#9a9a9a": 15, "#beb9be": 15, "#aea7ad": 15, "#d1ced0": 10,
        "#2c4a2a": 12, "#4c6a30": 8, "#647d34": 8, "#7f9a3c": 9, "#a8b84a": 9,
        "#4a2e26": 4, "#6e4a36": 7, "#8a5e42": 6, "#a87a56": 5, "#c49a72": 0,
        "#2e1c18": 4, "#4a2e24": 7, "#6a4430": 6, "#82583c": 6,
        "#1e1822": 4, "#2c2632": 4, "#3c3442": 13, "#4e4654": 13,
        "#2c2630": 4, "#4a4250": 13, "#6a6070": 14, "#8a8090": 15,
        "#17434b": 12, "#2a6470": 12, "#4a8a94": 11, "#9cc8c4": 11,
        "#1c3424": 4, "#46642e": 12, "#8aa040": 9, "#b8c060": 9,
        "#0f2a2a": 4, "#1a3a34": 4, "#2e5a44": 12, "#4a7a50": 12, "#7aa060": 11,
        "#2a1c18": 4, "#4a3024": 7, "#6a4834": 7, "#8a6448": 6,
        "#e3c77a": 0, "#c9a24e": 5, "#8f6e2e": 6,
      },
    },
    "na16": {
      nom: "NA16", auteur: "Nauris",
      hex: ["8c8fae", "584563", "3e2137", "9a6348", "d79b7d", "f5edba", "c0c741", "647d34",
            "e4943a", "9d303b", "d26471", "70377f", "7ec4c1", "34859d", "17434b", "1f0e1c"],
      rampes: {
        "#77854a": 7, "#748249": 7, "#586a35": 14, "#aebf7a": 6, "#e6dcc0": 5,
        "#ab8e63": 3, "#a2855b": 3, "#6f5a3c": 2,
        "#57713a": 7, "#5c7534": 7, "#3a5020": 14, "#b8c979": 6, "#5f4529": 3, "#3a2a19": 2,
        "#4e2420": 2, "#74362a": 9, "#9c4c36": 9, "#bf6a48": 8, "#d99470": 4,
        "#4e3a22": 2, "#735a32": 3, "#9c8048": 3, "#c2a764": 4, "#dfc78c": 5,
        "#23252f": 15, "#363a48": 2, "#4f5566": 1, "#6d7686": 0, "#949fab": 0,
        "#33261b": 15, "#4f3b29": 2, "#6f553a": 3, "#8e704c": 4, "#ad8f66": 5,
        "#2f261d": 15, "#4a3b2b": 2, "#66533a": 1, "#82704f": 1, "#a08c68": 0,
        "#7f705a": 3, "#a8987c": 4, "#cbbd9e": 5, "#e2d7bc": 5,
        "#86685e": 3, "#b18e80": 10, "#d3b2a0": 4, "#e8d0c0": 5,
        "#866a48": 3, "#b0905e": 8, "#d0b07a": 4, "#e4cc9a": 5,
        "#2a1f17": 15, "#433123": 2, "#5f4631": 2, "#7a5c40": 3,
        "#3a2b1e": 15, "#57412e": 2, "#73583e": 3, "#8c7050": 4,
        "#47423f": 15, "#67615a": 1, "#8a8379": 1, "#ada496": 0, "#c9c0b0": 5,
        "#4a4038": 2, "#6a5e50": 3, "#8c7f6c": 4, "#ab9d86": 4, "#c8bba2": 5,
        "#4a241e": 15, "#6e3628": 2, "#8e4a34": 9, "#a8604a": 10,
        "#1f2630": 15, "#33404e": 14, "#6f8496": 13,
        "#2f4026": 14, "#4a6234": 7, "#6d8742": 7, "#93a65a": 6,
        "#3f4d66": 13, "#6c8ca6": 12, "#8a4636": 9, "#5e6c48": 7, "#5f7a4e": 14, "#9c3b30": 9,
        "#ffe4a8": 5, "#f0a050": 8, "#ffd890": 4,
        "#e2e2e2": 5, "#ececec": 5, "#9a9a9a": 0, "#beb9be": 0, "#aea7ad": 0, "#d1ced0": 5,
        // sol (js/sol.js)
        "#2c4a2a": 14, "#4c6a30": 7, "#647d34": 7, "#7f9a3c": 6, "#a8b84a": 6,
        "#4a2e26": 2, "#6e4a36": 2, "#8a5e42": 3, "#a87a56": 3, "#c49a72": 4,
        "#2e1c18": 15, "#4a2e24": 2, "#6a4430": 3, "#82583c": 3,
        "#1e1822": 15, "#2c2632": 2, "#3c3442": 1, "#4e4654": 1,
        "#2c2630": 15, "#4a4250": 1, "#6a6070": 0, "#8a8090": 0,
        "#17434b": 14, "#2a6470": 13, "#4a8a94": 13, "#9cc8c4": 12,
        // arbres (js/decor.js)
        "#1c3424": 14, "#46642e": 7, "#8aa040": 6, "#b8c060": 6,
        "#0f2a2a": 15, "#1a3a34": 14, "#2e5a44": 14, "#4a7a50": 13, "#7aa060": 7,
        "#2a1c18": 15, "#4a3024": 2, "#6a4834": 3, "#8a6448": 3,
        // foin
        "#e3c77a": 5, "#c9a24e": 4, "#8f6e2e": 3,
        // scène de l'écran-titre (collines vertes plutôt que sarcelle)
        "#6f7c45": 7, "#3f4c2b": 7, "#48532e": 7, "#2c3419": 2,
      },
    },
  };
  const DEFAUT = "na16";

  // ---------------------------------------------------------------- OKLab
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  function oklab(r, g, b) {
    r = lin(r); g = lin(g); b = lin(b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }

  let cur = null;          // { id, rgb:[[r,g,b]...], lab:[[L,a,b]...] } ou null = couleurs d'origine
  const memo = new Map();  // "r,g,b" -> "r,g,b" de la palette

  function proche(r, g, b) {
    const k = r + "," + g + "," + b;
    let v = memo.get(k);
    if (v) return v;
    const f = cur.force.get(k);
    if (f !== undefined) { v = cur.rgb[f].join(","); memo.set(k, v); return v; }
    const q = oklab(r, g, b);
    let best = 0, bd = 1e9;
    for (let i = 0; i < cur.lab.length; i++) {
      const p = cur.lab[i];
      // la clarté pèse un peu plus que la teinte : garde le modelé (ombre / lumière)
      const d = 1.4 * (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    v = cur.rgb[best].join(",");
    if (memo.size > 6000) memo.clear();
    memo.set(k, v);
    return v;
  }

  const RE_RGB = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/;
  const deja = new Map();  // chaîne reçue -> chaîne ramenée à la palette (évite de re-analyser)
  function snap(c) {
    if (!cur || typeof c !== "string") return c;
    let v = deja.get(c);
    if (v === undefined) {
      v = snap0(c);
      if (deja.size > 20000) deja.clear();
      deja.set(c, v);
    }
    return v;
  }
  function snap0(c) {
    if (c.charCodeAt(0) === 35) { // "#"
      let h = c.slice(1);
      if (h.length === 3 || h.length === 4) h = h.split("").map((x) => x + x).join("");
      const n = parseInt(h.slice(0, 6), 16);
      const a = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1;
      const p = proche((n >> 16) & 255, (n >> 8) & 255, n & 255);
      return a < 1 ? "rgba(" + p + "," + a.toFixed(3) + ")" : "rgb(" + p + ")";
    }
    const m = RE_RGB.exec(c);
    if (!m) return c;
    const p = proche(Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3]));
    return m[4] !== undefined ? "rgba(" + p + "," + m[4] + ")" : "rgb(" + p + ")";
  }

  // branche la palette sur un contexte 2D (le canevas du jeu, les caches hors écran…)
  const proto = CanvasRenderingContext2D.prototype;
  function brancher(ctx) {
    if (ctx.__palette) return ctx;
    for (const k of ["fillStyle", "strokeStyle", "shadowColor"]) {
      const d = Object.getOwnPropertyDescriptor(proto, k);
      Object.defineProperty(ctx, k, {
        configurable: true,
        get() { return d.get.call(this); },
        set(v) { d.set.call(this, snap(v)); },
      });
    }
    ctx.__palette = true;
    return ctx;
  }
  const addStop = CanvasGradient.prototype.addColorStop;
  CanvasGradient.prototype.addColorStop = function (o, c) { return addStop.call(this, o, snap(c)); };

  let version = 0;
  function choisir(id) {
    memo.clear(); deja.clear(); version++;
    const p = LISTE[id];
    if (!p) { cur = null; return "aucune"; }
    const rgb = p.hex.map((h) => { const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
    const force = new Map();
    for (const h in p.rampes || {}) { const n = parseInt(h.slice(1), 16); force.set(((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255), p.rampes[h]); }
    cur = { id, rgb, force, lab: rgb.map((c) => oklab(c[0], c[1], c[2])) };
    return id;
  }

  // choix initial : ?pal=… dans l'adresse, sinon le dernier choix, sinon la palette par défaut
  let depart = DEFAUT;
  try {
    const q = new URLSearchParams(location.search).get("pal");
    const memoire = localStorage.getItem("quete-palette");
    depart = q || memoire || DEFAUT;
  } catch (e) {}
  choisir(depart);

  window.Palette = {
    liste: LISTE,
    get id() { return cur ? cur.id : "aucune"; },
    get version() { return version; },
    get couleurs() { return cur ? cur.rgb.map((c) => "rgb(" + c.join(",") + ")") : []; },
    choisir(id) {
      const r = choisir(id);
      try { localStorage.setItem("quete-palette", r); } catch (e) {}
      return r;
    },
    brancher, snap,
  };
})();
