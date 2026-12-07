'use strict';
window.G = window.G || {};

G.TAU = Math.PI * 2;

G.FACTION_COLORS = {
  player: '#4ade80',
  crimson: '#ff5c5c',
  cobalt: '#818cf8',
  pirate: '#ff5c5c',
};
G.FACTION_LABELS = {
  player: 'TOI',
  crimson: 'EMPIRE CRIMSON',
  cobalt: 'CARTEL COBALT',
  pirate: 'PIRATES',
};
G.rand = (a, b) => a + Math.random() * (b - a);
G.randInt = (a, b) => Math.floor(G.rand(a, b + 1));
G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
G.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
G.lerp = (a, b, t) => a + (b - a) * t;

G.angDiff = (from, to) => {
  let d = (to - from) % G.TAU;
  if (d > Math.PI) d -= G.TAU;
  if (d < -Math.PI) d += G.TAU;
  return d;
};

G.rotate = (x, y, a) => ({
  x: x * Math.cos(a) - y * Math.sin(a),
  y: x * Math.sin(a) + y * Math.cos(a),
});
