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
})();
