/* Arbre de talents du chevalier : 1 point par niveau, à placer dans 3 branches.
   Le point se dépense quand on veut : à la montée de niveau, dans le journal ou près d'un feu de camp.

   R.talent({
     id, branche ("lame" | "garde" | "souffle"), nom, icone, desc,
     rangs   : nombre de fois qu'on peut le prendre (1 par défaut),
     requis  : points déjà placés dans la branche pour le débloquer (0 par défaut),
     bonus   : ce que donne CHAQUE rang (s'additionne) :
               force (dégâts), coeurs (cœurs max), parade (chance d'annuler un coup, 0.1 = 10 %),
               crit (chance de coup double), vitesse (0.08 = +8 %), recharge (-0.15 = compétences 15 % plus vite),
               regen (récupération hors combat, 1 = deux fois plus vite), xp (0.25 = +25 % d'XP),
               cadence (-0.2 = coups 20 % plus rapides), volDeVie (chance de ½ cœur par ennemi vaincu)
     special : effet à part codé dans le moteur — "peauDure" | "rempart"
     competence : id d'une compétence apprise en prenant le talent (contenu/competences.js)
   })
   Ajouter un talent = ajouter un bloc ici ; un nouveau « bonus » se lit dans game.js avec bonus("nom"). */
(() => {
  const R = Royaume;

  R.branche({ id: "lame", nom: "Lame", icone: "⚔️", desc: "Frapper plus fort, plus souvent, plus juste." });
  R.branche({ id: "garde", nom: "Garde", icone: "🛡️", desc: "Plus de cœurs, parer les coups, tenir debout." });
  R.branche({ id: "souffle", nom: "Souffle", icone: "🌬️", desc: "Vitesse, compétences et sagesse." });

  // ------------------------------------------------------------ Lame
  R.talent({ id: "affutage", branche: "lame", nom: "Bras de fer", icone: "💪", rangs: 3,
    desc: "+1 dégât à chaque coup.", bonus: { force: 1 } });
  R.talent({ id: "critique", branche: "lame", nom: "Coup juste", icone: "🎯", rangs: 2, requis: 1,
    desc: "10 % de chances qu'un coup fasse le double de dégâts.", bonus: { crit: 0.1 } });
  R.talent({ id: "cadence", branche: "lame", nom: "Lame vive", icone: "⚡", rangs: 2, requis: 3,
    desc: "Tes coups partent 10 % plus vite.", bonus: { cadence: -0.1 } });
  R.talent({ id: "voldevie", branche: "lame", nom: "Soif du combat", icone: "🩸", requis: 5,
    desc: "20 % de chances de regagner ½ cœur quand tu abats un ennemi.", bonus: { volDeVie: 0.2 } });

  // ------------------------------------------------------------ Garde
  R.talent({ id: "vigueur", branche: "garde", nom: "Vigueur", icone: "❤️", rangs: 3,
    desc: "+1 cœur maximum.", bonus: { coeurs: 1 } });
  R.talent({ id: "parade", branche: "garde", nom: "Parade", icone: "🛡️", rangs: 3, requis: 1,
    desc: "10 % de chances de parer un coup : aucun dégât.", bonus: { parade: 0.1 } });
  R.talent({ id: "secondvent", branche: "garde", nom: "Second vent", icone: "🍃", requis: 3,
    desc: "Hors combat, tes cœurs reviennent deux fois plus vite.", bonus: { regen: 1 } });
  R.talent({ id: "peaudure", branche: "garde", nom: "Peau dure", icone: "🪨", requis: 5,
    desc: "Les gros coups (1 cœur ½ ou plus) te font ½ cœur de moins.", special: "peauDure" });
  R.talent({ id: "rempart", branche: "garde", nom: "Dernier rempart", icone: "🏰", requis: 7,
    desc: "Une fois entre deux repos, un coup mortel te laisse à ½ cœur.", special: "rempart" });

  // ------------------------------------------------------------ Souffle
  R.talent({ id: "pasleger", branche: "souffle", nom: "Pas léger", icone: "👢", rangs: 2,
    desc: "+8 % de vitesse de marche.", bonus: { vitesse: 0.08 } });
  R.talent({ id: "ruee", branche: "souffle", nom: "Ruée", icone: "💨", requis: 1,
    desc: "Apprends la Ruée : une charge éclair où rien ne te touche.", competence: "ruee" });
  R.talent({ id: "concentration", branche: "souffle", nom: "Concentration", icone: "🧘", rangs: 2, requis: 2,
    desc: "Tes compétences se rechargent 15 % plus vite.", bonus: { recharge: -0.15 } });
  R.talent({ id: "souffle", branche: "souffle", nom: "Second souffle", icone: "💚", requis: 3,
    desc: "Apprends Second souffle : +1 cœur à la demande.", competence: "souffle" });
  R.talent({ id: "cri", branche: "souffle", nom: "Cri du gardien", icone: "📯", requis: 5,
    desc: "Apprends le Cri du gardien : fige les ennemis proches.", competence: "cri" });
  R.talent({ id: "sagesse", branche: "souffle", nom: "Esprit vif", icone: "📜", requis: 6,
    desc: "+25 % d'expérience gagnée.", bonus: { xp: 0.25 } });
})();
