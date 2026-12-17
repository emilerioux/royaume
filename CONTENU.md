# Ajouter du contenu au jeu

Le jeu est séparé en deux :

- **`game.js`** : le moteur (déplacement, combat, rendu, dialogues, sauvegarde). On y touche rarement.
- **`contenu/`** : toute l'histoire. Pour ajouter une quête, un boss, une arme, une compétence,
  un personnage ou une carte, on ajoute un bloc dans le bon fichier. Rien d'autre à modifier.

| Je veux ajouter… | Fichier |
|---|---|
| une quête (principale ou secondaire) | `contenu/quetes.js` |
| un personnage, ses répliques | `contenu/personnages.js` |
| un ennemi ou un boss | `contenu/ennemis.js` (+ le placer sur une carte) |
| une arme | `contenu/armes.js` |
| une compétence | `contenu/competences.js` |
| un talent (arbre de niveau) | `contenu/talents.js` |
| un objet | `contenu/objets.js` |
| un article à l'échoppe | `contenu/boutique.js` |
| une scène, un chapitre | `contenu/histoire.js` |
| une zone | `contenu/cartes.js` |

Un nouveau **fichier** dans `contenu/` doit aussi être ajouté dans `index.html` (balise `<script>`)
et dans `sw.js` (liste `ASSETS`). À chaque mise en ligne : monter le `?v=` partout et le `CACHE_NAME`.

---

## Les scripts (dialogues et scènes)

Partout où il y a du texte (quêtes, personnages, événements), c'est un **script** : une liste d'étapes.

```js
[
  "Une réplique du personnage qui parle.",
  { n: "Pia", t: "Une réplique de quelqu'un d'autre." },
  { n: "", t: "De la narration (en italique)." },
  { q: "Une question ?", choix: [
    { t: "Oui", puis: ["Ce qui se passe si oui."] },
    { t: "Non", puis: ["Ce qui se passe si non."], faire: (S) => S.set("aRefuse") },
  ] },
  { faire: (S) => S.donner("cle") },                     // une action
  { si: (S) => S.flag("aRefuse"), alors: ["…"], sinon: ["…"] },
  { attendre: 40 },                                       // pause (60 ≈ 1 seconde)
  { fondu: (S) => S.heure("nuit") },                      // écran noir, changement, retour
  { titre: "Chapitre 2", sous: "La clairière de la pierre" },  // grand carton
]
```

### Ce que `S` sait faire

