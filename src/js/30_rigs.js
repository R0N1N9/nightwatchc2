// ---------- instanced character rigs ----------
// A rig is a list of parts; each part is one InstancedMesh and a function that writes its local matrix
// for a given animation state (return false to hide that part for this instance).
const ALL_RIG_MESHES = [];
let TROOPER_MATS = null;
// per-player colours: shoulder marking + (in co-op) pauldrons carry the owner's colour
const PLAYER_COL = [new THREE.Color(0xc2682a), new THREE.Color(0x3fa0ff)];
const PAULD_COL = [new THREE.Color(), new THREE.Color()];
const PLATE_COL = new THREE.Color(0x56606b);
function setPlayerColors(c0, c1) {
  PLAYER_COL[0].setHex(c0); PLAYER_COL[1].setHex(c1);
  for (let i = 0; i < 2; i++) PAULD_COL[i].copy(PLATE_COL).lerp(PLAYER_COL[i], 0.6);
}
// push the menu's customization choices onto the shared trooper materials
function applyCustom() {
  if (!TROOPER_MATS) return;
  const f = (k) => CUSTOM_OPTS[k].find(o => o[0] === CUSTOM[k]) || CUSTOM_OPTS[k][0];
  const ar = f('armor'), vi = f('visor');
  TROOPER_MATS.armor.color.setHex(ar[2]); TROOPER_MATS.plate.color.setHex(ar[3]); PLATE_COL.setHex(ar[3]);
  for (const vm of [TROOPER_MATS.visorMat, TROOPER_MATS.visorMat2]) {
    vm.color.setHex(vi[2]); vm.emissive.setHex(vi[3]);
    vm.metalness = vi[4] ?? 0.9; vm.roughness = vi[5] ?? 0.1; vm.envMapIntensity = vi[6] ?? 2.2; vm.emissiveIntensity = vi[4] !== undefined ? 0.4 : 0.9;
  }
  if (typeof NET === 'undefined' || NET.role === 'solo') setPlayerColors(f('accent')[2], 0x3fa0ff);
  TROOPER_MATS.skin.color.setHex(f('skin')[2]);
}
const RIG_LOD = { skipMinor: false };
function setRigShadows(on) { for (const m of ALL_RIG_MESHES) m.castShadow = on && m.userData.shadowPart; }
class Rig {
  constructor(parts, cap) {
    this.parts = parts.map(p => {
      const mesh = new THREE.InstancedMesh(p.geo, p.mat, cap);
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.shadowPart = p.shadow === true;
      ALL_RIG_MESHES.push(mesh);
      mesh.frustumCulled = false; mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      return { fn: p.fn, mesh, n: 0, minor: !!p.minor, tint: p.tint };
    });
    this.cap = cap;
  }
  begin() { for (const p of this.parts) p.n = 0; }
  push(base, a) {
    for (const p of this.parts) {
      if (p.n >= this.cap || (p.minor && RIG_LOD.skipMinor)) continue;
      if (p.fn(a, _m2) === false) continue;
      _m1.multiplyMatrices(base, _m2);
      if (p.tint) p.mesh.setColorAt(p.n, a[p.tint] || PLATE_COL);
      p.mesh.setMatrixAt(p.n++, _m1);
    }
  }
  end() { for (const p of this.parts) { p.mesh.count = p.n; p.mesh.visible = p.n > 0; if (p.n) { p.mesh.instanceMatrix.needsUpdate = true; if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true; } } }
}

const MAT = {};
function stdMat(color, rough = 0.6, metal = 0.1, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); }
function glowMat(color, intensity = 2) { return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity * 1.8, roughness: 0.4 }); }
// unit parts are tiny on screen: keep them low-poly (structures use the same helpers but are few)
const rbox = (w, h, d, r = 0.04, seg = 2) => new RoundedBoxGeometry(w, h, d, Math.min(seg, 2), Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
const cap = (r, len, seg = 7) => new THREE.CapsuleGeometry(r, len, 2, Math.min(seg, 7));
const sph = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, Math.min(w, 14), Math.min(h, 10));
const V = new THREE.Vector3(), V2 = new THREE.Vector3();

