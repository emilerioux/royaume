/* Compétences du chevalier (bouton ✦).
   effet    : comportement codé dans le moteur — "tourbillon" | "ruee" | "cri" | "souffle"
              (pour un effet nouveau, il faut l'ajouter dans game.js → EFFETS)
   recharge : temps avant de pouvoir la réutiliser (images, 60 ≈ 1 s)
   niveau   : niveau à partir duquel elle peut être proposée à la montée de niveau
              (null = s'apprend seulement par l'histoire) */
(() => {
  const R = Royaume;

  R.competence({
    id: "tourbillon", nom: "Tourbillon", icone: "🌀", effet: "tourbillon",
    desc: "Un tour complet sur toi-même : frappe tout ce qui t'entoure.",
    recharge: 220, niveau: null, degats: 1,   // appris auprès de Gaspard (quête « L'amulette du gardien »)
  });
  R.competence({
    id: "ruee", nom: "Ruée", icone: "💨", effet: "ruee",
    desc: "Une charge éclair droit devant. Tu es intouchable pendant la ruée.",
    recharge: 160, niveau: 3, degats: 1,
  });
  R.competence({
    id: "souffle", nom: "Second souffle", icone: "💚", effet: "souffle",
    desc: "Tu reprends ton souffle : +1 cœur.",
    recharge: 1500, niveau: 4,
  });
  R.competence({
    id: "cri", nom: "Cri du gardien", icone: "📯", effet: "cri",
    desc: "Un cri qui fige les ennemis proches quelques instants.",
    recharge: 600, niveau: 5,
  });
})();
