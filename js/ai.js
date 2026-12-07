'use strict';
window.G = window.G || {};

function seek(ship, tx, ty, stopDist) {
  const dx = tx - ship.x, dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  const towards = d > 1 ? (ship.vx * dx + ship.vy * dy) / d : 0;
  const brakeDist = (speed * speed) / (2 * Math.max(30, ship.decel || 60)) * 1.9;
  let desired;
  if (towards > 40 && d - stopDist < brakeDist) {
    desired = Math.atan2(-ship.vx, ship.vy);
  } else {
    desired = Math.atan2(dx, -dy);
  }
  const diff = G.angDiff(ship.angle, desired);
  ship.input.turn = G.clamp(diff * 3, -1, 1);
  ship.input.fwd = Math.abs(diff) < 1.25 ? 1 : 0;
  return d;
}

G.nearestEnemy = (ship, maxDist) => {
  let best = null, bd = maxDist;
  for (const s of G.state.ships) {
    if (!s.alive || s.faction === ship.faction) continue;
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
};

function nearestDebris(ship, maxDist) {
  let best = null, bd = maxDist;
  for (const d of G.state.debris) {
    if (d.size > ship.grip) continue;
    const dd = Math.hypot(d.x - ship.x, d.y - ship.y);
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

function generalBuff(ship) {
  ship.dmgBuff = 1;
  for (const g of G.state.ships) {
    if (!g.alive || g.faction !== ship.faction || g.aura <= 0 || g === ship) continue;
    if (Math.hypot(g.x - ship.x, g.y - ship.y) < g.aura) {
      ship.dmgBuff = Math.max(ship.dmgBuff, g.auraDmg);
      if (g.target && g.target.alive) ship.target = g.target;
    }
  }
}

function engage(ship, enemy, ideal) {
  ship.target = enemy;
  const d = Math.hypot(enemy.x - ship.x, enemy.y - ship.y);
  if (d > ideal) seek(ship, enemy.x, enemy.y, ideal);
  else {
    ship.input.fwd = 0;
    const diff = G.angDiff(ship.angle, Math.atan2(enemy.x - ship.x, -(enemy.y - ship.y)));
    ship.input.turn = G.clamp(diff * 3, -1, 1);
  }
}

function followFlagship(ship, st) {
  const flagship = st.controlled;
  const off = st.fleetOffsets[ship.fleetSlot % st.fleetOffsets.length];
  const fx = (flagship ? flagship.x : st.station.x) + off.x;
  const fy = (flagship ? flagship.y : st.station.y) + off.y;
  seek(ship, fx, fy, 40);
}

function deliverCargo(ship, st) {
  const sp = ship.sellPoint();
  const d = seek(ship, sp.x, sp.y, 100);
  if (d < 160) {
    st.credits += Math.round(ship.cargo);
    ship.cargo = 0;
  }
}

G.updateBot = (ship, dt) => {
  const st = G.state;
  ship.target = null;
  generalBuff(ship);

  if (ship.cat === 'drone') {
    const enemy = G.nearestEnemy(ship, 1600);
    if (enemy) engage(ship, enemy, 160);
    else if (ship.carrier && ship.carrier.alive) seek(ship, ship.carrier.x, ship.carrier.y, 70);
    return;
  }

  if (ship.cat === 'general') {
    const enemy = G.nearestEnemy(ship, 1800);
    if (enemy) {
      ship.target = enemy;
      const d = Math.hypot(enemy.x - ship.x, enemy.y - ship.y);
      if (d > 620) seek(ship, enemy.x, enemy.y, 550);
      else ship.input.fwd = 0;
    } else followFlagship(ship, st);
    return;
  }

  if (ship.order === 'hold') {
    if (ship.anchor) seek(ship, ship.anchor.x, ship.anchor.y, 15);
    const enemy = G.nearestEnemy(ship, ship.guns.length || ship.launchers.length ? G.BLOCKS.G.range : 0);
    if (enemy && (ship.guns.length || ship.launchers.length)) {
      ship.target = enemy;
      ship.input.fwd = 0;
      const diff = G.angDiff(ship.angle, Math.atan2(enemy.x - ship.x, -(enemy.y - ship.y)));
      ship.input.turn = G.clamp(diff * 3, -1, 1);
    }
    return;
  }

  if (ship.order === 'assault') {
    const enemy = G.nearestEnemy(ship, 3000);
    if (enemy) { engage(ship, enemy, 180 + ship.radius); return; }
    followFlagship(ship, st);
    return;
  }

  if (ship.order === 'sell') {
    if (ship.cargo > 0.5) { deliverCargo(ship, st); return; }
    ship.order = 'auto';
  }

  const isFighter = ship.cat === 'attacker' || ship.cat === 'interceptor'
    || ship.cat === 'tank' || ship.cat === 'missile' || ship.cat === 'bomber';

  if (ship.cat === 'carrier') {
    const enemy = G.nearestEnemy(ship, 1100);
    if (enemy) {
      ship.target = enemy;
      const d = Math.hypot(enemy.x - ship.x, enemy.y - ship.y);
      if (d < 400) { seek(ship, ship.x * 2 - enemy.x, ship.y * 2 - enemy.y, 0); }
    } else followFlagship(ship, st);
    return;
  }

  if (isFighter) {
    const enemy = G.nearestEnemy(ship, 1400);
    if (enemy) { engage(ship, enemy, 180 + ship.radius); return; }
    followFlagship(ship, st);
    return;
  }

  if (ship.salvors.length) {
    const enemy = G.nearestEnemy(ship, 450);
    if (enemy && ship.cargo < ship.cap) {
      const flagship = st.controlled;
      seek(ship, flagship ? flagship.x : st.station.x, flagship ? flagship.y : st.station.y, 80);
      return;
    }
    if (ship.cargo >= ship.cap * 0.98) { deliverCargo(ship, st); return; }
    const deb = nearestDebris(ship, 1900);
    if (deb) { seek(ship, deb.x, deb.y, 10); return; }
    followFlagship(ship, st);
    return;
  }

  if (ship.order === 'salvage') {
    const deb = nearestDebris(ship, 2400);
    if (deb) { seek(ship, deb.x, deb.y, 30); return; }
  }
  followFlagship(ship, st);
};

G.updatePirate = (ship, dt) => {
  generalBuff(ship);
  const enemy = G.nearestEnemy(ship, 4000);
  if (enemy) {
    engage(ship, enemy, 160 + ship.radius);
  } else {
    ship.input.fwd = 0;
  }
};
