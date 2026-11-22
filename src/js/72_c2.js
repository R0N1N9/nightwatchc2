// ---------- COMMAND & CONTROL: the StarCraft-style mode ----------
// One unit is one unit. Field Techs gather supply crates and power, and build the base where you put it:
// Command Posts, Supply Depots (population), Power Taps (on power wells), a Staging Area (infantry),
// an Armory (tech + research), a Drone Bay, a Motor Pool and turrets. Buildings train units one at a
// time from a queue and send them to a rally point. Every operator is selected, moved and fought
// individually. The opponent is the SENTINEL compound from Skirmish (its AI, build order and attack
// waves), fielding single troops instead of packs.
//
// Kept apart from the Hell Pods modes on purpose: everything here is behind G.gameMode === 'c2', so it
// can grow into a stand-alone NightWatch strategy game.

// ---- data ----
// cost: [supply, power]; pop: population used (units) / provided (buildings); time in seconds
const C2U = {
  c2tech:     { name: 'Field Tech', short: 'Tech', count: 1, hp: 70, speed: 3.9, armor: 'inf', rig: 'trooper', variant: 1, spacing: 1.2, pop: 1, vision: 22, loadout: [['pistol']],
                cost: [50, 0], time: 12, worker: true, desc: 'Gathers supply and power, builds structures. P-9 sidearm.' },
  c2operator: { name: 'Operator', short: 'Operator', count: 1, hp: 120, speed: 3.5, armor: 'inf', rig: 'trooper', variant: 2, spacing: 1.2, pop: 1, vision: 26, loadout: [['rifle']],
                cost: [50, 0], time: 18, desc: 'Carbine. The backbone of the cell.' },
  c2breacher: { name: 'Breacher', short: 'Breacher', count: 1, hp: 140, speed: 3.6, armor: 'inf', rig: 'trooper', variant: 1, spacing: 1.2, pop: 1, vision: 24, loadout: [['shotgun']],
                cost: [75, 0], time: 20, desc: 'Shotgun. Wrecks infantry up close.' },
  c2marksman: { name: 'Marksman', short: 'Marksman', count: 1, hp: 90, speed: 3.3, armor: 'inf', rig: 'trooper', variant: 0, spacing: 1.2, pop: 1, vision: 34, loadout: [['sniper', 'pistol']],
                cost: [100, 50], time: 26, req: 'armory', desc: 'KR-50 Nightjar: long range, heavy hits. P-9 up close.' },
  c2gunner:   { name: 'Gunner', short: 'Gunner', count: 1, hp: 130, speed: 3.2, armor: 'inf', rig: 'trooper', variant: 2, spacing: 1.2, pop: 2, vision: 26, loadout: [['rocket', 'rifle']],
                cost: [100, 75], time: 28, req: 'armory', desc: 'Anti-armor launcher, carbine backup. Kills titans and vans.' },
  c2hex:      { name: 'Hex Drone', short: 'Hex drone', count: 1, hp: 90, speed: 8.5, armor: 'air', air: true, alt: 8, rig: 'drone', spacing: 2, pop: 2, vision: 30, loadout: [['droneGun']],
                cost: [75, 50], time: 22, desc: 'Fast air gunship. Strong against armor, can\'t hit air.' },
  c2van:      { name: 'Blackout Van', short: 'Van', count: 1, hp: 700, speed: 4.8, armor: 'light', rig: 'tank', spacing: 4, pop: 3, vision: 30, loadout: [['tankCannon']],
                cost: [200, 125], time: 40, desc: 'Armoured van with a roof gun. Crushes infantry.' },
};
for (const k in C2U) UNITS[k] = Object.assign({ team: TEAM_P, key: k, regen: false }, C2U[k]);
const C2B = {
  post:     { name: 'Command Post', short: 'Post', key: 'C', cost: [400, 0], time: 70, hp: 2400, r: 10, pop: 15, drop: true, trains: ['c2tech'], icon: 'hq', desc: 'Trains Field Techs. Techs drop supply and power here. +15 population.' },
  depot:    { name: 'Supply Depot', short: 'Depot', key: 'S', cost: [100, 0], time: 22, hp: 500, r: 4.2, pop: 10, icon: 'depot', desc: '+10 population.' },
  tap:      { name: 'Power Tap', short: 'Tap', key: 'P', cost: [75, 0], time: 22, hp: 500, r: 4.2, onWell: true, icon: 'reactor', desc: 'Build on a power well (cyan). Up to 3 Techs draw power from it.' },
  stage:    { name: 'Staging Area', short: 'Staging', key: 'B', cost: [150, 0], time: 46, hp: 1000, r: 4.8, trains: ['c2operator', 'c2breacher', 'c2marksman', 'c2gunner'], icon: 'dropbay', desc: 'Trains infantry.' },
  armory:   { name: 'Armory', short: 'Armory', key: 'A', cost: [150, 100], time: 46, hp: 750, r: 4.8, req: 'stage', research: ['plates', 'rounds', 'strike'], icon: 'armory', desc: 'Unlocks Marksmen, Gunners, the Motor Pool and SAMs. Research.' },
  dronebay: { name: 'Drone Bay', short: 'Drone Bay', key: 'D', cost: [150, 100], time: 43, hp: 900, r: 4.8, req: 'stage', trains: ['c2hex'], icon: 'airpad', desc: 'Trains Hex Drones.' },
  motor:    { name: 'Motor Pool', short: 'Motor Pool', key: 'M', cost: [150, 150], time: 46, hp: 1250, r: 5.4, req: 'armory', trains: ['c2van'], icon: 'vehbay', desc: 'Trains Blackout Vans.' },
  sentry:   { name: 'Sentry MG', short: 'Sentry', key: 'T', cost: [100, 0], time: 25, hp: 650, r: 3, req: 'stage', turret: 'sentry', prefer: 'inf', icon: 'sentry', desc: 'Defensive machine gun.' },
  sam:      { name: 'Skyguard SAM', short: 'SAM', key: 'Y', cost: [100, 50], time: 25, hp: 600, r: 3, req: 'armory', turret: 'skyguard', prefer: 'air', icon: 'skyguard', desc: 'Anti-air missiles.' },
};
const C2R = {
  plates: { name: 'Level IV Plates', short: 'Plates', key: 'Q', cost: [150, 150], time: 60, desc: 'Infantry health +25%.' },
  rounds: { name: 'AP Rounds', short: 'Rounds', key: 'W', cost: [150, 150], time: 60, desc: 'Carbine, SMG, pistol and shotgun damage +20%.' },
  strike: { name: 'Overwatch Strike', short: 'Strike', key: 'E', cost: [100, 100], time: 45, desc: 'Unlocks the Overwatch strike [E] (100 s cooldown).' },
};

