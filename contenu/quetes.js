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
   offre / encours / fin / apres : scripts (voir CONTENU.md)
   refus  : ce que dit le PNJ si on répond « Plus tard » (défaut : « Pas de souci… »)
   rappel : ce qu'il dit quand il repropose une quête remise à plus tard (défaut : « Alors ? Tu t'en charges ? »)
   surAccepte(S) / surFin(S) : action quand on accepte / quand elle se termine
   Quête lancée par l'histoire (pas offerte par un PNJ) : dispo: () => false, puis S.commencer(id).
   Sans donneur ni rendre, elle se termine toute seule dès que l'objectif est atteint.
   Secondaires : disponibles n'importe quand (pas liées à un chapitre) ; la difficulté est
   annoncée en tête du résumé : ★ facile, ★★ moyenne, ★★★ difficile. */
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
      // le chapitre 2 commence quand on accepte « Le sentier des gardiens » (Gaspard), à son rythme
    ],
  });

  // ================================================== CHAPITRE 1 — secondaires
  R.quete({
    id: "caisse", nom: "La caisse d'Odon", type: "secondaire", chapitre: 1,
    resume: "★ Facile — Odon a perdu une caisse de marchandises dans la forêt, à l'ouest, après la rivière.",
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
    resume: "★ Facile — Pia jure avoir vu un chevalier fait de branches à la lisière, la nuit. Personne ne la croit.",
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

  // ================================================== CHAPITRE 2 — principales
  const nar = (t) => ({ n: "", t });

  R.quete({
    id: "sentier", nom: "Le sentier des gardiens", type: "principale", chapitre: 2,
    resume: "L'amulette tire vers l'est. Derrière le chantier de Gaspard, un vieux chêne mort barre l'ancien sentier des gardiens.",
    donneur: "gaspard", dispo: (S) => S.quete("amulette") === "done",
    objectif: { drapeau: "chenePret" },
    suivi: "Suivre l'amulette jusqu'au chêne mort (à l'est du chantier)",
    recompense: { xp: 40 },
    offre: [
      "Tu l'as senti, toi aussi ? L'amulette. Elle chauffe.",
      "Cette nuit, j'ai pas dormi. Je pensais à mon grand-père.",
      "Il parlait d'un « sentier des gardiens », derrière mon chantier, à l'est.",
      "Un vieux chêne mort est tombé en travers, l'hiver où Aldric a disparu. Je l'aurais débité depuis longtemps…",
      "…mais ma hache rebondit dessus. Comme sur de la pierre.",
      "Va voir avec ta breloque. Mon grand-père disait qu'elle « reconnaît » les gardiens.",
    ],
    refus: ["Comme tu veux. Le chêne bougera pas d'ici, lui."],
    rappel: ["Toujours d'accord pour le chêne mort ? L'amulette chauffe encore, je parie."],
    // le chapitre 2 commence quand on accepte (jamais tout seul)
    surAccepte: (S) => {
      if (S.chapitre() >= 2) return;
      S.chapitre(2);
      S.jouer([
        { titre: "Chapitre 2", sous: "La clairière de la pierre" },
        nar("L'amulette bat contre ta poitrine, tiède, comme un second cœur."),
        nar("Elle tire vers l'est. Vers le vieux chêne mort, derrière les bûches de Gaspard."),
      ]);
    },
    encours: ["Le chêne mort, juste là, à l'est. Approche-toi avec l'amulette."],
    fin: [
      "Bouge pas.",
      nar("Gaspard crache dans ses mains et lève sa hache."),
      { faire: (S) => S.secousse(4) },
      nar("Un coup. Le bois noir gémit."),
      { faire: (S) => S.secousse(5) },
      nar("Deux coups. L'écorce se fend de haut en bas."),
      { faire: (S) => { S.secousse(8); S.effet("feuilles", 23, 34); S.set("sentierOuvert"); } },
      nar("Trois. Le vieux chêne s'effondre dans un nuage d'écorce."),
      "Trois coups. Pas un de plus. Quarante hivers que je tape dessus… et il fallait juste ta breloque.",
      "Le sentier des gardiens. Mon grand-père le prenait chaque matin, avant le soleil.",
      "Va. Moi, je reste ici. … Je reste ici, je te dis.",
    ],
    surFin: (S) => S.commencer("pierre"),
  });

  R.quete({
    id: "pierre", nom: "L'épée dans la pierre", type: "principale", chapitre: 2,
    resume: "Au bout du sentier des gardiens, une clairière silencieuse. Au centre, l'épée plantée dans la pierre.",
    dispo: () => false,                       // lancée à la fin du « sentier des gardiens »
    objectif: { drapeau: "roncesFuite" },
    suivi: "Toucher l'épée dans la pierre (clairière, par le sentier à l'est)",
    recompense: { or: 25, xp: 80 },
    surFin: (S) => S.commencer("rapport"),
  });

  R.quete({
    id: "rapport", nom: "Ce que l'Ancien veut savoir", type: "principale", chapitre: 2,
    resume: "L'Ancien attend ton retour de la clairière. Il a beaucoup de questions.",
    donneur: "ancien", dispo: () => false,
    objectif: { parler: "ancien" },
    suivi: "Raconter à l'Ancien ce qui s'est passé (village)",
    recompense: { xp: 30 },
    fin: [
      nar("L'Ancien t'attend, appuyé sur son bâton. Ses yeux ne quittent pas l'amulette."),
      "Tu reviens de la clairière. Je le vois à tes bottes : cette boue noire ne se trouve que là-bas.",
      "Raconte-moi. Qu'as-tu vu, près de la pierre ?",
      // 🔀 CHOIX 2a : dire ou taire
      { q: "Que dire à l'Ancien ?", choix: [
        { t: "Parler du chevalier de ronces", puis: [
          nar("Tu lui racontes tout : la bête, les ronces, le chevalier qui regardait l'amulette."),
          "Un chevalier… de ronces.",
          nar("Pendant un instant, il sourit. Un vrai sourire, large, presque jeune."),
          "Il tient encore debout, alors. Têtu jusqu'au bout.",
          "… Je veux dire : quelle horreur. Pauvre créature. Ne t'en approche pas.",
          { faire: (S) => S.set("ancienSait") },
        ] },
        { t: "Dire que tu n'as vu qu'un loup", puis: [
          nar("Tu parles du loup. Seulement du loup."),
          "Un loup. Seulement un loup.",
          nar("Il fixe l'amulette sans rien dire. Longtemps. Trop longtemps."),
          "Dommage. … Tant mieux, je veux dire. Tant mieux.",
          { faire: (S) => S.set("ancienIgnore") },
        ] },
      ] },
      "Et l'épée ? Tu as essayé, n'est-ce pas ? Elle t'a… goûté.",
      "Tu es plus fort aujourd'hui qu'hier. Retourne la voir. Et tire, cette fois. De toutes tes forces.",
    ],
    surFin: (S) => S.commencer("secondEssai"),
  });

  R.quete({
    id: "secondEssai", nom: "Le second essai", type: "principale", chapitre: 2,
    resume: "L'Ancien veut que tu retournes tirer l'épée « de toutes tes forces ».",
    donneur: "ancien", dispo: () => false,
    objectif: { drapeau: "epeeDecidee" },
    suivi: "Retourner à l'épée dans la pierre (clairière)",
    recompense: { or: 20, xp: 40 },
    encours: ["La pierre t'attend, chevalier. N'aie pas peur d'elle."],
    fin: [
      { si: (S) => S.flag("epeeTiree"), alors: [
        "Elle a bougé ? … Elle a bougé !",
        nar("Ses mains tremblent sur le bâton."),
        "Pour toi. Pour toi seul. Tu comprends ce que ça veut dire, chevalier ?",
        "Bientôt. Bientôt, tu la tireras pour de bon.",
      ], sinon: [
        "Tu as lâché la garde.",
        nar("Quelque chose passe sur son visage, très vite. De la colère ?"),
        "Tu as eu peur. Ce n'est rien. La peur passe, chevalier.",
        "Elle passe toujours.",
      ] },
      "Tiens. Pour ta peine. Et va voir Gaspard : il te cherchait.",
    ],
  });

  R.quete({
    id: "hache", nom: "La hache du grand-père", type: "principale", chapitre: 2,
    resume: "Les ronces derrière lesquelles le chevalier a fui bouchent la vieille route des Saules, au sud de la clairière.",
    donneur: "gaspard", dispo: (S) => S.quete("secondEssai") === "done",
    objectif: { drapeau: "roncesCoupees" },
    suivi: "Trancher les ronces au sud de la clairière (face à elles, bouton d'action)",
    recompense: { xp: 60 },
    offre: [
      { si: (S) => S.flag("epeeTiree"), alors: [
        "T'as tiré dessus. Encore. T'es fou ?",
        "Mon grand-père le répétait : personne ne la retire. Jamais.",
      ], sinon: [
        "T'as lâché la garde. Bien.",
        "T'as plus de jugeote qu'Aldric. Lui, il aurait tiré jusqu'à s'en arracher les bras.",
      ] },
      "Les ronces qui se sont refermées derrière ton chevalier… elles bouchent la vieille route des Saules, au sud.",
      "Une épée, ça glisse dessus. Prends ça.",
      nar("Il te tend sa hache. Le manche est lisse, usé par des mains plus vieilles que les siennes."),
      "La hache de mon grand-père. Elle a coupé des ronces bien pires que celles-là.",
      "Prends-en soin. Et frappe à la base, pas au milieu.",
    ],
    surAccepte: (S) => S.arme("hache"),
    encours: ["Les ronces, au sud de la clairière. Frappe à la base, pas au milieu."],
    fin: ["Alors, ces ronces ?", "Bien. Garde la hache. T'en auras plus besoin que moi."],
  });

  // ================================================== secondaires (disponibles n'importe quand)
  R.quete({
    id: "cartes", nom: "Les cartes de l'Ancien", type: "secondaire", chapitre: 2,
    resume: "★ Facile — L'Ancien achète à Odon des cartes de la forêt. « Beaucoup de cartes. » Lui porter la dernière.",
    donneur: "odon", rendre: "ancien", dispo: arrive,
    objectif: { livrer: "carteForet", a: "ancien" },
    suivi: "Porter la carte d'Odon à l'Ancien",
    donneObjet: "carteForet",
    recompense: { or: 15, xp: 25 },
    offre: [
      "Tiens, chevalier, tu me rendrais un service ?",
      "L'Ancien m'a encore commandé une carte de la forêt. La cinquième ce mois-ci.",
      "Je pose pas de questions, moi. Il paie, je dessine.",
      "Porte-la-lui. Et si jamais tu y jettes un œil… je t'ai rien dit.",
    ],
    encours: ["Ma carte est arrivée chez l'Ancien ? Il paie bien, mais il aime pas attendre."],
    fin: [
      nar("Avant de la lui tendre, tu pourrais dérouler la carte…"),
      { q: "Regarder la carte ?", choix: [
        { t: "Dérouler la carte", puis: [
          nar("Toute la forêt est là, dessinée avec soin."),
          nar("À l'est, une clairière est entourée d'encre rouge. Tant de fois que le papier en est troué."),
          nar("Dans la marge, d'une écriture fine : « Le nouveau. Jeune. Vigoureux. Sans attaches. »"),
          nar("Les mots de la lettre au roi."),
          { faire: (S) => S.set("carteLue") },
        ] },
        { t: "La donner sans regarder", puis: [] },
      ] },
      "Ah, la carte d'Odon. Merci, chevalier.",
      { si: (S) => S.flag("carteLue"), alors: [
        nar("Il remarque le ruban défait."),
        "Tu l'as ouverte. … Ce n'est rien.",
        "Un vieil homme aime savoir où marchent ses chevaliers.",
      ], sinon: ["Tu es discret. J'aime ça."] },
      "Tiens, pour la course.",
    ],
  });

  R.quete({
    id: "pain", nom: "Le pain des gardiens", type: "secondaire", chapitre: 2,
    resume: "★ Facile — Maëlle voudrait qu'on pose une miche aux noix sur la pierre de la clairière. « Pour lui. »",
    donneur: "maelle", dispo: (S) => S.flag("sentierOuvert"),
    objectif: { drapeau: "painPose" },
    suivi: "Poser la miche sur la pierre (clairière)",
    donneObjet: "micheGardien",
    recompense: { xp: 30 },
    offre: [
      "Gaspard m'a raconté… pour le sentier. Et pour la clairière.",
      "C'est là qu'Aldric allait, n'est-ce pas ? À la fin.",
      nar("Elle emballe une miche aux noix encore tiède dans un linge."),
      "Tu la poserais sur la pierre ? Pour lui. C'est bête, je sais.",
      "S'il a faim, là où il est… il saura que je l'attends encore.",
    ],
    encours: ["La miche, sur la pierre. Merci de ne pas te moquer."],
    fin: [
      "Tu l'as posée ?",
      nar("Tu hoches la tête."),
      "Merci.",
      nar("Elle sourit, les yeux brillants."),
      "À partir d'aujourd'hui, tu manges ici quand tu veux. Un chevalier le ventre vide, ça ne protège personne.",
    ],
  });

  R.quete({
    id: "piaPerdue", nom: "Pia s'est perdue", type: "secondaire", chapitre: 2,
    resume: "★★ Moyenne — Pia est partie « chercher le chevalier de branches » de l'autre côté de la rivière. Il y a des loups.",
    donneur: "rosalie", dispo: arrive,
    objectif: { drapeau: "piaRetrouvee" },
    suivi: "Retrouver Pia (forêt, à l'ouest, après la rivière)",
    recompense: { or: 20, xp: 50, coeur: 1 },
    offre: [
      "Chevalier ! Pia a disparu !",
      "Elle est partie ce matin « chercher le chevalier de branches ». Elle me l'a dit, et moi je n'ai pas écouté.",
      "Les bûcherons l'ont vue traverser la rivière, à l'ouest. Il y a des loups, là-bas !",
      "Ramène-la-moi. Je t'en supplie.",
    ],
    encours: ["À l'ouest de la forêt, de l'autre côté de la rivière… Vite !"],
    fin: [
      "Pia ! Ma puce… Ne me refais jamais ça !",
      nar("Rosalie serre Pia si fort qu'elle couine."),
      "Merci, chevalier. Prends ceci : le cœur de chêne de mon mari. Il disait que ça porte chance.",
      "À lui, ça n'en a pas porté. Mais à toi, peut-être.",
    ],
  });

  R.quete({
    id: "scierie", nom: "La scierie hantée", type: "secondaire", chapitre: 2,
    resume: "★★★ Difficile — La nuit, quelque chose hurle et gratte à la vieille scierie de Gaspard, au sud-est de la forêt.",
    donneur: "gaspard", dispo: arrive,
    objectif: { tuer: "grandGris", n: 1 },
    suivi: "Attendre la nuit devant la scierie (sud-est) et vaincre la meute",
    recompense: { or: 60, xp: 120, competence: "cri" },
    offre: [
      "Tu cherches de l'ouvrage ? J'en ai. Du sale.",
      "Ma vieille scierie, au sud-est. Plus personne n'y met les pieds, à cause des bruits la nuit. Ça hurle. Ça gratte.",
      "Mes gars disent qu'elle est hantée. Moi, je dis que c'est des loups. Des gros.",
      "Va voir là-bas, la nuit. Mais prépare-toi : c'est pas des slimes.",
    ],
    encours: ["La scierie, au sud-est. C'est la nuit qu'ils viennent : attends-la devant la porte, près du panneau."],
    fin: [
      "Grand-Gris ? T'as eu Grand-Gris ?!",
      nar("Tu lui racontes la meute. Et les épines noires plantées dans leurs pattes."),
      "Des épines. Plantées dans la chair, comme des clous…",
      "C'est pas des loups normaux. C'est la forêt qui les rend fous.",
      "Mon grand-père avait un cri pour les loups. Un cri de gardien. Écoute bien, je le ferai qu'une fois.",
      { fondu: (S) => { S.heure("jour"); S.set("scierieNuit", false); } },
      nar("Le jour se lève sur la forêt. Plus rien ne hurle."),
    ],
  });
})();
