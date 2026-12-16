/* Objets qu'on peut avoir dans son sac. */
(() => {
  const R = Royaume;
  R.objet({ id: "miche", nom: "Miche de pain", icone: "🍞", desc: "Encore chaude. Maëlle la fait comme Aldric l'aimait." });
  R.objet({ id: "cle", nom: "Vieille clé", icone: "🗝️", desc: "Lâchée par la brute. Elle ouvre un coffre au fond de la grotte." });
  R.objet({ id: "amulette", nom: "Amulette du bosquet", icone: "🧿", desc: "Un disque de bois et de pierre verte. Elle est tiède, comme vivante." });
  R.objet({ id: "lettre", nom: "Lettre d'Aldric", icone: "✉️", desc: "Adressée à Maëlle. Jamais envoyée." });
  R.objet({ id: "caisse", nom: "Caisse d'Odon", icone: "📦", desc: "Lourde. Ça cliquette dedans." });
  // chapitre 2 et quêtes secondaires
  R.objet({ id: "carteForet", nom: "Carte de la forêt", icone: "🗺️", desc: "Pour l'Ancien, de la part d'Odon. Le ruban n'est pas très serré…" });
  R.objet({ id: "micheGardien", nom: "Miche pour la pierre", icone: "🥖", desc: "Une miche aux noix dans un linge. Maëlle voudrait qu'elle soit posée sur la pierre." });
  R.objet({ id: "gantAldric", nom: "Gant de fer", icone: "🧤", desc: "Rouillé, gravé d'un « A ». Pia l'a trouvé près d'un trou plein de racines." });
  R.objet({ id: "anneauTresse", nom: "Anneau de jonc", icone: "💍", desc: "Un petit anneau de jonc tressé, posé sur la pierre à la place de la miche." });
})();
