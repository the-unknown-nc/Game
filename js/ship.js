'use strict';
window.G = window.G || {};

class Ship {
  constructor(defKey, faction, x, y, angle) {
    const def = G.SHIP_DEFS[defKey];
    this.def = def;
    this.defKey = defKey;
    this.name = def.name;
    this.kind = def.kind;
    this.tier = def.tier;
    this.faction = faction;
    this.x = x; this.y = y;
    this.angle = angle || 0;
    this.vx = 0; this.vy = 0;
    this.angVel = 0;
    this.blocks = new Map();
    def.grid.forEach((row, gy) => {
      for (let gx = 0; gx < row.length; gx++) {
        const ch = row[gx];
        if (ch !== '.' && ch !== ' ') {
          this.blocks.set(gx + ',' + gy, { t: ch, hp: G.BLOCKS[ch].hp });
        }
      }
    });
    this.alive = true;
    this.cargo = 0;
    this.cool = 0;
    this.target = null;
    this.input = { fwd: 0, turn: 0 };
    this.thrusting = false;
    this.fleetSlot = 0;
    this.recompute();
  }

  recompute() {
    let m = 0, cx = 0, cy = 0;
    for (const [k, b] of this.blocks) {
      const [gx, gy] = k.split(',').map(Number);
      const bm = G.BLOCKS[b.t].mass;
      m += bm; cx += (gx + 0.5) * bm; cy += (gy + 0.5) * bm;
    }
    if (m === 0) { this.die(); return; }
    this.mass = m;
    this.comGx = cx / m; this.comGy = cy / m;
    let I = 0;
    this.engines = []; this.guns = []; this.salvors = [];
    this.bays = 0; this.hasCore = false;
    for (const [k, b] of this.blocks) {
      const [gx, gy] = k.split(',').map(Number);
      const lx = ((gx + 0.5) - this.comGx) * G.CELL;
      const ly = ((gy + 0.5) - this.comGy) * G.CELL;
      const def = G.BLOCKS[b.t];
      I += def.mass * (lx * lx + ly * ly + G.CELL * G.CELL);
      if (b.t === 'E') this.engines.push({ x: lx, y: ly });
      else if (b.t === 'G') this.guns.push({ x: lx, y: ly });
      else if (b.t === 'S') this.salvors.push({ x: lx, y: ly });
      else if (b.t === 'B') this.bays++;
      else if (b.t === 'C') this.hasCore = true;
    }
    this.inertia = I;
    this.radius = Math.max(16, Math.sqrt(I / this.mass) * 1.25);
    this.cap = this.bays * G.BLOCKS.B.cap;
    if (this.cargo > this.cap) this.cargo = this.cap;
  }

  blockLocal(gx, gy) {
    return {
      x: ((gx + 0.5) - this.comGx) * G.CELL,
      y: ((gy + 0.5) - this.comGy) * G.CELL,
    };
  }

