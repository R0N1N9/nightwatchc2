// ---------- co-op multiplayer: host-authoritative, two players ----------
// The host's device runs the simulation and streams ~10 snapshots a second (squad / member state packed into
// an Int16Array, the rest as small JSON) plus a few one-off events (pods, lance, warnings, messages). The guest
// mirrors that state into its own SQUADS / BASE objects so every renderer, HUD and input path works unchanged,
// redraws gunfire / projectiles / deaths locally, and sends its commands back to the host.
// Transport: PeerJS (WebRTC, public broker) on the web; `?net=local` uses a BroadcastChannel for two tabs.
const NET = { role: 'solo', send: null, close: null, code: '', evq: [], inAct: false, snapT: 0, partner: false, mode: 'onslaught' };
const DEF_KEYS = Object.keys(UNITS);
const W_KEYS = Object.keys(WEAPONS);
const ORDERS = ['idle', 'move', 'amove', 'attack', 'enter'];
const MF = 18; // int16 fields per member

function netEv(e) { if (NET.role === 'host' && NET.partner) NET.evq.push(e); }

// ---------- commands ----------
// Every player action goes through act(): solo / host run it now; the guest sends it to the host.
function act(type, p) {
  if (NET.role === 'guest') { netSend({ k: 'cmd', type, p }); return; }
  runAct(type, p, G.me);
}
function baseOf(p) { const b = p.b ? findById(p.b) : null; return b && b.slots && b.alive ? b : BASE; }
function findById(id) { return SQUADS.find(s => s.id === id) || STRUCTS.find(s => s.id === id) || BUNKERS.find(b => b.id === id); }
function runAct(type, p, owner) {
  const prev = ACTOR; ACTOR = owner; NET.inAct = true;
  try {
    const list = (p.ids || []).map(findById).filter(s => s && canCtrl(s, owner));
    switch (type) {
      case 'move': doMove(list, p.x, p.z, p.amove); break;
      case 'attack': { const t = findById(p.t); if (t && t.alive) for (const s of list) { s.order = 'attack'; s.target = t; s.path = null; s.panic = 0; } break; }
      case 'stop': for (const s of list) { s.order = 'idle'; s.ax = s.x; s.az = s.z; s.target = null; s.path = null; } break;
      case 'drop': tryDrop(p.x, p.z); break;
      case 'vdrop': tryVehicleDrop(p.kind, p.x, p.z); break;
      case 'lance': fireLance(p.x, p.z); break;
      case 'frag': { let any = false; for (const s of list) any = fragVolley(s, p.x, p.z) || any; if (!any) say('Target out of range or volley on cooldown.', true); else radio('Frag out!'); break; }
      case 'reinforce': { let n = 0; for (const s of list) n += reinforce(s); if (n) { radio(`Medevac inbound: ${n} replacement operator${n > 1 ? 's' : ''}.`); nwVoice('reinforce'); } else say('Nothing to reinforce (squads full or on cooldown).', true); break; }
      case 'bunker': deployBunker(p.x, p.z); break;
      case 'enter': { const b = findById(p.b); if (b) orderEnter(list, b); break; }
      case 'unload': { const b = findById(p.b); if (b) unloadBunker(b); break; }
      case 'module': startModule(baseOf(p).slots[p.i], p.type); break;
      case 'turret': startTurret(baseOf(p).sockets[p.i], p.type); break;
      case 'research': startResearch(baseOf(p).slots[p.i], p.key); break;
      case 'demolish': { const B = baseOf(p); if (p.kind === 'slot') demolishSlot(B.slots[p.i]); else demolishSocket(B.sockets[p.i]); break; }
      case 'cancelres': cancelResearch(baseOf(p).slots[p.i]); break;
      case 'canceltier': cancelTier(); break;
      case 'outpost': dropOutpost(EXPANSIONS[p.i]); break;
      case 'tier': startTier(); break;
      case 'share': G.share[owner] = !!p.on; radio(p.on ? `${owner === G.me ? 'You' : 'Your teammate'} shared control of their troops.` : `${owner === G.me ? 'You' : 'Your teammate'} took back control.`); break;
    }
  } finally { ACTOR = prev; NET.inAct = false; }
}

