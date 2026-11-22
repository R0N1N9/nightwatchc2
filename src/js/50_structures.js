// ---------- firebase models ----------
const SMAT = {};
function initStructMats() {
  SMAT.concrete = stdMat(0x5f5b55, 0.95, 0.02);
  SMAT.concreteD = stdMat(0x45423e, 0.95, 0.05);
  SMAT.metal = stdMat(0x5b646e, 0.5, 0.55);
  SMAT.metalD = stdMat(0x353b42, 0.55, 0.5);
  SMAT.metalL = stdMat(0x84909b, 0.42, 0.6);
  SMAT.olive = stdMat(0x56603f, 0.7, 0.2);
  SMAT.orange = stdMat(0xc2682a, 0.55, 0.2);
  SMAT.hazard = stdMat(0xd9a13a, 0.6, 0.1);
  SMAT.glass = new THREE.MeshStandardMaterial({ color: 0x0e1a22, emissive: 0x46d3ff, emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.8 });
  SMAT.glow = glowMat(0x46d3ff, 2.6);
  SMAT.red = glowMat(0xff3a2a, 3);
  SMAT.amber = glowMat(0xffb14a, 2.5);
  SMAT.ghost = new THREE.MeshStandardMaterial({ color: 0x46d3ff, transparent: true, opacity: 0.18, depthWrite: false, emissive: 0x46d3ff, emissiveIntensity: 0.4 });
  SMAT.sandbag = stdMat(0x9c8a64, 0.95, 0);
}
function M(geo, mat, x = 0, y = 0, z = 0, ry = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; return m;
}

// merge a model's static meshes by material (huge draw-call saving); `keep` subtrees stay separate (animated parts)
function bakeStatic(group, keep = []) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map(), remove = [];
  const kept = new Set();
  for (const k of keep) k.traverse(o => kept.add(o));
  group.traverse(o => {
    if (!o.isMesh || kept.has(o)) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g); remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const [mat, list] of byMat) { const m = new THREE.Mesh(mergeG(list), mat); m.castShadow = m.receiveShadow = true; group.add(m); }
  return group;
}
function buildHQModel() {
  const g = new THREE.Group();
  // octagonal pad
  const pad = M(new THREE.CylinderGeometry(31, 33, 1.6, 8), SMAT.concrete, 0, 0.2, 0, Math.PI / 8); g.add(pad);
  const pad2 = M(new THREE.CylinderGeometry(26, 26.5, 0.3, 8), SMAT.concreteD, 0, 1.1, 0, Math.PI / 8); g.add(pad2);
  for (let i = 0; i < 8; i++) { // edge hazard stripes
    const a = i * Math.PI / 4;
    g.add(M(new THREE.BoxGeometry(4, 0.35, 0.6), SMAT.hazard, Math.sin(a) * 30.5, 1.05, Math.cos(a) * 30.5, a));
  }
  // core bunker
  g.add(M(rbox(17, 6, 17, 1.2, 3), SMAT.metal, 0, 4, 0));
  g.add(M(rbox(18.5, 1.2, 18.5, 0.5, 2), SMAT.metalD, 0, 1.8, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const b = M(rbox(4, 5, 6, 0.6, 2), SMAT.metalL, Math.sin(a) * 9.5, 3.4, Math.cos(a) * 9.5, a); b.rotation.x = 0; g.add(b);
    g.add(M(new THREE.BoxGeometry(5.5, 0.4, 0.15), SMAT.glass, Math.sin(a) * 8.56, 5.6, Math.cos(a) * 8.56, a));
  }
  // upper deck + windows
  g.add(M(new THREE.CylinderGeometry(6, 8, 4.5, 8), SMAT.metalL, 0, 9.2, 0, Math.PI / 8));
  g.add(M(new THREE.CylinderGeometry(6.4, 6.4, 0.7, 8, 1, true), SMAT.glass, 0, 10, 0, Math.PI / 8));
  g.add(M(new THREE.CylinderGeometry(6.6, 6, 0.6, 8), SMAT.metalD, 0, 11.6, 0, Math.PI / 8));
  // comms tower
  g.add(M(new THREE.CylinderGeometry(1.2, 1.8, 9, 10), SMAT.metal, 2, 16, -1));
  g.add(M(new THREE.CylinderGeometry(0.15, 0.15, 7, 6), SMAT.metalD, 2, 23.5, -1));
  const beacon = M(sph(0.35), SMAT.red, 2, 27.1, -1); g.add(beacon);
  // radar dish
  const dish = new THREE.Group(); dish.position.set(-3, 13, 2);
  const d = M(new THREE.SphereGeometry(3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3.2), SMAT.metalL, 0, 0, 0);
  d.material = SMAT.metalL; d.rotation.x = -Math.PI / 2.5; d.position.y = 1.6; dish.add(d);
  dish.add(M(new THREE.CylinderGeometry(0.3, 0.5, 2, 8), SMAT.metalD, 0, 0.6, 0));
  g.add(dish);
  // landing lights
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    g.add(M(sph(0.22, 8, 6), SMAT.amber, Math.sin(a) * 27.5, 1.35, Math.cos(a) * 27.5));
  }
  g.userData = { dish, beacon };
  return bakeStatic(g, [dish, beacon]);
}

