'use strict';
window.G = window.G || {};

G.spawnDebris = (x, y, vx, vy, size, value) => {
  G.state.debris.push({
    x, y, vx, vy, size, value,
    r: 5 + size * 4,
    ang: G.rand(0, G.TAU),
    spin: G.rand(-1.5, 1.5),
    seed: Math.random() * 100,
    dead: false,
  });
};

G.spawnChunk = (x, y, def) => {
  const a = G.rand(0, G.TAU), sp = G.rand(20, 70);
  const value = def.mass * G.rand(2, 4) + 2;
  G.spawnDebris(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1, value);
};

G.spawnBullet = (ship, x, y, angle, dmg) => {
  G.state.bullets.push({
    x, y,
    vx: Math.cos(angle) * 520 + ship.vx,
    vy: Math.sin(angle) * 520 + ship.vy,
    dmg: dmg || G.BLOCKS.G.dmg,
    dirX: Math.cos(angle), dirY: Math.sin(angle),
    faction: ship.faction,
    life: 1.1,
  });
};

G.spawnMissile = (ship, x, y, target, dmg) => {
  const a = ship.angle + G.rand(-0.4, 0.4);
  G.state.missiles.push({
    x, y,
    vx: Math.cos(a) * 160 + ship.vx,
    vy: Math.sin(a) * 160 + ship.vy,
    target, dmg, faction: ship.faction,
    life: 5, trail: 0,
  });
};

G.burst = (x, y, color, n) => {
  for (let i = 0; i < n; i++) {
    const a = G.rand(0, G.TAU), sp = G.rand(20, 160);
    G.state.parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: G.rand(0.3, 0.9), maxLife: 0.9, color,
    });
  }
};

function damageShipAt(s, x, y, dmg, dirX, dirY) {
  if (s.hitAt(x, y, dmg, dirX, dirY)) {
    G.burst(x, y, '#ff8c42', 3);
    return true;
  }
  return false;
}

G.updateEntities = (dt) => {
  const st = G.state;

  for (const d of st.debris) {
    d.x += d.vx * dt; d.y += d.vy * dt;
    d.vx *= 1 - 0.1 * dt; d.vy *= 1 - 0.1 * dt;
    d.ang += d.spin * dt;
    if (d.dead) d.value = 0;
  }
  st.debris = st.debris.filter((d) => !d.dead && d.value > 0.5);

  for (const b of st.bullets) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.life -= dt;
    for (const s of st.ships) {
      if (!s.alive || s.faction === b.faction) continue;
      const dd = Math.hypot(b.x - s.x, b.y - s.y);
      if (dd > s.radius) continue;
      if (damageShipAt(s, b.x, b.y, b.dmg, b.dirX, b.dirY)) {
        b.life = 0;
        break;
      }
    }
    if (b.life > 0) {
      for (const r of st.relays) {
        if (r.faction === b.faction) continue;
        if (Math.hypot(b.x - r.x, b.y - r.y) < 12) {
          r.hp -= b.dmg;
          b.life = 0;
          G.burst(b.x, b.y, '#2dd4bf', 4);
          break;
        }
      }
    }
  }
  st.bullets = st.bullets.filter((b) => b.life > 0);
  st.relays = st.relays.filter((r) => r.hp > 0 && r.owner.alive);

  for (const m of st.missiles) {
    m.life -= dt;
    const t = m.target;
    if (t && t.alive) {
      const desired = Math.atan2(t.y - m.y, t.x - m.x);
      const cur = Math.atan2(m.vy, m.vx);
      const na = cur + G.clamp(G.angDiff(cur, desired), -3.2 * dt, 3.2 * dt);
      const sp = Math.min(460, Math.hypot(m.vx, m.vy) + 380 * dt);
      m.vx = Math.cos(na) * sp; m.vy = Math.sin(na) * sp;
      m.dirX = Math.cos(na); m.dirY = Math.sin(na);
    }
    m.x += m.vx * dt; m.y += m.vy * dt;
    m.trail -= dt;
    if (m.trail <= 0) { m.trail = 0.04; G.burst(m.x, m.y, '#c084fc', 1); }
    for (const s of st.ships) {
      if (!s.alive || s.faction === m.faction) continue;
      if (Math.hypot(m.x - s.x, m.y - s.y) < s.radius + 4) {
        damageShipAt(s, m.x, m.y, m.dmg, m.dirX, m.dirY);
        G.burst(m.x, m.y, '#c084fc', 14);
        m.life = 0;
        break;
      }
    }
  }
  st.missiles = st.missiles.filter((m) => m.life > 0);

  for (const p of st.parts) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 1 - 2 * dt; p.vy *= 1 - 2 * dt;
    p.life -= dt;
  }
  st.parts = st.parts.filter((p) => p.life > 0);

  G.collide(dt);
};

G.collide = (dt) => {
  const st = G.state;
  const ships = st.ships.filter((s) => s.alive);

  for (let i = 0; i < ships.length; i++) {
    const a = ships[i];
    for (let j = i + 1; j < ships.length; j++) {
      const b = ships[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = a.radius * 0.9 + b.radius * 0.9;
      if (d > minD || d < 0.01) continue;
      const nx = dx / d, ny = dy / d;
      const ma = a.kind === 'base' ? a.mass * 200 : a.mass;
      const mb = b.kind === 'base' ? b.mass * 200 : b.mass;
      const total = ma + mb;
      const overlap = minD - d;
      a.x -= nx * overlap * (mb / total);
      a.y -= ny * overlap * (mb / total);
      b.x += nx * overlap * (ma / total);
      b.y += ny * overlap * (ma / total);
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const imp = (-vn * 1.3) / total;
        if (a.kind !== 'base') { a.vx -= imp * mb * nx; a.vy -= imp * mb * ny; }
        if (b.kind !== 'base') { b.vx += imp * ma * nx; b.vy += imp * ma * ny; }
        const impact = -vn;
        if (impact > 150) {
          const dmg = (impact - 150) * 0.12;
          damageShipAt(a, b.x - nx * b.radius, b.y - ny * b.radius, dmg, nx, ny);
          damageShipAt(b, a.x + nx * a.radius, a.y + ny * a.radius, dmg, -nx, -ny);
          G.burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#ff8c42', 8);
        }
      }
    }
  }

  for (const s of ships) {
    if (s.kind === 'base') continue;
    for (const d of st.debris) {
      const dx = d.x - s.x, dy = d.y - s.y;
      const dd = Math.hypot(dx, dy);
      const minD = s.radius * 0.85 + d.r;
      if (dd < minD && dd > 0.01) {
        const nx = dx / dd, ny = dy / dd;
        d.x = s.x + nx * minD;
        d.y = s.y + ny * minD;
        const vn = d.vx * nx + d.vy * ny - (s.vx * nx + s.vy * ny);
        d.vx += nx * Math.abs(vn) * 0.5 + nx * 20 * dt;
        d.vy += ny * Math.abs(vn) * 0.5 + ny * 20 * dt;
      }
    }
  }
};