const C2 = { on: false, power: 0, nodes: [], blds: [], ghost: null, place: null, card: 'main', sig: '', mats: null, alerts: {} };

// ---- setup ----
function c2Init(diff, fac) {
  C2.on = true;
  document.body.classList.add('c2');
  G.supply = 75; C2.power = 0;
  // the HQ is our first Command Post; Hell Pods' module ring and pod rack aren't used here
  for (const s of BASE.slots) s.plate.visible = false;
  for (const s of BASE.sockets) s.ring.visible = false;
  for (const p of BASE.extra || []) p.visible = false;
  BASE.model.scale.setScalar(0.75);
  const main = c2Wrap(BASE, 'post', true);
  // SENTINEL fields single troops: same troops as Skirmish, one at a time
  for (const F of Object.values(FACTIONS)) for (const k in F.units) {
    const d = UNITS[k]; if (d.c2single) continue;
    const per = Math.max(40, Math.round(F.units[k][1] / d.count * 3 / 5) * 5);   // about what our own units cost
    UNITS[k] = Object.assign({}, d, { count: 1, spacing: Math.min(d.spacing, 2), c2single: true });
    F.units[k] = [F.units[k][0], per];
  }
  for (const k of ['gnats', 'shards', 'skitter', 'thrall']) if (!UNITS[k].c2single) UNITS[k] = Object.assign({}, UNITS[k], { count: 1, c2single: true });
  initHive(diff, fac);
  AI.diff = Object.assign({}, AI.diff, { cap: AI.diff.cap * 3, armyBase: AI.diff.armyBase * 3, armyPerMin: AI.diff.armyPerMin * 3, income: AI.diff.income * 1.6 });
  AI.nextAttack = AI.diff.firstAttack * 0.85;
  // resources: a supply field and two power wells at each base, more out in the valley
  const away = Math.atan2(HQ_POS.x - HIVE_POS.x, HQ_POS.z - HIVE_POS.z);
  c2Field(HQ_POS.x, HQ_POS.z, away, true);
  c2Field(HIVE_POS.x, HIVE_POS.z, away + Math.PI, false, true);
  const exp = [];
  for (let t = 0; t < 600 && exp.length < 5; t++) {
    const x = rand(-MAP_HALF + 60, MAP_HALF - 60), z = rand(-MAP_HALF + 60, MAP_HALF - 60);
    if (dist2(x, z, HQ_POS.x, HQ_POS.z) < 120 ** 2 || dist2(x, z, HIVE_POS.x, HIVE_POS.z) < 130 ** 2 || exp.some(e => dist2(x, z, e.x, e.z) < 120 ** 2)) continue;
    if (Math.abs(heightAt(x, z) - heightAt(x + 15, z + 15)) > 4) continue;
    exp.push({ x, z }); c2Field(x, z, rand(0, 6.28), false);
  }
  C2.exp = exp;
  // six Field Techs, already working
  for (let i = 0; i < 6; i++) {
    const a = away + (i - 2.5) * 0.25, s = c2Spawn('c2tech', BASE.x + Math.sin(a) * 15, BASE.z + Math.cos(a) * 15);
    c2Gather(s, c2NearNode(s.x, s.z, 'crate'));
  }
  main.rally = { x: BASE.x + Math.sin(away) * 18, z: BASE.z + Math.cos(away) * 18 };
  CAM.x = BASE.x; CAM.z = BASE.z + 6; CAM.zoomT = 95;
  { const t = $('tech'); if (t && t.previousElementSibling) t.previousElementSibling.textContent = 'Power'; }
  // the placement ghost
  const gm = new THREE.MeshBasicMaterial({ color: 0x30e0ff, transparent: true, opacity: 0.28, depthWrite: false });
  C2.ghost = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), gm);
  C2.ghost.visible = false; C2.ghost.renderOrder = 3; scene.add(C2.ghost);
  banner('COMMAND & CONTROL', `${FAC.name} · ${AI.diff.name} · build up, scout the compound, destroy its core`, 6);
  radio('Six Techs on the ground and working the crates. Build Supply Depots before you cap out, a Power Tap on the cyan well, then a Staging Area.', false, 'OVERWATCH');
  later(9, () => radio('Select a Tech and press B to build. Right-click crates or a Power Tap to gather. Buildings train one unit at a time: select one to queue.'));
}
// a resource field: an arc of crate stacks behind the base, power wells to the sides
function c2Field(cx, cz, ang, home, enemy = false) {
  const R = home ? 26 : 22;
  for (let i = 0; i < 8; i++) {
    const a = ang + (i - 3.5) * 0.16, r = R + (i % 2) * 2.5;
    c2Node('crate', cx + Math.sin(a) * r, cz + Math.cos(a) * r, home || enemy ? 1500 : 1200);
  }
  for (const s of [-1, 1]) { const a = ang + s * 1.15; c2Node('well', cx + Math.sin(a) * (R + 2), cz + Math.cos(a) * (R + 2), 2200); }
}
function c2Node(kind, x, z, amt) {
  const y = heightAt(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rand(0, 6.28);
  if (!C2.mats) C2.mats = { crate: celMat(0x556043), crate2: celMat(0x4b4436), band: celMat(0xf2b35b), well: celMat(0x30343a), wellG: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x30e0ff).multiplyScalar(1.8) }) };
  const M = C2.mats;
  if (kind === 'crate') {
    for (const [dx, dz, h, m] of [[0, 0, 1.6, M.crate], [1.2, 0.3, 1.0, M.crate2], [-1.1, -0.2, 1.2, M.crate], [0.2, 1.1, 0.8, M.crate2], [0, 0, 0, null]]) {
      if (!m) continue;
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, h, 1.1), m); b.position.set(dx, h / 2, dz); b.castShadow = true; g.add(b);
      const t = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.12), M.band); t.position.set(dx, h * 0.72, dz); g.add(t);
    }
  } else {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 1.4, 8), M.well); c.position.y = 0.7; c.castShadow = true; g.add(c);
    const r = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 4, 24), M.wellG); r.rotation.x = Math.PI / 2; r.position.y = 0.15; g.add(r);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2.2, 8), M.wellG); s.position.y = 1.8; g.add(s);
  }
  scene.add(g);
  const n = { kind, x, z, amt, amt0: amt, model: g, r: kind === 'crate' ? 1.8 : 2.4, tap: null, miners: 0 };
  C2.nodes.push(n);
  return n;
}
// wrap a structure entity as a C2 building
function c2Wrap(s, type, ready) {
  const d = C2B[type];
  Object.assign(s, { c2: true, type, d, ready, buildT: ready ? d.time : 0, queue: [], research: null, rally: null });
  C2.blds.push(s);
  return s;
}
function c2Model(type) {
  const d = C2B[type];
  if (type === 'post') { const m = buildHQModel(); m.scale.setScalar(0.75); return m; }
  if (d.turret) return turretModel(d.turret);
  return moduleModel({ depot: 'depot', tap: 'reactor', stage: 'dropbay', armory: 'armory', dronebay: 'airpad', motor: 'vehbay' }[type]);
}
function c2Spawn(key, x, z) {
  const s = makeSquad(UNITS[key], TEAM_P, x, z, 0);
  s.owner = 0; s.ax = x; s.az = z;
  if (G.research.plates && !UNITS[key].air && UNITS[key].armor === 'inf') { s.hpPer *= 1.25; s.hp = s.hpPer; }
  return s;
}