function moduleModel(type) {
  const g = new THREE.Group();
  g.add(M(new THREE.CylinderGeometry(5.2, 5.4, 0.5, 6), SMAT.concreteD, 0, 0.25, 0));
  if (type === 'depot') {
    const cols = [SMAT.olive, SMAT.orange, SMAT.metal];
    for (let i = 0; i < 5; i++) {
      const c = M(rbox(2.2, 2.2, 4.8, 0.15, 2), cols[i % 3], (i % 2 ? 1.3 : -1.3), 1.6 + Math.floor(i / 2) * 2.25, (i > 3 ? 0 : 0), 0);
      if (i === 4) c.position.set(0, 5.95, 0);
      g.add(c);
    }
    g.add(M(new THREE.BoxGeometry(0.4, 8, 0.4), SMAT.hazard, 3.6, 4.4, -2.5));
    g.add(M(new THREE.BoxGeometry(5, 0.4, 0.4), SMAT.hazard, 1.6, 8.3, -2.5));
    g.add(M(sph(0.25), SMAT.amber, 3.6, 8.7, -2.5));
  } else if (type === 'dropbay') {
    g.add(M(rbox(8, 1.2, 6, 0.3, 2), SMAT.metalD, 0, 1.1, 0));
    for (let i = -1; i <= 1; i++) {
      g.add(M(new THREE.CylinderGeometry(0.95, 0.95, 7, 14, 1, true), SMAT.metal, i * 2.4, 5, 0));
      g.add(M(new THREE.TorusGeometry(1, 0.12, 6, 16), SMAT.glow, i * 2.4, 8.4, 0)).rotation.x = Math.PI / 2;
      const pod = M(new THREE.LatheGeometry([[0, 0], [0.32, 0.18], [0.62, 0.55], [0.74, 1.0], [0.76, 2.2], [0.42, 2.85], [0, 2.97]].map(p => new THREE.Vector2(p[0], p[1])), 14), SMAT.metalL, i * 2.4, 2, 0);
      g.add(pod);
    }
    g.add(M(new THREE.BoxGeometry(8.4, 0.5, 0.5), SMAT.hazard, 0, 8.7, 1.1));
  } else if (type === 'reactor') {
    g.add(M(new THREE.CylinderGeometry(3.6, 4.2, 2.2, 12), SMAT.metal, 0, 1.5, 0));
    const core = M(new THREE.CylinderGeometry(1.4, 1.4, 6, 16), SMAT.glow, 0, 5, 0); g.add(core);
    const r1 = M(new THREE.TorusGeometry(2.4, 0.3, 8, 24), SMAT.metalL, 0, 4, 0); r1.rotation.x = Math.PI / 2; g.add(r1);
    const r2 = M(new THREE.TorusGeometry(2.4, 0.3, 8, 24), SMAT.metalL, 0, 6.5, 0); r2.rotation.x = Math.PI / 2; g.add(r2);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; g.add(M(new THREE.BoxGeometry(0.5, 7, 0.5), SMAT.metalD, Math.sin(a) * 2.9, 4.8, Math.cos(a) * 2.9)); }
    g.add(M(new THREE.CylinderGeometry(2, 1.5, 0.8, 12), SMAT.metalD, 0, 8.3, 0));
    g.userData.spin = [r1, r2];
  } else if (type === 'armory') {
    const hang = M(new THREE.CylinderGeometry(3.6, 3.6, 8, 16, 1, false, 0, Math.PI), SMAT.metal, 0, 0.5, 0);
    hang.rotation.z = Math.PI / 2; hang.rotation.y = Math.PI / 2; hang.position.y = 0.5; g.add(hang);
    g.add(M(new THREE.BoxGeometry(5, 3.4, 0.3), SMAT.metalD, 0, 2.2, 4.0));
    g.add(M(new THREE.BoxGeometry(5.2, 0.3, 0.4), SMAT.hazard, 0, 4.0, 4.1));
    for (let i = 0; i < 3; i++) g.add(M(rbox(1.2, 1, 1.6, 0.1), SMAT.olive, -2.5 + i * 1.3, 1, -4.6 + (i % 2) * 0.4));
  } else if (type === 'scaffold') {
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(M(new THREE.BoxGeometry(0.3, 6, 0.3), SMAT.hazard, Math.sin(a) * 3.5, 3, Math.cos(a) * 3.5)); }
    g.add(M(new THREE.BoxGeometry(7, 0.3, 0.3), SMAT.hazard, 0, 6, 2.5)); g.add(M(new THREE.BoxGeometry(7, 0.3, 0.3), SMAT.hazard, 0, 6, -2.5));
  }
  return bakeStatic(g, g.userData.spin || []);
}

