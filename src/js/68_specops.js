// ---------- Spec Ops: six operators, one hellpod each, sabotage a landed Ascendancy warship and extract ----------
WEAPONS.dmr = { range: 30, dmg: 24, cd: 0.9, type: 'small', fx: 'tracer', ground: 1, air: 1, color: 0xfff0b0, snd: 'rifle' };
UNITS.operator = {
  name: 'NightWatch Operator', short: 'Operator', team: TEAM_P, count: 1, hp: 300, speed: 3.7, armor: 'inf', rig: 'trooper',
  spacing: 1, cost: 0, pop: 0, vision: 30, regen: true, loadout: [['rifle']],
};
// smaller enemy groups so fights are squad-scale
UNITS.so_thrall = { ...UNITS.thrall, count: 3, name: 'Officer Patrol' };
UNITS.so_warden = { ...UNITS.warden, count: 1, hp: 650, name: 'Juggernaut' };
UNITS.so_seraph = { ...UNITS.seraph, count: 1, name: 'Strike UAV' };

const SO_WEAPONS = {
  rifle:   { name: 'Rifle', mag: 30, spares: 3, rel: 2.1, empty: 2.7, chamber: true, desc: 'All-rounder · 30-rd mags' },
  shotgun: { name: 'Shotgun', mag: 8, spares: 3, rel: 2.6, empty: 3.2, chamber: true, desc: 'Close quarters · 8 shells' },
  smg:     { name: 'Silenced SMG', mag: 30, spares: 3, rel: 1.9, empty: 2.5, chamber: true, desc: 'Fast, quiet · 30-rd mags' },
  dmr:     { name: 'Marksman', mag: 15, spares: 3, rel: 2.3, empty: 2.9, chamber: true, desc: 'Long range · 15-rd mags' },
  sniper:  { name: 'Sniper', mag: 5, spares: 4, rel: 2.8, empty: 3.4, chamber: true, desc: 'Extreme range · 5-rd mags · sidearm up close' },
  rocket:  { name: 'Launcher', mag: 1, spares: 3, rel: 3.2, empty: 3.2, chamber: false, desc: 'Anti-armor · 4 rockets' },
  pistol:  { name: 'Sidearm', mag: 12, spares: Infinity, rel: 1.4, empty: 1.7, chamber: true },   // 12+1, unlimited mags
};
const SO_CALLSIGNS = ['Vance', 'Okoro', 'Brandt', 'Ilyin', 'Reyes', 'Kessler'], SO_CALLSIGNS2 = ['Hale', 'Marsh', 'Dune', 'Kovac', 'Silas', 'Ward'];
const SO = { on: false, ops: [], loadout: Array(6).fill('smg') };   // default: everyone on silenced SMGs
SO.loadout2 = SO.loadout.slice();
for (const [k, key] of [['loadout', 'hellpods.soLoadout.v2'], ['loadout2', 'hellpods.soLoadout2.v2']]) try { const l = JSON.parse(localStorage.getItem(key) || 'null'); if (Array.isArray(l) && l.length === 6 && l.every(w => SO_WEAPONS[w])) SO[k] = l; } catch (e) {}
const myOps = () => SO.ops.filter(o => (o.owner || 0) === G.me);   // split screen: each player has their own six

// ---------- models ----------
// the exfil bird: NightWatch's dark helicopter, red / green nav lights, a white belly light
function dropshipModel() {
  const g = new THREE.Group();
  const hull = celMat(0x30343a), dark = celMat(0x16181b);
  g.add(hM(new THREE.BoxGeometry(2.8, 2.4, 7.4), hull, 0, 0, 0));
  g.add(hM(new THREE.BoxGeometry(2.3, 1.7, 2.2), dark, 0, 0.1, 4.4));
  g.add(hM(new THREE.BoxGeometry(2.2, 0.7, 1.6), SMAT.glass, 0, 0.6, 4.9, -0.35, 0, 0));
  g.add(hM(new THREE.BoxGeometry(0.6, 0.6, 6.4), hull, 0, 0.5, -6.6));
  g.add(hM(new THREE.BoxGeometry(0.2, 2.2, 1.3), hull, 0, 1.5, -9.4));
  for (const s of [-1, 1]) g.add(hM(new THREE.BoxGeometry(0.16, 0.16, 5.4), dark, s * 1.2, -1.7, 0));
  const rotor = new THREE.Group(); rotor.position.set(0, 1.75, 0);
  rotor.add(hM(new THREE.BoxGeometry(15, 0.06, 0.45), dark, 0, 0, 0)); rotor.add(hM(new THREE.BoxGeometry(0.45, 0.06, 15), dark, 0, 0, 0)); g.add(rotor);
  g.add(hM(new THREE.SphereGeometry(0.16, 8, 6), glowMat(0xff2a4a, 3), -1.45, 0, 1.8)); g.add(hM(new THREE.SphereGeometry(0.16, 8, 6), glowMat(0x3cf28a, 3), 1.45, 0, 1.8));
  g.add(hM(new THREE.SphereGeometry(0.3, 8, 6), glowMat(0xf4f8ff, 2), 0, -1.3, 1.5));
  g.userData.rotor = rotor;
  g.rotation.order = 'YXZ';
  return g;
}

