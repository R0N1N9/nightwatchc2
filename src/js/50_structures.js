// ---------- command post models (NightWatch: dark concrete, gunmetal, cyan screens, amber sodium, red beacons) ----------
const SMAT = {};
// cel-shaded (three-tone) like the units, so the whole scene reads Inked
const celMat = (color) => new THREE.MeshToonMaterial({ color, gradientMap: NW_RAMP });
function initStructMats() {
  SMAT.concrete = celMat(0x707378);
  SMAT.concreteD = celMat(0x54575c);
  SMAT.metal = celMat(0x50565e);
  SMAT.metalD = celMat(0x2c3036);
  SMAT.metalL = celMat(0x6c727b);
  SMAT.olive = celMat(0x56604a);
  SMAT.orange = celMat(0x86755a);       // flat dark earth
  SMAT.hazard = celMat(0xc8902e);       // NightWatch amber accent
  SMAT.glass = new THREE.MeshStandardMaterial({ color: 0x061015, emissive: 0x30e0ff, emissiveIntensity: 0.75, roughness: 0.1, metalness: 0.8 });
  SMAT.glow = glowMat(0x30e0ff, 2.2);
  SMAT.red = glowMat(0xff2a4a, 3);
  SMAT.amber = glowMat(0xffb35a, 2.5);
  SMAT.ghost = new THREE.MeshStandardMaterial({ color: 0x30e0ff, transparent: true, opacity: 0.18, depthWrite: false, emissive: 0x30e0ff, emissiveIntensity: 0.4 });
  SMAT.sandbag = celMat(0x857a62);
  SMAT.window = new THREE.MeshBasicMaterial({ color: 0x8fdcff });
  SMAT.gravel = celMat(0x3b3d3e);
}
// rotate one mesh about X and hand it back (so `parent.add(rotX(...))` turns the part, not the parent)
function rotX(m, a) { m.rotation.x = a; return m; }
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
// a row of lit office windows across a wall face (width w, at height y), facing +z by default
function windowRow(g, w, y, z, ry, n, mat = SMAT.glass, h = 0.9) {
  const step = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + step * (i + 0.5);
    const m = M(new THREE.PlaneGeometry(step * 0.7, h), mat, 0, y, 0, ry);
    m.position.set(Math.cos(ry) * x + Math.sin(ry) * z, y, -Math.sin(ry) * x + Math.cos(ry) * z);
    m.castShadow = false; g.add(m);
  }
}
// sandbag wall segment (an arc of bags)
function sandbags(g, r, a0, a1, y = 0.6) {
  const n = Math.max(2, Math.round((a1 - a0) * r / 1.1));
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i + 0.5) / n;
    for (let k = 0; k < 2; k++) g.add(M(rbox(1.15, 0.42, 0.62, 0.15, 1), SMAT.sandbag, Math.sin(a + k * 0.02) * r, y + k * 0.4, Math.cos(a + k * 0.02) * r, a + Math.PI / 2 + (k ? 0.08 : 0)));
  }
}
// Scale: bases are compact and units big (Running With Rifles proportions rather than Hell Pods').
// shrink() wraps a built model in a scaled group, keeping its animated parts and muzzle points.
const BASE_K = 0.6, MOD_K = 0.72, TUR_K = 0.8;
function shrink(g, k) {
  const o = new THREE.Group(); g.scale.setScalar(k); o.add(g); o.userData = g.userData;
  if (g.userData.muzzles) o.userData.muzzles = g.userData.muzzles.map(v => v.clone().multiplyScalar(k));
  return o;
}
function buildHQModel() { return shrink(buildHQModelFull(), BASE_K); }
function buildHQModelFull() {
  const g = new THREE.Group();
  // octagonal gravel-and-concrete pad with amber hazard edging
  // a low gravel-and-concrete hardstand, flush with the ground, amber hazard paint at the edge
  g.add(M(new THREE.CylinderGeometry(27, 27.6, 0.9, 8), SMAT.gravel, 0, 0.75, 0, Math.PI / 8));
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    g.add(M(new THREE.BoxGeometry(4, 0.12, 0.6), SMAT.hazard, Math.sin(a) * 26.2, 1.22, Math.cos(a) * 26.2, a));
  }
  // the ops block: two storeys of dark concrete, cyan-lit ops windows, a roof parapet
  g.add(M(rbox(17, 7.5, 17, 0.6, 2), SMAT.metal, 0, 4.9, 0));
  g.add(M(rbox(18.2, 1.0, 18.2, 0.3, 2), SMAT.metalD, 0, 1.6, 0));
  g.add(M(rbox(17.6, 0.7, 17.6, 0.2, 1), SMAT.concreteD, 0, 8.9, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    windowRow(g, 14, 4.2, 8.52, a, 7);
    windowRow(g, 14, 6.6, 8.52, a, 7, SMAT.window, 0.5);
    // armoured door bays with an amber lamp over each
    g.add(M(rbox(4, 4.2, 1.2, 0.3, 1), SMAT.metalL, Math.sin(a) * 9.1, 3.2, Math.cos(a) * 9.1, a));
    g.add(M(new THREE.BoxGeometry(1.0, 0.25, 0.3), SMAT.amber, Math.sin(a) * 9.8, 5.6, Math.cos(a) * 9.8, a));
    // corner pillars
    const c = a + Math.PI / 4;
    g.add(M(new THREE.BoxGeometry(1.4, 8.4, 1.4), SMAT.metalD, Math.sin(c) * 12, 4.9, Math.cos(c) * 12));
  }
  // rooftop ops room (cyan glass band) and HVAC
  g.add(M(new THREE.CylinderGeometry(6, 7.2, 3.4, 8), SMAT.metalL, 0, 10.9, 0, Math.PI / 8));
  g.add(M(new THREE.CylinderGeometry(6.4, 6.4, 0.9, 8, 1, true), SMAT.glass, 0, 11.3, 0, Math.PI / 8));
  g.add(M(new THREE.CylinderGeometry(6.6, 6, 0.6, 8), SMAT.metalD, 0, 12.8, 0, Math.PI / 8));
  for (const [x, z] of [[-6, 5], [5.5, -6], [6, 6]]) { g.add(M(rbox(2.4, 1.2, 2.4, 0.2, 1), SMAT.metalL, x, 9.8, z)); g.add(M(new THREE.CylinderGeometry(0.8, 0.8, 0.2, 12), SMAT.metalD, x, 10.5, z)); }
  // lattice comms mast with a red aviation beacon
  g.add(M(new THREE.CylinderGeometry(0.9, 1.4, 2, 6), SMAT.metal, 2, 14, -1));
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [0, 0.7]]) g.add(M(new THREE.CylinderGeometry(0.09, 0.12, 14, 4), SMAT.metalD, 2 + dx * (1 - 0), 21, -1 + dz));
  for (let k = 0; k < 6; k++) g.add(rotX(M(new THREE.TorusGeometry(0.72 - k * 0.05, 0.05, 3, 3), SMAT.metalD, 2, 15 + k * 2.2, -1), Math.PI / 2));
  g.add(M(new THREE.CylinderGeometry(0.06, 0.06, 4, 4), SMAT.metalD, 2, 30, -1));
  const beacon = M(sph(0.4), SMAT.red, 2, 32.1, -1); g.add(beacon);
  // satellite dish (turns slowly)
  const dish = new THREE.Group(); dish.position.set(-3, 13, 2);
  const d = M(new THREE.SphereGeometry(3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3.2), SMAT.metalL, 0, 0, 0);
  d.rotation.x = -Math.PI / 2.5; d.position.y = 1.6; dish.add(d);
  dish.add(M(new THREE.CylinderGeometry(0.3, 0.5, 2, 8), SMAT.metalD, 0, 0.6, 0));
  dish.add(M(sph(0.2, 8, 6), SMAT.glow, 0, 2.9, 2.0));
  g.add(dish);
  // sandbagged fighting positions and server cabinets out on the pad, cyan status LEDs
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; sandbags(g, 20, a - 0.28, a + 0.28, 1.4); }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.5;
    g.add(M(new THREE.BoxGeometry(1.2, 2.2, 0.9), SMAT.metalD, Math.sin(a) * 14.5, 2.35, Math.cos(a) * 14.5, a));
    g.add(M(new THREE.BoxGeometry(0.9, 0.08, 0.05), SMAT.glow, Math.sin(a) * 14.5 + Math.sin(a) * 0.46, 2.9, Math.cos(a) * 14.5 + Math.cos(a) * 0.46, a));
  }
  // pad lights: cyan and amber alternating
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    g.add(M(sph(0.22, 8, 6), i % 2 ? SMAT.glow : SMAT.amber, Math.sin(a) * 27.5, 1.35, Math.cos(a) * 27.5));
  }
  g.userData = { dish, beacon };
  return bakeStatic(g, [dish, beacon]);
}