  physics(dt) {
    const fwd = this.input.fwd, turn = this.input.turn;
    let fx = 0, fy = 0, torque = 0;
    if (fwd > 0 && this.engines.length) {
      const sa = Math.sin(this.angle), ca = Math.cos(this.angle);
      const F = G.BLOCKS.E.thrust;
      const fxu = sa, fyu = -ca;
      for (const e of this.engines) {
        const rx = e.x * ca - e.y * sa;
        const ry = e.x * sa + e.y * ca;
        fx += fxu * F; fy += fyu * F;
        torque += rx * (fyu * F) - ry * (fxu * F);
      }
    }
    let turnAcc = 0;
    if (this.engines.length) {
      let cap = 0;
      for (const e of this.engines) cap += Math.hypot(e.x, e.y) * G.BLOCKS.E.thrust;
      turnAcc = turn * cap * 0.5 / this.inertia;
    }
    this.thrusting = fwd > 0 && this.engines.length > 0;
    this.vx += (fx / this.mass) * dt;
    this.vy += (fy / this.mass) * dt;
    this.angVel += (torque / this.inertia + turnAcc) * dt;
    const drag = Math.min(1, 0.3 * dt);
    this.vx *= 1 - drag; this.vy *= 1 - drag;
    this.angVel *= 1 - Math.min(1, 2 * dt);
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 420) { this.vx *= 420 / sp; this.vy *= 420 / sp; }
    this.angVel = G.clamp(this.angVel, -3, 3);
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.angle += this.angVel * dt;
  }

  hitAt(wx, wy, dmg, dirX, dirY) {
    const dx = wx - this.x, dy = wy - this.y;
    const c = Math.cos(-this.angle), s = Math.sin(-this.angle);
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    const gx = Math.round(lx / G.CELL + this.comGx - 0.5);
    const gy = Math.round(ly / G.CELL + this.comGy - 0.5);
    const key = gx + ',' + gy;
    const b = this.blocks.get(key);
    if (!b) return false;
    b.hp -= dmg;
    if (b.hp <= 0) this.destroyBlock(gx, gy, dirX, dirY);
    return true;
  }

  destroyBlock(gx, gy, dirX, dirY) {
    const key = gx + ',' + gy;
    const b = this.blocks.get(key);
    if (!b) return;
    this.blocks.delete(key);
    const def = G.BLOCKS[b.t];
    const lp = this.blockLocal(gx, gy);
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const wx = this.x + lp.x * c - lp.y * s;
    const wy = this.y + lp.x * s + lp.y * c;
    G.spawnChunk(wx, wy, def);
    G.burst(wx, wy, G.BLOCK_COLORS[b.t], 10);
    let jx, jy;
    if (dirX !== undefined) { jx = -dirX; jy = -dirY; }
    else { const a = G.rand(0, G.TAU); jx = Math.cos(a); jy = Math.sin(a); }
    const J = def.mass * 220;
    this.vx += (jx * J) / this.mass;
    this.vy += (jy * J) / this.mass;
    this.angVel += (lp.x * jy * J - lp.y * jx * J) / this.inertia;
    if (b.t === 'C') { this.die(); return; }
    this.recompute();
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    for (const [k, b] of this.blocks) {
      const [gx, gy] = k.split(',').map(Number);
      const lp = this.blockLocal(gx, gy);
      const c = Math.cos(this.angle), s = Math.sin(this.angle);
      const wx = this.x + lp.x * c - lp.y * s;
      const wy = this.y + lp.x * s + lp.y * c;
      const a = G.rand(0, G.TAU), sp = G.rand(30, 130);
      G.spawnDebris(wx, wy, Math.cos(a) * sp, Math.sin(a) * sp, 1, G.rand(4, 9));
      G.burst(wx, wy, G.BLOCK_COLORS[b.t], 6);
    }
    this.blocks.clear();
    G.burst(this.x, this.y, '#ff8c42', 60);
    G.burst(this.x, this.y, '#ffd54a', 30);
    if (this.kind === 'pirate') {
      const n = G.randInt(2, 3);
      for (let i = 0; i < n; i++) {
        const a = G.rand(0, G.TAU), sp = G.rand(15, 60);
        G.spawnDebris(this.x, this.y, Math.cos(a) * sp, Math.sin(a) * sp, G.randInt(2, 3), G.rand(25, 60));
      }
    }
  }

  fire(dt) {
    this.cool -= dt;
    if (!this.guns.length) return;
    const t = this.target;
    if (!t || !t.alive) return;
    const d = Math.hypot(t.x - this.x, t.y - this.y);
    if (d > G.BLOCKS.G.range * 1.15) return;
    if (this.cool > 0) return;
    this.cool = G.BLOCKS.G.cd;
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    for (const g of this.guns) {
      const wx = this.x + g.x * c - g.y * s;
      const wy = this.y + g.x * s + g.y * c;
      G.spawnBullet(this, wx, wy, Math.atan2(t.y - wy, t.x - wx));
    }
  }

  salvage(dt) {
    if (!this.salvors.length || this.cargo >= this.cap) return;
    let best = null, bd = Infinity;
    for (const d of G.state.debris) {
      if (d.size > this.tier) continue;
      const dd = Math.hypot(d.x - this.x, d.y - this.y);
      if (dd < this.radius + 55 && dd < bd) { bd = dd; best = d; }
    }
    if (!best) return;
    const rate = this.salvors.length * G.BLOCKS.S.rate * dt;
    const take = Math.min(rate, best.value, this.cap - this.cargo);
    this.cargo += take;
    best.value -= take;
    best.x += (this.x - best.x) * 0.02; best.y += (this.y - best.y) * 0.02;
    if (best.value <= 0.5) best.dead = true;
    if (Math.random() < 0.3) G.burst(best.x, best.y, '#4ade80', 1);
  }

  hpRatio() {
    let hp = 0, max = 0;
    for (const [, b] of this.blocks) { hp += b.hp; max += G.BLOCKS[b.t].hp; }
    return max ? hp / max : 0;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    for (const [k, b] of this.blocks) {
      const [gx, gy] = k.split(',').map(Number);
      const lp = this.blockLocal(gx, gy);
      const ratio = b.hp / G.BLOCKS[b.t].hp;
      ctx.fillStyle = G.BLOCK_COLORS[b.t];
      ctx.globalAlpha = 0.45 + 0.55 * ratio;
      ctx.fillRect(lp.x - G.CELL / 2 + 0.5, lp.y - G.CELL / 2 + 0.5, G.CELL - 1, G.CELL - 1);
    }
    ctx.globalAlpha = 1;
    if (this.thrusting) {
      ctx.fillStyle = '#66d9ff';
      for (const e of this.engines) {
        const len = G.rand(10, 20);
        ctx.fillRect(e.x - 3, e.y + G.CELL / 2, 6, len);
      }
    }
    ctx.restore();
    if (this.faction === 'player') {
      ctx.strokeStyle = this.controlled ? 'rgba(74, 222, 128, 0.85)' : 'rgba(74, 222, 128, 0.25)';
      ctx.lineWidth = this.controlled ? 2 : 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 7, 0, G.TAU);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 92, 92, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 5, 0, G.TAU);
      ctx.stroke();
    }
    if (this.cargo > 0 && this.kind === 'salvager') {
      const w = 34, r = this.cargo / Math.max(1, this.cap);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 16, w, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 16, w * r, 4);
    }
    const hpRatio = this.hpRatio();
    if (hpRatio < 1) {
      const w = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 9, w, 4);
      ctx.fillStyle = hpRatio > 0.4 ? '#4ade80' : '#ff5c5c';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 9, w * hpRatio, 4);
    }
  }
}

G.Ship = Ship;
