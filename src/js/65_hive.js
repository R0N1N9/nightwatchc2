// ---------- Skirmish: alien hive base (models, structures, AI opponent) ----------
const HM = {};
function initHiveMats() {
  if (HM.chitin) return;
  HM.chitin = stdMat(0x2e1d38, 0.35, 0.25);
  HM.chitinL = stdMat(0x4a2e58, 0.32, 0.25);
  HM.flesh = stdMat(0x5a2a4a, 0.6, 0.05);
  HM.bone = stdMat(0xb8ab92, 0.55, 0.05);
  HM.glow = glowMat(0xb44bff, 1.6);
  HM.glowG = glowMat(0x9cff4a, 1.4);
  HM.liquid = new THREE.MeshStandardMaterial({ color: 0x1a0a22, emissive: 0x7a2cff, emissiveIntensity: 1.2, roughness: 0.1, metalness: 0.2 });
}
const hM = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; return m;
};
// a horn: a cone bent by offsetting its upper vertices
function hornGeo(r, h, bend, seg = 7) {
  const g = new THREE.ConeGeometry(r, h, seg, 6); g.translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h; p.setZ(i, p.getZ(i) + bend * t * t); }
  g.computeVertexNormals(); return g;
}
// ---------- Ascendancy (tech) structures: gold-trimmed violet metal, floating crystals, energy light ----------
function initAscMats() {
  if (HM.metal) return;
  HM.metal = stdMat(0x3b345c, 0.32, 0.75);
  HM.metalD = stdMat(0x24203a, 0.4, 0.7);
  HM.gold = stdMat(0xc29a48, 0.3, 0.85);
  HM.energy = glowMat(0x5fd8ff, 1.8);
  HM.portal = new THREE.MeshStandardMaterial({ color: 0x0a1a24, emissive: 0x3fb8ff, emissiveIntensity: 1.6, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  HM.crystal = new THREE.MeshStandardMaterial({ color: 0x9fe4ff, emissive: 0x3fa8e8, emissiveIntensity: 1.3, roughness: 0.15, metalness: 0.3, flatShading: true });
}
function ascCoreModel() {
  const g = new THREE.Group();
  const tiers = [[17, 3.2], [13.5, 3.2], [10, 3.4], [6.5, 3.6]];
  let y = 0;
  tiers.forEach(([r, h], i) => {
    g.add(hM(new THREE.CylinderGeometry(r * 0.92, r, h, 8), i % 2 ? HM.metalD : HM.metal, 0, y + h / 2, 0, 0, Math.PI / 8, 0));
    g.add(hM(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 0.35, 8, 1, true), HM.gold, 0, y + h - 0.1, 0, 0, Math.PI / 8, 0));
    y += h;
  });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(hM(new THREE.BoxGeometry(1.2, 9, 1.2), HM.gold, Math.sin(a) * 15, 4.5, Math.cos(a) * 15, 0, a, 0)); g.add(hM(new THREE.OctahedronGeometry(0.9), HM.energy, Math.sin(a) * 15, 9.6, Math.cos(a) * 15)); }
  const ring = hM(new THREE.TorusGeometry(6.5, 0.35, 8, 40), HM.energy, 0, y + 4.5, 0, Math.PI / 2); g.add(ring);
  const orb = hM(new THREE.OctahedronGeometry(3.2, 0), HM.crystal, 0, y + 5, 0, 0, 0, 0, 1, 1.7, 1); g.add(orb);
  g.userData = { orb, ring };
  return bakeStatic(g, [orb, ring]);
}
function ascModuleModel(type) {
  const g = new THREE.Group();
  g.add(hM(new THREE.CylinderGeometry(5.6, 6, 1, 8), HM.metalD, 0, 0.4, 0, 0, Math.PI / 8, 0));
  g.add(hM(new THREE.CylinderGeometry(5.7, 5.7, 0.2, 8, 1, true), HM.gold, 0, 0.95, 0, 0, Math.PI / 8, 0));
  if (type === 'well') {
    g.add(hM(new THREE.CylinderGeometry(0.6, 1.8, 9, 4), HM.metal, 0, 5.4, 0, 0, Math.PI / 4, 0));
    g.add(hM(new THREE.OctahedronGeometry(1.4), HM.crystal, 0, 11.6, 0, 0, 0, 0, 1, 1.6, 1));
    g.add(hM(new THREE.TorusGeometry(3.8, 0.25, 6, 24), HM.energy, 0, 1.2, 0, Math.PI / 2));
  } else if (type === 'brood') {
    for (const sx of [-1, 1]) { g.add(hM(new THREE.BoxGeometry(1.4, 9, 1.6), HM.metal, sx * 3.4, 5.4, 0)); g.add(hM(new THREE.BoxGeometry(1.6, 0.4, 1.8), HM.gold, sx * 3.4, 9.9, 0)); }
    g.add(hM(new THREE.BoxGeometry(8.4, 1.4, 1.8), HM.metal, 0, 10.4, 0));
    g.add(hM(new THREE.PlaneGeometry(5.4, 8.2), HM.portal, 0, 5.4, 0));
  } else if (type === 'forge') {
    g.add(hM(new THREE.BoxGeometry(7, 4.5, 6), HM.metal, 0, 3.2, 0));
    g.add(hM(new THREE.ConeGeometry(5.2, 3, 4), HM.metalD, 0, 7, 0, 0, Math.PI / 4, 0));
    for (const sx of [-1, 1]) g.add(hM(new THREE.BoxGeometry(0.3, 2.5, 5), HM.energy, sx * 3.55, 3.4, 0));
  } else if (type === 'spire') {
    g.add(hM(new THREE.CylinderGeometry(0.5, 1.6, 18, 6), HM.metal, 0, 10, 0));
    for (let i = 0; i < 3; i++) g.add(hM(new THREE.TorusGeometry(2.4 - i * 0.5, 0.2, 6, 20), HM.energy, 0, 6 + i * 4.5, 0, Math.PI / 2));
    g.add(hM(new THREE.OctahedronGeometry(1.2), HM.crystal, 0, 20, 0));
  }
  return bakeStatic(g);
}
function ascTowerModel(type) {
  const g = new THREE.Group();
  g.add(hM(new THREE.CylinderGeometry(3.2, 3.5, 0.8, 8), HM.metalD, 0, 0.4, 0, 0, Math.PI / 8, 0));
  g.add(hM(new THREE.CylinderGeometry(0.8, 1.2, 4.2, 6), HM.metal, 0, 2.6, 0));
  g.add(hM(new THREE.TorusGeometry(1.4, 0.15, 6, 18), HM.gold, 0, 4.4, 0, Math.PI / 2));
  const head = new THREE.Group(); head.position.y = 5.2; g.add(head);
  const muzzles = [];
  if (type === 'spitter') {
    head.add(hM(new THREE.BoxGeometry(1.6, 1.1, 2.4), HM.metal, 0, 0, 0));
    for (const sx of [-1, 1]) head.add(hM(new THREE.BoxGeometry(0.25, 0.5, 2.2), HM.gold, sx * 0.55, 0, 1.6));
    head.add(hM(new THREE.OctahedronGeometry(0.45), HM.energy, 0, 0, 2.7));
    muzzles.push(new THREE.Vector3(0, 5.2, 2.8));
  } else {
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2;
      head.add(hM(new THREE.OctahedronGeometry(0.6), HM.crystal, Math.sin(a) * 0.9, 0.9, Math.cos(a) * 0.9, 0.3, a, 0, 0.7, 2.2, 0.7));
      muzzles.push(new THREE.Vector3(Math.sin(a) * 0.9, 7.2, Math.cos(a) * 0.9));
    }
    head.add(hM(new THREE.CylinderGeometry(1.1, 1.1, 0.5, 8), HM.metal, 0, 0, 0));
  }
  bakeStatic(head);
  g.userData = { head, muzzles };
  return bakeStatic(g, [head]);
}
function hiveCoreModel() {
  const g = new THREE.Group();
  g.add(hM(new THREE.SphereGeometry(16, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), HM.chitin, 0, -1, 0, 0, 0, 0, 1, 0.32, 1));
  g.add(hM(new THREE.SphereGeometry(9, 20, 14), HM.chitinL, 0, 7, 0, 0, 0, 0, 1, 1.15, 1));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    g.add(hM(new THREE.TorusGeometry(9.2, 0.55, 6, 24, Math.PI), HM.chitin, 0, 7, 0, 0, a, Math.PI / 2, 1, 1.15, 1));
    g.add(hM(hornGeo(1.6, 14, 5), HM.bone, Math.sin(a) * 11, 1, Math.cos(a) * 11, 0, a + Math.PI, 0));
  }
  for (let i = 0; i < 3; i++) g.add(hM(new THREE.TorusGeometry(9.4, 0.18, 6, 32), HM.glow, 0, 3.5 + i * 3.2, 0, Math.PI / 2, 0, 0, 1 - i * 0.12, 1 - i * 0.12, 1));
  const orb = hM(new THREE.SphereGeometry(2.4, 16, 12), HM.glow, 0, 18.5, 0); g.add(orb);
  g.add(hM(new THREE.CylinderGeometry(1.2, 2.2, 5, 8), HM.chitin, 0, 15.5, 0));
  g.userData = { orb };
  return bakeStatic(g, [orb]);
}
function hiveModuleModel(type) {
  const g = new THREE.Group();
  g.add(hM(new THREE.SphereGeometry(6, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), HM.chitin, 0, -0.5, 0, 0, 0, 0, 1, 0.25, 1));
  if (type === 'well') {
    g.add(hM(new THREE.TorusGeometry(4, 1, 8, 20), HM.chitinL, 0, 1.2, 0, Math.PI / 2));
    g.add(hM(new THREE.CircleGeometry(3.6, 20), HM.liquid, 0, 1.5, 0, -Math.PI / 2));
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.add(hM(hornGeo(0.5, 4.5, -1.2), HM.bone, Math.sin(a) * 4.6, 1, Math.cos(a) * 4.6, 0, a, 0)); }
  } else if (type === 'brood') {
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2, r = i ? 2.8 : 0;
      g.add(hM(new THREE.SphereGeometry(1.5, 12, 10), HM.flesh, Math.sin(a) * r, 2.2 + (i ? 0 : 1.2), Math.cos(a) * r, 0, 0, 0, 1, 1.5, 1));
      g.add(hM(new THREE.SphereGeometry(0.55, 8, 6), HM.glowG, Math.sin(a) * r * 1.05, 2.6 + (i ? 0 : 1.2), Math.cos(a) * r * 1.05 + 0.9));
    }
  } else if (type === 'forge') {
    g.add(hM(hornGeo(1.2, 10, 6), HM.bone, -3, 0.5, -2, 0, 0, 0));
    g.add(hM(hornGeo(1.2, 10, 6), HM.bone, 3, 0.5, -2, 0, 0, 0));
    g.add(hM(new THREE.BoxGeometry(5, 2.2, 4), HM.chitinL, 0, 1.5, 0));
    g.add(hM(new THREE.SphereGeometry(1.1, 10, 8), HM.glowG, 0, 3.2, 0.8));
  } else if (type === 'spire') {
    g.add(hM(hornGeo(2.2, 20, 2.5, 8), HM.chitinL, 0, 0, 0));
    g.add(hM(hornGeo(1.2, 12, -2, 7), HM.chitin, 2, 0, 1, 0, 0.6, 0));
    g.add(hM(new THREE.SphereGeometry(1, 10, 8), HM.glow, 0, 15, 1.6));
  }
  return bakeStatic(g);
}
function hiveTowerModel(type) {
  const g = new THREE.Group();
  g.add(hM(new THREE.SphereGeometry(3.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), HM.chitin, 0, -0.3, 0, 0, 0, 0, 1, 0.35, 1));
  g.add(hM(new THREE.CylinderGeometry(0.7, 1.3, 4.5, 8), HM.flesh, 0, 2.2, 0));
  const head = new THREE.Group(); head.position.y = 4.8; g.add(head);
  const muzzles = [];
  if (type === 'spitter') {
    head.add(hM(new THREE.SphereGeometry(1.6, 14, 10), HM.chitinL, 0, 0, 0, 0, 0, 0, 1, 0.9, 1.3));
    head.add(hM(new THREE.TorusGeometry(0.6, 0.18, 6, 14), HM.glowG, 0, 0, 2.0));
    for (const sx of [-1, 1]) head.add(hM(hornGeo(0.25, 1.6, 0.6), HM.bone, sx * 1.1, 0.5, 0.2, -0.6, 0, sx * 0.4));
    muzzles.push(new THREE.Vector3(0, 4.8, 2.3));
  } else {
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2;
      head.add(hM(new THREE.SphereGeometry(0.9, 10, 8), HM.flesh, Math.sin(a) * 1.0, 0.6, Math.cos(a) * 1.0, 0, 0, 0, 1, 1.4, 1));
      head.add(hM(new THREE.SphereGeometry(0.35, 8, 6), HM.glow, Math.sin(a) * 1.0, 1.9, Math.cos(a) * 1.0));
      muzzles.push(new THREE.Vector3(Math.sin(a) * 1.0, 6.8, Math.cos(a) * 1.0));
    }
  }
  bakeStatic(head);
  g.userData = { head, muzzles };
  return bakeStatic(g, [head]);
}

