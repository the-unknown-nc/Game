# FLEET COMMAND — Flotte, fortresses & salvage

Jeu spatial 2D : construis une flotte de vaisseaux modulaires parmi **101 types**
(13 catégories × tiers), récupère des matériaux, commerce à la station, bâtis des
forteresses (murs, portes, tourelles, dépôts, boucliers) et défends ton secteur
contre les vagues de pirates.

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
| `ZQSD` / `WASD` / flèches | Poussée + rotation du vaisseau piloté |
| `E` | Marchand (près de la station) |
| `X` | Changer de vaisseau piloté |
| Clic | Sélectionner un vaisseau (Maj : ajouter à la sélection) |
| `1` `2` `3` | Sélectionner le groupe (Maj : assigner la sélection au groupe) |
| `B` | Mode construction (près d'une forteresse) |
| Clic G / Clic D (construction) | Poser un bloc / retirer (remboursé à 50 %) |
| `Échap` | Annuler (placement, construction, sélection) |
| `P` | Pause |

### Barre supérieure

Tout sélectionner · désélectionner · **Vendre** (envoie les ramasseurs livrer,
ou vend instantanément si tu es docké) · **Réparer** (2 cr/HP) · ordres
**Libre / Tenir / Salvage / Assaut** · groupes G1-G3 · **Bâtir**.

## Systèmes

- **Vaisseaux par blocs** : cœur, coque, blindage, moteurs, canons, lance-missiles,
  bras de récupération, soutes, caisses médicales, relais, hangars, aura
  coordinateur/général. Cœur détruit = vaisseau mort ; perdre les moteurs d'un
  côté fait virer le vaisseau ; chaque bloc détruit propulse le vaisseau en
  action-réaction.
- **101 types de vaisseaux** : ramasseurs, mastodontes (capacité 1000), attaquants,
  intercepteurs, tanks, missiles, bombardiers, éclaireurs, médicas (soin payant),
  relais (déploient des relais de scan), coordinateurs, généraux (buff + focus
  de tir), porte-vaisseaux (lancent des drones armés).
- **IA autonome** : les vaisseaux non pilotés ramassent, livrent,escortent,
  fuient, engagent selon les ordres (Libre / Tenir / Salvage / Assaut).
- **Physique réelle** : masse, inertie, couple moteur, recul, traînée, collisions
  entre vaisseaux et avec les débris (séparation + dégâts d'impact).
- **Brouillard de guerre** : la mini-carte ne montre que tes signaux ; les
  vaisseaux endommagés ont une signature faible/floue ; les pirates ne sont
  visibles qu'à portée de tes vaisseaux, de ta forteresse ou d'un relais.
- **Forteresses** : achète un noyau (boutique → 🏗 Forteresses), place-le, puis
  `B` pour bâtir murs (20 cr), portes (60), tourelles (150), dépôts (100),
  boucliers (250). Les tourelles consomment des munitions : tous les 30 s le
  dépôt convertit le cargo des vaisseaux dockés (1 matériau = 4 munitions),
  le surplus est vendu.
- **Vagues de pirates** : attaque périodique de plus en plus forte ; si une IA
  n'a plus de vaisseaux, son tour est fini.

## Roadmap

- [x] Boucle économie (récup → vente → achat)
- [x] Flotte de bots avec rôles et ordres
- [x] 101 types de vaisseaux (13 catégories × tiers)
- [x] Collisions vaisseau-vaisseau / débris
- [x] Brouillard de guerre + relais de scan
- [x] Forteresses : murs, portes, tourelles, dépôts, boucliers + cycle munitions
- [x] Vagues de pirates croissantes
- [ ] Tir de missile à angle choisi sur constructions lointaines
- [ ] Logique d'ouverture des portes
- [ ] Factions IA rivales avec leurs propres bases
- [ ] Sauvegarde / chargement
- [ ] Multiplayer (serveur Node.js + WebSockets)
