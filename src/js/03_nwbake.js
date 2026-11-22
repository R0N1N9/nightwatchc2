// ---------- NightWatch models -> instanced rigs ----------
// The operators, SENTINEL troops, drones, helicopters and the van come straight from Sniper Cell:
// NightWatch (sc/). Those are detailed scene graphs (hundreds of meshes each), far too heavy to
// draw a few hundred times. So each model is built once, posed, and "baked": its meshes are merged
// per body part (torso, thigh, shin, gun, rotor...) into one geometry with the materials' colours
// written into vertex colours. Every part then becomes one InstancedMesh in a Hell Pods-style Rig,
// drawn with a three-tone cel ramp (the Inked look). Glowing bits (lenses, LEDs, nav lights,
// energy blades) are baked into a separate unlit part so they still bloom at night.
import { Avatar as NWAvatar, THEMES as NW_THEMES } from './sc/avatar.js';
// Hero models (NightWatch bible tools/render, exported by export_hero_to_game.py into hero/)
import { HeroAvatar } from './hero/hero-avatar.js';
import { heroStyle, heroVX7 } from './hero/hero.js';
import { heroK9, heroB12 } from './hero/hero-guns-a.js';
import { heroNightjar, heroP9 } from './hero/hero-guns-b.js';
import { buildUnit as nwBuildUnit, buildDrone as nwBuildDrone, buildHeli as nwBuildHeli } from './sc/cell/sentinel.js';
import { buildUAV as nwBuildUAV } from './sc/cell/isr.js';
import { buildVan as nwBuildVan } from './sc/cell/van.js';
import { cellLook as nwLook, buildSMG as nwBuildSMG } from './sc/cell/arms.js';
import { buildCanopy as nwBuildCanopy } from './sc/cell/halo.js';

// NightWatch palette (cyan / red / amber over near-black)
const NWC = { cyan: 0x30e0ff, teal: 0x00ffe0, red: 0xff2a4a, amber: 0xf2b35b, ink: 0x0a0b12 };