// ---------- ODST trooper ----------
function buildTrooperRig() {
  const armor = stdMat(0x3c434c, 0.45, 0.45), plate = stdMat(0x56606b, 0.4, 0.5), suit = stdMat(0x1d2126, 0.8, 0.1),
    glove = stdMat(0x232527, 0.85, 0.05), skin = stdMat(0xc4916c, 0.7, 0),
    pauldM = stdMat(0xffffff, 0.4, 0.5, { flatShading: true }),
    gun = stdMat(0x24282c, 0.5, 0.6), gunL = stdMat(0x4a4f55, 0.45, 0.6), accent = stdMat(0xc2682a, 0.5, 0.2),
    visor = new THREE.MeshStandardMaterial({ color: 0x0a1418, emissive: 0x3fd8ff, emissiveIntensity: 2.3, roughness: 0.15, metalness: 0.6 }),
    aaMat = stdMat(0x4f5a3c, 0.5, 0.3);
  const thighG = cap(0.085, 0.32), shinG = cap(0.075, 0.33), upperG = cap(0.06, 0.2), foreG = cap(0.055, 0.2);
  const L_THIGH = 0.32 + 0.17, L_SHIN = 0.33 + 0.15, L_UP = 0.2 + 0.12, L_FORE = 0.2 + 0.11;
  // weapon geometries (point along +z, origin at grip)
  const rifleG = mergeG([rbox(0.07, 0.11, 0.62, 0.02).translate(0, 0.02, 0.12), rbox(0.05, 0.14, 0.07, 0.015).translate(0, -0.08, 0.1),
    new THREE.CylinderGeometry(0.018, 0.018, 0.3, 6).rotateX(Math.PI / 2).translate(0, 0.03, 0.55), rbox(0.05, 0.05, 0.16, 0.015).translate(0, 0.1, 0.1),
    rbox(0.06, 0.1, 0.2, 0.02).translate(0, -0.01, -0.22)]);
  const shotG = mergeG([rbox(0.085, 0.12, 0.6, 0.025).translate(0, 0.02, 0.1), new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8).rotateX(Math.PI / 2).translate(0, -0.03, 0.42),
    rbox(0.07, 0.11, 0.22, 0.02).translate(0, -0.02, -0.24)]);
  const smgG = mergeG([rbox(0.07, 0.1, 0.34, 0.02).translate(0, 0.02, 0.06), new THREE.CylinderGeometry(0.035, 0.035, 0.36, 10).rotateX(Math.PI / 2).translate(0, 0.03, 0.4),
    rbox(0.045, 0.16, 0.05, 0.015).translate(0, -0.09, 0.08), rbox(0.04, 0.04, 0.2, 0.01).translate(0, 0, -0.16)]);
  const rocketG = mergeG([new THREE.CylinderGeometry(0.1, 0.1, 1.05, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0.16, 0.12),
    rbox(0.16, 0.18, 0.3, 0.03).translate(0, 0.08, -0.05), new THREE.TorusGeometry(0.1, 0.025, 6, 14).translate(0, 0.16, 0.64), new THREE.TorusGeometry(0.1, 0.025, 6, 14).translate(0, 0.16, -0.4)]);
  const aaG = mergeG([rbox(0.2, 0.2, 1.0, 0.04).translate(0, 0.16, 0.12), rbox(0.08, 0.12, 0.12, 0.02).translate(0, -0.02, 0.05), rbox(0.05, 0.06, 0.18, 0.01).translate(-0.12, 0.2, 0.2)]);
  // sniper: long free-floated barrel, big scope, muzzle brake, bipod legs folded under the handguard
  const sniperG = mergeG([rbox(0.07, 0.11, 0.7, 0.02).translate(0, 0.02, 0.16), new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6).rotateX(Math.PI / 2).translate(0, 0.035, 0.8),
    rbox(0.045, 0.04, 0.09, 0.01).translate(0, 0.035, 1.13),                                         // muzzle brake
    new THREE.CylinderGeometry(0.036, 0.036, 0.3, 10).rotateX(Math.PI / 2).translate(0, 0.13, 0.12),  // scope tube
    new THREE.CylinderGeometry(0.048, 0.036, 0.07, 10).rotateX(Math.PI / 2).translate(0, 0.13, 0.3),
    rbox(0.03, 0.05, 0.04, 0.008).translate(0, 0.085, 0.04), rbox(0.03, 0.05, 0.04, 0.008).translate(0, 0.085, 0.2),
    rbox(0.05, 0.15, 0.07, 0.015).translate(0, -0.09, 0.1), rbox(0.04, 0.12, 0.05, 0.01).translate(0, -0.08, 0.24), // grip + mag
    rbox(0.06, 0.13, 0.26, 0.02).translate(0, -0.02, -0.26), rbox(0.07, 0.03, 0.2, 0.008).translate(0, -0.035, 0.42)]);
  // drawn pistol: the same compact black sidearm as the holster, held out in front
  const pistolG = mergeG([rbox(0.03, 0.05, 0.19, 0.008).translate(0, 0.03, 0.06), rbox(0.028, 0.1, 0.045, 0.008).rotateX(0.32).translate(0, -0.03, -0.01),
    new THREE.BoxGeometry(0.012, 0.03, 0.05).translate(0, -0.005, 0.04)]);
  const W = { rifle: [rifleG, gun], shotgun: [shotG, gunL], smg: [smgG, gun], rocket: [rocketG, aaMat], aa: [aaG, aaMat], sniper: [sniperG, gun], pistol: [pistolG, stdMat(0x141618, 0.45, 0.5)] };

  // pose cache per instance (shared by part fns, recomputed in pre())
  const P = { hipL: new THREE.Vector3(), hipR: new THREE.Vector3(), fL: new THREE.Vector3(), fR: new THREE.Vector3(), kL: new THREE.Vector3(), kR: new THREE.Vector3(),
    shL: new THREE.Vector3(), shR: new THREE.Vector3(), hL: new THREE.Vector3(), hR: new THREE.Vector3(), eL: new THREE.Vector3(), eR: new THREE.Vector3(),
    torsoY: 1.25, lean: 0, gx: 0, gy: 0, gz: 0, gp: 0 };
  function pre(a) {
    const mv = a.moving, ph = a.walk;
    const bob = Math.abs(Math.sin(ph)) * 0.04 * mv;
    const crouch = a.aim * 0.08;
    P.torsoY = 1.24 + bob - crouch; P.lean = 0.12 * mv + a.aim * 0.12 - a.recoil * 0.05;
    const hy = 0.92 + bob - crouch;
    P.hipL.set(-0.1, hy, 0); P.hipR.set(0.1, hy, 0);
    const st = 0.28 * mv;
    // note: the model's -X side is the soldier's RIGHT (gun hand, holster); +X is the soldier's left
    // each foot lifts while it swings forward (z rising) and plants while it pushes back
    P.fL.set(-0.12, 0.08 + Math.max(0, -Math.sin(ph)) * 0.16 * mv, Math.cos(ph) * st - a.aim * 0.1);
    P.fR.set(0.12, 0.08 + Math.max(0, Math.sin(ph)) * 0.16 * mv, -Math.cos(ph) * st + a.aim * 0.12);
    joint(P.kL, P.hipL.x, P.hipL.y, P.hipL.z, P.fL.x, P.fL.y, P.fL.z, 0.44, 0, 0, 1);
    joint(P.kR, P.hipR.x, P.hipR.y, P.hipR.z, P.fR.x, P.fR.y, P.fR.z, 0.44, 0, 0, 1);
    const ty = P.torsoY, lz = Math.sin(P.lean) * 0.2;
    P.shL.set(-0.22, ty + 0.17, lz); P.shR.set(0.22, ty + 0.17, lz);
    // weapon pose: lowered when idle, shouldered when aiming
    const low = 1 - a.aim;
    const heavy = a.weapon === 'rocket' || a.weapon === 'aa';
    if (heavy) { P.gx = -0.17; P.gy = ty + 0.22 - low * 0.05; P.gz = 0.08 + lz; P.gp = low * 0.25 - a.recoil * 0.1; }
    else if (a.weapon === 'pistol') { P.gx = -0.03; P.gy = ty + 0.08 - low * 0.32; P.gz = 0.42 + lz - low * 0.18 - a.recoil * 0.05; P.gp = low * 0.9 - a.recoil * 0.25; }
    else { P.gx = -0.09; P.gy = ty + 0.03 - low * 0.16; P.gz = 0.3 + lz - low * 0.05 - a.recoil * 0.07; P.gp = low * 0.55 - a.recoil * 0.12 + Math.sin(ph) * 0.05 * mv; }
    const cp = Math.cos(P.gp), sp = Math.sin(P.gp);
    // right hand at grip, left hand at foregrip
    P.hR.set(P.gx, P.gy - 0.05, P.gz);
    const fg = heavy ? 0.42 : a.weapon === 'pistol' ? 0.0 : a.weapon === 'sniper' ? 0.4 : (a.weapon === 'smg' ? 0.2 : 0.32);
    if (a.weapon === 'pistol') P.hL.set(P.gx + 0.05, P.gy - 0.07, P.gz - 0.01); else P.hL.set(P.gx + 0.02, P.gy - 0.03 + sp * -fg + (heavy ? -0.02 : 0), P.gz + cp * fg);
    // grip hand (hR) hangs off the -X shoulder, support hand (hL) off the +X shoulder
    joint(P.eR, P.shL.x, P.shL.y, P.shL.z, P.hR.x, P.hR.y, P.hR.z, 0.27, -0.6, -0.8, 0);
    joint(P.eL, P.shR.x, P.shR.y, P.shR.z, P.hL.x, P.hL.y, P.hL.z, 0.27, 0.6, -0.8, 0);
  }
  // ---- hard-edged armor: chamfered extruded plates + flat shading ----
  armor.flatShading = true; plate.flatShading = true; armor.needsUpdate = plate.needsUpdate = true;
  // slab: w x h plate, depth d, corners cut by c (top) / cb (bottom), centred, with a tiny hard bevel
  const slab = (w, h, d, c = 0.03, cb = c) => {
    const sh = new THREE.Shape(), x = w / 2, y = h / 2;
    sh.moveTo(-x + c, y); sh.lineTo(x - c, y); sh.lineTo(x, y - c); sh.lineTo(x, -y + cb); sh.lineTo(x - cb, -y); sh.lineTo(-x + cb, -y); sh.lineTo(-x, -y + cb); sh.lineTo(-x, y - c); sh.lineTo(-x + c, y);
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -d / 2); return g;
  };
  // faceted helmet: hex crown, sloped top, angular cheek/jaw guard
  // helmet: rounded dome (faceted by flat shading), angular jaw + cheek guards, brow ridge, ear pieces
  const helmG = mergeG([
    new THREE.SphereGeometry(0.15, 12, 9).scale(1, 1.02, 1.12),
    slab(0.2, 0.075, 0.09, 0.03, 0.05).rotateX(0.35).translate(0, -0.1, 0.085),            // jaw / breather guard
    slab(0.06, 0.1, 0.12, 0.02).rotateY(0.35).translate(0.115, -0.04, 0.06),               // cheek guards
    slab(0.06, 0.1, 0.12, 0.02).rotateY(-0.35).translate(-0.115, -0.04, 0.06),
    slab(0.04, 0.08, 0.08, 0.015).translate(0.15, 0.0, -0.01),                              // ear pieces
    slab(0.04, 0.08, 0.08, 0.015).translate(-0.15, 0.0, -0.01),
    // cap brim: a hard ledge jutting forward over the glass visor, with swept side wings
    new THREE.BoxGeometry(0.19, 0.026, 0.1).rotateX(0.28).translate(0, 0.078, 0.15),
    new THREE.BoxGeometry(0.075, 0.024, 0.085).rotateX(0.28).rotateY(0.62).translate(0.112, 0.07, 0.115),
    new THREE.BoxGeometry(0.075, 0.024, 0.085).rotateX(0.28).rotateY(-0.62).translate(-0.112, 0.07, 0.115),
  ]);
  // wraparound visor: a band cut from a slightly larger sphere covering the front of the face
  const visorG = new THREE.SphereGeometry(0.158, 18, 8, Math.PI / 2 - 0.95, 1.9, 1.2, 0.62).scale(1, 1.02, 1.12);
  const visorMat = new THREE.MeshStandardMaterial({ color: 0xe8a640, metalness: 0.9, roughness: 0.1, emissive: 0x8a4a0c, emissiveIntensity: 0.9, envMapIntensity: 2.2 });
  // drop-helmet variant: no brim, narrower glass that rises higher up the dome
  // shell: low-poly sphere pushed forward into a pointed snout (faceted by flat shading)
  const shell2 = new THREE.SphereGeometry(0.15, 10, 7).scale(1, 1.05, 1.1);
  { const p = shell2.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (z > 0) { const k = Math.max(0, 1 - Math.abs(x) / 0.15) * Math.max(0, 1 - Math.abs(y + 0.01) / 0.16); p.setZ(i, z + 0.035 * k * (z / 0.165)); }
    }
    shell2.computeVertexNormals(); }
  const helmG2 = mergeG([
    shell2,
    slab(0.16, 0.05, 0.065, 0.025, 0.035).rotateX(0.55).translate(0, -0.11, 0.11),      // short chin guard, flush under the glass
    slab(0.045, 0.09, 0.1, 0.02).rotateY(0.3).translate(0.122, -0.05, 0.03),
    slab(0.045, 0.09, 0.1, 0.02).rotateY(-0.3).translate(-0.122, -0.05, 0.03),
    slab(0.045, 0.09, 0.1, 0.015).translate(0.152, 0.01, -0.015),
    slab(0.045, 0.09, 0.1, 0.015).translate(-0.152, 0.01, -0.015),
    slab(0.12, 0.05, 0.08, 0.02).rotateX(-0.5).translate(0, 0.06, -0.15),
  ]);
  // faceted glass: a 4x2 grid of flat panels stepping around the face (angular, but no hard centre seam)
  const visorG2 = (() => {
    // last row angles back down so the glass seats flush onto the chin guard
    const rows = [[0.112, 0.195, 0.098, 0.088], [0.035, 0.232, 0.118, 0.1], [-0.045, 0.224, 0.104, 0.094], [-0.092, 0.178, 0.09, 0.078]]; // y, front z, half-width, edge z-drop
    const cols = [-1, -0.5, 0, 0.5, 1];
    const P = rows.map(([y, zc, hw, dz]) => cols.map(c => [c * hw, y, zc - dz * Math.pow(Math.abs(c), 1.7)]));
    const v = [];
    const tri = (a, b, c) => v.push(...a, ...b, ...c);
    for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < cols.length - 1; c++) {
      const a = P[r][c], b = P[r][c + 1], d = P[r + 1][c], e = P[r + 1][c + 1];
      tri(a, d, b); tri(b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  })();
  const visorFrame2 = mergeG([
    new THREE.BoxGeometry(0.19, 0.012, 0.045).rotateX(-0.35).translate(0, 0.12, 0.172),     // slim brow line above the glass
  ]);
  // fingerless gloves: padded glove back + bare fingers wrapped forward around the grip
  const gloveG = rbox(0.065, 0.055, 0.08, 0.02, 1);
  const fingerG = mergeG([new THREE.BoxGeometry(0.058, 0.024, 0.045).translate(0, -0.012, 0.055), new THREE.BoxGeometry(0.02, 0.022, 0.04).rotateY(-0.6).translate(-0.035, 0.0, 0.03)]);
  const visorMat2 = visorMat.clone(); visorMat2.flatShading = true; visorMat2.side = THREE.DoubleSide;
  accent.color.setHex(0xffffff);
  TROOPER_MATS = { armor, plate, accent, visorMat, visorMat2, skin };
  // drop-leg holster + compact pistol, built in the thigh bone frame (local +Y runs from hip toward knee)
  const strap = stdMat(0x434232, 0.9, 0.05);
  // (mounted on the soldier's right thigh, which is the -X side of the model)
  const holsterStrapG = mergeG([new THREE.BoxGeometry(0.19, 0.02, 0.19).translate(-0.005, -0.06, 0), new THREE.BoxGeometry(0.19, 0.02, 0.19).translate(-0.005, 0.05, 0),
    rbox(0.042, 0.13, 0.075, 0.012, 1).translate(-0.118, 0.0, 0.005)]);                     // straps + compact holster
  // holstered pistol: barrel down in the holster, slide above it, straight grip sticking out to the rear
  const pistolMat = stdMat(0x141618, 0.45, 0.5);
  const holsterGunG = mergeG([
    rbox(0.026, 0.06, 0.07, 0.008, 1).translate(-0.12, -0.088, 0.012),                    // slide + frame above the holster
    // grip with a natural ~18 degree rake, hinged where it meets the frame
    rbox(0.025, 0.032, 0.075, 0.008, 1).translate(0, 0, -0.0375).rotateX(-0.32).translate(-0.12, -0.1, -0.018),
    new THREE.BoxGeometry(0.027, 0.036, 0.012).translate(0, 0, -0.078).rotateX(-0.32).translate(-0.12, -0.1, -0.018), // magazine base plate
    new THREE.BoxGeometry(0.012, 0.014, 0.03).translate(-0.12, -0.08, -0.03),              // trigger guard
  ]).translate(0.12, 0, 0).rotateY(Math.PI).translate(-0.12, 0, 0); // the thigh frame is flipped front-to-back: turn the gun so the grip points behind the leg
  // radio antenna on the right side of the backpack
  const antG = mergeG([new THREE.CylinderGeometry(0.008, 0.012, 0.62, 5).translate(0, 0.31, 0), new THREE.CylinderGeometry(0.025, 0.025, 0.05, 6).translate(0, 0.02, 0)]);
  const chestG = mergeG([slab(0.44, 0.3, 0.09, 0.07, 0.11), slab(0.3, 0.1, 0.05, 0.03).rotateX(-0.25).translate(0, 0.08, 0.05)]);
  const packG = mergeG([slab(0.34, 0.36, 0.14, 0.06, 0.04), slab(0.08, 0.26, 0.06, 0.02).translate(-0.12, 0, -0.08), slab(0.08, 0.26, 0.06, 0.02).translate(0.12, 0, -0.08)]);
  const pauldG = mergeG([slab(0.17, 0.07, 0.21, 0.03), slab(0.15, 0.06, 0.18, 0.025).rotateZ(-0.35).translate(0.035, -0.07, 0)]);
  const thighP = slab(0.15, 0.22, 0.16, 0.035, 0.05);
  const shinP = mergeG([slab(0.14, 0.3, 0.15, 0.03, 0.04), slab(0.06, 0.26, 0.04, 0.02).translate(0, 0, 0.085)]);
  const kneeP = slab(0.11, 0.1, 0.06, 0.035);
  const foreP = slab(0.12, 0.18, 0.12, 0.03);
  const bootG = mergeG([slab(0.13, 0.08, 0.27, 0.02).rotateX(Math.PI / 2).rotateX(-Math.PI / 2), slab(0.13, 0.1, 0.1, 0.03).translate(0, 0.07, -0.06)]);
  const abG = slab(0.28, 0.13, 0.07, 0.03, 0.06);
  const headY = () => P.torsoY + 0.37, headZ = () => 0.03 + Math.sin(P.lean) * 0.14, headR = (a) => P.lean * 0.3 - a.aim * 0.1;
  const parts = [
    { geo: rbox(0.3, 0.18, 0.22, 0.06), mat: suit, fn: (a, m) => { pre(a); partM(m, 0, P.hipL.y + 0.02, 0); } },
    { geo: rbox(0.4, 0.4, 0.26, 0.08, 2), mat: suit, shadow: true, fn: (a, m) => partM(m, 0, P.torsoY, 0, P.lean) },
    { geo: chestG, mat: armor, fn: (a, m) => partM(m, 0, P.torsoY + 0.05, 0.13 + Math.sin(P.lean) * 0.07, P.lean) },
    { geo: packG, mat: armor, minor: true, fn: (a, m) => partM(m, 0, P.torsoY + 0.02, -0.19 - Math.sin(P.lean) * 0.03, P.lean) },
    { geo: abG, mat: plate, minor: true, fn: (a, m) => partM(m, 0, P.torsoY - 0.17, 0.11, P.lean * 0.5) },
    // helmet + visor
    { geo: helmG, mat: armor, shadow: true, fn: (a, m) => CUSTOM.helmet !== 'odst' && partM(m, 0, headY(), headZ(), headR(a)) },
    { geo: visorG, mat: visorMat, shadow: false, fn: (a, m) => CUSTOM.helmet !== 'odst' && partM(m, 0, headY(), headZ(), headR(a)) },
    { geo: helmG2, mat: armor, shadow: true, fn: (a, m) => CUSTOM.helmet === 'odst' && partM(m, 0, headY(), headZ(), headR(a)) },
    { geo: visorG2, mat: visorMat2, shadow: false, fn: (a, m) => CUSTOM.helmet === 'odst' && partM(m, 0, headY(), headZ(), headR(a)) },
    { geo: visorFrame2, mat: armor, shadow: false, fn: (a, m) => CUSTOM.helmet === 'odst' && partM(m, 0, headY(), headZ(), headR(a)) },
    { geo: antG, mat: gun, minor: false, shadow: false, fn: (a, m) => partM(m, -0.12, P.torsoY + 0.2, -0.24 - Math.sin(P.lean) * 0.12, P.lean - 0.12, 0, 0.08) },
    // layered angular pauldrons (+ unit marking on the left)
    { geo: pauldG, mat: pauldM, tint: 'ptint', fn: (a, m) => partM(m, P.shL.x - 0.04, P.shL.y + 0.03, P.shL.z, 0, Math.PI, 0.42) },
    { geo: pauldG, mat: pauldM, tint: 'ptint', fn: (a, m) => partM(m, P.shR.x + 0.04, P.shR.y + 0.03, P.shR.z, 0, 0, -0.42) },
    { geo: slab(0.06, 0.03, 0.15, 0.01), mat: accent, tint: 'atint', minor: true, shadow: false, fn: (a, m) => partM(m, P.shR.x + 0.1, P.shR.y + 0.065, P.shR.z, 0, 0, -0.42) },
    // legs: suit underlayer + angular thigh plates, shin guards, knee caps, wedge boots
    { geo: thighG, mat: suit, shadow: true, fn: (a, m) => boneM(m, P.hipL.x, P.hipL.y, P.hipL.z, P.kL.x, P.kL.y, P.kL.z, L_THIGH) },
    { geo: thighG, mat: suit, shadow: true, fn: (a, m) => boneM(m, P.hipR.x, P.hipR.y, P.hipR.z, P.kR.x, P.kR.y, P.kR.z, L_THIGH) },
    { geo: thighP, mat: armor, minor: true, fn: (a, m) => boneM(m, P.hipL.x, P.hipL.y - 0.03, P.hipL.z, P.kL.x, P.kL.y + 0.05, P.kL.z, 0.3) },
    { geo: thighP, mat: armor, minor: true, fn: (a, m) => boneM(m, P.hipR.x, P.hipR.y - 0.03, P.hipR.z, P.kR.x, P.kR.y + 0.05, P.kR.z, 0.3) },
    { geo: shinG, mat: suit, fn: (a, m) => boneM(m, P.kL.x, P.kL.y, P.kL.z, P.fL.x, P.fL.y, P.fL.z, L_SHIN) },
    { geo: shinG, mat: suit, fn: (a, m) => boneM(m, P.kR.x, P.kR.y, P.kR.z, P.fR.x, P.fR.y, P.fR.z, L_SHIN) },
    { geo: shinP, mat: armor, fn: (a, m) => boneM(m, P.kL.x, P.kL.y - 0.02, P.kL.z, P.fL.x, P.fL.y + 0.1, P.fL.z, 0.34) },
    { geo: shinP, mat: armor, fn: (a, m) => boneM(m, P.kR.x, P.kR.y - 0.02, P.kR.z, P.fR.x, P.fR.y + 0.1, P.fR.z, 0.34) },
    { geo: kneeP, mat: plate, minor: true, fn: (a, m) => partM(m, P.kL.x, P.kL.y, P.kL.z + 0.07, -0.2) },
    { geo: kneeP, mat: plate, minor: true, fn: (a, m) => partM(m, P.kR.x, P.kR.y, P.kR.z + 0.07, -0.2) },
    { geo: bootG, mat: armor, minor: true, fn: (a, m) => partM(m, P.fL.x, P.fL.y - 0.01, P.fL.z + 0.04) },
    { geo: bootG, mat: armor, minor: true, fn: (a, m) => partM(m, P.fR.x, P.fR.y - 0.01, P.fR.z + 0.04) },
    // arms: suit + angular forearm bracers
    { geo: upperG, mat: suit, fn: (a, m) => boneM(m, P.shR.x, P.shR.y, P.shR.z, P.eL.x, P.eL.y, P.eL.z, L_UP) },
    { geo: upperG, mat: suit, fn: (a, m) => boneM(m, P.shL.x, P.shL.y, P.shL.z, P.eR.x, P.eR.y, P.eR.z, L_UP) },
    { geo: foreP, mat: armor, fn: (a, m) => boneM(m, P.eL.x, P.eL.y, P.eL.z, P.hL.x, P.hL.y, P.hL.z, 0.25) },
    { geo: foreP, mat: armor, fn: (a, m) => boneM(m, P.eR.x, P.eR.y, P.eR.z, P.hR.x, P.hR.y, P.hR.z, 0.25) },
    { geo: holsterStrapG, mat: strap, minor: true, fn: (a, m) => boneM(m, P.hipL.x, P.hipL.y, P.hipL.z, P.kL.x, P.kL.y, P.kL.z, 0.44) },
    { geo: holsterGunG, mat: pistolMat, minor: true, fn: (a, m) => a.weapon === 'pistol' ? false : boneM(m, P.hipL.x, P.hipL.y, P.hipL.z, P.kL.x, P.kL.y, P.kL.z, 0.44) },
    { geo: gloveG, mat: glove, minor: true, fn: (a, m) => partM(m, P.hL.x, P.hL.y, P.hL.z, P.gp) },
    { geo: gloveG, mat: glove, minor: true, fn: (a, m) => partM(m, P.hR.x, P.hR.y, P.hR.z, P.gp) },
    { geo: fingerG, mat: skin, minor: true, shadow: false, fn: (a, m) => partM(m, P.hL.x, P.hL.y, P.hL.z, P.gp) },
    { geo: fingerG, mat: skin, minor: true, shadow: false, fn: (a, m) => partM(m, P.hR.x, P.hR.y, P.hR.z, P.gp) },
  ];
  for (const k in W) parts.push({ geo: W[k][0], mat: W[k][1], fn: (a, m) => a.weapon === k ? partM(m, P.gx, P.gy, P.gz, P.gp) : false });
  return new Rig(parts, 420);
}

