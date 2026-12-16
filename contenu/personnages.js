/* Personnages (PNJ).
   ou(S)   : où il se trouve selon l'histoire → { carte, x, y } ou null (absent)
   look    : apparence — peau, cheveux, coiffure ("court" | "long" | "chignon" | "nattes" | "chauve"),
             barbe (couleur), haut, bas, robe (bool), tablier (couleur), chapeau ("bonnet" | "capuche"),
             accessoire ("baton" | "hache" | "rouleau"), enfant (bool), vieux (bool)
   paroles : liste de { si(S), dit: [script], une: "drapeau" } — la 1re qui convient est dite.
             Les quêtes passent toujours avant (donner / rendre / en cours).
   Un script = liste de répliques (texte) et d'étapes : voir CONTENU.md. */
(() => {
  const R = Royaume;
  const nuit = (S) => S.heure() === "nuit";

  // ------------------------------------------------------------ l'Ancien
  R.personnage({
    id: "ancien", nom: "Bertin, l'Ancien",
    ou: (S) => nuit(S) ? { carte: "manoir", x: 5, y: 3 } : { carte: "village", x: 12, y: 9 },
    look: { peau: "#d9ae82", cheveux: "#e2e2e2", coiffure: "long", barbe: "#ececec", haut: "#5b4a7c", bas: "#3b3150", robe: true, accessoire: "baton", vieux: true },
    paroles: [
      { si: nuit, dit: ["Il est tard, chevalier. Les honnêtes gens dorment.", "…Et ceux qui ne dorment pas finissent par voir des choses."] },
      { si: (S) => S.quete("amulette") === "done", dit: [
        "On dit que tu portes l'amulette du vieux gardien.",
        "Garde-la près de toi. Elle te mènera là où tu dois aller.",
        "Tu deviens fort, chevalier. Très fort. C'est bien.",
      ] },
      { si: (S) => S.flag("bruteVaincue"), une: "ancienBrute", dit: [
        "La brute est tombée ? Par la pierre… Par le ciel, je veux dire ! Quelle force.",
        "Plus fort qu'Aldric, sans doute. Bien plus fort.",
      ] },
      { dit: ["Que la route te soit clémente, chevalier.", "Mange bien, dors bien. Il te faut des forces."] },
    ],
  });

  // ------------------------------------------------------------ Maëlle
  R.personnage({
    id: "maelle", nom: "Maëlle",
    ou: () => ({ carte: "boulangerie", x: 5, y: 3 }),
    look: { peau: "#e6b98d", cheveux: "#7a4a26", coiffure: "chignon", haut: "#c9824a", bas: "#6b4a3a", robe: true, tablier: "#efe4cf", accessoire: "rouleau" },
    paroles: [
      // 🔀 CHOIX 1 : la lettre d'Aldric
      { si: (S) => S.a("lettre") && !S.flag("lettreDecidee"), dit: [
        { n: "", t: "La lettre d'Aldric pèse dans ton sac." },
        { q: "Donner la lettre à Maëlle ?", choix: [
          { t: "Lui donner la lettre", puis: [
            { n: "", t: "Tu lui tends la lettre. Elle reconnaît l'écriture tout de suite." },
            "C'est… c'est la sienne.",
            { n: "", t: "Elle lit. Longtemps. Ses mains tremblent un peu." },
            "« Si tu lis ceci, c'est que je ne suis pas revenu de la clairière. »",
            "La clairière… Il m'avait promis de ne plus y aller.",
            "Qui lui a dit que l'épée l'attendait ? Qui lui a mis ça en tête ?",
            "Merci, chevalier. Je crois que je le savais. J'avais juste besoin de le lire.",
            { faire: (S) => { S.retirer("lettre"); S.set("lettreDonnee"); S.set("lettreDecidee"); S.xp(25); } },
          ] },
          { t: "La garder pour toi", puis: [
            { n: "", t: "Tu replies la lettre et tu la gardes." },
            "Tu as l'air ailleurs, chevalier. Tout va bien ?",
            { faire: (S) => { S.set("lettreGardee"); S.set("lettreDecidee"); } },
          ] },
        ] },
      ] },
      { si: (S) => S.flag("lettreDonnee"), dit: [
        "Je relis sa lettre tous les soirs.",
        "S'il est encore quelque part… ramène-le-moi. Ou ramène-moi la vérité.",
      ] },
      { si: (S) => S.flag("lettreGardee"), dit: ["Tu me regardes bizarrement depuis quelques jours.", "Si tu sais quelque chose sur Aldric… tu me le dirais, n'est-ce pas ?"] },
      { si: (S) => S.quete("miche") === "done", dit: ["Gaspard a eu son pain ? Ce vieil ours ne dit jamais merci, mais il revient toujours."] },
      { dit: ["Ça sent bon le pain chaud, n'est-ce pas ?", "Je fais une miche de trop chaque matin. Une vieille habitude."] },
    ],
  });

  // ------------------------------------------------------------ Gaspard
  R.personnage({
    id: "gaspard", nom: "Gaspard, le bûcheron",
    ou: () => ({ carte: "village", x: 20, y: 34 }),
    look: { peau: "#c99468", cheveux: "#3a2a18", coiffure: "court", barbe: "#4a3220", haut: "#8a3e32", bas: "#4a3a2a", accessoire: "hache" },
    paroles: [
      { si: (S) => S.quete("amulette") === "done", dit: [
        "L'épée dans la pierre, au fond de la forêt… Mon grand-père la gardait.",
        "Il disait : « Personne ne la retire. Jamais. » Il ne disait pas pourquoi.",
      ] },
      { si: (S) => S.quete("miche") !== "done", dit: [
        "*coup de hache* … Tu as besoin de quelque chose ?",
        "Des slimes partout. Y en avait presque pas, avant.",
        "Avant quoi ? … Avant qu'Aldric s'en aille. Va pas répéter que j'ai dit ça.",
      ] },
      { dit: ["*coup de hache*", "Le bois de cette forêt devient dur comme de la pierre. Ça non plus, c'était pas comme ça avant."] },
    ],
  });

  // ------------------------------------------------------------ Odon
  R.personnage({
    id: "odon", nom: "Odon, le marchand", boutique: true,
    ou: () => ({ carte: "echoppe", x: 5, y: 2 }),
    look: { peau: "#e0b48a", cheveux: "#2a2a2a", coiffure: "chauve", barbe: "#2a2a2a", haut: "#3c8f6b", bas: "#2c4a3c", chapeau: "bonnet" },
    // phrases d'accueil de la boutique (une au hasard)
    accueil: [
      "Bienvenue ! Tout est à vendre, sauf le bouclier.",
      "Aldric ? J'ai racheté ses affaires quand il est parti. Faut bien vivre.",
      "Un conseil gratuit : ne va pas dans la forêt la nuit. Un conseil payant : achète une potion.",
      "L'Ancien m'achète des cartes de la forêt. Beaucoup de cartes. Je pose pas de questions.",
    ],
  });

  // ------------------------------------------------------------ Pia
  R.personnage({
    id: "pia", nom: "Pia",
    ou: (S) => S.flag("piaNuit") ? { carte: "village", x: 13, y: 19 } : { carte: "village", x: 3, y: 18 },
    look: { peau: "#e8bd92", cheveux: "#b5652e", coiffure: "nattes", haut: "#5d7fa8", bas: "#3d4f6a", robe: true, enfant: true },
    paroles: [
      { si: (S) => S.quete("branches") === "done", dit: ["Tu crois qu'il est méchant, le chevalier de branches ?", "Moi je crois qu'il est triste."] },
      { dit: ["Tu veux jouer à cache-cache ? … Non ? Bon."] },
    ],
  });

  // ------------------------------------------------------------ Rosalie (mère de Pia)
  R.personnage({
    id: "rosalie", nom: "Rosalie",
    ou: () => ({ carte: "chaumiereA", x: 5, y: 2 }),
    look: { peau: "#e3b58a", cheveux: "#a8582a", coiffure: "long", haut: "#6b8f6b", bas: "#4a5e48", robe: true, tablier: "#d8ccb4" },
    paroles: [
      { si: (S) => S.flag("piaVu"), dit: ["Pia dit que tu l'as vu, toi aussi. Le chevalier de branches.", "…Je préfère ne pas y penser. Garde-la loin de la forêt, veux-tu ?"] },
      { dit: [
        "Bonjour, chevalier. Pia t'a déjà raconté ses histoires de chevalier en branches ?",
        "Depuis le départ d'Aldric, elle dort mal. Comme nous tous, au fond.",
      ] },
    ],
  });

  // ------------------------------------------------------------ Firmin
  R.personnage({
    id: "firmin", nom: "Firmin",
    ou: (S) => S.quete("potager") === "done" && !nuit(S) ? { carte: "village", x: 18, y: 18 } : { carte: "chaumiereB", x: 5, y: 2 },
    look: { peau: "#cf9e74", cheveux: "#9a9a9a", coiffure: "court", haut: "#8a7a4a", bas: "#4a4030", chapeau: "bonnet", vieux: true },
    paroles: [
      { si: (S) => S.quete("potager") === "done", dit: [
        "Mon potager respire ! Mes choux te saluent, chevalier.",
        "Quarante ans que je cultive ici. Les bêtes de la forêt n'avaient jamais osé sortir.",
        "C'est comme si la forêt était… réveillée.",
      ] },
      { dit: [
        "Mes choux ! Mes navets ! Ces slimes sortent de la forêt toutes les nuits.",
        "Quarante ans que je cultive ici. Jamais vu ça.",
      ] },
    ],
  });

  // ------------------------------------------------------------ le chevalier de ronces (apparition)
  R.personnage({
    id: "ronces", nom: "???", muet: true, dessin: "ronces",
    ou: (S) => S.flag("roncesVisible") ? { carte: "village", x: 12, y: 24 } : null,
  });
})();