function moduleModel(type) { return shrink(moduleModelFull(type), MOD_K); }
function moduleModelFull(type) {
  const g = new THREE.Group();
  g.add(M(new THREE.CylinderGeometry(5.2, 5.4, 0.5, 6), SMAT.concreteD, 0, 0.25, 0));
  if (type === 'depot') {
    // stacked shipping containers: olive drab, flat dark earth, black, with an amber work light
    const cols = [SMAT.olive, SMAT.orange, SMAT.metal];
    for (let i = 0; i < 5; i++) {
      const c = M(rbox(2.2, 2.2, 4.8, 0.08, 1), cols[i % 3], (i % 2 ? 1.3 : -1.3), 1.6 + Math.floor(i / 2) * 2.25, 0, 0);
      if (i === 4) c.position.set(0, 5.95, 0);
      g.add(c);
      for (const zz of [-2.41, 2.41]) g.add(M(new THREE.BoxGeometry(2.0, 1.9, 0.04), SMAT.metalD, c.position.x, c.position.y, zz));
    }
    g.add(M(new THREE.BoxGeometry(0.3, 8, 0.3), SMAT.metalD, 3.6, 4.4, -2.5));
    g.add(M(new THREE.BoxGeometry(1.4, 0.3, 0.6), SMAT.amber, 3.0, 8.3, -2.5));
  } else if (type === 'dropbay') {
    // staging area: pod cradles under a gantry, kit crates, cyan cradle rings
    g.add(M(rbox(8, 1.0, 6, 0.2, 1), SMAT.metalD, 0, 1.0, 0));
    for (let i = -1; i <= 1; i++) {
      g.add(M(new THREE.CylinderGeometry(0.62, 0.95, 2.6, 6), SMAT.metal, i * 2.4, 2.8, 0));
      g.add(M(new THREE.ConeGeometry(0.62, 0.8, 6), SMAT.metalD, i * 2.4, 4.5, 0));
      g.add(rotX(M(new THREE.TorusGeometry(1.05, 0.08, 4, 6), SMAT.glow, i * 2.4, 1.7, 0), Math.PI / 2));
    }
    for (const sx of [-4.2, 4.2]) g.add(M(new THREE.BoxGeometry(0.35, 7, 0.35), SMAT.metalD, sx, 4.5, 1.2));
    g.add(M(new THREE.BoxGeometry(8.8, 0.45, 0.45), SMAT.hazard, 0, 8.0, 1.2));
    for (let i = 0; i < 3; i++) g.add(M(rbox(1.2, 0.7, 0.8, 0.08, 1), SMAT.olive, -2.4 + i * 2.4, 1.85, -2.4));
  } else if (type === 'reactor') {
    // uplink array: equipment shelter, a mast with two dishes, a radar bar sweeping on top
    g.add(M(rbox(5, 2.6, 3.6, 0.15, 1), SMAT.metal, 0, 1.8, 1.0));
    windowRow(g, 4, 2.2, 2.83, 0, 4, SMAT.glow, 0.15);
    g.add(M(new THREE.CylinderGeometry(0.25, 0.35, 9, 6), SMAT.metalD, -1.2, 5, -2.2));
    for (const [y, ry] of [[5.5, 0.7], [7.8, -2.2]]) {
      const dsh = M(new THREE.SphereGeometry(1.4, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3), SMAT.metalL, -1.2 + Math.sin(ry) * 0.6, y, -2.2 + Math.cos(ry) * 0.6);
      dsh.rotation.set(-Math.PI / 2 + 0.3, ry, 0); g.add(dsh);
    }
    const r1 = new THREE.Group(); r1.position.set(-1.2, 9.6, -2.2); r1.rotation.x = Math.PI / 2;
    r1.add(M(new THREE.BoxGeometry(4.2, 0.3, 0.5), SMAT.metalL, 0, 0, 0)); r1.add(M(new THREE.BoxGeometry(0.4, 0.32, 0.52), SMAT.red, 2.0, 0, 0));
    g.add(r1);
    g.add(M(sph(0.22, 8, 6), SMAT.red, -1.2, 10.0, -2.2));
    g.userData.spin = [r1];
  } else if (type === 'armory') {
    const hang = M(new THREE.CylinderGeometry(3.6, 3.6, 8, 16, 1, false, 0, Math.PI), SMAT.olive, 0, 0.5, 0);
    hang.rotation.z = Math.PI / 2; hang.rotation.y = Math.PI / 2; hang.position.y = 0.5; g.add(hang);
    g.add(M(new THREE.BoxGeometry(5, 3.4, 0.3), SMAT.metalD, 0, 2.2, 4.0));
    g.add(M(new THREE.BoxGeometry(5.2, 0.3, 0.4), SMAT.hazard, 0, 4.0, 4.1));
    g.add(M(new THREE.BoxGeometry(1.2, 0.2, 0.2), SMAT.amber, 0, 4.4, 4.1));
    for (let i = 0; i < 3; i++) g.add(M(rbox(1.2, 1, 1.6, 0.1), SMAT.orange, -2.5 + i * 1.3, 1, -4.6 + (i % 2) * 0.4));
  } else if (type === 'airpad') {
    // drone bay: launch pad with an amber H, a parked hexacopter, cyan edge lights
    g.add(M(new THREE.CylinderGeometry(4.6, 4.6, 0.12, 6), SMAT.metalD, 0, 0.56, 0));
    g.add(M(new THREE.BoxGeometry(0.4, 0.05, 3.0), SMAT.hazard, -1.0, 0.65, 0)); g.add(M(new THREE.BoxGeometry(0.4, 0.05, 3.0), SMAT.hazard, 1.0, 0.65, 0)); g.add(M(new THREE.BoxGeometry(2.0, 0.05, 0.4), SMAT.hazard, 0, 0.65, 0));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.add(M(sph(0.16, 6, 4), SMAT.glow, Math.sin(a) * 4.4, 0.7, Math.cos(a) * 4.4)); }
    const drone = new THREE.Group(); drone.position.set(2.4, 2.4, -2.2);
    drone.add(M(new THREE.BoxGeometry(1.4, 0.4, 1.4), SMAT.metal, 0, 0, 0));
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; drone.add(M(new THREE.BoxGeometry(0.12, 0.08, 1.5), SMAT.metalD, Math.sin(a) * 0.75, 0.1, Math.cos(a) * 0.75, a)); drone.add(M(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 10), SMAT.metalD, Math.sin(a) * 1.5, 0.22, Math.cos(a) * 1.5)); }
    g.add(drone);
    g.add(M(rbox(2.4, 2.2, 1.8, 0.1, 1), SMAT.metal, -2.6, 1.6, -2.8)); g.add(M(new THREE.BoxGeometry(1.6, 0.12, 0.05), SMAT.glow, -2.6, 2.0, -1.88));
  } else if (type === 'vehbay') {
    // motor pool: an open vehicle shed with a Blackout van nosed in
    g.add(M(new THREE.BoxGeometry(0.3, 3.4, 7), SMAT.metal, -4, 2.2, 0)); g.add(M(new THREE.BoxGeometry(0.3, 3.4, 7), SMAT.metal, 4, 2.2, 0));
    g.add(M(new THREE.BoxGeometry(8.3, 3.4, 0.3), SMAT.metal, 0, 2.2, -3.5));
    g.add(M(new THREE.BoxGeometry(8.8, 0.3, 7.6), SMAT.metalD, 0, 4.05, 0));
    g.add(M(new THREE.BoxGeometry(2.0, 0.15, 0.3), SMAT.amber, 0, 3.75, 3.4));
    const van = nwBuildVan(); van.scale.setScalar(0.95); van.position.set(0, 0.5, 0.3); van.rotation.y = Math.PI;
    van.traverse(o => { if (o.isMesh && o.material && (o.material.isShaderMaterial || o.material.transparent)) o.visible = false; });
    const hidden = []; van.traverse(o => { if (!o.visible) hidden.push(o); }); for (const o of hidden) o.parent && o.parent.remove(o);
    g.add(van);
  } else if (type === 'scaffold') {
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(M(new THREE.BoxGeometry(0.3, 6, 0.3), SMAT.hazard, Math.sin(a) * 3.5, 3, Math.cos(a) * 3.5)); }
    g.add(M(new THREE.BoxGeometry(7, 0.3, 0.3), SMAT.hazard, 0, 6, 2.5)); g.add(M(new THREE.BoxGeometry(7, 0.3, 0.3), SMAT.hazard, 0, 6, -2.5));
  }
  return bakeStatic(g, g.userData.spin || []);
}