// ---------- Skitter (swarm beast) ----------
function buildSkitterRig() {
  const chitin = stdMat(0x4b2a55, 0.3, 0.25), chitinD = stdMat(0x2a1733, 0.35, 0.2), flesh = stdMat(0x8a4a6a, 0.6, 0),
    eye = glowMat(0xc6ff3a, 2.5), bone = stdMat(0xd8c9b0, 0.5, 0.1);
  const legG = cap(0.04, 0.4, 6), LL = 0.48;
  const S = { by: 0.55, lunge: 0, legs: [] };
  for (let i = 0; i < 4; i++) S.legs.push({ hip: new THREE.Vector3(), knee: new THREE.Vector3(), foot: new THREE.Vector3() });
  function pre(a) {
    const mv = a.moving, ph = a.walk * 1.4;
    S.by = 0.5 + Math.abs(Math.sin(ph)) * 0.06 * mv;
    S.lunge = a.recoil;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1, front = i < 2 ? 1 : -1;
      const p = ph + (i === 0 || i === 3 ? 0 : Math.PI);
      const L = S.legs[i];
      L.hip.set(side * 0.2, S.by, front * 0.22);
      L.foot.set(side * 0.5, Math.max(0, -Math.sin(p)) * 0.18 * mv, front * 0.4 + Math.cos(p) * 0.22 * mv);
      joint(L.knee, L.hip.x, L.hip.y, L.hip.z, L.foot.x, L.foot.y, L.foot.z, 0.3, side, 0.8, 0);
    }
  }
  const parts = [
    { geo: sph(0.36, 16, 12), mat: chitin, shadow: true, fn: (a, m) => { pre(a); partM(m, 0, S.by + 0.05, -0.05, -0.15, 0, 0, 0.85, 0.7, 1.45); } },
    { geo: sph(0.3, 14, 10), mat: chitinD, fn: (a, m) => partM(m, 0, S.by - 0.05, -0.55, 0.3, 0, 0, 0.7, 0.6, 1.1) },
    { geo: sph(0.2, 14, 10), mat: chitin, fn: (a, m) => partM(m, 0, S.by + 0.02, 0.5 + S.lunge * 0.2, 0.2 - S.lunge * 0.3, 0, 0, 1, 0.8, 1.3) },
    { geo: sph(0.035, 6, 6), mat: eye, shadow: false, fn: (a, m) => partM(m, -0.09, S.by + 0.1, 0.68 + S.lunge * 0.2) },
    { geo: sph(0.035, 6, 6), mat: eye, shadow: false, fn: (a, m) => partM(m, 0.09, S.by + 0.1, 0.68 + S.lunge * 0.2) },
    // dorsal spines
    { geo: new THREE.ConeGeometry(0.07, 0.42, 6), mat: bone, fn: (a, m) => partM(m, 0, S.by + 0.36, 0.05, -0.6) },
    { geo: new THREE.ConeGeometry(0.06, 0.36, 6), mat: bone, minor: true, fn: (a, m) => partM(m, 0, S.by + 0.3, -0.25, -0.8) },
    { geo: new THREE.ConeGeometry(0.05, 0.3, 6), mat: bone, minor: true, fn: (a, m) => partM(m, 0, S.by + 0.2, -0.5, -1.0) },
    // scything claws
    { geo: new THREE.ConeGeometry(0.05, 0.6, 6), mat: bone, fn: (a, m) => partM(m, -0.2, S.by + 0.05 + S.lunge * 0.1, 0.55 + S.lunge * 0.25, 1.2 + S.lunge * 0.8, 0, 0.3) },
    { geo: new THREE.ConeGeometry(0.05, 0.6, 6), mat: bone, fn: (a, m) => partM(m, 0.2, S.by + 0.05 + S.lunge * 0.1, 0.55 + S.lunge * 0.25, 1.2 + S.lunge * 0.8, 0, -0.3) },
  ];
  for (let i = 0; i < 4; i++) {
    parts.push({ geo: legG, mat: chitinD, fn: (a, m) => { const L = S.legs[i]; return boneM(m, L.hip.x, L.hip.y, L.hip.z, L.knee.x, L.knee.y, L.knee.z, LL); } });
    parts.push({ geo: legG, mat: flesh, fn: (a, m) => { const L = S.legs[i]; return boneM(m, L.knee.x, L.knee.y, L.knee.z, L.foot.x, L.foot.y, L.foot.z, LL, 0.8); } });
  }
  return new Rig(parts, 500);
}

