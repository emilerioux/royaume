# La Quête du Chevalier

Petit RPG médiéval en vue de dessus, **jouable hors ligne** sur téléphone (PWA).

## Contenu

- Histoire « L'épée dans la pierre » : voir [SCENARIO.md](SCENARIO.md) (prologue + chapitre 1 jouables)
- Quêtes principales et secondaires, choix qui comptent, jour/nuit, scènes scénarisées
- Niveaux, XP, force, armes (épée, hache, lance, marteau), compétences (bouton ✦), boss à phases
- **Ajouter du contenu** (quête, boss, arme, compétence, PNJ, carte) : voir [CONTENU.md](CONTENU.md)
- Sauvegarde automatique (`localStorage`), fonctionne hors ligne (service worker)

## Contrôles

| Action | Tactile | Clavier |
|---|---|---|
| Marcher | joystick (moitié gauche de l'écran) | WASD / flèches |
| Frapper | bouton ⚔️ | J / Espace |
| Parler / fouiller | bouton ✋ | E / F |
| Compétence | bouton ✦ | K / Maj |
| Journal | bouton ☰ | M / Échap |

## Lancer en local

```bash
py -3 -m http.server 8000
# http://localhost:8000
# http://localhost:8000/#debug  -> expose window.__game pour les tests
```

## Régénérer les icônes

L'icône (« L'épée dans la pierre ») est dessinée en vectoriel dans
[`icon-render.html`](icon-render.html). Pour refaire les PNG :

```bash
python3 -m http.server 8000
# ouvrir http://localhost:8000/icon-render.html?size=512
# clic droit sur le canvas de gauche -> Enregistrer l'image sous icons/icon-512.png
sips -Z 192 icons/icon-512.png --out icons/icon-192.png
sips -Z 180 icons/icon-512.png --out icons/icon-180.png
```

## Idées pour la suite (Phase 2+)

Donjon à étages + boss, système de magie/parchemins, plus de PNJ et de quêtes,
jour/nuit, points de sauvegarde (feux de camp), coffres cachés, mini-carte.
