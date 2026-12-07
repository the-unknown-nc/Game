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
  world: 12000,
  time: 0,
  factions: [],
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
  if (e.code === 'KeyV') G.sellSelection();
  if (e.code === 'KeyR') G.repairSelection();
  if (e.code === 'KeyT') G.setOrder('hold');
  if (e.code === 'KeyL') G.setOrder('auto');
  if (e.code === 'KeyO') G.setOrder('assault');
  if (e.code === 'KeyY') G.setOrder('salvage');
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
      else if (st.selected.has(s)) G.controlShip(s);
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

function spawnFactions() {
  const st = G.state;
  const defs = [
    { id: 'crimson', color: '#ff5c5c', ang: 0.4 },
    { id: 'cobalt', color: '#818cf8', ang: Math.PI + 0.7 },
  ];
  for (const d of defs) {
    const home = {
      x: st.station.x + Math.cos(d.ang) * 4200,
      y: st.station.y + Math.sin(d.ang) * 4200,
    };
    const fac = {
      id: d.id, color: d.color, home,
      credits: 4000, bought: 0,
      buyTimer: G.rand(4, 9),
      attackTimer: G.rand(75, 120),
      defeated: false,
    };
    st.factions.push(fac);
    const base = new G.Ship('basecore', d.id, home.x, home.y, 0);
    const R = 4;
    for (let gx = -R; gx <= R; gx++) for (let gy = -R; gy <= R; gy++) {
      if (Math.abs(gx) !== R && Math.abs(gy) !== R) continue;
      base.blocks.set(gx + ',' + gy, { t: 'W', hp: G.BLOCKS.W.hp });
    }
    base.blocks.set('-2,-5', { t: 'U', hp: G.BLOCKS.U.hp });
    base.blocks.set('2,-5', { t: 'U', hp: G.BLOCKS.U.hp });
    base.blocks.set('0,-5', { t: 'P', hp: G.BLOCKS.P.hp });
    base.recompute();
    st.ships.push(base);
    for (let i = 0; i < 2; i++) {
      const s = new G.Ship('salvager2', d.id, home.x + G.rand(-150, 150), home.y + 200 + i * 60, 0);
      s.fleetSlot = i;
      st.ships.push(s);
    }
    const f = new G.Ship('attacker2', d.id, home.x + 120, home.y - 160, 0);
    f.fleetSlot = 2;
    st.ships.push(f);
    for (let i = 0; i < 24; i++) {
      const a = G.rand(0, G.TAU), dd = G.rand(300, 1600);
      const size = 1 + Math.floor(Math.random() * 4);
      G.spawnDebris(home.x + Math.cos(a) * dd, home.y + Math.sin(a) * dd, 0, 0, size, size * G.rand(9, 13));
    }
  }
}

G.alert = (txt, ttl) => {
  G.state.alert = txt;
  G.state.alertTtl = ttl || 5;
};