// ---- economy helpers ----
const c2Has = (type) => C2.blds.some(b => b.alive && b.type === type && b.ready);
const c2PopCap = () => Math.min(200, C2.blds.reduce((a, b) => a + (b.alive && b.ready && b.d.pop ? b.d.pop : 0), 0));
const c2PopUsed = () => SQUADS.reduce((a, s) => a + (s.alive && s.team === TEAM_P ? s.def.pop || 0 : 0), 0)
  + C2.blds.reduce((a, b) => a + (b.alive ? b.queue.reduce((q, it) => q + (UNITS[it.k].pop || 0), 0) : 0), 0);
const c2Afford = (cost) => G.supply >= cost[0] && C2.power >= cost[1];
function c2Pay(cost) { G.supply -= cost[0]; C2.power -= cost[1]; }
function c2Refund(cost, k = 1) { G.supply += cost[0] * k; C2.power += cost[1] * k; }
function c2Why(cost, req, pop) {
  if (req && !c2Has(req)) return `Requires a ${C2B[req].name}.`;
  if (G.supply < cost[0]) return 'Not enough supply.';
  if (C2.power < cost[1]) return 'Not enough power. Build a Power Tap on a cyan well and put Techs on it.';
  if (pop && c2PopUsed() + pop > c2PopCap()) return 'Population cap reached. Build a Supply Depot.';
  return null;
}
function c2NearNode(x, z, kind, from) {
  let best = null, bd = 1e9;
  for (const n of C2.nodes) {
    if (n.kind !== kind || n.amt <= 0 || (kind === 'well' && !(n.tap && n.tap.alive && n.tap.ready))) continue;
    const d = dist2(x, z, n.x, n.z) + n.miners * 60 + (from && n === from ? 0 : 0);
    if (d < bd) { bd = d; best = n; }
  }
  return best && bd < 160 * 160 ? best : null;
}
function c2NearDrop(x, z) {
  let best = null, bd = 1e9;
  for (const b of C2.blds) if (b.alive && b.ready && b.d.drop) { const d = dist2(x, z, b.x, b.z); if (d < bd) { bd = d; best = b; } }
  return best;
}
const isTech = (s) => s && s.alive && s.def === UNITS.c2tech;

// ---- workers ----
function c2Gather(s, node) {
  if (!node) return;
  if (s.job && s.job.node) s.job.node.miners = Math.max(0, s.job.node.miners - 1);
  node.miners++;
  s.job = { k: 'gather', node, st: s.carry ? 'drop' : 'go', t: 0 };
  c2Go(s, s.carry ? null : node);
}
function c2Go(s, node) {
  let x, z;
  if (node) { const a = Math.atan2(s.x - node.x, s.z - node.z); x = node.x + Math.sin(a) * (node.r + 1.2); z = node.z + Math.cos(a) * (node.r + 1.2); }
  else { const b = c2NearDrop(s.x, s.z); if (!b) return; const a = Math.atan2(s.x - b.x, s.z - b.z); x = b.x + Math.sin(a) * (b.d.r + 2.5); z = b.z + Math.cos(a) * (b.d.r + 2.5); }
  s.order = 'move'; s.tx = x; s.tz = z; s.path = null; s.target = null;
}
function c2ClearJob(s) {
  if (s.job && s.job.node) s.job.node.miners = Math.max(0, s.job.node.miners - 1);
  s.job = null;
}
function c2Workers(dt) {
  for (const s of SQUADS) {
    if (!isTech(s) || !s.job) continue;
    const J = s.job;
    if (J.k === 'build') {
      const b = J.b;
      if (!b.alive || b.ready) { s.job = null; if (b.alive) { const n = c2NearNode(s.x, s.z, 'crate'); if (n) c2Gather(s, n); } continue; }
      const near = dist2(s.x, s.z, b.x, b.z) < (b.d.r + 3.5) ** 2;
      if (near) { s.order = 'idle'; s.tx = s.x; s.tz = s.z; if (!b.started) c2StartBuild(b); b.builder = s; }
      else if (s.order !== 'move') { s.order = 'move'; s.tx = b.x + (s.x - b.x) / Math.max(1, Math.hypot(s.x - b.x, s.z - b.z)) * (b.d.r + 2); s.tz = b.z + (s.z - b.z) / Math.max(1, Math.hypot(s.x - b.x, s.z - b.z)) * (b.d.r + 2); }
      continue;
    }
    if (J.k !== 'gather') continue;
    const n = J.node;
    if (!n) { c2ClearJob(s); continue; }
    if (J.st === 'go') {
      if (n.amt <= 0 || (n.kind === 'well' && !(n.tap && n.tap.alive))) { const o = c2NearNode(s.x, s.z, n.kind); if (o) c2Gather(s, o); else c2ClearJob(s); continue; }
      if (dist2(s.x, s.z, n.x, n.z) < (n.r + 2.6) ** 2) { J.st = 'mine'; J.t = n.kind === 'well' ? 1.6 : 2.2; s.order = 'idle'; s.tx = s.x; s.tz = s.z; }
      else if (s.order !== 'move') c2Go(s, n);
    } else if (J.st === 'mine') {
      J.t -= dt;
      if (s.members[0]) s.members[0].aimT = 0.2;
      if (J.t <= 0) {
        const take = Math.min(n.amt, n.kind === 'well' ? 4 : 5);
        n.amt -= take; s.carry = { kind: n.kind, n: take };
        if (n.amt <= 0) c2Deplete(n);
        J.st = 'drop'; c2Go(s, null);
      }
    } else if (J.st === 'drop') {
      const b = c2NearDrop(s.x, s.z);
      if (!b) { s.order = 'idle'; continue; }
      if (dist2(s.x, s.z, b.x, b.z) < (b.d.r + 4) ** 2) {
        if (s.carry) { if (s.carry.kind === 'well') C2.power += s.carry.n; else G.supply += s.carry.n; s.carry = null; }
        if (n.amt > 0) { J.st = 'go'; c2Go(s, n); } else { const o = c2NearNode(s.x, s.z, n.kind); if (o) c2Gather(s, o); else c2ClearJob(s); }
      } else if (s.order !== 'move') c2Go(s, null);
    }
  }
}
function c2Deplete(n) {
  if (n.kind === 'crate') { scene.remove(n.model); say('A crate stack is empty.'); }
  else { n.model.children.forEach(c => c.material === C2.mats.wellG && (c.visible = false)); say('A power well is dry.'); }
}

