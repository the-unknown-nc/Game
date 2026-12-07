'use strict';
window.G = window.G || {};

const $ = (id) => document.getElementById(id);

G.refreshHUD = () => {
  const st = G.state;
  const ship = st.controlled;
  $('credits').textContent = '💰 ' + Math.round(st.credits) + ' cr';
  if (ship) {
    $('cargo').textContent = '📦 ' + Math.round(ship.cargo) + ' / ' + ship.cap;
    $('shipname').textContent = '🚀 ' + ship.name;
  }
  const fleet = st.ships.filter((s) => s.alive && s.faction === 'player');
  const div = $('fleet');
  div.innerHTML = '';
  fleet.forEach((s) => {
    const el = document.createElement('div');
    el.className = 'fleet-entry' + (s === st.controlled ? ' active' : '');
    const role = s.kind === 'attacker' ? '⚔' : '⛏';
    let line = role + ' ' + s.name;
    if (s.kind === 'salvager') line += ' — ' + Math.round(s.cargo) + '/' + s.cap;
    line += s === st.controlled ? '  (toi)' : '  (bot)';
    el.textContent = line;
    el.onclick = () => { G.state.controlled = s; };
    div.appendChild(el);
  });
};

G.shopOpen = () => !$('shop').classList.contains('hidden');

G.openShop = () => {
  $('shop').classList.remove('hidden');
  G.renderShop();
};

G.closeShop = () => $('shop').classList.add('hidden');

G.renderShop = () => {
  const st = G.state;
  const ship = st.controlled;
  if (!ship) return;
  $('shop-credits').textContent = Math.round(st.credits) + ' cr';

  const sell = $('sell-line');
  sell.innerHTML = '';
  const row = document.createElement('div');
  row.className = 'shop-row';
  row.innerHTML = '<div class="info"><b>Cargaison du vaisseau piloté</b>' +
    '<small>' + Math.round(ship.cargo) + ' matériaux — les bots vendent automatiquement ici</small></div>';
  const btn = document.createElement('button');
  btn.textContent = 'Vendre +' + Math.round(ship.cargo) + ' cr';
  btn.disabled = ship.cargo < 1;
  btn.onclick = () => {
    st.credits += Math.round(ship.cargo);
    ship.cargo = 0;
    G.renderShop();
  };
  row.appendChild(btn);
  sell.appendChild(row);

  const list = $('shop-ships');
  list.innerHTML = '';
  for (const key of Object.keys(G.SHIP_DEFS)) {
    const def = G.SHIP_DEFS[key];
    if (!def.cost) continue;
    const r = document.createElement('div');
    r.className = 'shop-row';
    r.innerHTML = '<div class="info"><b>' + def.name + '</b><small>' + def.desc + '</small></div>';
    const b = document.createElement('button');
    b.className = 'buy';
    b.textContent = def.cost + ' cr';
    b.disabled = st.credits < def.cost;
    b.onclick = () => {
      if (st.credits < def.cost) return;
      st.credits -= def.cost;
      const a = G.rand(0, G.TAU);
      const s = new G.Ship(key, 'player',
        st.station.x + Math.cos(a) * 150,
        st.station.y + Math.sin(a) * 150);
      s.fleetSlot = st.ships.filter((x) => x.faction === 'player').length + 1;
      st.ships.push(s);
      G.renderShop();
    };
    r.appendChild(b);
    list.appendChild(r);
  }

  const fleet = st.ships.filter((s) => s.alive && s.faction === 'player');
  let totalCost = 0, broken = 0;
  for (const s of fleet) {
    s.def.grid.forEach((rowStr, gy) => {
      for (let gx = 0; gx < rowStr.length; gx++) {
        const ch = rowStr[gx];
        if (ch === '.' || ch === ' ') continue;
        const pos = gx + ',' + gy;
        const blk = s.blocks.get(pos);
        if (!blk || blk.t !== ch) { totalCost += 6; broken++; }
        else if (blk.hp < G.BLOCKS[ch].hp) { totalCost += 2; }
      }
    });
  }

  const rep = $('repair-line');
  rep.innerHTML = '';
  const rrow = document.createElement('div');
  rrow.className = 'shop-row';
  rrow.innerHTML = '<div class="info"><b>' + broken + ' bloc(s) à restaurer</b>' +
    '<small>Reconstruit les blocs détruits et répare toute la flotte</small></div>';
  const rbtn = document.createElement('button');
  rbtn.textContent = 'Réparer — ' + totalCost + ' cr';
  rbtn.disabled = totalCost === 0 || st.credits < totalCost;
  rbtn.onclick = () => {
    if (st.credits < totalCost) return;
    st.credits -= totalCost;
    for (const s of fleet) {
      s.def.grid.forEach((rowStr, gy) => {
        for (let gx = 0; gx < rowStr.length; gx++) {
          const ch = rowStr[gx];
          const pos = gx + ',' + gy;
          if (ch === '.' || ch === ' ') { s.blocks.delete(pos); continue; }
          s.blocks.set(pos, { t: ch, hp: G.BLOCKS[ch].hp });
        }
      });
      s.recompute();
    }
    G.renderShop();
  };
  rrow.appendChild(rbtn);
  rep.appendChild(rrow);
};

G.drawMinimap = (mctx) => {
  const st = G.state;
  const W = 170, f = W / st.world;
  mctx.clearRect(0, 0, W, W);
  mctx.fillStyle = 'rgba(5, 10, 20, 0.85)';
  mctx.fillRect(0, 0, W, W);
  mctx.fillStyle = '#ffd54a';
  mctx.fillRect(st.station.x * f - 2, st.station.y * f - 2, 4, 4);
  mctx.fillStyle = 'rgba(150, 160, 175, 0.5)';
  for (const d of st.debris) {
    mctx.fillRect(d.x * f - 1, d.y * f - 1, 2, 2);
  }
  for (const s of st.ships) {
    if (!s.alive) continue;
    mctx.fillStyle = s.faction === 'player' ? '#4ade80' : '#ff5c5c';
    const sz = s === st.controlled ? 4 : 3;
    mctx.fillRect(s.x * f - sz / 2, s.y * f - sz / 2, sz, sz);
  }
};
