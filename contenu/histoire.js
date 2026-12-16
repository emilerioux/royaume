/* L'histoire : prologue, chapitres, événements scénarisés.
   Un événement se déclenche UNE fois quand :
     - le chevalier entre dans `zone` (en cases) sur la `carte` indiquée (si précisées), ET
     - la condition si(S) est vraie (si précisée).
   Puis il joue son `script`. */
(() => {
  const R = Royaume;

  R.chapitre({ n: 1, titre: "Chapitre 1", sous: "Bonrepos" });
  R.chapitre({ n: 2, titre: "Chapitre 2", sous: "La clairière de la pierre" });

  // ------------------------------------------------------------ prologue
  R.debut([
    { titre: "Prologue", sous: "La lettre du roi" },
    { n: "", t: "« Au chevalier porteur de cette lettre, »" },
    { n: "", t: "« Le village de Bonrepos a perdu son protecteur. Sire Aldric est parti dans la forêt il y a un an, et n'en est jamais revenu. »" },
    { n: "", t: "« L'Ancien du village nous a écrit. Il demande un chevalier jeune, vigoureux, sans attaches. »" },
    { n: "", t: "« Tu prendras la place d'Aldric. Que ta lame veille sur eux. »" },
    { fondu: () => {} },
    { n: "", t: "Trois jours de route plus tard, Bonrepos apparaît dans la brume du matin." },
    { n: "", t: "Des guirlandes fanées pendent encore entre les maisons, comme après une fête qui n'a jamais eu lieu." },
    { titre: "Chapitre 1", sous: "Bonrepos" },
    { faire: (S) => S.set("arrive") },
    { n: "", t: "L'Ancien t'attend près du puits, au cœur du village." },
  ]);

  // ------------------------------------------------------------ chapitre 1
  R.evenement({
    id: "piaEpie", carte: "village", zone: { x: 4, y: 12, w: 12, h: 4 },
    si: (S) => S.flag("arrive"),
    script: [
      { n: "", t: "Derrière les bottes de foin, à l'ouest, une petite fille t'observe." },
      { n: "", t: "Quand tu tournes la tête, elle se cache. Mal." },
    ],
  });

  R.evenement({
    id: "premiereForet", carte: "village", zone: { x: 1, y: 23, w: 24, h: 2 },
    script: [
      { n: "", t: "Sous les arbres, l'air devient frais. Ça sent la mousse… et quelque chose de plus âcre, comme du bois brûlé." },
    ],
  });

  R.evenement({
    id: "grotteBrute", carte: "grotte", zone: { x: 1, y: 1, w: 15, h: 10 },
    si: (S) => !S.flag("bruteVaincue"),
    script: [
      { n: "", t: "Au fond de la grotte, une masse énorme se retourne en grognant." },
      { n: "", t: "Sur ses épaules : une cape rouge en lambeaux, brodée d'un écusson de chevalier." },
    ],
  });

  // la lettre trouvée dans le coffre
  R.evenement({
    id: "lireLettre", si: (S) => S.a("lettre"),
    script: [
      { n: "Lettre", t: "« Maëlle, »" },
      { n: "Lettre", t: "« Si tu lis ceci, c'est que je ne suis pas revenu de la clairière. »" },
      { n: "Lettre", t: "« On m'a dit que l'épée de la pierre m'attendait. Qu'elle ferait de moi bien plus qu'un chevalier. »" },
      { n: "Lettre", t: "« Je ne t'en ai pas parlé. Tu m'aurais retenu, et tu aurais eu raison. »" },
      { n: "Lettre", t: "« Garde la bague. Je t'aime. — A. »" },
      { n: "", t: "Une lettre d'adieu, jamais envoyée. Maëlle devrait peut-être la lire… ou peut-être pas." },
    ],
  });

  // la nuit avec Pia
  R.evenement({
    id: "roncesApparition", carte: "village", zone: { x: 9, y: 17, w: 7, h: 4 },
    si: (S) => S.flag("piaNuit") && !S.flag("piaVu"),
    script: [
      { faire: (S) => S.set("roncesVisible") },
      { n: "", t: "Entre les troncs, au-delà de la trouée, une silhouette se dresse." },
      { attendre: 50 },
      { n: "Pia", t: "Tu le vois ? Dis-moi que tu le vois !" },
      { n: "", t: "Un chevalier fait de ronces et d'écorce. Deux braises à la place des yeux." },
      { n: "", t: "Il te regarde. Longtemps. Puis il lève lentement la main, vers toi." },
      { faire: (S) => { S.set("roncesVisible", false); S.effet("feuilles", 12, 24); } },
      { attendre: 30 },
      { n: "", t: "Une rafale de feuilles. Quand elle retombe, il n'y a plus personne." },
      { n: "Pia", t: "Je te l'avais dit… Je te l'avais dit !" },
      { faire: (S) => S.set("piaVu") },
    ],
  });

  // ================================================================== CHAPITRE 2
  const nar = (t) => ({ n: "", t });
  // cas([[condition, script], …], défaut) : la 1re condition vraie gagne (des `si` imbriqués)
  const cas = (liste, defaut) => liste.reduceRight((sinon, [si, alors]) => [{ si, alors, sinon }], defaut || []);
  R.scenes = R.scenes || {};

  // le chapitre 2 commence dès que le chapitre 1 est fini (aussi pour une vieille sauvegarde)
  R.evenement({
    id: "debutCh2", si: (S) => S.quete("amulette") === "done" && S.chapitre() < 2,
    script: [
      { faire: (S) => S.chapitre(2) },
      { titre: "Chapitre 2", sous: "La clairière de la pierre" },
      nar("Cette nuit-là, l'amulette ne refroidit pas."),
      nar("Elle bat contre ta poitrine, tiède, comme un second cœur."),
      nar("Au matin, elle semble tirer vers l'est. Vers le chantier de Gaspard."),
    ],
  });

  // ---------------------------------------------------------- le chêne mort (village, 23,34)
  R.evenement({
    id: "cheneAmulette", carte: "village", zone: { x: 22, y: 33, w: 1, h: 3 },   // la case juste devant le chêne
    si: (S) => S.quete("sentier") === "active",
    script: [
      nar("L'amulette brûle contre ta poitrine."),
      nar("Tu la sors : la pierre verte luit, et ses veines pointent toutes vers le chêne mort."),
      nar("Tu la poses contre l'écorce noire. Le bois craque… et se fendille, comme s'il respirait."),
      { faire: (S) => { S.effet("feuilles", 23, 34); S.secousse(3); S.set("chenePret"); } },
      { n: "Gaspard", t: "… T'as vu ça ? Quarante hivers que je tape dessus. Viens me voir, chevalier." },
    ],
  });
  R.scenes.chene = cas([
    [(S) => S.flag("sentierOuvert"), [nar("Le sentier des gardiens s'enfonce vers l'est, sous les arbres.")]],
    [(S) => S.flag("chenePret"), [nar("Le bois noir s'est fendillé là où l'amulette l'a touché. Gaspard saura quoi faire.")]],
  ], [
    nar("Un vieux chêne mort, couché en travers d'un sentier envahi."),
    nar("Son écorce est noire et dure comme de la pierre."),
  ]);

  // ---------------------------------------------------------- la clairière
  R.evenement({
    id: "clairiereEntree", carte: "clairiere", zone: { x: 1, y: 12, w: 6, h: 5 },
    script: [
      nar("Le sentier débouche sur une clairière ronde, parfaitement silencieuse."),
      nar("Pas un oiseau. Pas un chant. Même le vent semble retenir son souffle."),
      nar("Au centre, sur une pierre moussue, une épée est plantée jusqu'à la garde."),
      nar("L'amulette se met à battre plus vite."),
    ],
  });

  // la première fois qu'on touche l'épée : elle refuse, les ronces jaillissent, Croc-de-Ronce
  const premierContact = [
    nar("Tu poses la main sur la garde."),
    nar("Glacée. Puis brûlante. L'amulette s'embrase contre ta poitrine, d'un vert presque blanc."),
    nar("Tu tires. L'épée ne bouge pas d'un cheveu. Pire : tu la sens te repousser, comme une main sur ta poitrine."),
    { faire: (S) => { S.secousse(7); S.set("epeeTouchee"); } },
    nar("Sous tes pieds, la terre gronde. Des ronces noires jaillissent tout autour de la pierre."),
    nar("Dans le bois, quelque chose hurle."),
    { fondu: (S) => { S.set("pierreEveillee"); S.aller("clairiere", 13, 13); } },   // revenir sur la carte fait apparaître la bête
    nar("Une bête énorme sort d'entre les menhirs : un loup gris, la gueule pleine d'épines, des ronces enroulées dans le pelage."),
  ];

  // 🔀 CHOIX 2b : tirer l'épée une seconde fois, ou la lâcher
  const secondEssai = [
    nar("La pierre. L'épée. Les ronces se sont retirées, mais la terre autour reste noire."),
    nar("L'Ancien a dit : tire de toutes tes forces."),
    { q: "Que fais-tu ?", choix: [
      { t: "Tirer de toutes tes forces", puis: [
        nar("Tu empoignes la garde à deux mains et tu tires. Tes bras brûlent, ton dos craque."),
        { faire: (S) => S.secousse(9) },
        nar("L'épée glisse. D'un cheveu. Un seul."),
        nar("Sous la terre, quelque chose s'étire, longuement, comme un dormeur qui se retourne."),
        { n: "???", t: "…Bientôt." },
        nar("Une voix sans bouche. Les ronces jaillissent et te projettent en arrière !"),
        { fondu: (S) => { S.set("epeeTiree"); S.set("epeeDecidee"); S.aller("clairiere", 13, 14); } },
        nar("Trois loups sortent du bois, la gueule pleine d'épines."),
      ] },
      { t: "Lâcher la garde", puis: [
        nar("Tu poses la main sur la garde… et tu la lâches."),
        nar("L'amulette refroidit d'un coup, comme soulagée."),
        { n: "???", t: "Personne ne la retire. Jamais." },
        nar("Une voix très ancienne, venue de l'amulette peut-être. Une voix de vieil homme, rude et douce à la fois."),
        { faire: (S) => { S.set("epeeRefusee"); S.set("epeeDecidee"); S.xp(30); } },
      ] },
    ] },
  ];

  R.scenes.pierre = cas([
    [(S) => S.quete("pierre") === "active" && !S.flag("epeeTouchee"), premierContact],
    [(S) => S.flag("pierreEveillee") && !S.flag("crocVaincu"), [nar("Les ronces grouillent autour de la pierre. La bête d'abord !")]],
    [(S) => S.quete("secondEssai") === "active" && !S.flag("epeeDecidee"), secondEssai],
    // le pain des gardiens (secondaire)
    [(S) => S.quete("pain") === "active" && S.a("micheGardien"), [
      nar("Tu poses la miche aux noix de Maëlle sur la pierre, au pied de l'épée."),
      nar("C'est idiot, peut-être. Mais l'amulette tiédit doucement."),
      { faire: (S) => { S.retirer("micheGardien"); S.set("painPose"); } },
    ]],
    [(S) => S.quete("pain") === "done" && !S.flag("anneauTrouve"), [
      nar("La miche a disparu. Pas une miette."),
      nar("À sa place, posé bien droit sur la pierre : un petit anneau de jonc tressé."),
      { faire: (S) => { S.donner("anneauTresse"); S.set("anneauTrouve"); } },
    ]],
  ], [
    nar("L'épée est plantée jusqu'à la garde dans une pierre couverte de mousse."),
    ...cas([
      [(S) => S.flag("epeeTiree"), [nar("Elle dépasse d'un cheveu de plus qu'avant. Tu en es sûr.")]],
      [(S) => S.flag("epeeRefusee"), [nar("L'amulette reste fraîche, ici. Comme si elle te remerciait.")]],
    ]),
  ]);

  // Croc-de-Ronce vaincu : le Chevalier de Ronces apparaît sur la pierre, puis fuit au sud
  R.evenement({
    id: "roncesClairiere", carte: "clairiere", si: (S) => S.flag("crocVaincu"),
    script: [
      { attendre: 40 },
      { faire: (S) => S.set("roncesClairiere") },
      nar("Les ronces autour de la pierre se tordent… et se dressent."),
      nar("Sur la pierre, une silhouette : un chevalier fait de ronces et d'écorce. Deux braises à la place des yeux."),
      { si: (S) => S.flag("piaVu"), alors: [nar("Le chevalier de branches de Pia.")] },
      nar("Il ne te regarde pas. Il regarde l'amulette."),
      nar("Il tend la main vers elle, très lentement. Sa main tremble."),
      { n: "???", t: "Mae…" },
      nar("Une voix de bois qui craque. Puis il recule, comme brûlé."),
      { faire: (S) => { S.set("roncesClairiere", false); S.effet("feuilles", 13, 11); S.secousse(4); } },
      nar("Il bondit vers le sud. Les ronces s'ouvrent devant lui… et se referment derrière, sur la vieille route."),
      { faire: (S) => S.set("roncesFuite") },
    ],
  });

  // ---------------------------------------------------------- les ronces du sud (hache)
  R.scenes.ronces = cas([
    [(S) => S.flag("roncesCoupees"), [nar("Des tiges tranchées, noires, qui suintent une sève couleur d'ambre.")]],
    [(S) => S.aArme("hache"), [
      nar("Tu lèves la hache du grand-père de Gaspard. Tu frappes à la base, pas au milieu."),
      { faire: (S) => { S.secousse(5); S.effet("feuilles", 13, 23); } },
      nar("Le premier coup fait gémir les ronces. Au troisième, elles cèdent d'un bloc, en sifflant."),
      { faire: (S) => { if (S.quete("hache") === "active") S.terminer("hache"); S.set("roncesCoupees"); S.effet("feuilles", 11, 23); S.effet("feuilles", 15, 23); } },
      nar("La vieille route des Saules s'ouvre vers le sud. Il y flotte une odeur d'eau croupie."),
    ]],
    [(S) => S.flag("roncesFuite"), [
      nar("Un mur de ronces noires, épaisses comme des bras. Elles se sont refermées derrière le chevalier."),
      nar("Ton épée rebondit dessus. Il te faudrait quelque chose de plus lourd… une hache, peut-être."),
    ]],
  ], [nar("Des ronces noires bouchent la vieille route du sud. Ton épée n'y fait rien.")]);

  R.evenement({
    id: "finCh2", carte: "clairiere", zone: { x: 11, y: 25, w: 5, h: 5 },
    si: (S) => S.flag("roncesCoupees"),
    script: [
      nar("Au-delà des ronces, la forêt descend vers une brume basse et grise."),
      nar("Au loin, une lanterne verte vacille au ras de l'eau… puis s'éteint."),
      nar("Quelque part dans le marais, quelqu'un t'attend. Ou quelque chose."),
      { titre: "Fin du chapitre 2", sous: "La Racine s'étire. Le marais des Saules t'attend." },
      nar("Le chapitre 3 arrive bientôt. En attendant, Bonrepos et ses habitants ont encore besoin de toi…"),
    ],
  });

  // ================================================================== quêtes secondaires
  // ---------------------------------------------------------- Pia s'est perdue
  R.evenement({
    id: "piaTrouvee", carte: "village", zone: { x: 1, y: 36, w: 6, h: 4 },
    si: (S) => S.quete("piaPerdue") === "active",
    script: [
      { n: "Pia", t: "Chut ! Pas si fort !" },
      nar("Pia est accroupie entre les racines d'un vieux sapin, les genoux pleins de boue."),
      { n: "Pia", t: "Je cherchais le chevalier de branches. Je voulais lui dire que je suis pas méchante, moi." },
      { n: "Pia", t: "Et j'ai trouvé ça, près d'un trou plein de racines. Elles bougeaient, les racines. Je te jure." },
      { faire: (S) => S.donner("gantAldric") },
      nar("Un gant de fer, rouillé, gravé d'un « A »."),
      { n: "Pia", t: "Après, il y avait des loups. J'avais trop peur pour rentrer toute seule…" },
      { fondu: (S) => { S.set("piaRetrouvee"); S.aller("chaumiereA", 4, 4); } },
      nar("Tu ramènes Pia chez elle. Rosalie l'attend, blanche comme un linge."),
    ],
  });

  // ---------------------------------------------------------- la scierie hantée (panneau 20,40)
  const nuitScierie = [
    { fondu: (S) => { S.heure("nuit"); S.set("scierieNuit"); S.aller("village", 17, 40); } },   // revenir sur la carte fait venir la meute
    nar("La nuit tombe sur la scierie. Un hurlement. Puis un autre, plus près."),
    nar("Entre les troncs, des yeux s'allument. Beaucoup d'yeux."),
  ];
  R.scenes.scierie = cas([
    [(S) => S.quete("scierie") === "active" && S.flag("scierieNuit"), [nar("Ils sont là. Tiens bon !")]],
    [(S) => S.quete("scierie") === "active", [
      nar("« Scierie de Bonrepos ». Dessous, gravé au couteau : « Fermée la nuit. »"),
      { q: "Attendre la nuit devant la scierie ?", choix: [
        { t: "Attendre la nuit", puis: nuitScierie },
        { t: "Pas maintenant", puis: [nar("Mieux vaut revenir prêt : Gaspard a dit que c'était pas des slimes.")] },
      ] },
    ]],
  ], [nar("« Scierie de Bonrepos ». Dessous, gravé au couteau : « Fermée la nuit. »")]);
})();