// ---------- Thrall (zealot alien infantry) ----------
function buildThrallRig() {
  const robe = stdMat(0x3a2f5e, 0.55, 0.15), armorM = stdMat(0x5b4a86, 0.3, 0.55), gold = stdMat(0xb8923e, 0.35, 0.8),
    skin = stdMat(0x5e6a4a, 0.7, 0), eye = glowMat(0x63ffd8, 1.0), gunGlow = glowMat(0x63ffd8, 1.6);
  const segG = cap(0.075, 0.38), SL = 0.53;
  const T = { hip: 1.0, lean: 0.3, hipL: new THREE.Vector3(), hipR: new THREE.Vector3(), kL: new THREE.Vector3(), kR: new THREE.Vector3(),
    fL: new THREE.Vector3(), fR: new THREE.Vector3(), sh: new THREE.Vector3(), hand: new THREE.Vector3(), el: new THREE.Vector3(), shL: new THREE.Vector3(), handL: new THREE.Vector3(), elL: new THREE.Vector3() };
  function pre(a) {
    const mv = a.moving, ph = a.walk;
    T.hip = 0.86 + Math.abs(Math.sin(ph)) * 0.06 * mv; T.lean = 0.38 + 0.12 * mv;
    T.hipL.set(-0.13, T.hip, 0); T.hipR.set(0.13, T.hip, 0);
    T.fL.set(-0.16, Math.max(0, -Math.sin(ph)) * 0.2 * mv, Math.cos(ph) * 0.32 * mv);
    T.fR.set(0.16, Math.max(0, Math.sin(ph)) * 0.2 * mv, -Math.cos(ph) * 0.32 * mv);
    // reverse-jointed legs: knee bends backward
    joint(T.kL, T.hipL.x, T.hipL.y, T.hipL.z, T.fL.x, T.fL.y, T.fL.z, 0.55, 0, 0, -1);
    joint(T.kR, T.hipR.x, T.hipR.y, T.hipR.z, T.fR.x, T.fR.y, T.fR.z, 0.55, 0, 0, -1);
    const sy = T.hip + 0.62, sz = Math.sin(T.lean) * 0.55;
    T.sh.set(0.27, sy, sz); T.shL.set(-0.27, sy, sz);
    T.hand.set(0.18, sy - 0.12 + a.aim * 0.1, sz + 0.42 * (0.4 + a.aim * 0.6) - a.recoil * 0.08);
    T.handL.set(-0.3, sy - 0.45, sz + 0.1 + Math.sin(ph) * 0.1 * mv);
    joint(T.el, T.sh.x, T.sh.y, T.sh.z, T.hand.x, T.hand.y, T.hand.z, 0.3, 0.7, -0.6, 0);
    joint(T.elL, T.shL.x, T.shL.y, T.shL.z, T.handL.x, T.handL.y, T.handL.z, 0.3, -0.6, -0.2, 0.4);
  }
  const parts = [
    { geo: sph(0.32, 16, 12), mat: robe, shadow: true, fn: (a, m) => { pre(a); partM(m, 0, T.hip + 0.35, Math.sin(T.lean) * 0.25, T.lean, 0, 0, 1, 1.3, 0.85); } },
    { geo: sph(0.3, 16, 12), mat: armorM, fn: (a, m) => partM(m, 0, T.hip + 0.5, Math.sin(T.lean) * 0.35 + 0.06, T.lean, 0, 0, 1.1, 0.75, 0.7) },
    // hooded mantle
    { geo: new THREE.ConeGeometry(0.42, 0.7, 14, 1, true), mat: robe, fn: (a, m) => partM(m, 0, T.hip + 0.78, Math.sin(T.lean) * 0.5, T.lean + 0.35, 0, 0, 1, 1, 0.85) },
    { geo: new THREE.TorusGeometry(0.33, 0.04, 6, 18), mat: gold, minor: true, fn: (a, m) => partM(m, 0, T.hip + 0.55, Math.sin(T.lean) * 0.38, T.lean + 1.9, 0, 0, 1, 1, 0.8) },
    { geo: sph(0.14, 12, 10), mat: skin, fn: (a, m) => partM(m, 0, T.hip + 0.76, Math.sin(T.lean) * 0.55 + 0.12, 0.2, 0, 0, 0.9, 0.8, 1.3) },
    { geo: sph(0.03, 6, 6), mat: eye, shadow: false, fn: (a, m) => partM(m, -0.06, T.hip + 0.79, Math.sin(T.lean) * 0.55 + 0.27) },
    { geo: sph(0.03, 6, 6), mat: eye, shadow: false, fn: (a, m) => partM(m, 0.06, T.hip + 0.79, Math.sin(T.lean) * 0.55 + 0.27) },
    // reliquary backpack with glowing crystal
    { geo: rbox(0.5, 0.62, 0.32, 0.12, 3), mat: armorM, fn: (a, m) => partM(m, 0, T.hip + 0.62, Math.sin(T.lean) * 0.2 - 0.3, T.lean * 0.6) },
    { geo: new THREE.OctahedronGeometry(0.16, 0), mat: eye, shadow: false, fn: (a, m) => partM(m, 0, T.hip + 1.02, Math.sin(T.lean) * 0.2 - 0.34, 0, a.walk * 0.5, 0, 0.8, 1.6, 0.8) },
    { geo: new THREE.TorusGeometry(0.14, 0.03, 6, 12), mat: gold, fn: (a, m) => partM(m, 0, T.hip + 0.98, Math.sin(T.lean) * 0.2 - 0.34, Math.PI / 2) },
    { geo: segG, mat: robe, fn: (a, m) => boneM(m, T.hipL.x, T.hipL.y, T.hipL.z, T.kL.x, T.kL.y, T.kL.z, SL, 1.2) },
    { geo: segG, mat: robe, fn: (a, m) => boneM(m, T.hipR.x, T.hipR.y, T.hipR.z, T.kR.x, T.kR.y, T.kR.z, SL, 1.2) },
    { geo: segG, mat: armorM, fn: (a, m) => boneM(m, T.kL.x, T.kL.y, T.kL.z, T.fL.x, T.fL.y, T.fL.z, SL) },
    { geo: segG, mat: armorM, fn: (a, m) => boneM(m, T.kR.x, T.kR.y, T.kR.z, T.fR.x, T.fR.y, T.fR.z, SL) },
    { geo: sph(0.14, 10, 8), mat: gold, fn: (a, m) => partM(m, T.sh.x, T.sh.y + 0.03, T.sh.z, 0, 0, -0.3, 1, 0.6, 1.1) },
    { geo: sph(0.14, 10, 8), mat: gold, fn: (a, m) => partM(m, T.shL.x, T.shL.y + 0.03, T.shL.z, 0, 0, 0.3, 1, 0.6, 1.1) },
    { geo: cap(0.055, 0.22), mat: skin, fn: (a, m) => boneM(m, T.sh.x, T.sh.y, T.sh.z, T.el.x, T.el.y, T.el.z, 0.33) },
    { geo: cap(0.055, 0.22), mat: skin, fn: (a, m) => boneM(m, T.el.x, T.el.y, T.el.z, T.hand.x, T.hand.y, T.hand.z, 0.33) },
    { geo: cap(0.055, 0.22), mat: skin, fn: (a, m) => boneM(m, T.shL.x, T.shL.y, T.shL.z, T.elL.x, T.elL.y, T.elL.z, 0.33) },
    { geo: cap(0.055, 0.22), mat: skin, fn: (a, m) => boneM(m, T.elL.x, T.elL.y, T.elL.z, T.handL.x, T.handL.y, T.handL.z, 0.33) },
    // plasma caster
    { geo: mergeG([sph(0.08, 10, 8).scale(1, 0.8, 2), new THREE.TorusGeometry(0.07, 0.02, 6, 12).translate(0, 0, 0.12)]), mat: armorM, fn: (a, m) => partM(m, T.hand.x, T.hand.y, T.hand.z + 0.08, a.aim * -0.1) },
    { geo: sph(0.045, 8, 6), mat: gunGlow, shadow: false, fn: (a, m) => partM(m, T.hand.x, T.hand.y, T.hand.z + 0.22) },
  ];
  return new Rig(parts, 300);
}