// ---------- staging (loadout screen) ----------
function buildStaging() {
  const el = $('soCards'); el.innerHTML = '';
  const players = SPLIT.want ? [0, 1] : [0];
  for (const p of players) {
    const lo = p ? SO.loadout2 : SO.loadout, names = p ? SO_CALLSIGNS2 : SO_CALLSIGNS, key = p ? 'hellpods.soLoadout2.v2' : 'hellpods.soLoadout.v2';
    if (players.length > 1) { const h = document.createElement('div'); h.className = 'sohdr'; h.textContent = `PLAYER ${p + 1} · ${p ? 'RIGHT' : 'LEFT'} SIDE`; h.style.color = p ? '#5ab4ff' : 'var(--accent)'; el.appendChild(h); }
    lo.forEach((w, i) => {
      const card = document.createElement('div'); card.className = 'socard panel';
      card.innerHTML = `<div class="ptitle">${i + 1} · ${names[i]}</div><div class="sow"></div><div class="small sod">${SO_WEAPONS[w].desc}</div>`;
      const wrap = card.querySelector('.sow');
      for (const k of ['rifle', 'shotgun', 'smg', 'dmr', 'sniper', 'rocket']) {
        const b = document.createElement('button'); b.className = 'btn' + (k === w ? ' active' : ''); b.textContent = SO_WEAPONS[k].name;
        b.onclick = () => { lo[i] = k; try { localStorage.setItem(key, JSON.stringify(lo)); } catch (e) {} buildStaging(); sfx('click'); };
        wrap.appendChild(b);
      }
      el.appendChild(card);
    });
  }
  document.getElementById('staging').classList.toggle('two', players.length > 1); document.body.classList.toggle('staging2', players.length > 1);
  // preview squad in the background mirrors the picks
  if (typeof SHOWCASE !== 'undefined' && SHOWCASE) SHOWCASE.members.forEach((m, i) => { m.weapons = [SO.loadout[i] === 'dmr' ? 'rifle' : SO.loadout[i]]; });
}

