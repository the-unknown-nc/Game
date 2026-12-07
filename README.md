# FLEET COMMAND — Prototype

Jeu spatial 2D : construis une flotte de vaisseaux modulaires, récupère des
matériaux, commerce à la station, défends ton champ d'astéroïdes contre les
pirates.

## Jouer

Ouvre simplement `index.html` dans un navigateur (Firefox / Chrome), ou serve
le dossier :

```bash
python3 -m http.server 8000
# puis http://localhost:8000
```

## Contrôles

| Touche | Action |
|---|---|
| `ZQSD` / `WASD` / flèches | Poussée + rotation |
| `E` | Marchand (près de la station) |
| `X` | Changer de vaisseau piloté |
| `P` | Pause |

## Systèmes

- **Vaisseaux par blocs** : chaque vaisseau est une grille de modules
  (cœur, coque, blindage, moteurs, canons, bras de récupération, soutes).
- **Cœur** : détruit = vaisseau mort, il explose en débris récupérables.
- **Moteurs** : chaque moteur pousse depuis sa position. Perdre les moteurs
  d'un côté fait pivoter le vaisseau (calcul réel du couple).
- **Action-réaction** : quand un bloc explose, le vaisseau reçoit l'impulsion
  inverse (recul + rotation).
- **Tiers** : ramasseurs T1/T2/T3 (taille des débris récupérables), attaquants
  T1/T2. Les vaisseaux non pilotés sont des bots autonomes : ramassage,
  livraison automatique à la station, escorte, défense.

## Roadmap

- [x] Phase 1 — boucle économie (récup → vente → achat)
- [x] Phase 2 — flotte de bots avec rôles
- [ ] Phase 3 — généraux IA, hiérarchie de commandement
- [ ] Phase 4 — bases, murs, portes, quartiers, factions rivales
- [ ] Phase 5 — multiplayer (serveur Node.js + WebSockets)