// ---------- Carapace (heavy armored trio) ----------
// Warden (Ascendancy): shielded walker; violet metal plates, gold trim, energy-blue core and cannon
function buildBruteRig() {
  const shell = stdMat(0x3b345c, 0.3, 0.75), shell2 = stdMat(0x524a7a, 0.32, 0.7), flesh = stdMat(0x1c1a26, 0.6, 0.3),
    glow = glowMat(0x5fd8ff, 1.6), spike = stdMat(0xc29a48, 0.3, 0.85);
  const legG = cap(0.2, 0.7, 10), LG = 1.1, armG = cap(0.17, 0.6, 10);
  const B = { hip: 1.5, hipL: new THREE.Vector3(), hipR: new THREE.Vector3(), kL: new THREE.Vector3(), kR: new THREE.Vector3(), fL: new THREE.Vector3(), fR: new THREE.Vector3(), lean: 0.45 };
  function pre(a) {
    const mv = a.moving, ph = a.walk * 0.7;
    B.hip = 1.45 + Math.abs(Math.sin(ph)) * 0.07 * mv;
    B.lean = 0.5 + a.recoil * -0.15;
    B.hipL.set(-0.38, B.hip, -0.1); B.hipR.set(0.38, B.hip, -0.1);
    B.fL.set(-0.5, Math.max(0, -Math.sin(ph)) * 0.25 * mv, Math.cos(ph) * 0.5 * mv);
    B.fR.set(0.5, Math.max(0, Math.sin(ph)) * 0.25 * mv, -Math.cos(ph) * 0.5 * mv);
    joint(B.kL, B.hipL.x, B.hipL.y, B.hipL.z, B.fL.x, B.fL.y, B.fL.z, 0.85, 0, 0, 1);
    joint(B.kR, B.hipR.x, B.hipR.y, B.hipR.z, B.fR.x, B.fR.y, B.fR.z, 0.85, 0, 0, 1);
  }
  const parts = [
    { geo: rbox(1.25, 1.05, 1.0, 0.3, 3), mat: flesh, fn: (a, m) => { pre(a); partM(m, 0, B.hip + 0.75, 0.2, B.lean); } },
    { geo: rbox(1.4, 0.75, 1.25, 0.32, 3), mat: shell, shadow: true, fn: (a, m) => partM(m, 0, B.hip + 1.15, 0.0, B.lean + 0.1) },
    { geo: rbox(0.9, 0.5, 0.5, 0.18, 3), mat: shell2, fn: (a, m) => partM(m, 0, B.hip + 0.85, 0.65, B.lean + 0.4) },
    { geo: sph(0.12, 8, 6), mat: glow, shadow: false, fn: (a, m) => partM(m, 0, B.hip + 1.05, 0.88, 0, 0, 0, 2.2, 0.5, 0.6) },
    { geo: new THREE.ConeGeometry(0.12, 0.9, 7), mat: spike, fn: (a, m) => partM(m, -0.35, B.hip + 1.65, -0.25, -0.8, 0, 0.3) },
    { geo: new THREE.ConeGeometry(0.12, 0.9, 7), mat: spike, fn: (a, m) => partM(m, 0.35, B.hip + 1.65, -0.25, -0.8, 0, -0.3) },
    { geo: new THREE.ConeGeometry(0.1, 0.7, 7), mat: spike, fn: (a, m) => partM(m, 0, B.hip + 1.5, -0.65, -1.2) },
    { geo: legG, mat: flesh, fn: (a, m) => boneM(m, B.hipL.x, B.hipL.y, B.hipL.z, B.kL.x, B.kL.y, B.kL.z, LG) },
    { geo: legG, mat: flesh, fn: (a, m) => boneM(m, B.hipR.x, B.hipR.y, B.hipR.z, B.kR.x, B.kR.y, B.kR.z, LG) },
    { geo: legG, mat: shell, shadow: true, fn: (a, m) => boneM(m, B.kL.x, B.kL.y, B.kL.z, B.fL.x, B.fL.y, B.fL.z, LG, 1.15) },
    { geo: legG, mat: shell, shadow: true, fn: (a, m) => boneM(m, B.kR.x, B.kR.y, B.kR.z, B.fR.x, B.fR.y, B.fR.z, LG, 1.15) },
    // left arm: shield slab
    { geo: armG, mat: flesh, fn: (a, m) => boneM(m, -0.75, B.hip + 1.15, 0.1, -0.95, B.hip + 0.5, 0.6, 0.94) },
    { geo: rbox(0.2, 1.7, 1.25, 0.08, 2), mat: shell2, fn: (a, m) => partM(m, -1.05, B.hip + 0.55, 0.75, 0.15, 0.25, 0) },
    // right arm: bio-cannon
    { geo: armG, mat: flesh, fn: (a, m) => boneM(m, 0.75, B.hip + 1.15, 0.1, 0.9, B.hip + 0.75, 0.75 - a.recoil * 0.2, 0.94) },
    { geo: new THREE.CylinderGeometry(0.22, 0.3, 1.2, 12).rotateX(Math.PI / 2), mat: shell, fn: (a, m) => partM(m, 0.92, B.hip + 0.72, 1.15 - a.recoil * 0.25) },
    { geo: new THREE.CircleGeometry(0.19, 12), mat: glow, shadow: false, fn: (a, m) => partM(m, 0.92, B.hip + 0.72, 1.76 - a.recoil * 0.25) },
  ];
  return new Rig(parts, 120);
}