// ---------- transport ----------
function netSend(obj) { if (NET.send) try { NET.send(obj); } catch (e) {} }
function loadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'vendor/peerjs.min.js';
    sc.onload = () => window.Peer ? res() : rej(new Error('PeerJS failed to load'));
    sc.onerror = () => rej(new Error('Could not load the networking library (are you online?)'));
    document.head.appendChild(sc);
  });
}
const useLocalNet = () => /[?&]net=local/.test(location.search);
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
function wire(send, close) { NET.send = send; NET.close = close; }
async function netHost(onStatus) {
  NET.role = 'host'; G.me = 0; NET.code = newCode();
  if (useLocalNet()) {
    const bc = new BroadcastChannel('nwcmd-' + NET.code);
    bc.onmessage = (e) => { const { from, d } = e.data; if (from !== 'g') return; if (d && d.k === 'join') { wire(o => bc.postMessage({ from: 'h', d: o }), () => bc.close()); netConnected(); } else netRecv(d); };
    onStatus(`Code ${NET.code} · waiting for your teammate…`);
    return NET.code;
  }
  onStatus('Connecting…');
  await loadPeerJS();
  return new Promise((res, rej) => {
    const peer = new Peer('nwcmd-' + NET.code.toLowerCase(), { debug: 0 });
    NET.peer = peer;
    peer.on('open', () => { onStatus(`Code ${NET.code} · waiting for your teammate…`); res(NET.code); });
    peer.on('error', (e) => { onStatus(netErrText(e)); rej(e); });
    peer.on('connection', (conn) => {
      if (NET.partner) { conn.close(); return; }
      conn.on('open', () => { wire(o => conn.send(o), () => conn.close()); netConnected(); });
      conn.on('data', netRecv);
      conn.on('close', netLost);
    });
  });
}
async function netJoin(code, onStatus) {
  code = code.trim().toUpperCase();
  NET.role = 'guest'; G.me = 1; ACTOR = 1; NET.code = code;
  if (useLocalNet()) {
    const bc = new BroadcastChannel('nwcmd-' + code);
    bc.onmessage = (e) => { const { from, d } = e.data; if (from === 'h') netRecv(d); };
    wire(o => bc.postMessage({ from: 'g', d: o }), () => bc.close());
    netSend({ k: 'join' }); netSend({ k: 'hello', col: myAccent() });
    NET.partner = true; onStatus('Connected · waiting for the host to start');
    return;
  }
  onStatus('Connecting…');
  await loadPeerJS();
  return new Promise((res, rej) => {
    const peer = new Peer({ debug: 0 }); NET.peer = peer;
    peer.on('error', (e) => { onStatus(e.type === 'peer-unavailable' ? `No game found with code ${code}. Check the code and that the host is still waiting.` : netErrText(e)); rej(e); });
    peer.on('open', () => {
      const conn = peer.connect('nwcmd-' + code.toLowerCase(), { reliable: true, serialization: 'binary' });
      conn.on('open', () => { wire(o => conn.send(o), () => conn.close()); NET.partner = true; netSend({ k: 'hello', col: myAccent() }); onStatus('Connected · waiting for the host to start'); res(); });
      conn.on('data', netRecv);
      conn.on('close', netLost);
    });
  });
}
function netErrText(e) {
  const t = e && e.type;
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') return 'Can\'t reach the matchmaking server. Inside the claude.ai preview multiplayer is blocked; open the web version of the game instead.';
  if (t === 'browser-incompatible') {
    // usually not the device: the Claude app / claude.ai preview runs the game in a sandbox without WebRTC
    let framed = false; try { framed = window.top !== window; } catch (_) { framed = true; }
    return framed || !window.RTCPeerConnection
      ? 'Multiplayer can\'t run inside the Claude preview or app. Open the game\'s web link in Safari or Chrome (the Netlify / GitHub Pages copy) and host from there.'
      : 'This browser doesn\'t support peer-to-peer connections. Try Safari or Chrome.';
  }
  return 'Network error: ' + (t || (e && e.message) || 'unknown');
}
function myAccent() { return (CUSTOM_OPTS.accent.find(o => o[0] === CUSTOM.accent) || CUSTOM_OPTS.accent[0])[2]; }
function netConnected() {
  NET.partner = true;
  lobbyStatus('Teammate connected. Pick a mode and start!');
  $('btnCoopStart').classList.remove('dis');
  netSend({ k: 'hello', col: myAccent() });
}
function netLost() {
  if (!NET.partner) return;
  NET.partner = false;
  if (NET.role === 'host') {
    if (G.running && !G.over) { G.share[1] = true; radio('Your teammate disconnected. Their squads are now under your command.', true, 'NET'); }
    else lobbyStatus('Teammate disconnected.');
  } else if (G.running && !G.over) {
    banner('CONNECTION LOST', 'The host left the game', 1e9); G.over = true;
    setTimeout(() => location.reload(), 4000);
  } else lobbyStatus('Lost connection to the host.');
}
function netRecv(d) {
  if (!d) return;
  if (d.k === 'hello') { NET.partnerCol = d.col; return; }
  if (NET.role === 'host') { if (d.k === 'cmd') runAct(d.type, d.p || {}, 1); return; }
  // guest
  if (d.k === 'start') { NET.mode = d.mode; setPlayerColors(d.cols[0], d.cols[1]); startGame(d.mode); return; }
  if (d.k === 's') { guestApply(d); return; }
  if (d.k === 'ev') for (const e of d.e) guestEvent(e);
}