// ---------- hive state ----------
const HIVEST = { core: null, slots: [], towers: [], on: false, destroyed: 0 };
const AI = { supply: 0, t: 0, nextAttack: 0, nextHarass: 0, attacks: 0, diff: AI_DIFF.normal };
let FAC = FACTIONS.brood, FAC_KEY = 'brood';
function hiveSlotPos(i, n, r) { const a = i / n * Math.PI * 2 + 0.3; return { x: HIVE_POS.x + Math.sin(a) * r, z: HIVE_POS.z + Math.cos(a) * r, a }; }
function initHive(diffKey, facKey = 'brood') {
  initHiveMats(); initAscMats();
  FAC_KEY = FACTIONS[facKey] ? facKey : 'brood'; FAC = FACTIONS[FAC_KEY];
  HIVEST.on = true; AI.diff = AI_DIFF[diffKey] || AI_DIFF.normal;
  AI.supply = 300; AI.t = 0; AI.nextAttack = AI.diff.firstAttack; AI.nextHarass = AI.diff.harassEvery ? AI.diff.harassEvery + 60 : Infinity;
  const y = heightAt(HIVE_POS.x, HIVE_POS.z);
  const core = makeStructure('hive', HIVE_POS.x, HIVE_POS.z, FAC.core.hp, FAC.core.radius, TEAM_E);
  core.name = FAC.core.name;
  core.members[0].y = y + 8; core.model = FAC_KEY === 'ascendancy' ? ascCoreModel() : hiveCoreModel(); core.model.position.set(HIVE_POS.x, y, HIVE_POS.z); core.model.rotation.y = 0.45; scene.add(core.model);
  HIVEST.core = core; STRUCTS.push(core);
  for (let i = 0; i < 8; i++) HIVEST.slots.push({ ...hiveSlotPos(i, 8, 32), s: null });
  for (let i = 0; i < 6; i++) HIVEST.towers.push({ ...hiveSlotPos(i + 0.5, 6, 54), s: null });
  if (FAC_KEY === 'ascendancy') { techifyHiveGround(); buildMinimapBg(); }
  // the hive starts with a well, a brood chamber and two spine spitters facing the firebase
  hiveBuild('well', true); hiveBuild('brood', true);
  hiveBuild('spitter', true); hiveBuild('spitter', true);
  // the base starts hidden in the fog: scans only narrow it down to three sites, one of them real
  setupHiveSites();
  hideHiveSite();
  updateHiveSites(1);
}

