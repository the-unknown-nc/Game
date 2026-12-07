'use strict';
window.G = window.G || {};

G.CELL = 12;

G.BLOCKS = {
  C: { name: 'Cœur',     hp: 70,  mass: 4 },
  H: { name: 'Coque',    hp: 45,  mass: 2 },
  A: { name: 'Blindage', hp: 90,  mass: 3 },
  E: { name: 'Moteur',   hp: 26,  mass: 2, thrust: 900 },
  G: { name: 'Canon',    hp: 32,  mass: 2, dmg: 9,  range: 380, cd: 0.9 },
  M: { name: 'Lance-missiles', hp: 36, mass: 2, dmg: 34, range: 560, cd: 3.0 },
  S: { name: 'Bras de récup.', hp: 34, mass: 2, rate: 11 },
  B: { name: 'Soute',    hp: 32,  mass: 2, cap: 30 },
  D: { name: 'Module médical', hp: 40, mass: 2, heal: 9,  range: 260 },
  R: { name: 'Relais',   hp: 30,  mass: 2 },
  X: { name: 'Hangar',   hp: 55,  mass: 3 },
  O: { name: 'Coordinateur', hp: 40, mass: 2, aura: 520 },
  K: { name: 'État-major', hp: 60, mass: 3, aura: 950 },
  W: { name: 'Mur',      hp: 180, mass: 2 },
  Y: { name: 'Porte',    hp: 140, mass: 2 },
  U: { name: 'Tourelle', hp: 130, mass: 2, dmg: 14, range: 540, cd: 1.2 },
  P: { name: 'Dépôt',    hp: 120, mass: 2 },
  F: { name: 'Bouclier', hp: 260, mass: 2 },
};

G.BLOCK_COLORS = {
  C: '#ffd54a', H: '#8a97a8', A: '#5c6b7d', E: '#ff8c42', G: '#ff5c5c',
  M: '#c084fc', S: '#4ade80', B: '#38bdf8', D: '#f9a8d4', R: '#2dd4bf',
  X: '#a3e635', O: '#fb923c', K: '#facc15', W: '#64748b', Y: '#fbbf24',
  U: '#ef4444', P: '#94a3b8', F: '#60a5fa',
};

G.BUILD_PIECES = {
  W: { price: 20 },
  Y: { price: 60 },
  U: { price: 150 },
  P: { price: 100 },
  F: { price: 250 },
};

function halfRow(k, spec) {
  let s = '';
  for (let i = 0; i <= k; i++) s += spec[i] || '.';
  return s;
}
function mir(rows) {
  return rows.map((r) => r + [...r.slice(0, -1)].reverse().join(''));
}
function price(base, growth, t) {
  return Math.round((base * Math.pow(growth, t - 1)) / 10) * 10;
}
function rows(k, defs) {
  return defs.map((spec) => halfRow(k, spec));
}

const BUILDERS = {};

BUILDERS.salvager = (t) => {
  const k = 1 + Math.min(4, Math.floor((t - 1) / 3));
  const bow = { [k]: 'S' };
  if (k >= 2 && t >= 2) bow[k - 1] = 'S';
  const mid = { 0: 'H', [k]: 'B' };
  if (k >= 2) mid[k - 1] = 'B';
  if (k >= 3 && t >= 4) mid[k - 2] = 'B';
  const eng = { 0: 'E', [k]: 'H' };
  if (k >= 2) eng[1] = 'E';
  if (k >= 3 && t >= 7) eng[2] = 'E';
  return {
    kind: 'salvager', cat: 'salvager', tier: t, grip: t,
    cost: price(120, 1.5, t), hpMul: 1 + (t - 1) * 0.1,
    desc: 'Récupère les débris de taille ≤ T' + t + '.',
    grid: mir(rows(k, [bow, { 0: 'H', [k]: 'C' }, mid, { 0: 'H', [k]: 'H' }, eng])),
  };
};

