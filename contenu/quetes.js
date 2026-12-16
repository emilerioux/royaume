/* Quêtes. Une quête = Royaume.quete({...}).
   type      : "principale" | "secondaire"
   chapitre  : numéro du chapitre (pour le journal)
   donneur   : id du PNJ qui la donne (absent = elle démarre par un script : S.commencer(id))
   rendre    : id du PNJ à qui la rendre (défaut : le donneur)
   dispo(S)  : quand elle devient disponible (défaut : tout de suite)
   objectif  : { tuer: "slime", n: 5 } | { livrer: "miche", a: "gaspard" } | { trouver: "amulette" }
               | { drapeau: "piaVu" } | { parler: "maelle" }
   resume    : une phrase pour le journal
   suivi     : texte court affiché en haut de l'écran pendant la quête
   donneObjet: objet remis en acceptant · garderObjet : ne pas reprendre l'objet trouvé à la fin
   recompense: { or, xp, objet, arme, competence, coeur }
   offre / encours / fin / apres : scripts (voir CONTENU.md) */
(() => {
  const R = Royaume;
  const arrive = (S) => S.flag("arrive");

  // ================================================== CHAPITRE 1 — principales
  R.quete({
    id: "potager", nom: "Le potager assiégé", type: "principale", chapitre: 1,
    resume: "Des slimes sortent de la forêt et ravagent le potager de Firmin. L'Ancien veut voir ce que vaut ta lame.",
    donneur: "ancien", dispo: arrive,
    objectif: { tuer: "slime", n: 5 },
    suivi: "Slimes détruits",
    recompense: { or: 20, xp: 30 },
    offre: [
      "Ah ! Te voilà enfin. Le roi a donc reçu ma lettre.",
      "Je suis Bertin. Ici, on m'appelle l'Ancien.",
      "Aldric ? … Parti. La forêt garde parfois ceux qui l'aiment trop. N'en parlons plus.",
      "Plus pressant : chaque nuit, des slimes sortent de la forêt et ravagent le potager de Firmin.",
      "Va à la lisière, au sud, et détruis-en cinq. Montre-moi ce que vaut ta lame.",
    ],
    encours: ["Cinq slimes, chevalier. J'ai hâte de voir ta force."],
    fin: [
      "Cinq ! Et sans trop d'égratignures.",
      "Tu es plus fort que lui… Plus fort qu'Aldric, je veux dire. Bien. Très bien.",
      "Prends cette bourse. Et reviens me voir souvent : j'aime suivre tes progrès.",
    ],
  });

  R.quete({
    id: "miche", nom: "La miche aux noix", type: "principale", chapitre: 1,
    resume: "Porter à Gaspard le pain que Maëlle cuit encore chaque matin… pour quelqu'un qui n'est jamais revenu.",
    donneur: "maelle", rendre: "gaspard", dispo: arrive,
    objectif: { livrer: "miche", a: "gaspard" },
    suivi: "Porter la miche à Gaspard (forêt, à l'est)",
    donneObjet: "miche",
    recompense: { or: 15, xp: 25 },
    offre: [
      "Bonjour, chevalier. Moi, c'est Maëlle.",
      "Tu tombes bien : Gaspard, le bûcheron, n'est pas venu chercher son pain.",
      "Tu la lui portes ? Il travaille dans la forêt, à l'est, près de ses piles de bûches.",
      "C'est une miche aux noix. Je… je la faisais pour quelqu'un, avant.",
    ],
    encours: ["Gaspard est à l'est de la forêt. La miche ne restera pas chaude éternellement !"],
    fin: [
      "Hm ? Du pain de Maëlle ?",
      "…Aux noix. Elle en fait encore.",
      "C'était le pain d'Aldric. Elle en cuit un tous les matins, au cas où il reviendrait.",
      "Merci, chevalier. Tiens, pour ta peine.",
    ],
  });

  R.quete({
    id: "amulette", nom: "L'amulette du gardien", type: "principale", chapitre: 1,
    resume: "Une brute à la cape rouge garde, dans la grotte, la clé du coffre où dort l'amulette du grand-père de Gaspard.",
    donneur: "gaspard", dispo: (S) => S.quete("miche") === "done",
    objectif: { trouver: "amulette" },
    suivi: "Vaincre la brute de la grotte, ouvrir le coffre",
    garderObjet: true,
    recompense: { or: 40, xp: 60, competence: "tourbillon" },
    offre: [
      "Tu as l'air de savoir tenir une lame.",
      "Une brute s'est installée dans la grotte, au sud. Elle porte une cape rouge… je l'ai vue de loin.",
      "Elle garde une vieille clé. Derrière, un coffre. Dedans, l'amulette de mon grand-père.",
      "Il était le gardien de quelque chose, dans cette forêt. Il ne m'a jamais dit quoi.",
      "Rapporte-la-moi, et je t'apprendrai son vieux coup de hache.",
    ],
    encours: ["La brute d'abord, elle a la clé. Le coffre est au fond de la grotte."],
    fin: [
      "L'amulette ! Elle est tiède… Elle ne l'était pas, avant.",
      "Et la cape rouge sur la brute… C'était celle d'Aldric. J'en suis sûr.",
      "Il est allé à la clairière. Là où se trouve l'épée dans la pierre.",
      "Garde l'amulette. Mon grand-père disait qu'elle « reconnaît » les gardiens.",
      "Et voilà le coup promis : tu tournes sur toi-même, et tu ne retiens rien.",
    ],
    apres: [
      { titre: "Fin du chapitre 1", sous: "Bonrepos garde ses secrets. La clairière t'attend." },
      { n: "", t: "Le chapitre 2 arrive bientôt. En attendant, Bonrepos a encore des choses à te dire…" },
    ],
  });

  // ================================================== CHAPITRE 1 — secondaires
  R.quete({
    id: "caisse", nom: "La caisse d'Odon", type: "secondaire", chapitre: 1,
    resume: "Odon a perdu une caisse de marchandises dans la forêt, à l'ouest, après la rivière.",
    donneur: "odon", dispo: arrive,
    objectif: { trouver: "caisse" },
    suivi: "Retrouver la caisse (forêt, à l'ouest, après la rivière)",
    recompense: { or: 25, xp: 30 },
    offre: [
      "Bienvenue chez Odon ! Potions, cœurs, épées… et ragots gratuits.",
      "Dis donc, toi qui as une épée : ma caisse de marchandises est tombée de ma charrette.",
      "Dans la forêt, à l'ouest, après la rivière. Les loups rôdaient, j'ai pas traîné.",
      "Ramène-la-moi et je te ferai un prix d'ami.",
    ],
    encours: ["Ma caisse, chevalier ! À l'ouest de la forêt, au sud de la rivière. Méfie-toi des loups."],
    fin: [
      "Ma caisse ! Intacte ! … Presque.",
      "Oh, il y a l'épée de fer que j'attendais. Je te la fais à moitié prix, foi d'Odon.",
      "Et tiens, pour le dérangement.",
    ],
  });

  R.quete({
    id: "branches", nom: "Le chevalier de branches", type: "secondaire", chapitre: 1,
    resume: "Pia jure avoir vu un chevalier fait de branches à la lisière, la nuit. Personne ne la croit.",
    donneur: "pia", dispo: arrive,
    objectif: { drapeau: "piaVu" },
    suivi: "Voir le chevalier de branches avec Pia",
    recompense: { xp: 40, or: 10 },
    offre: [
      "T'es le nouveau chevalier ? Le vrai ?",
      "Moi c'est Pia. J'en ai vu un, moi aussi, de chevalier. Un chevalier fait de branches.",
      "Il était à la lisière, la nuit. Avec des yeux comme des braises.",
      "Personne me croit. Maman dit que je rêve.",
      "Viens avec moi ce soir. Tu verras !",
    ],
    encours: [
      { si: (S) => S.heure() !== "nuit", alors: [
        { q: "Attendre la nuit avec Pia ?", choix: [
          { t: "Attendre la nuit", puis: [
            { fondu: (S) => { S.heure("nuit"); S.set("piaNuit"); } },
            { n: "", t: "Le soleil se couche sur Bonrepos. Les lanternes s'allument une à une." },
            "Viens ! Je t'attends près de la trouée, à la lisière.",
          ] },
          { t: "Pas maintenant", puis: ["Bon… Mais ce soir, hein ? Promis ?"] },
        ] },
      ], sinon: ["Chut… Approche-toi de la trouée. Doucement."] },
    ],
    fin: [
      "Maintenant, quelqu'un me croit.",
      "Tu vas le dire à l'Ancien ? … Non, ne lui dis pas. Je sais pas pourquoi. Il me fait peur.",
      { fondu: (S) => { S.heure("jour"); S.set("piaNuit", false); } },
      { n: "", t: "Tu raccompagnes Pia chez elle. Le jour se lève sur Bonrepos." },
    ],
  });
})();
