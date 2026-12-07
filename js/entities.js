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

G.spawnBullet = (ship, x, y, angle) => {
  G.state.bullets.push({
    x, y,
    vx: Math.cos(angle) * 520 + ship.vx,
    vy: Math.sin(angle) * 520 + ship.vy,
    dmg: G.BLOCKS.G.dmg,
    dirX: Math.cos(angle), dirY: Math.sin(angle),
    faction: ship.faction,
    life: 1.1,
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
      if (s.hitAt(b.x, b.y, b.dmg, b.dirX, b.dirY)) {
        b.life = 0;
        G.burst(b.x, b.y, '#ff8c42', 3);
        break;
      }
    }
  }
  st.bullets = st.bullets.filter((b) => b.life > 0);

  for (const p of st.parts) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 1 - 2 * dt; p.vy *= 1 - 2 * dt;
    p.life -= dt;
  }
  st.parts = st.parts.filter((p) => p.life > 0);
};