// ---------- Wraithwing (bio air craft) ----------
function buildWingRig() {
  const hull = stdMat(0x5a3a6e, 0.25, 0.5), wingM = stdMat(0x5a3a6e, 0.3, 0.45, { side: THREE.DoubleSide }), hull2 = stdMat(0x2c1d3a, 0.3, 0.4), glow = glowMat(0xd46bff, 2.4), glow2 = glowMat(0xff9bf0, 2);
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.5); wingShape.quadraticCurveTo(1.6, 0.4, 3.2, -0.6); wingShape.lineTo(2.6, -0.9); wingShape.quadraticCurveTo(1.4, -0.6, 0, -1.0); wingShape.lineTo(0, 0.5);
  const wingG = new THREE.ExtrudeGeometry(wingShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  wingG.rotateX(Math.PI / 2); wingG.translate(0, 0.04, 0);
  const wingGL = wingG.clone().scale(-1, 1, 1);
  const parts = [
    { geo: sph(0.55, 18, 12), mat: hull, shadow: true, fn: (a, m) => partM(m, 0, 0, 0, 0, 0, a.bank, 0.85, 0.5, 2.0) },
    { geo: sph(0.4, 14, 10), mat: hull2, fn: (a, m) => partM(m, 0, -0.15, -0.2, 0, 0, a.bank, 0.75, 0.45, 1.6) },
    { geo: new THREE.ConeGeometry(0.15, 1.6, 8).rotateX(-Math.PI / 2), mat: hull2, fn: (a, m) => partM(m, 0, 0.05, -1.6, 0.1, 0, a.bank) },
    { geo: sph(0.2, 10, 8), mat: glow, shadow: false, fn: (a, m) => partM(m, 0, -0.28, 0.2, 0, 0, a.bank, 1, 0.4, 2.4) },
    { geo: sph(0.12, 8, 6), mat: glow2, shadow: false, fn: (a, m) => partM(m, 0, 0.12, 1.0, 0, 0, a.bank, 1.4, 0.6, 1) },
    { geo: wingG, mat: wingM, shadow: true, fn: (a, m) => partM(m, 0.35, 0, 0.1, 0, 0, a.bank + Math.sin(a.walk * 2.2) * 0.35) },
    { geo: wingGL, mat: wingM, shadow: true, fn: (a, m) => partM(m, -0.35, 0, 0.1, 0, 0, a.bank - Math.sin(a.walk * 2.2) * 0.35) },
  ];
  return new Rig(parts, 260);
}

// ---------- Hellpod ----------
function buildPodRig() {
  const shell = stdMat(0x4c535b, 0.4, 0.6), dark = stdMat(0x23272b, 0.6, 0.4), stripe = stdMat(0xc2682a, 0.5, 0.2),
    hot = new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff6a1a, emissiveIntensity: 5, roughness: 0.5 }),
    light = glowMat(0x46d3ff, 2.5);
  const prof = [[0, 0], [0.32, 0.18], [0.62, 0.55], [0.74, 1.0], [0.76, 2.2], [0.66, 2.6], [0.42, 2.85], [0.2, 2.95], [0, 2.97]].map(p => new THREE.Vector2(p[0], p[1]));
  const bodyG = new THREE.LatheGeometry(prof, 20);
  const heatG = new THREE.LatheGeometry([[0, -0.02], [0.34, 0.16], [0.66, 0.55], [0.78, 0.95], [0.0, 0.95]].map(p => new THREE.Vector2(p[0], p[1])), 20);
  const finG = rbox(0.08, 1.6, 0.5, 0.03).translate(0, 1.6, 0);
  const doorG = rbox(0.7, 1.4, 0.08, 0.03).translate(0, 0.7, 0);
  const parts = [
    { geo: bodyG, mat: shell, shadow: true, fn: (a, m) => partM(m, 0, 0, 0) },
    { geo: new THREE.CylinderGeometry(0.78, 0.78, 0.18, 20), mat: stripe, fn: (a, m) => partM(m, 0, 2.0, 0) },
    { geo: new THREE.CylinderGeometry(0.22, 0.3, 0.5, 10), mat: dark, fn: (a, m) => partM(m, 0, 3.1, 0) },
    { geo: heatG, mat: hot, shadow: false, fn: (a, m) => a.heat > 0.05 ? partM(m, 0, 0, 0, 0, 0, 0, 1.03 + a.heat * 0.03, 1, 1.03 + a.heat * 0.03) : false },
    { geo: sph(0.08, 8, 6), mat: light, shadow: false, fn: (a, m) => partM(m, 0, 2.3, 0.76) },
  ];
  for (let i = 0; i < 3; i++) {
    const ang = i * Math.PI * 2 / 3 + Math.PI / 3;
    parts.push({ geo: finG, mat: dark, fn: (a, m) => partM(m, Math.sin(ang) * 0.74, 0, Math.cos(ang) * 0.74, 0, ang, 0) });
  }
  // door hinged at bottom front, swings open after landing
  parts.push({ geo: doorG, mat: shell, fn: (a, m) => partM(m, 0, 0.75, 0.74, a.open * 1.25, 0, 0) });
  return new Rig(parts, 140);
}