// three-tone cel ramp, as Sniper Cell's Inked look
const NW_RAMP = (() => {
  const t = new THREE.DataTexture(new Uint8Array([120, 185, 235, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();
const NW_RAMP_UNIT = (() => {
  const t = new THREE.DataTexture(new Uint8Array([155, 205, 240, 255]), 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();
const toonMat = (extra = {}) => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: NW_RAMP, ...extra });
const glowVC = () => new THREE.MeshBasicMaterial({ vertexColors: true });
const addMat = (color, opacity = 0.3) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

const _bm = new THREE.Matrix4(), _bc = new THREE.Color(), _bc2 = new THREE.Color();
function chainVisible(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
// geometry -> non-indexed, position + normal + colour only, transformed by m and painted `col`
function bakeGeo(geo, m, col, colorAttr) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  const src = colorAttr && g.attributes.color;
  for (let i = 0; i < n; i++) {
    let r = col.r, gg = col.g, b = col.b;
    if (src) { r *= src.getX(i); gg *= src.getY(i); b *= src.getZ(i); }
    c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b;
  }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.applyMatrix4(m);
  return g;
}
// Sniper Cell prints camo in a shader (object-space blotches); baked figures get it per vertex
function vhash(x, y, z) { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(vhash(ix, iy, iz), vhash(ix + 1, iy, iz), u), L(vhash(ix, iy + 1, iz), vhash(ix + 1, iy + 1, iz), u), v),
    L(L(vhash(ix, iy, iz + 1), vhash(ix + 1, iy, iz + 1), u), L(vhash(ix, iy + 1, iz + 1), vhash(ix + 1, iy + 1, iz + 1), u), v), w);
}
const CAMO_LAYERS = [[6, 3.1, 0.55], [10, 7.7, 0.6], [15, 1.3, 0.66], [22, 5.9, 0.72]];
function bakeCamo(o, m, C) {
  const ws = o.getWorldScale(new THREE.Vector3());
  const g = bakeGeo(o.geometry, new THREE.Matrix4(), _bc.setRGB(1, 1, 1));
  const pos = g.attributes.position, col = g.attributes.color, c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * ws.x, y = pos.getY(i) * ws.y, z = pos.getZ(i) * ws.z;
    c.copy(C.colors[0]);
    CAMO_LAYERS.forEach(([f, off, thr], k) => {
      let px = x * f + off, py = y * f + off, pz = z * f + off;
      if (C.digital) { px = Math.floor(px * 2) / 2; py = Math.floor(py * 2) / 2; pz = Math.floor(pz * 2) / 2; }
      const n = vnoise3(px, py, pz), t = Math.min(1, Math.max(0, (n - thr + 0.05) / 0.1));
      c.lerp(C.colors[k + 1], t);
    });
    c.multiplyScalar(C.shade || 1);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  g.applyMatrix4(m);
  return g;
}
const _spriteGeo = new THREE.SphereGeometry(0.5, 6, 4);
// Bake a posed model. spec: [{ key, node, pivot }]: each mesh goes to the nearest listed ancestor.
// opts.skip: nodes whose subtree is dropped; opts.tint: hex whose parts become white "tint" geometry
// (coloured per instance, e.g. the owner's colour); opts.keepTransparent: nodes kept as-is (rotor discs).
// Returns { key: { solid, glow, tint, clear } } (any may be null).
function bakeModel(root, spec, opts = {}) {
  root.updateMatrixWorld(true);
  const byNode = new Map(spec.map(s => [s.node, s]));
  const skip = new Set(opts.skip || []);
  const out = {};
  for (const s of spec) out[s.key] = { solid: [], glow: [], tint: [], clear: [] };
  const keepT = new Set(opts.keepTransparent || []);
  root.traverse(o => {
    if (!(o.isMesh || o.isSprite) || !chainVisible(o)) return;
    let owner = null, keep = false;
    for (let p = o; p; p = p.parent) { if (skip.has(p)) return; if (keepT.has(p)) keep = true; if (!owner && byNode.has(p)) owner = byNode.get(p); }
    if (!owner) return;
    const B = out[owner.key];
    _bm.makeTranslation(-owner.pivot.x, -owner.pivot.y, -owner.pivot.z).multiply(o.matrixWorld);
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (o.isSprite) {
      // glow sprites (nav lights, beacons) become small bright blobs
      if (!mat || !mat.color || o.layers.mask !== 1) return;
      const ws = o.getWorldScale(_bv2).x, r = Math.min(0.3, 0.04 * ws);
      const mm = new THREE.Matrix4().compose(new THREE.Vector3().setFromMatrixPosition(_bm), new THREE.Quaternion(), new THREE.Vector3(r * 2, r * 2, r * 2));
      B.glow.push(bakeGeo(_spriteGeo, mm, _bc.copy(mat.color).multiplyScalar(2)));
      return;
    }
    if (!mat) return;
    if (mat.isShaderMaterial || mat.isLineBasicMaterial) return;
    if (mat.transparent && mat.opacity < 0.95) {
      if (keep) B.clear.push(bakeGeo(o.geometry, _bm, _bc.setRGB(1, 1, 1)));
      return;
    }
    const col = mat.color ? _bc.copy(mat.color) : _bc.setRGB(1, 1, 1);
    if (mat.map) col.multiplyScalar(0.82);   // the fabric textures average a little darker than their tint
    const e = mat.emissive ? _bc2.copy(mat.emissive).multiplyScalar(mat.emissiveIntensity ?? 1) : null;
    const eMax = e ? Math.max(e.r, e.g, e.b) : 0;
    if (mat.isMeshBasicMaterial || eMax > 0.35) {
      const gc = mat.isMeshBasicMaterial ? col.clone().multiplyScalar(1.6) : e.clone().multiplyScalar(1.3).add(col.clone().multiplyScalar(0.25));
      B.glow.push(bakeGeo(o.geometry, _bm, gc, mat.vertexColors));
      return;
    }
    if (e && eMax > 0) col.add(e.multiplyScalar(0.6));
    if (opts.tint && mat.color && mat.color.getHex() === opts.tint) { B.tint.push(bakeGeo(o.geometry, _bm, _bc.setRGB(1, 1, 1))); return; }
    if (mat.userData.camo) { B.solid.push(bakeCamo(o, _bm, mat.userData.camo)); return; }
    B.solid.push(bakeGeo(o.geometry, _bm, col, mat.vertexColors));
  });
  for (const k in out) for (const b of ['solid', 'glow', 'tint', 'clear']) out[k][b] = out[k][b].length ? mergeGeometries(out[k][b]) : null;
  return out;
}
const pivotOf = (o) => o.getWorldPosition(new THREE.Vector3());
// rig parts for a baked group: solid (cel), glow (unlit), tint (per-instance colour), clear (rotor discs)
const MAT_NW = { solid: null, glow: null, tint: null };
function nwMats() {
  // units: a brighter cel ramp and a faint cool lift, so Multicam Black still reads at night from RTS height;
  // the per-player marks (armbands, IR patches, drone stripes) are unlit, like IR markers under NODs
  if (!MAT_NW.solid) { MAT_NW.solid = toonMat({ gradientMap: NW_RAMP_UNIT, emissive: 0x1a2129 }); MAT_NW.glow = glowVC(); MAT_NW.tint = new THREE.MeshBasicMaterial({ vertexColors: true }); MAT_NW.clear = new THREE.MeshBasicMaterial({ color: 0x8a90a0, transparent: true, opacity: 0.28, depthWrite: false }); }
  return MAT_NW;
}
function partsOf(baked, fn, o = {}) {
  const M = nwMats(), out = [];
  if (baked.solid) out.push({ geo: baked.solid, mat: o.mat || M.solid, shadow: o.shadow !== false, minor: !!o.minor, fn });
  if (baked.tint) out.push({ geo: baked.tint, mat: M.tint, tint: o.tint || 'atint', minor: true, fn });
  if (baked.glow) out.push({ geo: baked.glow, mat: M.glow, shadow: false, minor: !!o.minorGlow, fn });
  if (baked.clear) out.push({ geo: baked.clear, mat: M.clear, shadow: false, minor: true, fn });
  return out;
}
const _bq = new THREE.Quaternion(), _bv = new THREE.Vector3(), _bs = new THREE.Vector3(1, 1, 1), _bv2 = new THREE.Vector3();
// place a baked limb (rest direction `rest`, pivot at its upper joint) so it runs from A to B
function limbM(m, A, B, rest) {
  _bv.subVectors(B, A).normalize();
  _bq.setFromUnitVectors(rest, _bv);
  return m.compose(A, _bq, _bs);
}

// ---------- NightWatch operator (the player's fireteams) ----------
// Three looks from NightWatch, cycled through each squad: the shooter (poncho, chest rig, KR-50 era
// kit), the spotter (ball cap, headset, plate carrier) and an assaulter (high-cut helmet, goggles).
const NW_ACCENT = 0xff00ff;   // baked as the per-player tint part (armband / patch)
function nwOperatorLooks() {
  const sh = nwLook('shooter'), sp = nwLook('spotter');
  return [
    { ...sh, irMark: false, rifle: undefined },
    { ...sp, irMark: false },
    { ...sp, irMark: false, hat: 'helmet', headset: true, vest: 'plate' },
  ];
}
// Player models: the hero rig (default) or the classic Sniper Cell avatar. Menu: Graphics › Models.
const HERO_MODELS = (() => { try { return localStorage.getItem('nwc.models') !== 'classic'; } catch (e) { return true; } })();
// The hero operators, baked like the classic ones: Ra (hood, cape), Rōnin (cap, runner rig, quad), an Operator
// (helmet, quad NVGs). Outlines off (the RTS draws its own ink); camo goes into vertex colours like Sniper Cell's.
function heroOperatorVariants() {
  heroStyle('soft');
  const camoOf = (id) => ({ colors: NW_THEMES[id].colors.map(h => new THREE.Color(h)), shade: 1, digital: NW_THEMES[id].pattern === 1 });
  const KITS = [
    { hat: 'hood', eyes: 'goggles', vest: 'plate', poncho: true, callsign: 'RA' },
    { hat: 'cap', eyes: 'goggles', vest: 'runner', drone: true, gun: 'x4', callsign: 'RONIN' },
    { hat: 'helmet', nods: true, vest: 'plate', callsign: 'WICK' },
  ];
  return KITS.map((k) => {
    const av = new HeroAvatar({ cw: 'nightwatch', outlines: false, ...k });
    const st = { p: new THREE.Vector3(), yaw: Math.PI, pitch: 0, st: 0, moving: false, lowReady: true };
    for (let i = 0; i < 30; i++) av.update(0.05, st);
    for (const m of [av.M.fab, av.M.fabD]) m.userData.camo = camoOf('mcblack');
    av.root.traverse((o) => { const m = o.material; if (o.isMesh && m && m.map && m.side === THREE.DoubleSide && !m.userData.camo) m.userData.camo = camoOf('urbandark'); }); // Ra's cape
    av.root.updateMatrixWorld(true);
    const spec = [{ key: 'torso', node: av.body, pivot: pivotOf(av.hips) }], lim = {};
    for (const L of av.legs) {
      const side = pivotOf(L.thigh).x < 0 ? 'L' : 'R';
      const hp = pivotOf(L.thigh), kp = pivotOf(L.knee);
      spec.push({ key: 'thigh' + side, node: L.thigh, pivot: hp }, { key: 'shin' + side, node: L.knee, pivot: kp });
      lim['thigh' + side] = kp.clone().sub(hp).normalize();
      lim['shin' + side] = new THREE.Vector3(0, -1, 0);
    }
    // gun and arms are drawn live by the rig; the strobe is its own blinking part
    const skip = [av.aim]; for (const A of av.arms) skip.push(A.del, A.up, A.fo, A.band, A.cuff); if (av.strobe) skip.push(av.strobe);
    return { b: bakeModel(av.root, spec, { skip, tint: 0xc8283a }), lim };
  });
}
function buildNWOperatorRig() {
  const looks = nwOperatorLooks();
  const V = HERO_MODELS ? heroOperatorVariants() : looks.map((look, vi) => {
    const av = new NWAvatar('#ff00ff', 7 + vi * 4);
    av.setLook(look);
    av.update(0, { p: new THREE.Vector3(), yaw: Math.PI, pitch: 0, st: 0, moving: false });
    av.root.updateMatrixWorld(true);
    // the rifle and the arms are drawn by the rig (posed live), so they stay out of the body bake
    const kneeL = av.legL.userData.knee, kneeR = av.legR.userData.knee;
    const hipW = pivotOf(av.hips);
    const legs = [av.legL, av.legR].map(L => ({ L, x: pivotOf(L).x }));
    const spec = [{ key: 'torso', node: av.body, pivot: hipW }];
    const lim = {};
    for (const { L, x } of legs) {
      const side = x < 0 ? 'L' : 'R';    // Hell Pods: -X is the trooper's right, named hipL
      const hp = pivotOf(L), kp = pivotOf(L.userData.knee);
      spec.push({ key: 'thigh' + side, node: L, pivot: hp }, { key: 'shin' + side, node: L.userData.knee, pivot: kp });
      lim['thigh' + side] = kp.clone().sub(hp).normalize();
      lim['shin' + side] = new THREE.Vector3(0, -1, 0);
    }
    const b = bakeModel(av.root, spec, { skip: [av.aim], tint: NW_ACCENT });
    return { b, lim };
  });
  // weapons: NightWatch models, gripped at the trigger hand, muzzle toward +Z
  const W = {};
  const weap = (key, grp, grip) => {
    const holder = new THREE.Group(); holder.add(grp); holder.rotation.y = Math.PI; holder.updateMatrixWorld(true);
    const gp = grip ? grip.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
    W[key] = bakeModel(holder, [{ key: 'w', node: holder, pivot: gp }]).w;
  };
  {
    const av = new NWAvatar('#ff00ff', 3); av.setLook({ ...looks[0], rifle: 'kr50' });
    const hand = new THREE.Object3D(); hand.position.set(0.07, 0.02, 0); av.aim.add(hand);
    av.root.remove(av.aim); av.aim.position.set(0, 0, 0); av.aim.rotation.set(0, 0, 0);
    for (const A of av.arms) for (const o of [A.upper.m, A.upper.ca, A.upper.cb, A.fore.m, A.fore.ca, A.fore.cb, A.glove, A.band && A.band.m, A.band && A.band.ca, A.band && A.band.cb]) if (o) o.visible = false;
    av.pistol.visible = false; av.heldChick.visible = false;
    weap('sniper', av.aim, hand);
    const av2 = new NWAvatar('#ff00ff', 5); av2.setLook({ ...looks[1] });
    av2.rifle.visible = false; av2.heldChick.visible = false; av2.pistol.visible = true; av2.pistol.position.set(0, 0, 0); av2.pistol.rotation.set(0, 0, 0);
    const pg = new THREE.Object3D(); pg.position.set(0, -0.03, 0.05); av2.pistol.add(pg);
    const holder = new THREE.Group(); av2.pistol.parent.remove(av2.pistol); holder.add(av2.pistol);
    weap('pistol', holder, pg);
  }
  {
    const g = nwBuildUnit('guard').userData.gun;      // SENTINEL's carbine (the night garrison's M4 pattern)
    g.parent.remove(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
    const grip = new THREE.Object3D(); grip.position.set(0, -0.06, 0.06); g.add(grip);
    for (const c of g.children) if (c.material && c.material.isShaderMaterial) c.visible = false;
    weap('rifle', g, grip);
  }
  {
    const smg = nwBuildSMG(); smg.scale.setScalar(1.15);
    weap('smg', smg, smg.userData.gripR);
  }
  if (HERO_MODELS) {
    // hero arsenal: gripped at the trigger hand, as above
    const hw = (key, g, s = 1) => { g.scale.setScalar(s); const grip = new THREE.Object3D(); grip.position.copy(g.userData.gripR || new THREE.Vector3()); g.add(grip); weap(key, g, grip); };
    hw('sniper', heroNightjar()); hw('rifle', heroVX7()); hw('smg', heroK9(), 1.1); hw('pistol', heroP9(), 1.1);
  }
  // Hell Pods kit with no NightWatch counterpart, painted in NightWatch's gunmetal
  const gm = (geo, hex = 0x26292e) => bakeGeo(geo, new THREE.Matrix4(), new THREE.Color(hex));
  W.shotgun = { solid: mergeGeometries([gm(rbox(0.085, 0.12, 0.6, 0.025).translate(0, 0.02, 0.1)), gm(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8).rotateX(Math.PI / 2).translate(0, -0.03, 0.42), 0x17181b),
    gm(rbox(0.07, 0.11, 0.22, 0.02).translate(0, -0.02, -0.24), 0x1d1e21), gm(rbox(0.05, 0.05, 0.14, 0.01).translate(0, 0.1, 0.08), 0x17181b)]) };
  if (HERO_MODELS) { const g = heroB12(), grip = new THREE.Object3D(); grip.position.copy(g.userData.gripR); g.add(grip); weap('shotgun', g, grip); }
  W.rocket = { solid: mergeGeometries([gm(new THREE.CylinderGeometry(0.1, 0.1, 1.05, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0.16, 0.12), 0x3a3d36), gm(rbox(0.16, 0.18, 0.3, 0.03).translate(0, 0.08, -0.05)),
    gm(new THREE.TorusGeometry(0.1, 0.025, 6, 14).translate(0, 0.16, 0.64), 0x17181b)]), glow: bakeGeo(new THREE.BoxGeometry(0.03, 0.03, 0.05).translate(-0.1, 0.24, 0.3), new THREE.Matrix4(), new THREE.Color(0xff3040).multiplyScalar(2)) };
  W.aa = { solid: mergeGeometries([gm(rbox(0.2, 0.2, 1.0, 0.04).translate(0, 0.16, 0.12), 0x34372f), gm(rbox(0.08, 0.12, 0.12, 0.02).translate(0, -0.02, 0.05)), gm(rbox(0.05, 0.06, 0.18, 0.01).translate(-0.12, 0.2, 0.2))]),
    glow: bakeGeo(new THREE.BoxGeometry(0.03, 0.03, 0.05).translate(-0.12, 0.25, 0.3), new THREE.Matrix4(), new THREE.Color(NWC.cyan).multiplyScalar(2)) };

  // pose (Hell Pods' procedural walk / aim / recoil skeleton)
  const P = { hipL: new THREE.Vector3(), hipR: new THREE.Vector3(), fL: new THREE.Vector3(), fR: new THREE.Vector3(), kL: new THREE.Vector3(), kR: new THREE.Vector3(),
    shL: new THREE.Vector3(), shR: new THREE.Vector3(), hL: new THREE.Vector3(), hR: new THREE.Vector3(), eL: new THREE.Vector3(), eR: new THREE.Vector3(),
    torsoY: 1.25, lean: 0, gx: 0, gy: 0, gz: 0, gp: 0, v: 0 };
  function pre(a) {
    const mv = a.moving, ph = a.walk;
    const bob = Math.abs(Math.sin(ph)) * 0.04 * mv;
    const crouch = a.aim * 0.08;
    P.v = (a.idx || 0) % 3;
    P.torsoY = 1.24 + bob - crouch; P.lean = 0.12 * mv + a.aim * 0.12 - a.recoil * 0.05;
    const hy = 0.92 + bob - crouch;
    P.hipL.set(-0.1, hy, 0); P.hipR.set(0.1, hy, 0);
    const st = 0.28 * mv;
    P.fL.set(-0.12, 0.08 + Math.max(0, -Math.sin(ph)) * 0.16 * mv, Math.cos(ph) * st - a.aim * 0.1);
    P.fR.set(0.12, 0.08 + Math.max(0, Math.sin(ph)) * 0.16 * mv, -Math.cos(ph) * st + a.aim * 0.12);
    joint(P.kL, P.hipL.x, P.hipL.y, P.hipL.z, P.fL.x, P.fL.y, P.fL.z, 0.44, 0, 0, 1);
    joint(P.kR, P.hipR.x, P.hipR.y, P.hipR.z, P.fR.x, P.fR.y, P.fR.z, 0.44, 0, 0, 1);
    const ty = P.torsoY, lz = Math.sin(P.lean) * 0.2;
    P.shL.set(-0.2, ty + 0.14, lz + 0.02); P.shR.set(0.2, ty + 0.14, lz + 0.02);
    const low = 1 - a.aim;
    const heavy = a.weapon === 'rocket' || a.weapon === 'aa';
    if (heavy) { P.gx = -0.17; P.gy = ty + 0.22 - low * 0.05; P.gz = 0.08 + lz; P.gp = low * 0.25 - a.recoil * 0.1; }
    else if (a.weapon === 'pistol') { P.gx = -0.03; P.gy = ty + 0.08 - low * 0.32; P.gz = 0.42 + lz - low * 0.18 - a.recoil * 0.05; P.gp = low * 0.9 - a.recoil * 0.25; }
    else { P.gx = -0.08; P.gy = ty + 0.04 - low * 0.16; P.gz = 0.22 + lz - low * 0.05 - a.recoil * 0.07; P.gp = low * 0.55 - a.recoil * 0.12 + Math.sin(ph) * 0.05 * mv; }
    const cp = Math.cos(P.gp), sp = Math.sin(P.gp);
    P.hR.set(P.gx, P.gy - 0.04, P.gz);
    const fg = heavy ? 0.42 : a.weapon === 'pistol' ? 0.0 : a.weapon === 'sniper' ? 0.42 : (a.weapon === 'smg' ? 0.26 : 0.34);
    if (a.weapon === 'pistol') P.hL.set(P.gx + 0.05, P.gy - 0.07, P.gz - 0.01); else P.hL.set(P.gx + 0.04, P.gy - 0.03 + sp * -fg + (heavy ? -0.02 : 0), P.gz + cp * fg);
    joint(P.eR, P.shL.x, P.shL.y, P.shL.z, P.hR.x, P.hR.y, P.hR.z, 0.27, -0.6, -0.8, 0);
    joint(P.eL, P.shR.x, P.shR.y, P.shR.z, P.hL.x, P.hL.y, P.hL.z, 0.27, 0.6, -0.8, 0);
  }
  const parts = [{ geo: new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), mat: nwMats().solid, fn: (a) => { pre(a); return false; } }];
  V.forEach(({ b, lim }, vi) => {
    parts.push(...partsOf(b.torso, (a, m) => P.v === vi && partM(m, 0, P.hipL.y, 0, P.lean * 0.6), { shadow: true }));
    parts.push(...partsOf(b.thighL, (a, m) => P.v === vi && limbM(m, P.hipL, P.kL, lim.thighL)));
    parts.push(...partsOf(b.thighR, (a, m) => P.v === vi && limbM(m, P.hipR, P.kR, lim.thighR)));
    parts.push(...partsOf(b.shinL, (a, m) => P.v === vi && limbM(m, P.kL, P.fL, lim.shinL)));
    parts.push(...partsOf(b.shinR, (a, m) => P.v === vi && limbM(m, P.kR, P.fR, lim.shinR)));
  });
  // arms in Multicam Black sleeves, dark gloves
  const sleeve = new THREE.Color(0x26272a), glove = new THREE.Color(0x1d1e20);
  const upG = bakeGeo(cap(0.058, 0.2), new THREE.Matrix4(), sleeve), foG = bakeGeo(cap(0.05, 0.2), new THREE.Matrix4(), sleeve);
  const glG = bakeGeo(rbox(0.07, 0.06, 0.09, 0.02, 1), new THREE.Matrix4(), glove);
  const M = nwMats();
  parts.push(
    { geo: upG, mat: M.solid, fn: (a, m) => boneM(m, P.shR.x, P.shR.y, P.shR.z, P.eL.x, P.eL.y, P.eL.z, 0.32) },
    { geo: upG, mat: M.solid, fn: (a, m) => boneM(m, P.shL.x, P.shL.y, P.shL.z, P.eR.x, P.eR.y, P.eR.z, 0.32) },
    { geo: foG, mat: M.solid, fn: (a, m) => boneM(m, P.eL.x, P.eL.y, P.eL.z, P.hL.x, P.hL.y, P.hL.z, 0.3) },
    { geo: foG, mat: M.solid, fn: (a, m) => boneM(m, P.eR.x, P.eR.y, P.eR.z, P.hR.x, P.hR.y, P.hR.z, 0.3) },
    { geo: glG, mat: M.solid, minor: true, fn: (a, m) => partM(m, P.hL.x, P.hL.y, P.hL.z, P.gp) },
    { geo: glG, mat: M.solid, minor: true, fn: (a, m) => partM(m, P.hR.x, P.hR.y, P.hR.z, P.gp) },
  );
  for (const k in W) parts.push(...partsOf(W[k], (a, m) => a.weapon === k && partM(m, P.gx, P.gy, P.gz, P.gp), { shadow: false }));
  // IR kit (NightWatch irfx): a strobe on the back of the head that blinks on its own rhythm, and an IR
  // laser off every rifle: a thin beam while aiming, always on under the thermal view
  IRV.strobe = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  IRV.laser = new THREE.MeshBasicMaterial({ color: 0xd8ffd0, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const strobeG = new THREE.BoxGeometry(0.07, 0.05, 0.05);
  parts.push({ geo: strobeG, mat: IRV.strobe, shadow: false, fn: (a, m) => ((performance.now() + (a.idx || 0) * 173 + (a.sid || 0) * 311) % 1100) < 110 && partM(m, 0, P.hipL.y + 0.86, -0.17 - Math.sin(P.lean) * 0.25, P.lean * 0.6) });
  const laserG = new THREE.BoxGeometry(0.018, 0.018, 30).translate(0, 0, 15.6);
  parts.push({ geo: laserG, mat: IRV.laser, shadow: false, fn: (a, m) => a.weapon !== 'rocket' && a.weapon !== 'aa' && (a.aim > 0.25 || CAM.ir) && partM(m, P.gx - 0.04, P.gy + 0.05, P.gz, P.gp) });
  return new Rig(parts, 420);
}

// ---------- SENTINEL troops (the enemy) ----------
// type: officer 'scav' | 'guard' | 'jugg' | 'bulwark' | 'titan' | 'overseer'; o.blade shows the
// energy blade (berserkers); o.tintHex re-colours the glow trim (faction).
function buildSentinelRig(type, o = {}) {
  const u = nwBuildUnit(type, !!o.chief);
  const U = u.userData;
  u.rotation.y = Math.PI;
  if (U.tag) U.tag.visible = false;
  if (U.blade) U.blade.visible = !!o.blade;
  u.updateMatrixWorld(true);
  const spec = [{ key: 'body', node: u, pivot: new THREE.Vector3() }];
  const legP = U.legs.map(L => pivotOf(L));
  U.legs.forEach((L, i) => spec.push({ key: 'leg' + i, node: L, pivot: legP[i] }));
  const gunP = pivotOf(U.gun);
  spec.push({ key: 'gun', node: U.gun, pivot: gunP });
  const skip = [U.shell, U.wall, U.beam, U.tag].filter(Boolean);
  const b = bakeModel(u, spec, { skip });
  const parts = [];
  const sw = (a) => a.moving ? Math.sin(a.walk) * 0.6 * Math.min(1, a.moving) : 0;
  parts.push(...partsOf(b.body, (a, m) => partM(m, 0, Math.abs(Math.sin(a.walk)) * 0.035 * a.moving, 0, a.aim * 0.06), { shadow: true }));
  // legs[0] sits on +X before the half turn: swing the two in opposition
  parts.push(...partsOf(b.leg0, (a, m) => partM(m, legP[0].x, legP[0].y, legP[0].z, sw(a))));
  parts.push(...partsOf(b.leg1, (a, m) => partM(m, legP[1].x, legP[1].y, legP[1].z, -sw(a))));
  parts.push(...partsOf(b.gun, (a, m) => partM(m, gunP.x, gunP.y, gunP.z - a.recoil * 0.06, (1 - a.aim) * 0.45 - a.recoil * 0.1)));
  // weapon light: a soft cone off the muzzle (it's night: you see the patrols coming)
  if (U.beam && o.light !== false) {
    const cone = new THREE.ConeGeometry(1.6, 9, 14, 1, true).translate(0, -4.5, 0).rotateX(-Math.PI / 2 - 0.12);
    parts.push({ geo: cone, mat: irHide(addMat(0xfff2c8, 0.05)), shadow: false, minor: true, fn: (a, m) => partM(m, gunP.x, gunP.y + 0.02, gunP.z + 0.5, (1 - a.aim) * 0.45) });
  }
  // juggernaut / overseer energy shell
  if (U.shell) {
    const sc = U.scale || 1;
    parts.push({ geo: new THREE.SphereGeometry(0.75 * sc, 16, 12).scale(0.95, 1.45, 0.8), mat: addMat(o.shell || 0x30e0ff, 0.16), shadow: false, minor: true, fn: (a, m) => partM(m, 0, 1.15 * sc, 0) });
  }
  // bulwark hard-light wall: a cyan pane on the gun side
  if (U.wall) {
    const plane = U.wall.userData.plane;
    const w = new THREE.PlaneGeometry(0.95, 1.55);
    const wp = pivotOf(plane);
    parts.push({ geo: w, mat: addMat(0x30e0ff, 0.32), shadow: false, fn: (a, m) => partM(m, wp.x, wp.y, wp.z, 0, a.aim > 0.6 ? 1.1 : 0) });
    parts.push({ geo: new THREE.PlaneGeometry(1.0, 0.05).translate(0, 0.78, 0), mat: addMat(0xffc060, 0.8), shadow: false, minor: true, fn: (a, m) => partM(m, wp.x, wp.y, wp.z + 0.01, 0, a.aim > 0.6 ? 1.1 : 0) });
  }
  return new Rig(parts, o.cap || 360);
}

// ---------- drones, helicopters, UAVs, the van ----------
// Each is baked whole (hull) with its rotors / props baked as their own spinning parts.
function bakeFlyer(g, rotors, spinAxis = 'y') {
  g.rotation.y = Math.PI; g.updateMatrixWorld(true);
  const spec = [{ key: 'hull', node: g, pivot: new THREE.Vector3() }];
  const rp = rotors.map((r, i) => { const p = pivotOf(r); spec.push({ key: 'r' + i, node: r, pivot: p }); return p; });
  return { b: bakeModel(g, spec, { keepTransparent: rotors }), rp };
}
// SENTINEL patrol drone: dark quad, magenta strip, red LEDs, searchlight
function buildPatrolDroneRig(cap = 360) {
  const g = nwBuildDrone(); const U = g.userData;
  const { b, rp } = bakeFlyer(g, U.rotors);
  const parts = [...partsOf(b.hull, (a, m) => partM(m, 0, 0, 0, 0, 0, a.bank), { shadow: true })];
  rp.forEach((p, i) => parts.push(...partsOf(b['r' + i], (a, m) => partM(m, p.x, p.y, p.z, 0, a.walk * 9 + i, a.bank), { minor: true })));
  parts.push({ geo: new THREE.ConeGeometry(3.2, 9, 14, 1, true).translate(0, -4.5, 0), mat: irHide(addMat(0xffe4f0, 0.045)), shadow: false, minor: true, fn: (a, m) => partM(m, 0, -0.1, 0, 0.35, a.walk * 0.4, 0) });
  return new Rig(parts, cap);
}
// spotlight helicopter (SENTINEL's air)
function buildSpotHeliRig(cap = 200) {
  const g = nwBuildHeli(); const U = g.userData;
  for (const k of ['cone', 'pool']) if (U[k]) U[k].visible = false;
  const { b, rp } = bakeFlyer(g, U.rotors);
  const parts = [...partsOf(b.hull, (a, m) => partM(m, 0, 0, 0, 0.08, 0, a.bank), { shadow: true })];
  parts.push(...partsOf(b.r0, (a, m) => partM(m, rp[0].x, rp[0].y, rp[0].z, 0.08, a.walk * 11, a.bank), { minor: true }));
  parts.push(...partsOf(b.r1, (a, m) => partM(m, rp[1].x, rp[1].y, rp[1].z, a.walk * 15, 0, Math.PI / 2 + a.bank)));
  parts.push({ geo: new THREE.ConeGeometry(4.5, 16, 18, 1, true).translate(0, -8, 0), mat: irHide(addMat(0xfff6e0, 0.05)), shadow: false, minor: true, fn: (a, m) => partM(m, 0, -0.6, 1.2, 0.45, 0, a.bank) });
  return new Rig(parts, cap);
}
// ISR-style UAV (the Augments' strike wing), scaled down to a gunship
function buildUAVRig(cap = 200) {
  const g = nwBuildUAV(); const U = g.userData;
  g.scale.setScalar(0.42);
  if (U.ir) U.ir.visible = false;
  const { b, rp } = bakeFlyer(g, [U.prop]);
  const parts = [...partsOf(b.hull, (a, m) => partM(m, 0, 0, 0, 0, 0, a.bank * 1.4), { shadow: true })];
  parts.push(...partsOf(b.r0, (a, m) => partM(m, rp[0].x, rp[0].y, rp[0].z, 0, 0, a.walk * 20)));
  // red strike strip under the wing
  parts.push({ geo: new THREE.BoxGeometry(7.5, 0.05, 0.12), mat: glowVCSolid(NWC.red), shadow: false, minor: true, fn: (a, m) => partM(m, 0, -0.02, 0.2, 0, 0, a.bank * 1.4) });
  return new Rig(parts, cap);
}
function glowVCSolid(hex, k = 1.8) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k) }); }
// the player's attack drone: NightWatch's cargo hexacopter, re-fitted with a gun pod and cyan strobes
function buildHexDroneRig(cap = 260) {
  const g = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: 0x2d2f35 }), darker = new THREE.MeshLambertMaterial({ color: 0x18191c });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 1.4), dark));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), darker); dome.position.y = 0.2; g.add(dome);
  const rotors = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 1.5), dark); arm.position.set(Math.sin(a) * 0.75, 0.1, Math.cos(a) * 0.75); arm.rotation.y = a; g.add(arm);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.16, 8), darker); motor.position.set(Math.sin(a) * 1.5, 0.15, Math.cos(a) * 1.5); g.add(motor);
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.02, 14), new THREE.MeshBasicMaterial({ color: 0x777780, transparent: true, opacity: 0.35 }));
    rotor.position.set(Math.sin(a) * 1.5, 0.24, Math.cos(a) * 1.5); g.add(rotor); rotors.push(rotor);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.07), new THREE.MeshBasicMaterial({ color: i < 3 ? NWC.cyan : NWC.red })); led.position.set(Math.sin(a) * 1.5, 0.02, Math.cos(a) * 1.5); g.add(led);
  }
  const pod = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.55), darker); pod.position.set(0, -0.32, -0.2); g.add(pod);
  const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8).rotateX(Math.PI / 2), darker); brl.position.set(0, -0.32, -0.7); g.add(brl);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: NWC.teal })); eye.position.set(0, -0.12, -0.72); g.add(eye);
  const tint = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.3), new THREE.MeshLambertMaterial({ color: NW_ACCENT })); tint.position.set(0, 0.2, 0.4); g.add(tint);
  g.scale.setScalar(0.62);
  g.rotation.y = Math.PI; g.updateMatrixWorld(true);
  const spec = [{ key: 'hull', node: g, pivot: new THREE.Vector3() }];
  const rp = rotors.map((r, i) => { const p = pivotOf(r); spec.push({ key: 'r' + i, node: r, pivot: p }); return p; });
  const b = bakeModel(g, spec, { keepTransparent: rotors, tint: NW_ACCENT });
  const parts = [...partsOf(b.hull, (a, m) => partM(m, 0, 0, -a.recoil * 0.04, 0, 0, a.bank), { shadow: true })];
  rp.forEach((p, i) => parts.push(...partsOf(b['r' + i], (a, m) => partM(m, p.x, p.y, p.z, 0, a.walk * 9 + i, a.bank), { minor: true })));
  return new Rig(parts, cap);
}
// the player's armour: NightWatch's black extraction van, up-armoured with a roof gun
function buildVanRig(cap = 120) {
  const g = nwBuildVan(); const U = g.userData;
  for (const k of ['beams']) if (U[k]) (Array.isArray(U[k]) ? U[k] : [U[k]]).forEach(o => o && (o.visible = false));
  const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
  const tur = new THREE.Group(); tur.position.set(0, 1.62, 0.2); g.add(tur);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.18, 14), lam(0x1a1b1e)); tur.add(ring);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.12), lam(0x2a2d32)); shield.position.set(0, 0.32, -0.38); tur.add(shield);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.6), lam(0x202226)); box.position.set(0, 0.28, 0); tur.add(box);
  const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 10).rotateX(Math.PI / 2), lam(0x121316)); brl.position.set(0, 0.3, -0.9); tur.add(brl);
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.35, 10).rotateX(Math.PI / 2), lam(0x121316)); can.position.set(0, 0.3, -1.55); tur.add(can);
  const tint = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.05, 0.35), lam(NW_ACCENT)); tint.position.set(0, 1.63, 1.3); g.add(tint);
  const strobe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.08), new THREE.MeshBasicMaterial({ color: NWC.red })); strobe.position.set(0.7, 1.64, 1.6); g.add(strobe);
  g.scale.setScalar(1.05);
  g.rotation.y = Math.PI; g.updateMatrixWorld(true);
  const tp = pivotOf(tur);
  const b = bakeModel(g, [{ key: 'hull', node: g, pivot: new THREE.Vector3() }, { key: 'tur', node: tur, pivot: tp }], { tint: NW_ACCENT });
  const parts = [...partsOf(b.hull, (a, m) => partM(m, 0, Math.sin(a.walk * 2) * 0.02 * a.moving, 0), { shadow: true })];
  parts.push(...partsOf(b.tur, (a, m) => partM(m, tp.x, tp.y + Math.sin(a.walk * 2) * 0.02 * a.moving, tp.z - a.recoil * 0.12)));
  // headlights cutting the dark
  parts.push({ geo: new THREE.ConeGeometry(2.4, 12, 14, 1, true).translate(0, -6, 0).rotateX(-Math.PI / 2 - 0.08), mat: irHide(addMat(0xfff2d0, 0.04)), shadow: false, minor: true, fn: (a, m) => partM(m, 0, 0.75, 2.4) });
  return new Rig(parts, cap);
}

