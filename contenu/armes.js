/* Armes du chevalier.
   forme    : "epee" | "hache" | "lance" | "marteau" (façon de frapper + dessin)
   degats   : dégâts de base (la Force du chevalier s'ajoute)
   portee   : rayon de la zone touchée (px) — la lance pique plus loin
   cadence  : durée d'un coup en images (plus c'est grand, plus c'est lent)
   recul    : force avec laquelle l'ennemi est repoussé
   lame     : longueur dessinée
   couleurs : [clair, moyen, sombre] du métal / bois, + garde (manche)
   coupe    : obstacles que l'arme peut détruire (pour les chapitres suivants)
   ameliorations : niveaux achetables à l'échoppe (prix en or, + dégâts) */
(() => {
  const R = Royaume;

  R.arme({
    // (l'id reste « bois » pour les anciennes sauvegardes)
    id: "bois", nom: "Épée courte", icone: "🗡️", forme: "epee",
    desc: "Une lame courte et usée, rangée depuis des années chez toi. Elle coupe encore.",
    degats: 1, portee: 14, cadence: 12, recul: 3.2, lame: 12,
    couleurs: ["#dfe5ea", "#a9b3bd", "#6f7883"], garde: "#8a6a3e",
    ameliorations: [{ prix: 15, degats: 1 }],
  });

  R.arme({
    id: "fer", nom: "Épée de fer", icone: "🗡️", forme: "epee",
    desc: "Équilibrée, solide. L'arme d'un vrai chevalier.",
    degats: 2, portee: 17, cadence: 12, recul: 3.6, lame: 14,
    couleurs: ["#eef1f5", "#c2c8d0", "#8b929c"], garde: "#b98f45",
    ameliorations: [{ prix: 30, degats: 1 }, { prix: 60, degats: 1 }],
  });

  // ----- armes des chapitres suivants (déjà jouables via le menu de debug)
  R.arme({
    id: "hache", nom: "Hache de Gaspard", icone: "🪓", forme: "hache",
    desc: "Lente mais terrible. Tranche les ronces.",
    degats: 3, portee: 18, cadence: 18, recul: 5.2, lame: 13,
    couleurs: ["#d9dde2", "#a6adb6", "#6c737c"], garde: "#6b4a2a",
    coupe: ["ronces"],
    ameliorations: [{ prix: 50, degats: 1 }, { prix: 90, degats: 1 }],
  });
  R.arme({
    id: "lance", nom: "Lance du vieux fort", icone: "🔱", forme: "lance",
    desc: "Frappe loin devant. Garde les ennemis à distance.",
    degats: 2, portee: 10, cadence: 14, recul: 6, lame: 22,
    couleurs: ["#e8ecf0", "#b5bcc6", "#7c848e"], garde: "#5a3f26",
    ameliorations: [{ prix: 60, degats: 1 }, { prix: 100, degats: 1 }],
  });
  R.arme({
    id: "marteau", nom: "Marteau de Brune", icone: "🔨", forme: "marteau",
    desc: "Très lent, très fort. Brise les rochers.",
    degats: 5, portee: 20, cadence: 24, recul: 7, lame: 13,
    couleurs: ["#a9a29a", "#7d766e", "#4f4a44"], garde: "#6b4a2a",
    coupe: ["rocher"],
    ameliorations: [{ prix: 80, degats: 2 }],
  });
})();