// ---------- Carapace (Brood): armored beetle-beast, six legs, acid sac, mandibles ----------
function buildBeastRig() {
  const shell = stdMat(0x3a2442, 0.3, 0.3), shell2 = stdMat(0x52325c, 0.32, 0.3), flesh = stdMat(0x6a3450, 0.6, 0.05),
    sac = glowMat(0x9cff4a, 1.4), bone = stdMat(0xc2b69c, 0.5, 0.05);
  const legG = cap(0.13, 0.6, 7), LL = 0.86;
  const B = { by: 1.2, legs: [], jaw: 0 };
  for (let i = 0; i < 6; i++) B.legs.push({ hip: new THREE.Vector3(), knee: new THREE.Vector3(), foot: new THREE.Vector3() });
  function pre(a) {
    const mv = a.moving, ph = a.walk * 0.9;
    B.by = 1.15 + Math.abs(Math.sin(ph * 2)) * 0.05 * mv; B.jaw = a.recoil;
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) - 1, p = ph + (i % 2 === row % 2 ? 0 : Math.PI);
      const L = B.legs[i];
      L.hip.set(side * 0.55, B.by - 0.1, row * 0.75);
      L.foot.set(side * 1.35, Math.max(0, -Math.sin(p)) * 0.3 * mv, row * 0.95 + Math.cos(p) * 0.35 * mv);
      joint(L.knee, L.hip.x, L.hip.y, L.hip.z, L.foot.x, L.foot.y, L.foot.z, 0.85, side * 0.5, 0.9, 0);
    }
  }
  const plate = (w, l) => mergeG([new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(w, 0.55, l)]);
  const parts = [
    { geo: sph(1, 16, 12), mat: flesh, fn: (a, m) => { pre(a); partM(m, 0, B.by, 0, 0, 0, 0, 0.85, 0.6, 1.5); } },
    { geo: plate(1.0, 0.75), mat: shell, shadow: true, fn: (a, m) => partM(m, 0, B.by + 0.25, 0.55) },
    { geo: plate(1.05, 0.75), mat: shell2, shadow: true, fn: (a, m) => partM(m, 0, B.by + 0.3, -0.25) },
    { geo: plate(0.9, 0.7), mat: shell, fn: (a, m) => partM(m, 0, B.by + 0.2, -0.95, 0.2) },
    { geo: sph(0.45, 12, 10), mat: sac, shadow: false, fn: (a, m) => partM(m, 0, B.by + 0.6, -0.6, 0, 0, 0, 1, 0.8, 1.3) },
    { geo: sph(0.55, 14, 10), mat: shell2, fn: (a, m) => partM(m, 0, B.by + 0.05, 1.35, -0.2 + B.jaw * 0.2, 0, 0, 1, 0.75, 1.1) },
    { geo: new THREE.ConeGeometry(0.1, 0.8, 6).rotateX(Math.PI / 2), mat: bone, fn: (a, m) => partM(m, -0.25, B.by - 0.15, 1.85, 0, 0.35 - B.jaw * 0.3, 0) },
    { geo: new THREE.ConeGeometry(0.1, 0.8, 6).rotateX(Math.PI / 2), mat: bone, fn: (a, m) => partM(m, 0.25, B.by - 0.15, 1.85, 0, -0.35 + B.jaw * 0.3, 0) },
    { geo: sph(0.18, 8, 6), mat: sac, shadow: false, fn: (a, m) => partM(m, 0, B.by + 0.05, 1.8, 0, 0, 0, 1.2, 0.6, 0.6) },
    { geo: new THREE.ConeGeometry(0.16, 0.9, 6), mat: bone, minor: true, fn: (a, m) => partM(m, 0, B.by + 0.85, 0.2, -0.6) },
    { geo: new THREE.ConeGeometry(0.14, 0.7, 6), mat: bone, minor: true, fn: (a, m) => partM(m, 0, B.by + 0.75, -0.45, -0.9) },
  ];
  for (let i = 0; i < 6; i++) {
    parts.push({ geo: legG, mat: shell, fn: (a, m) => { const L = B.legs[i]; return boneM(m, L.hip.x, L.hip.y, L.hip.z, L.knee.x, L.knee.y, L.knee.z, LL); } });
    parts.push({ geo: legG, mat: flesh, fn: (a, m) => { const L = B.legs[i]; return boneM(m, L.knee.x, L.knee.y, L.knee.z, L.foot.x, L.foot.y, L.foot.z, LL, 0.75); } });
  }
  return new Rig(parts, 120);
}
// ---------- Spitter (Brood): upright serpent, hooded spined head, glowing acid throat ----------
function buildHydraRig() {
  const skin = stdMat(0x4a2a55, 0.35, 0.2), belly = stdMat(0x7a4a5e, 0.6, 0.05), bone = stdMat(0xc2b69c, 0.5, 0.05), acid = glowMat(0x9cff4a, 1.6);
  const H = { sway: 0, lean: 0, segs: [] };
  for (let i = 0; i < 5; i++) H.segs.push(new THREE.Vector3());
  function pre(a) {
    const t = a.walk;
    H.lean = 0.25 + a.aim * 0.2 - a.recoil * 0.25;
    for (let i = 0; i < 5; i++) {
      const k = i / 4;
      H.segs[i].set(Math.sin(t * 1.6 - i * 0.9) * 0.18 * (1 - k) * (0.4 + a.moving), 0.25 + k * 1.35, -0.55 + k * (0.55 + H.lean));
    }
  }
  const parts = [
    { geo: sph(0.32, 12, 10), mat: skin, shadow: true, fn: (a, m) => { pre(a); partM(m, H.segs[0].x, 0.22, -0.75, 0, 0, 0, 1.2, 0.6, 1.6); } },
  ];
  for (let i = 0; i < 5; i++) parts.push({ geo: sph(0.28 - i * 0.02, 12, 10), mat: i % 2 ? belly : skin, shadow: i === 2, fn: (a, m) => partM(m, H.segs[i].x, H.segs[i].y, H.segs[i].z, 0, 0, 0, 1, 1.15, 1) });
  parts.push(
    { geo: sph(0.24, 12, 10), mat: skin, fn: (a, m) => { const h = H.segs[4]; return partM(m, h.x, h.y + 0.18, h.z + 0.12, 0.3, 0, 0, 1, 0.8, 1.4); } },
    { geo: new THREE.ConeGeometry(0.4, 0.5, 8, 1, true).rotateX(-0.9), mat: belly, fn: (a, m) => { const h = H.segs[4]; return partM(m, h.x, h.y + 0.25, h.z - 0.05, 0, 0, 0, 1.3, 1, 0.5); } },
    { geo: sph(0.08, 8, 6), mat: acid, shadow: false, fn: (a, m) => { const h = H.segs[4]; return partM(m, h.x, h.y + 0.08, h.z + 0.38, 0, 0, 0, 1.4, 0.8, 1); } },
    { geo: new THREE.ConeGeometry(0.05, 0.5, 5), mat: bone, minor: true, fn: (a, m) => { const h = H.segs[4]; return partM(m, h.x - 0.2, h.y + 0.45, h.z - 0.15, -0.5, 0, 0.5); } },
    { geo: new THREE.ConeGeometry(0.05, 0.5, 5), mat: bone, minor: true, fn: (a, m) => { const h = H.segs[4]; return partM(m, h.x + 0.2, h.y + 0.45, h.z - 0.15, -0.5, 0, -0.5); } },
    { geo: new THREE.ConeGeometry(0.04, 0.45, 5).rotateX(1.3), mat: bone, fn: (a, m) => { const h = H.segs[2]; return partM(m, h.x - 0.28, h.y, h.z + 0.18, 0, 0.3, 0); } },
    { geo: new THREE.ConeGeometry(0.04, 0.45, 5).rotateX(1.3), mat: bone, fn: (a, m) => { const h = H.segs[2]; return partM(m, h.x + 0.28, h.y, h.z + 0.18, 0, -0.3, 0); } },
  );
  return new Rig(parts, 260);
}
// ---------- Seraph (Ascendancy): sleek attack craft, swept wings, gold trim, blue engines ----------
function buildSeraphRig() {
  const hull = stdMat(0x3b345c, 0.25, 0.8), hull2 = stdMat(0x524a7a, 0.3, 0.75), gold = stdMat(0xc29a48, 0.3, 0.85), eng = glowMat(0x5fd8ff, 2.2);
  const wsh = new THREE.Shape(); wsh.moveTo(0, 0.6); wsh.lineTo(3.0, -0.9); wsh.lineTo(2.7, -1.25); wsh.lineTo(0, -0.6); wsh.lineTo(0, 0.6);
  const wingG = new THREE.ExtrudeGeometry(wsh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  wingG.rotateX(Math.PI / 2); wingG.translate(0, 0.05, 0);
  const wingGL = wingG.clone().scale(-1, 1, 1);
  const wingM = stdMat(0x3b345c, 0.25, 0.8, { side: THREE.DoubleSide, flatShading: true });
  const parts = [
    { geo: new THREE.OctahedronGeometry(1, 0).scale(0.65, 0.35, 2.2), mat: hull, shadow: true, fn: (a, m) => partM(m, 0, 0, 0, 0, 0, a.bank) },
    { geo: new THREE.OctahedronGeometry(1, 0).scale(0.35, 0.3, 0.9), mat: hull2, fn: (a, m) => partM(m, 0, 0.22, 0.5, 0, 0, a.bank) },
    { geo: new THREE.BoxGeometry(0.08, 0.08, 3.4), mat: gold, fn: (a, m) => partM(m, 0, 0.18, -0.2, 0, 0, a.bank) },
    { geo: wingG, mat: wingM, shadow: true, fn: (a, m) => partM(m, 0.3, 0, -0.3, 0, 0, a.bank + 0.08) },
    { geo: wingGL, mat: wingM, shadow: true, fn: (a, m) => partM(m, -0.3, 0, -0.3, 0, 0, a.bank - 0.08) },
    { geo: sph(0.22, 10, 8), mat: eng, shadow: false, fn: (a, m) => partM(m, 0.75, -0.05, -1.4, 0, 0, a.bank, 1, 1, 1.6) },
    { geo: sph(0.22, 10, 8), mat: eng, shadow: false, fn: (a, m) => partM(m, -0.75, -0.05, -1.4, 0, 0, a.bank, 1, 1, 1.6) },
  ];
  return new Rig(parts, 220);
}

let RIGS;
function initRigs() {
  // NightWatch models (see 03_nwbake.js). Rig keys keep Hell Pods' names so the sim needs no changes:
  //   trooper -> NightWatch operators           pod  -> stealth drop pod      drone -> hex attack drone   tank -> armoured van
  //   SENTINEL Garrison:  skitter -> berserkers (blades)   hydra -> bulwark line   beast -> titans   wing -> spotlight helis
  //   SENTINEL Augments:  thrall -> officers               warden -> juggernauts (shells)          seraph -> strike UAVs
  //   sdrone -> patrol drones (both)
  RIGS = { trooper: buildNWOperatorRig(), skitter: buildSentinelRig('jugg', { blade: true, light: false, shell: 0xff2a4a }), thrall: buildSentinelRig('scav'),
    warden: buildSentinelRig('jugg'), beast: buildSentinelRig('titan'), hydra: buildSentinelRig('bulwark'), guard: buildSentinelRig('guard'),
    overseer: buildSentinelRig('overseer', { cap: 40 }),
    wing: buildSpotHeliRig(), seraph: buildUAVRig(), sdrone: buildPatrolDroneRig(), pod: buildNWPodRig(), drone: buildHexDroneRig(), tank: buildVanRig() };
}

// ---------- UNSC attack drone (Air Pad swarms) ----------
function buildDroneRig() {
  const body = stdMat(0x4a5058, 0.45, 0.5, { flatShading: true }), dark = stdMat(0x1c2024, 0.6, 0.4), stripe = stdMat(0xffffff, 0.5, 0.2),
    eye = glowMat(0xffa64a, 2.4), rotor = new THREE.MeshStandardMaterial({ color: 0x15181b, transparent: true, opacity: 0.5, roughness: 0.5, depthWrite: false });
  const hullG = mergeG([rbox(0.62, 0.18, 0.86, 0.05), rbox(0.36, 0.14, 0.46, 0.04).translate(0, 0.13, -0.06)]);
  const armG = mergeG([rbox(1.55, 0.06, 0.1, 0.02).rotateY(Math.PI / 4), rbox(1.55, 0.06, 0.1, 0.02).rotateY(-Math.PI / 4)]);
  const hubs = [[0.55, 0.55], [-0.55, 0.55], [0.55, -0.55], [-0.55, -0.55]];
  const hubG = mergeG(hubs.map(([x, z]) => new THREE.CylinderGeometry(0.08, 0.1, 0.14, 8).translate(x, 0.04, z)));
  const rotorG = new THREE.CylinderGeometry(0.3, 0.3, 0.015, 16);
  const gunG = mergeG([rbox(0.12, 0.12, 0.36, 0.03).translate(0, -0.15, 0.24), new THREE.CylinderGeometry(0.028, 0.028, 0.3, 6).rotateX(Math.PI / 2).translate(0, -0.15, 0.55)]);
  const parts = [
    { geo: hullG, mat: body, shadow: true, fn: (a, m) => partM(m, 0, 0, 0, 0, 0, a.bank) },
    { geo: armG, mat: dark, fn: (a, m) => partM(m, 0, 0.02, 0, 0, 0, a.bank) },
    { geo: hubG, mat: dark, minor: true, fn: (a, m) => partM(m, 0, 0, 0, 0, 0, a.bank) },
    { geo: rbox(0.38, 0.03, 0.2, 0.01), mat: stripe, tint: 'atint', minor: true, fn: (a, m) => partM(m, 0, 0.21, 0.02, 0, 0, a.bank) },
    { geo: new THREE.SphereGeometry(0.07, 8, 6), mat: eye, shadow: false, fn: (a, m) => partM(m, 0, 0.0, 0.45, 0, 0, a.bank) },
    { geo: gunG, mat: dark, minor: true, fn: (a, m) => partM(m, 0, 0, -a.recoil * 0.06, 0, 0, a.bank) },
  ];
  hubs.forEach(([x, z], i) => parts.push({ geo: rotorG, mat: rotor, shadow: false, minor: true, fn: (a, m) => partM(m, x, 0.13, z, 0, a.walk * 9 + i, a.bank) }));
  return new Rig(parts, 260);
}

// ---------- UNSC hover tank (Vehicle Bay) ----------
function buildTankRig() {
  const hull = stdMat(0x4c535b, 0.45, 0.55, { flatShading: true }), dark = stdMat(0x23272b, 0.6, 0.4), stripe = stdMat(0xffffff, 0.5, 0.2),
    glow = glowMat(0x46d3ff, 2.2), lamp = glowMat(0xffa64a, 2);
  hull.needsUpdate = true;
  const hullG = mergeG([
    rbox(2.1, 0.55, 3.3, 0.08).translate(0, 0.78, -0.1),
    new THREE.BoxGeometry(1.9, 0.32, 0.9).rotateX(0.55).translate(0, 0.72, 1.75),           // sloped glacis
    rbox(1.5, 0.42, 0.6, 0.05).translate(0, 1.0, -1.6),                                     // engine deck
  ]);
  const skirtG = mergeG([rbox(0.34, 0.42, 3.4, 0.05).translate(1.16, 0.55, 0), rbox(0.34, 0.42, 3.4, 0.05).translate(-1.16, 0.55, 0)]);
  const padG = mergeG([[0.95, 1.2], [-0.95, 1.2], [0.95, -1.2], [-0.95, -1.2]].map(([x, z]) => new THREE.CylinderGeometry(0.36, 0.36, 0.05, 14).translate(x, 0.3, z)));
  const turretG = mergeG([rbox(1.25, 0.46, 1.5, 0.07).translate(0, 1.3, -0.15), new THREE.BoxGeometry(1.0, 0.3, 0.5).rotateX(-0.4).translate(0, 1.3, 0.62)]);
  const barrelG = mergeG([new THREE.CylinderGeometry(0.085, 0.11, 2.1, 10).rotateX(Math.PI / 2).translate(0, 1.33, 1.6), rbox(0.24, 0.2, 0.32, 0.04).translate(0, 1.33, 2.72)]);
  const parts = [
    { geo: hullG, mat: hull, shadow: true, fn: (a, m) => partM(m, 0, 0, 0) },
    { geo: skirtG, mat: dark, shadow: true, fn: (a, m) => partM(m, 0, 0, 0) },
    { geo: padG, mat: glow, shadow: false, fn: (a, m) => partM(m, 0, 0, 0) },
    { geo: turretG, mat: hull, shadow: true, fn: (a, m) => partM(m, 0, 0, 0) },
    { geo: barrelG, mat: dark, shadow: true, fn: (a, m) => partM(m, 0, 0, -a.recoil * 0.35) },
    { geo: rbox(2.12, 0.05, 0.42, 0.01), mat: stripe, tint: 'atint', minor: true, fn: (a, m) => partM(m, 0, 1.06, 0.7) },
    { geo: rbox(0.5, 0.08, 0.06, 0.02), mat: lamp, shadow: false, minor: true, fn: (a, m) => partM(m, 0, 0.9, 2.12) },
  ];
  return new Rig(parts, 120);
}
