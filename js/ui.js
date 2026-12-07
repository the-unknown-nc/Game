'use strict';
window.G = window.G || {};

const $ = (id) => document.getElementById(id);

G.refreshHUD = () => {
  const st = G.state;
  $('t-credits').textContent = '💰 ' + Math.round(st.credits).toLocaleString('fr-FR') + ' cr';
  $('t-selection').textContent = st.selected.size > 0
    ? '🛰 ' + st.selected.size + ' sélectionné(s)'
    : 'Aucune sélection — clic sur un vaisseau ou [Tout]';

  const fleet = st.ships.filter((s) => s.alive && s.faction === 'player' && s.kind !== 'base' && s.cat !== 'drone');
  const div = $('fleet');
  div.innerHTML = '';
  for (const s of fleet) {
    const el = document.createElement('div');
    el.className = 'fleet-entry'
      + (s === st.controlled ? ' active' : '')
      + (st.selected.has(s) ? ' sel' : '');
    const role = { salvager: '⛏', mastodon: '🐙', attacker: '⚔', interceptor: '🦟', tank: '🛡',
      missile: '🚀', bomber: '💣', scout: '🔭', medic: '⚕', relay: '📡',
      coordinator: '🗣', general: '🎖', carrier: '🛠' }[s.cat] || '🛰';
    let line = role + ' ' + s.name;
    if (s.salvors.length) line += ' ' + Math.round(s.cargo) + '/' + s.cap;
    if (s.order === 'hold') line += ' [TIENT]';
    else if (s.order === 'assault') line += ' [ASSAUT]';
    else if (s.order === 'sell') line += ' [VENTE]';
    line += s === st.controlled ? ' (toi)' : '';
    el.textContent = line;
    el.onclick = (e) => {
      if (e.shiftKey) st.selected.add(s);
      else {
        if (st.selected.has(s) && st.selected.size === 1) st.selected.delete(s);
        else { st.selected.clear(); st.selected.add(s); }
      }
      G.refreshHUD();
    };
    div.appendChild(el);
  }

  const pirates = st.ships.filter((s) => s.alive && s.faction === 'pirate').length;
  const banner = $('banner');
  if (pirates === 0 && st.peaceTimer > 0) {
    banner.textContent = '✅ Secteur nettoyé — prochaine vague dans ' + Math.ceil(st.peaceTimer) + 's (vague ' + (st.wave + 1) + ')';
    banner.classList.remove('hidden');
  } else if (pirates > 0) {
    banner.textContent = '⚔ Vague ' + st.wave + ' — ' + pirates + ' pirate(s) signalé(s)';
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
};

G.shopOpen = () => !$('shop').classList.contains('hidden');

G.openShop = () => {
  $('shop').classList.remove('hidden');
  G.renderShop(G.state.shopCat || 'salvager');
};

G.closeShop = () => $('shop').classList.add('hidden');

G.renderShop = (catId) => {
  const st = G.state;
  st.shopCat = catId;
  $('shop-credits').textContent = Math.round(st.credits).toLocaleString('fr-FR') + ' cr';

  const tabs = $('shop-tabs');
  tabs.innerHTML = '';
  for (const cat of G.CATEGORIES) {
    const b = document.createElement('button');
    b.className = 'tab' + (cat.id === catId ? ' tab-on' : '');
    b.textContent = cat.label;
    b.onclick = () => G.renderShop(cat.id);
    tabs.appendChild(b);
  }
  const bb = document.createElement('button');
  bb.className = 'tab' + (catId === 'base' ? ' tab-on' : '');
  bb.textContent = '🏗 Forteresses';
  bb.onclick = () => G.renderShop('base');
  tabs.appendChild(bb);

  const list = $('shop-ships');
  list.innerHTML = '';

  if (catId === 'base') {
    const r = document.createElement('div');
    r.className = 'shop-row';
    r.innerHTML = '<div class="info"><b>Noyau de forteresse</b>' +
      '<small>' + G.BASE_DEF.desc + ' — se place où tu veux.</small></div>';
    const btn = document.createElement('button');
    btn.className = 'buy';
    btn.textContent = G.BASE_DEF.cost + ' cr';
    btn.disabled = st.credits < G.BASE_DEF.cost;
    btn.onclick = () => {
      if (st.credits < G.BASE_DEF.cost) return;
      st.credits -= G.BASE_DEF.cost;
      st.placingBase = true;
      G.closeShop();
    };
    r.appendChild(btn);
    list.appendChild(r);
    return;
  }

  for (const key of G.CAT_SHIPS[catId] || []) {
    const def = G.SHIP_DEFS[key];
    const r = document.createElement('div');
    r.className = 'shop-row';
    r.innerHTML = '<div class="info"><b>' + def.name + '</b><small>' + def.desc + '</small></div>';
    const b = document.createElement('button');
    b.className = 'buy';
    b.textContent = def.cost.toLocaleString('fr-FR') + ' cr';
    b.disabled = st.credits < def.cost;
    b.onclick = () => {
      if (st.credits < def.cost) return;
      st.credits -= def.cost;
      const a = G.rand(0, G.TAU);
      const s = new G.Ship(key, 'player',
        st.station.x + Math.cos(a) * 170,
        st.station.y + Math.sin(a) * 170);
      s.fleetSlot = st.ships.filter((x) => x.faction === 'player').length + 1;
      st.ships.push(s);
      G.renderShop(catId);
    };
    r.appendChild(b);
    list.appendChild(r);
  }
};

G.sellSelection = () => {
  const st = G.state;
  const targets = [...st.selected].filter((s) => s.alive);
  let any = false;
  for (const s of targets) {
    if (s.salvors.length && s.cargo > 0.5) {
      const sp = s.sellPoint();
      if (Math.hypot(s.x - sp.x, s.y - sp.y) < 200) {
        st.credits += Math.round(s.cargo);
        s.cargo = 0;
      } else {
        s.order = 'sell';
        s.selected = true;
      }
      any = true;
    }
  }
  if (!any) {
    const ship = st.controlled;
    if (ship && ship.cargo > 0.5) {
      const sp = ship.sellPoint();
      if (Math.hypot(ship.x - sp.x, ship.y - sp.y) < 200) {
        st.credits += Math.round(ship.cargo);
        ship.cargo = 0;
      } else ship.order = 'sell';
    }
  }
  G.refreshHUD();
};

G.repairSelection = () => {
  const st = G.state;
  const targets = st.selected.size ? [...st.selected].filter((s) => s.alive)
    : (st.controlled ? [st.controlled] : []);
  let cost = 0;
  for (const s of targets) {
    for (const [, b] of s.blocks) {
      const max = (b.t === 'C' && s.def.coreHp) ? s.def.coreHp : G.BLOCKS[b.t].hp * (s.def.hpMul || 1);
      cost += (max - b.hp) * 2;
    }
  }
  cost = Math.round(cost);
  if (cost === 0) return;
  if (st.credits < cost) return;
  st.credits -= cost;
  for (const s of targets) {
    for (const [, b] of s.blocks) {
      const max = (b.t === 'C' && s.def.coreHp) ? s.def.coreHp : G.BLOCKS[b.t].hp * (s.def.hpMul || 1);
      b.hp = max;
    }
  }
  G.refreshHUD();
};

G.repairCostPreview = () => {
  const st = G.state;
  const targets = st.selected.size ? [...st.selected].filter((s) => s.alive)
    : (st.controlled ? [st.controlled] : []);
  let cost = 0;
  for (const s of targets) {
    for (const [, b] of s.blocks) {
      const max = (b.t === 'C' && s.def.coreHp) ? s.def.coreHp : G.BLOCKS[b.t].hp * (s.def.hpMul || 1);
      cost += (max - b.hp) * 2;
    }
  }
  return Math.round(cost);
};

G.setOrder = (order) => {
  const st = G.state;
  const targets = st.selected.size ? [...st.selected] : [];
  for (const s of targets) {
    if (!s.alive || s === st.controlled) continue;
    s.order = order;
    if (order === 'hold') s.anchor = { x: s.x, y: s.y };
  }
  G.refreshHUD();
};

G.selectGroup = (g) => {
  const st = G.state;
  st.selected.clear();
  for (const s of st.ships) {
    if (s.alive && s.faction === 'player' && s.group === g) st.selected.add(s);
  }
  G.refreshHUD();
};

G.assignGroup = (g) => {
  const st = G.state;
  for (const s of st.selected) s.group = g;
  G.refreshHUD();
};

G.selectAll = () => {
  const st = G.state;
  st.selected.clear();
  for (const s of st.ships) {
    if (s.alive && s.faction === 'player' && s.kind !== 'base' && s !== st.controlled) st.selected.add(s);
  }
  G.refreshHUD();
};

G.clearSelection = () => {
  G.state.selected.clear();
  G.refreshHUD();
};

G.isDetected = (ship) => {
  if (ship.faction === 'player') return true;
  const st = G.state;
  for (const f of st.ships) {
    if (!f.alive || f.faction !== 'player') continue;
    const range = f.kind === 'base' ? 750 : 470;
    if (Math.hypot(f.x - ship.x, f.y - ship.y) < range) return true;
  }
  for (const r of st.relays) {
    if (r.faction !== 'player') continue;
    if (Math.hypot(r.x - ship.x, r.y - ship.y) < r.scan) return true;
  }
  return false;
};

G.drawMinimap = (mctx) => {
  const st = G.state;
  const W = 170, f = W / st.world;
  mctx.clearRect(0, 0, W, W);
  mctx.fillStyle = 'rgba(5, 10, 20, 0.85)';
  mctx.fillRect(0, 0, W, W);

  mctx.fillStyle = '#ffd54a';
  mctx.fillRect(st.station.x * f - 2, st.station.y * f - 2, 4, 4);

  for (const r of st.relays) {
    if (r.faction !== 'player') continue;
    mctx.strokeStyle = 'rgba(45, 212, 191, 0.18)';
    mctx.lineWidth = 1;
    mctx.beginPath();
    mctx.arc(r.x * f, r.y * f, r.scan * f, 0, G.TAU);
    mctx.stroke();
    mctx.fillStyle = '#2dd4bf';
    mctx.fillRect(r.x * f - 1.5, r.y * f - 1.5, 3, 3);
  }

  mctx.fillStyle = 'rgba(150, 160, 175, 0.35)';
  for (const d of st.debris) {
    let vis = false;
    for (const s of st.ships) {
      if (s.alive && s.faction === 'player' && Math.hypot(s.x - d.x, s.y - d.y) < 500) { vis = true; break; }
    }
    if (vis) mctx.fillRect(d.x * f - 1, d.y * f - 1, 2, 2);
  }

  for (const s of st.ships) {
    if (!s.alive) continue;
    if (s.faction === 'player') {
      const hp = s.hpRatio();
      const sz = s.kind === 'base' ? 5 : 1.5 + 2.5 * hp;
      mctx.globalAlpha = 0.35 + 0.65 * hp;
      if (hp < 0.5) { mctx.shadowColor = '#4ade80'; mctx.shadowBlur = 6; }
      mctx.fillStyle = s === st.controlled ? '#a7f3c9' : '#4ade80';
      mctx.fillRect(s.x * f - sz / 2, s.y * f - sz / 2, sz, sz);
      mctx.shadowBlur = 0;
      mctx.globalAlpha = 1;
    } else if (G.isDetected(s)) {
      mctx.fillStyle = '#ff5c5c';
      mctx.fillRect(s.x * f - 2, s.y * f - 2, 4, 4);
    }
  }
};