BUILDERS.mastodon = (t) => {
  const k = 6;
  const bow = { [k]: 'S' };
  if (t >= 2) { bow[k - 1] = 'S'; bow[k - 2] = 'S'; }
  const mid1 = { 0: 'A', [k]: 'C' };
  if (t >= 2) mid1[k - 1] = 'S';
  if (t >= 3) mid1[k - 2] = 'S';
  const mid2 = { 0: 'H', [k]: 'B' };
  if (t >= 2) mid2[k - 1] = 'B';
  if (t >= 3) mid2[k - 2] = 'B';
  const eng = { 0: 'E', 1: 'E', [k - 1]: 'H', [k]: 'H' };
  return {
    kind: 'salvager', cat: 'mastodon', tier: t, grip: 3,
    cost: price(25000, 3.2, t), hpMul: 2.2, thrustMul: 0.55,
    capOverride: [400, 700, 1000][t - 1],
    desc: 'Mastodonte de récupération — soute ' + [400, 700, 1000][t - 1] + '.',
    grid: mir(rows(k, [bow, mid1, mid2, { 0: 'A', 1: 'B', [k]: 'H' }, eng])),
  };
};

BUILDERS.attacker = (t) => {
  const k = 1 + Math.min(5, Math.floor((t - 1) / 2));
  const bow = { [k]: 'G' };
  if (k >= 2) bow[k - 1] = 'G';
  const mid1 = { 0: 'H', [k]: 'C' };
  if (k >= 3) mid1[k - 2] = 'G';
  const mid2 = { 0: 'A', [k]: 'A' };
  if (k >= 2) mid2[k - 1] = 'H';
  const eng = { 0: 'E', [k]: 'H' };
  if (k >= 2) eng[1] = 'E';
  if (k >= 4) eng[2] = 'E';
  return {
    kind: 'attacker', cat: 'attacker', tier: t,
    cost: price(300, 1.55, t), hpMul: 1 + (t - 1) * 0.14, dmgMul: 1 + (t - 1) * 0.13,
    desc: 'Chasseur polyvalent, puissance ' + t + '.',
    grid: mir(rows(k, [bow, mid1, mid2, { 0: 'H', [k]: 'H' }, eng])),
  };
};

BUILDERS.interceptor = (t) => {
  const k = 1 + Math.min(1, Math.floor((t - 1) / 4));
  const eng = { 0: 'E', [k]: 'H' };
  if (t >= 3) eng[1] = 'E';
  if (t >= 6) eng[2] = 'E';
  return {
    kind: 'attacker', cat: 'interceptor', tier: t,
    cost: price(200, 1.5, t), hpMul: 0.8 + (t - 1) * 0.08, dmgMul: 0.7 + (t - 1) * 0.09,
    thrustMul: 1.6,
    desc: 'Ultra rapide, fragile, parfait en essaim.',
    grid: mir(rows(k, [ { [k]: 'G' }, { 0: 'H', [k]: 'C' }, { 0: 'H', [k]: 'H' }, eng ])),
  };
};

BUILDERS.tank = (t) => {
  const k = 1 + Math.min(5, Math.floor((t - 1) / 2));
  const bow = { [k]: 'G', ...(k >= 2 ? { [k - 1]: 'A' } : {}) };
  const eng = { 0: 'E', [k]: 'H' };
  if (k >= 2) eng[1] = 'A';
  if (k >= 4) eng[2] = 'E';
  return {
    kind: 'attacker', cat: 'tank', tier: t,
    cost: price(800, 1.6, t), hpMul: 2 + (t - 1) * 0.35, dmgMul: 0.8 + (t - 1) * 0.1,
    thrustMul: 0.75,
    desc: 'Blindé lourd, encaisse et tient la ligne.',
    grid: mir(rows(k, [ bow, { 0: 'A', [k]: 'C' }, { 0: 'A', [k]: 'A' }, { 0: 'A', [k]: 'A' }, eng ])),
  };
};

BUILDERS.missile = (t) => {
  const k = 1 + Math.min(4, Math.floor((t - 1) / 3));
  const bow = { [k]: 'M' };
  if (k >= 2 && t >= 4) bow[k - 1] = 'M';
  const mid2 = { 0: 'H', [k]: 'C' };
  const eng = { 0: 'E', [k]: 'H' };
  if (k >= 2) eng[1] = 'E';
  return {
    kind: 'attacker', cat: 'missile', tier: t,
    cost: price(700, 1.55, t), hpMul: 1 + (t - 1) * 0.12, dmgMul: 1 + (t - 1) * 0.15,
    desc: 'Missiles à tête chercheuse, portée 560.',
    grid: mir(rows(k, [ bow, { 0: 'H', [k]: 'H' }, mid2, { 0: 'H', [k]: 'H' }, eng ])),
  };
};