// ---- placement and construction ----
function c2BeginPlace(type) {
  const d = C2B[type];
  const why = c2Why(d.cost, d.req);
  if (why) { say(why, true); return; }
  C2.place = type; setMode('c2place');
  C2.ghost.scale.setScalar(d.r + 0.5);
  say(`Place the ${d.name}${d.onWell ? ' on a cyan power well' : ''}. Right-click or Esc to cancel. Shift to place several.`);
}
function c2PlaceCheck(x, z) {
  const d = C2B[C2.place]; if (!d) return { ok: false };
  if (Math.abs(x) > MAP_HALF - 12 || Math.abs(z) > MAP_HALF - 12) return { ok: false, why: 'Too close to the map edge.' };
  if (d.onWell) {
    const w = C2.nodes.find(n => n.kind === 'well' && n.amt > 0 && !n.tap && dist2(x, z, n.x, n.z) < 6 * 6);
    return w ? { ok: true, x: w.x, z: w.z, well: w } : { ok: false, why: 'Power Taps go on a free cyan power well.' };
  }
  let h0 = heightAt(x, z), hi = h0, lo = h0;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, h = heightAt(x + Math.sin(a) * d.r, z + Math.cos(a) * d.r); hi = Math.max(hi, h); lo = Math.min(lo, h); }
  if (hi - lo > 3) return { ok: false, why: 'Too steep here.' };
  for (const b of STRUCTS) if (b.alive && dist2(x, z, b.x, b.z) < (d.r + (b.d ? b.d.r : b.radius) + 1.5) ** 2) return { ok: false, why: 'Something is in the way.' };
  for (const n of C2.nodes) if (n.amt > 0 && dist2(x, z, n.x, n.z) < (d.r + n.r + 2) ** 2) return { ok: false, why: 'Too close to a resource.' };
  if (dist2(x, z, HIVE_POS.x, HIVE_POS.z) < 70 * 70) return { ok: false, why: 'Too close to the enemy compound.' };
  return { ok: true, x, z };
}
function c2Place(g, shift) {
  if (!g) return;
  const type = C2.place, d = C2B[type];
  const chk = c2PlaceCheck(g.x, g.z);
  if (!chk.ok) { say(chk.why || 'Can\'t build there.', true); return; }
  const why = c2Why(d.cost, d.req); if (why) { say(why, true); setMode(null); return; }
  const techs = SELECTION.filter(isTech);
  if (!techs.length) { say('Select a Field Tech to build.', true); setMode(null); return; }
  // the closest selected Tech goes; shift-placing keeps the mode and spreads the work
  techs.sort((a, b) => (a.job && a.job.k === 'build' ? 1 : 0) - (b.job && b.job.k === 'build' ? 1 : 0) || dist2(a.x, a.z, chk.x, chk.z) - dist2(b.x, b.z, chk.x, chk.z));
  const w = techs[0];
  c2Pay(d.cost);
  const s = makeStructure('c2', chk.x, chk.z, d.hp, d.r, TEAM_P);
  c2Wrap(s, type, false);
  s.hp = d.hp * 0.1; s.started = false; s.well = chk.well || null; if (s.well) s.well.tap = s;
  s.members[0].y = heightAt(chk.x, chk.z) + 2;
  STRUCTS.push(s);
  // a cyan site marker until the Tech gets there
  s.marker = new THREE.Mesh(new THREE.RingGeometry(d.r - 0.3, d.r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x30e0ff, transparent: true, opacity: 0.7, depthWrite: false }));
  s.marker.position.set(chk.x, heightAt(chk.x, chk.z) + 0.3, chk.z); scene.add(s.marker);
  c2ClearJob(w); w.job = { k: 'build', b: s };
  w.order = 'move'; w.tx = chk.x + (w.x - chk.x) / Math.max(1, Math.hypot(w.x - chk.x, w.z - chk.z)) * (d.r + 2); w.tz = chk.z + (w.z - chk.z) / Math.max(1, Math.hypot(w.x - chk.x, w.z - chk.z)) * (d.r + 2);
  MARKS.push({ x: chk.x, z: chk.z, t: 0, c: '#30e0ff' });
  nwVoice('move', { s: w });
  sfx('click');
  if (!shift) setMode(null);
}
function c2StartBuild(b) {
  b.started = true;
  if (b.marker) { scene.remove(b.marker); b.marker = null; }
  b.model = c2Model(b.type);
  b.model.position.set(b.x, heightAt(b.x, b.z) - (b.type === 'post' ? 0.5 : 0), b.z);
  b.model.rotation.y = b.d.turret ? 0 : Math.atan2(HIVE_POS.x - b.x, HIVE_POS.z - b.z);
  b.model.scale.y = 0.05;
  scene.add(b.model);
  if (b.d.turret) Object.assign(b, { weapon: TURRETS[b.d.turret].weapon, prefer: b.d.prefer, cd: 0, yaw: b.model.rotation.y, target: null, scan: 0 });
  dustBurst(b.x, b.z, b.d.r + 2);
}
function c2Destroyed(s) {
  if (s.model) scene.remove(s.model);
  if (s.marker) scene.remove(s.marker);
  if (s.well) s.well.tap = null;
  for (const it of s.queue) c2Refund(UNITS[it.k].cost);
  s.queue.length = 0;
  say(`${s.d.name} destroyed.`, true);
  nwVoice('baseHit');
  if (SEL_BASE && SEL_BASE.b === s) SEL_BASE = null;
  if (!C2.blds.some(b => b.alive)) endGame(false);
}