// ---------- host: snapshots ----------
function hostTick(dt) {
  if (NET.role !== 'host' || !NET.partner || !G.running) return;
  if (NET.evq.length) { netSend({ k: 'ev', e: NET.evq }); NET.evq = []; }
  NET.snapT -= dt;
  if (NET.snapT > 0) return;
  NET.snapT = 0.1;
  const sq = [], mems = [];
  for (const s of SQUADS) {
    if (!s.alive && s.members.every(m => m.gone || m.dead > 8)) continue;
    sq.push([s.id, DEF_KEYS.indexOf(Object.keys(UNITS).find(k => UNITS[k] === s.def)), s.team, s.owner || 0, Math.round(s.hp), Math.round(s.hpPer), s.rank, s.alive ? 1 : 0,
      Math.max(0, ORDERS.indexOf(s.order)), s.panic > 0 ? 1 : 0, s.inBunker ? s.inBunker.id : 0, s.members.length, Math.ceil(s.fragCd || 0), Math.ceil(s.reinCd || 0)]);
    for (const m of s.members) mems.push(m);
  }
  const buf = new Int16Array(mems.length * MF);
  let o = 0;
  const q = (v, k) => Math.max(-32767, Math.min(32767, Math.round(v * k)));
  for (const m of mems) {
    const flags = (m.alive ? 1 : 0) | (m.hidden ? 2 : 0) | (m.gone ? 4 : 0) | (m.arriveKind === 'burrow' ? 8 : 0) | (m.arriveKind === 'warp' ? 16 : 0) | (m.fair ? 32 : 0);
    buf[o++] = q(m.x, 10); buf[o++] = q(m.z, 10); buf[o++] = q(m.y, 10); buf[o++] = q(m.yaw, 1000); buf[o++] = flags;
    buf[o++] = q(Math.min(m.dead || 0, 60), 20); buf[o++] = q(m.moving || 0, 100); buf[o++] = q(m.aim || 0, 100); buf[o++] = q(m.recoil || 0, 100);
    buf[o++] = m.shots || 0; buf[o++] = q(m.fx || 0, 10); buf[o++] = q(m.fz || 0, 10);
    buf[o++] = m.lastW ? W_KEYS.indexOf(W_KEYS.find(k => WEAPONS[k] === m.lastW)) : -1;
    buf[o++] = q(m.arrive ?? 1, 100); buf[o++] = q(m.bank || 0, 100);
    buf[o++] = W_KEYS.indexOf(m.weapons[0] || ''); buf[o++] = W_KEYS.indexOf(m.weapons[1] || ''); buf[o++] = m.i || 0;
  }
  const st = {
    t: G.time, sup: G.supply, wave: G.wave, nwt: isFinite(G.nextWaveT) ? G.nextWaveT : -1, thr: G.threat, kills: G.kills, dropped: G.dropped,
    pl: G.pl.map(p => [p.charges, p.reloading ? p.reloadT : -1, p.lanceCd]), sh: G.share, rs: Object.keys(G.research).filter(k => G.research[k]),
    base: [Math.round(BASE.hp), BASE.hpMax, BASE.tier, BASE.tierBuild ? [BASE.tierBuild.t, BASE.tierBuild.time] : 0],
    sl: BASE.slots.map(s => [s.type, +s.build.toFixed(1), s.buildTime, s.research ? [s.research.key, +s.research.t.toFixed(1), s.research.time] : 0]),
    so: BASE.sockets.map(s => [s.type, +s.build.toFixed(1), s.buildTime, s.turret && s.turret.alive ? [Math.round(s.turret.hp), s.turret.hpMax, +s.turret.yaw.toFixed(2)] : 0]),
    bk: BUNKERS.filter(b => b.alive).map(b => [b.id, b.x, b.z, Math.round(b.hp), b.hpMax, b.dropping ? 1 : 0, b.unfolding ? 1 : 0, +b.t.toFixed(2), b.occ.map(s => s.id)]),
    warn: WARN.map(w => [Math.round(w.x), Math.round(w.z), w.kind, +(w.until - G.time).toFixed(1)]),
    sq,
  };
  netSend({ k: 's', st, m: buf.buffer });
}