function turretModel(type) {
  const g = new THREE.Group();
  g.add(M(new THREE.CylinderGeometry(3.4, 3.8, 0.8, 10), SMAT.concreteD, 0, 0.4, 0));
  const ring = M(new THREE.TorusGeometry(3.1, 0.55, 6, 16), SMAT.sandbag, 0, 1.0, 0); ring.rotation.x = Math.PI / 2; ring.scale.z = 1.2; g.add(ring);
  g.add(M(new THREE.CylinderGeometry(1.1, 1.5, 1.8, 10), SMAT.metalD, 0, 1.7, 0));
  const head = new THREE.Group(); head.position.y = 2.8; g.add(head);
  const muzzles = [];
  if (type === 'sentry') {
    head.add(M(rbox(1.8, 1.0, 1.6, 0.25), SMAT.metal, 0, 0, 0));
    head.add(M(rbox(1.9, 0.9, 0.2, 0.08), SMAT.metalL, 0, 0.1, 0.85));
    for (const s of [-0.35, 0.35]) {
      const b = M(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 8), SMAT.metalD, s, 0, 1.6); b.rotation.x = Math.PI / 2; head.add(b);
      muzzles.push(new THREE.Vector3(s, 2.8, 2.7));
    }
    head.add(M(rbox(0.6, 0.6, 0.8, 0.1), SMAT.olive, -1.1, -0.1, 0));
  } else if (type === 'lancer') {
    head.add(M(rbox(2.2, 1.4, 2.4, 0.35), SMAT.metal, 0, 0, -0.2));
    const b = M(new THREE.CylinderGeometry(0.28, 0.36, 3.6, 12), SMAT.metalD, 0, 0.15, 2.2); b.rotation.x = Math.PI / 2; head.add(b);
    const brake = M(rbox(0.9, 0.6, 0.6, 0.1), SMAT.metalL, 0, 0.15, 4.0); head.add(brake);
    head.add(M(rbox(0.3, 1.6, 2.2, 0.1), SMAT.metalL, 1.25, 0.1, 0.2)); head.add(M(rbox(0.3, 1.6, 2.2, 0.1), SMAT.metalL, -1.25, 0.1, 0.2));
    muzzles.push(new THREE.Vector3(0, 2.95, 4.4));
  } else {
    head.add(M(rbox(1.4, 0.8, 1.4, 0.2), SMAT.metal, 0, -0.1, 0));
    const pod = new THREE.Group(); pod.rotation.x = -0.6; head.add(pod);
    for (const s of [-1, 1]) {
      pod.add(M(rbox(0.9, 1.1, 1.8, 0.15), SMAT.olive, s * 1.05, 0.4, 0.2));
      for (let i = 0; i < 4; i++) pod.add(M(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 8), SMAT.metalD, s * 1.05 + ((i % 2) - 0.5) * 0.4, 0.4 + (Math.floor(i / 2) - 0.5) * 0.45, 1.12)).rotation.x = Math.PI / 2;
    }
    muzzles.push(new THREE.Vector3(-1.05, 3.6, 1.2), new THREE.Vector3(1.05, 3.6, 1.2));
  }
  g.add(M(sph(0.18, 8, 6), SMAT.amber, 0, 1.2, 3.4));
  g.userData = { head, muzzles };
  bakeStatic(head);
  return bakeStatic(g, [head]);
}