// ---------- mission setup ----------
function initSpecOps() {
  SO.on = true;
  Object.assign(SO, { phase: 'infil', plant: 0, boomT: 0, reinf: 4, supply: 2, supplyCd: 0, crates: [], alarm: false, nextReinf: 0, extracted: 0, dropship: null, tick: 0, dropIdx: -1, deaths: 0 });
  SO.ops = SO.loadout.map((w, i) => ({ i, owner: 0, name: SO_CALLSIGNS[i], weapon: w, squad: null, status: 'ready', redeployT: 0 }));
  if (SPLIT.on) {   // split screen: player 2 brings their own six; a little more support for twelve operators
    SO.ops.push(...SO.loadout2.map((w, i) => ({ i: i + 6, owner: 1, name: SO_CALLSIGNS2[i], weapon: w, squad: null, status: 'ready', redeployT: 0 })));
    SO.reinf = 6; SO.supply = 3;
  }
  // leave the planet surface behind: hide the outdoor world, firebase and sky; light the interior
  for (const o of WORLD_OBJS) o.visible = false;
  BASE.alive = false; BASE.members[0].alive = false; BASE.model.visible = false;
  for (const s of BASE.slots) s.plate.visible = false;
  for (const s of BASE.sockets) s.ring.visible = false;
  for (const o of BASE.extra || []) o.visible = false;
  SMOKE_SRC.length = 0;
  SKY.visible = false;
  scene.background = new THREE.Color(0x07060c);
  scene.fog = new THREE.FogExp2(0x0d0b16, 0.0022);
  hemi.color.setHex(0xb8c2e8); hemi.groundColor.setHex(0x2a2638); hemi.intensity = 1.0;
  sun.color.setHex(0xe8eeff); sun.intensity = 2.2;
  FLAT_WORLD = true; SO_NAV = true;
  fowPass.uniforms.uOn.value = 0;
  lvBuild(); lvRender();
  // minimap: the ship's deck plan
  MM_EXT = 96; soMinimapBg();
  // garrison (tile coordinates): reactor guards, spine, side rooms, hangar; port / starboard / duct patrols
  // garrison: placed by room, so it follows this mission's generated deck plan
  const at = (c, r) => lvCenter(c, r);
  const guard = (def, tile) => { if (!tile) return null; const p = at(...tile); const q = makeSquad(def, TEAM_E, p.x, p.z, rand(0, 6)); q.order = 'idle'; q.ax = p.x; q.az = p.z; return q; };
  const R = LV.rooms.find(r => r.role === 'reactor'), Hg = LV.rooms.find(r => r.role === 'hangar'), others = LV.rooms.filter(r => r.role === 'room').sort(() => Math.random() - 0.5);
  const nearPlant = () => { const [pc, pr] = lvTile(LV.reactor.x, LV.reactor.z); for (let t = 0; t < 40; t++) { const c = pc + Math.round(rand(-2, 2)), r = pr + Math.round(rand(-2, 2)); if (lvAt(c, r) === '.') return [c, r]; } return lvRoomTile(R); };
  for (let k = 0; k < 3; k++) guard(UNITS.so_thrall, lvRoomTile(R));
  guard(UNITS.so_warden, nearPlant());
  guard(UNITS.so_thrall, lvRoomTile(Hg)); guard(UNITS.so_warden, lvRoomTile(Hg));
  for (const r of others.slice(0, Math.min(others.length, 5))) guard(UNITS.so_thrall, lvRoomTile(r));
  // patrols walk between random rooms (they path around walls themselves)
  for (let k = 0; k < 3; k++) {
    const stops = LV.rooms.filter(r => r !== R).sort(() => Math.random() - 0.5).slice(0, 4).map(lvRoomTile).filter(Boolean);
    if (stops.length < 2) continue;
    const q = guard(UNITS.so_thrall, stops[0]); if (q) { q.patrol = stops.map(t => at(...t)); q.pi = 1; }
  }
  buildRoster();
  CAM.minD = 8; CAM.maxD = 100; CAM.tilt = 0.25; // a more top-down view so walls don't hide the squad
  CAM.x = 0; CAM.z = 0; CAM.zoomT = 95; CAM.dist = 95;
}
function soMinimapBg() {
  const c = mmBg.getContext('2d'), W = mmBg.width;
  c.fillStyle = '#07060c'; c.fillRect(0, 0, W, W);
  for (let r = 0; r < LV.H; r++) for (let col = 0; col < LV.W; col++) {
    const ch = LV.g[r][col]; if (ch === ' ') continue;
    const p = lvCenter(col, r), a = toMM(p.x - LV.T / 2, p.z - LV.T / 2), b = toMM(p.x + LV.T / 2, p.z + LV.T / 2);
    c.fillStyle = ch === '#' ? '#4a4270' : ch === 'c' ? '#3a3552' : ch === 'o' ? '#5fd8ff' : '#24222e';
    c.fillRect(a.x, a.y, b.x - a.x + 0.5, b.y - a.y + 0.5);
  }
}