// ---- production and research ----
function c2Train(b, k) {
  const u = UNITS[k];
  if (b.queue.length >= 5) return say('Queue full (5).', true);
  const why = c2Why(u.cost, u.req, u.pop); if (why) return say(why, true);
  c2Pay(u.cost);
  b.queue.push({ k, t: 0 });
  sfx('click');
}
function c2Research(b, k) {
  const r = C2R[k];
  if (b.research || G.research[k]) return;
  const why = c2Why(r.cost); if (why) return say(why, true);
  c2Pay(r.cost); b.research = { k, t: 0 };
  sfx('click');
}
function c2Buildings(dt) {
  for (const b of C2.blds) {
    if (!b.alive) continue;
    if (!b.ready) {
      if (!b.started) continue;
      const working = b.builder && b.builder.alive && b.builder.job && b.builder.job.b === b && dist2(b.builder.x, b.builder.z, b.x, b.z) < (b.d.r + 4) ** 2;
      if (working) {
        b.buildT += dt; b.hp = Math.min(b.hpMax, b.hp + b.hpMax * 0.9 * dt / b.d.time);
        if (Math.random() < dt * 3) FX.spawn(b.x + rand(-b.d.r, b.d.r) * 0.6, heightAt(b.x, b.z) + rand(0.5, 3), b.z + rand(-b.d.r, b.d.r) * 0.6, 0, rand(1, 3), 0, 0.3, 0.3, 0.1, COL.flash, COL.fire, 1);
      }
      const k = Math.min(1, b.buildT / b.d.time);
      b.model.scale.y = (b.type === 'post' ? 0.75 : 1) * (0.05 + 0.95 * k);
      if (k >= 1) {
        b.ready = true; b.model.scale.y = b.type === 'post' ? 0.75 : 1;
        say(`${b.d.name} complete.`); sfx('done');
        if (b.d.drop) b.rally = b.rally || { x: b.x + 14, z: b.z };
        if (b.well) { const w = b.builder; if (isTech(w)) c2Gather(w, b.well); }
        UI.dirty = true;
      }
      continue;
    }
    if (b.d.turret) { updateTurret(b, dt); continue; }
    if (b.queue.length) {
      const it = b.queue[0], u = UNITS[it.k];
      if (it.t === 0 && c2PopUsed() > c2PopCap() + 0) { if ((C2.alerts.pop || 0) < G.time) { C2.alerts.pop = G.time + 12; say('Population cap reached. Build a Supply Depot.', true); } }
      else it.t += dt;
      if (it.t >= u.time) {
        b.queue.shift();
        const a = Math.atan2((b.rally ? b.rally.x : b.x + 1) - b.x, (b.rally ? b.rally.z : b.z) - b.z);
        const s = c2Spawn(it.k, b.x + Math.sin(a) * (b.d.r + 2.5), b.z + Math.cos(a) * (b.d.r + 2.5));
        if (b.rally && b.rally.node && u.worker) c2Gather(s, b.rally.node);
        else if (b.rally) { s.order = 'move'; s.tx = b.rally.x + rand(-2, 2); s.tz = b.rally.z + rand(-2, 2); }
        if (u.worker && !s.job && !b.rally) { const n = c2NearNode(s.x, s.z, 'crate'); if (n) c2Gather(s, n); }
        UI.dirty = true;
      }
    }
    if (b.research) {
      const r = C2R[b.research.k];
      b.research.t += dt;
      if (b.research.t >= r.time) {
        G.research[b.research.k] = true; say(`${r.name} complete.`); sfx('done');
        if (b.research.k === 'plates') for (const s of SQUADS) if (s.alive && s.team === TEAM_P && s.def.armor === 'inf' && C2U[s.def.key]) { s.hpPer *= 1.25; s.hp *= 1.25; }
        b.research = null; UI.dirty = true;
      }
    }
  }
}
function updateC2(dt) {
  if (!C2.on) return;
  c2Workers(dt);
  c2Buildings(dt);
  // idle worker reminder (sparse)
  if ((C2.alerts.idle || 0) < G.time) {
    C2.alerts.idle = G.time + 30;
    const idle = SQUADS.filter(s => isTech(s) && !s.job && s.order === 'idle').length;
    if (idle >= 2) say(`${idle} Field Techs are idle. Select them and right-click a crate stack.`);
  }
}
// ghost follows the cursor in placement mode
function c2Frame() {
  if (!C2.on || !C2.ghost) return;
  const on = G.mode === 'c2place' && MS.inside;
  C2.ghost.visible = on;
  if (!on) return;
  const g = groundPick(MS.x, MS.y); if (!g) { C2.ghost.visible = false; return; }
  const c = c2PlaceCheck(g.x, g.z), x = c.x ?? g.x, z = c.z ?? g.z;
  C2.ghost.position.set(x, heightAt(x, z) + 0.35, z);
  C2.ghost.material.color.setHex(c.ok && !c2Why(C2B[C2.place].cost, C2B[C2.place].req) ? 0x30e0ff : 0xff2a4a);
}

