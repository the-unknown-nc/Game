'use strict';
window.G = window.G || {};

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const mmCanvas = document.getElementById('minimap');
const mmCtx = mmCanvas.getContext('2d');

let W = window.innerWidth, H = window.innerHeight;
function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

G.START_CREDITS = 2000000;

G.state = {
  ships: [],
  debris: [],
  bullets: [],
  parts: [],
  stars: [],
  credits: G.START_CREDITS,
  station: { x: 3000, y: 3000, r: 90 },
  world: 6000,
  time: 0,
  pirateTimer: 45,
  debrisTimer: 0,
  controlled: null,
  paused: false,
  over: false,
  fleetOffsets: [
    { x: 90, y: 70 }, { x: -90, y: 70 }, { x: 0, y: 130 },
    { x: 140, y: -60 }, { x: -140, y: -60 },
  ],
  cam: { x: 3000, y: 3000 },
};

const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP') G.state.paused = !G.state.paused;
  if (e.code === 'KeyX') cycleControl();
  if (e.code === 'KeyE') {
    const st = G.state;
    if (G.shopOpen()) G.closeShop();
    else {
      const ship = st.controlled;
      if (ship && Math.hypot(ship.x - st.station.x, ship.y - st.station.y) < st.station.r + 140) G.openShop();
    }
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

function cycleControl() {
  const st = G.state;
  const fleet = st.ships.filter((s) => s.alive && s.faction === 'player');
  if (!fleet.length) return;
  const idx = fleet.indexOf(st.controlled);
  st.controlled = fleet[(idx + 1) % fleet.length];
}

function makeStars() {
  for (let i = 0; i < 260; i++) {
    G.state.stars.push({
      x: G.rand(0, W), y: G.rand(0, H),
      r: G.rand(0.4, 1.6),
      a: G.rand(0.15, 0.7),
      layer: Math.random() < 0.5 ? 0.35 : 0.65,
    });
  }
}

function spawnPlayerShip() {
  const st = G.state;
  const s = new G.Ship('sal1', 'player', st.station.x, st.station.y + 200, -Math.PI / 2);
  st.ships.push(s);
  st.controlled = s;
  return s;
}

function spawnDebrisField() {
  const st = G.state;
  for (let i = 0; i < 70; i++) {
    const a = G.rand(0, G.TAU), d = G.rand(300, 2600);
    const size = Math.random() < 0.55 ? 1 : Math.random() < 0.75 ? 2 : 3;
    const value = size === 1 ? G.rand(8, 14) : size === 2 ? G.rand(24, 34) : G.rand(55, 70);
    const sp = G.rand(0, 12);
    G.spawnDebris(
      st.station.x + Math.cos(a) * d, st.station.y + Math.sin(a) * d,
      Math.cos(a) * sp, Math.sin(a) * sp, size, value
    );
  }
}

function spawnPirate() {
  const st = G.state;
  const target = st.controlled;
  const a = G.rand(0, G.TAU);
  const d = G.rand(900, 1300);
  const key = st.time > 240 && Math.random() < 0.4 ? 'pirate2' : 'pirate1';
  const p = new G.Ship(key, 'pirate',
    (target ? target.x : st.station.x) + Math.cos(a) * d,
    (target ? target.y : st.station.y) + Math.sin(a) * d);
  st.ships.push(p);
  G.burst(p.x, p.y, '#ff5c5c', 20);
}

G.spawnPlayerShip = spawnPlayerShip;

function update(dt) {
  const st = G.state;
  st.time += dt;

  const ship = st.controlled;
  if (ship && ship.alive && !G.shopOpen()) {
    ship.input.fwd = (keys.KeyW || keys.KeyZ || keys.ArrowUp) ? 1 : 0;
    ship.input.turn =
      ((keys.KeyA || keys.KeyQ || keys.ArrowLeft) ? -1 : 0) +
      ((keys.KeyD || keys.ArrowRight) ? 1 : 0);
  } else if (ship) {
    ship.input.fwd = 0; ship.input.turn = 0;
  }

  for (const s of st.ships) {
    if (!s.alive) continue;
    s.controlled = s === st.controlled;
    if (s.faction === 'player' && s !== st.controlled) G.updateBot(s, dt);
    else if (s.faction === 'pirate') G.updatePirate(s, dt);
    else if (s === st.controlled && s.guns.length) {
      s.target = G.nearestEnemy(s, G.BLOCKS.G.range);
    }
    s.physics(dt);
    s.fire(dt);
    s.salvage(dt);

    const cdx = s.x - st.world / 2, cdy = s.y - st.world / 2;
    const cd = Math.hypot(cdx, cdy);
    if (cd > 2700) {
      s.vx -= (cdx / cd) * 60 * dt;
      s.vy -= (cdy / cd) * 60 * dt;
    }
  }

  const dead = st.ships.filter((s) => !s.alive);
  for (const d of dead) {
    if (d === st.controlled) {
      st.over = true;
      st.controlled = null;
      document.getElementById('go-text').textContent =
        'Ton cœur de vaisseau a explosé. Ta flotte continue le travail en attendant ton retour.';
      document.getElementById('gameover').classList.remove('hidden');
    }
  }
  st.ships = st.ships.filter((s) => s.alive);

  G.updateEntities(dt);

  st.debrisTimer -= dt;
  if (st.debrisTimer <= 0 && st.debris.length < 80) {
    st.debrisTimer = 3;
    const a = G.rand(0, G.TAU), d = G.rand(400, 2400);
    const size = Math.random() < 0.6 ? 1 : Math.random() < 0.7 ? 2 : 3;
    const value = size === 1 ? G.rand(8, 14) : size === 2 ? G.rand(24, 34) : G.rand(55, 70);
    G.spawnDebris(
      st.station.x + Math.cos(a) * d, st.station.y + Math.sin(a) * d,
      0, 0, size, value
    );
  }

  st.pirateTimer -= dt;
  const pirates = st.ships.filter((s) => s.faction === 'pirate').length;
  if (st.pirateTimer <= 0) {
    if (pirates < 3) spawnPirate();
    st.pirateTimer = G.rand(24, 36);
  }

  if (ship && ship.alive) {
    st.cam.x = G.lerp(st.cam.x, ship.x, 1 - Math.pow(0.001, dt));
    st.cam.y = G.lerp(st.cam.y, ship.y, 1 - Math.pow(0.001, dt));
  }

  G.uiTimer = (G.uiTimer || 0) - dt;
  if (G.uiTimer <= 0) {
    G.uiTimer = 0.2;
    G.refreshHUD();
    if (G.shopOpen()) G.renderShop();
  }
}

function draw() {
  const st = G.state;
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, W, H);

  for (const s2 of st.stars) {
    const sx = ((s2.x - st.cam.x * s2.layer) % W + W) % W;
    const sy = ((s2.y - st.cam.y * s2.layer) % H + H) % H;
    ctx.globalAlpha = s2.a;
    ctx.fillStyle = '#cfd8e3';
    ctx.fillRect(sx, sy, s2.r, s2.r);
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(W / 2 - st.cam.x, H / 2 - st.cam.y);

  drawStation();

  for (const d of st.debris) drawDebris(d);

  for (const s of st.ships) if (s.alive) s.draw(ctx);

  ctx.strokeStyle = '#ffdf6b';
  ctx.lineWidth = 2;
  for (const b of st.bullets) {
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
    ctx.stroke();
  }

  for (const p of st.parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  G.drawMinimap(mmCtx);
}

function drawStation() {
  const st = G.state;
  const { x, y, r } = st.station;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(st.time * 0.05);
  ctx.strokeStyle = '#ffd54a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * G.TAU;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 213, 74, 0.08)';
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd54a';
  ctx.font = '13px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('🛰 STATION', x, y + r + 20);
  ctx.textAlign = 'left';
}

function drawDebris(d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.ang);
  const shade = ['#7d8ea6', '#9aa8bc', '#b7c3d4'][d.size - 1];
  ctx.fillStyle = shade;
  ctx.beginPath();
  const n = 5 + (Math.floor(d.seed) % 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * G.TAU;
    const rr = d.r * (0.75 + 0.25 * Math.sin(d.seed * 3 + i * 2.7));
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

let last = performance.now();
function loop(t) {
  const dt = Math.min(0.033, (t - last) / 1000);
  last = t;
  if (!G.state.paused && !G.state.over) update(dt);
  draw();
  requestAnimationFrame(loop);
}

document.getElementById('btn-respawn').addEventListener('click', () => {
  const st = G.state;
  st.over = false;
  document.getElementById('gameover').classList.add('hidden');
  spawnPlayerShip();
  st.cam.x = st.controlled.x;
  st.cam.y = st.controlled.y;
});

makeStars();
spawnPlayerShip();
spawnDebrisField();
G.refreshHUD();
requestAnimationFrame(loop);
