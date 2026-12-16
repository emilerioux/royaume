/* Cartes du jeu. Une carte = Royaume.carte({ id, construire() }).
   Légende des caractères : voir CONTENU.md. */
(() => {
  const R = Royaume, { grid, put, rect, border, hline, vline, scatter } = R.grille;

  // Scènes jouées en interagissant avec une case (pierre, ronces, chêne…) : écrites dans
  // contenu/histoire.js (R.scenes.xxx), branchées ici dans `signs`. Une clé de `signs` marche
  // sur n'importe quelle case, pas seulement un panneau « S ».
  R.scenes = R.scenes || {};

  // Ronces et chêne mort : dessinés comme des arbres tant que la tuile « R » (ronces) n'a pas
  // de dessin. Quand elle en aura un, remplacer "T" par "R".
  const RONCE = "T";

  // Obstacles qui s'ouvrent avec l'histoire (chêne abattu, ronces tranchées).
  // Le moteur ne les connaît pas : un objet « sol » invisible remet la grille à jour à chaque
  // image (sa condition `si` fait le travail et répond toujours non). Ça tient après un
  // rechargement, puisque tout dépend des drapeaux.
  function obstacles(g, liste) {
    return {
      id: "_obstacles", objet: "", x: -9, y: -9,
      si: (S) => {
        for (const o of liste) {
          const c = o.ouvert(S) ? o.apres : o.car;
          for (const [x, y] of o.cases) if (g[y][x] !== c) g[y][x] = c;
        }
        return false;
      },
    };
  }

  // ======================================================== Bonrepos + forêt
  // Village (nord) + forêt (sud) = UNE seule carte continue.
  R.carte({
    id: "village",
    construire() {
      const W = 26, H = 44, g = grid(W, H, ".");
      const forestY = 21;               // rangée de la lisière (ligne d'arbres)
      border(g, "T");

      const buildings = [
        { x: 6, y: 2, w: 4, h: 4, kind: "bakery", door: { x: 7, y: 5 }, to: "boulangerie", name: "Boulangerie" },
        { x: 12, y: 1, w: 5, h: 5, kind: "manor", door: { x: 14, y: 5 }, to: "manoir", name: "Demeure de l'Ancien" },
        { x: 18, y: 2, w: 4, h: 4, kind: "cottage", door: { x: 19, y: 5 }, to: "chaumiereA", name: "Chez Rosalie" },
        { x: 6, y: 11, w: 4, h: 4, kind: "shop", door: { x: 7, y: 14 }, to: "echoppe", name: "Échoppe d'Odon" },
        { x: 16, y: 11, w: 4, h: 4, kind: "cottage2", door: { x: 17, y: 14 }, to: "chaumiereB", name: "Chez Firmin" },
      ];

      // -------- sentiers du village
      hline(g, 5, 22, 6, "=");
      hline(g, 5, 22, 15, "=");
      vline(g, 6, 15, 5, "=");
      vline(g, 6, 15, 22, "=");
      vline(g, 6, 15, 11, "=");
      vline(g, 6, 15, 12, "=");
      vline(g, 15, forestY, 11, "=");
      vline(g, 15, forestY, 12, "=");

      rect(g, 13, 8, 2, 2, "o");         // puits

      for (const b of buildings) rect(g, b.x, b.y, b.w, b.h, "H");
      for (const b of buildings) { put(g, b.door.x, b.door.y, "="); put(g, b.door.x, b.door.y + 1, "="); }

      // -------- potager de Firmin (clôturé, au sud-est)
      hline(g, 14, 21, 16, "f"); hline(g, 14, 21, 20, "f");
      vline(g, 17, 19, 14, "f"); vline(g, 17, 19, 21, "f");
      put(g, 17, 16, "=");               // portillon
      rect(g, 15, 17, 6, 3, "p");
      put(g, 17, 17, "="); put(g, 17, 18, "="); // allée entre les rangs

      // -------- coin des bottes de foin (cachette de Pia)
      put(g, 2, 17, "y"); put(g, 3, 17, "y"); put(g, 2, 18, "y");
      put(g, 7, 18, "c"); put(g, 8, 18, "c");

      // -------- détails
      for (const [x, y] of [[10, 5], [17, 5], [10, 16], [13, 16]]) put(g, x, y, "l");  // lanternes
      for (const [x, y] of [[18, 7], [19, 7], [20, 7], [6, 10], [7, 10], [8, 10], [2, 4], [3, 4]]) put(g, x, y, "F");
      put(g, 10, 12, "c"); put(g, 10, 13, "v");                  // caisses de l'échoppe
      put(g, 4, 2, "v"); put(g, 10, 2, "v");                     // tonneaux
      put(g, 10, 10, "S");                                       // panneau du village
      scatter(g, ",", 14, (x, y) => y > forestY - 2, 11);
      scatter(g, "~", 7, (x, y) => y > forestY - 2, 23);

      // -------- lisière : ligne d'arbres avec une trouée (x = 11,12)
      for (let x = 1; x < W - 1; x++) if (x < 11 || x > 12) put(g, x, forestY, "T");

      // ============ FORÊT (y : 22..42) ============
      rect(g, 3, 24, 3, 2, "T"); rect(g, 20, 25, 3, 3, "T");
      rect(g, 6, 31, 2, 4, "T"); rect(g, 17, 33, 4, 2, "T");
      rect(g, 9, 38, 3, 2, "T"); rect(g, 4, 35, 2, 3, "T"); rect(g, 22, 34, 2, 3, "T");
      vline(g, 22, 42, 11, "="); vline(g, 22, 42, 12, "=");
      hline(g, 12, 22, 34, "="); hline(g, 5, 12, 26, "=");
      hline(g, 1, 24, 29, "w"); put(g, 11, 29, "="); put(g, 12, 29, "=");
      put(g, 8, 26, "S");
      put(g, 11, 42, "K"); put(g, 12, 42, "K");
      put(g, 11, 41, "^"); put(g, 12, 41, "^");
      // chantier de Gaspard : bûches empilées, souches
      put(g, 22, 32, "L"); put(g, 23, 32, "L"); put(g, 18, 36, "n"); put(g, 15, 32, "n");
      // rochers, souches, champignons
      for (const [x, y] of [[2, 27], [16, 23], [23, 39], [7, 41], [19, 40]]) put(g, x, y, "r");
      for (const [x, y] of [[9, 23], [21, 30], [3, 32]]) put(g, x, y, "n");
      scatter(g, "m", 9, (x, y) => y < forestY + 2, 77);
      scatter(g, "~", 22, (x, y) => y < forestY + 1, 31);
      scatter(g, ",", 9, (x, y) => y < forestY + 1, 41);

      // ============ CHAPITRE 2 (ajouté après les dispersions pour ne pas les déplacer) ============
      // -------- sentier des gardiens : le chêne mort (23,34) le barre ; (24,34) mène à la clairière
      put(g, 23, 33, "T"); put(g, 24, 33, "T"); put(g, 24, 35, "T");
      put(g, 23, 34, RONCE); put(g, 24, 34, "=");
      // -------- la vieille scierie de Gaspard (sud-est)
      const scierie = { x: 18, y: 36, w: 4, h: 4, kind: "cottage", door: { x: 19, y: 39 }, to: "scierie", name: "Vieille scierie",
        style: { toit: "bardeau", mur: "planches" } };
      buildings.push(scierie);
      rect(g, scierie.x, scierie.y, scierie.w, scierie.h, "H");
      put(g, 19, 39, "="); hline(g, 13, 19, 40, "=");
      put(g, 20, 40, "S");                                       // panneau de la scierie
      put(g, 17, 37, "L"); put(g, 22, 37, "L"); put(g, 22, 38, "L");

      // -------- feux de camp « * » : se reposer = cœurs remplis + sauvegarde + point de réapparition
      put(g, 14, 24, "*");                                       // à l'orée de la forêt
      put(g, 14, 37, "*");                                       // avant la grotte et la scierie

      const nuitScierie = (S) => S.flag("scierieNuit") && S.quete("scierie") === "active";
      const piaPerdue = (S) => S.quete("piaPerdue") === "active" && !S.flag("piaRetrouvee");

      return {
        id: "village", g, name: "Village de Bonrepos", zone: "exterieur", forestY, buildings,
        portals: [{ x: 12, y: 41.5, name: "Grotte" }],
        spawn: { x: 11, y: 18 },
        transitions: [
          { x: 7, y: 5, to: "boulangerie", tx: 5, ty: 6 },
          { x: 14, y: 5, to: "manoir", tx: 5, ty: 6 },
          { x: 19, y: 5, to: "chaumiereA", tx: 4, ty: 5 },
          { x: 7, y: 14, to: "echoppe", tx: 5, ty: 6 },
          { x: 17, y: 14, to: "chaumiereB", tx: 4, ty: 5 },
          { x: 11, y: 41, to: "grotte", tx: 8, ty: 11 },
          { x: 12, y: 41, to: "grotte", tx: 8, ty: 11 },
          { x: 19, y: 39, to: "scierie", tx: 5, ty: 6 },
          { x: 24, y: 34, to: "clairiere", tx: 2, ty: 14 },
        ],
        signs: {
          "10,10": ["« Bonrepos — Que ton sommeil soit doux. »", "Au sud, par la trouée : la forêt. Une brute rôderait dans la grotte."],
          "8,26": ["Sentier de la forêt.", "Nord : le village. Est : le chantier de Gaspard. Sud : la grotte."],
          "23,34": R.scenes.chene,       // le chêne mort du sentier des gardiens
          "20,40": R.scenes.scierie,     // panneau de la scierie (attendre la nuit)
        },
        enemies: [
          { type: "slime", x: 7, y: 25 }, { type: "slime", x: 16, y: 27 },
          { type: "slime", x: 9, y: 33 }, { type: "slime", x: 19, y: 31 },
          { type: "slime", x: 6, y: 38 }, { type: "slime", x: 17, y: 42 },
          { type: "slime", x: 21, y: 28 },
          { type: "wolf", x: 5, y: 40 }, { type: "wolf", x: 23, y: 40 },
          // Pia s'est perdue : deux loups rôdent autour d'elle
          { type: "wolf", x: 6, y: 37, si: piaPerdue }, { type: "wolf", x: 2, y: 34, si: piaPerdue },
          // la scierie hantée, la nuit : la meute et Grand-Gris
          { type: "wolf", x: 16, y: 38, si: nuitScierie }, { type: "wolf", x: 23, y: 38, si: nuitScierie },
          { type: "wolf", x: 15, y: 41, si: nuitScierie }, { type: "wolf", x: 23, y: 41, si: nuitScierie },
          { type: "grandGris", x: 20, y: 41, si: nuitScierie },
        ],
        wells: ["13,8", "14,8", "13,9", "14,9"],
        // coins nommés : la 1re visite donne un peu d'XP (rectangles en cases, bornes comprises)
        lieux: [
          { id: "potager", nom: "Le potager de Firmin", x0: 14, y0: 16, x1: 21, y1: 20, xp: 4 },
          { id: "foin", nom: "Le coin du foin", x0: 1, y0: 16, x1: 4, y1: 19, xp: 4 },
          { id: "foret", nom: "La forêt de Bonrepos", x0: 1, y0: 22, x1: 24, y1: 27, xp: 8 },
          { id: "gue", nom: "Le gué", x0: 10, y0: 28, x1: 13, y1: 30, xp: 5 },
          { id: "chantier", nom: "Le chantier de Gaspard", x0: 19, y0: 30, x1: 24, y1: 33, xp: 6 },
          { id: "entreeGrotte", nom: "L'entrée de la grotte", x0: 9, y0: 40, x1: 14, y1: 42, xp: 6 },
        ],
        // objets posés au sol (ramassés en marchant dessus)
        sol: [
          { id: "caisseOdon", objet: "caisse", x: 2, y: 39, si: (S) => S.quete("caisse") === "active" },
          obstacles(g, [{ cases: [[23, 34]], car: RONCE, apres: ".", ouvert: (S) => S.flag("sentierOuvert") }]),
        ],
        // guirlandes des noces d'Aldric et Maëlle, jamais décrochées (en cases)
        guirlandes: [
          [9.9, 5.1, 12.1, 4.7], [16.9, 4.7, 18.1, 5.1],
          [5.6, 7.0, 10.4, 7.4], [15.4, 7.2, 21.6, 7.0],
        ],
        birds: true,
      };
    },
  });

  // ======================================================== intérieurs
  function interieur(id, name, s) {
    R.carte({
      id,
      construire() {
        const W = s.w, H = s.h, g = grid(W, H, ".");
        border(g, "#");
        put(g, s.door, H - 1, "^");
        for (const [fx, fy, fc] of (s.furniture || [])) put(g, fx, fy, fc);
        for (const k in (s.signs || {})) { const p = k.split(","); put(g, +p[0], +p[1], "S"); }
        return {
          id, g, name, zone: "interieur", floor: true, interior: true, forestY: 0,
          spawn: { x: s.door, y: H - 2 },
          transitions: [{ x: s.door, y: H - 1, to: "village", tx: s.back.x, ty: s.back.y }],
          signs: s.signs || {},
          enemies: [], wells: [],
          hearthPos: s.hearth || null,
        };
      },
    });
  }
  interieur("manoir", "Demeure de l'Ancien", {
    w: 11, h: 8, door: 5, back: { x: 14, y: 6 }, hearth: [8, 1],
    furniture: [[8, 1, "h"], [1, 1, "k"], [1, 2, "k"], [1, 3, "k"], [5, 4, "t"], [9, 5, "v"], [2, 5, "v"], [7, 4, "u"]],
    signs: {
      "3,1": ["Des cartes jaunies, une épée émoussée au mur.", "Sur la plus grande carte, une clairière de la forêt est entourée d'encre rouge… plusieurs fois."],
      "5,1": ["Une lettre cachetée, adressée au roi.", "« …envoyez-nous un chevalier. Jeune, vigoureux, sans attaches. »", "L'écriture est celle de l'Ancien."],
    },
  });
  interieur("boulangerie", "Boulangerie", {
    w: 11, h: 8, door: 5, back: { x: 7, y: 6 }, hearth: [2, 1],
    furniture: [[2, 1, "h"], [7, 3, "t"], [9, 5, "v"], [1, 4, "k"], [1, 5, "v"], [7, 4, "u"]],
    signs: { "5,1": ["Une couronne de fleurs séchées est clouée au mur.", "Un ruban : « Aldric & Maëlle — au printemps ». Le printemps est passé depuis longtemps."] },
  });
  interieur("echoppe", "Échoppe d'Odon", {
    w: 11, h: 8, door: 5, back: { x: 7, y: 15 },
    furniture: [[3, 4, "t"], [7, 4, "t"], [1, 2, "v"], [1, 3, "v"], [9, 2, "v"], [9, 3, "v"], [3, 5, "u"], [8, 1, "c"]],
    signs: { "2,1": ["Un bouclier cabossé est accroché derrière le comptoir.", "Une étiquette : « Pas à vendre. »"] },
  });
  interieur("chaumiereA", "Chez Rosalie", {
    w: 9, h: 7, door: 4, back: { x: 19, y: 6 }, hearth: [1, 1],
    furniture: [[1, 1, "h"], [6, 4, "b"], [3, 3, "t"], [7, 5, "v"], [2, 4, "u"]],
    signs: { "5,1": ["Des dessins d'enfant au fusain.", "Un bonhomme fait de traits noirs et pointus, avec deux yeux orange."] },
  });
  interieur("chaumiereB", "Chez Firmin", {
    w: 9, h: 7, door: 4, back: { x: 17, y: 15 }, hearth: [7, 1],
    furniture: [[7, 1, "h"], [2, 4, "b"], [5, 4, "t"], [1, 1, "k"], [6, 3, "u"]],
  });
  interieur("scierie", "Vieille scierie", {
    w: 11, h: 8, door: 5, back: { x: 19, y: 40 },
    furniture: [[1, 1, "L"], [2, 1, "L"], [1, 2, "L"], [7, 3, "t"], [9, 5, "c"], [9, 4, "c"], [1, 5, "v"], [5, 4, "u"]],
    signs: {
      "5,1": ["Une grande scie de long, mangée par la rouille.", "Sur les poteaux, tout autour : des marques de griffes, profondes comme des doigts."],
      "8,1": ["Une épine longue comme un clou est plantée dans le bois.", "Noire. Elle suinte encore une sève couleur d'ambre."],
    },
  });

  // ======================================================== grotte
  R.carte({
    id: "grotte",
    construire() {
      const W = 17, H = 14, g = grid(W, H, ".");
      border(g, "#");
      rect(g, 4, 4, 2, 2, "#"); rect(g, 11, 4, 2, 2, "#");
      rect(g, 7, 8, 3, 2, "#");
      put(g, 8, 13, "^");
      put(g, 13, 2, "C");
      for (const [x, y] of [[2, 10], [14, 9], [3, 2], [10, 11]]) put(g, x, y, "r");
      for (const [x, y] of [[2, 6], [14, 6], [6, 11], [12, 11], [9, 2]]) put(g, x, y, "m");
      return {
        id: "grotte", g, name: "Grotte de la brute", zone: "grotte", decouverteXp: 15,
        spawn: { x: 8, y: 11 },
        transitions: [{ x: 8, y: 13, to: "village", tx: 11, ty: 39 }],
        signs: {},
        enemies: [{ type: "brute", x: 8, y: 5 }],
        wells: [],
        floor: true,
        coffres: {
          "13,2": {
            id: "coffreGrotte", besoin: "cle", objets: ["amulette", "lettre"],
            ferme: ["Un lourd cadenas de fer. Il te faudrait une clé."],
            ouvre: ["Tu tournes la vieille clé… *clic*.", "À l'intérieur : une amulette ancienne… et une lettre pliée, tachée de boue."],
          },
        },
      };
    },
  });

  // ======================================================== clairière de la pierre (chapitre 2)
  // Au bout du sentier des gardiens (est du chantier de Gaspard). Une clairière ronde et muette,
  // un cercle de menhirs, l'épée dans la pierre au centre ; au sud, la vieille route des Saules,
  // bouchée par les ronces (coupées à la hache à la fin du chapitre).
  R.carte({
    id: "clairiere",
    construire() {
      const W = 26, H = 32, g = grid(W, H, ".");
      const cx = 13, cy = 11;                       // l'épée dans la pierre
      // forêt dense autour d'une clairière ronde (bord irrégulier, toujours le même)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const bruit = (((x * 92837 + y * 6151) >>> 0) % 7) / 7 * 1.6;
        if (Math.hypot(x - cx, (y - cy) * 1.1) > 8.6 + bruit) put(g, x, y, "T");
      }
      border(g, "T");
      // sentier des gardiens (ouest, depuis Bonrepos)
      rect(g, 1, 13, 5, 3, "."); hline(g, 1, 6, 14, "=");
      // couloir sud : la vieille route des Saules
      rect(g, 11, 19, 5, 12, ".");
      vline(g, 16, 30, 13, "=");
      // menhirs en cercle + la pierre au centre
      for (const [x, y] of [[10, 7], [16, 7], [8, 11], [18, 11], [10, 15], [16, 15]]) put(g, x, y, "r");
      put(g, cx, cy, "r");
      // ronces (tranchées à la hache)
      const ronces = [[11, 23], [12, 23], [13, 23], [14, 23], [15, 23]];
      for (const [x, y] of ronces) put(g, x, y, RONCE);
      // fleurs, hautes herbes, champignons
      scatter(g, ",", 10, (x, y) => y > 18, 7);
      scatter(g, "~", 9, (x, y) => y > 18, 19);
      scatter(g, "m", 7, null, 29);

      const scenes = {};
      scenes[cx + "," + cy] = R.scenes.pierre;
      for (const [x, y] of ronces) scenes[x + "," + y] = R.scenes.ronces;
      const nar = (t) => ({ n: "", t });          // narration (sinon le moteur affiche « Panneau »)
      scenes["10,7"] = [nar("Des signes usés, gravés dans le menhir : une main ouverte, posée sur une racine.")];
      scenes["16,15"] = [nar("Le même signe que sur ton amulette : une main ouverte sur une racine."), nar("Quelqu'un a gratté la pierre, juste à côté. Récemment.")];

      // les loups des ronces (si tu as tiré l'épée une 2e fois) : 3 au total, pas plus
      const loups = (k) => (S) => S.flag("epeeTiree") && S.tues("loupRonce") < 3 - k;
      return {
        id: "clairiere", g, name: "Clairière de la pierre", zone: "exterieur", forestY: 1,
        portals: [{ x: 1.5, y: 14.5, name: "Bonrepos" }, { x: 13.5, y: 29.5, name: "Route des Saules" }],
        spawn: { x: 2, y: 14 },
        transitions: [{ x: 1, y: 14, to: "village", tx: 22, ty: 34 }],
        signs: scenes,
        enemies: [
          { type: "crocRonce", x: 13, y: 16, si: (S) => S.flag("pierreEveillee") },
          { type: "loupRonce", x: 9, y: 13, si: loups(0) },
          { type: "loupRonce", x: 17, y: 13, si: loups(1) },
          { type: "loupRonce", x: 13, y: 17, si: loups(2) },
        ],
        wells: [],
        sol: [
          obstacles(g, [{ cases: ronces, car: RONCE, apres: ".", ouvert: (S) => S.flag("roncesCoupees") }]),
        ],
      };
    },
  });
})();