// ---- input ----
function c2PickBuilding(x, y) {
  const g = groundPick(x, y); if (!g) return null;
  let best = null, bd = 1e9;
  for (const b of C2.blds) if (b.alive) { const d = dist2(g.x, g.z, b.x, b.z); if (d < (b.d.r + 2) ** 2 && d < bd) { bd = d; best = b; } }
  return best;
}
function c2PickNode(g) {
  if (!g) return null;
  for (const n of C2.nodes) if (n.amt > 0 && dist2(g.x, g.z, n.x, n.z) < (n.r + 3) ** 2) return n.kind === 'well' && n.tap ? { well: n, tap: n.tap } : n;
  for (const b of C2.blds) if (b.alive && b.type === 'tap' && dist2(g.x, g.z, b.x, b.z) < (b.d.r + 2) ** 2) return { well: b.well, tap: b };
  return null;
}
function c2Select(b) {
  setSelection([]); SEL_BASE = { kind: 'c2', b }; C2.card = 'main'; UI.dirty = true; sfx('click');
}
// left click (no unit under the cursor): select a building
function c2Click(x, y, shift) {
  const b = c2PickBuilding(x, y);
  if (b) { c2Select(b); return true; }
  return false;
}
// right click: Techs gather / help build / return cargo; a building sets its rally point
function c2Right(x, y) {
  const g = groundPick(x, y);
  if (!SELECTION.length && SEL_BASE && SEL_BASE.kind === 'c2' && SEL_BASE.b.alive) {
    const b = SEL_BASE.b; if (!g) return true;
    const n = c2PickNode(g);
    b.rally = { x: g.x, z: g.z, node: n && n.kind === 'crate' ? n : n && n.well ? n.well : null };
    MARKS.push({ x: g.x, z: g.z, t: 0, c: '#30e0ff' }); sfx('click');
    return true;
  }
  const techs = SELECTION.filter(isTech);
  if (!techs.length || !g) return false;
  const n = c2PickNode(g);
  const site = C2.blds.find(b => b.alive && !b.ready && dist2(g.x, g.z, b.x, b.z) < (b.d.r + 2) ** 2);
  const drop = C2.blds.find(b => b.alive && b.ready && b.d.drop && dist2(g.x, g.z, b.x, b.z) < (b.d.r + 2) ** 2);
  if (!n && !site && !drop) { for (const s of techs) c2ClearJob(s); return false; }
  const others = SELECTION.filter(s => !isTech(s));
  for (const s of techs) {
    if (site) { c2ClearJob(s); s.job = { k: 'build', b: site }; s.order = 'move'; s.tx = site.x; s.tz = site.z; }
    else if (drop && s.carry) { const nn = s.job && s.job.node; c2ClearJob(s); s.job = { k: 'gather', node: nn || c2NearNode(s.x, s.z, 'crate'), st: 'drop', t: 0 }; if (s.job.node) s.job.node.miners++; c2Go(s, null); }
    else if (n && n.kind === 'crate') c2Gather(s, n);
    else if (n && n.tap) {
      if (!n.tap.ready) { c2ClearJob(s); s.job = { k: 'build', b: n.tap }; s.order = 'move'; s.tx = n.tap.x; s.tz = n.tap.z; }
      else if (n.well.miners >= 3) { say('That Power Tap already has 3 Techs.', true); c2Gather(s, c2NearNode(s.x, s.z, 'crate')); }
      else c2Gather(s, n.well);
    } else if (n && n.kind === 'well') say('Build a Power Tap on the well first (Tech: B, then P).', true);
  }
  MARKS.push({ x: g.x, z: g.z, t: 0, c: '#f2b35b' });
  nwVoice('move', { s: techs[0] });
  if (others.length) { const keep = SELECTION; SELECTION = others; issueMove(g.x, g.z, false); SELECTION = keep; }
  return true;
}
// hotkeys: the visible command card's letters
function c2Key(k) {
  if (!C2.on || (k >= '0' && k <= '9')) return false;
  if (k === 'escape') {
    if (G.mode === 'c2place') { setMode(null); return true; }
    if (C2.card !== 'main') { C2.card = 'main'; UI.dirty = true; return true; }
    return false;
  }
  if (k === 'h') { const b = C2.blds.find(o => o.alive && o.type === 'post'); if (b) { c2Select(b); CAM.x = b.x; CAM.z = b.z; } return true; }
  if (k === 'f1') { const idle = SQUADS.filter(s => isTech(s) && !s.job && s.order === 'idle'); if (idle.length) { setSelection([idle[0]]); centerOn([idle[0]]); } else say('No idle Techs.'); return true; }
  const el = $('cmd'), btn = el && el.querySelector(`[data-ck="${k}"]`);
  if (btn) { btn.click(); return true; }
  // keys the Hell Pods modes use for pods, bunkers and vehicle drops do nothing here
  if ('qgrbzvu'.includes(k) && k.length === 1) return true;
  if (k === 'e' && !G.research.strike) { say('Research Overwatch Strike at an Armory first.', true); return true; }
  return false;
}

