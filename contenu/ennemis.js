/* Ennemis et boss.
   pv, vitesse, rayon (taille), degats (cœurs retirés au contact : 0.5 = un demi-cœur), aggro (distance de repérage, px)
   or : [min, max] pièces lâchées · xp : expérience gagnée
   dessin : "slime" | "loup" | "brute" | "ronces"  (dessins codés dans game.js)
   comportement : "poursuite" (défaut) | "charge" (se prépare puis fonce)
   boss : true → barre de vie en haut de l'écran + nom
   unique : nom d'un drapeau ; une fois vaincu, il ne revient plus
   phases : changements quand la vie passe sous un seuil (fraction des pv)
   butin : objets lâchés · surMort(S) : ce qui se passe dans l'histoire à sa mort
   elite : false → ne peut jamais apparaître en version « élite » (les boss et uniques ne le sont jamais)
   faible : formes d'arme qui font ×1,6 dégâts (« Efficace ! ») · resiste : formes qui ne font que ½ (« Ça glisse… »)
   agile : true → esquive une fois sur deux les armes lentes (hache, marteau) quand elle voit le coup venir
   (formes : "epee", "hache", "lance", "marteau" — le bestiaire du journal affiche ces points faibles)
   Bestiaire : battre 10 / 25 / 50 ennemis du même type donne de l'XP puis +1 dégât contre eux. */
(() => {
  const R = Royaume;

  R.ennemi({
    id: "slime", nom: "Slime", dessin: "slime",
    pv: 2, vitesse: 0.24, rayon: 6, degats: 0.5, aggro: 58, or: [1, 3], xp: 4,
  });

  R.ennemi({
    id: "wolf", nom: "Loup", dessin: "loup",
    pv: 4, vitesse: 0.55, rayon: 6, degats: 1, aggro: 105, or: [2, 4], xp: 9,
    agile: true,
  });

  R.ennemi({
    id: "brute", nom: "La Brute de la grotte", dessin: "brute",
    boss: true, unique: "bruteVaincue",
    pv: 22, vitesse: 0.42, rayon: 9, degats: 1.5, aggro: 150, or: [10, 16], xp: 45,
    phases: [
      { sous: 0.5, comportement: "charge", vitesse: 0.5,
        message: "La brute rugit et baisse la tête…" },
    ],
    butin: ["cle"],
  });

  // ================================================== chapitre 2
  // (dessin du loup en attendant les leurs : voir « À dessiner » dans SCENARIO.md)
  R.ennemi({
    id: "crocRonce", nom: "Croc-de-Ronce", dessin: "loup",
    boss: true, unique: "crocVaincu",
    pv: 30, vitesse: 0.5, rayon: 9, degats: 1.5, aggro: 170, or: [12, 18], xp: 70,
    faible: ["hache"],
    phases: [
      { sous: 0.5, comportement: "charge", vitesse: 0.6,
        message: "Croc-de-Ronce hérisse ses épines et gratte la terre…" },
    ],
    surMort: (S) => S.set("crocVaincu"),
  });

  R.ennemi({
    id: "loupRonce", nom: "Loup des ronces", dessin: "loup", elite: false,
    pv: 6, vitesse: 0.6, rayon: 6, degats: 1, aggro: 130, or: [2, 5], xp: 12,
    faible: ["hache"], resiste: ["epee"],          // peau d'écorce et d'épines : une épée glisse dessus
  });

  // la scierie hantée (quête secondaire ★★★)
  R.ennemi({
    id: "grandGris", nom: "Grand-Gris, chef de meute", dessin: "loup",
    boss: true, unique: "grandGrisVaincu",
    pv: 36, vitesse: 0.62, rayon: 9, degats: 1.5, aggro: 170, or: [15, 25], xp: 60,
    faible: ["lance"],                              // le chef de meute charge : une lance l'arrête net
    phases: [
      { sous: 0.6, comportement: "charge", message: "Grand-Gris hurle : la meute se resserre !" },
      { sous: 0.25, vitesse: 0.8, message: "Grand-Gris devient fou de rage !" },
    ],
  });
})();