// ---------- guest: mirror the host's state ----------
function guestApply(d) {
  const st = d.st, mb = new Int16Array(d.m instanceof ArrayBuffer ? d.m : (d.m.buffer || d.m));
  NET.lastSnap = performance.now();
  Object.assign(G, { supply: st.sup, wave: st.wave, nextWaveT: st.nwt < 0 ? Infinity : st.nwt, threat: st.thr, kills: st.kills, dropped: st.dropped });
  st.pl.forEach((p, i) => Object.assign(G.pl[i], { charges: p[0], reloading: p[1] >= 0, reloadT: Math.max(0, p[1]), lanceCd: p[2] }));
  G.share = st.sh;
  const rs = {}; for (const k of st.rs) rs[k] = true;
  G.research = rs;
  // firebase
  BASE.hp = st.base[0]; BASE.hpMax = st.base[1];
  if (BASE.tier !== st.base[2]) { BASE.tier = st.base[2]; BASE.model.scale.setScalar(1 + BASE.tier * 0.06); updateSlotPlates(); }
  BASE.tierBuild = st.base[3] ? { t: st.base[3][0], time: st.base[3][1] } : null;
  st.sl.forEach((v, i) => {
    const s = BASE.slots[i], [type, build, bt, rs2] = v;
    if (type && !s.type) { s.type = type; s.model = moduleModel('scaffold'); s.model.position.set(s.x, heightAt(s.x, s.z) + 1, s.z); s.model.rotation.y = s.a; scene.add(s.model); s.build = 0; updateSlotPlates(); }
    if (type && s.build >= 0 && build < 0) finishModule(s);
    s.build = build; s.buildTime = bt;
    s.research = rs2 ? { key: rs2[0], t: rs2[1], time: rs2[2] } : null;
  });
  st.so.forEach((v, i) => {
    const s = BASE.sockets[i], [type, build, bt, tr] = v;
    if (type && !s.type) { s.type = type; s.model = moduleModel('scaffold'); s.model.scale.setScalar(0.6); s.model.position.set(s.x, heightAt(s.x, s.z) + 0.3, s.z); scene.add(s.model); s.ring.visible = false; s.build = 0; }
    if (type && s.build >= 0 && build < 0 && tr) finishTurret(s);
    if (!type && s.type) { // turret destroyed on the host
      if (s.turret) { s.turret.alive = false; STRUCTS.splice(STRUCTS.indexOf(s.turret), 1); }
      if (s.model) scene.remove(s.model);
      s.type = null; s.model = null; s.turret = null; s.ring.visible = true;
    }
    s.build = build; s.buildTime = bt;
    if (s.turret && tr) { s.turret.hp = tr[0]; s.turret.hpMax = tr[1]; s.turret.yaw = tr[2]; }
  });
  // bunkers: create / update / remove simple mirrors
  const seenB = new Set();
  for (const [id, x, z, hp, hpMax, dropping, unfolding, t, occ] of st.bk) {
    seenB.add(id);
    let b = BUNKERS.find(o => o.id === id);
    if (!b) {
      b = makeStructure('bunker', x, z, hpMax, BUNKER.radius); b.id = id; b.occ = []; b.gy = heightAt(x, z); b.cand = []; b.scan = 0; b.t = 0;
      b.model = bunkerModel(); b.model.position.set(x, b.gy - 0.2, z); scene.add(b.model); STRUCTS.push(b); BUNKERS.push(b);
      dustBurst(x, z, 11);
    }
    b.hp = hp; b.hpMax = hpMax; b.dropping = !!dropping; b.unfolding = !!unfolding; b.t = t;
    b.model.userData.body.scale.y = unfolding ? 0.15 + 0.85 * Math.min(1, t / BUNKER.unfold) : dropping ? 0.15 : 1;
    b.occ = occ.map(i => SQUADS.find(s => s.id === i)).filter(Boolean);
  }
  for (let i = BUNKERS.length - 1; i >= 0; i--) if (!seenB.has(BUNKERS[i].id)) { const b = BUNKERS[i]; b.alive = false; scene.remove(b.model); BUNKERS.splice(i, 1); STRUCTS.splice(STRUCTS.indexOf(b), 1); }
  WARN = st.warn.map(([x, z, kind, left]) => ({ x, z, kind, t: G.time, until: G.time + left }));
  // squads + members
  const seen = new Set();
  let o = 0;
  for (const h of st.sq) {
    const [id, dk, team, owner, hp, hpPer, rank, alive, ord, panic, inB, n, fragCd, reinCd] = h;
    seen.add(id);
    let s = SQUADS.find(q => q.id === id);
    if (!s) { s = makeSquad(UNITS[DEF_KEYS[dk]], team, mb[o] / 10, mb[o + 1] / 10, 0); s.id = id; for (const m of s.members) { m.x = NaN; } }
    Object.assign(s, { owner, hp, hpPer, rank, order: ORDERS[ord], panic: panic ? 1 : 0, fragCd, reinCd });
    s.inBunker = inB ? (BUNKERS.find(b => b.id === inB) || { id: inB, x: s.x, z: s.z }) : null;
    if (s.alive && !alive) { s.alive = false; s.selected = false; }
    while (s.members.length < n) s.members.push(makeMember(s, s.members.length, { x: 0, z: 0 }));
    s.members.length = n;
    let cx = 0, cz = 0, k = 0;
    for (const m of s.members) {
      const nx = mb[o] / 10, nz = mb[o + 1] / 10, ny = mb[o + 2] / 10, yaw = mb[o + 3] / 1000, fl = mb[o + 4];
      const wasAlive = m.alive;
      if (!(Math.abs(m.x - nx) < 12 && Math.abs(m.z - nz) < 12)) { m.x = nx; m.z = nz; m.y = ny; }   // first sight or a big jump: snap
      m.nx = nx; m.nz = nz; m.ny = ny; m.nyaw = yaw;
      m.alive = !!(fl & 1); m.hidden = !!(fl & 2); m.arriveKind = fl & 8 ? 'burrow' : fl & 16 ? 'warp' : null;
      if (!(fl & 4) || !s.air) m.gone = !!(fl & 4);
      if (wasAlive && !m.alive) { m.dead = 0; m.vy = 0; killFx(s, m); }
      else if (!m.alive && m.dead === undefined) m.dead = mb[o + 5] / 20;
      m.moving = mb[o + 6] / 100; m.aim = mb[o + 7] / 100;
      const shots = mb[o + 9];
      if (m.shots !== undefined && shots !== m.shots && m.alive && !m.hidden) shotFx(s, m, W_KEYS[mb[o + 12]], mb[o + 10] / 10, mb[o + 11] / 10, !!(fl & 32));
      m.shots = shots;
      m.arrive = mb[o + 13] / 100; m.bank = mb[o + 14] / 100;
      m.weapons = [W_KEYS[mb[o + 15]], W_KEYS[mb[o + 16]]].filter(Boolean); m.i = mb[o + 17];
      if (m.alive && !m.hidden) { cx += nx; cz += nz; k++; }
      o += MF;
    }
    if (k) { s.x = cx / k; s.z = cz / k; }
  }
  for (let i = SQUADS.length - 1; i >= 0; i--) if (!seen.has(SQUADS[i].id)) { SQUADS[i].alive = false; SQUADS[i].selected = false; SQUADS.splice(i, 1); }
  UI.dirty = true;
}
// per-frame on the guest: smooth motion between snapshots and play local-only effects
const VPROJ = [];
function guestPresent(dt) {
  G.time += dt;
  for (let i = EVENTS.length - 1; i >= 0; i--) if (EVENTS[i].t <= G.time) { const e = EVENTS[i]; EVENTS.splice(i, 1); e.fn(); }
  const k = Math.min(1, dt * 10);
  for (const s of SQUADS) for (const m of s.members) {
    if (m.nx === undefined) continue;
    if (!m.alive) { m.dead = (m.dead || 0) + dt; if (s.air && !m.gone) updateDead(s, m, dt); continue; }
    m.x += (m.nx - m.x) * k; m.z += (m.nz - m.z) * k;
    m.y = s.air ? m.y + (m.ny - m.y) * k : heightAt(m.x, m.z);
    m.yaw = angLerp(m.yaw, m.nyaw, k);
    m.walk += dt * s.def.speed * 2.6 / (s.def.scale || 1) * m.moving + (s.air ? dt * 2 : 0);
    m.recoil = Math.max(0, m.recoil - dt * 5);
    if (m.arrive < 1 && !m.hidden) {
      if (m.arriveKind === 'burrow' && Math.random() < 0.5) SMOKE.spawn(m.x + rand(-0.6, 0.6), m.y + 0.2, m.z + rand(-0.6, 0.6), rand(-1, 1), rand(1, 3), rand(-1, 1), 1.2, 0.6, 1.8, COL.dust, COL.dust2, 0.7, 2, 1);
      if (m.arriveKind === 'warp' && Math.random() < 0.7) FX.spawn(m.x + rand(-0.4, 0.4), m.y + rand(0, 2), m.z + rand(-0.4, 0.4), 0, rand(2, 6), 0, 0.4, 0.5, 0.1, COL.plasma, COL.purple, 1);
    }
  }
  updatePods(dt);
  updateLance(dt);
  baseVisuals(dt);
  for (const t of STRUCTS) if (t.kind === 'turret' && t.alive && t.model) { const h = t.model.userData.head; h.rotation.y = angLerp(h.rotation.y, t.yaw, Math.min(1, dt * 8)); }
  // visual-only projectiles and grenades
  for (let i = VPROJ.length - 1; i >= 0; i--) {
    const p = VPROJ[i]; p.life += dt;
    if (p.gren) {
      const kk = Math.min(1, p.life / p.dur);
      p.x = lerp(p.sx, p.gx, kk); p.z = lerp(p.sz, p.gz, kk); p.y = lerp(p.sy, p.gy + 0.2, kk) + Math.sin(kk * Math.PI) * 6;
      FX.spawn(p.x, p.y, p.z, 0, 0, 0, 0.12, p.plasma ? 0.6 : 0.3, 0.1, p.plasma ? COL.plasma : COL.fire, p.plasma ? COL.plasma2 : COL.fire2, 1);
      if (kk >= 1) { VPROJ.splice(i, 1); explosion(p.x, p.y, p.z, p.plasma ? 2.2 : 2.4, p.plasma ? 'plasma' : 'fire'); sfx('boom', p.x, p.z, 0.4); }
      continue;
    }
    const dx = p.tx - p.x, dy = p.ty - p.y, dz = p.tz - p.z, d = Math.hypot(dx, dy, dz), st = p.W.speed * dt;
    if (d <= st + 0.3 || p.life > 4) {
      VPROJ.splice(i, 1);
      const W = p.W;
      if (W.splash) { explosion(p.tx, p.ty, p.tz, W.splash * 0.8, W.fx === 'cannon' ? 'bio' : 'fire'); sfx('boom', p.tx, p.tz, 0.35); }
      else explosion(p.tx, p.ty, p.tz, W.fx === 'missile' ? 1.4 : 0.6, W.fx === 'missile' ? 'fire' : (W.color === 0xe58bff ? 'purple' : 'plasma'));
      continue;
    }
    p.x += dx / d * st; p.y += dy / d * st; p.z += dz / d * st;
    if (p.W.fx === 'rocket' || p.W.fx === 'missile') { FX.spawn(p.x, p.y, p.z, 0, 0, 0, 0.1, 0.6, 0.2, COL.flash, COL.fire, 1); SMOKE.spawn(p.x, p.y, p.z, rand(-0.3, 0.3), rand(0.2, 0.6), rand(-0.3, 0.3), 1, 0.3, 1.2, COL.smoke, COL.smoke, 0.5, -0.3, 1); }
    else FX.spawn(p.x, p.y, p.z, 0, 0, 0, 0.12, p.W.fx === 'cannon' ? 1.6 : 0.7, 0.2, p.col, p.col, 1);
  }
  // the host stopped talking for a while
  if (NET.lastSnap && performance.now() - NET.lastSnap > 6000 && !G.over) netLost();
}
// redraw one shot from snapshot data (muzzle, tracer or projectile, sound)
function shotFx(s, m, wkey, fx, fz, air) {
  const W = WEAPONS[wkey]; if (!W) return;
  m.recoil = 1;
  const sc = (s.def.scale || 1) * visK(), h = (MUZ_H[s.def.rig] || 1) * sc;
  const fy = Math.sin(m.yaw), fzz = Math.cos(m.yaw);
  const mx = m.x + fy * 0.6 * sc, my = m.y + h, mz = m.z + fzz * 0.6 * sc;
  const ty = heightAt(fx, fz) + (air ? 11 : 1.1);
  const col = W.color !== undefined ? (W._c || (W._c = new THREE.Color(W.color))) : COL.flash;
  sfx(W.snd, m.x, m.z);
  if (W.fx === 'tracer' || W.fx === 'tracerSoft') { muzzle(mx, my, mz, col, W.fx === 'tracerSoft' ? 0.35 : 0.7); TR.add(mx, my, mz, fx + rand(-0.3, 0.3), ty + rand(-0.3, 0.3), fz + rand(-0.3, 0.3), col, W.fx === 'tracerSoft' ? 120 : 190); }
  else if (W.fx === 'pellets') { muzzle(mx, my, mz, col, 1.0); for (let i = 0; i < 4; i++) TR.add(mx, my, mz, fx + rand(-0.8, 0.8), ty + rand(-0.5, 0.5), fz + rand(-0.8, 0.8), col, 150, 0.25); }
  else if (W.fx === 'melee') SMOKE.spawn(fx, ty, fz, rand(-1, 1), 1, rand(-1, 1), 0.4, 0.3, 0.6, COL.blood, COL.smoke, 0.8, 3, 1);
  else { muzzle(mx, my, mz, col, 0.9); VPROJ.push({ x: mx, y: my, z: mz, tx: fx, ty, tz: fz, W, col, life: 0 }); }
}
function killFx(s, m) {
  const y = m.y + (s.air ? 0 : 1);
  const c = s.team === TEAM_E ? (s.def.rig === 'thrall' ? COL.plasma : COL.blood) : COL.smokeD;
  for (let i = 0; i < 6; i++) SMOKE.spawn(m.x, y, m.z, rand(-1.5, 1.5), rand(0.5, 2.5), rand(-1.5, 1.5), 0.6, 0.3, 0.8, c, COL.smoke, 0.7, 4, 1);
  if (s.def.rig === 'warden') explosion(m.x, m.y + 1.5, m.z, 2.5, 'plasma');
  if (s.def.rig === 'beast') explosion(m.x, m.y + 1.2, m.z, 2.5, 'fire');
}
function guestEvent(e) {
  switch (e[0]) {
    case 'pod': { const [, sx, sy, sz, tx, ty, tz, dur, yaw, tlx, tlz] = e; PODS.push({ x: sx, y: sy, z: sz, sx, sy, sz, tx, ty, tz, t: 0, dur, landed: false, lt: 0, s: null, m: null, open: 0, heat: 1, tilt: { x: tlx, z: tlz }, yaw }); sfx('whoosh', tx, tz, 0.7); break; }
    case 'lance': lanceFx(e[1], e[2]); break;
    case 'tel': telegraphFx(e[1], e[2], e[3], e[4]); break;
    case 'gren': { const [, sx, sy, sz, gx, gz, kind, dur] = e; VPROJ.push({ gren: true, plasma: kind === 'plasmaGren', sx, sy, sz, gx, gz, gy: heightAt(gx, gz), dur, life: 0, x: sx, y: sy, z: sz }); break; }
    case 'sdx': explosion(e[1], heightAt(e[1], e[2]) + 2, e[2], e[3]); sfx('boom', e[1], e[2], 1.5); break;
    case 'msg': radio(e[1], e[2], e[3]); break;
    case 'ban': banner(e[1], e[2], e[3]); break;
    case 'sfx': sfx(e[1]); break;
    case 'end': endGame(e[1]); break;
  }
}

