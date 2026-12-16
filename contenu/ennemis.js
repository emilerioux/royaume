/* Ennemis et boss.
   pv, vitesse, rayon (taille), degats (cœurs retirés au contact), aggro (distance de repérage, px)
   or : [min, max] pièces lâchées · xp : expérience gagnée
   dessin : "slime" | "loup" | "brute" | "ronces"  (dessins codés dans game.js)
   comportement : "poursuite" (défaut) | "charge" (se prépare puis fonce)
   boss : true → barre de vie en haut de l'écran + nom
   unique : nom d'un drapeau ; une fois vaincu, il ne revient plus
   phases : changements quand la vie passe sous un seuil (fraction des pv)
   butin : objets lâchés · surMort(S) : ce qui se passe dans l'histoire à sa mort */
(() => {
  const R = Royaume;

  R.ennemi({
    id: "slime", nom: "Slime", dessin: "slime",
    pv: 2, vitesse: 0.24, rayon: 6, degats: 1, aggro: 58, or: [1, 3], xp: 4,
  });

  R.ennemi({
    id: "wolf", nom: "Loup", dessin: "loup",
    pv: 4, vitesse: 0.55, rayon: 6, degats: 1, aggro: 105, or: [2, 4], xp: 9,
  });

  R.ennemi({
    id: "brute", nom: "La Brute de la grotte", dessin: "brute",
    boss: true, unique: "bruteVaincue",
    pv: 22, vitesse: 0.42, rayon: 9, degats: 2, aggro: 150, or: [10, 16], xp: 45,
    phases: [
      { sous: 0.5, comportement: "charge", vitesse: 0.5,
        message: "La brute rugit et baisse la tête…" },
    ],
    butin: ["cle"],
  });
})();
