/* Objets qu'on peut avoir dans son sac. */
(() => {
  const R = Royaume;
  R.objet({ id: "miche", nom: "Miche de pain", icone: "🍞", desc: "Encore chaude. Maëlle la fait comme Aldric l'aimait." });
  R.objet({ id: "cle", nom: "Vieille clé", icone: "🗝️", desc: "Lâchée par la brute. Elle ouvre un coffre au fond de la grotte." });
  R.objet({ id: "amulette", nom: "Amulette du bosquet", icone: "🧿", desc: "Un disque de bois et de pierre verte. Elle est tiède, comme vivante." });
  R.objet({ id: "lettre", nom: "Lettre d'Aldric", icone: "✉️", desc: "Adressée à Maëlle. Jamais envoyée." });
  R.objet({ id: "caisse", nom: "Caisse d'Odon", icone: "📦", desc: "Lourde. Ça cliquette dedans." });
})();
