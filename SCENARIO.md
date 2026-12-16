# La Quête du Chevalier — Scénario (v3)

> Document de travail : on l'écrit ensemble, puis je code chapitre par chapitre.
> Les points marqués **❓** sont encore à décider.
>
> **Décisions d'Emile (2026-12-15) :** histoire « L'épée dans la pierre » · héros muet et sans
> nom · Aldric = **fiancé** de Maëlle · l'Ancien = **vrai méchant caché** · jeu **long**, plein
> de péripéties avec les PNJ · le chevalier **monte de niveau** et change d'**armes** · graphismes
> **les plus détaillés possible** · on commence par le prologue + chapitre 1 · on doit pouvoir
> **ajouter facilement** des quêtes secondaires, des boss, des compétences, etc. (→ `CONTENU.md`).

## Où on en est

| | État |
|---|---|
| Prologue + chapitre 1 (Bonrepos) | ✅ jouable : 3 quêtes principales, 2 secondaires (Odon, Pia), choix 1 (la lettre), fin de chapitre |
| Niveaux, XP, force, compétences | ✅ (Tourbillon par Gaspard, Ruée / Second souffle / Cri au choix en montant de niveau) |
| Armes | ✅ épée de bois, épée de fer (+ affûtage) ; hache, lance, marteau déjà codées pour la suite |
| Boss à phases | ✅ la Brute (charge quand elle passe sous 50 %) |
| Jour / nuit | ✅ la nuit avec Pia, lanternes et fenêtres qui éclairent |
| Chapitres 2 à 6 | à écrire et à coder |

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
- Nouvelle zone au fond de la forêt. L'épée réagit à l'amulette. Elle refuse ta main. Des ronces
  jaillissent : premier aperçu du Chevalier de Ronces, qui fuit.
- L'Ancien, soudain très intéressé, te pousse à « réessayer quand tu seras plus fort ».
- Gaspard te confie sa **hache** pour couper les ronces vers le sud.
- Secondaire : **La scierie hantée** de Gaspard.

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
