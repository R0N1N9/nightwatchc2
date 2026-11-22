// ---------- Skirmish: the SENTINEL compound (models, structures, AI opponent) ----------
// Garrison: a fenced night compound round a data-center tower (Kestrel Ridge style): substations,
// barracks, a titan armory, a helipad, watchtowers with searchlights and flak nests.
// Augments: the hard-light variant: gunmetal, amber trim, cyan energy and red hard-light crystals.
const HM = {};
function initHiveMats() {
  if (HM.chitin) return;
  HM.chitin = celMat(0x464a52);        // gunmetal walls
  HM.chitinL = celMat(0x60656e);       // lighter panels
  HM.flesh = celMat(0x6a6d72);         // concrete
  HM.bone = celMat(0x857a62);          // sandbags / FDE
  HM.glow = glowMat(0xff2a4a, 1.8);    // SENTINEL red
  HM.glowG = glowMat(0xffb35a, 1.6);   // sodium amber
  HM.liquid = new THREE.MeshBasicMaterial({ color: 0xd8ecff });   // lit office windows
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
  HM.metal = celMat(0x4c515b);
  HM.metalD = celMat(0x2c2f35);
  HM.gold = celMat(0xc8902e);
  HM.energy = glowMat(0x30e0ff, 1.8);
  HM.portal = new THREE.MeshStandardMaterial({ color: 0x061418, emissive: 0x30e0ff, emissiveIntensity: 1.5, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  HM.crystal = new THREE.MeshStandardMaterial({ color: 0x3a0810, emissive: 0xff2a4a, emissiveIntensity: 1.5, roughness: 0.15, metalness: 0.3, flatShading: true });
}
function ascCoreModel() { return shrink(ascCoreModelFull(), 0.72); }
function ascCoreModelFull() {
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
function ascModuleModel(type) { return shrink(ascModuleModelFull(type), 0.75); }
function ascModuleModelFull(type) {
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
function ascTowerModel(type) { return shrink(ascTowerModelFull(type), 0.85); }
function ascTowerModelFull(type) {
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
// the SENTINEL core: a data-center tower, dark office glass storeys with lit windows, a rooftop plant deck,
// red aviation lights. `orb` is the rooftop beacon (it pulses).
function hiveCoreModel() { return shrink(hiveCoreModelFull(), 0.68); }
function hiveCoreModelFull() {
  const g = new THREE.Group();
  g.add(hM(new THREE.CylinderGeometry(17, 18, 1.2, 8), HM.flesh, 0, 0, 0, 0, Math.PI / 8, 0));
  g.add(hM(new THREE.BoxGeometry(16, 4.5, 14), HM.chitinL, 0, 2.6, 0));                 // lobby
  g.add(hM(new THREE.BoxGeometry(5, 0.4, 3), HM.glowG, 0, 4.2, 7.3));                   // lit entrance canopy
  g.add(hM(new THREE.BoxGeometry(12, 22, 11), HM.chitin, 0, 15.5, 0));                  // the tower
  const W = [];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 6; i++) for (const side of [0, 1, 2, 3]) {
    if ((f * 7 + i * 3 + side) % 5 === 0) continue;   // a few dark offices
    const along = -4.6 + i * 1.84, y = 7.2 + f * 3.3;
    const ry = side * Math.PI / 2, half = side % 2 ? 6.01 : 5.51;
    const x = side % 2 ? (side === 1 ? half : -half) : along, z = side % 2 ? along * 0.9 : (side === 0 ? half : -half);
    W.push(hM(new THREE.PlaneGeometry(1.3, 1.5), HM.liquid, x, y, z, 0, ry, 0));
  }
  for (const w of W) { w.castShadow = false; g.add(w); }
  g.add(hM(new THREE.BoxGeometry(12.6, 0.6, 11.6), HM.chitinL, 0, 26.7, 0));
  for (const [x, z] of [[-3, -2], [2.5, 2], [3, -3]]) g.add(hM(new THREE.BoxGeometry(2.4, 1.6, 2.4), HM.chitinL, x, 27.8, z));
  g.add(hM(new THREE.CylinderGeometry(0.08, 0.1, 6, 4), HM.chitin, -4, 30, 3));
  for (const [x, z] of [[-5.8, -5.3], [5.8, -5.3], [-5.8, 5.3], [5.8, 5.3]]) g.add(hM(new THREE.SphereGeometry(0.28, 8, 6), HM.glow, x, 27.2, z));
  // perimeter fence with red-lit posts
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.add(hM(new THREE.BoxGeometry(6.4, 2.4, 0.06), HM.chitinL, Math.sin(a) * 16.5, 1.8, Math.cos(a) * 16.5, 0, a, 0)); }
  const orb = hM(new THREE.SphereGeometry(0.7, 12, 8), HM.glow, -4, 33.4, 3); g.add(orb);
  g.userData = { orb };
  return bakeStatic(g, [orb]);
}
function hiveModuleModel(type) { return shrink(hiveModuleModelFull(type), 0.75); }
function hiveModuleModelFull(type) {
  const g = new THREE.Group();
  g.add(hM(new THREE.CylinderGeometry(6, 6.3, 0.5, 8), HM.flesh, 0, 0.1, 0, 0, Math.PI / 8, 0));
  if (type === 'well') {
    // power substation: transformers, insulators, a hazard fence
    for (const x of [-2.4, 0, 2.4]) { g.add(hM(new THREE.BoxGeometry(1.8, 2.6, 2.2), HM.chitinL, x, 1.6, 0)); for (const dz of [-0.6, 0.6]) g.add(hM(new THREE.CylinderGeometry(0.12, 0.2, 1.2, 6), HM.bone, x, 3.4, dz)); }
    g.add(hM(new THREE.BoxGeometry(8.4, 0.2, 0.2), HM.chitin, 0, 4.6, 0));
    for (let i = 0; i < 4; i++) g.add(hM(new THREE.BoxGeometry(0.8, 0.5, 0.05), HM.glowG, -3 + i * 2, 1.2, 1.12));
    g.add(hM(new THREE.SphereGeometry(0.22, 8, 6), HM.glow, 3.6, 3.0, -1.5));
  } else if (type === 'brood') {
    // barracks: a long prefab block, lit windows and a door lamp (troops come out of here)
    g.add(hM(new THREE.BoxGeometry(9.5, 3.2, 4.6), HM.chitinL, 0, 2.0, 0));
    g.add(hM(new THREE.BoxGeometry(10, 0.4, 5.2), HM.chitin, 0, 3.8, 0));
    for (let i = 0; i < 5; i++) { const w = hM(new THREE.PlaneGeometry(1.1, 0.8), HM.liquid, -3.6 + i * 1.8, 2.4, 2.31); w.castShadow = false; g.add(w); }
    g.add(hM(new THREE.BoxGeometry(1.4, 2.2, 0.1), HM.chitin, 0, 1.5, 2.32));
    g.add(hM(new THREE.BoxGeometry(0.8, 0.2, 0.3), HM.glowG, 0, 3.0, 2.45));
  } else if (type === 'forge') {
    // titan armory: a hardened hangar, red light spilling from the door slit
    g.add(hM(new THREE.BoxGeometry(8, 5, 7), HM.chitin, 0, 2.8, 0));
    g.add(hM(new THREE.BoxGeometry(8.6, 0.6, 7.6), HM.chitinL, 0, 5.5, 0));
    g.add(hM(new THREE.BoxGeometry(5.2, 0.35, 0.1), HM.glow, 0, 0.6, 3.52));
    g.add(hM(new THREE.BoxGeometry(5.2, 4.0, 0.12), HM.chitinL, 0, 2.8, 3.56));
  } else if (type === 'spire') {
    // helipad and a little control cab
    g.add(hM(new THREE.CylinderGeometry(5.5, 5.5, 0.15, 16), HM.chitin, 0, 0.45, 0));
    g.add(hM(new THREE.BoxGeometry(0.5, 0.05, 3.2), HM.glowG, -1.1, 0.56, 0)); g.add(hM(new THREE.BoxGeometry(0.5, 0.05, 3.2), HM.glowG, 1.1, 0.56, 0)); g.add(hM(new THREE.BoxGeometry(2.2, 0.05, 0.5), HM.glowG, 0, 0.56, 0));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.add(hM(new THREE.SphereGeometry(0.15, 6, 4), HM.glow, Math.sin(a) * 5.3, 0.6, Math.cos(a) * 5.3)); }
    g.add(hM(new THREE.CylinderGeometry(0.6, 0.7, 6, 6), HM.chitinL, 4.8, 3, -4.8));
    g.add(hM(new THREE.BoxGeometry(2.2, 1.6, 2.2), HM.chitin, 4.8, 6.6, -4.8));
    const w = hM(new THREE.CylinderGeometry(1.15, 1.15, 0.6, 8, 1, true), HM.liquid, 4.8, 6.8, -4.8); w.castShadow = false; g.add(w);
  }
  return bakeStatic(g);
}
// watchtowers (searchlight + gun cab on stilts) and flak nests
function hiveTowerModel(type) { return shrink(hiveTowerModelFull(type), 0.85); }
function hiveTowerModelFull(type) {
  const g = new THREE.Group();
  g.add(hM(new THREE.CylinderGeometry(3.4, 3.6, 0.5, 8), HM.flesh, 0, 0.2, 0));
  const muzzles = [];
  let head;
  if (type === 'spitter') {
    for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) g.add(hM(new THREE.BoxGeometry(0.22, 6.2, 0.22), HM.chitin, x, 3.3, z, 0.06 * Math.sign(z), 0, -0.06 * Math.sign(x)));
    g.add(hM(new THREE.BoxGeometry(3.2, 0.3, 3.2), HM.chitinL, 0, 6.3, 0));
    head = new THREE.Group(); head.position.y = 7.2; g.add(head);
    head.add(hM(new THREE.BoxGeometry(2.6, 1.6, 2.6), HM.chitin, 0, 0.2, 0));
    head.add(hM(new THREE.BoxGeometry(2.9, 0.25, 2.9), HM.chitinL, 0, 1.15, 0));
    head.add(hM(new THREE.BoxGeometry(0.6, 0.4, 0.6), HM.glowG, 0, 1.45, 0.9));        // searchlight
    head.add(hM(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 6), HM.chitin, 0, 0.0, 1.9)).rotation.x = Math.PI / 2;
    const beam = hM(new THREE.ConeGeometry(2.8, 14, 14, 1, true).translate(0, -7, 0), new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, 1.45, 1.1, -Math.PI / 2 - 0.5);
    beam.castShadow = false; head.add(beam);
    muzzles.push(new THREE.Vector3(0, 7.2, 2.8));
  } else {
    // flak nest: sandbag ring, twin AA barrels
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.add(hM(new THREE.BoxGeometry(1.4, 0.8, 0.7), HM.bone, Math.sin(a) * 2.6, 0.8, Math.cos(a) * 2.6, 0, a + Math.PI / 2, 0)); }
    head = new THREE.Group(); head.position.y = 1.9; g.add(head);
    head.add(hM(new THREE.CylinderGeometry(0.9, 1.1, 0.8, 10), HM.chitin, 0, 0, 0));
    for (const sx of [-0.4, 0.4]) { const b = hM(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 6), HM.chitinL, sx, 0.9, 0.8); b.rotation.x = Math.PI / 2 - 0.7; head.add(b); muzzles.push(new THREE.Vector3(sx, 3.6, 1.8)); }
    head.add(hM(new THREE.SphereGeometry(0.16, 6, 4), HM.glow, 0, 0.5, -0.8));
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
  { const fl = new THREE.PointLight(0xdfe8ff, 260, 85, 1.6); fl.position.set(HIVE_POS.x - 7, y + 28, HIVE_POS.z + 4); scene.add(fl); }
  HIVEST.core = core; STRUCTS.push(core);
  for (let i = 0; i < 8; i++) HIVEST.slots.push({ ...hiveSlotPos(i, 8, 23), s: null });
  for (let i = 0; i < 6; i++) HIVEST.towers.push({ ...hiveSlotPos(i + 0.5, 6, 38), s: null });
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
      banner(FAC_KEY === 'ascendancy' ? 'AUGMENT CORE LOCATED' : 'SENTINEL CORE LOCATED', `Site ${s.name} · that's the one`, 4);
      radio(`Contact at site ${s.name}! That's the ${FAC_KEY === 'ascendancy' ? 'Augment core' : 'SENTINEL core'}. Mark it and bring everything.`, true, 'OVERWATCH'); nwVoice('contact', { x: s.x, z: s.z, n: 3 });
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
    banner(`${FAC.short.toUpperCase()} ASSAULT INBOUND`, `${army.length} enemy squads moving on the command post`, 4);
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
      radio(useThrall ? 'Hard-light signatures near our teams. Augments phasing in!' : 'Garrison breaching from the service tunnels under our teams!', true);
      sfx('alert');
    }
    // their answer to drone hives: once they have a spire, a swarm can erupt from a spore nest / warp beacon (100, like ours)
    const sw = UNITS[FAC.swarm];
    if (targets.length && hiveReady('spire') && AI.supply >= 100 && Math.random() < 0.6) {
      AI.supply -= 100;
      const t = targets[Math.floor(rand(0, targets.length))];
      const a = rand(0, Math.PI * 2), x = t.x + Math.sin(a) * rand(20, 28), z = t.z + Math.cos(a) * rand(20, 28);
      telegraphArrival(sw, x, z, useThrall ? 'warp' : 'burrow', 4);
      later(2, () => radio(useThrall ? 'Hard-light beacon spotted: Hunter Drones incoming!' : 'Drone launcher deployed: Patrol Drones incoming!', true));
    }
  }
}
function pickEnemyStruct(cx, cy) {
  const g = groundPick(cx, cy); if (!g) return null;
  for (const s of STRUCTS) if (s.alive && s.team === TEAM_E && s.seen && dist2(g.x, g.z, s.x, s.z) < (s.radius + 2) ** 2) return s;
  return null;
}
