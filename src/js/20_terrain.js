// ---------- terrain ----------
// a fresh seed every Onslaught / Skirmish (online co-op keeps the shared classic map so both players' worlds match)
const NOISE_SEED = BOOT && BOOT.seed ? BOOT.seed : 1337;
const TERRAIN_AMP = BOOT && BOOT.seed ? 18 + (BOOT.seed % 1000) / 1000 * 18 : 26;   // flatter or hillier maps
function hash2(x, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(NOISE_SEED, 1103515245)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}
const CRATERS = [];
function initCraters() {
  let seed = BOOT && BOOT.seed ? BOOT.seed % 2147483646 + 1 : 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const x = (rnd() - 0.5) * MAP_HALF * 1.9, z = (rnd() - 0.5) * MAP_HALF * 1.9;
    if (dist2(x, z, HQ_POS.x, HQ_POS.z) < 85 * 85 || dist2(x, z, HIVE_POS.x, HIVE_POS.z) < 80 * 80) continue;
    const r = 3 + rnd() * rnd() * 11;
    CRATERS.push({ x, z, r, d: r * 0.28 });
  }
}
function craterH(x, z) {
  let h = 0;
  for (const c of CRATERS) {
    const dx = x - c.x, dz = z - c.z, dd = dx * dx + dz * dz, rr = c.r * c.r * 1.7;
    if (dd > rr) continue;
    const t = Math.sqrt(dd) / c.r;
    h += t < 1 ? -c.d * (1 - t * t) + c.d * 0.25 * t * t : c.d * 0.25 * Math.max(0, 1 - (t - 1) / 0.3);
  }
  return h;
}
function heightAt(x, z) {
  if (FLAT_WORLD) return 0;
  let h = (fbm(x * 0.008, z * 0.008, 4) - 0.5) * TERRAIN_AMP;
  h += (fbm(x * 0.03 + 50, z * 0.03, 2) - 0.5) * 3;
  // flatten base plateau
  const db = Math.sqrt(dist2(x, z, HQ_POS.x, HQ_POS.z));
  const flat = clamp((db - 55) / 60, 0, 1);
  h = lerp(1.2, h, flat * flat * (3 - 2 * flat));
  // rim mountains near map edge
  const e = Math.max(Math.abs(x), Math.abs(z)) - (MAP_HALF - 40);
  if (e > 0) h += e * e * 0.05 + fbm(x * 0.05, z * 0.05, 2) * e * 0.8;
  return h + craterH(x, z);
}

