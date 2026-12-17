# La Quête du Chevalier — Scénario (v3)

> Document de travail : on l'écrit ensemble, puis je code chapitre par chapitre.
> Les points marqués **❓** sont encore à décider.
>
> **Décisions d'Emile (2026-12-15) :** histoire « L'épée dans la pierre » · héros muet et sans
> nom · Aldric = **fiancé** de Maëlle · l'Ancien = **vrai méchant caché** · jeu **long**, plein
> de péripéties avec les PNJ · le chevalier **monte de niveau** et change d'**armes** · graphismes
> **les plus détaillés possible** · on commence par le prologue + chapitre 1 · on doit pouvoir
> **ajouter facilement** des quêtes secondaires, des boss, des compétences, etc. (→ `CONTENU.md`).
>
> **Décisions d'Emile (2026-12-16), chapitre 2 :** c'est **l'amulette qui guide** vers la clairière
> (Gaspard ouvre le passage) · à la pierre : **un combat, puis le Chevalier de Ronces fuit** ·
> **deux choix** (dire ou taire à l'Ancien ce qu'on a vu ; tirer l'épée une 2ᵉ fois ou la lâcher) ·
> les **quêtes secondaires sont disponibles n'importe quand** (pas liées à un chapitre), avec des
> **difficultés et des récompenses variées** (★ à ★★★ dans le journal).
>
> **Décisions d'Emile (2026-12-16), rythme :** l'histoire se suit **à son rythme**, jamais forcée.
> Un bouton **📜 Quêtes** en haut ouvre une page à part (Histoire / Secondaires, à qui parler, où
> aller) ; on **choisit la quête suivie** (affichée en haut de l'écran) ; un PNJ propose une quête
> avec **« Accepter » / « Plus tard »** (refusée = reste dans « À prendre ») ; les scènes d'histoire
> ne se lancent plus toutes seules (ex. le chapitre 2 attend qu'on aille voir Gaspard). À coder
> **après** le travail en cours sur les niveaux et talents (moteur + écran).

## Où on en est

| | État |
|---|---|
| Prologue + chapitre 1 (Bonrepos) | ✅ jouable : 3 quêtes principales, 2 secondaires (Odon, Pia), choix 1 (la lettre), fin de chapitre |
| Niveaux, XP, force, compétences | ✅ (Tourbillon par Gaspard, Ruée / Second souffle / Cri au choix en montant de niveau) |
| Armes | ✅ épée de bois, épée de fer (+ affûtage) ; hache, lance, marteau déjà codées pour la suite |
| Boss à phases | ✅ la Brute (charge quand elle passe sous 50 %) |
| Jour / nuit | ✅ la nuit avec Pia, lanternes et fenêtres qui éclairent |
| Chapitre 2 (la clairière) | ✅ jouable : 5 quêtes principales, choix 2a (dire/taire) et 2b (tirer/lâcher), mini-boss Croc-de-Ronce, fin de chapitre |
| Quêtes secondaires « n'importe quand » | ✅ 4 nouvelles : cartes de l'Ancien ★, pain des gardiens ★, Pia perdue ★★, scierie hantée ★★★ |
| Chapitres 3 à 6 | à écrire et à coder |

## Le pitch

Tu arrives à Bonrepos avec une lettre du roi : tu remplaces **Sire Aldric**, le chevalier du
village, disparu il y a un an, juste avant ses noces avec Maëlle, la boulangère. Personne ne veut
en parler.

Au cœur de la forêt se dresse une **épée plantée dans une pierre**. La légende dit que celui qui
la retire devient roi. La vérité : l'épée est un **verrou**. Sous la forêt dort **la Racine**,
une chose ancienne, et c'est son sommeil qui fait la paix du village. *Bon repos*, littéralement.

**L'Ancien** sert la Racine depuis quarante hivers. Elle lui donne une longue vie ; en échange,
il lui cherche un corps. Il a convaincu Aldric que l'épée faisait des rois. Aldric a tiré, la
Racine l'a pris : il est devenu le **Chevalier de Ronces**. Mais le corps d'Aldric résiste encore.
L'Ancien a donc besoin d'un nouveau chevalier… et c'est lui qui a écrit au roi pour en demander
un. **Toi.**

Le héros est **muet et sans nom** (style Zelda) : ce sont les PNJ qui racontent l'histoire, et le
joueur ne « parle » qu'à travers ses **choix**.

## Les personnages

| Qui | Rôle | Ce qu'il cache |
|---|---|---|
| **L'Ancien** (Bertin) | Bienveillant, te guide, te donne les quêtes | Il sert la Racine. Chaque quête qu'il te donne te rapproche de la pierre. Il te prépare pour qu'elle te prenne. |
| **Maëlle**, la boulangère | Chaleureuse, nourrit tout le monde | Fiancée d'Aldric. Elle porte encore la bague et cuit son pain préféré tous les matins « au cas où ». |
| **Gaspard**, le bûcheron | Bourru, travaille dans la forêt | Son grand-père était le dernier **gardien de la pierre**. L'amulette est le sceau des gardiens. Il se méfie de l'Ancien sans savoir pourquoi. |
| **Odon**, le marchand | Vend potions et armes, adore les ragots | Il a racheté les affaires d'Aldric après sa disparition (bouclier, une page du journal). Un peu escroc, pas méchant. |
| **Pia** (enfant) | Te suit en cachette partout | Elle a vu « un chevalier fait de branches » à la lisière. Personne ne la croit. Elle devient ton alliée. |
| **Ysolde**, ermite du marais | Vieille femme, parle en énigmes | Ancienne gardienne avec le grand-père de Gaspard. Elle sait ce qu'est la Racine et qui la sert. |
| **Brune**, forgeronne des ruines | Nouvelle, chapitre 4 | Ancienne écuyère d'Aldric. Elle forge tes meilleures armes. |
| **Le Chevalier de Ronces** | Boss du chapitre 5 | Aldric, qui se bat encore de l'intérieur. |
| **La Racine** | Boss final | Fusionnée avec l'Ancien au dernier chapitre. |

## Progression du chevalier

### Niveaux
- Chaque ennemi et chaque quête donne de l'**expérience (XP)**.
- À chaque niveau : soin complet, puis **tu choisis** : +1 cœur, +1 force, ou une nouvelle compétence.
- Niveau max visé : 20 (environ 2–3 niveaux par chapitre, plus avec les quêtes secondaires).

### Compétences (bouton ✦, une active à la fois, on change dans le journal)
| Compétence | Comment l'avoir | Effet |
|---|---|---|
| 🌀 Tourbillon | Gaspard, fin du ch. 1 | Frappe tout autour de toi |
| 💨 Ruée | Niveau 3+ | Charge éclair, intouchable |
| 💚 Second souffle | Niveau 4+ | +1 cœur (longue recharge) |
| 📯 Cri du gardien | Niveau 5+ | Fige les ennemis proches |
| *à imaginer* | chapitres 2–6 | ex. parade, flèche enflammée (arc), onde de choc (marteau) |

### Armes (chacune change la façon de jouer **et** ouvre des chemins)
| Arme | Où | Style | Ouvre |
|---|---|---|---|
| Épée de bois | Départ | Rapide, faible | — |
| Épée de fer | Odon, ch. 1 | Équilibrée | — |
| Hache de Gaspard | Ch. 2 | Lente, forte | Coupe les **ronces** et les arbres morts |
| Arc d'Ysolde | Ch. 3 | Distance | Active les **interrupteurs** lointains, abat les feux follets |
| Lance du fort | Ch. 4 | Longue portée, estoc | Repousse les gros ennemis, pont-levis |
| Marteau de Brune | Ch. 4 | Très lent, très fort | Casse les **rochers** et les murs fissurés |
| Lame d'Aldric | Ch. 5 | La meilleure | Seule arme qui blesse la Racine |

Chaque arme a **3 niveaux d'amélioration** chez Odon puis chez Brune (matériaux trouvés + or).

### Armures et objets
- 3 armures (cuir → mailles → plates de gardien), visibles sur le chevalier.
- Objets : potions, torche (brûle les ronces, éclaire les zones sombres), bombe (**❓**),
  quartiers de cœur cachés dans le monde.

## Structure (6 chapitres + quêtes secondaires)

### Prologue : l'arrivée
- Écran noir, quelques lignes : la lettre du roi, la route, Bonrepos dans la brume.
- L'Ancien t'accueille devant le puits, chaleureux. Il esquive les questions sur Aldric.
- Pia te regarde depuis derrière une clôture, puis s'enfuit.

### Chapitre 1 : Bonrepos (les 3 quêtes actuelles, reliées)
1. **Le potager assiégé** (Ancien) : 5 slimes. Gaspard fait remarquer qu'il n'y en avait presque
   pas « avant ». *Avant quoi ?*
2. **La miche du bûcheron** (Maëlle) : la miche est celle qu'elle faisait pour Aldric. Gaspard
   parle de l'épée dans la pierre.
3. **L'amulette du bosquet** (Gaspard) : la brute de la grotte porte la **cape d'Aldric**. Dans
   le coffre : l'amulette et une **lettre d'Aldric à Maëlle**, jamais envoyée.
   - 🔀 **Choix 1 :** donner la lettre à Maëlle, ou la garder.
- Secondaires : **Pia et le chevalier de branches** (la suivre la nuit jusqu'à la lisière),
  **Les dettes d'Odon** (récupérer une marchandise volée).

### Chapitre 2 : La clairière de la pierre
Après le chapitre 1, Gaspard propose **Le sentier des gardiens** ; le chapitre s'ouvre quand on
l'accepte (carton « Chapitre 2 »), quand le joueur le veut : l'amulette ne refroidit pas, elle bat
comme un second cœur et tire vers l'est.

1. **Le sentier des gardiens** (Gaspard). « Elle chauffe, hein ? » Derrière son chantier, à l'est,
   un **vieux chêne mort** barre l'ancien sentier des gardiens. Il est tombé l'hiver où Aldric a
   disparu, et la hache de Gaspard rebondit dessus « comme sur de la pierre » (rappel du ch. 1).
   Quand tu t'en approches, l'amulette brûle : posée contre l'écorce, elle fait **fendiller le bois
   noir**. Gaspard l'abat en trois coups. Le sentier s'ouvre vers la clairière.
2. **L'épée dans la pierre** (nouvelle zone : la **clairière de la pierre**). Une clairière ronde,
   silencieuse, *pas un oiseau*, un cercle de menhirs et, au centre, l'épée plantée jusqu'à la garde.
   Tu poses la main : glacée, puis brûlante. L'épée **te repousse**. La terre gronde, les ronces
   jaillissent, et **Croc-de-Ronce** sort du bois (mini-boss : un grand loup pris dans les ronces,
   il charge sous 50 %). À sa mort, le **Chevalier de Ronces** se dresse sur la pierre. Il ne
   regarde pas toi : il regarde **l'amulette**. Une voix de bois qui craque : « Mae… ». Il fuit vers
   le sud, et les ronces se referment derrière lui sur la vieille route des Saules.
3. **Ce que l'Ancien veut savoir** (l'Ancien). Il sait d'où tu viens avant que tu parles (« cette
   boue noire ne se trouve que là-bas »).
   - 🔀 **Choix 2a :** lui parler du Chevalier de Ronces, ou dire que tu n'as vu qu'un loup.
     - *Dire* → il se trahit (« Il tient encore debout, alors… ») puis se reprend. Drapeau `ancienSait`.
     - *Taire* → « Un loup. Seulement un loup. » Il fixe ton amulette tout du long. Drapeau `ancienIgnore`.
     - Au ch. 6, s'il sait, il s'attend à toi ; sinon il est pris de court.
   - Dans les deux cas, il te pousse à **retourner tirer l'épée** « maintenant que tu es plus fort ».
4. **Le second essai** (l'Ancien). Retour à la pierre.
   - 🔀 **Choix 2b :** tirer de toutes tes forces, ou lâcher la garde.
     - *Tirer* → l'épée glisse **d'un cheveu** ; sous la terre, quelque chose s'étire ; une voix sans
       bouche : « …Bientôt. » Les ronces te repoussent et lâchent **trois loups des ronces**.
       L'Ancien est ravi (« Elle a bougé pour toi. Pour toi seul. »). Drapeau `epeeTiree`.
     - *Lâcher* → l'amulette refroidit, comme soulagée ; une voix très ancienne, celle du grand-père
       de Gaspard : « Personne ne la retire. Jamais. » L'Ancien : « La peur passe, chevalier. Elle
       passe toujours. » Drapeau `epeeRefusee`.
5. **La hache du grand-père** (Gaspard). Il réagit à ton choix (« T'es fou ? » / « T'as plus de
   jugeote qu'Aldric »), puis te confie la **hache** de son grand-père : elle seule tranche les ronces
   qui bouchent la route du sud. Tu les coupes (face aux ronces, bouton d'action), tu avances :
   au loin, une lanterne verte vacille dans la brume du marais. **Fin du chapitre 2.**

Dans tout le chapitre, les PNJ ont de nouvelles répliques (Firmin trouve des ronces dans ses choux,
Pia veut savoir si « il » était là, Odon n'en revient pas que Gaspard t'ait prêté *sa* hache…).

### Chapitre 3 : Le marais des Saules
- Brume basse, crapauds, feux follets, passerelles qui s'effondrent.
- **Ysolde** : la Racine, les gardiens. Elle te donne son **arc**.
- Elle a des soupçons sur l'Ancien mais refuse d'accuser sans preuve.
- **Mini-boss :** la Mère des crapauds.
- Secondaire : **Le remède d'Ysolde** (herbes rares dans tout le marais).

### Chapitre 4 : Les ruines du vieux fort
- L'ancien poste d'Aldric. **Brune**, son écuyère, s'y cache depuis un an.
- On retrouve les **pages du journal d'Aldric** (une ici, une dans le marais, une chez Odon).
  Le journal raconte comment l'Ancien l'a manipulé.
- **Lance** et **marteau** de Brune. Forge disponible.
- **Mini-boss :** le Capitaine des goules du fort.
- 🔀 **Choix 2 :** montrer le journal au village, ou garder le secret pour piéger l'Ancien.

### Chapitre 5 : Sous les racines
- Donjon sous la pierre : couloirs de racines, salles fermées, puzzles qui utilisent toutes les
  armes (couper, tirer, casser, brûler).
- **Boss : le Chevalier de Ronces**, en 3 phases :
  1. Duel à l'épée (il imite tes attaques).
  2. Il s'enracine au centre : couper les racines qui le nourrissent.
  3. À genoux, il redevient un peu Aldric : un dernier assaut désespéré.
- 🔀 **Choix 3 :** l'épargner ou l'achever. Épargné, il te donne sa lame et redevient lui-même,
  affaibli.

### Chapitre 6 : La Racine
- L'Ancien se révèle. Selon le choix 2, le village est prêt (il t'aide) ou pris par surprise.
- **Combat contre l'Ancien**, puis il se fond dans la Racine : **boss final** sur deux phases,
  dans une caverne immense éclairée par l'épée.
- Si Aldric a été épargné, il se bat à tes côtés.
- 🔀 **Choix 4 (le dernier) :** renfoncer l'épée (la Racine se rendort), ou la retirer.

### Épilogue
L'épilogue est construit morceau par morceau à partir des choix (sort d'Aldric, de Maëlle, du
village, de l'épée). **❓** On confirme cette idée, ou 3 fins nettes ?

## Quêtes secondaires (disponibles n'importe quand)

Règle d'Emile : une quête secondaire n'est **pas liée à un chapitre**. Elle s'ouvre dès que c'est
logique (souvent dès l'arrivée) et reste disponible ensuite. La **difficulté** et la **récompense**
varient ; le journal affiche ★ (facile), ★★ (moyenne), ★★★ (difficile).

| Quête | Qui | Dès | Difficulté | Récompense |
|---|---|---|---|---|
| La caisse d'Odon | Odon | l'arrivée | ★ | 25 or, 30 XP, épée de fer à moitié prix |
| Le chevalier de branches | Pia | l'arrivée | ★ | 10 or, 40 XP |
| **Les cartes de l'Ancien** | Odon → l'Ancien | l'arrivée | ★ | 15 or, 25 XP + un indice |
| **Le pain des gardiens** | Maëlle | le sentier ouvert (ch. 2) | ★ | 30 XP + **Maëlle te soigne gratuitement** |
| **Pia s'est perdue** | Rosalie | l'arrivée | ★★ | 20 or, 50 XP, **+1 cœur**, le gant d'Aldric |
| **La scierie hantée** | Gaspard | l'arrivée | ★★★ | 60 or, 120 XP, **Cri du gardien** |

- **Les cartes de l'Ancien** : Odon te demande de livrer une carte de la forêt à l'Ancien (il lui en
  achète « beaucoup »). 🔀 Tu peux la dérouler avant de la donner : la clairière est entourée de
  rouge jusqu'à trouer le papier, et dans la marge : « Le nouveau. Jeune. Vigoureux. Sans attaches. »,
  les mots de la lettre au roi. Si tu l'as ouverte, l'Ancien le devine. Drapeau `carteLue`.
- **Le pain des gardiens** : Maëlle veut poser une miche aux noix sur la pierre, « pour lui ». Tu la
  poses. Plus tard, la miche a disparu ; à sa place, un **anneau de jonc tressé**. Maëlle le reconnaît :
  Aldric en tressait quand ils étaient enfants. Ensuite, elle te nourrit (soin complet) à chaque visite.
- **Pia s'est perdue** : partie « chercher le chevalier de branches » dans la forêt, à l'ouest,
  au-delà de la rivière, avec des loups autour. Elle a trouvé un **gant de fer gravé d'un A** près d'un
  trou plein de racines « qui bougeaient ». Rosalie te donne le cœur de chêne de son mari (+1 cœur).
  Le gant servira plus tard (Brune le reconnaîtra au ch. 4).
- **La scierie hantée** : la vieille scierie de Gaspard, au sud-est de la forêt. La nuit, « ça hurle,
  ça gratte ». Tu y attends la nuit (panneau devant la porte) : une meute de quatre loups et leur chef,
  **Grand-Gris** (boss, charge). Sur leurs pattes : des **épines plantées dans la chair**. La Racine
  s'étend. Gaspard t'apprend le **Cri du gardien**, celui que son grand-père poussait contre les loups.

## À dessiner (pour la session graphique)
Le chapitre 2 marche avec les dessins actuels, mais certaines choses n'ont pas encore de dessin propre :
- **L'épée dans la pierre** : pour l'instant un rocher (`r`) au centre de la clairière.
- **Les ronces** qui bouchent la route du sud et le **chêne mort** du sentier : des arbres (`T`).
  La tuile `R` est déjà solide et réservée dans le moteur ; quand elle sera dessinée, il suffit de
  changer `RONCE = "T"` en `"R"` dans `contenu/cartes.js`.
- **Croc-de-Ronce**, **Grand-Gris** et les **loups des ronces** utilisent le dessin du loup
  (un loup plus gros / couvert de ronces serait mieux).
- **La couper à l'arme** : la hache a `coupe: ["ronces"]` mais le moteur ne le lit pas encore ; pour
  l'instant on coupe en se mettant face aux ronces et en appuyant sur le bouton d'action.

## PNJ plus vivants
- Chaque PNJ a des répliques **par chapitre** et réagit à ce que tu as fait.
- Pia apparaît à des endroits différents selon le chapitre.
- Le village change avec l'histoire : décorations des noces jamais enlevées au ch. 1, ambiance
  tendue après le choix 2, etc.

## Graphismes : le plus détaillé possible
On garde la direction « À ciel ouvert » (palette naturaliste, lumière chaude / ombres froides,
pas de pixel art), mais on pousse le détail à chaque chapitre :
- **Lumière** : cycle jour / nuit, ombres portées douces, rayons de soleil dans la forêt,
  halo des torches et des fenêtres la nuit.
- **Vie dans le décor** : herbe et feuillage qui bougent, feuilles qui tombent, lucioles, fumée,
  eau animée avec reflets, oiseaux qui s'envolent quand tu approches.
- **Météo** : brume du matin, pluie, orage dans le marais.
- **Personnages** : animations plus riches (marche, attaque, recul, montée de niveau), le
  chevalier montre l'arme et l'armure équipées, les PNJ ont des gestes (Maëlle pétrit, Gaspard
  coupe du bois).
- **Effets de combat** : traînée de l'épée, étincelles, petit tremblement d'écran sur les gros
  coups, particules à la mort des ennemis.
- **Chaque zone a son identité** : marais = verts sales et brume basse, fort = pierre froide et
  bannières déchirées, sous les racines = lueur ambrée et racines qui pulsent.

## Ce qui reste du jeu actuel
- Carte village + forêt, intérieurs, grotte, combat, boutique, sauvegarde : on garde.
- Les 3 quêtes : on garde la mécanique, on réécrit les textes.
