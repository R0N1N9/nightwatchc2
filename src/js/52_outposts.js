// ---------- Skirmish expansions: neutral sites around the map where you can drop an outpost firebase ----------
const OUTPOST = { cost: 400, hp: 4500, slots: 3, sockets: 2, income: 1.5 };
const EXPANSIONS = [];
function setupExpansions() {
  for (const e of EXPANSIONS) if (e.marker) scene.remove(e.marker);
  EXPANSIONS.length = 0;
  const lim = MAP_HALF - 60;
  const ok = (x, z, near) => {
    const dh = Math.sqrt(dist2(x, z, HQ_POS.x, HQ_POS.z));
    if (near ? dh < 140 || dh > 215 : dh < 150) return false;                              // the first one is a "natural" close to home
    if (dist2(x, z, HIVE_POS.x, HIVE_POS.z) < 170 * 170) return false;
    if (SITES.list.some(s => dist2(x, z, s.x, s.z) < 95 * 95)) return false;                // keep clear of the possible hive sites
    return !EXPANSIONS.some(e => dist2(x, z, e.x, e.z) < 150 * 150);
  };
  for (let tries = 0; EXPANSIONS.length < 4 && tries < 8000; tries++) {
    const x = rand(-lim, lim), z = rand(-lim, lim);
    if (!ok(x, z, EXPANSIONS.length === 0 && tries < 4000)) continue;
    EXPANSIONS.push({ i: EXPANSIONS.length, x, z, base: null, marker: expansionMarker(x, z) });
  }
}
function expansionMarker(x, z) {
  const g = new THREE.Group(), y = heightAt(x, z);
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 0.15, 6), SMAT.ghost); hex.position.y = 0.2;
  const ring = new THREE.Mesh(new THREE.RingGeometry(12.5, 13.3, 6).rotateX(-Math.PI / 2), glowMat(0x46d3ff, 1.4)); ring.position.y = 0.3; ring.rotation.y = Math.PI / 6;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 5, 6), SMAT.concreteD); pole.position.y = 2.5;
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), glowMat(0x46d3ff, 2.2)); lamp.position.y = 5.3;
  g.add(hex, ring, pole, lamp); g.position.set(x, y, z); g.userData.lamp = lamp;
  scene.add(g);
  return g;
}
const pickExpansion = (g) => g && EXPANSIONS.find(e => !e.base && dist2(g.x, g.z, e.x, e.z) < 14 * 14);

function dropOutpost(site) {
  if (!site || site.base) return;
  if (G.supply < OUTPOST.cost) return say('Insufficient supply.', true);
  G.supply -= OUTPOST.cost;
  const y = heightAt(site.x, site.z), rot = rand(0, Math.PI * 2);
  const model = buildHQModel(); model.scale.setScalar(0.62); model.rotation.y = rot; model.position.set(site.x, y - 0.3 + 160, site.z); scene.add(model);
  const b = makeStructure('outpost', site.x, site.z, OUTPOST.hp, 10);
  Object.assign(b, { model, site, nSlots: OUTPOST.slots, dropT: 0, ready: false, dropping: true, gy: y - 0.3, slots: [], sockets: [], extra: [] });
  b.members[0].y = 4;
  for (let i = 0; i < OUTPOST.slots; i++) {
    const a = rot + i * Math.PI * 2 / 3 + Math.PI / 3, x = site.x + Math.sin(a) * 15, z = site.z + Math.cos(a) * 15;
    const plate = M(new THREE.CylinderGeometry(4.2, 4.2, 0.12, 6), SMAT.ghost, x, heightAt(x, z) + 0.6, z); plate.castShadow = false; plate.visible = false; scene.add(plate);
    b.slots.push({ i, x, z, a, type: null, build: 0, buildTime: 0, model: null, plate, research: null, base: b });
  }
  for (let i = 0; i < OUTPOST.sockets; i++) {
    const a = rot + i * Math.PI + Math.PI / 2, x = site.x + Math.sin(a) * 27, z = site.z + Math.cos(a) * 27, sy = heightAt(x, z);
    const pad = M(new THREE.CylinderGeometry(3.4, 3.6, 0.5, 10), SMAT.concreteD, x, sy + 0.1, z); pad.visible = false; scene.add(pad);
    const ring = M(new THREE.RingGeometry(3.6, 3.9, 32).rotateX(-Math.PI / 2), SMAT.ghost, x, sy + 0.4, z); ring.visible = false; scene.add(ring);
    b.extra.push(pad);
    b.sockets.push({ i, x, z, a, type: null, build: 0, buildTime: 0, model: null, ring, turret: null, base: b });
  }
  site.base = b; site.marker.visible = false;
  STRUCTS.push(b); BASES.push(b);
  radio('Outpost inbound by HALO drop. Clear the LZ!');
  sfx('whoosh', site.x, site.z, 1);
}
function updateOutpost(b, dt) {
  const mdl = b.model.userData;
  if (mdl.dish) mdl.dish.rotation.y += dt * 0.6;
  if (mdl.beacon) mdl.beacon.visible = (G.time % 1.4) < 0.7;
  if (!b.ready) {
    b.dropT += dt;
    const k = Math.min(1, b.dropT / 2.6), h = (1 - k) ** 2 * 160;
    b.model.position.y = b.gy + h;
    if (h > 2) for (let j = 0; j < 4; j++) FX.spawn(b.x + rand(-4, 4), b.gy + h + rand(0, 4), b.z + rand(-4, 4), rand(-2, 2), rand(6, 14), rand(-2, 2), rand(0.4, 0.8), rand(2.5, 4), 0.4, COL.fire, COL.fire2, 1);
    if (k >= 1) {
      b.ready = true; b.dropping = false;
      dustBurst(b.x, b.z, 16); sfx('pod', b.x, b.z, 1.2); sfx('boom', b.x, b.z, 0.6);
      areaDamage(b.x, b.z, 12, 120, 'blast', TEAM_P, null, false);
      CAM.shake = Math.max(CAM.shake, clamp(1 - Math.sqrt(dist2(b.x, b.z, CAM.x, CAM.z)) / 200, 0, 1) * 0.8);
      for (const o of b.extra) o.visible = true;
      for (const s of b.sockets) s.ring.visible = !s.type;
      updateSlotPlates();
      say(`Outpost online: ${OUTPOST.slots} module slots, ${OUTPOST.sockets} turret sockets, +${OUTPOST.income} supply/s.`);
    }
    return;
  }
}
function onOutpostDestroyed(b) {
  for (let i = 0; i < 3; i++) setTimeout(() => explosion(b.x + rand(-8, 8), b.gy + 3, b.z + rand(-8, 8), 5), i * 250);
  scene.remove(b.model);
  for (const s of b.slots) { if (s.model) scene.remove(s.model); scene.remove(s.plate); s.research = null; }
  for (const s of b.sockets) { if (s.turret && s.turret.alive) s.turret.damage(1e9); if (s.model) scene.remove(s.model); scene.remove(s.ring); }
  for (const o of b.extra) scene.remove(o);
  const i = BASES.indexOf(b); if (i > 0) BASES.splice(i, 1);
  b.site.base = null; b.site.marker.visible = true;
  if (SEL_BASE && SEL_BASE.base === b) SEL_BASE = null;
  radio('We lost an outpost! The site is open again.', true);
}