let terrainMesh;
const CREEP = []; // {x,z,r,hive?}
const GROUND = { base: null, k: null, n: null, hiveProps: [] }; // hive-patch data so it can be re-skinned per faction
function buildTerrain() {
  const size = MAP_HALF * 2 + 160, seg = 170;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  GROUND.base = new Float32Array(pos.count * 3); GROUND.k = new Float32Array(pos.count); GROUND.n = new Float32Array(pos.count);
  const col = new Float32Array(pos.count * 3);
  // Kestrel Ridge at night: dark meadow grass, bare dirt tracks, grey rock on the slopes. SENTINEL ground
  // (the enemy staging areas) is churned gravel and asphalt; the command post sits on a gravel pad.
  const cGrass = new THREE.Color(0x3c6a3a), cGrass2 = new THREE.Color(0x2c5532), cDirt = new THREE.Color(0x4d4536),
    cRock = new THREE.Color(0x4a4d52), cSand = new THREE.Color(0x56603f), cCreep = new THREE.Color(0x2a2b2f), cCreep2 = new THREE.Color(0x1b1c20),
    cPad = new THREE.Color(0x55585c), cBurn = new THREE.Color(0x1e1d1c), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const n = fbm(x * 0.02, z * 0.02, 3), n2 = fbm(x * 0.11 + 9, z * 0.11, 2);
    tmp.copy(cGrass).lerp(cGrass2, clamp(n * 1.6 - 0.3, 0, 1));
    tmp.lerp(cDirt, clamp((n2 - 0.45) * 3, 0, 1) * 0.7);
    tmp.lerp(cSand, clamp((0.42 - n) * 3, 0, 1) * 0.6);
    tmp.lerp(cRock, clamp((h - 9) / 10, 0, 1));
    const db = Math.sqrt(dist2(x, z, HQ_POS.x, HQ_POS.z));
    tmp.lerp(cPad, clamp((70 - db) / 25, 0, 1) * 0.55);
    for (const c of CRATERS) { const dc = Math.sqrt(dist2(x, z, c.x, c.z)); if (dc < c.r * 1.6) tmp.lerp(cBurn, clamp(1.3 - dc / (c.r * 1.3), 0, 1) * 0.8); }
    tmp.lerp(cBurn, clamp((fbm(x * 0.006 + 40, z * 0.006, 2) - 0.62) * 3, 0, 1) * 0.5);
    let hk = 0;
    for (const c of CREEP) {
      const d = Math.sqrt(dist2(x, z, c.x, c.z));
      const k = clamp((c.r - d + (n2 - 0.5) * 18) / 14, 0, 1);
      if (c.hive) { hk = k; GROUND.base[i * 3] = tmp.r; GROUND.base[i * 3 + 1] = tmp.g; GROUND.base[i * 3 + 2] = tmp.b; }
      if (k > 0) { tmp.lerp(cCreep, k * 0.9); tmp.lerp(cCreep2, k * clamp(n2 * 1.5 - 0.4, 0, 1)); }
    }
    GROUND.k[i] = hk; GROUND.n[i] = n2;
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0 });
  // procedural grit: multi-scale noise, streaks and pebbles so the ground never reads as flat colour
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGW;
      float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x), mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vGW.xz;
        float n = gn(p*0.9)*.45 + gn(p*3.1)*.3 + gn(p*11.)*.25;
        float streak = gn(vec2(p.x*.15 + p.y*.05, p.y*1.6));
        float peb = smoothstep(.82, .9, gn(p*6.5));
        diffuseColor.rgb *= .72 + n*.5;
        diffuseColor.rgb *= .9 + streak*.18;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.5 + .02, peb*.35);
        float slope = 1. - clamp(vNormal.y, 0., 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21,.22,.23), smoothstep(.15,.5,slope)*.6); }`);
  };
  terrainMesh = new THREE.Mesh(geo, mat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
}

// ---------- props (instanced) ----------
function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v1.set(p.getX(i), p.getY(i), p.getZ(i));
    const n = vnoise(_v1.x * 1.7 + seed, _v1.z * 1.7 + _v1.y * 1.3 + seed);
    _v1.multiplyScalar(0.75 + n * 0.5);
    _v1.y *= 0.65;
    p.setXYZ(i, _v1.x, _v1.y, _v1.z);
  }
  g.computeVertexNormals();
  return g;
}
function scatter(geo, mat, n, test, scaleFn, yOff = 0) {
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.castShadow = true; im.receiveShadow = true;
  let k = 0, tries = 0;
  while (k < n && tries < n * 30) {
    tries++;
    const x = rand(-MAP_HALF - 60, MAP_HALF + 60), z = rand(-MAP_HALF - 60, MAP_HALF + 60);
    if (!test(x, z)) continue;
    const s = scaleFn();
    partM(_m1, x, heightAt(x, z) + yOff * s, z, rand(-0.15, 0.15), rand(0, 6.28), rand(-0.15, 0.15), s, s * rand(0.8, 1.2), s);
    im.setMatrixAt(k++, _m1);
  }
  im.count = k;
  scene.add(im);
  return im;
}
function nearHive(x, z, r = 72) { return dist2(x, z, HIVE_POS.x, HIVE_POS.z) < r * r; }
function nearLane(x, z, w) {
  if (nearHive(x, z)) return true;
  for (const l of LANES) {
    // distance from point to segment lane->HQ
    const ax = l.x, az = l.z, bx = HQ_POS.x, bz = HQ_POS.z;
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
    if (dist2(x, z, ax + (bx - ax) * t, az + (bz - az) * t) < w * w) return true;
  }
  return false;
}
function buildProps() {
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.92, flatShading: true });
  const okRock = (x, z) => dist2(x, z, HQ_POS.x, HQ_POS.z) > 75 * 75 && !nearLane(x, z, 14);
  scatter(rockGeo(1), rockMat, 160, okRock, () => rand(1.2, 4.5), 0.2);
  scatter(rockGeo(7), rockMat, 70, okRock, () => rand(4, 9), 0.1);
  // the tree line: stands of dark pines (Kestrel Ridge's draws and knolls)
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 3.2, 6).translate(0, 1.6, 0);
  const tier = (r, h, y) => new THREE.ConeGeometry(r, h, 7).translate(0, y + h / 2, 0);
  const crown = mergeG([tier(2.5, 3.6, 1.6), tier(2.0, 3.2, 3.6), tier(1.5, 2.8, 5.4), tier(0.95, 2.4, 7.1)]);
  const okTree = (x, z) => dist2(x, z, HQ_POS.x, HQ_POS.z) > 90 * 90 && !nearLane(x, z, 22) && fbm(x * 0.012 + 3, z * 0.012, 2) > 0.48;
  const tTrunk = new THREE.MeshStandardMaterial({ color: 0x3a2f26, roughness: 0.95, flatShading: true });
  const tCrown = new THREE.MeshStandardMaterial({ color: 0x2a4a34, roughness: 0.9, flatShading: true });
  // same positions for trunk & crown: generate once
  const n = 700;
  const imT = new THREE.InstancedMesh(trunk, tTrunk, n), imC = new THREE.InstancedMesh(crown, tCrown, n);
  imT.castShadow = imC.castShadow = true; imC.receiveShadow = true;
  let k = 0, tries = 0;
  while (k < n && tries < 30000) {
    tries++;
    const x = rand(-MAP_HALF - 60, MAP_HALF + 60), z = rand(-MAP_HALF - 60, MAP_HALF + 60);
    if (!okTree(x, z)) continue;
    let creep = false; for (const c of CREEP) if (dist2(x, z, c.x, c.z) < (c.r + 10) ** 2) creep = true;
    if (creep) continue;
    const s = rand(0.8, 1.6);
    partM(_m1, x, heightAt(x, z) - 0.2, z, rand(-0.04, 0.04), rand(0, 6.28), rand(-0.04, 0.04), s, s * rand(0.85, 1.35), s);
    imT.setMatrixAt(k, _m1); imC.setMatrixAt(k, _m1); k++;
  }
  imT.count = imC.count = k;
  scene.add(imT, imC);
  // SENTINEL staging areas (where waves form up): chain-link fence panels and jersey barriers
  const fence = mergeG([new THREE.BoxGeometry(5.6, 2.6, 0.04).translate(0, 1.5, 0), new THREE.CylinderGeometry(0.06, 0.06, 3, 5).translate(-2.8, 1.5, 0), new THREE.CylinderGeometry(0.06, 0.06, 3, 5).translate(2.8, 1.5, 0),
    new THREE.CylinderGeometry(0.03, 0.03, 5.6, 4).rotateZ(Math.PI / 2).translate(0, 3.0, 0)]);
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x6d7378, roughness: 0.6, metalness: 0.5, transparent: true, opacity: 0.55, depthWrite: false });
  const imS = new THREE.InstancedMesh(fence, fenceMat, CREEP.length * 18);
  let j = 0;
  for (const c of CREEP) for (let i = 0; i < 18; i++) {
    const a = rand(0, 6.28), r = rand(c.r * 0.6, c.r);
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    if (nearLane(x, z, 8) || nearHive(x, z, 60)) continue;
    partM(_m1, x, heightAt(x, z) - 0.2, z, 0, a + Math.PI / 2 + rand(-0.2, 0.2), 0);
    imS.setMatrixAt(j++, _m1);
  }
  imS.count = j;
  GROUND.hiveProps.push({ im: imS, near: (x, z) => nearHive(x, z, 85) });
  scene.add(imS);
  // red hazard beacons on the staging ground (SENTINEL's colour at night)
  const blob = new THREE.CylinderGeometry(0.22, 0.3, 0.9, 8).translate(0, 0.45, 0);
  const blobMat = new THREE.MeshStandardMaterial({ color: 0x220608, emissive: 0xff2a4a, emissiveIntensity: 1.6, roughness: 0.4 });
  const imB = new THREE.InstancedMesh(blob, blobMat, CREEP.length * 10);
  j = 0;
  for (const c of CREEP) for (let i = 0; i < 10; i++) {
    const a = rand(0, 6.28), r = rand(5, c.r * 0.9);
    const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
    partM(_m1, x, heightAt(x, z), z);
    imB.setMatrixAt(j++, _m1);
  }
  imB.count = j;
  GROUND.hiveProps.push({ im: imB, near: (x, z) => nearHive(x, z, 85) });
  scene.add(imB);
  buildLightPoles();
}

// ---------- the lights: sodium poles round the command post, cold floodlights on SENTINEL ground ----------
// Each pole is a mast + lamp head (lit) and a soft additive pool of light on the ground (no real lights:
// dozens of these stay cheap). Everything else lives in the dark, the way NightWatch looks.
const LIGHT_POOLS = [];
function poolTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
}
function buildLightPoles() {
  const spots = [];
  // command post ring (sodium amber)
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.31, r = 66; spots.push({ x: HQ_POS.x + Math.sin(a) * r, z: HQ_POS.z + Math.cos(a) * r, col: 0xffb35a, a: a + Math.PI }); }
  // SENTINEL staging floods (cold white) and the enemy compound
  for (const c of CREEP) for (let i = 0; i < (c.hive ? 8 : 3); i++) { const a = i / (c.hive ? 8 : 3) * Math.PI * 2 + 0.4, r = c.hive ? 80 : c.r * 0.75; spots.push({ x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r, col: 0xdfe9ff, a: a + Math.PI }); }
  const n = spots.length;
  const mast = mergeG([new THREE.CylinderGeometry(0.12, 0.18, 9, 6).translate(0, 4.5, 0), new THREE.BoxGeometry(0.12, 0.12, 1.6).translate(0, 8.9, 0.75)]);
  const head = new THREE.BoxGeometry(0.7, 0.18, 0.45).translate(0, 8.82, 1.5);
  const imM = new THREE.InstancedMesh(mast, new THREE.MeshStandardMaterial({ color: 0x3c3f44, roughness: 0.6, metalness: 0.5 }), n);
  const imH = new THREE.InstancedMesh(head, new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 }), n);
  const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(4.2, 8.6, 14, 1, true).translate(0, -4.3, 0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), n);
  imM.castShadow = true;
  spots.forEach((p, i) => {
    const y = heightAt(p.x, p.z);
    partM(_m1, p.x, y, p.z, 0, p.a, 0); imM.setMatrixAt(i, _m1); imH.setMatrixAt(i, _m1);
    const c = new THREE.Color(p.col);
    imH.setColorAt(i, c.clone().multiplyScalar(2.2));
    const fx = p.x + Math.sin(p.a) * 1.5, fz = p.z + Math.cos(p.a) * 1.5;
    partM(_m1, fx, heightAt(fx, fz) + 0.15, fz, 0, 0, 0, 16, 1, 16); pool.setMatrixAt(i, _m1); pool.setColorAt(i, c);
    partM(_m1, fx, y + 8.7, fz); cone.setMatrixAt(i, _m1); cone.setColorAt(i, c);
    LIGHT_POOLS.push({ x: fx, z: fz, col: p.col });
  });
  scene.add(imM, imH, pool, cone);
}

function initWorld() {
  for (const l of LANES) CREEP.push({ x: l.x * 1.02, z: l.z * 1.02, r: 48 });
  CREEP.push({ x: HIVE_POS.x, z: HIVE_POS.z, r: 78, hive: true });
  initCraters();
  buildTerrain();
  buildProps();
  buildBattlefield();
}

// ---------- battlefield dressing: burnt trees, wrecks with smoke, tank traps, ash ----------
const SMOKE_SRC = [];
function buildBattlefield() {
  let seed = 99;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const char = new THREE.MeshStandardMaterial({ color: 0x2c2d31, roughness: 1 });
  // dead, charred trees
  const dead = mergeG([new THREE.CylinderGeometry(0.12, 0.3, 6, 6).translate(0, 3, 0),
    new THREE.CylinderGeometry(0.05, 0.12, 2.4, 5).rotateZ(0.9).translate(0.8, 4.2, 0),
    new THREE.CylinderGeometry(0.04, 0.1, 1.8, 5).rotateZ(-1.1).translate(-0.6, 3.4, 0.1),
    new THREE.CylinderGeometry(0.04, 0.09, 1.5, 5).rotateX(0.9).translate(0, 4.8, 0.5)]);
  const imD = new THREE.InstancedMesh(dead, char, 140); imD.castShadow = true;
  let k = 0;
  for (let i = 0; i < 600 && k < 140; i++) {
    const x = (rnd() - 0.5) * MAP_HALF * 2, z = (rnd() - 0.5) * MAP_HALF * 2;
    if (dist2(x, z, HQ_POS.x, HQ_POS.z) < 80 * 80 || nearLane(x, z, 10)) continue;
    const s = 0.7 + rnd() * 0.8;
    partM(_m1, x, heightAt(x, z) - 0.2, z, (rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3, s, s, s);
    imD.setMatrixAt(k++, _m1);
  }
  imD.count = k; scene.add(imD);
  // burnt-out vehicle hulks
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b2a28, roughness: 0.75, metalness: 0.45 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x3b2a20, roughness: 0.95, metalness: 0.1 });
  const hullG = mergeG([new THREE.BoxGeometry(4.2, 1.3, 7).translate(0, 0.9, 0), new THREE.BoxGeometry(3.6, 0.9, 3.4).translate(0, 1.9, -0.6),
    new THREE.CylinderGeometry(0.22, 0.28, 4, 8).rotateX(Math.PI / 2 - 0.25).translate(0.2, 2.3, 2.4), new THREE.BoxGeometry(1.1, 1.0, 7.4).translate(-2.4, 0.6, 0), new THREE.BoxGeometry(1.1, 1.0, 7.4).translate(2.4, 0.6, 0)]);
  const debrisG = mergeG([new THREE.BoxGeometry(2.4, 0.3, 1.6).rotateZ(0.4).translate(3, 0.3, 1), new THREE.BoxGeometry(1.2, 0.25, 2).rotateY(0.7).translate(-3.2, 0.2, -2.5), new THREE.BoxGeometry(0.8, 0.8, 0.8).rotateY(0.3).translate(1.5, 0.4, -4)]);
  const imH = new THREE.InstancedMesh(hullG, metal, 20), imR = new THREE.InstancedMesh(debrisG, rust, 20);
  imH.castShadow = imR.castShadow = true; imH.receiveShadow = true;
  k = 0;
  for (let i = 0; i < 200 && k < 18; i++) {
    const a = rnd() * 6.28, r = 70 + rnd() * (MAP_HALF - 90);
    const x = HQ_POS.x + Math.sin(a) * r, z = HQ_POS.z + Math.cos(a) * r;
    if (Math.abs(x) > MAP_HALF - 30 || Math.abs(z) > MAP_HALF - 30) continue;
    partM(_m1, x, heightAt(x, z) - 0.3, z, (rnd() - 0.5) * 0.25, rnd() * 6.28, (rnd() - 0.5) * 0.3);
    imH.setMatrixAt(k, _m1); imR.setMatrixAt(k, _m1); k++;
    if (k % 3 === 1) SMOKE_SRC.push({ x, z, y: heightAt(x, z) + 2.2, t: rnd() });
  }
  imH.count = imR.count = k; scene.add(imH, imR);
  // tank traps ringing the firebase, with gaps on the lanes
  const trapG = mergeG([new THREE.BoxGeometry(0.25, 0.25, 2.6).rotateX(0.75), new THREE.BoxGeometry(0.25, 0.25, 2.6).rotateX(-0.75), new THREE.BoxGeometry(2.6, 0.25, 0.25).rotateZ(0.75)]).translate(0, 0.9, 0);
  const imT = new THREE.InstancedMesh(trapG, metal, 80); imT.castShadow = true;
  k = 0;
  for (let i = 0; i < 80; i++) {
    const a = i / 80 * Math.PI * 2, r = 60 + Math.sin(i * 1.7) * 3;
    const x = HQ_POS.x + Math.sin(a) * r, z = HQ_POS.z + Math.cos(a) * r;
    if (nearLane(x, z, 9) || i % 7 === 0) continue;
    partM(_m1, x, heightAt(x, z), z, 0, a + rnd(), 0);
    imT.setMatrixAt(k++, _m1);
  }
  imT.count = k; scene.add(imT);
}
// persistent smoke columns from wrecks + drifting ash / embers near the camera
function updateAmbient(dt) {
  for (const s of SMOKE_SRC) {
    if (dist2(s.x, s.z, CAM.x, CAM.z) > 320 * 320) continue;
    s.t += dt * (QUALITY.level >= 2 ? 5 : 2.5);
    while (s.t > 1) {
      s.t -= 1;
      SMOKE.spawn(s.x + rand(-0.8, 0.8), s.y, s.z + rand(-0.8, 0.8), rand(0.3, 1.2), rand(2.2, 3.6), rand(-0.4, 0.4), rand(5, 8), rand(1.5, 2.5), rand(7, 11), COL.smokeD, COL.smoke, 0.5, -0.05, 0.08);
      if (Math.random() < 0.4) FX.spawn(s.x + rand(-1, 1), s.y - 0.5, s.z + rand(-1, 1), rand(-0.5, 0.5), rand(1, 3), rand(-0.5, 0.5), rand(0.5, 1), rand(0.8, 1.6), 0.2, COL.fire, COL.fire2, 0.8);
    }
  }
  // night air: fireflies and moths drifting low, the odd wisp of ground mist (as NightWatch's atmofx)
  const n = QUALITY.level >= 2 ? 2 : 1;
  for (let i = 0; i < n; i++) if (Math.random() < 0.55) {
    const x = CAM.x + rand(-CAM.dist, CAM.dist), z = CAM.z + rand(-CAM.dist * 0.8, CAM.dist * 0.5);
    if (Math.random() < 0.45) FX.spawn(x, heightAt(x, z) + rand(0.5, 3.5), z, rand(-0.5, 0.5), rand(-0.1, 0.3), rand(-0.5, 0.5), rand(2.5, 5), 0.22, 0.12, COL.firefly, COL.firefly2, 0.95);
    else SMOKE.spawn(x, heightAt(x, z) + rand(0.4, 2.5), z, rand(0.3, 1.0), rand(-0.05, 0.08), rand(-0.3, 0.3), rand(6, 10), rand(4, 7), rand(7, 11), COL.mist, COL.mist2, 0.16, -0.01, 0.02);
  }
}

// ---------- re-skin the hive site for the Ascendancy: plated metal floor, hex plates, energy conduits, light posts ----------
function techifyHiveGround() {
  // restore plain regolith under the site (no purple creep)
  const col = terrainMesh.geometry.attributes.color;
  for (let i = 0; i < col.count; i++) if (GROUND.k[i] > 0) col.setXYZ(i, GROUND.base[i * 3], GROUND.base[i * 3 + 1], GROUND.base[i * 3 + 2]);
  col.needsUpdate = true;
  // octagonal metal platform that follows the terrain: panel texture + gold trim + glowing channels, alpha-masked edge
  const tex = (draw, size = 512) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; };
  const panel = tex((g, S) => {
    g.fillStyle = '#2a2c30'; g.fillRect(0, 0, S, S);
    const n = 4, w = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 58 + ((x * 7 + y * 13) % 5) * 5;
      g.fillStyle = `rgb(${v - 8},${v - 6},${v - 2})`; g.fillRect(x * w + 3, y * w + 3, w - 6, w - 6);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x * w + 3, y * w + 3, w - 6, 3);
      g.fillStyle = '#1e1c2a'; for (const [cx, cy] of [[10, 10], [w - 10, 10], [10, w - 10], [w - 10, w - 10]]) { g.beginPath(); g.arc(x * w + cx, y * w + cy, 3, 0, 7); g.fill(); }
    }
    g.strokeStyle = '#191724'; g.lineWidth = 6;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w, S); g.stroke(); g.beginPath(); g.moveTo(0, i * w); g.lineTo(S, i * w); g.stroke(); }
  });
  panel.wrapS = panel.wrapT = THREE.RepeatWrapping; panel.repeat.set(14, 14); panel.colorSpace = THREE.SRGBColorSpace;
  const R = 74, size = R * 2 + 10;
  // trim + channels painted in platform space (one texture over the whole octagon)
  const deco = (glow) => tex((g, S) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    const c = S / 2, k = S / size, oct = (r) => { g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; g.lineTo(c + Math.cos(a) * r * k, c + Math.sin(a) * r * k); } };
    g.lineWidth = glow ? 2.5 : 8;
    g.strokeStyle = glow ? '#5fd8ff' : '#fff';
    if (glow) { for (const r of [24, 46]) { oct(r); g.stroke(); } for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; g.beginPath(); g.moveTo(c + Math.cos(a) * 24 * k, c + Math.sin(a) * 24 * k); g.lineTo(c + Math.cos(a) * (R - 6) * k, c + Math.sin(a) * (R - 6) * k); g.stroke(); } }
    else { oct(R - 2.5); g.stroke(); oct(35); g.stroke(); }
  }, 1024);
  const alpha = tex((g, S) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); const c = S / 2, k = S / size; g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; g.lineTo(c + Math.cos(a) * R * k, c + Math.sin(a) * R * k); } g.fill(); }, 1024);
  const geo = new THREE.PlaneGeometry(size, size, 80, 80); geo.rotateX(-Math.PI / 2);
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + HIVE_POS.x, z = p.getZ(i) + HIVE_POS.z; p.setY(i, heightAt(x, z) + 0.18); } geo.computeVertexNormals(); }
  const trimTex = deco(false), glowTex = deco(true);
  const mat = new THREE.MeshStandardMaterial({ map: panel, roughness: 0.42, metalness: 0.65, alphaMap: alpha, alphaTest: 0.5, emissive: 0x5fd8ff, emissiveMap: glowTex, emissiveIntensity: 0.55,
    polygonOffset: true, polygonOffsetFactor: -2 });
  // gold trim: blend a gold tint wherever the trim texture is white
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.trimMap = { value: trimTex };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D trimMap;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95,.62,.22), texture2D(trimMap, vAlphaMapUv).r);');
  };
  const plat = new THREE.Mesh(geo, mat); plat.position.set(HIVE_POS.x, 0, HIVE_POS.z); plat.receiveShadow = true;
  scene.add(plat);
  // hide the bio props on the site
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), p = new THREE.Vector3();
  for (const h of GROUND.hiveProps) {
    for (let i = 0; i < h.im.count; i++) { h.im.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (h.near(p.x, p.z)) h.im.setMatrixAt(i, zero); }
    h.im.instanceMatrix.needsUpdate = true;
  }
  // perimeter light posts
  const postG = mergeG([new THREE.CylinderGeometry(0.18, 0.28, 3.4, 6).translate(0, 1.7, 0), new THREE.OctahedronGeometry(0.35).translate(0, 3.7, 0)]);
  const imP = new THREE.InstancedMesh(postG, stdMat(0x2a2d33, 0.4, 0.6), 24), imL = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.36), glowMat(0xff2a4a, 2), 24);
  imP.castShadow = true;
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, x = HIVE_POS.x + Math.sin(a) * 76, z = HIVE_POS.z + Math.cos(a) * 76;
    partM(_m1, x, heightAt(x, z), z); imP.setMatrixAt(i, _m1);
    partM(_m1, x, heightAt(x, z) + 3.7, z); imL.setMatrixAt(i, _m1);
  }
  scene.add(imP, imL);
  SITES.objs.push(plat, imP, imL);
}