// ---------- firebase state ----------
let BASE;      // the HQ structure entity
const BASES = [];   // the HQ plus any outposts (Skirmish expansions); each has its own slots and sockets
function slotCount(b) { return b === BASE ? TIERS[BASE.tier].slots : (b.ready ? b.nSlots : 0); }
const MODULE_SLOT_R = 21;
const TURRET_SOCKET_R = 44;
// the firebase sits ~35 degrees off the compass grid so it reads at an angle (Halo Wars / SC2 style)
const BASE_ROT = 0.62;
function slotPos(i) { const a = Math.PI / 8 + i * Math.PI / 4 + Math.PI + BASE_ROT; return { x: HQ_POS.x + Math.sin(a) * MODULE_SLOT_R, z: HQ_POS.z + Math.cos(a) * MODULE_SLOT_R, a }; }
function socketPos(i) { const a = i * Math.PI / 2 + Math.PI + BASE_ROT; return { x: HQ_POS.x + Math.sin(a) * TURRET_SOCKET_R, z: HQ_POS.z + Math.cos(a) * TURRET_SOCKET_R, a }; }

function makeStructure(kind, x, z, hp, radius, team = TEAM_P) {
  return {
    id: ++SQUAD_ID, isStruct: true, kind, team, x, z, hp, hpMax: hp, radius, alive: true, armor: 'struct', air: false, lastHit: -99,
    members: [{ x, z, y: 3, alive: true }], selected: false, xp: 0, rank: 0,
    damage(amount, src) {
      if (!this.alive) return;
      this.hp -= amount; this.lastHit = G.time;
      if (this.hp <= 0) { this.hp = 0; this.alive = false; this.members[0].alive = false; onStructureDestroyed(this); }
    },
  };
}