function updateFaction(fac, dt) {
  const st = G.state;
  if (fac.defeated) return;

  fac.buyTimer -= dt;
  if (fac.buyTimer <= 0) {
    const mine = st.ships.filter((s) => s.alive && s.faction === fac.id && s.kind !== 'base');
    const salv = mine.filter((s) => s.salvors.length).length;
    const fighters = mine.filter((s) => G.FIGHTER_CATS.includes(s.cat)).length;
    const tier = Math.min(10, 1 + Math.floor(fac.bought / 8));
    let key = null;
    if (salv < 2 + Math.floor(fac.bought / 6)) key = 'salvager' + tier;
    else if (fighters >= 4 && fac.bought % 7 === 3) key = 'medic' + tier;
    else if (fighters >= 5 && fac.bought % 11 === 5) key = 'carrier' + Math.min(tier, 4);
    else if (fighters < 12) {
      key = G.PIRATE_CATS[G.randInt(0, G.PIRATE_CATS.length - 1)] + tier;
    } else if (salv < 6) key = 'mastodon' + Math.min(tier, 3);
    if (key && G.SHIP_DEFS[key] && fac.credits >= G.SHIP_DEFS[key].cost) {
      fac.credits -= G.SHIP_DEFS[key].cost;
      fac.bought++;
      const a = G.rand(0, G.TAU);
      const s = new G.Ship(key, fac.id,
        fac.home.x + Math.cos(a) * 200, fac.home.y + Math.sin(a) * 200, 0);
      s.fleetSlot = G.randInt(0, 4);
      st.ships.push(s);
      G.burst(s.x, s.y, fac.color, 8);
    }
    fac.buyTimer = fighters >= 6 ? 16 : 10;
  }

  fac.attackTimer -= dt;
  if (fac.attackTimer <= 0) {
    fac.attackTimer = G.rand(80, 130);
    const fighters = st.ships.filter((s) => s.alive && s.faction === fac.id
      && G.FIGHTER_CATS.includes(s.cat) && !s.mission);
    if (fighters.length >= 2) {
      let tgt = null, bd = Infinity;
      for (const s of st.ships) {
        if (!s.alive || s.faction !== 'player' || s.kind !== 'base') continue;
        const d = Math.hypot(s.x - fac.home.x, s.y - fac.home.y);
        if (d < bd) { bd = d; tgt = s; }
      }
      const target = tgt || st.station;
      for (const f of fighters.slice(0, Math.min(4, fighters.length))) {
        f.mission = { x: target.x + G.rand(-200, 200), y: target.y + G.rand(-200, 200), ttl: 90 };
      }
      G.alert('\u2694 ' + (G.FACTION_LABELS[fac.id] || fac.id) + ' lance un assaut !', 5);
    }
  }

  const anyAlive = st.ships.some((s) => s.alive && s.faction === fac.id);
  if (!anyAlive && fac.credits < 250) {
    fac.defeated = true;
    G.alert('\u2713 ' + (G.FACTION_LABELS[fac.id] || fac.id) + ' \u00e9limin\u00e9 !', 6);
  }
}

function updateFactionDebris(fac, dt) {
  const st = G.state;
  fac.debTimer = (fac.debTimer === undefined ? G.rand(2, 5) : fac.debTimer) - dt;
  if (fac.debTimer > 0) return;
  fac.debTimer = G.rand(4, 7);
  let near = 0;
  for (const d of st.debris) {
    if (Math.hypot(d.x - fac.home.x, d.y - fac.home.y) < 1800) near++;
  }
  if (near < 26) {
    const a = G.rand(0, G.TAU), d2 = G.rand(400, 1600);
    const size = 1 + Math.floor(Math.random() * 4);
    G.spawnDebris(fac.home.x + Math.cos(a) * d2, fac.home.y + Math.sin(a) * d2, 0, 0, size, size * G.rand(9, 13));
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
    if (s.mission) {
      s.mission.ttl -= dt;
      if (s.mission.ttl <= 0) s.mission = null;
    }
    if (s.kind === 'base') {
      s.target = G.nearestEnemy(s, G.BLOCKS.U.range * 1.3);
    } else if (s.faction === 'player') {
      if (s !== st.controlled) G.updateBot(s, dt);
      else if (s.guns.length || s.launchers.length) {
        s.target = G.nearestEnemy(s, Math.max(G.BLOCKS.G.range, G.BLOCKS.M.range));
      }
    } else {
      G.updateBot(s, dt);
    }
    s.systems(dt);
    s.physics(dt);
    s.fire(dt);
    s.salvage(dt);

    const cdx = s.x - st.world / 2, cdy = s.y - st.world / 2;
    const cd = Math.hypot(cdx, cdy);
    if (cd > 5600 && s.kind !== 'base') {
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

  for (const fac of st.factions) {
    updateFaction(fac, dt);
    if (!fac.defeated) updateFactionDebris(fac, dt);
  }

  if (ship && ship.alive) {
    st.cam.x = G.lerp(st.cam.x, ship.x, 1 - Math.pow(0.001, dt));
    st.cam.y = G.lerp(st.cam.y, ship.y, 1 - Math.pow(0.001, dt));
  }

  G.uiTimer = (G.uiTimer || 0) - dt;
  if (G.uiTimer <= 0) {
    G.uiTimer = 0.2;
    G.refreshHUD();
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
    if (s.faction !== 'player' && !G.isDetected(s)) continue;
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
spawnFactions();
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