// ---------- lobby (menu) ----------
function lobbyStatus(t) { $('coopStatus').textContent = t; }
function initLobby() {
  $('btnCoopHost').onclick = async () => {
    initAudio();
    if (NET.role !== 'solo') return;
    try { await netHost(lobbyStatus); $('coopCode').textContent = NET.code; $('coopCodeWrap').style.display = 'flex'; }
    catch (e) { NET.role = 'solo'; lobbyStatus(e.message || 'Could not start hosting. Multiplayer needs the web version (not the claude.ai preview).'); }
  };
  $('btnCoopJoin').onclick = async () => {
    initAudio();
    const code = $('coopInput').value; if (code.trim().length < 5) return lobbyStatus('Enter the 5-letter code from your teammate.');
    try { await netJoin(code, lobbyStatus); $('coopHostRow').style.display = 'none'; }
    catch (e) { NET.role = 'solo'; G.me = 0; ACTOR = 0; }
  };
  $('btnCoopStart').onclick = () => {
    if (NET.role !== 'host' || !NET.partner) return;
    const mine = myAccent(); let theirs = NET.partnerCol || 0x3fa0ff;
    if (theirs === mine) theirs = mine === 0x3a74c4 ? 0xc2682a : 0x3a74c4;
    setPlayerColors(mine, theirs);
    NET.mode = 'onslaught';
    netSend({ k: 'start', mode: 'onslaught', cols: [mine, theirs] });
    startGame('onslaught');
  };
  $('coopInput').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); });
}
// the co-op share-control toggle in the top-left bar
function toggleShare() { if (NET.role === 'solo' && !SPLIT.on) return; act('share', { on: !G.share[G.me] }); }