function initBase() {
  const y = heightAt(HQ_POS.x, HQ_POS.z);
  const model = buildHQModel(); model.position.set(HQ_POS.x, y - 0.4, HQ_POS.z); model.rotation.y = BASE_ROT; scene.add(model);
  BASE = makeStructure('hq', HQ_POS.x, HQ_POS.z, TIERS[0].hp, 16);
  BASE.members[0].y = 6;
  BASE.model = model; BASE.tier = 0; BASE.tierBuild = null;
  BASE.slots = []; BASE.sockets = [];
  for (let i = 0; i < 7; i++) {
    const p = slotPos(i);
    const plate = M(new THREE.CylinderGeometry(5, 5, 0.12, 6), SMAT.ghost, p.x, y + 1.3, p.z);
    plate.castShadow = false; scene.add(plate);
    BASE.slots.push({ i, x: p.x, z: p.z, a: p.a, type: null, build: 0, buildTime: 0, model: null, plate, research: null });
  }
  for (let i = 0; i < 4; i++) {
    const p = socketPos(i);
    const sy = heightAt(p.x, p.z);
    const plate = M(new THREE.CylinderGeometry(3.4, 3.6, 0.5, 10), SMAT.concreteD, p.x, sy + 0.1, p.z); scene.add(plate);
    (BASE.extra = BASE.extra || []).push(plate);
    const ring = M(new THREE.RingGeometry(3.6, 3.9, 32).rotateX(-Math.PI / 2), SMAT.ghost, p.x, sy + 0.4, p.z); scene.add(ring);
    BASE.sockets.push({ i, x: p.x, z: p.z, a: p.a, type: null, build: 0, buildTime: 0, model: null, ring, turret: null });
  }
  for (const s of [...BASE.slots, ...BASE.sockets]) s.base = BASE;
  BASES.length = 0; BASES.push(BASE);
  updateSlotPlates();
}
function updateSlotPlates() {
  for (const b of BASES) { const n = slotCount(b); for (const s of b.slots) s.plate.visible = b.alive && !s.type && s.i < n; }
}

function startModule(slot, type) {
  const d = MODULES[type];
  if (!slot || slot.type) return;
  if (slot.base && slot.i >= slotCount(slot.base)) return say('That slot is not available yet.', true);
  if (G.supply < d.cost) return say('Insufficient supply.', true);
  G.supply -= d.cost;
  slot.type = type; slot.build = 0; slot.buildTime = d.time;
  slot.model = moduleModel('scaffold');
  slot.model.position.set(slot.x, heightAt(slot.x, slot.z) + 1.0, slot.z);
  slot.model.rotation.y = slot.a;
  scene.add(slot.model);
  updateSlotPlates();
  sfx('click');
}
function finishModule(slot) {
  scene.remove(slot.model);
  slot.model = moduleModel(slot.type);
  slot.model.position.set(slot.x, heightAt(slot.x, slot.z) + 1.0, slot.z);
  slot.model.rotation.y = slot.a;
  scene.add(slot.model);
  slot.build = -1;
  say(`${MODULES[slot.type].name} online.`);
  sfx('done');
  explosionlessPuff(slot.x, slot.z);
}
function explosionlessPuff(x, z) {
  for (let i = 0; i < 20; i++) { const a = rand(0, 6.28); SMOKE.spawn(x, heightAt(x, z) + 1.5, z, Math.cos(a) * 5, rand(0.5, 2), Math.sin(a) * 5, 1.5, 2, 4, COL.dust, COL.dust2, 0.45, 0, 2); }
}
function startTurret(sock, type) {
  const d = TURRETS[type];
  if (!sock || sock.type) return;
  if (sock.base && sock.base.ready === false) return say('The outpost is still deploying.', true);
  if (G.supply < d.cost) return say('Insufficient supply.', true);
  G.supply -= d.cost;
  sock.type = type; sock.build = 0; sock.buildTime = d.time;
  sock.model = moduleModel('scaffold'); sock.model.scale.setScalar(0.6);
  sock.model.position.set(sock.x, heightAt(sock.x, sock.z) + 0.3, sock.z);
  scene.add(sock.model);
  sock.ring.visible = false;
  sfx('click');
}
function finishTurret(sock) {
  scene.remove(sock.model);
  const d = TURRETS[sock.type];
  const model = turretModel(sock.type);
  model.position.set(sock.x, heightAt(sock.x, sock.z) + 0.2, sock.z);
  scene.add(model);
  sock.model = model; sock.build = -1;
  const t = makeStructure('turret', sock.x, sock.z, d.hp, 3.5);
  t.members[0].y = 3; t.weapon = d.weapon; t.prefer = d.prefer; t.cd = 0; t.model = model; t.yaw = sock.a; t.sock = sock; t.target = null; t.scan = 0;
  sock.turret = t;
  STRUCTS.push(t);
  say(`${d.name} online.`);
  sfx('done');
}
function onStructureDestroyed(s) {
  netEv(['sdx', s.x, s.z, s.kind === 'hq' ? 9 : 4.5]);
  explosion(s.x, heightAt(s.x, s.z) + 2, s.z, s.kind === 'hq' ? 9 : 4.5);
  sfx('boom', s.x, s.z, 1.5);
  if (s.team === TEAM_E) onHiveStructDestroyed(s);
  else if (s.kind === 'bunker') onBunkerDestroyed(s);
  else if (s.kind === 'turret') {
    scene.remove(s.model);
    const sock = s.sock; sock.type = null; sock.build = 0; sock.model = null; sock.turret = null; sock.ring.visible = true;
    say('Turret destroyed!', true);
  } else if (s.kind === 'outpost') onOutpostDestroyed(s);
  else if (s.kind === 'hq') {
    for (let i = 0; i < 6; i++) setTimeout(() => explosion(s.x + rand(-14, 14), 4, s.z + rand(-14, 14), 6), i * 250);
    endGame(false);
  }
}

