// ---------- deployable bunkers ----------
// Unlocked by the "Fortified Positions" research. Dropped from orbit like a hellpod, unfold on landing,
// and hold up to BUNKER.cap squads. Garrisoned squads are untargetable, keep regenerating, and fire out
// of the slits with bonus range and damage while the bunker soaks the hits.
const BUNKERS = [];
function bunkerModel() {
  const g = new THREE.Group();
  g.add(M(new THREE.CylinderGeometry(4.1, 4.4, 0.5, 8), SMAT.concreteD, 0, 0.2, 0, Math.PI / 8));
  const body = new THREE.Group(); g.add(body);
  body.add(M(new THREE.CylinderGeometry(2.9, 3.5, 2.0, 8), SMAT.concrete, 0, 1.45, 0, Math.PI / 8));
  body.add(M(new THREE.CylinderGeometry(3.05, 3.05, 0.32, 8, 1, true), SMAT.metalD, 0, 2.2, 0, Math.PI / 8));
  body.add(M(new THREE.CylinderGeometry(2.6, 3.1, 0.6, 8), SMAT.metal, 0, 2.65, 0, Math.PI / 8));
  body.add(M(new THREE.CylinderGeometry(0.9, 1.1, 0.45, 10), SMAT.metalL, 0, 3.15, 0));
  body.add(M(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), SMAT.metalD, 1.5, 4.0, -0.9));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const pl = M(rbox(2.2, 1.6, 0.35, 0.08), SMAT.metal, Math.sin(a) * 3.35, 1.2, Math.cos(a) * 3.35, a);
    pl.rotation.x = -0.25; body.add(pl);
    body.add(M(new THREE.BoxGeometry(1.4, 0.18, 0.1), SMAT.hazard, Math.sin(a) * 3.55, 1.75, Math.cos(a) * 3.55, a));
  }
  const ring = M(new THREE.TorusGeometry(4.0, 0.45, 6, 20), SMAT.sandbag, 0, 0.45, 0); ring.rotation.x = Math.PI / 2; ring.scale.z = 1.3; g.add(ring);
  const lights = [];
  for (let i = 0; i < 3; i++) { const l = M(sph(0.16, 8, 6), SMAT.metalD, -0.5 + i * 0.5, 2.98, 2.55); body.add(l); lights.push(l); }
  g.userData = { body, lights };
  bakeStatic(body, lights);
  return bakeStatic(g, [body]);
}
function bunkerCap() { return BUNKER.cap + (G.research.bunkerUp ? 1 : 0); }
function canDeployBunker(x, z, quiet) {
  const fail = (m) => { if (!quiet) say(m, true); return false; };
  if (!G.research.bunkers) return fail('Research Fortified Positions at the Armory first.');
  if (BUNKERS.filter(b => b.alive).length >= BUNKER.max) return fail(`Bunker limit reached (${BUNKER.max}).`);
  if (G.supply < BUNKER.cost) return fail('Insufficient supply.');
  if (dist2(x, z, BASE.x, BASE.z) < 40 * 40) return fail('Too close to the firebase.');
  for (const s of STRUCTS) if (s.alive && dist2(x, z, s.x, s.z) < (s.radius + 6) ** 2) return fail('Too close to another structure.');
  return true;
}
function deployBunker(x, z) {
  if (!canDeployBunker(x, z)) return false;
  G.supply -= BUNKER.cost;
  const b = makeStructure('bunker', x, z, BUNKER.hp * (G.research.bunkerUp ? 1.5 : 1), BUNKER.radius);
  b.id = ++SQUAD_ID; b.dropping = true; b.occ = []; b.scan = 0; b.cand = []; b.t = 0;
  b.gy = heightAt(x, z); b.members[0].y = b.gy + 1.5;
  b.model = bunkerModel(); scene.add(b.model);
  b.model.userData.body.scale.y = 0.15;
  b.sx = x - 110; b.sz = z - 130; b.sy = b.gy + 360;
  STRUCTS.push(b); BUNKERS.push(b);
  sfx('whoosh', x, z, 0.9);
  radio('Bunker inbound from orbit. Clear the drop zone!');
  return true;
}
function updateBunker(b, dt) {
  const mdl = b.model, body = mdl.userData.body;
  b.t += dt;
  if (b.dropping) {
    const dur = 2.2, k = Math.min(1, b.t / dur), e = k * k * 0.25 + k * 0.75;
    mdl.position.set(lerp(b.sx, b.x, e), lerp(b.sy, b.gy - 0.2, e), lerp(b.sz, b.z, e));
    mdl.rotation.set(0.5 * (1 - k), b.t * 2, 0);
    for (let j = 0; j < 3; j++) FX.spawn(mdl.position.x + rand(-1, 1), mdl.position.y + rand(0, 2), mdl.position.z + rand(-1, 1), rand(-1, 1), rand(4, 10), rand(-1, 1), rand(0.25, 0.45), rand(2, 3.5), 0.5, COL.fire, COL.fire2, 1);
    if (Math.random() < 0.8) SMOKE.spawn(mdl.position.x, mdl.position.y + 3, mdl.position.z, rand(-1, 1), rand(1, 3), rand(-1, 1), rand(2, 3), 2, 5, COL.smokeD, COL.smoke, 0.5, -0.2, 0.6);
    if (k >= 1) {
      b.dropping = false; b.unfolding = true; b.t = 0;
      mdl.rotation.set(0, rand(0, 6.28), 0); mdl.position.set(b.x, b.gy - 0.2, b.z);
      dustBurst(b.x, b.z, 11); explosion(b.x, b.gy + 1, b.z, 2.5);
      sfx('pod', b.x, b.z, 1.2);
      areaDamage(b.x, b.z, 7, 120, 'blast', TEAM_P, null, false);
      CAM.shake = Math.max(CAM.shake, clamp(1 - Math.sqrt(dist2(b.x, b.z, CAM.x, CAM.z)) / 160, 0, 1) * 0.7);
    }
    return;
  }
  if (b.unfolding) {
    const k = Math.min(1, b.t / BUNKER.unfold);
    body.scale.y = 0.15 + 0.85 * (1 - Math.pow(1 - k, 3));
    if (Math.random() < 0.3) SMOKE.spawn(b.x + rand(-3, 3), b.gy + 0.5, b.z + rand(-3, 3), 0, rand(0.5, 1.5), 0, 1.5, 1, 3, COL.dust, COL.dust2, 0.4, 0, 1);
    if (k >= 1) { b.unfolding = false; say('Bunker deployed and ready for garrison.'); sfx('done'); }
    return;
  }
  // occupancy lights
  const L = mdl.userData.lights;
  for (let i = 0; i < L.length; i++) L[i].material = i < b.occ.length ? SMAT.amber : i < bunkerCap() ? SMAT.metalL : SMAT.metalD;
  b.occ = b.occ.filter(s => s.alive);
  if (G.time - b.lastHit > 8) b.hp = Math.min(b.hpMax, b.hp + 10 * dt);
  if (!b.occ.length) return;
  b.scan -= dt;
  if (b.scan <= 0) { b.scan = 0.3; b.cand = enemiesNear(b, 26 + BUNKER.rangeBonus + 8); }
  for (const s of b.occ) for (const m of s.members) {
    if (!m.alive) continue;
    m.cd -= dt;
    if (m.cd > 0) continue;
    m.cd = 0.2;
    bunkerFire(b, s, m);
  }
}
const _bf = { x: 0, z: 0, y: 0, yaw: 0, recoil: 0, aimT: 0, cd: 0, fx: 0, fz: 0 };
function bunkerFire(b, s, m) {
  for (let li = 0; li < b.cand.length && li < 6; li++) {
    const t = b.cand[li];
    if (!t.alive) continue;
    for (const key of m.weapons) {
      const W = WEAPONS[key];
      if (t.air ? !W.air : !W.ground) continue;
      const v = pickVictim(t, b); if (!v) break;
      const d = Math.sqrt(dist2(b.x, b.z, v.x, v.z)) - (t.isStruct ? t.radius : 0) - b.radius * 0.6;
      if (d > W.range + BUNKER.rangeBonus) continue;
      const a = Math.atan2(v.x - b.x, v.z - b.z) + rand(-0.25, 0.25);
      _bf.x = b.x + Math.sin(a) * 2.6; _bf.z = b.z + Math.cos(a) * 2.6; _bf.y = b.gy + 0.9; _bf.yaw = a;
      fireWeapon(s, _bf, W, t, v);
      m.cd = _bf.cd;
      return;
    }
  }
}
function garrison(s, b) {
  if (!b.alive || b.dropping || b.unfolding) return false;
  if (b.occ.length >= bunkerCap()) { say('Bunker is full.', true); s.order = 'idle'; s.ax = s.x; s.az = s.z; return false; }
  b.occ.push(s); s.inBunker = b;
  s.order = 'idle'; s.target = null; s.selected = false;
  SELECTION = SELECTION.filter(o => o !== s); UI.dirty = true;
  for (const m of s.members) if (m.alive) { m.hidden = true; m.x = b.x; m.z = b.z; }
  s.x = b.x; s.z = b.z; s.ax = b.x; s.az = b.z;
  sfx('click');
  if (Math.random() < 0.6) radio(['Bunkered up!', 'In position, weapons out the slits.', 'Squad garrisoned.'][Math.floor(rand(0, 3))]);
  return true;
}
function unloadBunker(b) {
  const out = b.occ.slice(); b.occ = [];
  out.forEach((s, k) => {
    if (!s.alive) return;
    const a = (k / Math.max(1, out.length)) * Math.PI * 2 + Math.PI;
    s.inBunker = null;
    s.x = b.x + Math.sin(a) * (b.radius + 4); s.z = b.z + Math.cos(a) * (b.radius + 4);
    s.ax = s.x; s.az = s.z; s.tx = s.x; s.tz = s.z; s.order = 'idle';
    for (const m of s.members) if (m.alive) { m.hidden = false; m.x = b.x + Math.sin(a) * b.radius + rand(-1, 1); m.z = b.z + Math.cos(a) * b.radius + rand(-1, 1); m.y = heightAt(m.x, m.z); }
  });
  return out;
}
function onBunkerDestroyed(b) {
  const out = unloadBunker(b);
  for (const s of out) if (s.alive) damageSquad(s, s.hp * 0.3, null);
  scene.remove(b.model);
  BUNKERS.splice(BUNKERS.indexOf(b), 1);
  if (SEL_BASE && SEL_BASE.kind === 'bunker' && SEL_BASE.b === b) SEL_BASE = null;
  say('Bunker destroyed!', true);
}
function pickBunker(cx, cy) {
  const g = groundPick(cx, cy); if (!g) return null;
  for (const b of BUNKERS) if (b.alive && dist2(g.x, g.z, b.x, b.z) < (b.radius + 1.8) ** 2) return b;
  return null;
}
function orderEnter(list, b) {
  let n = 0;
  for (const s of list) if (s.alive && s.def === UNITS.odst && !s.inBunker) { s.order = 'enter'; s.target = b; s.path = null; s.panic = 0; n++; }
  if (n) MARKS.push({ x: b.x, z: b.z, t: 0, c: '#46d3ff' });
  return n;
}