// ---------- operators ----------
function opAmmo(w) {
  const A = SO_WEAPONS[w], P = SO_WEAPONS.pistol;
  return { w, loaded: A.mag + (A.chamber ? 1 : 0), spares: A.spares, rel: 0, relKind: null, pistol: false, pLoaded: P.mag + 1, pSpares: P.spares, lastShot: -99 };
}
function deployOp(i, x, z) {
  const op = SO.ops[i];
  if (!op || op.status === 'field' || op.status === 'inbound') return false;
  if (op.status === 'kia') {
    if (SO.reinf <= 0) { say('No reinforcements left.', true); return false; }
    if (op.redeployT > 0) { say(`${op.name} can redeploy in ${Math.ceil(op.redeployT)}s.`, true); return false; }
    SO.reinf--;
  }
  x = clamp(x, -MAP_HALF + 5, MAP_HALF - 5); z = clamp(z, -MAP_HALF + 5, MAP_HALF - 5);
  // pods breach the hull onto open deck; the reactor chamber is shielded
  const bad = !soWalk(x, z) ? 'Pick open floor: pods can\'t land on walls or racks.' : LV.noDrop(x, z) ? 'The server vault is hardened: breach outside it.' : null;
  if (bad) { say(bad, true); if (op.status === 'kia') SO.reinf++; return false; }
  const s = makeSquad(UNITS.operator, TEAM_P, x, z, rand(0, 6));
  s.op = op; s.ax = x; s.az = z; s.owner = op.owner || 0;
  const m = s.members[0];
  m.hidden = true; m.weapons = [op.weapon]; m.ammo = opAmmo(op.weapon);
  if (!SO.ops.some(o => o.squad && o !== op && o.owner === op.owner)) { CAM.x = x; CAM.z = z; CAM.zoomT = 30; } // first drop: close in on the squad
  op.squad = s; op.status = 'inbound';
  launchPod(x, z, s, m, false, rand(0, 6.28));
  G.dropped++;
  radio(`${op.name}: ${['Dropping!', 'Feet first!', 'Pod away!', 'See you on the ground.'][Math.floor(rand(0, 4))]}`, false, op.name.toUpperCase());
  return true;
}
function dropSupply(x, z) {
  if (SO.supply <= 0) return say('No supply pods left.', true);
  if (SO.supplyCd > 0) return say(`Supply pod ready in ${Math.ceil(SO.supplyCd)}s.`, true);
  if (!soWalk(x, z)) return say('Pick open floor for the supply pod.', true);
  SO.supply--; SO.supplyCd = 30;
  launchPod(x, z, null, null, false, rand(0, 6.28));
  const p = PODS[PODS.length - 1]; p.crate = true;
  SO.crates.push({ pod: p, x, z, uses: 6 });
  radio('Supply pod inbound: ammo for anyone who reaches it.');
  return true;
}
function inShip(x, z) { return !soWalk(x, z) || LV.noDrop(x, z); }

// ---------- ammunition (hooked from memberFire) ----------
function ammoGate(s, m) {
  const A = m.ammo;
  if (A.rel > 0) { m.cd = 0.2; m.aimT = 0; return false; }
  if (!A.pistol) {
    if (A.loaded > 0) { m.weapons = A.w === 'sniper' && A.pLoaded > 0 ? ['sniper', 'pistol'] : [A.w]; return true; }
    if (A.spares > 0) { startReload(s, m, false); return false; }
    A.pistol = true;
    radio(`${s.op ? s.op.name : 'Operator'}: Out of ammo, switching to sidearm!`, true, s.op ? s.op.name.toUpperCase() : 'OPERATOR');
  }
  if (A.pLoaded > 0) { m.weapons = ['pistol']; return true; }
  startReload(s, m, true); return false;   // the sidearm never runs dry
}
function startReload(s, m, pistol, tactical = false) {
  const A = m.ammo, W = SO_WEAPONS[pistol ? 'pistol' : A.w];
  A.rel = tactical ? W.rel : W.empty; A.relKind = { pistol, tactical };
  m.cd = A.rel; m.aimT = 0;
  if (Math.random() < 0.35 && s.op) radio(`${s.op.name}: Reloading!`, false, s.op.name.toUpperCase());
}
function finishReload(m) {
  const A = m.ammo, k = A.relKind; A.rel = 0; A.relKind = null;
  if (k.pistol) { const W = SO_WEAPONS.pistol; A.pLoaded = W.mag + (A.pLoaded > 0 ? 1 : 0); A.pSpares--; return; }
  const W = SO_WEAPONS[A.w];
  // a reload with a round still chambered keeps it: 30 + 1
  A.loaded = W.mag + (W.chamber && A.loaded > 0 ? 1 : 0);
  A.spares--;
}
function ammoSpend(m, key) { m.ammo.lastShot = G.time; if (key === 'pistol') m.ammo.pLoaded--; else m.ammo.loaded--; }

