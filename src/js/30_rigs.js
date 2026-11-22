// ---------- instanced character rigs ----------
// A rig is a list of parts; each part is one InstancedMesh and a function that writes its local matrix
// for a given animation state (return false to hide that part for this instance).
const ALL_RIG_MESHES = [];
let TROOPER_MATS = null;
// per-player colours: shoulder marking + (in co-op) pauldrons carry the owner's colour
const PLAYER_COL = [new THREE.Color(0xf2b35b), new THREE.Color(0x30e0ff)];
const PAULD_COL = [new THREE.Color(), new THREE.Color()];
const PLATE_COL = new THREE.Color(0x56606b);
function setPlayerColors(c0, c1) {
  PLAYER_COL[0].setHex(c0); PLAYER_COL[1].setHex(c1);
  for (let i = 0; i < 2; i++) PAULD_COL[i].copy(PLATE_COL).lerp(PLAYER_COL[i], 0.6);
}
// push the menu's customization choices onto the shared trooper materials
function applyCustom() {
  const f = (k) => CUSTOM_OPTS[k].find(o => o[0] === CUSTOM[k]) || CUSTOM_OPTS[k][0];
  if (typeof NET === 'undefined' || NET.role === 'solo') setPlayerColors(f('accent')[2], 0x30e0ff);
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

// (Hell Pods' own trooper / alien rigs are replaced by the NightWatch models in 03_nwbake.js)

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