function countModules(type, includeBuilding = false) {
  let n = 0;
  for (const b of BASES) if (b.alive) for (const s of b.slots) if (s.type === type && (includeBuilding || s.build < 0)) n++;
  return n;
}
const allSlots = () => BASES.filter(b => b.alive).flatMap(b => b.slots);

// ---------- demolish / cancel (refunds) ----------
const DEMOLISH_REFUND = 0.5;   // tearing down a finished building gives back half; cancelling mid-build gives back everything
function demolishSlot(slot) {
  if (!slot || !slot.type) return;
  const d = MODULES[slot.type], building = slot.build >= 0;
  let back = building ? d.cost : Math.round(d.cost * DEMOLISH_REFUND);
  if (slot.research) { back += RESEARCH[slot.research.key].cost; slot.research = null; }
  G.supply += back;
  if (slot.model) scene.remove(slot.model);
  if (!building) explosionlessPuff(slot.x, slot.z);
  slot.model = null; slot.type = null; slot.build = 0; slot.buildTime = 0;
  say(building ? `${d.name} cancelled: ${back} supply refunded.` : `${d.name} demolished: ${back} supply recovered.`);
  updateSlotPlates(); sfx('click');
}
function demolishSocket(sock) {
  if (!sock || !sock.type) return;
  const d = TURRETS[sock.type], building = sock.build >= 0;
  const back = building ? d.cost : Math.round(d.cost * DEMOLISH_REFUND);
  G.supply += back;
  if (sock.turret) { sock.turret.alive = false; sock.turret.members[0].alive = false; }
  if (sock.model) scene.remove(sock.model);
  if (!building) explosionlessPuff(sock.x, sock.z);
  sock.model = null; sock.turret = null; sock.type = null; sock.build = 0; sock.buildTime = 0; sock.ring.visible = true;
  say(building ? `${d.name} cancelled: ${back} supply refunded.` : `${d.name} demolished: ${back} supply recovered.`);
  sfx('click');
}
function cancelResearch(slot) {
  if (!slot || !slot.research) return;
  const r = RESEARCH[slot.research.key]; G.supply += r.cost; slot.research = null;
  say(`${r.name} cancelled: ${r.cost} supply refunded.`); sfx('click');
}
function cancelTier() {
  if (!BASE.tierBuild) return;
  const T = TIERS[BASE.tier + 1]; G.supply += T.cost; BASE.tierBuild = null;
  say(`${T.name} upgrade cancelled: ${T.cost} supply refunded.`); sfx('click');
}
function techLevel() { return countModules('reactor'); }