// ---------- per-frame mission logic ----------
function updateSpecOps(dt) {
  if (!SO.on || G.over) return;
  SO.supplyCd = Math.max(0, SO.supplyCd - dt);
  for (const rg of LV.rings) rg.rotation.z += dt * 0.7;
  // walls and crates are solid for everyone on foot
  for (const q of SQUADS) if (q.alive && !q.air) { lvCollide(q, 0.6); for (const m of q.members) if (m.alive && !m.hidden) lvCollide(m); }
  // operators: status, reloads, tactical reloads, crates
  for (const op of SO.ops) {
    const s = op.squad;
    if (op.status === 'kia') { op.redeployT = Math.max(0, op.redeployT - dt); continue; }
    if (!s || op.status === 'extracted') continue;
    if (!s.alive) {
      op.status = 'kia'; op.redeployT = 25; op.squad = null; SO.deaths++;
      radio(`${op.name} is down!`, true, 'SQUAD');
      continue;
    }
    const m = s.members[0];
    if (op.status === 'inbound' && !m.hidden) op.status = 'field';
    if (!m.ammo) continue;
    const A = m.ammo;
    if (A.rel > 0) { A.rel -= dt; m.aimT = 0; if (A.rel <= 0) finishReload(m); }
    else if (!A.pistol && A.loaded < SO_WEAPONS[A.w].mag * 0.5 && A.spares > 0 && !s.engage && G.time - A.lastShot > 3) startReload(s, m, false, true);
    else if (A.pLoaded <= 0 && G.time - A.lastShot > 1.2) startReload(s, m, true, true);   // top up an empty sidearm
    for (const cr of SO.crates) {
      if (cr.uses <= 0 || !cr.pod.landed || dist2(m.x, m.z, cr.x, cr.z) > 4.5 * 4.5) continue;
      const W = SO_WEAPONS[A.w];
      if (A.spares >= W.spares && !A.pistol) continue;
      A.spares = W.spares; A.pSpares = SO_WEAPONS.pistol.spares;
      if (A.pistol) { A.pistol = false; A.loaded = 0; }
      cr.uses--; sfx('done');
      radio(`${op.name}: Restocked.`, false, op.name.toUpperCase());
      if (cr.uses <= 0) { cr.pod.crate = false; cr.pod.lt = 22; }
    }
  }
  SO.tick -= dt;
  if (SO.tick <= 0) {
    SO.tick = 1;
    for (const q of SQUADS) if (q.alive && q.patrol && q.order === 'idle' && !q.engage) {
      const p = q.patrol[q.pi++ % q.patrol.length]; q.order = 'amove'; q.tx = p.x; q.tz = p.z; q.path = null;
    }
    if (!SO.alarm && SQUADS.some(q => q.alive && q.team === TEAM_E && q.engage && q.engage.team === TEAM_P)) {
      SO.alarm = true; SO.nextReinf = G.time + 30;
      radio('You\'re spotted, fight it out! SENTINEL knows you\'re inside. Expect phase-ins.', true, 'OVERWATCH'); nwVoice('baseHit'); sfx('alert');
    }
    // reinforcements warp in on open deck near (but out of sight of) the squad
    if (SO.alarm && G.time >= SO.nextReinf) {
      SO.nextReinf = G.time + (SO.phase === 'escape' ? 18 : 30);
      const field = SO.ops.filter(o => o.status === 'field' && o.squad);
      if (field.length && SQUADS.filter(q => q.alive && q.team === TEAM_E).length < 30) {
        const t = field[Math.floor(rand(0, field.length))].squad;
        for (let tries = 0; tries < 40; tries++) {
          const a = rand(0, Math.PI * 2), d = rand(16, 26), x = t.x + Math.sin(a) * d, z = t.z + Math.cos(a) * d;
          if (!soWalk(x, z) || losClear(t.x, t.z, x, z)) continue;
          telegraphArrival(UNITS.so_thrall, x, z, 'warp', 3, { order: 'amove', tx: t.x, tz: t.z, path: null });
          break;
        }
      }
    }
  }
  // objective: plant charges at the reactor core
  const R = LV.reactor, Z = LV.lz;
  if (SO.phase === 'infil') {
    const on = SO.ops.some(o => o.status === 'field' && o.squad && dist2(o.squad.x, o.squad.z, R.x, R.z) < R.r ** 2);
    SO.plant = on ? SO.plant + dt : Math.max(0, SO.plant - dt * 0.5);
    if (SO.plant >= 8) {
      SO.phase = 'escape'; SO.boomT = 75; SO.alarm = true; SO.nextReinf = G.time + 6;
      banner('CHARGES SET', 'Get to the loading dock · the archive vault blows in 75 seconds', 5);
      nwVoice('plant');
      radio('Charge set, get clear! Seventy-five seconds. Fall back to the loading dock, move!', true, 'OVERWATCH'); sfx('alert');
      WARN.push({ x: Z.x, z: Z.z, t: G.time, until: G.time + 80, kind: 'warp' });
    }
  } else if (SO.phase === 'escape') {
    SO.boomT -= dt;
    if (Math.random() < dt * 1.5) { const a = rand(0, 6.28), d = rand(0, 12); explosion(R.x + Math.sin(a) * d, rand(1, 6), R.z - 10 + Math.cos(a) * d, rand(1.5, 3), 'plasma'); }
    if (SO.boomT <= 30 && !SO.dropship) {
      const d = dropshipModel(); scene.add(d);
      SO.dropship = { m: d, t: 0 };
      radio('Exfil bird inbound to the loading dock. Thirty seconds, don\'t stop!', false, 'EXFIL'); nwVoice('exfil');
    }
    if (SO.dropship) {
      const D = SO.dropship; D.t += dt;
      const k = Math.min(1, D.t / 7), e = 1 - (1 - k) ** 3;
      D.m.position.set(Z.x, lerp(70, 4.5, e) + Math.sin(G.time * 1.6) * 0.2, Z.z + 2); D.m.rotation.y = Math.PI; D.m.userData.rotor.rotation.y += dt * 24;
      // once it's down, anyone who reaches the pad climbs aboard right away
      if (k >= 1) for (const o of SO.ops) {
        if (o.status !== 'field' || !o.squad || dist2(o.squad.x, o.squad.z, Z.x, Z.z) > (Z.r + 2) ** 2) continue;
        o.status = 'extracted'; SO.extracted++;
        for (const m of o.squad.members) m.hidden = true; o.squad.alive = false; o.squad.selected = false;
        radio(`${o.name} is aboard!`, false, 'EXFIL');
      }
      if (k >= 1 && Math.random() < 0.4) SMOKE.spawn(Z.x + rand(-6, 6), 0.3, Z.z + rand(-6, 6), rand(-4, 4), 0.5, rand(-4, 4), 1.2, 1, 3, COL.dust, COL.dust2, 0.35, 0, 1.5);
    }
    if (SO.boomT <= 0) detonateShip();
  }
  if (SO.dropship && SO.dropship.leaving) { const M = SO.dropship.m; M.position.y += dt * 14; M.rotation.x = -0.1; }
  if (SO.phase !== 'done' && SO.ops.every(o => o.status === 'kia') && (SO.reinf <= 0 || SO.phase === 'escape')) endSpecOps(false);
}
function detonateShip() {
  SO.phase = 'done';
  const Z = LV.lz, R = LV.reactor;
  const inLZ = SO.ops.filter(o => o.status === 'field' && o.squad && dist2(o.squad.x, o.squad.z, Z.x, Z.z) < (Z.r + 2) ** 2);
  SO.extracted += inLZ.length;
  for (const o of inLZ) { o.status = 'extracted'; for (const m of o.squad.members) m.hidden = true; o.squad.alive = false; o.squad.selected = false; }
  if (SO.dropship) SO.dropship.leaving = true;
  // the blast rolls from the reactor toward the stern
  for (let i = 0; i < 16; i++) later(0.4 + i * 0.16, () => explosion(rand(-60, 60), rand(1, 6), R.z - 6 + i * 6, rand(6, 10), i % 3 ? 'fire' : 'plasma'));
  later(0.6, () => { shockRing(R.x, R.z, 120, 0xbff4ff, 1.4); CAM.shake = 1.4; sfx('lance', R.x, R.z, 2); sfx('boom', R.x, R.z, 2); });
  later(1.6, () => { for (const q of SQUADS) if (q.alive) damageSquad(q, 1e6, null); });
  later(4, () => endSpecOps(SO.extracted > 0));
}
function endSpecOps(win) {
  if (G.over) return;
  SO.phase = 'done';
  G.over = true; setMode(null);
  setTimeout(() => {
    $('menu').style.display = 'flex'; $('menuMain').style.display = 'none'; $('staging').style.display = 'none'; $('end').style.display = 'block'; document.body.classList.add('menu');
    const time = `${Math.floor(G.time / 60)}:${String(Math.floor(G.time % 60)).padStart(2, '0')}`;
    $('endTitle').textContent = win ? 'MISSION COMPLETE' : 'MISSION FAILED';
    $('endTitle').style.color = win ? '#f3ede2' : '#ff8a7a';
    $('endTag').textContent = win ? `SPEC OPS · ARCHIVE DESTROYED · ${SO.extracted} OF 6 EXTRACTED` : 'SPEC OPS · SQUAD LOST';
    $('endSub').innerHTML = [[`${SO.extracted}/${SO.ops.length}`, 'Extracted'], [G.kills, 'Kills'], [SO.deaths, 'Casualties'], [time, 'Time']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  }, 1500);
}

// ---------- HUD: objective bar, roster cards, helmet-cam feed ----------
function buildRoster() {
  const el = $('soRoster'); el.innerHTML = '';
  myOps().forEach((op, n) => {
    const i = op.i;
    const c = document.createElement('div'); c.className = 'opcard'; c.dataset.i = i;
    c.innerHTML = `<div class="oph"><b>${n + 1}</b> ${op.name}<span class="opw">${SO_WEAPONS[op.weapon].name}</span></div>
      <div class="ophp"><i></i></div><div class="opam"></div><div class="opst"></div>`;
    c.onclick = () => opCardTap(i);
    el.appendChild(c);
  });
}
function opCardTap(i) {
  const op = SO.ops[i]; initAudio();
  if (op.status === 'field' && op.squad) {
    const now = performance.now();
    if (SELECTION.length === 1 && SELECTION[0] === op.squad && now - (SO.lastTap || 0) < 400) centerOn([op.squad]);
    setSelection([op.squad]); SO.lastTap = now; sfx('click');
    return;
  }
  if (op.status === 'ready' || (op.status === 'kia' && SO.reinf > 0 && op.redeployT <= 0)) { SO.dropIdx = i; setMode('opdrop'); return; }
  if (op.status === 'kia') say(SO.reinf <= 0 ? 'No reinforcements left.' : `${op.name} can redeploy in ${Math.ceil(op.redeployT)}s.`, true);
}
function updateSOHud() {
  const obj = SO.phase === 'infil' ? (SO.plant > 0 ? `Planting charges… ${Math.round(SO.plant / 8 * 100)}%` : 'Fight to the archive server and plant charges')
    : SO.phase === 'escape' ? (SO.boomT > 30 ? 'Fall back to the loading dock' : 'Exfil bird at the dock: get aboard!') : 'Mission over';
  $('soObjT').textContent = obj;
  $('soTimer').textContent = SO.phase === 'escape' ? `${Math.floor(SO.boomT / 60)}:${String(Math.max(0, Math.floor(SO.boomT % 60))).padStart(2, '0')}` : '';
  $('soReinf').textContent = SO.reinf; $('soSupply').textContent = SO.supply;
  $('soSupplyBtn').classList.toggle('dis', SO.supply <= 0 || SO.supplyCd > 0);
  $('soSupplyBtn').classList.toggle('active', G.mode === 'supply');
  const cards = $('soRoster').children;
  myOps().forEach((op, n) => {
    const i = op.i, c = cards[n]; if (!c) return;
    const s = op.squad, m = s && s.members[0];
    c.classList.toggle('sel', !!(s && s.selected));
    c.classList.toggle('dead', op.status === 'kia');
    c.classList.toggle('arm', G.mode === 'opdrop' && SO.dropIdx === i);
    c.querySelector('.ophp i').style.width = (s && s.alive ? s.hp / (s.hpPer * s.count) * 100 : 0) + '%';
    let am = '', st = '';
    if (m && m.ammo) {
      const A = m.ammo, W = SO_WEAPONS[A.pistol ? 'pistol' : A.w];
      const ld = A.pistol ? A.pLoaded : A.loaded, sp = A.pistol ? A.pSpares : A.spares;
      const cham = W.chamber && ld > W.mag ? `${ld - 1}<small>+1</small>` : `${ld}`;
      am = `<span class="${ld === 0 ? 'low' : ''}">${cham}</span><span class="mags">${sp === Infinity ? '∞' : '▮'.repeat(Math.max(0, sp)) + `<em>${'▯'.repeat(Math.max(0, W.spares - sp))}</em>`}</span>${A.pistol ? '<span class="pist">SIDEARM</span>' : ''}`;
      st = A.rel > 0 ? 'Reloading…' : s.engage ? 'Engaging' : s.order === 'move' || s.order === 'amove' ? 'Moving' : 'Holding';
      if (inCover(m) && !(s.order === 'move' || s.order === 'amove')) st += ' · in cover';
    }
    if (op.status === 'ready') st = 'Tap, then tap the map to drop';
    if (op.status === 'inbound') st = 'Pod inbound';
    if (op.status === 'extracted') st = 'Extracted';
    if (op.status === 'kia') st = SO.reinf <= 0 ? 'KIA' : op.redeployT > 0 ? `KIA · redeploy ${Math.ceil(op.redeployT)}s` : 'KIA · tap to redeploy';
    c.querySelector('.opam').innerHTML = am;
    c.querySelector('.opst').textContent = st;
  });
  // feed label
  const t = feedTarget();
  $('soFeedName').textContent = t ? `${t.op.name.toUpperCase()} · HELMET CAM ${t.op.i % 6 + 1}` : 'NO SIGNAL';
  $('soFeed').classList.toggle('nosig', !t);
  $('soFeedClock').textContent = `${String(Math.floor(G.time / 60)).padStart(2, '0')}:${String(Math.floor(G.time % 60)).padStart(2, '0')}:${String(Math.floor((G.time % 1) * 30)).padStart(2, '0')}`;
}
function feedTarget() {
  const sel = SELECTION.find(s => s.op && s.alive && !s.members[0].hidden);
  if (sel) return sel;
  const f = myOps().find(o => o.status === 'field' && o.squad && o.squad.alive && !o.squad.members[0].hidden);
  return f ? f.squad : null;
}
const feedCam = new THREE.PerspectiveCamera(70, 1, 0.08, 500);
let feedNoiseT = 0;
function renderFeed(dt) {
  const t = feedTarget(); if (!t) return;
  const box = $('soFeed').getBoundingClientRect();
  if (box.width < 10) return;
  const m = t.members[0], yaw = m.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
  const bob = Math.sin(m.walk * 2) * 0.03 * m.moving;
  // right shoulder (the model's -X), just ahead of the helmet
  const lx = -0.24, lz = 0.32;
  feedCam.position.set(m.x + lx * c + lz * s, m.y + 1.58 + bob, m.z - lx * s + lz * c);
  const aimDown = m.aim > 0.5 ? -0.08 : -0.16;
  feedCam.lookAt(feedCam.position.x + s * 10, feedCam.position.y + aimDown * 10, feedCam.position.z + c * 10);
  const rot = SPLIT.on ? viewRot(SPLIT.cur) : 0, fa = box.width / box.height;
  feedCam.aspect = fa; feedCam.fov = Math.abs(rot) === 90 ? 2 * Math.atan(Math.tan(35 * Math.PI / 180) / fa) * 180 / Math.PI : 70; feedCam.updateProjectionMatrix();
  if (rot) feedCam.rotateZ(rot * Math.PI / 180);
  const vy = innerHeight - box.bottom;
  const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  renderer.setScissorTest(true);
  renderer.setScissor(box.left, vy, box.width, box.height); renderer.setViewport(box.left, vy, box.width, box.height);
  renderer.render(scene, feedCam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
  renderer.shadowMap.autoUpdate = au;
  // video static
  feedNoiseT -= dt;
  if (feedNoiseT <= 0) {
    feedNoiseT = 0.08;
    const cv = $('soNoise'), g = cv.getContext('2d'), img = g.createImageData(cv.width, cv.height);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  }
}
// overlay markers: reactor plant zone with progress, hangar extraction pad
function soOverlay(c) {
  if (!SO.on) return;
  const R = LV.reactor, Z = LV.lz;
  if (SO.phase === 'infil') {
    ellipse(c, R.x, 0.3, R.z, R.r, 'rgba(242,163,58,.95)', 1, 2);
    if (SO.plant > 0) ellipse(c, R.x, 0.3, R.z, R.r * (SO.plant / 8), 'rgba(255,214,120,.9)', 1, 3);
    const p = toScreen(R.x, 3, R.z);
    if (p.vis && inView(p)) { c.fillStyle = '#f2a33a'; c.font = '700 12px Rajdhani, sans-serif'; c.fillText('PLANT CHARGES', p.x - 40, p.y); }
    else edgeArrow(c, p, '#f2a33a');
  }
  if (SO.phase === 'escape') {
    ellipse(c, Z.x, 0.3, Z.z, Z.r, 'rgba(123,227,123,.95)', 1, 2.5);
    const p = toScreen(Z.x, 3, Z.z);
    if (p.vis && inView(p)) { c.fillStyle = '#7be37b'; c.font = '700 12px Rajdhani, sans-serif'; c.fillText('EXTRACTION', p.x - 32, p.y); }
    else edgeArrow(c, p, '#7be37b');
  }
}
function soMinimap(c) {
  if (!SO.on) return;
  const r = toMM(LV.reactor.x, LV.reactor.z); c.fillStyle = '#f2a33a'; c.fillRect(r.x - 4, r.y - 4, 8, 8);
  if (SO.phase !== 'infil') { const l = toMM(LV.lz.x, LV.lz.z); c.strokeStyle = '#7be37b'; c.lineWidth = 2; c.beginPath(); c.arc(l.x, l.y, 9, 0, 7); c.stroke(); }
}