// ---- the command card (bottom panel) ----
const c2Cost = (c) => `<span class="cost">${c[0]}${c[1] ? `<i class="pw">${c[1]}</i>` : ''}</span>`;
function c2Btn(key, icon, label, cost, ok, attrs, tip) {
  return `<button class="btn ib ${ok ? '' : 'dis'}" data-ck="${key.toLowerCase()}" ${attrs} title="${tip || ''}">${ic(icon)}${label}<span class="key">${key}</span>${cost ? c2Cost(cost) : ''}</button>`;
}
function c2Sig() {
  const sb = SEL_BASE && SEL_BASE.kind === 'c2' ? SEL_BASE.b : null;
  const sel = SELECTION.map(s => s.id + ':' + Math.ceil(s.hp)).join(',');
  const res = Object.keys(G.research).join(',') + C2.blds.filter(b => b.alive && b.ready).map(b => b.type).sort().join('');
  return `${C2.card}|${sel}|${sb ? sb.id + ':' + sb.ready + ':' + sb.queue.map(q => q.k).join('.') + ':' + (sb.research ? sb.research.k : '') : ''}|${res}|${Math.floor(G.supply / 25)}|${Math.floor(C2.power / 25)}|${c2PopUsed()}/${c2PopCap()}|${G.mode}`;
}
function c2Panel(el) {
  const sig = c2Sig();
  if (sig !== C2.sig) {
    C2.sig = sig;
    el.classList.remove('idle');
    el.innerHTML = c2PanelHTML();
    el.onclick = c2PanelClick;
  }
  // live bars
  const sb = SEL_BASE && SEL_BASE.kind === 'c2' ? SEL_BASE.b : null;
  for (const n of el.querySelectorAll('[data-c2prog]')) {
    let f = 0;
    if (sb) {
      if (n.dataset.c2prog === 'build') f = sb.buildT / sb.d.time;
      else if (n.dataset.c2prog === 'q' && sb.queue[0]) f = sb.queue[0].t / UNITS[sb.queue[0].k].time;
      else if (n.dataset.c2prog === 'res' && sb.research) f = sb.research.t / C2R[sb.research.k].time;
      else if (n.dataset.c2prog === 'hp') f = sb.hp / sb.hpMax;
    }
    n.style.width = (clamp(f, 0, 1) * 100) + '%';
  }
  for (const n of el.querySelectorAll('[data-c2hp]')) { const s = SQUADS.find(o => o.id == n.dataset.c2hp); if (s) n.style.width = (clamp(s.hp / s.hpPer, 0, 1) * 100) + '%'; }
}
function c2PanelHTML() {
  const sb = SEL_BASE && SEL_BASE.kind === 'c2' ? SEL_BASE.b : null;
  if (SELECTION.length) {
    const techs = SELECTION.some(isTech);
    const cards = SELECTION.slice(0, 32).map(s => `<div class="card c2u" data-focus="${s.id}"><div class="top">${ic(s.def.air ? 'airpad' : s.def.rig === 'tank' ? 'vehbay' : 'odst')}${s.def.short}</div><div class="c2bar"><i data-c2hp="${s.id}"></i></div></div>`).join('');
    let card;
    if (techs && C2.card === 'build') {
      card = Object.entries(C2B).map(([t, d]) => c2Btn(d.key, d.icon, d.short, d.cost, !c2Why(d.cost, d.req), `data-c2build="${t}"`, `${d.name}: ${d.desc}${d.req ? ` Requires ${C2B[d.req].name}.` : ''}`)).join('')
        + c2Btn('Esc', 'clear', 'Back', null, true, 'data-c2back="1"');
    } else {
      card = c2Btn('A', 'amove', 'Attack', null, true, 'data-act="amove"') + c2Btn('S', 'stop', 'Stop', null, true, 'data-act="stop"')
        + c2Btn('␣', 'focus', 'Focus', null, true, 'data-act="center"')
        + (techs ? c2Btn('B', 'hq', 'Build', null, true, 'data-c2card="build"', 'Build a structure') + c2Btn('G', 'supply', 'Gather', null, true, 'data-c2gather="1"', 'Send to the nearest crates') : '')
        + (G.research.strike ? c2Btn('E', 'lance', 'Strike', null, G.lanceCd <= 0, 'data-act="lance"') : '');
    }
    const head = SELECTION.length === 1 ? `${SELECTION[0].def.name}${SELECTION[0].carry ? ` · carrying ${SELECTION[0].carry.n} ${SELECTION[0].carry.kind === 'well' ? 'power' : 'supply'}` : ''}` : `${SELECTION.length} units`;
    return `<div class="col" style="flex:1;min-width:0"><div class="ptitle">${head}</div><div class="cards">${cards}</div>
      <div class="small">${techs ? 'Right-click crates to gather, a Power Tap for power, a site to help build. ' : ''}Right-click to move or attack · A attack-move · Ctrl+1-9 groups</div></div><div class="abil c2card">${card}</div>`;
  }
  if (sb) {
    const d = sb.d;
    let body = `<div class="c2bar big"><i data-c2prog="hp"></i></div><div class="small">${Math.ceil(sb.hp)}/${sb.hpMax} · ${d.desc}</div>`;
    let card = '';
    if (!sb.ready) {
      body += `<div class="ptitle" style="margin-top:6px">${sb.started ? 'Under construction' : 'Waiting for a Tech'}</div><div class="c2bar"><i data-c2prog="build"></i></div>`;
      card = c2Btn('Esc', 'clear', 'Cancel', null, true, 'data-c2cancel="1"', 'Cancel: refunds 75%');
    } else {
      if (d.trains) {
        card += d.trains.map((k, i) => { const u = UNITS[k]; return c2Btn('QWER'[i], u.air ? 'airpad' : u.rig === 'tank' ? 'vehbay' : 'odst', u.short, u.cost, !c2Why(u.cost, u.req, u.pop), `data-c2train="${k}"`, `${u.name}: ${u.desc}${u.req ? ` Requires ${C2B[u.req].name}.` : ''} ${u.time}s, ${u.pop} pop.`); }).join('');
        const q = sb.queue.map((it, i) => `<div class="card c2q" data-c2unq="${i}" title="Click to cancel"><div class="top">${ic('odst')}${UNITS[it.k].short}</div>${i === 0 ? '<div class="c2bar"><i data-c2prog="q"></i></div>' : ''}</div>`).join('');
        body += `<div class="ptitle" style="margin-top:6px">Queue ${sb.queue.length}/5 · right-click the map to set the rally point</div><div class="cards">${q || '<span class="small">Empty</span>'}</div>`;
      }
      if (d.research) {
        card += d.research.map(k => { const r = C2R[k]; return c2Btn(r.key, 'research', r.short, r.cost, !G.research[k] && !sb.research && !c2Why(r.cost), `data-c2res="${k}"`, `${r.name}: ${r.desc}${G.research[k] ? ' (done)' : ''}`); }).join('');
        if (sb.research) body += `<div class="ptitle" style="margin-top:6px">Researching ${C2R[sb.research.k].name}</div><div class="c2bar"><i data-c2prog="res"></i></div>`;
      }
      if (d.turret) body += `<div class="small">${d.turret === 'sentry' ? 'Fires on infantry first, also armor and air.' : 'Fires on aircraft only.'}</div>`;
      if (d.onWell && sb.well) body += `<div class="small">Well: ${Math.ceil(sb.well.amt)} power left · ${sb.well.miners}/3 Techs</div>`;
    }
    return `<div class="col" style="flex:1;min-width:0"><div class="ptitle">${d.name}</div>${body}</div><div class="abil c2card">${card}</div>`;
  }
  const idle = SQUADS.filter(s => isTech(s) && !s.job && s.order === 'idle').length;
  return `<div class="col" style="flex:1"><div class="ptitle">Command &amp; Control</div><div class="hint">
    Select a <b>Field Tech</b> and press <b>B</b> to build. Techs gather supply from <b>crate stacks</b> and power from a <b>Power Tap</b> on a cyan well, and carry it to a Command Post.<br>
    Select a building to train units (<b>Q W E R</b>) and right-click to set its rally point. <b>H</b> selects your Command Post, <b>F1</b> an idle Tech${idle ? ` (${idle} idle)` : ''}.<br>
    <span class="tri"><span>INFANTRY</span>beats air <span>ARMOR</span>beats infantry <span>AIR</span>beats armor</span></div></div>`;
}
function c2PanelClick(e) {
  const b = e.target.closest('button,[data-c2unq],[data-focus]'); if (!b) return;
  initAudio();
  const d = b.dataset, sb = SEL_BASE && SEL_BASE.kind === 'c2' ? SEL_BASE.b : null;
  if (b.classList.contains('dis')) {
    if (d.c2build) say(c2Why(C2B[d.c2build].cost, C2B[d.c2build].req) || 'Unavailable.', true);
    else if (d.c2train) { const u = UNITS[d.c2train]; say(c2Why(u.cost, u.req, u.pop) || 'Unavailable.', true); }
    else if (d.c2res) say(G.research[d.c2res] ? 'Already researched.' : c2Why(C2R[d.c2res].cost) || 'The Armory is busy.', true);
    return;
  }
  if (d.act === 'amove') setMode('amove');
  else if (d.act === 'stop') { for (const s of SELECTION) if (isTech(s)) c2ClearJob(s); stopSelection(); }
  else if (d.act === 'center') centerOn(SELECTION);
  else if (d.act === 'lance') beginLance();
  else if (d.c2card) C2.card = d.c2card;
  else if (d.c2back) C2.card = 'main';
  else if (d.c2build) { c2BeginPlace(d.c2build); C2.card = 'main'; }
  else if (d.c2gather) { for (const s of SELECTION) if (isTech(s)) c2Gather(s, c2NearNode(s.x, s.z, 'crate')); nwVoice('move', { s: SELECTION[0] }); }
  else if (d.c2train && sb) c2Train(sb, d.c2train);
  else if (d.c2res && sb) c2Research(sb, d.c2res);
  else if (d.c2unq !== undefined && sb) { const it = sb.queue.splice(+d.c2unq, 1)[0]; if (it) c2Refund(UNITS[it.k].cost); }
  else if (d.c2cancel && sb && !sb.ready) { c2Refund(sb.d.cost, 0.75); sb.alive = false; sb.members[0].alive = false; if (sb.model) scene.remove(sb.model); if (sb.marker) scene.remove(sb.marker); if (sb.well) sb.well.tap = null; SEL_BASE = null; }
  else if (d.focus) { const s = SQUADS.find(o => o.id == d.focus); if (s) { setSelection([s]); centerOn([s]); } }
  C2.sig = ''; UI.dirty = true;
}

