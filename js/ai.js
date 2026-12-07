'use strict';
window.G = window.G || {};

function seek(ship, tx, ty, stopDist) {
  const dx = tx - ship.x, dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  const desired = Math.atan2(dy, dx);
  const diff = G.angDiff(ship.angle, desired);
  ship.input.turn = G.clamp(diff * 3, -1, 1);
  const towards = d > 1 ? (ship.vx * dx + ship.vy * dy) / d : 0;
  ship.input.fwd = d > stopDist && towards < 240 ? 1 : 0;
  return d;
}

G.nearestEnemy = nearestEnemy;

function nearestEnemy(ship, maxDist) {
  let best = null, bd = maxDist;
  for (const s of G.state.ships) {
    if (!s.alive || s.faction === ship.faction) continue;
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function nearestDebris(ship, maxDist) {
  let best = null, bd = maxDist;
  for (const d of G.state.debris) {
    if (d.size > ship.tier) continue;
    const dd = Math.hypot(d.x - ship.x, d.y - ship.y);
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

G.updateBot = (ship, dt) => {
  ship.target = null;
  const st = G.state;
  const station = st.station;
  const flagship = st.controlled;

  const enemy = nearestEnemy(ship, ship.kind === 'attacker' ? 1400 : 450);

  if (ship.kind === 'attacker') {
    if (enemy) {
      ship.target = enemy;
      const d = Math.hypot(enemy.x - ship.x, enemy.y - ship.y);
      const ideal = 200 + ship.radius;
      if (d > ideal) seek(ship, enemy.x, enemy.y, ideal);
      else { ship.input.fwd = 0; ship.input.turn = G.clamp(G.angDiff(ship.angle, Math.atan2(enemy.y - ship.y, enemy.x - ship.x)) * 3, -1, 1); }
      return;
    }
    const off = st.fleetOffsets[ship.fleetSlot % st.fleetOffsets.length];
    const tx = (flagship ? flagship.x : station.x) + off.x;
    const ty = (flagship ? flagship.y : station.y) + off.y;
    seek(ship, tx, ty, 40);
    return;
  }

  if (enemy && ship.kind === 'salvager') {
    const tx = enemy ? flagship ? flagship.x : station.x : station.x;
    const ty = enemy ? flagship ? flagship.y : station.y : station.y;
    seek(ship, tx, ty, 60);
    return;
  }

  if (ship.cargo >= ship.cap * 0.98) {
    const d = seek(ship, station.x, station.y, station.r + 30);
    if (d < station.r + 60) {
      st.credits += Math.round(ship.cargo);
      ship.cargo = 0;
    }
    return;
  }

  const deb = nearestDebris(ship, 1800);
  if (deb) {
    seek(ship, deb.x, deb.y, 10);
    return;
  }

  const off = st.fleetOffsets[ship.fleetSlot % st.fleetOffsets.length];
  const fx = (flagship ? flagship.x : station.x) + off.x;
  const fy = (flagship ? flagship.y : station.y) + off.y;
  seek(ship, fx, fy, 40);
};

G.updatePirate = (ship, dt) => {
  const enemy = nearestEnemy(ship, 4000);
  if (enemy) {
    ship.target = enemy;
    const d = Math.hypot(enemy.x - ship.x, enemy.y - ship.y);
    const ideal = 160 + ship.radius;
    if (d > ideal) seek(ship, enemy.x, enemy.y, ideal);
    else ship.input.fwd = 0;
  } else {
    ship.input.fwd = 0;
  }
};
