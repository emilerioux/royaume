/* Articles de l'échoppe d'Odon.
   prix : nombre, ou fonction (S) => nombre
   dispo(S) : visible seulement si vrai · max : nombre d'achats possibles
   acheter(S) : effet de l'achat */
(() => {
  const R = Royaume;

  R.article({
    id: "potion", icone: "🧪", nom: "Potion de soin", desc: "Restaure tous tes cœurs.",
    prix: 10, acheter: (S) => S.soigner(),
  });
  R.article({
    id: "coeur", icone: "❤️", nom: "Cœur de chêne", desc: "Cœur maximal +1 (et soin complet).",
    prix: 50, max: 2, acheter: (S) => S.coeurMax(1),
  });
  R.article({
    id: "fer", icone: "🗡️", nom: "Épée de fer",
    desc: (S) => S.quete("caisse") === "done" ? "Arrivée dans ta caisse. Prix d'ami." : "Équilibrée, solide. +1 dégât, plus de portée.",
    prix: (S) => S.quete("caisse") === "done" ? 20 : 45, max: 1,
    dispo: (S) => !S.aArme("fer"), acheter: (S) => S.arme("fer"),
  });
})();