// base animations only (dish, beacon, reactor rings, scaffolds): also run on the co-op guest
function baseVisuals(dt) {
  const mdl = BASE.model.userData;
  mdl.dish.rotation.y += dt * 0.6;
  mdl.beacon.visible = (G.time % 1.4) < 0.7;
  for (const s of BASE.slots) {
    if (!s.type || !s.model) continue;
    if (s.build >= 0) s.model.position.y = heightAt(s.x, s.z) + 1.0 + Math.sin(G.time * 8) * 0.03;
    else if (s.model.userData.spin) for (const r of s.model.userData.spin) r.rotation.z += dt * 1.2;
  }
}
function updateBase(dt) {
  if (G.gameMode === 'specops') return;
  const mdl = BASE.model.userData;
  mdl.dish.rotation.y += dt * 0.6;
  mdl.beacon.visible = (G.time % 1.4) < 0.7;
  for (const b of BASES) if (b !== BASE && b.alive) updateOutpost(b, dt);
  for (const s of allSlots()) {
    if (!s.type) continue;
    if (s.build >= 0) {
      s.build += dt;
      if (s.model) s.model.position.y = heightAt(s.x, s.z) + 1.0 + Math.sin(G.time * 8) * 0.03;
      if (s.build >= s.buildTime) finishModule(s);
    } else {
      if (s.model.userData.spin) for (const r of s.model.userData.spin) r.rotation.z += dt * 1.2;
      if (s.research) {
        s.research.t += dt;
        if (s.research.t >= s.research.time) { completeResearch(s.research.key); s.research = null; }
      }
    }
  }
  for (const b of BASES) if (b.alive) for (const s of b.sockets) {
    if (s.type && s.build >= 0) { s.build += dt; if (s.build >= s.buildTime) finishTurret(s); }
  }
  if (BASE.tierBuild) {
    BASE.tierBuild.t += dt;
    if (BASE.tierBuild.t >= BASE.tierBuild.time) {
      BASE.tier++; const T = TIERS[BASE.tier];
      const frac = BASE.hp / BASE.hpMax; BASE.hpMax = T.hp; BASE.hp = T.hp * Math.max(frac, 0.5);
      BASE.tierBuild = null; updateSlotPlates();
      BASE.model.scale.setScalar(1 + BASE.tier * 0.06);
      say(`Command post upgraded to ${T.name}. ${T.slots} module slots available.`);
      sfx('done');
    }
  }
  // out of combat, repair drones come out and patch things up
  updateRepair(dt);
}

function startResearch(slot, key) {
  const r = RESEARCH[key];
  if (G.research[key] || slot.research) return;
  if (G.supply < r.cost) return say('Insufficient supply.', true);
  if (techLevel() < r.tech) return say(`Requires tech level ${r.tech}. Build uplink arrays.`, true);
  if (r.req && !G.research[r.req]) return say(`Requires ${RESEARCH[r.req].name}.`, true);
  for (const s of allSlots()) if (s.research && s.research.key === key) return;
  G.supply -= r.cost;
  slot.research = { key, t: 0, time: r.time };
  sfx('click');
}
function completeResearch(key) {
  G.research[key] = true;
  say(`Research complete: ${RESEARCH[key].name}.`);
  sfx('done');
  if (key === 'bunkerUp') for (const b of BUNKERS) { b.hpMax *= 1.5; b.hp *= 1.5; }
  if (key === 'bunkers') say('Bunkers unlocked: press B or use Deploy Bunker in the drop bay panel.');
  if (key === 'rocketKit' || key === 'sniperKit' || key === 'aaKit' || key === 'plating') for (const s of SQUADS) if (s.def === UNITS.odst) applyKit(s);
}
function startTier() {
  const T = TIERS[BASE.tier + 1];
  if (!T || BASE.tierBuild) return;
  if (G.supply < T.cost) return say('Insufficient supply.', true);
  if (techLevel() < T.tech) return say(`${T.name} requires tech level ${T.tech}. Build uplink arrays.`, true);
  G.supply -= T.cost;
  BASE.tierBuild = { t: 0, time: T.time };
  sfx('click');
}