function turretModel(type) { return shrink(turretModelFull(type), TUR_K); }
function turretModelFull(type) {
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
      for (let i = 0; i < 4; i++) pod.add(rotX(M(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 8), SMAT.metalD, s * 1.05 + ((i % 2) - 0.5) * 0.4, 0.4 + (Math.floor(i / 2) - 0.5) * 0.45, 1.12), Math.PI / 2));
    }
    muzzles.push(new THREE.Vector3(-1.05, 3.6, 1.2), new THREE.Vector3(1.05, 3.6, 1.2));
  }
  g.add(M(sph(0.18, 8, 6), SMAT.amber, 0, 1.2, 3.4));
  if (type !== 'skyguard') { const las = M(new THREE.BoxGeometry(0.03, 0.03, 26), new THREE.MeshBasicMaterial({ color: 0xff2a4a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), 0.5, 0.25, 14); las.castShadow = false; head.add(las); }
  g.userData = { head, muzzles };
  bakeStatic(head);
  return bakeStatic(g, [head]);
}

// ---------- firebase state ----------
let BASE;      // the HQ structure entity
const BASES = [];   // the HQ plus any outposts (Skirmish expansions); each has its own slots and sockets
function slotCount(b) { return b === BASE ? TIERS[BASE.tier].slots : (b.ready ? b.nSlots : 0); }
const MODULE_SLOT_R = 13.5;
const TURRET_SOCKET_R = 28;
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
      if (this === BASE && amount > 0) nwVoice('baseHit');
      if (this.hp <= 0) { this.hp = 0; this.alive = false; this.members[0].alive = false; onStructureDestroyed(this); }
    },
  };
}

