'use strict';
window.G = window.G || {};

G.CELL = 12;

G.BLOCKS = {
  C: { name: 'Cœur',     hp: 70,  mass: 4 },
  H: { name: 'Coque',    hp: 45,  mass: 2 },
  A: { name: 'Blindage', hp: 90,  mass: 3 },
  E: { name: 'Moteur',   hp: 26,  mass: 2, thrust: 900 },
  G: { name: 'Canon',    hp: 32,  mass: 2, dmg: 9, range: 380, cd: 0.9 },
  S: { name: 'Bras de récup.', hp: 34, mass: 2, rate: 11 },
  B: { name: 'Soute',    hp: 32,  mass: 2, cap: 30 },
};

G.BLOCK_COLORS = {
  C: '#ffd54a', H: '#8a97a8', A: '#5c6b7d', E: '#ff8c42',
  G: '#ff5c5c', S: '#4ade80', B: '#38bdf8',
};

G.SHIP_DEFS = {
  sal1: {
    name: 'Ramasseur T1', kind: 'salvager', tier: 1, cost: 0,
    desc: 'Petit et rapide. Récupère les petits débris.',
    grid: ['.S.', 'HCH', 'HBH', 'E.E'],
  },
  sal2: {
    name: 'Ramasseur T2', kind: 'salvager', tier: 2, cost: 350,
    desc: 'Soute doublée, attrape les débris moyens.',
    grid: ['..S..', '.SSS.', 'HBCBH', 'HHHHH', 'EE.EE'],
  },
  sal3: {
    name: 'Ramasseur T3', kind: 'salvager', tier: 3, cost: 900,
    desc: 'Le gros bras : dégrossit les grosses épaves. Lent, à escorter.',
    grid: ['..S..', '.SAS.', 'HBCBH', 'HABAH', 'EE.EE'],
  },
  atk1: {
    name: 'Attaquant T1', kind: 'attacker', tier: 1, cost: 450,
    desc: 'Chasseur léger. Escort auto des ramasseurs.',
    grid: ['.G.', 'HCH', 'HHH', 'E.E'],
  },
  atk2: {
    name: 'Attaquant T2', kind: 'attacker', tier: 2, cost: 1000,
    desc: 'Double canon, coque renforcée.',
    grid: ['.G.G.', 'HGGGH', 'HAAAH', 'HHCHH', 'EE.EE'],
  },
  pirate1: {
    name: 'Pirate', kind: 'pirate', tier: 1, cost: 0,
    grid: ['.G.', 'HCH', 'HHH', 'E.E'],
  },
  pirate2: {
    name: 'Corsaire', kind: 'pirate', tier: 2, cost: 0,
    grid: ['.G.G.', 'HGGGH', 'HAAAH', 'HHCHH', 'EE.EE'],
  },
};
