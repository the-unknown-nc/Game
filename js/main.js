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
  missiles: [],
  relays: [],
  parts: [],
  stars: [],
  credits: G.START_CREDITS,
  station: { x: 3000, y: 3000, r: 90 },
  world: 6000,
  time: 0,
  wave: 1,
  pirateTimer: 45,
  peaceTimer: 0,
  controlled: null,
  paused: false,
  over: false,
  selected: new Set(),
  buildMode: null,
  placingBase: false,
  mx: 0, my: 0,
  fleetOffsets: [
    { x: 90, y: 70 }, { x: -90, y: 70 }, { x: 0, y: 130 },
    { x: 140, y: -60 }, { x: -140, y: -60 },
  ],
  cam: { x: 3000, y: 3000 },
};

const keys = {};

window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  const st = G.state;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyP') st.paused = !st.paused;
  if (e.code === 'KeyX') cycleControl();
  if (e.code === 'Escape') {
    if (st.placingBase) { st.credits += G.BASE_DEF.cost; st.placingBase = false; }
    st.buildMode = null;
    G.clearSelection();
  }
  if (e.code === 'KeyB') {
    const base = nearestOwnBase();
    if (base && Math.hypot(st.controlled.x - base.x, st.controlled.y - base.y) < 900) {
      st.buildMode = st.buildMode ? null : 'W';
    }
  }
  if (e.code === 'KeyE') {
    if (G.shopOpen()) G.closeShop();
    else {
      const ship = st.controlled;
      if (ship && Math.hypot(ship.x - st.station.x, ship.y - st.station.y) < st.station.r + 140) G.openShop();
    }
  }
  if (e.shiftKey && /^Digit[123]$/.test(e.code)) {
    G.assignGroup(Number(e.code.slice(5)));
  } else if (/^Digit[123]$/.test(e.code)) {
    G.selectGroup(Number(e.code.slice(5)));
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  G.state.mx = e.clientX - r.left;
  G.state.my = e.clientY - r.top;
});
canvas.addEventListener('mousedown', (e) => {
  const st = G.state;
  const wx = st.mx - W / 2 + st.cam.x;
  const wy = st.my - H / 2 + st.cam.y;

  if (st.placingBase) {
    if (Math.hypot(wx - st.station.x, wy - st.station.y) < 1200) return;
    const base = new G.Ship('basecore', 'player', wx, wy, 0);
    st.ships.push(base);
    st.placingBase = false;
    st.buildMode = 'W';
    G.burst(wx, wy, '#4ade80', 30);
    return;
  }
  if (st.buildMode) {
    const base = nearestOwnBase();
    if (!base) return;
    placeOrRemove(base, wx, wy, e.button === 2);
    return;
  }
  for (const s of st.ships) {
    if (!s.alive || s.faction !== 'player' || s.kind === 'base' || s.cat === 'drone') continue;
    if (Math.hypot(s.x - wx, s.y - wy) < s.radius + 12) {
      if (e.shiftKey) st.selected.add(s);
      else if (st.selected.has(s)) st.selected.delete(s);
      else st.selected.add(s);
      G.refreshHUD();
      return;
    }
  }
  if (!e.shiftKey) G.clearSelection();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function nearestOwnBase() {
  const st = G.state;
  let best = null, bd = Infinity;
  for (const s of st.ships) {
    if (!s.alive || s.faction !== 'player' || s.kind !== 'base') continue;
    const d = Math.hypot(s.x - (st.controlled ? st.controlled.x : st.cam.x), s.y - (st.controlled ? st.controlled.y : st.cam.y));
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function placeOrRemove(base, wx, wy, remove) {
  const st = G.state;
  const dx = wx - base.x, dy = wy - base.y;
  const c = Math.cos(-base.angle), s = Math.sin(-base.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const gx = Math.floor(lx / base.cell + base.comGx);
  const gy = Math.floor(ly / base.cell + base.comGy);
  const coreDist = Math.hypot(gx - (base.comGx - 0.5), gy - (base.comGy - 0.5));
  if (coreDist > 14) return;
  const key = gx + ',' + gy;
  if (remove) {
    const b = base.blocks.get(key);
    if (!b || b.t === 'C') return;
    st.credits += Math.round(G.BUILD_PIECES[b.t].price / 2);
    base.blocks.delete(key);
    base.recompute();
    return;
  }
  const piece = st.buildMode;
  if (!piece || base.blocks.has(key)) return;
  const price = G.BUILD_PIECES[piece].price;
  if (st.credits < price) return;
  st.credits -= price;
  base.blocks.set(key, { t: piece, hp: G.BLOCKS[piece].hp });
  base.recompute();
  G.burst(base.x + lx, base.y + ly, G.BLOCK_COLORS[piece], 5);
}

function cycleControl() {
  const st = G.state;
  const fleet = st.ships.filter((s) => s.alive && s.faction === 'player' && s.kind !== 'base' && s.cat !== 'drone');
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
  const s = new G.Ship('salvager1', 'player', st.station.x, st.station.y + 200, -Math.PI / 2);
  st.ships.push(s);
  st.controlled = s;
  return s;
}

function spawnDebrisField() {
  const st = G.state;
  for (let i = 0; i < 70; i++) {
    const a = G.rand(0, G.TAU), d = G.rand(300, 2600);
    const size = 1 + Math.floor(Math.pow(Math.random(), 1.7) * 6);
    const value = size * G.rand(9, 13);
    const sp = G.rand(0, 12);
    G.spawnDebris(
      st.station.x + Math.cos(a) * d, st.station.y + Math.sin(a) * d,
      Math.cos(a) * sp, Math.sin(a) * sp, size, value
    );
  }
}

function spawnPirateWave() {
  const st = G.state;
  const n = 2 + Math.min(6, st.wave);
  const tier = Math.min(12, 1 + Math.floor(st.wave / 2));
  const target = st.controlled;
  for (let i = 0; i < n; i++) {
    const cat = G.PIRATE_CATS[G.randInt(0, G.PIRATE_CATS.length - 1)];
    const key = cat + Math.max(1, tier + G.randInt(-1, 0));
    const a = G.rand(0, G.TAU), d = G.rand(900, 1400);
    const p = new G.Ship(key, 'pirate',
      (target ? target.x : st.station.x) + Math.cos(a) * d,
      (target ? target.y : st.station.y) + Math.sin(a) * d);
    st.ships.push(p);
    G.burst(p.x, p.y, '#ff5c5c', 15);
  }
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

  let gameoverNow = false;
  for (const s of st.ships) {
    if (!s.alive) continue;
    s.controlled = s === st.controlled;
    s.selected = st.selected.has(s);
    if (s.faction === 'player' && s !== st.controlled && s.kind !== 'base') G.updateBot(s, dt);
    else if (s.faction === 'pirate') G.updatePirate(s, dt);
    else if (s === st.controlled && (s.guns.length || s.launchers.length)) {
      s.target = G.nearestEnemy(s, Math.max(G.BLOCKS.G.range, G.BLOCKS.M.range));
    }
    s.systems(dt);
    s.physics(dt);
    s.fire(dt);
    s.salvage(dt);

    const cdx = s.x - st.world / 2, cdy = s.y - st.world / 2;
    const cd = Math.hypot(cdx, cdy);
    if (cd > 2700 && s.kind !== 'base') {
      s.vx -= (cdx / cd) * 60 * dt;
      s.vy -= (cdy / cd) * 60 * dt;
    }
    if (!s.alive && s === st.controlled) gameoverNow = true;
  }

  const dead = st.ships.filter((s) => !s.alive);
  for (const d of dead) {
    if (d === st.controlled) {
      st.controlled = null;
      gameoverNow = true;
    }
    st.selected.delete(d);
  }
  st.ships = st.ships.filter((s) => s.alive);

  if (gameoverNow && !st.over) {
    const fleetLeft = st.ships.some((s) => s.faction === 'player' && s.kind !== 'base');
    const baseLeft = st.ships.some((s) => s.faction === 'player' && s.kind === 'base');
    const canRebuy = st.credits >= 120;
    document.getElementById('go-text').textContent = fleetLeft || baseLeft || canRebuy
      ? 'Ton cœur de vaisseau a explosé. Ta flotte continue le travail en attendant ton retour.'
      : 'Ta flotte est anéantie et tes crédits sont épuisés. Le secteur est perdu.';
    st.over = true;
    document.getElementById('gameover').classList.remove('hidden');
  }

  G.updateEntities(dt);

  st.debrisTimer = (st.debrisTimer || 0) - dt;
  if (st.debrisTimer <= 0 && st.debris.length < 90) {
    st.debrisTimer = 3;
    const a = G.rand(0, G.TAU), d = G.rand(400, 2400);
    const size = 1 + Math.floor(Math.pow(Math.random(), 1.7) * 6);
    G.spawnDebris(
      st.station.x + Math.cos(a) * d, st.station.y + Math.sin(a) * d,
      0, 0, size, size * G.rand(9, 13)
    );
  }

  const pirates = st.ships.filter((s) => s.faction === 'pirate').length;
  if (pirates === 0) {
    st.peaceTimer = Math.max(0, st.pirateTimer);
    st.pirateTimer -= dt;
    if (st.pirateTimer <= 0) {
      spawnPirateWave();
      st.wave++;
      st.pirateTimer = G.rand(40, 55);
    }
  } else {
    st.peaceTimer = 0;
    st.pirateTimer = Math.max(st.pirateTimer, 40);
  }

  if (ship && ship.alive) {
    st.cam.x = G.lerp(st.cam.x, ship.x, 1 - Math.pow(0.001, dt));
    st.cam.y = G.lerp(st.cam.y, ship.y, 1 - Math.pow(0.001, dt));
  }

  G.uiTimer = (G.uiTimer || 0) - dt;
  if (G.uiTimer <= 0) {
    G.uiTimer = 0.2;
    G.refreshHUD();
    document.getElementById('tb-repair').textContent = '🔧 Réparer (' + G.repairCostPreview() + ' cr)';
    document.getElementById('buildbar').classList.toggle('hidden', !st.buildMode);
    if (G.shopOpen()) G.renderShop(st.shopCat || 'salvager');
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
  drawRelays();

  for (const d of st.debris) drawDebris(d);

  for (const s of st.ships) {
    if (!s.alive) continue;
    if (s.faction === 'pirate' && !G.isDetected(s)) continue;
    s.draw(ctx);
  }

  ctx.strokeStyle = '#ffdf6b';
  ctx.lineWidth = 2;
  for (const b of st.bullets) {
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - b.vx * 0.02, b.y - b.vy * 0.02);
    ctx.stroke();
  }
  ctx.fillStyle = '#c084fc';
  for (const m of st.missiles) {
    ctx.beginPath();
    ctx.arc(m.x, m.y, 3, 0, G.TAU);
    ctx.fill();
  }

  for (const p of st.parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;

  drawBuildOverlay();
  ctx.restore();

  G.drawMinimap(mmCtx);
}

function drawRelays() {
  const st = G.state;
  for (const r of st.relays) {
    if (r.faction !== 'player') continue;
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.scan, 0, G.TAU);
    ctx.stroke();
    ctx.fillStyle = '#2dd4bf';
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(G.state.time * 0.8);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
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
  const shade = ['#7d8ea6', '#9aa8bc', '#b7c3d4'][Math.min(2, d.size - 1)];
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

function drawBuildOverlay() {
  const st = G.state;
  if (st.placingBase) {
    const wx = st.mx - W / 2 + st.cam.x;
    const wy = st.my - H / 2 + st.cam.y;
    const ok = Math.hypot(wx - st.station.x, wy - st.station.y) >= 1200;
    ctx.strokeStyle = ok ? 'rgba(74, 222, 128, 0.8)' : 'rgba(255, 92, 92, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx, wy, 60, 0, G.TAU);
    ctx.stroke();
    ctx.fillStyle = ok ? '#4ade80' : '#ff5c5c';
    ctx.font = '13px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(ok ? 'Clic : placer la forteresse (Échap : annuler)' : 'Trop près de la station', wx, wy - 75);
    ctx.textAlign = 'left';
    return;
  }
  if (!st.buildMode) return;
  const base = nearestOwnBase();
  if (!base) { st.buildMode = null; return; }
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.15)';
  ctx.lineWidth = 1;
  const R = 14 * base.cell;
  ctx.beginPath();
  ctx.arc(base.x, base.y, R, 0, G.TAU);
  ctx.stroke();

  const wx = st.mx - W / 2 + st.cam.x;
  const wy = st.my - H / 2 + st.cam.y;
  const dx = wx - base.x, dy = wy - base.y;
  const c = Math.cos(-base.angle), s = Math.sin(-base.angle);
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const gx = Math.floor(lx / base.cell + base.comGx);
  const gy = Math.floor(ly / base.cell + base.comGy);
  const lp = base.blockLocal(gx, gy);
  const ca = Math.cos(base.angle), sa = Math.sin(base.angle);
  const cellX = base.x + lp.x * ca - lp.y * sa;
  const cellY = base.y + lp.x * sa + lp.y * ca;
  const occupied = base.blocks.has(gx + ',' + gy);
  ctx.fillStyle = occupied ? 'rgba(255, 92, 92, 0.4)' : G.BLOCK_COLORS[st.buildMode];
  ctx.globalAlpha = 0.55;
  ctx.fillRect(cellX - base.cell / 2, cellY - base.cell / 2, base.cell, base.cell);
  ctx.globalAlpha = 1;
}

document.getElementById('btn-respawn').addEventListener('click', () => {
  const st = G.state;
  st.over = false;
  document.getElementById('gameover').classList.add('hidden');
  spawnPlayerShip();
  st.cam.x = st.controlled.x;
  st.cam.y = st.controlled.y;
});

function wireTopbar() {
  const st = G.state;
  document.getElementById('tb-all').onclick = () => G.selectAll();
  document.getElementById('tb-deselect').onclick = () => G.clearSelection();
  document.getElementById('tb-sell').onclick = () => G.sellSelection();
  document.getElementById('tb-repair').onclick = () => G.repairSelection();
  document.getElementById('tb-follow').onclick = () => G.setOrder('auto');
  document.getElementById('tb-hold').onclick = () => G.setOrder('hold');
  document.getElementById('tb-salv').onclick = () => G.setOrder('salvage');
  document.getElementById('tb-assault').onclick = () => G.setOrder('assault');
  document.getElementById('tb-build').onclick = () => {
    const base = nearestOwnBase();
    if (base) st.buildMode = st.buildMode ? null : 'W';
  };
  document.querySelectorAll('[data-piece]').forEach((b) => {
    b.onclick = () => { st.buildMode = b.dataset.piece; };
  });
  document.querySelectorAll('[data-group]').forEach((b) => {
    b.onclick = (e) => {
      const g = Number(b.dataset.group);
      if (e.shiftKey) G.assignGroup(g); else G.selectGroup(g);
    };
  });
}

makeStars();
spawnPlayerShip();
spawnDebrisField();
wireTopbar();
G.refreshHUD();
let last = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
  last = ts;
  if (!G.state.paused && !G.state.over) update(dt);
  draw();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
