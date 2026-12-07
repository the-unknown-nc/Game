'use strict';
window.G = window.G || {};

G.FIGHTER_CATS = ['attacker', 'interceptor', 'tank', 'missile', 'bomber'];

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
    if (d.dead || d.value <= 0.5 || d.size > ship.grip) continue;
    const dd = Math.hypot(d.x - ship.x, d.y - ship.y);
    if (dd < bd) { bd = dd; best = d; }
  }
  return best;
}

function factionOf(ship) {
  return (G.state.factions || []).find((f) => f.id === ship.faction) || null;
}

function flagshipOf(ship, st) {
  if (ship.faction === 'player') return st.controlled;
  let best = null, bd = Infinity;
  for (const s of st.ships) {
    if (!s.alive || s.faction !== ship.faction || s.kind !== 'base') continue;
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d < bd) { bd = d; best = s; }
  }
  if (best) return best;
  bd = Infinity;
  for (const s of st.ships) {
    if (!s.alive || s.faction !== ship.faction || s.kind === 'base' || s.cat === 'drone') continue;
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d < bd) { bd = d; best = s; }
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
  const flagship = flagshipOf(ship, st);
  const fx = flagship ? flagship.x : st.station.x;
  const fy = flagship ? flagship.y : st.station.y;
  const slot = ship.fleetSlot || (ship.faction === 'player' ? 0 : 1);
  const off = st.fleetOffsets[slot % st.fleetOffsets.length];
  seek(ship, fx + off.x, fy + off.y, 40);
}

function deliverCargo(ship, st) {
  let sp = null;
  if (ship.faction === 'player') {
    let needBase = null;
    for (const s of st.ships) {
      if (!s.alive || s.faction !== 'player' || s.kind !== 'base') continue;
      if (s.ammo < s.ammoMax * 0.9 && Math.hypot(s.x - ship.x, s.y - ship.y) < 3500) { needBase = s; break; }
    }
    sp = needBase || ship.sellPoint();
  } else {
    const fac = factionOf(ship);
    for (const s of st.ships) {
      if (!s.alive || s.faction !== ship.faction || s.kind !== 'base') continue;
      if (Math.hypot(s.x - ship.x, s.y - ship.y) < 3500) { sp = s; break; }
    }
    if (!sp) sp = { x: fac ? fac.home.x : st.station.x, y: fac ? fac.home.y : st.station.y, home: true };
  }
  const d = seek(ship, sp.x, sp.y, 100);
  if (d < 160) {
    if (sp.home) {
      const fac = factionOf(ship);
      if (fac) fac.credits += Math.round(ship.cargo);
    } else if (ship.faction === 'player') {
      st.credits += Math.round(ship.cargo);
    } else {
      const fac = factionOf(ship);
      if (fac) fac.credits += Math.round(ship.cargo);
    }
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
    if (ship.mission) { seek(ship, ship.mission.x, ship.mission.y, 120); return; }
    followFlagship(ship, st);
    return;
  }

  if (ship.order === 'sell') {
    if (ship.cargo > 0.5) { deliverCargo(ship, st); return; }
    ship.order = 'auto';
  }

  if (ship.cat === 'carrier') {
    const enemy = G.nearestEnemy(ship, 1100);
    if (enemy) {
      ship.target = enemy;
      const d = Math.hypot(enemy.x - ship.x, enemy.y - ship.y);
      if (d < 400) { seek(ship, ship.x * 2 - enemy.x, ship.y * 2 - enemy.y, 0); }
    } else followFlagship(ship, st);
    return;
  }

  if (G.FIGHTER_CATS.includes(ship.cat)) {
    const enemy = G.nearestEnemy(ship, 1400);
    if (enemy) { engage(ship, enemy, 180 + ship.radius); return; }
    if (ship.mission) {
      const d = seek(ship, ship.mission.x, ship.mission.y, 140);
      if (d < 220) ship.mission = null;
      return;
    }
    if (ship.faction !== 'player') {
      const home = flagshipOf(ship, st);
      if (home) {
        const d = Math.hypot(ship.x - home.x, ship.y - home.y);
        if (d > 700) { seek(ship, home.x, home.y, 250); return; }
      }
    }
    followFlagship(ship, st);
    return;
  }

  if (ship.salvors.length) {
    const enemy = G.nearestEnemy(ship, 450);
    if (enemy && ship.cargo < ship.cap) {
      const home = flagshipOf(ship, st);
      seek(ship, home ? home.x : st.station.x, home ? home.y : st.station.y, 80);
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