function initBase() {
  const y = heightAt(HQ_POS.x, HQ_POS.z);
  const model = buildHQModel(); model.position.set(HQ_POS.x, y - 0.5, HQ_POS.z); model.rotation.y = BASE_ROT; scene.add(model);
  // the compound's own sodium light: warm against the cold moon, so the post reads as the one lit place in the valley
  const sodium = new THREE.PointLight(0xffa258, 140, 70, 1.6); sodium.position.set(HQ_POS.x + 5, y + 24, HQ_POS.z + 6); scene.add(sodium);
  BASE = makeStructure('hq', HQ_POS.x, HQ_POS.z, TIERS[0].hp, 10);
  BASE.members[0].y = 6;
  BASE.model = model; BASE.tier = 0; BASE.tierBuild = null;
  BASE.slots = []; BASE.sockets = [];
  for (let i = 0; i < 7; i++) {
    const p = slotPos(i);
    const plate = M(new THREE.CylinderGeometry(3.7, 3.7, 0.12, 6), SMAT.ghost, p.x, y + 1.3, p.z);
    plate.castShadow = false; scene.add(plate);
    BASE.slots.push({ i, x: p.x, z: p.z, a: p.a, type: null, build: 0, buildTime: 0, model: null, plate, research: null });
  }
  for (let i = 0; i < 4; i++) {
    const p = socketPos(i);
    const sy = heightAt(p.x, p.z);
    const plate = M(new THREE.CylinderGeometry(2.7, 2.9, 0.5, 10), SMAT.concreteD, p.x, sy + 0.1, p.z); scene.add(plate);
    (BASE.extra = BASE.extra || []).push(plate);
    const ring = M(new THREE.RingGeometry(2.9, 3.15, 32).rotateX(-Math.PI / 2), SMAT.ghost, p.x, sy + 0.4, p.z); scene.add(ring);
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
  if (s.c2) { c2Destroyed(s); return; }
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