BUILDERS.bomber = (t) => {
  const k = 2 + Math.min(3, Math.floor((t - 1) / 3));
  const bow = { [k]: 'M', ...(k >= 2 ? { [k - 1]: 'M' } : {}) };
  const mid1 = { 0: 'A', [k]: 'C' };
  const eng = { 0: 'E', [k]: 'H' };
  if (k >= 2) eng[1] = 'E';
  return {
    kind: 'attacker', cat: 'bomber', tier: t,
    cost: price(1500, 1.6, t), hpMul: 1.6 + (t - 1) * 0.2, dmgMul: 1.4 + (t - 1) * 0.18,
    thrustMul: 0.7,
    desc: 'Bombardier lourd — missiles dévastateurs.',
    grid: mir(rows(k, [ bow, mid1, { 0: 'A', [k]: 'A' }, { 0: 'H', [k]: 'H' }, eng ])),
  };
};

BUILDERS.medic = (t) => {
  const k = 1 + Math.min(3, Math.floor((t - 1) / 2));
  const bow = { [k]: 'D' };
  if (k >= 2) bow[k - 1] = 'D';
  const eng = { 0: 'E', [k]: 'H' };
  if (k >= 2) eng[1] = 'E';
  return {
    kind: 'support', cat: 'medic', tier: t,
    cost: price(900, 1.5, t), hpMul: 1 + (t - 1) * 0.12,
    healPower: 9 * t,
    desc: 'Répare les vaisseaux alliés proches (payé en crédits).',
    grid: mir(rows(k, [ bow, { 0: 'H', [k]: 'C' }, { 0: 'H', [k]: 'D' }, { 0: 'H', [k]: 'H' }, eng ])),
  };
};

BUILDERS.relay = (t) => {
  const k = 1 + Math.min(2, Math.floor((t - 1) / 2));
  const eng = { 0: 'E', [k]: 'H' };
  return {
    kind: 'support', cat: 'relay', tier: t,
    cost: price(600, 1.45, t), hpMul: 1 + (t - 1) * 0.1,
    relayMax: 1 + Math.floor(t / 2),
    desc: 'Dépose des relais de scan : élargit ta vision radar.',
    grid: mir(rows(k, [ { [k]: 'R' }, { 0: 'H', [k]: 'C' }, { 0: 'H', [k]: 'R' }, eng ])),
  };
};

BUILDERS.coordinator = (t) => {
  const k = 1 + Math.min(2, Math.floor((t - 1) / 2));
  const eng = { 0: 'E', [k]: 'H' };
  return {
    kind: 'support', cat: 'coordinator', tier: t,
    cost: price(1200, 1.5, t), hpMul: 1 + (t - 1) * 0.12,
    aura: 520 + t * 80, auraDmg: 1.15 + t * 0.02,
    desc: 'Coordonne les bots proches : dégâts + et tir concentré.',
    grid: mir(rows(k, [ { [k]: 'O' }, { 0: 'H', [k]: 'C' }, { 0: 'H', [k]: 'O' }, { 0: 'H', [k]: 'H' }, eng ])),
  };
};

BUILDERS.general = (t) => {
  const k = 2;
  const eng = { 0: 'E', 1: 'E', [k]: 'H' };
  return {
    kind: 'support', cat: 'general', tier: t,
    cost: price(5000, 1.7, t), hpMul: 1.8 + (t - 1) * 0.25,
    aura: 950 + t * 100, auraDmg: 1.25 + t * 0.03,
    desc: 'Général : grande aura de commandement, se tient à l\u2019arrière.',
    grid: mir(rows(k, [ { 1: 'K', [k]: 'K' }, { 0: 'A', [k]: 'C' }, { 0: 'H', 1: 'O', [k]: 'H' }, eng ])),
  };
};

BUILDERS.carrier = (t) => {
  const k = 3;
  const bow = { [k]: 'X' };
  if (t >= 2) bow[k - 1] = 'X';
  const mid2 = { 0: 'A', 1: 'X', [k]: 'C' };
  const eng = { 0: 'E', 1: 'E', [k]: 'H' };
  return {
    kind: 'carrier', cat: 'carrier', tier: t,
    cost: price(12000, 2.2, t), hpMul: 2 + (t - 1) * 0.4, thrustMul: 0.7,
    droneMax: 2 + t,
    desc: 'Porte-vaisseaux : lance des drones d\u2019attaque (max ' + (2 + t) + ').',
    grid: mir(rows(k, [ bow, { 0: 'H', 1: 'G', [k]: 'H' }, mid2, { 0: 'H', [k]: 'H' }, eng ])),
  };
};