// ---- HUD, overlay and minimap ----
function c2HUD() {
  const pu = c2PopUsed(), pc = c2PopCap();
  $('pop').textContent = `${pu}/${pc}`; $('pop').style.color = pu >= pc ? 'var(--bad)' : '';
  const techs = SQUADS.filter(s => isTech(s)).length;
  $('income').textContent = `${techs} techs`;
  $('tech').textContent = fmt(C2.power);
}
function c2Overlay(c) {
  for (const b of C2.blds) {
    if (!b.alive || (b.ready && !b.queue.length && !b.research && !(b.hp < b.hpMax) && !(SEL_BASE && SEL_BASE.b === b))) continue;
    const p = toScreen(b.x, heightAt(b.x, b.z) + (b.type === 'post' ? 16 : 8), b.z); if (!p.vis || !inView(p)) continue;
    const w = b.type === 'post' ? 70 : 44;
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 6);
    c.fillStyle = b.hp / b.hpMax < 0.35 ? '#ff2a4a' : '#30e0ff'; c.fillRect(p.x - w / 2, p.y, w * b.hp / b.hpMax, 2);
    const f = !b.ready ? b.buildT / b.d.time : b.queue.length ? b.queue[0].t / UNITS[b.queue[0].k].time : b.research ? b.research.t / C2R[b.research.k].time : -1;
    if (f >= 0) { c.fillStyle = '#f2b35b'; c.fillRect(p.x - w / 2, p.y + 3, w * clamp(f, 0, 1), 2); }
  }
  // rally line from the selected building
  const sb = SEL_BASE && SEL_BASE.kind === 'c2' ? SEL_BASE.b : null;
  if (sb && sb.alive && sb.rally) {
    const a = toScreen(sb.x, heightAt(sb.x, sb.z) + 1, sb.z), r = toScreen(sb.rally.x, heightAt(sb.rally.x, sb.rally.z) + 0.5, sb.rally.z);
    if (a.vis && r.vis) { c.strokeStyle = 'rgba(48,224,255,.7)'; c.setLineDash([5, 4]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(r.x, r.y); c.stroke(); c.setLineDash([]); c.fillStyle = '#30e0ff'; c.fillRect(r.x - 3, r.y - 3, 6, 6); }
  }
  // resources left, when the camera is close
  if (CAM.dist < 120) for (const n of C2.nodes) {
    if (n.amt <= 0 || !fowExplored(n.x, n.z)) continue;
    const p = toScreen(n.x, heightAt(n.x, n.z) + 3.2, n.z); if (!p.vis || !inView(p)) continue;
    c.fillStyle = n.kind === 'well' ? 'rgba(48,224,255,.85)' : 'rgba(242,179,91,.85)'; c.font = '600 10px JetBrains Mono, monospace'; c.textAlign = 'center';
    c.fillText(Math.ceil(n.amt), p.x, p.y); c.textAlign = 'start';
  }
}
function c2Minimap(c) {
  for (const n of C2.nodes) if (n.amt > 0 && fowExplored(n.x, n.z)) { const p = toMM(n.x, n.z); c.fillStyle = n.kind === 'well' ? '#30e0ff' : '#f2b35b'; c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
  c.fillStyle = '#46d3ff';
  for (const b of C2.blds) if (b.alive && b !== BASE) { const p = toMM(b.x, b.z), r = b.type === 'post' ? 6 : 3.5; c.fillRect(p.x - r, p.y - r, r * 2, r * 2); }
}
function c2Ring(add) {
  const b = SEL_BASE && SEL_BASE.b;
  if (b && b.alive) add(b.x, b.z, b.d.r + 1.2, RING_COL.base, heightAt(b.x, b.z) + 0.5);
}
