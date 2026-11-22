// ---------- repair drones (Halo Wars style) ----------
// A damaged firebase, outpost, turret or bunker that hasn't been hit for a while launches little repair drones:
// they fly out, circle the building throwing welding sparks, and slowly restore it. Any new hit sends them home.
const REPAIR = { quiet: 7, list: [], kit: null };
function repairKit() {
  if (REPAIR.kit) return REPAIR.kit;
  const body = mergeG([rbox(0.56, 0.2, 0.7, 0.06), rbox(0.3, 0.14, 0.3, 0.04).translate(0, 0.15, -0.05)]);
  const arms = mergeG([rbox(1.2, 0.05, 0.08, 0.02).rotateY(Math.PI / 4), rbox(1.2, 0.05, 0.08, 0.02).rotateY(-Math.PI / 4)]);
  const torch = mergeG([new THREE.CylinderGeometry(0.04, 0.05, 0.36, 6).rotateX(Math.PI / 2).translate(0, -0.14, 0.42)]);
  REPAIR.kit = {
    body, arms, torch, rotor: new THREE.CylinderGeometry(0.24, 0.24, 0.012, 14), eye: new THREE.SphereGeometry(0.07, 8, 6),
    hull: stdMat(0x5a626b, 0.4, 0.6, { flatShading: true }), dark: stdMat(0x1e2226, 0.6, 0.4), glow: glowMat(0x46d3ff, 2.4), hot: glowMat(0xffc46a, 3),
    blade: new THREE.MeshStandardMaterial({ color: 0x111316, transparent: true, opacity: 0.45, depthWrite: false }),
  };
  return REPAIR.kit;
}
function repairDrone() {
  const K = repairKit(), g = new THREE.Group();
  const b = new THREE.Mesh(K.body, K.hull); b.castShadow = true; g.add(b);
  g.add(new THREE.Mesh(K.arms, K.dark), new THREE.Mesh(K.torch, K.dark));
  const e = new THREE.Mesh(K.eye, K.glow); e.position.set(0, 0.02, 0.36); g.add(e);
  const tip = new THREE.Mesh(K.eye, K.hot); tip.position.set(0, -0.14, 0.62); tip.scale.setScalar(0.7); g.add(tip);
  const rotors = [];
  for (const [x, z] of [[0.42, 0.42], [-0.42, 0.42], [0.42, -0.42], [-0.42, -0.42]]) { const r = new THREE.Mesh(K.rotor, K.blade); r.position.set(x, 0.1, z); g.add(r); rotors.push(r); }
  g.userData = { rotors, tip };
  g.scale.setScalar(1.4);
  return g;
}
const repairTargets = () => [
  ...BASES.filter(b => b.alive && b.ready !== false),
  ...STRUCTS.filter(t => t.alive && t.kind === 'turret' && t.team === TEAM_P),
  ...BUNKERS.filter(b => b.alive && !b.dropping && !b.unfolding),
];
function updateRepair(dt) {
  for (const s of repairTargets()) {
    if (!(s.hp < s.hpMax - 0.5 && G.time - s.lastHit > REPAIR.quiet)) continue;
    let R = REPAIR.list.find(r => r.s === s);
    if (!R) {
      R = { s, drones: [] }; REPAIR.list.push(R);
      const n = s === BASE ? 3 : s.kind === 'outpost' ? 2 : 1;
      for (let i = 0; i < n; i++) { const m = repairDrone(); scene.add(m); R.drones.push({ m, a: i / n * Math.PI * 2 + rand(0, 0.5), k: 0 }); }
    }
    R.want = true;
  }
  for (const R of REPAIR.list.slice()) {
    const s = R.s, active = !!R.want && s.alive && s.hp < s.hpMax;
    R.want = false;
    // slow, steady repair: about 0.5% of a base's armor per second, 1% for turrets and bunkers
    if (active && R.drones.some(d => d.k > 0.9)) s.hp = Math.min(s.hpMax, s.hp + s.hpMax * (s === BASE || s.kind === 'outpost' ? 0.005 : 0.01) * dt);
    const gy = s.gy ?? heightAt(s.x, s.z), big = s === BASE ? 1 : s.kind === 'outpost' ? 0.7 : 0.35;
    const rr = (s.radius || 4) * 0.8 + 2;
    for (const d of R.drones) {
      d.k = clamp(d.k + (active ? dt : -dt) / 1.3, 0, 1);   // fly out of the base / back in
      d.a += dt * (0.45 + 0.2 * Math.sin(G.time * 0.7 + d.a));
      const r = rr * (0.25 + 0.75 * d.k), h = gy + 2 + d.k * (3 + 7 * big) + Math.sin(G.time * 2.2 + d.a * 3) * 0.5;
      d.m.position.set(s.x + Math.sin(d.a) * r, h, s.z + Math.cos(d.a) * r);
      d.m.rotation.y = Math.atan2(s.x - d.m.position.x, s.z - d.m.position.z);   // torch toward the building
      d.m.scale.setScalar(1.4 * Math.max(0.05, d.k));
      for (const ro of d.m.userData.rotors) ro.rotation.y += dt * 40;
      d.m.userData.tip.visible = active && Math.sin(G.time * 18 + d.a * 5) > 0;
      if (active && d.k > 0.9 && Math.random() < dt * 9) {
        // welding sparks where the torch meets the hull
        const fx = lerp(d.m.position.x, s.x, 0.18), fz = lerp(d.m.position.z, s.z, 0.18), fy = h - 0.5;
        for (let j = 0; j < 3; j++) FX.spawn(fx, fy, fz, rand(-2.5, 2.5), rand(-1, 3), rand(-2.5, 2.5), 0.3, 0.28, 0.05, COL.flash, COL.fire, 1);
      }
    }
    if (!active && R.drones.every(d => d.k <= 0)) { for (const d of R.drones) scene.remove(d.m); REPAIR.list.splice(REPAIR.list.indexOf(R), 1); }
  }
}