BUILDERS.scout = (t) => {
  const k = 1;
  const eng = { 0: 'E', [k]: 'H' };
  if (t >= 4) eng[1] = 'E';
  return {
    kind: 'scout', cat: 'scout', tier: t,
    cost: price(150, 1.4, t), hpMul: 0.7 + (t - 1) * 0.07, thrustMul: 1.8,
    grip: Math.min(2, Math.ceil(t / 4)), capOverride: 15 + t * 5,
    desc: 'Éclaireur rapide : ramasse un peu, repère loin.',
    grid: mir(rows(k, [ { [k]: 'G' }, { 0: 'H', [k]: 'C' }, { 0: 'S', [k]: 'B' }, eng ])),
  };
};

BUILDERS.drone = () => ({
  kind: 'attacker', cat: 'drone', tier: 1, cost: 0,
  hpMul: 0.6, dmgMul: 0.6, thrustMul: 1.4,
  desc: 'Drone de porte-vaisseaux.',
  grid: mir(rows(1, [ { [1]: 'G' }, { 0: 'H', [1]: 'C' }, { 0: 'E', [1]: 'H' } ])),
});

G.CATEGORIES = [
  { id: 'salvager',    label: '⛏ Ramasseurs',    builder: BUILDERS.salvager,    tiers: 12 },
  { id: 'mastodon',    label: '🐙 Mastodontes',   builder: BUILDERS.mastodon,    tiers: 3 },
  { id: 'attacker',    label: '⚔ Attaquants',    builder: BUILDERS.attacker,    tiers: 12 },
  { id: 'interceptor', label: '🦟 Interceptors',  builder: BUILDERS.interceptor, tiers: 8 },
  { id: 'tank',        label: '🛡 Tanks',         builder: BUILDERS.tank,        tiers: 12 },
  { id: 'missile',     label: '🚀 Missiles',      builder: BUILDERS.missile,     tiers: 10 },
  { id: 'bomber',      label: '💣 Bombardiers',   builder: BUILDERS.bomber,      tiers: 8 },
  { id: 'scout',       label: '🔭 Éclaireurs',    builder: BUILDERS.scout,       tiers: 8 },
  { id: 'medic',       label: '⚕ Médicas',        builder: BUILDERS.medic,       tiers: 6 },
  { id: 'relay',       label: '📡 Relais',        builder: BUILDERS.relay,       tiers: 6 },
  { id: 'coordinator', label: '🗣 Coordinateurs', builder: BUILDERS.coordinator, tiers: 6 },
  { id: 'general',     label: '🎖 Généraux',      builder: BUILDERS.general,     tiers: 6 },
  { id: 'carrier',     label: '🛠 Porte-vaisseaux', builder: BUILDERS.carrier,   tiers: 4 },
];

G.SHIP_DEFS = {};
G.CAT_SHIPS = {};
for (const cat of G.CATEGORIES) {
  G.CAT_SHIPS[cat.id] = [];
  for (let t = 1; t <= cat.tiers; t++) {
    const key = cat.id + t;
    const def = cat.builder(t);
    def.name = cat.label.replace(/^\S+\s/, '') + ' T' + t;
    def.cellSize = G.CELL;
    G.SHIP_DEFS[key] = def;
    G.CAT_SHIPS[cat.id].push(key);
  }
}
const droneDef = BUILDERS.drone();
droneDef.name = 'Drone';
droneDef.cellSize = G.CELL;
G.SHIP_DEFS.drone = droneDef;

G.BASE_DEF = {
  name: 'Forteresse', kind: 'base', cat: 'base', tier: 1, cost: 8000,
  hpMul: 1, cellSize: 24, coreHp: 500,
  desc: 'Noyau de forteresse : murs, portes, tourelles, dépôts, boucliers.',
  grid: ['C'],
};

G.SHIP_DEFS.basecore = G.BASE_DEF;

G.PIRATE_CATS = ['attacker', 'interceptor', 'tank', 'missile', 'bomber'];
