'use strict';
window.G = window.G || {};

class Ship {
  constructor(defKey, faction, x, y, angle) {
    const def = G.SHIP_DEFS[defKey];
    this.def = def;
    this.defKey = defKey;
    this.name = def.name;
    this.kind = def.kind;
    this.cat = def.cat;
    this.tier = def.tier;
    this.cell = def.cellSize || G.CELL;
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
          const hp = (ch === 'C' && def.coreHp) ? def.coreHp : G.BLOCKS[ch].hp * (def.hpMul || 1);
          this.blocks.set(gx + ',' + gy, { t: ch, hp });
        }
      }
    });
    this.alive = true;
    this.cargo = 0;
    this.cool = 0;
    this.mCool = 0;
    this.systemCool = 0;
    this.drones = [];
    this.order = 'auto';
    this.anchor = null;
    this.group = 0;
    this.dmgBuff = 1;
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
    this.engines = []; this.guns = []; this.launchers = [];
    this.salvors = []; this.medics = []; this.hangars = [];
    this.bays = 0; this.hasCore = false;
    this.aura = 0; this.auraDmg = 1;
    this.relayMax = 0;
    this.droneMax = 0;
    this.healPower = this.def.healPower || 0;
    this.droneMax = this.def.droneMax || 0;
    for (const [k, b] of this.blocks) {
      const [gx, gy] = k.split(',').map(Number);
      const lx = ((gx + 0.5) - this.comGx) * this.cell;
      const ly = ((gy + 0.5) - this.comGy) * this.cell;
      const def = G.BLOCKS[b.t];
      I += def.mass * (lx * lx + ly * ly + this.cell * this.cell);
      if (b.t === 'E') this.engines.push({ x: lx, y: ly });
      else if (b.t === 'G') this.guns.push({ x: lx, y: ly });
      else if (b.t === 'M') this.launchers.push({ x: lx, y: ly });
      else if (b.t === 'S') this.salvors.push({ x: lx, y: ly });
      else if (b.t === 'D') this.medics.push({ x: lx, y: ly });
      else if (b.t === 'X') this.hangars.push({ x: lx, y: ly });
      else if (b.t === 'B') this.bays++;
      else if (b.t === 'C') this.hasCore = true;
      else if (b.t === 'R') this.relayMax++;
      else if (b.t === 'O' && 520 + this.tier * 80 > this.aura) { this.aura = 520 + this.tier * 80; this.auraDmg = 1.15 + this.tier * 0.02; }
      else if (b.t === 'K' && 950 + this.tier * 100 > this.aura) { this.aura = 950 + this.tier * 100; this.auraDmg = 1.25 + this.tier * 0.03; }
    }
    this.inertia = I;
    this.radius = Math.max(16, Math.sqrt(I / this.mass) * 1.25);
    this.cap = this.def.capOverride !== undefined ? this.def.capOverride : this.bays * G.BLOCKS.B.cap;
    this.grip = this.def.grip !== undefined ? this.def.grip : (this.kind === 'salvager' ? this.tier : 0);
    this.thrustMul = this.def.thrustMul || 1;
    this.dmgMul = (this.def.dmgMul || 1);
    this.decel = this.engines.length
      ? (this.engines.length * G.BLOCKS.E.thrust * this.thrustMul) / this.mass
      : 0;
    if (this.cargo > this.cap) this.cargo = this.cap;
    if (this.kind === 'base') {
      this.turrets = [];
      for (const [k, b] of this.blocks) {
        if (b.t !== 'U') continue;
        const [gx, gy] = k.split(',').map(Number);
        this.turrets.push({
          gx, gy, cool: 0,
          lx: ((gx + 0.5) - this.comGx) * this.cell,
          ly: ((gy + 0.5) - this.comGy) * this.cell,
        });
      }
      this.ammoMax = this.countType('P') * 300;
      this.ammo = Math.min(this.ammo === undefined ? this.ammoMax : this.ammo, this.ammoMax);
    }
  }

  countType(t) {
    let n = 0;
    for (const [, b] of this.blocks) if (b.t === t) n++;
    return n;
  }

  blockLocal(gx, gy) {
    return {
      x: ((gx + 0.5) - this.comGx) * this.cell,
      y: ((gy + 0.5) - this.comGy) * this.cell,
    };
  }

  physics(dt) {
    if (this.kind === 'base') {
      this.vx = 0; this.vy = 0; this.angVel = 0;
      for (const [, b] of this.blocks) {
        if (b.t === 'F') b.hp = Math.min(G.BLOCKS.F.hp * (this.def.hpMul || 1), b.hp + 5 * dt);
      }
      return;
    }
    const fwd = this.input.fwd, turn = this.input.turn;
    let fx = 0, fy = 0, torque = 0;
    if (fwd > 0 && this.engines.length) {
      const sa = Math.sin(this.angle), ca = Math.cos(this.angle);
      const F = G.BLOCKS.E.thrust * this.thrustMul;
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
      for (const e of this.engines) cap += Math.hypot(e.x, e.y) * G.BLOCKS.E.thrust * this.thrustMul;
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
    const maxSp = 420 * Math.sqrt(this.thrustMul);
    if (sp > maxSp) { this.vx *= maxSp / sp; this.vy *= maxSp / sp; }
    this.angVel = G.clamp(this.angVel, -3, 3);
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.angle += this.angVel * dt;
  }

  hitAt(wx, wy, dmg, dirX, dirY) {
    const dx = wx - this.x, dy = wy - this.y;
    const c = Math.cos(-this.angle), s = Math.sin(-this.angle);
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    const gx = Math.round(lx / this.cell + this.comGx - 0.5);
    const gy = Math.round(ly / this.cell + this.comGy - 0.5);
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
    if (this.kind !== 'base') G.spawnChunk(wx, wy, def);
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
    for (const d of this.drones) d.alive = false;
    for (const [k, b] of this.blocks) {
      const [gx, gy] = k.split(',').map(Number);
      const lp = this.blockLocal(gx, gy);
      const c = Math.cos(this.angle), s = Math.sin(this.angle);
      const wx = this.x + lp.x * c - lp.y * s;
      const wy = this.y + lp.x * s + lp.y * c;
      const a = G.rand(0, G.TAU), sp = G.rand(30, 130);
      if (this.kind !== 'base') G.spawnDebris(wx, wy, Math.cos(a) * sp, Math.sin(a) * sp, 1, G.rand(4, 9));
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
    this.mCool -= dt;
    const t = this.target;
    const valid = t && t.alive;
    if (this.kind === 'base') {
      for (const tur of this.turrets) {
        tur.cool -= dt;
        if (!valid || this.ammo < 1) continue;
        const d = Math.hypot(t.x - this.x, t.y - this.y);
        if (d > G.BLOCKS.U.range) continue;
        if (tur.cool > 0) continue;
        tur.cool = G.BLOCKS.U.cd;
        this.ammo--;
        const c = Math.cos(this.angle), s = Math.sin(this.angle);
        const wx = this.x + tur.lx * c - tur.ly * s;
        const wy = this.y + tur.lx * s + tur.ly * c;
        G.spawnBullet(this, wx, wy, Math.atan2(t.y - wy, t.x - wx), G.BLOCKS.U.dmg);
      }
      return;
    }
    if (valid) {
      const d = Math.hypot(t.x - this.x, t.y - this.y);
      if (this.guns.length && d <= G.BLOCKS.G.range * 1.15 && this.cool <= 0) {
        this.cool = G.BLOCKS.G.cd;
        const c = Math.cos(this.angle), s = Math.sin(this.angle);
        for (const g of this.guns) {
          const wx = this.x + g.x * c - g.y * s;
          const wy = this.y + g.x * s + g.y * c;
          G.spawnBullet(this, wx, wy, Math.atan2(t.y - wy, t.x - wx), G.BLOCKS.G.dmg * this.dmgMul * this.dmgBuff);
        }
      }
      if (this.launchers.length && d <= G.BLOCKS.M.range && this.mCool <= 0) {
        this.mCool = G.BLOCKS.M.cd;
        const c = Math.cos(this.angle), s = Math.sin(this.angle);
        for (const lp of this.launchers) {
          const wx = this.x + lp.x * c - lp.y * s;
          const wy = this.y + lp.x * s + lp.y * c;
          G.spawnMissile(this, wx, wy, t, G.BLOCKS.M.dmg * this.dmgMul * this.dmgBuff);
        }
      }
    }
  }

  systems(dt) {
    if (!this.alive) return;
    this.systemCool -= dt;
    const st = G.state;

    if (this.medics.length && this.healPower > 0) {
      let best = null, bd = G.BLOCKS.D.range;
      for (const s of st.ships) {
        if (!s.alive || s.faction !== this.faction || s === this || s.kind === 'base') continue;
        if (s.hpRatio() >= 1) continue;
        const d = Math.hypot(s.x - this.x, s.y - this.y);
        if (d < bd) { bd = d; best = s; }
      }
      if (best) {
        const amount = this.healPower * dt;
        if (this.faction === 'player') {
          const cost = (amount / 4);
          if (st.credits < cost) return;
          st.credits -= cost;
        }
        best.healBlocks(amount);
        if (Math.random() < 0.2) G.burst(best.x, best.y, '#f9a8d4', 1);
      }
    }

    if (this.relayMax > 0 && this.systemCool <= 0) {
      this.systemCool = 22;
      const mine = st.relays.filter((r) => r.owner === this);
      if (mine.length < this.relayMax) {
        st.relays.push({ x: this.x, y: this.y, owner: this, faction: this.faction, scan: 800 + this.tier * 150 });
        G.burst(this.x, this.y, '#2dd4bf', 15);
      }
    }

    if (this.hangars.length && this.kind === 'carrier' && this.systemCool <= 0) {
      this.systemCool = 12;
      const alive = this.drones.filter((d) => d.alive);
      if (alive.length < this.droneMax) {
        const h = this.hangars[G.randInt(0, this.hangars.length - 1)];
        const c = Math.cos(this.angle), s = Math.sin(this.angle);
        const drone = new G.Ship('drone', this.faction,
          this.x + h.x * c - h.y * s, this.y + h.x * s + h.y * c, this.angle);
        drone.carrier = this;
        st.ships.push(drone);
        this.drones.push(drone);
        this.drones = this.drones.filter((d) => d.alive);
        G.burst(drone.x, drone.y, '#a3e635', 10);
      }
    }

    if (this.kind === 'base') {
      this.reloadTimer = (this.reloadTimer || 30) - dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 30;
        this.ammoMax = this.countType('P') * 300;
        let gathered = 0;
        for (const s of st.ships) {
          if (!s.alive || s.faction !== this.faction || s.cargo <= 0) continue;
          if (Math.hypot(s.x - this.x, s.y - this.y) > 600) continue;
          gathered += s.cargo;
          s.cargo = 0;
        }
        const need = this.ammoMax - this.ammo;
        const toAmmo = Math.min(need, gathered * 4);
        this.ammo += toAmmo;
        const surplus = gathered - toAmmo / 4;
        if (surplus > 0) {
          const fac = (st.factions || []).find((f) => f.id === this.faction);
          if (fac) fac.credits += Math.round(surplus);
          else if (this.faction === 'player') st.credits += Math.round(surplus);
        }
      }
    }
  }

  healBlocks(amount) {
    let left = amount;
    for (const [, b] of this.blocks) {
      if (left <= 0) break;
      const max = (b.t === 'C' && this.def.coreHp) ? this.def.coreHp : G.BLOCKS[b.t].hp * (this.def.hpMul || 1);
      if (b.hp < max) {
        const add = Math.min(left, max - b.hp);
        b.hp += add; left -= add;
      }
    }
  }

  salvage(dt) {
    if (!this.salvors.length || this.cargo >= this.cap) return;
    let best = null, bd = Infinity;
    for (const d of G.state.debris) {
      if (d.dead || d.value <= 0.5 || d.size > this.grip) continue;
      const dd = Math.hypot(d.x - this.x, d.y - this.y);
      if (dd < this.radius + 90 && dd < bd) { bd = dd; best = d; }
    }
    if (!best) return;
    const rate = this.salvors.length * G.BLOCKS.S.rate * dt;
    const take = Math.min(rate, best.value, this.cap - this.cargo);
    this.cargo += take;
    best.value -= take;
    best.x += (this.x - best.x) * 0.06;
    best.y += (this.y - best.y) * 0.06;
    if (best.value <= 0.5) best.dead = true;
    if (Math.random() < 0.3) G.burst(best.x, best.y, '#4ade80', 1);
  }

  hpRatio() {
    let hp = 0, max = 0;
    for (const [, b] of this.blocks) {
      hp += b.hp;
      max += (b.t === 'C' && this.def.coreHp) ? this.def.coreHp : G.BLOCKS[b.t].hp * (this.def.hpMul || 1);
    }
    return max ? hp / max : 0;
  }

  sellPoint() {
    const st = G.state;
    let best = st.station, bd = Math.hypot(this.x - st.station.x, this.y - st.station.y);
    for (const s of st.ships) {
      if (!s.alive || s.faction !== this.faction || s.kind !== 'base') continue;
      const d = Math.hypot(s.x - this.x, s.y - this.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    for (const [k, b] of this.blocks) {
      const [gx, gy] = k.split(',').map(Number);
      const lp = this.blockLocal(gx, gy);
      const max = (b.t === 'C' && this.def.coreHp) ? this.def.coreHp : G.BLOCKS[b.t].hp * (this.def.hpMul || 1);
      const ratio = b.hp / max;
      ctx.fillStyle = G.BLOCK_COLORS[b.t];
      ctx.globalAlpha = 0.45 + 0.55 * ratio;
      ctx.fillRect(lp.x - this.cell / 2 + 0.5, lp.y - this.cell / 2 + 0.5, this.cell - 1, this.cell - 1);
    }
    ctx.globalAlpha = 1;
    if (this.thrusting) {
      ctx.fillStyle = '#66d9ff';
      for (const e of this.engines) {
        const len = G.rand(10, 20) * this.cell / G.CELL;
        ctx.fillRect(e.x - 3, e.y + this.cell / 2, 6, len);
      }
    }
    ctx.restore();
    if (this.aura > 0 && this.faction === 'player') {
      ctx.strokeStyle = this.cat === 'general' ? 'rgba(250, 204, 21, 0.25)' : 'rgba(251, 146, 60, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.aura, 0, G.TAU);
      ctx.stroke();
    }
    const fc = (G.FACTION_COLORS || {})[this.faction] || '#ff5c5c';
    if (this.faction === 'player' && this.kind !== 'base') {
      ctx.strokeStyle = this.controlled ? 'rgba(74, 222, 128, 0.85)'
        : this.selected ? 'rgba(56, 189, 248, 0.9)' : 'rgba(74, 222, 128, 0.25)';
      ctx.lineWidth = this.controlled || this.selected ? 2 : 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 7, 0, G.TAU);
      ctx.stroke();
      if (this.order === 'hold') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius + 12, 0, G.TAU);
        ctx.stroke();
      }
    } else if (this.kind === 'base' && this.faction === 'player') {
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 12, 0, G.TAU);
      ctx.stroke();
    } else {
      ctx.strokeStyle = fc + '66';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 5, 0, G.TAU);
      ctx.stroke();
    }
    if (this.kind === 'base' && this.faction === 'player') {
      ctx.fillStyle = '#ffd54a';
      ctx.font = '12px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('🏗 ' + Math.round(this.ammo) + '/' + this.ammoMax + ' munitions', this.x, this.y - this.radius - 18);
      ctx.textAlign = 'left';
    }
    if (this.cargo > 0 && this.salvors.length) {
      const w = 34, r = this.cargo / Math.max(1, this.cap);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 16, w, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 16, w * r, 4);
    }
    const hp = this.hpRatio();
    if (hp < 1) {
      const w = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 9, w, 4);
      ctx.fillStyle = hp > 0.4 ? '#4ade80' : '#ff5c5c';
      ctx.fillRect(this.x - w / 2, this.y - this.radius - 9, w * hp, 4);
    }
  }
}

G.Ship = Ship;
