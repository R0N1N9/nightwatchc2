// ---------- map objectives (Onslaught / Skirmish): caches that appear at random spots, held for a few seconds to claim ----------
const OBJ_TYPES = {
  cache:  { name: 'Supply cache', col: 0xffc04a, css: '#ffc04a', desc: '+150 supply' },
  beacon: { name: 'IR beacon',   col: 0x46d3ff, css: '#46d3ff', desc: '+3 pod charges' },
};
const OBJ = { list: [], t: 35, hold: 4, life: 150, max: 3 };
function objectiveModel(type) {
  const T = OBJ_TYPES[type], g = new THREE.Group();
  const crateM = stdMat(0x4c535b, 0.5, 0.5, { flatShading: true }), band = glowMat(T.col, 1.6);
  const crate = new THREE.BoxGeometry(1.6, 1.1, 1.1).translate(0, 0.55, 0);
  for (const [x, z, ry, y] of [[-0.9, 0, 0.2, 0], [0.9, 0.3, -0.3, 0], [0, -1.1, 0.8, 0], [0.1, 0.1, 0.5, 1.1]]) {
    const m = new THREE.Mesh(crate, crateM); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; g.add(m);
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.12, 1.14), band); b.position.set(x, y + 0.75, z); b.rotation.y = ry; g.add(b);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4, 6), crateM); pole.position.set(1.6, 2, -0.6); g.add(pole);
  const flare = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), glowMat(T.col, 3)); flare.position.set(1.6, 4.2, -0.6); g.add(flare);
  const ring = new THREE.Mesh(new THREE.RingGeometry(9.4, 10, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: T.col, transparent: true, opacity: 0.45, depthWrite: false }));
  ring.position.y = 0.3; g.add(ring);
  g.userData = { flare, ring };
  return g;
}
function spawnObjective() {
  const lim = MAP_HALF - 50, type = Math.random() < 0.65 ? 'cache' : 'beacon';
  for (let tries = 0; tries < 300; tries++) {
    const x = rand(-lim, lim), z = rand(-lim, lim);
    if (BASES.some(b => b.alive && dist2(x, z, b.x, b.z) < 95 * 95)) continue;
    if (HIVEST.on && dist2(x, z, HIVE_POS.x, HIVE_POS.z) < 130 * 130) continue;
    if (OBJ.list.some(o => dist2(x, z, o.x, o.z) < 120 * 120)) continue;
    const m = objectiveModel(type); m.position.set(x, heightAt(x, z), z); m.rotation.y = rand(0, 6.28); scene.add(m);
    OBJ.list.push({ type, x, z, model: m, hold: 0, life: OBJ.life, by: 0 });
    radio(`ISR sweep: a ${OBJ_TYPES[type].name.toLowerCase()} (${OBJ_TYPES[type].desc}) went down out there. Hold a squad on it to claim it.`);
    sfx('alert');
    return;
  }
}
function removeObjective(o) { scene.remove(o.model); OBJ.list.splice(OBJ.list.indexOf(o), 1); }
function updateObjectives(dt) {
  if (G.gameMode !== 'onslaught' && G.gameMode !== 'skirmish') return;
  OBJ.t -= dt;
  if (OBJ.t <= 0) { OBJ.t = rand(55, 85); if (OBJ.list.length < OBJ.max) spawnObjective(); }
  for (const o of OBJ.list.slice()) {
    o.life -= dt;
    const u = o.model.userData; u.flare.rotation.y += dt * 2; u.flare.position.y = 4.2 + Math.sin(G.time * 3) * 0.25;
    u.ring.material.opacity = o.hold > 0 ? 0.75 : 0.35 + Math.sin(G.time * 3) * 0.1;
    if (o.life <= 0) { radio(`The ${OBJ_TYPES[o.type].name.toLowerCase()} was lost.`); removeObjective(o); continue; }
    // a player squad standing on it claims it; any enemy close by contests it
    let mine = null, foe = false;
    for (const s of SQUADS) {
      if (!s.alive || s.inBunker || dist2(s.x, s.z, o.x, o.z) > 11 * 11 || !s.members.some(m => m.alive && !m.hidden)) continue;
      if (s.team === TEAM_P) mine = mine || s; else foe = true;
    }
    if (mine && !foe) { o.hold += dt; o.by = mine.owner || 0; }
    else if (!mine) o.hold = Math.max(0, o.hold - dt * 0.5);
    if (o.hold >= OBJ.hold) {
      if (o.type === 'cache') G.supply += 150;
      else { const P = G.pl[o.by]; P.charges = Math.min(POD_MAX, P.charges + 3); if (P.charges >= POD_MAX) P.reloading = false; }
      say(`${OBJ_TYPES[o.type].name} secured: ${OBJ_TYPES[o.type].desc}.`); sfx('done'); nwVoice('supply');
      explosionlessPuff(o.x, o.z); removeObjective(o);
    }
  }
}