| | |
|---|---|
| `S.flag("x")` / `S.set("x")` / `S.set("x", false)` | lire / poser un drapeau (mémoire de l'histoire) |
| `S.quete("id")` | `"locked"`, `"available"`, `"active"`, `"ready"` ou `"done"` |
| `S.commencer("id")` / `S.terminer("id")` | démarrer / finir une quête |
| `S.a("objet")`, `S.donner("objet")`, `S.retirer("objet")` | sac |
| `S.or(20)`, `S.xp(30)` | récompenses (l'XP peut déclencher une montée de niveau) |
| `S.arme("hache")`, `S.aArme("hache")` | armes |
| `S.competence("cri")` | apprendre une compétence |
| `S.soigner()`, `S.coeurMax(1)` | vie |
| `S.heure()` / `S.heure("nuit")` | `"aube"`, `"jour"`, `"soir"`, `"nuit"` |
| `S.chapitre()` / `S.chapitre(2)` | chapitre en cours |
| `S.niveau()`, `S.tues("wolf")` | niveau, nombre d'ennemis tués |
| `S.aller("grotte", 8, 11)` | téléporter le chevalier |
| `S.effet("feuilles", x, y)`, `S.secousse(6)` | effets visuels |

---

## Exemple : une quête secondaire

```js
R.quete({
  id: "chat", nom: "Le chat de Rosalie", type: "secondaire", chapitre: 1,
  resume: "Le chat de Rosalie a disparu dans la forêt.",
  donneur: "rosalie",                      // qui la donne (et à qui la rendre)
  dispo: (S) => S.quete("potager") === "done",
  objectif: { trouver: "chat" },           // ou { tuer: "wolf", n: 3 }, { livrer: "x", a: "pnj" }, { drapeau: "x" }, { parler: "pnj" }
  suivi: "Retrouver le chat (forêt)",
  recompense: { or: 15, xp: 25 },
  offre:   ["Tu n'aurais pas vu mon chat ? Il est parti vers la forêt…"],
  encours: ["Il est roux, avec une oreille cassée."],
  fin:     ["Minou ! Merci, chevalier."],
  refus:   ["Bon… Reviens vite, s'il te plaît."],   // facultatif : si on répond « Plus tard »
  rappel:  ["Alors, mon chat ? Tu veux bien m'aider ?"], // facultatif : quand on revient après « Plus tard »
});
```

Puis placer le chat sur la carte, dans `cartes.js` → `sol` :
`{ id: "chatRosalie", objet: "chat", x: 20, y: 38, si: (S) => S.quete("chat") === "active" }`
et déclarer l'objet dans `objets.js`.

## Exemple : un boss

```js
R.ennemi({
  id: "crapaudMere", nom: "La Mère des crapauds", dessin: "slime",
  boss: true, unique: "crapaudVaincue",
  pv: 40, vitesse: 0.4, rayon: 11, degats: 2, aggro: 160, or: [20, 30], xp: 80,
  phases: [
    { sous: 0.6, comportement: "charge", message: "Elle gonfle, furieuse !" },
    { sous: 0.25, vitesse: 0.7, message: "Elle devient folle de rage !" },
  ],
  butin: ["herbeRare"],
  surMort: (S) => S.set("maraisLibre"),
});
```

Puis le placer sur une carte : `enemies: [{ type: "crapaudMere", x: 10, y: 6 }]`.
Un **dessin nouveau** (pas slime/loup/brute) ou un **comportement nouveau** (pas poursuite/charge)
demande un peu de code dans `game.js` (`drawEnemy`, `updateEnemies`).

**Meute (v19)** : les slimes et loups « poursuite » (pas les boss) ne foncent plus en tas. Ils
rôdent en cercle autour du chevalier, puis attaquent **chacun leur tour** : ils se tassent (le
signal pour esquiver), bondissent, puis reculent en te fixant (`MEUTE` et `meuteAI` dans
`game.js` : distance de l'anneau, vitesse du bond, nombre d'attaquants à la fois). Les coups
reçus les font basculer (`reaction`), et chaque mort est animée (`drawEnemyMort` : le slime
s'écrase en flaque, le loup tombe sur le flanc, le boss s'agenouille puis s'effondre).

**Chevalier (v19)** : animation et mouvement dans `js/chevalier.js` (vitesse avec élan,
foulée calée sur la distance, combo de 3 coups par arme, pose 3D projetée, chute à la mort) ;
`js/persos.js` dessine la pose.

## Exemple : une compétence

```js
R.competence({ id: "cri", nom: "Cri du gardien", icone: "📯", effet: "cri",
  desc: "Fige les ennemis proches.", recharge: 600 });
```

On l'apprend par l'histoire (`S.apprendre("cri")`) ou par un talent (`competence: "cri"` dans
`contenu/talents.js`).
Effets existants : `tourbillon`, `ruee`, `souffle`, `cri`. Un effet nouveau = une fonction de plus
dans `EFFETS` (`game.js`).

## Exemple : un événement scénarisé

```js
R.evenement({
  id: "clairiere", carte: "village", zone: { x: 10, y: 30, w: 4, h: 3 },   // en cases
  si: (S) => S.a("amulette"),
  script: [{ n: "", t: "L'amulette se met à briller." }],
});
```

Il se joue **une seule fois**. Sans `zone`, il se déclenche dès que `si` devient vrai.

---

## Trucs utiles (appris au chapitre 2)

- **Interagir avec une case** (pierre, ronces, chêne…) : une clé de `signs` marche sur n'importe
  quelle case, pas seulement un panneau. Mettre le script dans `R.scenes.xxx` (`histoire.js`) et le
  brancher dans la carte : `signs: { "13,11": R.scenes.pierre }`. Écrire les répliques en
  `{ n: "", t: "…" }`, sinon le moteur les attribue au « Panneau ».
- **Obstacle qui s'ouvre** (chêne abattu, ronces tranchées) : `obstacles(g, [{ cases, car, apres, ouvert(S) }])`
  dans le `sol` de la carte (`cartes.js`). La grille suit le drapeau, même après un rechargement.
- **Faire apparaître un ennemi en pleine scène** : lui donner `si: (S) => S.flag("x")`, puis dans le
  script `{ fondu: (S) => { S.set("x"); S.aller("carte", x, y); } }` (revenir sur la carte relit les ennemis).
- **Quête lancée par l'histoire** : `dispo: () => false`, puis `S.commencer(id)` (souvent dans le
  `surFin` de la quête précédente). Sans `donneur` ni `rendre`, elle se termine seule.
- **Quêtes secondaires** : disponibles n'importe quand (pas liées à un chapitre) ; difficulté en tête
  du résumé : ★ facile, ★★ moyenne, ★★★ difficile.

## Le joueur choisit son rythme (panneau 📜 Quêtes)

- Après l'`offre` d'un donneur, le moteur demande toujours **« Accepter » / « Plus tard »**.
  « Plus tard » laisse la quête dans « À prendre » (drapeau `_tard_<id>`) ; la fois suivante, le PNJ
  dit son `rappel` (ou une phrase par défaut) au lieu de toute l'offre, puis redemande.
- **Rien n'est forcé** : même l'histoire principale s'accepte. Le chapitre 2 commence dans le
  `surAccepte` du *Sentier des gardiens* (carton « Chapitre 2 »), pas à la fin du chapitre 1.
  Pour un nouveau chapitre : faire pareil (`surAccepte` → `S.chapitre(n)` + `S.jouer([{ titre, sous }])`).
- Le bouton 📜 (ou la touche **L**, ou « Voir les quêtes » dans le journal) ouvre le panneau :
  onglets Histoire / Secondaires, groupes En cours / À prendre / Terminées, et « où aller »
  (« Va voir X (lieu) », tiré du `ou` du PNJ). Un point doré signale une quête nouvelle.
- Toucher une carte la fait **suivre** (`world.suivie`) : c'est elle que montre le bandeau en haut.
  Retoucher = ne plus rien suivre. Accepter une quête la fait suivre automatiquement.

## Légende des cartes

| Car. | Quoi | Solide |
|---|---|---|
| `.` | herbe / sol | |
| `=` | chemin | |
| `,` `~` | fleurs sauvages / hautes herbes | |
| `p` | potager | |
| `F` | massif de fleurs | |
| `m` | champignons (lumineux en grotte) | |
| `w` | eau | ✔ |
| `T` | arbre | ✔ |
| `#` | mur | ✔ |
| `H` | bâtiment (dessiné depuis `buildings`) | ✔ |
| `o` | puits (2×2) | ✔ |
| `S` | panneau (texte dans `signs`) | ✔ |
| `C` | coffre (réglé dans `coffres`) | ✔ |
| `K` | façade de grotte | ✔ |
| `f` | clôture | ✔ |
| `c` | caisse | ✔ |
| `y` | botte de foin | ✔ |
| `l` | lanterne (s'allume la nuit) | ✔ |
| `r` | rocher | ✔ |
| `n` | souche | ✔ |
| `L` | pile de bûches | ✔ |
| `t` `b` `k` `v` `h` `u` | table, lit, étagère, tonneau, âtre, tapis (intérieurs) | ✔ (sauf `u`) |
| `^` | sortie / entrée (avec `transitions`) | |
| `*` | feu de camp (se reposer, talents) | ✔ |

## Bâtiments et palette

Les bâtiments sont dessinés par `js/batiments.js` (pré-rendus une fois, puis seulement la fumée
et la lueur des fenêtres bougent). Un bâtiment de carte prend le style de son `kind`
(`bakery`, `manor`, `cottage`, `shop`, `cottage2`) ; on peut tout ajuster avec `style` :

```js
{ x: 3, y: 30, w: 4, h: 4, kind: "cottage", door: { x: 4, y: 33 }, to: "forge", name: "Forge",
  style: { toit: "ardoise", mur: "pierre", volets: "#5a3a2a", cheminee: [{ x: -16, w: 10, four: true }] } }
```

Toits : `tuile`, `chaume`, `ardoise`, `bardeau`, `mousse`. Murs : `colombage`, `pierre`, `planches`,
`echoppe`. Liste complète des options en tête de `js/batiments.js`.

Les autres fichiers de dessin, tous pré-rendus en cache (seul ce qui bouge est redessiné) :
- `js/persos.js` — le mannequin de tous les personnages (PNJ et chevalier) : 4 directions, marche,
  contour sombre. Un PNJ se décrit seulement avec son `look` (voir `contenu/personnages.js`).
- `js/sol.js` — le sol de chaque carte (herbe, chemins, planchers, murs, eau, grotte).
- `js/decor.js` — les arbres (feuillus, fruitiers au village, sapins en forêt).

Toutes les couleurs passent par la **palette limitée** de `js/palette.js` (16 couleurs de Lospec).
Menu ☰ → Réglages → « Couleurs » pour changer ; `?pal=na16` ou `?pal=aucune` dans l'adresse aussi.
Pour ajouter une palette : coller ses 16 codes hex dans `LISTE`, puis (facultatif mais conseillé)
remplir `rampes` pour choisir à la main la couleur des grandes surfaces (herbe, chemins, toits, murs).

## Tester vite

Ouvrir `http://localhost:8000/#debug`, puis dans la console : `__game.teleport("grotte", 8, 6)`,
`__game.giveWeapon("hache")`, `__game.learnSkill("cri")`, `__game.gainXp(100)`,
`__game.S.set("piaVu")`, `__game.skip()` (passe le dialogue en cours).

## Parties sauvegardées et options (v16)

- **3 emplacements** : `localStorage` `quete-chevalier-v2-1`, `-2`, `-3`. L'ancienne sauvegarde unique
  (`quete-chevalier-v2`) devient automatiquement la partie 1.
- Chaque sauvegarde porte un bloc `partie` : `nom`, `diff` (`facile` | `normal` | `difficile`), `uneVie`,
  `couleurs` (`cape`, `tabard`, `plume`), `temps` (secondes de jeu), `date`, `cree`.
- **Difficultés** : table `DIFFS` dans `game.js` — `coeurs` au départ, `coup` (dégâts en plus reçus),
  `coeurChance` (cœur laissé par un ennemi), `or` (multiplicateur des pièces). Ajouter une ligne = une
  difficulté de plus dans l'écran d'options.
- **Couleurs du chevalier** : table `COULEURS` (couleurs de la palette NA16 pour qu'elles restent fidèles).
- **Une seule vie** : à la mort, l'emplacement est effacé et on revient au titre.
- Sauvegarde automatique comme avant + bouton « Sauvegarder » dans le journal.
- Test : `#debug` → `__game.newGame({ slot, nom, diff, uneVie, couleurs })`, `__game.loadGame(n)`.

## Niveaux, talents, vie (v17)

- **Vie en demi-cœurs** : `degats: 0.5` = un demi-cœur. Difficile = +½ cœur par coup.
- **Montée de niveau** = 1 point de talent + cœurs remplis ; un écran animé propose de le placer
  tout de suite ou plus tard (journal → 🌟 Talents, ou près d'un feu de camp). Pastille dorée sur ☰
  tant qu'il reste des points.
- **Courbe d'XP** (`xpPour` dans `game.js`) : 100 XP pour le Nv 2, puis +60 par niveau (Nv 4 ≈ fin du
  chapitre 1, Nv 6 ≈ fin du chapitre 2).
- **Talents** (`contenu/talents.js`) : 3 branches (Lame, Garde, Souffle). Un talent nouveau = un bloc
  `R.talent({ id, branche, nom, icone, desc, rangs, requis, bonus: { force: 1 } })`. Bonus déjà lus
  par le moteur : `force coeurs parade crit vitesse recharge regen xp cadence volDeVie` ; spéciaux
  `peauDure`, `rempart` ; `competence: "id"` apprend une compétence.
- **XP** : ennemis (élite ×3, enchaînements, « sans une égratignure »), coffres (`xp`, 10 par défaut),
  **lieux** découverts (1re visite d'une carte : `decouverteXp`, 12 par défaut, 3 pour un intérieur ;
  coins nommés : `lieux: [{ id, nom, x0, y0, x1, y1, xp }]` dans la carte, en cases).
- **Élites** : 12 % des ennemis ordinaires (halo doré, couronne, plus de pv/dégâts/butin).
  `elite: false` dans l'ennemi pour l'interdire ; jamais pour les boss.
- **Bestiaire** (journal) : 10 / 25 / 50 ennemis d'un même type → XP, puis +1 dégât contre eux.
- **Points faibles** : dans l'ennemi, `faible: ["hache"]` (×1,6, « Efficace ! »), `resiste: ["epee"]`
  (×0,6, « Ça glisse… » + un conseil la 1re fois), `agile: true` (esquive une fois sur deux la hache et
  le marteau). Formes : `epee hache lance marteau`. La lance arrête net une charge. Affiché au bestiaire.
- **Combat** : roulade (glisser vite le pouce, touche C), parade (🛡️ juste avant le choc → ennemi
  sonné, prochain coup = « Contre ! » ×2), bouton rapide d'arme (touche X), jauge de charge sur ⚔️.
- **Sons et musique** : tout est généré dans `js/sons.js` (aucun fichier). `Sons.jouer("nom")` ;
  musique calme / combat / boss choisie toute seule. Réglages Bruitages / Musique dans le journal.
- **Feux de camp** : caractère `*` sur la carte. Se reposer = cœurs remplis, partie sauvegardée,
  ennemis de la carte qui reviennent, et on s'y relève après une chute.
- **Récupération hors combat** : ½ cœur toutes les 10 s (3 s vers le niveau 19), ×2 avec Second vent.