// ---------- the drop pod, NightWatch style ----------
// Hell Pods' orbital pods, re-imagined as matte-black stealth drop capsules: faceted carbon shell,
// cyan edge strips and a red IR strobe, a white vapour trail on the way down, and a ram-air
// canopy (NightWatch's HALO chute) that blooms just before touchdown. a.heat = re-entry glow,
// a.open = petals open after landing.
function buildNWPodRig() {
  const shellM = toonMat(), M = nwMats();
  const C = (hex) => new THREE.Color(hex);
  const P = (geo, hex) => bakeGeo(geo, new THREE.Matrix4(), C(hex));
  // inner core (seen once the petals fold out): dark frame, seat rails, a cyan-lit interior
  const core = mergeGeometries([
    P(new THREE.CylinderGeometry(0.5, 0.7, 2.3, 6).translate(0, 1.55, 0), 0x2c3036),
    P(new THREE.CylinderGeometry(1.02, 1.0, 0.36, 6).translate(0, 0.32, 0), 0x24272c),
    P(new THREE.ConeGeometry(0.62, 0.8, 6).translate(0, 3.1, 0), 0x15161a),
    P(new THREE.CylinderGeometry(0.2, 0.28, 0.5, 6).translate(0, 3.6, 0), 0x0f1012),
    ...[0, 1, 2].map(i => P(new THREE.BoxGeometry(0.12, 0.7, 0.12).rotateZ(0.5).translate(1.0, 0.25, 0).rotateY(i * Math.PI * 2 / 3 + 0.5), 0x121316)),
  ]);
  const glow = mergeGeometries([
    P(new THREE.TorusGeometry(0.98, 0.035, 4, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6).translate(0, 0.52, 0), 0x30e0ff),
    P(new THREE.CylinderGeometry(0.06, 0.06, 1.9, 6).translate(0, 1.55, 0.52), 0x30e0ff),
  ]);
  { const c = glow.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 2.2, c.getY(i) * 2.2, c.getZ(i) * 2.2); }
  // six carbon petals make the outer shell; each hinges outward at its base after landing
  const R0 = 0.97;
  const petal = mergeGeometries([
    P(new THREE.CylinderGeometry(0.64, 0.97, 2.3, 1, 1, true, -Math.PI / 6, Math.PI / 3).translate(0, 1.15, 0), 0x3a3f46),
  ]);
  const petalGlow = P(new THREE.BoxGeometry(0.045, 1.9, 0.04).translate(0, 1.1, 0.84).rotateX(-0.14), 0x30e0ff);
  { const c = petalGlow.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 2.2, c.getY(i) * 2.2, c.getZ(i) * 2.2); }
  const petalRed = P(new THREE.BoxGeometry(0.045, 1.9, 0.04).translate(0, 1.1, 0.84).rotateX(-0.14), 0xff2a4a);
  { const c = petalRed.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * 2.2, c.getY(i) * 2.2, c.getZ(i) * 2.2); }
  const strobe = new THREE.SphereGeometry(0.13, 8, 6);
  const heatG = new THREE.ConeGeometry(0.95, 4.2, 10, 1, true).translate(0, -1.6, 0);
  const canopy = nwBuildCanopy('#141619');
  canopy.children.forEach(c => { if (c.isLineSegments) c.visible = false; });
  const cb = bakeModel(canopy, [{ key: 'c', node: canopy, pivot: new THREE.Vector3() }]).c;
  const _h = new THREE.Matrix4();
  const petalM = (m, i, open) => {
    partM(m, 0, 0.4, 0, 0, i * Math.PI / 3, 0);
    m.multiply(_h.makeTranslation(0, 0, R0)); m.multiply(_m1.makeRotationX(open * 1.15)); m.multiply(_h.makeTranslation(0, 0, -R0));
    return m;
  };
  const parts = [
    { geo: core, mat: shellM, shadow: true, fn: (a, m) => partM(m, 0, 0, 0) },
    { geo: glow, mat: M.glow, shadow: false, fn: (a, m) => partM(m, 0, 0, 0) },
    { geo: strobe, mat: glowVCSolid(NWC.red, 3), shadow: false, fn: (a, m) => (performance.now() % 900) < 130 && partM(m, 0, 3.95, 0) },
    // white vapour sheath on the way down (no re-entry fire: it's a stealth drop)
    { geo: heatG, mat: addMat(0xdfe8ff, 0.2), shadow: false, fn: (a, m) => a.heat > 0.05 && a.open <= 0 && partM(m, 0, 0, 0, 0, 0, 0, 1 + a.heat * 0.25, 0.4 + a.heat, 1 + a.heat * 0.25) },
    // ram-air drogue (NightWatch's HALO canopy) blooms for the last stretch, then collapses
    ...partsOf(cb, (a, m) => a.fall > 0.7 && a.fall < 1 && partM(m, 0, 4.2, 0, 0, 0, 0, 0.3 + (a.fall - 0.7) * 1.8, 0.3 + (a.fall - 0.7) * 1.8, 0.3 + (a.fall - 0.7) * 1.8), { shadow: false }),
  ];
  for (let i = 0; i < 6; i++) {
    parts.push({ geo: petal, mat: shellM, shadow: true, fn: (a, m) => petalM(m, i, a.open) });
    parts.push({ geo: i % 3 === 0 ? petalRed : petalGlow, mat: M.glow, shadow: false, minor: true, fn: (a, m) => petalM(m, i, a.open) });
  }
  return new Rig(parts, 260);
}