// ---------- the hidden hive: three possible sites, only one real ----------
const SITES = { list: [], found: false, t: 0, objs: [], props: [], col: null };
function setupHiveSites() {
  const lim = MAP_HALF - 95, real = { x: HIVE_POS.x, z: HIVE_POS.z, real: true };
  const dHQ = Math.sqrt(dist2(HQ_POS.x, HQ_POS.z, real.x, real.z));
  const picks = [real];
  for (let tries = 0; picks.length < 3 && tries < 6000; tries++) {
    const p = { x: rand(-lim, lim), z: rand(-lim, lim), real: false }, k = tries > 3000 ? 0.7 : 1;
    if (Math.hypot(p.x, p.z) < 110 * k) continue;                                                     // away from the centre
    if (Math.sqrt(dist2(p.x, p.z, HQ_POS.x, HQ_POS.z)) < Math.max(230, dHQ * 0.7) * k) continue;     // far from the firebase, like the real one
    if (picks.some(q => dist2(p.x, p.z, q.x, q.z) < (170 * k) ** 2)) continue;                       // spread out
    picks.push(p);
  }
  picks.sort(() => Math.random() - 0.5);
  picks.forEach((p, i) => { p.name = 'ABC'[i]; p.state = 'unknown'; });
  SITES.list = picks; SITES.found = false;
}
const fowExplored = (x, z) => { const i = Math.floor(fowCell(x)), j = Math.floor(fowCell(z)); return i >= 0 && j >= 0 && i < FOW.N && j < FOW.N && FOW.exp[j * FOW.N + i] > 0.3; };
function exploredNear(x, z, r) {
  if (fowExplored(x, z)) return true;
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, rr = i % 2 ? r : r * 0.55; if (fowExplored(x + Math.sin(a) * rr, z + Math.cos(a) * rr)) return true; }
  return false;
}
// strip the site's tell-tale ground (creep tint, bio props, tech plaza) until someone actually sees it
function hideHiveSite() {
  const col = terrainMesh.geometry.attributes.color;
  SITES.col = Float32Array.from(col.array);
  for (let i = 0; i < col.count; i++) if (GROUND.k[i] > 0) col.setXYZ(i, GROUND.base[i * 3], GROUND.base[i * 3 + 1], GROUND.base[i * 3 + 2]);
  col.needsUpdate = true;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), p = new THREE.Vector3();
  SITES.props = [];
  for (const h of GROUND.hiveProps) {
    for (let i = 0; i < h.im.count; i++) { h.im.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (h.near(p.x, p.z)) { SITES.props.push([h.im, i, m.clone()]); h.im.setMatrixAt(i, zero); } }
    h.im.instanceMatrix.needsUpdate = true;
  }
  for (const o of SITES.objs) o.visible = false;
  buildMinimapBg();
}
function revealHiveSite() {
  const col = terrainMesh.geometry.attributes.color;
  col.array.set(SITES.col); col.needsUpdate = true;
  for (const [im, i, m] of SITES.props) { im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true; }
  for (const o of SITES.objs) o.visible = true;
  buildMinimapBg();
}
// enemy buildings show once their spot has been explored (and are remembered after); sites resolve when scouted
function updateHiveSites(dt) {
  SITES.t -= dt; if (SITES.t > 0) return; SITES.t = 0.25;
  for (const t of STRUCTS) if (t.team === TEAM_E && t.model) { if (!t.seen && fowExplored(t.x, t.z)) t.seen = true; t.model.visible = !!t.seen; }
  for (const s of SITES.list) {
    if (s.state !== 'unknown' || !exploredNear(s.x, s.z, 42)) continue;
    if (s.real) {
      SITES.found = true; s.state = 'found'; revealHiveSite();
      for (const o of SITES.list) if (o.state === 'unknown') o.state = 'clear';
      banner(FAC_KEY === 'ascendancy' ? 'SANCTUM LOCATED' : 'HIVE LOCATED', `Site ${s.name} · that's the one`, 4);
      radio(`Contact at site ${s.name}! That's the ${FAC_KEY === 'ascendancy' ? 'sanctum' : 'hive'}. Mark it and bring everything.`, true);
      sfx('alert');
    } else {
      s.state = 'clear';
      radio(`Site ${s.name} is clear. No ${FAC.short} presence there.`);
    }
  }
}
const hiveCount = (type) => [...HIVEST.slots, ...HIVEST.towers].filter(o => o.s && o.s.alive && o.s.kind2 === type).length;
const hiveReady = (type) => [...HIVEST.slots, ...HIVEST.towers].some(o => o.s && o.s.alive && o.s.kind2 === type && o.s.ready);
function hiveBuild(type, instant = false) {
  const tower = !!FAC.towers[type];
  const d = tower ? FAC.towers[type] : FAC.modules[type];
  const list = tower ? HIVEST.towers : HIVEST.slots;
  // towers prefer the side facing the firebase
  const free = list.filter(o => !o.s || !o.s.alive).sort((a, b) => dist2(a.x, a.z, BASE.x, BASE.z) - dist2(b.x, b.z, BASE.x, BASE.z));
  if (!free.length) return false;
  const slot = free[0];
  const s = makeStructure(tower ? 'atower' : 'amod', slot.x, slot.z, d.hp, tower ? 3.5 : 6, TEAM_E);
  s.kind2 = type; s.name = d.name; s.ready = instant; s.buildT = instant ? 1 : 0; s.buildTime = d.time;
  const asc = FAC_KEY === 'ascendancy';
  s.model = tower ? (asc ? ascTowerModel(type) : hiveTowerModel(type)) : (asc ? ascModuleModel(type) : hiveModuleModel(type));
  const y = heightAt(slot.x, slot.z);
  s.model.position.set(slot.x, y, slot.z); s.model.rotation.y = Math.atan2(BASE.x - slot.x, BASE.z - slot.z);
  if (!instant) { s.model.scale.setScalar(0.2); s.hp = d.hp * 0.3; }
  s.members[0].y = y + 3;
  if (tower) { s.weapon = d.weapon; s.cd = 0; s.yaw = s.model.rotation.y; s.target = null; s.scan = 0; }
  scene.add(s.model);
  s.seen = fowExplored(s.x, s.z); s.model.visible = s.seen;   // hidden in the fog until scouted
  slot.s = s; STRUCTS.push(s);
  if (!instant) {
    if (asc) { shockRing(slot.x, slot.z, 7, 0x5fd8ff, 0.8); for (let i = 0; i < 14; i++) FX.spawn(slot.x + rand(-3, 3), y + rand(0, 6), slot.z + rand(-3, 3), 0, rand(1, 4), 0, 0.6, 0.8, 0.1, COL.cyan, COL.plasma, 1); }
    else for (let i = 0; i < 14; i++) SMOKE.spawn(slot.x + rand(-3, 3), y + 0.5, slot.z + rand(-3, 3), rand(-1, 1), rand(1, 3), rand(-1, 1), 1.6, 1, 3, COL.blood, COL.smoke, 0.6, 0, 1);
  }
  return true;
}
function onHiveStructDestroyed(s) {
  const kind = FAC_KEY === 'ascendancy' ? 'plasma' : 'purple';
  explosion(s.x, heightAt(s.x, s.z) + 2, s.z, s.kind === 'hive' ? 10 : 5, kind);
  scene.remove(s.model);
  HIVEST.destroyed++;
  if (s.kind === 'hive') {
    for (let i = 0; i < 8; i++) setTimeout(() => explosion(s.x + rand(-16, 16), heightAt(s.x, s.z) + rand(2, 12), s.z + rand(-16, 16), 7, kind), i * 220);
    // the rest of the hive withers with the core
    for (const o of [...HIVEST.slots, ...HIVEST.towers]) if (o.s && o.s.alive) o.s.damage(1e9);
    endGame(true);
  } else say(`${s.name} destroyed.`);
}
// ---------- AI opponent ----------
function updateHive(dt) {
  if (!HIVEST.on || !HIVEST.core.alive) return;
  const D = AI.diff;
  AI.t += dt;
  updateHiveSites(dt);
  // pulse the core orb + grow structures under construction
  const ud = HIVEST.core.model.userData;
  if (ud.ring) { ud.orb.rotation.y += dt * 0.8; ud.orb.position.y += Math.sin(G.time * 1.5) * 0.01; ud.ring.rotation.z += dt * 0.5; }
  else if (ud.orb) ud.orb.scale.setScalar(1 + Math.sin(G.time * 2.2) * 0.12);
  for (const o of [...HIVEST.slots, ...HIVEST.towers]) {
    const s = o.s; if (!s || !s.alive) continue;
    if (!s.ready) {
      s.buildT += dt; const k = Math.min(1, s.buildT / s.buildTime);
      s.model.scale.setScalar(0.2 + 0.8 * k); s.hp = Math.min(s.hpMax, s.hp + s.hpMax * 0.7 * dt / s.buildTime);
      if (k >= 1) s.ready = true;
    } else if (s.kind === 'atower') updateTurret(s, dt);
    if (G.time - s.lastHit > 12) s.hp = Math.min(s.hpMax, s.hp + 6 * dt);
  }
  if (G.time - HIVEST.core.lastHit > 12) HIVEST.core.hp = Math.min(HIVEST.core.hpMax, HIVEST.core.hp + 10 * dt);
  // economy
  AI.supply += (HIVE_ECON.baseIncome + hiveCount('well') * HIVE_ECON.wellIncome * (hiveReady('well') ? 1 : 0)) * D.income * dt;
  AI.tick = (AI.tick || 0) - dt;
  if (AI.tick > 0) return;
  AI.tick = 1.5;
  const mine = SQUADS.filter(s => s.alive && s.team === TEAM_E);
  // 1) build order (also rebuilds anything destroyed)
  const want = {};
  let pending = 0;
  for (const step of FAC.plan) {
    want[step] = (want[step] || 0) + 1;
    if (hiveCount(step) < want[step]) {
      const d = FAC.towers[step] || FAC.modules[step];
      const list = FAC.towers[step] ? HIVEST.towers : HIVEST.slots;
      if (!list.some(o => !o.s || !o.s.alive)) continue;   // no free spot for this step: skip it
      if (AI.supply >= d.cost) { AI.supply -= d.cost; hiveBuild(step); } else pending = d.cost;
      break;
    }
  }
  // 2) defend: anything of the player's near the hive pulls the home army in
  const intruder = SQUADS.find(s => s.alive && s.team === TEAM_P && !s.inBunker && dist2(s.x, s.z, HIVE_POS.x, HIVE_POS.z) < 95 * 95);
  if (intruder) for (const s of mine) if (s.aiRole !== 'attack' || dist2(s.x, s.z, HIVE_POS.x, HIVE_POS.z) < 120 * 120) { s.order = 'amove'; s.tx = intruder.x; s.tz = intruder.z; s.path = null; }
  // 3) produce units: they claw up out of the ground around the hive
  if (mine.length < D.cap) {
    const opts = Object.keys(FAC.units).filter(k => hiveReady(FAC.units[k][0]));
    if (opts.length) {
      const min = AI.t / 60;
      const weights = { skitter: 3, spitter: 2.5, thrall: 4, carapace: min > 6 ? 2.2 : 1.2, warden: min > 6 ? 2.2 : 1.2, wraith: min > 6 ? 1.8 : 1, seraph: min > 6 ? 1.8 : 1, gnats: 1.3, shards: 1.3 };
      // commit to a pick until it's affordable, so the hive actually saves up for armor / air
      if (!AI.want || !opts.includes(AI.want)) {
        let tot = 0; for (const k of opts) tot += weights[k];
        let r = rand(0, tot); AI.want = opts[0];
        for (const k of opts) { r -= weights[k]; if (r <= 0) { AI.want = k; break; } }
      }
      const pick = AI.want;
      // once it has a small army, the hive saves up for its next structure before buying more units
      const saving = pending && mine.length >= 4 && !intruder;
      if (!saving && AI.supply >= FAC.units[pick][1]) {
        AI.supply -= FAC.units[pick][1]; AI.want = null;
        const a = rand(0, Math.PI * 2), rr = rand(18, 30);
        const rally = { x: lerp(HIVE_POS.x, BASE.x, 0.2) + rand(-25, 25), z: lerp(HIVE_POS.z, BASE.z, 0.2) + rand(-12, 12) };
        const s = alienArrive(UNITS[pick], HIVE_POS.x + Math.sin(a) * rr, HIVE_POS.z + Math.cos(a) * rr, FAC.arrive === 'warp' || UNITS[pick].air ? 'warp' : 'burrow',
          { order: 'amove', tx: rally.x, tz: rally.z, ax: rally.x, az: rally.z, aiRole: 'army', path: null });
        s.aiRole = 'army';
      }
    }
  }
  // 4) attack waves: launch when the army is big enough, or when the timer runs out
  const army = mine.filter(s => s.aiRole === 'army');
  const goal = Math.round(D.armyBase + D.armyPerMin * AI.t / 60);
  if (AI.t >= AI.nextAttack && (army.length >= goal || AI.t >= AI.nextAttack + 120) && army.length >= 3) {
    AI.attacks++;
    AI.nextAttack = AI.t + 110 + rand(0, 40);
    const flank = rand(-80, 80);
    for (const s of army) {
      s.aiRole = 'attack'; s.order = 'amove';
      s.tx = lerp(HIVE_POS.x, BASE.x, 0.5) + flank + rand(-15, 15); s.tz = lerp(HIVE_POS.z, BASE.z, 0.5) + rand(-15, 15);
      s.path = [{ x: BASE.x + rand(-12, 12), z: BASE.z + rand(-12, 12) }];
    }
    banner(`${FAC.short.toUpperCase()} ASSAULT INBOUND`, `${army.length} enemy squads moving on the firebase`, 4);
    radio(`Long-range scans: ${FAC.name} is sending ${army.length} squads at us!`, true);
    sfx('alert');
  }
  // 5) harass: broods burrow up / thralls teleport in next to the player's forces (their answer to hellpods)
  if (AI.t >= AI.nextHarass && D.harassEvery) {
    AI.nextHarass = AI.t + D.harassEvery + rand(-20, 20);
    const targets = [...SQUADS.filter(s => s.alive && s.team === TEAM_P && !s.inBunker && s.members.some(m => m.alive && !m.hidden)), ...BUNKERS.filter(b => b.alive)];
    const hk = FAC.harass[Math.floor(rand(0, FAC.harass.length))];
    const useThrall = FAC.arrive === 'warp';
    const def = UNITS[hk];
    // their answer to hellpods is free (like ours): only the timer limits it
    if (targets.length && hiveReady('brood')) {
      const t = targets[Math.floor(rand(0, targets.length))];
      const a = rand(0, Math.PI * 2), x = t.x + Math.sin(a) * rand(14, 22), z = t.z + Math.cos(a) * rand(14, 22);
      telegraphArrival(def, x, z, useThrall ? 'warp' : 'burrow', 4);
      later(0.7, () => telegraphArrival(def, x + rand(-8, 8), z + rand(-8, 8), useThrall ? 'warp' : 'burrow', 4));
      radio(useThrall ? 'Phase signatures near our troops — the Ascendancy is teleporting in!' : 'Seismic contacts under our squads — the Brood is digging up!', true);
      sfx('alert');
    }
    // their answer to drone hives: once they have a spire, a swarm can erupt from a spore nest / warp beacon (100, like ours)
    const sw = UNITS[FAC.swarm];
    if (targets.length && hiveReady('spire') && AI.supply >= 100 && Math.random() < 0.6) {
      AI.supply -= 100;
      const t = targets[Math.floor(rand(0, targets.length))];
      const a = rand(0, Math.PI * 2), x = t.x + Math.sin(a) * rand(20, 28), z = t.z + Math.cos(a) * rand(20, 28);
      telegraphArrival(sw, x, z, useThrall ? 'warp' : 'burrow', 4);
      later(2, () => radio(useThrall ? 'Warp beacon spotted: Shard Drones incoming!' : 'A spore nest is breaking the surface: Gnat Swarm incoming!', true));
    }
  }
}
function pickEnemyStruct(cx, cy) {
  const g = groundPick(cx, cy); if (!g) return null;
  for (const s of STRUCTS) if (s.alive && s.team === TEAM_E && s.seen && dist2(g.x, g.z, s.x, s.z) < (s.radius + 2) ** 2) return s;
  return null;
}
